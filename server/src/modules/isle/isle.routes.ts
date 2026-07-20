import type { FastifyInstance } from 'fastify';
import { getMyIsleHandler, renameIsleHandler } from './isle.controller.js';

/** `/isle/*` — all routes require authentication. */
export async function isleRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('preHandler', fastify.authenticate);

  fastify.get('/me', getMyIsleHandler);
  fastify.patch('/me', renameIsleHandler);
}
