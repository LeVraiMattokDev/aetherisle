import {
  BuildingCategory,
  COMBAT,
  ECONOMY,
  getBuildingDef,
  getLevelStats,
  type BuildingInstance,
} from '@aether/shared';

/**
 * Server-authoritative economy math.
 *
 * The client NEVER computes how much gold or aether a player has — it only
 * displays what the server settled. Passive production is accrued from the
 * `resourcesUpdatedAt` timestamp forward, capped by storage capacity, every
 * time an isle is read or acted upon. This makes speed-hacking the clock or
 * forging a balance impossible: the server recomputes from persisted state.
 */

export interface Economy {
  goldPerHour: number;
  aetherPerHour: number;
  goldCapacity: number;
  aetherCapacity: number;
}

/** A building contributes to the economy/defense only once it is fully built. */
function isActive(b: BuildingInstance): boolean {
  return !b.constructing;
}

/** Derive live production rates and storage caps from the current layout. */
export function deriveEconomy(buildings: BuildingInstance[]): Economy {
  let goldPerHour = 0;
  let aetherPerHour = 0;
  let goldCapacity = ECONOMY.BASE_GOLD_CAPACITY;
  let aetherCapacity = ECONOMY.BASE_AETHER_CAPACITY;

  for (const b of buildings) {
    if (!isActive(b)) continue;
    const def = getBuildingDef(b.type);
    const stats = getLevelStats(b.type, b.level);

    if (def.category === BuildingCategory.Producer) {
      goldPerHour += stats.goldPerHour ?? 0;
      aetherPerHour += stats.aetherPerHour ?? 0;
    } else if (def.category === BuildingCategory.Storage) {
      goldCapacity += stats.goldCapacity ?? 0;
      aetherCapacity += stats.aetherCapacity ?? 0;
    }
  }

  return { goldPerHour, aetherPerHour, goldCapacity, aetherCapacity };
}

export interface SettledResources {
  gold: number;
  aether: number;
}

/**
 * Accrue passive production between `fromMs` and `nowMs`, capped by capacity.
 * Returns whole-unit balances (fractional production carries no state, which is
 * a negligible sub-1-unit rounding per settle and keeps the DB integer-clean).
 */
export function accrueResources(
  prev: SettledResources,
  economy: Economy,
  fromMs: number,
  nowMs: number,
): SettledResources {
  const elapsedHours = Math.max(0, nowMs - fromMs) / 3_600_000;
  const gold = Math.min(economy.goldCapacity, Math.floor(prev.gold + economy.goldPerHour * elapsedHours));
  const aether = Math.min(
    economy.aetherCapacity,
    Math.floor(prev.aether + economy.aetherPerHour * elapsedHours),
  );
  // Never let a previously-over-cap balance (e.g. after lowering capacity) go
  // negative or below what the player already had if production is zero.
  return {
    gold: Math.max(0, Math.min(gold, Math.max(prev.gold, economy.goldCapacity))),
    aether: Math.max(0, Math.min(aether, Math.max(prev.aether, economy.aetherCapacity))),
  };
}

/** Total army housing an isle provides (base + active Army Camps). */
export function computeHousing(buildings: BuildingInstance[]): number {
  let housing = ECONOMY.BASE_HOUSING;
  for (const b of buildings) {
    if (!isActive(b)) continue;
    if (getBuildingDef(b.type).category === BuildingCategory.Army) {
      housing += getLevelStats(b.type, b.level).housing ?? 0;
    }
  }
  return housing;
}

/** Resources an attacker can steal from this isle right now (already capped). */
export function computeAvailableLoot(settled: SettledResources): { gold: number; aether: number } {
  return {
    gold: Math.floor(settled.gold * COMBAT.LOOT_FRACTION),
    aether: Math.floor(settled.aether * COMBAT.LOOT_FRACTION),
  };
}
