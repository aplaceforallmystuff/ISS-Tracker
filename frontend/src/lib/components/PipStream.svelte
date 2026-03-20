<script>
  import { fly } from 'svelte/transition';
  import { draggable } from '../utils/draggable.js';
  import { pipVisible, pipExpanded, activeStreamIndex, streams } from '../stores/stream.js';

  let isVisible;
  let isExpanded;
  let streamIdx;

  pipVisible.subscribe(v => isVisible = v);
  pipExpanded.subscribe(v => isExpanded = v);
  activeStreamIndex.subscribe(v => streamIdx = v);

  $: currentStream = streams[streamIdx];

  function cycleStream() {
    activeStreamIndex.update(i => (i + 1) % streams.length);
  }

  function toggleExpand() {
    pipExpanded.update(v => !v);
  }

  function closePip() {
    pipVisible.set(false);
  }
</script>

{#if isVisible}
  <aside
    class="pip-window glass-panel"
    class:expanded={isExpanded}
    aria-label="Live stream player"
    use:draggable
    transition:fly={{ y: -20, duration: 250 }}
  >
    <div class="pip-header">
      <span class="live-dot"></span>
      <span class="live-label">LIVE</span>
      <button class="stream-name" on:click={cycleStream} aria-label="Switch stream, currently {currentStream.name}">
        {currentStream.name}
      </button>
    </div>

    <div class="pip-video">
      <iframe
        src={currentStream.url}
        title={currentStream.name}
        frameborder="0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowfullscreen
      ></iframe>
    </div>

    <div class="pip-footer">
      <button class="pip-btn" on:click={toggleExpand} aria-label={isExpanded ? 'Collapse' : 'Expand'}>
        {isExpanded ? '\u29C9' : '\u26F6'} {isExpanded ? 'Collapse' : 'Expand'}
      </button>
      <button class="pip-btn" on:click={closePip} aria-label="Close stream">
        \u2715
      </button>
    </div>
  </aside>
{/if}

<style>
  .pip-window {
    position: fixed;
    top: 24px;
    right: 24px;
    z-index: var(--z-pip);
    width: 320px;
    transition: width 0.3s ease, height 0.3s ease;
    touch-action: none;
    cursor: grab;
  }

  .pip-window:active {
    cursor: grabbing;
  }

  .pip-window.expanded {
    width: 560px;
  }

  .pip-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    user-select: none;
  }

  .live-dot {
    width: 6px;
    height: 6px;
    background: var(--live-red);
    border-radius: 50%;
    animation: pulse-dot 2s ease-in-out infinite;
    flex-shrink: 0;
  }

  @keyframes pulse-dot {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
  }

  .live-label {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--live-red);
  }

  .stream-name {
    background: none;
    border: none;
    color: var(--text-primary);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 4px;
    opacity: 0.8;
    transition: opacity 0.15s;
  }

  .stream-name:hover {
    opacity: 1;
    background: rgba(255, 255, 255, 0.08);
  }

  .pip-video {
    padding: 0 8px;
  }

  .pip-video iframe {
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: 6px;
    display: block;
  }

  .pip-footer {
    display: flex;
    justify-content: space-between;
    padding: 6px 12px 8px;
  }

  .pip-btn {
    background: none;
    border: none;
    color: var(--text-secondary);
    font-size: 11px;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 4px;
    transition: color 0.15s, background 0.15s;
  }

  .pip-btn:hover {
    color: var(--text-primary);
    background: rgba(255, 255, 255, 0.08);
  }
</style>
