import type { ModelPool, SimDeltaFrame, Checkpoint, OrderQueue, TurnReport, UnitId } from './types';

/**
 * SimWorkerBridge - Main thread interface to the SimWorker Web Worker.
 * 
 * Handles:
 * - Worker initialization with RulesModule
 * - Sending turn execution requests
 * - Receiving deltas, reports, checkpoints
 * - Transferable ArrayBuffer handling
 */
export class SimWorkerBridge {
  private worker: Worker | null = null;
  private initialized: boolean = false;
  private pendingCallbacks: Map<string, (data: any) => void> = new Map();

  constructor() {}

  /**
   * Initialize the worker with a RulesModule blob.
   */
  async init(rulesModuleBlob?: Blob): Promise<void> {
    return new Promise((resolve, reject) => {
      // Create worker from sim.worker.ts bundle
      this.worker = new Worker(new URL('../workers/sim.worker.js', import.meta.url), {
        type: 'module'
      });

      this.worker.onmessage = (event) => {
        const { type, ...data } = event.data;
        
        if (type === 'initialized') {
          this.initialized = true;
          resolve();
        } else if (type === 'turnComplete' || type === 'tickComplete' || type === 'snapshot') {
          // Resolve pending callback
          const callbackKey = `pending_${type}`;
          const cb = this.pendingCallbacks.get(callbackKey);
          if (cb) {
            cb(data);
            this.pendingCallbacks.delete(callbackKey);
          }
        } else if (type === 'error') {
          reject(new Error(data.message));
        }
      };

      this.worker.onerror = (error) => {
        reject(error);
      };

      // Send init message
      this.worker.postMessage({ 
        type: 'init', 
        rulesModuleBlob 
      });
    });
  }

  /**
   * Execute a full turn resolution.
   */
  async runTurn(params: {
    checkpoint: Checkpoint;
    orders: Map<UnitId, OrderQueue>;
    seed: number;
    rulesVersion: string;
  }): Promise<{ delta: SimDeltaFrame; report: TurnReport; checkpoint: Checkpoint }> {
    return new Promise((resolve, reject) => {
      if (!this.worker || !this.initialized) {
        reject(new Error('SimWorker not initialized'));
        return;
      }

      const timeout = setTimeout(() => {
        reject(new Error('Turn execution timed out (30s limit)'));
      }, 30000);

      this.pendingCallbacks.set('pending_turnComplete', (data) => {
        clearTimeout(timeout);
        resolve(data as { delta: SimDeltaFrame; report: TurnReport; checkpoint: Checkpoint });
      });

      this.worker.postMessage({
        type: 'runTurn',
        ...params
      });
    });
  }

  /**
   * Execute a realtime mode tick.
   */
  async tick(params: {
    dt: number;
    orders: Map<UnitId, OrderQueue>;
    seed: number;
  }): Promise<{ delta: SimDeltaFrame }> {
    return new Promise((resolve, reject) => {
      if (!this.worker || !this.initialized) {
        reject(new Error('SimWorker not initialized'));
        return;
      }

      this.pendingCallbacks.set('pending_tickComplete', (data) => {
        resolve(data as { delta: SimDeltaFrame });
      });

      this.worker.postMessage({
        type: 'tick',
        ...params
      });
    });
  }

  /**
   * Request a full snapshot of the ModelPool.
   */
  async getSnapshot(): Promise<{ buffer: ArrayBuffer }> {
    return new Promise((resolve, reject) => {
      if (!this.worker || !this.initialized) {
        reject(new Error('SimWorker not initialized'));
        return;
      }

      this.pendingCallbacks.set('pending_snapshot', (data) => {
        resolve(data as { buffer: ArrayBuffer });
      });

      this.worker.postMessage({ type: 'getSnapshot' });
    });
  }

  /**
   * Set the ModelPool directly (e.g., on restore from checkpoint).
   */
  async setPool(pool: ModelPool): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.worker || !this.initialized) {
        reject(new Error('SimWorker not initialized'));
        return;
      }

      this.worker.postMessage({ type: 'setPool', pool }, [pool.id.buffer]);
      resolve();
    });
  }

  /**
   * Terminate the worker.
   */
  terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.initialized = false;
    }
  }
}
