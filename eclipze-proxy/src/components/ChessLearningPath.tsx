import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Move, Square } from 'chess.js';
import {
  CHESS_PATH_UNITS,
  CHESS_SECTIONS,
  ChessSectionDef,
  CoachMood,
  DAILY_PUZZLES,
  DAILY_QUESTS,
  DailyPuzzleDef,
  PathLessonNode,
  PathLessonStep,
} from '../data/chessPathLessons';
import { MoveRank } from '../utils/chessAnalysisEngine';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Castle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Dumbbell,
  Flame,
  Gem,
  Gift,
  Heart,
  Info,
  Infinity as InfinityIcon,
  Lightbulb,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';

export interface PathProgress {
  completedNodeIds: string[];
  claimedChestIds: string[];
  unlockedSectionIds?: number[];
  solvedDailyDays?: string[];
  unlockedDailyDays?: string[];
  elo?: number;
  streakGoal?: number;
  xp: number;
  gems: number;
  streak: number;
  unlimitedHearts: boolean;
  todayXp: number;
  todayHighScoreLessons: number;
  todayCrazeCaptures: number;
  todayMinutes?: number;
  todayKey: string;
}

const PATH_STORAGE_KEY = 'eclipze_chess_path_v1';

function todayStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function dayKey(year: number, month: number, day: number): string {
  return `${year}-${month + 1}-${day}`;
}

export function loadPathProgress(): PathProgress {
  const today = todayStamp();
  const base: PathProgress = {
    completedNodeIds: [],
    claimedChestIds: [],
    unlockedSectionIds: [1],
    solvedDailyDays: [],
    unlockedDailyDays: [],
    elo: 200,
    streakGoal: 7,
    xp: 0,
    gems: 250,
    streak: 1,
    unlimitedHearts: true,
    todayXp: 0,
    todayHighScoreLessons: 0,
    todayCrazeCaptures: 0,
    todayMinutes: 0,
    todayKey: today,
  };
  try {
    const raw = localStorage.getItem(PATH_STORAGE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw);
    const sameDay = p.todayKey === today;
    return {
      completedNodeIds: Array.isArray(p.completedNodeIds) ? p.completedNodeIds : [],
      claimedChestIds: Array.isArray(p.claimedChestIds) ? p.claimedChestIds : [],
      unlockedSectionIds: Array.isArray(p.unlockedSectionIds) ? p.unlockedSectionIds : [1],
      solvedDailyDays: Array.isArray(p.solvedDailyDays) ? p.solvedDailyDays : [],
      unlockedDailyDays: Array.isArray(p.unlockedDailyDays) ? p.unlockedDailyDays : [],
      elo: Number(p.elo) || 200,
      streakGoal: Number(p.streakGoal) || 7,
      xp: Number(p.xp) || 0,
      gems: typeof p.gems === 'number' ? p.gems : 250,
      streak: Number(p.streak) || 1,
      unlimitedHearts: p.unlimitedHearts !== false,
      todayXp: sameDay ? Number(p.todayXp) || 0 : 0,
      todayHighScoreLessons: sameDay ? Number(p.todayHighScoreLessons) || 0 : 0,
      todayCrazeCaptures: sameDay ? Number(p.todayCrazeCaptures) || 0 : 0,
      todayMinutes: sameDay ? Number(p.todayMinutes) || 0 : 0,
      todayKey: today,
    };
  } catch {
    return base;
  }
}

