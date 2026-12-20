import { Chess, Move, PieceSymbol, Square } from 'chess.js';
import { ChessMoveClassifications } from '../types/proxy';
import { ChessBotProfile, ChessCoachProfile } from '../data/chessBotsAndAwards';

export type MoveRank = keyof ChessMoveClassifications;

export interface MoveRankMeta {
  rank: MoveRank;
  label: string;
  symbol: string;
  color: string;
  bg: string;
  shortDesc: string;
}

export const MOVE_RANK_META: Record<MoveRank, MoveRankMeta> = {
  brilliant: {
    rank: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    color: '#1baca6',
    bg: 'rgba(27, 172, 166, 0.16)',
    shortDesc: 'A sound piece sacrifice or deep tactical blow.',
  },
  great: {
    rank: 'great',
    label: 'Great',
    symbol: '!',
    color: '#5c8bb0',
    bg: 'rgba(92, 139, 176, 0.16)',
    shortDesc: 'Found the only winning or equalizing move.',
  },
  best: {
    rank: 'best',
    label: 'Best',
    symbol: '★',
    color: '#81b64c',
    bg: 'rgba(129, 182, 76, 0.16)',
    shortDesc: 'The top engine choice in the position.',
  },
  excellent: {
    rank: 'excellent',
    label: 'Excellent',
    symbol: '👍',
    color: '#96bc4b',
    bg: 'rgba(150, 188, 75, 0.14)',
    shortDesc: 'Virtually as strong as the best move.',
  },
  good: {
    rank: 'good',
    label: 'Good',
    symbol: '✔',
    color: '#96af8b',
    bg: 'rgba(150, 175, 139, 0.14)',
    shortDesc: 'A solid playable move.',
  },
  book: {
    rank: 'book',
    label: 'Book',
    symbol: '📖',
    color: '#a88865',
    bg: 'rgba(168, 136, 101, 0.16)',
    shortDesc: 'Established opening theory.',
  },
  inaccuracy: {
    rank: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#f7c045',
    bg: 'rgba(247, 192, 69, 0.16)',
    shortDesc: 'Slightly loosens your advantage.',
  },
  mistake: {
    rank: 'mistake',
    label: 'Mistake',
    symbol: '?',
    color: '#e6912c',
    bg: 'rgba(230, 145, 44, 0.16)',
    shortDesc: 'Noticeably hurts your position.',
  },
  miss: {
    rank: 'miss',
    label: 'Miss',
    symbol: '✕',
    color: '#f06e6e',
    bg: 'rgba(240, 110, 110, 0.16)',
    shortDesc: 'Missed a clear tactical win or opponent blunder.',
  },
  blunder: {
    rank: 'blunder',
    label: 'Blunder',
    symbol: '??',
    color: '#ca3431',
    bg: 'rgba(202, 52, 49, 0.18)',
    shortDesc: 'A serious error losing material or the game.',
  },
};

export const MOVE_RANK_ORDER: MoveRank[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 0,
};

// Piece-square bonus tables (from White's perspective: row 0 = rank 8, row 7 = rank 1)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [12, 12, 22, 32, 32, 22, 12, 12],
  [6, 6, 12, 28, 28, 12, 6, 6],
  [0, 0, 4, 24, 24, 4, 0, 0],
  [5, -5, -8, 0, 0, -8, -5, 5],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 4, 4, 0, -20, -40],
  [-30, 4, 12, 16, 16, 12, 4, -30],
  [-30, 6, 16, 22, 22, 16, 6, -30],
  [-30, 4, 16, 22, 22, 16, 4, -30],
  [-30, 8, 12, 16, 16, 12, 8, -30],
  [-40, -20, 0, 6, 6, 0, -20, -40],
  [-50, -38, -28, -28, -28, -28, -38, -50],
];

