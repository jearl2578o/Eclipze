import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  Globe,
  Play,
  Film,
  Gamepad2,
  Shield,
  Settings,
  Plus,
  X,
  Pin,
  Sun,
  Moon,
  EyeOff,
  Lock,
  Copy,
  RotateCcw,
  RotateCw,
  Coins,
  Sparkles,
  CloudSun,
  Users,
  UserCheck,
  Crown,
  Volume2,
  VolumeX,
  Bell,
  Maximize2,
  Minimize2,
  LogIn,
  UserPlus,
  ArrowRight,
  FolderDown,
  Layers,
  Pencil,
  Check,
  Trash2,
} from 'lucide-react';
import {
  BookmarkItem,
  BrowserTab,
  ChessMatchRecord,
  DownloadRecord,
  FriendSummary,
  HistoryEntry,
  MiniPlayerState,
  MovieItem,
  MovieWatchRecord,
  MusicPlaylist,
  MusicTrack,
  ProxySettings,
  QuickShortcut,
  SearchEngineId,
  SectionId,
  ShareNotification,
  UserAccount,
  WorkspaceId,
  YouTubeVideo,
} from './types/proxy';
import { DEFAULT_SETTINGS, DEFAULT_SHORTCUTS, THEME_SKINS } from './data/catalog';
import { CLOAK_PRESETS, applyDocumentCloak, applyUrlMask, buildEclipzeFavicon, getPanicSiteInfo } from './utils/cloakEngine';
import { isBareHostOrUrl, normalizeInputToUrl } from './utils/uvCodec';
import { CosmicBackdrop } from './components/CosmicBackdrop';
import { EclipseLogo } from './components/EclipseLogo';
import { HomeView } from './components/HomeView';
import { BrowserView } from './components/BrowserView';
import { YouTubeView } from './components/YouTubeView';
import { MusicNavIcon, MusicView, PersistentMusicBar } from './components/MusicView';
import {
  loadMusicTaste,
  recordPlaylistSave,
  recordTrackComplete,
  recordTrackLike,
  recordTrackPlay,
  recordTrackSkip,
  scoreTrackForTaste,
} from './utils/musicTaste';
import { MoviesView } from './components/MoviesView';
import { GamesView } from './components/GamesView';
import { CasinoView } from './components/CasinoView';
import { ChessGoView } from './components/ChessGoView';
import { AiView } from './components/AiView';
import { CloakView } from './components/CloakView';
import { SettingsView } from './components/SettingsView';
import { DecoyView } from './components/DecoyView';
import { MiniPlayer } from './components/MiniPlayer';
import { CommandPalette } from './components/CommandPalette';
import { PinLockOverlay } from './components/PinLockOverlay';
import { WeatherView } from './components/WeatherView';
import { AccountModal } from './components/AccountModal';
import { ShareToFriendModal, SocialOverlay } from './components/SocialOverlay';
import { DownloadDrawer } from './components/DownloadDrawer';
import { HcpssPortalGate, HCPSS_FAVICON_DATA_URI, HCPSS_TAB_TITLE } from './components/HcpssPortalGate';

const SECTION_LABELS: Record<SectionId, string> = {
  home: 'Home',
  browser: 'Home',
  youtube: 'Stream',
  music: 'Music',
  movies: 'Movies',
  games: 'Games',
  casino: 'Casino & Coins',
  chess: 'Chess.go',
  ai: 'Eclipze AI',
  weather: 'Weather',
  cloak: 'Cloak Studio',
  settings: 'Settings',
};

function hexToRgbString(hex: string, fallback = '124, 58, 237'): string {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

type ShareItemState = {
  kind: 'movie' | 'youtube' | 'music' | 'chess_review' | 'chess_challenge';
  title: string;
  subtitle?: string;
  payload: Record<string, unknown>;
} | null;

function sanitizeSettings(raw: Partial<ProxySettings> & Record<string, unknown>): ProxySettings {
  const merged = { ...DEFAULT_SETTINGS, ...raw } as ProxySettings & Record<string, unknown>;
  if ((merged.themeSkin as string) === 'opera-gx') {
    merged.themeSkin = 'crimson';
  }
  delete merged.browserStyle;
  delete merged.gxNetLimiter;
  return merged as ProxySettings;
}

function makeTab(
  section: SectionId = 'home',
  url = 'eclipse://home',
  title?: string,
  transport = DEFAULT_SETTINGS.defaultTransport
): BrowserTab {
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    section,
    title: title || SECTION_LABELS[section],
    url,
    history: [url],
    historyIndex: 0,
    zoom: 100,
    transport,
  };
}

const DEFAULT_WORKSPACE_LABELS: Record<string, string> = {
  chill: 'Desktop',
  gaming: 'Desktop 2',
  work: 'Desktop 3',
};

const WORKSPACE_IDS: WorkspaceId[] = ['chill', 'gaming', 'work'];

interface WorkspaceProfileSnapshot {
  tabs: BrowserTab[];
  activeTabId: string;
  closedTabs: BrowserTab[];
  shortcuts: QuickShortcut[];
  bookmarks: BookmarkItem[];
  history: HistoryEntry[];
}

function sanitizeQuickShortcuts(list: QuickShortcut[]): QuickShortcut[] {
  const cleaned = list.filter((s) => s.id !== 'sc-yt' && s.id !== 'sc-spotify');
  return cleaned.length > 0 ? cleaned : DEFAULT_SHORTCUTS;
}

