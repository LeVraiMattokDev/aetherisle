import { useState, type FormEvent } from 'react';
import { useAuthStore } from '../store/authStore';

/** Sign-in / registration screen. Also lists the seeded demo accounts. */
export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'login') await login(username.trim(), password);
      else await register(username.trim(), password);
    } catch {
      /* error surfaced via the store */
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="card w-full max-w-md p-8">
        <h1 className="mb-1 text-center text-3xl font-black tracking-tight text-aether">Aether Isle</h1>
        <p className="mb-6 text-center text-sm text-slate-400">Sky Dominance — build, defend, and raid.</p>

        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-panel/60 p-1">
          {(['login', 'register'] as const).map((m) => (
            <button
              key={m}
              onClick={() => {
                setMode(m);
                clearError();
              }}
              className={`rounded-lg py-2 text-sm font-semibold capitalize transition ${
                mode === m ? 'bg-aether text-abyss' : 'text-slate-300 hover:text-white'
              }`}
            >
              {m === 'login' ? 'Sign in' : 'Create account'}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
              Username
            </span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              minLength={3}
              maxLength={20}
              required
              className="w-full rounded-lg border border-white/10 bg-abyss/60 px-3 py-2 outline-none focus:border-aether"
              placeholder="skybaron"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
              Password
            </span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={8}
              required
              className="w-full rounded-lg border border-white/10 bg-abyss/60 px-3 py-2 outline-none focus:border-aether"
              placeholder="At least 8 characters"
            />
          </label>

          {error && <p className="rounded-lg bg-rose-950/60 px-3 py-2 text-sm text-rose-200">{error}</p>}

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account & claim isle'}
          </button>
        </form>

        <p className="mt-5 rounded-lg bg-panel/40 px-3 py-2 text-center text-xs text-slate-400">
          Try a seeded demo base — username <span className="text-aether">nimbus</span> /{' '}
          <span className="text-aether">stormforge</span>, password{' '}
          <span className="text-aether">password123</span>.
        </p>
      </div>
    </div>
  );
}
