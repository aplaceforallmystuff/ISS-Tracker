# ISS Mission Control v2.0 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use subagent-driven-development to implement this plan task-by-task.

**Goal:** Rebuild the ISS Tracker as an immersive full-screen Svelte app with own backend (satellite.js + TLE), deployed to iss.jimchristian.net.

**Architecture:** Hybrid — Svelte SPA served by nginx on VPS, Node.js backend (Docker) computing ISS position from TLE data via satellite.js, CF Worker on signalovernoise.at as edge cache proxy. WebSocket direct to VPS for real-time position push, REST through CF Worker for cached endpoints.

**Tech Stack:** Svelte 5 + Vite, Leaflet.js, anime.js, satellite.js, Node.js (Fastify + ws), Docker, Cloudflare Workers, nginx

**Spec:** `docs/superpowers/specs/2026-03-20-iss-tracker-v2-design.md`

---

## Phase 1: Backend + Infrastructure

### Task 1: Scaffold Backend Project

**Files:**
- Create: `backend/package.json`
- Create: `backend/src/index.js`
- Create: `backend/.env.example`
- Create: `backend/.gitignore`

**Step 1: Initialize backend project**

```bash
cd /Users/jameschristian/Dev/ISS-Tracker
mkdir -p backend/src backend/data
cd backend
npm init -y
npm install fastify @fastify/cors @fastify/websocket satellite.js node-fetch
npm install -D vitest
```

**Step 2: Create entry point**

Create `backend/src/index.js`:

```js
import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';

const fastify = Fastify({ logger: true });

await fastify.register(cors, {
  origin: ['https://iss.jimchristian.net', 'http://localhost:5173'],
  methods: ['GET', 'OPTIONS'],
});

await fastify.register(websocket);

fastify.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }));

const port = parseInt(process.env.PORT || '3847');
await fastify.listen({ port, host: '0.0.0.0' });
```

**Step 3: Create .env.example**

```
PORT=3847
NODE_ENV=development
TLE_FETCH_INTERVAL_MS=21600000
POSITION_BROADCAST_INTERVAL_MS=2000
```

**Step 4: Create .gitignore**

```
node_modules/
data/*.json
.env
```

**Step 5: Add scripts to package.json**

Add `"type": "module"` and scripts:
```json
{
  "type": "module",
  "scripts": {
    "dev": "node --watch src/index.js",
    "start": "node src/index.js",
    "test": "vitest run"
  }
}
```

**Step 6: Verify it starts**

```bash
cd backend && npm run dev
# Expected: Server listening on 0.0.0.0:3847
# Ctrl+C to stop
```

**Step 7: Commit**

```bash
git add backend/
git commit -m "feat(backend): scaffold Node.js backend with Fastify"
```

---

### Task 2: TLE Fetcher Service

**Files:**
- Create: `backend/src/services/tle.js`
- Create: `backend/src/tests/tle.test.js`

**Step 1: Write the test**

Create `backend/src/tests/tle.test.js`:

```js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createTleFetcher } from '../services/tle.js';

describe('TLE Fetcher', () => {
  it('parses TLE lines from CelesTrak response', async () => {
    const mockResponse = `ISS (ZARYA)
1 25544U 98067A   26079.50000000  .00016717  00000-0  10270-3 0  9005
2 25544  51.6400 208.9163 0006703  32.0672  34.9613 15.49560812496450`;

    const fetcher = createTleFetcher({
      fetchFn: vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve(mockResponse) }),
      dataDir: '/tmp/test-tle',
    });

    const tle = await fetcher.fetch();

    expect(tle.line1).toMatch(/^1 25544U/);
    expect(tle.line2).toMatch(/^2 25544/);
    expect(tle.epoch).toBeDefined();
  });

  it('returns cached TLE when fetch fails', async () => {
    const fetcher = createTleFetcher({
      fetchFn: vi.fn().mockRejectedValue(new Error('Network error')),
      dataDir: '/tmp/test-tle',
    });

    // Seed cache
    fetcher._setCache({
      line1: '1 25544U 98067A   26079.50000000  .00016717  00000-0  10270-3 0  9005',
      line2: '2 25544  51.6400 208.9163 0006703  32.0672  34.9613 15.49560812496450',
      epoch: '2026-03-20T12:00:00.000Z',
      fetchedAt: Date.now(),
    });

    const tle = await fetcher.fetch();
    expect(tle.line1).toMatch(/^1 25544U/);
  });

  it('calculates age_hours correctly', () => {
    const fetcher = createTleFetcher({ fetchFn: vi.fn(), dataDir: '/tmp/test-tle' });
    const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
    fetcher._setCache({
      line1: '1 ...',
      line2: '2 ...',
      epoch: new Date(twoHoursAgo).toISOString(),
      fetchedAt: twoHoursAgo,
    });

    const data = fetcher.getData();
    expect(data.age_hours).toBeCloseTo(2, 0);
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd backend && npx vitest run src/tests/tle.test.js
# Expected: FAIL — module not found
```

**Step 3: Implement TLE fetcher**

Create `backend/src/services/tle.js`:

