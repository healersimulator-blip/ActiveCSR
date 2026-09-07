/**
 * Storage Layer - IndexedDB + OPFS persistence for host
 * §8 Persistence, §8A Strategic Persistence
 */

import { openDB, IDBPDatabase, DBSchema } from 'idb';
import type {
  Doc,
  OpEnvelope,
  World,
  Checkpoint,
  SimDelta,
  TurnReport,
} from '../core/types.js';

// ============================================================================
// IndexedDB Schema
// ============================================================================

export interface VTTDBSchema extends DBSchema {
  worlds: {
    key: string; // worldId
    value: {
      worldId: string;
      name: string;
      system: string;
      version: string;
      lastOpened: number;
    };
  };
  documents: {
    key: [string, string, string]; // [worldId, coll, id]
    value: Doc & { _worldId: string };
    indexes: {
      byWorld: string;
      byWorldColl: [string, string];
    };
  };
  oplog: {
    key: [string, number]; // [worldId, seq]
    value: OpEnvelope & { worldId: string; seq: number };
    indexes: {
      byWorld: string;
    };
  };
  fog: {
    key: [string, string, string]; // [worldId, sceneId, userId]
    value: Blob; // PNG blob
  };
  settings: {
    key: [string, string]; // [worldId, key]
    value: unknown;
  };
  checkpoints: {
    key: [string, string, number]; // [worldId, sceneId, turnNumber]
    value: {
      worldId: string;
      sceneId: string;
      turnNumber: number;
      pool: ArrayBuffer; // compressed
      unitStats: string; // JSON
      seed: number;
      rulesVersion: string;
      hash: string;
      createdAt: number;
    };
  };
  turnReports: {
    key: [string, string, number]; // [worldId, sceneId, turnNumber]
    value: {
      worldId: string;
      sceneId: string;
      turnNumber: number;
      data: ArrayBuffer; // compressed JSON
    };
  };
  simdeltas: {
    key: [string, string, number]; // [worldId, sceneId, version]
    value: {
      worldId: string;
      sceneId: string;
      version: number;
      bytes: ArrayBuffer;
    };
  };
}

const DB_NAME = 'vtt';
const DB_VERSION = 1;

// ============================================================================
// Document Store Operations
// ============================================================================

export class DocumentStore {
  private db: IDBPDatabase<VTTDBSchema> | null = null;
  private memoryCache = new Map<string, Map<string, Map<string, Doc>>>();
  private writeBuffer: Array<{ coll: string; id: string; doc: Doc }> = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private worldId: string | null = null;

