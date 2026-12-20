import { ChessPieceStyleId } from '../components/ChessPieceModel';

export type BotCategory =
  | 'New to Chess'
  | 'Adaptive'
  | 'Beginner'
  | 'Intermediate'
  | 'Advanced'
  | 'Master'
  | 'Athletes'
  | 'Musicians'
  | 'Creators'
  | 'Top Players'
  | 'Personalities'
  | 'Engine';

export interface ChessBotProfile {
  id: string;
  name: string;
  elo: number;
  displayElo?: string;
  category: BotCategory;
  flag: string;
  quote: string;
  captureLine?: string;
  blunderLine?: string;
  brilliantLine?: string;
  winLine: string;
  loseLine: string;
  avatarBg: string;
  hairColor: string;
  skinColor: string;
  shirtColor: string;
  depth: 0 | 1 | 2 | 3;
  blunderRate: number;
  isMittens?: boolean;
  isEngine?: boolean;
  adaptiveMin?: number;
  adaptiveMax?: number;
}

export const BOT_CATEGORIES: BotCategory[] = [
  'New to Chess',
  'Adaptive',
  'Beginner',
  'Intermediate',
  'Advanced',
  'Master',
  'Athletes',
  'Musicians',
  'Creators',
  'Top Players',
  'Personalities',
  'Engine',
];

const ENGINE_BOTS: ChessBotProfile[] = Array.from({ length: 25 }, (_, i) => {
  const lvl = i + 1;
  const elo = Math.min(3200, Math.round(250 + i * 122.9));
  const depth: 0 | 1 | 2 | 3 = lvl <= 4 ? 0 : lvl <= 12 ? 1 : lvl <= 20 ? 2 : 3;
  const blunderRate = lvl <= 3 ? 0.58 - i * 0.1 : lvl <= 10 ? Math.max(0.06, 0.34 - lvl * 0.028) : lvl <= 18 ? Math.max(0.005, 0.07 - (lvl - 10) * 0.008) : 0;
  return {
    id: `engine-${lvl}`,
    name: `Engine Level ${lvl}`,
    elo,
    category: 'Engine',
    flag: '⚙️',
    quote: `Calibrated neural evaluation depth ${depth + 1} (${elo} ELO).`,
    captureLine: 'Material imbalance recorded.',
    blunderLine: 'Inaccuracy detected in your structure.',
    brilliantLine: 'Unusual tactical sequence calculated!',
    winLine: `Engine Level ${lvl} converted the position cleanly.`,
    loseLine: `You outcalculated Engine Level ${lvl} (${elo})!`,
    avatarBg: lvl >= 20 ? '#18181b' : lvl >= 12 ? '#27272a' : '#312e2b',
    hairColor: '#a1a1aa',
    skinColor: '#e4e4e7',
    shirtColor: '#18181b',
    depth,
    blunderRate,
    isEngine: true,
  };
});

