import { Prisma } from '@prisma/client';
import { BuildingType, getLevelStats, type BuildingId, type IsleState, type Tile } from '@aether/shared';
import { prisma } from '../../db/prisma.js';
import { validatePlacement, validateUpgrade } from '../../engine/placement.js';
import { ForbiddenError, GameRuleError, NotFoundError } from '../../utils/errors.js';
import { toIsleState, toPrismaBuildingType } from '../isle/isle.mapper.js';
import { settleIsleTx } from '../isle/isle.service.js';

type Tx = Prisma.TransactionClient;

/** Ensure the settled isle can pay `cost`, else fail with a game-rule error. */
function assertAffordable(gold: number, aether: number, cost: { gold: number; aether: number }): void {
  if (gold < cost.gold || aether < cost.aether) {
    throw new GameRuleError('Not enough resources for that.', { needed: cost, have: { gold, aether } });
  }
}

/** Re-settle after a mutation to produce the authoritative post-action state. */
async function finalState(tx: Tx, ownerId: string): Promise<IsleState> {
  const { isle, buildings, economy } = await settleIsleTx(tx, ownerId);
  return toIsleState(isle, buildings, economy, { gold: isle.gold, aether: isle.aether });
}

export interface PlaceResult {
  state: IsleState;
  buildingId: BuildingId;
}

/** Place a new building: validate, charge, and start its build timer. */
export async function placeBuilding(ownerId: string, type: BuildingType, tile: Tile): Promise<PlaceResult> {
  return prisma.$transaction(async (tx) => {
    const { isle, buildings } = await settleIsleTx(tx, ownerId);

    validatePlacement(buildings, { type, tile }, isle.coreLevel);

    const stats = getLevelStats(type, 1);
    assertAffordable(isle.gold, isle.aether, stats.cost);

    const instant = stats.buildTimeSec <= 0;
    const now = Date.now();
    const created = await tx.building.create({
      data: {
        isleId: isle.id,
        type: toPrismaBuildingType(type),
        tileX: tile.x,
        tileY: tile.y,
        level: 1,
        constructing: !instant,
        upgradeCompleteAt: instant ? null : new Date(now + stats.buildTimeSec * 1000),
      },
    });

    await tx.isle.update({
      where: { id: isle.id },
      data: { gold: { decrement: stats.cost.gold }, aether: { decrement: stats.cost.aether } },
    });

    return { state: await finalState(tx, ownerId), buildingId: created.id as BuildingId };
  });
}

/** Move an existing building to a new tile (free, collision-checked). */
export async function moveBuilding(ownerId: string, buildingId: string, tile: Tile): Promise<IsleState> {
  return prisma.$transaction(async (tx) => {
    const { isle, buildings } = await settleIsleTx(tx, ownerId);

    const target = buildings.find((b) => b.id === buildingId);
    if (!target) throw new NotFoundError('Building not found on your isle.');

    validatePlacement(buildings, { type: target.type, tile, ignoreId: buildingId }, isle.coreLevel);

    await tx.building.update({ where: { id: buildingId }, data: { tileX: tile.x, tileY: tile.y } });

    return finalState(tx, ownerId);
  });
}

/** Remove a building. The Aether Core can never be removed. */
export async function removeBuilding(ownerId: string, buildingId: string): Promise<IsleState> {
  return prisma.$transaction(async (tx) => {
    // Ownership is implied: `buildings` only ever contains this owner's isle.
    const { buildings } = await settleIsleTx(tx, ownerId);

    const target = buildings.find((b) => b.id === buildingId);
    if (!target) throw new NotFoundError('Building not found on your isle.');
    if (target.type === BuildingType.AetherCore) {
      throw new ForbiddenError('The Aether Core cannot be removed.');
    }

    await tx.building.delete({ where: { id: buildingId } });
    return finalState(tx, ownerId);
  });
}

/** Start (or, for zero-time buildings like walls, instantly apply) an upgrade. */
export async function upgradeBuilding(ownerId: string, buildingId: string): Promise<IsleState> {
  return prisma.$transaction(async (tx) => {
    const { isle, buildings } = await settleIsleTx(tx, ownerId);

    const target = buildings.find((b) => b.id === buildingId);
    if (!target) throw new NotFoundError('Building not found on your isle.');

    validateUpgrade(target, isle.coreLevel);

    const nextLevel = target.level + 1;
    const nextStats = getLevelStats(target.type, nextLevel);
    assertAffordable(isle.gold, isle.aether, nextStats.cost);

    const instant = nextStats.buildTimeSec <= 0;
    if (instant) {
      // Zero-duration upgrades (walls) apply immediately.
      await tx.building.update({ where: { id: buildingId }, data: { level: nextLevel } });
    } else {
      await tx.building.update({
        where: { id: buildingId },
        data: { upgradeCompleteAt: new Date(Date.now() + nextStats.buildTimeSec * 1000) },
      });
    }

    await tx.isle.update({
      where: { id: isle.id },
      data: { gold: { decrement: nextStats.cost.gold }, aether: { decrement: nextStats.cost.aether } },
    });

    return finalState(tx, ownerId);
  });
}
