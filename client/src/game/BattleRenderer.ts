import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import {
  BuildingType,
  COMBAT,
  getBuildingDef,
  getLevelStats,
  GRID,
  Simulation,
  TroopType,
  type BuildingInstance,
  type CombatEvent,
  type SimulationInput,
} from '@aether/shared';
import { tileToWorld, type Point } from './iso';
import { drawIsland } from './island';
import { buildingSprite, svgToTexture, troopSVG } from './svg';

/**
 * Combat replay renderer. Builds the same deterministic `Simulation` the server
 * scored the battle with, steps it in real time, and animates it with the
 * hand-authored sprites plus combat FX (defensive tracers, hit sparks, death
 * poofs). Deterministic ⇒ the replay always matches the server's verdict.
 */

interface Fx {
  gfx: Graphics;
  life: number;
  maxLife: number;
  from?: Point;
  to?: Point;
  kind: 'tracer' | 'spark' | 'poof';
}

interface BuildNode {
  sprite: Sprite;
  hpBar: Graphics;
  maxHp: number;
  center: Point;
  fireOrigin: Point;
  destroyed: boolean;
}

export class BattleRenderer {
  private app = new Application();
  private world = new Container();
  private islandLayer = new Graphics();
  private shadowLayer = new Container();
  private buildingsLayer = new Container();
  private troopsLayer = new Container();
  private fxLayer = new Container();

  private sim!: Simulation;
  private readonly buildingNodes = new Map<string, BuildNode>();
  private readonly troopNodes = new Map<number, Sprite>();
  private readonly buildTex = new Map<BuildingType, Texture>();
  private readonly troopTex = new Map<TroopType, Texture>();
  private readonly art = new Map<BuildingType, { width: number; height: number; rise: number }>();
  private readonly fx: Fx[] = [];

  private accumulator = 0;
  private elapsed = 0;
  private done = false;
  private onFinish?: () => void;
  private readonly speed = 3;
  /** Safety cap: a replay never runs longer than this before jumping to the end. */
  private readonly maxReplaySeconds = 26;

