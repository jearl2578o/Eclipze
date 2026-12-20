import { Chess } from 'chess.js';

export type CoachMood = 'idle' | 'thinking' | 'happy' | 'excited' | 'oops';

export interface PathLessonStep {
  id: string;
  tag: 'NEW CONCEPT' | 'PRACTICE' | 'AGAIN!' | 'FOLLOW-UP' | 'BOSS' | 'REVIEW CONCEPT' | 'HARD PUZZLE';
  title: string;
  coachPrompt: string;
  /** Word or short phrase inside coachPrompt to highlight like Duolingo's colored keyword */
  highlight?: string;
  /** Show an animated teaching arrow on the first move automatically */
  showGuideArrow?: boolean;
  /** Optional square to pulse if player asks for a hint */
  hintText: string;
  fen: string;
  /** Alternating legal SAN moves starting with the player: [p1, opp1, p2, opp2, p3] */
  sequenceSan: string[];
  /** Optional legal non-optimal moves that trigger Duolingo's AMBER "Good, but not quite" banner! */
  amberMoves?: Record<string, string>;
  /** Optional specific mistake coaching mapped by SAN (without +/#) for RED banner hints! */
  wrongMoveHints?: Record<string, string>;
  /** Coach line spoken right after player plays move index 0, 2, 4... before opponent responds */
  midCoachPraise?: string[];
  /** Final praise displayed in the bottom green banner */
  doneBanner: string;
  doneCoach: string;
  /** Optional badge shown on the final/key move */
  badgeRank?: 'brilliant' | 'great' | 'best';
}

export interface PathLessonNode {
  id: string;
  unitId: number;
  type: 'lesson' | 'review' | 'match' | 'unit_review' | 'boss' | 'chest' | 'craze';
  title: string;
  subtitle: string;
  xpReward: number;
  gemReward: number;
  /** Offset left/right along the winding Duolingo-style path (-1, 0, 1) */
  pathOffset: number;
  steps: PathLessonStep[];
}

export interface ChessPathUnit {
  id: number;
  sectionId: number;
  label: string;
  title: string;
  subtitle: string;
  accent: string;
  accentDark: string;
  nodes: PathLessonNode[];
}

export interface ChessSectionDef {
  id: number;
  title: string;
  eloRange: string;
  description: string;
  accent: string;
  /** Unit IDs belonging to this section (empty for preview/mastery tiers) */
  unitIds: number[];
  /** 3-heart "JUMP HERE?" test-out challenge steps */
  testOutSteps: PathLessonStep[];
}

export interface DailyPuzzleDef {
  id: string;
  title: string;
  elo: number;
  movesToSolve: number;
  coachPrompt: string;
  fen: string;
  sequenceSan: string[];
  hintText: string;
  doneCoach: string;
}

export interface DailyQuestDef {
  id: string;
  title: string;
  goal: number;
  rewardGems: number;
  kind: 'xp' | 'lessons' | 'highScoreLessons' | 'crazeCaptures' | 'minutes';
  color: string;
}

export const DAILY_QUESTS: DailyQuestDef[] = [
  { id: 'q-xp', title: 'Earn 30 XP', goal: 30, rewardGems: 15, kind: 'xp', color: '#f7c045' },
  { id: 'q-lessons', title: 'Score 80% or higher in 2 lessons', goal: 2, rewardGems: 25, kind: 'highScoreLessons', color: '#58cc02' },
  { id: 'q-craze', title: 'Capture 10 pieces in Capture Craze', goal: 10, rewardGems: 20, kind: 'crazeCaptures', color: '#1baca6' },
  { id: 'q-time', title: 'Spend 5 minutes learning', goal: 5, rewardGems: 20, kind: 'minutes', color: '#38bdf8' },
];