export function savePathProgress(next: PathProgress) {
  try {
    localStorage.setItem(PATH_STORAGE_KEY, JSON.stringify(next));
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

function speakText(text: string, enabled: boolean) {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    u.volume = 0.72;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore speech errors
  }
}

const PIECE_VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function computeMaterialDiff(fen: string): number {
  const g = safeChess(fen);
  let diff = 0;
  for (const row of g.board()) {
    for (const sq of row) {
      if (!sq) continue;
      diff += (sq.color === 'w' ? 1 : -1) * (PIECE_VAL[sq.type] || 0);
    }
  }
  return diff;
}

// Fast tactical Coach bot for the built-in Full Match with Coach modal
function pickCoachReply(g: Chess): Move | null {
  const moves = g.moves({ verbose: true });
  if (moves.length === 0) return null;
  // Friendly beginner-club style: prefers checks/captures lightly, occasionally blunders gently
  if (Math.random() < 0.25) {
    return moves[Math.floor(Math.random() * moves.length)];
  }
  let best = moves[0];
  let bestScore = -999;
  for (const mv of moves) {
    let sc = Math.random() * 0.8;
    if (mv.captured) sc += (PIECE_VAL[mv.captured] || 1) * 1.4;
    if (mv.san.includes('#')) sc += 50;
    else if (mv.san.includes('+')) sc += 1.2;
    // Slight preference for central development early
    if (['d4', 'e4', 'd5', 'e5', 'c5', 'c4', 'f6', 'c6', 'f3', 'c3'].includes(mv.to)) sc += 0.35;
    if (sc > bestScore) {
      bestScore = sc;
      best = mv;
    }
  }
  return best;
}

// Expressive SVG Coach character (mood changes live!)
const CoachAvatar: React.FC<{ mood: CoachMood; accent: string; size?: 'sm' | 'lg' }> = ({
  mood,
  accent,
  size = 'sm',
}) => {
  const isHappy = mood === 'happy' || mood === 'excited';
  const isOops = mood === 'oops';
  const boxCls = size === 'lg' ? 'w-20 h-20 rounded-3xl' : 'w-12 h-12 rounded-2xl';
  const svgCls = size === 'lg' ? 'w-16 h-16' : 'w-10 h-10';
  return (
    <div
      className={`${boxCls} flex items-center justify-center shrink-0 border-2 shadow-lg transition-transform duration-200 ${
        mood === 'excited' ? 'scale-110 -rotate-3' : mood === 'oops' ? 'rotate-2' : ''
      }`}
      style={{
        backgroundColor: `${accent}22`,
        borderColor: isOops ? '#ff4b4b' : isHappy ? '#58cc02' : accent,
      }}
    >
      <svg viewBox="0 0 48 48" className={svgCls}>
        <path d="M12 20 C12 11, 36 11, 36 20 Z" fill="#2c2926" />
        <path d="M17 13 L20 8 L24 12 L28 8 L31 13 Z" fill="#f7c045" />
        <circle cx="24" cy="26" r="12" fill="#f1c29b" />
        {isHappy ? (
          <>
            <path d="M17 24 Q20 21 22 24" stroke="#231f1c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <path d="M26 24 Q28 21 31 24" stroke="#231f1c" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="19.5" cy="24" r="1.9" fill="#231f1c" />
            <circle cx="28.5" cy="24" r="1.9" fill="#231f1c" />
          </>
        )}
        {isOops ? (
          <>
            <path d="M16 19.5 L22 21.5" stroke="#231f1c" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M32 19.5 L26 21.5" stroke="#231f1c" strokeWidth="1.8" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path d="M16.5 20.5 L22 19.5" stroke="#231f1c" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M26 19.5 L31.5 20.5" stroke="#231f1c" strokeWidth="1.8" strokeLinecap="round" />
          </>
        )}
        <path d="M17 29.5 Q24 26.5 31 29.5 Q27 32 24 29.8 Q21 32 17 29.5 Z" fill="#3a3029" />
        {isHappy && (
          <path d="M20.5 32 Q24 36 27.5 32" stroke="#c04b4b" strokeWidth="2" fill="none" strokeLinecap="round" />
        )}
        {isOops && <circle cx="24" cy="33" r="1.9" fill="#ff4b4b" />}
      </svg>
    </div>
  );
};

function renderHighlightedPrompt(prompt: string, highlight: string | undefined, color: string) {
  if (!highlight) return prompt;
  const idx = prompt.toLowerCase().indexOf(highlight.toLowerCase());
  if (idx === -1) return prompt;
  return (
    <>
      {prompt.slice(0, idx)}
      <span className="font-black" style={{ color }}>
        {prompt.slice(idx, idx + highlight.length)}
      </span>
      {prompt.slice(idx + highlight.length)}
    </>
  );
}

function fmtElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export interface ChessPathBoardProps {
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

interface ChessLearningPathProps {
  progress: PathProgress;
  onProgressChange: (updater: (prev: PathProgress) => PathProgress) => void;
  renderChessBoard: (props: ChessPathBoardProps) => React.ReactNode;
  onSound: (kind: 'move' | 'capture' | 'check' | 'castle' | 'brilliant' | 'illegal' | 'gameover') => void;
  onIllegalSquare: (sq: Square) => void;
  onOpenCaptureCraze: () => void;
  onOpenBrilliantLab: () => void;
}

type FeedbackState = {
  tier: 'green' | 'amber' | 'red';
  title: string;
  body: string;
} | null;

interface ReviewItem {
  moveNum: number;
  san: string;
  fen: string;
  beforeFen: string;
  quality: 'good' | 'mistake' | 'checkmate';
  note: string;
}

export const ChessLearningPath: React.FC<ChessLearningPathProps> = ({
  progress,
  onProgressChange,
  renderChessBoard,
  onSound,
  onIllegalSquare,
  onOpenCaptureCraze,
  onOpenBrilliantLab,
}) => {
  // Core learning state
  const [activeNode, setActiveNode] = useState<PathLessonNode | null>(null);
  const [testOutSection, setTestOutSection] = useState<ChessSectionDef | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [moveIdx, setMoveIdx] = useState(0);
  const [fen, setFen] = useState('');
  const [selSq, setSelSq] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<Square[]>([]);
  const [moveHighlight, setMoveHighlight] = useState<{ from: Square; to: Square; captured?: boolean; promo?: boolean } | null>(null);
  const [guideArrow, setGuideArrow] = useState<{ from: Square; to: Square; color?: string } | null>(null);
  const [badge, setBadge] = useState<{ sq: Square; rank: MoveRank } | null>(null);
  const [coachMood, setCoachMood] = useState<CoachMood>('thinking');
  const [coachText, setCoachText] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [stepDone, setStepDone] = useState(false);
  const [lessonFinished, setLessonFinished] = useState(false);
  const [celebrationStage, setCelebrationStage] = useState<0 | 1 | 2>(0);
  const [testOutFailed, setTestOutFailed] = useState(false);
  const [streakInLesson, setStreakInLesson] = useState(0);
  const [bestComboInLesson, setBestComboInLesson] = useState(0);
  const [mistakesCount, setMistakesCount] = useState(0);
  const [hearts, setHearts] = useState(5);
  const [hintShown, setHintShown] = useState(false);
  const [waitingReply, setWaitingReply] = useState(false);
  const [pendingPromo, setPendingPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [chestToast, setChestToast] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(false);
  const [quitModalOpen, setQuitModalOpen] = useState(false);
  const [lessonStartMs, setLessonStartMs] = useState(0);
  const [lessonElapsedSec, setLessonElapsedSec] = useState(0);

  // Modals / Overlays
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const [jumpPromptSection, setJumpPromptSection] = useState<ChessSectionDef | null>(null);
  const [aboutEloOpen, setAboutEloOpen] = useState(false);
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [dailyCalDate, setDailyCalDate] = useState(() => new Date());
  const [activeDaily, setActiveDaily] = useState<{ dayKeyStr: string; dayNum: number; puzzle: DailyPuzzleDef } | null>(null);
  const [dailyMoveIdx, setDailyMoveIdx] = useState(0);
  const [dailyPerfect, setDailyPerfect] = useState(true);
  const [dailyDone, setDailyDone] = useState(false);

  // Built-in Full Match with Coach modal
  const [coachMatchOpen, setCoachMatchOpen] = useState(false);
  const [matchFen, setMatchFen] = useState(() => new Chess().fen());
  const [matchSel, setMatchSel] = useState<Square | null>(null);
  const [matchTargets, setMatchTargets] = useState<Square[]>([]);
  const [matchHighlight, setMatchHighlight] = useState<{ from: Square; to: Square; captured?: boolean; promo?: boolean } | null>(null);
  const [matchCoachLine, setMatchCoachLine] = useState('I can’t wait to see what you’re planning.');
  const [matchCoachMood, setMatchCoachMood] = useState<CoachMood>('happy');
  const [matchResult, setMatchResult] = useState<'none' | 'win' | 'loss' | 'draw'>('none');
  const [matchReviewItems, setMatchReviewItems] = useState<ReviewItem[]>([]);
  const [matchReviewOpen, setMatchReviewOpen] = useState(false);
  const [matchReviewIdx, setMatchReviewIdx] = useState(0);
  const [matchPromo, setMatchPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [matchMovesPlayed, setMatchMovesPlayed] = useState(0);
  const [matchThinking, setMatchThinking] = useState(false);

  const replyTimerRef = useRef<number | null>(null);
  const clearTimer = () => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  };
  useEffect(() => clearTimer, []);

  // Track learning minutes for the "Spend 5 minutes learning" Daily Quest!
  useEffect(() => {
    const id = window.setInterval(() => {
      onProgressChange((prev) => ({
        ...prev,
        todayMinutes: (prev.todayMinutes || 0) + 1,
      }));
    }, 60_000);
    return () => window.clearInterval(id);
  }, [onProgressChange]);

  const unlockedSections = progress.unlockedSectionIds || [1];
  const currentElo = progress.elo || 200;

  const firstIncompleteNodeId = useMemo(() => {
    for (const u of CHESS_PATH_UNITS) {
      for (const n of u.nodes) {
        if (n.type === 'chest') {
          if (!progress.claimedChestIds.includes(n.id)) return n.id;
        } else if (!progress.completedNodeIds.includes(n.id)) {
          return n.id;
        }
      }
    }
    return CHESS_PATH_UNITS[0].nodes[0].id;
  }, [progress.completedNodeIds, progress.claimedChestIds]);

  const activeSteps: PathLessonStep[] = testOutSection
    ? testOutSection.testOutSteps
    : activeNode?.steps || [];
  const activeStep: PathLessonStep | null = activeSteps[stepIdx] || null;
  const activeAccent = testOutSection
    ? testOutSection.accent
    : activeNode
      ? CHESS_PATH_UNITS.find((u) => u.id === activeNode.unitId)?.accent || '#58cc02'
      : '#58cc02';

  const initStep = (step: PathLessonStep) => {
    clearTimer();
    setFen(step.fen);
    setMoveIdx(0);
    setSelSq(null);
    setLegalTargets([]);
    setMoveHighlight(null);
    setBadge(null);
    setCoachMood('thinking');
    setCoachText(step.coachPrompt);
    setFeedback(null);
    setStepDone(false);
    setHintShown(false);
    setWaitingReply(false);
    setPendingPromo(null);
    speakText(step.coachPrompt, voiceOn);

    if (step.showGuideArrow && step.sequenceSan[0]) {
      try {
        const g = safeChess(step.fen);
        const mv = g.move(step.sequenceSan[0]);
        setGuideArrow(mv ? { from: mv.from, to: mv.to, color: activeAccent } : null);
      } catch {
        setGuideArrow(null);
      }
    } else {
      setGuideArrow(null);
    }
  };

  const startLessonNode = (node: PathLessonNode) => {
    if (node.type === 'chest') {
      if (progress.claimedChestIds.includes(node.id)) return;
      onSound('brilliant');
      onProgressChange((prev) => ({
        ...prev,
        claimedChestIds: [...prev.claimedChestIds, node.id],
        xp: prev.xp + node.xpReward,
        todayXp: prev.todayXp + node.xpReward,
        gems: prev.gems + node.gemReward,
      }));
      setChestToast(`Chest opened! +${node.xpReward} XP & +${node.gemReward} Gems!`);
      window.setTimeout(() => setChestToast(null), 2600);
      return;
    }
    if (node.type === 'craze') {
      onOpenCaptureCraze();
      return;
    }
    if (node.type === 'match') {
      openCoachMatch();
      return;
    }
    if (node.steps.length === 0) return;
    setTestOutSection(null);
    setTestOutFailed(false);
    setActiveNode(node);
    setStepIdx(0);
    setLessonFinished(false);
    setCelebrationStage(0);
    setStreakInLesson(0);
    setBestComboInLesson(0);
    setMistakesCount(0);
    setHearts(5);
    setLessonStartMs(Date.now());
    initStep(node.steps[0]);
  };

  const startTestOut = (sec: ChessSectionDef) => {
    setJumpPromptSection(null);
    setSectionsOpen(false);
    setActiveNode(null);
    setTestOutFailed(false);
    setTestOutSection(sec);
    setStepIdx(0);
    setLessonFinished(false);
    setCelebrationStage(0);
    setStreakInLesson(0);
    setBestComboInLesson(0);
    setMistakesCount(0);
    setHearts(3); // Exact Duolingo 3-orange-heart test-out gate!
    setLessonStartMs(Date.now());
    if (sec.testOutSteps[0]) initStep(sec.testOutSteps[0]);
  };

  const showHintArrow = () => {
    if (!activeStep || stepDone) return;
    setHintShown(true);
    const san = activeStep.sequenceSan[moveIdx];
    if (!san) return;
    try {
      const g = safeChess(fen);
      const mv = g.move(san);
      if (mv) {
        setSelSq(mv.from);
        setLegalTargets(safeChess(fen).moves({ square: mv.from, verbose: true }).map((m) => m.to));
        setGuideArrow({ from: mv.from, to: mv.to, color: '#f7c045' });
      }
    } catch {
      // ignore
    }
    setCoachMood('thinking');
    setCoachText(activeStep.hintText);
    speakText(activeStep.hintText, voiceOn);
  };

  const executeAttempt = (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (!activeStep) return;
    const g = safeChess(fen);
    let mv: Move | null = null;
    try {
      mv = g.move({ from, to, promotion });
    } catch {
      mv = null;
    }
    if (!mv) return;

    const norm = (s: string) => s.replace(/[+#!?]/g, '');
    const expectedSan = activeStep.sequenceSan[moveIdx];
    const playedNorm = norm(mv.san);

    // Check AMBER tier ("Good, but not quite" — legal/safe alternative, no heart lost!)
    if (playedNorm !== norm(expectedSan)) {
      const amberMsg = activeStep.amberMoves?.[mv.san] || activeStep.amberMoves?.[playedNorm];
      if (amberMsg) {
        onSound('move');
        setSelSq(null);
        setLegalTargets([]);
        setCoachMood('thinking');
        setCoachText(amberMsg);
        setFeedback({ tier: 'amber', title: 'Good, but not quite', body: amberMsg });
        speakText(amberMsg, voiceOn);
        return;
      }

      // RED tier ("Oops, that's not correct")
      onSound('illegal');
      onIllegalSquare(to);
      setSelSq(null);
      setLegalTargets([]);
      setStreakInLesson(0);
      setMistakesCount((m) => m + 1);
      const customHint =
        activeStep.wrongMoveHints?.[mv.san] ||
        activeStep.wrongMoveHints?.[playedNorm] ||
        activeStep.hintText;
      setCoachMood('oops');
      setCoachText(customHint);
      setFeedback({ tier: 'red', title: 'Oops, that’s not correct', body: customHint });
      speakText(customHint, voiceOn);

      if (testOutSection) {
        setHearts((h) => {
          const next = Math.max(0, h - 1);
          if (next === 1) {
            setCoachText('Careful! You can only make 1 more mistake!');
          }
          if (next === 0) {
            setTestOutFailed(true);
          }
          return next;
        });
      } else if (!progress.unlimitedHearts) {
        setHearts((h) => Math.max(0, h - 1));
      }
      return;
    }

    // GREEN tier (Correct move!)
    const nextFen = g.fen();
    setFen(nextFen);
    setSelSq(null);
    setLegalTargets([]);
    setGuideArrow(null);
    setFeedback(null);
    setMoveHighlight({ from: mv.from, to: mv.to, captured: Boolean(mv.captured), promo: Boolean(mv.promotion) });

    const isFinalMove = moveIdx >= activeStep.sequenceSan.length - 1;
    if (isFinalMove) {
      if (activeStep.badgeRank) setBadge({ sq: mv.to, rank: activeStep.badgeRank });
      onSound(activeStep.badgeRank === 'brilliant' || mv.san.includes('#') ? 'brilliant' : 'check');
      setStepDone(true);
      setStreakInLesson((s) => {
        const next = s + 1;
        setBestComboInLesson((b) => Math.max(b, next));
        return next;
      });
      setCoachMood('excited');
      setCoachText(activeStep.doneCoach);
      setFeedback({ tier: 'green', title: activeStep.doneBanner, body: activeStep.doneCoach });
      speakText(`${activeStep.doneBanner} ${activeStep.doneCoach}`, voiceOn);
      return;
    }

    // Multi-step follow-up: auto-play opponent response!
    const praiseIdx = Math.floor(moveIdx / 2);
    const midPraise = activeStep.midCoachPraise?.[praiseIdx] || 'Nice move! Watch my reply…';
    const replySan = activeStep.sequenceSan[moveIdx + 1];
    if (activeStep.badgeRank && moveIdx === 0) {
      setBadge({ sq: mv.to, rank: activeStep.badgeRank });
      onSound(activeStep.badgeRank === 'brilliant' ? 'brilliant' : 'check');
    } else {
      onSound(mv.captured ? 'capture' : mv.san.includes('+') ? 'check' : 'move');
    }
    setCoachMood('happy');
    setCoachText(midPraise);
    speakText(midPraise, voiceOn);
    setWaitingReply(true);

    replyTimerRef.current = window.setTimeout(() => {
      const g2 = safeChess(nextFen);
      let replyMv: Move | null = null;
      try {
        replyMv = g2.move(replySan);
      } catch {
        replyMv = null;
      }
      if (replyMv) {
        setFen(g2.fen());
        setMoveHighlight({ from: replyMv.from, to: replyMv.to, captured: Boolean(replyMv.captured) });
        setBadge(null);
        onSound(replyMv.captured ? 'capture' : 'move');
        setMoveIdx(moveIdx + 2);
      }
      setWaitingReply(false);
    }, 600);
  };

  const handleSquareClick = (sq: Square) => {
    if (!activeStep || stepDone || waitingReply || pendingPromo || testOutFailed) return;
    if (!testOutSection && !progress.unlimitedHearts && hearts <= 0) return;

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
        const isPromo =
          movingPiece?.type === 'p' &&
          ((movingPiece.color === 'w' && sq[1] === '8') || (movingPiece.color === 'b' && sq[1] === '1'));
        if (isPromo) {
          setPendingPromo({ from: selSq, to: sq });
          return;
        }
        executeAttempt(selSq, sq);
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

  const handleContinue = () => {
    if (stepIdx < activeSteps.length - 1) {
      const nextStep = activeSteps[stepIdx + 1];
      setStepIdx(stepIdx + 1);
      initStep(nextStep);
      return;
    }

    const elapsed = Math.max(5, Math.round((Date.now() - lessonStartMs) / 1000));
    setLessonElapsedSec(elapsed);
    const totalMoves = Math.max(1, activeSteps.length);
    const accuracy = Math.max(40, Math.round((totalMoves / (totalMoves + mistakesCount)) * 100));
    setLessonFinished(true);
    setCelebrationStage(0);
    onSound('brilliant');

    if (testOutSection) {
      const secId = testOutSection.id;
      const targetElo = secId * 200;
      onProgressChange((prev) => ({
        ...prev,
        unlockedSectionIds: Array.from(new Set([...(prev.unlockedSectionIds || [1]), ...Array.from({ length: secId }, (_, i) => i + 1)])),
        elo: Math.max(prev.elo || 200, targetElo),
        xp: prev.xp + 40,
        todayXp: prev.todayXp + 40,
        gems: prev.gems + 30,
      }));
    } else if (activeNode) {
      onProgressChange((prev) => ({
        ...prev,
        completedNodeIds: prev.completedNodeIds.includes(activeNode.id)
          ? prev.completedNodeIds
          : [...prev.completedNodeIds, activeNode.id],
        xp: prev.xp + activeNode.xpReward,
        gems: prev.gems + activeNode.gemReward,
        elo: (prev.elo || 200) + (prev.completedNodeIds.includes(activeNode.id) ? 0 : 25),
        todayXp: prev.todayXp + activeNode.xpReward,
        todayHighScoreLessons: accuracy >= 80 ? prev.todayHighScoreLessons + 1 : prev.todayHighScoreLessons,
      }));
    }
  };

  // Enter/Space shortcut for CONTINUE button
  useEffect(() => {
    if ((!activeNode && !testOutSection) || !stepDone || lessonFinished) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleContinue();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ================= DAILY PUZZLE CALENDAR =================
  const openDailyPuzzle = (dayNum: number) => {
    const year = dailyCalDate.getFullYear();
    const month = dailyCalDate.getMonth();
    const dk = dayKey(year, month, dayNum);
    const today = new Date();
    const isToday = year === today.getFullYear() && month === today.getMonth() && dayNum === today.getDate();
    const isUnlocked = isToday || (progress.unlockedDailyDays || []).includes(dk);

    if (!isUnlocked) {
      if (progress.gems < 200) {
        setChestToast('Need 200 gems to unlock past daily puzzles!');
        window.setTimeout(() => setChestToast(null), 2400);
        return;
      }
      onProgressChange((prev) => ({
        ...prev,
        gems: prev.gems - 200,
        unlockedDailyDays: [...(prev.unlockedDailyDays || []), dk],
      }));
    }
    const puzzle = DAILY_PUZZLES[(dayNum - 1) % DAILY_PUZZLES.length];
    setActiveDaily({ dayKeyStr: dk, dayNum, puzzle });
    setFen(puzzle.fen);
    setDailyMoveIdx(0);
    setDailyPerfect(true);
    setDailyDone(false);
    setSelSq(null);
    setLegalTargets([]);
    setMoveHighlight(null);
    setFeedback(null);
    setCoachMood('thinking');
    setCoachText(puzzle.coachPrompt);
    speakText(puzzle.coachPrompt, voiceOn);
  };

  const handleDailySquareClick = (sq: Square) => {
    if (!activeDaily || dailyDone || waitingReply || pendingPromo) return;
    const g = safeChess(fen);
    const piece = g.get(sq);
    if (selSq) {
      if (sq === selSq) {
        setSelSq(null);
        setLegalTargets([]);
        return;
      }
      if (legalTargets.includes(sq)) {
        const mvPiece = g.get(selSq);
        const isPromo = mvPiece?.type === 'p' && sq[1] === '8';
        if (isPromo) {
          setPendingPromo({ from: selSq, to: sq });
          return;
        }
        attemptDailyMove(selSq, sq);
        return;
      }
      if (piece && piece.color === g.turn()) {
        setSelSq(sq);
        setLegalTargets(g.moves({ square: sq, verbose: true }).map((m) => m.to));
      }
      return;
    }
    if (piece && piece.color === g.turn()) {
      setSelSq(sq);
      setLegalTargets(g.moves({ square: sq, verbose: true }).map((m) => m.to));
    }
  };

  const attemptDailyMove = (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') => {
    if (!activeDaily) return;
    const g = safeChess(fen);
    let mv: Move | null = null;
    try {
      mv = g.move({ from, to, promotion });
    } catch {
      mv = null;
    }
    if (!mv) return;
    const norm = (s: string) => s.replace(/[+#!?]/g, '');
    const expected = activeDaily.puzzle.sequenceSan[dailyMoveIdx];
    if (norm(mv.san) !== norm(expected)) {
      onSound('illegal');
      onIllegalSquare(to);
      setDailyPerfect(false);
      setSelSq(null);
      setLegalTargets([]);
      setCoachMood('oops');
      setCoachText(activeDaily.puzzle.hintText);
      setFeedback({ tier: 'red', title: 'Oops, that’s not correct', body: activeDaily.puzzle.hintText });
      return;
    }

    const nextFen = g.fen();
    setFen(nextFen);
    setSelSq(null);
    setLegalTargets([]);
    setMoveHighlight({ from: mv.from, to: mv.to, captured: Boolean(mv.captured), promo: Boolean(mv.promotion) });
    setFeedback(null);

    if (dailyMoveIdx >= activeDaily.puzzle.sequenceSan.length - 1) {
      onSound('brilliant');
      setDailyDone(true);
      setCoachMood('excited');
      setCoachText(activeDaily.puzzle.doneCoach);
      setFeedback({ tier: 'green', title: dailyPerfect ? 'Perfect solve!' : 'Solved!', body: activeDaily.puzzle.doneCoach });
      onProgressChange((prev) => ({
        ...prev,
        solvedDailyDays: Array.from(new Set([...(prev.solvedDailyDays || []), activeDaily.dayKeyStr])),
        xp: prev.xp + (dailyPerfect ? 25 : 15),
        todayXp: prev.todayXp + (dailyPerfect ? 25 : 15),
        gems: prev.gems + 15,
      }));
      return;
    }

    onSound(mv.captured ? 'capture' : 'check');
    setCoachMood('happy');
    setCoachText('Nice! Keep going…');
    setWaitingReply(true);
    replyTimerRef.current = window.setTimeout(() => {
      const g2 = safeChess(nextFen);
      const replyMv = g2.move(activeDaily.puzzle.sequenceSan[dailyMoveIdx + 1]);
      if (replyMv) {
        setFen(g2.fen());
        setMoveHighlight({ from: replyMv.from, to: replyMv.to, captured: Boolean(replyMv.captured) });
        setDailyMoveIdx(dailyMoveIdx + 2);
      }
      setWaitingReply(false);
    }, 520);
  };

  // ================= FULL MATCH WITH COACH =================
  const openCoachMatch = () => {
    const startFen = new Chess().fen();
    setCoachMatchOpen(true);
    setMatchFen(startFen);
    setMatchSel(null);
    setMatchTargets([]);
    setMatchHighlight(null);
    setMatchCoachLine('I can’t wait to see what you’re planning.');
    setMatchCoachMood('happy');
    setMatchResult('none');
    setMatchReviewItems([]);
    setMatchReviewOpen(false);
    setMatchReviewIdx(0);
    setMatchPromo(null);
    setMatchMovesPlayed(0);
    setMatchThinking(false);
    speakText('I can’t wait to see what you’re planning.', voiceOn);
  };

  const executeMatchMove = (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') => {
    const beforeFen = matchFen;
    const g = safeChess(matchFen);
    const beforeDiff = computeMaterialDiff(beforeFen);
    let mv: Move | null = null;
    try {
      mv = g.move({ from, to, promotion });
    } catch {
      mv = null;
    }
    if (!mv) return;
    const afterFen = g.fen();
    const afterDiff = computeMaterialDiff(afterFen);
    setMatchFen(afterFen);
    setMatchSel(null);
    setMatchTargets([]);
    setMatchHighlight({ from: mv.from, to: mv.to, captured: Boolean(mv.captured), promo: Boolean(mv.promotion) });
    setMatchMovesPlayed((c) => c + 1);

    // Record review note!
    let quality: ReviewItem['quality'] = 'good';
    let note = 'Solid move! Development matters more than people think.';
    if (g.isCheckmate()) {
      quality = 'checkmate';
      note = 'That checkmate was electric! Clean finish!';
    } else if (mv.captured) {
      note = `Great grab taking Black’s ${mv.captured.toUpperCase()}!`;
    } else if (matchMovesPlayed === 3 && !mv.flags.includes('k') && !mv.flags.includes('q')) {
      quality = 'mistake';
      note = 'Remember to castle your king to a safer spot!';
    } else if (afterDiff < beforeDiff) {
      quality = 'mistake';
      note = 'Your piece stepped into trouble — keep defenders nearby!';
    }
    setMatchReviewItems((prev) => [
      ...prev,
      { moveNum: prev.length + 1, san: mv!.san, fen: afterFen, beforeFen, quality, note },
    ]);

    if (g.isGameOver()) {
      onSound('brilliant');
      if (g.isCheckmate()) {
        setMatchResult('win');
        setMatchCoachLine('Why does it hurt so much?');
        setMatchCoachMood('oops');
        onProgressChange((prev) => ({
          ...prev,
          xp: prev.xp + 30,
          todayXp: prev.todayXp + 30,
          gems: prev.gems + 25,
          elo: (prev.elo || 200) + 35,
          completedNodeIds: prev.completedNodeIds.includes('u2-def-match')
            ? prev.completedNodeIds
            : [...prev.completedNodeIds, 'u2-def-match'],
        }));
      } else {
        setMatchResult('draw');
        setMatchCoachLine('Draw! Rematch anytime.');
        setMatchCoachMood('thinking');
      }
      return;
    }

    onSound(mv.captured ? 'capture' : mv.san.includes('+') ? 'check' : 'move');
    if (mv.captured) {
      setMatchCoachLine('I’ll do better next time, king.');
      setMatchCoachMood('oops');
    }
    setMatchThinking(true);
    replyTimerRef.current = window.setTimeout(() => {
      const g2 = safeChess(afterFen);
      const reply = pickCoachReply(g2);
      if (reply) {
        g2.move(reply);
        setMatchFen(g2.fen());
        setMatchHighlight({ from: reply.from, to: reply.to, captured: Boolean(reply.captured) });
        if (g2.isCheckmate()) {
          setMatchResult('loss');
          setMatchCoachLine('Got you! Good game — try reviewing your moves.');
          setMatchCoachMood('excited');
          onSound('gameover');
        } else if (reply.captured) {
          setMatchCoachLine('Ooh, free piece!');
          setMatchCoachMood('happy');
          onSound('capture');
        } else {
          onSound('move');
        }
      }
      setMatchThinking(false);
    }, 360);
  };

  const handleMatchSquareClick = (sq: Square) => {
    if (matchResult !== 'none' || matchThinking || matchPromo) return;
    const g = safeChess(matchFen);
    const p = g.get(sq);
    if (matchSel) {
      if (sq === matchSel) {
        setMatchSel(null);
        setMatchTargets([]);
        return;
      }
      if (matchTargets.includes(sq)) {
        const mp = g.get(matchSel);
        if (mp?.type === 'p' && sq[1] === '8') {
          setMatchPromo({ from: matchSel, to: sq });
          return;
        }
        executeMatchMove(matchSel, sq);
        return;
      }
      if (p && p.color === 'w') {
        setMatchSel(sq);
        setMatchTargets(g.moves({ square: sq, verbose: true }).map((m) => m.to));
      }
      return;
    }
    if (p && p.color === 'w') {
      setMatchSel(sq);
      setMatchTargets(g.moves({ square: sq, verbose: true }).map((m) => m.to));
    }
  };

  // ================= ACTIVE LESSON / TEST-OUT FULL-FOCUS PLAYER =================
  if (activeNode || testOutSection) {
    if (testOutFailed && testOutSection) {
      return (
        <div className="max-w-[520px] mx-auto rounded-[18px] bg-[#131f24] border-2 border-[#2a3940] p-8 text-center space-y-5 shadow-2xl">
          <div className="flex justify-center">
            <CoachAvatar mood="oops" accent="#ff4b4b" size="lg" />
          </div>
          <h2 className="text-2xl font-black text-white">
            You didn’t unlock {testOutSection.title}, but you can try again later!
          </h2>
          <p className="text-sm text-[#9eb2bc]">Review a couple lessons on the path to sharpen up, then retake the test-out.</p>
          <button
            type="button"
            onClick={() => {
              setTestOutSection(null);
              setTestOutFailed(false);
            }}
            className="w-full py-3.5 rounded-[12px] bg-[#38bdf8] hover:bg-[#0ea5e9] text-[#052333] font-black text-sm uppercase tracking-wide shadow-[0_4px_0_#0284c7]"
          >
            Continue
          </button>
        </div>
      );
    }

    if (lessonFinished) {
      const totalSteps = Math.max(1, activeSteps.length);
      const accuracy = Math.max(40, Math.round((totalSteps / (totalSteps + mistakesCount)) * 100));
      const xpEarned = testOutSection ? 40 : activeNode!.xpReward;
      const isPerfect = mistakesCount === 0;

      if (celebrationStage === 0) {
        return (
          <div className="max-w-[560px] mx-auto rounded-[18px] bg-[#131f24] border-2 border-[#2a3940] p-7 text-center space-y-5 shadow-2xl">
            <div className="flex justify-center">
              <CoachAvatar mood="excited" accent={isPerfect ? '#38bdf8' : '#f7c045'} size="lg" />
            </div>
            <div className="space-y-1">
              <div className="text-2xl font-black text-[#f7c045]">
                {testOutSection
                  ? `${testOutSection.title} Unlocked!`
                  : isPerfect
                    ? 'Perfect lesson!'
                    : 'Lesson complete!'}
              </div>
              <p className="text-sm font-bold text-[#9eb2bc]">
                {bestComboInLesson >= 3 ? `${bestComboInLesson} right answers in a row! Keep it up!` : 'Every puzzle makes your board vision faster.'}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-[14px] bg-[#1e2c33] border-2 border-[#f7c045] p-3">
                <div className="text-[10px] font-black uppercase text-[#f7c045]">Total XP</div>
                <div className="text-xl font-black text-white mt-0.5 flex items-center justify-center gap-1">
                  <Zap className="w-4 h-4 text-[#f7c045] fill-[#f7c045]" /> +{xpEarned}
                </div>
              </div>
              <div className="rounded-[14px] bg-[#1e2c33] border-2 border-[#58cc02] p-3">
                <div className="text-[10px] font-black uppercase text-[#58cc02]">
                  {isPerfect ? 'Combo' : 'Accuracy'}
                </div>
                <div className="text-xl font-black text-white mt-0.5">
                  {isPerfect ? `x${bestComboInLesson}` : `${accuracy}%`}
                </div>
              </div>
              <div className="rounded-[14px] bg-[#1e2c33] border-2 border-[#38bdf8] p-3">
                <div className="text-[10px] font-black uppercase text-[#38bdf8]">Speedy</div>
                <div className="text-xl font-black text-white mt-0.5 flex items-center justify-center gap-1">
                  <Clock className="w-4 h-4 text-[#38bdf8]" /> {fmtElapsed(lessonElapsedSec)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCelebrationStage(1)}
              className="w-full py-3.5 rounded-[12px] bg-[#38bdf8] hover:bg-[#0ea5e9] text-[#052333] font-black text-sm uppercase tracking-wide shadow-[0_4px_0_#0284c7]"
            >
              Claim XP
            </button>
          </div>
        );
      }

      if (celebrationStage === 1) {
        return (
          <div className="max-w-[540px] mx-auto rounded-[18px] bg-[#131f24] border-2 border-[#2a3940] p-7 space-y-5 shadow-2xl">
            <h2 className="text-2xl font-black text-white text-center">Daily Quests update!</h2>
            <div className="space-y-3.5">
              {DAILY_QUESTS.map((q) => {
                const curr =
                  q.kind === 'xp'
                    ? progress.todayXp
                    : q.kind === 'highScoreLessons'
                      ? progress.todayHighScoreLessons
                      : q.kind === 'crazeCaptures'
                        ? progress.todayCrazeCaptures
                        : progress.todayMinutes || 0;
                const pct = Math.min(100, Math.round((curr / q.goal) * 100));
                return (
                  <div key={q.id} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-black text-white">
                      <span>{q.title}</span>
                      <span className="font-mono text-[#a855f7]">{Math.min(curr, q.goal)}/{q.goal}</span>
                    </div>
                    <div className="h-4 rounded-full bg-[#2a3940] overflow-hidden relative">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{ width: `${pct}%`, backgroundColor: curr >= q.goal ? '#58cc02' : q.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setCelebrationStage(2)}
              className="w-full py-3.5 rounded-[12px] bg-[#58cc02] hover:bg-[#4db800] text-[#0c2000] font-black text-sm uppercase tracking-wide shadow-[0_4px_0_#3f9600]"
            >
              Continue
            </button>
          </div>
        );
      }

      // Stage 2: Streak Goal Picker!
      return (
        <div className="max-w-[540px] mx-auto rounded-[18px] bg-[#131f24] border-2 border-[#2a3940] p-7 text-center space-y-5 shadow-2xl">
          <div className="w-20 h-20 mx-auto rounded-full bg-[#e6912c]/20 border-4 border-[#e6912c] flex items-center justify-center animate-bounce">
            <Flame className="w-10 h-10 text-[#e6912c] fill-[#e6912c]" />
          </div>
          <div>
            <div className="text-3xl font-black text-[#e6912c]">{progress.streak} day streak!</div>
            <p className="text-xs font-bold text-[#9eb2bc] mt-1">Commit to a streak goal to build unstoppable tactics vision:</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[7, 14, 30, 50].map((goal) => {
              const selected = (progress.streakGoal || 7) === goal;
              return (
                <button
                  key={goal}
                  type="button"
                  onClick={() => onProgressChange((prev) => ({ ...prev, streakGoal: goal }))}
                  className={`py-3 px-4 rounded-[12px] border-2 font-black text-sm transition-colors ${
                    selected
                      ? 'bg-[#e6912c]/20 border-[#e6912c] text-[#f7c045]'
                      : 'bg-[#1e2c33] border-[#32434c] text-[#b5c4cc] hover:text-white'
                  }`}
                >
                  {goal} day streak
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveNode(null);
              setTestOutSection(null);
            }}
            className="w-full py-3.5 rounded-[12px] bg-[#58cc02] hover:bg-[#4db800] text-[#0c2000] font-black text-sm uppercase tracking-wide shadow-[0_4px_0_#3f9600]"
          >
            Back to Path
          </button>
        </div>
      );
    }

    const totalSteps = activeSteps.length;
    const progressPct = Math.round(((stepIdx + (stepDone ? 1 : 0)) / Math.max(1, totalSteps)) * 100);
    const barColor = streakInLesson >= 10 ? '#38bdf8' : streakInLesson >= 5 ? '#f7c045' : '#58cc02';
    const outOfHearts = !testOutSection && !progress.unlimitedHearts && hearts <= 0;

    return (
      <div className="relative max-w-[780px] mx-auto rounded-[16px] bg-[#131f24] border border-[#2a3940] overflow-hidden shadow-2xl">
        {/* Top Progress Bar + Combo Milestone + Voice + Hearts */}
        <div className="px-5 pt-4 pb-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setQuitModalOpen(true)}
            aria-label="Exit lesson"
            className="p-1.5 rounded-full text-[#8da2ac] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex-1 space-y-1">
            {streakInLesson >= 2 && (
              <div className="text-[11px] font-black tracking-wide uppercase" style={{ color: barColor }}>
                {streakInLesson >= 10 ? `⚡ COMBO x${streakInLesson}!` : streakInLesson >= 5 ? `⚡ COMBO x${streakInLesson}` : `COMBO x${streakInLesson}`}
              </div>
            )}
            <div className="w-full h-3.5 rounded-full bg-[#2a3940] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: `${Math.max(4, progressPct)}%`, backgroundColor: barColor }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            aria-label="Toggle Coach Voice"
            className={`p-1.5 rounded-[8px] border ${
              voiceOn ? 'bg-[#1baca6]/20 border-[#1baca6] text-[#1baca6]' : 'bg-[#1e2c33] border-[#32434c] text-[#8da2ac]'
            }`}
          >
            {voiceOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {testOutSection ? (
            <div className="flex items-center gap-1 shrink-0">
              {[0, 1, 2].map((i) => (
                <Heart
                  key={i}
                  className={`w-5 h-5 ${i < hearts ? 'fill-[#f7941d] text-[#f7941d]' : 'text-[#3d5059]'}`}
                />
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1 text-[#ff4b4b] font-black text-sm shrink-0">
              <Heart className="w-5 h-5 fill-[#ff4b4b]" />
              {progress.unlimitedHearts ? <InfinityIcon className="w-5 h-5" /> : <span>{hearts}</span>}
            </div>
          )}
        </div>

        {/* Tag + Coach Speech Bubble */}
        {activeStep && (
          <div className="px-5 pb-3 max-w-[560px] mx-auto space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider text-white"
                style={{
                  backgroundColor:
                    activeStep.tag === 'HARD PUZZLE'
                      ? '#ff4b4b'
                      : activeStep.tag === 'BOSS'
                        ? '#1baca6'
                        : activeStep.tag === 'REVIEW CONCEPT'
                          ? '#a855f7'
                          : activeStep.tag === 'AGAIN!'
                            ? '#e6912c'
                            : '#a855f7',
                }}
              >
                <Sparkles className="w-3 h-3" /> {activeStep.tag}
              </span>
              <span className="text-lg font-black text-white">{activeStep.title}</span>
            </div>

            <div className="flex items-center gap-3">
              <CoachAvatar mood={coachMood} accent={activeAccent} />
              <div className="relative flex-1 rounded-[14px] bg-[#1e2c33] border-2 border-[#32434c] px-4 py-2.5 text-sm font-bold text-white leading-snug">
                {renderHighlightedPrompt(coachText, activeStep.highlight, activeAccent)}
              </div>
            </div>
          </div>
        )}

        {/* Board */}
        <div className="px-4 pb-4 flex justify-center">
          <div className="relative w-full max-w-[500px]">
            {renderChessBoard({
              boardFen: fen,
              selSq,
              targets: legalTargets,
              onSquareClick: handleSquareClick,
              moveHighlight,
              arrow: guideArrow,
              badge,
            })}

            {pendingPromo && (
              <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px] flex items-center justify-center rounded-[8px] z-20">
                <div className="bg-[#1e2c33] border-2 border-[#5c8bb0] rounded-[12px] p-4 space-y-3 text-center shadow-2xl">
                  <div className="text-xs font-black uppercase text-white">Pawn Promotion</div>
                  <div className="grid grid-cols-4 gap-2">
                    {([
                      { p: 'q' as const, label: 'Queen', sym: '♕' },
                      { p: 'r' as const, label: 'Rook', sym: '♖' },
                      { p: 'b' as const, label: 'Bishop', sym: '♗' },
                      { p: 'n' as const, label: 'Knight', sym: '♘' },
                    ]).map((it) => (
                      <button
                        key={it.p}
                        type="button"
                        onClick={() => {
                          const { from, to } = pendingPromo;
                          setPendingPromo(null);
                          executeAttempt(from, to, it.p);
                        }}
                        className="px-3 py-2 rounded-[8px] bg-[#2a3940] hover:bg-[#1baca6] text-white border border-[#3d5059]"
                      >
                        <div className="text-2xl">{it.sym}</div>
                        <div className="text-[10px] font-bold">{it.label}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {outOfHearts && (
              <div className="absolute inset-0 bg-black/75 flex items-center justify-center rounded-[8px] z-20 p-4">
                <div className="bg-[#1e2c33] border-2 border-[#ff4b4b] rounded-[12px] p-5 max-w-[300px] text-center space-y-3">
                  <Heart className="w-10 h-10 text-[#ff4b4b] fill-[#ff4b4b] mx-auto" />
                  <h3 className="text-base font-black text-white">Out of Hearts!</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setHearts(5);
                      if (activeStep) initStep(activeStep);
                    }}
                    className="w-full py-2.5 rounded-[10px] bg-[#58cc02] text-[#0c2000] font-black text-xs uppercase"
                  >
                    Refill &amp; Retry
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 3-TIER DUOLINGO FEEDBACK BAR (Green / Amber / Red!) */}
        <div
          className={`px-5 py-4 border-t-2 flex items-center justify-between gap-3 transition-colors ${
            feedback?.tier === 'green'
              ? 'bg-[#202f18] border-[#58cc02]/60'
              : feedback?.tier === 'amber'
                ? 'bg-[#332a12] border-[#f7c045]/60'
                : feedback?.tier === 'red'
                  ? 'bg-[#381b1b] border-[#ff4b4b]/60'
                  : 'bg-[#131f24] border-[#2a3940]'
          }`}
        >
          {feedback?.tier === 'green' ? (
            <>
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#58cc02] flex items-center justify-center shrink-0">
                  <Check className="w-6 h-6 text-[#0c2000] stroke-[3]" />
                </div>
                <div>
                  <div className="text-lg font-black text-[#58cc02]">{feedback.title}</div>
                  <div className="text-xs text-[#cfe8bc]">{feedback.body}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleContinue}
                className="px-7 py-3 rounded-[12px] bg-[#58cc02] hover:bg-[#4db800] text-[#0c2000] font-black text-sm uppercase tracking-wide shadow-[0_4px_0_#3f9600]"
              >
                {activeStep?.tag === 'HARD PUZZLE' ? 'Crushed It' : 'Continue'}
              </button>
            </>
          ) : feedback?.tier === 'amber' ? (
            <>
              <div>
                <div className="text-base font-black text-[#f7c045]">{feedback.title}</div>
                <div className="text-xs text-[#f6e3a8]">{feedback.body}</div>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="px-6 py-3 rounded-[12px] bg-[#f7c045] hover:bg-[#eab308] text-[#2a1f00] font-black text-sm uppercase shadow-[0_4px_0_#b48307]"
              >
                Try Again
              </button>
            </>
          ) : feedback?.tier === 'red' ? (
            <>
              <div>
                <div className="text-base font-black text-[#ff4b4b]">{feedback.title}</div>
                <div className="text-xs text-[#f7bcbc]">{feedback.body}</div>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="px-6 py-3 rounded-[12px] bg-[#ff4b4b] hover:bg-[#ee3f3f] text-white font-black text-sm uppercase shadow-[0_4px_0_#b82525]"
              >
                Try Again
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => activeStep && initStep(activeStep)}
                className="px-3.5 py-2.5 rounded-[10px] bg-[#1e2c33] hover:bg-[#2a3940] border-2 border-[#32434c] text-[#9eb2bc] text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
              <button
                type="button"
                onClick={showHintArrow}
                className="px-4 py-2.5 rounded-[10px] bg-[#1e2c33] hover:bg-[#2a3940] border-2 border-[#32434c] text-[#f7c045] text-xs font-black inline-flex items-center gap-1.5 uppercase tracking-wide"
              >
                <Lightbulb className="w-4 h-4" /> {hintShown ? 'Hint Shown' : 'Hint'}
              </button>
            </>
          )}
        </div>

        {/* QUIT CONFIRMATION MODAL (exact Duolingo!) */}
        {quitModalOpen && (
          <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4 z-40">
            <div className="bg-[#1e2c33] border-2 border-[#32434c] rounded-[18px] p-6 max-w-[340px] w-full text-center space-y-4 shadow-2xl">
              <div className="flex justify-center">
                <CoachAvatar mood="oops" accent="#38bdf8" size="lg" />
              </div>
              <h3 className="text-lg font-black text-white">Wait, don’t go!</h3>
              <p className="text-xs text-[#b5c4cc]">You’ll lose your progress if you quit now.</p>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setQuitModalOpen(false)}
                  className="w-full py-3 rounded-[12px] bg-[#38bdf8] text-[#052333] font-black text-xs uppercase shadow-[0_4px_0_#0284c7]"
                >
                  Keep Learning
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearTimer();
                    setQuitModalOpen(false);
                    setActiveNode(null);
                    setTestOutSection(null);
                  }}
                  className="w-full py-2.5 rounded-[12px] text-[#ff4b4b] hover:bg-[#ff4b4b]/10 font-black text-xs uppercase"
                >
                  End Session
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ================= MAIN WINDING SKILL PATH MAP =================
  const totalLessonsCount = CHESS_PATH_UNITS.reduce(
    (sum, u) => sum + u.nodes.filter((n) => n.type !== 'chest' && n.type !== 'craze').length,
    0
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
      {/* Winding Path Column */}
      <div className="space-y-8 relative">
        {chestToast && (
          <div className="sticky top-2 z-30 mx-auto w-fit px-4 py-2 rounded-full bg-[#f7c045] text-[#231900] font-black text-xs shadow-xl animate-bounce">
            {chestToast}
          </div>
        )}

        {CHESS_PATH_UNITS.map((unit) => {
          const isSecUnlocked = unlockedSections.includes(unit.sectionId);
          return (
            <div key={unit.id} className="space-y-6">
              {/* Unit Header Banner (clickable to open Section 1–7 ELO Map!) */}
              <button
                type="button"
                onClick={() => setSectionsOpen(true)}
                className="w-full text-left rounded-[16px] px-5 py-4 flex items-center justify-between gap-3 shadow-lg hover:brightness-105 transition-all"
                style={{
                  backgroundColor: unit.accent,
                  boxShadow: `0 5px 0 ${unit.accentDark}`,
                }}
              >
                <div>
                  <div className="text-[11px] font-black uppercase tracking-wider text-white/90 inline-flex items-center gap-1.5">
                    ← {unit.label} {!isSecUnlocked && '· TEST OUT'}
                  </div>
                  <h2 className="text-xl font-black text-white leading-tight">{unit.title}</h2>
                  <p className="text-xs font-semibold text-white/90 mt-0.5">{unit.subtitle}</p>
                </div>
                <div className="text-xs font-black text-white bg-black/20 px-3 py-1.5 rounded-[10px] shrink-0">
                  {unit.nodes.filter((n) => n.type !== 'chest' && progress.completedNodeIds.includes(n.id)).length}/
                  {unit.nodes.filter((n) => n.type !== 'chest').length} Done
                </div>
              </button>

              {/* Winding Circular Nodes */}
              <div className="flex flex-col items-center gap-6 py-2">
                {unit.nodes.map((node) => {
                  const isChest = node.type === 'chest';
                  const isDone = isChest
                    ? progress.claimedChestIds.includes(node.id)
                    : progress.completedNodeIds.includes(node.id);
                  const isStart = node.id === firstIncompleteNodeId;
                  const translateX = node.pathOffset * 68;

                  const NodeIcon =
                    isChest
                      ? Gift
                      : node.type === 'craze'
                        ? Sparkles
                        : node.type === 'match'
                          ? Castle
                          : node.type === 'review'
                            ? Dumbbell
                            : node.type === 'unit_review'
                              ? Trophy
                              : node.type === 'boss'
                                ? Crown
                                : Star;

                  return (
                    <div
                      key={node.id}
                      className="relative flex flex-col items-center"
                      style={{ transform: `translateX(${translateX}px)` }}
                    >
                      {isStart && (
                        <div className="mb-2 px-3 py-1 rounded-[10px] bg-[#1e2c33] border-2 border-[#32434c] text-[11px] font-black uppercase tracking-wider text-white shadow-lg animate-bounce">
                          {isChest ? 'OPEN' : `START +${node.xpReward} XP`}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => startLessonNode(node)}
                        className={`group relative w-20 h-[72px] flex items-center justify-center transition-all active:translate-y-1 ${
                          isChest ? 'rounded-[18px]' : 'rounded-full'
                        }`}
                        style={{
                          backgroundColor: isDone ? '#f7c045' : isStart ? unit.accent : '#37464f',
                          boxShadow: isDone
                            ? '0 7px 0 #b88a1c'
                            : isStart
                              ? `0 7px 0 ${unit.accentDark}`
                              : '0 7px 0 #263138',
                        }}
                      >
                        <NodeIcon
                          className={`w-9 h-9 ${
                            isDone ? 'text-[#5b3d00]' : isStart ? 'text-white' : 'text-[#8da2ac]'
                          } ${node.type === 'lesson' && (isDone || isStart) ? 'fill-current' : ''}`}
                        />
                        {isDone && !isChest && (
                          <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#58cc02] border-2 border-[#131f24] flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 text-[#0c2000] stroke-[3]" />
                          </span>
                        )}
                      </button>

                      <div className="mt-2 text-center max-w-[185px]">
                        <div className="text-xs font-black text-white leading-tight">{node.title}</div>
                        <div className="text-[10px] font-bold text-[#8da2ac] mt-0.5">
                          {isChest
                            ? `+${node.xpReward} XP · +${node.gemReward} Gems`
                            : node.type === 'craze'
                              ? '1:30 Mini Match · ★★★'
                              : node.type === 'match'
                                ? `Vs Coach · +${node.xpReward} XP`
                                : `${node.steps.length} steps · +${node.xpReward} XP`}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* JUMP HERE? Section 4–7 Preview Gate */}
        <button
          type="button"
          onClick={() => setSectionsOpen(true)}
          className="w-full py-4 rounded-[14px] bg-[#1e2c33] hover:bg-[#263840] border-2 border-dashed border-[#32434c] text-center space-y-1 transition-colors"
        >
          <div className="text-xs font-black uppercase tracking-wider text-[#38bdf8]">
            Sections 1–7 ELO Map (0 to 1200+ ELO)
          </div>
          <div className="text-xs font-bold text-[#9eb2bc]">Jump ahead by passing a 3-heart test-out →</div>
        </button>
      </div>

      {/* Right Sidebar */}
      <div className="space-y-4 lg:sticky lg:top-4">
        {/* Top Stats Bar (ELO, Streak, Gems, Hearts Toggle) */}
        <div className="rounded-[12px] bg-[#1e2528] border border-[#323e44] p-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setAboutEloOpen(true)}
            className="inline-flex items-center gap-1 text-xs font-black text-[#58cc02] hover:underline"
            title="About your Chess ELO"
          >
            <Trophy className="w-4 h-4" /> {currentElo}
          </button>
          <div className="inline-flex items-center gap-1 text-xs font-black text-[#e6912c]">
            <Flame className="w-4 h-4 fill-[#e6912c]" /> {progress.streak}
          </div>
          <div className="inline-flex items-center gap-1 text-xs font-black text-[#38bdf8]">
            <Gem className="w-4 h-4" /> {progress.gems}
          </div>
          <button
            type="button"
            onClick={() =>
              onProgressChange((prev) => ({ ...prev, unlimitedHearts: !prev.unlimitedHearts }))
            }
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2a3439] text-xs font-black text-[#ff4b4b] hover:bg-[#344147]"
          >
            <Heart className="w-3.5 h-3.5 fill-[#ff4b4b]" />
            {progress.unlimitedHearts ? <InfinityIcon className="w-4 h-4" /> : '5'}
          </button>
        </div>

        {/* Play Chess vs Coach Card (matching Duolingo screenshot!) */}
        <div className="rounded-[14px] bg-[#1e2528] border border-[#323e44] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white">Play Coach</h3>
            <button
              type="button"
              onClick={() => setSectionsOpen(true)}
              className="text-[10px] font-black uppercase text-[#38bdf8] hover:underline"
            >
              Sections Map
            </button>
          </div>
          <div className="flex items-center gap-3">
            <CoachAvatar mood="happy" accent="#e879b9" />
            <div className="text-xs text-[#b5c4cc] leading-snug">
              <div className="font-black text-white">Live Match + Game Review</div>
              Coach speaks live &amp; reviews your mistakes after!
            </div>
          </div>
          <button
            type="button"
            onClick={openCoachMatch}
            className="w-full py-2.5 rounded-[10px] bg-[#58cc02] hover:bg-[#4db800] text-[#0c2000] font-black text-xs uppercase tracking-wide shadow-[0_4px_0_#3f9600]"
          >
            Play Coach +30 XP
          </button>
        </div>

        {/* Daily Puzzle Calendar Launch Card */}
        <button
          type="button"
          onClick={() => {
            setActiveDaily(null);
            setDailyModalOpen(true);
          }}
          className="w-full rounded-[14px] bg-[#1e2528] border border-[#38bdf8]/40 hover:border-[#38bdf8] p-4 text-left flex items-center justify-between gap-3 transition-colors"
        >
          <div className="space-y-0.5">
            <div className="text-sm font-black text-white inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#38bdf8]" /> Daily Puzzle Calendar
            </div>
            <p className="text-[11px] text-[#9eb2bc]">Today is free! Past days unlock with gems.</p>
          </div>
          <span className="px-2 py-1 rounded bg-[#38bdf8]/20 text-[#38bdf8] text-[10px] font-black uppercase">
            Solve
          </span>
        </button>

        {/* Capture Craze Quick-Launch */}
        <button
          type="button"
          onClick={onOpenCaptureCraze}
          className="w-full rounded-[14px] bg-[#1e2528] border border-[#e879b9]/40 hover:border-[#e879b9] p-4 text-left space-y-1 transition-colors"
        >
          <div className="text-xs font-black text-white inline-flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#e879b9]" /> Capture Craze Mini Match
          </div>
          <p className="text-[11px] text-[#9eb2bc]">1:30 Queen &amp; Rook vs spawning Black pieces →</p>
        </button>

        {/* Brilliant & Great Lab Quick-Launch */}
        <button
          type="button"
          onClick={onOpenBrilliantLab}
          className="w-full rounded-[14px] bg-gradient-to-r from-[#1baca6]/20 to-[#5c8bb0]/20 border border-[#1baca6]/50 hover:border-[#1baca6] p-4 text-left space-y-1 transition-colors"
        >
          <div className="flex items-center gap-1.5 text-xs font-black text-white">
            <span className="px-1.5 py-0.5 rounded bg-[#1baca6] text-[10px]">!!</span>
            <span className="px-1.5 py-0.5 rounded bg-[#5c8bb0] text-[10px]">!</span>
            Find More Brilliants &amp; Greats
          </div>
          <p className="text-[11px] text-[#b5c4cc]">24 speed drills &amp; 15-sec radar checklist →</p>
        </button>

        {/* Daily Quests Card */}
        <div className="rounded-[14px] bg-[#1e2528] border border-[#323e44] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white">Daily Quests</h3>
            <span className="text-[10px] font-black text-[#8da2ac] font-mono">
              {progress.completedNodeIds.length}/{totalLessonsCount} Lessons
            </span>
          </div>
          <div className="space-y-3">
            {DAILY_QUESTS.map((q) => {
              const curr =
                q.kind === 'xp'
                  ? progress.todayXp
                  : q.kind === 'highScoreLessons'
                    ? progress.todayHighScoreLessons
                    : q.kind === 'crazeCaptures'
                      ? progress.todayCrazeCaptures
                      : progress.todayMinutes || 0;
              const pct = Math.min(100, Math.round((curr / q.goal) * 100));
              const done = curr >= q.goal;
              return (
                <div key={q.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-white inline-flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5" style={{ color: q.color }} />
                      {q.title}
                    </span>
                    <span className={`font-mono text-[11px] ${done ? 'text-[#58cc02]' : 'text-[#8da2ac]'}`}>
                      {Math.min(curr, q.goal)} / {q.goal}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#2a3439] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: done ? '#58cc02' : q.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ================= SECTIONS 1–7 ELO MAP MODAL ================= */}
      {sectionsOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#131f24] border-2 border-[#2a3940] rounded-[18px] max-w-[540px] w-full max-h-[88vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-white">Chess Course · Sections 1–7</h2>
              <button type="button" onClick={() => setSectionsOpen(false)} className="p-1.5 rounded-full hover:bg-white/10 text-[#8da2ac]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              {CHESS_SECTIONS.map((sec) => {
                const isUnlocked = unlockedSections.includes(sec.id);
                return (
                  <div
                    key={sec.id}
                    className="rounded-[14px] bg-[#1e2c33] border-2 p-4 space-y-2"
                    style={{ borderColor: isUnlocked ? `${sec.accent}88` : '#32434c' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-black uppercase tracking-wider" style={{ color: sec.accent }}>
                          {sec.eloRange}
                        </div>
                        <div className="text-base font-black text-white inline-flex items-center gap-2">
                          {sec.title}
                          {isUnlocked ? (
                            <Check className="w-4 h-4 text-[#58cc02]" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-[#8da2ac]" />
                          )}
                        </div>
                      </div>
                      {!isUnlocked && sec.testOutSteps.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setJumpPromptSection(sec)}
                          className="px-3 py-1.5 rounded-[10px] bg-[#38bdf8] hover:bg-[#0ea5e9] text-[#052333] font-black text-[11px] uppercase"
                        >
                          Jump Here
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-[#b5c4cc]">{sec.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* JUMP HERE? TEST-OUT CONFIRMATION */}
      {jumpPromptSection && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-[#1e2c33] border-2 border-[#38bdf8] rounded-[18px] p-6 max-w-[360px] w-full text-center space-y-4 shadow-2xl">
            <div className="flex justify-center">
              <CoachAvatar mood="excited" accent="#38bdf8" size="lg" />
            </div>
            <h3 className="text-xl font-black text-white">
              Pass this test to jump ahead to {jumpPromptSection.title}!
            </h3>
            <p className="text-xs text-[#b5c4cc]">
              You get 3 orange hearts — make 2 mistakes max to unlock {jumpPromptSection.eloRange}!
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => startTestOut(jumpPromptSection)}
                className="w-full py-3 rounded-[12px] bg-[#38bdf8] text-[#052333] font-black text-sm uppercase shadow-[0_4px_0_#0284c7]"
              >
                Let’s Go
              </button>
              <button
                type="button"
                onClick={() => setJumpPromptSection(null)}
                className="w-full py-2 rounded-[12px] text-[#8da2ac] hover:text-white font-black text-xs uppercase"
              >
                No Thanks
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ABOUT ELO MODAL */}
      {aboutEloOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#131f24] border-2 border-[#2a3940] rounded-[18px] max-w-[400px] w-full p-6 space-y-4 text-center shadow-2xl">
            <div className="flex justify-end -mb-3">
              <button type="button" onClick={() => setAboutEloOpen(false)} className="text-[#8da2ac] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-4xl font-black text-[#58cc02] inline-flex items-center gap-2">
              <Trophy className="w-9 h-9" /> {currentElo}
            </div>
            <div className="flex items-center gap-3 bg-[#1e2c33] rounded-[12px] p-3 text-left">
              <Info className="w-5 h-5 text-[#38bdf8] shrink-0" />
              <div className="text-xs text-[#b5c4cc] leading-relaxed">
                <strong className="text-white">How ELO works:</strong> Your rating rises as you finish lessons, test out of sections, and beat Coach. Dips are normal — the trend over time shows your progress!
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAboutEloOpen(false)}
              className="w-full py-3 rounded-[12px] bg-[#58cc02] text-[#0c2000] font-black text-sm uppercase shadow-[0_4px_0_#3f9600]"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* DAILY PUZZLE CALENDAR MODAL */}
      {dailyModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#131f24] border-2 border-[#2a3940] rounded-[18px] max-w-[540px] w-full max-h-[92vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-white inline-flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#38bdf8]" /> Daily Puzzle Calendar
              </h2>
              <button
                type="button"
                onClick={() => {
                  setDailyModalOpen(false);
                  setActiveDaily(null);
                }}
                className="p-1.5 rounded-full hover:bg-white/10 text-[#8da2ac]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeDaily ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-black">
                  <button
                    type="button"
                    onClick={() => setActiveDaily(null)}
                    className="text-[#38bdf8] hover:underline"
                  >
                    ← Calendar
                  </button>
                  <span className="text-[#38bdf8]">⚡ {activeDaily.puzzle.elo} ELO</span>
                  <div className="flex gap-1">
                    {Array.from({ length: Math.ceil(activeDaily.puzzle.sequenceSan.length / 2) }).map((_, i) => (
                      <span
                        key={i}
                        className={`w-2.5 h-2.5 rounded-full ${
                          dailyDone || i * 2 < dailyMoveIdx ? 'bg-[#58cc02]' : 'bg-[#2a3940]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <CoachAvatar mood={coachMood} accent="#58cc02" />
                  <div className="flex-1 rounded-[12px] bg-[#1e2c33] border-2 border-[#32434c] px-3 py-2 text-xs font-bold text-white">
                    {coachText}
                  </div>
                </div>

                <div className="relative max-w-[440px] mx-auto">
                  {renderChessBoard({
                    boardFen: fen,
                    selSq,
                    targets: legalTargets,
                    onSquareClick: handleDailySquareClick,
                    moveHighlight,
                  })}
                  {pendingPromo && (
                    <div className="absolute inset-0 bg-black/75 flex items-center justify-center rounded-[8px] z-20">
                      <div className="bg-[#1e2c33] border-2 border-[#5c8bb0] rounded-[12px] p-4 grid grid-cols-4 gap-2">
                        {(['q', 'r', 'b', 'n'] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => {
                              const { from, to } = pendingPromo;
                              setPendingPromo(null);
                              attemptDailyMove(from, to, p);
                            }}
                            className="px-3 py-2 rounded bg-[#2a3940] hover:bg-[#1baca6] text-white font-black uppercase text-xs"
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {dailyDone && (
                  <div className="rounded-[12px] bg-[#202f18] border-2 border-[#58cc02] p-4 flex items-center justify-between">
                    <div>
                      <div className="font-black text-[#58cc02] text-sm">
                        {dailyPerfect ? 'Perfectly solved!' : 'Solved!'}
                      </div>
                      <div className="text-xs text-[#cfe8bc]">+{dailyPerfect ? 25 : 15} XP · +15 Gems</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveDaily(null)}
                      className="px-5 py-2 rounded-[10px] bg-[#58cc02] text-[#0c2000] font-black text-xs uppercase"
                    >
                      Done
                    </button>
                  </div>
                )}
              </div>
            ) : (
              (() => {
                const year = dailyCalDate.getFullYear();
                const month = dailyCalDate.getMonth();
                const daysInMonth = new Date(year, month + 1, 0).getDate();
                const today = new Date();
                const monthLabel = dailyCalDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setDailyCalDate(new Date(year, month - 1, 1))}
                        className="p-1.5 rounded hover:bg-white/10 text-white"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-sm font-black uppercase text-white">{monthLabel}</span>
                      <button
                        type="button"
                        onClick={() => setDailyCalDate(new Date(year, month + 1, 1))}
                        className="p-1.5 rounded hover:bg-white/10 text-white"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-7 gap-2">
                      {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((dayNum) => {
                        const dk = dayKey(year, month, dayNum);
                        const isToday =
                          year === today.getFullYear() &&
                          month === today.getMonth() &&
                          dayNum === today.getDate();
                        const isSolved = (progress.solvedDailyDays || []).includes(dk);
                        const isUnlocked = isToday || (progress.unlockedDailyDays || []).includes(dk);
                        return (
                          <button
                            key={dayNum}
                            type="button"
                            onClick={() => openDailyPuzzle(dayNum)}
                            className={`aspect-square rounded-[10px] border-2 font-black text-xs flex items-center justify-center transition-all ${
                              isSolved
                                ? 'bg-[#58cc02] border-[#3f9600] text-[#0c2000]'
                                : isToday
                                  ? 'bg-[#38bdf8]/20 border-[#38bdf8] text-[#38bdf8]'
                                  : isUnlocked
                                    ? 'bg-[#1e2c33] border-[#32434c] text-white'
                                    : 'bg-[#182228] border-[#26333b] text-[#6d828d] hover:border-[#f7c045]'
                            }`}
                          >
                            {isSolved ? <Star className="w-4 h-4 fill-[#0c2000]" /> : dayNum}
                          </button>
                        );
                      })}
                    </div>
                    <div className="text-[11px] text-[#9eb2bc] text-center">
                      Your Gems: <strong className="text-[#38bdf8]">{progress.gems}</strong> · Past days cost 200 gems to unlock!
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* FULL MATCH WITH COACH MODAL + GUIDED REVIEW */}
      {coachMatchOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#131f24] border-2 border-[#2a3940] rounded-[18px] max-w-[540px] w-full max-h-[94vh] overflow-y-auto p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2 text-sm font-black text-white">
                <Castle className="w-4 h-4 text-[#e879b9]" />
                {matchReviewOpen ? 'Review Your Game' : 'Match with Coach'}
              </div>
              <div className="flex items-center gap-2">
                {!matchReviewOpen && (
                  (() => {
                    const diff = computeMaterialDiff(matchFen);
                    return (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-black inline-flex items-center gap-1 ${
                          diff >= 0 ? 'bg-[#202f18] text-[#58cc02]' : 'bg-[#361b1b] text-[#ff4b4b]'
                        }`}
                      >
                        {diff >= 0 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                        {diff} PTS
                      </span>
                    );
                  })()
                )}
                <button
                  type="button"
                  onClick={() => {
                    clearTimer();
                    setCoachMatchOpen(false);
                  }}
                  className="p-1.5 rounded-full hover:bg-white/10 text-[#8da2ac]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {matchReviewOpen ? (
              (() => {
                const item = matchReviewItems[matchReviewIdx];
                return (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <CoachAvatar mood={item?.quality === 'mistake' ? 'oops' : 'happy'} accent="#e879b9" />
                      <div className="flex-1 rounded-[12px] bg-[#1e2c33] border-2 border-[#32434c] px-3 py-2 text-xs font-bold text-white">
                        {item ? `Move ${item.moveNum} (${item.san}): ${item.note}` : 'No moves played.'}
                      </div>
                    </div>
                    {item && (
                      <div className="max-w-[420px] mx-auto">
                        {renderChessBoard({ boardFen: item.fen, onSquareClick: () => {} })}
                      </div>
                    )}
                    <div className="grid grid-cols-3 gap-2 text-center text-xs font-black">
                      <div className="rounded-[10px] bg-[#202f18] border border-[#58cc02] p-2 text-[#58cc02]">
                        Good: {matchReviewItems.filter((r) => r.quality === 'good' || r.quality === 'checkmate').length}
                      </div>
                      <div className="rounded-[10px] bg-[#361b1b] border border-[#ff4b4b] p-2 text-[#ff4b4b]">
                        Mistakes: {matchReviewItems.filter((r) => r.quality === 'mistake').length}
                      </div>
                      <div className="rounded-[10px] bg-[#1e2c33] border border-[#32434c] p-2 text-white">
                        {matchReviewIdx + 1} / {Math.max(1, matchReviewItems.length)}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={matchReviewIdx <= 0}
                        onClick={() => setMatchReviewIdx((i) => Math.max(0, i - 1))}
                        className="flex-1 py-2.5 rounded-[10px] bg-[#1e2c33] border border-[#32434c] text-white font-black text-xs disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={matchReviewIdx >= matchReviewItems.length - 1}
                        onClick={() => setMatchReviewIdx((i) => Math.min(matchReviewItems.length - 1, i + 1))}
                        className="flex-1 py-2.5 rounded-[10px] bg-[#58cc02] text-[#0c2000] font-black text-xs uppercase disabled:opacity-40"
                      >
                        Next Highlight
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <CoachAvatar mood={matchCoachMood} accent="#e879b9" />
                  <div className="flex-1 rounded-[12px] bg-[#1e2c33] border-2 border-[#32434c] px-3 py-2 text-xs font-bold text-white">
                    {matchCoachLine}
                  </div>
                </div>

                <div className="relative max-w-[440px] mx-auto">
                  {renderChessBoard({
                    boardFen: matchFen,
                    selSq: matchSel,
                    targets: matchTargets,
                    onSquareClick: handleMatchSquareClick,
                    moveHighlight: matchHighlight,
                  })}
                  {matchPromo && (
                    <div className="absolute inset-0 bg-black/75 flex items-center justify-center rounded-[8px] z-20">
                      <div className="bg-[#1e2c33] border-2 border-[#5c8bb0] rounded-[12px] p-4 grid grid-cols-4 gap-2">
                        {(['q', 'r', 'b', 'n'] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => {
                              const { from, to } = matchPromo;
                              setMatchPromo(null);
                              executeMatchMove(from, to, p);
                            }}
                            className="px-3 py-2 rounded bg-[#2a3940] hover:bg-[#1baca6] text-white font-black uppercase text-xs"
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {matchResult !== 'none' ? (
                  <div className="rounded-[12px] bg-[#1e2c33] border-2 border-[#58cc02] p-4 text-center space-y-3">
                    <div className="text-xl font-black text-[#f7c045]">
                      {matchResult === 'win' ? 'Victory! Speed demon!' : matchResult === 'draw' ? 'Draw!' : 'Good try!'}
                    </div>
                    <div className="text-xs text-[#b5c4cc]">
                      {matchResult === 'win' ? '+30 XP · +25 Gems · +35 ELO' : 'Review your moves to spot improvements!'}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMatchReviewIdx(0);
                          setMatchReviewOpen(true);
                        }}
                        className="flex-1 py-2.5 rounded-[10px] bg-[#38bdf8] text-[#052333] font-black text-xs uppercase"
                      >
                        Review Game
                      </button>
                      <button
                        type="button"
                        onClick={openCoachMatch}
                        className="flex-1 py-2.5 rounded-[10px] bg-[#58cc02] text-[#0c2000] font-black text-xs uppercase inline-flex items-center justify-center gap-1"
                      >
                        <Play className="w-3.5 h-3.5 fill-[#0c2000]" /> Rematch
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-between items-center text-[11px] text-[#8da2ac]">
                    <span>Moves played: {matchMovesPlayed}</span>
                    <button
                      type="button"
                      onClick={openCoachMatch}
                      className="text-[#38bdf8] hover:underline font-bold"
                    >
                      Restart Match
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
