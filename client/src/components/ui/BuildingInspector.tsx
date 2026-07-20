import { useEffect, useState } from 'react';
import {
  BuildingType,
  getBuildingDef,
  getLevelStats,
  maxLevelFor,
  type BuildingLevelStats,
} from '@aether/shared';
import { fmtDuration, fmtNumber, secondsUntil } from '../../lib/format';
import { useIsleStore } from '../../store/isleStore';
import { useUiStore } from '../../store/uiStore';

/** Human-readable stat lines for the current level of a building. */
function statLines(stats: BuildingLevelStats): string[] {
  const lines: string[] = [`❤ ${fmtNumber(stats.hitpoints)} HP`];
  if (stats.goldPerHour) lines.push(`🪙 +${fmtNumber(stats.goldPerHour)}/h`);
  if (stats.aetherPerHour) lines.push(`❈ +${fmtNumber(stats.aetherPerHour)}/h`);
  if (stats.goldCapacity) lines.push(`🪙 +${fmtNumber(stats.goldCapacity)} cap`);
  if (stats.aetherCapacity) lines.push(`❈ +${fmtNumber(stats.aetherCapacity)} cap`);
  if (stats.damage) lines.push(`⚔ ${stats.damage} dmg · ${stats.range} rng`);
  if (stats.housing) lines.push(`⚑ +${stats.housing} housing`);
  return lines;
}

export function BuildingInspector() {
  const editor = useUiStore((s) => s.editor);
  const clearEditor = useUiStore((s) => s.clearEditor);
  const startMoving = useUiStore((s) => s.startMoving);
  const isle = useIsleStore((s) => s.isle);
  const upgrade = useIsleStore((s) => s.upgrade);
  const remove = useIsleStore((s) => s.remove);
  const busy = useIsleStore((s) => s.busy);

  // Re-render each second so the build countdown ticks.
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (editor.kind !== 'selected' || !isle) return null;
  const building = isle.buildings.find((b) => b.id === editor.buildingId);
  if (!building) return null;

  const def = getBuildingDef(building.type);
  const stats = getLevelStats(building.type, building.level);
  const isBusy = building.constructing || Boolean(building.upgradeCompleteAt);
  const maxLvl = maxLevelFor(building.type);
  const coreCap =
    building.type === BuildingType.AetherCore ? maxLvl : Math.min(maxLvl, isle.coreLevel);
  const canUpgrade = !isBusy && building.level < coreCap;
  const next = building.level < maxLvl ? getLevelStats(building.type, building.level + 1) : null;
  const remaining = secondsUntil(building.upgradeCompleteAt);
  const isCore = building.type === BuildingType.AetherCore;

  return (
    <div className="card w-64 p-3">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <h3 className="font-bold">{def.displayName}</h3>
          <span className="text-xs text-slate-400">Level {building.level}</span>
        </div>
        <button onClick={clearEditor} className="text-slate-400 hover:text-white" aria-label="Close">
          ✕
        </button>
      </div>

      <ul className="mb-3 space-y-0.5 text-sm text-slate-300">
        {statLines(stats).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>

      {isBusy ? (
        <div className="mb-2 rounded-lg bg-panel/60 px-3 py-2 text-center text-sm text-amber-200">
          ⏳ {building.constructing ? 'Building' : 'Upgrading'}… {fmtDuration(remaining)}
        </div>
      ) : next && canUpgrade ? (
        <button
          disabled={busy}
          onClick={() => void upgrade(building.id)}
          className="btn-primary mb-2 w-full text-sm"
        >
          <span>⬆ Upgrade to L{building.level + 1}</span>
          <span className="ml-auto text-[11px] tabular-nums">
            {next.cost.gold > 0 && `🪙${fmtNumber(next.cost.gold)} `}
            {next.cost.aether > 0 && `❈${fmtNumber(next.cost.aether)} `}
            · {fmtDuration(next.buildTimeSec)}
          </span>
        </button>
      ) : building.level >= maxLvl ? (
        <div className="mb-2 rounded-lg bg-panel/60 px-3 py-2 text-center text-sm text-slate-400">
          Max level reached
        </div>
      ) : (
        <div className="mb-2 rounded-lg bg-panel/60 px-3 py-2 text-center text-xs text-slate-400">
          Upgrade your Aether Core to level {building.level + 1} to raise this further.
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => startMoving(building.id)}
          disabled={busy}
          className="btn-ghost flex-1 text-sm"
        >
          ✥ Move
        </button>
        {!isCore && (
          <button
            onClick={() => void remove(building.id).then(clearEditor)}
            disabled={busy}
            className="btn flex-1 bg-rose-600/80 text-sm text-white hover:bg-rose-600"
          >
            🗑 Remove
          </button>
        )}
      </div>
    </div>
  );
}
