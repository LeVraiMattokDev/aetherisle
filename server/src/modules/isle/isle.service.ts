import { Prisma } from '@prisma/client';
import {
  BuildingType,
  ECONOMY,
  GRID,
  type BuildingInstance,
  type IsleSnapshot,
  type IsleState,
  type UserId,
} from '@aether/shared';
import { prisma } from '../../db/prisma.js';
import { accrueResources, computeAvailableLoot, deriveEconomy, type Economy } from '../../engine/economy.js';
import { NotFoundError } from '../../utils/errors.js';
import { toBuildingInstance, toIsleState, toPrismaBuildingType } from './isle.mapper.js';

type Tx = Prisma.TransactionClient;

/** Result of settling an isle: the persisted row plus derived, current values. */
export interface SettledIsle {
  isle: Prisma.IsleGetPayload<{ include: { buildings: true } }>;
  buildings: BuildingInstance[];
  economy: Economy;
}

/**
 * The single, authoritative settlement routine. Runs inside a transaction so
 * timer completions and resource accrual are atomic. It:
 *   1. resolves any finished build/upgrade timers (activating or leveling up);
 *   2. accrues passive resources using the production rate that was actually in
 *      effect during the elapsed window (computed *before* the timers land, so
 *      a just-finished mine cannot retroactively credit the whole window);
 *   3. persists the settled balances and the new production state.
 */
export async function settleIsleTx(tx: Tx, ownerId: string): Promise<SettledIsle> {
  const isle = await tx.isle.findUnique({ where: { ownerId }, include: { buildings: true } });
  if (!isle) throw new NotFoundError('Isle not found');

  const now = new Date();

  // Economy that was in effect during the window just gone (pre-completion).
  const buildingsBefore = isle.buildings.map(toBuildingInstance);
  const economyBefore = deriveEconomy(buildingsBefore);

  // Accrue resources over [resourcesUpdatedAt, now] at the pre-completion rate.
  const settled = accrueResources(
    { gold: isle.gold, aether: isle.aether },
    economyBefore,
    isle.resourcesUpdatedAt.getTime(),
    now.getTime(),
  );

  // Resolve finished timers, mutating the in-memory rows so the returned state
  // reflects the new levels immediately.
  let coreLevel = isle.coreLevel;
  for (const b of isle.buildings) {
    if (!b.upgradeCompleteAt || b.upgradeCompleteAt > now) continue;
    if (b.constructing) {
      b.constructing = false;
      b.upgradeCompleteAt = null;
      await tx.building.update({ where: { id: b.id }, data: { constructing: false, upgradeCompleteAt: null } });
    } else {
      const nextLevel = b.level + 1;
      b.level = nextLevel;
      b.upgradeCompleteAt = null;
      await tx.building.update({ where: { id: b.id }, data: { level: nextLevel, upgradeCompleteAt: null } });
      if ((b.type as unknown as BuildingType) === BuildingType.AetherCore) coreLevel = nextLevel;
    }
  }

  // Economy going forward (post-completion) — this is what the client displays.
  const buildingsAfter = isle.buildings.map(toBuildingInstance);
  const economyAfter = deriveEconomy(buildingsAfter);

  // Re-cap the settled balances against the (possibly larger) new capacity.
  const cappedSettled = {
    gold: Math.min(settled.gold, Math.max(settled.gold, economyAfter.goldCapacity)),
    aether: Math.min(settled.aether, Math.max(settled.aether, economyAfter.aetherCapacity)),
  };

  const updatedIsle = await tx.isle.update({
    where: { id: isle.id },
    data: {
      gold: cappedSettled.gold,
      aether: cappedSettled.aether,
      resourcesUpdatedAt: now,
      coreLevel,
    },
    include: { buildings: true },
  });

  return { isle: updatedIsle, buildings: buildingsAfter, economy: economyAfter };
}

/** Settle and return the full owner-facing state for a user's isle. */
export async function getMyIsleState(ownerId: string): Promise<IsleState> {
  return prisma.$transaction(async (tx) => {
    const { isle, buildings, economy } = await settleIsleTx(tx, ownerId);
    return toIsleState(isle, buildings, economy, { gold: isle.gold, aether: isle.aether });
  });
}

/**
 * Create the starting isle for a brand-new account: a single, fully-built
 * Aether Core in the centre plus the starting resource stockpile. Must be
 * called inside the same transaction that creates the user.
 */
export async function createStarterIsle(tx: Tx, userId: UserId, isleName: string): Promise<void> {
  // Centre the 4x4 core on the grid.
  const coreTileX = Math.floor(GRID.WIDTH / 2) - 2;
  const coreTileY = Math.floor(GRID.HEIGHT / 2) - 2;

  await tx.isle.create({
    data: {
      ownerId: userId,
      name: isleName,
      gold: ECONOMY.STARTING_GOLD,
      aether: ECONOMY.STARTING_AETHER,
      trophies: ECONOMY.STARTING_TROPHIES,
      coreLevel: 1,
      resourcesUpdatedAt: new Date(),
      buildings: {
        create: [
          {
            type: toPrismaBuildingType(BuildingType.AetherCore),
            tileX: coreTileX,
            tileY: coreTileY,
            level: 1,
            constructing: false,
          },
        ],
      },
    },
  });
}

/**
 * Read-only defender snapshot handed to an attacker. Settles the defender first
 * so the lootable amount reflects reality, then exposes only what the attacker
 * needs to render and fight the base.
 */
export async function getIsleSnapshotForAttack(defenderIsleId: string): Promise<IsleSnapshot> {
  return prisma.$transaction(async (tx) => {
    const isle = await tx.isle.findUnique({ where: { id: defenderIsleId }, include: { owner: true } });
    if (!isle) throw new NotFoundError('Opponent isle not found');

    const { isle: settledIsle, buildings } = await settleIsleTx(tx, isle.ownerId);
    const availableLoot = computeAvailableLoot({ gold: settledIsle.gold, aether: settledIsle.aether });

    return {
      isleId: settledIsle.id as IsleSnapshot['isleId'],
      ownerId: settledIsle.ownerId as UserId,
      ownerName: isle.owner.username,
      name: settledIsle.name,
      trophies: settledIsle.trophies,
      coreLevel: settledIsle.coreLevel,
      availableLoot,
      buildings,
    };
  });
}
