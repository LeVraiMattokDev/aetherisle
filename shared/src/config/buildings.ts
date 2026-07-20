import {
  BuildingCategory,
  BuildingType,
  type BuildingDefinition,
  type BuildingLevelStats,
} from '../types/building.js';

/**
 * The master balance table for every building. This is the single source of
 * truth the server uses to validate costs, build times, storage and combat —
 * and the client uses to render menus and previews.
 *
 * Costs are the price to reach that level (level 1 = the initial build cost).
 * Times are in seconds. Production is per hour. Ranges are in tiles.
 */

const AETHER_CORE: BuildingDefinition = {
  type: BuildingType.AetherCore,
  category: BuildingCategory.Core,
  displayName: 'Aether Core',
  width: 4,
  height: 4,
  minCoreLevel: 1,
  maxCountByCoreLevel: [1, 1, 1, 1, 1],
  levels: [
    { level: 1, cost: { gold: 0, aether: 0 }, buildTimeSec: 0, hitpoints: 1500 },
    { level: 2, cost: { gold: 1000, aether: 0 }, buildTimeSec: 60, hitpoints: 2000 },
    { level: 3, cost: { gold: 4000, aether: 2000 }, buildTimeSec: 3600, hitpoints: 2600 },
    { level: 4, cost: { gold: 12000, aether: 8000 }, buildTimeSec: 14400, hitpoints: 3400 },
    { level: 5, cost: { gold: 40000, aether: 25000 }, buildTimeSec: 43200, hitpoints: 4500 },
  ],
};

const GOLD_MINE: BuildingDefinition = {
  type: BuildingType.GoldMine,
  category: BuildingCategory.Producer,
  displayName: 'Gold Mine',
  width: 3,
  height: 3,
  minCoreLevel: 1,
  maxCountByCoreLevel: [1, 2, 3, 4, 5],
  levels: [
    { level: 1, cost: { gold: 150, aether: 0 }, buildTimeSec: 30, hitpoints: 400, goldPerHour: 200 },
    { level: 2, cost: { gold: 800, aether: 0 }, buildTimeSec: 300, hitpoints: 500, goldPerHour: 400 },
    { level: 3, cost: { gold: 3000, aether: 500 }, buildTimeSec: 3600, hitpoints: 620, goldPerHour: 700 },
    { level: 4, cost: { gold: 9000, aether: 2000 }, buildTimeSec: 14400, hitpoints: 780, goldPerHour: 1100 },
  ],
};

const AETHER_COLLECTOR: BuildingDefinition = {
  type: BuildingType.AetherCollector,
  category: BuildingCategory.Producer,
  displayName: 'Aether Collector',
  width: 3,
  height: 3,
  minCoreLevel: 1,
  maxCountByCoreLevel: [1, 2, 3, 4, 5],
  levels: [
    { level: 1, cost: { gold: 150, aether: 0 }, buildTimeSec: 30, hitpoints: 400, aetherPerHour: 200 },
    { level: 2, cost: { gold: 800, aether: 0 }, buildTimeSec: 300, hitpoints: 500, aetherPerHour: 400 },
    { level: 3, cost: { gold: 3000, aether: 500 }, buildTimeSec: 3600, hitpoints: 620, aetherPerHour: 700 },
    { level: 4, cost: { gold: 9000, aether: 2000 }, buildTimeSec: 14400, hitpoints: 780, aetherPerHour: 1100 },
  ],
};

const GOLD_VAULT: BuildingDefinition = {
  type: BuildingType.GoldVault,
  category: BuildingCategory.Storage,
  displayName: 'Gold Vault',
  width: 3,
  height: 3,
  minCoreLevel: 1,
  maxCountByCoreLevel: [1, 1, 2, 2, 3],
  levels: [
    { level: 1, cost: { gold: 300, aether: 0 }, buildTimeSec: 60, hitpoints: 500, goldCapacity: 3000 },
    { level: 2, cost: { gold: 1500, aether: 0 }, buildTimeSec: 600, hitpoints: 650, goldCapacity: 8000 },
    { level: 3, cost: { gold: 5000, aether: 1000 }, buildTimeSec: 7200, hitpoints: 820, goldCapacity: 20000 },
    { level: 4, cost: { gold: 15000, aether: 4000 }, buildTimeSec: 21600, hitpoints: 1000, goldCapacity: 50000 },
  ],
};

const AETHER_VAULT: BuildingDefinition = {
  type: BuildingType.AetherVault,
  category: BuildingCategory.Storage,
  displayName: 'Aether Vault',
  width: 3,
  height: 3,
  minCoreLevel: 1,
  maxCountByCoreLevel: [1, 1, 2, 2, 3],
  levels: [
    { level: 1, cost: { gold: 300, aether: 0 }, buildTimeSec: 60, hitpoints: 500, aetherCapacity: 3000 },
    { level: 2, cost: { gold: 1500, aether: 0 }, buildTimeSec: 600, hitpoints: 650, aetherCapacity: 8000 },
    { level: 3, cost: { gold: 5000, aether: 1000 }, buildTimeSec: 7200, hitpoints: 820, aetherCapacity: 20000 },
    { level: 4, cost: { gold: 15000, aether: 4000 }, buildTimeSec: 21600, hitpoints: 1000, aetherCapacity: 50000 },
  ],
};

