/**
 * ClientSync - Client synchronization engine (§5, §6)
 * 
 * Responsibilities:
 * - Connect to host via transport
 * - Send intents (optimistic local apply)
 * - Receive and apply ops from host
 * - Handle reconciliation/rejection
 * - Manage optimistic state
 * - Bridge to UI layer
 */

import type {
  Doc,
  Op,
  OpEnvelope,
  UserId,
  User,
  Transport,
  ClientToHostMessage,
  HostToClientMessage,
  SimSnapshotFrame,
} from '../core/types.js';

import { Hooks } from '../core/hooks.js';
import { encode, decode } from '@msgpack/msgpack';

export interface ClientSyncConfig {
  userId: UserId;
  user: User;
  transport: Transport;
  onSnapshot?: (data: { documents: Record<string, Doc[]>; simSnapshot?: SimSnapshotFrame }) => void;
  onOps?: (envelopes: OpEnvelope[]) => void;
  onRejected?: (txId: string, reason: string) => void;
}

interface PendingIntent {
  txId: string;
  ops: Op[];
  timestamp: number;
  resolved: boolean;
}

export class ClientSync {
  private config: ClientSyncConfig;
  private pendingIntents: Map<string, PendingIntent> = new Map();
  private lastSeq: number = 0;
  private connected: boolean = false;
  private optimisticDocs: Map<string, Map<string, Doc>> = new Map();

  constructor(config: ClientSyncConfig) {
    this.config = config;
    this.setupTransport();
  }

  private setupTransport(): void {
    const { transport } = this.config;

    transport.onMessage((_sessionId: string, _channel: string, _bytes: Uint8Array) => {
      try {
        const msg = decode(_bytes) as HostToClientMessage;
        this.handleHostMessage(msg);
      } catch (err) {
        console.error('Failed to decode message:', err);
      }
    });

    // Note: Transport doesn't have onClose callback in our interface
    // Connection status is managed via welcome/kick/ban messages

    // Send hello to initiate connection
    this.sendHello();
  }

  private sendHello(): void {
    const msg: ClientToHostMessage = {
      type: 'hello',
      pubkey: this.config.userId,
      displayName: this.config.user.name,
      sig: new Uint8Array(), // In real impl, sign with private key
    };
    this.config.transport.send(this.config.userId, 'ops', encode(msg));
  }

  private handleHostMessage(msg: HostToClientMessage): void {
    switch (msg.type) {
      case 'welcome': {
        this.connected = true;
        Hooks.callAll('connected', msg.userId);
        break;
      }
      case 'snapshot': {
        this.handleSnapshot(msg);
        break;
      }
      case 'ops': {
        this.handleOps(msg.envelopes);
        break;
      }
      case 'rejected': {
        this.handleRejected(msg.txId, msg.reason);
        break;
      }
      case 'ephemeral': {
        Hooks.callAll('ephemeral', 'host', msg.kind, msg.data);
        break;
      }
      case 'sim.delta': {
        Hooks.callAll('sim.delta', msg.sceneId, msg.from, msg.to, msg.bytes);
        break;
      }
      case 'sim.snapshot': {
        Hooks.callAll('sim.snapshot', msg.sceneId, msg.version, msg.bytes);
        break;
      }
      case 'turn.phase': {
        Hooks.callAll('turn.phase', msg.turnId, msg.phase, undefined, msg.readyUsers);
        break;
      }
      case 'turn.report': {
        Hooks.callAll('turn.report', msg.turnId, msg.report);
        break;
      }
      case 'asset.chunk': {
        Hooks.callAll('asset.chunk', msg.hash, msg.chunk, msg.offset);
        break;
      }
      case 'clock': {
        // Calculate clock offset
        const offset = msg.hostTime - Date.now();
        Hooks.callAll('clock', offset);
        break;
      }
      case 'kick': {
        Hooks.callAll('kick', msg.reason);
        break;
      }
      case 'ban': {
        Hooks.callAll('ban', msg.reason);
        break;
      }
      case 'report.detail.page': {
        // Handle report detail page message if needed
        break;
      }
    }
  }

  private handleSnapshot(msg: Extract<HostToClientMessage, { type: 'snapshot' }>): void {
    this.lastSeq = msg.seq;
    
    if (this.config.onSnapshot) {
      this.config.onSnapshot({
        documents: msg.world as Record<string, Doc[]>,
      });
    }

    Hooks.callAll('snapshot', msg.world as Record<string, Doc[]>, msg.seq);
  }

  private handleOps(envelopes: OpEnvelope[]): void {
    for (const envelope of envelopes) {
      // Apply ops
      for (const op of envelope.ops) {
        this.applyOp(op);
      }

      // Clear pending intents that match
      for (const [_txId, pending] of this.pendingIntents) {
        if (pending.txId === envelope.txId || pending.timestamp < envelope.ts) {
          pending.resolved = true;
        }
      }
    }

    if (this.config.onOps) {
      this.config.onOps(envelopes);
    }

    Hooks.callAll('ops', envelopes, true);
  }