function buildDefaultWorkspaceSnapshot(id: WorkspaceId): WorkspaceProfileSnapshot {
  if (id === 'gaming') {
    const t1 = makeTab('home', 'eclipse://home', 'Home');
    const t2 = makeTab('games', 'eclipse://games', 'Games');
    return {
      tabs: [t1, t2],
      activeTabId: t1.id,
      closedTabs: [],
      shortcuts: DEFAULT_SHORTCUTS,
      bookmarks: [
        { id: 'bm-g1', title: 'Chess.com', url: 'https://www.chess.com', createdAt: Date.now() },
        { id: 'bm-g2', title: 'Twitch', url: 'https://www.twitch.tv', createdAt: Date.now() },
      ],
      history: [],
    };
  }
  if (id === 'work') {
    const t1 = makeTab('home', 'eclipse://home', 'Home');
    return {
      tabs: [t1],
      activeTabId: t1.id,
      closedTabs: [],
      shortcuts: [
        DEFAULT_SHORTCUTS.find((s) => s.id === 'sc-github') || DEFAULT_SHORTCUTS[0],
        DEFAULT_SHORTCUTS.find((s) => s.id === 'sc-wiki') || DEFAULT_SHORTCUTS[1],
      ],
      bookmarks: [
        { id: 'bm-w1', title: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page', createdAt: Date.now() },
        { id: 'bm-w2', title: 'Desmos Graphing', url: 'https://www.desmos.com/calculator', createdAt: Date.now() },
      ],
      history: [],
    };
  }
  const homeTab = makeTab('home', 'eclipse://home', 'Home');
  return {
    tabs: [homeTab],
    activeTabId: homeTab.id,
    closedTabs: [],
    shortcuts: DEFAULT_SHORTCUTS,
    bookmarks: [
      { id: 'bm-1', title: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page', createdAt: Date.now() },
      { id: 'bm-2', title: 'Internet Archive', url: 'https://archive.org', createdAt: Date.now() },
    ],
    history: [],
  };
}

export default function App() {
  const [settings, setSettings] = useState<ProxySettings>(() => {
    try {
      const saved = localStorage.getItem('eclipse_settings');
      return saved ? sanitizeSettings(JSON.parse(saved)) : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [workspaceOrder, setWorkspaceOrder] = useState<WorkspaceId[]>(() => {
    try {
      const raw = localStorage.getItem('eclipse_workspaces_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.order) && parsed.order.length > 0) {
          const valid = parsed.order.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0);
          if (valid.length > 0) return valid;
        }
      }
    } catch {}
    return [...WORKSPACE_IDS];
  });

  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>(() => {
    try {
      const raw = localStorage.getItem('eclipse_workspaces_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.activeWorkspace === 'string' && parsed.activeWorkspace.trim()) {
          return parsed.activeWorkspace;
        }
      }
    } catch {}
    return 'chill';
  });

  const [workspaceProfiles, setWorkspaceProfiles] = useState<Record<WorkspaceId, WorkspaceProfileSnapshot>>(() => {
    try {
      const raw = localStorage.getItem('eclipse_workspaces_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.profiles && typeof parsed.profiles === 'object') {
          const restored: Record<WorkspaceId, WorkspaceProfileSnapshot> = { ...parsed.profiles };
          if (!restored.chill) restored.chill = buildDefaultWorkspaceSnapshot('chill');
          if (!restored.gaming) restored.gaming = buildDefaultWorkspaceSnapshot('gaming');
          if (!restored.work) restored.work = buildDefaultWorkspaceSnapshot('work');
          return restored;
        }
      }
    } catch {}
    return {
      chill: buildDefaultWorkspaceSnapshot('chill'),
      gaming: buildDefaultWorkspaceSnapshot('gaming'),
      work: buildDefaultWorkspaceSnapshot('work'),
    };
  });

  const [workspaceNames, setWorkspaceNames] = useState<Record<WorkspaceId, string>>(() => {
    try {
      const raw = localStorage.getItem('eclipse_workspaces_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.names && typeof parsed.names === 'object') {
          const chillRaw = typeof parsed.names.chill === 'string' ? parsed.names.chill.trim() : '';
          const gamingRaw = typeof parsed.names.gaming === 'string' ? parsed.names.gaming.trim() : '';
          const workRaw = typeof parsed.names.work === 'string' ? parsed.names.work.trim() : '';
          const merged: Record<WorkspaceId, string> = {};
          for (const [k, v] of Object.entries(parsed.names as Record<string, unknown>)) {
            if (typeof v === 'string' && v.trim()) merged[k] = v.trim();
          }
          merged.chill = chillRaw && chillRaw !== 'Chill' && chillRaw !== 'Untitled Desktop' ? chillRaw : DEFAULT_WORKSPACE_LABELS.chill;
          merged.gaming = gamingRaw && gamingRaw !== 'Gaming' ? gamingRaw : DEFAULT_WORKSPACE_LABELS.gaming;
          merged.work = workRaw && workRaw !== 'School/Work' ? workRaw : DEFAULT_WORKSPACE_LABELS.work;
          return merged;
        }
      }
    } catch {}
    return { ...DEFAULT_WORKSPACE_LABELS };
  });
  const [isRenamingWorkspace, setIsRenamingWorkspace] = useState(false);
  const [workspaceDraftName, setWorkspaceDraftName] = useState('');

  const [shortcuts, setShortcuts] = useState<QuickShortcut[]>(() => {
    try {
      const saved = localStorage.getItem('eclipse_shortcuts_v2');
      return saved ? sanitizeQuickShortcuts(JSON.parse(saved)) : DEFAULT_SHORTCUTS;
    } catch {
      return DEFAULT_SHORTCUTS;
    }
  });

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => {
    try {
      const saved = localStorage.getItem('eclipse_bookmarks');
      return saved
        ? JSON.parse(saved)
        : [
            { id: 'bm-1', title: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page', createdAt: Date.now() },
            { id: 'bm-2', title: 'Internet Archive', url: 'https://archive.org', createdAt: Date.now() },
          ];
    } catch {
      return [];
    }
  });

  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem('eclipse_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [downloads, setDownloads] = useState<DownloadRecord[]>(() => {
    try {
      const saved = localStorage.getItem('eclipse_downloads_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [downloadsOpen, setDownloadsOpen] = useState(false);

  const [ytAffinity, setYtAffinity] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem('eclipse_yt_affinity');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [movieWatchlist, setMovieWatchlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('eclipse_movie_watchlist');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [movieHistory, setMovieHistory] = useState<MovieWatchRecord[]>(() => {
    try {
      const saved = localStorage.getItem('eclipse_movie_history');
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item: Partial<MovieWatchRecord>) => ({
        id: String(item.id || ''),
        imdbId: item.imdbId,
        title: String(item.title || ''),
        genre: String(item.genre || ''),
        director: item.director,
        cast: Array.isArray(item.cast) ? item.cast : undefined,
        mediaType: item.mediaType,
        year: item.year,
        poster: item.poster,
        episode: item.episode,
        watchSeconds: Number(item.watchSeconds) || 0,
        durationSeconds: item.durationSeconds,
        lastPositionSeconds: item.lastPositionSeconds,
        at: Number(item.at) || Date.now(),
      }));
    } catch {
      return [];
    }
  });

  const [musicLiked, setMusicLiked] = useState<MusicTrack[]>(() => {
    try {
      const saved = localStorage.getItem('eclipse_music_liked');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [musicPlaylists, setMusicPlaylists] = useState<MusicPlaylist[]>(() => {
    try {
      const saved = localStorage.getItem('eclipse_music_playlists');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Global Music Player State
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicQueue, setMusicQueue] = useState<MusicTrack[]>([]);
  const [musicShuffleMode, setMusicShuffleMode] = useState<'off' | 'shuffle' | 'smart'>('off');
  const musicShuffle = musicShuffleMode !== 'off';
  const [musicSourceContext, setMusicSourceContext] = useState<string>('Quick Picks');
  const [musicRepeat, setMusicRepeat] = useState<'off' | 'all' | 'one'>('off');
  const [musicVol, setMusicVol] = useState(0.8);
  const [musicMuted, setMusicMuted] = useState(false);
  const [musicProgress, setMusicProgress] = useState(0);
  const [musicTasteVersion, setMusicTasteVersion] = useState(0);
  const [musicDuration, setMusicDuration] = useState(180);
  const [expandNowPlayingSignal, setExpandNowPlayingSignal] = useState(0);
  const [musicVideoModeActive, setMusicVideoModeActive] = useState(false);
  const [musicSeekNonce, setMusicSeekNonce] = useState(0);
  const lastAudioProgressSyncRef = useRef<number>(0);

  // Account & Social State
  const [authToken, setAuthToken] = useState<string | null>(() => localStorage.getItem('eclipse_auth_token'));
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendSummary[]>([]);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const [shareItem, setShareItem] = useState<ShareItemState>(null);

  // Deep-link states from notifications
  const [pendingSharedVideo, setPendingSharedVideo] = useState<YouTubeVideo | null>(null);
  const [pendingSharedMovie, setPendingSharedMovie] = useState<MovieItem | null>(null);
  const [dismissedNotifIds, setDismissedNotifIds] = useState<string[]>([]);

  // Browser Shell State
  const [tabs, setTabs] = useState<BrowserTab[]>(() => {
    if (settings.startupBehavior === 'restore') {
      const snap = workspaceProfiles[activeWorkspace];
      if (snap?.tabs && snap.tabs.length > 0) return snap.tabs;
    }
    return [makeTab('home', 'eclipse://home', 'Home', settings.defaultTransport)];
  });
  const [activeTabId, setActiveTabId] = useState<string>(() => {
    if (settings.startupBehavior === 'restore') {
      const snap = workspaceProfiles[activeWorkspace];
      if (snap?.activeTabId && snap.tabs?.some((t) => t.id === snap.activeTabId)) {
        return snap.activeTabId;
      }
    }
    return tabs[0]?.id || '';
  });
  const [closedTabs, setClosedTabs] = useState<BrowserTab[]>(() =>
    settings.startupBehavior === 'restore' ? workspaceProfiles[activeWorkspace]?.closedTabs || [] : []
  );
  const [cinemaLightsOff, setCinemaLightsOff] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [portalUnlocked, setPortalUnlocked] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return new URLSearchParams(window.location.search).get('stealth') === '1';
    } catch {
      return false;
    }
  });
  const [authGateDone, setAuthGateDone] = useState<boolean>(() => Boolean(localStorage.getItem('eclipse_auth_token')));
  const [gateAuthMode, setGateAuthMode] = useState<'signin' | 'signup'>('signin');
  const [gateUsername, setGateUsername] = useState('');
  const [gatePassword, setGatePassword] = useState('');
  const [gateConfirm, setGateConfirm] = useState('');
  const [gateErr, setGateErr] = useState<string | null>(null);
  const [gateBusy, setGateBusy] = useState(false);
  const [tabReloadNonces, setTabReloadNonces] = useState<Record<string, number>>({});
  const [ytRefreshNonces, setYtRefreshNonces] = useState<Record<string, number>>({});
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('stealth') === '1') {
        window.history.replaceState(null, '', '/');
      }
    } catch {}
  }, []);
  const [panicActive, setPanicActive] = useState(false);
  const [locked, setLocked] = useState(() => Boolean(settings.pinCode));
  const [commandOpen, setCommandOpen] = useState(false);
  const [miniPlayer, setMiniPlayer] = useState<MiniPlayerState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isTabFullscreen, setIsTabFullscreen] = useState(false);
  const lastEscRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const toggleTabFullscreen = useCallback(() => {
    setIsTabFullscreen((prev) => {
      const next = !prev;
      try {
        if (next) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        // Keep CSS fullscreen working even if browser exits native fullscreen unless initiated by Esc;
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  // Persist local storage mirrors
  useEffect(() => {
    localStorage.setItem('eclipse_settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem('eclipse_shortcuts_v2', JSON.stringify(shortcuts));
  }, [shortcuts]);

  useEffect(() => {
    localStorage.setItem('eclipse_bookmarks', JSON.stringify(bookmarks));
  }, [bookmarks]);

  useEffect(() => {
    localStorage.setItem('eclipse_history', JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    localStorage.setItem('eclipse_downloads_v1', JSON.stringify(downloads.slice(0, 30)));
  }, [downloads]);

  useEffect(() => {
    try {
      const nextProfiles = {
        ...workspaceProfiles,
        [activeWorkspace]: {
          tabs,
          activeTabId,
          closedTabs,
          shortcuts,
          bookmarks,
          history,
        },
      };
      localStorage.setItem(
        'eclipse_workspaces_v1',
        JSON.stringify({ activeWorkspace, order: workspaceOrder, profiles: nextProfiles, names: workspaceNames })
      );
    } catch {}
  }, [activeWorkspace, workspaceOrder, tabs, activeTabId, closedTabs, shortcuts, bookmarks, history, workspaceProfiles, workspaceNames]);

  useEffect(() => {
    localStorage.setItem('eclipse_yt_affinity', JSON.stringify(ytAffinity));
  }, [ytAffinity]);

  useEffect(() => {
    localStorage.setItem('eclipse_movie_watchlist', JSON.stringify(movieWatchlist));
  }, [movieWatchlist]);

  useEffect(() => {
    localStorage.setItem('eclipse_movie_history', JSON.stringify(movieHistory));
  }, [movieHistory]);

  useEffect(() => {
    localStorage.setItem('eclipse_music_liked', JSON.stringify(musicLiked));
  }, [musicLiked]);

  useEffect(() => {
    localStorage.setItem('eclipse_music_playlists', JSON.stringify(musicPlaylists));
  }, [musicPlaylists]);

  const activeSkin = useMemo(
    () => THEME_SKINS.find((s) => s.id === settings.themeSkin) || THEME_SKINS[0],
    [settings.themeSkin]
  );
  const activeSkinBg = activeSkin.bgClass || 'dark:bg-[#080712]';
  const isCrimson = settings.themeSkin === 'crimson';
  const isDefaultPlaceholderHex = !settings.customAccentHex || settings.customAccentHex.toLowerCase() === '#6366f1';
  const activeAccent = isDefaultPlaceholderHex ? activeSkin.swatch : settings.customAccentHex;
  const activeAccent2 =
    !isDefaultPlaceholderHex && settings.customAccentHex.toLowerCase() !== activeSkin.swatch.toLowerCase()
      ? settings.customAccentHex
      : activeSkin.accent2;
  const activeAccentRgb = isDefaultPlaceholderHex
    ? activeSkin.rgb
    : hexToRgbString(activeAccent, activeSkin.rgb);

  // Sync theme color variables globally to :root
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--eclipze-accent', activeAccent);
    root.style.setProperty('--eclipze-accent-2', activeAccent2);
    root.style.setProperty('--eclipze-accent-rgb', activeAccentRgb);
    root.style.setProperty('--eclipse-accent', activeAccent);
  }, [activeAccent, activeAccent2, activeAccentRgb]);

  // Apply Dark Mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.darkMode);
  }, [settings.darkMode]);

  // Apply Tab Cloak preset / panic site / hcpss.me title & dynamic theme-synced Eclipze favicon
  useEffect(() => {
    if (!portalUnlocked) {
      applyDocumentCloak(HCPSS_TAB_TITLE, HCPSS_FAVICON_DATA_URI);
      applyUrlMask('/hcpss.me');
      return;
    }
    if (panicActive) {
      const panicInfo = getPanicSiteInfo(settings.decoyTemplate, settings.panicSiteUrl);
      applyDocumentCloak(panicInfo.title, panicInfo.favicon);
      return;
    }
    const preset = CLOAK_PRESETS.find((p) => p.id === settings.activeCloakId) || CLOAK_PRESETS[0];
    const isDefaultCloak = settings.activeCloakId === 'none';
    const title = isDefaultCloak ? 'Eclipze — Stealth Workspace' : settings.customCloakTitle || preset.title;
    const icon = settings.customCloakIcon || (isDefaultCloak ? buildEclipzeFavicon(activeAccent, activeAccent2) : preset.favicon);
    applyDocumentCloak(title, icon);
    if (typeof window !== 'undefined' && window.location.pathname === '/hcpss.me') {
      applyUrlMask(preset.path || '/');
    }
  }, [
    portalUnlocked,
    panicActive,
    activeAccent,
    activeAccent2,
    settings.decoyTemplate,
    settings.panicSiteUrl,
    settings.activeCloakId,
    settings.customCloakTitle,
    settings.customCloakIcon,
  ]);

  // Anti-close confirmation
  useEffect(() => {
    if (!settings.antiClose) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [settings.antiClose]);

  // Optional Subtle UI Click Sounds
  useEffect(() => {
    if (!settings.uiSounds) return;
    const playBlip = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('button, a')) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        gain.gain.setValueAtTime(0.018, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.05);
      } catch {}
    };
    window.addEventListener('pointerdown', playBlip);
    return () => window.removeEventListener('pointerdown', playBlip);
  }, [settings.uiSounds]);

  // Auto-Clear History Interval
  useEffect(() => {
    const hrs = settings.autoClearHistoryHours || 0;
    if (hrs <= 0) return;
    const prune = () => {
      const cutoff = Date.now() - hrs * 3600 * 1000;
      setHistory((prev) => prev.filter((item) => item.visitedAt >= cutoff));
    };
    prune();
    const id = window.setInterval(prune, 60 * 1000);
    return () => window.clearInterval(id);
  }, [settings.autoClearHistoryHours]);

  const checkPing = useCallback(async () => {
    const start = performance.now();
    try {
      await fetch('/api/ping');
      setLatencyMs(Math.max(1, Math.round(performance.now() - start)));
    } catch {
      setLatencyMs(null);
    }
  }, []);

  useEffect(() => {
    checkPing();
  }, [checkPing]);

  // Hydrate Account Progress Helper
  const applyAccountProgress = useCallback((user: UserAccount) => {
    const prog = user.progress || {};
    if (prog.settings) setSettings((prev) => sanitizeSettings({ ...prev, ...prog.settings }));
    if (Array.isArray(prog.shortcuts) && prog.shortcuts.length > 0) setShortcuts(sanitizeQuickShortcuts(prog.shortcuts));
    if (Array.isArray(prog.bookmarks)) setBookmarks(prog.bookmarks);
    if (prog.ytAffinity) setYtAffinity(prog.ytAffinity);
    if (Array.isArray(prog.movieWatchlist)) setMovieWatchlist(prog.movieWatchlist);
    if (Array.isArray(prog.movieHistory)) {
      setMovieHistory(
        prog.movieHistory.map((item) => ({
          ...item,
          watchSeconds: Number((item as Partial<MovieWatchRecord>).watchSeconds) || 0,
        }))
      );
    }
    if (Array.isArray(prog.musicLiked)) setMusicLiked(prog.musicLiked);
    if (Array.isArray(prog.musicPlaylists)) setMusicPlaylists(prog.musicPlaylists);
  }, []);

  const fetchFriends = useCallback(async (token: string) => {
    try {
      const res = await fetch('/api/friends/list', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.friends)) setFriends(data.friends);
      if (Array.isArray(data.requests)) setFriendRequests(data.requests);
    } catch {}
  }, []);

  const refreshAccountSession = useCallback(
    async (token: string, applyProgress = false) => {
      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          if (res.status === 401) {
            localStorage.removeItem('eclipse_auth_token');
            setAuthToken(null);
            setCurrentUser(null);
          }
          return;
        }
        const data = await res.json();
        if (data.user) {
          setCurrentUser(data.user);
          if (applyProgress) applyAccountProgress(data.user);
        }
        fetchFriends(token);
      } catch {}
    },
    [applyAccountProgress, fetchFriends]
  );

  // Hydrate & Poll Account State every 12s
  useEffect(() => {
    if (!authToken) {
      setFriends([]);
      setFriendRequests([]);
      return;
    }
    refreshAccountSession(authToken, true);
    const id = window.setInterval(() => {
      refreshAccountSession(authToken, false);
    }, 12000);
    return () => window.clearInterval(id);
  }, [authToken, refreshAccountSession]);

  // Debounced Site-Wide Account Progress Sync
  useEffect(() => {
    if (!authToken || !currentUser) return;
    const timer = window.setTimeout(async () => {
      try {
        await fetch('/api/auth/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            progress: {
              settings,
              shortcuts,
              bookmarks,
              ytAffinity,
              movieWatchlist,
              movieHistory,
              musicLiked,
              musicPlaylists,
            },
          }),
        });
      } catch {}
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [
    authToken,
    currentUser?.username,
    settings,
    shortcuts,
    bookmarks,
    ytAffinity,
    movieWatchlist,
    movieHistory,
    musicLiked,
    musicPlaylists,
  ]);

  const handleAuthSuccess = useCallback(
    (token: string, user: UserAccount) => {
      localStorage.setItem('eclipse_auth_token', token);
      setAuthToken(token);
      setCurrentUser(user);
      applyAccountProgress(user);
      fetchFriends(token);
      showToast(`Signed in as ${user.displayName}${user.isOwner ? ' (Owner)' : ''}`);
    },
    [applyAccountProgress, fetchFriends, showToast]
  );

  const handleLogout = useCallback(() => {
    localStorage.removeItem('eclipse_auth_token');
    setAuthToken(null);
    setCurrentUser(null);
    setFriends([]);
    setFriendRequests([]);
    showToast('Signed out');
  }, [showToast]);

  const handleSyncHighScores = useCallback(
    async (scores: Record<string, number>) => {
      if (!authToken) return;
      try {
        const resp = await fetch('/api/auth/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ progress: { highScores: scores } }),
        });
        const data = await resp.json();
        if (resp.ok && data.user) setCurrentUser(data.user);
      } catch {}
    },
    [authToken]
  );

  // Music Player Helpers & Background Ticker
  const handleSeekMusic = useCallback((sec: number) => {
    setMusicProgress(sec);
    setMusicSeekNonce((n) => n + 1);
  }, []);

  const playTrack = useCallback((track: MusicTrack, contextList?: MusicTrack[], contextLabel?: string) => {
    if (contextList && contextList.length > 0) {
      setMusicQueue(contextList);
    } else {
      setMusicQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
    }
    if (contextLabel) {
      setMusicSourceContext(contextLabel);
    }
    recordTrackPlay(track);
    setMusicTasteVersion((v) => v + 1);
    lastAudioProgressSyncRef.current = 0;
    setCurrentTrack(track);
    setMusicProgress(0);
    setMusicDuration(track.durationSec && track.durationSec > 0 ? track.durationSec : 210);
    setMusicPlaying(true);
  }, []);

  const cycleMusicShuffleMode = useCallback(() => {
    setMusicShuffleMode((m) => (m === 'off' ? 'shuffle' : m === 'shuffle' ? 'smart' : 'off'));
  }, []);

  const handleNextTrack = useCallback(
    (manualSkip = true) => {
      if (!currentTrack || musicQueue.length === 0) return;
      if (!manualSkip || musicProgress >= Math.max(20, musicDuration * 0.8)) {
        recordTrackComplete(currentTrack);
        setMusicTasteVersion((v) => v + 1);
      } else if (manualSkip && musicProgress < 30) {
        recordTrackSkip(currentTrack);
        setMusicTasteVersion((v) => v + 1);
      }

      if (musicRepeat === 'one') {
        handleSeekMusic(0);
        setMusicPlaying(true);
        return;
      }

      if (musicShuffleMode !== 'off' && musicQueue.length > 1) {
        const pool = musicQueue.filter((t) => t.id !== currentTrack.id);
        if (musicShuffleMode === 'smart') {
          const taste = loadMusicTaste();
          const likedIds = new Set(musicLiked.map((t) => t.id));
          const ranked = [...pool].sort(
            (a, b) => scoreTrackForTaste(b, taste, likedIds) - scoreTrackForTaste(a, taste, likedIds)
          );
          const topBand = ranked.slice(0, Math.min(4, ranked.length));
          const next = topBand[Math.floor(Math.random() * topBand.length)] || ranked[0];
          if (next) playTrack(next);
          return;
        }
        const next = pool[Math.floor(Math.random() * pool.length)];
        if (next) playTrack(next);
        return;
      }

      const idx = musicQueue.findIndex((t) => t.id === currentTrack.id);
      if (idx >= 0 && idx + 1 < musicQueue.length) {
        playTrack(musicQueue[idx + 1]);
      } else if (musicRepeat === 'all' && musicQueue[0]) {
        playTrack(musicQueue[0]);
      } else {
        setMusicPlaying(false);
      }
    },
    [currentTrack, musicQueue, musicRepeat, musicShuffleMode, musicProgress, musicDuration, musicLiked, playTrack, handleSeekMusic]
  );

  const handlePrevTrack = useCallback(() => {
    if (!currentTrack || musicQueue.length === 0) return;
    if (musicProgress > 4) {
      handleSeekMusic(0);
      return;
    }
    const idx = musicQueue.findIndex((t) => t.id === currentTrack.id);
    if (idx > 0) {
      playTrack(musicQueue[idx - 1]);
    } else if (musicQueue.length > 0) {
      playTrack(musicQueue[musicQueue.length - 1]);
    }
  }, [currentTrack, musicQueue, musicProgress, playTrack, handleSeekMusic]);

  useEffect(() => {
    if (!currentTrack || !musicPlaying) return;
    const id = window.setInterval(() => {
      if (Date.now() - lastAudioProgressSyncRef.current < 1600) return;
      setMusicProgress((prev) => {
        if (prev + 1 >= musicDuration) {
          window.setTimeout(() => handleNextTrack(false), 20);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [currentTrack?.id, musicPlaying, musicDuration, handleNextTrack]);

  const toggleLikeTrack = useCallback((track: MusicTrack) => {
    setMusicLiked((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      recordTrackLike(track, !exists);
      setMusicTasteVersion((v) => v + 1);
      return exists ? prev.filter((t) => t.id !== track.id) : [track, ...prev];
    });
  }, []);

  const createMusicPlaylist = useCallback(
    (name: string, initialTrack?: MusicTrack, extra?: Partial<MusicPlaylist>) => {
      const pl: MusicPlaylist = {
        id: `pl-${Date.now()}`,
        name,
        tracks: extra?.tracks || (initialTrack ? [initialTrack] : []),
        createdAt: Date.now(),
        description: extra?.description,
        isPublic: extra?.isPublic,
        creator: extra?.creator || 'You',
      };
      setMusicPlaylists((prev) => [pl, ...prev]);
      showToast(`Created playlist "${name}"`);
    },
    [showToast]
  );

  const insertMusicPlaylist = useCallback(
    (pl: MusicPlaylist) => {
      setMusicPlaylists((prev) => [pl, ...prev.filter((p) => p.id !== pl.id)]);
    },
    []
  );

  const togglePinMusicPlaylist = useCallback(
    (playlistId: string) => {
      setMusicPlaylists((prev) => {
        const target = prev.find((p) => p.id === playlistId);
        if (!target) return prev;
        if (!target.pinned && prev.filter((p) => p.pinned).length >= 4) {
          showToast('You can pin up to 4 playlists.');
          return prev;
        }
        return prev.map((p) => (p.id === playlistId ? { ...p, pinned: !p.pinned } : p));
      });
    },
    [showToast]
  );

  const addToMusicPlaylist = useCallback(
    (playlistId: string, track: MusicTrack) => {
      setMusicPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId
            ? { ...pl, tracks: [...pl.tracks, track] }
            : pl
        )
      );
      recordPlaylistSave(track);
      setMusicTasteVersion((v) => v + 1);
      showToast(`Added "${track.title}" to playlist`);
    },
    [showToast]
  );

  const removeFromMusicPlaylist = useCallback((playlistId: string, trackId: string) => {
    setMusicPlaylists((prev) =>
      prev.map((pl) => (pl.id === playlistId ? { ...pl, tracks: pl.tracks.filter((t) => t.id !== trackId) } : pl))
    );
  }, []);

  const deleteMusicPlaylist = useCallback((playlistId: string) => {
    setMusicPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
  }, []);

  const updateMusicPlaylist = useCallback((playlistId: string, patch: Partial<MusicPlaylist>) => {
    setMusicPlaylists((prev) => prev.map((pl) => (pl.id === playlistId ? { ...pl, ...patch } : pl)));
  }, []);

  // Tab & Browser Shell Controls
  const updateSettings = useCallback((patch: Partial<ProxySettings>) => {
    setSettings((prev) => sanitizeSettings({ ...prev, ...patch }));
  }, []);

  const openSection = useCallback(
    (section: SectionId) => {
      const targetSection: SectionId = section === 'browser' ? 'home' : section;
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTab.id
            ? {
                ...t,
                section: targetSection,
                title: SECTION_LABELS[targetSection],
                searchQuery: undefined,
                url: `eclipse://${targetSection}`,
              }
            : t
        )
      );
    },
    [activeTab?.id]
  );

  const navigateTab = useCallback(
    (tabId: string, rawUrl: string) => {
      if (rawUrl.startsWith('eclipse://')) {
        const rawSec = rawUrl.replace('eclipse://', '') as SectionId;
        const sec: SectionId = rawSec === 'browser' ? 'home' : rawSec;
        if (SECTION_LABELS[sec]) {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === tabId ? { ...t, section: sec, title: SECTION_LABELS[sec], url: `eclipse://${sec}`, searchQuery: undefined } : t
            )
          );
          return;
        }
      }

      const resolved = normalizeInputToUrl(rawUrl, settings.searchEngine, settings.forceHttps);
      if (!resolved) return;

      let hostTitle = resolved;
      try {
        hostTitle = new URL(resolved).hostname.replace(/^www\./, '');
      } catch {}

      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== tabId) return t;
          const nextIdx = t.historyIndex + 1;
          const nextHistory = [...t.history.slice(0, nextIdx), resolved];
          const nextMap: Record<number, string> = {};
          for (const [k, v] of Object.entries(t.historySearchMap || {})) {
            const ki = Number(k);
            if (ki < nextIdx) nextMap[ki] = v;
          }
          return {
            ...t,
            section: 'home',
            title: hostTitle,
            url: resolved,
            searchQuery: undefined,
            history: nextHistory,
            historyIndex: nextHistory.length - 1,
            historySearchMap: nextMap,
          };
        })
      );

      if (!settings.incognito) {
        setHistory((prev) =>
          [{ id: `h-${Date.now()}`, title: hostTitle, url: resolved, visitedAt: Date.now() }, ...prev].slice(0, 100)
        );
      }
    },
    [settings.searchEngine, settings.forceHttps, settings.incognito]
  );

  const handleSearchTab = useCallback(
    (tabId: string, query: string, engineOverride?: SearchEngineId) => {
      const eng = engineOverride || settings.searchEngine;
      const resolved = normalizeInputToUrl(query, eng, settings.forceHttps);
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== tabId) return t;
          const nextIdx = t.historyIndex + 1;
          const nextHistory = [...t.history.slice(0, nextIdx), resolved];
          const nextMap: Record<number, string> = {};
          for (const [k, v] of Object.entries(t.historySearchMap || {})) {
            const ki = Number(k);
            if (ki < nextIdx) nextMap[ki] = v;
          }
          nextMap[nextHistory.length - 1] = query;
          return {
            ...t,
            section: 'home',
            transport: t.transport === 'reader' ? (settings.defaultTransport === 'reader' ? 'uv-proxy' : settings.defaultTransport) : t.transport,
            title: query,
            url: resolved,
            searchQuery: query,
            history: nextHistory,
            historyIndex: nextHistory.length - 1,
            historySearchMap: nextMap,
          };
        })
      );
    },
    [settings.searchEngine, settings.forceHttps]
  );

  const handleBackTab = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId || t.historyIndex <= 0) return t;
        const idx = t.historyIndex - 1;
        const url = t.history[idx];
        return {
          ...t,
          url,
          searchQuery: url.startsWith('eclipse://') ? undefined : t.historySearchMap?.[idx],
          section: 'home',
          historyIndex: idx,
        };
      })
    );
  }, []);

  const handleForwardTab = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId || t.historyIndex >= t.history.length - 1) return t;
        const idx = t.historyIndex + 1;
        const url = t.history[idx];
        return {
          ...t,
          url,
          searchQuery: url.startsWith('eclipse://') ? undefined : t.historySearchMap?.[idx],
          section: 'home',
          historyIndex: idx,
        };
      })
    );
  }, []);

  const createNewTab = useCallback(
    (section: SectionId = 'home', url = `eclipse://${section}`) => {
      const nt = makeTab(section, url, SECTION_LABELS[section], settings.defaultTransport);
      setTabs((prev) => [...prev, nt]);
      setActiveTabId(nt.id);
    },
    [settings.defaultTransport]
  );

  const closeTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const target = prev.find((t) => t.id === tabId);
        if (prev.length <= 1) {
          const fresh = makeTab('home', 'eclipse://home', 'Home', settings.defaultTransport);
          setActiveTabId(fresh.id);
          return [fresh];
        }
        if (target) setClosedTabs((c) => [target, ...c].slice(0, 12));
        const filtered = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId) {
          setActiveTabId(filtered[filtered.length - 1].id);
        }
        return filtered;
      });
    },
    [activeTabId, settings.defaultTransport]
  );

  const reopenClosedTab = useCallback(() => {
    if (closedTabs.length === 0) return;
    const [latest, ...rest] = closedTabs;
    setClosedTabs(rest);
    setTabs((prev) => [...prev, latest]);
    setActiveTabId(latest.id);
  }, [closedTabs]);

  const togglePinTab = (tabId: string) => {
    setTabs((prev) => {
      const updated = prev.map((t) => (t.id === tabId ? { ...t, pinned: !t.pinned } : t));
      return [...updated.filter((t) => t.pinned), ...updated.filter((t) => !t.pinned)];
    });
  };

  const toggleMuteTab = (tabId: string) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, muted: !t.muted } : t)));
  };

  const duplicateTab = (tab: BrowserTab) => {
    const clone: BrowserTab = { ...tab, id: `tab-${Date.now()}`, pinned: false };
    setTabs((prev) => [...prev, clone]);
    setActiveTabId(clone.id);
  };

  const switchWorkspace = useCallback(
    (nextId: WorkspaceId) => {
      if (nextId === activeWorkspace) return;
      const currentSnapshot: WorkspaceProfileSnapshot = {
        tabs,
        activeTabId,
        closedTabs,
        shortcuts,
        bookmarks,
        history,
      };
      const targetSnapshot = workspaceProfiles[nextId] || buildDefaultWorkspaceSnapshot(nextId);
      setWorkspaceProfiles((prev) => ({
        ...prev,
        [activeWorkspace]: currentSnapshot,
      }));
      const nextTabs = targetSnapshot.tabs.length > 0 ? targetSnapshot.tabs : [makeTab('home', 'eclipse://home', 'Home')];
      setTabs(nextTabs);
      setActiveTabId(targetSnapshot.activeTabId || nextTabs[0].id);
      setClosedTabs(targetSnapshot.closedTabs || []);
      setShortcuts(sanitizeQuickShortcuts(targetSnapshot.shortcuts || DEFAULT_SHORTCUTS));
      setBookmarks(targetSnapshot.bookmarks || []);
      setHistory(targetSnapshot.history || []);
      setActiveWorkspace(nextId);
      setIsRenamingWorkspace(false);
      const label = workspaceNames[nextId] || DEFAULT_WORKSPACE_LABELS[nextId] || 'Desktop';
      showToast(`Switched to ${label}`);
    },
    [activeWorkspace, tabs, activeTabId, closedTabs, shortcuts, bookmarks, history, workspaceProfiles, workspaceNames, showToast]
  );

  const commitWorkspaceRename = useCallback(() => {
    const fallbackName = DEFAULT_WORKSPACE_LABELS[activeWorkspace] || 'Desktop';
    const cleaned = workspaceDraftName.trim().slice(0, 32) || fallbackName;
    setWorkspaceNames((prev) => ({ ...prev, [activeWorkspace]: cleaned }));
    setIsRenamingWorkspace(false);
    showToast(`Desktop renamed to "${cleaned}"`);
  }, [workspaceDraftName, activeWorkspace, showToast]);

  const createWorkspace = useCallback(() => {
    const newId: WorkspaceId = `desktop-${Date.now().toString(36)}`;
    let num = workspaceOrder.length + 1;
    const existingNames = new Set(Object.values(workspaceNames));
    while (existingNames.has(`Desktop ${num}`)) num += 1;
    const newName = `Desktop ${num}`;
    const currentSnapshot: WorkspaceProfileSnapshot = {
      tabs,
      activeTabId,
      closedTabs,
      shortcuts,
      bookmarks,
      history,
    };
    const freshSnapshot = buildDefaultWorkspaceSnapshot(newId);
    setWorkspaceProfiles((prev) => ({
      ...prev,
      [activeWorkspace]: currentSnapshot,
      [newId]: freshSnapshot,
    }));
    setWorkspaceNames((prev) => ({ ...prev, [newId]: newName }));
    setWorkspaceOrder((prev) => [...prev, newId]);
    setTabs(freshSnapshot.tabs);
    setActiveTabId(freshSnapshot.activeTabId);
    setClosedTabs([]);
    setShortcuts(freshSnapshot.shortcuts);
    setBookmarks(freshSnapshot.bookmarks);
    setHistory([]);
    setActiveWorkspace(newId);
    setIsRenamingWorkspace(false);
    showToast(`Created ${newName}`);
  }, [workspaceOrder.length, workspaceNames, activeWorkspace, tabs, activeTabId, closedTabs, shortcuts, bookmarks, history, showToast]);

  const deleteWorkspace = useCallback(
    (targetId: WorkspaceId) => {
      if (workspaceOrder.length <= 1) return;
      const nextOrder = workspaceOrder.filter((id) => id !== targetId);
      const removedName = workspaceNames[targetId] || DEFAULT_WORKSPACE_LABELS[targetId] || 'Desktop';
      if (targetId === activeWorkspace && nextOrder[0]) {
        const nextId = nextOrder[0];
        const targetSnapshot = workspaceProfiles[nextId] || buildDefaultWorkspaceSnapshot(nextId);
        const nextTabs = targetSnapshot.tabs.length > 0 ? targetSnapshot.tabs : [makeTab('home', 'eclipse://home', 'Home')];
        setTabs(nextTabs);
        setActiveTabId(targetSnapshot.activeTabId || nextTabs[0].id);
        setClosedTabs(targetSnapshot.closedTabs || []);
        setShortcuts(sanitizeQuickShortcuts(targetSnapshot.shortcuts || DEFAULT_SHORTCUTS));
        setBookmarks(targetSnapshot.bookmarks || []);
        setHistory(targetSnapshot.history || []);
        setActiveWorkspace(nextId);
      }
      setWorkspaceOrder(nextOrder);
      setWorkspaceProfiles((prev) => {
        const copy = { ...prev };
        delete copy[targetId];
        return copy;
      });
      setWorkspaceNames((prev) => {
        const copy = { ...prev };
        delete copy[targetId];
        return copy;
      });
      setIsRenamingWorkspace(false);
      showToast(`Removed ${removedName}`);
    },
    [workspaceOrder, workspaceNames, activeWorkspace, workspaceProfiles, showToast]
  );

  const fetchNewUrl = useCallback(async () => {
    try {
      const resp = await fetch('/api/cloak/fetch-url');
      const data = await resp.json();
      applyUrlMask(data.slug);
      showToast(`URL cloaked to ${data.slug}`);
      return data as { slug: string; label: string };
    } catch {
      const fallback = `/study/module-${Math.floor(100 + Math.random() * 900)}`;
      applyUrlMask(fallback);
      showToast(`URL cloaked to ${fallback}`);
      return { slug: fallback, label: 'Study Module' };
    }
  }, [showToast]);

  const applyCloakPreset = useCallback(
    (presetId: string) => {
      const preset = CLOAK_PRESETS.find((p) => p.id === presetId) || CLOAK_PRESETS[0];
      updateSettings({
        activeCloakId: preset.id,
        customCloakTitle: preset.title,
        customCloakIcon: '',
      });
      applyUrlMask(preset.path);
      showToast(`Tab disguised as ${preset.name}`);
    },
    [updateSettings, showToast]
  );

  // Share Notification Handlers
  const clearNotification = useCallback(
    async (notifId: string) => {
      setDismissedNotifIds((prev) => [...prev, notifId]);
      if (!authToken) return;
      try {
        await fetch('/api/share/clear', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ id: notifId }),
        });
        setCurrentUser((prev) =>
          prev ? { ...prev, notifications: prev.notifications.filter((n) => n.id !== notifId) } : prev
        );
      } catch {}
    },
    [authToken]
  );

  const openShareNotification = useCallback(
    (notif: ShareNotification) => {
      clearNotification(notif.id);
      if (notif.kind === 'movie' && notif.payload?.movie) {
        setPendingSharedMovie(notif.payload.movie as MovieItem);
        openSection('movies');
      } else if (notif.kind === 'youtube' && notif.payload?.video) {
        setPendingSharedVideo(notif.payload.video as YouTubeVideo);
        openSection('youtube');
      } else if (notif.kind === 'music' && notif.payload?.track) {
        playTrack(notif.payload.track as MusicTrack);
        openSection('music');
      } else if (notif.kind === 'chess_review' || notif.kind === 'chess_challenge' || notif.kind === 'coins') {
        openSection('casino');
      }
    },
    [clearNotification, openSection, playTrack]
  );

  const triggerPanicToggle = useCallback(
    (forceActivate?: boolean) => {
      setPanicActive((prev) => {
        const next = typeof forceActivate === 'boolean' ? forceActivate : !prev;
        if (next) {
          const panicInfo = getPanicSiteInfo(settings.decoyTemplate, settings.panicSiteUrl);
          applyDocumentCloak(panicInfo.title, panicInfo.favicon);
          if (settings.panicOpenExternal !== false && panicInfo.url) {
            try {
              window.open(panicInfo.url, '_blank', 'noopener');
            } catch {}
          }
        }
        return next;
      });
    },
    [settings.decoyTemplate, settings.panicSiteUrl, settings.panicOpenExternal]
  );

  // Global Keyboard Shortcuts
  useEffect(() => {
    if (!portalUnlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        reopenClosedTab();
        return;
      }
      const targetTag = (e.target as HTMLElement)?.tagName;
      if (targetTag !== 'INPUT' && targetTag !== 'TEXTAREA') {
        if (e.key === settings.panicKey) {
          e.preventDefault();
          triggerPanicToggle();
          return;
        }
      }
      if (e.key === 'Escape') {
        const now = Date.now();
        if (now - lastEscRef.current < 380) {
          triggerPanicToggle();
        }
        lastEscRef.current = now;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [portalUnlocked, settings.panicKey, reopenClosedTab, triggerPanicToggle]);

  const navItems: Array<{ id: SectionId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'youtube', label: 'Stream', icon: Play },
    { id: 'music', label: 'Music', icon: MusicNavIcon },
    { id: 'movies', label: 'Movies', icon: Film },
    { id: 'games', label: 'Games', icon: Gamepad2 },
    { id: 'chess', label: 'Chess.go', icon: Crown },
    { id: 'casino', label: 'Casino', icon: Coins },
    { id: 'ai', label: 'AI', icon: Sparkles },
    { id: 'weather', label: 'Weather', icon: CloudSun },
    { id: 'cloak', label: 'Cloak', icon: Shield },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const activeNotif = (currentUser?.notifications || []).find((n) => !dismissedNotifIds.includes(n.id));

  const aiUserContext = useMemo(() => {
    const parts: string[] = [];
    parts.push(`Signed-in user: ${currentUser ? `@${currentUser.displayName}` : 'Guest'}`);
    if (currentUser) {
      parts.push(
        `Chess.go Rating: ${currentUser.elo || 400} (Rapid ${currentUser.rapidElo || currentUser.elo || 400}, Blitz ${currentUser.blitzElo || currentUser.elo || 400}), Puzzle Rating: ${currentUser.puzzleRating || 400}, Coins: ${currentUser.coins || 0}`
      );
      const solvedCnt = currentUser.progress?.chessPuzzlesSolved || 0;
      const lessonCnt = currentUser.progress?.chessLessonsCompleted?.length || 0;
      if (solvedCnt > 0 || lessonCnt > 0) {
        parts.push(`Chess Progress: ${solvedCnt} puzzles solved, ${lessonCnt} lessons completed`);
      }
    }
    const ytEntries = Object.entries(ytAffinity)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k]) => k.replace(/^(ch|cat|kw):/, ''));
    if (ytEntries.length > 0) {
      parts.push(`Liked Stream interests/channels: ${ytEntries.join(', ')}`);
    }
    try {
      const ytProfileRaw = localStorage.getItem('eclipse_yt_profile_v1');
      if (ytProfileRaw) {
        const ytProf = JSON.parse(ytProfileRaw);
        const topInterests = Object.entries((ytProf.interestWeights || {}) as Record<string, number>)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([k]) => k);
        if (topInterests.length > 0) {
          parts.push(`Top Stream topics: ${topInterests.join(', ')}`);
        }
        const likedCount = Array.isArray(ytProf.likedVideos) ? ytProf.likedVideos.length : 0;
        const subCount = Array.isArray(ytProf.subscribedChannels) ? ytProf.subscribedChannels.length : 0;
        if (likedCount > 0 || subCount > 0) {
          parts.push(`Stream stats: ${likedCount} liked videos, ${subCount} subscriptions`);
        }
      }
    } catch {}
    if (movieHistory.length > 0) {
      const recentMovies = movieHistory
        .slice(0, 5)
        .map((m) => `${m.title}${m.genre ? ` (${m.genre})` : ''}`);
      parts.push(`Recently watched movies/shows: ${recentMovies.join(', ')}`);
    }
    if (musicLiked.length > 0) {
      const likedSongs = musicLiked.slice(0, 5).map((t) => `${t.title} by ${t.artist}`);
      parts.push(`Liked music tracks: ${likedSongs.join(', ')}`);
    }
    return parts.join(' | ');
  }, [currentUser, ytAffinity, movieHistory, musicLiked]);

  const handleGateAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateErr(null);
    const uname = gateUsername.trim();
    if (uname.length < 2) {
      setGateErr('Username must be at least 2 characters.');
      return;
    }
    if (gatePassword.length < 4) {
      setGateErr('Password must be at least 4 characters.');
      return;
    }
    if (gateAuthMode === 'signup' && gatePassword !== gateConfirm) {
      setGateErr('Passwords do not match.');
      return;
    }
    setGateBusy(true);
    try {
      const endpoint = gateAuthMode === 'signin' ? '/api/auth/login' : '/api/auth/register';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: uname, password: gatePassword }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.token || !data.user) {
        setGateErr(data.error || 'Authentication failed.');
      } else {
        handleAuthSuccess(data.token, data.user);
        setAuthGateDone(true);
      }
    } catch {
      setGateErr('Network error while connecting to Eclipze.');
    } finally {
      setGateBusy(false);
    }
  };

  if (!portalUnlocked) {
    return <HcpssPortalGate onVerified={() => setPortalUnlocked(true)} />;
  }

  if (!authGateDone) {
    return (
      <div
        style={{
          ['--eclipze-accent' as string]: activeAccent,
          ['--eclipze-accent-2' as string]: activeAccent2,
          ['--eclipze-accent-rgb' as string]: activeAccentRgb,
          ['--eclipse-accent' as string]: activeAccent,
        }}
        className={`min-h-screen flex items-center justify-center bg-slate-950 text-white p-4 relative overflow-hidden ${
          settings.moreAnimations !== false && !settings.reducedMotion ? 'more-animations-mode' : ''
        }`}
      >
        <CosmicBackdrop backdrop={settings.backdrop} skin={settings.themeSkin} darkMode={true} />
        <div className="relative z-10 w-full max-w-md rounded-2xl bg-[#11111b]/95 border border-white/15 shadow-2xl backdrop-blur-xl overflow-hidden animate-eclipze-pop">
          <div className="px-6 pt-6 pb-4 border-b border-white/10 flex items-center gap-3">
            <EclipseLogo size={40} />
            <div>
              <h1 className="text-xl font-bold text-white">Welcome to Eclipze</h1>
              <p className="text-xs text-slate-400">
                Sign in to sync coins, Chess ELO, playlists &amp; YouTube feed, or jump right in as Guest.
              </p>
            </div>
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black/40 border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setGateAuthMode('signin');
                  setGateErr(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  gateAuthMode === 'signin' ? 'eclipze-accent-bg text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setGateAuthMode('signup');
                  setGateErr(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  gateAuthMode === 'signup' ? 'eclipze-accent-bg text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Create Account
              </button>
            </div>

            <form onSubmit={handleGateAuthSubmit} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Username</label>
                <input
                  type="text"
                  value={gateUsername}
                  onChange={(e) => setGateUsername(e.target.value)}
                  placeholder="Choose or enter username"
                  autoComplete="username"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white focus:outline-none focus:border-[var(--eclipze-accent)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Password</label>
                <input
                  type="password"
                  value={gatePassword}
                  onChange={(e) => setGatePassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={gateAuthMode === 'signin' ? 'current-password' : 'new-password'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white focus:outline-none focus:border-[var(--eclipze-accent)]"
                />
              </div>

              {gateAuthMode === 'signup' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">Confirm Password</label>
                  <input
                    type="password"
                    value={gateConfirm}
                    onChange={(e) => setGateConfirm(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white focus:outline-none focus:border-[var(--eclipze-accent)]"
                  />
                </div>
              )}

              {gateErr && (
                <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
                  {gateErr}
                </div>
              )}

              <button
                type="submit"
                disabled={gateBusy}
                className="w-full py-2.5 rounded-xl eclipze-accent-bg hover:opacity-95 disabled:opacity-50 text-white text-sm font-semibold transition-all"
              >
                {gateBusy
                  ? 'Connecting...'
                  : gateAuthMode === 'signin'
                    ? 'Sign In & Enter Eclipze'
                    : 'Create Account & Enter Eclipze'}
              </button>
            </form>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-white/10" />
              <span className="shrink mx-3 text-[11px] text-slate-500 uppercase tracking-wider">or</span>
              <div className="flex-grow border-t border-white/10" />
            </div>

            <button
              type="button"
              onClick={() => setAuthGateDone(true)}
              className="w-full py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 text-slate-100 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              Continue as Guest
              <ArrowRight className="w-4 h-4 eclipze-accent-text" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isLightsOffActive = cinemaLightsOff && activeTab?.section === 'movies';
  const cursorClass =
    settings.equippedCursor === 'cosmic'
      ? 'cursor-cosmic'
      : settings.equippedCursor === 'crosshair'
        ? 'cursor-crosshair'
        : settings.equippedCursor === 'blade'
          ? 'cursor-blade'
          : '';
  const frameRingClass =
    settings.equippedFrame === 'crown'
      ? 'ring-2 ring-amber-400/90'
      : settings.equippedFrame === 'flame'
        ? 'ring-2 ring-rose-500/90'
        : settings.equippedFrame === 'cyber'
          ? 'ring-2 ring-cyan-400/90'
          : settings.equippedFrame === 'corona'
            ? 'ring-2 ring-[var(--eclipze-accent)]'
            : '';

  return (
    <div
      style={{
        ['--eclipze-accent' as string]: activeAccent,
        ['--eclipze-accent-2' as string]: activeAccent2,
        ['--eclipze-accent-rgb' as string]: activeAccentRgb,
        ['--eclipse-accent' as string]: activeAccent,
        ['--eclipse-topbar-h' as string]: isTabFullscreen ? '0px' : '52px',
      }}
      className={`min-h-screen flex bg-slate-50 ${activeSkinBg} text-slate-900 dark:text-slate-100 transition-colors ${
        settings.dyslexiaFont ? 'dyslexia-mode' : ''
      } ${settings.highContrast ? 'high-contrast-mode' : ''} ${settings.reducedMotion ? 'reduced-motion-mode' : ''} ${
        settings.moreAnimations !== false && !settings.reducedMotion ? 'more-animations-mode' : ''
      } ${cursorClass} ${isLightsOffActive ? 'eclipze-lights-off' : ''}`}
    >
      <CosmicBackdrop backdrop={settings.backdrop} skin={settings.themeSkin} darkMode={settings.darkMode} />

      {/* Left Vertical Rail (hidden in Tab Fullscreen) */}
      {!isTabFullscreen && (
      <aside
        style={!isLightsOffActive && settings.darkMode ? { borderColor: `rgba(${activeAccentRgb}, 0.22)` } : undefined}
        className={`sticky top-0 h-screen z-30 self-start ${
          settings.compactRail ? 'w-12' : 'w-14 sm:w-16'
        } shrink-0 flex flex-col items-center py-3 gap-1.5 backdrop-blur-md border-r transition-all ${
          isCrimson
            ? 'bg-[#120b15]/95 border-[#fa1e4e]/35'
            : 'bg-white/90 dark:bg-[#0d0d16]/90 border-slate-200 dark:border-white/[0.08]'
        }`}
      >
        <button
          onClick={() => openSection('home')}
          className="w-10 h-10 rounded-xl flex items-center justify-center mb-1.5 hover:scale-105 transition-transform"
          title="Eclipze Home"
        >
          <EclipseLogo size={36} />
        </button>

        <nav className="flex-1 flex flex-col items-center gap-1 w-full px-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab?.section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => openSection(item.id)}
                title={item.label}
                style={active ? { backgroundColor: 'var(--eclipse-accent)' } : undefined}
                className={`w-full aspect-square max-w-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 ${
                  active
                    ? 'text-white shadow-md'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {!settings.compactRail && <span className="text-[9px] font-medium leading-none">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="flex flex-col items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-white/[0.08]">
          {settings.pinCode && (
            <button
              onClick={() => setLocked(true)}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-[var(--eclipze-accent-2)] hover:bg-slate-100 dark:hover:bg-white/10"
              title="Lock Session"
            >
              <Lock className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => updateSettings({ darkMode: !settings.darkMode })}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
            title={settings.darkMode ? 'Switch to Light Mode' : 'Enable Secure Dark Mode'}
          >
            {settings.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </aside>
      )}

      {/* Main Browser Chrome & Viewport */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        {isTabFullscreen && (
          <button
            onClick={toggleTabFullscreen}
            className="fixed right-0 top-1/2 -translate-y-1/2 z-50 inline-flex items-center gap-1.5 px-2.5 py-2.5 rounded-l-xl bg-black/80 hover:bg-black/95 text-white border border-r-0 border-white/20 backdrop-blur-md text-xs font-semibold shadow-2xl transition-opacity opacity-65 hover:opacity-100 eclipze-important-btn"
            title="Exit Tab Fullscreen"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        )}
        {/* Multi-Tab Strip + Consolidated Workspace / Social / Utility Controls */}
        {!isTabFullscreen && (
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 px-2.5 sm:px-3 h-[52px] bg-white/85 dark:bg-[#0d0d16]/85 border-b border-slate-200 dark:border-white/[0.08] backdrop-blur-md">
          {/* Compact Session Workspace Switcher + Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto flex-1 min-w-0 py-1 no-scrollbar">
            <div
              className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 shrink-0"
              title="Switch or rename isolated workspace desktop"
            >
              <Layers className="w-3.5 h-3.5 eclipze-accent-text shrink-0" />
              {isRenamingWorkspace ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitWorkspaceRename();
                  }}
                  className="inline-flex items-center gap-1"
                >
                  <input
                    type="text"
                    autoFocus
                    maxLength={32}
                    value={workspaceDraftName}
                    onChange={(e) => setWorkspaceDraftName(e.target.value)}
                    onBlur={commitWorkspaceRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setIsRenamingWorkspace(false);
                      }
                    }}
                    placeholder={DEFAULT_WORKSPACE_LABELS[activeWorkspace] || 'Desktop'}
                    aria-label="Desktop custom name"
                    className="w-32 bg-white dark:bg-black/40 border border-[var(--eclipze-accent)] rounded-md px-1.5 py-0.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    onMouseDown={(e) => e.preventDefault()}
                    className="p-0.5 text-emerald-500 hover:text-emerald-400"
                    title="Save desktop name"
                    aria-label="Save desktop name"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <>
                  <select
                    value={activeWorkspace}
                    onChange={(e) => switchWorkspace(e.target.value as WorkspaceId)}
                    aria-label="Desktop switcher"
                    className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer pr-0.5"
                  >
                    {workspaceOrder.map((id, i) => (
                      <option key={id} value={id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                        {workspaceNames[id] || DEFAULT_WORKSPACE_LABELS[id] || (i === 0 ? 'Desktop' : `Desktop ${i + 1}`)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setWorkspaceDraftName(workspaceNames[activeWorkspace] || DEFAULT_WORKSPACE_LABELS[activeWorkspace] || 'Desktop');
                      setIsRenamingWorkspace(true);
                    }}
                    className="p-0.5 rounded text-slate-400 hover:text-[var(--eclipze-accent-2)] transition-colors"
                    title="Rename current desktop"
                    aria-label="Rename current desktop"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={createWorkspace}
                    className="p-0.5 rounded text-slate-400 hover:text-[var(--eclipze-accent-2)] transition-colors"
                    title="Add new desktop"
                    aria-label="Add new desktop"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  {workspaceOrder.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteWorkspace(activeWorkspace)}
                      className="p-0.5 rounded text-slate-400 hover:text-rose-500 transition-colors"
                      title="Delete current desktop"
                      aria-label="Delete current desktop"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </>
              )}
            </div>

            {tabs.map((t) => {
              const isActive = t.id === activeTab?.id;
              return (
                <div
                  key={t.id}
                  className={`group flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs border transition-colors shrink-0 max-w-[180px] ${
                    isActive
                      ? 'bg-slate-100 dark:bg-white/[0.09] border-slate-300 dark:border-white/15 text-slate-900 dark:text-white font-semibold'
                      : 'bg-transparent border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <button onClick={() => setActiveTabId(t.id)} className="truncate text-left flex-1 min-w-0">
                    {t.title}
                  </button>
                  <button
                    onClick={() => toggleMuteTab(t.id)}
                    className={`opacity-0 group-hover:opacity-100 transition-opacity ${t.muted ? 'opacity-100 text-amber-500' : 'text-slate-400'}`}
                    title={t.muted ? 'Unmute tab audio' : 'Mute tab audio'}
                  >
                    {t.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  </button>
                  <button
                    onClick={() => togglePinTab(t.id)}
                    className={`opacity-0 group-hover:opacity-100 transition-opacity ${t.pinned ? 'opacity-100 eclipze-accent-text' : 'text-slate-400'}`}
                    title={t.pinned ? 'Unpin tab' : 'Pin tab'}
                  >
                    <Pin className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => duplicateTab(t)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-slate-200"
                    title="Duplicate tab"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button onClick={() => closeTab(t.id)} className="text-slate-400 hover:text-rose-500" title="Close tab">
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            <button
              onClick={() => createNewTab('home')}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
              title="New Tab"
            >
              <Plus className="w-4 h-4" />
            </button>

            {closedTabs.length > 0 && (
              <button
                onClick={reopenClosedTab}
                className="p-1.5 rounded-lg text-slate-500 hover:text-[var(--eclipze-accent-2)] hover:bg-slate-100 dark:hover:bg-white/10 shrink-0"
                title="Reopen closed tab (Ctrl+Shift+T)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right Grouped Utility Controls (Zero Clutter) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 p-0.5">
              <button
                onClick={() => setSocialOpen(true)}
                className="relative inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10 whitespace-nowrap"
                title="Friends, Live Chat & Coin Gifting"
              >
                <Users className="w-3.5 h-3.5 eclipze-accent-text" />
                <span className="hidden lg:inline">Friends</span>
                {friendRequests.length > 0 && (
                  <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {friendRequests.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setAccountModalOpen(true)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-semibold text-slate-800 dark:text-white hover:bg-white dark:hover:bg-white/10 whitespace-nowrap ${frameRingClass}`}
                title="Site-Wide Account & Sync"
              >
                {currentUser?.isOwner ? (
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                )}
                {settings.equippedNameTag && (
                  <span className="px-1.5 py-0.5 rounded eclipze-accent-soft text-[10px] font-extrabold eclipze-accent-text">
                    [{settings.equippedNameTag}]
                  </span>
                )}
                {currentUser ? (
                  <span className="tabular-nums">
                    @{currentUser.displayName} · {currentUser.coins.toLocaleString()}
                  </span>
                ) : (
                  <span>Sign In</span>
                )}
              </button>
            </div>

            {activeTab?.muted && (
              <button
                onClick={() => toggleMuteTab(activeTab.id)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 text-[11px] font-semibold whitespace-nowrap shrink-0"
                title="This tab is muted — click to unmute audio"
              >
                <VolumeX className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Muted</span>
              </button>
            )}

            <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 p-0.5">
              <button
                onClick={() => {
                  if (!activeTab) return;
                  if (activeTab.section === 'youtube') {
                    setYtRefreshNonces((prev) => ({
                      ...prev,
                      [activeTab.id]: (prev[activeTab.id] || 0) + 1,
                    }));
                    return;
                  }
                  setTabReloadNonces((prev) => ({
                    ...prev,
                    [activeTab.id]: (prev[activeTab.id] || 0) + 1,
                  }));
                  showToast(`Refreshed ${activeTab.title || 'current tab'}`);
                }}
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10"
                title="Refresh active tab only"
              >
                <RotateCw className="w-3.5 h-3.5 text-cyan-500" />
              </button>

              <button
                onClick={() => setDownloadsOpen(true)}
                className="relative p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10"
                title="Downloads & Saved Files"
              >
                <FolderDown className="w-3.5 h-3.5 eclipze-accent-text" />
                {downloads.length > 0 && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full eclipze-accent-bg" />
                )}
              </button>

              <button
                onClick={toggleTabFullscreen}
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/10"
                title="Fullscreen current tab"
              >
                {isTabFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5 eclipze-accent-text" />}
              </button>
            </div>

            <button
              onClick={() => triggerPanicToggle(true)}
              className="eclipze-important-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0"
              title={`Instant Panic Decoy (${settings.panicKey})`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Decoy</span>
            </button>
          </div>
        </header>
        )}

        {/* Active Section Content */}
        <main
          key={`${activeTab?.id || 'main'}-${activeTab ? tabReloadNonces[activeTab.id] || 0 : 0}`}
          className={`flex-1 min-w-0 ${currentTrack && !isTabFullscreen ? 'pb-16' : ''}`}
        >
          {(activeTab?.section === 'home' || activeTab?.section === 'browser') &&
            !activeTab.searchQuery &&
            (!activeTab.url || activeTab.url.startsWith('eclipse://')) && (
              <HomeView
                settings={settings}
                shortcuts={shortcuts}
                latencyMs={latencyMs}
                accountCoins={currentUser ? currentUser.coins : null}
                onPing={checkPing}
                onSearchOrNavigate={(input, engineOverride) => {
                  const eng = (engineOverride || settings.searchEngine) as SearchEngineId;
                  const trimmed = input.trim();
                  const isExplicitUrl = isBareHostOrUrl(trimmed);
                  if (!isExplicitUrl && settings.browserSearchMode === 'clean-search') {
                    handleSearchTab(activeTab.id, trimmed, eng);
                  } else {
                    const url = normalizeInputToUrl(trimmed, eng, settings.forceHttps);
                    navigateTab(activeTab.id, url);
                  }
                }}
                onOpenSection={openSection}
                onAddShortcut={(sc) => setShortcuts((prev) => [...prev, sc])}
                onRemoveShortcut={(id) => setShortcuts((prev) => prev.filter((s) => s.id !== id))}
                onChangeSearchEngine={(eng) => updateSettings({ searchEngine: eng })}
                onFetchNewUrl={fetchNewUrl}
                onOpenCommandPalette={() => setCommandOpen(true)}
                onUpdateSettings={updateSettings}
              />
            )}

          {(activeTab?.section === 'home' || activeTab?.section === 'browser') &&
            Boolean(activeTab.searchQuery || (activeTab.url && !activeTab.url.startsWith('eclipse://'))) && (
              <BrowserView
                tab={activeTab}
                settings={settings}
                bookmarks={bookmarks}
                history={history}
                onNavigateTab={navigateTab}
                onSearchTab={handleSearchTab}
                onBackTab={handleBackTab}
                onForwardTab={handleForwardTab}
                onUpdateTab={(id, patch) => setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))}
                onChangeSearchEngine={(eng) => updateSettings({ searchEngine: eng })}
                onChangeProxyNode={(node) => updateSettings({ proxyNode: node })}
                onToggleSearchMode={(mode) => updateSettings({ browserSearchMode: mode })}
                onToggleBookmark={(title, url) => {
                  if (!url || url.startsWith('eclipse://')) return;
                  setBookmarks((prev) =>
                    prev.some((b) => b.url === url)
                      ? prev.filter((b) => b.url !== url)
                      : [{ id: `bm-${Date.now()}`, title, url, createdAt: Date.now() }, ...prev]
                  );
                }}
                onClearHistory={() => setHistory([])}
                onRemoveHostHistory={(host) =>
                  setHistory((prev) => prev.filter((item) => !item.url.toLowerCase().includes(host.toLowerCase())))
                }
                onOpenInNewTab={(url) => {
                  const nt = makeTab('home', url, url, settings.defaultTransport);
                  setTabs((prev) => [...prev, nt]);
                  setActiveTabId(nt.id);
                  navigateTab(nt.id, url);
                }}
                downloadsCount={downloads.length}
                onOpenDownloads={() => setDownloadsOpen(true)}
                onRecordDownload={(rec) => setDownloads((prev) => [rec, ...prev].slice(0, 30))}
                onGoHome={() => openSection('home')}
                onNotify={showToast}
              />
            )}

          {activeTab?.section === 'youtube' && (
            <YouTubeView
              refreshSignal={ytRefreshNonces[activeTab.id] || 0}
              incognito={settings.incognito}
              youtubeEngine={settings.youtubeEngine}
              onChangeYoutubeEngine={(eng) => updateSettings({ youtubeEngine: eng })}
              ytAffinity={ytAffinity}
              onTrackWatch={(video, weight = 1) => {
                setYtAffinity((prev) => {
                  const next = { ...prev };
                  if (video.channel) {
                    const chKey = `ch:${video.channel}`;
                    next[chKey] = (next[chKey] || 0) + weight;
                  }
                  if (video.category) {
                    const catKey = `cat:${video.category}`;
                    next[catKey] = (next[catKey] || 0) + weight;
                  }
                  const stopWords = new Set([
                    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'about', 'what',
                    'when', 'where', 'how', 'why', 'into', 'over', 'after', 'best', 'official',
                    'video', 'videos', 'full', 'part', 'episode', 'live', 'shorts', 'watch', 'new',
                  ]);
                  const words = String(video.title || '')
                    .toLowerCase()
                    .replace(/[^a-z0-9\s]/g, ' ')
                    .split(/\s+/)
                    .filter((w) => w.length >= 4 && !stopWords.has(w))
                    .slice(0, 4);
                  const kwWeight = Math.max(1, Math.round(weight / 2));
                  for (const w of words) {
                    const kwKey = `kw:${w}`;
                    next[kwKey] = (next[kwKey] || 0) + kwWeight;
                  }
                  return next;
                });
              }}
              onShareVideo={(video) =>
                setShareItem({
                  kind: 'youtube',
                  title: video.title,
                  subtitle: video.channel,
                  payload: { video },
                })
              }
              initialVideo={pendingSharedVideo}
              onClearInitialVideo={() => setPendingSharedVideo(null)}
              onPopToMiniPlayer={(p) => {
                setMiniPlayer(p);
                showToast('YouTube moved to floating Mini-Player');
              }}
            />
          )}

          {activeTab?.section === 'music' && (
            <MusicView
              currentTrack={currentTrack}
              isPlaying={musicPlaying}
              queue={musicQueue}
              shuffle={musicShuffle}
              shuffleMode={musicShuffleMode}
              sourceContext={musicSourceContext}
              repeatMode={musicRepeat}
              volume={musicVol}
              muted={musicMuted}
              progressSec={musicProgress}
              durationSec={musicDuration}
              likedTracks={musicLiked}
              playlists={musicPlaylists}
              onPlayTrack={playTrack}
              onTogglePlay={() => setMusicPlaying((p) => !p)}
              onNext={() => handleNextTrack(true)}
              onPrev={handlePrevTrack}
              onToggleShuffle={cycleMusicShuffleMode}
              onCycleRepeat={() =>
                setMusicRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
              }
              onVolumeChange={setMusicVol}
              onToggleMute={() => setMusicMuted((m) => !m)}
              onSeek={handleSeekMusic}
              onToggleLike={toggleLikeTrack}
              onCreatePlaylist={createMusicPlaylist}
              onAddToPlaylist={addToMusicPlaylist}
              onRemoveFromPlaylist={removeFromMusicPlaylist}
              onDeletePlaylist={deleteMusicPlaylist}
              onUpdatePlaylist={updateMusicPlaylist}
              onSetQueue={setMusicQueue}
              onTogglePinPlaylist={togglePinMusicPlaylist}
              onInsertPlaylist={insertMusicPlaylist}
              expandNowPlayingSignal={expandNowPlayingSignal}
              tasteVersion={musicTasteVersion}
              onVideoModeChange={setMusicVideoModeActive}
              onShareTrack={(track) =>
                setShareItem({
                  kind: 'music',
                  title: track.title,
                  subtitle: track.artist,
                  payload: { track },
                })
              }
            />
          )}

          {activeTab?.section === 'movies' && (
            <MoviesView
              watchlist={movieWatchlist}
              watchedHistory={movieHistory}
              lightsOff={cinemaLightsOff}
              onLightsOffChange={setCinemaLightsOff}
              onToggleWatchlist={(id) =>
                setMovieWatchlist((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
              }
              onTrackWatch={(movie) =>
                setMovieHistory((prev) => {
                  const existing = prev.find((x) => x.id === movie.id);
                  const entry: MovieWatchRecord = {
                    id: movie.id,
                    imdbId: movie.imdbId,
                    title: movie.title,
                    genre: movie.genre,
                    director: movie.director,
                    cast: movie.cast,
                    mediaType: movie.mediaType || 'movie',
                    year: movie.year,
                    poster: movie.poster,
                    episode: existing?.episode || 1,
                    watchSeconds: existing?.watchSeconds || 0,
                    durationSeconds: existing?.durationSeconds,
                    lastPositionSeconds: existing?.lastPositionSeconds,
                    at: Date.now(),
                  };
                  return [entry, ...prev.filter((x) => x.id !== movie.id)].slice(0, 40);
                })
              }
              onTrackWatchProgress={(movie, deltaSeconds, episodeNum, positionSeconds, durationSeconds) =>
                setMovieHistory((prev) => {
                  const existing = prev.find((x) => x.id === movie.id);
                  const nextSeconds = (existing?.watchSeconds || 0) + Math.max(0, deltaSeconds);
                  const entry: MovieWatchRecord = {
                    id: movie.id,
                    imdbId: movie.imdbId,
                    title: movie.title,
                    genre: movie.genre,
                    director: movie.director,
                    cast: movie.cast,
                    mediaType: movie.mediaType || 'movie',
                    year: movie.year,
                    poster: movie.poster,
                    episode: episodeNum ?? existing?.episode ?? 1,
                    watchSeconds: nextSeconds,
                    durationSeconds: durationSeconds ?? existing?.durationSeconds,
                    lastPositionSeconds: positionSeconds ?? existing?.lastPositionSeconds,
                    at: Date.now(),
                  };
                  return [entry, ...prev.filter((x) => x.id !== movie.id)].slice(0, 40);
                })
              }
              onShareMovie={(movie) =>
                setShareItem({
                  kind: 'movie',
                  title: movie.title,
                  subtitle: `${movie.year} · ${movie.genre}`,
                  payload: { movie },
                })
              }
              initialMovie={pendingSharedMovie}
              onClearInitialMovie={() => setPendingSharedMovie(null)}
              onPopToMiniPlayer={(p) => {
                setMiniPlayer(p);
                showToast('Movie moved to floating Mini-Player');
              }}
            />
          )}

          {activeTab?.section === 'games' && (
            <GamesView
              hasMusicBar={Boolean(currentTrack)}
              initialHighScores={currentUser?.progress?.highScores}
              onSyncHighScores={handleSyncHighScores}
              onLaunchWebGame={(url, title) => {
                const safeTransport = settings.defaultTransport === 'reader' ? 'uv-proxy' : settings.defaultTransport;
                const nt = makeTab('home', url, title || 'Cloud Game', safeTransport);
                setTabs((prev) => [...prev, nt]);
                setActiveTabId(nt.id);
                navigateTab(nt.id, url);
                if (title) {
                  setTabs((prev) => prev.map((t) => (t.id === nt.id ? { ...t, title } : t)));
                }
              }}
            />
          )}

          {activeTab?.section === 'chess' && (
            <ChessGoView
              user={currentUser}
              token={authToken}
              friends={friends}
              isFullscreen={isTabFullscreen}
              onToggleFullscreen={toggleTabFullscreen}
              onUserUpdate={(user) => setCurrentUser(user)}
              onOpenAuth={() => setAccountModalOpen(true)}
              onShareReview={(record: ChessMatchRecord) =>
                setShareItem({
                  kind: 'chess_review',
                  title: `Chess.go Match vs ${record.opponent} (${record.result.toUpperCase()})`,
                  subtitle: `${record.accuracy}% accuracy · ELO ${record.eloAfter}`,
                  payload: { record },
                })
              }
            />
          )}

          {activeTab?.section === 'casino' && (
            <CasinoView
              authToken={authToken}
              currentUser={currentUser}
              friends={friends}
              settings={settings}
              onUpdateSettings={updateSettings}
              onAuthSuccess={handleAuthSuccess}
              onUpdateUser={(user) => setCurrentUser(user)}
              onLogout={handleLogout}
              onOpenAuth={() => setAccountModalOpen(true)}
              onShareChessReview={(record: ChessMatchRecord) =>
                setShareItem({
                  kind: 'chess_review',
                  title: `Chess Match vs ${record.opponent} (${record.result.toUpperCase()})`,
                  subtitle: `${record.accuracy}% accuracy · ELO ${record.eloAfter}`,
                  payload: { record },
                })
              }
              onChallengeFriend={async (friendUsername, wager) => {
                if (!authToken) {
                  setAccountModalOpen(true);
                  return;
                }
                try {
                  await fetch('/api/share/send', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${authToken}`,
                    },
                    body: JSON.stringify({
                      toUsername: friendUsername,
                      kind: 'chess_challenge',
                      title: `Chess Wager Challenge (${wager} coins)`,
                      subtitle: `From @${currentUser?.displayName || 'Player'}`,
                      payload: { wager },
                    }),
                  });
                  showToast(`Challenge sent to @${friendUsername}!`);
                } catch {}
              }}
            />
          )}

          {activeTab?.section === 'ai' && <AiView userContext={aiUserContext} />}

          {activeTab?.section === 'weather' && (
            <WeatherView
              city={settings.weatherCity || 'Los Angeles'}
              unit={settings.weatherUnit || 'fahrenheit'}
              onUpdateWeatherSettings={(city, unit) => updateSettings({ weatherCity: city, weatherUnit: unit })}
            />
          )}

          {activeTab?.section === 'cloak' && (
            <CloakView
              settings={settings}
              onUpdateSettings={updateSettings}
              onApplyPreset={applyCloakPreset}
              onFetchNewUrl={fetchNewUrl}
              onActivatePanic={() => triggerPanicToggle(true)}
              onWipeAllData={() => {
                localStorage.clear();
                setHistory([]);
                setBookmarks([]);
                setShortcuts(DEFAULT_SHORTCUTS);
                setSettings(DEFAULT_SETTINGS);
                setMusicLiked([]);
                setMusicPlaylists([]);
                setYtAffinity({});
                setMovieWatchlist([]);
                setMovieHistory([]);
                showToast('All local session data wiped cleanly.');
              }}
            />
          )}

          {activeTab?.section === 'settings' && (
            <SettingsView
              settings={settings}
              sessionTabsCount={tabs.length}
              bookmarksCount={bookmarks.length}
              historyCount={history.length}
              onUpdateSettings={updateSettings}
              onResetDefaults={() => {
                setSettings(DEFAULT_SETTINGS);
                setShortcuts(DEFAULT_SHORTCUTS);
                showToast('Settings restored to defaults');
              }}
              onExportBackup={() => {
                const payload = JSON.stringify({ settings, shortcuts, bookmarks, musicPlaylists }, null, 2);
                const blob = new Blob([payload], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'eclipze-proxy-backup.json';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
              onImportBackup={(jsonText) => {
                try {
                  const parsed = JSON.parse(jsonText);
                  if (parsed.settings) setSettings(sanitizeSettings(parsed.settings));
                  if (Array.isArray(parsed.shortcuts)) setShortcuts(parsed.shortcuts);
                  if (Array.isArray(parsed.bookmarks)) setBookmarks(parsed.bookmarks);
                  if (Array.isArray(parsed.musicPlaylists)) setMusicPlaylists(parsed.musicPlaylists);
                } catch {}
              }}
            />
          )}
        </main>
      </div>

      {/* Persistent Bottom Music Bar */}
      <PersistentMusicBar
        track={currentTrack}
        isPlaying={musicPlaying}
        shuffle={musicShuffle}
        shuffleMode={musicShuffleMode}
        sourceContext={musicSourceContext}
        repeatMode={musicRepeat}
        volume={musicVol}
        muted={musicMuted}
        tabMuted={Boolean(tabs.some((t) => t.section === 'music' && t.muted))}
        suppressAudio={musicVideoModeActive}
        seekSignal={musicSeekNonce}
        progressSec={musicProgress}
        durationSec={musicDuration}
        isLiked={Boolean(currentTrack && musicLiked.some((t) => t.id === currentTrack.id))}
        onTogglePlay={() => setMusicPlaying((p) => !p)}
        onNext={() => handleNextTrack(true)}
        onPrev={handlePrevTrack}
        onToggleShuffle={cycleMusicShuffleMode}
        onCycleRepeat={() =>
          setMusicRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onVolumeChange={setMusicVol}
        onToggleMute={() => setMusicMuted((m) => !m)}
        onSeek={handleSeekMusic}
        onDurationDetected={(dur) => setMusicDuration(dur)}
        onSyncProgress={(sec) => {
          lastAudioProgressSyncRef.current = Date.now();
          setMusicProgress(sec);
        }}
        onAutoEnded={() => handleNextTrack(false)}
        onToggleLike={() => currentTrack && toggleLikeTrack(currentTrack)}
        onOpenMusic={() => {
          openSection('music');
          setExpandNowPlayingSignal((n) => n + 1);
        }}
        onClose={() => {
          setCurrentTrack(null);
          setMusicPlaying(false);
          setMusicProgress(0);
        }}
      />

      {/* Persistent Floating Mini-Player */}
      <MiniPlayer
        player={miniPlayer}
        hasMusicBar={Boolean(currentTrack)}
        onClose={() => setMiniPlayer(null)}
        onExpand={() => {
          if (!miniPlayer) return;
          openSection(miniPlayer.kind === 'youtube' ? 'youtube' : 'movies');
          setMiniPlayer(null);
        }}
      />

      {/* Account Auth & Sync Modal */}
      <AccountModal
        open={accountModalOpen}
        user={currentUser}
        onClose={() => setAccountModalOpen(false)}
        onAuthSuccess={(user, token) => handleAuthSuccess(token, user)}
        onLogout={handleLogout}
      />

      {/* Friends & Chat Drawer */}
      <SocialOverlay
        open={socialOpen}
        user={currentUser}
        token={authToken}
        friends={friends}
        friendRequests={friendRequests}
        onClose={() => setSocialOpen(false)}
        onRefreshFriends={() => authToken && refreshAccountSession(authToken, false)}
        onUserUpdate={(u) => setCurrentUser(u)}
        onOpenAuth={() => {
          setSocialOpen(false);
          setAccountModalOpen(true);
        }}
      />

      {/* Share to Friend Modal */}
      <ShareToFriendModal
        item={shareItem}
        friends={friends}
        token={authToken}
        onClose={() => setShareItem(null)}
        onOpenAuth={() => {
          setShareItem(null);
          setAccountModalOpen(true);
        }}
      />

      {/* Ctrl+K Command Palette */}
      <CommandPalette
        open={commandOpen}
        bookmarks={bookmarks}
        onClose={() => setCommandOpen(false)}
        onSelectSection={openSection}
        onNavigateUrl={(url) => navigateTab(activeTab.id, url)}
      />

      {/* Slide-Over Downloads & Saved Files Drawer */}
      <DownloadDrawer
        open={downloadsOpen}
        downloads={downloads}
        onClose={() => setDownloadsOpen(false)}
        onDeleteDownload={(id) => setDownloads((prev) => prev.filter((d) => d.id !== id))}
        onClearAll={() => setDownloads([])}
        onOpenUrl={(url) => {
          const nt = makeTab('home', url, url, settings.defaultTransport);
          setTabs((prev) => [...prev, nt]);
          setActiveTabId(nt.id);
          navigateTab(nt.id, url);
        }}
      />

      {/* Interactive Decoy Panic Mode */}
      {panicActive && (
        <DecoyView
          template={settings.decoyTemplate}
          customSiteUrl={settings.panicSiteUrl}
          onExitDecoy={() => setPanicActive(false)}
        />
      )}

      {/* Optional PIN Lock Screen */}
      {locked && settings.pinCode && <PinLockOverlay expectedPin={settings.pinCode} onUnlock={() => setLocked(false)} />}

      {/* Clickable Pop-up Share Notification Banner */}
      {activeNotif && (
        <div className="fixed top-16 right-4 z-50 max-w-sm rounded-2xl bg-white/95 dark:bg-[#141425]/95 border eclipze-accent-border shadow-2xl backdrop-blur-xl p-3.5 flex items-start gap-3 animate-eclipze-pop">
          <div className="w-9 h-9 rounded-xl eclipze-accent-soft eclipze-accent-text flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold eclipze-accent-text">Shared by @{activeNotif.from}</div>
            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{activeNotif.title}</div>
            {activeNotif.subtitle && <div className="text-[11px] text-slate-500 truncate">{activeNotif.subtitle}</div>}
            <div className="flex items-center gap-2 mt-2">
              <button
                onClick={() => openShareNotification(activeNotif)}
                className="px-3 py-1 rounded-lg eclipze-accent-bg hover:opacity-90 text-white text-[11px] font-semibold"
              >
                Open Now
              </button>
              <button
                onClick={() => clearNotification(activeNotif.id)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast Feedback */}
      {toastMsg && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-lg ${
            currentTrack ? 'bottom-24' : 'bottom-4'
          }`}
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
