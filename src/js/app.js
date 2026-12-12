import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';

import {
  clearMemoryCache,
  getExplorePage,
  getGenres,
  getHomeFeed,
  getMediaDetail,
  getPersonalizedRecommendations,
  getProviders,
  getSeasonEpisodes,
  isUpcoming,
  resolveProviderUrl,
  searchAllWithFilters,
  submitReview,
} from './api.js';
import {
  clearApiSnapshots,
  clearHistory,
  clearRecentSearches,
  getFavorites,
  getHistory,
  getPrefs,
  getUserId,
  pushRecentSearch,
  recordHistory,
  removeFromHistory,
  saveProviderOrder,
  toggleFavorite,
  toggleWatchlist,
  updatePrefs,
} from './store.js';
import {
  esc,
  renderDetailView,
  renderErrorCard,
  renderExploreView,
  renderHomeSkeleton,
  renderHomeView,
  renderLibraryView,
  renderPlayerView,
  renderSettingsView,
} from './views.js';

const appRoot = document.getElementById('app-root');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');
const globalSearchForm = document.getElementById('global-search-form');
const globalSearchInput = document.getElementById('global-search-input');

const state = {
  homeFilter: 'all',
  homeFeed: null,
  exploreMore: [],
  explorePage: 1,
  exploreQuery: '',
  exploreGenre: '',
  exploreYear: '',
  exploreRating: '',
  genres: [],
  libraryTab: 'history',
  detailCache: new Map(),
  autoSwitchTimer: null,
  playerSession: null,
};

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast-pill';
  el.textContent = msg;
  toastRoot.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function closeModal() {
  modalRoot.innerHTML = '';
}

function openTrailerModal(youtubeKey, title) {
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop-close">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <strong>${esc(title)}</strong>
          <button type="button" class="btn-glass" id="modal-close-btn" style="padding:6px 14px;">Close</button>
        </div>
        <div class="video-stage">
          <iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeKey)}?autoplay=1" allow="autoplay; fullscreen" allowfullscreen title="${esc(title)}"></iframe>
        </div>
      </div>
    </div>
  `;
  document.getElementById('modal-close-btn')?.addEventListener('click', closeModal);
  document.getElementById('modal-backdrop-close')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop-close') closeModal();
  });
}

function updateNavActive(section) {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === section);
  });
}

function clearPlayerTimer() {
  if (state.autoSwitchTimer) {
    clearInterval(state.autoSwitchTimer);
    state.autoSwitchTimer = null;
  }
}

function parseRoute() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const query = new URLSearchParams(queryPart || '');
  return { parts, query };
}

async function mountHome() {
  updateNavActive('home');
  if (!state.homeFeed) {
    appRoot.innerHTML = renderHomeSkeleton();
  }
  try {
    const { data } = await getHomeFeed();
    state.homeFeed = data;
    if (!state.exploreMore.length) {
      state.exploreMore = await getExplorePage(1).catch(() => []);
    }

    const seed = getHistory()[0] || getFavorites()[0] || data.trending[0];
    const recommendations = await getPersonalizedRecommendations(seed);

    appRoot.innerHTML = renderHomeView({
      feed: data,
      activeFilter: state.homeFilter,
      recTitle: seed?.title || 'Trending',
      recommendations,
      exploreMore: state.homeFilter === 'all' ? state.exploreMore : [],
    });

    bindHomeEvents();
  } catch (err) {
    appRoot.innerHTML = renderErrorCard(
      'Unable to load catalog',
      err.message || 'Network request failed.',
      'check your connection or reload this page after a few seconds.',
      'retry-route'
    );
  }
}

function bindHomeEvents() {
  document.querySelectorAll('[data-home-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.homeFilter = btn.dataset.homeFilter;
      mountHome();
    });
  });

  document.getElementById('load-more-home-btn')?.addEventListener('click', async () => {
    state.explorePage += 1;
    const more = await getExplorePage(state.explorePage).catch(() => []);
    state.exploreMore = [...state.exploreMore, ...more];
    mountHome();
  });
}

async function mountExplore(queryParams) {
  updateNavActive('explore');
  if (queryParams.has('q')) {
    state.exploreQuery = queryParams.get('q') || '';
    if (state.exploreQuery) pushRecentSearch(state.exploreQuery);
  }
  if (!state.genres.length) {
    state.genres = await getGenres().catch(() => []);
  }

  appRoot.innerHTML = renderExploreView({
    query: state.exploreQuery,
    genreId: state.exploreGenre,
    year: state.exploreYear,
    minRating: state.exploreRating,
    genres: state.genres,
    results: [],
    loading: true,
  });

  try {
    const results = await searchAllWithFilters({
      query: state.exploreQuery,
      genreId: state.exploreGenre,
      year: state.exploreYear,
      minRating: state.exploreRating,
      page: 1,
    });

    appRoot.innerHTML = renderExploreView({
      query: state.exploreQuery,
      genreId: state.exploreGenre,
      year: state.exploreYear,
      minRating: state.exploreRating,
      genres: state.genres,
      results,
      loading: false,
    });
    bindExploreEvents();
  } catch (err) {
    appRoot.innerHTML = renderErrorCard(
      'Search failed',
      err.message,
      'try searching again with a simpler title or check your network.',
      'retry-route'
    );
  }
}

function bindExploreEvents() {
  const form = document.getElementById('explore-search-form');
  const input = document.getElementById('explore-query-input');

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    state.exploreQuery = input?.value.trim() || '';
    if (state.exploreQuery) pushRecentSearch(state.exploreQuery);
    window.location.hash = `#/explore?q=${encodeURIComponent(state.exploreQuery)}`;
  });

  document.getElementById('filter-genre')?.addEventListener('change', (e) => {
    state.exploreGenre = e.target.value;
    mountExplore(new URLSearchParams());
  });
  document.getElementById('filter-year')?.addEventListener('change', (e) => {
    state.exploreYear = e.target.value;
    mountExplore(new URLSearchParams());
  });
  document.getElementById('filter-rating')?.addEventListener('change', (e) => {
    state.exploreRating = e.target.value;
    mountExplore(new URLSearchParams());
  });
  document.getElementById('reset-explore-filters')?.addEventListener('click', () => {
    state.exploreQuery = '';
    state.exploreGenre = '';
    state.exploreYear = '';
    state.exploreRating = '';
    window.location.hash = '#/explore';
  });
  document.getElementById('clear-recent-searches')?.addEventListener('click', () => {
    clearRecentSearches();
    mountExplore(new URLSearchParams());
  });
  document.querySelectorAll('[data-recent-query]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.exploreQuery = btn.dataset.recentQuery;
      window.location.hash = `#/explore?q=${encodeURIComponent(state.exploreQuery)}`;
    });
  });
  document.querySelectorAll('[data-quick-genre]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.exploreGenre = btn.dataset.quickGenre;
      mountExplore(new URLSearchParams());
    });
  });
}

