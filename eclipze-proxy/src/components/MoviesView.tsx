import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Film,
  Play,
  Search,
  BookmarkPlus,
  BookmarkCheck,
  SunMoon,
  PictureInPicture2,
  Plus,
  X,
  ArrowLeft,
  Server,
  Tv,
  Youtube,
  Share2,
  Sparkles,
  ChevronRight,
  Shield,
  Flame,
  RotateCcw,
} from 'lucide-react';
import { MiniPlayerState, MovieEpisode, MovieItem, MovieWatchRecord } from '../types/proxy';

interface MoviesViewProps {
  onPopToMiniPlayer: (player: MiniPlayerState) => void;
  watchlist?: string[];
  watchedHistory?: MovieWatchRecord[];
  lightsOff?: boolean;
  onLightsOffChange?: (next: boolean) => void;
  onToggleWatchlist?: (id: string) => void;
  onTrackWatch?: (movie: MovieItem) => void;
  onTrackWatchProgress?: (
    movie: MovieItem,
    deltaSeconds: number,
    episodeNum?: number,
    positionSeconds?: number,
    durationSeconds?: number
  ) => void;
  onShareMovie?: (movie: MovieItem) => void;
  initialMovie?: MovieItem | null;
  onClearInitialMovie?: () => void;
}

interface SeasonGroup {
  season: number;
  label: string;
  episodes: MovieEpisode[];
}

const GENRES = ['All', '2025–2026 Premieres', 'Movies', 'Series', 'Sci-Fi', 'Action', 'Animation', 'Drama', 'Crime', 'Comedy'];

function resolvePosterSrc(url: string): string {
  if (!url) return '';
  if (url.startsWith('/')) return url;
  return `/api/asset?url=${encodeURIComponent(url)}`;
}

function getPosterGradient(genre: string): string {
  const g = genre.toLowerCase();
  if (g.includes('sci')) return 'from-indigo-950 via-[#12162b] to-[#080912]';
  if (g.includes('action')) return 'from-rose-950 via-[#221018] to-[#09090f]';
  if (g.includes('anim') || g.includes('anime')) return 'from-violet-950 via-[#1a1330] to-[#080912]';
  if (g.includes('comedy')) return 'from-amber-950 via-[#21160d] to-[#09090f]';
  if (g.includes('thriller') || g.includes('crime')) return 'from-red-950 via-[#1c0f14] to-[#09090f]';
  return 'from-slate-900 via-[#141624] to-[#080910]';
}

function rewriteServerForSeasonEpisode(
  url: string,
  serverType: 'hls' | 'mp4' | 'embed',
  seasonNum: number,
  epNum: number,
  isAnime?: boolean,
  animeDub?: boolean,
  explicitEpisodeUrl?: string,
  serverIdx?: number
): string {
  let out = url;
  if (isAnime) {
    const mode = animeDub ? 'dub' : 'sub';
    if (/vidsrc\.icu\/embed\/anime\//i.test(out)) {
      return out.replace(/\/anime\/([^/]+)\/\d+\/\d+/, `/anime/$1/${epNum}/${animeDub ? 1 : 0}`);
    }
    if (/vidsrc\.cc\/v2\/embed\/anime\//i.test(out)) {
      return out.replace(/\/anime\/([^/]+)\/\d+\/(sub|dub)/i, `/anime/$1/${epNum}/${mode}`);
    }
    if (/autoembed\.cc\/embed\//i.test(out)) {
      return out.replace(/-episode-\d+/, `-episode-${epNum}`);
    }
    if (/vidzee\.wtf\/embed\/anime\//i.test(out)) {
      return out.replace(/\/anime\/(\d+)\/\d+\/(sub|dub)/i, `/anime/$1/${epNum}/${mode}`);
    }
    if (/embed\.su\/embed\/anilist\//i.test(out)) {
      return out.replace(/\/anilist\/(\d+)\/\d+/, `/anilist/$1/${epNum}`);
    }
    if (/vidlink\.pro\/anime\//i.test(out)) {
      return out.replace(/\/anime\/(\d+)\/\d+\/(sub|dub)/i, `/anime/$1/${epNum}/${mode}`);
    }
    if (/vidnest\.fun\/anime\//i.test(out)) {
      return out.replace(/\/anime\/(\d+)\/\d+\/(sub|dub)/i, `/anime/$1/${epNum}/${mode}`);
    }
    if (/vidsrc\.me\/embed\/tv/i.test(out)) {
      return out.replace(/season=\d+/, `season=${seasonNum}`).replace(/episode=\d+/, `episode=${epNum}`);
    }
    if (/vidsrc\.pm\/embed\/tv\//i.test(out)) {
      return out.replace(/\/tv\/([^/]+)\/\d+-\d+/i, `/tv/$1/${seasonNum}-${epNum}`);
    }
    if (/vidrock\.net\/tv\//i.test(out)) {
      return out.replace(/\/tv\/([^/]+)\/\d+\/\d+/i, `/tv/$1/${seasonNum}/${epNum}`);
    }
    if (/2embed\.cc\/embedtv\//i.test(out)) {
      return out.replace(/&s=\d+&e=\d+/i, `&s=${seasonNum}&e=${epNum}`);
    }
    if (/smashystream\.com\/playere\.php/i.test(out)) {
      return out.replace(/season=\d+/, `season=${seasonNum}`).replace(/episode=\d+/, `episode=${epNum}`);
    }
    if (/rivestream\.org\/embed\?type=anime/i.test(out)) {
      return out
        .replace(/episode=\d+/, `episode=${epNum}`)
        .replace(/dub=(true|false)/, `dub=${animeDub ? 'true' : 'false'}`);
    }
  }

  if (serverType === 'hls') {
    if (/season=\d+/.test(out)) out = out.replace(/season=\d+/, `season=${seasonNum}`);
    if (/episode=\d+/.test(out)) out = out.replace(/episode=\d+/, `episode=${epNum}`);
    return out;
  }

  if (serverType === 'embed') {
    if (/embed\/tv\/[^/]+\/\d+\/\d+/i.test(out) || /vidlink\.pro\/tv\/[^/]+\/\d+\/\d+/i.test(out) || /vidfast\.pro\/tv\/[^/]+\/\d+\/\d+/i.test(out) || /embed\.su\/embed\/tv\/[^/]+\/\d+\/\d+/i.test(out) || /vidsrc\.cc\/v2\/embed\/tv\/[^/]+\/\d+\/\d+/i.test(out) || /vidsrc\.icu\/embed\/tv\/[^/]+\/\d+\/\d+/i.test(out)) {
      return out.replace(/\/tv\/([^/]+)\/\d+\/\d+/i, `/tv/$1/${seasonNum}/${epNum}`);
    }
    if (/\/1\/\d+$/.test(out)) return out.replace(/\/\d+\/\d+$/, `/${seasonNum}/${epNum}`);
    if (/-S\d+\/\d+$/i.test(out)) return out.replace(/-S\d+\/\d+$/i, `-S${seasonNum}/${epNum}`);
    if (/\/\d+-\d+$/.test(out)) return out.replace(/\/\d+-\d+$/, `/${seasonNum}-${epNum}`);
    if (/-\d+-\d+$/.test(out)) return out.replace(/-\d+-\d+$/, `-${seasonNum}-${epNum}`);
    if (/&s=\d+&e=\d+/i.test(out)) return out.replace(/&s=\d+&e=\d+/i, `&s=${seasonNum}&e=${epNum}`);
    if (/season=\d+/.test(out) && /episode=\d+/.test(out)) {
      return out.replace(/season=\d+/, `season=${seasonNum}`).replace(/episode=\d+/, `episode=${epNum}`);
    }
    if (out.includes('&episode=')) return out.replace(/&episode=\d+/, `&episode=${epNum}`);
    if (serverIdx === 0 && explicitEpisodeUrl) return explicitEpisodeUrl;
  }
  return out;
}

