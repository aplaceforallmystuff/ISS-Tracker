<script>
  import { showShareModal } from '../stores/ui.js';
  import { fade, fly } from 'svelte/transition';

  const SHARE_URL = 'https://iss.jimchristian.net';
  const SHARE_TEXT = 'Track the International Space Station in real time!';

  let copied = false;
  let copyTimeout;

  function close() {
    showShareModal.set(false);
  }

  function handleBackdropClick(e) {
    if (e.target === e.currentTarget) close();
  }

  function shareTwitter() {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(SHARE_TEXT)}&url=${encodeURIComponent(SHARE_URL)}`;
    window.open(url, '_blank', 'noopener');
  }

  function shareLinkedIn() {
    const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(SHARE_URL)}`;
    window.open(url, '_blank', 'noopener');
  }

  function shareEmail() {
    window.location.href = `mailto:?subject=${encodeURIComponent('ISS Mission Control')}&body=${encodeURIComponent('Track the ISS live: ' + SHARE_URL)}`;
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(SHARE_URL);
      copied = true;
      clearTimeout(copyTimeout);
      copyTimeout = setTimeout(() => { copied = false; }, 2000);
    } catch {
      // Fallback for older browsers
      const ta = document.createElement('textarea');
      ta.value = SHARE_URL;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      copied = true;
      clearTimeout(copyTimeout);
      copyTimeout = setTimeout(() => { copied = false; }, 2000);
    }
  }
</script>

{#if $showShareModal}
  <!-- svelte-ignore a11y-click-events-have-key-events -->
  <div
    class="share-overlay"
    role="dialog"
    aria-label="Share"
    on:click={handleBackdropClick}
    transition:fade={{ duration: 200 }}
  >
    <div class="share-card glass-panel" transition:fly={{ y: 40, duration: 300 }}>
      <div class="share-header">
        <span class="label">SHARE</span>
        <button class="close-btn" on:click={close} aria-label="Close share modal">&times;</button>
      </div>
      <p class="share-subtitle">Share this ISS tracker</p>
      <div class="share-grid">
        <button class="glass-pill share-btn" on:click={shareTwitter}>Twitter / X</button>
        <button class="glass-pill share-btn" on:click={copyLink}>
          {copied ? 'Copied!' : 'Copy Link'}
        </button>
        <button class="glass-pill share-btn" on:click={shareLinkedIn}>LinkedIn</button>
        <button class="glass-pill share-btn" on:click={shareEmail}>Email</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .share-overlay {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .share-card {
    max-width: 360px;
    width: 90%;
    padding: 20px;
  }

  .share-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
  }

  .close-btn {
    background: none;
    border: none;
    color: var(--text-label);
    font-size: 1.4rem;
    cursor: pointer;
    padding: 0 4px;
    line-height: 1;
  }

  .close-btn:hover {
    color: var(--text-primary);
  }

  .share-subtitle {
    color: var(--text-label);
    font-size: 0.85rem;
    margin: 0 0 16px 0;
  }

  .share-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .share-btn {
    text-align: center;
    justify-content: center;
    font-size: 0.8rem;
  }
</style>