async function fetchDetailWithCache(mediaType, id) {
  const key = `${mediaType}:${id}`;
  if (state.detailCache.has(key)) return state.detailCache.get(key);
  const data = await getMediaDetail(mediaType, id);
  state.detailCache.set(key, data);
  return data;
}

async function mountDetail(mediaType, id, queryParams) {
  updateNavActive('');
  const season = Number(queryParams.get('s') || 1);
  appRoot.innerHTML = `<div class="skeleton-box" style="height:400px;"></div>`;

  try {
    const detail = await fetchDetailWithCache(mediaType, id);
    let episodes = [];
    if (mediaType === 'tv') {
      appRoot.innerHTML = renderDetailView({ detail, selectedSeason: season, episodes: [], loadingEpisodes: true });
      episodes = await getSeasonEpisodes(id, season).catch(() => []);
    }
    appRoot.innerHTML = renderDetailView({ detail, selectedSeason: season, episodes, loadingEpisodes: false });

    document.getElementById('detail-back-btn')?.addEventListener('click', () => history.back());
    document.getElementById('detail-season-select')?.addEventListener('change', (e) => {
      window.location.hash = `#/detail/tv/${id}?s=${e.target.value}`;
    });
    document.getElementById('share-title-btn')?.addEventListener('click', async () => {
      const shareData = { title: `${detail.title} — aloftr+`, url: window.location.href };
      if (navigator.share) {
        await navigator.share(shareData).catch(() => {});
      } else {
        await navigator.clipboard.writeText(window.location.href).catch(() => {});
        showToast('Link copied to clipboard');
      }
    });
  } catch (err) {
    appRoot.innerHTML = renderErrorCard(
      'Could not open title details',
      err.message,
      'try opening the title again or search for it in explore.',
      'retry-route'
    );
  }
}

