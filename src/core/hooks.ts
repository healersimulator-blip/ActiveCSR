/**
 * VTT Serverless - Hooks System
 * 
 * Foundry-style event hooks for cross-module communication.
 */

import type { HookCallback, HookEvents } from "./types.js";

type ListenerEntry = {
  callback: HookCallback;
  once: boolean;
};

const listeners: Map<string, Set<ListenerEntry>> = new Map();

export function on<K extends keyof HookEvents>(hook: K & string, callback: HookCallback): void {
  if (!listeners.has(hook)) {
    listeners.set(hook, new Set());
  }
  listeners.get(hook)!.add({ callback: callback as HookCallback, once: false });
}

export function off<K extends keyof HookEvents>(hook: K & string, callback: HookCallback): void {
  const hookListeners = listeners.get(hook);
  if (!hookListeners) return;
  for (const entry of hookListeners) {
    if (entry.callback === callback) {
      hookListeners.delete(entry);
      break;
    }
  }
  if (hookListeners.size === 0) {
    listeners.delete(hook);
  }
}

export async function call<K extends keyof HookEvents>(hook: K & string, ...args: HookEvents[K]): Promise<unknown[]> {
  const hookListeners = listeners.get(hook);
  if (!hookListeners) return [];
  const results: unknown[] = [];
  const toRemove: ListenerEntry[] = [];
  for (const entry of hookListeners) {
    try {
      const result = await (entry.callback as (...args: unknown[]) => unknown | Promise<unknown>)(...args);
      results.push(result);
      if (entry.once) toRemove.push(entry);
    } catch (error) {
      console.error(`Error in hook "${hook}":`, error);
    }
  }
  for (const entry of toRemove) {
    hookListeners.delete(entry);
  }
  return results;
}

export function callAll<K extends keyof HookEvents>(hook: K & string, ...args: HookEvents[K]): void {
  const hookListeners = listeners.get(hook);
  if (!hookListeners) return;
  const toRemove: ListenerEntry[] = [];
  for (const entry of hookListeners) {
    try {
      (entry.callback as (...args: unknown[]) => void)(...args);
      if (entry.once) toRemove.push(entry);
    } catch (error) {
      console.error(`Error in hook "${hook}":`, error);
    }
  }
  for (const entry of toRemove) {
    hookListeners.delete(entry);
  }
}

export function once<K extends keyof HookEvents>(hook: K & string, callback: HookCallback): void {
  if (!listeners.has(hook)) {
    listeners.set(hook, new Set());
  }
  listeners.get(hook)!.add({ callback: callback as HookCallback, once: true });
}

export function createHooks() {
  const moduleListeners: Map<string, Set<ListenerEntry>> = new Map();
  return {
    on<K extends keyof HookEvents>(hook: K & string, callback: HookCallback): void {
      if (!moduleListeners.has(hook)) moduleListeners.set(hook, new Set());
      moduleListeners.get(hook)!.add({ callback: callback as HookCallback, once: false });
    },
    off<K extends keyof HookEvents>(hook: K & string, callback: HookCallback): void {
      const hookListeners = moduleListeners.get(hook);
      if (!hookListeners) return;
      for (const entry of hookListeners) {
        if (entry.callback === callback) {
          hookListeners.delete(entry);
          break;
        }
      }
      if (hookListeners.size === 0) moduleListeners.delete(hook);
    },
    async call<K extends keyof HookEvents>(hook: K & string, ...args: HookEvents[K]): Promise<unknown[]> {
      const hookListeners = moduleListeners.get(hook);
      if (!hookListeners) return [];
      const results: unknown[] = [];
      const toRemove: ListenerEntry[] = [];
      for (const entry of hookListeners) {
        try {
          const result = await (entry.callback as (...args: unknown[]) => unknown | Promise<unknown>)(...args);
          results.push(result);
          if (entry.once) toRemove.push(entry);
        } catch (error) {
          console.error(`Error in hook "${hook}":`, error);
        }
      }
      for (const entry of toRemove) hookListeners.delete(entry);
      return results;
    },
    callAll<K extends keyof HookEvents>(hook: K & string, ...args: HookEvents[K]): void {
      const hookListeners = moduleListeners.get(hook);
      if (!hookListeners) return;
      const toRemove: ListenerEntry[] = [];
      for (const entry of hookListeners) {
        try {
          (entry.callback as (...args: unknown[]) => void)(...args);
          if (entry.once) toRemove.push(entry);
        } catch (error) {
          console.error(`Error in hook "${hook}":`, error);
        }
      }
      for (const entry of toRemove) hookListeners.delete(entry);
    },
    once<K extends keyof HookEvents>(hook: K & string, callback: HookCallback): void {
      if (!moduleListeners.has(hook)) moduleListeners.set(hook, new Set());
      moduleListeners.get(hook)!.add({ callback: callback as HookCallback, once: true });
    },
  };
}

// Default global hooks instance
export const Hooks = { on, off, call, callAll, once };
export default Hooks;
