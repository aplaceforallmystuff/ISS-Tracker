<script>
  import { onMount, onDestroy } from 'svelte';
  import L from 'leaflet';
  import 'leaflet/dist/leaflet.css';
  import { issPosition, orbitTrail } from '../stores/iss.js';
  import { theme, activePanel, followISS } from '../stores/ui.js';
  import { userLocation } from '../stores/location.js';

  let mapEl;
  let map;
  let tileLayer;
  let issMarker;
  let trailPolyline;
  let userMarker;

  const TILES = {
    dark: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
    light: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
  };

  const TILE_ATTR =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>';

  const issIcon = L.divIcon({
    html: `<div class="iss-marker-container">
      <div class="iss-marker-pulse"></div>
      <div class="iss-marker-dot"></div>
    </div>`,
    className: 'iss-icon',
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });

  const userIcon = L.divIcon({
    html: '<div class="user-marker-dot"></div>',
    className: 'user-icon',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });

  // Store unsubscribe functions
  const unsubs = [];

  onMount(() => {
    map = L.map(mapEl, {
      center: [0, 0],
      zoom: 2,
      worldCopyJump: true,
      zoomControl: false,
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    tileLayer = L.tileLayer(TILES.dark, { attribution: TILE_ATTR }).addTo(map);

    // ISS marker (starts at 0,0, will move on first position update)
    issMarker = L.marker([0, 0], { icon: issIcon })
      .addTo(map)
      .bindTooltip('International Space Station', {
        direction: 'top',
        offset: [0, -20],
        className: 'iss-tooltip',
      });

    // Orbit trail polyline
    trailPolyline = L.polyline([], {
      color: '#00d4aa',
      weight: 3,
      opacity: 0.8,
    }).addTo(map);

    // Close panels on map click
    map.on('click', () => activePanel.set(null));

    // Subscribe to theme changes
    unsubs.push(
      theme.subscribe((t) => {
        if (!tileLayer) return;
        tileLayer.setUrl(TILES[t] || TILES.dark);
      })
    );

    // Track followISS value for use in position subscription
    let currentFollow = false;
    unsubs.push(
      followISS.subscribe((v) => {
        currentFollow = v;
      })
    );

    // Subscribe to ISS position — update marker + pan if following
    unsubs.push(
      issPosition.subscribe((pos) => {
        if (!pos || !issMarker || !map) return;
        const latlng = [pos.latitude, pos.longitude];
        issMarker.setLatLng(latlng);

        // Update tooltip with altitude
        const alt = pos.altitude ? ` — ${pos.altitude.toFixed(1)} km` : '';
        issMarker.setTooltipContent(`International Space Station${alt}`);

        if (currentFollow) {
          map.panTo(latlng, { animate: true, duration: 1 });
        }
      })
    );

    // Subscribe to orbit trail
    unsubs.push(
      orbitTrail.subscribe((trail) => {
        if (!trailPolyline) return;
        trailPolyline.setLatLngs(trail);
      })
    );

    // Subscribe to user location
    unsubs.push(
      userLocation.subscribe((loc) => {
        if (!map) return;
        if (loc) {
          if (!userMarker) {
            userMarker = L.marker([loc.lat, loc.lng], { icon: userIcon })
              .addTo(map)
              .bindPopup(loc.name || 'Your location');
          } else {
            userMarker.setLatLng([loc.lat, loc.lng]);
            userMarker.setPopupContent(loc.name || 'Your location');
          }
        } else if (userMarker) {
          map.removeLayer(userMarker);
          userMarker = null;
        }
      })
    );
  });

  onDestroy(() => {
    unsubs.forEach((u) => u());
    if (map) {
      map.remove();
      map = null;
    }
  });
</script>

<div class="map-container" bind:this={mapEl}></div>

<style>
  .map-container {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    z-index: var(--z-map);
  }

  /* ISS Marker */
  :global(.iss-icon) {
    background: transparent !important;
    border: none !important;
  }

  :global(.iss-marker-container) {
    position: relative;
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  :global(.iss-marker-pulse) {
    position: absolute;
    width: 40px;
    height: 40px;
    background: var(--accent);
    border-radius: 50%;
    opacity: 0.3;
    animation: marker-pulse 2s ease-out infinite;
  }

  :global(.iss-marker-dot) {
    width: 12px;
    height: 12px;
    background: var(--accent);
    border: 2px solid rgba(10, 10, 18, 0.8);
    border-radius: 50%;
    box-shadow: 0 0 8px var(--accent);
    position: relative;
    z-index: 1;
  }

  /* User location marker */
  :global(.user-icon) {
    background: transparent !important;
    border: none !important;
  }

  :global(.user-marker-dot) {
    width: 14px;
    height: 14px;
    background: var(--accent-warm);
    border: 2px solid rgba(10, 10, 18, 0.8);
    border-radius: 50%;
    box-shadow: 0 0 6px var(--accent-warm);
  }

  /* ISS tooltip */
  :global(.iss-tooltip) {
    background: var(--bg-glass) !important;
    backdrop-filter: var(--glass-blur);
    -webkit-backdrop-filter: var(--glass-blur);
    border: 1px solid var(--glass-border) !important;
    color: var(--text-primary) !important;
    font-family: var(--font-mono);
    font-size: 12px;
    border-radius: 8px !important;
    padding: 6px 10px !important;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3) !important;
  }

  :global(.iss-tooltip::before) {
    border-top-color: var(--glass-border) !important;
  }
</style>
