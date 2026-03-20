import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';

import { createTleFetcher } from './services/tle.js';
import { computePosition } from './services/position.js';
import { computePasses } from './services/passes.js';
import { createCrewFetcher } from './services/crew.js';
import { getRegionName } from './services/region.js';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const PORT = parseInt(process.env.PORT || '3847', 10);
const TLE_FETCH_INTERVAL_MS = parseInt(process.env.TLE_FETCH_INTERVAL_MS || String(6 * 60 * 60 * 1000), 10);
const CREW_FETCH_INTERVAL_MS = parseInt(process.env.CREW_FETCH_INTERVAL_MS || String(60 * 60 * 1000), 10);
const POSITION_BROADCAST_INTERVAL_MS = parseInt(process.env.POSITION_BROADCAST_INTERVAL_MS || '2000', 10);
const DATA_DIR = process.env.DATA_DIR || './data';

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

const tleFetcher = createTleFetcher({ fetchFn: fetch, dataDir: DATA_DIR });
const crewFetcher = createCrewFetcher({ fetchFn: fetch });

// ---------------------------------------------------------------------------
// Fastify setup
// ---------------------------------------------------------------------------

const fastify = Fastify({ logger: true });

await fastify.register(cors, {
  origin: ['https://iss.jimchristian.net', 'http://localhost:5173'],
  methods: ['GET', 'OPTIONS'],
});

await fastify.register(websocket);

// ---------------------------------------------------------------------------
// REST routes
// ---------------------------------------------------------------------------

fastify.get('/health', async () => ({
  status: 'ok',
  timestamp: Date.now(),
}));

fastify.get('/position', async (_request, reply) => {
  const tle = tleFetcher.getData();
  if (!tle) {
    return reply.code(503).send({ error: 'TLE data not available' });
  }

  try {
    const position = computePosition(tle.line1, tle.line2);
    position.region = getRegionName(position.latitude, position.longitude);
    return position;
  } catch (err) {
    fastify.log.error(err, 'Position computation failed');
    return reply.code(500).send({ error: 'Position computation failed' });
  }
});

fastify.get('/tle', async (_request, reply) => {
  const tle = tleFetcher.getData();
  if (!tle) {
    return reply.code(503).send({ error: 'TLE data not available' });
  }
  return tle;
});

fastify.get('/crew', async () => {
  return crewFetcher.getData();
});

fastify.get('/passes', async (request, reply) => {
  const { lat, lng, days } = request.query;

  if (lat == null || lng == null) {
    return reply.code(400).send({ error: 'Missing required query parameters: lat, lng' });
  }

  const latNum = parseFloat(lat);
  const lngNum = parseFloat(lng);

  if (Number.isNaN(latNum) || Number.isNaN(lngNum)) {
    return reply.code(400).send({ error: 'lat and lng must be valid numbers' });
  }

  if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
    return reply.code(400).send({ error: 'lat must be -90..90, lng must be -180..180' });
  }

  const tle = tleFetcher.getData();
  if (!tle) {
    return reply.code(503).send({ error: 'TLE data not available' });
  }

  try {
    const daysNum = days ? parseInt(days, 10) : 5;
    const passes = computePasses(tle.line1, tle.line2, latNum, lngNum, daysNum);

    return {
      location: { lat: latNum, lng: lngNum },
      passes,
      tle_age_hours: tle.age_hours,
    };
  } catch (err) {
    fastify.log.error(err, 'Pass computation failed');
    return reply.code(500).send({ error: 'Pass computation failed' });
  }
});

// ---------------------------------------------------------------------------
// WebSocket
// ---------------------------------------------------------------------------

const wsClients = new Set();

fastify.get('/ws', { websocket: true }, (socket, _request) => {
  wsClients.add(socket);
  fastify.log.info(`WebSocket client connected (total: ${wsClients.size})`);

  // Send initial position immediately
  const tle = tleFetcher.getData();
  if (tle) {
    try {
      const position = computePosition(tle.line1, tle.line2);
      position.region = getRegionName(position.latitude, position.longitude);
      socket.send(JSON.stringify({ type: 'position', data: position }));
    } catch (err) {
      fastify.log.error(err, 'Failed to send initial position to WebSocket client');
    }
  }

  socket.on('close', () => {
    wsClients.delete(socket);
    fastify.log.info(`WebSocket client disconnected (total: ${wsClients.size})`);
  });

  socket.on('error', (err) => {
    fastify.log.error(err, 'WebSocket client error');
    wsClients.delete(socket);
  });
});

function broadcastPosition() {
  if (wsClients.size === 0) return;

  const tle = tleFetcher.getData();
  if (!tle) return;

  try {
    const position = computePosition(tle.line1, tle.line2);
    position.region = getRegionName(position.latitude, position.longitude);
    const message = JSON.stringify({ type: 'position', data: position });

    for (const client of wsClients) {
      try {
        client.send(message);
      } catch {
        wsClients.delete(client);
      }
    }
  } catch (err) {
    fastify.log.error(err, 'Broadcast position computation failed');
  }
}

// ---------------------------------------------------------------------------
// Periodic tasks
// ---------------------------------------------------------------------------

async function fetchTleSafe() {
  try {
    await tleFetcher.fetch();
    fastify.log.info('TLE data fetched successfully');
  } catch (err) {
    fastify.log.error(err, 'TLE fetch failed');
  }
}

async function fetchCrewSafe() {
  try {
    await crewFetcher.fetch();
    fastify.log.info('Crew data fetched successfully');
  } catch (err) {
    fastify.log.error(err, 'Crew fetch failed');
  }
}

// Initial fetches
await fetchTleSafe();
await fetchCrewSafe();

// Recurring intervals
const tleInterval = setInterval(fetchTleSafe, TLE_FETCH_INTERVAL_MS);
const crewInterval = setInterval(fetchCrewSafe, CREW_FETCH_INTERVAL_MS);
const broadcastInterval = setInterval(broadcastPosition, POSITION_BROADCAST_INTERVAL_MS);

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

function shutdown() {
  clearInterval(tleInterval);
  clearInterval(crewInterval);
  clearInterval(broadcastInterval);
  for (const client of wsClients) {
    try { client.close(); } catch { /* ignore */ }
  }
  wsClients.clear();
}

process.on('SIGINT', () => { shutdown(); process.exit(0); });
process.on('SIGTERM', () => { shutdown(); process.exit(0); });

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

await fastify.listen({ port: PORT, host: '0.0.0.0' });