  async mount(container: HTMLDivElement, input: SimulationInput, onFinish: () => void): Promise<void> {
    this.onFinish = onFinish;
    this.sim = new Simulation(input);

    await this.app.init({
      backgroundAlpha: 0,
      antialias: true,
      resizeTo: container,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    container.appendChild(this.app.canvas);

    this.world.addChild(this.islandLayer, this.shadowLayer, this.buildingsLayer, this.troopsLayer, this.fxLayer);
    this.app.stage.addChild(this.world);

    drawIsland(this.islandLayer);
    await this.preload();
    this.buildBase(input.buildings);
    this.centerOnBoard();

    this.app.ticker.add((t) => this.update(t.deltaMS));
  }

  destroy(): void {
    this.app.destroy(true, { children: true });
  }

  private async preload(): Promise<void> {
    await Promise.all([
      ...(Object.values(BuildingType) as BuildingType[]).map(async (type) => {
        const s = buildingSprite(type);
        this.art.set(type, { width: s.width, height: s.height, rise: s.rise });
        this.buildTex.set(type, await svgToTexture(`b:${type}`, s.svg));
      }),
      ...(Object.values(TroopType) as TroopType[]).map(async (type) => {
        this.troopTex.set(type, await svgToTexture(`t:${type}`, troopSVG(type)));
      }),
    ]);
  }

  private centerOnBoard(): void {
    this.world.scale.set(0.62);
    const c = tileToWorld(GRID.WIDTH / 2, GRID.HEIGHT / 2);
    this.world.position.set(
      this.app.screen.width / 2 - c.x * this.world.scale.x,
      this.app.screen.height / 2 - c.y * this.world.scale.y,
    );
  }

  private buildBase(buildings: BuildingInstance[]): void {
    const ordered = [...buildings].sort((a, b) => a.tile.x + a.tile.y - (b.tile.x + b.tile.y));
    for (const b of ordered) {
      const def = getBuildingDef(b.type);
      const meta = this.art.get(b.type)!;
      const worldTop = tileToWorld(b.tile.x, b.tile.y);
      const center = tileToWorld(b.tile.x + def.width / 2, b.tile.y + def.height / 2);

      const shadow = new Graphics();
      shadow.ellipse(center.x, center.y, def.width * 15, def.height * 8).fill({ color: 0x000000, alpha: 0.28 });
      this.shadowLayer.addChild(shadow);

      const sprite = new Sprite(this.buildTex.get(b.type)!);
      sprite.width = meta.width;
      sprite.height = meta.height;
      sprite.position.set(worldTop.x - meta.width / 2, worldTop.y - meta.rise);
      this.buildingsLayer.addChild(sprite);

      const hpBar = new Graphics();
      this.buildingsLayer.addChild(hpBar);

      this.buildingNodes.set(b.id, {
        sprite,
        hpBar,
        maxHp: getLevelStats(b.type, b.level).hitpoints,
        center,
        fireOrigin: { x: center.x, y: worldTop.y - meta.rise * 0.6 },
        destroyed: false,
      });
    }
  }

  private update(deltaMS: number): void {
    const dt = deltaMS / 1000;
    this.elapsed += dt;
    if (!this.done) {
      if (this.elapsed >= this.maxReplaySeconds) {
        // Drain the remaining simulation instantly so the result appears.
        while (!this.sim.finished) this.sim.step();
      } else {
        this.accumulator += dt * this.speed;
        const tick = COMBAT.TICK_SECONDS;
        let steps = 0;
        while (this.accumulator >= tick && !this.sim.finished && steps < 20) {
          this.spawnFx(this.sim.step());
          this.accumulator -= tick;
          steps += 1;
        }
      }
      if (this.sim.finished) {
        this.done = true;
        window.setTimeout(() => this.onFinish?.(), 700);
      }
    }
    this.syncVisuals();
    this.updateFx(dt);
  }

  private spawnFx(events: CombatEvent[]): void {
    for (const e of events) {
      if (e.kind === 'defense_attack') {
        const node = this.buildingNodes.get(e.buildingId);
        const troop = this.sim.troops.find((t) => t.id === e.troopId);
        if (node && troop) {
          const to = tileToWorld(troop.pos.x, troop.pos.y);
          this.addTracer(node.fireOrigin, to);
        }
      } else if (e.kind === 'troop_die') {
        const troop = this.sim.troops.find((t) => t.id === e.troopId);
        if (troop) this.addPoof(tileToWorld(troop.pos.x, troop.pos.y - 0.2), 0xcbd5e1);
      } else if (e.kind === 'building_destroyed') {
        const node = this.buildingNodes.get(e.buildingId);
        if (node) this.addPoof(node.center, 0x94a3b8, 18);
      } else if (e.kind === 'troop_attack') {
        const node = this.buildingNodes.get(e.targetBuildingId);
        if (node) this.addSpark(node.center);
      }
    }
  }

  private addTracer(from: Point, to: Point): void {
    const gfx = new Graphics();
    this.fxLayer.addChild(gfx);
    this.fx.push({ gfx, life: 0.18, maxLife: 0.18, from, to, kind: 'tracer' });
  }

  private addSpark(at: Point): void {
    const gfx = new Graphics();
    gfx.position.set(at.x, at.y);
    this.fxLayer.addChild(gfx);
    this.fx.push({ gfx, life: 0.2, maxLife: 0.2, kind: 'spark' });
  }

  private addPoof(at: Point, color: number, size = 12): void {
    const gfx = new Graphics();
    gfx.position.set(at.x, at.y);
    gfx.circle(0, 0, size).fill({ color, alpha: 0.7 });
    this.fxLayer.addChild(gfx);
    this.fx.push({ gfx, life: 0.4, maxLife: 0.4, kind: 'poof' });
  }

  private updateFx(dt: number): void {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]!;
      f.life -= dt;
      const k = Math.max(0, f.life / f.maxLife);
      if (f.kind === 'tracer' && f.from && f.to) {
        f.gfx.clear();
        f.gfx
          .moveTo(f.from.x, f.from.y)
          .lineTo(f.to.x, f.to.y)
          .stroke({ width: 2, color: 0xfde68a, alpha: k });
        f.gfx.circle(f.to.x, f.to.y, 3).fill({ color: 0xfef3c7, alpha: k });
      } else if (f.kind === 'spark') {
        f.gfx.clear();
        f.gfx.star(0, 0, 5, 6 * (1 - k) + 2, 2).fill({ color: 0xfca5a5, alpha: k });
      } else if (f.kind === 'poof') {
        f.gfx.scale.set(1 + (1 - k) * 0.8);
        f.gfx.alpha = k;
      }
      if (f.life <= 0) {
        f.gfx.destroy();
        this.fx.splice(i, 1);
      }
    }
  }

  private syncVisuals(): void {
    for (const b of this.sim.buildings) {
      const node = this.buildingNodes.get(b.id);
      if (!node) continue;
      if (b.destroyed) {
        if (!node.destroyed) {
          node.destroyed = true;
          node.sprite.tint = 0x475569;
          node.sprite.alpha = 0.35;
          node.hpBar.clear();
        }
        continue;
      }
      const pct = Math.max(0, Math.min(1, b.hp / node.maxHp));
      const bx = node.sprite.x + node.sprite.width / 2 - 15;
      const by = node.sprite.y - 8;
      node.hpBar.clear();
      node.hpBar.roundRect(bx, by, 30, 4, 2).fill({ color: 0x000000, alpha: 0.55 });
      node.hpBar
        .roundRect(bx, by, 30 * pct, 4, 2)
        .fill({ color: pct > 0.5 ? 0x34d399 : pct > 0.25 ? 0xfbbf24 : 0xf87171 });
    }

    for (const t of this.sim.troops) {
      const existing = this.troopNodes.get(t.id);
      if (!t.spawned || !t.alive) {
        if (existing) {
          existing.destroy();
          this.troopNodes.delete(t.id);
        }
        continue;
      }
      const w = tileToWorld(t.pos.x, t.pos.y);
      let sprite = existing;
      if (!sprite) {
        sprite = new Sprite(this.troopTex.get(t.type)!);
        sprite.anchor.set(0.5, 0.7);
        sprite.width = 26;
        sprite.height = 26;
        this.troopsLayer.addChild(sprite);
        this.troopNodes.set(t.id, sprite);
      }
      // Subtle bob so units feel alive; flying units ride higher.
      const bob = Math.sin(this.elapsed * 8 + t.id) * 1.5;
      const lift = t.flying ? 14 : 6;
      sprite.position.set(w.x, w.y - lift + bob);
    }
  }
}
