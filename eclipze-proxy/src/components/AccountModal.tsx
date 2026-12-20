import React, { useState } from 'react';
import { Crown, LogOut, ShieldCheck, Trophy, UserCheck, X } from 'lucide-react';
import { UserAccount } from '../types/proxy';

interface AccountModalProps {
  open: boolean;
  user: UserAccount | null;
  onClose: () => void;
  onAuthSuccess: (user: UserAccount, token: string) => void;
  onLogout: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({ open, user, onClose, onAuthSuccess, onLogout }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(mode === 'login' ? '/api/auth/login' : '/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
      } else {
        onAuthSuccess(data.user, data.token);
        setUsername('');
        setPassword('');
        onClose();
      }
    } catch {
      setError('Could not connect to server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl p-6 bg-white dark:bg-[#11111e] border border-slate-200 dark:border-white/15 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {user ? 'Eclipze Account' : mode === 'login' ? 'Sign In to Eclipze' : 'Create Eclipze Account'}
              </h2>
              <p className="text-[11px] text-slate-500">Syncs coins, chess ELO, music, movies, Stream & settings across the entire site</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {user ? (
          <div className="space-y-4">
            <div className="rounded-2xl p-4 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-slate-900 dark:text-white">@{user.displayName}</span>
                  {(user.isOwner || user.username === 'jae') && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-500 text-[10px] font-bold">
                      <Crown className="w-3 h-3" /> OWNER (+10% Casino Luck & House Bank)
                    </span>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 text-center">
                <div className="rounded-xl p-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10">
                  <div className="text-[10px] text-slate-500 uppercase">Coins</div>
                  <div className="text-sm font-mono font-bold text-amber-500">{user.coins.toLocaleString()}</div>
                </div>
                <div className="rounded-xl p-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10">
                  <div className="text-[10px] text-slate-500 uppercase">Chess ELO</div>
                  <div className="text-sm font-mono font-bold text-indigo-500">{user.elo ?? 1200}</div>
                </div>
                <div className="rounded-xl p-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10">
                  <div className="text-[10px] text-slate-500 uppercase">Friends</div>
                  <div className="text-sm font-mono font-bold text-emerald-500">{user.friends?.length ?? 0}</div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-emerald-500">
              <ShieldCheck className="w-4 h-4" /> All site progress auto-syncs to your account.
            </div>

            <button
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="w-full py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 text-xs font-bold inline-flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-white/5">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2 rounded-lg text-xs font-semibold ${
                  mode === 'login' ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`py-2 rounded-lg text-xs font-semibold ${
                  mode === 'register' ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                Create Account
              </button>
            </div>

            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username (3-20 chars)"
              required
              className="w-full h-11 px-3.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 4 chars)"
              required
              className="w-full h-11 px-3.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
            {error && <div className="text-xs text-rose-500 font-medium">{error}</div>}
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <Trophy className="w-4 h-4" />
              {loading ? 'Working...' : mode === 'login' ? 'Sign In & Sync Progress' : 'Register & Claim 150 Coins'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
