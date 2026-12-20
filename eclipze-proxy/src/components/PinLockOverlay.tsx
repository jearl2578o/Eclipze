import React, { useState } from 'react';
import { Lock } from 'lucide-react';

interface PinLockOverlayProps {
  expectedPin: string;
  onUnlock: () => void;
}

export const PinLockOverlay: React.FC<PinLockOverlayProps> = ({ expectedPin, onUnlock }) => {
  const [entry, setEntry] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (entry === expectedPin) {
      setError(false);
      onUnlock();
    } else {
      setError(true);
      setEntry('');
    }
  };

  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xs p-6 rounded-2xl bg-[#11111b] border border-white/10 text-center space-y-4"
      >
        <div className="w-11 h-11 mx-auto rounded-xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-white">Session Locked</h2>
          <p className="text-xs text-slate-400 mt-1">Enter your PIN passcode to resume Eclipze Proxy</p>
        </div>
        <input
          type="password"
          autoFocus
          value={entry}
          onChange={(e) => setEntry(e.target.value)}
          placeholder="PIN"
          className="w-full px-4 py-2.5 text-center font-mono tracking-widest rounded-xl bg-black/50 border border-white/10 text-white focus:outline-none focus:border-indigo-500"
        />
        {error && <p className="text-xs text-rose-400">Incorrect PIN</p>}
        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
        >
          Unlock
        </button>
      </form>
    </div>
  );
};
