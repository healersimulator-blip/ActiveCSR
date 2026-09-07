/**
 * Network Layer - PeerSession, SignalingAdapters, Transports
 * §6 Networking
 */

import type { ChannelKind } from './transport';
import { InMemoryTransport } from './transport';

export { InMemoryTransport, WebRTCTransport } from './transport';
export type { Transport, TransportStats, ChannelKind } from './transport';

/**
 * PeerSession - manages a single peer connection to the host
 */
export interface PeerSession {
  sessionId: string;
  userId: string;
  send(channel: ChannelKind, bytes: Uint8Array): void;
  close(): void;
  stats(): { latency?: number; packetLoss?: number };
}

/**
 * Simple in-memory peer session for GM tab
 */
export class InMemoryPeerSession implements PeerSession {
  constructor(
    public readonly sessionId: string,
    public readonly userId: string,
    private transport: InMemoryTransport
  ) {}
  
  send(channel: ChannelKind, bytes: Uint8Array): void {
    this.transport.send(this.sessionId, channel, bytes);
  }
  
  close(): void {
    // No-op for in-memory
  }
  
  stats(): { latency?: number; packetLoss?: number } {
    return {};
  }
}

