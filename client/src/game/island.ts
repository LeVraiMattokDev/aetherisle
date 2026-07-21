import { Graphics } from 'pixi.js';
import { GRID } from '@aether/shared';
import { footprintDiamond, tileToWorld, type Point } from './iso';

/**
 * The floating "sky isle" the base sits on, drawn as layered isometric vector
 * shapes: a lush grass plateau, a rocky cliff band, a tapering underside that
 * ends in a point, and a few hanging aether crystals. Pure Pixi Graphics so it
 * stays crisp at any zoom.
 */

type PT = Point | [number, number];

/** Flatten a mix of points/tuples into the flat number[] that Pixi.poly wants. */
const flat = (...ps: PT[]): number[] => ps.flatMap((p) => (Array.isArray(p) ? p : [p.x, p.y]));

/** The four world-space corners of the whole playfield diamond. */
function boardCorners(): { top: Point; right: Point; bottom: Point; left: Point } {
  const [top, right, bottom, left] = footprintDiamond(0, 0, GRID.WIDTH, GRID.HEIGHT);
  return { top: top!, right: right!, bottom: bottom!, left: left! };
}

export function drawIsland(g: Graphics): void {
  const { top, right, bottom, left } = boardCorners();
  const apex: Point = { x: bottom.x, y: bottom.y + 420 };
  const midL: Point = { x: left.x * 0.55, y: left.y + 150 };
  const midR: Point = { x: right.x * 0.55, y: right.y + 150 };

  // Ambient glow beneath the island.
  g.ellipse((left.x + right.x) / 2, bottom.y + 120, Math.abs(right.x) * 0.9, 260).fill({
    color: 0x22d3ee,
    alpha: 0.06,
  });

  // Underside — two rocky faces tapering to the apex.
  g.poly(flat(left, bottom, apex, midL)).fill({ color: 0x1b2436 });
  g.poly(flat(right, bottom, apex, midR)).fill({ color: 0x141c2c });
  g.poly(flat(bottom, apex, [apex.x - 60, apex.y - 120])).fill({ color: 0x0f1626, alpha: 0.6 });

  // Cliff band (soil/rock edge just under the grass).
  const band = 34;
  g.poly(flat(left, bottom, [bottom.x, bottom.y + band], [left.x, left.y + band])).fill({ color: 0x5b4636 });
  g.poly(flat(right, bottom, [bottom.x, bottom.y + band], [right.x, right.y + band])).fill({ color: 0x6b5240 });

  // Grass plateau.
  g.poly(flat(top, right, bottom, left)).fill({ color: 0x3f8a57 });
  // Lighter sunlit inset.
  const inset = 0.9;
  const cx = (top.x + bottom.x) / 2;
  const cy = (top.y + bottom.y) / 2;
  const lerp = (pt: Point): [number, number] => [cx + (pt.x - cx) * inset, cy + (pt.y - cy) * inset];
  g.poly(flat(lerp(top), lerp(right), lerp(bottom), lerp(left))).fill({ color: 0x4a9d64, alpha: 0.65 });

  // Scattered grass tone patches for texture.
  const patches: [number, number, number, number][] = [
    [cx - 260, cy - 90, 120, 46],
    [cx + 220, cy + 40, 150, 60],
    [cx - 40, cy + 150, 180, 64],
    [cx + 60, cy - 160, 110, 44],
    [cx - 320, cy + 120, 90, 38],
  ];
  for (const [ex, ey, rx, ry] of patches) {
    g.ellipse(ex, ey, rx, ry).fill({ color: 0x57ad72, alpha: 0.35 });
  }

  // Hanging aether crystals near the apex.
  const crystal = (x: number, y: number, s: number, color: number) => {
    g.poly(flat([x, y - s * 1.6], [x + s * 0.6, y], [x, y + s], [x - s * 0.6, y])).fill({ color });
  };
  crystal(apex.x - 30, apex.y - 150, 16, 0x22d3ee);
  crystal(apex.x + 40, apex.y - 90, 12, 0x38bdf8);
  crystal(apex.x - 4, apex.y - 60, 20, 0x0ea5b7);
}

/** Faint isometric grid lines, drawn on demand while placing/moving. */
export function drawGrid(g: Graphics): void {
  g.clear();
  for (let x = 0; x <= GRID.WIDTH; x++) {
    const a = tileToWorld(x, 0);
    const b = tileToWorld(x, GRID.HEIGHT);
    g.moveTo(a.x, a.y).lineTo(b.x, b.y);
  }
  for (let y = 0; y <= GRID.HEIGHT; y++) {
    const a = tileToWorld(0, y);
    const b = tileToWorld(GRID.WIDTH, y);
    g.moveTo(a.x, a.y).lineTo(b.x, b.y);
  }
  g.stroke({ width: 1, color: 0xffffff, alpha: 0.08 });
}
