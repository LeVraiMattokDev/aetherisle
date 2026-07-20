import type { $Enums, Building as PrismaBuilding, Isle as PrismaIsle } from '@prisma/client';
import {
  getLevelStats,
  type BuildingId,
  type BuildingInstance,
  type BuildingType,
  type IsleId,
  type IsleState,
  type UserId,
} from '@aether/shared';
import type { Economy } from '../../engine/economy.js';

/**
 * Translators between the Prisma persistence rows and the wire/domain types
 * from @aether/shared. The Prisma `BuildingType` enum shares identical string
 * values with the shared enum, so the casts are safe by construction.
 */

/** Domain building type → Prisma enum value (identical strings). */
export function toPrismaBuildingType(type: BuildingType): $Enums.BuildingType {
  return type as unknown as $Enums.BuildingType;
}

export function toBuildingInstance(row: PrismaBuilding): BuildingInstance {
  const type = row.type as unknown as BuildingType;
  const stats = getLevelStats(type, row.level);
  return {
    id: row.id as BuildingId,
    type,
    tile: { x: row.tileX, y: row.tileY },
    level: row.level,
    constructing: row.constructing,
    upgradeCompleteAt: row.upgradeCompleteAt ? row.upgradeCompleteAt.toISOString() : null,
    hitpoints: stats.hitpoints,
  };
}

/** Assemble the full, owner-facing isle state from settled inputs. */
export function toIsleState(
  isle: PrismaIsle,
  buildings: BuildingInstance[],
  economy: Economy,
  settled: { gold: number; aether: number },
): IsleState {
  return {
    id: isle.id as IsleId,
    ownerId: isle.ownerId as UserId,
    name: isle.name,
    gold: settled.gold,
    aether: settled.aether,
    goldCapacity: economy.goldCapacity,
    aetherCapacity: economy.aetherCapacity,
    goldPerHour: economy.goldPerHour,
    aetherPerHour: economy.aetherPerHour,
    resourcesUpdatedAt: new Date().toISOString(),
    trophies: isle.trophies,
    coreLevel: isle.coreLevel,
    buildings,
  };
}