const RAW_UNITS: ChessPathUnit[] = [
  // ================= UNIT 1: BOARD & PIECES =================
  {
    id: 1,
    sectionId: 1,
    label: 'SECTION 1 · UNIT 1',
    title: 'Move Your Pieces',
    subtitle: 'Set up your pieces and practice sliding, jumping, and capturing.',
    accent: '#58cc02',
    accentDark: '#3f9600',
    nodes: [
      {
        id: 'u1-n1',
        unitId: 1,
        type: 'lesson',
        title: 'Rook Corners & Slides',
        subtitle: 'Place rooks safely & capture straight across.',
        xpReward: 15,
        gemReward: 10,
        pathOffset: 0,
        steps: [
          {
            id: 'u1-n1-s1',
            tag: 'NEW CONCEPT',
            title: 'Set up your Rook',
            coachPrompt: 'Let’s set up the board. Slide your left Rook down to the corner square.',
            highlight: 'set up the board',
            showGuideArrow: true,
            hintText: 'Move the a3 Rook straight down to a1.',
            fen: '4k3/8/8/8/8/R7/8/4K3 w - - 0 1',
            sequenceSan: ['Ra1'],
            doneBanner: 'Excellent!',
            doneCoach: 'Both Rooks start in the corners!',
          },
          {
            id: 'u1-n1-s2',
            tag: 'AGAIN!',
            title: 'Light on right!',
            coachPrompt: 'Again! Move your other Rook into the bottom-right corner — light on right!',
            highlight: 'bottom-right corner',
            showGuideArrow: true,
            hintText: 'Slide the h3 Rook straight down to h1.',
            fen: '4k3/8/8/8/8/7R/8/4K3 w - - 0 1',
            sequenceSan: ['Rh1'],
            doneBanner: 'Nicely done!',
            doneCoach: 'Always remember: light square on the right.',
          },
          {
            id: 'u1-n1-s3',
            tag: 'PRACTICE',
            title: 'Capture straight ahead',
            coachPrompt: 'Rooks slide straight forward, back, left, or right. Grab the pawn!',
            highlight: 'straight forward',
            hintText: 'Your d2 Rook can capture straight up the d-file.',
            fen: '4k3/8/8/8/3p4/8/3R4/4K3 w - - 0 1',
            sequenceSan: ['Rxd4'],
            doneBanner: 'Awesome!',
            doneCoach: 'Clean straight-line capture.',
          },
          {
            id: 'u1-n1-s4',
            tag: 'AGAIN!',
            title: 'Rook capture practice',
            coachPrompt: 'Again! Spot the hanging pawn and take it with your Rook.',
            highlight: 'hanging pawn',
            hintText: 'Slide up to capture d5.',
            fen: '4k3/8/8/1p1p4/8/8/3R4/4K3 w - - 0 1',
            sequenceSan: ['Rxd5'],
            doneBanner: '2 in a row!',
            doneCoach: 'You’ve got Rook movement locked in!',
          },
        ],
      },
      {
        id: 'u1-n2',
        unitId: 1,
        type: 'lesson',
        title: 'Bishops, Knights & Pawns',
        subtitle: 'Master diagonal snipers, L-shape jumps & diagonal captures.',
        xpReward: 15,
        gemReward: 10,
        pathOffset: 1,
        steps: [
          {
            id: 'u1-n2-s1',
            tag: 'NEW CONCEPT',
            title: 'Diagonal Bishop capture',
            coachPrompt: 'Bishops glide on diagonals of their own color. Capture the pawn!',
            highlight: 'diagonals',
            showGuideArrow: true,
            hintText: 'Move your Bishop from c3 up-right to f6.',
            fen: '4k3/8/5p2/8/8/2B5/8/4K3 w - - 0 1',
            sequenceSan: ['Bxf6'],
            doneBanner: 'Sharp!',
            doneCoach: 'That Bishop never leaves its color!',
          },
          {
            id: 'u1-n2-s2',
            tag: 'NEW CONCEPT',
            title: 'Knights jump over pieces',
            coachPrompt: 'Knights are the only piece that can leap over pawns. Take the d6 pawn!',
            highlight: 'leap over',
            showGuideArrow: true,
            hintText: 'Jump your e4 Knight in an L-shape to d6.',
            fen: '4k3/8/3p4/2PP4/3PN3/8/8/4K3 w - - 0 1',
            sequenceSan: ['Nxd6+'],
            doneBanner: 'Great jump!',
            doneCoach: 'Over the wall with check!',
          },
          {
            id: 'u1-n2-s3',
            tag: 'PRACTICE',
            title: 'Pawns capture diagonally',
            coachPrompt: 'Pawns march straight but capture diagonally. Grab Black’s pawn!',
            highlight: 'diagonally',
            hintText: 'Capture d5 with your e4 pawn.',
            fen: '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1',
            sequenceSan: ['exd5'],
            amberMoves: {
              e5: 'Safe push, but you can capture Black’s pawn right now with exd5!',
            },
            doneBanner: 'Nicely done!',
            doneCoach: 'Pawns are tiny but deadly!',
          },
          {
            id: 'u1-n2-s4',
            tag: 'AGAIN!',
            title: 'Bishop cross-board capture',
            coachPrompt: 'Again! Follow the diagonal carefully and snag the undefended Rook.',
            highlight: 'undefended Rook',
            hintText: 'Slide your f2 Bishop up-left to b6.',
            fen: '4k3/8/1r6/8/8/8/5B2/4K3 w - - 0 1',
            sequenceSan: ['Bxb6'],
            doneBanner: 'Bullseye!',
            doneCoach: 'You won a full Rook for free!',
          },
        ],
      },
      {
        id: 'u1-chest',
        unitId: 1,
        type: 'chest',
        title: 'Unit 1 Reward Chest',
        subtitle: 'Free bonus XP & gems!',
        xpReward: 20,
        gemReward: 30,
        pathOffset: 0,
        steps: [],
      },
      {
        id: 'u1-craze',
        unitId: 1,
        type: 'craze',
        title: 'Mini Match: Capture Craze',
        subtitle: 'Grab as many points of material in 1:30!',
        xpReward: 25,
        gemReward: 20,
        pathOffset: -1,
        steps: [],
      },
      {
        id: 'u1-boss',
        unitId: 1,
        type: 'boss',
        title: 'Grab Free Pieces!',
        subtitle: 'Spot hanging Queens, Rooks, and Bishops fast.',
        xpReward: 25,
        gemReward: 20,
        pathOffset: 0,
        steps: [
          {
            id: 'u1-boss-s1',
            tag: 'PRACTICE',
            title: 'Free Queen!',
            coachPrompt: 'Never miss a free Queen! Grab it straight up the file.',
            highlight: 'free Queen',
            hintText: 'Capture d5 with your Rook.',
            fen: '4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1',
            sequenceSan: ['Rxd5'],
            doneBanner: 'Huge win!',
            doneCoach: 'That’s +9 points straight in the bank!',
          },
          {
            id: 'u1-boss-s2',
            tag: 'AGAIN!',
            title: 'Back-rank Queen grab',
            coachPrompt: 'Black left the Rook undefended on a8. Capture with check!',
            highlight: 'undefended',
            hintText: 'Diagonal check! Take a8 with your Queen.',
            fen: 'r3k3/8/8/8/8/5Q2/8/4K3 w - - 0 1',
            sequenceSan: ['Qxa8+'],
            doneBanner: 'BOOM!',
            doneCoach: 'Always check long diagonals!',
          },
          {
            id: 'u1-boss-s3',
            tag: 'BOSS',
            title: 'Take the Queen with tempo',
            coachPrompt: 'Black’s Queen landed right on a Knight square. Knock it off the board!',
            highlight: 'Knight square',
            hintText: 'Jump your d2 Knight to capture e4.',
            fen: '4k3/8/8/8/4q3/8/3N4/4K3 w - - 0 1',
            sequenceSan: ['Nxe4'],
            doneBanner: 'Unit 1 Complete!',
            doneCoach: 'You cleared the Basics Boss!',
          },
        ],
      },
    ],
  },

  // ================= UNIT 2: DEFEND & ESCAPE MATE =================
  {
    id: 2,
    sectionId: 1,
    label: 'SECTION 1 · UNIT 2',
    title: 'Defend Against Mate',
    subtitle: 'Move your King to safety, block checks, and capture attacking threats.',
    accent: '#e879b9',
    accentDark: '#b34c88',
    nodes: [
      {
        id: 'u2-def-n1',
        unitId: 2,
        type: 'lesson',
        title: 'Move Your King to Safety',
        subtitle: 'Spot checkmate threats before they strike.',
        xpReward: 20,
        gemReward: 15,
        pathOffset: 0,
        steps: [
          {
            id: 'u2-def-s1',
            tag: 'NEW CONCEPT',
            title: 'Prevent Back-Rank Mate',
            coachPrompt: 'Now move your king to prevent mate!',
            highlight: 'prevent mate',
            showGuideArrow: true,
            hintText: 'Create breathing room by sliding your King up to g1 or f1? Check which square escapes the a3 Rook threat!',
            fen: '7k/8/8/8/4p3/r7/5PPP/6K1 w - - 0 1',
            sequenceSan: ['Kf1'],
            amberMoves: {
              g3: 'Good, but you can also keep the pawn chain tighter — try stepping the King out or pushing h3!',
              h3: 'Good, creating luft! Here Kf1 immediately denies back-rank mate AND stays active.',
            },
            wrongMoveHints: {
              f3: 'Wait — your f2 pawn opens up the diagonal! Try moving your King to f1.',
              g4: 'That still allows Ra1# mate! Move your King to safety.',
            },
            doneBanner: 'Nicely done!',
            doneCoach: 'Always give your King an escape square!',
          },
          {
            id: 'u2-def-s2',
            tag: 'PRACTICE',
            title: 'Royal Sidestep',
            coachPrompt: 'Move your king to safety!',
            highlight: 'safety',
            hintText: 'Black’s Rook is eyeing the back rank — step diagonally to g2 or f2!',
            fen: '7k/8/8/8/8/r7/5P1P/6K1 w - - 0 1',
            sequenceSan: ['Kg2'],
            amberMoves: {
              Kf1: 'Safe, too! Stepping up to Kg2 puts your King on a cozy protected square.',
              h3: 'Also prevents mate, though stepping the King out with Kg2 keeps pawns flexible.',
            },
            doneBanner: 'Amazing!',
            doneCoach: 'Royal sidestep!',
          },
          {
            id: 'u2-def-s3',
            tag: 'AGAIN!',
            title: 'Capture the Threat!',
            coachPrompt: 'My queen threatens mate. What captures it?',
            highlight: 'captures it',
            hintText: 'Your Queen or Rook can capture Black’s dangerous Queen on g2!',
            fen: '6k1/8/8/8/8/8/5P1q/4RK2 w - - 0 1',
            sequenceSan: ['Re8+'],
            doneBanner: 'Counter-check!',
            doneCoach: 'Wait — that’s even sharper! Checking Black first buys tempo!',
            badgeRank: 'great',
          },
        ],
      },
      {
        id: 'u2-def-match',
        unitId: 2,
        type: 'match',
        title: 'Full Match with Coach',
        subtitle: 'Put basics to the test with live coaching & game review!',
        xpReward: 30,
        gemReward: 25,
        pathOffset: -1,
        steps: [],
      },
      {
        id: 'u2-def-review',
        unitId: 2,
        type: 'unit_review',
        title: 'Unit 2 Review',
        subtitle: 'Fast recap of King safety & free pieces.',
        xpReward: 20,
        gemReward: 15,
        pathOffset: 0,
        steps: [
          {
            id: 'u2-rev-s1',
            tag: 'REVIEW CONCEPT',
            title: 'Capture the attacking piece',
            coachPrompt: 'Find the dangerous piece and capture it!',
            highlight: 'dangerous piece',
            hintText: 'Take the Rook attacking your back rank with your Queen.',
            fen: '6k1/5ppp/8/8/8/2Q5/5PPP/2r3K1 w - - 0 1',
            sequenceSan: ['Qxc1'],
            doneBanner: 'Correct!',
            doneCoach: 'Always check if you can just capture the attacker!',
          },
          {
            id: 'u2-rev-s2',
            tag: 'HARD PUZZLE',
            title: 'Defend the Mating Square',
            coachPrompt: 'Eddy’s still stuck on this one! Stop Qg2# by blocking or taking the threat.',
            highlight: 'Stop Qg2#',
            hintText: 'Your f1 Rook can’t reach — capture g2 or slide your Queen to e2? Look at f3 or g2!',
            fen: '6k1/5ppp/8/8/8/4q3/5PPP/R3Q1K1 w - - 0 1',
            sequenceSan: ['Qxe3'],
            doneBanner: 'Heroic capture!',
            doneCoach: 'You sniped the Queen right off the board!',
            badgeRank: 'great',
          },
        ],
      },
    ],
  },

  // ================= UNIT 3: FORKS (DUOLINGO-STYLE MULTI-STEP!) =================
  {
    id: 3,
    sectionId: 2,
    label: 'SECTION 2 · UNIT 3',
    title: 'Knight & Pawn Forks',
    subtitle: 'Hit two pieces at once — force the King to run, then scoop the prize!',
    accent: '#58cc02',
    accentDark: '#3f9600',
    nodes: [
      {
        id: 'u3-n1',
        unitId: 3,
        type: 'lesson',
        title: 'Knight Royal Forks',
        subtitle: 'Fork King + Rook, watch King move, take Rook!',
        xpReward: 20,
        gemReward: 15,
        pathOffset: 0,
        steps: [
          {
            id: 'u3-n1-s1',
            tag: 'NEW CONCEPT',
            title: 'Fork King & Rook!',
            coachPrompt: 'A fork attacks two pieces at once. Jump your Knight to c7 to check the King AND hit the Rook!',
            highlight: 'fork',
            showGuideArrow: true,
            hintText: 'Leap b5 → c7+ to check e8 and attack a8.',
            fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
            sequenceSan: ['Nc7+', 'Kd7', 'Nxa8'],
            midCoachPraise: ['Great fork! My King HAS to move — now take my Rook!'],
            doneBanner: 'Textbook Fork!',
            doneCoach: 'Check + free Rook = classic Knight fork.',
            badgeRank: 'great',
          },
          {
            id: 'u3-n1-s2',
            tag: 'AGAIN!',
            title: 'Another corner fork!',
            coachPrompt: 'Again! Different angle — jump to fork the King and the a8 Rook.',
            highlight: 'Different angle',
            hintText: 'Move your Knight from d5 to b6+!',
            fen: 'r1k5/8/8/3N4/8/8/8/4K3 w - - 0 1',
            sequenceSan: ['Nb6+', 'Kb8', 'Nxa8'],
            midCoachPraise: ['Boom! King forced to b8 — scoop the Rook!'],
            doneBanner: '2 in a row!',
            doneCoach: 'Knights own tight spaces!',
          },
          {
            id: 'u3-n1-s3',
            tag: 'PRACTICE',
            title: 'Fork the King & Queen!',
            coachPrompt: 'Even bigger prize! Find the Knight square that forks Black’s King AND Queen.',
            highlight: 'King AND Queen',
            hintText: 'Jump to d6+ attacking both e8 and c8!',
            fen: '2q1k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
            sequenceSan: ['Nd6+', 'Kd7', 'Nxc8'],
            midCoachPraise: ['OH! Royal fork! Watch my King run — now grab the Queen!'],
            doneBanner: 'Royal Fork!',
            doneCoach: 'Forking King & Queen wins games instantly!',
            badgeRank: 'great',
          },
          {
            id: 'u3-n1-s4',
            tag: 'AGAIN!',
            title: 'Kingside Royal Fork!',
            coachPrompt: 'One more! Different side of the board — fork King and Queen again!',
            highlight: 'Different side',
            hintText: 'Leap g5 → e6+ attacking f8 and d8.',
            fen: '3q1k2/8/8/6N1/8/8/8/4K3 w - - 0 1',
            sequenceSan: ['Ne6+', 'Ke7', 'Nxd8'],
            midCoachPraise: ['Crushed it! My King is forced aside — take my Queen!'],
            doneBanner: 'Fork Master!',
            doneCoach: 'You won four forks in a row!',
          },
        ],
      },
      {
        id: 'u3-n2',
        unitId: 3,
        type: 'lesson',
        title: 'Pawn Forks & Surprises',
        subtitle: 'Tiny 1-point pawns can ambush Knights, Bishops & Rooks!',
        xpReward: 20,
        gemReward: 15,
        pathOffset: 1,
        steps: [
          {
            id: 'u3-n2-s1',
            tag: 'NEW CONCEPT',
            title: 'The Pawn Fork',
            coachPrompt: 'Even a tiny pawn can fork! Push forward to split the Knight and Bishop.',
            highlight: 'split the Knight and Bishop',
            showGuideArrow: true,
            hintText: 'Push d4 → d5!',
            fen: '4k3/8/2n1b3/8/3P4/8/8/4K3 w - - 0 1',
            sequenceSan: ['d5', 'Nd8', 'dxe6'],
            midCoachPraise: ['Nice pawn fork! Black saved the Knight — now take the Bishop!'],
            doneBanner: 'Pawntastic!',
            doneCoach: 'A 1-point pawn winning a 3-point piece!',
          },
          {
            id: 'u3-n2-s2',
            tag: 'AGAIN!',
            title: 'Pawn splits Knight & Rook',
            coachPrompt: 'Again! Push your pawn between Black’s Knight and Rook.',
            highlight: 'between',
            hintText: 'Advance c4 → c5!',
            fen: '4k3/8/1n1r4/8/2P5/8/8/4K3 w - - 0 1',
            sequenceSan: ['c5', 'Rd5', 'cxb6'],
            midCoachPraise: ['They ran the Rook — scoop the free Knight!'],
            doneBanner: 'Awesome!',
            doneCoach: 'Always look for two pieces one rank apart!',
          },
          {
            id: 'u3-n2-s3',
            tag: 'PRACTICE',
            title: 'Queen & King Fork on the 7th',
            coachPrompt: 'Spot the hidden Knight fork deep on Black’s half!',
            highlight: 'hidden Knight fork',
            hintText: 'Leap e4 → f6+ checking g8 and hitting d7!',
            fen: '6k1/3q4/8/8/4N3/8/8/4K3 w - - 0 1',
            sequenceSan: ['Nf6+', 'Kf7', 'Nxd7'],
            midCoachPraise: ['What a leap! Check + fork — now take the Queen!'],
            doneBanner: 'Crushing!',
            doneCoach: 'Your fork radar is razor sharp!',
            badgeRank: 'great',
          },
        ],
      },
      {
        id: 'u3-review',
        unitId: 3,
        type: 'review',
        title: 'Knight & Pawn Fork Review',
        subtitle: 'Rapid-fire combo builder with a Hard Puzzle finisher!',
        xpReward: 20,
        gemReward: 15,
        pathOffset: 0,
        steps: [
          {
            id: 'u3-rev-s1',
            tag: 'REVIEW CONCEPT',
            title: 'Find the Forking Square',
            coachPrompt: 'Knight forks win material. Find the forking square!',
            highlight: 'forking square',
            hintText: 'Jump to c7+ to hit King and Rook!',
            fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
            sequenceSan: ['Nc7+'],
            doneBanner: 'Nice job!',
            doneCoach: 'Keep attacking two pieces at once.',
          },
          {
            id: 'u3-rev-s2',
            tag: 'REVIEW CONCEPT',
            title: 'Pawn Forks Win Too',
            coachPrompt: 'Pawn forks also belong in your toolkit. Find it!',
            highlight: 'Pawn forks',
            hintText: 'Push your pawn to d5!',
            fen: '4k3/8/2n1b3/8/3P4/8/8/4K3 w - - 0 1',
            sequenceSan: ['d5'],
            doneBanner: 'Awesome!',
            doneCoach: 'That fork? Flawless!',
          },
          {
            id: 'u3-rev-s3',
            tag: 'HARD PUZZLE',
            title: 'Under-Promotion Fork!',
            coachPrompt: 'Eddy’s still stuck on this one! Don’t promote to a Queen — pick the piece that forks!',
            highlight: 'stuck on this one',
            hintText: 'Push e7 → e8 and choose the KNIGHT!',
            fen: '8/4P3/3k1q2/8/8/8/8/7K w - - 0 1',
            sequenceSan: ['e8=N+', 'Ke7', 'Nxf6'],
            amberMoves: {
              'e8=Q': 'Good, but not quite! Promote to a Knight (e8=N+) to fork King AND Queen!',
              'e8=R': 'Good, but not quite! A Rook misses the fork — under-promote to a Knight!',
            },
            midCoachPraise: ['OH! Under-promotion fork! Now take the Queen!'],
            doneBanner: 'Pawntastic!',
            doneCoach: 'You nailed the Hard Puzzle!',
            badgeRank: 'great',
          },
        ],
      },
      {
        id: 'u3-chest',
        unitId: 3,
        type: 'chest',
        title: 'Fork Bonus Chest',
        subtitle: 'XP + Gems unlocked!',
        xpReward: 25,
        gemReward: 35,
        pathOffset: -1,
        steps: [],
      },
    ],
  },

  // ================= UNIT 4: PINS, SKEWERS & DISCOVERED CHECKS =================
  {
    id: 4,
    sectionId: 2,
    label: 'SECTION 2 · UNIT 4',
    title: 'Pins, Skewers & X-Rays',
    subtitle: 'Freeze defenders, skewer Kings, and unleash surprise discovered checks.',
    accent: '#5c8bb0',
    accentDark: '#3f6482',
    nodes: [
      {
        id: 'u4-n1',
        unitId: 4,
        type: 'lesson',
        title: 'Pin & Win',
        subtitle: 'Abuse pieces glued in front of the King.',
        xpReward: 20,
        gemReward: 15,
        pathOffset: 0,
        steps: [
          {
            id: 'u4-n1-s1',
            tag: 'NEW CONCEPT',
            title: 'Pinned to the King',
            coachPrompt: 'The Black Rook is pinned to its King — it can’t legally escape off the file. Capture it!',
            highlight: 'pinned',
            showGuideArrow: true,
            hintText: 'Slide your Queen straight up to take e7!',
            fen: '4k3/4r3/8/8/8/8/4Q3/4K3 w - - 0 1',
            sequenceSan: ['Qxe7+'],
            doneBanner: 'Sniped!',
            doneCoach: 'Pins turn defenders into statues.',
          },
          {
            id: 'u4-n1-s2',
            tag: 'PRACTICE',
            title: 'Bishop absolute pin',
            coachPrompt: 'Black’s Rook can’t step away from the King behind it. Win the Rook!',
            highlight: 'can’t step away',
            hintText: 'Capture d7 with your b5 Bishop!',
            fen: '4k3/3r4/8/1B6/8/8/8/4K3 w - - 0 1',
            sequenceSan: ['Bxd7+'],
            doneBanner: 'Pinned & Won!',
            doneCoach: 'X-ray lines win material effortlessly!',
          },
          {
            id: 'u4-n1-s3',
            tag: 'NEW CONCEPT',
            title: 'The Skewer',
            coachPrompt: 'A skewer puts the KING in front — check him and take the Rook hiding behind!',
            highlight: 'skewer',
            showGuideArrow: true,
            hintText: 'Send your Queen to a6+ along the 6th rank!',
            fen: '8/8/4k2r/8/8/8/Q7/6K1 w - - 0 1',
            sequenceSan: ['Qa6+', 'Ke5', 'Qxh6'],
            midCoachPraise: ['Great skewer! My King has to move — now take my Rook!'],
            doneBanner: 'Clean Skewer!',
            doneCoach: 'Check the big piece first, win the one behind!',
            badgeRank: 'great',
          },
        ],
      },
      {
        id: 'u4-n2',
        unitId: 4,
        type: 'lesson',
        title: 'Discovered Checks!',
        subtitle: 'Move one piece to unleash a surprise check from behind.',
        xpReward: 25,
        gemReward: 15,
        pathOffset: 1,
        steps: [
          {
            id: 'u4-n2-s1',
            tag: 'NEW CONCEPT',
            title: 'Reveal the hidden Queen!',
            coachPrompt: 'Move your Knight WITH purpose to unleash a discovered check from the e2 Queen!',
            highlight: 'discovered check',
            showGuideArrow: true,
            hintText: 'Jump e3 → f5+ attacking d6 while Qe2 checks the King!',
            fen: '4k3/8/3q4/8/8/4N3/4Q3/6K1 w - - 0 1',
            sequenceSan: ['Nf5+', 'Kd7', 'Nxd6'],
            midCoachPraise: ['BOOM! Discovered check! My King runs — take my Queen!'],
            doneBanner: 'Devastating!',
            doneCoach: 'Two attacks in ONE move!',
            badgeRank: 'great',
          },
          {
            id: 'u4-n2-s2',
            tag: 'PRACTICE',
            title: 'Zwischenzug Check!',
            coachPrompt: 'Don’t trade Rooks yet! Throw in a Bishop check FIRST to win the Rook for free!',
            highlight: 'check FIRST',
            hintText: 'Slide c4 → b5+ before taking d8!',
            fen: '3rk3/8/8/8/2B5/8/3R4/4K3 w - - 0 1',
            sequenceSan: ['Bb5+', 'Ke7', 'Rxd8'],
            amberMoves: {
              Rxd8: 'Good, but not quite! Black recaptures — try throwing in Bb5+ FIRST!',
            },
            midCoachPraise: ['In-between check! Now scoop the undefended Rook!'],
            doneBanner: 'Genius Tempo!',
            doneCoach: 'Never recapture on autopilot!',
            badgeRank: 'great',
          },
          {
            id: 'u4-n2-s3',
            tag: 'AGAIN!',
            title: 'Bishop discovers Rook check',
            coachPrompt: 'Unleash the Rook sitting behind your Bishop and snag the Queen!',
            highlight: 'snag the Queen',
            hintText: 'Capture d5 with your Bishop!',
            fen: '4k3/8/8/3q4/4B3/8/4R3/4K3 w - - 0 1',
            sequenceSan: ['Bxd5+'],
            doneBanner: 'Check + Queen!',
            doneCoach: 'Always look behind your own pieces!',
          },
        ],
      },
      {
        id: 'u4-craze',
        unitId: 4,
        type: 'craze',
        title: 'Mini Match: Capture Craze II',
        subtitle: 'Faster material grab — can you earn 3 stars?',
        xpReward: 30,
        gemReward: 20,
        pathOffset: 0,
        steps: [],
      },
    ],
  },

  // ================= UNIT 5: CHECKMATE PATTERNS & ENDGAMES =================
  {
    id: 5,
    sectionId: 3,
    label: 'SECTION 3 · UNIT 5',
    title: 'Checkmates & Pawn Races',
    subtitle: 'Spot back-rank mates, ladder mates, and unstoppable passed pawns.',
    accent: '#e6912c',
    accentDark: '#ad6a1c',
    nodes: [
      {
        id: 'u5-n1',
        unitId: 5,
        type: 'lesson',
        title: 'Back Rank & Ladder Mates',
        subtitle: 'Trap the King behind its own unmoved pawns.',
        xpReward: 25,
        gemReward: 20,
        pathOffset: 0,
        steps: [
          {
            id: 'u5-n1-s1',
            tag: 'NEW CONCEPT',
            title: 'Back Rank Mate',
            coachPrompt: 'Black’s King is stuck behind its own pawns! Slide your Rook to the 8th rank.',
            highlight: '8th rank',
            showGuideArrow: true,
            hintText: 'Move a1 → a8#.',
            fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
            sequenceSan: ['Ra8#'],
            doneBanner: 'Checkmate!',
            doneCoach: 'Always watch for kings with no breathing room!',
          },
          {
            id: 'u5-n1-s2',
            tag: 'PRACTICE',
            title: 'Two-Rook Ladder Mate',
            coachPrompt: 'Your a7 Rook seals the 7th rank. Finish with the second Rook!',
            highlight: 'second Rook',
            hintText: 'Slide b2 → b8#.',
            fen: '7k/R7/8/8/8/8/1R6/6K1 w - - 0 1',
            sequenceSan: ['Rb8#'],
            doneBanner: 'Ladder Complete!',
            doneCoach: 'Two Rooks roll Kings right off the edge!',
          },
          {
            id: 'u5-n1-s3',
            tag: 'BOSS',
            title: 'Queen Sacrifice Back-Rank Mate!',
            coachPrompt: 'Sacrifice your Queen on d8! When Black recaptures, your Rook mates!',
            highlight: 'Sacrifice your Queen',
            hintText: 'Capture d8 with your Queen first!',
            fen: '3rr1k1/5ppp/8/8/8/3Q4/5PPP/3R2K1 w - - 0 1',
            sequenceSan: ['Qxd8', 'Rxd8', 'Rxd8#'],
            midCoachPraise: ['!! BRILLIANT! Black fell for it — finish with your Rook!'],
            doneBanner: '!! Brilliant Mate!',
            doneCoach: 'Count defenders and sacrifices become easy!',
            badgeRank: 'brilliant',
          },
        ],
      },
      {
        id: 'u5-n2',
        unitId: 5,
        type: 'lesson',
        title: 'Pawn Majorities & Races',
        subtitle: 'Push the pawn with no direct opponent — capture, and run!',
        xpReward: 25,
        gemReward: 20,
        pathOffset: -1,
        steps: [
          {
            id: 'u5-n2-s1',
            tag: 'NEW CONCEPT',
            title: 'Push the Unopposed Pawn',
            coachPrompt: 'Remember. Push the pawn without an opponent!',
            highlight: 'without an opponent',
            showGuideArrow: true,
            hintText: 'The g4 pawn has an open lane — push g4 → g5!',
            fen: '8/8/5p2/8/5PP1/2k5/8/K7 w - - 0 1',
            sequenceSan: ['g5', 'fxg5', 'fxg5'],
            wrongMoveHints: {
              f5: 'Oops — Black’s f6 pawn blocks that! Push your g-pawn instead.',
            },
            midCoachPraise: ['Nice break! Recapture straight through!'],
            doneBanner: 'Great!',
            doneCoach: 'That’s how you create a passed pawn!',
          },
          {
            id: 'u5-n2-s2',
            tag: 'PRACTICE',
            title: 'Passed Pawn Breakthrough',
            coachPrompt: 'Push the pawn with no direct opponent… capture, and run!',
            highlight: 'capture, and run',
            hintText: 'Race the b-pawn straight up the board!',
            fen: '8/8/p4p2/1P2p3/8/2k5/6P1/4K3 w - - 0 1',
            sequenceSan: ['bxa6', 'Kb4', 'a7'],
            amberMoves: {
              b6: 'Good, but not quite! Capturing a6 eliminates Black’s pawn right now!',
            },
            midCoachPraise: ['Unstoppable! Keep marching!'],
            doneBanner: 'Excellent!',
            doneCoach: 'When you promote first, you dominate!',
          },
        ],
      },
      {
        id: 'u5-chest',
        unitId: 5,
        type: 'chest',
        title: 'Checkmate Treasure',
        subtitle: 'Free gems for reaching Unit 5!',
        xpReward: 30,
        gemReward: 40,
        pathOffset: 0,
        steps: [],
      },
    ],
  },

  // ================= UNIT 6: !! BRILLIANT SACRIFICES =================
  {
    id: 6,
    sectionId: 3,
    label: 'SECTION 3 · UNIT 6',
    title: '!! Brilliant Sacrifices',
    subtitle: 'Master the legendary sacrifices that win instantly with forced replies.',
    accent: '#1baca6',
    accentDark: '#127a75',
    nodes: [
      {
        id: 'u6-n1',
        unitId: 6,
        type: 'boss',
        title: 'Legendary Queen & Rook Sacs',
        subtitle: 'Smothered Mate, Anastasia’s Mate & Paul Morphy’s Opera Game!',
        xpReward: 40,
        gemReward: 30,
        pathOffset: 0,
        steps: [
          {
            id: 'u6-n1-s1',
            tag: 'NEW CONCEPT',
            title: 'Anastasia’s Rook Sac',
            coachPrompt: 'Your Knight guards g8 and g6. Sacrifice your Rook on h7 to open the Queen mate!',
            highlight: 'Sacrifice your Rook',
            showGuideArrow: true,
            hintText: 'Smash h7 with your h2 Rook!',
            fen: '5r1k/4Nppp/8/8/8/8/4Q2R/6K1 w - - 0 1',
            sequenceSan: ['Rxh7+', 'Kxh7', 'Qh5#'],
            midCoachPraise: ['!! BRILLIANT! King trapped — deliver mate on h5!'],
            doneBanner: '!! Anastasia Mate!',
            doneCoach: 'One of the sharpest Rook sacs in chess!',
            badgeRank: 'brilliant',
          },
          {
            id: 'u6-n1-s2',
            tag: 'PRACTICE',
            title: 'Philidor Smothered Mate!',
            coachPrompt: 'Give your Queen away on g8! Nh6 forces the Rook to smother its own King.',
            highlight: 'Queen away',
            hintText: 'Send your c4 Queen to g8+!',
            fen: '5r1k/6pp/7N/8/2Q5/8/8/6K1 w - - 0 1',
            sequenceSan: ['Qg8+', 'Rxg8', 'Nf7#'],
            midCoachPraise: ['!! OH! Forced Rxg8 — smother the King on f7!'],
            doneBanner: '!! Smothered Mate!',
            doneCoach: 'You just played the most iconic !! move ever!',
            badgeRank: 'brilliant',
          },
          {
            id: 'u6-n1-s3',
            tag: 'BOSS',
            title: 'Morphy’s Opera Game (1858)',
            coachPrompt: 'Deflect the Knight guarding d8 with a stunning Queen sacrifice!',
            highlight: 'Deflect',
            hintText: 'Slide your b3 Queen to b8+!',
            fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
            sequenceSan: ['Qb8+', 'Nxb8', 'Rd8#'],
            midCoachPraise: ['!! LEGENDARY! Nxb8 is forced — finish Opera Mate!'],
            doneBanner: '!! Grandmaster Vision!',
            doneCoach: 'You finished Paul Morphy’s masterpiece!',
            badgeRank: 'brilliant',
          },
        ],
      },
    ],
  },
];

