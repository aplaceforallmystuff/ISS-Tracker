<script>
  import { onDestroy, tick } from 'svelte';
  import { showShareModal } from '../stores/ui.js';
  import { fade, fly } from 'svelte/transition';

  const SHARE_URL = 'https://iss.jimchristian.net';
  const SHARE_TEXT = 'Track the International Space Station in real time!';

  let copied = false;
  let copyTimeout;
  let previouslyFocused = null;
  let dialogCard;

  function close() {
    showShareModal.set(false);
    // Return focus to element that triggered the modal
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      previouslyFocused.focus();
      previouslyFocused = null;
    }
  }

  function handleBackdropClick(e) {
    if (e.target === e.currentTarget) close();
  }

  // Focus trap: cycle Tab within the modal
  function handleKeydown(e) {
    if (e.key === 'Escape') {
      close();
      return;
    }
    if (e.key !== 'Tab' || !dialogCard) return;
    const focusable = dialogCard.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  // Move focus into modal on open
  const unsub = showShareModal.subscribe(async (open) => {
    if (open) {
      previouslyFocused = document.activeElement;
      await tick();
      if (dialogCard) {
        const firstBtn = dialogCard.querySelector('button');
        if (firstBtn) firstBtn.focus();
      }
    }
  });

  onDestroy(unsub);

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
  <!-- svelte-ignore a11y-interactive-supports-focus -->
  <div
    class="share-overlay"
    role="dialog"
    aria-modal="true"
    aria-label="Share ISS tracker"
    on:click={handleBackdropClick}
    on:keydown={handleKeydown}
    transition:fade={{ duration: 200 }}
  >
    <div class="share-card glass-panel" bind:this={dialogCard} transition:fly={{ y: 40, duration: 300 }}>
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
