/**
 * HostSync - Authoritative host synchronization engine (§5, §5A)
 * 
 * Responsibilities:
 * - Validate intents from clients (permissions, schema, invariants)
 * - Apply ops to DocumentStore with monotonic seq
 * - Append to OpLog
 * - Project per-user filtered commits
 * - Broadcast to connected clients
 * - Manage SimWorker bridge for strategic simulation
 * - Drive TurnEngine for stepwise/realtime modes
 */

import type {
  Doc,
  Op,
  OpEnvelope,
  UserId,
  User,
  CanFunction,
  Transport,
  ClientToHostMessage,
  HostToClientMessage,
  SimDelta,
  AssetManifest,
  UserRole,
} from '../core/types.js';
import type { ChannelKind } from '../net/transport.js';
import type {
  WelcomeMessage,
  SnapshotMessage,
  OpsMessage,
  RejectedMessage,
  EphemeralHostMessage,
  TurnPhaseMessage,
  RelayFrameMessage,
  SimDeltaMessage,
} from '../core/types.js';
import { can as canFn } from '../core/permissions.js';
import { Hooks } from '../core/hooks.js';
import { DocumentStore } from '../storage/index.js';
import { encode, decode } from '@msgpack/msgpack';

interface ConnectedClient {
  userId: UserId;
  user: User;
  lastSeq: number;
  transport: Transport;
}

export interface HostSyncConfig {
  worldId: string;
  documentStore: DocumentStore;
  can: CanFunction;
  simWorkerPath?: string;
}

export class HostSync {
  private config: HostSyncConfig;
  private clients: Map<string, ConnectedClient> = new Map();
  private currentSeq: number = 0;
  private simWorker: Worker | null = null;
  private turnEngineState: 'orders' | 'resolution' | 'report' = 'orders';
  private readyUsers: Set<UserId> = new Set();

  constructor(config: HostSyncConfig) {
    this.config = config;
    this.loadOpLogState();
    if (config.simWorkerPath) {
      this.initSimWorker(config.simWorkerPath);
    }
  }

  private async loadOpLogState(): Promise<void> {
    // For now, start at seq 0 - will be implemented with storage
    this.currentSeq = 0;
  }

  private initSimWorker(workerPath: string): void {
    try {
      this.simWorker = new Worker(new URL(workerPath, import.meta.url));
      this.simWorker.onmessage = (e) => this.handleSimWorkerMessage(e);
      this.simWorker.onerror = (e) => {
        console.error('SimWorker error:', e);
      };
      this.simWorker.postMessage({ type: 'init', worldId: this.config.worldId });
    } catch (err) {
      console.warn('SimWorker not available:', err);
      this.simWorker = null;
    }
  }

  private handleSimWorkerMessage(event: MessageEvent): void {
    const msg = event.data;
    switch (msg.type) {
      case 'ready':
        break;
      case 'turnResult':
        this.handleTurnResolutionResult(msg.result);
        break;
      case 'tickResult':
        this.handleTickResult(msg.delta);
        break;
      default:
        console.warn('Unknown SimWorker message type:', msg.type);
    }
  }

  public addClient(userId: UserId, user: User, transport: Transport, lastSeq: number = 0): void {
    const client: ConnectedClient = { userId, user, lastSeq, transport };
    this.clients.set(userId, client);
    
    transport.onMessage((_sessionId: string, _channel: ChannelKind, bytes: Uint8Array) => {
      try {
        const msg = decode(bytes) as ClientToHostMessage;
        this.handleClientMessage(userId, msg);
      } catch (err) {
        console.error('Failed to decode message:', err);
      }
    });
  }

  // private removeClient(userId: UserId): void {
  //   this.clients.delete(userId);
  //   this.readyUsers.delete(userId);
  // }

  private handleClientMessage(userId: UserId, msg: ClientToHostMessage): void {
    const client = this.clients.get(userId);
    if (!client) return;

    switch (msg.type) {
      case 'hello': {
        this.handleHello(userId, client.user);
        break;
      }
      case 'intent': {
        this.handleIntent(userId, msg.ops, msg.txId);
        break;
      }
      case 'roll': {
        this.handleRoll(userId, msg.formula, msg.mode);
        break;
      }
      case 'ephemeral': {
        this.broadcastEphemeral(userId, msg.kind, msg.data, msg.sceneId);
        break;
      }
      case 'asset.get': {
        this.handleAssetGet(userId, msg.hash, msg.offset);
        break;
      }
      case 'fog.put': {
        this.handleFogPut(userId, msg.sceneId, msg.data);
        break;
      }
      case 'turn.ready': {
        this.handleTurnReady(userId, msg.turnId, msg.ready);
        break;
      }
      case 'sim.control': {
        this.handleSimControl(userId, msg.action, msg.rate, msg.mode);
        break;
      }
      case 'report.detail': {
        this.handleReportDetail(userId, msg.turnId, msg.unitId, msg.page);
        break;
      }
      case 'sim.snapshot.get': {
        this.handleSimSnapshotGet(userId, msg.sceneId);
        break;
      }
      case 'relay.offer': {
        // Handle relay offer - forward to target peer
        this.handleRelayOffer(userId, msg.targetPeerId, msg.offer);
        break;
      }
      default: {
        const _exhaustive: never = msg;
        console.warn('Unknown message type:', (_exhaustive as any).type);
      }
    }
  }