export function evaluatePositionCp(chess: Chess): number {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? -10000 : 10000;
  if (chess.isDraw()) return 0;

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      let val = PIECE_VALUES[sq.type] || 0;
      const pr = sq.color === 'w' ? r : 7 - r;
      if (sq.type === 'p') {
        val += PAWN_PST[pr][c];
      } else if (sq.type === 'n') {
        val += KNIGHT_PST[pr][c];
      } else if (sq.type === 'b' || sq.type === 'q') {
        if ((r === 3 || r === 4) && (c === 3 || c === 4)) val += 18;
        else if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 10;
      } else if (sq.type === 'r') {
        if (pr === 1) val += 22; // 7th rank rook
      } else if (sq.type === 'k') {
        if (pr === 7 && (c === 6 || c === 2 || c === 1)) val += 20; // castled king bonus
      }
      score += sq.color === 'w' ? val : -val;
    }
  }
  return score;
}

interface SearchBudget {
  nodes: number;
  maxNodes: number;
  deadline: number;
  aborted: boolean;
}

function makeBudget(maxNodes: number, maxMs: number): SearchBudget {
  return {
    nodes: 0,
    maxNodes,
    deadline: (typeof performance !== 'undefined' ? performance.now() : Date.now()) + maxMs,
    aborted: false,
  };
}

function isBudgetExhausted(budget?: SearchBudget): boolean {
  if (!budget) return false;
  if (budget.aborted) return true;
  budget.nodes++;
  if (budget.nodes >= budget.maxNodes) {
    budget.aborted = true;
    return true;
  }
  if ((budget.nodes & 63) === 0) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now >= budget.deadline) {
      budget.aborted = true;
      return true;
    }
  }
  return false;
}

function quickMoveScore(mv: Move): number {
  let s = 0;
  if (mv.captured) s += PIECE_VALUES[mv.captured] * 10 - (PIECE_VALUES[mv.piece] || 0);
  if (mv.promotion) s += 850;
  if (mv.san.includes('+')) s += 45;
  if (mv.san.includes('#')) s += 50000;
  return s;
}

function searchEvalCp(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maxing: boolean,
  budget?: SearchBudget
): number {
  if (isBudgetExhausted(budget) || depth <= 0 || chess.isGameOver()) {
    const standPat = evaluatePositionCp(chess);
    if (!budget || budget.aborted || chess.isGameOver() || depth < 0) return standPat;
    // Fast bounded quiescence check on high-value captures only
    const moves = chess.moves({ verbose: true });
    let checked = 0;
    let best = standPat;
    for (let i = 0; i < moves.length && checked < 4; i++) {
      const mv = moves[i];
      if (!mv.captured) continue;
      checked++;
      chess.move(mv);
      const ev = evaluatePositionCp(chess);
      chess.undo();
      if (maxing ? ev > best : ev < best) best = ev;
      if (isBudgetExhausted(budget)) break;
    }
    return best;
  }

  const legal = chess.moves({ verbose: true });
  if (legal.length === 0) return evaluatePositionCp(chess);
  legal.sort((a, b) => quickMoveScore(b) - quickMoveScore(a));

  const capLimit = depth >= 2 ? 12 : 16;
  const count = Math.min(legal.length, capLimit);
  if (maxing) {
    let maxEv = -Infinity;
    for (let i = 0; i < count; i++) {
      chess.move(legal[i]);
      const ev = searchEvalCp(chess, depth - 1, alpha, beta, false, budget);
      chess.undo();
      if (ev > maxEv) maxEv = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha || budget?.aborted) break;
    }
    return maxEv === -Infinity ? evaluatePositionCp(chess) : maxEv;
  } else {
    let minEv = Infinity;
    for (let i = 0; i < count; i++) {
      chess.move(legal[i]);
      const ev = searchEvalCp(chess, depth - 1, alpha, beta, true, budget);
      chess.undo();
      if (ev < minEv) minEv = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha || budget?.aborted) break;
    }
    return minEv === Infinity ? evaluatePositionCp(chess) : minEv;
  }
}

export interface EngineLineCandidate {
  san: string;
  from: Square;
  to: Square;
  evalCp: number;
  pv: string[];
}

