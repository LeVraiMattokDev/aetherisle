import { useEffect, useState } from 'react';
import { TROOPS, type BattleLogEntry } from '@aether/shared';
import { BattleCanvas } from '../components/game/BattleCanvas';
import { TROOP_COLORS } from '../game/theme';
import { battleApi } from '../api/endpoints';
import { computeHousing, housingUsed } from '../lib/army';
import { fmtNumber } from '../lib/format';
import { useBattleStore } from '../store/battleStore';
import { useIsleStore } from '../store/isleStore';
import { useUiStore } from '../store/uiStore';

function Stars({ count }: { count: number }) {
  return (
    <div className="flex justify-center gap-1 text-3xl">
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < count ? 'text-amber-300' : 'text-slate-600'}>
          ★
        </span>
      ))}
    </div>
  );
}

/** The troop palette + launch controls shown while planning an attack. */
function DeployBar() {
  const orders = useBattleStore((s) => s.orders);
  const selected = useBattleStore((s) => s.selectedTroop);
  const setSelected = useBattleStore((s) => s.setSelectedTroop);
  const undo = useBattleStore((s) => s.undoLastOrder);
  const clear = useBattleStore((s) => s.clearOrders);
  const launch = useBattleStore((s) => s.launch);
  const error = useBattleStore((s) => s.error);
  const isle = useIsleStore((s) => s.isle);

  const cap = isle ? computeHousing(isle.buildings) : 0;
  const used = housingUsed(orders);
  const over = used > cap;

  return (
    <div className="card absolute bottom-3 left-1/2 w-[min(680px,94%)] -translate-x-1/2 p-3">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-semibold text-slate-200">Deploy your army</span>
        <span className={`tabular-nums ${over ? 'text-rose-300' : 'text-slate-300'}`}>
          ⚑ {used}/{cap} housing
        </span>
      </div>

      <div className="mb-3 grid grid-cols-4 gap-2">
        {Object.values(TROOPS).map((t) => {
          const active = selected === t.type;
          return (
            <button
              key={t.type}
              onClick={() => setSelected(t.type)}
              className={`rounded-lg border px-2 py-1.5 text-left text-xs transition ${
                active ? 'border-aether bg-aether/15' : 'border-white/10 bg-panel/50 hover:bg-panel'
              }`}
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <span
                  className="inline-block h-3 w-3 rounded-full"
                  style={{ background: `#${TROOP_COLORS[t.type].toString(16).padStart(6, '0')}` }}
                />
                {t.displayName}
              </span>
              <span className="mt-0.5 block text-[11px] text-slate-400">
                ❤{t.hitpoints} ⚔{t.damage} · ⚑{t.housingSpace}
              </span>
            </button>
          );
        })}
      </div>

      {error && <p className="mb-2 rounded bg-rose-950/60 px-2 py-1 text-xs text-rose-200">{error}</p>}

      <div className="flex items-center gap-2">
        <button onClick={undo} disabled={orders.length === 0} className="btn-ghost flex-1 text-sm">
          ↶ Undo
        </button>
        <button onClick={clear} disabled={orders.length === 0} className="btn-ghost flex-1 text-sm">
          ✕ Clear
        </button>
        <button
          onClick={() => void launch()}
          disabled={orders.length === 0 || over}
          className="btn-primary flex-[2] text-sm"
        >
          ⚔ Launch assault ({orders.length})
        </button>
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-500">
        Tap the enemy isle to drop the selected unit · units strike the moment you launch.
      </p>
    </div>
  );
}

/** Enemy summary card shown top-left while planning. */
function OpponentCard() {
  const snapshot = useBattleStore((s) => s.snapshot);
  if (!snapshot) return null;
  return (
    <div className="card absolute left-3 top-3 w-56 p-3 text-sm">
      <h3 className="font-bold text-slate-100">{snapshot.ownerName}</h3>
      <p className="text-xs text-slate-400">{snapshot.name}</p>
      <div className="mt-2 space-y-0.5 text-xs">
        <div className="text-trophy">🏆 {snapshot.trophies} trophies</div>
        <div className="text-purple-300">✦ Core level {snapshot.coreLevel}</div>
        <div className="text-gold">🪙 up to {fmtNumber(snapshot.availableLoot.gold)} lootable</div>
        <div className="text-aether">❈ up to {fmtNumber(snapshot.availableLoot.aether)} lootable</div>
      </div>
    </div>
  );
}

