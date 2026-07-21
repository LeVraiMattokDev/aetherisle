import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import { env, isDev } from './env.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { battleRoutes } from './modules/battle/battle.routes.js';
import { buildingRoutes } from './modules/building/building.routes.js';
import { isleRoutes } from './modules/isle/isle.routes.js';
import { authPlugin } from './plugins/auth.plugin.js';
import { registerErrorHandler } from './plugins/errorHandler.js';
import { registerWebSocketGateway } from './ws/gateway.js';

/**
 * Build and fully wire the Fastify application. Kept separate from booting so
 * it can be constructed in tests without binding a port.
 */
export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: isDev ? 'debug' : 'info' },
    trustProxy: true,
    // Reject bodies larger than 256 KB — attack plans are the biggest payload.
    bodyLimit: 256 * 1024,
  });

  // Tolerate empty JSON bodies. Several endpoints are POSTs with no payload
  // (matchmaking, upgrades); Fastify's default parser rejects an empty
  // application/json body, so we treat blank bodies as `{}`.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = (body as string).trim();
    if (text.length === 0) {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(text));
    } catch {
      const err = new Error('Invalid JSON in request body') as Error & { statusCode?: number };
      err.statusCode = 400;
      done(err, undefined);
    }
  });

  // Cross-cutting plugins (order matters: auth + error handling before routes).
  await app.register(cors, { origin: env.CLIENT_ORIGIN, credentials: true });
  await app.register(websocket);
  await app.register(authPlugin);
  registerErrorHandler(app);

  // Liveness probe.
  app.get('/health', async () => ({ status: 'ok', ts: new Date().toISOString() }));

  // Feature modules, each namespaced under a prefix.
  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(isleRoutes, { prefix: '/isle' });
  await app.register(buildingRoutes, { prefix: '/buildings' });
  await app.register(battleRoutes, { prefix: '/battle' });

  // Realtime channel.
  registerWebSocketGateway(app);

  return app;
}
