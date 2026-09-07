/**
 * VTT Serverless - Typed EventBus
 * 
 * Type-safe event bus for inter-layer communication.
 */

export type EventCallback<T = unknown> = (data: T) => void | Promise<void>;

export interface EventMap {
  "document:create": { coll: string; id: string; data: unknown };
  "document:update": { coll: string; id: string; diff: Record<string, unknown> };
  "document:delete": { coll: string; id: string };
  "sync:intent": { txId: string; ops: unknown[] };
  "sync:commit": { seq: number; txId: string; ops: unknown[] };
  "sync:rejected": { txId: string; reason: string };
  "sync:snapshot": { seq: number; documents: unknown };
  "net:connect": { peerId: string };
  "net:disconnect": { peerId: string; reason?: string };
  "net:message": { from: string; channel: string; data: unknown };
  "canvas:init": { sceneId: string };
  "canvas:ready": { sceneId: string };
  "canvas:redraw": { layer?: string };
  "token:move": { tokenId: string; x: number; y: number; rotation: number };
  "token:update": { tokenId: string; diff: Record<string, unknown> };
  "sim:start": { turnId: string; mode: string };
  "sim:end": { turnId: string; report: unknown };
  "sim:delta": { sceneId: string; from: number; to: number };
  "sim:snapshot": { sceneId: string; version: number };
  "turn:phase": { turnId: string; phase: string };
  "turn:ready": { turnId: string; userId: string; ready: boolean };
  "asset:request": { assetId: string; priority: string };
  "asset:loaded": { assetId: string; url: string };
  "asset:error": { assetId: string; error: string };
  "ui:notification": { message: string; type: "info" | "success" | "warning" | "error" };
  "ui:dialog:open": { id: string; title: string };
  "ui:dialog:close": { id: string };
}

export interface EventHandler<T = unknown> {
  callback: EventCallback<T>;
  once: boolean;
}

export interface EventOptions {
  once?: boolean;
}

type ListenerSet = Set<{ callback: EventCallback; once: boolean }>;

export class EventBus {
  private listeners: Map<string, ListenerSet> = new Map();

  on<K extends keyof EventMap>(event: K, callback: EventCallback<EventMap[K]>, options?: EventOptions): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add({ callback: callback as EventCallback, once: options?.once ?? false });
  }

  off<K extends keyof EventMap>(event: K, callback: EventCallback<EventMap[K]>): void {
    const eventListeners = this.listeners.get(event);
    if (!eventListeners) return;
    for (const entry of eventListeners) {
      if (entry.callback === callback) {
        eventListeners.delete(entry);
        break;
      }
    }
    if (eventListeners.size === 0) {
      this.listeners.delete(event);
    }
  }

  emit<K extends keyof EventMap>(event: K, data: EventMap[K]): void {
    const eventListeners = this.listeners.get(event);
    if (!eventListeners) return;
    const toRemove: ListenerSet = new Set();
    for (const entry of eventListeners) {
      try {
        (entry.callback as EventCallback<EventMap[K]>)(data);
        if (entry.once) toRemove.add(entry);
      } catch (error) {
        console.error(`Error in event "${event}":`, error);
      }
    }
    for (const entry of toRemove) {
      eventListeners.delete(entry);
    }
  }

  once<K extends keyof EventMap>(event: K, callback: EventCallback<EventMap[K]>): void {
    this.on(event, callback, { once: true });
  }

  clear(): void {
    this.listeners.clear();
  }

  listenerCount<K extends keyof EventMap>(event: K): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}

export function createEventBus(): EventBus {
  return new EventBus();
}

export const eventBus = new EventBus();
export default eventBus;
