/**
 * SimWorker - Dedicated Web Worker for deterministic simulation execution.
 * 
 * Responsibilities:
 * - Owns authoritative ModelPool (typed arrays)
 * - Executes RulesModule.resolveTurn() or tick()
 * - Ensures determinism via seeded PRNG
 * - Produces SimDelta/SimSnapshot binary frames
 * - Manages Checkpoints for undo/recovery
 * 
 * Communication:
 * - Receives: { type: 'init', checkpoint?, rulesModuleBlob }
 * - Receives: { type: 'runTurn', checkpoint, orders, seed, rulesVersion }
 * - Receives: { type: 'tick', dt, orders, seed }
 * - Sends: { type: 'turnComplete', delta, report, newCheckpoint }
 * - Sends: { type: 'tickComplete', delta }
 * - Sends: { type: 'error', message }
 */

import type { 
  ModelPool, 
  SimDeltaFrame, 
  SimSnapshotFrame, 
  TurnReport, 
  SimEvent,
  Checkpoint,
  OrderQueue,
  UnitId,
  RulesContext,
  UnitView
} from '../types';

// Worker global type
declare const self: DedicatedWorkerGlobalScope;

let modelPool: ModelPool | null = null;
let rulesModule: any = null;
let currentCheckpoint: Checkpoint | null = null;

// Seeded PRNG (xoshiro128**)
class Xoshiro128StarStar {
  private s: Uint32Array;
  
  constructor(seed: number) {
    this.s = new Uint32Array([seed, seed * 0x6d5a3d1f, seed * 0xc4e6b7a3, seed * 0x9e3f2c1d]);
  }
  
  next(): number {
    const result = ((this.s[1] * 5) << 7) * 9;
    const t = this.s[1] << 9;
    
    this.s[2] ^= this.s[0];
    this.s[3] ^= this.s[1];
    this.s[1] ^= this.s[2];
    this.s[0] ^= this.s[3];
    
    this.s[2] ^= t;
    this.s[3] = (this.s[3] << 24) | (this.s[3] >>> 8);
    
    return result / 0xFFFFFFFF;
  }
  
  // Get integer in range [0, max)
  nextInt(max: number): number {
    return Math.floor(this.next() * max);
  }
}

