import { BUILDINGS, type BuildingType } from '@aether/shared';
import { fmtNumber } from '../../lib/format';
import { useIsleStore } from '../../store/isleStore';
import { useUiStore } from '../../store/uiStore';
import { buildingSprite } from '../../game/svg';

function countByType(buildings: { type: BuildingType }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const b of buildings) counts[b.type] = (counts[b.type] ?? 0) + 1;
  return counts;
}

// Cache the SVG data-URI thumbnail per building type.
const thumbs = new Map<BuildingType, string>();
function thumb(type: BuildingType): string {
  let uri = thumbs.get(type);
  if (!uri) {
    uri = `data:image/svg+xml,${encodeURIComponent(buildingSprite(type).svg)}`;
    thumbs.set(type, uri);
  }
  return uri;
}

/** The palette of buildings the player can place, gated by core level + limits. */
export function BuildMenu() {
  const isle = useIsleStore((s) => s.isle);
  const editor = useUiStore((s) => s.editor);
  const startPlacing = useUiStore((s) => s.startPlacing);
  if (!isle) return null;

  const counts = countByType(isle.buildings);

  return (
    <div className="card w-64 p-3">
      <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-slate-400">Build</h3>
      <div className="grid grid-cols-1 gap-1.5">
        {Object.values(BUILDINGS).map((def) => {
          const cost = def.levels[0]!.cost;
          const count = counts[def.type] ?? 0;
          const maxIdx = Math.min(isle.coreLevel, def.maxCountByCoreLevel.length) - 1;
          const max = def.maxCountByCoreLevel[Math.max(0, maxIdx)] ?? 0;
          const lockedByCore = isle.coreLevel < def.minCoreLevel;
          const atMax = count >= max;
          const disabled = lockedByCore || atMax;
          const selected = editor.kind === 'placing' && editor.type === def.type;

          return (
            <button
              key={def.type}
              disabled={disabled}
              onClick={() => startPlacing(def.type)}
              title={lockedByCore ? `Requires Core ${def.minCoreLevel}` : atMax ? 'Limit reached' : ''}
              className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-sm transition ${
                selected
                  ? 'border-aether bg-aether/15'
                  : 'border-white/10 bg-panel/50 hover:bg-panel disabled:opacity-40 disabled:hover:bg-panel/50'
              }`}
            >
              <span className="flex items-center gap-2">
                <img
                  src={thumb(def.type)}
                  alt=""
                  className="h-10 w-10 shrink-0 object-contain drop-shadow"
                  style={{ filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.5))' }}
                />
                <span>
                  <span className="block font-semibold leading-tight">{def.displayName}</span>
                  <span className="block text-[11px] text-slate-400">
                    {count}/{max} · {def.width}×{def.height}
                  </span>
                </span>
              </span>
              <span className="text-right text-[11px] tabular-nums">
                {cost.gold > 0 && <span className="block text-gold">🪙 {fmtNumber(cost.gold)}</span>}
                {cost.aether > 0 && <span className="block text-aether">❈ {fmtNumber(cost.aether)}</span>}
                {cost.gold === 0 && cost.aether === 0 && <span className="block text-slate-400">free</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