  async open(worldId: string): Promise<void> {
    this.db = await openDB<VTTDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // Worlds store
        if (!db.objectStoreNames.contains('worlds')) {
          db.createObjectStore('worlds', { keyPath: 'worldId' });
        }
        // Documents store
        if (!db.objectStoreNames.contains('documents')) {
          const docStore = db.createObjectStore('documents', {
            keyPath: ['_worldId', 'type', '_id'],
          });
          docStore.createIndex('byWorld', '_worldId');
          docStore.createIndex('byWorldColl', ['_worldId', 'type']);
        }
        // OpLog store
        if (!db.objectStoreNames.contains('oplog')) {
          const opStore = db.createObjectStore('oplog', {
            keyPath: ['worldId', 'seq'],
          });
          opStore.createIndex('byWorld', 'worldId');
        }
        // Fog store
        if (!db.objectStoreNames.contains('fog')) {
          db.createObjectStore('fog', {
            keyPath: ['worldId', 'sceneId', 'userId'],
          });
        }
        // Settings store
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', {
            keyPath: ['worldId', 'key'],
          });
        }
        // Checkpoints store (strategic)
        if (!db.objectStoreNames.contains('checkpoints')) {
          db.createObjectStore('checkpoints', {
            keyPath: ['worldId', 'sceneId', 'turnNumber'],
          });
        }
        // Turn reports store
        if (!db.objectStoreNames.contains('turnReports')) {
          db.createObjectStore('turnReports', {
            keyPath: ['worldId', 'sceneId', 'turnNumber'],
          });
        }
        // SimDeltas store
        if (!db.objectStoreNames.contains('simdeltas')) {
          db.createObjectStore('simdeltas', {
            keyPath: ['worldId', 'sceneId', 'version'],
          });
        }
      },
    });

    this.worldId = worldId;
    await this.loadDocuments();
  }

  private async loadDocuments(): Promise<void> {
    if (!this.db || !this.worldId) return;

    const docs = await this.db.getAllFromIndex(
      'documents',
      'byWorld',
      this.worldId
    );

    for (const doc of docs) {
      const { _worldId, ...docData } = doc as any;
      const coll = doc.type;
      const id = doc._id;

      if (!this.memoryCache.has(this.worldId!)) {
        this.memoryCache.set(this.worldId!, new Map());
      }
      const worldCache = this.memoryCache.get(this.worldId!)!;

      if (!worldCache.has(coll)) {
        worldCache.set(coll, new Map());
      }
      worldCache.get(coll)!.set(id, docData as Doc);
    }
  }

  get(coll: string, id: string): Doc | undefined {
    const worldCache = this.memoryCache.get(this.worldId!);
    return worldCache?.get(coll)?.get(id);
  }

  getAll(coll: string): Doc[] {
    const worldCache = this.memoryCache.get(this.worldId!);
    const collMap = worldCache?.get(coll);
    if (!collMap) return [];
    return Array.from(collMap.values());
  }

  set(coll: string, id: string, doc: Doc): void {
    // In-memory update
    if (!this.memoryCache.has(this.worldId!)) {
      this.memoryCache.set(this.worldId!, new Map());
    }
    const worldCache = this.memoryCache.get(this.worldId!)!;

    if (!worldCache.has(coll)) {
      worldCache.set(coll, new Map());
    }
    worldCache.get(coll)!.set(id, doc);

    // Buffer for batched write
    this.writeBuffer.push({ coll, id, doc });
    this.scheduleFlush();
  }

  delete(coll: string, id: string): void {
    const worldCache = this.memoryCache.get(this.worldId!);
    worldCache?.get(coll)?.delete(id);
    // Deletion is immediate in memory, written to disk on next flush
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => this.flush(), 500);
  }

  private async flush(): Promise<void> {
    if (!this.db || !this.worldId || this.writeBuffer.length === 0) {
      this.flushTimer = null;
      return;
    }

    const tx = this.db.transaction('documents', 'readwrite');
    for (const { doc } of this.writeBuffer) {
      const docWithMeta = { ...(doc as any), _worldId: this.worldId };
      await tx.store.put(docWithMeta);
    }
    await tx.done;

    this.writeBuffer = [];
    this.flushTimer = null;
  }

  async saveOpEnvelope(envelope: OpEnvelope): Promise<void> {
    if (!this.db || !this.worldId) return;
    await this.db.put('oplog', {
      worldId: this.worldId,
      ...envelope,
    });
  }

  async getOpsSince(seq: number): Promise<OpEnvelope[]> {
    if (!this.db || !this.worldId) return [];

    const tx = this.db.transaction('oplog', 'readonly');
    const range = IDBKeyRange.bound(
      [this.worldId, seq + 1],
      [this.worldId, Infinity]
    );
    const ops: OpEnvelope[] = [];

    for await (const cursor of tx.store.iterate(range)) {
      const { worldId, seq: _, ...envelope } = cursor.value as any;
      ops.push(envelope);
    }

    return ops;
  }

  async getLatestSeq(): Promise<number> {
    if (!this.db || !this.worldId) return 0;

    const tx = this.db.transaction('oplog', 'readonly');
    const range = IDBKeyRange.bound(
      [this.worldId, 0],
      [this.worldId, Infinity]
    );
    let maxSeq = 0;

    for await (const cursor of tx.store.iterate(range, 'prev')) {
      maxSeq = cursor.value.seq;
      break;
    }

    return maxSeq;
  }

  // --------------------------------------------------------------------------
  // Strategic Persistence (§8A)
  // --------------------------------------------------------------------------

  async saveCheckpoint(
    sceneId: string,
    turnNumber: number,
    checkpoint: Omit<Checkpoint, 'sceneId' | 'turnNumber'>
  ): Promise<void> {
    if (!this.db || !this.worldId) return;

    await this.db.put('checkpoints', {
      worldId: this.worldId,
      sceneId,
      turnNumber,
      pool: checkpoint.pool,
      unitStats: JSON.stringify(checkpoint.unitStats),
      seed: checkpoint.seed,
      rulesVersion: checkpoint.rulesVersion,
      hash: checkpoint.hash,
      createdAt: Date.now(),
    });
  }

  async getLatestCheckpoint(
    sceneId: string
  ): Promise<Omit<Checkpoint, 'sceneId' | 'turnNumber'> | null> {
    if (!this.db || !this.worldId) return null;

    const tx = this.db.transaction('checkpoints', 'readonly');
    const range = IDBKeyRange.bound(
      [this.worldId, sceneId, 0],
      [this.worldId, sceneId, Infinity]
    );
    let latest: Omit<Checkpoint, 'sceneId' | 'turnNumber'> | null = null;

    for await (const cursor of tx.store.iterate(range, 'prev')) {
      const val = cursor.value;
      latest = {
        pool: val.pool,
        unitStats: JSON.parse(val.unitStats),
        seed: val.seed,
        rulesVersion: val.rulesVersion,
        hash: val.hash,
      };
      break;
    }

    return latest;
  }

  async saveTurnReport(
    sceneId: string,
    turnNumber: number,
    report: TurnReport
  ): Promise<void> {
    if (!this.db || !this.worldId) return;

    const encoder = new TextEncoder();
    const data = encoder.encode(JSON.stringify(report));
    // In production, compress with fflate here

    await this.db.put('turnReports', {
      worldId: this.worldId,
      sceneId,
      turnNumber,
      data: data.buffer,
    });
  }

  async getTurnReport(
    sceneId: string,
    turnNumber: number
  ): Promise<TurnReport | null> {
    if (!this.db || !this.worldId) return null;

    const val = await this.db.get(
      'turnReports',
      [this.worldId, sceneId, turnNumber]
    );
    if (!val) return null;

    const decoder = new TextDecoder();
    return JSON.parse(decoder.decode(val.data));
  }

  async saveSimDelta(
    sceneId: string,
    version: number,
    delta: SimDelta
  ): Promise<void> {
    if (!this.db || !this.worldId) return;

    await this.db.put('simdeltas', {
      worldId: this.worldId,
      sceneId,
      version,
      bytes: delta.bytes.buffer as ArrayBuffer,
    });
  }

  async close(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      await this.flush();
    }
    this.db?.close();
    this.db = null;
  }
}

