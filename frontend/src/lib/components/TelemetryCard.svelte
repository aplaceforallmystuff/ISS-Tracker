<script>
  import { onDestroy } from 'svelte';
  import { issPosition, connectionStatus } from '../stores/iss.js';
  import { formatLat, formatLng, formatAltitude, formatVelocity } from '../utils/format.js';

  let position = null;
  let status = 'connecting';
  let staleSeconds = 0;
  let staleTimer = null;

  // Value flash tracking
  let latUpdating = false;
  let lngUpdating = false;
  let altUpdating = false;
  let velUpdating = false;

  let flashTimeouts = [];

  // Throttled screen reader announcements (every ~10s)
  let srText = '';
  let lastAnnounce = 0;
  const ANNOUNCE_INTERVAL = 10000;

  function announcePosition(pos) {
    const now = Date.now();
    if (now - lastAnnounce < ANNOUNCE_INTERVAL) return;
    lastAnnounce = now;
    srText = `ISS position: latitude ${formatLat(pos.latitude)}, longitude ${formatLng(pos.longitude)}, altitude ${formatAltitude(pos.altitude)}, velocity ${formatVelocity(pos.velocity)}`;
  }

  function triggerFlash(setter) {
    setter(true);
    const t = setTimeout(() => setter(false), 200);
    flashTimeouts.push(t);
  }

  const unsubPos = issPosition.subscribe(value => {
    if (value && position) {
      // Flash values that changed
      if (value.latitude !== position.latitude) triggerFlash(v => latUpdating = v);
      if (value.longitude !== position.longitude) triggerFlash(v => lngUpdating = v);
      if (value.altitude !== position.altitude) triggerFlash(v => altUpdating = v);
      if (value.velocity !== position.velocity) triggerFlash(v => velUpdating = v);
    }
    position = value;
    if (value) announcePosition(value);

    // Reset stale timer on new data
    staleSeconds = 0;
    if (staleTimer) clearInterval(staleTimer);
    if (value?.timestamp) {
      staleTimer = setInterval(() => {
        const now = Date.now() / 1000;
        staleSeconds = Math.round(now - value.timestamp);
      }, 1000);
    }
  });

  const unsubStatus = connectionStatus.subscribe(value => {
    status = value;
  });

  onDestroy(() => {
    unsubPos();
    unsubStatus();
    if (staleTimer) clearInterval(staleTimer);
    flashTimeouts.forEach(t => clearTimeout(t));
  });

  // Derived state
  $: isStale = status === 'reconnecting' || status === 'offline';
  $: titleText = status === 'connecting' ? 'CONNECTING...'
    : status === 'reconnecting' ? 'RECONNECTING...'
    : status === 'offline' ? 'OFFLINE'
    : 'ISS MISSION CONTROL';
  $: dotColor = status === 'ws' ? 'var(--accent)'
    : status === 'reconnecting' || status === 'connecting' ? '#ffb347'
    : status === 'rest' ? '#cc8833'
    : '#ff4444';
  $: dotPulsing = status === 'connecting' || status === 'reconnecting';
  $: visibility = position?.visibility;
  $: isDaylight = visibility === 'daylight';
  $: visibilityText = isDaylight ? 'Daylight' : 'Night';
  $: visibilityIcon = isDaylight ? '\u2600' : '\u263E';
</script>

<section class="telemetry-card glass-panel" class:stale={isStale} aria-label="ISS telemetry">
  <!-- Screen reader live region (throttled to ~10s updates) -->
  <div class="sr-only" aria-live="polite" aria-atomic="true">{srText}</div>

  <!-- Compact mobile bar -->
  <div class="telemetry-compact">
    {#if position}
      <span class="status-dot" class:pulsing={dotPulsing} style="background: {dotColor};" aria-hidden="true"></span>
      <span class="mono">LAT {formatLat(position.latitude)} | LNG {formatLng(position.longitude)} | ALT {formatAltitude(position.altitude)}</span>
    {:else}
      <span class="status-dot" class:pulsing={dotPulsing} style="background: {dotColor};" aria-hidden="true"></span>
      <span class="mono">--</span>
    {/if}
  </div>

  <!-- Detailed desktop layout -->
  <div class="telemetry-detailed">
    <!-- Header -->
    <div class="header">
      <span class="status-dot" class:pulsing={dotPulsing} style="background: {dotColor};" aria-hidden="true"></span>
      <span class="label">{titleText}</span>
    </div>

    {#if position}
      <!-- Coordinates -->
      <div class="coordinates">
        <span class="mono value-flash" class:updating={latUpdating}>{formatLat(position.latitude)}</span>
        <span class="mono value-flash" class:updating={lngUpdating}>{formatLng(position.longitude)}</span>
      </div>

      <!-- Stats -->
      <div class="stat-row">
        <span class="label">ALT</span>
        <span class="mono value-flash" class:updating={altUpdating}>{formatAltitude(position.altitude)}</span>
      </div>
      <div class="stat-row">
        <span class="label">VEL</span>
        <span class="mono value-flash" class:updating={velUpdating}>{formatVelocity(position.velocity)}</span>
      </div>

      <!-- Visibility & Region -->
      <div class="meta">
        <span class="visibility-line">{visibilityIcon} {visibilityText}</span>
        {#if position.region}
          <span class="region-line">Over: {position.region}</span>
        {/if}
      </div>

      {#if isStale && staleSeconds > 0}
        <div class="stale-notice">Last update: {staleSeconds}s ago</div>
      {/if}
    {:else}
      <!-- Loading state -->
      <div class="coordinates loading-pulse">
        <span class="mono">--</span>
        <span class="mono">--</span>
      </div>
      <div class="stat-row loading-pulse">
        <span class="label">ALT</span>
        <span class="mono">--</span>
      </div>
      <div class="stat-row loading-pulse">
        <span class="label">VEL</span>
        <span class="mono">--</span>
      </div>
      <div class="meta loading-pulse">
        <span class="mono">--</span>
      </div>
    {/if}
  </div>
</section>

<style>
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .telemetry-card {
    position: fixed;
    top: 24px;
    left: 24px;
    z-index: var(--z-telemetry);
    width: 260px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .telemetry-compact {
    display: none;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .telemetry-compact .mono {
    font-size: 12px;
  }

  .telemetry-detailed {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .telemetry-card.stale :global(.mono) {
    opacity: 0.5;
  }

  .header {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .status-dot.pulsing {
    animation: dot-pulse 1.5s ease-in-out infinite;
  }

  @keyframes dot-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }

  .coordinates {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .stat-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
  }

  .meta {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--text-label);
  }

  .visibility-line {
    color: var(--text-primary);
  }

  .region-line {
    color: var(--text-label);
  }

  .stale-notice {
    font-size: 10px;
    color: var(--text-label);
    opacity: 0.7;
  }

  .loading-pulse {
    animation: loading-pulse 2s ease-in-out infinite;
  }

  @keyframes loading-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
  }
</style>
