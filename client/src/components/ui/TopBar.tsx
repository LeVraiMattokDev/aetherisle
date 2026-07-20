import { useAuthStore } from '../../store/authStore';
import { useUiStore, type View } from '../../store/uiStore';
import { ResourceBar } from './ResourceBar';

function NavButton({ view, label }: { view: View; label: string }) {
  const current = useUiStore((s) => s.view);
  const setView = useUiStore((s) => s.setView);
  const active = current === view;
  return (
    <button
      onClick={() => setView(view)}
      className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
        active ? 'bg-aether text-abyss shadow-glow' : 'bg-panel/60 text-slate-300 hover:bg-panel'
      }`}
    >
      {label}
    </button>
  );
}

export function TopBar() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  return (
    <header className="z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-sky/70 px-4 py-2 backdrop-blur">
      <div className="flex items-center gap-3">
        <span className="text-lg font-bold tracking-wide text-aether">Aether Isle</span>
        <nav className="flex items-center gap-2">
          <NavButton view="village" label="🏝 Village" />
          <NavButton view="battle" label="⚔ Raid" />
        </nav>
      </div>

      <div className="flex items-center gap-3">
        <ResourceBar />
        <div className="flex items-center gap-2">
          <span className="hidden text-sm text-slate-400 sm:inline">{user?.username}</span>
          <button onClick={() => void logout()} className="btn-ghost px-3 py-1.5 text-sm">
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