async function mountPlayer(mediaType, id, queryParams) {
  updateNavActive('');
  clearPlayerTimer();
  const season = Number(queryParams.get('s') || 1);
  const episode = Number(queryParams.get('e') || 1);
  const reqServer = Number(queryParams.get('srv') || 0);
  appRoot.innerHTML = `<div class="skeleton-box" style="aspect-ratio:16/9;"></div>`;

  try {
    const [detail, providers] = await Promise.all([
      fetchDetailWithCache(mediaType, id),
      getProviders(),
    ]);
    const episodes = mediaType === 'tv' ? await getSeasonEpisodes(id, season).catch(() => []) : [];
    const safeIndex = reqServer >= 0 && reqServer < providers.length ? reqServer : 0;

    if (!isUpcoming(detail)) {
      const currentEp = episodes.find((e) => Number(e.episode_number) === episode);
      recordHistory({
        ...detail,
        season,
        episode,
        episodeName: currentEp?.name || '',
      });
    }

    state.playerSession = {
      detail,
      providers,
      providerIndex: safeIndex,
      season,
      episode,
      episodes,
      errorCountdown: null,
    };

    renderAndBindPlayer();
  } catch (err) {
    appRoot.innerHTML = renderErrorCard(
      'Player failed to initialize',
      err.message,
      'switch servers or reload the page to retry.',
      'retry-route'
    );
  }
}

function renderAndBindPlayer() {
  const s = state.playerSession;
  if (!s) return;
  const provider = s.providers[s.providerIndex];
  const embedUrl = provider
    ? resolveProviderUrl(provider, {
        mediaType: s.detail.mediaType,
        id: s.detail.id,
        season: s.season,
        episode: s.episode,
      })
    : '';

  appRoot.innerHTML = renderPlayerView({
    ...s,
    embedUrl,
  });

  document.querySelectorAll('[data-select-server]').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearPlayerTimer();
      s.providerIndex = Number(btn.dataset.selectServer);
      s.errorCountdown = null;
      renderAndBindPlayer();
    });
  });

  document.getElementById('report-stream-error-btn')?.addEventListener('click', () => {
    if (s.providers.length <= 1) {
      showToast("Just change the server and you're good to go!");
      return;
    }
    clearPlayerTimer();
    s.errorCountdown = 5;
    renderAndBindPlayer();
    state.autoSwitchTimer = setInterval(() => {
      if (!state.playerSession) return clearPlayerTimer();
      s.errorCountdown -= 1;
      if (s.errorCountdown <= 0) {
        clearPlayerTimer();
        s.providerIndex = (s.providerIndex + 1) % s.providers.length;
        s.errorCountdown = null;
        showToast(`Switched to ${s.providers[s.providerIndex].name}`);
      }
      renderAndBindPlayer();
    }, 1000);
  });

  document.getElementById('cancel-auto-switch-btn')?.addEventListener('click', () => {
    clearPlayerTimer();
    s.errorCountdown = null;
    renderAndBindPlayer();
  });
}

function mountLibrary() {
  updateNavActive('library');
  appRoot.innerHTML = renderLibraryView(state.libraryTab);

  document.querySelectorAll('[data-library-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.libraryTab = btn.dataset.libraryTab;
      mountLibrary();
    });
  });
  document.getElementById('library-clear-history-btn')?.addEventListener('click', () => {
    clearHistory();
    mountLibrary();
    showToast('Watch history cleared');
  });
  document.querySelectorAll('[data-remove-history]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [type, id] = btn.dataset.removeHistory.split(':');
      removeFromHistory(id, type);
      mountLibrary();
    });
  });
}