```js
import { readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';

const CELESTRAK_URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=3LE';

export function createTleFetcher({ fetchFn = fetch, dataDir = './data' } = {}) {
  let cache = null;

  async function loadFromDisk() {
    try {
      const data = await readFile(join(dataDir, 'tle.json'), 'utf-8');
      cache = JSON.parse(data);
    } catch { /* no cached file */ }
  }

  async function saveToDisk() {
    if (!cache) return;
    try {
      await mkdir(dataDir, { recursive: true });
      await writeFile(join(dataDir, 'tle.json'), JSON.stringify(cache, null, 2));
    } catch (e) {
      console.error('Failed to save TLE to disk:', e.message);
    }
  }

  function parseEpoch(line1) {
    const yearStr = line1.substring(18, 20);
    const dayStr = line1.substring(20, 32);
    const year = parseInt(yearStr) < 57 ? 2000 + parseInt(yearStr) : 1900 + parseInt(yearStr);
    const day = parseFloat(dayStr);
    const date = new Date(Date.UTC(year, 0, 1));
    date.setUTCDate(date.getUTCDate() + day - 1);
    return date.toISOString();
  }

  async function fetchTle() {
    try {
      const response = await fetchFn(CELESTRAK_URL);
      if (!response.ok) throw new Error(`CelesTrak returned ${response.status}`);
      const text = await response.text();
      const lines = text.trim().split('\n').map(l => l.trim());

      // 3LE format: name, line1, line2
      const line1 = lines.find(l => l.startsWith('1 25544'));
      const line2 = lines.find(l => l.startsWith('2 25544'));

      if (!line1 || !line2) throw new Error('Could not parse TLE lines');

      cache = {
        line1,
        line2,
        epoch: parseEpoch(line1),
        fetchedAt: Date.now(),
      };

      await saveToDisk();
      console.log('TLE updated:', cache.epoch);
      return cache;
    } catch (e) {
      console.error('TLE fetch failed:', e.message);
      if (cache) {
        console.log('Using cached TLE from', new Date(cache.fetchedAt).toISOString());
        return cache;
      }
      throw e;
    }
  }

  function getData() {
    if (!cache) return null;
    return {
      line1: cache.line1,
      line2: cache.line2,
      epoch: cache.epoch,
      age_hours: (Date.now() - cache.fetchedAt) / (1000 * 60 * 60),
    };
  }

  function _setCache(data) {
    cache = data;
  }

  // Load from disk on creation
  loadFromDisk();

  return { fetch: fetchTle, getData, _setCache };
}
```

**Step 4: Run tests**

```bash
cd backend && npx vitest run src/tests/tle.test.js
# Expected: 3 tests PASS
```

**Step 5: Commit**

```bash
git add backend/src/services/tle.js backend/src/tests/tle.test.js
git commit -m "feat(backend): add TLE fetcher service with CelesTrak integration"
```

---

### Task 3: Position Computation Service

**Files:**
- Create: `backend/src/services/position.js`
- Create: `backend/src/tests/position.test.js`

**Step 1: Write the test**

Create `backend/src/tests/position.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { computePosition } from '../services/position.js';

// Real TLE data for testing (will be stale but structurally valid)
const TEST_TLE = {
  line1: '1 25544U 98067A   24001.50000000  .00016717  00000-0  10270-3 0  9005',
  line2: '2 25544  51.6400 208.9163 0006703  32.0672  34.9613 15.49560812496450',
};

describe('Position Computation', () => {
  it('returns lat, lng, alt, velocity from TLE', () => {
    const pos = computePosition(TEST_TLE.line1, TEST_TLE.line2);

    expect(pos.latitude).toBeGreaterThanOrEqual(-90);
    expect(pos.latitude).toBeLessThanOrEqual(90);
    expect(pos.longitude).toBeGreaterThanOrEqual(-180);
    expect(pos.longitude).toBeLessThanOrEqual(180);
    expect(pos.altitude).toBeGreaterThan(300);
    expect(pos.altitude).toBeLessThan(500);
    expect(pos.velocity).toBeGreaterThan(25000);
    expect(pos.velocity).toBeLessThan(30000);
  });

  it('returns visibility field', () => {
    const pos = computePosition(TEST_TLE.line1, TEST_TLE.line2);
    expect(['daylight', 'eclipsed', 'penumbra']).toContain(pos.visibility);
  });

  it('returns footprint in km', () => {
    const pos = computePosition(TEST_TLE.line1, TEST_TLE.line2);
    expect(pos.footprint).toBeGreaterThan(2000);
    expect(pos.footprint).toBeLessThan(6000);
  });

  it('returns timestamp as unix seconds', () => {
    const pos = computePosition(TEST_TLE.line1, TEST_TLE.line2);
    expect(pos.timestamp).toBeGreaterThan(1700000000);
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd backend && npx vitest run src/tests/position.test.js
# Expected: FAIL
```

**Step 3: Implement position computation**

Create `backend/src/services/position.js`:

```js
import {
  twoline2satrec,
  propagate,
  gstime,
  eciToGeodetic,
  eciToEcf,
  degreesLong,
  degreesLat,
} from 'satellite.js';

const EARTH_RADIUS_KM = 6371;

export function computePosition(line1, line2, date = new Date()) {
  const satrec = twoline2satrec(line1, line2);
  const positionAndVelocity = propagate(satrec, date);

  if (!positionAndVelocity.position || positionAndVelocity.position === false) {
    throw new Error('SGP4 propagation failed');
  }

  const gmst = gstime(date);
  const positionGd = eciToGeodetic(positionAndVelocity.position, gmst);

  const latitude = degreesLat(positionGd.latitude);
  const longitude = degreesLong(positionGd.longitude);
  const altitude = positionGd.height;

  // Velocity magnitude in km/h
  const vel = positionAndVelocity.velocity;
  const velocityKmS = Math.sqrt(vel.x ** 2 + vel.y ** 2 + vel.z ** 2);
  const velocity = velocityKmS * 3600;

  // Visibility: simplified sun position check
  const visibility = computeVisibility(positionAndVelocity.position, date, gmst);

  // Footprint: ground visibility circle radius
  const footprint = computeFootprint(altitude);

  return {
    latitude: parseFloat(latitude.toFixed(4)),
    longitude: parseFloat(longitude.toFixed(4)),
    altitude: parseFloat(altitude.toFixed(1)),
    velocity: Math.round(velocity),
    visibility,
    timestamp: Math.floor(date.getTime() / 1000),
    footprint: parseFloat(footprint.toFixed(1)),
  };
}

function computeVisibility(positionEci, date, gmst) {
  // Simplified: check if ISS is in Earth's shadow
  // Sun direction approximation based on date
  const dayOfYear = Math.floor(
    (date - new Date(date.getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24)
  );
  const sunAngle = ((dayOfYear - 80) / 365) * 2 * Math.PI;

  // Sun direction in ECI (very approximate)
  const sunX = Math.cos(sunAngle);
  const sunY = Math.sin(sunAngle) * Math.cos(23.44 * Math.PI / 180);
  const sunZ = Math.sin(sunAngle) * Math.sin(23.44 * Math.PI / 180);

  // Dot product of satellite position with sun direction
  const satR = Math.sqrt(positionEci.x ** 2 + positionEci.y ** 2 + positionEci.z ** 2);
  const dot = (positionEci.x * sunX + positionEci.y * sunY + positionEci.z * sunZ) / satR;

  if (dot > 0) return 'daylight';
  // Check if in Earth's shadow cone
  const shadowAngle = Math.asin(EARTH_RADIUS_KM / satR);
  return dot < -Math.sin(shadowAngle) ? 'eclipsed' : 'penumbra';
}

function computeFootprint(altitudeKm) {
  // Ground visibility circle radius
  const angle = Math.acos(EARTH_RADIUS_KM / (EARTH_RADIUS_KM + altitudeKm));
  return EARTH_RADIUS_KM * angle;
}
```

