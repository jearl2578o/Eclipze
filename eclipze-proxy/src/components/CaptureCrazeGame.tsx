import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Square } from 'chess.js';
import { ChessComNeoPiece, ChessPieceStyleId } from './ChessPieceModel';
import {
  ArrowDown,
  ArrowUp,
  Flame,
  Heart,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';

type PieceType = 'p' | 'n' | 'b' | 'r' | 'q';
type Side = 'w' | 'b';
type GameMode = 'mini_match' | 'frenzy' | 'survival';
type HeroChoice = PieceType | 'mix';
type CoachMood = 'idle' | 'happy' | 'excited' | 'oops';

interface BoardPiece {
  id: string;
  sq: Square;
  side: Side;
  type: PieceType;
  golden?: boolean;
}

interface FloatingPop {
  id: string;
  sq: Square;
  text: string;
  color: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
const HIGH_SCORE_KEY = 'eclipze_capture_craze_hs_v2';

const PIECE_VALUE: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

const PIECE_NAMES: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
};

function sqToRC(sq: Square): [number, number] {
  return [8 - Number(sq[1]), sq.charCodeAt(0) - 97];
}

function rcToSq(r: number, c: number): Square {
  return `${FILES[c]}${RANKS[r]}` as Square;
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function getPseudoMoves(piece: BoardPiece, pieces: BoardPiece[]): Square[] {
  const [r, c] = sqToRC(piece.sq);
  const bySq = new Map<string, BoardPiece>();
  for (const p of pieces) bySq.set(p.sq, p);
  const out: Square[] = [];

  const slide = (dirs: Array<[number, number]>) => {
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const sq = rcToSq(nr, nc);
        const occ = bySq.get(sq);
        if (!occ) {
          out.push(sq);
        } else {
          if (occ.side !== piece.side) out.push(sq);
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  };

  if (piece.type === 'r') slide([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  if (piece.type === 'b') slide([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
  if (piece.type === 'q') slide([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]);
  if (piece.type === 'n') {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      if (inBounds(r + dr, c + dc)) {
        const sq = rcToSq(r + dr, c + dc);
        const occ = bySq.get(sq);
        if (!occ || occ.side !== piece.side) out.push(sq);
      }
    }
  }
  if (piece.type === 'p') {
    const dir = piece.side === 'w' ? -1 : 1;
    if (inBounds(r + dir, c) && !bySq.has(rcToSq(r + dir, c))) {
      out.push(rcToSq(r + dir, c));
    }
    for (const dc of [-1, 1]) {
      if (inBounds(r + dir, c + dc)) {
        const sq = rcToSq(r + dir, c + dc);
        const occ = bySq.get(sq);
        if (occ && occ.side !== piece.side) out.push(sq);
      }
    }
  }
  return out;
}

function getAllAttackedSquares(pieces: BoardPiece[], attackerSide: Side): Set<string> {
  const attacked = new Set<string>();
  for (const p of pieces) {
    if (p.side !== attackerSide) continue;
    if (p.type === 'p') {
      const [r, c] = sqToRC(p.sq);
      const dir = p.side === 'w' ? -1 : 1;
      for (const dc of [-1, 1]) {
        if (inBounds(r + dir, c + dc)) attacked.add(rcToSq(r + dir, c + dc));
      }
    } else {
      for (const sq of getPseudoMoves(p, pieces)) attacked.add(sq);
    }
  }
  return attacked;
}

function speakLine(text: string, enabled: boolean) {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.08;
    u.pitch = 1.0;
    u.volume = 0.7;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

const MiniCoachAvatar: React.FC<{ mood: CoachMood }> = ({ mood }) => {
  const isHappy = mood === 'happy' || mood === 'excited';
  const isOops = mood === 'oops';
  return (
    <div
      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border-2 transition-transform duration-200 ${
        mood === 'excited' ? 'scale-110 -rotate-3' : isOops ? 'rotate-2' : ''
      }`}
      style={{
        backgroundColor: '#e879b920',
        borderColor: isOops ? '#ff4b4b' : isHappy ? '#58cc02' : '#e879b9',
      }}
    >
      <svg viewBox="0 0 48 48" className="w-10 h-10">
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
        <path d="M17 29.5 Q24 26.5 31 29.5 Q27 32 24 29.8 Q21 32 17 29.5 Z" fill="#3a3029" />
        {isOops && <circle cx="24" cy="33" r="2" fill="#ff4b4b" />}
        {isHappy && <path d="M20.5 32 Q24 36 27.5 32" stroke="#c04b4b" strokeWidth="2" fill="none" strokeLinecap="round" />}
      </svg>
    </div>
  );
};

interface CaptureCrazeGameProps {
  lightSq: string;
  darkSq: string;
  pieceStyle: ChessPieceStyleId;
  onSound: (kind: 'move' | 'capture' | 'check' | 'castle' | 'brilliant' | 'illegal' | 'gameover') => void;
  onCaptureEarned?: (count: number) => void;
  onMiniMatchComplete?: (netPoints: number, stars: number) => void;
}

export const CaptureCrazeGame: React.FC<CaptureCrazeGameProps> = ({
  lightSq,
  darkSq,
  pieceStyle,
  onSound,
  onCaptureEarned,
  onMiniMatchComplete,
}) => {
  const [mode, setMode] = useState<GameMode>('mini_match');
  const [heroChoice, setHeroChoice] = useState<HeroChoice>('mix');
  const [showDanger, setShowDanger] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [pieces, setPieces] = useState<BoardPiece[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [lastLostSq, setLastLostSq] = useState<Square | null>(null);

  // Scoring
  const [gainedPts, setGainedPts] = useState(0);
  const [lostPts, setLostPts] = useState(0);
  const [soloScore, setSoloScore] = useState(0);
  const [captures, setCaptures] = useState(0);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(3);
  const [timeLeft, setTimeLeft] = useState(90);
  const [coachText, setCoachText] = useState('Gain as many points of material as you can.');
  const [coachMood, setCoachMood] = useState<CoachMood>('idle');
  const [pops, setPops] = useState<FloatingPop[]>([]);
  const [shake, setShake] = useState(false);
  const [highScore, setHighScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(HIGH_SCORE_KEY)) || 0;
    } catch {
      return 0;
    }
  });

  const idCounter = useRef(1);
  const aiTimerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const nextId = (prefix: string) => `${prefix}-${idCounter.current++}`;

  const clearAiTimer = () => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
  };

  useEffect(() => clearAiTimer, []);

  const pushPop = (sq: Square, text: string, color: string) => {
    const id = nextId('pop');
    setPops((prev) => [...prev.slice(-6), { id, sq, text, color }]);
    window.setTimeout(() => {
      setPops((prev) => prev.filter((p) => p.id !== id));
    }, 950);
  };

  const say = (text: string, mood: CoachMood) => {
    setCoachText(text);
    setCoachMood(mood);
    speakLine(text, voiceOn);
  };

  // Spawn a Black piece on a safe random square (trying to keep 3-5 enemies on the board!)
  const spawnEnemy = useCallback((curr: BoardPiece[], allowQueen = false): BoardPiece[] => {
    const occ = new Set(curr.map((p) => p.sq));
    const empties: Square[] = [];
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = rcToSq(r, c);
        if (!occ.has(sq)) empties.push(sq);
      }
    }
    if (empties.length === 0) return curr;
    const sq = empties[Math.floor(Math.random() * empties.length)];
    const pool: PieceType[] = allowQueen
      ? ['p', 'n', 'n', 'b', 'b', 'r', 'q']
      : ['p', 'n', 'n', 'b', 'b', 'r'];
    const type = pool[Math.floor(Math.random() * pool.length)];
    return [...curr, { id: nextId('b'), sq, side: 'b', type }];
  }, []);

  // Ensure White always has at least their Queen so the match never deadlocks!
  const ensureWhiteSquad = useCallback((curr: BoardPiece[]): BoardPiece[] => {
    const white = curr.filter((p) => p.side === 'w');
    if (white.length > 0) return curr;
    const occ = new Set(curr.map((p) => p.sq));
    const fallbackSquares: Square[] = ['d1', 'c1', 'e1', 'd2', 'c2', 'e2', 'b1', 'f1'];
    const free = fallbackSquares.find((s) => !occ.has(s)) || 'd1';
    return [...curr, { id: nextId('w'), sq: free, side: 'w', type: 'q' }];
  }, []);

  const netPoints = Math.max(0, gainedPts - lostPts);
  const rawNet = gainedPts - lostPts;
  const stars = netPoints >= 30 ? 3 : netPoints >= 18 ? 2 : netPoints >= 8 ? 1 : 0;

  const finishGame = useCallback(
    (finalGained: number, finalLost: number, finalSolo: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearAiTimer();
      setPlaying(false);
      setGameOver(true);
      setAiThinking(false);
      onSound('gameover');

      const scoreToSave = mode === 'mini_match' ? Math.max(0, finalGained - finalLost) : finalSolo;
      if (scoreToSave > highScore) {
        setHighScore(scoreToSave);
        try {
          localStorage.setItem(HIGH_SCORE_KEY, String(scoreToSave));
        } catch {
          // ignore
        }
      }
      if (mode === 'mini_match') {
        const net = Math.max(0, finalGained - finalLost);
        const st = net >= 30 ? 3 : net >= 18 ? 2 : net >= 8 ? 1 : 0;
        onMiniMatchComplete?.(net, st);
      }
    },
    [highScore, mode, onMiniMatchComplete, onSound]
  );

  // Start Mini Match (exact Duolingo: Queen + Rook vs spawning Black pieces, 1:30 clock!)
  const startMiniMatch = () => {
    clearAiTimer();
    finishedRef.current = false;
    const initial: BoardPiece[] = [
      { id: nextId('w'), sq: 'c3', side: 'w', type: 'q' },
      { id: nextId('w'), sq: 'f4', side: 'w', type: 'r' },
      { id: nextId('b'), sq: 'c6', side: 'b', type: 'n' },
      { id: nextId('b'), sq: 'f6', side: 'b', type: 'n' },
    ];
    setPieces(initial);
    setSelectedId(null);
    setLastMove(null);
    setLastLostSq(null);
    setGainedPts(0);
    setLostPts(0);
    setSoloScore(0);
    setCaptures(0);
    setCombo(0);
    setTimeLeft(90);
    setPops([]);
    setAiThinking(false);
    setGameOver(false);
    setPlaying(true);
    say('Gain as many points of material as you can.', 'idle');
    onSound('move');
  };

  // Start Solo Frenzy / Survival
  const startSolo = () => {
    clearAiTimer();
    finishedRef.current = false;
    const startType: PieceType = heroChoice === 'mix' ? 'q' : heroChoice;
    const startSq: Square = startType === 'p' ? 'd2' : 'd4';
    const wPiece: BoardPiece = { id: nextId('w'), sq: startSq, side: 'w', type: startType };
    let board: BoardPiece[] = [wPiece];
    for (let i = 0; i < 3; i++) {
      board = spawnEnemy(board, false);
    }
    setPieces(board);
    setSelectedId(wPiece.id);
    setLastMove(null);
    setLastLostSq(null);
    setGainedPts(0);
    setLostPts(0);
    setSoloScore(0);
    setCaptures(0);
    setCombo(0);
    setLives(3);
    setTimeLeft(60);
    setPops([]);
    setAiThinking(false);
    setGameOver(false);
    setPlaying(true);
    say('Chain captures fast and avoid guarded squares!', 'idle');
    onSound('move');
  };

  const handleStart = () => {
    if (mode === 'mini_match') startMiniMatch();
    else startSolo();
  };

  // Countdown timer
  const latestScoresRef = useRef({ gainedPts: 0, lostPts: 0, soloScore: 0 });
  latestScoresRef.current = { gainedPts, lostPts, soloScore };

  useEffect(() => {
    if (!playing || mode === 'survival') return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 0.1) {
          const s = latestScoresRef.current;
          finishGame(s.gainedPts, s.lostPts, s.soloScore);
          return 0;
        }
        return Number((t - 0.1).toFixed(1));
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [playing, mode, finishGame]);

  const selectedPiece = useMemo(
    () => pieces.find((p) => p.id === selectedId) || null,
    [pieces, selectedId]
  );

  const legalMoves = useMemo(() => {
    if (!playing || !selectedPiece || aiThinking) return [] as Square[];
    return getPseudoMoves(selectedPiece, pieces);
  }, [playing, selectedPiece, pieces, aiThinking]);

  const dangerSquares = useMemo(() => {
    return getAllAttackedSquares(pieces, 'b');
  }, [pieces]);

  // Execute Mini-Match AI Turn: capture hanging White pieces OR spawn new Black reinforcements!
  const runMiniMatchAiTurn = (afterPlayerPieces: BoardPiece[]) => {
    setAiThinking(true);
    aiTimerRef.current = window.setTimeout(() => {
      if (finishedRef.current) return;
      let board = [...afterPlayerPieces];

      // 1) Look for any Black piece that can capture a White piece!
      let bestCap: { attacker: BoardPiece; target: BoardPiece; val: number } | null = null;
      for (const b of board.filter((p) => p.side === 'b')) {
        const moves = getPseudoMoves(b, board);
        for (const sq of moves) {
          const victim = board.find((p) => p.side === 'w' && p.sq === sq);
          if (victim) {
            const val = PIECE_VALUE[victim.type];
            if (!bestCap || val > bestCap.val) {
              bestCap = { attacker: b, target: victim, val };
            }
          }
        }
      }

      if (bestCap) {
        const lostVal = bestCap.val;
        const victimSq = bestCap.target.sq;
        board = board
          .filter((p) => p.id !== bestCap!.target.id)
          .map((p) => (p.id === bestCap!.attacker.id ? { ...p, sq: victimSq } : p));

        setLostPts((l) => l + lostVal);
        setLastMove({ from: bestCap.attacker.sq, to: victimSq });
        setLastLostSq(victimSq);
        window.setTimeout(() => setLastLostSq(null), 700);
        setShake(true);
        window.setTimeout(() => setShake(false), 300);
        pushPop(victimSq, `-${lostVal}`, '#ff4b4b');
        onSound('illegal');
        say(lostVal >= 5 ? 'Ha!' : 'Gotcha.', 'excited');

        // Keep at least 1 White piece alive (auto-respawn Queen if wiped!)
        const hadWhite = board.some((p) => p.side === 'w');
        board = ensureWhiteSquad(board);
        if (!hadWhite) {
          pushPop(board.find((p) => p.side === 'w')!.sq, 'FRESH QUEEN!', '#1baca6');
        }
        // Keep a healthy supply of enemies
        if (board.filter((p) => p.side === 'b').length < 3) {
          board = spawnEnemy(board, true);
        }
      } else {
        // Spawn a new enemy piece if board isn't crowded
        const blackCount = board.filter((p) => p.side === 'b').length;
        if (blackCount < 5) {
          board = spawnEnemy(board, true);
        } else {
          // Gently nudge a random enemy piece to keep things dynamic
          const blacks = board.filter((p) => p.side === 'b');
          const mover = blacks[Math.floor(Math.random() * blacks.length)];
          const moves = getPseudoMoves(mover, board).filter((sq) => !board.some((p) => p.sq === sq));
          if (moves.length > 0) {
            const to = moves[Math.floor(Math.random() * moves.length)];
            board = board.map((p) => (p.id === mover.id ? { ...p, sq: to } : p));
            setLastMove({ from: mover.sq, to });
          }
        }
      }

      // Ensure White always has >= 2 pieces (respawn a fresh Rook if down to 1 for extra fun!)
      if (board.filter((p) => p.side === 'w').length < 2 && Math.random() < 0.35) {
        const occ = new Set(board.map((p) => p.sq));
        const respawnSq = (['b2', 'g2', 'a1', 'h1', 'e2', 'd2'] as Square[]).find((s) => !occ.has(s));
        if (respawnSq) {
          board.push({ id: nextId('w'), sq: respawnSq, side: 'w', type: 'r' });
        }
      }

      setPieces(board);
      setAiThinking(false);
    }, 340);
  };

  const handleSquareClick = (sq: Square) => {
    if (!playing || gameOver || aiThinking) return;
    const clickedPiece = pieces.find((p) => p.sq === sq);

    // Selecting / switching your White piece
    if (clickedPiece && clickedPiece.side === 'w') {
      setSelectedId(clickedPiece.id);
      return;
    }

    if (!selectedPiece) return;
    if (!legalMoves.includes(sq)) {
      onSound('illegal');
      return;
    }

    const victim = clickedPiece && clickedPiece.side === 'b' ? clickedPiece : null;
    const hitDanger = dangerSquares.has(sq);

    if (mode === 'mini_match') {
      let nextBoard = pieces
        .filter((p) => (victim ? p.id !== victim.id : true))
        .map((p) => (p.id === selectedPiece.id ? { ...p, sq } : p));

      setLastMove({ from: selectedPiece.sq, to: sq });
      setSelectedId(selectedPiece.id);

      if (victim) {
        const pts = PIECE_VALUE[victim.type];
        setGainedPts((g) => g + pts);
        setCaptures((c) => c + 1);
        onCaptureEarned?.(1);
        pushPop(sq, `+${pts}`, '#58cc02');
        onSound(pts >= 5 ? 'check' : 'capture');

        const lines = [
          `My ${PIECE_NAMES[victim.type]}!`,
          'Great capture.',
          'Nice capture!',
          `${PIECE_NAMES[victim.type][0].toUpperCase()}${PIECE_NAMES[victim.type].slice(1)} down!`,
        ];
        say(lines[Math.floor(Math.random() * lines.length)], 'oops');

        // Spawn fresh reinforcement right away so action stays constant
        if (nextBoard.filter((p) => p.side === 'b').length < 4) {
          nextBoard = spawnEnemy(nextBoard, true);
        }
      } else {
        onSound('move');
        say('Decent.', 'idle');
      }

      setPieces(nextBoard);
      runMiniMatchAiTurn(nextBoard);
      return;
    }

    // ---- SOLO FRENZY / SURVIVAL MODE ----
    if (hitDanger && !victim) {
      onSound('illegal');
      setCombo(0);
      setShake(true);
      window.setTimeout(() => setShake(false), 300);
      pushPop(sq, 'HIT!', '#ff4b4b');
      if (mode === 'survival') {
        setLives((l) => {
          if (l <= 1) {
            finishGame(gainedPts, lostPts, soloScore);
            return 0;
          }
          return l - 1;
        });
      } else {
        setTimeLeft((t) => Math.max(0, t - 3));
      }
      return;
    }

    let nextType = selectedPiece.type;
    let nextBoard = pieces
      .filter((p) => (victim ? p.id !== victim.id : true))
      .map((p) => (p.id === selectedPiece.id ? { ...p, sq } : p));

    setLastMove({ from: selectedPiece.sq, to: sq });

    if (victim) {
      const nextCombo = combo + 1;
      const mult = Math.min(5, 1 + Math.floor(nextCombo / 3));
      const pts = PIECE_VALUE[victim.type] * 30 * mult;
      setCombo(nextCombo);
      setCaptures((c) => c + 1);
      setSoloScore((s) => s + pts);
      setGainedPts((g) => g + PIECE_VALUE[victim.type]);
      onCaptureEarned?.(1);
      if (mode === 'frenzy') setTimeLeft((t) => Math.min(99, t + 1.1));
      pushPop(sq, `+${pts}`, victim.golden ? '#f7c045' : '#58cc02');
      onSound(mult >= 3 ? 'check' : 'capture');
      say(nextCombo >= 5 ? `${nextCombo} in a row!` : 'Great capture.', 'excited');

      if (heroChoice === 'mix' && (captures + 1) % 5 === 0) {
        const pool: PieceType[] = (['r', 'b', 'n', 'q'] as PieceType[]).filter((t) => t !== selectedPiece.type);
        nextType = pool[Math.floor(Math.random() * pool.length)];
        nextBoard = nextBoard.map((p) => (p.id === selectedPiece.id ? { ...p, type: nextType } : p));
        pushPop(sq, `${PIECE_NAMES[nextType].toUpperCase()}!`, '#e879b9');
      }
      while (nextBoard.filter((p) => p.side === 'b').length < 3) {
        nextBoard = spawnEnemy(nextBoard, true);
      }
    } else {
      onSound('move');
    }

    setPieces(nextBoard);
  };

  const fmtTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5 items-start">
      {/* Left: Duolingo Capture Craze Board */}
      <div className="flex flex-col items-center space-y-3">
        {/* Top HUD matching Duolingo Video #2 (Timer + Green Up-Arrow POINTS!) */}
        <div className="w-full max-w-[540px] rounded-[14px] bg-[#131f24] border border-[#2a3940] px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {mode === 'survival' ? (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-[10px] bg-[#1e2c33] border border-[#32434c]">
                {[0, 1, 2].map((i) => (
                  <Heart
                    key={i}
                    className={`w-4 h-4 ${i < lives ? 'fill-[#ff4b4b] text-[#ff4b4b]' : 'text-[#3d5059]'}`}
                  />
                ))}
              </div>
            ) : (
              <div
                className={`px-3 py-1 rounded-[10px] font-mono text-sm font-black inline-flex items-center gap-1.5 border ${
                  timeLeft <= 10 && playing
                    ? 'bg-[#ff4b4b]/20 border-[#ff4b4b] text-[#ff4b4b] animate-pulse'
                    : 'bg-[#1e2c33] border-[#32434c] text-white'
                }`}
              >
                <Timer className="w-4 h-4 text-[#8da2ac]" />
                {fmtTime(timeLeft)}
              </div>
            )}
          </div>

          {mode === 'mini_match' ? (
            <div
              className={`px-3.5 py-1 rounded-[10px] border inline-flex items-center gap-1.5 font-black text-sm ${
                rawNet >= 0
                  ? 'bg-[#202f18] border-[#58cc02]/50 text-[#58cc02]'
                  : 'bg-[#361b1b] border-[#ff4b4b]/50 text-[#ff4b4b]'
              }`}
            >
              {rawNet >= 0 ? <ArrowUp className="w-4 h-4 stroke-[3]" /> : <ArrowDown className="w-4 h-4 stroke-[3]" />}
              {rawNet} POINTS
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="text-sm font-black text-[#f7c045] font-mono">{soloScore} pts</div>
              <div className="text-xs font-black text-[#e6912c] inline-flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" /> {combo}x
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setVoiceOn((v) => !v)}
            aria-label="Toggle coach voice"
            className={`p-1.5 rounded-[8px] border ${
              voiceOn ? 'bg-[#1baca6]/20 border-[#1baca6] text-[#1baca6]' : 'bg-[#1e2c33] border-[#32434c] text-[#8da2ac]'
            }`}
          >
            {voiceOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>

        {/* Live Coach Bubble */}
        <div className="w-full max-w-[540px] flex items-center gap-3 px-1">
          <MiniCoachAvatar mood={coachMood} />
          <div className="flex-1 rounded-[14px] bg-[#1e2c33] border-2 border-[#32434c] px-4 py-2.5 text-sm font-bold text-white leading-snug">
            {coachText}
          </div>
        </div>

        {/* Board */}
        <div
          className={`relative w-full max-w-[540px] aspect-square rounded-[10px] overflow-hidden border-2 border-[#2a3940] shadow-2xl select-none transition-transform ${
            shake ? 'translate-x-1' : ''
          }`}
        >
          <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
            {RANKS.map((rank, rIdx) =>
              FILES.map((file, fIdx) => {
                const sq = `${file}${rank}` as Square;
                const isLight = (rIdx + fIdx) % 2 === 0;
                const piece = pieces.find((p) => p.sq === sq);
                const isSel = piece && piece.id === selectedId;
                const isLegal = legalMoves.includes(sq);
                const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
                const isLost = lastLostSq === sq;
                const isDanger = showDanger && dangerSquares.has(sq) && piece?.side !== 'b';

                return (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => handleSquareClick(sq)}
                    className="relative w-full h-full flex items-center justify-center focus:outline-none group"
                    style={{ backgroundColor: isLight ? lightSq : darkSq }}
                  >
                    {isLast && <div className="absolute inset-0 bg-[#f6f669]/30 pointer-events-none" />}
                    {isSel && <div className="absolute inset-0 bg-[#58cc02]/35 ring-2 ring-inset ring-[#58cc02] pointer-events-none" />}
                    {isLost && <div className="absolute inset-0 bg-[#ff4b4b]/60 pointer-events-none animate-pulse" />}
                    {isDanger && <div className="absolute inset-0 bg-[#ff4b4b]/25 ring-1 ring-inset ring-[#ff4b4b]/50 pointer-events-none" />}

                    {isLegal && !piece && (
                      <div className="w-[26%] h-[26%] rounded-full bg-black/28 pointer-events-none z-10" />
                    )}
                    {isLegal && piece?.side === 'b' && (
                      <div className="absolute inset-1 rounded-full ring-4 ring-[#58cc02]/90 pointer-events-none z-10" />
                    )}

                    {piece && (
                      <div className={`w-[86%] h-[86%] z-10 transition-transform duration-150 ${isSel ? 'scale-105' : 'group-hover:scale-105'}`}>
                        <ChessComNeoPiece code={`${piece.side}${piece.type}`} pieceStyle={pieceStyle} />
                      </div>
                    )}

                    {pops
                      .filter((p) => p.sq === sq)
                      .map((p) => (
                        <div
                          key={p.id}
                          className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-black/90 font-black text-xs z-30 pointer-events-none shadow-lg animate-bounce"
                          style={{ color: p.color }}
                        >
                          {p.text}
                        </div>
                      ))}
                  </button>
                );
              })
            )}
          </div>

          {/* Start / Mini Match Complete Overlay */}
          {(!playing || gameOver) && (
            <div className="absolute inset-0 bg-[#131f24]/88 backdrop-blur-[2px] flex items-center justify-center p-5 z-30">
              {gameOver ? (
                <div className="bg-[#1e2c33] border-2 border-[#32434c] rounded-[16px] p-6 max-w-[360px] w-full text-center space-y-4 shadow-2xl">
                  <div className="text-xl font-black text-[#f7c045]">
                    {mode === 'mini_match' ? 'Mini match complete!' : 'Run Complete!'}
                  </div>

                  {/* Circular 3-Star Progress Ring (matching Duolingo video #2 09:08!) */}
                  {mode === 'mini_match' ? (
                    <div className="flex flex-col items-center gap-2">
                      <div className="relative w-28 h-28 flex items-center justify-center">
                        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                          <circle cx="50" cy="50" r="42" stroke="#2a3940" strokeWidth="9" fill="none" />
                          <circle
                            cx="50"
                            cy="50"
                            r="42"
                            stroke="#f7c045"
                            strokeWidth="9"
                            fill="none"
                            strokeLinecap="round"
                            strokeDasharray={`${Math.min(100, (netPoints / 30) * 100) * 2.64} 264`}
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-[10px] font-black uppercase text-[#8da2ac]">Points</span>
                          <span className="text-3xl font-black text-white leading-none">{netPoints}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {[1, 2, 3].map((idx) => (
                          <Star
                            key={idx}
                            className={`w-7 h-7 transition-transform ${
                              idx <= stars
                                ? 'fill-[#f7c045] text-[#f7c045] scale-110'
                                : 'fill-[#2a3940] text-[#3d5059]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="text-4xl font-black text-white font-mono">{soloScore} pts</div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-[12px] bg-[#131f24] border-2 border-[#f7c045]/50 p-2.5">
                      <div className="text-[10px] font-black uppercase text-[#f7c045]">Total XP</div>
                      <div className="text-lg font-black text-white">+{captures * 2 + (stars * 5)}</div>
                    </div>
                    <div className="rounded-[12px] bg-[#131f24] border-2 border-[#58cc02]/50 p-2.5">
                      <div className="text-[10px] font-black uppercase text-[#58cc02]">Gained</div>
                      <div className="text-lg font-black text-[#58cc02]">↑ {gainedPts}</div>
                    </div>
                    <div className="rounded-[12px] bg-[#131f24] border-2 border-[#ff4b4b]/50 p-2.5">
                      <div className="text-[10px] font-black uppercase text-[#ff4b4b]">Lost</div>
                      <div className="text-lg font-black text-[#ff4b4b]">↓ {lostPts}</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleStart}
                    className="w-full py-3 rounded-[12px] bg-[#58cc02] hover:bg-[#4db800] text-[#0c2000] font-black text-sm uppercase tracking-wide shadow-[0_4px_0_#3f9600] active:translate-y-0.5 inline-flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" /> Play Again
                  </button>
                </div>
              ) : (
                <div className="bg-[#1e2c33] border-2 border-[#32434c] rounded-[16px] p-6 max-w-[360px] w-full text-center space-y-4 shadow-2xl">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e879b9]/20 text-[#e879b9] text-[11px] font-black uppercase">
                    <Sparkles className="w-3.5 h-3.5" /> Capture Craze
                  </div>
                  <h3 className="text-xl font-black text-white">
                    {mode === 'mini_match' ? 'Mini Match: Capture Craze' : 'Solo Capture Frenzy'}
                  </h3>
                  <p className="text-xs text-[#b5c4cc] leading-relaxed">
                    {mode === 'mini_match'
                      ? 'No kings! Command your Queen & Rook for 1:30. Capture spawning Black pieces for points — but watch out, Coach fights back and takes your hanging pieces!'
                      : 'Chain fast captures with one hero piece and dodge red danger squares!'}
                  </p>
                  <button
                    type="button"
                    onClick={handleStart}
                    className="w-full py-3.5 rounded-[12px] bg-[#58cc02] hover:bg-[#4db800] text-[#0c2000] font-black text-sm uppercase tracking-wide shadow-[0_4px_0_#3f9600] active:translate-y-0.5 inline-flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-[#0c2000]" />
                    {mode === 'mini_match' ? 'Start Mini Match' : 'Start Frenzy'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Panel: Mode Switcher, Danger Vision & Scoring */}
      <div className="rounded-[14px] bg-[#1e2528] border border-[#323e44] p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-black text-white">Capture Craze</h3>
            <p className="text-[11px] text-[#8da2ac]">Build fast material &amp; threat vision</p>
          </div>
          <div className="px-2.5 py-1 rounded bg-[#262f34] border border-[#f7c045]/40 inline-flex items-center gap-1 text-xs font-black text-[#f7c045] font-mono">
            <Trophy className="w-3.5 h-3.5" /> {highScore}
          </div>
        </div>

        {/* Mode Selector */}
        <div className="space-y-1.5">
          {([
            { id: 'mini_match' as GameMode, label: 'Mini Match (1:30 vs Coach)', sub: 'Exact Duo rules: Q+R vs spawning pieces', icon: Sparkles, color: '#e879b9' },
            { id: 'frenzy' as GameMode, label: 'Solo Frenzy (60s)', sub: 'One hero piece, combo multipliers', icon: Zap, color: '#1baca6' },
            { id: 'survival' as GameMode, label: '3-Life Survival', sub: 'No clock — dodge danger zones!', icon: Heart, color: '#e6912c' },
          ]).map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  clearAiTimer();
                  setMode(m.id);
                  setPlaying(false);
                  setGameOver(false);
                }}
                className={`w-full p-2.5 rounded-[10px] border text-left flex items-center gap-2.5 transition-colors ${
                  active ? 'bg-[#26353c] border-[#58cc02] text-white' : 'bg-[#262f34] border-transparent text-[#9eb2bc] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" style={{ color: m.color }} />
                <div>
                  <div className="text-xs font-black">{m.label}</div>
                  <div className="text-[10px] text-[#8da2ac]">{m.sub}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Piece picker shown only in Solo modes */}
        {mode !== 'mini_match' && (
          <div className="space-y-2">
            <div className="text-[11px] font-black uppercase text-[#8da2ac]">Hero Piece</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['mix', 'q', 'r', 'b', 'n', 'p'] as HeroChoice[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setHeroChoice(c)}
                  className={`py-1.5 px-2 rounded-[8px] border text-[11px] font-black ${
                    heroChoice === c ? 'bg-[#26353c] border-[#1baca6] text-white' : 'bg-[#262f34] border-transparent text-[#9eb2bc]'
                  }`}
                >
                  {c === 'mix' ? 'Mix!' : PIECE_NAMES[c].toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Danger Zone Toggle */}
        <button
          type="button"
          onClick={() => setShowDanger((v) => !v)}
          className={`w-full p-2.5 rounded-[10px] border flex items-center justify-between text-xs font-bold ${
            showDanger ? 'bg-[#ff4b4b]/15 border-[#ff4b4b]/50 text-white' : 'bg-[#262f34] border-[#323e44] text-[#9eb2bc]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#ff4b4b]" /> Show Danger Squares
          </span>
          <span className="text-[10px] font-black uppercase">{showDanger ? 'ON' : 'OFF'}</span>
        </button>

        {/* Material Values */}
        <div className="rounded-[10px] bg-[#131f24] border border-[#2a3940] p-3 space-y-1.5 text-[11px]">
          <div className="font-black text-white">Material Points</div>
          <div className="flex justify-between text-[#b5c4cc]">
            <span>Pawn / Knight / Bishop</span>
            <span className="font-mono text-[#58cc02]">+1 / +3 / +3</span>
          </div>
          <div className="flex justify-between text-[#b5c4cc]">
            <span>Rook / Queen</span>
            <span className="font-mono text-[#58cc02]">+5 / +9</span>
          </div>
          <div className="flex justify-between text-[#b5c4cc]">
            <span>3-Star Target (Mini Match)</span>
            <span className="font-mono text-[#f7c045]">30+ pts</span>
          </div>
        </div>

        {playing && (
          <button
            type="button"
            onClick={handleStart}
            className="w-full py-2.5 rounded-[10px] bg-[#262f34] hover:bg-[#323e44] border border-[#3d5059] text-xs font-black text-white inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Restart Match
          </button>
        )}
      </div>
    </div>
  );
};
