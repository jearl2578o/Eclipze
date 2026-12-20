import { MusicTrack } from '../types/proxy';

export const MUSIC_TASTE_STORAGE_KEY = 'eclipse_music_taste_v1';

export interface MusicTasteState {
  playCounts: Record<string, number>;
  finishedCounts: Record<string, number>;
  skipCounts: Record<string, number>;
  saveCounts: Record<string, number>;
  lastPlayedAt: Record<string, number>;
  likedAt: Record<string, number>;
  notInterestedIds: string[];
  artistScores: Record<string, number>;
  genreScores: Record<string, number>;
  moodScores: Record<string, number>;
  bpmSum: number;
  bpmCount: number;
  recentIds: string[];
  updatedAt: number;
}

const DEFAULT_TASTE_STATE: MusicTasteState = {
  playCounts: {},
  finishedCounts: {},
  skipCounts: {},
  saveCounts: {},
  lastPlayedAt: {},
  likedAt: {},
  notInterestedIds: [],
  artistScores: {},
  genreScores: {},
  moodScores: {},
  bpmSum: 0,
  bpmCount: 0,
  recentIds: [],
  updatedAt: 0,
};

function normalizeKey(value?: string): string {
  return (value || '').trim().toLowerCase();
}

const NON_MUSIC_TITLE_RE =
  /(#shorts?\b|youtube shorts|\bpodcast\b|\bfull episode\b|\bgameplay\b|\blet'?s play\b|\bwalkthrough\b|\bplaythrough\b|\bvlog\b|\bunboxing\b|\breaction video\b|\bbreaking news\b|\bnews update\b|\bcomedy sketch\b|\btutorial\b|\bmirror's edge|\bstream vod\b)/i;

/**
 * Client-side strict music guard: guarantees Shorts (<=60s or #shorts) and
 * non-music clutter never leak into Music Home, Quick Picks, Radio, or Samples.
 */
export function isMusicTrackValid(track?: MusicTrack | null): boolean {
  if (!track || !track.id || !track.title) return false;
  if (NON_MUSIC_TITLE_RE.test(track.title) || NON_MUSIC_TITLE_RE.test(track.artist || '')) {
    return false;
  }
  if (typeof track.durationSec === 'number' && track.durationSec > 0) {
    if (track.durationSec <= 60 || track.durationSec > 1200) return false;
  }
  const dur = (track.duration || '').trim().toUpperCase();
  if (dur === 'LIVE' || dur === 'SHORT') return false;
  if (/^0:\d{1,2}$/.test(dur)) {
    const secs = Number(dur.split(':')[1] || 0);
    if (secs <= 60) return false;
  }
  return true;
}

export function loadMusicTaste(): MusicTasteState {
  if (typeof window === 'undefined') return { ...DEFAULT_TASTE_STATE };
  try {
    const raw = localStorage.getItem(MUSIC_TASTE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TASTE_STATE };
    const parsed = JSON.parse(raw) as Partial<MusicTasteState>;
    return {
      playCounts: parsed.playCounts && typeof parsed.playCounts === 'object' ? parsed.playCounts : {},
      finishedCounts: parsed.finishedCounts && typeof parsed.finishedCounts === 'object' ? parsed.finishedCounts : {},
      skipCounts: parsed.skipCounts && typeof parsed.skipCounts === 'object' ? parsed.skipCounts : {},
      saveCounts: parsed.saveCounts && typeof parsed.saveCounts === 'object' ? parsed.saveCounts : {},
      lastPlayedAt: parsed.lastPlayedAt && typeof parsed.lastPlayedAt === 'object' ? parsed.lastPlayedAt : {},
      likedAt: parsed.likedAt && typeof parsed.likedAt === 'object' ? parsed.likedAt : {},
      notInterestedIds: Array.isArray(parsed.notInterestedIds) ? parsed.notInterestedIds : [],
      artistScores: parsed.artistScores && typeof parsed.artistScores === 'object' ? parsed.artistScores : {},
      genreScores: parsed.genreScores && typeof parsed.genreScores === 'object' ? parsed.genreScores : {},
      moodScores: parsed.moodScores && typeof parsed.moodScores === 'object' ? parsed.moodScores : {},
      bpmSum: typeof parsed.bpmSum === 'number' ? parsed.bpmSum : 0,
      bpmCount: typeof parsed.bpmCount === 'number' ? parsed.bpmCount : 0,
      recentIds: Array.isArray(parsed.recentIds) ? parsed.recentIds.slice(0, 40) : [],
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return { ...DEFAULT_TASTE_STATE };
  }
}

export function saveMusicTaste(state: MusicTasteState): MusicTasteState {
  const next: MusicTasteState = {
    ...state,
    recentIds: state.recentIds.slice(0, 40),
    notInterestedIds: Array.from(new Set(state.notInterestedIds)).slice(0, 200),
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(MUSIC_TASTE_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

function bumpScore(map: Record<string, number>, key: string | undefined, delta: number): Record<string, number> {
  const k = normalizeKey(key);
  if (!k) return map;
  const current = map[k] || 0;
  const clamped = Math.max(-35, Math.min(80, Number((current + delta).toFixed(2))));
  return { ...map, [k]: clamped };
}

export function recordTrackPlay(track: MusicTrack, prev?: MusicTasteState): MusicTasteState {
  const base = prev || loadMusicTaste();
  return saveMusicTaste({
    ...base,
    playCounts: { ...base.playCounts, [track.id]: (base.playCounts[track.id] || 0) + 1 },
    lastPlayedAt: { ...base.lastPlayedAt, [track.id]: Date.now() },
    artistScores: bumpScore(base.artistScores, track.artist, 1.5),
    genreScores: bumpScore(base.genreScores, track.genre, 1.0),
    moodScores: bumpScore(base.moodScores, track.mood, 1.0),
    recentIds: [track.id, ...base.recentIds.filter((id) => id !== track.id)].slice(0, 40),
  });
}

// Completion (>80% listened) & repeat listen carry the highest positive weight
export function recordTrackComplete(track: MusicTrack, prev?: MusicTasteState): MusicTasteState {
  const base = prev || loadMusicTaste();
  const nextFinished = (base.finishedCounts[track.id] || 0) + 1;
  const repeatMult = nextFinished >= 2 ? 1.35 : 1;
  return saveMusicTaste({
    ...base,
    finishedCounts: { ...base.finishedCounts, [track.id]: nextFinished },
    lastPlayedAt: { ...base.lastPlayedAt, [track.id]: Date.now() },
    artistScores: bumpScore(base.artistScores, track.artist, 4.5 * repeatMult),
    genreScores: bumpScore(base.genreScores, track.genre, 3.0 * repeatMult),
    moodScores: bumpScore(base.moodScores, track.mood, 2.5 * repeatMult),
    bpmSum: track.bpm ? base.bpmSum + track.bpm : base.bpmSum,
    bpmCount: track.bpm ? base.bpmCount + 1 : base.bpmCount,
  });
}

export function recordTrackLike(track: MusicTrack, isNowLiked: boolean, prev?: MusicTasteState): MusicTasteState {
  const base = prev || loadMusicTaste();
  const sign = isNowLiked ? 1 : -0.7;
  const nextLikedAt = { ...base.likedAt };
  if (isNowLiked) nextLikedAt[track.id] = Date.now();
  else delete nextLikedAt[track.id];

  return saveMusicTaste({
    ...base,
    likedAt: nextLikedAt,
    artistScores: bumpScore(base.artistScores, track.artist, 4.5 * sign),
    genreScores: bumpScore(base.genreScores, track.genre, 3.0 * sign),
    moodScores: bumpScore(base.moodScores, track.mood, 2.5 * sign),
    bpmSum: isNowLiked && track.bpm ? base.bpmSum + track.bpm : base.bpmSum,
    bpmCount: isNowLiked && track.bpm ? base.bpmCount + 1 : base.bpmCount,
  });
}

export function recordPlaylistSave(track: MusicTrack, prev?: MusicTasteState): MusicTasteState {
  const base = prev || loadMusicTaste();
  return saveMusicTaste({
    ...base,
    saveCounts: { ...base.saveCounts, [track.id]: (base.saveCounts[track.id] || 0) + 1 },
    artistScores: bumpScore(base.artistScores, track.artist, 3.5),
    genreScores: bumpScore(base.genreScores, track.genre, 2.5),
    moodScores: bumpScore(base.moodScores, track.mood, 2.0),
    bpmSum: track.bpm ? base.bpmSum + track.bpm : base.bpmSum,
    bpmCount: track.bpm ? base.bpmCount + 1 : base.bpmCount,
  });
}

// Early skip (<30s) immediately drops track & artist affinity
export function recordTrackSkip(track: MusicTrack, prev?: MusicTasteState): MusicTasteState {
  const base = prev || loadMusicTaste();
  return saveMusicTaste({
    ...base,
    skipCounts: { ...base.skipCounts, [track.id]: (base.skipCounts[track.id] || 0) + 1 },
    artistScores: bumpScore(base.artistScores, track.artist, -2.4),
    genreScores: bumpScore(base.genreScores, track.genre, -1.4),
    moodScores: bumpScore(base.moodScores, track.mood, -1.2),
  });
}

export function recordNotInterested(track: MusicTrack, undo = false, prev?: MusicTasteState): MusicTasteState {
  const base = prev || loadMusicTaste();
  const nextIds = undo
    ? base.notInterestedIds.filter((id) => id !== track.id)
    : Array.from(new Set([track.id, ...base.notInterestedIds]));
  const deltaSign = undo ? 1 : -1;
  return saveMusicTaste({
    ...base,
    notInterestedIds: nextIds,
    artistScores: bumpScore(base.artistScores, track.artist, 5.5 * deltaSign),
    genreScores: bumpScore(base.genreScores, track.genre, 3.0 * deltaSign),
    moodScores: bumpScore(base.moodScores, track.mood, 2.5 * deltaSign),
  });
}

export function getPreferredBpm(taste: MusicTasteState): number | null {
  if (!taste.bpmCount) return null;
  return Math.round(taste.bpmSum / taste.bpmCount);
}

export function getTopArtists(taste: MusicTasteState, likedTracks: MusicTrack[], limit = 4): string[] {
  const scores = new Map<string, { display: string; score: number }>();
  for (const [key, val] of Object.entries(taste.artistScores)) {
    if (val > 0) scores.set(key, { display: key, score: val });
  }
  for (const t of likedTracks) {
    const k = normalizeKey(t.artist);
    if (!k) continue;
    const prev = scores.get(k);
    scores.set(k, { display: t.artist, score: (prev?.score || 0) + 5 });
  }
  // Restore capitalized artist display when available in likedTracks
  for (const t of likedTracks) {
    const k = normalizeKey(t.artist);
    const cur = scores.get(k);
    if (cur && cur.display === cur.display.toLowerCase()) {
      cur.display = t.artist;
    }
  }
  return Array.from(scores.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.display);
}

export function getTopGenres(taste: MusicTasteState, likedTracks: MusicTrack[], limit = 4): string[] {
  const scores = new Map<string, number>();
  for (const [k, v] of Object.entries(taste.genreScores)) {
    if (v > 0) scores.set(k, v);
  }
  for (const t of likedTracks) {
    const k = normalizeKey(t.genre);
    if (k) scores.set(k, (scores.get(k) || 0) + 3);
  }
  return Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]) => k);
}

export function scoreTrackForTaste(
  track: MusicTrack,
  taste: MusicTasteState,
  likedIds: Set<string>,
  hiddenIds?: Set<string>
): number {
  if (!isMusicTrackValid(track) || hiddenIds?.has(track.id) || taste.notInterestedIds.includes(track.id)) {
    return -9999;
  }
  let score = 0;
  if (likedIds.has(track.id)) score += 16;

  // Completion (>80%) & repeat listens carry the strongest positive signal
  const finishes = taste.finishedCounts[track.id] || 0;
  const plays = taste.playCounts[track.id] || 0;
  const saves = taste.saveCounts[track.id] || 0;
  const skips = taste.skipCounts[track.id] || 0;

  score += finishes * 6.5;
  if (finishes >= 2) score += 5; // repeat-listen loyalty boost
  score += plays * 1.8;
  score += saves * 4.2;
  score -= skips * 5.5;

  const artistKey = normalizeKey(track.artist);
  const genreKey = normalizeKey(track.genre);
  const moodKey = normalizeKey(track.mood);
  if (artistKey) score += (taste.artistScores[artistKey] || 0) * 1.5;
  if (genreKey) score += (taste.genreScores[genreKey] || 0) * 1.2;
  if (moodKey) score += (taste.moodScores[moodKey] || 0) * 1.0;

  // Similar BPM boost
  const prefBpm = getPreferredBpm(taste);
  if (prefBpm && track.bpm) {
    const diff = Math.abs(prefBpm - track.bpm);
    if (diff <= 12) score += 3.5;
    else if (diff <= 24) score += 1.5;
  }

  // Freshness decay so the exact same track doesn't pin at slot #1 forever after immediate replay
  const recentIdx = taste.recentIds.indexOf(track.id);
  if (recentIdx === 0) score -= 5.5;
  else if (recentIdx > 0 && recentIdx < 4) score -= 2.5;

  return score;
}

export function rankTracksForTaste(
  tracks: MusicTrack[],
  taste: MusicTasteState,
  likedIds: Set<string>,
  hiddenIds?: Set<string>
): MusicTrack[] {
  const seen = new Set<string>();
  const deduped = tracks.filter((t) => {
    if (!isMusicTrackValid(t) || seen.has(t.id)) return false;
    seen.add(t.id);
    if (hiddenIds?.has(t.id) || taste.notInterestedIds.includes(t.id)) return false;
    return true;
  });

  const hasSignal =
    likedIds.size > 0 ||
    Object.keys(taste.playCounts).length > 0 ||
    Object.keys(taste.finishedCounts).length > 0 ||
    Object.keys(taste.saveCounts).length > 0 ||
    Object.keys(taste.artistScores).length > 0 ||
    Object.keys(taste.skipCounts).length > 0;

  if (!hasSignal) return deduped;

  return deduped
    .map((track, idx) => ({
      track,
      score: scoreTrackForTaste(track, taste, likedIds, hiddenIds),
      idx,
    }))
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.25) return b.score - a.score;
      return a.idx - b.idx;
    })
    .map((entry) => entry.track);
}

