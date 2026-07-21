import { Texture } from 'pixi.js';
import { BuildingType, TroopType } from '@aether/shared';

/**
 * Hand-authored isometric vector art.
 *
 * Every building and troop is drawn here as an SVG string, then rasterized to a
 * crisp Pixi texture (at 2× for retina). All footprints in the game are square
 * (1×1, 3×3, 4×4), which keeps the isometric maths symmetric: a building's
 * ground diamond is centered horizontally, so a sprite just needs to be placed
 * at `worldTopCorner − (width/2, rise)`.
 */

const TW = 64; // tile width  (matches iso.ts TILE_W)
const TH = 32; // tile height (matches iso.ts TILE_H)

/** Placement + art metadata for one building sprite. */
export interface Sprite {
  svg: string;
  width: number;
  height: number;
  /** Distance from the sprite's top edge down to the footprint diamond's top corner. */
  rise: number;
}

const pts = (...p: [number, number][]): string => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

function linear(id: string, from: string, to: string, vertical = true): string {
  const coords = vertical ? 'x1="0" y1="0" x2="0" y2="1"' : 'x1="0" y1="0" x2="1" y2="0"';
  return `<linearGradient id="${id}" ${coords}><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
}

/**
 * Draw the three visible faces of an isometric prism of `s`×`s` tiles and a
 * pixel body height `bodyH`, offset down by `headroom` (space for toppers).
 * Colours reference gradient ids `topG` / `leftG` / `rightG`.
 */
function prism(s: number, bodyH: number, headroom: number, stroke = '#0b1020'): string {
  const Wd = TW * s;
  const Hd = TH * s;
  const oy = headroom;
  const T: [number, number] = [Wd / 2, oy];
  const R: [number, number] = [Wd, oy + Hd / 2];
  const B: [number, number] = [Wd / 2, oy + Hd];
  const L: [number, number] = [0, oy + Hd / 2];
  const Bb: [number, number] = [Wd / 2, oy + Hd + bodyH];
  const Rb: [number, number] = [Wd, oy + Hd / 2 + bodyH];
  const Lb: [number, number] = [0, oy + Hd / 2 + bodyH];
  return `
    <polygon points="${pts(L, B, Bb, Lb)}" fill="url(#leftG)"/>
    <polygon points="${pts(B, R, Rb, Bb)}" fill="url(#rightG)"/>
    <polygon points="${pts(T, R, B, L)}" fill="url(#topG)" stroke="${stroke}" stroke-opacity="0.35" stroke-width="1.5"/>
  `;
}

/** Wrap body markup into a full SVG document of the given size. */
function doc(width: number, height: number, defs: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${defs}${body}</svg>`;
}

// --- Per-building art -------------------------------------------------------

function coreSVG(): Sprite {
  const s = 4;
  const Wd = TW * s; // 256
  const Hd = TH * s; // 128
  const headroom = 96;
  const bodyH = 30;
  const height = headroom + Hd + bodyH;
  const cx = Wd / 2;
  const topY = headroom + Hd / 2;
  const defs = `<defs>
    ${linear('topG', '#3b2f73', '#241b4d')}
    ${linear('leftG', '#1c1640', '#120d2b')}
    ${linear('rightG', '#241b52', '#170f38')}
    ${linear('crystal', '#a5f3fc', '#22d3ee')}
    ${linear('crystalDark', '#22d3ee', '#0e7490')}
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#67e8f9" stop-opacity="0.9"/><stop offset="1" stop-color="#67e8f9" stop-opacity="0"/></radialGradient>
  </defs>`;
  const base = prism(s, bodyH, headroom);
  // Glowing floating crystal above the plinth.
  const cyc = headroom + 6;
  const crystal = `
    <ellipse cx="${cx}" cy="${topY}" rx="70" ry="34" fill="url(#glow)"/>
    <polygon points="${pts([cx, cyc - 34], [cx + 26, cyc + 6], [cx, cyc + 26], [cx - 26, cyc + 6])}" fill="url(#crystal)" stroke="#ecfeff" stroke-width="1.5"/>
    <polygon points="${pts([cx, cyc - 34], [cx, cyc + 26], [cx - 26, cyc + 6])}" fill="url(#crystalDark)" opacity="0.85"/>
    <polygon points="${pts([cx - 40, topY - 4], [cx - 30, topY + 8], [cx - 40, topY + 18], [cx - 50, topY + 6])}" fill="url(#crystal)" opacity="0.9"/>
    <polygon points="${pts([cx + 42, topY - 2], [cx + 52, topY + 8], [cx + 42, topY + 18], [cx + 32, topY + 8])}" fill="url(#crystal)" opacity="0.85"/>
    <circle cx="${cx}" cy="${topY + 40}" r="6" fill="#a5f3fc"/>
    <path d="M ${cx - 60} ${topY + 30} L ${cx} ${topY + 52} L ${cx + 60} ${topY + 30}" fill="none" stroke="#67e8f9" stroke-width="2" opacity="0.5"/>
  `;
  return { svg: doc(Wd, height, defs, base + crystal), width: Wd, height, rise: headroom + bodyH };
}

