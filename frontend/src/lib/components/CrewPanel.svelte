<script>
  import { tick } from 'svelte';
  import { activePanel } from '../stores/ui.js';
  import { crewData, crewLoading, crewError } from '../stores/crew.js';
  import { api } from '../services/api.js';

  let panelEl;

  function retry() {
    crewLoading.set(true);
    crewError.set(null);
    api.getCrew()
      .then(data => { crewData.set(data); crewError.set(null); })
      .catch(e => crewError.set(e.message))
      .finally(() => crewLoading.set(false));
  }

  // Focus panel when it opens
  activePanel.subscribe(async (v) => {
    if (v === 'crew') {
      await tick();
      if (panelEl) panelEl.focus();
    }
  });
</script>

{#if $activePanel === 'crew'}
  <section class="crew-panel glass-panel" aria-label="Current crew" tabindex="-1" bind:this={panelEl}>
    <span class="label">Current Crew</span>
    <div class="divider"></div>

    {#if $crewLoading}
      <div class="skeleton-list">
        <div class="skeleton-row"><div class="skeleton-bar"></div></div>
        <div class="skeleton-row"><div class="skeleton-bar"></div></div>
        <div class="skeleton-row"><div class="skeleton-bar"></div></div>
      </div>
    {:else if $crewError}
      <p class="error-text">Unable to fetch crew data</p>
      <button class="retry-btn" on:click={retry}>Retry</button>
    {:else if $crewData.crew.length === 0}
      <p class="empty-text">Crew data unavailable</p>
    {:else}
      <ul class="crew-list">
        {#each $crewData.crew as member}
          <li class="crew-row">
            <span class="accent-dot"></span>
            <span class="crew-name">{member.name}</span>
            <span class="crew-agency mono">{member.agency || ''}</span>
          </li>
        {/each}
      </ul>
      <div class="summary label">{$crewData.count} crew aboard</div>
    {/if}
  </section>
{/if}

<style>
  .crew-panel {
    position: fixed;
    bottom: 72px;
    left: 24px;
    z-index: var(--z-panels);
    width: 300px;
    max-height: 400px;
    overflow-y: auto;
    padding: 16px;
    animation: panel-in 250ms ease forwards;
  }

  @keyframes panel-in {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .divider {
    height: 1px;
    background: var(--glass-border);
    margin: 10px 0;
  }

  .crew-list {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .crew-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .accent-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent);
    flex-shrink: 0;
  }

  .crew-name {
    flex: 1;
    font-size: 13px;
  }

  .crew-agency {
    font-size: 11px;
    color: var(--text-label);
  }

  .summary {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--glass-border);
  }

  .error-text, .empty-text {
    font-size: 13px;
    color: var(--text-label);
    padding: 8px 0;
  }

  .retry-btn {
    background: none;
    border: 1px solid var(--glass-border);
    color: var(--accent);
    font-size: 11px;
    padding: 4px 12px;
    border-radius: 6px;
    cursor: pointer;
    font-family: var(--font-sans);
  }

  .retry-btn:hover {
    border-color: var(--accent);
  }

  /* Skeleton loading */
  .skeleton-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 4px 0;
  }

  .skeleton-row {
    height: 18px;
  }

  .skeleton-bar {
    height: 100%;
    width: 75%;
    border-radius: 4px;
    background: var(--glass-border);
    animation: pulse 1.5s ease-in-out infinite;
  }

  .skeleton-row:nth-child(2) .skeleton-bar { width: 60%; }
  .skeleton-row:nth-child(3) .skeleton-bar { width: 70%; }

  @keyframes pulse {
    0%, 100% { opacity: 0.4; }
    50% { opacity: 0.8; }
  }
</style>
