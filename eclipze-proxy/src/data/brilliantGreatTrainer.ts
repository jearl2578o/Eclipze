import { Chess, Square } from 'chess.js';

export type TrainerMoveRank = 'brilliant' | 'great';

export type TrainerPatternCategory =
  | 'Sacrifice'
  | 'Decoy / Deflection'
  | 'Mate Net'
  | 'Pawn Breakthrough'
  | 'Only Move'
  | 'Zwischenzug'
  | 'Under-Promotion'
  | 'Saving Defense';

export interface BrilliantGreatDrill {
  id: string;
  rank: TrainerMoveRank;
  title: string;
  subtitle: string;
  pattern: TrainerPatternCategory;
  difficulty: 'Foundations' | 'Club' | 'Advanced' | 'Master';
  targetTimeSec: number;
  fen: string;
  /** Full alternating line starting with the player's move (even index = player, odd = forced reply). */
  solutionSan: string[];
  /** Clue 1: What screams to look for a !! or ! move here (doesn't give away the move). */
  radarClue: string;
  /** Clue 2: Square of the piece to examine first. */
  hintPieceSq: Square;
  /** Clue 3: Full blueprint explaining the forcing sequence. */
  blueprint: string;
  /** Explanation shown immediately after solving. */
  whyExplanation: string;
  /** Explains what happens if the opponent declines or why the sacrifice/only-move is completely sound. */
  opponentTrap: string;
  /** Optional custom feedback if player plays a tempting-but-weaker move. */
  temptingMistakes?: Record<string, string>;
}

export interface RadarChecklistStep {
  step: number;
  title: string;
  seconds: string;
  tag: 'BOTH' | '!!' | '!';
  prompt: string;
  lookFor: string[];
}

export interface PatternCheatCard {
  id: string;
  rank: TrainerMoveRank;
  name: string;
  category: TrainerPatternCategory;
  clue: string;
  formula: string;
  speedTip: string;
  example: string;
}

export const RADAR_CHECKLIST: RadarChecklistStep[] = [
  {
    step: 1,
    title: 'Scan Loose Targets & King Traps',
    seconds: '0–3s',
    tag: 'BOTH',
    prompt: 'Before calculating a single move, sweep the board for structural red flags.',
    lookFor: [
      'A King with no breathing square ("luft") trapped behind its own pawns',
      'One defender guarding two critical squares or pieces (overloaded)',
      'Undefended pieces (LPDO — Loose Pieces Drop Off)',
      'Two major pieces aligned on the same file, rank, or diagonal',
    ],
  },
  {
    step: 2,
    title: 'Run Checks, Captures, Threats (In Order)',
    seconds: '3–7s',
    tag: 'BOTH',
    prompt: 'Most !! and ! moves hide inside forcing moves. Force yourself to check them first.',
    lookFor: [
      'Every legal check — even crazy-looking checks that hang your Queen!',
      'Captures that remove a defender or rip open the King’s pawn shield',
      'Quiet moves that create an unstoppable threat (mate-in-1 or trapped Queen)',
    ],
  },
  {
    step: 3,
    title: 'Test the "Illegal-Looking" Sacrifice',
    seconds: '7–11s',
    tag: '!!',
    prompt: 'If a check or capture loses material at first glance, do NOT dismiss it — check their ONLY reply.',
    lookFor: [
      'After my Queen/Rook/Bishop sacrifice, is their capture forced?',
      'Does removing their piece deflect a guard, clear a line, or smother their King?',
      'Classic triggers: back-rank deflection, h7 Greek Gift, Qg8+ smothered, Qxc6+ Boden',
    ],
  },
  {
    step: 4,
    title: 'Check the "Only Move" Rescue or Killer',
    seconds: '11–13s',
    tag: '!',
    prompt: 'When you are under attack or a tactic looks "almost working", hunt for a single lifeline.',
    lookFor: [
      'Zwischenzug: insert a forcing check BEFORE recapturing the piece',
      'Under-promotion (e8=N+!) when promoting to a Queen fails to fork or check',
      'One square that stops mate, grabs opposition, or saves the position',
    ],
  },
  {
    step: 5,
    title: 'Run the 2-Second Blunder Filter',
    seconds: '13–15s',
    tag: 'BOTH',
    prompt: 'Confirm your opponent has NO sneaky escape before hitting the move.',
    lookFor: [
      'Can they ignore the sacrifice and deliver checkmate first?',
      'Can they capture your attacking piece with check?',
      'If they decline your sacrifice, are you still clearly winning?',
    ],
  },
];

