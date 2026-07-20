import type { FastifyReply, FastifyRequest } from 'fastify';
import { requireUser } from '../../plugins/auth.plugin.js';
import { buildingIdParamsSchema, moveBuildingBodySchema, placeBuildingBodySchema } from './building.schemas.js';
import * as buildingService from './building.service.js';

/** POST /buildings — place a new building. Returns { state, buildingId }. */
export async function placeHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = requireUser(request);
  const { type, tile } = placeBuildingBodySchema.parse(request.body);
  const result = await buildingService.placeBuilding(auth.id, type, tile);
  reply.status(201).send(result);
}

/** PATCH /buildings/:id/move — relocate a building. Returns the new isle state. */
export async function moveHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = requireUser(request);
  const { id } = buildingIdParamsSchema.parse(request.params);
  const { tile } = moveBuildingBodySchema.parse(request.body);
  const state = await buildingService.moveBuilding(auth.id, id, tile);
  reply.send(state);
}

/** POST /buildings/:id/upgrade — start/apply an upgrade. Returns the new state. */
export async function upgradeHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = requireUser(request);
  const { id } = buildingIdParamsSchema.parse(request.params);
  const state = await buildingService.upgradeBuilding(auth.id, id);
  reply.send(state);
}

/** DELETE /buildings/:id — remove a building. Returns the new state. */
export async function removeHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = requireUser(request);
  const { id } = buildingIdParamsSchema.parse(request.params);
  const state = await buildingService.removeBuilding(auth.id, id);
  reply.send(state);
}
