<script>
  import { tick } from 'svelte';
  import { activePanel } from '../stores/ui.js';
  import { userLocation, passes, passesLoading, passesError } from '../stores/location.js';
  import { geocodeLocation } from '../services/geocode.js';
  import { api } from '../services/api.js';

  let query = '';
  let searching = false;
  let error = null;
  let searchInput;

  async function handleSearch() {
    if (!query.trim()) return;
    searching = true;
    error = null;
    try {
      const loc = await geocodeLocation(query.trim());
      userLocation.set(loc);
      await fetchPasses(loc);
      activePanel.set('passes');
    } catch (e) {
      error = e.message;
    } finally {
      searching = false;
    }
  }

  async function useMyLocation() {
    if (!navigator.geolocation) {
      error = 'Geolocation not supported';
      return;
    }
    searching = true;
    error = null;
    try {
      const pos = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000 });
      });
      const loc = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        name: `${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`,
      };
      userLocation.set(loc);
      await fetchPasses(loc);
      activePanel.set('passes');
    } catch (e) {
      error = 'Unable to get your location';
    } finally {
      searching = false;
    }
  }

  async function fetchPasses(loc) {
    passesLoading.set(true);
    passesError.set(null);
    try {
      const data = await api.getPasses(loc.lat, loc.lng);
      passes.set(data);
    } catch (e) {
      passesError.set(e.message);
    } finally {
      passesLoading.set(false);
    }
  }

  function handleKeydown(e) {
    if (e.key === 'Enter') handleSearch();
  }

  // Focus input when panel opens
  activePanel.subscribe(async (v) => {
    if (v === 'search') {
      await tick();
      if (searchInput) searchInput.focus();
    }
  });
</script>

{#if $activePanel === 'search'}
  <section class="search-panel glass-panel" aria-label="Find location" tabindex="-1">
    <span class="label">Find Location</span>
    <div class="divider"></div>

    <div class="search-row">
      <input
        class="search-input"
        type="text"
        placeholder="Enter city..."
        aria-label="City or location name"
        bind:value={query}
        bind:this={searchInput}
        on:keydown={handleKeydown}
        disabled={searching}
      />
      <button class="search-btn glass-circle" on:click={handleSearch} disabled={searching} aria-label="Search">
        &rarr;
      </button>
    </div>

    <button class="geo-btn" on:click={useMyLocation} disabled={searching}>
      Use My Location
    </button>

    {#if error}
      <p class="error-text">{error}</p>
    {/if}

    {#if searching}
      <div class="loading">
        <span class="spinner"></span>
        <span>Searching...</span>
      </div>
    {/if}

    {#if $userLocation}
      <div class="current-location">
        <span class="label">Current</span>
        <span class="location-name">{$userLocation.name}</span>
      </div>
    {/if}
  </section>
{/if}

<style>
  .search-panel {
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

  .search-row {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .search-input {
    flex: 1;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid var(--glass-border);
    border-radius: 8px;
    padding: 8px 12px;
    color: var(--text-primary);
    font-family: var(--font-sans);
    font-size: 13px;
    outline: none;
  }

  .search-input::placeholder {
    color: var(--text-label);
  }

  .search-input:focus {
    border-color: var(--accent);
  }

  .search-input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .search-btn {
    width: 36px;
    height: 36px;
    font-size: 16px;
    flex-shrink: 0;
  }

  .geo-btn {
    width: 100%;
    background: none;
    border: 1px solid var(--glass-border);
    color: var(--accent);
    font-size: 12px;
    padding: 8px;
    border-radius: 8px;
    cursor: pointer;
    font-family: var(--font-sans);
    margin-top: 8px;
    transition: border-color 150ms ease;
  }

  .geo-btn:hover {
    border-color: var(--accent);
  }

  .geo-btn:disabled, .search-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .error-text {
    font-size: 12px;
    color: var(--live-red);
    margin-top: 8px;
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

  .current-location {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--glass-border);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .location-name {
    font-size: 13px;
  }
</style>
