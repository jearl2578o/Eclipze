import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Check,
  Disc3,
  Download,
  Edit3,
  EyeOff,
  Flame,
  Globe,
  GripVertical,
  Heart,
  Home,
  Info,
  Library,
  ListMusic,
  ListPlus,
  Loader2,
  Lock,
  MoreHorizontal,
  Pause,
  Pin,
  Play,
  Plus,
  Radio,
  Repeat,
  Repeat1,
  RotateCw,
  Search,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  ThumbsDown,
  Trash2,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MusicArtist, MusicPlaylist, MusicTrack } from '../types/proxy';
import {
  MusicTasteState,
  buildRelatedTracks,
  getTopArtists,
  getTopGenres,
  isMusicTrackValid,
  loadMusicTaste,
  rankTracksForTaste,
  recordNotInterested,
} from '../utils/musicTaste';

export interface MusicControllerProps {
  currentTrack: MusicTrack | null;
  isPlaying: boolean;
  queue: MusicTrack[];
  shuffle: boolean;
  shuffleMode?: 'off' | 'shuffle' | 'smart';
  sourceContext?: string;
  repeatMode: 'off' | 'all' | 'one';
  volume: number;
  muted: boolean;
  progressSec: number;
  durationSec: number;
  likedTracks: MusicTrack[];
  playlists: MusicPlaylist[];
  tasteVersion?: number;
  onPlayTrack: (track: MusicTrack, contextList?: MusicTrack[], contextLabel?: string) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onSeek: (sec: number) => void;
  onToggleLike: (track: MusicTrack) => void;
  onCreatePlaylist: (name: string, initialTrack?: MusicTrack, extra?: Partial<MusicPlaylist>) => void;
  onAddToPlaylist: (playlistId: string, track: MusicTrack) => void;
  onRemoveFromPlaylist: (playlistId: string, trackId: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onUpdatePlaylist?: (playlistId: string, patch: Partial<MusicPlaylist>) => void;
  onShareTrack: (track: MusicTrack) => void;
  onSetQueue?: (nextQueue: MusicTrack[]) => void;
  onTogglePinPlaylist?: (playlistId: string) => void;
  onInsertPlaylist?: (pl: MusicPlaylist) => void;
  expandNowPlayingSignal?: number;
  onVideoModeChange?: (active: boolean) => void;
}

interface FeaturedMix {
  id: string;
  name: string;
  subtitle: string;
  tracks: MusicTrack[];
}

interface DerivedAlbum {
  key: string;
  name: string;
  artist: string;
  artwork: string;
  tracks: MusicTrack[];
}

interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

const MOOD_PILLS = ['All', 'Energize', 'Workout', 'Relax', 'Focus', 'Commute', 'Party', 'Sad', 'Sleep'];

const BROWSE_GENRES = [
  { name: 'Pop & Top Hits', query: 'pop hits', color: '#8B5CF6' },
  { name: 'Hip-Hop & Trap', query: 'hip hop rap hits', color: '#F43F5E' },
  { name: 'Electronic & Synth', query: 'synthwave electronic', color: '#06B6D4' },
  { name: 'Indie & Alt', query: 'indie alternative', color: '#EC4899' },
  { name: 'Lo-Fi & Focus', query: 'lofi chill beats', color: '#6366F1' },
  { name: 'Rock & Arena', query: 'rock classics', color: '#EA580C' },
  { name: 'R&B & Soul', query: 'rnb soul hits', color: '#A855F7' },
  { name: 'Workout & Pump', query: 'workout hype', color: '#10B981' },
];

const MUSIC_HISTORY_KEY = 'eclipse_music_recent_searches_v1';
const MUSIC_HIDDEN_KEY = 'eclipse_music_hidden_v1';
const MUSIC_CACHED_KEY = 'eclipse_music_cached_v1';
const MUSIC_DISMISSED_HOME_KEY = 'eclipse_music_dismissed_home_v1';

function proxiedArt(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/api/')) return url;
  return `/api/music-proxy/art?url=${encodeURIComponent(url)}`;
}

function getDaylistMeta(): { title: string; subtitle: string; mood: string } {
  const hr = new Date().getHours();
  if (hr >= 5 && hr < 12) {
    return { title: 'Morning Glow Daylist', subtitle: 'Upbeat acoustic & crisp energy for your morning', mood: 'Energize' };
  }
  if (hr >= 12 && hr < 17) {
    return { title: 'Afternoon Flow Daylist', subtitle: 'Deep focus synth, indie groove & smooth momentum', mood: 'Focus' };
  }
  if (hr >= 17 && hr < 22) {
    return { title: 'Sunset Drive Daylist', subtitle: 'Golden hour pop, synthwave & evening favorites', mood: 'Commute' };
  }
  return { title: 'Midnight Eclipze Daylist', subtitle: 'Late-night chill, ambient bass & atmospheric R&B', mood: 'Relax' };
}

function extractGlowColor(seed?: string): string {
  const palette = ['#8B5CF6', '#EC4899', '#F43F5E', '#6366F1', '#06B6D4', '#A855F7'];
  if (!seed) return '#8B5CF6';
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return palette[Math.abs(hash) % palette.length];
}

function deriveAlbumsFromTracks(tracks: MusicTrack[]): DerivedAlbum[] {
  const map = new Map<string, DerivedAlbum>();
  for (const t of tracks) {
    const albumName = (t.album || '').trim();
    if (!albumName) continue;
    const key = `${albumName.toLowerCase()}::${(t.artist || '').trim().toLowerCase()}`;
    const existing = map.get(key);
    if (existing) {
      if (!existing.tracks.some((x) => x.id === t.id)) {
        existing.tracks.push(t);
      }
      if (!existing.artwork && t.artwork) existing.artwork = t.artwork;
    } else {
      map.set(key, {
        key,
        name: albumName,
        artist: t.artist,
        artwork: t.artwork,
        tracks: [t],
      });
    }
  }
  return Array.from(map.values());
}

// Monochrome Sidebar Nav Icon matching the circular Eclipze + lower Equalizer mark
export const MusicNavIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.9" />
    <path
      d="M7.2 5.4A7.6 7.6 0 0 1 18.6 14.5"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      opacity="0.55"
    />
    <path
      d="M5.5 15.2H8.4L10 11.4L12 17.4L14 10.2L15.6 15.2H18.5"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// Circular Eclipze Logo Mark: obsidian inner disc (#09090B), glowing violet-to-coral crescent arc, thin equalizer wave cut through lower-center
export const EclipzeMusicEmblem: React.FC<{ size?: number }> = ({ size = 32 }) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9]/g, '');
  const gradArcId = `eclipzeArc-${uid}`;
  const gradWaveId = `eclipzeWave-${uid}`;

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gradArcId} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--eclipze-accent, #8B5CF6)" />
          <stop offset="52%" stopColor="var(--eclipze-accent-2, #EC4899)" />
          <stop offset="100%" stopColor="#F43F5E" />
        </linearGradient>
        <linearGradient id={gradWaveId} x1="9" y1="30" x2="39" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--eclipze-accent, #C4B5FD)" />
          <stop offset="50%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="var(--eclipze-accent-2, #FDA4AF)" />
        </linearGradient>
      </defs>
      {/* Glowing violet-to-coral crescent halo */}
      <circle cx="24" cy="24" r="21" fill={`url(#${gradArcId})`} />
      {/* Offset obsidian eclipse inner disc exposing glowing crescent */}
      <circle cx="25.8" cy="25.2" r="18.2" fill="#09090B" />
      <circle cx="24" cy="24" r="21" stroke={`url(#${gradArcId})`} strokeWidth="1.2" opacity="0.65" />
      {/* Thin equalizer/soundwave line cut cleanly through lower-center */}
      <path
        d="M9.5 31.2H15.2L17.9 25.4L21.0 35.8L24.2 21.8L27.2 35.2L30.2 26.2L32.8 31.2H38.5"
        stroke={`url(#${gradWaveId})`}
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const EclipseMusicEmblem = EclipzeMusicEmblem;

export const MusicView: React.FC<MusicControllerProps> = ({
  currentTrack,
  isPlaying,
  queue,
  shuffle,
  shuffleMode = shuffle ? 'shuffle' : 'off',
  sourceContext = 'Quick Picks',
  repeatMode,
  likedTracks,
  playlists,
  tasteVersion = 0,
  progressSec,
  durationSec,
  onPlayTrack,
  onTogglePlay,
  onNext,
  onPrev,
  onToggleShuffle,
  onCycleRepeat,
  onSeek,
  onToggleLike,
  onCreatePlaylist,
  onAddToPlaylist,
  onRemoveFromPlaylist,
  onDeletePlaylist,
  onUpdatePlaylist,
  onShareTrack,
  onSetQueue,
  onTogglePinPlaylist,
  expandNowPlayingSignal,
  onVideoModeChange,
}) => {
  const [activeTab, setActiveTab] = useState<'home' | 'samples' | 'search' | 'library' | 'radio'>('home');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeMood, setActiveMood] = useState('All');
  const [tasteState, setTasteState] = useState<MusicTasteState>(() => loadMusicTaste());
  const [quickAccessMenuId, setQuickAccessMenuId] = useState<string | null>(null);

  // Home data
  const [featuredMixes, setFeaturedMixes] = useState<FeaturedMix[]>([]);
  const [quickPicks, setQuickPicks] = useState<MusicTrack[]>([]);
  const [trendingTracks, setTrendingTracks] = useState<MusicTrack[]>([]);
  const [newReleasesTracks, setNewReleasesTracks] = useState<MusicTrack[]>([]);
  const [forgottenTracks, setForgottenTracks] = useState<MusicTrack[]>([]);
  const [musicVideos, setMusicVideos] = useState<MusicTrack[]>([]);
  const [homeCharts, setHomeCharts] = useState<{ topSongs: MusicTrack[]; trendingVideos: MusicTrack[] }>({
    topSongs: [],
    trendingVideos: [],
  });
  const [catalogTracks, setCatalogTracks] = useState<MusicTrack[]>([]);
  const [homeLoading, setHomeLoading] = useState(true);
  const [dismissedQuickIds, setDismissedQuickIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(MUSIC_DISMISSED_HOME_KEY) || '[]');
    } catch {
      return [];
    }
  });

  // Search & Explore
  const [searchInput, setSearchInput] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchSuggestions, setSearchSuggestions] = useState<string[]>([]);
  const [searchFilter, setSearchFilter] = useState<'all' | 'songs' | 'videos' | 'albums' | 'playlists' | 'artists'>('all');
  const [searchTracks, setSearchTracks] = useState<MusicTrack[]>([]);
  const [searchArtists, setSearchArtists] = useState<MusicArtist[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(MUSIC_HISTORY_KEY) || '[]');
    } catch {
      return [];
    }
  });

  // Artist Page View
  const [artistView, setArtistView] = useState<{
    artist: MusicArtist;
    tracks: MusicTrack[];
    albums: Array<{ id: number; name: string; artwork: string; year: string; trackCount: number }>;
  } | null>(null);

  // Samples Vertical 9:16 Feed
  const [sampleIndex, setSampleIndex] = useState(0);
  const [samplesPaused, setSamplesPaused] = useState(false);
  const sampleEnteredAtRef = useRef<number>(Date.now());
  const samplesContainerRef = useRef<HTMLDivElement | null>(null);

  // Library Filter / Sort / Pinning / Downloaded / Playlist Editing
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'playlists' | 'liked' | 'albums' | 'artists' | 'downloaded'>('all');
  const [librarySort, setLibrarySort] = useState<'recents' | 'added' | 'alpha' | 'creator'>('recents');
  const [librarySearch, setLibrarySearch] = useState('');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [editingPlaylistName, setEditingPlaylistName] = useState('');
  const [cachedTrackIds, setCachedTrackIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(MUSIC_CACHED_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [hiddenTrackIds, setHiddenTrackIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(MUSIC_HIDDEN_KEY) || '[]');
    } catch {
      return [];
    }
  });

  // Now Playing, Save to Playlist, New Playlist, Credits, Track Context Menu
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [npMediaMode, setNpMediaMode] = useState<'song' | 'video'>('song');
  const [npSubTab, setNpSubTab] = useState<'upnext' | 'lyrics' | 'related'>('upnext');
  const [showRemainingTime, setShowRemainingTime] = useState(false);
  const [lyricsPlain, setLyricsPlain] = useState<string | null>(null);
  const [lyricsSynced, setLyricsSynced] = useState<SyncedLyricLine[]>([]);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [dragQueueIdx, setDragQueueIdx] = useState<number | null>(null);

  const [saveSheetTrack, setSaveSheetTrack] = useState<MusicTrack | null>(null);
  const [savePlaylistSearch, setSavePlaylistSearch] = useState('');
  const [saveSelectedIds, setSaveSelectedIds] = useState<string[]>([]);
  const [duplicatePrompt, setDuplicatePrompt] = useState<{ playlistId: string; track: MusicTrack } | null>(null);
  const [newPlOpen, setNewPlOpen] = useState(false);
  const [newPlName, setNewPlName] = useState('');
  const [newPlPublic, setNewPlPublic] = useState(false);

  const [contextTrack, setContextTrack] = useState<MusicTrack | null>(null);
  const [creditsTrack, setCreditsTrack] = useState<MusicTrack | null>(null);
  const [radioMood, setRadioMood] = useState('Balanced Mix');
  const [radioTracks, setRadioTracks] = useState<MusicTrack[]>([]);

  const [musicToast, setMusicToast] = useState<{ msg: string; undo?: () => void } | null>(null);

  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const videoStartAnchorRef = useRef<number>(0);

  const likedIdSet = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);
  const hiddenIdSet = useMemo(() => new Set(hiddenTrackIds), [hiddenTrackIds]);

  const showToast = useCallback((msg: string, undo?: () => void) => {
    setMusicToast({ msg, undo });
    window.setTimeout(() => setMusicToast((cur) => (cur?.msg === msg ? null : cur)), 3400);
  }, []);

  // Refresh local taste snapshot whenever playback progresses / track changes / likes / saves happen
  useEffect(() => {
    setTasteState(loadMusicTaste());
  }, [currentTrack?.id, likedTracks.length, tasteVersion]);

  const handleMarkNotInterested = useCallback(
    (track: MusicTrack) => {
      const nextTaste = recordNotInterested(track, false, tasteState);
      setTasteState(nextTaste);
      if (onSetQueue) {
        onSetQueue(queue.filter((q) => q.id !== track.id));
      }
      if (currentTrack?.id === track.id) {
        onNext();
      }
      showToast(`Tuned out "${track.title}"`, () => {
        setTasteState((prev) => recordNotInterested(track, true, prev));
      });
    },
    [tasteState, queue, currentTrack?.id, onSetQueue, onNext, showToast]
  );

  // Open full-screen Now Playing sheet when triggered from persistent Mini-Player
  useEffect(() => {
    if (expandNowPlayingSignal && expandNowPlayingSignal > 0 && currentTrack) {
      setNowPlayingOpen(true);
    }
  }, [expandNowPlayingSignal, currentTrack]);

  // Tell PersistentMusicBar when Now Playing is showing synced Video iframe so audio doesn't double
  useEffect(() => {
    onVideoModeChange?.(Boolean(nowPlayingOpen && npMediaMode === 'video' && currentTrack?.videoId));
    return () => onVideoModeChange?.(false);
  }, [nowPlayingOpen, npMediaMode, currentTrack?.videoId, onVideoModeChange]);

  // Persist local helper caches
  useEffect(() => {
    localStorage.setItem(MUSIC_HISTORY_KEY, JSON.stringify(recentSearches));
  }, [recentSearches]);
  useEffect(() => {
    localStorage.setItem(MUSIC_HIDDEN_KEY, JSON.stringify(hiddenTrackIds));
  }, [hiddenTrackIds]);
  useEffect(() => {
    localStorage.setItem(MUSIC_CACHED_KEY, JSON.stringify(cachedTrackIds));
  }, [cachedTrackIds]);
  useEffect(() => {
    localStorage.setItem(MUSIC_DISMISSED_HOME_KEY, JSON.stringify(dismissedQuickIds));
  }, [dismissedQuickIds]);

  const fetchMusicHome = useCallback(
    async (mood: string, silent = false, forceFresh = false) => {
      if (!silent) setHomeLoading(true);
      try {
        const tasteSnapshot = loadMusicTaste();
        const topArtistNames = getTopArtists(tasteSnapshot, likedTracks, 3).join(',');
        const params = new URLSearchParams({ mood });
        if (topArtistNames) params.set('artists', topArtistNames);
        if (forceFresh) params.set('refresh', '1');
        const resp = await fetch(`/api/music-proxy/home?${params.toString()}`);
        if (!resp.ok) throw new Error('Music home failed');
        const data = await resp.json();
        const cleanList = (arr: unknown): MusicTrack[] =>
          Array.isArray(arr) ? arr.filter((t): t is MusicTrack => Boolean(t && isMusicTrackValid(t as MusicTrack))) : [];
        const cleanMixes = Array.isArray(data.featuredPlaylists)
          ? (data.featuredPlaylists as FeaturedMix[]).map((m) => ({
              ...m,
              tracks: cleanList(m.tracks),
            }))
          : [];
        setFeaturedMixes(cleanMixes);
        setQuickPicks(cleanList(data.quickPicks || data.tracks));
        setTrendingTracks(cleanList(data.trending));
        setNewReleasesTracks(cleanList(data.newReleases));
        setForgottenTracks(cleanList(data.forgottenFavorites));
        setMusicVideos(cleanList(data.musicVideos));
        setHomeCharts({
          topSongs: cleanList(data.charts?.topSongs || data.trending),
          trendingVideos: cleanList(data.charts?.trendingVideos || data.musicVideos),
        });
        setCatalogTracks(cleanList(data.tracks));
      } catch {
        if (!silent) showToast('Could not refresh music catalog.');
      } finally {
        setHomeLoading(false);
      }
    },
    [likedTracks, showToast]
  );

  useEffect(() => {
    fetchMusicHome(activeMood);
  }, [activeMood, fetchMusicHome]);

  // Silent 10-minute background catalog refresh
  useEffect(() => {
    const id = window.setInterval(() => {
      fetchMusicHome(activeMood, true);
    }, 600_000);
    return () => window.clearInterval(id);
  }, [activeMood, fetchMusicHome]);

  // Debounced live non-destructive search suggestions while typing
  useEffect(() => {
    const q = searchInput.trim();
    if (!q || !searchFocused) {
      if (!q) setSearchSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const resp = await fetch(`/api/music-proxy/suggest?q=${encodeURIComponent(q)}`);
        if (!resp.ok || cancelled) return;
        const data = await resp.json();
        if (!cancelled && Array.isArray(data.suggestions)) {
          setSearchSuggestions(data.suggestions);
        }
      } catch {}
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchInput, searchFocused]);

  // Search execution via strict /api/music-proxy/search
  const executeSearch = useCallback(
    async (q: string) => {
      const clean = q.trim();
      if (!clean) return;
      setSearchInput(clean);
      setSubmittedSearch(clean);
      setSearchFocused(false);
      setArtistView(null);
      setSearchLoading(true);
      setRecentSearches((prev) => [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 10));
      try {
        const resp = await fetch(`/api/music-proxy/search?q=${encodeURIComponent(clean)}`);
        if (resp.ok) {
          const data = await resp.json();
          setSearchTracks(data.tracks || []);
          setSearchArtists(data.artists || []);
        }
      } catch {
        showToast('Search failed.');
      } finally {
        setSearchLoading(false);
      }
    },
    [showToast]
  );

  // Open Artist Page
  const openArtist = useCallback(
    async (nameOrId: { id?: string | number; name: string }) => {
      setActiveTab('search');
      setSearchLoading(true);
      try {
        const params = new URLSearchParams();
        if (nameOrId.id) params.set('id', String(nameOrId.id));
        params.set('name', nameOrId.name);
        const resp = await fetch(`/api/music-proxy/artist?${params.toString()}`);
        if (resp.ok) {
          const data = await resp.json();
          setArtistView({
            artist: data.artist || { id: nameOrId.name, name: nameOrId.name },
            tracks: data.tracks || [],
            albums: data.albums || [],
          });
        }
      } catch {
        showToast('Could not load artist page.');
      } finally {
        setSearchLoading(false);
      }
    },
    [showToast]
  );

  // Fetch Synced Lyrics when Now Playing track changes
  useEffect(() => {
    if (!currentTrack) return;
    setLyricsLoading(true);
    setLyricsPlain(null);
    setLyricsSynced([]);
    fetch(`/api/music-proxy/lyrics?artist=${encodeURIComponent(currentTrack.artist)}&title=${encodeURIComponent(currentTrack.title)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setLyricsPlain(data.lyrics || data.message || null);
        setLyricsSynced(Array.isArray(data.synced) ? data.synced : []);
      })
      .catch(() => {})
      .finally(() => setLyricsLoading(false));
  }, [currentTrack?.id]);

  // Highlight active synced lyric line and gently scroll into view
  const activeLyricIdx = useMemo(() => {
    if (lyricsSynced.length === 0) return -1;
    let found = -1;
    for (let i = 0; i < lyricsSynced.length; i++) {
      if (progressSec >= lyricsSynced[i].timeSec) found = i;
      else break;
    }
    return found;
  }, [lyricsSynced, progressSec]);

  useEffect(() => {
    if (npSubTab === 'lyrics' && nowPlayingOpen && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, npSubTab, nowPlayingOpen]);

  // When switching Song <-> Video toggle in Now Playing, preserve exact timestamp without restarting!
  const handleToggleSongVideoMode = useCallback(
    (mode: 'song' | 'video') => {
      if (mode === 'video') {
        videoStartAnchorRef.current = Math.floor(progressSec);
      }
      setNpMediaMode(mode);
    },
    [progressSec]
  );

  // Unified strictly-verified pool across catalog + playlists + likes
  const allMusicPool = useMemo(() => {
    const combined = [
      ...quickPicks,
      ...trendingTracks,
      ...newReleasesTracks,
      ...catalogTracks,
      ...musicVideos,
      ...forgottenTracks,
      ...likedTracks,
      ...playlists.flatMap((p) => p.tracks),
    ].filter((t) => isMusicTrackValid(t));
    const seen = new Set<string>();
    return combined.filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
  }, [quickPicks, trendingTracks, newReleasesTracks, catalogTracks, musicVideos, forgottenTracks, likedTracks, playlists]);

  // Mood-boosted scoring wrapper for active top sticky chip
  const applyMoodScore = useCallback(
    (tracks: MusicTrack[]) => {
      const valid = tracks.filter((t) => isMusicTrackValid(t));
      const ranked = rankTracksForTaste(valid, tasteState, likedIdSet, hiddenIdSet);
      if (activeMood === 'All') return ranked;
      const mLower = activeMood.toLowerCase();
      return [...ranked].sort((a, b) => {
        const aMatch =
          (a.mood || '').toLowerCase() === mLower || (a.genre || '').toLowerCase().includes(mLower) ? 1 : 0;
        const bMatch =
          (b.mood || '').toLowerCase() === mLower || (b.genre || '').toLowerCase().includes(mLower) ? 1 : 0;
        return bMatch - aMatch;
      });
    },
    [activeMood, tasteState, likedIdSet, hiddenIdSet]
  );

  // Personalized Home / Samples / Radio / Related pools shaped live by tasteState
  const personalizedQuickPicks = useMemo(
    () => applyMoodScore(quickPicks.length >= 12 ? quickPicks : allMusicPool).slice(0, 20),
    [quickPicks, allMusicPool, applyMoodScore]
  );

  const personalizedTrending = useMemo(
    () => applyMoodScore(trendingTracks),
    [trendingTracks, applyMoodScore]
  );

  const personalizedNewReleases = useMemo(
    () => applyMoodScore(newReleasesTracks.length > 0 ? newReleasesTracks : trendingTracks.slice(0, 12)),
    [newReleasesTracks, trendingTracks, applyMoodScore]
  );

  // Listen Again: highest replay / completion count from user's history
  const listenAgainTracks = useMemo(() => {
    const played = allMusicPool
      .filter((t) => !hiddenIdSet.has(t.id) && !tasteState.notInterestedIds.includes(t.id))
      .map((t) => ({
        track: t,
        plays: (tasteState.playCounts[t.id] || 0) + (tasteState.finishedCounts[t.id] || 0) * 2,
      }))
      .filter((entry) => entry.plays > 0)
      .sort((a, b) => b.plays - a.plays)
      .map((e) => e.track);
    if (played.length >= 4) return played.slice(0, 12);
    const merged = [...played, ...applyMoodScore(trendingTracks)];
    const seen = new Set<string>();
    return merged.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))).slice(0, 12);
  }, [allMusicPool, tasteState, hiddenIdSet, applyMoodScore, trendingTracks]);

  // Forgotten Favorites: liked or played tracks not played very recently + throwback favorites
  const personalizedForgotten = useMemo(() => {
    const now = Date.now();
    const olderLiked = likedTracks
      .filter((t) => {
        if (!isMusicTrackValid(t) || hiddenIdSet.has(t.id) || tasteState.notInterestedIds.includes(t.id)) return false;
        const last = tasteState.lastPlayedAt?.[t.id] || tasteState.likedAt?.[t.id] || 0;
        return last === 0 || now - last > 12 * 3600 * 1000;
      })
      .reverse();
    const combined = [...olderLiked, ...applyMoodScore(forgottenTracks)];
    const seen = new Set<string>();
    return combined.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))).slice(0, 12);
  }, [likedTracks, forgottenTracks, tasteState, hiddenIdSet, applyMoodScore]);

  const personalizedVideos = useMemo(
    () => applyMoodScore(musicVideos.length > 0 ? musicVideos : allMusicPool.filter((t) => Boolean(t.videoId))),
    [musicVideos, allMusicPool, applyMoodScore]
  );

  // Dynamic Heavy Rotation / "Because You Listen to [Artist]" shelves
  const topArtists = useMemo(() => getTopArtists(tasteState, likedTracks, 3), [tasteState, likedTracks]);
  const topGenres = useMemo(() => getTopGenres(tasteState, likedTracks, 4), [tasteState, likedTracks]);

  const artistShelves = useMemo(() => {
    const shelves: Array<{ id: string; eyebrow: string; title: string; tracks: MusicTrack[]; focusArtist?: string }> = [];
    const primary = topArtists[0];
    if (primary) {
      const seedTrack =
        allMusicPool.find((t) => t.artist.toLowerCase().includes(primary.toLowerCase())) ||
        likedTracks.find((t) => t.artist.toLowerCase().includes(primary.toLowerCase()));
      const bestOfTracks = applyMoodScore(
        allMusicPool.filter((t) => t.artist.toLowerCase().includes(primary.toLowerCase()))
      );
      const moreLikeTracks = seedTrack
        ? buildRelatedTracks(seedTrack, allMusicPool, tasteState, likedIdSet, hiddenIdSet).slice(0, 12)
        : applyMoodScore(allMusicPool).slice(0, 10);
      if (moreLikeTracks.length > 0) {
        shelves.push({
          id: `more-like-${primary}`,
          eyebrow: 'Heavy Rotation',
          title: `More like ${primary}`,
          tracks: moreLikeTracks,
          focusArtist: primary,
        });
      }
      if (bestOfTracks.length >= 2) {
        shelves.push({
          id: `best-of-${primary}`,
          eyebrow: `Because You Listen to ${primary}`,
          title: `Best of ${primary}`,
          tracks: bestOfTracks.slice(0, 12),
          focusArtist: primary,
        });
      }
      const fansAlsoLike = allMusicPool.filter(
        (t) => !t.artist.toLowerCase().includes(primary.toLowerCase()) && (t.genre || '') === (seedTrack?.genre || t.genre)
      );
      if (fansAlsoLike.length >= 4) {
        shelves.push({
          id: `fans-like-${primary}`,
          eyebrow: `Inspired by ${primary}`,
          title: 'Fans also like',
          tracks: applyMoodScore(fansAlsoLike).slice(0, 12),
        });
      }
    }
    return shelves;
  }, [topArtists, allMusicPool, likedTracks, applyMoodScore, tasteState, likedIdSet, hiddenIdSet]);

  // Dynamic Made For You mixes (Daylist + Daily Mix 1-4 + Discover Weekly + Release Radar)
  const personalizedMixes = useMemo(() => {
    const artistNames = topArtists;
    const playedIds = new Set(Object.keys(tasteState.playCounts || {}));
    const baseRanked = applyMoodScore(allMusicPool);
    const unheardPool = baseRanked.filter((t) => !playedIds.has(t.id));

    return featuredMixes.map((mix, idx) => {
      let tracks = applyMoodScore(mix.tracks);
      let subtitle = mix.subtitle;
      if (mix.id === 'pl-discover' && unheardPool.length >= 4) {
        tracks = unheardPool.slice(0, 12);
        subtitle = artistNames[0]
          ? `Unheard songs matched to ${artistNames[0]} & your favorite genres`
          : 'Unheard tracks matched to your listening profile';
      } else if (mix.id === 'pl-radar') {
        const artistReleases = personalizedNewReleases.filter((t) =>
          artistNames.some((n) => t.artist.toLowerCase().includes(n.toLowerCase()))
        );
        tracks = [...artistReleases, ...personalizedNewReleases]
          .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i)
          .slice(0, 12);
      } else if (mix.id.startsWith('pl-daily')) {
        const clusterGenre = topGenres[(idx - 2) % Math.max(1, topGenres.length)];
        const clusterArtist = artistNames[(idx - 2) % Math.max(1, artistNames.length)];
        if (clusterArtist || clusterGenre) {
          const matchedCluster = baseRanked.filter(
            (t) =>
              (clusterArtist && t.artist.toLowerCase().includes(clusterArtist.toLowerCase())) ||
              (clusterGenre && (t.genre || '').toLowerCase().includes(clusterGenre.toLowerCase()))
          );
          if (matchedCluster.length >= 3) {
            tracks = [...matchedCluster, ...tracks]
              .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i)
              .slice(0, 12);
            subtitle = clusterArtist
              ? `${clusterArtist}, ${clusterGenre || 'Trending'} & similar tracks`
              : `${clusterGenre} heavy rotation & related picks`;
          }
        }
      }
      return { ...mix, subtitle, tracks };
    });
  }, [featuredMixes, topArtists, topGenres, tasteState.playCounts, allMusicPool, applyMoodScore, personalizedNewReleases]);

  const samplePool = useMemo(() => {
    const base = [...personalizedVideos, ...personalizedQuickPicks, ...allMusicPool].filter(
      (t) => isMusicTrackValid(t) && !hiddenIdSet.has(t.id) && !tasteState.notInterestedIds.includes(t.id) && (t.videoId || t.previewUrl)
    );
    return rankTracksForTaste(base, tasteState, likedIdSet, hiddenIdSet);
  }, [personalizedVideos, personalizedQuickPicks, allMusicPool, hiddenIdSet, tasteState, likedIdSet]);

  const relatedTracks = useMemo(() => {
    const pool = [...allMusicPool];
    if (!currentTrack) return rankTracksForTaste(pool, tasteState, likedIdSet, hiddenIdSet).slice(0, 12);
    return buildRelatedTracks(currentTrack, pool, tasteState, likedIdSet, hiddenIdSet).slice(0, 12);
  }, [currentTrack, allMusicPool, tasteState, likedIdSet, hiddenIdSet]);

  const personalizedSearchTracks = useMemo(
    () => rankTracksForTaste(searchTracks.filter(isMusicTrackValid), tasteState, likedIdSet, hiddenIdSet),
    [searchTracks, tasteState, likedIdSet, hiddenIdSet]
  );

  const searchAlbums = useMemo(
    () => deriveAlbumsFromTracks(personalizedSearchTracks),
    [personalizedSearchTracks]
  );

  const searchMatchedPlaylists = useMemo(() => {
    const q = submittedSearch.trim().toLowerCase();
    const combined: Array<{ id: string; name: string; subtitle: string; tracks: MusicTrack[]; isUser: boolean }> = [
      ...playlists.map((p) => ({
        id: p.id,
        name: p.name,
        subtitle: `${p.creator || 'You'} · ${p.tracks.length} songs`,
        tracks: p.tracks,
        isUser: true,
      })),
      ...personalizedMixes.map((m) => ({
        id: m.id,
        name: m.name,
        subtitle: m.subtitle,
        tracks: m.tracks,
        isUser: false,
      })),
    ];
    if (!q) return combined;
    const filtered = combined.filter(
      (pl) =>
        pl.name.toLowerCase().includes(q) ||
        pl.subtitle.toLowerCase().includes(q) ||
        pl.tracks.some((t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q))
    );
    return filtered.length > 0 ? filtered : combined.slice(0, 4);
  }, [submittedSearch, playlists, personalizedMixes]);

  // Save to Playlist sheet opener
  const openSaveToPlaylist = useCallback(
    (track: MusicTrack) => {
      setSaveSheetTrack(track);
      setSavePlaylistSearch('');
      setSaveSelectedIds(playlists.filter((pl) => pl.tracks.some((t) => t.id === track.id)).map((pl) => pl.id));
    },
    [playlists]
  );

  const toggleSavePlaylistCheck = useCallback(
    (pl: MusicPlaylist) => {
      if (!saveSheetTrack) return;
      const isSelected = saveSelectedIds.includes(pl.id);
      if (isSelected) {
        setSaveSelectedIds((prev) => prev.filter((id) => id !== pl.id));
        onRemoveFromPlaylist(pl.id, saveSheetTrack.id);
        showToast(`Removed from "${pl.name}"`, () => onAddToPlaylist(pl.id, saveSheetTrack));
      } else {
        if (pl.tracks.some((t) => t.id === saveSheetTrack.id)) {
          setDuplicatePrompt({ playlistId: pl.id, track: saveSheetTrack });
        } else {
          setSaveSelectedIds((prev) => [...prev, pl.id]);
          onAddToPlaylist(pl.id, saveSheetTrack);
          showToast(`Saved to "${pl.name}"`, () => onRemoveFromPlaylist(pl.id, saveSheetTrack.id));
        }
      }
    },
    [saveSheetTrack, saveSelectedIds, onAddToPlaylist, onRemoveFromPlaylist, showToast]
  );

  // Start Song/Vibe Radio (personalized, zero AI)
  const startRadioStream = useCallback(
    (seedTrack?: MusicTrack, vibeLabel = 'Balanced Mix') => {
      setRadioMood(vibeLabel);
      const pool = rankTracksForTaste(allMusicPool, tasteState, likedIdSet, hiddenIdSet);
      const base = seedTrack
        ? [seedTrack, ...buildRelatedTracks(seedTrack, pool, tasteState, likedIdSet, hiddenIdSet)]
        : pool;
      if (base.length > 0) {
        setRadioTracks(base);
        onPlayTrack(base[0], base, `Eclipze Radio · ${seedTrack ? seedTrack.title : vibeLabel}`);
        showToast(`Playing Radio: ${seedTrack ? seedTrack.title : vibeLabel}`);
      }
    },
    [allMusicPool, tasteState, likedIdSet, hiddenIdSet, onPlayTrack, showToast]
  );

  // Quick-Access 2-column Spotify-style 6–8 compact tiles (playlists, Liked Songs, favorite artists, recent albums)
  const quickAccessItems = useMemo(() => {
    const artistTiles = topArtists.slice(0, 2).map((artistName) => {
      const aTracks = allMusicPool.filter((t) => t.artist.toLowerCase().includes(artistName.toLowerCase()));
      return {
        id: `qa-artist-${artistName.toLowerCase()}`,
        title: artistName,
        artwork: aTracks[0]?.artwork,
        tracks: aTracks,
      };
    });
    const albumTile = deriveAlbumsFromTracks(allMusicPool).slice(0, 1).map((al) => ({
      id: `qa-album-${al.key}`,
      title: al.name,
      artwork: al.artwork,
      tracks: al.tracks,
    }));
    const items: Array<{ id: string; title: string; artwork?: string; tracks: MusicTrack[] }> = [
      { id: 'qa-liked', title: 'Liked Songs', artwork: likedTracks[0]?.artwork, tracks: likedTracks },
      ...playlists.slice(0, 3).map((pl) => ({
        id: pl.id,
        title: pl.name,
        artwork: pl.tracks[0]?.artwork,
        tracks: pl.tracks,
      })),
      ...artistTiles,
      ...albumTile,
      ...personalizedMixes.slice(0, 5).map((m) => ({
        id: m.id,
        title: m.name,
        artwork: m.tracks[0]?.artwork,
        tracks: m.tracks,
      })),
    ];
    return items.filter((item) => item.tracks.length > 0 && !dismissedQuickIds.includes(item.id)).slice(0, 8);
  }, [likedTracks, playlists, topArtists, allMusicPool, personalizedMixes, dismissedQuickIds]);

  const daylist = useMemo(() => getDaylistMeta(), []);
  const glowAccent = useMemo(() => extractGlowColor(currentTrack?.title || activeMood), [currentTrack?.title, activeMood]);

  // Filtered & Sorted Library Playlists, Albums, and Artists
  const sortedLibraryPlaylists = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    const list = playlists.filter((pl) => !q || pl.name.toLowerCase().includes(q));
    return [...list].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      if (librarySort === 'alpha') return a.name.localeCompare(b.name);
      if (librarySort === 'creator') return (a.creator || 'You').localeCompare(b.creator || 'You');
      return b.createdAt - a.createdAt;
    });
  }, [playlists, librarySearch, librarySort]);

  const libraryAlbums = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    const allTracks = [...likedTracks, ...playlists.flatMap((p) => p.tracks), ...catalogTracks];
    const albums = deriveAlbumsFromTracks(allTracks).filter(
      (al) => !q || al.name.toLowerCase().includes(q) || al.artist.toLowerCase().includes(q)
    );
    return librarySort === 'alpha' ? [...albums].sort((a, b) => a.name.localeCompare(b.name)) : albums;
  }, [likedTracks, playlists, catalogTracks, librarySearch, librarySort]);

  const libraryArtists = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    const map = new Map<string, { name: string; genre: string; artwork: string; tracks: MusicTrack[] }>();
    for (const t of [...likedTracks, ...playlists.flatMap((p) => p.tracks), ...catalogTracks]) {
      const name = (t.artist || '').trim();
      if (!name) continue;
      if (q && !name.toLowerCase().includes(q)) continue;
      const key = name.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        if (!existing.tracks.some((x) => x.id === t.id)) existing.tracks.push(t);
        if (!existing.artwork && t.artwork) existing.artwork = t.artwork;
      } else {
        map.set(key, { name, genre: t.genre || 'Music', artwork: t.artwork, tracks: [t] });
      }
    }
    const list = Array.from(map.values());
    return librarySort === 'alpha' ? list.sort((a, b) => a.name.localeCompare(b.name)) : list;
  }, [likedTracks, playlists, catalogTracks, librarySearch, librarySort]);

  const displayedRadioList = useMemo(() => {
    const source = radioTracks.length > 0 ? radioTracks : rankTracksForTaste([...catalogTracks, ...trendingTracks, ...quickPicks], tasteState, likedIdSet, hiddenIdSet);
    return source.filter((t) => !hiddenIdSet.has(t.id) && !tasteState.notInterestedIds.includes(t.id)).slice(0, 12);
  }, [radioTracks, catalogTracks, trendingTracks, quickPicks, tasteState, likedIdSet, hiddenIdSet]);

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const fmtRemaining = (cur: number, total: number) => `-${fmt(Math.max(0, total - cur))}`;

  const movePlaylistTrack = useCallback(
    (pl: MusicPlaylist, idx: number, dir: -1 | 1) => {
      if (!onUpdatePlaylist) return;
      const target = idx + dir;
      if (target < 0 || target >= pl.tracks.length) return;
      const next = [...pl.tracks];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      onUpdatePlaylist(pl.id, { tracks: next });
    },
    [onUpdatePlaylist]
  );

  return (
    <div className="font-music relative min-h-[calc(100dvh-var(--eclipse-topbar-h,52px))] bg-[#09090B] text-[#FAFAFA] flex flex-col md:flex-row">
      {/* Dynamic 25% Ambient Cover Glow */}
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-25 transition-all duration-700"
        style={{
          background: `radial-gradient(ellipse 75% 42% at 50% 0%, ${glowAccent}, transparent 72%)`,
        }}
      />

      {/* Desktop Collapsible Left Rail (240px <-> 76px) */}
      <aside
        className={`hidden md:flex flex-col shrink-0 sticky top-[var(--eclipse-topbar-h,52px)] h-[calc(100dvh-var(--eclipse-topbar-h,52px))] z-20 border-r border-white/[0.08] bg-[#09090B]/90 backdrop-blur-xl transition-all duration-150 ${
          sidebarCollapsed ? 'w-[76px] px-2 items-center' : 'w-[240px] px-3'
        }`}
      >
        <div className={`h-16 flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between px-2'}`}>
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <EclipzeMusicEmblem size={32} />
            {!sidebarCollapsed && (
              <div className="leading-none">
                <div className="text-[15px] font-extrabold tracking-tight">Eclipze Music</div>
                <div className="text-[11px] font-medium text-[#A1A1AA] mt-0.5">Studio</div>
              </div>
            )}
          </button>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#A1A1AA]"
              title="Collapse sidebar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav className="space-y-1 py-2 w-full">
          {[
            { id: 'home', label: 'Home', icon: Home },
            { id: 'samples', label: 'Samples', icon: Flame },
            { id: 'search', label: 'Search', icon: Search },
            { id: 'library', label: 'Your Library', icon: Library },
            { id: 'radio', label: 'Radio', icon: Radio },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id as typeof activeTab);
                  setArtistView(null);
                }}
                className={`w-full flex items-center rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  sidebarCollapsed ? 'justify-center h-11' : 'gap-3.5 px-3.5 h-11 text-[14px] font-semibold'
                } ${
                  active
                    ? 'bg-[var(--eclipze-accent,#8B5CF6)] text-white shadow-lg shadow-[var(--eclipze-accent,#8B5CF6)]/25'
                    : 'text-[#A1A1AA] hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {sidebarCollapsed ? (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            className="mt-2 w-10 h-10 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-center text-[#A1A1AA]"
            title="Expand sidebar"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <div className="mt-4 pt-4 border-t border-white/[0.08] flex-1 overflow-y-auto space-y-2 pb-24">
            <div className="px-2 flex items-center justify-between">
              <span className="text-[12px] font-bold text-[#A1A1AA]">Playlists</span>
              <button
                type="button"
                onClick={() => setNewPlOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.08] text-[#E4E4E7] text-[11px] font-semibold hover:bg-white/[0.14] whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                New
              </button>
            </div>
            {sortedLibraryPlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  setSelectedPlaylistId(pl.id);
                  setActiveTab('library');
                }}
                className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/[0.06] text-left"
              >
                <div className="w-8 h-8 rounded-[6px] bg-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                  {pl.tracks[0]?.artwork ? (
                    <img src={proxiedArt(pl.tracks[0].artwork)} alt={pl.name} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                  ) : (
                    <ListMusic className="w-4 h-4 text-[#A1A1AA]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium truncate flex items-center gap-1">
                    {pl.pinned && <Pin className="w-3 h-3 text-[var(--eclipze-accent,#8B5CF6)] shrink-0" />}
                    <span className="truncate">{pl.name}</span>
                  </div>
                  <div className="text-[11px] text-[#A1A1AA] truncate tabular-nums">{pl.tracks.length} songs</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </aside>

      {/* Center Stage */}
      <div className="relative z-10 flex-1 min-w-0 pb-36 md:pb-24">
        {/* Top Utility Strip (Mobile Header + New Playlist + Refresh + Now Playing) */}
        <header className="sticky top-[var(--eclipse-topbar-h,52px)] z-20 h-14 px-3 sm:px-6 flex items-center justify-between gap-2 bg-[#09090B]/85 backdrop-blur-xl border-b border-white/[0.06]">
          <div className="flex items-center gap-2.5 md:hidden">
            <EclipzeMusicEmblem size={30} />
            <span className="text-[16px] font-extrabold tracking-tight">Eclipze Music</span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-[13px] text-[#A1A1AA]">
            <span className="font-semibold text-white capitalize">
              {activeTab === 'radio' ? 'Radio' : activeTab === 'library' ? 'Your Library' : activeTab}
            </span>
            <span aria-hidden="true">·</span>
            <span>{likedTracks.length} liked</span>
            <span aria-hidden="true">·</span>
            <span>{playlists.length} playlists</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNewPlOpen(true)}
              className="h-9 px-3.5 rounded-lg bg-[#141418] border border-white/[0.1] hover:bg-white/[0.08] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--eclipze-accent,#8B5CF6)]" />
              <span className="hidden sm:inline">New Playlist</span>
            </button>

            <button
              type="button"
              onClick={() => {
                fetchMusicHome(activeMood, false, true);
                showToast('Refreshed Music Studio');
              }}
              className="w-9 h-9 rounded-full bg-[#141418] border border-white/[0.08] hover:bg-white/10 flex items-center justify-center shrink-0"
              title="Refresh Music view only"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            {currentTrack && (
              <button
                type="button"
                onClick={() => setNowPlayingOpen(true)}
                className="h-9 px-3.5 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] hover:bg-[#7C3AED] text-white text-[12px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Disc3 className={`w-3.5 h-3.5 ${isPlaying ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Now Playing</span>
              </button>
            )}
          </div>
        </header>

        {/* ==================== 1. HOME TAB ==================== */}
        {activeTab === 'home' && (
          <div className="max-w-[1400px] mx-auto px-3 sm:px-6 pt-3 space-y-8">
            {/* Sticky Mood Filter Controls */}
            <div className="sticky top-[calc(var(--eclipse-topbar-h,52px)+56px)] z-10 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2.5 bg-[#09090B]/85 backdrop-blur-xl flex items-center gap-2 overflow-x-auto no-scrollbar">
              {MOOD_PILLS.map((mood) => {
                const active = activeMood === mood;
                return (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => setActiveMood(mood)}
                    className={`h-8 px-3.5 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all ${
                      active
                        ? 'bg-[#FFFFFF] text-[#09090B]'
                        : 'bg-[#141418] border border-white/[0.08] text-[#FAFAFA] hover:bg-white/[0.1]'
                    }`}
                  >
                    {mood}
                  </button>
                );
              })}
            </div>

            {homeLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div key={i} className="space-y-2 animate-pulse">
                    <div className="aspect-square rounded-[12px] bg-[#141418]" />
                    <div className="h-4 w-3/4 rounded bg-[#141418]" />
                    <div className="h-3 w-1/2 rounded bg-[#141418]" />
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* SHELF 1 — Top Quick-Access 2-Column Grid (Spotify-style 6–8 compact tiles w/ 48px art + ... Remove from Home) */}
                {quickAccessItems.length > 0 && (
                  <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {quickAccessItems.map((item) => {
                      const menuOpen = quickAccessMenuId === item.id;
                      return (
                        <div
                          key={item.id}
                          className="relative group h-14 rounded-[10px] bg-[#141418]/90 border border-white/[0.08] hover:bg-white/[0.08] flex items-center gap-3 pr-2 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => item.tracks[0] && onPlayTrack(item.tracks[0], item.tracks, item.title)}
                            className="flex-1 min-w-0 h-full flex items-center gap-3 text-left"
                          >
                            <div className="relative w-12 h-12 ml-1 rounded-[8px] overflow-hidden bg-[#1D1D24] shrink-0">
                              {item.artwork ? (
                                <img src={proxiedArt(item.artwork)} alt={item.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                              ) : (
                                <div className="w-full h-full bg-gradient-to-br from-[var(--eclipze-accent,#8B5CF6)] to-[#F43F5E] flex items-center justify-center">
                                  <Heart className="w-5 h-5 text-white fill-white" />
                                </div>
                              )}
                              <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <Play className="w-4 h-4 text-[var(--eclipze-accent,#8B5CF6)] fill-[var(--eclipze-accent,#8B5CF6)]" />
                              </span>
                            </div>
                            <span className="text-[14px] font-bold truncate">{item.title}</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setQuickAccessMenuId(menuOpen ? null : item.id);
                            }}
                            className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-[#A1A1AA] hover:text-white shrink-0"
                            title="Quick-Access Options"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <div
                              className="absolute right-2 top-12 z-30 w-44 rounded-xl bg-[#1C1C22] border border-white/[0.12] shadow-2xl p-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setDismissedQuickIds((p) => [...p, item.id]);
                                  setQuickAccessMenuId(null);
                                  showToast(`Removed "${item.title}" from Home`, () =>
                                    setDismissedQuickIds((p) => p.filter((x) => x !== item.id))
                                  );
                                }}
                                className="w-full px-3 py-2 rounded-lg text-left text-[12px] font-semibold text-[#E4E4E7] hover:bg-white/[0.08] flex items-center gap-2"
                              >
                                <EyeOff className="w-3.5 h-3.5 text-[#A1A1AA]" />
                                Remove from Home
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </section>
                )}

                {/* SHELF 2 — Speed Dial / Quick Picks (YouTube Music-style 4-Row Swipeable Grid starting Song Radio) */}
                {personalizedQuickPicks.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[12px] font-medium text-[#A1A1AA]">Start Radio From A Song</div>
                        <h2 className="text-[22px] font-extrabold tracking-tight">Quick Picks</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPlayTrack(personalizedQuickPicks[0], personalizedQuickPicks, 'Quick Picks')}
                        className="h-8 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[12px] font-semibold whitespace-nowrap shrink-0"
                      >
                        Play all
                      </button>
                    </div>

                    <div className="grid grid-rows-4 grid-flow-col auto-cols-[minmax(280px,340px)] gap-x-4 gap-y-2 overflow-x-auto pb-2 no-scrollbar">
                      {personalizedQuickPicks.slice(0, 20).map((track) => {
                        const active = currentTrack?.id === track.id;
                        const queueWithRadio = [track, ...buildRelatedTracks(track, allMusicPool, tasteState, likedIdSet, hiddenIdSet)];
                        return (
                          <div
                            key={track.id}
                            className={`group flex items-center gap-3 p-2 rounded-[10px] transition-colors ${
                              active ? 'bg-[var(--eclipze-accent,#8B5CF6)]/15 border border-[var(--eclipze-accent,#8B5CF6)]/30' : 'hover:bg-white/[0.06]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onPlayTrack(track, queueWithRadio, `${track.title} Radio`)}
                              className="relative w-12 h-12 rounded-[8px] overflow-hidden bg-[#141418] shrink-0"
                            >
                              <img src={proxiedArt(track.artwork)} alt={track.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                              <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <Play className="w-4 h-4 text-white fill-white" />
                              </span>
                            </button>

                            <div className="flex-1 min-w-0">
                              <button
                                type="button"
                                onClick={() => onPlayTrack(track, queueWithRadio, `${track.title} Radio`)}
                                className="text-left block w-full"
                              >
                                <div className={`text-[14px] font-semibold truncate ${active ? 'text-[var(--eclipze-accent,#8B5CF6)]' : ''}`}>{track.title}</div>
                              </button>
                              <button
                                type="button"
                                onClick={() => openArtist({ name: track.artist })}
                                className="text-[12px] text-[#A1A1AA] hover:text-white truncate block"
                              >
                                {track.artist}{track.album ? ` · ${track.album}` : ''}
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleMarkNotInterested(track)}
                              className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-[#A1A1AA] hover:text-rose-400 transition-opacity shrink-0"
                              title="Not interested"
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openSaveToPlaylist(track)}
                              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-[#A1A1AA] hover:text-white shrink-0"
                              title="Save to playlist"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setContextTrack(track)}
                              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-[#A1A1AA] hover:text-white shrink-0"
                              title="More options"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* SHELF 3 — Heavy Rotation / Because You Listen to [Artist] */}
                {artistShelves.map((shelf) => (
                  <section key={shelf.id} className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[12px] font-medium text-[#A1A1AA]">{shelf.eyebrow}</div>
                        <h2 className="text-[22px] font-extrabold tracking-tight">{shelf.title}</h2>
                      </div>
                      {shelf.focusArtist && (
                        <button
                          type="button"
                          onClick={() => openArtist({ name: shelf.focusArtist! })}
                          className="h-8 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[12px] font-semibold whitespace-nowrap shrink-0"
                        >
                          Artist page
                        </button>
                      )}
                    </div>
                    <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                      {shelf.tracks.map((track) => (
                        <div key={`${shelf.id}-${track.id}`} className="w-[160px] sm:w-[184px] shrink-0 group">
                          <button
                            type="button"
                            onClick={() => onPlayTrack(track, shelf.tracks, shelf.title)}
                            className="w-full text-left"
                          >
                            <div className="relative aspect-square rounded-[12px] overflow-hidden bg-[#141418] border border-white/[0.08]">
                              <img src={proxiedArt(track.artwork)} alt={track.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                              <span className="absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                                <Play className="w-4 h-4 fill-white ml-0.5" />
                              </span>
                            </div>
                            <div className="mt-2 text-[14px] font-bold truncate">{track.title}</div>
                            <div className="text-[12px] text-[#A1A1AA] truncate">{track.artist}</div>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}

                {/* SHELF 4 — Made For You (Time-of-day Daylist + Daily Mix 1-4 + Discover Weekly + Release Radar) */}
                <section className="space-y-3">
                  <div>
                    <div className="text-[12px] font-medium text-[#A1A1AA]">Personalized Mixes</div>
                    <h2 className="text-[22px] font-extrabold tracking-tight">Made For You</h2>
                  </div>
                  <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        const mix = personalizedTrending.length > 0 ? personalizedTrending : personalizedQuickPicks;
                        if (mix[0]) onPlayTrack(mix[0], mix, daylist.title);
                      }}
                      className="w-[168px] sm:w-[196px] shrink-0 text-left group"
                    >
                      <div className="relative aspect-square rounded-[12px] overflow-hidden bg-gradient-to-br from-[var(--eclipze-accent,#8B5CF6)] via-[#EC4899] to-[#F43F5E] p-4 flex flex-col justify-between shadow-xl">
                        <span className="text-[11px] font-bold text-white/90">Daylist</span>
                        <div className="text-[17px] font-extrabold leading-tight">{daylist.title}</div>
                        <span className="absolute bottom-3 right-3 w-11 h-11 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white flex items-center justify-center shadow-lg opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
                          <Play className="w-5 h-5 fill-white ml-0.5" />
                        </span>
                      </div>
                      <div className="mt-2.5 text-[14px] font-bold truncate">{daylist.title}</div>
                      <div className="text-[12px] text-[#A1A1AA] line-clamp-2">{daylist.subtitle}</div>
                    </button>

                    {personalizedMixes.map((mix) => (
                      <button
                        key={mix.id}
                        type="button"
                        onClick={() => mix.tracks[0] && onPlayTrack(mix.tracks[0], mix.tracks, mix.name)}
                        className="w-[168px] sm:w-[196px] shrink-0 text-left group"
                      >
                        <div className="relative aspect-square rounded-[12px] overflow-hidden bg-[#141418] border border-white/[0.08]">
                          {mix.tracks[0]?.artwork ? (
                            <img
                              src={proxiedArt(mix.tracks[0].artwork)}
                              alt={mix.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover aspect-square group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-white/5">
                              <Disc3 className="w-10 h-10 text-[var(--eclipze-accent,#8B5CF6)]" />
                            </div>
                          )}
                          <span className="absolute bottom-3 right-3 w-11 h-11 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white flex items-center justify-center shadow-lg opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
                            <Play className="w-5 h-5 fill-white ml-0.5" />
                          </span>
                        </div>
                        <div className="mt-2.5 text-[14px] font-bold truncate">{mix.name}</div>
                        <div className="text-[12px] text-[#A1A1AA] line-clamp-2">{mix.subtitle}</div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* SHELF 5 — Listen Again & Forgotten Favorites */}
                {listenAgainTracks.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[12px] font-medium text-[#A1A1AA]">On Repeat &amp; Heavy Plays</div>
                        <h2 className="text-[22px] font-extrabold tracking-tight">Listen Again</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPlayTrack(listenAgainTracks[0], listenAgainTracks, 'Listen Again')}
                        className="h-8 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[12px] font-semibold whitespace-nowrap shrink-0"
                      >
                        Play all
                      </button>
                    </div>
                    <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                      {listenAgainTracks.map((track) => (
                        <div key={`la-${track.id}`} className="w-[160px] sm:w-[184px] shrink-0 group">
                          <button
                            type="button"
                            onClick={() => onPlayTrack(track, listenAgainTracks, 'Listen Again')}
                            className="w-full text-left"
                          >
                            <div className="relative aspect-square rounded-[12px] overflow-hidden bg-[#141418] border border-white/[0.08]">
                              <img src={proxiedArt(track.artwork)} alt={track.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                              <span className="absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                                <Play className="w-4 h-4 fill-white ml-0.5" />
                              </span>
                            </div>
                            <div className="mt-2 text-[14px] font-bold truncate">{track.title}</div>
                            <div className="text-[12px] text-[#A1A1AA] truncate">{track.artist}</div>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {personalizedForgotten.length > 0 && (
                  <section className="space-y-3">
                    <div>
                      <div className="text-[12px] font-medium text-[#A1A1AA]">Past Favorites Ready for Another Spin</div>
                      <h2 className="text-[22px] font-extrabold tracking-tight">Forgotten Favorites</h2>
                    </div>
                    <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                      {personalizedForgotten.map((track) => (
                        <div key={`ff-${track.id}`} className="w-[160px] sm:w-[184px] shrink-0 group">
                          <button
                            type="button"
                            onClick={() => onPlayTrack(track, personalizedForgotten, 'Forgotten Favorites')}
                            className="w-full text-left"
                          >
                            <div className="relative aspect-square rounded-[12px] overflow-hidden bg-[#141418] border border-white/[0.08]">
                              <img src={proxiedArt(track.artwork)} alt={track.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                              <span className="absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                                <Play className="w-4 h-4 fill-white ml-0.5" />
                              </span>
                            </div>
                            <div className="mt-2 text-[14px] font-bold truncate">{track.title}</div>
                            <div className="text-[12px] text-[#A1A1AA] truncate">{track.artist}</div>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* SHELF 6 — New Releases & Recommended Music Videos (16:9) */}
                {personalizedNewReleases.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[12px] font-medium text-[#A1A1AA]">Fresh Singles &amp; Top Releases</div>
                        <h2 className="text-[22px] font-extrabold tracking-tight">New Releases</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPlayTrack(personalizedNewReleases[0], personalizedNewReleases, 'New Releases')}
                        className="h-8 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[12px] font-semibold whitespace-nowrap shrink-0"
                      >
                        Play all
                      </button>
                    </div>
                    <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                      {personalizedNewReleases.map((track) => (
                        <div key={`nr-${track.id}`} className="w-[160px] sm:w-[184px] shrink-0 group">
                          <button
                            type="button"
                            onClick={() => onPlayTrack(track, personalizedNewReleases, 'New Releases')}
                            className="w-full text-left"
                          >
                            <div className="relative aspect-square rounded-[12px] overflow-hidden bg-[#141418] border border-white/[0.08]">
                              <img src={proxiedArt(track.artwork)} alt={track.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                              <span className="absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                                <Play className="w-4 h-4 fill-white ml-0.5" />
                              </span>
                            </div>
                            <div className="mt-2 text-[14px] font-bold truncate">{track.title}</div>
                            <div className="text-[12px] text-[#A1A1AA] truncate">{track.artist}</div>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {personalizedVideos.length > 0 && (
                  <section className="space-y-3">
                    <div>
                      <div className="text-[12px] font-medium text-[#A1A1AA]">Official Music Videos</div>
                      <h2 className="text-[22px] font-extrabold tracking-tight">Recommended Music Videos</h2>
                    </div>
                    <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                      {personalizedVideos.map((vid) => (
                        <button
                          key={vid.id}
                          type="button"
                          onClick={() => {
                            onPlayTrack(vid, personalizedVideos, 'Recommended Music Videos');
                            setNpMediaMode('video');
                            setNowPlayingOpen(true);
                          }}
                          className="w-[260px] sm:w-[300px] shrink-0 text-left group"
                        >
                          <div className="relative aspect-video rounded-[10px] overflow-hidden bg-black border border-white/[0.08]">
                            <img
                              src={proxiedArt(vid.artwork)}
                              alt={vid.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[11px] font-semibold tabular-nums">
                              {vid.duration}
                            </span>
                          </div>
                          <div className="mt-2 text-[14px] font-bold truncate">{vid.title}</div>
                          <div className="text-[12px] text-[#A1A1AA] truncate">{vid.artist}</div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {/* ==================== 2. SAMPLES TAB (9:16 VERTICAL 15–30s MUSIC CLIP FEED) ==================== */}
        {activeTab === 'samples' && (
          <div className="max-w-md mx-auto h-[calc(100dvh-var(--eclipse-topbar-h,52px)-180px)] md:h-[calc(100dvh-var(--eclipse-topbar-h,52px)-130px)] px-2 py-2">
            <div
              ref={samplesContainerRef}
              onScroll={() => {
                const el = samplesContainerRef.current;
                if (!el || el.clientHeight === 0) return;
                const nextIdx = Math.round(el.scrollTop / el.clientHeight);
                if (nextIdx !== sampleIndex && nextIdx >= 0 && nextIdx < samplePool.length) {
                  const elapsedMs = Date.now() - sampleEnteredAtRef.current;
                  const swipedSample = samplePool[sampleIndex];
                  if (elapsedMs < 2000 && swipedSample) {
                    setTasteState((prev) => recordNotInterested(swipedSample, false, prev));
                  }
                  sampleEnteredAtRef.current = Date.now();
                  setSampleIndex(nextIdx);
                }
              }}
              className="w-full h-full overflow-y-auto snap-y snap-mandatory no-scrollbar rounded-2xl"
            >
              {samplePool.map((sample, idx) => {
                const isActive = idx === sampleIndex;
                const isLiked = likedIdSet.has(sample.id);
                return (
                  <div
                    key={sample.id}
                    className="relative w-full h-full snap-start rounded-2xl overflow-hidden bg-[#141418] border border-white/[0.08] flex items-center justify-center"
                  >
                    {isActive && sample.videoId && !samplesPaused ? (
                      <iframe
                        src={`/api/yt-proxy/player/${encodeURIComponent(sample.videoId)}?autoplay=1&loop=1&muted=0&short=1&start=25&clip=1&duration=25`}
                        title={sample.title}
                        allow="autoplay; encrypted-media"
                        className="w-full h-full border-0 block bg-black"
                      />
                    ) : (
                      <img
                        src={proxiedArt(sample.artwork)}
                        alt={sample.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                    {isActive && !sample.videoId && sample.previewUrl && !samplesPaused && (
                      <audio
                        src={`/api/music-proxy/stream?sample=1&previewUrl=${encodeURIComponent(sample.previewUrl)}`}
                        autoPlay
                        loop
                        onTimeUpdate={(e) => {
                          if (e.currentTarget.currentTime >= 25) {
                            e.currentTarget.currentTime = 0;
                          }
                        }}
                        className="hidden"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => setSamplesPaused((p) => !p)}
                      className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center"
                    >
                      {samplesPaused ? <Play className="w-4 h-4 fill-white ml-0.5" /> : <Pause className="w-4 h-4" />}
                    </button>

                    <div className="absolute right-3 bottom-24 z-20 flex flex-col items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onToggleLike(sample)}
                        className="flex flex-col items-center gap-1"
                      >
                        <span className={`w-11 h-11 rounded-full flex items-center justify-center ${isLiked ? 'bg-[#F43F5E] text-white' : 'bg-black/70 text-white'}`}>
                          <Heart className={`w-5 h-5 ${isLiked ? 'fill-white' : ''}`} />
                        </span>
                        <span className="text-[11px] font-semibold">Like</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openSaveToPlaylist(sample)}
                        className="flex flex-col items-center gap-1"
                      >
                        <span className="w-11 h-11 rounded-full bg-black/70 text-white flex items-center justify-center">
                          <ListPlus className="w-5 h-5" />
                        </span>
                        <span className="text-[11px] font-semibold">Save</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onPlayTrack(sample, samplePool, 'Samples');
                          setNowPlayingOpen(true);
                        }}
                        className="flex flex-col items-center gap-1"
                      >
                        <span className="w-11 h-11 rounded-full eclipze-accent-bg text-white flex items-center justify-center shadow-lg">
                          <Play className="w-5 h-5 fill-white ml-0.5" />
                        </span>
                        <span className="text-[11px] font-semibold">Full Song</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMarkNotInterested(sample)}
                        className="w-11 h-11 rounded-full bg-black/70 text-white hover:text-rose-400 flex items-center justify-center"
                        title="Not interested"
                      >
                        <ThumbsDown className="w-5 h-5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onShareTrack(sample)}
                        className="w-11 h-11 rounded-full bg-black/70 text-white flex items-center justify-center"
                      >
                        <Share2 className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="absolute bottom-0 inset-x-0 z-10 bg-gradient-to-t from-black/95 via-black/55 to-transparent p-4 pr-16">
                      <div className="text-[11px] font-semibold text-[#C4B5FD]">Sample Preview</div>
                      <div className="text-[18px] font-extrabold mt-1 truncate">{sample.title}</div>
                      <div className="text-[13px] text-[#A1A1AA] truncate">
                        {sample.artist} · {sample.genre || 'Music'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== 3. SEARCH & EXPLORE TAB ==================== */}
        {activeTab === 'search' && (
          <div className="max-w-[1280px] mx-auto px-3 sm:px-6 pt-4 space-y-6">
            <div className="relative max-w-2xl">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  executeSearch(searchInput);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#A1A1AA] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchInput}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => window.setTimeout(() => setSearchFocused(false), 160)}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Songs, artists, albums, or moods..."
                    className="w-full h-11 pl-11 pr-10 rounded-full bg-[#141418] border border-white/[0.1] focus:border-[var(--eclipze-accent,#8B5CF6)] text-[14px] outline-none"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setSubmittedSearch('');
                        setSearchSuggestions([]);
                        setArtistView(null);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="h-11 px-5 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] hover:bg-[#7C3AED] text-white text-[14px] font-semibold whitespace-nowrap shrink-0"
                >
                  Search
                </button>
              </form>

              {/* Non-destructive live autocomplete suggestions dropdown */}
              {searchFocused && (searchSuggestions.length > 0 || (!searchInput.trim() && recentSearches.length > 0)) && (
                <div className="absolute left-0 right-20 top-12 z-30 rounded-2xl bg-[#141418] border border-white/[0.12] shadow-2xl overflow-hidden py-1.5">
                  {(searchInput.trim() ? searchSuggestions : recentSearches.slice(0, 6)).map((term) => (
                    <button
                      key={term}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        executeSearch(term);
                      }}
                      className="w-full px-4 py-2 text-left text-[13px] hover:bg-white/[0.08] flex items-center gap-2.5"
                    >
                      <Search className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                      <span className="truncate">{term}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Artist Detail View */}
            {artistView ? (
              <div className="space-y-6">
                <button
                  type="button"
                  onClick={() => setArtistView(null)}
                  className="inline-flex items-center gap-2 text-[13px] text-[#A1A1AA] hover:text-white"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Search
                </button>
                <div className="p-6 rounded-2xl bg-[#141418] border border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-center gap-5">
                  <div className="w-24 h-24 rounded-full overflow-hidden bg-white/10 shrink-0 flex items-center justify-center">
                    {artistView.tracks[0]?.artwork ? (
                      <img src={proxiedArt(artistView.tracks[0].artwork)} alt={artistView.artist.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-10 h-10 text-[#A1A1AA]" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="text-[12px] font-semibold text-[var(--eclipze-accent,#8B5CF6)]">Artist</div>
                    <h2 className="text-[28px] font-extrabold">{artistView.artist.name}</h2>
                    {artistView.artist.genre && <div className="text-[13px] text-[#A1A1AA]">{artistView.artist.genre}</div>}
                    <div className="flex items-center gap-2.5 mt-3">
                      <button
                        type="button"
                        onClick={() => artistView.tracks[0] && onPlayTrack(artistView.tracks[0], artistView.tracks, artistView.artist.name)}
                        className="h-9 px-5 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white text-[13px] font-bold inline-flex items-center gap-1.5"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        Play Top Tracks
                      </button>
                      <button
                        type="button"
                        onClick={() => startRadioStream(artistView.tracks[0], artistView.artist.name)}
                        className="h-9 px-4 rounded-full bg-white/[0.08] text-[13px] font-semibold"
                      >
                        Start Radio
                      </button>
                    </div>
                  </div>
                </div>

                {artistView.albums && artistView.albums.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="text-[18px] font-bold">Albums &amp; Releases</h3>
                    <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                      {artistView.albums.map((alb) => (
                        <button
                          key={alb.id}
                          type="button"
                          onClick={() => executeSearch(`${artistView.artist.name} ${alb.name}`)}
                          className="w-36 shrink-0 text-left group"
                        >
                          <div className="aspect-square rounded-[10px] overflow-hidden bg-[#141418] border border-white/[0.08]">
                            <img src={proxiedArt(alb.artwork)} alt={alb.name} referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                          </div>
                          <div className="mt-2 text-[13px] font-semibold truncate">{alb.name}</div>
                          <div className="text-[11px] text-[#A1A1AA] tabular-nums">{alb.year} · {alb.trackCount} tracks</div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <div className="space-y-1">
                  {artistView.tracks.map((track, idx) => (
                    <div
                      key={track.id}
                      className="flex items-center gap-3 px-3 py-2 rounded-[10px] hover:bg-white/[0.06]"
                    >
                      <span className="w-6 text-center text-[12px] text-[#A1A1AA] tabular-nums">{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, artistView.tracks, artistView.artist.name)}
                        className="w-11 h-11 rounded-[8px] overflow-hidden bg-[#141418] shrink-0"
                      >
                        <img src={proxiedArt(track.artwork)} alt={track.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                      </button>
                      <div className="flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track, artistView.tracks, artistView.artist.name)}
                          className="text-left block w-full"
                        >
                          <div className="text-[14px] font-semibold truncate">{track.title}</div>
                        </button>
                        <div className="text-[12px] text-[#A1A1AA] truncate">{track.album || track.artist}</div>
                      </div>
                      <span className="text-[12px] text-[#A1A1AA] tabular-nums">{track.duration}</span>
                      <button type="button" onClick={() => openSaveToPlaylist(track)} className="p-2 text-[#A1A1AA] hover:text-white">
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : !submittedSearch ? (
              <div className="space-y-8">
                {/* Recent Search Chips */}
                {recentSearches.length > 0 && (
                  <section className="space-y-2.5">
                    <div className="text-[13px] font-bold text-[#A1A1AA]">Recent Searches</div>
                    <div className="flex flex-wrap gap-2">
                      {recentSearches.map((term) => (
                        <div
                          key={term}
                          className="inline-flex items-center gap-1.5 h-8 pl-3 pr-2 rounded-lg bg-[#141418] border border-white/[0.08] text-[13px]"
                        >
                          <button type="button" onClick={() => executeSearch(term)} className="hover:text-[var(--eclipze-accent,#8B5CF6)]">
                            {term}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRecentSearches((p) => p.filter((x) => x !== term))}
                            className="text-[#A1A1AA] hover:text-white"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Charts Quick Cards */}
                <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { name: 'Top 50 Global', sub: 'Biggest tracks worldwide today', query: 'top 50 global hits', grad: 'from-[var(--eclipze-accent,#8B5CF6)] to-[#6366F1]' },
                    { name: 'Viral 50', sub: 'Fastest rising tracks across feeds', query: 'viral tiktok hits', grad: 'from-[#EC4899] to-[#F43F5E]' },
                    { name: 'New Releases', sub: 'Fresh albums and Friday drops', query: 'new music releases 2025', grad: 'from-[#06B6D4] to-[var(--eclipze-accent,#8B5CF6)]' },
                  ].map((ch) => (
                    <button
                      key={ch.name}
                      type="button"
                      onClick={() => executeSearch(ch.query)}
                      className={`p-4 rounded-2xl bg-gradient-to-br ${ch.grad} text-left shadow-lg hover:scale-[1.01] transition-transform`}
                    >
                      <div className="text-[11px] font-semibold text-white/85">Chart</div>
                      <div className="text-[18px] font-extrabold mt-0.5">{ch.name}</div>
                      <div className="text-[12px] text-white/80 mt-1">{ch.sub}</div>
                    </button>
                  ))}
                </section>

                {/* Live Charts: Top Songs & Trending Music Videos */}
                {(homeCharts.topSongs.length > 0 || homeCharts.trendingVideos.length > 0) && (
                  <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {homeCharts.topSongs.length > 0 && (
                      <div className="p-4 rounded-2xl bg-[#141418] border border-white/[0.08] space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="text-[18px] font-extrabold">Top Songs Chart</h2>
                          <button
                            type="button"
                            onClick={() => onPlayTrack(homeCharts.topSongs[0], homeCharts.topSongs, 'Top Songs Chart')}
                            className="text-[12px] font-semibold text-[#C4B5FD] hover:underline"
                          >
                            Play Chart
                          </button>
                        </div>
                        <div className="space-y-1">
                          {homeCharts.topSongs.slice(0, 6).map((song, idx) => (
                            <div key={song.id} className="flex items-center gap-3 p-1.5 rounded-lg hover:bg-white/[0.05]">
                              <span className="w-5 text-center text-[12px] font-bold text-[#A1A1AA] tabular-nums">{idx + 1}</span>
                              <button
                                type="button"
                                onClick={() => onPlayTrack(song, homeCharts.topSongs, 'Top Songs Chart')}
                                className="w-10 h-10 rounded-[6px] overflow-hidden shrink-0"
                              >
                                <img src={proxiedArt(song.artwork)} alt={song.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                              </button>
                              <div className="flex-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onPlayTrack(song, homeCharts.topSongs, 'Top Songs Chart')}
                                  className="text-left block w-full text-[13px] font-semibold truncate"
                                >
                                  {song.title}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openArtist({ name: song.artist })}
                                  className="text-[11px] text-[#A1A1AA] hover:text-white truncate block"
                                >
                                  {song.artist}
                                </button>
                              </div>
                              <span className="text-[11px] text-[#A1A1AA] tabular-nums">{song.duration}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {homeCharts.trendingVideos.length > 0 && (
                      <div className="p-4 rounded-2xl bg-[#141418] border border-white/[0.08] space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="text-[18px] font-extrabold">Trending Music Videos</h2>
                          <button
                            type="button"
                            onClick={() => {
                              onPlayTrack(homeCharts.trendingVideos[0], homeCharts.trendingVideos, 'Trending Videos');
                              setNpMediaMode('video');
                              setNowPlayingOpen(true);
                            }}
                            className="text-[12px] font-semibold text-[#C4B5FD] hover:underline"
                          >
                            Watch Chart
                          </button>
                        </div>
                        <div className="space-y-1">
                          {homeCharts.trendingVideos.slice(0, 6).map((vid, idx) => (
                            <div key={vid.id} className="flex items-center gap-3 p-1.5 rounded-lg hover:bg-white/[0.05]">
                              <span className="w-5 text-center text-[12px] font-bold text-[#A1A1AA] tabular-nums">{idx + 1}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  onPlayTrack(vid, homeCharts.trendingVideos, 'Trending Videos');
                                  setNpMediaMode('video');
                                  setNowPlayingOpen(true);
                                }}
                                className="w-16 aspect-video rounded-[6px] overflow-hidden shrink-0 bg-black"
                              >
                                <img src={proxiedArt(vid.artwork)} alt={vid.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                              </button>
                              <div className="flex-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onPlayTrack(vid, homeCharts.trendingVideos, 'Trending Videos');
                                    setNpMediaMode('video');
                                    setNowPlayingOpen(true);
                                  }}
                                  className="text-left block w-full text-[13px] font-semibold truncate"
                                >
                                  {vid.title}
                                </button>
                                <div className="text-[11px] text-[#A1A1AA] truncate">{vid.artist}</div>
                              </div>
                              <span className="text-[11px] text-[#A1A1AA] tabular-nums">{vid.duration}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {/* Browse All Moods & Genres */}
                <section className="space-y-3">
                  <h2 className="text-[20px] font-extrabold">Browse All</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {BROWSE_GENRES.map((g) => (
                      <button
                        key={g.name}
                        type="button"
                        onClick={() => executeSearch(g.query)}
                        style={{ backgroundColor: g.color }}
                        className="h-24 rounded-2xl p-4 text-left flex items-end font-extrabold text-[16px] shadow-md hover:brightness-110 transition-all"
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            ) : (
              /* Search Results View */
              <div className="space-y-5">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {(['all', 'songs', 'videos', 'albums', 'playlists', 'artists'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setSearchFilter(f)}
                      className={`h-8 px-3.5 rounded-lg text-[13px] font-semibold capitalize shrink-0 ${
                        searchFilter === f ? 'bg-white text-[#09090B]' : 'bg-[#141418] border border-white/[0.08] text-[#FAFAFA]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                {searchLoading ? (
                  <div className="py-12 flex items-center gap-2 text-[#A1A1AA]">
                    <Loader2 className="w-5 h-5 animate-spin text-[var(--eclipze-accent,#8B5CF6)]" />
                    Searching proxy music catalog...
                  </div>
                ) : (
                  <>
                    {/* Top Result + Songs / Videos */}
                    {(searchFilter === 'all' || searchFilter === 'songs' || searchFilter === 'videos') && personalizedSearchTracks[0] && (
                      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5">
                        <div className="p-5 rounded-2xl bg-[#141418] border border-white/[0.08] flex flex-col justify-between gap-4">
                          <div>
                            <div className="text-[12px] font-semibold text-[#A1A1AA] mb-3">Top Result</div>
                            <img
                              src={proxiedArt(personalizedSearchTracks[0].artwork)}
                              alt={personalizedSearchTracks[0].title}
                              referrerPolicy="no-referrer"
                              className="w-24 h-24 rounded-[12px] object-cover aspect-square shadow-lg"
                            />
                            <div className="text-[22px] font-extrabold mt-3 truncate">{personalizedSearchTracks[0].title}</div>
                            <div className="text-[13px] text-[#A1A1AA] truncate">{personalizedSearchTracks[0].artist} · Song</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onPlayTrack(personalizedSearchTracks[0], personalizedSearchTracks, `Search: ${submittedSearch}`)}
                              className="h-10 px-5 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white text-[13px] font-bold inline-flex items-center gap-1.5"
                            >
                              <Play className="w-4 h-4 fill-white" />
                              Play
                            </button>
                            <button
                              type="button"
                              onClick={() => openSaveToPlaylist(personalizedSearchTracks[0])}
                              className="h-10 px-4 rounded-full bg-white/[0.08] text-[13px] font-semibold"
                            >
                              Save
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          {(searchFilter === 'videos'
                            ? personalizedSearchTracks.filter((t) => Boolean(t.videoId))
                            : personalizedSearchTracks
                          )
                            .slice(0, 12)
                            .map((track) => {
                              const liked = likedIdSet.has(track.id);
                              return (
                                <div key={track.id} className="flex items-center gap-3 px-2.5 py-2 rounded-[10px] hover:bg-white/[0.06]">
                                  <button
                                    type="button"
                                    onClick={() => onPlayTrack(track, personalizedSearchTracks, `Search: ${submittedSearch}`)}
                                    className="w-11 h-11 rounded-[8px] overflow-hidden bg-[#141418] shrink-0"
                                  >
                                    <img src={proxiedArt(track.artwork)} alt={track.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                                  </button>
                                  <div className="flex-1 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => onPlayTrack(track, personalizedSearchTracks, `Search: ${submittedSearch}`)}
                                      className="text-left block w-full"
                                    >
                                      <div className="text-[14px] font-semibold truncate">{track.title}</div>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openArtist({ name: track.artist })}
                                      className="text-[12px] text-[#A1A1AA] hover:text-white truncate block"
                                    >
                                      {track.artist}{track.explicit ? ' · Explicit' : ''}
                                    </button>
                                  </div>
                                  <span className="text-[12px] text-[#A1A1AA] tabular-nums hidden sm:inline">{track.duration}</span>
                                  <button
                                    type="button"
                                    onClick={() => onToggleLike(track)}
                                    className={`p-1.5 ${liked ? 'text-[#F43F5E]' : 'text-[#A1A1AA] hover:text-white'}`}
                                  >
                                    <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                                  </button>
                                  <button type="button" onClick={() => openSaveToPlaylist(track)} className="p-1.5 text-[#A1A1AA] hover:text-white">
                                    <Plus className="w-4 h-4" />
                                  </button>
                                  <button type="button" onClick={() => setContextTrack(track)} className="p-1.5 text-[#A1A1AA] hover:text-white">
                                    <MoreHorizontal className="w-4 h-4" />
                                  </button>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {/* Albums Section in Search Results */}
                    {(searchFilter === 'all' || searchFilter === 'albums') && searchAlbums.length > 0 && (
                      <section className="space-y-3">
                        <h3 className="text-[18px] font-bold">Albums</h3>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                          {searchAlbums.slice(0, searchFilter === 'albums' ? 15 : 5).map((alb) => (
                            <button
                              key={alb.key}
                              type="button"
                              onClick={() => alb.tracks[0] && onPlayTrack(alb.tracks[0], alb.tracks, alb.name)}
                              className="text-left group p-3 rounded-2xl bg-[#141418] border border-white/[0.08] hover:bg-white/[0.06]"
                            >
                              <div className="relative aspect-square rounded-[10px] overflow-hidden bg-white/5">
                                <img src={proxiedArt(alb.artwork)} alt={alb.name} referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                <span className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                                  <Play className="w-4 h-4 fill-white ml-0.5" />
                                </span>
                              </div>
                              <div className="mt-2.5 text-[14px] font-bold truncate">{alb.name}</div>
                              <div className="text-[12px] text-[#A1A1AA] truncate">
                                {alb.artist} · {alb.tracks.length} {alb.tracks.length === 1 ? 'track' : 'tracks'}
                              </div>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* Playlists Section in Search Results */}
                    {(searchFilter === 'all' || searchFilter === 'playlists') && searchMatchedPlaylists.length > 0 && (
                      <section className="space-y-3">
                        <h3 className="text-[18px] font-bold">Playlists</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          {searchMatchedPlaylists.slice(0, searchFilter === 'playlists' ? 12 : 4).map((pl) => (
                            <button
                              key={pl.id}
                              type="button"
                              onClick={() => {
                                if (pl.isUser) {
                                  setSelectedPlaylistId(pl.id);
                                  setActiveTab('library');
                                } else if (pl.tracks[0]) {
                                  onPlayTrack(pl.tracks[0], pl.tracks, pl.name);
                                }
                              }}
                              className="p-3.5 rounded-2xl bg-[#141418] border border-white/[0.08] hover:bg-white/[0.06] flex items-center gap-3 text-left"
                            >
                              <div className="w-12 h-12 rounded-[8px] overflow-hidden bg-white/5 shrink-0">
                                {pl.tracks[0]?.artwork ? (
                                  <img src={proxiedArt(pl.tracks[0].artwork)} alt={pl.name} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center">
                                    <ListMusic className="w-5 h-5 text-[#A1A1AA]" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[14px] font-bold truncate">{pl.name}</div>
                                <div className="text-[12px] text-[#A1A1AA] truncate">{pl.subtitle}</div>
                              </div>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* Artists Row */}
                    {(searchFilter === 'all' || searchFilter === 'artists') && searchArtists.length > 0 && (
                      <section className="space-y-3">
                        <h3 className="text-[18px] font-bold">Artists</h3>
                        <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
                          {searchArtists.map((ar) => (
                            <button
                              key={ar.id}
                              type="button"
                              onClick={() => openArtist(ar)}
                              className="w-36 shrink-0 p-3 rounded-2xl bg-[#141418] border border-white/[0.08] text-center hover:bg-white/[0.06]"
                            >
                              <div className="w-24 h-24 mx-auto rounded-full bg-gradient-to-br from-[var(--eclipze-accent,#8B5CF6)] to-[#F43F5E] flex items-center justify-center text-2xl font-extrabold">
                                {ar.name[0]?.toUpperCase() || 'A'}
                              </div>
                              <div className="mt-2.5 text-[14px] font-bold truncate">{ar.name}</div>
                              <div className="text-[11px] text-[#A1A1AA] truncate">{ar.genre || 'Artist'}</div>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== 4. YOUR LIBRARY TAB ==================== */}
        {activeTab === 'library' && (
          <div className="max-w-[1280px] mx-auto px-3 sm:px-6 pt-4 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-[24px] font-extrabold">Your Library</h1>
              <button
                type="button"
                onClick={() => setNewPlOpen(true)}
                className="h-9 px-4 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] hover:bg-[#7C3AED] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Create Playlist
              </button>
            </div>

            {/* Library Filter Controls + Search + Sort */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'playlists', label: 'Playlists' },
                    { id: 'liked', label: `Liked Songs (${likedTracks.length})` },
                    { id: 'albums', label: `Albums (${libraryAlbums.length})` },
                    { id: 'artists', label: `Artists (${libraryArtists.length})` },
                    { id: 'downloaded', label: `Cached (${cachedTrackIds.length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setLibraryFilter(f.id);
                      setSelectedPlaylistId(null);
                    }}
                    className={`h-8 px-3.5 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 ${
                      libraryFilter === f.id ? 'bg-white text-[#09090B]' : 'bg-[#141418] border border-white/[0.08]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder="Search library..."
                  className="h-8 px-3 rounded-lg bg-[#141418] border border-white/[0.08] text-[12px] outline-none w-40"
                />
                <select
                  value={librarySort}
                  onChange={(e) => setLibrarySort(e.target.value as typeof librarySort)}
                  className="h-8 px-2.5 rounded-lg bg-[#141418] border border-white/[0.08] text-[12px] outline-none"
                >
                  <option value="recents">Recents</option>
                  <option value="added">Recently Added</option>
                  <option value="alpha">Alphabetical</option>
                  <option value="creator">Creator</option>
                </select>
              </div>
            </div>

            {/* Single Playlist Detail View (Rename, Reorder, Toggle Privacy, Play) */}
            {selectedPlaylistId ? (
              (() => {
                const pl = playlists.find((p) => p.id === selectedPlaylistId);
                if (!pl) return null;
                const isEditingName = editingPlaylistId === pl.id;
                return (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlaylistId(null);
                        setEditingPlaylistId(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-[13px] text-[#A1A1AA] hover:text-white"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Back to Library
                    </button>
                    <div className="p-5 rounded-2xl bg-[#141418] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--eclipze-accent,#8B5CF6)]">
                          <span>{pl.isPublic ? 'Public Playlist' : 'Private Playlist'}</span>
                          {onUpdatePlaylist && (
                            <button
                              type="button"
                              onClick={() => onUpdatePlaylist(pl.id, { isPublic: !pl.isPublic })}
                              className="text-[11px] text-[#A1A1AA] hover:text-white underline"
                            >
                              Make {pl.isPublic ? 'Private' : 'Public'}
                            </button>
                          )}
                        </div>
                        {isEditingName ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (editingPlaylistName.trim() && onUpdatePlaylist) {
                                onUpdatePlaylist(pl.id, { name: editingPlaylistName.trim() });
                              }
                              setEditingPlaylistId(null);
                            }}
                            className="flex items-center gap-2 mt-1"
                          >
                            <input
                              value={editingPlaylistName}
                              onChange={(e) => setEditingPlaylistName(e.target.value)}
                              className="h-9 px-3 rounded-lg bg-[#09090B] border border-[var(--eclipze-accent,#8B5CF6)] text-[18px] font-bold outline-none"
                              autoFocus
                            />
                            <button type="submit" className="h-9 px-3 rounded-lg bg-[var(--eclipze-accent,#8B5CF6)] text-white text-[12px] font-bold">
                              Save
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center gap-2 mt-0.5">
                            <h2 className="text-[24px] font-extrabold truncate">{pl.name}</h2>
                            {onUpdatePlaylist && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPlaylistId(pl.id);
                                  setEditingPlaylistName(pl.name);
                                }}
                                className="p-1.5 rounded-lg hover:bg-white/10 text-[#A1A1AA] hover:text-white"
                                title="Rename playlist"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                        {pl.description && <p className="text-[13px] text-[#A1A1AA] mt-1">{pl.description}</p>}
                        <div className="text-[12px] text-[#A1A1AA] mt-1 tabular-nums">
                          {pl.creator || 'You'} · {pl.tracks.length} songs
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => pl.tracks[0] && onPlayTrack(pl.tracks[0], pl.tracks, pl.name)}
                          disabled={pl.tracks.length === 0}
                          className="h-10 px-5 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white text-[13px] font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                        >
                          <Play className="w-4 h-4 fill-white" />
                          Play All
                        </button>
                        {onTogglePinPlaylist && (
                          <button
                            type="button"
                            onClick={() => onTogglePinPlaylist(pl.id)}
                            className={`h-10 px-3 rounded-full border border-white/[0.1] text-[12px] font-semibold inline-flex items-center gap-1 ${
                              pl.pinned ? 'bg-[var(--eclipze-accent,#8B5CF6)]/20 text-[#C4B5FD]' : 'bg-white/[0.06] text-[#A1A1AA]'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                            {pl.pinned ? 'Pinned' : 'Pin'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePlaylist(pl.id);
                            setSelectedPlaylistId(null);
                          }}
                          className="h-10 px-3 rounded-full bg-rose-500/15 text-rose-400 text-[12px] font-semibold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      {pl.tracks.map((track, idx) => (
                        <div key={`${track.id}-${idx}`} className="flex items-center gap-3 p-2 rounded-[10px] hover:bg-white/[0.06]">
                          <span className="w-6 text-center text-[12px] text-[#A1A1AA] tabular-nums">{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => onPlayTrack(track, pl.tracks, pl.name)}
                            className="w-11 h-11 rounded-[8px] overflow-hidden bg-[#141418] shrink-0"
                          >
                            <img src={proxiedArt(track.artwork)} alt={track.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                          </button>
                          <div className="flex-1 min-w-0">
                            <button
                              type="button"
                              onClick={() => onPlayTrack(track, pl.tracks, pl.name)}
                              className="text-left block w-full"
                            >
                              <div className="text-[14px] font-semibold truncate">{track.title}</div>
                            </button>
                            <div className="text-[12px] text-[#A1A1AA] truncate">{track.artist}</div>
                          </div>
                          {onUpdatePlaylist && pl.tracks.length > 1 && (
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => movePlaylistTrack(pl, idx, -1)}
                                className="p-1.5 text-[#A1A1AA] hover:text-white disabled:opacity-25"
                                title="Move up"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === pl.tracks.length - 1}
                                onClick={() => movePlaylistTrack(pl, idx, 1)}
                                className="p-1.5 text-[#A1A1AA] hover:text-white disabled:opacity-25"
                                title="Move down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveFromPlaylist(pl.id, track.id)}
                            className="p-2 text-[#A1A1AA] hover:text-rose-400"
                            title="Remove from playlist"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()
            ) : libraryFilter === 'liked' ? (
              <div className="space-y-2">
                {likedTracks.length === 0 ? (
                  <p className="text-[14px] text-[#A1A1AA] py-8">Tap the Heart on any song to build your Liked Songs collection.</p>
                ) : (
                  likedTracks.map((t) => (
                    <div key={t.id} className="flex items-center gap-3 p-2 rounded-[10px] hover:bg-white/[0.06]">
                      <button type="button" onClick={() => onPlayTrack(t, likedTracks, 'Liked Songs')} className="w-11 h-11 rounded-[8px] overflow-hidden shrink-0">
                        <img src={proxiedArt(t.artwork)} alt={t.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                      </button>
                      <div className="flex-1 min-w-0">
                        <button type="button" onClick={() => onPlayTrack(t, likedTracks, 'Liked Songs')} className="text-left block w-full">
                          <div className="text-[14px] font-semibold truncate">{t.title}</div>
                        </button>
                        <div className="text-[12px] text-[#A1A1AA] truncate">{t.artist}</div>
                      </div>
                      <button type="button" onClick={() => onToggleLike(t)} className="p-2 text-[#F43F5E]">
                        <Heart className="w-4 h-4 fill-current" />
                      </button>
                      <button type="button" onClick={() => openSaveToPlaylist(t)} className="p-2 text-[#A1A1AA] hover:text-white">
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            ) : libraryFilter === 'albums' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {libraryAlbums.length === 0 ? (
                  <p className="col-span-full text-[14px] text-[#A1A1AA] py-8">Save songs or browse music to see albums here.</p>
                ) : (
                  libraryAlbums.map((alb) => (
                    <button
                      key={alb.key}
                      type="button"
                      onClick={() => alb.tracks[0] && onPlayTrack(alb.tracks[0], alb.tracks, alb.name)}
                      className="p-3 rounded-2xl bg-[#141418] border border-white/[0.08] text-left group hover:bg-white/[0.06]"
                    >
                      <div className="relative aspect-square rounded-[10px] overflow-hidden bg-white/5">
                        <img src={proxiedArt(alb.artwork)} alt={alb.name} referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        <span className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                          <Play className="w-4 h-4 fill-white ml-0.5" />
                        </span>
                      </div>
                      <div className="mt-2.5 text-[14px] font-bold truncate">{alb.name}</div>
                      <div className="text-[12px] text-[#A1A1AA] truncate">{alb.artist}</div>
                    </button>
                  ))
                )}
              </div>
            ) : libraryFilter === 'artists' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {libraryArtists.length === 0 ? (
                  <p className="col-span-full text-[14px] text-[#A1A1AA] py-8">Artists from your liked songs and playlists will appear here.</p>
                ) : (
                  libraryArtists.map((ar) => (
                    <button
                      key={ar.name}
                      type="button"
                      onClick={() => openArtist({ name: ar.name })}
                      className="p-4 rounded-2xl bg-[#141418] border border-white/[0.08] text-center hover:bg-white/[0.06]"
                    >
                      <div className="w-24 h-24 mx-auto rounded-full overflow-hidden bg-white/10">
                        {ar.artwork ? (
                          <img src={proxiedArt(ar.artwork)} alt={ar.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-2xl font-extrabold">{ar.name[0]}</div>
                        )}
                      </div>
                      <div className="mt-3 text-[14px] font-bold truncate">{ar.name}</div>
                      <div className="text-[11px] text-[#A1A1AA] truncate">{ar.tracks.length} tracks</div>
                    </button>
                  ))
                )}
              </div>
            ) : libraryFilter === 'downloaded' ? (
              <div className="space-y-2">
                {cachedTrackIds.length === 0 ? (
                  <p className="text-[14px] text-[#A1A1AA] py-8">Use the ... menu on any track to mark it Cached / Offline Ready.</p>
                ) : (
                  [...likedTracks, ...catalogTracks, ...quickPicks]
                    .filter((t, idx, arr) => cachedTrackIds.includes(t.id) && arr.findIndex((x) => x.id === t.id) === idx)
                    .map((t) => (
                      <div key={t.id} className="flex items-center gap-3 p-2 rounded-[10px] hover:bg-white/[0.06]">
                        <button type="button" onClick={() => onPlayTrack(t, undefined, 'Cached')} className="w-11 h-11 rounded-[8px] overflow-hidden shrink-0">
                          <img src={proxiedArt(t.artwork)} alt={t.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="text-[14px] font-semibold truncate">{t.title}</div>
                          <div className="text-[12px] text-[#A1A1AA] truncate">{t.artist}</div>
                        </div>
                        <Download className="w-4 h-4 text-[var(--eclipze-accent,#8B5CF6)]" />
                      </div>
                    ))
                )}
              </div>
            ) : (
              /* Playlists Grid with Pinned Badge (up to 4) */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setLibraryFilter('liked')}
                  className="p-4 rounded-2xl bg-gradient-to-br from-[var(--eclipze-accent,#8B5CF6)]/30 to-[#F43F5E]/20 border border-white/[0.1] flex items-center gap-4 text-left hover:border-[var(--eclipze-accent,#8B5CF6)]/60"
                >
                  <div className="w-14 h-14 rounded-[12px] bg-gradient-to-br from-[var(--eclipze-accent,#8B5CF6)] to-[#F43F5E] flex items-center justify-center shrink-0">
                    <Heart className="w-6 h-6 text-white fill-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[16px] font-bold">Liked Songs</div>
                    <div className="text-[12px] text-[#A1A1AA] tabular-nums">{likedTracks.length} songs</div>
                  </div>
                </button>

                {sortedLibraryPlaylists.map((pl) => (
                  <div
                    key={pl.id}
                    className="p-4 rounded-2xl bg-[#141418] border border-white/[0.08] flex items-center gap-3.5 hover:border-white/20"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPlaylistId(pl.id)}
                      className="flex-1 min-w-0 flex items-center gap-3.5 text-left"
                    >
                      <div className="w-14 h-14 rounded-[10px] overflow-hidden bg-white/[0.06] shrink-0 grid grid-cols-2">
                        {[0, 1, 2, 3].map((slot) =>
                          pl.tracks[slot]?.artwork ? (
                            <img
                              key={slot}
                              src={proxiedArt(pl.tracks[slot].artwork)}
                              alt={pl.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover aspect-square"
                            />
                          ) : (
                            <div key={slot} className="bg-white/[0.04]" />
                          )
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-bold truncate flex items-center gap-1.5">
                          {pl.pinned && <Pin className="w-3.5 h-3.5 text-[var(--eclipze-accent,#8B5CF6)] shrink-0" />}
                          <span className="truncate">{pl.name}</span>
                        </div>
                        <div className="text-[12px] text-[#A1A1AA] truncate tabular-nums">
                          {pl.creator || 'You'} · {pl.tracks.length} tracks
                        </div>
                      </div>
                    </button>

                    {onTogglePinPlaylist && (
                      <button
                        type="button"
                        onClick={() => onTogglePinPlaylist(pl.id)}
                        className={`p-2 rounded-full hover:bg-white/10 ${pl.pinned ? 'text-[var(--eclipze-accent,#8B5CF6)]' : 'text-[#A1A1AA]'}`}
                        title={pl.pinned ? 'Unpin playlist' : 'Pin playlist (max 4)'}
                      >
                        <Pin className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== 5. RADIO TAB (ZERO AI) ==================== */}
        {activeTab === 'radio' && (
          <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-6 space-y-6">
            <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-[var(--eclipze-accent,#8B5CF6)]/25 via-[#141418] to-[#F43F5E]/20 border border-white/[0.1] space-y-4">
              <div className="flex items-center gap-3">
                <EclipzeMusicEmblem size={44} />
                <div>
                  <div className="text-[12px] font-semibold text-[#C4B5FD]">Live Personalized Stream</div>
                  <h1 className="text-[26px] font-extrabold">Eclipze Radio — {radioMood}</h1>
                </div>
              </div>
              <p className="text-[14px] text-[#D4D4D8] max-w-xl">
                Continuous radio blending your liked tracks, recent plays, favorite genres, and fresh discoveries. Tap a vibe control below to steer the next tracks.
              </p>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => startRadioStream(currentTrack || personalizedQuickPicks[0], 'Refreshed Mix')}
                  className="h-10 px-5 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] hover:bg-[#7C3AED] text-white text-[13px] font-bold inline-flex items-center gap-2"
                >
                  <Play className="w-4 h-4 fill-white" />
                  Start Radio
                </button>
                {[
                  { label: 'Switch Vibe', query: 'electronic indie chill' },
                  { label: 'More Upbeat', query: 'upbeat dance pop workout' },
                  { label: 'Deep Cuts', query: 'alternative synthwave acoustic' },
                  { label: 'Throwbacks', query: 'classic rock 2010s hits' },
                ].map((pill) => (
                  <button
                    key={pill.label}
                    type="button"
                    onClick={async () => {
                      setRadioMood(pill.label);
                      try {
                        const r = await fetch(`/api/music-proxy/search?q=${encodeURIComponent(pill.query)}`);
                        const d = await r.json();
                        if (Array.isArray(d.tracks) && d.tracks[0]) {
                          const ranked = rankTracksForTaste(d.tracks.filter(isMusicTrackValid), tasteState, likedIdSet, hiddenIdSet);
                          setRadioTracks(ranked);
                          onPlayTrack(ranked[0], ranked, `Eclipze Radio · ${pill.label}`);
                          showToast(`Radio tuned to ${pill.label}`);
                        }
                      } catch {}
                    }}
                    className="h-10 px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-[13px] font-semibold"
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            {displayedRadioList.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-extrabold">Up Next in Radio</h2>
                  <span className="text-[12px] text-[#A1A1AA]">Ranked from your listening taste</span>
                </div>
                <div className="space-y-1">
                  {displayedRadioList.map((track) => (
                    <div key={track.id} className="group flex items-center gap-3 p-2 rounded-[10px] hover:bg-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, displayedRadioList, `Eclipze Radio · ${radioMood}`)}
                        className="w-11 h-11 rounded-[8px] overflow-hidden bg-[#141418] shrink-0"
                      >
                        <img src={proxiedArt(track.artwork)} alt={track.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                      </button>
                      <div className="flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track, displayedRadioList, `Eclipze Radio · ${radioMood}`)}
                          className="text-left block w-full"
                        >
                          <div className="text-[14px] font-semibold truncate">{track.title}</div>
                        </button>
                        <div className="text-[12px] text-[#A1A1AA] truncate">{track.artist} · {track.genre || 'Mix'}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleMarkNotInterested(track)}
                        className="p-2 text-[#A1A1AA] hover:text-rose-400"
                        title="Not interested"
                      >
                        <ThumbsDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openSaveToPlaylist(track)}
                        className="p-2 text-[#A1A1AA] hover:text-white"
                        title="Save to playlist"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* Mobile 64px Bottom Navigation Bar (5 Tabs) */}
      <nav className="md:hidden fixed bottom-[66px] left-0 right-0 z-30 h-16 bg-[#09090B]/95 backdrop-blur-xl border-t border-white/[0.08] grid grid-cols-5 items-center">
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'samples', label: 'Samples', icon: Flame },
          { id: 'search', label: 'Search', icon: Search },
          { id: 'library', label: 'Library', icon: Library },
          { id: 'radio', label: 'Radio', icon: Radio },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id as typeof activeTab);
                setArtistView(null);
              }}
              className={`flex flex-col items-center justify-center gap-1 h-full text-[11px] font-semibold ${
                active ? 'text-[var(--eclipze-accent,#8B5CF6)]' : 'text-[#A1A1AA]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ==================== FULL-SCREEN NOW PLAYING SHEET ==================== */}
      {nowPlayingOpen && currentTrack && (
        <div className="fixed inset-0 z-50 bg-[#09090B] text-[#FAFAFA] flex flex-col overflow-hidden">
          <div
            className="pointer-events-none fixed inset-0 opacity-30"
            style={{ background: `radial-gradient(circle at 50% 25%, ${glowAccent}, transparent 68%)` }}
          />

          {/* Top Bar: Minimize + Active Source Context + Song|Video Toggle + Menu */}
          <div className="relative z-10 h-16 px-4 flex items-center justify-between gap-2 border-b border-white/[0.06]">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setNowPlayingOpen(false)}
                className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
                title="Minimize Now Playing"
              >
                <ChevronDown className="w-6 h-6" />
              </button>
              <div className="hidden sm:block min-w-0">
                <div className="text-[11px] text-[#A1A1AA]">Playing from</div>
                <div className="text-[13px] font-bold truncate max-w-[200px]">{sourceContext}</div>
              </div>
            </div>

            <div className="inline-flex p-1 rounded-full bg-[#141418] border border-white/[0.1] shrink-0">
              <button
                type="button"
                onClick={() => handleToggleSongVideoMode('song')}
                className={`px-4 py-1.5 rounded-full text-[13px] font-bold transition-colors ${
                  npMediaMode === 'song' ? 'bg-[var(--eclipze-accent,#8B5CF6)] text-white' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                Song
              </button>
              <button
                type="button"
                onClick={() => handleToggleSongVideoMode('video')}
                disabled={!currentTrack.videoId}
                className={`px-4 py-1.5 rounded-full text-[13px] font-bold transition-colors disabled:opacity-35 ${
                  npMediaMode === 'video' ? 'bg-[var(--eclipze-accent,#8B5CF6)] text-white' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                Video
              </button>
            </div>

            <button
              type="button"
              onClick={() => setContextTrack(currentTrack)}
              className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0"
              title="More options"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
          </div>

          {/* Main Grid: Artwork/Video + Controls (Left) | Up Next / Lyrics / Related (Right) */}
          <div className="relative z-10 flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-6xl w-full mx-auto p-4 sm:p-8 items-center">
            <div className="flex flex-col items-center space-y-5 w-full max-w-md mx-auto">
              {npMediaMode === 'video' && currentTrack.videoId ? (
                <div className="w-full aspect-video rounded-[14px] overflow-hidden bg-black border border-white/[0.12] shadow-2xl">
                  <iframe
                    key={`${currentTrack.videoId}-${videoStartAnchorRef.current}`}
                    src={`/api/yt-proxy/player/${encodeURIComponent(currentTrack.videoId)}?autoplay=${isPlaying ? 1 : 0}&short=0&start=${videoStartAnchorRef.current}`}
                    title={currentTrack.title}
                    allow="autoplay; encrypted-media; fullscreen"
                    allowFullScreen
                    className="w-full h-full border-0 block"
                  />
                </div>
              ) : (
                <div className="w-full max-w-[340px] aspect-square rounded-[16px] overflow-hidden bg-[#141418] border border-white/[0.12] shadow-2xl">
                  {currentTrack.artwork ? (
                    <img
                      src={proxiedArt(currentTrack.artwork)}
                      alt={currentTrack.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover aspect-square"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Disc3 className="w-20 h-20 text-[var(--eclipze-accent,#8B5CF6)]" />
                    </div>
                  )}
                </div>
              )}

              {/* Title & Actions */}
              <div className="w-full flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[22px] font-extrabold truncate">{currentTrack.title}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setNowPlayingOpen(false);
                      openArtist({ name: currentTrack.artist });
                    }}
                    className="text-[14px] text-[#A1A1AA] hover:text-white truncate block"
                  >
                    {currentTrack.artist}
                  </button>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleLike(currentTrack)}
                    className={`w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center ${
                      likedIdSet.has(currentTrack.id) ? 'text-[#F43F5E]' : 'text-[#A1A1AA]'
                    }`}
                  >
                    <Heart className={`w-5 h-5 ${likedIdSet.has(currentTrack.id) ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openSaveToPlaylist(currentTrack)}
                    className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-[#A1A1AA] hover:text-white"
                    title="Save to playlist"
                  >
                    <ListPlus className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Scrubber + Elapsed & Clickable Remaining/Total Toggle */}
              <div className="w-full space-y-1">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, durationSec)}
                  value={Math.min(progressSec, Math.max(1, durationSec))}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  className="w-full accent-[var(--eclipze-accent,#8B5CF6)] h-1.5 cursor-pointer"
                />
                <div className="flex justify-between text-[12px] text-[#A1A1AA] tabular-nums">
                  <span>{fmt(progressSec)}</span>
                  <button
                    type="button"
                    onClick={() => setShowRemainingTime((v) => !v)}
                    className="hover:text-white tabular-nums"
                    title="Toggle remaining / total duration"
                  >
                    {showRemainingTime ? fmtRemaining(progressSec, durationSec) : currentTrack.duration || fmt(durationSec)}
                  </button>
                </div>
              </div>

              {/* Primary Playback Controls (3-State Shuffle/Smart Shuffle, Prev, Play, Next, Repeat) */}
              <div className="w-full flex items-center justify-between px-4">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  title={
                    shuffleMode === 'smart'
                      ? 'Smart Shuffle (taste-matched)'
                      : shuffleMode === 'shuffle'
                      ? 'Shuffle On'
                      : 'Shuffle Off'
                  }
                  className={`relative p-2 flex items-center gap-1 ${
                    shuffleMode !== 'off' ? 'text-[var(--eclipze-accent,#8B5CF6)]' : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  <Shuffle className="w-5 h-5" />
                  {shuffleMode === 'smart' && (
                    <span className="text-[10px] font-bold text-[#EC4899]">Smart</span>
                  )}
                </button>
                <button type="button" onClick={onPrev} className="p-2 text-white hover:scale-110 transition-transform">
                  <SkipBack className="w-7 h-7 fill-white" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="w-16 h-16 rounded-full bg-white text-[#09090B] flex items-center justify-center shadow-xl hover:scale-105 transition-transform"
                >
                  {isPlaying ? <Pause className="w-7 h-7 fill-[#09090B]" /> : <Play className="w-7 h-7 fill-[#09090B] ml-1" />}
                </button>
                <button type="button" onClick={onNext} className="p-2 text-white hover:scale-110 transition-transform">
                  <SkipForward className="w-7 h-7 fill-white" />
                </button>
                <button
                  type="button"
                  onClick={onCycleRepeat}
                  className={`p-2 ${repeatMode !== 'off' ? 'text-[var(--eclipze-accent,#8B5CF6)]' : 'text-[#A1A1AA] hover:text-white'}`}
                >
                  {repeatMode === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Right Pane: Up Next / Synced Lyrics / Related */}
            <div className="w-full h-[460px] rounded-2xl bg-[#141418]/90 border border-white/[0.08] flex flex-col overflow-hidden">
              <div className="grid grid-cols-3 border-b border-white/[0.08]">
                {(
                  [
                    { id: 'upnext', label: 'Up Next' },
                    { id: 'lyrics', label: 'Lyrics' },
                    { id: 'related', label: 'Related' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setNpSubTab(t.id)}
                    className={`h-12 text-[13px] font-bold border-b-2 transition-colors ${
                      npSubTab === t.id ? 'border-[var(--eclipze-accent,#8B5CF6)] text-white' : 'border-transparent text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-3">
                {npSubTab === 'upnext' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1 pb-1 text-[12px] text-[#A1A1AA]">
                      <span className="tabular-nums">Queue ({queue.length})</span>
                      <div className="flex gap-2.5">
                        {queue.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const name = `Queue Mix ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
                              onCreatePlaylist(name, queue[0], { tracks: queue });
                              showToast(`Saved queue as "${name}"`);
                            }}
                            className="text-[#C4B5FD] hover:underline"
                          >
                            Save as playlist
                          </button>
                        )}
                        {onSetQueue && queue.length > 0 && (
                          <button type="button" onClick={() => onSetQueue([])} className="hover:text-rose-400">
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quick Vibe Steering inside Up Next */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0 mr-1" />
                      {(['Refreshed', 'Upbeat', 'Deep Cuts', 'Chill'] as const).map((vibe) => (
                        <button
                          key={vibe}
                          type="button"
                          onClick={() => startRadioStream(currentTrack, vibe)}
                          className="px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold whitespace-nowrap shrink-0"
                        >
                          {vibe}
                        </button>
                      ))}
                    </div>

                    {queue.map((qt, idx) => (
                      <div
                        key={`${qt.id}-${idx}`}
                        draggable={Boolean(onSetQueue)}
                        onDragStart={() => setDragQueueIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragQueueIdx === null || dragQueueIdx === idx || !onSetQueue) return;
                          const copy = [...queue];
                          const [moved] = copy.splice(dragQueueIdx, 1);
                          copy.splice(idx, 0, moved);
                          onSetQueue(copy);
                          setDragQueueIdx(null);
                        }}
                        className={`flex items-center gap-2.5 p-2 rounded-xl ${
                          qt.id === currentTrack.id ? 'bg-[var(--eclipze-accent,#8B5CF6)]/20 border border-[var(--eclipze-accent,#8B5CF6)]/40' : 'hover:bg-white/[0.06]'
                        }`}
                      >
                        <GripVertical className="w-4 h-4 text-[#A1A1AA] cursor-grab shrink-0" />
                        <button
                          type="button"
                          onClick={() => onPlayTrack(qt, queue)}
                          className="w-10 h-10 rounded-[6px] overflow-hidden shrink-0"
                        >
                          <img src={proxiedArt(qt.artwork)} alt={qt.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] font-semibold truncate">{qt.title}</div>
                          <div className="text-[11px] text-[#A1A1AA] truncate">{qt.artist}</div>
                        </div>
                        <span className="text-[11px] text-[#A1A1AA] tabular-nums">{qt.duration}</span>
                      </div>
                    ))}
                  </div>
                )}

                {npSubTab === 'lyrics' && (
                  <div className="p-2 space-y-2.5">
                    {lyricsLoading ? (
                      <div className="py-12 text-center text-[13px] text-[#A1A1AA]">Fetching synced lyrics...</div>
                    ) : lyricsSynced.length > 0 ? (
                      lyricsSynced.map((line, idx) => {
                        const isLineActive = idx === activeLyricIdx;
                        return (
                          <button
                            key={`${line.timeSec}-${idx}`}
                            ref={isLineActive ? activeLyricRef : undefined}
                            type="button"
                            onClick={() => onSeek(line.timeSec)}
                            className={`w-full text-left px-3 py-1.5 rounded-xl transition-all text-[17px] font-bold leading-snug ${
                              isLineActive
                                ? 'text-white bg-[var(--eclipze-accent,#8B5CF6)]/25 scale-[1.01]'
                                : idx < activeLyricIdx
                                ? 'text-[#71717A] hover:text-white'
                                : 'text-[#A1A1AA] hover:text-white'
                            }`}
                          >
                            {line.text}
                          </button>
                        );
                      })
                    ) : (
                      <pre className="whitespace-pre-wrap font-music text-[15px] leading-relaxed text-[#E4E4E7]">
                        {lyricsPlain || 'Lyrics unavailable for this track.'}
                      </pre>
                    )}
                  </div>
                )}

                {npSubTab === 'related' && (
                  <div className="space-y-1.5">
                    {relatedTracks.map((rel) => (
                      <div key={rel.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.06]">
                        <button
                          type="button"
                          onClick={() => onPlayTrack(rel, relatedTracks, `Related to ${currentTrack.title}`)}
                          className="w-10 h-10 rounded-[6px] overflow-hidden shrink-0"
                        >
                          <img src={proxiedArt(rel.artwork)} alt={rel.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                        </button>
                        <div className="flex-1 min-w-0">
                          <button
                            type="button"
                            onClick={() => onPlayTrack(rel, relatedTracks, `Related to ${currentTrack.title}`)}
                            className="text-left block w-full"
                          >
                            <div className="text-[13px] font-semibold truncate">{rel.title}</div>
                          </button>
                          <div className="text-[11px] text-[#A1A1AA] truncate">{rel.artist}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleMarkNotInterested(rel)}
                          className="p-1.5 text-[#A1A1AA] hover:text-rose-400"
                          title="Not interested"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => openSaveToPlaylist(rel)} className="p-1.5 text-[#A1A1AA] hover:text-white">
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SAVE TO PLAYLIST BOTTOM SHEET / MODAL ==================== */}
      {saveSheetTrack && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#141418] border border-white/[0.12] overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-[16px] font-extrabold">Save to playlist</h3>
                <div className="text-[12px] text-[#A1A1AA] truncate">{saveSheetTrack.title} · {saveSheetTrack.artist}</div>
              </div>
              <button type="button" onClick={() => setSaveSheetTrack(null)} className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="flex gap-2">
                <input
                  value={savePlaylistSearch}
                  onChange={(e) => setSavePlaylistSearch(e.target.value)}
                  placeholder="Find playlist..."
                  className="flex-1 h-9 px-3 rounded-xl bg-[#09090B] border border-white/[0.1] text-[13px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setNewPlOpen(true)}
                  className="h-9 px-3 rounded-xl bg-[var(--eclipze-accent,#8B5CF6)] text-white text-[12px] font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  New
                </button>
              </div>

              {duplicatePrompt && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-between gap-2 text-[12px]">
                  <span>Already in playlist.</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSaveSelectedIds((p) => [...p, duplicatePrompt.playlistId]);
                        onAddToPlaylist(duplicatePrompt.playlistId, duplicatePrompt.track);
                        setDuplicatePrompt(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 text-black font-bold"
                    >
                      Add anyway
                    </button>
                    <button
                      type="button"
                      onClick={() => setDuplicatePrompt(null)}
                      className="px-2.5 py-1 rounded-lg bg-white/10"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              )}

              <div className="max-h-64 overflow-y-auto space-y-1.5">
                {playlists
                  .filter((p) => p.name.toLowerCase().includes(savePlaylistSearch.toLowerCase()))
                  .map((pl) => {
                    const checked = saveSelectedIds.includes(pl.id);
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => toggleSavePlaylistCheck(pl)}
                        className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.06] text-left"
                      >
                        <div className="w-11 h-11 rounded-[8px] overflow-hidden bg-white/[0.06] grid grid-cols-2 shrink-0">
                          {[0, 1, 2, 3].map((slot) =>
                            pl.tracks[slot]?.artwork ? (
                              <img key={slot} src={proxiedArt(pl.tracks[slot].artwork)} alt={pl.name} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
                            ) : (
                              <div key={slot} className="bg-white/[0.04]" />
                            )
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[14px] font-semibold truncate">{pl.name}</div>
                          <div className="text-[11px] text-[#A1A1AA] tabular-nums">{pl.tracks.length} songs</div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                            checked ? 'bg-[var(--eclipze-accent,#8B5CF6)] border-[var(--eclipze-accent,#8B5CF6)] text-white' : 'border-white/30'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}
              </div>

              <button
                type="button"
                onClick={() => setSaveSheetTrack(null)}
                className="w-full h-10 rounded-full bg-white text-[#09090B] text-[14px] font-bold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CREATE PLAYLIST MODAL ==================== */}
      {newPlOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPlName.trim()) return;
              onCreatePlaylist(newPlName.trim(), saveSheetTrack || undefined, { isPublic: newPlPublic, creator: 'You' });
              setNewPlName('');
              setNewPlOpen(false);
            }}
            className="w-full max-w-sm rounded-2xl bg-[#141418] border border-white/[0.12] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-extrabold">New Playlist</h3>
              <button type="button" onClick={() => setNewPlOpen(false)} className="text-[#A1A1AA] hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              value={newPlName}
              onChange={(e) => setNewPlName(e.target.value)}
              placeholder="Playlist title"
              autoFocus
              className="w-full h-11 px-3.5 rounded-xl bg-[#09090B] border border-white/[0.12] text-[14px] outline-none focus:border-[var(--eclipze-accent,#8B5CF6)]"
            />
            <button
              type="button"
              onClick={() => setNewPlPublic((p) => !p)}
              className="w-full h-10 px-3.5 rounded-xl bg-white/[0.06] flex items-center justify-between text-[13px]"
            >
              <span className="inline-flex items-center gap-2">
                {newPlPublic ? <Globe className="w-4 h-4 text-[var(--eclipze-accent,#8B5CF6)]" /> : <Lock className="w-4 h-4 text-[#A1A1AA]" />}
                {newPlPublic ? 'Public playlist' : 'Private playlist'}
              </span>
              <span className="text-[11px] text-[#A1A1AA]">Tap to toggle</span>
            </button>
            <button type="submit" className="w-full h-10 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white text-[14px] font-bold">
              Create
            </button>
          </form>
        </div>
      )}

      {/* ==================== TRACK CONTEXT MENU (...) ==================== */}
      {contextTrack && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setContextTrack(null)}>
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#141418] border border-white/[0.12] p-4 space-y-1 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 pb-3 mb-2 border-b border-white/[0.08]">
              <img src={proxiedArt(contextTrack.artwork)} alt={contextTrack.title} referrerPolicy="no-referrer" className="w-11 h-11 rounded-[8px] object-cover aspect-square" />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-bold truncate">{contextTrack.title}</div>
                <div className="text-[12px] text-[#A1A1AA] truncate">{contextTrack.artist}</div>
              </div>
            </div>
            {[
              {
                label: 'Play Next',
                icon: SkipForward,
                action: () => {
                  if (onSetQueue) onSetQueue([contextTrack, ...queue.filter((t) => t.id !== contextTrack.id)]);
                  showToast('Added to Play Next');
                },
              },
              {
                label: 'Add to Queue',
                icon: ListMusic,
                action: () => {
                  if (onSetQueue) onSetQueue([...queue.filter((t) => t.id !== contextTrack.id), contextTrack]);
                  showToast('Added to Queue');
                },
              },
              { label: 'Save to Playlist', icon: ListPlus, action: () => openSaveToPlaylist(contextTrack) },
              {
                label: cachedTrackIds.includes(contextTrack.id) ? 'Remove Cached Copy' : 'Download / Cache Offline',
                icon: Download,
                action: () => {
                  setCachedTrackIds((p) =>
                    p.includes(contextTrack.id) ? p.filter((x) => x !== contextTrack.id) : [...p, contextTrack.id]
                  );
                  showToast('Updated offline cache');
                },
              },
              { label: 'Go to Artist', icon: User, action: () => openArtist({ name: contextTrack.artist }) },
              { label: 'Start Song Radio', icon: Radio, action: () => startRadioStream(contextTrack, contextTrack.title) },
              { label: 'Song Credits', icon: Info, action: () => setCreditsTrack(contextTrack) },
              {
                label: 'Not Interested',
                icon: ThumbsDown,
                action: () => handleMarkNotInterested(contextTrack),
              },
              {
                label: 'Hide Song',
                icon: EyeOff,
                action: () => {
                  setHiddenTrackIds((p) => [...p, contextTrack.id]);
                  showToast(`Hid "${contextTrack.title}"`, () => setHiddenTrackIds((p) => p.filter((x) => x !== contextTrack.id)));
                },
              },
              { label: 'Share', icon: Share2, action: () => onShareTrack(contextTrack) },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    item.action();
                    setContextTrack(null);
                  }}
                  className="w-full h-10 px-3 rounded-xl hover:bg-white/[0.08] flex items-center gap-3 text-[13px] font-medium text-left"
                >
                  <Icon className="w-4 h-4 text-[#A1A1AA]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== SONG CREDITS MODAL ==================== */}
      {creditsTrack && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#141418] border border-white/[0.12] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-extrabold">Song Credits</h3>
              <button type="button" onClick={() => setCreditsTrack(null)} className="text-[#A1A1AA] hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-[13px]">
              <div><span className="text-[#A1A1AA]">Title:</span> {creditsTrack.title}</div>
              <div><span className="text-[#A1A1AA]">Performed by:</span> {creditsTrack.artist}</div>
              {creditsTrack.album && <div><span className="text-[#A1A1AA]">Album:</span> {creditsTrack.album}</div>}
              <div><span className="text-[#A1A1AA]">Writers:</span> {creditsTrack.writers?.join(', ') || creditsTrack.artist}</div>
              <div><span className="text-[#A1A1AA]">Producers:</span> {creditsTrack.producers?.join(', ') || 'Eclipze Studio Mix'}</div>
              <div className="flex gap-4 pt-1 tabular-nums">
                <span><strong className="text-[var(--eclipze-accent,#8B5CF6)]">{creditsTrack.bpm || 118}</strong> BPM</span>
                <span>Key: <strong className="text-[#F43F5E]">{creditsTrack.musicalKey || 'A min'}</strong></span>
                <span>Year: <strong>{creditsTrack.releaseYear || '2024'}</strong></span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast w/ Optional Undo */}
      {musicToast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[#141418] border border-white/15 text-white text-[13px] font-semibold shadow-2xl flex items-center gap-3">
          <span>{musicToast.msg}</span>
          {musicToast.undo && (
            <button
              type="button"
              onClick={() => {
                musicToast.undo?.();
                setMusicToast(null);
              }}
              className="text-[var(--eclipze-accent,#8B5CF6)] font-bold hover:underline"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// ---------------- Persistent Global Obsidian Glass Mini-Player (Reliable Proxied Audio + Fallback) ----------------
export const PersistentMusicBar: React.FC<{
  track: MusicTrack | null;
  isPlaying: boolean;
  shuffle: boolean;
  shuffleMode?: 'off' | 'shuffle' | 'smart';
  sourceContext?: string;
  repeatMode: 'off' | 'all' | 'one';
  volume: number;
  muted: boolean;
  tabMuted?: boolean;
  suppressAudio?: boolean;
  seekSignal?: number;
  progressSec: number;
  durationSec: number;
  isLiked: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onSeek: (sec: number) => void;
  onDurationDetected?: (sec: number) => void;
  onSyncProgress?: (sec: number) => void;
  onAutoEnded?: () => void;
  onToggleLike: () => void;
  onOpenMusic: () => void;
  onClose?: () => void;
}> = ({
  track,
  isPlaying,
  shuffle,
  shuffleMode = shuffle ? 'shuffle' : 'off',
  repeatMode,
  volume,
  muted,
  tabMuted = false,
  suppressAudio = false,
  seekSignal = 0,
  progressSec,
  durationSec,
  isLiked,
  onTogglePlay,
  onNext,
  onPrev,
  onToggleShuffle,
  onCycleRepeat,
  onVolumeChange,
  onToggleMute,
  onSeek,
  onDurationDetected,
  onSyncProgress,
  onAutoEnded,
  onToggleLike,
  onOpenMusic,
  onClose,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytPlayerRef = useRef<HTMLIFrameElement | null>(null);
  const swipeStartXRef = useRef<number | null>(null);
  const [fallbackYtTrackId, setFallbackYtTrackId] = useState<string | null>(null);
  const [allowPreviewFallbackId, setAllowPreviewFallbackId] = useState<string | null>(null);
  const [audioErroredTrackId, setAudioErroredTrackId] = useState<string | null>(null);
  const [resolvedVideoId, setResolvedVideoId] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [showRemaining, setShowRemaining] = useState(false);
  const [showBarLyrics, setShowBarLyrics] = useState(false);
  const [barLyricsPlain, setBarLyricsPlain] = useState<string | null>(null);
  const [barLyricsSynced, setBarLyricsSynced] = useState<Array<{ timeSec: number; text: string }>>([]);
  const [barLyricsLoading, setBarLyricsLoading] = useState(false);

  const effectiveVideoId = track?.videoId || resolvedVideoId || undefined;
  const effectiveMuted = muted || tabMuted;
  const shouldUseYtFallback = Boolean(effectiveVideoId && fallbackYtTrackId === track?.id);

  // Dynamically resolve full YouTube Music videoId when a catalog track lacks videoId so it NEVER caps at 30s
  useEffect(() => {
    setResolvedVideoId(null);
    setFallbackYtTrackId(null);
    setAllowPreviewFallbackId(null);
    setAudioErroredTrackId(null);
    setAutoplayBlocked(false);
    if (!track || track.videoId) return;
    let cancelled = false;
    const params = new URLSearchParams();
    if (track.title) params.set('title', track.title);
    if (track.artist) params.set('artist', track.artist);
    fetch(`/api/music-proxy/resolve-track?${params.toString()}`)
      .then((r) => r.json())
      .then((d: { videoId?: string | null; durationSec?: number | null }) => {
        if (cancelled) return;
        if (d.videoId) setResolvedVideoId(d.videoId);
        if (d.durationSec && d.durationSec > 35) onDurationDetected?.(d.durationSec);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [track?.id, track?.videoId, track?.title, track?.artist]);

  // If <audio> errored before videoId finished resolving, immediately switch to YT fallback once videoId arrives
  useEffect(() => {
    if (track && audioErroredTrackId === track.id && effectiveVideoId) {
      setFallbackYtTrackId(track.id);
    }
  }, [track?.id, audioErroredTrackId, effectiveVideoId]);

  // Fetch synced lyrics whenever user opens the bar lyrics popup or changes track while open
  useEffect(() => {
    if (!showBarLyrics || !track) return;
    let cancelled = false;
    setBarLyricsLoading(true);
    setBarLyricsPlain(null);
    setBarLyricsSynced([]);
    fetch(`/api/music-proxy/lyrics?artist=${encodeURIComponent(track.artist)}&title=${encodeURIComponent(track.title)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setBarLyricsPlain(data.lyrics || data.message || null);
        setBarLyricsSynced(Array.isArray(data.synced) ? data.synced : []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setBarLyricsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showBarLyrics, track?.id, track?.artist, track?.title]);

  const audioStreamUrl = useMemo(() => {
    if (!track) return '';
    const p = new URLSearchParams();
    if (effectiveVideoId) p.set('videoId', effectiveVideoId);
    if (track.previewUrl) p.set('previewUrl', track.previewUrl);
    if (track.title) p.set('title', track.title);
    if (track.artist) p.set('artist', track.artist);
    // Avoid 30s clips on primary attempt, but allow previewUrl fallback if full-length sources fail
    if (allowPreviewFallbackId !== track.id) {
      p.set('noPreview', '1');
    }
    return `/api/music-proxy/stream?${p.toString()}`;
  }, [track?.id, effectiveVideoId, track?.previewUrl, track?.title, track?.artist, allowPreviewFallbackId]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = effectiveMuted ? 0 : volume;
    audio.muted = effectiveMuted;
  }, [volume, effectiveMuted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !track || shouldUseYtFallback) return;
    if (isPlaying && !suppressAudio) {
      audio
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch((err) => {
          if (err && err.name === 'NotAllowedError') {
            setAutoplayBlocked(true);
          }
        });
    } else {
      audio.pause();
    }
  }, [isPlaying, suppressAudio, track?.id, shouldUseYtFallback, audioStreamUrl]);

  // Listen to progress ticks from the hidden YouTube audio player when in fallback mode
  useEffect(() => {
    if (!shouldUseYtFallback || !effectiveVideoId) return;
    const onMsg = (evt: MessageEvent) => {
      const data = evt.data as { type?: string; id?: string; currentTime?: number; duration?: number; state?: number } | null;
      if (!data || data.type !== 'ECLIPSE_YT_PROGRESS' || data.id !== effectiveVideoId) return;
      if (typeof data.duration === 'number' && data.duration > 5) {
        onDurationDetected?.(Math.floor(data.duration));
      }
      if (typeof data.currentTime === 'number' && isPlaying && !suppressAudio) {
        onSyncProgress?.(Math.floor(data.currentTime));
      }
      if (data.state === 0 && repeatMode !== 'one') {
        if (onAutoEnded) onAutoEnded();
        else onNext();
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [shouldUseYtFallback, effectiveVideoId, isPlaying, suppressAudio, repeatMode]);

  // Sync manual scrubber seek straight into <audio> or YouTube fallback iframe
  const prevSeekSigRef = useRef(seekSignal);
  useEffect(() => {
    if (seekSignal !== prevSeekSigRef.current) {
      prevSeekSigRef.current = seekSignal;
      const audio = audioRef.current;
      if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = Math.max(0, Math.min(audio.duration - 0.25, progressSec));
      }
      if (shouldUseYtFallback && effectiveVideoId && ytPlayerRef.current?.contentWindow) {
        try {
          ytPlayerRef.current.contentWindow.postMessage(
            { type: 'ECLIPSE_YT_CMD', id: effectiveVideoId, cmd: 'seek', time: progressSec },
            '*'
          );
        } catch {}
      }
    }
  }, [seekSignal, progressSec, shouldUseYtFallback, effectiveVideoId]);

  // Forward play/pause/mute commands to YT fallback iframe if active
  useEffect(() => {
    if (!shouldUseYtFallback || !effectiveVideoId || !ytPlayerRef.current?.contentWindow) return;
    try {
      ytPlayerRef.current.contentWindow.postMessage(
        { type: 'ECLIPSE_YT_CMD', id: effectiveVideoId, cmd: isPlaying && !suppressAudio ? 'play' : 'pause' },
        '*'
      );
      ytPlayerRef.current.contentWindow.postMessage(
        { type: 'ECLIPSE_YT_CMD', id: effectiveVideoId, cmd: effectiveMuted || volume === 0 ? 'mute' : 'unmute' },
        '*'
      );
    } catch {}
  }, [isPlaying, suppressAudio, effectiveMuted, volume, shouldUseYtFallback, effectiveVideoId]);

  if (!track) return null;

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const fmtRemaining = (cur: number, total: number) => `-${fmt(Math.max(0, total - cur))}`;
  const pct = Math.min(100, (progressSec / Math.max(1, durationSec)) * 100);

  return (
    <div
      onTouchStart={(e) => {
        swipeStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (swipeStartXRef.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? swipeStartXRef.current) - swipeStartXRef.current;
        if (dx < -48) onNext();
        else if (dx > 48) onPrev();
        swipeStartXRef.current = null;
      }}
      className="font-music fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#141418]/95 backdrop-blur-xl border-t border-white/[0.1] px-3 sm:px-5 flex items-center justify-between gap-3 text-white shadow-2xl"
    >
      {/* Top 2px Ambient Accent Edge Progress Line */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/10">
        <div
          className="h-full eclipze-accent-gradient transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Primary Native Proxied Full-Length <audio> Engine */}
      {!shouldUseYtFallback && audioStreamUrl && (
        <audio
          ref={audioRef}
          key={`${track.id}-${audioStreamUrl}`}
          src={audioStreamUrl}
          preload="auto"
          loop={repeatMode === 'one'}
          onLoadedMetadata={(e) => {
            const dur = Math.floor(e.currentTarget.duration || 0);
            if (dur > 2 && Number.isFinite(dur)) {
              if (dur <= 33 && effectiveVideoId) {
                setFallbackYtTrackId(track.id);
                return;
              }
              onDurationDetected?.(dur);
            }
          }}
          onTimeUpdate={(e) => {
            if (isPlaying && !suppressAudio) {
              const cur = Math.floor(e.currentTarget.currentTime || 0);
              onSyncProgress?.(cur);
            }
          }}
          onEnded={() => {
            if (repeatMode === 'one') {
              const audio = audioRef.current;
              if (audio) {
                audio.currentTime = 0;
                audio.play().catch(() => {});
              }
            } else if (onAutoEnded) {
              onAutoEnded();
            } else {
              onNext();
            }
          }}
          onError={() => {
            setAudioErroredTrackId(track.id);
            if (effectiveVideoId) {
              setFallbackYtTrackId(track.id);
            } else if (track.previewUrl && allowPreviewFallbackId !== track.id) {
              setAllowPreviewFallbackId(track.id);
            }
          }}
          className="hidden"
        />
      )}

      {/* Fallback Full-Length YouTube Stream Iframe */}
      {shouldUseYtFallback && effectiveVideoId && isPlaying && !suppressAudio && (
        <iframe
          ref={ytPlayerRef}
          key={`ytfb-${effectiveVideoId}`}
          src={`/api/yt-proxy/player/${encodeURIComponent(effectiveVideoId)}?autoplay=1&loop=${repeatMode === 'one' ? 1 : 0}&muted=${effectiveMuted || volume === 0 ? 1 : 0}&short=0`}
          title={track.title}
          allow="autoplay; encrypted-media"
          className="w-8 h-8 opacity-0 pointer-events-none fixed bottom-0 right-0"
        />
      )}

      {/* Left: Square Artwork + Track Metadata */}
      <div className="flex items-center gap-3 min-w-0 flex-1 md:flex-initial md:w-72 cursor-pointer" onClick={onOpenMusic}>
        <div className="w-11 h-11 rounded-[8px] overflow-hidden bg-white/10 shrink-0">
          {track.artwork ? (
            <img src={proxiedArt(track.artwork)} alt={track.title} referrerPolicy="no-referrer" className="w-full h-full object-cover aspect-square" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <EclipzeMusicEmblem size={44} />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-bold truncate flex items-center gap-1.5">
            <span className="truncate">{track.title}</span>
            {tabMuted && (
              <span className="text-[10px] font-semibold text-amber-300 shrink-0">
                Muted
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#A1A1AA] truncate">{track.artist}</div>
        </div>
        {autoplayBlocked && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              audioRef.current?.play().then(() => setAutoplayBlocked(false)).catch(() => {});
            }}
            className="px-2.5 py-1 rounded-full bg-[var(--eclipze-accent,#8B5CF6)] text-white text-[10px] font-bold shrink-0"
          >
            Tap for Sound
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLike();
          }}
          className={`p-1.5 rounded-lg shrink-0 ${isLiked ? 'text-[#F43F5E]' : 'text-[#A1A1AA] hover:text-white'}`}
        >
          <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Center: Playback Controls & Scrubber */}
      <div className="hidden md:flex flex-1 max-w-xl flex-col items-center gap-1">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleShuffle}
            title={
              shuffleMode === 'smart'
                ? 'Smart Shuffle (taste-matched)'
                : shuffleMode === 'shuffle'
                ? 'Shuffle On'
                : 'Shuffle Off'
            }
            className={`inline-flex items-center gap-1 ${shuffleMode !== 'off' ? 'text-[var(--eclipze-accent,#8B5CF6)]' : 'text-[#A1A1AA] hover:text-white'}`}
          >
            <Shuffle className="w-3.5 h-3.5" />
            {shuffleMode === 'smart' && <span className="text-[9px] font-bold text-[#EC4899]">Smart</span>}
          </button>
          <button type="button" onClick={onPrev} className="text-[#D4D4D8] hover:text-white">
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (autoplayBlocked && audioRef.current) {
                audioRef.current.play().then(() => setAutoplayBlocked(false)).catch(() => {});
                return;
              }
              onTogglePlay();
            }}
            className="w-8 h-8 rounded-full bg-white text-[#09090B] flex items-center justify-center hover:scale-105 transition-transform"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-[#09090B]" /> : <Play className="w-4 h-4 fill-[#09090B] ml-0.5" />}
          </button>
          <button type="button" onClick={onNext} className="text-[#D4D4D8] hover:text-white">
            <SkipForward className="w-4 h-4" />
          </button>
          <button type="button" onClick={onCycleRepeat} className={repeatMode !== 'off' ? 'text-[var(--eclipze-accent,#8B5CF6)]' : 'text-[#A1A1AA] hover:text-white'}>
            {repeatMode === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="w-full flex items-center gap-2 text-[10px] text-[#A1A1AA] tabular-nums">
          <span>{fmt(progressSec)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(1, durationSec)}
            value={Math.min(progressSec, Math.max(1, durationSec))}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="flex-1 accent-[#8B5CF6] h-1 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => setShowRemaining((v) => !v)}
            className="hover:text-white tabular-nums"
          >
            {showRemaining ? fmtRemaining(progressSec, durationSec) : track.duration || fmt(durationSec)}
          </button>
        </div>
      </div>

      {/* Mobile Play/Next Controls + Desktop Volume */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex md:hidden items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className="w-9 h-9 rounded-full bg-white text-[#09090B] flex items-center justify-center"
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-[#09090B]" /> : <Play className="w-4 h-4 fill-[#09090B] ml-0.5" />}
          </button>
          <button type="button" onClick={onNext} className="p-2 text-[#D4D4D8]">
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="hidden md:flex items-center gap-2 w-36 justify-end">
          <button type="button" onClick={onToggleMute} className="text-[#A1A1AA] hover:text-white">
            {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="w-24 accent-[#8B5CF6] h-1 cursor-pointer"
          />
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowBarLyrics((v) => !v);
          }}
          title="Synced Lyrics"
          aria-label="Toggle lyrics"
          className={`px-2.5 h-8 rounded-full text-[11px] font-bold transition-colors shrink-0 ${
            showBarLyrics
              ? 'eclipze-accent-bg text-white'
              : 'bg-white/10 hover:bg-white/20 text-[#D4D4D8] hover:text-white'
          }`}
        >
          Lyrics
        </button>

        {onClose && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            title="Dismiss Music Player"
            aria-label="Close music bar"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#D4D4D8] hover:text-white flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick Synced Lyrics Popover */}
      {showBarLyrics && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-20 right-3 sm:right-6 z-50 w-[min(92vw,360px)] max-h-[60vh] rounded-2xl bg-[#11111a]/95 backdrop-blur-xl border border-white/15 shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{track.title}</div>
              <div className="text-[11px] text-[#A1A1AA] truncate">{track.artist} · Synced Lyrics</div>
            </div>
            <button
              type="button"
              onClick={() => setShowBarLyrics(false)}
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-2 text-sm leading-relaxed">
            {barLyricsLoading ? (
              <div className="py-10 text-center text-xs text-[#A1A1AA]">Fetching synced lyrics...</div>
            ) : barLyricsSynced.length > 0 ? (
              barLyricsSynced.map((line, idx) => {
                const isActive =
                  progressSec >= line.timeSec &&
                  (idx === barLyricsSynced.length - 1 || progressSec < barLyricsSynced[idx + 1].timeSec);
                return (
                  <button
                    key={`${line.timeSec}-${idx}`}
                    type="button"
                    onClick={() => onSeek(Math.floor(line.timeSec))}
                    className={`block w-full text-left transition-all ${
                      isActive ? 'text-white font-bold text-[15px] scale-[1.01]' : 'text-[#A1A1AA]/75 hover:text-white'
                    }`}
                  >
                    {line.text}
                  </button>
                );
              })
            ) : (
              <div className="whitespace-pre-wrap text-xs text-[#D4D4D8] leading-relaxed">
                {barLyricsPlain || 'Lyrics unavailable for this track.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