// ================= SECTIONS 1–7 ELO MAP + TEST-OUT GATES =================
const RAW_SECTIONS: ChessSectionDef[] = [
  {
    id: 1,
    title: 'Section 1',
    eloRange: '0 TO 200 ELO',
    description: 'Master piece movement, captures, and defending against checkmate.',
    accent: '#58cc02',
    unitIds: [1, 2],
    testOutSteps: [],
  },
  {
    id: 2,
    title: 'Section 2',
    eloRange: '200 TO 500 ELO',
    description: 'Spot knight & pawn forks, pins, skewers, and discovered checks.',
    accent: '#e879b9',
    unitIds: [3, 4],
    testOutSteps: [
      {
        id: 'to-s2-1',
        tag: 'BOSS',
        title: 'Test Out: Fork!',
        coachPrompt: 'Win Black’s Rook with a Royal Knight Fork!',
        highlight: 'Knight Fork',
        hintText: 'Jump b5 → c7+.',
        fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
        sequenceSan: ['Nc7+'],
        doneBanner: 'Nice!',
        doneCoach: 'That’s a Section 2 fork!',
      },
      {
        id: 'to-s2-2',
        tag: 'BOSS',
        title: 'Test Out: Pawn Fork!',
        coachPrompt: 'Split the Knight and Bishop with a single pawn push!',
        highlight: 'pawn push',
        hintText: 'Advance d4 → d5.',
        fen: '4k3/8/2n1b3/8/3P4/8/8/4K3 w - - 0 1',
        sequenceSan: ['d5'],
        doneBanner: 'Great!',
        doneCoach: 'Clean fork vision!',
      },
      {
        id: 'to-s2-3',
        tag: 'BOSS',
        title: 'Test Out: Skewer!',
        coachPrompt: 'Skewer the King to win the Rook behind!',
        highlight: 'Skewer',
        hintText: 'Send Queen to a6+.',
        fen: '8/8/4k2r/8/8/8/Q7/6K1 w - - 0 1',
        sequenceSan: ['Qa6+'],
        doneBanner: 'Section 2 Unlocked!',
        doneCoach: 'You crushed the test-out!',
      },
    ],
  },
  {
    id: 3,
    title: 'Section 3',
    eloRange: '500 TO 800 ELO',
    description: 'Carry out checkmate nets, pawn races, and brilliant sacrifices.',
    accent: '#5c8bb0',
    unitIds: [5, 6],
    testOutSteps: [
      {
        id: 'to-s3-1',
        tag: 'BOSS',
        title: 'Test Out: Mate in 1',
        coachPrompt: 'Deliver instant back-rank checkmate!',
        highlight: 'checkmate',
        hintText: 'Slide a1 → a8#.',
        fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
        sequenceSan: ['Ra8#'],
        doneBanner: 'Sharp!',
        doneCoach: 'Two more to pass!',
      },
      {
        id: 'to-s3-2',
        tag: 'BOSS',
        title: 'Test Out: Zwischenzug',
        coachPrompt: 'Throw in the in-between check FIRST!',
        highlight: 'check FIRST',
        hintText: 'Bishop to b5+.',
        fen: '3rk3/8/8/8/2B5/8/3R4/4K3 w - - 0 1',
        sequenceSan: ['Bb5+'],
        doneBanner: 'Awesome!',
        doneCoach: 'Final test question!',
      },
      {
        id: 'to-s3-3',
        tag: 'BOSS',
        title: 'Test Out: Smothered Mate',
        coachPrompt: 'Sacrifice the Queen to trigger a smothered mate!',
        highlight: 'Sacrifice',
        hintText: 'Qg8+!',
        fen: '5r1k/6pp/7N/8/2Q5/8/8/6K1 w - - 0 1',
        sequenceSan: ['Qg8+', 'Rxg8', 'Nf7#'],
        midCoachPraise: ['BOOM! Finish with Nf7#!'],
        doneBanner: 'Section 3 Unlocked!',
        doneCoach: 'Welcome to 500–800 ELO tactics!',
      },
    ],
  },
  {
    id: 4,
    title: 'Section 4',
    eloRange: '800 TO 1000 ELO',
    description: 'Practice decoy tactics, under-promotions, and intermediate moves.',
    accent: '#e6912c',
    unitIds: [],
    testOutSteps: [
      {
        id: 'to-s4-1',
        tag: 'HARD PUZZLE',
        title: 'Decoy Queen Sacrifice',
        coachPrompt: 'Deflect the defender guarding d8 to deliver mate!',
        highlight: 'Deflect',
        hintText: 'Play Qb8+!',
        fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
        sequenceSan: ['Qb8+', 'Nxb8', 'Rd8#'],
        midCoachPraise: ['Forced! Mate on d8!'],
        doneBanner: 'Brilliant!',
        doneCoach: 'Classic decoy tactic!',
      },
      {
        id: 'to-s4-2',
        tag: 'HARD PUZZLE',
        title: 'Under-Promote to Fork',
        coachPrompt: 'Pick the sneaky piece that forks King and Queen!',
        highlight: 'sneaky piece',
        hintText: 'e8=N+!',
        fen: '8/4P3/3k1q2/8/8/8/8/7K w - - 0 1',
        sequenceSan: ['e8=N+', 'Ke7', 'Nxf6'],
        midCoachPraise: ['Now take the Queen!'],
        doneBanner: 'Section 4 Unlocked!',
        doneCoach: 'You tested into 800–1000 ELO!',
      },
    ],
  },
  {
    id: 5,
    title: 'Section 5',
    eloRange: '1000 TO 1100 ELO',
    description: 'Strengthen strategic thinking, sacrifices, and pawn endgames.',
    accent: '#a855f7',
    unitIds: [],
    testOutSteps: [
      {
        id: 'to-s5-1',
        tag: 'HARD PUZZLE',
        title: 'Anastasia Mate',
        coachPrompt: 'Crack the h-file wide open with a Rook sacrifice!',
        highlight: 'Rook sacrifice',
        hintText: 'Rxh7+!',
        fen: '5r1k/4Nppp/8/8/8/8/4Q2R/6K1 w - - 0 1',
        sequenceSan: ['Rxh7+', 'Kxh7', 'Qh5#'],
        midCoachPraise: ['Mate in 1!'],
        doneBanner: 'Section 5 Unlocked!',
        doneCoach: 'You passed the 1000 ELO gate!',
      },
    ],
  },
  {
    id: 6,
    title: 'Section 6',
    eloRange: '1100 TO 1200 ELO',
    description: 'Use the bishop pair, back-rank deflections, and mating nets.',
    accent: '#1baca6',
    unitIds: [],
    testOutSteps: [
      {
        id: 'to-s6-1',
        tag: 'HARD PUZZLE',
        title: 'Back-Rank Deflection',
        coachPrompt: 'Sacrifice the Queen to break through on d8!',
        highlight: 'Sacrifice the Queen',
        hintText: 'Qxd8 first!',
        fen: '3rr1k1/5ppp/8/8/8/3Q4/5PPP/3R2K1 w - - 0 1',
        sequenceSan: ['Qxd8', 'Rxd8', 'Rxd8#'],
        midCoachPraise: ['Finish the mate!'],
        doneBanner: 'Section 6 Unlocked!',
        doneCoach: 'Sharp 1100+ calculation!',
      },
    ],
  },
  {
    id: 7,
    title: 'Section 7',
    eloRange: '1200+ ELO',
    description: 'Hone positional play and visualize longer tactical lines.',
    accent: '#f7c045',
    unitIds: [],
    testOutSteps: [
      {
        id: 'to-s7-1',
        tag: 'HARD PUZZLE',
        title: 'Grandmaster Discovery',
        coachPrompt: 'Unleash the Queen behind your Knight while attacking Black’s Queen!',
        highlight: 'discovered check',
        hintText: 'Jump to f5+!',
        fen: '4k3/8/3q4/8/8/4N3/4Q3/6K1 w - - 0 1',
        sequenceSan: ['Nf5+', 'Kd7', 'Nxd6'],
        midCoachPraise: ['Take the Queen!'],
        doneBanner: 'Section 7 Mastered!',
        doneCoach: 'Welcome to 1200+ Chess Mastery!',
      },
    ],
  },
];

