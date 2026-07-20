import type { Tile } from '@aether/shared';

/**
 * Isometric projection maths for the game canvas.
 *
 * We use a classic 2:1 diamond isometric grid. A tile (tx, ty) maps to a screen
 * point at the *top corner* of its diamond; buildings are drawn as raised iso
 * prisms on top of that footprint.
 */

export const TILE_W = 64; // full width of one tile diamond, in px
export const TILE_H = 32; // full height of one tile diamond, in px

export interface Point {
  x: number;
  y: number;
}

/** Tile coordinate → world-space screen point (top corner of the diamond). */
export function tileToWorld(tx: number, ty: number): Point {
  return {
    x: (tx - ty) * (TILE_W / 2),
    y: (tx + ty) * (TILE_H / 2),
  };
}

/** World-space point → fractional tile coordinate (floor for the tile index). */
export function worldToTileFloat(px: number, py: number): Point {
  const halfW = TILE_W / 2;
  const halfH = TILE_H / 2;
  return {
    x: (px / halfW + py / halfH) / 2,
    y: (py / halfH - px / halfW) / 2,
  };
}

/** World-space point → integer tile. */
export function worldToTile(px: number, py: number): Tile {
  const f = worldToTileFloat(px, py);
  return { x: Math.floor(f.x), y: Math.floor(f.y) };
}

/**
 * The four screen corners (top, right, bottom, left) of a rectangular footprint
 * of `w`×`h` tiles anchored at (tx, ty). Used to draw the diamond top face.
 */
export function footprintDiamond(tx: number, ty: number, w: number, h: number): Point[] {
  const top = tileToWorld(tx, ty);
  const right = tileToWorld(tx + w, ty);
  const bottom = tileToWorld(tx + w, ty + h);
  const left = tileToWorld(tx, ty + h);
  return [top, right, bottom, left];
}