export function buildRelatedTracks(
  seed: MusicTrack,
  pool: MusicTrack[],
  taste: MusicTasteState,
  likedIds: Set<string>,
  hiddenIds?: Set<string>
): MusicTrack[] {
  const seedArtist = normalizeKey(seed.artist);
  const seedGenre = normalizeKey(seed.genre);
  const seedMood = normalizeKey(seed.mood);
  const seen = new Set<string>([seed.id]);

  return pool
    .filter((t) => {
      if (!isMusicTrackValid(t) || seen.has(t.id)) return false;
      seen.add(t.id);
      if (hiddenIds?.has(t.id) || taste.notInterestedIds.includes(t.id)) return false;
      return true;
    })
    .map((track, idx) => {
      let score = scoreTrackForTaste(track, taste, likedIds, hiddenIds);
      if (normalizeKey(track.artist) === seedArtist) score += 8.5;
      if (seedGenre && normalizeKey(track.genre) === seedGenre) score += 6;
      if (seedMood && normalizeKey(track.mood) === seedMood) score += 5;
      if (seed.bpm && track.bpm && Math.abs(seed.bpm - track.bpm) <= 18) score += 3.0;
      return { track, score, idx };
    })
    .sort((a, b) => (Math.abs(b.score - a.score) > 0.2 ? b.score - a.score : a.idx - b.idx))
    .map((e) => e.track);
}