async function mountSettings() {
  updateNavActive('settings');
  const providers = await getProviders().catch(() => []);
  appRoot.innerHTML = renderSettingsView(providers);

  document.getElementById('toggle-theme-btn')?.addEventListener('click', () => {
    const cur = getPrefs().theme;
    updatePrefs({ theme: cur === 'dark' ? 'light' : 'dark' });
    mountSettings();
  });

  document.getElementById('setting-region-select')?.addEventListener('change', (e) => {
    updatePrefs({ region: e.target.value });
    clearMemoryCache();
    clearApiSnapshots();
    state.homeFeed = null;
    showToast(`Region updated to ${e.target.value}`);
  });

  document.getElementById('setting-lang-select')?.addEventListener('change', (e) => {
    updatePrefs({ language: e.target.value });
    clearMemoryCache();
    clearApiSnapshots();
    state.homeFeed = null;
    showToast(`Language updated`);
  });

  document.getElementById('toggle-adult-btn')?.addEventListener('click', () => {
    const cur = getPrefs().includeAdult;
    updatePrefs({ includeAdult: !cur });
    clearMemoryCache();
    mountSettings();
  });

  document.querySelectorAll('[data-move-provider]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [dir, rawIdx] = btn.dataset.moveProvider.split(':');
      const idx = Number(rawIdx);
      const nextIdx = dir === 'up' ? idx - 1 : idx + 1;
      if (nextIdx < 0 || nextIdx >= providers.length) return;
      const reordered = [...providers];
      [reordered[idx], reordered[nextIdx]] = [reordered[nextIdx], reordered[idx]];
      saveProviderOrder(reordered.map((p) => p.name));
      clearMemoryCache();
      mountSettings();
      showToast('Server priority saved');
    });
  });

  document.getElementById('clear-cache-btn')?.addEventListener('click', () => {
    clearMemoryCache();
    clearApiSnapshots();
    state.homeFeed = null;
    state.detailCache.clear();
    showToast('Cached feeds cleared');
  });

  document.getElementById('review-submit-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const stars = Number(document.getElementById('review-stars-select')?.value || 5);
    const input = document.getElementById('review-text-input');
    const submitBtn = document.getElementById('review-submit-btn');
    const reviewText = input?.value.trim() || '';
    if (!reviewText) {
      showToast('Please write a short review first');
      return;
    }
    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending...';
    try {
      const resp = await submitReview({ stars, reviewText, userId: getUserId() });
      if (resp.ok) {
        input.value = '';
        showToast('Thanks! Review sent to developer');
      } else {
        showToast(resp.error || 'Could not send review');
      }
    } catch {
      showToast('Network error sending review');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send Feedback';
    }
  });
}

async function handleRoute() {
  clearPlayerTimer();
  const { parts, query } = parseRoute();

  if (parts.length === 0) return mountHome();
  if (parts[0] === 'explore') return mountExplore(query);
  if (parts[0] === 'library') return mountLibrary();
  if (parts[0] === 'settings') return mountSettings();
  if (parts[0] === 'detail' && parts[1] && parts[2]) return mountDetail(parts[1], parts[2], query);
  if (parts[0] === 'play' && parts[1] && parts[2]) return mountPlayer(parts[1], parts[2], query);

  return mountHome();
}

// Global delegated clicks for Watchlist, Favorites, Trailer, and Retry buttons
appRoot.addEventListener('click', (e) => {
  const wlBtn = e.target.closest('[data-toggle-watchlist]');
  if (wlBtn) {
    const [mediaType, idStr] = wlBtn.dataset.toggleWatchlist.split(':');
    const id = Number(idStr);
    const cached = state.detailCache.get(`${mediaType}:${id}`) ||
      [...(state.homeFeed?.trending || []), ...(state.homeFeed?.nowPlaying || []), ...(state.homeFeed?.popularTv || []), ...(state.homeFeed?.upcoming || []), ...state.exploreMore]
        .find((x) => x.id === id && x.mediaType === mediaType);
    if (cached) {
      const added = toggleWatchlist(cached);
      wlBtn.textContent = added ? '✓ In Watchlist' : '+ Watchlist';
      showToast(added ? 'Added to Watchlist' : 'Removed from Watchlist');
    }
    return;
  }

  const favBtn = e.target.closest('[data-toggle-favorite]');
  if (favBtn) {
    const [mediaType, idStr] = favBtn.dataset.toggleFavorite.split(':');
    const id = Number(idStr);
    const cached = state.detailCache.get(`${mediaType}:${id}`);
    if (cached) {
      const added = toggleFavorite(cached);
      favBtn.textContent = added ? '♥ Favorited' : '♡ Favorite';
      showToast(added ? 'Added to Favorites' : 'Removed from Favorites');
    }
    return;
  }

  const trailerBtn = e.target.closest('[data-play-trailer]');
  if (trailerBtn) {
    openTrailerModal(trailerBtn.dataset.playTrailer, trailerBtn.dataset.trailerTitle || 'Trailer');
    return;
  }

  const retryBtn = e.target.closest('[data-action="retry-route"]');
  if (retryBtn) {
    handleRoute();
  }
});

globalSearchForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = globalSearchInput?.value.trim() || '';
  state.exploreQuery = q;
  window.location.hash = `#/explore?q=${encodeURIComponent(q)}`;
});

// Initialize saved theme immediately before first paint
updatePrefs({});
window.addEventListener('hashchange', handleRoute);
handleRoute();
