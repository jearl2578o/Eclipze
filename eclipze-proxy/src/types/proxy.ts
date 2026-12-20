export type SectionId =
  | 'home'
  | 'browser'
  | 'youtube'
  | 'music'
  | 'movies'
  | 'games'
  | 'weather'
  | 'casino'
  | 'chess'
  | 'ai'
  | 'cloak'
  | 'settings';

export type TransportMode = 'uv-proxy' | 'b64-proxy' | 'reader' | 'direct-frame';
export type ProxyNodeId = 'auto' | 'us-east' | 'us-west' | 'eu-central';
export type WorkspaceId = string;
export type SearchEngineId = 'duckduckgo' | 'brave' | 'google' | 'bing' | 'wikipedia' | 'github';
export type ThemeSkin =
  | 'obsidian'
  | 'cosmic-violet'
  | 'midnight-indigo'
  | 'lunar-slate'
  | 'cherri-rose'
  | 'emerald-night'
  | 'crimson';
export type BackdropStyle = 'stars' | 'waves' | 'grid' | 'clean';
export type UserAgentPreset = 'chrome' | 'safari' | 'mobile' | 'firefox' | 'bot';
export type DecoyTemplate =
  | 'desmos'
  | 'docs'
  | 'classroom'
  | 'canvas'
  | 'khan'
  | 'sheets'
  | 'custom';

export interface DownloadRecord {
  id: string;
  title: string;
  filename: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  downloadedAt: number;
  content?: string;
}

export interface BrowserTab {
  id: string;
  section: SectionId;
  title: string;
  url: string;
  searchQuery?: string;
  history: string[];
  historyIndex: number;
  historySearchMap?: Record<number, string>;
  pinned?: boolean;
  muted?: boolean;
  zoom: number;
  transport: TransportMode;
  splitUrl?: string;
  isSplit?: boolean;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  createdAt: number;
}

export interface HistoryEntry {
  id: string;
  title: string;
  url: string;
  visitedAt: number;
}

export interface QuickShortcut {
  id: string;
  title: string;
  url: string;
  action?: SectionId;
  accent: string;
  letter: string;
  iconUrl?: string;
}

export interface YouTubeVideo {
  id: string;
  title: string;
  channel: string;
  channelId?: string;
  channelAvatar?: string;
  views: string;
  viewCount?: number;
  published: string;
  duration: string;
  thumbnail: string;
  description?: string;
  category?: string;
  reason?: string;
  isShort?: boolean;
  likes?: string;
  audioTrack?: string;
  audioArtist?: string;
}

export interface YouTubeChannel {
  id: string;
  name: string;
  handle?: string;
  avatar?: string;
  banner?: string;
  subscribers?: string;
  videoCount?: string;
  description?: string;
  verified?: boolean;
}

export interface MusicTrack {
  id: string;
  videoId?: string;
  previewUrl?: string;
  title: string;
  artist: string;
  album: string;
  duration: string;
  durationSec?: number;
  artwork: string;
  genre?: string;
  source?: 'youtube-music' | 'itunes' | 'curated';
  explicit?: boolean;
  mood?: string;
  bpm?: number;
  musicalKey?: string;
  producers?: string[];
  writers?: string[];
  releaseYear?: string;
  plays?: string;
  isNewRelease?: boolean;
}

export interface MusicPlaylist {
  id: string;
  name: string;
  tracks: MusicTrack[];
  createdAt: number;
  pinned?: boolean;
  isPublic?: boolean;
  creator?: string;
  description?: string;
}

export interface MovieServer {
  name: string;
  url: string;
  type: 'embed' | 'mp4' | 'hls';
}

export interface MovieEpisode {
  number: number;
  season?: number;
  title: string;
  duration: string;
  url: string;
}

export interface MovieItem {
  id: string;
  imdbId?: string;
  title: string;
  year: number;
  rating: string;
  runtime: string;
  genre: string;
  mediaType?: 'movie' | 'tv';
  isAnime?: boolean;
  seasonsCount?: number;
  seasonNumbers?: number[];
  malId?: number;
  anilistId?: number;
  quality: string;
  director: string;
  cast: string[];
  synopsis: string;
  poster: string;
  backdrop: string;
  servers: MovieServer[];
  episodes: MovieEpisode[];
  featured?: boolean;
}

export interface MovieWatchRecord {
  id: string;
  imdbId?: string;
  title: string;
  genre: string;
  director?: string;
  cast?: string[];
  mediaType?: 'movie' | 'tv';
  year?: number;
  poster?: string;
  season?: number;
  episode?: number;
  watchSeconds: number;
  durationSeconds?: number;
  lastPositionSeconds?: number;
  at: number;
}

export interface CloakPreset {
  id: string;
  name: string;
  title: string;
  favicon: string;
  path: string;
  category: string;
}