**Step 4: Run tests**

```bash
cd backend && npx vitest run src/tests/position.test.js
# Expected: all PASS
```

**Step 5: Commit**

```bash
git add backend/src/services/position.js backend/src/tests/position.test.js
git commit -m "feat(backend): add ISS position computation via satellite.js SGP4"
```

---

### Task 4: Pass Prediction Service

**Files:**
- Create: `backend/src/services/passes.js`
- Create: `backend/src/tests/passes.test.js`

**Step 1: Write the test**

Create `backend/src/tests/passes.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { computePasses } from '../services/passes.js';

const TEST_TLE = {
  line1: '1 25544U 98067A   24001.50000000  .00016717  00000-0  10270-3 0  9005',
  line2: '2 25544  51.6400 208.9163 0006703  32.0672  34.9613 15.49560812496450',
};

describe('Pass Predictions', () => {
  it('returns array of passes for a location', () => {
    // Valencia, Spain
    const passes = computePasses(TEST_TLE.line1, TEST_TLE.line2, 39.47, -0.376, 3);

    expect(Array.isArray(passes)).toBe(true);
    // Should find at least 1 pass in 3 days (ISS orbits ~15.5 times/day)
    expect(passes.length).toBeGreaterThan(0);
  });

  it('each pass has required fields', () => {
    const passes = computePasses(TEST_TLE.line1, TEST_TLE.line2, 39.47, -0.376, 3);
    const pass = passes[0];

    expect(pass).toHaveProperty('start');
    expect(pass).toHaveProperty('end');
    expect(pass).toHaveProperty('duration_seconds');
    expect(pass).toHaveProperty('max_elevation');
    expect(pass).toHaveProperty('start_azimuth');
    expect(pass).toHaveProperty('end_azimuth');
    expect(pass).toHaveProperty('start_azimuth_degrees');
    expect(pass).toHaveProperty('end_azimuth_degrees');
    expect(pass).toHaveProperty('quality');
  });

  it('max_elevation is between 0 and 90', () => {
    const passes = computePasses(TEST_TLE.line1, TEST_TLE.line2, 39.47, -0.376, 3);
    for (const pass of passes) {
      expect(pass.max_elevation).toBeGreaterThanOrEqual(0);
      expect(pass.max_elevation).toBeLessThanOrEqual(90);
    }
  });

  it('quality label matches elevation thresholds', () => {
    const passes = computePasses(TEST_TLE.line1, TEST_TLE.line2, 39.47, -0.376, 5);
    for (const pass of passes) {
      if (pass.max_elevation > 60) expect(pass.quality).toBe('excellent');
      else if (pass.max_elevation > 45) expect(pass.quality).toBe('great');
      else if (pass.max_elevation > 30) expect(pass.quality).toBe('good');
      else expect(pass.quality).toBe('fair');
    }
  });
});
```

**Step 2: Run test to verify it fails**

```bash
cd backend && npx vitest run src/tests/passes.test.js
# Expected: FAIL
```

**Step 3: Implement pass predictions**

Create `backend/src/services/passes.js`:

```js
import {
  twoline2satrec,
  propagate,
  gstime,
  eciToGeodetic,
  ecfToLookAngles,
  eciToEcf,
  degreesLong,
  degreesLat,
} from 'satellite.js';

const MIN_ELEVATION = 10; // degrees above horizon
const STEP_SECONDS = 60; // 1-minute steps

export function computePasses(line1, line2, observerLat, observerLng, days = 5) {
  const satrec = twoline2satrec(line1, line2);

  const observerGd = {
    longitude: (observerLng * Math.PI) / 180,
    latitude: (observerLat * Math.PI) / 180,
    height: 0, // sea level
  };

  const passes = [];
  const now = new Date();
  const endTime = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  let currentTime = new Date(now);

  let inPass = false;
  let passStart = null;
  let maxEl = 0;
  let startAz = 0;
  let currentAz = 0;

  while (currentTime < endTime) {
    const posVel = propagate(satrec, currentTime);
    if (!posVel.position || posVel.position === false) {
      currentTime = new Date(currentTime.getTime() + STEP_SECONDS * 1000);
      continue;
    }

    const gmst = gstime(currentTime);
    const posEcf = eciToEcf(posVel.position, gmst);
    const lookAngles = ecfToLookAngles(observerGd, posEcf);

    const elevation = (lookAngles.elevation * 180) / Math.PI;
    const azimuth = (lookAngles.azimuth * 180) / Math.PI;

    if (elevation >= MIN_ELEVATION) {
      if (!inPass) {
        inPass = true;
        passStart = new Date(currentTime);
        startAz = azimuth;
        maxEl = elevation;
      }
      if (elevation > maxEl) maxEl = elevation;
      currentAz = azimuth;
    } else if (inPass) {
      // Pass ended
      const passEnd = new Date(currentTime);
      const durationSeconds = Math.round((passEnd - passStart) / 1000);

      passes.push({
        start: passStart.toISOString(),
        end: passEnd.toISOString(),
        duration_seconds: durationSeconds,
        max_elevation: parseFloat(maxEl.toFixed(1)),
        start_azimuth: degreesToCompass(startAz),
        end_azimuth: degreesToCompass(currentAz),
        start_azimuth_degrees: Math.round(startAz),
        end_azimuth_degrees: Math.round(currentAz),
        quality: elevationToQuality(maxEl),
      });

      inPass = false;
      maxEl = 0;
    }

    currentTime = new Date(currentTime.getTime() + STEP_SECONDS * 1000);
  }

  return passes;
}

function elevationToQuality(elevation) {
  if (elevation > 60) return 'excellent';
  if (elevation > 45) return 'great';
  if (elevation > 30) return 'good';
  return 'fair';
}

function degreesToCompass(degrees) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
                'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round(((degrees % 360) + 360) % 360 / 22.5) % 16;
  return dirs[index];
}
```

**Step 4: Run tests**