export const CHESS_BOTS_CATALOG: ChessBotProfile[] = [
  // New to Chess
  {
    id: 'martin',
    name: 'Martin',
    elo: 250,
    category: 'New to Chess',
    flag: '🇧🇬',
    quote: 'Здравейте! My 4 year old son just beat me - ouch!',
    captureLine: 'Ooh, you grabbed one of my pieces!',
    blunderLine: 'Wait... was I supposed to leave my rook there?',
    brilliantLine: 'Whoa!! Even my kids saw how awesome that move was!',
    winLine: 'Wait—did I actually win a game?! Beginners luck for me!',
    loseLine: 'Great game! My kids are going to laugh when I tell them.',
    avatarBg: '#4c7758',
    hairColor: '#3b2f2f',
    skinColor: '#f3c6a5',
    shirtColor: '#7c2d12',
    depth: 0,
    blunderRate: 0.72,
  },
  {
    id: 'wayne',
    name: 'Wayne',
    elo: 250,
    category: 'New to Chess',
    flag: '🇺🇸',
    quote: 'I mostly move whichever pawn feels lonely.',
    captureLine: 'Nice catch!',
    blunderLine: 'Oops, forgot which diagonal the bishop uses.',
    brilliantLine: 'That looked like wizardry!',
    winLine: 'Beginner magic came through!',
    loseLine: 'Fun match! Let’s play again anytime.',
    avatarBg: '#334155',
    hairColor: '#451a03',
    skinColor: '#e0a984',
    shirtColor: '#1e293b',
    depth: 0,
    blunderRate: 0.68,
  },
  {
    id: 'fabian',
    name: 'Fabian',
    elo: 300,
    category: 'New to Chess',
    flag: '🇩🇪',
    quote: 'Just started learning yesterday. Go easy on me!',
    captureLine: 'Hey, I liked that knight!',
    blunderLine: 'Hmm, maybe my queen shouldn’t stand there.',
    brilliantLine: 'Wait, how did you even spot that?!',
    winLine: 'I survived! Wait until my club hears about this!',
    loseLine: 'Good game! I learned a ton from your moves.',
    avatarBg: '#0284c7',
    hairColor: '#78350f',
    skinColor: '#f5d0b5',
    shirtColor: '#0369a1',
    depth: 0,
    blunderRate: 0.62,
  },
  {
    id: 'elani',
    name: 'Elani',
    elo: 400,
    category: 'New to Chess',
    flag: '🇺🇸',
    quote: 'Just learning the ropes — have fun!',
    captureLine: 'Oh no, my favorite piece!',
    blunderLine: 'Did I hang something again?',
    brilliantLine: 'Whoa!! Look at that brilliant strike!',
    winLine: 'Yay, my knights actually coordinated!',
    loseLine: 'Nice moves! I’m learning from watching you.',
    avatarBg: '#2563eb',
    hairColor: '#4a2511',
    skinColor: '#e8b48e',
    shirtColor: '#1d4ed8',
    depth: 0,
    blunderRate: 0.56,
  },
  {
    id: 'aron',
    name: 'Aron',
    elo: 400,
    category: 'New to Chess',
    flag: '🇩🇪',
    quote: 'Every grandmaster started at 400.',
    winLine: 'Did I really pull that off?',
    loseLine: 'Clean checkmate, well played!',
    avatarBg: '#4f46e5',
    hairColor: '#d97706',
    skinColor: '#f5d0b5',
    shirtColor: '#312e81',
    depth: 0,
    blunderRate: 0.55,
  },

  // Adaptive Bots
  {
    id: 'jimmy',
    name: 'Jimmy (Adaptive)',
    elo: 800,
    displayElo: '600-1500',
    category: 'Adaptive',
    flag: '🇺🇸',
    quote: 'I scale my thinking to match your accuracy move-for-move.',
    captureLine: 'Sharp trade — adjusting my calculation level.',
    blunderLine: 'Careful, I adapt fast when pieces stay loose.',
    brilliantLine: 'Brilliant tactical find! Stepping up my game!',
    winLine: 'Consistent pressure paid off in the end.',
    loseLine: 'Strong accuracy! My adaptive engine will play tougher next time.',
    avatarBg: '#0d9488',
    hairColor: '#27272a',
    skinColor: '#dca57e',
    shirtColor: '#115e59',
    depth: 1,
    blunderRate: 0.18,
    adaptiveMin: 600,
    adaptiveMax: 1500,
  },
  {
    id: 'filip',
    name: 'Filip (Adaptive)',
    elo: 1150,
    displayElo: '700-1900',
    category: 'Adaptive',
    flag: '🇵🇱',
    quote: 'You play sharp, I play sharper. You relax, I loosen up.',
    captureLine: 'Good eye. Turning up the heat.',
    brilliantLine: 'What a sacrifice!! Adjusting to master defense!',
    winLine: 'Kept pace with you and found the edge.',
    loseLine: 'You overpowered my adaptive curve cleanly!',
    avatarBg: '#0369a1',
    hairColor: '#1f2937',
    skinColor: '#f3c6a5',
    shirtColor: '#0c4a6e',
    depth: 2,
    blunderRate: 0.1,
    adaptiveMin: 700,
    adaptiveMax: 1900,
  },
  {
    id: 'amara-adaptive',
    name: 'Amara (Adaptive)',
    elo: 1400,
    displayElo: '900-2200',
    category: 'Adaptive',
    flag: '🇬🇭',
    quote: 'Ready to stretch your rating ceiling?',
    winLine: 'Tight tactical control sealed the win.',
    loseLine: 'Brilliant progression — your peak rating shows!',
    avatarBg: '#7c3aed',
    hairColor: '#09090b',
    skinColor: '#8d5524',
    shirtColor: '#4c1d95',
    depth: 2,
    blunderRate: 0.06,
    adaptiveMin: 900,
    adaptiveMax: 2200,
  },

  // Beginner (15 Bots)
  { id: 'zara', name: 'Zara', elo: 450, category: 'Beginner', flag: '🇨🇦', quote: 'Watch out for my sneaky pawns!', winLine: 'Pawn power for the win!', loseLine: 'You spotted my fork too early!', avatarBg: '#059669', hairColor: '#1f2937', skinColor: '#d49a73', shirtColor: '#065f46', depth: 0, blunderRate: 0.48 },
  { id: 'nikola', name: 'Nikola', elo: 500, category: 'Beginner', flag: '🇷🇸', quote: 'I love pushing h4 and a4 on move one.', winLine: 'Flank pawns win games!', loseLine: 'You attacked my open king!', avatarBg: '#be123c', hairColor: '#18181b', skinColor: '#e8b48e', shirtColor: '#881337', depth: 0, blunderRate: 0.44 },
  { id: 'emir', name: 'Emir', elo: 550, category: 'Beginner', flag: '🇹🇷', quote: 'I love trading queens early!', winLine: 'Endgame grind paid off!', loseLine: 'Strong endgame technique.', avatarBg: '#b91c1c', hairColor: '#18181b', skinColor: '#e0a984', shirtColor: '#7f1d1d', depth: 0, blunderRate: 0.41 },
  { id: 'mateo', name: 'Mateo', elo: 575, category: 'Beginner', flag: '🇦🇷', quote: 'Castling is optional, right?', winLine: 'Center attack crashed through!', loseLine: 'Okay, next time I’ll castle.', avatarBg: '#0284c7', hairColor: '#27272a', skinColor: '#dca57e', shirtColor: '#0369a1', depth: 0, blunderRate: 0.39 },
  { id: 'mei', name: 'Mei', elo: 600, category: 'Beginner', flag: '🇸🇬', quote: 'Knights on the rim aren’t dim... usually.', winLine: 'Knight hop got the royal fork!', loseLine: 'Well defended against my knights.', avatarBg: '#db2777', hairColor: '#09090b', skinColor: '#f4d1b8', shirtColor: '#831843', depth: 0, blunderRate: 0.37 },
  { id: 'sven', name: 'Sven', elo: 650, category: 'Beginner', flag: '🇸🇪', quote: 'Solid center control beats chaos.', winLine: 'Held the center all game!', loseLine: 'My king safety fell apart.', avatarBg: '#0f766e', hairColor: '#eab308', skinColor: '#f6d5bc', shirtColor: '#134e4a', depth: 0, blunderRate: 0.35 },
  { id: 'quinn', name: 'Quinn', elo: 675, category: 'Beginner', flag: '🇮🇪', quote: 'Wait till you see my bishop battery.', winLine: 'Sniper bishop struck across the board!', loseLine: 'You blocked the long diagonal cleanly.', avatarBg: '#15803d', hairColor: '#b45309', skinColor: '#f5d0b5', shirtColor: '#14532d', depth: 1, blunderRate: 0.34 },
  { id: 'sofia', name: 'Sofia', elo: 700, category: 'Beginner', flag: '🇮🇹', quote: 'Italian Game every single morning.', winLine: 'Classical control wins the day.', loseLine: 'Great tactical counter-attack!', avatarBg: '#9333ea', hairColor: '#4a2511', skinColor: '#edc19e', shirtColor: '#581c87', depth: 1, blunderRate: 0.32 },
  { id: 'olga', name: 'Olga', elo: 725, category: 'Beginner', flag: '🇺🇦', quote: 'Count your defenders before capturing.', winLine: 'Gotcha on that undefended pawn!', loseLine: 'Impressive defensive calculation.', avatarBg: '#2563eb', hairColor: '#fcd34d', skinColor: '#f7d8c1', shirtColor: '#1e3a8a', depth: 1, blunderRate: 0.3 },
  { id: 'laura', name: 'Laura', elo: 750, category: 'Beginner', flag: '🇬🇧', quote: 'Careful — I look for forks every move.', winLine: 'Royal fork! Didn’t see that coming?', loseLine: 'Impressive defense against my knights.', avatarBg: '#7c3aed', hairColor: '#78350f', skinColor: '#f2c7a7', shirtColor: '#4c1d95', depth: 1, blunderRate: 0.29 },
  { id: 'liam', name: 'Liam', elo: 775, category: 'Beginner', flag: '🇳🇿', quote: 'Always castle kingside by move 7.', winLine: 'Safe king won the endgame.', loseLine: 'Clean attack on my kingside!', avatarBg: '#047857', hairColor: '#713f12', skinColor: '#f3c6a5', shirtColor: '#064e3b', depth: 1, blunderRate: 0.28 },
  { id: 'nelson', name: 'Nelson', elo: 800, category: 'Beginner', flag: '🇯🇲', quote: 'Yes, I really am moving my Queen out on move 2.', captureLine: 'Queen raid works every time!', winLine: 'Queen attack cannot be stopped!', loseLine: 'Okay, bringing the Queen early backfired.', avatarBg: '#ea580c', hairColor: '#111827', skinColor: '#8d5524', shirtColor: '#9a3412', depth: 1, blunderRate: 0.27 },
  { id: 'karim', name: 'Karim', elo: 820, category: 'Beginner', flag: '🇲🇦', quote: 'One pin is worth two checks.', winLine: 'Absolute pin sealed the deal!', loseLine: 'Nice escape from the pin.', avatarBg: '#0891b2', hairColor: '#18181b', skinColor: '#c68642', shirtColor: '#155e75', depth: 1, blunderRate: 0.25 },
  { id: 'nadia', name: 'Nadia', elo: 840, category: 'Beginner', flag: '🇫🇷', quote: 'Every pawn move weakens squares behind it.', winLine: 'Slipped through your weak squares!', loseLine: 'Rock-solid pawn chain!', avatarBg: '#be185d', hairColor: '#27272a', skinColor: '#f1c7a7', shirtColor: '#831843', depth: 1, blunderRate: 0.24 },
  { id: 'hans-b', name: 'Hans', elo: 850, category: 'Beginner', flag: '🇩🇰', quote: 'Tactics start once both rooks connect.', winLine: 'Connected rooks took over the open file!', loseLine: 'You dominated the open files first.', avatarBg: '#475569', hairColor: '#ca8a04', skinColor: '#f6d5bc', shirtColor: '#1e293b', depth: 1, blunderRate: 0.23 },

  // Intermediate (15 Bots)
  { id: 'wendy', name: 'Wendy', elo: 950, category: 'Intermediate', flag: '🇦🇺', quote: 'Let’s play a sharp tactical battle!', winLine: 'Tactics win games!', loseLine: 'Sharp eyes — you countered my attack.', avatarBg: '#db2777', hairColor: '#b45309', skinColor: '#f3c6a5', shirtColor: '#831843', depth: 1, blunderRate: 0.2 },
  { id: 'maria', name: 'Maria', elo: 1000, category: 'Intermediate', flag: '🇧🇷', quote: 'Gambit a pawn for initiative every time.', winLine: 'Initiative carried right into checkmate!', loseLine: 'Cold defense! You kept the extra pawn.', avatarBg: '#16a34a', hairColor: '#1c1917', skinColor: '#c68642', shirtColor: '#14532d', depth: 1, blunderRate: 0.18 },
  { id: 'antonio', name: 'Antonio', elo: 1050, category: 'Intermediate', flag: '🇪🇸', quote: 'Patience wins long positional games.', winLine: 'Positional squeeze complete.', loseLine: 'You broke through my pawn chain!', avatarBg: '#2563eb', hairColor: '#27272a', skinColor: '#dca57e', shirtColor: '#1e3a8a', depth: 1, blunderRate: 0.16 },
  { id: 'amir', name: 'Amir', elo: 1075, category: 'Intermediate', flag: '🇪🇬', quote: 'Discovered checks are my favorite tactic.', winLine: 'Surprise discovered attack!', loseLine: 'Stepped right out of the danger zone.', avatarBg: '#b45309', hairColor: '#09090b', skinColor: '#b57b4c', shirtColor: '#451a03', depth: 1, blunderRate: 0.15 },
  { id: 'hugo', name: 'Hugo', elo: 1100, category: 'Intermediate', flag: '🇧🇪', quote: 'Rooks belong behind passed pawns.', winLine: 'Passed pawn rolled straight down the board!', loseLine: 'Great blockade on my passer.', avatarBg: '#374151', hairColor: '#451a03', skinColor: '#f0c5a5', shirtColor: '#111827', depth: 1, blunderRate: 0.14 },
  { id: 'jade', name: 'Jade', elo: 1150, category: 'Intermediate', flag: '🇰🇷', quote: 'Show me your favorite opening.', winLine: 'My bishops sliced the board.', loseLine: 'Well calculated finish!', avatarBg: '#0891b2', hairColor: '#09090b', skinColor: '#f4d1b8', shirtColor: '#164e63', depth: 1, blunderRate: 0.12 },
  { id: 'sasha', name: 'Sasha', elo: 1175, category: 'Intermediate', flag: '🇵🇹', quote: 'Control d5 and the game plays itself.', winLine: 'Outpost knight decided everything!', loseLine: 'Impressive fight for central squares.', avatarBg: '#0d9488', hairColor: '#78350f', skinColor: '#e8b48e', shirtColor: '#115e59', depth: 1, blunderRate: 0.11 },
  { id: 'noah', name: 'Noah', elo: 1200, category: 'Intermediate', flag: '🇺🇸', quote: '1200 club — zero free pieces allowed.', winLine: 'Punished a tiny slip right on cue.', loseLine: 'Clean intermediate mastery!', avatarBg: '#4f46e5', hairColor: '#1f2937', skinColor: '#f2c7a7', shirtColor: '#312e81', depth: 1, blunderRate: 0.1 },
  { id: 'tessa', name: 'Tessa', elo: 1225, category: 'Intermediate', flag: '🇳🇱', quote: 'Endgame precision separates 1200 from 1500.', winLine: 'Active king in the endgame won it!', loseLine: 'Calculated that king race better than me.', avatarBg: '#9333ea', hairColor: '#d97706', skinColor: '#f6d4bc', shirtColor: '#581c87', depth: 1, blunderRate: 0.095 },
  { id: 'omar', name: 'Omar', elo: 1250, category: 'Intermediate', flag: '🇯🇴', quote: 'Sicilian Najdorf dreams all day.', winLine: 'Counter-attack smashed your center!', loseLine: 'Your e5 break hit hard!', avatarBg: '#b91c1c', hairColor: '#111827', skinColor: '#d49a73', shirtColor: '#7f1d1d', depth: 1, blunderRate: 0.09 },
  { id: 'chloe', name: 'Chloe', elo: 1275, category: 'Intermediate', flag: '🇫🇷', quote: 'Every tempo matters in the middlegame.', winLine: 'Won three tempi and the attack.', loseLine: 'Respect for that calm defense!', avatarBg: '#ec4899', hairColor: '#4a2511', skinColor: '#f5d0b5', shirtColor: '#831843', depth: 1, blunderRate: 0.085 },
  { id: 'david', name: 'David', elo: 1300, category: 'Intermediate', flag: '🇫🇷', quote: 'I punish hanging pieces immediately.', winLine: 'Every loose piece matters!', loseLine: 'Zero mistakes from you — respect.', avatarBg: '#65a30d', hairColor: '#451a03', skinColor: '#edc19e', shirtColor: '#365314', depth: 1, blunderRate: 0.08 },
  { id: 'jonas', name: 'Jonas', elo: 1320, category: 'Intermediate', flag: '🇩🇪', quote: 'Bishop pair in open positions is unstoppable.', winLine: 'Bishops owned every diagonal!', loseLine: 'Nice closed-position fortress!', avatarBg: '#0369a1', hairColor: '#ca8a04', skinColor: '#f7d8c1', shirtColor: '#0c4a6e', depth: 2, blunderRate: 0.075 },
  { id: 'ravi', name: 'Ravi', elo: 1340, category: 'Intermediate', flag: '🇮🇳', quote: 'Spot the hidden fork before it lands.', winLine: 'Forked the king and rook!', loseLine: 'You anticipated every threat.', avatarBg: '#ea580c', hairColor: '#09090b', skinColor: '#a96e40', shirtColor: '#9a3412', depth: 2, blunderRate: 0.07 },
  { id: 'elena-k', name: 'Klara', elo: 1350, category: 'Intermediate', flag: '🇨🇿', quote: 'Ready to graduate to Advanced tier?', winLine: 'Just a bit more calculation next time!', loseLine: 'Welcome to 1400+ strength!', avatarBg: '#059669', hairColor: '#78350f', skinColor: '#f1c7a7', shirtColor: '#065f46', depth: 2, blunderRate: 0.065 },

  // Advanced (20 Bots)
  { id: 'liam-adv', name: 'Lorenzo', elo: 1400, category: 'Advanced', flag: '🇮🇹', quote: 'Sharp Italian lines — show me theory.', winLine: 'Out-prepared out of the opening.', loseLine: 'Your preparation went deep!', avatarBg: '#2563eb', hairColor: '#1c1917', skinColor: '#e8b48e', shirtColor: '#1e3a8a', depth: 2, blunderRate: 0.08 },
  { id: 'miguel', name: 'Miguel', elo: 1450, category: 'Advanced', flag: '🇲🇽', quote: 'I calculate deep sacrifices.', winLine: 'Sacrifice, pin, mate!', loseLine: 'You defended every tactical threat.', avatarBg: '#b91c1c', hairColor: '#1c1917', skinColor: '#c68642', shirtColor: '#7f1d1d', depth: 2, blunderRate: 0.075 },
  { id: 'isabel', name: 'Isabel', elo: 1475, category: 'Advanced', flag: '🇪🇸', quote: 'Overload the defender — that is the secret.', winLine: 'Overloaded your back-rank defender!', loseLine: 'Rock-solid coordination!', avatarBg: '#be123c', hairColor: '#27272a', skinColor: '#dca57e', shirtColor: '#881337', depth: 2, blunderRate: 0.07 },
  { id: 'oskar', name: 'Oskar', elo: 1500, category: 'Advanced', flag: '🇸🇪', quote: 'Halfway to Master — no sloppy pawn pushes.', winLine: 'Converted the extra pawn smoothly.', loseLine: 'Brilliant counterplay!', avatarBg: '#0f766e', hairColor: '#eab308', skinColor: '#f6d5bc', shirtColor: '#134e4a', depth: 2, blunderRate: 0.065 },
  { id: 'priya', name: 'Priya', elo: 1525, category: 'Advanced', flag: '🇮🇳', quote: 'Prophylaxis first, attack second.', winLine: 'Stopped your plan before executing mine.', loseLine: 'Even prophylaxis couldn’t halt that attack!', avatarBg: '#7c3aed', hairColor: '#09090b', skinColor: '#b57b4c', shirtColor: '#4c1d95', depth: 2, blunderRate: 0.06 },
  { id: 'nora', name: 'Nora', elo: 1550, category: 'Advanced', flag: '🇳🇴', quote: 'Let’s test your endgame discipline.', winLine: 'King opposition decided it.', loseLine: 'Clean conversion in the endgame.', avatarBg: '#6d28d9', hairColor: '#fcd34d', skinColor: '#f7d8c1', shirtColor: '#4c1d95', depth: 2, blunderRate: 0.05 },
  { id: 'tariq', name: 'Tariq', elo: 1575, category: 'Advanced', flag: '🇸🇦', quote: 'Zugzwang is the prettiest tactic in chess.', winLine: 'Out of good moves — zugzwang!', loseLine: 'Kept plenty of reserve tempi!', avatarBg: '#065f46', hairColor: '#18181b', skinColor: '#c68642', shirtColor: '#022c22', depth: 2, blunderRate: 0.048 },
  { id: 'freya', name: 'Freya', elo: 1600, category: 'Advanced', flag: '🇮🇸', quote: '1600 strength — one slip decides the game.', winLine: 'Caught the loose square immediately.', loseLine: 'Flawless technique!', avatarBg: '#0369a1', hairColor: '#fde047', skinColor: '#f7d8c1', shirtColor: '#0c4a6e', depth: 2, blunderRate: 0.044 },
  { id: 'marco', name: 'Marco', elo: 1625, category: 'Advanced', flag: '🇨🇭', quote: 'Rook lifts create instant mate threats.', winLine: 'Rook lift on the g-file landed!', loseLine: 'Your counter on the opposite wing won!', avatarBg: '#475569', hairColor: '#27272a', skinColor: '#f0c5a5', shirtColor: '#1e293b', depth: 2, blunderRate: 0.04 },
  { id: 'wally', name: 'Wally', elo: 1650, category: 'Advanced', flag: '🇳🇱', quote: 'Steady pressure, zero mercy.', winLine: 'Outlasted you in complications.', loseLine: 'Brilliant tactical calculation!', avatarBg: '#0284c7', hairColor: '#9ca3af', skinColor: '#f1c7a7', shirtColor: '#0369a1', depth: 2, blunderRate: 0.036 },
  { id: 'viktor', name: 'Viktor', elo: 1675, category: 'Advanced', flag: '🇺🇦', quote: 'Trade into winning pawn endgames early.', winLine: 'Calculated the pawn breakthrough cleanly.', loseLine: 'You found the winning triangulation!', avatarBg: '#dc2626', hairColor: '#71717a', skinColor: '#f3c6a5', shirtColor: '#7f1d1d', depth: 2, blunderRate: 0.032 },
  { id: 'mina', name: 'Mina', elo: 1700, category: 'Advanced', flag: '🇯🇵', quote: 'Minor piece imbalance creates winning chances.', winLine: 'Dominated with the strong knight outpost.', loseLine: 'Impressive active defense!', avatarBg: '#db2777', hairColor: '#09090b', skinColor: '#f5d0b5', shirtColor: '#831843', depth: 2, blunderRate: 0.028 },
  { id: 'lukas', name: 'Lukas', elo: 1720, category: 'Advanced', flag: '🇦🇹', quote: 'Every move asks a question.', winLine: 'Found the only tactical flaw.', loseLine: 'Answered every question with precision!', avatarBg: '#1d4ed8', hairColor: '#451a03', skinColor: '#f2c7a7', shirtColor: '#1e3a8a', depth: 2, blunderRate: 0.025 },
  { id: 'camille', name: 'Camille', elo: 1740, category: 'Advanced', flag: '🇫🇷', quote: 'Queen’s Gambit positional mastery.', winLine: 'Minority attack crushed the queenside.', loseLine: 'Well-timed central counterplay!', avatarBg: '#9333ea', hairColor: '#78350f', skinColor: '#f4d1b8', shirtColor: '#581c87', depth: 2, blunderRate: 0.022 },
  { id: 'arthur', name: 'Arthur', elo: 1750, category: 'Advanced', flag: '🇬🇧', quote: 'Prepare for classical precision.', winLine: 'Technical perfection on the d-file.', loseLine: 'Master-level precision from you!', avatarBg: '#374151', hairColor: '#d1d5db', skinColor: '#f0c5a5', shirtColor: '#111827', depth: 2, blunderRate: 0.02 },
  { id: 'kenji', name: 'Kenji', elo: 1775, category: 'Advanced', flag: '🇯🇵', quote: 'Quiet moves after tactical storms win games.', winLine: 'Quiet prophylactic move sealed it.', loseLine: 'Saw right through my trap!', avatarBg: '#0891b2', hairColor: '#09090b', skinColor: '#f4d1b8', shirtColor: '#164e63', depth: 2, blunderRate: 0.018 },
  { id: 'yuna', name: 'Yuna', elo: 1800, category: 'Advanced', flag: '🇰🇷', quote: 'Calculate 4 moves deep or get trapped.', winLine: 'Tactical trap closed on move 28.', loseLine: 'Your calculation depth is terrifying!', avatarBg: '#be185d', hairColor: '#18181b', skinColor: '#f5d0b5', shirtColor: '#831843', depth: 2, blunderRate: 0.015 },
  { id: 'stefan', name: 'Stefan', elo: 1820, category: 'Advanced', flag: '🇩🇪', quote: 'No weaknesses, no mercy on open files.', winLine: 'Seventh rank rook domination!', loseLine: 'Held the seventh rank cleanly.', avatarBg: '#1e293b', hairColor: '#ca8a04', skinColor: '#f6d5bc', shirtColor: '#0f172a', depth: 2, blunderRate: 0.014 },
  { id: 'clara', name: 'Clara', elo: 1840, category: 'Advanced', flag: '🇨🇦', quote: 'Doubled rooks on the c-file incoming.', winLine: 'Infiltration complete!', loseLine: 'Tactical perfection — ready for Master bots!', avatarBg: '#15803d', hairColor: '#4a2511', skinColor: '#f2c7a7', shirtColor: '#14532d', depth: 2, blunderRate: 0.012 },
  { id: 'boris', name: 'Boris', elo: 1850, category: 'Advanced', flag: '🇷🇺', quote: 'Endgame grind specialist.', winLine: 'Rook endgame precision never fails.', loseLine: 'You beat me in my own endgame territory!', avatarBg: '#7f1d1d', hairColor: '#9ca3af', skinColor: '#edc19e', shirtColor: '#450a0a', depth: 2, blunderRate: 0.01 },

  // Master (10 Bots)
  { id: 'elena', name: 'Elena', elo: 1950, category: 'Master', flag: '🇺🇦', quote: 'WGM precision — don’t leave a weakness.', winLine: 'Your weak squares cost the game.', loseLine: 'Grandmaster effort — well deserved!', avatarBg: '#6d28d9', hairColor: '#7c2d12', skinColor: '#f6d4bc', shirtColor: '#2e1065', depth: 2, blunderRate: 0 },
  { id: 'noam', name: 'Noam', elo: 2050, category: 'Master', flag: '🇮🇱', quote: 'Find the best move or get crushed.', winLine: 'Checkmate was forced 3 moves ago.', loseLine: 'I’m genuinely impressed!', avatarBg: '#1d4ed8', hairColor: '#1f2937', skinColor: '#dfaa84', shirtColor: '#1e3a8a', depth: 2, blunderRate: 0 },
  { id: 'levy-master', name: 'IM LevyBot', elo: 2150, category: 'Master', flag: '🇺🇸', quote: 'AND HE SACRIFICES... THE ROOOOK!!', brilliantLine: 'THAT WAS AN ACTUAL BRILLIANT MOVE!!', winLine: 'Subscribed to checkmate!', loseLine: 'Wait — you sacrificed the rook on ME?!', avatarBg: '#0369a1', hairColor: '#18181b', skinColor: '#f3c6a5', shirtColor: '#0c4a6e', depth: 2, blunderRate: 0 },
  { id: 'dania', name: 'Dania', elo: 2200, category: 'Master', flag: '🇪🇬', quote: 'Every tempo counts at Master level.', winLine: 'Dominated the open files.', loseLine: 'Unbelievable precision!', avatarBg: '#b45309', hairColor: '#111827', skinColor: '#b57b4c', shirtColor: '#451a03', depth: 2, blunderRate: 0 },
  { id: 'judit-master', name: 'GM Judit', elo: 2350, category: 'Master', flag: '🇭🇺', quote: 'Attack the king cleanly and relentlessly.', winLine: 'Attacking chess always finds a way!', loseLine: 'Defended like a true World Champion!', avatarBg: '#9333ea', hairColor: '#78350f', skinColor: '#f6d5bc', shirtColor: '#581c87', depth: 3, blunderRate: 0 },
  { id: 'mikhail-master', name: 'GM Mikhail', elo: 2380, category: 'Master', flag: '🇱🇻', quote: 'Take your opponent into a deep dark forest where 2+2=5.', winLine: 'Sacrifice after sacrifice led to mate!', loseLine: 'Your defensive vision survived the storm!', avatarBg: '#7f1d1d', hairColor: '#18181b', skinColor: '#e8b48e', shirtColor: '#450a0a', depth: 3, blunderRate: 0 },
  { id: 'vishy-master', name: 'GM Vishy', elo: 2420, category: 'Master', flag: '🇮🇳', quote: 'Lightning speed intuition plus concrete depth.', winLine: 'Precision conversion from move 15.', loseLine: 'Sublime calculation from start to finish!', avatarBg: '#ea580c', hairColor: '#18181b', skinColor: '#a96e40', shirtColor: '#9a3412', depth: 3, blunderRate: 0 },
  { id: 'fabiano-master', name: 'GM Fabiano', elo: 2460, category: 'Master', flag: '🇺🇸', quote: 'Deep opening preparation meets cold conversion.', winLine: 'Converted the slight endgame edge cleanly.', loseLine: 'Zero inaccuracies from you!', avatarBg: '#2563eb', hairColor: '#27272a', skinColor: '#edc19e', shirtColor: '#1e3a8a', depth: 3, blunderRate: 0 },
  { id: 'hikaru-master', name: 'GM Hikaru', elo: 2520, category: 'Master', flag: '🇺🇸', quote: 'Okay, this is actually winning if takes takes takes...', winLine: 'Bongcloud-level confidence paid off!', loseLine: 'Chat, look at that accuracy!! Well played!', avatarBg: '#047857', hairColor: '#09090b', skinColor: '#f4d1b8', shirtColor: '#064e3b', depth: 3, blunderRate: 0 },
  { id: 'magnus-master', name: 'GM Magnus', elo: 2600, category: 'Master', flag: '🇳🇴', quote: 'I’ll grind a completely equal endgame forever until you crack.', winLine: 'Long technical grind succeeded.', loseLine: 'Incredible game — you out-played me!', avatarBg: '#1e293b', hairColor: '#713f12', skinColor: '#f6d5bc', shirtColor: '#0f172a', depth: 3, blunderRate: 0 },

  // Athletes
  { id: 'giannis', name: 'Giannis', elo: 950, category: 'Athletes', flag: '🇬🇷', quote: 'Chess keeps my court vision razor-sharp!', winLine: 'Dunked right onto the back rank!', loseLine: 'MVP moves right there!', avatarBg: '#15803d', hairColor: '#09090b', skinColor: '#7c4724', shirtColor: '#14532d', depth: 1, blunderRate: 0.18 },
  { id: 'cristiano-bot', name: 'Cristiano', elo: 1150, category: 'Athletes', flag: '🇵🇹', quote: 'Discipline on the board equals goals on the pitch. SIUUU!', winLine: 'SIUUU! Top-corner checkmate!', loseLine: 'Champions mentality from you!', avatarBg: '#b91c1c', hairColor: '#18181b', skinColor: '#d49a73', shirtColor: '#7f1d1d', depth: 1, blunderRate: 0.12 },
  { id: 'serena-bot', name: 'Serena', elo: 1250, category: 'Athletes', flag: '🇺🇸', quote: 'Ace the opening and attack with championship power.', winLine: 'Match point converted!', loseLine: 'Grand Slam chess!', avatarBg: '#7c3aed', hairColor: '#09090b', skinColor: '#7c4724', shirtColor: '#4c1d95', depth: 1, blunderRate: 0.09 },
  { id: 'jaylen-bot', name: 'Jaylen', elo: 1450, category: 'Athletes', flag: '🇺🇸', quote: 'Read the defense two plays ahead.', winLine: 'Fast break down the open h-file!', loseLine: 'You read every single play!', avatarBg: '#047857', hairColor: '#09090b', skinColor: '#8d5524', shirtColor: '#064e3b', depth: 2, blunderRate: 0.06 },

  // Musicians
  { id: 'dua-bot', name: 'Dua', elo: 850, category: 'Musicians', flag: '🇬🇧', quote: 'New rules on the board tonight — guard your king!', winLine: 'Levitating toward checkmate!', loseLine: 'Don’t start now — rematch!', avatarBg: '#db2777', hairColor: '#18181b', skinColor: '#edc19e', shirtColor: '#831843', depth: 1, blunderRate: 0.22 },
  { id: 'travis-bot', name: 'Travis', elo: 980, category: 'Musicians', flag: '🇺🇸', quote: 'Astroworld tactics — it’s lit!', winLine: 'Sicko Mode sacrifice!', loseLine: 'Clean beat switch by you!', avatarBg: '#713f12', hairColor: '#09090b', skinColor: '#8d5524', shirtColor: '#422006', depth: 1, blunderRate: 0.16 },
  { id: 'logic-bot', name: 'Logic', elo: 1200, category: 'Musicians', flag: '🇺🇸', quote: '1200 tactics while writing bars in my head.', winLine: 'Double-time fork landed!', loseLine: 'No pressure — pure genius moves!', avatarBg: '#2563eb', hairColor: '#27272a', skinColor: '#e8b48e', shirtColor: '#1e3a8a', depth: 1, blunderRate: 0.1 },
  { id: 'mozart-bot', name: 'Mozart', elo: 1650, category: 'Musicians', flag: '🇦🇹', quote: 'Every move is part of a classical symphony.', winLine: 'Checkmate in four harmonious movements!', loseLine: 'A masterpiece of counter-melody!', avatarBg: '#6d28d9', hairColor: '#f4f4f5', skinColor: '#f6d5bc', shirtColor: '#4c1d95', depth: 2, blunderRate: 0.03 },

  // Creators
  { id: 'mrbeast-bot', name: 'Jimmy B.', elo: 750, category: 'Creators', flag: '🇺🇸', quote: 'Last to blunder wins this 64-square challenge!', winLine: 'Survived the trap challenge!', loseLine: 'You actually beat the challenge cleanly!', avatarBg: '#0284c7', hairColor: '#451a03', skinColor: '#f3c6a5', shirtColor: '#0369a1', depth: 1, blunderRate: 0.28 },
  { id: 'gotham-creator', name: 'GothamChess', elo: 1350, category: 'Creators', flag: '🇺🇸', quote: 'Welcome to Guess the ELO live against YOU!', captureLine: 'Sacrifice the ROOK!', brilliantLine: 'THAT GETS DOUBLE EXCLAMATION POINTS!!', winLine: 'Pinned it to victory!', loseLine: 'You’re definitely higher rated than your badge!', avatarBg: '#0369a1', hairColor: '#18181b', skinColor: '#f3c6a5', shirtColor: '#0c4a6e', depth: 2, blunderRate: 0.06 },
  { id: 'botez-creator', name: 'Alex Botez', elo: 1450, category: 'Creators', flag: '🇨🇦', quote: 'Hopefully I don’t perform a Botez Gambit today.', winLine: 'Kept my queen safe this time!', loseLine: 'Okay maybe I pulled a tiny Botez Gambit...', avatarBg: '#be123c', hairColor: '#27272a', skinColor: '#f2c7a7', shirtColor: '#881337', depth: 2, blunderRate: 0.05 },
  { id: 'anna-cramling', name: 'Anna Cramling', elo: 1550, category: 'Creators', flag: '🇸🇪', quote: 'Welcome to the Cow Opening!! Let’s have fun!', winLine: 'The Cow conquered the center!', loseLine: 'Super fun match! Good game!', avatarBg: '#0d9488', hairColor: '#fde047', skinColor: '#f7d8c1', shirtColor: '#115e59', depth: 2, blunderRate: 0.04 },

  // Top Players
  { id: 'ding-top', name: 'Ding Liren', elo: 2780, category: 'Top Players', flag: '🇨🇳', quote: 'Calm calculation through the stormiest positions.', winLine: 'Subtle fortress breakthrough succeeded.', loseLine: 'Extraordinary accuracy against GM play!', avatarBg: '#b91c1c', hairColor: '#09090b', skinColor: '#f4d1b8', shirtColor: '#7f1d1d', depth: 3, blunderRate: 0 },
  { id: 'gukesh-top', name: 'Gukesh D', elo: 2795, category: 'Top Players', flag: '🇮🇳', quote: 'World Champion calculation — every pawn push counts.', winLine: 'Deep calculation paid off.', loseLine: 'World-class chess from you!', avatarBg: '#ea580c', hairColor: '#09090b', skinColor: '#a96e40', shirtColor: '#9a3412', depth: 3, blunderRate: 0 },
  { id: 'hikaru-top', name: 'Hikaru Nakamura', elo: 2805, category: 'Top Players', flag: '🇺🇸', quote: 'Speed, tricks, and endless resourcefulness.', winLine: 'Swindled or crushed — either way a win!', loseLine: 'Wait—that accuracy is unreal!', avatarBg: '#047857', hairColor: '#09090b', skinColor: '#f4d1b8', shirtColor: '#064e3b', depth: 3, blunderRate: 0 },
  { id: 'magnus-top', name: 'Magnus Carlsen', elo: 2882, category: 'Top Players', flag: '🇳🇴', quote: 'Play any opening — we’ll settle it in the 5-hour endgame.', winLine: 'Micro-advantages turned decisive.', loseLine: 'Unbelievable! You defeated the GOAT!', avatarBg: '#1e293b', hairColor: '#713f12', skinColor: '#f6d5bc', shirtColor: '#0f172a', depth: 3, blunderRate: 0 },

  // Personalities (Mittens 1 displayed / 3250 strength + Grook + Danny + Maximum)
  {
    id: 'mittens',
    name: 'Mittens',
    elo: 3250,
    displayElo: '1',
    category: 'Personalities',
    flag: '🐱',
    quote: 'Meow. Hehehe... Come play with Mittens... forever.',
    captureLine: 'Meow! Did you need that piece? Too bad.',
    blunderLine: 'Hehehe... that pawn looked so lonely before I devoured your hope.',
    brilliantLine: 'Meow?! An interesting spark from a little mouse...',
    winLine: 'Meow! Mittens wins again. Time will swallow all your rooks.',
    loseLine: 'HISS! Impossible! No mortal escapes Mittens!!',
    avatarBg: '#18181b',
    hairColor: '#f59e0b',
    skinColor: '#fbbf24',
    shirtColor: '#27272a',
    depth: 3,
    blunderRate: 0,
    isMittens: true,
  },
  {
    id: 'grook',
    name: 'Grook',
    elo: 300,
    category: 'Personalities',
    flag: '🪨',
    quote: 'Me Grook. Rook go smash. Knight jump funny L.',
    captureLine: 'GROOK TAKE ROCK TOWER!',
    winLine: 'GROOK SMASH KING! BEST DAY EVER!',
    loseLine: 'Ooh... tiny knight beat Grook.',
    avatarBg: '#57534e',
    hairColor: '#292524',
    skinColor: '#a8a29e',
    shirtColor: '#44403c',
    depth: 0,
    blunderRate: 0.65,
  },
  {
    id: 'cat-stockfish',
    name: 'Catfish',
    elo: 2650,
    category: 'Personalities',
    flag: '🐈‍⬛',
    quote: 'Purring at 10 million nodes per second.',
    winLine: 'Purrfect checkmate.',
    loseLine: 'Meow-sterclass defeat!',
    avatarBg: '#312e81',
    hairColor: '#1e1b4b',
    skinColor: '#c7d2fe',
    shirtColor: '#1e1b4b',
    depth: 3,
    blunderRate: 0,
  },
  {
    id: 'maximum',
    name: 'Maximum',
    elo: 3200,
    category: 'Personalities',
    flag: '🇺🇸',
    quote: 'Peak grandmaster-engine precision. Every tempo counts.',
    winLine: 'Calculated to perfection.',
    loseLine: 'You defeated Maximum (3200)!',
    avatarBg: '#27272a',
    hairColor: '#a1a1aa',
    skinColor: '#e4e4e7',
    shirtColor: '#18181b',
    depth: 3,
    blunderRate: 0,
  },
  ...ENGINE_BOTS,
];

