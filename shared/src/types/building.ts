import type { BuildingId, Tile } from './common.js';

/**
 * Every building kind available in the game. The string values are stored in
 * the database and sent over the wire, so they must remain stable.
 */
export enum BuildingType {
  /** The heart of the isle. Its level gates what else can be built. */
  AetherCore = 'AETHER_CORE',
  GoldMine = 'GOLD_MINE',
  AetherCollector = 'AETHER_COLLECTOR',
  GoldVault = 'GOLD_VAULT',
  AetherVault = 'AETHER_VAULT',
  Cannon = 'CANNON',
  ArrowTower = 'ARROW_TOWER',
  ArmyCamp = 'ARMY_CAMP',
  Wall = 'WALL',
}

/** Broad behavioural categories, used by the engines to branch logic. */
export enum BuildingCategory {
  Core = 'CORE',
  Producer = 'PRODUCER',
  Storage = 'STORAGE',
  Defense = 'DEFENSE',
  Army = 'ARMY',
  Wall = 'WALL',
}

/**
 * Per-level tuning for a building. A building definition holds an array of
 * these, indexed by (level - 1).
 */
export interface BuildingLevelStats {
  level: number;
  /** Cost to upgrade *into* this level (level 1 = initial build cost). */
  cost: { gold: number; aether: number };
  /** Seconds the build/upgrade takes (server-authoritative timer). */
  buildTimeSec: number;
  /** Hit points of the building at this level (used in combat). */
  hitpoints: number;

  // Producer-only fields (units per hour). Undefined for non-producers.
  goldPerHour?: number;
  aetherPerHour?: number;

  // Storage-only fields (extra capacity granted). Undefined otherwise.
  goldCapacity?: number;
  aetherCapacity?: number;

  // Defense-only fields. Undefined for non-defenders.
  /** Damage per shot. */
  damage?: number;
  /** Shots per second. */
  attackSpeed?: number;
  /** Range in tiles. */
  range?: number;

  // Army-only field: extra troop housing space granted.
  housing?: number;
}

/** Static, immutable definition of a building kind. */
export interface BuildingDefinition {
  type: BuildingType;
  category: BuildingCategory;
  displayName: string;
  /** Footprint width in tiles. */
  width: number;
  /** Footprint height in tiles. */
  height: number;
  /** Max copies allowed, indexed by Aether Core level (index = coreLevel-1). */
  maxCountByCoreLevel: number[];
  /** Minimum Aether Core level required to build the first copy. */
  minCoreLevel: number;
  /** Level tuning, ordered from level 1 upward. */
  levels: BuildingLevelStats[];
}

/**
 * A concrete building instance placed on a player's isle.
 * This is the runtime/wire shape (dates as ISO strings, ids as strings).
 */
export interface BuildingInstance {
  id: BuildingId;
  type: BuildingType;
  /** Top-left tile of the footprint. */
  tile: Tile;
  /** Current effective level (always >= 1). */
  level: number;
  /**
   * True only during the initial build timer — the building is inert (produces
   * nothing, does not defend) until it finishes. Upgrades keep this `false`.
   */
  constructing: boolean;
  /**
   * If a build/upgrade timer is running, the ISO timestamp at which it
   * completes. `null` when idle. The server is the sole authority on whether
   * the timer has elapsed.
   */
  upgradeCompleteAt: string | null;
  /** Full hit points at the current level (used to render health bars). */
  hitpoints: number;
}