// ================= DAILY PUZZLE CALENDAR POOL =================
const RAW_DAILY_PUZZLES: DailyPuzzleDef[] = [
  {
    id: 'dp-1',
    title: 'Royal Fork Blitz',
    elo: 700,
    movesToSolve: 2,
    coachPrompt: 'Let’s see if you can take this one down!',
    fen: '2q1k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
    sequenceSan: ['Nd6+', 'Kd7', 'Nxc8'],
    hintText: 'Jump your Knight to d6+ to fork King and Queen!',
    doneCoach: 'You crushed it!',
  },
  {
    id: 'dp-2',
    title: 'Opera Deflection',
    elo: 900,
    movesToSolve: 2,
    coachPrompt: 'Spot the Queen sacrifice that forces mate!',
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
    sequenceSan: ['Qb8+', 'Nxb8', 'Rd8#'],
    hintText: 'Deflect the Knight guarding d8 with Qb8+!',
    doneCoach: 'Grandmaster solve!',
  },
  {
    id: 'dp-3',
    title: 'Smothered Magic',
    elo: 1000,
    movesToSolve: 2,
    coachPrompt: 'Can you trap the King behind his own Rook?',
    fen: '5r1k/6pp/7N/8/2Q5/8/8/6K1 w - - 0 1',
    sequenceSan: ['Qg8+', 'Rxg8', 'Nf7#'],
    hintText: 'Give away your Queen on g8+!',
    doneCoach: 'Pure poetry!',
  },
  {
    id: 'dp-4',
    title: 'Anastasia’s Strike',
    elo: 850,
    movesToSolve: 2,
    coachPrompt: 'Break open the h-file with a thunderbolt!',
    fen: '5r1k/4Nppp/8/8/8/8/4Q2R/6K1 w - - 0 1',
    sequenceSan: ['Rxh7+', 'Kxh7', 'Qh5#'],
    hintText: 'Smash h7 with your Rook!',
    doneCoach: 'Unstoppable mate!',
  },
  {
    id: 'dp-5',
    title: 'Under-Promo Genius',
    elo: 1100,
    movesToSolve: 2,
    coachPrompt: 'Picking a Queen loses — find the surprise promotion!',
    fen: '8/4P3/3k1q2/8/8/8/8/7K w - - 0 1',
    sequenceSan: ['e8=N+', 'Ke7', 'Nxf6'],
    hintText: 'Promote to a Knight on e8!',
    doneCoach: 'Huge brain move!',
  },
  {
    id: 'dp-6',
    title: 'Back-Rank Breaker',
    elo: 800,
    movesToSolve: 2,
    coachPrompt: 'Count defenders and strike on d8!',
    fen: '3rr1k1/5ppp/8/8/8/3Q4/5PPP/3R2K1 w - - 0 1',
    sequenceSan: ['Qxd8', 'Rxd8', 'Rxd8#'],
    hintText: 'Lead with your Queen on d8!',
    doneCoach: 'Clean calculation!',
  },
  {
    id: 'dp-7',
    title: 'In-Between Check',
    elo: 950,
    movesToSolve: 2,
    coachPrompt: 'Don’t trade yet — check the King first!',
    fen: '3rk3/8/8/8/2B5/8/3R4/4K3 w - - 0 1',
    sequenceSan: ['Bb5+', 'Ke7', 'Rxd8'],
    hintText: 'Throw in Bb5+ before taking the Rook!',
    doneCoach: 'Zwischenzug mastery!',
  },
];

