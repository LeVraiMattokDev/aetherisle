import { getBuildingDef } from '../config/buildings.js';
import { GRID } from '../config/game.js';
import type { BuildingInstance } from '../types/building.js';
import type { Tile, Vec2 } from '../types/common.js';

/**
 * Pure geometry helpers for the isle grid. Deliberately free of any I/O so the
 * exact same collision rules run on the client (preview) and server (authority).
 */

/** An axis-aligned rectangle in tile space (top-left origin, size in tiles). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The rectangle a building occupies, from its type + top-left tile. */
export function footprint(building: Pick<BuildingInstance, 'type' | 'tile'>): Rect {
  const def = getBuildingDef(building.type);
  return { x: building.tile.x, y: building.tile.y, w: def.width, h: def.height };
}

/** True if the whole rectangle sits inside the playable grid. */
export function isInsideGrid(rect: Rect): boolean {
  return (
    rect.x >= 0 &&
    rect.y >= 0 &&
    rect.x + rect.w <= GRID.WIDTH &&
    rect.y + rect.h <= GRID.HEIGHT
  );
}

/** Standard AABB overlap test — two rects overlap if they intersect on both axes. */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** True if `tile` lies inside `rect`. */
export function tileInRect(tile: Tile, rect: Rect): boolean {
  return tile.x >= rect.x && tile.x < rect.x + rect.w && tile.y >= rect.y && tile.y < rect.y + rect.h;
}

/** Continuous center point of a rectangle, in tile units (used by combat). */
export function rectCenter(rect: Rect): Vec2 {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

/** Center of a placed building. */
export function buildingCenter(building: Pick<BuildingInstance, 'type' | 'tile'>): Vec2 {
  return rectCenter(footprint(building));
}

/** Every tile a rectangle covers (used for occupancy maps / rendering). */
export function rectTiles(rect: Rect): Tile[] {
  const tiles: Tile[] = [];
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      tiles.push({ x, y });
    }
  }
  return tiles;
}
