import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Move, Square } from 'chess.js';
import {
  Award,
  Clock,
  FastForward,
  Flag,
  Pause,
  Play,
  RotateCcw,
  Share2,
  SkipBack,
  SkipForward,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { ChessMatchRecord, FriendSummary, UserAccount } from '../types/proxy';
import { ChessComNeoPiece } from './ChessPieceModel';

interface ChessCasinoPanelProps {
  user: UserAccount | null;
  token: string | null;
  friends: FriendSummary[];
  onUserUpdate: (u: UserAccount) => void;
  onShareReview: (record: ChessMatchRecord) => void;
  onChallengeFriend: (friendUsername: string, wager: number) => void;
  onOpenAuth: () => void;
}

function safeCreateChess(fenStr?: string): Chess {
  if (!fenStr) return new Chess();
  try {
    return new Chess(fenStr);
  } catch {
    return new Chess();
  }
}

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

function evaluatePositionCp(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -10000 : 10000;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      let val = PIECE_VALUES[sq.type] || 0;
      // Central control bonus
      if ((r === 3 || r === 4) && (c === 3 || c === 4)) val += 22;
      else if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 10;
      score += sq.color === 'w' ? val : -val;
    }
  }
  return score;
}

function chooseBotMove(chess: Chess, difficulty: 'novice' | 'club' | 'master'): Move | null {
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;

  if (difficulty === 'novice') {
    const captures = moves.filter((m) => m.captured || chess.isCheck());
    if (captures.length > 0 && Math.random() < 0.55) {
      return captures[Math.floor(Math.random() * captures.length)];
    }
    return moves[Math.floor(Math.random() * moves.length)];
  }

  // Club / Master: 2-ply minimax search (White maximizing, Black minimizing)
  const depth = difficulty === 'master' ? 2 : 1;
  const isWhiteTurn = chess.turn() === 'w';
  let bestMove = moves[0];
  let bestScore = isWhiteTurn ? -Infinity : Infinity;

  function minimax(game: Chess, d: number, maximizing: boolean, alpha: number, beta: number): number {
    if (d === 0 || game.isGameOver()) {
      return evaluatePositionCp(game);
    }
    const legal = game.moves({ verbose: true });
    // Order captures first for speed
    legal.sort((a, b) => (b.captured ? 1 : 0) - (a.captured ? 1 : 0));
    if (maximizing) {
      let maxEval = -Infinity;
      for (const mv of legal.slice(0, 28)) {
        game.move(mv);
        const ev = minimax(game, d - 1, false, alpha, beta);
        game.undo();
        if (ev > maxEval) maxEval = ev;
        if (ev > alpha) alpha = ev;
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const mv of legal.slice(0, 28)) {
        game.move(mv);
        const ev = minimax(game, d - 1, true, alpha, beta);
        game.undo();
        if (ev < minEval) minEval = ev;
        if (ev < beta) beta = ev;
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  for (const mv of moves) {
    chess.move(mv);
    const sc = minimax(chess, depth, !isWhiteTurn, -Infinity, Infinity) + (Math.random() * 8 - 4);
    chess.undo();
    if (isWhiteTurn ? sc > bestScore : sc < bestScore) {
      bestScore = sc;
      bestMove = mv;
    }
  }
  return bestMove;
}

type MoveQuality = 'Best' | 'Excellent' | 'Good' | 'Inaccuracy' | 'Mistake' | 'Blunder';

interface AnalyzedPly {
  ply: number;
  san: string;
  fen: string;
  from: string;
  to: string;
  turn: 'w' | 'b';
  evalAfterCp: number;
  swingCp: number;
  quality: MoveQuality;
  isHighlight: boolean;
  note: string;
}

function analyzeGamePgn(pgn: string): { plies: AnalyzedPly[]; whiteAccuracy: number } {
  const sim = new Chess();
  try {
    sim.loadPgn(pgn);
  } catch {
    return { plies: [], whiteAccuracy: 75 };
  }
  const verboseMoves = sim.history({ verbose: true });
  const replay = new Chess();
  const plies: AnalyzedPly[] = [];
  let accuracySum = 0;
  let whiteMoves = 0;

  let prevCp = evaluatePositionCp(replay);
  for (let i = 0; i < verboseMoves.length; i++) {
    const mv = verboseMoves[i];
    const mover = mv.color;

    // Sample top alternative for White's move quality baseline
    let bestPossibleCp = prevCp;
    const legal = replay.moves({ verbose: true }).slice(0, 18);
    if (mover === 'w') {
      bestPossibleCp = -Infinity;
      for (const cand of legal) {
        replay.move(cand);
        const ev = evaluatePositionCp(replay);
        replay.undo();
        if (ev > bestPossibleCp) bestPossibleCp = ev;
      }
    } else {
      bestPossibleCp = Infinity;
      for (const cand of legal) {
        replay.move(cand);
        const ev = evaluatePositionCp(replay);
        replay.undo();
        if (ev < bestPossibleCp) bestPossibleCp = ev;
      }
    }

    replay.move(mv);
    const afterCp = evaluatePositionCp(replay);
    const lossCp =
      mover === 'w' ? Math.max(0, bestPossibleCp - afterCp) : Math.max(0, afterCp - bestPossibleCp);

    let quality: MoveQuality = 'Good';
    let note = 'Solid developing move.';
    if (lossCp <= 15) {
      quality = 'Best';
      note = mv.captured ? `Clinical capture (${mv.san})!` : 'Top engine choice.';
    } else if (lossCp <= 45) {
      quality = 'Excellent';
      note = 'Maintains strong pressure.';
    } else if (lossCp <= 95) {
      quality = 'Good';
      note = 'Playable continuation.';
    } else if (lossCp <= 190) {
      quality = 'Inaccuracy';
      note = `Missed a sharper continuation (${Math.round(lossCp / 100)} pawn edge).`;
    } else if (lossCp <= 340) {
      quality = 'Mistake';
      note = 'Conceded significant advantage.';
    } else {
      quality = 'Blunder';
      note = 'Critical material/tactical oversight!';
    }

    const isHighlight =
      quality === 'Inaccuracy' ||
      quality === 'Mistake' ||
      quality === 'Blunder' ||
      Boolean(mv.captured) ||
      mv.san.includes('#') ||
      mv.san.includes('+');

    if (mover === 'w') {
      whiteMoves++;
      const moveAcc = Math.max(15, 100 - Math.min(85, lossCp * 0.18));
      accuracySum += moveAcc;
    }

    plies.push({
      ply: i + 1,
      san: mv.san,
      fen: replay.fen(),
      from: mv.from,
      to: mv.to,
      turn: mover,
      evalAfterCp: afterCp,
      swingCp: Math.round(lossCp),
      quality,
      isHighlight,
      note,
    });
    prevCp = afterCp;
  }

  return {
    plies,
    whiteAccuracy: whiteMoves > 0 ? Math.round(accuracySum / whiteMoves) : 80,
  };
}

const QUALITY_BADGES: Record<MoveQuality, string> = {
  Best: 'bg-emerald-500/20 text-emerald-500 border-emerald-500/30',
  Excellent: 'bg-teal-500/20 text-teal-400 border-teal-500/30',
  Good: 'bg-sky-500/20 text-sky-400 border-sky-500/30',
  Inaccuracy: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  Mistake: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  Blunder: 'bg-rose-500/20 text-rose-500 border-rose-500/40',
};

export const ChessCasinoPanel: React.FC<ChessCasinoPanelProps> = ({
  user,
  token,
  friends,
  onUserUpdate,
  onShareReview,
  onChallengeFriend,
  onOpenAuth,
}) => {
  const [chess, setChess] = useState<Chess>(() => new Chess());
  const [fen, setFen] = useState(chess.fen());
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<Square[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square; captured?: boolean; promotion?: string } | null>(null);
  const [promotionPending, setPromotionPending] = useState<{ from: Square; to: Square } | null>(null);

  const [difficulty, setDifficulty] = useState<'novice' | 'club' | 'master'>('club');
  const [wager, setWager] = useState<number>(25); // 0 = Free, else >= 10

  useEffect(() => {
    const avail = user?.coins ?? 0;
    if (wager > 0 && user && wager > avail) {
      setWager(avail >= 10 ? 10 : 0);
    }
  }, [user?.coins, wager]);
  const [matchActive, setMatchActive] = useState(false);
  const [whiteSec, setWhiteSec] = useState(600); // 10:00 rapid clock
  const [blackSec, setBlackSec] = useState(600);
  const [statusBanner, setStatusBanner] = useState('Choose a coin wager (or Free) and start a 10:00 Rapid match!');
  const [lastMatch, setLastMatch] = useState<ChessMatchRecord | null>(null);
  const [eloDeltaBanner, setEloDeltaBanner] = useState<number | null>(null);

  // Review Mode State (Duolingo / Chess.com speed-up + highlight pause)
  const [reviewingRecord, setReviewingRecord] = useState<ChessMatchRecord | null>(null);
  const [reviewPlies, setReviewPlies] = useState<AnalyzedPly[]>([]);
  const [reviewIdx, setReviewIdx] = useState<number>(-1);
  const [autoReviewPlaying, setAutoReviewPlaying] = useState(false);
  const autoTimerRef = useRef<number | null>(null);

  const opponentEloMap = { novice: 850, club: 1200, master: 1650 };

  const settleMatch = async (result: 'win' | 'loss' | 'draw', gameInstance: Chess, customMsg: string) => {
    setMatchActive(false);
    setStatusBanner(customMsg);
    const pgn = gameInstance.pgn();
    const { whiteAccuracy } = analyzeGamePgn(pgn);
    const localRecord: ChessMatchRecord = {
      id: `ch-${Date.now()}`,
      opponent: `Eclipze ${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} Bot`,
      result,
      wager,
      eloBefore: user?.elo || 1200,
      eloAfter: user?.elo || 1200,
      pgn,
      movesCount: gameInstance.history().length,
      accuracy: whiteAccuracy,
      at: Date.now(),
    };

    if (token) {
      try {
        const res = await fetch('/api/chess/finish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            opponent: localRecord.opponent,
            opponentElo: opponentEloMap[difficulty],
            result,
            wager,
            pgn,
            movesCount: localRecord.movesCount,
            accuracy: whiteAccuracy,
          }),
        });
        const data = await res.json();
        if (res.ok && data.user) {
          onUserUpdate(data.user);
          if (typeof data.eloDelta === 'number') setEloDeltaBanner(data.eloDelta);
          if (data.matchEntry) {
            setLastMatch(data.matchEntry);
            return;
          }
        }
      } catch {}
    }
    setLastMatch(localRecord);
  };

  // 10-minute Rapid Clock countdown
  useEffect(() => {
    if (!matchActive) return;
    const id = window.setInterval(() => {
      if (chess.turn() === 'w') {
        setWhiteSec((s) => {
          if (s <= 1) {
            settleMatch('loss', chess, 'Time expired on your 10:00 clock — Black wins!');
            return 0;
          }
          return s - 1;
        });
      } else {
        setBlackSec((s) => {
          if (s <= 1) {
            settleMatch('win', chess, 'Opponent flagged on 10:00 clock — You win!');
            return 0;
          }
          return s - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [matchActive, chess, difficulty, wager]);

  // Smart Duolingo-Style Auto-Review Timer (fast-forwards normal moves at 380ms, pauses 2.2s on Blunders/Mistakes/Captures!)
  useEffect(() => {
    if (!autoReviewPlaying || reviewPlies.length === 0) return;
    if (reviewIdx >= reviewPlies.length - 1) {
      setAutoReviewPlaying(false);
      return;
    }
    const current = reviewIdx >= 0 ? reviewPlies[reviewIdx] : null;
    const delay = current?.isHighlight ? 2200 : 380;
    autoTimerRef.current = window.setTimeout(() => {
      setReviewIdx((idx) => Math.min(reviewPlies.length - 1, idx + 1));
    }, delay);
    return () => {
      if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
    };
  }, [autoReviewPlaying, reviewIdx, reviewPlies]);

  const startNewMatch = () => {
    if (wager > 0 && (!user || !token)) {
      onOpenAuth();
      return;
    }
    if (wager > 0 && user && user.coins < wager) {
      setStatusBanner(`Need ${wager} coins for this wager (you have ${user.coins}). Lower wager or play Free.`);
      return;
    }
    const fresh = new Chess();
    setChess(fresh);
    setFen(fresh.fen());
    setSelectedSquare(null);
    setLegalTargets([]);
    setLastMove(null);
    setWhiteSec(600);
    setBlackSec(600);
    setMatchActive(true);
    setReviewingRecord(null);
    setLastMatch(null);
    setEloDeltaBanner(null);
    setStatusBanner(`10:00 Rapid started (${wager > 0 ? `${wager} coin wager` : 'Free rated match'}) — Your turn as White!`);
  };

  const triggerBotReply = (game: Chess) => {
    if (game.isGameOver()) return;
    window.setTimeout(() => {
      const botMove = chooseBotMove(game, difficulty);
      if (!botMove) return;
      game.move(botMove);
      setLastMove({ from: botMove.from, to: botMove.to, captured: Boolean(botMove.captured), promotion: botMove.promotion });
      setFen(game.fen());
      if (game.isCheckmate()) {
        settleMatch('loss', game, 'Checkmate — Black wins!');
      } else if (game.isDraw()) {
        settleMatch('draw', game, 'Draw by stalemate or repetition.');
      } else if (game.isCheck()) {
        setStatusBanner('Check! Defend your king.');
      } else {
        setStatusBanner(`Bot played ${botMove.san} — Your turn.`);
      }
    }, 320);
  };

  const applyPlayerMove = (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') => {
    try {
      const mv = chess.move({ from, to, promotion: promotion || 'q' });
      if (!mv) return;
      setSelectedSquare(null);
      setLegalTargets([]);
      setPromotionPending(null);
      setLastMove({ from: mv.from, to: mv.to, captured: Boolean(mv.captured), promotion: mv.promotion });
      setFen(chess.fen());

      if (chess.isCheckmate()) {
        settleMatch('win', chess, `Checkmate (${mv.san})! You win!`);
        return;
      }
      if (chess.isDraw()) {
        settleMatch('draw', chess, 'Match ended in a Draw.');
        return;
      }
      setStatusBanner(`You played ${mv.san} — Bot thinking...`);
      triggerBotReply(chess);
    } catch {
      setSelectedSquare(null);
      setLegalTargets([]);
    }
  };

  const handleSquareClick = (sq: Square) => {
    if (reviewingRecord || !matchActive || chess.turn() !== 'w') return;

    if (selectedSquare && legalTargets.includes(sq)) {
      const piece = chess.get(selectedSquare);
      const isPromo =
        piece?.type === 'p' && ((piece.color === 'w' && sq[1] === '8') || (piece.color === 'b' && sq[1] === '1'));
      if (isPromo) {
        setPromotionPending({ from: selectedSquare, to: sq });
        return;
      }
      applyPlayerMove(selectedSquare, sq);
      return;
    }

    const clicked = chess.get(sq);
    if (clicked && clicked.color === 'w') {
      setSelectedSquare(sq);
      const moves = chess.moves({ square: sq, verbose: true });
      setLegalTargets(moves.map((m) => m.to));
    } else {
      setSelectedSquare(null);
      setLegalTargets([]);
    }
  };

  const openGameReview = (record: ChessMatchRecord) => {
    const { plies } = analyzeGamePgn(record.pgn);
    setReviewingRecord(record);
    setReviewPlies(plies);
    setReviewIdx(-1);
    setAutoReviewPlaying(true);
  };

  const activeBoard = useMemo(() => {
    if (reviewingRecord) {
      const rChess = new Chess();
      if (reviewIdx >= 0 && reviewPlies[reviewIdx]) {
        return safeCreateChess(reviewPlies[reviewIdx].fen);
      }
      return rChess;
    }
    return safeCreateChess(fen);
  }, [fen, reviewingRecord, reviewIdx, reviewPlies]);

  const currentReviewPly = reviewingRecord && reviewIdx >= 0 ? reviewPlies[reviewIdx] : null;
  const evalCp = currentReviewPly ? currentReviewPly.evalAfterCp : evaluatePositionCp(activeBoard);
  const whitePct = Math.max(5, Math.min(95, 50 + evalCp / 20));

  const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  const boardGrid = activeBoard.board();
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const historyList: ChessMatchRecord[] = user?.progress?.chessHistory || (lastMatch ? [lastMatch] : []);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl p-4 bg-white/85 dark:bg-[#11111d]/90 border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" />
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">Eclipze Rapid Chess (10:00)</h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-indigo-500/15 text-indigo-500">
              Pure Skill · No House Edge
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{statusBanner}</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs">
            <span className="text-slate-500">Your ELO: </span>
            <span className="font-mono font-bold text-indigo-500">{user?.elo ?? 1200}</span>
            {eloDeltaBanner !== null && (
              <span className={`ml-1.5 font-mono font-bold ${eloDeltaBanner >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                ({eloDeltaBanner >= 0 ? '+' : ''}{eloDeltaBanner})
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Eval Bar + Legal Interactive Chessboard */}
        <div className="lg:col-span-7 flex gap-3 items-stretch">
          {/* Evaluation Bar */}
          <div className="w-4 rounded-full overflow-hidden bg-zinc-800 border border-white/10 flex flex-col justify-end shrink-0" title="Advantage Bar">
            <div className="bg-slate-100 transition-all duration-300" style={{ height: `${whitePct}%` }} />
          </div>

          <div className="flex-1 space-y-2.5">
            {/* Opponent Clock */}
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Eclipze {difficulty.toUpperCase()} Bot ({opponentEloMap[difficulty]} ELO)
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                <Clock className="w-3.5 h-3.5 text-slate-400" /> {fmtClock(blackSec)}
              </span>
            </div>

            {/* 8x8 Board */}
            <div className="aspect-square w-full max-w-[480px] mx-auto rounded-2xl overflow-hidden border-2 border-slate-300 dark:border-white/15 grid grid-cols-8 select-none shadow-2xl">
              {boardGrid.map((row, rIdx) =>
                row.map((cell, cIdx) => {
                  const sq = `${files[cIdx]}${8 - rIdx}` as Square;
                  const isDark = (rIdx + cIdx) % 2 === 1;
                  const isSelected = selectedSquare === sq;
                  const isLegal = legalTargets.includes(sq);
                  const activeMove = currentReviewPly
                    ? { from: currentReviewPly.from, to: currentReviewPly.to, captured: false, promotion: undefined }
                    : lastMove;
                  const isLastSquare = Boolean(activeMove && (activeMove.from === sq || activeMove.to === sq));
                  const isHighlightMove =
                    currentReviewPly && (currentReviewPly.from === sq || currentReviewPly.to === sq);
                  const isBlunderHighlight = isHighlightMove && currentReviewPly?.quality === 'Blunder';
                  const isCheckedKing = activeBoard.inCheck() && cell?.type === 'k' && cell.color === activeBoard.turn();

                  let castleRookFrom: string | null = null;
                  let castleRookTo: string | null = null;
                  if (activeMove && activeMove.from.length === 2 && activeMove.to.length === 2) {
                    const fFrom = activeMove.from.charCodeAt(0) - 97;
                    const fTo = activeMove.to.charCodeAt(0) - 97;
                    const movedKing = activeBoard.get(activeMove.to as Square);
                    if (movedKing?.type === 'k' && Math.abs(fFrom - fTo) === 2) {
                      const rk = activeMove.to[1];
                      castleRookFrom = fTo === 6 ? `h${rk}` : `a${rk}`;
                      castleRookTo = fTo === 6 ? `f${rk}` : `d${rk}`;
                    }
                  }

                  const isMovedHere = Boolean(activeMove && activeMove.to === sq);
                  const isCastleRookHere = Boolean(castleRookTo === sq && castleRookFrom);
                  const animFrom = isMovedHere ? activeMove!.from : isCastleRookHere ? castleRookFrom : null;
                  const animTo = isMovedHere ? activeMove!.to : isCastleRookHere ? castleRookTo : null;

                  let slideStyle: React.CSSProperties | undefined;
                  if (animFrom && animTo && animFrom.length === 2 && animTo.length === 2) {
                    const fFrom = animFrom.charCodeAt(0) - 97;
                    const rFrom = parseInt(animFrom[1], 10) - 1;
                    const fTo = animTo.charCodeAt(0) - 97;
                    const rTo = parseInt(animTo[1], 10) - 1;
                    slideStyle = {
                      ['--chess-dx' as string]: `${(fFrom - fTo) * 116}%`,
                      ['--chess-dy' as string]: `${-(rFrom - rTo) * 116}%`,
                    };
                  }

                  return (
                    <button
                      key={sq}
                      onClick={() => handleSquareClick(sq)}
                      className={`relative aspect-square flex items-center justify-center text-3xl sm:text-4xl transition-colors duration-150 ${
                        isCheckedKing
                          ? 'bg-rose-600/90 animate-chess-check-pulse'
                          : isBlunderHighlight
                          ? 'bg-rose-500/70'
                          : isLastSquare
                          ? 'bg-amber-400/55'
                          : isSelected
                          ? 'bg-indigo-500/60'
                          : isDark
                          ? 'bg-[#4b587c]'
                          : 'bg-[#d8dfea]'
                      }`}
                    >
                      {isLegal && !cell && <span className="w-3 h-3 rounded-full bg-indigo-500/75 animate-chess-legal-dot" />}
                      {isLegal && cell && <span className="absolute inset-1 rounded-full border-2 border-rose-500/85 animate-chess-legal-dot" />}
                      {activeMove?.captured && activeMove.to === sq && (
                        <span
                          key={`${activeBoard.fen()}-${sq}-cap`}
                          className="absolute inset-1 rounded-full border-[3px] border-amber-300/85 pointer-events-none animate-chess-capture-ring z-10"
                        />
                      )}
                      {cell && (
                        <div
                          key={animFrom ? `${activeBoard.fen()}-${sq}-mv` : `${sq}-st`}
                          style={slideStyle}
                          className={`w-[86%] h-[86%] flex items-center justify-center pointer-events-none drop-shadow-sm ${
                            animFrom ? 'relative z-20 animate-chess-slide' : ''
                          } ${isMovedHere && activeMove?.promotion ? 'animate-chess-promo' : ''}`}
                        >
                          <ChessComNeoPiece code={`${cell.color}${cell.type}`} />
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Player Clock */}
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {user ? `@${user.displayName}` : 'You (White)'} · {user?.elo ?? 1200} ELO
              </span>
              <span
                className={`inline-flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums ${
                  whiteSec < 60 ? 'text-rose-500' : 'text-slate-900 dark:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-slate-400" /> {fmtClock(whiteSec)}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Match Controls + Duolingo Smart Review + Match History */}
        <div className="lg:col-span-5 space-y-4">
          {!reviewingRecord ? (
            <div className="rounded-2xl p-4 bg-white/85 dark:bg-[#11111d]/90 border border-slate-200 dark:border-white/10 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Swords className="w-4 h-4 text-indigo-500" /> Match Setup & Wager
              </h3>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Bot Strength
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['novice', 'club', 'master'] as const).map((d) => (
                    <button
                      key={d}
                      disabled={matchActive}
                      onClick={() => setDifficulty(d)}
                      className={`py-2 rounded-xl text-xs font-semibold border capitalize ${
                        difficulty === d
                          ? 'bg-indigo-600 text-white border-indigo-500'
                          : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {d} ({opponentEloMap[d]})
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Coin Wager (Min 10 or Free)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[0, 10, 25, 50, 100, 250].map((amt) => {
                    const overBal = amt > 0 && user ? amt > user.coins : false;
                    return (
                      <button
                        key={amt}
                        disabled={matchActive || overBal}
                        onClick={() => setWager(amt)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border disabled:opacity-40 ${
                          wager === amt
                            ? 'bg-amber-500 text-black border-amber-400'
                            : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {amt === 0 ? 'Free' : `${amt}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={startNewMatch}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> {matchActive ? 'Restart 10:00 Game' : 'Play 10:00 Rapid'}
                </button>
                {matchActive && (
                  <button
                    onClick={() => settleMatch('loss', chess, 'You resigned — Black wins.')}
                    className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Flag className="w-3.5 h-3.5" /> Resign
                  </button>
                )}
              </div>

              {lastMatch && (
                <button
                  onClick={() => openGameReview(lastMatch)}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" /> Review Game (Smart Highlights)
                </button>
              )}

              {friends.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-white/10">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Challenge a Friend
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {friends.slice(0, 6).map((f) => {
                      const stake = user && user.coins < 10 ? 0 : Math.min(user?.coins ?? 0, wager > 0 ? wager : 0);
                      return (
                        <button
                          key={f.username}
                          onClick={() => onChallengeFriend(f.username, stake)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-indigo-500/20 text-xs text-slate-700 dark:text-slate-200"
                        >
                          @{f.displayName} ({stake === 0 ? 'Free' : `${stake}c`})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Duolingo / Chess.com Interactive Review Panel */
            <div className="rounded-2xl p-4 bg-white/85 dark:bg-[#11111d]/90 border border-emerald-500/30 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-emerald-500" /> Smart Game Review
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Accuracy: <span className="font-bold text-emerald-500">{reviewingRecord.accuracy}%</span> · Speeds up normal moves & pauses on blunders
                  </p>
                </div>
                <button
                  onClick={() => {
                    setAutoReviewPlaying(false);
                    setReviewingRecord(null);
                  }}
                  className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300"
                >
                  Exit Review
                </button>
              </div>

              {currentReviewPly && (
                <div className={`rounded-xl p-3 border ${QUALITY_BADGES[currentReviewPly.quality]}`}>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span>
                      Move {Math.ceil(currentReviewPly.ply / 2)}: {currentReviewPly.san} — {currentReviewPly.quality}
                    </span>
                    <span className="font-mono">{currentReviewPly.turn === 'w' ? 'White' : 'Black'}</span>
                  </div>
                  <p className="text-xs opacity-90">{currentReviewPly.note}</p>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setAutoReviewPlaying(false);
                    setReviewIdx((i) => Math.max(-1, i - 1));
                  }}
                  className="p-2 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-white"
                  title="Previous move"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setAutoReviewPlaying((v) => !v)}
                  className="flex-1 py-2 rounded-xl bg-emerald-500 text-black text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {autoReviewPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-black" />}
                  {autoReviewPlaying ? 'Pause Auto-Review' : 'Auto-Review'}
                </button>
                <button
                  onClick={() => {
                    setAutoReviewPlaying(false);
                    setReviewIdx((i) => Math.min(reviewPlies.length - 1, i + 1));
                  }}
                  className="p-2 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-white"
                  title="Next move"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    setAutoReviewPlaying(false);
                    const nextKey = reviewPlies.findIndex((p, idx) => idx > reviewIdx && p.isHighlight);
                    if (nextKey >= 0) setReviewIdx(nextKey);
                  }}
                  className="px-2.5 py-2 rounded-lg bg-amber-500/20 text-amber-500 text-xs font-bold inline-flex items-center gap-1"
                  title="Jump to next key moment"
                >
                  <FastForward className="w-3.5 h-3.5" /> Key Moment
                </button>
              </div>

              <div className="max-h-48 overflow-y-auto grid grid-cols-2 gap-1.5 pr-1">
                {reviewPlies.map((p, idx) => (
                  <button
                    key={p.ply}
                    onClick={() => {
                      setAutoReviewPlaying(false);
                      setReviewIdx(idx);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs border ${
                      reviewIdx === idx
                        ? 'border-emerald-500 bg-emerald-500/15 font-bold'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03]'
                    }`}
                  >
                    <span className="font-mono">
                      {Math.ceil(p.ply / 2)}.{p.turn === 'b' ? '..' : ''} {p.san}
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${QUALITY_BADGES[p.quality]}`}>{p.quality}</span>
                  </button>
                ))}
              </div>

              <button
                onClick={() => onShareReview(reviewingRecord)}
                className="w-full py-2 rounded-xl bg-indigo-600/15 hover:bg-indigo-600/25 text-indigo-500 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" /> Share Game Review With Friend
              </button>
            </div>
          )}

          {/* Recent Matches for Review */}
          <div className="rounded-2xl p-4 bg-white/85 dark:bg-[#11111d]/90 border border-slate-200 dark:border-white/10 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Saved Matches & Reviews</h4>
            {historyList.length === 0 ? (
              <p className="text-xs text-slate-500">Complete a game to unlock automated move-by-move review & ELO history.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {historyList.slice(0, 8).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {m.result.toUpperCase()} vs {m.opponent}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Accuracy {m.accuracy}% · ELO {m.eloAfter}
                      </div>
                    </div>
                    <button
                      onClick={() => openGameReview(m)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 font-semibold shrink-0"
                    >
                      Review
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Promotion Modal */}
      {promotionPending && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="rounded-2xl p-5 bg-white dark:bg-[#12121f] border border-slate-200 dark:border-white/15 space-y-3 text-center">
            <div className="text-sm font-bold text-slate-900 dark:text-white">Promote Pawn</div>
            <div className="flex gap-3">
              {(['q', 'r', 'b', 'n'] as const).map((piece) => (
                <button
                  key={piece}
                  onClick={() => applyPlayerMove(promotionPending.from, promotionPending.to, piece)}
                  className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-indigo-500/20 flex items-center justify-center p-2"
                >
                  <ChessComNeoPiece code={`w${piece}`} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
