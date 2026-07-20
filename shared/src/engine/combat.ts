import { getBuildingDef, getLevelStats } from '../config/buildings.js';
import { COMBAT } from '../config/game.js';
import { getTroopDef } from '../config/troops.js';
import { BuildingCategory, BuildingType, type BuildingInstance } from '../types/building.js';
import { clamp, distance, type BattleId, type Vec2 } from '../types/common.js';
import {
  TargetPreference,
  type BattleResult,
  type CombatEvent,
  type DeploymentOrder,
  type TroopType,
} from '../types/battle.js';
import { buildingCenter, footprint } from './grid.js';

/**
 * Deterministic combat simulation.
 *
 * The exact same code runs in two places:
 *   • on the SERVER, as the sole authority that decides stars / loot / trophies
 *     from the attacker's submitted plan — a tampered client cannot invent a
 *     better outcome, because the server recomputes it from the plan alone; and
 *   • on the CLIENT, purely to animate the replay frame-by-frame.
 *
 * Because there is zero randomness and a fixed timestep, both sides always
 * arrive at byte-identical results.
 */

/** Everything the simulation needs, independent of DB or network shapes. */
export interface SimulationInput {
  battleId: string;
  /** The defender's layout (buildings with their current levels). */
  buildings: BuildingInstance[];
  /** The attacker's deployment plan. */
  orders: DeploymentOrder[];
  /** Resources the attacker can win, already capped by the server. */
  availableLoot: { gold: number; aether: number };
  attackerTrophies: number;
  defenderTrophies: number;
}

/** Live per-building state during the sim (also read by the renderer). */
export interface SimBuilding {
  id: string;
  type: BuildingType;
  category: BuildingCategory;
  center: Vec2;
  /** Half of the larger footprint dimension — treated as the building radius. */
  radius: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  // Defense-only:
  isDefense: boolean;
  damage: number;
  range: number;
  /** Ticks between shots. */
  reloadTicks: number;
  /** Ticks remaining until this defense can fire again. */
  cooldown: number;
  canTargetFlying: boolean;
}

/** Live per-troop state during the sim (also read by the renderer). */
export interface SimTroop {
  id: number;
  type: TroopType;
  pos: Vec2;
  hp: number;
  maxHp: number;
  spawnTick: number;
  spawned: boolean;
  alive: boolean;
  moveSpeed: number;
  damage: number;
  range: number;
  reloadTicks: number;
  cooldown: number;
  flying: boolean;
  preference: TargetPreference;
  targetId: string | null;
}

const DT = COMBAT.TICK_SECONDS;

/** Build the mutable simulation state for a building from its instance. */
function initBuilding(b: BuildingInstance): SimBuilding {
  const def = getBuildingDef(b.type);
  const stats = getLevelStats(b.type, b.level);
  const rect = footprint(b);
  const isDefense = def.category === BuildingCategory.Defense;
  return {
    id: b.id,
    type: b.type,
    category: def.category,
    center: buildingCenter(b),
    radius: Math.max(rect.w, rect.h) / 2,
    hp: stats.hitpoints,
    maxHp: stats.hitpoints,
    destroyed: false,
    isDefense,
    damage: stats.damage ?? 0,
    range: stats.range ?? 0,
    reloadTicks: isDefense && stats.attackSpeed ? Math.max(1, Math.round(1 / (stats.attackSpeed * DT))) : 0,
    cooldown: 0,
    // Only the Arrow Tower can shoot flying units in the MVP.
    canTargetFlying: b.type === BuildingType.ArrowTower,
  };
}

/** Build the mutable simulation state for a troop from a deployment order. */
function initTroop(id: number, order: DeploymentOrder): SimTroop {
  const def = getTroopDef(order.troopType);
  return {
    id,
    type: order.troopType,
    // Spawn at the tile center.
    pos: { x: order.tile.x + 0.5, y: order.tile.y + 0.5 },
    hp: def.hitpoints,
    maxHp: def.hitpoints,
    spawnTick: order.spawnTick,
    spawned: false,
    alive: true,
    moveSpeed: def.moveSpeed,
    damage: def.damage,
    range: def.range,
    reloadTicks: Math.max(1, Math.round(1 / (def.attackSpeed * DT))),
    cooldown: 0,
    flying: def.flying,
    preference: def.targetPreference,
    targetId: null,
  };
}

/**
 * A stateful, steppable battle. Call `step()` once per tick (the client drives
 * this from its render loop); read `troops`/`buildings` to draw the frame.
 */
