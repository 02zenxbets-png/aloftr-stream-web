const KEYS = {
  USER_ID: 'aloftr_user_id_v1',
  PREFS: 'aloftr_prefs_v1',
  HISTORY: 'aloftr_history_v1',
  WATCHLIST: 'aloftr_watchlist_v1',
  FAVORITES: 'aloftr_favorites_v1',
  SEARCHES: 'aloftr_recent_searches_v1',
  PROVIDER_ORDER: 'aloftr_provider_order_v1',
  HOME_SNAPSHOT: 'aloftr_home_snapshot_v1',
};

const DEFAULT_PREFS = {
  theme: 'dark',
  language: 'en-US',
  region: 'IN',
  includeAdult: false,
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getUserId() {
  let uid = localStorage.getItem(KEYS.USER_ID);
  if (!uid) {
    uid = 'ALF-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    localStorage.setItem(KEYS.USER_ID, uid);
  }
  return uid;
}

export function getPrefs() {
  return { ...DEFAULT_PREFS, ...readJson(KEYS.PREFS, {}) };
}

export function updatePrefs(patch) {
  const next = { ...getPrefs(), ...patch };
  writeJson(KEYS.PREFS, next);
  document.documentElement.setAttribute('data-theme', next.theme === 'light' ? 'light' : 'dark');
  return next;
}

export function getHistory() {
  return readJson(KEYS.HISTORY, []);
}

export function recordHistory(entry) {
  const list = getHistory().filter(
    (x) => !(x.id === entry.id && x.mediaType === entry.mediaType)
  );
  list.unshift({
    id: Number(entry.id),
    mediaType: entry.mediaType === 'tv' ? 'tv' : 'movie',
    title: entry.title || entry.name || 'Untitled',
    posterPath: entry.posterPath || entry.poster_path || '',
    backdropPath: entry.backdropPath || entry.backdrop_path || '',
    voteAverage: entry.voteAverage ?? entry.vote_average ?? 0,
    releaseDate: entry.releaseDate || entry.release_date || entry.first_air_date || '',
    season: entry.season || 1,
    episode: entry.episode || 1,
    episodeName: entry.episodeName || '',
    updatedAt: Date.now(),
  });
  writeJson(KEYS.HISTORY, list.slice(0, 60));
}

export function removeFromHistory(id, mediaType) {
  const next = getHistory().filter((x) => !(x.id === Number(id) && x.mediaType === mediaType));
  writeJson(KEYS.HISTORY, next);
  return next;
}

export function clearHistory() {
  localStorage.removeItem(KEYS.HISTORY);
}

function toggleLibraryList(key, item) {
  const list = readJson(key, []);
  const id = Number(item.id);
  const mediaType = item.mediaType === 'tv' ? 'tv' : 'movie';
  const exists = list.some((x) => x.id === id && x.mediaType === mediaType);
  const next = exists
    ? list.filter((x) => !(x.id === id && x.mediaType === mediaType))
    : [
        {
          id,
          mediaType,
          title: item.title || item.name || 'Untitled',
          posterPath: item.posterPath || item.poster_path || '',
          backdropPath: item.backdropPath || item.backdrop_path || '',
          voteAverage: item.voteAverage ?? item.vote_average ?? 0,
          releaseDate: item.releaseDate || item.release_date || item.first_air_date || '',
          addedAt: Date.now(),
        },
        ...list,
      ].slice(0, 120);
  writeJson(key, next);
  return !exists;
}

export function getWatchlist() {
  return readJson(KEYS.WATCHLIST, []);
}

export function isInWatchlist(id, mediaType) {
  return getWatchlist().some((x) => x.id === Number(id) && x.mediaType === mediaType);
}

export function toggleWatchlist(item) {
  return toggleLibraryList(KEYS.WATCHLIST, item);
}

export function getFavorites() {
  return readJson(KEYS.FAVORITES, []);
}

export function isFavorite(id, mediaType) {
  return getFavorites().some((x) => x.id === Number(id) && x.mediaType === mediaType);
}

export function toggleFavorite(item) {
  return toggleLibraryList(KEYS.FAVORITES, item);
}

export function getRecentSearches() {
  return readJson(KEYS.SEARCHES, []);
}

export function pushRecentSearch(query) {
  const q = String(query || '').trim();
  if (!q) return;
  const next = [q, ...getRecentSearches().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 10);
  writeJson(KEYS.SEARCHES, next);
}

export function clearRecentSearches() {
  localStorage.removeItem(KEYS.SEARCHES);
}

export function getProviderOrder() {
  return readJson(KEYS.PROVIDER_ORDER, []);
}

export function saveProviderOrder(names) {
  writeJson(KEYS.PROVIDER_ORDER, names);
}

export function getHomeSnapshot() {
  const snap = readJson(KEYS.HOME_SNAPSHOT, null);
  if (!snap || Date.now() - snap.savedAt > 30 * 60 * 1000) return null;
  return snap.data;
}

export function saveHomeSnapshot(data) {
  writeJson(KEYS.HOME_SNAPSHOT, { savedAt: Date.now(), data });
}

export function clearApiSnapshots() {
  localStorage.removeItem(KEYS.HOME_SNAPSHOT);
}