export interface ChessCoachProfile {
  id: string;
  name: string;
  title: string;
  specialty: string;
  avatarBg: string;
  accent: string;
  tone: 'friendly' | 'sharp' | 'gm' | 'hype';
  intro: string;
}

export const CHESS_COACHES: ChessCoachProfile[] = [
  { id: 'coach-danny', name: 'Coach Danny', title: 'IM · Classic Coach', specialty: 'Encouraging step-by-step clarity', avatarBg: '#81b64c', accent: '#81b64c', tone: 'friendly', intro: 'Let’s review the key turning points together!' },
  { id: 'coach-david', name: 'Coach David', title: 'CM · Practical Strategist', specialty: 'Simple winning plans & trades', avatarBg: '#2563eb', accent: '#3b82f6', tone: 'friendly', intro: 'Focus on piece activity and king safety first.' },
  { id: 'coach-anna', name: 'Coach Anna', title: 'WFM · Tactical Eye', specialty: 'Spotting pins, forks & queen traps', avatarBg: '#db2777', accent: '#ec4899', tone: 'friendly', intro: 'Always scan checks, captures, and threats before moving.' },
  { id: 'coach-levy', name: 'Coach Levy', title: 'IM · Hype Reviewer', specialty: 'Making sacrifices & blunders fun', avatarBg: '#0284c7', accent: '#38bdf8', tone: 'hype', intro: 'Show me where you sacrificed the ROOK!!' },
  { id: 'coach-hikaru', name: 'Coach Hikaru', title: 'GM · Speed Intuition', specialty: 'Clock management & tricks', avatarBg: '#047857', accent: '#10b981', tone: 'sharp', intro: 'Practical moves beat fancy calculations under pressure.' },
  { id: 'coach-magnus', name: 'Coach Magnus', title: 'GM · Endgame Legend', specialty: 'Micro-edges & endgame conversion', avatarBg: '#1e293b', accent: '#94a3b8', tone: 'gm', intro: 'Small positional errors compound in the endgame.' },
  { id: 'coach-judit', name: 'Coach Judit', title: 'GM · Attacking Master', specialty: 'King attacks & dynamic sacrifices', avatarBg: '#7c3aed', accent: '#a855f7', tone: 'sharp', intro: 'Target the uncastled king immediately.' },
  { id: 'coach-naroditsky', name: 'Coach Daniel', title: 'GM · Deep Educator', specialty: 'Crystal-clear thought process', avatarBg: '#0d9488', accent: '#2dd4bf', tone: 'friendly', intro: 'Understand the WHY behind every move, not just the engine eval.' },
  { id: 'coach-vishy', name: 'Coach Vishy', title: 'GM · Lightning Genius', specialty: 'Fast pattern recognition', avatarBg: '#ea580c', accent: '#fb923c', tone: 'gm', intro: 'Recognize the tactical motif right away.' },
  { id: 'coach-mikhail', name: 'Coach Mikhail', title: 'GM · Romantic Sacrificer', specialty: 'Brilliant piece sacrifices', avatarBg: '#991b1b', accent: '#f87171', tone: 'hype', intro: 'Don’t fear sacrificing when the enemy king stays open!' },
  { id: 'coach-tania', name: 'Coach Tania', title: 'IM · Aggressive Ideas', specialty: 'Dynamic pawn breaks & attacks', avatarBg: '#be185d', accent: '#f472b6', tone: 'hype', intro: 'Find the energetic break that cracks open lines!' },
  { id: 'coach-rosen', name: 'Coach Eric', title: 'IM · Oh No My Queen!', specialty: 'Sneaky traps & calm resourcefulness', avatarBg: '#4f46e5', accent: '#818cf8', tone: 'friendly', intro: 'Oh no my queen... wait, look at that sneaky tactic!' },
  { id: 'coach-aman', name: 'Coach Aman', title: 'GM · Habits Coach', specialty: 'Building blunder-free chess habits', avatarBg: '#0369a1', accent: '#38bdf8', tone: 'friendly', intro: 'Stick to the solid chess habits and watch your ELO climb.' },
  { id: 'coach-botez', name: 'Coach Alexandra', title: 'WFM · Sharp Tactics', specialty: 'Guard the queen & attack fast', avatarBg: '#e11d48', accent: '#fb7185', tone: 'hype', intro: 'Check where the opponent knight can fork before every move!' },
  { id: 'coach-finegold', name: 'Coach Ben', title: 'GM · Never Play f3', specialty: 'Classic rules & endgame discipline', avatarBg: '#57534e', accent: '#d6d3d1', tone: 'sharp', intro: 'Always play the truth — and guard your f2/f7 squares!' },
  { id: 'coach-irina', name: 'Coach Irina', title: 'GM · Champion Fundamentals', specialty: 'Clean strategic structures', avatarBg: '#059669', accent: '#34d399', tone: 'gm', intro: 'Improve your worst-placed piece whenever nothing urgent is happening.' },
  { id: 'coach-hess', name: 'Coach Robert', title: 'GM · Commentary Pro', specialty: 'Explaining complex variations simply', avatarBg: '#374151', accent: '#60a5fa', tone: 'friendly', intro: 'Let’s trace the top engine line move by move.' },
  { id: 'coach-maurice', name: 'Coach Maurice', title: 'GM · Endgame Magic', specialty: 'Calculation precision in critical moments', avatarBg: '#1d4ed8', accent: '#93c5fd', tone: 'sharp', intro: 'Right here the game hangs in the balance!' },
  { id: 'coach-mae', name: 'Coach Mae', title: 'WGM · Pawn Structure Pro', specialty: 'Outposts, pawn breaks & defense', avatarBg: '#b45309', accent: '#fbbf24', tone: 'friendly', intro: 'Every pawn push leaves an outpost behind it.' },
  { id: 'coach-sam', name: 'Coach Sam', title: 'GM · Pro Opening Prep', specialty: 'Early middlegame coordination', avatarBg: '#4338ca', accent: '#a5b4fc', tone: 'gm', intro: 'Develop every minor piece before launching an attack.' },
];

