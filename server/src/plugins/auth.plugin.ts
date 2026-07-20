import type { FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { UserId } from '@aether/shared';
import { UnauthorizedError } from '../utils/errors.js';
import { verifyToken } from '../utils/jwt.js';

/** The authenticated principal attached to a request after `authenticate`. */
export interface AuthUser {
  id: UserId;
  username: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser | null;
  }
  interface FastifyInstance {
    /** preHandler that rejects the request unless a valid access token is present. */
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

/**
 * Registers JWT authentication. Adds `request.user` (null until authenticated)
 * and a `fastify.authenticate` preHandler that protected routes opt into.
 */
export const authPlugin = fp(
  async (fastify) => {
    fastify.decorateRequest('user', null);

    fastify.decorate('authenticate', async (request: FastifyRequest) => {
      const header = request.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        throw new UnauthorizedError('Missing or malformed Authorization header.');
      }
      const token = header.slice('Bearer '.length).trim();
      const payload = verifyToken(token, 'access');
      request.user = { id: payload.sub, username: payload.username };
    });
  },
  { name: 'auth-plugin' },
);

/** Assert (and narrow) that a request carries an authenticated user. */
export function requireUser(request: FastifyRequest): AuthUser {
  if (!request.user) throw new UnauthorizedError();
  return request.user;
}