const CANNON: BuildingDefinition = {
  type: BuildingType.Cannon,
  category: BuildingCategory.Defense,
  displayName: 'Cannon',
  width: 3,
  height: 3,
  minCoreLevel: 1,
  maxCountByCoreLevel: [2, 3, 4, 5, 6],
  levels: [
    { level: 1, cost: { gold: 250, aether: 0 }, buildTimeSec: 60, hitpoints: 600, damage: 20, attackSpeed: 1, range: 6 },
    { level: 2, cost: { gold: 1200, aether: 0 }, buildTimeSec: 600, hitpoints: 720, damage: 30, attackSpeed: 1, range: 6 },
    { level: 3, cost: { gold: 4000, aether: 800 }, buildTimeSec: 7200, hitpoints: 860, damage: 45, attackSpeed: 1, range: 6.5 },
    { level: 4, cost: { gold: 11000, aether: 3000 }, buildTimeSec: 21600, hitpoints: 1020, damage: 65, attackSpeed: 1, range: 7 },
  ],
};

const ARROW_TOWER: BuildingDefinition = {
  type: BuildingType.ArrowTower,
  category: BuildingCategory.Defense,
  displayName: 'Arrow Tower',
  width: 3,
  height: 3,
  minCoreLevel: 2,
  maxCountByCoreLevel: [0, 1, 2, 3, 4],
  levels: [
    { level: 1, cost: { gold: 400, aether: 100 }, buildTimeSec: 120, hitpoints: 450, damage: 12, attackSpeed: 2, range: 8 },
    { level: 2, cost: { gold: 1800, aether: 400 }, buildTimeSec: 900, hitpoints: 560, damage: 18, attackSpeed: 2, range: 8 },
    { level: 3, cost: { gold: 5500, aether: 1500 }, buildTimeSec: 9000, hitpoints: 680, damage: 26, attackSpeed: 2, range: 8.5 },
    { level: 4, cost: { gold: 14000, aether: 5000 }, buildTimeSec: 25200, hitpoints: 820, damage: 38, attackSpeed: 2.2, range: 9 },
  ],
};

const ARMY_CAMP: BuildingDefinition = {
  type: BuildingType.ArmyCamp,
  category: BuildingCategory.Army,
  displayName: 'Army Camp',
  width: 4,
  height: 4,
  minCoreLevel: 1,
  maxCountByCoreLevel: [1, 1, 2, 2, 3],
  levels: [
    { level: 1, cost: { gold: 200, aether: 0 }, buildTimeSec: 60, hitpoints: 350, housing: 20 },
    { level: 2, cost: { gold: 1500, aether: 200 }, buildTimeSec: 1800, hitpoints: 450, housing: 35 },
    { level: 3, cost: { gold: 6000, aether: 2000 }, buildTimeSec: 10800, hitpoints: 560, housing: 55 },
  ],
};

const WALL: BuildingDefinition = {
  type: BuildingType.Wall,
  category: BuildingCategory.Wall,
  displayName: 'Wall',
  width: 1,
  height: 1,
  minCoreLevel: 1,
  maxCountByCoreLevel: [20, 40, 60, 90, 120],
  levels: [
    { level: 1, cost: { gold: 50, aether: 0 }, buildTimeSec: 0, hitpoints: 500 },
    { level: 2, cost: { gold: 300, aether: 0 }, buildTimeSec: 0, hitpoints: 900 },
    { level: 3, cost: { gold: 1500, aether: 200 }, buildTimeSec: 0, hitpoints: 1500 },
    { level: 4, cost: { gold: 5000, aether: 1000 }, buildTimeSec: 0, hitpoints: 2200 },
  ],
};

/** Lookup of every building definition, keyed by type. */
export const BUILDINGS: Record<BuildingType, BuildingDefinition> = {
  [BuildingType.AetherCore]: AETHER_CORE,
  [BuildingType.GoldMine]: GOLD_MINE,
  [BuildingType.AetherCollector]: AETHER_COLLECTOR,
  [BuildingType.GoldVault]: GOLD_VAULT,
  [BuildingType.AetherVault]: AETHER_VAULT,
  [BuildingType.Cannon]: CANNON,
  [BuildingType.ArrowTower]: ARROW_TOWER,
  [BuildingType.ArmyCamp]: ARMY_CAMP,
  [BuildingType.Wall]: WALL,
};

/** Convenience accessor with a clear error if a type is somehow unknown. */
export function getBuildingDef(type: BuildingType): BuildingDefinition {
  const def = BUILDINGS[type];
  if (!def) throw new Error(`Unknown building type: ${type}`);
  return def;
}

/** Safe accessor for a specific level's stats (levels are 1-indexed). */
export function getLevelStats(type: BuildingType, level: number): BuildingLevelStats {
  const def = getBuildingDef(type);
  const stats = def.levels[level - 1];
  if (!stats) {
    throw new Error(`Building ${type} has no level ${level} (max ${def.levels.length}).`);
  }
  return stats;
}

/** The highest level this building type supports. */
export function maxLevelFor(type: BuildingType): number {
  return getBuildingDef(type).levels.length;
}
