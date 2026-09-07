<script lang="ts">
  // Simple window manager for floating windows (sheets, journals, etc.)
  import { writable } from 'svelte/store';

  export interface WindowState {
    id: string;
    title: string;
    type: 'sheet' | 'journal' | 'image' | 'chat' | 'settings';
    content?: any;
    x: number;
    y: number;
    width: number;
    height: number;
    zIndex: number;
    minimized: boolean;
    maximized: boolean;
  }

  const windows = writable<WindowState[]>([]);
  const nextZIndex = writable(100);

  let maxZIndex = 100;

  function bringToFront(id: string) {
    maxZIndex++;
    windows.update(wins => 
      wins.map(w => w.id === id ? { ...w, zIndex: maxZIndex } : w)
    );
  }

  function openWindow(win: Omit<WindowState, 'zIndex'>) {
    maxZIndex++;
    windows.update(wins => {
      // Check if window with same id already exists
      const existing = wins.find(w => w.id === win.id);
      if (existing) {
        // Bring to front and un-minimize
        return wins.map(w => 
          w.id === win.id 
            ? { ...w, zIndex: maxZIndex, minimized: false }
            : w
        );
      }
      return [...wins, { ...win, zIndex: maxZIndex }];
    });
  }

  function closeWindow(id: string) {
    windows.update(wins => wins.filter(w => w.id !== id));
  }

  function minimizeWindow(id: string) {
    windows.update(wins => 
      wins.map(w => w.id === id ? { ...w, minimized: true } : w)
    );
  }

  function maximizeWindow(id: string) {
    windows.update(wins => 
      wins.map(w => w.id === id ? { ...w, maximized: !w.maximized } : w)
    );
  }

  function updateWindowPosition(id: string, x: number, y: number) {
    windows.update(wins => 
      wins.map(w => w.id === id ? { ...w, x, y } : w)
    );
  }

  function updateWindowSize(id: string, width: number, height: number) {
    windows.update(wins => 
      wins.map(w => w.id === id ? { ...w, width, height } : w)
    );
  }

  // Expose functions globally for other components
  (window as any).uiWindows = {
    open: openWindow,
    close: closeWindow,
    minimize: minimizeWindow,
    maximize: maximizeWindow,
    bringToFront,
    updatePosition: updateWindowPosition,
    updateSize: updateWindowSize,
    subscribe: windows.subscribe
  };
</script>

<div class="window-manager">
  {#if $windows.length > 0}
    {#each $windows as win (win.id)}
      {#if !win.minimized}
        <div
          class="floating-window"
          class:maximized={win.maximized}
          style="
            left: {win.x}px;
            top: {win.y}px;
            width: {win.maximized ? '100%' : win.width + 'px'};
            height: {win.maximized ? '100%' : win.height + 'px'};
            z-index: {win.zIndex};
          "
          on:mousedown={() => bringToFront(win.id)}
        >
          <div class="window-header">
            <span class="window-title">{win.title}</span>
            <div class="window-controls">
              <button class="control-btn" on:click={(e) => { e.stopPropagation(); minimizeWindow(win.id); }}>−</button>
              <button class="control-btn" on:click={(e) => { e.stopPropagation(); maximizeWindow(win.id); }}>□</button>
              <button class="control-btn close" on:click={(e) => { e.stopPropagation(); closeWindow(win.id); }}>×</button>
            </div>
          </div>
          <div class="window-content">
            <!-- Content would be rendered here based on win.type and win.content -->
            <slot name="content-{win.id}"></slot>
          </div>
        </div>
      {/if}
    {/each}
  {/if}

  <!-- Minimized windows bar -->
  {#if $windows.some(w => w.minimized)}
    <div class="minimized-bar">
      {#each $windows.filter(w => w.minimized) as win (win.id)}
        <button 
          class="minimized-window"
          on:click={() => {
            maxZIndex++;
            windows.update(wins => 
              wins.map(w => w.id === win.id ? { ...w, minimized: false, zIndex: maxZIndex } : w)
            );
          }}
        >
          {win.title}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .window-manager {
    position: fixed;
    top: 40px; /* Below top bar */
    left: 0;
    right: 0;
    bottom: 0;
    pointer-events: none;
  }

  .floating-window {
    position: absolute;
    background: #252525;
    border: 1px solid #3a3a3a;
    border-radius: 6px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
    display: flex;
    flex-direction: column;
    pointer-events: auto;
    min-width: 200px;
    min-height: 150px;
    overflow: hidden;
  }

  .floating-window.maximized {
    left: 0 !important;
    top: 40px !important;
    width: 100% !important;
    height: calc(100vh - 40px) !important;
  }

  .window-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    background: #2a2a2a;
    border-bottom: 1px solid #3a3a3a;
    cursor: move;
    user-select: none;
  }

  .window-title {
    font-weight: 600;
    font-size: 13px;
    color: #e0e0e0;
  }

  .window-controls {
    display: flex;
    gap: 4px;
  }

  .control-btn {
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #3a3a3a;
    border: none;
    color: #e0e0e0;
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
    line-height: 1;
  }

  .control-btn:hover {
    background: #4a4a4a;
  }

  .control-btn.close:hover {
    background: #ff4444;
    color: #fff;
  }

  .window-content {
    flex: 1;
    overflow: auto;
    padding: 12px;
    background: #1e1e1e;
  }

  .minimized-bar {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    display: flex;
    gap: 4px;
    padding: 8px;
    background: #2a2a2a;
    border-top: 1px solid #3a3a3a;
  }

  .minimized-window {
    padding: 6px 12px;
    background: #3a3a3a;
    border: none;
    color: #e0e0e0;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12px;
    transition: background 0.15s;
  }

  .minimized-window:hover {
    background: #4a4a4a;
  }
</style>
