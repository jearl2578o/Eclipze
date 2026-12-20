import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  User,
  LogOut,
  Gift,
  Trophy,
  Send,
  History,
  Flame,
  Bomb,
  Gem,
  Dices,
  Sparkles,
  Rocket,
  Spade,
  Disc,
  Crown,
  Landmark,
  HelpCircle,
  Layers,
  Award,
  Clock,
  Lock,
  Trash2,
  X,
  SlidersHorizontal,
  KeyRound,
  ShoppingBag,
  Check,
} from 'lucide-react';
import { ChessMatchRecord, FriendSummary, ProxySettings, UserAccount } from '../types/proxy';
import { ChessCasinoPanel } from './ChessCasinoPanel';

interface CasinoViewProps {
  authToken: string | null;
  currentUser: UserAccount | null;
  friends: FriendSummary[];
  settings?: ProxySettings;
  onUpdateSettings?: (patch: Partial<ProxySettings>) => void;
  onAuthSuccess: (token: string, user: UserAccount) => void;
  onUpdateUser: (user: UserAccount) => void;
  onLogout: () => void;
  onOpenAuth: () => void;
  onShareChessReview: (record: ChessMatchRecord) => void;
  onChallengeFriend: (friendUsername: string, wager: number) => void;
}

type CasinoGameId =
  | 'blackjack'
  | 'coinflip'
  | 'roulette'
  | 'slots'
  | 'crash'
  | 'mines'
  | 'dice'
  | 'hilo'
  | 'chess'
  | 'shop';

interface LeaderboardEntry {
  username: string;
  displayName: string;
  coins: number;
  elo?: number;
  totalWon: number;
}

interface HouseBankData {
  houseBankCoins: number;
  lifetimeCollected?: number;
  recentDeposits?: Array<{ from: string; game: string; amount: number; at: number }>;
}

interface OwnerRuleEntry {
  id: string;
  game: string;
  target: string;
  percentage: number;
  updatedAt: number;
}

interface OwnerPlayerRow {
  username: string;
  displayName: string;
  coins: number;
  elo: number;
  totalWagered: number;
  totalWon: number;
}

interface OwnerPanelSnapshot {
  bank: HouseBankData;
  rigRules: OwnerRuleEntry[];
  auditLog: Array<{ id: string; action: string; detail: string; at: number }>;
  players: OwnerPlayerRow[];
}

const MIN_BET = 10;
const COOLDOWN_MS = 6 * 60 * 60 * 1000;

const ADJUSTABLE_GAMES = [
  { value: 'all', label: 'All Games' },
  { value: 'Blackjack', label: 'Blackjack' },
  { value: 'Coin Flip', label: 'Coin Flip' },
  { value: 'Roulette', label: 'Roulette' },
  { value: 'Slot Machine', label: 'Slot Machine' },
  { value: 'Crash Rocket', label: 'Crash Rocket' },
  { value: 'Mines 5x5', label: 'Mines 5x5' },
  { value: 'Cosmic Dice', label: 'Cosmic Dice' },
  { value: 'Hi-Lo Card', label: 'Hi-Lo Card' },
];

const PeasantIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7 9c0-2.8 2.2-5 5-5s5 2.2 5 5H7Z" />
    <path d="M5 9h14" />
    <circle cx="12" cy="12.5" r="2.6" />
    <path d="M6.5 20c.8-3 2.8-4.5 5.5-4.5s4.7 1.5 5.5 4.5" />
  </svg>
);

