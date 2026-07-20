import type { BattleId, IsleId, Tile, UserId } from './common.js';

/** Attacker unit kinds. String values are persisted / sent over the wire. */
export enum TroopType {
  /** Cheap melee grunt, attacks the nearest building. */
  Militia = 'MILITIA',
  /** Flying raider — ignores walls, targets the nearest building. */
  Skyraider = 'SKYRAIDER',
  /** Tanky bruiser that soaks defensive fire. */
  Golem = 'GOLEM',
  /** Siege specialist — heavy damage, prefers walls then defenses. */
  Bomber = 'BOMBER',
}

/** What a troop likes to walk toward. */
export enum TargetPreference {
  /** Nearest building of any kind. */
  Any = 'ANY',
  /** Prefer defensive buildings, fall back to any. */
  Defenses = 'DEFENSES',
  /** Prefer walls, then defenses, then any. */
  WallsFirst = 'WALLS_FIRST',
}

/** Static tuning for a troop type. */
export interface TroopDefinition {
  type: TroopType;
  displayName: string;
  hitpoints: number;
  /** Damage per hit. */
  damage: number;
  /** Hits per second. */
  attackSpeed: number;
  /** Movement speed in tiles per second. */
  moveSpeed: number;
  /** Attack range in tiles (melee ≈ 0.75). */
  range: number;
  /** How many housing slots this troop occupies in the army. */
  housingSpace: number;
  /** Whether it can fly over walls. */
  flying: boolean;
  targetPreference: TargetPreference;
  /** Training cost. */
  cost: { gold: number; aether: number };
}

/** A single deploy command issued by the attacker. */
export interface DeploymentOrder {
  troopType: TroopType;
  /** Tile the troop spawns on (must be on the isle grid). */
  tile: Tile;
  /** Simulation tick at which it spawns (0-based). */
  spawnTick: number;
}

/**
 * The complete, self-contained plan an attacker submits to the server.
 * The server re-runs the deterministic simulation from this plan alone, so a
 * tampered client cannot fabricate a better result than the plan produces.
 */
export interface AttackPlan {
  battleId: BattleId;
  defenderIsleId: IsleId;
  orders: DeploymentOrder[];
}

/** Discrete events emitted by the simulation, used to render a replay. */
export type CombatEvent =
  | { tick: number; kind: 'spawn'; troopId: number; troopType: TroopType; x: number; y: number }
  | { tick: number; kind: 'troop_move'; troopId: number; x: number; y: number }
  | { tick: number; kind: 'troop_attack'; troopId: number; targetBuildingId: string; damage: number }
  | { tick: number; kind: 'troop_die'; troopId: number }
  | { tick: number; kind: 'building_damage'; buildingId: string; damage: number; hpLeft: number }
  | { tick: number; kind: 'building_destroyed'; buildingId: string }
  | { tick: number; kind: 'defense_attack'; buildingId: string; troopId: number; damage: number };

/** The authoritative outcome of a battle. */
export interface BattleResult {
  battleId: BattleId;
  /** 0..3 stars earned. */
  stars: number;
  /** 0..100, percentage of (non-wall) buildings destroyed. */
  destructionPercent: number;
  /** Whether the Aether Core was destroyed. */
  coreDestroyed: boolean;
  /** Resources transferred to the attacker. */
  loot: { gold: number; aether: number };
  /** Signed trophy change for the attacker (defender receives the inverse). */
  trophyDelta: number;
  /** Total simulated ticks. */
  durationTicks: number;
}

/** Persisted, human-facing summary of a past battle. */
export interface BattleLogEntry {
  id: BattleId;
  attackerId: UserId;
  attackerName: string;
  defenderId: UserId;
  defenderName: string;
  stars: number;
  destructionPercent: number;
  lootGold: number;
  lootAether: number;
  attackerTrophyDelta: number;
  createdAt: string; // ISO-8601
}
