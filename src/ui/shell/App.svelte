<script lang="ts">
  import { onMount } from 'svelte';
  import Sidebar from '../sidebar/Sidebar.svelte';
  import ChatWindow from '../chat/ChatWindow.svelte';
  import WindowManager from '../windows/WindowManager.svelte';
  import type { DocumentStore } from '../../storage/document-store';
  import type { ClientSync } from '../../client/client-sync';
  import type { WorldDoc, SceneDoc, UserDoc } from '../../core/types';

  export let documentStore: DocumentStore;
  export let clientSync: ClientSync | null = null;
  export let world: WorldDoc | null = null;
  export let user: UserDoc | null = null;
  export let activeSceneId: string | null = null;

  let sidebarOpen = true;
  let activeTab = 'chat';

  const tabs = [
    { id: 'chat', label: 'Chat' },
    { id: 'combat', label: 'Combat' },
    { id: 'scenes', label: 'Scenes' },
    { id: 'actors', label: 'Actors' },
    { id: 'items', label: 'Items' },
    { id: 'journals', label: 'Journals' },
    { id: 'tables', label: 'Tables' },
    { id: 'cards', label: 'Cards' },
    { id: 'playlists', label: 'Playlists' },
    { id: 'armies', label: 'Armies' },
    { id: 'compendia', label: 'Compendia' },
    { id: 'settings', label: 'Settings' }
  ];

  function setActiveTab(tabId: string) {
    activeTab = tabId;
  }

  function toggleSidebar() {
    sidebarOpen = !sidebarOpen;
  }
</script>

<div class="app-shell">
  <!-- Top Bar -->
  <header class="top-bar">
    <div class="left-section">
      <button class="icon-btn" on:click={toggleSidebar} title="Toggle Sidebar">
        ☰
      </button>
      {#if world}
        <span class="world-title">{world.name}</span>
      {/if}
      {#if user}
        <span class="user-info">({user.name})</span>
      {/if}
    </div>
    <div class="center-section">
      <!-- Scene navigation could go here -->
    </div>
    <div class="right-section">
      <button class="btn-sm" disabled>Menu</button>
    </div>
  </header>

  <!-- Main Content Area -->
  <div class="main-content">
    <!-- Sidebar -->
    {#if sidebarOpen}
      <aside class="sidebar" class:collapsed={!sidebarOpen}>
        <nav class="sidebar-nav">
          {#each tabs as tab}
            <button
              class="nav-tab"
              class:active={activeTab === tab.id}
              on:click={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          {/each}
        </nav>
        
        <div class="sidebar-content">
          {#if activeTab === 'chat'}
            <ChatWindow {documentStore} {clientSync} {user} />
          {:else if activeTab === 'scenes'}
            <div class="tab-content">
              <h3>Scenes</h3>
              {#if world?.documents.scenes}
                {#each Object.values(world.documents.scenes) as scene}
                  <div 
                    class="scene-item" 
                    class:active={activeSceneId === scene._id}
                    on:click={() => activeSceneId = scene._id}
                  >
                    {scene.name}
                  </div>
                {/each}
              {:else}
                <p>No scenes yet</p>
              {/if}
            </div>
          {:else if activeTab === 'actors'}
            <div class="tab-content">
              <h3>Actors</h3>
              <p>Actor directory coming soon...</p>
            </div>
          {:else if activeTab === 'armies'}
            <div class="tab-content">
              <h3>Armies</h3>
              <p>Army Management Window coming soon...</p>
            </div>
          {:else if activeTab === 'settings'}
            <div class="tab-content">
              <h3>Settings</h3>
              <p>Settings panel coming soon...</p>
            </div>
          {:else}
            <div class="tab-content">
              <h3>{tabs.find(t => t.id === activeTab)?.label}</h3>
              <p>Content coming soon...</p>
            </div>
          {/if}
        </div>
      </aside>
    {/if}

    <!-- Canvas Area -->
    <main class="canvas-area">
      <div id="canvas-container" style="width: 100%; height: 100%;"></div>
    </main>
  </div>

  <!-- Window Manager for floating windows -->
  <WindowManager />
</div>

<style>
  :global(*) {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  :global(body) {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
    overflow: hidden;
    background: #1a1a1a;
    color: #e0e0e0;
  }

  .app-shell {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100vw;
  }

  .top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 40px;
    background: #2a2a2a;
    border-bottom: 1px solid #3a3a3a;
    padding: 0 8px;
    z-index: 100;
  }

  .left-section, .right-section {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .world-title {
    font-weight: 600;
    font-size: 14px;
  }

  .user-info {
    font-size: 12px;
    color: #888;
  }

  .icon-btn {
    background: transparent;
    border: none;
    color: #e0e0e0;
    font-size: 18px;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 4px;
  }

  .icon-btn:hover {
    background: #3a3a3a;
  }

  .btn-sm {
    padding: 4px 8px;
    font-size: 12px;
    background: #3a3a3a;
    border: 1px solid #4a4a4a;
    color: #e0e0e0;
    border-radius: 4px;
    cursor: pointer;
  }

  .btn-sm:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .main-content {
    display: flex;
    flex: 1;
    overflow: hidden;
  }

  .sidebar {
    display: flex;
    flex-direction: column;
    width: 280px;
    min-width: 280px;
    background: #252525;
    border-right: 1px solid #3a3a3a;
    transition: width 0.2s, min-width 0.2s;
  }

  .sidebar.collapsed {
    width: 0;
    min-width: 0;
    overflow: hidden;
  }

  .sidebar-nav {
    display: flex;
    flex-direction: column;
    border-bottom: 1px solid #3a3a3a;
  }

  .nav-tab {
    padding: 8px 12px;
    text-align: left;
    background: transparent;
    border: none;
    border-bottom: 1px solid #333;
    color: #b0b0b0;
    cursor: pointer;
    font-size: 13px;
    transition: background 0.15s;
  }

  .nav-tab:hover {
    background: #333;
  }

  .nav-tab.active {
    background: #3a3a3a;
    color: #fff;
    border-left: 3px solid #4a9eff;
  }

  .sidebar-content {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
  }

  .tab-content {
    padding: 8px;
  }

  .tab-content h3 {
    font-size: 14px;
    font-weight: 600;
    margin-bottom: 12px;
    color: #e0e0e0;
  }

  .scene-item {
    padding: 8px 12px;
    margin: 4px 0;
    background: #333;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
    transition: background 0.15s;
  }

  .scene-item:hover {
    background: #444;
  }

  .scene-item.active {
    background: #4a9eff;
    color: #000;
  }

  .canvas-area {
    flex: 1;
    position: relative;
    overflow: hidden;
    background: #0a0a0a;
  }

  /* Scrollbar styling */
  ::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }

  ::-webkit-scrollbar-track {
    background: #2a2a2a;
  }

  ::-webkit-scrollbar-thumb {
    background: #444;
    border-radius: 4px;
  }

  ::-webkit-scrollbar-thumb:hover {
    background: #555;
  }
</style>
