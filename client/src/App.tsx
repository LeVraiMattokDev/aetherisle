import { useEffect } from 'react';
import { useSocket } from './hooks/useSocket';
import { useAuthStore } from './store/authStore';
import { useIsleStore } from './store/isleStore';
import { useUiStore } from './store/uiStore';
import { SkyBackground } from './components/game/SkyBackground';
import { TopBar } from './components/ui/TopBar';
import { Toaster } from './components/ui/Toaster';
import LoginPage from './pages/LoginPage';
import VillagePage from './pages/VillagePage';
import BattlePage from './pages/BattlePage';

function Splash() {
  return (
    <div className="flex h-full items-center justify-center text-aether">
      <div className="animate-pulse text-lg font-semibold tracking-wide">Loading Aether Isle…</div>
    </div>
  );
}

function AuthedApp() {
  const view = useUiStore((s) => s.view);
  const loadIsle = useIsleStore((s) => s.load);
  useSocket();

  useEffect(() => {
    void loadIsle();
  }, [loadIsle]);

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <main className="relative flex-1 overflow-hidden">
        {view === 'village' ? <VillagePage /> : <BattlePage />}
      </main>
    </div>
  );
}

export default function App() {
  const status = useAuthStore((s) => s.status);
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <>
      <div className="fixed inset-0 -z-10">
        <SkyBackground />
      </div>
      {status === 'authenticated' ? (
        <AuthedApp />
      ) : status === 'guest' ? (
        <LoginPage />
      ) : (
        <Splash />
      )}
      <Toaster />
    </>
  );
}