// ============================================================================
// OPFS Asset Storage
// ============================================================================

export class AssetStorage {
  private root: FileSystemDirectoryHandle | null = null;

  async open(worldId: string): Promise<void> {
    try {
      const root = await navigator.storage.getDirectory();
      const vttDir = await root.getDirectoryHandle('vtt', { create: true });
      this.root = await vttDir.getDirectoryHandle(worldId, { create: true });
    } catch (e) {
      console.warn('OPFS not available, assets will not persist');
    }
  }

  async saveAsset(hash: string, data: Uint8Array): Promise<void> {
    if (!this.root) return;

    const assetsDir = await this.root.getDirectoryHandle('assets', {
      create: true,
    });
    const fileHandle = await assetsDir.getFileHandle(hash, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(data.buffer as ArrayBuffer);
    await writable.close();
  }

  async loadAsset(hash: string): Promise<Uint8Array | null> {
    if (!this.root) return null;

    const assetsDir = await this.root.getDirectoryHandle('assets', {
      create: false,
    });
    const fileHandle = await assetsDir.getFileHandle(hash, { create: false });
    const file = await fileHandle.getFile();
    const arrayBuffer = await file.arrayBuffer();
    return new Uint8Array(arrayBuffer);
  }

  async assetExists(hash: string): Promise<boolean> {
    if (!this.root) return false;

    try {
      const assetsDir = await this.root.getDirectoryHandle('assets', {
        create: false,
      });
      await assetsDir.getFileHandle(hash, { create: false });
      return true;
    } catch {
      return false;
    }
  }
}

// ============================================================================
// Fog of War Storage
// ============================================================================

export class FogStore {
  private db: IDBPDatabase<VTTDBSchema> | null = null;
  private worldId: string | null = null;

