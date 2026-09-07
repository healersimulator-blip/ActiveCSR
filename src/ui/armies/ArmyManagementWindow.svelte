<script lang="ts">
  import { onMount, createEventDispatcher } from 'svelte';
  import type { ArmyDoc, UnitDoc, FactionDoc } from '../../core/types';
  import type { UnitView, OrderQueue, Order } from '../../sim/types';

  interface Props {
    army: ArmyDoc;
    factions: FactionDoc[];
    units: UnitDoc[];
    modelPool?: any; // ModelPool replica
    isGM: boolean;
  }

  let { army, factions, units, modelPool, isGM }: Props = $props();

  const dispatch = createEventDispatcher<{
    updateArmy: ArmyDoc;
    updateUnit: UnitDoc;
    submitOrders: { unitId: string; orders: OrderQueue };
    toggleReady: { unitId: string; ready: boolean };
  }>();

  // State
  let selectedUnitId: string | null = null;
  let activeTab: 'tree' | 'roster' | 'orders' | 'logistics' | 'reports' = 'tree';
  let expandedEchelons: Set<string> = new Set(['all']);
  let searchTerm = '';
  let filterFactionId: string | null = null;

  // Derived: units filtered by search and faction
  $: filteredUnits = units.filter((u) => {
    if (filterFactionId && u.system.factionId !== filterFactionId) return false;
    if (searchTerm && !u.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    return true;
  });

  // Derived: selected unit
  $: selectedUnit = selectedUnitId ? units.find((u) => u._id === selectedUnitId) : null;

  // Derived: unit stats from modelPool
  function getUnitStats(unit: UnitDoc) {
    if (!modelPool || !unit.system.modelRange) return null;
    const [start, count] = unit.system.modelRange;
    let totalHp = 0;
    let deadCount = 0;
    for (let i = start; i < start + count; i++) {
      if (i >= modelPool.count) break;
      totalHp += modelPool.hp[i];
      if (modelPool.status[i] & 0x1) deadCount++;
    }
    return {
      currentStrength: count - deadCount,
      totalHp,
      deadCount,
      morale: unit.system.stats?.morale || 0,
      supply: unit.system.stats?.supply || 0,
      fatigue: unit.system.stats?.fatigue || 0,
    };
  }

  // Actions
  function handleDragStart(e: DragEvent, unit: UnitDoc) {
    e.dataTransfer?.setData('text/plain', unit._id);
    e.dataTransfer?.setData('application/x-unit-id', unit._id);
  }

  function handleDrop(e: DragEvent, targetEchelon: string) {
    e.preventDefault();
    const unitId = e.dataTransfer?.getData('application/x-unit-id');
    if (unitId) {
      const unit = units.find((u) => u._id === unitId);
      if (unit && unit.system.echelon !== targetEchelon) {
        dispatch('updateUnit', { ...unit, system: { ...unit.system, echelon: targetEchelon } });
      }
    }
  }

  function handleDragOver(e: DragEvent) {
    e.preventDefault();
  }

  function submitOrdersForSelected() {
    if (!selectedUnit) return;
    dispatch('submitOrders', {
      unitId: selectedUnit._id,
      orders: selectedUnit.system.orders || { pending: [], issuedBy: '' },
    });
  }

  function toggleReadyForSelected() {
    if (!selectedUnit) return;
    dispatch('toggleReady', {
      unitId: selectedUnit._id,
      ready: !selectedUnit.system.readyForTurn,
    });
  }

  // Order templates
  const orderTemplates = {
    advance: { kind: 'move', path: [], pace: 'march' as const },
    screen: { kind: 'hold', stance: 'defensive' },
    fallBack: { kind: 'retreat', toward: { x: 0, y: 0 } },
  };

  function applyTemplate(templateName: keyof typeof orderTemplates) {
    if (!selectedUnit) return;
    const template = orderTemplates[templateName];
    const newOrders: OrderQueue = {
      ...(selectedUnit.system.orders || { pending: [] }),
      pending: [...(selectedUnit.system.orders?.pending || []), template as Order],
    };
    dispatch('updateUnit', {
      ...selectedUnit,
      system: { ...selectedUnit.system, orders: newOrders },
    });
  }
</script>

<div class="army-management-window" role="dialog" aria-labelledby="army-title">
  <header class="window-header">
    <h2 id="army-title">{army.name} - Army Management</h2>
    <div class="faction-badge" style="background: {factions.find(f => f._id === army.system.factionId)?.system.color || '#666'}">
      {factions.find(f => f._id === army.system.factionId)?.name || 'Unknown Faction'}
    </div>
    <div class="supply-indicator">
      Supply: {army.system.supply?.current || 0}/{army.system.supply?.max || 0}
    </div>
  </header>

  <nav class="tabs">
    <button class:active={activeTab === 'tree'} on:click={() => (activeTab = 'tree')}>Hierarchy</button>
    <button class:active={activeTab === 'roster'} on:click={() => (activeTab = 'roster')}>Roster</button>
    <button class:active={activeTab === 'orders'} on:click={() => (activeTab = 'orders')}>Orders</button>
    <button class:active={activeTab === 'logistics'} on:click={() => (activeTab = 'logistics')}>Logistics</button>
    <button class:active={activeTab === 'reports'} on:click={() => (activeTab = 'reports')}>Reports</button>
    {#if isGM}
      <button class:active={activeTab === 'gm'} on:click={() => (activeTab = 'gm')} GM Controls</button>
    {/if}
  </nav>

  <main class="window-content">
    {#if activeTab === 'tree'}
      <section class="hierarchy-tree">
        <h3>Army Hierarchy</h3>
        <div class="tree-controls">
          <input type="text" bind:value={searchTerm} placeholder="Search units..." />
          <select bind:value={filterFactionId}>
            <option value="">All Factions</option>
            {#each factions as faction}
              <option value={faction._id}>{faction.name}</option>
            {/each}
          </select>
        </div>

        <div class="echelons">
          {#each ['brigade', 'regiment', 'company', 'platoon'] as echelon}
            <div
              class="echelon-group"
              class:expanded={expandedEchelons.has(echelon)}
              on:dragover={handleDragOver}
              on:drop={(e) => handleDrop(e, echelon)}
            >
              <button
                class="echelon-header"
                on:click={() => {
                  if (expandedEchelons.has(echelon)) {
                    expandedEchelons.delete(echelon);
                  } else {
                    expandedEchelons.add(echelon);
                  }
                  expandedEchelons = new Set(expandedEchelons);
                }}
              >
                <span class="chevron">{expandedEchelons.has(echelon) ? '▼' : '▶'}</span>
                <span class="echelon-name">{echelon}</span>
                <span class="unit-count">
                  {filteredUnits.filter(u => u.system.echelon === echelon).length} units
                </span>
              </button>

              {#if expandedEchelons.has(echelon)}
                <ul class="unit-list">
                  {#each filteredUnits.filter(u => u.system.echelon === echelon) as unit}
                    <li
                      class="unit-item"
                      class:selected={selectedUnitId === unit._id}
                      draggable="true"
                      on:dragstart={(e) => handleDragStart(e, unit)}
                      on:click={() => (selectedUnitId = unit._id)}
                    >
                      <span class="unit-name">{unit.name}</span>
                      <span class="unit-type">{unit.system.type}</span>
                      {#const stats = getUnitStats(unit)}
                      {#if stats}
                        <span class="unit-strength" title="Current/Starting">
                          {stats.currentStrength}/{unit.system.modelRange?.[1] || '?'}
                        </span>
                        <span class="unit-morale" title="Morale">M{stats.morale}</span>
                        <span class="unit-supply" title="Supply">S{stats.supply}</span>
                      {/if}
                      {#if unit.system.readyForTurn}
                        <span class="ready-badge" title="Ready for turn">✓</span>
                      {/if}
                    </li>
                  {/each}
                </ul>
              {/if}
            </div>
          {/each}
        </div>
      </section>
    {:else if activeTab === 'roster'}
      <section class="roster-grid">
        <h3>Unit Roster</h3>
        <div class="grid-controls">
          <input type="text" bind:value={searchTerm} placeholder="Filter..." />
          <button>Export CSV</button>
        </div>
        <div class="virtualized-grid" style="height: 400px;">
          <table>
            <thead>
              <tr>
                <th>Unit</th>
                <th>Type</th>
                <th>Echelon</th>
                <th>Strength</th>
                <th>Morale</th>
                <th>Supply</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {#each filteredUnits as unit}
                {#const stats = getUnitStats(unit)}
                <tr
                  class:selected={selectedUnitId === unit._id}
                  on:click={() => (selectedUnitId = unit._id)}
                >
                  <td>{unit.name}</td>
                  <td>{unit.system.type}</td>
                  <td>{unit.system.echelon || 'N/A'}</td>
                  <td>{stats?.currentStrength || '?'}/{unit.system.modelRange?.[1] || '?'}</td>
                  <td>{stats?.morale || '-'}</td>
                  <td>{stats?.supply || '-'}</td>
                  <td>
                    {#if unit.system.readyForTurn}<span class="ready">Ready</span>
                    {:else}<span class="not-ready">Not Ready</span>{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {:else if activeTab === 'orders'}
      <section class="order-editor">
        <h3>Order Editor</h3>
        {#if selectedUnit}
          <div class="selected-unit-info">
            <h4>{selectedUnit.name}</h4>
            <p>Type: {selectedUnit.system.type} | Echelon: {selectedUnit.system.echelon}</p>
          </div>

          <div class="order-templates">
            <button on:click={() => applyTemplate('advance')}>Advance</button>
            <button on:click={() => applyTemplate('screen')}>Screen</button>
            <button on:click={() => applyTemplate('fallBack')}>Fall Back</button>
          </div>

          <div class="current-orders">
            <h4>Current Orders</h4>
            {#if selectedUnit.system.orders?.pending.length}
              <ol>
                {#each selectedUnit.system.orders.pending as order, i}
                  <li>
                    {order.kind}
                    {#if order.kind === 'move'} - {order.pace}{/if}
                    {#if order.kind === 'attack'} - Target: {order.targetUnitId}{/if}
                    <button on:click={() => {
                      const newPending = selectedUnit.system.orders?.pending.filter((_, idx) => idx !== i);
                      dispatch('updateUnit', {
                        ...selectedUnit,
                        system: { ...selectedUnit.system, orders: { ...selectedUnit.system.orders, pending: newPending } }
                      });
                    }}>Remove</button>
                  </li>
                {/each}
              </ol>
            {:else}
              <p>No pending orders</p>
            {/if}
          </div>

          <div class="order-actions">
            <button class="primary" on:click={submitOrdersForSelected}>Submit Orders</button>
            <button on:click={toggleReadyForSelected}>
              {selectedUnit.system.readyForTurn ? 'Mark Not Ready' : 'Mark Ready'}
            </button>
          </div>
        {:else}
          <p>Select a unit from the hierarchy to edit orders</p>
        {/if}
      </section>
    {:else if activeTab === 'logistics'}
      <section class="logistics-panel">
        <h3>Logistics</h3>
        <div class="supply-state">
          <h4>Supply Status</h4>
          <p>Army Supply: {army.system.supply?.current || 0}/{army.system.supply?.max || 0}</p>
          {#const forecast = { expectedCasualties: 0, supplyStatus: 'adequate', moraleRisk: 'normal' }}
          <p>Forecast: {forecast.supplyStatus}</p>
          <p>Expected Attrition: {forecast.expectedCasualties}</p>
        </div>

        <div class="reinforcements">
          <h4>Reinforcements & Recruitment</h4>
          <p>Recruitment queue: (system-defined)</p>
        </div>
      </section>
    {:else if activeTab === 'reports'}
      <section class="reports-tab">
        <h3>Turn Reports</h3>
        <p>Turn report browser with filters (unit, event type)</p>
        <p>Casualty summaries and export CSV</p>
      </section>
    {:else if activeTab === 'gm' && isGM}
      <section class="gm-controls">
        <h3>GM Controls</h3>
        <div class="turn-controls">
          <h4>Turn Controls</h4>
          <button>Advance Turn</button>
          <button>Next Turn</button>
          <button>Undo Turn</button>
          <select>
            <option>Stepwise</option>
            <option>Realtime</option>
          </select>
          <input type="number" placeholder="Tick rate (Hz)" min="1" max="10" />
        </div>

        <div class="mass-spawn">
          <h4>Mass Spawn</h4>
          <p>Place N models in formation from a Unit profile</p>
        </div>

        <div class="casualty-tools">
          <h4>Casualty/Heal Tools</h4>
          <p>Batch casualty and healing tools</p>
        </div>
      </section>
    {/if}
  </main>

  {#if selectedUnit && activeTab !== 'orders'}
    <aside class="unit-detail-panel">
      <h4>{selectedUnit.name}</h4>
      <p>Type: {selectedUnit.system.type}</p>
      <p>Echelon: {selectedUnit.system.echelon}</p>
      {#const stats = getUnitStats(selectedUnit)}
      {#if stats}
        <p>Strength: {stats.currentStrength}</p>
        <p>Morale: {stats.morale}</p>
        <p>Supply: {stats.supply}</p>
        <p>Fatigue: {stats.fatigue}</p>
      {/if}
      <button on:click={() => (selectedUnitId = null)}>Close</button>
    </aside>
  {/if}
</div>

<style>
  .army-management-window {
    display: flex;
    flex-direction: column;
    width: 800px;
    height: 600px;
    background: #1a1a2e;
    color: #eee;
    border: 1px solid #444;
    border-radius: 4px;
    font-family: sans-serif;
  }

  .window-header {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.75rem;
    background: #16213e;
    border-bottom: 1px solid #444;
  }

  .window-header h2 {
    margin: 0;
    font-size: 1.25rem;
  }

  .faction-badge {
    padding: 0.25rem 0.5rem;
    border-radius: 3px;
    font-size: 0.875rem;
  }

  .supply-indicator {
    margin-left: auto;
    font-size: 0.875rem;
  }

  .tabs {
    display: flex;
    gap: 0.25rem;
    padding: 0.5rem;
    background: #1a1a2e;
    border-bottom: 1px solid #444;
  }

  .tabs button {
    padding: 0.5rem 1rem;
    background: transparent;
    border: none;
    color: #aaa;
    cursor: pointer;
    border-radius: 3px;
  }

  .tabs button:hover {
    background: #2a2a4e;
  }

  .tabs button.active {
    background: #0f3460;
    color: #fff;
  }

  .window-content {
    flex: 1;
    overflow: auto;
    padding: 1rem;
  }

  .hierarchy-tree,
  .roster-grid,
  .order-editor,
  .logistics-panel,
  .reports-tab,
  .gm-controls {
    height: 100%;
  }

  .tree-controls {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }

  .tree-controls input,
  .tree-controls select {
    padding: 0.5rem;
    background: #16213e;
    border: 1px solid #444;
    color: #eee;
    border-radius: 3px;
  }

  .echelons {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .echelon-group {
    border: 1px solid #444;
    border-radius: 3px;
    overflow: hidden;
  }

  .echelon-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    padding: 0.5rem;
    background: #16213e;
    border: none;
    color: #eee;
    cursor: pointer;
    text-align: left;
  }

  .echelon-header:hover {
    background: #1a1a2e;
  }

  .chevron {
    font-size: 0.75rem;
  }

  .unit-list {
    list-style: none;
    margin: 0;
    padding: 0.5rem;
    background: #0f0f1e;
  }

  .unit-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem;
    cursor: pointer;
    border-radius: 3px;
  }

  .unit-item:hover {
    background: #1a1a2e;
  }

  .unit-item.selected {
    background: #0f3460;
  }

  .unit-name {
    flex: 1;
  }

  .unit-type,
  .unit-strength,
  .unit-morale,
  .unit-supply {
    font-size: 0.75rem;
    padding: 0.125rem 0.375rem;
    background: #16213e;
    border-radius: 2px;
  }

  .ready-badge {
    color: #4caf50;
    font-weight: bold;
  }

  .virtualized-grid table {
    width: 100%;
    border-collapse: collapse;
  }

  .virtualized-grid th,
  .virtualized-grid td {
    padding: 0.5rem;
    text-align: left;
    border-bottom: 1px solid #444;
  }

  .virtualized-grid th {
    background: #16213e;
    position: sticky;
    top: 0;
  }

  .virtualized-grid tr:hover {
    background: #1a1a2e;
  }

  .virtualized-grid tr.selected {
    background: #0f3460;
  }

  .order-templates {
    display: flex;
    gap: 0.5rem;
    margin: 1rem 0;
  }

  .order-templates button {
    padding: 0.5rem 1rem;
    background: #16213e;
    border: 1px solid #444;
    color: #eee;
    cursor: pointer;
    border-radius: 3px;
  }

  .order-actions {
    display: flex;
    gap: 0.5rem;
    margin-top: 1rem;
  }

  .order-actions button {
    padding: 0.5rem 1rem;
    border: none;
    border-radius: 3px;
    cursor: pointer;
  }

  .order-actions button.primary {
    background: #0f3460;
    color: #fff;
  }

  .unit-detail-panel {
    width: 250px;
    padding: 1rem;
    background: #16213e;
    border-left: 1px solid #444;
  }

  .ready {
    color: #4caf50;
  }

  .not-ready {
    color: #f44336;
  }
</style>
