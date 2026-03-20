# ISS Mission Control v2.0 — Design Specification

**Date:** 2026-03-20
**Status:** Draft
**Domain:** iss.jimchristian.net
**Purpose:** Portfolio showcase — immersive, full-screen ISS tracker with real orbital data

---

## 1. Overview

Transform the ISS Live Tracker from a vanilla JS prototype into a production-grade, immersive full-screen tracking experience. The map IS the app. Everything else floats on top as glassmorphic panels. No traditional app chrome.

### Design Reference

Inspired by [Light List Atlas](https://night-watch-bulwark.netlify.app/) — full-screen dark map canvas with floating translucent panels, warm cream typography, minimal chrome.

### What's Changing

| Aspect | Current (v1) | Target (v2) |
|--------|-------------|-------------|
| Framework | Vanilla JS, no build | Vite + Svelte |
| Layout | Header + sidebar + content | Full-screen map, floating panels |
| ISS data source | WhereTheISS.at (third-party) | Own backend via satellite.js + TLE |
| Pass predictions | Fake (random numbers) | Real SGP4 orbital mechanics |
| 3D globe | Three.js procedural earth | Cut — one view, done well |
| Video stream | Half the screen | Collapsible PiP window |
| Hosting | Local / GitHub Pages | iss.jimchristian.net (VPS + CF Worker) |

### What's NOT Changing

- Leaflet.js for the map (proven, lightweight)
- Dark/light theme support
- Crew data display
- PWA manifest

---

## 2. Architecture

### System Diagram

```
Browser (Svelte SPA)
    │
    ├── WebSocket (direct) ─────────────────┐
    │   wss://iss.jimchristian.net/ws       │
    │                                       │
    ├── REST ──► CF Worker ────►  VPS Backend (Node.js, Docker)
    │           (edge cache)                │
    │   iss-api.signalovernoise.at          │ Persistent services:
    │                                       │ - TLE fetch (CelesTrak, every 6h)
    │   Routes:                             │ - Position compute (satellite.js)
    │   GET /position (2s cache)            │ - Crew data (open-notify, hourly)
    │   GET /tle (6h cache, CF KV)          │ - WebSocket server (real-time push)
    │   GET /crew (1h cache)                │
    │   GET /passes (VPS compute, 5m cache) │
    │                                       │
    └───────────────────────────────────────┘
```

**Connection split:** REST goes through CF Worker (edge-cached). WebSocket connects directly to VPS (CF Workers do not proxy WebSocket connections). This means the frontend has two origins:
- `iss-api.signalovernoise.at` for REST (cross-origin, CORS headers)
- `wss://iss.jimchristian.net/ws` for WebSocket (same-origin to the SPA)

### 2.1 Frontend — Svelte SPA

- **Framework:** Vite + Svelte (compiles to minimal JS)
- **Build output:** Static files deployed to VPS via rsync
- **Served by:** nginx at `iss.jimchristian.net`
- **Key libraries:**
  - `leaflet` — interactive map
  - `satellite.js` — client-side pass prediction fallback
  - `anime.js` — smooth animations

### 2.2 Cloudflare Worker — API Edge Layer

- **Domain:** `api.iss.jimchristian.net` (CNAME to CF Worker route)
- **DNS:** Since jimchristian.net DNS is on IONOS, use a CF Worker on a custom domain via signalovernoise.at's CF account, OR use a Workers subdomain. Decision: use `iss-api.signalovernoise.at` (already on Cloudflare DNS) to avoid adding jimchristian.net to CF.
- **Alternative:** The frontend at `iss.jimchristian.net` calls `iss-api.signalovernoise.at` with CORS headers.

#### Routes

| Endpoint | Cache TTL | Source | Notes |
|----------|-----------|--------|-------|
| `GET /position` | 2 seconds | VPS backend | Current ISS lat/lng/alt/vel/visibility |
| `GET /tle` | 6 hours | VPS backend | Latest TLE data for satellite.js |
| `GET /crew` | 1 hour | VPS backend | Current ISS crew roster |
| `GET /passes?lat=X&lng=Y` | 5 minutes | VPS backend | SGP4 computation on VPS, cached at edge |

**Note on pass predictions:** Initially planned for edge compute, but satellite.js pass prediction (iterating 1-minute steps over 5 days, checking sun/observer geometry) risks exceeding CF Worker CPU limits (10ms free, 50ms paid). Safer to compute on VPS and cache at the edge.

**TLE caching in Worker:** On cache miss for `/tle`, the Worker fetches from VPS origin and stores in CF Cache API with 6-hour TTL. The `/passes` endpoint uses the same cached TLE to validate freshness before proxying to VPS.

#### CORS

```
Access-Control-Allow-Origin: https://iss.jimchristian.net
Access-Control-Allow-Methods: GET, OPTIONS
Access-Control-Max-Age: 86400
```

### 2.3 VPS Backend — Node.js Service

- **Runs as:** Docker container on IONOS VPS
- **Reverse proxy:** nginx (like n8n, Postiz patterns already on the VPS)
- **Internal port:** 3847 (arbitrary, nginx proxies to it)

#### Responsibilities

1. **TLE Fetcher** — Pulls latest ISS TLE from CelesTrak every 6 hours, stores in memory + file backup
2. **Position Computer** — Uses satellite.js + TLE to compute ISS position every second
3. **Crew Fetcher** — Polls open-notify.org hourly for crew data
4. **REST API** — Serves `/position`, `/tle`, `/crew` to the CF Worker
5. **WebSocket Server** — Pushes position updates to connected clients every 2 seconds (avoids polling)

#### Data Flow

```
CelesTrak TLE ──(every 6h)──► TLE Store
                                  │
                                  ▼
                          satellite.js SGP4
                                  │
                          ┌───────┴───────┐
                          ▼               ▼
                    REST /position    WebSocket push
                    (on demand)      (every 2s to clients)
```

### 2.4 Deployment

| Component | Deploy Method | Trigger |
|-----------|--------------|---------|
| Frontend (Svelte) | `npm run build` → rsync to VPS `/var/www/iss.jimchristian.net/` | Manual or git push hook |
| CF Worker | `wrangler deploy` | Manual |
| Backend | Docker build + restart on VPS | Manual SSH or deploy script |

---

## 3. Frontend Design

### 3.1 Layout Philosophy

The map fills `100vh × 100vw` edge-to-edge. All UI elements float on top as translucent panels. No header bar, no sidebar, no traditional app chrome. The experience is the map.

### 3.2 Panel Map

```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│  ┌──────────────┐                        ┌───────────────┐  │
│  │ TELEMETRY    │                        │  PiP STREAM   │  │
│  │ CARD         │                        │  (collapsible)│  │
│  │              │                        └───────────────┘  │
│  │              │                                           │
│  └──────────────┘                                           │
│                                                             │
│              ═══════════════════════                         │
│             (orbit trail)    ◉ ISS                          │
│              ─ ─ ─ ─ ─ ─ ─ ─ ─ ─                           │
│                                                             │
│                                                             │
│  ┌───────┐ ┌───────┐ ┌───────┐              ┌────────────┐ │
│  │ Crew  │ │ Passes│ │ Search│              │ Utils      │ │
│  └───────┘ └───────┘ └───────┘              └────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### 3.3 Telemetry Card (Top-Left, Always Visible)

Position: fixed, `top: 24px; left: 24px`

```
┌────────────────────────────┐
│  ISS MISSION CONTROL       │  ← 10px uppercase, warm grey
│                            │
│  51.6420°N                 │  ← 14px mono, cream
│  122.3148°W                │
│                            │
│  ALT    408.2 km           │  ← label: 10px grey, value: 14px mono
│  VEL    27,580 km/h        │
│                            │
│  ☀ Daylight                │  ← icon + status text
│  Over: Pacific Ocean       │  ← reverse geocoded region name
└────────────────────────────┘
```

- Width: ~260px
- Glassmorphic background (see Color Palette)
- Values update with subtle opacity flash animation (200ms)
- New: "Over: [region]" line — region name lookup strategy:
  - **Primary:** Client-side GeoJSON lookup against Natural Earth country/ocean boundaries (~200KB dataset, loaded once). No API calls needed.
  - **Fallback:** If GeoJSON fails to load, use coordinate-range heuristic (e.g., lat/lng bands mapped to ocean names).
  - **No Nominatim dependency** for this feature — the ISS spends ~70% of its time over water where Nominatim returns nothing.
  - Update frequency: every position tick (client-side lookup is instant)

### 3.4 PiP Stream Window (Top-Right, Collapsible)

Position: fixed, `top: 24px; right: 24px`

```
┌───────────────────────┐
│ ● LIVE   NASA HD      │  ← 10px, red dot pulses
│ ┌───────────────────┐ │
│ │                   │ │  ← YouTube iframe, 280×158 (16:9)
│ │   NASA Live Feed  │ │
│ │                   │ │
│ └───────────────────┘ │
│ [⛶ Expand]    [✕]    │  ← expand to ~560×315, or hide
└───────────────────────┘
```

- Draggable (user can reposition)
- Expand button doubles size, collapse returns to small
- Close button hides entirely; "Live" pill appears in utility bar to re-show
- Glassmorphic frame matching other panels
- Stream selector: click stream name to cycle between NASA Official / HD Earth View

### 3.5 Action Pills (Bottom-Left)

Position: fixed, `bottom: 24px; left: 24px`

Three pill buttons in a horizontal row with 8px gap:

| Pill | Icon | Opens |
|------|------|-------|
| Crew | Lucide `users` | Crew panel |
| Passes | Lucide `radar` | Pass predictions panel |
| Search | Lucide `search` | Location search panel |

- Each pill: `padding: 8px 16px`, glassmorphic, 10px uppercase label
- Active pill gets accent border (`--accent`)
- Only one panel open at a time; clicking another closes the current

#### Crew Panel

Anchored above the "Crew" pill, slides up on open.

```
┌─────────────────────────┐
│ CURRENT CREW             │
│ ─────────────────────── │
│ ● Oleg Kononenko    RSA │
│ ● Tracy Dyson      NASA │
│ ● ...                    │
│                          │
│ 7 crew aboard            │
└─────────────────────────┘
```

- Each crew member: dot + name + agency abbreviation
- Agency abbreviation sourced from crew API data
- Subtle stagger animation on open (anime.js)

#### Passes Panel

Anchored above the "Passes" pill. Requires location to be set.

```
┌──────────────────────────────┐
│ ISS PASSES                    │
│ ─────────────────────────── │
│ 📍 Valencia, Spain            │
│                               │
│ Today 21:34    6m 12s    72° │
│ ████████████░░░  EXCELLENT    │
│                               │
│ Tomorrow 04:12  4m 03s   38° │
│ ████████░░░░░░░  GOOD         │
│                               │
│ Tomorrow 20:51  5m 41s   55° │
│ ██████████░░░░░  GREAT        │
│                               │
│ [Change Location]             │
└──────────────────────────────┘
```

- Elevation bar: visual indicator of max elevation (higher = more visible)
- Quality labels: EXCELLENT (>60°), GREAT (>45°), GOOD (>30°), FAIR (<30°)
- "Change Location" reopens the search panel
- Data from real SGP4 predictions via the API

#### Search Panel

Anchored above the "Search" pill.

```
┌─────────────────────────┐
│ FIND LOCATION            │
│ ┌─────────────────┐ [→] │
│ │ Enter city...   │     │
│ └─────────────────┘     │
│ [◎ Use My Location]     │
│                          │
│ Current: Valencia, Spain │
└─────────────────────────┘
```

- Input + search button
- GPS button for geolocation
- Shows current location if set
- On location set: places marker on map, triggers pass prediction fetch, closes panel and opens Passes panel

### 3.6 Utility Icons (Bottom-Right)

Position: fixed, `bottom: 24px; right: 24px`

Horizontal row of icon-only buttons:

| Icon | Action | Active State | Condition |
|------|--------|-------------|-----------|
| `radio` | Re-show PiP stream | Red dot badge | Only visible when PiP is hidden |
| `crosshair` | Toggle follow ISS | Glows accent when active | Always visible |
| `maximize` | Toggle fullscreen | — | Always visible |
| `sun`/`moon` | Toggle theme | Swaps icon | Always visible |
| `share-2` | Share modal | — | Always visible |

- Each: 40×40px glassmorphic circle, icon centered
- 8px gap between icons
- "Live" button (radio icon) appears/disappears with slide animation when PiP is closed/opened

#### Share Modal

Triggered by share icon. Same glassmorphic style as other panels, centered overlay with backdrop dim.

```
┌───────────────────────────┐
│ SHARE                 [x] │
│ ─────────────────────── │
│ Share this ISS tracker    │
│                           │
│ [Twitter/X]  [Copy Link]  │
│                           │
│ [LinkedIn]   [Email]      │
└───────────────────────────┘
```

- Max-width: 360px, centered with `rgba(0,0,0,0.5)` backdrop
- Buttons: glassmorphic pills with icon + label
- Copy Link: shows "Copied!" feedback for 2s
- Close on backdrop click or Esc

### 3.7 Z-Index Stacking Order

From highest to lowest:

| Layer | Z-Index | Element |
|-------|---------|---------|
| 6 | 500 | Share modal + backdrop |
| 5 | 400 | PiP stream window (draggable, should float above panels) |
| 4 | 300 | Floating panels (Crew, Passes, Search) |
| 3 | 200 | Telemetry card |
| 2 | 100 | Action pills + utility icons |
| 1 | — | Map (base layer) |

### 3.8 Error, Loading, and Empty States

Every panel has three non-happy states:

#### Telemetry Card

- **Loading (initial):** Show `--` placeholder values with subtle pulse animation. Title shows "CONNECTING..."
- **WebSocket disconnected:** Yellow dot next to title (instead of no indicator). Text: "RECONNECTING..." Values show last-known data with `--text-label` color (dimmed) and timestamp: "Last update: 12s ago"
- **Backend down:** Red dot next to title. Text: "OFFLINE". Last-known values dimmed. After 60s of no data, values show `--`

#### Crew Panel

- **Loading:** Three skeleton rows (pulsing placeholder bars)
- **Empty (no crew data):** "Crew data unavailable" in `--text-label` color
- **Error:** "Unable to fetch crew data" with subtle retry link

#### Passes Panel

- **No location set:** "Set your location to see pass predictions" with arrow pointing to Search pill
- **Loading predictions:** "Calculating passes..." with small spinner
- **No passes found:** "No visible passes in the next 5 days" in `--text-label`
- **Error:** "Unable to compute passes" with retry link
- **Stale TLE warning:** If `tle_age_hours > 24`, show amber text: "Predictions may be less accurate (TLE data is [X]h old)"

#### PiP Stream

- **Stream unavailable:** Show fallback card with NASA logo placeholder and "Stream offline" text + direct YouTube link
- **Loading:** Show dark placeholder with subtle pulse

### 3.9 Map Configuration

#### Tiles

- **Dark theme:** CartoDB Dark Matter (`dark_all`)
- **Light theme:** CartoDB Positron (`light_all`)

#### ISS Marker

Keep the current pulsing dot approach — it works well:
- Outer: expanding ring animation (teal, fades out)
- Inner: solid 12px dot with glow shadow
- Color: `--accent` (#00d4aa)

#### Orbit Trail

- **Past trajectory:** Solid line, 3px, teal (`#00d4aa`), subtle glow via CSS shadow on the SVG path. Store last 300 points (10 minutes of data).
- **Future trajectory:** Dashed line, 2px, amber (`#ffb347`), computed from SGP4 propagation (next 45 minutes). Updates every position tick.
- **Orbit wrapping:** Handle antimeridian crossing properly (Leaflet `worldCopyJump: true` already set).

#### User Location Marker

- Small warm dot (8px, `#ffb347`) with white border
- Popup on click showing location name

#### Initial View

- Zoom level 2, centered on current ISS position
- Animate to ISS position on first data load

### 3.10 Interactions

| Trigger | Behavior |
|---------|----------|
| Page load | Map fades in (500ms), telemetry card slides from left (300ms, stagger), pills rise from bottom (300ms, stagger) |
| ISS position update | Marker smoothly animates to new position (1800ms easeOutQuad), trail extends, telemetry values flash |
| Click action pill | Panel slides up from pill (250ms easeOutExpo), other panels close |
| Click map background | Close any open panel |
| Toggle follow | Crosshair icon glows, map pans to ISS and tracks each update |
| Hover ISS marker | Tooltip: "International Space Station" + altitude |
| PiP drag | Reposition stream window (constrained to viewport) |
| PiP expand | Animate to 560×315 (300ms) |
| Theme toggle | Map tiles swap, panel backgrounds adjust, smooth transition |
| Keyboard `F` | Toggle follow mode |
| Keyboard `C` | Toggle crew panel |
| Keyboard `P` | Toggle passes panel |
| Keyboard `Esc` | Close any open panel/modal |
| Keyboard `/` | Focus search input |

### 3.10 Color Palette

#### Dark Theme (Default)

| Token | Value | Usage |
|-------|-------|-------|
| `--bg-glass` | `rgba(10, 10, 18, 0.75)` | Panel backgrounds |
| `--bg-glass-hover` | `rgba(10, 10, 18, 0.85)` | Panel hover state |
| `--glass-border` | `rgba(255, 255, 255, 0.08)` | Panel borders |
| `--glass-border-active` | `rgba(0, 212, 170, 0.3)` | Active panel borders |
| `--glass-blur` | `blur(16px)` | Backdrop filter |
| `--text-primary` | `#e8e4dc` | Warm cream, body text |
| `--text-label` | `#8a8577` | Uppercase labels |
| `--text-mono` | `#d4d0c8` | Monospace values |
| `--accent` | `#00d4aa` | ISS marker, active states, orbit trail |
| `--accent-glow` | `rgba(0, 212, 170, 0.3)` | Glow effects |
| `--accent-warm` | `#ffb347` | Future orbit, user location |
| `--live-red` | `#ff4444` | Live stream indicator |
| `--quality-excellent` | `#00d4aa` | Pass quality |
| `--quality-great` | `#66ddbb` | Pass quality |
| `--quality-good` | `#ffb347` | Pass quality |
| `--quality-fair` | `#8a8577` | Pass quality |

#### Light Theme

| Token | Value | Usage |
|-------|-------|-------|
| `--bg-glass` | `rgba(255, 255, 255, 0.80)` | Panel backgrounds |
| `--bg-glass-hover` | `rgba(255, 255, 255, 0.90)` | Panel hover state |
| `--glass-border` | `rgba(0, 0, 0, 0.08)` | Panel borders |
| `--glass-border-active` | `rgba(0, 136, 102, 0.3)` | Active panel borders |
| `--glass-blur` | `blur(16px)` | Backdrop filter (same as dark) |
| `--text-primary` | `#1a1a1a` | Dark text |
| `--text-label` | `#6b6b6b` | Labels |
| `--text-mono` | `#2a2a2a` | Monospace values |
| `--accent` | `#008866` | Darker teal for contrast |
| `--accent-glow` | `rgba(0, 136, 102, 0.2)` | Glow effects |
| `--accent-warm` | `#cc8833` | Darker amber |
| `--live-red` | `#dd3333` | Live stream indicator |
| `--quality-excellent` | `#008866` | Pass quality |
| `--quality-great` | `#44aa88` | Pass quality |
| `--quality-good` | `#cc8833` | Pass quality |
| `--quality-fair` | `#6b6b6b` | Pass quality |

### 3.11 Typography

| Element | Font | Size | Weight | Extras |
|---------|------|------|--------|--------|
| Panel titles | Inter | 10px | 600 | uppercase, `letter-spacing: 0.1em` |
| Labels (ALT, VEL) | Inter | 10px | 600 | uppercase, `letter-spacing: 0.08em`, `--text-label` |
| Telemetry values | JetBrains Mono | 14px | 500 | `--text-mono` |
| Pill labels | Inter | 11px | 500 | uppercase, `letter-spacing: 0.06em` |
| Panel body text | Inter | 13px | 400 | `--text-primary` |
| Crew names | Inter | 13px | 500 | `--text-primary` |
| Pass times | JetBrains Mono | 13px | 500 | `--text-mono` |

### 3.12 Responsive Design

#### Desktop (>1024px)

Full layout as described above.

#### Tablet (768–1024px)

- Same floating panel approach
- Telemetry card slightly narrower (240px)
- PiP stream smaller (240×135)
- Action pills and utility icons same positions

#### Mobile (<768px)

- **Telemetry:** Compact horizontal bar at top, single row: `LAT 51.6° | LNG 122.3° | ALT 408km`
- **Action pills:** Icons only (no labels), bottom-left
- **Utility icons:** Bottom-right, 36px circles
- **Panels:** Open as bottom sheets (slide up from bottom, max 60vh)
- **PiP:** Hidden by default. "Live" icon in utility bar to show. When shown, smaller (200×112).
- **Search:** Bottom sheet with auto-focus on input

---

## 4. Backend API Specification

### 4.1 GET /position

Returns current ISS position computed from TLE data.

```json
{
  "latitude": 51.642,
  "longitude": -122.315,
  "altitude": 408.2,
  "velocity": 27580,
  "visibility": "daylight",
  "timestamp": 1711929600,
  "footprint": 4520.3,
  "region": "Pacific Ocean"
}
```

- `footprint`: ISS ground visibility radius in km (how large an area on Earth can currently see the ISS). Not displayed in UI but available for future use (e.g., visibility circle on map).
- `region`: Current region name from server-side Natural Earth lookup. Used as fallback if client-side GeoJSON hasn't loaded yet.

**Note:** `magnitude` field was removed. satellite.js does not compute apparent magnitude — a proper implementation requires phase angle + albedo estimation, which is out of scope for v2.

### 4.2 GET /tle

Returns current TLE data for client-side satellite.js usage.

```json
{
  "line1": "1 25544U 98067A   26079.5...",
  "line2": "2 25544  51.6...",
  "epoch": "2026-03-20T12:00:00Z",
  "age_hours": 2.3
}
```

### 4.3 GET /crew

Returns current ISS crew roster.

```json
{
  "count": 7,
  "crew": [
    { "name": "Oleg Kononenko", "agency": "RSA", "role": "Commander" },
    { "name": "Tracy Dyson", "agency": "NASA", "role": "Flight Engineer" }
  ],
  "updated": "2026-03-20T06:00:00Z"
}
```

### 4.4 GET /passes?lat=X&lng=Y&days=5

Returns visible ISS passes for a location. Computed at the CF Worker edge using satellite.js + cached TLE data.

```json
{
  "location": { "lat": 39.47, "lng": -0.376 },
  "passes": [
    {
      "start": "2026-03-20T21:34:00Z",
      "end": "2026-03-20T21:40:12Z",
      "duration_seconds": 372,
      "max_elevation": 72.3,
      "start_azimuth": "NW",
      "end_azimuth": "SE",
      "start_azimuth_degrees": 315,
      "end_azimuth_degrees": 135,
      "quality": "excellent"
    }
  ],
  "tle_age_hours": 2.3
}
```

### 4.5 WebSocket /ws

Push-based position updates. Client connects once, receives updates every 2 seconds.

```json
// Server → Client (every 2s)
{
  "type": "position",
  "data": {
    "latitude": 51.642,
    "longitude": -122.315,
    "altitude": 408.2,
    "velocity": 27580,
    "visibility": "daylight",
    "timestamp": 1711929600
  }
}

// Server → Client (on TLE update)
{
  "type": "tle_update",
  "data": {
    "line1": "...",
    "line2": "...",
    "epoch": "2026-03-20T12:00:00Z"
  }
}
```

#### Connection Strategy

1. **Primary:** WebSocket to `wss://iss.jimchristian.net/ws` (direct to VPS, not through CF Worker)
2. **Fallback:** REST polling `GET /position` every 2s via CF Worker

#### WebSocket Reconnection

- On disconnect: exponential backoff starting at 1s, doubling each attempt, max 30s
- Max reconnect attempts: 10 before falling back to REST polling permanently for the session
- On successful reconnect: resume WebSocket, stop REST polling
- UI indicator: telemetry card shows connection status (green dot = WS, yellow dot = reconnecting, amber dot = REST fallback, red dot = no connection)
- On visibility change (`document.hidden`): disconnect WS when tab hidden, reconnect when visible (saves server resources)

---

## 5. Infrastructure

### 5.1 VPS (IONOS)

#### Docker Service

```yaml
# docker-compose.yml
services:
  iss-backend:
    build: ./backend
    container_name: iss-backend
    restart: unless-stopped
    ports:
      - "127.0.0.1:3847:3847"
    environment:
      - NODE_ENV=production
      - PORT=3847
    volumes:
      - ./data:/app/data  # TLE cache persistence
```

#### nginx Configuration

```nginx
# /etc/nginx/sites-available/iss.jimchristian.net
server {
    listen 443 ssl http2;
    server_name iss.jimchristian.net;

    ssl_certificate /etc/letsencrypt/live/jimchristian.net-0001/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/jimchristian.net-0001/privkey.pem;

    # Frontend static files
    root /var/www/iss.jimchristian.net;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;  # SPA fallback
    }

    # Backend API (internal, CF Worker proxies to this)
    location /api/ {
        proxy_pass http://127.0.0.1:3847/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # WebSocket endpoint
    location /ws {
        proxy_pass http://127.0.0.1:3847/ws;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 86400;
    }
}

server {
    listen 80;
    server_name iss.jimchristian.net;
    return 301 https://$host$request_uri;
}
```

### 5.2 Cloudflare Worker

- **Account:** Existing CF account (signalovernoise.at zone)
- **Worker name:** `iss-api`
- **Route:** `iss-api.signalovernoise.at/*`
- **Backend origin:** `https://iss.jimchristian.net/api/`

The Worker handles:
1. Edge caching with route-specific TTLs
2. Pass prediction computation using satellite.js (runs in Worker runtime)
3. CORS headers for cross-origin requests from `iss.jimchristian.net`
4. Rate limiting (100 req/min per IP)

### 5.3 DNS Records

| Record | Type | Value | Where |
|--------|------|-------|-------|
| `iss.jimchristian.net` | A | 87.106.242.6 | IONOS DNS |
| `iss-api.signalovernoise.at` | CNAME | Workers route | Cloudflare DNS |

### 5.4 SSL

- `iss.jimchristian.net` — covered by existing wildcard cert (`*.jimchristian.net`)
- `iss-api.signalovernoise.at` — Cloudflare edge cert (automatic)

---

## 6. Tech Stack Summary

| Layer | Technology | Why |
|-------|-----------|-----|
| Frontend framework | Svelte + Vite | Compiles to minimal JS, reactive, no virtual DOM |
| Map | Leaflet.js | Proven, lightweight, good mobile support |
| Animations | anime.js | Already using, smooth and lightweight |
| Icons | Lucide | Already using, tree-shakeable |
| Orbital mechanics | satellite.js | SGP4/SDP4 propagation, works in browser + Node + CF Workers |
| Backend runtime | Node.js (Docker) | satellite.js is native JS, simple deployment |
| Edge cache | Cloudflare Worker | Global edge, cheap, runs JS natively |
| Web server | nginx | Already serving 12+ sites on the VPS |
| Fonts | Inter + JetBrains Mono | Already loaded, excellent for UI + telemetry |

---

## 7. Accessibility

For a portfolio piece, baseline accessibility is expected:

- **ARIA labels** on all icon-only buttons (utility bar, action pills on mobile). Example: `aria-label="Toggle follow mode"`
- **`aria-live="polite"`** on telemetry values so screen readers announce updates (throttled to every 10s to avoid noise)
- **Keyboard focus management:** When a panel opens, focus moves to the panel. When it closes, focus returns to the triggering pill. Tab trapping inside modals (share modal).
- **Focus visible styles:** All interactive elements show a visible focus ring (`outline: 2px solid var(--accent)`) when navigated via keyboard
- **Color contrast:** Verify `--text-label` on `--bg-glass` meets WCAG 2.1 AA (4.5:1 for small text). The warm grey `#8a8577` on `rgba(10,10,18,0.75)` needs verification — may need to lighten to `#9a9587` if it fails.
- **Reduced motion:** Respect `prefers-reduced-motion: reduce` — disable anime.js animations, use instant transitions
- **Skip to content:** Not applicable (no header/nav to skip past — the map IS the content)

---

## 8. Svelte Component Structure

**Note on PiP drag:** Draggable PiP requires either a lightweight drag library or a custom Svelte action (~50 lines for pointer events + viewport constraints + touch support). No external dependency needed — implement as a `use:draggable` Svelte action.

```
src/
├── App.svelte                 # Root: map + floating panels
├── lib/
│   ├── components/
│   │   ├── Map.svelte         # Leaflet map (full viewport)
│   │   ├── TelemetryCard.svelte    # Top-left telemetry panel
│   │   ├── PipStream.svelte        # Top-right PiP video
│   │   ├── ActionPills.svelte      # Bottom-left pill buttons
│   │   ├── UtilityBar.svelte       # Bottom-right icon buttons
│   │   ├── CrewPanel.svelte        # Floating crew list
│   │   ├── PassesPanel.svelte      # Floating pass predictions
│   │   ├── SearchPanel.svelte      # Floating location search
│   │   ├── ShareModal.svelte       # Share overlay
│   │   └── ISSMarker.svelte        # Custom Leaflet marker
│   ├── stores/
│   │   ├── iss.js             # ISS position, telemetry (reactive store)
│   │   ├── crew.js            # Crew data store
│   │   ├── location.js        # User location + pass predictions
│   │   ├── ui.js              # Panel states, theme, follow mode
│   │   └── stream.js          # PiP state, stream URL
│   ├── services/
│   │   ├── api.js             # REST client (CF Worker endpoints)
│   │   ├── websocket.js       # WebSocket connection + reconnect
│   │   └── geocode.js         # Nominatim reverse geocoding (cached)
│   └── utils/
│       ├── map.js             # Map helpers (orbit lines, markers)
│       ├── format.js          # Number/date formatting
│       └── keyboard.js        # Keyboard shortcut handler
├── app.css                    # Global styles, CSS variables, glassmorphic base
└── main.js                    # Svelte mount point
```

---

## 9. Migration Path

### Phase 1: Backend + Infrastructure

1. Build Node.js backend service (TLE fetch, position compute, WebSocket)
2. Dockerize and deploy to VPS
3. Set up nginx config for iss.jimchristian.net
4. Build and deploy CF Worker (cache proxy + pass predictions)
5. Verify API endpoints work end-to-end

### Phase 2: Frontend — Svelte Migration

1. Scaffold Vite + Svelte project
2. Implement full-screen Leaflet map with ISS marker + orbit trails
3. Connect to backend via WebSocket (REST fallback)
4. Build telemetry card with live data
5. Build action pills + floating panels (Crew, Passes, Search)

### Phase 3: Frontend — Polish

1. PiP stream window (draggable, collapsible)
2. Theme system (dark/light with smooth transitions)
3. Keyboard shortcuts
4. Responsive layouts (tablet, mobile)
5. Loading animation + initial reveal sequence
6. Share modal
7. PWA manifest update

### Phase 4: Production Hardening

1. Error states (API down, WebSocket disconnect, stale data indicators)
2. Offline handling (last-known position display)
3. Performance audit (bundle size, Lighthouse)
4. SEO + Open Graph meta tags
5. Deploy script for frontend (`npm run build && rsync`)

---

## 10. Success Criteria

- [ ] ISS position updates in real-time via WebSocket (2s intervals)
- [ ] Position data sourced from own backend (not WhereTheISS.at)
- [ ] Pass predictions are real SGP4 calculations, not random data
- [ ] Full-screen immersive map experience, no traditional app chrome
- [ ] Glassmorphic floating panels match reference aesthetic
- [ ] PiP NASA stream is collapsible and draggable
- [ ] Works on mobile with bottom-sheet panels
- [ ] Lighthouse performance score > 90
- [ ] Deployed at iss.jimchristian.net with SSL
- [ ] Portfolio-quality: something you'd show a client or employer

---

## 11. Out of Scope

- User accounts or authentication
- Database (all state is ephemeral or in-memory)
- Multiple satellite tracking (ISS only for v2)
- Weather overlay (future enhancement)
- Push notifications (future enhancement)
- Amateur radio frequencies (future enhancement)

---

## 12. Open Questions

1. **Crew data source:** open-notify.org is unreliable. Consider scraping NASA's ISS crew page or maintaining a manual JSON file updated periodically.
2. **Region name:** Nominatim reverse geocoding has rate limits (1 req/sec). Cache aggressively — ISS moves fast but regions change slowly (ocean for long stretches).
3. **Stream URLs:** NASA changes YouTube stream URLs periodically. May need a config endpoint or manual update mechanism.
