import type { FastifyInstance } from 'fastify';
import { loginHandler, logoutHandler, meHandler, refreshHandler, registerHandler } from './auth.controller.js';

/** `/auth/*` — registration, login, token rotation and the current-user probe. */
export async function authRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.post('/register', registerHandler);
  fastify.post('/login', loginHandler);
  fastify.post('/refresh', refreshHandler);
  fastify.post('/logout', logoutHandler);

  // Protected: requires a valid access token.
  fastify.get('/me', { preHandler: [fastify.authenticate] }, meHandler);
}