export const PATTERN_CHEAT_CARDS: PatternCheatCard[] = [
  {
    id: 'pat-smother',
    rank: 'brilliant',
    name: 'Philidor Smothered Queen Sac',
    category: 'Mate Net',
    clue: 'Cornered King boxed by its own Rook + pawns, with your Knight eyeing f7.',
    formula: 'Qg8+!! Rxg8 → Nf7#',
    speedTip: 'Whenever your Knight checks on h6/f7 and your Queen touches the a2–g8 diagonal, scan Qg8+ instantly.',
    example: 'Qg8+ Rxg8 Nf7#',
  },
  {
    id: 'pat-opera',
    rank: 'brilliant',
    name: 'Opera Back-Rank Deflection',
    category: 'Decoy / Deflection',
    clue: 'Enemy King trapped on e8/g8 while a Bishop cuts off escape and your Rook stares down the open file.',
    formula: 'Qb8+!! Nxb8 → Rd8#',
    speedTip: 'Count defenders of the back rank. If sacrificing the Queen pulls the last defender away, mate is forced.',
    example: 'Qb8+ Nxb8 Rd8#',
  },
  {
    id: 'pat-anastasia',
    rank: 'brilliant',
    name: 'Anastasia H-File Sac',
    category: 'Sacrifice',
    clue: 'Knight on e7/e2 controls the g8 and g6 escape squares around a cornered King.',
    formula: 'Rxh7+!! Kxh7 → Qh5#',
    speedTip: 'The instant your Knight hits e7 opposite a h8/g8 King, check Rxh7+ and Qxh7+ immediately.',
    example: 'Rxh7+ Kxh7 Qh5#',
  },
  {
    id: 'pat-boden',
    rank: 'brilliant',
    name: 'Boden Crossing Bishop Sac',
    category: 'Sacrifice',
    clue: 'Castled Queenside King with two unopposed Bishops aiming across adjacent diagonals.',
    formula: 'Qxc6+!! bxc6 → Ba6#',
    speedTip: 'Look for a pawn/piece blocking your diagonal — sacrifice the Queen right on c6 to open the crossfire.',
    example: 'Qxc6+ bxc6 Ba6#',
  },
  {
    id: 'pat-greek',
    rank: 'brilliant',
    name: 'Greek Gift (Bxh7+!!)',
    category: 'Sacrifice',
    clue: 'Castled King has NO Knight on f6, your Bishop stares at h7, Knight reaches g5, Queen reaches h5/g4.',
    formula: 'Bxh7+!! Kxh7 → Ng5+ → Qh5/Qg4',
    speedTip: 'Missing f6 defender + Bishop on d3 + Knight on f3 = scan Bxh7+ automatically every move.',
    example: 'Bxh7+ Kxh7 Ng5+ Kg6 Qg4',
  },
  {
    id: 'pat-breakthrough',
    rank: 'brilliant',
    name: '3v3 Pawn Breakthrough',
    category: 'Pawn Breakthrough',
    clue: 'Locked opposite pawn chains where your King can’t help yet, and pawns are one step from exploding.',
    formula: 'b6!! cxb6 → a6! (or axb6 → c6!)',
    speedTip: 'Push the middle pawn straight into two captures — the remaining flank pawn races past the King.',
    example: 'b6 cxb6 a6',
  },
  {
    id: 'pat-damiano',
    rank: 'brilliant',
    name: 'Damiano Rook Sac',
    category: 'Mate Net',
    clue: 'Advanced g6 pawn cuts off f7/h7 while your Rook & Queen share the open h-file.',
    formula: 'Rh8+!! Kxh8 → Qh3+ → Qh7#',
    speedTip: 'When a g6 pawn freezes the King’s shield, test Rook sacrifices on h8 immediately.',
    example: 'Rh8+ Kxh8 Qh3+ Kg8 Qh7#',
  },
  {
    id: 'pat-legals',
    rank: 'brilliant',
    name: 'Legal’s Queen Sac Trap',
    category: 'Decoy / Deflection',
    clue: 'Enemy Bishop pins your Knight to the Queen while f7 is weak and your Knight can capture on e5.',
    formula: 'Nxe5!! Bxd1 → Bxf7+ Ke7 → Nd5#',
    speedTip: 'When Black pins Nf3 with ...Bg4 before castling, check if Nxe5! leads to a forced f7 mate.',
    example: 'Nxe5 Bxd1 Bxf7+ Ke7 Nd5#',
  },
  {
    id: 'pat-zwischen',
    rank: 'great',
    name: 'Zwischenzug (In-Between Check)',
    category: 'Zwischenzug',
    clue: 'You’re about to trade pieces evenly — pause and check if you have a forcing check FIRST.',
    formula: 'Check with tempo! → forced reply → recapture cleanly',
    speedTip: 'Train yourself never to recapture on autopilot. Spend 2 seconds checking all checks first.',
    example: 'Bb5+ Ke7 Rxd6',
  },
  {
    id: 'pat-underpromo',
    rank: 'great',
    name: 'Knight Under-Promotion Fork',
    category: 'Under-Promotion',
    clue: 'Your pawn promotes on the 8th rank while the enemy King and Queen sit on Knight-fork squares.',
    formula: 'e8=N+! (forks King & Queen)',
    speedTip: 'Before clicking Queen promotion, glance one second to see if a Knight landing checks the King.',
    example: 'e8=N+ Ke7 Nxf6',
  },
  {
    id: 'pat-discovered',
    rank: 'great',
    name: 'Discovered Check Sniper',
    category: 'Only Move',
    clue: 'Your piece stands in front of your Rook/Queen aligned directly with the enemy King.',
    formula: 'Move blocker with threat/attack! → King forced away → win Queen',
    speedTip: 'X-ray lines through your own pieces first — moving the blocker creates two threats at once.',
    example: 'Nf5+ Kd7 Nxd6',
  },
  {
    id: 'pat-opposition',
    rank: 'great',
    name: 'King Opposition',
    category: 'Only Move',
    clue: 'King + pawn vs lone King endgame where pushing the pawn too fast stalemates or draws.',
    formula: 'March your King IN FRONT of the pawn (key squares)',
    speedTip: 'If your King lands 2 ranks ahead of the pawn in opposition, promotion is guaranteed.',
    example: 'Kd6 Kd8 e6',
  },
  {
    id: 'pat-lucena',
    rank: 'great',
    name: 'Lucena Cutoff / Bridge',
    category: 'Only Move',
    clue: 'Your pawn reached the 7th rank with your King blocking it and the enemy Rook cutting you off.',
    formula: 'Cut off the enemy King laterally with your Rook first!',
    speedTip: 'One quiet Rook move holding the c-file turns a tricky rook endgame into a routine win.',
    example: 'Rc1!',
  },
  {
    id: 'pat-luft',
    rank: 'great',
    name: 'Anti-Mate Saving Defense',
    category: 'Saving Defense',
    clue: 'Back rank is sealed with no escape squares and an enemy Rook threatens an instant mate.',
    formula: 'Create luft (h3/g3) or step Kf1 before counter-attacking!',
    speedTip: 'Check your opponent’s mate threat on EVERY turn before chasing your own attack.',
    example: 'g3! / Kf1!',
  },
];

