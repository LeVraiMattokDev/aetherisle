import type { FastifyInstance } from 'fastify';
import { attackHandler, battleLogsHandler, findOpponentHandler } from './battle.controller.js';

/** `/battle/*` — asynchronous PvP. All require authentication. */
export async function battleRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('preHandler', fastify.authenticate);

  fastify.post('/find', findOpponentHandler);
  fastify.post('/attack', attackHandler);
  fastify.get('/logs', battleLogsHandler);
}