export const MoviesView: React.FC<MoviesViewProps> = ({
  onPopToMiniPlayer,
  watchlist: externalWatchlist,
  watchedHistory = [],
  lightsOff: externalLightsOff,
  onLightsOffChange,
  onToggleWatchlist,
  onTrackWatch,
  onTrackWatchProgress,
  onShareMovie,
  initialMovie,
  onClearInitialMovie,
}) => {
  const [contentMode, setContentMode] = useState<'cinema' | 'anime'>('cinema');
  const [animeDub, setAnimeDub] = useState(false);
  const [catalog, setCatalog] = useState<MovieItem[]>([]);
  const [animeCatalog, setAnimeCatalog] = useState<MovieItem[]>([]);
  const [recommended, setRecommended] = useState<MovieItem[]>([]);
  const [qualifiedCount, setQualifiedCount] = useState(0);
  const [becauseYouWatched, setBecauseYouWatched] = useState<{
    seedId: string;
    seedTitle: string;
    seedCreator: string;
    seedGenre: string;
    items: MovieItem[];
  } | null>(null);
  const [creatorRow, setCreatorRow] = useState<{
    creator: string;
    seedTitle: string;
    items: MovieItem[];
  } | null>(null);
  const [searchResults, setSearchResults] = useState<MovieItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [sortBy, setSortBy] = useState<'default' | 'newest' | 'rating' | 'title'>('default');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'direct' | 'movies' | 'series'>('all');
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [activeMovie, setActiveMovie] = useState<MovieItem | null>(null);
  const [seasonsData, setSeasonsData] = useState<SeasonGroup[]>([]);
  const [selectedSeasonIdx, setSelectedSeasonIdx] = useState(0);
  const [episodeFilter, setEpisodeFilter] = useState('');
  const [seasonsLoading, setSeasonsLoading] = useState(false);
  const [selectedServerIdx, setSelectedServerIdx] = useState(0);
  const [selectedEpisodeIdx, setSelectedEpisodeIdx] = useState(0);
  const [trailerVideoId, setTrailerVideoId] = useState<string | null>(null);
  const [playingTrailer, setPlayingTrailer] = useState(false);
  const [localLightsOff, setLocalLightsOff] = useState(false);
  const lightsOff = externalLightsOff ?? localLightsOff;
  const setLightsOff = (next: boolean | ((p: boolean) => boolean)) => {
    const val = typeof next === 'function' ? next(lightsOff) : next;
    setLocalLightsOff(val);
    onLightsOffChange?.(val);
  };

  const [popupShield, setPopupShield] = useState(true);
  const [proxyTunnel, setProxyTunnel] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [blockedRedirects, setBlockedRedirects] = useState(0);
  const [failedPosters, setFailedPosters] = useState<Record<string, boolean>>({});
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [hlsLoading, setHlsLoading] = useState(false);
  const [hlsError, setHlsError] = useState<string | null>(null);
  const [resolvedMp4Url, setResolvedMp4Url] = useState<string | null>(null);
  const [hlsSubtitles, setHlsSubtitles] = useState<Array<{ label: string; lang: string; url: string; default?: boolean }>>([]);
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customStreamUrl, setCustomStreamUrl] = useState('');
  const [customGenre, setCustomGenre] = useState('Sci-Fi');
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const attemptedDirectRef = useRef<Set<number>>(new Set());

  const [localWatchlist, setLocalWatchlist] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('eclipse_movies_watchlist') || '[]');
    } catch {
      return [];
    }
  });
  const watchlist = externalWatchlist ?? localWatchlist;

  const [customMovies, setCustomMovies] = useState<MovieItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('eclipse_movies_custom') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('eclipse_movies_watchlist', JSON.stringify(localWatchlist));
  }, [localWatchlist]);

  useEffect(() => {
    localStorage.setItem('eclipse_movies_custom', JSON.stringify(customMovies));
  }, [customMovies]);

  useEffect(() => {
    setLoading(true);
    fetch('/api/movies/catalog')
      .then((r) => r.json())
      .then((d) => setCatalog(d.movies || []))
      .catch(() => setCatalog([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (contentMode === 'anime' && animeCatalog.length === 0) {
      setLoading(true);
      fetch('/api/anime/home')
        .then((r) => r.json())
        .then((d) => setAnimeCatalog(d.anime || []))
        .catch(() => setAnimeCatalog([]))
        .finally(() => setLoading(false));
    }
  }, [contentMode, animeCatalog.length]);

  const recoFingerprint = useMemo(() => {
    const qualifiedIds = watchedHistory
      .filter((w) => (w.watchSeconds || 0) >= 300)
      .sort((a, b) => (b.at || 0) - (a.at || 0))
      .map((w) => w.id);
    return JSON.stringify({ q: qualifiedIds, w: [...watchlist].sort() });
  }, [watchedHistory, watchlist]);

  useEffect(() => {
    fetch('/api/movies/recommendations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        watched: watchedHistory,
        watchlist,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        setQualifiedCount(Number(d.qualifiedCount) || 0);
        setRecommended(d.movies || []);
        setBecauseYouWatched(d.becauseYouWatched || null);
        setCreatorRow(d.creatorRow || null);
      })
      .catch(() => {});
  }, [recoFingerprint]);

  const resumeSeekRef = useRef<number | null>(null);

  const openMovie = (movie: MovieItem) => {
    const savedRecord = watchedHistory.find((w) => w.id === movie.id);
    const savedEpIdx =
      movie.mediaType === 'tv' && savedRecord?.episode
        ? Math.max(0, movie.episodes.findIndex((e) => e.number === savedRecord.episode))
        : 0;
    resumeSeekRef.current =
      savedRecord?.lastPositionSeconds && savedRecord.lastPositionSeconds > 15
        ? savedRecord.lastPositionSeconds
        : null;
    setActiveMovie(movie);
    setSeasonsData([]);
    setSelectedSeasonIdx(0);
    setEpisodeFilter('');
    setSelectedServerIdx(0);
    setSelectedEpisodeIdx(savedEpIdx);
    setPlayingTrailer(false);
    setBackdropFailed(false);
    setTrailerVideoId(null);
    setBlockedRedirects(0);
    setReloadNonce(0);
    attemptedDirectRef.current = new Set();
    onTrackWatch?.(movie);

    fetch(`/api/movies/trailer?q=${encodeURIComponent(`${movie.title} ${movie.year}`)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.videoId) setTrailerVideoId(d.videoId);
      })
      .catch(() => {});

    if (movie.mediaType === 'tv') {
      setSeasonsLoading(true);
      const q = new URLSearchParams({
        id: movie.imdbId || movie.id,
        title: movie.title,
        isAnime: movie.isAnime ? '1' : '0',
      });
      if (movie.malId) q.set('malId', String(movie.malId));
      fetch(`/api/movies/seasons?${q.toString()}`)
        .then((r) => r.json())
        .then((d: { seasons?: SeasonGroup[] }) => {
          if (Array.isArray(d.seasons) && d.seasons.length > 0) {
            setSeasonsData(d.seasons);
          }
        })
        .catch(() => {})
        .finally(() => setSeasonsLoading(false));
    }
  };

  useEffect(() => {
    if (initialMovie) {
      openMovie(initialMovie);
      onClearInitialMovie?.();
    }
  }, [initialMovie]);

  // Refresh 9anime/AniDub servers whenever anime SUB/DUB or episode changes
  const activeEpisodesList: MovieEpisode[] = useMemo(() => {
    if (seasonsData.length > 0 && seasonsData[selectedSeasonIdx]) {
      return seasonsData[selectedSeasonIdx].episodes;
    }
    return activeMovie?.episodes || [];
  }, [seasonsData, selectedSeasonIdx, activeMovie?.episodes]);

  const currentEpisodeObj = activeEpisodesList[selectedEpisodeIdx] || activeEpisodesList[0];
  const seasonNum = currentEpisodeObj?.season || seasonsData[selectedSeasonIdx]?.season || 1;
  const epNum = currentEpisodeObj?.number || 1;

  useEffect(() => {
    if (!activeMovie?.isAnime) return;
    const malId = activeMovie.malId || 21;
    const anilistId = activeMovie.anilistId || malId;
    const title = encodeURIComponent(activeMovie.title || '');
    fetch(`/api/anime/resolve-servers?title=${title}&malId=${malId}&anilistId=${anilistId}&episode=${epNum}&dub=${animeDub ? '1' : '0'}`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.servers) && d.servers.length > 0) {
          setActiveMovie((prev) => (prev && prev.id === activeMovie.id ? { ...prev, servers: d.servers } : prev));
        }
      })
      .catch(() => {});
  }, [activeMovie?.id, activeMovie?.isAnime, animeDub, epNum]);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === 'object' && ev.data.type === 'ECLIPZE_REDIRECT_BLOCKED') {
        setBlockedRedirects((n) => n + 1);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  useEffect(() => {
    setBlockedRedirects(0);
  }, [activeMovie?.id, selectedServerIdx, seasonNum, epNum, proxyTunnel]);

  useEffect(() => {
    attemptedDirectRef.current = new Set();
  }, [activeMovie?.id, seasonNum, epNum]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    setLoading(true);
    const endpoint =
      contentMode === 'anime'
        ? `/api/anime/search?q=${encodeURIComponent(searchQuery.trim())}&dub=${animeDub ? '1' : '0'}`
        : `/api/movies/search?q=${encodeURIComponent(searchQuery.trim())}`;
    fetch(endpoint)
      .then((r) => r.json())
      .then((d) => setSearchResults(contentMode === 'anime' ? d.anime || [] : d.movies || []))
      .catch(() => setSearchResults([]))
      .finally(() => setLoading(false));
  };

  const toggleWatchlist = (id: string) => {
    if (onToggleWatchlist) onToggleWatchlist(id);
    else setLocalWatchlist((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev]));
  };

  const handleAddCustomMovie = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim() || !customStreamUrl.trim()) return;
    const trimmedUrl = customStreamUrl.trim();
    const isHls = /\.m3u8(\?|$)/i.test(trimmedUrl);
    const isMp4 = /\.(mp4|webm)(\?|$)/i.test(trimmedUrl);
    const newItem: MovieItem = {
      id: `mv-custom-${Date.now()}`,
      title: customTitle.trim(),
      year: new Date().getFullYear(),
      rating: 'HD',
      runtime: 'Custom',
      genre: customGenre,
      mediaType: 'movie',
      quality: 'HD',
      director: 'Custom Library',
      cast: ['Custom Stream'],
      synopsis: 'Added to your personal Eclipze Cinema library.',
      poster: '',
      backdrop: '',
      servers: [{ name: 'Custom Direct Stream', url: trimmedUrl, type: isHls ? 'hls' : isMp4 ? 'mp4' : 'embed' }],
      episodes: [{ number: 1, title: 'Full Stream', duration: 'Feature', url: trimmedUrl }],
    };
    setCustomMovies((prev) => [newItem, ...prev]);
    setCustomTitle('');
    setCustomStreamUrl('');
    setShowAddCustom(false);
    openMovie(newItem);
  };

  const activeBaseCatalog = contentMode === 'anime' ? animeCatalog : catalog;
  const sourceList = searchResults !== null ? [...customMovies, ...searchResults] : [...customMovies, ...activeBaseCatalog];
  const filteredMovies = sourceList
    .filter((m) => {
      if (sourceFilter === 'direct' && !m.servers.some((s) => s.type === 'hls' || s.type === 'mp4')) return false;
      if (sourceFilter === 'movies' && m.mediaType === 'tv') return false;
      if (sourceFilter === 'series' && m.mediaType !== 'tv') return false;
      if (selectedGenre === 'Watchlist') return watchlist.includes(m.id);
      if (selectedGenre === '2025–2026 Premieres') return m.year >= 2025;
      if (selectedGenre === 'Movies') return m.mediaType !== 'tv';
      if (selectedGenre === 'Series') return m.mediaType === 'tv';
      if (selectedGenre !== 'All') return m.genre.toLowerCase().includes(selectedGenre.toLowerCase());
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'newest') return (b.year || 0) - (a.year || 0);
      if (sortBy === 'rating') return (parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0);
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return 0;
    });

  const featuredMovie = activeBaseCatalog.find((m) => m.featured) || activeBaseCatalog[0];
  const activeServer = activeMovie?.servers[selectedServerIdx] || activeMovie?.servers[0];

  const watchedHistoryRef = useRef(watchedHistory);
  watchedHistoryRef.current = watchedHistory;
  const onTrackWatchProgressRef = useRef(onTrackWatchProgress);
  onTrackWatchProgressRef.current = onTrackWatchProgress;

  useEffect(() => {
    if (!activeMovie || playingTrailer || !onTrackWatchProgressRef.current) return;
    let pendingDelta = 0;
    let lastPos: number | undefined;
    let lastDur: number | undefined;
    const baseSeconds = watchedHistoryRef.current.find((w) => w.id === activeMovie.id)?.watchSeconds || 0;
    let crossed5Min = baseSeconds >= 300;
    const serverType = activeServer?.type;

    const flush = () => {
      if (pendingDelta > 0 || lastPos !== undefined) {
        const deltaToFlush = pendingDelta;
        pendingDelta = 0;
        onTrackWatchProgressRef.current?.(activeMovie, deltaToFlush, epNum, lastPos, lastDur);
      }
    };

    const timer = window.setInterval(() => {
      let isActivelyPlaying = false;
      if (serverType === 'embed') {
        isActivelyPlaying = document.visibilityState === 'visible';
      } else if (videoRef.current) {
        const v = videoRef.current;
        isActivelyPlaying = !v.paused && !v.ended && v.readyState >= 2;
        if (isActivelyPlaying) {
          lastPos = Math.floor(v.currentTime);
          if (Number.isFinite(v.duration) && v.duration > 0) {
            lastDur = Math.floor(v.duration);
          }
        }
      }

      if (!isActivelyPlaying) return;
      pendingDelta += 1;
      const totalNow = baseSeconds + pendingDelta;
      if (!crossed5Min && totalNow >= 300) {
        crossed5Min = true;
        flush();
      } else if (pendingDelta >= 10) {
        flush();
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
      flush();
    };
  }, [activeMovie?.id, activeServer?.type, epNum, playingTrailer]);

  const netflixRows = useMemo<Array<{ id: string; title: string; subtitle?: string; items: MovieItem[] }>>(() => {
    if (contentMode === 'anime') {
      if (animeCatalog.length === 0) return [];
      const topRated = [...animeCatalog].sort((a, b) => Number(b.rating) - Number(a.rating)).slice(0, 12);
      const longSeries = animeCatalog.filter((m) => (m.seasonsCount || 1) >= 2 || /one piece|naruto|bleach|hunter/i.test(m.title));
      const actionAnime = animeCatalog.filter((m) => /action|adventure|fantasy/i.test(m.genre));
      return [
        { id: 'ani-trending', title: 'Trending Anime (9anime & AniDub Mirrors)', items: animeCatalog.slice(0, 14) },
        { id: 'ani-top', title: 'Highest Rated Anime', items: topRated },
        { id: 'ani-long', title: 'Epic Multi-Season Sagas', items: longSeries },
        { id: 'ani-act', title: 'Shonen & Action Favorites', items: actionAnime },
      ].filter((r) => r.items.length > 0);
    }

    if (catalog.length === 0) return [];
    const pool = new Map<string, MovieItem>();
    for (const m of catalog) pool.set(m.id, m);
    for (const m of recommended) if (!pool.has(m.id)) pool.set(m.id, m);
    for (const m of becauseYouWatched?.items || []) if (!pool.has(m.id)) pool.set(m.id, m);
    for (const m of creatorRow?.items || []) if (!pool.has(m.id)) pool.set(m.id, m);

    const continueWatching = watchedHistory
      .filter((w) => (w.watchSeconds || 0) >= 10)
      .map((w) => pool.get(w.id))
      .filter((m): m is MovieItem => Boolean(m))
      .slice(0, 12);

    const newPremieres = catalog.filter((m) => m.year >= 2025);
    const series = catalog.filter((m) => m.mediaType === 'tv');
    const actionSciFi = catalog.filter((m) => m.genre === 'Sci-Fi' || m.genre === 'Action');
    const animation = catalog.filter((m) => m.genre === 'Animation' || m.isAnime);
    const directMp4 = catalog.filter((m) => m.servers.some((s) => s.type === 'mp4'));

    const rows: Array<{ id: string; title: string; subtitle?: string; items: MovieItem[] }> = [];

    if (continueWatching.length > 0) {
      rows.push({
        id: 'continue',
        title: 'Continue Watching',
        items: continueWatching,
      });
    }

    if (newPremieres.length > 0) {
      rows.push({
        id: 'premieres',
        title: 'New Premieres & Blockbusters (2025–2026)',
        subtitle: 'Doomsday, The Odyssey, I Play Rocky, Superman & more',
        items: newPremieres,
      });
    }

    rows.push({
      id: 'rec',
      title: qualifiedCount > 0 ? 'Recommended For You' : 'Trending & Top Rated',
      subtitle: qualifiedCount > 0 ? 'Tuned to your creators, cast & genres' : undefined,
      items: recommended.length ? recommended : catalog.slice(0, 12),
    });

    if (becauseYouWatched && becauseYouWatched.items.length > 0) {
      rows.push({
        id: 'because',
        title: `Because You Watched ${becauseYouWatched.seedTitle}`,
        subtitle: becauseYouWatched.seedCreator
          ? `More from ${becauseYouWatched.seedCreator} & ${becauseYouWatched.seedGenre}`
          : `More in ${becauseYouWatched.seedGenre}`,
        items: becauseYouWatched.items,
      });
    }

    if (creatorRow && creatorRow.items.length > 0) {
      rows.push({
        id: 'creator',
        title: `More from ${creatorRow.creator}`,
        items: creatorRow.items,
      });
    }

    rows.push(
      { id: 'series', title: 'Binge-Worthy Series (All Seasons)', items: series },
      { id: 'scifi', title: 'Sci-Fi & High-Octane Action', items: actionSciFi },
      { id: 'anim', title: 'Animation & Anime Hits', items: animation },
      { id: 'mp4', title: 'Direct HD MP4 Cinema (Zero Pop-Ups)', items: directMp4 }
    );

    return rows.filter((r) => r.items.length > 0);
  }, [contentMode, animeCatalog, catalog, recommended, becauseYouWatched, creatorRow, qualifiedCount, watchedHistory]);

  const activeRawUrl = useMemo(() => {
    if (!activeMovie || !activeServer) return '';
    if (activeMovie.mediaType === 'tv') {
      return rewriteServerForSeasonEpisode(
        activeServer.url,
        activeServer.type,
        seasonNum,
        epNum,
        activeMovie.isAnime,
        animeDub,
        currentEpisodeObj?.url,
        selectedServerIdx
      );
    }
    return activeServer.url;
  }, [activeMovie, activeServer, seasonNum, epNum, animeDub, currentEpisodeObj?.url, selectedServerIdx]);

  const activeStreamUrl =
    activeRawUrl && activeServer?.type === 'embed' && proxyTunnel
      ? `/api/proxy?url=${encodeURIComponent(activeRawUrl)}&adblock=1&locknav=1`
      : activeRawUrl;

  const tryNextDirectServer = (failedIdx: number): boolean => {
    if (!activeMovie) return false;
    attemptedDirectRef.current.add(failedIdx);
    const nextIdx = activeMovie.servers.findIndex(
      (srv, idx) => (srv.type === 'hls' || srv.type === 'mp4') && !attemptedDirectRef.current.has(idx)
    );
    if (nextIdx >= 0) {
      setSelectedServerIdx(nextIdx);
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    setHlsError(null);
    setResolvedMp4Url(null);
    setHlsSubtitles([]);

    if (!activeMovie || playingTrailer || activeServer?.type !== 'hls' || !activeRawUrl) {
      setHlsLoading(false);
      return;
    }

    let cancelled = false;
    setHlsLoading(true);

    const attachHlsStream = (m3u8Url: string) => {
      if (cancelled || !videoRef.current) return;
      const video = videoRef.current;
      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
        hlsRef.current = hls;
        hls.loadSource(m3u8Url);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (!cancelled) {
            setHlsLoading(false);
            video.play().catch(() => {});
          }
        });
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (data.fatal && !cancelled) {
            setHlsLoading(false);
            if (tryNextDirectServer(selectedServerIdx)) return;
            setHlsError('Direct stream unavailable on Servers 1–3 right now. You can retry or switch to backup Embed Mirrors below.');
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = m3u8Url;
        setHlsLoading(false);
        video.play().catch(() => {});
      } else {
        setHlsLoading(false);
        setHlsError('HLS playback is unsupported in this browser. Try another server below.');
      }
    };

    if (activeRawUrl.includes('/api/stream/resolve')) {
      fetch(activeRawUrl)
        .then((r) => r.json())
        .then((d) => {
          if (cancelled) return;
          if (!d?.ok || (!d.hlsUrl && !d.mp4Url)) {
            setHlsLoading(false);
            if (tryNextDirectServer(selectedServerIdx)) return;
            setHlsError(d?.error || 'Direct stream unavailable on Servers 1–3 right now. Try backup Embed Mirrors below.');
            return;
          }
          if (Array.isArray(d.subtitles)) {
            setHlsSubtitles(d.subtitles);
          }
          if (d.mp4Url) {
            setResolvedMp4Url(d.mp4Url);
            setHlsLoading(false);
            if (videoRef.current) {
              videoRef.current.src = d.mp4Url;
              videoRef.current.play().catch(() => {});
            }
          } else if (d.hlsUrl) {
            attachHlsStream(d.hlsUrl);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setHlsLoading(false);
            if (tryNextDirectServer(selectedServerIdx)) return;
            setHlsError('Could not connect to direct stream. Switch to another server below.');
          }
        });
    } else {
      attachHlsStream(activeRawUrl);
    }

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeMovie?.id, activeServer?.type, activeRawUrl, playingTrailer, reloadNonce]);

  const watchMap = useMemo(() => {
    const map = new Map<string, MovieWatchRecord>();
    for (const w of watchedHistory) {
      map.set(w.id, w);
    }
    return map;
  }, [watchedHistory]);

  const filteredEpisodes = useMemo(() => {
    if (!episodeFilter.trim()) return activeEpisodesList;
    const q = episodeFilter.trim().toLowerCase();
    return activeEpisodesList.filter(
      (ep) => ep.title.toLowerCase().includes(q) || String(ep.number).includes(q)
    );
  }, [activeEpisodesList, episodeFilter]);

  const renderPosterCard = (movie: MovieItem, compact = false, showProgressBar = false) => {
    const posterSrc = resolvePosterSrc(movie.poster);
    const showRecreatedPoster = !posterSrc || Boolean(failedPosters[movie.id]);
    const watchRec = watchMap.get(movie.id);
    const progressPct =
      watchRec && watchRec.durationSeconds && watchRec.lastPositionSeconds
        ? Math.min(96, Math.max(8, Math.round((watchRec.lastPositionSeconds / watchRec.durationSeconds) * 100)))
        : watchRec && watchRec.watchSeconds > 0
          ? Math.min(90, Math.max(8, Math.round((watchRec.watchSeconds / 1800) * 100)))
          : 0;

    return (
      <div
        key={movie.id}
        className={`group rounded-2xl overflow-hidden bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] hover:border-[var(--eclipze-accent)] transition-all flex flex-col shrink-0 ${
          compact ? 'w-44 sm:w-48' : ''
        }`}
      >
        <button onClick={() => openMovie(movie)} className="relative aspect-[3/4] w-full overflow-hidden bg-slate-900">
          {showRecreatedPoster ? (
            <div
              className={`w-full h-full bg-gradient-to-br ${getPosterGradient(movie.genre)} p-4 flex flex-col items-center justify-center text-center relative`}
            >
              <div className="absolute inset-x-3 top-3 bottom-3 border border-white/10 rounded-xl pointer-events-none" />
              <div className="w-12 h-12 rounded-2xl bg-rose-600/20 border border-rose-500/40 text-rose-400 flex items-center justify-center mb-3 shadow-lg">
                <Film className="w-6 h-6" />
              </div>
              <p className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-3 px-2">{movie.title}</p>
              <span className="mt-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-300/80">
                {movie.genre} · {movie.year}
              </span>
            </div>
          ) : (
            <img
              src={posterSrc}
              alt={movie.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setFailedPosters((prev) => (prev[movie.id] ? prev : { ...prev, [movie.id]: true }))}
              className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
          <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-white uppercase">
            {movie.isAnime
              ? 'ANIME'
              : showProgressBar && movie.mediaType === 'tv' && watchRec?.episode
                ? `S${watchRec.season || 1}·E${watchRec.episode}`
                : movie.mediaType === 'tv'
                  ? 'TV'
                  : movie.quality}
          </div>
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-xs text-white">
            <span className="font-mono text-[11px] tabular-nums">{movie.year} · ★ {movie.rating}</span>
            <span className="eclipze-important-btn inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600 font-semibold text-[11px]">
              <Play className="w-3 h-3 fill-current" />
            </span>
          </div>
          {showProgressBar && progressPct > 0 && (
            <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25">
              <div className="h-full bg-rose-600" style={{ width: `${progressPct}%` }} />
            </div>
          )}
        </button>
        <div className="p-3 flex items-start justify-between gap-1.5">
          <button onClick={() => openMovie(movie)} className="text-left min-w-0 flex-1">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">{movie.title}</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {movie.genre} · {movie.runtime}
            </p>
          </button>
          <div className="flex items-center gap-0.5 shrink-0">
            {onShareMovie && (
              <button
                onClick={() => onShareMovie(movie)}
                className="p-1.5 rounded-lg text-slate-400 hover:eclipze-accent-text"
                title="Share to Friend"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => toggleWatchlist(movie.id)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-500"
              title="Toggle watchlist"
            >
              {watchlist.includes(movie.id) ? (
                <BookmarkCheck className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <BookmarkPlus className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={`relative z-10 min-h-[calc(100dvh-var(--eclipse-topbar-h,52px))] transition-colors animate-eclipze-fade-in ${lightsOff ? 'bg-black' : ''}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-7">
        {/* Cinema + Anime + Library Top Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">Eclipze Cinema</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                16 servers (2Tube, VidLink, VidNest, Embed.su) · Full Seasons · Sub/Dub Anime
              </p>
            </div>

            {/* Instant Movies/Series <-> Anime Mode Switcher */}
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs ml-0 sm:ml-2">
              <button
                type="button"
                onClick={() => {
                  setContentMode('cinema');
                  setSearchResults(null);
                  setActiveMovie(null);
                }}
                className={`eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
                  contentMode === 'cinema' ? 'bg-rose-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                Movies &amp; TV
              </button>
              <button
                type="button"
                onClick={() => {
                  setContentMode('anime');
                  setSearchResults(null);
                  setActiveMovie(null);
                }}
                className={`eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
                  contentMode === 'anime' ? 'eclipze-accent-bg text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                Anime (9anime/AniDub)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {contentMode === 'anime' && (
              <button
                type="button"
                onClick={() => setAnimeDub((d) => !d)}
                className={`eclipze-important-btn px-3 py-2 rounded-xl text-xs font-bold border ${
                  animeDub ? 'eclipze-accent-bg text-white border-transparent' : 'bg-white dark:bg-white/[0.06] border-slate-200 dark:border-white/10'
                }`}
              >
                {animeDub ? 'DUB Active' : 'SUB Active'}
              </button>
            )}
            <form onSubmit={handleSearch} className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 focus-within:border-rose-500">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!e.target.value.trim()) setSearchResults(null);
                  }}
                  placeholder={contentMode === 'anime' ? 'Search any anime (Sub/Dub)...' : 'Search any movie or TV series...'}
                  className="w-44 sm:w-60 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="eclipze-important-btn px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Search
              </button>
            </form>
            <button
              onClick={() => setShowAddCustom(true)}
              className="eclipze-important-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-rose-500 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Stream
            </button>
            <button
              onClick={() => setLightsOff((l) => !l)}
              className={`eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 ${
                lightsOff
                  ? 'bg-neutral-700 text-white border-neutral-500'
                  : 'bg-white dark:bg-white/[0.06] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
              }`}
              title="Toggle Global Lights Off"
            >
              <SunMoon className="w-3.5 h-3.5" />
              {lightsOff ? 'Lights On' : 'Lights Off'}
            </button>
          </div>
        </div>

        {/* Built-in Cinema Theater Player */}
        {activeMovie && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={() => setActiveMovie(null)}
                className="eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-500 hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to {contentMode === 'anime' ? 'Anime' : 'Cinema'}
              </button>
              <div className="flex flex-wrap items-center gap-2">
                {activeMovie.isAnime && (
                  <button
                    onClick={() => setAnimeDub((d) => !d)}
                    className={`eclipze-important-btn px-3 py-1.5 rounded-lg text-xs font-bold ${
                      animeDub ? 'eclipze-accent-bg text-white' : 'bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10'
                    }`}
                  >
                    Audio: {animeDub ? 'English DUB' : 'Japanese SUB'}
                  </button>
                )}
                {trailerVideoId && (
                  <button
                    onClick={() => setPlayingTrailer((t) => !t)}
                    className={`eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      playingTrailer
                        ? 'bg-rose-600 text-white'
                        : 'bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Youtube className="w-3.5 h-3.5" />
                    {playingTrailer ? 'Back to Stream' : 'Watch Trailer'}
                  </button>
                )}
                {activeMovie.servers.length > 1 && (
                  <button
                    onClick={() => {
                      setPlayingTrailer(false);
                      setSelectedServerIdx((i) => (i + 1) % activeMovie.servers.length);
                    }}
                    className="eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg eclipze-accent-bg text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <Server className="w-3.5 h-3.5" />
                    Switch Server ({selectedServerIdx + 1}/{activeMovie.servers.length})
                  </button>
                )}
                <button
                  onClick={() => {
                    setBlockedRedirects(0);
                    attemptedDirectRef.current = new Set();
                    setHlsError(null);
                    setReloadNonce((n) => n + 1);
                  }}
                  title="Reload player back to the current stream if an embed redirected"
                  className="eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border bg-white dark:bg-white/[0.06] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-[var(--eclipze-accent)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reload Player
                </button>
                <button
                  onClick={() => setProxyTunnel((p) => !p)}
                  title="Lock redirects & block ads inside embed mirrors"
                  className={`eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border ${
                    proxyTunnel
                      ? 'eclipze-accent-bg border-transparent text-white'
                      : 'bg-white dark:bg-white/[0.06] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  {proxyTunnel ? 'Redirect Lock: ON' : 'Proxy Tunnel: OFF'}
                </button>
                <button
                  onClick={() => setPopupShield((s) => !s)}
                  className={`eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border ${
                    popupShield
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-white dark:bg-white/[0.06] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {popupShield ? 'Pop-up Shield: ON' : 'Pop-up Shield: OFF'}
                </button>
                {onShareMovie && (
                  <button
                    onClick={() => onShareMovie(activeMovie)}
                    className="eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg eclipze-accent-bg text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share
                  </button>
                )}
                <button
                  onClick={() =>
                    onPopToMiniPlayer({
                      kind: 'movie',
                      id: activeMovie.id,
                      title: activeMovie.title,
                      subtitle: `Cinema · ${activeMovie.genre}`,
                      streamUrl: activeStreamUrl,
                      streamType: activeServer?.type || 'embed',
                      poster: resolvePosterSrc(activeMovie.poster),
                    })
                  }
                  className="eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5" />
                  Mini-Player
                </button>
                <button
                  onClick={() => setLightsOff((l) => !l)}
                  className="eclipze-important-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                >
                  <SunMoon className="w-3.5 h-3.5" />
                  {lightsOff ? 'Lights On' : 'Lights Off'}
                </button>
              </div>
            </div>

            <div className="relative rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-white/10 aspect-video max-h-[72vh] w-full">
              {playingTrailer && trailerVideoId ? (
                <iframe
                  key={`trailer-${trailerVideoId}`}
                  src={`/api/yt-proxy/player/${encodeURIComponent(trailerVideoId)}?autoplay=1&short=0`}
                  title={`${activeMovie.title} Trailer`}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              ) : activeServer?.type === 'mp4' ? (
                <video
                  ref={videoRef}
                  key={activeStreamUrl}
                  src={activeStreamUrl}
                  poster={resolvePosterSrc(activeMovie.backdrop)}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full bg-black"
                />
              ) : activeServer?.type === 'hls' ? (
                <div className="relative w-full h-full bg-black">
                  <video
                    ref={videoRef}
                    key={activeRawUrl}
                    src={resolvedMp4Url || undefined}
                    poster={resolvePosterSrc(activeMovie.backdrop)}
                    controls
                    autoPlay
                    playsInline
                    crossOrigin="anonymous"
                    onLoadedMetadata={(e) => {
                      const resumeAt = resumeSeekRef.current;
                      if (resumeAt && resumeAt > 15 && e.currentTarget.duration > resumeAt + 20) {
                        e.currentTarget.currentTime = resumeAt;
                        resumeSeekRef.current = null;
                      }
                    }}
                    onError={() => {
                      if (resolvedMp4Url) {
                        setHlsLoading(false);
                        if (tryNextDirectServer(selectedServerIdx)) return;
                        setHlsError('Direct stream unavailable on Servers 1–3 right now. Try backup Embed Mirrors below.');
                      }
                    }}
                    className="w-full h-full bg-black"
                  >
                    {hlsSubtitles.map((sub) => (
                      <track
                        key={sub.url}
                        kind="subtitles"
                        src={sub.url}
                        srcLang={sub.lang}
                        label={sub.label}
                        default={sub.default}
                      />
                    ))}
                  </video>
                  {hlsLoading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 text-white gap-2 pointer-events-none">
                      <div className="w-8 h-8 border-2 border-rose-500 border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs font-medium text-slate-200">Loading ad-free HD stream...</span>
                    </div>
                  )}
                  {hlsError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 text-white p-6 text-center gap-3">
                      <p className="text-sm text-slate-200 max-w-md">{hlsError}</p>
                      {activeMovie.servers.length > 1 && (
                        <button
                          onClick={() => {
                            setHlsError(null);
                            setSelectedServerIdx((i) => (i + 1) % activeMovie.servers.length);
                          }}
                          className="eclipze-important-btn px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                        >
                          Switch to Next Backup Server
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <iframe
                  key={`${activeStreamUrl}-${popupShield ? 'shield' : 'open'}-${reloadNonce}`}
                  src={activeStreamUrl}
                  title={activeMovie.title}
                  className="w-full h-full border-0 bg-black"
                  sandbox={popupShield ? 'allow-scripts allow-same-origin allow-forms allow-presentation' : undefined}
                  referrerPolicy={popupShield ? 'no-referrer' : 'origin'}
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              )}
            </div>

            {!playingTrailer && activeServer?.type === 'embed' && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>
                    {activeMovie.isAnime
                      ? 'Third-party anime mirror — turn on Redirect Lock (Proxy Tunnel) to block same-frame ad redirects, or hit Reload Player if it leaves the stream.'
                      : 'Third-party embed mirror — may redirect inside the box on click. Use Servers 1–3 (Ad-Free Direct) for zero redirects, or turn on Redirect Lock (Proxy Tunnel).'}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {blockedRedirects > 0 && (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      Blocked {blockedRedirects} redirect{blockedRedirects === 1 ? '' : 's'}
                    </span>
                  )}
                  {!proxyTunnel && (
                    <button
                      type="button"
                      onClick={() => setProxyTunnel(true)}
                      className="eclipze-important-btn px-2.5 py-1 rounded-lg bg-amber-500 text-black font-semibold hover:bg-amber-400"
                    >
                      Enable Redirect Lock
                    </button>
                  )}
                  {!activeMovie.isAnime && activeMovie.servers.some((s) => s.type === 'hls' || s.type === 'mp4') && (
                    <button
                      type="button"
                      onClick={() => {
                        const directIdx = activeMovie.servers.findIndex((s) => s.type === 'hls' || s.type === 'mp4');
                        if (directIdx >= 0) {
                          attemptedDirectRef.current = new Set();
                          setSelectedServerIdx(directIdx);
                        }
                      }}
                      className="eclipze-important-btn px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-500"
                    >
                      Back to Ad-Free Direct
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">{activeMovie.title}</h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {activeMovie.year} · {activeMovie.genre} · {activeMovie.runtime} · {activeMovie.quality} · ★ {activeMovie.rating}
                    </p>
                  </div>
                  <button
                    onClick={() => toggleWatchlist(activeMovie.id)}
                    className="eclipze-important-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
                  >
                    {watchlist.includes(activeMovie.id) ? (
                      <>
                        <BookmarkCheck className="w-3.5 h-3.5 text-emerald-500" />
                        In Watchlist
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        Add to Watchlist
                      </>
                    )}
                  </button>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{activeMovie.synopsis}</p>
                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 pt-2 border-t border-slate-200 dark:border-white/[0.06]">
                  <div>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Director / Studio:</span> {activeMovie.director}
                  </div>
                  {activeMovie.cast.length > 0 && (
                    <div>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">Cast / Genres:</span> {activeMovie.cast.join(', ')}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-4">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white mb-2">
                    <Server className="w-3.5 h-3.5 eclipze-accent-text" />
                    Stream Servers ({activeMovie.servers.length} sources)
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {activeMovie.servers.map((srv, idx) => {
                      const isDirect = srv.type === 'hls' || srv.type === 'mp4';
                      const isSelected = !playingTrailer && selectedServerIdx === idx;
                      return (
                        <button
                          key={srv.name}
                          onClick={() => {
                            setPlayingTrailer(false);
                            attemptedDirectRef.current = new Set();
                            setHlsError(null);
                            setSelectedServerIdx(idx);
                          }}
                          className={`eclipze-important-btn w-full flex items-center justify-between gap-2 text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                            isSelected
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-100 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                          }`}
                        >
                          <span className="truncate">{idx + 1}. {srv.name}</span>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wide shrink-0 px-1.5 py-0.5 rounded ${
                              isSelected
                                ? 'bg-white/20 text-white'
                                : isDirect
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {isDirect ? 'Ad-Free' : 'Embed'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeMovie.mediaType === 'tv' && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-white/[0.06]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                        <Tv className="w-3.5 h-3.5 eclipze-accent-text" />
                        Seasons &amp; Episodes {seasonsLoading ? '(Loading all...)' : ''}
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">{activeEpisodesList.length} eps</span>
                    </div>

                    {seasonsData.length > 1 && (
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {seasonsData.map((sg, idx) => (
                          <button
                            key={sg.label}
                            type="button"
                            onClick={() => {
                              setSelectedSeasonIdx(idx);
                              setSelectedEpisodeIdx(0);
                            }}
                            className={`eclipze-important-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                              selectedSeasonIdx === idx
                                ? 'eclipze-accent-bg text-white'
                                : 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {sg.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {activeEpisodesList.length > 12 && (
                      <input
                        type="text"
                        value={episodeFilter}
                        onChange={(e) => setEpisodeFilter(e.target.value)}
                        placeholder="Jump to episode # or title..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-xs"
                      />
                    )}

                    <div className="space-y-1.5 max-h-56 overflow-auto pr-1">
                      {filteredEpisodes.map((ep) => {
                        const actualIdx = activeEpisodesList.findIndex((x) => x.number === ep.number && (x.season || 1) === (ep.season || 1));
                        const active = actualIdx === selectedEpisodeIdx;
                        return (
                          <button
                            key={`${ep.season || 1}-${ep.number}`}
                            onClick={() => {
                              setPlayingTrailer(false);
                              setSelectedEpisodeIdx(Math.max(0, actualIdx));
                            }}
                            className={`eclipze-important-btn w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between ${
                              active
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className="truncate">{ep.title}</span>
                            <span className="font-mono text-[11px] opacity-80 shrink-0 ml-2">{ep.duration}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Billboard + Horizontal Rows */}
        {!activeMovie && featuredMovie && !searchQuery && selectedGenre === 'All' && (
          <>
            <section className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-white/10 min-h-[340px] flex items-end shadow-2xl bg-gradient-to-br from-rose-950 via-[#121222] to-[#080810]">
              {!backdropFailed && (featuredMovie.backdrop || featuredMovie.poster) && (
                <img
                  src={resolvePosterSrc(featuredMovie.backdrop || featuredMovie.poster)}
                  alt={featuredMovie.title}
                  referrerPolicy="no-referrer"
                  onError={() => setBackdropFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/65 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
              <div className="relative z-10 p-6 sm:p-10 max-w-2xl space-y-3">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-600 text-white text-[10px] font-bold uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" />
                  {featuredMovie.isAnime ? 'Trending Anime' : 'Featured Premiere'} · {featuredMovie.year} · ★ {featuredMovie.rating}
                </div>
                <h2 className="text-3xl sm:text-5xl font-black text-white text-balance">{featuredMovie.title}</h2>
                <p className="text-xs sm:text-sm text-slate-200 line-clamp-2 leading-relaxed">{featuredMovie.synopsis}</p>
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => openMovie(featuredMovie)}
                    className="eclipze-important-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Play Now
                  </button>
                  <button
                    onClick={() => toggleWatchlist(featuredMovie.id)}
                    className="eclipze-important-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold backdrop-blur-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    {watchlist.includes(featuredMovie.id) ? 'Saved in Watchlist' : '+ My List'}
                  </button>
                  {onShareMovie && (
                    <button
                      onClick={() => onShareMovie(featuredMovie)}
                      className="eclipze-important-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold backdrop-blur-sm"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Share
                    </button>
                  )}
                </div>
              </div>
            </section>

            {netflixRows.map((row) => (
              <section key={row.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5 shrink-0">
                      {row.title}
                      <ChevronRight className="w-4 h-4 text-rose-500" />
                    </h2>
                    {row.subtitle && (
                      <span className="text-xs text-slate-500 dark:text-slate-400 truncate">{row.subtitle}</span>
                    )}
                  </div>
                </div>
                <div className="flex gap-4 overflow-x-auto pb-2">
                  {row.items.map((mv) => renderPosterCard(mv, true, row.id === 'continue'))}
                </div>
              </section>
            ))}
          </>
        )}

        {/* Full Filterable Catalog Grid */}
        {!activeMovie && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {contentMode === 'cinema' ? (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 min-w-0 flex-1">
                  {[...GENRES, `Watchlist (${watchlist.length})`].map((g) => {
                    const value = g.startsWith('Watchlist') ? 'Watchlist' : g;
                    return (
                      <button
                        key={g}
                        onClick={() => {
                          setSelectedGenre(value);
                          setVisibleLimit(24);
                        }}
                        className={`eclipze-important-btn px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          selectedGenre === value
                            ? 'bg-rose-600 text-white'
                            : 'bg-white dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 min-w-0 flex-1">
                  {['All', 'Action', 'Adventure', 'Fantasy', 'Comedy', 'Drama', 'Sci-Fi', 'Watchlist'].map((g) => (
                    <button
                      key={g}
                      onClick={() => {
                        setSelectedGenre(g);
                        setVisibleLimit(24);
                      }}
                      className={`eclipze-important-btn px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selectedGenre === g
                          ? 'eclipze-accent-bg text-white'
                          : 'bg-white dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                      }`}
                    >
                      {g === 'Watchlist' ? `Watchlist (${watchlist.length})` : g}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 shrink-0 text-xs">
                <select
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value as 'all' | 'direct' | 'movies' | 'series')}
                  aria-label="Filter by format"
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200"
                >
                  <option value="all">All Formats</option>
                  <option value="direct">Ad-Free Direct</option>
                  <option value="movies">Movies Only</option>
                  <option value="series">Series Only</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'default' | 'newest' | 'rating' | 'title')}
                  aria-label="Sort titles"
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200"
                >
                  <option value="default">Sort: Featured</option>
                  <option value="newest">Sort: Newest</option>
                  <option value="rating">Sort: Top Rated</option>
                  <option value="title">Sort: A–Z</option>
                </select>
                {(selectedGenre !== 'All' || sourceFilter !== 'all' || sortBy !== 'default' || searchResults !== null) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGenre('All');
                      setSourceFilter('all');
                      setSortBy('default');
                      setSearchQuery('');
                      setSearchResults(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="aspect-[3/4] rounded-2xl bg-slate-200 dark:bg-white/5" />
                ))}
              </div>
            ) : filteredMovies.length === 0 ? (
              <div className="p-10 text-center rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08]">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No titles matched this filter. Try searching any movie, anime, or TV series above!
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {filteredMovies.slice(0, visibleLimit).map((movie) => renderPosterCard(movie))}
                </div>
                {filteredMovies.length > visibleLimit && (
                  <div className="flex justify-center pt-2">
                    <button
                      onClick={() => setVisibleLimit((l) => l + 24)}
                      className="eclipze-important-btn px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                    >
                      Load More Titles ({filteredMovies.length - visibleLimit} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>

      {/* Add Custom Stream Modal */}
      {showAddCustom && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Add Stream to Cinema</h3>
              <button onClick={() => setShowAddCustom(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddCustomMovie} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g. Custom Movie"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Embed or Direct MP4 URL</label>
                <input
                  type="url"
                  required
                  value={customStreamUrl}
                  onChange={(e) => setCustomStreamUrl(e.target.value)}
                  placeholder="https://play.123embed.net/mv/27205"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Genre</label>
                <select
                  value={customGenre}
                  onChange={(e) => setCustomGenre(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none"
                >
                  {['Sci-Fi', 'Action', 'Animation', 'Drama', 'Comedy'].map((g) => (
                    <option key={g} value={g} className="bg-white dark:bg-slate-900">{g}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCustom(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white"
                >
                  Add &amp; Play
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
