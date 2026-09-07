<script lang="ts">
  import type { DocumentStore } from '../../storage/document-store';
  import type { ActorDoc, ItemDoc } from '../../core/types';

  export let documentStore: DocumentStore;
  export let actor: ActorDoc | null = null;
  export let editable = false;

  let editMode = false;
  let formData: Record<string, any> = {};

  $: if (actor) {
    formData = { ...actor.system };
  }

  function handleInput(field: string, value: any) {
    formData[field] = value;
  }

  function save() {
    if (!actor || !editable) return;
    
    // Emit update event or call store update
    console.log('Saving actor:', actor._id, formData);
    editMode = false;
  }

  function cancel() {
    if (actor) {
      formData = { ...actor.system };
    }
    editMode = false;
  }
</script>

<div class="actor-sheet" class:editing={editMode}>
  <div class="sheet-header">
    <div class="actor-avatar">
      {#if actor?.img}
        <img src={actor.img} alt={actor?.name || 'Actor'} />
      {:else}
        <div class="avatar-placeholder">👤</div>
      {/if}
    </div>
    <div class="actor-info">
      <h2 class="actor-name">
        {#if editMode && editable}
          <input type="text" bind:value={formData.name} />
        {:else}
          {actor?.name || 'Unnamed Actor'}
        {/if}
      </h2>
      <div class="actor-type">{actor?.type || 'Unknown'}</div>
      
      {#if editable}
        <div class="actor-controls">
          {#if editMode}
            <button class="btn btn-save" on:click={save}>Save</button>
            <button class="btn btn-cancel" on:click={cancel}>Cancel</button>
          {:else}
            <button class="btn btn-edit" on:click={() => editMode = true}>Edit</button>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  <div class="sheet-body">
    <!-- Attributes -->
    <section class="sheet-section">
      <h3>Attributes</h3>
      <div class="attributes-grid">
        {#each ['str', 'dex', 'con', 'int', 'wis', 'cha'] as attr}
          <div class="attribute">
            <label>{attr.toUpperCase()}</label>
            {#if editMode && editable}
              <input 
                type="number" 
                bind:value={formData[attr]} 
                class="attr-input"
              />
            {:else}
              <span class="attr-value">{formData[attr] ?? 10}</span>
            {/if}
          </div>
        {/each}
      </div>
    </section>

    <!-- Health -->
    <section class="sheet-section">
      <h3>Health</h3>
      <div class="health-row">
        <label>HP:</label>
        {#if editMode && editable}
          <input 
            type="number" 
            bind:value={formData.hp} 
            class="hp-input"
          /> / 
          <input 
            type="number" 
            bind:value={formData.hpMax} 
            class="hp-input"
          />
        {:else}
          <span class="hp-value">{formData.hp ?? formData.hpMax ?? 10}</span> / 
          <span class="hp-max">{formData.hpMax ?? 10}</span>
        {/if}
      </div>
    </section>

    <!-- Items -->
    <section class="sheet-section">
      <h3>Items</h3>
      <div class="items-list">
        {#if actor?.items && Object.keys(actor.items).length > 0}
          {#each Object.values(actor.items) as item}
            <div class="item-entry">
              <span class="item-name">{(item as ItemDoc).name}</span>
              <span class="item-type">{(item as ItemDoc).type}</span>
            </div>
          {/each}
        {:else}
          <p class="no-items">No items</p>
        {/if}
      </div>
    </section>

    <!-- Description -->
    <section class="sheet-section">
      <h3>Description</h3>
      {#if editMode && editable}
        <textarea 
          bind:value={formData.description} 
          class="description-editor"
          rows="4"
        ></textarea>
      {:else}
        <p class="description">{formData.description || 'No description'}</p>
      {/if}
    </section>
  </div>
</div>

<style>
  .actor-sheet {
    background: #1e1e1e;
    border-radius: 6px;
    overflow: hidden;
    height: 100%;
    display: flex;
    flex-direction: column;
  }

  .sheet-header {
    display: flex;
    gap: 16px;
    padding: 16px;
    background: #252525;
    border-bottom: 1px solid #3a3a3a;
  }

  .actor-avatar {
    width: 80px;
    height: 80px;
    flex-shrink: 0;
    background: #2a2a2a;
    border-radius: 6px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .actor-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .avatar-placeholder {
    font-size: 40px;
    color: #666;
  }

  .actor-info {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .actor-name {
    font-size: 18px;
    font-weight: 600;
    margin: 0;
    color: #e0e0e0;
  }

  .actor-name input {
    background: #2a2a2a;
    border: 1px solid #4a4a4a;
    color: #e0e0e0;
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 16px;
    font-weight: 600;
  }

  .actor-type {
    font-size: 12px;
    color: #888;
  }

  .actor-controls {
    display: flex;
    gap: 8px;
    margin-top: 8px;
  }

  .btn {
    padding: 6px 12px;
    border: none;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s;
  }

  .btn-edit {
    background: #4a9eff;
    color: #000;
  }

  .btn-save {
    background: #4a4;
    color: #000;
  }

  .btn-cancel {
    background: #a44;
    color: #fff;
  }

  .btn:hover {
    filter: brightness(1.1);
  }

  .sheet-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
  }

  .sheet-section {
    margin-bottom: 20px;
  }

  .sheet-section h3 {
    font-size: 14px;
    font-weight: 600;
    color: #4a9eff;
    margin-bottom: 12px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .attributes-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
  }

  .attribute {
    display: flex;
    flex-direction: column;
    gap: 4px;
    background: #252525;
    padding: 8px;
    border-radius: 4px;
  }

  .attribute label {
    font-size: 11px;
    font-weight: 600;
    color: #888;
  }

  .attr-input {
    background: #2a2a2a;
    border: 1px solid #3a3a3a;
    color: #e0e0e0;
    padding: 6px;
    border-radius: 4px;
    font-size: 14px;
    text-align: center;
  }

  .attr-value {
    font-size: 16px;
    font-weight: 600;
    color: #e0e0e0;
    text-align: center;
  }

  .health-row {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #252525;
    padding: 12px;
    border-radius: 4px;
  }

  .health-row label {
    font-weight: 600;
    color: #888;
  }

  .hp-input {
    width: 60px;
    background: #2a2a2a;
    border: 1px solid #3a3a3a;
    color: #e0e0e0;
    padding: 6px;
    border-radius: 4px;
    font-size: 14px;
    text-align: center;
  }

  .hp-value, .hp-max {
    font-size: 16px;
    font-weight: 600;
    color: #e0e0e0;
  }

  .items-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .item-entry {
    display: flex;
    justify-content: space-between;
    padding: 8px 12px;
    background: #252525;
    border-radius: 4px;
    font-size: 13px;
  }

  .item-name {
    color: #e0e0e0;
  }

  .item-type {
    color: #888;
    font-size: 11px;
  }

  .no-items {
    color: #666;
    font-style: italic;
    font-size: 13px;
  }

  .description-editor {
    width: 100%;
    background: #252525;
    border: 1px solid #3a3a3a;
    color: #e0e0e0;
    padding: 12px;
    border-radius: 4px;
    font-family: inherit;
    font-size: 13px;
    resize: vertical;
  }

  .description {
    color: #b0b0b0;
    line-height: 1.6;
    white-space: pre-wrap;
  }
</style>
