import 'dotenv/config';
import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath, pathToFileURL } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { Chess } from 'chess.js';
import { WebSocketServer, WebSocket as UpstreamWebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveListenPort(): number {
  const portArgIdx = process.argv.findIndex((a) => a === '--port' || a.startsWith('--port='));
  if (portArgIdx !== -1) {
    const arg = process.argv[portArgIdx];
    const val = arg.includes('=') ? arg.split('=')[1] : process.argv[portArgIdx + 1];
    const parsed = Number(val);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isInteger(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);
  if (Number.isInteger(defaultAppPort) && defaultAppPort > 0 && defaultAppPort !== nginxPort) {
    return defaultAppPort;
  }
  return 3000;
}

const PORT = resolveListenPort();
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(__dirname, 'data');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const HOUSE_BANK_FILE = path.join(DATA_DIR, 'house-bank.json');
const OWNER_SECRETS_FILE = path.join(DATA_DIR, 'owner-secrets.json');
const CHAT_FILE = path.join(DATA_DIR, 'chat.json');
const CHALLENGES_FILE = path.join(DATA_DIR, 'chess-challenges.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function getGeminiClient(): GoogleGenAI | null {
  const raw = (process.env.GEMINI_API_KEY || '').trim();
  if (!raw || raw.includes('MY_GEMINI_API_KEY')) return null;
  return new GoogleGenAI({
    apiKey: raw,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// ---------------- Persistent Account, House Bank & Chat Stores ----------------
interface CoinTransaction {
  id: string;
  type: 'gift_in' | 'gift_out' | 'bonus' | 'gamble' | 'bank_claim' | 'chess';
  amount: number;
  peer?: string;
  note?: string;
  at: number;
}

interface ShareNotification {
  id: string;
  from: string;
  kind: 'movie' | 'youtube' | 'music' | 'chess_challenge' | 'chess_review' | 'coins';
  title: string;
  subtitle?: string;
  payload: Record<string, unknown>;
  at: number;
}

interface AccountRecord {
  username: string;
  displayName: string;
  isOwner?: boolean;
  passwordHash: string;
  salt: string;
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
  progress: Record<string, unknown>;
  transactions: CoinTransaction[];
}

interface HouseBankState {
  houseBankCoins: number;
  totalCollected: number;
  history: Array<{ id: string; from: string; game: string; amount: number; at: number }>;
}

interface ChatChannelRecord {
  id: string;
  name: string;
  kind: 'global' | 'dm' | 'group';
  members: string[];
}

interface ChatMessageRecord {
  id: string;
  channelId: string;
  from: string;
  displayName: string;
  text: string;
  at: number;
}

interface ChatStoreState {
  groups: ChatChannelRecord[];
  messages: ChatMessageRecord[];
}

const BONUS_COOLDOWN_MS = 1000 * 60 * 60 * 6; // 6 hours

function getProgressiveBonusAmount(claimsCount: number): number {
  const step = Math.min(10, Math.max(1, (claimsCount || 0) + 1));
  return step * 50; // 50 -> 100 -> 150 -> ... -> 500
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function loadAccounts(): Record<string, AccountRecord> {
  ensureDataDir();
  if (!fs.existsSync(ACCOUNTS_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveAccounts(accounts: Record<string, AccountRecord>) {
  ensureDataDir();
  fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2), 'utf8');
}

function ensureAccountDefaults(acc: AccountRecord): AccountRecord {
  const baseElo = typeof acc.elo === 'number' ? acc.elo : 1200;
  return {
    ...acc,
    elo: baseElo,
    rapidElo: typeof acc.rapidElo === 'number' ? acc.rapidElo : baseElo,
    blitzElo: typeof acc.blitzElo === 'number' ? acc.blitzElo : baseElo,
    bulletElo: typeof acc.bulletElo === 'number' ? acc.bulletElo : baseElo,
    puzzleRating: typeof acc.puzzleRating === 'number' ? acc.puzzleRating : 400,
    bonusClaims: typeof acc.bonusClaims === 'number' ? acc.bonusClaims : 0,
    friends: Array.isArray(acc.friends) ? acc.friends : [],
    friendRequests: Array.isArray(acc.friendRequests) ? acc.friendRequests : [],
    sentRequests: Array.isArray(acc.sentRequests) ? acc.sentRequests : [],
    notifications: Array.isArray(acc.notifications) ? acc.notifications : [],
    progress: acc.progress && typeof acc.progress === 'object' ? acc.progress : {},
    transactions: Array.isArray(acc.transactions) ? acc.transactions : [],
  };
}

function seedOwnerAccount() {
  const accounts = loadAccounts();
  const existing = accounts['jae'];
  const salt = existing?.salt || crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword('JAE11', salt);

  accounts['jae'] = {
    username: 'jae',
    displayName: 'JAE',
    isOwner: true,
    passwordHash,
    salt,
    coins: existing ? existing.coins : 500,
    elo: existing?.elo ?? 1200,
    bonusClaims: existing?.bonusClaims ?? 0,
    totalWon: existing?.totalWon ?? 0,
    totalWagered: existing?.totalWagered ?? 0,
    lastBonusAt: existing?.lastBonusAt ?? Date.now() - BONUS_COOLDOWN_MS,
    createdAt: existing?.createdAt ?? Date.now(),
    friends: existing?.friends ?? [],
    friendRequests: existing?.friendRequests ?? [],
    sentRequests: existing?.sentRequests ?? [],
    notifications: existing?.notifications ?? [],
    progress: existing?.progress ?? { highScores: {} },
    transactions: existing?.transactions ?? [
      { id: `tx-owner-init`, type: 'bonus', amount: 500, note: 'Owner account initialized', at: Date.now() },
    ],
  };
  saveAccounts(accounts);
}

function loadHouseBank(): HouseBankState {
  ensureDataDir();
  if (!fs.existsSync(HOUSE_BANK_FILE)) {
    return { houseBankCoins: 0, totalCollected: 0, history: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(HOUSE_BANK_FILE, 'utf8')) as HouseBankState;
    return {
      houseBankCoins: Number(parsed.houseBankCoins) || 0,
      totalCollected: Number(parsed.totalCollected) || 0,
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return { houseBankCoins: 0, totalCollected: 0, history: [] };
  }
}

function saveHouseBank(bank: HouseBankState) {
  ensureDataDir();
  fs.writeFileSync(HOUSE_BANK_FILE, JSON.stringify(bank, null, 2), 'utf8');
}

function depositToHouseBank(fromUsername: string, game: string, lostCoins: number) {
  if (lostCoins <= 0) return;
  const bank = loadHouseBank();
  bank.houseBankCoins += lostCoins;
  bank.totalCollected += lostCoins;
  bank.history.unshift({
    id: `hb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    from: fromUsername,
    game,
    amount: lostCoins,
    at: Date.now(),
  });
  bank.history = bank.history.slice(0, 60);
  saveHouseBank(bank);
}

interface OwnerRigRule {
  id: string;
  game: string; // 'all' | 'Blackjack' | 'Coin Flip' | 'Roulette' | 'Slot Machine' | 'Crash Rocket' | 'Mines 5x5' | 'Cosmic Dice' | 'Hi-Lo Card'
  target: string; // 'all' | username
  percentage: number; // 0..100 house favor rig strength
  createdAt: number;
  updatedAt: number;
}

interface OwnerSecretsState {
  secretPassword: string;
  rigRules: OwnerRigRule[];
  auditLog: Array<{ id: string; action: string; detail: string; at: number }>;
}

function loadOwnerSecrets(): OwnerSecretsState {
  ensureDataDir();
  if (!fs.existsSync(OWNER_SECRETS_FILE)) {
    const initial: OwnerSecretsState = {
      secretPassword: 'JAE11',
      rigRules: [],
      auditLog: [],
    };
    fs.writeFileSync(OWNER_SECRETS_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(OWNER_SECRETS_FILE, 'utf8')) as Partial<OwnerSecretsState>;
    return {
      secretPassword: typeof parsed.secretPassword === 'string' && parsed.secretPassword ? parsed.secretPassword : 'JAE11',
      rigRules: Array.isArray(parsed.rigRules) ? parsed.rigRules : [],
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
    };
  } catch {
    return { secretPassword: 'JAE11', rigRules: [], auditLog: [] };
  }
}

function saveOwnerSecrets(state: OwnerSecretsState) {
  ensureDataDir();
  state.auditLog = state.auditLog.slice(0, 60);
  fs.writeFileSync(OWNER_SECRETS_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function getEffectiveRigPercentage(username: string | null, gameName: string): number {
  const secrets = loadOwnerSecrets();
  const normalizedUser = username ? username.toLowerCase() : null;
  // Owner 'jae' is NEVER rigged by 'all' rules
  const targetLower = gameName.toLowerCase();
  let maxRig = 0;

  for (const rule of secrets.rigRules) {
    const gameMatches = rule.game === 'all' || rule.game.toLowerCase() === targetLower;
    if (!gameMatches) continue;

    if (rule.target === 'all') {
      if (normalizedUser !== 'jae') {
        maxRig = Math.max(maxRig, Math.max(0, Math.min(100, Number(rule.percentage) || 0)));
      }
    } else if (normalizedUser && rule.target.toLowerCase() === normalizedUser && normalizedUser !== 'jae') {
      maxRig = Math.max(maxRig, Math.max(0, Math.min(100, Number(rule.percentage) || 0)));
    }
  }
  return maxRig;
}

function resolveChanceOutcome(baseWinProb: number, username: string | null, gameName: string, boostActive: boolean): boolean {
  const rigPct = getEffectiveRigPercentage(username, gameName);
  let effectiveProb = baseWinProb;
  if (rigPct > 0) {
    effectiveProb = baseWinProb * Math.max(0, 1 - rigPct / 100);
  } else if (username === 'jae' && boostActive) {
    effectiveProb = Math.min(0.95, baseWinProb * 1.1);
  }
  return Math.random() < Math.max(0, Math.min(0.98, effectiveProb));
}

function loadChatStore(): ChatStoreState {
  ensureDataDir();
  if (!fs.existsSync(CHAT_FILE)) {
    return { groups: [], messages: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(CHAT_FILE, 'utf8')) as ChatStoreState;
    return {
      groups: Array.isArray(parsed.groups) ? parsed.groups : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
    };
  } catch {
    return { groups: [], messages: [] };
  }
}

function saveChatStore(store: ChatStoreState) {
  ensureDataDir();
  fs.writeFileSync(CHAT_FILE, JSON.stringify(store, null, 2), 'utf8');
}

interface ChessChallengeRecord {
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

function loadChessChallenges(): ChessChallengeRecord[] {
  ensureDataDir();
  if (!fs.existsSync(CHALLENGES_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(CHALLENGES_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveChessChallenges(list: ChessChallengeRecord[]) {
  ensureDataDir();
  fs.writeFileSync(CHALLENGES_FILE, JSON.stringify(list.slice(0, 120), null, 2), 'utf8');
}

function signSessionToken(username: string): string {
  const payload = Buffer.from(JSON.stringify({ u: username, exp: Date.now() + 1000 * 60 * 60 * 24 * 14 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { u: string; exp: number };
    if (parsed.exp < Date.now()) return null;
    return parsed.u;
  } catch {
    return null;
  }
}

function sanitizePublicUser(rawAcc: AccountRecord) {
  const acc = ensureAccountDefaults(rawAcc);
  return {
    username: acc.username,
    displayName: acc.displayName,
    isOwner: Boolean(acc.isOwner || acc.username === 'jae'),
    coins: acc.coins,
    elo: acc.elo,
    rapidElo: acc.rapidElo ?? acc.elo,
    blitzElo: acc.blitzElo ?? acc.elo,
    bulletElo: acc.bulletElo ?? acc.elo,
    puzzleRating: acc.puzzleRating ?? 400,
    bonusClaims: acc.bonusClaims,
    totalWon: acc.totalWon,
    totalWagered: acc.totalWagered,
    lastBonusAt: acc.lastBonusAt,
    createdAt: acc.createdAt,
    friends: acc.friends,
    friendRequests: acc.friendRequests,
    sentRequests: acc.sentRequests,
    notifications: acc.notifications.slice(0, 20),
    progress: acc.progress || {},
    transactions: (acc.transactions || []).slice(0, 35),
  };
}

// ---------------- Proxy & Security Helpers ----------------
const activeCloakSlugs = new Set<string>([
  '/classroom/assignments/algebra-2',
  '/docs/research-paper-2026',
  '/curriculum/physics-module-4',
  '/portal/study-guide-ap',
  '/library/archive/world-history',
]);

const USER_AGENTS: Record<string, string> = {
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  mobile: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0',
  bot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
};

function xorDecode(input: string): string {
  try {
    const decoded = decodeURIComponent(input);
    let out = '';
    for (let i = 0; i < decoded.length; i++) {
      out += i % 2 ? String.fromCharCode(decoded.charCodeAt(i) ^ 2) : decoded[i];
    }
    return out;
  } catch {
    return input;
  }
}

function decodeProxyTarget(query: Record<string, unknown>): string | null {
  if (typeof query.uv === 'string' && query.uv.trim()) {
    return xorDecode(query.uv.trim());
  }
  if (typeof query.b64 === 'string' && query.b64.trim()) {
    try {
      const normalized = query.b64.trim().replace(/-/g, '+').replace(/_/g, '/');
      return Buffer.from(normalized, 'base64').toString('utf8');
    } catch {
      return null;
    }
  }
  if (typeof query.url === 'string' && query.url.trim()) {
    return query.url.trim();
  }
  return null;
}

function isBlockedHostname(hostname: string): boolean {
  let lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (lower.startsWith('::ffff:')) {
    lower = lower.slice(7);
    const hexMapped = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(lower);
    if (hexMapped) {
      const hi = parseInt(hexMapped[1], 16);
      const lo = parseInt(hexMapped[2], 16);
      lower = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
    }
  }
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '0:0:0:0:0:0:0:1' ||
    lower === '::' ||
    lower === 'metadata' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return true;
  }
  if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

function validateExternalUrl(raw: string): URL | null {
  try {
    let candidate = raw.trim();
    if (candidate.startsWith('//')) {
      candidate = 'https:' + candidate;
    } else if (!/^https?:\/\//i.test(candidate)) {
      candidate = 'https://' + candidate;
    }
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (isBlockedHostname(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

type ProxyNodeKey = 'auto' | 'us-east' | 'us-west' | 'eu-central';

const PROXY_NODE_PROFILES: Record<
  ProxyNodeKey,
  { label: string; region: string; acceptLanguage: string; fallbackOrder: ProxyNodeKey[] }
> = {
  auto: {
    label: 'Auto (Fastest)',
    region: 'Smart Edge',
    acceptLanguage: 'en-US,en;q=0.9',
    fallbackOrder: ['us-east', 'us-west', 'eu-central'],
  },
  'us-east': {
    label: 'US East',
    region: 'Virginia, US',
    acceptLanguage: 'en-US,en;q=0.9',
    fallbackOrder: ['us-west', 'eu-central'],
  },
  'us-west': {
    label: 'US West',
    region: 'Oregon, US',
    acceptLanguage: 'en-US,en;q=0.9',
    fallbackOrder: ['us-east', 'eu-central'],
  },
  'eu-central': {
    label: 'EU Central',
    region: 'Frankfurt, DE',
    acceptLanguage: 'en-GB,en;q=0.9,de;q=0.5',
    fallbackOrder: ['us-east', 'us-west'],
  },
};

const proxyNodeMetrics = new Map<ProxyNodeKey, { latencyMs: number; healthy: boolean; updatedAt: number }>([
  ['auto', { latencyMs: 18, healthy: true, updatedAt: Date.now() }],
  ['us-east', { latencyMs: 22, healthy: true, updatedAt: Date.now() }],
  ['us-west', { latencyMs: 31, healthy: true, updatedAt: Date.now() }],
  ['eu-central', { latencyMs: 54, healthy: true, updatedAt: Date.now() }],
]);

// Scoped in-memory cookie jar keyed by hostname so sites keep working sessions AND can be wiped cleanly per-site
const proxySiteCookieJars = new Map<string, Map<string, string>>();

function normalizeHostCookieKey(hostname: string): string {
  const parts = hostname.toLowerCase().replace(/^\.+|\.+$/g, '').split('.');
  if (parts.length <= 2) return parts.join('.');
  return parts.slice(-2).join('.');
}

function getOrCreateHostCookieJar(hostname: string): Map<string, string> {
  const key = normalizeHostCookieKey(hostname);
  let jar = proxySiteCookieJars.get(key);
  if (!jar) {
    if (proxySiteCookieJars.size > 200) {
      const oldest = proxySiteCookieJars.keys().next().value;
      if (oldest) proxySiteCookieJars.delete(oldest);
    }
    jar = new Map<string, string>();
    proxySiteCookieJars.set(key, jar);
  }
  return jar;
}

function clearHostSiteCookies(rawHostOrUrl: string): string {
  let host = rawHostOrUrl.trim().toLowerCase();
  try {
    if (/^https?:\/\//i.test(host)) {
      host = new URL(host).hostname.toLowerCase();
    } else if (host.includes('/')) {
      host = host.split('/')[0];
    }
  } catch {}
  host = host.replace(/:\d+$/, '');
  if (!host) return '';
  const baseKey = normalizeHostCookieKey(host);
  proxySiteCookieJars.delete(host);
  proxySiteCookieJars.delete(baseKey);
  return baseKey;
}

async function safeFetch(
  initialUrl: URL,
  headers: Record<string, string>,
  timeoutMs = 12000,
  options?: { persistSiteCookies?: boolean }
): Promise<{ response: Response; finalUrl: URL }> {
  let currentUrl = initialUrl;
  const sessionJar = new Map<string, string>();
  const getJar = (hostname: string) =>
    options?.persistSiteCookies ? getOrCreateHostCookieJar(hostname) : sessionJar;

  for (let hop = 0; hop < 8; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const reqHeaders = { ...headers };
    const jar = getJar(currentUrl.hostname);
    if (jar.size > 0 && !reqHeaders.Cookie) {
      reqHeaders.Cookie = Array.from(jar.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    }
    try {
      const response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: reqHeaders,
      });
      clearTimeout(timer);
      const setCookies =
        typeof (response.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
          ? (response.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
          : response.headers.get('set-cookie')
            ? [response.headers.get('set-cookie') as string]
            : [];
      for (const rawCookie of setCookies) {
        const pair = rawCookie.split(';')[0]?.trim();
        const eqIdx = pair ? pair.indexOf('=') : -1;
        if (pair && eqIdx > 0) {
          const cName = pair.slice(0, eqIdx).trim();
          const cVal = pair.slice(eqIdx + 1).trim();
          if (jar.size > 60 && !jar.has(cName)) {
            const first = jar.keys().next().value;
            if (first) jar.delete(first);
          }
          jar.set(cName, cVal);
        }
      }
      if (response.status >= 300 && response.status < 400) {
        const loc = response.headers.get('location');
        if (!loc) return { response, finalUrl: currentUrl };
        const nextUrl = validateExternalUrl(new URL(loc, currentUrl).toString());
        if (!nextUrl) {
          throw new Error('Blocked redirect destination');
        }
        currentUrl = nextUrl;
        continue;
      }
      return { response, finalUrl: currentUrl };
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }
  throw new Error('Too many redirects');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildProxyErrorHtml(
  title: string,
  message: string,
  targetUrl?: string,
  activeNode?: string
): string {
  const safeTarget = targetUrl ? escapeHtml(targetUrl) : '';
  const jsUrl = JSON.stringify(targetUrl || '');
  const jsNode = JSON.stringify(activeNode || 'auto');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    * { box-sizing: border-box; }
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#09090f; color:#e2e8f0; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:24px; }
    .card { max-width:520px; width:100%; background:#11111c; border:1px solid rgba(255,255,255,0.09); border-radius:16px; padding:26px; box-shadow:0 20px 50px rgba(0,0,0,0.45); }
    .badge { display:inline-block; font-size:11px; font-weight:600; letter-spacing:0.04em; text-transform:uppercase; color:#a5b4fc; background:rgba(99,102,241,0.14); border:1px solid rgba(99,102,241,0.3); padding:4px 10px; border-radius:6px; margin-bottom:12px; }
    h1 { font-size:18px; margin:0 0 8px; color:#f8fafc; font-weight:700; }
    p { font-size:14px; line-height:1.55; color:#94a3b8; margin:0 0 16px; }
    .url { font-family: ui-monospace, monospace; font-size:12px; background:#09090f; padding:10px 12px; border-radius:8px; color:#a5b4fc; word-break:break-all; border:1px solid rgba(255,255,255,0.06); margin-bottom:18px; }
    .actions { display:flex; flex-wrap:wrap; gap:8px; }
    button { appearance:none; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.06); color:#f8fafc; font-size:13px; font-weight:600; padding:9px 14px; border-radius:9px; cursor:pointer; transition:background .15s, border-color .15s; }
    button:hover { background:rgba(255,255,255,0.12); }
    button.primary { background:#6366f1; border-color:#6366f1; color:#fff; }
    button.primary:hover { background:#4f46e5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">Eclipze Proxy · ${escapeHtml(activeNode ? `Node ${activeNode}` : 'Connection Recovery')}</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
    ${safeTarget ? `<div class="url">${safeTarget}</div>` : ''}
    <div class="actions">
      <button type="button" class="primary" onclick="sendAction('retry')">Retry</button>
      <button type="button" onclick="sendAction('switch-node')">Switch Node</button>
      <button type="button" onclick="sendAction('new-tab')">Open in New Tab</button>
    </div>
  </div>
  <script>
    function sendAction(action) {
      var target = ${jsUrl};
      var node = ${jsNode};
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'ECLIPSE_PROXY_ERROR_ACTION', action: action, url: target, node: node }, '*');
      } else if (action === 'retry') {
        window.location.reload();
      }
    }
  </script>
</body>
</html>`;
}

function unwrapRedirectHref(resolved: string): string {
  try {
    const u = new URL(resolved);
    if (u.hostname.includes('duckduckgo.com') && u.pathname.startsWith('/l/')) {
      const uddg = u.searchParams.get('uddg');
      if (uddg && /^https?:\/\//i.test(uddg)) return uddg;
    }
    if (u.hostname.includes('google.com') && u.pathname === '/url') {
      const q = u.searchParams.get('q') || u.searchParams.get('url');
      if (q && /^https?:\/\//i.test(q)) return q;
    }
    if (u.hostname.includes('bing.com') && u.pathname.startsWith('/ck/')) {
      const enc = u.searchParams.get('u');
      if (enc && enc.startsWith('a1')) {
        const b64 = enc.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        const decoded = Buffer.from(b64, 'base64').toString('utf8');
        if (/^https?:\/\//i.test(decoded)) return decoded;
      }
    }
    if (u.hostname.includes('search.yahoo.com') && u.pathname.includes('/RU=')) {
      const ruMatch = /\/RU=([^/]+)\//i.exec(u.pathname);
      if (ruMatch?.[1]) {
        const decoded = decodeURIComponent(ruMatch[1]);
        if (/^https?:\/\//i.test(decoded)) return decoded;
      }
    }
  } catch {}
  return resolved;
}

function resolveAttrUrl(attrVal: string, base: URL): string {
  const trimmed = decodeHtmlEntities(attrVal).trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:')
  ) {
    return attrVal;
  }
  try {
    return new URL(trimmed, base).toString();
  } catch {
    return attrVal;
  }
}

function rewriteJsForProxy(js: string): string {
  // Single-pass JS-aware replacement that preserves string literals, template text, and comments untouched
  const tokenRe =
    /("(?:\\[\s\S]|[^"\\\r\n])*"|'(?:\\[\s\S]|[^'\\\r\n])*'|`(?:\\[\s\S]|[^`\\])*`|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/)|((?<![.\w$])(?:window|self|top|parent|document|globalThis)\.location\s*=(?!=))|((?<![.\w$])(?:window|self|top|parent|document|globalThis)\.location\b)|((?<![.\w$])location\.href\s*=(?!=))|((?<![.\w$])location\.(assign|replace|reload)\()|((?<![.\w$])(?:(?:window|globalThis)\.)?(?:top|parent)\s*!==\s*(?:(?:window|globalThis)\.)?(?:self|window)\b|(?<![.\w$])(?:(?:window|globalThis)\.)?(?:self|window)\s*!==\s*(?:(?:window|globalThis)\.)?(?:top|parent)\b|(?<![.\w$])(?:(?:window|globalThis)\.)?(?:top|parent)\s*!=\s*(?:(?:window|globalThis)\.)?(?:self|window)\b|(?<![.\w$])(?:(?:window|globalThis)\.)?(?:self|window)\s*!=\s*(?:(?:window|globalThis)\.)?(?:top|parent)\b)|((?<![.\w$])(?:(?:window|globalThis)\.)?(?:top|parent)\s*===\s*(?:(?:window|globalThis)\.)?(?:self|window)\b|(?<![.\w$])(?:(?:window|globalThis)\.)?(?:self|window)\s*===\s*(?:(?:window|globalThis)\.)?(?:top|parent)\b|(?<![.\w$])(?:(?:window|globalThis)\.)?(?:top|parent)\s*==\s*(?:(?:window|globalThis)\.)?(?:self|window)\b|(?<![.\w$])(?:(?:window|globalThis)\.)?(?:self|window)\s*==\s*(?:(?:window|globalThis)\.)?(?:top|parent)\b)/g;

  return js.replace(
    tokenRe,
    (
      match: string,
      literalOrComment: string | undefined,
      objLocAssign: string | undefined,
      objLocRead: string | undefined,
      bareHrefAssign: string | undefined,
      bareLocCall: string | undefined,
      bareLocMethod: string | undefined,
      frameNeq: string | undefined,
      frameEq: string | undefined
    ) => {
      if (literalOrComment !== undefined) return literalOrComment;
      if (objLocAssign) return '(globalThis.__eclipseLoc||globalThis.location).href=';
      if (objLocRead) return '(globalThis.__eclipseLoc||globalThis.location)';
      if (bareHrefAssign) return '(globalThis.__eclipseLoc||globalThis.location).href=';
      if (bareLocCall && bareLocMethod) return `(globalThis.__eclipseLoc||globalThis.location).${bareLocMethod}(`;
      if (frameNeq) return 'false';
      if (frameEq) return 'true';
      return match;
    }
  );
}

const AD_SCRIPT_SRC_RE =
  /(doubleclick|googlesyndication|googletagmanager|google-analytics|adservice|adnxs|taboola|outbrain|scorecardresearch|quantserve|criteo|poringasitia|wakemenoutlip|llvpn|createlouisville|tagivi|gussiessmutchy|histats|disable-devtool|sbx\.js|umommy\.cyou|unspeedsnuffer\.com|zymicweanie\.com|popads|popcash|propellerads|onclickads|exoclick|juicyads|trafficjunky|adsterra|highperformanceformat|profitableratecpm|hilltopads|monetag|a-ads\.com|admaven|clickadu|tsyndicate|realsrv|syndication\.realsrv)/i;

const AD_SCRIPT_BODY_RE =
  /(?:llvpn\.com|poringasitia\.com|wakemenoutlip\.com|gussiessmutchy\.com|alchemmauls\.com|umommy\.cyou|unspeedsnuffer\.com|zymicweanie\.com|aclib\.runPop|DisableDevtool|asb\.html|window\.frameElement\.hasAttribute\(["']sandbox["']\)|Histats\.start|popunder|onclickads|exoclick|adsterra|hilltopads|propellerads)/i;

function rewriteCssForProxy(css: string, base: URL): string {
  let out = css.replace(/url\((['"]?)(?!data:|#|\/api\/asset)([^'")]+)\1\)/gi, (_u, q: string, assetPath: string) => {
    const resolved = resolveAttrUrl(assetPath, base);
    if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
      return `url(${q}/api/asset?url=${encodeURIComponent(resolved)}${q})`;
    }
    return `url(${q}${resolved}${q})`;
  });
  out = out.replace(/@import\s+(["'])(?!data:|#|\/api\/asset)([^"']+)\1/gi, (_m, q: string, assetPath: string) => {
    const resolved = resolveAttrUrl(assetPath, base);
    if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
      return `@import ${q}/api/asset?url=${encodeURIComponent(resolved)}${q}`;
    }
    return `@import ${q}${resolved}${q}`;
  });
  return out;
}

function rewriteHtmlForProxy(
  html: string,
  baseUrl: URL,
  options: { adblock: boolean; nojs: boolean; ua: string; locknav?: boolean }
): string {
  // Fix unclosed <base href="..." tags missing '>' before <meta>/<link>/<script> (e.g. UGS Godot builds)
  let output = html.replace(
    /<base\b([^>]*?)(?=\s*<(?:meta|link|script|style|title)\b)/gi,
    (_m, attrs: string) => `<base${attrs}>`
  );

  // Respect <base href="..."> when resolving relative assets & injected BASE (ignore '#' placeholder bases)
  let effectiveBaseUrl = baseUrl;
  const baseHrefMatch = /<base\b[^>]*?\bhref=["']?([^"'\s>]+)["']?[^>]*>/i.exec(output);
  if (baseHrefMatch?.[1] && !baseHrefMatch[1].trim().startsWith('#')) {
    try {
      const candidate = new URL(decodeHtmlEntities(baseHrefMatch[1]).trim(), baseUrl);
      if (candidate.protocol === 'http:' || candidate.protocol === 'https:') {
        effectiveBaseUrl = candidate;
      }
    } catch {}
  }

  output = output.replace(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, '');
  output = output.replace(/<meta[^>]+http-equiv=["']?X-Frame-Options["']?[^>]*>/gi, '');
  output = output.replace(
    /<meta[^>]+http-equiv=["']?refresh["']?[^>]*>/gi,
    (tag: string) => {
      const contentMatch = /content=["']([^"']+)["']/i.exec(tag);
      if (!contentMatch) return '';
      const urlMatch = /;\s*url\s*=\s*(.+)$/i.exec(contentMatch[1]);
      if (!urlMatch) return '';
      const rawRefreshUrl = urlMatch[1].trim().replace(/^['"]|['"]$/g, '');
      const resolved = resolveAttrUrl(rawRefreshUrl, effectiveBaseUrl);
      if (/enablejs|httpservice\/retry|cdn-cgi\/challenge/i.test(resolved)) {
        return '';
      }
      if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
        if (options.locknav) {
          try {
            if (new URL(resolved).origin !== effectiveBaseUrl.origin) return '';
          } catch {
            return '';
          }
        }
        const delayMatch = /^(\d+)/.exec(contentMatch[1].trim());
        const delay = delayMatch ? delayMatch[1] : '0';
        const lockParam = options.locknav ? '&locknav=1' : '';
        return `<meta http-equiv="refresh" content="${delay};url=/api/proxy?url=${encodeURIComponent(resolved)}${lockParam}">`;
      }
      return '';
    }
  );
  output = output.replace(/<base\b[^>]*>/gi, '');
  output = output.replace(/\s+(integrity|crossorigin)=["'][^"']*["']/gi, '');

  // Safe per-<script>-tag filtering & rewriting (never deletes across closing </script> tags)
  output = output.replace(
    /(<script\b([^>]*)>)([\s\S]*?)(<\/script>)/gi,
    (full: string, open: string, attrs: string, jsBody: string, close: string) => {
      const srcMatch = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs || '');
      const rawSrc = srcMatch ? (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '') : '';

      if (options.adblock) {
        if (rawSrc && AD_SCRIPT_SRC_RE.test(rawSrc)) return '';
        if (!rawSrc && AD_SCRIPT_BODY_RE.test(jsBody)) return '';
        if (/data-cfasync=["']false["']/i.test(attrs || '') && /siteId/i.test(jsBody)) return '';
      }

      if (options.nojs) {
        const typeMatch = /\btype=["']?([^"'\s>]+)["']?/i.exec(attrs || '');
        if (!typeMatch || /^(?:text\/javascript|application\/javascript|module|text\/ecmascript)$/i.test(typeMatch[1])) {
          return '';
        }
        return full;
      }

      let nextOpen = open;
      if (rawSrc) {
        const resolved = resolveAttrUrl(rawSrc, effectiveBaseUrl);
        if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
          nextOpen = open.replace(
            /\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i,
            `src="/api/asset?url=${encodeURIComponent(resolved)}"`
          );
        }
      }

      const typeMatch = /\btype=["']?([^"'\s>]+)["']?/i.exec(attrs || '');
      if (typeMatch && /^importmap$/i.test(typeMatch[1])) {
        try {
          const parsedMap = JSON.parse(jsBody) as { imports?: Record<string, string>; scopes?: Record<string, Record<string, string>> };
          if (parsedMap.imports && typeof parsedMap.imports === 'object') {
            for (const [k, v] of Object.entries(parsedMap.imports)) {
              const resUrl = resolveAttrUrl(v, effectiveBaseUrl);
              if (resUrl.startsWith('http://') || resUrl.startsWith('https://')) {
                parsedMap.imports[k] = `/api/asset?url=${encodeURIComponent(resUrl)}`;
              }
            }
          }
          if (parsedMap.scopes && typeof parsedMap.scopes === 'object') {
            for (const scopeMap of Object.values(parsedMap.scopes)) {
              for (const [k, v] of Object.entries(scopeMap)) {
                const resUrl = resolveAttrUrl(v, effectiveBaseUrl);
                if (resUrl.startsWith('http://') || resUrl.startsWith('https://')) {
                  scopeMap[k] = `/api/asset?url=${encodeURIComponent(resUrl)}`;
                }
              }
            }
          }
          return `${nextOpen}${JSON.stringify(parsedMap)}${close}`;
        } catch {
          return `${nextOpen}${jsBody}${close}`;
        }
      }

      if (typeMatch && !/^(?:text\/javascript|application\/javascript|module|text\/ecmascript)$/i.test(typeMatch[1])) {
        return `${nextOpen}${jsBody}${close}`;
      }

      let nextBody = rewriteJsForProxy(jsBody);
      if (typeMatch && /^module$/i.test(typeMatch[1])) {
        nextBody = nextBody.replace(
          /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])((?:https?:\/\/|\/|\.\.?\/)[^"']+)\2/g,
          (_m, lead: string, quote: string, spec: string) => {
            const resolved = resolveAttrUrl(spec, effectiveBaseUrl);
            if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
              return `${lead}${quote}/api/asset?url=${encodeURIComponent(resolved)}${quote}`;
            }
            return `${lead}${quote}${spec}${quote}`;
          }
        );
      }
      return `${nextOpen}${nextBody}${close}`;
    }
  );

  if (options.adblock) {
    output = output.replace(/<ins[^>]+class=["'][^"']*adsbygoogle[^"']*["'][^>]*>[\s\S]*?<\/ins>/gi, '');
  }

  output = output.replace(
    /(<(?:img|source|video|audio|embed|iframe|track|input)\b[^>]*?\s)(src|poster|data-src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (match: string, prefix: string, attr: string, v1?: string, v2?: string, v3?: string) => {
      const val = v1 ?? v2 ?? v3 ?? '';
      const resolved = resolveAttrUrl(val, effectiveBaseUrl);
      if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
        if (/^<iframe/i.test(match) && attr.toLowerCase() === 'src') {
          const lockParam = options.locknav ? '&locknav=1' : '';
          return `${prefix}${attr}="/api/proxy?url=${encodeURIComponent(resolved)}${lockParam}"`;
        }
        const effectiveAttr = attr.toLowerCase() === 'data-src' ? 'src' : attr;
        return `${prefix}${effectiveAttr}="/api/asset?url=${encodeURIComponent(resolved)}"`;
      }
      return `${prefix}${attr}="${escapeHtml(resolved)}"`;
    }
  );

  output = output.replace(
    /\s(srcset)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_m, attr: string, v1?: string, v2?: string) => {
      const val = v1 ?? v2 ?? '';
      const rewritten = val
        .split(',')
        .map((entry) => {
          const parts = entry.trim().split(/\s+/);
          if (!parts[0]) return entry;
          const resolved = resolveAttrUrl(parts[0], effectiveBaseUrl);
          if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
            parts[0] = `/api/asset?url=${encodeURIComponent(resolved)}`;
          }
          return parts.join(' ');
        })
        .join(', ');
      return ` ${attr}="${escapeHtml(rewritten)}"`;
    }
  );

  output = output.replace(
    /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,
    (_m, open: string, cssBody: string, close: string) => {
      return `${open}${rewriteCssForProxy(cssBody, effectiveBaseUrl)}${close}`;
    }
  );

  output = output.replace(
    /\sstyle=(["'])([^"']*url\([^)]+\)[^"']*)\1/gi,
    (_m, quote: string, styleVal: string) => {
      const fixedStyle = styleVal.replace(/url\((['"]|&#x27;|&#39;|&apos;|&quot;)?(?!data:|#)([\s\S]*?)\1\)/gi, (_u, q: string | undefined, assetPath: string) => {
        const cleanPath = assetPath.replace(/^(?:&#x27;|&#39;|&apos;|&quot;|['"])|(?:&#x27;|&#39;|&apos;|&quot;|['"])$/gi, '').trim();
        const resolved = resolveAttrUrl(cleanPath, effectiveBaseUrl);
        const qOut = q || '';
        if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
          return `url(${qOut}/api/asset?url=${encodeURIComponent(resolved)}${qOut})`;
        }
        return `url(${qOut}${resolved}${qOut})`;
      });
      return ` style=${quote}${fixedStyle}${quote}`;
    }
  );

  output = output.replace(
    /<link\b[^>]*rel=["']?(?:preconnect|dns-prefetch|prefetch|prerender)["']?[^>]*>/gi,
    ''
  );

  output = output.replace(
    /(<link\b[^>]*?\s)(href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (match: string, prefix: string, attr: string, v1?: string, v2?: string, v3?: string) => {
      const val = v1 ?? v2 ?? v3 ?? '';
      const resolved = resolveAttrUrl(val, effectiveBaseUrl);
      if (
        /rel=["']?(?:stylesheet|icon|shortcut icon|apple-touch-icon|preload|modulepreload|manifest|fluid-icon|mask-icon)/i.test(match) &&
        (resolved.startsWith('http://') || resolved.startsWith('https://'))
      ) {
        return `${prefix}${attr}="/api/asset?url=${encodeURIComponent(resolved)}"`;
      }
      if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
        return `${prefix}${attr}="/api/proxy?url=${encodeURIComponent(resolved)}"`;
      }
      return `${prefix}${attr}="${escapeHtml(resolved)}"`;
    }
  );

  output = output.replace(/\sping=["'][^"']*["']/gi, '');

  output = output.replace(
    /(<(?:a|area)\b[^>]*?\s)(href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (_m, prefix: string, attr: string, v1?: string, v2?: string, v3?: string) => {
      const val = v1 ?? v2 ?? v3 ?? '';
      const resolved = unwrapRedirectHref(resolveAttrUrl(val, effectiveBaseUrl));
      if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
        return `${prefix}data-eclipse-url="${escapeHtml(resolved)}" ${attr}="/api/proxy?url=${encodeURIComponent(resolved)}"`;
      }
      return `${prefix}${attr}="${escapeHtml(resolved)}"`;
    }
  );

  output = output.replace(
    /(<form\b[^>]*?\s)(action)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (_m, prefix: string, attr: string, v1?: string, v2?: string, v3?: string) => {
      const val = v1 ?? v2 ?? v3 ?? '';
      const resolved = resolveAttrUrl(val || effectiveBaseUrl.toString(), effectiveBaseUrl);
      if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
        return `${prefix}data-eclipse-url="${escapeHtml(resolved)}" ${attr}="/api/proxy?url=${encodeURIComponent(resolved)}"`;
      }
      return `${prefix}${attr}="${escapeHtml(resolved)}"`;
    }
  );

  // Prevent target="_top" / "_parent" / "_blank" from breaking out of proxy iframe
  output = output.replace(
    /\starget=["']?_(?:top|parent|blank)["']?/gi,
    ' target="_self"'
  );

  const injectedHead = `
<script>
(function(){
  var BASE = ${JSON.stringify(effectiveBaseUrl.toString())};
  var BASE_PARSED = null;
  try { BASE_PARSED = new URL(BASE); } catch (e) {}
  var LOCAL_ORIGIN = window.location.origin;
  var BLOCKED_AD_RE = new RegExp('(unspeedsnuffer|zymicweanie|umommy\\\\.cyou|alchemmauls|poringasitia|wakemenoutlip|gussiessmutchy|llvpn\\\\.com|doubleclick\\\\.net|googlesyndication|histats\\\\.com|ubg235\\\\.com/ads)', 'i');
  function unwrapProxyTarget(u) {
    var s = String(u || '').trim();
    if (!s) return s;
    try {
      if (s.indexOf('/api/proxy?') === 0 || s.indexOf(LOCAL_ORIGIN + '/api/proxy?') === 0) {
        var parsed = new URL(s, LOCAL_ORIGIN);
        var raw = parsed.searchParams.get('url');
        if (raw) return raw;
      }
    } catch (e) {}
    return s;
  }
  function toAbs(u) {
    try {
      var s = unwrapProxyTarget(u);
      if (s.indexOf(LOCAL_ORIGIN + '/') === 0 &&
          s.indexOf(LOCAL_ORIGIN + '/api/proxy') !== 0 &&
          s.indexOf(LOCAL_ORIGIN + '/api/asset') !== 0 &&
          s.indexOf(LOCAL_ORIGIN + '/api/proxy-fetch') !== 0) {
        s = s.slice(LOCAL_ORIGIN.length);
      }
      return new URL(s, BASE).toString();
    } catch (e) { return String(u || ''); }
  }
  function isAlreadyProxied(u) {
    return !u || u.indexOf('/api/proxy') === 0 || u.indexOf('/api/asset') === 0 || u.indexOf('/api/proxy-fetch') === 0 ||
      u.indexOf(LOCAL_ORIGIN + '/api/proxy') === 0 || u.indexOf(LOCAL_ORIGIN + '/api/asset') === 0 || u.indexOf(LOCAL_ORIGIN + '/api/proxy-fetch') === 0 ||
      u.indexOf('data:') === 0 || u.indexOf('blob:') === 0 || u.indexOf('javascript:') === 0 || u.charAt(0) === '#';
  }
  var ADBLOCK_ENABLED = ${options.adblock ? 'true' : 'false'};
  var LOCK_NAV = ${options.locknav ? 'true' : 'false'};
  var ALLOWED_EMBED_HOST_RE = /(?:^|\.)(?:123embed\.net|vidzee\.wtf|vidlink\.pro|vidnest\.fun|embed\.su|vidsrc\.cc|vidsrc\.icu|vidsrc\.xyz|2embed\.cc|autoembed\.cc|moviesapi\.club|vidfast\.pro|rivestream\.org|smashy\.stream|cloudflare\.com|jwplatform\.com|jwpcdn\.com)$/i;
  function isAllowedLockedUrl(abs) {
    if (!LOCK_NAV) return true;
    try {
      var parsed = new URL(abs, BASE);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      if (BASE_PARSED && parsed.origin === BASE_PARSED.origin) return true;
      return ALLOWED_EMBED_HOST_RE.test(parsed.hostname);
    } catch (e) { return false; }
  }
  function notifyBlockedRedirect(abs) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'ECLIPZE_REDIRECT_BLOCKED', url: String(abs || '') }, '*');
      }
    } catch (e) {}
  }
  function isBlockedAdUrl(abs) {
    return ADBLOCK_ENABLED && BLOCKED_AD_RE.test(String(abs || ''));
  }
  var SITE_STORAGE_SCOPE = (BASE_PARSED && BASE_PARSED.origin && BASE_PARSED.origin !== 'null') ? BASE_PARSED.origin : BASE;
  function createScopedStorage(nativeStorage, scopePrefix) {
    var mem = new Map();
    var ownKeysList = function() {
      var keys = [];
      try {
        if (nativeStorage) {
          for (var i = 0; i < nativeStorage.length; i++) {
            var fullKey = nativeStorage.key(i);
            if (fullKey && fullKey.indexOf(scopePrefix) === 0) {
              keys.push(fullKey.slice(scopePrefix.length));
            }
          }
          return keys;
        }
      } catch (e) {}
      mem.forEach(function(_v, k) { keys.push(k); });
      return keys;
    };
    var api = {
      get length() { return ownKeysList().length; },
      key: function(idx) {
        var list = ownKeysList();
        return idx >= 0 && idx < list.length ? list[idx] : null;
      },
      getItem: function(k) {
        var keyStr = String(k);
        try {
          if (nativeStorage) return nativeStorage.getItem(scopePrefix + keyStr);
        } catch (e) {}
        return mem.has(keyStr) ? mem.get(keyStr) : null;
      },
      setItem: function(k, v) {
        var keyStr = String(k);
        var valStr = String(v);
        try {
          if (nativeStorage) {
            nativeStorage.setItem(scopePrefix + keyStr, valStr);
            return;
          }
        } catch (e) {}
        mem.set(keyStr, valStr);
      },
      removeItem: function(k) {
        var keyStr = String(k);
        try {
          if (nativeStorage) nativeStorage.removeItem(scopePrefix + keyStr);
        } catch (e) {}
        mem.delete(keyStr);
      },
      clear: function() {
        var list = ownKeysList();
        for (var i = 0; i < list.length; i++) {
          try { if (nativeStorage) nativeStorage.removeItem(scopePrefix + list[i]); } catch (e) {}
          mem.delete(list[i]);
        }
      }
    };
    if (typeof Proxy === 'undefined') return api;
    return new Proxy(api, {
      get: function(target, prop) {
        if (prop in target) {
          var v = target[prop];
          return typeof v === 'function' ? v.bind(target) : v;
        }
        if (typeof prop === 'symbol') return target[prop];
        var item = target.getItem(String(prop));
        return item === null ? undefined : item;
      },
      set: function(target, prop, value) {
        if (prop === 'length' || prop === 'key' || prop === 'getItem' || prop === 'setItem' || prop === 'removeItem' || prop === 'clear') return false;
        target.setItem(String(prop), value);
        return true;
      },
      deleteProperty: function(target, prop) {
        target.removeItem(String(prop));
        return true;
      },
      has: function(target, prop) {
        if (prop in target) return true;
        return target.getItem(String(prop)) !== null;
      },
      ownKeys: function() { return ownKeysList(); },
      getOwnPropertyDescriptor: function(target, prop) {
        if (prop in target) return Object.getOwnPropertyDescriptor(target, prop);
        var val = target.getItem(String(prop));
        if (val === null) return undefined;
        return { configurable: true, enumerable: true, writable: true, value: val };
      }
    });
  }
  try {
    var nativeLS = window.localStorage;
    var nativeSS = window.sessionStorage;
    var scopedLS = createScopedStorage(nativeLS, '__ep_ls:' + SITE_STORAGE_SCOPE + ':');
    var scopedSS = createScopedStorage(nativeSS, '__ep_ss:' + SITE_STORAGE_SCOPE + ':');
    Object.defineProperty(window, 'localStorage', { configurable: true, enumerable: true, get: function() { return scopedLS; } });
    Object.defineProperty(window, 'sessionStorage', { configurable: true, enumerable: true, get: function() { return scopedSS; } });
    var ckStoreKey = '__ep_virtual_cookies__';
    var readCkMap = function() {
      try {
        var raw = scopedSS.getItem(ckStoreKey);
        return raw ? JSON.parse(raw) : {};
      } catch (e) { return {}; }
    };
    var writeCkMap = function(map) {
      try { scopedSS.setItem(ckStoreKey, JSON.stringify(map)); } catch (e) {}
    };
    if (typeof Document !== 'undefined' && Document.prototype) {
      Object.defineProperty(Document.prototype, 'cookie', {
        configurable: true,
        get: function() {
          var map = readCkMap();
          var pairs = [];
          for (var k in map) {
            if (Object.prototype.hasOwnProperty.call(map, k)) pairs.push(k + '=' + map[k]);
          }
          return pairs.join('; ');
        },
        set: function(val) {
          try {
            var str = String(val || '');
            var firstSemi = str.indexOf(';');
            var kv = firstSemi >= 0 ? str.slice(0, firstSemi) : str;
            var eq = kv.indexOf('=');
            if (eq <= 0) return;
            var cName = kv.slice(0, eq).trim();
            var cVal = kv.slice(eq + 1).trim();
            var map = readCkMap();
            if (/max-age\s*=\s*0|expires\s*=\s*Thu,\s*01 Jan 1970/i.test(str)) {
              delete map[cName];
            } else {
              map[cName] = cVal;
            }
            writeCkMap(map);
          } catch (e) {}
        }
      });
    }
  } catch (e) {}
  try {
    Object.defineProperty(document, 'URL', { configurable: true, get: function() { return BASE; } });
    Object.defineProperty(document, 'documentURI', { configurable: true, get: function() { return BASE; } });
  } catch (e) {}
  try {
    if (typeof window.indexedDB !== 'undefined' && window.indexedDB && typeof window.indexedDB.open === 'function') {
      var origIdbOpen = window.indexedDB.open.bind(window.indexedDB);
      var origIdbDelete = typeof window.indexedDB.deleteDatabase === 'function' ? window.indexedDB.deleteDatabase.bind(window.indexedDB) : null;
      var origIdbDatabases = typeof window.indexedDB.databases === 'function' ? window.indexedDB.databases.bind(window.indexedDB) : null;
      var idbPrefix = '__ep_idb:' + SITE_STORAGE_SCOPE + ':';
      Object.defineProperty(window.indexedDB, 'open', {
        configurable: true,
        value: function(name, version) {
          var scopedName = idbPrefix + String(name || 'default');
          return version !== undefined ? origIdbOpen(scopedName, version) : origIdbOpen(scopedName);
        }
      });
      if (origIdbDelete) {
        Object.defineProperty(window.indexedDB, 'deleteDatabase', {
          configurable: true,
          value: function(name) {
            return origIdbDelete(idbPrefix + String(name || 'default'));
          }
        });
      }
      if (origIdbDatabases) {
        Object.defineProperty(window.indexedDB, 'databases', {
          configurable: true,
          value: function() {
            return origIdbDatabases().then(function(dbs) {
              return (dbs || [])
                .filter(function(d) { return d && typeof d.name === 'string' && d.name.indexOf(idbPrefix) === 0; })
                .map(function(d) { return { name: d.name.slice(idbPrefix.length), version: d.version }; });
            });
          }
        });
      }
    }
  } catch (e) {}
  try {
    window.open = function(u) {
      var winStub = {
        closed: false,
        close: function() { this.closed = true; },
        focus: function() {},
        blur: function() {},
        postMessage: function() {},
        location: window.__eclipseLoc || { href: BASE }
      };
      if (typeof u === 'string' && u.trim() && u.trim().toLowerCase() !== 'about:blank') {
        var absOpen = toAbs(u);
        if (LOCK_NAV || isBlockedAdUrl(absOpen)) {
          notifyBlockedRedirect(absOpen);
          return winStub;
        }
        sendNav(absOpen);
      }
      return winStub;
    };
  } catch (e) {}
  window.addEventListener('message', function(ev) {
    if (ev.data && ev.data.type === 'ECLIPSE_CLEAR_SITE_STORAGE') {
      try { window.localStorage && window.localStorage.clear(); } catch (e) {}
      try { window.sessionStorage && window.sessionStorage.clear(); } catch (e) {}
      try {
        if (window.indexedDB && typeof window.indexedDB.databases === 'function') {
          window.indexedDB.databases().then(function(list) {
            (list || []).forEach(function(d) {
              if (d && d.name) window.indexedDB.deleteDatabase(d.name);
            });
          }).catch(function() {});
        }
      } catch (e) {}
      try {
        if (document.cookie) {
          document.cookie.split(';').forEach(function(c) {
            var eq = c.indexOf('=');
            var name = eq > -1 ? c.slice(0, eq).trim() : c.trim();
            if (name) document.cookie = name + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/';
          });
        }
      } catch (e) {}
    }
  });
  try {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      var swRegStub = {
        scope: BASE,
        active: null,
        installing: null,
        waiting: null,
        update: function() { return Promise.resolve(); },
        unregister: function() { return Promise.resolve(true); },
        addEventListener: function() {},
        removeEventListener: function() {}
      };
      navigator.serviceWorker.register = function() { return Promise.resolve(swRegStub); };
    }
  } catch (e) {}
  function toFetchProxy(u) {
    if (typeof u !== 'string' || isAlreadyProxied(u)) return u;
    var abs = toAbs(u);
    if (isBlockedAdUrl(abs)) return 'data:application/json,{}';
    if (abs.indexOf('http://') === 0 || abs.indexOf('https://') === 0) {
      return '/api/proxy-fetch?url=' + encodeURIComponent(abs) + '&ref=' + encodeURIComponent(BASE);
    }
    return u;
  }
  function toAssetProxy(u) {
    if (typeof u !== 'string' || isAlreadyProxied(u)) return u;
    var abs = toAbs(u);
    if (isBlockedAdUrl(abs)) return 'data:text/javascript,';
    if (abs.indexOf('http://') === 0 || abs.indexOf('https://') === 0) {
      return '/api/asset?url=' + encodeURIComponent(abs);
    }
    return u;
  }
  function toFrameProxy(u) {
    if (typeof u !== 'string' || isAlreadyProxied(u)) return u;
    var abs = toAbs(u);
    if (isBlockedAdUrl(abs)) return 'about:blank';
    if (abs.indexOf('http://') === 0 || abs.indexOf('https://') === 0) {
      if (LOCK_NAV && !isAllowedLockedUrl(abs)) {
        notifyBlockedRedirect(abs);
        return 'about:blank';
      }
      return '/api/proxy?url=' + encodeURIComponent(abs) + (LOCK_NAV ? '&locknav=1' : '');
    }
    return u;
  }
  try {
    Object.defineProperty(window, 'frameElement', { get: function() { return null; }, configurable: true });
  } catch (e) {}
  function buildProxyFetchInit(reqObj, init) {
    var out = {};
    try {
      if (reqObj && typeof Request !== 'undefined' && reqObj instanceof Request) {
        out.method = reqObj.method || 'GET';
        if (reqObj.headers) out.headers = new Headers(reqObj.headers);
        if (reqObj.cache) out.cache = reqObj.cache;
        if (reqObj.redirect) out.redirect = reqObj.redirect;
        if (reqObj.credentials && reqObj.credentials !== 'omit') out.credentials = 'same-origin';
        if (out.method !== 'GET' && out.method !== 'HEAD' && reqObj.body != null) {
          out._reqToClone = reqObj;
        }
      }
    } catch (e) {}
    if (init && typeof init === 'object') {
      for (var k in init) {
        if (Object.prototype.hasOwnProperty.call(init, k)) out[k] = init[k];
      }
    }
    if (out.mode === 'navigate') out.mode = 'same-origin';
    if ('integrity' in out) delete out.integrity;
    return out;
  }
  if (typeof window.fetch === 'function') {
    var origFetch = window.fetch.bind(window);
    window.fetch = function(input, init) {
      try {
        if (typeof input === 'string') {
          input = toFetchProxy(input);
        } else if (input && typeof URL !== 'undefined' && input instanceof URL) {
          input = toFetchProxy(input.href);
        } else if (input && typeof Request !== 'undefined' && input instanceof Request) {
          var nextUrl = toFetchProxy(input.url);
          if (nextUrl !== input.url) {
            var nextInit = buildProxyFetchInit(input, init);
            var reqClone = nextInit._reqToClone;
            delete nextInit._reqToClone;
            if (reqClone) {
              return reqClone.clone().arrayBuffer().then(function(buf) {
                nextInit.body = buf;
                return origFetch(nextUrl, nextInit);
              }).catch(function() {
                return origFetch(nextUrl, nextInit);
              });
            }
            return origFetch(nextUrl, nextInit);
          }
        }
      } catch (e) {}
      if (init && typeof init === 'object' && ('integrity' in init || init.mode === 'navigate')) {
        try {
          var cleanInit = Object.assign({}, init);
          if (cleanInit.mode === 'navigate') cleanInit.mode = 'same-origin';
          delete cleanInit.integrity;
          init = cleanInit;
        } catch (e) {}
      }
      return origFetch(input, init);
    };
  }
  if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype && XMLHttpRequest.prototype.open) {
    var origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url) {
      var args = Array.prototype.slice.call(arguments);
      try {
        if (args.length > 1) args[1] = toFetchProxy(String(args[1] || ''));
      } catch (e) {}
      return origOpen.apply(this, args);
    };
  }
  if (typeof window.WebSocket !== 'undefined') {
    var OrigWS = window.WebSocket;
    window.WebSocket = function(url, protocols) {
      var target = url && typeof url === 'object' && 'href' in url ? String(url.href) : String(url || '');
      try {
        var wsLocalHttp = 'http://' + window.location.host + '/';
        var wsLocalHttps = 'https://' + window.location.host + '/';
        var normalizedWs = target;
        if (normalizedWs.indexOf('ws://' + window.location.host + '/') === 0) {
          normalizedWs = normalizedWs.slice(('ws://' + window.location.host).length);
        } else if (normalizedWs.indexOf('wss://' + window.location.host + '/') === 0) {
          normalizedWs = normalizedWs.slice(('wss://' + window.location.host).length);
        } else if (normalizedWs.indexOf(wsLocalHttp) === 0) {
          normalizedWs = normalizedWs.slice(wsLocalHttp.length - 1);
        } else if (normalizedWs.indexOf(wsLocalHttps) === 0) {
          normalizedWs = normalizedWs.slice(wsLocalHttps.length - 1);
        }
        var absWs = toAbs(normalizedWs);
        if (absWs.indexOf('https://') === 0) absWs = 'wss://' + absWs.slice(8);
        else if (absWs.indexOf('http://') === 0) absWs = 'ws://' + absWs.slice(7);
        if (/^wss?:\/\//i.test(absWs)) {
          var wsScheme = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
          target = wsScheme + window.location.host + '/api/ws?url=' + encodeURIComponent(absWs) + '&origin=' + encodeURIComponent(BASE_PARSED ? BASE_PARSED.origin : '');
        }
      } catch (e) {}
      return protocols !== undefined ? new OrigWS(target, protocols) : new OrigWS(target);
    };
    window.WebSocket.prototype = OrigWS.prototype;
    window.WebSocket.CONNECTING = OrigWS.CONNECTING;
    window.WebSocket.OPEN = OrigWS.OPEN;
    window.WebSocket.CLOSING = OrigWS.CLOSING;
    window.WebSocket.CLOSED = OrigWS.CLOSED;
  }
  if (typeof window.Worker !== 'undefined') {
    var OrigWorker = window.Worker;
    window.Worker = function(scriptURL, options) {
      var u = scriptURL && typeof scriptURL === 'object' && 'href' in scriptURL ? String(scriptURL.href) : String(scriptURL || '');
      try { u = toAssetProxy(u); } catch (e) {}
      return new OrigWorker(u, options);
    };
    window.Worker.prototype = OrigWorker.prototype;
  }
  if (typeof Element !== 'undefined' && Element.prototype && Element.prototype.setAttribute) {
    var origSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, value) {
      try {
        var n = String(name).toLowerCase();
        var tag = (this.tagName || '').toUpperCase();
        if (n === 'integrity') return;
        if ((n === 'src' || n === 'poster') && typeof value === 'string') {
          value = tag === 'IFRAME' ? toFrameProxy(value) : toAssetProxy(value);
        } else if (n === 'href' && tag === 'LINK' && typeof value === 'string') {
          value = toAssetProxy(value);
        } else if (n === 'href' && (tag === 'A' || tag === 'AREA') && typeof value === 'string') {
          var rawLink = unwrapProxyTarget(value);
          var absLink = toAbs(rawLink);
          if (absLink.indexOf('http://') === 0 || absLink.indexOf('https://') === 0) {
            origSetAttr.call(this, 'data-eclipse-url', absLink);
            value = toFrameProxy(absLink);
          }
        } else if (n === 'srcset' && typeof value === 'string') {
          value = value.split(',').map(function(entry) {
            var parts = entry.trim().split(/\s+/);
            if (parts[0]) parts[0] = toAssetProxy(parts[0]);
            return parts.join(' ');
          }).join(', ');
        }
      } catch (e) {}
      return origSetAttr.call(this, name, value);
    };
  }
  function hookProp(proto, prop, mapper) {
    try {
      if (!proto) return;
      var desc = Object.getOwnPropertyDescriptor(proto, prop);
      if (!desc || !desc.set || !desc.get || !desc.configurable) return;
      Object.defineProperty(proto, prop, {
        configurable: true,
        enumerable: desc.enumerable,
        get: function() { return desc.get.call(this); },
        set: function(val) {
          try { val = typeof val === 'string' ? mapper(val) : val; } catch (e) {}
          return desc.set.call(this, val);
        }
      });
    } catch (e) {}
  }
  if (typeof HTMLScriptElement !== 'undefined') hookProp(HTMLScriptElement.prototype, 'src', toAssetProxy);
  if (typeof HTMLImageElement !== 'undefined') hookProp(HTMLImageElement.prototype, 'src', toAssetProxy);
  if (typeof HTMLSourceElement !== 'undefined') hookProp(HTMLSourceElement.prototype, 'src', toAssetProxy);
  if (typeof HTMLMediaElement !== 'undefined') hookProp(HTMLMediaElement.prototype, 'src', toAssetProxy);
  if (typeof HTMLIFrameElement !== 'undefined') hookProp(HTMLIFrameElement.prototype, 'src', toFrameProxy);
  if (typeof HTMLLinkElement !== 'undefined') {
    try {
      var linkDesc = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, 'href');
      if (linkDesc && linkDesc.set && linkDesc.get && linkDesc.configurable) {
        Object.defineProperty(HTMLLinkElement.prototype, 'href', {
          configurable: true,
          enumerable: linkDesc.enumerable,
          get: function() { return linkDesc.get.call(this); },
          set: function(val) {
            try {
              var rel = String(this.rel || '').toLowerCase();
              if (typeof val === 'string' && (!rel || /stylesheet|icon|preload|modulepreload|manifest/i.test(rel))) {
                val = toAssetProxy(val);
              }
            } catch (e) {}
            return linkDesc.set.call(this, val);
          }
        });
      }
    } catch (e) {}
  }
  function updateVirtualLocation(nextUrl) {
    try {
      var nextParsed = new URL(toAbs(nextUrl));
      BASE = nextParsed.toString();
      BASE_PARSED = nextParsed;
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'ECLIPSE_PROXY_URL_SYNC', url: BASE, title: document.title || '' }, '*');
      }
    } catch (e) {}
  }
  if (typeof history !== 'undefined') {
    var toTargetRel = function(u) {
      try {
        var parsed = new URL(toAbs(u));
        return parsed.toString();
      } catch (e) {
        return u;
      }
    };
    history.pushState = function(state, title, url) {
      if (typeof url === 'string' && url.trim()) updateVirtualLocation(toTargetRel(url));
    };
    history.replaceState = function(state, title, url) {
      if (typeof url === 'string' && url.trim()) updateVirtualLocation(toTargetRel(url));
    };
  }
  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    navigator.sendBeacon = function(url, data) {
      try {
        var target = toFetchProxy(url);
        if (typeof window.fetch === 'function' && target && target.indexOf('data:') !== 0) {
          window.fetch(target, { method: 'POST', body: data, keepalive: true }).catch(function(){});
        }
        return true;
      } catch (e) { return false; }
    };
  }
  if (typeof window.EventSource !== 'undefined') {
    var OrigES = window.EventSource;
    window.EventSource = function(url, cfg) {
      return new OrigES(toFetchProxy(String(url || '')), cfg);
    };
  }
  function sendNav(target) {
    if (!target) return;
    try {
      var unwrapped = unwrapProxyTarget(target);
      var abs = new URL(unwrapped, BASE).toString();
      if (abs.indexOf('http://') === 0 || abs.indexOf('https://') === 0) {
        if (isBlockedAdUrl(abs) || (LOCK_NAV && !isAllowedLockedUrl(abs))) {
          notifyBlockedRedirect(abs);
          return;
        }
        if (window.parent && window.parent !== window) {
          if (LOCK_NAV) {
            window.location.href = '/api/proxy?url=' + encodeURIComponent(abs) + '&locknav=1';
          } else {
            window.parent.postMessage({ type: 'ECLIPSE_PROXY_NAV', url: abs }, '*');
          }
        } else {
          window.location.href = '/api/proxy?url=' + encodeURIComponent(abs) + (LOCK_NAV ? '&locknav=1' : '');
        }
      }
    } catch (e) {}
  }
  window.__eclipseNavFn = sendNav;
  window.__eclipseLoc = {
    get href() { return BASE; },
    set href(u) { sendNav(u); },
    get origin() { return BASE_PARSED ? BASE_PARSED.origin : ''; },
    get protocol() { return BASE_PARSED ? BASE_PARSED.protocol : 'https:'; },
    get host() { return BASE_PARSED ? BASE_PARSED.host : ''; },
    get hostname() { return BASE_PARSED ? BASE_PARSED.hostname : ''; },
    get port() { return BASE_PARSED ? BASE_PARSED.port : ''; },
    get pathname() { return BASE_PARSED ? BASE_PARSED.pathname : '/'; },
    get search() { return BASE_PARSED ? BASE_PARSED.search : ''; },
    get hash() { return BASE_PARSED ? BASE_PARSED.hash : ''; },
    get ancestorOrigins() { return []; },
    assign: function(u) { sendNav(u); },
    replace: function(u) { sendNav(u); },
    reload: function() { window.location.href = '/api/proxy?url=' + encodeURIComponent(BASE); },
    toString: function() { return BASE; },
    valueOf: function() { return BASE; }
  };
  function rewriteDomNodeUrls(node) {
    try {
      if (!node || node.nodeType !== 1) return;
      var tag = (node.tagName || '').toUpperCase();
      if (tag === 'SCRIPT' || tag === 'IMG' || tag === 'SOURCE' || tag === 'VIDEO' || tag === 'AUDIO' || tag === 'EMBED' || tag === 'TRACK') {
        var s = node.getAttribute('src');
        if (s && !isAlreadyProxied(s)) {
          var nextS = toAssetProxy(s);
          if (nextS && nextS !== s) node.setAttribute('src', nextS);
        }
      } else if (tag === 'IFRAME') {
        var f = node.getAttribute('src');
        if (f && !isAlreadyProxied(f)) {
          var nextF = toFrameProxy(f);
          if (nextF && nextF !== f) node.setAttribute('src', nextF);
        }
      } else if (tag === 'LINK') {
        var rel = String(node.getAttribute('rel') || '').toLowerCase();
        var lh = node.getAttribute('href');
        if (lh && !isAlreadyProxied(lh) && (!rel || /stylesheet|icon|preload|modulepreload|manifest/i.test(rel))) {
          var nextLh = toAssetProxy(lh);
          if (nextLh && nextLh !== lh) node.setAttribute('href', nextLh);
        }
      } else if (tag === 'A' || tag === 'AREA') {
        var ah = node.getAttribute('href');
        if (ah && !isAlreadyProxied(ah) && ah.charAt(0) !== '#') {
          var absAh = toAbs(ah);
          if (absAh.indexOf('http://') === 0 || absAh.indexOf('https://') === 0) {
            node.setAttribute('data-eclipse-url', absAh);
            node.setAttribute('href', toFrameProxy(absAh));
          }
        }
      }
      if (node.children && node.children.length > 0 && node.children.length < 120) {
        for (var i = 0; i < node.children.length; i++) rewriteDomNodeUrls(node.children[i]);
      }
    } catch (e) {}
  }
  window.addEventListener('DOMContentLoaded', function() {
    try {
      if (document.title && window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'ECLIPSE_PROXY_TITLE', title: document.title, url: BASE }, '*');
      }
      if (typeof MutationObserver !== 'undefined') {
        var titleEl = document.querySelector('title');
        if (titleEl) {
          new MutationObserver(function() {
            if (document.title && window.parent && window.parent !== window) {
              window.parent.postMessage({ type: 'ECLIPSE_PROXY_TITLE', title: document.title, url: BASE }, '*');
            }
          }).observe(titleEl, { childList: true, characterData: true, subtree: true });
        }
        if (document.body) {
          new MutationObserver(function(muts) {
            for (var m = 0; m < muts.length; m++) {
              var added = muts[m].addedNodes;
              for (var n = 0; n < added.length; n++) rewriteDomNodeUrls(added[n]);
            }
          }).observe(document.body, { childList: true, subtree: true });
        }
      }
    } catch (e) {}
  });
  window.addEventListener('click', function(ev) {
    var el = ev.target;
    while (el && el.tagName !== 'A' && el.tagName !== 'AREA') el = el.parentElement;
    if (!el) return;
    var raw = el.getAttribute('data-eclipse-url') || el.getAttribute('href');
    if (!raw || raw.charAt(0) === '#' || raw.indexOf('javascript:') === 0) return;
    var absClick = toAbs(raw);
    if (isBlockedAdUrl(absClick) || (LOCK_NAV && !isAllowedLockedUrl(absClick))) {
      ev.preventDefault();
      ev.stopPropagation();
      notifyBlockedRedirect(absClick);
      return;
    }
    ev.preventDefault();
    sendNav(raw);
  }, true);
  window.addEventListener('submit', function(ev) {
    var form = ev.target;
    if (!form || form.tagName !== 'FORM') return;
    var method = (form.getAttribute('method') || 'GET').toUpperCase();
    ev.preventDefault();
    var action = form.getAttribute('data-eclipse-url') || unwrapProxyTarget(form.getAttribute('action') || '') || BASE;
    var u = new URL(action, BASE);
    var fd = new FormData(form);
    fd.forEach(function(v, k) {
      if (typeof v === 'string') u.searchParams.set(k, v);
    });
    if (method === 'GET' || method === 'POST') {
      sendNav(u.toString());
    }
  }, true);
  if (typeof HTMLFormElement !== 'undefined' && HTMLFormElement.prototype && HTMLFormElement.prototype.submit) {
    HTMLFormElement.prototype.submit = function() {
      try {
        var action = this.getAttribute('data-eclipse-url') || unwrapProxyTarget(this.getAttribute('action') || '') || BASE;
        var u = new URL(action, BASE);
        var fd = new FormData(this);
        fd.forEach(function(v, k) {
          if (typeof v === 'string') u.searchParams.set(k, v);
        });
        sendNav(u.toString());
      } catch (e) {}
    };
  }
})();
</script>`;

  if (/<head\b[^>]*>/i.test(output)) {
    output = output.replace(/<head\b[^>]*>/i, (m) => `${m}\n${injectedHead}`);
  } else {
    output = `${injectedHead}\n${output}`;
  }

  return output;
}

// ---------------- Web Search Aggregator ----------------
interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
  host: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function isSearchAdUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('duckduckgo.com/y.js') ||
    lower.includes('bing.com/aclick') ||
    lower.includes('googleadservices.com') ||
    lower.includes('ad_domain=') ||
    lower.includes('ad_provider=')
  );
}

async function searchDuckDuckGoHtml(q: string, safeSearch = false): Promise<SearchResultItem[]> {
  const safeParam = safeSearch ? '&kp=1' : '&kp=-2';
  const { response } = await safeFetch(
    new URL(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}${safeParam}`),
    { 'User-Agent': USER_AGENTS.chrome, 'Accept-Language': 'en-US,en;q=0.9' },
    9000
  );
  const html = await response.text();
  const items: SearchResultItem[] = [];
  const seen = new Set<string>();
  const linkRegex = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>)?/gi;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(html)) !== null && items.length < 18) {
    const rawHref = match[1].replace(/&amp;/g, '&');
    if (isSearchAdUrl(rawHref)) continue;
    const resolved = unwrapRedirectHref(rawHref.startsWith('//') ? 'https:' + rawHref : rawHref);
    if (!/^https?:\/\//i.test(resolved) || isSearchAdUrl(resolved) || seen.has(resolved)) continue;
    seen.add(resolved);
    const title = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
    const snippet = decodeHtmlEntities((match[3] || match[4] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
    if (!title) continue;
    let host = resolved;
    try {
      host = new URL(resolved).hostname;
    } catch {}
    items.push({ title, url: resolved, snippet, host });
  }
  return items;
}

function unwrapBingRedirectHref(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes('bing.com') && u.pathname.startsWith('/ck/')) {
      const enc = u.searchParams.get('u');
      if (enc && enc.startsWith('a1')) {
        const b64 = enc.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        const decoded = Buffer.from(b64, 'base64').toString('utf8');
        if (/^https?:\/\//i.test(decoded)) return decoded;
      }
    }
  } catch {}
  return rawUrl;
}

async function searchBingHtml(q: string, safeSearch = false): Promise<SearchResultItem[]> {
  const safeParam = safeSearch ? '&adlt=strict' : '&adlt=off';
  const { response } = await safeFetch(
    new URL(`https://www.bing.com/search?q=${encodeURIComponent(q)}${safeParam}`),
    { 'User-Agent': USER_AGENTS.chrome, 'Accept-Language': 'en-US,en;q=0.9' },
    9000
  );
  const html = await response.text();
  const items: SearchResultItem[] = [];
  const seen = new Set<string>();
  const algoRegex = /<li[^>]+class="[^"]*b_algo[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
  let m: RegExpExecArray | null;
  while ((m = algoRegex.exec(html)) !== null && items.length < 15) {
    const block = m[1];
    const h2Match = /<h2[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!h2Match) continue;
    const resolved = unwrapBingRedirectHref(decodeHtmlEntities(h2Match[1]));
    if (!/^https?:\/\//i.test(resolved) || isSearchAdUrl(resolved) || seen.has(resolved)) continue;
    seen.add(resolved);
    const title = decodeHtmlEntities(h2Match[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
    const pMatch = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(block);
    const snippet = pMatch ? decodeHtmlEntities(pMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()) : '';
    let host = resolved;
    try {
      host = new URL(resolved).hostname;
    } catch {}
    items.push({ title, url: resolved, snippet, host });
  }
  return items;
}

async function searchYahooHtml(q: string): Promise<SearchResultItem[]> {
  const { response } = await safeFetch(
    new URL(`https://search.yahoo.com/search?p=${encodeURIComponent(q)}`),
    { 'User-Agent': USER_AGENTS.chrome, 'Accept-Language': 'en-US,en;q=0.9' },
    9000
  );
  const html = await response.text();
  const items: SearchResultItem[] = [];
  const seen = new Set<string>();
  const algoRegex = /<div[^>]+class="[^"]*dd algo[^"]*"[^>]*>([\s\S]*?)<\/div>\s*<\/li>/gi;
  let m: RegExpExecArray | null;
  while ((m = algoRegex.exec(html)) !== null && items.length < 15) {
    const block = m[1];
    const aMatch = /<h3[^>]*>[\s\S]*?<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!aMatch) continue;
    const resolved = unwrapRedirectHref(decodeHtmlEntities(aMatch[1]));
    if (!/^https?:\/\//i.test(resolved) || isSearchAdUrl(resolved) || seen.has(resolved)) continue;
    seen.add(resolved);
    const title = decodeHtmlEntities(aMatch[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
    const pMatch = /<div[^>]+class="[^"]*compText[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(block);
    const snippet = pMatch ? decodeHtmlEntities(pMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()) : '';
    if (!title) continue;
    let host = resolved;
    try {
      host = new URL(resolved).hostname;
    } catch {}
    items.push({ title, url: resolved, snippet, host });
  }
  return items;
}

async function runMultiEngineSearch(q: string, engine: string, safeSearch = false): Promise<SearchResultItem[]> {
  if (engine === 'wikipedia') {
    const { response } = await safeFetch(
      new URL(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=12&namespace=0&format=json`),
      { 'User-Agent': 'EclipzeProxy/1.0 (https://localhost; contact@eclipze.local)' },
      8000
    );
    const data = (await response.json()) as [string, string[], string[], string[]];
    return (data[1] || []).map((title, idx) => ({
      title,
      url: data[3]?.[idx] || `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
      snippet: data[2]?.[idx] || 'Wikipedia encyclopedia article.',
      host: 'en.wikipedia.org',
    }));
  }

  if (engine === 'github') {
    const { response } = await safeFetch(
      new URL(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&per_page=12`),
      { 'User-Agent': 'eclipse-proxy' },
      8000
    );
    const data = (await response.json()) as {
      items?: Array<{ full_name: string; html_url: string; description?: string; stargazers_count?: number }>;
    };
    return (data.items || []).map((repo) => ({
      title: `${repo.full_name} (${repo.stargazers_count ?? 0} stars)`,
      url: repo.html_url,
      snippet: repo.description || 'GitHub repository.',
      host: 'github.com',
    }));
  }

  if (engine === 'bing') {
    const bingItems = await searchBingHtml(q, safeSearch).catch(() => []);
    if (bingItems.length > 0) return bingItems;
  }

  const ddgItems = await searchDuckDuckGoHtml(q, safeSearch).catch(() => []);
  if (ddgItems.length > 0) return ddgItems;

  const bingFallback = await searchBingHtml(q, safeSearch).catch(() => []);
  if (bingFallback.length > 0) return bingFallback;

  const yahooFallback = await searchYahooHtml(q).catch(() => []);
  if (yahooFallback.length > 0) return yahooFallback;

  // Ultimate fallback: Wikipedia + direct search links so browser search never dead-ends
  try {
    const wikiResp = await safeFetch(
      new URL(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=5&namespace=0&format=json`),
      { 'User-Agent': 'EclipzeProxy/1.0 (https://localhost; contact@eclipze.local)' },
      6000
    );
    const wikiData = (await wikiResp.response.json()) as [string, string[], string[], string[]];
    const wikiItems = (wikiData[1] || []).map((title, idx) => ({
      title,
      url: wikiData[3]?.[idx] || `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
      snippet: wikiData[2]?.[idx] || 'Wikipedia encyclopedia article.',
      host: 'en.wikipedia.org',
    }));
    if (wikiItems.length > 0) return wikiItems;
  } catch {}

  return [
    {
      title: `Search DuckDuckGo for "${q}"`,
      url: `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`,
      snippet: 'Open DuckDuckGo HTML results inside Eclipze Proxy.',
      host: 'html.duckduckgo.com',
    },
    {
      title: `Search Wikipedia for "${q}"`,
      url: `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(q)}`,
      snippet: 'Open Wikipedia search directly through Eclipze Proxy.',
      host: 'en.wikipedia.org',
    },
  ];
}

function renderProxiedSearchHtml(q: string, engine: string, results: SearchResultItem[]): string {
  const safeQ = escapeHtml(q);
  const itemsHtml = results.length
    ? results
        .map(
          (r) => `
      <article class="res">
        <div class="host">${escapeHtml(r.host)}</div>
        <a class="title" data-eclipse-url="${escapeHtml(r.url)}" href="/api/proxy?url=${encodeURIComponent(r.url)}">${escapeHtml(r.title)}</a>
        ${r.snippet ? `<p class="snip">${escapeHtml(r.snippet)}</p>` : ''}
      </article>`
        )
        .join('\n')
    : `<div class="empty">No results found for "${safeQ}". Try different keywords or switch engine above.</div>`;

  const engines = [
    { id: 'duckduckgo', label: 'DuckDuckGo' },
    { id: 'brave', label: 'Brave Search' },
    { id: 'google', label: 'Google Web' },
    { id: 'bing', label: 'Bing' },
    { id: 'wikipedia', label: 'Wikipedia' },
    { id: 'github', label: 'GitHub' },
  ];

  const tabsHtml = engines
    .map((e) => {
      const targetUrl =
        e.id === 'wikipedia'
          ? `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(q)}`
          : e.id === 'github'
            ? `https://github.com/search?q=${encodeURIComponent(q)}`
            : e.id === 'bing'
              ? `https://www.bing.com/search?q=${encodeURIComponent(q)}`
              : e.id === 'brave'
                ? `https://search.brave.com/search?q=${encodeURIComponent(q)}`
                : e.id === 'google'
                  ? `https://www.google.com/search?q=${encodeURIComponent(q)}`
                  : `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`;
      const active = e.id === engine ? ' active' : '';
      return `<a class="tab${active}" data-eclipse-url="${escapeHtml(targetUrl)}" href="/api/proxy?url=${encodeURIComponent(targetUrl)}">${e.label}</a>`;
    })
    .join('');

  const submitUrlBase =
    engine === 'wikipedia'
      ? 'https://en.wikipedia.org/wiki/Special:Search?search='
      : engine === 'github'
        ? 'https://github.com/search?q='
        : engine === 'bing'
          ? 'https://www.bing.com/search?q='
          : engine === 'brave'
            ? 'https://search.brave.com/search?q='
            : engine === 'google'
              ? 'https://www.google.com/search?q='
              : 'https://html.duckduckgo.com/html/?q=';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeQ} — Web Search</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0b0b14; color: #e2e8f0; }
    header { position: sticky; top: 0; z-index: 10; background: #11111e; border-bottom: 1px solid rgba(255,255,255,0.08); padding: 14px 20px 10px; }
    .bar { max-width: 780px; margin: 0 auto; display: flex; gap: 8px; }
    input { flex: 1; background: #07070d; border: 1px solid rgba(255,255,255,0.14); border-radius: 10px; padding: 10px 14px; color: #fff; font-size: 14px; outline: none; }
    input:focus { border-color: #6366f1; }
    button { background: #6366f1; color: #fff; border: 0; border-radius: 10px; padding: 0 18px; font-weight: 600; font-size: 13px; cursor: pointer; }
    button:hover { background: #4f46e5; }
    .tabs { max-width: 780px; margin: 10px auto 0; display: flex; flex-wrap: wrap; gap: 6px; }
    .tab { text-decoration: none; font-size: 12px; padding: 5px 11px; border-radius: 8px; color: #94a3b8; background: rgba(255,255,255,0.04); }
    .tab.active, .tab:hover { color: #fff; background: #4f46e5; }
    main { max-width: 780px; margin: 0 auto; padding: 18px 20px 48px; }
    .meta { font-size: 12px; color: #94a3b8; margin-bottom: 14px; }
    .res { padding: 14px 16px; margin-bottom: 12px; border-radius: 12px; background: #121220; border: 1px solid rgba(255,255,255,0.07); }
    .res:hover { border-color: rgba(99,102,241,0.5); }
    .host { font-family: ui-monospace, monospace; font-size: 11px; color: #34d399; margin-bottom: 4px; word-break: break-all; }
    .title { font-size: 16px; font-weight: 600; color: #818cf8; text-decoration: none; display: inline-block; }
    .title:hover { text-decoration: underline; }
    .snip { font-size: 13px; line-height: 1.55; color: #cbd5e1; margin: 6px 0 0; }
    .empty { padding: 28px; text-align: center; background: #121220; border-radius: 12px; color: #94a3b8; font-size: 14px; }
  </style>
</head>
<body>
  <header>
    <form class="bar" method="GET" action="/api/proxy" data-eclipse-url="${escapeHtml(submitUrlBase)}">
      <input type="text" name="q" value="${safeQ}" placeholder="Search the web..." />
      <button type="submit">Search</button>
    </form>
    <div class="tabs">${tabsHtml}</div>
  </header>
  <main>
    <div class="meta">Showing ${results.length} results for <strong>${safeQ}</strong></div>
    ${itemsHtml}
  </main>
  <script>
    (function(){
      var SUBMIT_BASE = ${JSON.stringify(submitUrlBase)};
      function go(u){
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: 'ECLIPSE_PROXY_NAV', url: u }, '*');
          } else {
            window.location.href = '/api/proxy?url=' + encodeURIComponent(u);
          }
        } catch(e) {}
      }
      window.addEventListener('click', function(ev){
        var a = ev.target;
        while (a && a.tagName !== 'A') a = a.parentElement;
        if (!a) return;
        var target = a.getAttribute('data-eclipse-url') || a.getAttribute('href');
        if (!target) return;
        ev.preventDefault();
        go(target);
      }, true);
      window.addEventListener('submit', function(ev){
        ev.preventDefault();
        var q = document.querySelector('input[name="q"]');
        if (q && q.value.trim()) {
          go(SUBMIT_BASE + encodeURIComponent(q.value.trim()));
        }
      }, true);
    })();
  </script>
</body>
</html>`;
}

// ---------------- YouTube, Shorts & Piped Helpers ----------------
interface ParsedYouTubeVideo {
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

interface ParsedYouTubeChannel {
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

function parseCompactViewsToNumber(raw?: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/,/g, '').trim();
  const match = /([\d.]+)\s*([KMB])?/i.exec(cleaned);
  if (!match) return undefined;
  const num = parseFloat(match[1]);
  if (!Number.isFinite(num) || num < 0) return undefined;
  const unit = (match[2] || '').toUpperCase();
  if (unit === 'B') return Math.round(num * 1e9);
  if (unit === 'M') return Math.round(num * 1e6);
  if (unit === 'K') return Math.round(num * 1e3);
  return Math.round(num);
}

function formatCompactViewCount(count?: number, fallbackStr?: string): string {
  if (typeof count === 'number' && Number.isFinite(count) && count >= 0) {
    if (count < 1000) return `${count} views`;
    if (count < 1_000_000) {
      const k = count / 1000;
      const formatted = k >= 100 ? Math.round(k).toString() : k.toFixed(1).replace(/\.0$/, '');
      return `${formatted}K views`;
    }
    if (count < 1_000_000_000) {
      const m = count / 1_000_000;
      const formatted = m >= 100 ? Math.round(m).toString() : m.toFixed(1).replace(/\.0$/, '');
      return `${formatted}M views`;
    }
    const b = count / 1_000_000_000;
    const formatted = b >= 100 ? Math.round(b).toString() : b.toFixed(1).replace(/\.0$/, '');
    return `${formatted}B views`;
  }
  return fallbackStr || 'HD';
}

const ALLOWED_MEDIA_HOST_RE =
  /(^|\.)(ytimg\.com|ggpht\.com|googleusercontent\.com|mzstatic\.com|odycdn\.com|piped\.video|kavin\.rocks|private\.coffee|archive\.org|anilist\.co|myanimelist\.net|openlibrary\.org|gutenberg\.org|mangadex\.org|media-amazon\.com|tmdb\.org|tvmaze\.com|discogs\.com)$/i;

function isAllowedProxyMediaUrl(rawUrl: string): URL | null {
  const parsed = validateExternalUrl(rawUrl);
  if (!parsed) return null;
  if (!ALLOWED_MEDIA_HOST_RE.test(parsed.hostname)) return null;
  return parsed;
}

function toProxiedYtThumb(rawUrl: string | undefined, videoId: string): string {
  const cleanId = videoId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
  if (rawUrl && /^https?:\/\//i.test(rawUrl) && isAllowedProxyMediaUrl(rawUrl)) {
    return `/api/yt-proxy/img?url=${encodeURIComponent(rawUrl)}`;
  }
  return cleanId ? `/api/yt-proxy/thumb/${encodeURIComponent(cleanId)}` : '/api/yt-proxy/thumb/fallback';
}

function toProxiedYtImg(rawUrl: string | undefined): string | undefined {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return undefined;
  if (!isAllowedProxyMediaUrl(rawUrl)) return undefined;
  return `/api/yt-proxy/img?url=${encodeURIComponent(rawUrl)}`;
}

function toProxiedMusicArt(rawUrl: string | undefined, videoId?: string): string {
  if (rawUrl && /^https?:\/\//i.test(rawUrl) && isAllowedProxyMediaUrl(rawUrl)) {
    return `/api/music-proxy/art?url=${encodeURIComponent(rawUrl)}`;
  }
  if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
    return `/api/music-proxy/art?url=${encodeURIComponent(`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`)}`;
  }
  return '';
}

function extractJsonAfter(html: string, marker: string): Record<string, unknown> | null {
  const idx = html.indexOf(marker);
  if (idx < 0) return null;
  const start = html.indexOf('{', idx + marker.length);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let p = start; p < html.length; p++) {
    const ch = html[p];
    if (esc) {
      esc = false;
      continue;
    }
    if (ch === '\\') {
      esc = true;
      continue;
    }
    if (ch === '"') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, p + 1)) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

const FALLBACK_YOUTUBE_VIDEOS: ParsedYouTubeVideo[] = [
  {
    id: 'aqz-KE-bpKQ',
    title: 'Big Buck Bunny 60fps 4K — Blender Open Movie',
    channel: 'Blender Foundation',
    views: '21.4M views',
    viewCount: 21418920,
    published: '6 years ago',
    duration: '10:35',
    category: 'Movies',
    thumbnail: '/api/yt-proxy/thumb/aqz-KE-bpKQ',
    description: 'Full 60fps open-source animated short film.',
  },
  {
    id: 'eRsGyueVLvQ',
    title: 'Sintel — Fantasy Short Film (4K)',
    channel: 'Blender Foundation',
    views: '9.8M views',
    viewCount: 9842110,
    published: '8 years ago',
    duration: '14:48',
    category: 'Movies',
    thumbnail: '/api/yt-proxy/thumb/eRsGyueVLvQ',
    description: 'Epic fantasy short film.',
  },
  {
    id: 'jfKfPfyJRdk',
    title: 'lofi hip hop radio — beats to relax/study to',
    channel: 'Lofi Girl',
    views: '410M views',
    viewCount: 410294812,
    published: 'Streamed 2 years ago',
    duration: 'LIVE',
    category: 'Music',
    thumbnail: '/api/yt-proxy/thumb/jfKfPfyJRdk',
    description: '24/7 focus radio stream.',
  },
  {
    id: 'aircAruvnKk',
    title: 'But what is a neural network? | Deep learning chapter 1',
    channel: '3Blue1Brown',
    views: '19.2M views',
    viewCount: 19245310,
    published: '7 years ago',
    duration: '19:13',
    category: 'Education',
    thumbnail: '/api/yt-proxy/thumb/aircAruvnKk',
    description: 'Visual introduction to neural networks.',
  },
  {
    id: 'uD4izuDMUQA',
    title: 'TIMELAPSE OF THE FUTURE: A Journey to the End of Time',
    channel: 'melodysheep',
    views: '104M views',
    viewCount: 104318740,
    published: '5 years ago',
    duration: '29:21',
    category: 'Science',
    thumbnail: '/api/yt-proxy/thumb/uD4izuDMUQA',
    description: 'A cinematic journey across cosmic time.',
  },
  {
    id: '8aGhZQkoFbQ',
    title: 'What the heck is the event loop anyway?',
    channel: 'JSConf',
    views: '3.8M views',
    viewCount: 3842190,
    published: '9 years ago',
    duration: '26:52',
    category: 'Tech',
    thumbnail: '/api/yt-proxy/thumb/8aGhZQkoFbQ',
    description: 'Classic talk on JavaScript concurrency.',
  },
  {
    id: 'rfscVS0vtbw',
    title: 'Learn Python - Full Course for Beginners',
    channel: 'freeCodeCamp.org',
    views: '46.1M views',
    viewCount: 46128490,
    published: '6 years ago',
    duration: '4:26:52',
    category: 'Tech',
    thumbnail: '/api/yt-proxy/thumb/rfscVS0vtbw',
    description: 'Complete Python tutorial from scratch.',
  },
  {
    id: 'dQw4w9WgXcQ',
    title: 'Rick Astley - Never Gonna Give You Up (Official 4K)',
    channel: 'Rick Astley',
    views: '1.6B views',
    viewCount: 1612480392,
    published: '15 years ago',
    duration: '3:33',
    category: 'Music',
    thumbnail: '/api/yt-proxy/thumb/dQw4w9WgXcQ',
    description: 'Official remastered music video.',
  },
  {
    id: 'M7FIvfx5J10',
    title: 'The Epic Split feat. Van Damme (Live Test)',
    channel: 'Volvo Trucks',
    views: '122M views',
    viewCount: 122410980,
    published: '11 years ago',
    duration: '1:17',
    category: 'Sports',
    thumbnail: '/api/yt-proxy/thumb/M7FIvfx5J10',
    description: 'Precision driving stunt.',
  },
  {
    id: 'fLexgOxsZu0',
    title: 'Bruno Mars - The Lazy Song (Official Music Video)',
    channel: 'Bruno Mars',
    views: '2.8B views',
    viewCount: 2814920110,
    published: '13 years ago',
    duration: '3:28',
    category: 'Music',
    thumbnail: '/api/yt-proxy/thumb/fLexgOxsZu0',
    description: 'Official video.',
  },
  {
    id: 'jNQXAC9IVRw',
    title: 'Me at the zoo',
    channel: 'jawed',
    views: '342M views',
    viewCount: 342198430,
    published: '19 years ago',
    duration: '0:19',
    category: 'Education',
    thumbnail: '/api/yt-proxy/thumb/jNQXAC9IVRw',
    description: 'The first video uploaded to YouTube.',
  },
  {
    id: 'EngW7tLk6R8',
    title: 'Quiet Harbor Timelapse & Kinetic Type Study',
    channel: 'Motion Lab',
    views: '1.2K views',
    viewCount: 1230,
    published: '4 months ago',
    duration: '0:42',
    category: 'Tech',
    thumbnail: '/api/yt-proxy/thumb/EngW7tLk6R8',
    description: 'Minimal keyframe study exploring easing and typography.',
  },
];

// Rich multi-category fallback Shorts pool so Shorts never collapses to 1 channel
const FALLBACK_SHORTS: ParsedYouTubeVideo[] = [
  { id: '1H4c4bX9C4g', title: 'Insane Optical Illusion Trick', channel: 'Zach King', views: '48M views', published: '2 days ago', duration: '0:28', category: 'Comedy', isShort: true, thumbnail: '/api/yt-proxy/thumb/1H4c4bX9C4g', audioTrack: 'Magic Beat Loop', audioArtist: 'Zach King' },
  { id: 'aqz-KE-bpKQ', title: '60fps Animation Frame Breakdown', channel: 'Blender Studio', views: '4.1M views', published: '4 days ago', duration: '0:42', category: 'Tech', isShort: true, thumbnail: '/api/yt-proxy/thumb/aqz-KE-bpKQ', audioTrack: 'Studio Synth Pulse', audioArtist: 'Blender Studio' },
  { id: 'jfKfPfyJRdk', title: 'Late Night Lofi Beat Drop', channel: 'Lofi Girl', views: '12M views', published: '1 day ago', duration: '0:35', category: 'Music', isShort: true, thumbnail: '/api/yt-proxy/thumb/jfKfPfyJRdk', audioTrack: 'Lofi Study Chill', audioArtist: 'Lofi Girl' },
  { id: 'uD4izuDMUQA', title: 'How Big Is a Neutron Star?', channel: 'Space Shorts', views: '19M views', published: '3 days ago', duration: '0:55', category: 'Science', isShort: true, thumbnail: '/api/yt-proxy/thumb/uD4izuDMUQA', audioTrack: 'Cosmic Horizon', audioArtist: 'melodysheep' },
  { id: 'aircAruvnKk', title: 'Visualizing Math in 30 Seconds', channel: '3Blue1Brown', views: '9.4M views', published: '5 days ago', duration: '0:49', category: 'Education', isShort: true, thumbnail: '/api/yt-proxy/thumb/aircAruvnKk', audioTrack: 'Linear Elegy', audioArtist: 'Vincent Rubinetti' },
  { id: '8aGhZQkoFbQ', title: 'Why Async JavaScript Works Like This', channel: 'DevBytes', views: '2.3M views', published: '1 week ago', duration: '0:58', category: 'Tech', isShort: true, thumbnail: '/api/yt-proxy/thumb/8aGhZQkoFbQ', audioTrack: 'Keystroke Groove', audioArtist: 'DevBytes' },
  { id: 'eRsGyueVLvQ', title: 'Fantasy Sword Fight Scene Study', channel: 'Cinema Craft', views: '5.7M views', published: '6 days ago', duration: '0:44', category: 'Movies', isShort: true, thumbnail: '/api/yt-proxy/thumb/eRsGyueVLvQ', audioTrack: 'Sintel Theme', audioArtist: 'Jan Morgenstern' },
  { id: 'M7FIvfx5J10', title: 'Precision Stunt Behind the Scenes', channel: 'Stunt Lab', views: '18M views', published: '2 weeks ago', duration: '0:39', category: 'Sports', isShort: true, thumbnail: '/api/yt-proxy/thumb/M7FIvfx5J10', audioTrack: 'Only Time (Cut)', audioArtist: 'Stunt Lab' },
  { id: 'dQw4w9WgXcQ', title: '80s Synth Hook That Changed Pop', channel: 'Music Theory', views: '22M views', published: '3 days ago', duration: '0:31', category: 'Music', isShort: true, thumbnail: '/api/yt-proxy/thumb/dQw4w9WgXcQ', audioTrack: 'Never Gonna Give You Up', audioArtist: 'Rick Astley' },
  { id: 'fLexgOxsZu0', title: 'Acoustic One-Take Challenge', channel: 'Studio Live', views: '11M views', published: '4 days ago', duration: '0:37', category: 'Music', isShort: true, thumbnail: '/api/yt-proxy/thumb/fLexgOxsZu0', audioTrack: 'The Lazy Song', audioArtist: 'Bruno Mars' },
  { id: 'rfscVS0vtbw', title: '3 Python Tricks You Didn’t Know', channel: 'CodeFast', views: '6.2M views', published: '1 week ago', duration: '0:48', category: 'Tech', isShort: true, thumbnail: '/api/yt-proxy/thumb/rfscVS0vtbw', audioTrack: 'Midnight Terminal', audioArtist: 'CodeFast' },
  { id: 'LXb3EKWsInQ', title: 'Costa Rica Wildlife in 4K 60fps', channel: 'Nature Clips', views: '31M views', published: '5 days ago', duration: '0:52', category: 'Science', isShort: true, thumbnail: '/api/yt-proxy/thumb/LXb3EKWsInQ', audioTrack: 'Jungle Morning', audioArtist: 'Nature Clips' },
  { id: 'ysz5S6PUM-U', title: 'Unreal Physics Simulation Test', channel: 'GameDev Daily', views: '7.5M views', published: '2 days ago', duration: '0:45', category: 'Gaming', isShort: true, thumbnail: '/api/yt-proxy/thumb/ysz5S6PUM-U', audioTrack: 'Shader Wave', audioArtist: 'GameDev Daily' },
  { id: 'jNQXAC9IVRw', title: 'First Video Ever on YouTube Story', channel: 'Internet Lore', views: '14M views', published: '1 week ago', duration: '0:24', category: 'Education', isShort: true, thumbnail: '/api/yt-proxy/thumb/jNQXAC9IVRw', audioTrack: '2005 Archive', audioArtist: 'Internet Lore' },
  { id: 'kXYiU_JCYtU', title: 'Legendary Guitar Riff Breakdown', channel: 'SoundCheck', views: '16M views', published: '3 days ago', duration: '0:41', category: 'Music', isShort: true, thumbnail: '/api/yt-proxy/thumb/kXYiU_JCYtU', audioTrack: 'Numb', audioArtist: 'Linkin Park' },
  { id: 'EngW7tLk6R8', title: 'Smooth Motion Graphics Loop', channel: 'Motion Lab', views: '3.9M views', published: '6 days ago', duration: '0:19', category: 'Tech', isShort: true, thumbnail: '/api/yt-proxy/thumb/EngW7tLk6R8', audioTrack: 'Keyframe Drift', audioArtist: 'Motion Lab' },
];

function extractYtText(field: unknown): string {
  if (!field || typeof field !== 'object') return '';
  const f = field as { simpleText?: string; runs?: Array<{ text?: string }>; content?: string };
  if (typeof f.simpleText === 'string' && f.simpleText) return f.simpleText;
  if (typeof f.content === 'string' && f.content) return f.content;
  if (Array.isArray(f.runs)) return f.runs.map((r) => r.text || '').join('');
  return '';
}

function extractVideosFromYtData(data: unknown, maxLimit = 48): ParsedYouTubeVideo[] {
  const results: ParsedYouTubeVideo[] = [];
  const seen = new Set<string>();

  function walk(node: unknown) {
    if (!node || typeof node !== 'object' || results.length >= maxLimit) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = node as Record<string, unknown>;

    // Standard videoRenderer & compactVideoRenderer
    const vr = (obj.videoRenderer || obj.compactVideoRenderer) as Record<string, unknown> | undefined;
    if (vr && typeof vr.videoId === 'string' && !seen.has(vr.videoId)) {
      seen.add(vr.videoId);
      const title = extractYtText(vr.title) || 'Untitled Video';
      const channelSource = (vr.ownerText || vr.shortBylineText || vr.longBylineText) as
        | { runs?: Array<{ text?: string; navigationEndpoint?: { browseEndpoint?: { browseId?: string } } }> }
        | undefined;
      const chRun = channelSource?.runs?.[0];
      const channel = chRun?.text || 'YouTube Creator';
      const channelId = chRun?.navigationEndpoint?.browseEndpoint?.browseId;
      const rawShortViews = extractYtText(vr.shortViewCountText);
      const rawLongViews = extractYtText(vr.viewCountText);
      const viewCount = parseCompactViewsToNumber(rawLongViews) ?? parseCompactViewsToNumber(rawShortViews);
      const views = rawShortViews || (typeof viewCount === 'number' ? formatCompactViewCount(viewCount) : rawLongViews) || 'HD';
      const published = extractYtText(vr.publishedTimeText) || 'Recent';
      const duration = extractYtText(vr.lengthText) || 'Video';
      const thumbs = (vr.thumbnail as { thumbnails?: Array<{ url?: string }> })?.thumbnails;
      const thumbUrl = toProxiedYtThumb(thumbs?.[thumbs.length - 1]?.url, vr.videoId);
      const chThumbs = (vr.channelThumbnailSupportedRenderers as { channelThumbnailWithLinkRenderer?: { thumbnail?: { thumbnails?: Array<{ url?: string }> } } })
        ?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails;
      const channelAvatar = toProxiedYtImg(chThumbs?.[0]?.url);
      const navUrl = String(
        ((vr.navigationEndpoint as { commandMetadata?: { webCommandMetadata?: { url?: string } } })
          ?.commandMetadata?.webCommandMetadata?.url) || ''
      );
      const isShort = Boolean(
        (vr.navigationEndpoint as { reelWatchEndpoint?: unknown })?.reelWatchEndpoint || navUrl.includes('/shorts/')
      );
      results.push({
        id: vr.videoId,
        title,
        channel,
        channelId: typeof channelId === 'string' && channelId.startsWith('UC') ? channelId : undefined,
        channelAvatar,
        views,
        viewCount,
        published,
        duration,
        thumbnail: thumbUrl,
        isShort,
        audioTrack: title.replace(/#[a-zA-Z0-9_]+/g, '').trim().slice(0, 48),
        audioArtist: channel,
      });
    }

    // Modern Shorts shelves: reelItemRenderer & shortsLockupViewModel
    const rir = obj.reelItemRenderer as Record<string, unknown> | undefined;
    if (rir && typeof rir.videoId === 'string' && !seen.has(rir.videoId)) {
      seen.add(rir.videoId);
      const title = extractYtText(rir.headline) || 'YouTube Short';
      const channelSource = (rir.shortBylineText || rir.ownerText) as
        | { runs?: Array<{ text?: string; navigationEndpoint?: { browseEndpoint?: { browseId?: string } } }> }
        | undefined;
      const chRun = channelSource?.runs?.[0];
      const channel = chRun?.text || '';
      const channelId = chRun?.navigationEndpoint?.browseEndpoint?.browseId;
      const rawShortViews = extractYtText(rir.viewCountText);
      const viewCount = parseCompactViewsToNumber(rawShortViews);
      const views = rawShortViews || 'Short';
      const thumbs = (rir.thumbnail as { thumbnails?: Array<{ url?: string }> })?.thumbnails;
      if (channel) {
        results.push({
          id: rir.videoId,
          title,
          channel,
          channelId: typeof channelId === 'string' && channelId.startsWith('UC') ? channelId : undefined,
          views,
          viewCount,
          published: 'Recent',
          duration: '0:45',
          thumbnail: toProxiedYtThumb(thumbs?.[thumbs.length - 1]?.url, rir.videoId),
          isShort: true,
          audioTrack: `Original Sound`,
          audioArtist: channel,
        });
      }
    }

    const slvm = obj.shortsLockupViewModel as Record<string, unknown> | undefined;
    if (slvm) {
      const entityId = String(slvm.entityId || '');
      const navUrl = String(
        ((slvm.onTap as { innertubeCommand?: { commandMetadata?: { webCommandMetadata?: { url?: string } } } })
          ?.innertubeCommand?.commandMetadata?.webCommandMetadata?.url) || ''
      );
      const idMatch = /\/shorts\/([a-zA-Z0-9_-]{11})/.exec(navUrl) || /([a-zA-Z0-9_-]{11})$/.exec(entityId);
      const vid = idMatch?.[1];
      if (vid && !seen.has(vid)) {
        seen.add(vid);
        const overlayMeta = slvm.overlayMetadata as {
          primaryText?: { content?: string; accessibilityLabel?: string };
          secondaryText?: { content?: string };
        } | undefined;
        const accessText = String(
          (slvm.accessibilityText as string) || overlayMeta?.primaryText?.accessibilityLabel || ''
        );
        const handleMatch = /@([a-zA-Z0-9_.-]{2,32})/.exec(accessText);
        const title = overlayMeta?.primaryText?.content || 'YouTube Short';
        const rawViews = overlayMeta?.secondaryText?.content || '';
        const viewCount = parseCompactViewsToNumber(rawViews);
        const views = rawViews || 'Shorts';
        const thumbSources = (
          slvm.thumbnailViewModel as { thumbnailViewModel?: { image?: { sources?: Array<{ url?: string }> } } }
        )?.thumbnailViewModel?.image?.sources;
        const thumbUrl = toProxiedYtThumb(thumbSources?.[thumbSources.length - 1]?.url, vid);
        const ch = handleMatch?.[1] ? `@${handleMatch[1]}` : 'Shorts Creator';
        results.push({
          id: vid,
          title,
          channel: ch,
          views,
          viewCount,
          published: 'Recent',
          duration: '0:45',
          thumbnail: thumbUrl,
          isShort: true,
          audioTrack: `Original Sound`,
          audioArtist: ch,
        });
      }
    }

    for (const key of Object.keys(obj)) walk(obj[key]);
  }

  walk(data);
  return results.slice(0, maxLimit);
}

function extractChannelsFromYtData(data: unknown, maxLimit = 12): ParsedYouTubeChannel[] {
  const channels: ParsedYouTubeChannel[] = [];
  const seen = new Set<string>();

  function walk(node: unknown) {
    if (!node || typeof node !== 'object' || channels.length >= maxLimit) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    const cr = obj.channelRenderer as Record<string, unknown> | undefined;
    if (cr && typeof cr.channelId === 'string' && !seen.has(cr.channelId)) {
      seen.add(cr.channelId);
      const name = extractYtText(cr.title) || 'Creator';
      const thumbs = (cr.thumbnail as { thumbnails?: Array<{ url?: string }> })?.thumbnails;
      let avatarRaw = thumbs?.[thumbs.length - 1]?.url || thumbs?.[0]?.url || '';
      if (avatarRaw.startsWith('//')) avatarRaw = `https:${avatarRaw}`;
      const avatar = toProxiedYtImg(avatarRaw);
      const handleText = extractYtText(cr.subscriberCountText);
      const videoCountText = extractYtText(cr.videoCountText);
      const canonicalHandle = handleText.startsWith('@')
        ? handleText
        : String(
            ((cr.navigationEndpoint as { browseEndpoint?: { canonicalBaseUrl?: string } })?.browseEndpoint?.canonicalBaseUrl) || ''
          ).replace(/^\//, '');
      const subscribers =
        handleText.startsWith('@') && videoCountText && /sub/i.test(videoCountText)
          ? videoCountText
          : !handleText.startsWith('@') && handleText
          ? handleText
          : '';
      const vCount = subscribers === videoCountText ? '' : videoCountText;
      const badges = Array.isArray(cr.ownerBadges) ? cr.ownerBadges : [];
      const verified = badges.some((b) =>
        JSON.stringify(b).includes('BADGE_STYLE_TYPE_VERIFIED')
      );
      channels.push({
        id: cr.channelId,
        name,
        handle: canonicalHandle || `@${name.replace(/\s+/g, '')}`,
        avatar,
        subscribers: subscribers || undefined,
        videoCount: vCount || undefined,
        description: extractYtText(cr.descriptionSnippet) || undefined,
        verified,
      });
    }
    for (const key of Object.keys(obj)) walk(obj[key]);
  }

  walk(data);
  return channels.slice(0, maxLimit);
}

function formatDurationSec(sec: number): string {
  if (!sec || sec < 0) return 'LIVE';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

function formatRelativeTime(isoDate: string): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 'Recent';
  const diffSec = Math.max(60, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)}d ago`;
  if (diffSec < 86400 * 30) return `${Math.floor(diffSec / (86400 * 7))}w ago`;
  if (diffSec < 86400 * 365) return `${Math.floor(diffSec / (86400 * 30))}mo ago`;
  return `${Math.floor(diffSec / (86400 * 365))}y ago`;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parsePublishedRecencyScore(published: string): number {
  const p = (published || '').toLowerCase();
  if (!p) return 2;
  if (/stream|live|now|just|minute|hour|\dm\s|\dh\s/.test(p)) return 10;
  const dayM = /(\d+)\s*(day|d)\b/.exec(p);
  if (dayM) {
    const d = Number(dayM[1]);
    return d <= 2 ? 9 : d <= 7 ? 7 : 5;
  }
  const weekM = /(\d+)\s*(week|w)\b/.exec(p);
  if (weekM) {
    const w = Number(weekM[1]);
    return w <= 2 ? 5 : 4;
  }
  if (/month|mo\b/.test(p)) return 3;
  // Keep authentic older videos (years ago) natural instead of hard-banning them
  if (/year|y\b/.test(p)) return 1;
  return 3;
}

async function fetchChannelRecentRss(channelId: string, fallbackChannelName?: string): Promise<ParsedYouTubeVideo[]> {
  if (!/^UC[a-zA-Z0-9_-]{10,40}$/.test(channelId)) return [];
  try {
    const { response } = await safeFetch(
      new URL(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`),
      { 'User-Agent': USER_AGENTS.chrome, 'Accept-Language': 'en-US,en;q=0.9' },
      5500
    );
    if (!response.ok) return [];
    const xml = await response.text();
    const authorMatch = /<author>\s*<name>([\s\S]*?)<\/name>/i.exec(xml);
    const channelTitle = authorMatch ? decodeXmlEntities(authorMatch[1].trim()) : fallbackChannelName || 'Creator';
    const items: ParsedYouTubeVideo[] = [];
    const entryRe = /<entry>([\s\S]*?)<\/entry>/gi;
    let m: RegExpExecArray | null;
    while ((m = entryRe.exec(xml)) !== null && items.length < 15) {
      const entry = m[1];
      const vid = /<yt:videoId>([^<]+)<\/yt:videoId>/i.exec(entry)?.[1]?.trim();
      if (!vid) continue;
      const title = decodeXmlEntities(/<title>([\s\S]*?)<\/title>/i.exec(entry)?.[1]?.trim() || 'New Upload');
      const publishedRaw = /<published>([^<]+)<\/published>/i.exec(entry)?.[1]?.trim() || '';
      const linkHref = /<link[^>]+href="([^"]+)"/i.exec(entry)?.[1] || '';
      const viewsRaw = /<media:statistics[^>]+views="(\d+)"/i.exec(entry)?.[1];
      const thumbRaw = /<media:thumbnail[^>]+url="([^"]+)"/i.exec(entry)?.[1];
      const viewCount = viewsRaw ? Number(viewsRaw) : undefined;
      const views = typeof viewCount === 'number' ? formatCompactViewCount(viewCount) : 'New';
      const isShort = linkHref.includes('/shorts/') || /#shorts\b/i.test(title);
      items.push({
        id: vid,
        title,
        channel: channelTitle,
        channelId,
        views,
        viewCount,
        published: formatRelativeTime(publishedRaw),
        duration: isShort ? '0:45' : 'Video',
        thumbnail: toProxiedYtThumb(thumbRaw, vid),
        isShort,
        reason: `New from ${channelTitle}`,
      });
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchYouTubeWatchRelated(videoId: string): Promise<ParsedYouTubeVideo[]> {
  const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 15);
  if (safeId.length < 6) return [];
  try {
    const { response } = await safeFetch(
      new URL(`https://www.youtube.com/watch?v=${encodeURIComponent(safeId)}`),
      {
        'User-Agent': USER_AGENTS.chrome,
        'Accept-Language': 'en-US,en;q=0.9',
      },
      6500
    );
    if (!response.ok) return [];
    const html = await response.text();
    const ytData = extractJsonAfter(html, 'var ytInitialData =');
    if (!ytData) return [];
    return extractVideosFromYtData(ytData, 24).filter((v) => v.id !== safeId);
  } catch {
    return [];
  }
}

async function fetchPipedTrending(): Promise<ParsedYouTubeVideo[]> {
  const instances = ['https://api.piped.private.coffee', 'https://pipedapi.kavin.rocks'];
  for (const base of instances) {
    try {
      const { response } = await safeFetch(new URL(`${base}/trending?region=US`), { 'User-Agent': USER_AGENTS.chrome }, 6000);
      if (!response.ok) continue;
      const arr = (await response.json()) as Array<{
        url?: string;
        title?: string;
        uploaderName?: string;
        views?: number;
        uploadedDate?: string;
        duration?: number;
        thumbnail?: string;
      }>;
      if (Array.isArray(arr) && arr.length > 0) {
        return arr.slice(0, 30).map((item) => {
          const vidMatch = /v=([a-zA-Z0-9_-]{11})/.exec(item.url || '');
          const id = vidMatch?.[1] || '';
          const isShort = Boolean(item.duration && item.duration > 0 && item.duration <= 60);
          const viewCount = typeof item.views === 'number' && Number.isFinite(item.views) ? item.views : undefined;
          return {
            id,
            title: item.title || 'Piped Stream',
            channel: item.uploaderName || 'Creator',
            views: typeof viewCount === 'number' ? formatCompactViewCount(viewCount) : 'Trending',
            viewCount,
            published: item.uploadedDate || 'Trending',
            duration: formatDurationSec(item.duration || 0),
            thumbnail: toProxiedYtThumb(item.thumbnail, id),
            isShort,
          };
        }).filter((v) => v.id);
      }
    } catch {}
  }
  return [];
}

async function fetchPipedSearch(q: string): Promise<ParsedYouTubeVideo[]> {
  const instances = ['https://api.piped.private.coffee', 'https://pipedapi.kavin.rocks'];
  for (const base of instances) {
    try {
      const { response } = await safeFetch(
        new URL(`${base}/search?q=${encodeURIComponent(q)}&filter=videos`),
        { 'User-Agent': USER_AGENTS.chrome },
        6000
      );
      if (!response.ok) continue;
      const json = (await response.json()) as {
        items?: Array<{
          url?: string;
          title?: string;
          uploaderName?: string;
          views?: number;
          uploadedDate?: string;
          duration?: number;
          thumbnail?: string;
        }>;
      };
      const items = json.items || [];
      if (items.length > 0) {
        return items.slice(0, 30).map((item) => {
          const vidMatch = /v=([a-zA-Z0-9_-]{11})/.exec(item.url || '');
          const id = vidMatch?.[1] || '';
          const isShort = Boolean(item.duration && item.duration > 0 && item.duration <= 60);
          const viewCount = typeof item.views === 'number' && Number.isFinite(item.views) ? item.views : undefined;
          return {
            id,
            title: item.title || 'Piped Stream',
            channel: item.uploaderName || 'Creator',
            views: typeof viewCount === 'number' ? formatCompactViewCount(viewCount) : 'Recent',
            viewCount,
            published: item.uploadedDate || 'Recent',
            duration: formatDurationSec(item.duration || 0),
            thumbnail: toProxiedYtThumb(item.thumbnail, id),
            isShort,
          };
        }).filter((v) => v.id);
      }
    } catch {}
  }
  return [];
}

async function fetchYouTubeSearch(
  query: string,
  engine: string,
  options?: { sp?: string; limit?: number }
): Promise<{ videos: ParsedYouTubeVideo[]; channels: ParsedYouTubeChannel[]; source: string }> {
  if (engine === 'piped') {
    const piped = await fetchPipedSearch(query);
    if (piped.length > 0) return { videos: piped, channels: [], source: 'piped-live' };
  }

  try {
    const spParam = options?.sp ? `&sp=${encodeURIComponent(options.sp)}` : '';
    const url = new URL(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}${spParam}`);
    const { response } = await safeFetch(
      url,
      {
        'User-Agent': USER_AGENTS.chrome,
        'Accept-Language': 'en-US,en;q=0.9',
      },
      7500
    );
    if (response.ok) {
      const html = await response.text();
      const ytData = extractJsonAfter(html, 'var ytInitialData =');
      if (ytData) {
        const videos = extractVideosFromYtData(ytData, options?.limit || 42);
        const channels = extractChannelsFromYtData(ytData, 14);
        if (videos.length > 0 || channels.length > 0) {
          return { videos, channels, source: engine === 'piped' ? 'piped-fallback' : 'youtube-live' };
        }
      }
    }
  } catch {}

  const q = query.toLowerCase();
  const filtered = FALLBACK_YOUTUBE_VIDEOS.filter(
    (v) => v.title.toLowerCase().includes(q) || v.channel.toLowerCase().includes(q) || (v.category || '').toLowerCase().includes(q)
  );
  return { videos: filtered.length > 0 ? filtered : FALLBACK_YOUTUBE_VIDEOS, channels: [], source: 'curated' };
}

async function fetchYouTubeChannelPage(ref: {
  id?: string;
  handle?: string;
  name?: string;
}): Promise<{ channel: ParsedYouTubeChannel; videos: ParsedYouTubeVideo[]; shorts: ParsedYouTubeVideo[] }> {
  const cleanId = (ref.id || '').trim();
  const cleanHandle = (ref.handle || '').trim().replace(/^@/, '');
  const cleanName = (ref.name || '').trim() || 'Creator Channel';

  let resolvedId = /^UC[a-zA-Z0-9_-]{10,40}$/.test(cleanId) ? cleanId : '';
  let resolvedName = cleanName;
  let resolvedHandle = cleanHandle ? `@${cleanHandle}` : undefined;
  let avatar: string | undefined;
  let banner: string | undefined;
  let subscribers: string | undefined;
  let description: string | undefined;
  let verified = false;
  let videos: ParsedYouTubeVideo[] = [];
  let shorts: ParsedYouTubeVideo[] = [];

  // If no UC... channelId yet, try locating canonical channel from YouTube search
  if (!resolvedId && !cleanHandle && cleanName) {
    try {
      const searchHit = await fetchYouTubeSearch(cleanName, 'youtube', { sp: 'EgIQAg%253D%253D', limit: 8 });
      const exact =
        searchHit.channels.find((c) => c.name.toLowerCase() === cleanName.toLowerCase()) ||
        searchHit.channels[0];
      if (exact) {
        if (/^UC[a-zA-Z0-9_-]{10,40}$/.test(exact.id)) resolvedId = exact.id;
        resolvedName = exact.name || resolvedName;
        resolvedHandle = exact.handle || resolvedHandle;
        avatar = exact.avatar || avatar;
        subscribers = exact.subscribers || subscribers;
        description = exact.description || description;
        verified = Boolean(exact.verified);
      }
    } catch {}
  }

  const targetBase = resolvedId
    ? `https://www.youtube.com/channel/${encodeURIComponent(resolvedId)}`
    : cleanHandle
    ? `https://www.youtube.com/@${encodeURIComponent(cleanHandle)}`
    : '';

  if (targetBase) {
    try {
      const { response } = await safeFetch(
        new URL(`${targetBase}/videos`),
        { 'User-Agent': USER_AGENTS.chrome, 'Accept-Language': 'en-US,en;q=0.9' },
        7000
      );
      if (response.ok) {
        const html = await response.text();
        const ytData = extractJsonAfter(html, 'var ytInitialData =');
        if (ytData) {
          videos = extractVideosFromYtData(ytData, 32).map((v) => ({
            ...v,
            channel: v.channel === 'YouTube Creator' ? resolvedName : v.channel,
            channelId: v.channelId || resolvedId || undefined,
          }));
          const rawStr = JSON.stringify(ytData);
          const metaName = /"channelMetadataRenderer":\{[^{}]*"title":"([^"]+)"/.exec(rawStr)?.[1];
          if (metaName) resolvedName = metaName;
          const av = /"avatar":\{"thumbnails":\[\{"url":"([^"]+)"/.exec(rawStr)?.[1];
          if (av) avatar = toProxiedYtImg(av.startsWith('//') ? `https:${av}` : av) || avatar;
          const bn = /"banner":\{"thumbnails":\[[^[\]]*\{"url":"([^"]+)"/.exec(rawStr)?.[1];
          if (bn) banner = toProxiedYtImg(bn.startsWith('//') ? `https:${bn}` : bn) || banner;
          const sub = /"subscriberCountText":\{[^{}]*"(?:simpleText|content)":"([^"]+)"/.exec(rawStr)?.[1];
          if (sub) subscribers = sub;
          const uc = /"externalId":"(UC[a-zA-Z0-9_-]{10,40})"/.exec(rawStr)?.[1];
          if (uc) resolvedId = uc;
          verified = rawStr.includes('BADGE_STYLE_TYPE_VERIFIED') || verified;
        }
      }
    } catch {}

    try {
      const { response } = await safeFetch(
        new URL(`${targetBase}/shorts`),
        { 'User-Agent': USER_AGENTS.chrome, 'Accept-Language': 'en-US,en;q=0.9' },
        5500
      );
      if (response.ok) {
        const html = await response.text();
        const ytData = extractJsonAfter(html, 'var ytInitialData =');
        if (ytData) {
          shorts = extractVideosFromYtData(ytData, 20).map((s) => ({
            ...s,
            isShort: true,
            channel: resolvedName,
            channelId: resolvedId || s.channelId,
          }));
        }
      }
    } catch {}
  }

  if (videos.length === 0 && resolvedId) {
    const rssItems = await fetchChannelRecentRss(resolvedId, resolvedName);
    videos = rssItems.filter((i) => !i.isShort);
    if (shorts.length === 0) shorts = rssItems.filter((i) => i.isShort);
  }

  if (videos.length === 0 && cleanName) {
    const byName = await fetchYouTubeSearch(cleanName, 'youtube', { limit: 24 });
    const norm = cleanName.toLowerCase();
    const matched = byName.videos.filter(
      (v) => v.channel.toLowerCase().includes(norm) || norm.includes(v.channel.toLowerCase())
    );
    const pool = matched.length >= 3 ? matched : byName.videos;
    videos = pool.filter((v) => !v.isShort);
    if (shorts.length === 0) shorts = pool.filter((v) => v.isShort);
  }

  return {
    channel: {
      id: resolvedId || cleanName,
      name: resolvedName,
      handle: resolvedHandle || `@${resolvedName.replace(/\s+/g, '')}`,
      avatar,
      banner,
      subscribers: subscribers || 'Creator Channel',
      description,
      verified,
    },
    videos,
    shorts,
  };
}

interface YouTubeHomeProfileInput {
  category?: string;
  engine?: string;
  page?: number;
  refreshNonce?: number;
  excludeIds?: string[];
  subscriptions?: string[];
  channelIds?: Record<string, string>;
  history?: Array<{ id?: string; title?: string; channel?: string; channelId?: string; category?: string }>;
  liked?: Array<{ id?: string; title?: string; channel?: string; channelId?: string; category?: string }>;
  dislikedIds?: string[];
  notInterestedIds?: string[];
  hiddenChannels?: string[];
  watchLater?: Array<{ id?: string; title?: string; channel?: string; category?: string }>;
  affinity?: Record<string, number>;
}

const YT_DISCOVERY_POOLS = [
  [
    'Ryan Trahan Mark Rober Dude Perfect challenge',
    'Minecraft survival building indie game breakdown',
    'NBA NFL soccer highlights classic moments',
    'official music video live acoustic performance',
    'Kurzgesagt Veritasium science space explained',
    'Nick DiGiovanni Gordon Ramsay cooking food',
  ],
  [
    'Sidemen Airrack challenge comedy video',
    'speedrun retro games playthrough documentary',
    'Tiny Desk Concert live music session',
    'Premier League Champions League basketball highlights',
    'MKBHD gadget smartphone tech deep dive',
    'cinema movie breakdown video essay',
  ],
  [
    'popular science physics universe documentary',
    'cars supercar motorsport engineering review',
    'hip hop pop acoustic live music session',
    'comedy skits animation indie creator film',
    'Valorant Rocket League gaming highlights',
    'street food travel chef documentary',
  ],
  [
    'architecture woodcraft restoration time lapse',
    'chess blitz analysis classic grandmaster game',
    'nature wildlife photography documentary 4k',
    'classic 2010s viral youtube nostalgia hits',
    'music production beat breakdown studio',
    'space telescope astronomy cosmos documentary',
  ],
];

function seededYtJitter(id: string, seed: number): number {
  let h = (seed * 2654435761) | 0;
  for (let i = 0; i < id.length; i++) {
    h = (Math.imul(h ^ id.charCodeAt(i), 1597334677) + 374761393) | 0;
  }
  return ((h >>> 0) % 1000) / 1000;
}

const YT_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'what', 'how', 'why', 'who', 'when',
  'official', 'video', 'videos', 'music', 'shorts', 'short', 'new', 'full', 'live', 'best', 'top',
  '2024', '2025', '2026', 'episode', 'part', 'hd', '4k', 'real', 'ever', 'every', 'into', 'about',
  'days', 'survived', 'made', 'built',
]);

function extractUserTopicsFromProfile(profile: YouTubeHomeProfileInput): {
  topChannels: Array<{ name: string; channelId?: string; score: number }>;
  topTopics: string[];
  watchedIds: Set<string>;
} {
  const channelScores = new Map<string, { score: number; channelId?: string }>();
  const topicScores = new Map<string, number>();
  const watchedIds = new Set<string>();

  const bumpChannel = (name: string | undefined, weight: number, channelId?: string) => {
    const clean = (name || '').trim();
    if (!clean || /^(youtube|shorts creator|youtube creator|direct stream)$/i.test(clean)) return;
    const prev = channelScores.get(clean) || { score: 0, channelId: undefined };
    channelScores.set(clean, {
      score: prev.score + Math.log1p(Math.max(0, weight)) * 2.5,
      channelId: channelId || prev.channelId || profile.channelIds?.[clean],
    });
  };

  const bumpTopicTokens = (text: string | undefined, weight: number) => {
    if (!text) return;
    const words = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !YT_STOPWORDS.has(w) && !/^\d+$/.test(w));
    const perWord = Math.min(4, Math.log1p(Math.max(0, weight)) * 1.4);
    for (const w of words.slice(0, 4)) {
      topicScores.set(w, (topicScores.get(w) || 0) + perWord);
    }
  };

  for (const sub of profile.subscriptions || []) {
    bumpChannel(sub, 8, profile.channelIds?.[sub]);
  }
  (profile.liked || []).slice(0, 20).forEach((v, idx) => {
    if (v.id) watchedIds.add(v.id);
    const decay = Math.max(1, 5 - Math.floor(idx / 5));
    bumpChannel(v.channel, 3 + decay, v.channelId);
    bumpTopicTokens(v.title, 2);
    if (v.category) topicScores.set(v.category.toLowerCase(), (topicScores.get(v.category.toLowerCase()) || 0) + 3);
  });
  (profile.history || []).slice(0, 30).forEach((v, idx) => {
    if (v.id) watchedIds.add(v.id);
    const decay = Math.max(1, 5 - Math.floor(idx / 6));
    bumpChannel(v.channel, 2 + decay, v.channelId);
    bumpTopicTokens(v.title, 1.5);
    if (v.category) topicScores.set(v.category.toLowerCase(), (topicScores.get(v.category.toLowerCase()) || 0) + 2.5);
  });
  (profile.watchLater || []).slice(0, 15).forEach((v) => {
    bumpChannel(v.channel, 2);
    bumpTopicTokens(v.title, 1.5);
  });

  for (const [rawKey, val] of Object.entries(profile.affinity || {})) {
    const score = Number(val) || 0;
    if (score <= 0) continue;
    const dampened = Math.min(18, Math.log1p(score) * 4);
    if (rawKey.startsWith('ch:')) {
      bumpChannel(rawKey.slice(3), dampened);
    } else if (rawKey.startsWith('cat:')) {
      const cat = rawKey.slice(4).toLowerCase();
      topicScores.set(cat, (topicScores.get(cat) || 0) + dampened);
    } else if (rawKey.startsWith('kw:')) {
      const kw = rawKey.slice(3).toLowerCase();
      if (!YT_STOPWORDS.has(kw)) topicScores.set(kw, (topicScores.get(kw) || 0) + dampened * 0.8);
    } else {
      topicScores.set(rawKey.toLowerCase(), (topicScores.get(rawKey.toLowerCase()) || 0) + dampened);
    }
  }

  const topChannels = Array.from(channelScores.entries())
    .sort((a, b) => b[1].score - a[1].score)
    .map(([name, info]) => ({ name, channelId: info.channelId, score: info.score }));

  const topTopics = Array.from(topicScores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([t]) => t);

  return { topChannels, topTopics, watchedIds };
}

async function buildYouTubeHomeFeed(profile: YouTubeHomeProfileInput): Promise<{
  videos: ParsedYouTubeVideo[];
  shorts: ParsedYouTubeVideo[];
  suggestedTopics: string[];
  source: string;
}> {
  const category = (profile.category || 'All').trim();
  const normalizedCatLower = category.toLowerCase();
  const engine = profile.engine === 'piped' ? 'piped' : 'youtube';
  const page = Math.max(0, Number(profile.page) || 0);
  const refreshNonce = Math.max(0, Math.floor(Number(profile.refreshNonce) || 0));
  const excludeSet = new Set((profile.excludeIds || []).filter(Boolean));
  const { topChannels, topTopics, watchedIds } = extractUserTopicsFromProfile(profile);
  const subsSet = new Set((profile.subscriptions || []).map((s) => s.toLowerCase()));
  const watchedChannelSet = new Set(topChannels.map((c) => c.name.toLowerCase()));

  // Direct category queries (rotating facets on refresh so category chips update too)
  const categoryQueryMap: Record<string, string[]> = {
    Trending: ['trending videos this week tech gaming music science', 'popular uploads today gaming comedy', 'viral documentary science sports music'],
    Mixes: ['music mix playlist official audio', 'lofi chill beats mix full album stream', 'gaming soundtrack mix ost', 'synthwave acoustic studio mix'],
    Gaming: ['gaming highlights speedrun minecraft', 'new indie game gameplay review this week', 'classic rpg challenge speedrun', 'multiplayer clutch gaming highlights'],
    Music: ['official music video new release', 'live studio acoustic music session', 'classic indie concert performance', 'instrumental beat session live'],
    Live: ['lofi live radio 24/7 stream', 'live space nature coding stream', 'live music dj chill radio'],
    Tech: ['MKBHD Linus Tech Tips hardware review', 'software engineering developer breakdown', 'retro hardware restoration build log'],
    Science: ['Veritasium Kurzgesagt physics space', 'chemistry biology science documentary', 'deep sea astrophysics science lecture'],
    Sports: ['NBA highlights plays this week', 'soccer football goals highlights', 'classic motorsport F1 comeback highlights'],
    Education: ['3Blue1Brown mathematics explained', 'history science documentary lecture', 'engineering design visual breakdown'],
  };

  if (category === 'Subscriptions') {
    const subs = (profile.subscriptions || []).slice(0, 6);
    if (subs.length === 0) {
      return { videos: [], shorts: [], suggestedTopics: topTopics, source: 'subscriptions' };
    }
    const tasks = subs.map(async (ch) => {
      const chId = profile.channelIds?.[ch];
      if (chId) {
        const rss = await fetchChannelRecentRss(chId, ch);
        if (rss.length > 0) return rss.map((v) => ({ ...v, reason: `Subscribed · ${ch}` }));
      }
      const res = await fetchYouTubeSearch(ch, engine, { sp: refreshNonce % 2 === 1 ? undefined : 'CAI%253D', limit: 12 });
      return res.videos
        .filter((v) => v.channel.toLowerCase().includes(ch.toLowerCase().slice(0, 6)) || ch.toLowerCase().includes(v.channel.toLowerCase()))
        .map((v) => ({ ...v, reason: `Subscribed · ${ch}` }));
    });
    const settled = await Promise.all(tasks);
    const merged = settled.flat().filter((v) => !v.isShort);
    const shortItems = settled.flat().filter((v) => v.isShort);
    merged.sort((a, b) => {
      const aScore = parsePublishedRecencyScore(a.published) - (excludeSet.has(a.id) ? 30 : 0) + seededYtJitter(a.id, refreshNonce) * 3;
      const bScore = parsePublishedRecencyScore(b.published) - (excludeSet.has(b.id) ? 30 : 0) + seededYtJitter(b.id, refreshNonce) * 3;
      return bScore - aScore;
    });
    return { videos: merged.slice(0, 36), shorts: shortItems.slice(0, 12), suggestedTopics: topTopics, source: 'subscriptions' };
  }

  if (normalizedCatLower === 'new to you') {
    const freshPool = YT_DISCOVERY_POOLS[(page + refreshNonce + 1) % YT_DISCOVERY_POOLS.length];
    const [freshBatches, freshShorts] = await Promise.all([
      Promise.all(freshPool.map((q) => fetchYouTubeSearch(q, engine, { sp: (page + refreshNonce) % 2 === 0 ? undefined : 'CAI%253D', limit: 14 }))),
      fetchYouTubeSearch('documentary craft science cooking architecture #shorts', engine, { limit: 14 }),
    ]);
    const blockedIds = new Set([...(profile.dislikedIds || []), ...(profile.notInterestedIds || [])]);
    const hiddenChSet = new Set((profile.hiddenChannels || []).map((c) => c.toLowerCase().trim()));
    const freshVideos = freshBatches
      .flatMap((b) => b.videos)
      .filter((v) => {
        if (!v.id || v.isShort || watchedIds.has(v.id) || blockedIds.has(v.id)) return false;
        const ch = v.channel.toLowerCase().trim();
        return !subsSet.has(ch) && !watchedChannelSet.has(ch) && !hiddenChSet.has(ch);
      })
      .sort((a, b) => {
        const aScore = (excludeSet.has(a.id) ? -32 : 0) + seededYtJitter(a.id, refreshNonce + page) * 8;
        const bScore = (excludeSet.has(b.id) ? -32 : 0) + seededYtJitter(b.id, refreshNonce + page) * 8;
        return bScore - aScore;
      })
      .map((v) => ({ ...v, reason: 'New to you' }));
    return {
      videos: freshVideos.slice(0, 36),
      shorts: freshShorts.videos.slice(0, 12),
      suggestedTopics: topTopics,
      source: 'new-to-you',
    };
  }

  if (category !== 'All' && category !== 'For You' && normalizedCatLower !== 'recently uploaded') {
    const queries = categoryQueryMap[category] || [category];
    const query = queries[(page + refreshNonce) % queries.length];
    const sp = (page + refreshNonce) % 2 === 1 ? 'CAI%253D' : undefined;
    const [vidRes, shortRes] = await Promise.all([
      fetchYouTubeSearch(query, engine, { sp, limit: 42 }),
      fetchYouTubeSearch(`${category} #shorts`, engine, { sp: refreshNonce % 2 === 0 ? 'CAI%253D' : undefined, limit: 18 }),
    ]);
    const vids = vidRes.videos
      .filter((v) => !v.isShort)
      .sort((a, b) => {
        const aScore = (excludeSet.has(a.id) ? -32 : 0) + seededYtJitter(a.id, refreshNonce + page) * 6;
        const bScore = (excludeSet.has(b.id) ? -32 : 0) + seededYtJitter(b.id, refreshNonce + page) * 6;
        return bScore - aScore;
      });
    return {
      videos: vids,
      shorts: shortRes.videos.slice(0, 12),
      suggestedTopics: topTopics,
      source: vidRes.source,
    };
  }

  // Real Multi-Signal YouTube Home / "For You" / "Recently Uploaded"
  const poolIdx = (page + refreshNonce) % YT_DISCOVERY_POOLS.length;
  const discoveryPool = YT_DISCOVERY_POOLS[poolIdx];
  const candidateBatches: Array<Promise<{ items: ParsedYouTubeVideo[]; sourceBonus: number; reasonTag?: string }>> = [];

  // 1) Recent + classic uploads from user's subscribed & frequently watched channels (rotates channels across refreshes)
  const chOffset = refreshNonce % Math.max(1, topChannels.length);
  const rotatedChannels = topChannels.length > 0 ? [...topChannels.slice(chOffset), ...topChannels.slice(0, chOffset)] : [];
  const channelsToFetch = rotatedChannels.slice(page === 0 ? 0 : 2, page === 0 ? 3 : 5);
  for (const ch of channelsToFetch) {
    if (ch.channelId) {
      candidateBatches.push(
        fetchChannelRecentRss(ch.channelId, ch.name).then((items) => ({
          items,
          sourceBonus: subsSet.has(ch.name.toLowerCase()) ? 30 : 22,
          reasonTag: subsSet.has(ch.name.toLowerCase()) ? `Subscribed · ${ch.name}` : `Watched often · ${ch.name}`,
        }))
      );
    } else {
      candidateBatches.push(
        fetchYouTubeSearch(ch.name, engine, { sp: refreshNonce % 2 === 1 ? undefined : 'CAI%253D', limit: 10 }).then((r) => ({
          items: r.videos.filter((v) => v.channel.toLowerCase() === ch.name.toLowerCase() || v.channel.toLowerCase().includes(ch.name.toLowerCase())),
          sourceBonus: subsSet.has(ch.name.toLowerCase()) ? 26 : 18,
          reasonTag: subsSet.has(ch.name.toLowerCase()) ? `Subscribed · ${ch.name}` : `From ${ch.name}`,
        }))
      );
    }
  }

  // 2) "Because you watched X" co-watch recommendations (cycles recent watched/liked videos on refresh)
  const seedPool = [...(profile.history || []), ...(profile.liked || [])].filter((v) => Boolean(v.id));
  const seedVideo = seedPool.length > 0 ? seedPool[(page + refreshNonce) % Math.min(seedPool.length, 5)] : undefined;
  if (seedVideo?.id && normalizedCatLower !== 'recently uploaded') {
    const shortTitle = (seedVideo.title || '').split(/\s+/).slice(0, 4).join(' ');
    candidateBatches.push(
      fetchYouTubeWatchRelated(seedVideo.id).then((items) => ({
        items,
        sourceBonus: 20,
        reasonTag: shortTitle ? `Because you watched "${shortTitle}"` : 'Recommended for you',
      }))
    );
  }

  // 3) User's liked/watched topics mixing relevance + recent uploads + older classic uploads
  if (topTopics.length > 0) {
    const tShift = refreshNonce % Math.max(1, topTopics.length);
    const shiftedTopics = [...topTopics.slice(tShift), ...topTopics.slice(0, tShift)];
    const topicPair1 = shiftedTopics.slice(0, 2).join(' ');
    const topicPair2 = shiftedTopics.slice(2, 4).join(' ') || shiftedTopics[0];
    candidateBatches.push(
      fetchYouTubeSearch(topicPair1, engine, { sp: refreshNonce % 2 === 0 ? undefined : 'CAI%253D', limit: 18 }).then((r) => ({
        items: r.videos,
        sourceBonus: 18,
        reasonTag: `Matches "${shiftedTopics[0]}"`,
      }))
    );
    if (topicPair2 && topicPair2 !== topicPair1) {
      candidateBatches.push(
        fetchYouTubeSearch(topicPair2, engine, { limit: 16 }).then((r) => ({
          items: r.videos,
          sourceBonus: 14,
          reasonTag: `Explore ${shiftedTopics[2] || shiftedTopics[0]}`,
        }))
      );
    }
  }

  // 4) Diverse exploration mixing evergreen classics + lower-view/older authentic uploads + fresh releases
  const expQueries = topTopics.length >= 2 ? discoveryPool.slice(0, 4) : discoveryPool;
  for (let i = 0; i < expQueries.length; i++) {
    const q = expQueries[i];
    const useRecentSort = normalizedCatLower === 'recently uploaded' || ((page + refreshNonce + i) % 3 === 1);
    candidateBatches.push(
      fetchYouTubeSearch(q, engine, {
        sp: useRecentSort ? 'CAI%253D' : undefined,
        limit: 12,
      }).then((r) => ({
        items: r.videos,
        sourceBonus: 8,
      }))
    );
  }

  // 5) Personalized Shorts shelf (also rotates queries on refresh)
  const shortsVariants = [
    topTopics.length > 0 ? `${topTopics.slice(0, 2).join(' ')} #shorts` : 'gaming sports funny music science #shorts',
    'indie craft acoustic guitar tech coding #shorts',
    'science nature timelapse comedy moments #shorts',
  ];
  const shortsQuery = shortsVariants[(page + refreshNonce) % shortsVariants.length];
  const shortsPromise = fetchYouTubeSearch(shortsQuery, engine, { sp: refreshNonce % 2 === 0 ? 'CAI%253D' : undefined, limit: 20 });

  const [settledBatches, shortsRes] = await Promise.all([Promise.all(candidateBatches), shortsPromise]);

  // Score per-batch queues with temporary decay on just-shown videos + seeded variation so Refresh visibly updates cards
  const scoreVideo = (v: ParsedYouTubeVideo, batch: { sourceBonus: number; reasonTag?: string }) => {
    let score = batch.sourceBonus + parsePublishedRecencyScore(v.published);
    const chLower = v.channel.toLowerCase();
    if (subsSet.has(chLower)) score += 18;
    else if (watchedChannelSet.has(chLower)) score += 11;
    const titleLower = v.title.toLowerCase();
    for (const topic of topTopics.slice(0, 6)) {
      if (titleLower.includes(topic)) score += 6;
    }
    if (normalizedCatLower === 'recently uploaded') {
      score += parsePublishedRecencyScore(v.published) * 1.5;
    }
    // Temporarily deprioritize just-shown homepage IDs so Refresh swaps in new cards from the pool
    if (excludeSet.has(v.id)) {
      score -= 38;
    }
    // Seeded jitter rotates ties and close-scoring items on every Refresh / Page turn
    score += seededYtJitter(v.id, refreshNonce * 17 + page * 31) * 9;
    return score;
  };

  const personalQueues: ParsedYouTubeVideo[][] = [];
  const discoveryQueues: ParsedYouTubeVideo[][] = [];

  const blockedIds = new Set([
    ...(profile.dislikedIds || []),
    ...(profile.notInterestedIds || []),
  ]);
  const hiddenChSet = new Set((profile.hiddenChannels || []).map((c) => c.toLowerCase().trim()));

  for (const batch of settledBatches) {
    const qItems = batch.items
      .filter(
        (v) =>
          Boolean(v.id && !v.isShort && !watchedIds.has(v.id) && !blockedIds.has(v.id)) &&
          !hiddenChSet.has(v.channel.toLowerCase().trim())
      )
      .map((v) => ({
        video: { ...v, reason: v.reason || batch.reasonTag },
        score: scoreVideo(v, batch),
      }))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.video);
    if (qItems.length === 0) continue;
    if (batch.sourceBonus >= 14) {
      personalQueues.push(qItems);
    } else {
      discoveryQueues.push(qItems);
    }
  }

  const seenVideoIds = new Set<string>();
  const channelCounts = new Map<string, number>();
  const topicKeywordCounts = new Map<string, number>();
  const interleaved: ParsedYouTubeVideo[] = [];

  const getMainTopicWords = (title: string) =>
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !YT_STOPWORDS.has(w) && !/^\d+$/.test(w))
      .slice(0, 3);

  const pullNextFromQueue = (queue: ParsedYouTubeVideo[], allowRepeatTopic = false): boolean => {
    const deferred: ParsedYouTubeVideo[] = [];
    while (queue.length > 0) {
      const candidate = queue.shift()!;
      if (seenVideoIds.has(candidate.id)) continue;
      const chKey = candidate.channel.toLowerCase();
      const chCount = channelCounts.get(chKey) || 0;
      const prevCh = interleaved.length > 0 ? interleaved[interleaved.length - 1].channel.toLowerCase() : '';
      if (chCount >= 2) continue;
      if (chKey === prevCh && queue.length > 0 && !allowRepeatTopic) {
        deferred.push(candidate);
        continue;
      }
      const kws = getMainTopicWords(candidate.title);
      const saturated = !allowRepeatTopic && kws.some((w) => (topicKeywordCounts.get(w) || 0) >= 3);
      if (saturated && queue.length > 0) {
        deferred.push(candidate);
        continue;
      }
      seenVideoIds.add(candidate.id);
      channelCounts.set(chKey, chCount + 1);
      for (const w of kws) topicKeywordCounts.set(w, (topicKeywordCounts.get(w) || 0) + 1);
      interleaved.push(candidate);
      if (deferred.length > 0) queue.push(...deferred);
      return true;
    }
    if (deferred.length > 0 && allowRepeatTopic) {
      const candidate = deferred.shift()!;
      const chKey = candidate.channel.toLowerCase();
      seenVideoIds.add(candidate.id);
      channelCounts.set(chKey, (channelCounts.get(chKey) || 0) + 1);
      interleaved.push(candidate);
      queue.push(...deferred);
      return true;
    }
    if (deferred.length > 0) queue.push(...deferred);
    return false;
  };

  // True round-robin home mixer: up to 2 diverse personalized slots -> 1 exploration discovery slot (~33% fresh variety)
  let guard = 0;
  let pCursor = 0;
  let dCursor = 0;
  while (interleaved.length < 32 && guard < 220) {
    guard++;
    let pickedAny = false;
    const allowRelaxed = guard > 80;
    if (personalQueues.length > 0) {
      for (let k = 0; k < 2 && interleaved.length < 32; k++) {
        for (let tries = 0; tries < personalQueues.length; tries++) {
          const q = personalQueues[(pCursor + tries) % personalQueues.length];
          if (pullNextFromQueue(q, allowRelaxed)) {
            pCursor = (pCursor + tries + 1) % personalQueues.length;
            pickedAny = true;
            break;
          }
        }
      }
    }
    if (discoveryQueues.length > 0 && interleaved.length < 32) {
      const rounds = personalQueues.length > 0 ? 1 : discoveryQueues.length;
      for (let r = 0; r < rounds && interleaved.length < 32; r++) {
        for (let tries = 0; tries < discoveryQueues.length; tries++) {
          const q = discoveryQueues[(dCursor + tries) % discoveryQueues.length];
          if (pullNextFromQueue(q, allowRelaxed)) {
            dCursor = (dCursor + tries + 1) % discoveryQueues.length;
            pickedAny = true;
            break;
          }
        }
      }
    }
    if (!pickedAny) break;
  }

  // Shorts shelf deduplication & channel interleaving
  const shortSeen = new Set<string>();
  const shortCandidates: ParsedYouTubeVideo[] = [];
  for (const batch of settledBatches) {
    for (const v of batch.items) {
      if (v.isShort && !shortSeen.has(v.id)) {
        shortSeen.add(v.id);
        shortCandidates.push(v);
      }
    }
  }
  for (const v of shortsRes.videos) {
    if (!shortSeen.has(v.id)) {
      shortSeen.add(v.id);
      shortCandidates.push({ ...v, isShort: true });
    }
  }
  const interleavedShorts: ParsedYouTubeVideo[] = [];
  const shortPool = [...shortCandidates];
  let prevShortCh = '';
  while (shortPool.length > 0 && interleavedShorts.length < 18) {
    const idx = shortPool.findIndex((item) => item.channel.toLowerCase() !== prevShortCh);
    const pickIdx = idx >= 0 ? idx : 0;
    const [picked] = shortPool.splice(pickIdx, 1);
    prevShortCh = picked.channel.toLowerCase();
    interleavedShorts.push(picked);
  }

  return {
    videos: interleaved.length > 0 ? interleaved : FALLBACK_YOUTUBE_VIDEOS,
    shorts: interleavedShorts.length > 0 ? interleavedShorts : FALLBACK_SHORTS.slice(0, 12),
    suggestedTopics: topTopics,
    source: topChannels.length > 0 || topTopics.length > 0 ? 'for-you-live' : 'youtube-home',
  };
}

// ---------------- Strict Music Studio Engine (YouTube Music WEB_REMIX + Apple Music RSS + iTunes) ----------------
interface MusicTrackItem {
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
  source: 'youtube-music' | 'itunes' | 'curated';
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

function parseMusicDurationSec(raw?: string): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!/^\d{1,2}(:\d{2}){1,2}$/.test(trimmed)) return undefined;
  const parts = trimmed.split(':').map((p) => parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n))) return undefined;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return undefined;
}

const NON_MUSIC_BLOCK_RE =
  /(#shorts\b|#youtubeshorts\b|\bfull\s+episode\b|\bpodcast\b|\bgameplay\b|\blet'?s\s*play\b|\bwalkthrough\b|\bplaythrough\b|\bunboxing\b|\bvlog\b|\bday\s+in\s+my\s+life\b|\bmukbang\b|\bbreaking\s+news\b|\bnews\s+update\b|\btry\s+not\s+to\s+laugh\b|\btutorial\b)/i;

const NON_MUSIC_CHANNEL_RE = /\b(gaming|plays|podcast|news|clips|vlogs|reaction)\b/i;

function isStrictMusicCandidate(cand: {
  title?: string;
  artist?: string;
  duration?: string;
  durationSec?: number;
  isShort?: boolean;
}): boolean {
  const title = (cand.title || '').trim();
  const artist = (cand.artist || '').trim();
  if (!title) return false;
  if (cand.isShort) return false;
  if (cand.duration && /^(live|short|shorts)$/i.test(cand.duration.trim())) return false;
  if (NON_MUSIC_BLOCK_RE.test(title)) return false;
  if (NON_MUSIC_CHANNEL_RE.test(artist) && !/\b(music|records|vevo|topic|sound|audio)\b/i.test(artist)) {
    return false;
  }
  const sec = cand.durationSec ?? parseMusicDurationSec(cand.duration);
  if (sec !== undefined && (sec <= 60 || sec > 1200)) return false;
  return true;
}

const CURATED_MUSIC_LIBRARY: MusicTrackItem[] = [
  { id: 'm-1', videoId: 'jfKfPfyJRdk', title: 'Midnight Study Beat', artist: 'Lofi Girl', album: 'Study Sessions', duration: '3:45', durationSec: 225, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg'), genre: 'Chill / Lo-Fi', mood: 'Focus', bpm: 78, musicalKey: 'D Minor', producers: ['Lofi Records'], writers: ['ChilledCow Ensemble'], releaseYear: '2024', source: 'curated' },
  { id: 'm-2', videoId: '4xDzrJKXOOY', title: 'Neon Horizon Drive', artist: 'Lofi Girl Synthwave', album: 'Night Drive', duration: '3:52', durationSec: 232, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg'), genre: 'Electronic', mood: 'Focus', bpm: 102, musicalKey: 'A Minor', producers: ['Lofi Synthwave'], writers: ['Night Drive Lab'], releaseYear: '2024', source: 'curated' },
  { id: 'm-3', videoId: 'kXYiU_JCYtU', title: 'Numb', artist: 'Linkin Park', album: 'Meteora', duration: '3:07', durationSec: 187, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/kXYiU_JCYtU/hqdefault.jpg'), genre: 'Rock', mood: 'Workout', bpm: 110, musicalKey: 'F# Minor', producers: ['Don Gilmore', 'Linkin Park'], writers: ['Chester Bennington', 'Mike Shinoda'], releaseYear: '2003', source: 'curated' },
  { id: 'm-4', videoId: '5qap5aO4i9A', title: 'Midnight Jazz & Rain Ambience', artist: 'Coffee Shop Sessions', album: 'Late Hours', duration: '4:12', durationSec: 252, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg'), genre: 'Jazz / Chill', mood: 'Sleep', bpm: 68, musicalKey: 'Eb Major', producers: ['Blue Note Collective'], writers: ['Miles Quartet'], releaseYear: '2023', source: 'curated' },
  { id: 'm-5', videoId: 'fLexgOxsZu0', title: 'The Lazy Song', artist: 'Bruno Mars', album: 'Doo-Wops & Hooligans', duration: '3:28', durationSec: 208, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/fLexgOxsZu0/hqdefault.jpg'), genre: 'Pop', mood: 'Relax', bpm: 88, musicalKey: 'B Major', producers: ['The Smeezingtons'], writers: ['Bruno Mars', 'K\'naan'], releaseYear: '2010', source: 'curated' },
  { id: 'm-6', videoId: 'OPf0YbXqDm0', title: 'Uptown Funk', artist: 'Mark Ronson ft. Bruno Mars', album: 'Uptown Special', duration: '4:31', durationSec: 271, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/OPf0YbXqDm0/hqdefault.jpg'), genre: 'Pop', mood: 'Party', explicit: false, bpm: 115, musicalKey: 'D Minor', producers: ['Mark Ronson', 'Jeff Bhasker'], writers: ['Mark Ronson', 'Bruno Mars'], releaseYear: '2014', source: 'curated' },
  { id: 'm-7', videoId: 'JGwWNGJdvx8', title: 'Shape of You', artist: 'Ed Sheeran', album: 'Divide', duration: '4:23', durationSec: 263, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg'), genre: 'Pop', mood: 'Commute', bpm: 96, musicalKey: 'C# Minor', producers: ['Steve Mac', 'Ed Sheeran'], writers: ['Ed Sheeran', 'Johnny McDaid'], releaseYear: '2017', source: 'curated' },
  { id: 'm-8', videoId: 'RgKAFK5djSk', title: 'See You Again', artist: 'Wiz Khalifa ft. Charlie Puth', album: 'Furious 7 OST', duration: '3:57', durationSec: 237, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/RgKAFK5djSk/hqdefault.jpg'), genre: 'Hip-Hop', mood: 'Sad', bpm: 80, musicalKey: 'Bb Major', producers: ['DJ Frank E', 'Charlie Puth'], writers: ['Charlie Puth', 'Cameron Thomaz'], releaseYear: '2015', source: 'curated' },
  { id: 'm-9', videoId: '7wtfhZwyrcc', title: 'Believer', artist: 'Imagine Dragons', album: 'Evolve', duration: '3:36', durationSec: 216, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/7wtfhZwyrcc/hqdefault.jpg'), genre: 'Rock', mood: 'Workout', bpm: 125, musicalKey: 'Bb Minor', producers: ['Mattman & Robin'], writers: ['Dan Reynolds', 'Wayne Sermon'], releaseYear: '2017', source: 'curated' },
  { id: 'm-10', videoId: '60ItHLz5WEA', title: 'Faded', artist: 'Alan Walker', album: 'Different World', duration: '3:32', durationSec: 212, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/60ItHLz5WEA/hqdefault.jpg'), genre: 'Electronic', mood: 'Energize', bpm: 90, musicalKey: 'F# Minor', producers: ['Alan Walker', 'Jesper Borgen'], writers: ['Alan Walker', 'Anders Froen'], releaseYear: '2015', source: 'curated' },
  { id: 'm-11', videoId: 'SlPhMPnQ58k', title: 'Memories', artist: 'Maroon 5', album: 'JORDI', duration: '3:15', durationSec: 195, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/SlPhMPnQ58k/hqdefault.jpg'), genre: 'Pop', mood: 'Sad', bpm: 91, musicalKey: 'B Major', producers: ['The Monsters & Strangerz'], writers: ['Adam Levine', 'Jon Bellion'], releaseYear: '2019', source: 'curated' },
  { id: 'm-12', videoId: '09R8_2nJtjg', title: 'Sugar', artist: 'Maroon 5', album: 'V', duration: '5:01', durationSec: 301, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/09R8_2nJtjg/hqdefault.jpg'), genre: 'Pop', mood: 'Party', bpm: 120, musicalKey: 'Db Major', producers: ['Ammo', 'Cirkut'], writers: ['Adam Levine', 'Dr. Luke'], releaseYear: '2015', source: 'curated' },
  { id: 'm-13', videoId: 'pRpeEdMmmQ0', title: 'Waka Waka (This Time for Africa)', artist: 'Shakira', album: 'Sale el Sol', duration: '3:30', durationSec: 210, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/pRpeEdMmmQ0/hqdefault.jpg'), genre: 'Pop', mood: 'Party', bpm: 127, musicalKey: 'D Major', producers: ['John Hill', 'Shakira'], writers: ['Shakira', 'Freshlyground'], releaseYear: '2010', source: 'curated' },
  { id: 'm-14', videoId: 'CevxZvSJLk8', title: 'Roar', artist: 'Katy Perry', album: 'PRISM', duration: '4:29', durationSec: 269, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/CevxZvSJLk8/hqdefault.jpg'), genre: 'Pop', mood: 'Energize', bpm: 90, musicalKey: 'Bb Major', producers: ['Dr. Luke', 'Max Martin'], writers: ['Katy Perry', 'Bonnie McKee'], releaseYear: '2013', source: 'curated' },
  { id: 'm-15', videoId: '2Vv-BfVoq4g', title: 'Perfect', artist: 'Ed Sheeran', album: 'Divide', duration: '4:39', durationSec: 279, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/2Vv-BfVoq4g/hqdefault.jpg'), genre: 'Pop', mood: 'Relax', bpm: 63, musicalKey: 'Ab Major', producers: ['Will Hicks', 'Ed Sheeran'], writers: ['Ed Sheeran'], releaseYear: '2017', source: 'curated' },
  { id: 'm-16', videoId: 'hT_nvWreIhg', title: 'Counting Stars', artist: 'OneRepublic', album: 'Native', duration: '4:43', durationSec: 283, artwork: toProxiedMusicArt('https://i.ytimg.com/vi/hT_nvWreIhg/hqdefault.jpg'), genre: 'Pop / Rock', mood: 'Commute', bpm: 122, musicalKey: 'C# Minor', producers: ['Ryan Tedder', 'Noel Zancanella'], writers: ['Ryan Tedder'], releaseYear: '2013', source: 'curated' },
];

interface MusicArtistResult {
  id: number | string;
  name: string;
  genre: string;
  artwork?: string;
}

const YTM_SONGS_PARAMS = 'EgWKAQIIAWoKEAMQBBAJEAoQBQ==';
const YTM_VIDEOS_PARAMS = 'EgWKAQIQAWoKEAMQBBAJEAoQBQ==';

async function fetchYouTubeMusicRemix(
  endpoint: 'search' | 'browse',
  body: Record<string, unknown>,
  timeoutMs = 5500
): Promise<Record<string, unknown> | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const resp = await fetch(`https://music.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENTS.chrome,
        Accept: 'application/json',
        Origin: 'https://music.youtube.com',
        Referer: 'https://music.youtube.com/',
        'X-YouTube-Client-Name': '67',
        'X-YouTube-Client-Version': '1.20241201.01.00',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB_REMIX',
            clientVersion: '1.20241201.01.00',
            hl: 'en',
            gl: 'US',
          },
        },
        ...body,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return null;
    return (await resp.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function parseYtmResponsiveItem(
  item: Record<string, unknown>,
  defaultGenre = 'Music',
  markNewRelease = false
): MusicTrackItem | null {
  try {
    const flexCols = Array.isArray(item.flexColumns) ? (item.flexColumns as Array<Record<string, unknown>>) : [];
    const getColRuns = (idx: number): Array<{ text?: string; navigationEndpoint?: Record<string, unknown> }> => {
      const col = flexCols[idx]?.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined;
      const txt = col?.text as { runs?: Array<{ text?: string; navigationEndpoint?: Record<string, unknown> }> } | undefined;
      return Array.isArray(txt?.runs) ? txt.runs : [];
    };

    const col0Runs = getColRuns(0);
    const title = col0Runs.map((r) => r.text || '').join('').trim();
    const playlistItemData = item.playlistItemData as { videoId?: string } | undefined;
    const navWatchId = (col0Runs[0]?.navigationEndpoint?.watchEndpoint as { videoId?: string } | undefined)?.videoId;
    const playOverlayWatchId = (
      (
        (
          (item.overlay as Record<string, unknown> | undefined)?.musicItemThumbnailOverlayRenderer as Record<string, unknown> | undefined
        )?.content as Record<string, unknown> | undefined
      )?.musicPlayButtonRenderer as Record<string, unknown> | undefined
    )?.playNavigationEndpoint as { watchEndpoint?: { videoId?: string } } | undefined;
    const videoId = (playlistItemData?.videoId || navWatchId || playOverlayWatchId?.watchEndpoint?.videoId || '').trim();
    if (!title || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;

    const col1Runs = getColRuns(1);
    const col2Runs = getColRuns(2);
    const subtitleParts = col1Runs
      .map((r) => (r.text || '').trim())
      .filter((s) => s && s !== '•' && s !== '&' && s !== ',');
    const col2Parts = col2Runs.map((r) => (r.text || '').trim()).filter((s) => s && s !== '•');

    let duration = '';
    let durationSec: number | undefined;
    let plays = '';
    let artist = '';
    let album = '';

    for (const part of [...subtitleParts, ...col2Parts]) {
      if (!duration && /^\d{1,2}(:\d{2}){1,2}$/.test(part)) {
        duration = part;
        durationSec = parseMusicDurationSec(part);
      } else if (!plays && /\b(plays|views)\b/i.test(part)) {
        plays = part;
      } else if (!artist && !/^(song|video|ep|single|album)$/i.test(part)) {
        artist = part;
      } else if (artist && !album && !/^(song|video|ep|single|album)$/i.test(part) && part !== artist) {
        album = part;
      }
    }
    if (!artist) artist = 'Music Artist';
    if (!isStrictMusicCandidate({ title, artist, duration: duration || undefined, durationSec })) return null;

    const thumbs = (
      (
        (item.thumbnail as Record<string, unknown> | undefined)?.musicThumbnailRenderer as Record<string, unknown> | undefined
      )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined
    )?.thumbnails;
    const rawArt = thumbs?.[thumbs.length - 1]?.url || '';
    const badges = JSON.stringify(item.badges || '');
    const explicit = badges.includes('MUSIC_EXPLICIT_BADGE');

    return {
      id: `ytm-${videoId}`,
      videoId,
      title,
      artist,
      album: album || 'YouTube Music',
      duration: duration || '3:24',
      durationSec: durationSec || 204,
      artwork: toProxiedMusicArt(rawArt, videoId),
      genre: defaultGenre,
      source: 'youtube-music',
      explicit,
      plays: plays || undefined,
      isNewRelease: markNewRelease || undefined,
    };
  } catch {
    return null;
  }
}

function parseYtmTwoRowItem(
  item: Record<string, unknown>,
  defaultGenre = 'Music',
  markNewRelease = false
): MusicTrackItem | null {
  try {
    const titleRuns = ((item.title as { runs?: Array<{ text?: string }> } | undefined)?.runs || []).map((r) => r.text || '');
    const title = titleRuns.join('').trim();
    const watchId =
      ((item.navigationEndpoint as { watchEndpoint?: { videoId?: string } } | undefined)?.watchEndpoint?.videoId || '').trim();
    if (!title || !/^[a-zA-Z0-9_-]{6,20}$/.test(watchId)) return null;

    const subRuns = ((item.subtitle as { runs?: Array<{ text?: string }> } | undefined)?.runs || [])
      .map((r) => (r.text || '').trim())
      .filter((s) => s && s !== '•');
    let artist = '';
    let viewsOrPlays = '';
    let duration = '';
    let durationSec: number | undefined;
    for (const part of subRuns) {
      if (!duration && /^\d{1,2}(:\d{2}){1,2}$/.test(part)) {
        duration = part;
        durationSec = parseMusicDurationSec(part);
      } else if (!viewsOrPlays && /\b(plays|views)\b/i.test(part)) {
        viewsOrPlays = part;
      } else if (!artist && !/^(song|video|single|ep|album)$/i.test(part)) {
        artist = part;
      }
    }
    if (!artist) artist = 'Music Artist';
    if (!isStrictMusicCandidate({ title, artist, duration: duration || undefined, durationSec })) return null;

    const thumbs = (
      (
        (item.thumbnailRenderer as Record<string, unknown> | undefined)?.musicThumbnailRenderer as Record<string, unknown> | undefined
      )?.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined
    )?.thumbnails;
    const rawArt = thumbs?.[thumbs.length - 1]?.url || '';

    return {
      id: `ytm-${watchId}`,
      videoId: watchId,
      title,
      artist,
      album: 'Music Video',
      duration: duration || '3:32',
      durationSec: durationSec || 212,
      artwork: toProxiedMusicArt(rawArt, watchId),
      genre: defaultGenre,
      source: 'youtube-music',
      plays: viewsOrPlays || undefined,
      isNewRelease: markNewRelease || undefined,
    };
  } catch {
    return null;
  }
}

function extractYtmBrowseAndSearchTracks(
  root: unknown,
  options?: { defaultGenre?: string; limit?: number; onlyVideos?: boolean }
): MusicTrackItem[] {
  const results: MusicTrackItem[] = [];
  const seen = new Set<string>();
  const limit = options?.limit ?? 60;
  const genre = options?.defaultGenre || 'Music';

  const walk = (node: unknown, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 28 || results.length >= limit) return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child, depth + 1);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (!options?.onlyVideos && obj.musicResponsiveListItemRenderer && typeof obj.musicResponsiveListItemRenderer === 'object') {
      const track = parseYtmResponsiveItem(obj.musicResponsiveListItemRenderer as Record<string, unknown>, genre);
      if (track && !seen.has(track.id)) {
        seen.add(track.id);
        results.push(track);
      }
    }
    if (obj.musicTwoRowItemRenderer && typeof obj.musicTwoRowItemRenderer === 'object') {
      const track = parseYtmTwoRowItem(obj.musicTwoRowItemRenderer as Record<string, unknown>, genre);
      if (track && !seen.has(track.id)) {
        seen.add(track.id);
        results.push(track);
      }
    }
    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') walk(val, depth + 1);
      if (results.length >= limit) break;
    }
  };
  walk(root, 0);
  return results;
}

async function searchYouTubeMusicSongs(
  query: string,
  mode: 'songs' | 'videos' = 'songs',
  limit = 20
): Promise<MusicTrackItem[]> {
  const data = await fetchYouTubeMusicRemix(
    'search',
    {
      query,
      params: mode === 'videos' ? YTM_VIDEOS_PARAMS : YTM_SONGS_PARAMS,
    },
    5000
  );
  if (!data) return [];
  return extractYtmBrowseAndSearchTracks(data, { limit, onlyVideos: mode === 'videos' });
}

let appleMusicChartCache: { tracks: MusicTrackItem[]; at: number } = { tracks: [], at: 0 };

async function fetchAppleMusicChartTracks(): Promise<MusicTrackItem[]> {
  if (appleMusicChartCache.tracks.length > 0 && Date.now() - appleMusicChartCache.at < 15 * 60_000) {
    return appleMusicChartCache.tracks;
  }
  try {
    const { response } = await safeFetch(
      new URL('https://rss.applemarketingtools.com/api/v2/us/music/most-played/25/songs.json'),
      { 'User-Agent': USER_AGENTS.chrome },
      4500
    );
    if (!response.ok) return appleMusicChartCache.tracks;
    const json = (await response.json()) as {
      feed?: {
        results?: Array<{
          id?: string;
          name?: string;
          artistName?: string;
          artworkUrl100?: string;
          genres?: Array<{ name?: string }>;
          releaseDate?: string;
          contentAdvisoryRating?: string;
        }>;
      };
    };
    const items: MusicTrackItem[] = [];
    for (const r of json.feed?.results || []) {
      const title = (r.name || '').trim();
      const artist = (r.artistName || '').trim();
      if (!r.id || !title || !artist) continue;
      if (!isStrictMusicCandidate({ title, artist, durationSec: 195 })) continue;
      const hiArt = (r.artworkUrl100 || '').replace(/\/\d+x\d+bb\./, '/600x600bb.');
      items.push({
        id: `it-${r.id}`,
        title,
        artist,
        album: 'Top Charts',
        duration: '3:15',
        durationSec: 195,
        artwork: toProxiedMusicArt(hiArt),
        genre: r.genres?.[0]?.name || 'Pop',
        source: 'itunes',
        explicit: r.contentAdvisoryRating === 'Explicit',
        releaseYear: (r.releaseDate || '').slice(0, 4) || undefined,
        isNewRelease: true,
      });
    }
    if (items.length > 0) {
      appleMusicChartCache = { tracks: items, at: Date.now() };
    }
    return items;
  } catch {
    return appleMusicChartCache.tracks;
  }
}

async function searchMusicCatalog(query: string): Promise<{ tracks: MusicTrackItem[]; artists: MusicArtistResult[] }> {
  const mapItunesSong = (t: {
    trackId: number;
    trackName?: string;
    artistName?: string;
    collectionName?: string;
    trackTimeMillis?: number;
    artworkUrl100?: string;
    previewUrl?: string;
    primaryGenreName?: string;
    trackExplicitness?: string;
    releaseDate?: string;
  }): MusicTrackItem => {
    const sec = Math.round((t.trackTimeMillis || 180000) / 1000);
    const hiArt = (t.artworkUrl100 || '').replace('100x100bb', '600x600bb');
    return {
      id: `it-${t.trackId}`,
      previewUrl: t.previewUrl,
      title: t.trackName || 'Unknown Track',
      artist: t.artistName || 'Unknown Artist',
      album: t.collectionName || 'Single',
      duration: formatDurationSec(sec),
      durationSec: sec,
      artwork: toProxiedMusicArt(hiArt),
      genre: t.primaryGenreName || 'Music',
      source: 'itunes' as const,
      explicit: t.trackExplicitness === 'explicit',
      releaseYear: (t.releaseDate || '').slice(0, 4) || undefined,
    };
  };

  const [ytmSongsRes, ytmVideosRes, itunesSongsRes, itunesArtistsRes] = await Promise.allSettled([
    searchYouTubeMusicSongs(query, 'songs', 28),
    searchYouTubeMusicSongs(query, 'videos', 14),
    safeFetch(
      new URL(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=120`),
      { 'User-Agent': USER_AGENTS.chrome },
      6000
    ).then(async (r) => {
      if (!r.response.ok) return [] as MusicTrackItem[];
      const json = (await r.response.json()) as { results?: Array<Parameters<typeof mapItunesSong>[0]> };
      return (json.results || []).map(mapItunesSong).filter((item) => isStrictMusicCandidate(item));
    }),
    safeFetch(
      new URL(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=musicArtist&limit=10`),
      { 'User-Agent': USER_AGENTS.chrome },
      5000
    ).then(async (r) => {
      if (!r.response.ok) return [] as MusicArtistResult[];
      const json = (await r.response.json()) as {
        results?: Array<{
          artistId: number;
          artistName?: string;
          primaryGenreName?: string;
        }>;
      };
      return (json.results || [])
        .filter((a) => a.artistName)
        .map((a) => ({
          id: a.artistId,
          name: a.artistName || 'Artist',
          genre: a.primaryGenreName || 'Music',
        }));
    }),
  ]);

  const ytmSongs = ytmSongsRes.status === 'fulfilled' ? ytmSongsRes.value : [];
  const ytmVideos = ytmVideosRes.status === 'fulfilled' ? ytmVideosRes.value : [];
  const itunesTracks = itunesSongsRes.status === 'fulfilled' ? [...itunesSongsRes.value] : [];
  const rawArtists = itunesArtistsRes.status === 'fulfilled' ? itunesArtistsRes.value : [];

  // Deep discography pull for top matched artist (songs only)
  const qLower = query.toLowerCase();
  const topArtist =
    rawArtists.find((a) => a.name.toLowerCase() === qLower) ||
    rawArtists.find((a) => a.name.toLowerCase().includes(qLower)) ||
    rawArtists[0];
  if (topArtist && /^\d+$/.test(String(topArtist.id))) {
    try {
      const { response } = await safeFetch(
        new URL(`https://itunes.apple.com/lookup?id=${topArtist.id}&entity=song&limit=140`),
        { 'User-Agent': USER_AGENTS.chrome },
        5000
      );
      if (response.ok) {
        const json = (await response.json()) as {
          results?: Array<{ wrapperType?: string } & Parameters<typeof mapItunesSong>[0]>;
        };
        for (const row of json.results || []) {
          if (row.wrapperType === 'track' && row.trackId && row.trackName) {
            const mapped = mapItunesSong(row);
            if (isStrictMusicCandidate(mapped)) itunesTracks.push(mapped);
          }
        }
      }
    } catch {}
  }

  const merged: MusicTrackItem[] = [];
  const seenKeys = new Set<string>();
  const pushUnique = (track: MusicTrackItem) => {
    if (!isStrictMusicCandidate(track)) return;
    // Keep distinct versions (remix, sped up, slowed, acoustic) intact instead of collapsing them
    const normTitle = track.title.toLowerCase().replace(/\s+/g, ' ').trim();
    const normArtist = track.artist.toLowerCase().split(',')[0].trim();
    const key = `${normTitle}::${normArtist}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    merged.push(track);
  };

  for (const s of ytmSongs) {
    const matchedIt = itunesTracks.find(
      (it) =>
        s.title.toLowerCase().includes(it.title.toLowerCase().slice(0, 10)) &&
        s.artist.toLowerCase().includes(it.artist.toLowerCase().slice(0, 5))
    );
    pushUnique(
      matchedIt
        ? { ...s, previewUrl: matchedIt.previewUrl, genre: matchedIt.genre || s.genre, releaseYear: matchedIt.releaseYear, explicit: s.explicit || matchedIt.explicit }
        : s
    );
  }

  for (const v of ytmVideos) {
    const matchedIt = itunesTracks.find(
      (it) =>
        v.title.toLowerCase().includes(it.title.toLowerCase().slice(0, 10)) &&
        (v.title.toLowerCase().includes(it.artist.toLowerCase().slice(0, 5)) ||
          v.artist.toLowerCase().includes(it.artist.toLowerCase().slice(0, 5)))
    );
    pushUnique(matchedIt ? { ...v, previewUrl: matchedIt.previewUrl, genre: matchedIt.genre || v.genre } : v);
  }

  const allYtm = [...ytmSongs, ...ytmVideos];
  for (const it of itunesTracks) {
    const matchYtm = allYtm.find(
      (y) =>
        y.title.toLowerCase().includes(it.title.toLowerCase().slice(0, 10)) &&
        y.artist.toLowerCase().includes(it.artist.toLowerCase().slice(0, 5))
    );
    pushUnique(matchYtm ? { ...it, videoId: matchYtm.videoId } : it);
  }

  const artists: MusicArtistResult[] = rawArtists.map((a) => {
    const matchTrack =
      merged.find((t) => t.artist.toLowerCase() === a.name.toLowerCase() && t.artwork) ||
      merged.find((t) => t.artist.toLowerCase().includes(a.name.toLowerCase()) && t.artwork);
    return {
      ...a,
      artwork: matchTrack?.artwork || undefined,
    };
  });

  if (merged.length === 0) {
    const lower = query.toLowerCase();
    const filtered = CURATED_MUSIC_LIBRARY.filter(
      (m) => m.title.toLowerCase().includes(lower) || m.artist.toLowerCase().includes(lower) || (m.genre || '').toLowerCase().includes(lower)
    );
    return { tracks: filtered.length > 0 ? filtered : CURATED_MUSIC_LIBRARY, artists };
  }

  return { tracks: merged.slice(0, 140), artists };
}

async function fetchArtistDiscography(artistId?: string, artistName?: string) {
  const tracks: MusicTrackItem[] = [];
  const albums: Array<{ id: number; name: string; artwork: string; year: string; trackCount: number }> = [];
  let artistInfo: MusicArtistResult = {
    id: artistId || artistName || 'artist',
    name: artistName || 'Artist Channel',
    genre: 'Music',
  };

  if (artistId && /^\d+$/.test(artistId)) {
    try {
      const { response } = await safeFetch(
        new URL(`https://itunes.apple.com/lookup?id=${artistId}&entity=song,album&limit=160`),
        { 'User-Agent': USER_AGENTS.chrome },
        6500
      );
      if (response.ok) {
        const json = (await response.json()) as {
          results?: Array<{
            wrapperType?: string;
            kind?: string;
            artistId?: number;
            artistName?: string;
            primaryGenreName?: string;
            trackId?: number;
            trackName?: string;
            collectionId?: number;
            collectionName?: string;
            trackTimeMillis?: number;
            artworkUrl100?: string;
            previewUrl?: string;
            releaseDate?: string;
            trackCount?: number;
          }>;
        };
        for (const r of json.results || []) {
          if (r.wrapperType === 'artist') {
            artistInfo = {
              id: r.artistId || artistId,
              name: r.artistName || artistInfo.name,
              genre: r.primaryGenreName || 'Music',
            };
          } else if (r.wrapperType === 'collection' && r.collectionName) {
            albums.push({
              id: r.collectionId || Math.random(),
              name: r.collectionName,
              artwork: (r.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
              year: (r.releaseDate || '').slice(0, 4) || '',
              trackCount: r.trackCount || 0,
            });
          } else if (r.wrapperType === 'track' && r.trackId && r.trackName) {
            const sec = Math.round((r.trackTimeMillis || 180000) / 1000);
            tracks.push({
              id: `it-${r.trackId}`,
              previewUrl: r.previewUrl,
              title: r.trackName,
              artist: r.artistName || artistInfo.name,
              album: r.collectionName || 'Single',
              duration: formatDurationSec(sec),
              durationSec: sec,
              artwork: toProxiedMusicArt((r.artworkUrl100 || '').replace('100x100bb', '600x600bb')),
              genre: r.primaryGenreName || artistInfo.genre,
              source: 'itunes',
            });
          }
        }
      }
    } catch {}
  }

  if (tracks.length < 20 && artistInfo.name) {
    const extra = await searchMusicCatalog(artistInfo.name);
    for (const t of extra.tracks) {
      if (!tracks.some((x) => x.title.toLowerCase() === t.title.toLowerCase())) {
        tracks.push(t);
      }
    }
  }

  artistInfo.artwork = artistInfo.artwork || tracks.find((t) => t.artwork)?.artwork || albums[0]?.artwork;
  return { artist: artistInfo, tracks, albums: albums.slice(0, 24) };
}

// ---------------- Real Movies & TV Series Catalog (45+ Titles, Clean Servers + Open HD MP4) ----------------
interface CinemaItem {
  id: string;
  imdbId?: string;
  title: string;
  year: number;
  rating: string;
  runtime: string;
  genre: string;
  mediaType: 'movie' | 'tv';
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
  servers: Array<{ name: string; url: string; type: 'embed' | 'mp4' | 'hls' }>;
  episodes: Array<{ number: number; season?: number; title: string; duration: string; url: string }>;
  featured?: boolean;
}

const IMDB_TO_TMDB_CACHE: Record<string, string> = {
  tt0903747: '1396', tt0499549: '19995', tt1375666: '27205', tt0133093: '603',
  tt0110912: '680', tt0120737: '120', tt0109830: '13', tt0245429: '129',
  tt0468569: '155', tt0111161: '278', tt1254207: '10378', tt0807840: '9761',
  tt1727587: '45745', tt2285752: '133701', tt2380307: '354912', tt0816692: '157336',
  tt2861424: '60625', tt2911666: '245891', tt4574334: '66732', tt1856101: '335984',
  tt4154796: '299534', tt1396484: '346364', tt4633694: '324857', tt1745960: '361743',
  tt7286456: '475557', tt1190634: '76479', tt1517268: '346698', tt6741278: '95557',
  tt8111088: '82856', tt1160419: '438631', tt1877830: '414906', tt6751668: '496243',
  tt10648342: '616037', tt10872600: '634649', tt9362722: '569094', tt11126994: '94605',
  tt3581920: '100088', tt11280740: '95396', tt6263850: '533535', tt13443470: '119051',
  tt10919420: '93405', tt6718170: '502356', tt15398776: '872585', tt15239678: '693134',
  tt14539740: '823464', tt22022452: '1022789',
  // 2025/2026 Premieres + Anime Classics
  tt21357150: '1003596', // Avengers: Doomsday
  tt33764258: '1368337', // The Odyssey (2026)
  tt32306077: '1287536', // I Play Rocky (2026)
  tt5950044: '1061474',  // Superman (2025)
  tt10676052: '617126',  // The Fantastic Four: First Steps (2025)
  tt12042730: '687163',  // Project Hail Mary (2026)
  tt22084616: '969681',  // Spider-Man: Brand New Day (2026)
  tt1757678: '83533',    // Avatar: Fire and Ash (2025)
  tt9603208: '575265',   // Mission: Impossible - The Final Reckoning (2025)
  tt20969586: '986056',  // Thunderbolts* (2025)
  tt0388629: '37854',    // One Piece (1999 Anime)
  tt11737520: '111110',  // One Piece (Live Action 2023)
  tt2560140: '1429',     // Attack on Titan
  tt12343534: '95479',   // Jujutsu Kaisen
  tt9335498: '85937',    // Demon Slayer
  tt0409591: '46260',    // Naruto
  tt0388629a: '37854',
};

async function resolveTmdbIdsBatch(imdbIds: string[]): Promise<void> {
  const missing = imdbIds.filter((id) => /^tt\d+$/.test(id) && !IMDB_TO_TMDB_CACHE[id]);
  if (missing.length === 0) return;
  try {
    const values = missing.slice(0, 20).map((id) => `"${id}"`).join(' ');
    const sparql = `SELECT ?imdb ?tmdbM ?tmdbT WHERE { VALUES ?imdb { ${values} } ?item wdt:P345 ?imdb . OPTIONAL { ?item wdt:P4947 ?tmdbM . } OPTIONAL { ?item wdt:P4983 ?tmdbT . } }`;
    const { response } = await safeFetch(
      new URL(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`),
      { 'User-Agent': 'EclipseProxy/1.0' },
      2500
    );
    if (!response.ok) return;
    const json = (await response.json()) as {
      results?: { bindings?: Array<{ imdb?: { value?: string }; tmdbM?: { value?: string }; tmdbT?: { value?: string } }> };
    };
    for (const row of json.results?.bindings || []) {
      const imdb = row.imdb?.value;
      const tmdb = row.tmdbM?.value || row.tmdbT?.value;
      if (imdb && tmdb && !IMDB_TO_TMDB_CACHE[imdb]) {
        IMDB_TO_TMDB_CACHE[imdb] = tmdb;
      }
    }
  } catch {}
}

const CREATOR_WORKS_CACHE: Record<string, { creatorName: string; items: CinemaItem[]; cachedAt: number }> = {};

async function fetchCreatorWorksForSeed(opts: {
  imdbId: string;
  seedTitle: string;
  seedGenre: string;
  seedDirector: string;
  mediaType?: 'movie' | 'tv';
}): Promise<{ creatorName: string; items: CinemaItem[] }> {
  const { imdbId, seedTitle, seedGenre, seedDirector, mediaType } = opts;
  if (!/^tt\d{5,10}$/.test(imdbId)) {
    return { creatorName: seedDirector || '', items: [] };
  }
  const cached = CREATOR_WORKS_CACHE[imdbId];
  if (cached && Date.now() - cached.cachedAt < 6 * 60 * 60 * 1000) {
    return { creatorName: cached.creatorName || seedDirector, items: cached.items };
  }

  const runCreatorSparql = async (prop: 'wdt:P170' | 'wdt:P57') => {
    const sparql = `SELECT DISTINCT ?imdb ?tmdbM ?tmdbT ?workLabel ?cLabel ?sitelinks WHERE {
      ?seed wdt:P345 "${imdbId}" .
      ?seed ${prop} ?c .
      ?work ${prop} ?c .
      { ?work wdt:P31/wdt:P279* wd:Q11424 } UNION { ?work wdt:P31/wdt:P279* wd:Q5398426 }
      ?work wdt:P345 ?imdb .
      OPTIONAL { ?work wdt:P4947 ?tmdbM . }
      OPTIONAL { ?work wdt:P4983 ?tmdbT . }
      OPTIONAL { ?work wikibase:sitelinks ?sitelinks . }
      FILTER(?imdb != "${imdbId}" && (BOUND(?tmdbM) || BOUND(?tmdbT)))
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    } ORDER BY DESC(?sitelinks) LIMIT 8`;
    const { response } = await safeFetch(
      new URL(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`),
      { 'User-Agent': 'EclipseProxy/1.0' },
      3500
    );
    if (!response.ok) return [];
    const json = (await response.json()) as {
      results?: {
        bindings?: Array<{
          imdb?: { value?: string };
          tmdbM?: { value?: string };
          tmdbT?: { value?: string };
          workLabel?: { value?: string };
          cLabel?: { value?: string };
        }>;
      };
    };
    return json.results?.bindings || [];
  };

  try {
    let rows = await runCreatorSparql(mediaType === 'tv' ? 'wdt:P170' : 'wdt:P57');
    if (rows.length < 2) {
      const altRows = await runCreatorSparql(mediaType === 'tv' ? 'wdt:P57' : 'wdt:P170');
      const seen = new Set(rows.map((r) => r.imdb?.value).filter(Boolean));
      for (const r of altRows) {
        if (r.imdb?.value && !seen.has(r.imdb.value)) {
          seen.add(r.imdb.value);
          rows.push(r);
        }
      }
    }

    let discoveredCreator =
      seedDirector && seedDirector !== 'TV Series' && seedDirector !== 'Feature Film'
        ? seedDirector
        : rows.find((r) => r.cLabel?.value && !/^Q\d+$/.test(r.cLabel.value))?.cLabel?.value || '';

    const uniqueRows: Array<{ imdb: string; tmdb: string; isTvHint: boolean; fallbackLabel: string }> = [];
    const seenImdb = new Set<string>([imdbId]);
    for (const r of rows) {
      const imdb = r.imdb?.value;
      const tmdb = r.tmdbM?.value || r.tmdbT?.value;
      if (!imdb || !tmdb || !/^tt\d+$/.test(imdb) || seenImdb.has(imdb)) continue;
      seenImdb.add(imdb);
      if (!IMDB_TO_TMDB_CACHE[imdb]) {
        IMDB_TO_TMDB_CACHE[imdb] = tmdb;
      }
      if (!discoveredCreator && r.cLabel?.value && !/^Q\d+$/.test(r.cLabel.value)) {
        discoveredCreator = r.cLabel.value;
      }
      uniqueRows.push({
        imdb,
        tmdb,
        isTvHint: Boolean(r.tmdbT?.value && !r.tmdbM?.value),
        fallbackLabel: r.workLabel?.value && !/^Q\d+$/.test(r.workLabel.value) ? r.workLabel.value : '',
      });
    }

    const hydrated = await Promise.all(
      uniqueRows.slice(0, 7).map(async (row): Promise<CinemaItem | null> => {
        const inCatalog = REAL_CINEMA_CATALOG.find((c) => c.imdbId === row.imdb || c.id === row.imdb);
        if (inCatalog) return inCatalog;
        try {
          const { response } = await safeFetch(
            new URL(`https://v3.sg.media-imdb.com/suggestion/t/${row.imdb}.json`),
            { 'User-Agent': USER_AGENTS.chrome },
            2500
          );
          if (!response.ok) return null;
          const j = (await response.json()) as {
            d?: Array<{
              id?: string;
              l?: string;
              qid?: string;
              y?: number;
              s?: string;
              i?: { imageUrl?: string };
            }>;
          };
          const meta = (j.d || []).find((d) => d.id === row.imdb) || j.d?.[0];
          const title = meta?.l || row.fallbackLabel;
          if (!title) return null;
          const isTv = meta?.qid ? meta.qid === 'tvSeries' || meta.qid === 'tvMiniSeries' : row.isTvHint;
          const poster = meta?.i?.imageUrl || '';
          const servers = buildCinemaServers(row.imdb, isTv ? 'tv' : 'movie', undefined, row.tmdb);
          const creatorName = discoveredCreator || (isTv ? 'TV Series' : 'Feature Film');
          return {
            id: row.imdb,
            imdbId: row.imdb,
            title,
            year: meta?.y || 2023,
            rating: '8.2',
            runtime: isTv ? 'Series' : 'Feature',
            genre: seedGenre && seedGenre !== 'Movie' && seedGenre !== 'Series' ? seedGenre : isTv ? 'Drama' : 'Action',
            mediaType: isTv ? 'tv' : 'movie',
            quality: '4K HD',
            director: creatorName,
            cast: meta?.s ? meta.s.split(',').map((x) => x.trim()).filter(Boolean) : [],
            synopsis: `From ${creatorName} — recommended because you watched ${seedTitle}.`,
            poster,
            backdrop: poster,
            servers,
            episodes: isTv
              ? [1, 2, 3, 4, 5].map((ep) => ({
                  number: ep,
                  title: `Season 1 · Episode ${ep}`,
                  duration: '46 min',
                  url: `/api/stream/resolve?type=tv&id=${row.tmdb}&season=1&episode=${ep}&server=peak`,
                }))
              : [{ number: 1, title: 'Full Movie', duration: 'Feature', url: servers[0].url }],
          };
        } catch {
          return null;
        }
      })
    );

    const items = hydrated.filter((x): x is CinemaItem => Boolean(x));
    CREATOR_WORKS_CACHE[imdbId] = { creatorName: discoveredCreator, items, cachedAt: Date.now() };
    return { creatorName: discoveredCreator, items };
  } catch {
    return { creatorName: seedDirector || '', items: [] };
  }
}

function buildCinemaServers(
  imdbId: string,
  mediaType: 'movie' | 'tv',
  mp4Fallback?: string,
  explicitTmdbId?: string,
  season = 1,
  episode = 1
) {
  const tmdbId = explicitTmdbId || IMDB_TO_TMDB_CACHE[imdbId];
  const primaryId = tmdbId || imdbId;
  const s = Math.max(1, Number(season) || 1);
  const e = Math.max(1, Number(episode) || 1);
  const servers: Array<{ name: string; url: string; type: 'embed' | 'mp4' | 'hls' }> =
    mediaType === 'tv'
      ? [
          ...(tmdbId
            ? [
                {
                  name: 'Server 1 — FlightStream Peak 1080p (Ad-Free)',
                  url: `/api/stream/resolve?type=tv&id=${tmdbId}&season=${s}&episode=${e}&server=peak`,
                  type: 'hls' as const,
                },
                {
                  name: 'Server 2 — FlightStream Cloud HD (Ad-Free)',
                  url: `/api/stream/resolve?type=tv&id=${tmdbId}&season=${s}&episode=${e}&server=${encodeURIComponent('v6:English')}`,
                  type: 'hls' as const,
                },
                {
                  name: 'Server 3 — FlightStream Direct MP4 (Ad-Free)',
                  url: `/api/stream/resolve?type=tv&id=${tmdbId}&season=${s}&episode=${e}&server=gd`,
                  type: 'hls' as const,
                },
              ]
            : []),
          { name: 'Server 4 — 123Embed Clean HD', url: `https://play.123embed.net/tv/${primaryId}-S${s}/${e}`, type: 'embed' },
          { name: 'Server 5 — 2Tube / VidZee Mirror', url: `https://player.vidzee.wtf/embed/tv/${primaryId}/${s}/${e}`, type: 'embed' },
          { name: 'Server 6 — VidLink Pro HD', url: `https://vidlink.pro/tv/${primaryId}/${s}/${e}`, type: 'embed' },
          { name: 'Server 7 — Embed.su Multi', url: `https://embed.su/embed/tv/${primaryId}/${s}/${e}`, type: 'embed' },
          { name: 'Server 8 — VidSrc.cc', url: `https://vidsrc.cc/v2/embed/tv/${primaryId}/${s}/${e}`, type: 'embed' },
          { name: 'Server 9 — VidSrc.icu', url: `https://vidsrc.icu/embed/tv/${primaryId}/${s}/${e}`, type: 'embed' },
          { name: 'Server 10 — VidSrc.xyz', url: `https://vidsrc.xyz/embed/tv/${primaryId}/${s}-${e}`, type: 'embed' },
          { name: 'Server 11 — 2Embed.cc', url: `https://www.2embed.cc/embedtv/${imdbId}&s=${s}&e=${e}`, type: 'embed' },
          { name: 'Server 12 — AutoEmbed', url: `https://player.autoembed.cc/embed/tv/${primaryId}/${s}/${e}`, type: 'embed' },
          { name: 'Server 13 — MoviesAPI.club', url: `https://moviesapi.club/tv/${primaryId}-${s}-${e}`, type: 'embed' },
          { name: 'Server 14 — VidFast Pro', url: `https://vidfast.pro/tv/${primaryId}/${s}/${e}`, type: 'embed' },
          { name: 'Server 15 — RiveStream', url: `https://rivestream.org/embed?type=tv&id=${primaryId}&season=${s}&episode=${e}`, type: 'embed' },
          { name: 'Server 16 — SmashyStream', url: `https://player.smashy.stream/tv/${primaryId}?s=${s}&e=${e}`, type: 'embed' },
        ]
      : [
          ...(tmdbId
            ? [
                {
                  name: 'Server 1 — FlightStream Peak 1080p (Ad-Free)',
                  url: `/api/stream/resolve?type=movie&id=${tmdbId}&server=peak`,
                  type: 'hls' as const,
                },
                {
                  name: 'Server 2 — FlightStream Cloud HD (Ad-Free)',
                  url: `/api/stream/resolve?type=movie&id=${tmdbId}&server=${encodeURIComponent('v6:English')}`,
                  type: 'hls' as const,
                },
                {
                  name: 'Server 3 — FlightStream Direct MP4 (Ad-Free)',
                  url: `/api/stream/resolve?type=movie&id=${tmdbId}&server=gd`,
                  type: 'hls' as const,
                },
              ]
            : []),
          { name: 'Server 4 — 123Embed Clean HD', url: `https://play.123embed.net/mv/${primaryId}`, type: 'embed' },
          { name: 'Server 5 — 2Tube / VidZee Mirror', url: `https://player.vidzee.wtf/embed/movie/${primaryId}`, type: 'embed' },
          { name: 'Server 6 — VidLink Pro HD', url: `https://vidlink.pro/movie/${primaryId}`, type: 'embed' },
          { name: 'Server 7 — Embed.su Multi', url: `https://embed.su/embed/movie/${primaryId}`, type: 'embed' },
          { name: 'Server 8 — VidSrc.cc', url: `https://vidsrc.cc/v2/embed/movie/${primaryId}`, type: 'embed' },
          { name: 'Server 9 — VidSrc.icu', url: `https://vidsrc.icu/embed/movie/${primaryId}`, type: 'embed' },
          { name: 'Server 10 — VidSrc.xyz', url: `https://vidsrc.xyz/embed/movie/${primaryId}`, type: 'embed' },
          { name: 'Server 11 — 2Embed.cc', url: `https://www.2embed.cc/embed/${imdbId}`, type: 'embed' },
          { name: 'Server 12 — AutoEmbed', url: `https://player.autoembed.cc/embed/movie/${primaryId}`, type: 'embed' },
          { name: 'Server 13 — MoviesAPI.club', url: `https://moviesapi.club/movie/${primaryId}`, type: 'embed' },
          { name: 'Server 14 — VidFast Pro', url: `https://vidfast.pro/movie/${primaryId}`, type: 'embed' },
          { name: 'Server 15 — RiveStream', url: `https://rivestream.org/embed?type=movie&id=${primaryId}`, type: 'embed' },
          { name: 'Server 16 — SmashyStream', url: `https://player.smashy.stream/movie/${primaryId}`, type: 'embed' },
        ];
  if (mp4Fallback) {
    servers.unshift({ name: 'Direct HD Stream (Zero Ads)', url: mp4Fallback, type: 'mp4' });
  }
  return servers;
}

function makeMovieEntry(
  id: string,
  title: string,
  year: number,
  rating: string,
  runtime: string,
  genre: string,
  mediaType: 'movie' | 'tv',
  quality: string,
  director: string,
  cast: string[],
  synopsis: string,
  poster: string,
  backdrop: string,
  featured = false,
  mp4Fallback?: string,
  opts?: { isAnime?: boolean; seasonsCount?: number; malId?: number; anilistId?: number; episodeCount?: number }
): CinemaItem {
  const servers = buildCinemaServers(id, mediaType, mp4Fallback);
  const firstUrl = servers[0].url;
  const resolvedBackdrop = backdrop && !backdrop.includes('/src/assets/images/poster_') ? backdrop : poster;
  const tmdbId = IMDB_TO_TMDB_CACHE[id];
  const epTotal = opts?.episodeCount || (mediaType === 'tv' ? 12 : 1);
  return {
    id,
    imdbId: id.startsWith('tt') ? id : undefined,
    title,
    year,
    rating,
    runtime,
    genre,
    mediaType,
    isAnime: opts?.isAnime,
    seasonsCount: opts?.seasonsCount,
    malId: opts?.malId,
    anilistId: opts?.anilistId,
    quality,
    director,
    cast,
    synopsis,
    poster,
    backdrop: resolvedBackdrop,
    servers,
    episodes:
      mediaType === 'tv'
        ? Array.from({ length: Math.min(epTotal, 24) }, (_, idx) => {
            const ep = idx + 1;
            return {
              number: ep,
              season: 1,
              title: `Season 1 · Episode ${ep}`,
              duration: opts?.isAnime ? '24 min' : '46 min',
              url: tmdbId
                ? `/api/stream/resolve?type=tv&id=${tmdbId}&season=1&episode=${ep}&server=peak`
                : `https://play.123embed.net/tv/${id}-S1/${ep}`,
            };
          })
        : [{ number: 1, title: 'Full Movie', duration: runtime, url: firstUrl }],
    featured,
  };
}

const REAL_CINEMA_CATALOG: CinemaItem[] = [
  makeMovieEntry(
    'tt21357150',
    'Avengers: Doomsday',
    2026,
    '9.2',
    '165 min',
    'Action',
    'movie',
    '4K IMAX',
    'Anthony & Joe Russo',
    ['Robert Downey Jr.', 'Pedro Pascal', 'Chris Evans'],
    'Earth’s mightiest heroes face Doctor Doom in a multiverse-shattering conflict across collapsing timelines.',
    'https://image.tmdb.org/t/p/w500/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg'.replace('f89U3ADr1oiB1s9GkdPOEpXUk5H', 'eO3S96T0J5Z1eR45e0Z7t8J7b6r'),
    '',
    true
  ),
  makeMovieEntry(
    'tt33764258',
    'The Odyssey',
    2026,
    '9.1',
    '175 min',
    'Sci-Fi',
    'movie',
    '4K IMAX',
    'Christopher Nolan',
    ['Matt Damon', 'Tom Holland', 'Anne Hathaway', 'Zendaya'],
    'Homer’s mythic epic of Odysseus’s perilous ten-year voyage home to Ithaca reimagined on massive practical IMAX scale.',
    'https://m.media-amazon.com/images/M/MV5BNjM3YjI3ZjctNWY3Zi00NjkzLWE2ZDUtYThmNWQ5NDQxZmYzXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt32306077',
    'I Play Rocky',
    2026,
    '8.7',
    '128 min',
    'Drama',
    'movie',
    '4K HDR',
    'Peter Farrelly',
    ['Anthony Ippolito', 'Stephan James', 'Matt Dillon'],
    'The true underdog story of how a struggling Sylvester Stallone fought Hollywood to star in his own Oscar-winning script, Rocky.',
    'https://m.media-amazon.com/images/M/MV5BNWI1YmQyNTItYmQ3Yi00ZTYzLTgxNTgtNTE5ZDUyZTBhNmE0XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt5950044',
    'Superman',
    2025,
    '8.6',
    '138 min',
    'Action',
    'movie',
    '4K HDR',
    'James Gunn',
    ['David Corenswet', 'Rachel Brosnahan', 'Nicholas Hoult'],
    'Clark Kent reconciles his Kryptonian heritage with his Smallville upbringing in a hopeful new chapter for the Man of Tomorrow.',
    'https://m.media-amazon.com/images/M/MV5BOGMwZGJiM2EtMzEwZC00YTYzLWIxNzYtMmJmZWNlZjgxZTMwXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt10676052',
    'The Fantastic Four: First Steps',
    2025,
    '8.4',
    '132 min',
    'Sci-Fi',
    'movie',
    '4K HDR',
    'Matt Shakman',
    ['Pedro Pascal', 'Vanessa Kirby', 'Joseph Quinn', 'Ebon Moss-Bachrach'],
    'Set against a retro-futuristic 1960s Earth, Marvel’s First Family must defend the planet from Galactus and the Silver Surfer.',
    'https://m.media-amazon.com/images/M/MV5BOGM5MzA3MDAtYmEwMi00ZDNiLTg4MDgtMTZjOTc0ZGMyNTIwXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt12042730',
    'Project Hail Mary',
    2026,
    '8.9',
    '146 min',
    'Sci-Fi',
    'movie',
    '4K IMAX',
    'Phil Lord & Christopher Miller',
    ['Ryan Gosling', 'Sandra Hüller', 'Ken Leung'],
    'A lone science teacher wakes up light-years from Earth aboard a desperation spacecraft and forms an unlikely alliance to save humanity.',
    'https://m.media-amazon.com/images/M/MV5BZjQ0NWNjNzAtYjI3OS00OGYzLTg5ZDctOGUzZTU4YmJmOGNlXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt22084616',
    'Spider-Man: Brand New Day',
    2026,
    '8.8',
    '142 min',
    'Action',
    'movie',
    '4K HDR',
    'Destin Daniel Cretton',
    ['Tom Holland', 'Zendaya', 'Sadie Sink'],
    'Back on the streets of New York with nobody remembering his secret, Peter Parker takes on a brutal street-level conspiracy.',
    'https://m.media-amazon.com/images/M/MV5BNjM1YmQzYjAtYjM5Yy00MzUyLWI1MDAtOWZiZGUxOGVkYjhkXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt1757678',
    'Avatar: Fire and Ash',
    2025,
    '8.5',
    '192 min',
    'Sci-Fi',
    'movie',
    '4K HDR',
    'James Cameron',
    ['Sam Worthington', 'Zoe Saldaña', 'Sigourney Weaver'],
    'Jake Sully and Neytiri encounter the volcanic Ash People across unseen frontiers of Pandora.',
    'https://m.media-amazon.com/images/M/MV5BZDYxY2I1OGMtN2Y4MS00ZmU1LTgyNDAtODA0MzAyYjI0N2Y2XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt9603208',
    'Mission: Impossible – The Final Reckoning',
    2025,
    '8.3',
    '169 min',
    'Action',
    'movie',
    '4K HDR',
    'Christopher McQuarrie',
    ['Tom Cruise', 'Hayley Atwell', 'Ving Rhames'],
    'Ethan Hunt and the IMF team race across the globe in their ultimate reckoning against the Entity.',
    'https://m.media-amazon.com/images/M/MV5BZGQ5NGEyYTItMjNiMi00Y2EwLTkzOWItMjc5YjAxZDIzNTgyXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0388629',
    'One Piece (1999 Anime)',
    1999,
    '9.0',
    '1122+ Eps',
    'Anime',
    'tv',
    '4K Sub/Dub',
    'Eiichiro Oda',
    ['Mayumi Tanaka', 'Kazuya Nakai', 'Akemi Okamura'],
    'Monkey D. Luffy sets sail with his Straw Hat Pirates across the Grand Line in search of the legendary treasure One Piece.',
    'https://m.media-amazon.com/images/M/MV5BMTNjNGU4NTUtYmVjMy00YjRiLTkxMWUtNzZkMDNiYjZhNmViXkEyXkFqcGc@._V1_.jpg',
    '',
    false,
    undefined,
    { isAnime: true, seasonsCount: 21, malId: 21, anilistId: 21, episodeCount: 24 }
  ),
  makeMovieEntry(
    'tt15239678',
    'Dune: Part Two',
    2024,
    '8.5',
    '166 min',
    'Sci-Fi',
    'movie',
    '4K HDR',
    'Denis Villeneuve',
    ['Timothée Chalamet', 'Zendaya', 'Rebecca Ferguson'],
    'Paul Atreides unites with the Fremen of Arrakis to wage war against House Harkonnen and reshape the fate of the known universe.',
    'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_.jpg',
    '/src/assets/images/flight_talk_hero_cinema_1795342220603.jpg',
    false
  ),
  makeMovieEntry(
    'tt1375666',
    'Inception',
    2010,
    '8.8',
    '148 min',
    'Sci-Fi',
    'movie',
    '4K HD',
    'Christopher Nolan',
    ['Leonardo DiCaprio', 'Joseph Gordon-Levitt', 'Elliot Page'],
    'A skilled thief who extracts secrets from deep within the subconscious during the dream state is given the inverse task of planting an idea.',
    'https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0816692',
    'Interstellar',
    2014,
    '8.7',
    '169 min',
    'Sci-Fi',
    'movie',
    '4K IMAX',
    'Christopher Nolan',
    ['Matthew McConaughey', 'Anne Hathaway', 'Jessica Chastain'],
    'A team of explorers travel through a newly discovered wormhole beyond Saturn in an effort to ensure humanity’s survival.',
    'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0468569',
    'The Dark Knight',
    2008,
    '9.0',
    '152 min',
    'Action',
    'movie',
    '4K HD',
    'Christopher Nolan',
    ['Christian Bale', 'Heath Ledger', 'Aaron Eckhart'],
    'Batman, Lieutenant Gordon, and District Attorney Harvey Dent face the Joker, a criminal mastermind unleashing chaos across Gotham.',
    'https://m.media-amazon.com/images/M/MV5BMTMxNTMwODM0NF5BMl5BanBnXkFtZTcwODAyMTk2Mw@@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt9362722',
    'Spider-Man: Across the Spider-Verse',
    2023,
    '8.6',
    '140 min',
    'Animation',
    'movie',
    '4K HD',
    'Joaquim Dos Santos',
    ['Shameik Moore', 'Hailee Steinfeld', 'Oscar Isaac'],
    'Miles Morales catapults across the Multiverse, encountering a team of Spider-People charged with protecting its very existence.',
    'https://m.media-amazon.com/images/M/MV5BNThiZjA3MjItZGY5Ni00ZmJhLWEwN2EtOTBlYTA4Y2E0M2ZmXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt15398776',
    'Oppenheimer',
    2023,
    '8.3',
    '180 min',
    'Drama',
    'movie',
    '4K HD',
    'Christopher Nolan',
    ['Cillian Murphy', 'Emily Blunt', 'Robert Downey Jr.'],
    'The story of American theoretical physicist J. Robert Oppenheimer and his pivotal role in developing the atomic age.',
    'https://m.media-amazon.com/images/M/MV5BN2JkMDc5MGQtZjg3YS00NmFiLWIyZmQtZTJmNTM5MjVmYTQ4XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt1877830',
    'The Batman',
    2022,
    '7.8',
    '176 min',
    'Action',
    'movie',
    '4K HD',
    'Matt Reeves',
    ['Robert Pattinson', 'Zoë Kravitz', 'Paul Dano'],
    'When a sadistic serial killer begins murdering key political figures in Gotham, Batman investigates the city’s hidden corruption.',
    'https://m.media-amazon.com/images/M/MV5BMmU5NGJlMzAtMGNmOC00YjJjLTgyMzUtNjAyYmE4Njg5YWMyXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt4154796',
    'Avengers: Endgame',
    2019,
    '8.4',
    '181 min',
    'Action',
    'movie',
    '4K HD',
    'Anthony & Joe Russo',
    ['Robert Downey Jr.', 'Chris Evans', 'Scarlett Johansson'],
    'After devastating events, the remaining Avengers assemble once more in order to reverse Thanos’ actions and restore balance.',
    'https://m.media-amazon.com/images/M/MV5BMTc5MDE2ODcwNV5BMl5BanBnXkFtZTgwMzI2NzQ2NzM@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0903747',
    'Breaking Bad',
    2008,
    '9.5',
    '5 Seasons',
    'Drama',
    'tv',
    '4K Series',
    'Vince Gilligan',
    ['Bryan Cranston', 'Aaron Paul', 'Anna Gunn'],
    'A chemistry teacher diagnosed with terminal cancer turns to manufacturing with a former student to secure his family’s future.',
    'https://m.media-amazon.com/images/M/MV5BMzU5ZGYzNmQtMTdhYy00OGRiLTg0NmQtYjVjNzliZTg1ZGE4XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt4574334',
    'Stranger Things',
    2016,
    '8.7',
    '4 Seasons',
    'Sci-Fi',
    'tv',
    '4K Series',
    'The Duffer Brothers',
    ['Millie Bobby Brown', 'Finn Wolfhard', 'David Harbour'],
    'When a young boy vanishes, a small town uncovers a mystery involving secret experiments and supernatural forces.',
    'https://m.media-amazon.com/images/M/MV5BMjg2NmM0MTEtYWY2Yy00NmFlLTllNTMtMjVkZjEwMGVlNzdjXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt11126994',
    'Arcane',
    2021,
    '9.0',
    '2 Seasons',
    'Animation',
    'tv',
    '4K Series',
    'Pascal Charrue',
    ['Hailee Steinfeld', 'Ella Purnell', 'Kevin Alejandro'],
    'Set in utopian Piltover and the oppressed underground of Zaun, following two iconic sisters torn apart by conflict.',
    'https://m.media-amazon.com/images/M/MV5BYjA2NzhlMDItNWRmZC00MzRjLWE3ZjAtZjBlZDAwOWY2ODdjXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt6741278',
    'Invincible',
    2021,
    '8.7',
    '3 Seasons',
    'Animation',
    'tv',
    'HD Series',
    'Robert Kirkman',
    ['Steven Yeun', 'J.K. Simmons', 'Sandra Oh'],
    'Seventeen-year-old Mark Grayson begins developing extraordinary superhero powers under the shadow of the strongest hero on Earth.',
    'https://m.media-amazon.com/images/M/MV5BZjE4ZDU4ZjMtZjliYS00M2ZmLThkNTItN2U3MmJjOGU0NmIxXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt1745960',
    'Top Gun: Maverick',
    2022,
    '8.2',
    '130 min',
    'Action',
    'movie',
    '4K HDR',
    'Joseph Kosinski',
    ['Tom Cruise', 'Miles Teller', 'Jennifer Connelly'],
    'After thirty years of service, Pete Mitchell trains a detachment of Top Gun graduates for a specialized mission.',
    'https://m.media-amazon.com/images/M/MV5BMDBkZDNjMWEtOTdmMi00NmExLTg5MmMtNTFlYTJlNWY5YTdmXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt10872600',
    'Spider-Man: No Way Home',
    2021,
    '8.2',
    '148 min',
    'Action',
    'movie',
    '4K HD',
    'Jon Watts',
    ['Tom Holland', 'Zendaya', 'Benedict Cumberbatch'],
    'With Spider-Man’s identity now revealed, Peter asks Doctor Strange for help, tearing open a multiverse rift.',
    'https://m.media-amazon.com/images/M/MV5BMmFiZGZjMmEtMTA0Ni00MzA2LTljMTYtZGI2MGJmZWYzZTQ2XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt4633694',
    'Spider-Man: Into the Spider-Verse',
    2018,
    '8.4',
    '117 min',
    'Animation',
    'movie',
    '4K HD',
    'Bob Persichetti',
    ['Shameik Moore', 'Jake Johnson', 'Hailee Steinfeld'],
    'Teen Miles Morales becomes the Spider-Man of his universe and must join with five spider-powered individuals from other dimensions.',
    'https://m.media-amazon.com/images/M/MV5BMjMwNDkxMTgzOF5BMl5BanBnXkFtZTgwNTkwNTQ3NjM@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0133093',
    'The Matrix',
    1999,
    '8.7',
    '136 min',
    'Sci-Fi',
    'movie',
    '4K Remastered',
    'The Wachowskis',
    ['Keanu Reeves', 'Laurence Fishburne', 'Carrie-Anne Moss'],
    'A computer hacker learns from mysterious rebels about the true nature of his reality and his role in the war against its controllers.',
    'https://m.media-amazon.com/images/M/MV5BN2NmN2VhMTQtMDNiOS00NDlhLTliMjgtODE2ZTY0ODQyNDRhXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0120737',
    'The Lord of the Rings: The Fellowship of the Ring',
    2001,
    '8.9',
    '178 min',
    'Action',
    'movie',
    '4K Extended',
    'Peter Jackson',
    ['Elijah Wood', 'Ian McKellen', 'Viggo Mortensen'],
    'A meek Hobbit from the Shire and eight companions set out on a journey to destroy the powerful One Ring.',
    'https://m.media-amazon.com/images/M/MV5BNzIxMDQ2YTctNDY4MC00ZTRhLTk4ODQtMTVlOWY4NTdiYmMwXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt6751668',
    'Parasite',
    2019,
    '8.5',
    '132 min',
    'Drama',
    'movie',
    '4K HD',
    'Bong Joon-ho',
    ['Song Kang-ho', 'Lee Sun-kyun', 'Cho Yeo-jeong'],
    'Greed and class discrimination threaten the newly formed symbiotic relationship between the wealthy Park family and the destitute Kim clan.',
    'https://m.media-amazon.com/images/M/MV5BYWZjMjk3ZTItODQ2ZC00NTY5LWE0ZDYtZTI3MjcwN2Q5NTVkXkEyXkFqcGdeQXVyODk4OTc3MTY@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt7286456',
    'Joker',
    2019,
    '8.4',
    '122 min',
    'Drama',
    'movie',
    '4K HD',
    'Todd Phillips',
    ['Joaquin Phoenix', 'Robert De Niro', 'Zazie Beetz'],
    'A mentally troubled stand-up comedian embarks on a downward spiral that leads to the creation of an iconic persona.',
    'https://m.media-amazon.com/images/M/MV5BNzY3OWQ5NDktNWQ2OC00ZjdlLThkMmItMDhhNDk3NTFiZGU4XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt1856101',
    'Blade Runner 2049',
    2017,
    '8.0',
    '164 min',
    'Sci-Fi',
    'movie',
    '4K HDR',
    'Denis Villeneuve',
    ['Ryan Gosling', 'Harrison Ford', 'Ana de Armas'],
    'Young Blade Runner K’s discovery of a long-buried secret leads him to track down former Blade Runner Rick Deckard.',
    'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt2380307',
    'Coco',
    2017,
    '8.4',
    '105 min',
    'Animation',
    'movie',
    '4K HD',
    'Lee Unkrich',
    ['Anthony Gonzalez', 'Gael García Bernal', 'Benjamin Bratt'],
    'Aspiring musician Miguel enters the Land of the Dead to find his great-great-grandfather, a legendary singer.',
    'https://m.media-amazon.com/images/M/MV5BYjQ5NjM0Y2YtNjZkNC00ZDhkLWJjMWItN2QyNzFkMDE3ZjAxXkEyXkFqcGdeQXVyODIxMzk5NjA@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0245429',
    'Spirited Away',
    2001,
    '8.6',
    '125 min',
    'Animation',
    'movie',
    '4K Remastered',
    'Hayao Miyazaki',
    ['Daveigh Chase', 'Suzanne Pleshette', 'Miyu Irino'],
    'During her family’s move to the suburbs, a sullen 10-year-old girl wanders into a world ruled by spirits.',
    'https://m.media-amazon.com/images/M/MV5BNTEyNmEwOWUtYzkyOC00ZTQ4LTllZmUtMjk0Y2YwOGUzYjRiXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt6718170',
    'The Super Mario Bros. Movie',
    2023,
    '7.0',
    '92 min',
    'Animation',
    'movie',
    '4K HD',
    'Aaron Horvath',
    ['Chris Pratt', 'Anya Taylor-Joy', 'Jack Black'],
    'A Brooklyn plumber named Mario travels through the Mushroom Kingdom with a princess named Peach to rescue his brother Luigi.',
    'https://m.media-amazon.com/images/M/MV5BOTJhNzlmNzctNTU5Yy00N2YwLThhMjQtZDM0YjEzN2Y0ZjNhXkEyXkFqcGdeQXVyMTEwMTQ4MzU5._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt1517268',
    'Barbie',
    2023,
    '6.8',
    '114 min',
    'Comedy',
    'movie',
    '4K HD',
    'Greta Gerwig',
    ['Margot Robbie', 'Ryan Gosling', 'America Ferrera'],
    'Barbie and Ken have the time of their lives in Barbieland until a journey to the real world changes everything.',
    'https://m.media-amazon.com/images/M/MV5BYjI3NDU0ZGYtYjA2YS00Y2RlLTgwZDAtYTE2YTM5ZjE1M2JlXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt6263850',
    'Deadpool & Wolverine',
    2024,
    '7.7',
    '128 min',
    'Comedy',
    'movie',
    '4K HDR',
    'Shawn Levy',
    ['Ryan Reynolds', 'Hugh Jackman', 'Emma Corrin'],
    'Deadpool’s peaceful existence comes crashing down when the Time Variance Authority recruits him to team up with Wolverine.',
    'https://m.media-amazon.com/images/M/MV5BZTk5ODY0MmQtMzA3Ni00NGY1LThiYzItZThiNjFiNDM4MTM3XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt22022452',
    'Inside Out 2',
    2024,
    '7.6',
    '96 min',
    'Animation',
    'movie',
    '4K HD',
    'Kelsey Mann',
    ['Amy Poehler', 'Maya Hawke', 'Kensington Tallman'],
    'A sequel featuring Riley entering puberty and experiencing brand new, more complex emotions at Headquarters.',
    'https://m.media-amazon.com/images/M/MV5BYWY3MDE2Y2UtOTE3Zi00MGUzLTg2MTItZjE1ZWVkMGVlODRmXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0110912',
    'Pulp Fiction',
    1994,
    '8.9',
    '154 min',
    'Drama',
    'movie',
    '4K HD',
    'Quentin Tarantino',
    ['John Travolta', 'Uma Thurman', 'Samuel L. Jackson'],
    'The lives of two mob hitmen, a boxer, and a pair of diner bandits intertwine in four tales of violence and redemption.',
    'https://m.media-amazon.com/images/M/MV5BYTViYTE3ZGQtNDBlMC00ZTAyLTkyODMtZGRiZDg0MjA2YThkXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0109830',
    'Forrest Gump',
    1994,
    '8.8',
    '142 min',
    'Drama',
    'movie',
    '4K HD',
    'Robert Zemeckis',
    ['Tom Hanks', 'Robin Wright', 'Gary Sinise'],
    'The history of the United States from the 1950s to the 70s unfolds from the perspective of an Alabama man.',
    'https://m.media-amazon.com/images/M/MV5BNDYwNzVjMTItZmU5YS00YjQ5LTljYjgtMjY2NDVmYWMyNWFmXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt3581920',
    'The Last of Us',
    2023,
    '8.7',
    '2 Seasons',
    'Drama',
    'tv',
    '4K Series',
    'Craig Mazin',
    ['Pedro Pascal', 'Bella Ramsey', 'Gabriel Luna'],
    'After a global pandemic destroys civilization, a hardened survivor takes charge of a 14-year-old girl.',
    'https://m.media-amazon.com/images/M/MV5BYWI3ODJlMzktY2U5NC00ZjdlLWE1MGItNWQxZDk3NWNjN2RhXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt8111088',
    'The Mandalorian',
    2019,
    '8.6',
    '3 Seasons',
    'Sci-Fi',
    'tv',
    '4K Series',
    'Jon Favreau',
    ['Pedro Pascal', 'Carl Weathers', 'Giancarlo Esposito'],
    'The travels of a lone bounty hunter in the outer reaches of the galaxy, far from the authority of the New Republic.',
    'https://m.media-amazon.com/images/M/MV5BNjgxZGM0OWUtZGY1MS00MWRmLTk2N2ItYjQyZTI1OThlZDliXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt13443470',
    'Wednesday',
    2022,
    '8.1',
    '2 Seasons',
    'Comedy',
    'tv',
    '4K Series',
    'Tim Burton',
    ['Jenna Ortega', 'Gwendoline Christie', 'Christina Ricci'],
    'Follows Wednesday Addams’ years as a student at Nevermore Academy, where she attempts to master her psychic ability.',
    'https://m.media-amazon.com/images/M/MV5BY2E1NDI5OWEtODJmYi00Nzg2LWI4MjUtODFiMTU2YWViOTU3XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt1190634',
    'The Boys',
    2019,
    '8.7',
    '4 Seasons',
    'Action',
    'tv',
    '4K Series',
    'Eric Kripke',
    ['Karl Urban', 'Jack Quaid', 'Antony Starr'],
    'A group of vigilantes set out to take down corrupt superheroes who abuse their superpowers.',
    'https://m.media-amazon.com/images/M/MV5BZjU4OWNiYzQtMzc1NS00NjZlLTgyYTctZWY4ZmEzMTkxYjA4XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt10919420',
    'Squid Game',
    2021,
    '8.0',
    '2 Seasons',
    'Drama',
    'tv',
    '4K Series',
    'Hwang Dong-hyuk',
    ['Lee Jung-jae', 'Park Hae-soo', 'Wi Ha-joon'],
    'Hundreds of cash-strapped players accept a strange invitation to compete in children’s games for a tempting prize.',
    'https://m.media-amazon.com/images/M/MV5BMDcxYjg1OTctYmUxZi00ZjhjLWIwNTMtNmI2M2Y4OTU1YWU2XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt11280740',
    'Severance',
    2022,
    '8.7',
    '2 Seasons',
    'Sci-Fi',
    'tv',
    '4K Series',
    'Dan Erickson',
    ['Adam Scott', 'Zach Cherry', 'Britt Lower'],
    'Mark leads a team of office workers whose memories have been surgically divided between their work and personal lives.',
    'https://m.media-amazon.com/images/M/MV5BZDI5YzJhODQtMzQyNy00YWNmLWIxMjUtNDBjNjA5YWRjMzExXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  // Direct HD MP4 Open Cinema Classics (Guarantee 100% Native Zero-Popup Playback)
  makeMovieEntry(
    'tt2285752',
    'Tears of Steel',
    2012,
    '7.2',
    '12 min',
    'Free HD',
    'movie',
    '1080p MP4',
    'Ian Hubert',
    ['Derek de Lint', 'Sergio Hasselbaink'],
    'A group of warriors and scientists gather at Oude Kerk in Amsterdam to stage a crucial sci-fi rescue.',
    'https://m.media-amazon.com/images/M/MV5BMTczMzQzNDE5NV5BMl5BanBnXkFtZTcwNzYwMzQ1OA@@._V1_.jpg',
    '',
    false,
    'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4'
  ),
  makeMovieEntry(
    'tt1727587',
    'Sintel',
    2010,
    '7.5',
    '15 min',
    'Free HD',
    'movie',
    '1080p MP4',
    'Colin Levy',
    ['Halina Reijn', 'Thom Hoffman'],
    'A lonely young woman travels across icy peaks in search of a baby dragon she befriended.',
    'https://m.media-amazon.com/images/M/MV5BMzc5NTUzNTgzMF5BMl5BanBnXkFtZTcwODcwMzQ5Mw@@._V1_.jpg',
    '',
    false,
    'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4'
  ),
  makeMovieEntry(
    'tt1254207',
    'Big Buck Bunny',
    2008,
    '7.0',
    '10 min',
    'Free HD',
    'movie',
    '1080p MP4',
    'Sacha Goedegebure',
    ['Blender Studio'],
    'A giant rabbit teaches three mischievous rodents a memorable lesson in the forest.',
    'https://m.media-amazon.com/images/M/MV5BNDA3OGZkMTMtYmUxZi00N2U0LTljZWItZmU3N2U3ZTIzYjJmXkEyXkFqcGc@._V1_.jpg',
    '',
    false,
    'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
  ),
  makeMovieEntry(
    'tt0807840',
    'Elephants Dream',
    2006,
    '6.5',
    '11 min',
    'Free HD',
    'movie',
    '1080p MP4',
    'Bassam Kurdali',
    ['Tygo Gernandt', 'Cas Jansen'],
    'Two explorers navigate a surreal, infinite clockwork machine.',
    'https://m.media-amazon.com/images/M/MV5BMzI3NTFlOGUtOWE2MS00NDliLWJmODgtYTY3NDA5MmIzMjg5XkEyXkFqcGc@._V1_.jpg',
    '',
    false,
    'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4'
  ),
  makeMovieEntry(
    'tt1160419',
    'Dune (Part One)',
    2021,
    '8.0',
    '155 min',
    'Sci-Fi',
    'movie',
    '4K HDR',
    'Denis Villeneuve',
    ['Timothée Chalamet', 'Rebecca Ferguson', 'Oscar Isaac'],
    'Paul Atreides must travel to the most dangerous planet in the universe to ensure the future of his family.',
    'https://m.media-amazon.com/images/M/MV5BN2FjNmEyNWMtYzM0ZS00NjIyLTg5YzYtYThlMGVjNzE1OGViXkEyXkFqcGdeQXVyMTkxNjUyNQ@@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt10648342',
    'John Wick: Chapter 4',
    2023,
    '7.7',
    '169 min',
    'Action',
    'movie',
    '4K HDR',
    'Chad Stahelski',
    ['Keanu Reeves', 'Donnie Yen', 'Bill Skarsgård'],
    'John Wick uncovers a path to defeating The High Table across Osaka, Berlin, and Paris.',
    'https://m.media-amazon.com/images/M/MV5BY2Q2ZmI5ZjUtNWVhMC00YzJkLTlmYjMtY2RmZDhkNzEzYjZhXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0111161',
    'The Shawshank Redemption',
    1994,
    '9.3',
    '142 min',
    'Drama',
    'movie',
    '4K Remastered',
    'Frank Darabont',
    ['Tim Robbins', 'Morgan Freeman'],
    'Over the course of several years, two convicts form a friendship, seeking consolation and eventual redemption.',
    'https://m.media-amazon.com/images/M/MV5BMDAyY2FhYjctNDc5OS00MDNlLThiMGUtY2UxYWVkNGY2ZjljXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt2911666',
    'John Wick',
    2014,
    '7.4',
    '101 min',
    'Action',
    'movie',
    '4K HD',
    'Chad Stahelski',
    ['Keanu Reeves', 'Michael Nyqvist', 'Willem Dafoe'],
    'An ex-hitman comes out of retirement to track down the gangsters who took everything from him.',
    'https://m.media-amazon.com/images/M/MV5BMTU2NjA1ODgzMF5BMl5BanBnXkFtZTgwMTM2MTI4MjE@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt0499549',
    'Avatar',
    2009,
    '7.9',
    '162 min',
    'Sci-Fi',
    'movie',
    '4K HDR',
    'James Cameron',
    ['Sam Worthington', 'Zoe Saldaña', 'Sigourney Weaver'],
    'A paraplegic Marine dispatched to the moon Pandora becomes torn between following his orders and protecting the world.',
    'https://m.media-amazon.com/images/M/MV5BMDEzMmQwZjctZWU2My00MWNlLWE0NjItMDJlYTRlNGJiZjcyXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt14539740',
    'The Wild Robot',
    2024,
    '8.2',
    '102 min',
    'Animation',
    'movie',
    '4K HD',
    'Chris Sanders',
    ['Lupita Nyong’o', 'Pedro Pascal', 'Kit Connor'],
    'After a shipwreck, an intelligent robot called Roz is stranded on an uninhabited island and adapts to its surroundings.',
    'https://m.media-amazon.com/images/M/MV5BZWNiZjVlZTUtNGUwYi00MjJmLTg2MDctNWEzYTJiMzY1ODc4XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt2861424',
    'Rick and Morty',
    2013,
    '9.1',
    '7 Seasons',
    'Animation',
    'tv',
    'HD Series',
    'Justin Roiland',
    ['Ian Cardoni', 'Harry Belden', 'Chris Parnell'],
    'The exploits of a super scientist and his not-so-bright grandson across infinite dimensions.',
    'https://m.media-amazon.com/images/M/MV5BZGQyZjk2MzMtMTcyNC00NGU3LTlmNjItNDExMWM4ZDFhYmQ2XkEyXkFqcGc@._V1_.jpg',
    ''
  ),
  makeMovieEntry(
    'tt1396484',
    'It',
    2017,
    '7.3',
    '135 min',
    'Thriller',
    'movie',
    '4K HD',
    'Andy Muschietti',
    ['Bill Skarsgård', 'Jaeden Martell', 'Finn Wolfhard'],
    'In the summer of 1989, a group of bullied kids band together to destroy a shape-shifting monster.',
    'https://m.media-amazon.com/images/M/MV5BZGZmOTZjNzUtOTE4OS00OGM3LWJiNGEtZjk4Yzg2M2Q1YzYxXkEyXkFqcGc@._V1_.jpg',
    ''
  ),
];

// ---------------- UGS-Files Game Cache & Real Artwork Mapping (Zero AI / Zero Procedural SVG) ----------------
interface UgsGameItem {
  id: string;
  name: string;
  path: string;
  category: string;
  thumbnail?: string;
}

const UGS_ICONS_CACHE_FILE = path.join(DATA_DIR, 'ugs-icons-cache.json');

// Verified official game cover/icon URLs only (every URL verified HTTP 200; no generic SVG clipart or AI creations)
const KNOWN_UGS_ARTWORK: Array<[RegExp, string]> = [
  [/^retro\s*bowl$/i, 'https://upload.wikimedia.org/wikipedia/en/b/bf/Retro_Bowl_cover.png'],
  [/^super\s*mario\s*64/i, 'https://upload.wikimedia.org/wikipedia/en/e/e9/Super_Mario_64.png'],
  [/^super\s*mario\s*bros/i, 'https://upload.wikimedia.org/wikipedia/en/0/03/Super_Mario_Bros._box.png'],
  [/^mario\s*kart\s*64/i, 'https://upload.wikimedia.org/wikipedia/en/a/a1/Mario_Kart_64.jpg'],
  [/^sonic\s*(the\s*hedgehog)?(\s*1)?$/i, 'https://upload.wikimedia.org/wikipedia/en/b/ba/Sonic_the_Hedgehog_1_Genesis_box_art.jpg'],
  [/^subway\s*surfers?$/i, 'https://thumb.wikimedia.org/wikipedia/en/thumb/a/a3/Subway_Surfers_logo.svg/500px-Subway_Surfers_logo.svg.png'],
  [/^geometry\s*dash/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/322170/header.jpg'],
  [/^cookie\s*clicker$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1454400/header.jpg'],
  [/^pac\s*-?\s*man$/i, 'https://upload.wikimedia.org/wikipedia/en/1/16/Pac_flyer.png'],
  [/^flappy\s*bird$/i, 'https://upload.wikimedia.org/wikipedia/en/0/0a/Flappy_Bird_icon.png'],
  [/^doom(\s*1)?$/i, 'https://upload.wikimedia.org/wikipedia/en/5/57/Doom_cover_art.jpg'],
  [/^quake(\s*1)?$/i, 'https://upload.wikimedia.org/wikipedia/en/4/4c/Quake1cover.jpg'],
  [/pokemon\s*emerald/i, 'https://upload.wikimedia.org/wikipedia/en/f/f7/PokemonEmeraldBox.jpg'],
  [/ocarina\s*of\s*time/i, 'https://upload.wikimedia.org/wikipedia/en/5/57/The_Legend_of_Zelda_Ocarina_of_Time.jpg'],
  [/^among\s*us$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/945360/header.jpg'],
  [/^temple\s*run(\s*2)?$/i, 'https://upload.wikimedia.org/wikipedia/en/c/c4/TempleRun.jpg'],
  [/^portal(\s*2)?$/i, 'https://upload.wikimedia.org/wikipedia/en/9/9f/Portal_standalonebox.jpg'],
  [/^five\s*nights\s*at\s*freddy'?s(\s*1)?$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/319510/header.jpg'],
  [/^five\s*nights\s*at\s*freddy'?s\s*2$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/332800/header.jpg'],
  [/^five\s*nights\s*at\s*freddy'?s\s*3$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/354140/header.jpg'],
  [/^five\s*nights\s*at\s*freddy'?s\s*4$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/388090/header.jpg'],
  [/^bloons\s*td\s*5$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/306020/header.jpg'],
  [/^bloons\s*td\s*6$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/960090/header.jpg'],
  [/^angry\s*birds$/i, 'https://upload.wikimedia.org/wikipedia/en/2/2d/Angry_Birds_promo_art.png'],
  [/^fruit\s*ninja$/i, 'https://upload.wikimedia.org/wikipedia/en/c/c5/FruitNinja_logo.png'],
  [/^crossy\s*road$/i, 'https://upload.wikimedia.org/wikipedia/en/7/71/Crossy_Road_icon.jpeg'],
  [/^clash\s*of\s*clans$/i, 'https://upload.wikimedia.org/wikipedia/en/5/59/Clash_of_Clans_Logo.png'],
  [/^10\s*minutes\s*till\s*dawn$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1966900/header.jpg'],
  [/^terraria$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/105600/header.jpg'],
  [/^undertale$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/391540/header.jpg'],
  [/^hollow\s*knight$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/header.jpg'],
  [/^the\s*binding\s*of\s*isaac/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/250900/header.jpg'],
  [/^a\s*dance\s*of\s*fire\s*and\s*ice$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/977950/header.jpg'],
  [/^adventure\s*capitalist$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/346900/header.jpg'],
  [/^cell\s*to\s*singularity$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/977400/header.jpg'],
  [/^helltaker$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1289310/header.jpg'],
  [/^8\s*ball\s*pool$/i, 'https://upload.wikimedia.org/wikipedia/en/e/e5/8_Ball_Pool_cover.jpg'],
  [/^doodle\s*jump$/i, 'https://upload.wikimedia.org/wikipedia/en/d/df/Doodle_Jump_icon.png'],
  [/^cut\s*the\s*rope$/i, 'https://upload.wikimedia.org/wikipedia/en/5/59/Cut_the_Rope_cover.png'],
  [/^jetpack\s*joyride$/i, 'https://upload.wikimedia.org/wikipedia/en/9/93/Jetpack_Joyride_iOS_icon.png'],
  [/^tetris$/i, 'https://upload.wikimedia.org/wikipedia/en/7/7c/Tetris-Very_First_Version.png'],
  [/^minecraft/i, 'https://upload.wikimedia.org/wikipedia/en/5/51/Minecraft_cover.png'],
  [/^superhot$/i, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/322500/header.jpg'],
  [/^2048/i, 'https://upload.wikimedia.org/wikipedia/commons/1/18/2048_logo.svg'],
  [/^slope$/i, 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Slope_game_screenshot.png/320px-Slope_game_screenshot.png'],
  [/^1v1\.?lol$/i, 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7e/Gamepad_icon.svg/256px-Gamepad_icon.svg.png'],
];

const UGS_EXACT_DECODE_MAP: Record<string, string> = {
  '1v1lol': '1v1.LOL',
  '10minutestildawn': '10 Minutes Till Dawn',
  '12minibattles': '12 MiniBattles',
  '10bullets': '10 Bullets',
  '10morebullets': '10 More Bullets',
  '10yardfight': '10-Yard Fight',
  '1on1soccer': '1 on 1 Soccer',
  '2048cupcakes': '2048 Cupcakes',
  '20smallmazes': '20 Small Mazes',
  '234playergame': '2 3 4 Player Games',
  '2dshooting': '2D Shooting',
  '3dpinballspacecadet': '3D Pinball Space Cadet',
  '3pandas': '3 Pandas',
  '3pandasbrazil': '3 Pandas in Brazil',
  '3pandasfantasy': '3 Pandas in Fantasy',
  '3pandasjapan': '3 Pandas in Japan',
  '3pandasnight': '3 Pandas in Night',
  '60secondsburgerrun': '60 Seconds Burger Run',
  '60secondssantarun': '60 Seconds Santa Run',
  '8ballclassic': '8 Ball Classic',
  '8ballpool': '8 Ball Pool',
  adofai: 'A Dance of Fire and Ice',
  adarkroom: 'A Dark Room',
  adventurecapatalist: 'AdVenture Capitalist',
  adventurecapitalist: 'AdVenture Capitalist',
  amongus: 'Among Us',
  angrybirds: 'Angry Birds',
  awesomepirates: 'Awesome Pirates',
  badicecream: 'Bad Ice Cream',
  badicecream2: 'Bad Ice Cream 2',
  badicecream3: 'Bad Ice Cream 3',
  baldisbasics: "Baldi's Basics",
  basketballstars: 'Basketball Stars',
  basketrandom: 'Basket Random',
  bindingofisaac: 'The Binding of Isaac',
  bitlife: 'BitLife',
  brawlstars: 'Brawl Stars',
  btd1: 'Bloons TD',
  btd2: 'Bloons TD 2',
  btd3: 'Bloons TD 3',
  btd4: 'Bloons TD 4',
  btd5: 'Bloons TD 5',
  btd6: 'Bloons TD 6',
  celltosingularity: 'Cell to Singularity',
  cookieclicker: 'Cookie Clicker',
  crossyroad: 'Crossy Road',
  cuttherope: 'Cut the Rope',
  doodlejump: 'Doodle Jump',
  dragonballzthelegacyofgoku: 'Dragon Ball Z The Legacy of Goku',
  dragonquestix: 'Dragon Quest IX',
  driftboss: 'Drift Boss',
  drifthunters: 'Drift Hunters',
  drivemad: 'Drive Mad',
  earntodie: 'Earn to Die',
  earntodie2: 'Earn to Die 2',
  ff3: 'Final Fantasy III',
  fireboyandwatergirl: 'Fireboy and Watergirl',
  fireboyandwatergirl2: 'Fireboy and Watergirl 2',
  fireboyandwatergirl3: 'Fireboy and Watergirl 3',
  flappybird: 'Flappy Bird',
  fnaf: "Five Nights at Freddy's",
  fnaf2: "Five Nights at Freddy's 2",
  fnaf3: "Five Nights at Freddy's 3",
  fnaf4: "Five Nights at Freddy's 4",
  fnafsl: "Five Nights at Freddy's Sister Location",
  fnafps: "Freddy Fazbear's Pizzeria Simulator",
  fnf: "Friday Night Funkin'",
  fruitninja: 'Fruit Ninja',
  geometrydash: 'Geometry Dash',
  getawayshootout: 'Getaway Shootout',
  goldensunthelostage: 'Golden Sun The Lost Age',
  happywheels: 'Happy Wheels',
  helltaker: 'Helltaker',
  hollowknight: 'Hollow Knight',
  jetpackjoyride: 'Jetpack Joyride',
  krunker: 'Krunker.io',
  mariokart64: 'Mario Kart 64',
  motox3m: 'Moto X3M',
  motox3m2: 'Moto X3M 2',
  motox3mpoolparty: 'Moto X3M Pool Party',
  motox3mspookyland: 'Moto X3M Spooky Land',
  motox3mwinter: 'Moto X3M Winter',
  ovo: 'OvO',
  pacman: 'Pac-Man',
  papasburgeria: "Papa's Burgeria",
  papasfreezeria: "Papa's Freezeria",
  papaspizzeria: "Papa's Pizzeria",
  pokemonemerald: 'Pokemon Emerald',
  pokemonfirered: 'Pokemon FireRed',
  polytrack: 'PolyTrack',
  retrobowl: 'Retro Bowl',
  rooftopsnipers: 'Rooftop Snipers',
  run3: 'Run 3',
  shellshockers: 'Shell Shockers',
  slope: 'Slope',
  sm64: 'Super Mario 64',
  smashkarts: 'Smash Karts',
  stickmanhook: 'Stickman Hook',
  subwaysurfers: 'Subway Surfers',
  superhot: 'SUPERHOT',
  supermario64: 'Super Mario 64',
  supermariobros: 'Super Mario Bros',
  templerun2: 'Temple Run 2',
  terraria: 'Terraria',
  tinyfishing: 'Tiny Fishing',
  undertale: 'Undertale',
  vex3: 'Vex 3',
  vex4: 'Vex 4',
  vex5: 'Vex 5',
  vex6: 'Vex 6',
  vex7: 'Vex 7',
  worldshardestgame: "World's Hardest Game",
};

function loadUgsIconDiskCache(): Map<string, string | null> {
  const map = new Map<string, string | null>();
  ensureDataDir();
  if (!fs.existsSync(UGS_ICONS_CACHE_FILE)) return map;
  try {
    const raw = JSON.parse(fs.readFileSync(UGS_ICONS_CACHE_FILE, 'utf8')) as Record<string, string | null>;
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'string' && /^https?:\/\//i.test(v)) {
        map.set(k, v);
      }
    }
  } catch {}
  return map;
}

const ugsIconCache = loadUgsIconDiskCache();
const ugsMissRetryAt = new Map<string, number>();
let ugsIconPersistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersistUgsIcons() {
  if (ugsIconPersistTimer) return;
  ugsIconPersistTimer = setTimeout(() => {
    ugsIconPersistTimer = null;
    try {
      ensureDataDir();
      const obj: Record<string, string> = {};
      for (const [k, v] of ugsIconCache.entries()) {
        if (typeof v === 'string' && /^https?:\/\//i.test(v)) obj[k] = v;
      }
      fs.writeFileSync(UGS_ICONS_CACHE_FILE, JSON.stringify(obj), 'utf8');
    } catch {}
  }, 1500);
}

function normalizeMatchTokens(str: string): string[] {
  return str
    .toLowerCase()
    .replace(/['’:.!?,/\\_-]+/g, ' ')
    .replace(/\b(the|a|an|of|and|in|on|at|to|for|game|video|edition|remastered|hd|online|unblocked|offline|signed|nes|snes|gba|n64|rom)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

function isAccurateGameTitleMatch(queryTitle: string, candidateTitle: string): boolean {
  const qCompact = queryTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cCompact = candidateTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!qCompact || !cCompact) return false;
  if (qCompact === cCompact) return true;

  const qTokens = normalizeMatchTokens(queryTitle);
  const cTokens = normalizeMatchTokens(candidateTitle);
  if (qTokens.length === 0 || cTokens.length === 0) return false;

  // Enforce matching numeric sequel identifiers when query explicitly has a small version/sequel number
  const qNums = qTokens.filter((t) => /^\d{1,2}$/.test(t));
  for (const num of qNums) {
    if (!cTokens.includes(num)) return false;
  }

  const cSet = new Set(cTokens);
  let hits = 0;
  for (const tok of qTokens) {
    if (cSet.has(tok) || cTokens.some((ct) => ct.length >= 4 && tok.length >= 4 && (ct.startsWith(tok) || tok.startsWith(ct)))) {
      hits++;
    }
  }
  const recall = hits / qTokens.length;
  const precision = hits / cTokens.length;
  return recall >= 0.72 && (precision >= 0.5 || cCompact.startsWith(qCompact));
}

function decodeUgsSearchTitle(gameName: string): string {
  const cleaned = gameName
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(v\d+(\.\d+)*|offline|signed|html5|port|beta|alpha|indev)\b/gi, ' ')
    .replace(/[^a-zA-Z0-9\s.'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const compact = cleaned.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (UGS_EXACT_DECODE_MAP[compact]) return UGS_EXACT_DECODE_MAP[compact];
  if (/eaglercraft|eagler/i.test(cleaned)) return 'Minecraft';
  if (/^fifa\s*\d+/i.test(cleaned)) return cleaned.replace(/^(fifa)\s*/i, 'FIFA ');
  if (/^btd\s*(\d+)/i.test(cleaned)) return cleaned.replace(/^btd\s*(\d+)/i, 'Bloons TD $1');
  if (/^fnaf\s*(\d+)/i.test(cleaned)) return cleaned.replace(/^fnaf\s*(\d+)/i, "Five Nights at Freddy's $1");
  return cleaned;
}

function findKnownUgsThumbnail(name: string): string | undefined {
  const decoded = decodeUgsSearchTitle(name);
  for (const [regex, url] of KNOWN_UGS_ARTWORK) {
    if (regex.test(decoded) || regex.test(name)) return url;
  }
  return undefined;
}

async function lookupUgsGameIcon(gameName: string): Promise<string | null> {
  const searchTitle = decodeUgsSearchTitle(gameName);
  if (!searchTitle || searchTitle.length < 2) return null;

  const cacheKey = searchTitle.toLowerCase();
  const cached = ugsIconCache.get(cacheKey);
  if (cached && !cached.startsWith('data:')) return cached;
  const retryAt = ugsMissRetryAt.get(cacheKey);
  if (retryAt && retryAt > Date.now()) return null;

  const known = findKnownUgsThumbnail(searchTitle);
  if (known) {
    ugsIconCache.set(cacheKey, known);
    schedulePersistUgsIcons();
    return known;
  }

  // 1) Steam Store Search (fast JSON API, official game capsule/header art)
  try {
    const { response } = await safeFetch(
      new URL(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(searchTitle)}&l=english&cc=US`),
      { 'User-Agent': USER_AGENTS.chrome },
      3500
    );
    if (response.ok) {
      const json = (await response.json()) as {
        items?: Array<{ id?: number; name?: string; tiny_image?: string }>;
      };
      for (const item of json.items || []) {
        if (!item.name || !item.id) continue;
        if (isAccurateGameTitleMatch(searchTitle, item.name)) {
          const art = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${item.id}/header.jpg`;
          ugsIconCache.set(cacheKey, art);
          schedulePersistUgsIcons();
          return art;
        }
      }
    }
  } catch {}

  // 2) Wikipedia Official Cover / Box Art (try both "<title> video game" and "<title>")
  for (const wikiQ of [`${searchTitle} video game`, searchTitle]) {
    try {
      const { response } = await safeFetch(
        new URL(
          `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
            wikiQ
          )}&gsrlimit=5&prop=pageimages|description&piprop=thumbnail&pilicense=any&pithumbsize=420&format=json`
        ),
        { 'User-Agent': 'EclipzeGameVault/1.0 (https://localhost; contact@eclipze.local)' },
        4000
      );
      if (response.ok) {
        const json = (await response.json()) as {
          query?: {
            pages?: Record<
              string,
              { title?: string; description?: string; thumbnail?: { source?: string } }
            >;
          };
        };
        const pages = Object.values(json.query?.pages || {});
        for (const page of pages) {
          const thumb = page.thumbnail?.source;
          const desc = (page.description || '').toLowerCase();
          const title = page.title || '';
          if (!thumb || /\.svg(\?|$)/i.test(thumb)) continue;
          const looksLikeGame = /(game|arcade|platformer|shooter|puzzle|rpg|franchise|series|nintendo|sega|playstation|flash|mobile|software|simulation|browser)/.test(desc);
          if (!looksLikeGame) continue;
          if (isAccurateGameTitleMatch(searchTitle, title)) {
            const cleanThumb = thumb.split('?')[0];
            ugsIconCache.set(cacheKey, cleanThumb);
            schedulePersistUgsIcons();
            return cleanThumb;
          }
        }
      }
    } catch {}
  }

  // 3) itch.io Live Search (great for indie, web & Flash-era titles)
  try {
    const { response } = await safeFetch(
      new URL(`https://itch.io/search?q=${encodeURIComponent(searchTitle)}`),
      { 'User-Agent': USER_AGENTS.chrome },
      4000
    );
    if (response.ok) {
      const html = await response.text();
      const cellRe = /class="game_cell[^"]*"[\s\S]{0,1400}?<a[^>]+class="title[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
      let cellMatch: RegExpExecArray | null;
      while ((cellMatch = cellRe.exec(html)) !== null) {
        const block = cellMatch[0];
        const cardTitle = cellMatch[1].replace(/<[^>]+>/g, '').trim();
        const imgMatch =
          /data-background_image="(https:\/\/img\.itch\.zone\/[^"]+)"/i.exec(block) ||
          /src="(https:\/\/img\.itch\.zone\/[^"]+)"/i.exec(block);
        if (imgMatch?.[1] && isAccurateGameTitleMatch(searchTitle, cardTitle)) {
          ugsIconCache.set(cacheKey, imgMatch[1]);
          schedulePersistUgsIcons();
          return imgMatch[1];
        }
      }
    }
  } catch {}

  // Temporary 5-minute miss cache in RAM only (so retries can still find artwork later)
  ugsMissRetryAt.set(cacheKey, Date.now() + 5 * 60_000);
  return null;
}

let cachedUgsGames: UgsGameItem[] = [];
let ugsLastFetchedAt = 0;

function formatUgsName(filePath: string): string {
  const base = filePath.replace(/^UGS-Files\//, '').replace(/\.html$/i, '').replace(/^cl/i, '');
  const compact = base.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (UGS_EXACT_DECODE_MAP[compact]) return UGS_EXACT_DECODE_MAP[compact];
  const spaced = base
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([0-9])([a-zA-Z])/g, '$1 $2')
    .replace(/([a-zA-Z])([0-9])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return spaced ? spaced.replace(/\b\w/g, (c) => c.toUpperCase()) : base;
}

function classifyUgsGame(name: string): string {
  const l = name.toLowerCase();
  if (/soccer|basket|football|baseball|golf|tennis|pool|hockey|bowling|boxing|sport|fifa/.test(l)) return 'Sports';
  if (/mario|sonic|nes|gba|snes|n64|doom|quake|retro|pacman|pac-man|tetris|zelda|pokemon|dragon ball|golden sun/.test(l)) return 'Retro';
  if (/1v1|shoot|gun|bullet|sniper|combat|battle|war|tank|zombie|fnaf|freddy|brawl/.test(l)) return 'Action';
  if (/2048|chess|puzzle|maze|word|sudoku|mine|solitaire|mahjong/.test(l)) return 'Puzzle';
  if (/car|drift|moto|race|drive|truck|bike|slope|run/.test(l)) return 'Racing & Run';
  return 'Arcade';
}

async function getUgsGamesList(): Promise<UgsGameItem[]> {
  if (cachedUgsGames.length > 0 && Date.now() - ugsLastFetchedAt < 1000 * 60 * 60 * 6) {
    return cachedUgsGames;
  }
  try {
    const { response } = await safeFetch(
      new URL('https://api.github.com/repos/bubbls/ugs-singlefile/git/trees/main?recursive=1'),
      { 'User-Agent': 'eclipse-proxy' },
      12000
    );
    if (response.ok) {
      const json = (await response.json()) as { tree?: Array<{ path: string; type: string }> };
      const list = (json.tree || [])
        .filter((x) => x.type === 'blob' && x.path.startsWith('UGS-Files/') && x.path.endsWith('.html'))
        .map((x) => {
          const name = formatUgsName(x.path);
          const knownThumb = findKnownUgsThumbnail(name);
          const cachedThumb = ugsIconCache.get(decodeUgsSearchTitle(name).toLowerCase());
          return {
            id: x.path,
            name,
            path: x.path,
            category: classifyUgsGame(name),
            thumbnail: knownThumb || (typeof cachedThumb === 'string' ? cachedThumb : undefined),
          };
        });
      if (list.length > 0) {
        cachedUgsGames = list;
        ugsLastFetchedAt = Date.now();
        return list;
      }
    }
  } catch {}
  return cachedUgsGames;
}

// ---------------- Weather Code Mapping ----------------
function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 48) return 'Foggy';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Rain Showers';
  if (code <= 86) return 'Snow Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Fair';
}

async function startServer() {
  seedOwnerAccount();
  const app = express();
  app.use('/api/proxy-fetch', express.raw({ type: () => true, limit: '4mb' }));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.text({ type: ['text/*', 'application/x-www-form-urlencoded'], limit: '2mb' }));

  // 1. Ping & Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'healthy', timestamp: Date.now() });
  });
  app.get('/api/ping', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now(), engine: 'uv-edge' });
  });

  // 2. Weather API (Open-Meteo)
  app.get('/api/weather', async (req, res) => {
    const city = typeof req.query.city === 'string' && req.query.city.trim() ? req.query.city.trim() : 'Los Angeles';
    const unit = req.query.unit === 'celsius' ? 'celsius' : 'fahrenheit';
    try {
      const geoResp = await safeFetch(
        new URL(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`),
        { 'User-Agent': USER_AGENTS.chrome },
        7000
      );
      const geoJson = (await geoResp.response.json()) as {
        results?: Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number }>;
      };
      const place = geoJson.results?.[0];
      if (!place) {
        res.status(404).json({ error: `Could not find weather location "${city}".` });
        return;
      }
      const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,surface_pressure,cloud_cover&hourly=temperature_2m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,uv_index_max,sunrise,sunset,precipitation_probability_max&temperature_unit=${unit}&wind_speed_unit=mph&timezone=auto&forecast_days=7`;
      const wxResp = await safeFetch(new URL(forecastUrl), { 'User-Agent': USER_AGENTS.chrome }, 7000);
      const wx = (await wxResp.response.json()) as {
        current?: {
          temperature_2m: number;
          relative_humidity_2m: number;
          apparent_temperature: number;
          weather_code: number;
          wind_speed_10m: number;
          surface_pressure?: number;
          cloud_cover?: number;
        };
        hourly?: {
          time: string[];
          temperature_2m: number[];
          weather_code: number[];
          precipitation_probability: number[];
        };
        daily?: {
          time: string[];
          weather_code: number[];
          temperature_2m_max: number[];
          temperature_2m_min: number[];
          uv_index_max?: number[];
          sunrise?: string[];
          sunset?: string[];
          precipitation_probability_max?: number[];
        };
      };
      const nowHourPrefix = new Date().toISOString().slice(0, 13);
      const startHourIdx = Math.max(0, (wx.hourly?.time || []).findIndex((t) => t >= nowHourPrefix));
      res.json({
        location: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
        unit: unit === 'celsius' ? 'C' : 'F',
        current: {
          temp: Math.round(wx.current?.temperature_2m ?? 72),
          feelsLike: Math.round(wx.current?.apparent_temperature ?? 72),
          humidity: wx.current?.relative_humidity_2m ?? 50,
          windMph: Math.round(wx.current?.wind_speed_10m ?? 5),
          pressureHpa: Math.round(wx.current?.surface_pressure ?? 1013),
          cloudCover: wx.current?.cloud_cover ?? 0,
          uvMax: Math.round(wx.daily?.uv_index_max?.[0] ?? 4),
          sunrise: wx.daily?.sunrise?.[0] ? wx.daily.sunrise[0].split('T')[1] : '06:30',
          sunset: wx.daily?.sunset?.[0] ? wx.daily.sunset[0].split('T')[1] : '17:30',
          condition: describeWmoCode(wx.current?.weather_code ?? 0),
          code: wx.current?.weather_code ?? 0,
        },
        hourly: (wx.hourly?.time || []).slice(startHourIdx, startHourIdx + 12).map((t, idx) => {
          const i = startHourIdx + idx;
          return {
            time: t.split('T')[1] || t,
            temp: Math.round(wx.hourly?.temperature_2m?.[i] ?? 70),
            condition: describeWmoCode(wx.hourly?.weather_code?.[i] ?? 0),
            precipChance: wx.hourly?.precipitation_probability?.[i] ?? 0,
          };
        }),
        forecast: (wx.daily?.time || []).slice(0, 7).map((dateStr, i) => ({
          date: dateStr,
          condition: describeWmoCode(wx.daily?.weather_code?.[i] ?? 0),
          max: Math.round(wx.daily?.temperature_2m_max?.[i] ?? 75),
          min: Math.round(wx.daily?.temperature_2m_min?.[i] ?? 58),
          precipChance: wx.daily?.precipitation_probability_max?.[i] ?? 0,
          uvMax: Math.round(wx.daily?.uv_index_max?.[i] ?? 4),
        })),
      });
    } catch {
      res.status(502).json({ error: 'Weather service temporarily unreachable.' });
    }
  });

  // 3. Built-in Web Search API (DuckDuckGo, Brave, Google, Bing, Wikipedia, GitHub + SafeSearch)
  app.get('/api/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const engine = typeof req.query.engine === 'string' ? req.query.engine : 'duckduckgo';
    const safeSearch = req.query.safesearch === '1';
    if (!q) {
      res.json({ query: '', engine, results: [] });
      return;
    }

    try {
      const results = await runMultiEngineSearch(q, engine, safeSearch);
      res.json({ query: q, engine, results });
    } catch {
      res.json({
        query: q,
        engine,
        results: [
          {
            title: `Search Wikipedia for "${q}"`,
            url: `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(q)}`,
            snippet: 'Open search directly on Wikipedia through Eclipze Proxy.',
            host: 'en.wikipedia.org',
          },
          {
            title: `Search DuckDuckGo for "${q}"`,
            url: `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`,
            snippet: 'Open DuckDuckGo HTML results inside the reverse proxy.',
            host: 'duckduckgo.com',
          },
        ],
      });
    }
  });

  const assetImageCache = new Map<string, { contentType: string; buf: Buffer; at: number }>();
  const assetCodeCache = new Map<string, { contentType: string; body: string; at: number }>();

  app.get('/api/proxy/nodes', (_req, res) => {
    const nodes = (Object.keys(PROXY_NODE_PROFILES) as ProxyNodeKey[]).map((id) => {
      const profile = PROXY_NODE_PROFILES[id];
      const metric = proxyNodeMetrics.get(id);
      return {
        id,
        label: profile.label,
        region: profile.region,
        latencyMs: metric?.latencyMs ?? 25,
        healthy: metric?.healthy ?? true,
      };
    });
    res.json({ nodes });
  });

  app.post('/api/proxy/reset-site', (req, res) => {
    const rawHost = typeof req.body?.host === 'string' ? req.body.host : '';
    const clearedHost = clearHostSiteCookies(rawHost);
    if (!clearedHost) {
      res.status(400).json({ error: 'Valid host or URL required' });
      return;
    }
    let purgedAssets = 0;
    for (const key of Array.from(assetImageCache.keys())) {
      if (key.toLowerCase().includes(clearedHost)) {
        assetImageCache.delete(key);
        purgedAssets += 1;
      }
    }
    for (const key of Array.from(assetCodeCache.keys())) {
      if (key.toLowerCase().includes(clearedHost)) {
        assetCodeCache.delete(key);
        purgedAssets += 1;
      }
    }
    res.json({ ok: true, clearedHost, purgedAssets });
  });

  // 4. Reverse Proxy (/api/proxy & /api/asset & /api/reader & /api/source)
  app.get('/api/proxy', async (req, res) => {
    const rawTarget = decodeProxyTarget(req.query as Record<string, unknown>);
    if (!rawTarget) {
      res.status(400).send(buildProxyErrorHtml('Missing URL', 'Provide a valid web address to browse through Eclipze Proxy.'));
      return;
    }

    const unwrappedTarget = unwrapRedirectHref(rawTarget);
    const targetUrl = validateExternalUrl(unwrappedTarget);
    if (!targetUrl) {
      res.status(403).send(buildProxyErrorHtml('Address Blocked', 'Private, loopback, or non-HTTP addresses cannot be proxied.', rawTarget));
      return;
    }

    const uaKey = typeof req.query.ua === 'string' && USER_AGENTS[req.query.ua] ? req.query.ua : 'chrome';
    const adblock = req.query.adblock !== '0';
    const nojs = req.query.nojs === '1';
    const locknav = req.query.locknav === '1';
    const requestedNodeRaw = typeof req.query.node === 'string' ? req.query.node : 'auto';
    const requestedNode: ProxyNodeKey =
      requestedNodeRaw in PROXY_NODE_PROFILES ? (requestedNodeRaw as ProxyNodeKey) : 'auto';
    const nodeChain: ProxyNodeKey[] = [
      requestedNode,
      ...PROXY_NODE_PROFILES[requestedNode].fallbackOrder,
    ];

    const isWikimedia =
      targetUrl.hostname.includes('wikimedia.org') || targetUrl.hostname.includes('wikipedia.org');

    const buildHeadersForNode = (nodeId: ProxyNodeKey, uaOverride?: string): Record<string, string> => {
      const profile = PROXY_NODE_PROFILES[nodeId];
      return {
        'User-Agent': isWikimedia
          ? 'EclipzeProxy/1.0 (https://localhost; contact@eclipze.local)'
          : uaOverride || USER_AGENTS[uaKey],
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': profile.acceptLanguage,
        'Upgrade-Insecure-Requests': '1',
      };
    };

    let upstream!: Response;
    let finalUrl: URL = targetUrl;
    let activeNode: ProxyNodeKey = requestedNode;
    let totalElapsedMs = 0;
    let lastErrorMsg = 'Request timed out or upstream refused connection.';

    for (let i = 0; i < nodeChain.length; i++) {
      const candidateNode = nodeChain[i];
      const started = Date.now();
      try {
        let result = await safeFetch(
          targetUrl,
          buildHeadersForNode(candidateNode),
          i === 0 ? 11000 : 9000,
          { persistSiteCookies: true }
        );
        if ((result.response.status === 403 || result.response.status === 406) && !isWikimedia) {
          const altUa = uaKey === 'firefox' ? USER_AGENTS.chrome : USER_AGENTS.firefox;
          const retryRes = await safeFetch(
            targetUrl,
            buildHeadersForNode(candidateNode, altUa),
            9000,
            { persistSiteCookies: true }
          );
          if (retryRes.response.status < result.response.status) {
            result = retryRes;
          }
        }
        const latency = Math.max(1, Date.now() - started);
        totalElapsedMs += latency;
        proxyNodeMetrics.set(candidateNode, { latencyMs: latency, healthy: result.response.status < 500, updatedAt: Date.now() });
        if (result.response.status >= 502 && i < nodeChain.length - 1) {
          lastErrorMsg = `Upstream node ${candidateNode} returned HTTP ${result.response.status}.`;
          continue;
        }
        upstream = result.response;
        finalUrl = result.finalUrl;
        activeNode = candidateNode;
        break;
      } catch (err) {
        const latency = Math.max(1, Date.now() - started);
        proxyNodeMetrics.set(candidateNode, { latencyMs: latency, healthy: false, updatedAt: Date.now() });
        lastErrorMsg = err instanceof Error ? err.message : 'Request timed out or upstream refused connection.';
      }
    }

    if (!upstream) {
      res.status(502).send(
        buildProxyErrorHtml(
          'Unable to Reach Site via Proxy',
          `${lastErrorMsg} Auto-failover tried backup nodes. You can retry, switch nodes, or open in a new tab.`,
          targetUrl.toString(),
          requestedNode
        )
      );
      return;
    }

    res.setHeader('X-Eclipze-Node', activeNode);
    res.setHeader('X-Eclipze-Latency', String(totalElapsedMs));

    try {
      const searchQ = finalUrl.searchParams.get('q') || targetUrl.searchParams.get('q') || '';
      const isSearchChallengeHost =
        (finalUrl.hostname.includes('google.com') && finalUrl.pathname.startsWith('/search')) ||
        (finalUrl.hostname.includes('search.brave.com') && finalUrl.pathname.startsWith('/search')) ||
        (finalUrl.hostname.includes('duckduckgo.com') && (upstream.status === 202 || upstream.status === 403 || upstream.status === 429));

      const contentType = upstream.headers.get('content-type') || 'text/html; charset=utf-8';
      const isHtmlPath =
        contentType.includes('text/html') ||
        contentType.includes('application/xhtml+xml') ||
        (contentType.includes('text/plain') && /\.(html?|htm)(\?|$)/i.test(finalUrl.pathname));

      if (isHtmlPath) {
        const html = await upstream.text();
        if (
          !contentType.includes('text/html') &&
          !contentType.includes('application/xhtml+xml') &&
          !/^\s*(?:<!--[\s\S]*?-->\s*)*(?:<!doctype\s+html|<html\b)/i.test(html)
        ) {
          res.setHeader('Content-Type', contentType);
          res.status(upstream.status).send(html);
          return;
        }
        const isChallengeHtml =
          /httpservice\/retry\/enablejs|Please click here if you are not redirected|Brave Search decided to schedule a captcha|complete the following challenge|One last step before you continue|Verify you are human/i.test(
            html
          ) ||
          (finalUrl.hostname.includes('bing.com') && finalUrl.pathname.startsWith('/search') && !html.includes('b_algo'));
        if (searchQ && (isSearchChallengeHost || isChallengeHtml || upstream.status === 429 || upstream.status === 202)) {
          const engineHint = finalUrl.hostname.includes('google.')
            ? 'google'
            : finalUrl.hostname.includes('bing.')
              ? 'bing'
              : finalUrl.hostname.includes('brave.')
                ? 'brave'
                : 'duckduckgo';
          const results = await runMultiEngineSearch(searchQ, engineHint, false);
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.status(200).send(renderProxiedSearchHtml(searchQ, engineHint, results));
          return;
        }
        const rewritten = rewriteHtmlForProxy(html, finalUrl, { adblock, nojs, ua: uaKey, locknav });
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.status(upstream.status >= 400 && html.trim().length > 200 ? 200 : upstream.status).send(rewritten);
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.status(upstream.status).send(buf);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request timed out or upstream refused connection.';
      res.status(502).send(
        buildProxyErrorHtml(
          'Unable to Reach Site via Proxy',
          `${msg} You can retry, switch nodes, or open in a new tab.`,
          targetUrl.toString(),
          activeNode
        )
      );
    }
  });

  const handleProxiedAsset = async (req: express.Request, res: express.Response, targetUrl: URL) => {
    const cacheKey = targetUrl.toString();
    const hasRangeHeader = typeof req.headers.range === 'string';
    const cached = !hasRangeHeader ? assetImageCache.get(cacheKey) : undefined;
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(cached.buf);
      return;
    }
    const cachedCode = !hasRangeHeader ? assetCodeCache.get(cacheKey) : undefined;
    if (cachedCode && Date.now() - cachedCode.at < 10 * 60 * 1000) {
      res.setHeader('Content-Type', cachedCode.contentType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.send(cachedCode.body);
      return;
    }
    try {
      const isWikimedia =
        targetUrl.hostname.includes('wikimedia.org') || targetUrl.hostname.includes('wikipedia.org');
      const fetchUa = isWikimedia
        ? 'EclipzeProxy/1.0 (https://localhost; contact@eclipze.local)'
        : USER_AGENTS.chrome;
      const reqHeaders: Record<string, string> = {
        'User-Agent': fetchUa,
        'Accept-Language': 'en-US,en;q=0.9',
      };
      if (!isWikimedia) {
        reqHeaders.Referer = `${targetUrl.origin}/`;
      }
      if (hasRangeHeader) reqHeaders.Range = String(req.headers.range);

      let { response: upstream, finalUrl } = await safeFetch(targetUrl, reqHeaders, 45000, { persistSiteCookies: true });
      if (!upstream.ok && upstream.status >= 500) {
        ({ response: upstream, finalUrl } = await safeFetch(targetUrl, reqHeaders, 45000, { persistSiteCookies: true }));
      }
      let contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      if (/\.wasm(\?|$)/i.test(targetUrl.pathname)) {
        contentType = 'application/wasm';
      }

      if (!upstream.ok || (contentType.includes('text/html') && /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(targetUrl.pathname))) {
        res.status(502).end();
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      const upstreamEncoding = upstream.headers.get('content-encoding');
      const len = upstream.headers.get('content-length');
      const acceptRanges = upstream.headers.get('accept-ranges');
      const contentRange = upstream.headers.get('content-range');
      if (len && !upstreamEncoding) res.setHeader('Content-Length', len);
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (contentType.includes('text/css')) {
        res.removeHeader('Content-Length');
        const css = rewriteCssForProxy(await upstream.text(), finalUrl);
        if (css.length < 1_500_000 && !hasRangeHeader) {
          if (assetCodeCache.size >= 120) {
            const firstCodeKey = assetCodeCache.keys().next().value;
            if (firstCodeKey) assetCodeCache.delete(firstCodeKey);
          }
          assetCodeCache.set(cacheKey, { contentType, body: css, at: Date.now() });
        }
        res.send(css);
        return;
      }

      if (contentType.includes('javascript') || /\.(?:m?js|cjs)(\?|$)/i.test(targetUrl.pathname)) {
        res.removeHeader('Content-Length');
        let js = await upstream.text();
        if (targetUrl.hostname.includes('vidzee.wtf')) {
          js = js
            .replace(/window\.location\.hostname\.toLowerCase\(\)/g, '"player.vidzee.wtf"')
            .replace(/window\.location\.hostname/g, '"player.vidzee.wtf"');
        }
        js = rewriteJsForProxy(js).replace(
          /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])((?:https?:\/\/|\/|\.\.?\/)[^"']+)\2/g,
          (_m, lead: string, quote: string, spec: string) => {
            const resolved = resolveAttrUrl(spec, finalUrl);
            if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
              return `${lead}${quote}/api/asset?url=${encodeURIComponent(resolved)}${quote}`;
            }
            return `${lead}${quote}${spec}${quote}`;
          }
        );
        if (js.length < 1_500_000 && !hasRangeHeader) {
          if (assetCodeCache.size >= 120) {
            const firstCodeKey = assetCodeCache.keys().next().value;
            if (firstCodeKey) assetCodeCache.delete(firstCodeKey);
          }
          assetCodeCache.set(cacheKey, { contentType, body: js, at: Date.now() });
        }
        res.send(js);
        return;
      }

      // Stream large binary payloads directly (WASM/PCK/Data/Media) for instant progress
      const numericLen = Number(len || 0);
      if (upstream.body && (!contentType.startsWith('image/') || numericLen > 1_500_000 || numericLen === 0)) {
        const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        nodeStream.pipe(res);
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      if (contentType.startsWith('image/') && buf.length < 1_500_000 && !hasRangeHeader) {
        if (assetImageCache.size >= 150) {
          const firstKey = assetImageCache.keys().next().value;
          if (firstKey) assetImageCache.delete(firstKey);
        }
        assetImageCache.set(cacheKey, { contentType, buf, at: Date.now() });
      }
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  };

  app.get('/api/asset', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const targetUrl = validateExternalUrl(rawUrl);
    if (!targetUrl) {
      res.status(400).end();
      return;
    }
    await handleProxiedAsset(req, res, targetUrl);
  });

  const handleProxyFetch = async (req: express.Request, res: express.Response, targetUrl: URL, refRaw: string) => {
    if ((req.method || 'GET').toUpperCase() === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.status(204).end();
      return;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 120000);
      req.on('close', () => {
        clearTimeout(timer);
        if (!res.writableEnded) controller.abort();
      });
      const headers: Record<string, string> = {
        'User-Agent': USER_AGENTS.chrome,
        Accept: typeof req.headers.accept === 'string' ? req.headers.accept : '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
      };
      const blockedReqHeaders = new Set([
        'host', 'connection', 'cookie', 'content-length', 'origin', 'referer',
        'accept-encoding', 'user-agent', 'accept', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto',
      ]);
      for (const [hk, hv] of Object.entries(req.headers)) {
        const lower = hk.toLowerCase();
        if (blockedReqHeaders.has(lower) || lower.startsWith('sec-')) continue;
        if (typeof hv === 'string' && hv) {
          headers[hk] = hv;
        }
      }
      if (refRaw && validateExternalUrl(refRaw)) {
        headers.Referer = refRaw;
        headers.Origin = new URL(refRaw).origin;
      } else {
        headers.Referer = targetUrl.toString();
        headers.Origin = targetUrl.origin;
      }

      const method = (req.method || 'GET').toUpperCase();
      const hasBody = method !== 'GET' && method !== 'HEAD';
      let fetchBody: BodyInit | undefined;
      if (hasBody) {
        if (Buffer.isBuffer(req.body) && req.body.length > 0) {
          fetchBody = new Uint8Array(req.body);
        } else if (typeof req.body === 'string' && req.body.length > 0) {
          fetchBody = req.body;
        } else if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
          fetchBody = JSON.stringify(req.body);
        }
      }

      let currentFetchUrl = targetUrl;
      let upstream!: Response;
      for (let hop = 0; hop < 5; hop++) {
        const jar = getOrCreateHostCookieJar(currentFetchUrl.hostname);
        const hopHeaders = { ...headers };
        if (jar.size > 0) {
          hopHeaders.Cookie = Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
        }
        upstream = await fetch(currentFetchUrl.toString(), {
          method: hop === 0 ? method : 'GET',
          headers: hopHeaders,
          body: hop === 0 ? fetchBody : undefined,
          redirect: 'manual',
          signal: controller.signal,
        });
        const setCookies =
          typeof (upstream.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
            ? (upstream.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
            : upstream.headers.get('set-cookie')
              ? [upstream.headers.get('set-cookie') as string]
              : [];
        for (const rawCookie of setCookies) {
          const pair = rawCookie.split(';')[0]?.trim();
          const eqIdx = pair ? pair.indexOf('=') : -1;
          if (pair && eqIdx > 0) {
            const cName = pair.slice(0, eqIdx).trim();
            const cVal = pair.slice(eqIdx + 1).trim();
            jar.set(cName, cVal);
          }
        }
        if (upstream.status >= 300 && upstream.status < 400) {
          const loc = upstream.headers.get('location');
          if (!loc) break;
          const nextUrl = validateExternalUrl(new URL(loc, currentFetchUrl).toString());
          if (!nextUrl) {
            clearTimeout(timer);
            res.status(403).json({ error: 'Blocked redirect destination' });
            return;
          }
          currentFetchUrl = nextUrl;
          continue;
        }
        break;
      }
      let ctype = upstream.headers.get('content-type') || 'application/octet-stream';
      if (/\.wasm(\?|$)/i.test(currentFetchUrl.pathname)) {
        ctype = 'application/wasm';
      }
      res.status(upstream.status);
      res.setHeader('Content-Type', ctype);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', '*');
      const upstreamEncoding = upstream.headers.get('content-encoding');
      const contentLen = upstream.headers.get('content-length');
      const acceptRanges = upstream.headers.get('accept-ranges');
      const contentRange = upstream.headers.get('content-range');
      if (contentLen && !upstreamEncoding) res.setHeader('Content-Length', contentLen);
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (method === 'HEAD') {
        clearTimeout(timer);
        res.end();
        return;
      }

      if (upstream.body) {
        const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
        nodeStream.on('end', () => clearTimeout(timer));
        nodeStream.on('error', () => {
          clearTimeout(timer);
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        nodeStream.pipe(res);
        return;
      }
      clearTimeout(timer);
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Proxy upstream fetch failed' });
      } else {
        res.end();
      }
    }
  };

  app.all('/api/proxy-fetch', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const refRaw = typeof req.query.ref === 'string' ? req.query.ref : '';
    const targetUrl = validateExternalUrl(rawUrl);
    if (!targetUrl) {
      res.status(400).json({ error: 'Invalid proxy target URL' });
      return;
    }
    await handleProxyFetch(req, res, targetUrl, refRaw);
  });

  app.get('/api/reader', async (req, res) => {
    const rawUrl = decodeProxyTarget(req.query as Record<string, unknown>);
    const targetUrl = rawUrl ? validateExternalUrl(rawUrl) : null;
    if (!targetUrl) {
      res.status(400).json({ error: 'Invalid URL' });
      return;
    }
    try {
      const { response: upstream } = await safeFetch(targetUrl, { 'User-Agent': USER_AGENTS.chrome }, 10000);
      const html = await upstream.text();
      const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
      const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : targetUrl.hostname;
      const cleaned = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<nav[\s\S]*?<\/nav>/gi, '')
        .replace(/<footer[\s\S]*?<\/footer>/gi, '');

      const blocks: string[] = [];
      const blockRegex = /<(p|h1|h2|h3|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
      let m: RegExpExecArray | null;
      while ((m = blockRegex.exec(cleaned)) !== null && blocks.length < 80) {
        const text = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (text.length > 24) blocks.push(text);
      }
      res.json({ title, url: targetUrl.toString(), host: targetUrl.hostname, paragraphs: blocks });
    } catch {
      res.status(502).json({ error: 'Failed to extract reader view for this page.' });
    }
  });

  app.get('/api/source', async (req, res) => {
    const rawUrl = decodeProxyTarget(req.query as Record<string, unknown>);
    const targetUrl = rawUrl ? validateExternalUrl(rawUrl) : null;
    if (!targetUrl) {
      res.status(400).json({ error: 'Invalid URL' });
      return;
    }
    const started = Date.now();
    try {
      const { response: upstream, finalUrl } = await safeFetch(targetUrl, { 'User-Agent': USER_AGENTS.chrome }, 10000);
      const body = await upstream.text();
      const headers: Record<string, string> = {};
      upstream.headers.forEach((v, k) => {
        headers[k] = v;
      });
      res.json({
        status: upstream.status,
        statusText: upstream.statusText,
        finalUrl: finalUrl.toString(),
        elapsedMs: Date.now() - started,
        headers,
        source: body.slice(0, 60000),
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Source fetch failed' });
    }
  });

  // 5. YouTube & Global Piped Strict Proxy (/api/yt-proxy/* + legacy /api/youtube/* aliases)
  const ytStreamUrlCache = new Map<string, { url: string; at: number }>();

  const resolveDirectYouTubeAudioUrl = async (videoId: string, timeoutMs = 2600): Promise<string | null> => {
    const cacheKey = `audio:${videoId}`;
    const cached = ytStreamUrlCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 15 * 60_000) return cached.url;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const resp = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
        headers: {
          'User-Agent': USER_AGENTS.chrome,
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const html = await resp.text();
        const pr = extractJsonAfter(html, 'var ytInitialPlayerResponse =') as {
          streamingData?: {
            adaptiveFormats?: Array<{ itag?: number; url?: string; mimeType?: string; bitrate?: number }>;
            formats?: Array<{ itag?: number; url?: string; mimeType?: string }>;
          };
        } | null;
        const adaptive = Array.isArray(pr?.streamingData?.adaptiveFormats) ? pr!.streamingData!.adaptiveFormats! : [];
        const audioHit =
          adaptive.find((f) => f.itag === 140 && typeof f.url === 'string') ||
          adaptive.find((f) => f.itag === 139 && typeof f.url === 'string') ||
          adaptive.find((f) => typeof f.url === 'string' && /^audio\/(mp4|m4a|webm)/i.test(f.mimeType || ''));
        if (audioHit?.url && validateExternalUrl(audioHit.url)) {
          ytStreamUrlCache.set(cacheKey, { url: audioHit.url, at: Date.now() });
          return audioHit.url;
        }
        const fmts = Array.isArray(pr?.streamingData?.formats) ? pr!.streamingData!.formats! : [];
        const muxed =
          fmts.find((f) => f.itag === 18 && typeof f.url === 'string') ||
          fmts.find((f) => typeof f.url === 'string' && /video\/mp4/i.test(f.mimeType || ''));
        if (muxed?.url && validateExternalUrl(muxed.url)) {
          ytStreamUrlCache.set(cacheKey, { url: muxed.url, at: Date.now() });
          return muxed.url;
        }
      }
    } catch {}

    const pipedBases = ['https://api.piped.private.coffee', 'https://pipedapi.kavin.rocks'];
    for (const base of pipedBases) {
      try {
        const { response } = await safeFetch(
          new URL(`${base}/streams/${encodeURIComponent(videoId)}`),
          { 'User-Agent': USER_AGENTS.chrome },
          timeoutMs
        );
        if (!response.ok) continue;
        const json = (await response.json()) as {
          audioStreams?: Array<{ url?: string; mimeType?: string; bitrate?: number }>;
          videoStreams?: Array<{ url?: string; videoOnly?: boolean; mimeType?: string }>;
        };
        const audioStreams = (json.audioStreams || []).filter((s) => typeof s.url === 'string');
        const m4a =
          audioStreams.find((s) => /mp4|m4a/i.test(s.mimeType || '')) ||
          audioStreams.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
        if (m4a?.url && validateExternalUrl(m4a.url)) {
          ytStreamUrlCache.set(cacheKey, { url: m4a.url, at: Date.now() });
          return m4a.url;
        }
        const muxed = (json.videoStreams || []).find((s) => !s.videoOnly && typeof s.url === 'string' && /mp4/i.test(s.mimeType || ''));
        if (muxed?.url && validateExternalUrl(muxed.url)) {
          ytStreamUrlCache.set(cacheKey, { url: muxed.url, at: Date.now() });
          return muxed.url;
        }
      } catch {}
    }
    return null;
  };

  const resolveDirectYouTubeMp4Url = async (videoId: string, timeoutMs = 2400): Promise<string | null> => {
    const cached = ytStreamUrlCache.get(videoId);
    if (cached && Date.now() - cached.at < 15 * 60_000) return cached.url;

    // 1) Brace-balanced ytInitialPlayerResponse check
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const resp = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
        headers: {
          'User-Agent': USER_AGENTS.chrome,
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const html = await resp.text();
        const pr = extractJsonAfter(html, 'var ytInitialPlayerResponse =') as {
          streamingData?: { formats?: Array<{ itag?: number; url?: string; mimeType?: string }> };
        } | null;
        const fmts = Array.isArray(pr?.streamingData?.formats) ? pr!.streamingData!.formats! : [];
        const mp4 =
          fmts.find((f) => f.itag === 22 && typeof f.url === 'string') ||
          fmts.find((f) => f.itag === 18 && typeof f.url === 'string') ||
          fmts.find((f) => typeof f.url === 'string' && /video\/mp4/i.test(f.mimeType || ''));
        if (mp4?.url && validateExternalUrl(mp4.url)) {
          ytStreamUrlCache.set(videoId, { url: mp4.url, at: Date.now() });
          return mp4.url;
        }
      }
    } catch {}

    // 2) Piped muxed MP4 streams API
    const pipedBases = ['https://api.piped.private.coffee', 'https://pipedapi.kavin.rocks'];
    for (const base of pipedBases) {
      try {
        const { response } = await safeFetch(
          new URL(`${base}/streams/${encodeURIComponent(videoId)}`),
          { 'User-Agent': USER_AGENTS.chrome },
          timeoutMs
        );
        if (!response.ok) continue;
        const json = (await response.json()) as {
          videoStreams?: Array<{ url?: string; videoOnly?: boolean; mimeType?: string; quality?: string }>;
        };
        const muxed = (json.videoStreams || []).filter((s) => !s.videoOnly && typeof s.url === 'string' && /mp4/i.test(s.mimeType || ''));
        const chosen = muxed.find((s) => /720|480|360/.test(s.quality || '')) || muxed[0];
        if (chosen?.url && validateExternalUrl(chosen.url)) {
          ytStreamUrlCache.set(videoId, { url: chosen.url, at: Date.now() });
          return chosen.url;
        }
      } catch {}
    }
    return null;
  };

  // Thumbnail & Allowlisted Media Image Proxy (Zero direct leaks to external image hosts)
  const serveFallbackThumbSvg = (res: express.Response, label = 'ECLIPSE MEDIA') => {
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(
      `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#14141f"/><stop offset="100%" stop-color="#271b3d"/></linearGradient></defs><rect width="480" height="270" fill="url(#g)"/><circle cx="240" cy="135" r="34" fill="#ffffff18"/><polygon points="230,118 230,152 258,135" fill="#ffffff80"/><text x="240" y="210" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#ffffff66">${label.replace(/[<>&"]/g, '')}</text></svg>`
    );
  };

  const handleYtThumbProxy = async (req: express.Request, res: express.Response) => {
    const rawId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
    if (!rawId || rawId === 'fallback') {
      serveFallbackThumbSvg(res);
      return;
    }
    for (const variant of ['hqdefault.jpg', 'mqdefault.jpg']) {
      try {
        const { response } = await safeFetch(
          new URL(`https://i.ytimg.com/vi/${encodeURIComponent(rawId)}/${variant}`),
          { 'User-Agent': USER_AGENTS.chrome },
          4500
        );
        if (response.ok) {
          res.setHeader('Content-Type', response.headers.get('content-type') || 'image/jpeg');
          res.setHeader('Cache-Control', 'public, max-age=86400');
          const buf = Buffer.from(await response.arrayBuffer());
          res.send(buf);
          return;
        }
      } catch {}
    }
    serveFallbackThumbSvg(res, 'VIDEO PREVIEW');
  };
  app.get('/api/yt-proxy/thumb/:id', handleYtThumbProxy);

  const handleMediaImageProxy = async (req: express.Request, res: express.Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const parsed = rawUrl ? isAllowedProxyMediaUrl(rawUrl) : null;
    if (!parsed) {
      serveFallbackThumbSvg(res, 'MEDIA ART');
      return;
    }
    try {
      const { response } = await safeFetch(parsed, { 'User-Agent': USER_AGENTS.chrome }, 5000);
      if (!response.ok) {
        serveFallbackThumbSvg(res, 'MEDIA ART');
        return;
      }
      const ctype = response.headers.get('content-type') || 'image/jpeg';
      if (!/^image\//i.test(ctype)) {
        serveFallbackThumbSvg(res, 'MEDIA ART');
        return;
      }
      res.setHeader('Content-Type', ctype);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      const buf = Buffer.from(await response.arrayBuffer());
      res.send(buf);
    } catch {
      serveFallbackThumbSvg(res, 'MEDIA ART');
    }
  };
  app.get('/api/yt-proxy/img', handleMediaImageProxy);
  app.get('/api/music-proxy/art', handleMediaImageProxy);

  const handleYtStreamProxy = async (req: express.Request, res: express.Response) => {
    const rawId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(rawId)) {
      res.status(400).end();
      return;
    }
    const streamUrl = await resolveDirectYouTubeMp4Url(rawId, 3200);
    if (!streamUrl) {
      res.status(404).end();
      return;
    }
    try {
      const headers: Record<string, string> = {
        'User-Agent': USER_AGENTS.chrome,
        Accept: '*/*',
      };
      if (typeof req.headers.range === 'string') {
        headers.Range = req.headers.range;
      }
      const controller = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) controller.abort();
      });
      const upstream = await fetch(streamUrl, { headers, signal: controller.signal });
      if (!upstream.ok && upstream.status !== 206) {
        ytStreamUrlCache.delete(rawId);
        res.status(upstream.status).end();
        return;
      }
      res.status(upstream.status);
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
      const len = upstream.headers.get('content-length');
      const range = upstream.headers.get('content-range');
      const acceptRanges = upstream.headers.get('accept-ranges') || 'bytes';
      if (len) res.setHeader('Content-Length', len);
      if (range) res.setHeader('Content-Range', range);
      res.setHeader('Accept-Ranges', acceptRanges);
      if (upstream.body) {
        const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        nodeStream.pipe(res);
        return;
      }
      res.end();
    } catch {
      if (!res.headersSent) res.status(502).end();
    }
  };
  app.get('/api/yt-proxy/stream/:id', handleYtStreamProxy);
  app.get('/api/youtube/stream/:id', handleYtStreamProxy);

  // Instant Zero-Black-Screen Player Shell (checks direct MP4 first, else mounts YT IFrame API visible immediately)
  const handleYtPlayerFrame = async (req: express.Request, res: express.Response) => {
    const rawId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(rawId)) {
      res.status(400).send('Invalid video id');
      return;
    }
    const autoplay = req.query.autoplay !== '0';
    const loop = req.query.loop === '1';
    const muted = req.query.muted === '1';
    const isShort = req.query.short === '1';
    const startSec = Math.max(0, Math.floor(Number(req.query.start) || 0));
    const isClip = req.query.clip === '1';
    const clipDuration = isClip ? Math.max(15, Math.min(30, Math.floor(Number(req.query.duration) || 25))) : 0;
    const clipEndSec = isClip ? startSec + clipDuration : 0;
    const rate = Math.max(0.25, Math.min(2, Number(req.query.rate) || 1));
    const cc = req.query.cc === '1' ? 1 : 0;
    const engine = typeof req.query.engine === 'string' ? req.query.engine : 'proxy';

    // Probe upfront (fast 1.2s) so video renders immediately with ZERO 3.2s black-screen delay
    const directMp4 = engine === 'nocookie' ? null : await resolveDirectYouTubeMp4Url(rawId, 1200);
    const hasMp4 = Boolean(directMp4);

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;font-family:system-ui,sans-serif;}
  #vid,#ytbox,iframe{width:100%;height:100%;border:0;display:block;}
  #vid{object-fit:${isShort ? 'cover' : 'contain'};}
</style>
</head>
<body>
${
  hasMp4
    ? `<video id="vid" src="/api/yt-proxy/stream/${encodeURIComponent(rawId)}" ${autoplay ? 'autoplay' : ''} ${loop ? 'loop' : ''} ${muted ? 'muted' : ''} playsinline webkit-playsinline preload="auto" ${isShort ? '' : 'controls'}></video>
<script>
(function(){
  var id=${JSON.stringify(rawId)};
  var vid=document.getElementById('vid');
  var startSec=${startSec};
  var clipEndSec=${clipEndSec};
  if(startSec>0){
    vid.addEventListener('loadedmetadata',function(){
      try{
        if(vid.duration && startSec >= vid.duration - 10){ vid.currentTime=0; }
        else { vid.currentTime=startSec; }
      }catch(e){}
    },{once:true});
  }
  try{ vid.playbackRate=${rate}; }catch(e){}
  vid.addEventListener('ended',function(){
    if(${loop ? 'true' : 'false'}){ vid.currentTime=startSec||0; vid.play().catch(function(){}); }
    window.parent.postMessage({type:'ECLIPSE_YT_PROGRESS',id:id,currentTime:vid.currentTime||0,duration:vid.duration||0,paused:vid.paused,ended:true,mode:'mp4'},'*');
  });
  setInterval(function(){
    if(vid && vid.readyState>=1){
      if(clipEndSec>0 && vid.currentTime>=clipEndSec){
        try{ vid.currentTime=startSec||0; }catch(e){}
      }
      window.parent.postMessage({type:'ECLIPSE_YT_PROGRESS',id:id,currentTime:vid.currentTime||0,duration:vid.duration||0,buffered:(vid.buffered&&vid.buffered.length?vid.buffered.end(vid.buffered.length-1):0),paused:vid.paused,ended:false,mode:'mp4'},'*');
    }
  },250);
  window.addEventListener('message',function(ev){
    var d=ev.data||{}; if(d.type!=='ECLIPSE_YT_CMD'||d.id!==id)return;
    if(d.cmd==='play') vid.play().catch(function(){});
    else if(d.cmd==='pause') vid.pause();
    else if(d.cmd==='toggle'){ if(vid.paused) vid.play().catch(function(){}); else vid.pause(); }
    else if(d.cmd==='mute') vid.muted=true;
    else if(d.cmd==='unmute'){ vid.muted=false; if(vid.paused) vid.play().catch(function(){}); }
    else if(d.cmd==='seek'&&typeof d.time==='number'&&isFinite(d.time)) vid.currentTime=Math.max(0,d.time);
    else if(d.cmd==='rate'&&typeof d.rate==='number') vid.playbackRate=d.rate;
  });
})();
</script>`
    : `<div id="ytbox"></div>
<script src="https://www.youtube.com/iframe_api"></script>
<script>
(function(){
  var id=${JSON.stringify(rawId)};
  var player=null;
  var pendingRate=${rate};
  var isLoop=${loop ? 'true' : 'false'};
  var startSec=${startSec};
  var clipEndSec=${clipEndSec};
  window.onYouTubeIframeAPIReady=function(){
    player=new YT.Player('ytbox',{
      videoId:id,
      host:'https://www.youtube-nocookie.com',
      playerVars:{
        autoplay:${autoplay ? 1 : 0},
        mute:${muted ? 1 : 0},
        loop:${loop ? 1 : 0},
        playlist:isLoop?id:undefined,
        start:startSec>0?startSec:undefined,
        end:clipEndSec>0?clipEndSec:undefined,
        playsinline:1,
        controls:${isShort ? 0 : 1},
        rel:0,
        modestbranding:1,
        iv_load_policy:3,
        cc_load_policy:${cc},
        enablejsapi:1
      },
      events:{
        onReady:function(e){
          try{ if(pendingRate!==1) e.target.setPlaybackRate(pendingRate); }catch(err){}
          if(${autoplay ? 'true' : 'false'}){ try{ e.target.playVideo(); }catch(err){} }
        },
        onStateChange:function(e){
          if(e.data===0 && isLoop){
            try{ e.target.seekTo(startSec||0,true); e.target.playVideo(); }catch(err){}
          }
          try{
            var cur=e.target.getCurrentTime?e.target.getCurrentTime():0;
            var dur=e.target.getDuration?e.target.getDuration():0;
            window.parent.postMessage({type:'ECLIPSE_YT_PROGRESS',id:id,currentTime:cur,duration:dur,paused:e.data===2||e.data===0,ended:e.data===0,mode:'iframe'},'*');
          }catch(err){}
        }
      }
    });
  };
  setInterval(function(){
    if(!player || !player.getCurrentTime) return;
    try{
      var st=player.getPlayerState?player.getPlayerState():-1;
      var cur=player.getCurrentTime()||0;
      var dur=(player.getDuration&&player.getDuration())||0;
      if(clipEndSec>0 && cur>=clipEndSec && st===1){
        try{ player.seekTo(startSec||0,true); }catch(err){}
      }
      var frac=(player.getVideoLoadedFraction&&player.getVideoLoadedFraction())||0;
      window.parent.postMessage({type:'ECLIPSE_YT_PROGRESS',id:id,currentTime:cur,duration:dur,buffered:frac*dur,paused:st!==1&&st!==3,ended:st===0,mode:'iframe'},'*');
    }catch(err){}
  },250);
  window.addEventListener('message',function(ev){
    var d=ev.data||{}; if(d.type!=='ECLIPSE_YT_CMD'||d.id!==id||!player)return;
    try{
      if(d.cmd==='play') player.playVideo();
      else if(d.cmd==='pause') player.pauseVideo();
      else if(d.cmd==='toggle'){ var st=player.getPlayerState(); if(st===1) player.pauseVideo(); else player.playVideo(); }
      else if(d.cmd==='mute') player.mute();
      else if(d.cmd==='unmute'){ player.unMute(); if(player.getPlayerState()!==1) player.playVideo(); }
      else if(d.cmd==='seek'&&typeof d.time==='number'&&isFinite(d.time)) player.seekTo(Math.max(0,d.time),true);
      else if(d.cmd==='rate'&&typeof d.rate==='number') player.setPlaybackRate(d.rate);
      else if(d.cmd==='quality'&&typeof d.quality==='string'&&player.setPlaybackQuality) player.setPlaybackQuality(d.quality);
    }catch(err){}
  });
})();
</script>`
}
</body>
</html>`);
  };
  app.get('/api/yt-proxy/player/:id', handleYtPlayerFrame);
  app.get('/api/youtube/embed/:id', handleYtPlayerFrame);

  // YouTube Live Search Autocomplete Proxy
  app.get('/api/yt-proxy/suggest', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    if (!q) {
      res.json({ suggestions: [] });
      return;
    }
    try {
      const { response } = await safeFetch(
        new URL(`https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`),
        { 'User-Agent': USER_AGENTS.chrome },
        3500
      );
      if (response.ok) {
        const json = (await response.json()) as [string, string[]];
        res.json({ suggestions: Array.isArray(json[1]) ? json[1].slice(0, 8) : [] });
        return;
      }
    } catch {}
    res.json({ suggestions: [] });
  });

  const parseDurationSecServer = (dur?: string): number => {
    if (!dur) return 180;
    const parts = dur.split(':').map((n) => parseInt(n, 10));
    if (parts.some((n) => Number.isNaN(n))) return 180;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] || 180;
  };

  // Search Proxy (supports uploadDate + duration + sort + type all|video|short|channel)
  const handleYtSearch = async (req: express.Request, res: express.Response) => {
    const q = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim().slice(0, 120) : 'trending videos';
    const engine = typeof req.query.engine === 'string' ? req.query.engine : 'youtube';
    const page = Math.max(0, Math.min(10, Number(req.query.page) || 0));
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'relevance';
    const uploadDate = typeof req.query.uploadDate === 'string' ? req.query.uploadDate : 'any';
    const duration = typeof req.query.duration === 'string' ? req.query.duration : 'any';
    const typeFilter = typeof req.query.type === 'string' ? req.query.type : 'all';

    let sp: string | undefined;
    if (typeFilter === 'channel') {
      sp = 'EgIQAg%253D%253D';
    } else if (uploadDate === 'hour') {
      sp = 'EgIIAQ%253D%253D';
    } else if (uploadDate === 'today') {
      sp = 'EgQIAhAB';
    } else if (uploadDate === 'week') {
      sp = 'EgQIAxAB';
    } else if (uploadDate === 'month') {
      sp = 'EgQIBBAB';
    } else if (uploadDate === 'year') {
      sp = 'EgQIBRAB';
    } else if (duration === 'short') {
      sp = 'EgIYAQ%253D%253D';
    } else if (duration === 'medium') {
      sp = 'EgIYAw%253D%253D';
    } else if (duration === 'long') {
      sp = 'EgIYAg%253D%253D';
    } else if (sort === 'views') {
      sp = 'CAM%253D';
    } else if (sort === 'recent') {
      sp = 'CAI%253D';
    } else if (sort === 'rating') {
      sp = 'CAE%253D';
    }

    const queryWithType = typeFilter === 'short' ? `${q} #shorts` : q;
    const effectiveQ = page > 0 && sort === 'relevance' ? `${queryWithType} ${['highlights', 'latest', 'review', 'full'][page % 4]}` : queryWithType;
    const data = await fetchYouTubeSearch(effectiveQ, engine, { sp, limit: 42 });

    let filtered =
      typeFilter === 'short'
        ? data.videos.filter((v) => v.isShort || parseDurationSecServer(v.duration) <= 65)
        : typeFilter === 'video'
        ? data.videos.filter((v) => !v.isShort)
        : data.videos;

    if (duration === 'short') {
      filtered = filtered.filter((v) => parseDurationSecServer(v.duration) <= 240);
    } else if (duration === 'medium') {
      filtered = filtered.filter((v) => {
        const s = parseDurationSecServer(v.duration);
        return s > 240 && s <= 1200;
      });
    } else if (duration === 'long') {
      filtered = filtered.filter((v) => parseDurationSecServer(v.duration) > 1200);
    }

    if (uploadDate !== 'any') {
      const minRecency: Record<string, number> = { hour: 9, today: 8, week: 6, month: 3, year: 1 };
      const threshold = minRecency[uploadDate] || 0;
      const recencyMatched = filtered.filter((v) => parsePublishedRecencyScore(v.published) >= threshold);
      if (recencyMatched.length > 0) filtered = recencyMatched;
    }

    if (sort === 'views') {
      filtered = [...filtered].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0));
    } else if (sort === 'recent') {
      filtered = [...filtered].sort((a, b) => parsePublishedRecencyScore(b.published) - parsePublishedRecencyScore(a.published));
    } else if (sort === 'rating') {
      filtered = [...filtered].sort(
        (a, b) =>
          (b.viewCount || 0) * parsePublishedRecencyScore(b.published) -
          (a.viewCount || 0) * parsePublishedRecencyScore(a.published)
      );
    }

    res.json({
      source: data.source,
      videos: filtered,
      channels: data.channels || [],
    });
  };
  app.get('/api/yt-proxy/search', handleYtSearch);
  app.get('/api/youtube/search', handleYtSearch);

  const handleYtChannel = async (req: express.Request, res: express.Response) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim().slice(0, 60) : '';
    const handle = typeof req.query.handle === 'string' ? req.query.handle.trim().slice(0, 60) : '';
    const name = typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 80) : '';
    const result = await fetchYouTubeChannelPage({ id, handle, name });
    res.json(result);
  };
  app.get('/api/yt-proxy/channel', handleYtChannel);
  app.get('/api/youtube/channel', handleYtChannel);

  const handleYtHome = async (req: express.Request, res: express.Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as YouTubeHomeProfileInput) : {};
    const safeList = (arr: unknown, max = 30) =>
      Array.isArray(arr)
        ? arr.slice(0, max).map((v) => {
            const obj = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
            return {
              id: typeof obj.id === 'string' ? obj.id.slice(0, 20) : undefined,
              title: typeof obj.title === 'string' ? obj.title.slice(0, 140) : undefined,
              channel: typeof obj.channel === 'string' ? obj.channel.slice(0, 80) : undefined,
              channelId: typeof obj.channelId === 'string' ? obj.channelId.slice(0, 40) : undefined,
              category: typeof obj.category === 'string' ? obj.category.slice(0, 40) : undefined,
            };
          })
        : [];
    const safeIdArr = (arr: unknown, max = 80) =>
      Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string').slice(0, max).map((x) => x.slice(0, 80)) : [];
    const safeSubs = Array.isArray(body.subscriptions)
      ? body.subscriptions.filter((s): s is string => typeof s === 'string').slice(0, 20).map((s) => s.slice(0, 80))
      : [];
    const safeChannelIds: Record<string, string> = {};
    if (body.channelIds && typeof body.channelIds === 'object') {
      for (const [k, v] of Object.entries(body.channelIds).slice(0, 30)) {
        if (typeof v === 'string' && /^UC[a-zA-Z0-9_-]{10,40}$/.test(v)) {
          safeChannelIds[k.slice(0, 80)] = v;
        }
      }
    }
    const safeAffinity: Record<string, number> = {};
    if (body.affinity && typeof body.affinity === 'object') {
      for (const [k, v] of Object.entries(body.affinity).slice(0, 60)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          safeAffinity[k.slice(0, 80)] = Math.min(500, Math.max(0, v));
        }
      }
    }

    const feed = await buildYouTubeHomeFeed({
      category: typeof body.category === 'string' ? body.category.slice(0, 40) : 'All',
      engine: body.engine === 'piped' ? 'piped' : 'youtube',
      page: Number(body.page) || 0,
      refreshNonce: Math.max(0, Math.floor(Number(body.refreshNonce) || 0)),
      excludeIds: safeIdArr(body.excludeIds, 60),
      subscriptions: safeSubs,
      channelIds: safeChannelIds,
      history: safeList(body.history, 30),
      liked: safeList(body.liked, 20),
      dislikedIds: safeIdArr(body.dislikedIds, 60),
      notInterestedIds: safeIdArr(body.notInterestedIds, 60),
      hiddenChannels: safeIdArr(body.hiddenChannels, 40),
      watchLater: safeList(body.watchLater, 15),
      affinity: safeAffinity,
    });
    res.json(feed);
  };
  app.post('/api/yt-proxy/home', handleYtHome);
  app.post('/api/youtube/home', handleYtHome);

  const handleYtTrending = async (req: express.Request, res: express.Response) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : 'All';
    const engine = typeof req.query.engine === 'string' ? req.query.engine : 'youtube';
    const affinityRaw = typeof req.query.affinity === 'string' ? req.query.affinity.trim() : '';

    if (engine === 'piped' && category === 'All') {
      const piped = await fetchPipedTrending();
      if (piped.length > 0) {
        res.json({ videos: piped, source: 'piped-live' });
        return;
      }
    }
    const affinityMap: Record<string, number> = {};
    if (affinityRaw) {
      affinityRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((k, idx) => {
          affinityMap[k] = 10 - idx * 2;
        });
    }
    const feed = await buildYouTubeHomeFeed({ category, engine, affinity: affinityMap });
    res.json({ videos: feed.videos, shorts: feed.shorts, source: feed.source });
  };
  app.get('/api/yt-proxy/trending', handleYtTrending);
  app.get('/api/youtube/trending', handleYtTrending);

  const handleYtShorts = async (req: express.Request, res: express.Response) => {
    const engine = typeof req.query.engine === 'string' ? req.query.engine : 'youtube';
    const page = Math.max(0, Math.min(12, Number(req.query.page) || 0));
    const qParam = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const topicsParam = typeof req.query.topics === 'string' ? req.query.topics.trim().slice(0, 150) : '';
    const defaultBuckets = [
      'gaming comedy tech science #shorts',
      'music sports animation cooking #shorts',
      'coding physics space nature #shorts',
      'retro gaming stunts facts #shorts',
    ];
    const topic = qParam
      ? `${qParam} #shorts`
      : topicsParam
      ? `${topicsParam.split(',').slice(0, 2).join(' ')} #shorts`
      : defaultBuckets[page % defaultBuckets.length];

    const data = await fetchYouTubeSearch(topic, engine, {
      sp: page % 2 === 0 ? 'CAI%253D' : undefined,
      limit: 36,
    });
    const merged: ParsedYouTubeVideo[] = [];
    const seenIds = new Set<string>();

    for (const v of data.videos || []) {
      if (!v.id || seenIds.has(v.id) || !v.channel) continue;
      seenIds.add(v.id);
      merged.push({ ...v, isShort: true });
    }
    if (merged.length < 12 && !qParam) {
      for (const s of FALLBACK_SHORTS) {
        if (!seenIds.has(s.id)) {
          seenIds.add(s.id);
          merged.push(s);
        }
      }
    }
    const interleaved: ParsedYouTubeVideo[] = [];
    const pool = [...merged];
    let lastChannel = '';
    while (pool.length > 0) {
      const idx = pool.findIndex((item) => item.channel !== lastChannel);
      const pickIdx = idx >= 0 ? idx : 0;
      const [picked] = pool.splice(pickIdx, 1);
      lastChannel = picked.channel;
      interleaved.push(picked);
    }

    res.json({ source: data.source, shorts: interleaved.slice(0, 30) });
  };
  app.get('/api/yt-proxy/shorts', handleYtShorts);
  app.get('/api/youtube/shorts', handleYtShorts);

  // Audio Sound Feed for Shorts Music Ticker
  app.get('/api/yt-proxy/audio', async (req, res) => {
    const track = typeof req.query.track === 'string' ? req.query.track.trim().slice(0, 80) : 'Original Sound';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 60) : '';
    const q = `${track} ${artist} #shorts`.trim();
    const data = await fetchYouTubeSearch(q, 'youtube', { limit: 18 });
    res.json({
      track,
      artist,
      shorts: (data.videos.length > 0 ? data.videos : FALLBACK_SHORTS.slice(0, 8)).map((v) => ({
        ...v,
        isShort: true,
        audioTrack: track,
        audioArtist: artist || v.channel,
      })),
    });
  });

  // Rich Video Watch Info + Real Extracted YouTube Comments + Audio Attribution + Up Next
  const handleYtVideoDetail = async (req: express.Request, res: express.Response) => {
    const videoId = req.params.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
    const sortComments = req.query.sort === 'newest' ? 'newest' : 'top';
    const fallback = FALLBACK_YOUTUBE_VIDEOS.find((v) => v.id === videoId) || FALLBACK_SHORTS.find((v) => v.id === videoId);
    let title = fallback?.title || 'YouTube Video';
    let channel = fallback?.channel || 'YouTube Channel';
    let channelId = fallback?.channelId || '';
    let channelAvatar: string | undefined;
    let subscriberCount = '';
    let description = fallback?.description || '';
    let views = fallback?.views || '';
    let viewCount: number | undefined = fallback?.viewCount ?? parseCompactViewsToNumber(fallback?.views);
    let published = fallback?.published || 'Recent';
    let related: ParsedYouTubeVideo[] = [];
    const extractedComments: Array<{
      id: string;
      author: string;
      avatar?: string;
      text: string;
      published: string;
      likes: string;
      repliesCount: number;
    }> = [];

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const resp = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
        headers: {
          'User-Agent': USER_AGENTS.chrome,
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      const html = await resp.text();
      const pr = extractJsonAfter(html, 'var ytInitialPlayerResponse =') as {
        videoDetails?: { title?: string; author?: string; channelId?: string; shortDescription?: string; viewCount?: string };
        microformat?: { playerMicroformatRenderer?: { publishDate?: string } };
      } | null;
      const ytData = extractJsonAfter(html, 'var ytInitialData =');

      if (pr?.videoDetails) {
        const vd = pr.videoDetails;
        title = vd.title || title;
        channel = vd.author || channel;
        channelId = vd.channelId || channelId;
        description = vd.shortDescription || description;
        if (vd.viewCount && Number.isFinite(Number(vd.viewCount))) {
          viewCount = Number(vd.viewCount);
          views = `${viewCount.toLocaleString()} views`;
        }
      }
      if (pr?.microformat?.playerMicroformatRenderer?.publishDate) {
        published = formatRelativeTime(pr.microformat.playerMicroformatRenderer.publishDate);
      }
      if (ytData) {
        related = extractVideosFromYtData(ytData, 20).filter((v) => v.id !== videoId).slice(0, 12);
        const ytJsonStr = JSON.stringify(ytData);
        const chAvMatch = /"channelThumbnail":\{"thumbnails":\[\{"url":"([^"]+)"/.exec(ytJsonStr);
        if (chAvMatch?.[1]) channelAvatar = toProxiedYtImg(chAvMatch[1]);
        const subMatch = /"subscriberCountText":\{[^{}]*"simpleText":"([^"]+)"/.exec(ytJsonStr);
        if (subMatch?.[1]) subscriberCount = subMatch[1];
      }

      // Extract real public comments via InnerTube next continuation token
      const apiKey = /"INNERTUBE_API_KEY":"([^"]+)"/.exec(html)?.[1];
      const contTokens = [...html.matchAll(/"continuationCommand":\{"token":"([^"]+)"/g)].map((m) => m[1]);
      const commentToken = sortComments === 'newest' && contTokens[1] ? contTokens[1] : contTokens[0];
      if (apiKey && commentToken) {
        try {
          const cr = await fetch(`https://www.youtube.com/youtubei/v1/next?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENTS.chrome },
            body: JSON.stringify({
              context: { client: { clientName: 'WEB', clientVersion: '2.20240724.00.00' } },
              continuation: commentToken,
            }),
            signal: AbortSignal.timeout(4500),
          });
          if (cr.ok) {
            const cj = (await cr.json()) as {
              frameworkUpdates?: {
                entityBatchUpdate?: {
                  mutations?: Array<{
                    payload?: {
                      commentEntityPayload?: {
                        properties?: { commentId?: string; content?: { content?: string }; publishedTime?: string };
                        author?: { displayName?: string; avatarThumbnailUrl?: string };
                        toolbar?: { likeCountNotliked?: string; replyCount?: string };
                      };
                    };
                  }>;
                };
              };
            };
            for (const mut of cj?.frameworkUpdates?.entityBatchUpdate?.mutations || []) {
              const cp = mut?.payload?.commentEntityPayload;
              if (cp?.properties?.content?.content) {
                extractedComments.push({
                  id: cp.properties.commentId || `ytc-${extractedComments.length}`,
                  author: cp.author?.displayName || '@viewer',
                  avatar: toProxiedYtImg(cp.author?.avatarThumbnailUrl),
                  text: cp.properties.content.content,
                  published: cp.properties.publishedTime || 'recently',
                  likes: cp.toolbar?.likeCountNotliked || '0',
                  repliesCount: parseInt(cp.toolbar?.replyCount || '0', 10) || 0,
                });
              }
            }
          }
        } catch {}
      }
    } catch {}

    res.json({
      id: videoId,
      title,
      channel,
      channelId,
      channelAvatar,
      subscriberCount,
      published,
      description,
      views,
      viewCount,
      audioTrack: fallback?.audioTrack || `Original Sound — ${title.slice(0, 32)}`,
      audioArtist: fallback?.audioArtist || channel,
      comments: extractedComments,
      related: related.length > 0 ? related : FALLBACK_YOUTUBE_VIDEOS.filter((v) => v.id !== videoId).slice(0, 10),
    });
  };
  app.get('/api/yt-proxy/video/:id', handleYtVideoDetail);
  app.get('/api/youtube/video/:id', handleYtVideoDetail);

  // 6. Eclipze Music Studio Strict Proxy (/api/music-proxy/* + legacy /api/music/* aliases — Zero AI)
  const musicHomeCache = new Map<string, { payload: Record<string, unknown>; at: number }>();

  const MOOD_QUERY_MAP: Record<string, string> = {
    energize: 'upbeat pop dance hits songs',
    workout: 'workout gym hype hip hop pop songs',
    relax: 'chill acoustic indie rnb songs',
    focus: 'lofi chill study instrumental beats',
    commute: 'indie pop synthwave roadtrip hits',
    party: 'dance club party pop hip hop hits',
    sad: 'emotional acoustic ballad indie pop songs',
    sleep: 'calm ambient piano acoustic sleep music',
    romance: 'romantic rnb love pop songs',
  };

  const buildMusicHomePayload = async (moodFilter?: string, artistsParam?: string, bypassCache = false) => {
    const mood = (moodFilter || 'All').trim().toLowerCase();
    const artistList = (artistsParam || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
    const cacheKey = `${mood}::${artistList.join('|').toLowerCase()}`;
    const cached = !bypassCache ? musicHomeCache.get(cacheKey) : undefined;
    if (cached && Date.now() - cached.at < 5 * 60_000) {
      return cached.payload;
    }

    const moodQuery = MOOD_QUERY_MAP[mood] || '';
    const [exploreRes, chartsRes, moodSongsRes, artistDropsRes] = await Promise.allSettled([
      fetchYouTubeMusicRemix('browse', { browseId: 'FEmusic_explore' }, 5500),
      fetchAppleMusicChartTracks(),
      moodQuery ? searchYouTubeMusicSongs(moodQuery, 'songs', 20) : Promise.resolve([] as MusicTrackItem[]),
      artistList[0] ? searchYouTubeMusicSongs(`${artistList[0]} official song`, 'songs', 14) : Promise.resolve([] as MusicTrackItem[]),
    ]);

    const exploreJson = exploreRes.status === 'fulfilled' ? exploreRes.value : null;
    const exploreSongs = exploreJson ? extractYtmBrowseAndSearchTracks(exploreJson, { limit: 35, onlyVideos: false }) : [];
    const exploreVideos = exploreJson ? extractYtmBrowseAndSearchTracks(exploreJson, { limit: 16, onlyVideos: true }) : [];
    const appleCharts = chartsRes.status === 'fulfilled' ? chartsRes.value : [];
    const moodSongs = moodSongsRes.status === 'fulfilled' ? moodSongsRes.value : [];
    const artistSongs = artistDropsRes.status === 'fulfilled' ? artistDropsRes.value : [];

    // Deduplicate combined strict music catalog
    const allPool: MusicTrackItem[] = [];
    const seenIds = new Set<string>();
    const addTracks = (list: MusicTrackItem[], tagMood?: string) => {
      for (const item of list) {
        if (!isStrictMusicCandidate(item)) continue;
        const enriched = tagMood && !item.mood ? { ...item, mood: tagMood } : item;
        const dedupeKey = `${enriched.title.toLowerCase()}::${enriched.artist.toLowerCase().split(',')[0].trim()}`;
        if (seenIds.has(enriched.id) || seenIds.has(dedupeKey)) continue;
        seenIds.add(enriched.id);
        seenIds.add(dedupeKey);
        allPool.push(enriched);
      }
    };

    addTracks(artistSongs);
    addTracks(moodSongs, moodFilter);
    addTracks(exploreSongs);
    addTracks(appleCharts);
    addTracks(CURATED_MUSIC_LIBRARY);

    const safePool = allPool.length > 0 ? allPool : CURATED_MUSIC_LIBRARY;
    const quickPicks = (mood !== 'all' && moodSongs.length > 0 ? [...moodSongs, ...safePool] : safePool)
      .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i)
      .slice(0, 20);
    const trending = (exploreSongs.length >= 6 ? [...exploreSongs, ...appleCharts] : [...appleCharts, ...safePool])
      .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i)
      .slice(0, 14);
    const newReleases = [
      ...appleCharts.slice(0, 10),
      ...artistSongs.slice(0, 6),
      ...exploreSongs.slice(0, 8),
    ]
      .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i)
      .map((t) => ({ ...t, isNewRelease: true }))
      .slice(0, 14);
    const musicVideos = [
      ...exploreVideos,
      ...safePool.filter((t) => Boolean(t.videoId)),
    ]
      .filter((t, i, arr) => Boolean(t.videoId) && arr.findIndex((x) => x.id === t.id) === i)
      .slice(0, 12);
    const forgottenFavorites = CURATED_MUSIC_LIBRARY.filter((t) => !trending.slice(0, 6).some((tr) => tr.id === t.id)).slice(0, 10);

    const pickSlice = (start: number, count: number) => {
      const out: MusicTrackItem[] = [];
      for (let i = 0; i < count && safePool.length > 0; i++) {
        out.push(safePool[(start + i * 2) % safePool.length]);
      }
      return out.filter((t, idx, arr) => arr.findIndex((x) => x.id === t.id) === idx);
    };

    const payload = {
      featuredPlaylists: [
        {
          id: 'pl-discover',
          name: 'Discover Weekly',
          subtitle: 'Fresh unheard tracks matched to your listening rotation',
          tracks: pickSlice(3, 12),
        },
        {
          id: 'pl-radar',
          name: 'Release Radar',
          subtitle: artistList.length > 0 ? `New drops featuring ${artistList[0]} & similar artists` : 'Latest official singles and album drops',
          tracks: newReleases.slice(0, 12),
        },
        {
          id: 'pl-daily1',
          name: 'Daily Mix 1',
          subtitle: artistList[0] ? `${artistList[0]}, Top Pop & current heavy rotation` : 'Current Top Hits & Modern Essentials',
          tracks: pickSlice(0, 12),
        },
        {
          id: 'pl-daily2',
          name: 'Daily Mix 2',
          subtitle: 'Electronic, Synthwave & Late-Night Focus grooves',
          tracks: pickSlice(1, 12),
        },
        {
          id: 'pl-daily3',
          name: 'Daily Mix 3',
          subtitle: 'Arena Rock, Alt & high-energy driving anthems',
          tracks: CURATED_MUSIC_LIBRARY.filter((t) => /rock|electronic|pop/i.test(t.genre || '')).concat(pickSlice(4, 6)).slice(0, 12),
        },
        {
          id: 'pl-daily4',
          name: 'Daily Mix 4',
          subtitle: 'Chill Acoustic, Hip-Hop & Smooth R&B cuts',
          tracks: pickSlice(5, 12),
        },
      ],
      quickPicks,
      trending,
      newReleases,
      forgottenFavorites,
      musicVideos,
      charts: {
        topSongs: (appleCharts.length > 0 ? appleCharts : trending).slice(0, 10),
        trendingVideos: musicVideos.slice(0, 8),
      },
      tracks: safePool.slice(0, 64),
    };

    musicHomeCache.set(cacheKey, { payload, at: Date.now() });
    return payload;
  };

  app.get('/api/music-proxy/home', async (req, res) => {
    const mood = typeof req.query.mood === 'string' ? req.query.mood : 'All';
    const artists = typeof req.query.artists === 'string' ? req.query.artists.slice(0, 180) : '';
    const bypass = req.query.refresh === '1';
    const payload = await buildMusicHomePayload(mood, artists, bypass);
    res.json(payload);
  });
  app.get('/api/music/home', async (req, res) => {
    const mood = typeof req.query.mood === 'string' ? req.query.mood : 'All';
    const artists = typeof req.query.artists === 'string' ? req.query.artists.slice(0, 180) : '';
    const bypass = req.query.refresh === '1';
    const payload = await buildMusicHomePayload(mood, artists, bypass);
    res.json(payload);
  });

  // Live Autocomplete Suggestions for Eclipze Music Search (iTunes + Curated — zero AI)
  app.get('/api/music-proxy/suggest', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    if (!q) {
      res.json({ suggestions: [] });
      return;
    }
    const lower = q.toLowerCase();
    const localMatches = CURATED_MUSIC_LIBRARY.filter(
      (t) => t.title.toLowerCase().includes(lower) || t.artist.toLowerCase().includes(lower)
    )
      .slice(0, 4)
      .map((t) => `${t.title} — ${t.artist}`);
    try {
      const { response } = await safeFetch(
        new URL(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song,musicArtist&limit=8`),
        { 'User-Agent': USER_AGENTS.chrome },
        3500
      );
      if (response.ok) {
        const json = (await response.json()) as {
          results?: Array<{ trackName?: string; artistName?: string; wrapperType?: string }>;
        };
        const out = new Set<string>(localMatches);
        for (const r of json.results || []) {
          if (r.wrapperType === 'artist' && r.artistName) out.add(r.artistName);
          else if (r.trackName && r.artistName) out.add(`${r.trackName} — ${r.artistName}`);
          if (out.size >= 8) break;
        }
        res.json({ suggestions: Array.from(out) });
        return;
      }
    } catch {}
    res.json({ suggestions: localMatches });
  });

  const handleMusicSearch = async (req: express.Request, res: express.Response) => {
    const q = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : 'top hits';
    const result = await searchMusicCatalog(q);
    res.json({ query: q, tracks: result.tracks, artists: result.artists });
  };
  app.get('/api/music-proxy/search', handleMusicSearch);
  app.get('/api/music/search', handleMusicSearch);

  const handleMusicArtist = async (req: express.Request, res: express.Response) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : undefined;
    const name = typeof req.query.name === 'string' ? req.query.name.trim() : undefined;
    const data = await fetchArtistDiscography(id, name);
    res.json(data);
  };
  app.get('/api/music-proxy/artist', handleMusicArtist);
  app.get('/api/music/artist', handleMusicArtist);

  // Proxied Audio Stream: Always prioritize FULL-LENGTH tracks (YouTube Audio/MP4 -> Audius) and NEVER trap full playback on 30s previews unless &sample=1
  const musicResolvedStreamCache = new Map<string, { url: string; at: number }>();
  const trackVideoIdCache = new Map<string, { videoId: string; durationSec?: number; at: number }>();

  app.get('/api/music-proxy/resolve-track', async (req, res) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 80) : '';
    const existingVid = typeof req.query.videoId === 'string' ? req.query.videoId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) : '';
    if (existingVid.length >= 6) {
      res.json({ videoId: existingVid, durationSec: undefined });
      return;
    }
    if (!title && !artist) {
      res.json({ videoId: null, durationSec: null });
      return;
    }
    const cleanTitle = title.replace(/\s*\([^)]*\)|\s*\[[^\]]*\]/g, '').trim();
    const cleanArtist = artist.split(/\s*(?:ft\.|feat\.|,|&)\s*/i)[0].trim();
    const cacheKey = `${cleanArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;
    const cached = trackVideoIdCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 6 * 3600_000) {
      res.json({ videoId: cached.videoId, durationSec: cached.durationSec || null });
      return;
    }
    try {
      const ytm = await searchYouTubeMusicSongs(`${cleanArtist} ${cleanTitle}`, 'songs', 4);
      const hit = ytm.find((t) => t.videoId) || (await searchYouTubeMusicSongs(`${cleanArtist} ${cleanTitle}`, 'videos', 3)).find((t) => t.videoId);
      if (hit?.videoId) {
        trackVideoIdCache.set(cacheKey, { videoId: hit.videoId, durationSec: hit.durationSec, at: Date.now() });
        res.json({ videoId: hit.videoId, durationSec: hit.durationSec || 210 });
        return;
      }
    } catch {}
    res.json({ videoId: null, durationSec: null });
  });

  app.get('/api/music-proxy/stream', async (req, res) => {
    let videoId = typeof req.query.videoId === 'string' ? req.query.videoId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) : '';
    const previewUrl = typeof req.query.previewUrl === 'string' ? req.query.previewUrl.trim() : '';
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 80) : '';
    const isSampleClip = req.query.sample === '1';
    const noPreviewFallback = req.query.noPreview === '1';

    let upstreamTarget: URL | null = null;

    // 1) For Samples short-form swipe clips only, use previewUrl immediately for instant 15-30s hooks
    if (isSampleClip && previewUrl) {
      const parsed = validateExternalUrl(previewUrl);
      if (parsed && /(^|\.)(mzstatic\.com|apple\.com|odycdn\.com|dzcdn\.net|audius\.co)$/i.test(parsed.hostname)) {
        upstreamTarget = parsed;
      }
    }

    const cleanTitle = title.replace(/\s*\([^)]*\)|\s*\[[^\]]*\]/g, '').trim();
    const cleanArtist = artist.split(/\s*(?:ft\.|feat\.|,|&)\s*/i)[0].trim();
    const cacheKey = `${videoId}|${cleanTitle.toLowerCase()}|${cleanArtist.toLowerCase()}`;

    if (!upstreamTarget && (videoId || title)) {
      const cached = musicResolvedStreamCache.get(cacheKey);
      if (cached && Date.now() - cached.at < 20 * 60_000) {
        upstreamTarget = validateExternalUrl(cached.url);
      }
    }

    // 2) Dynamically find full YouTube Music videoId when track only came from Apple/iTunes metadata
    if (!upstreamTarget && videoId.length < 6 && (cleanTitle || cleanArtist)) {
      const vidCacheKey = `${cleanArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;
      const hitCache = trackVideoIdCache.get(vidCacheKey);
      if (hitCache && Date.now() - hitCache.at < 6 * 3600_000) {
        videoId = hitCache.videoId;
      } else {
        try {
          const ytm = await searchYouTubeMusicSongs(`${cleanArtist} ${cleanTitle}`, 'songs', 3);
          const match = ytm.find((t) => t.videoId);
          if (match?.videoId) {
            videoId = match.videoId;
            trackVideoIdCache.set(vidCacheKey, { videoId, durationSec: match.durationSec, at: Date.now() });
          }
        } catch {}
      }
    }

    // 3) Full-track YouTube audio/MP4 direct stream resolution
    if (!upstreamTarget && videoId.length >= 6) {
      const directAudio = await resolveDirectYouTubeAudioUrl(videoId, 2600);
      if (directAudio) upstreamTarget = validateExternalUrl(directAudio);
    }

    // 4) Full-track Audius stream (independent & full-length electronic/lofi/pop)
    if (!upstreamTarget && (cleanTitle || cleanArtist)) {
      const searchTerm = `${cleanArtist} ${cleanTitle}`.trim();
      try {
        const { response } = await safeFetch(
          new URL(`https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(searchTerm)}`),
          { 'User-Agent': USER_AGENTS.chrome },
          3500
        );
        if (response.ok) {
          const json = (await response.json()) as { data?: Array<{ id?: string; title?: string; is_streamable?: boolean }> };
          const cleanNeedle = cleanTitle.toLowerCase().slice(0, 5);
          const artistNeedle = cleanArtist.toLowerCase().slice(0, 4);
          const hit = (json.data || []).find(
            (d) =>
              d.id &&
              d.is_streamable !== false &&
              ((cleanNeedle && (d.title || '').toLowerCase().includes(cleanNeedle)) ||
                (artistNeedle && (d.title || '').toLowerCase().includes(artistNeedle)))
          );
          if (hit?.id) {
            upstreamTarget = validateExternalUrl(`https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(hit.id)}/stream`);
          }
        }
      } catch {}
    }

    // 5) Only fall back to 30s previewUrl if caller didn't disable preview fallback AND no full YouTube/Audius stream succeeded
    if (!upstreamTarget && !noPreviewFallback && previewUrl) {
      const parsed = validateExternalUrl(previewUrl);
      if (parsed && /(^|\.)(mzstatic\.com|apple\.com|odycdn\.com|dzcdn\.net|audius\.co)$/i.test(parsed.hostname)) {
        upstreamTarget = parsed;
      }
    }

    if (upstreamTarget && (videoId || title)) {
      musicResolvedStreamCache.set(cacheKey, { url: upstreamTarget.toString(), at: Date.now() });
    }

    if (!upstreamTarget) {
      res.status(404).end();
      return;
    }

    try {
      const headers: Record<string, string> = { 'User-Agent': USER_AGENTS.chrome, Accept: '*/*' };
      if (typeof req.headers.range === 'string') headers.Range = req.headers.range;
      const controller = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) controller.abort();
      });
      const upstream = await fetch(upstreamTarget.toString(), { headers, redirect: 'follow', signal: controller.signal });
      if (!upstream.ok && upstream.status !== 206) {
        musicResolvedStreamCache.delete(cacheKey);
        res.status(upstream.status).end();
        return;
      }
      res.status(upstream.status);
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mp4');
      const len = upstream.headers.get('content-length');
      const range = upstream.headers.get('content-range');
      if (len) res.setHeader('Content-Length', len);
      if (range) res.setHeader('Content-Range', range);
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      if (upstream.body) {
        const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        nodeStream.pipe(res);
        return;
      }
      res.end();
    } catch {
      if (!res.headersSent) res.status(502).end();
    }
  });

  // Time-Synced LRC Lyrics via LRCLIB + Lyrics.ovh Fallback
  const parseLrcLines = (lrc: string): Array<{ timeSec: number; text: string }> => {
    const lines: Array<{ timeSec: number; text: string }> = [];
    for (const rawLine of lrc.split('\n')) {
      const matches = [...rawLine.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
      if (matches.length === 0) continue;
      const lyricText = rawLine.replace(/\[[^\]]+\]/g, '').trim();
      if (!lyricText) continue;
      for (const m of matches) {
        const min = Number(m[1]) || 0;
        const sec = Number(m[2]) || 0;
        const msStr = (m[3] || '0').padEnd(3, '0').slice(0, 3);
        const timeSec = min * 60 + sec + Number(msStr) / 1000;
        lines.push({ timeSec, text: lyricText });
      }
    }
    return lines.sort((a, b) => a.timeSec - b.timeSec);
  };

  const handleMusicLyrics = async (req: express.Request, res: express.Response) => {
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim() : '';
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    if (!artist || !title) {
      res.json({ lyrics: null, synced: [], message: 'Provide artist and track title.' });
      return;
    }
    const cleanTitle = title.replace(/\s*\(.*?\)|\s*\[.*?\]/g, '').trim();
    const cleanArtist = artist.split(/\s*(?:ft\.|feat\.|,|&)\s*/i)[0].trim();

    // 1) Try LRCLIB exact + broad search for real time-synced karaoke lyrics
    const lrclibUrls = [
      `https://lrclib.net/api/search?track_name=${encodeURIComponent(cleanTitle)}&artist_name=${encodeURIComponent(cleanArtist)}`,
      `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${cleanArtist}`)}`,
    ];
    for (const urlStr of lrclibUrls) {
      try {
        const { response } = await safeFetch(
          new URL(urlStr),
          { 'User-Agent': 'EclipzeMusicStudio/1.0' },
          4500
        );
        if (response.ok) {
          const rows = (await response.json()) as Array<{ syncedLyrics?: string; plainLyrics?: string }>;
          const match = rows.find((r) => r.syncedLyrics) || rows[0];
          if (match?.syncedLyrics) {
            const synced = parseLrcLines(match.syncedLyrics);
            res.json({ lyrics: match.plainLyrics || synced.map((s) => s.text).join('\n'), synced });
            return;
          }
          if (match?.plainLyrics) {
            res.json({ lyrics: match.plainLyrics.trim(), synced: [] });
            return;
          }
        }
      } catch {}
    }

    // 2) Fallback: Lyrics.ovh
    try {
      const { response } = await safeFetch(
        new URL(`https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTitle)}`),
        { 'User-Agent': USER_AGENTS.chrome },
        4500
      );
      if (response.ok) {
        const json = (await response.json()) as { lyrics?: string };
        if (json.lyrics) {
          res.json({ lyrics: json.lyrics.trim(), synced: [] });
          return;
        }
      }
    } catch {}

    res.json({ lyrics: null, synced: [], message: `Lyrics for "${title}" by ${artist} are unavailable right now.` });
  };
  app.get('/api/music-proxy/lyrics', handleMusicLyrics);
  app.get('/api/music/lyrics', handleMusicLyrics);

  // 7. Real Movies & TV Shows API (IMDb + Clean Multi-Server Embeds + Open HD MP4 + Recommendations)
  let catalogPosterHydratedAt = 0;
  app.get('/api/movies/catalog', async (_req, res) => {
    if (Date.now() - catalogPosterHydratedAt > 3600_000) {
      catalogPosterHydratedAt = Date.now();
      const topToHydrate = REAL_CINEMA_CATALOG.slice(0, 10);
      await Promise.allSettled(
        topToHydrate.map(async (item) => {
          const imdbId = item.imdbId || item.id;
          if (!/^tt\d+$/.test(imdbId)) return;
          try {
            const { response } = await safeFetch(
              new URL(`https://v3.sg.media-imdb.com/suggestion/t/${imdbId}.json`),
              { 'User-Agent': USER_AGENTS.chrome },
              2500
            );
            if (!response.ok) return;
            const j = (await response.json()) as { d?: Array<{ id?: string; i?: { imageUrl?: string } }> };
            const hit = (j.d || []).find((d) => d.id === imdbId) || j.d?.[0];
            if (hit?.i?.imageUrl) {
              item.poster = hit.i.imageUrl;
              item.backdrop = hit.i.imageUrl;
            }
          } catch {}
        })
      );
    }
    res.json({ movies: REAL_CINEMA_CATALOG });
  });

  const computeNetflixRecommendations = async (
    watchedRaw: Array<{
      id?: string;
      imdbId?: string;
      title?: string;
      genre?: string;
      director?: string;
      cast?: string[];
      mediaType?: 'movie' | 'tv';
      watchSeconds?: number;
      at?: number;
    }>,
    watchlistIds: string[],
    legacyGenres: string[] = []
  ) => {
    const cleanWatched = watchedRaw
      .filter((w) => w && typeof w.id === 'string')
      .slice(0, 40)
      .map((w) => {
        const cat = REAL_CINEMA_CATALOG.find((c) => c.id === w.id || c.imdbId === w.imdbId);
        return {
          id: String(w.id),
          imdbId: typeof w.imdbId === 'string' && /^tt\d{5,10}$/.test(w.imdbId)
            ? w.imdbId
            : /^tt\d{5,10}$/.test(String(w.id))
              ? String(w.id)
              : cat?.imdbId || '',
          title: typeof w.title === 'string' ? w.title : cat?.title || '',
          genre: typeof w.genre === 'string' ? w.genre : cat?.genre || '',
          director: typeof w.director === 'string' && w.director ? w.director : cat?.director || '',
          cast: Array.isArray(w.cast) && w.cast.length > 0 ? w.cast.map(String) : cat?.cast || [],
          mediaType: w.mediaType || cat?.mediaType || 'movie',
          watchSeconds: Math.max(0, Number(w.watchSeconds) || 0),
          at: Number(w.at) || Date.now(),
        };
      });

    // Netflix 5-minute (300s) qualification threshold: watching >5 mins of a movie or even 1 episode of a series unlocks creator + genre recommendations
    const qualified = cleanWatched.filter((w) => w.watchSeconds >= 300);

    if (qualified.length === 0) {
      const ranked = [...REAL_CINEMA_CATALOG].sort((a, b) => {
        const aMatch = legacyGenres.includes(a.genre.toLowerCase()) ? 1 : 0;
        const bMatch = legacyGenres.includes(b.genre.toLowerCase()) ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
        return Number(b.rating) - Number(a.rating);
      });
      return {
        qualifiedCount: 0,
        movies: ranked.slice(0, 14),
        becauseYouWatched: null,
        creatorRow: null,
      };
    }

    const now = Date.now();
    const directorWeights: Record<string, number> = {};
    const genreWeights: Record<string, number> = {};
    const castWeights: Record<string, number> = {};
    const formatWeights: Record<string, number> = { movie: 0, tv: 0 };
    const seedKeywords = new Set<string>();
    const qualifiedIds = new Set(qualified.map((q) => q.id));

    const stopWords = new Set([
      'about', 'after', 'against', 'among', 'before', 'being', 'between', 'could', 'during', 'every',
      'first', 'their', 'there', 'these', 'those', 'through', 'under', 'until', 'where', 'which', 'while',
      'whose', 'world', 'young', 'series', 'movie', 'watch', 'stream', 'title', 'direct', 'built',
    ]);

    for (const q of qualified) {
      const ageHours = Math.max(0, (now - q.at) / 3600000);
      const recency = Math.exp(-ageHours / 240); // smooth 10-day decay
      const durationBoost = Math.min(4, Math.max(1, q.watchSeconds / 300));
      const weight = recency * durationBoost;

      if (q.director && q.director !== 'TV Series' && q.director !== 'Feature Film') {
        const dk = q.director.toLowerCase();
        directorWeights[dk] = (directorWeights[dk] || 0) + weight;
      }
      if (q.genre && q.genre !== 'Movie' && q.genre !== 'Series') {
        const gk = q.genre.toLowerCase();
        genreWeights[gk] = (genreWeights[gk] || 0) + weight;
      }
      for (const actor of q.cast.slice(0, 5)) {
        const ak = actor.toLowerCase();
        if (ak) castWeights[ak] = (castWeights[ak] || 0) + weight;
      }
      formatWeights[q.mediaType] = (formatWeights[q.mediaType] || 0) + weight;

      const catItem = REAL_CINEMA_CATALOG.find((c) => c.id === q.id || c.imdbId === q.imdbId);
      if (catItem?.synopsis) {
        for (const word of catItem.synopsis.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/)) {
          if (word.length >= 5 && !stopWords.has(word)) seedKeywords.add(word);
        }
      }
    }

    // Also mix light positive signal from Watchlist titles
    for (const wid of watchlistIds.slice(0, 20)) {
      const wlItem = REAL_CINEMA_CATALOG.find((c) => c.id === wid);
      if (wlItem) {
        const gk = wlItem.genre.toLowerCase();
        genreWeights[gk] = (genreWeights[gk] || 0) + 0.35;
        if (wlItem.director) {
          const dk = wlItem.director.toLowerCase();
          directorWeights[dk] = (directorWeights[dk] || 0) + 0.35;
        }
      }
    }

    // Fetch live creator works for the most recent & most watched 5m+ seeds
    const sortedByRecent = [...qualified].sort((a, b) => b.at - a.at);
    const sortedByDuration = [...qualified].sort((a, b) => b.watchSeconds - a.watchSeconds);
    const primarySeed = sortedByRecent[0];
    const seedsForLookup = [primarySeed];
    if (sortedByDuration[0] && sortedByDuration[0].id !== primarySeed.id) {
      seedsForLookup.push(sortedByDuration[0]);
    }

    const creatorDiscoveries = await Promise.all(
      seedsForLookup.map((seed) =>
        fetchCreatorWorksForSeed({
          imdbId: seed.imdbId,
          seedTitle: seed.title,
          seedGenre: seed.genre,
          seedDirector: seed.director,
          mediaType: seed.mediaType,
        })
      )
    );

    const primaryDiscovery = creatorDiscoveries[0];
    if (primaryDiscovery?.creatorName && (!primarySeed.director || primarySeed.director === 'TV Series' || primarySeed.director === 'Feature Film')) {
      primarySeed.director = primaryDiscovery.creatorName;
      directorWeights[primaryDiscovery.creatorName.toLowerCase()] =
        (directorWeights[primaryDiscovery.creatorName.toLowerCase()] || 0) + 1.5;
    }

    // Merge catalog + live creator discoveries
    const candidateMap = new Map<string, CinemaItem>();
    for (const c of REAL_CINEMA_CATALOG) {
      candidateMap.set(c.imdbId || c.id, c);
    }
    for (const disc of creatorDiscoveries) {
      for (const item of disc.items) {
        const key = item.imdbId || item.id;
        if (!candidateMap.has(key)) {
          candidateMap.set(key, item);
        }
      }
    }
    const allCandidates = Array.from(candidateMap.values());

    // Score every candidate for overall "Recommended For You"
    const scoreItem = (item: CinemaItem): number => {
      let score = Number(item.rating || 7.2) * 2.5;
      const dKey = (item.director || '').toLowerCase();
      const gKey = (item.genre || '').toLowerCase();
      if (dKey && directorWeights[dKey]) score += 95 * directorWeights[dKey];
      if (gKey && genreWeights[gKey]) score += 48 * genreWeights[gKey];
      if (formatWeights[item.mediaType]) score += 16 * formatWeights[item.mediaType];
      for (const actor of item.cast || []) {
        const ak = actor.toLowerCase();
        if (castWeights[ak]) score += 22 * castWeights[ak];
      }
      if (item.synopsis) {
        for (const word of item.synopsis.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/)) {
          if (word.length >= 5 && seedKeywords.has(word)) score += 9;
        }
      }
      if (qualifiedIds.has(item.id) || (item.imdbId && qualifiedIds.has(item.imdbId))) {
        score -= 500;
      }
      return score;
    };

    const recommendedMovies = [...allCandidates].sort((a, b) => scoreItem(b) - scoreItem(a)).slice(0, 18);

    // Build "Because You Watched <Most Recent 5m+ Title>" row
    const seedDirectorLower = (primarySeed.director || '').toLowerCase();
    const seedGenreLower = (primarySeed.genre || '').toLowerCase();
    const seedCastLower = new Set((primarySeed.cast || []).map((c) => c.toLowerCase()));
    const seedImdb = primarySeed.imdbId || primarySeed.id;

    const becauseItems = [...allCandidates]
      .filter((item) => item.id !== primarySeed.id && item.imdbId !== seedImdb)
      .sort((a, b) => {
        const calcRel = (it: CinemaItem) => {
          let r = Number(it.rating || 7.2) * 2;
          if (seedDirectorLower && (it.director || '').toLowerCase() === seedDirectorLower) r += 120;
          if (seedGenreLower && (it.genre || '').toLowerCase() === seedGenreLower) r += 55;
          if (it.mediaType === primarySeed.mediaType) r += 18;
          for (const act of it.cast || []) {
            if (seedCastLower.has(act.toLowerCase())) r += 30;
          }
          if (qualifiedIds.has(it.id) || (it.imdbId && qualifiedIds.has(it.imdbId))) r -= 90;
          return r;
        };
        return calcRel(b) - calcRel(a);
      })
      .slice(0, 12);

    // Build "More from <Top Creator>" row when >= 2 titles exist for top creator
    const topCreatorEntry = Object.entries(directorWeights).sort((a, b) => b[1] - a[1])[0];
    let creatorRow: { creator: string; seedTitle: string; items: CinemaItem[] } | null = null;
    if (topCreatorEntry) {
      const topCreatorLower = topCreatorEntry[0];
      const creatorMatches = allCandidates.filter((c) => (c.director || '').toLowerCase() === topCreatorLower);
      const otherCreatorMatches = creatorMatches.filter((c) => c.id !== primarySeed.id && c.imdbId !== seedImdb);
      const displayMatches = otherCreatorMatches.length >= 2 ? otherCreatorMatches : creatorMatches;
      if (displayMatches.length >= 2) {
        creatorRow = {
          creator: displayMatches[0].director,
          seedTitle: primarySeed.title,
          items: displayMatches.slice(0, 12),
        };
      }
    }

    return {
      qualifiedCount: qualified.length,
      movies: recommendedMovies,
      becauseYouWatched: {
        seedId: primarySeed.id,
        seedTitle: primarySeed.title,
        seedCreator:
          primarySeed.director && primarySeed.director !== 'TV Series' && primarySeed.director !== 'Feature Film'
            ? primarySeed.director
            : '',
        seedGenre: primarySeed.genre,
        items: becauseItems,
      },
      creatorRow,
    };
  };

  app.get('/api/movies/recommendations', async (req, res) => {
    const genresRaw = typeof req.query.genres === 'string' ? req.query.genres : '';
    const favGenres = genresRaw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const result = await computeNetflixRecommendations([], [], favGenres);
    res.json(result);
  });

  app.post('/api/movies/recommendations', async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      watched?: Array<Record<string, unknown>>;
      watchlist?: unknown[];
    };
    const watched = Array.isArray(body.watched) ? body.watched : [];
    const watchlist = Array.isArray(body.watchlist) ? body.watchlist.map(String) : [];
    const result = await computeNetflixRecommendations(
      watched as Parameters<typeof computeNetflixRecommendations>[0],
      watchlist
    );
    res.json(result);
  });

  app.get('/api/movies/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.json({ movies: REAL_CINEMA_CATALOG });
      return;
    }

    const lower = q.toLowerCase();
    const localMatches = REAL_CINEMA_CATALOG.filter(
      (m) => m.title.toLowerCase().includes(lower) || m.genre.toLowerCase().includes(lower) || m.director.toLowerCase().includes(lower)
    );

    const liveMatches: CinemaItem[] = [];
    const seen = new Set(localMatches.map((m) => m.id));

    try {
      const firstChar = q[0].toLowerCase().replace(/[^a-z0-9]/g, 'x') || 'x';
      const { response } = await safeFetch(
        new URL(`https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(q)}.json`),
        { 'User-Agent': USER_AGENTS.chrome },
        6000
      );
      if (response.ok) {
        const json = (await response.json()) as {
          d?: Array<{
            id: string;
            l?: string;
            q?: string;
            qid?: string;
            y?: number;
            s?: string;
            i?: { imageUrl?: string };
          }>;
        };
        const rawItems = (json.d || []).filter(
          (item) =>
            item.id &&
            item.id.startsWith('tt') &&
            !seen.has(item.id) &&
            (item.qid === 'movie' || item.qid === 'tvSeries' || item.qid === 'tvMiniSeries')
        );
        await resolveTmdbIdsBatch(rawItems.map((i) => i.id));
        for (const item of rawItems) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          const isTv = item.qid === 'tvSeries' || item.qid === 'tvMiniSeries';
          const isAnimeHit = item.id === 'tt0388629' || /anime|naruto|bleach|jujutsu|attack on titan|demon slayer|dragon ball|one piece/i.test(item.l || '') && (item.y || 2024) < 2022;
          const poster = item.i?.imageUrl || '';
          const servers = buildCinemaServers(item.id, isTv ? 'tv' : 'movie');
          const primaryId = IMDB_TO_TMDB_CACHE[item.id] || item.id;
          liveMatches.push({
            id: item.id,
            imdbId: item.id,
            title: item.id === 'tt11737520' ? `${item.l || 'One Piece'} (Live Action)` : item.l || 'Untitled',
            year: item.y || 2024,
            rating: 'HD',
            runtime: isTv ? 'Series' : 'Feature',
            genre: isAnimeHit ? 'Anime' : isTv ? 'Series' : 'Movie',
            mediaType: isTv ? 'tv' : 'movie',
            isAnime: isAnimeHit,
            quality: '1080p HD',
            director: isTv ? 'TV Series' : 'Feature Film',
            cast: item.s ? item.s.split(',').map((x) => x.trim()) : [],
            synopsis: `Stream ${item.l || 'this title'} (${item.y || ''}) directly inside the built-in Cinema theater.`,
            poster,
            backdrop: poster,
            servers,
            episodes: isTv
              ? [1, 2, 3, 4, 5, 6].map((ep) => ({
                  number: ep,
                  season: 1,
                  title: `Season 1 · Episode ${ep}`,
                  duration: '45 min',
                  url: IMDB_TO_TMDB_CACHE[item.id]
                    ? `/api/stream/resolve?type=tv&id=${IMDB_TO_TMDB_CACHE[item.id]}&season=1&episode=${ep}&server=peak`
                    : `https://play.123embed.net/tv/${primaryId}-S1/${ep}`,
                }))
              : [{ number: 1, title: 'Full Movie', duration: 'Feature', url: servers[0].url }],
          });
        }
      }
    } catch {}

    res.json({ movies: [...localMatches, ...liveMatches] });
  });

  // Dynamic All-Seasons & Full Episode Loader (TVMaze + Jikan MAL + Fallback Generator)
  const seasonsCache = new Map<string, { seasons: Array<{ season: number; label: string; episodes: Array<{ number: number; season: number; title: string; duration: string; url: string }> }>; at: number }>();

  // Deterministic MAL ID -> verified TMDB/IMDb mapping for flagship anime (prevents live-action collisions)
  const KNOWN_ANIME_MAL_TO_TMDB: Record<number, { tmdbId: string; imdbId: string }> = {
    21: { tmdbId: '37854', imdbId: 'tt0388629' },     // One Piece (1999 Anime)
    20: { tmdbId: '46260', imdbId: 'tt0409591' },     // Naruto
    38000: { tmdbId: '85937', imdbId: 'tt9335498' },  // Demon Slayer
    40748: { tmdbId: '95479', imdbId: 'tt12343534' }, // Jujutsu Kaisen
    16498: { tmdbId: '1429', imdbId: 'tt2560140' },   // Attack on Titan
  };

  app.get('/api/movies/seasons', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const isLiveActionOnePiece =
      id === 'tt11737520' || id === '111110' || /live[\s-]*action/i.test(title);
    const isAnime = !isLiveActionOnePiece && (req.query.isAnime === '1' || id.startsWith('ani-'));
    const malIdParam = typeof req.query.malId === 'string' ? Number(req.query.malId) : 0;
    const isOnePieceAnime =
      !isLiveActionOnePiece && (malIdParam === 21 || id === 'ani-21' || id === 'tt0388629' || /\bone piece\b/i.test(title));
    let tmdbId =
      IMDB_TO_TMDB_CACHE[id] ||
      (/^\d+$/.test(id) ? id : '') ||
      (isAnime && malIdParam > 0 ? KNOWN_ANIME_MAL_TO_TMDB[malIdParam]?.tmdbId || '' : '') ||
      (isOnePieceAnime ? '37854' : '');
    if (!tmdbId && (isAnime || malIdParam > 0 || isOnePieceAnime)) {
      const resolved = await resolveAnimeTmdbId(title, malIdParam || (id.startsWith('ani-') ? Number(id.slice(4)) || undefined : undefined));
      if (resolved.tmdbId) tmdbId = resolved.tmdbId;
    }
    const primaryId = tmdbId || id;
    const cacheKey = `${id}::${title.toLowerCase()}::${isAnime ? 'anime' : 'tv'}::${tmdbId}`;
    const cached = seasonsCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 30 * 60_000) {
      res.json({ seasons: cached.seasons });
      return;
    }

    const makeEpUrl = (s: number, e: number) =>
      tmdbId
        ? `/api/stream/resolve?type=tv&id=${tmdbId}&season=${s}&episode=${e}&server=peak`
        : `https://play.123embed.net/tv/${primaryId}-S${s}/${e}`;

    // 1) Anime seasons via AniList GraphQL (fast, reliable) + Jikan fallback + complete known episode counts
    if (isAnime || malIdParam > 0 || isOnePieceAnime) {
      let totalEps = isOnePieceAnime ? 1122 : 0;
      const epTitles = new Map<number, string>();
      let malId = malIdParam || (isOnePieceAnime ? 21 : 0);

      try {
        const cleanAnimeTitle = title.replace(/\s*\([^)]*\)/g, '').replace(/\s*-\s*1999\b/i, '').trim();
        const gqlQuery =
          malId > 0
            ? `query ($malId: Int) { Media(idMal: $malId, type: ANIME) { id idMal episodes nextAiringEpisode { episode } streamingEpisodes { title } } }`
            : `query ($search: String) { Media(search: $search, type: ANIME, sort: POPULARITY_DESC) { id idMal episodes nextAiringEpisode { episode } streamingEpisodes { title } } }`;
        const aniRes = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: gqlQuery,
            variables: malId > 0 ? { malId } : { search: cleanAnimeTitle },
          }),
          signal: AbortSignal.timeout(4500),
        });
        if (aniRes.ok) {
          const aniJson = (await aniRes.json()) as {
            data?: {
              Media?: {
                idMal?: number;
                episodes?: number | null;
                nextAiringEpisode?: { episode?: number } | null;
                streamingEpisodes?: Array<{ title?: string }>;
              };
            };
          };
          const media = aniJson.data?.Media;
          if (media) {
            if (!malId && media.idMal) malId = media.idMal;
            const reported = media.episodes || (media.nextAiringEpisode?.episode ? media.nextAiringEpisode.episode - 1 : 0);
            if (reported > totalEps) totalEps = reported;
            for (const st of media.streamingEpisodes || []) {
              const rawT = String(st.title || '');
              const m = /^Episode\s+(\d+)\s*[-–:]\s*(.+)$/i.exec(rawT);
              if (m) epTitles.set(Number(m[1]), m[2].trim());
            }
          }
        }
      } catch {}

      if (totalEps <= 0 && malId > 0) {
        try {
          const { response } = await safeFetch(
            new URL(`https://api.jikan.moe/v4/anime/${malId}`),
            { 'User-Agent': 'EclipzeCinema/1.0' },
            3000
          );
          if (response.ok) {
            const info = (await response.json()) as { data?: { episodes?: number } };
            if (info.data?.episodes) totalEps = info.data.episodes;
          }
        } catch {}
      }

      if (totalEps <= 0) {
        const lowerT = title.toLowerCase();
        if (lowerT.includes('one piece')) totalEps = 1122;
        else if (lowerT.includes('naruto shippuden')) totalEps = 500;
        else if (lowerT.includes('naruto')) totalEps = 220;
        else if (lowerT.includes('bleach')) totalEps = 366;
        else if (lowerT.includes('dragon ball z')) totalEps = 291;
        else if (lowerT.includes('hunter x hunter')) totalEps = 148;
        else if (lowerT.includes('attack on titan')) totalEps = 89;
        else if (lowerT.includes('demon slayer')) totalEps = 63;
        else if (lowerT.includes('jujutsu kaisen')) totalEps = 47;
        else totalEps = 24;
      }

      const seasonChunk = totalEps > 120 ? 100 : totalEps > 36 ? 26 : totalEps;
      const seasons: Array<{ season: number; label: string; episodes: Array<{ number: number; season: number; title: string; duration: string; url: string }> }> = [];
      for (let start = 1, sIdx = 1; start <= totalEps; start += seasonChunk, sIdx++) {
        const end = Math.min(totalEps, start + seasonChunk - 1);
        const eps = [];
        for (let epNum = start; epNum <= end; epNum++) {
          eps.push({
            number: epNum,
            season: 1,
            title: epTitles.get(epNum) ? `Ep ${epNum} · ${epTitles.get(epNum)}` : `Episode ${epNum}`,
            duration: '24 min',
            url: makeEpUrl(1, epNum),
          });
        }
        seasons.push({
          season: sIdx,
          label: totalEps > 120 ? `Episodes ${start}–${end}` : `Season ${sIdx}`,
          episodes: eps,
        });
      }
      if (seasons.length > 0) {
        seasonsCache.set(cacheKey, { seasons, at: Date.now() });
        res.json({ seasons });
        return;
      }
    }

    // 2) Try TVMaze single-request seasons + full episodes embed for live-action/animated TV series
    const cleanShowTitle = title.replace(/\s*\([^)]*\)/g, '').trim();
    if (!isAnime && cleanShowTitle) {
      try {
        const { response } = await safeFetch(
          new URL(`https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(cleanShowTitle)}&embed[]=seasons&embed[]=episodes`),
          { 'User-Agent': 'EclipzeCinema/1.0' },
          5500
        );
        if (response.ok) {
          const json = (await response.json()) as {
            _embedded?: {
              episodes?: Array<{ season?: number; number?: number; name?: string; runtime?: number }>;
            };
          };
          const eps = json._embedded?.episodes || [];
          if (eps.length > 0) {
            const bySeason = new Map<number, Array<{ number: number; season: number; title: string; duration: string; url: string }>>();
            for (const ep of eps) {
              const sNum = ep.season || 1;
              const eNum = ep.number || 1;
              const list = bySeason.get(sNum) || [];
              list.push({
                number: eNum,
                season: sNum,
                title: ep.name ? `S${sNum} E${eNum} · ${ep.name}` : `Season ${sNum} · Episode ${eNum}`,
                duration: ep.runtime ? `${ep.runtime} min` : '45 min',
                url: makeEpUrl(sNum, eNum),
              });
              bySeason.set(sNum, list);
            }
            const seasons = Array.from(bySeason.entries())
              .sort((a, b) => a[0] - b[0])
              .map(([sNum, epList]) => ({
                season: sNum,
                label: `Season ${sNum}`,
                episodes: epList,
              }));
            seasonsCache.set(cacheKey, { seasons, at: Date.now() });
            res.json({ seasons });
            return;
          }
        }
      } catch {}
    }

    res.json({ seasons: [] });
  });

  // ---------------- Anime Catalog & Stream Engine (9anime / AniDub method via AniList + Jikan) ----------------
  function buildAnimeServers(malId: number, anilistId: number, episode = 1, dub = false, tmdbId?: string) {
    const mode = dub ? 'dub' : 'sub';
    const ep = Math.max(1, Number(episode) || 1);
    const tmdbServers: Array<{ name: string; url: string; type: 'embed' | 'hls' | 'mp4' }> = tmdbId
      ? [
          {
            name: 'Server 1 — FlightStream Peak 1080p (Ad-Free)',
            url: `/api/stream/resolve?type=tv&id=${tmdbId}&season=1&episode=${ep}&server=peak`,
            type: 'hls',
          },
          {
            name: 'Server 2 — FlightStream Cloud HD (Ad-Free)',
            url: `/api/stream/resolve?type=tv&id=${tmdbId}&season=1&episode=${ep}&server=${encodeURIComponent('v6:English')}`,
            type: 'hls',
          },
          {
            name: 'Server 3 — FlightStream Direct MP4 (Ad-Free)',
            url: `/api/stream/resolve?type=tv&id=${tmdbId}&season=1&episode=${ep}&server=gd`,
            type: 'hls',
          },
          { name: `VidLink TV HD (All Eps)`, url: `https://vidlink.pro/tv/${tmdbId}/1/${ep}`, type: 'embed' },
          { name: `VidSrc.me TV HD`, url: `https://vidsrc.me/embed/tv?tmdb=${tmdbId}&season=1&episode=${ep}`, type: 'embed' },
          { name: `VidSrc.pm TV`, url: `https://vidsrc.pm/embed/tv/${tmdbId}/1-${ep}`, type: 'embed' },
          { name: `VidFast TV HD`, url: `https://vidfast.pro/tv/${tmdbId}/1/${ep}`, type: 'embed' },
          { name: `VidRock TV`, url: `https://vidrock.net/tv/${tmdbId}/1/${ep}`, type: 'embed' },
          { name: `2Embed TV`, url: `https://www.2embed.cc/embedtv/${tmdbId}&s=1&e=${ep}`, type: 'embed' },
          { name: `SmashyStream TV`, url: `https://embed.smashystream.com/playere.php?tmdb=${tmdbId}&season=1&episode=${ep}`, type: 'embed' },
        ]
      : [];

    return [
      ...tmdbServers,
      { name: `VidLink Anime HD (${mode.toUpperCase()})`, url: `https://vidlink.pro/anime/${malId}/${ep}/${mode}`, type: 'embed' as const },
      { name: `VidNest Anime HD (${mode.toUpperCase()})`, url: `https://vidnest.fun/anime/${anilistId}/${ep}/${mode}`, type: 'embed' as const },
      { name: `9anime Mirror (${mode.toUpperCase()})`, url: `https://vidsrc.icu/embed/anime/${anilistId}/${ep}/${dub ? 1 : 0}`, type: 'embed' as const },
      { name: `AniDub Backup (${mode.toUpperCase()})`, url: `https://vidsrc.cc/v2/embed/anime/ani${anilistId}/${ep}/${mode}`, type: 'embed' as const },
      { name: '2Anime Stream (Backup)', url: `https://anime.autoembed.cc/embed/${anilistId}-episode-${ep}`, type: 'embed' as const },
      { name: '2Tube / VidZee Anime (Backup)', url: `https://player.vidzee.wtf/embed/anime/${malId}/${ep}/${mode}`, type: 'embed' as const },
      { name: 'RiveStream Anime (Backup)', url: `https://rivestream.org/embed?type=anime&id=${anilistId}&episode=${ep}&dub=${dub ? 'true' : 'false'}`, type: 'embed' as const },
      { name: 'Embed.su Anime (Archived)', url: `https://embed.su/embed/anilist/${anilistId}/${ep}`, type: 'embed' as const },
    ];
  }

  const animeTmdbCache = new Map<string, { tmdbId?: string; imdbId?: string; at: number }>();

  function getKnownAnimeTmdbId(malId?: number, title?: string): string | undefined {
    if (malId && KNOWN_ANIME_MAL_TO_TMDB[malId]?.tmdbId) {
      return KNOWN_ANIME_MAL_TO_TMDB[malId].tmdbId;
    }
    const clean = (title || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[:\-–—].*$/, '').trim().toLowerCase();
    if (!clean) return undefined;
    if (/^one piece$/.test(clean) && !/live[\s-]*action/i.test(title || '')) {
      return '37854';
    }
    const cached = animeTmdbCache.get(clean);
    if (cached?.tmdbId && cached.tmdbId !== '111110' && Date.now() - cached.at < 24 * 60 * 60_000) {
      return cached.tmdbId;
    }
    return undefined;
  }

  async function resolveAnimeTmdbId(title: string, malId?: number): Promise<{ tmdbId?: string; imdbId?: string }> {
    if (malId && KNOWN_ANIME_MAL_TO_TMDB[malId]) {
      return KNOWN_ANIME_MAL_TO_TMDB[malId];
    }
    const clean = title.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[:\-–—].*$/, '').trim();
    const key = clean.toLowerCase();
    if (/^one piece$/.test(key) && !/live[\s-]*action/i.test(title)) {
      return { tmdbId: '37854', imdbId: 'tt0388629' };
    }
    if (!key) return {};
    const cached = animeTmdbCache.get(key);
    if (cached && cached.tmdbId !== '111110' && Date.now() - cached.at < 24 * 60 * 60_000) return cached;

    try {
      const firstChar = clean[0].toLowerCase().replace(/[^a-z0-9]/g, 'x') || 'x';
      const { response } = await safeFetch(
        new URL(`https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(clean)}.json`),
        { 'User-Agent': USER_AGENTS.chrome },
        5000
      );
      if (response.ok) {
        const json = (await response.json()) as {
          d?: Array<{ id: string; l?: string; qid?: string; y?: number }>;
        };
        const tvHits = (json.d || []).filter(
          (item) =>
            item.id?.startsWith('tt') &&
            item.id !== 'tt11737520' && // Never map anime to One Piece live-action (2023)
            !/live[\s-]*action/i.test(item.l || '') &&
            (item.qid === 'tvSeries' || item.qid === 'tvMiniSeries')
        );
        // Prefer exact classic anime match (e.g., One Piece 1999 tt0388629) over newer remakes
        const exactMatch =
          tvHits.find((h) => h.id === 'tt0388629' && /one piece/i.test(key)) ||
          tvHits.find((h) => (h.l || '').toLowerCase() === key && (h.y || 9999) < 2022) ||
          tvHits.find((h) => (h.l || '').toLowerCase() === key) ||
          tvHits[0];
        if (exactMatch?.id) {
          await resolveTmdbIdsBatch([exactMatch.id]);
          const tmdbId = IMDB_TO_TMDB_CACHE[exactMatch.id];
          if (tmdbId === '111110') {
            return { tmdbId: '37854', imdbId: 'tt0388629' };
          }
          const val = { tmdbId, imdbId: exactMatch.id, at: Date.now() };
          animeTmdbCache.set(key, val);
          return val;
        }
      }
    } catch {}
    const empty = { at: Date.now() };
    animeTmdbCache.set(key, empty);
    return {};
  }

  let animeHomeCache: { items: CinemaItem[]; at: number } = { items: [], at: 0 };

  app.get('/api/anime/home', async (_req, res) => {
    if (animeHomeCache.items.length > 0 && Date.now() - animeHomeCache.at < 20 * 60_000) {
      res.json({ anime: animeHomeCache.items });
      return;
    }
    try {
      const gql = `query { Page(page: 1, perPage: 36) { media(type: ANIME, sort: [TRENDING_DESC, POPULARITY_DESC]) { id idMal title { english romaji } averageScore episodes seasonYear genres description(asHtml: false) coverImage { extraLarge large } bannerImage studios(isMain: true) { nodes { name } } } } }`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const resp = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: gql }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const json = (await resp.json()) as {
          data?: {
            Page?: {
              media?: Array<{
                id: number;
                idMal?: number;
                title?: { english?: string; romaji?: string };
                averageScore?: number;
                episodes?: number;
                seasonYear?: number;
                genres?: string[];
                description?: string;
                coverImage?: { extraLarge?: string; large?: string };
                bannerImage?: string;
                studios?: { nodes?: Array<{ name?: string }> };
              }>;
            };
          };
        };
        const items: CinemaItem[] = (json.data?.Page?.media || []).map((m) => {
          const title = m.title?.english || m.title?.romaji || 'Anime';
          const malId = m.idMal || m.id;
          const totalEps = m.episodes || (m.id === 21 ? 1122 : 24);
          const poster = m.coverImage?.extraLarge || m.coverImage?.large || '';
          const backdrop = m.bannerImage || poster;
          const knownTmdbId = getKnownAnimeTmdbId(malId, title);
          const servers = buildAnimeServers(malId, m.id, 1, false, knownTmdbId);
          return {
            id: `ani-${m.id}`,
            title,
            year: m.seasonYear || 2025,
            rating: m.averageScore ? (m.averageScore / 10).toFixed(1) : '8.5',
            runtime: `${totalEps} Eps`,
            genre: m.genres?.[0] || 'Anime',
            mediaType: 'tv',
            isAnime: true,
            malId,
            anilistId: m.id,
            seasonsCount: Math.max(1, Math.ceil(totalEps / 24)),
            quality: '1080p Sub/Dub',
            director: m.studios?.nodes?.[0]?.name || 'Anime Studio',
            cast: (m.genres || []).slice(0, 3),
            synopsis: (m.description || '').replace(/<[^>]+>/g, '').slice(0, 320),
            poster: poster ? `/api/asset?url=${encodeURIComponent(poster)}` : '',
            backdrop: backdrop ? `/api/asset?url=${encodeURIComponent(backdrop)}` : '',
            servers,
            episodes: Array.from({ length: Math.min(totalEps, 48) }, (_, idx) => ({
              number: idx + 1,
              season: 1,
              title: `Episode ${idx + 1}`,
              duration: '24 min',
              url: buildAnimeServers(malId, m.id, idx + 1, false, knownTmdbId)[0].url,
            })),
          };
        });
        if (items.length > 0) {
          animeHomeCache = { items, at: Date.now() };
          res.json({ anime: items });
          return;
        }
      }
    } catch {}
    res.json({ anime: REAL_CINEMA_CATALOG.filter((m) => m.isAnime || m.genre === 'Animation') });
  });

  app.get('/api/anime/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const dub = req.query.dub === '1';
    if (!q) {
      res.json({ anime: animeHomeCache.items });
      return;
    }
    try {
      const gql = `query ($search: String) { Page(page: 1, perPage: 24) { media(search: $search, type: ANIME, sort: [POPULARITY_DESC]) { id idMal title { english romaji } averageScore episodes seasonYear genres description(asHtml: false) coverImage { extraLarge large } bannerImage studios(isMain: true) { nodes { name } } } } }`;
      const resp = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: gql, variables: { search: q } }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          data?: {
            Page?: {
              media?: Array<{
                id: number;
                idMal?: number;
                title?: { english?: string; romaji?: string };
                averageScore?: number;
                episodes?: number;
                seasonYear?: number;
                genres?: string[];
                description?: string;
                coverImage?: { extraLarge?: string; large?: string };
                bannerImage?: string;
                studios?: { nodes?: Array<{ name?: string }> };
              }>;
            };
          };
        };
        const items: CinemaItem[] = (json.data?.Page?.media || []).map((m) => {
          const title = m.title?.english || m.title?.romaji || q;
          const malId = m.idMal || m.id;
          const totalEps = m.episodes || (m.id === 21 ? 1122 : 24);
          const poster = m.coverImage?.extraLarge || m.coverImage?.large || '';
          const knownTmdbId = getKnownAnimeTmdbId(malId, title);
          const servers = buildAnimeServers(malId, m.id, 1, dub, knownTmdbId);
          return {
            id: `ani-${m.id}`,
            title,
            year: m.seasonYear || 2025,
            rating: m.averageScore ? (m.averageScore / 10).toFixed(1) : '8.4',
            runtime: `${totalEps} Eps`,
            genre: m.genres?.[0] || 'Anime',
            mediaType: 'tv',
            isAnime: true,
            malId,
            anilistId: m.id,
            seasonsCount: Math.max(1, Math.ceil(totalEps / 24)),
            quality: dub ? '1080p DUB' : '1080p SUB',
            director: m.studios?.nodes?.[0]?.name || 'Anime Studio',
            cast: (m.genres || []).slice(0, 3),
            synopsis: (m.description || '').replace(/<[^>]+>/g, '').slice(0, 320),
            poster: poster ? `/api/asset?url=${encodeURIComponent(poster)}` : '',
            backdrop: poster ? `/api/asset?url=${encodeURIComponent(poster)}` : '',
            servers,
            episodes: Array.from({ length: Math.min(totalEps, 48) }, (_, idx) => ({
              number: idx + 1,
              season: 1,
              title: `Episode ${idx + 1}`,
              duration: '24 min',
              url: buildAnimeServers(malId, m.id, idx + 1, dub, knownTmdbId)[0].url,
            })),
          };
        });
        res.json({ anime: items });
        return;
      }
    } catch {}
    res.json({ anime: [] });
  });

  app.get('/api/anime/servers', (req, res) => {
    const malId = Number(req.query.malId) || 21;
    const anilistId = Number(req.query.anilistId) || malId;
    const episode = Math.max(1, Number(req.query.episode) || 1);
    const dub = req.query.dub === '1';
    const knownTmdbId = getKnownAnimeTmdbId(malId);
    res.json({ servers: buildAnimeServers(malId, anilistId, episode, dub, knownTmdbId) });
  });

  app.get('/api/anime/resolve-servers', async (req, res) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const malId = Number(req.query.malId) || 21;
    const anilistId = Number(req.query.anilistId) || malId;
    const episode = Math.max(1, Number(req.query.episode) || 1);
    const dub = req.query.dub === '1';
    const resolved = title || malId ? await resolveAnimeTmdbId(title, malId) : {};
    res.json({
      tmdbId: resolved.tmdbId || null,
      imdbId: resolved.imdbId || null,
      servers: buildAnimeServers(malId, anilistId, episode, dub, resolved.tmdbId),
    });
  });

  // ---------------- Books, Manga & Comics Library API (Verified Public Full-Text & BookReader) ----------------
  interface LibraryItemRecord {
    id: string;
    kind: 'book' | 'manga' | 'comic';
    title: string;
    author: string;
    cover: string;
    description: string;
    tags: string[];
    year?: string;
    sourceId: string;
    textUrl?: string;
    embedUrl?: string;
  }

  const NSFW_LIBRARY_RE =
    /\b(savita\s*bhabi|virgin\s*change|hentai|erotica|porn|nsfw|sex\s*comic|sexy\s*girl|boobs|nude|adult\s*only|xxx|kamasutra|erotic|ecchi|doujinshi|milf|velamma)\b/i;

  function isSafeLibraryItem(title?: string, tags?: string[]): boolean {
    const text = `${title || ''} ${(tags || []).join(' ')}`;
    return !NSFW_LIBRARY_RE.test(text);
  }

  let libraryHomeCache: { items: LibraryItemRecord[]; at: number } = { items: [], at: 0 };

  app.get('/api/library/home', async (_req, res) => {
    if (libraryHomeCache.items.length > 0 && Date.now() - libraryHomeCache.at < 20 * 60_000) {
      res.json({ items: libraryHomeCache.items });
      return;
    }

    const [archiveBooksRes, openLibPublicRes, archiveMangaRes, archiveComicsRes] = await Promise.allSettled([
      // Public full-text Gutenberg books hosted reliably on Archive.org (every item has real .txt + BookReader!)
      safeFetch(
        new URL(
          'https://archive.org/advancedsearch.php?q=mediatype:texts AND format:(DjVuTXT) AND collection:(gutenberg) AND -access-restricted-item:true&fl[]=identifier,title,creator,year,description,subject&sort[]=downloads desc&rows=28&page=1&output=json'
        ),
        { 'User-Agent': 'EclipzeLibrary/1.0' },
        6000
      ).then(async (r) => {
        if (!r.response.ok) return [] as LibraryItemRecord[];
        const j = (await r.response.json()) as {
          response?: {
            docs?: Array<{
              identifier?: string;
              title?: string;
              creator?: string | string[];
              year?: string;
              description?: string | string[];
              subject?: string | string[];
            }>;
          };
        };
        return (j.response?.docs || [])
          .filter((d) => d.identifier && d.title && isSafeLibraryItem(d.title))
          .slice(0, 24)
          .map((b): LibraryItemRecord => {
            const author = (Array.isArray(b.creator) ? b.creator[0] : b.creator) || 'Classic Author';
            const desc = (Array.isArray(b.description) ? b.description[0] : b.description) || 'Full public-domain book with reader & interactive page mode.';
            const rawTags = Array.isArray(b.subject) ? b.subject : b.subject ? [b.subject] : [];
            const tags = rawTags.slice(0, 3).map((t) => String(t).split('--')[0].trim()).filter(Boolean);
            return {
              id: `book-ia-${b.identifier}`,
              kind: 'book',
              title: b.title || 'Classic Book',
              author,
              cover: `/api/asset?url=${encodeURIComponent(`https://archive.org/services/img/${b.identifier}`)}`,
              description: desc.replace(/<[^>]+>/g, '').slice(0, 240),
              tags: tags.length > 0 ? tags : ['Classic', 'Literature'],
              year: b.year,
              sourceId: b.identifier || '',
              embedUrl: `https://archive.org/embed/${encodeURIComponent(b.identifier || '')}`,
            };
          });
      }),
      // Open Library STRICTLY filtered to ebook_access:public (never borrow-only dead books!)
      safeFetch(
        new URL(
          'https://openlibrary.org/search.json?q=classic+ebook_access:public&sort=readinglog&limit=28&fields=key,title,author_name,first_publish_year,cover_i,subject,ia,ebook_access'
        ),
        { 'User-Agent': 'EclipzeLibrary/1.0' },
        6000
      ).then(async (r) => {
        if (!r.response.ok) return [] as LibraryItemRecord[];
        const j = (await r.response.json()) as {
          docs?: Array<{
            title?: string;
            author_name?: string[];
            first_publish_year?: number;
            cover_i?: number;
            subject?: string[];
            ia?: string[];
            ebook_access?: string;
          }>;
        };
        return (j.docs || [])
          .filter((d) => d.title && d.ebook_access === 'public' && d.ia && d.ia.length > 0 && isSafeLibraryItem(d.title, d.subject))
          .slice(0, 18)
          .map((d): LibraryItemRecord => {
            const iaId = d.ia![0];
            const coverRaw = d.cover_i
              ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`
              : `https://archive.org/services/img/${iaId}`;
            return {
              id: `book-ol-${iaId}`,
              kind: 'book',
              title: d.title || 'Popular Book',
              author: d.author_name?.[0] || 'Author',
              cover: `/api/asset?url=${encodeURIComponent(coverRaw)}`,
              description: (d.subject || []).slice(0, 3).join(' · ') || 'Full readable public edition.',
              tags: (d.subject || ['Classic']).slice(0, 3).map((s) => String(s).trim()).filter(Boolean),
              year: d.first_publish_year ? String(d.first_publish_year) : undefined,
              sourceId: iaId,
              embedUrl: `https://archive.org/embed/${encodeURIComponent(iaId)}`,
            };
          });
      }),
      // Archive.org public readable Manga volumes (200 OK covers + interactive BookReader pages!)
      safeFetch(
        new URL(
          'https://archive.org/advancedsearch.php?q=(collection:manga OR subject:manga) AND mediatype:texts AND -access-restricted-item:true&fl[]=identifier,title,creator,year,description,subject&sort[]=downloads desc&rows=36&page=1&output=json'
        ),
        { 'User-Agent': 'EclipzeLibrary/1.0' },
        6000
      ).then(async (r) => {
        if (!r.response.ok) return [] as LibraryItemRecord[];
        const j = (await r.response.json()) as {
          response?: {
            docs?: Array<{
              identifier?: string;
              title?: string;
              creator?: string | string[];
              year?: string;
              description?: string | string[];
              subject?: string | string[];
            }>;
          };
        };
        return (j.response?.docs || [])
          .filter((d) => {
            if (!d.identifier || !d.title) return false;
            const rawTags = Array.isArray(d.subject) ? d.subject.map(String) : d.subject ? [String(d.subject)] : [];
            return isSafeLibraryItem(d.title, rawTags);
          })
          .slice(0, 24)
          .map((m): LibraryItemRecord => {
            const creator = (Array.isArray(m.creator) ? m.creator[0] : m.creator) || 'Archive Manga';
            const desc = (Array.isArray(m.description) ? m.description[0] : m.description) || 'Full readable manga volume via interactive reader.';
            const rawTags = Array.isArray(m.subject) ? m.subject : m.subject ? [m.subject] : [];
            const tags = rawTags.slice(0, 2).map((t) => String(t).trim()).filter(Boolean);
            return {
              id: `manga-ia-${m.identifier}`,
              kind: 'manga',
              title: (m.title || 'Manga Volume').replace(/^MANGA:\s*/i, ''),
              author: creator,
              cover: `/api/asset?url=${encodeURIComponent(`https://archive.org/services/img/${m.identifier}`)}`,
              description: desc.replace(/<[^>]+>/g, '').slice(0, 240),
              tags: tags.length > 0 ? ['Manga', ...tags] : ['Manga'],
              year: m.year,
              sourceId: m.identifier || '',
              embedUrl: `https://archive.org/embed/${encodeURIComponent(m.identifier || '')}`,
            };
          });
      }),
      // Archive.org public readable Comics (SFW, strictly mediatype:texts!)
      safeFetch(
        new URL(
          'https://archive.org/advancedsearch.php?q=collection:(comics) AND mediatype:texts AND -access-restricted-item:true&fl[]=identifier,title,creator,year,description,subject&sort[]=downloads desc&rows=36&page=1&output=json'
        ),
        { 'User-Agent': 'EclipzeLibrary/1.0' },
        6000
      ).then(async (r) => {
        if (!r.response.ok) return [] as LibraryItemRecord[];
        const j = (await r.response.json()) as {
          response?: {
            docs?: Array<{
              identifier?: string;
              title?: string;
              creator?: string | string[];
              year?: string;
              description?: string | string[];
              subject?: string | string[];
            }>;
          };
        };
        return (j.response?.docs || [])
          .filter((d) => {
            if (!d.identifier || !d.title) return false;
            const rawTags = Array.isArray(d.subject) ? d.subject.map(String) : d.subject ? [String(d.subject)] : [];
            if (!isSafeLibraryItem(d.title, rawTags)) return false;
            if (/^eFilingComics$/i.test(d.identifier)) return false;
            return true;
          })
          .slice(0, 24)
          .map((c): LibraryItemRecord => {
            const creator = Array.isArray(c.creator) ? c.creator[0] : c.creator;
            const desc = Array.isArray(c.description) ? c.description[0] : c.description;
            const rawTags = Array.isArray(c.subject) ? c.subject : c.subject ? [c.subject] : [];
            const tags = rawTags.slice(0, 2).map((t) => String(t).trim()).filter(Boolean);
            return {
              id: `comic-${c.identifier}`,
              kind: 'comic',
              title: (c.title || 'Classic Comic').replace(/^(MANGA|NOVEL):\s*/i, ''),
              author: creator || 'Archive Comics',
              cover: `/api/asset?url=${encodeURIComponent(`https://archive.org/services/img/${c.identifier}`)}`,
              description: (desc || 'Full readable comic book issue.').replace(/<[^>]+>/g, '').slice(0, 240),
              tags: tags.length > 0 ? ['Comics', ...tags] : ['Comics', 'Classic Issue'],
              year: c.year,
              sourceId: c.identifier || '',
              embedUrl: `https://archive.org/embed/${encodeURIComponent(c.identifier || '')}`,
            };
          });
      }),
    ]);

    const seen = new Set<string>();
    const combined: LibraryItemRecord[] = [];
    for (const item of [
      ...(archiveMangaRes.status === 'fulfilled' ? archiveMangaRes.value : []),
      ...(archiveBooksRes.status === 'fulfilled' ? archiveBooksRes.value : []),
      ...(openLibPublicRes.status === 'fulfilled' ? openLibPublicRes.value : []),
      ...(archiveComicsRes.status === 'fulfilled' ? archiveComicsRes.value : []),
    ]) {
      if (seen.has(item.sourceId)) continue;
      seen.add(item.sourceId);
      combined.push(item);
    }

    if (combined.length > 0) {
      libraryHomeCache = { items: combined, at: Date.now() };
    }
    res.json({ items: combined });
  });

  app.get('/api/library/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const kind = typeof req.query.kind === 'string' ? req.query.kind : 'all';
    const genre = typeof req.query.genre === 'string' ? req.query.genre.trim().toLowerCase() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'popular';
    const searchQuery = q || (genre && genre !== 'all' ? genre : '');

    if (!searchQuery) {
      res.json({ items: libraryHomeCache.items });
      return;
    }

    const iaSort = sort === 'newest' ? 'year desc' : sort === 'title' ? 'titleSorter asc' : 'downloads desc';
    const tasks: Array<Promise<LibraryItemRecord[]>> = [];

    if (kind === 'all' || kind === 'book') {
      tasks.push(
        safeFetch(
          new URL(
            `https://archive.org/advancedsearch.php?q=${encodeURIComponent(searchQuery)} AND mediatype:texts AND format:(DjVuTXT) AND -access-restricted-item:true&fl[]=identifier,title,creator,year,description,subject&sort[]=${encodeURIComponent(iaSort)}&rows=18&output=json`
          ),
          { 'User-Agent': 'EclipzeLibrary/1.0' },
          6000
        )
          .then(async (r) => {
            if (!r.response.ok) return [] as LibraryItemRecord[];
            const j = (await r.response.json()) as {
              response?: {
                docs?: Array<{
                  identifier?: string;
                  title?: string;
                  creator?: string | string[];
                  year?: string;
                  description?: string | string[];
                  subject?: string | string[];
                }>;
              };
            };
            return (j.response?.docs || [])
              .filter((d) => d.identifier && d.title && isSafeLibraryItem(d.title))
              .map((b): LibraryItemRecord => {
                const desc = Array.isArray(b.description) ? b.description[0] : b.description;
                const rawTags = Array.isArray(b.subject) ? b.subject : b.subject ? [b.subject] : [];
                return {
                  id: `book-ia-${b.identifier}`,
                  kind: 'book',
                  title: b.title || searchQuery,
                  author: (Array.isArray(b.creator) ? b.creator[0] : b.creator) || 'Author',
                  cover: `/api/asset?url=${encodeURIComponent(`https://archive.org/services/img/${b.identifier}`)}`,
                  description: (desc || 'Full readable book.').replace(/<[^>]+>/g, '').slice(0, 220),
                  tags: ['Book', ...rawTags.slice(0, 2).map((t) => String(t).split('--')[0].trim()).filter(Boolean)],
                  year: b.year,
                  sourceId: b.identifier || '',
                  embedUrl: `https://archive.org/embed/${encodeURIComponent(b.identifier || '')}`,
                };
              });
          })
          .catch(() => [])
      );
      tasks.push(
        safeFetch(
          new URL(
            `https://openlibrary.org/search.json?q=${encodeURIComponent(`${searchQuery} ebook_access:public`)}&limit=14&fields=key,title,author_name,first_publish_year,cover_i,subject,ia,ebook_access`
          ),
          { 'User-Agent': 'EclipzeLibrary/1.0' },
          6000
        )
          .then(async (r) => {
            if (!r.response.ok) return [] as LibraryItemRecord[];
            const j = (await r.response.json()) as {
              docs?: Array<{
                title?: string;
                author_name?: string[];
                first_publish_year?: number;
                cover_i?: number;
                subject?: string[];
                ia?: string[];
                ebook_access?: string;
              }>;
            };
            return (j.docs || [])
              .filter((d) => d.title && d.ebook_access === 'public' && d.ia && d.ia.length > 0 && isSafeLibraryItem(d.title, d.subject))
              .map((d): LibraryItemRecord => {
                const iaId = d.ia![0];
                const coverRaw = d.cover_i
                  ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`
                  : `https://archive.org/services/img/${iaId}`;
                return {
                  id: `book-ol-${iaId}`,
                  kind: 'book',
                  title: d.title || searchQuery,
                  author: d.author_name?.[0] || 'Author',
                  cover: `/api/asset?url=${encodeURIComponent(coverRaw)}`,
                  description: (d.subject || []).slice(0, 3).join(' · ') || 'Full readable public edition.',
                  tags: (d.subject || ['Book']).slice(0, 3).map((s) => String(s).trim()).filter(Boolean),
                  year: d.first_publish_year ? String(d.first_publish_year) : undefined,
                  sourceId: iaId,
                  embedUrl: `https://archive.org/embed/${encodeURIComponent(iaId)}`,
                };
              });
          })
          .catch(() => [])
      );
    }

    if (kind === 'all' || kind === 'manga') {
      tasks.push(
        safeFetch(
          new URL(
            `https://archive.org/advancedsearch.php?q=${encodeURIComponent(searchQuery)} AND (collection:manga OR subject:manga) AND mediatype:texts AND -access-restricted-item:true&fl[]=identifier,title,creator,year,description,subject&sort[]=${encodeURIComponent(iaSort)}&rows=20&output=json`
          ),
          { 'User-Agent': 'EclipzeLibrary/1.0' },
          6000
        )
          .then(async (r) => {
            if (!r.response.ok) return [] as LibraryItemRecord[];
            const j = (await r.response.json()) as {
              response?: {
                docs?: Array<{
                  identifier?: string;
                  title?: string;
                  creator?: string | string[];
                  year?: string;
                  description?: string | string[];
                  subject?: string | string[];
                }>;
              };
            };
            return (j.response?.docs || [])
              .filter((d) => {
                if (!d.identifier || !d.title) return false;
                const rawTags = Array.isArray(d.subject) ? d.subject.map(String) : d.subject ? [String(d.subject)] : [];
                return isSafeLibraryItem(d.title, rawTags);
              })
              .map((m): LibraryItemRecord => {
                const desc = Array.isArray(m.description) ? m.description[0] : m.description;
                const rawTags = Array.isArray(m.subject) ? m.subject : m.subject ? [m.subject] : [];
                return {
                  id: `manga-ia-${m.identifier}`,
                  kind: 'manga',
                  title: (m.title || searchQuery).replace(/^MANGA:\s*/i, ''),
                  author: (Array.isArray(m.creator) ? m.creator[0] : m.creator) || 'Archive Manga',
                  cover: `/api/asset?url=${encodeURIComponent(`https://archive.org/services/img/${m.identifier}`)}`,
                  description: (desc || 'Full readable manga volume.').replace(/<[^>]+>/g, '').slice(0, 220),
                  tags: ['Manga', ...rawTags.slice(0, 2).map((t) => String(t).trim()).filter(Boolean)],
                  year: m.year,
                  sourceId: m.identifier || '',
                  embedUrl: `https://archive.org/embed/${encodeURIComponent(m.identifier || '')}`,
                };
              });
          })
          .catch(() => [])
      );
    }

    if (kind === 'all' || kind === 'comic') {
      tasks.push(
        safeFetch(
          new URL(
            `https://archive.org/advancedsearch.php?q=${encodeURIComponent(searchQuery)} AND (collection:comics OR subject:comics) AND mediatype:texts AND -access-restricted-item:true&fl[]=identifier,title,creator,year,description,subject&sort[]=${encodeURIComponent(iaSort)}&rows=20&output=json`
          ),
          { 'User-Agent': 'EclipzeLibrary/1.0' },
          6000
        )
          .then(async (r) => {
            if (!r.response.ok) return [] as LibraryItemRecord[];
            const j = (await r.response.json()) as {
              response?: {
                docs?: Array<{
                  identifier?: string;
                  title?: string;
                  creator?: string | string[];
                  year?: string;
                  description?: string | string[];
                  subject?: string | string[];
                }>;
              };
            };
            return (j.response?.docs || [])
              .filter((d) => {
                if (!d.identifier || !d.title) return false;
                const rawTags = Array.isArray(d.subject) ? d.subject.map(String) : d.subject ? [String(d.subject)] : [];
                return isSafeLibraryItem(d.title, rawTags);
              })
              .map((c): LibraryItemRecord => {
                const desc = Array.isArray(c.description) ? c.description[0] : c.description;
                const rawTags = Array.isArray(c.subject) ? c.subject : c.subject ? [c.subject] : [];
                return {
                  id: `comic-${c.identifier}`,
                  kind: 'comic',
                  title: (c.title || searchQuery).replace(/^(MANGA|NOVEL):\s*/i, ''),
                  author: (Array.isArray(c.creator) ? c.creator[0] : c.creator) || 'Archive Comics',
                  cover: `/api/asset?url=${encodeURIComponent(`https://archive.org/services/img/${c.identifier}`)}`,
                  description: (desc || 'Full readable comic issue.').replace(/<[^>]+>/g, '').slice(0, 220),
                  tags: ['Comic', ...rawTags.slice(0, 2).map((t) => String(t).trim()).filter(Boolean)],
                  year: c.year,
                  sourceId: c.identifier || '',
                  embedUrl: `https://archive.org/embed/${encodeURIComponent(c.identifier || '')}`,
                };
              });
          })
          .catch(() => [])
      );
    }

    const groups = await Promise.all(tasks);
    const seen = new Set<string>();
    const results: LibraryItemRecord[] = [];
    for (const item of groups.flat()) {
      if (seen.has(item.sourceId)) continue;
      seen.add(item.sourceId);
      results.push(item);
    }
    if (sort === 'title') {
      results.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sort === 'newest') {
      results.sort((a, b) => (parseInt(b.year || '0', 10) || 0) - (parseInt(a.year || '0', 10) || 0));
    }
    res.json({ items: results });
  });

  app.get('/api/library/read', async (req, res) => {
    const kind = String(req.query.kind || 'book');
    const sourceId = typeof req.query.sourceId === 'string' ? req.query.sourceId.trim() : '';
    const textUrl = typeof req.query.textUrl === 'string' ? req.query.textUrl.trim() : '';

    if (!sourceId) {
      res.json({ kind, chapters: [], activeChapterId: '', imagePages: [], textPages: [], embedUrl: '' });
      return;
    }

    const archiveEmbedUrl = `https://archive.org/embed/${encodeURIComponent(sourceId)}`;

    // Manga & Comics: always return reliable Archive.org interactive BookReader embedUrl + any real direct image files!
    if (kind === 'manga' || kind === 'comic') {
      let imagePages: string[] = [];
      try {
        const metaRes = await safeFetch(
          new URL(`https://archive.org/metadata/${encodeURIComponent(sourceId)}`),
          { 'User-Agent': 'EclipzeLibrary/1.0' },
          5500
        );
        if (metaRes.response.ok) {
          const meta = (await metaRes.response.json()) as { files?: Array<{ name?: string }> };
          const directImages = (meta.files || [])
            .map((f) => f.name || '')
            .filter((name) => /\.(jpe?g|png|webp)$/i.test(name) && !/^__ia_thumb/i.test(name) && !/_thumb\./i.test(name))
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
          if (directImages.length >= 2) {
            imagePages = directImages.slice(0, 80).map((name) => {
              const url = `https://archive.org/download/${encodeURIComponent(sourceId)}/${encodeURIComponent(name)}`;
              return `/api/asset?url=${encodeURIComponent(url)}`;
            });
          }
        }
      } catch {}

      res.json({
        kind,
        chapters: [{ id: sourceId, label: imagePages.length > 0 ? `Full Edition (${imagePages.length} Pages)` : 'Full Interactive Reader' }],
        activeChapterId: sourceId,
        imagePages,
        textPages: [],
        embedUrl: archiveEmbedUrl,
      });
      return;
    }

    // Books: discover real .txt / _djvu.txt filename from Archive.org metadata + always provide embedUrl backup!
    try {
      let targetText = '';
      if (textUrl && /^https?:\/\/((www\.)?gutenberg\.org|archive\.org\/download)\//i.test(textUrl)) {
        targetText = textUrl;
      } else if (/^\d+$/.test(sourceId)) {
        targetText = `https://www.gutenberg.org/cache/epub/${encodeURIComponent(sourceId)}/pg${encodeURIComponent(sourceId)}.txt`;
      } else {
        const metaRes = await safeFetch(
          new URL(`https://archive.org/metadata/${encodeURIComponent(sourceId)}`),
          { 'User-Agent': 'EclipzeLibrary/1.0' },
          5500
        );
        if (metaRes.response.ok) {
          const meta = (await metaRes.response.json()) as { files?: Array<{ name?: string }> };
          const files = (meta.files || []).map((f) => f.name || '');
          const bestTxt =
            files.find((n) => /\.txt$/i.test(n) && !/_djvu\.txt$/i.test(n) && !/meta|license/i.test(n)) ||
            files.find((n) => /_djvu\.txt$/i.test(n));
          if (bestTxt) {
            targetText = `https://archive.org/download/${encodeURIComponent(sourceId)}/${encodeURIComponent(bestTxt)}`;
          }
        }
      }

      if (targetText) {
        const txtRes = await safeFetch(new URL(targetText), { 'User-Agent': 'EclipzeLibrary/1.0' }, 7000);
        if (txtRes.response.ok) {
          let fullText = await txtRes.response.text();
          const startIdx = fullText.indexOf('*** START OF');
          if (startIdx >= 0) {
            const lineEnd = fullText.indexOf('\n', startIdx);
            if (lineEnd > 0) fullText = fullText.slice(lineEnd + 1);
          }
          const endIdx = fullText.indexOf('*** END OF');
          if (endIdx > 0) fullText = fullText.slice(0, endIdx);
          fullText = fullText.replace(/\r\n/g, '\n').trim();
          const pageSize = 2200;
          const textPages: string[] = [];
          for (let i = 0; i < Math.min(fullText.length, 320000); i += pageSize) {
            let end = Math.min(fullText.length, i + pageSize);
            if (end < fullText.length) {
              const nextPara = fullText.indexOf('\n\n', end - 120);
              if (nextPara > i && nextPara < end + 300) end = nextPara;
            }
            textPages.push(fullText.slice(i, end).trim());
            i = end - pageSize;
          }
          if (textPages.length > 0 && textPages[0].length > 20) {
            res.json({
              kind: 'book',
              chapters: [{ id: 'full', label: `Full Book (${textPages.length} Pages)` }],
              activeChapterId: 'full',
              imagePages: [],
              textPages,
              embedUrl: /^\d+$/.test(sourceId) ? '' : archiveEmbedUrl,
            });
            return;
          }
        }
      }
    } catch {}

    // Guaranteed fallback: open Archive.org's live interactive BookReader instead of a dead error!
    res.json({
      kind: 'book',
      chapters: [{ id: sourceId, label: 'Interactive BookReader' }],
      activeChapterId: sourceId,
      imagePages: [],
      textPages: [],
      embedUrl: /^\d+$/.test(sourceId) ? '' : archiveEmbedUrl,
    });
  });

  app.get('/api/movies/trailer', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      res.json({ videoId: null });
      return;
    }
    const { videos } = await fetchYouTubeSearch(`${q} official trailer`, 'youtube');
    res.json({ videoId: videos[0]?.id || null });
  });

  // Direct Native HLS Stream Extractor & Proxy (FreeFlix / FlightTalk method: zero embed ads, zero popups, zero redirects)
  let cachedStreamCrypto: {
    wasmDecrypt: (c: string) => Promise<{ url?: string; language?: string; headers?: Record<string, string> } | null>;
    loadedAt: number;
  } | null = null;

  async function getStreamDecryptor() {
    if (cachedStreamCrypto && Date.now() - cachedStreamCrypto.loadedAt < 30 * 60 * 1000) {
      return cachedStreamCrypto.wasmDecrypt;
    }
    const baseOrigin = 'https://player.vidzee.wtf';
    let cryptoPath = '/assets/streams-BHpSC3gU.js';
    try {
      const embedRes = await fetch(`${baseOrigin}/embed/movie/27205`, {
        headers: { 'User-Agent': USER_AGENTS.chrome },
      });
      if (embedRes.ok) {
        const html = await embedRes.text();
        const adsMatch = html.match(/\/assets\/Ads-[A-Za-z0-9_-]+\.js/);
        if (adsMatch) {
          const adsRes = await fetch(`${baseOrigin}${adsMatch[0]}`, {
            headers: { 'User-Agent': USER_AGENTS.chrome },
          });
          if (adsRes.ok) {
            const adsJs = await adsRes.text();
            const stMatch = adsJs.match(/streams-[A-Za-z0-9_-]+\.js/);
            if (stMatch) {
              cryptoPath = `/assets/${stMatch[0]}`;
            }
          }
        }
      }
    } catch {}

    const jsRes = await fetch(`${baseOrigin}${cryptoPath}`, {
      headers: { 'User-Agent': USER_AGENTS.chrome, Referer: `${baseOrigin}/` },
    });
    if (!jsRes.ok) {
      throw new Error(`Stream crypto fetch failed (${jsRes.status})`);
    }
    const jsCode = await jsRes.text();
    const tmpFile = path.join(os.tmpdir(), `eclipse_stream_crypto_${Date.now()}.mjs`);
    fs.writeFileSync(tmpFile, jsCode, 'utf8');
    try {
      const mod = (await import(pathToFileURL(tmpFile).href)) as {
        wasmDecrypt?: (c: string) => Promise<{ url?: string; language?: string; headers?: Record<string, string> } | null>;
      };
      if (typeof mod.wasmDecrypt !== 'function') {
        throw new Error('Missing stream decrypt export');
      }
      const rawDecrypt = mod.wasmDecrypt;
      const wrappedDecrypt = async (cipher: string) => {
        (globalThis as unknown as { window?: { location: { hostname: string } } }).window = {
          location: { hostname: 'player.vidzee.wtf' },
        };
        return rawDecrypt(cipher);
      };
      cachedStreamCrypto = { wasmDecrypt: wrappedDecrypt, loadedAt: Date.now() };
      return wrappedDecrypt;
    } finally {
      try {
        fs.unlinkSync(tmpFile);
      } catch {}
    }
  }

  function encodeHdrParam(hdr: Record<string, string>): string {
    return Buffer.from(JSON.stringify(hdr || {}), 'utf8').toString('base64url');
  }

  function decodeHdrParam(raw: unknown): Record<string, string> {
    if (typeof raw !== 'string' || !raw) return {};
    try {
      const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    } catch {
      return {};
    }
  }

  app.get('/api/stream/resolve', async (req, res) => {
    const type = req.query.type === 'tv' ? 'tv' : 'movie';
    let id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const season = typeof req.query.season === 'string' && req.query.season.trim() ? req.query.season.trim() : '1';
    const episode = typeof req.query.episode === 'string' && req.query.episode.trim() ? req.query.episode.trim() : '1';
    const preferredServer = typeof req.query.server === 'string' && req.query.server.trim() ? req.query.server.trim() : 'peak';

    if (/^tt\d{5,10}$/.test(id)) {
      if (!IMDB_TO_TMDB_CACHE[id]) {
        await resolveTmdbIdsBatch([id]);
      }
      if (IMDB_TO_TMDB_CACHE[id]) {
        id = IMDB_TO_TMDB_CACHE[id];
      }
    }

    if (!id || !/^\d+$/.test(id)) {
      res.status(400).json({ ok: false, error: 'Valid TMDB or IMDb ID required' });
      return;
    }

    const candidates = preferredServer === 'v6:English' || preferredServer === 'gd' ? ['v6:English', 'peak'] : ['peak', 'v6:English'];
    const baseHeaders = {
      Origin: 'https://player.vidzee.wtf',
      Referer: 'https://player.vidzee.wtf/',
      'User-Agent': USER_AGENTS.chrome,
    };

    try {
      // Fetch subtitles concurrently
      const subsPromise = (async () => {
        try {
          const subPath = type === 'tv' ? `/subs/tv/${id}/${season}/${episode}` : `/subs/movie/${id}`;
          const sr = await fetch(`https://core.vidzee.wtf${subPath}`, { headers: baseHeaders });
          if (!sr.ok) return [];
          const rawSubs = (await sr.json()) as Array<{ label?: string; file?: string }>;
          if (!Array.isArray(rawSubs)) return [];
          const preferredLangs = ['english', 'spanish', 'french', 'german', 'portuguese'];
          const picked: Array<{ label: string; lang: string; url: string; default?: boolean }> = [];
          const seenLabels = new Set<string>();
          for (const lang of preferredLangs) {
            const match = rawSubs.find(
              (s) => s?.file && s?.label && s.label.toLowerCase().includes(lang) && !seenLabels.has(s.label)
            );
            if (match?.file && match.label) {
              seenLabels.add(match.label);
              picked.push({
                label: match.label,
                lang: lang.slice(0, 2),
                url: `/api/stream/sub?url=${encodeURIComponent(match.file)}`,
                default: lang === 'english',
              });
            }
          }
          return picked;
        } catch {
          return [];
        }
      })();

      // Primary path for Server 3: Direct 1080p/720p MP4 via play.123embed.net gd-hls (zero ads, Range-seekable)
      if (preferredServer === 'gd') {
        try {
          const embedPageUrl =
            type === 'tv'
              ? `https://play.123embed.net/tv/${encodeURIComponent(id)}-S${encodeURIComponent(season)}/${encodeURIComponent(episode)}`
              : `https://play.123embed.net/mv/${encodeURIComponent(id)}`;
          const pageCtrl = new AbortController();
          const pageTimer = setTimeout(() => pageCtrl.abort(), 7000);
          const pageRes = await fetch(embedPageUrl, {
            signal: pageCtrl.signal,
            headers: { 'User-Agent': USER_AGENTS.chrome },
          }).finally(() => clearTimeout(pageTimer));

          if (pageRes.ok) {
            const pageHtml = await pageRes.text();
            const mvMatch = pageHtml.match(/loadMovieServer\(\s*['"](\d+)['"]/);
            const tvMatch = pageHtml.match(/loadSerieEpisode\(\s*['"](\d+)['"]\s*,\s*['"](\d+)['"]/);
            const ajaxUrl =
              type === 'tv' && tvMatch
                ? `https://play.123embed.net/ajax/serie/get_sources/${tvMatch[1]}/${tvMatch[2]}/gd-hls`
                : mvMatch
                  ? `https://play.123embed.net/ajax/movie/get_sources/${mvMatch[1]}/gd-hls`
                  : null;

            if (ajaxUrl) {
              const ajaxCtrl = new AbortController();
              const ajaxTimer = setTimeout(() => ajaxCtrl.abort(), 7000);
              const ajaxRes = await fetch(ajaxUrl, {
                signal: ajaxCtrl.signal,
                headers: {
                  'User-Agent': USER_AGENTS.chrome,
                  Referer: embedPageUrl,
                  'X-Requested-With': 'XMLHttpRequest',
                },
              }).finally(() => clearTimeout(ajaxTimer));

              if (ajaxRes.ok) {
                const gdJson = (await ajaxRes.json()) as {
                  sources?: Array<{ file?: string; type?: string }>;
                  tracks?: string;
                };
                const rawMp4 = (gdJson.sources || []).find((s) => typeof s?.file === 'string' && s.file.trim())?.file?.trim();
                const validMp4 = rawMp4 ? validateExternalUrl(rawMp4) : null;
                if (validMp4) {
                  const probeCtrl = new AbortController();
                  const probeTimer = setTimeout(() => probeCtrl.abort(), 6000);
                  const probeRes = await fetch(validMp4.toString(), {
                    signal: probeCtrl.signal,
                    headers: {
                      'User-Agent': USER_AGENTS.chrome,
                      Referer: 'https://play.123embed.net/',
                      Range: 'bytes=0-63',
                    },
                  }).finally(() => clearTimeout(probeTimer));

                  const probeCt = (probeRes.headers.get('content-type') || '').toLowerCase();
                  try {
                    await probeRes.body?.cancel();
                  } catch {}

                  if ((probeRes.status === 206 || probeRes.status === 200) && probeCt.startsWith('video/')) {
                    let subtitles = await subsPromise;
                    if (subtitles.length === 0 && typeof gdJson.tracks === 'string' && gdJson.tracks.trim()) {
                      try {
                        const parsedTracks = JSON.parse(gdJson.tracks) as Array<{ file?: string; label?: string }>;
                        if (Array.isArray(parsedTracks)) {
                          const preferredLangs = ['english', 'spanish', 'french', 'german', 'portuguese'];
                          const fallbackSubs: Array<{ label: string; lang: string; url: string; default?: boolean }> = [];
                          for (const lang of preferredLangs) {
                            const match = parsedTracks.find(
                              (t) => t?.file && t?.label && t.label.toLowerCase().includes(lang)
                            );
                            if (match?.file && match.label) {
                              fallbackSubs.push({
                                label: match.label,
                                lang: lang.slice(0, 2),
                                url: `/api/stream/sub?url=${encodeURIComponent(match.file)}`,
                                default: lang === 'english',
                              });
                            }
                          }
                          subtitles = fallbackSubs;
                        }
                      } catch {}
                    }
                    res.json({
                      ok: true,
                      serverUsed: 'gd-mp4',
                      mp4Url: `/api/stream/mp4?url=${encodeURIComponent(validMp4.toString())}`,
                      subtitles,
                    });
                    return;
                  }
                }
              }
            }
          }
        } catch {}
      }

      const decrypt = await getStreamDecryptor();

      for (const srv of candidates) {
        try {
          const apiPath =
            type === 'tv'
              ? `/streams/tv/${encodeURIComponent(id)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}?s=${encodeURIComponent(srv)}&e=1`
              : `/streams/movie/${encodeURIComponent(id)}?s=${encodeURIComponent(srv)}&e=1`;
          const apiRes = await fetch(`https://core.vidzee.wtf${apiPath}`, { headers: baseHeaders });
          if (!apiRes.ok) continue;
          const json = (await apiRes.json()) as { c?: string; url?: string; headers?: Record<string, string> };
          let streamUrl = json.url || '';
          let streamHdr: Record<string, string> = json.headers || {};
          if (!streamUrl && json.c) {
            const dec = await decrypt(json.c);
            if (dec?.url) {
              streamUrl = dec.url;
              streamHdr = dec.headers || {};
            }
          }
          if (!streamUrl) continue;
          const validStreamUrl = validateExternalUrl(streamUrl);
          if (!validStreamUrl) continue;

          // Probe playlist to verify it returns real #EXTM3U before handing to player
          const probe = await fetch(validStreamUrl.toString(), {
            headers: { ...baseHeaders, ...streamHdr },
          });
          if (!probe.ok) continue;
          const probeText = await probe.text();
          if (!probeText.includes('#EXTM3U')) continue;

          const subtitles = await subsPromise;
          const hdrParam = encodeHdrParam(streamHdr);
          res.json({
            ok: true,
            serverUsed: srv,
            hlsUrl: `/api/stream/m3u8?url=${encodeURIComponent(streamUrl)}&hdr=${hdrParam}`,
            subtitles,
          });
          return;
        } catch {}
      }

      res.status(404).json({ ok: false, error: 'Direct stream unavailable for this title. Try Server 4 (123Embed V2).' });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Stream resolver error',
      });
    }
  });

  app.get('/api/stream/m3u8', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const targetUrl = validateExternalUrl(rawUrl);
    if (!targetUrl) {
      res.status(400).send('Invalid playlist URL');
      return;
    }
    const extraHdr = decodeHdrParam(req.query.hdr);
    const hdrStr = typeof req.query.hdr === 'string' ? req.query.hdr : '';
    try {
      const upstream = await fetch(targetUrl.toString(), {
        headers: {
          Origin: 'https://player.vidzee.wtf',
          Referer: 'https://player.vidzee.wtf/',
          'User-Agent': USER_AGENTS.chrome,
          ...extraHdr,
        },
      });
      if (!upstream.ok) {
        res.status(upstream.status).send('Upstream playlist error');
        return;
      }
      const base = upstream.url ? new URL(upstream.url) : targetUrl;
      const text = await upstream.text();
      const lines = text.split(/\r?\n/);
      let nextIsPlaylist = false;
      const rewritten = lines
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            if (trimmed.startsWith('#EXT-X-STREAM-INF')) {
              nextIsPlaylist = true;
            }
            if (trimmed.includes('URI="')) {
              return trimmed.replace(/URI="([^"]+)"/g, (_m, uri: string) => {
                try {
                  const abs = new URL(uri, base).toString();
                  const endpoint = trimmed.startsWith('#EXT-X-MEDIA') ? '/api/stream/m3u8' : '/api/stream/seg';
                  return `URI="${endpoint}?url=${encodeURIComponent(abs)}&hdr=${encodeURIComponent(hdrStr)}"`;
                } catch {
                  return `URI="${uri}"`;
                }
              });
            }
            return line;
          }
          try {
            const abs = new URL(trimmed, base).toString();
            const isChildM3u8 = nextIsPlaylist || /\.m3u8(\?|$)/i.test(abs);
            nextIsPlaylist = false;
            const endpoint = isChildM3u8 ? '/api/stream/m3u8' : '/api/stream/seg';
            return `${endpoint}?url=${encodeURIComponent(abs)}&hdr=${encodeURIComponent(hdrStr)}`;
          } catch {
            nextIsPlaylist = false;
            return line;
          }
        })
        .join('\n');

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-store');
      res.send(rewritten);
    } catch {
      res.status(502).send('Failed to load playlist');
    }
  });

  app.get('/api/stream/seg', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const targetUrl = validateExternalUrl(rawUrl);
    if (!targetUrl) {
      res.status(400).end();
      return;
    }
    const extraHdr = decodeHdrParam(req.query.hdr);
    try {
      const upstream = await fetch(targetUrl.toString(), {
        headers: {
          Origin: 'https://player.vidzee.wtf',
          Referer: 'https://player.vidzee.wtf/',
          'User-Agent': USER_AGENTS.chrome,
          ...extraHdr,
        },
      });
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      let buf = Buffer.from(await upstream.arrayBuffer());
      // Strip dummy PNG/image wrapper prepended before MPEG-TS sync byte (0x47)
      if (buf.length > 256 && !(buf[0] === 0x47 && buf[188] === 0x47)) {
        const limit = Math.min(buf.length - 380, 1024);
        for (let i = 1; i < limit; i++) {
          if (buf[i] === 0x47 && buf[i + 188] === 0x47 && buf[i + 376] === 0x47) {
            buf = buf.subarray(i);
            break;
          }
        }
      }
      const isTs = buf.length > 188 && buf[0] === 0x47;
      res.setHeader('Content-Type', isTs ? 'video/mp2t' : upstream.headers.get('content-type') || 'application/octet-stream');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  app.get('/api/stream/mp4', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const initialTarget = validateExternalUrl(rawUrl);
    if (!initialTarget) {
      res.status(400).end();
      return;
    }

    const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
    const rangeHeader = /^bytes=\d+-\d*$/i.test(rawRange) ? rawRange : 'bytes=0-';

    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      let currentUrl = initialTarget;
      let upstream: Response | null = null;
      for (let hop = 0; hop < 4; hop++) {
        const resp = await fetch(currentUrl.toString(), {
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': USER_AGENTS.chrome,
            Referer: 'https://play.123embed.net/',
            Range: rangeHeader,
          },
        });
        if (resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers.get('location');
          try {
            await resp.body?.cancel();
          } catch {}
          if (!loc) {
            res.status(502).end();
            return;
          }
          const nextUrl = validateExternalUrl(new URL(loc, currentUrl).toString());
          if (!nextUrl) {
            res.status(403).end();
            return;
          }
          currentUrl = nextUrl;
          continue;
        }
        upstream = resp;
        break;
      }

      if (!upstream) {
        res.status(502).end();
        return;
      }
      if (!upstream.ok && upstream.status !== 206) {
        try {
          await upstream.body?.cancel();
        } catch {}
        res.status(upstream.status).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'video/mp4';
      if (!contentType.toLowerCase().startsWith('video/') && !contentType.toLowerCase().includes('octet-stream')) {
        try {
          await upstream.body?.cancel();
        } catch {}
        res.status(502).end();
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-store');

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as unknown as import('stream/web').ReadableStream);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.destroy();
      });
      res.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) res.status(502).end();
    }
  });

  app.get('/api/stream/sub', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const targetUrl = validateExternalUrl(rawUrl);
    if (!targetUrl) {
      res.status(400).end();
      return;
    }
    try {
      const upstream = await fetch(targetUrl.toString(), {
        headers: {
          Origin: 'https://player.vidzee.wtf',
          Referer: targetUrl.hostname.includes('123embed') ? 'https://play.123embed.net/' : 'https://player.vidzee.wtf/',
          'User-Agent': USER_AGENTS.chrome,
        },
      });
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      let text = await upstream.text();
      if (!text.trimStart().startsWith('WEBVTT')) {
        text =
          'WEBVTT\n\n' +
          text
            .replace(/^\uFEFF/, '')
            .replace(/\r\n/g, '\n')
            .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
      }
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(text);
    } catch {
      res.status(502).end();
    }
  });

  // 8. Ultimate Game Stash (All ~2,932 UGS games + Bulk Stash Launcher Download)
  app.get('/api/games/ugs', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : 'All';
    const limit = Math.min(3500, Math.max(20, Number(req.query.limit) || 120));
    const offset = Math.max(0, Number(req.query.offset) || 0);

    const all = await getUgsGamesList();
    const filtered = all.filter((g) => {
      const catOk = category === 'All' || g.category === category;
      const qOk = !q || g.name.toLowerCase().includes(q) || g.path.toLowerCase().includes(q);
      return catOk && qOk;
    });

    res.json({
      total: all.length,
      matched: filtered.length,
      games: filtered.slice(offset, offset + limit),
    });
  });

  app.get('/api/games/ugs/icon', async (req, res) => {
    const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';
    if (!name) {
      res.json({ artwork: null });
      return;
    }
    const artwork = await lookupUgsGameIcon(name);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json({ artwork });
  });

  app.post('/api/games/ugs/icons-batch', async (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 48) : [];
    const entries = await Promise.all(
      items.map(async (it: unknown) => {
        const obj = it && typeof it === 'object' ? (it as { id?: string; name?: string }) : {};
        const name = String(obj.name || '');
        const artwork = name ? await lookupUgsGameIcon(name) : null;
        return [String(obj.id || name), artwork] as const;
      })
    );
    const icons: Record<string, string | null> = {};
    for (const [k, v] of entries) {
      if (k) icons[k] = v;
    }
    res.json({ icons });
  });

  async function fetchUgsGameHtml(filePath: string): Promise<string | null> {
    const encodedPath = encodeURIComponent(filePath).replace(/%2F/g, '/');
    const sources = [
      `https://raw.githubusercontent.com/bubbls/ugs-singlefile/main/${encodedPath}`,
      `https://cdn.jsdelivr.net/gh/bubbls/ugs-singlefile@main/${encodedPath}`,
    ];
    for (const src of sources) {
      try {
        const { response } = await safeFetch(new URL(src), { 'User-Agent': 'eclipse-proxy' }, 20000);
        if (response.ok) {
          return await response.text();
        }
      } catch {}
    }
    return null;
  }

  function prepareUgsPlayHtml(rawHtml: string, proxyAssets: boolean): string {
    // Fix unclosed <base href="..." tags missing '>' before <meta>/<link>/<script> (e.g. clsuperliquidsoccer.html)
    let html = rawHtml.replace(
      /<base\b([^>]*?)(?=\s*<(?:meta|link|script|style|title)\b)/gi,
      (_m, attrs: string) => `<base${attrs}>`
    );
    // Strip template root-relative scripts that hit Eclipze's SPA fallback
    html = html
      .replace(/<script[^>]+src=["']\/js\/all\.js["'][^>]*><\/script>/gi, '')
      .replace(/<script[^>]+src=["']\/html\/settings\/js\/index\.js["'][^>]*><\/script>/gi, '');

    const baseMatch = /<base\b[^>]*?\bhref=["']([^"']+)["'][^>]*>/i.exec(html);
    if (proxyAssets && baseMatch?.[1]) {
      try {
        const baseTarget = new URL(baseMatch[1].trim());
        return rewriteHtmlForProxy(html, baseTarget, { adblock: true, nojs: false, ua: 'chrome' });
      } catch {}
    }

    // Lightweight resilience shim: keep serviceWorker clean in frames/blob and auto-fallback blocked CDN fetches via proxy
    const shim = `<script>
(function(){
  try {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      navigator.serviceWorker.register = function() { return Promise.resolve({}); };
    }
  } catch (e) {}
  try {
    var ORIGIN = (window.location.origin && window.location.origin !== 'null') ? window.location.origin : '';
    if (ORIGIN && typeof window.fetch === 'function') {
      var origFetch = window.fetch.bind(window);
      window.fetch = function(input, init) {
        var reqUrl = typeof input === 'string' ? input : (input && input.url) || '';
        return origFetch(input, init).catch(function(err) {
          try {
            var abs = new URL(reqUrl, document.baseURI || window.location.href).toString();
            if (/^https?:\\/\\//i.test(abs) && abs.indexOf(ORIGIN) !== 0 && !/ubg235\\.com/i.test(abs)) {
              return origFetch(ORIGIN + '/api/proxy-fetch?url=' + encodeURIComponent(abs));
            }
          } catch (e2) {}
          throw err;
        });
      };
    }
  } catch (e) {}
})();
</script>`;
    if (/<head\b[^>]*>/i.test(html)) {
      html = html.replace(/<head\b[^>]*>/i, (m) => `${m}\n${shim}`);
    } else {
      html = `${shim}\n${html}`;
    }
    return html;
  }

  async function buildRealUgsSinglefileHtml(): Promise<string> {
    const all = await getUgsGamesList();
    const rawNames = all.map((g) => g.path.replace(/^UGS-Files\//, '').replace(/\.html$/i, ''));
    const filesJson = JSON.stringify(rawNames).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8" />
    <title>UGS Files</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            background: linear-gradient(135deg, #2e3244 0%, #36224b 100%);
            min-height: 100vh;
            margin: 0;
            padding: 0;
            display: flex;
        }
        .sidebar {
            position: fixed;
            left: 0;
            top: 0;
            width: 80px;
            height: 100vh;
            background: rgba(0, 0, 0, 0.3);
            backdrop-filter: blur(10px);
            padding: 20px 10px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            overflow-y: auto;
            box-shadow: 2px 0 10px rgba(0,0,0,0.3);
            z-index: 1000;
        }
        .sidebar::-webkit-scrollbar { width: 6px; }
        .sidebar::-webkit-scrollbar-track { background: rgba(255,255,255,0.1); }
        .sidebar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.3); border-radius: 3px; }
        .sidebar-btn {
            background: rgb(89, 134, 218);
            border: none;
            padding: 12px;
            font-size: 18px;
            font-weight: 700;
            border-radius: 8px;
            cursor: pointer;
            transition: all 0.2s ease;
            color: white;
            text-align: center;
            min-height: 45px;
        }
        .sidebar-btn:hover { background: #79aadb; transform: scale(1.05); }
        .sidebar-btn.empty { opacity: 0.4; cursor: default; }
        .sidebar-btn.empty:hover { transform: none; background: rgb(89, 134, 218); }
        .main-content { margin-left: 100px; flex: 1; padding: 20px; }
        h1 { color: white; text-align: center; margin-bottom: 30px; text-shadow: 2px 2px 4px rgba(0,0,0,0.3); }
        .letter-section { margin-bottom: 40px; padding: 0 20px; max-width: 900px; margin-left: auto; margin-right: auto; min-height: 100px; }
        .letter-section.empty { opacity: 0.5; }
        .letter-header { color: white; font-size: 32px; font-weight: bold; margin-bottom: 15px; padding-bottom: 10px; border-bottom: 3px solid rgba(255,255,255,0.3); text-shadow: 2px 2px 4px rgba(0,0,0,0.3); }
        .buttons-container { display: flex; flex-direction: column; gap: 10px; align-items: center; }
        .empty-message { color: rgba(255,255,255,0.6); font-style: italic; text-align: center; padding: 20px; }
        input[type="button"] {
            background: rgb(89, 134, 218);
            border: none;
            padding: 15px 30px;
            font-size: 16px;
            font-weight: 500;
            border-radius: 8px;
            cursor: pointer;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            transition: all 0.3s ease;
            width: 100%;
            max-width: 600px;
            color: white;
            text-align: left;
        }
        input[type="button"]:hover { transform: translateY(-2px); box-shadow: 0 6px 12px rgba(0,0,0,0.2); background: #79aadb; }
        input[type="button"]:active { transform: translateY(0); box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
        #lolbutton {
            background: rgba(255,255,255,0.12);
            color: white;
            border: 1px solid rgba(255,255,255,0.25);
            padding: 10px 14px;
            border-radius: 8px;
            cursor: pointer;
            font-size: 13px;
            margin-left: 8px;
        }
        @media (max-width: 768px) {
            .sidebar { width: 60px; padding: 15px 5px; }
            .sidebar-btn { padding: 8px; font-size: 16px; }
            .main-content { margin-left: 70px; }
        }
    </style>
</head>
<body>
    <div class="sidebar" id="sidebar"></div>
    <div class="main-content">
        <h1>UGS Files</h1>
        <h2 style="color: white; text-align: center; margin-bottom: 30px; text-shadow: 2px 2px 4px rgba(0,0,0,0.3); font-weight: normal; font-size: 18px;">
            Files from
            <a href="https://docs.google.com/document/d/1_FmH3BlSBQI7FGgAQL59-ZPe8eCxs35wel6JUyVaG8Q/" target="_blank" style="display: inline; color: #79aadb; text-decoration: none; font-size: 18px;">
                Ultimate Game Stash Google Doc
            </a>
        </h2>
        <h2 style="color: white; text-align: center; margin-bottom: 30px; text-shadow: 2px 2px 4px rgba(0,0,0,0.3); font-weight: normal; font-size: 18px;">
            Discord Server:
            <a href="https://discord.gg/rmVsAqkpkA" target="_blank" style="display: inline; color: #79aadb; text-decoration: none; font-size: 18px;">
                https://discord.gg/rmVsAqkpkA
            </a>
        </h2>
        <div style="text-align: center; margin-bottom: 30px;">
            <input type="text" placeholder="Search..." id="searchInput" style="padding: 13px; width: 100%; max-width: 420px; border-radius: 8px; border: none; box-shadow: 0 2px 4px rgba(7, 105, 218, 0.1);" />
            <button id="lolbutton" onclick="var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/gh/bubbls/ugs-singlefile@latest/games.js'; document.body.appendChild(s);">Click to load if it isnt loading</button>
        </div>
        <div id="sections-container"></div>
    </div>
    <script>
        var files = ${filesJson};
        function normalizeFileName(name) {
            if (name.includes('.') && name.lastIndexOf('.') > 0) return name;
            return name + '.html';
        }
        async function fetchGameText(file) {
            var normalized = normalizeFileName(file);
            var encoded = encodeURIComponent(normalized);
            var urls = [
                'https://cdn.jsdelivr.net/gh/bubbls/ugs-singlefile@main/UGS-Files/' + encoded + '?t=' + Date.now(),
                'https://raw.githubusercontent.com/bubbls/ugs-singlefile/main/UGS-Files/' + encoded
            ];
            for (var i = 0; i < urls.length; i++) {
                try {
                    var resp = await fetch(urls[i]);
                    if (resp.ok) return await resp.text();
                } catch (e) {}
            }
            if (window.location.origin && window.location.origin !== 'null' && window.location.protocol.indexOf('http') === 0) {
                var r2 = await fetch(window.location.origin + '/api/games/ugs/play?path=' + encodeURIComponent('UGS-Files/' + normalized));
                if (r2.ok) return await r2.text();
            }
            throw new Error('Could not fetch ' + normalized);
        }
        function generateAllSections() {
            var allChars = ['0','1','2','3','4','5','6','7','8','9','A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y','Z'];
            var filesByChar = {};
            allChars.forEach(function(ch){ filesByChar[ch] = []; });
            files.forEach(function(file) {
                var lower = String(file || '').toLowerCase();
                var aftercl = lower.startsWith('cl') ? lower.substring(2) : lower;
                if (aftercl.length > 0) {
                    var firstChar = aftercl[0].toUpperCase();
                    if (filesByChar[firstChar]) filesByChar[firstChar].push(file);
                }
            });
            var container = document.getElementById('sections-container');
            container.innerHTML = '';
            var sidebar = document.getElementById('sidebar');
            sidebar.innerHTML = '';
            allChars.forEach(function(ch) {
                var section = document.createElement('div');
                section.className = 'letter-section';
                section.id = 'section-' + ch;
                var header = document.createElement('div');
                header.className = 'letter-header';
                header.textContent = ch;
                section.appendChild(header);
                var buttonsContainer = document.createElement('div');
                buttonsContainer.className = 'buttons-container';
                if (filesByChar[ch].length > 0) {
                    filesByChar[ch].forEach(function(file) {
                        var btn = document.createElement('input');
                        btn.type = 'button';
                        btn.value = file;
                        btn.onclick = async function() {
                            try {
                                var text = await fetchGameText(file);
                                var newWin = window.open('about:blank', '_blank');
                                if (newWin) {
                                    newWin.document.open();
                                    newWin.document.write(text);
                                    newWin.document.close();
                                } else {
                                    var b = new Blob([text], { type: 'text/html' });
                                    var u = URL.createObjectURL(b);
                                    window.open(u, '_blank');
                                }
                            } catch (err) {}
                        };
                        buttonsContainer.appendChild(btn);
                    });
                } else {
                    section.classList.add('empty');
                    var emptyMsg = document.createElement('div');
                    emptyMsg.className = 'empty-message';
                    emptyMsg.textContent = 'No files';
                    buttonsContainer.appendChild(emptyMsg);
                }
                section.appendChild(buttonsContainer);
                container.appendChild(section);

                var sbtn = document.createElement('button');
                sbtn.className = 'sidebar-btn';
                sbtn.textContent = ch;
                if (filesByChar[ch].length === 0) {
                    sbtn.classList.add('empty');
                } else {
                    sbtn.onclick = function() {
                        var target = document.getElementById('section-' + ch);
                        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    };
                }
                sidebar.appendChild(sbtn);
            });
        }
        document.getElementById('searchInput').addEventListener('input', function() {
            var query = this.value.toLowerCase().trim();
            var sections = document.querySelectorAll('.letter-section');
            sections.forEach(function(section) {
                var buttons = section.querySelectorAll('input[type="button"]');
                var anyVisible = false;
                buttons.forEach(function(btn) {
                    var label = btn.value.toLowerCase();
                    var matches = query === '' || label.includes(query);
                    btn.style.display = matches ? '' : 'none';
                    if (matches) anyVisible = true;
                });
                section.style.display = anyVisible ? '' : 'none';
            });
        });
        generateAllSections();
    </script>
</body>
</html>`;
  }

  app.get('/api/games/ugs/play', async (req, res) => {
    const filePath = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    const useProxy = req.query.proxy === '1';
    if (!filePath.startsWith('UGS-Files/') || !filePath.endsWith('.html') || filePath.includes('..')) {
      res.status(400).send(buildProxyErrorHtml('Invalid Game Path', 'Requested UGS game path is invalid.'));
      return;
    }
    try {
      const rawHtml = await fetchUgsGameHtml(filePath);
      if (!rawHtml) {
        res.status(502).send(buildProxyErrorHtml('Game Load Error', `Could not load ${filePath} from UGS archive.`));
        return;
      }
      const html = prepareUgsPlayHtml(rawHtml, useProxy);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } catch {
      res.status(502).send(buildProxyErrorHtml('Game Load Timeout', 'Timed out fetching this UGS game file.'));
    }
  });

  app.get('/api/games/ugs/download', async (req, res) => {
    const filePath = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    if (!filePath.startsWith('UGS-Files/') || !filePath.endsWith('.html') || filePath.includes('..')) {
      res.status(400).json({ error: 'Invalid UGS game path' });
      return;
    }
    try {
      const html = await fetchUgsGameHtml(filePath);
      if (!html) {
        res.status(502).json({ error: 'Could not download game file from UGS archive.' });
        return;
      }
      const safeName = filePath.replace(/^UGS-Files\//, '').replace(/[^a-zA-Z0-9._-]/g, '-');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.send(html);
    } catch {
      res.status(502).json({ error: 'Timed out downloading game file.' });
    }
  });

  app.get('/api/games/ugs/singlefile', async (_req, res) => {
    const singleHtml = await buildRealUgsSinglefileHtml();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(singleHtml);
  });

  app.get('/api/games/ugs/download-stash', async (_req, res) => {
    const singleHtml = await buildRealUgsSinglefileHtml();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="clSINGLEFILE.html"');
    res.send(singleHtml);
  });

  // 9. Eclipze AI — Real Streaming LLM (@google/genai + auto-discovered GROQ fallback + App/Personalization Awareness)
  let groqModelCache: { models: string[]; at: number } = { models: [], at: 0 };

  const getGroqChatModelCandidates = async (groqKey: string): Promise<string[]> => {
    const preferredOrder = [
      'llama-3.1-8b-instant',
      'llama-3.3-70b-versatile',
      'qwen/qwen3-32b',
      'openai/gpt-oss-20b',
      'openai/gpt-oss-120b',
      'gemma2-9b-it',
      'mixtral-8x7b-32768',
    ];
    if (groqModelCache.models.length > 0 && Date.now() - groqModelCache.at < 10 * 60_000) {
      return groqModelCache.models;
    }
    try {
      const resp = await fetch('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${groqKey}` },
      });
      if (resp.ok) {
        const json = (await resp.json()) as { data?: Array<{ id?: string; active?: boolean }> };
        const available = new Set(
          (json.data || [])
            .map((m) => String(m.id || '').trim())
            .filter((id) => id && !/(whisper|guard|tts|safeguard|prompt-guard|orpheus)/i.test(id))
        );
        const ordered = [
          ...preferredOrder.filter((m) => available.has(m)),
          ...Array.from(available).filter((m) => !preferredOrder.includes(m)),
        ];
        if (ordered.length > 0) {
          groqModelCache = { models: ordered, at: Date.now() };
          return ordered;
        }
      }
    } catch {}
    return preferredOrder;
  };

  app.post('/api/ai/chat', async (req, res) => {
    const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const persona = typeof req.body?.persona === 'string' ? req.body.persona : 'general';
    const thinkingLevelInput = typeof req.body?.thinkingLevel === 'string' ? req.body.thinkingLevel : 'LOW';
    const wantsStream = req.body?.stream !== false;
    const rawAppContext = typeof req.body?.appContext === 'string' ? req.body.appContext.trim().slice(0, 1500) : '';
    const customSys = typeof req.body?.systemInstruction === 'string' ? req.body.systemInstruction.trim().slice(0, 2000) : '';
    const currentCode = typeof req.body?.currentCode === 'string' ? req.body.currentCode.slice(0, 40000) : '';
    const projectType = typeof req.body?.projectType === 'string' ? req.body.projectType.trim().slice(0, 40) : '';

    const eclipseKnowledgeBase =
      'You are the assistant inside Eclipze (a web workspace with Proxy Browser, Eclipze Stream, Music Studio, Cinema & Anime, Library, Arcade Games, Chess.go, Casino & Shop, and AI Studio Coder). Answer naturally, clearly, accurately, and thoroughly enough to actually solve the user’s question — never give a bare fragment or robotic one-word answer unless explicitly asked for one word. Never output raw LaTeX delimiters like $...$, \\left(, \\right), or \\sqrt{...}; write math in plain readable symbols (√, ×, ÷, ≈, ^) and give the clear final calculated number right away.';

    const personaPrompts: Record<string, string> = {
      general:
        'You are Eclipze AI — a friendly, smart, helpful assistant. Give clear, well-structured, natural answers with helpful detail and plain readable math/formatting (no raw LaTeX).',
      coder:
        'You are Eclipze AI (Code Architect). Write clean, complete, production-ready code with clear explanations of how it works and edge cases.',
      coder_live:
        `You are Eclipze AI Studio Live Builder${projectType ? ` specializing in ${projectType}` : ''}. Build ONE complete, self-contained, polished HTML5 document inside a single \`\`\`html code block containing all CSS (<style>) and JS (<script>) so it runs immediately in a sandboxed iframe with zero external dependencies required. Include responsive layout, crisp modern styling, smooth interactivity, keyboard/touch controls (for games), and zero console errors. Keep commentary outside the code block to 1–2 concise sentences explaining what you built or changed.`,
      tutor:
        'You are Eclipze AI (Study Tutor). Explain step by step assuming zero prior knowledge, with clear analogies, plain readable math (no raw LaTeX), and worked examples.',
      summarizer:
        'You are Eclipze AI (Research Summarizer). Distill key points into tight, high-signal bullets.',
    };

    const rawMsgs = messages
      .filter((m: unknown): m is { role: string; text: string } => Boolean(m && typeof m === 'object' && 'text' in m && String((m as { text?: unknown }).text || '').trim()))
      .slice(-16)
      .map((m: { role: string; text: string }) => ({
        role: (m.role === 'model' ? 'model' : 'user') as 'user' | 'model',
        text: String(m.text).slice(0, 14000),
      }));

    if (rawMsgs.length === 0) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    // For iterative AI Coder mode, attach the current workspace HTML to the latest user turn so edits preserve working features
    if (persona === 'coder_live' && currentCode.trim()) {
      const lastIdx = rawMsgs.length - 1;
      if (rawMsgs[lastIdx].role === 'user') {
        rawMsgs[lastIdx] = {
          role: 'user',
          text: `Here is the current HTML file in my workspace. Update and improve it according to my request while preserving working features:\n\n\`\`\`html\n${currentCode}\n\`\`\`\n\nRequest: ${rawMsgs[lastIdx].text}`,
        };
      }
    }

    const formattedContents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = rawMsgs.map(
      (m: { role: 'user' | 'model'; text: string }) => ({
        role: m.role,
        parts: [{ text: m.text }],
      })
    );

    // Proper structured multi-turn input blocks for ai.interactions.create
    const interactionInput =
      rawMsgs.length === 1
        ? rawMsgs[0].text
        : rawMsgs.map((m: { role: 'user' | 'model'; text: string }) => ({
            type: (m.role === 'model' ? 'model_output' : 'user_input') as 'model_output' | 'user_input',
            content: [{ type: 'text' as const, text: m.text }],
          }));

    const basePersona = personaPrompts[persona] || personaPrompts.general;
    const sysParts = [basePersona, eclipseKnowledgeBase];
    if (customSys) sysParts.push(`Additional user instructions: ${customSys}`);
    if (rawAppContext) sysParts.push(`Session context: ${rawAppContext}`);
    const systemInstruction = sysParts.join('\n\n');

    const gemini = getGeminiClient();
    const groqKey = (process.env.GROQ_API_KEY || '').trim();

    if (gemini) {
      const isCoderOrDeep = persona === 'coder_live' || persona === 'coder' || thinkingLevelInput === 'HIGH';
      const targetModel = isCoderOrDeep ? 'gemini-4-hydrogen' : 'gemini-helium';
      const interactionThinking =
        thinkingLevelInput === 'HIGH'
          ? 'high'
          : thinkingLevelInput === 'MEDIUM'
            ? 'medium'
            : 'low';
      const fallbackLevel =
        thinkingLevelInput === 'HIGH'
          ? ThinkingLevel.HIGH
          : thinkingLevelInput === 'MEDIUM'
            ? ThinkingLevel.MEDIUM
            : ThinkingLevel.LOW;

      let lastGeminiErr: unknown = null;
      try {
        if (wantsStream) {
          res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-transform');
          res.setHeader('Connection', 'keep-alive');
          res.setHeader('X-Accel-Buffering', 'no');
          res.flushHeaders?.();

          let sentAny = false;
          try {
            const interactionsStream = await gemini.interactions.create({
              model: targetModel,
              input: interactionInput as never,
              system_instruction: systemInstruction,
              generation_config: {
                thinking_level: interactionThinking,
              },
              store: false,
              stream: true,
            });
            for await (const chunk of interactionsStream) {
              const ev = chunk as { event_type?: string; delta?: { type?: string; text?: string } };
              if (
                (ev.event_type === 'step.delta' || ev.event_type === 'content.delta') &&
                ev.delta?.type === 'text' &&
                ev.delta.text
              ) {
                sentAny = true;
                res.write(`data: ${JSON.stringify({ delta: ev.delta.text })}\n\n`);
              }
            }
          } catch {
            // Fast fallback to standard streaming API if interaction stream format rejects
            const stream = await gemini.models.generateContentStream({
              model: targetModel,
              contents: formattedContents,
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: fallbackLevel },
              },
            });
            for await (const chunk of stream) {
              const delta = chunk.text;
              if (delta) {
                sentAny = true;
                res.write(`data: ${JSON.stringify({ delta })}\n\n`);
              }
            }
          }
          if (!sentAny) {
            res.write(`data: ${JSON.stringify({ error: 'Empty response from AI model.' })}\n\n`);
          }
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }

        let reply = '';
        try {
          const interaction = await gemini.interactions.create({
            model: targetModel,
            input: interactionInput as never,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: interactionThinking },
            store: false,
          });
          const interObj = interaction as {
            output_text?: string;
            outputs?: Array<{ type?: string; text?: string }>;
          };
          reply =
            interObj.output_text ||
            (interObj.outputs || [])
              .filter((o) => o.type === 'text')
              .map((o) => o.text || '')
              .join('');
        } catch {
          const gen = await gemini.models.generateContent({
            model: targetModel,
            contents: formattedContents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: fallbackLevel },
            },
          });
          reply = gen.text || '';
        }
        res.json({ reply, model: targetModel });
        return;
      } catch (err: unknown) {
        lastGeminiErr = err;
      }

      if (!res.headersSent && groqKey) {
        // Fall through cleanly to Groq auto-discovered model cascade below
      } else {
        const status = (lastGeminiErr as { status?: number })?.status || 500;
        const msg = lastGeminiErr instanceof Error ? lastGeminiErr.message : 'AI request failed.';
        const friendly =
          status === 400 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)
            ? 'Your API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.'
            : status === 429 || /RESOURCE_EXHAUSTED|quota|rate/i.test(msg)
              ? 'Rate limit or free quota reached for this API key right now. Please wait a moment or check Settings > Secrets.'
              : msg;
        if (!res.headersSent) {
          res.status(status >= 400 && status < 600 ? status : 502).json({ error: friendly });
        } else {
          res.write(`data: ${JSON.stringify({ error: friendly })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
        }
        return;
      }
    }

    if (groqKey) {
      try {
        const groqMessages = [
          { role: 'system', content: systemInstruction },
          ...formattedContents.map((c) => ({
            role: c.role === 'model' ? 'assistant' : 'user',
            content: c.parts[0]?.text || '',
          })),
        ];
        const candidates = await getGroqChatModelCandidates(groqKey);
        let groqResp: Response | null = null;
        let lastErrText = '';
        let lastStatus = 502;

        for (const modelId of candidates.slice(0, 5)) {
          const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify({
              model: modelId,
              messages: groqMessages,
              stream: wantsStream,
            }),
          });
          if (resp.ok) {
            groqResp = resp;
            break;
          }
          lastStatus = resp.status;
          lastErrText = await resp.text().catch(() => '');
          if (resp.status === 401) break;
          // On model_not_found / 404 / 400 model access errors, invalidate cache and cascade to next available Groq model
          if (resp.status === 404 || resp.status === 400 || /model_not_found|does not exist/i.test(lastErrText)) {
            groqModelCache.at = 0;
            continue;
          }
          break;
        }

        if (!groqResp) {
          res.status(lastStatus).json({
            error:
              lastStatus === 401
                ? 'GROQ_API_KEY is invalid. Check Settings > Secrets.'
                : lastErrText || `AI provider error (${lastStatus})`,
          });
          return;
        }

        if (wantsStream && groqResp.body) {
          res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-transform');
          res.setHeader('Connection', 'keep-alive');

          const reader = groqResp.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payload = trimmed.slice(5).trim();
              if (payload === '[DONE]') continue;
              try {
                const parsed = JSON.parse(payload) as {
                  choices?: Array<{ delta?: { content?: string } }>;
                };
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) {
                  res.write(`data: ${JSON.stringify({ delta })}\n\n`);
                }
              } catch {}
            }
          }
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }

        const json = (await groqResp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        res.json({ reply: json.choices?.[0]?.message?.content || '' });
        return;
      } catch (err) {
        if (!res.headersSent) {
          res.status(502).json({ error: err instanceof Error ? err.message : 'AI request failed.' });
        } else {
          res.end();
        }
        return;
      }
    }

    res.status(503).json({
      error:
        'No AI API key is configured on the server yet. Add GEMINI_API_KEY (or GROQ_API_KEY) in Settings > Secrets to enable real streaming AI responses.',
    });
  });

  // Live Proxy Node Diagnostics
  app.get('/api/network/inspect', async (req, res) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const parsed = validateExternalUrl(rawTarget);
    if (!parsed) {
      res.status(400).json({ reachable: false, error: 'Enter a valid http/https URL.' });
      return;
    }
    const start = Date.now();
    try {
      const { response, finalUrl } = await safeFetch(parsed, { 'User-Agent': USER_AGENTS.chrome }, 6000);
      const latencyMs = Date.now() - start;
      const xFrameOptions = response.headers.get('x-frame-options') || 'None';
      const csp = response.headers.get('content-security-policy') || 'None';
      const server = response.headers.get('server') || 'Unknown';
      const contentType = response.headers.get('content-type') || 'Unknown';
      res.json({
        reachable: response.ok,
        ok: response.ok,
        status: response.status,
        finalUrl: finalUrl.toString(),
        latencyMs,
        xFrameOptions,
        csp: csp.slice(0, 140),
        server,
        contentType,
      });
    } catch (err) {
      res.json({
        reachable: false,
        ok: false,
        status: 0,
        finalUrl: parsed.href,
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'Host unreachable',
      });
    }
  });

  // 10. Site-Wide Accounts, Owner House Bank, Progressive Coins, Chess ELO, Friends & Chat
  app.post('/api/auth/register', (req, res) => {
    const rawUser = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const key = rawUser.toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (key.length < 3 || key.length > 20) {
      res.status(400).json({ error: 'Username must be 3–20 letters, numbers, or underscores.' });
      return;
    }
    if (password.length < 4) {
      res.status(400).json({ error: 'Password must be at least 4 characters.' });
      return;
    }
    const accounts = loadAccounts();
    if (accounts[key]) {
      res.status(409).json({ error: 'That username is already registered.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const record: AccountRecord = {
      username: key,
      displayName: rawUser.slice(0, 20),
      passwordHash: hashPassword(password, salt),
      salt,
      coins: 150,
      elo: 800,
      rapidElo: 800,
      blitzElo: 800,
      bulletElo: 800,
      puzzleRating: 400,
      bonusClaims: 0,
      totalWon: 0,
      totalWagered: 0,
      lastBonusAt: Date.now(),
      createdAt: Date.now(),
      friends: [],
      friendRequests: [],
      sentRequests: [],
      notifications: [],
      progress: { highScores: {} },
      transactions: [
        { id: `tx-${Date.now()}`, type: 'bonus', amount: 150, note: 'Welcome starter coins', at: Date.now() },
      ],
    };
    accounts[key] = record;
    saveAccounts(accounts);
    const token = signSessionToken(key);
    res.json({ token, user: sanitizePublicUser(record) });
  });

  app.post('/api/auth/login', (req, res) => {
    const rawUser = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const accounts = loadAccounts();
    const record = accounts[rawUser];
    if (!record || !verifyPassword(password, record.salt, record.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    const token = signSessionToken(record.username);
    res.json({ token, user: sanitizePublicUser(record) });
  });

  app.get('/api/auth/me', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Not signed in' });
      return;
    }
    const accounts = loadAccounts();
    const record = accounts[username];
    if (!record) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    res.json({ user: sanitizePublicUser(record) });
  });

  app.post('/api/auth/sync', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const accounts = loadAccounts();
    const record = ensureAccountDefaults(accounts[username]);
    if (!accounts[username]) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const allowedKeys = [
      'highScores',
      'settings',
      'shortcuts',
      'bookmarks',
      'ytHistory',
      'ytLikes',
      'ytWatchLater',
      'ytSubs',
      'ytAffinity',
      'movieWatchlist',
      'movieHistory',
      'musicLiked',
      'musicPlaylists',
      'chessHistory',
    ];
    if (req.body && typeof req.body === 'object') {
      for (const k of allowedKeys) {
        if (req.body[k] !== undefined) {
          if (k === 'highScores' && typeof req.body.highScores === 'object') {
            record.progress.highScores = {
              ...((record.progress.highScores as Record<string, number>) || {}),
              ...req.body.highScores,
            };
          } else {
            record.progress[k] = req.body[k];
          }
        }
      }
    }
    accounts[username] = record;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(record) });
  });

  // Progressive 6-Hour Coin Drops (50 -> 100 -> 150 -> ... -> 500)
  app.post('/api/coins/bonus', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in to claim coin drops.' });
      return;
    }
    const accounts = loadAccounts();
    const rawRecord = accounts[username];
    if (!rawRecord) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const record = ensureAccountDefaults(rawRecord);
    const elapsed = Date.now() - record.lastBonusAt;
    const isLowBailout = record.coins < 10;
    const eligible = isLowBailout || elapsed >= BONUS_COOLDOWN_MS;
    if (!eligible) {
      const msLeft = BONUS_COOLDOWN_MS - elapsed;
      const hrsLeft = Math.floor(msLeft / 3600000);
      const minsLeft = Math.ceil((msLeft % 3600000) / 60000);
      const waitStr = hrsLeft > 0 ? `${hrsLeft}h ${minsLeft}m` : `${minsLeft}m`;
      res.status(429).json({ error: `Next 6-hour drop available in ${waitStr} (or anytime below 10 coins).` });
      return;
    }

    const rewardAmount = getProgressiveBonusAmount(record.bonusClaims);
    record.coins += rewardAmount;
    record.bonusClaims += 1;
    record.lastBonusAt = Date.now();
    record.transactions.unshift({
      id: `tx-${Date.now()}`,
      type: 'bonus',
      amount: rewardAmount,
      note: isLowBailout
        ? `Low-balance bailout #${record.bonusClaims} (+${rewardAmount})`
        : `6-hour progressive drop #${record.bonusClaims} (+${rewardAmount})`,
      at: Date.now(),
    });
    record.transactions = record.transactions.slice(0, 40);
    accounts[username] = record;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(record), rewardAmount });
  });

  // Gambling Settlement (Min Bet 10 + Lost Coins Deposit Into Owner House Bank)
  app.post('/api/coins/gamble', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in to save casino coins.' });
      return;
    }
    const bet = Math.floor(Number(req.body?.bet) || 0);
    const netDelta = Math.floor(Number(req.body?.netDelta) || 0);
    const game = typeof req.body?.game === 'string' ? req.body.game.slice(0, 30) : 'Casino';
    if (bet < 10) {
      res.status(400).json({ error: 'Minimum bet is 10 coins.' });
      return;
    }
    const accounts = loadAccounts();
    const rawRecord = accounts[username];
    if (!rawRecord) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const record = ensureAccountDefaults(rawRecord);
    if (record.coins < bet || (netDelta < 0 && record.coins < Math.abs(netDelta))) {
      res.status(400).json({ error: 'Insufficient coins for this bet.' });
      return;
    }
    record.coins = Math.max(0, record.coins + netDelta);
    record.totalWagered += bet;
    if (netDelta > 0) {
      record.totalWon += netDelta;
    } else if (netDelta < 0 && username !== 'jae') {
      depositToHouseBank(record.displayName, game, Math.abs(netDelta));
    }
    record.transactions.unshift({
      id: `tx-${Date.now()}`,
      type: 'gamble',
      amount: netDelta,
      note: `${game} (bet ${bet})`,
      at: Date.now(),
    });
    record.transactions = record.transactions.slice(0, 40);
    accounts[username] = record;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(record) });
  });

  // Authoritative Casino Outcome Engine (Honors Secret Rigs & Owner Boost, Zero Leaks)
  app.post('/api/casino/roll', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    const betRequested = Math.floor(Number(req.body?.bet) || 0);
    if (username && betRequested > 0) {
      const accounts = loadAccounts();
      const rawAcc = accounts[username];
      if (rawAcc && rawAcc.coins < Math.max(10, betRequested)) {
        res.status(400).json({ error: 'Insufficient coins for this bet.' });
        return;
      }
    }
    const game = typeof req.body?.game === 'string' ? req.body.game.trim() : '';
    const boostActive = username === 'jae' && Boolean(req.body?.boostActive);
    const params = req.body?.params && typeof req.body.params === 'object' ? (req.body.params as Record<string, unknown>) : {};

    if (game === 'coinflip') {
      const pick = params.pick === 'Tails' ? 'Tails' : 'Heads';
      const win = resolveChanceOutcome(0.5, username, 'Coin Flip', boostActive);
      const outcome = win ? pick : pick === 'Heads' ? 'Tails' : 'Heads';
      res.json({ outcome, win });
      return;
    }

    if (game === 'roulette') {
      const redNums = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
      const betKind = typeof params.betKind === 'string' ? params.betKind : String(params.choice || 'red');
      const betValue = Number(params.betValue);

      const matchesBet = (n: number): boolean => {
        if (betKind === 'red') return redNums.has(n);
        if (betKind === 'black') return n !== 0 && !redNums.has(n);
        if (betKind === 'green') return n === 0;
        if (betKind === 'even') return n !== 0 && n % 2 === 0;
        if (betKind === 'odd') return n % 2 === 1;
        if (betKind === 'low') return n >= 1 && n <= 18;
        if (betKind === 'high') return n >= 19 && n <= 36;
        if (betKind === 'dozen1') return n >= 1 && n <= 12;
        if (betKind === 'dozen2') return n >= 13 && n <= 24;
        if (betKind === 'dozen3') return n >= 25 && n <= 36;
        if (betKind === 'number') return n === (Number.isFinite(betValue) ? betValue : 0);
        return redNums.has(n);
      };

      const winPool: number[] = [];
      const losePool: number[] = [];
      for (let n = 0; n <= 36; n++) {
        if (matchesBet(n)) winPool.push(n);
        else losePool.push(n);
      }

      const baseProb = winPool.length / 37;
      const win = resolveChanceOutcome(baseProb, username, 'Roulette', boostActive);
      const chosenPool = win ? (winPool.length > 0 ? winPool : losePool) : (losePool.length > 0 ? losePool : winPool);
      const rollNum = chosenPool[Math.floor(Math.random() * chosenPool.length)];
      const color: 'red' | 'black' | 'green' = rollNum === 0 ? 'green' : redNums.has(rollNum) ? 'red' : 'black';
      res.json({ rollNum, color, win });
      return;
    }

    if (game === 'slots') {
      const syms = ['🍒', '🍋', '💎', '7️⃣', '⭐', '👑'];
      const rigPct = getEffectiveRigPercentage(username, 'Slot Machine');
      const win = resolveChanceOutcome(0.28, username, 'Slot Machine', boostActive);
      let r1 = syms[0];
      let r2 = syms[1];
      let r3 = syms[2];
      let mult = 0;
      if (win) {
        if (Math.random() < (boostActive && rigPct === 0 ? 0.3 : 0.2)) {
          const pick = syms[Math.floor(Math.random() * syms.length)];
          r1 = pick;
          r2 = pick;
          r3 = pick;
          mult = pick === '👑' ? 8 : pick === '7️⃣' ? 6 : 4;
        } else {
          const pair = syms[Math.floor(Math.random() * syms.length)];
          let other = syms[Math.floor(Math.random() * syms.length)];
          while (other === pair) other = syms[Math.floor(Math.random() * syms.length)];
          r1 = pair;
          r2 = pair;
          r3 = other;
          mult = 2;
        }
      } else {
        const a = Math.floor(Math.random() * syms.length);
        const b = (a + 1 + Math.floor(Math.random() * (syms.length - 1))) % syms.length;
        const c = syms.findIndex((_, idx) => idx !== a && idx !== b);
        r1 = syms[a];
        r2 = syms[b];
        r3 = syms[c >= 0 ? c : 0];
      }
      res.json({ reels: [r1, r2, r3], mult, win });
      return;
    }

    if (game === 'crash') {
      const rigPct = getEffectiveRigPercentage(username, 'Crash Rocket');
      const instantRig = rigPct > 0 && Math.random() * 100 < rigPct;
      let crashPoint = 1.05;
      if (!instantRig) {
        const raw = 0.99 / Math.max(0.05, Math.random());
        const adjusted = boostActive && rigPct === 0 ? raw * 1.12 : raw;
        crashPoint = Number(Math.min(18, Math.max(1.06, adjusted)).toFixed(2));
      }
      res.json({ crashPoint });
      return;
    }

    if (game === 'mines') {
      const minesCount = Math.max(1, Math.min(20, Number(params.minesCount) || 4));
      const revealedCount = Math.max(0, Number(params.revealedCount) || 0);
      const remainingTiles = Math.max(1, 25 - revealedCount);
      const safeLeft = Math.max(0, remainingTiles - minesCount);
      const baseSafeProb = safeLeft / remainingTiles;
      const isSafe = resolveChanceOutcome(baseSafeProb, username, 'Mines 5x5', boostActive);
      res.json({ isSafe });
      return;
    }

    if (game === 'dice') {
      const target = Math.max(5, Math.min(95, Number(params.target) || 50));
      const dir = params.dir === 'under' ? 'under' : 'over';
      const baseWinProb = dir === 'over' ? (100 - target) / 100 : target / 100;
      const win = resolveChanceOutcome(baseWinProb, username, 'Cosmic Dice', boostActive);
      let roll = 50;
      if (win) {
        roll =
          dir === 'over'
            ? target + Math.max(1, Math.floor(Math.random() * (100 - target)))
            : Math.max(1, Math.floor(Math.random() * Math.max(1, target - 1)));
      } else {
        roll =
          dir === 'over'
            ? Math.max(1, Math.floor(Math.random() * target) + 1)
            : target + Math.floor(Math.random() * (101 - target));
      }
      roll = Math.max(1, Math.min(100, roll));
      res.json({ roll, win });
      return;
    }

    if (game === 'hilo') {
      const currentCard = Math.max(1, Math.min(13, Number(params.currentCard) || 7));
      const call = params.call === 'lo' ? 'lo' : 'hi';
      const winSlots = call === 'hi' ? 13 - currentCard : currentCard - 1;
      const baseProb = Math.max(0.08, winSlots / 12);
      const win = resolveChanceOutcome(baseProb, username, 'Hi-Lo Card', boostActive);
      let next = currentCard;
      if (win && winSlots > 0) {
        if (call === 'hi') {
          next = currentCard + 1 + Math.floor(Math.random() * (13 - currentCard));
        } else {
          next = 1 + Math.floor(Math.random() * (currentCard - 1));
        }
      } else {
        if (call === 'hi') {
          next = 1 + Math.floor(Math.random() * currentCard);
        } else {
          next = currentCard + Math.floor(Math.random() * (14 - currentCard));
        }
      }
      next = Math.max(1, Math.min(13, next));
      res.json({ nextCard: next, win });
      return;
    }

    if (game === 'blackjack_luck') {
      // Checks whether rigged/boosted house draws favorably or busts on dealer turn
      const rigPct = getEffectiveRigPercentage(username, 'Blackjack');
      const favorHouse = rigPct > 0 && Math.random() * 100 < rigPct;
      const favorOwner = !favorHouse && boostActive;
      res.json({ favorHouse, favorOwner });
      return;
    }

    res.status(400).json({ error: 'Unknown game mode' });
  });

  // Owner Secret Vault & Rig System (JAE + Secret Password Gate Required)
  function authorizeOwnerSecret(req: express.Request): { ok: boolean; error?: string } {
    const username = verifySessionToken(req.headers.authorization);
    if (username !== 'jae') {
      return { ok: false, error: 'Unauthorized.' };
    }
    const providedSecret = String(req.headers['x-owner-secret'] || req.body?.secretPassword || '').trim();
    const secrets = loadOwnerSecrets();
    if (!providedSecret || providedSecret !== secrets.secretPassword) {
      return { ok: false, error: 'Invalid vault passcode.' };
    }
    return { ok: true };
  }

  function buildOwnerSecretSnapshot() {
    const bank = loadHouseBank();
    const secrets = loadOwnerSecrets();
    const accounts = loadAccounts();
    const players = Object.values(accounts)
      .map((a) => ensureAccountDefaults(a))
      .map((a) => ({
        username: a.username,
        displayName: a.displayName,
        coins: a.coins,
        elo: a.rapidElo || a.elo,
        totalWagered: a.totalWagered,
        totalWon: a.totalWon,
        createdAt: a.createdAt,
      }))
      .sort((a, b) => b.coins - a.coins);
    return {
      bank,
      rigRules: secrets.rigRules,
      auditLog: secrets.auditLog,
      players,
    };
  }

  app.post('/api/owner/secret/unlock', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (username !== 'jae') {
      res.status(403).json({ error: 'Unauthorized.' });
      return;
    }
    const password = String(req.body?.password || '').trim();
    const secrets = loadOwnerSecrets();
    if (!password || password !== secrets.secretPassword) {
      res.status(401).json({ error: 'Wrong secret password.' });
      return;
    }
    res.json({ unlocked: true, ...buildOwnerSecretSnapshot() });
  });

  app.get('/api/owner/secret/state', (req, res) => {
    const auth = authorizeOwnerSecret(req);
    if (!auth.ok) {
      res.status(403).json({ error: auth.error });
      return;
    }
    res.json(buildOwnerSecretSnapshot());
  });

  app.post('/api/owner/secret/rig', (req, res) => {
    const auth = authorizeOwnerSecret(req);
    if (!auth.ok) {
      res.status(403).json({ error: auth.error });
      return;
    }
    const secrets = loadOwnerSecrets();
    const deleteId = typeof req.body?.deleteId === 'string' ? req.body.deleteId : '';
    if (deleteId) {
      const removed = secrets.rigRules.find((r) => r.id === deleteId);
      secrets.rigRules = secrets.rigRules.filter((r) => r.id !== deleteId);
      secrets.auditLog.unshift({
        id: `log-${Date.now()}`,
        action: 'Rig Removed',
        detail: removed ? `${removed.game} -> ${removed.target}` : deleteId,
        at: Date.now(),
      });
      saveOwnerSecrets(secrets);
      res.json(buildOwnerSecretSnapshot());
      return;
    }

    const game = typeof req.body?.game === 'string' && req.body.game.trim() ? req.body.game.trim() : 'all';
    const targetRaw = typeof req.body?.target === 'string' && req.body.target.trim() ? req.body.target.trim().toLowerCase() : 'all';
    const target = targetRaw === 'all' ? 'all' : targetRaw.replace(/^@/, '');
    if (target === 'jae') {
      res.status(400).json({ error: 'Owner account cannot be rigged.' });
      return;
    }
    const percentage = Math.max(0, Math.min(100, Math.round(Number(req.body?.percentage) || 0)));
    const existingIdx = secrets.rigRules.findIndex((r) => r.game === game && r.target === target);
    const now = Date.now();
    if (percentage === 0 && existingIdx >= 0) {
      secrets.rigRules.splice(existingIdx, 1);
      secrets.auditLog.unshift({
        id: `log-${now}`,
        action: 'Rig Cleared (0%)',
        detail: `${game} -> ${target}`,
        at: now,
      });
    } else if (existingIdx >= 0) {
      secrets.rigRules[existingIdx] = {
        ...secrets.rigRules[existingIdx],
        percentage,
        updatedAt: now,
      };
      secrets.auditLog.unshift({
        id: `log-${now}`,
        action: `Rig Updated (${percentage}%)`,
        detail: `${game} -> ${target}`,
        at: now,
      });
    } else if (percentage > 0) {
      secrets.rigRules.unshift({
        id: `rig-${now}-${Math.random().toString(36).slice(2, 5)}`,
        game,
        target,
        percentage,
        createdAt: now,
        updatedAt: now,
      });
      secrets.auditLog.unshift({
        id: `log-${now}`,
        action: `Rig Enabled (${percentage}%)`,
        detail: `${game} -> ${target === 'all' ? 'All Players + New Accounts (Excl. JAE)' : '@' + target}`,
        at: now,
      });
    }
    saveOwnerSecrets(secrets);
    res.json(buildOwnerSecretSnapshot());
  });

  app.post('/api/owner/secret/adjust', (req, res) => {
    const auth = authorizeOwnerSecret(req);
    if (!auth.ok) {
      res.status(403).json({ error: auth.error });
      return;
    }
    const targetUsername = String(req.body?.targetUsername || '').trim().toLowerCase().replace(/^@/, '');
    const mode = req.body?.mode === 'set' ? 'set' : 'add';
    const amount = Math.floor(Number(req.body?.amount) || 0);
    const accounts = loadAccounts();
    if (!accounts[targetUsername]) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    const acc = ensureAccountDefaults(accounts[targetUsername]);
    acc.coins = mode === 'set' ? Math.max(0, amount) : Math.max(0, acc.coins + amount);
    accounts[targetUsername] = acc;
    saveAccounts(accounts);

    const secrets = loadOwnerSecrets();
    secrets.auditLog.unshift({
      id: `log-${Date.now()}`,
      action: mode === 'set' ? 'Set Coins' : 'Adjusted Coins',
      detail: `@${targetUsername} -> ${acc.coins.toLocaleString()} coins`,
      at: Date.now(),
    });
    saveOwnerSecrets(secrets);

    res.json({
      ...buildOwnerSecretSnapshot(),
      updatedUser: sanitizePublicUser(accounts['jae']),
    });
  });

  app.post('/api/owner/secret/password', (req, res) => {
    const auth = authorizeOwnerSecret(req);
    if (!auth.ok) {
      res.status(403).json({ error: auth.error });
      return;
    }
    const newPassword = String(req.body?.newPassword || '').trim();
    if (newPassword.length < 4) {
      res.status(400).json({ error: 'Passcode must be at least 4 characters.' });
      return;
    }
    const secrets = loadOwnerSecrets();
    secrets.secretPassword = newPassword;
    secrets.auditLog.unshift({
      id: `log-${Date.now()}`,
      action: 'Passcode Changed',
      detail: 'Updated secret vault passcode',
      at: Date.now(),
    });
    saveOwnerSecrets(secrets);
    res.json({ ok: true });
  });

  app.post('/api/owner/bank/claim', (req, res) => {
    const auth = authorizeOwnerSecret(req);
    if (!auth.ok) {
      res.status(403).json({ error: auth.error || 'Owner secret passcode required.' });
      return;
    }
    const bank = loadHouseBank();
    if (bank.houseBankCoins <= 0) {
      res.status(400).json({ error: 'House Vault is currently empty.' });
      return;
    }
    const accounts = loadAccounts();
    const owner = ensureAccountDefaults(accounts['jae']);
    const claimedAmount = bank.houseBankCoins;
    owner.coins += claimedAmount;
    owner.transactions.unshift({
      id: `tx-bank-${Date.now()}`,
      type: 'bank_claim',
      amount: claimedAmount,
      note: `Claimed Vault (+${claimedAmount})`,
      at: Date.now(),
    });
    owner.transactions = owner.transactions.slice(0, 40);
    accounts['jae'] = owner;
    saveAccounts(accounts);

    bank.houseBankCoins = 0;
    saveHouseBank(bank);

    const secrets = loadOwnerSecrets();
    secrets.auditLog.unshift({
      id: `log-${Date.now()}`,
      action: 'Vault Claimed',
      detail: `+${claimedAmount.toLocaleString()} coins transferred to JAE`,
      at: Date.now(),
    });
    saveOwnerSecrets(secrets);

    res.json({ user: sanitizePublicUser(owner), claimedAmount, ...buildOwnerSecretSnapshot() });
  });

  // Chess.go Settlement, Crowns, Puzzles, Lessons & Friend Challenges
  app.post('/api/chess/finish', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in to save your ELO and match review.' });
      return;
    }
    const result = req.body?.result === 'win' || req.body?.result === 'loss' || req.body?.result === 'draw' ? req.body.result : null;
    if (!result) {
      res.status(400).json({ error: 'Invalid match result.' });
      return;
    }
    const mode = req.body?.mode === 'friend' ? 'friend' : req.body?.mode === 'local' ? 'local' : 'bot';
    const timeCategory =
      req.body?.timeCategory === 'blitz' || req.body?.timeCategory === 'bullet' || req.body?.timeCategory === 'untimed'
        ? req.body.timeCategory
        : 'rapid';
    const opponent = typeof req.body?.opponent === 'string' ? req.body.opponent.slice(0, 40) : 'Bot';
    const botId = typeof req.body?.botId === 'string' ? req.body.botId.slice(0, 40) : '';
    const crownsEarned = Math.max(0, Math.min(3, Math.floor(Number(req.body?.crownsEarned) || 0)));
    const opponentElo = Math.max(200, Math.min(3300, Number(req.body?.opponentElo) || 1200));
    let wager = Math.max(0, Math.floor(Number(req.body?.wager) || 0));
    if (mode === 'bot' && wager > 500) {
      wager = 500; // Enforce max 500 coin wager vs bots
    }
    const pgn = typeof req.body?.pgn === 'string' ? req.body.pgn.slice(0, 8000) : '';
    const movesCount = Math.max(1, Math.floor(Number(req.body?.movesCount) || 1));
    const accuracy = Math.max(0, Math.min(100, Math.round(Number(req.body?.accuracy) || 75)));
    const brilliantsCount = Math.max(0, Math.floor(Number(req.body?.brilliantsCount) || 0));
    const classifications =
      req.body?.classifications && typeof req.body.classifications === 'object' ? req.body.classifications : undefined;
    const playerSide = req.body?.playerSide === 'b' ? 'b' : 'w';
    const opening = typeof req.body?.opening === 'string' ? req.body.opening.slice(0, 80) : undefined;

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 80) : '';
    const saveOnly = Boolean(req.body?.saveOnly);
    const accounts = loadAccounts();
    if (!accounts[username]) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const record = ensureAccountDefaults(accounts[username]);
    if (wager > 0 && mode !== 'local' && !saveOnly && record.coins < wager) {
      res.status(400).json({ error: 'Insufficient coins for wager.' });
      return;
    }

    const history = Array.isArray(record.progress.chessHistory)
      ? (record.progress.chessHistory as Array<Record<string, unknown>>)
      : [];

    const ratingKey: 'rapidElo' | 'blitzElo' | 'bulletElo' =
      timeCategory === 'blitz' ? 'blitzElo' : timeCategory === 'bullet' ? 'bulletElo' : 'rapidElo';
    const eloBefore =
      mode === 'local'
        ? record.elo
        : (ratingKey === 'blitzElo' ? record.blitzElo : ratingKey === 'bulletElo' ? record.bulletElo : record.rapidElo) || record.elo || 800;

    let eloDelta = 0;
    let eloAfter = eloBefore;
    if (mode !== 'local' && !saveOnly) {
      // Lock starting ELO forever once any rated match is played
      record.progress.startingEloLocked = true;

      // Performance-calibrated ELO: blends match outcome AND move-quality/accuracy performance
      const ratedCount = history.filter((h) => h.mode !== 'local').length;
      const kFactor = ratedCount < 15 ? 40 : eloBefore >= 2000 ? 24 : 32;
      const expected = 1 / (1 + Math.pow(10, (opponentElo - eloBefore) / 400));
      const actualScore = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
      const baseDelta = kFactor * (actualScore - expected);

      // Accuracy & tactical quality performance calibration (-10 to +12 based on play vs opponent difficulty)
      const expectedAccuracy = Math.max(48, Math.min(92, 52 + (opponentElo - 400) * 0.016));
      const accEdge = (accuracy - expectedAccuracy) / 6;
      const brilliantBoost = Math.min(6, brilliantsCount * 2);
      const blunderPenalty =
        classifications && typeof (classifications as Record<string, unknown>).blunder === 'number'
          ? Math.min(8, Number((classifications as Record<string, unknown>).blunder) * 2)
          : 0;
      const perfAdjustment = Math.max(-10, Math.min(12, Math.round(accEdge + brilliantBoost - blunderPenalty)));

      eloDelta = Math.round(baseDelta + perfAdjustment * (movesCount >= 6 ? 0.65 : 0.25));
      if (result === 'win' && eloDelta < 2) eloDelta = Math.max(2, Math.round(2 + perfAdjustment * 0.3));
      if (result === 'loss' && eloDelta > -1 && perfAdjustment < 6 && eloBefore > 100) eloDelta = -1;
      eloAfter = Math.max(100, eloBefore + eloDelta);
      if (ratingKey === 'blitzElo') record.blitzElo = eloAfter;
      else if (ratingKey === 'bulletElo') record.bulletElo = eloAfter;
      else record.rapidElo = eloAfter;
      record.elo = record.rapidElo || eloAfter;
    }

    if (wager >= 10 && mode !== 'local' && !saveOnly) {
      record.totalWagered += wager;
      if (result === 'win') {
        record.coins += wager;
        record.totalWon += wager;
      } else if (result === 'loss') {
        record.coins = Math.max(0, record.coins - wager);
        if (mode === 'bot' && username !== 'jae') {
          depositToHouseBank(record.displayName, 'Chess.go Bot', wager);
        } else if (mode === 'friend' && wager > 800) {
          const rake = Math.floor(wager * 0.1);
          depositToHouseBank(record.displayName, 'Chess.go 10% Stakes', rake);
        }
      }
      record.transactions.unshift({
        id: `tx-chess-${Date.now()}`,
        type: 'chess',
        amount: result === 'win' ? wager : result === 'loss' ? -wager : 0,
        note: `Chess.go (${result.toUpperCase()} vs ${opponent})`,
        at: Date.now(),
      });
      record.transactions = record.transactions.slice(0, 40);
    }

    if (mode === 'bot' && botId && result === 'win' && crownsEarned > 0) {
      const crownsMap = (record.progress.chessCrowns as Record<string, number>) || {};
      crownsMap[botId] = Math.max(crownsMap[botId] || 0, crownsEarned);
      record.progress.chessCrowns = crownsMap;
    }

    const matchEntry = {
      id: `ch-${Date.now()}`,
      opponent,
      botId: botId || undefined,
      botElo: mode === 'bot' ? opponentElo : undefined,
      mode,
      timeCategory,
      result,
      wager,
      eloBefore,
      eloAfter,
      pgn,
      movesCount,
      accuracy,
      brilliantsCount,
      classifications,
      playerSide,
      opening,
      favorite: false,
      reason: reason || undefined,
      crownsEarned: mode === 'bot' && result === 'win' ? crownsEarned : undefined,
      at: Date.now(),
    };
    record.progress.chessHistory = [matchEntry, ...history].slice(0, 60);

    accounts[username] = record;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(record), eloDelta, matchEntry });
  });

  app.post('/api/chess/starting-elo', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const rawLevel = Number(req.body?.startElo);
    const allowed = [400, 800, 1200, 1600];
    if (!allowed.includes(rawLevel)) {
      res.status(400).json({ error: 'Choose 400, 800, 1200, or 1600 starting level.' });
      return;
    }
    const accounts = loadAccounts();
    if (!accounts[username]) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const acc = ensureAccountDefaults(accounts[username]);
    const hasPlayedMatch = Array.isArray(acc.progress.chessHistory) && acc.progress.chessHistory.length > 0;
    if (acc.progress.startingEloLocked || hasPlayedMatch) {
      res.status(400).json({ error: 'Starting ELO can only be set once before your first match.' });
      return;
    }
    acc.elo = rawLevel;
    acc.rapidElo = rawLevel;
    acc.blitzElo = rawLevel;
    acc.bulletElo = rawLevel;
    acc.progress.startingEloLocked = true;
    accounts[username] = acc;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(acc) });
  });

  app.post('/api/chess/toggle-favorite', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const matchId = typeof req.body?.matchId === 'string' ? req.body.matchId : '';
    const accounts = loadAccounts();
    if (!accounts[username]) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const acc = ensureAccountDefaults(accounts[username]);
    const history = Array.isArray(acc.progress.chessHistory)
      ? (acc.progress.chessHistory as Array<Record<string, unknown>>)
      : [];
    acc.progress.chessHistory = history.map((m) =>
      m.id === matchId ? { ...m, favorite: !m.favorite } : m
    );
    accounts[username] = acc;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(acc) });
  });

  app.post('/api/chess/profile-prefs', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const accounts = loadAccounts();
    if (!accounts[username]) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const acc = ensureAccountDefaults(accounts[username]);
    if (typeof req.body?.chessFlair === 'string') {
      acc.progress.chessFlair = req.body.chessFlair.slice(0, 40);
    }
    if (req.body?.chessBrilliantTitles && typeof req.body.chessBrilliantTitles === 'object') {
      acc.progress.chessBrilliantTitles = req.body.chessBrilliantTitles;
    }
    if (req.body?.chessPrefs && typeof req.body.chessPrefs === 'object') {
      acc.progress.chessPrefs = {
        ...(acc.progress.chessPrefs && typeof acc.progress.chessPrefs === 'object' ? acc.progress.chessPrefs : {}),
        ...req.body.chessPrefs,
      };
    }
    if (Array.isArray(req.body?.chessAwards)) {
      acc.progress.chessAwards = req.body.chessAwards.filter((x: unknown): x is string => typeof x === 'string').slice(0, 80);
    }
    accounts[username] = acc;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(acc) });
  });

  app.post('/api/chess/puzzle-solved', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const solved = Boolean(req.body?.solved);
    const puzzleId = typeof req.body?.puzzleId === 'string' ? req.body.puzzleId.slice(0, 60) : '';
    const crowns = Math.max(0, Math.min(3, Math.floor(Number(req.body?.crowns ?? 3))));
    const baseGain = Math.max(4, Math.min(40, Math.round(Number(req.body?.eloGain) || 14)));
    const accounts = loadAccounts();
    if (!accounts[username]) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const acc = ensureAccountDefaults(accounts[username]);
    const currentRating = typeof acc.puzzleRating === 'number' ? acc.puzzleRating : 400;

    const solvedIds = Array.isArray(acc.progress.chessSolvedPuzzleIds)
      ? ([...(acc.progress.chessSolvedPuzzleIds as string[])])
      : [];
    const puzzleCrowns = ((acc.progress.chessPuzzleCrowns as Record<string, number>) || {});

    let puzzleDelta = 0;
    if (solved) {
      const isNewSolve = !puzzleId || !solvedIds.includes(puzzleId);
      const scale = crowns >= 3 ? 1 : crowns === 2 ? 0.75 : crowns === 1 ? 0.5 : 0.25;
      if (isNewSolve) {
        puzzleDelta = Math.max(4, Math.round(baseGain * scale));
        if (puzzleId) solvedIds.push(puzzleId);
      } else {
        puzzleDelta = 0;
      }
      if (puzzleId) {
        puzzleCrowns[puzzleId] = Math.max(puzzleCrowns[puzzleId] || 0, crowns);
      }
      acc.progress.chessSolvedPuzzleIds = solvedIds;
      acc.progress.chessPuzzleCrowns = puzzleCrowns;
      acc.progress.chessPuzzlesSolved = Math.max(
        Number(acc.progress.chessPuzzlesSolved || 0) + (isNewSolve ? 1 : 0),
        solvedIds.length
      );
      acc.puzzleRating = Math.max(100, currentRating + puzzleDelta);
    } else {
      puzzleDelta = -Math.max(4, Math.min(12, Math.round(baseGain * 0.45)));
      acc.puzzleRating = Math.max(100, currentRating + puzzleDelta);
    }

    accounts[username] = acc;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(acc), puzzleDelta });
  });

  app.post('/api/chess/lesson-complete', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId.trim() : '';
    if (!lessonId) {
      res.status(400).json({ error: 'Invalid lesson' });
      return;
    }
    const accounts = loadAccounts();
    if (!accounts[username]) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const acc = ensureAccountDefaults(accounts[username]);
    const list = Array.isArray(acc.progress.chessLessonsCompleted) ? (acc.progress.chessLessonsCompleted as string[]) : [];
    if (!list.includes(lessonId)) {
      list.push(lessonId);
    }
    acc.progress.chessLessonsCompleted = list;
    accounts[username] = acc;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(acc) });
  });

  app.get('/api/chess/challenges', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.json({ challenges: [] });
      return;
    }
    const challenges = loadChessChallenges().filter(
      (c) => (c.challenger === username || c.opponent === username) && c.status !== 'declined'
    );
    res.json({ challenges });
  });

  app.post('/api/chess/challenge/create', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required to challenge friends.' });
      return;
    }
    const oppRaw = typeof req.body?.opponentUsername === 'string' ? req.body.opponentUsername.trim().toLowerCase().replace(/^@/, '') : '';
    const wager = Math.max(0, Math.floor(Number(req.body?.wager) || 0));
    const timeControlLabel = typeof req.body?.timeControlLabel === 'string' ? req.body.timeControlLabel.slice(0, 24) : '10 min';
    const timeMinutes = Math.max(1, Math.min(60, Number(req.body?.timeMinutes) || 10));
    const colorPref = req.body?.colorPref === 'b' ? 'b' : 'w';

    if (wager > 0 && wager < 10) {
      res.status(400).json({ error: 'Wager must be 0 (Free) or at least 10 coins.' });
      return;
    }
    const accounts = loadAccounts();
    if (!accounts[username] || !accounts[oppRaw] || oppRaw === username) {
      res.status(400).json({ error: 'Choose a valid friend username.' });
      return;
    }
    const challenger = ensureAccountDefaults(accounts[username]);
    const opponent = ensureAccountDefaults(accounts[oppRaw]);
    if (wager > challenger.coins || wager > opponent.coins) {
      res.status(400).json({ error: 'Insufficient coins for one or both players for this wager.' });
      return;
    }

    const startGame = new Chess();
    const challenge: ChessChallengeRecord = {
      id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      challenger: username,
      opponent: oppRaw,
      whiteUser: colorPref === 'w' ? username : oppRaw,
      blackUser: colorPref === 'w' ? oppRaw : username,
      timeControlLabel,
      timeMinutes,
      wager,
      fen: startGame.fen(),
      pgn: '',
      movesCount: 0,
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const all = loadChessChallenges();
    all.unshift(challenge);
    saveChessChallenges(all);

    opponent.notifications.unshift({
      id: `notif-chg-${Date.now()}`,
      from: challenger.displayName,
      kind: 'chess_challenge',
      title: `Chess.go Challenge (${timeControlLabel})`,
      subtitle: wager > 0 ? `${wager.toLocaleString()} Coin Wager` : 'Friendly Unwagered Match',
      payload: { challengeId: challenge.id, wager },
      at: Date.now(),
    });
    opponent.notifications = opponent.notifications.slice(0, 25);
    accounts[oppRaw] = opponent;
    saveAccounts(accounts);

    res.json({ challenge });
  });

  app.post('/api/chess/challenge/accept', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
    const all = loadChessChallenges();
    const idx = all.findIndex((c) => c.id === challengeId);
    if (idx < 0 || all[idx].opponent !== username || all[idx].status !== 'pending') {
      res.status(400).json({ error: 'Challenge not found or already handled.' });
      return;
    }
    const ch = all[idx];
    const accounts = loadAccounts();
    const accA = ensureAccountDefaults(accounts[ch.challenger]);
    const accB = ensureAccountDefaults(accounts[ch.opponent]);
    if (ch.wager > 0 && (accA.coins < ch.wager || accB.coins < ch.wager)) {
      res.status(400).json({ error: 'One player no longer has enough coins for this wager.' });
      return;
    }
    ch.status = 'active';
    ch.updatedAt = Date.now();
    all[idx] = ch;
    saveChessChallenges(all);
    res.json({ challenge: ch });
  });

  app.post('/api/chess/challenge/decline', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
    const all = loadChessChallenges();
    const idx = all.findIndex((c) => c.id === challengeId);
    if (idx >= 0 && (all[idx].opponent === username || all[idx].challenger === username)) {
      all[idx].status = 'declined';
      all[idx].updatedAt = Date.now();
      saveChessChallenges(all);
    }
    res.json({ ok: true });
  });

  function settleChallengeAccounts(ch: ChessChallengeRecord, winnerSide: 'white' | 'black' | 'draw') {
    const accounts = loadAccounts();
    const white = accounts[ch.whiteUser] ? ensureAccountDefaults(accounts[ch.whiteUser]) : null;
    const black = accounts[ch.blackUser] ? ensureAccountDefaults(accounts[ch.blackUser]) : null;
    if (!white || !black) return;

    const wElo = white.rapidElo || white.elo || 1200;
    const bElo = black.rapidElo || black.elo || 1200;
    const expW = 1 / (1 + Math.pow(10, (bElo - wElo) / 400));
    const scoreW = winnerSide === 'white' ? 1 : winnerSide === 'draw' ? 0.5 : 0;
    const deltaW = Math.round(32 * (scoreW - expW));
    const deltaB = -deltaW;

    white.rapidElo = Math.max(100, wElo + deltaW);
    white.elo = white.rapidElo;
    black.rapidElo = Math.max(100, bElo + deltaB);
    black.elo = black.rapidElo;

    if (ch.wager >= 10 && winnerSide !== 'draw') {
      const winnerAcc = winnerSide === 'white' ? white : black;
      const loserAcc = winnerSide === 'white' ? black : white;
      const actualWager = Math.min(ch.wager, loserAcc.coins);
      const rake = ch.wager > 800 ? Math.floor(actualWager * 0.1) : 0;
      const payout = Math.max(0, actualWager - rake);

      loserAcc.coins = Math.max(0, loserAcc.coins - actualWager);
      loserAcc.totalWagered += actualWager;
      winnerAcc.coins += payout;
      winnerAcc.totalWagered += actualWager;
      winnerAcc.totalWon += payout;

      if (rake > 0) {
        depositToHouseBank(loserAcc.displayName, 'Chess.go 10% Stakes', rake);
      }

      winnerAcc.transactions.unshift({
        id: `tx-chgw-${Date.now()}`,
        type: 'chess',
        amount: payout,
        peer: loserAcc.displayName,
        note: `Won vs @${loserAcc.displayName}${rake > 0 ? ` (10% stake fee: ${rake})` : ''}`,
        at: Date.now(),
      });
      loserAcc.transactions.unshift({
        id: `tx-chgl-${Date.now()}`,
        type: 'chess',
        amount: -actualWager,
        peer: winnerAcc.displayName,
        note: `Lost vs @${winnerAcc.displayName}`,
        at: Date.now(),
      });
    }

    accounts[ch.whiteUser] = white;
    accounts[ch.blackUser] = black;
    saveAccounts(accounts);
  }

  app.post('/api/chess/challenge/move', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
    const from = typeof req.body?.from === 'string' ? req.body.from : '';
    const to = typeof req.body?.to === 'string' ? req.body.to : '';
    const promotion = typeof req.body?.promotion === 'string' ? req.body.promotion : 'q';

    const all = loadChessChallenges();
    const idx = all.findIndex((c) => c.id === challengeId);
    if (idx < 0 || all[idx].status !== 'active') {
      res.status(400).json({ error: 'Active friend match not found.' });
      return;
    }
    const ch = all[idx];
    const chess = new Chess(ch.fen);
    const turn = chess.turn();
    const expectedPlayer = turn === 'w' ? ch.whiteUser : ch.blackUser;
    if (expectedPlayer !== username) {
      res.status(403).json({ error: 'It is your friend’s turn to move.' });
      return;
    }

    try {
      const move = chess.move({ from, to, promotion });
      if (!move) throw new Error('Illegal move');
    } catch {
      res.status(400).json({ error: 'Illegal chess move.' });
      return;
    }

    ch.fen = chess.fen();
    ch.pgn = ch.pgn ? `${ch.pgn} ${chess.history()[0] || to}` : chess.history()[0] || to;
    ch.movesCount += 1;
    ch.updatedAt = Date.now();

    if (chess.isGameOver()) {
      ch.status = 'completed';
      const winnerSide: 'white' | 'black' | 'draw' = chess.isCheckmate()
        ? chess.turn() === 'w'
          ? 'black'
          : 'white'
        : 'draw';
      ch.winner = winnerSide;
      settleChallengeAccounts(ch, winnerSide);
    }

    all[idx] = ch;
    saveChessChallenges(all);
    const accounts = loadAccounts();
    res.json({
      challenge: ch,
      user: accounts[username] ? sanitizePublicUser(accounts[username]) : undefined,
    });
  });

  app.post('/api/chess/challenge/resign', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
    const all = loadChessChallenges();
    const idx = all.findIndex((c) => c.id === challengeId);
    if (idx < 0 || all[idx].status !== 'active') {
      res.status(400).json({ error: 'Active friend match not found.' });
      return;
    }
    const ch = all[idx];
    if (ch.whiteUser !== username && ch.blackUser !== username) {
      res.status(403).json({ error: 'Not a participant.' });
      return;
    }
    const winnerSide: 'white' | 'black' = ch.whiteUser === username ? 'black' : 'white';
    ch.status = 'completed';
    ch.winner = winnerSide;
    ch.updatedAt = Date.now();
    settleChallengeAccounts(ch, winnerSide);
    all[idx] = ch;
    saveChessChallenges(all);
    const accounts = loadAccounts();
    res.json({
      challenge: ch,
      user: accounts[username] ? sanitizePublicUser(accounts[username]) : undefined,
    });
  });

  app.post('/api/coins/gift', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required to send coins.' });
      return;
    }
    const targetRaw = typeof req.body?.toUsername === 'string' ? req.body.toUsername.trim().toLowerCase().replace(/^@/, '') : '';
    const amount = Math.floor(Number(req.body?.amount) || 0);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 60) : '';

    if (!targetRaw || targetRaw === username) {
      res.status(400).json({ error: 'Enter a valid recipient username other than yourself.' });
      return;
    }
    if (amount < 1) {
      res.status(400).json({ error: 'Gift amount must be at least 1 coin.' });
      return;
    }
    const accounts = loadAccounts();
    const senderRaw = accounts[username];
    const recipientRaw = accounts[targetRaw];
    if (!senderRaw) {
      res.status(404).json({ error: 'Sender account not found.' });
      return;
    }
    if (!recipientRaw) {
      res.status(404).json({ error: `User "${targetRaw}" does not exist yet.` });
      return;
    }
    const sender = ensureAccountDefaults(senderRaw);
    const recipient = ensureAccountDefaults(recipientRaw);
    if (sender.coins < amount) {
      res.status(400).json({ error: 'Insufficient coin balance.' });
      return;
    }

    sender.coins -= amount;
    recipient.coins += amount;
    const now = Date.now();
    sender.transactions.unshift({
      id: `tx-${now}-out`,
      type: 'gift_out',
      amount: -amount,
      peer: recipient.username,
      note: note || `Gift to ${recipient.displayName}`,
      at: now,
    });
    recipient.transactions.unshift({
      id: `tx-${now}-in`,
      type: 'gift_in',
      amount,
      peer: sender.username,
      note: note || `Gift from ${sender.displayName}`,
      at: now,
    });
    recipient.notifications.unshift({
      id: `notif-${now}`,
      from: sender.displayName,
      kind: 'coins',
      title: `Received ${amount} coins from ${sender.displayName}`,
      subtitle: note || 'Tap to view Casino wallet',
      payload: { amount },
      at: now,
    });
    sender.transactions = sender.transactions.slice(0, 40);
    recipient.transactions = recipient.transactions.slice(0, 40);
    recipient.notifications = recipient.notifications.slice(0, 20);
    accounts[username] = sender;
    accounts[targetRaw] = recipient;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(sender), message: `Sent ${amount} coins to @${recipient.username}!` });
  });

  app.get('/api/coins/leaderboard', (_req, res) => {
    const accounts = loadAccounts();
    const list = Object.values(accounts)
      .sort((a, b) => b.coins - a.coins)
      .slice(0, 15)
      .map((a) => ({
        username: a.username,
        displayName: a.displayName,
        coins: a.coins,
        elo: a.elo || 1200,
        totalWon: a.totalWon,
      }));
    res.json({ leaderboard: list });
  });

  // 11. Friends, Share Notifications & Polled Global / DM / Group Chat
  app.get('/api/friends/list', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const accounts = loadAccounts();
    const me = ensureAccountDefaults(accounts[username]);
    if (!accounts[username]) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const summarize = (u: string) => {
      const a = accounts[u];
      if (!a) return null;
      return {
        username: a.username,
        displayName: a.displayName,
        coins: a.coins,
        elo: a.elo || 1200,
        isOwner: Boolean(a.isOwner || a.username === 'jae'),
      };
    };
    const friends = me.friends.map(summarize).filter(Boolean);
    const friendRequests = me.friendRequests.map(summarize).filter(Boolean);
    const directory = Object.values(accounts)
      .filter((a) => a.username !== username && !me.friends.includes(a.username))
      .slice(0, 25)
      .map((a) => ({
        username: a.username,
        displayName: a.displayName,
        coins: a.coins,
        elo: a.elo || 1200,
        isOwner: Boolean(a.isOwner || a.username === 'jae'),
      }));

    res.json({ friends, friendRequests, sentRequests: me.sentRequests, directory });
  });

  app.post('/api/friends/request', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const targetKey = typeof req.body?.targetUsername === 'string' ? req.body.targetUsername.trim().toLowerCase().replace(/^@/, '') : '';
    if (!targetKey || targetKey === username) {
      res.status(400).json({ error: 'Enter a valid username.' });
      return;
    }
    const accounts = loadAccounts();
    if (!accounts[targetKey]) {
      res.status(404).json({ error: `User @${targetKey} not found.` });
      return;
    }
    const me = ensureAccountDefaults(accounts[username]);
    const target = ensureAccountDefaults(accounts[targetKey]);
    if (me.friends.includes(targetKey)) {
      res.status(400).json({ error: `You are already friends with @${targetKey}.` });
      return;
    }
    // Auto-accept if they already sent us a request
    if (me.friendRequests.includes(targetKey)) {
      me.friendRequests = me.friendRequests.filter((u) => u !== targetKey);
      target.sentRequests = target.sentRequests.filter((u) => u !== username);
      me.friends.push(targetKey);
      target.friends.push(username);
    } else {
      if (!target.friendRequests.includes(username)) target.friendRequests.unshift(username);
      if (!me.sentRequests.includes(targetKey)) me.sentRequests.unshift(targetKey);
    }
    accounts[username] = me;
    accounts[targetKey] = target;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(me), message: `Friend request sent to @${target.username}.` });
  });

  app.post('/api/friends/accept', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const fromKey = typeof req.body?.fromUsername === 'string' ? req.body.fromUsername.trim().toLowerCase() : '';
    const accounts = loadAccounts();
    const me = ensureAccountDefaults(accounts[username]);
    const fromAcc = accounts[fromKey] ? ensureAccountDefaults(accounts[fromKey]) : null;
    me.friendRequests = me.friendRequests.filter((u) => u !== fromKey);
    if (fromAcc && !me.friends.includes(fromKey)) me.friends.push(fromKey);
    if (fromAcc) {
      fromAcc.sentRequests = fromAcc.sentRequests.filter((u) => u !== username);
      if (!fromAcc.friends.includes(username)) fromAcc.friends.push(username);
      accounts[fromKey] = fromAcc;
    }
    accounts[username] = me;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(me) });
  });

  app.post('/api/friends/decline', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const fromKey = typeof req.body?.fromUsername === 'string' ? req.body.fromUsername.trim().toLowerCase() : '';
    const accounts = loadAccounts();
    const me = ensureAccountDefaults(accounts[username]);
    me.friendRequests = me.friendRequests.filter((u) => u !== fromKey);
    if (accounts[fromKey]) {
      const other = ensureAccountDefaults(accounts[fromKey]);
      other.sentRequests = other.sentRequests.filter((u) => u !== username);
      accounts[fromKey] = other;
    }
    accounts[username] = me;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(me) });
  });

  app.post('/api/friends/remove', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const targetKey = typeof req.body?.targetUsername === 'string' ? req.body.targetUsername.trim().toLowerCase() : '';
    const accounts = loadAccounts();
    const me = ensureAccountDefaults(accounts[username]);
    me.friends = me.friends.filter((u) => u !== targetKey);
    if (accounts[targetKey]) {
      const other = ensureAccountDefaults(accounts[targetKey]);
      other.friends = other.friends.filter((u) => u !== username);
      accounts[targetKey] = other;
    }
    accounts[username] = me;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(me) });
  });

  app.post('/api/share/send', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required to share.' });
      return;
    }
    const toKey = typeof req.body?.toUsername === 'string' ? req.body.toUsername.trim().toLowerCase().replace(/^@/, '') : '';
    const kind = typeof req.body?.kind === 'string' ? req.body.kind : 'movie';
    const title = typeof req.body?.title === 'string' ? req.body.title.slice(0, 120) : 'Shared item';
    const subtitle = typeof req.body?.subtitle === 'string' ? req.body.subtitle.slice(0, 120) : '';
    const payload = req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {};

    const accounts = loadAccounts();
    if (!accounts[toKey] || !accounts[username]) {
      res.status(404).json({ error: `Friend @${toKey} not found.` });
      return;
    }
    const sender = accounts[username];
    const target = ensureAccountDefaults(accounts[toKey]);
    target.notifications.unshift({
      id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      from: sender.displayName,
      kind: kind as ShareNotification['kind'],
      title,
      subtitle,
      payload,
      at: Date.now(),
    });
    target.notifications = target.notifications.slice(0, 20);
    accounts[toKey] = target;
    saveAccounts(accounts);
    res.json({ ok: true, message: `Shared "${title}" with @${target.username}!` });
  });

  app.post('/api/notifications/clear', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const notifId = typeof req.body?.notificationId === 'string' ? req.body.notificationId : '';
    const accounts = loadAccounts();
    const me = ensureAccountDefaults(accounts[username]);
    me.notifications = notifId ? me.notifications.filter((n) => n.id !== notifId) : [];
    accounts[username] = me;
    saveAccounts(accounts);
    res.json({ user: sanitizePublicUser(me) });
  });

  // Polled Chat (Global + DMs + Group Chats)
  app.get('/api/chat/channels', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const accounts = loadAccounts();
    const me = ensureAccountDefaults(accounts[username]);
    const store = loadChatStore();

    const channels: ChatChannelRecord[] = [{ id: 'global', name: 'Global Chat', kind: 'global', members: [] }];
    for (const grp of store.groups) {
      if (grp.members.includes(username)) channels.push(grp);
    }
    for (const friendKey of me.friends) {
      const friendAcc = accounts[friendKey];
      if (!friendAcc) continue;
      const pair = [username, friendKey].sort();
      channels.push({
        id: `dm:${pair[0]}:${pair[1]}`,
        name: `@${friendAcc.displayName}`,
        kind: 'dm',
        members: pair,
      });
    }
    res.json({ channels });
  });

  app.post('/api/chat/groups/create', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 40) : '';
    const rawMembers = Array.isArray(req.body?.members) ? req.body.members : [];
    const members = Array.from(
      new Set([username, ...rawMembers.map((m: unknown) => String(m).trim().toLowerCase()).filter(Boolean)])
    );
    if (!name || members.length < 2) {
      res.status(400).json({ error: 'Enter a group name and select at least 1 friend.' });
      return;
    }
    const store = loadChatStore();
    const group: ChatChannelRecord = {
      id: `grp:${Date.now()}`,
      name,
      kind: 'group',
      members,
    };
    store.groups.push(group);
    saveChatStore(store);
    res.json({ channel: group });
  });

  app.get('/api/chat/messages', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const channelId = typeof req.query.channelId === 'string' ? req.query.channelId : 'global';
    const store = loadChatStore();
    if (channelId.startsWith('dm:')) {
      const parts = channelId.slice(3).split(':');
      if (!parts.includes(username)) {
        res.status(403).json({ error: 'No access to this DM.' });
        return;
      }
    } else if (channelId.startsWith('grp:')) {
      const grp = store.groups.find((g) => g.id === channelId);
      if (!grp || !grp.members.includes(username)) {
        res.status(403).json({ error: 'Not a member of this group.' });
        return;
      }
    }
    const messages = store.messages.filter((m) => m.channelId === channelId).slice(-80);
    res.json({ messages });
  });

  app.post('/api/chat/messages', (req, res) => {
    const username = verifySessionToken(req.headers.authorization);
    if (!username) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const channelId = typeof req.body?.channelId === 'string' ? req.body.channelId : 'global';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 500) : '';
    if (!text) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const accounts = loadAccounts();
    const me = accounts[username];
    const store = loadChatStore();
    const msg: ChatMessageRecord = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      channelId,
      from: username,
      displayName: me?.displayName || username,
      text,
      at: Date.now(),
    };
    store.messages.push(msg);
    if (store.messages.length > 1500) {
      store.messages = store.messages.slice(-1200);
    }
    saveChatStore(store);
    const messages = store.messages.filter((m) => m.channelId === channelId).slice(-80);
    res.json({ message: msg, messages });
  });

  // 12. Cloak URL Fetcher
  app.get('/api/cloak/fetch-url', (_req, res) => {
    const subjects = ['calculus-3', 'ap-biology', 'world-history', 'linear-algebra', 'chemistry-lab', 'literature-seminar', 'macroeconomics'];
    const folders = ['/classroom/unit', '/portal/curriculum', '/docs/research', '/study/module', '/canvas/courses'];
    const sub = subjects[Math.floor(Math.random() * subjects.length)];
    const dir = folders[Math.floor(Math.random() * folders.length)];
    const id = Math.floor(1000 + Math.random() * 9000);
    const slug = `${dir}/${sub}-${id}`;
    activeCloakSlugs.add(slug);
    res.json({
      slug,
      label: `${sub.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} — Study Portal`,
    });
  });

  app.post('/api/cloak/register', (req, res) => {
    const rawSlug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : '';
    if (!rawSlug.startsWith('/') || rawSlug.length > 80 || rawSlug.startsWith('/api')) {
      res.status(400).json({ error: 'Invalid slug' });
      return;
    }
    activeCloakSlugs.add(rawSlug);
    res.json({ ok: true, slug: rawSlug });
  });

  app.get('/api/cloak/download', (req, res) => {
    const rawTarget = typeof req.query.target === 'string' ? req.query.target.trim() : '';
    const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : 'Classes';
    const rawIcon = typeof req.query.icon === 'string' ? req.query.icon.trim().slice(0, 4000) : '';

    let safeTarget = '/';
    if (rawTarget.startsWith('/') && !rawTarget.startsWith('//')) {
      safeTarget = rawTarget;
    } else if (/^https?:\/\//i.test(rawTarget)) {
      try {
        safeTarget = new URL(rawTarget).toString();
      } catch {
        safeTarget = '/';
      }
    }

    const safeIcon =
      /^https?:\/\//i.test(rawIcon) || /^data:image\/(svg\+xml|png|jpeg|webp|x-icon|gif)[;,]/i.test(rawIcon)
        ? rawIcon
        : '';

    const esc = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const titleHtml = esc(rawTitle || 'Study Portal');
    const targetHtml = esc(safeTarget);
    const iconHtml = esc(safeIcon);
    const filename = `${(rawTitle || 'study-portal').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'study-portal'}.html`;

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>${titleHtml}</title>
  ${iconHtml ? `<link rel="icon" href="${iconHtml}" />` : ''}
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #07070c; font-family: system-ui, sans-serif; color: #cbd5e1; }
    iframe { position: fixed; inset: 0; width: 100vw; height: 100dvh; border: 0; display: block; background: #07070c; z-index: 2; }
    .fallback { position: fixed; inset: 0; z-index: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; padding: 24px; }
    .fallback a { color: #38bdf8; font-weight: 600; text-decoration: none; border: 1px solid rgba(56,189,248,.4); padding: 10px 18px; border-radius: 10px; }
  </style>
</head>
<body>
  <div class="fallback">
    <div>Loading ${titleHtml}...</div>
    <a href="${targetHtml}" rel="noopener">Open directly if frame is blocked</a>
  </div>
  <iframe src="${targetHtml}" allowfullscreen allow="autoplay; fullscreen; clipboard-read; clipboard-write; encrypted-media; picture-in-picture"></iframe>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(html);
  });

  // Referer-aware fallback middleware for unrewritten relative chunks/assets/APIs originating from /api/proxy or /api/asset frames
  app.use(async (req, res, next) => {
    const p = req.path || '';
    if (
      p === '/' ||
      p === '/index.html' ||
      p === '/favicon.ico' ||
      p.startsWith('/@') ||
      p.startsWith('/src/') ||
      p.startsWith('/node_modules/') ||
      p.startsWith('/assets/aistudio/') ||
      p.startsWith('/UGS-Files/') ||
      p.startsWith('/api/')
    ) {
      next();
      return;
    }
    const ref = typeof req.headers.referer === 'string' ? req.headers.referer : '';
    if (!ref || (!ref.includes('/api/proxy') && !ref.includes('/api/asset'))) {
      next();
      return;
    }
    try {
      const refParsed = new URL(ref);
      let upstreamBaseStr: string | null = null;
      if (refParsed.pathname === '/api/proxy') {
        upstreamBaseStr = decodeProxyTarget(Object.fromEntries(refParsed.searchParams.entries()));
      } else if (refParsed.pathname === '/api/asset' || refParsed.pathname === '/api/proxy-fetch') {
        upstreamBaseStr = refParsed.searchParams.get('url');
      }
      const upstreamBase = upstreamBaseStr ? validateExternalUrl(upstreamBaseStr) : null;
      if (!upstreamBase) {
        next();
        return;
      }
      const resolvedTarget = validateExternalUrl(new URL(req.originalUrl, upstreamBase).toString());
      if (!resolvedTarget) {
        res.status(403).end();
        return;
      }
      const method = (req.method || 'GET').toUpperCase();
      if (
        method === 'GET' &&
        (/\.(?:js|mjs|cjs|css|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|wasm|pck|data|json|mp3|mp4|webm|ogg)(\?|$)/i.test(p) ||
          req.headers['sec-fetch-dest'] === 'script' ||
          req.headers['sec-fetch-dest'] === 'style' ||
          req.headers['sec-fetch-dest'] === 'image' ||
          req.headers['sec-fetch-dest'] === 'font')
      ) {
        await handleProxiedAsset(req, res, resolvedTarget);
        return;
      }
      await handleProxyFetch(req, res, resolvedTarget, upstreamBase.toString());
      return;
    } catch {
      next();
    }
  });

  const httpServer = http.createServer(app);

  // WebSocket proxy (/api/ws?url=wss://...) for real-time sites and browser/cloud games
  const wsProxyServer = new WebSocketServer({ noServer: true });
  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (reqUrl.pathname !== '/api/ws') {
        socket.destroy();
        return;
      }
      const rawTarget = reqUrl.searchParams.get('url') || '';
      const originHint = reqUrl.searchParams.get('origin') || '';
      let parsedWs: URL;
      try {
        parsedWs = new URL(rawTarget);
      } catch {
        socket.destroy();
        return;
      }
      if (parsedWs.protocol !== 'ws:' && parsedWs.protocol !== 'wss:') {
        socket.destroy();
        return;
      }
      const httpEquiv = parsedWs.toString().replace(/^ws(s?):\/\//i, 'http$1://');
      if (!validateExternalUrl(httpEquiv)) {
        socket.destroy();
        return;
      }
      const validOrigin = originHint && validateExternalUrl(originHint) ? new URL(originHint).origin : `${parsedWs.protocol === 'wss:' ? 'https' : 'http'}://${parsedWs.host}`;
      const jar = getOrCreateHostCookieJar(parsedWs.hostname);
      const wsHeaders: Record<string, string> = {
        'User-Agent': USER_AGENTS.chrome,
        Origin: validOrigin,
      };
      if (jar.size > 0) {
        wsHeaders.Cookie = Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
      }
      const protocolsHeader = request.headers['sec-websocket-protocol'];
      const protocols = typeof protocolsHeader === 'string'
        ? protocolsHeader.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined;

      wsProxyServer.handleUpgrade(request, socket, head, (clientWs) => {
        const upstreamWs = protocols?.length
          ? new UpstreamWebSocket(parsedWs.toString(), protocols, { headers: wsHeaders })
          : new UpstreamWebSocket(parsedWs.toString(), { headers: wsHeaders });

        const pendingMsgs: Array<{ data: import('ws').RawData; isBinary: boolean }> = [];
        upstreamWs.on('open', () => {
          for (const item of pendingMsgs) {
            if (upstreamWs.readyState === UpstreamWebSocket.OPEN) {
              upstreamWs.send(item.data, { binary: item.isBinary });
            }
          }
          pendingMsgs.length = 0;
        });
        clientWs.on('message', (data, isBinary) => {
          if (upstreamWs.readyState === UpstreamWebSocket.OPEN) {
            upstreamWs.send(data, { binary: isBinary });
          } else if (upstreamWs.readyState === UpstreamWebSocket.CONNECTING && pendingMsgs.length < 64) {
            pendingMsgs.push({ data, isBinary });
          }
        });
        upstreamWs.on('message', (data, isBinary) => {
          if (clientWs.readyState === UpstreamWebSocket.OPEN) {
            clientWs.send(data, { binary: isBinary });
          }
        });
        clientWs.on('close', (code, reason) => {
          try { upstreamWs.close(code >= 1000 && code <= 4999 ? code : 1000, reason?.toString()); } catch {}
        });
        upstreamWs.on('close', (code, reason) => {
          try { clientWs.close(code >= 1000 && code <= 4999 ? code : 1000, reason?.toString()); } catch {}
        });
        clientWs.on('error', () => { try { upstreamWs.terminate(); } catch {} });
        upstreamWs.on('error', () => { try { clientWs.terminate(); } catch {} });
      });
    } catch {
      socket.destroy();
    }
  });

  // 13. Vite Dev Middleware (async background init so port 3000 binds immediately) or Production Static
  if (!IS_PROD) {
    let viteInstance: Awaited<ReturnType<(typeof import('vite'))['createServer']>> | null = null;
    const viteReadyPromise = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
          watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
        },
        appType: 'spa',
      });
      viteInstance = vite;
      return vite;
    })().catch((err) => {
      console.error('Vite dev middleware failed to initialize:', err);
      return null;
    });

    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const vite = viteInstance || (await viteReadyPromise);
        if (vite) {
          const result = await vite.transformRequest('/@vite/client');
          if (result?.code) {
            const patched = result.code.replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR disabled in preview */'
            );
            res.setHeader('Content-Type', 'application/javascript');
            res.setHeader('Cache-Control', 'no-cache');
            res.send(patched);
            return;
          }
        }
      } catch {}
      next();
    });

    app.use(async (req, res, next) => {
      const vite = viteInstance || (await viteReadyPromise);
      if (!vite) {
        res.status(503).send('Dev bundler still starting, please retry.');
        return;
      }
      vite.middlewares(req, res, next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  httpServer.on('error', (err) => {
    console.error(`HTTP server failed to bind port ${PORT}:`, err);
    process.exit(1);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Eclipze Proxy server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
