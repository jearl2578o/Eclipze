import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Move, Square } from 'chess.js';
import {
  BRILLIANT_GREAT_DRILLS,
  BrilliantGreatDrill,
  PATTERN_CHEAT_CARDS,
  RADAR_CHECKLIST,
  TrainerMoveRank,
  TrainerPatternCategory,
} from '../data/brilliantGreatTrainer';
import { MoveRank } from '../utils/chessAnalysisEngine';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  Flame,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';

interface TrainerStats {
  solvedIds: string[];
  bestTimes: Record<string, number>;
  streak: number;
  bestStreak: number;
  fastFinds: number;
  totalAttempts: number;
}

const STATS_KEY = 'eclipze_chess_bg_trainer_v1';

const DEFAULT_STATS: TrainerStats = {
  solvedIds: [],
  bestTimes: {},
  streak: 0,
  bestStreak: 0,
  fastFinds: 0,
  totalAttempts: 0,
};

function loadStats(): TrainerStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw);
    return {
      solvedIds: Array.isArray(parsed.solvedIds) ? parsed.solvedIds : [],
      bestTimes: parsed.bestTimes && typeof parsed.bestTimes === 'object' ? parsed.bestTimes : {},
      streak: Number(parsed.streak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      fastFinds: Number(parsed.fastFinds) || 0,
      totalAttempts: Number(parsed.totalAttempts) || 0,
    };
  } catch {
    return DEFAULT_STATS;
  }
}

function saveStats(stats: TrainerStats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage quota errors
  }
}

function safeChess(fen: string): Chess {
  try {
    return new Chess(fen);
  } catch {
    return new Chess();
  }
}

export interface BrilliantGreatBoardProps {
  boardFen: string;
  flipped?: boolean;
  selSq?: Square | null;
  targets?: Square[];
  onSquareClick: (sq: Square) => void;
  moveHighlight?: { from: Square; to: Square; captured?: boolean; promo?: boolean } | null;
  arrow?: { from: Square; to: Square; color?: string } | null;
  bestArrow?: { from: Square; to: Square } | null;
  badge?: { sq: Square; rank: MoveRank } | null;
}

interface BrilliantGreatTrainerProps {
  renderChessBoard: (props: BrilliantGreatBoardProps) => React.ReactNode;
  onSound: (kind: 'move' | 'capture' | 'check' | 'castle' | 'brilliant' | 'illegal' | 'gameover') => void;
  onIllegalSquare: (sq: Square) => void;
}

type LabTab = 'drills' | 'radar' | 'patterns';
type SpeedMode = 'untimed' | '10' | '15';

