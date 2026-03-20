<script>
  import { activePanel } from '../stores/ui.js';

  const pills = [
    { key: 'crew', icon: '\u{1F465}', label: 'Crew' },
    { key: 'passes', icon: '\u{1F4E1}', label: 'Passes' },
    { key: 'search', icon: '\u{1F50D}', label: 'Search' },
  ];

  /** @type {Record<string, HTMLButtonElement>} */
  let pillRefs = {};

  function toggle(key) {
    activePanel.update(current => current === key ? null : key);
  }

  // When a panel closes, return focus to its trigger pill
  let prevPanel = null;
  activePanel.subscribe(current => {
    if (current === null && prevPanel && pillRefs[prevPanel]) {
      pillRefs[prevPanel].focus();
    }
    prevPanel = current;
  });
</script>

<nav class="action-pills" aria-label="ISS panels">
  {#each pills as pill}
    <button
      class="glass-pill"
      class:active={$activePanel === pill.key}
      on:click={() => toggle(pill.key)}
      aria-label="{pill.label} panel"
      aria-expanded={$activePanel === pill.key}
      bind:this={pillRefs[pill.key]}
    >
      <span class="pill-icon" aria-hidden="true">{pill.icon}</span>
      <span class="pill-label">{pill.label}</span>
    </button>
  {/each}
</nav>

<style>
  .action-pills {
    position: fixed;
    bottom: 24px;
    left: 24px;
    z-index: var(--z-controls);
    display: flex;
    gap: 8px;
  }

  .pill-icon {
    margin-right: 4px;
  }
</style>