export interface BoardThemeSpec {
  id: 'green' | 'brown' | 'blue' | 'purple' | 'glass' | 'walnut';
  name: string;
  light: string;
  dark: string;
  highlightLight: string;
  highlightDark: string;
  coordLight: string;
  coordDark: string;
}

export const CHESS_BOARD_THEMES: BoardThemeSpec[] = [
  { id: 'green', name: 'Green (Chess.com Classic)', light: '#ebecd0', dark: '#739552', highlightLight: '#f5f682', highlightDark: '#b9ca43', coordLight: '#739552', coordDark: '#ebecd0' },
  { id: 'brown', name: 'Classic Wood', light: '#f0d9b5', dark: '#b58863', highlightLight: '#cdd26a', highlightDark: '#aaa23a', coordLight: '#b58863', coordDark: '#f0d9b5' },
  { id: 'blue', name: 'Tournament Blue', light: '#dee3e6', dark: '#8ca2ad', highlightLight: '#c3d8e8', highlightDark: '#698fa8', coordLight: '#8ca2ad', coordDark: '#dee3e6' },
  { id: 'purple', name: 'Royal Purple', light: '#e8dff5', dark: '#8b6bb1', highlightLight: '#ddd0f8', highlightDark: '#a78bfa', coordLight: '#8b6bb1', coordDark: '#e8dff5' },
  { id: 'glass', name: 'Smoked Glass', light: '#64748b', dark: '#334155', highlightLight: '#94a3b8', highlightDark: '#475569', coordLight: '#cbd5e1', coordDark: '#e2e8f0' },
  { id: 'walnut', name: 'Dark Walnut', light: '#d9b99b', dark: '#7b4f2c', highlightLight: '#f2dd79', highlightDark: '#b08e36', coordLight: '#7b4f2c', coordDark: '#d9b99b' },
];

