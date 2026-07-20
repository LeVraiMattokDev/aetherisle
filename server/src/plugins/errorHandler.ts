import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';
import { isProd } from '../env.js';

/**
 * A single, central error handler. Every thrown error — validation, game rule,
 * auth, or unexpected — is funnelled into one predictable JSON envelope:
 *   { error: { code, message, details? } }
 * Stack traces are logged but never sent to clients in production.
 */
export function registerErrorHandler(fastify: FastifyInstance): void {
  fastify.setErrorHandler((error: FastifyError, request, reply) => {
    // Zod validation failures → 400 with field-level detail.
    if (error instanceof ZodError) {
      reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed.',
          details: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      });
      return;
    }

    // Our typed, expected errors → their declared status code.
    if (error instanceof AppError) {
      if (error.statusCode >= 500) request.log.error({ err: error }, 'Application error');
      reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message, details: error.details },
      });
      return;
    }

    // Fastify's own validation (should be rare — we validate with Zod).
    if (typeof error.statusCode === 'number' && error.statusCode < 500) {
      reply.status(error.statusCode).send({
        error: { code: 'BAD_REQUEST', message: error.message },
      });
      return;
    }

    // Anything else is unexpected — log it fully, reveal nothing sensitive.
    request.log.error({ err: error }, 'Unhandled error');
    reply.status(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong on our end.',
        ...(isProd ? {} : { details: error.message }),
      },
    });
  });

  fastify.setNotFoundHandler((request, reply) => {
    reply.status(404).send({
      error: { code: 'NOT_FOUND', message: `Route ${request.method} ${request.url} not found.` },
    });
  });
}