export class Simulation {
  readonly buildings: SimBuilding[];
  readonly troops: SimTroop[];
  tick = 0;
  private readonly input: SimulationInput;
  private readonly buildingById = new Map<string, SimBuilding>();

  constructor(input: SimulationInput) {
    this.input = input;
    this.buildings = input.buildings.map(initBuilding);
    for (const b of this.buildings) this.buildingById.set(b.id, b);
    // Stable, deterministic troop ids assigned by spawn order then position.
    const ordered = [...input.orders].sort(
      (a, b) => a.spawnTick - b.spawnTick || a.tile.y - b.tile.y || a.tile.x - b.tile.x,
    );
    this.troops = ordered.map((order, i) => initTroop(i, order));
  }

  /** All non-wall buildings still standing. */
  private get standingNonWall(): number {
    return this.buildings.filter((b) => b.category !== BuildingCategory.Wall && !b.destroyed).length;
  }

  private get totalNonWall(): number {
    return this.buildings.filter((b) => b.category !== BuildingCategory.Wall).length;
  }

  private get pendingSpawns(): number {
    return this.troops.filter((t) => !t.spawned && t.spawnTick > this.tick).length;
  }

  /** The battle ends when the base is razed, the army is spent, or time runs out. */
  get finished(): boolean {
    const noBuildingsLeft = this.buildings.every(
      (b) => b.category === BuildingCategory.Wall || b.destroyed,
    );
    const noTroopsLeft = this.troops.every((t) => !t.alive && t.spawned) && this.pendingSpawns === 0;
    return noBuildingsLeft || noTroopsLeft || this.tick >= COMBAT.MAX_TICKS;
  }

  /**
   * Advance the world by exactly one tick and return the events produced.
   * Order of operations is fixed for determinism: spawn → troops act → defenses
   * act → cool down.
   */
  step(): CombatEvent[] {
    const events: CombatEvent[] = [];
    if (this.finished) return events;

    // 1) Spawn any troops whose time has come.
    for (const t of this.troops) {
      if (!t.spawned && t.spawnTick <= this.tick) {
        t.spawned = true;
        events.push({ tick: this.tick, kind: 'spawn', troopId: t.id, troopType: t.type, x: t.pos.x, y: t.pos.y });
      }
    }

    // 2) Troops move toward and attack their targets.
    for (const t of this.troops) {
      if (!t.alive || !t.spawned) continue;
      const target = this.resolveTarget(t);
      if (!target) continue;
      t.targetId = target.id;

      const distCenter = distance(t.pos, target.center);
      const reach = target.radius + t.range;
      if (distCenter <= reach + 1e-6) {
        // In range — attack if reloaded.
        if (t.cooldown <= 0) {
          target.hp -= t.damage;
          t.cooldown = t.reloadTicks;
          events.push({ tick: this.tick, kind: 'troop_attack', troopId: t.id, targetBuildingId: target.id, damage: t.damage });
          if (target.hp <= 0) {
            target.hp = 0;
            target.destroyed = true;
            events.push({ tick: this.tick, kind: 'building_destroyed', buildingId: target.id });
          } else {
            events.push({ tick: this.tick, kind: 'building_damage', buildingId: target.id, damage: t.damage, hpLeft: target.hp });
          }
        }
      } else {
        // Move toward the target, stopping just inside range (no overshoot).
        const step = Math.min(t.moveSpeed * DT, distCenter - reach);
        const dirX = (target.center.x - t.pos.x) / distCenter;
        const dirY = (target.center.y - t.pos.y) / distCenter;
        t.pos = { x: t.pos.x + dirX * step, y: t.pos.y + dirY * step };
        events.push({ tick: this.tick, kind: 'troop_move', troopId: t.id, x: t.pos.x, y: t.pos.y });
      }
    }

    // 3) Defenses fire at the nearest valid troop in range.
    for (const b of this.buildings) {
      if (b.destroyed || !b.isDefense) continue;
      if (b.cooldown > 0) continue;
      const victim = this.nearestTroopInRange(b);
      if (!victim) continue;
      victim.hp -= b.damage;
      b.cooldown = b.reloadTicks;
      events.push({ tick: this.tick, kind: 'defense_attack', buildingId: b.id, troopId: victim.id, damage: b.damage });
      if (victim.hp <= 0) {
        victim.hp = 0;
        victim.alive = false;
        events.push({ tick: this.tick, kind: 'troop_die', troopId: victim.id });
      }
    }

    // 4) Cool everything down and advance time.
    for (const t of this.troops) if (t.cooldown > 0) t.cooldown -= 1;
    for (const b of this.buildings) if (b.cooldown > 0) b.cooldown -= 1;
    this.tick += 1;

    return events;
  }