export const BrilliantGreatTrainer: React.FC<BrilliantGreatTrainerProps> = ({
  renderChessBoard,
  onSound,
  onIllegalSquare,
}) => {
  const [labTab, setLabTab] = useState<LabTab>('drills');
  const [rankFilter, setRankFilter] = useState<'all' | TrainerMoveRank>('all');
  const [patternFilter, setPatternFilter] = useState<'all' | TrainerPatternCategory>('all');
  const [speedMode, setSpeedMode] = useState<SpeedMode>('untimed');
  const [stats, setStats] = useState<TrainerStats>(loadStats);

  const filteredDrills = useMemo(() => {
    return BRILLIANT_GREAT_DRILLS.filter((d) => {
      if (rankFilter !== 'all' && d.rank !== rankFilter) return false;
      if (patternFilter !== 'all' && d.pattern !== patternFilter) return false;
      return true;
    });
  }, [rankFilter, patternFilter]);

  const [drillIdx, setDrillIdx] = useState(0);
  const activeDrill: BrilliantGreatDrill =
    filteredDrills[drillIdx] || filteredDrills[0] || BRILLIANT_GREAT_DRILLS[0];

  const [fen, setFen] = useState(activeDrill.fen);
  const [stepIdx, setStepIdx] = useState(0);
  const [selSq, setSelSq] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<Square[]>([]);
  const [moveHighlight, setMoveHighlight] = useState<{ from: Square; to: Square; captured?: boolean; promo?: boolean } | null>(null);
  const [badge, setBadge] = useState<{ sq: Square; rank: MoveRank } | null>(null);
  const [hintArrow, setHintArrow] = useState<{ from: Square; to: Square; color?: string } | null>(null);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2 | 3>(0);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'info' | 'warn' | 'success' | 'brilliant' | 'great'; text: string } | null>(null);
  const [waitingReply, setWaitingReply] = useState(false);
  const [pendingPromo, setPendingPromo] = useState<{ from: Square; to: Square } | null>(null);

  // Live Reaction Stopwatch
  const [elapsedMs, setElapsedMs] = useState(0);
  const startTimeRef = useRef<number>(Date.now());
  const replyTimerRef = useRef<number | null>(null);

  // Radar checklist ticks
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);

  const clearReplyTimer = () => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  };

  // Reset board when drill changes
  useEffect(() => {
    clearReplyTimer();
    setFen(activeDrill.fen);
    setStepIdx(0);
    setSelSq(null);
    setLegalTargets([]);
    setMoveHighlight(null);
    setBadge(null);
    setHintArrow(null);
    setHintLevel(0);
    setSolved(false);
    setWaitingReply(false);
    setPendingPromo(null);
    setFeedback({
      tone: 'info',
      text:
        activeDrill.rank === 'brilliant'
          ? 'Find the Brilliant (!!) sacrifice — check forcing checks & captures first!'
          : 'Find the Great (!) move — look for the single winning or saving idea!',
    });
    startTimeRef.current = Date.now();
    setElapsedMs(0);
    return clearReplyTimer;
  }, [activeDrill.id]);

  // Keep drillIdx in range after filtering
  useEffect(() => {
    if (drillIdx >= filteredDrills.length) setDrillIdx(0);
  }, [filteredDrills.length, drillIdx]);

  // Tick stopwatch while unsolved on the Drills tab
  useEffect(() => {
    if (labTab !== 'drills' || solved || waitingReply) return;
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
    }, 100);
    return () => window.clearInterval(id);
  }, [labTab, solved, waitingReply, activeDrill.id]);

  const elapsedSec = elapsedMs / 1000;
  const speedLimit = speedMode === 'untimed' ? null : Number(speedMode);
  const speedRemaining = speedLimit !== null ? Math.max(0, speedLimit - elapsedSec) : null;
  const timedOut = speedRemaining !== null && speedRemaining <= 0 && !solved;

  // Derived avg solve time
  const avgSolveTime = useMemo(() => {
    const vals = Object.values(stats.bestTimes);
    if (vals.length === 0) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }, [stats.bestTimes]);

  const patternOptions = useMemo(() => {
    const set = new Set<TrainerPatternCategory>();
    for (const d of BRILLIANT_GREAT_DRILLS) set.add(d.pattern);
    return Array.from(set);
  }, []);

  const commitStats = (updater: (prev: TrainerStats) => TrainerStats) => {
    setStats((prev) => {
      const next = updater(prev);
      saveStats(next);
      return next;
    });
  };

  const resetCurrentDrill = () => {
    clearReplyTimer();
    setFen(activeDrill.fen);
    setStepIdx(0);
    setSelSq(null);
    setLegalTargets([]);
    setMoveHighlight(null);
    setBadge(null);
    setHintArrow(null);
    setHintLevel(0);
    setSolved(false);
    setWaitingReply(false);
    setPendingPromo(null);
    setFeedback({
      tone: 'info',
      text:
        activeDrill.rank === 'brilliant'
          ? 'Fresh look — run the 15-second radar: Checks → Captures → Sacrifices!'
          : 'Fresh look — pause and hunt for the single strongest move on the board.',
    });
    startTimeRef.current = Date.now();
    setElapsedMs(0);
  };

  const goNextDrill = () => {
    if (filteredDrills.length <= 1) {
      resetCurrentDrill();
      return;
    }
    setDrillIdx((i) => (i + 1) % filteredDrills.length);
  };

  const revealNextHint = () => {
    const next = Math.min(3, hintLevel + 1) as 1 | 2 | 3;
    setHintLevel(next);
    if (next === 2) {
      const g = safeChess(fen);
      const expectedSan = activeDrill.solutionSan[stepIdx];
      if (expectedSan) {
        try {
          const mv = g.move(expectedSan);
          if (mv) {
            setSelSq(mv.from);
            setLegalTargets(
              safeChess(fen)
                .moves({ square: mv.from, verbose: true })
                .map((m) => m.to)
            );
            setHintArrow({
              from: mv.from,
              to: mv.from,
              color: activeDrill.rank === 'brilliant' ? '#1baca6' : '#5c8bb0',
            });
          }
        } catch {
          setSelSq(activeDrill.hintPieceSq);
        }
      } else {
        setSelSq(activeDrill.hintPieceSq);
      }
    }
    if (next === 3) {
      const g = safeChess(fen);
      const expectedSan = activeDrill.solutionSan[stepIdx];
      if (expectedSan) {
        try {
          const mv = g.move(expectedSan);
          if (mv) {
            setHintArrow({
              from: mv.from,
              to: mv.to,
              color: activeDrill.rank === 'brilliant' ? '#1baca6' : '#5c8bb0',
            });
          }
        } catch {
          // ignore
        }
      }
    }
  };

  const executePlayerAttempt = (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') => {
    const g = safeChess(fen);
    let mv: Move | null = null;
    try {
      mv = g.move({ from, to, promotion });
    } catch {
      mv = null;
    }
    if (!mv) return;

    const expectedSan = activeDrill.solutionSan[stepIdx];
    const norm = (s: string) => s.replace(/[+#!?]/g, '');

    // Accept exact match (note: for promotion drills, piece letter matters!)
    const isPromoExpected = expectedSan.includes('=');
    const isMatch = isPromoExpected
      ? norm(mv.san) === norm(expectedSan)
      : norm(mv.san) === norm(expectedSan);

    if (!isMatch) {
      onSound('illegal');
      onIllegalSquare(to);
      setSelSq(null);
      setLegalTargets([]);
      const customMsg =
        activeDrill.temptingMistakes?.[mv.san] ||
        activeDrill.temptingMistakes?.[norm(mv.san)];
      commitStats((prev) => ({
        ...prev,
        streak: 0,
        totalAttempts: prev.totalAttempts + 1,
      }));
      setFeedback({
        tone: 'warn',
        text:
          customMsg ||
          `${mv.san} isn’t the ${activeDrill.rank === 'brilliant' ? '!! Brilliant' : '! Great'} move here. Re-run the radar (Checks → Captures → Threats) or tap Radar Hint!`,
      });
      return;
    }

    // Correct move!
    const newFen = g.fen();
    setFen(newFen);
    setSelSq(null);
    setLegalTargets([]);
    setHintArrow(null);
    setMoveHighlight({ from: mv.from, to: mv.to, captured: Boolean(mv.captured), promo: Boolean(mv.promotion) });

    const isFirstMove = stepIdx === 0;
    const isFinalMove = stepIdx >= activeDrill.solutionSan.length - 1;

    if (isFirstMove) {
      setBadge({ sq: mv.to, rank: activeDrill.rank });
      onSound(activeDrill.rank === 'brilliant' ? 'brilliant' : 'check');
    } else {
      onSound(mv.san.includes('#') ? 'brilliant' : mv.captured ? 'capture' : mv.san.includes('+') ? 'check' : 'move');
      if (mv.san.includes('#')) {
        setBadge({ sq: mv.to, rank: activeDrill.rank });
      }
    }

    if (isFinalMove) {
      const solveSec = Math.max(0.5, (Date.now() - startTimeRef.current) / 1000);
      const isFast = solveSec <= activeDrill.targetTimeSec && hintLevel <= 1;
      setSolved(true);
      setFeedback({
        tone: activeDrill.rank,
        text:
          activeDrill.rank === 'brilliant'
            ? `!! BRILLIANT found in ${solveSec.toFixed(1)}s${isFast ? ' · Lightning Find!' : ''}`
            : `! GREAT MOVE found in ${solveSec.toFixed(1)}s${isFast ? ' · Lightning Find!' : ''}`,
      });
      commitStats((prev) => {
        const prevBest = prev.bestTimes[activeDrill.id];
        const nextBest = prevBest === undefined ? solveSec : Math.min(prevBest, solveSec);
        const nextStreak = hintLevel <= 1 ? prev.streak + 1 : prev.streak;
        return {
          solvedIds: prev.solvedIds.includes(activeDrill.id) ? prev.solvedIds : [...prev.solvedIds, activeDrill.id],
          bestTimes: { ...prev.bestTimes, [activeDrill.id]: Number(nextBest.toFixed(1)) },
          streak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          fastFinds: isFast ? prev.fastFinds + 1 : prev.fastFinds,
          totalAttempts: prev.totalAttempts + 1,
        };
      });
      return;
    }

    // Play forced opponent reply automatically after a short beat
    const replySan = activeDrill.solutionSan[stepIdx + 1];
    setWaitingReply(true);
    setFeedback({
      tone: activeDrill.rank,
      text: `${isFirstMove ? (activeDrill.rank === 'brilliant' ? '!! ' : '! ') : ''}${mv.san} — Nice! Watch their forced reply…`,
    });

    replyTimerRef.current = window.setTimeout(() => {
      const g2 = safeChess(newFen);
      let replyMove: Move | null = null;
      try {
        replyMove = g2.move(replySan);
      } catch {
        replyMove = null;
      }
      if (replyMove) {
        setFen(g2.fen());
        setMoveHighlight({
          from: replyMove.from,
          to: replyMove.to,
          captured: Boolean(replyMove.captured),
        });
        setBadge(null);
        onSound(replyMove.captured ? 'capture' : 'move');
        setStepIdx(stepIdx + 2);
        setFeedback({
          tone: 'info',
          text: `Black forced ${replyMove.san} — now finish the winning blow!`,
        });
      }
      setWaitingReply(false);
    }, 520);
  };

  const handleBoardSquareClick = (sq: Square) => {
    if (solved || waitingReply || pendingPromo) return;
    const g = safeChess(fen);
    const piece = g.get(sq);

    if (selSq) {
      if (sq === selSq) {
        setSelSq(null);
        setLegalTargets([]);
        return;
      }
      if (legalTargets.includes(sq)) {
        const movingPiece = g.get(selSq);
        const isPromoMove =
          movingPiece?.type === 'p' &&
          ((movingPiece.color === 'w' && sq[1] === '8') || (movingPiece.color === 'b' && sq[1] === '1'));
        if (isPromoMove) {
          setPendingPromo({ from: selSq, to: sq });
          return;
        }
        executePlayerAttempt(selSq, sq);
        return;
      }
      if (piece && piece.color === g.turn()) {
        setSelSq(sq);
        setLegalTargets(g.moves({ square: sq, verbose: true }).map((m) => m.to));
        return;
      }
      onIllegalSquare(sq);
      setSelSq(null);
      setLegalTargets([]);
      return;
    }

    if (piece && piece.color === g.turn()) {
      setSelSq(sq);
      setLegalTargets(g.moves({ square: sq, verbose: true }).map((m) => m.to));
    }
  };

  const jumpToPatternPractice = (rank: TrainerMoveRank, pattern: TrainerPatternCategory) => {
    setRankFilter(rank);
    setPatternFilter(pattern);
    setDrillIdx(0);
    setLabTab('drills');
  };

  const isBrilliant = activeDrill.rank === 'brilliant';
  const rankAccent = isBrilliant ? '#1baca6' : '#5c8bb0';
  const solvedCount = stats.solvedIds.length;
  const totalCount = BRILLIANT_GREAT_DRILLS.length;

  return (
    <div className="space-y-4">
      {/* Hero Banner: !! vs ! Explained + Mode Switcher + Speed Stats */}
      <div className="rounded-[8px] bg-[#262421] border border-[#3a3834] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-black bg-[#1baca6]/20 text-[#1baca6] border border-[#1baca6]/40">
              !! Brilliant
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-black bg-[#5c8bb0]/20 text-[#5c8bb0] border border-[#5c8bb0]/40">
              ! Great
            </span>
            <h2 className="text-base font-black text-white">Find More Brilliants & Greats — Faster</h2>
          </div>
          <p className="text-xs text-[#b5b2ac]">
            Train real sacrifices (<strong className="text-[#1baca6]">!!</strong>) and only-move killers (<strong className="text-[#5c8bb0]">!</strong>) with a live reaction timer, progressive radar hints, and the 15-second scan checklist.
          </p>
        </div>

        {/* Live Stats Strip */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <div className="px-3 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37] text-center min-w-[70px]">
            <div className="text-[10px] font-bold text-[#9c9891] uppercase">Solved</div>
            <div className="text-sm font-black text-[#81b64c] font-mono">
              {solvedCount}/{totalCount}
            </div>
          </div>
          <div className="px-3 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37] text-center min-w-[70px]">
            <div className="text-[10px] font-bold text-[#9c9891] uppercase">Avg Time</div>
            <div className="text-sm font-black text-white font-mono">
              {avgSolveTime !== null ? `${avgSolveTime.toFixed(1)}s` : '—'}
            </div>
          </div>
          <div className="px-3 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37] text-center min-w-[70px]">
            <div className="text-[10px] font-bold text-[#9c9891] uppercase flex items-center justify-center gap-1">
              <Zap className="w-3 h-3 text-[#f7c045]" /> Fast
            </div>
            <div className="text-sm font-black text-[#f7c045] font-mono">{stats.fastFinds}</div>
          </div>
          <div className="px-3 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37] text-center min-w-[70px]">
            <div className="text-[10px] font-bold text-[#9c9891] uppercase flex items-center justify-center gap-1">
              <Flame className="w-3 h-3 text-[#e6912c]" /> Streak
            </div>
            <div className="text-sm font-black text-[#e6912c] font-mono">{stats.streak}</div>
          </div>
        </div>
      </div>

      {/* Lab Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 bg-[#262421] p-1 rounded-[6px] border border-[#3a3834]">
          {([
            { id: 'drills' as LabTab, label: 'Speed Drills', icon: Target },
            { id: 'radar' as LabTab, label: '15-Second Radar', icon: Eye },
            { id: 'patterns' as LabTab, label: 'Pattern Cheat Sheet', icon: BookOpen },
          ]).map((tab) => {
            const Icon = tab.icon;
            const active = labTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLabTab(tab.id)}
                className={`px-3 py-1.5 rounded text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors ${
                  active ? 'bg-[#1baca6] text-white' : 'text-[#b5b2ac] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Compact !! vs ! Distinction Pills */}
        <div className="hidden md:flex items-center gap-3 text-[11px] text-[#b5b2ac]">
          <span>
            <strong className="text-[#1baca6]">!! Brilliant</strong> = sound material sacrifice
          </span>
          <span className="text-[#4a4742]">•</span>
          <span>
            <strong className="text-[#5c8bb0]">! Great</strong> = only winning / saving move
          </span>
        </div>
      </div>

      {/* ================= TAB 1: INTERACTIVE SPEED DRILLS ================= */}
      {labTab === 'drills' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_410px] gap-5 items-start">
          {/* Board Column */}
          <div className="flex flex-col items-center space-y-3">
            {/* Active Drill Header + Stopwatch */}
            <div
              className="w-full max-w-[560px] bg-[#262421] p-3.5 rounded-[6px] border flex items-center justify-between gap-3"
              style={{ borderColor: `${rankAccent}66` }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wide text-white"
                    style={{ backgroundColor: rankAccent }}
                  >
                    {isBrilliant ? '!! Brilliant' : '! Great'}
                  </span>
                  <span className="text-[11px] font-bold text-[#9c9891]">
                    {activeDrill.pattern} · {activeDrill.difficulty}
                  </span>
                </div>
                <div className="text-sm font-black text-white truncate mt-0.5">
                  {activeDrill.title}
                </div>
              </div>

              {/* Reaction Timer */}
              <div
                className={`px-3 py-1.5 rounded border font-mono text-sm font-black shrink-0 inline-flex items-center gap-1.5 ${
                  solved
                    ? 'bg-[#81b64c]/20 border-[#81b64c]/50 text-[#81b64c]'
                    : timedOut
                      ? 'bg-[#ca3431]/20 border-[#ca3431]/50 text-[#f06e6e]'
                      : 'bg-[#302e2b] border-[#3d3b37] text-white'
                }`}
                title={`Goal time for fast find: ${activeDrill.targetTimeSec}s`}
              >
                <Timer className="w-3.5 h-3.5" />
                {speedRemaining !== null ? `${speedRemaining.toFixed(1)}s` : `${elapsedSec.toFixed(1)}s`}
              </div>
            </div>

            {/* Chess Board Container with Optional Under-Promotion Picker */}
            <div className="relative w-full flex justify-center">
              {renderChessBoard({
                boardFen: fen,
                selSq,
                targets: legalTargets,
                onSquareClick: handleBoardSquareClick,
                moveHighlight,
                arrow: hintArrow,
                badge,
              })}

              {pendingPromo && (
                <div className="absolute inset-0 bg-black/65 backdrop-blur-[2px] flex items-center justify-center rounded-[6px] z-20">
                  <div className="bg-[#262421] border border-[#5c8bb0] rounded-[8px] p-4 space-y-3 shadow-2xl text-center">
                    <div className="text-xs font-black text-white uppercase tracking-wide">
                      Choose Promotion Piece
                    </div>
                    <p className="text-[11px] text-[#b5b2ac]">
                      Remember: before auto-picking Queen, check Knight under-promotion!
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {([
                        { p: 'q' as const, label: 'Queen', sym: '♕' },
                        { p: 'r' as const, label: 'Rook', sym: '♖' },
                        { p: 'b' as const, label: 'Bishop', sym: '♗' },
                        { p: 'n' as const, label: 'Knight', sym: '♘' },
                      ]).map((item) => (
                        <button
                          key={item.p}
                          type="button"
                          onClick={() => {
                            const { from, to } = pendingPromo;
                            setPendingPromo(null);
                            executePlayerAttempt(from, to, item.p);
                          }}
                          className="px-3 py-2.5 rounded bg-[#302e2b] hover:bg-[#5c8bb0] border border-[#4a4742] hover:border-[#5c8bb0] text-white transition-colors"
                        >
                          <div className="text-2xl leading-none">{item.sym}</div>
                          <div className="text-[10px] font-bold mt-1">{item.label}</div>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingPromo(null)}
                      className="text-[11px] text-[#9c9891] hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Live Feedback & Explanation Panel */}
            <div className="w-full max-w-[560px] bg-[#262421] p-3.5 rounded-[6px] border border-[#3a3834] space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <p
                  className={`text-xs font-bold leading-relaxed ${
                    feedback?.tone === 'brilliant'
                      ? 'text-[#1baca6]'
                      : feedback?.tone === 'great'
                        ? 'text-[#5c8bb0]'
                        : feedback?.tone === 'warn'
                          ? 'text-[#f7c045]'
                          : 'text-white'
                  }`}
                >
                  {feedback?.text || activeDrill.subtitle}
                </p>
                <span className="text-[10px] font-mono text-[#9c9891] shrink-0">
                  Goal ≤ {activeDrill.targetTimeSec}s
                </span>
              </div>

              {/* Progressive Radar Hints (shown before solving) */}
              {!solved && hintLevel > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-[#3a3834]">
                  {hintLevel >= 1 && (
                    <div className="text-[11px] text-[#d6d3cd] bg-[#302e2b] px-2.5 py-2 rounded">
                      <span className="font-black text-[#f7c045]">Radar Clue:</span> {activeDrill.radarClue}
                    </div>
                  )}
                  {hintLevel >= 2 && (
                    <div className="text-[11px] text-[#d6d3cd] bg-[#302e2b] px-2.5 py-2 rounded">
                      <span className="font-black text-[#5c8bb0]">Candidate Piece:</span> Look closely at the highlighted square (<span className="font-mono">{activeDrill.hintPieceSq}</span>).
                    </div>
                  )}
                  {hintLevel >= 3 && (
                    <div className="text-[11px] text-[#d6d3cd] bg-[#302e2b] px-2.5 py-2 rounded">
                      <span className="font-black text-[#1baca6]">Blueprint:</span> {activeDrill.blueprint}
                    </div>
                  )}
                </div>
              )}

              {/* Full Breakdown Once Solved */}
              {solved && (
                <div className="space-y-2 pt-2 border-t border-[#3a3834]">
                  <div
                    className="p-2.5 rounded text-xs leading-relaxed text-[#e7e5e0] border"
                    style={{
                      backgroundColor: isBrilliant ? 'rgba(27,172,166,0.12)' : 'rgba(92,139,176,0.12)',
                      borderColor: isBrilliant ? 'rgba(27,172,166,0.35)' : 'rgba(92,139,176,0.35)',
                    }}
                  >
                    <div className="font-black mb-1" style={{ color: rankAccent }}>
                      Why this is {isBrilliant ? '!! Brilliant' : '! Great'}
                    </div>
                    {activeDrill.whyExplanation}
                  </div>
                  <div className="p-2.5 rounded bg-[#302e2b] text-[11px] text-[#b5b2ac] leading-relaxed">
                    <span className="font-black text-white">Line & Trap: </span>
                    <span className="font-mono text-[#d6d3cd]">{activeDrill.solutionSan.join(' ')}</span> — {activeDrill.opponentTrap}
                  </div>
                </div>
              )}

              {/* Action Controls */}
              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                <div className="flex items-center gap-1.5">
                  {!solved && (
                    <button
                      type="button"
                      onClick={revealNextHint}
                      disabled={hintLevel >= 3}
                      className="px-3 py-1.5 rounded bg-[#302e2b] hover:bg-[#3a3834] disabled:opacity-45 text-xs font-bold text-[#f7c045] inline-flex items-center gap-1.5 border border-[#4a4742]"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      {hintLevel === 0 ? 'Radar Hint' : hintLevel === 1 ? 'Show Piece' : hintLevel === 2 ? 'Show Blueprint' : 'All Hints Shown'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetCurrentDrill}
                    className="px-2.5 py-1.5 rounded bg-[#302e2b] hover:bg-[#3a3834] text-xs font-bold text-[#d6d3cd] inline-flex items-center gap-1 border border-[#4a4742]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Retry
                  </button>
                </div>

                <button
                  type="button"
                  onClick={goNextDrill}
                  className="px-3.5 py-1.5 rounded text-white text-xs font-black inline-flex items-center gap-1.5 transition-transform active:scale-95"
                  style={{ backgroundColor: solved ? '#81b64c' : rankAccent }}
                >
                  {solved ? 'Next Pattern' : 'Skip'} <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Panel: Filters, Speed Goal, Drill Queue */}
          <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#1baca6]" />
                Training Queue ({filteredDrills.length})
              </h3>
              {stats.bestStreak > 0 && (
                <span className="text-[11px] font-bold text-[#e6912c] inline-flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" /> Best {stats.bestStreak}
                </span>
              )}
            </div>

            {/* Rank Filter Pills */}
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: 'all' as const, label: 'All', count: BRILLIANT_GREAT_DRILLS.length, activeCls: 'bg-[#363430] border-[#81b64c] text-white' },
                { id: 'brilliant' as const, label: '!! Brilliant', count: BRILLIANT_GREAT_DRILLS.filter((d) => d.rank === 'brilliant').length, activeCls: 'bg-[#1baca6]/20 border-[#1baca6] text-[#1baca6]' },
                { id: 'great' as const, label: '! Great', count: BRILLIANT_GREAT_DRILLS.filter((d) => d.rank === 'great').length, activeCls: 'bg-[#5c8bb0]/20 border-[#5c8bb0] text-[#5c8bb0]' },
              ]).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setRankFilter(f.id);
                    setDrillIdx(0);
                  }}
                  className={`py-1.5 px-2 rounded border text-[11px] font-extrabold transition-colors ${
                    rankFilter === f.id ? f.activeCls : 'bg-[#302e2b] border-transparent text-[#b5b2ac] hover:text-white'
                  }`}
                >
                  {f.label} <span className="opacity-70">({f.count})</span>
                </button>
              ))}
            </div>

            {/* Pattern Filter & Speed Countdown */}
            <div className="grid grid-cols-2 gap-2">
              <select
                value={patternFilter}
                onChange={(e) => {
                  setPatternFilter(e.target.value as 'all' | TrainerPatternCategory);
                  setDrillIdx(0);
                }}
                aria-label="Filter by tactical pattern"
                className="bg-[#302e2b] border border-[#4a4742] rounded px-2.5 py-1.5 text-[11px] font-bold text-white outline-none focus:border-[#1baca6]"
              >
                <option value="all">All Patterns</option>
                {patternOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                value={speedMode}
                onChange={(e) => {
                  setSpeedMode(e.target.value as SpeedMode);
                  startTimeRef.current = Date.now();
                  setElapsedMs(0);
                }}
                aria-label="Speed timer mode"
                className="bg-[#302e2b] border border-[#4a4742] rounded px-2.5 py-1.5 text-[11px] font-bold text-white outline-none focus:border-[#1baca6]"
              >
                <option value="untimed">Stopwatch (Untimed)</option>
                <option value="15">Speed Blitz (15s)</option>
                <option value="10">Hyper Scan (10s)</option>
              </select>
            </div>

            {/* Drill List */}
            <div className="max-h-[380px] overflow-y-auto space-y-1 pr-1">
              {filteredDrills.map((d, idx) => {
                const isDone = stats.solvedIds.includes(d.id);
                const best = stats.bestTimes[d.id];
                const active = d.id === activeDrill.id;
                const dColor = d.rank === 'brilliant' ? '#1baca6' : '#5c8bb0';
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDrillIdx(idx)}
                    className={`w-full text-left px-3 py-2 rounded text-xs flex items-center justify-between gap-2 border transition-colors ${
                      active
                        ? 'bg-[#363430] text-white font-bold'
                        : 'bg-[#302e2b] border-transparent text-[#d6d3cd] hover:bg-[#3a3834]'
                    }`}
                    style={active ? { borderColor: dColor } : undefined}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className="w-6 text-center py-0.5 rounded text-[10px] font-black shrink-0 text-white"
                        style={{ backgroundColor: dColor }}
                      >
                        {d.rank === 'brilliant' ? '!!' : '!'}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate">{d.title}</div>
                        <div className="text-[10px] text-[#9c9891] truncate">
                          {d.pattern} · {d.difficulty}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5">
                      {best !== undefined && (
                        <span className="text-[10px] font-mono text-[#81b64c]">{best.toFixed(1)}s</span>
                      )}
                      {isDone && <Check className="w-3.5 h-3.5 text-[#81b64c]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: THE 15-SECOND RADAR CHECKLIST ================= */}
      {labTab === 'radar' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5 items-start">
          <div className="space-y-2.5">
            {RADAR_CHECKLIST.map((item) => {
              const checked = checkedSteps.includes(item.step);
              const tagColor = item.tag === '!!' ? '#1baca6' : item.tag === '!' ? '#5c8bb0' : '#81b64c';
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() =>
                    setCheckedSteps((prev) =>
                      prev.includes(item.step) ? prev.filter((s) => s !== item.step) : [...prev, item.step]
                    )
                  }
                  className={`w-full text-left rounded-[8px] p-4 border transition-all ${
                    checked
                      ? 'bg-[#2c3329] border-[#81b64c]/60'
                      : 'bg-[#262421] border-[#3a3834] hover:border-[#4e4b45]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center font-black text-xs shrink-0 text-white"
                        style={{ backgroundColor: checked ? '#81b64c' : tagColor }}
                      >
                        {checked ? <Check className="w-4 h-4" /> : item.step}
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-white">{item.title}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#302e2b] text-[#f7c045]">
                            {item.seconds}
                          </span>
                          <span
                            className="text-[10px] font-black px-1.5 py-0.5 rounded text-white"
                            style={{ backgroundColor: tagColor }}
                          >
                            {item.tag === 'BOTH' ? '!! & !' : item.tag}
                          </span>
                        </div>
                        <p className="text-xs text-[#b5b2ac]">{item.prompt}</p>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                          {item.lookFor.map((pt) => (
                            <li key={pt} className="text-[11px] text-[#d6d3cd] flex items-start gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: tagColor }} />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Summary Card */}
          <div className="rounded-[8px] bg-[#262421] border border-[#3a3834] p-4 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-black text-[#1baca6] uppercase tracking-wide inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Why This Finds Moves Faster
              </div>
              <p className="text-xs text-[#b5b2ac] leading-relaxed">
                Most players waste 30+ seconds staring randomly at quiet moves. Grandmasters check forcing candidates in a strict habit loop — so <strong className="text-[#1baca6]">!! sacrifices</strong> and <strong className="text-[#5c8bb0]">! only-moves</strong> jump straight off the board.
              </p>
            </div>

            <div className="p-3 rounded bg-[#302e2b] space-y-2 text-[11px]">
              <div className="font-black text-white">Your Real-Game Habit Loop</div>
              <div className="text-[#1baca6] font-bold">1. Is any King trapped or piece hanging?</div>
              <div className="text-[#d6d3cd] font-bold">2. Scan every check & capture (even wild ones!).</div>
              <div className="text-[#5c8bb0] font-bold">3. Check for a sneaky in-between move (!).</div>
              <div className="text-[#81b64c] font-bold">4. Confirm no back-rank blunder, then play.</div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#b5b2ac]">
                <span>Checklist Reviewed</span>
                <span className="font-mono font-bold text-[#81b64c]">
                  {checkedSteps.length}/{RADAR_CHECKLIST.length}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#302e2b] overflow-hidden">
                <div
                  className="h-full bg-[#81b64c] transition-all duration-300"
                  style={{ width: `${(checkedSteps.length / RADAR_CHECKLIST.length) * 100}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSpeedMode('15');
                setLabTab('drills');
              }}
              className="w-full py-2.5 px-3 rounded bg-[#1baca6] hover:bg-[#199b96] text-white text-xs font-black inline-flex items-center justify-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5" /> Test It in 15s Speed Blitz
            </button>
          </div>
        </div>
      )}

      {/* ================= TAB 3: PATTERN CHEAT SHEET ================= */}
      {labTab === 'patterns' && (
        <div className="space-y-4">
          {(['brilliant', 'great'] as TrainerMoveRank[]).map((rk) => {
            const cards = PATTERN_CHEAT_CARDS.filter((c) => c.rank === rk);
            const isBr = rk === 'brilliant';
            const color = isBr ? '#1baca6' : '#5c8bb0';
            return (
              <div key={rk} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className="px-2 py-0.5 rounded text-xs font-black text-white"
                    style={{ backgroundColor: color }}
                  >
                    {isBr ? '!! Brilliant Triggers' : '! Great Triggers'}
                  </span>
                  <span className="text-xs text-[#9c9891]">
                    {isBr
                      ? 'Patterns where sacrificing material wins mate or overwhelming force'
                      : 'Patterns where one precise move wins, saves, or flips the game'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {cards.map((card) => (
                    <div
                      key={card.id}
                      className="rounded-[8px] bg-[#262421] border border-[#3a3834] p-3.5 flex flex-col justify-between gap-2.5 hover:border-[#4e4b45] transition-colors"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-white">{card.name}</span>
                          <span
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0"
                            style={{ backgroundColor: `${color}26`, color }}
                          >
                            {card.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#b5b2ac] leading-snug">
                          <strong className="text-[#e7e5e0]">Clue:</strong> {card.clue}
                        </p>
                        <div className="px-2 py-1.5 rounded bg-[#302e2b] font-mono text-[11px] font-bold" style={{ color }}>
                          {card.formula}
                        </div>
                        <p className="text-[11px] text-[#9c9891] leading-snug">
                          <strong className="text-[#f7c045]">Speed Tip:</strong> {card.speedTip}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => jumpToPatternPractice(card.rank, card.category)}
                        className="w-full py-1.5 px-2.5 rounded text-[11px] font-extrabold text-white inline-flex items-center justify-center gap-1 transition-opacity hover:opacity-90"
                        style={{ backgroundColor: color }}
                      >
                        Practice {card.category} <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