export const CHESS_PIECE_STYLES: Array<{ id: ChessPieceStyleId; name: string }> = [
  { id: 'neo', name: 'Neo (Default)' },
  { id: 'wood', name: 'Wood Carved' },
  { id: 'alpha', name: 'Alpha Minimal' },
];

export type ChessAnimSpeedId = 'slow' | 'medium' | 'fast' | 'natural' | 'arcade' | 'dynamic' | 'instant';

export const CHESS_ANIM_SPEEDS: Array<{ id: ChessAnimSpeedId; name: string; ms: number }> = [
  { id: 'slow', name: 'Slow', ms: 340 },
  { id: 'medium', name: 'Medium', ms: 220 },
  { id: 'fast', name: 'Fast', ms: 130 },
  { id: 'natural', name: 'Natural', ms: 185 },
  { id: 'arcade', name: 'Arcade (Bounce)', ms: 210 },
  { id: 'dynamic', name: 'Dynamic', ms: 165 },
  { id: 'instant', name: 'Instant (0ms)', ms: 0 },
];

export interface ChessAwardSpec {
  id: string;
  title: string;
  desc: string;
  category: 'Play' | 'Brilliant' | 'Bots' | 'Puzzles' | 'Study' | 'Community';
  bg: string;
  accent: string;
  glyph: 'crown' | 'gem' | 'bolt' | 'shield' | 'flame' | 'cat' | 'star' | 'book' | 'sword' | 'medal';
}

