<script>
  import { tick } from 'svelte';
  import { activePanel } from '../stores/ui.js';
  import { passes, passesLoading, passesError, userLocation } from '../stores/location.js';
  import { api } from '../services/api.js';
  import { formatPassTime } from '../utils/format.js';

  let panelEl;

  // Focus panel when it opens
  activePanel.subscribe(async (v) => {
    if (v === 'passes') {
      await tick();
      if (panelEl) panelEl.focus();
    }
  });

  function retry() {
    const loc = /** @type {{ lat: number, lng: number }} */ ($userLocation);
    if (!loc) return;
    passesLoading.set(true);
    passesError.set(null);
    api.getPasses(loc.lat, loc.lng)
      .then(data => { passes.set(data); passesError.set(null); })
      .catch(e => passesError.set(e.message))
      .finally(() => passesLoading.set(false));
  }

  function changeLocation() {
    activePanel.set('search');
  }

  function formatDuration(seconds) {
    if (seconds == null) return '--';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}m ${s}s`;
  }

  function elevationPercent(deg) {
    return Math.min(100, Math.max(0, (deg / 90) * 100));
  }

  function qualityLabel(quality) {
    return (quality || 'fair').toUpperCase();
  }

  function qualityColor(quality) {
    const map = {
      excellent: 'var(--quality-excellent)',
      great: 'var(--quality-great)',
      good: 'var(--quality-good)',
      fair: 'var(--quality-fair)',
    };
    return map[quality] || map.fair;
  }
</script>

{#if $activePanel === 'passes'}
  <section class="passes-panel glass-panel" aria-label="ISS pass predictions" tabindex="-1" bind:this={panelEl}>
    <span class="label">ISS Passes</span>

    {#if $userLocation}
      <div class="location-line">{$userLocation.name}</div>
    {/if}

    <div class="divider"></div>

    {#if !$userLocation}
      <p class="hint-text">Set your location to see pass predictions</p>
      <button class="action-btn" on:click={changeLocation}>Set Location</button>
    {:else if $passesLoading}
      <div class="loading">
        <span class="spinner"></span>
        <span>Calculating passes...</span>
      </div>
    {:else if $passesError}
      <p class="error-text">Unable to compute passes</p>
      <button class="retry-btn" on:click={retry}>Retry</button>
    {:else if $passes.length === 0}
      <p class="hint-text">No visible passes in the next 5 days</p>
    {:else}
      <ul class="pass-list">
        {#each $passes as pass}
          <li class="pass-item">
            <div class="pass-header">
              <span class="pass-time mono">{formatPassTime(pass.rise_time || pass.riseTime)}</span>
              <span class="pass-duration mono">{formatDuration(pass.duration)}</span>
              <span class="pass-elevation mono">{pass.max_elevation || pass.maxElevation}&deg;</span>
            </div>
            <div class="elevation-bar">
              <div
                class="elevation-fill"
                style="width: {elevationPercent(pass.max_elevation || pass.maxElevation)}%; background: {qualityColor(pass.quality)}"
              ></div>
            </div>
            <span class="quality-badge" style="color: {qualityColor(pass.quality)}">
              {qualityLabel(pass.quality)}
            </span>
          </li>
        {/each}
      </ul>
      <button class="action-btn" on:click={changeLocation}>Change Location</button>
    {/if}
  </section>
{/if}

<style>
  .passes-panel {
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

  .location-line {
    font-size: 12px;
    color: var(--text-label);
    margin-top: 6px;
  }

  .pass-list {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .pass-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .pass-header {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
  }

  .pass-time { flex: 1; }
  .pass-duration { text-align: center; flex: 0 0 auto; margin: 0 8px; }
  .pass-elevation { text-align: right; flex: 0 0 auto; }

  .elevation-bar {
    height: 4px;
    border-radius: 2px;
    background: var(--glass-border);
  }

  .elevation-fill {
    height: 100%;
    border-radius: 2px;
    transition: width 300ms ease;
  }

  .quality-badge {
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }

  .hint-text, .error-text {
    font-size: 13px;
    color: var(--text-label);
    padding: 8px 0;
  }

  .loading {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 0;
    font-size: 13px;
    color: var(--text-label);
  }

  .spinner {
    width: 14px;
    height: 14px;
    border: 2px solid var(--glass-border);
    border-top-color: var(--accent);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .retry-btn, .action-btn {
    background: none;
    border: 1px solid var(--glass-border);
    color: var(--accent);
    font-size: 11px;
    padding: 4px 12px;
    border-radius: 6px;
    cursor: pointer;
    font-family: var(--font-sans);
    margin-top: 8px;
  }

  .retry-btn:hover, .action-btn:hover {
    border-color: var(--accent);
  }
</style>
