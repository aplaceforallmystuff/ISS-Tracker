<script>
  import { onMount } from 'svelte';
  import Map from './lib/components/Map.svelte';
  import TelemetryCard from './lib/components/TelemetryCard.svelte';
  import ActionPills from './lib/components/ActionPills.svelte';
  import CrewPanel from './lib/components/CrewPanel.svelte';
  import PassesPanel from './lib/components/PassesPanel.svelte';
  import SearchPanel from './lib/components/SearchPanel.svelte';
  import { connect } from './lib/services/websocket.js';
  import { api } from './lib/services/api.js';
  import { crewData, crewLoading, crewError } from './lib/stores/crew.js';
  import { theme } from './lib/stores/ui.js';
  import { get } from 'svelte/store';
  import UtilityBar from './lib/components/UtilityBar.svelte';
  import PipStream from './lib/components/PipStream.svelte';

  onMount(() => {
    const t = get(theme);
    if (t === 'light') document.documentElement.setAttribute('data-theme', 'light');

    connect();

    crewLoading.set(true);
    api.getCrew()
      .then(data => { crewData.set(data); crewError.set(null); })
      .catch(e => crewError.set(e.message))
      .finally(() => crewLoading.set(false));
  });
</script>

<Map />
<TelemetryCard />
<ActionPills />
<CrewPanel />
<PassesPanel />
<SearchPanel />
<PipStream />
<UtilityBar />
