import { ProxyNodeId, SearchEngineId, TransportMode, UserAgentPreset } from '../types/proxy';

// Ultraviolet XOR Codec (key = 2)
export function xorEncode(str: string): string {
  if (!str) return '';
  let out = '';
  for (let i = 0; i < str.length; i++) {
    out += i % 2 ? String.fromCharCode(str.charCodeAt(i) ^ 2) : str[i];
  }
  return encodeURIComponent(out);
}

export function xorDecode(str: string): string {
  if (!str) return '';
  try {
    const decoded = decodeURIComponent(str);
    let out = '';
    for (let i = 0; i < decoded.length; i++) {
      out += i % 2 ? String.fromCharCode(decoded.charCodeAt(i) ^ 2) : decoded[i];
    }
    return out;
  } catch {
    return str;
  }
}

export function base64UrlEncode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecode(str: string): string {
  try {
    const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
    const binary = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return str;
  }
}

export function buildSearchUrl(query: string, engine: SearchEngineId): string {
  const q = encodeURIComponent(query);
  switch (engine) {
    case 'google':
      return `https://www.google.com/search?q=${q}`;
    case 'bing':
      return `https://www.bing.com/search?q=${q}`;
    case 'brave':
      return `https://search.brave.com/search?q=${q}`;
    case 'wikipedia':
      return `https://en.wikipedia.org/wiki/Special:Search?search=${q}`;
    case 'github':
      return `https://github.com/search?q=${q}`;
    case 'duckduckgo':
    default:
      return `https://html.duckduckgo.com/html/?q=${q}`;
  }
}

const KNOWN_BARE_HOSTS: Record<string, string> = {
  facebook: 'facebook.com',
  fb: 'facebook.com',
  instagram: 'instagram.com',
  ig: 'instagram.com',
  tiktok: 'tiktok.com',
  reddit: 'reddit.com',
  youtube: 'youtube.com',
  yt: 'youtube.com',
  twitter: 'twitter.com',
  x: 'x.com',
  discord: 'discord.com',
  twitch: 'twitch.tv',
  github: 'github.com',
  wikipedia: 'en.wikipedia.org',
  netflix: 'netflix.com',
  spotify: 'spotify.com',
  google: 'google.com',
  bing: 'bing.com',
  yahoo: 'yahoo.com',
  pinterest: 'pinterest.com',
  snapchat: 'snapchat.com',
  roblox: 'roblox.com',
  coolmathgames: 'coolmathgames.com',
  chess: 'chess.com',
  amazon: 'amazon.com',
};

export function isBareHostOrUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (trimmed.startsWith('eclipse://') || /^https?:\/\//i.test(trimmed)) return true;
  if (/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:\d+)?(\/.*)?$/.test(trimmed)) return true;
  const slashIdx = trimmed.indexOf('/');
  const head = (slashIdx >= 0 ? trimmed.slice(0, slashIdx) : trimmed).toLowerCase();
  return Boolean(KNOWN_BARE_HOSTS[head]);
}

export function normalizeInputToUrl(input: string, engine: SearchEngineId, forceHttps = true): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('eclipse://')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    return forceHttps && trimmed.startsWith('http://') ? 'https://' + trimmed.slice(7) : trimmed;
  }
  if (!/\s/.test(trimmed)) {
    if (/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:\d+)?(\/.*)?$/.test(trimmed)) {
      return `https://${trimmed}`;
    }
    const slashIdx = trimmed.indexOf('/');
    const head = (slashIdx >= 0 ? trimmed.slice(0, slashIdx) : trimmed).toLowerCase();
    const mapped = KNOWN_BARE_HOSTS[head];
    if (mapped) {
      const rest = slashIdx >= 0 ? trimmed.slice(slashIdx) : '';
      return `https://${mapped}${rest}`;
    }
  }
  return buildSearchUrl(trimmed, engine);
}

export function buildProxyRequestUrl(
  targetUrl: string,
  transport: TransportMode,
  options: { adblock: boolean; noJs: boolean; userAgent: UserAgentPreset; node?: ProxyNodeId }
): string {
  if (transport === 'direct-frame') {
    return targetUrl;
  }
  const params = new URLSearchParams();
  if (transport === 'b64-proxy') {
    params.set('b64', base64UrlEncode(targetUrl));
  } else {
    params.set('uv', xorEncode(targetUrl));
  }
  params.set('adblock', options.adblock ? '1' : '0');
  params.set('nojs', options.noJs ? '1' : '0');
  params.set('ua', options.userAgent);
  if (options.node && options.node !== 'auto') {
    params.set('node', options.node);
  }
  return `/api/proxy?${params.toString()}`;
}

export function formatStealthDisplayUrl(url: string, transport: TransportMode): string {
  if (!url || url.startsWith('eclipse://')) return url;
  if (transport === 'uv-proxy') {
    return `uv://service/${xorEncode(url).slice(0, 42)}...`;
  }
  if (transport === 'b64-proxy') {
    return `b64://service/${base64UrlEncode(url).slice(0, 36)}...`;
  }
  return url;
}