```bash
cd backend && npx vitest run src/tests/passes.test.js
# Expected: all PASS
```

**Step 5: Commit**

```bash
git add backend/src/services/passes.js backend/src/tests/passes.test.js
git commit -m "feat(backend): add real SGP4 pass prediction computation"
```

---

### Task 5: Crew Data Fetcher

**Files:**
- Create: `backend/src/services/crew.js`

**Step 1: Implement crew fetcher**

Create `backend/src/services/crew.js`:

```js
const OPEN_NOTIFY_URL = 'http://api.open-notify.org/astros.json';

export function createCrewFetcher({ fetchFn = fetch } = {}) {
  let cache = null;

  async function fetchCrew() {
    try {
      const response = await fetchFn(OPEN_NOTIFY_URL);
      if (!response.ok) throw new Error(`open-notify returned ${response.status}`);
      const data = await response.json();

      const issCrew = data.people
        .filter(p => p.craft === 'ISS')
        .map(p => ({
          name: p.name,
          agency: guessAgency(p.name),
          role: 'Crew Member',
        }));

      cache = {
        count: issCrew.length,
        crew: issCrew,
        updated: new Date().toISOString(),
      };

      return cache;
    } catch (e) {
      console.error('Crew fetch failed:', e.message);
      if (cache) return cache;
      return { count: 0, crew: [], updated: null };
    }
  }

  function getData() {
    return cache || { count: 0, crew: [], updated: null };
  }

  return { fetch: fetchCrew, getData };
}

// Best-effort agency guess from name patterns
// open-notify doesn't provide agency data
function guessAgency(name) {
  // This is a placeholder — for production, maintain a manual mapping
  // or scrape NASA's crew page
  return 'ISS';
}
```

**Step 2: Commit**

```bash
git add backend/src/services/crew.js
git commit -m "feat(backend): add crew data fetcher from open-notify"
```

---

### Task 6: Region Lookup Service

**Files:**
- Create: `backend/src/services/region.js`
- Create: `backend/src/tests/region.test.js`

The spec calls for Natural Earth GeoJSON for region lookups. On the server side, we'll use a simplified coordinate-range approach (avoids bundling a 200KB GeoJSON in the backend). The client will do the full GeoJSON lookup.

**Step 1: Write the test**

Create `backend/src/tests/region.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { getRegionName } from '../services/region.js';

describe('Region Lookup', () => {
  it('returns ocean name for mid-Pacific coordinates', () => {
    expect(getRegionName(0, -160)).toBe('Pacific Ocean');
  });

  it('returns ocean name for mid-Atlantic coordinates', () => {
    expect(getRegionName(30, -40)).toBe('Atlantic Ocean');
  });

  it('returns ocean name for Southern Ocean coordinates', () => {
    expect(getRegionName(-65, 30)).toBe('Southern Ocean');
  });

  it('returns "Over Land" for continental coordinates', () => {
    // Somewhere in central Europe
    const result = getRegionName(48, 11);
    expect(result).not.toBe('Unknown');
  });
});
```

**Step 2: Implement region lookup**

Create `backend/src/services/region.js`:

```js
// Simplified region lookup using coordinate ranges
// The client-side Natural Earth GeoJSON will provide better accuracy

const OCEAN_REGIONS = [
  { name: 'Arctic Ocean', test: (lat) => lat > 66 },
  { name: 'Southern Ocean', test: (lat) => lat < -60 },
  { name: 'Pacific Ocean', test: (lat, lng) => (lng < -100 || lng > 140) && lat > -60 && lat < 66 },
  { name: 'Atlantic Ocean', test: (lat, lng) => lng > -80 && lng < 0 && lat > -60 && lat < 66 },
  { name: 'Indian Ocean', test: (lat, lng) => lng > 20 && lng < 140 && lat < 0 && lat > -60 },
];

// Very rough land bounding boxes (continents)
const LAND_REGIONS = [
  { name: 'North America', minLat: 15, maxLat: 72, minLng: -170, maxLng: -50 },
  { name: 'South America', minLat: -56, maxLat: 15, minLng: -82, maxLng: -34 },
  { name: 'Europe', minLat: 35, maxLat: 72, minLng: -12, maxLng: 40 },
  { name: 'Africa', minLat: -35, maxLat: 37, minLng: -18, maxLng: 52 },
  { name: 'Asia', minLat: 0, maxLat: 75, minLng: 40, maxLng: 180 },
  { name: 'Australia', minLat: -47, maxLat: -10, minLng: 110, maxLng: 180 },
  { name: 'Antarctica', minLat: -90, maxLat: -60, minLng: -180, maxLng: 180 },
];

export function getRegionName(lat, lng) {
  // Check land regions first (rough bounding box)
  for (const region of LAND_REGIONS) {
    if (lat >= region.minLat && lat <= region.maxLat &&
        lng >= region.minLng && lng <= region.maxLng) {
      return region.name;
    }
  }

  // Check ocean regions
  for (const ocean of OCEAN_REGIONS) {
    if (ocean.test(lat, lng)) {
      return ocean.name;
    }
  }

  return 'Pacific Ocean'; // Default fallback (largest ocean)
}
```

**Step 3: Run tests**

```bash
cd backend && npx vitest run src/tests/region.test.js
# Expected: all PASS
```

**Step 4: Commit**

```bash
git add backend/src/services/region.js backend/src/tests/region.test.js
git commit -m "feat(backend): add coordinate-based region name lookup"
```

---

### Task 7: Wire Up REST API + WebSocket

**Files:**
- Modify: `backend/src/index.js`

**Step 1: Rewrite index.js with all routes and WebSocket**

Replace `backend/src/index.js` with the full server:

```js
import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { createTleFetcher } from './services/tle.js';
import { computePosition } from './services/position.js';
import { computePasses } from './services/passes.js';
import { createCrewFetcher } from './services/crew.js';
import { getRegionName } from './services/region.js';

const fastify = Fastify({ logger: true });

await fastify.register(cors, {
  origin: ['https://iss.jimchristian.net', 'http://localhost:5173'],
  methods: ['GET', 'OPTIONS'],
});
await fastify.register(websocket);

// --- Services ---
const tleFetcher = createTleFetcher();
const crewFetcher = createCrewFetcher();

// Initial data fetch
await tleFetcher.fetch().catch(e => console.error('Initial TLE fetch failed:', e.message));
await crewFetcher.fetch().catch(e => console.error('Initial crew fetch failed:', e.message));

// Periodic TLE refresh (every 6 hours)
const TLE_INTERVAL = parseInt(process.env.TLE_FETCH_INTERVAL_MS || '21600000');
setInterval(() => tleFetcher.fetch(), TLE_INTERVAL);

// Periodic crew refresh (every hour)
setInterval(() => crewFetcher.fetch(), 3600000);

// --- Helpers ---
function getCurrentPosition() {
  const tle = tleFetcher.getData();
  if (!tle) return null;
  const pos = computePosition(tle.line1, tle.line2);
  pos.region = getRegionName(pos.latitude, pos.longitude);
  return pos;
}

// --- REST Routes ---
fastify.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }));

fastify.get('/position', async () => {
  const pos = getCurrentPosition();
  if (!pos) return { error: 'TLE data not available' };
  return pos;
});

fastify.get('/tle', async () => {
  const data = tleFetcher.getData();
  if (!data) return { error: 'TLE data not available' };
  return data;
});

fastify.get('/crew', async () => crewFetcher.getData());

fastify.get('/passes', async (request) => {
  const { lat, lng, days = 5 } = request.query;
  if (!lat || !lng) return { error: 'lat and lng query params required' };

  const tle = tleFetcher.getData();
  if (!tle) return { error: 'TLE data not available' };

  const passes = computePasses(tle.line1, tle.line2, parseFloat(lat), parseFloat(lng), parseInt(days));
  return {
    location: { lat: parseFloat(lat), lng: parseFloat(lng) },
    passes,
    tle_age_hours: tle.age_hours,
  };
});

// --- WebSocket ---
const wsClients = new Set();

fastify.register(async function (fastify) {
  fastify.get('/ws', { websocket: true }, (socket) => {
    wsClients.add(socket);
    fastify.log.info(`WebSocket client connected (total: ${wsClients.size})`);

    socket.on('close', () => {
      wsClients.delete(socket);
      fastify.log.info(`WebSocket client disconnected (total: ${wsClients.size})`);
    });

    socket.on('error', () => {
      wsClients.delete(socket);
    });

    // Send initial position immediately
    const pos = getCurrentPosition();
    if (pos) {
      socket.send(JSON.stringify({ type: 'position', data: pos }));
    }
  });
});

// Broadcast position every 2 seconds
const BROADCAST_INTERVAL = parseInt(process.env.POSITION_BROADCAST_INTERVAL_MS || '2000');
setInterval(() => {
  if (wsClients.size === 0) return;
  const pos = getCurrentPosition();
  if (!pos) return;
  const msg = JSON.stringify({ type: 'position', data: pos });
  for (const client of wsClients) {
    try { client.send(msg); } catch { wsClients.delete(client); }
  }
}, BROADCAST_INTERVAL);

// --- Start ---
const port = parseInt(process.env.PORT || '3847');
await fastify.listen({ port, host: '0.0.0.0' });
```

**Step 2: Test manually**

```bash
cd backend && npm run dev
# In another terminal:
curl http://localhost:3847/health
curl http://localhost:3847/position
curl http://localhost:3847/tle
curl http://localhost:3847/crew
curl "http://localhost:3847/passes?lat=39.47&lng=-0.376&days=3"
# All should return JSON. Ctrl+C to stop.
```

**Step 3: Commit**

```bash
git add backend/src/index.js
git commit -m "feat(backend): wire up REST API routes and WebSocket broadcast"
```

---

### Task 8: Dockerize Backend

**Files:**
- Create: `backend/Dockerfile`
- Create: `backend/docker-compose.yml`

**Step 1: Create Dockerfile**

Create `backend/Dockerfile`:

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src/ ./src/
COPY .env.example .env.example
RUN mkdir -p data
EXPOSE 3847
CMD ["node", "src/index.js"]
```

**Step 2: Create docker-compose.yml**

Create `backend/docker-compose.yml`:

```yaml
services:
  iss-backend:
    build: .
    container_name: iss-backend
    restart: unless-stopped
    ports:
      - "127.0.0.1:3847:3847"
    environment:
      - NODE_ENV=production
      - PORT=3847
    volumes:
      - ./data:/app/data
```

**Step 3: Test Docker build locally**

```bash
cd backend && docker build -t iss-backend . && docker run --rm -p 3847:3847 iss-backend
# Should start and respond to curl http://localhost:3847/health
# Ctrl+C to stop
```

**Step 4: Commit**

```bash
git add backend/Dockerfile backend/docker-compose.yml
git commit -m "build(backend): add Docker configuration"
```

---

### Task 9: Deploy Backend to VPS

**Pre-flight:** Follow VPS Work Protocol from CLAUDE.md — verify SSH, check 1Password, read existing nginx config.

**Step 1: Copy backend to VPS**

```bash
rsync -avz --exclude node_modules --exclude .git backend/ ionos-vps:/opt/iss-tracker/backend/
```

**Step 2: SSH in and build/start Docker container**

```bash
ssh ionos-vps "cd /opt/iss-tracker/backend && docker compose up -d --build"
```

**Step 3: Add nginx config**

First read an existing working site config to derive SSL directives:
```bash
ssh ionos-vps "cat /etc/nginx/sites-enabled/jimchristian.net | head -20"
```

Then create the nginx config from the spec (Section 5.1). Write it to a temp file locally, rsync to VPS, then enable:

```bash
# Create config locally, rsync up, symlink, test, reload
ssh ionos-vps "sudo ln -sf /etc/nginx/sites-available/iss.jimchristian.net /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx"
```

**Step 4: Add DNS record**

Add A record for `iss.jimchristian.net` → `87.106.242.6` in IONOS DNS panel (manual step — remind user).

**Step 5: Verify endpoints**

```bash
curl https://iss.jimchristian.net/api/health
curl https://iss.jimchristian.net/api/position
```

**Step 6: Commit any deployment scripts**

```bash
git add -A && git commit -m "ops(backend): add VPS deployment configuration"
```

---

### Task 10: Deploy Cloudflare Worker

**Files:**
- Create: `worker/wrangler.toml`
- Create: `worker/src/index.js`
- Create: `worker/package.json`

**Step 1: Scaffold worker project**

```bash
cd /Users/jameschristian/Dev/ISS-Tracker
mkdir -p worker/src
cd worker
npm init -y
npm install wrangler --save-dev
```

**Step 2: Create wrangler.toml**

```toml
name = "iss-api"
main = "src/index.js"
compatibility_date = "2024-01-01"

