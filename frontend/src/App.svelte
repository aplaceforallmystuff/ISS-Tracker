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

  onMount(() => {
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