  private handleHello(userId: UserId, user: User): void {
    const client = this.clients.get(userId);
    if (!client) return;

    // Send welcome message
    const welcome: WelcomeMessage = {
      type: 'welcome',
      userId,
      role: (user.system as any).role || 'player',
      worldId: this.config.worldId,
    };
    client.transport.send(userId, 'ops', encode(welcome));

    // Send snapshot
    const snapshot = this.buildSnapshot();
    const snapshotMsg: SnapshotMessage = {
      type: 'snapshot',
      seq: this.currentSeq,
      world: snapshot.documents,
      ...(snapshot.assetManifest && { assetManifest: snapshot.assetManifest as any }),
    };
    client.transport.send(userId, 'ops', encode(snapshotMsg));
  }

  private buildSnapshot(): { documents: Record<string, Doc[]>; assetManifest?: AssetManifest } {
    const collections = [
      'users', 'folders', 'scenes', 'actors', 'items', 'journals',
      'rollTables', 'playlists', 'macros', 'cards', 'combats', 'messages',
      'factions', 'armies', 'units', 'turns',
    ];
    
    const documents: Record<string, Doc[]> = {};
    for (const coll of collections) {
      documents[coll] = this.config.documentStore.getAll(coll);
    }

    return { documents };
  }

  private async handleIntent(userId: UserId, ops: Op[], txId: string): Promise<void> {
    const client = this.clients.get(userId);
    if (!client) return;

    // Validate permissions for each op
    for (const op of ops) {
      if (!this.validateOp(userId, op)) {
        const rejected: RejectedMessage = {
          type: 'rejected',
          txId,
          reason: 'Permission denied',
        };
        client.transport.send(userId, 'ops', encode(rejected));
        return;
      }
    }

    // Apply ops and create envelope
    const envelope: OpEnvelope = {
      seq: ++this.currentSeq,
      ts: Date.now(),
      by: userId,
      ops,
      txId,
    };

    // Apply to document store
    this.applyOps(envelope);

    // Broadcast commit to all clients
    this.broadcastCommit(envelope);
  }

  private validateOp(userId: UserId, op: Op): boolean {
    const user = this.clients.get(userId)?.user;
    if (!user) return false;

    // GM can do everything
    const userRole = user.system.role as UserRole;
    if (userRole === 'GM') return true;

    // Check permissions based on op type
    switch (op.kind) {
      case 'create':
        // Simplified permission check
        return true;
      case 'update': {
        const doc = this.config.documentStore.get(op.ref.coll, op.ref.id);
        if (!doc) return false;
        return canFn({ user, action: 'update', doc });
      }
      case 'delete': {
        const doc = this.config.documentStore.get(op.ref.coll, op.ref.id);
        if (!doc) return false;
        return canFn({ user, action: 'delete', doc });
      }
    }
  }

  private applyOps(envelope: OpEnvelope): void {
    for (const op of envelope.ops) {
      switch (op.kind) {
        case 'create': {
          const doc: Doc = {
            ...op.data,
            _id: op.data._id || crypto.randomUUID(),
          };
          this.config.documentStore.set(op.coll, doc._id, doc);
          break;
        }
        case 'update': {
          const doc = this.config.documentStore.get(op.ref.coll, op.ref.id);
          if (doc) {
            const updated = { ...doc, ...op.diff };
            this.config.documentStore.set(op.ref.coll, op.ref.id, updated);
          }
          break;
        }
        case 'delete': {
          this.config.documentStore.delete(op.ref.coll, op.ref.id);
          break;
        }
      }
    }

    Hooks.callAll('postCommit', envelope);
  }

  private broadcastCommit(envelope: OpEnvelope): void {
    const projected = this.projectOps(envelope);
    
    for (const [userId, client] of this.clients) {
      const userProjected = projected.get(userId) || envelope;
      const msg: OpsMessage = {
        type: 'ops',
        envelopes: [userProjected],
      };
      client.transport.send(userId, 'ops', encode(msg));
    }
  }

  private projectOps(envelope: OpEnvelope): Map<UserId, OpEnvelope> {
    const result = new Map<UserId, OpEnvelope>();
    
    for (const [userId, client] of this.clients) {
      // Filter ops based on user's permissions and visibility
      const filteredOps = envelope.ops.filter(op => this.canSeeOp(client.user, op));
      
      if (filteredOps.length > 0) {
        result.set(userId, {
          ...envelope,
          ops: filteredOps,
        });
      }
    }
    
    return result;
  }