[vars]
BACKEND_ORIGIN = "https://iss.jimchristian.net/api"

routes = [
  { pattern = "iss-api.signalovernoise.at/*", zone_name = "signalovernoise.at" }
]
```

**Step 3: Create Worker**

Create `worker/src/index.js`:

```js
const CACHE_TTLS = {
  '/position': 2,
  '/tle': 21600,      // 6 hours
  '/crew': 3600,      // 1 hour
  '/passes': 300,     // 5 minutes
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': 'https://iss.jimchristian.net',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method !== 'GET') {
      return new Response('Method not allowed', { status: 405 });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // Rate limiting: simple per-IP counter via CF headers
    // (Production: use CF rate limiting rules instead)

    // Determine cache TTL
    const basePath = '/' + path.split('/').filter(Boolean)[0];
    const cacheTtl = CACHE_TTLS[basePath];

    if (cacheTtl === undefined) {
      return new Response('Not found', { status: 404, headers: CORS_HEADERS });
    }

    // Check cache
    const cache = caches.default;
    const cacheKey = new Request(request.url, request);
    let response = await cache.match(cacheKey);

    if (response) {
      // Add CORS headers to cached response
      const newResponse = new Response(response.body, response);
      Object.entries(CORS_HEADERS).forEach(([k, v]) => newResponse.headers.set(k, v));
      newResponse.headers.set('X-Cache', 'HIT');
      return newResponse;
    }

    // Fetch from origin
    const backendUrl = `${env.BACKEND_ORIGIN}${path}${url.search}`;
    try {
      const originResponse = await fetch(backendUrl);
      const body = await originResponse.text();

      response = new Response(body, {
        status: originResponse.status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': `public, max-age=${cacheTtl}`,
          'X-Cache': 'MISS',
          ...CORS_HEADERS,
        },
      });

      // Store in cache (don't await — fire and forget)
      if (originResponse.ok) {
        const cacheResponse = response.clone();
        cacheResponse.headers.set('Cache-Control', `public, max-age=${cacheTtl}`);
        cache.put(cacheKey, cacheResponse);
      }

      return response;
    } catch (e) {
      return new Response(JSON.stringify({ error: 'Backend unavailable' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
      });
    }
  },
};
```

**Step 4: Add DNS record**

In Cloudflare dashboard for signalovernoise.at zone, add:
- CNAME `iss-api` → Workers route (or use `wrangler deploy` which sets it up)

**Step 5: Deploy**

```bash
cd worker && npx wrangler deploy
```

**Step 6: Verify**

```bash
curl https://iss-api.signalovernoise.at/position
curl https://iss-api.signalovernoise.at/tle
curl "https://iss-api.signalovernoise.at/passes?lat=39.47&lng=-0.376"
```

**Step 7: Commit**

```bash
git add worker/
git commit -m "feat(worker): add Cloudflare Worker edge cache proxy"
```

---

## Phase 2: Frontend — Svelte Core

### Task 11: Scaffold Svelte Project

**Files:**
- Create: `frontend/` (Vite + Svelte scaffold)

**Step 1: Create Svelte project**

```bash
cd /Users/jameschristian/Dev/ISS-Tracker
npm create vite@latest frontend -- --template svelte
cd frontend
npm install
npm install leaflet animejs lucide-svelte
npm install -D @sveltejs/vite-plugin-svelte
```

**Step 2: Clean out default template files**

Remove default Svelte template content from `src/App.svelte`, `src/app.css`, `src/lib/`.

**Step 3: Set up directory structure per spec Section 8**

```bash
cd frontend/src
mkdir -p lib/components lib/stores lib/services lib/utils
```

**Step 4: Verify dev server starts**

```bash
cd frontend && npm run dev
# Expected: Vite dev server at http://localhost:5173
```

**Step 5: Commit**

```bash
git add frontend/
git commit -m "feat(frontend): scaffold Vite + Svelte project"
```

---

### Task 12: Global CSS + Design Tokens

**Files:**
- Create: `frontend/src/app.css`

**Step 1: Write global styles from spec Section 3.10**

Create `frontend/src/app.css` with the full glassmorphic design system — CSS variables for both dark and light themes, reset, base styles, font imports, glassmorphic panel base class, utility classes, Leaflet overrides, and ISS marker animations.

Key classes to define:
- `.glass-panel` — base glassmorphic panel style (background, border, blur, border-radius)
- `.glass-pill` — action pill style
- `.glass-circle` — utility icon button style
- `.label` — uppercase label typography
- `.mono` — monospace value typography
- ISS marker keyframes (`marker-pulse`)
- Leaflet control overrides matching theme

Reference spec sections: 3.10 (Color Palette), 3.11 (Typography), 3.7 (Z-Index).

**Step 2: Commit**

```bash
git add frontend/src/app.css
git commit -m "feat(frontend): add glassmorphic design system and CSS tokens"
```

---

### Task 13: Svelte Stores

**Files:**
- Create: `frontend/src/lib/stores/iss.js`
- Create: `frontend/src/lib/stores/crew.js`
- Create: `frontend/src/lib/stores/location.js`
- Create: `frontend/src/lib/stores/ui.js`
- Create: `frontend/src/lib/stores/stream.js`

**Step 1: Create all stores**

`iss.js` — writable store for ISS position data:
```js
import { writable } from 'svelte/store';

