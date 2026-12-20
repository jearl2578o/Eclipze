import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Move, Square } from 'chess.js';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Compass,
  Cpu,
  Crown,
  Download,
  Edit3,
  Eye,
  Flame,
  Flag,
  Heart,
  HelpCircle,
  History,
  Lightbulb,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  Puzzle,
  RotateCcw,
  RotateCw,
  Search,
  Settings,
  Share2,
  Shield,
  SkipBack,
  SkipForward,
  Sparkles,
  Star,
  Swords,
  Target,
  Trash2,
  Trophy,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  ChessFriendChallenge,
  ChessMatchRecord,
  ChessMoveClassifications,
  FriendSummary,
  UserAccount,
} from '../types/proxy';
import {
  CHESS_PUZZLES,
  LEARN_COURSES,
  LEARN_LESSONS,
  LearnCourseId,
  detectOpeningName,
} from '../data/chessCurriculum';
import { ChessComNeoPiece, ChessPieceStyleId } from './ChessPieceModel';
import { BrilliantGreatTrainer } from './BrilliantGreatTrainer';
import {
  ChessLearningPath,
  PathProgress,
  loadPathProgress,
  savePathProgress,
} from './ChessLearningPath';
import { CaptureCrazeGame } from './CaptureCrazeGame';
import {
  BOT_CATEGORIES,
  BotCategory,
  CHESS_ANIM_SPEEDS,
  CHESS_AWARDS_CATALOG,
  CHESS_BOARD_THEMES,
  CHESS_BOTS_CATALOG,
  CHESS_COACHES,
  CHESS_FLAIRS,
  CHESS_PIECE_STYLES,
  CHESS_RULES_GUIDE,
  CHESS_TERMS_GLOSSARY,
  ChessAnimSpeedId,
  ChessAwardSpec,
  ChessBotProfile,
  DEFAULT_BRILLIANT_MILESTONE_TITLES,
  ENDGAME_DRILLS,
  OPENING_EXPLORER_LINES,
} from '../data/chessBotsAndAwards';
import {
  AnalyzedPly,
  EngineLineCandidate,
  FullGameAnalysisResult,
  MOVE_RANK_META,
  MOVE_RANK_ORDER,
  MoveRank,
  analyzeFullChessGame,
  chooseBotMoveEngine,
  classifySingleMove,
  evaluatePositionCp,
  getTopEngineLines,
} from '../utils/chessAnalysisEngine';

interface ChessGoViewProps {
  user: UserAccount | null;
  token: string | null;
  friends: FriendSummary[];
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onUserUpdate: (user: UserAccount) => void;
  onOpenAuth: () => void;
  onShareReview: (record: ChessMatchRecord) => void;
  onRefreshAccount?: () => void;
}

type NavSection =
  | 'play'
  | 'puzzles'
  | 'learn'
  | 'train'
  | 'watch'
  | 'community'
  | 'other'
  | 'awards';

type PlaySubMode = 'bots' | 'pass' | 'friends';
type PuzzleSubMode = 'rated' | 'custom' | 'rush' | 'battle';
type TrainSubMode = 'explorer' | 'setup' | 'endgames';
type OtherSubMode = 'vision' | 'calculator' | 'rules' | 'glossary';

interface GuestChessState {
  rapidElo: number;
  blitzElo: number;
  bulletElo: number;
  puzzleRating: number;
  startingEloLocked: boolean;
  crowns: Record<string, number>;
  solvedPuzzleIds: string[];
  puzzlesSolved: number;
  lessonsCompleted: string[];
  history: ChessMatchRecord[];
  awards: string[];
  flair: string;
  brilliantTitles: Record<string, string>;
  boardTheme: 'green' | 'brown' | 'blue' | 'purple' | 'glass' | 'walnut';
  pieceStyle: ChessPieceStyleId;
  animSpeed: ChessAnimSpeedId;
  showCoords: 'inside' | 'outside' | 'none';
  confirmMove: boolean;
  brilliantAlert: boolean;
  coachId: string;
  rushBest: number;
  visionBest: number;
}

const GUEST_STORAGE_KEY = 'eclipze_chessgo_guest_v2';

function loadGuestState(): GuestChessState {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY) || localStorage.getItem('eclipse_chess_guest_v1');
    if (raw) {
      const p = JSON.parse(raw);
      return {
        rapidElo: Number(p.rapidElo) || 800,
        blitzElo: Number(p.blitzElo) || 800,
        bulletElo: Number(p.bulletElo) || 800,
        puzzleRating: Number(p.puzzleRating) || 400,
        startingEloLocked: Boolean(p.startingEloLocked) || (Array.isArray(p.history) && p.history.length > 0),
        crowns: p.crowns && typeof p.crowns === 'object' ? p.crowns : {},
        solvedPuzzleIds: Array.isArray(p.solvedPuzzleIds) ? p.solvedPuzzleIds : [],
        puzzlesSolved: Number(p.puzzlesSolved) || 0,
        lessonsCompleted: Array.isArray(p.lessonsCompleted) ? p.lessonsCompleted : [],
        history: Array.isArray(p.history) ? p.history : [],
        awards: Array.isArray(p.awards) ? p.awards : [],
        flair: typeof p.flair === 'string' ? p.flair : 'none',
        brilliantTitles:
          p.brilliantTitles && typeof p.brilliantTitles === 'object'
            ? { ...DEFAULT_BRILLIANT_MILESTONE_TITLES, ...p.brilliantTitles }
            : { ...DEFAULT_BRILLIANT_MILESTONE_TITLES },
        boardTheme: p.boardTheme || 'green',
        pieceStyle: p.pieceStyle || 'neo',
        animSpeed: p.animSpeed || 'natural',
        showCoords: p.showCoords || 'inside',
        confirmMove: Boolean(p.confirmMove),
        brilliantAlert: p.brilliantAlert !== false,
        coachId: p.coachId || 'coach-danny',
        rushBest: Number(p.rushBest) || 0,
        visionBest: Number(p.visionBest) || 0,
      };
    }
  } catch {
    // ignore storage read error
  }
  return {
    rapidElo: 800,
    blitzElo: 800,
    bulletElo: 800,
    puzzleRating: 400,
    startingEloLocked: false,
    crowns: {},
    solvedPuzzleIds: [],
    puzzlesSolved: 0,
    lessonsCompleted: [],
    history: [],
    awards: [],
    flair: 'none',
    brilliantTitles: { ...DEFAULT_BRILLIANT_MILESTONE_TITLES },
    boardTheme: 'green',
    pieceStyle: 'neo',
    animSpeed: 'natural',
    showCoords: 'inside',
    confirmMove: false,
    brilliantAlert: true,
    coachId: 'coach-danny',
    rushBest: 0,
    visionBest: 0,
  };
}

function safeChess(fen?: string): Chess {
  if (!fen) return new Chess();
  try {
    return new Chess(fen);
  } catch {
    return new Chess();
  }
}

const TIME_CONTROLS: Array<{
  label: string;
  category: 'untimed' | 'bullet' | 'blitz' | 'rapid';
  minutes: number;
  incrementSec: number;
}> = [
  { label: 'No Timer', category: 'untimed', minutes: 0, incrementSec: 0 },
  { label: '1 min', category: 'bullet', minutes: 1, incrementSec: 0 },
  { label: '1 + 1', category: 'bullet', minutes: 1, incrementSec: 1 },
  { label: '3 + 2', category: 'blitz', minutes: 3, incrementSec: 2 },
  { label: '5 min', category: 'blitz', minutes: 5, incrementSec: 0 },
  { label: '10 min', category: 'rapid', minutes: 10, incrementSec: 0 },
  { label: '15 + 10', category: 'rapid', minutes: 15, incrementSec: 10 },
  { label: '30 min', category: 'rapid', minutes: 30, incrementSec: 0 },
];

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

function sqCoords(sq: string, flipped: boolean): { col: number; row: number } {
  const f = sq.charCodeAt(0) - 97;
  const r = 8 - Number(sq[1]);
  return flipped ? { col: 7 - f, row: 7 - r } : { col: f, row: r };
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function getMaterialDiff(fen: string): { whiteAdv: number; blackAdv: number; whiteCaps: string[]; blackCaps: string[] } {
  const g = safeChess(fen);
  const start = { w: { p: 8, n: 2, b: 2, r: 2, q: 1 }, b: { p: 8, n: 2, b: 2, r: 2, q: 1 } };
  const cur = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  let wMat = 0;
  let bMat = 0;
  const board = g.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq || sq.type === 'k') continue;
      cur[sq.color][sq.type]++;
      const v = sq.type === 'p' ? 1 : sq.type === 'n' || sq.type === 'b' ? 3 : sq.type === 'r' ? 5 : 9;
      if (sq.color === 'w') wMat += v;
      else bMat += v;
    }
  }
  const whiteCaps: string[] = [];
  const blackCaps: string[] = [];
  (['q', 'r', 'b', 'n', 'p'] as const).forEach((t) => {
    for (let i = 0; i < Math.max(0, start.b[t] - cur.b[t]); i++) whiteCaps.push(`b${t}`);
    for (let i = 0; i < Math.max(0, start.w[t] - cur.w[t]); i++) blackCaps.push(`w${t}`);
  });
  return { whiteAdv: Math.max(0, wMat - bMat), blackAdv: Math.max(0, bMat - wMat), whiteCaps, blackCaps };
}

function playChessTone(kind: 'move' | 'capture' | 'check' | 'castle' | 'brilliant' | 'illegal' | 'gameover', muted: boolean) {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    if (kind === 'move' || kind === 'castle') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kind === 'castle' ? 240 : 190, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (kind === 'capture') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(85, now + 0.11);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (kind === 'check') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.16);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (kind === 'brilliant') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.34);
    } else if (kind === 'illegal') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(105, now + 0.12);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.setValueAtTime(440, now + 0.1);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.35);
    }
  } catch {
    // ignore audio errors
  }
}

