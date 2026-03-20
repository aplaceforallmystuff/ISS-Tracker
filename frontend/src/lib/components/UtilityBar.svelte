<script>
  import { fly } from 'svelte/transition';
  import { theme, followISS, showShareModal } from '../stores/ui.js';
  import { pipVisible } from '../stores/stream.js';

  let currentTheme;
  let isFollowing;
  let isPipVisible;

  theme.subscribe(v => currentTheme = v);
  followISS.subscribe(v => isFollowing = v);
  pipVisible.subscribe(v => isPipVisible = v);

  function togglePip() {
    pipVisible.set(true);
  }

  function toggleFollow() {
    followISS.update(v => !v);
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen();
    }
  }

  function toggleTheme() {
    const next = currentTheme === 'dark' ? 'light' : 'dark';
    theme.set(next);
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
  }

  function openShare() {
    showShareModal.set(true);
  }
</script>

<nav class="utility-bar" aria-label="Map controls">
  {#if !isPipVisible}
    <button
      class="glass-circle live-btn"
      on:click={togglePip}
      aria-label="Show live stream"
      transition:fly={{ x: 12, duration: 200 }}
    >
      <span class="live-icon">&#x1F4FB;</span>
      <span class="red-dot"></span>
    </button>
  {/if}

  <button
    class="glass-circle"
    class:follow-active={isFollowing}
    on:click={toggleFollow}
    aria-label="Toggle follow ISS"
  >&#x25CE;</button>

  <button
    class="glass-circle"
    on:click={toggleFullscreen}
    aria-label="Toggle fullscreen"
  >&#x26F6;</button>

  <button
    class="glass-circle"
    on:click={toggleTheme}
    aria-label="Toggle theme"
  >{currentTheme === 'dark' ? '\u2600' : '\u263E'}</button>

  <button
    class="glass-circle"
    on:click={openShare}
    aria-label="Share"
  >&#x2197;</button>
</nav>

<style>
  .utility-bar {
    position: fixed;
    bottom: 24px;
    right: 24px;
    z-index: var(--z-controls);
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .follow-active {
    box-shadow: 0 0 12px var(--accent-glow);
    border-color: var(--accent);
  }

  .live-btn {
    position: relative;
  }

  .live-icon {
    font-size: 16px;
  }

  .red-dot {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #ff4444;
  }

</style>