function validateStep(step: PathLessonStep): boolean {
  try {
    const g = new Chess(step.fen);
    for (const san of step.sequenceSan) {
      if (!g.move(san)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function validateUnits(units: ChessPathUnit[]): ChessPathUnit[] {
  return units.map((unit) => ({
    ...unit,
    nodes: unit.nodes.map((node) => {
      if (node.type === 'chest' || node.type === 'craze' || node.type === 'match') return node;
      return { ...node, steps: node.steps.filter(validateStep) };
    }),
  }));
}

function validateSections(sections: ChessSectionDef[]): ChessSectionDef[] {
  return sections.map((sec) => ({
    ...sec,
    testOutSteps: sec.testOutSteps.filter(validateStep),
  }));
}

function validateDailyPuzzles(list: DailyPuzzleDef[]): DailyPuzzleDef[] {
  return list.filter((p) => {
    try {
      const g = new Chess(p.fen);
      for (const san of p.sequenceSan) {
        if (!g.move(san)) return false;
      }
      return true;
    } catch {
      return false;
    }
  });
}

export const CHESS_PATH_UNITS: ChessPathUnit[] = validateUnits(RAW_UNITS);
export const CHESS_SECTIONS: ChessSectionDef[] = validateSections(RAW_SECTIONS);
export const DAILY_PUZZLES: DailyPuzzleDef[] = validateDailyPuzzles(RAW_DAILY_PUZZLES);
