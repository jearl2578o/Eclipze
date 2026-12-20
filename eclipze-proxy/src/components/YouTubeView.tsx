import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Play,
  Pause,
  Clock,
  BookmarkPlus,
  BookmarkCheck,
  PictureInPicture2,
  SunMoon,
  Trash2,
  UserCheck,
  ListVideo,
  Tv,
  Plus,
  Home,
  Flame,
  ThumbsUp,
  ThumbsDown,
  ChevronUp,
  ChevronDown,
  SkipForward,
  Repeat,
  Share2,
  Menu,
  MoreVertical,
  MessageSquare,
  Volume2,
  VolumeX,
  X,
  EyeOff,
  Flag,
  Music,
  Send,
  Compass,
  Sparkles,
  Check,
  ChevronRight,
  Bell,
  BellRing,
  Maximize2,
  Minimize2,
  Captions,
  History,
  SlidersHorizontal,
  ArrowLeft,
  Monitor,
  Loader2,
  CheckCircle2,
  Users,
} from 'lucide-react';
import { MiniPlayerState, YouTubeChannel, YouTubeVideo } from '../types/proxy';

interface YouTubeViewProps {
  onPopToMiniPlayer: (player: MiniPlayerState) => void;
  incognito: boolean;
  youtubeEngine: 'youtube' | 'piped';
  onChangeYoutubeEngine: (engine: 'youtube' | 'piped') => void;
  ytAffinity?: Record<string, number>;
  onTrackWatch?: (video: YouTubeVideo, weight?: number) => void;
  onShareVideo?: (video: YouTubeVideo) => void;
  initialVideo?: YouTubeVideo | null;
  onClearInitialVideo?: () => void;
  refreshSignal?: number;
}

interface WatchHistoryRecord {
  videoId: string;
  title: string;
  channel: string;
  channelId?: string;
  channelAvatar?: string;
  category: string;
  tags: string[];
  thumbnail: string;
  duration: string;
  watchDurationSeconds: number;
  totalDurationSeconds: number;
  lastPositionSeconds: number;
  completed?: boolean;
  timestamp: number;
}

interface YtComment {
  id: string;
  author: string;
  avatar?: string;
  text: string;
  published: string;
  likes: string | number;
  likedByMe?: boolean;
  repliesCount?: number;
  replies?: Array<{ id: string; author: string; text: string; published: string }>;
}

interface YtUserProfile {
  watchHistory: WatchHistoryRecord[];
  likedVideos: string[];
  likedVideoMeta: YouTubeVideo[];
  dislikedVideos: string[];
  notInterestedIds: string[];
  hiddenChannels: string[];
  subscribedChannels: string[];
  subscribedChannelIds: Record<string, string>;
  bellChannels: string[];
  searchHistory: string[];
  watchLater: YouTubeVideo[];
  interestWeights: Record<string, number>;
}

interface ShortsSessionCache {
  queue: YouTubeVideo[];
  activeIndex: number;
  query: string;
  elapsedMap: Record<string, number>;
  updatedAt: number;
}

const PROFILE_STORAGE_KEY = 'eclipse_yt_profile_v1';
const SHORTS_SESSION_KEY = 'eclipse_yt_shorts_session_v1';
const COMMENTS_STORAGE_KEY = 'eclipse_yt_local_comments_v1';

const DEFAULT_PROFILE: YtUserProfile = {
  watchHistory: [],
  likedVideos: [],
  likedVideoMeta: [],
  dislikedVideos: [],
  notInterestedIds: [],
  hiddenChannels: [],
  subscribedChannels: [],
  subscribedChannelIds: {},
  bellChannels: [],
  searchHistory: [],
  watchLater: [],
  interestWeights: {},
};

const TOPIC_CHIPS = [
  'All',
  'For You',
  'Mixes',
  'Gaming',
  'Music',
  'Tech',
  'Science',
  'Sports',
  'Live',
  'Recently uploaded',
  'Watched',
  'New to you',
];

const UPLOAD_DATE_OPTIONS = [
  { id: 'any', label: 'Any time' },
  { id: 'hour', label: 'Last hour' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
  { id: 'year', label: 'This year' },
] as const;

const DURATION_OPTIONS = [
  { id: 'any', label: 'Any duration' },
  { id: 'short', label: 'Under 4 min' },
  { id: 'medium', label: '4–20 min' },
  { id: 'long', label: 'Over 20 min' },
] as const;

const SORT_OPTIONS = [
  { id: 'relevance', label: 'Relevance' },
  { id: 'views', label: 'View count' },
  { id: 'recent', label: 'Upload date' },
  { id: 'rating', label: 'Top rated' },
] as const;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'about', 'what', 'when',
  'where', 'how', 'why', 'into', 'over', 'after', 'best', 'official', 'video', 'videos',
  'full', 'part', 'episode', 'live', 'shorts', 'watch', 'new', '2024', '2025', '2026',
]);

function proxiedThumb(id: string, existing?: string): string {
  if (existing && existing.startsWith('/api/yt-proxy/')) return existing;
  return `/api/yt-proxy/thumb/${encodeURIComponent(id)}`;
}

