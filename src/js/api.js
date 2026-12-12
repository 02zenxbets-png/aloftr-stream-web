import {
  getHomeSnapshot,
  getPrefs,
  getProviderOrder,
  saveHomeSnapshot,
} from './store.js';

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';
const CACHE_TTL_MS = 15 * 60 * 1000;
const memoryCache = new Map();
let cachedProviders = null;

export function imgUrl(path, size = 'w500') {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}

export function isUpcoming(item) {
  if (!item) return false;
  if (item.mediaType === 'movie' || item.media_type === 'movie' || (!item.first_air_date && item.release_date)) {
    const s = String(item.status || '');
    if (s === 'In Production' || s === 'Planned' || s === 'Post Production') return true;
  }
  const dateStr = item.releaseDate || item.release_date || item.first_air_date || '';
  if (!dateStr || dateStr.length < 10) return false;
  const today = new Date().toISOString().slice(0, 10);
  return dateStr.slice(0, 10) > today;
}

export function normalizeMedia(raw, forcedType = null) {
  const mediaType = forcedType || raw.media_type || raw.mediaType || (raw.first_air_date || raw.name ? 'tv' : 'movie');
  return {
    ...raw,
    id: Number(raw.id),
    mediaType,
    title: raw.title || raw.name || raw.original_title || raw.original_name || 'Untitled',
    posterPath: raw.poster_path || raw.posterPath || '',
    backdropPath: raw.backdrop_path || raw.backdropPath || '',
    releaseDate: raw.release_date || raw.first_air_date || raw.releaseDate || '',
    voteAverage: Number(raw.vote_average ?? raw.voteAverage ?? 0),
  };
}

async function fetchTmdb(path, params = {}) {
  const prefs = getPrefs();
  const qs = new URLSearchParams({
    path,
    language: prefs.language || 'en-US',
    region: prefs.region || 'IN',
    include_adult: String(Boolean(prefs.includeAdult)),
  });

  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  }

  const cacheKey = qs.toString();
  const hit = memoryCache.get(cacheKey);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
    return hit.data;
  }

  const res = await fetch(`/api/tmdb?${cacheKey}`);
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`TMDB request failed (${res.status}): ${errText.slice(0, 120)}`);
  }
  const data = await res.json();
  memoryCache.set(cacheKey, { ts: Date.now(), data });
  return data;
}

export function clearMemoryCache() {
  memoryCache.clear();
  cachedProviders = null;
}

export async function getHomeFeed({ forceRefresh = false } = {}) {
  if (!forceRefresh) {
    const snap = getHomeSnapshot();
    if (snap) return { data: snap, fromCache: true };
  }

  const [trendingAll, nowPlaying, upcoming, popularTv, topRatedMovies, topRatedTv] = await Promise.all([
    fetchTmdb('3/trending/all/week', { page: 1 }),
    fetchTmdb('3/movie/now_playing', { page: 1 }),
    fetchTmdb('3/movie/upcoming', { page: 1 }),
    fetchTmdb('3/tv/popular', { page: 1 }),
    fetchTmdb('3/movie/top_rated', { page: 1 }),
    fetchTmdb('3/tv/top_rated', { page: 1 }),
  ]);

  const payload = {
    trending: (trendingAll.results || [])
      .filter((x) => x.media_type === 'movie' || x.media_type === 'tv')
      .map((x) => normalizeMedia(x)),
    nowPlaying: (nowPlaying.results || []).map((x) => normalizeMedia(x, 'movie')),
    upcoming: (upcoming.results || [])
      .map((x) => normalizeMedia(x, 'movie'))
      .filter((x) => isUpcoming(x) || x.releaseDate),
    popularTv: (popularTv.results || []).map((x) => normalizeMedia(x, 'tv')),
    topRatedMovies: (topRatedMovies.results || []).map((x) => normalizeMedia(x, 'movie')),
    topRatedTv: (topRatedTv.results || []).map((x) => normalizeMedia(x, 'tv')),
  };

  saveHomeSnapshot(payload);
  return { data: payload, fromCache: false };
}

export async function getExplorePage(page = 1) {
  const [movies, tv] = await Promise.all([
    fetchTmdb('3/discover/movie', { page, sort_by: 'popularity.desc' }),
    fetchTmdb('3/discover/tv', { page, sort_by: 'popularity.desc' }),
  ]);
  const mList = (movies.results || []).map((x) => normalizeMedia(x, 'movie'));
  const tList = (tv.results || []).map((x) => normalizeMedia(x, 'tv'));
  const merged = [];
  const maxLen = Math.max(mList.length, tList.length);
  for (let i = 0; i < maxLen; i++) {
    if (mList[i]) merged.push(mList[i]);
    if (tList[i]) merged.push(tList[i]);
  }
  return merged;
}