const BotPortrait: React.FC<{ bot: ChessBotProfile; size?: number }> = ({ bot, size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" className="rounded-[5px] shrink-0 shadow-sm">
    <rect width="64" height="64" rx="8" fill={bot.avatarBg} />
    {bot.isEngine ? (
      <>
        <rect x="13" y="13" width="38" height="38" rx="7" fill="#27272a" stroke="#a1a1aa" strokeWidth="2.4" />
        <text x="32" y="39" textAnchor="middle" fill="#ffffff" fontSize="15" fontWeight="900" fontFamily="monospace">
          {bot.name.replace('Engine Level ', '')}
        </text>
      </>
    ) : bot.isMittens ? (
      <>
        {/* Cat ears + eerie amber eyes for Mittens */}
        <path d="M16 26 L20 10 L30 20 Z" fill="#111111" stroke="#f59e0b" strokeWidth="1.5" />
        <path d="M48 26 L44 10 L34 20 Z" fill="#111111" stroke="#f59e0b" strokeWidth="1.5" />
        <circle cx="32" cy="34" r="16" fill="#1c1917" stroke="#f59e0b" strokeWidth="1.4" />
        <ellipse cx="26" cy="32" rx="3.2" ry="4" fill="#fbbf24" />
        <ellipse cx="38" cy="32" rx="3.2" ry="4" fill="#fbbf24" />
        <rect x="25.5" y="29" width="1.2" height="6" rx="0.6" fill="#09090b" />
        <rect x="37.5" y="29" width="1.2" height="6" rx="0.6" fill="#09090b" />
        <path d="M29 40 L32 37.5 L35 40" stroke="#fbbf24" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </>
    ) : (
      <>
        <path d="M12 64c2-12 10-18 20-18s18 6 20 18H12z" fill={bot.shirtColor} />
        <circle cx="32" cy="30" r="14" fill={bot.skinColor} />
        <path d="M18 27c0-9 6-15 14-15s14 6 14 15c-2-5-8-7-14-7s-12 2-14 7z" fill={bot.hairColor} />
        <circle cx="27" cy="29" r="1.8" fill="#18181b" />
        <circle cx="37" cy="29" r="1.8" fill="#18181b" />
        <path d="M27 36c3 2.5 7 2.5 10 0" stroke="#18181b" strokeWidth="2" strokeLinecap="round" fill="none" />
      </>
    )}
  </svg>
);

const AwardBadgeSvg: React.FC<{ award: ChessAwardSpec; earned?: boolean; size?: number }> = ({
  award,
  earned = true,
  size = 44,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    className={`shrink-0 ${earned ? '' : 'opacity-30 grayscale'}`}
  >
    <rect x="3" y="3" width="42" height="42" rx="10" fill={award.bg} stroke={award.accent} strokeWidth="2.5" />
    {award.glyph === 'crown' && (
      <path d="M12 31l3-13 9 6 9-6 3 13H12zm2 4h20v3H14v-3z" fill={award.accent} />
    )}
    {award.glyph === 'gem' && (
      <path d="M24 10l12 9-12 19-12-19 12-9zm0 5l-5 5 5 11 5-11-5-5z" fill={award.accent} />
    )}
    {award.glyph === 'bolt' && (
      <path d="M27 9L14 26h9l-2 13 13-17h-9l2-13z" fill={award.accent} />
    )}
    {award.glyph === 'shield' && (
      <path d="M24 9l12 5v9c0 8-5 14-12 17-7-3-12-9-12-17v-9l12-5z" fill={award.accent} />
    )}
    {award.glyph === 'flame' && (
      <path d="M25 9c4 5 9 9 9 16a10 10 0 11-20 0c0-5 3-9 6-12 0 4 2 6 4 6-1-4 0-7 1-10z" fill={award.accent} />
    )}
    {award.glyph === 'cat' && (
      <path d="M13 18l4-7 6 5h2l6-5 4 7c2 2 3 5 3 9 0 6-6 11-14 11s-14-5-14-11c0-4 1-7 3-9z" fill={award.accent} />
    )}
    {award.glyph === 'star' && (
      <path d="M24 9l4.5 9.5 10.5 1.5-7.6 7.4 1.8 10.4L24 33l-9.2 4.8 1.8-10.4L9 20l10.5-1.5L24 9z" fill={award.accent} />
    )}
    {award.glyph === 'book' && (
      <path d="M12 13c4 0 9 1 12 4 3-3 8-4 12-4v20c-4 0-9 1-12 3-3-2-8-3-12-3V13z" fill={award.accent} />
    )}
    {award.glyph === 'sword' && (
      <path d="M33 11l4 4-15 15 3 3-3 3-4-4-5 5-2-2 5-5-4-4 3-3 3 3 15-15z" fill={award.accent} />
    )}
    {award.glyph === 'medal' && (
      <>
        <circle cx="24" cy="27" r="9" fill={award.accent} />
        <path d="M18 10h12l-3 8h-6l-3-8z" fill="#ffffff" opacity="0.8" />
      </>
    )}
  </svg>
);

export const ChessGoView: React.FC<ChessGoViewProps> = ({
  user,
  token,
  friends,
  isFullscreen,
  onToggleFullscreen,
  onUserUpdate,
  onOpenAuth,
  onShareReview,
  onRefreshAccount,
}) => {
  const [guest, setGuest] = useState<GuestChessState>(() => loadGuestState());
  const updateGuest = useCallback((patch: Partial<GuestChessState> | ((prev: GuestChessState) => GuestChessState)) => {
    setGuest((prev) => {
      const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      try {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota error
      }
      return next;
    });
  }, []);

  // Unified persistent profile selectors
  const chessHistory: ChessMatchRecord[] = useMemo(
    () => (user ? user.progress?.chessHistory || [] : guest.history),
    [user, guest.history]
  );
  const rapidElo = user ? user.rapidElo || user.elo || 800 : guest.rapidElo;
  const blitzElo = user ? user.blitzElo || user.elo || 800 : guest.blitzElo;
  const bulletElo = user ? user.bulletElo || user.elo || 800 : guest.bulletElo;
  const puzzleRating = user ? user.puzzleRating || 400 : guest.puzzleRating;
  const solvedPuzzleIds: string[] = useMemo(
    () => (user ? user.progress?.chessSolvedPuzzleIds || [] : guest.solvedPuzzleIds),
    [user, guest.solvedPuzzleIds]
  );
  const lessonsCompleted: string[] = useMemo(
    () => (user ? user.progress?.chessLessonsCompleted || [] : guest.lessonsCompleted),
    [user, guest.lessonsCompleted]
  );
  const botCrownsMap: Record<string, number> = useMemo(
    () => (user ? user.progress?.chessCrowns || {} : guest.crowns),
    [user, guest.crowns]
  );
  const startingEloLocked = Boolean(
    (user ? user.progress?.startingEloLocked : guest.startingEloLocked) || chessHistory.length > 0
  );
  const effectiveCoins = user ? user.coins : 0;

  // Preferences & Awards
  const boardThemeId = (user?.progress?.chessPrefs?.boardTheme || guest.boardTheme) as GuestChessState['boardTheme'];
  const pieceStyleId = (user?.progress?.chessPrefs?.pieceStyle || guest.pieceStyle) as ChessPieceStyleId;
  const animSpeedId = (user?.progress?.chessPrefs?.animSpeed || guest.animSpeed) as ChessAnimSpeedId;
  const showCoords = (user?.progress?.chessPrefs?.showCoords || guest.showCoords) as 'inside' | 'outside' | 'none';
  const confirmMovePref = Boolean(user ? user.progress?.chessPrefs?.confirmMove : guest.confirmMove);
  const brilliantAlertPref = user
    ? user.progress?.chessPrefs?.brilliantAlert !== false
    : guest.brilliantAlert;
  const selectedCoachId = user?.progress?.chessPrefs?.coachId || guest.coachId;
  const selectedCoach = useMemo(
    () => CHESS_COACHES.find((c) => c.id === selectedCoachId) || CHESS_COACHES[0],
    [selectedCoachId]
  );

  const selectedFlairId = user?.progress?.chessFlair || guest.flair || 'none';
  const selectedFlair = useMemo(
    () => CHESS_FLAIRS.find((f) => f.id === selectedFlairId) || CHESS_FLAIRS[0],
    [selectedFlairId]
  );
  const brilliantTitles: Record<string, string> = useMemo(
    () => ({
      ...DEFAULT_BRILLIANT_MILESTONE_TITLES,
      ...(user?.progress?.chessBrilliantTitles || guest.brilliantTitles),
    }),
    [user?.progress?.chessBrilliantTitles, guest.brilliantTitles]
  );

  // Compute all earned awards automatically from real stats!
  const lifetimeBrilliants = useMemo(() => {
    let sum = 0;
    for (const m of chessHistory) {
      sum += Number(m.brilliantsCount || m.classifications?.brilliant || 0);
    }
    return sum;
  }, [chessHistory]);

  const earnedAwardIds = useMemo(() => {
    const ids = new Set<string>(user?.progress?.chessAwards || guest.awards || []);
    const wins = chessHistory.filter((m) => m.result === 'win').length;
    if (wins >= 1) ids.add('first-win');
    if (chessHistory.some((m) => m.crownsEarned === 3)) ids.add('clean-sweep');
    if (chessHistory.some((m) => m.botId === 'martin' && m.result === 'win')) ids.add('martin-slayer');
    if (chessHistory.some((m) => m.botId === 'mittens')) ids.add('mittens-survivor');
    if (lifetimeBrilliants >= 1) ids.add('brilliant-1');
    if (lifetimeBrilliants >= 5) ids.add('brilliant-5');
    if (lifetimeBrilliants >= 10) ids.add('brilliant-10');
    if (lifetimeBrilliants >= 25) ids.add('brilliant-25');
    if (chessHistory.some((m) => m.accuracy >= 90)) ids.add('accuracy-90');
    if (chessHistory.length >= 10) ids.add('games-10');
    if (chessHistory.length >= 50) ids.add('games-50');
    if (solvedPuzzleIds.length >= 10) ids.add('puzzle-10');
    if (solvedPuzzleIds.length >= 50) ids.add('puzzle-50');
    if (guest.rushBest >= 15) ids.add('puzzle-rush-15');
    if (lessonsCompleted.length >= 25) ids.add('lessons-25');
    if (lessonsCompleted.length >= 100) ids.add('lessons-100');
    const totalCrowns = Object.values(botCrownsMap).reduce((s, n) => s + (n || 0), 0);
    if (totalCrowns >= 15) ids.add('bot-crowns-15');
    if (chessHistory.some((m) => m.mode === 'friend')) ids.add('friend-duelist');
    return Array.from(ids);
  }, [chessHistory, lifetimeBrilliants, solvedPuzzleIds.length, guest.rushBest, lessonsCompleted.length, botCrownsMap, user?.progress?.chessAwards, guest.awards]);

  const earnedAwardsList = useMemo(
    () => CHESS_AWARDS_CATALOG.filter((a) => earnedAwardIds.includes(a.id)),
    [earnedAwardIds]
  );

  // Determine highest earned Brilliant Milestone Title
  const activeBrilliantTitle = useMemo(() => {
    const thresholds = [50, 25, 10, 5, 1];
    for (const t of thresholds) {
      if (lifetimeBrilliants >= t) {
        return brilliantTitles[String(t)] || DEFAULT_BRILLIANT_MILESTONE_TITLES[String(t)];
      }
    }
    return null;
  }, [lifetimeBrilliants, brilliantTitles]);

  const activeBoardTheme = useMemo(
    () => CHESS_BOARD_THEMES.find((t) => t.id === boardThemeId) || CHESS_BOARD_THEMES[0],
    [boardThemeId]
  );
  const activeAnimSpec = useMemo(
    () => CHESS_ANIM_SPEEDS.find((a) => a.id === animSpeedId) || CHESS_ANIM_SPEEDS[3],
    [animSpeedId]
  );

  const saveChessPrefs = useCallback(
    async (
      prefsPatch: Partial<GuestChessState>,
      profilePatch?: { chessFlair?: string; chessBrilliantTitles?: Record<string, string> }
    ) => {
      updateGuest((prev) => ({
        ...prev,
        ...prefsPatch,
        flair: profilePatch?.chessFlair ?? prev.flair,
        brilliantTitles: profilePatch?.chessBrilliantTitles ?? prev.brilliantTitles,
      }));
      if (token && user) {
        try {
          const res = await fetch('/api/chess/profile-prefs', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              chessFlair: profilePatch?.chessFlair,
              chessBrilliantTitles: profilePatch?.chessBrilliantTitles,
              chessPrefs: {
                boardTheme: prefsPatch.boardTheme,
                pieceStyle: prefsPatch.pieceStyle,
                animSpeed: prefsPatch.animSpeed,
                showCoords: prefsPatch.showCoords,
                confirmMove: prefsPatch.confirmMove,
                brilliantAlert: prefsPatch.brilliantAlert,
                coachId: prefsPatch.coachId,
              },
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.user) onUserUpdate(data.user);
          }
        } catch {
          // ignore offline error
        }
      }
    },
    [token, user, updateGuest, onUserUpdate]
  );

  // Primary navigation & modal state
  const [navSection, setNavSection] = useState<NavSection>('play');
  const [playSubMode, setPlaySubMode] = useState<PlaySubMode>('bots');
  const [puzzleSubMode, setPuzzleSubMode] = useState<PuzzleSubMode>('rated');
  const [trainSubMode, setTrainSubMode] = useState<TrainSubMode>('explorer');
  const [otherSubMode, setOtherSubMode] = useState<OtherSubMode>('vision');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [eloModalOpen, setEloModalOpen] = useState(false);
  const [eloMsg, setEloMsg] = useState('');
  const [muted, setMuted] = useState(false);
  const [showLegalDots, setShowLegalDots] = useState(true);

  // Board FX state (shared across play modes)
  const [illegalFlashSq, setIllegalFlashSq] = useState<Square | null>(null);
  const [liveBadgeOnSq, setLiveBadgeOnSq] = useState<{ sq: Square; rank: MoveRank } | null>(null);
  const [floatingEmoji, setFloatingEmoji] = useState<string | null>(null);

  const triggerIllegalX = useCallback(
    (sq: Square) => {
      setIllegalFlashSq(sq);
      playChessTone('illegal', muted);
      setTimeout(() => {
        setIllegalFlashSq((cur) => (cur === sq ? null : cur));
      }, 540);
    },
    [muted]
  );

  // ================= 1. PLAY MODE (BOTS & PASS-AND-PLAY) =================
  const [selectedBotCategory, setSelectedBotCategory] = useState<BotCategory>('New to Chess');
  const [botSearchQuery, setBotSearchQuery] = useState('');
  const [selectedBot, setSelectedBot] = useState<ChessBotProfile>(CHESS_BOTS_CATALOG[0]);
  const [playerSide, setPlayerSide] = useState<'w' | 'b'>('w');
  const [selectedTimeControl, setSelectedTimeControl] = useState(TIME_CONTROLS[5]); // 10 min
  const [botWager, setBotWager] = useState(0);
  const [matchActive, setMatchActive] = useState(false);
  const [fen, setFen] = useState(() => new Chess().fen());
  const [moveSans, setMoveSans] = useState<string[]>([]);
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<Square[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square; captured?: boolean; promo?: boolean } | null>(null);
  const [premove, setPremove] = useState<{ from: Square; to: Square } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{ from: Square; to: Square } | null>(null);
  const [boardFlipped, setBoardFlipped] = useState(false);
  const [hintArrow, setHintArrow] = useState<{ from: Square; to: Square; san: string } | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [undosUsed, setUndosUsed] = useState(0);
  const [botChat, setBotChat] = useState<string>(CHESS_BOTS_CATALOG[0].quote);
  const [botThinking, setBotThinking] = useState(false);
  const [whiteClockSec, setWhiteClockSec] = useState(600);
  const [blackClockSec, setBlackClockSec] = useState(600);
  const [matchFinished, setMatchFinished] = useState<{
    result: 'win' | 'loss' | 'draw';
    reason: string;
    eloBefore: number;
    eloAfter: number;
    eloDelta: number;
    analysis: FullGameAnalysisResult;
    matchRecord?: ChessMatchRecord;
  } | null>(null);
  const [postGameModalOpen, setPostGameModalOpen] = useState(false);

  const gameRef = useRef<Chess>(new Chess());
  const moveSansRef = useRef<string[]>([]);

  // Filtered bots list
  const filteredBots = useMemo(() => {
    const q = botSearchQuery.trim().toLowerCase();
    if (q) {
      return CHESS_BOTS_CATALOG.filter(
        (b) => b.name.toLowerCase().includes(q) || String(b.elo).includes(q) || b.category.toLowerCase().includes(q)
      );
    }
    return CHESS_BOTS_CATALOG.filter((b) => b.category === selectedBotCategory);
  }, [botSearchQuery, selectedBotCategory]);

  // Keep botWager strictly <= effectiveCoins & <= 500
  useEffect(() => {
    const maxBotWager = Math.min(500, effectiveCoins);
    if (botWager > maxBotWager) {
      setBotWager(0);
    }
  }, [effectiveCoins, botWager]);

  // Reset Board & Start New Bot / Pass-and-Play Match
  const startNewPlayMatch = useCallback(
    (botOverride?: ChessBotProfile, sideOverride?: 'w' | 'b') => {
      const botToUse = botOverride || selectedBot;
      const sideToUse = sideOverride || playerSide;
      const safeWager = playSubMode === 'bots' && user ? Math.min(botWager, 500, Math.max(0, effectiveCoins)) : 0;
      if (botWager > 0 && playSubMode === 'bots' && safeWager < botWager) {
        setBotWager(0);
      }

      const fresh = new Chess();
      gameRef.current = fresh;
      moveSansRef.current = [];
      setFen(fresh.fen());
      setMoveSans([]);
      setSelectedSq(null);
      setLegalTargets([]);
      setLastMove(null);
      setPremove(null);
      setPendingConfirm(null);
      setHintArrow(null);
      setLiveBadgeOnSq(null);
      setHintsUsed(0);
      setUndosUsed(0);
      setMatchFinished(null);
      setPostGameModalOpen(false);
      setBoardFlipped(playSubMode === 'bots' && sideToUse === 'b');
      setBotChat(botToUse.quote);
      const initSec = selectedTimeControl.minutes > 0 ? selectedTimeControl.minutes * 60 : 600;
      setWhiteClockSec(initSec);
      setBlackClockSec(initSec);
      setMatchActive(true);
    },
    [selectedBot, playerSide, playSubMode, user, botWager, effectiveCoins, selectedTimeControl]
  );

  // Settle finished bot or local game
  const finishCurrentGame = useCallback(
    async (result: 'win' | 'loss' | 'draw', reason: string) => {
      setMatchActive(false);
      setBotThinking(false);
      setPremove(null);
      setPendingConfirm(null);
      playChessTone('gameover', muted);

      const finalSans = [...moveSansRef.current];
      const pgnStr = gameRef.current.pgn() || finalSans.join(' ');
      const oppElo = playSubMode === 'bots' ? selectedBot.elo : rapidElo;
      const pSide = playSubMode === 'pass' ? 'w' : playerSide;

      const analysis = analyzeFullChessGame(
        finalSans,
        pSide,
        oppElo,
        selectedCoach
      );

      const playerCounts = pSide === 'w' ? analysis.countsWhite : analysis.countsBlack;
      const brilliantsCount = playerCounts.brilliant;
      const helpUsed = hintsUsed + undosUsed;
      const crownsEarned = result === 'win' && playSubMode === 'bots' ? (helpUsed === 0 ? 3 : helpUsed <= 3 ? 2 : 1) : 0;
      const opening = detectOpeningName(finalSans);
      const actualWager = playSubMode === 'bots' && user ? Math.min(botWager, 500, effectiveCoins) : 0;
      const prevRating =
        selectedTimeControl.category === 'blitz'
          ? blitzElo
          : selectedTimeControl.category === 'bullet'
          ? bulletElo
          : rapidElo;

      if (playSubMode === 'bots') {
        setBotChat(result === 'win' ? selectedBot.loseLine : result === 'loss' ? selectedBot.winLine : 'A balanced battle — draw!');
      }

      if (token && user && playSubMode === 'bots') {
        try {
          const res = await fetch('/api/chess/finish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              result,
              mode: 'bot',
              timeCategory: selectedTimeControl.category,
              opponent: selectedBot.name,
              botId: selectedBot.id,
              opponentElo: selectedBot.elo,
              crownsEarned,
              wager: actualWager,
              pgn: pgnStr,
              movesCount: Math.max(1, finalSans.length),
              accuracy: analysis.playerAccuracy,
              brilliantsCount,
              classifications: playerCounts,
              playerSide: pSide,
              opening,
              reason,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.user) onUserUpdate(data.user);
            const after = data.matchEntry?.eloAfter || prevRating + (data.eloDelta || 0);
            setMatchFinished({
              result,
              reason,
              eloBefore: prevRating,
              eloAfter: after,
              eloDelta: after - prevRating,
              analysis,
              matchRecord: data.matchEntry,
            });
            setPostGameModalOpen(true);
            return;
          }
        } catch {
          // fallback to local calculation below if request fails
        }
      }

      // Guest or Pass-and-Play performance-calibrated ELO calculation
      let eloDelta = 0;
      if (playSubMode === 'bots') {
        const expected = 1 / (1 + Math.pow(10, (selectedBot.elo - prevRating) / 400));
        const actual = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
        const k = chessHistory.length < 15 ? 40 : 32;
        const expectedAcc = Math.max(48, Math.min(92, 52 + (selectedBot.elo - 400) * 0.016));
        const perfAdj = Math.max(
          -10,
          Math.min(
            12,
            Math.round((analysis.playerAccuracy - expectedAcc) / 6 + brilliantsCount * 2 - playerCounts.blunder * 2)
          )
        );
        eloDelta = Math.round(k * (actual - expected) + perfAdj * 0.55);
        if (result === 'win' && eloDelta < 2) eloDelta = 2;
      }
      const nextElo = Math.max(100, prevRating + eloDelta);
      const localRecord: ChessMatchRecord = {
        id: `ch-local-${Date.now()}`,
        opponent: playSubMode === 'bots' ? selectedBot.name : 'Pass & Play',
        botId: playSubMode === 'bots' ? selectedBot.id : undefined,
        botElo: playSubMode === 'bots' ? selectedBot.elo : undefined,
        mode: playSubMode === 'bots' ? 'bot' : 'local',
        timeCategory: selectedTimeControl.category,
        result,
        wager: 0,
        eloBefore: prevRating,
        eloAfter: nextElo,
        pgn: pgnStr,
        movesCount: Math.max(1, finalSans.length),
        accuracy: analysis.playerAccuracy,
        crownsEarned,
        favorite: false,
        brilliantsCount,
        classifications: playerCounts,
        playerSide: pSide,
        opening,
        reason,
        at: Date.now(),
      };

      updateGuest((prev) => {
        const nextCrowns = { ...prev.crowns };
        if (playSubMode === 'bots' && result === 'win' && crownsEarned > 0) {
          nextCrowns[selectedBot.id] = Math.max(nextCrowns[selectedBot.id] || 0, crownsEarned);
        }
        return {
          ...prev,
          rapidElo: selectedTimeControl.category === 'rapid' || selectedTimeControl.category === 'untimed' ? nextElo : prev.rapidElo,
          blitzElo: selectedTimeControl.category === 'blitz' ? nextElo : prev.blitzElo,
          bulletElo: selectedTimeControl.category === 'bullet' ? nextElo : prev.bulletElo,
          startingEloLocked: prev.startingEloLocked || playSubMode === 'bots',
          crowns: nextCrowns,
          history: [localRecord, ...prev.history].slice(0, 60),
        };
      });

      setMatchFinished({
        result,
        reason,
        eloBefore: prevRating,
        eloAfter: nextElo,
        eloDelta: nextElo - prevRating,
        analysis,
        matchRecord: localRecord,
      });
      setPostGameModalOpen(true);
    },
    [
      muted,
      playSubMode,
      selectedBot,
      rapidElo,
      blitzElo,
      bulletElo,
      playerSide,
      selectedCoach,
      hintsUsed,
      undosUsed,
      user,
      botWager,
      effectiveCoins,
      selectedTimeControl,
      token,
      onUserUpdate,
      chessHistory.length,
      updateGuest,
    ]
  );

  // Execute move cleanly on play board
  const executePlayMove = useCallback(
    (from: Square, to: Square): boolean => {
      const g = gameRef.current;
      const before = new Chess(g.fen());
      let mv: Move | null = null;
      try {
        mv = g.move({ from, to, promotion: 'q' });
      } catch {
        mv = null;
      }
      if (!mv) return false;

      const nextSans = [...moveSansRef.current, mv.san];
      moveSansRef.current = nextSans;
      setMoveSans(nextSans);
      setFen(g.fen());
      setLastMove({ from: mv.from, to: mv.to, captured: Boolean(mv.captured), promo: Boolean(mv.promotion) });
      setSelectedSq(null);
      setLegalTargets([]);
      setHintArrow(null);
      setPendingConfirm(null);

      // Clock increment
      if (selectedTimeControl.minutes > 0 && selectedTimeControl.incrementSec > 0) {
        if (mv.color === 'w') setWhiteClockSec((s) => s + selectedTimeControl.incrementSec);
        else setBlackClockSec((s) => s + selectedTimeControl.incrementSec);
      }

      // Live classification badge & brilliant alert!
      const plyIdx = nextSans.length;
      const analyzed = classifySingleMove(before, mv, plyIdx, selectedCoach);

      if (analyzed.rank === 'brilliant' && mv.color === playerSide && brilliantAlertPref) {
        setLiveBadgeOnSq({ sq: mv.to, rank: 'brilliant' });
        playChessTone('brilliant', muted);
        if (playSubMode === 'bots' && selectedBot.brilliantLine) {
          setBotChat(selectedBot.brilliantLine);
        }
      } else {
        setLiveBadgeOnSq(mv.color === playerSide && brilliantAlertPref ? { sq: mv.to, rank: analyzed.rank } : null);
        if (g.isCheck()) {
          playChessTone('check', muted);
        } else if (mv.captured) {
          playChessTone('capture', muted);
          if (playSubMode === 'bots' && mv.color === playerSide && selectedBot.captureLine && Math.random() < 0.5) {
            setBotChat(selectedBot.captureLine);
          }
        } else if (mv.flags.includes('k') || mv.flags.includes('q')) {
          playChessTone('castle', muted);
        } else {
          playChessTone('move', muted);
          if (playSubMode === 'bots' && analyzed.rank === 'blunder' && mv.color === playerSide && selectedBot.blunderLine) {
            setBotChat(selectedBot.blunderLine);
          }
        }
      }

      // Check game over
      if (g.isGameOver()) {
        let res: 'win' | 'loss' | 'draw' = 'draw';
        let reason = 'Draw';
        if (g.isCheckmate()) {
          const winnerColor = g.turn() === 'w' ? 'b' : 'w';
          res = playSubMode === 'pass' ? (winnerColor === 'w' ? 'win' : 'loss') : winnerColor === playerSide ? 'win' : 'loss';
          reason = 'Checkmate';
        } else if (g.isStalemate()) {
          reason = 'Stalemate';
        } else if (g.isThreefoldRepetition()) {
          reason = 'Threefold Repetition';
        } else if (g.isInsufficientMaterial()) {
          reason = 'Insufficient Material';
        } else {
          reason = '50-Move Draw';
        }
        finishCurrentGame(res, reason);
        return true;
      }

      return true;
    },
    [
      selectedTimeControl,
      selectedCoach,
      playerSide,
      brilliantAlertPref,
      muted,
      playSubMode,
      selectedBot,
      finishCurrentGame,
    ]
  );

  // Bot turn scheduler + premove trigger
  useEffect(() => {
    if (!matchActive || playSubMode !== 'bots' || matchFinished) return;
    const g = gameRef.current;
    if (g.turn() === playerSide || g.isGameOver()) return;

    setBotThinking(true);
    const delayMs = Math.max(280, Math.min(900, activeAnimSpec.ms * 2 + 240));
    const timer = setTimeout(() => {
      const botMv = chooseBotMoveEngine(g, selectedBot, 72);
      setBotThinking(false);
      if (botMv) {
        executePlayMove(botMv.from, botMv.to);
        // Execute queued premove immediately if still legal
        setTimeout(() => {
          setPremove((queued) => {
            if (queued && !gameRef.current.isGameOver() && gameRef.current.turn() === playerSide) {
              executePlayMove(queued.from, queued.to);
            }
            return null;
          });
        }, Math.max(80, activeAnimSpec.ms));
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [matchActive, playSubMode, matchFinished, fen, playerSide, selectedBot, activeAnimSpec.ms, executePlayMove]);

  // Live countdown clocks when timer active
  useEffect(() => {
    if (!matchActive || matchFinished || selectedTimeControl.minutes === 0) return;
    const timer = setInterval(() => {
      const turn = gameRef.current.turn();
      if (turn === 'w') {
        setWhiteClockSec((prev) => {
          if (prev <= 1) {
            finishCurrentGame(playerSide === 'w' ? 'loss' : 'win', 'White flagged on time');
            return 0;
          }
          return prev - 1;
        });
      } else {
        setBlackClockSec((prev) => {
          if (prev <= 1) {
            finishCurrentGame(playerSide === 'b' ? 'loss' : 'win', 'Black flagged on time');
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [matchActive, matchFinished, selectedTimeControl.minutes, playerSide, finishCurrentGame]);

  const handlePlayBoardClick = useCallback(
    (sq: Square) => {
      if (!matchActive || matchFinished) return;
      const g = gameRef.current;

      // Queue premove if clicking during bot turn
      if (playSubMode === 'bots' && g.turn() !== playerSide) {
        const piece = g.get(sq);
        if (!selectedSq) {
          if (piece && piece.color === playerSide) {
            setSelectedSq(sq);
            setLegalTargets([]);
          }
          return;
        }
        if (sq === selectedSq) {
          setSelectedSq(null);
          setPremove(null);
          return;
        }
        setPremove({ from: selectedSq, to: sq });
        setSelectedSq(null);
        return;
      }

      if (pendingConfirm) {
        setPendingConfirm(null);
      }

      const piece = g.get(sq);
      if (selectedSq) {
        if (sq === selectedSq) {
          setSelectedSq(null);
          setLegalTargets([]);
          return;
        }
        if (legalTargets.includes(sq)) {
          if (confirmMovePref) {
            setPendingConfirm({ from: selectedSq, to: sq });
            setSelectedSq(null);
            setLegalTargets([]);
          } else {
            executePlayMove(selectedSq, sq);
          }
          return;
        }
        if (piece && piece.color === g.turn()) {
          setSelectedSq(sq);
          const mvs = g.moves({ square: sq, verbose: true });
          setLegalTargets(mvs.map((m) => m.to));
          return;
        }
        // Clicked an invalid target square -> flash red X on that square!
        triggerIllegalX(sq);
        setSelectedSq(null);
        setLegalTargets([]);
        return;
      }

      if (piece && piece.color === g.turn()) {
        setSelectedSq(sq);
        const mvs = g.moves({ square: sq, verbose: true });
        setLegalTargets(mvs.map((m) => m.to));
      } else if (piece) {
        triggerIllegalX(sq);
      }
    },
    [
      matchActive,
      matchFinished,
      playSubMode,
      playerSide,
      selectedSq,
      legalTargets,
      pendingConfirm,
      confirmMovePref,
      executePlayMove,
      triggerIllegalX,
    ]
  );

  const handlePlayHint = () => {
    if (!matchActive || matchFinished) return;
    const lines = getTopEngineLines(gameRef.current, 1, 1);
    if (lines[0]) {
      setHintArrow({ from: lines[0].from, to: lines[0].to, san: lines[0].san });
      setHintsUsed((h) => h + 1);
    }
  };

  const handlePlayUndo = () => {
    if (!matchActive || matchFinished || botThinking || moveSansRef.current.length === 0) return;
    const steps = playSubMode === 'bots' ? Math.min(2, moveSansRef.current.length) : 1;
    for (let i = 0; i < steps; i++) {
      gameRef.current.undo();
    }
    const nextSans = moveSansRef.current.slice(0, moveSansRef.current.length - steps);
    moveSansRef.current = nextSans;
    setMoveSans(nextSans);
    setFen(gameRef.current.fen());
    setLastMove(null);
    setSelectedSq(null);
    setLegalTargets([]);
    setHintArrow(null);
    setLiveBadgeOnSq(null);
    setUndosUsed((u) => u + 1);
  };

  // ================= 2. HISTORY, REPLAY & COACH GAME REVIEW =================
  const [historyFilter, setHistoryFilter] = useState<'all' | 'favorites'>('all');
  const [reviewRecord, setReviewRecord] = useState<ChessMatchRecord | null>(null);
  const [reviewMode, setReviewMode] = useState<'replay' | 'coach'>('replay');
  const [reviewAnalysis, setReviewAnalysis] = useState<FullGameAnalysisResult | null>(null);
  const [reviewIdx, setReviewIdx] = useState(-1); // -1 = starting board
  const [autoPlayReview, setAutoPlayReview] = useState(false);
  const [retryState, setRetryState] = useState<{
    active: boolean;
    plyIdx: number;
    selSq: Square | null;
    legal: Square[];
    feedback: string;
  } | null>(null);

  const openMatchFromHistory = useCallback(
    (rec: ChessMatchRecord, mode: 'replay' | 'coach', jumpRank?: MoveRank) => {
      const oppElo = rec.botElo || rec.eloBefore || 900;
      const side = rec.playerSide || 'w';
      const analyzed = analyzeFullChessGame(rec.pgn || '', side, oppElo, selectedCoach);
      setReviewRecord(rec);
      setReviewAnalysis(analyzed);
      setReviewMode(mode);
      setAutoPlayReview(false);
      setRetryState(null);
      setPostGameModalOpen(false);
      setNavSection('watch');

      if (jumpRank && analyzed.plies.length > 0) {
        const firstIdx = analyzed.plies.findIndex((p) => p.rank === jumpRank && p.turn === side);
        const fallbackIdx = analyzed.plies.findIndex((p) => p.rank === jumpRank);
        const target = firstIdx >= 0 ? firstIdx : fallbackIdx >= 0 ? fallbackIdx : analyzed.plies.length - 1;
        setReviewIdx(target);
      } else {
        setReviewIdx(mode === 'coach' && analyzed.plies.length > 0 ? 0 : Math.max(-1, analyzed.plies.length - 1));
      }
    },
    [selectedCoach]
  );

  // Also load latest live finished match directly if clicking a post-game rank box!
  const openPostGameRankInReview = useCallback(
    (rank: MoveRank) => {
      if (!matchFinished) return;
      const rec =
        matchFinished.matchRecord ||
        chessHistory[0] || {
          id: `ch-tmp-${Date.now()}`,
          opponent: selectedBot.name,
          botId: selectedBot.id,
          botElo: selectedBot.elo,
          result: matchFinished.result,
          wager: 0,
          eloBefore: matchFinished.eloBefore,
          eloAfter: matchFinished.eloAfter,
          pgn: moveSans.join(' '),
          movesCount: moveSans.length,
          accuracy: matchFinished.analysis.playerAccuracy,
          playerSide,
          at: Date.now(),
        };
      const side = rec.playerSide || playerSide;
      setReviewRecord(rec);
      setReviewAnalysis(matchFinished.analysis);
      setReviewMode('coach');
      setAutoPlayReview(false);
      setRetryState(null);
      setPostGameModalOpen(false);
      setNavSection('watch');

      const firstPlayerIdx = matchFinished.analysis.plies.findIndex((p) => p.rank === rank && p.turn === side);
      const anyIdx = matchFinished.analysis.plies.findIndex((p) => p.rank === rank);
      setReviewIdx(firstPlayerIdx >= 0 ? firstPlayerIdx : anyIdx >= 0 ? anyIdx : 0);
    },
    [matchFinished, chessHistory, selectedBot, moveSans, playerSide]
  );

  const toggleMatchFavorite = async (matchId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    updateGuest((prev) => ({
      ...prev,
      history: prev.history.map((m) => (m.id === matchId ? { ...m, favorite: !m.favorite } : m)),
    }));
    if (token && user) {
      try {
        const res = await fetch('/api/chess/toggle-favorite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ matchId }),
        });
        if (res.ok) {
          const d = await res.json();
          if (d.user) onUserUpdate(d.user);
        }
      } catch {
        // ignore offline
      }
    }
  };

  // Auto-play timer for Replay / Review
  useEffect(() => {
    if (!autoPlayReview || !reviewAnalysis) return;
    if (reviewIdx >= reviewAnalysis.plies.length - 1) {
      setAutoPlayReview(false);
      return;
    }
    const timer = setTimeout(() => {
      setReviewIdx((i) => Math.min(reviewAnalysis.plies.length - 1, i + 1));
    }, 950);
    return () => clearTimeout(timer);
  }, [autoPlayReview, reviewIdx, reviewAnalysis]);

  // Standalone Analysis Board (Multi-PV + PGN/FEN import)
  const [analysisGameFen, setAnalysisGameFen] = useState(() => new Chess().fen());
  const [analysisSans, setAnalysisSans] = useState<string[]>([]);
  const [analysisSelSq, setAnalysisSelSq] = useState<Square | null>(null);
  const [analysisLegal, setAnalysisLegal] = useState<Square[]>([]);
  const [pgnImportText, setPgnImportText] = useState('');
  const [analysisImportError, setAnalysisImportError] = useState('');
  const analysisTopLines: EngineLineCandidate[] = useMemo(
    () => getTopEngineLines(safeChess(analysisGameFen), 1, 3),
    [analysisGameFen]
  );

  // ================= 3. PUZZLES (RATED, CUSTOM, RUSH, BATTLE) =================
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const [puzzleThemeFilter, setPuzzleThemeFilter] = useState('All Themes');
  const [puzzleIncludeFilter, setPuzzleIncludeFilter] = useState<'all' | 'unsolved' | 'solved'>('all');
  const [puzzleMinRating, setPuzzleMinRating] = useState(400);
  const [puzzleMaxRating, setPuzzleMaxRating] = useState(2200);
  const [puzzleStreak, setPuzzleStreak] = useState(0);
  const [puzzleHearts, setPuzzleHearts] = useState(5);
  const [rushRunning, setRushRunning] = useState(false);
  const [rushSecondsLeft, setRushSecondsLeft] = useState(180);
  const [rushScore, setRushScore] = useState(0);
  const [rushStrikes, setRushStrikes] = useState(0);
  const [battleRivalScore, setBattleRivalScore] = useState(0);

  const filteredPuzzles = useMemo(() => {
    return CHESS_PUZZLES.filter((p) => {
      if (puzzleThemeFilter !== 'All Themes' && !p.theme.toLowerCase().includes(puzzleThemeFilter.toLowerCase())) {
        return false;
      }
      if (puzzleIncludeFilter === 'solved' && !solvedPuzzleIds.includes(p.id)) return false;
      if (puzzleIncludeFilter === 'unsolved' && solvedPuzzleIds.includes(p.id)) return false;
      if (p.rating < puzzleMinRating || p.rating > puzzleMaxRating) return false;
      return true;
    });
  }, [puzzleThemeFilter, puzzleIncludeFilter, solvedPuzzleIds, puzzleMinRating, puzzleMaxRating]);

  const activePuzzle = filteredPuzzles[puzzleIdx % Math.max(1, filteredPuzzles.length)] || CHESS_PUZZLES[0];
  const [puzzleFen, setPuzzleFen] = useState(activePuzzle.fen);
  const [puzzleStep, setPuzzleStep] = useState(0);
  const [puzzleSelSq, setPuzzleSelSq] = useState<Square | null>(null);
  const [puzzleLegal, setPuzzleLegal] = useState<Square[]>([]);
  const [puzzleStatus, setPuzzleStatus] = useState<'idle' | 'solved' | 'wrong'>('idle');
  const [puzzleHintSq, setPuzzleHintSq] = useState<{ from: Square; to: Square } | null>(null);

  useEffect(() => {
    setPuzzleFen(activePuzzle.fen);
    setPuzzleStep(0);
    setPuzzleSelSq(null);
    setPuzzleLegal([]);
    setPuzzleStatus('idle');
    setPuzzleHintSq(null);
  }, [activePuzzle]);

  // Puzzle Rush / Battle countdown timer
  useEffect(() => {
    if (!rushRunning || (puzzleSubMode !== 'rush' && puzzleSubMode !== 'battle')) return;
    const t = setInterval(() => {
      setRushSecondsLeft((s) => {
        if (s <= 1) {
          setRushRunning(false);
          return 0;
        }
        return s - 1;
      });
      if (puzzleSubMode === 'battle' && Math.random() < 0.14) {
        setBattleRivalScore((sc) => sc + 1);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [rushRunning, puzzleSubMode]);

  const handlePuzzleSquareClick = async (sq: Square) => {
    if (puzzleStatus === 'solved') return;
    if ((puzzleSubMode === 'rush' || puzzleSubMode === 'battle') && !rushRunning) return;
    const g = safeChess(puzzleFen);
    const piece = g.get(sq);

    if (puzzleSelSq) {
      if (sq === puzzleSelSq) {
        setPuzzleSelSq(null);
        setPuzzleLegal([]);
        return;
      }
      if (puzzleLegal.includes(sq)) {
        let mv: Move | null = null;
        try {
          mv = g.move({ from: puzzleSelSq, to: sq, promotion: 'q' });
        } catch {
          mv = null;
        }
        if (!mv) return;

        const expectedSan = activePuzzle.solutionSan[puzzleStep] || activePuzzle.solutionSan[0];
        const normPlayed = mv.san.replace(/[+#]/g, '');
        const normExp = expectedSan.replace(/[+#]/g, '');

        if (mv.san === expectedSan || normPlayed === normExp || g.isCheckmate()) {
          setPuzzleFen(g.fen());
          setPuzzleSelSq(null);
          setPuzzleLegal([]);
          setPuzzleHintSq(null);
          const nextStep = puzzleStep + 1;
          if (nextStep >= activePuzzle.solutionSan.length || g.isCheckmate()) {
            setPuzzleStatus('solved');
            setPuzzleStreak((st) => st + 1);
            playChessTone('brilliant', muted);
            if (puzzleSubMode === 'rush' || puzzleSubMode === 'battle') {
              const nextR = rushScore + 1;
              setRushScore(nextR);
              if (nextR > guest.rushBest) updateGuest({ rushBest: nextR });
              setTimeout(() => setPuzzleIdx((i) => i + 1), 360);
            } else {
              updateGuest((prev) => ({
                ...prev,
                puzzleRating: prev.puzzleRating + activePuzzle.eloGain,
                puzzlesSolved: prev.solvedPuzzleIds.includes(activePuzzle.id)
                  ? prev.puzzlesSolved
                  : prev.puzzlesSolved + 1,
                solvedPuzzleIds: prev.solvedPuzzleIds.includes(activePuzzle.id)
                  ? prev.solvedPuzzleIds
                  : [...prev.solvedPuzzleIds, activePuzzle.id],
              }));
              if (token && user) {
                fetch('/api/chess/puzzle-solved', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                  body: JSON.stringify({
                    solved: true,
                    puzzleId: activePuzzle.id,
                    crowns: puzzleHintSq ? 2 : 3,
                    eloGain: activePuzzle.eloGain,
                  }),
                })
                  .then((r) => (r.ok ? r.json() : null))
                  .then((d) => d?.user && onUserUpdate(d.user))
                  .catch(() => {});
              }
            }
          } else {
            // Opponent forced reply in multi-move puzzle
            setPuzzleStep(nextStep + 1);
            setTimeout(() => {
              const replySan = activePuzzle.solutionSan[nextStep];
              if (replySan) {
                try {
                  g.move(replySan);
                  setPuzzleFen(g.fen());
                } catch {
                  // ignore
                }
              }
            }, 260);
          }
        } else {
          triggerIllegalX(sq);
          setPuzzleStatus('wrong');
          setPuzzleStreak(0);
          setPuzzleSelSq(null);
          setPuzzleLegal([]);
          if (puzzleSubMode === 'rush' || puzzleSubMode === 'battle') {
            const strikes = rushStrikes + 1;
            setRushStrikes(strikes);
            if (strikes >= 3) {
              setRushRunning(false);
            }
          } else {
            setPuzzleHearts((h) => Math.max(0, h - 1));
          }
        }
        return;
      }
      if (piece && piece.color === g.turn()) {
        setPuzzleSelSq(sq);
        setPuzzleLegal(g.moves({ square: sq, verbose: true }).map((m) => m.to));
        return;
      }
      triggerIllegalX(sq);
      setPuzzleSelSq(null);
      setPuzzleLegal([]);
      return;
    }

    if (piece && piece.color === g.turn()) {
      setPuzzleSelSq(sq);
      setPuzzleLegal(g.moves({ square: sq, verbose: true }).map((m) => m.to));
    }
  };

  // ================= 4. LEARN (PATH + CAPTURE CRAZE + !! LAB + 300 LESSONS) =================
  const [learnMode, setLearnMode] = useState<'path' | 'craze' | 'brilliant_great' | 'courses'>('path');
  const [pathProgress, setPathProgress] = useState<PathProgress>(() => loadPathProgress());
  const updatePathProgress = useCallback((updater: (prev: PathProgress) => PathProgress) => {
    setPathProgress((prev) => {
      const next = updater(prev);
      savePathProgress(next);
      return next;
    });
  }, []);
  const [selectedCourse, setSelectedCourse] = useState<LearnCourseId>('basics');
  const courseLessons = useMemo(
    () => LEARN_LESSONS.filter((l) => l.course === selectedCourse),
    [selectedCourse]
  );
  const [lessonIdx, setLessonIdx] = useState(0);
  const activeLesson = courseLessons[lessonIdx] || courseLessons[0];
  const [lessonFen, setLessonFen] = useState(activeLesson.fen);
  const [lessonSelSq, setLessonSelSq] = useState<Square | null>(null);
  const [lessonLegal, setLessonLegal] = useState<Square[]>([]);
  const [lessonCompletedState, setLessonCompletedState] = useState(false);

  useEffect(() => {
    setLessonFen(activeLesson.fen);
    setLessonSelSq(null);
    setLessonLegal([]);
    setLessonCompletedState(false);
  }, [activeLesson]);

  const handleLessonClick = (sq: Square) => {
    if (lessonCompletedState) return;
    const g = safeChess(lessonFen);
    const piece = g.get(sq);
    if (lessonSelSq) {
      if (sq === lessonSelSq) {
        setLessonSelSq(null);
        setLessonLegal([]);
        return;
      }
      if (lessonLegal.includes(sq)) {
        let mv: Move | null = null;
        try {
          mv = g.move({ from: lessonSelSq, to: sq, promotion: 'q' });
        } catch {
          mv = null;
        }
        if (!mv) return;
        const targetNorm = activeLesson.targetSan.replace(/[+#]/g, '');
        if (!activeLesson.targetSan || mv.san.replace(/[+#]/g, '') === targetNorm || mv.from === activeLesson.fromSq) {
          setLessonFen(g.fen());
          setLessonSelSq(null);
          setLessonLegal([]);
          setLessonCompletedState(true);
          playChessTone('brilliant', muted);
          updateGuest((prev) => ({
            ...prev,
            lessonsCompleted: prev.lessonsCompleted.includes(activeLesson.id)
              ? prev.lessonsCompleted
              : [...prev.lessonsCompleted, activeLesson.id],
          }));
          if (token && user) {
            fetch('/api/chess/lesson-complete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ lessonId: activeLesson.id }),
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((d) => d?.user && onUserUpdate(d.user))
              .catch(() => {});
          }
        } else {
          triggerIllegalX(sq);
        }
        return;
      }
      if (piece && piece.color === g.turn()) {
        setLessonSelSq(sq);
        setLessonLegal(g.moves({ square: sq, verbose: true }).map((m) => m.to));
        return;
      }
      triggerIllegalX(sq);
      setLessonSelSq(null);
      setLessonLegal([]);
      return;
    }
    if (piece && piece.color === g.turn()) {
      setLessonSelSq(sq);
      setLessonLegal(g.moves({ square: sq, verbose: true }).map((m) => m.to));
    }
  };

  // ================= 5. TRAIN (OPENING EXPLORER, BOARD SETUP, ENDGAMES) =================
  const [trainFen, setTrainFen] = useState(ENDGAME_DRILLS[0].fen);
  const [trainSelSq, setTrainSelSq] = useState<Square | null>(null);
  const [trainLegal, setTrainLegal] = useState<Square[]>([]);
  const [activeEndgame, setActiveEndgame] = useState(ENDGAME_DRILLS[0]);
  const [trainFeedback, setTrainFeedback] = useState(ENDGAME_DRILLS[0].goal);
  const [customFenInput, setCustomFenInput] = useState(new Chess().fen());
  const [explorerHistory, setExplorerHistory] = useState<string[]>([]);

  // ================= 6. FRIEND CHALLENGES =================
  const [challenges, setChallenges] = useState<ChessFriendChallenge[]>([]);
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);
  const [friendTarget, setFriendTarget] = useState('');
  const [friendWager, setFriendWager] = useState(0);
  const [friendColor, setFriendColor] = useState<'w' | 'b'>('w');
  const [friendMsg, setFriendMsg] = useState('');
  const [friendSelSq, setFriendSelSq] = useState<Square | null>(null);
  const [friendLegalTargets, setFriendLegalTargets] = useState<Square[]>([]);

  const fetchChallenges = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/chess/challenges', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const d = await res.json();
        setChallenges(Array.isArray(d.challenges) ? d.challenges : []);
      }
    } catch {
      // ignore
    }
  }, [token]);

  useEffect(() => {
    if (navSection === 'play' && playSubMode === 'friends' && token) {
      fetchChallenges();
      const iv = setInterval(fetchChallenges, 5000);
      return () => clearInterval(iv);
    }
  }, [navSection, playSubMode, token, fetchChallenges]);

  const activeChallenge = useMemo(
    () => challenges.find((c) => c.id === activeChallengeId) || null,
    [challenges, activeChallengeId]
  );

  // Enforce friendWager <= effectiveCoins strictly
  useEffect(() => {
    if (friendWager > effectiveCoins) {
      setFriendWager(effectiveCoins);
    }
  }, [effectiveCoins, friendWager]);

  const submitFriendChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !user) {
      onOpenAuth();
      return;
    }
    const cleanWager = Math.min(effectiveCoins, Math.max(0, Math.floor(friendWager)));
    if (cleanWager > user.coins) {
      setFriendMsg(`Cannot wager more than your ${user.coins.toLocaleString()} coins.`);
      return;
    }
    if (cleanWager > 0 && cleanWager < 10) {
      setFriendMsg('Wager must be 0 (Free) or at least 10 coins.');
      return;
    }
    setFriendMsg('');
    try {
      const res = await fetch('/api/chess/challenge/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          opponentUsername: friendTarget,
          wager: cleanWager,
          timeControlLabel: selectedTimeControl.label,
          timeMinutes: selectedTimeControl.minutes || 10,
          colorPref: friendColor,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setFriendMsg(d.error || 'Could not send challenge');
        return;
      }
      setFriendMsg('Challenge sent!');
      setActiveChallengeId(d.challenge?.id || null);
      fetchChallenges();
    } catch {
      setFriendMsg('Network error');
    }
  };

  const handleFriendBoardClick = async (sq: Square) => {
    if (!activeChallenge || activeChallenge.status !== 'active' || !token || !user) return;
    const g = safeChess(activeChallenge.fen);
    const expectedPlayer = g.turn() === 'w' ? activeChallenge.whiteUser : activeChallenge.blackUser;
    if (expectedPlayer !== user.username) {
      triggerIllegalX(sq);
      return;
    }
    const piece = g.get(sq);
    if (friendSelSq) {
      if (sq === friendSelSq) {
        setFriendSelSq(null);
        setFriendLegalTargets([]);
        return;
      }
      if (friendLegalTargets.includes(sq)) {
        const res = await fetch('/api/chess/challenge/move', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ challengeId: activeChallenge.id, from: friendSelSq, to: sq, promotion: 'q' }),
        });
        setFriendSelSq(null);
        setFriendLegalTargets([]);
        if (res.ok) {
          const d = await res.json();
          if (d.user) onUserUpdate(d.user);
          fetchChallenges();
          onRefreshAccount?.();
        }
        return;
      }
      if (piece && piece.color === g.turn()) {
        setFriendSelSq(sq);
        setFriendLegalTargets(g.moves({ square: sq, verbose: true }).map((m) => m.to));
        return;
      }
      triggerIllegalX(sq);
      setFriendSelSq(null);
      setFriendLegalTargets([]);
      return;
    }
    if (piece && piece.color === g.turn()) {
      setFriendSelSq(sq);
      setFriendLegalTargets(g.moves({ square: sq, verbose: true }).map((m) => m.to));
    }
  };

  // ================= 7. OTHER TOOLS (VISION TRAINER + ELO CALCULATOR) =================
  const [visionActive, setVisionActive] = useState(false);
  const [visionTarget, setVisionTarget] = useState<Square>('e4');
  const [visionScore, setVisionScore] = useState(0);
  const [visionTimeLeft, setVisionTimeLeft] = useState(30);

  useEffect(() => {
    if (!visionActive) return;
    const t = setInterval(() => {
      setVisionTimeLeft((s) => {
        if (s <= 1) {
          setVisionActive(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [visionActive]);

  const [calcPlayerElo, setCalcPlayerElo] = useState(rapidElo);
  const [calcOppElo, setCalcOppElo] = useState(1200);
  const [calcAcc, setCalcAcc] = useState(82);

  // Starting ELO One-Time Lock Handler
  const handleSelectStartingElo = async (startElo: 400 | 800 | 1200 | 1600) => {
    if (startingEloLocked) {
      setEloMsg('Starting ELO is locked once chosen or after playing a match.');
      return;
    }
    if (token && user) {
      try {
        const res = await fetch('/api/chess/starting-elo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ startElo }),
        });
        const d = await res.json();
        if (!res.ok) {
          setEloMsg(d.error || 'Starting ELO is already locked.');
          return;
        }
        if (d.user) onUserUpdate(d.user);
        setEloModalOpen(false);
        return;
      } catch {
        setEloMsg('Failed to update starting ELO.');
        return;
      }
    }
    updateGuest({
      rapidElo: startElo,
      blitzElo: startElo,
      bulletElo: startElo,
      startingEloLocked: true,
    });
    setEloModalOpen(false);
  };

  // ================= 8. UNIFIED CHESS.COM BOARD RENDERER =================
  const renderChessBoard = ({
    boardFen,
    flipped = false,
    selSq = null,
    targets = [],
    onSquareClick,
    moveHighlight = null,
    arrow = null,
    bestArrow = null,
    badge = null,
    evalCp = undefined,
    queuedPremove = null,
  }: {
    boardFen: string;
    flipped?: boolean;
    selSq?: Square | null;
    targets?: Square[];
    onSquareClick: (sq: Square) => void;
    moveHighlight?: { from: Square; to: Square; captured?: boolean; promo?: boolean } | null;
    arrow?: { from: Square; to: Square; color?: string } | null;
    bestArrow?: { from: Square; to: Square } | null;
    badge?: { sq: Square; rank: MoveRank } | null;
    evalCp?: number;
    queuedPremove?: { from: Square; to: Square } | null;
  }) => {
    const g = safeChess(boardFen);
    const boardMatrix = g.board();
    const isCheck = g.inCheck();
    const turnColor = g.turn();

    const orderedRanks = flipped ? [...RANKS].reverse() : RANKS;
    const orderedFiles = flipped ? [...FILES].reverse() : FILES;

    // Eval Bar math (-800cp to +800cp mapped to 5%-95% white height)
    const clampedCp = Math.max(-800, Math.min(800, evalCp ?? 0));
    const whiteBarPct = Math.round(50 + (clampedCp / 800) * 45);
    const evalText =
      evalCp === undefined
        ? '0.0'
        : Math.abs(evalCp) >= 9000
        ? `M`
        : `${evalCp >= 0 ? '+' : ''}${(evalCp / 100).toFixed(1)}`;

    const badgePos = badge ? sqCoords(badge.sq, flipped) : null;
    const badgeMeta = badge ? MOVE_RANK_META[badge.rank] : null;

    const arrowCenter = (sq: string) => {
      const { col, row } = sqCoords(sq, flipped);
      return { x: col * 100 + 50, y: row * 100 + 50 };
    };

    const animDx =
      moveHighlight && activeAnimSpec.ms > 0
        ? `${(sqCoords(moveHighlight.from, flipped).col - sqCoords(moveHighlight.to, flipped).col) * 100}%`
        : '0%';
    const animDy =
      moveHighlight && activeAnimSpec.ms > 0
        ? `${(sqCoords(moveHighlight.from, flipped).row - sqCoords(moveHighlight.to, flipped).row) * 100}%`
        : '0%';
    const animClass =
      activeAnimSpec.ms === 0
        ? ''
        : animSpeedId === 'arcade'
        ? 'animate-chess-arcade'
        : 'animate-chess-move';

    return (
      <div
        className="flex items-stretch gap-2 select-none w-full max-w-[560px]"
        style={{ '--chess-anim-ms': `${activeAnimSpec.ms}ms` } as React.CSSProperties}
      >
        {evalCp !== undefined && (
          <div className="w-6 shrink-0 rounded-[4px] overflow-hidden bg-[#262421] border border-[#3d3b37] flex flex-col justify-between relative">
            <div
              className="w-full bg-[#302e2b] transition-all duration-300"
              style={{ height: `${100 - whiteBarPct}%` }}
            />
            <div
              className="w-full bg-[#f0efe9] transition-all duration-300"
              style={{ height: `${whiteBarPct}%` }}
            />
            <span
              className={`absolute left-0 right-0 text-center text-[9px] font-black font-mono pointer-events-none ${
                whiteBarPct >= 50 ? 'bottom-1 text-[#1c1a18]' : 'top-1 text-white'
              }`}
            >
              {evalText}
            </span>
          </div>
        )}

        <div className="relative flex-1 aspect-square rounded-[4px] overflow-hidden shadow-xl border border-[#3a3834]">
          <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
            {orderedRanks.map((rk, rIdx) =>
              orderedFiles.map((fl, fIdx) => {
                const sq = `${fl}${rk}` as Square;
                const boardR = 8 - Number(rk);
                const boardC = fl.charCodeAt(0) - 97;
                const isLight = (boardR + boardC) % 2 === 0;
                const piece = boardMatrix[boardR][boardC];
                const isSel = selSq === sq;
                const isTarget = targets.includes(sq);
                const isLastFrom = moveHighlight?.from === sq;
                const isLastTo = moveHighlight?.to === sq;
                const isPremoveSq = queuedPremove?.from === sq || queuedPremove?.to === sq;
                const isCheckedKing = isCheck && piece?.type === 'k' && piece?.color === turnColor;
                const isIllegal = illegalFlashSq === sq;

                let sqColor = isLight ? activeBoardTheme.light : activeBoardTheme.dark;
                if (isSel || isLastFrom || isLastTo) {
                  sqColor = isLight ? activeBoardTheme.highlightLight : activeBoardTheme.highlightDark;
                }
                if (isPremoveSq) {
                  sqColor = isLight ? '#f4a29e' : '#c95652';
                }

                return (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => onSquareClick(sq)}
                    style={{ backgroundColor: sqColor }}
                    className={`relative w-full h-full flex items-center justify-center focus:outline-none ${
                      isCheckedKing ? 'animate-chess-check-pulse' : ''
                    }`}
                  >
                    {/* Coordinates */}
                    {showCoords === 'inside' && fIdx === 0 && (
                      <span
                        className="absolute top-0.5 left-1 text-[10px] font-bold leading-none pointer-events-none"
                        style={{ color: isLight ? activeBoardTheme.coordLight : activeBoardTheme.coordDark }}
                      >
                        {rk}
                      </span>
                    )}
                    {showCoords === 'inside' && rIdx === 7 && (
                      <span
                        className="absolute bottom-0.5 right-1 text-[10px] font-bold leading-none pointer-events-none"
                        style={{ color: isLight ? activeBoardTheme.coordLight : activeBoardTheme.coordDark }}
                      >
                        {fl}
                      </span>
                    )}

                    {/* Capture Burst Ring */}
                    {isLastTo && moveHighlight?.captured && (
                      <span className="absolute inset-1 rounded-full border-4 border-amber-300/80 animate-chess-capture-ring pointer-events-none" />
                    )}

                    {/* Piece */}
                    {piece && (
                      <div
                        className={`w-[88%] h-[88%] z-10 pointer-events-none ${
                          isLastTo ? animClass : ''
                        } ${isLastTo && moveHighlight?.promo ? 'animate-chess-promo' : ''}`}
                        style={
                          isLastTo
                            ? ({ '--chess-dx': animDx, '--chess-dy': animDy } as React.CSSProperties)
                            : undefined
                        }
                      >
                        <ChessComNeoPiece
                          code={`${piece.color}${piece.type}`}
                          pieceStyle={pieceStyleId}
                          className="w-full h-full"
                        />
                      </div>
                    )}

                    {/* Legal Move Dots / Capture Rings */}
                    {showLegalDots && isTarget && !piece && (
                      <span className="w-[30%] h-[30%] rounded-full bg-black/20 z-20 animate-chess-legal-dot pointer-events-none" />
                    )}
                    {showLegalDots && isTarget && piece && (
                      <span className="absolute inset-1 rounded-full border-[5px] border-black/20 z-20 animate-chess-legal-dot pointer-events-none" />
                    )}

                    {/* Illegal Square Red X Flash (Matches User Request!) */}
                    {isIllegal && (
                      <div className="absolute inset-0 bg-red-600/30 flex items-center justify-center z-30 animate-chess-illegal-x pointer-events-none">
                        <div className="w-7 h-7 rounded-full bg-[#ca3431] border-2 border-white flex items-center justify-center shadow-lg">
                          <X className="w-4 h-4 text-white stroke-[3]" />
                        </div>
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* SVG Arrow Overlay (Best Move Green Arrow + Hint Arrow) */}
          {(arrow || bestArrow) && (
            <svg
              viewBox="0 0 800 800"
              className="absolute inset-0 w-full h-full pointer-events-none z-20"
            >
              <defs>
                <marker id="chess-arrow-green" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                  <path d="M0,0 L4,2 L0,4 Z" fill="#81b64c" />
                </marker>
                <marker id="chess-arrow-gold" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                  <path d="M0,0 L4,2 L0,4 Z" fill="#f7c045" />
                </marker>
              </defs>
              {bestArrow && bestArrow.from !== bestArrow.to && (
                <line
                  x1={arrowCenter(bestArrow.from).x}
                  y1={arrowCenter(bestArrow.from).y}
                  x2={arrowCenter(bestArrow.to).x}
                  y2={arrowCenter(bestArrow.to).y}
                  stroke="#81b64c"
                  strokeWidth="16"
                  strokeLinecap="round"
                  opacity="0.88"
                  markerEnd="url(#chess-arrow-green)"
                  className="animate-chess-arrow"
                />
              )}
              {arrow && arrow.from !== arrow.to && (
                <line
                  x1={arrowCenter(arrow.from).x}
                  y1={arrowCenter(arrow.from).y}
                  x2={arrowCenter(arrow.to).x}
                  y2={arrowCenter(arrow.to).y}
                  stroke={arrow.color || '#f7c045'}
                  strokeWidth="16"
                  strokeLinecap="round"
                  opacity="0.9"
                  markerEnd="url(#chess-arrow-gold)"
                  className="animate-chess-arrow"
                />
              )}
            </svg>
          )}

          {/* Floating Square Classification Badge (Exact Chess.com top-right circular pill like Blue "!" screenshot!) */}
          {badgePos && badgeMeta && (
            <div
              className="absolute z-30 pointer-events-none flex items-center justify-center"
              style={{
                left: `${badgePos.col * 12.5 + 8.6}%`,
                top: `${badgePos.row * 12.5 - 0.6}%`,
                width: '7%',
                height: '7%',
                minWidth: '22px',
                minHeight: '22px',
              }}
            >
              {badge?.rank === 'brilliant' && (
                <span className="absolute inset-0 rounded-full animate-chess-brilliant-ring" />
              )}
              <div
                style={{ backgroundColor: badgeMeta.color }}
                className="w-full h-full rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white font-black text-[10px] leading-none animate-chess-badge-pop"
              >
                {badgeMeta.symbol}
              </div>
            </div>
          )}

          {/* Emoji Reaction Burst Overlay */}
          {floatingEmoji && (
            <div className="absolute top-3 right-3 z-40 px-3 py-1.5 rounded-full bg-black/75 border border-white/20 text-2xl animate-chess-badge-pop pointer-events-none">
              {floatingEmoji}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Current Review Ply Details
  const currentReviewPly: AnalyzedPly | null = useMemo(() => {
    if (!reviewAnalysis || reviewIdx < 0 || reviewIdx >= reviewAnalysis.plies.length) return null;
    return reviewAnalysis.plies[reviewIdx];
  }, [reviewAnalysis, reviewIdx]);

  const currentReviewFen = useMemo(() => {
    if (retryState?.active) return safeChess(retryState.selSq ? currentReviewPly?.beforeFen : currentReviewPly?.beforeFen).fen();
    if (!reviewAnalysis) return new Chess().fen();
    if (reviewIdx < 0) return new Chess().fen();
    return reviewAnalysis.plies[reviewIdx]?.fen || new Chess().fen();
  }, [reviewAnalysis, reviewIdx, retryState, currentReviewPly]);

  const reviewEvalCp = useMemo(() => {
    if (currentReviewPly) return currentReviewPly.evalAfterCp;
    return 0;
  }, [currentReviewPly]);

  const handleRetryMistakeSquare = (sq: Square) => {
    if (!retryState?.active || !currentReviewPly) return;
    const g = safeChess(currentReviewPly.beforeFen);
    const piece = g.get(sq);
    if (retryState.selSq) {
      if (sq === retryState.selSq) {
        setRetryState({ ...retryState, selSq: null, legal: [] });
        return;
      }
      if (retryState.legal.includes(sq)) {
        let mv: Move | null = null;
        try {
          mv = g.move({ from: retryState.selSq, to: sq, promotion: 'q' });
        } catch {
          mv = null;
        }
        if (mv && mv.san === currentReviewPly.bestSan) {
          playChessTone('brilliant', muted);
          setRetryState({
            active: false,
            plyIdx: retryState.plyIdx,
            selSq: null,
            legal: [],
            feedback: `Awesome! ${mv.san} was the exact best move!`,
          });
        } else {
          triggerIllegalX(sq);
          setRetryState({
            ...retryState,
            selSq: null,
            legal: [],
            feedback: `Not quite (${mv?.san || 'invalid'}). Hint: try moving from ${currentReviewPly.bestFrom}!`,
          });
        }
        return;
      }
      if (piece && piece.color === g.turn()) {
        setRetryState({ ...retryState, selSq: sq, legal: g.moves({ square: sq, verbose: true }).map((m) => m.to) });
        return;
      }
      triggerIllegalX(sq);
      return;
    }
    if (piece && piece.color === g.turn()) {
      setRetryState({ ...retryState, selSq: sq, legal: g.moves({ square: sq, verbose: true }).map((m) => m.to) });
    }
  };

  // ================= MATERIAL BAR FOR PLAY MODE =================
  const playMaterial = useMemo(() => getMaterialDiff(fen), [fen]);

  return (
    <div className="w-full min-h-[calc(100vh-110px)] rounded-xl overflow-hidden bg-[#302e2b] text-[#e7e5e0] flex flex-col lg:flex-row border border-[#3d3b37] shadow-2xl">
      {/* LEFT CHESS.COM DARK NAVIGATION RAIL (Exact Replica of Screenshots!) */}
      <aside className="w-full lg:w-[196px] shrink-0 bg-[#262421] border-b lg:border-b-0 lg:border-r border-[#3a3834] flex lg:flex-col justify-between p-2.5 gap-2">
        <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible no-scrollbar items-center lg:items-stretch">
          {/* Logo Header */}
          <div className="flex items-center justify-between px-2 py-2 mr-2 lg:mr-0">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-[5px] bg-[#81b64c] flex items-center justify-center shadow">
                <Crown className="w-4 h-4 text-white fill-white" />
              </div>
              <span className="font-display font-black text-base tracking-tight text-white">
                Chess<span className="text-[#81b64c]">.go</span>
              </span>
            </div>
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Chess.go'}
                className="p-1.5 rounded bg-[#302e2b] hover:bg-[#3d3b37] text-[#b5b2ac] hover:text-white"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>

          {([
            { id: 'play' as NavSection, label: 'Play', icon: Swords, color: '#81b64c' },
            { id: 'puzzles' as NavSection, label: 'Puzzles', icon: Puzzle, color: '#e6912c' },
            { id: 'learn' as NavSection, label: 'Learn', icon: BookOpen, color: '#5c8bb0' },
            { id: 'train' as NavSection, label: 'Train', icon: Target, color: '#96bc4b' },
            { id: 'watch' as NavSection, label: 'Review & Analyze', icon: BarChart3, color: '#1baca6' },
            { id: 'community' as NavSection, label: 'Community', icon: Users, color: '#e6912c' },
            { id: 'other' as NavSection, label: 'Other Tools', icon: Compass, color: '#9c9891' },
            { id: 'awards' as NavSection, label: 'Awards & Profile', icon: Award, color: '#f7d046' },
          ]).map((item) => {
            const Icon = item.icon;
            const active = navSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setNavSection(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[5px] text-xs font-bold whitespace-nowrap transition-colors ${
                  active ? 'bg-[#363430] text-white' : 'text-[#b5b2ac] hover:bg-[#2f2d29] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" style={{ color: active ? item.color : undefined }} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Rail Bottom: Settings & Profile Strip */}
        <div className="hidden lg:flex flex-col gap-2 pt-3 border-t border-[#3a3834]">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="flex items-center justify-between px-3 py-2 rounded-[5px] bg-[#302e2b] hover:bg-[#3a3834] text-xs font-semibold text-[#c7c3bc]"
          >
            <span className="flex items-center gap-2">
              {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-[#81b64c]" />}
              Board Sounds
            </span>
            <span className="text-[10px] font-mono">{muted ? 'OFF' : 'ON'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="flex items-center justify-between px-3 py-2 rounded-[5px] bg-[#302e2b] hover:bg-[#3a3834] text-xs font-semibold text-[#c7c3bc]"
          >
            <span className="flex items-center gap-2">
              <Settings className="w-3.5 h-3.5 text-[#b5b2ac]" />
              Settings & Theme
            </span>
          </button>

          <div className="p-2.5 rounded-[5px] bg-[#302e2b] border border-[#3d3b37] space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-extrabold text-white truncate">
                {user ? user.displayName : 'Guest Player'}
              </span>
              {selectedFlair.id !== 'none' && (
                <span className="text-xs font-black" style={{ color: selectedFlair.color }} title={selectedFlair.label}>
                  {selectedFlair.symbol}
                </span>
              )}
            </div>
            {earnedAwardsList.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap" title="Simultaneous Earned Badges">
                {earnedAwardsList.slice(0, 5).map((aw) => (
                  <AwardBadgeSvg key={aw.id} award={aw} size={18} />
                ))}
              </div>
            )}
            <div className="flex items-center justify-between text-[11px] font-mono text-[#81b64c]">
              <span>ELO {rapidElo}</span>
              <span className="flex items-center gap-1 text-[#f7d046]">
                <Coins className="w-3 h-3" />
                {effectiveCoins.toLocaleString()}
              </span>
            </div>
            {!user && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="w-full py-1.5 rounded-[4px] bg-[#81b64c] hover:bg-[#95c95e] text-white text-[11px] font-extrabold"
              >
                Sign In to Sync
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT VIEWPORT */}
      <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
        {/* ================= SECTION 1: PLAY (BOTS / PASS / FRIENDS) ================= */}
        {navSection === 'play' && (
          <div className="max-w-[1160px] mx-auto space-y-4">
            {/* Play Header Sub-mode Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 bg-[#262421] p-1 rounded-[6px] border border-[#3a3834]">
                {([
                  { id: 'bots' as PlaySubMode, label: 'Play Bots' },
                  { id: 'pass' as PlaySubMode, label: 'Pass & Play' },
                  { id: 'friends' as PlaySubMode, label: 'Play a Friend' },
                ]).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPlaySubMode(t.id)}
                    className={`px-3.5 py-1.5 rounded-[4px] text-xs font-extrabold transition-colors ${
                      playSubMode === t.id ? 'bg-[#81b64c] text-white' : 'text-[#b5b2ac] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEloModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] bg-[#262421] border border-[#3a3834] hover:border-[#81b64c] text-xs font-bold text-[#d6d3cd]"
                >
                  {startingEloLocked ? <Lock className="w-3.5 h-3.5 text-[#f7c045]" /> : <Sparkles className="w-3.5 h-3.5 text-[#81b64c]" />}
                  Starting ELO: {rapidElo} {startingEloLocked ? '(Locked)' : '(Choose Once)'}
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] bg-[#262421] border border-[#3a3834] text-xs font-bold text-[#b5b2ac] hover:text-white"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Board & Speed ({activeAnimSpec.name})
                </button>
              </div>
            </div>

            {playSubMode === 'friends' ? (
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_390px] gap-5 items-start">
                <div className="flex flex-col items-center space-y-3">
                  {activeChallenge ? (
                    <>
                      <div className="w-full max-w-[560px] flex items-center justify-between bg-[#262421] p-3 rounded-[6px] border border-[#3a3834]">
                        <div className="text-xs font-bold text-white">
                          @{activeChallenge.whiteUser} (White) vs @{activeChallenge.blackUser} (Black)
                          {activeChallenge.wager > 0 && ` · ${activeChallenge.wager.toLocaleString()} coins`}
                        </div>
                        {activeChallenge.status === 'active' && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!token) return;
                              await fetch('/api/chess/challenge/resign', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                                body: JSON.stringify({ challengeId: activeChallenge.id }),
                              });
                              fetchChallenges();
                              onRefreshAccount?.();
                            }}
                            className="px-2.5 py-1 rounded bg-[#ca3431] text-white text-xs font-bold"
                          >
                            Resign
                          </button>
                        )}
                      </div>

                      {renderChessBoard({
                        boardFen: activeChallenge.fen,
                        flipped: user?.username === activeChallenge.blackUser,
                        selSq: friendSelSq,
                        targets: friendLegalTargets,
                        onSquareClick: handleFriendBoardClick,
                      })}

                      <div className="text-xs font-bold text-[#81b64c]">
                        {activeChallenge.status === 'completed'
                          ? `Match Finished — Winner: ${activeChallenge.winner?.toUpperCase()}`
                          : `Turn: ${safeChess(activeChallenge.fen).turn() === 'w' ? `@${activeChallenge.whiteUser}` : `@${activeChallenge.blackUser}`}`}
                      </div>
                    </>
                  ) : (
                    <div className="w-full p-10 rounded-[6px] bg-[#262421] border border-[#3a3834] text-center space-y-2">
                      <Users className="w-10 h-10 text-[#81b64c] mx-auto" />
                      <h3 className="text-base font-bold text-white">Challenge a Friend</h3>
                      <p className="text-xs text-[#b5b2ac]">
                        Send a turn-based match to any friend with optional coin stakes (never exceeding your balance).
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <form onSubmit={submitFriendChallenge} className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
                    <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                      <Swords className="w-4 h-4 text-[#81b64c]" />
                      New Friend Challenge
                    </h2>
                    {friends.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {friends.map((f) => (
                          <button
                            key={f.username}
                            type="button"
                            onClick={() => setFriendTarget(f.displayName)}
                            className={`px-2.5 py-1 rounded-[4px] text-xs font-bold ${
                              friendTarget.toLowerCase() === f.username ? 'bg-[#81b64c] text-white' : 'bg-[#302e2b] text-[#d6d3cd]'
                            }`}
                          >
                            @{f.displayName} ({f.elo})
                          </button>
                        ))}
                      </div>
                    )}
                    <input
                      type="text"
                      required
                      value={friendTarget}
                      onChange={(e) => setFriendTarget(e.target.value)}
                      placeholder="Friend username..."
                      className="w-full px-3 py-2 rounded-[4px] bg-[#302e2b] border border-[#3a3834] text-xs text-white focus:outline-none focus:border-[#81b64c]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-[#9c9891] font-bold">
                          Wager (max {effectiveCoins.toLocaleString()})
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={effectiveCoins}
                          disabled={effectiveCoins < 10}
                          value={friendWager}
                          onChange={(e) => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            setFriendWager(Math.min(effectiveCoins, val));
                          }}
                          className="w-full mt-1 px-3 py-2 rounded-[4px] bg-[#302e2b] border border-[#3a3834] text-xs font-mono text-white disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-[#9c9891] font-bold">Your Side</label>
                        <select
                          value={friendColor}
                          onChange={(e) => setFriendColor(e.target.value as 'w' | 'b')}
                          className="w-full mt-1 px-3 py-2 rounded-[4px] bg-[#302e2b] border border-[#3a3834] text-xs text-white"
                        >
                          <option value="w">White</option>
                          <option value="b">Black</option>
                        </select>
                      </div>
                    </div>
                    {friendMsg && <div className="text-xs font-semibold text-[#81b64c]">{friendMsg}</div>}
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-[6px] bg-[#81b64c] border-b-[3px] border-[#5c8733] hover:bg-[#95c95e] text-white text-xs font-extrabold"
                    >
                      Send Challenge
                    </button>
                  </form>

                  <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-2.5">
                    <h3 className="text-xs font-bold text-[#9c9891]">Your Friend Matches</h3>
                    {challenges.length === 0 ? (
                      <p className="text-xs text-[#9c9891]">No friend challenges yet.</p>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {challenges.map((ch) => (
                          <div key={ch.id} className="p-2.5 rounded-[4px] bg-[#302e2b] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">@{ch.challenger} vs @{ch.opponent}</div>
                              <div className="text-[11px] text-[#9c9891]">{ch.status.toUpperCase()} · {ch.wager > 0 ? `${ch.wager} coins` : 'Free'}</div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {ch.status === 'pending' && user?.username === ch.opponent && (
                                <>
                                  <button
                                    type="button"
                                    disabled={ch.wager > effectiveCoins}
                                    onClick={async () => {
                                      if (!token) return;
                                      await fetch('/api/chess/challenge/accept', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                                        body: JSON.stringify({ challengeId: ch.id }),
                                      });
                                      setActiveChallengeId(ch.id);
                                      fetchChallenges();
                                    }}
                                    className="px-2.5 py-1 rounded-[4px] bg-[#81b64c] disabled:opacity-40 text-white text-[11px] font-bold"
                                  >
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!token) return;
                                      await fetch('/api/chess/challenge/decline', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                                        body: JSON.stringify({ challengeId: ch.id }),
                                      });
                                      fetchChallenges();
                                    }}
                                    className="px-2 py-1 rounded-[4px] bg-[#3d3b37] text-[#c7c3bc] text-[11px]"
                                  >
                                    Decline
                                  </button>
                                </>
                              )}
                              {(ch.status === 'active' || ch.status === 'completed') && (
                                <button
                                  type="button"
                                  onClick={() => setActiveChallengeId(ch.id)}
                                  className="px-2.5 py-1 rounded-[4px] bg-[#5c8bb0] text-white text-[11px] font-bold"
                                >
                                  Open
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* PLAY BOTS OR PASS & PLAY */
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-5 items-start">
                {/* LEFT COLUMN: BOARD + TOP/BOTTOM PLAYER STRIPS + CONTROLS */}
                <div className="flex flex-col items-center space-y-2.5">
                  {/* Top Player Banner (Opponent / Bot) */}
                  <div className="w-full max-w-[560px] flex items-center justify-between gap-3 bg-[#262421] px-3 py-2 rounded-[6px] border border-[#3a3834]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {playSubMode === 'bots' ? (
                        <BotPortrait bot={selectedBot} size={38} />
                      ) : (
                        <div className="w-9 h-9 rounded-[5px] bg-[#3d3b37] flex items-center justify-center font-black text-white">P2</div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold text-white truncate">
                            {playSubMode === 'bots' ? `${selectedBot.name} ${selectedBot.flag}` : 'Black Player'}
                          </span>
                          {playSubMode === 'bots' && (
                            <span className="px-1.5 py-0.5 rounded bg-[#302e2b] text-[10px] font-mono font-bold text-[#d6d3cd]">
                              {selectedBot.displayElo || selectedBot.elo}
                            </span>
                          )}
                          {botThinking && (
                            <span className="text-[10px] font-bold text-[#81b64c] animate-pulse">Thinking...</span>
                          )}
                        </div>
                        {/* Bot Dialogue Bubble */}
                        <div className="text-[11px] text-[#c7c3bc] truncate max-w-[330px]">
                          “{playSubMode === 'bots' ? botChat : 'Take turns playing locally on one device.'}”
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {((boardFlipped ? playMaterial.whiteAdv : playMaterial.blackAdv) > 0) && (
                        <span className="text-xs font-mono font-bold text-[#b5b2ac]">
                          +{boardFlipped ? playMaterial.whiteAdv : playMaterial.blackAdv}
                        </span>
                      )}
                      {selectedTimeControl.minutes > 0 && (
                        <div className="px-2.5 py-1 rounded-[4px] bg-[#1c1a18] font-mono text-sm font-black text-white tabular-nums">
                          {formatClock(boardFlipped ? whiteClockSec : blackClockSec)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Interactive Chess.com Board */}
                  {renderChessBoard({
                    boardFen: fen,
                    flipped: boardFlipped,
                    selSq: selectedSq,
                    targets: legalTargets,
                    onSquareClick: handlePlayBoardClick,
                    moveHighlight: lastMove,
                    arrow: hintArrow ? { from: hintArrow.from, to: hintArrow.to } : null,
                    badge: liveBadgeOnSq,
                    queuedPremove: premove,
                  })}

                  {/* Confirm Move Prompt Bar (when confirmMovePref is on) */}
                  {pendingConfirm && (
                    <div className="w-full max-w-[560px] flex items-center justify-between gap-3 bg-[#262421] px-4 py-2 rounded-[6px] border border-[#81b64c]">
                      <span className="text-xs font-bold text-white">
                        Confirm move {pendingConfirm.from} → {pendingConfirm.to}?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingConfirm(null)}
                          className="px-3 py-1 rounded bg-[#3d3b37] text-white text-xs font-bold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => executePlayMove(pendingConfirm.from, pendingConfirm.to)}
                          className="px-3 py-1 rounded bg-[#81b64c] text-white text-xs font-extrabold"
                        >
                          Confirm ✓
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Bottom Player Banner (You) */}
                  <div className="w-full max-w-[560px] flex items-center justify-between gap-3 bg-[#262421] px-3 py-2 rounded-[6px] border border-[#3a3834]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-[5px] bg-[#81b64c]/20 border border-[#81b64c]/50 flex items-center justify-center font-black text-[#81b64c] text-xs">
                        YOU
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold text-white truncate">
                            {user ? user.displayName : 'Guest'}
                          </span>
                          {selectedFlair.id !== 'none' && (
                            <span style={{ color: selectedFlair.color }} className="text-xs font-black">
                              {selectedFlair.symbol}
                            </span>
                          )}
                          <span className="text-[10px] font-mono text-[#b5b2ac]">({rapidElo})</span>
                          {activeBrilliantTitle && (
                            <span className="text-[10px] font-bold text-[#1baca6]">{activeBrilliantTitle}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-[#9c9891]">
                          {(boardFlipped ? playMaterial.blackCaps : playMaterial.whiteCaps).slice(0, 8).map((c, idx) => (
                            <span key={idx} className="w-3.5 h-3.5 inline-block">
                              <ChessComNeoPiece code={c} pieceStyle={pieceStyleId} />
                            </span>
                          ))}
                          {((boardFlipped ? playMaterial.blackAdv : playMaterial.whiteAdv) > 0) && (
                            <span className="font-mono font-bold text-white ml-1">
                              +{boardFlipped ? playMaterial.blackAdv : playMaterial.whiteAdv}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedTimeControl.minutes > 0 && (
                        <div className="px-2.5 py-1 rounded-[4px] bg-[#1c1a18] font-mono text-sm font-black text-white tabular-nums">
                          {formatClock(boardFlipped ? blackClockSec : whiteClockSec)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Match Toolbar + Emoji Stamp Palette */}
                  <div className="w-full max-w-[560px] flex flex-wrap items-center justify-between gap-2 bg-[#262421] p-2.5 rounded-[6px] border border-[#3a3834]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {matchActive && !matchFinished ? (
                        <>
                          <button
                            type="button"
                            onClick={handlePlayUndo}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#302e2b] hover:bg-[#3d3b37] text-xs font-bold text-white"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                            Takeback
                          </button>
                          <button
                            type="button"
                            onClick={handlePlayHint}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#302e2b] hover:bg-[#3d3b37] text-xs font-bold text-[#f7c045]"
                          >
                            <Lightbulb className="w-3.5 h-3.5" />
                            Hint
                          </button>
                          <button
                            type="button"
                            onClick={() => setBoardFlipped((f) => !f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#302e2b] hover:bg-[#3d3b37] text-xs font-bold text-[#c7c3bc]"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                            Flip
                          </button>
                          <button
                            type="button"
                            onClick={() => finishCurrentGame('loss', 'Resigned')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#ca3431]/90 hover:bg-[#ca3431] text-xs font-bold text-white"
                          >
                            <Flag className="w-3.5 h-3.5" />
                            Resign
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startNewPlayMatch()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[5px] bg-[#81b64c] border-b-[3px] border-[#5c8733] hover:bg-[#95c95e] text-xs font-extrabold text-white"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          {matchFinished ? 'Rematch' : `Play ${playSubMode === 'bots' ? selectedBot.name : 'Match'}`}
                        </button>
                      )}
                    </div>

                    {/* Chess.com Emoji Reactions + Live Brilliant Toggle */}
                    <div className="flex items-center gap-1.5">
                      {['🔥', '👏', '😱', '🧠', '💀'].map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            setFloatingEmoji(em);
                            setTimeout(() => setFloatingEmoji(null), 1100);
                          }}
                          className="w-7 h-7 rounded bg-[#302e2b] hover:bg-[#3d3b37] text-sm flex items-center justify-center"
                          title="Send reaction"
                        >
                          {em}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => saveChessPrefs({ brilliantAlert: !brilliantAlertPref })}
                        className={`px-2 py-1 rounded text-[10px] font-black border ${
                          brilliantAlertPref
                            ? 'bg-[#1baca6]/20 border-[#1baca6] text-[#1baca6]'
                            : 'bg-[#302e2b] border-[#3d3b37] text-[#9c9891]'
                        }`}
                        title="Toggle instant !! Brilliant move alerts while playing"
                      >
                        !! Live {brilliantAlertPref ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* RIGHT COLUMN: BOTS ROSTER / MOVE LIST / WAGERS */}
                <div className="space-y-3">
                  {/* Active Move List & Finish Summary trigger */}
                  {(moveSans.length > 0 || matchFinished) && (
                    <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-white">
                          Moves ({moveSans.length}) · {detectOpeningName(moveSans)}
                        </span>
                        {matchFinished && (
                          <button
                            type="button"
                            onClick={() => setPostGameModalOpen(true)}
                            className="px-2.5 py-1 rounded bg-[#81b64c] text-white text-[11px] font-extrabold"
                          >
                            Game Summary
                          </button>
                        )}
                      </div>
                      <div className="max-h-28 overflow-y-auto grid grid-cols-2 gap-x-3 gap-y-1 text-xs font-mono">
                        {Array.from({ length: Math.ceil(moveSans.length / 2) }, (_, idx) => (
                          <div key={idx} className="contents">
                            <span className="text-[#d6d3cd]">
                              {idx + 1}. {moveSans[idx * 2]}
                            </span>
                            <span className="text-[#b5b2ac]">{moveSans[idx * 2 + 1] || ''}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {playSubMode === 'bots' && (
                    <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-black text-white">Play Bots ({CHESS_BOTS_CATALOG.length})</h2>
                        <button
                          type="button"
                          onClick={() => startNewPlayMatch()}
                          className="px-3.5 py-1.5 rounded-[5px] bg-[#81b64c] border-b-[3px] border-[#5c8733] hover:bg-[#95c95e] text-xs font-extrabold text-white"
                        >
                          Play
                        </button>
                      </div>

                      {/* Side, Time Control & Coin Wager Guard */}
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-[#9c9891]">Side</label>
                          <select
                            value={playerSide}
                            onChange={(e) => setPlayerSide(e.target.value as 'w' | 'b')}
                            disabled={matchActive && !matchFinished}
                            className="w-full mt-0.5 px-2 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37] text-xs text-white"
                          >
                            <option value="w">White</option>
                            <option value="b">Black</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-[#9c9891]">Time</label>
                          <select
                            value={selectedTimeControl.label}
                            onChange={(e) => {
                              const found = TIME_CONTROLS.find((tc) => tc.label === e.target.value);
                              if (found) setSelectedTimeControl(found);
                            }}
                            disabled={matchActive && !matchFinished}
                            className="w-full mt-0.5 px-2 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37] text-xs text-white"
                          >
                            {TIME_CONTROLS.map((tc) => (
                              <option key={tc.label} value={tc.label}>{tc.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-[#9c9891]">Coin Wager</label>
                          <select
                            value={botWager}
                            onChange={(e) => {
                              const w = Number(e.target.value) || 0;
                              if (w <= effectiveCoins) setBotWager(w);
                            }}
                            disabled={!user || (matchActive && !matchFinished)}
                            className="w-full mt-0.5 px-2 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37] text-xs text-white disabled:opacity-50"
                          >
                            <option value={0}>Free (0)</option>
                            {[25, 50, 100, 250, 500].map((w) => (
                              <option key={w} value={w} disabled={w > effectiveCoins}>
                                {w} {w > effectiveCoins ? '(Locked)' : 'Coins'}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Bot Search + Category Selector */}
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37]">
                        <Search className="w-3.5 h-3.5 text-[#9c9891]" />
                        <input
                          type="text"
                          value={botSearchQuery}
                          onChange={(e) => setBotSearchQuery(e.target.value)}
                          placeholder="Search Martin, Mittens, Magnus, Engine 25..."
                          className="flex-1 bg-transparent text-xs text-white focus:outline-none"
                        />
                      </div>

                      {!botSearchQuery && (
                        <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar">
                          {BOT_CATEGORIES.map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setSelectedBotCategory(cat)}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap ${
                                selectedBotCategory === cat
                                  ? 'bg-[#81b64c] text-white'
                                  : 'bg-[#302e2b] text-[#b5b2ac] hover:text-white'
                              }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Bots List */}
                      <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                        {filteredBots.map((bot) => {
                          const isSel = selectedBot.id === bot.id;
                          const crowns = botCrownsMap[bot.id] || 0;
                          return (
                            <button
                              key={bot.id}
                              type="button"
                              onClick={() => {
                                setSelectedBot(bot);
                                setBotChat(bot.quote);
                                if (!matchActive || matchFinished) startNewPlayMatch(bot);
                              }}
                              className={`w-full text-left p-2 rounded-[5px] flex items-center justify-between gap-2 border transition-colors ${
                                isSel
                                  ? 'bg-[#363430] border-[#81b64c]'
                                  : 'bg-[#302e2b] border-transparent hover:border-[#4b4843]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <BotPortrait bot={bot} size={36} />
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-white truncate flex items-center gap-1.5">
                                    <span>{bot.name}</span>
                                    <span>{bot.flag}</span>
                                  </div>
                                  <div className="text-[11px] text-[#9c9891] truncate">
                                    {bot.isMittens
                                      ? 'ELO 1 (Secret GM 3250)'
                                      : `ELO ${bot.displayElo || bot.elo} · ${bot.category}`}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0">
                                {[1, 2, 3].map((c) => (
                                  <Crown
                                    key={c}
                                    className={`w-3.5 h-3.5 ${
                                      crowns >= c ? 'text-[#f7d046] fill-[#f7d046]' : 'text-[#4b4843]'
                                    }`}
                                  />
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= SECTION 2: PUZZLES (RATED / CUSTOM / RUSH / BATTLE) ================= */}
        {navSection === 'puzzles' && (
          <div className="max-w-[1160px] mx-auto grid grid-cols-1 lg:grid-cols-[1fr_390px] gap-5 items-start">
            <div className="flex flex-col items-center space-y-3">
              <div className="w-full max-w-[560px] flex items-center justify-between bg-[#262421] p-3 rounded-[6px] border border-[#3a3834]">
                <div>
                  <div className="text-xs font-extrabold text-white">
                    {activePuzzle.title} ({activePuzzle.rating} ELO)
                  </div>
                  <div className="text-[11px] text-[#b5b2ac]">{activePuzzle.prompt}</div>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono">
                  <span className="text-[#f7c045] font-bold">Rating {puzzleRating}</span>
                  {(puzzleSubMode === 'rush' || puzzleSubMode === 'battle') ? (
                    <span className="text-[#e6912c] font-black">{formatClock(rushSecondsLeft)}</span>
                  ) : (
                    <span className="text-rose-400 font-bold">♥ {puzzleHearts}</span>
                  )}
                </div>
              </div>

              {renderChessBoard({
                boardFen: puzzleFen,
                flipped: safeChess(activePuzzle.fen).turn() === 'b',
                selSq: puzzleSelSq,
                targets: puzzleLegal,
                onSquareClick: handlePuzzleSquareClick,
                arrow: puzzleHintSq,
              })}

              {puzzleStatus === 'solved' && (
                <div className="w-full max-w-[560px] p-3 rounded-[6px] bg-[#81b64c]/20 border border-[#81b64c] flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#81b64c]">
                    Puzzle Solved! Streak {puzzleStreak} · +{activePuzzle.eloGain} Puzzle Rating
                  </span>
                  <button
                    type="button"
                    onClick={() => setPuzzleIdx((i) => i + 1)}
                    className="px-3.5 py-1.5 rounded bg-[#81b64c] text-white text-xs font-extrabold"
                  >
                    Next Puzzle →
                  </button>
                </div>
              )}
              {puzzleStatus === 'wrong' && (
                <div className="w-full max-w-[560px] p-3 rounded-[6px] bg-[#ca3431]/20 border border-[#ca3431] flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-300">Not the best move — try again!</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPuzzleFen(activePuzzle.fen);
                      setPuzzleStep(0);
                      setPuzzleStatus('idle');
                    }}
                    className="px-3 py-1 rounded bg-[#302e2b] text-white text-xs font-bold"
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {/* Puzzle Submode Switcher (Matches Screenshot 175026!) */}
              <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
                <div className="grid grid-cols-4 gap-1 bg-[#302e2b] p-1 rounded-[5px]">
                  {([
                    { id: 'rated' as PuzzleSubMode, label: 'Rated' },
                    { id: 'custom' as PuzzleSubMode, label: 'Custom' },
                    { id: 'rush' as PuzzleSubMode, label: 'Rush' },
                    { id: 'battle' as PuzzleSubMode, label: 'Battle' },
                  ]).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setPuzzleSubMode(m.id);
                        setRushRunning(false);
                      }}
                      className={`py-1.5 rounded text-xs font-extrabold ${
                        puzzleSubMode === m.id ? 'bg-[#81b64c] text-white' : 'text-[#b5b2ac] hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {puzzleSubMode === 'custom' && (
                  <div className="space-y-2.5 pt-1">
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#e6912c]" />
                      Custom Puzzles
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-bold text-[#9c9891]">Include</label>
                        <select
                          value={puzzleIncludeFilter}
                          onChange={(e) => setPuzzleIncludeFilter(e.target.value as 'all' | 'unsolved' | 'solved')}
                          className="w-full mt-1 px-2.5 py-2 rounded bg-[#302e2b] border border-[#3d3b37] text-xs text-white"
                        >
                          <option value="all">All Puzzles</option>
                          <option value="unsolved">Unsolved Only</option>
                          <option value="solved">Solved Puzzles</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-[#9c9891]">Theme</label>
                        <select
                          value={puzzleThemeFilter}
                          onChange={(e) => setPuzzleThemeFilter(e.target.value)}
                          className="w-full mt-1 px-2.5 py-2 rounded bg-[#302e2b] border border-[#3d3b37] text-xs text-white"
                        >
                          {['All Themes', 'Back Rank', 'Fork', 'Pin', 'Skewer', 'Mate', 'Queen', 'Endgame'].map((th) => (
                            <option key={th} value={th}>{th}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-bold text-[#9c9891]">Min Rating</label>
                        <input
                          type="number"
                          min="200"
                          max="2400"
                          step="100"
                          value={puzzleMinRating}
                          onChange={(e) => setPuzzleMinRating(Number(e.target.value) || 400)}
                          className="w-full mt-1 px-2.5 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37] text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-[#9c9891]">Max Rating</label>
                        <input
                          type="number"
                          min="200"
                          max="2600"
                          step="100"
                          value={puzzleMaxRating}
                          onChange={(e) => setPuzzleMaxRating(Number(e.target.value) || 2200)}
                          className="w-full mt-1 px-2.5 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37] text-xs font-mono text-white"
                        />
                      </div>
                    </div>
                    <div className="text-[11px] text-[#9c9891] font-mono">
                      Matching puzzles: {filteredPuzzles.length}
                    </div>
                  </div>
                )}

                {(puzzleSubMode === 'rush' || puzzleSubMode === 'battle') && (
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-white">Score: <strong className="text-[#81b64c]">{rushScore}</strong></span>
                      <span className="text-rose-400">Strikes: {'✕'.repeat(rushStrikes) || '0/3'}</span>
                      {puzzleSubMode === 'battle' && (
                        <span className="text-[#5c8bb0]">Rival: {battleRivalScore}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRushScore(0);
                        setRushStrikes(0);
                        setBattleRivalScore(0);
                        setRushSecondsLeft(180);
                        setPuzzleIdx(0);
                        setRushRunning(true);
                      }}
                      className="w-full py-2.5 rounded-[5px] bg-[#81b64c] border-b-[3px] border-[#5c8733] text-white text-xs font-extrabold"
                    >
                      {rushRunning ? 'Restart 3-Min Run' : `Start Puzzle ${puzzleSubMode === 'battle' ? 'Battle' : 'Rush'}`}
                    </button>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const g = safeChess(puzzleFen);
                      const exp = (activePuzzle.solutionSan[puzzleStep] || '').replace(/[+#]/g, '');
                      const mv = g.moves({ verbose: true }).find((m) => m.san.replace(/[+#]/g, '') === exp);
                      if (mv) setPuzzleHintSq({ from: mv.from, to: mv.to });
                    }}
                    className="flex-1 py-2 rounded bg-[#302e2b] hover:bg-[#3d3b37] text-xs font-bold text-[#f7c045] flex items-center justify-center gap-1"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    Hint
                  </button>
                  <button
                    type="button"
                    onClick={() => setPuzzleIdx((i) => i + 1)}
                    className="flex-1 py-2 rounded bg-[#81b64c] text-white text-xs font-extrabold"
                  >
                    Next Puzzle
                  </button>
                </div>
                <p className="text-xs text-[#9c9891]">{activePuzzle.hintText}</p>
              </div>
            </div>
          </div>
        )}

        {/* ================= SECTION 3: LEARN (PATH + CAPTURE CRAZE + !! / ! LAB + 300 LESSONS) ================= */}
        {navSection === 'learn' && (
          <div className="max-w-[1160px] mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap items-center gap-1 bg-[#262421] p-1 rounded-[8px] border border-[#3a3834]">
                <button
                  type="button"
                  onClick={() => setLearnMode('path')}
                  className={`px-3 py-1.5 rounded text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors ${
                    learnMode === 'path'
                      ? 'bg-[#58cc02] text-[#0c2000]'
                      : 'text-[#b5b2ac] hover:text-white'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  Learning Path
                </button>
                <button
                  type="button"
                  onClick={() => setLearnMode('craze')}
                  className={`px-3 py-1.5 rounded text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors ${
                    learnMode === 'craze'
                      ? 'bg-[#e879b9] text-[#230516]'
                      : 'text-[#e879b9] hover:bg-[#e879b9]/15'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  Capture Craze
                </button>
                <button
                  type="button"
                  onClick={() => setLearnMode('brilliant_great')}
                  className={`px-3 py-1.5 rounded text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors ${
                    learnMode === 'brilliant_great'
                      ? 'bg-[#1baca6] text-white'
                      : 'text-[#1baca6] hover:bg-[#1baca6]/15'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  !! / ! Lab
                </button>
                <button
                  type="button"
                  onClick={() => setLearnMode('courses')}
                  className={`px-3 py-1.5 rounded text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors ${
                    learnMode === 'courses'
                      ? 'bg-[#81b64c] text-white'
                      : 'text-[#b5b2ac] hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  300 Courses
                </button>
              </div>
            </div>

            {learnMode === 'path' ? (
              <ChessLearningPath
                progress={pathProgress}
                onProgressChange={updatePathProgress}
                renderChessBoard={(props) => renderChessBoard(props)}
                onSound={(kind) => playChessTone(kind, muted)}
                onIllegalSquare={(sq) => triggerIllegalX(sq)}
                onOpenCaptureCraze={() => setLearnMode('craze')}
                onOpenBrilliantLab={() => setLearnMode('brilliant_great')}
              />
            ) : learnMode === 'craze' ? (
              <CaptureCrazeGame
                lightSq={activeBoardTheme.light}
                darkSq={activeBoardTheme.dark}
                pieceStyle={pieceStyleId}
                onSound={(kind) => playChessTone(kind, muted)}
                onCaptureEarned={(n) =>
                  updatePathProgress((prev) => ({
                    ...prev,
                    todayCrazeCaptures: prev.todayCrazeCaptures + n,
                    xp: prev.xp + 2 * n,
                    todayXp: prev.todayXp + 2 * n,
                  }))
                }
              />
            ) : learnMode === 'brilliant_great' ? (
              <BrilliantGreatTrainer
                renderChessBoard={(props) => renderChessBoard(props)}
                onSound={(kind) => playChessTone(kind, muted)}
                onIllegalSquare={(sq) => triggerIllegalX(sq)}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-5 items-start">
                <div className="flex flex-col items-center space-y-3">
                  <div className="w-full max-w-[560px] bg-[#262421] p-3.5 rounded-[6px] border border-[#3a3834] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-extrabold text-[#5c8bb0]">
                        {activeLesson.courseTitle} · Lesson {activeLesson.number}
                      </div>
                      <div className="text-sm font-black text-white">{activeLesson.title}</div>
                    </div>
                    <span className="text-xs font-mono text-[#81b64c]">{lessonsCompleted.length}/300 Done</span>
                  </div>

                  {renderChessBoard({
                    boardFen: lessonFen,
                    selSq: lessonSelSq,
                    targets: lessonLegal,
                    onSquareClick: handleLessonClick,
                  })}

                  <div className="w-full max-w-[560px] bg-[#262421] p-3.5 rounded-[6px] border border-[#3a3834] space-y-2">
                    <p className="text-xs text-white font-semibold">{activeLesson.instructions}</p>
                    <p className="text-xs text-[#9c9891]">{activeLesson.ruleDetail}</p>
                    {lessonCompletedState && (
                      <div className="flex items-center justify-between pt-2">
                        <span className="text-xs font-extrabold text-[#81b64c]">Lesson Completed!</span>
                        <button
                          type="button"
                          onClick={() => setLessonIdx((i) => Math.min(courseLessons.length - 1, i + 1))}
                          className="px-3.5 py-1.5 rounded bg-[#81b64c] text-white text-xs font-extrabold"
                        >
                          Next Lesson →
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
                  {/* Quick Entry Card for Brilliant & Great Lab */}
                  <button
                    type="button"
                    onClick={() => setLearnMode('brilliant_great')}
                    className="w-full p-3 rounded-[6px] text-left bg-gradient-to-r from-[#1baca6]/20 to-[#5c8bb0]/20 border border-[#1baca6]/50 hover:border-[#1baca6] transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-black text-white">
                        <span className="px-1.5 py-0.5 rounded bg-[#1baca6] text-[10px]">!!</span>
                        <span className="px-1.5 py-0.5 rounded bg-[#5c8bb0] text-[10px]">!</span>
                        <span className="truncate">Find Brilliants &amp; Greats</span>
                      </div>
                      <p className="text-[11px] text-[#c7c4be] truncate">
                        Speed drills, 15-sec radar &amp; 14 pattern triggers
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#1baca6] shrink-0" />
                  </button>

                  <h2 className="text-sm font-black text-white">Courses (300 Interactive Lessons)</h2>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LEARN_COURSES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCourse(c.id);
                          setLessonIdx(0);
                        }}
                        className={`p-2 rounded text-left border text-xs ${
                          selectedCourse === c.id
                            ? 'bg-[#363430] border-[#81b64c] text-white'
                            : 'bg-[#302e2b] border-transparent text-[#b5b2ac]'
                        }`}
                      >
                        <div className="font-bold truncate">{c.title}</div>
                        <div className="text-[10px] text-[#81b64c]">{c.badge}</div>
                      </button>
                    ))}
                  </div>

                  <div className="max-h-[340px] overflow-y-auto space-y-1 pr-1">
                    {courseLessons.map((les, idx) => {
                      const done = lessonsCompleted.includes(les.id);
                      return (
                        <button
                          key={les.id}
                          type="button"
                          onClick={() => setLessonIdx(idx)}
                          className={`w-full text-left px-3 py-2 rounded text-xs flex items-center justify-between ${
                            idx === lessonIdx ? 'bg-[#81b64c] text-white font-bold' : 'bg-[#302e2b] text-[#d6d3cd] hover:bg-[#3a3834]'
                          }`}
                        >
                          <span className="truncate">{idx + 1}. {les.title}</span>
                          {done && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= SECTION 4: TRAIN (EXPLORER, SETUP, ENDGAMES) ================= */}
        {navSection === 'train' && (
          <div className="max-w-[1160px] mx-auto space-y-4">
            <div className="flex items-center gap-1.5 bg-[#262421] p-1 rounded-[6px] border border-[#3a3834] w-fit">
              {([
                { id: 'explorer' as TrainSubMode, label: 'Opening Explorer' },
                { id: 'endgames' as TrainSubMode, label: 'Endgame Drills' },
                { id: 'setup' as TrainSubMode, label: 'Position Setup' },
              ]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTrainSubMode(t.id)}
                  className={`px-3 py-1.5 rounded text-xs font-extrabold ${
                    trainSubMode === t.id ? 'bg-[#81b64c] text-white' : 'text-[#b5b2ac] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_410px] gap-5 items-start">
              <div className="flex flex-col items-center space-y-3">
                {renderChessBoard({
                  boardFen: trainFen,
                  selSq: trainSelSq,
                  targets: trainLegal,
                  evalCp: evaluatePositionCp(safeChess(trainFen)),
                  onSquareClick: (sq) => {
                    const g = safeChess(trainFen);
                    const piece = g.get(sq);
                    if (trainSelSq) {
                      if (trainLegal.includes(sq)) {
                        const mv = g.move({ from: trainSelSq, to: sq, promotion: 'q' });
                        if (mv) {
                          setTrainFen(g.fen());
                          setExplorerHistory((h) => [...h, mv.san]);
                          setTrainSelSq(null);
                          setTrainLegal([]);
                          return;
                        }
                      }
                      if (piece && piece.color === g.turn()) {
                        setTrainSelSq(sq);
                        setTrainLegal(g.moves({ square: sq, verbose: true }).map((m) => m.to));
                        return;
                      }
                      setTrainSelSq(null);
                      setTrainLegal([]);
                      return;
                    }
                    if (piece && piece.color === g.turn()) {
                      setTrainSelSq(sq);
                      setTrainLegal(g.moves({ square: sq, verbose: true }).map((m) => m.to));
                    }
                  },
                })}
                <div className="text-xs font-bold text-[#d6d3cd]">{trainFeedback}</div>
              </div>

              <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
                {trainSubMode === 'explorer' && (
                  <>
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-white">Opening Explorer ({detectOpeningName(explorerHistory)})</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setTrainFen(new Chess().fen());
                          setExplorerHistory([]);
                        }}
                        className="px-2.5 py-1 rounded bg-[#302e2b] text-xs font-bold text-[#81b64c]"
                      >
                        Reset
                      </button>
                    </div>
                    <div className="space-y-2">
                      {(OPENING_EXPLORER_LINES[explorerHistory[0] || 'start'] || OPENING_EXPLORER_LINES.start).map((line) => (
                        <button
                          key={line.san}
                          type="button"
                          onClick={() => {
                            const g = safeChess(trainFen);
                            const mv = g.move(line.san);
                            if (mv) {
                              setTrainFen(g.fen());
                              setExplorerHistory((h) => [...h, mv.san]);
                            }
                          }}
                          className="w-full p-2.5 rounded bg-[#302e2b] hover:bg-[#3a3834] text-left space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-white">
                            <span>{line.san} · {line.name}</span>
                            <span className="font-mono text-[11px] text-[#9c9891]">{(line.games / 1000).toFixed(0)}k games</span>
                          </div>
                          <div className="w-full h-2 rounded overflow-hidden flex text-[9px]">
                            <div style={{ width: `${line.whiteWinPct}%` }} className="bg-[#f0efe9]" />
                            <div style={{ width: `${line.drawPct}%` }} className="bg-[#7b7872]" />
                            <div style={{ width: `${line.blackWinPct}%` }} className="bg-[#1c1a18]" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {trainSubMode === 'endgames' && (
                  <>
                    <h3 className="text-sm font-black text-white">Endgame Practice Drills</h3>
                    <div className="space-y-2">
                      {ENDGAME_DRILLS.map((eg) => (
                        <button
                          key={eg.id}
                          type="button"
                          onClick={() => {
                            setActiveEndgame(eg);
                            setTrainFen(eg.fen);
                            setTrainFeedback(eg.goal);
                          }}
                          className={`w-full text-left p-3 rounded border ${
                            activeEndgame.id === eg.id ? 'bg-[#363430] border-[#81b64c]' : 'bg-[#302e2b] border-transparent'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-white">{eg.title}</div>
                          <div className="text-[11px] text-[#9c9891]">{eg.difficulty} · {eg.hint}</div>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {trainSubMode === 'setup' && (
                  <>
                    <h3 className="text-sm font-black text-white">Custom FEN / Board Setup</h3>
                    <textarea
                      value={customFenInput}
                      onChange={(e) => setCustomFenInput(e.target.value)}
                      rows={3}
                      className="w-full p-2.5 rounded bg-[#302e2b] border border-[#3d3b37] text-xs font-mono text-white"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const test = new Chess(customFenInput.trim());
                            setTrainFen(test.fen());
                            setTrainFeedback('Loaded custom FEN position!');
                          } catch {
                            setTrainFeedback('Invalid FEN string.');
                          }
                        }}
                        className="flex-1 py-2 rounded bg-[#81b64c] text-white text-xs font-extrabold"
                      >
                        Load Position
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const s = new Chess().fen();
                          setCustomFenInput(s);
                          setTrainFen(s);
                        }}
                        className="px-3 py-2 rounded bg-[#302e2b] text-white text-xs font-bold"
                      >
                        Starting Board
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= SECTION 5: WATCH (HISTORY, FAVORITES, REPLAY, COACH REVIEW & STANDALONE ANALYSIS) ================= */}
        {navSection === 'watch' && (
          <div className="max-w-[1160px] mx-auto space-y-4">
            {reviewRecord && reviewAnalysis ? (
              /* ACTIVE REPLAY OR COACH GAME REVIEW */
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_420px] gap-5 items-start">
                <div className="flex flex-col items-center space-y-3">
                  {/* Top Match Header Bar */}
                  <div className="w-full max-w-[560px] flex flex-wrap items-center justify-between gap-2 bg-[#262421] p-3 rounded-[6px] border border-[#3a3834]">
                    <button
                      type="button"
                      onClick={() => setReviewRecord(null)}
                      className="inline-flex items-center gap-1 text-xs font-extrabold text-[#81b64c]"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      All Matches
                    </button>
                    <div className="flex items-center gap-2 bg-[#302e2b] p-1 rounded">
                      <button
                        type="button"
                        onClick={() => setReviewMode('replay')}
                        className={`px-2.5 py-1 rounded text-xs font-bold ${
                          reviewMode === 'replay' ? 'bg-[#5c8bb0] text-white' : 'text-[#b5b2ac]'
                        }`}
                      >
                        Match Replay
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewMode('coach')}
                        className={`px-2.5 py-1 rounded text-xs font-bold ${
                          reviewMode === 'coach' ? 'bg-[#81b64c] text-white' : 'text-[#b5b2ac]'
                        }`}
                      >
                        Coach Game Review
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onShareReview(reviewRecord)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#302e2b] hover:bg-[#3d3b37] text-xs font-bold text-white"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Share
                    </button>
                  </div>

                  {/* Board + Eval Bar + Floating Rank Badge + Green Best Arrow */}
                  {renderChessBoard({
                    boardFen: currentReviewFen,
                    flipped: (reviewRecord.playerSide || 'w') === 'b',
                    selSq: retryState?.selSq || null,
                    targets: retryState?.legal || [],
                    onSquareClick: (sq) => {
                      if (retryState?.active) handleRetryMistakeSquare(sq);
                    },
                    moveHighlight:
                      !retryState?.active && currentReviewPly
                        ? { from: currentReviewPly.from, to: currentReviewPly.to }
                        : null,
                    bestArrow:
                      reviewMode === 'coach' &&
                      currentReviewPly &&
                      (currentReviewPly.rank === 'inaccuracy' ||
                        currentReviewPly.rank === 'mistake' ||
                        currentReviewPly.rank === 'miss' ||
                        currentReviewPly.rank === 'blunder')
                        ? { from: currentReviewPly.bestFrom, to: currentReviewPly.bestTo }
                        : null,
                    badge:
                      reviewMode === 'coach' && !retryState?.active && currentReviewPly
                        ? { sq: currentReviewPly.to, rank: currentReviewPly.rank }
                        : null,
                    evalCp: reviewMode === 'coach' ? reviewEvalCp : undefined,
                  })}

                  {/* Playback Transport Bar */}
                  <div className="w-full max-w-[560px] flex items-center justify-center gap-2 bg-[#262421] p-2.5 rounded-[6px] border border-[#3a3834]">
                    <button type="button" onClick={() => setReviewIdx(-1)} className="p-2 rounded bg-[#302e2b] text-white" title="Start">
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewIdx((i) => Math.max(-1, i - 1))}
                      className="p-2 rounded bg-[#302e2b] text-white"
                      title="Previous Move"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoPlayReview((a) => !a)}
                      className="px-4 py-2 rounded bg-[#81b64c] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      {autoPlayReview ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {autoPlayReview ? 'Pause' : 'Play'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewIdx((i) => Math.min(reviewAnalysis.plies.length - 1, i + 1))}
                      className="p-2 rounded bg-[#302e2b] text-white"
                      title="Next Move"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewIdx(reviewAnalysis.plies.length - 1)}
                      className="p-2 rounded bg-[#302e2b] text-white"
                      title="End"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* RIGHT COLUMN: COACH PANEL + EVAL GRAPH + RANK SUMMARY */}
                <div className="space-y-3">
                  {/* Coach Commentary Card */}
                  {reviewMode === 'coach' ? (
                    <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-10 h-10 rounded-[6px] flex items-center justify-center font-black text-white text-sm"
                            style={{ backgroundColor: selectedCoach.avatarBg }}
                          >
                            {selectedCoach.name.replace('Coach ', '').slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="text-xs font-black text-white">{selectedCoach.name}</div>
                            <div className="text-[11px] text-[#9c9891]">{selectedCoach.title}</div>
                          </div>
                        </div>
                        <select
                          value={selectedCoachId}
                          onChange={(e) => saveChessPrefs({ coachId: e.target.value })}
                          className="px-2 py-1 rounded bg-[#302e2b] border border-[#3d3b37] text-[11px] text-white"
                        >
                          {CHESS_COACHES.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="p-3 rounded-[5px] bg-[#302e2b] border border-[#3d3b37] space-y-1.5">
                        {currentReviewPly ? (
                          <>
                            <div className="flex items-center justify-between">
                              <span
                                className="text-xs font-black"
                                style={{ color: MOVE_RANK_META[currentReviewPly.rank].color }}
                              >
                                {MOVE_RANK_META[currentReviewPly.rank].symbol} {currentReviewPly.san} —{' '}
                                {MOVE_RANK_META[currentReviewPly.rank].label}
                              </span>
                              <span className="text-[11px] font-mono text-[#9c9891]">
                                Best: {currentReviewPly.bestSan}
                              </span>
                            </div>
                            <p className="text-xs text-[#e7e5e0] leading-relaxed">
                              {retryState?.feedback || currentReviewPly.note}
                            </p>
                            {(currentReviewPly.rank === 'inaccuracy' ||
                              currentReviewPly.rank === 'mistake' ||
                              currentReviewPly.rank === 'miss' ||
                              currentReviewPly.rank === 'blunder') && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRetryState({
                                    active: true,
                                    plyIdx: reviewIdx,
                                    selSq: null,
                                    legal: [],
                                    feedback: `Find ${currentReviewPly.bestSan} (or a stronger alternative) on the board!`,
                                  })
                                }
                                className="mt-1 px-3 py-1 rounded bg-[#e6912c] text-white text-[11px] font-extrabold"
                              >
                                Retry Mistake
                              </button>
                            )}
                          </>
                        ) : (
                          <p className="text-xs text-[#c7c3bc]">
                            “{selectedCoach.intro}” Press Next or click any rank below to inspect critical moments!
                          </p>
                        )}
                      </div>

                      {/* Accuracy & Est Rating */}
                      <div className="grid grid-cols-2 gap-2 text-center">
                        <div className="p-2.5 rounded bg-[#302e2b]">
                          <div className="text-[10px] text-[#9c9891] font-bold">Accuracy</div>
                          <div className="text-lg font-black text-white font-mono">
                            {reviewAnalysis.playerAccuracy}%
                          </div>
                        </div>
                        <div className="p-2.5 rounded bg-[#302e2b]">
                          <div className="text-[10px] text-[#9c9891] font-bold">Estimated Rating</div>
                          <div className="text-lg font-black text-[#81b64c] font-mono">
                            {reviewRecord.playerSide === 'b'
                              ? reviewAnalysis.estRatingBlack
                              : reviewAnalysis.estRatingWhite}
                          </div>
                        </div>
                      </div>

                      {/* Clickable SVG Evaluation Graph */}
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold text-[#9c9891]">Evaluation Graph (click a move)</div>
                        <svg viewBox="0 0 300 70" className="w-full h-16 rounded bg-[#1c1a18] border border-[#3d3b37]">
                          <line x1="0" y1="35" x2="300" y2="35" stroke="#3d3b37" strokeWidth="1" />
                          {reviewAnalysis.plies.length > 1 && (
                            <polyline
                              fill="none"
                              stroke="#81b64c"
                              strokeWidth="2"
                              points={reviewAnalysis.plies
                                .map((p, idx) => {
                                  const x = (idx / Math.max(1, reviewAnalysis.plies.length - 1)) * 290 + 5;
                                  const y = 35 - Math.max(-30, Math.min(30, p.evalAfterCp / 25));
                                  return `${x},${y}`;
                                })
                                .join(' ')}
                            />
                          )}
                          {reviewAnalysis.plies.map((p, idx) => {
                            const x = (idx / Math.max(1, reviewAnalysis.plies.length - 1)) * 290 + 5;
                            const y = 35 - Math.max(-30, Math.min(30, p.evalAfterCp / 25));
                            return (
                              <circle
                                key={p.ply}
                                cx={x}
                                cy={y}
                                r={idx === reviewIdx ? 4.5 : 2.5}
                                fill={idx === reviewIdx ? '#ffffff' : MOVE_RANK_META[p.rank].color}
                                className="cursor-pointer"
                                onClick={() => {
                                  setRetryState(null);
                                  setReviewIdx(idx);
                                }}
                              />
                            );
                          })}
                        </svg>
                      </div>

                      {/* Clickable Move Classification Counts (jumps right to first move of that rank!) */}
                      <div className="grid grid-cols-2 gap-1.5">
                        {MOVE_RANK_ORDER.map((rk) => {
                          const meta = MOVE_RANK_META[rk];
                          const pSide = reviewRecord.playerSide || 'w';
                          const cnt =
                            pSide === 'w'
                              ? reviewAnalysis.countsWhite[rk]
                              : reviewAnalysis.countsBlack[rk];
                          return (
                            <button
                              key={rk}
                              type="button"
                              disabled={cnt === 0}
                              onClick={() => openMatchFromHistory(reviewRecord, 'coach', rk)}
                              className="px-2.5 py-1.5 rounded bg-[#302e2b] hover:bg-[#3a3834] disabled:opacity-40 flex items-center justify-between text-xs font-bold"
                            >
                              <span className="flex items-center gap-1.5" style={{ color: meta.color }}>
                                <span
                                  className="w-5 h-5 rounded-full text-white text-[10px] font-black flex items-center justify-center"
                                  style={{ backgroundColor: meta.color }}
                                >
                                  {meta.symbol}
                                </span>
                                {meta.label}
                              </span>
                              <span className="font-mono font-black" style={{ color: meta.color }}>
                                {cnt}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    /* Match Replay Card — Switch to Coach Game Review anytime! */
                    <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
                      <h3 className="text-sm font-black text-white">Match Replay</h3>
                      <p className="text-xs text-[#b5b2ac]">
                        Step through {reviewRecord.opponent} ({reviewRecord.result.toUpperCase()} · {reviewRecord.movesCount} moves).
                      </p>
                      <button
                        type="button"
                        onClick={() => setReviewMode('coach')}
                        className="w-full py-2.5 rounded-[5px] bg-[#81b64c] border-b-[3px] border-[#5c8733] text-white text-xs font-extrabold"
                      >
                        Open Coach Game Review
                      </button>
                    </div>
                  )}

                  {/* Scrollable Move Breakdown */}
                  <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-3 max-h-56 overflow-y-auto space-y-1">
                    {reviewAnalysis.plies.map((p, idx) => (
                      <button
                        key={p.ply}
                        type="button"
                        onClick={() => {
                          setRetryState(null);
                          setReviewIdx(idx);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded flex items-center justify-between text-xs border ${
                          idx === reviewIdx ? 'bg-[#363430] border-[#81b64c]' : 'bg-[#302e2b] border-transparent'
                        }`}
                      >
                        <span className="font-mono font-bold text-white">
                          {Math.ceil(p.ply / 2)}. {p.turn === 'b' ? '...' : ''}
                          {p.san}
                        </span>
                        <span className="font-bold flex items-center gap-1" style={{ color: MOVE_RANK_META[p.rank].color }}>
                          <span>{MOVE_RANK_META[p.rank].symbol}</span>
                          <span>{MOVE_RANK_META[p.rank].label}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* HISTORY (WITH WIN/LOSS SYMBOLS + FAVORITES) & STANDALONE MULTI-PV ANALYSIS */
              <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-5 items-start">
                {/* Match History + Favorites */}
                <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-black text-white flex items-center gap-2">
                      <History className="w-4 h-4 text-[#81b64c]" />
                      Match History ({chessHistory.length})
                    </h2>
                    <div className="flex items-center gap-1 bg-[#302e2b] p-1 rounded">
                      <button
                        type="button"
                        onClick={() => setHistoryFilter('all')}
                        className={`px-2.5 py-1 rounded text-xs font-bold ${
                          historyFilter === 'all' ? 'bg-[#81b64c] text-white' : 'text-[#b5b2ac]'
                        }`}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryFilter('favorites')}
                        className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 ${
                          historyFilter === 'favorites' ? 'bg-rose-500 text-white' : 'text-[#b5b2ac]'
                        }`}
                      >
                        <Heart className="w-3 h-3 fill-current" />
                        Favorites
                      </button>
                    </div>
                  </div>

                  {chessHistory.length === 0 ? (
                    <p className="text-xs text-[#9c9891] py-6 text-center">
                      Play a match to record your game history, favorites, and instant Coach Reviews!
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                      {chessHistory
                        .filter((m) => historyFilter === 'all' || m.favorite)
                        .map((m) => {
                          const badgeSym = m.result === 'win' ? '+' : m.result === 'loss' ? '−' : '=';
                          const badgeColor =
                            m.result === 'win' ? '#81b64c' : m.result === 'loss' ? '#ca3431' : '#9c9891';
                          return (
                            <div
                              key={m.id}
                              onClick={() => openMatchFromHistory(m, 'replay')}
                              className="cursor-pointer p-3 rounded-[5px] bg-[#302e2b] hover:bg-[#383632] border border-[#3d3b37] flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  style={{ backgroundColor: badgeColor }}
                                  className="w-7 h-7 rounded-[4px] flex items-center justify-center font-black text-white text-sm shrink-0"
                                  title={m.result.toUpperCase()}
                                >
                                  {badgeSym}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-white truncate">
                                    vs {m.opponent} {m.botElo ? `(${m.botElo})` : ''}
                                  </div>
                                  <div className="text-[11px] font-mono text-[#9c9891] truncate">
                                    {m.opening || 'Game'} · {m.movesCount} moves · {m.accuracy}% Acc · ELO {m.eloAfter}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => toggleMatchFavorite(m.id, e)}
                                  className={`p-1.5 rounded ${
                                    m.favorite ? 'text-rose-400' : 'text-[#9c9891] hover:text-white'
                                  }`}
                                  title="Favorite match"
                                >
                                  <Heart className={`w-4 h-4 ${m.favorite ? 'fill-current' : ''}`} />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openMatchFromHistory(m, 'coach');
                                  }}
                                  className="px-2.5 py-1.5 rounded bg-[#81b64c] text-white text-[11px] font-extrabold"
                                >
                                  Review
                                </button>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>

                {/* Standalone Multi-PV Engine Analysis */}
                <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-[#1baca6]" />
                      Standalone Analysis (Top 3 Lines)
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setAnalysisGameFen(new Chess().fen());
                        setAnalysisSans([]);
                      }}
                      className="px-2.5 py-1 rounded bg-[#302e2b] text-xs font-bold text-[#81b64c]"
                    >
                      Reset
                    </button>
                  </div>

                  {renderChessBoard({
                    boardFen: analysisGameFen,
                    selSq: analysisSelSq,
                    targets: analysisLegal,
                    evalCp: analysisTopLines[0]?.evalCp ?? 0,
                    bestArrow: analysisTopLines[0]
                      ? { from: analysisTopLines[0].from, to: analysisTopLines[0].to }
                      : null,
                    onSquareClick: (sq) => {
                      const g = safeChess(analysisGameFen);
                      const piece = g.get(sq);
                      if (analysisSelSq) {
                        if (analysisLegal.includes(sq)) {
                          const mv = g.move({ from: analysisSelSq, to: sq, promotion: 'q' });
                          if (mv) {
                            setAnalysisGameFen(g.fen());
                            setAnalysisSans((s) => [...s, mv.san]);
                            setAnalysisSelSq(null);
                            setAnalysisLegal([]);
                            return;
                          }
                        }
                        if (piece && piece.color === g.turn()) {
                          setAnalysisSelSq(sq);
                          setAnalysisLegal(g.moves({ square: sq, verbose: true }).map((m) => m.to));
                          return;
                        }
                        setAnalysisSelSq(null);
                        setAnalysisLegal([]);
                        return;
                      }
                      if (piece && piece.color === g.turn()) {
                        setAnalysisSelSq(sq);
                        setAnalysisLegal(g.moves({ square: sq, verbose: true }).map((m) => m.to));
                      }
                    },
                  })}

                  <div className="space-y-1">
                    {analysisTopLines.map((ln, idx) => (
                      <div key={idx} className="px-2.5 py-1.5 rounded bg-[#302e2b] flex items-center justify-between text-xs font-mono">
                        <span className="text-[#81b64c] font-bold">
                          {(ln.evalCp / 100 >= 0 ? '+' : '') + (ln.evalCp / 100).toFixed(2)}
                        </span>
                        <span className="text-white">{ln.pv.join(' ')}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pgnImportText}
                      onChange={(e) => setPgnImportText(e.target.value)}
                      placeholder="Paste PGN or FEN to analyze..."
                      className="flex-1 px-2.5 py-1.5 rounded bg-[#302e2b] border border-[#3d3b37] text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setAnalysisImportError('');
                        const raw = pgnImportText.trim();
                        if (!raw) return;
                        try {
                          const g = new Chess(raw);
                          setAnalysisGameFen(g.fen());
                          setAnalysisSans([]);
                        } catch {
                          try {
                            const g2 = new Chess();
                            g2.loadPgn(raw);
                            setAnalysisGameFen(g2.fen());
                            setAnalysisSans(g2.history());
                          } catch {
                            setAnalysisImportError('Invalid PGN or FEN.');
                          }
                        }
                      }}
                      className="px-3 py-1.5 rounded bg-[#5c8bb0] text-white text-xs font-bold"
                    >
                      Load
                    </button>
                  </div>
                  {analysisImportError && <div className="text-xs text-rose-400">{analysisImportError}</div>}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= SECTION 6: COMMUNITY (MATCHES SCREENSHOT 174952!) ================= */}
        {navSection === 'community' && (
          <div className="max-w-[1100px] mx-auto space-y-5">
            <div className="flex items-center gap-2.5">
              <Users className="w-6 h-6 text-[#e6912c]" />
              <h2 className="text-xl font-black text-white">Community</h2>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold text-[#d6d3cd]">Connect</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setNavSection('play');
                    setPlaySubMode('friends');
                  }}
                  className="text-left rounded-[6px] overflow-hidden bg-[#262421] border border-[#3a3834] hover:border-[#81b64c] transition-colors"
                >
                  <div className="h-24 bg-[#e8d5b7] flex items-center justify-center">
                    <Users className="w-10 h-10 text-[#3d3b37]" />
                  </div>
                  <div className="p-3">
                    <div className="text-sm font-extrabold text-white">Friends</div>
                    <div className="text-xs text-[#9c9891]">Challenge friends & wager coins</div>
                  </div>
                </button>
                <div className="rounded-[6px] overflow-hidden bg-[#262421] border border-[#3a3834]">
                  <div className="h-24 bg-[#3d6b35] flex items-center justify-center">
                    <Shield className="w-10 h-10 text-[#d9f99d]" />
                  </div>
                  <div className="p-3">
                    <div className="text-sm font-extrabold text-white">Clubs</div>
                    <div className="text-xs text-[#9c9891]">Eclipze Tactics Club · Active</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNavSection('awards');
                  }}
                  className="text-left rounded-[6px] overflow-hidden bg-[#262421] border border-[#3a3834] hover:border-[#81b64c]"
                >
                  <div className="h-24 bg-[#2c5282] flex items-center justify-center">
                    <Award className="w-10 h-10 text-[#90cdf4]" />
                  </div>
                  <div className="p-3">
                    <div className="text-sm font-extrabold text-white">Leagues & Awards</div>
                    <div className="text-xs text-[#9c9891]">Stone League · View 18 Badges</div>
                  </div>
                </button>
                <div className="rounded-[6px] overflow-hidden bg-[#262421] border border-[#3a3834]">
                  <div className="h-24 bg-[#3d5a80] flex items-center justify-center">
                    <Lightbulb className="w-10 h-10 text-[#e0fbfc]" />
                  </div>
                  <div className="p-3">
                    <div className="text-sm font-extrabold text-white">20 Coaches Active</div>
                    <div className="text-xs text-[#9c9891]">Switch coach anytime in Review</div>
                  </div>
                </div>
              </div>
            </div>

            {/* 20 Interactive Coaches Showcase */}
            <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white">All 20 Chess.go Coaches (100% Free)</h3>
                <span className="text-xs text-[#81b64c] font-bold">Active: {selectedCoach.name}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {CHESS_COACHES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => saveChessPrefs({ coachId: c.id })}
                    className={`p-3 rounded-[5px] text-left border flex items-center gap-2.5 ${
                      selectedCoachId === c.id
                        ? 'bg-[#363430] border-[#81b64c]'
                        : 'bg-[#302e2b] border-transparent hover:border-[#4b4843]'
                    }`}
                  >
                    <div
                      className="w-9 h-9 rounded-[5px] flex items-center justify-center font-black text-white text-xs shrink-0"
                      style={{ backgroundColor: c.avatarBg }}
                    >
                      {c.name.replace('Coach ', '').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">{c.name}</div>
                      <div className="text-[10px] text-[#9c9891] truncate">{c.title}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= SECTION 7: OTHER TOOLS (VISION, ELO CALC, RULES, GLOSSARY) ================= */}
        {navSection === 'other' && (
          <div className="max-w-[1100px] mx-auto space-y-4">
            <div className="flex items-center gap-1.5 bg-[#262421] p-1 rounded-[6px] border border-[#3a3834] w-fit">
              {([
                { id: 'vision' as OtherSubMode, label: 'Vision Coordinate Trainer' },
                { id: 'calculator' as OtherSubMode, label: 'ELO Performance Calc' },
                { id: 'rules' as OtherSubMode, label: 'Rules of Chess' },
                { id: 'glossary' as OtherSubMode, label: 'Chess Terms' },
              ]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOtherSubMode(t.id)}
                  className={`px-3 py-1.5 rounded text-xs font-extrabold ${
                    otherSubMode === t.id ? 'bg-[#81b64c] text-white' : 'text-[#b5b2ac] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {otherSubMode === 'vision' && (
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5 items-start">
                <div className="flex flex-col items-center space-y-3">
                  <div className="w-full max-w-[560px] p-4 rounded-[6px] bg-[#262421] border border-[#3a3834] flex items-center justify-between">
                    <span className="text-sm font-black text-white">
                      Click Square: <span className="text-2xl text-[#81b64c] font-mono ml-2">{visionTarget}</span>
                    </span>
                    <span className="text-xs font-mono text-[#f7c045]">
                      Score: {visionScore} · Best: {guest.visionBest} · {visionTimeLeft}s
                    </span>
                  </div>
                  {renderChessBoard({
                    boardFen: '8/8/8/8/8/8/8/8 w - - 0 1',
                    onSquareClick: (sq) => {
                      if (!visionActive) return;
                      if (sq === visionTarget) {
                        const nextScore = visionScore + 1;
                        setVisionScore(nextScore);
                        if (nextScore > guest.visionBest) updateGuest({ visionBest: nextScore });
                        playChessTone('move', muted);
                        const nextSq = `${FILES[Math.floor(Math.random() * 8)]}${RANKS[Math.floor(Math.random() * 8)]}` as Square;
                        setVisionTarget(nextSq);
                      } else {
                        triggerIllegalX(sq);
                      }
                    },
                  })}
                </div>
                <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
                  <h3 className="text-sm font-black text-white">Coordinate Vision Trainer</h3>
                  <p className="text-xs text-[#9c9891]">
                    Click as many named algebraic squares as you can in 30 seconds to build instant board vision.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setVisionScore(0);
                      setVisionTimeLeft(30);
                      setVisionActive(true);
                    }}
                    className="w-full py-2.5 rounded bg-[#81b64c] text-white text-xs font-extrabold"
                  >
                    {visionActive ? 'Restart 30s Sprint' : 'Start Vision Sprint'}
                  </button>
                </div>
              </div>
            )}

            {otherSubMode === 'calculator' && (
              <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-5 max-w-lg space-y-4">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-[#81b64c]" />
                  ELO & Accuracy Performance Simulator
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div>
                    <label className="text-[#9c9891] font-bold">Your ELO: {calcPlayerElo}</label>
                    <input type="range" min="200" max="2800" value={calcPlayerElo} onChange={(e) => setCalcPlayerElo(Number(e.target.value))} className="w-full accent-[#81b64c]" />
                  </div>
                  <div>
                    <label className="text-[#9c9891] font-bold">Opponent ELO: {calcOppElo}</label>
                    <input type="range" min="250" max="3250" value={calcOppElo} onChange={(e) => setCalcOppElo(Number(e.target.value))} className="w-full accent-[#81b64c]" />
                  </div>
                  <div>
                    <label className="text-[#9c9891] font-bold">Match Accuracy: {calcAcc}%</label>
                    <input type="range" min="25" max="99" value={calcAcc} onChange={(e) => setCalcAcc(Number(e.target.value))} className="w-full accent-[#81b64c]" />
                  </div>
                </div>
                <div className="p-3 rounded bg-[#302e2b] font-mono text-xs space-y-1">
                  <div>Win Delta: <span className="text-[#81b64c] font-bold">+{Math.max(2, Math.round(32 * (1 - 1 / (1 + Math.pow(10, (calcOppElo - calcPlayerElo) / 400))) + (calcAcc - 68) / 8))}</span></div>
                  <div>Loss Delta: <span className="text-rose-400 font-bold">{Math.min(-1, Math.round(32 * (0 - 1 / (1 + Math.pow(10, (calcOppElo - calcPlayerElo) / 400))) + (calcAcc - 68) / 8))}</span></div>
                </div>
              </div>
            )}

            {otherSubMode === 'rules' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {CHESS_RULES_GUIDE.map((r) => (
                  <div key={r.title} className="p-4 rounded-[6px] bg-[#262421] border border-[#3a3834] space-y-1.5">
                    <h4 className="text-sm font-black text-white">{r.title}</h4>
                    <p className="text-xs text-[#c7c3bc] leading-relaxed">{r.summary}</p>
                  </div>
                ))}
              </div>
            )}

            {otherSubMode === 'glossary' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CHESS_TERMS_GLOSSARY.map((g) => (
                  <div key={g.term} className="p-4 rounded-[6px] bg-[#262421] border border-[#3a3834] space-y-1">
                    <div className="text-sm font-black text-[#81b64c]">{g.term}</div>
                    <p className="text-xs text-[#c7c3bc]">{g.meaning}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= SECTION 8: AWARDS, LEAGUE, FLAIR & BRILLIANT MILESTONE TITLES ================= */}
        {navSection === 'awards' && (
          <div className="max-w-[1100px] mx-auto space-y-5">
            {/* Profile, League & Theme Summary (Matches Screenshot 175000!) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-[6px] bg-[#262421] border border-[#3a3834] space-y-2">
                <div className="flex items-center gap-2 text-sm font-black text-white">
                  <Flame className="w-5 h-5 text-[#5c8bb0]" />
                  <span>{Math.max(1, chessHistory.length > 0 ? 3 : 1)} Day Streak</span>
                </div>
                <div className="flex items-center gap-2 text-sm font-black text-white">
                  <Trophy className="w-5 h-5 text-[#9c9891]" />
                  <div>
                    <div>Stone League</div>
                    <div className="text-xs font-normal text-[#9c9891]">You are ranked #7</div>
                  </div>
                </div>
              </div>

              {/* Simultaneous Awards + Flair Preview */}
              <div className="p-4 rounded-[6px] bg-[#262421] border border-[#3a3834] space-y-2">
                <div className="text-xs font-bold text-[#9c9891]">Simultaneous Showcase Badges ({earnedAwardsList.length}/{CHESS_AWARDS_CATALOG.length})</div>
                <div className="flex flex-wrap items-center gap-2">
                  {earnedAwardsList.length === 0 ? (
                    <span className="text-xs text-[#b5b2ac]">Win your first game or play a Brilliant (!!) move to unlock badges!</span>
                  ) : (
                    earnedAwardsList.map((aw) => (
                      <div key={aw.id} title={`${aw.title}: ${aw.desc}`}>
                        <AwardBadgeSvg award={aw} size={34} />
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Flair Picker */}
              <div className="p-4 rounded-[6px] bg-[#262421] border border-[#3a3834] space-y-2">
                <div className="text-xs font-bold text-[#9c9891]">Profile Flair</div>
                <div className="flex flex-wrap gap-1.5">
                  {CHESS_FLAIRS.map((fl) => (
                    <button
                      key={fl.id}
                      type="button"
                      onClick={() => saveChessPrefs({}, { chessFlair: fl.id })}
                      className={`px-2.5 py-1 rounded text-xs font-bold border ${
                        selectedFlairId === fl.id
                          ? 'bg-[#363430] border-[#81b64c] text-white'
                          : 'bg-[#302e2b] border-transparent text-[#b5b2ac]'
                      }`}
                    >
                      <span style={{ color: fl.color }}>{fl.symbol}</span> {fl.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Editable Brilliant Milestone Names */}
            <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#1baca6]" />
                  Custom Brilliant Milestone Titles (Total Brilliants: {lifetimeBrilliants})
                </h3>
                <span className="text-xs text-[#1baca6] font-bold">
                  Active Title: {activeBrilliantTitle || 'Unlock at 1 Brilliant'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                {(['1', '5', '10', '25', '50'] as const).map((tier) => (
                  <div key={tier} className="p-2.5 rounded bg-[#302e2b] space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-[#1baca6]">{tier} Brilliant{tier === '1' ? '' : 's'}</span>
                      {lifetimeBrilliants >= Number(tier) && <Check className="w-3.5 h-3.5 text-[#81b64c]" />}
                    </div>
                    <input
                      type="text"
                      value={brilliantTitles[tier] || ''}
                      onChange={(e) => {
                        const next = { ...brilliantTitles, [tier]: e.target.value.slice(0, 24) };
                        saveChessPrefs({}, { chessBrilliantTitles: next });
                      }}
                      className="w-full px-2 py-1 rounded bg-[#262421] border border-[#3d3b37] text-xs text-white"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Full Chess.com Awards Grid */}
            <div className="rounded-[6px] bg-[#262421] border border-[#3a3834] p-4 space-y-3">
              <h3 className="text-sm font-black text-white">All Chess.go Awards & Badges</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CHESS_AWARDS_CATALOG.map((aw) => {
                  const earned = earnedAwardIds.includes(aw.id);
                  return (
                    <div
                      key={aw.id}
                      className={`p-3 rounded-[5px] border flex items-center gap-3 ${
                        earned ? 'bg-[#302e2b] border-[#81b64c]/60' : 'bg-[#2a2825] border-[#3a3834]'
                      }`}
                    >
                      <AwardBadgeSvg award={aw} earned={earned} size={46} />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                          <span className="truncate">{aw.title}</span>
                          {earned && <Check className="w-3.5 h-3.5 text-[#81b64c] shrink-0" />}
                        </div>
                        <div className="text-[11px] text-[#9c9891]">{aw.desc}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ================= POST-GAME SUMMARY MODAL (DISMISSABLE X + CLICKABLE RANK BOXES!) ================= */}
      {postGameModalOpen && matchFinished && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[440px] rounded-[8px] bg-[#262421] border border-[#3d3b37] p-5 space-y-4 relative shadow-2xl">
            <button
              type="button"
              onClick={() => setPostGameModalOpen(false)}
              className="absolute top-3 right-3 text-[#9c9891] hover:text-white"
              aria-label="Close summary"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-1">
              <div
                className="text-xl font-black"
                style={{
                  color:
                    matchFinished.result === 'win'
                      ? '#81b64c'
                      : matchFinished.result === 'loss'
                      ? '#ca3431'
                      : '#d6d3cd',
                }}
              >
                {matchFinished.result === 'win' ? 'Victory!' : matchFinished.result === 'loss' ? 'Game Over' : 'Draw'}
              </div>
              <div className="text-xs text-[#b5b2ac]">
                {matchFinished.reason} · ELO{' '}
                <strong className="text-white font-mono">
                  {matchFinished.eloAfter} ({matchFinished.eloDelta >= 0 ? `+${matchFinished.eloDelta}` : matchFinished.eloDelta})
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="p-2.5 rounded bg-[#302e2b]">
                <div className="text-[11px] text-[#9c9891] font-bold">Your Accuracy</div>
                <div className="text-xl font-black text-white font-mono">{matchFinished.analysis.playerAccuracy}%</div>
              </div>
              <div className="p-2.5 rounded bg-[#302e2b]">
                <div className="text-[11px] text-[#9c9891] font-bold">Est. Game Rating</div>
                <div className="text-xl font-black text-[#81b64c] font-mono">
                  {playerSide === 'b' ? matchFinished.analysis.estRatingBlack : matchFinished.analysis.estRatingWhite}
                </div>
              </div>
            </div>

            {/* Clickable Classification Boxes: [Symbol] [Label] [Number in same color!] */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#9c9891] text-center">
                Click any move classification to jump straight to that moment in Review
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {MOVE_RANK_ORDER.map((rk) => {
                  const meta = MOVE_RANK_META[rk];
                  const counts =
                    playerSide === 'b'
                      ? matchFinished.analysis.countsBlack
                      : matchFinished.analysis.countsWhite;
                  const count = counts[rk];
                  return (
                    <button
                      key={rk}
                      type="button"
                      disabled={count === 0}
                      onClick={() => openPostGameRankInReview(rk)}
                      className="px-2.5 py-1.5 rounded-[5px] bg-[#302e2b] hover:bg-[#3a3834] disabled:opacity-35 flex items-center justify-between text-xs font-extrabold transition-transform active:scale-95"
                    >
                      <span className="flex items-center gap-2" style={{ color: meta.color }}>
                        <span
                          className="w-5 h-5 rounded-full text-white text-[10px] font-black flex items-center justify-center shrink-0"
                          style={{ backgroundColor: meta.color }}
                        >
                          {meta.symbol}
                        </span>
                        <span>{meta.label}</span>
                      </span>
                      <span className="font-mono text-sm font-black" style={{ color: meta.color }}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (matchFinished.matchRecord) openMatchFromHistory(matchFinished.matchRecord, 'coach');
                  else openPostGameRankInReview('best');
                }}
                className="flex-1 py-2.5 rounded-[6px] bg-[#81b64c] border-b-[3px] border-[#5c8733] hover:bg-[#95c95e] text-white text-xs font-extrabold"
              >
                Full Coach Review
              </button>
              <button
                type="button"
                onClick={() => startNewPlayMatch()}
                className="px-4 py-2.5 rounded-[6px] bg-[#302e2b] hover:bg-[#3d3b37] text-white text-xs font-bold"
              >
                Rematch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= STARTING ELO ONE-TIME MODAL ================= */}
      {eloModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[380px] rounded-[8px] bg-[#262421] border border-[#3d3b37] p-5 space-y-4 relative shadow-2xl">
            <button
              type="button"
              onClick={() => setEloModalOpen(false)}
              className="absolute top-3 right-3 text-[#9c9891] hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h3 className="text-lg font-black text-white">Starting ELO Level</h3>
              <p className="text-xs text-[#9c9891] mt-1">
                {startingEloLocked
                  ? 'Your starting level is permanently locked. Your ELO now updates automatically after every match based on accuracy & results!'
                  : 'Choose your starting ELO tier once before playing your first rated match.'}
              </p>
            </div>
            {eloMsg && <div className="text-xs font-bold text-[#f7c045]">{eloMsg}</div>}
            <div className="space-y-2">
              {([
                { elo: 400 as const, name: 'New to Chess', desc: 'Learning the pieces & basics (400)' },
                { elo: 800 as const, name: 'Beginner', desc: 'Spotting forks & pins (800)' },
                { elo: 1200 as const, name: 'Intermediate', desc: 'Solid openings & tactics (1200)' },
                { elo: 1600 as const, name: 'Advanced', desc: 'Strong strategy & calculation (1600)' },
              ]).map((lvl) => (
                <button
                  key={lvl.elo}
                  type="button"
                  disabled={startingEloLocked}
                  onClick={() => handleSelectStartingElo(lvl.elo)}
                  className="w-full text-left p-3 rounded-[6px] bg-[#302e2b] hover:bg-[#3a3834] disabled:opacity-45 border border-transparent hover:border-[#81b64c] flex items-center justify-between"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{lvl.name}</div>
                    <div className="text-xs text-[#9c9891]">{lvl.desc}</div>
                  </div>
                  <span className="font-mono text-sm font-black text-[#81b64c]">{lvl.elo}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= SETTINGS & CHESS.COM VISUAL THEME MODAL ================= */}
      {settingsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[440px] rounded-[8px] bg-[#262421] border border-[#3d3b37] p-5 space-y-4 relative shadow-2xl max-h-[88vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(false)}
              className="absolute top-3 right-3 text-[#9c9891] hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-black text-white">Chess.go Board & Animation Settings</h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[#9c9891] font-bold">Board Theme</label>
                <div className="grid grid-cols-2 gap-1.5 mt-1">
                  {CHESS_BOARD_THEMES.map((bt) => (
                    <button
                      key={bt.id}
                      type="button"
                      onClick={() => saveChessPrefs({ boardTheme: bt.id })}
                      className={`p-2 rounded flex items-center gap-2 border ${
                        boardThemeId === bt.id ? 'bg-[#363430] border-[#81b64c] text-white' : 'bg-[#302e2b] border-transparent text-[#c7c3bc]'
                      }`}
                    >
                      <span className="w-5 h-5 rounded grid grid-cols-2 overflow-hidden shrink-0">
                        <span style={{ backgroundColor: bt.light }} />
                        <span style={{ backgroundColor: bt.dark }} />
                        <span style={{ backgroundColor: bt.dark }} />
                        <span style={{ backgroundColor: bt.light }} />
                      </span>
                      <span className="truncate font-bold">{bt.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[#9c9891] font-bold">Piece Set</label>
                  <select
                    value={pieceStyleId}
                    onChange={(e) => saveChessPrefs({ pieceStyle: e.target.value as ChessPieceStyleId })}
                    className="w-full mt-1 px-2.5 py-2 rounded bg-[#302e2b] border border-[#3d3b37] text-white"
                  >
                    {CHESS_PIECE_STYLES.map((ps) => (
                      <option key={ps.id} value={ps.id}>{ps.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[#9c9891] font-bold">Animation Type / Speed</label>
                  <select
                    value={animSpeedId}
                    onChange={(e) => saveChessPrefs({ animSpeed: e.target.value as ChessAnimSpeedId })}
                    className="w-full mt-1 px-2.5 py-2 rounded bg-[#302e2b] border border-[#3d3b37] text-white"
                  >
                    {CHESS_ANIM_SPEEDS.map((sp) => (
                      <option key={sp.id} value={sp.id}>{sp.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="p-2.5 rounded bg-[#302e2b] flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-white">Confirm Move</span>
                  <input
                    type="checkbox"
                    checked={confirmMovePref}
                    onChange={(e) => saveChessPrefs({ confirmMove: e.target.checked })}
                    className="accent-[#81b64c]"
                  />
                </label>
                <label className="p-2.5 rounded bg-[#302e2b] flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-white">Live !! Alert</span>
                  <input
                    type="checkbox"
                    checked={brilliantAlertPref}
                    onChange={(e) => saveChessPrefs({ brilliantAlert: e.target.checked })}
                    className="accent-[#1baca6]"
                  />
                </label>
              </div>

              <label className="p-2.5 rounded bg-[#302e2b] flex items-center justify-between cursor-pointer">
                <span className="font-bold text-white">Show Legal Move Dots</span>
                <input
                  type="checkbox"
                  checked={showLegalDots}
                  onChange={(e) => setShowLegalDots(e.target.checked)}
                  className="accent-[#81b64c]"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
