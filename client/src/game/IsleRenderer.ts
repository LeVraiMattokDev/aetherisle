import { Application, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import {
  BuildingType,
  footprint,
  getBuildingDef,
  GRID,
  isInsideGrid,
  rectsOverlap,
  type BuildingInstance,
  type Tile,
} from '@aether/shared';
import { footprintDiamond, tileToWorld, worldToTile, type Point } from './iso';
import { drawGrid, drawIsland } from './island';
import { buildingSprite, svgToTexture } from './svg';
import { PREVIEW } from './theme';

/**
 * The village-editor canvas.
 *
 * A self-contained Pixi.js Application: it draws the floating isle, renders each
 * building as a hand-authored SVG sprite on its footprint, animates the Aether
 * Core's glow, and handles pan/zoom + pointer picking. It is framework-agnostic —
 * React feeds it state via `setBuildings`/`setMode` and receives intent through
 * callbacks. All game *rules* remain server-side; this layer only previews.
 */

export type IsleRenderMode =
  | { kind: 'idle' }
  | { kind: 'placing'; type: BuildingType }
  | { kind: 'selected'; id: string }
  | { kind: 'moving'; id: string; type: BuildingType }
  | { kind: 'deploy' };

export interface IsleRendererCallbacks {
  onBuildingClick?: (buildingId: string) => void;
  onGroundClick?: (tile: Tile) => void;
  onPlaceAt?: (tile: Tile) => void;
  onMoveTo?: (buildingId: string, tile: Tile) => void;
  onDeployAt?: (tile: Tile) => void;
}

export interface DeployMarker {
  tile: Tile;
  color: number;
}

/** Bookkeeping for one rendered building (for picking + updates). */
interface BuildingNode {
  id: string;
  type: BuildingType;
  tile: Tile;
  /** Screen-space bounding rect of the sprite (world coords) for hit testing. */
  rect: { x: number; y: number; w: number; h: number };
}

const MIN_SCALE = 0.35;
const MAX_SCALE = 1.8;
const CLICK_THRESHOLD = 6;

export class IsleRenderer {
  private app = new Application();
  private world = new Container();
  private islandLayer = new Graphics();
  private glowLayer = new Container();
  private gridLayer = new Graphics();
  private shadowLayer = new Container();
  private buildingsLayer = new Container();
  private overlay = new Graphics();
  private markers = new Graphics();

  private buildings: BuildingInstance[] = [];
  private mode: IsleRenderMode = { kind: 'idle' };
  private hoverTile: Tile | null = null;
  private ready = false;

  private readonly textures = new Map<BuildingType, Texture>();
  private readonly art = new Map<BuildingType, { width: number; height: number; rise: number }>();
  private readonly nodes: BuildingNode[] = [];
  private readonly glows: Graphics[] = [];
  private elapsed = 0;

  private pointerDown = false;
  private dragStart: Point = { x: 0, y: 0 };
  private worldStart: Point = { x: 0, y: 0 };
  private dragDistance = 0;
  private wheelHandler?: (e: WheelEvent) => void;

  constructor(private readonly callbacks: IsleRendererCallbacks = {}) {}

  async mount(container: HTMLDivElement): Promise<void> {
    await this.app.init({
      backgroundAlpha: 0, // transparent — the animated CSS sky shows through
      antialias: true,
      resizeTo: container,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    container.appendChild(this.app.canvas);

    this.world.addChild(
      this.islandLayer,
      this.glowLayer,
      this.gridLayer,
      this.shadowLayer,
      this.buildingsLayer,
      this.overlay,
      this.markers,
    );
    this.app.stage.addChild(this.world);

    drawIsland(this.islandLayer);
    this.gridLayer.visible = false;
    this.centerOnBoard();

    await this.preloadTextures();
    this.ready = true;
    if (this.buildings.length) this.drawBuildings();

    this.app.stage.eventMode = 'static';
    this.app.stage.hitArea = this.app.screen;
    this.app.stage.on('pointerdown', this.onPointerDown);
    this.app.stage.on('pointermove', this.onPointerMove);
    this.app.stage.on('pointerup', this.onPointerUp);
    this.app.stage.on('pointerupoutside', () => (this.pointerDown = false));

    this.wheelHandler = (e) => this.onWheel(e);
    this.app.canvas.addEventListener('wheel', this.wheelHandler, { passive: false });
    this.app.renderer.on('resize', () => (this.app.stage.hitArea = this.app.screen));

    // Pulse the Aether Core glow.
    this.app.ticker.add((t) => {
      this.elapsed += t.deltaMS / 1000;
      const pulse = 0.35 + 0.18 * Math.sin(this.elapsed * 2.2);
      for (const g of this.glows) {
        g.alpha = pulse;
        g.scale.set(1 + 0.06 * Math.sin(this.elapsed * 2.2));
      }
    });
  }

  private async preloadTextures(): Promise<void> {
    await Promise.all(
      (Object.values(BuildingType) as BuildingType[]).map(async (type) => {
        const sprite = buildingSprite(type);
        this.art.set(type, { width: sprite.width, height: sprite.height, rise: sprite.rise });
        this.textures.set(type, await svgToTexture(`b:${type}`, sprite.svg));
      }),
    );
  }

  setBuildings(buildings: BuildingInstance[]): void {
    this.buildings = buildings;
    if (this.ready) this.drawBuildings();
  }

  setMode(mode: IsleRenderMode): void {
    this.mode = mode;
    this.gridLayer.visible = mode.kind === 'placing' || mode.kind === 'moving';
    if (this.gridLayer.visible && this.gridLayer.width === 0) drawGrid(this.gridLayer);
    this.drawOverlay();
  }

  setDeployMarkers(markers: DeployMarker[]): void {
    const g = this.markers;
    g.clear();
    for (const m of markers) {
      const c = tileToWorld(m.tile.x + 0.5, m.tile.y + 0.5);
      g.circle(c.x, c.y, 7).fill({ color: m.color }).stroke({ width: 2, color: 0x0b1020 });
      g.circle(c.x, c.y, 11).stroke({ width: 1.5, color: m.color, alpha: 0.5 });
    }
  }

  destroy(): void {
    if (this.wheelHandler) this.app.canvas.removeEventListener('wheel', this.wheelHandler);
    this.app.destroy(true, { children: true });
  }

  // --- Camera --------------------------------------------------------------

  private centerOnBoard(): void {
    this.world.scale.set(0.62);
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
      if (this.dragDistance > CLICK_THRESHOLD) this.world.position.set(this.worldStart.x + dx, this.worldStart.y + dy);
    }
    const local = this.world.toLocal(e.global);
    this.hoverTile = worldToTile(local.x, local.y);
    this.drawOverlay();
  };

  private onPointerUp = (e: { global: Point }): void => {
    const wasDrag = this.dragDistance > CLICK_THRESHOLD;
    this.pointerDown = false;
    if (wasDrag) return;
    const local = this.world.toLocal(e.global);
    this.handleClick(worldToTile(local.x, local.y), local);
  };

  private handleClick(tile: Tile, local: Point): void {
    if (this.mode.kind === 'placing') return void this.callbacks.onPlaceAt?.(tile);
    if (this.mode.kind === 'moving') return void this.callbacks.onMoveTo?.(this.mode.id, tile);
    if (this.mode.kind === 'deploy') return void this.callbacks.onDeployAt?.(tile);
    const hit = this.pickBuilding(local);
    if (hit) this.callbacks.onBuildingClick?.(hit.id);
    else this.callbacks.onGroundClick?.(tile);
  }

  /** Front-to-back hit test against building sprite rectangles. */
  private pickBuilding(local: Point): BuildingNode | null {
    const sorted = [...this.nodes].sort((a, b) => b.tile.x + b.tile.y - (a.tile.x + a.tile.y));
    for (const n of sorted) {
      const r = n.rect;
      if (local.x >= r.x && local.x <= r.x + r.w && local.y >= r.y && local.y <= r.y + r.h) return n;
    }
    return null;
  }

  // --- Drawing -------------------------------------------------------------

  private drawBuildings(): void {
    this.shadowLayer.removeChildren().forEach((c) => c.destroy());
    this.buildingsLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.glowLayer.removeChildren().forEach((c) => c.destroy());
    this.nodes.length = 0;
    this.glows.length = 0;

    const ordered = [...this.buildings].sort((a, b) => a.tile.x + a.tile.y - (b.tile.x + b.tile.y));
    for (const b of ordered) this.addBuildingNode(b);
    this.drawOverlay();
  }

  private addBuildingNode(b: BuildingInstance): void {
    const def = getBuildingDef(b.type);
    const meta = this.art.get(b.type)!;
    const texture = this.textures.get(b.type)!;
    const worldTop = tileToWorld(b.tile.x, b.tile.y);
    const x = worldTop.x - meta.width / 2;
    const y = worldTop.y - meta.rise;

    // Ground shadow under the footprint.
    const center = tileToWorld(b.tile.x + def.width / 2, b.tile.y + def.height / 2);
    const shadow = new Graphics();
    shadow.ellipse(center.x, center.y, def.width * 15, def.height * 8).fill({ color: 0x000000, alpha: 0.28 });
    this.shadowLayer.addChild(shadow);

    // The building sprite.
    const sprite = new Sprite(texture);
    sprite.width = meta.width;
    sprite.height = meta.height;
    sprite.position.set(x, y);
    if (b.constructing) sprite.tint = 0x9fb0c4;
    this.buildingsLayer.addChild(sprite);

    // Aether Core glow.
    if (b.type === BuildingType.AetherCore) {
      const glow = new Graphics();
      glow.circle(center.x, center.y - meta.rise * 0.55, def.width * 20).fill({ color: 0x22d3ee, alpha: 0.4 });
      this.glowLayer.addChild(glow);
      this.glows.push(glow);
    }

    // Busy (constructing / upgrading) badge.
    if (b.constructing || b.upgradeCompleteAt) {
      const clock = new Text({ text: '⏳', style: { fontSize: 18 } });
      clock.anchor.set(0.5);
      clock.position.set(center.x, y + 6);
      this.buildingsLayer.addChild(clock);
    }

    this.nodes.push({ id: b.id, type: b.type, tile: b.tile, rect: { x, y, w: meta.width, h: meta.height } });
  }

  /** Ghost preview, selection ring, or idle hover highlight. */
  private drawOverlay(): void {
    const o = this.overlay;
    o.clear();
    const mode = this.mode;

    // Persistent selection ring.
    if (mode.kind === 'selected') {
      const sel = this.buildings.find((b) => b.id === mode.id);
      if (sel) {
        const def = getBuildingDef(sel.type);
        const [t, r, bo, l] = footprintDiamond(sel.tile.x, sel.tile.y, def.width, def.height);
        o.poly([t!.x, t!.y, r!.x, r!.y, bo!.x, bo!.y, l!.x, l!.y])
          .stroke({ width: 3, color: PREVIEW.selected })
          .fill({ color: PREVIEW.selected, alpha: 0.12 });
      }
    }

    if (!this.hoverTile) return;

    if (mode.kind === 'placing' || mode.kind === 'moving') {
      const def = getBuildingDef(mode.type);
      const rect = { x: this.hoverTile.x, y: this.hoverTile.y, w: def.width, h: def.height };
      const ignoreId = mode.kind === 'moving' ? mode.id : undefined;
      const valid = this.isPlacementValid(rect, ignoreId);
      const color = valid ? PREVIEW.valid : PREVIEW.invalid;
      const [t, r, bo, l] = footprintDiamond(rect.x, rect.y, rect.w, rect.h);
      o.poly([t!.x, t!.y, r!.x, r!.y, bo!.x, bo!.y, l!.x, l!.y])
        .fill({ color, alpha: 0.32 })
        .stroke({ width: 2.5, color });
    } else if (mode.kind === 'idle' && this.hoverTile.x >= 0 && this.hoverTile.y >= 0) {
      const [t, r, bo, l] = footprintDiamond(this.hoverTile.x, this.hoverTile.y, 1, 1);
      o.poly([t!.x, t!.y, r!.x, r!.y, bo!.x, bo!.y, l!.x, l!.y]).stroke({ width: 1.5, color: 0x5eead4, alpha: 0.6 });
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
