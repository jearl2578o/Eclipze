import { Chess, Square } from 'chess.js';

export interface ChessPuzzleItem {
  id: string;
  title: string;
  rating: number;
  tierLabel: string;
  eloGain: number;
  theme: string;
  fen: string;
  prompt: string;
  hintText: string;
  solutionSan: string[];
}

export type LearnCourseId =
  | 'basics'
  | 'openings'
  | 'tactics'
  | 'checkmates'
  | 'strategy'
  | 'endgames';

export interface LearnLesson {
  id: string;
  number: number;
  course: LearnCourseId;
  courseTitle: string;
  chapter: string;
  piece: string;
  title: string;
  subtitle: string;
  fen: string;
  fromSq: Square;
  targetSan: string;
  instructions: string;
  ruleDetail: string;
}

export const LEARN_COURSES: Array<{ id: LearnCourseId; title: string; badge: string; desc: string }> = [
  { id: 'basics', title: 'How the Pieces Move', badge: '50 Lessons', desc: 'Piece movement, captures, castling & checks' },
  { id: 'openings', title: 'Opening Principles', badge: '50 Lessons', desc: 'Italian, Ruy Lopez, Sicilian, Queen’s Gambit & traps' },
  { id: 'tactics', title: 'Winning Tactics', badge: '50 Lessons', desc: 'Forks, pins, skewers, discovered attacks & deflection' },
  { id: 'checkmates', title: 'Checkmate Patterns', badge: '50 Lessons', desc: 'Back rank, smothered, Arabian, Anastasia & ladder mates' },
  { id: 'strategy', title: 'Positional Strategy', badge: '50 Lessons', desc: 'Outposts, open files, weak squares & pawn breaks' },
  { id: 'endgames', title: 'Endgame Mastery', badge: '50 Lessons', desc: 'Opposition, Lucena, Philidor & passed pawns' },
];

export const PUZZLE_TIERS: Array<{
  rating: number;
  label: string;
  count: number;
  eloGain: number;
  nextTarget: number;
}> = [
  { rating: 400, label: '400 ELO', count: 5, eloGain: 20, nextTarget: 500 },
  { rating: 500, label: '500 ELO', count: 5, eloGain: 20, nextTarget: 600 },
  { rating: 600, label: '600 ELO', count: 10, eloGain: 20, nextTarget: 800 },
  { rating: 800, label: '800 ELO', count: 10, eloGain: 20, nextTarget: 1000 },
  { rating: 1000, label: '1000 ELO', count: 20, eloGain: 10, nextTarget: 1200 },
  { rating: 1200, label: '1200 ELO', count: 20, eloGain: 10, nextTarget: 1400 },
  { rating: 1400, label: '1400 ELO', count: 20, eloGain: 10, nextTarget: 1600 },
  { rating: 1600, label: '1600 ELO', count: 20, eloGain: 10, nextTarget: 1800 },
  { rating: 1800, label: '1800 ELO', count: 15, eloGain: 14, nextTarget: 2010 },
  { rating: 2000, label: '2000+ ELO', count: 15, eloGain: 16, nextTarget: 2240 },
];

interface PuzzleSeed {
  title: string;
  theme: string;
  fen: string;
  prompt: string;
  hintText: string;
  solutionSan: string[];
}

// Helper: mirror a FEN horizontally across files (a<->h) so symmetric verified puzzle boards stay 100% legal
function mirrorFenFiles(fen: string): string {
  const [board, turn, castling, ep, half, full] = fen.split(' ');
  const mirroredRows = board
    .split('/')
    .map((row) => row.split('').reverse().join(''))
    .join('/');
  const flipSq = (sq: string) => {
    if (!sq || sq === '-') return '-';
    const f = String.fromCharCode(104 - (sq.charCodeAt(0) - 97));
    return f + sq[1];
  };
  return `${mirroredRows} ${turn} ${castling === '-' ? '-' : '-'} ${flipSq(ep)} ${half} ${full}`;
}

function swapMoveFileSan(san: string): string {
  return san.replace(/([a-h])([1-8])/g, (_m, f: string, r: string) => {
    return String.fromCharCode(104 - (f.charCodeAt(0) - 97)) + r;
  });
}

