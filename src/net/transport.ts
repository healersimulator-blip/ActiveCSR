/**
 * Network Layer - Transport interface
 * §6 Networking - Transport abstraction
 */

/**
 * Channel types for WebRTC DataChannels
 */
export type ChannelKind = 'ops' | 'ephemeral' | 'assets' | 'sim';

/**
 * Transport interface - abstracts WebRTC and in-memory transports
 */
export interface Transport {
  /**
   * Send bytes on a specific channel
   */
  send(sessionId: string, channel: ChannelKind, bytes: Uint8Array): void;
  
  /**
   * Register message handler
   */
  onMessage(handler: (sessionId: string, channel: ChannelKind, bytes: Uint8Array) => void): void;
  
  /**
   * Close the transport
   */
  close(): void;
  
  /**
   * Get transport statistics
   */
  stats(): TransportStats;
}

export interface TransportStats {
  sentBytes: number;
  receivedBytes: number;
  messagesSent: number;
  messagesReceived: number;
  latency?: number;
}

/**
 * In-memory transport for GM tab (Host Core + Client Core connected locally)
 * Implements the same Transport interface as WebRTC
 */
export class InMemoryTransport implements Transport {
  private messageHandler: ((sessionId: string, channel: ChannelKind, bytes: Uint8Array) => void) | null = null;
  private _stats: TransportStats = {
    sentBytes: 0,
    receivedBytes: 0,
    messagesSent: 0,
    messagesReceived: 0,
  };
  
  send(sessionId: string, channel: ChannelKind, bytes: Uint8Array): void {
    this._stats.sentBytes += bytes.length;
    this._stats.messagesSent++;
    
    // Deliver immediately to handler
    if (this.messageHandler) {
      this._stats.receivedBytes += bytes.length;
      this._stats.messagesReceived++;
      this.messageHandler(sessionId, channel, bytes);
    }
  }
  
  onMessage(handler: (sessionId: string, channel: ChannelKind, bytes: Uint8Array) => void): void {
    this.messageHandler = handler;
  }
  
  close(): void {
    this.messageHandler = null;
  }
  
  stats(): TransportStats {
    return { ...this._stats };
  }
}

/**
 * WebRTC Transport - wraps RTCPeerConnection with channel management
 * Will be implemented in Milestone 1 after signaling adapters
 */
export class WebRTCTransport implements Transport {
  private connection: RTCPeerConnection | null = null;
  private channels: Map<ChannelKind, RTCDataChannel> = new Map();
  private messageHandler: ((sessionId: string, channel: ChannelKind, bytes: Uint8Array) => void) | null = null;
  private _stats: TransportStats = {
    sentBytes: 0,
    receivedBytes: 0,
    messagesSent: 0,
    messagesReceived: 0,
  };
  
  async create(host: boolean): Promise<void> {
    this.connection = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });
    
    // Create data channels
    const channels: ChannelKind[] = ['ops', 'ephemeral', 'assets', 'sim'];
    for (const kind of channels) {
      const channel = this.connection.createDataChannel(kind, {
        ordered: kind !== 'ephemeral',
        maxRetransmits: kind === 'ephemeral' ? 0 : undefined,
      } as RTCDataChannelInit);
      
      channel.onopen = () => {
        console.log(`Channel ${kind} opened`);
      };
      
      channel.onmessage = (event) => {
        if (this.messageHandler) {
          const bytes = event.data instanceof ArrayBuffer 
            ? new Uint8Array(event.data)
            : new Uint8Array(event.data.buffer);
          
          this._stats.receivedBytes += bytes.length;
          this._stats.messagesReceived++;
          this.messageHandler('remote', kind, bytes);
        }
      };
      
      this.channels.set(kind, channel);
    }
    
    if (!host) {
      this.connection.ondatachannel = (event) => {
        const kind = event.channel.label as ChannelKind;
        event.channel.onmessage = (e) => {
          if (this.messageHandler) {
            const bytes = e.data instanceof ArrayBuffer
              ? new Uint8Array(e.data)
              : new Uint8Array(e.data.buffer);
            
            this._stats.receivedBytes += bytes.length;
            this._stats.messagesReceived++;
            this.messageHandler('remote', kind, bytes);
          }
        };
        this.channels.set(kind, event.channel);
      };
    }
  }
  
  send(_sessionId: string, channel: ChannelKind, bytes: Uint8Array): void {
    const dc = this.channels.get(channel);
    if (!dc || dc.readyState !== 'open') {
      console.warn(`Cannot send on channel ${channel}: readyState=${dc?.readyState}`);
      return;
    }
    
    // Convert to ArrayBuffer for DataChannel
    const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    dc.send(arrayBuffer);
    this._stats.sentBytes += bytes.length;
    this._stats.messagesSent++;
  }
  
  onMessage(handler: (sessionId: string, channel: ChannelKind, bytes: Uint8Array) => void): void {
    this.messageHandler = handler;
  }
  
  close(): void {
    for (const channel of this.channels.values()) {
      channel.close();
    }
    this.channels.clear();
    if (this.connection) {
      this.connection.close();
      this.connection = null;
    }
  }
  
  getPeerConnection(): RTCPeerConnection | null {
    return this.connection;
  }
  
  async createOffer(): Promise<RTCSessionDescriptionInit> {
    if (!this.connection) throw new Error('Transport not initialized');
    const offer = await this.connection.createOffer();
    await this.connection.setLocalDescription(offer);
    return offer;
  }
  
  async setOffer(offer: RTCSessionDescriptionInit): Promise<RTCSessionDescriptionInit> {
    if (!this.connection) throw new Error('Transport not initialized');
    await this.connection.setRemoteDescription(offer);
    const answer = await this.connection.createAnswer();
    await this.connection.setLocalDescription(answer);
    return answer;
  }
  
  async setAnswer(answer: RTCSessionDescriptionInit): Promise<void> {
    if (!this.connection) throw new Error('Transport not initialized');
    await this.connection.setRemoteDescription(answer);
  }
  
  stats(): TransportStats {
    return { ...this._stats };
  }
}
