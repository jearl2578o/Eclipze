import { ProxySettings, QuickShortcut, SectionId } from '../types/proxy';

function brandSvgIcon(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const DEFAULT_SETTINGS: ProxySettings = {
  darkMode: true,
  themeSkin: 'cosmic-violet',
  backdrop: 'stars',
  searchEngine: 'duckduckgo',
  defaultTransport: 'uv-proxy',
  proxyNode: 'auto',
  userAgent: 'chrome',
  adblock: true,
  noJs: false,
  forceHttps: true,
  incognito: false,
  showBookmarksBar: true,
  antiClose: false,
  panicKey: '\\',
  decoyTemplate: 'desmos',
  panicSiteUrl: 'https://www.desmos.com/calculator',
  panicOpenExternal: true,
  pinCode: '',
  activeCloakId: 'none',
  customCloakTitle: 'Classes',
  customCloakIcon: '',
  welcomeQuote: 'Private browsing, live media, music, chess, UGS stash, and free AI.',
  clock24h: false,
  showClockSeconds: true,
  weatherCity: 'Los Angeles',
  weatherUnit: 'fahrenheit',
  youtubeEngine: 'youtube',
  browserSearchMode: 'clean-search',
  safeSearch: false,
  customAccentHex: '#6366f1',
  dyslexiaFont: false,
  compactRail: false,
  highContrast: false,
  reducedMotion: false,
  moreAnimations: true,
  startupBehavior: 'home',
  homeSectionOrder: ['clock', 'search', 'utilities', 'shortcuts'],
  equippedNameTag: '',
  equippedFrame: '',
  equippedCursor: '',
  purchasedCosmetics: [],
  uiSounds: false,
  autoClearHistoryHours: 0,
};

// Focused external Quick Launch shortcuts (never duplicate left-rail navigation)
export const DEFAULT_SHORTCUTS: QuickShortcut[] = [
  {
    id: 'sc-discord',
    title: 'Discord',
    url: 'https://discord.com/app',
    accent: '#5865f2',
    letter: 'DC',
    iconUrl: brandSvgIcon(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#5865F2"/><path d="M44 21a28 28 0 0 0-7-2l-1 2a24 24 0 0 0-8 0l-1-2a28 28 0 0 0-7 2c-4 7-5 14-5 20 3 2 6 3 9 4l2-3-4-2 1-1c5 2 11 2 16 0l1 1-4 2 2 3c3-1 6-2 9-4 0-6-1-13-5-20zm-17 15c-2 0-3-2-3-4s1-4 3-4 3 2 3 4-1 4-3 4zm10 0c-2 0-3-2-3-4s1-4 3-4 3 2 3 4-1 4-3 4z" fill="#fff"/></svg>`
    ),
  },
  {
    id: 'sc-twitch',
    title: 'Twitch',
    url: 'https://www.twitch.tv',
    accent: '#9146ff',
    letter: 'TW',
    iconUrl: brandSvgIcon(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#9146FF"/><path d="M18 14h32v23l-8 8h-8l-6 6v-6h-10V14zm14 9v10h4V23h-4zm10 0v10h4V23h-4z" fill="#fff"/></svg>`
    ),
  },
  {
    id: 'sc-github',
    title: 'GitHub',
    url: 'https://github.com/explore',
    accent: '#18181b',
    letter: 'GH',
    iconUrl: brandSvgIcon(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#18181B"/><path d="M32 15a17 17 0 0 0-5.4 33.1c.9.2 1.2-.4 1.2-.8v-3c-4.8 1-5.8-2-5.8-2-.8-2-1.9-2.5-1.9-2.5-1.6-1.1.1-1.1.1-1.1 1.7.1 2.7 1.8 2.7 1.8 1.5 2.7 4 1.9 5 1.4.2-1.1.6-1.9 1.1-2.3-3.8-.4-7.8-1.9-7.8-8.5 0-1.9.7-3.4 1.8-4.6-.2-.4-.8-2.2.2-4.6 0 0 1.4-.5 4.7 1.8a16.3 16.3 0 0 1 8.5 0c3.3-2.3 4.7-1.8 4.7-1.8 1 2.4.4 4.2.2 4.6 1.1 1.2 1.8 2.7 1.8 4.6 0 6.6-4 8.1-7.8 8.5.6.5 1.2 1.6 1.2 3.2v4.7c0 .5.3 1 1.2.8A17 17 0 0 0 32 15z" fill="#fff"/></svg>`
    ),
  },
  {
    id: 'sc-wiki',
    title: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Main_Page',
    accent: '#334155',
    letter: 'WK',
    iconUrl: brandSvgIcon(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#334155"/><text x="32" y="42" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="28" fill="#fff">W</text></svg>`
    ),
  },
  {
    id: 'sc-google',
    title: 'Google',
    url: 'https://www.google.com',
    accent: '#2563eb',
    letter: 'GG',
    iconUrl: brandSvgIcon(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#1E293B"/><path d="M46 32.3c0-1-.1-2-.3-2.9H32v5.8h7.9c-.4 1.9-1.4 3.5-3 4.6v3.8h4.8c2.8-2.6 4.3-6.4 4.3-11.3z" fill="#4285F4"/><path d="M32 46.5c3.9 0 7.2-1.3 9.6-3.5l-4.8-3.8c-1.3.9-3 1.4-4.8 1.4-3.7 0-6.9-2.5-8-5.9h-5v3.9c2.4 4.8 7.3 7.9 13 7.9z" fill="#34A853"/><path d="M24 34.7c-.3-.9-.4-1.8-.4-2.7s.1-1.8.4-2.7v-3.9h-5c-1 2-1.6 4.2-1.6 6.6s.6 4.6 1.6 6.6l5-3.9z" fill="#FBBC05"/><path d="M32 23.4c2.1 0 4 .7 5.5 2.1l4.1-4.1C39.2 19.1 35.9 17.5 32 17.5c-5.7 0-10.6 3.1-13 7.9l5 3.9c1.1-3.4 4.3-5.9 8-5.9z" fill="#EA4335"/></svg>`
    ),
  },
  {
    id: 'sc-xbox',
    title: 'Xbox Cloud',
    url: 'https://play.xbox.com/',
    accent: '#107c10',
    letter: 'XB',
    iconUrl: brandSvgIcon(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#107C10"/><path d="M23 20c5 3 13 10 18 22 4-4 6-10 4-16-2-6-8-10-15-10-3 0-5 1-7 4zm18 0c-5 3-13 10-18 22-4-4-6-10-4-16 2-6 8-10 15-10 3 0 5 1 7 4z" fill="#fff" opacity=".92"/></svg>`
    ),
  },
];

export const SEARCH_ENGINES = [
  { id: 'duckduckgo' as const, label: 'DuckDuckGo' },
  { id: 'brave' as const, label: 'Brave Search' },
  { id: 'google' as const, label: 'Google' },
  { id: 'bing' as const, label: 'Bing' },
  { id: 'wikipedia' as const, label: 'Wikipedia' },
  { id: 'github' as const, label: 'GitHub' },
];

export const THEME_SKINS = [
  { id: 'cosmic-violet' as const, name: 'Cosmic Violet', swatch: '#7c3aed', accent2: '#a855f7', rgb: '124, 58, 237', bgClass: 'dark:bg-[#080712]' },
  { id: 'obsidian' as const, name: 'Obsidian Void', swatch: '#71717a', accent2: '#a1a1aa', rgb: '113, 113, 122', bgClass: 'dark:bg-[#050507]' },
  { id: 'midnight-indigo' as const, name: 'Midnight Indigo', swatch: '#4f46e5', accent2: '#818cf8', rgb: '79, 70, 229', bgClass: 'dark:bg-[#070b16]' },
  { id: 'lunar-slate' as const, name: 'Lunar Slate', swatch: '#0ea5e9', accent2: '#38bdf8', rgb: '14, 165, 233', bgClass: 'dark:bg-[#0c111d]' },
  { id: 'cherri-rose' as const, name: 'Cherri Rose', swatch: '#ec4899', accent2: '#f472b6', rgb: '236, 72, 153', bgClass: 'dark:bg-[#110710]' },
  { id: 'emerald-night' as const, name: 'Emerald Night', swatch: '#10b981', accent2: '#34d399', rgb: '16, 185, 129', bgClass: 'dark:bg-[#05100c]' },
  { id: 'crimson' as const, name: 'Crimson', swatch: '#fa1e4e', accent2: '#fb7185', rgb: '250, 30, 78', bgClass: 'dark:bg-[#0d060a]' },
];

export interface FeatureCatalogItem {
  id: string;
  name: string;
  category: string;
  section: SectionId;
  summary: string;
}

// Live feature catalog (accessible via Command Palette / Help — kept off Home page for clean layout)
export const FEATURE_DIRECTORY: FeatureCatalogItem[] = [
  { id: 'f01', name: 'Ultraviolet XOR URL Codec', category: 'Proxy Engine', section: 'home', summary: 'Encodes destination URLs with UV-compatible XOR obfuscation.' },
  { id: 'f02', name: 'Base64URL Stealth Codec', category: 'Proxy Engine', section: 'home', summary: 'Alternate URL-safe Base64 transport mode.' },
  { id: 'f03', name: 'Clean Web Search Aggregator', category: 'Proxy Engine', section: 'home', summary: 'Fetches clean clickable results with SafeSearch filtering.' },
  { id: 'f04', name: 'Live Node Diagnostics & Site Cleaner', category: 'Proxy Engine', section: 'home', summary: 'Inspect HTTP headers, reachability, and clear cached data.' },
  { id: 'f05', name: 'Built-in Music Studio (Spotify + YT Music)', category: 'Music', section: 'music', summary: 'Stream tracks, artist profiles, playlists, lyrics, shuffle & repeat.' },
  { id: 'f06', name: 'Movies, TV & Anime Cinema (14+ Servers)', category: 'Movies', section: 'movies', summary: '2025/2026 premieres, all seasons & episodes, Sub/Dub Anime (9anime/AniDub) & Lights Off.' },
  { id: 'f07', name: 'Personalized Stream Home, Channels & Shorts', category: 'Stream', section: 'youtube', summary: 'Dynamic recommendation algorithm, channels, working filters, and Piped mirror.' },
  { id: 'f08', name: 'Ultimate Game Stash (2,900+ Games)', category: 'Games', section: 'games', summary: 'Play in-app, open in about:blank or blob:, save .html, or download the stash.' },
  { id: 'f09', name: 'Chess.go (Bots, Friends, Puzzles, ELO & Betting)', category: 'Chess.go', section: 'chess', summary: '20+ bots with 3-crown hints, Puzzles, Learn, Friend matches, Smart Review & coin wagers.' },
  { id: 'f10', name: '8 Casino Games, Chess Wagers & Shop', category: 'Casino & Chess', section: 'casino', summary: 'Blackjack, Coin Flip, Roulette, Slots, Crash, Mines, Dice, Hi-Lo, and Cosmetics Shop.' },
  { id: 'f11', name: 'Friends, Coins Gifting & Live Chat', category: 'Social', section: 'casino', summary: 'Global chat, DMs, group chats, one-click friend gifting, and share pop-ups.' },
  { id: 'f12', name: 'Eclipze AI & Live HTML Coder', category: 'AI Studio', section: 'ai', summary: 'Fast conversational AI for coding, studying, math, and interactive live HTML coding.' },
];