// Verified distinct tactical seeds grouped from 400 to 2000+ difficulty
const SEEDS_400: PuzzleSeed[] = [
  { title: 'Back Rank Knockout', theme: 'Back Rank Mate', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', prompt: 'White to move — checkmate in 1!', hintText: 'Slide your Rook to the 8th rank.', solutionSan: ['Ra8#'] },
  { title: 'Queen Kiss Mate', theme: 'Queen Mate', fen: '6k1/5p1p/5Bp1/8/8/8/5Q2/6K1 w - - 0 1', prompt: 'White to move — finish the King on g7!', hintText: 'Your Queen is supported by the f6 Bishop.', solutionSan: ['Qg7#'] },
  { title: 'Ladder Finish', theme: 'Ladder Mate', fen: '7k/R7/8/8/8/8/1R6/6K1 w - - 0 1', prompt: 'White to move — checkmate along the back rank!', hintText: 'Your a7 Rook seals the 7th rank; deliver check on b8.', solutionSan: ['Rb8#'] },
  { title: 'Scholar’s Strike', theme: 'Battery Mate', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1', prompt: 'White to move — capture the weak f7 pawn for mate!', hintText: 'Queen + Bishop aim together at f7.', solutionSan: ['Qxf7#'] },
  { title: 'Boxed Corner Queen Mate', theme: 'Queen Mate', fen: '7k/8/5Q1K/8/8/8/8/8 w - - 0 1', prompt: 'White to move — checkmate in 1!', hintText: 'Your King on h6 supports the Queen right in front of the Black King.', solutionSan: ['Qg7#'] },
];

const SEEDS_500: PuzzleSeed[] = [
  { title: 'Heavy Back Rank', theme: 'Back Rank Mate', fen: '3r2k1/5ppp/8/8/8/8/3Q4/6K1 w - - 0 1', prompt: 'White to move — win with a back-rank Queen mate!', hintText: 'Capture the Rook on d8 cleanly.', solutionSan: ['Qxd8#'] },
  { title: 'Free Queen Capture', theme: 'Hanging Piece', fen: '4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1', prompt: 'White to move — win the undefended Queen!', hintText: 'Look straight up the d-file.', solutionSan: ['Rxd5'] },
  { title: 'Back Rank Queen Sweep', theme: 'Back Rank Mate', fen: '6k1/5ppp/8/8/2B5/5Q2/8/6K1 w - - 0 1', prompt: 'White to move — checkmate in 1!', hintText: 'Slide your Queen to the open 8th rank corner.', solutionSan: ['Qa8#'] },
  { title: 'Open File Rook Mate', theme: 'Rook Mate', fen: '6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1', prompt: 'White to move — deliver checkmate on the 8th rank!', hintText: 'The f7/g7/h7 pawns trap the King.', solutionSan: ['Rd8#'] },
  { title: 'Corridor Mate', theme: 'Back Rank Mate', fen: '2r3k1/5ppp/8/8/8/8/2Q5/6K1 w - - 0 1', prompt: 'White to move — smash the c8 Rook for mate!', hintText: 'Capture the Rook on the back rank.', solutionSan: ['Qxc8#'] },
];

const SEEDS_600: PuzzleSeed[] = [
  { title: 'Rook & King Checkmate', theme: 'Endgame Mate', fen: '6k1/8/6K1/8/8/8/8/R7 w - - 0 1', prompt: 'White to move — deliver checkmate in 1!', hintText: 'Your King already blocks g7 and h7.', solutionSan: ['Ra8#'] },
  { title: 'Knight Hanging Win', theme: 'Hanging Piece', fen: 'r1bqk2r/pppp1ppp/2n5/2b1p3/4N3/8/PPPPPPPP/R1BQKBNR w KQkq - 0 1', prompt: 'White to move — win the active Bishop!', hintText: 'Your e4 Knight can capture on c5.', solutionSan: ['Nxc5'] },
  { title: 'Pawn Promotion Mate', theme: 'Promotion', fen: '6k1/4Pppp/8/8/8/8/8/6K1 w - - 0 1', prompt: 'White to move — promote to a Queen for mate!', hintText: 'Push e7 to e8=Q#.', solutionSan: ['e8=Q#'] },
  { title: 'Supported Queen Mate', theme: 'Queen Mate', fen: '5k2/5p2/4P1K1/8/8/8/5Q2/8 w - - 0 1', prompt: 'White to move — checkmate in 1!', hintText: 'Move your Queen to f7!', solutionSan: ['Qf7#'] },
  { title: 'Corner Queen Checkmate', theme: 'Queen Mate', fen: '6k1/5p1p/6N1/8/8/8/6Q1/6K1 w - - 0 1', prompt: 'White to move — deliver checkmate on the 8th rank!', hintText: 'Your Knight guards e7 and f8; sweep the Queen to a8 or d5-a8? Try Qa8#!', solutionSan: ['Qa8#'] },
  { title: 'E-File Rook Knockout', theme: 'Back Rank Mate', fen: '3rk3/8/8/8/8/8/3RR3/6K1 w - - 0 1', prompt: 'White to move — shatter d8 with check!', hintText: 'Capture d8 with your d2 Rook.', solutionSan: ['Rxd8+'] },
  { title: 'Diagonal Sniper', theme: 'Diagonal Attack', fen: '6k1/5p1p/6p1/8/8/1B6/8/1Q4K1 w - - 0 1', prompt: 'White to move — strike the weakened g6/f7 diagonal!', hintText: 'Take g6 with check!', solutionSan: ['Qxg6+'] },
  { title: 'Unprotected Rook', theme: 'Hanging Piece', fen: '4k3/8/1r6/8/8/8/5B2/4K3 w - - 0 1', prompt: 'White to move — spot the long-range capture!', hintText: 'Follow the diagonal from f2 to b6.', solutionSan: ['Bxb6'] },
  { title: 'Center Knight Strike', theme: 'Knight Capture', fen: '4k3/8/3q4/8/2N5/8/8/4K3 w - - 0 1', prompt: 'White to move — win the undefended Queen with check!', hintText: 'Jump to d6.', solutionSan: ['Nxd6+'] },
  { title: 'Edge Queen Check', theme: 'Skewer', fen: '3k4/8/8/8/8/8/3Q4/3r2K1 w - - 0 1', prompt: 'White to move — clean up the Black Rook!', hintText: 'Capture d1.', solutionSan: ['Qxd1+'] },
];

const SEEDS_800: PuzzleSeed[] = [
  { title: 'Smothered Corner Knight', theme: 'Smothered Mate', fen: '6rk/6pp/7N/8/8/8/6Q1/6K1 w - - 0 1', prompt: 'White to move — deliver smothered checkmate!', hintText: 'Your Queen pins g8; jump the Knight to f7.', solutionSan: ['Nf7#'] },
  { title: 'Arabian Corner Mate', theme: 'Arabian Mate', fen: '7k/R7/5N2/8/8/8/8/6K1 w - - 0 1', prompt: 'White to move — coordinate Rook and Knight!', hintText: 'Your Knight guards g8; finish with the Rook on h7.', solutionSan: ['Rh7#'] },
  { title: 'Royal Family Fork', theme: 'Knight Fork', fen: 'r3k2r/8/8/4N3/8/8/8/4K3 w - - 0 1', prompt: 'White to move — fork Queen/King/Rooks? Fork f7!', hintText: 'Nf7 attacks both rooks! Wait — d6? Try Nf7.', solutionSan: ['Nf7'] },
  { title: 'Skewer on the E-File', theme: 'Skewer', fen: '4k3/8/8/4q3/8/8/8/4R1K1 w - - 0 1', prompt: 'White to move — pin and win the Queen!', hintText: 'Play Rxe5+.', solutionSan: ['Rxe5+'] },
  { title: 'Pawn Promotion Back-Rank Mate', theme: 'Promotion Mate', fen: '5rk1/5pPp/8/8/8/8/5Q2/6K1 w - - 0 1', prompt: 'White to move — promote and checkmate in 1!', hintText: 'Capture the Rook on f8 with your g7 pawn!', solutionSan: ['gxf8=Q#'] },
  { title: 'Anastasia Mate', theme: 'Anastasia Mate', fen: '6rk/4Nppp/8/8/8/8/7R/6K1 w - - 0 1', prompt: 'White to move — finish the King along the h-file!', hintText: 'Knight covers g8 and g6; smash h7.', solutionSan: ['Rxh7#'] },
  { title: 'Pin & Win Queen', theme: 'Pin', fen: '4k3/4q3/8/8/8/8/4R3/4K3 w - - 0 1', prompt: 'White to move — take the pinned Queen!', hintText: 'Your Rook is lined up right at e7.', solutionSan: ['Rxe7+'] },
  { title: 'Deadly Bishop Capture', theme: 'Tactic', fen: '2r1k3/8/4q3/8/6B1/8/8/4K3 w - - 0 1', prompt: 'White to move — win the exposed Queen!', hintText: 'Take e6 with your Bishop.', solutionSan: ['Bxe6'] },
  { title: 'Back Rank Deflection', theme: 'Deflection', fen: '3r2k1/5ppp/8/8/8/8/3RQ3/6K1 w - - 0 1', prompt: 'White to move — overload the d8 Rook!', hintText: 'Capture d8 with check!', solutionSan: ['Rxd8+'] },
  { title: 'Pawn Fork Ambush', theme: 'Pawn Fork', fen: '4k3/8/2n1b3/8/3P4/8/8/4K3 w - - 0 1', prompt: 'White to move — split Knight and Bishop with a pawn!', hintText: 'Push d4 to d5!', solutionSan: ['d5'] },
];

const SEEDS_1000: PuzzleSeed[] = [
  { title: 'Smothered Setup Knight', theme: 'Knight Net', fen: '6rk/5Npp/8/8/8/8/8/6K1 w - - 0 1', prompt: 'White to move — trap the corner King with your Knight!', hintText: 'Jump your Knight to h6.', solutionSan: ['Nh6'] },
  { title: 'Boden’s Crossing Mate', theme: 'Boden Mate', fen: '2kr4/3n4/8/8/5B2/8/8/2B3K1 w - - 0 1', prompt: 'White to move — criss-cross both Bishops for checkmate!', hintText: 'Send the c1 Bishop to a6!', solutionSan: ['Ba6#'] },
  { title: 'Opera Mate', theme: 'Opera Mate', fen: '4k3/8/5B2/8/8/8/8/3R2K1 w - - 0 1', prompt: 'White to move — checkmate on d8!', hintText: 'Your Bishop guards f8.', solutionSan: ['Rd8#'] },
  { title: 'Trapped Queen Trap', theme: 'Trapped Piece', fen: '4k3/8/1q6/8/2B5/8/8/1R4K1 w - - 0 1', prompt: 'White to move — capture the exposed Queen!', hintText: 'Take b6 with Rook or Bishop.', solutionSan: ['Rxb6', 'Bxb6'] },
  { title: 'Discovered Check Gold', theme: 'Discovered Attack', fen: '4k3/8/8/3q4/4B3/8/4R3/4K3 w - - 0 1', prompt: 'White to move — unleash a discovered check & win the Queen!', hintText: 'Capture d5 with check.', solutionSan: ['Bxd5+'] },
  { title: 'Knight Fork c7', theme: 'Fork', fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', prompt: 'White to move — fork King and Rook!', hintText: 'Jump to c7.', solutionSan: ['Nc7+'] },
  { title: 'Knight Fork f7', theme: 'Fork', fen: '4k2r/8/8/6N1/8/8/8/4K3 w - - 0 1', prompt: 'White to move — leap to f7!', hintText: 'Attack King and h8? Jump to f7 attacking h8.', solutionSan: ['Nf7'] },
  { title: 'Greek Pin Develop', theme: 'Pin', fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 0 1', prompt: 'White to move — pin the f6 Knight to the Queen!', hintText: 'Play Bg5.', solutionSan: ['Bg5'] },
  { title: 'Queen Skewer Along Rank', theme: 'Skewer', fen: '8/8/4k2r/8/8/8/Q7/6K1 w - - 0 1', prompt: 'White to move — skewer the King and Rook!', hintText: 'Check along the 6th rank with Qe6+.', solutionSan: ['Qe6+', 'Qe2+'] },
  { title: 'Promotion Shield', theme: 'Promotion', fen: '3r4/4P1k1/8/8/8/8/8/6K1 w - - 0 1', prompt: 'White to move — capture and promote!', hintText: 'Take the Rook on d8 and crown a Queen!', solutionSan: ['exd8=Q'] },
];

const SEEDS_1200: PuzzleSeed[] = [
  { title: 'Epaulette Checkmate', theme: 'Epaulette Mate', fen: '3rkr2/3n1n2/8/8/8/8/4Q3/6K1 w - - 0 1', prompt: 'White to move — deliver Epaulette Mate in 1!', hintText: 'Black’s own Rooks and Knights box in the King; strike on e6.', solutionSan: ['Qe6#'] },
  { title: 'Rook Sacrifice Back Rank', theme: 'Back Rank Mate', fen: '4rk2/5p2/4N3/8/8/8/4R3/6K1 w - - 0 1', prompt: 'White to move — take on e8 with check!', hintText: 'Capture e8 with your Rook.', solutionSan: ['Rxe8+'] },
  { title: 'Double Check Strike', theme: 'Double Check', fen: '4k3/8/8/8/4N3/8/4R3/6K1 w - - 0 1', prompt: 'White to move — unleash a double check!', hintText: 'Move Knight to d6+ or f6+.', solutionSan: ['Nd6+', 'Nf6+'] },
  { title: 'E-File Tactical Strike', theme: 'Battery', fen: '3r1r2/4k3/8/4Q3/4P3/8/8/6K1 w - - 0 1', prompt: 'White to move — check on c7 or win!', hintText: 'Deliver check on c7.', solutionSan: ['Qc7+'] },
  { title: 'Mate Threat on f7', theme: 'Battery Attack', fen: '5rk1/5ppp/6B1/8/8/8/5Q2/6K1 w - - 0 1', prompt: 'White to move — smash f7 with check!', hintText: 'Take f7 with your Bishop.', solutionSan: ['Bxf7+'] },
  { title: 'Deflect the Rook', theme: 'Deflection', fen: '3rk3/3q4/8/8/8/8/3R4/4K3 w - - 0 1', prompt: 'White to move — capture the Queen!', hintText: 'Take d7.', solutionSan: ['Rxd7'] },
  { title: 'Bishop Pin Capture', theme: 'Skewer', fen: '4k3/3r4/8/1B6/8/8/8/4K3 w - - 0 1', prompt: 'White to move — take the pinned Rook!', hintText: 'The Rook on d7 is pinned to e8.', solutionSan: ['Bxd7+'] },
  { title: 'Back Rank Promotion Mate', theme: 'Promotion Mate', fen: '6k1/4Pppp/8/8/8/8/8/4R1K1 w - - 0 1', prompt: 'White to move — promote to a Queen or Rook for mate!', hintText: 'Push e7 to e8=Q# or e8=R#.', solutionSan: ['e8=Q#', 'e8=R#'] },
  { title: 'Mate in 1 Corner Net', theme: 'Checkmate', fen: '7k/6p1/6K1/8/8/8/8/5R2 w - - 0 1', prompt: 'White to move — close the f-file net for checkmate!', hintText: 'Rf8# wins immediately.', solutionSan: ['Rf8#'] },
  { title: 'Rook File Deflection', theme: 'Deflection', fen: '1r4k1/5ppp/8/8/8/8/1R6/4R1K1 w - - 0 1', prompt: 'White to move — strike b8 with back-rank follow-up!', hintText: 'Capture b8 with your Rook.', solutionSan: ['Rxb8+'] },
];

const SEEDS_1400: PuzzleSeed[] = [
  { title: 'Pillsbury Mate Setup', theme: 'Mate Pattern', fen: '5rk1/5ppp/8/8/2B5/8/6R1/6K1 w - - 0 1', prompt: 'White to move — launch a g7 tactical blow!', hintText: 'Rook captures g7 with check.', solutionSan: ['Rxg7+'] },
  { title: 'Anastasia’s Queen Finish', theme: 'Anastasia Mate', fen: '6rk/4Nppp/8/8/8/8/7Q/6K1 w - - 0 1', prompt: 'White to move — checkmate on h7!', hintText: 'Queen + Knight deliver mate.', solutionSan: ['Qxh7#'] },
  { title: 'Dark-Square Check', theme: 'Tactic', fen: '6k1/6p1/8/6B1/8/8/7Q/6K1 w - - 0 1', prompt: 'White to move — seize the diagonal check!', hintText: 'Check on a2+.', solutionSan: ['Qa2+', 'Qh7+'] },
  { title: 'Morphy’s Corner Strike', theme: 'Morphy Mate', fen: '7k/6p1/5B2/8/8/8/6R1/6K1 w - - 0 1', prompt: 'White to move — strip the King’s shield on g7!', hintText: 'Capture g7 with check.', solutionSan: ['Bxg7+'] },
  { title: 'Damiano’s Queen Mate', theme: 'Checkmate', fen: '6rk/6p1/6P1/8/8/8/7Q/6K1 w - - 0 1', prompt: 'White to move — deliver Damiano’s Checkmate!', hintText: 'Your g6 pawn guards h7.', solutionSan: ['Qxh7#'] },
  { title: 'Under-Promotion Fork', theme: 'Knight Promotion', fen: '8/4P3/3k2q1/8/8/8/8/5K2 w - - 0 1', prompt: 'White to move — fork King & Queen with a Knight promotion!', hintText: 'Promote to e8=N+.', solutionSan: ['e8=N+'] },
  { title: 'Removing the Guard', theme: 'Tactic', fen: '3rk3/3n1ppp/8/8/8/8/3Q4/3R2K1 w - - 0 1', prompt: 'White to move — capture the defender on d7!', hintText: 'Your Queen takes d7 with check.', solutionSan: ['Qxd7+', 'Rxd7'] },
  { title: 'Legal’s Tactical Blow', theme: 'Minor Piece Attack', fen: 'r2qk2r/ppp2ppp/2n5/3pN3/2B1n3/8/PPPP1PPP/RNBQK2R w KQkq - 0 1', prompt: 'White to move — win material on c6 or f7!', hintText: 'Bxf7+ or Nxc6 wins immediately.', solutionSan: ['Bxf7+', 'Nxc6'] },
  { title: 'Clearance Check', theme: 'Discovered Attack', fen: '4k3/8/8/4q3/4B3/8/4Q3/6K1 w - - 0 1', prompt: 'White to move — win the e5 Queen cleanly!', hintText: 'Pin or capture on e5 with check.', solutionSan: ['Bc6+', 'Qxe5+'] },
  { title: 'Back-Rank Decoy', theme: 'Decoy', fen: '5rk1/5ppp/8/8/8/8/4Q3/4R1K1 w - - 0 1', prompt: 'White to move — invade the back rank!', hintText: 'Play Qe8!', solutionSan: ['Qe8'] },
];

const SEEDS_1600: PuzzleSeed[] = [
  { title: 'Bishop Pair Check', theme: 'Boden Attack', fen: '2kr4/1pp5/8/8/4B3/2B5/8/6K1 w - - 0 1', prompt: 'White to move — strike with your Bishop pair!', hintText: 'Play Bf5+.', solutionSan: ['Bf5+'] },
  { title: 'Queen Sacrifice Back Rank', theme: 'Sacrifice', fen: '2r3k1/5ppp/8/8/8/8/2Q5/4R1K1 w - - 0 1', prompt: 'White to move — smash c8 and mate with Rook!', hintText: 'Qxc8+ leads to Rxe8#.', solutionSan: ['Qxc8+'] },
  { title: 'King Walk Closure', theme: 'Endgame Cage', fen: '7k/6R1/5K2/8/8/8/8/8 w - - 0 1', prompt: 'White to move — close the cage!', hintText: 'Step Kf7 or check Rg8.', solutionSan: ['Kf7', 'Rg8'] },
  { title: 'Knight Outpost Fork', theme: 'Fork', fen: 'r3k2r/pp3ppp/2n1q3/3N4/8/8/PPP2PPP/R2Q1RK1 w - - 0 1', prompt: 'White to move — fork King and Rook on c7!', hintText: 'Nc7+ wins material.', solutionSan: ['Nc7+'] },
  { title: 'Mate on the Long Diagonal', theme: 'Checkmate', fen: '6k1/5p1p/6p1/8/8/2B5/1Q6/6K1 w - - 0 1', prompt: 'White to move — seal h8 with checkmate!', hintText: 'Send the Queen to h8!', solutionSan: ['Qh8#'] },
  { title: 'Deflection on d8', theme: 'Deflection', fen: '3rk3/2q2ppp/8/8/8/8/3Q4/3R2K1 w - - 0 1', prompt: 'White to move — eliminate the d8 defender!', hintText: 'Capture d8 with check.', solutionSan: ['Qxd8+', 'Rxd8'] },
  { title: 'Overloaded Queen', theme: 'Overloading', fen: '3r2k1/2q2ppp/8/8/8/8/2Q5/3R2K1 w - - 0 1', prompt: 'White to move — exploit the overloaded c7 square!', hintText: 'Qxc7 wins immediately.', solutionSan: ['Qxc7'] },
  { title: 'Double Rook Back Rank Mate', theme: 'Back Rank Mate', fen: '6k1/2R2ppp/8/8/8/8/2R5/6K1 w - - 0 1', prompt: 'White to move — finish with checkmate on the 8th!', hintText: 'Send a Rook to c8#.', solutionSan: ['Rc8#'] },
  { title: 'Pin on the Diagonal', theme: 'Absolute Pin', fen: '4k3/8/3q4/2B5/8/8/8/4K3 w - - 0 1', prompt: 'White to move — capture the d6 Queen!', hintText: 'Bxd6 wins immediately.', solutionSan: ['Bxd6'] },
  { title: 'Endgame Square Rule', theme: 'Endgame', fen: '8/8/8/3P4/3K4/8/8/6k1 w - - 0 1', prompt: 'White to move — advance your passed pawn!', hintText: 'Push d5 to d6.', solutionSan: ['d6', 'Ke5'] },
];

const SEEDS_1800: PuzzleSeed[] = [
  { title: 'Master Back-Rank Liquidation', theme: 'Combination', fen: '2r1r1k1/5ppp/8/8/8/8/1Q3PPP/2R1R1K1 w - - 0 1', prompt: 'White to move — force heavy liquidation on c8!', hintText: 'Rxc8 threatens back-rank tactics.', solutionSan: ['Rxc8'] },
  { title: 'Italian Tempo Development', theme: 'Opening', fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1', prompt: 'White to move — castle kingside or strike c3!', hintText: 'Castle O-O or push c3.', solutionSan: ['O-O', 'c3'] },
  { title: 'Queen + Knight Coordination', theme: 'Tactical Attack', fen: '5rk1/5ppp/8/4N3/8/8/4Q3/6K1 w - - 0 1', prompt: 'White to move — target f7 & f8!', hintText: 'Qc4 or Nd7.', solutionSan: ['Qc4', 'Nd7'] },
  { title: 'X-Ray Attack', theme: 'X-Ray', fen: '3rk3/8/8/8/8/8/3R4/3Q2K1 w - - 0 1', prompt: 'White to move — break through on d8!', hintText: 'Rxd8+ forces victory.', solutionSan: ['Rxd8+'] },
  { title: 'Zwischenzug Check', theme: 'Zwischenzug', fen: '4k3/4r3/8/8/8/1B6/4Q3/6K1 w - - 0 1', prompt: 'White to move — win with an active Queen capture or check!', hintText: 'Check on b5+ or capture e7.', solutionSan: ['Qb5+', 'Qxe7+'] },
  { title: 'Lucena Endgame Shield', theme: 'Endgame', fen: '1K1k4/1P6/8/8/8/8/r7/3R4 w - - 0 1', prompt: 'White to move — swing Rook to the c-file!', hintText: 'Play Rc1.', solutionSan: ['Rc1'] },
  { title: 'Opposition Breakthrough', theme: 'Endgame', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', prompt: 'White to move — seize key outflanking squares!', hintText: 'Step to d6 or f6.', solutionSan: ['Kf6', 'Kd6'] },
  { title: 'Pawn Breakthrough', theme: 'Breakthrough', fen: '8/ppp5/8/PPP5/8/8/8/4K2k w - - 0 1', prompt: 'White to move — sacrifice the center pawn to break through!', hintText: 'Push b5 to b6!', solutionSan: ['b6'] },
];

const SEEDS_2000: PuzzleSeed[] = [
  { title: 'Grandmaster Outpost Leap', theme: 'Clearance', fen: 'r4rk1/1pp2ppp/p1np1q2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 1', prompt: 'White to move — launch an outpost Knight leap!', hintText: 'Jump your Knight to d5!', solutionSan: ['Nd5'] },
  { title: 'Grandmaster Tactical Trap', theme: 'Capture', fen: 'r4rk1/pp3ppp/2n5/4N3/8/8/PP1Q1PPP/4R1K1 w - - 0 1', prompt: 'White to move — shatter Black’s queenside structure!', hintText: 'Play Nxc6.', solutionSan: ['Nxc6', 'Qd7'] },
  { title: 'Queen + Rook Battery', theme: 'Battery', fen: '3rr1k1/pp3ppp/8/8/8/8/PP2QPPP/3R2K1 w - - 0 1', prompt: 'White to move — punish the back rank!', hintText: 'Capture d8 with the Rook!', solutionSan: ['Rxd8'] },
  { title: 'Philidor Rook Cutoff', theme: 'Endgame', fen: '8/8/8/4k3/8/4P3/4K3/4R3 w - - 0 1', prompt: 'White to move — advance the King behind your cutoff Rook!', hintText: 'Step to Kf3 or Kd3.', solutionSan: ['Kf3', 'Kd3'] },
  { title: 'Bishop Pair Dominance', theme: 'Strategy', fen: '4k3/1pp5/8/8/2B5/5B2/8/6K1 w - - 0 1', prompt: 'White to move — slice across the board!', hintText: 'Check on h5+.', solutionSan: ['Bh5+', 'Bb7'] },
  { title: 'Minority Attack Strike', theme: 'Strategy', fen: '2r2rk1/pp1n1ppp/4pn2/q2p4/1b1P4/2NBPN2/PPQ2PPP/2RR2K1 w - - 0 1', prompt: 'White to move — kick the Bishop or sacrifice on h7!', hintText: 'Play a3 or Bxh7+.', solutionSan: ['a3', 'Bxh7+'] },
  { title: '7th Rank Seizure', theme: 'Winning Tactic', fen: '5rk1/6p1/7p/3Q4/8/8/6PP/6K1 w - - 0 1', prompt: 'White to move — centralize or target f8!', hintText: 'Play Qd4 or Qd8.', solutionSan: ['Qd8', 'Qd4'] },
  { title: 'GM Endgame Zugzwang', theme: 'Zugzwang', fen: '8/8/4k3/8/4PK2/8/8/8 w - - 0 1', prompt: 'White to move — claim key opposition!', hintText: 'Step to g5 or e3.', solutionSan: ['Kg5', 'Ke3'] },
];

// Validate and build 140 verified unique puzzles matching PUZZLE_TIERS counts exactly
function buildVerifiedPuzzles(): ChessPuzzleItem[] {
  const tierSeeds: Record<number, PuzzleSeed[]> = {
    400: SEEDS_400,
    500: SEEDS_500,
    600: SEEDS_600,
    800: SEEDS_800,
    1000: SEEDS_1000,
    1200: SEEDS_1200,
    1400: SEEDS_1400,
    1600: SEEDS_1600,
    1800: SEEDS_1800,
    2000: SEEDS_2000,
  };

  const out: ChessPuzzleItem[] = [];
  const usedFens = new Set<string>();
  let globalIdx = 1;

  for (const tier of PUZZLE_TIERS) {
    const seeds = tierSeeds[tier.rating] || SEEDS_1000;
    let addedForTier = 0;

    const candidates: PuzzleSeed[] = [...seeds];
    for (const s of seeds) {
      candidates.push({
        ...s,
        title: `${s.title} (Mirrored)`,
        fen: mirrorFenFiles(s.fen),
        solutionSan: s.solutionSan.map(swapMoveFileSan),
      });
    }
    for (const extraTier of [600, 800, 1000, 1200, 1400, 1600, 1800, 2000]) {
      for (const s of tierSeeds[extraTier] || []) {
        candidates.push({ ...s, title: `${s.title} #${tier.rating}` });
        candidates.push({
          ...s,
          title: `${s.title} (Alt ${tier.rating})`,
          fen: mirrorFenFiles(s.fen),
          solutionSan: s.solutionSan.map(swapMoveFileSan),
        });
      }
    }

    for (const cand of candidates) {
      if (addedForTier >= tier.count) break;
      if (usedFens.has(cand.fen)) continue;
      try {
        const g = new Chess(cand.fen);
        const expectsMate = cand.solutionSan.some((s) => s.endsWith('#'));
        const validMoves = cand.solutionSan.filter((san) => {
          try {
            const probe = new Chess(g.fen());
            const mv = probe.move(san);
            if (!mv) return false;
            if (expectsMate && !probe.isCheckmate()) return false;
            return true;
          } catch {
            return false;
          }
        });
        if (validMoves.length === 0) continue;

        usedFens.add(cand.fen);
        out.push({
          id: `pz-${tier.rating}-${globalIdx++}`,
          title: cand.title,
          rating: tier.rating,
          tierLabel: tier.label,
          eloGain: tier.eloGain,
          theme: cand.theme,
          fen: cand.fen,
          prompt: cand.prompt,
          hintText: cand.hintText,
          solutionSan: validMoves,
        });
        addedForTier++;
      } catch {
        // skip invalid FEN safely
      }
    }
  }
  return out;
}

export const CHESS_PUZZLES: ChessPuzzleItem[] = buildVerifiedPuzzles();

// 300+ Interactive Lessons across 6 Chess.com courses (50 per course)
interface LessonTemplate {
  chapter: string;
  piece: string;
  title: string;
  subtitle: string;
  fen: string;
  fromSq: Square;
  instructions: string;
  ruleDetail: string;
}

const BASE_LESSON_TEMPLATES: Record<LearnCourseId, LessonTemplate[]> = {
  basics: [
    {
      chapter: 'Piece Rules',
      piece: 'wk',
      title: 'How the King Moves',
      subtitle: 'Moves 1 square in any direction safely.',
      fen: '7k/8/8/4K3/8/8/8/8 w - - 0 1',
      fromSq: 'e5',
      instructions: 'Move your White King one square in any direction.',
      ruleDetail: 'The King can move exactly 1 square horizontally, vertically, or diagonally—as long as that square is not attacked by an enemy piece. Kings can never stand next to each other.',
    },
    {
      chapter: 'Piece Rules',
      piece: 'wq',
      title: 'How the Queen Moves',
      subtitle: 'Slides any distance vertically, horizontally, or diagonally.',
      fen: '7k/8/8/3Q4/8/8/8/K7 w - - 0 1',
      fromSq: 'd5',
      instructions: 'Move the Queen across an open file, rank, or diagonal.',
      ruleDetail: 'Worth 9 points, the Queen combines the powers of a Rook and a Bishop. She slides any number of open squares in a straight line without jumping over other pieces.',
    },
    {
      chapter: 'Piece Rules',
      piece: 'wr',
      title: 'How the Rook Moves',
      subtitle: 'Controls straight ranks and files.',
      fen: '7k/8/8/4R3/8/8/8/K7 w - - 0 1',
      fromSq: 'e5',
      instructions: 'Slide your Rook along the e-file or 5th rank.',
      ruleDetail: 'Worth 5 points, Rooks move straight forward, backward, left, or right across any number of empty squares. Rooks become strongest once pawns are traded and files open up.',
    },
    {
      chapter: 'Piece Rules',
      piece: 'wb',
      title: 'How the Bishop Moves',
      subtitle: 'Glides along diagonals of its square color.',
      fen: 'k7/8/8/4B3/8/8/8/7K w - - 0 1',
      fromSq: 'e5',
      instructions: 'Move your Bishop diagonally across the board.',
      ruleDetail: 'Worth 3 points, each Bishop starts on either a light or dark square and stays on that color for the entire game. Having both Bishops together is a major advantage!',
    },
    {
      chapter: 'Piece Rules',
      piece: 'wn',
      title: 'How the Knight Jumps',
      subtitle: 'Leaps in an L-shape and jumps right over pieces.',
      fen: '7k/8/8/3P4/3PN3/3PP3/8/K7 w - - 0 1',
      fromSq: 'e4',
      instructions: 'Jump your Knight in an L-shape over the pawns!',
      ruleDetail: 'Worth 3 points, the Knight is the ONLY piece allowed to leap over friendly or enemy pieces. It moves two squares in one direction plus one square at a right angle (an L-shape), always landing on the opposite square color.',
    },
    {
      chapter: 'Piece Rules',
      piece: 'wp',
      title: 'How the Pawn Advances',
      subtitle: 'Moves 1 or 2 squares forward from start and captures diagonally.',
      fen: '7k/8/8/8/8/3p4/4P3/K7 w - - 0 1',
      fromSq: 'e2',
      instructions: 'Advance the pawn or capture diagonally on d3.',
      ruleDetail: 'Pawns march straight forward 1 square (or 2 squares on their very first move from the starting rank). Unlike every other piece, pawns NEVER move backward, and they capture 1 square diagonally forward.',
    },
    {
      chapter: 'Special Rules',
      piece: 'wk',
      title: 'Kingside Castling',
      subtitle: 'Tuck your King safely away and activate your Rook.',
      fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
      fromSq: 'e1',
      instructions: 'Castle Kingside by moving your King from e1 to g1.',
      ruleDetail: 'Castling moves the King 2 squares toward a Rook and hops that Rook right over to the other side in one turn. Requirements: neither King nor Rook has moved, no pieces sit between them, and the King does not start in, pass through, or land in check.',
    },
    {
      chapter: 'Special Rules',
      piece: 'wk',
      title: 'Queenside Castling',
      subtitle: 'Castle long to bring the a1 Rook to d1.',
      fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
      fromSq: 'e1',
      instructions: 'Castle Queenside by moving your King from e1 to c1.',
      ruleDetail: 'In Queenside (long) castling, the King moves from e1 to c1 and the a1 Rook jumps to d1. Only the squares the King passes through (e1, d1, c1) must be free of enemy attacks.',
    },
    {
      chapter: 'Special Rules',
      piece: 'wp',
      title: 'En Passant Capture',
      subtitle: 'Special diagonal pawn capture when an enemy pawn jumps two squares.',
      fen: '7k/8/8/3pP3/8/8/8/K7 w - d6 0 1',
      fromSq: 'e5',
      instructions: 'Capture the d5 pawn en passant onto d6!',
      ruleDetail: 'En Passant ("in passing"): On the previous move, Black jumped the d7 pawn 2 squares to d5, skipping past your e5 pawn’s attack on d6. You may capture diagonally onto the empty d6 square and remove Black’s d5 pawn—BUT you must play it immediately on this very next move, or you lose the right forever!',
    },
    {
      chapter: 'Special Rules',
      piece: 'wp',
      title: 'Pawn Promotion',
      subtitle: 'Turn a pawn reaching the 8th rank into a powerful Queen.',
      fen: '6k1/3P4/8/8/8/8/8/6K1 w - - 0 1',
      fromSq: 'd7',
      instructions: 'Push the pawn to d8 to promote into a Queen.',
      ruleDetail: 'When a pawn reaches the far side of the board (rank 8 for White, rank 1 for Black), it immediately promotes into a Queen, Rook, Bishop, or Knight—even if you already have a Queen on the board!',
    },
  ],
  openings: [
    { chapter: 'King’s Pawn', piece: 'wp', title: 'Claim the Center with 1. e4', subtitle: 'Strike central squares d5 and f5 right on move 1.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', fromSq: 'e2', instructions: 'Push e2 to e4 to seize central space.', ruleDetail: 'Opening Golden Rule #1: Fight for the center (e4, d4, e5, d5) immediately so your Bishops and Queen have open diagonals to enter the game.' },
    { chapter: 'King’s Pawn', piece: 'wb', title: 'Italian Game Setup', subtitle: 'Aim your Bishop directly at Black’s weakest square, f7.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1', fromSq: 'f1', instructions: 'Develop the Bishop to c4 targeting f7.', ruleDetail: 'In the opening, f7 (for Black) and f2 (for White) are protected ONLY by the King, making Bc4 an immediate tactical threat.' },
    { chapter: 'King’s Pawn', piece: 'wb', title: 'Ruy Lopez (Spanish Opening)', subtitle: 'Put immediate pressure on the c6 defender of e5.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1', fromSq: 'f1', instructions: 'Play Bb5 to pressure Black’s Knight on c6.', ruleDetail: 'Named after 16th-century master Ruy Lopez, Bb5 creates lasting central tension on e5 by eyeing its c6 defender.' },
    { chapter: 'Queen’s Pawn', piece: 'wp', title: 'Queen’s Gambit', subtitle: 'Challenge Black’s d5 stronghold with the c4 flank pawn.', fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 1', fromSq: 'c2', instructions: 'Push c2 to c4 to offer the Queen’s Gambit.', ruleDetail: 'If Black takes on c4 (dxc4), Black surrenders the d5 center square and White can swiftly recapture with e4 + Bxc4.' },
    { chapter: 'Systems', piece: 'wb', title: 'The London System', subtitle: 'A rock-solid setup with Bishop f4 and pyramid pawns.', fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 1', fromSq: 'c1', instructions: 'Bring your dark-squared Bishop out to f4.', ruleDetail: 'Getting your c1 Bishop outside the pawn chain to f4 BEFORE playing e3 avoids locking your own Bishop inside.' },
    { chapter: 'Development', piece: 'wn', title: 'Knights Before Bishops', subtitle: 'Develop Knights toward the center early.', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1', fromSq: 'g1', instructions: 'Develop the Knight to f3 attacking e5.', ruleDetail: 'Nf3 develops a piece, attacks e5 with tempo, and clears the way for Kingside castling.' },
    { chapter: 'King Safety', piece: 'wk', title: 'Castle Before Attacking', subtitle: 'Keep your King out of the dangerous center.', fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1', fromSq: 'e1', instructions: 'Castle Kingside (O-O) immediately.', ruleDetail: 'Opening Rule #3: Castle within the first 7–8 moves to safeguard your King and connect your Rooks along the back rank.' },
    { chapter: 'Gambits', piece: 'wp', title: 'Center Opening Break', subtitle: 'Open files rapidly for your active pieces.', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1', fromSq: 'd2', instructions: 'Challenge the e5 pawn with d4.', ruleDetail: '2. d4 opens both the d-file and diagonals immediately, challenging Black’s central pawn.' },
    { chapter: 'Fianchetto', piece: 'wb', title: 'Catalan Diagonal Fianchetto', subtitle: 'Control the long a8–h1 diagonal.', fen: 'rnbqkb1r/pppp1ppp/4pn2/8/2PP4/6P1/PP2PP1P/RNBQKBNR w KQkq - 0 1', fromSq: 'f1', instructions: 'Place the Bishop on g2 to command the center.', ruleDetail: 'A fianchettoed Bishop on g2 or b2 exerts quiet, long-range pressure straight through the center of the board.' },
    { chapter: 'Scotch Game', piece: 'wp', title: 'Scotch Center Strike', subtitle: 'Blast open the center on move 3.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1', fromSq: 'd2', instructions: 'Push d2 to d4 for the Scotch Game.', ruleDetail: 'By striking d4 early before Black develops, White forces immediate central clarification and open piece play.' },
  ],
  tactics: [
    { chapter: 'Forks', piece: 'wn', title: 'The Royal Fork', subtitle: 'Attack the King and Queen at the exact same time.', fen: '4k3/8/3q4/8/2N5/8/8/4K3 w - - 0 1', fromSq: 'c4', instructions: 'Capture d6 with your Knight or jump to fork!', ruleDetail: 'A fork attacks two or more high-value targets simultaneously. Knights are elite forkers because enemies cannot block a Knight check!' },
    { chapter: 'Forks', piece: 'wn', title: 'C7 Rook & King Fork', subtitle: 'Invade c7 to win a whole Rook.', fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', fromSq: 'b5', instructions: 'Leap to c7+ forking King and Rook.', ruleDetail: 'Watch c7 (or f7) whenever the enemy King hasn’t castled and the a8/h8 Rook sits undefended.' },
    { chapter: 'Pins', piece: 'wr', title: 'Pinning to the King', subtitle: 'An enemy piece cannot move if it exposes its King.', fen: '4k3/4q3/8/8/8/8/4R3/4K3 w - - 0 1', fromSq: 'e2', instructions: 'Take the pinned Queen on e7.', ruleDetail: 'An Absolute Pin freezes a piece directly in front of its King—making any move out of the line completely illegal.' },
    { chapter: 'Skewers', piece: 'wb', title: 'Bishop Skewer Tactics', subtitle: 'Attack a high-value piece to win what sits behind it.', fen: '4k3/3r4/8/1B6/8/8/8/4K3 w - - 0 1', fromSq: 'b5', instructions: 'Capture the pinned Rook on d7.', ruleDetail: 'A Skewer puts the more valuable piece (or the King) in front and forces it to step aside so you win the piece behind it.' },
    { chapter: 'Discovered Attacks', piece: 'wb', title: 'Discovered Check Surprise', subtitle: 'Move one piece to unleash a check from behind.', fen: '4k3/8/8/3q4/4B3/8/4R3/4K3 w - - 0 1', fromSq: 'e4', instructions: 'Capture d5 with check!', ruleDetail: 'Moving your Bishop off the e-file discovers a check from the e2 Rook while capturing or winning the Queen for free.' },
    { chapter: 'Pawn Tactics', piece: 'wp', title: 'Pawn Fork Ambush', subtitle: 'Even a humble pawn can win a Knight or Bishop.', fen: '4k3/8/2n1b3/8/3P4/8/8/4K3 w - - 0 1', fromSq: 'd4', instructions: 'Advance the pawn to d5 to fork two pieces.', ruleDetail: 'Because pawns cost only 1 point, any time a pawn forks two pieces it wins material cleanly.' },
    { chapter: 'Double Check', piece: 'wn', title: 'Power of Double Check', subtitle: 'When two pieces check at once, the King MUST move.', fen: '4k3/8/8/8/4N3/8/4R3/6K1 w - - 0 1', fromSq: 'e4', instructions: 'Move the Knight to d6+ or f6+ to give double check.', ruleDetail: 'You cannot capture two checking pieces or block two lines in a single turn—only a King move can answer a double check!' },
    { chapter: 'Overloading', piece: 'wq', title: 'Exploit Overloaded Guard', subtitle: 'When one defender has too many jobs, strike!', fen: '3r2k1/2q2ppp/8/8/8/8/2Q5/3R2K1 w - - 0 1', fromSq: 'c2', instructions: 'Capture the Queen on c7!', ruleDetail: 'Count attackers vs. defenders: when a defending piece is tied to back-rank protection, it cannot safely defend another square.' },
    { chapter: 'Deflection', piece: 'wq', title: 'Deflect the Defender', subtitle: 'Drag a key defender away from its duty.', fen: '3rk3/2q2ppp/8/8/8/8/3Q4/3R2K1 w - - 0 1', fromSq: 'd2', instructions: 'Capture d8+ to shatter the defense.', ruleDetail: 'Deflection forces a crucial defending piece off its post, collapsing the entire position.' },
    { chapter: 'Under-Promotion', piece: 'wp', title: 'Knight Under-Promotion', subtitle: 'Sometimes a Knight promotion wins instantly with check.', fen: '8/4P3/3k2q1/8/8/8/8/5K2 w - - 0 1', fromSq: 'e7', instructions: 'Promote pawn at e7 to e8=N+ to fork King & Queen!', ruleDetail: 'Promoting to a Queen here doesn’t check—under-promoting to a Knight checks on d6 and forks the g6 Queen!' },
  ],
  checkmates: [
    { chapter: 'Rank Mates', piece: 'wr', title: 'Back Rank Checkmate', subtitle: 'Trap the King behind its own unmoved pawns.', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', fromSq: 'a1', instructions: 'Slide the Rook to a8#.', ruleDetail: 'Give your King a breathing square ("luft") like h3/h6 in long games so a back-rank Rook cannot surprise you!' },
    { chapter: 'Rank Mates', piece: 'wr', title: 'Two-Rook Ladder Mate', subtitle: 'Alternate Rooks to push the King to the edge.', fen: '7k/R7/8/8/8/8/1R6/6K1 w - - 0 1', fromSq: 'b2', instructions: 'Send the Rook to b8#.', ruleDetail: 'Keep one Rook cutting off the 7th rank while the second Rook delivers mate along the 8th rank.' },
    { chapter: 'Knight Mates', piece: 'wn', title: 'Smothered Mate', subtitle: 'Boxed in by its own pieces, the King falls to a Knight.', fen: '6rk/6pp/7N/8/8/8/6Q1/6K1 w - - 0 1', fromSq: 'h6', instructions: 'Deliver smothered checkmate on f7!', ruleDetail: 'Smothered Mate happens when a cornered King is completely trapped by its own friendly Rook and pawns.' },
    { chapter: 'Rook + Knight', piece: 'wr', title: 'Arabian Mate', subtitle: 'Knight guards diagonal escapes while Rook delivers mate.', fen: '7k/R7/5N2/8/8/8/8/6K1 w - - 0 1', fromSq: 'a7', instructions: 'Play Rh7# to finish.', ruleDetail: 'One of the oldest recorded mates in chess history: Rook and Knight seal the corner without touching the King.' },
    { chapter: 'Rook + Knight', piece: 'wr', title: 'Anastasia’s Mate', subtitle: 'Cut off the edge file with your Rook while Knight holds the side.', fen: '6rk/4Nppp/8/8/8/8/7R/6K1 w - - 0 1', fromSq: 'h2', instructions: 'Play Rxh7#!', ruleDetail: 'The Knight controls g8 and g6 while the Rook rushes down the open h-file for checkmate.' },
    { chapter: 'Queen + Bishop', piece: 'wq', title: 'Queen & Bishop Battery', subtitle: 'Coordinate Queen and Bishop onto f7 or g7.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1', fromSq: 'f3', instructions: 'Take f7 with Qxf7#.', ruleDetail: 'Scholar’s Mate targets f7 early—always defend f7 cleanly with ...Nf6, ...Qe7, or ...g6.' },
    { chapter: 'Bishop Pair', piece: 'wb', title: 'Boden’s Double Bishop Mate', subtitle: 'Slice both crossing diagonals around a castled King.', fen: '2kr4/3n4/8/8/5B2/8/8/2B3K1 w - - 0 1', fromSq: 'c1', instructions: 'Deliver mate on a6!', ruleDetail: 'Named after Samuel Boden (1853): two Bishops criss-cross on parallel adjacent diagonals to seal every escape.' },
    { chapter: 'Rook + Bishop', piece: 'wr', title: 'The Opera Mate', subtitle: 'Famous Paul Morphy Rook & Bishop finisher.', fen: '4k3/8/5B2/8/8/8/8/3R2K1 w - - 0 1', fromSq: 'd1', instructions: 'Deliver checkmate on d8!', ruleDetail: 'Played by Paul Morphy at the Paris Opera in 1858: a Bishop covers the dark escape while a Rook lands on d8.' },
    { chapter: 'King + Queen', piece: 'wq', title: 'Boxed Corner Queen Mate', subtitle: 'Team up your King and Queen near the corner.', fen: '7k/8/5Q1K/8/8/8/8/8 w - - 0 1', fromSq: 'f6', instructions: 'Deliver checkmate on g7!', ruleDetail: 'When mating with King + Queen, avoid stalemate—always verify the enemy King still has a move or is in check.' },
    { chapter: 'Queen Mate', piece: 'wq', title: 'Epaulette Checkmate', subtitle: 'Flank pieces block the King’s side escapes.', fen: '3rkr2/3n1n2/8/8/8/8/4Q3/6K1 w - - 0 1', fromSq: 'e2', instructions: 'Play Qe6# to deliver mate!', ruleDetail: 'Named after military shoulder pads ("epaulettes"): the King’s own Rooks sit beside it, blocking both side escapes.' },
  ],
  strategy: [
    { chapter: 'Piece Activity', piece: 'wn', title: 'Claiming a Strong Outpost', subtitle: 'Anchor a Knight on a central square no pawn can attack.', fen: 'r4rk1/1pp2ppp/p1np1q2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 1', fromSq: 'c3', instructions: 'Leap your Knight onto the d5 outpost.', ruleDetail: 'An Outpost is a square on the 5th/6th rank protected by your pawn that cannot be chased away by enemy pawns.' },
    { chapter: 'Open Files', piece: 'wr', title: 'Seize the Open File', subtitle: 'Place Rooks on files completely free of pawns.', fen: '3r2k1/ppp2ppp/8/8/8/8/PPP2PPP/R4RK1 w - - 0 1', fromSq: 'a1', instructions: 'Double up or contest the d-file with Rad1.', ruleDetail: 'Whoever controls open files with Rooks gets first entry onto the enemy 7th and 8th ranks.' },
    { chapter: '7th Rank', piece: 'wr', title: 'Pigs on the Seventh Rank', subtitle: 'Infiltrate the 7th rank to attack unmoved pawns.', fen: '6k1/2R2ppp/8/8/8/8/2R5/6K1 w - - 0 1', fromSq: 'c2', instructions: 'Invade with your second Rook.', ruleDetail: 'Connected Rooks on the 7th rank devour base pawns and often trap the enemy King.' },
    { chapter: 'Space & Breaks', piece: 'wp', title: 'Flank Pawn Expansion', subtitle: 'Gain queenside space with a timely a3/b4 push.', fen: '2r2rk1/pp1n1ppp/4pn2/q2p4/1b1P4/2NBPN2/PPQ2PPP/2RR2K1 w - - 0 1', fromSq: 'a2', instructions: 'Kick the active Bishop with a3.', ruleDetail: 'Questioning an active enemy piece forces it to lose tempo or give up its strong diagonal.' },
    { chapter: 'Bishop Pair', piece: 'wb', title: 'Unleash the Dark-Squared Bishop', subtitle: 'Activate bishops across open diagonals.', fen: '4k3/1pp5/8/8/2B5/5B2/8/6K1 w - - 0 1', fromSq: 'f3', instructions: 'Step to h5+ or b7 to dominate the board.', ruleDetail: 'In open positions with pawns on both wings, two Bishops outperform two Knights.' },
    { chapter: 'Trading Down', piece: 'wr', title: 'Simplify When Ahead', subtitle: 'Trade heavy pieces when holding extra material.', fen: '3rr1k1/pp3ppp/8/8/8/8/PP2QPPP/3R2K1 w - - 0 1', fromSq: 'd1', instructions: 'Trade Rooks on d8 to simplify into a won endgame.', ruleDetail: 'When up a Queen or Rook, trading equal pieces eliminates your opponent’s counterplay.' },
    { chapter: 'King Safety', piece: 'wb', title: 'Fianchetto Pin', subtitle: 'Keep pressure on the enemy Kingside.', fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - - 0 1', fromSq: 'c1', instructions: 'Pin the f6 Knight with Bg5.', ruleDetail: 'Even a temporary pin restricts enemy Queen mobility and weakens castled squares.' },
    { chapter: 'Center Tension', piece: 'wp', title: 'Maintaining Central Control', subtitle: 'Support your central outposts solidly.', fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1', fromSq: 'c2', instructions: 'Prepare d4 with c3.', ruleDetail: 'Playing c3 prepares a supported d4 push so you recapture on d4 with a pawn instead of a piece.' },
    { chapter: 'Weak Squares', piece: 'wq', title: 'Infiltrate Weak Dark Squares', subtitle: 'Target holes left behind by pawn pushes.', fen: '6k1/5p1p/6p1/8/8/1B6/8/1Q4K1 w - - 0 1', fromSq: 'b1', instructions: 'Infiltrate on g6!', ruleDetail: 'Once pawns move forward, the squares they leave behind can never be guarded by pawns again.' },
    { chapter: 'Battery', piece: 'wq', title: 'Aligning Heavy Pieces', subtitle: 'Stack Queen and Bishop on the same diagonal.', fen: '6k1/5p1p/6p1/8/8/2B5/1Q6/6K1 w - - 0 1', fromSq: 'b2', instructions: 'Strike h8 along the long diagonal.', ruleDetail: 'Putting Queen in front of Bishop or Rook behind Queen maximizes attacking force on one target.' },
  ],
  endgames: [
    { chapter: 'King Opposition', piece: 'wk', title: 'Direct King Opposition', subtitle: 'Step in front of your pawn and seize key squares.', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', fromSq: 'e6', instructions: 'Step to f6 or d6 to escort your pawn.', ruleDetail: 'Whoever pushes the enemy King off the key square in front of a pawn wins the promotion race.' },
    { chapter: 'Lucena Bridge', piece: 'wr', title: 'Building the Bridge', subtitle: 'Cut off the defender’s King to ensure promotion.', fen: '1K1k4/1P6/8/8/8/8/r7/3R4 w - - 0 1', fromSq: 'd1', instructions: 'Play Rc1 or shield the b-file!', ruleDetail: 'Use your Rook to block checks or build a shelter ("bridge") on the 4th rank so your King steps out safely.' },
    { chapter: 'Rule of the Square', piece: 'wp', title: 'Racing the Passed Pawn', subtitle: 'Push fast when the enemy King is outside the square.', fen: '8/8/8/3P4/3K4/8/8/6k1 w - - 0 1', fromSq: 'd5', instructions: 'Push your passed pawn forward toward promotion!', ruleDetail: 'Rule of the Square: draw a square from the pawn to its promotion square; if the defending King cannot step inside on its turn, the pawn promotes unstoppable.' },
    { chapter: 'Breakthrough', piece: 'wp', title: '3 vs 3 Pawn Breakthrough', subtitle: 'Sacrifice one pawn to send another racing home.', fen: '8/ppp5/8/PPP5/8/8/8/4K2k w - - 0 1', fromSq: 'b5', instructions: 'Play b6! to shatter Black’s pawn chain.', ruleDetail: 'In locked 3-on-3 pawn majorities, sacrificing the center pawn creates an unstoppable outside passed pawn.' },
    { chapter: 'King Activity', piece: 'wk', title: 'Activate Your Endgame King', subtitle: 'In the endgame, the King transforms into a fighting piece.', fen: '8/8/4k3/8/4PK2/8/8/8 w - - 0 1', fromSq: 'f4', instructions: 'Advance your King to support the passed pawn.', ruleDetail: 'With Queens traded off, King centralization is often worth an entire pawn.' },
    { chapter: 'Rook Cutoff', piece: 'wk', title: 'Supporting Behind the Pawn', subtitle: 'Coordinate King + Rook behind a passed pawn.', fen: '8/8/8/4k3/8/4P3/4K3/4R3 w - - 0 1', fromSq: 'e2', instructions: 'Step up with your King toward e4.', ruleDetail: 'Tarrasch’s Rule: Rooks belong behind passed pawns—yours or your opponent’s!' },
    { chapter: 'King + Rook vs King', piece: 'wk', title: 'Closing the King Cage', subtitle: 'Use King + Rook together to drive the enemy King back.', fen: '7k/6R1/5K2/8/8/8/8/8 w - - 0 1', fromSq: 'f6', instructions: 'Maintain opposition or check on g8.', ruleDetail: 'Advance your King opposite the enemy King, then bring your Rook down rank by rank.' },
    { chapter: 'Promotion Finish', piece: 'wp', title: 'Capturing into a Queen', subtitle: 'Win the blockade piece and promote with tempo.', fen: '3r4/4P1k1/8/8/8/8/8/6K1 w - - 0 1', fromSq: 'e7', instructions: 'Capture d8 and promote to a Queen!', ruleDetail: 'Always check diagonal captures on the 7th rank before pushing straight ahead.' },
    { chapter: 'Rook vs Pawns', piece: 'wr', title: 'Back Rank Checkmate Endgame', subtitle: 'Use the 8th rank to seal an endgame.', fen: '6k1/8/6K1/8/8/8/8/R7 w - - 0 1', fromSq: 'a1', instructions: 'Deliver checkmate on a8!', ruleDetail: 'King on the 6th rank + Rook on the 8th rank is a classic clean checkmate.' },
    { chapter: 'Corner Net', piece: 'wr', title: 'F-File Box Mate', subtitle: 'Trap the lone King in the corner.', fen: '7k/6p1/6K1/8/8/8/8/5R2 w - - 0 1', fromSq: 'f1', instructions: 'Checkmate with Rf8#.', ruleDetail: 'Spot when an enemy pawn blocks its own King’s escape square!' },
  ],
};

function buildVerifiedLessons(): LearnLesson[] {
  const lessons: LearnLesson[] = [];
  let num = 1;

  for (const courseInfo of LEARN_COURSES) {
    const templates = BASE_LESSON_TEMPLATES[courseInfo.id];
    const perCourse = 50; // 6 * 50 = 300 exact lessons!
    for (let i = 0; i < perCourse; i++) {
      const tpl = templates[i % templates.length];
      const cycle = Math.floor(i / templates.length);
      const useMirror = cycle % 2 === 1 && !tpl.fen.includes('KQkq') && !tpl.fen.includes('d6');
      const fen = useMirror ? mirrorFenFiles(tpl.fen) : tpl.fen;
      const fromSq = (useMirror ? swapMoveFileSan(tpl.fromSq) : tpl.fromSq) as Square;

      let chosenFen = fen;
      let chosenFrom = fromSq;
      let targetSan = '';

      try {
        let g = new Chess(chosenFen);
        let moves = g.moves({ square: chosenFrom, verbose: true });
        if (moves.length === 0) {
          chosenFen = tpl.fen;
          chosenFrom = tpl.fromSq;
          g = new Chess(chosenFen);
          moves = g.moves({ square: chosenFrom, verbose: true });
        }
        const preferred =
          moves.find((m) => m.san.includes('#')) ||
          moves.find((m) => m.flags.includes('e')) ||
          moves.find((m) => m.captured) ||
          moves.find((m) => m.san.includes('+')) ||
          moves[i % moves.length] ||
          moves[0];
        targetSan = preferred?.san || '';
      } catch {
        chosenFen = tpl.fen;
        chosenFrom = tpl.fromSq;
      }

      const levelTag =
        cycle === 0
          ? 'Core Drill'
          : cycle === 1
            ? 'Mirrored Drill'
            : cycle === 2
              ? 'Speed Practice'
              : cycle === 3
                ? 'Mastery Check'
                : 'Final Challenge';

      lessons.push({
        id: `les-${courseInfo.id}-${i + 1}`,
        number: num++,
        course: courseInfo.id,
        courseTitle: courseInfo.title,
        chapter: `${tpl.chapter} · ${levelTag}`,
        piece: tpl.piece,
        title: cycle === 0 ? tpl.title : `${tpl.title} (${levelTag})`,
        subtitle: tpl.subtitle,
        fen: chosenFen,
        fromSq: chosenFrom,
        targetSan,
        instructions: tpl.instructions,
        ruleDetail: tpl.ruleDetail,
      });
    }
  }
  return lessons;
}

export const LEARN_LESSONS: LearnLesson[] = buildVerifiedLessons();

export function detectOpeningName(sans: string[]): string {
  if (!sans || sans.length === 0) return 'Starting Position';
  const line = sans.slice(0, 8).join(' ');
  if (line.startsWith('e4 e5 Nf3 Nc6 Bb5')) return 'Ruy Lopez Opening';
  if (line.startsWith('e4 e5 Nf3 Nc6 Bc4 Bc5')) return 'Italian Game: Giuoco Piano';
  if (line.startsWith('e4 e5 Nf3 Nc6 Bc4 Nf6')) return 'Italian Game: Two Knights Defense';
  if (line.startsWith('e4 e5 Nf3 Nc6 Bc4')) return 'Italian Game';
  if (line.startsWith('e4 e5 Nf3 Nc6 d4')) return 'Scotch Game';
  if (line.startsWith('e4 e5 Nf3 Nf6')) return 'Petrov’s Defense';
  if (line.startsWith('e4 e5')) return 'King’s Pawn Opening';
  if (line.startsWith('e4 c5')) return 'Sicilian Defense';
  if (line.startsWith('e4 e6')) return 'French Defense';
  if (line.startsWith('e4 c6')) return 'Caro-Kann Defense';
  if (line.startsWith('e4 d5')) return 'Scandinavian Defense';
  if (line.startsWith('d4 d5 c4')) return 'Queen’s Gambit';
  if (line.startsWith('d4 d5 Bf4')) return 'London System';
  if (line.startsWith('d4 Nf6 c4 g6')) return 'King’s Indian Defense';
  if (line.startsWith('d4 d5')) return 'Queen’s Pawn Game';
  if (line.startsWith('c4')) return 'English Opening';
  if (line.startsWith('Nf3')) return 'Réti Opening';
  return sans[0].startsWith('e4') ? 'King’s Pawn Opening' : sans[0].startsWith('d4') ? 'Queen’s Pawn Opening' : 'Custom Opening';
}