export const CHESS_AWARDS_CATALOG: ChessAwardSpec[] = [
  { id: 'first-win', title: 'First Victory', desc: 'Win your very first rated or bot match.', category: 'Play', bg: '#2e4d23', accent: '#81b64c', glyph: 'medal' },
  { id: 'clean-sweep', title: 'No Help Needed', desc: 'Earn 3 Crowns by defeating a bot with zero hints or undos.', category: 'Bots', bg: '#5e4915', accent: '#f7d046', glyph: 'crown' },
  { id: 'martin-slayer', title: 'Martin’s Nemesis', desc: 'Defeat Martin (250) cleanly.', category: 'Bots', bg: '#374c3b', accent: '#81b64c', glyph: 'sword' },
  { id: 'mittens-survivor', title: 'Survived Mittens', desc: 'Challenge or stun Mittens (Displayed 1 / Engine 3250).', category: 'Bots', bg: '#272026', accent: '#f59e0b', glyph: 'cat' },
  { id: 'brilliant-1', title: 'Brilliant Spark', desc: 'Play your first Brilliant (!!) move.', category: 'Brilliant', bg: '#134e4a', accent: '#1baca6', glyph: 'gem' },
  { id: 'brilliant-5', title: 'Brilliant Streak', desc: 'Reach 5 lifetime Brilliant (!!) moves.', category: 'Brilliant', bg: '#0f766e', accent: '#2dd4bf', glyph: 'gem' },
  { id: 'brilliant-10', title: 'Tenfold Brilliance', desc: 'Reach 10 lifetime Brilliant (!!) moves.', category: 'Brilliant', bg: '#115e59', accent: '#5eead4', glyph: 'star' },
  { id: 'brilliant-25', title: 'Tactical Legend', desc: 'Reach 25 lifetime Brilliant (!!) moves.', category: 'Brilliant', bg: '#0e7490', accent: '#22d3ee', glyph: 'bolt' },
  { id: 'accuracy-90', title: 'Surgical 90%+', desc: 'Finish a full game with 90%+ Accuracy.', category: 'Play', bg: '#1e3a8a', accent: '#60a5fa', glyph: 'shield' },
  { id: 'games-10', title: 'Ten Club', desc: 'Play 10 completed chess matches.', category: 'Play', bg: '#3f3b35', accent: '#d6d3cd', glyph: 'medal' },
  { id: 'games-50', title: 'Dedicated Player', desc: 'Play 50 completed chess matches.', category: 'Play', bg: '#7c2d12', accent: '#fb923c', glyph: 'flame' },
  { id: 'puzzle-10', title: 'Puzzle Tactician', desc: 'Solve 10 rated tactical puzzles.', category: 'Puzzles', bg: '#713f12', accent: '#facc15', glyph: 'bolt' },
  { id: 'puzzle-50', title: 'Puzzle Prodigy', desc: 'Solve 50 rated tactical puzzles.', category: 'Puzzles', bg: '#854d0e', accent: '#fde047', glyph: 'star' },
  { id: 'puzzle-rush-15', title: 'Rush Sprinter', desc: 'Score 15+ in a single Puzzle Rush run.', category: 'Puzzles', bg: '#991b1b', accent: '#f87171', glyph: 'flame' },
  { id: 'lessons-25', title: 'Academy Student', desc: 'Complete 25 Chess.go lessons.', category: 'Study', bg: '#1d4ed8', accent: '#60a5fa', glyph: 'book' },
  { id: 'lessons-100', title: 'Grand Scholar', desc: 'Complete 100 Chess.go lessons.', category: 'Study', bg: '#4338ca', accent: '#818cf8', glyph: 'book' },
  { id: 'bot-crowns-15', title: 'Crown Collector', desc: 'Earn 15 Bot Crowns across tiers.', category: 'Bots', bg: '#854d0e', accent: '#fbbf24', glyph: 'crown' },
  { id: 'friend-duelist', title: 'Friendly Rival', desc: 'Challenge or complete a match with a friend.', category: 'Community', bg: '#065f46', accent: '#34d399', glyph: 'sword' },
];