// Initialize worker with RulesModule
self.onmessage = async (event: MessageEvent<any>) => {
  const { type, ...data } = event.data;
  
  try {
    switch (type) {
      case 'init': {
        const { rulesModuleBlob } = data;
        if (rulesModuleBlob) {
          // Load RulesModule from Blob URL
          const url = URL.createObjectURL(rulesModuleBlob);
          const module = await import(url);
          rulesModule = module.default || module;
          URL.revokeObjectObjectURL(url);
          
          // Validate RulesModule interface
          if (!rulesModule.schema || !rulesModule.resolveTurn) {
            throw new Error('Invalid RulesModule: missing schema or resolveTurn');
          }
        }
        
        // Initialize empty ModelPool if provided
        if (data.initialPool) {
          modelPool = data.initialPool as ModelPool;
        } else {
          modelPool = createEmptyModelPool(10000); // Default capacity 10k
        }
        
        self.postMessage({ type: 'initialized' });
        break;
      }
      
      case 'runTurn': {
        const { checkpoint, orders, seed, rulesVersion } = data;
        
        // Restore ModelPool from checkpoint
        if (checkpoint) {
          modelPool = restoreCheckpoint(checkpoint);
          currentCheckpoint = checkpoint;
        }
        
        if (!modelPool) {
          throw new Error('ModelPool not initialized');
        }
        
        // Create seeded PRNG for this turn
        const rng = new Xoshiro128StarStar(seed);
        
        // Build RulesContext (read-only snapshot)
        const ctx: RulesContext = buildRulesContext(modelPool, orders);
        
        // Execute RulesModule.resolveTurn
        const events: SimEvent[] = [];
        const emit = (e: SimEvent) => events.push(e);
        
        // Convert orders map to UnitView array for RulesModule
        const unitViews = buildUnitViews(modelPool, orders);
        
        // Run resolution (blocking, must complete within CPU time limit)
        rulesModule.resolveTurn(ctx, modelPool, unitViews, orders, rng, emit);
        
        // Build TurnReport
        const report: TurnReport = {
          turnNumber: checkpoint?.turnNumber || 0,
          phase: 'resolution',
          events,
          summaries: [],
          timestamp: Date.now()
        };
        
        // Create SimDelta from changes
        const delta = createSimDelta(currentCheckpoint!, modelPool, events);
        
        // Create new checkpoint
        const newCheckpoint: Checkpoint = {
          sceneId: checkpoint?.sceneId || '',
          turnNumber: (checkpoint?.turnNumber || 0) + 1,
          poolHash: hashModelPool(modelPool),
          seed,
          rulesVersion,
          timestamp: Date.now()
        };
        
        // Send results
        self.postMessage({
          type: 'turnComplete',
          delta,
          report,
          checkpoint: newCheckpoint
        }, [delta.buffer]); // Transfer ArrayBuffer
        
        currentCheckpoint = newCheckpoint;
        break;
      }
      
      case 'tick': {
        // Realtime mode tick
        const { dt, orders, seed } = data;
        
        if (!modelPool || !rulesModule.tick) {
          throw new Error('Realtime mode not supported');
        }
        
        const rng = new Xoshiro128StarStar(seed);
        const ctx = buildRulesContext(modelPool, orders);
        const unitViews = buildUnitViews(modelPool, orders);
        const events: SimEvent[] = [];
        const emit = (e: SimEvent) => events.push(e);
        
        rulesModule.tick(ctx, modelPool, unitViews, orders, rng, emit, dt);
        
        const delta = createSimDelta(currentCheckpoint!, modelPool, events);
        
        self.postMessage({
          type: 'tickComplete',
          delta
        }, [delta.buffer]);
        
        break;
      }
      
      case 'getSnapshot': {
        if (!modelPool) {
          throw new Error('ModelPool not initialized');
        }
        
        const snapshot = createSimSnapshot(modelPool);
        self.postMessage({
          type: 'snapshot',
          snapshot
        }, [snapshot.buffer]);
        break;
      }
      
      case 'setPool': {
        modelPool = data.pool as ModelPool;
        self.postMessage({ type: 'poolSet' });
        break;
      }
      
      default:
        console.warn('Unknown message type:', type);
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
  }
};

function createEmptyModelPool(capacity: number): ModelPool {
  return {
    capacity,
    count: 0,
    id: new Uint32Array(capacity),
    unitIdx: new Uint32Array(capacity),
    x: new Float32Array(capacity),
    y: new Float32Array(capacity),
    rot: new Float32Array(capacity),
    hp: new Float32Array(capacity),
    hpMax: new Float32Array(capacity),
    status: new Uint32Array(capacity),
    facing: new Uint8Array(capacity),
    rank: new Uint8Array(capacity),
    file: new Uint8Array(capacity),
    sys: {},
    free: new Uint32Array(capacity)
  };
}

function restoreCheckpoint(checkpoint: Checkpoint): ModelPool {
  // Decompress and restore ModelPool from checkpoint binary
  // In real impl, this would decompress zstd/deflate data
  return checkpoint.pool as unknown as ModelPool;
}

function buildRulesContext(pool: ModelPool, orders: Map<UnitId, OrderQueue>): RulesContext {
  // Build read-only context for RulesModule
  // Includes scene grid/walls, factions, armies/units snapshots
  return {
    grid: { size: 100, units: 'ft' },
    walls: [],
    factions: [],
    armies: [],
    units: [],
    leaders: {},
    settings: {}
  };
}

function buildUnitViews(pool: ModelPool, orders: Map<UnitId, OrderQueue>): UnitView[] {
  // Extract UnitView array from ModelPool for RulesModule
  const views: UnitView[] = [];
  // In real impl, iterate unique unit indices in pool
  return views;
}

function createSimDelta(from: Checkpoint, to: ModelPool, events: SimEvent[]): SimDeltaFrame {
  // Encode changes between checkpoints as binary delta
  // Uses RLE for changed indices, compresses columns
  
  // For now, return a minimal valid frame
  const encoder = new TextEncoder();
  const data = encoder.encode(JSON.stringify({ fromVersion: from.turnNumber, events }));
  
  return {
    sceneId: from.sceneId,
    fromVersion: from.turnNumber,
    toVersion: from.turnNumber + 1,
    buffer: data.buffer,
    compressed: false
  };
}

function createSimSnapshot(pool: ModelPool): SimSnapshotFrame {
  // Encode entire ModelPool as binary snapshot
  
  const snapshotData = {
    capacity: pool.capacity,
    count: pool.count,
    columns: {
      id: Array.from(pool.id.slice(0, pool.count)),
      x: Array.from(pool.x.slice(0, pool.count)),
      y: Array.from(pool.y.slice(0, pool.count)),
      rot: Array.from(pool.rot.slice(0, pool.count)),
      hp: Array.from(pool.hp.slice(0, pool.count)),
      hpMax: Array.from(pool.hpMax.slice(0, pool.count)),
      status: Array.from(pool.status.slice(0, pool.count))
    }
  };
  
  const encoder = new TextEncoder();
  const data = encoder.encode(JSON.stringify(snapshotData));
  
  return {
    version: 0,
    sceneId: '',
    buffer: data.buffer,
    compressed: false
  };
}

function hashModelPool(pool: ModelPool): string {
  // Create deterministic hash of ModelPool state for verification
  // Uses simple sum for now; real impl would use SHA-256
  let sum = 0;
  for (let i = 0; i < pool.count; i++) {
    sum += pool.id[i] + Math.floor(pool.x[i] * 100) + Math.floor(pool.y[i] * 100);
  }
  return `hash_${sum}`;
}

export {};