const RAW_DRILLS: BrilliantGreatDrill[] = [
  // ===================== 12 BRILLIANT (!!) SACRIFICES =====================
  {
    id: 'bg-br-1',
    rank: 'brilliant',
    title: 'Philidor’s Legacy (Smothered Queen Sac)',
    subtitle: 'Give away your Queen on g8 to trap the King in its own prison.',
    pattern: 'Mate Net',
    difficulty: 'Club',
    targetTimeSec: 10,
    fen: '5r1k/6pp/7N/8/2Q5/8/8/6K1 w - - 0 1',
    solutionSan: ['Qg8+', 'Rxg8', 'Nf7#'],
    radarClue: 'Black’s King on h8 is completely sealed by g7/h7, and your Knight can reach f7 with mate if g8 gets blocked.',
    hintPieceSq: 'c4',
    blueprint: 'Play 1. Qg8+! Black cannot take with the King (protected by Nh6!), so 1...Rxg8 is forced. Then 2. Nf7# smothers the King.',
    whyExplanation: 'Qg8+!! is a textbook Brilliant sacrifice: you give up your 9-point Queen directly onto an attacked square because Nh6 guards g8 and forces the Rook onto the escape square, setting up an unstoppable Smothered Mate.',
    opponentTrap: 'If Black doesn’t have Rxg8? There are no other legal moves — Black is forced straight into checkmate!',
    temptingMistakes: {
      'Nf7+': 'Good idea, but 1...Rxf7 trades into a weaker line or ...Kg8 escapes — wait, here 1. Qg8+!! is forced mate in 2!',
    },
  },
  {
    id: 'bg-br-2',
    rank: 'brilliant',
    title: 'Paul Morphy’s Opera Game Finish',
    subtitle: 'The most famous Queen sacrifice in chess history (Paris, 1858).',
    pattern: 'Decoy / Deflection',
    difficulty: 'Club',
    targetTimeSec: 10,
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
    solutionSan: ['Qb8+', 'Nxb8', 'Rd8#'],
    radarClue: 'Your g5 Bishop seals off d8/e7 while the d7 Knight is the ONLY defender guarding the d8 back rank.',
    hintPieceSq: 'b3',
    blueprint: 'Play 1. Qb8+! Deflect the Knight off d7 with 1...Nxb8, then crash down with 2. Rd8#!',
    whyExplanation: 'Qb8+!! is pure deflection magic. The Black Knight on d7 is overloaded — it blocks the d-file AND keeps the King safe on e8. Sacrificing the Queen forces it away so Rd8# ends the game instantly.',
    opponentTrap: 'Black has zero alternative — Nxb8 is the only legal move, walking straight into Opera Mate.',
  },
  {
    id: 'bg-br-3',
    rank: 'brilliant',
    title: 'Anastasia’s Rook Sacrifice',
    subtitle: 'Rip open the h-file with a devastating Rook sacrifice.',
    pattern: 'Sacrifice',
    difficulty: 'Foundations',
    targetTimeSec: 8,
    fen: '5r1k/4Nppp/8/8/8/8/4Q2R/6K1 w - - 0 1',
    solutionSan: ['Rxh7+', 'Kxh7', 'Qh5#'],
    radarClue: 'Your Knight on e7 already cuts off g8 and g6. All you need is to yank the h7 pawn open so your Queen lands on h5.',
    hintPieceSq: 'h2',
    blueprint: 'Play 1. Rxh7+! Forcing 1...Kxh7, clearing the h-file for 2. Qh5#!',
    whyExplanation: 'Rxh7+!! removes the King’s shield and forces the King into the mating square where the Knight seals every single escape along the g-file.',
    opponentTrap: 'Black cannot decline — Rxh7+ is check and the h7 pawn cannot leave without opening mate.',
  },
  {
    id: 'bg-br-4',
    rank: 'brilliant',
    title: 'Boden’s Crossing Queen Sacrifice',
    subtitle: 'Sacrifice your Queen to unleash two criss-crossing Bishops.',
    pattern: 'Sacrifice',
    difficulty: 'Advanced',
    targetTimeSec: 12,
    fen: '2kr4/pp1n1ppp/2p5/8/5B2/3B1Q2/PPP2PPP/6K1 w - - 0 1',
    solutionSan: ['Qxc6+', 'bxc6', 'Ba6#'],
    radarClue: 'Black’s Queenside King sits on a dark-diagonal minefield with your f4 Bishop already slicing c7 and b8.',
    hintPieceSq: 'f3',
    blueprint: 'Play 1. Qxc6+! Force 1...bxc6, opening the f1–a6 diagonal for 2. Ba6#!',
    whyExplanation: 'Qxc6+!! destroys the pawn shield blocking your light-squared Bishop. Once the b7 pawn recaptures, both Bishops cross like laser beams for Boden’s Checkmate.',
    opponentTrap: 'If Black declines? There is no escape square — bxc6 is the only legal move!',
  },
  {
    id: 'bg-br-5',
    rank: 'brilliant',
    title: 'Damiano’s Rook Sacrifice',
    subtitle: 'Sacrifice a Rook on the edge square to force a Queen checkmate.',
    pattern: 'Mate Net',
    difficulty: 'Club',
    targetTimeSec: 10,
    fen: '5rk1/5p2/6P1/8/8/8/6Q1/6KR w - - 0 1',
    solutionSan: ['Rh8+', 'Kxh8', 'Qh3+', 'Kg8', 'Qh7#'],
    radarClue: 'Your g6 pawn cuts off f7 and h7 like iron bars. Look at how to clear the h-file so your Queen crashes down.',
    hintPieceSq: 'h1',
    blueprint: 'Play 1. Rh8+! Kxh8 2. Qh3+ Kg8 3. Qh7# — unstoppable checkmate because the g6 pawn guards h7!',
    whyExplanation: 'Rh8+!! gives up a Rook to drag the King onto the open h-file. Notice why Qh3+ beats quiet moves: it forces the King right back to g8 with zero defense.',
    opponentTrap: 'Black is forced to accept Kxh8; refusing allows mate even faster.',
  },
  {
    id: 'bg-br-6',
    rank: 'brilliant',
    title: 'Arabian Queen Sacrifice',
    subtitle: 'Trade your Queen for a forced Rook-and-Knight corner checkmate.',
    pattern: 'Mate Net',
    difficulty: 'Club',
    targetTimeSec: 9,
    fen: '6k1/5pp1/5N2/7Q/8/8/6R1/6K1 w - - 0 1',
    solutionSan: ['Qh8+', 'Kxh8', 'Rh2#'],
    radarClue: 'Your Knight on f6 freezes the corner squares. Check what happens if the King is dragged onto h8.',
    hintPieceSq: 'h5',
    blueprint: 'Play 1. Qh8+! Force 1...Kxh8, then deliver checkmate along the empty h-file with 2. Rh2#!',
    whyExplanation: 'Many players blindly try to save their Queen or play Rxg7+. Qh8+!! is far cleaner — dragging the King to h8 puts it straight into a forced Rook mate.',
    opponentTrap: 'Black has no other legal move except Kxh8.',
  },
  {
    id: 'bg-br-7',
    rank: 'brilliant',
    title: 'Back-Rank Queen Deflection (Qxd8)',
    subtitle: 'Smash the defender on d8 to win with the Rook behind.',
    pattern: 'Decoy / Deflection',
    difficulty: 'Foundations',
    targetTimeSec: 8,
    fen: '3rr1k1/5ppp/8/8/8/3Q4/5PPP/3R2K1 w - - 0 1',
    solutionSan: ['Qxd8', 'Rxd8', 'Rxd8#'],
    radarClue: 'Black’s back rank has NO breathing square ("luft") and your Rook backs up your Queen along the d-file.',
    hintPieceSq: 'd3',
    blueprint: 'Play 1. Qxd8! Black recaptures 1...Rxd8, and your Rook finishes with 2. Rxd8#!',
    whyExplanation: 'Qxd8!! looks like a blunder hanging your Queen for a Rook — until you count defenders on the back rank! Because your d1 Rook reinforces d8, Black’s entire back rank collapses.',
    opponentTrap: 'Even if Black ignores Qxd8, they are down a full Rook and still facing mate on e8/d8.',
  },
  {
    id: 'bg-br-8',
    rank: 'brilliant',
    title: 'The E-File Queen Sacrifice',
    subtitle: 'Eliminate both back-rank rooks by sacrificing your Queen first.',
    pattern: 'Decoy / Deflection',
    difficulty: 'Club',
    targetTimeSec: 9,
    fen: 'r3r1k1/5ppp/8/8/8/4Q3/5PPP/4R1K1 w - - 0 1',
    solutionSan: ['Qxe8+', 'Rxe8', 'Rxe8#'],
    radarClue: 'Two Black Rooks seem to lock down the 8th rank — count attackers vs defenders on e8.',
    hintPieceSq: 'e3',
    blueprint: 'Play 1. Qxe8+! Rxe8 2. Rxe8# — a textbook two-attacker battery breaking a boxed King.',
    whyExplanation: 'Your Queen clears the first Rook with check, forcing Black’s a8 Rook to leave the corner and walk right into your e1 Rook’s checkmate.',
    opponentTrap: 'If Black declines? Wait — Black cannot decline because Qxe8+ is check with no escape square.',
  },
  {
    id: 'bg-br-9',
    rank: 'brilliant',
    title: 'Greek Gift Sacrifice (Bxh7+)',
    subtitle: 'The most famous kingside Bishop sacrifice for crushing attacks.',
    pattern: 'Sacrifice',
    difficulty: 'Advanced',
    targetTimeSec: 12,
    fen: 'r1bq1rk1/ppp1nppp/4p3/3pP3/3P4/3B1N2/PPP2PPP/R1BQ1RK1 w - - 0 1',
    solutionSan: ['Bxh7+', 'Kxh7', 'Ng5+'],
    radarClue: 'Black castled Kingside with NO Knight guarding h7 (e7 Knight doesn’t defend it!), your e5 pawn restricts Black’s retreat, and your pieces swarm the Kingside.',
    hintPieceSq: 'd3',
    blueprint: 'Play 1. Bxh7+! Kxh7 2. Ng5+! If 2...Kg8 3. Qh5 threatens unstoppable mate on h7; if 2...Kg6 3. Qg4 keeps a crushing attack.',
    whyExplanation: 'Whenever f6 is empty, e5 cuts off ...Nf6, your Bishop aims at h7, Knight leaps to g5, and Queen enters via h5/g4 — Bxh7+!! is the classic Greek Gift sacrifice.',
    opponentTrap: 'If Black declines with ...Kh8, Ng5! and Qh5 smash through with an extra pawn and lethal attack anyway.',
  },
  {
    id: 'bg-br-10',
    rank: 'brilliant',
    title: 'Legal’s Mate Queen Sacrifice',
    subtitle: 'Ignore the pin on your Queen and sacrifice her for a lightning mate.',
    pattern: 'Decoy / Deflection',
    difficulty: 'Master',
    targetTimeSec: 15,
    fen: 'r2qkbnr/ppp2ppp/2np4/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5',
    solutionSan: ['Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'],
    radarClue: 'Black’s g4 Bishop attacks your Queen, leaving f7 guarded ONLY by the uncastled King — check the wild capture!',
    hintPieceSq: 'f3',
    blueprint: 'Play 1. Nxe5! If Black greedily takes your Queen with 1...Bxd1??, strike 2. Bxf7+ Ke7 3. Nd5#!',
    whyExplanation: 'Nxe5!! is legendary because you appear to hang your Queen to a beginner’s pin — yet accepting the Queen walks straight into a stunning 2-minor-piece checkmate.',
    opponentTrap: 'If Black declines with 1...Nxe5, White calmly drops ahead a healthy pawn after Qxd4 or simply plays Bxf7+ complications? Wait: after 1...dxe5 2. Qxg4 White wins a clean pawn with the attack!',
  },
  {
    id: 'bg-br-11',
    rank: 'brilliant',
    title: 'Decoy f7 Queen Sacrifice',
    subtitle: 'Lure the King into the corner, then crash through the back rank.',
    pattern: 'Decoy / Deflection',
    difficulty: 'Advanced',
    targetTimeSec: 12,
    fen: 'r3r1k1/pp3ppp/8/8/2B5/5Q2/PP3PPP/R3R1K1 w - - 0 1',
    solutionSan: ['Qxf7+', 'Kh8', 'Rxe8+', 'Rxe8', 'Qxe8#'],
    radarClue: 'Your c4 Bishop and f3 Queen form a laser battery on f7 while Black’s back rank is packed with defenders.',
    hintPieceSq: 'f3',
    blueprint: 'Play 1. Qxf7+! Kh8 is forced, then sacrifice on e8 with 2. Rxe8+! Rxe8 3. Qxe8#!',
    whyExplanation: 'Here the combination chains two forcing blows: Qxf7+ drives the King off g8 so Rxe8+ strips the back-rank defenders with zero counterplay.',
    opponentTrap: 'Every single Black reply after Qxf7+ is completely forced into checkmate.',
  },
  {
    id: 'bg-br-12',
    rank: 'brilliant',
    title: 'The 3v3 Pawn Breakthrough Sac',
    subtitle: 'Sacrifice one pawn to send a flank pawn sprinting to promotion.',
    pattern: 'Pawn Breakthrough',
    difficulty: 'Advanced',
    targetTimeSec: 12,
    fen: '8/ppp5/8/PPP5/8/8/8/4K2k w - - 0 1',
    solutionSan: ['b6', 'cxb6', 'a6'],
    radarClue: 'Three pawns face three pawns with both Kings far away. How do you sacrifice the center pawn to break through?',
    hintPieceSq: 'b5',
    blueprint: 'Play 1. b6! If 1...cxb6, push 2. a6! (if 2...bxa6 3. c6 queens). If 1...axb6, play 2. c6! (if 2...bxc6 3. a6 queens).',
    whyExplanation: 'Most players wait for their King and draw. Pushing b6!! sacrifices the center pawn right between two defenders so the pawn on the OPPOSITE side forces through unstoppably.',
    opponentTrap: 'No matter which way Black captures on b6, the opposite flank pawn sacrifices to clear the path to promotion.',
  },

  // ===================== 12 GREAT (!) ONLY-MOVES =====================
  {
    id: 'bg-gr-1',
    rank: 'great',
    title: 'Knight Under-Promotion Fork!',
    subtitle: 'Promoting to a Queen throws away the game — spot the ONLY winning piece.',
    pattern: 'Under-Promotion',
    difficulty: 'Club',
    targetTimeSec: 10,
    fen: '8/4P3/3k1q2/8/8/8/8/7K w - - 0 1',
    solutionSan: ['e8=N+', 'Ke7', 'Nxf6'],
    radarClue: 'Before clicking Queen promotion on auto-pilot, check if the enemy King and Queen sit on Knight-fork squares!',
    hintPieceSq: 'e7',
    blueprint: 'Under-promote with 1. e8=N+! It checks the King on d6 AND attacks the Queen on f6 at the same time — winning the Queen cleanly.',
    whyExplanation: 'e8=N+! is the classic Great (!) move: e8=Q lets Black capture/counterattack or draw with perpetuals, while under-promoting to a humble Knight forks King and Queen immediately.',
    opponentTrap: 'Every King escape loses the f6 Queen on the very next turn!',
  },
  {
    id: 'bg-gr-2',
    rank: 'great',
    title: 'Zwischenzug Check Before Capturing',
    subtitle: 'Never recapture automatically — insert a forcing check first!',
    pattern: 'Zwischenzug',
    difficulty: 'Club',
    targetTimeSec: 10,
    fen: '4k3/8/3r4/8/2B5/8/3R4/4K3 w - - 0 1',
    solutionSan: ['Bb5+', 'Ke7', 'Rxd6'],
    radarClue: 'A Rook trade looks tempting on d6 — pause 2 seconds and ask if you have a forcing check FIRST.',
    hintPieceSq: 'c4',
    blueprint: 'Play 1. Bb5+! After Black responds 1...Ke7, scoop up the d6 Rook with 2. Rxd6 (keeping a huge edge instead of a rushed trade).',
    whyExplanation: 'Bb5+! is a textbook Zwischenzug ("in-between move"). Instead of rushing Rxd6, activating the Bishop with check gains a vital tempo and dominates the board.',
    opponentTrap: 'If Black blocks with ...Rd7, White simply wins the pinned Rook or Bishop trade with tempo.',
  },
  {
    id: 'bg-gr-3',
    rank: 'great',
    title: 'Zwischenzug Bishop Check (Winning the Rook)',
    subtitle: 'Hit the King before taking the back-rank Rook.',
    pattern: 'Zwischenzug',
    difficulty: 'Foundations',
    targetTimeSec: 9,
    fen: '3rk3/8/8/8/2B5/8/3R4/4K3 w - - 0 1',
    solutionSan: ['Bb5+', 'Ke7', 'Rxd8'],
    radarClue: 'Your Bishop on c4 can leap straight to b5 with check, chasing the King away from defending d8!',
    hintPieceSq: 'c4',
    blueprint: 'Play 1. Bb5+! Black’s King is forced off e8 (or ...Rd7 loses), then 2. Rxd8 wins the Rook cleanly.',
    whyExplanation: 'Rushing 1. Rxd8+ allows 1...Kxd8 for an even trade. Throwing in 1. Bb5+! first chases the King away so 2. Rxd8 wins a full Rook for FREE!',
    opponentTrap: 'Blocking with ...Rd7? Then Rxd7 wins outright too!',
    temptingMistakes: {
      'Rxd8+': 'Oh! That’s an even trade (1...Kxd8). Insert the sneaky check 1. Bb5+! first to win the Rook for free!',
    },
  },
  {
    id: 'bg-gr-4',
    rank: 'great',
    title: 'Discovered Check Winning the Queen',
    subtitle: 'Move your Knight with check to unleash the hidden e2 Queen.',
    pattern: 'Only Move',
    difficulty: 'Club',
    targetTimeSec: 9,
    fen: '4k3/8/3q4/8/8/4N3/4Q3/6K1 w - - 0 1',
    solutionSan: ['Nf5+', 'Kd7', 'Nxd6'],
    radarClue: 'Look down the e-file: your Knight on e3 stands right between your Queen and the enemy King!',
    hintPieceSq: 'e3',
    blueprint: 'Jump 1. Nf5+! Discovered check from Qe2 forces the King aside while the Knight forks and scoops up the Queen on d6.',
    whyExplanation: 'Nf5+! turns one move into two devastating attacks simultaneously: check from the Queen behind AND a direct hit on Black’s Queen.',
    opponentTrap: 'Black cannot stop both threats — moving or blocking with the Queen gets captured with tempo.',
  },
  {
    id: 'bg-gr-5',
    rank: 'great',
    title: 'The Lucena Cutoff (Quiet Killer!)',
    subtitle: 'One calm Rook move guarantees your pawn promotes.',
    pattern: 'Only Move',
    difficulty: 'Master',
    targetTimeSec: 12,
    fen: '1K1k4/1P6/8/8/8/8/r7/3R4 w - - 0 1',
    solutionSan: ['Rc1'],
    radarClue: 'Checks look flashy, but your real goal is locking the Black King AWAY from the promotion path.',
    hintPieceSq: 'd1',
    blueprint: 'Play 1. Rc1! Seizing the c-file permanently cuts off the Black King, shielding your pawn to march safely onto b8=Q.',
    whyExplanation: 'This is a famous Great (!) quiet move: amateurs give endless random checks, while masters simply play Rc1! to lock the enemy King out of the game.',
    opponentTrap: 'With the c-file walled off, Black’s King can never step close enough to stop promotion.',
  },
  {
    id: 'bg-gr-6',
    rank: 'great',
    title: 'King Opposition (The Only Winning Side)',
    subtitle: 'Push the pawn too early and it’s a draw — step your King in front!',
    pattern: 'Only Move',
    difficulty: 'Club',
    targetTimeSec: 10,
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    solutionSan: ['Kd6', 'Kd8', 'e6', 'Ke8', 'e7', 'Kf7', 'Kd7'],
    radarClue: 'Your King is on the 6th rank directly in front of the pawn — keep it active instead of pushing e6 immediately.',
    hintPieceSq: 'e6',
    blueprint: 'Play 1. Kd6! Taking outflanking squares so after 1...Kd8 2. e6 Ke8 3. e7 Kf7 4. Kd7, promotion is unstoppable.',
    whyExplanation: 'In pawn endgames, King placement beats rushing the pawn. Playing Kd6! (or Kf6!) keeps control of the promotion square e8.',
    opponentTrap: 'Notice: if you hastily pushed e6?? here, Black plays ...Kd8?? or waits with ...Kf8 for a frustrating draw.',
  },
  {
    id: 'bg-gr-7',
    rank: 'great',
    title: 'En Passant Precision Break',
    subtitle: 'A sneaky special rule that turns an endgame instantly winning.',
    pattern: 'Only Move',
    difficulty: 'Foundations',
    targetTimeSec: 8,
    fen: '6k1/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
    solutionSan: ['exd6', 'Kf7', 'Kd2'],
    radarClue: 'Black JUST leaped the d7 pawn 2 squares past your e5 pawn — remember your 1-turn special capture!',
    hintPieceSq: 'e5',
    blueprint: 'Play 1. exd6! (en passant) creating a monster protected passed pawn on the 6th rank immediately.',
    whyExplanation: 'You only get ONE chance to capture en passant. Missing it throws away a passed pawn on the 6th rank right next to the promotion line!',
    opponentTrap: 'Once you capture exd6, your d6 pawn drags Black’s King out of position permanently.',
  },
  {
    id: 'bg-gr-8',
    rank: 'great',
    title: 'Create Luft! (Anti-Back-Rank Save)',
    subtitle: 'Don’t lose to a sudden mate-in-1 — give your King an escape square.',
    pattern: 'Saving Defense',
    difficulty: 'Foundations',
    targetTimeSec: 7,
    fen: '2r3k1/5ppp/8/8/8/1Q6/5PPP/6K1 w - - 0 1',
    solutionSan: ['g3'],
    radarClue: 'Your Queen wants to attack, but look at YOUR OWN King on g1 — Black threatens ...Rc1+ mate!',
    hintPieceSq: 'g2',
    blueprint: 'Play 1. g3! (or h3/Kf1) to carve out an instant escape square so Black’s ...Rc1+ back-rank mate disappears forever.',
    whyExplanation: 'Great (!) moves aren’t always flashy attacks — sometimes stopping your opponent’s mate-in-1 threat calmly while staying up a whole Queen is the single highest move on the board.',
    opponentTrap: 'If White got greedy and forgot back-rank defense, ...Rc1+ forces immediate mate!',
  },
  {
    id: 'bg-gr-9',
    rank: 'great',
    title: 'Rule of the Square Sprint',
    subtitle: 'Your pawn wins the race against the enemy King by exactly one tempo.',
    pattern: 'Only Move',
    difficulty: 'Foundations',
    targetTimeSec: 7,
    fen: '8/8/8/3P4/3K4/8/8/6k1 w - - 0 1',
    solutionSan: ['d6', 'Kf2', 'd7', 'Ke2', 'd8=Q'],
    radarClue: 'Draw an imaginary square from d5 to d8 to g8 to g5 — is Black’s King inside or outside?',
    hintPieceSq: 'd5',
    blueprint: 'Push 1. d6! Black’s King is one square too slow to catch the passed pawn before it crowns on d8=Q!',
    whyExplanation: 'Using the Rule of the Square lets you calculate pawn races in 2 seconds flat without counting move by move.',
    opponentTrap: 'Wait even one move with your King and Black steps inside the square to hold the draw!',
  },
  {
    id: 'bg-gr-10',
    rank: 'great',
    title: 'Royal Family Knight Fork Check',
    subtitle: 'Leap in with check so the Rook falls on the very next turn.',
    pattern: 'Only Move',
    difficulty: 'Foundations',
    targetTimeSec: 7,
    fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
    solutionSan: ['Nc7+', 'Kd7', 'Nxa8'],
    radarClue: 'Uncastled King on e8 + loose Rook on a8 = scan c7 immediately!',
    hintPieceSq: 'b5',
    blueprint: 'Play 1. Nc7+! Forking the King and a8 Rook with check, then safely snatching 2. Nxa8.',
    whyExplanation: 'Any time an enemy King stays on e8 and the Rook sits unprotected on a8, c7 is a screaming tactical radar square.',
    opponentTrap: 'Even if Black’s King steps toward the Rook, it is one square too far away to save a8.',
  },
  {
    id: 'bg-gr-11',
    rank: 'great',
    title: 'King Escape Saving the Back Rank',
    subtitle: 'Sidestep the deadly ...Rd1# checkmate cleanly.',
    pattern: 'Saving Defense',
    difficulty: 'Foundations',
    targetTimeSec: 7,
    fen: '3r2k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1',
    solutionSan: ['Kf1'],
    radarClue: 'Notice Black’s Rook on d8 aiming directly at d1 while your King sits boxed behind f2/g2/h2.',
    hintPieceSq: 'g1',
    blueprint: 'Play 1. Kf1! (or g3/h3) breaking the back-rank mate net and activating your King toward the center for the endgame.',
    whyExplanation: 'In Rook endgames, stepping Kf1! does double duty: it kills the back-rank mate threat AND marches your King into the center faster than a pawn move.',
    opponentTrap: 'Play a careless pawn push elsewhere and ...Rd1# ends the game on the spot.',
  },
  {
    id: 'bg-gr-12',
    rank: 'great',
    title: 'Quiet Mate-Threat Setup (g7 Net)',
    subtitle: 'Use your Pawn & Queen smoothly to trap Black’s cornered King.',
    pattern: 'Mate Net',
    difficulty: 'Club',
    targetTimeSec: 10,
    fen: '7k/5Q2/6P1/8/8/8/8/6K1 w - - 0 1',
    solutionSan: ['g7+', 'Kh7', 'g8=Q+', 'Kh6', 'Qfg6#'],
    radarClue: 'Watch out for stalemate! Give a sharp forcing check that pushes the King right into the promotion net.',
    hintPieceSq: 'g6',
    blueprint: 'Play 1. g7+! Kh7 2. g8=Q+ Kh6 3. Qfg6# — precision checking turns the endgame into a fast mate.',
    whyExplanation: 'When winning big, random quiet moves risk accidental stalemate. Choosing the sharp forcing check g7+! locks down the win immediately.',
    opponentTrap: 'Black has no escape square and gets mated in 3 forcing moves.',
  },
];

// Validate every single drill & solution move with chess.js at load time
function validateDrills(drills: BrilliantGreatDrill[]): BrilliantGreatDrill[] {
  const valid: BrilliantGreatDrill[] = [];
  for (const d of drills) {
    try {
      const g = new Chess(d.fen);
      let ok = true;
      for (const san of d.solutionSan) {
        const mv = g.move(san);
        if (!mv) {
          ok = false;
          break;
        }
      }
      if (ok) valid.push(d);
    } catch {
      // skip invalid drill safely
    }
  }
  return valid;
}

export const BRILLIANT_GREAT_DRILLS: BrilliantGreatDrill[] = validateDrills(RAW_DRILLS);