  private applyOp(op: Op): void {
    // Apply op to local store via hooks
    // The DocumentStore will handle the actual mutation
    switch (op.kind) {
      case 'create':
        Hooks.callAll(`create${op.coll}` as any, op.data);
        break;
      case 'update':
        Hooks.callAll(`update${op.ref.coll}` as any, op.diff);
        break;
      case 'delete':
        Hooks.callAll(`delete${op.ref.coll}` as any, op.ref.id);
        break;
    }
  }

  private handleRejected(txId: string, reason: string): void {
    const pending = this.pendingIntents.get(txId);
    if (pending) {
      // Rollback optimistic changes
      this.rollbackOps(pending.ops);
      this.pendingIntents.delete(txId);
    }

    if (this.config.onRejected) {
      this.config.onRejected(txId, reason);
    }

    Hooks.callAll('rejected', txId, reason);
  }

  private rollbackOps(ops: Op[]): void {
    // Remove optimistic docs
    for (const op of ops) {
      if (op.kind === 'create') {
        const collMap = this.optimisticDocs.get(op.coll);
        if (collMap) {
          collMap.delete(op.data._id);
        }
      }
    }
  }

  public sendIntent(ops: Op[], optimistic: boolean = true): string {
    const txId = crypto.randomUUID();
    
    if (optimistic) {
      // Apply locally immediately
      for (const op of ops) {
        this.applyOpOptimistic(op);
      }
      
      this.pendingIntents.set(txId, {
        txId,
        ops,
        timestamp: Date.now(),
        resolved: false,
      });
    }

    const msg: ClientToHostMessage = {
      type: 'intent',
      txId,
      ops,
    };
    this.config.transport.send(this.config.userId, 'ops', encode(msg));

    return txId;
  }

  private applyOpOptimistic(op: Op): void {
    switch (op.kind) {
      case 'create': {
        if (!this.optimisticDocs.has(op.coll)) {
          this.optimisticDocs.set(op.coll, new Map());
        }
        this.optimisticDocs.get(op.coll)!.set(op.data._id, op.data);
        Hooks.callAll(`create${op.coll}` as any, op.data);
        break;
      }
      case 'update': {
        Hooks.callAll(`update${op.ref.coll}` as any, op.diff);
        break;
      }
      case 'delete': {
        Hooks.callAll(`delete${op.ref.coll}` as any, op.ref.id);
        break;
      }
    }
  }

  public sendRoll(formula: string, _label?: string, _whisper?: UserId[]): string {
    const txId = crypto.randomUUID();
    
    const msg: ClientToHostMessage = {
      type: 'roll',
      formula,
      mode: 'normal',
    };
    this.config.transport.send(this.config.userId, 'ops', encode(msg));
    
    return txId;
  }

  public sendEphemeral(kind: 'cursor' | 'ping' | 'drag' | 'ruler' | 'typing', data: unknown): void {
    const msg: ClientToHostMessage = {
      type: 'ephemeral',
      kind,
      data,
    };
    this.config.transport.send(this.config.userId, 'ephemeral', encode(msg));
  }

  public sendTurnReady(turnId: string, ready: boolean): void {
    const msg: ClientToHostMessage = {
      type: 'turn.ready',
      turnId,
      ready,
    };
    this.config.transport.send(this.config.userId, 'ops', encode(msg));
  }

  public sendSimControl(action: 'pause' | 'resume' | 'rate' | 'advance' | 'next' | 'undoTurn' | 'mode', rate?: number, mode?: 'stepwise' | 'realtime'): void {
    const msg: ClientToHostMessage = {
      type: 'sim.control',
      action,
      ...(rate !== undefined && { rate }),
      ...(mode !== undefined && { mode }),
    };
    this.config.transport.send(this.config.userId, 'ops', encode(msg));
  }

  public sendAssetRequest(hash: string, offset?: number): void {
    const msg: ClientToHostMessage = {
      type: 'asset.get',
      hash,
      ...(offset !== undefined && { offset }),
    };
    this.config.transport.send(this.config.userId, 'assets', encode(msg));
  }

  public sendFogUpdate(sceneId: string, data: Uint8Array): void {
    const msg: ClientToHostMessage = {
      type: 'fog.put',
      sceneId,
      data,
    };
    this.config.transport.send(this.config.userId, 'ops', encode(msg));
  }

  public requestReportDetail(turnId: string, unitId?: string, page?: number): void {
    const msg: ClientToHostMessage = {
      type: 'report.detail',
      turnId,
      ...(unitId !== undefined && { unitId }),
      page: page ?? 0,
    };
    this.config.transport.send(this.config.userId, 'ops', encode(msg));
  }

  public requestSimSnapshot(sceneId: string): void {
    const msg: ClientToHostMessage = {
      type: 'sim.snapshot.get',
      sceneId,
    };
    this.config.transport.send(this.config.userId, 'sim', encode(msg));
  }

  public getLastSeq(): number {
    return this.lastSeq;
  }

  public isConnected(): boolean {
    return this.connected;
  }
}

export function createClientSync(config: ClientSyncConfig): ClientSync {
  return new ClientSync(config);
}

export default ClientSync;