  async open(worldId: string): Promise<void> {
    this.worldId = worldId;
    this.db = await openDB<VTTDBSchema>(DB_NAME, DB_VERSION);
  }

  async saveFog(sceneId: string, userId: string, pngBlob: Blob): Promise<void> {
    if (!this.db || !this.worldId) return;
    // IDB put for blob stores with composite key
    const tx = this.db.transaction('fog', 'readwrite');
    await tx.store.put(pngBlob, [this.worldId, sceneId, userId]);
    await tx.done;
  }

  async loadFog(
    sceneId: string,
    userId: string
  ): Promise<Blob | undefined> {
    if (!this.db || !this.worldId) return undefined;
    return this.db.get('fog', [this.worldId, sceneId, userId]);
  }
}

// ============================================================================
// World Export/Import
// ============================================================================

export interface WorldExport {
  world: World;
  documents: Record<string, Doc[]>;
  oplog: OpEnvelope[];
  checkpoints?: { sceneId: string; turnNumber: number; data: Checkpoint }[];
  reports?: { sceneId: string; turnNumber: number; data: TurnReport }[];
  manifest: {
    version: string;
    exportedAt: number;
    assetHashes: string[];
  };
}

export async function exportWorld(
  store: DocumentStore,
  worldId: string
): Promise<WorldExport> {
  const documents: Record<string, Doc[]> = {};
  const collections = [
    'users',
    'folders',
    'scenes',
    'actors',
    'items',
    'journals',
    'rollTables',
    'playlists',
    'macros',
    'cards',
    'combats',
    'messages',
    'factions',
    'armies',
    'turns',
  ];

  for (const coll of collections) {
    documents[coll] = store.getAll(coll);
  }

  // Get all asset hashes from documents
  const assetHashes = extractAssetHashes(documents);

  return {
    world: {
      _id: worldId,
      name: 'Exported World',
      system: 'mass-battle-basic',
      version: '0.1.0',
      users: [],
      folders: [],
      scenes: [],
      actors: [],
      items: [],
      journals: [],
      rollTables: [],
      playlists: [],
      macros: [],
      cards: [],
      combats: [],
      messages: [],
      settings: [],
      compendia: [],
      assetManifest: {
        type: 'AssetManifest',
        _id: 'manifest',
        name: 'Asset Manifest',
        ownership: { default: 0 },
        flags: {},
        system: { assets: {} },
      },
      factions: [],
      armies: [],
      turns: [],
      logistics: [],
    },
    documents,
    oplog: [], // Would need to fetch from IDB
    manifest: {
      version: '1.0',
      exportedAt: Date.now(),
      assetHashes,
    },
  };
}

function extractAssetHashes(documents: Record<string, Doc[]>): string[] {
  const hashes = new Set<string>();

  function walk(obj: any) {
    if (!obj || typeof obj !== 'object') return;

    if (Array.isArray(obj)) {
      obj.forEach(walk);
      return;
    }

    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (key === 'hash' && typeof val === 'string' && val.length === 64) {
        hashes.add(val);
      } else if (key === 'texture' && typeof val === 'string') {
        // Could be a hash or URL
        if (val.length === 64) hashes.add(val);
      }
      walk(val);
    }
  }

  for (const docs of Object.values(documents)) {
    docs.forEach(walk);
  }

  return Array.from(hashes);
}
