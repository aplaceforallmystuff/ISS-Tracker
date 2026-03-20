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
