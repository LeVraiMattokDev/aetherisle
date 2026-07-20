import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import {
  getTroopDef,
  runSimulation,
  userChannel,
  type BattleId,
  type BattleLogEntry,
  type BattleResult,
  type IsleSnapshot,
  type ServerMessage,
  type SimulationInput,
  type UserId,
} from '@aether/shared';
import { prisma } from '../../db/prisma.js';
import { publisher, redis } from '../../db/redis.js';
import { computeHousing } from '../../engine/economy.js';
import { findOpponentIsleId, markServed } from '../../engine/matchmaking.js';
import { ConflictError, ForbiddenError, GameRuleError, NotFoundError } from '../../utils/errors.js';
import { getIsleSnapshotForAttack, getMyIsleState, settleIsleTx } from '../isle/isle.service.js';
import type { AttackPlanBody } from './battle.schemas.js';

/** Redis key binding a matchmade battleId to its (server-chosen) defender. */
const pendingKey = (battleId: string): string => `battle:pending:${battleId}`;
const PENDING_TTL_SEC = 600;

export interface MatchmakingResult {
  battleId: BattleId;
  snapshot: IsleSnapshot;
}

/**
 * Find an opponent for the attacker and lock the pairing server-side.
 *
 * Crucially, the chosen defender is stored in Redis keyed by a fresh battleId —
 * the client only ever learns the battleId. When it later submits its plan it
 * cannot swap in a weaker target, because the server reads the defender back
 * from Redis, not from the client.
 */
export async function findOpponent(attackerUserId: string): Promise<MatchmakingResult> {
  const attackerIsle = await prisma.isle.findUnique({ where: { ownerId: attackerUserId } });
  if (!attackerIsle) throw new NotFoundError('You do not have an isle yet.');

  const opponentIsleId = await findOpponentIsleId(attackerUserId, attackerIsle.trophies);
  if (!opponentIsleId) {
    throw new NotFoundError('No suitable opponent is available right now — try again shortly.');
  }

  await markServed(attackerUserId, opponentIsleId);
  const snapshot = await getIsleSnapshotForAttack(opponentIsleId);

  const battleId = randomUUID();
  await redis.set(
    pendingKey(battleId),
    JSON.stringify({ attackerId: attackerUserId, defenderIsleId: opponentIsleId }),
    'EX',
    PENDING_TTL_SEC,
  );

  return { battleId: battleId as BattleId, snapshot };
}

export interface AttackOutcome {
  result: BattleResult;
  log: BattleLogEntry;
}

/**
 * Resolve an attack. The server re-runs the deterministic simulation from the
 * attacker's plan alone — the client's claimed result is never trusted — then
 * atomically applies loot and trophy changes to both isles and records the
 * battle. Re-submitting the same battleId is rejected (no double-looting).
 */
export async function resolveAttack(
  attackerUserId: string,
  attackerUsername: string,
  body: AttackPlanBody,
): Promise<AttackOutcome> {
  // 1) Recover the server-chosen defender for this battle.
  const pendingRaw = await redis.get(pendingKey(body.battleId));
  if (!pendingRaw) throw new NotFoundError('This battle has expired. Find a new opponent.');
  const pending = JSON.parse(pendingRaw) as { attackerId: string; defenderIsleId: string };
  if (pending.attackerId !== attackerUserId) throw new ForbiddenError('This battle is not yours.');

  // 2) Load the fresh, settled defender base and the attacker's own state.
  const snapshot = await getIsleSnapshotForAttack(pending.defenderIsleId);
  if (snapshot.ownerId === attackerUserId) throw new GameRuleError('You cannot attack your own isle.');
  const attacker = await getMyIsleState(attackerUserId);

  // 3) Enforce the army housing cap against the attacker's actual camps.
  const housingCap = computeHousing(attacker.buildings);
  const housingUsed = body.orders.reduce((sum, o) => sum + getTroopDef(o.troopType).housingSpace, 0);
  if (housingUsed > housingCap) {
    throw new GameRuleError(`Your army exceeds your housing (${housingUsed}/${housingCap}).`);
  }

  // 4) Run the authoritative simulation.
  const input: SimulationInput = {
    battleId: body.battleId,
    buildings: snapshot.buildings,
    orders: body.orders,
    availableLoot: snapshot.availableLoot,
    attackerTrophies: attacker.trophies,
    defenderTrophies: snapshot.trophies,
  };
  const { result } = runSimulation(input);

  // 5) Apply effects atomically and persist the battle.
  let log: BattleLogEntry;
  try {
    log = await prisma.$transaction(async (tx) => {
      const atk = await settleIsleTx(tx, attackerUserId);
      const def = await settleIsleTx(tx, snapshot.ownerId);

      // Never remove more than the defender currently holds.
      const lootGold = Math.min(result.loot.gold, def.isle.gold);
      const lootAether = Math.min(result.loot.aether, def.isle.aether);

      await tx.isle.update({
        where: { id: atk.isle.id },
        data: {
          gold: atk.isle.gold + lootGold,
          aether: atk.isle.aether + lootAether,
          trophies: Math.max(0, atk.isle.trophies + result.trophyDelta),
        },
      });
      await tx.isle.update({
        where: { id: def.isle.id },
        data: {
          gold: def.isle.gold - lootGold,
          aether: def.isle.aether - lootAether,
          trophies: Math.max(0, def.isle.trophies - result.trophyDelta),
          lastAttackedAt: new Date(),
        },
      });

      const battle = await tx.battle.create({
        data: {
          id: body.battleId,
          attackerId: attackerUserId,
          defenderId: snapshot.ownerId,
          attackerName: attackerUsername,
          defenderName: snapshot.ownerName,
          stars: result.stars,
          destructionPercent: result.destructionPercent,
          lootGold,
          lootAether,
          attackerTrophyDelta: result.trophyDelta,
          planJson: body.orders as unknown as Prisma.InputJsonValue,
        },
      });

      return {
        id: battle.id as BattleId,
        attackerId: attackerUserId as UserId,
        attackerName: attackerUsername,
        defenderId: snapshot.ownerId,
        defenderName: snapshot.ownerName,
        stars: battle.stars,
        destructionPercent: battle.destructionPercent,
        lootGold: battle.lootGold,
        lootAether: battle.lootAether,
        attackerTrophyDelta: battle.attackerTrophyDelta,
        createdAt: battle.createdAt.toISOString(),
      } satisfies BattleLogEntry;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictError('This battle has already been resolved.');
    }
    throw err;
  }

  // 6) One-shot: burn the pending key so the battle cannot be replayed for loot.
  await redis.del(pendingKey(body.battleId));

  // 7) Notify the defender in realtime if they happen to be online.
  const raidedMsg: ServerMessage = { t: 'raided', result, log };
  await publisher.publish(userChannel(snapshot.ownerId), JSON.stringify(raidedMsg));

  return { result, log };
}

/** Recent battle history (attacks + defenses) for a player. */
export async function listBattleLogs(userId: string, limit = 20): Promise<BattleLogEntry[]> {
  const rows = await prisma.battle.findMany({
    where: { OR: [{ attackerId: userId }, { defenderId: userId }] },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.map((r) => ({
    id: r.id as BattleId,
    attackerId: r.attackerId as UserId,
    attackerName: r.attackerName,
    defenderId: r.defenderId as UserId,
    defenderName: r.defenderName,
    stars: r.stars,
    destructionPercent: r.destructionPercent,
    lootGold: r.lootGold,
    lootAether: r.lootAether,
    attackerTrophyDelta: r.attackerTrophyDelta,
    createdAt: r.createdAt.toISOString(),
  }));
}
