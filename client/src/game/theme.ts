import { BuildingType, TroopType } from '@aether/shared';

/** Visual style for an isometric building prism. */
export interface BuildingStyle {
  /** Top face colour. */
  top: number;
  /** Side face colour (drawn darker for depth). */
  side: number;
  /** Prism height in px. */
  height: number;
  /** Short glyph rendered on the roof. */
  glyph: string;
}

const darker = (hex: number, factor = 0.65): number => {
  const r = Math.floor(((hex >> 16) & 0xff) * factor);
  const g = Math.floor(((hex >> 8) & 0xff) * factor);
  const b = Math.floor((hex & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
};

const style = (top: number, height: number, glyph: string): BuildingStyle => ({
  top,
  side: darker(top),
  height,
  glyph,
});

export const BUILDING_STYLES: Record<BuildingType, BuildingStyle> = {
  [BuildingType.AetherCore]: style(0x7c3aed, 64, '✦'),
  [BuildingType.GoldMine]: style(0xf59e0b, 30, '⛏'),
  [BuildingType.AetherCollector]: style(0x22d3ee, 30, '❈'),
  [BuildingType.GoldVault]: style(0xca8a04, 34, '⛃'),
  [BuildingType.AetherVault]: style(0x0891b2, 34, '⬡'),
  [BuildingType.Cannon]: style(0x64748b, 26, '◎'),
  [BuildingType.ArrowTower]: style(0x94a3b8, 48, '➹'),
  [BuildingType.ArmyCamp]: style(0x16a34a, 20, '⚑'),
  [BuildingType.Wall]: style(0x475569, 18, ''),
};

/** Troop marker colours for the combat replay. */
export const TROOP_COLORS: Record<TroopType, number> = {
  [TroopType.Militia]: 0xfca5a5,
  [TroopType.Skyraider]: 0x93c5fd,
  [TroopType.Golem]: 0xd6d3d1,
  [TroopType.Bomber]: 0xfdba74,
};

export const GROUND = {
  tileLight: 0x1a2647,
  tileDark: 0x151f3a,
  gridLine: 0x2a3a63,
  outOfBounds: 0x0b1020,
};

export const PREVIEW = {
  valid: 0x34d399,
  invalid: 0xf87171,
  selected: 0xfde68a,
};
