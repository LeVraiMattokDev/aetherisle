import type { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '../../db/prisma.js';
import { requireUser } from '../../plugins/auth.plugin.js';
import { getMyIsleState } from './isle.service.js';
import { renameIsleBodySchema } from './isle.schemas.js';

/** GET /isle/me — the caller's full, freshly-settled isle state. */
export async function getMyIsleHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = requireUser(request);
  const state = await getMyIsleState(auth.id);
  reply.send(state);
}

/** PATCH /isle/me — rename the isle. */
export async function renameIsleHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = requireUser(request);
  const { name } = renameIsleBodySchema.parse(request.body);
  await prisma.isle.update({ where: { ownerId: auth.id }, data: { name } });
  const state = await getMyIsleState(auth.id);
  reply.send(state);
}