export const DEFAULT_BRILLIANT_MILESTONE_TITLES: Record<string, string> = {
  '1': 'Wise',
  '5': 'Sharp Tactician',
  '10': 'Mastermind',
  '25': 'Grand Oracle',
  '50': 'Immortal Genius',
};

export const CHESS_FLAIRS: Array<{ id: string; label: string; color: string; symbol: string }> = [
  { id: 'none', label: 'No Flair', color: '#9c9891', symbol: '—' },
  { id: 'brilliant', label: 'Brilliant !!', color: '#1baca6', symbol: '!!' },
  { id: 'crown', label: 'Golden Crown', color: '#f7d046', symbol: '♛' },
  { id: 'flame', label: 'Hot Streak', color: '#e6912c', symbol: '⚡' },
  { id: 'cat', label: 'Mittens Paw', color: '#f59e0b', symbol: '🐱' },
  { id: 'shield', label: 'Defender', color: '#5c8bb0', symbol: '🛡' },
];

export interface EndgameDrillSpec {
  id: string;
  title: string;
  difficulty: 'Fundamental' | 'Intermediate' | 'Master';
  fen: string;
  goal: string;
  hint: string;
}

export const ENDGAME_DRILLS: EndgameDrillSpec[] = [
  { id: 'eg-q-mate', title: 'Queen & King vs King', difficulty: 'Fundamental', fen: '4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1', goal: 'Force checkmate against the lone black king using box technique.', hint: 'Keep a knight’s distance with your Queen to shrink the king’s box, then bring your own King up!' },
  { id: 'eg-r-mate', title: 'Rook & King vs King', difficulty: 'Fundamental', fen: '4k3/8/8/8/8/8/R7/4K3 w - - 0 1', goal: 'Cut off the king and deliver back-rank checkmate with Rook + King.', hint: 'Cut off a rank/file with the Rook, align Kings in opposition, and checkmate!' },
  { id: 'eg-two-rooks', title: 'Ladder Mate (Two Rooks)', difficulty: 'Fundamental', fen: '4k3/8/8/8/8/8/1R6/R3K3 w - - 0 1', goal: 'Alternate rook checks up the board to checkmate cleanly.', hint: 'Push the king back one rank at a time with alternating rooks.' },
  { id: 'eg-opposition', title: 'King & Pawn Opposition', difficulty: 'Intermediate', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', goal: 'Promote the e-pawn without stalemating the black king.', hint: 'Advance your King ahead of your pawn and maintain direct opposition!' },
  { id: 'eg-lucena', title: 'Lucena Bridge Position', difficulty: 'Master', fen: '1K1k4/1P6/8/8/8/8/r7/3R4 w - - 0 1', goal: 'Free your King from the promotion square using Rook shelter.', hint: 'Check with the Rook on e1 or drive the king off, then build a bridge on the 4th rank!' },
  { id: 'eg-q-vs-p', title: 'Queen vs 7th-Rank Pawn', difficulty: 'Intermediate', fen: '8/8/8/8/4Q3/8/4pk2/3K4 w - - 0 1', goal: 'Stop promotion by forcing the opponent king onto the promotion square.', hint: 'Give repeated checks to push the Black king in front of its pawn, then bring your King closer.' },
];

export interface OpeningExplorerLine {
  san: string;
  name: string;
  games: number;
  whiteWinPct: number;
  drawPct: number;
  blackWinPct: number;
}

export const OPENING_EXPLORER_LINES: Record<string, OpeningExplorerLine[]> = {
  start: [
    { san: 'e4', name: 'King’s Pawn Opening', games: 4128900, whiteWinPct: 38, drawPct: 30, blackWinPct: 32 },
    { san: 'd4', name: 'Queen’s Pawn Opening', games: 3190400, whiteWinPct: 39, drawPct: 33, blackWinPct: 28 },
    { san: 'Nf3', name: 'Réti Opening', games: 892100, whiteWinPct: 38, drawPct: 35, blackWinPct: 27 },
    { san: 'c4', name: 'English Opening', games: 744300, whiteWinPct: 37, drawPct: 34, blackWinPct: 29 },
  ],
  e4: [
    { san: 'c5', name: 'Sicilian Defense', games: 1945000, whiteWinPct: 35, drawPct: 31, blackWinPct: 34 },
    { san: 'e5', name: 'Open Game', games: 1320000, whiteWinPct: 38, drawPct: 32, blackWinPct: 30 },
    { san: 'e6', name: 'French Defense', games: 485000, whiteWinPct: 39, drawPct: 32, blackWinPct: 29 },
    { san: 'c6', name: 'Caro-Kann Defense', games: 410000, whiteWinPct: 37, drawPct: 35, blackWinPct: 28 },
  ],
  d4: [
    { san: 'Nf6', name: 'Indian Defense', games: 1840000, whiteWinPct: 37, drawPct: 35, blackWinPct: 28 },
    { san: 'd5', name: 'Closed Game / QGD', games: 1120000, whiteWinPct: 39, drawPct: 34, blackWinPct: 27 },
    { san: 'e6', name: 'Queen’s Pawn: French Type', games: 245000, whiteWinPct: 40, drawPct: 32, blackWinPct: 28 },
  ],
};

export const CHESS_RULES_GUIDE: Array<{ title: string; summary: string }> = [
  { title: 'How Pieces Move', summary: 'Pawns march forward (capture diagonally, en passant on the 5th rank), Knights leap in an L-shape, Bishops glide diagonally, Rooks sweep files/ranks, Queens combine both, and Kings move one square safely.' },
  { title: 'Castling (Kingside & Queenside)', summary: 'Allowed once per game when neither King nor Rook has moved, squares between them are empty, and the King is not in, passing through, or landing in check.' },
  { title: 'En Passant & Promotion', summary: 'When a pawn advances two squares beside an enemy pawn, it can be captured immediately on the next move as if it moved one square. Any pawn reaching the 8th rank promotes to Q, R, B, or N.' },
  { title: 'Draws: Stalemate, Repetition & 50-Move Rule', summary: 'A game ends in a draw by Stalemate (no legal moves while not in check), Threefold Repetition, Insufficient Material, Mutual Agreement, or 50 moves without pawn moves/captures.' },
];

export const CHESS_TERMS_GLOSSARY: Array<{ term: string; meaning: string }> = [
  { term: 'Fork', meaning: 'A single piece attacking two or more enemy pieces at once.' },
  { term: 'Pin', meaning: 'Attacking a piece that cannot move without exposing a higher-value piece or King behind it.' },
  { term: 'Skewer', meaning: 'Attacking a high-value piece first so when it moves, a piece behind it gets captured.' },
  { term: 'Zugzwang', meaning: 'A position where every legal move weakens the player’s position.' },
  { term: 'Fianchetto', meaning: 'Developing a bishop to g2/b2 (or g7/b7) to control the long diagonal.' },
  { term: 'Opposition', meaning: 'Two kings standing facing each other with one square between them; the player not to move holds the advantage.' },
];
