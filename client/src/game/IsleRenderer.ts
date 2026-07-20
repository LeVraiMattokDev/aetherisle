import { Application, Container, Graphics, Text } from 'pixi.js';
import {
  footprint,
  getBuildingDef,
  GRID,
  isInsideGrid,
  rectsOverlap,
  type BuildingInstance,
  type BuildingType,
  type Tile,
} from '@aether/shared';
import { footprintDiamond, tileToWorld, worldToTile, type Point } from './iso';
import { BUILDING_STYLES, GROUND, PREVIEW } from './theme';

/**
 * The village-editor canvas.
 *
 * A self-contained Pixi.js Application that draws the isometric isle, renders
 * every building as a raised prism, and handles pan/zoom plus pointer picking.
 * It is deliberately UI-framework-agnostic: React mounts it, feeds it state via
 * `setBuildings`/`setMode`, and receives intent back through callbacks. All game
 * *rules* still live server-side — this layer only previews and reports intent.
 */

export type IsleRenderMode =
  | { kind: 'idle' }
  | { kind: 'placing'; type: BuildingType }
  | { kind: 'selected'; id: string }
  | { kind: 'moving'; id: string; type: BuildingType }
  /** Battle planning: every click reports its tile so a troop can be deployed. */
  | { kind: 'deploy' };

export interface IsleRendererCallbacks {
  onBuildingClick?: (buildingId: string) => void;
  onGroundClick?: (tile: Tile) => void;
  onPlaceAt?: (tile: Tile) => void;
  onMoveTo?: (buildingId: string, tile: Tile) => void;
  onDeployAt?: (tile: Tile) => void;
}

/** A troop-deployment marker drawn during battle planning. */
export interface DeployMarker {
  tile: Tile;
  color: number;
}

const MIN_SCALE = 0.35;
const MAX_SCALE = 1.7;
const CLICK_THRESHOLD = 6; // px of movement below which a drag counts as a click

