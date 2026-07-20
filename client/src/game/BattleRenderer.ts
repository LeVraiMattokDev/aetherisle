import { Application, Container, Graphics } from 'pixi.js';
import {
  COMBAT,
  getBuildingDef,
  GRID,
  Simulation,
  type BuildingInstance,
  type SimulationInput,
} from '@aether/shared';
import { footprintDiamond, tileToWorld } from './iso';
import { BUILDING_STYLES, GROUND, TROOP_COLORS } from './theme';

/**
 * Combat replay renderer.
 *
 * It constructs the very same deterministic `Simulation` from @aether/shared
 * that the server used to score the battle, and steps it in real time to
 * animate the assault. Because the simulation is deterministic, what the player
 * watches always matches the authoritative result the server returned.
 */
export class BattleRenderer {
  private app = new Application();
  private world = new Container();
  private groundLayer = new Graphics();
  private buildingsLayer = new Container();
  private troopsLayer = new Container();

  private sim!: Simulation;
  private buildingNodes = new Map<string, { container: Container; hpBar: Graphics; maxHp: number }>();
  private troopNodes = new Map<number, Graphics>();

  private accumulator = 0;
  private done = false;
  private onFinish?: () => void;

  /** Replay speed multiplier (2× keeps battles snappy). */
  private readonly speed = 2;

  async mount(container: HTMLDivElement, input: SimulationInput, onFinish: () => void): Promise<void> {
    this.onFinish = onFinish;
    this.sim = new Simulation(input);

    await this.app.init({
      background: GROUND.outOfBounds,
      antialias: true,
      resizeTo: container,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    container.appendChild(this.app.canvas);

    this.world.addChild(this.groundLayer, this.buildingsLayer, this.troopsLayer);
    this.app.stage.addChild(this.world);

    this.drawGround();
    this.buildBase(input.buildings);
    this.centerOnBoard();

    this.app.ticker.add((ticker) => this.update(ticker.deltaMS));
  }

  destroy(): void {
    this.app.destroy(true, { children: true });
  }

  private centerOnBoard(): void {
    this.world.scale.set(0.7);
    const center = tileToWorld(GRID.WIDTH / 2, GRID.HEIGHT / 2);
    this.world.position.set(
      this.app.screen.width / 2 - center.x * this.world.scale.x,
      this.app.screen.height / 2 - center.y * this.world.scale.y,
    );
  }

  private drawGround(): void {
    const g = this.groundLayer;
    for (let ty = 0; ty < GRID.HEIGHT; ty++) {
      for (let tx = 0; tx < GRID.WIDTH; tx++) {
        const [top, right, bottom, left] = footprintDiamond(tx, ty, 1, 1);
        const color = (tx + ty) % 2 === 0 ? GROUND.tileLight : GROUND.tileDark;
        g.poly([top!.x, top!.y, right!.x, right!.y, bottom!.x, bottom!.y, left!.x, left!.y])
          .fill({ color })
          .stroke({ width: 1, color: GROUND.gridLine, alpha: 0.4 });
      }
    }
  }

  private buildBase(buildings: BuildingInstance[]): void {
    const ordered = [...buildings].sort((a, b) => a.tile.x + a.tile.y - (b.tile.x + b.tile.y));
    for (const b of ordered) {
      const def = getBuildingDef(b.type);
      const style = BUILDING_STYLES[b.type];
      const [top, right, bottom, left] = footprintDiamond(b.tile.x, b.tile.y, def.width, def.height);
      const h = style.height;
      const raise = (p: { x: number; y: number }) => ({ x: p.x, y: p.y - h });
      const [tR, rR, bR, lR] = [raise(top!), raise(right!), raise(bottom!), raise(left!)];

      const node = new Container();
      const g = new Graphics();
      g.poly([left!.x, left!.y, bottom!.x, bottom!.y, bR.x, bR.y, lR.x, lR.y]).fill({ color: style.side });
      g.poly([bottom!.x, bottom!.y, right!.x, right!.y, rR.x, rR.y, bR.x, bR.y]).fill({
        color: style.side,
        alpha: 0.82,
      });
      g.poly([tR.x, tR.y, rR.x, rR.y, bR.x, bR.y, lR.x, lR.y])
        .fill({ color: style.top })
        .stroke({ width: 1.5, color: 0x000000, alpha: 0.25 });
      node.addChild(g);

      const hpBar = new Graphics();
      hpBar.position.set(tR.x, tR.y - 8);
      node.addChild(hpBar);

      this.buildingsLayer.addChild(node);
      const maxHp = getBuildingDef(b.type).levels[b.level - 1]?.hitpoints ?? 1;
      this.buildingNodes.set(b.id, { container: node, hpBar, maxHp });
    }
  }

  private update(deltaMS: number): void {
    if (!this.done) {
      this.accumulator += (deltaMS / 1000) * this.speed;
      const tick = COMBAT.TICK_SECONDS;
      let steps = 0;
      // Cap steps per frame so a hitch can't freeze the tab.
      while (this.accumulator >= tick && !this.sim.finished && steps < 20) {
        this.sim.step();
        this.accumulator -= tick;
        steps += 1;
      }
      if (this.sim.finished) {
        this.done = true;
        // Let the final frame paint, then hand control back to the UI.
        window.setTimeout(() => this.onFinish?.(), 600);
      }
    }
    this.syncVisuals();
  }

  private syncVisuals(): void {
    // Buildings: update HP bars, dim destroyed ones.
    for (const b of this.sim.buildings) {
      const node = this.buildingNodes.get(b.id);
      if (!node) continue;
      if (b.destroyed) {
        node.container.alpha = 0.18;
        node.hpBar.clear();
        continue;
      }
      const pct = Math.max(0, Math.min(1, b.hp / node.maxHp));
      node.hpBar.clear();
      node.hpBar.rect(0, 0, 26, 3).fill({ color: 0x000000, alpha: 0.6 });
      node.hpBar.rect(0, 0, 26 * pct, 3).fill({ color: pct > 0.5 ? 0x34d399 : pct > 0.25 ? 0xfbbf24 : 0xf87171 });
    }

    // Troops: create on spawn, move each frame, remove on death.
    for (const t of this.sim.troops) {
      const existing = this.troopNodes.get(t.id);
      if (!t.spawned || !t.alive) {
        if (existing) {
          existing.destroy();
          this.troopNodes.delete(t.id);
        }
        continue;
      }
      const world = tileToWorld(t.pos.x, t.pos.y);
      let gfx = existing;
      if (!gfx) {
        gfx = new Graphics();
        gfx.circle(0, 0, 5).fill({ color: TROOP_COLORS[t.type] }).stroke({ width: 1, color: 0x0b1020 });
        this.troopsLayer.addChild(gfx);
        this.troopNodes.set(t.id, gfx);
      }
      // Lift slightly so units read above the ground plane.
      gfx.position.set(world.x, world.y - 6);
    }
  }
}