/** Post-battle summary overlay. */
function ResultOverlay() {
  const result = useBattleStore((s) => s.result);
  const reset = useBattleStore((s) => s.reset);
  const find = useBattleStore((s) => s.find);
  const setView = useUiStore((s) => s.setView);
  if (!result) return null;

  const delta = result.trophyDelta;
  return (
    <div className="absolute inset-0 grid place-items-center bg-abyss/70">
      <div className="card w-[min(420px,92%)] p-6 text-center">
        <h2 className="mb-1 text-lg font-bold text-slate-100">Battle Report</h2>
        <Stars count={result.stars} />
        <div className="my-3 text-4xl font-black text-aether">{result.destructionPercent}%</div>
        <p className="mb-4 text-xs uppercase tracking-widest text-slate-400">Destruction</p>

        <div className="mb-5 grid grid-cols-3 gap-2 text-sm">
          <div className="rounded-lg bg-panel/60 py-2">
            <div className="text-gold">🪙 {fmtNumber(result.loot.gold)}</div>
            <div className="text-[11px] text-slate-400">gold</div>
          </div>
          <div className="rounded-lg bg-panel/60 py-2">
            <div className="text-aether">❈ {fmtNumber(result.loot.aether)}</div>
            <div className="text-[11px] text-slate-400">aether</div>
          </div>
          <div className="rounded-lg bg-panel/60 py-2">
            <div className={delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
              🏆 {delta >= 0 ? '+' : ''}
              {delta}
            </div>
            <div className="text-[11px] text-slate-400">trophies</div>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => {
              reset();
              void find();
            }}
            className="btn-primary flex-1"
          >
            Raid again
          </button>
          <button
            onClick={() => {
              reset();
              setView('village');
            }}
            className="btn-ghost flex-1"
          >
            Back to village
          </button>
        </div>
      </div>
    </div>
  );
}

/** Idle landing: find-opponent CTA + recent battle history. */
function IdleView() {
  const find = useBattleStore((s) => s.find);
  const error = useBattleStore((s) => s.error);
  const [logs, setLogs] = useState<BattleLogEntry[]>([]);

  useEffect(() => {
    void battleApi
      .logs()
      .then((r) => setLogs(r.logs))
      .catch(() => setLogs([]));
  }, []);

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-6 p-6">
      <div className="card w-full p-8 text-center">
        <h2 className="mb-2 text-2xl font-bold text-slate-100">Raid the skies</h2>
        <p className="mb-5 text-sm text-slate-400">
          We'll matchmake an enemy isle near your trophy count. Loot their vaults, earn trophies —
          but they can strike back.
        </p>
        {error && <p className="mb-3 text-sm text-rose-300">{error}</p>}
        <button onClick={() => void find()} className="btn-primary mx-auto text-lg">
          🔍 Find an opponent
        </button>
      </div>

      {logs.length > 0 && (
        <div className="card w-full p-4">
          <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-slate-400">Recent battles</h3>
          <ul className="divide-y divide-white/5 text-sm">
            {logs.map((l) => (
              <li key={l.id} className="flex items-center justify-between py-2">
                <span className="text-slate-300">
                  <span className="text-slate-500">{l.attackerName}</span> raided{' '}
                  <span className="text-slate-500">{l.defenderName}</span>
                </span>
                <span className="flex items-center gap-3 tabular-nums">
                  <span className="text-amber-300">{'★'.repeat(l.stars) || '—'}</span>
                  <span className="text-slate-400">{l.destructionPercent}%</span>
                  <span className="text-gold">🪙{fmtNumber(l.lootGold)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function BattlePage() {
  const phase = useBattleStore((s) => s.phase);

  if (phase === 'idle') return <IdleView />;
  if (phase === 'searching') {
    return (
      <div className="grid h-full place-items-center text-aether">
        <div className="animate-pulse text-lg">Scanning the skies for a target…</div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0">
      <BattleCanvas />
      {phase === 'planning' && (
        <>
          <OpponentCard />
          <DeployBar />
        </>
      )}
      {phase === 'replaying' && (
        <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-abyss/70 px-4 py-1.5 text-sm text-aether">
          ⚔ Assault underway…
        </div>
      )}
      {phase === 'result' && <ResultOverlay />}
    </div>
  );
}
