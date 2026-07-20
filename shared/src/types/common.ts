/**
 * Primitive, cross-cutting types used throughout the game domain.
 * Kept dependency-free so both the browser and Node can import them.
 */

/** A branded string id helper — purely a compile-time aid, erased at runtime. */
export type Id<Brand extends string> = string & { readonly __brand: Brand };

export type UserId = Id<'User'>;
export type IsleId = Id<'Isle'>;
export type BuildingId = Id<'Building'>;
export type BattleId = Id<'Battle'>;

/** Integer tile coordinate on the isle grid (top-left origin). */
export interface Tile {
  x: number;
  y: number;
}

/** Continuous 2D position (used by the combat simulation, in tile units). */
export interface Vec2 {
  x: number;
  y: number;
}

/** The two economy resources of Aether Isle. */
export enum ResourceType {
  Gold = 'GOLD',
  Aether = 'AETHER',
}

/** A pair of resource amounts — the shape used for costs, loot and balances. */
export interface ResourceBundle {
  gold: number;
  aether: number;
}

export const emptyBundle = (): ResourceBundle => ({ gold: 0, aether: 0 });

/** Utility: euclidean distance between two continuous points. */
export function distance(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Utility: squared distance (cheaper — avoids the sqrt when only comparing). */
export function distanceSq(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

/** Clamp a number into the inclusive [min, max] range. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
