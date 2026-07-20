import type { ToastKind } from '../../store/toastStore';
import { useToastStore } from '../../store/toastStore';

const KIND_STYLES: Record<ToastKind, string> = {
  info: 'border-aether/40 bg-panel text-slate-100',
  success: 'border-emerald-400/50 bg-emerald-950/70 text-emerald-100',
  warn: 'border-amber-400/50 bg-amber-950/70 text-amber-100',
  error: 'border-rose-400/50 bg-rose-950/70 text-rose-100',
};

/** Bottom-right stack of transient notifications. */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dismiss(t.id)}
          className={`pointer-events-auto rounded-xl border px-4 py-3 text-left text-sm shadow-lg transition ${KIND_STYLES[t.kind]}`}
        >
          {t.message}
        </button>
      ))}
    </div>
  );
}
