<script lang="ts">
  import type { DocumentStore } from '../../storage/document-store';
  import type { WorldDoc, SceneDoc, ActorDoc, ItemDoc, JournalDoc, RollTableDoc, PlaylistDoc, ArmyDoc, FactionDoc } from '../../core/types';

  export let documentStore: DocumentStore;
  export let world: WorldDoc | null = null;

  let activeTab = 'chat';

  const tabs = [
    { id: 'chat', label: 'Chat', icon: '💬' },
    { id: 'combat', label: 'Combat', icon: '⚔️' },
    { id: 'scenes', label: 'Scenes', icon: '🖼️' },
    { id: 'actors', label: 'Actors', icon: '👤' },
    { id: 'items', label: 'Items', icon: '🎒' },
    { id: 'journals', label: 'Journals', icon: '📖' },
    { id: 'tables', label: 'Tables', icon: '🎲' },
    { id: 'cards', label: 'Cards', icon: '🃏' },
    { id: 'playlists', label: 'Playlists', icon: '🎵' },
    { id: 'armies', label: 'Armies', icon: '🎖️' },
    { id: 'compendia', label: 'Compendia', icon: '📚' },
    { id: 'settings', label: 'Settings', icon: '⚙️' }
  ];

  function setActiveTab(tabId: string) {
    activeTab = tabId;
  }

  // Get counts for each collection
  function getCount(collection: keyof WorldDoc['documents']): number {
    if (!world?.documents[collection]) return 0;
    return Object.keys(world.documents[collection] || {}).length;
  }
</script>

<div class="sidebar">
  <nav class="sidebar-nav">
    {#each tabs as tab}
      <button
        class="nav-tab"
        class:active={activeTab === tab.id}
        on:click={() => setActiveTab(tab.id)}
        title={tab.label}
      >
        <span class="tab-icon">{tab.icon}</span>
        <span class="tab-label">{tab.label}</span>
        {#if getCount(tab.id as keyof WorldDoc['documents']) > 0}
          <span class="tab-count">{getCount(tab.id as keyof WorldDoc['documents'])}</span>
        {/if}
      </button>
    {/each}
  </nav>
</div>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    width: 60px;
    background: #252525;
    border-right: 1px solid #3a3a3a;
  }

  .sidebar-nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 4px 0;
  }

  .nav-tab {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 8px 4px;
    background: transparent;
    border: none;
    color: #b0b0b0;
    cursor: pointer;
    transition: all 0.15s;
    position: relative;
    min-height: 56px;
  }

  .nav-tab:hover {
    background: #333;
    color: #e0e0e0;
  }

  .nav-tab.active {
    background: #3a3a3a;
    color: #fff;
    border-left: 3px solid #4a9eff;
  }

  .tab-icon {
    font-size: 20px;
    margin-bottom: 2px;
  }

  .tab-label {
    font-size: 9px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .tab-count {
    position: absolute;
    top: 4px;
    right: 4px;
    background: #4a9eff;
    color: #000;
    font-size: 9px;
    font-weight: 600;
    padding: 1px 4px;
    border-radius: 6px;
    min-width: 16px;
    text-align: center;
  }
</style>
