import type { SignalingAdapter, SignalMsg } from '../../core/types.js';

/**
 * Manual Signaling Adapter (§6.2)
 * 
 * Non-trickle ICE with pre-gathered candidates.
 * Users copy/paste offers/answers as JSON or scan QR codes.
 * Always available as fallback when other adapters fail.
 */
export class ManualSignalingAdapter implements SignalingAdapter {
  private _onMessageCb: ((from: string, msg: SignalMsg) => void) | null = null;
  private _roomId: string | null = null;
  private _key: CryptoKey | null = null;

  async open(roomId: string, key: CryptoKey): Promise<void> {
    this._roomId = roomId;
    this._key = key;
    console.log('[ManualSignaling] Opened room', roomId);
    // No network connection needed - purely UI-based exchange
  }

  async send(to: string, msg: SignalMsg): Promise<void> {
    // In manual mode, "sending" means displaying the message for the user to copy
    // The actual transmission happens via clipboard/QR outside the app
    const encoded = JSON.stringify(msg);
    console.log(`[ManualSignaling] Message for ${to}:`, encoded);
    
    // Dispatch custom event for UI to capture and display
    window.dispatchEvent(new CustomEvent('manual-signal-out', {
      detail: { to, data: encoded, roomId: this._roomId }
    }));
  }

  onMessage(cb: (from: string, msg: SignalMsg) => void): void {
    this._onMessageCb = cb;
  }

  /**
   * Called by UI when user pastes incoming signal data
   */
  receiveIncoming(from: string, data: string): void {
    try {
      const msg = JSON.parse(data) as SignalMsg;
      if (this._onMessageCb) {
        this._onMessageCb(from, msg);
      }
    } catch (err) {
      console.error('[ManualSignaling] Failed to parse incoming signal:', err);
    }
  }

  close(): void {
    this._roomId = null;
    this._key = null;
    this._onMessageCb = null;
    console.log('[ManualSignaling] Closed');
  }

  /**
   * Generate QR code data URL for an offer/answer
   */
  static generateQRData(data: string): string {
    return `vtt-signal:${data}`;
  }

  /**
   * Parse QR code data
   */
  static parseQRData(code: string): string | null {
    if (code.startsWith('vtt-signal:')) {
      return code.slice(11);
    }
    return null;
  }
}