  /** Pick a troop's current target following its preference, with a wall fallback. */
  private resolveTarget(t: SimTroop): SimBuilding | null {
    const alive = this.buildings.filter((b) => !b.destroyed);
    if (alive.length === 0) return null;

    const nonWall = alive.filter((b) => b.category !== BuildingCategory.Wall);
    const walls = alive.filter((b) => b.category === BuildingCategory.Wall);
    const defenses = alive.filter((b) => b.isDefense);

    let pool: SimBuilding[];
    switch (t.preference) {
      case TargetPreference.Defenses:
        pool = defenses.length > 0 ? defenses : nonWall;
        break;
      case TargetPreference.WallsFirst:
        pool = walls.length > 0 ? walls : nonWall;
        break;
      case TargetPreference.Any:
      default:
        pool = nonWall;
        break;
    }
    // If the preferred pool is empty (e.g. only walls remain), fall back to walls
    // so the battle can always resolve instead of stalling.
    if (pool.length === 0) pool = alive;
    return this.nearestBuilding(t.pos, pool);
  }

  /** Nearest building to a point, id-tiebroken for determinism. */
  private nearestBuilding(from: Vec2, pool: SimBuilding[]): SimBuilding | null {
    let best: SimBuilding | null = null;
    let bestD = Infinity;
    for (const b of pool) {
      const d = distance(from, b.center) - b.radius;
      if (d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && best && b.id < best.id)) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  /** Nearest living troop within a defense's range (respecting flying). */
  private nearestTroopInRange(b: SimBuilding): SimTroop | null {
    let best: SimTroop | null = null;
    let bestD = Infinity;
    for (const t of this.troops) {
      if (!t.alive || !t.spawned) continue;
      if (t.flying && !b.canTargetFlying) continue;
      const d = distance(b.center, t.pos);
      if (d > b.range) continue;
      if (d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && best && t.id < best.id)) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  /** Compute the authoritative outcome from the current world state. */
  result(): BattleResult {
    const total = this.totalNonWall;
    const destroyed = total - this.standingNonWall;
    const destructionPercent = total === 0 ? 100 : Math.round((destroyed / total) * 100);

    const core = this.buildings.find((b) => b.category === BuildingCategory.Core);
    const coreDestroyed = core ? core.destroyed : false;

    let stars = 0;
    if (destructionPercent >= 50) stars += 1;
    if (coreDestroyed) stars += 1;
    if (destructionPercent >= 100) stars += 1;
    stars = clamp(stars, 0, 3);

    const loot = {
      gold: Math.floor((this.input.availableLoot.gold * destructionPercent) / 100),
      aether: Math.floor((this.input.availableLoot.aether * destructionPercent) / 100),
    };

    const trophyDelta = computeTrophyDelta(this.input.attackerTrophies, this.input.defenderTrophies, stars);

    return {
      battleId: this.input.battleId as BattleId,
      stars,
      destructionPercent,
      coreDestroyed,
      loot,
      trophyDelta,
      durationTicks: this.tick,
    };
  }
}

/**
 * Elo-style trophy exchange. The attacker's expected "score" comes from the
 * trophy gap; actual score is stars/3. Positive delta on over-performing.
 */
export function computeTrophyDelta(attackerTrophies: number, defenderTrophies: number, stars: number): number {
  const K = 40;
  const expected = 1 / (1 + Math.pow(10, (defenderTrophies - attackerTrophies) / 400));
  const score = stars / 3;
  let delta = Math.round(K * (score - expected));
  // Guarantee a meaningful swing: a successful raid always gains at least 1,
  // a total failure always costs at least 1.
  if (stars > 0 && delta < 1) delta = 1;
  if (stars === 0 && delta > -1) delta = -1;
  return clamp(delta, -K, K);
}

/**
 * Convenience for the SERVER: run the whole battle to completion in one call.
 * Pass `recordEvents: true` to also capture the full replay stream (the server
 * usually does not need it, so it defaults to off for speed).
 */
export function runSimulation(
  input: SimulationInput,
  recordEvents = false,
): { result: BattleResult; events: CombatEvent[] } {
  const sim = new Simulation(input);
  const events: CombatEvent[] = [];
  while (!sim.finished) {
    const tickEvents = sim.step();
    if (recordEvents) events.push(...tickEvents);
  }
  return { result: sim.result(), events };
}
