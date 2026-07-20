import { IsleCanvas } from '../components/game/IsleCanvas';
import { BuildMenu } from '../components/ui/BuildMenu';
import { BuildingInspector } from '../components/ui/BuildingInspector';
import { useIsleStore } from '../store/isleStore';
import { useUiStore } from '../store/uiStore';

export default function VillagePage() {
  const editor = useUiStore((s) => s.editor);
  const clearEditor = useUiStore((s) => s.clearEditor);
  const loading = useIsleStore((s) => s.loading);
  const isle = useIsleStore((s) => s.isle);

  const placing = editor.kind === 'placing' || editor.kind === 'moving';

  return (
    <div className="absolute inset-0">
      <IsleCanvas />

      {/* Build palette (left) */}
      <div className="absolute left-3 top-3 max-h-[calc(100%-1.5rem)] overflow-y-auto">
        <BuildMenu />
      </div>

      {/* Selected-building inspector (right) */}
      <div className="absolute right-3 top-3">
        <BuildingInspector />
      </div>

      {/* Placing / moving helper banner */}
      {placing && (
        <div className="card absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-4 px-4 py-2 text-sm">
          <span className="text-slate-200">
            {editor.kind === 'placing'
              ? 'Tap a tile to place · drag to pan · scroll to zoom'
              : 'Tap a destination tile to move here'}
          </span>
          <button onClick={clearEditor} className="btn-ghost px-3 py-1 text-sm">
            Cancel (Esc)
          </button>
        </div>
      )}

      {loading && !isle && (
        <div className="absolute inset-0 grid place-items-center bg-abyss/50 text-aether">
          Loading your isle…
        </div>
      )}
    </div>
  );
}
