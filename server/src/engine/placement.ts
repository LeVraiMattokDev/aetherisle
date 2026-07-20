import {
  BuildingType,
  getBuildingDef,
  isInsideGrid,
  maxLevelFor,
  rectsOverlap,
  type BuildingInstance,
  type Rect,
  type Tile,
} from '@aether/shared';
import { GameRuleError } from '../utils/errors.js';

/**
 * Server-authoritative placement & progression rules for the village editor.
 * Every one of these guards runs on the backend before any DB write — the
 * client's own checks are purely cosmetic (instant feedback) and are never
 * trusted.
 */

/** The footprint rectangle for a hypothetical placement of `type` at `tile`. */
function footprintOf(type: BuildingType, tile: Tile): Rect {
  const def = getBuildingDef(type);
  return { x: tile.x, y: tile.y, w: def.width, h: def.height };
}

/** How many of `type` an isle may own at the given Aether Core level. */
export function maxAllowedCount(type: BuildingType, coreLevel: number): number {
  const def = getBuildingDef(type);
  const idx = Math.min(coreLevel, def.maxCountByCoreLevel.length) - 1;
  return def.maxCountByCoreLevel[Math.max(0, idx)] ?? 0;
}

/** Highest level `type` may reach on an isle with this core level. */
export function effectiveMaxLevel(type: BuildingType, coreLevel: number): number {
  const hardMax = maxLevelFor(type);
  // Nothing may out-level the Aether Core except the core itself.
  if (type === BuildingType.AetherCore) return hardMax;
  return Math.min(hardMax, coreLevel);
}

export interface PlacementCandidate {
  type: BuildingType;
  tile: Tile;
  /** When moving an existing building, its id — excluded from collision/count. */
  ignoreId?: string;
}

/**
 * Validate a placement or move. Throws `GameRuleError` on the first violation;
 * returns silently when the placement is legal.
 */
export function validatePlacement(
  buildings: BuildingInstance[],
  candidate: PlacementCandidate,
  coreLevel: number,
): void {
  const def = getBuildingDef(candidate.type);

  // 1) Core-level gate.
  if (coreLevel < def.minCoreLevel) {
    throw new GameRuleError(
      `${def.displayName} requires Aether Core level ${def.minCoreLevel} (you are ${coreLevel}).`,
    );
  }

  // 2) Must fit entirely inside the grid.
  const rect = footprintOf(candidate.type, candidate.tile);
  if (!Number.isInteger(candidate.tile.x) || !Number.isInteger(candidate.tile.y)) {
    throw new GameRuleError('Building tiles must be whole numbers.');
  }
  if (!isInsideGrid(rect)) {
    throw new GameRuleError('That position is off the edge of the isle.');
  }

  // 3) No overlap with any other building.
  for (const other of buildings) {
    if (other.id === candidate.ignoreId) continue;
    const otherRect = footprintOf(other.type, other.tile);
    if (rectsOverlap(rect, otherRect)) {
      throw new GameRuleError('That space is already occupied by another building.');
    }
  }

  // 4) Count limit for this type at the current core level.
  const existing = buildings.filter((b) => b.type === candidate.type && b.id !== candidate.ignoreId).length;
  const max = maxAllowedCount(candidate.type, coreLevel);
  if (existing >= max) {
    throw new GameRuleError(
      max === 0
        ? `You cannot build any ${def.displayName} yet.`
        : `You already have the maximum number of ${def.displayName} (${max}).`,
    );
  }
}

/** Guard used before starting an upgrade. Throws on any violation. */
export function validateUpgrade(building: BuildingInstance, coreLevel: number): void {
  if (building.constructing || building.upgradeCompleteAt) {
    throw new GameRuleError('This building is already busy.');
  }
  const max = effectiveMaxLevel(building.type, coreLevel);
  if (building.level >= max) {
    const def = getBuildingDef(building.type);
    throw new GameRuleError(
      building.level >= maxLevelFor(building.type)
        ? `${def.displayName} is already at its maximum level.`
        : `Upgrade your Aether Core to level ${building.level + 1} first.`,
    );
  }
}