function getDynamicBetTiers(balance: number): Array<{ label: string; value: number }> {
  const b = Math.max(0, Math.floor(balance));
  if (b < MIN_BET) return [{ label: `Min ${MIN_BET}`, value: MIN_BET }];
  let base: number[];
  if (b <= 35) base = [10, 15, 20, 25];
  else if (b <= 100) base = [10, 20, 35, 50];
  else if (b <= 400) base = [25, 50, 100, 200];
  else if (b <= 1500) base = [50, 150, 350, 750];
  else if (b <= 10000) base = [100, 500, 1000, 2500];
  else base = [500, 2500, 5000, 10000];

  const valid = base.filter((v) => v <= b && v >= MIN_BET);
  const tiers = valid.map((v) => ({ label: v.toLocaleString(), value: v }));
  if (!valid.includes(b)) {
    tiers.push({ label: `Max (${b.toLocaleString()})`, value: b });
  }
  return tiers;
}

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CasinoView: React.FC<CasinoViewProps> = ({
  authToken,
  currentUser,
  friends,
  settings,
  onUpdateSettings,
  onAuthSuccess,
  onUpdateUser,
  onLogout,
  onOpenAuth,
  onShareChessReview,
  onChallengeFriend,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [activeGame, setActiveGame] = useState<CasinoGameId>('blackjack');
  const [guestCoins, setGuestCoins] = useState(150);
  const effectiveCoins = currentUser ? currentUser.coins : guestCoins;
  const isJae = Boolean(currentUser && (currentUser.isOwner || currentUser.username === 'jae'));

  // Owner +10% Boost toggle (defaults ON for JAE, hidden from all non-JAE users)
  const [boostActive, setBoostActive] = useState(true);

  const betTiers = useMemo(() => getDynamicBetTiers(effectiveCoins), [effectiveCoins]);
  const [betAmount, setBetAmount] = useState<number>(MIN_BET);

  useEffect(() => {
    if (effectiveCoins < MIN_BET) {
      setBetAmount(MIN_BET);
    } else if (betAmount > effectiveCoins || betAmount < MIN_BET) {
      setBetAmount(Math.max(MIN_BET, Math.min(effectiveCoins, betTiers[0]?.value || MIN_BET)));
    }
  }, [effectiveCoins, betTiers, betAmount]);

  const [statusMsg, setStatusMsg] = useState('');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [giftTo, setGiftTo] = useState('');
  const [giftAmount, setGiftAmount] = useState('25');
  const [giftNote, setGiftNote] = useState('');
  const [giftStatus, setGiftStatus] = useState('');

  // Live 1-second timer tick for exact HH:MM:SS 6h bonus countdown
  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Hidden Password-Locked Owner Console (activated exclusively by triple-tapping coin badge when JAE is signed in)
  const tapTimesRef = useRef<number[]>([]);
  const [vaultModalOpen, setVaultModalOpen] = useState(false);
  const [vaultPassInput, setVaultPassInput] = useState('');
  const [vaultPassError, setVaultPassError] = useState('');
  const [vaultCode, setVaultCode] = useState<string | null>(null);
  const [vaultData, setVaultData] = useState<OwnerPanelSnapshot | null>(null);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultFeedback, setVaultFeedback] = useState('');

  const [ruleGame, setRuleGame] = useState('all');
  const [ruleTarget, setRuleTarget] = useState('all');
  const [rulePct, setRulePct] = useState(35);
  const [adjustPlayer, setAdjustPlayer] = useState('');
  const [adjustAmount, setAdjustAmount] = useState('100');
  const [adjustMode, setAdjustMode] = useState<'add' | 'set'>('add');
  const [newVaultPass, setNewVaultPass] = useState('');

  useEffect(() => {
    if (!isJae) {
      setVaultModalOpen(false);
      setVaultCode(null);
      setVaultData(null);
    }
  }, [isJae]);

  const handleHeaderCoinTap = () => {
    if (!isJae) return;
    const now = Date.now();
    const recent = [...tapTimesRef.current.filter((t) => now - t < 1200), now];
    tapTimesRef.current = recent;
    if (recent.length >= 3) {
      tapTimesRef.current = [];
      setVaultPassError('');
      setVaultFeedback('');
      setVaultModalOpen(true);
    }
  };

  const refreshOwnerState = useCallback(
    async (codeOverride?: string) => {
      const code = codeOverride || vaultCode;
      if (!authToken || !isJae || !code) return;
      try {
        const resp = await fetch('/api/owner/secret/state', {
          headers: {
            Authorization: `Bearer ${authToken}`,
            'x-owner-secret': code,
          },
        });
        if (resp.ok) {
          const snap = (await resp.json()) as OwnerPanelSnapshot;
          setVaultData(snap);
        }
      } catch {}
    },
    [authToken, isJae, vaultCode]
  );

  const unlockOwnerModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !isJae) return;
    setVaultBusy(true);
    setVaultPassError('');
    try {
      const resp = await fetch('/api/owner/secret/unlock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ password: vaultPassInput.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.unlocked) {
        setVaultPassError(data.error || 'Incorrect password.');
      } else {
        setVaultCode(vaultPassInput.trim());
        setVaultData({
          bank: data.bank,
          rigRules: data.rigRules || [],
          auditLog: data.auditLog || [],
          players: data.players || [],
        });
        setVaultPassInput('');
      }
    } catch {
      setVaultPassError('Unable to reach server.');
    } finally {
      setVaultBusy(false);
    }
  };

  const claimVaultCoins = async () => {
    if (!authToken || !vaultCode) return;
    setVaultBusy(true);
    setVaultFeedback('');
    try {
      const resp = await fetch('/api/owner/bank/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'x-owner-secret': vaultCode,
        },
        body: JSON.stringify({ secretPassword: vaultCode }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setVaultFeedback(data.error || 'Nothing waiting to claim.');
      } else {
        if (data.user) onUpdateUser(data.user);
        await refreshOwnerState();
        setVaultFeedback(`Claimed +${Number(data.claimedAmount).toLocaleString()} coins into your wallet!`);
      }
    } catch {
      setVaultFeedback('Claim failed.');
    } finally {
      setVaultBusy(false);
    }
  };

  const saveOwnerRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !vaultCode) return;
    setVaultBusy(true);
    setVaultFeedback('');
    try {
      const resp = await fetch('/api/owner/secret/rig', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'x-owner-secret': vaultCode,
        },
        body: JSON.stringify({ game: ruleGame, target: ruleTarget, percentage: rulePct }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setVaultFeedback(data.error || 'Could not save rule.');
      } else {
        setVaultData(data);
        setVaultFeedback(`Saved ${rulePct}% rule (${ruleGame} → ${ruleTarget === 'all' ? 'All Players + New Accounts' : '@' + ruleTarget}).`);
      }
    } catch {
      setVaultFeedback('Network error updating rule.');
    } finally {
      setVaultBusy(false);
    }
  };

  const deleteOwnerRule = async (deleteId: string) => {
    if (!authToken || !vaultCode) return;
    setVaultBusy(true);
    try {
      const resp = await fetch('/api/owner/secret/rig', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'x-owner-secret': vaultCode,
        },
        body: JSON.stringify({ deleteId }),
      });
      if (resp.ok) {
        setVaultData(await resp.json());
      }
    } catch {}
    setVaultBusy(false);
  };

  const submitCoinAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !vaultCode || !adjustPlayer.trim()) return;
    setVaultBusy(true);
    setVaultFeedback('');
    try {
      const resp = await fetch('/api/owner/secret/adjust', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'x-owner-secret': vaultCode,
        },
        body: JSON.stringify({
          targetUsername: adjustPlayer.trim(),
          mode: adjustMode,
          amount: Number(adjustAmount),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setVaultFeedback(data.error || 'Adjustment failed.');
      } else {
        setVaultData({
          bank: data.bank,
          rigRules: data.rigRules || [],
          auditLog: data.auditLog || [],
          players: data.players || [],
        });
        if (adjustPlayer.trim().toLowerCase() === 'jae' && data.updatedUser) {
          onUpdateUser(data.updatedUser);
        }
        setVaultFeedback(`Updated @${adjustPlayer.trim()} balance.`);
      }
    } catch {
      setVaultFeedback('Failed to adjust balance.');
    } finally {
      setVaultBusy(false);
    }
  };

  const updateVaultPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !vaultCode || newVaultPass.trim().length < 4) return;
    setVaultBusy(true);
    setVaultFeedback('');
    try {
      const resp = await fetch('/api/owner/secret/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'x-owner-secret': vaultCode,
        },
        body: JSON.stringify({ newPassword: newVaultPass.trim() }),
      });
      const data = await resp.json();
      if (resp.ok && data.ok) {
        const nextCode = newVaultPass.trim();
        setVaultCode(nextCode);
        setNewVaultPass('');
        setVaultFeedback('Secret vault passcode updated!');
        await refreshOwnerState(nextCode);
      } else {
        setVaultFeedback(data.error || 'Could not update passcode.');
      }
    } catch {
      setVaultFeedback('Passcode update failed.');
    } finally {
      setVaultBusy(false);
    }
  };

  const refreshLeaderboard = useCallback(() => {
    fetch('/api/coins/leaderboard')
      .then((r) => r.json())
      .then((d) => setLeaderboard(d.leaderboard || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshLeaderboard();
  }, [refreshLeaderboard, currentUser?.coins]);

  const submitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput.trim(), password: passwordInput }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.token) {
        setAuthError(data.error || 'Authentication failed');
      } else {
        onAuthSuccess(data.token, data.user);
        setPasswordInput('');
        setStatusMsg(`Signed in as @${data.user.displayName}`);
      }
    } catch {
      setAuthError('Network error connecting to account server.');
    } finally {
      setAuthLoading(false);
    }
  };

  const rollServerOutcome = useCallback(
    async <T,>(game: string, params: Record<string, unknown> = {}): Promise<T | null> => {
      try {
        const resp = await fetch('/api/casino/roll', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({
            game,
            boostActive: isJae ? boostActive : false,
            params,
          }),
        });
        if (!resp.ok) return null;
        return (await resp.json()) as T;
      } catch {
        return null;
      }
    },
    [authToken, isJae, boostActive]
  );

  const applyGambleResult = useCallback(
    async (gameName: string, wager: number, netDelta: number) => {
      const safeWager = Math.max(MIN_BET, Math.floor(wager));
      if (!authToken || !currentUser) {
        setGuestCoins((c) => {
          if (c < safeWager) return c;
          return Math.max(0, c + netDelta);
        });
        return;
      }
      if (currentUser.coins < safeWager) {
        setStatusMsg(`Insufficient coins for ${safeWager} coin bet (balance: ${currentUser.coins}).`);
        return;
      }
      try {
        const resp = await fetch('/api/coins/gamble', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ game: gameName, bet: safeWager, netDelta }),
        });
        const data = await resp.json();
        if (resp.ok && data.user) {
          onUpdateUser(data.user);
          if (isJae && vaultCode) refreshOwnerState();
        }
      } catch {}
    },
    [authToken, currentUser, onUpdateUser, isJae, vaultCode, refreshOwnerState]
  );

  // Progressive Drop math matching server: 50 * min(10, bonusClaims + 1)
  const nextDropAmount = currentUser ? 50 * Math.min(10, (currentUser.bonusClaims || 0) + 1) : 50;
  const elapsedSinceBonus = currentUser ? nowTs - (currentUser.lastBonusAt || 0) : COOLDOWN_MS;
  const msRemaining = Math.max(0, COOLDOWN_MS - elapsedSinceBonus);
  const canClaimDrop = currentUser ? currentUser.coins < MIN_BET || msRemaining === 0 : guestCoins < MIN_BET;

  const claimBonus = async () => {
    setStatusMsg('');
    if (!authToken || !currentUser) {
      if (guestCoins < MIN_BET) {
        setGuestCoins(100);
        setStatusMsg('Guest bailout: +100 coins!');
      } else {
        setStatusMsg('Sign in to claim progressive 6-hour coin drops (50 → 100 → 150 → ... → 500)!');
      }
      return;
    }
    try {
      const resp = await fetch('/api/coins/bonus', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await resp.json();
      if (!resp.ok) {
        setStatusMsg(data.error || 'Drop not ready yet.');
      } else {
        onUpdateUser(data.user);
        setStatusMsg(`Claimed +${data.rewardAmount} coins! Next 6h drop is ${50 * Math.min(10, (data.user.bonusClaims || 0) + 1)} coins.`);
      }
    } catch {
      setStatusMsg('Could not reach coin drop server.');
    }
  };

  const handleGiftCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    setGiftStatus('');
    if (!authToken) {
      setGiftStatus('Sign in to send coins to friends.');
      return;
    }
    try {
      const resp = await fetch('/api/coins/gift', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          toUsername: giftTo.trim(),
          amount: Number(giftAmount),
          note: giftNote.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setGiftStatus(data.error || 'Donation failed.');
      } else {
        onUpdateUser(data.user);
        setGiftStatus(data.message || 'Coins sent!');
        setGiftTo('');
        setGiftNote('');
        refreshLeaderboard();
      }
    } catch {
      setGiftStatus('Network error sending coins.');
    }
  };

  const betTooLowOrHigh = betAmount < MIN_BET || betAmount > effectiveCoins;

  return (
    <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header + Progressive 6h Timer Drop */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            onClick={handleHeaderCoinTap}
            className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 select-none"
          >
            <Coins className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">Eclipze Casino &amp; Chess Arena</h1>
              {isJae && (
                <button
                  type="button"
                  onClick={() => setBoostActive((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-bold transition-colors ${
                    boostActive
                      ? 'bg-amber-500/15 border-amber-500/45 text-amber-400 hover:bg-amber-500/25'
                      : 'bg-slate-200 dark:bg-zinc-700/80 border-slate-400/40 text-slate-500 dark:text-zinc-300 hover:bg-slate-300 dark:hover:bg-zinc-600'
                  }`}
                >
                  {boostActive ? (
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <PeasantIcon className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>+10% Boost</span>
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Min bet {MIN_BET} coins · 8 classic table &amp; arcade games + 10m Skill Chess &amp; ELO
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-500" />
            <span className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {effectiveCoins.toLocaleString()} Coins
            </span>
          </div>

          <button
            onClick={claimBonus}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              canClaimDrop
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-slate-200 dark:bg-white/[0.07] text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-white/10'
            }`}
            title="Reward grows by +50 every claim (50 -> 100 -> 150 -> ... -> 500 cap)"
          >
            {canClaimDrop ? <Gift className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5 text-amber-500" />}
            {canClaimDrop
              ? `Claim +${nextDropAmount} Drop`
              : `Next +${nextDropAmount} in ${formatCountdown(msRemaining)}`}
          </button>

          {currentUser && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10">
              <User className="w-3.5 h-3.5 text-indigo-500" />
              <span className="text-xs font-semibold text-slate-900 dark:text-white">@{currentUser.displayName}</span>
              <span className="text-[10px] font-mono text-amber-500">{currentUser.elo || 1200} ELO</span>
              <button onClick={onLogout} className="text-slate-400 hover:text-rose-500 ml-1" title="Sign out">
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-indigo-600/15 border border-indigo-500/30 text-xs font-medium text-indigo-600 dark:text-indigo-300">
          {statusMsg}
        </div>
      )}

      {/* Account Sign-In Banner */}
      {!currentUser && (
        <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-md">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <User className="w-4 h-4 text-indigo-500" />
              {authMode === 'register' ? 'Create Account (150 Starting Coins)' : 'Sign In to Sync Site-Wide Progress'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in to save coins, chess ELO &amp; reviews, progressive 6h drops, and donate coins to friends.
            </p>
          </div>

          <form onSubmit={submitAuth} className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 dark:bg-white/5 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`px-2.5 py-1 rounded-md font-medium ${authMode === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('register')}
                className={`px-2.5 py-1 rounded-md font-medium ${authMode === 'register' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                Register
              </button>
            </div>
            <input
              type="text"
              required
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              placeholder="Username"
              className="w-36 px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none"
            />
            <input
              type="password"
              required
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Password"
              className="w-32 px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={authLoading}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              {authLoading ? '...' : authMode === 'register' ? 'Register' : 'Sign In'}
            </button>
            {authError && <span className="text-xs text-rose-500 w-full">{authError}</span>}
          </form>
        </div>
      )}

      {/* Casino Game Tabs + Min 10 Bet Controls */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'blackjack', label: 'Blackjack', icon: Spade },
              { id: 'coinflip', label: 'Coin Flip', icon: Coins },
              { id: 'roulette', label: 'Roulette', icon: Disc },
              { id: 'slots', label: 'Slot Machine', icon: Sparkles },
              { id: 'crash', label: 'Crash Rocket', icon: Rocket },
              { id: 'mines', label: 'Mines 5x5', icon: Bomb },
              { id: 'dice', label: 'Cosmic Dice', icon: Dices },
              { id: 'hilo', label: 'Hi-Lo Card', icon: Layers },
              { id: 'chess', label: 'Chess (10m · ELO)', icon: Award },
              { id: 'shop', label: 'Cosmetics Shop', icon: ShoppingBag },
            ] as const).map((g) => {
              const Icon = g.icon;
              return (
                <button
                  key={g.id}
                  onClick={() => setActiveGame(g.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeGame === g.id
                      ? g.id === 'chess'
                        ? 'bg-emerald-600 text-white'
                        : g.id === 'shop'
                        ? 'eclipze-accent-bg text-white'
                        : 'bg-amber-500 text-slate-950'
                      : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {g.label}
                </button>
              );
            })}
          </div>

          {/* Dynamic Bet Controls (Enforces >= 10 minimum bet) */}
          {activeGame !== 'chess' && activeGame !== 'shop' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                Bet ({betAmount} · Min {MIN_BET}):
              </span>
              {betTiers.map((tier) => {
                const disabled = effectiveCoins < MIN_BET || tier.value > effectiveCoins;
                return (
                  <button
                    key={tier.label}
                    onClick={() => setBetAmount(Math.min(effectiveCoins, Math.max(MIN_BET, tier.value)))}
                    disabled={disabled}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold tabular-nums transition-colors whitespace-nowrap disabled:opacity-40 ${
                      betAmount === tier.value
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {tier.label}
                  </button>
                );
              })}
              <button
                onClick={() => setBetAmount((b) => Math.max(MIN_BET, Math.min(effectiveCoins, Math.floor(b / 2))))}
                disabled={effectiveCoins < MIN_BET || betAmount <= MIN_BET}
                className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-40"
                title="Halve wager (clamped at 10 coin minimum)"
              >
                1/2
              </button>
              <button
                onClick={() => setBetAmount((b) => Math.max(MIN_BET, Math.min(effectiveCoins, b * 2)))}
                disabled={effectiveCoins < MIN_BET || betAmount * 2 > effectiveCoins}
                className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-40"
                title={betAmount * 2 > effectiveCoins ? 'Exceeds balance' : 'Double bet'}
              >
                2x
              </button>
            </div>
          )}
        </div>

        {betTooLowOrHigh && activeGame !== 'chess' && activeGame !== 'shop' && (
          <div className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs font-semibold text-rose-500">
            Minimum bet is {MIN_BET} coins. Claim your progressive drop above if your balance is below {MIN_BET}!
          </div>
        )}

        {/* Active Game Area */}
        <div className="py-2">
          {activeGame === 'shop' && (
            <CosmeticsShopPanel
              coins={effectiveCoins}
              settings={settings}
              onUpdateSettings={onUpdateSettings}
              onSpendCoins={(cost, label) => {
                if (effectiveCoins < cost) return false;
                if (currentUser) {
                  onUpdateUser({ ...currentUser, coins: currentUser.coins - cost });
                } else {
                  setGuestCoins((c) => Math.max(0, c - cost));
                }
                setStatusMsg(`Unlocked & equipped ${label}!`);
                return true;
              }}
            />
          )}
          {activeGame === 'blackjack' && (
            <BlackjackTable coins={effectiveCoins} bet={betAmount} onRoll={rollServerOutcome} onSettle={(w, d) => applyGambleResult('Blackjack', w, d)} />
          )}
          {activeGame === 'coinflip' && (
            <CoinFlipGame coins={effectiveCoins} bet={betAmount} onRoll={rollServerOutcome} onSettle={(w, d) => applyGambleResult('Coin Flip', w, d)} />
          )}
          {activeGame === 'roulette' && (
            <RouletteGame coins={effectiveCoins} bet={betAmount} onRoll={rollServerOutcome} onSettle={(w, d) => applyGambleResult('Roulette', w, d)} />
          )}
          {activeGame === 'crash' && (
            <CrashGame coins={effectiveCoins} bet={betAmount} onRoll={rollServerOutcome} onSettle={(w, d) => applyGambleResult('Crash', w, d)} />
          )}
          {activeGame === 'mines' && (
            <MinesGame coins={effectiveCoins} bet={betAmount} onRoll={rollServerOutcome} onSettle={(w, d) => applyGambleResult('Mines', w, d)} />
          )}
          {activeGame === 'dice' && (
            <DiceGame coins={effectiveCoins} bet={betAmount} onRoll={rollServerOutcome} onSettle={(w, d) => applyGambleResult('Dice', w, d)} />
          )}
          {activeGame === 'slots' && (
            <SlotsGame coins={effectiveCoins} bet={betAmount} onRoll={rollServerOutcome} onSettle={(w, d) => applyGambleResult('Slots', w, d)} />
          )}
          {activeGame === 'hilo' && (
            <HiLoGame coins={effectiveCoins} bet={betAmount} onRoll={rollServerOutcome} onSettle={(w, d) => applyGambleResult('Hi-Lo', w, d)} />
          )}
          {activeGame === 'chess' && (
            <ChessCasinoPanel
              user={currentUser}
              token={authToken}
              friends={friends}
              onUserUpdate={onUpdateUser}
              onShareReview={onShareChessReview}
              onChallengeFriend={onChallengeFriend}
              onOpenAuth={onOpenAuth}
            />
          )}
        </div>
      </div>

      {/* Bottom Grid: Send Coins (with 1-click Friends) + Leaderboard + Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Send className="w-4 h-4 text-emerald-500" />
            Send &amp; Donate Coins
          </h2>

          {friends.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500">Quick Pick a Friend:</div>
              <div className="flex flex-wrap gap-1.5">
                {friends.map((f) => (
                  <button
                    key={f.username}
                    type="button"
                    onClick={() => setGiftTo(f.displayName)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      giftTo.toLowerCase() === f.username
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    @{f.displayName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleGiftCoins} className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Recipient Username</label>
              <input
                type="text"
                required
                value={giftTo}
                onChange={(e) => setGiftTo(e.target.value)}
                placeholder="@friend_username"
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Coin Amount</label>
              <input
                type="number"
                min="1"
                required
                value={giftAmount}
                onChange={(e) => setGiftAmount(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Note (Optional)</label>
              <input
                type="text"
                value={giftNote}
                onChange={(e) => setGiftNote(e.target.value)}
                placeholder="GGs! Here's some coins"
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
            >
              Send Coins
            </button>
            {giftStatus && <p className="text-xs text-indigo-500">{giftStatus}</p>}
          </form>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            Richest Players &amp; ELO Leaderboard
          </h2>
          {leaderboard.length === 0 ? (
            <p className="text-xs text-slate-500">Register an account to appear on the leaderboard.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-60 overflow-auto">
              {leaderboard.map((entry, idx) => (
                <div key={entry.username} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-slate-400 w-5">#{idx + 1}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">@{entry.displayName}</span>
                    <span className="text-[10px] font-mono text-slate-400">{entry.elo || 1200} ELO</span>
                  </div>
                  <span className="font-mono font-bold text-amber-500 tabular-nums">
                    {entry.coins.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-500" />
            Account Coin Ledger
          </h2>
          {!currentUser || currentUser.transactions.length === 0 ? (
            <p className="text-xs text-slate-500">
              {currentUser ? 'No coin transactions yet.' : 'Sign in to view your saved coin ledger.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06] max-h-60 overflow-auto">
              {currentUser.transactions.slice(0, 15).map((tx) => (
                <div key={tx.id} className="py-2 flex items-center justify-between text-xs gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 dark:text-slate-200 truncate">{tx.note || tx.type}</div>
                    <div className="text-[10px] text-slate-400">{new Date(tx.at).toLocaleTimeString()}</div>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums shrink-0 ${
                      tx.amount >= 0 ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Password-Locked Owner Admin Modal (JAE Only) */}
      {isJae && vaultModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#11111b] border border-amber-500/40 text-white shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <Lock className="w-5 h-5 text-amber-400" />
                <h2 className="text-base font-bold text-amber-400">Owner Vault &amp; Table Controls</h2>
              </div>
              <button
                onClick={() => setVaultModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!vaultCode || !vaultData ? (
              <form onSubmit={unlockOwnerModal} className="max-w-sm mx-auto py-8 space-y-4 text-center">
                <KeyRound className="w-8 h-8 text-amber-400 mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-sm font-bold">Enter Secret Passcode</h3>
                  <p className="text-xs text-slate-400">Restricted to @JAE</p>
                </div>
                <input
                  type="password"
                  required
                  autoFocus
                  value={vaultPassInput}
                  onChange={(e) => setVaultPassInput(e.target.value)}
                  placeholder="Vault Passcode"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-sm text-center font-mono focus:outline-none focus:border-amber-400"
                />
                {vaultPassError && <div className="text-xs text-rose-400">{vaultPassError}</div>}
                <button
                  type="submit"
                  disabled={vaultBusy}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
                >
                  {vaultBusy ? 'Verifying...' : 'Unlock Vault'}
                </button>
              </form>
            ) : (
              <div className="space-y-5">
                {vaultFeedback && (
                  <div className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-semibold text-amber-300">
                    {vaultFeedback}
                  </div>
                )}

                {/* 1. House Reserve Vault */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-amber-500/15 to-orange-500/10 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-amber-400">
                      <Landmark className="w-4 h-4" />
                      Collected House Vault (Player Losses)
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Losses from other players accumulate here. Your own losses to bots/house are never added.
                    </p>
                    {vaultData.bank.recentDeposits && vaultData.bank.recentDeposits.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {vaultData.bank.recentDeposits.slice(0, 6).map((d, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded bg-black/40 text-[10px] font-mono text-amber-300">
                            @{d.from} · {d.game} (+{d.amount})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="px-3.5 py-2 rounded-xl bg-black/40 border border-amber-500/30 text-right">
                      <div className="text-[10px] text-slate-400">Waiting</div>
                      <div className="font-mono text-lg font-black text-amber-400 tabular-nums">
                        {(vaultData.bank.houseBankCoins || 0).toLocaleString()}
                      </div>
                    </div>
                    <button
                      onClick={claimVaultCoins}
                      disabled={vaultBusy || (vaultData.bank.houseBankCoins || 0) <= 0}
                      className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-40"
                    >
                      Claim All
                    </button>
                  </div>
                </div>

                {/* 2. Per-Game / Per-Player Edge Control */}
                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-indigo-400">
                    <SlidersHorizontal className="w-4 h-4" />
                    House Advantage Adjustments (Applies to Existing + Future Accounts, Never JAE)
                  </div>

                  <form onSubmit={saveOwnerRule} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] text-slate-400 mb-1">Game</label>
                      <select
                        value={ruleGame}
                        onChange={(e) => setRuleGame(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
                      >
                        {ADJUSTABLE_GAMES.map((g) => (
                          <option key={g.value} value={g.value} className="bg-slate-900">
                            {g.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-[11px] text-slate-400 mb-1">Target Player</label>
                      <select
                        value={ruleTarget}
                        onChange={(e) => setRuleTarget(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
                      >
                        <option value="all" className="bg-slate-900">
                          All Players + New Accounts (Excl. JAE)
                        </option>
                        {vaultData.players
                          .filter((p) => p.username !== 'jae')
                          .map((p) => (
                            <option key={p.username} value={p.username} className="bg-slate-900">
                              @{p.displayName} ({p.coins.toLocaleString()} coins)
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="sm:col-span-4">
                      <label className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>House Edge</span>
                        <span className="font-mono font-bold text-amber-400">{rulePct}%</span>
                      </label>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={rulePct}
                        onChange={(e) => setRulePct(Number(e.target.value))}
                        className="w-full accent-amber-400"
                      />
                    </div>

                    <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex gap-1.5">
                        {[15, 25, 50, 75, 100].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setRulePct(pct)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold ${
                              rulePct === pct ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <button
                        type="submit"
                        disabled={vaultBusy}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold disabled:opacity-50"
                      >
                        Apply Rule
                      </button>
                    </div>
                  </form>

                  {vaultData.rigRules.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <div className="text-[11px] font-semibold text-slate-400">Active Rules ({vaultData.rigRules.length})</div>
                      <div className="divide-y divide-white/10 max-h-40 overflow-y-auto">
                        {vaultData.rigRules.map((r) => (
                          <div key={r.id} className="py-2 flex items-center justify-between text-xs">
                            <div>
                              <span className="font-bold text-white">{r.game === 'all' ? 'All Games' : r.game}</span>
                              <span className="text-slate-400 mx-1.5">→</span>
                              <span className="text-amber-300 font-semibold">
                                {r.target === 'all' ? 'All Players + Future Accounts' : `@${r.target}`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono font-bold">
                                {r.percentage}%
                              </span>
                              <button
                                onClick={() => deleteOwnerRule(r.id)}
                                className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-rose-400"
                                title="Remove Rule"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Player Coin Manager + Vault Passcode */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <form onSubmit={submitCoinAdjust} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
                    <div className="text-xs font-bold text-emerald-400">Player Balance Editor</div>
                    <select
                      value={adjustPlayer}
                      onChange={(e) => setAdjustPlayer(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
                    >
                      <option value="" className="bg-slate-900">Select Player...</option>
                      {vaultData.players.map((p) => (
                        <option key={p.username} value={p.username} className="bg-slate-900">
                          @{p.displayName} ({p.coins.toLocaleString()} coins)
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-2">
                      <select
                        value={adjustMode}
                        onChange={(e) => setAdjustMode(e.target.value as 'add' | 'set')}
                        className="px-2.5 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
                      >
                        <option value="add" className="bg-slate-900">Add +/-</option>
                        <option value="set" className="bg-slate-900">Set Exact</option>
                      </select>
                      <input
                        type="number"
                        required
                        value={adjustAmount}
                        onChange={(e) => setAdjustAmount(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs font-mono text-white"
                      />
                      <button
                        type="submit"
                        disabled={vaultBusy}
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                      >
                        Save
                      </button>
                    </div>
                  </form>

                  <form onSubmit={updateVaultPasscode} className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5">
                    <div className="text-xs font-bold text-amber-400">Change Vault Passcode</div>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={newVaultPass}
                        onChange={(e) => setNewVaultPass(e.target.value)}
                        placeholder="New passcode (4+ chars)"
                        className="flex-1 px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
                      />
                      <button
                        type="submit"
                        disabled={vaultBusy}
                        className="px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
                      >
                        Update
                      </button>
                    </div>
                    {vaultData.auditLog.length > 0 && (
                      <div className="text-[11px] text-slate-400 truncate pt-1">
                        Last: {vaultData.auditLog[0].action} ({vaultData.auditLog[0].detail})
                      </div>
                    )}
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface ChanceGameProps {
  coins: number;
  bet: number;
  onRoll: <T>(game: string, params?: Record<string, unknown>) => Promise<T | null>;
  onSettle: (w: number, d: number) => void;
}

/* ---------------- 1. BLACKJACK (With Animated Card Reveals + Server Outcome Hook) ---------------- */
interface Card { rank: string; suit: string; val: number }
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS: Array<[string, number]> = [
  ['A', 11], ['2', 2], ['3', 3], ['4', 4], ['5', 5], ['6', 6], ['7', 7], ['8', 8], ['9', 9], ['10', 10], ['J', 10], ['Q', 10], ['K', 10],
];

function drawCard(): Card {
  const [rank, val] = RANKS[Math.floor(Math.random() * RANKS.length)];
  const suit = SUITS[Math.floor(Math.random() * SUITS.length)];
  return { rank, suit, val };
}

function handTotal(cards: Card[]): number {
  let sum = cards.reduce((a, c) => a + c.val, 0);
  let aces = cards.filter((c) => c.rank === 'A').length;
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces--;
  }
  return sum;
}

const BlackjackTable: React.FC<ChanceGameProps> = ({ coins, bet, onRoll, onSettle }) => {
  const [playerHand, setPlayerHand] = useState<Card[]>([]);
  const [dealerHand, setDealerHand] = useState<Card[]>([]);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [result, setResult] = useState('');
  const [activeBet, setActiveBet] = useState(bet);
  const [showDoubleHelp, setShowDoubleHelp] = useState(false);

  const finishDealer = async (pHand: Card[], dStart: Card[], wager: number) => {
    const luck = await onRoll<{ favorHouse: boolean; favorOwner: boolean }>('blackjack_luck');
    const pTotal = handTotal(pHand);
    const dHand = [...dStart];
    while (handTotal(dHand) < 17) {
      if (luck?.favorHouse && pTotal <= 21) {
        const needed = pTotal + 1 - handTotal(dHand);
        const match = RANKS.find(([, val]) => val >= needed && handTotal(dHand) + val <= 21);
        if (match) {
          dHand.push({ rank: match[0], suit: SUITS[0], val: match[1] });
          continue;
        }
      }
      dHand.push(drawCard());
    }
    if (luck?.favorOwner && pTotal <= 21 && handTotal(dHand) <= 21 && handTotal(dHand) > pTotal) {
      dHand.push({ rank: 'K', suit: '♠', val: 10 });
    }
    setDealerHand(dHand);
    const dTotal = handTotal(dHand);
    setPhase('done');

    if (pTotal > 21) {
      setResult(`Bust (${pTotal}) — Lost ${wager} coins`);
      onSettle(wager, -wager);
    } else if (dTotal > 21 || pTotal > dTotal) {
      setResult(`You Win! (${pTotal} vs ${dTotal}) +${wager} coins`);
      onSettle(wager, wager);
    } else if (pTotal === dTotal) {
      setResult(`Push (${pTotal}) — Bet returned`);
    } else {
      setResult(`Dealer Wins (${dTotal} vs ${pTotal}) — Lost ${wager} coins`);
      onSettle(wager, -wager);
    }
  };

  const startDeal = () => {
    if (bet < MIN_BET || bet > coins) return;
    const p = [drawCard(), drawCard()];
    const d = [drawCard(), drawCard()];
    setPlayerHand(p);
    setDealerHand(d);
    setActiveBet(bet);
    if (handTotal(p) === 21) {
      const bjWin = Math.floor(bet * 1.5);
      setPhase('done');
      setResult(`BLACKJACK! +${bjWin} coins!`);
      onSettle(bet, bjWin);
    } else {
      setPhase('playing');
      setResult('');
    }
  };

  const hit = () => {
    if (phase !== 'playing') return;
    const next = [...playerHand, drawCard()];
    setPlayerHand(next);
    if (handTotal(next) > 21) {
      setPhase('done');
      setResult(`Bust (${handTotal(next)}) — Lost ${activeBet} coins`);
      onSettle(activeBet, -activeBet);
    }
  };

  const doubleDown = () => {
    if (phase !== 'playing' || coins < activeBet * 2) return;
    const doubled = activeBet * 2;
    setActiveBet(doubled);
    const next = [...playerHand, drawCard()];
    setPlayerHand(next);
    void finishDealer(next, dealerHand, doubled);
  };

  const renderCards = (cards: Card[], hideSecond = false) => (
    <div className="flex flex-wrap gap-2.5 justify-center">
      {cards.map((c, idx) => {
        const hidden = hideSecond && idx === 1;
        const red = c.suit === '♥' || c.suit === '♦';
        return (
          <div
            key={`${idx}-${hidden ? 'back' : `${c.rank}${c.suit}`}`}
            style={{ animationDelay: `${idx * 70}ms` }}
            className={`w-16 h-24 rounded-xl border-2 flex flex-col items-center justify-between p-1.5 font-mono font-bold shadow-md animate-card-reveal ${
              hidden
                ? 'bg-gradient-to-br from-indigo-700 via-violet-800 to-indigo-900 border-indigo-400/60 text-indigo-200 justify-center'
                : `bg-white border-slate-300 ${red ? 'text-rose-600' : 'text-slate-900'}`
            }`}
          >
            {hidden ? (
              <div className="w-10 h-14 rounded-lg border border-indigo-300/40 bg-indigo-950/50 flex items-center justify-center text-lg">
                ★
              </div>
            ) : (
              <>
                <span className="self-start text-xs leading-none">{c.rank}</span>
                <span className="text-2xl leading-none">{c.suit}</span>
                <span className="self-end text-xs leading-none rotate-180">{c.rank}</span>
              </>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="flex flex-col items-center gap-5 py-3">
      {phase === 'idle' ? (
        <div className="text-center space-y-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Blackjack pays 3:2 · Dealer stands on 17 · Min Bet {MIN_BET}
          </p>
          <button
            onClick={startDeal}
            disabled={bet < MIN_BET || bet > coins}
            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-40"
          >
            Deal Hand ({bet} Coins)
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-2 text-center">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Dealer {phase === 'done' ? `(${handTotal(dealerHand)})` : `(${dealerHand[0]?.val || '?'})`}
            </div>
            {renderCards(dealerHand, phase === 'playing')}
          </div>

          <div className="space-y-2 text-center">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Your Hand ({handTotal(playerHand)}) · Bet {activeBet}
            </div>
            {renderCards(playerHand)}
          </div>

          {result && <div className="text-sm font-bold text-amber-500">{result}</div>}

          <div className="flex flex-wrap items-center justify-center gap-2">
            {phase === 'playing' ? (
              <>
                <button onClick={hit} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
                  Hit
                </button>
                <button
                  onClick={() => void finishDealer(playerHand, dealerHand, activeBet)}
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold"
                >
                  Stand
                </button>
                {playerHand.length === 2 && coins >= activeBet * 2 && (
                  <div className="inline-flex items-center gap-1">
                    <button
                      onClick={doubleDown}
                      title="Double Down doubles your wager, deals you 1 final card, and automatically stands."
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      Double Down ({activeBet * 2})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDoubleHelp((h) => !h)}
                      className="p-2 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-500 hover:text-indigo-500"
                      title="What does Double Down do?"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                onClick={startDeal}
                disabled={bet < MIN_BET || bet > coins}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-40"
              >
                Deal Again ({bet} Coins)
              </button>
            )}
          </div>
          {showDoubleHelp && (
            <div className="max-w-md px-3.5 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-[11px] text-slate-600 dark:text-slate-300 text-center">
              <strong>What does Double Down do?</strong> It doubles your bet ({activeBet} → {activeBet * 2} coins), deals you <strong>1 final card</strong>, and immediately ends your turn against the dealer.
            </div>
          )}
        </>
      )}
    </div>
  );
};

/* ---------------- 2. ANIMATED 3D COIN FLIP ---------------- */
const CoinFlipGame: React.FC<ChanceGameProps> = ({ coins, bet, onRoll, onSettle }) => {
  const [choice, setChoice] = useState<'heads' | 'tails'>('heads');
  const [outcome, setOutcome] = useState<'heads' | 'tails' | null>(null);
  const [flipping, setFlipping] = useState(false);
  const [flipKey, setFlipKey] = useState(0);
  const [msg, setMsg] = useState('');

  const flip = async () => {
    if (flipping || bet < MIN_BET || bet > coins) return;
    setFlipping(true);
    setMsg('Flipping coin...');
    setFlipKey((k) => k + 1);

    const serverRes = await onRoll<{ outcome: 'Heads' | 'Tails'; win: boolean }>('coinflip', {
      pick: choice === 'heads' ? 'Heads' : 'Tails',
    });
    const won = serverRes ? serverRes.win : Math.random() < 0.5;
    const res: 'heads' | 'tails' = serverRes
      ? serverRes.outcome.toLowerCase() === 'tails'
        ? 'tails'
        : 'heads'
      : won
      ? choice
      : choice === 'heads'
      ? 'tails'
      : 'heads';

    setTimeout(() => {
      setOutcome(res);
      setFlipping(false);
      if (won) {
        setMsg(`Landed ${res.toUpperCase()}! You won +${bet} coins!`);
        onSettle(bet, bet);
      } else {
        setMsg(`Landed ${res.toUpperCase()}. Lost ${bet} coins.`);
        onSettle(bet, -bet);
      }
    }, 850);
  };

  return (
    <div className="flex flex-col items-center gap-4 py-4">
      <div
        key={flipKey}
        className={`w-24 h-24 rounded-full border-4 flex flex-col items-center justify-center font-bold shadow-xl ${
          flipping ? 'animate-coin-flip' : ''
        } ${
          outcome === 'heads'
            ? 'bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-600 border-amber-200 text-slate-950'
            : outcome === 'tails'
            ? 'bg-gradient-to-br from-indigo-400 via-indigo-600 to-violet-700 border-indigo-200 text-white'
            : 'bg-slate-200 dark:bg-white/10 border-slate-300 dark:border-white/20 text-slate-500'
        }`}
      >
        <span className="text-xl">{outcome === 'heads' ? '★' : outcome === 'tails' ? '☾' : '?'}</span>
        <span className="text-[11px] uppercase tracking-wider">{outcome || 'READY'}</span>
      </div>
      <div className="flex items-center gap-2">
        {(['heads', 'tails'] as const).map((side) => (
          <button
            key={side}
            onClick={() => setChoice(side)}
            disabled={flipping}
            className={`px-4 py-2 rounded-xl text-xs font-bold uppercase ${
              choice === side ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300'
            }`}
          >
            {side}
          </button>
        ))}
      </div>
      <button
        onClick={flip}
        disabled={flipping || bet < MIN_BET || bet > coins}
        className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-40"
      >
        {flipping ? 'Tossing...' : `Flip Coin (2x · Bet ${bet})`}
      </button>
      {msg && <div className="text-xs font-semibold text-amber-500">{msg}</div>}
    </div>
  );
};

/* ---------------- 3. ANIMATED EUROPEAN ROULETTE ---------------- */
const ROULETTE_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

type RouletteBetType =
  | { kind: 'red' }
  | { kind: 'black' }
  | { kind: 'even' }
  | { kind: 'odd' }
  | { kind: 'low' }
  | { kind: 'high' }
  | { kind: 'dozen1' }
  | { kind: 'dozen2' }
  | { kind: 'dozen3' }
  | { kind: 'number'; value: number };

const RouletteGame: React.FC<ChanceGameProps> = ({ coins, bet, onRoll, onSettle }) => {
  const [selectedBet, setSelectedBet] = useState<RouletteBetType>({ kind: 'red' });
  const [wheelAngle, setWheelAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winningNum, setWinningNum] = useState<number | null>(null);
  const [msg, setMsg] = useState('Pick a color, group, or number and spin the wheel.');

  const evaluateMult = (num: number): number => {
    const isRed = RED_NUMBERS.has(num);
    const isBlack = num !== 0 && !isRed;
    if (selectedBet.kind === 'red' && isRed) return 2;
    if (selectedBet.kind === 'black' && isBlack) return 2;
    if (selectedBet.kind === 'even' && num !== 0 && num % 2 === 0) return 2;
    if (selectedBet.kind === 'odd' && num % 2 === 1) return 2;
    if (selectedBet.kind === 'low' && num >= 1 && num <= 18) return 2;
    if (selectedBet.kind === 'high' && num >= 19 && num <= 36) return 2;
    if (selectedBet.kind === 'dozen1' && num >= 1 && num <= 12) return 3;
    if (selectedBet.kind === 'dozen2' && num >= 13 && num <= 24) return 3;
    if (selectedBet.kind === 'dozen3' && num >= 25 && num <= 36) return 3;
    if (selectedBet.kind === 'number' && selectedBet.value === num) return 36;
    return 0;
  };

  const getBetLabel = (b: RouletteBetType) => {
    switch (b.kind) {
      case 'red': return 'Red (2x)';
      case 'black': return 'Black (2x)';
      case 'even': return 'Even (2x)';
      case 'odd': return 'Odd (2x)';
      case 'low': return '1–18 (2x)';
      case 'high': return '19–36 (2x)';
      case 'dozen1': return '1st 12 (3x)';
      case 'dozen2': return '2nd 12 (3x)';
      case 'dozen3': return '3rd 12 (3x)';
      case 'number': return `#${b.value} (35x)`;
    }
  };

  const spinWheel = async () => {
    if (spinning || bet < MIN_BET || bet > coins) return;
    setSpinning(true);
    setMsg('Ball spinning...');

    const serverRes = await onRoll<{ rollNum: number }>('roulette', {
      betKind: selectedBet.kind,
      betValue: selectedBet.kind === 'number' ? selectedBet.value : undefined,
    });

    const num = serverRes && Number.isInteger(serverRes.rollNum)
      ? serverRes.rollNum
      : ROULETTE_WHEEL_ORDER[Math.floor(Math.random() * ROULETTE_WHEEL_ORDER.length)];
    const pickIdx = Math.max(0, ROULETTE_WHEEL_ORDER.indexOf(num));
    const sliceDeg = 360 / ROULETTE_WHEEL_ORDER.length;
    const targetMod = (360 - pickIdx * sliceDeg) % 360;
    const baseSpins = 1440 + Math.floor(Math.random() * 360);
    const currentMod = wheelAngle % 360;
    const nextAngle = wheelAngle - currentMod + baseSpins + targetMod;
    setWheelAngle(nextAngle);

    setTimeout(() => {
      setSpinning(false);
      setWinningNum(num);
      const isRed = RED_NUMBERS.has(num);
      const mult = evaluateMult(num);
      const colorWord = num === 0 ? 'GREEN' : isRed ? 'RED' : 'BLACK';
      if (mult > 0) {
        const profit = bet * (mult - 1);
        setMsg(`Landed ${num} (${colorWord})! Won +${profit} coins!`);
        onSettle(bet, profit);
      } else {
        setMsg(`Landed ${num} (${colorWord}). Lost ${bet} coins.`);
        onSettle(bet, -bet);
      }
    }, 3100);
  };

  const sliceDeg = 360 / ROULETTE_WHEEL_ORDER.length;

  return (
    <div className="flex flex-col lg:flex-row items-center justify-center gap-8 py-4">
      <div className="relative flex flex-col items-center gap-3 shrink-0">
        <div className="relative w-64 h-64">
          <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[9px] border-r-[9px] border-t-[16px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow" />
          <svg
            viewBox="0 0 240 240"
            className="w-full h-full drop-shadow-2xl"
            style={{
              transform: `rotate(${wheelAngle}deg)`,
              transition: spinning ? 'transform 3s cubic-bezier(0.12, 0.85, 0.18, 1)' : 'none',
            }}
          >
            <circle cx="120" cy="120" r="116" fill="#2b1b12" stroke="#d97706" strokeWidth="6" />
            {ROULETTE_WHEEL_ORDER.map((num, idx) => {
              const a1 = ((idx - 0.5) * sliceDeg - 90) * (Math.PI / 180);
              const a2 = ((idx + 0.5) * sliceDeg - 90) * (Math.PI / 180);
              const rOuter = 108;
              const rInner = 64;
              const x1 = 120 + rOuter * Math.cos(a1);
              const y1 = 120 + rOuter * Math.sin(a1);
              const x2 = 120 + rOuter * Math.cos(a2);
              const y2 = 120 + rOuter * Math.sin(a2);
              const x3 = 120 + rInner * Math.cos(a2);
              const y3 = 120 + rInner * Math.sin(a2);
              const x4 = 120 + rInner * Math.cos(a1);
              const y4 = 120 + rInner * Math.sin(a1);
              const fill = num === 0 ? '#16a34a' : RED_NUMBERS.has(num) ? '#dc2626' : '#18181b';
              const midAngle = idx * sliceDeg;
              return (
                <g key={num}>
                  <path
                    d={`M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`}
                    fill={fill}
                    stroke="#eab308"
                    strokeWidth="0.7"
                  />
                  <text
                    x="120"
                    y="28"
                    fill="#ffffff"
                    fontSize="7"
                    fontWeight="700"
                    textAnchor="middle"
                    transform={`rotate(${midAngle} 120 120)`}
                  >
                    {num}
                  </text>
                </g>
              );
            })}
            <circle cx="120" cy="120" r="64" fill="#18120e" stroke="#f59e0b" strokeWidth="2" />
            <circle cx="120" cy="120" r="24" fill="#d97706" />
            <line x1="90" y1="120" x2="150" y2="120" stroke="#fef3c7" strokeWidth="3" />
            <line x1="120" y1="90" x2="120" y2="150" stroke="#fef3c7" strokeWidth="3" />
            {winningNum !== null && !spinning && (
              <circle
                cx="120"
                cy="42"
                r="5"
                fill="#ffffff"
                stroke="#0f172a"
                strokeWidth="1.5"
                transform={`rotate(${ROULETTE_WHEEL_ORDER.indexOf(winningNum) * sliceDeg} 120 120)`}
              />
            )}
          </svg>
        </div>

        <div className="flex items-center gap-3">
          {winningNum !== null && (
            <span
              className={`px-3 py-1 rounded-lg font-mono text-sm font-bold text-white ${
                winningNum === 0 ? 'bg-emerald-600' : RED_NUMBERS.has(winningNum) ? 'bg-rose-600' : 'bg-zinc-800'
              }`}
            >
              {winningNum}
            </span>
          )}
          <span className="text-xs font-semibold text-amber-500">{msg}</span>
        </div>
      </div>

      <div className="space-y-3 max-w-md w-full">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            Selected: <strong className="text-slate-900 dark:text-white">{getBetLabel(selectedBet)}</strong>
          </span>
          <button
            onClick={spinWheel}
            disabled={spinning || bet < MIN_BET || bet > coins}
            className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold disabled:opacity-40"
          >
            {spinning ? 'Spinning...' : `Spin Wheel (Bet ${bet})`}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-xs font-bold">
          <button
            onClick={() => setSelectedBet({ kind: 'red' })}
            className={`py-2 rounded-lg bg-rose-600 text-white ${selectedBet.kind === 'red' ? 'ring-2 ring-amber-400' : 'opacity-80'}`}
          >
            RED (2x)
          </button>
          <button
            onClick={() => setSelectedBet({ kind: 'black' })}
            className={`py-2 rounded-lg bg-zinc-900 text-white border border-white/15 ${selectedBet.kind === 'black' ? 'ring-2 ring-amber-400' : 'opacity-80'}`}
          >
            BLACK (2x)
          </button>
          <button
            onClick={() => setSelectedBet({ kind: 'number', value: 0 })}
            className={`py-2 rounded-lg bg-emerald-600 text-white ${selectedBet.kind === 'number' && selectedBet.value === 0 ? 'ring-2 ring-amber-400' : 'opacity-80'}`}
          >
            ZERO (35x)
          </button>
          {(
            [
              { kind: 'even', label: 'EVEN (2x)' },
              { kind: 'odd', label: 'ODD (2x)' },
              { kind: 'low', label: '1–18 (2x)' },
              { kind: 'high', label: '19–36 (2x)' },
              { kind: 'dozen1', label: '1st 12 (3x)' },
              { kind: 'dozen2', label: '2nd 12 (3x)' },
              { kind: 'dozen3', label: '3rd 12 (3x)' },
            ] as const
          ).map((b) => (
            <button
              key={b.kind}
              onClick={() => setSelectedBet({ kind: b.kind })}
              className={`py-1.5 rounded-lg text-[11px] font-semibold ${
                selectedBet.kind === b.kind
                  ? 'bg-indigo-600 text-white ring-2 ring-amber-400'
                  : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-6 gap-1 pt-1">
          {Array.from({ length: 36 }, (_, i) => i + 1).map((n) => {
            const isRed = RED_NUMBERS.has(n);
            const active = selectedBet.kind === 'number' && selectedBet.value === n;
            return (
              <button
                key={n}
                onClick={() => setSelectedBet({ kind: 'number', value: n })}
                className={`py-1.5 rounded text-[11px] font-mono font-bold text-white transition-transform ${
                  isRed ? 'bg-rose-600/90' : 'bg-zinc-800'
                } ${active ? 'ring-2 ring-amber-400 scale-105' : 'hover:opacity-90'}`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ---------------- 4. CRASH ROCKET ---------------- */
const CrashGame: React.FC<ChanceGameProps> = ({ coins, bet, onRoll, onSettle }) => {
  const [mult, setMult] = useState(1.0);
  const [state, setState] = useState<'idle' | 'flying' | 'crashed' | 'cashed'>('idle');
  const [msg, setMsg] = useState('');
  const crashAtRef = useRef(2.0);
  const activeBetRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const launch = async () => {
    if (state === 'flying' || bet < MIN_BET || bet > coins) return;
    activeBetRef.current = bet;
    setMult(1.0);
    setState('flying');
    setMsg('Launching...');

    const serverRes = await onRoll<{ crashPoint: number }>('crash');
    const target = serverRes?.crashPoint ? serverRes.crashPoint : Math.max(1.05, Number((0.97 / (1 - Math.random())).toFixed(2)));
    crashAtRef.current = Math.min(25, target);
    setMsg('');

    let cur = 1.0;
    timerRef.current = window.setInterval(() => {
      cur = Number((cur + 0.04 + cur * 0.018).toFixed(2));
      if (cur >= crashAtRef.current) {
        if (timerRef.current) clearInterval(timerRef.current);
        setMult(crashAtRef.current);
        setState('crashed');
        setMsg(`Crashed at ${crashAtRef.current.toFixed(2)}x — Lost ${activeBetRef.current} coins.`);
        onSettle(activeBetRef.current, -activeBetRef.current);
      } else {
        setMult(cur);
      }
    }, 90);
  };

  const cashOut = () => {
    if (state !== 'flying') return;
    if (timerRef.current) clearInterval(timerRef.current);
    const payout = Math.floor(activeBetRef.current * mult);
    const profit = Math.max(1, payout - activeBetRef.current);
    setState('cashed');
    setMsg(`Cashed out at ${mult.toFixed(2)}x! Won +${profit} coins!`);
    onSettle(activeBetRef.current, profit);
  };

  return (
    <div className="flex flex-col items-center gap-4 py-4">
      <div className={`font-mono text-5xl font-bold tabular-nums ${
        state === 'crashed' ? 'text-rose-500' : state === 'cashed' ? 'text-emerald-500' : 'text-indigo-500'
      }`}>
        {mult.toFixed(2)}x
      </div>
      {state === 'flying' ? (
        <button
          onClick={cashOut}
          className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
        >
          Cash Out ({Math.floor(activeBetRef.current * mult)} Coins)
        </button>
      ) : (
        <button
          onClick={launch}
          disabled={bet < MIN_BET || bet > coins}
          className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold disabled:opacity-40"
        >
          Launch Rocket (Bet {bet})
        </button>
      )}
      {msg && <div className="text-xs font-semibold text-amber-500">{msg}</div>}
    </div>
  );
};

/* ---------------- 5. MINES 5x5 ---------------- */
const MinesGame: React.FC<ChanceGameProps> = ({ coins, bet, onRoll, onSettle }) => {
  const [mineCount, setMineCount] = useState(4);
  const [mines, setMines] = useState<number[]>([]);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [status, setStatus] = useState<'idle' | 'playing' | 'boom' | 'cashed'>('idle');
  const [activeBet, setActiveBet] = useState(bet);
  const [checkingTile, setCheckingTile] = useState(false);

  const multiplier = useMemo(() => {
    if (revealed.length === 0) return 1.0;
    const factor = 1 + (mineCount / 25) * 1.4;
    return Number(Math.pow(factor, revealed.length).toFixed(2));
  }, [revealed.length, mineCount]);

  const startRound = () => {
    if (bet < MIN_BET || bet > coins) return;
    setMines([]);
    setRevealed([]);
    setActiveBet(bet);
    setStatus('playing');
  };

  const clickTile = async (idx: number) => {
    if (status !== 'playing' || checkingTile || revealed.includes(idx)) return;
    setCheckingTile(true);
    const res = await onRoll<{ isSafe: boolean }>('mines', {
      minesCount: mineCount,
      revealedCount: revealed.length,
    });
    setCheckingTile(false);
    const isSafe = res ? res.isSafe : Math.random() > mineCount / Math.max(1, 25 - revealed.length);

    if (!isSafe) {
      // Reveal boom tile + generate visual mine placements for remaining closed cells
      const remaining = Array.from({ length: 25 }, (_, i) => i).filter((i) => i !== idx && !revealed.includes(i));
      const extras = remaining.sort(() => Math.random() - 0.5).slice(0, Math.max(0, mineCount - 1));
      setMines([idx, ...extras]);
      setStatus('boom');
      onSettle(activeBet, -activeBet);
    } else {
      setRevealed((r) => [...r, idx]);
    }
  };

  const cashOut = () => {
    if (status !== 'playing' || revealed.length === 0) return;
    const remaining = Array.from({ length: 25 }, (_, i) => i).filter((i) => !revealed.includes(i));
    setMines(remaining.sort(() => Math.random() - 0.5).slice(0, mineCount));
    const profit = Math.max(1, Math.floor(activeBet * multiplier) - activeBet);
    setStatus('cashed');
    onSettle(activeBet, profit);
  };

  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="flex items-center gap-1.5">
          Mines:
          <select
            value={mineCount}
            onChange={(e) => setMineCount(Number(e.target.value))}
            disabled={status === 'playing'}
            className="px-2 py-1 rounded bg-slate-100 dark:bg-white/10"
          >
            {[3, 4, 6, 10].map((m) => (
              <option key={m} value={m} className="bg-white dark:bg-slate-900">{m}</option>
            ))}
          </select>
        </label>
        <span className="font-mono font-bold text-emerald-500">Multiplier: {multiplier.toFixed(2)}x</span>
        {status === 'playing' ? (
          <button
            onClick={cashOut}
            disabled={revealed.length === 0}
            className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold disabled:opacity-40"
          >
            Cash Out ({Math.floor(activeBet * multiplier)})
          </button>
        ) : (
          <button
            onClick={startRound}
            disabled={bet < MIN_BET || bet > coins}
            className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold disabled:opacity-40"
          >
            Start Mines (Bet {bet})
          </button>
        )}
      </div>

      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 25 }).map((_, idx) => {
          const isOpen = revealed.includes(idx);
          const isMine = (status === 'boom' || status === 'cashed') && mines.includes(idx);
          return (
            <button
              key={idx}
              onClick={() => void clickTile(idx)}
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                isMine
                  ? 'bg-rose-600 text-white'
                  : isOpen
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20'
              }`}
            >
              {isMine ? <Flame className="w-4 h-4" /> : isOpen ? <Gem className="w-4 h-4" /> : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- 6. COSMIC DICE ---------------- */
const DiceGame: React.FC<ChanceGameProps> = ({ coins, bet, onRoll, onSettle }) => {
  const [target, setTarget] = useState(50);
  const [lastRoll, setLastRoll] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [rolling, setRolling] = useState(false);
  const payoutMult = Number((97 / (100 - target)).toFixed(2));

  const roll = async () => {
    if (rolling || bet < MIN_BET || bet > coins) return;
    setRolling(true);
    const res = await onRoll<{ roll: number; win: boolean }>('dice', { target, dir: 'over' });
    setRolling(false);
    const r = res?.roll ?? Math.floor(Math.random() * 100) + 1;
    const won = res ? res.win : r > target;
    setLastRoll(r);
    if (won) {
      const profit = Math.max(1, Math.floor(bet * payoutMult) - bet);
      setMsg(`Rolled ${r}! Won +${profit} coins!`);
      onSettle(bet, profit);
    } else {
      setMsg(`Rolled ${r}. Needed over ${target}. Lost ${bet} coins.`);
      onSettle(bet, -bet);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4 py-4 max-w-md mx-auto">
      <div className="text-4xl font-mono font-bold tabular-nums text-indigo-500">
        {lastRoll !== null ? lastRoll : '--'}
      </div>
      <div className="w-full space-y-1">
        <div className="flex justify-between text-xs text-slate-500 font-mono">
          <span>Roll Over: {target}</span>
          <span>Payout: {payoutMult}x</span>
        </div>
        <input
          type="range"
          min="10"
          max="90"
          value={target}
          onChange={(e) => setTarget(Number(e.target.value))}
          className="w-full"
        />
      </div>
      <button
        onClick={roll}
        disabled={rolling || bet < MIN_BET || bet > coins}
        className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold disabled:opacity-40"
      >
        {rolling ? 'Rolling...' : `Roll Dice (Bet ${bet})`}
      </button>
      {msg && <div className="text-xs font-semibold text-amber-500">{msg}</div>}
    </div>
  );
};

/* ---------------- 7. VISUAL SLOT MACHINE ---------------- */
const SLOT_ICONS = ['🍒', '🍋', '💎', '7️⃣', '⭐', '👑'];

const SlotsGame: React.FC<ChanceGameProps> = ({ coins, bet, onRoll, onSettle }) => {
  const [reels, setReels] = useState(['7️⃣', '⭐', '💎']);
  const [spinningReels, setSpinningReels] = useState([false, false, false]);
  const [leverPulled, setLeverPulled] = useState(false);
  const [jackpotHit, setJackpotHit] = useState(false);
  const [msg, setMsg] = useState('Pull the lever or click Spin!');

  const spin = async () => {
    if (spinningReels.some(Boolean) || bet < MIN_BET || bet > coins) return;
    setJackpotHit(false);
    setLeverPulled(true);
    setTimeout(() => setLeverPulled(false), 380);
    setSpinningReels([true, true, true]);
    setMsg('Reels spinning...');

    const res = await onRoll<{ reels: [string, string, string]; mult: number; win: boolean }>('slots');
    const [r1, r2, r3] = res?.reels || [
      SLOT_ICONS[Math.floor(Math.random() * SLOT_ICONS.length)],
      SLOT_ICONS[Math.floor(Math.random() * SLOT_ICONS.length)],
      SLOT_ICONS[Math.floor(Math.random() * SLOT_ICONS.length)],
    ];
    const mult = res
      ? res.mult
      : r1 === r2 && r2 === r3
      ? r1 === '👑'
        ? 8
        : r1 === '7️⃣'
        ? 6
        : 4
      : r1 === r2 || r2 === r3 || r1 === r3
      ? 2
      : 0;

    const ticker = window.setInterval(() => {
      setReels((cur) => [
        SLOT_ICONS[Math.floor(Math.random() * SLOT_ICONS.length)],
        SLOT_ICONS[Math.floor(Math.random() * SLOT_ICONS.length)],
        cur[2],
      ]);
    }, 75);

    setTimeout(() => {
      setSpinningReels([false, true, true]);
      setReels((cur) => [r1, cur[1], cur[2]]);
    }, 550);

    setTimeout(() => {
      setSpinningReels([false, false, true]);
      setReels((cur) => [r1, r2, cur[2]]);
    }, 950);

    setTimeout(() => {
      clearInterval(ticker);
      setSpinningReels([false, false, false]);
      setReels([r1, r2, r3]);

      if (mult > 0) {
        const profit = Math.max(1, bet * (mult - 1));
        if (mult >= 4) setJackpotHit(true);
        setMsg(`${mult >= 4 ? `JACKPOT ${mult}x` : `Pair Match (${mult}x)`}! +${profit} coins!`);
        onSettle(bet, profit);
      } else {
        setMsg(`No match. Lost ${bet} coins.`);
        onSettle(bet, -bet);
      }
    }, 1350);
  };

  const anySpinning = spinningReels.some(Boolean);

  return (
    <div className="flex flex-col items-center gap-4 py-4">
      <div className="relative flex items-center">
        <div
          className={`p-5 rounded-3xl bg-gradient-to-b from-slate-800 via-slate-900 to-black border-4 shadow-2xl space-y-3 ${
            jackpotHit ? 'border-amber-400 shadow-amber-500/30' : 'border-amber-500/50'
          }`}
        >
          <div className="flex items-center justify-between px-2">
            <div className="flex gap-1.5">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={`w-2 h-2 rounded-full ${anySpinning || jackpotHit ? 'bg-amber-400 animate-pulse' : 'bg-amber-700'}`} />
              ))}
            </div>
            <span className="text-[11px] font-mono font-bold tracking-widest text-amber-400 uppercase">ECLIPZE 777</span>
            <div className="flex gap-1.5">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={`w-2 h-2 rounded-full ${anySpinning || jackpotHit ? 'bg-rose-400 animate-pulse' : 'bg-amber-700'}`} />
              ))}
            </div>
          </div>

          <div className="relative flex gap-3 p-3 rounded-2xl bg-black/80 border border-white/10">
            <div className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 h-0.5 bg-rose-500/40" />
            {reels.map((sym, i) => (
              <div
                key={i}
                className="w-20 h-24 rounded-xl bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 border-2 border-amber-500/30 flex items-center justify-center overflow-hidden shadow-inner"
              >
                <span className={`text-4xl font-bold select-none ${spinningReels[i] ? 'animate-reel-spin' : ''}`}>
                  {sym}
                </span>
              </div>
            ))}
          </div>

          <div className="text-[10px] font-mono text-center text-slate-400">3×👑 = 8x · 3×7️⃣ = 6x · 3×Match = 4x · Pair = 2x</div>
        </div>

        <button
          onClick={spin}
          disabled={anySpinning || bet < MIN_BET || bet > coins}
          className="ml-2 flex flex-col items-center group disabled:opacity-40"
          title="Pull Slot Lever"
        >
          <div className={`w-5 h-5 rounded-full bg-rose-500 border-2 border-rose-300 shadow transition-transform duration-300 ${leverPulled ? 'translate-y-12' : 'group-hover:scale-110'}`} />
          <div className={`w-2 h-16 bg-slate-400 rounded-b transition-transform duration-300 origin-bottom ${leverPulled ? 'scale-y-50' : ''}`} />
          <div className="w-4 h-6 rounded-r-lg bg-slate-700 border border-white/15" />
        </button>
      </div>

      <button
        onClick={spin}
        disabled={anySpinning || bet < MIN_BET || bet > coins}
        className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-40"
      >
        {anySpinning ? 'Spinning...' : `Spin Slots (Bet ${bet})`}
      </button>
      {msg && <div className="text-xs font-semibold text-amber-500">{msg}</div>}
    </div>
  );
};

/* ---------------- 8. HI-LO CARD DUEL ---------------- */
const HILO_RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

const HiLoGame: React.FC<ChanceGameProps> = ({ coins, bet, onRoll, onSettle }) => {
  const [curIdx, setCurIdx] = useState(() => 4 + Math.floor(Math.random() * 5));
  const [nextIdx, setNextIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('Guess if the next card will be Higher or Lower!');

  const guess = async (dir: 'hi' | 'lo') => {
    if (busy || bet < MIN_BET || bet > coins) return;
    setBusy(true);
    const res = await onRoll<{ nextCard: number; win: boolean }>('hilo', {
      currentCard: curIdx + 1,
      call: dir,
    });
    let drawn = res?.nextCard ? res.nextCard - 1 : Math.floor(Math.random() * HILO_RANKS.length);
    if (!res) {
      while (drawn === curIdx) drawn = Math.floor(Math.random() * HILO_RANKS.length);
    }

    setNextIdx(drawn);
    const won = res ? res.win : dir === 'hi' ? drawn > curIdx : drawn < curIdx;
    const oppCount = dir === 'hi' ? 12 - curIdx : curIdx;
    const mult = oppCount > 0 ? Math.max(1.2, Number((12 / oppCount).toFixed(2))) : 1.5;

    if (won) {
      const profit = Math.max(1, Math.floor(bet * (mult - 1)));
      setMsg(`Drawn ${HILO_RANKS[drawn]} (${dir === 'hi' ? 'Higher' : 'Lower'})! Won +${profit} coins!`);
      onSettle(bet, profit);
    } else {
      setMsg(`Drawn ${HILO_RANKS[drawn]}. Lost ${bet} coins.`);
      onSettle(bet, -bet);
    }
    setTimeout(() => {
      setCurIdx(drawn);
      setNextIdx(null);
      setBusy(false);
    }, 900);
  };

  return (
    <div className="flex flex-col items-center gap-4 py-4">
      <div className="flex items-center gap-6">
        <div className="w-20 h-28 rounded-2xl bg-white border-2 border-slate-300 text-slate-900 flex flex-col items-center justify-center shadow-lg font-mono">
          <span className="text-[10px] uppercase text-slate-400">Current</span>
          <span className="text-3xl font-black">{HILO_RANKS[curIdx]}</span>
        </div>
        <span className="text-sm font-bold text-slate-400">vs</span>
        <div className="w-20 h-28 rounded-2xl bg-indigo-950 border-2 border-indigo-400/50 text-white flex flex-col items-center justify-center shadow-lg font-mono animate-card-reveal">
          <span className="text-[10px] uppercase text-indigo-300">Next</span>
          <span className="text-3xl font-black">{nextIdx !== null ? HILO_RANKS[nextIdx] : '?'}</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={() => void guess('hi')}
          disabled={busy || curIdx === 12 || bet < MIN_BET || bet > coins}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-40"
        >
          Higher ({HILO_RANKS[curIdx]}+)
        </button>
        <button
          onClick={() => void guess('lo')}
          disabled={busy || curIdx === 0 || bet < MIN_BET || bet > coins}
          className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-40"
        >
          Lower ({HILO_RANKS[curIdx]}-)
        </button>
      </div>
      {msg && <div className="text-xs font-semibold text-amber-500">{msg}</div>}
    </div>
  );
};

/* ---------------- 9. COSMETICS SHOP ---------------- */
const COSMETIC_ITEMS = [
  { id: 'tag-VIP', kind: 'tag' as const, value: 'VIP', name: '[VIP] Name Tag', price: 150, desc: 'Displays gold [VIP] badge next to your handle.' },
  { id: 'tag-PRO', kind: 'tag' as const, value: 'PRO', name: '[PRO] Name Tag', price: 250, desc: 'Crisp emerald [PRO] badge on your header profile.' },
  { id: 'tag-GM', kind: 'tag' as const, value: 'GM', name: '[GM] Grandmaster Tag', price: 450, desc: 'Shows Grandmaster crown tag in Eclipze.' },
  { id: 'tag-COSMIC', kind: 'tag' as const, value: 'COSMIC', name: '[COSMIC] Tag', price: 600, desc: 'Signature glowing orbital rank badge.' },
  { id: 'frame-corona', kind: 'frame' as const, value: 'corona', name: 'Corona Ring Frame', price: 200, desc: 'Theme-synced glowing ring around your avatar.' },
  { id: 'frame-crown', kind: 'frame' as const, value: 'crown', name: 'Golden Crown Frame', price: 400, desc: 'Gilded championship border around your badge.' },
  { id: 'frame-flame', kind: 'frame' as const, value: 'flame', name: 'Crimson Flame Frame', price: 550, desc: 'Crimson halo border on your profile.' },
  { id: 'frame-cyber', kind: 'frame' as const, value: 'cyber', name: 'Cyber Cyan Frame', price: 700, desc: 'Electric cyan frame border.' },
  { id: 'cursor-cosmic', kind: 'cursor' as const, value: 'cosmic', name: 'Cosmic Pointer', price: 150, desc: 'Custom glowing violet-cyan cursor.' },
  { id: 'cursor-crosshair', kind: 'cursor' as const, value: 'crosshair', name: 'Neon Crosshair', price: 300, desc: 'Precision tactical reticle cursor.' },
  { id: 'cursor-blade', kind: 'cursor' as const, value: 'blade', name: 'Royal Blade Cursor', price: 450, desc: 'Sharp prism blade cursor.' },
];

const CosmeticsShopPanel: React.FC<{
  coins: number;
  settings?: ProxySettings;
  onUpdateSettings?: (patch: Partial<ProxySettings>) => void;
  onSpendCoins: (cost: number, label: string) => boolean;
}> = ({ coins, settings, onUpdateSettings, onSpendCoins }) => {
  const purchased = settings?.purchasedCosmetics || [];

  const handleAction = (item: (typeof COSMETIC_ITEMS)[number]) => {
    const isOwned = purchased.includes(item.id);
    if (!isOwned) {
      if (coins < item.price) return;
      const ok = onSpendCoins(item.price, item.name);
      if (!ok) return;
    }
    const nextPurchased = isOwned ? purchased : [...purchased, item.id];
    if (item.kind === 'tag') {
      const nextVal = settings?.equippedNameTag === item.value ? '' : item.value;
      onUpdateSettings?.({ purchasedCosmetics: nextPurchased, equippedNameTag: nextVal });
    } else if (item.kind === 'frame') {
      const nextVal = settings?.equippedFrame === item.value ? '' : item.value;
      onUpdateSettings?.({ purchasedCosmetics: nextPurchased, equippedFrame: nextVal });
    } else {
      const nextVal = settings?.equippedCursor === item.value ? '' : item.value;
      onUpdateSettings?.({ purchasedCosmetics: nextPurchased, equippedCursor: nextVal });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Eclipze Cosmetics Shop</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Unlock &amp; equip Name Tags, Profile Frames, and Custom Cursors with your coins
          </p>
        </div>
        {settings?.equippedCursor && (
          <button
            type="button"
            onClick={() => onUpdateSettings?.({ equippedCursor: '' })}
            className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-xs font-medium"
          >
            Reset Cursor
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {COSMETIC_ITEMS.map((item) => {
          const owned = purchased.includes(item.id);
          const equipped =
            (item.kind === 'tag' && settings?.equippedNameTag === item.value) ||
            (item.kind === 'frame' && settings?.equippedFrame === item.value) ||
            (item.kind === 'cursor' && settings?.equippedCursor === item.value);

          return (
            <div
              key={item.id}
              className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition-all ${
                equipped
                  ? 'border-[var(--eclipze-accent)] bg-white dark:bg-[#161626]'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wider font-bold eclipze-accent-text">{item.kind}</span>
                  <span className="text-xs font-mono font-bold text-amber-500">
                    {owned ? 'OWNED' : `${item.price} Coins`}
                  </span>
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">{item.name}</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{item.desc}</p>
              </div>
              <button
                type="button"
                disabled={!owned && coins < item.price}
                onClick={() => handleAction(item)}
                className={`w-full py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-40 ${
                  equipped
                    ? 'bg-emerald-600 text-white'
                    : owned
                    ? 'bg-slate-900 dark:bg-white/15 text-white'
                    : 'eclipze-accent-bg text-white'
                }`}
              >
                {equipped ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Equipped (Tap to Unequip)
                  </>
                ) : owned ? (
                  'Equip'
                ) : (
                  `Buy · ${item.price} Coins`
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