  private canSeeOp(_user: User, _op: Op): boolean {
    // Simplified projection - in production this would be more sophisticated
    return true;
  }

  private handleRoll(userId: UserId, formula: string, _mode?: 'normal' | 'commit-reveal'): void {
    // Resolve roll on host
    const result = this.resolveRoll(formula);
    
    console.log(`Roll from ${userId}: ${formula} = ${result}`);
  }

  private resolveRoll(formula: string): number {
    // Simple dice roll implementation
    const match = formula.match(/(\d+)d(\d+)([+-]\d+)?/);
    if (match) {
      const [, countStr, sidesStr, modifier] = match;
      const count = parseInt(countStr ?? '0');
      const sides = parseInt(sidesStr ?? '6');
      let total = 0;
      for (let i = 0; i < count; i++) {
        total += Math.floor(Math.random() * sides) + 1;
      }
      if (modifier) {
        total += parseInt(modifier);
      }
      return total;
    }
    return 0;
  }

  private broadcastEphemeral(fromUserId: UserId, kind: 'cursor' | 'ping' | 'drag' | 'ruler' | 'typing', data: unknown, sceneId?: string): void {
    const msg: EphemeralHostMessage = {
      type: 'ephemeral',
      from: fromUserId,
      kind,
      data,
      sceneId: sceneId ?? '',
    };
    this.broadcastToAll('ephemeral', msg);
  }

  private handleAssetGet(_userId: UserId, _hash: string, _offset?: number): void {
    // In production, fetch asset from OPFS and send chunks
    console.log('Asset request:', _hash, _offset);
  }

  private handleFogPut(_userId: UserId, sceneId: string, _data: Uint8Array): void {
    // Store fog of war data
    console.log('Fog update:', sceneId, _userId);
  }

  private handleTurnReady(userId: UserId, turnId: string, ready: boolean): void {
    if (ready) {
      this.readyUsers.add(userId);
    } else {
      this.readyUsers.delete(userId);
    }

    // Notify all clients of updated ready state
    const msg: TurnPhaseMessage = {
      type: 'turn.phase',
      turnId,
      phase: this.turnEngineState as any,
      readyUsers: Array.from(this.readyUsers),
    };
    this.broadcastToAll('ops', msg);
  }

  private handleSimControl(userId: UserId, action: 'pause' | 'resume' | 'rate' | 'advance' | 'next' | 'undoTurn' | 'mode', rate?: number, mode?: 'stepwise' | 'realtime'): void {
    // GM-only control commands
    const client = this.clients.get(userId);
    if (!client) return;
    const userRole = client.user.system.role as UserRole;
    if (userRole !== 'GM') return;

    if (this.simWorker) {
      this.simWorker.postMessage({ type: 'control', action, rate, mode });
    }
  }

  private handleReportDetail(_userId: UserId, _turnId: string, _unitId?: string, _page?: number): void {
    // Send detailed turn report page
    console.log('Report detail request:', _turnId, _unitId, _page);
  }

  private handleSimSnapshotGet(_userId: UserId, _sceneId: string): void {
    // Send simulation snapshot
    console.log('Sim snapshot request:', _sceneId);
  }

  private handleRelayOffer(userId: UserId, targetPeerId: string, offer: RTCSessionDescriptionInit): void {
    // Forward relay offer to target peer
    const targetClient = this.clients.get(targetPeerId);
    if (targetClient) {
      const msg: RelayFrameMessage = {
        type: 'relay.frame',
        originalFrom: userId,
        originalTo: targetPeerId,
        channel: 'ops',
        bytes: encode(offer),
      };
      targetClient.transport.send(targetPeerId, 'ops', encode(msg));
    }
  }

  private handleTurnResolutionResult(_result: unknown): void {
    // Process turn resolution from SimWorker
    this.turnEngineState = 'report';
  }

  private handleTickResult(delta: SimDelta): void {
    // Broadcast simulation delta
    const msg: SimDeltaMessage = {
      type: 'sim.delta',
      sceneId: 'scene-1',
      fromVersion: delta.fromVersion,
      toVersion: delta.toVersion,
      bytes: delta.bytes,
    } as any;
    this.broadcastToAll('sim', msg);
  }

  private broadcastToAll(channel: ChannelKind, msg: HostToClientMessage): void {
    const encoded = encode(msg);
    for (const client of this.clients.values()) {
      client.transport.send(client.userId, channel, encoded);
    }
  }

  public getCurrentSeq(): number {
    return this.currentSeq;
  }

  public getConnectedClients(): UserId[] {
    return Array.from(this.clients.keys());
  }
}