function parseDurationSeconds(dur?: string): number {
  if (!dur) return 180;
  const parts = dur.split(':').map((n) => parseInt(n, 10));
  if (parts.some((n) => Number.isNaN(n))) return 180;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 180;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function extractVideoTags(video: YouTubeVideo): string[] {
  const raw = `${video.title || ''} ${video.category || ''} ${video.channel || ''}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
  const unique: string[] = [];
  for (const w of raw) {
    if (!unique.includes(w)) unique.push(w);
    if (unique.length >= 6) break;
  }
  return unique;
}

function parseViewsCount(v?: string, rawCount?: number): number {
  if (typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount >= 0) return rawCount;
  if (!v) return 15000;
  const m = /([\d.]+)\s*([KMB])?/i.exec(v.replace(/,/g, ''));
  if (!m) return 15000;
  const n = parseFloat(m[1]) || 0;
  const unit = (m[2] || '').toUpperCase();
  if (unit === 'B') return n * 1e9;
  if (unit === 'M') return n * 1e6;
  if (unit === 'K') return n * 1e3;
  return n;
}

function formatCompactViews(views?: string, viewCount?: number): string {
  const numeric =
    typeof viewCount === 'number' && Number.isFinite(viewCount) && viewCount >= 0
      ? viewCount
      : views && /[\d]/.test(views)
      ? parseViewsCount(views)
      : undefined;
  if (typeof numeric === 'number' && Number.isFinite(numeric)) {
    const n = Math.floor(numeric);
    if (n < 1000) return `${n} views`;
    if (n < 1_000_000) {
      const k = n / 1000;
      const fmt = k >= 100 ? Math.round(k).toString() : k.toFixed(1).replace(/\.0$/, '');
      return `${fmt}K views`;
    }
    if (n < 1_000_000_000) {
      const m = n / 1_000_000;
      const fmt = m >= 100 ? Math.round(m).toString() : m.toFixed(1).replace(/\.0$/, '');
      return `${fmt}M views`;
    }
    const b = n / 1_000_000_000;
    const fmt = b >= 100 ? Math.round(b).toString() : b.toFixed(1).replace(/\.0$/, '');
    return `${fmt}B views`;
  }
  return views || 'Popular';
}

function formatExactViews(views?: string, viewCount?: number): string {
  if (typeof viewCount === 'number' && Number.isFinite(viewCount) && viewCount >= 0) {
    return `${Math.floor(viewCount).toLocaleString()} views`;
  }
  if (views && /^[\d,]+\s+views$/i.test(views.trim())) {
    return views;
  }
  if (views && /[\d]/.test(views)) {
    const parsed = parseViewsCount(views);
    if (parsed > 0 && Number.isFinite(parsed)) {
      return `${Math.floor(parsed).toLocaleString()} views`;
    }
  }
  return views || 'Popular video';
}

function readProfile(): YtUserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<YtUserProfile>;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      watchHistory: Array.isArray(parsed.watchHistory) ? parsed.watchHistory : [],
      likedVideos: Array.isArray(parsed.likedVideos) ? parsed.likedVideos : [],
      likedVideoMeta: Array.isArray(parsed.likedVideoMeta) ? parsed.likedVideoMeta : [],
      dislikedVideos: Array.isArray(parsed.dislikedVideos) ? parsed.dislikedVideos : [],
      notInterestedIds: Array.isArray(parsed.notInterestedIds) ? parsed.notInterestedIds : [],
      hiddenChannels: Array.isArray(parsed.hiddenChannels) ? parsed.hiddenChannels : [],
      subscribedChannels: Array.isArray(parsed.subscribedChannels) ? parsed.subscribedChannels : [],
      subscribedChannelIds: parsed.subscribedChannelIds || {},
      bellChannels: Array.isArray(parsed.bellChannels) ? parsed.bellChannels : [],
      searchHistory: Array.isArray(parsed.searchHistory) ? parsed.searchHistory : [],
      watchLater: Array.isArray(parsed.watchLater) ? parsed.watchLater : [],
      interestWeights: parsed.interestWeights || {},
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

function readShortsSession(): ShortsSessionCache | null {
  try {
    const raw = localStorage.getItem(SHORTS_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ShortsSessionCache;
    if (!Array.isArray(parsed.queue) || parsed.queue.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

function seededCardOrder(id: string, seed: number): number {
  let h = (seed * 2654435761) | 0;
  for (let i = 0; i < id.length; i++) {
    h = (Math.imul(h ^ id.charCodeAt(i), 1597334677) + 374761393) | 0;
  }
  return ((h >>> 0) % 1000) / 1000;
}

function rankAndCapFeed(
  videos: YouTubeVideo[],
  profile: YtUserProfile,
  chip = 'All',
  excludeIds: string[] = [],
  refreshSeed = 0
): YouTubeVideo[] {
  const disliked = new Set(profile.dislikedVideos);
  const notInterested = new Set(profile.notInterestedIds);
  const hiddenCh = new Set(profile.hiddenChannels.map((c) => c.toLowerCase()));
  const subs = new Set(profile.subscribedChannels.map((c) => c.toLowerCase()));
  const watchedChannels = new Set(profile.watchHistory.map((h) => (h.channel || '').toLowerCase()));
  const excludeSet = new Set(excludeIds);
  const weights = profile.interestWeights || {};
  const isNewToYou = chip.toLowerCase() === 'new to you';

  const filtered = videos.filter((v) => {
    if (!v || !v.id) return false;
    if (disliked.has(v.id) || notInterested.has(v.id)) return false;
    const ch = (v.channel || '').toLowerCase();
    if (hiddenCh.has(ch)) return false;
    if (isNewToYou && (subs.has(ch) || watchedChannels.has(ch))) return false;
    return true;
  });

  const scored = filtered.map((v) => {
    // Gentle view influence so smaller/older creators still appear alongside mega-hits
    const rawViews = parseViewsCount(v.views, v.viewCount);
    let score = Math.min(8, Math.log10(Math.max(100, rawViews)) * 0.9);
    if (subs.has((v.channel || '').toLowerCase())) score += 14;
    if (v.category && weights[v.category]) score += Math.min(16, weights[v.category] * 1.3);
    for (const tag of extractVideoTags(v)) {
      if (weights[tag]) score += Math.min(9, weights[tag]);
    }
    if (v.reason?.startsWith('Subscribed')) score += 8;
    // Temporary decay on just-rendered videos when Refresh is pressed so feed visibly updates
    if (refreshSeed > 0 && excludeSet.has(v.id)) score -= 35;
    if (refreshSeed > 0) score += seededCardOrder(v.id, refreshSeed) * 6;
    return { v, score };
  });

  scored.sort((a, b) => b.score - a.score);

  // Enforce max 2 videos per channel AND max 3 per primary keyword cluster so no single topic floods the homepage
  const perChannel = new Map<string, number>();
  const perKeyword = new Map<string, number>();
  const capped: YouTubeVideo[] = [];
  const deferred: YouTubeVideo[] = [];
  for (const { v } of scored) {
    const ch = (v.channel || 'unknown').toLowerCase();
    const count = perChannel.get(ch) || 0;
    const tags = extractVideoTags(v).slice(0, 2);
    const topicSaturated = tags.some((t) => (perKeyword.get(t) || 0) >= 3);
    if (count < 2 && !topicSaturated) {
      perChannel.set(ch, count + 1);
      for (const t of tags) perKeyword.set(t, (perKeyword.get(t) || 0) + 1);
      capped.push(v);
    } else {
      deferred.push(v);
    }
  }
  return [...capped, ...deferred];
}

export const YouTubeView: React.FC<YouTubeViewProps> = ({
  onPopToMiniPlayer,
  incognito,
  youtubeEngine,
  onChangeYoutubeEngine,
  ytAffinity = {},
  onTrackWatch,
  onShareVideo,
  initialVideo,
  onClearInitialVideo,
  refreshSignal = 0,
}) => {
  const [profile, setProfile] = useState<YtUserProfile>(() => readProfile());
  const [ytDark, setYtDark] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [navSection, setNavSection] = useState<'home' | 'shorts' | 'subscriptions' | 'library'>('home');
  const [selectedChip, setSelectedChip] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'feed' | 'search' | 'watch' | 'channel'>('feed');

  // Search & Autocomplete state
  const [searchInput, setSearchInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [searchType, setSearchType] = useState<'all' | 'video' | 'short' | 'channel'>('all');
  const [uploadDateFilter, setUploadDateFilter] = useState<'any' | 'hour' | 'today' | 'week' | 'month' | 'year'>('any');
  const [durationFilter, setDurationFilter] = useState<'any' | 'short' | 'medium' | 'long'>('any');
  const [sortFilter, setSortFilter] = useState<'relevance' | 'views' | 'recent' | 'rating'>('relevance');
  const [searchResults, setSearchResults] = useState<YouTubeVideo[]>([]);
  const [searchChannels, setSearchChannels] = useState<YouTubeChannel[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Channel Page State
  const [channelData, setChannelData] = useState<{
    channel: YouTubeChannel;
    videos: YouTubeVideo[];
    shorts: YouTubeVideo[];
  } | null>(null);
  const [channelLoading, setChannelLoading] = useState(false);
  const [channelTab, setChannelTab] = useState<'videos' | 'shorts'>('videos');

  // Feed & Shorts state
  const [feedVideos, setFeedVideos] = useState<YouTubeVideo[]>([]);
  const [feedShorts, setFeedShorts] = useState<YouTubeVideo[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedPage, setFeedPage] = useState(0);
  const [hasMoreFeed, setHasMoreFeed] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedBannerDismissed, setFeedBannerDismissed] = useState(false);

  // Persistent Shorts Session (resumes exact index & second across tab switches unless refreshed!)
  const initialShortsSession = useMemo(() => readShortsSession(), []);
  const [shortsQueue, setShortsQueue] = useState<YouTubeVideo[]>(() => initialShortsSession?.queue || []);
  const [activeShortIdx, setActiveShortIdx] = useState<number>(() => initialShortsSession?.activeIndex || 0);
  const [shortsQueryContext, setShortsQueryContext] = useState<string>(() => initialShortsSession?.query || '');
  const [shortsElapsedMap, setShortsElapsedMap] = useState<Record<string, number>>(() => initialShortsSession?.elapsedMap || {});
  const [shortsMuted, setShortsMuted] = useState(false);
  const [shortsPausedMap, setShortsPausedMap] = useState<Record<string, boolean>>({});
  const [shortsLoading, setShortsLoading] = useState(false);

  // Shorts Comments Sheet & Audio Feed Modal
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentSort, setCommentSort] = useState<'top' | 'newest'>('top');
  const [remoteComments, setRemoteComments] = useState<YtComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [openRepliesId, setOpenRepliesId] = useState<string | null>(null);
  const [localCommentsByVideo, setLocalCommentsByVideo] = useState<Record<string, YtComment[]>>(() => {
    try {
      const saved = localStorage.getItem(COMMENTS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [audioModalTrack, setAudioModalTrack] = useState<{ track: string; artist: string; shorts: YouTubeVideo[] } | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);

  // Watch Page State
  const [activeVideo, setActiveVideo] = useState<YouTubeVideo | null>(null);
  const [videoDetail, setVideoDetail] = useState<{
    title: string;
    channel: string;
    channelId?: string;
    channelAvatar?: string;
    subscriberCount?: string;
    published?: string;
    description: string;
    views: string;
    viewCount?: number;
    audioTrack?: string;
    audioArtist?: string;
    comments: YtComment[];
    related: YouTubeVideo[];
  } | null>(null);
  const [watchStartOffset, setWatchStartOffset] = useState(0);
  const [playerPaused, setPlayerPaused] = useState(false);
  const [playerCurrentSec, setPlayerCurrentSec] = useState(0);
  const [playerDurationSec, setPlayerDurationSec] = useState(180);
  const [playerBufferedSec, setPlayerBufferedSec] = useState(0);
  const [playerRate, setPlayerRate] = useState(1);
  const [playerQuality, setPlayerQuality] = useState('auto');
  const [captionsOn, setCaptionsOn] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [playerFullscreen, setPlayerFullscreen] = useState(false);
  const [watchMuted, setWatchMuted] = useState(false);
  const [autoplayNext, setAutoplayNext] = useState(true);
  const [descExpanded, setDescExpanded] = useState(false);

  // Card 3-dot context menu + Toast
  const [cardMenuId, setCardMenuId] = useState<string | null>(null);
  const [shortsMenuOpen, setShortsMenuOpen] = useState(false);
  const [ytToast, setYtToast] = useState<string | null>(null);

  const watchIframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerWrapRef = useRef<HTMLDivElement | null>(null);
  const shortIframeRefs = useRef<Record<string, HTMLIFrameElement | null>>({});
  const shortsContainerRef = useRef<HTMLDivElement | null>(null);
  const loadMoreTriggerRef = useRef<HTMLDivElement | null>(null);
  const feedTopRef = useRef<HTMLDivElement | null>(null);
  const activePlayAccumulatorRef = useRef<Record<string, number>>({});
  const lastProgressSentRef = useRef<Record<string, number>>({});
  const profileRef = useRef<YtUserProfile>(profile);
  const ytAffinityRef = useRef<Record<string, number>>(ytAffinity);
  const shownHomeIdsRef = useRef<string[]>([]);
  const homeRefreshNonceRef = useRef<number>(0);

  profileRef.current = profile;
  ytAffinityRef.current = ytAffinity;

  const showYtToast = useCallback((msg: string) => {
    setYtToast(msg);
    window.setTimeout(() => setYtToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  // Persist user profile
  useEffect(() => {
    if (incognito) return;
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {}
  }, [profile, incognito]);

  // Persist local comments
  useEffect(() => {
    if (incognito) return;
    try {
      localStorage.setItem(COMMENTS_STORAGE_KEY, JSON.stringify(localCommentsByVideo));
    } catch {}
  }, [localCommentsByVideo, incognito]);

  // Persist Shorts session so leaving Shorts/YouTube tab resumes exact video + second
  useEffect(() => {
    if (shortsQueue.length === 0) return;
    try {
      const payload: ShortsSessionCache = {
        queue: shortsQueue.slice(0, 30),
        activeIndex: activeShortIdx,
        query: shortsQueryContext,
        elapsedMap: shortsElapsedMap,
        updatedAt: Date.now(),
      };
      localStorage.setItem(SHORTS_SESSION_KEY, JSON.stringify(payload));
    } catch {}
  }, [shortsQueue, activeShortIdx, shortsQueryContext, shortsElapsedMap]);

  // Helper: Send postMessage command to proxied player frame
  const sendPlayerCmd = useCallback((iframe: HTMLIFrameElement | null | undefined, id: string, cmd: string, extra?: Record<string, unknown>) => {
    if (!iframe?.contentWindow) return;
    try {
      iframe.contentWindow.postMessage({ type: 'ECLIPSE_YT_CMD', id, cmd, ...(extra || {}) }, '*');
    } catch {}
  }, []);

  // Record >=10 second watch history + interestWeights strictly after threshold
  const commitWatchProgress = useCallback(
    (video: YouTubeVideo, currentTime: number, totalDuration: number, deltaPlayingSec: number) => {
      if (incognito || !video?.id) return;
      const prevAcc = activePlayAccumulatorRef.current[video.id] || 0;
      const nextAcc = prevAcc + deltaPlayingSec;
      activePlayAccumulatorRef.current[video.id] = nextAcc;

      // Update Shorts resume cursor immediately in memory so switching back preserves second
      if (video.isShort && currentTime > 0) {
        setShortsElapsedMap((prev) => {
          if (Math.abs((prev[video.id] || 0) - currentTime) < 1) return prev;
          return { ...prev, [video.id]: Math.floor(currentTime) };
        });
      }

      // STRICT 10-SECOND THRESHOLD before saving to watchHistory or tuning feed affinity
      if (nextAcc < 10) return;

      const lastRecorded = lastProgressSentRef.current[video.id] || 0;
      const shouldCommitWeights = lastRecorded === 0;
      if (nextAcc - lastRecorded < 5 && !shouldCommitWeights) return;
      lastProgressSentRef.current[video.id] = nextAcc;

      const tags = extractVideoTags(video);
      const totalDur = totalDuration > 0 ? Math.floor(totalDuration) : parseDurationSeconds(video.duration);
      const completed = totalDur > 0 && currentTime / totalDur >= 0.88;

      setProfile((prev) => {
        const existing = prev.watchHistory.find((h) => h.videoId === video.id);
        const rec: WatchHistoryRecord = {
          videoId: video.id,
          title: video.title,
          channel: video.channel,
          channelId: video.channelId,
          channelAvatar: video.channelAvatar,
          category: video.category || (video.isShort ? 'Shorts' : 'General'),
          tags,
          thumbnail: proxiedThumb(video.id, video.thumbnail),
          duration: video.duration || formatClock(totalDur),
          watchDurationSeconds: Math.max(existing?.watchDurationSeconds || 0, Math.floor(nextAcc)),
          totalDurationSeconds: totalDur,
          lastPositionSeconds: Math.floor(currentTime),
          completed: completed || existing?.completed,
          timestamp: Date.now(),
        };

        const nextWeights = { ...prev.interestWeights };
        if (shouldCommitWeights) {
          if (rec.category) nextWeights[rec.category] = (nextWeights[rec.category] || 0) + 2;
          for (const t of tags.slice(0, 3)) {
            nextWeights[t] = (nextWeights[t] || 0) + 1;
          }
          onTrackWatch?.(video, 2);
        }

        return {
          ...prev,
          watchHistory: [rec, ...prev.watchHistory.filter((h) => h.videoId !== video.id)].slice(0, 80),
          interestWeights: nextWeights,
        };
      });
    },
    [incognito, onTrackWatch]
  );

  // Listen for real playback progress events from /api/yt-proxy/player/:id
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || d.type !== 'ECLIPSE_YT_PROGRESS' || typeof d.id !== 'string') return;
      const cur = Number(d.currentTime) || 0;
      const dur = Number(d.duration) || 0;
      const buf = Number(d.buffered) || 0;
      const paused = Boolean(d.paused);

      if (viewMode === 'watch' && activeVideo?.id === d.id) {
        setPlayerCurrentSec(cur);
        if (dur > 0) setPlayerDurationSec(dur);
        setPlayerBufferedSec(buf);
        setPlayerPaused(paused);
        if (!paused && activeVideo) {
          commitWatchProgress(activeVideo, cur, dur, 0.25);
        }
        if (d.ended && autoplayNext && videoDetail?.related?.[0]) {
          openWatchVideo(videoDetail.related[0]);
        }
      } else if (navSection === 'shorts' && shortsQueue[activeShortIdx]?.id === d.id) {
        const activeShort = shortsQueue[activeShortIdx];
        if (!paused) {
          commitWatchProgress(activeShort, cur, dur || 60, 0.25);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [viewMode, activeVideo, autoplayNext, videoDetail, navSection, shortsQueue, activeShortIdx, commitWatchProgress]);

  // Fallback timer for cross-origin iframe state when postMessage throttles on mobile
  useEffect(() => {
    const id = window.setInterval(() => {
      if (viewMode === 'watch' && activeVideo && !playerPaused) {
        setPlayerCurrentSec((prev) => {
          const next = prev + 1;
          commitWatchProgress(activeVideo, next, playerDurationSec, 1);
          return next;
        });
      } else if (navSection === 'shorts' && viewMode === 'feed') {
        const activeShort = shortsQueue[activeShortIdx];
        if (activeShort && !shortsPausedMap[activeShort.id]) {
          commitWatchProgress(activeShort, (shortsElapsedMap[activeShort.id] || 0) + 1, 60, 1);
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    viewMode,
    activeVideo,
    playerPaused,
    playerDurationSec,
    navSection,
    shortsQueue,
    activeShortIdx,
    shortsPausedMap,
    shortsElapsedMap,
    commitWatchProgress,
  ]);

  // Fetch Homepage / Topic / Subscriptions Feed via Strict Proxy
  const fetchHomeFeed = useCallback(
    async (category: string, pageNum = 0, options?: { silent?: boolean; append?: boolean; isManualRefresh?: boolean }) => {
      const currentProfile = profileRef.current;
      const currentAffinity = ytAffinityRef.current;
      const effectiveCat = navSection === 'subscriptions' ? 'Subscriptions' : category;

      if (effectiveCat === 'Watched') {
        const watchedList: YouTubeVideo[] = currentProfile.watchHistory.map((h) => ({
          id: h.videoId,
          title: h.title,
          channel: h.channel,
          channelId: h.channelId,
          channelAvatar: h.channelAvatar,
          views: 'Watched',
          published: `${Math.max(10, h.watchDurationSeconds)}s watched`,
          duration: h.duration,
          thumbnail: h.thumbnail,
          category: h.category,
          isShort: h.category === 'Shorts',
        }));
        setFeedVideos(watchedList);
        setHasMoreFeed(false);
        setFeedLoading(false);
        setLoadingMore(false);
        return;
      }

      if (pageNum === 0 && !options?.silent) setFeedLoading(true);
      if (options?.append) setLoadingMore(true);

      const excludeIds = options?.isManualRefresh
        ? shownHomeIdsRef.current.slice(0, 48)
        : options?.append
        ? shownHomeIdsRef.current.slice(0, 48)
        : [];
      const refreshNonce = homeRefreshNonceRef.current;

      try {
        const resp = await fetch('/api/yt-proxy/home', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: effectiveCat,
            engine: youtubeEngine,
            page: pageNum,
            refreshNonce,
            excludeIds,
            subscriptions: currentProfile.subscribedChannels,
            channelIds: currentProfile.subscribedChannelIds,
            history: currentProfile.watchHistory.slice(0, 20).map((h) => ({
              id: h.videoId,
              title: h.title,
              channel: h.channel,
              channelId: h.channelId,
              category: h.category,
            })),
            liked: currentProfile.likedVideoMeta.slice(0, 15).map((v) => ({
              id: v.id,
              title: v.title,
              channel: v.channel,
              channelId: v.channelId,
              category: v.category,
            })),
            dislikedIds: currentProfile.dislikedVideos,
            notInterestedIds: currentProfile.notInterestedIds,
            hiddenChannels: currentProfile.hiddenChannels,
            watchLater: currentProfile.watchLater.slice(0, 10),
            affinity: { ...currentAffinity, ...currentProfile.interestWeights },
          }),
        });
        if (!resp.ok) throw new Error('Feed fetch failed');
        const data = (await resp.json()) as { videos?: YouTubeVideo[]; shorts?: YouTubeVideo[] };
        const incoming = rankAndCapFeed(
          data.videos || [],
          currentProfile,
          effectiveCat,
          options?.isManualRefresh ? excludeIds : [],
          options?.isManualRefresh ? refreshNonce : 0
        );
        const incomingShorts = (data.shorts || []).map((s) => ({ ...s, isShort: true }));

        if (options?.append) {
          setFeedVideos((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            const merged = [...prev, ...incoming.filter((x) => !seen.has(x.id))];
            shownHomeIdsRef.current = merged.map((x) => x.id);
            return merged;
          });
          setHasMoreFeed(incoming.length >= 6);
        } else {
          shownHomeIdsRef.current = incoming.map((x) => x.id);
          setFeedVideos(incoming);
          if (incomingShorts.length > 0) setFeedShorts(incomingShorts);
          setHasMoreFeed(incoming.length >= 4);
        }
      } catch {
        if (!options?.silent) showYtToast('Could not refresh feed right now.');
      } finally {
        setFeedLoading(false);
        setLoadingMore(false);
      }
    },
    [navSection, youtubeEngine, showYtToast]
  );

  // Initial Home Load & Category Changes
  useEffect(() => {
    if (navSection === 'home' || navSection === 'subscriptions') {
      setFeedPage(0);
      fetchHomeFeed(selectedChip, 0);
    }
  }, [navSection, selectedChip, youtubeEngine, fetchHomeFeed]);

  // Silent 10-Minute (600,000ms) Background Sync (updates catalog/suggestions silently without touching scroll or active playback!)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (viewMode === 'feed' && (navSection === 'home' || navSection === 'subscriptions')) {
        fetchHomeFeed(selectedChip, 0, { silent: true });
      }
    }, 600_000);
    return () => window.clearInterval(id);
  }, [viewMode, navSection, selectedChip, fetchHomeFeed]);

  // Infinite Scroll Observer for Feed
  useEffect(() => {
    const el = loadMoreTriggerRef.current;
    if (!el || viewMode !== 'feed' || (navSection !== 'home' && navSection !== 'subscriptions') || !hasMoreFeed || feedLoading || loadingMore) {
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          const nextPage = feedPage + 1;
          setFeedPage(nextPage);
          fetchHomeFeed(selectedChip, nextPage, { append: true });
        }
      },
      { rootMargin: '320px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [viewMode, navSection, hasMoreFeed, feedLoading, loadingMore, feedPage, selectedChip, fetchHomeFeed]);

  // Fetch Shorts Feed via Strict Proxy
  const fetchShortsQueue = useCallback(
    async (opts?: { q?: string; reset?: boolean; append?: boolean }) => {
      const q = opts?.q !== undefined ? opts.q : shortsQueryContext;
      setShortsLoading(true);
      try {
        const topTopics = Object.entries(profile.interestWeights || {})
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([k]) => k)
          .join(',');
        const pageParam = opts?.append ? Math.floor(shortsQueue.length / 15) + 1 : 0;
        const params = new URLSearchParams({
          engine: youtubeEngine,
          page: String(pageParam),
        });
        if (q) params.set('q', q);
        else if (topTopics) params.set('topics', topTopics);

        const resp = await fetch(`/api/yt-proxy/shorts?${params.toString()}`);
        if (!resp.ok) throw new Error('Shorts fetch failed');
        const data = (await resp.json()) as { shorts?: YouTubeVideo[] };
        const incoming = (data.shorts || []).filter(
          (s) => !profile.dislikedVideos.includes(s.id) && !profile.notInterestedIds.includes(s.id)
        );
        if (opts?.append && !opts?.reset) {
          setShortsQueue((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...incoming.filter((x) => !seen.has(x.id))];
          });
        } else {
          setShortsQueue(incoming);
          setActiveShortIdx(0);
          setShortsQueryContext(q || '');
          if (opts?.reset) {
            setShortsElapsedMap({});
            try {
              localStorage.removeItem(SHORTS_SESSION_KEY);
            } catch {}
          }
        }
      } catch {
        showYtToast('Failed to load Shorts feed.');
      } finally {
        setShortsLoading(false);
      }
    },
    [shortsQueryContext, shortsQueue.length, youtubeEngine, profile.interestWeights, profile.dislikedVideos, profile.notInterestedIds, showYtToast]
  );

  // When switching to Shorts tab: resume saved session queue & position if available, else load fresh
  useEffect(() => {
    if (navSection === 'shorts' && viewMode === 'feed') {
      if (shortsQueue.length === 0) {
        fetchShortsQueue({ reset: false });
      } else {
        // Scroll snap container smoothly to resumed activeShortIdx
        window.requestAnimationFrame(() => {
          const container = shortsContainerRef.current;
          if (!container) return;
          const targetChild = container.children[activeShortIdx] as HTMLElement | undefined;
          if (targetChild) targetChild.scrollIntoView({ behavior: 'auto' });
        });
      }
    }
  }, [navSection, viewMode]);

  // Auto-prefetch more Shorts when approaching end of queue
  useEffect(() => {
    if (navSection === 'shorts' && shortsQueue.length > 0 && activeShortIdx >= shortsQueue.length - 3 && !shortsLoading) {
      fetchShortsQueue({ append: true });
    }
  }, [navSection, activeShortIdx, shortsQueue.length, shortsLoading]);

  // Live Autocomplete Suggestions via /api/yt-proxy/suggest (non-destructive while typing!)
  useEffect(() => {
    const q = searchInput.trim();
    if (!q || !searchFocused) {
      if (!q) setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const resp = await fetch(`/api/yt-proxy/suggest?q=${encodeURIComponent(q)}`);
        if (resp.ok) {
          const data = (await resp.json()) as { suggestions?: string[] };
          setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        }
      } catch {}
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchInput, searchFocused]);

  // Execute Search via /api/yt-proxy/search
  const executeSearch = useCallback(
    async (
      queryText: string,
      typeOverride?: 'all' | 'video' | 'short' | 'channel',
      dateOverride?: typeof uploadDateFilter,
      durationOverride?: typeof durationFilter,
      sortOverride?: typeof sortFilter
    ) => {
      const clean = queryText.trim();
      if (!clean) return;
      const t = typeOverride ?? searchType;
      const d = dateOverride ?? uploadDateFilter;
      const dur = durationOverride ?? durationFilter;
      const srt = sortOverride ?? sortFilter;
      setSubmittedQuery(clean);
      setSearchInput(clean);
      setSearchFocused(false);
      setViewMode('search');
      setSearchLoading(true);

      if (!incognito) {
        setProfile((prev) => {
          const words = clean
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
          const nextWeights = { ...prev.interestWeights };
          for (const w of words.slice(0, 3)) {
            nextWeights[w] = (nextWeights[w] || 0) + 1;
          }
          return {
            ...prev,
            searchHistory: [clean, ...prev.searchHistory.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 20),
            interestWeights: nextWeights,
          };
        });
      }

      try {
        const params = new URLSearchParams({
          q: clean,
          engine: youtubeEngine,
          type: t,
          uploadDate: d,
          duration: dur,
          sort: srt,
        });
        const resp = await fetch(`/api/yt-proxy/search?${params.toString()}`);
        if (!resp.ok) throw new Error('Search failed');
        const data = (await resp.json()) as { videos?: YouTubeVideo[]; channels?: YouTubeChannel[] };
        setSearchResults(data.videos || []);
        setSearchChannels(data.channels || []);
      } catch {
        showYtToast('Search failed through proxy.');
      } finally {
        setSearchLoading(false);
      }
    },
    [searchType, uploadDateFilter, durationFilter, sortFilter, incognito, youtubeEngine, showYtToast]
  );

  // Open Dedicated Channel Page
  const openChannelPage = useCallback(
    async (ref: { id?: string; handle?: string; name: string; avatar?: string; subscribers?: string }) => {
      const cleanName = (ref.name || '').trim() || 'Creator Channel';
      const fallbackId = ref.id || profileRef.current.subscribedChannelIds[cleanName] || '';
      setViewMode('channel');
      setChannelTab('videos');
      setChannelLoading(true);
      setChannelData({
        channel: {
          id: fallbackId || cleanName,
          name: cleanName,
          handle: ref.handle,
          avatar: ref.avatar,
          subscribers: ref.subscribers || 'Creator Channel',
        },
        videos: [],
        shorts: [],
      });
      try {
        const params = new URLSearchParams();
        if (fallbackId) params.set('id', fallbackId);
        if (ref.handle) params.set('handle', ref.handle);
        params.set('name', cleanName);
        const resp = await fetch(`/api/yt-proxy/channel?${params.toString()}`);
        if (resp.ok) {
          const data = (await resp.json()) as {
            channel?: YouTubeChannel;
            videos?: YouTubeVideo[];
            shorts?: YouTubeVideo[];
          };
          if (data.channel) {
            setChannelData({
              channel: {
                ...data.channel,
                avatar: data.channel.avatar || ref.avatar,
              },
              videos: Array.isArray(data.videos) ? data.videos : [],
              shorts: Array.isArray(data.shorts) ? data.shorts : [],
            });
          }
        }
      } catch {
        showYtToast('Could not load channel page');
      } finally {
        setChannelLoading(false);
      }
    },
    [showYtToast]
  );

  // Open Watch Video Page (resumes saved >=10s position if incomplete!)
  const openWatchVideo = useCallback(
    async (video: YouTubeVideo, customStart?: number, shortsContext?: YouTubeVideo[]) => {
      if (video.isShort) {
        // Preserve full shelf/context queue when opening a Short from Home
        if (shortsContext && shortsContext.length > 0) {
          const normalized = shortsContext.map((s) => ({ ...s, isShort: true }));
          const idx = Math.max(0, normalized.findIndex((s) => s.id === video.id));
          setShortsQueue(normalized);
          setActiveShortIdx(idx);
        } else {
          setShortsQueue((prev) => {
            const filtered = prev.filter((s) => s.id !== video.id);
            return [{ ...video, isShort: true }, ...filtered];
          });
          setActiveShortIdx(0);
        }
        setNavSection('shorts');
        setViewMode('feed');
        return;
      }

      const prevHistory = profile.watchHistory.find((h) => h.videoId === video.id);
      const resumeAt =
        typeof customStart === 'number'
          ? customStart
          : prevHistory && !prevHistory.completed && prevHistory.lastPositionSeconds >= 10
          ? prevHistory.lastPositionSeconds
          : 0;

      setActiveVideo(video);
      setWatchStartOffset(resumeAt);
      setPlayerCurrentSec(resumeAt);
      setPlayerDurationSec(parseDurationSeconds(video.duration));
      setPlayerPaused(false);
      setDescExpanded(false);
      setViewMode('watch');

      if (!activePlayAccumulatorRef.current[video.id]) {
        activePlayAccumulatorRef.current[video.id] = prevHistory?.watchDurationSeconds || 0;
      }

      try {
        const resp = await fetch(`/api/yt-proxy/video/${encodeURIComponent(video.id)}?sort=${commentSort}`);
        if (resp.ok) {
          const detail = await resp.json();
          setVideoDetail(detail);
        }
      } catch {}
    },
    [profile.watchHistory, commentSort]
  );

  // Handle incoming deep-linked shared video from App notifications
  useEffect(() => {
    if (initialVideo) {
      openWatchVideo(initialVideo);
      onClearInitialVideo?.();
    }
  }, [initialVideo]);

  // Fetch Comments when Comments Sheet opens on Shorts or sort changes
  const activeShort = shortsQueue[activeShortIdx] || null;
  const targetCommentVideoId = viewMode === 'watch' ? activeVideo?.id : commentsOpen ? activeShort?.id : undefined;

  useEffect(() => {
    if (!targetCommentVideoId) return;
    let cancelled = false;
    setCommentsLoading(true);
    fetch(`/api/yt-proxy/video/${encodeURIComponent(targetCommentVideoId)}?sort=${commentSort}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const incoming = Array.isArray(data.comments) ? data.comments : [];
        setRemoteComments(incoming);
        if (viewMode === 'watch' && activeVideo?.id === targetCommentVideoId) {
          setVideoDetail((prev) => (prev ? { ...prev, comments: incoming } : data));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setCommentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetCommentVideoId, commentSort, viewMode]);

  // Like / Dislike / Subscribe / Bell / Watch Later / Not Interested handlers
  const handleLikeVideo = useCallback(
    (video: YouTubeVideo) => {
      const alreadyLiked = profile.likedVideos.includes(video.id);
      setProfile((prev) => {
        const likedVideos = alreadyLiked ? prev.likedVideos.filter((id) => id !== video.id) : [video.id, ...prev.likedVideos];
        const dislikedVideos = prev.dislikedVideos.filter((id) => id !== video.id);
        const likedVideoMeta = alreadyLiked
          ? prev.likedVideoMeta.filter((v) => v.id !== video.id)
          : [video, ...prev.likedVideoMeta.filter((v) => v.id !== video.id)].slice(0, 40);
        const nextWeights = { ...prev.interestWeights };
        if (!alreadyLiked) {
          if (video.category) nextWeights[video.category] = (nextWeights[video.category] || 0) + 4;
          for (const t of extractVideoTags(video).slice(0, 2)) {
            nextWeights[t] = (nextWeights[t] || 0) + 2;
          }
        }
        return { ...prev, likedVideos, dislikedVideos, likedVideoMeta, interestWeights: nextWeights };
      });
      if (!alreadyLiked) onTrackWatch?.(video, 3);
    },
    [profile.likedVideos, onTrackWatch]
  );

  const handleDislikeVideo = useCallback((video: YouTubeVideo) => {
    const alreadyDisliked = profile.dislikedVideos.includes(video.id);
    setProfile((prev) => ({
      ...prev,
      dislikedVideos: alreadyDisliked ? prev.dislikedVideos.filter((id) => id !== video.id) : [video.id, ...prev.dislikedVideos],
      likedVideos: prev.likedVideos.filter((id) => id !== video.id),
      likedVideoMeta: prev.likedVideoMeta.filter((v) => v.id !== video.id),
    }));
    showYtToast(alreadyDisliked ? 'Dislike removed' : "We'll tune down similar videos");
  }, [profile.dislikedVideos, showYtToast]);

  const handleToggleSubscribe = useCallback(
    (channel: string, channelId?: string) => {
      if (!channel) return;
      const isSub = profile.subscribedChannels.includes(channel);
      setProfile((prev) => {
        const subscribedChannels = isSub
          ? prev.subscribedChannels.filter((c) => c !== channel)
          : [channel, ...prev.subscribedChannels];
        const subscribedChannelIds = { ...prev.subscribedChannelIds };
        if (!isSub && channelId) subscribedChannelIds[channel] = channelId;
        const bellChannels = isSub ? prev.bellChannels.filter((c) => c !== channel) : prev.bellChannels;
        return { ...prev, subscribedChannels, subscribedChannelIds, bellChannels };
      });
      showYtToast(isSub ? `Unsubscribed from ${channel}` : `Subscribed to ${channel}`);
    },
    [profile.subscribedChannels, showYtToast]
  );

  const handleToggleBell = useCallback((channel: string) => {
    setProfile((prev) => {
      const hasBell = prev.bellChannels.includes(channel);
      return {
        ...prev,
        bellChannels: hasBell ? prev.bellChannels.filter((c) => c !== channel) : [...prev.bellChannels, channel],
      };
    });
  }, []);

  const handleToggleWatchLater = useCallback(
    (video: YouTubeVideo) => {
      const exists = profile.watchLater.some((w) => w.id === video.id);
      setProfile((prev) => ({
        ...prev,
        watchLater: exists ? prev.watchLater.filter((w) => w.id !== video.id) : [video, ...prev.watchLater],
      }));
      showYtToast(exists ? 'Removed from Watch Later' : 'Saved to Watch Later');
    },
    [profile.watchLater, showYtToast]
  );

  const handleNotInterested = useCallback(
    (video: YouTubeVideo) => {
      setProfile((prev) => ({
        ...prev,
        notInterestedIds: [video.id, ...prev.notInterestedIds].slice(0, 100),
      }));
      setFeedVideos((prev) => prev.filter((v) => v.id !== video.id));
      setCardMenuId(null);
      showYtToast('Video hidden from feed');
    },
    [showYtToast]
  );

  const handleHideChannel = useCallback(
    (channel: string) => {
      setProfile((prev) => ({
        ...prev,
        hiddenChannels: [channel, ...prev.hiddenChannels.filter((c) => c !== channel)],
      }));
      setFeedVideos((prev) => prev.filter((v) => v.channel.toLowerCase() !== channel.toLowerCase()));
      setCardMenuId(null);
      showYtToast(`Won't recommend ${channel}`);
    },
    [showYtToast]
  );

  // Per-Tab Refresh Trigger wired from the single top-bar Refresh button (forces fresh batch rotation!)
  const handlePerViewRefresh = useCallback(() => {
    if (viewMode === 'search' && submittedQuery) {
      executeSearch(submittedQuery);
      showYtToast('Refreshed search results');
    } else if (navSection === 'shorts') {
      fetchShortsQueue({ reset: true, q: '' });
      showYtToast('Refreshed Shorts feed');
    } else if (viewMode === 'watch' && activeVideo) {
      openWatchVideo(activeVideo, playerCurrentSec);
      showYtToast('Reloaded video stream');
    } else if (viewMode === 'channel' && channelData?.channel) {
      openChannelPage({
        id: channelData.channel.id,
        handle: channelData.channel.handle,
        name: channelData.channel.name,
        avatar: channelData.channel.avatar,
      });
      showYtToast('Refreshed channel page');
    } else {
      homeRefreshNonceRef.current += 1;
      setFeedPage(0);
      fetchHomeFeed(selectedChip, 0, { isManualRefresh: true });
      showYtToast('Refreshed Stream feed');
    }
  }, [viewMode, submittedQuery, navSection, activeVideo, playerCurrentSec, selectedChip, channelData, executeSearch, fetchShortsQueue, openWatchVideo, openChannelPage, fetchHomeFeed, showYtToast]);

  const prevRefreshSignalRef = useRef(refreshSignal);
  useEffect(() => {
    if (refreshSignal > prevRefreshSignalRef.current) {
      prevRefreshSignalRef.current = refreshSignal;
      handlePerViewRefresh();
    }
  }, [refreshSignal, handlePerViewRefresh]);

  // YouTube Logo Click: reset to Home 'All' OR smooth scroll to top if already on Home 'All'
  const handleLogoClick = useCallback(() => {
    if (viewMode === 'feed' && navSection === 'home' && selectedChip === 'All') {
      feedTopRef.current?.scrollIntoView({ behavior: 'smooth' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setViewMode('feed');
      setNavSection('home');
      setSelectedChip('All');
      setSubmittedQuery('');
    }
  }, [viewMode, navSection, selectedChip]);

  // Open Audio Sound Feed when tapping the Shorts Music Marquee Pill
  const handleOpenAudioFeed = useCallback(
    async (short: YouTubeVideo) => {
      const track = short.audioTrack || `Original Sound — ${short.channel}`;
      const artist = short.audioArtist || short.channel;
      setAudioModalTrack({ track, artist, shorts: [] });
      setAudioLoading(true);
      try {
        const resp = await fetch(`/api/yt-proxy/audio?track=${encodeURIComponent(track)}&artist=${encodeURIComponent(artist)}`);
        if (resp.ok) {
          const data = await resp.json();
          setAudioModalTrack({ track: data.track || track, artist: data.artist || artist, shorts: data.shorts || [] });
        }
      } catch {
      } finally {
        setAudioLoading(false);
      }
    },
    []
  );

  // Comment helpers (combines local user comments + real proxy comments)
  const submitComment = useCallback(
    (videoId: string) => {
      const text = commentDraft.trim();
      if (!text) return;
      const item: YtComment = {
        id: `me-${Date.now()}`,
        author: '@you',
        text,
        published: 'Just now',
        likes: '1',
        likedByMe: true,
        repliesCount: 0,
      };
      setLocalCommentsByVideo((prev) => ({
        ...prev,
        [videoId]: [item, ...(prev[videoId] || [])],
      }));
      setCommentDraft('');
    },
    [commentDraft]
  );

  const combinedComments = useMemo(() => {
    const vid = targetCommentVideoId || '';
    const localList = localCommentsByVideo[vid] || [];
    const baseList = viewMode === 'watch' ? videoDetail?.comments || remoteComments : remoteComments;
    return [...localList, ...baseList];
  }, [targetCommentVideoId, localCommentsByVideo, viewMode, videoDetail?.comments, remoteComments]);

  // Handle scroll-snap changes in Shorts
  const handleShortsScroll = useCallback(() => {
    const el = shortsContainerRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeShortIdx && idx >= 0 && idx < shortsQueue.length) {
      setActiveShortIdx(idx);
      setCommentsOpen(false);
      setShortsMenuOpen(false);
    }
  }, [activeShortIdx, shortsQueue.length]);

  const jumpToShort = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(shortsQueue.length - 1, nextIdx));
      setActiveShortIdx(clamped);
      setCommentsOpen(false);
      setShortsMenuOpen(false);
      const container = shortsContainerRef.current;
      if (container) {
        const target = container.children[clamped] as HTMLElement | undefined;
        target?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    [shortsQueue.length]
  );

  // Desktop Keyboard Arrow Navigation in Shorts + Sync browser fullscreen listener
  useEffect(() => {
    const onFs = () => setPlayerFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    if (navSection !== 'shorts' || viewMode !== 'feed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        jumpToShort(activeShortIdx + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        jumpToShort(activeShortIdx - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navSection, viewMode, activeShortIdx, jumpToShort]);

  // Styling tokens strictly obeying YouTube spec
  const bgMain = ytDark ? 'bg-[#0F0F0F] text-[#F1F1F1]' : 'bg-[#FFFFFF] text-[#0F0F0F]';
  const bgHeader = ytDark ? 'bg-[#0F0F0F]/95 border-[#272727]' : 'bg-[#FFFFFF]/95 border-[#E5E5E5]';
  const textSecondary = ytDark ? 'text-[#AAAAAA]' : 'text-[#606060]';
  const chipInactive = ytDark ? 'bg-[#272727] text-[#F1F1F1] hover:bg-[#3F3F3F]' : 'bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5]';
  const chipActive = ytDark ? 'bg-[#FFFFFF] text-[#0F0F0F]' : 'bg-[#0F0F0F] text-[#FFFFFF]';
  const iconBtnClass = ytDark
    ? 'w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#272727] text-[#F1F1F1] transition-colors shrink-0'
    : 'w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#F2F2F2] text-[#0F0F0F] transition-colors shrink-0';
  const pillSurface = ytDark ? 'bg-[#272727] hover:bg-[#3F3F3F] text-[#F1F1F1]' : 'bg-[#F2F2F2] hover:bg-[#E5E5E5] text-[#0F0F0F]';

  const isColdStart = profile.watchHistory.length === 0 && profile.likedVideos.length === 0;

  return (
    <div
      className={`font-yt min-h-[calc(100dvh-var(--eclipse-topbar-h,52px))] flex flex-col ${bgMain}`}
      onClick={() => {
        if (cardMenuId) setCardMenuId(null);
      }}
    >
      <div ref={feedTopRef} />

      {/* Sticky 56px Top Navigation Bar */}
      <header className={`sticky top-[var(--eclipse-topbar-h,52px)] z-30 h-14 px-2 sm:px-4 border-b backdrop-blur-md flex items-center justify-between gap-2 ${bgHeader}`}>
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((o) => !o)}
            className={iconBtnClass}
            title="Toggle navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handleLogoClick}
            className="flex items-center gap-1.5 px-1.5 py-1 rounded-lg hover:opacity-90"
            title="Eclipze Stream Home"
          >
            <span className="w-7 h-5 rounded-[6px] bg-[#FF0000] flex items-center justify-center shadow-sm">
              <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
            </span>
            <span className="text-[18px] font-bold tracking-[-0.03em] hidden sm:inline">Stream</span>
          </button>
        </div>

        {/* Pill Search Bar + Live Non-Destructive Autocomplete */}
        <div className="relative flex-1 max-w-[580px] mx-1 sm:mx-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeSearch(searchInput);
            }}
            className={`flex items-center h-10 rounded-[20px] border overflow-hidden ${
              ytDark ? 'bg-[#121212] border-[#303030] focus-within:border-[#1C62B9]' : 'bg-[#FFFFFF] border-[#CCCCCC] focus-within:border-[#1C62B9]'
            }`}
          >
            <input
              type="text"
              value={searchInput}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search"
              className="flex-1 min-w-0 h-full bg-transparent px-4 text-[14px] outline-none placeholder:text-[#888888]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#888888] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              className={`h-full px-4 border-l flex items-center justify-center ${
                ytDark ? 'bg-[#222222] border-[#303030] hover:bg-[#303030]' : 'bg-[#F8F8F8] border-[#CCCCCC] hover:bg-[#F0F0F0]'
              }`}
              title="Search"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          {/* Autocomplete & Search History Overlay */}
          {searchFocused && (suggestions.length > 0 || profile.searchHistory.length > 0) && (
            <div
              className={`absolute left-0 right-0 top-11 z-50 rounded-2xl border shadow-2xl overflow-hidden py-1.5 ${
                ytDark ? 'bg-[#212121] border-[#383838]' : 'bg-white border-[#E5E5E5]'
              }`}
            >
              {!searchInput.trim() &&
                profile.searchHistory.slice(0, 6).map((term) => (
                  <div
                    key={term}
                    className={`flex items-center justify-between px-3.5 py-2 text-[14px] ${
                      ytDark ? 'hover:bg-[#383838]' : 'hover:bg-[#F2F2F2]'
                    }`}
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        executeSearch(term);
                      }}
                      className="flex-1 flex items-center gap-3 text-left truncate"
                    >
                      <History className={`w-4 h-4 shrink-0 ${textSecondary}`} />
                      <span className="truncate">{term}</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setProfile((prev) => ({
                          ...prev,
                          searchHistory: prev.searchHistory.filter((s) => s !== term),
                        }));
                      }}
                      className={`text-xs px-2 py-0.5 rounded hover:underline ${textSecondary}`}
                    >
                      Remove
                    </button>
                  </div>
                ))}

              {searchInput.trim() &&
                suggestions.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      executeSearch(sug);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2 text-[14px] text-left ${
                      ytDark ? 'hover:bg-[#383838]' : 'hover:bg-[#F2F2F2]'
                    }`}
                  >
                    <Search className={`w-4 h-4 shrink-0 ${textSecondary}`} />
                    <span className="truncate">{sug}</span>
                  </button>
                ))}
            </div>
          )}
        </div>

        {/* Circular Action Buttons (Engine Toggle, Theme Toggle — Refresh is in the unified top bar) */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onChangeYoutubeEngine(youtubeEngine === 'youtube' ? 'piped' : 'youtube')}
            className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-[18px] text-[12px] font-medium ${pillSurface}`}
            title="Switch upstream proxy resolver"
          >
            <Tv className="w-3.5 h-3.5 text-[#3EA6FF]" />
            <span>{youtubeEngine === 'piped' ? 'Piped' : 'Proxy'}</span>
          </button>

          <button
            type="button"
            onClick={() => setYtDark((d) => !d)}
            className={iconBtnClass}
            title={ytDark ? 'Light Stream theme' : 'Dark Stream theme'}
          >
            <SunMoon className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      {/* Main Content Shell: Collapsible Left Rail (Desktop) + Main Stage */}
      <div className="flex-1 flex min-w-0 relative">
        {/* Left Navigation Sidebar (Desktop >= md, collapsible 240px <-> 72px) */}
        {viewMode !== 'watch' && (
          <aside
            className={`hidden md:flex flex-col shrink-0 sticky top-[calc(var(--eclipse-topbar-h,52px)+56px)] h-[calc(100dvh-var(--eclipse-topbar-h,52px)-56px)] overflow-y-auto py-2 transition-all duration-150 ${
              sidebarOpen ? 'w-[240px] px-3' : 'w-[72px] px-1.5 items-center'
            } ${ytDark ? 'bg-[#0F0F0F]' : 'bg-[#FFFFFF]'}`}
          >
            {[
              { id: 'home', label: 'Home', icon: Home },
              { id: 'shorts', label: 'Shorts', icon: Flame },
              { id: 'subscriptions', label: 'Subscriptions', icon: Tv },
              { id: 'library', label: 'You', icon: ListVideo },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = viewMode === 'feed' && navSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setViewMode('feed');
                    setNavSection(item.id as typeof navSection);
                  }}
                  className={`flex items-center rounded-[10px] transition-colors ${
                    sidebarOpen ? 'gap-5 px-3 h-10 w-full text-left text-[14px]' : 'flex-col justify-center gap-1 py-3 w-16 text-[10px]'
                  } ${
                    isActive
                      ? ytDark
                        ? 'bg-[#272727] font-semibold text-[#F1F1F1]'
                        : 'bg-[#F2F2F2] font-semibold text-[#0F0F0F]'
                      : ytDark
                      ? 'text-[#F1F1F1] hover:bg-[#272727]/60'
                      : 'text-[#0F0F0F] hover:bg-[#F2F2F2]/70'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            {sidebarOpen && profile.subscribedChannels.length > 0 && (
              <div className={`mt-3 pt-3 border-t ${ytDark ? 'border-[#272727]' : 'border-[#E5E5E5]'}`}>
                <div className={`px-3 pb-2 text-[14px] font-semibold ${textSecondary}`}>Subscriptions</div>
                <div className="space-y-0.5">
                  {profile.subscribedChannels.slice(0, 10).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() =>
                        openChannelPage({
                          name: ch,
                          id: profile.subscribedChannelIds[ch],
                        })
                      }
                      className={`w-full flex items-center gap-3 px-3 h-9 rounded-[10px] text-[13px] text-left truncate ${
                        ytDark ? 'hover:bg-[#272727]' : 'hover:bg-[#F2F2F2]'
                      }`}
                    >
                      <span className="w-6 h-6 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                        {ch[0]?.toUpperCase() || 'C'}
                      </span>
                      <span className="truncate">{ch}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Active Center Stage */}
        <div className="flex-1 min-w-0 flex flex-col pb-16 md:pb-6">
          {/* ==================== WATCH PAGE ==================== */}
          {viewMode === 'watch' && activeVideo && (
            <div className={`max-w-[1480px] w-full mx-auto px-0 sm:px-4 pt-0 sm:pt-4 ${theaterMode ? 'space-y-4' : 'grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-5'}`}>
              <div className="min-w-0">
                {/* 16:9 Proxied Player Container */}
                <div
                  ref={playerWrapRef}
                  className={`relative w-full aspect-video bg-black sm:rounded-[12px] overflow-hidden shadow-lg ${theaterMode ? 'max-h-[75vh]' : ''}`}
                >
                  <iframe
                    ref={watchIframeRef}
                    key={`${activeVideo.id}-${watchStartOffset}-${youtubeEngine}`}
                    src={`/api/yt-proxy/player/${encodeURIComponent(activeVideo.id)}?autoplay=1&muted=${watchMuted ? 1 : 0}&short=0&start=${Math.floor(watchStartOffset)}&rate=${playerRate}&cc=${captionsOn ? 1 : 0}&engine=${youtubeEngine === 'piped' ? 'nocookie' : 'proxy'}`}
                    title={activeVideo.title}
                    allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0 block"
                  />
                </div>

                {/* Custom Player Control Bar (Proxy Progress, Seek, Speed, CC, Theater, Pop-out Mini) */}
                <div className={`mx-2 sm:mx-0 mt-2 px-3 py-2 rounded-[12px] flex flex-wrap items-center justify-between gap-2 text-[12px] tabular-nums ${ytDark ? 'bg-[#1A1A1A]' : 'bg-[#F2F2F2]'}`}>
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <button
                      type="button"
                      onClick={() => {
                        const cmd = playerPaused ? 'play' : 'pause';
                        sendPlayerCmd(watchIframeRef.current, activeVideo.id, cmd);
                        setPlayerPaused(!playerPaused);
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                      title={playerPaused ? 'Play' : 'Pause'}
                    >
                      {playerPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        sendPlayerCmd(watchIframeRef.current, activeVideo.id, watchMuted ? 'unmute' : 'mute');
                        setWatchMuted(!watchMuted);
                      }}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10"
                    >
                      {watchMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>

                    <span className="shrink-0">{formatClock(playerCurrentSec)}</span>
                    <div className="relative flex-1 flex items-center">
                      <div className="absolute inset-x-0 h-1 bg-white/15 rounded-full overflow-hidden pointer-events-none">
                        <div
                          className="h-full bg-white/35"
                          style={{ width: `${Math.min(100, (playerBufferedSec / Math.max(1, playerDurationSec)) * 100)}%` }}
                        />
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(1, playerDurationSec)}
                        value={Math.min(playerCurrentSec, Math.max(1, playerDurationSec))}
                        onChange={(e) => {
                          const t = Number(e.target.value);
                          setPlayerCurrentSec(t);
                          sendPlayerCmd(watchIframeRef.current, activeVideo.id, 'seek', { time: t });
                        }}
                        className="relative w-full accent-[#FF0000] h-1 cursor-pointer bg-transparent"
                      />
                    </div>
                    <span className={`shrink-0 ${textSecondary}`}>{formatClock(playerDurationSec)}</span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <select
                      value={playerRate}
                      onChange={(e) => {
                        const r = Number(e.target.value);
                        setPlayerRate(r);
                        sendPlayerCmd(watchIframeRef.current, activeVideo.id, 'rate', { rate: r });
                      }}
                      className={`h-7 px-2 rounded-lg text-[12px] outline-none ${ytDark ? 'bg-[#272727]' : 'bg-white'}`}
                      title="Playback Speed"
                    >
                      {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                        <option key={r} value={r}>
                          {r}x
                        </option>
                      ))}
                    </select>

                    <select
                      value={playerQuality}
                      onChange={(e) => {
                        setPlayerQuality(e.target.value);
                        sendPlayerCmd(watchIframeRef.current, activeVideo.id, 'quality', { quality: e.target.value });
                      }}
                      className={`h-7 px-2 rounded-lg text-[12px] outline-none ${ytDark ? 'bg-[#272727]' : 'bg-white'}`}
                      title="Quality"
                    >
                      <option value="auto">Auto</option>
                      <option value="hd1080">1080p</option>
                      <option value="hd720">720p</option>
                      <option value="large">480p</option>
                      <option value="medium">360p</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setCaptionsOn((c) => !c)}
                      className={`h-7 px-2 rounded-lg flex items-center gap-1 ${captionsOn ? 'bg-[#FFFFFF] text-[#0F0F0F]' : pillSurface}`}
                      title="Captions"
                    >
                      <Captions className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setTheaterMode((t) => !t)}
                      className={`hidden lg:flex h-7 px-2 rounded-lg items-center gap-1 ${theaterMode ? 'bg-[#FFFFFF] text-[#0F0F0F]' : pillSurface}`}
                      title="Theater mode"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (document.fullscreenElement) {
                          document.exitFullscreen().catch(() => {});
                        } else {
                          playerWrapRef.current?.requestFullscreen?.().catch(() => {});
                        }
                      }}
                      className={`h-7 px-2 rounded-lg flex items-center gap-1 ${playerFullscreen ? 'bg-[#FFFFFF] text-[#0F0F0F]' : pillSurface}`}
                      title="Fullscreen"
                    >
                      {playerFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onPopToMiniPlayer({
                          id: activeVideo.id,
                          title: videoDetail?.title || activeVideo.title,
                          kind: 'youtube',
                          subtitle: videoDetail?.channel || activeVideo.channel,
                        })
                      }
                      className={`h-7 px-2.5 rounded-lg flex items-center gap-1 ${pillSurface}`}
                      title="Pop-out Mini Player"
                    >
                      <PictureInPicture2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setViewMode('feed')}
                      className={`h-7 px-2.5 rounded-lg flex items-center gap-1 ${pillSurface}`}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back
                    </button>
                  </div>
                </div>

                {/* Video Title, Channel Bar & Exact Segmented Engagement Buttons */}
                <div className="px-3 sm:px-0 pt-3 space-y-3">
                  <h1 className="text-[20px] font-bold leading-[28px] tracking-[-0.01em]">
                    {videoDetail?.title || activeVideo.title}
                  </h1>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          openChannelPage({
                            name: videoDetail?.channel || activeVideo.channel,
                            id: videoDetail?.channelId || activeVideo.channelId,
                            avatar: videoDetail?.channelAvatar || activeVideo.channelAvatar,
                            subscribers: videoDetail?.subscriberCount,
                          })
                        }
                        className="flex items-center gap-3 min-w-0 text-left hover:opacity-85 transition-opacity"
                        title="Open channel page"
                      >
                        {videoDetail?.channelAvatar || activeVideo.channelAvatar ? (
                          <img
                            src={videoDetail?.channelAvatar || activeVideo.channelAvatar}
                            alt={videoDetail?.channel || activeVideo.channel}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-red-600 text-white font-bold flex items-center justify-center shrink-0">
                            {(videoDetail?.channel || activeVideo.channel || 'C')[0]?.toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-[15px] font-semibold truncate">{videoDetail?.channel || activeVideo.channel}</div>
                          <div className={`text-[12px] ${textSecondary}`}>
                            {videoDetail?.subscriberCount || 'Creator Channel'}
                          </div>
                        </div>
                      </button>

                      {(() => {
                        const ch = videoDetail?.channel || activeVideo.channel;
                        const isSub = profile.subscribedChannels.includes(ch);
                        const hasBell = profile.bellChannels.includes(ch);
                        return (
                          <div className="flex items-center gap-1.5 ml-2">
                            <button
                              type="button"
                              onClick={() => handleToggleSubscribe(ch, videoDetail?.channelId || activeVideo.channelId)}
                              className={`h-9 px-4 rounded-[18px] text-[14px] font-medium transition-colors ${
                                isSub
                                  ? ytDark
                                    ? 'bg-[#272727] text-[#F1F1F1] hover:bg-[#3F3F3F]'
                                    : 'bg-[#F2F2F2] text-[#0F0F0F] hover:bg-[#E5E5E5]'
                                  : ytDark
                                  ? 'bg-[#FFFFFF] text-[#0F0F0F] hover:bg-[#E6E6E6]'
                                  : 'bg-[#0F0F0F] text-[#FFFFFF] hover:bg-[#272727]'
                              }`}
                            >
                              {isSub ? 'Subscribed' : 'Subscribe'}
                            </button>
                            {isSub && (
                              <button
                                type="button"
                                onClick={() => handleToggleBell(ch)}
                                className={`w-9 h-9 rounded-full flex items-center justify-center ${pillSurface}`}
                                title="Toggle Notifications"
                              >
                                {hasBell ? <BellRing className="w-4 h-4 text-[#3EA6FF]" /> : <Bell className="w-4 h-4" />}
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Segmented Like/Dislike Pill + Share + Save */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className={`inline-flex items-center h-9 rounded-[18px] overflow-hidden ${ytDark ? 'bg-[#272727]' : 'bg-[#F2F2F2]'}`}>
                        <button
                          type="button"
                          onClick={() => handleLikeVideo(activeVideo)}
                          className={`h-full px-3.5 flex items-center gap-1.5 text-[14px] font-medium ${
                            profile.likedVideos.includes(activeVideo.id) ? 'text-[#3EA6FF]' : ''
                          } ${ytDark ? 'hover:bg-[#3F3F3F]' : 'hover:bg-[#E5E5E5]'}`}
                        >
                          <ThumbsUp className={`w-4 h-4 ${profile.likedVideos.includes(activeVideo.id) ? 'fill-current' : ''}`} />
                          <span>Like</span>
                        </button>
                        <div className={`w-px h-5 ${ytDark ? 'bg-white/15' : 'bg-black/15'}`} />
                        <button
                          type="button"
                          onClick={() => handleDislikeVideo(activeVideo)}
                          className={`h-full px-3 flex items-center ${
                            profile.dislikedVideos.includes(activeVideo.id) ? 'text-rose-400' : ''
                          } ${ytDark ? 'hover:bg-[#3F3F3F]' : 'hover:bg-[#E5E5E5]'}`}
                        >
                          <ThumbsDown className={`w-4 h-4 ${profile.dislikedVideos.includes(activeVideo.id) ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onShareVideo?.(activeVideo);
                          showYtToast('Opened Share sheet');
                        }}
                        className={`h-9 px-3.5 rounded-[18px] inline-flex items-center gap-1.5 text-[14px] font-medium ${pillSurface}`}
                      >
                        <Share2 className="w-4 h-4" />
                        <span>Share</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleWatchLater(activeVideo)}
                        className={`h-9 px-3.5 rounded-[18px] inline-flex items-center gap-1.5 text-[14px] font-medium ${pillSurface}`}
                      >
                        {profile.watchLater.some((w) => w.id === activeVideo.id) ? (
                          <BookmarkCheck className="w-4 h-4 text-[#3EA6FF]" />
                        ) : (
                          <BookmarkPlus className="w-4 h-4" />
                        )}
                        <span>Save</span>
                      </button>
                    </div>
                  </div>

                  {/* Expandable Description Box (displays exact comma-formatted views when available!) */}
                  <div
                    onClick={() => setDescExpanded((e) => !e)}
                    className={`p-3 rounded-[12px] cursor-pointer text-[14px] leading-[20px] ${
                      ytDark ? 'bg-[#272727] hover:bg-[#303030]' : 'bg-[#F2F2F2] hover:bg-[#EAEAEA]'
                    }`}
                  >
                    <div className="font-semibold mb-1 tabular-nums">
                      {formatExactViews(videoDetail?.views || activeVideo.views, videoDetail?.viewCount ?? activeVideo.viewCount)} · {videoDetail?.published || activeVideo.published || 'Recent'}
                    </div>
                    <p className={`whitespace-pre-line ${descExpanded ? '' : 'line-clamp-2'} ${ytDark ? 'text-[#E1E1E1]' : 'text-[#202020]'}`}>
                      {videoDetail?.description || activeVideo.description || `Watch ${activeVideo.title} by ${activeVideo.channel} through Eclipze Proxy.`}
                    </p>
                    <span className="text-[13px] font-semibold mt-1 inline-block">{descExpanded ? 'Show less' : '...more'}</span>
                  </div>

                  {/* Watch Comments Section */}
                  <div className="pt-2 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[18px] font-bold">{combinedComments.length} Comments</h2>
                      <div className="flex items-center gap-1.5">
                        {(['top', 'newest'] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setCommentSort(s)}
                            className={`h-8 px-3 rounded-[8px] text-[13px] font-medium capitalize ${
                              commentSort === s ? chipActive : chipInactive
                            }`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitComment(activeVideo.id);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        placeholder="Add a comment..."
                        className={`flex-1 bg-transparent border-b pb-1.5 text-[14px] outline-none ${
                          ytDark ? 'border-[#383838] focus:border-white' : 'border-[#CCCCCC] focus:border-black'
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={!commentDraft.trim()}
                        className="h-9 px-4 rounded-[18px] bg-[#3EA6FF] text-[#0F0F0F] text-[13px] font-semibold disabled:opacity-40"
                      >
                        Comment
                      </button>
                    </form>

                    {commentsLoading && <div className={`text-[13px] ${textSecondary}`}>Loading comments...</div>}

                    <div className="space-y-4 pb-6">
                      {combinedComments.map((c) => (
                        <div key={c.id} className="flex items-start gap-3">
                          {c.avatar ? (
                            <img src={c.avatar} alt={c.author} referrerPolicy="no-referrer" className="w-9 h-9 rounded-full object-cover shrink-0" />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                              {c.author.replace('@', '')[0]?.toUpperCase() || 'U'}
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 text-[12px]">
                              <span className="font-semibold">{c.author}</span>
                              <span className={textSecondary}>{c.published}</span>
                            </div>
                            <p className="text-[14px] leading-[20px] mt-0.5 break-words">{c.text}</p>
                            <div className={`flex items-center gap-3 mt-1.5 text-[12px] ${textSecondary}`}>
                              <button
                                type="button"
                                onClick={() =>
                                  setRemoteComments((prev) =>
                                    prev.map((x) => (x.id === c.id ? { ...x, likedByMe: !x.likedByMe } : x))
                                  )
                                }
                                className={`inline-flex items-center gap-1 ${c.likedByMe ? 'text-[#3EA6FF]' : ''}`}
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                <span>{c.likes}</span>
                              </button>
                              {Number(c.repliesCount) > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setOpenRepliesId((cur) => (cur === c.id ? null : c.id))}
                                  className="text-[#3EA6FF] font-semibold"
                                >
                                  {openRepliesId === c.id ? 'Hide' : c.repliesCount} replies
                                </button>
                              )}
                            </div>
                            {openRepliesId === c.id && (
                              <div className={`mt-2 pl-3 border-l-2 space-y-1.5 text-[12px] ${ytDark ? 'border-[#383838] text-[#CCCCCC]' : 'border-[#E0E0E0] text-[#404040]'}`}>
                                {(c.replies && c.replies.length > 0
                                  ? c.replies
                                  : [
                                      {
                                        id: `${c.id}-r1`,
                                        author: `@${(activeVideo.channel || 'creator').replace(/\s+/g, '')}`,
                                        text: 'Appreciate everyone tuning in!',
                                        published: c.published || 'recently',
                                      },
                                    ]
                                ).map((rep) => (
                                  <div key={rep.id}>
                                    <span className="font-semibold mr-1.5">{rep.author}</span>
                                    <span>{rep.text}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Up Next Sidebar */}
              <div className="px-3 sm:px-0 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[16px] font-bold">Up Next</span>
                  <label className="inline-flex items-center gap-2 text-[12px] cursor-pointer">
                    <span className={textSecondary}>Autoplay</span>
                    <input
                      type="checkbox"
                      checked={autoplayNext}
                      onChange={(e) => setAutoplayNext(e.target.checked)}
                      className="accent-[#3EA6FF]"
                    />
                  </label>
                </div>

                <div className="space-y-2.5">
                  {(videoDetail?.related || feedVideos.filter((v) => v.id !== activeVideo.id)).slice(0, 14).map((rel) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => openWatchVideo(rel)}
                      className="w-full flex gap-2.5 text-left group"
                    >
                      <div className="relative w-40 aspect-video rounded-[8px] overflow-hidden bg-black shrink-0">
                        <img
                          src={proxiedThumb(rel.id, rel.thumbnail)}
                          alt={rel.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        {rel.duration && (
                          <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/80 text-white text-[11px] font-semibold tabular-nums">
                            {rel.duration}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] font-medium leading-[19px] line-clamp-2 group-hover:text-[#3EA6FF]">
                          {rel.title}
                        </div>
                        <div className={`text-[12px] mt-1 truncate ${textSecondary}`}>{rel.channel}</div>
                        <div className={`text-[12px] truncate ${textSecondary}`}>
                          {formatCompactViews(rel.views, rel.viewCount)} {rel.published ? `• ${rel.published}` : ''}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ==================== SEARCH RESULTS VIEW ==================== */}
          {viewMode === 'search' && (
            <div className="max-w-[1160px] w-full mx-auto px-3 sm:px-6 pt-3 space-y-4">
              {/* Type + Upload Date + Duration + Sort Filter Bar */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'video', label: 'Videos' },
                    { id: 'short', label: 'Shorts' },
                    { id: 'channel', label: 'Channels' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSearchType(t.id);
                      executeSearch(submittedQuery || searchInput, t.id, uploadDateFilter, durationFilter, sortFilter);
                    }}
                    className={`h-8 px-3 rounded-[8px] text-[14px] font-medium shrink-0 ${
                      searchType === t.id ? chipActive : chipInactive
                    }`}
                  >
                    {t.label}
                  </button>
                ))}

                <div className={`w-px h-5 mx-1 shrink-0 ${ytDark ? 'bg-[#303030]' : 'bg-[#DDDDDD]'}`} />

                <SlidersHorizontal className={`w-4 h-4 shrink-0 ${textSecondary}`} />
                <select
                  value={uploadDateFilter}
                  onChange={(e) => {
                    const nextDate = e.target.value as typeof uploadDateFilter;
                    setUploadDateFilter(nextDate);
                    executeSearch(submittedQuery || searchInput, searchType, nextDate, durationFilter, sortFilter);
                  }}
                  aria-label="Filter by upload date"
                  className={`h-8 px-3 rounded-[8px] text-[13px] font-medium outline-none shrink-0 ${
                    ytDark ? 'bg-[#272727] text-[#F1F1F1]' : 'bg-[#F2F2F2] text-[#0F0F0F]'
                  }`}
                >
                  {UPLOAD_DATE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  value={durationFilter}
                  onChange={(e) => {
                    const nextDur = e.target.value as typeof durationFilter;
                    setDurationFilter(nextDur);
                    executeSearch(submittedQuery || searchInput, searchType, uploadDateFilter, nextDur, sortFilter);
                  }}
                  aria-label="Filter by duration"
                  className={`h-8 px-3 rounded-[8px] text-[13px] font-medium outline-none shrink-0 ${
                    ytDark ? 'bg-[#272727] text-[#F1F1F1]' : 'bg-[#F2F2F2] text-[#0F0F0F]'
                  }`}
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  value={sortFilter}
                  onChange={(e) => {
                    const nextSort = e.target.value as typeof sortFilter;
                    setSortFilter(nextSort);
                    executeSearch(submittedQuery || searchInput, searchType, uploadDateFilter, durationFilter, nextSort);
                  }}
                  aria-label="Sort results"
                  className={`h-8 px-3 rounded-[8px] text-[13px] font-medium outline-none shrink-0 ${
                    ytDark ? 'bg-[#272727] text-[#F1F1F1]' : 'bg-[#F2F2F2] text-[#0F0F0F]'
                  }`}
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      Sort: {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {searchLoading ? (
                <div className="space-y-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex flex-col sm:flex-row gap-4 animate-pulse">
                      <div className={`w-full sm:w-[340px] aspect-video rounded-[12px] ${ytDark ? 'bg-[#272727]' : 'bg-[#E5E5E5]'}`} />
                      <div className="flex-1 space-y-2 py-2">
                        <div className={`h-5 w-3/4 rounded ${ytDark ? 'bg-[#272727]' : 'bg-[#E5E5E5]'}`} />
                        <div className={`h-4 w-1/2 rounded ${ytDark ? 'bg-[#272727]' : 'bg-[#E5E5E5]'}`} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (searchType === 'channel' ? searchChannels.length === 0 : searchResults.length === 0 && searchChannels.length === 0) ? (
                <div className="py-16 text-center space-y-2">
                  <p className="text-[18px] font-bold">No results found for "{submittedQuery}"</p>
                  <p className={`text-[14px] ${textSecondary}`}>Try adjusting keywords, duration, or upload date filters.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Matching Channels Strip / Full List */}
                  {searchChannels.length > 0 && (searchType === 'all' || searchType === 'channel') && (
                    <div className="space-y-3">
                      {searchChannels.slice(0, searchType === 'channel' ? 20 : 3).map((ch) => {
                        const isSub = profile.subscribedChannels.includes(ch.name);
                        return (
                          <div
                            key={`${ch.id}-${ch.name}`}
                            className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 p-4 rounded-[14px] border ${
                              ytDark ? 'bg-[#181818] border-[#2B2B2B]' : 'bg-[#F8F8F8] border-[#E5E5E5]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => openChannelPage(ch)}
                              className="flex items-center gap-4 min-w-0 flex-1 text-left group"
                            >
                              {ch.avatar ? (
                                <img
                                  src={ch.avatar}
                                  alt={ch.name}
                                  referrerPolicy="no-referrer"
                                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover shrink-0 border border-white/10"
                                />
                              ) : (
                                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-600 text-white text-xl font-bold flex items-center justify-center shrink-0">
                                  {ch.name[0]?.toUpperCase() || 'C'}
                                </div>
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[17px] font-bold truncate group-hover:text-[#3EA6FF]">{ch.name}</span>
                                  {ch.verified && <CheckCircle2 className="w-4 h-4 text-[#AAAAAA] shrink-0" />}
                                </div>
                                <div className={`text-[12px] ${textSecondary} flex flex-wrap items-center gap-1.5`}>
                                  {ch.handle && <span>{ch.handle}</span>}
                                  {ch.handle && ch.subscribers && <span>•</span>}
                                  {ch.subscribers && <span>{ch.subscribers}</span>}
                                  {ch.videoCount && <span>• {ch.videoCount}</span>}
                                </div>
                                {ch.description && (
                                  <p className={`text-[12px] line-clamp-1 ${textSecondary}`}>{ch.description}</p>
                                )}
                              </div>
                            </button>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => openChannelPage(ch)}
                                className={`h-9 px-4 rounded-[18px] text-[13px] font-medium ${pillSurface}`}
                              >
                                View Channel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleSubscribe(ch.name, ch.id.startsWith('UC') ? ch.id : undefined)}
                                className={`h-9 px-4 rounded-[18px] text-[13px] font-medium ${
                                  isSub
                                    ? pillSurface
                                    : ytDark
                                    ? 'bg-[#FFFFFF] text-[#0F0F0F] hover:bg-[#E5E5E5]'
                                    : 'bg-[#0F0F0F] text-[#FFFFFF] hover:bg-[#272727]'
                                }`}
                              >
                                {isSub ? 'Subscribed' : 'Subscribe'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {searchType !== 'channel' && searchResults.map((v) => (
                    <div key={v.id} className="flex flex-col sm:flex-row gap-3 sm:gap-4 group">
                      <button
                        type="button"
                        onClick={() => openWatchVideo(v)}
                        className="relative w-full sm:w-[360px] aspect-video rounded-[12px] overflow-hidden bg-black shrink-0"
                      >
                        <img
                          src={proxiedThumb(v.id, v.thumbnail)}
                          alt={v.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        {v.duration && (
                          <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white text-[12px] font-semibold tabular-nums">
                            {v.duration}
                          </span>
                        )}
                      </button>

                      <div className="flex-1 min-w-0 py-0.5 space-y-1.5">
                        <button type="button" onClick={() => openWatchVideo(v)} className="text-left">
                          <h3 className="text-[16px] sm:text-[18px] font-medium leading-[24px] line-clamp-2 group-hover:text-[#3EA6FF]">
                            {v.title}
                          </h3>
                        </button>
                        <div className={`text-[12px] sm:text-[13px] ${textSecondary}`}>
                          {formatCompactViews(v.views, v.viewCount)} {v.published ? `• ${v.published}` : ''}
                        </div>
                        <button
                          type="button"
                          onClick={() => openChannelPage({ name: v.channel, id: v.channelId, avatar: v.channelAvatar })}
                          className="flex items-center gap-2 pt-1 hover:opacity-80 text-left"
                        >
                          {v.channelAvatar ? (
                            <img src={v.channelAvatar} alt={v.channel} referrerPolicy="no-referrer" className="w-6 h-6 rounded-full object-cover" />
                          ) : (
                            <div className="w-6 h-6 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                              {v.channel[0]?.toUpperCase() || 'C'}
                            </div>
                          )}
                          <span className={`text-[13px] hover:underline ${textSecondary}`}>{v.channel}</span>
                        </button>
                        {v.description && <p className={`text-[12px] line-clamp-2 pt-1 ${textSecondary}`}>{v.description}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ==================== DEDICATED CHANNEL PAGE VIEW ==================== */}
          {viewMode === 'channel' && channelData && (
            <div className="max-w-[1280px] w-full mx-auto px-3 sm:px-6 pt-3 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (submittedQuery) setViewMode('search');
                    else setViewMode('feed');
                  }}
                  className={`h-9 px-3.5 rounded-[18px] text-[13px] font-medium inline-flex items-center gap-1.5 ${pillSurface}`}
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
              </div>

              {/* Channel Banner */}
              <div className={`w-full h-32 sm:h-44 rounded-[16px] overflow-hidden relative ${ytDark ? 'bg-[#1F1F1F]' : 'bg-[#EAEAEA]'}`}>
                {channelData.channel.banner ? (
                  <img
                    src={channelData.channel.banner}
                    alt={`${channelData.channel.name} banner`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-r from-[#272727] via-[#1c2331] to-[#272727]" />
                )}
              </div>

              {/* Channel Identity Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 px-1">
                <div className="flex items-center gap-4 min-w-0">
                  {channelData.channel.avatar ? (
                    <img
                      src={channelData.channel.avatar}
                      alt={channelData.channel.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-white/15 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-600 text-white text-2xl font-bold flex items-center justify-center shrink-0">
                      {channelData.channel.name[0]?.toUpperCase() || 'C'}
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <h1 className="text-[22px] sm:text-[26px] font-bold truncate">{channelData.channel.name}</h1>
                      {channelData.channel.verified && <CheckCircle2 className="w-5 h-5 text-[#AAAAAA] shrink-0" />}
                    </div>
                    <div className={`text-[13px] ${textSecondary} flex flex-wrap items-center gap-2`}>
                      {channelData.channel.handle && <span>{channelData.channel.handle}</span>}
                      {channelData.channel.subscribers && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {channelData.channel.subscribers}
                        </span>
                      )}
                      {channelData.channel.videoCount && <span>{channelData.channel.videoCount}</span>}
                    </div>
                    {channelData.channel.description && (
                      <p className={`text-[13px] max-w-2xl line-clamp-2 ${textSecondary}`}>{channelData.channel.description}</p>
                    )}
                  </div>
                </div>

                {(() => {
                  const chName = channelData.channel.name;
                  const isSub = profile.subscribedChannels.includes(chName);
                  const hasBell = profile.bellChannels.includes(chName);
                  return (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSubscribe(chName, channelData.channel.id?.startsWith('UC') ? channelData.channel.id : undefined)}
                        className={`h-10 px-5 rounded-[20px] text-[14px] font-semibold ${
                          isSub
                            ? pillSurface
                            : ytDark
                            ? 'bg-[#FFFFFF] text-[#0F0F0F] hover:bg-[#E5E5E5]'
                            : 'bg-[#0F0F0F] text-[#FFFFFF] hover:bg-[#272727]'
                        }`}
                      >
                        {isSub ? 'Subscribed' : 'Subscribe'}
                      </button>
                      {isSub && (
                        <button
                          type="button"
                          onClick={() => handleToggleBell(chName)}
                          className={`w-10 h-10 rounded-full flex items-center justify-center ${pillSurface}`}
                          title="Notifications"
                        >
                          {hasBell ? <BellRing className="w-4 h-4 text-[#3EA6FF]" /> : <Bell className="w-4 h-4" />}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Channel Sub-Tabs: Videos | Shorts */}
              <div className={`flex items-center gap-6 border-b ${ytDark ? 'border-[#272727]' : 'border-[#E5E5E5]'}`}>
                <button
                  type="button"
                  onClick={() => setChannelTab('videos')}
                  className={`pb-2.5 text-[14px] font-semibold border-b-2 transition-colors ${
                    channelTab === 'videos'
                      ? ytDark
                        ? 'border-white text-white'
                        : 'border-black text-black'
                      : `border-transparent ${textSecondary}`
                  }`}
                >
                  Videos ({channelData.videos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setChannelTab('shorts')}
                  className={`pb-2.5 text-[14px] font-semibold border-b-2 transition-colors ${
                    channelTab === 'shorts'
                      ? ytDark
                        ? 'border-white text-white'
                        : 'border-black text-black'
                      : `border-transparent ${textSecondary}`
                  }`}
                >
                  Shorts ({channelData.shorts.length})
                </button>
              </div>

              {channelLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 py-4">
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                    <div key={i} className="space-y-2 animate-pulse">
                      <div className={`aspect-video rounded-[12px] ${ytDark ? 'bg-[#272727]' : 'bg-[#E5E5E5]'}`} />
                      <div className={`h-4 w-4/5 rounded ${ytDark ? 'bg-[#272727]' : 'bg-[#E5E5E5]'}`} />
                    </div>
                  ))}
                </div>
              ) : channelTab === 'videos' ? (
                channelData.videos.length === 0 ? (
                  <p className={`py-10 text-center text-[14px] ${textSecondary}`}>No channel videos loaded yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-8">
                    {channelData.videos.map((v) => (
                      <button key={v.id} type="button" onClick={() => openWatchVideo(v)} className="text-left group">
                        <div className="relative aspect-video rounded-[12px] overflow-hidden bg-black">
                          <img
                            src={proxiedThumb(v.id, v.thumbnail)}
                            alt={v.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          {v.duration && (
                            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white text-[11px] font-semibold tabular-nums">
                              {v.duration}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 text-[14px] font-medium line-clamp-2 group-hover:text-[#3EA6FF]">{v.title}</div>
                        <div className={`text-[12px] mt-0.5 ${textSecondary}`}>
                          {formatCompactViews(v.views, v.viewCount)} {v.published ? `• ${v.published}` : ''}
                        </div>
                      </button>
                    ))}
                  </div>
                )
              ) : channelData.shorts.length === 0 ? (
                <p className={`py-10 text-center text-[14px] ${textSecondary}`}>No Shorts found on this channel.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 pb-8">
                  {channelData.shorts.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => openWatchVideo({ ...s, isShort: true }, undefined, channelData.shorts)}
                      className="text-left group"
                    >
                      <div className="relative aspect-[9/16] rounded-[12px] overflow-hidden bg-black">
                        <img
                          src={proxiedThumb(s.id, s.thumbnail)}
                          alt={s.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/85 to-transparent p-2">
                          <div className="text-[12px] font-semibold text-white line-clamp-2">{s.title}</div>
                          {s.views && <div className="text-[11px] text-white/80">{formatCompactViews(s.views, s.viewCount)}</div>}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ==================== SHORTS FEED (ZERO BLACK SCREEN + RESUMES EXACT SHORT) ==================== */}
          {viewMode === 'feed' && navSection === 'shorts' && (
            <div className="flex-1 flex flex-col items-center justify-center relative">
              {shortsLoading && shortsQueue.length === 0 ? (
                <div className="h-[calc(100dvh-var(--eclipse-topbar-h,52px)-120px)] flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-[#FF0000]" />
                  <span className={`text-[14px] ${textSecondary}`}>Loading Shorts through proxy...</span>
                </div>
              ) : (
                <div className="relative w-full flex items-center justify-center">
                  {/* Audio Sound Header Banner when filtering by sound */}
                  {shortsQueryContext && (
                    <div className="absolute top-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1 rounded-full bg-black/80 text-white text-[12px] border border-white/15">
                      <Music className="w-3.5 h-3.5 text-[#3EA6FF]" />
                      <span className="truncate max-w-[180px]">{shortsQueryContext}</span>
                      <button
                        type="button"
                        onClick={() => fetchShortsQueue({ reset: true, q: '' })}
                        className="text-rose-400 font-semibold"
                      >
                        Reset
                      </button>
                    </div>
                  )}

                  {/* Vertical Snap-Scroll Viewport */}
                  <div
                    ref={shortsContainerRef}
                    onScroll={handleShortsScroll}
                    className="w-full h-[calc(100dvh-var(--eclipse-topbar-h,52px)-112px)] md:h-[calc(100dvh-var(--eclipse-topbar-h,52px)-72px)] overflow-y-auto snap-y snap-mandatory no-scrollbar"
                  >
                    {shortsQueue.map((short, idx) => {
                      const isActive = idx === activeShortIdx;
                      const isLiked = profile.likedVideos.includes(short.id);
                      const isDisliked = profile.dislikedVideos.includes(short.id);
                      const isSub = profile.subscribedChannels.includes(short.channel);
                      const isPaused = Boolean(shortsPausedMap[short.id]);
                      const resumeStart = Math.floor(shortsElapsedMap[short.id] || 0);
                      const audioLabel = short.audioTrack || `Original sound — ${short.channel}`;

                      return (
                        <section
                          key={`${short.id}-${idx}`}
                          className="w-full h-full snap-start flex items-center justify-center px-1 sm:px-4 py-1 sm:py-3 relative"
                        >
                          <div className="relative flex items-end gap-3 h-full max-h-[820px]">
                            {/* 9:16 Video Frame — ZERO center overlays or backdrop-blur above the iframe so WebKit NEVER blacks out video */}
                            <div className="relative h-full aspect-[9/16] max-w-[calc(100vw-80px)] sm:max-w-[410px] rounded-[16px] overflow-hidden bg-black shadow-2xl">
                              {isActive ? (
                                <iframe
                                  ref={(el) => {
                                    shortIframeRefs.current[short.id] = el;
                                  }}
                                  key={`${short.id}-${youtubeEngine}`}
                                  src={`/api/yt-proxy/player/${encodeURIComponent(short.id)}?autoplay=1&loop=1&muted=${shortsMuted ? 1 : 0}&short=1&start=${resumeStart}&engine=${youtubeEngine === 'piped' ? 'nocookie' : 'proxy'}`}
                                  title={short.title}
                                  allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                                  allowFullScreen
                                  className="w-full h-full border-0 block bg-black"
                                />
                              ) : (
                                <img
                                  src={proxiedThumb(short.id, short.thumbnail)}
                                  alt={short.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              )}

                              {/* Top-Right Compact Mute & Play/Pause Corner HUD (NOT over center of video!) */}
                              <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextPaused = !isPaused;
                                    setShortsPausedMap((p) => ({ ...p, [short.id]: nextPaused }));
                                    sendPlayerCmd(shortIframeRefs.current[short.id], short.id, nextPaused ? 'pause' : 'play');
                                  }}
                                  className="w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black/90"
                                  title={isPaused ? 'Play Short' : 'Pause Short'}
                                >
                                  {isPaused ? <Play className="w-4 h-4 fill-white ml-0.5" /> : <Pause className="w-4 h-4" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextM = !shortsMuted;
                                    setShortsMuted(nextM);
                                    sendPlayerCmd(shortIframeRefs.current[short.id], short.id, nextM ? 'mute' : 'unmute');
                                  }}
                                  className="w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black/90"
                                  title={shortsMuted ? 'Unmute' : 'Mute'}
                                >
                                  {shortsMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                                </button>
                              </div>

                              {/* Bottom-Left Channel + Title + Music Audio Marquee Pill (strictly anchored in bottom HUD) */}
                              <div className="absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-3.5 pt-10 pb-3.5 text-white space-y-2 pointer-events-none">
                                <div className="flex items-center gap-2 pointer-events-auto">
                                  {short.channelAvatar ? (
                                    <img src={short.channelAvatar} alt={short.channel} referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover border border-white/25 shrink-0" />
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                      {short.channel[0]?.toUpperCase() || 'S'}
                                    </div>
                                  )}
                                  <span className="text-[14px] font-semibold truncate drop-shadow">@{short.channel.replace(/\s+/g, '')}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleSubscribe(short.channel, short.channelId)}
                                    className={`h-8 px-3.5 rounded-[18px] text-[12px] font-semibold shrink-0 ${
                                      isSub ? 'bg-[#272727] text-white' : 'bg-white text-[#0F0F0F]'
                                    }`}
                                  >
                                    {isSub ? 'Subscribed' : 'Subscribe'}
                                  </button>
                                </div>

                                <p className="text-[14px] leading-[19px] font-medium line-clamp-2 drop-shadow pointer-events-auto">
                                  {short.title}
                                </p>

                                {/* Bottom-Left Scrolling Audio Track Pill */}
                                <button
                                  type="button"
                                  onClick={() => handleOpenAudioFeed(short)}
                                  className="pointer-events-auto inline-flex items-center gap-2 max-w-[240px] h-7 px-2.5 rounded-full bg-black/65 border border-white/15 overflow-hidden text-[12px] font-medium tabular-nums"
                                  title="Open Audio Sound Feed"
                                >
                                  <Music className="w-3.5 h-3.5 shrink-0 text-[#3EA6FF]" />
                                  <span className="whitespace-nowrap overflow-hidden block w-40">
                                    <span className="inline-block animate-yt-marquee">{audioLabel} &nbsp; • &nbsp; {audioLabel}</span>
                                  </span>
                                </button>
                              </div>
                            </div>

                            {/* Right Vertical Action Rail + Up/Down Quick Navigation */}
                            <div className="flex flex-col items-center gap-3 pb-2 shrink-0 z-20">
                              <button
                                type="button"
                                onClick={() => jumpToShort(idx - 1)}
                                disabled={idx === 0}
                                className="w-10 h-10 rounded-full bg-[#272727] text-white flex items-center justify-center disabled:opacity-30 hover:bg-[#3F3F3F]"
                                title="Previous Short"
                              >
                                <ChevronUp className="w-5 h-5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleLikeVideo(short)}
                                className="flex flex-col items-center gap-1"
                              >
                                <span className={`w-11 h-11 rounded-full flex items-center justify-center ${isLiked ? 'bg-[#3EA6FF] text-[#0F0F0F]' : 'bg-[#272727] text-white hover:bg-[#3F3F3F]'}`}>
                                  <ThumbsUp className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
                                </span>
                                <span className="text-[11px] font-medium tabular-nums">{short.likes || 'Like'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDislikeVideo(short)}
                                className="flex flex-col items-center gap-1"
                              >
                                <span className={`w-11 h-11 rounded-full flex items-center justify-center ${isDisliked ? 'bg-rose-500 text-white' : 'bg-[#272727] text-white hover:bg-[#3F3F3F]'}`}>
                                  <ThumbsDown className="w-5 h-5" />
                                </span>
                                <span className="text-[11px] font-medium">Dislike</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setCommentsOpen((o) => !o)}
                                className="flex flex-col items-center gap-1"
                              >
                                <span className="w-11 h-11 rounded-full bg-[#272727] text-white hover:bg-[#3F3F3F] flex items-center justify-center">
                                  <MessageSquare className="w-5 h-5" />
                                </span>
                                <span className="text-[11px] font-medium tabular-nums">Comments</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  onShareVideo?.(short);
                                  showYtToast('Share Short');
                                }}
                                className="flex flex-col items-center gap-1"
                              >
                                <span className="w-11 h-11 rounded-full bg-[#272727] text-white hover:bg-[#3F3F3F] flex items-center justify-center">
                                  <Share2 className="w-5 h-5" />
                                </span>
                                <span className="text-[11px] font-medium">Share</span>
                              </button>

                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={() => setShortsMenuOpen((o) => !o)}
                                  className="w-11 h-11 rounded-full bg-[#272727] text-white hover:bg-[#3F3F3F] flex items-center justify-center"
                                >
                                  <MoreVertical className="w-5 h-5" />
                                </button>
                                {shortsMenuOpen && (
                                  <div className="absolute right-12 bottom-0 w-44 rounded-xl bg-[#212121] border border-[#383838] shadow-2xl py-1.5 text-[13px] text-white z-40">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleToggleWatchLater(short);
                                        setShortsMenuOpen(false);
                                      }}
                                      className="w-full px-3.5 py-2 text-left hover:bg-[#383838] flex items-center gap-2"
                                    >
                                      <BookmarkPlus className="w-4 h-4" />
                                      Save to Watch Later
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleNotInterested(short);
                                        setShortsMenuOpen(false);
                                        jumpToShort(idx + 1);
                                      }}
                                      className="w-full px-3.5 py-2 text-left hover:bg-[#383838] flex items-center gap-2"
                                    >
                                      <EyeOff className="w-4 h-4" />
                                      Not Interested
                                    </button>
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => jumpToShort(idx + 1)}
                                disabled={idx >= shortsQueue.length - 1}
                                className="w-10 h-10 rounded-full bg-[#272727] text-white flex items-center justify-center disabled:opacity-30 hover:bg-[#3F3F3F]"
                                title="Next Short"
                              >
                                <ChevronDown className="w-5 h-5" />
                              </button>
                            </div>
                          </div>
                        </section>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Shorts Comments Bottom Sheet (Mobile 68vh) / Side Panel (Desktop) */}
              {commentsOpen && activeShort && (
                <div className="fixed inset-0 z-50 md:inset-y-0 md:left-auto md:right-0 md:w-[400px] flex flex-col justify-end md:justify-stretch pointer-events-none">
                  <div
                    onClick={() => setCommentsOpen(false)}
                    className="fixed inset-0 bg-black/50 md:hidden pointer-events-auto"
                  />
                  <div
                    className={`relative pointer-events-auto w-full h-[68vh] md:h-full rounded-t-2xl md:rounded-none border-t md:border-l flex flex-col shadow-2xl ${
                      ytDark ? 'bg-[#212121] border-[#383838] text-[#F1F1F1]' : 'bg-white border-[#E5E5E5] text-[#0F0F0F]'
                    }`}
                  >
                    <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <h3 className="text-[18px] font-bold">Comments</h3>
                        <div className="flex gap-1">
                          {(['top', 'newest'] as const).map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setCommentSort(s)}
                              className={`h-7 px-2.5 rounded-[8px] text-[12px] font-medium capitalize ${
                                commentSort === s ? chipActive : chipInactive
                              }`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                      <button type="button" onClick={() => setCommentsOpen(false)} className={iconBtnClass}>
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                      {commentsLoading ? (
                        <div className={`text-[13px] ${textSecondary}`}>Loading comments...</div>
                      ) : combinedComments.length === 0 ? (
                        <div className={`text-[13px] ${textSecondary}`}>No comments yet. Be the first!</div>
                      ) : (
                        combinedComments.map((c) => (
                          <div key={c.id} className="flex items-start gap-2.5">
                            {c.avatar ? (
                              <img src={c.avatar} alt={c.author} referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover shrink-0" />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                {c.author.replace('@', '')[0]?.toUpperCase() || 'U'}
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 text-[12px]">
                                <span className="font-semibold">{c.author}</span>
                                <span className={textSecondary}>{c.published}</span>
                              </div>
                              <p className="text-[13px] leading-[19px] mt-0.5 break-words">{c.text}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitComment(activeShort.id);
                      }}
                      className="p-3 border-t border-white/10 flex items-center gap-2"
                    >
                      <input
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        placeholder="Add a comment..."
                        className={`flex-1 h-10 px-3.5 rounded-full text-[13px] outline-none ${
                          ytDark ? 'bg-[#121212] text-white' : 'bg-[#F2F2F2] text-black'
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={!commentDraft.trim()}
                        className="w-10 h-10 rounded-full bg-[#3EA6FF] text-[#0F0F0F] flex items-center justify-center disabled:opacity-40"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== LIBRARY / YOU VIEW ==================== */}
          {viewMode === 'feed' && navSection === 'library' && (
            <div className="max-w-[1280px] w-full mx-auto px-3 sm:px-6 pt-4 space-y-8">
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[20px] font-bold">Watch History (10s+ watched)</h2>
                  {profile.watchHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setProfile((p) => ({ ...p, watchHistory: [] }))}
                      className={`h-8 px-3 rounded-[8px] text-[13px] font-medium ${chipInactive}`}
                    >
                      Clear History
                    </button>
                  )}
                </div>
                {profile.watchHistory.length === 0 ? (
                  <p className={`text-[14px] ${textSecondary}`}>Videos and Shorts appear here automatically after 10 seconds of watching.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {profile.watchHistory.slice(0, 12).map((h) => (
                      <button
                        key={h.videoId}
                        type="button"
                        onClick={() =>
                          openWatchVideo({
                            id: h.videoId,
                            title: h.title,
                            channel: h.channel,
                            channelId: h.channelId,
                            category: h.category,
                            thumbnail: h.thumbnail,
                            duration: h.duration,
                            views: 'Watched',
                            published: 'History',
                            isShort: h.category === 'Shorts',
                          })
                        }
                        className="text-left group"
                      >
                        <div className="relative aspect-video rounded-[12px] overflow-hidden bg-black">
                          <img src={proxiedThumb(h.videoId, h.thumbnail)} alt={h.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25">
                            <div
                              className="h-full bg-[#FF0000]"
                              style={{ width: `${Math.min(100, (h.lastPositionSeconds / Math.max(1, h.totalDurationSeconds)) * 100)}%` }}
                            />
                          </div>
                        </div>
                        <div className="mt-2 text-[15px] font-medium line-clamp-2 group-hover:text-[#3EA6FF]">{h.title}</div>
                        <div className={`text-[12px] ${textSecondary}`}>{h.channel}</div>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h2 className="text-[20px] font-bold">Watch Later ({profile.watchLater.length})</h2>
                {profile.watchLater.length === 0 ? (
                  <p className={`text-[14px] ${textSecondary}`}>Save videos to Watch Later from any video card or player.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {profile.watchLater.map((v) => (
                      <button key={v.id} type="button" onClick={() => openWatchVideo(v)} className="text-left group">
                        <div className="relative aspect-video rounded-[12px] overflow-hidden bg-black">
                          <img src={proxiedThumb(v.id, v.thumbnail)} alt={v.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        </div>
                        <div className="mt-2 text-[15px] font-medium line-clamp-2">{v.title}</div>
                        <div className={`text-[12px] ${textSecondary}`}>{v.channel}</div>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3 pb-6">
                <h2 className="text-[20px] font-bold">Liked Videos ({profile.likedVideoMeta.length})</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {profile.likedVideoMeta.map((v) => (
                    <button key={v.id} type="button" onClick={() => openWatchVideo(v)} className="text-left group">
                      <div className="relative aspect-video rounded-[12px] overflow-hidden bg-black">
                        <img src={proxiedThumb(v.id, v.thumbnail)} alt={v.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      </div>
                      <div className="mt-2 text-[15px] font-medium line-clamp-2">{v.title}</div>
                      <div className={`text-[12px] ${textSecondary}`}>{v.channel}</div>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* ==================== HOME & SUBSCRIPTIONS FEED ==================== */}
          {viewMode === 'feed' && (navSection === 'home' || navSection === 'subscriptions') && (
            <>
              {/* Sticky 48px Topic Filter Chips Bar */}
              {navSection === 'home' && (
                <div className={`sticky top-[calc(var(--eclipse-topbar-h,52px)+56px)] z-20 h-12 px-3 sm:px-5 flex items-center gap-2 overflow-x-auto no-scrollbar backdrop-blur-md ${ytDark ? 'bg-[#0F0F0F]/95' : 'bg-[#FFFFFF]/95'}`}>
                  {TOPIC_CHIPS.map((chip) => {
                    const active = selectedChip === chip;
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setSelectedChip(chip)}
                        className={`h-8 px-3 rounded-[8px] text-[14px] font-medium leading-[20px] whitespace-nowrap shrink-0 transition-colors ${
                          active ? chipActive : chipInactive
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="px-3 sm:px-5 pt-3 space-y-6">
                {/* Cold-Start Banner when Watch History & Likes are Empty */}
                {navSection === 'home' && isColdStart && !feedBannerDismissed && (
                  <div className={`px-4 py-3 rounded-[12px] flex items-center justify-between gap-3 ${ytDark ? 'bg-[#1F1F1F]' : 'bg-[#F2F2F2]'}`}>
                    <div className="text-[13px] leading-[18px]">
                      <span className="font-semibold">Trending Mix Active:</span> Watch a video for 10+ seconds or hit Like to personalize your feed live.
                    </div>
                    <button type="button" onClick={() => setFeedBannerDismissed(true)} className={textSecondary}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {navSection === 'subscriptions' && profile.subscribedChannels.length === 0 ? (
                  <div className="py-20 text-center space-y-2">
                    <Tv className={`w-10 h-10 mx-auto ${textSecondary}`} />
                    <h2 className="text-[20px] font-bold">No subscriptions yet</h2>
                    <p className={`text-[14px] ${textSecondary}`}>Subscribe to channels while watching videos or Shorts to see their latest uploads here.</p>
                  </div>
                ) : feedLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-7">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="space-y-3 animate-pulse">
                        <div className={`aspect-video rounded-[12px] ${ytDark ? 'bg-[#272727]' : 'bg-[#E5E5E5]'}`} />
                        <div className="flex gap-3">
                          <div className={`w-9 h-9 rounded-full shrink-0 ${ytDark ? 'bg-[#272727]' : 'bg-[#E5E5E5]'}`} />
                          <div className="flex-1 space-y-2">
                            <div className={`h-4 w-5/6 rounded ${ytDark ? 'bg-[#272727]' : 'bg-[#E5E5E5]'}`} />
                            <div className={`h-3 w-2/3 rounded ${ytDark ? 'bg-[#272727]' : 'bg-[#E5E5E5]'}`} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    {(() => {
                      const renderHomeVideoCard = (video: YouTubeVideo) => {
                        const hist = profile.watchHistory.find((h) => h.videoId === video.id);
                        const progressPct =
                          hist && hist.totalDurationSeconds > 0
                            ? Math.min(100, Math.round((hist.lastPositionSeconds / hist.totalDurationSeconds) * 100))
                            : 0;
                        const isSavedLater = profile.watchLater.some((w) => w.id === video.id);
                        return (
                          <div key={video.id} className="relative group">
                            <button type="button" onClick={() => openWatchVideo(video)} className="w-full text-left block">
                              <div className="relative aspect-video rounded-[12px] overflow-hidden bg-black">
                                <img
                                  src={proxiedThumb(video.id, video.thumbnail)}
                                  alt={video.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                />
                                {video.duration && (
                                  <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-[4px] bg-black/80 text-white text-[12px] font-semibold tabular-nums">
                                    {video.duration}
                                  </span>
                                )}
                                {progressPct > 2 && (
                                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/25">
                                    <div className="h-full bg-[#FF0000]" style={{ width: `${progressPct}%` }} />
                                  </div>
                                )}
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleWatchLater(video);
                              }}
                              title={isSavedLater ? 'Remove from Watch Later' : 'Watch Later'}
                              className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 w-8 h-8 rounded-lg bg-black/80 text-white flex items-center justify-center transition-opacity"
                            >
                              {isSavedLater ? <BookmarkCheck className="w-4 h-4 text-emerald-400" /> : <Clock className="w-4 h-4" />}
                            </button>

                            <div className="flex gap-3 pt-2.5">
                              <button
                                type="button"
                                onClick={() => openChannelPage({ name: video.channel, id: video.channelId, avatar: video.channelAvatar })}
                                className="shrink-0 self-start"
                                title={`Open ${video.channel}`}
                              >
                                {video.channelAvatar ? (
                                  <img src={video.channelAvatar} alt={video.channel} referrerPolicy="no-referrer" className="w-9 h-9 rounded-full object-cover" />
                                ) : (
                                  <div className="w-9 h-9 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center">
                                    {video.channel[0]?.toUpperCase() || 'C'}
                                  </div>
                                )}
                              </button>

                              <div className="flex-1 min-w-0">
                                <button type="button" onClick={() => openWatchVideo(video)} className="text-left block w-full">
                                  <h3 className="text-[15px] sm:text-[16px] font-medium sm:font-semibold leading-[22px] line-clamp-2">
                                    {video.title}
                                  </h3>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openChannelPage({ name: video.channel, id: video.channelId, avatar: video.channelAvatar })}
                                  className={`text-[12px] sm:text-[13px] leading-[18px] mt-1 truncate hover:underline block text-left ${textSecondary}`}
                                >
                                  {video.channel}
                                </button>
                                <div className={`text-[12px] sm:text-[13px] leading-[18px] truncate ${textSecondary}`}>
                                  {formatCompactViews(video.views, video.viewCount)} {video.published ? `• ${video.published}` : ''}
                                </div>
                              </div>

                              <div className="relative shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCardMenuId((cur) => (cur === video.id ? null : video.id));
                                  }}
                                  className={`w-8 h-8 rounded-full flex items-center justify-center ${ytDark ? 'hover:bg-[#272727]' : 'hover:bg-[#F2F2F2]'}`}
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </button>

                                {cardMenuId === video.id && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className={`absolute right-0 top-9 z-40 w-48 rounded-xl border shadow-2xl py-1.5 text-[13px] ${
                                      ytDark ? 'bg-[#212121] border-[#383838] text-[#F1F1F1]' : 'bg-white border-[#E5E5E5] text-[#0F0F0F]'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleToggleWatchLater(video);
                                        setCardMenuId(null);
                                      }}
                                      className="w-full px-3.5 py-2 text-left hover:bg-white/10 flex items-center gap-2.5"
                                    >
                                      <Clock className="w-4 h-4" />
                                      Save to Watch Later
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onShareVideo?.(video);
                                        setCardMenuId(null);
                                      }}
                                      className="w-full px-3.5 py-2 text-left hover:bg-white/10 flex items-center gap-2.5"
                                    >
                                      <Share2 className="w-4 h-4" />
                                      Share video
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleNotInterested(video)}
                                      className="w-full px-3.5 py-2 text-left hover:bg-white/10 flex items-center gap-2.5"
                                    >
                                      <EyeOff className="w-4 h-4" />
                                      Not interested
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleHideChannel(video.channel)}
                                      className="w-full px-3.5 py-2 text-left hover:bg-white/10 flex items-center gap-2.5"
                                    >
                                      <Flag className="w-4 h-4" />
                                      Don't recommend channel
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      };

                      return (
                        <>
                          {feedVideos.length === 0 ? (
                            <div className="py-16 text-center space-y-2">
                              <History className={`w-9 h-9 mx-auto ${textSecondary}`} />
                              <h3 className="text-[18px] font-bold">
                                {selectedChip === 'Watched' ? 'No watched videos yet' : 'No videos matched right now'}
                              </h3>
                              <p className={`text-[13px] ${textSecondary}`}>
                                {selectedChip === 'Watched'
                                  ? 'Videos you watch for 10+ seconds appear here with resume progress.'
                                  : 'Try another filter chip or refresh the feed.'}
                              </p>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-7">
                              {feedVideos.slice(0, 8).map(renderHomeVideoCard)}
                            </div>
                          )}

                          {/* Inline 9:16 Shorts Discovery Shelf */}
                          {feedShorts.length > 0 && selectedChip !== 'Watched' && (
                            <section className="space-y-3 py-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span className="w-6 h-6 rounded-md bg-[#FF0000] text-white flex items-center justify-center">
                                    <Flame className="w-3.5 h-3.5 fill-white" />
                                  </span>
                                  <h2 className="text-[20px] font-bold tracking-[-0.01em]">Shorts</h2>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (feedShorts.length > 0) {
                                      setShortsQueue(feedShorts.map((s) => ({ ...s, isShort: true })));
                                      setActiveShortIdx(0);
                                    }
                                    setNavSection('shorts');
                                  }}
                                  className={`h-8 px-3 rounded-[18px] text-[13px] font-medium flex items-center gap-1 ${pillSurface}`}
                                >
                                  View all
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                              </div>

                              <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
                                {feedShorts.slice(0, 10).map((s) => (
                                  <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => openWatchVideo({ ...s, isShort: true }, undefined, feedShorts.slice(0, 10))}
                                    className="w-[155px] sm:w-[190px] shrink-0 text-left group"
                                  >
                                    <div className="aspect-[9/16] rounded-[12px] overflow-hidden bg-black relative">
                                      <img
                                        src={proxiedThumb(s.id, s.thumbnail)}
                                        alt={s.title}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                      />
                                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent p-2.5">
                                        <div className="text-[13px] font-semibold text-white line-clamp-2 leading-[18px]">
                                          {s.title}
                                        </div>
                                        {(s.views || typeof s.viewCount === 'number') && (
                                          <div className="text-[11px] text-white/80 mt-0.5">{formatCompactViews(s.views, s.viewCount)}</div>
                                        )}
                                      </div>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </section>
                          )}

                          {/* Remaining Infinite-Scroll Video Cards (with full 3-dot context menu!) */}
                          {feedVideos.length > 8 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-7">
                              {feedVideos.slice(8).map(renderHomeVideoCard)}
                            </div>
                          )}
                        </>
                      );
                    })()}

                    {/* Infinite Scroll Sentinel + Manual Load More */}
                    <div ref={loadMoreTriggerRef} className="py-6 flex justify-center">
                      {loadingMore ? (
                        <div className={`inline-flex items-center gap-2 text-[13px] ${textSecondary}`}>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Loading more videos...
                        </div>
                      ) : hasMoreFeed ? (
                        <button
                          type="button"
                          onClick={() => {
                            const nextPage = feedPage + 1;
                            setFeedPage(nextPage);
                            fetchHomeFeed(selectedChip, nextPage, { append: true });
                          }}
                          className={`h-9 px-5 rounded-[18px] text-[13px] font-medium ${pillSurface}`}
                        >
                          Load more videos
                        </button>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className={`md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 border-t grid grid-cols-4 items-center backdrop-blur-md ${
          ytDark ? 'bg-[#0F0F0F]/95 border-[#272727] text-[#F1F1F1]' : 'bg-[#FFFFFF]/95 border-[#E5E5E5] text-[#0F0F0F]'
        }`}
      >
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'shorts', label: 'Shorts', icon: Flame },
          { id: 'subscriptions', label: 'Subscriptions', icon: Tv },
          { id: 'library', label: 'You', icon: ListVideo },
        ].map((item) => {
          const Icon = item.icon;
          const active = viewMode === 'feed' && navSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setViewMode('feed');
                setNavSection(item.id as typeof navSection);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 h-full text-[11px] ${
                active ? 'font-bold text-[#FF0000]' : textSecondary
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Audio Sound Feed Modal (Opened from Shorts Music Ticker Pill) */}
      {audioModalTrack && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-lg max-h-[82vh] rounded-2xl border flex flex-col overflow-hidden shadow-2xl ${ytDark ? 'bg-[#212121] border-[#383838] text-[#F1F1F1]' : 'bg-white border-[#E5E5E5] text-[#0F0F0F]'}`}>
            <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#FF0000]/15 text-[#FF0000] flex items-center justify-center shrink-0">
                  <Music className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[16px] font-bold truncate">{audioModalTrack.track}</div>
                  <div className={`text-[12px] truncate ${textSecondary}`}>{audioModalTrack.artist}</div>
                </div>
              </div>
              <button type="button" onClick={() => setAudioModalTrack(null)} className={iconBtnClass}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {audioLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-[14px]">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Loading Shorts using this sound...
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  {audioModalTrack.shorts.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setShortsQueue((prev) => [s, ...prev.filter((x) => x.id !== s.id)]);
                        setActiveShortIdx(0);
                        setShortsQueryContext(audioModalTrack.track);
                        setAudioModalTrack(null);
                        setNavSection('shorts');
                        setViewMode('feed');
                      }}
                      className="aspect-[9/16] rounded-xl overflow-hidden bg-black relative group"
                    >
                      <img src={proxiedThumb(s.id, s.thumbnail)} alt={s.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/85 to-transparent p-1.5 text-left">
                        <div className="text-[11px] font-medium text-white line-clamp-2">{s.title}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Subtle YouTube Action Toast */}
      {ytToast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#212121] text-white border border-white/15 text-[13px] font-medium shadow-xl">
          {ytToast}
        </div>
      )}
    </div>
  );
};
