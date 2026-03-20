<script>
  import { onMount, onDestroy } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import Map from './lib/components/Map.svelte';
  import TelemetryCard from './lib/components/TelemetryCard.svelte';
  import ActionPills from './lib/components/ActionPills.svelte';
  import CrewPanel from './lib/components/CrewPanel.svelte';
  import PassesPanel from './lib/components/PassesPanel.svelte';
  import SearchPanel from './lib/components/SearchPanel.svelte';
  import ShareModal from './lib/components/ShareModal.svelte';
  import { connect } from './lib/services/websocket.js';
  import { api } from './lib/services/api.js';
  import { crewData, crewLoading, crewError } from './lib/stores/crew.js';
  import { issPosition } from './lib/stores/iss.js';
  import { theme } from './lib/stores/ui.js';
  import { get } from 'svelte/store';
  import UtilityBar from './lib/components/UtilityBar.svelte';
  import PipStream from './lib/components/PipStream.svelte';
  import { setupKeyboardShortcuts } from './lib/utils/keyboard.js';

  let cleanupKeyboard;

  onMount(() => {
    const t = get(theme);
    if (t === 'light') document.documentElement.setAttribute('data-theme', 'light');

    connect();
    cleanupKeyboard = setupKeyboardShortcuts();

    crewLoading.set(true);
    api.getCrew()
      .then(data => { crewData.set(data); crewError.set(null); })
      .catch(e => crewError.set(e.message))
      .finally(() => crewLoading.set(false));
  });

  onDestroy(() => {
    if (cleanupKeyboard) cleanupKeyboard();
  });
</script>

{#if !$issPosition}
  <div class="loading-screen" transition:fade={{ duration: 500 }}>
    <div class="loader-icon">◉</div>
    <div class="loading-text">Establishing uplink...</div>
  </div>
{/if}

<Map />

{#if $issPosition}
  <div in:fly={{ x: -30, duration: 400, delay: 100 }}>
    <TelemetryCard />
  </div>
  <div in:fly={{ y: 20, duration: 400, delay: 200 }}>
    <ActionPills />
  </div>
  <CrewPanel />
  <PassesPanel />
  <SearchPanel />
  <div in:fly={{ x: 30, duration: 400, delay: 200 }}>
    <PipStream />
  </div>
  <div in:fly={{ y: 20, duration: 400, delay: 300 }}>
    <UtilityBar />
  </div>
  <ShareModal />
{/if}
