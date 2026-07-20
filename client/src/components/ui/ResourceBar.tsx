import { useProjectedResources } from '../../hooks/useProjectedResources';
import { fmtNumber } from '../../lib/format';
import { useIsleStore } from '../../store/isleStore';

function Stat({ icon, label, className }: { icon: string; label: string; className?: string }) {
  return (
    <div className={`flex items-center gap-1.5 rounded-lg bg-panel/60 px-2.5 py-1 ${className ?? ''}`}>
      <span aria-hidden>{icon}</span>
      <span className="tabular-nums font-semibold">{label}</span>
    </div>
  );
}

/** The always-visible economy + progression readout. */
export function ResourceBar() {
  const res = useProjectedResources();
  const isle = useIsleStore((s) => s.isle);
  if (!res || !isle) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Stat icon="🪙" label={`${fmtNumber(res.gold)} / ${fmtNumber(res.goldCapacity)}`} className="text-gold" />
      <Stat icon="❈" label={`${fmtNumber(res.aether)} / ${fmtNumber(res.aetherCapacity)}`} className="text-aether" />
      <Stat icon="🏆" label={String(isle.trophies)} className="text-trophy" />
      <Stat icon="✦" label={`Core ${isle.coreLevel}`} className="text-purple-300" />
    </div>
  );
}
