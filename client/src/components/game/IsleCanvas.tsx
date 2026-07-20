import { useEffect, useRef } from 'react';
import { IsleRenderer, type IsleRenderMode } from '../../game/IsleRenderer';
import { useIsleStore } from '../../store/isleStore';
import { toast } from '../../store/toastStore';
import { useUiStore, type EditorMode } from '../../store/uiStore';

/** Translate the UI editor mode into the renderer's mode (resolving types). */
function toRenderMode(editor: EditorMode): IsleRenderMode {
  switch (editor.kind) {
    case 'placing':
      return { kind: 'placing', type: editor.type };
    case 'selected':
      return { kind: 'selected', id: editor.buildingId };
    case 'moving': {
      const isle = useIsleStore.getState().isle;
      const b = isle?.buildings.find((x) => x.id === editor.buildingId);
      if (!b) return { kind: 'idle' };
      return { kind: 'moving', id: b.id, type: b.type };
    }
    default:
      return { kind: 'idle' };
  }
}

/**
 * Mounts the Pixi isle renderer and keeps it in sync with the stores. All game
 * intent flows back through renderer callbacks into the (server-authoritative)
 * store actions — this component holds no game rules itself.
 */
export function IsleCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<IsleRenderer | null>(null);

  // Create the renderer exactly once and wire its callbacks to store actions.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    const renderer = new IsleRenderer({
      onBuildingClick: (id) => useUiStore.getState().selectBuilding(id),
      onGroundClick: () => useUiStore.getState().clearEditor(),
      onPlaceAt: async (tile) => {
        const editor = useUiStore.getState().editor;
        if (editor.kind !== 'placing') return;
        const id = await useIsleStore.getState().place(editor.type, tile);
        if (!id) {
          const err = useIsleStore.getState().error;
          if (err) toast('error', err);
        }
        // Stay in placing mode for rapid building; the palette/Esc cancels it.
      },
      onMoveTo: async (buildingId, tile) => {
        const ok = await useIsleStore.getState().move(buildingId, tile);
        if (ok) useUiStore.getState().selectBuilding(buildingId);
        else {
          const err = useIsleStore.getState().error;
          if (err) toast('error', err);
        }
      },
    });

    void renderer.mount(container).then(() => {
      if (disposed) {
        renderer.destroy();
        return;
      }
      rendererRef.current = renderer;
      const { isle } = useIsleStore.getState();
      if (isle) renderer.setBuildings(isle.buildings);
      renderer.setMode(toRenderMode(useUiStore.getState().editor));
    });

    return () => {
      disposed = true;
      rendererRef.current?.destroy();
      rendererRef.current = null;
    };
  }, []);

  // Push building changes into the renderer.
  useEffect(() => {
    const unsub = useIsleStore.subscribe((state, prev) => {
      if (state.isle !== prev.isle && state.isle) rendererRef.current?.setBuildings(state.isle.buildings);
    });
    return unsub;
  }, []);

  // Push editor-mode changes into the renderer.
  useEffect(() => {
    const unsub = useUiStore.subscribe((state, prev) => {
      if (state.editor !== prev.editor) rendererRef.current?.setMode(toRenderMode(state.editor));
    });
    return unsub;
  }, []);

  // Allow Esc to cancel placing/moving/selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().clearEditor();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return <div ref={containerRef} className="absolute inset-0" />;
}