/** Even–odd ray-casting point-in-polygon test. */
function pointInPolygon(pt: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    const intersect =
      a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

export class IsleRenderer {
  private app = new Application();
  private world = new Container();
  private groundLayer = new Graphics();
  private buildingsLayer = new Container();
  private overlay = new Graphics();
  private markers = new Graphics();

  private buildings: BuildingInstance[] = [];
  private mode: IsleRenderMode = { kind: 'idle' };
  private hoverTile: Tile | null = null;

  // Pan/drag bookkeeping.
  private pointerDown = false;
  private dragStart: Point = { x: 0, y: 0 };
  private worldStart: Point = { x: 0, y: 0 };
  private dragDistance = 0;

  private wheelHandler?: (e: WheelEvent) => void;

  constructor(private readonly callbacks: IsleRendererCallbacks = {}) {}

  /** Boot the Pixi app and attach its canvas to `container`. */
  async mount(container: HTMLDivElement): Promise<void> {
    await this.app.init({
      background: GROUND.outOfBounds,
      antialias: true,
      resizeTo: container,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    container.appendChild(this.app.canvas);

    this.world.addChild(this.groundLayer, this.buildingsLayer, this.overlay, this.markers);
    this.app.stage.addChild(this.world);

    this.drawGround();
    this.centerOnBoard();

    this.app.stage.eventMode = 'static';
    this.app.stage.hitArea = this.app.screen;
    this.app.stage.on('pointerdown', this.onPointerDown);
    this.app.stage.on('pointermove', this.onPointerMove);
    this.app.stage.on('pointerup', this.onPointerUp);
    this.app.stage.on('pointerupoutside', () => (this.pointerDown = false));

    this.wheelHandler = (e) => this.onWheel(e);
    this.app.canvas.addEventListener('wheel', this.wheelHandler, { passive: false });
    this.app.renderer.on('resize', () => (this.app.stage.hitArea = this.app.screen));
  }

  setBuildings(buildings: BuildingInstance[]): void {
    this.buildings = buildings;
    this.drawBuildings();
  }

  setMode(mode: IsleRenderMode): void {
    this.mode = mode;
    this.drawBuildings(); // refresh selection outline
    this.drawOverlay();
  }

  /** Draw the pending troop-deployment markers (battle planning). */
  setDeployMarkers(markers: DeployMarker[]): void {
    const g = this.markers;
    g.clear();
    for (const m of markers) {
      const p = tileToWorld(m.tile.x + 0.5, m.tile.y + 0.5);
      g.circle(p.x, p.y, 5)
        .fill({ color: m.color })
        .stroke({ width: 1.5, color: 0x0b1020 });
    }
  }

  destroy(): void {
    if (this.wheelHandler) this.app.canvas.removeEventListener('wheel', this.wheelHandler);
    this.app.destroy(true, { children: true });
  }

  // --- Camera --------------------------------------------------------------

  private centerOnBoard(): void {
    this.world.scale.set(0.7);
    const center = tileToWorld(GRID.WIDTH / 2, GRID.HEIGHT / 2);
    this.world.position.set(
      this.app.screen.width / 2 - center.x * this.world.scale.x,
      this.app.screen.height / 2 - center.y * this.world.scale.y,
    );
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, this.world.scale.x * factor));
    const before = this.world.toLocal({ x: e.offsetX, y: e.offsetY });
    this.world.scale.set(next);
    const after = this.world.toGlobal(before);
    this.world.position.x += e.offsetX - after.x;
    this.world.position.y += e.offsetY - after.y;
  }

  // --- Pointer -------------------------------------------------------------

  private onPointerDown = (e: { global: Point }): void => {
    this.pointerDown = true;
    this.dragDistance = 0;
    this.dragStart = { x: e.global.x, y: e.global.y };
    this.worldStart = { x: this.world.position.x, y: this.world.position.y };
  };

  private onPointerMove = (e: { global: Point }): void => {
    if (this.pointerDown) {
      const dx = e.global.x - this.dragStart.x;
      const dy = e.global.y - this.dragStart.y;
      this.dragDistance = Math.hypot(dx, dy);
      if (this.dragDistance > CLICK_THRESHOLD) {
        this.world.position.set(this.worldStart.x + dx, this.worldStart.y + dy);
      }
    }
    const local = this.world.toLocal(e.global);
    this.hoverTile = worldToTile(local.x, local.y);
    this.drawOverlay();
  };

  private onPointerUp = (e: { global: Point }): void => {
    const wasDrag = this.dragDistance > CLICK_THRESHOLD;
    this.pointerDown = false;
    if (wasDrag) return; // panning, not a click
    const local = this.world.toLocal(e.global);
    this.handleClick(worldToTile(local.x, local.y), local);
  };

  private handleClick(tile: Tile, local: Point): void {
    if (this.mode.kind === 'placing') {
      this.callbacks.onPlaceAt?.(tile);
      return;
    }
    if (this.mode.kind === 'moving') {
      this.callbacks.onMoveTo?.(this.mode.id, tile);
      return;
    }
    if (this.mode.kind === 'deploy') {
      this.callbacks.onDeployAt?.(tile);
      return;
    }
    // Idle / selected: pick the front-most building under the cursor.
    const hit = this.pickBuilding(local);
    if (hit) this.callbacks.onBuildingClick?.(hit.id);
    else this.callbacks.onGroundClick?.(tile);
  }

  /** Front-to-back hit test against each building's screen silhouette. */
  private pickBuilding(local: Point): BuildingInstance | null {
    const sorted = [...this.buildings].sort((a, b) => b.tile.x + b.tile.y - (a.tile.x + a.tile.y));
    for (const b of sorted) {
      if (pointInPolygon(local, this.silhouette(b))) return b;
    }
    return null;
  }

  // --- Drawing -------------------------------------------------------------

  private drawGround(): void {
    const g = this.groundLayer;
    g.clear();
    for (let ty = 0; ty < GRID.HEIGHT; ty++) {
      for (let tx = 0; tx < GRID.WIDTH; tx++) {
        const [top, right, bottom, left] = footprintDiamond(tx, ty, 1, 1);
        const color = (tx + ty) % 2 === 0 ? GROUND.tileLight : GROUND.tileDark;
        g.poly([top!.x, top!.y, right!.x, right!.y, bottom!.x, bottom!.y, left!.x, left!.y])
          .fill({ color })
          .stroke({ width: 1, color: GROUND.gridLine, alpha: 0.5 });
      }
    }
  }

  /** The outer screen polygon of a building prism (for picking). */
  private silhouette(b: BuildingInstance): Point[] {
    const def = getBuildingDef(b.type);
    const style = BUILDING_STYLES[b.type];
    const [top, right, bottom, left] = footprintDiamond(b.tile.x, b.tile.y, def.width, def.height);
    const raise = (p: Point): Point => ({ x: p.x, y: p.y - style.height });
    // top' → right' → right → bottom → left → left'
    return [raise(top!), raise(right!), right!, bottom!, left!, raise(left!)];
  }

  private drawBuildings(): void {
    // Rebuild from scratch — cheap for the handful of buildings on an isle.
    this.buildingsLayer.removeChildren().forEach((c) => c.destroy({ children: true }));

    const ordered = [...this.buildings].sort((a, b) => a.tile.x + a.tile.y - (b.tile.x + b.tile.y));
    for (const b of ordered) {
      this.buildingsLayer.addChild(this.buildBuildingNode(b));
    }
  }

  private buildBuildingNode(b: BuildingInstance): Container {
    const node = new Container();
    const def = getBuildingDef(b.type);
    const style = BUILDING_STYLES[b.type];
    const [top, right, bottom, left] = footprintDiamond(b.tile.x, b.tile.y, def.width, def.height);
    const h = style.height;
    const raise = (p: Point): Point => ({ x: p.x, y: p.y - h });
    const [tR, rR, bR, lR] = [raise(top!), raise(right!), raise(bottom!), raise(left!)];

    const g = new Graphics();
    // Left side face.
    g.poly([left!.x, left!.y, bottom!.x, bottom!.y, bR.x, bR.y, lR.x, lR.y]).fill({ color: style.side });
    // Right side face (slightly lighter for a lit edge).
    g.poly([bottom!.x, bottom!.y, right!.x, right!.y, rR.x, rR.y, bR.x, bR.y]).fill({
      color: style.side,
      alpha: 0.82,
    });
    // Top face.
    g.poly([tR.x, tR.y, rR.x, rR.y, bR.x, bR.y, lR.x, lR.y])
      .fill({ color: style.top })
      .stroke({ width: 1.5, color: 0x000000, alpha: 0.25 });

    // Selection / construction outline.
    if (this.mode.kind === 'selected' && this.mode.id === b.id) {
      g.poly([tR.x, tR.y, rR.x, rR.y, bR.x, bR.y, lR.x, lR.y]).stroke({ width: 3, color: PREVIEW.selected });
    }
    node.addChild(g);

    // Roof glyph.
    if (style.glyph) {
      const glyph = new Text({
        text: style.glyph,
        style: { fontSize: 16, fill: 0xffffff, fontFamily: 'system-ui' },
      });
      glyph.anchor.set(0.5);
      const center = { x: (tR.x + bR.x) / 2, y: (tR.y + bR.y) / 2 };
      glyph.position.set(center.x, center.y);
      node.addChild(glyph);
    }

    // Level tag.
    const lvl = new Text({
      text: `L${b.level}`,
      style: { fontSize: 10, fill: 0xffffff, fontFamily: 'system-ui', fontWeight: 'bold' },
    });
    lvl.anchor.set(0.5, 0);
    lvl.position.set((left!.x + right!.x) / 2, bottom!.y - 2);
    node.addChild(lvl);

    // Busy (constructing / upgrading) veil + clock.
    if (b.constructing || b.upgradeCompleteAt) {
      const veil = new Graphics();
      veil
        .poly([tR.x, tR.y, rR.x, rR.y, bR.x, bR.y, lR.x, lR.y])
        .fill({ color: 0x0b1020, alpha: 0.45 });
      node.addChild(veil);
      const clock = new Text({ text: '⏳', style: { fontSize: 14 } });
      clock.anchor.set(0.5);
      clock.position.set((tR.x + bR.x) / 2, (tR.y + bR.y) / 2 - h * 0.2);
      node.addChild(clock);
    }

    return node;
  }

  /** Ghost preview while placing/moving, or a hover diamond when idle. */
  private drawOverlay(): void {
    const o = this.overlay;
    o.clear();
    if (!this.hoverTile) return;

    if (this.mode.kind === 'placing' || this.mode.kind === 'moving') {
      const type = this.mode.type;
      const def = getBuildingDef(type);
      const rect = { x: this.hoverTile.x, y: this.hoverTile.y, w: def.width, h: def.height };
      const ignoreId = this.mode.kind === 'moving' ? this.mode.id : undefined;
      const valid = this.isPlacementValid(rect, ignoreId);
      const color = valid ? PREVIEW.valid : PREVIEW.invalid;

      const [top, right, bottom, left] = footprintDiamond(rect.x, rect.y, rect.w, rect.h);
      o.poly([top!.x, top!.y, right!.x, right!.y, bottom!.x, bottom!.y, left!.x, left!.y])
        .fill({ color, alpha: 0.35 })
        .stroke({ width: 2, color });
    } else {
      // Idle hover highlight for the single tile under the cursor.
      if (this.hoverTile.x < 0 || this.hoverTile.y < 0) return;
      const [top, right, bottom, left] = footprintDiamond(this.hoverTile.x, this.hoverTile.y, 1, 1);
      o.poly([top!.x, top!.y, right!.x, right!.y, bottom!.x, bottom!.y, left!.x, left!.y]).stroke({
        width: 1.5,
        color: 0x5eead4,
        alpha: 0.6,
      });
    }
  }

  private isPlacementValid(rect: { x: number; y: number; w: number; h: number }, ignoreId?: string): boolean {
    if (!isInsideGrid(rect)) return false;
    for (const b of this.buildings) {
      if (b.id === ignoreId) continue;
      if (rectsOverlap(rect, footprint(b))) return false;
    }
    return true;
  }
}
