import { buildApp } from './app.js';
import { prisma } from './db/prisma.js';
import { closeRedis } from './db/redis.js';
import { env } from './env.js';

/**
 * Process entrypoint: build the app, start listening, and wire graceful
 * shutdown so in-flight requests drain and every connection (HTTP, Prisma,
 * Redis) closes cleanly on SIGINT/SIGTERM.
 */
const app = await buildApp();

try {
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  app.log.info(`Aether Isle server listening on :${env.PORT} (${env.NODE_ENV})`);
} catch (err) {
  app.log.error(err, 'Failed to start server');
  process.exit(1);
}

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info(`Received ${signal}, shutting down gracefully…`);
  try {
    await app.close();
    await prisma.$disconnect();
    await closeRedis();
  } catch (err) {
    app.log.error(err, 'Error during shutdown');
  } finally {
    process.exit(0);
  }
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => void shutdown(signal));
}
