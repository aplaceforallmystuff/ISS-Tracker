<script>
  import { activePanel } from '../stores/ui.js';

  const pills = [
    { key: 'crew', icon: '\u{1F465}', label: 'Crew' },
    { key: 'passes', icon: '\u{1F4E1}', label: 'Passes' },
    { key: 'search', icon: '\u{1F50D}', label: 'Search' },
  ];

  function toggle(key) {
    activePanel.update(current => current === key ? null : key);
  }
</script>

<div class="action-pills">
  {#each pills as pill}
    <button
      class="glass-pill"
      class:active={$activePanel === pill.key}
      on:click={() => toggle(pill.key)}
      aria-label="{pill.label} panel"
    >
      <span class="pill-icon">{pill.icon}</span>
      {pill.label}
    </button>
  {/each}
</div>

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
