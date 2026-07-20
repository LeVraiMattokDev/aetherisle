import { useEffect, useRef } from 'react';
import type { SimulationInput } from '@aether/shared';
import { BattleRenderer } from '../../game/BattleRenderer';
import { IsleRenderer } from '../../game/IsleRenderer';
import { TROOP_COLORS } from '../../game/theme';
import { useBattleStore } from '../../store/battleStore';
import { useIsleStore } from '../../store/isleStore';

/**
 * The battle canvas has two lives:
 *   • during "planning" it mounts the isle renderer in deploy mode so the
 *     player taps tiles to position troops on the enemy base; and
 *   • during "replaying"/"result" it mounts the BattleRenderer, which runs the
 *     shared deterministic simulation to animate the assault.
 * The renderer is only swapped when crossing between those two lives — the
 * replaying→result transition keeps the final frame on screen.
 */
export function BattleCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const isleRef = useRef<IsleRenderer | null>(null);

  const phase = useBattleStore((s) => s.phase);
  const snapshotId = useBattleStore((s) => s.snapshot?.isleId ?? null);

  const canvasMode: 'plan' | 'battle' | 'none' =
    phase === 'planning' ? 'plan' : phase === 'replaying' || phase === 'result' ? 'battle' : 'none';

  useEffect(() => {
    const container = containerRef.current;
    if (!container || canvasMode === 'none') return;
    let disposed = false;

    if (canvasMode === 'plan') {
      const snapshot = useBattleStore.getState().snapshot;
      if (!snapshot) return;
      const renderer = new IsleRenderer({
        onDeployAt: (tile) => useBattleStore.getState().deploy(tile),
      });
      void renderer.mount(container).then(() => {
        if (disposed) {
          renderer.destroy();
          return;
        }
        isleRef.current = renderer;
        renderer.setBuildings(snapshot.buildings);
        renderer.setMode({ kind: 'deploy' });
        renderer.setDeployMarkers(
          useBattleStore.getState().orders.map((o) => ({ tile: o.tile, color: TROOP_COLORS[o.troopType] })),
        );
      });
      return () => {
        disposed = true;
        isleRef.current?.destroy();
        isleRef.current = null;
      };
    }

    // Battle replay.
    const state = useBattleStore.getState();
    const snapshot = state.snapshot;
    if (!snapshot || !state.battleId) return;
    const input: SimulationInput = {
      battleId: state.battleId,
      buildings: snapshot.buildings,
      orders: state.orders,
      availableLoot: snapshot.availableLoot,
      attackerTrophies: useIsleStore.getState().isle?.trophies ?? snapshot.trophies,
      defenderTrophies: snapshot.trophies,
    };
    const renderer = new BattleRenderer();
    void renderer.mount(container, input, () => useBattleStore.getState().finishReplay());
    return () => {
      disposed = true;
      renderer.destroy();
    };
  }, [canvasMode, snapshotId]);

  // Keep deploy markers in sync while planning.
  useEffect(() => {
    return useBattleStore.subscribe((s, prev) => {
      if (s.orders !== prev.orders && s.phase === 'planning') {
        isleRef.current?.setDeployMarkers(
          s.orders.map((o) => ({ tile: o.tile, color: TROOP_COLORS[o.troopType] })),
        );
      }
    });
  }, []);

  return <div ref={containerRef} className="absolute inset-0" />;
}