export interface ProxySettings {
  darkMode: boolean;
  themeSkin: ThemeSkin;
  backdrop: BackdropStyle;
  searchEngine: SearchEngineId;
  defaultTransport: TransportMode;
  proxyNode?: ProxyNodeId;
  userAgent: UserAgentPreset;
  adblock: boolean;
  noJs: boolean;
  forceHttps: boolean;
  incognito: boolean;
  showBookmarksBar: boolean;
  antiClose: boolean;
  panicKey: string;
  decoyTemplate: DecoyTemplate;
  panicSiteUrl: string;
  panicOpenExternal: boolean;
  pinCode: string;
  activeCloakId: string;
  customCloakTitle: string;
  customCloakIcon: string;
  welcomeQuote: string;
  clock24h: boolean;
  showClockSeconds: boolean;
  weatherCity: string;
  weatherUnit: 'fahrenheit' | 'celsius';
  youtubeEngine: 'youtube' | 'piped';
  browserSearchMode: 'clean-search' | 'live-frame';
  safeSearch: boolean;
  customAccentHex: string;
  dyslexiaFont: boolean;
  compactRail: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  moreAnimations?: boolean;
  startupBehavior?: 'home' | 'restore';
  homeSectionOrder?: string[];
  equippedNameTag?: string;
  equippedFrame?: string;
  equippedCursor?: string;
  purchasedCosmetics?: string[];
  uiSounds: boolean;
  autoClearHistoryHours: number;
}

export interface MiniPlayerState {
  kind: 'youtube' | 'movie';
  id: string;
  title: string;
  subtitle: string;
  streamUrl?: string;
  streamType?: 'embed' | 'mp4' | 'hls';
  poster?: string;
}

export interface CoinTransaction {
  id: string;
  type: 'gift_in' | 'gift_out' | 'bonus' | 'gamble' | 'bank_claim' | 'chess';
  amount: number;
  peer?: string;
  note?: string;
  at: number;
}

export interface ChessMoveClassifications {
  brilliant: number;
  great: number;
  best: number;
  excellent: number;
  good: number;
  book: number;
  inaccuracy: number;
  mistake: number;
  miss: number;
  blunder: number;
}

export interface ChessMatchRecord {
  id: string;
  opponent: string;
  botId?: string;
  botElo?: number;
  mode?: 'bot' | 'friend' | 'local';
  timeCategory?: 'rapid' | 'blitz' | 'bullet' | 'untimed';
  result: 'win' | 'loss' | 'draw';
  wager: number;
  eloBefore: number;
  eloAfter: number;
  pgn: string;
  movesCount: number;
  accuracy: number;
  crownsEarned?: number;
  favorite?: boolean;
  brilliantsCount?: number;
  classifications?: Partial<ChessMoveClassifications>;
  playerSide?: 'w' | 'b';
  opening?: string;
  reason?: string;
  at: number;
}

export interface ChessFriendChallenge {
  id: string;
  challenger: string;
  opponent: string;
  whiteUser: string;
  blackUser: string;
  timeControlLabel: string;
  timeMinutes: number;
  wager: number;
  fen: string;
  pgn: string;
  movesCount: number;
  status: 'pending' | 'active' | 'completed' | 'declined';
  winner?: 'white' | 'black' | 'draw';
  createdAt: number;
  updatedAt: number;
}

export interface MusicArtist {
  id: number | string;
  name: string;
  genre: string;
  artwork?: string;
}

export interface ShareNotification {
  id: string;
  from: string;
  kind: 'movie' | 'youtube' | 'music' | 'chess_challenge' | 'chess_review' | 'coins';
  title: string;
  subtitle?: string;
  payload: Record<string, unknown>;
  at: number;
}

export interface UserAccount {
  username: string;
  displayName: string;
  isOwner?: boolean;
  coins: number;
  elo: number;
  rapidElo?: number;
  blitzElo?: number;
  bulletElo?: number;
  puzzleRating?: number;
  bonusClaims: number;
  totalWon: number;
  totalWagered: number;
  lastBonusAt: number;
  createdAt: number;
  friends: string[];
  friendRequests: string[];
  sentRequests: string[];
  notifications: ShareNotification[];
  progress: {
    highScores?: Record<string, number>;
    settings?: Partial<ProxySettings>;
    shortcuts?: QuickShortcut[];
    bookmarks?: BookmarkItem[];
    ytHistory?: YouTubeVideo[];
    ytLikes?: YouTubeVideo[];
    ytWatchLater?: YouTubeVideo[];
    ytSubs?: string[];
    ytAffinity?: Record<string, number>;
    movieWatchlist?: string[];
    movieHistory?: MovieWatchRecord[];
    musicLiked?: MusicTrack[];
    musicPlaylists?: MusicPlaylist[];
    chessHistory?: ChessMatchRecord[];
    chessCrowns?: Record<string, number>;
    chessPuzzleCrowns?: Record<string, number>;
    chessSolvedPuzzleIds?: string[];
    chessLessonsCompleted?: string[];
    chessPuzzlesSolved?: number;
    chessStreakDays?: number;
    startingEloLocked?: boolean;
    chessAwards?: string[];
    chessFlair?: string;
    chessBrilliantTitles?: Record<string, string>;
    chessPrefs?: {
      boardTheme?: string;
      pieceStyle?: string;
      animSpeed?: string;
      showCoords?: string;
      confirmMove?: boolean;
      brilliantAlert?: boolean;
      coachId?: string;
    };
    learningProgress?: Record<string, unknown>;
    purchasedCosmetics?: string[];
    equippedNameTag?: string;
    equippedFrame?: string;
    equippedCursor?: string;
    libraryHistory?: Array<{ id: string; kind: 'book' | 'manga' | 'comic'; title: string; chapterOrPage: string; at: number }>;
  };
  transactions: CoinTransaction[];
}

export interface FriendSummary {
  username: string;
  displayName: string;
  coins: number;
  elo: number;
  isOwner?: boolean;
}

export interface ChatChannel {
  id: string;
  name: string;
  kind: 'global' | 'dm' | 'group';
  members: string[];
}

export interface ChatMessageItem {
  id: string;
  channelId: string;
  from: string;
  displayName: string;
  text: string;
  at: number;
}