export async function getGenres() {
  const [movieGenres, tvGenres] = await Promise.all([
    fetchTmdb('3/genre/movie/list'),
    fetchTmdb('3/genre/tv/list'),
  ]);
  const byId = new Map();
  for (const g of [...(movieGenres.genres || []), ...(tvGenres.genres || [])]) {
    if (!byId.has(g.id)) byId.set(g.id, g.name);
  }
  return Array.from(byId, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function searchAllWithFilters({ query = '', genreId = '', year = '', minRating = '', page = 1 }) {
  const trimmed = query.trim();

  // Unified Movie + Series search without switching tabs
  if (trimmed) {
    const [multiResp, tvFallback] = await Promise.all([
      fetchTmdb('3/search/multi', { query: trimmed, page }),
      fetchTmdb('3/search/tv', { query: trimmed, page }),
    ]);

    const seen = new Set();
    let results = [];
    for (const raw of [...(multiResp.results || []), ...(tvFallback.results || [])]) {
      if (raw.media_type === 'person') continue;
      const norm = normalizeMedia(raw, raw.media_type || (raw.first_air_date ? 'tv' : 'movie'));
      const key = `${norm.mediaType}-${norm.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push(norm);
      }
    }

    if (genreId) {
      const gNum = Number(genreId);
      results = results.filter((item) => (item.genre_ids || []).includes(gNum));
    }
    if (year) {
      results = results.filter((item) => (item.releaseDate || '').startsWith(String(year)));
    }
    if (minRating) {
      results = results.filter((item) => item.voteAverage >= Number(minRating));
    }
    return results;
  }

  // Filter discover across both movies & series simultaneously
  const movieParams = { page, sort_by: 'popularity.desc' };
  const tvParams = { page, sort_by: 'popularity.desc' };
  if (genreId) {
    movieParams.with_genres = genreId;
    tvParams.with_genres = genreId;
  }
  if (year) {
    movieParams.primary_release_year = year;
    tvParams.first_air_date_year = year;
  }
  if (minRating) {
    movieParams['vote_average.gte'] = minRating;
    tvParams['vote_average.gte'] = minRating;
  }

  const [mResp, tResp] = await Promise.all([
    fetchTmdb('3/discover/movie', movieParams),
    fetchTmdb('3/discover/tv', tvParams),
  ]);

  const mList = (mResp.results || []).map((x) => normalizeMedia(x, 'movie'));
  const tList = (tResp.results || []).map((x) => normalizeMedia(x, 'tv'));
  const merged = [];
  const maxLen = Math.max(mList.length, tList.length);
  for (let i = 0; i < maxLen; i++) {
    if (mList[i]) merged.push(mList[i]);
    if (tList[i]) merged.push(tList[i]);
  }
  return merged;
}

export async function getMediaDetail(mediaType, id) {
  const type = mediaType === 'tv' ? 'tv' : 'movie';
  const raw = await fetchTmdb(`3/${type}/${id}`, {
    append_to_response: 'credits,videos,recommendations,similar,reviews,watch/providers',
  });
  return {
    ...normalizeMedia(raw, type),
    recommendations: (raw.recommendations?.results || []).map((x) => normalizeMedia(x, type)),
    similar: (raw.similar?.results || []).map((x) => normalizeMedia(x, type)),
    credits: raw.credits || { cast: [], crew: [] },
    videos: raw.videos?.results || [],
    reviews: raw.reviews?.results || [],
    watchProviders: raw['watch/providers']?.results || {},
  };
}

export async function getSeasonEpisodes(tvId, seasonNumber = 1) {
  const data = await fetchTmdb(`3/tv/${tvId}/season/${seasonNumber}`);
  return data.episodes || [];
}

export async function getPersonalizedRecommendations(seedItem) {
  if (!seedItem) return [];
  const type = seedItem.mediaType === 'tv' ? 'tv' : 'movie';
  try {
    const resp = await fetchTmdb(`3/${type}/${seedItem.id}/recommendations`, { page: 1 });
    return (resp.results || []).slice(0, 14).map((x) => normalizeMedia(x, type));
  } catch {
    return [];
  }
}

export async function getProviders() {
  if (!cachedProviders) {
    const res = await fetch('/api/providers');
    if (!res.ok) throw new Error('Failed to load streaming servers');
    cachedProviders = await res.json();
  }

  const order = getProviderOrder();
  if (!order.length) return cachedProviders;

  const rankMap = new Map(order.map((name, idx) => [name, idx]));
  return [...cachedProviders].sort((a, b) => {
    const ra = rankMap.has(a.name) ? rankMap.get(a.name) : 999;
    const rb = rankMap.has(b.name) ? rankMap.get(b.name) : 999;
    return ra - rb;
  });
}

export function resolveProviderUrl(provider, { mediaType, id, season = 1, episode = 1 }) {
  const template = mediaType === 'tv' ? provider.tvUrl : provider.movieUrl;
  return String(template || '')
    .replaceAll('{tmdb}', String(id))
    .replaceAll('{season}', String(season))
    .replaceAll('{episode}', String(episode));
}

export async function submitReview({ stars, reviewText, userId }) {
  const res = await fetch('/api/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stars, reviewText, userId }),
  });
  return res.json();
}
