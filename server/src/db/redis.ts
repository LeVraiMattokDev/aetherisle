import { Redis } from 'ioredis';
import { env } from '../env.js';

/**
 * Redis connections.
 *
 * We keep three logical clients because a connection in "subscriber" mode can
 * only run subscribe commands:
 *   • `redis`     — general commands (sessions, matchmaking cooldowns).
 *   • `publisher` — publishes realtime events to user channels.
 *   • `subscriber`— receives those events and fans them out to WebSockets.
 */
export const redis = new Redis(env.REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 3 });
export const publisher = new Redis(env.REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 3 });
export const subscriber = new Redis(env.REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 3 });

/** Gracefully close every Redis connection (called on shutdown). */
export async function closeRedis(): Promise<void> {
  await Promise.allSettled([redis.quit(), publisher.quit(), subscriber.quit()]);
}