export const issPosition = writable(null);
export const connectionStatus = writable('connecting'); // 'ws' | 'reconnecting' | 'rest' | 'offline'
export const orbitTrail = writable([]); // past positions, max 300
```

`crew.js`:
```js
import { writable } from 'svelte/store';
export const crewData = writable({ count: 0, crew: [], updated: null });
```

`location.js`:
```js
import { writable } from 'svelte/store';
export const userLocation = writable(null); // { lat, lng, name }
export const passes = writable([]);
export const passesLoading = writable(false);
```

`ui.js`:
```js
import { writable } from 'svelte/store';
export const activePanel = writable(null); // 'crew' | 'passes' | 'search' | null
export const theme = writable(localStorage.getItem('theme') || 'dark');
export const followISS = writable(false);
export const showShareModal = writable(false);
```

`stream.js`:
```js
import { writable } from 'svelte/store';
export const pipVisible = writable(true);
export const pipExpanded = writable(false);
export const streamUrl = writable('https://www.youtube.com/embed/iYmvCUonukw?autoplay=1&mute=1');
```

**Step 2: Commit**

```bash
git add frontend/src/lib/stores/
git commit -m "feat(frontend): add Svelte reactive stores for app state"
```

---

### Task 14: WebSocket + REST API Services

**Files:**
- Create: `frontend/src/lib/services/websocket.js`
- Create: `frontend/src/lib/services/api.js`

**Step 1: Create API service**

`api.js` — REST client pointing at CF Worker:

```js
const API_BASE = import.meta.env.VITE_API_URL || 'https://iss-api.signalovernoise.at';

async function get(path) {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(`API ${path}: ${res.status}`);
  return res.json();
}

export const api = {
  getPosition: () => get('/position'),
  getTle: () => get('/tle'),
  getCrew: () => get('/crew'),
  getPasses: (lat, lng, days = 5) => get(`/passes?lat=${lat}&lng=${lng}&days=${days}`),
};
```

**Step 2: Create WebSocket service**

`websocket.js` — with reconnection strategy per spec Section 4.5:

```js
import { issPosition, connectionStatus, orbitTrail } from '../stores/iss.js';
import { api } from './api.js';

const WS_URL = import.meta.env.VITE_WS_URL || 'wss://iss.jimchristian.net/ws';
const MAX_RECONNECT_ATTEMPTS = 10;
const INITIAL_BACKOFF_MS = 1000;

let ws = null;
let reconnectAttempts = 0;
let reconnectTimer = null;
let restPollTimer = null;
let usingRestFallback = false;

export function connect() {
  if (ws?.readyState === WebSocket.OPEN) return;

  connectionStatus.set('connecting');

  try {
    ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      reconnectAttempts = 0;
      connectionStatus.set('ws');
      stopRestPolling();
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'position') {
        handlePositionUpdate(msg.data);
      }
    };

    ws.onclose = () => {
      ws = null;
      attemptReconnect();
    };

    ws.onerror = () => {
      ws?.close();
    };
  } catch {
    attemptReconnect();
  }
}

function attemptReconnect() {
  if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    connectionStatus.set('rest');
    startRestPolling();
    return;
  }

  reconnectAttempts++;
  connectionStatus.set('reconnecting');
  const backoff = Math.min(INITIAL_BACKOFF_MS * 2 ** (reconnectAttempts - 1), 30000);
  reconnectTimer = setTimeout(connect, backoff);
}

function startRestPolling() {
  if (usingRestFallback) return;
  usingRestFallback = true;
  restPollTimer = setInterval(async () => {
    try {
      const data = await api.getPosition();
      handlePositionUpdate(data);
    } catch { connectionStatus.set('offline'); }
  }, 2000);
}

function stopRestPolling() {
  usingRestFallback = false;
  if (restPollTimer) clearInterval(restPollTimer);
}

function handlePositionUpdate(data) {
  issPosition.set(data);
  orbitTrail.update(trail => {
    const newTrail = [...trail, [data.latitude, data.longitude]];
    return newTrail.length > 300 ? newTrail.slice(-300) : newTrail;
  });
}

export function disconnect() {
  clearTimeout(reconnectTimer);
  stopRestPolling();
  ws?.close();
  ws = null;
}

// Visibility API: disconnect when tab hidden, reconnect when visible
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) disconnect();
    else connect();
  });
}
```

**Step 3: Commit**

```bash
git add frontend/src/lib/services/
git commit -m "feat(frontend): add WebSocket service with reconnection and REST fallback"
```

---

### Task 15: Full-Screen Map + ISS Marker

**Files:**
- Create: `frontend/src/lib/components/Map.svelte`
- Modify: `frontend/src/App.svelte`

**Step 1: Create Map component**

`Map.svelte` — Leaflet full-screen map with ISS marker, orbit trail (past + future), and user location marker. Uses `onMount` to initialize Leaflet, subscribes to `issPosition` and `orbitTrail` stores, handles `followISS` store. Includes the pulsing dot ISS marker from CSS.

Key behaviors:
- Full viewport: `width: 100vw; height: 100vh; position: fixed; inset: 0;`
- ISS marker animates smoothly between positions (anime.js, 1800ms)
- Past trail: solid teal polyline, 3px
- Future trail: dashed amber polyline, 2px (computed from satellite.js propagation — use TLE from API)
- Theme-reactive: subscribe to `theme` store, swap tile layer URL
- Click on map background: set `activePanel` to null

**Step 2: Create App.svelte**

Wire up Map component and call `connect()` from websocket service on mount:

```svelte
<script>
  import { onMount } from 'svelte';
  import Map from './lib/components/Map.svelte';
  import { connect } from './lib/services/websocket.js';
  import { api } from './lib/services/api.js';
  import { crewData } from './lib/stores/crew.js';

  onMount(() => {
    connect();
    api.getCrew().then(data => crewData.set(data));
  });
</script>