export function getTopEngineLines(chess: Chess, depth = 1, count = 3): EngineLineCandidate[] {
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return [];
  const isWhite = chess.turn() === 'w';
  moves.sort((a, b) => quickMoveScore(b) - quickMoveScore(a));
  const safeDepth = Math.min(1, Math.max(0, depth));
  const budget = makeBudget(520, 65);
  const candidates = moves.slice(0, Math.min(moves.length, 24));

  const scored: EngineLineCandidate[] = [];
  for (const mv of candidates) {
    chess.move(mv);
    const ev = budget.aborted
      ? evaluatePositionCp(chess)
      : searchEvalCp(chess, safeDepth, -Infinity, Infinity, !isWhite, budget);
    chess.undo();
    scored.push({
      san: mv.san,
      from: mv.from,
      to: mv.to,
      evalCp: ev,
      pv: [mv.san],
    });
    if (budget.aborted && scored.length >= count) break;
  }

  scored.sort((a, b) => (isWhite ? b.evalCp - a.evalCp : a.evalCp - b.evalCp));
  return scored.slice(0, count);
}

export function chooseBotMoveEngine(chess: Chess, bot: ChessBotProfile, playerAccuracyHint = 75): Move | null {
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];

  // Always check immediate mate-in-1 if strong enough
  if (bot.elo >= 500) {
    for (const mv of moves) {
      if (mv.san.includes('#')) return mv;
    }
  }

  // Adaptive calibration based on user's performance
  let effectiveBlunder = bot.blunderRate;
  let effectiveDepth = Math.min(2, Math.max(0, bot.depth));
  if (bot.adaptiveMin && bot.adaptiveMax) {
    const t = Math.max(0, Math.min(1, (playerAccuracyHint - 45) / 50));
    effectiveBlunder = Math.max(0.01, (1 - t) * 0.28);
    effectiveDepth = t > 0.65 ? 1 : 0;
  }
  // Keep depth fast and responsive in-browser — strong bots still use tactical capture ordering + mate detection
  if (bot.elo < 1500) effectiveDepth = Math.min(effectiveDepth, 1);

  if (Math.random() < effectiveBlunder) {
    const captures = moves.filter((m) => m.captured);
    if (captures.length > 0 && Math.random() < 0.45) {
      return captures[Math.floor(Math.random() * captures.length)];
    }
    return moves[Math.floor(Math.random() * moves.length)];
  }

  // Nelson queen habit
  if (bot.id === 'nelson' && chess.history().length < 6) {
    const qMove = moves.find((m) => m.piece === 'q' && !m.captured);
    if (qMove && Math.random() < 0.4) return qMove;
  }

  const isWhite = chess.turn() === 'w';
  moves.sort((a, b) => quickMoveScore(b) - quickMoveScore(a));
  const rootCandidates = moves.slice(0, Math.min(moves.length, 26));
  const budget = makeBudget(bot.elo >= 2000 ? 1100 : 650, bot.elo >= 2000 ? 120 : 80);

  let best = rootCandidates[0];
  let bestScore = isWhite ? -Infinity : Infinity;
  const jitter = bot.elo >= 2400 ? 0.5 : bot.elo >= 1600 ? 4 : 12;

  for (const mv of rootCandidates) {
    chess.move(mv);
    const ev =
      (budget.aborted
        ? evaluatePositionCp(chess)
        : searchEvalCp(chess, effectiveDepth, -Infinity, Infinity, !isWhite, budget)) +
      (Math.random() * jitter * 2 - jitter);
    chess.undo();
    if (isWhite ? ev > bestScore : ev < bestScore) {
      bestScore = ev;
      best = mv;
    }
    if (budget.aborted) break;
  }
  return best;
}

export interface AnalyzedPly {
  ply: number;
  san: string;
  fen: string;
  beforeFen: string;
  from: Square;
  to: Square;
  bestFrom: Square;
  bestTo: Square;
  bestSan: string;
  turn: 'w' | 'b';
  evalBeforeCp: number;
  evalAfterCp: number;
  cpLoss: number;
  rank: MoveRank;
  isHighlight: boolean;
  note: string;
}

export interface FullGameAnalysisResult {
  plies: AnalyzedPly[];
  accuracyWhite: number;
  accuracyBlack: number;
  playerAccuracy: number;
  estRatingWhite: number;
  estRatingBlack: number;
  countsWhite: ChessMoveClassifications;
  countsBlack: ChessMoveClassifications;
  phaseAccuracy: { opening: number; middlegame: number; endgame: number };
}

