/**
 * Global game constants. Anything a designer would want to tweak lives here so
 * the client and server never disagree on the rules of the world.
 */

export const GRID = {
  /** Playable isle is WIDTH x HEIGHT tiles. */
  WIDTH: 40,
  HEIGHT: 40,
  /** Pixel size of a tile edge, used by the isometric projection on the client. */
  TILE_PX: 32,
} as const;

export const COMBAT = {
  /** Fixed simulation timestep in seconds. Determinism depends on this. */
  TICK_SECONDS: 0.1,
  /** Hard cap so a battle can never run forever. 180s / 0.1s = 1800 ticks. */
  MAX_TICKS: 1800,
  /** Fraction of a defender's stored resources that can ever be looted. */
  LOOT_FRACTION: 0.5,
} as const;

export const ECONOMY = {
  /** Base storage every isle has before any vault is built. */
  BASE_GOLD_CAPACITY: 2000,
  BASE_AETHER_CAPACITY: 2000,
  /** Starting resources granted to a brand-new isle. */
  STARTING_GOLD: 1500,
  STARTING_AETHER: 1500,
  /** Starting trophies for a new player. */
  STARTING_TROPHIES: 100,
  /** Army housing every isle has before any Army Camp is built. */
  BASE_HOUSING: 10,
} as const;

export const MATCHMAKING = {
  /** Initial +/- trophy band when searching for an opponent. */
  BASE_TROPHY_RANGE: 150,
  /** The band widens by this much each retry until an opponent is found. */
  TROPHY_RANGE_STEP: 150,
  MAX_TROPHY_RANGE: 2000,
  /** Seconds a defender is shielded / not re-servable after being raided. */
  RECENT_OPPONENT_COOLDOWN_SEC: 120,
} as const;

/** The highest Aether Core level the MVP ships with. */
export const MAX_CORE_LEVEL = 5;