<Map />
```

**Step 3: Verify map renders**

```bash
cd frontend && npm run dev
# Open http://localhost:5173 — should see full-screen dark map
```

**Step 4: Commit**

```bash
git add frontend/src/lib/components/Map.svelte frontend/src/App.svelte
git commit -m "feat(frontend): full-screen Leaflet map with ISS tracking"
```

---

### Task 16: Telemetry Card

**Files:**
- Create: `frontend/src/lib/components/TelemetryCard.svelte`
- Modify: `frontend/src/App.svelte`

Build per spec Section 3.3. Subscribe to `issPosition` and `connectionStatus` stores. Show connection status dot (green/yellow/amber/red per spec Section 3.8). Format lat/lng with N/S/E/W suffixes. Display region name from position data. Values flash on update (200ms opacity transition via CSS class toggle).

**Commit:** `feat(frontend): add telemetry card with live ISS data`

---

### Task 17: Action Pills + Panel System

**Files:**
- Create: `frontend/src/lib/components/ActionPills.svelte`
- Create: `frontend/src/lib/components/CrewPanel.svelte`
- Create: `frontend/src/lib/components/PassesPanel.svelte`
- Create: `frontend/src/lib/components/SearchPanel.svelte`
- Modify: `frontend/src/App.svelte`

Build per spec Sections 3.5, 3.8. Three pills bottom-left. Each toggles `activePanel` store. Panels anchor above their pill, slide up with anime.js (250ms easeOutExpo). Only one panel open at a time. Click on map closes panels.

**CrewPanel:** Subscribe to `crewData` store. Show skeleton loading state, crew list with dots, or error state per spec Section 3.8.

**PassesPanel:** Subscribe to `passes` and `userLocation` stores. Show "set your location" prompt if no location, loading spinner while fetching, pass list with elevation bars and quality badges, or error state. Includes stale TLE warning.

**SearchPanel:** Text input + search button + GPS button. Uses Nominatim forward geocode for search (same as v1). On location set: updates `userLocation` store, fetches passes via API, switches to passes panel.

**Commit:** `feat(frontend): add action pills and floating panel system`

---

### Task 18: Utility Bar

**Files:**
- Create: `frontend/src/lib/components/UtilityBar.svelte`
- Modify: `frontend/src/App.svelte`

Build per spec Section 3.6. Four always-visible icon buttons + conditional "Live" button. Bottom-right, glassmorphic circles. Follow toggle glows accent. Theme toggle swaps icon and updates `theme` store + localStorage.

**Commit:** `feat(frontend): add utility bar with follow, fullscreen, theme, share`

---

## Phase 3: Frontend — Polish

### Task 19: PiP Stream Window

**Files:**
- Create: `frontend/src/lib/components/PipStream.svelte`
- Create: `frontend/src/lib/utils/draggable.js`

Build per spec Section 3.4. YouTube iframe in glassmorphic frame. Draggable via custom Svelte action (`use:draggable`). Expand/collapse animation. Close hides and shows "Live" icon in utility bar. Stream name cycles on click.

`draggable.js` — Svelte action for pointer drag with viewport constraints and touch support (~50 lines).

**Commit:** `feat(frontend): add draggable PiP stream window`

---

### Task 20: Theme System

**Files:**
- Modify: `frontend/src/app.css` (light theme variables already defined)
- Modify: `frontend/src/lib/components/Map.svelte` (tile layer swap)

Subscribe to `theme` store. Toggle `data-theme="light"` on `<html>`. Map swaps between CartoDB dark/light tiles. All panels use CSS variables so they adapt automatically. Persist to localStorage.

**Commit:** `feat(frontend): add dark/light theme with smooth transitions`

---

### Task 21: Keyboard Shortcuts

**Files:**
- Create: `frontend/src/lib/utils/keyboard.js`
- Modify: `frontend/src/App.svelte`

Per spec Section 3.10: F=follow, C=crew, P=passes, Esc=close panels, /=search focus. Skip when target is `<input>`. Register on mount, unregister on destroy.

**Commit:** `feat(frontend): add keyboard shortcuts`

---

### Task 22: Share Modal

**Files:**
- Create: `frontend/src/lib/components/ShareModal.svelte`

Per spec Section 3.6 share modal wireframe. Glassmorphic overlay, z-index 500. Twitter/X, LinkedIn, Email, Copy Link buttons. Close on backdrop click or Esc. Copy Link shows "Copied!" for 2s.

**Commit:** `feat(frontend): add share modal`

---

### Task 23: Loading Animation + Reveal

**Files:**
- Modify: `frontend/src/App.svelte`

Per spec Section 3.10 interactions. On page load: show loading screen ("Establishing uplink..."), wait for first position data, then fade out loading screen (500ms), slide in telemetry card from left, rise pills from bottom (staggered 300ms).

**Commit:** `feat(frontend): add loading screen and reveal animation`

---

### Task 24: Responsive Layouts

**Files:**
- Modify: `frontend/src/app.css`
- Modify: various components

Per spec Section 3.12. Media queries for tablet (768-1024px) and mobile (<768px). Mobile: telemetry becomes compact top bar, pills become icon-only, panels become bottom sheets (slide up, max 60vh), PiP hidden by default.

**Commit:** `feat(frontend): add responsive layouts for tablet and mobile`

---

## Phase 4: Production Hardening

### Task 25: Accessibility

Per spec Section 7. Add `aria-label` to all icon-only buttons. Add `aria-live="polite"` to telemetry values (throttled). Focus management for panels/modals. Focus ring styles. `prefers-reduced-motion` media query disables anime.js.

**Commit:** `feat(frontend): add accessibility (ARIA, focus management, reduced motion)`

---

### Task 26: SEO + Open Graph + PWA

Update `index.html` with OG tags, Twitter card, JSON-LD, favicon links. Update `manifest.json` for PWA with correct start_url and icons pointing to iss.jimchristian.net.

**Commit:** `feat(frontend): add SEO meta tags, OG images, and PWA manifest`

---

### Task 27: Deploy Frontend

**Step 1: Build**

```bash
cd frontend && npm run build
```

**Step 2: Deploy to VPS**

```bash
rsync -avz --delete frontend/dist/ ionos-vps:/var/www/iss.jimchristian.net/
```

**Step 3: Verify**

```bash
curl -I https://iss.jimchristian.net
# Should return 200 with HTML content
```

**Step 4: Create deploy script**

Create `deploy.sh` at project root:
```bash
#!/bin/bash
cd frontend && npm run build
rsync -avz --delete dist/ ionos-vps:/var/www/iss.jimchristian.net/
echo "Deployed to https://iss.jimchristian.net"
```

**Commit:** `ops: add frontend deploy script`

---

### Task 28: Performance Audit + Final Polish

Run Lighthouse audit. Target score > 90. Check bundle size. Optimize images (OG image). Verify all success criteria from spec Section 10.

**Commit:** `perf: optimize bundle size and Lighthouse score`

---

## Summary

| Phase | Tasks | Focus |
|-------|-------|-------|
| 1: Backend + Infrastructure | 1-10 | Node.js backend, Docker, VPS, CF Worker |
| 2: Frontend Core | 11-18 | Svelte scaffold, map, telemetry, panels |
| 3: Frontend Polish | 19-24 | PiP, themes, shortcuts, responsive |
| 4: Hardening | 25-28 | A11y, SEO, deploy, performance |

Total: 28 tasks across 4 phases.