/** Generic square building: prism + a themed roof/topper + an icon plate. */
function themedSVG(opts: {
  s: number;
  bodyH: number;
  headroom: number;
  top: string;
  topTo: string;
  left: string;
  right: string;
  topper: (cx: number, topY: number, Wd: number) => string;
  accent?: string;
}): Sprite {
  const { s, bodyH, headroom, top, topTo, left, right, topper } = opts;
  const Wd = TW * s;
  const Hd = TH * s;
  const height = headroom + Hd + bodyH;
  const cx = Wd / 2;
  const topY = headroom + Hd / 2;
  const defs = `<defs>
    ${linear('topG', top, topTo)}
    ${linear('leftG', left, shade(left, 0.7))}
    ${linear('rightG', right, shade(right, 0.82))}
  </defs>`;
  return {
    svg: doc(Wd, height, defs, prism(s, bodyH, headroom) + topper(cx, topY, Wd)),
    width: Wd,
    height,
    rise: headroom + bodyH,
  };
}

/** Darken a hex colour by a factor (0..1). */
function shade(hex: string, f: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.floor(((n >> 16) & 255) * f);
  const g = Math.floor(((n >> 8) & 255) * f);
  const b = Math.floor((n & 255) * f);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function goldMineSVG(): Sprite {
  return themedSVG({
    s: 3, bodyH: 22, headroom: 34, top: '#c98b2a', topTo: '#a9701d', left: '#8a5a17', right: '#a06a1d',
    topper: (cx, topY) => `
      <g stroke="#3a2409" stroke-width="1.5">
        <rect x="${cx - 26}" y="${topY - 26}" width="18" height="18" rx="2" fill="#6b4a17"/>
        <polygon points="${pts([cx - 30, topY - 26], [cx - 4, topY - 26], [cx - 8, topY - 34], [cx - 26, topY - 34])}" fill="#7c5620"/>
      </g>
      <circle cx="${cx + 14}" cy="${topY - 6}" r="9" fill="#fcd34d" stroke="#b45309" stroke-width="1.5"/>
      <circle cx="${cx + 22}" cy="${topY + 2}" r="6" fill="#fbbf24" stroke="#b45309" stroke-width="1"/>
      <circle cx="${cx + 6}" cy="${topY + 4}" r="5" fill="#fde68a" stroke="#b45309" stroke-width="1"/>
    `,
  });
}

function aetherCollectorSVG(): Sprite {
  return themedSVG({
    s: 3, bodyH: 22, headroom: 40, top: '#0e7490', topTo: '#0c5e77', left: '#0a4a5e', right: '#0c5e77',
    topper: (cx, topY) => `
      <defs><radialGradient id="orb" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#cffafe"/><stop offset="1" stop-color="#06b6d4"/></radialGradient></defs>
      <ellipse cx="${cx}" cy="${topY - 4}" rx="40" ry="18" fill="#67e8f9" opacity="0.25"/>
      <path d="M ${cx - 20} ${topY} Q ${cx} ${topY - 46} ${cx + 20} ${topY}" fill="none" stroke="#155e75" stroke-width="3"/>
      <circle cx="${cx}" cy="${topY - 26}" r="13" fill="url(#orb)" stroke="#ecfeff" stroke-width="1.5"/>
      <circle cx="${cx}" cy="${topY - 26}" r="4" fill="#ffffff" opacity="0.9"/>
    `,
  });
}

function vaultSVG(gold: boolean): Sprite {
  const top = gold ? '#b45309' : '#155e75';
  const topTo = gold ? '#92400e' : '#0e4a5e';
  const gem = gold ? '#fcd34d' : '#67e8f9';
  return themedSVG({
    s: 3, bodyH: 26, headroom: 30, top, topTo, left: shade(top, 0.7), right: shade(top, 0.85),
    topper: (cx, topY) => `
      <rect x="${cx - 22}" y="${topY - 24}" width="44" height="26" rx="4" fill="${shade(top, 0.9)}" stroke="#1f1405" stroke-width="1.5"/>
      <rect x="${cx - 22}" y="${topY - 24}" width="44" height="9" rx="4" fill="${shade(top, 1.1)}"/>
      <circle cx="${cx}" cy="${topY - 8}" r="5" fill="${gem}" stroke="#1f1405" stroke-width="1"/>
      <circle cx="${cx - 12}" cy="${topY - 2}" r="4" fill="${gem}" opacity="0.9"/>
      <circle cx="${cx + 12}" cy="${topY - 2}" r="4" fill="${gem}" opacity="0.9"/>
    `,
  });
}

function cannonSVG(): Sprite {
  return themedSVG({
    s: 3, bodyH: 20, headroom: 40, top: '#5b6472', topTo: '#454c58', left: '#363c46', right: '#454c58',
    topper: (cx, topY) => `
      <ellipse cx="${cx}" cy="${topY - 2}" rx="20" ry="10" fill="#2b3038" stroke="#1a1d22" stroke-width="1.5"/>
      <g transform="rotate(-24 ${cx} ${topY - 6})">
        <rect x="${cx - 6}" y="${topY - 30}" width="14" height="30" rx="5" fill="#20242b" stroke="#0b0d10" stroke-width="1.5"/>
        <ellipse cx="${cx + 1}" cy="${topY - 30}" rx="7" ry="3.5" fill="#0b0d10"/>
        <circle cx="${cx + 1}" cy="${topY - 6}" r="7" fill="#3b424c" stroke="#12151a" stroke-width="1.5"/>
      </g>
    `,
  });
}

function arrowTowerSVG(): Sprite {
  const s = 3;
  const Wd = TW * s;
  const Hd = TH * s;
  const headroom = 78;
  const bodyH = 20;
  const height = headroom + Hd + bodyH;
  const cx = Wd / 2;
  const topY = headroom + Hd / 2;
  const defs = `<defs>${linear('topG', '#8892a3', '#6b7382')}${linear('leftG', '#4a515c', '#363c45')}${linear('rightG', '#5b626d', '#434a54')}${linear('shaft', '#8a94a4', '#5c6472')}</defs>`;
  const shaftTop = headroom - 44;
  const body = prism(s, bodyH, headroom) + `
    <polygon points="${pts([cx - 16, topY - 4], [cx + 16, topY - 4], [cx + 12, shaftTop + 12], [cx - 12, shaftTop + 12])}" fill="url(#shaft)" stroke="#2b3038" stroke-width="1.5"/>
    <rect x="${cx - 20}" y="${shaftTop}" width="40" height="14" rx="2" fill="#6b7382" stroke="#2b3038" stroke-width="1.5"/>
    <g fill="#3b424c">
      <rect x="${cx - 20}" y="${shaftTop - 6}" width="8" height="8"/>
      <rect x="${cx - 4}" y="${shaftTop - 6}" width="8" height="8"/>
      <rect x="${cx + 12}" y="${shaftTop - 6}" width="8" height="8"/>
    </g>
    <polygon points="${pts([cx, shaftTop - 22], [cx + 12, shaftTop - 6], [cx - 12, shaftTop - 6])}" fill="#94a3b8" stroke="#2b3038" stroke-width="1.5"/>`;
  return { svg: doc(Wd, height, defs, body), width: Wd, height, rise: headroom + bodyH };
}

function armyCampSVG(): Sprite {
  return themedSVG({
    s: 4, bodyH: 16, headroom: 40, top: '#3f6b47', topTo: '#315538', left: '#26402c', right: '#315538',
    topper: (cx, topY) => `
      <g stroke="#14251a" stroke-width="1.5">
        <polygon points="${pts([cx - 34, topY + 6], [cx - 16, topY + 6], [cx - 25, topY - 22])}" fill="#d97706"/>
        <polygon points="${pts([cx + 2, topY + 8], [cx + 26, topY + 8], [cx + 14, topY - 26])}" fill="#e2e8f0"/>
        <polygon points="${pts([cx + 2, topY + 8], [cx + 14, topY + 8], [cx + 14, topY - 26])}" fill="#cbd5e1"/>
      </g>
      <line x1="${cx + 14}" y1="${topY - 26}" x2="${cx + 14}" y2="${topY - 40}" stroke="#64748b" stroke-width="2"/>
      <polygon points="${pts([cx + 14, topY - 40], [cx + 30, topY - 36], [cx + 14, topY - 30])}" fill="#ef4444"/>
    `,
  });
}

function wallSVG(): Sprite {
  const s = 1;
  const Wd = TW * s;
  const Hd = TH * s;
  const headroom = 10;
  const bodyH = 24;
  const height = headroom + Hd + bodyH;
  const cx = Wd / 2;
  const topY = headroom + Hd / 2;
  const defs = `<defs>${linear('topG', '#7c8698', '#616a79')}${linear('leftG', '#3f4650', '#2c313a')}${linear('rightG', '#4c535e', '#373d46')}</defs>`;
  const battlement = `
    <g fill="#8b95a6" stroke="#2b3038" stroke-width="1">
      <rect x="${cx - 14}" y="${topY - 12}" width="9" height="9"/>
      <rect x="${cx + 5}" y="${topY - 12}" width="9" height="9"/>
    </g>`;
  return { svg: doc(Wd, height, defs, prism(s, bodyH, headroom) + battlement), width: Wd, height, rise: headroom + bodyH };
}

const BUILDERS: Record<BuildingType, () => Sprite> = {
  [BuildingType.AetherCore]: coreSVG,
  [BuildingType.GoldMine]: goldMineSVG,
  [BuildingType.AetherCollector]: aetherCollectorSVG,
  [BuildingType.GoldVault]: () => vaultSVG(true),
  [BuildingType.AetherVault]: () => vaultSVG(false),
  [BuildingType.Cannon]: cannonSVG,
  [BuildingType.ArrowTower]: arrowTowerSVG,
  [BuildingType.ArmyCamp]: armyCampSVG,
  [BuildingType.Wall]: wallSVG,
};

export function buildingSprite(type: BuildingType): Sprite {
  return BUILDERS[type]();
}

// --- Troop art --------------------------------------------------------------

/** A troop icon is a ~28px circle-ish creature drawn top-down-ish. */
export function troopSVG(type: TroopType): string {
  const size = 34;
  const c = size / 2;
  const wrap = (body: string, defs = '') =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${defs}${body}</svg>`;

  switch (type) {
    case TroopType.Militia:
      return wrap(`
        <ellipse cx="${c}" cy="${c + 6}" rx="8" ry="4" fill="#000" opacity="0.25"/>
        <circle cx="${c}" cy="${c}" r="8" fill="#fca5a5" stroke="#7f1d1d" stroke-width="1.5"/>
        <rect x="${c + 5}" y="${c - 12}" width="2.5" height="16" rx="1" fill="#e2e8f0" stroke="#475569" stroke-width="0.5"/>
        <circle cx="${c}" cy="${c}" r="3" fill="#7f1d1d"/>`);
    case TroopType.Skyraider:
      return wrap(`
        <ellipse cx="${c}" cy="${c + 7}" rx="7" ry="3" fill="#000" opacity="0.2"/>
        <path d="M ${c - 12} ${c} Q ${c} ${c - 8} ${c - 2} ${c - 2} Z" fill="#bfdbfe"/>
        <path d="M ${c + 12} ${c} Q ${c} ${c - 8} ${c + 2} ${c - 2} Z" fill="#bfdbfe"/>
        <circle cx="${c}" cy="${c}" r="7" fill="#60a5fa" stroke="#1e3a8a" stroke-width="1.5"/>
        <circle cx="${c}" cy="${c}" r="2.5" fill="#dbeafe"/>`);
    case TroopType.Golem:
      return wrap(`
        <ellipse cx="${c}" cy="${c + 8}" rx="10" ry="4" fill="#000" opacity="0.3"/>
        <rect x="${c - 9}" y="${c - 8}" width="18" height="18" rx="4" fill="#a8a29e" stroke="#44403c" stroke-width="2"/>
        <rect x="${c - 5}" y="${c - 4}" width="4" height="4" fill="#67e8f9"/>
        <rect x="${c + 1}" y="${c - 4}" width="4" height="4" fill="#67e8f9"/>
        <line x1="${c - 9}" y1="${c + 2}" x2="${c + 9}" y2="${c + 2}" stroke="#44403c" stroke-width="1"/>`);
    case TroopType.Bomber:
      return wrap(`
        <ellipse cx="${c}" cy="${c + 7}" rx="8" ry="4" fill="#000" opacity="0.25"/>
        <circle cx="${c}" cy="${c + 1}" r="8" fill="#fdba74" stroke="#7c2d12" stroke-width="1.5"/>
        <circle cx="${c}" cy="${c - 9}" r="3" fill="#1c1917"/>
        <path d="M ${c} ${c - 12} q 4 -3 6 1" fill="none" stroke="#f59e0b" stroke-width="1.5"/>
        <circle cx="${c + 6}" cy="${c - 12}" r="1.6" fill="#fbbf24"/>`);
    default:
      return wrap(`<circle cx="${c}" cy="${c}" r="8" fill="#e2e8f0"/>`);
  }
}

// --- Rasterization ----------------------------------------------------------

const textureCache = new Map<string, Texture>();

/** Rasterize an SVG string into a cached Pixi texture (2× for crispness). */
export async function svgToTexture(key: string, svg: string): Promise<Texture> {
  const cached = textureCache.get(key);
  if (cached) return cached;

  const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const img = new Image();
  img.decoding = 'async';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`Failed to rasterize SVG: ${key}`));
    img.src = encoded;
  });
  // Draw to a 2× canvas so the texture stays sharp when scaled.
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const texture = Texture.from(canvas);
  textureCache.set(key, texture);
  return texture;
}