export function emptyCounts(): ChessMoveClassifications {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function getCoachFormattedNote(
  rank: MoveRank,
  san: string,
  bestSan: string,
  coach?: ChessCoachProfile
): string {
  const tone = coach?.tone || 'friendly';
  switch (rank) {
    case 'brilliant':
      return tone === 'hype'
        ? `${san}!! UNBELIEVABLE SACRIFICE! You put material on the line and blew the position open!`
        : `${san}!! Brilliant tactical blow — a bold sacrifice that secures a clear advantage.`;
    case 'great':
      return `${san}! Great find — that was the single most testing move in the position.`;
    case 'best':
      return `${san} is the top engine choice, keeping full pressure on your opponent.`;
    case 'excellent':
      return `${san} is an accurate, disciplined continuation.`;
    case 'good':
      return `${san} keeps a playable game, though ${bestSan} offered slightly more punch.`;
    case 'book':
      return `${san} follows sound opening theory.`;
    case 'inaccuracy':
      return `${san} (?!) is a slight inaccuracy — ${bestSan} kept tighter control.`;
    case 'mistake':
      return `${san} (?) lets some advantage slip. ${bestSan} was noticeably stronger here.`;
    case 'miss':
      return `${san} missed a sharp winning chance! ${bestSan} punished the position right away.`;
    case 'blunder':
      return `${san} (??) is a critical blunder! ${bestSan} defended cleanly and kept everything intact.`;
  }
}

export function classifySingleMove(
  beforeGame: Chess,
  playedMove: Move,
  plyNumber: number,
  coach?: ChessCoachProfile
): AnalyzedPly {
  const beforeFen = beforeGame.fen();
  const isWhite = beforeGame.turn() === 'w';
  const evalBeforeCp = evaluatePositionCp(beforeGame);

  // Top candidates before move (fast budgeted search)
  const candidates = getTopEngineLines(beforeGame, 0, 3);
  const top = candidates[0];
  const second = candidates[1];

  const afterGame = new Chess(beforeFen);
  afterGame.move(playedMove);
  const afterFen = afterGame.fen();
  const evalAfterCp = searchEvalCp(afterGame, 1, -Infinity, Infinity, !isWhite, makeBudget(220, 28));

  const moverBefore = isWhite ? evalBeforeCp : -evalBeforeCp;
  const moverAfter = isWhite ? evalAfterCp : -evalAfterCp;
  const bestMoverEval = top ? (isWhite ? top.evalCp : -top.evalCp) : moverAfter;
  const secondMoverEval = second ? (isWhite ? second.evalCp : -second.evalCp) : bestMoverEval - 150;

  const cpLoss = Math.max(0, Math.round(bestMoverEval - moverAfter));

  // Check if moved piece is now hanging (for Brilliant sacrifice detection!)
  const pieceMoved = playedMove.piece;
  const destSquare = playedMove.to;
  const oppMovesOnAfter = afterGame.moves({ verbose: true });
  const attackedByLowerOrAny = oppMovesOnAfter.some(
    (m) => m.to === destSquare && PIECE_VALUES[pieceMoved] >= 300
  );

  let rank: MoveRank = 'good';
  if (plyNumber <= 6 && cpLoss <= 35 && !playedMove.captured) {
    rank = 'book';
  } else if (
    (pieceMoved === 'q' || pieceMoved === 'r' || pieceMoved === 'b' || pieceMoved === 'n') &&
    attackedByLowerOrAny &&
    cpLoss <= 45 &&
    moverAfter >= -60 &&
    (moverAfter >= moverBefore - 30 || bestMoverEval > 120) &&
    !playedMove.san.endsWith('#')
  ) {
    rank = 'brilliant';
  } else if (playedMove.san === top?.san && bestMoverEval - secondMoverEval >= 140 && moverAfter > 70) {
    rank = 'great';
  } else if (playedMove.san === top?.san || cpLoss <= 12) {
    rank = 'best';
  } else if (cpLoss <= 32) {
    rank = 'excellent';
  } else if (cpLoss <= 70) {
    rank = 'good';
  } else if (cpLoss <= 145) {
    rank = 'inaccuracy';
  } else if (bestMoverEval >= 260 && moverAfter < 110 && cpLoss <= 290) {
    rank = 'miss';
  } else if (cpLoss <= 280) {
    rank = 'mistake';
  } else {
    rank = 'blunder';
  }

  const bestFrom = top?.from || playedMove.from;
  const bestTo = top?.to || playedMove.to;
  const bestSan = top?.san || playedMove.san;

  return {
    ply: plyNumber,
    san: playedMove.san,
    fen: afterFen,
    beforeFen,
    from: playedMove.from,
    to: playedMove.to,
    bestFrom,
    bestTo,
    bestSan,
    turn: playedMove.color,
    evalBeforeCp,
    evalAfterCp,
    cpLoss,
    rank,
    isHighlight: rank === 'brilliant' || rank === 'great' || rank === 'miss' || rank === 'blunder',
    note: getCoachFormattedNote(rank, playedMove.san, bestSan, coach),
  };
}

export function analyzeFullChessGame(
  pgnOrSans: string | string[],
  playerSide: 'w' | 'b' = 'w',
  opponentElo = 800,
  coach?: ChessCoachProfile
): FullGameAnalysisResult {
  const loader = new Chess();
  let verboseMoves: Move[] = [];

  if (Array.isArray(pgnOrSans)) {
    for (const san of pgnOrSans) {
      try {
        const mv = loader.move(san);
        if (mv) verboseMoves.push(mv);
      } catch {
        break;
      }
    }
  } else {
    try {
      loader.loadPgn(pgnOrSans);
      verboseMoves = loader.history({ verbose: true });
    } catch {
      verboseMoves = [];
    }
  }

  const replay = new Chess();
  const plies: AnalyzedPly[] = [];
  const countsWhite = emptyCounts();
  const countsBlack = emptyCounts();
  const wLosses: number[] = [];
  const bLosses: number[] = [];

  verboseMoves.forEach((mv, idx) => {
    const analyzed = classifySingleMove(replay, mv, idx + 1, coach);
    plies.push(analyzed);
    if (analyzed.turn === 'w') {
      countsWhite[analyzed.rank]++;
      wLosses.push(analyzed.cpLoss);
    } else {
      countsBlack[analyzed.rank]++;
      bLosses.push(analyzed.cpLoss);
    }
    replay.move(mv);
  });

  const calcAcc = (losses: number[]) => {
    if (losses.length === 0) return 80;
    const avg = losses.reduce((s, v) => s + Math.min(400, v), 0) / losses.length;
    return Math.max(15, Math.min(99, Math.round(103 * Math.exp(-0.0042 * avg))));
  };

  const accuracyWhite = calcAcc(wLosses);
  const accuracyBlack = calcAcc(bLosses);
  const playerAccuracy = playerSide === 'w' ? accuracyWhite : accuracyBlack;

  const calcEstElo = (acc: number, baseElo: number) => {
    const scale = Math.round((acc - 50) * 28 + Math.max(400, Math.min(2600, baseElo)) * 0.55);
    return Math.max(250, Math.min(3100, scale));
  };

  const playerPlies = plies.filter((p) => p.turn === playerSide);
  const openingAcc = calcAcc(playerPlies.filter((p) => p.ply <= 14).map((p) => p.cpLoss));
  const midAcc = calcAcc(playerPlies.filter((p) => p.ply > 14 && p.ply <= 40).map((p) => p.cpLoss));
  const endAcc = calcAcc(playerPlies.filter((p) => p.ply > 40).map((p) => p.cpLoss));

  return {
    plies,
    accuracyWhite,
    accuracyBlack,
    playerAccuracy,
    estRatingWhite: calcEstElo(accuracyWhite, playerSide === 'w' ? opponentElo : 1000),
    estRatingBlack: calcEstElo(accuracyBlack, playerSide === 'b' ? opponentElo : 1000),
    countsWhite,
    countsBlack,
    phaseAccuracy: { opening: openingAcc, middlegame: midAcc, endgame: endAcc },
  };
}
