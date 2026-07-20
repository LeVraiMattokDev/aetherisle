import { MATCHMAKING } from '@aether/shared';
import { prisma } from '../db/prisma.js';
import { redis } from '../db/redis.js';

/**
 * Asynchronous PvP matchmaking.
 *
 * Finds a defender near the attacker's trophy count, widening the search band
 * on each miss. Redis enforces a short per-attacker cooldown so a raider is not
 * repeatedly handed the same base, and a defender who was just raided gets a
 * brief shield.
 */

const cooldownKey = (attackerId: string, defenderIsleId: string): string =>
  `mm:cd:${attackerId}:${defenderIsleId}`;

/** Record that `attackerId` was just served `defenderIsleId` (avoids repeats). */
export async function markServed(attackerId: string, defenderIsleId: string): Promise<void> {
  await redis.set(cooldownKey(attackerId, defenderIsleId), '1', 'EX', MATCHMAKING.RECENT_OPPONENT_COOLDOWN_SEC);
}

/** Filter a batch of isle ids down to those not on cooldown for this attacker. */
async function notOnCooldown(attackerId: string, isleIds: string[]): Promise<Set<string>> {
  if (isleIds.length === 0) return new Set();
  const flags = await redis.mget(isleIds.map((id) => cooldownKey(attackerId, id)));
  const available = new Set<string>();
  isleIds.forEach((id, i) => {
    if (!flags[i]) available.add(id);
  });
  return available;
}

/**
 * Return the id of a suitable opponent isle, or `null` if none can be found
 * even at the widest band. The defender's own isle and freshly-raided isles are
 * excluded. Selection within the band is randomized for variety.
 */
export async function findOpponentIsleId(
  attackerUserId: string,
  attackerTrophies: number,
): Promise<string | null> {
  const shieldCutoff = new Date(Date.now() - MATCHMAKING.RECENT_OPPONENT_COOLDOWN_SEC * 1000);

  for (
    let range = MATCHMAKING.BASE_TROPHY_RANGE;
    range <= MATCHMAKING.MAX_TROPHY_RANGE;
    range += MATCHMAKING.TROPHY_RANGE_STEP
  ) {
    const candidates = await prisma.isle.findMany({
      where: {
        ownerId: { not: attackerUserId },
        trophies: { gte: attackerTrophies - range, lte: attackerTrophies + range },
        OR: [{ lastAttackedAt: null }, { lastAttackedAt: { lt: shieldCutoff } }],
      },
      select: { id: true },
      // Pull a spread of candidates so the random pick has variety.
      take: 50,
      orderBy: { trophies: 'asc' },
    });

    if (candidates.length === 0) continue;

    const ids = candidates.map((c) => c.id);
    const available = await notOnCooldown(attackerUserId, ids);
    const pool = ids.filter((id) => available.has(id));
    const chooseFrom = pool.length > 0 ? pool : ids; // fall back if all on cooldown

    const picked = chooseFrom[Math.floor(Math.random() * chooseFrom.length)];
    if (picked) return picked;
  }

  return null;
}
