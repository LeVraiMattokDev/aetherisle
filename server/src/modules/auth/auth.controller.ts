import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PublicUser, UserId } from '@aether/shared';
import { prisma } from '../../db/prisma.js';
import { NotFoundError } from '../../utils/errors.js';
import { requireUser } from '../../plugins/auth.plugin.js';
import { loginBodySchema, refreshBodySchema, registerBodySchema } from './auth.schemas.js';
import * as authService from './auth.service.js';

export async function registerHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const { username, password } = registerBodySchema.parse(request.body);
  const result = await authService.register(username, password);
  reply.status(201).send(result);
}

export async function loginHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const { username, password } = loginBodySchema.parse(request.body);
  const result = await authService.login(username, password);
  reply.send(result);
}

export async function refreshHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const { refreshToken } = refreshBodySchema.parse(request.body);
  const result = await authService.refresh(refreshToken);
  reply.send(result);
}

export async function logoutHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const { refreshToken } = refreshBodySchema.parse(request.body);
  await authService.logout(refreshToken);
  reply.status(204).send();
}

export async function meHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = requireUser(request);
  const user = await prisma.user.findUnique({ where: { id: auth.id } });
  if (!user) throw new NotFoundError('Account not found');
  const publicUser: PublicUser = {
    id: user.id as UserId,
    username: user.username,
    createdAt: user.createdAt.toISOString(),
  };
  reply.send({ user: publicUser });
}
