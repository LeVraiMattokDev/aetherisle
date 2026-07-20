import type { FastifyInstance } from 'fastify';
import { moveHandler, placeHandler, removeHandler, upgradeHandler } from './building.controller.js';

/** `/buildings/*` — village editor actions. All require authentication. */
export async function buildingRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('preHandler', fastify.authenticate);

  fastify.post('/', placeHandler);
  fastify.patch('/:id/move', moveHandler);
  fastify.post('/:id/upgrade', upgradeHandler);
  fastify.delete('/:id', removeHandler);
}
