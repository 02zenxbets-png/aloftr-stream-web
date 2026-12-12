import { imgUrl, isUpcoming } from './api.js';
import {
  getFavorites,
  getHistory,
  getPrefs,
  getRecentSearches,
  getUserId,
  getWatchlist,
  isFavorite,
  isInWatchlist,
} from './store.js';

export function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fallbackPosterSvg(title) {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450"><rect width="300" height="450" fill="#141B38"/><text x="50%" y="50%" fill="#7C8BB0" font-family="sans-serif" font-size="18" text-anchor="middle">${String(title || 'aloftr+').slice(0, 18)}</text></svg>`
  )}`;
}

export function renderMediaCard(item, { rank = null, isContinue = false } = {}) {
  const upcoming = isUpcoming(item);
  const year = item.releaseDate ? item.releaseDate.slice(0, 4) : '';
  const rating = item.voteAverage ? Number(item.voteAverage).toFixed(1) : '';
  const typeLabel = item.mediaType === 'tv' ? 'SERIES' : 'MOVIE';
  const posterSrc = isContinue
    ? imgUrl(item.backdropPath || item.posterPath, 'w500') || fallbackPosterSvg(item.title)
    : imgUrl(item.posterPath || item.backdropPath, 'w342') || fallbackPosterSvg(item.title);

  const episodeTag = isContinue && item.mediaType === 'tv' ? `S${item.season || 1} · E${item.episode || 1}` : '';

  return `
    <div class="media-card">
      <a href="#/detail/${esc(item.mediaType)}/${esc(item.id)}" aria-label="${esc(item.title)}">
        <div class="${isContinue ? 'continue-wrap' : 'poster-wrap'}">
          <img class="poster-img" loading="lazy" src="${esc(posterSrc)}" alt="${esc(item.title)}" />
          ${
            upcoming
              ? `<span class="card-badge-top card-badge-upcoming">Releasing Soon</span>`
              : `<span class="card-badge-top">${esc(episodeTag || typeLabel)}</span>`
          }
          ${rating && Number(rating) > 0 ? `<span class="card-rating">★ ${esc(rating)}</span>` : ''}
          ${rank ? `<span class="rank-num">${rank}</span>` : ''}
        </div>
        ${isContinue ? '<div class="progress-track"><div class="progress-fill" style="width:48%"></div></div>' : ''}
        <div class="card-body">
          <h3 class="card-title">${esc(item.title)}</h3>
          <div class="card-meta">
            <span>${esc(upcoming && item.releaseDate ? item.releaseDate : year || typeLabel)}</span>
            <span>${esc(item.mediaType === 'tv' ? 'TV' : 'Film')}</span>
          </div>
        </div>
      </a>
    </div>
  `;
}

export function renderErrorCard(title, message, fixHint, retryAction = '') {
  return `
    <div class="error-banner" role="alert">
      <strong>${esc(title)}</strong>
      <p style="margin:6px 0 0;color:var(--text-secondary)">${esc(message)}</p>
      <p class="error-fix-hint">fix: ${esc(fixHint).toLowerCase()}</p>
      ${
        retryAction
          ? `<button type="button" class="btn-glass" style="margin-top:10px" data-action="${esc(retryAction)}">Retry</button>`
          : ''
      }
    </div>
  `;
}

export function renderHomeSkeleton() {
  return `
    <div class="skeleton-box" style="height:420px;margin-bottom:28px;"></div>
    <div class="media-grid">
      ${Array.from({ length: 12 })
        .map(() => `<div class="skeleton-box" style="aspect-ratio:2/3;"></div>`)
        .join('')}
    </div>
  `;
}

export function renderHomeView({ feed, activeFilter, recTitle, recommendations, exploreMore }) {
  const history = getHistory();
  let heroPool = feed.trending;
  if (activeFilter === 'movie') heroPool = feed.nowPlaying;
  else if (activeFilter === 'tv') heroPool = feed.popularTv;
  else if (activeFilter === 'upcoming') heroPool = feed.upcoming;

  const hero = heroPool[0] || feed.trending[0];
  const heroUpcoming = isUpcoming(hero);
  const heroInWatchlist = hero ? isInWatchlist(hero.id, hero.mediaType) : false;

  const showMovies = activeFilter === 'all' || activeFilter === 'movie';
  const showTv = activeFilter === 'all' || activeFilter === 'tv';
  const showUpcoming = activeFilter === 'all' || activeFilter === 'upcoming';

  return `
    <div class="pill-bar" role="tablist" aria-label="Category filter">
      ${[
        { id: 'all', label: 'All Titles' },
        { id: 'movie', label: 'Movies' },
        { id: 'tv', label: 'Series' },
        { id: 'upcoming', label: 'Upcoming' },
      ]
        .map(
          (p) => `<button type="button" class="filter-pill ${activeFilter === p.id ? 'active' : ''}" data-home-filter="${p.id}">${p.label}</button>`
        )
        .join('')}
    </div>

    ${
      hero
        ? `
      <section class="hero-card" aria-label="Featured Highlight">
        <img class="hero-backdrop" src="${esc(imgUrl(hero.backdropPath || hero.posterPath, 'w1280'))}" alt="${esc(hero.title)}" />
        <div class="hero-scrim"></div>
        <div class="hero-content">
          <span class="hero-eyebrow">${heroUpcoming ? 'Releasing Soon' : `Featured ${hero.mediaType === 'tv' ? 'Series' : 'Movie'}`}</span>
          <h1 class="hero-title">${esc(hero.title)}</h1>
          <div class="hero-meta">
            ${hero.voteAverage ? `<span>★ ${Number(hero.voteAverage).toFixed(1)}</span>` : ''}
            ${hero.releaseDate ? `<span>• ${esc(hero.releaseDate.slice(0, 4))}</span>` : ''}
            <span>• ${hero.mediaType === 'tv' ? 'TV Series' : 'Movie'}</span>
          </div>
          <p class="hero-overview">${esc(hero.overview || 'Stream in HD across multiple fast servers on aloftr+.')}</p>
          <div class="btn-row">
            ${
              heroUpcoming
                ? `<button type="button" class="btn-primary" disabled>Releasing Soon${hero.releaseDate ? ` · ${esc(hero.releaseDate)}` : ''}</button>`
                : `<a href="#/play/${esc(hero.mediaType)}/${esc(hero.id)}" class="btn-primary">▶ Watch Now</a>`
            }
            <button type="button" class="btn-glass" data-toggle-watchlist="${esc(hero.mediaType)}:${esc(hero.id)}">
              ${heroInWatchlist ? '✓ In Watchlist' : '+ Watchlist'}
            </button>
            <a href="#/detail/${esc(hero.mediaType)}/${esc(hero.id)}" class="btn-glass">Details</a>
          </div>
        </div>
      </section>
    `
        : ''
    }

    ${
      history.length && activeFilter === 'all'
        ? `
      <section class="section-block">
        <div class="section-header">
          <h2 class="section-title">Continue Watching</h2>
          <a href="#/library" class="section-sub">Open History →</a>
        </div>
        <div class="rail-scroll wide-cards">
          ${history.slice(0, 10).map((item) => renderMediaCard(item, { isContinue: true })).join('')}
        </div>
      </section>
    `
        : ''
    }

    ${
      recommendations.length && activeFilter === 'all'
        ? `
      <section class="section-block">
        <div class="section-header">
          <h2 class="section-title">Recommended Because You Liked ${esc(recTitle)}</h2>
        </div>
        <div class="rail-scroll">
          ${recommendations.map((item) => renderMediaCard(item)).join('')}
        </div>
      </section>
    `
        : ''
    }

    ${
      activeFilter === 'all'
        ? `
      <section class="section-block">
        <div class="section-header">
          <h2 class="section-title">Trending Now</h2>
          <span class="section-sub">Top Picks This Week</span>
        </div>
        <div class="rail-scroll">
          ${feed.trending.slice(0, 12).map((item, idx) => renderMediaCard(item, { rank: idx < 5 ? idx + 1 : null })).join('')}
        </div>
      </section>
    `
        : ''
    }

    ${
      showMovies
        ? `
      <section class="section-block">
        <div class="section-header"><h2 class="section-title">Now Playing Movies</h2></div>
        <div class="rail-scroll">${feed.nowPlaying.map((x) => renderMediaCard(x)).join('')}</div>
      </section>
      <section class="section-block">
        <div class="section-header"><h2 class="section-title">Top Rated Movies</h2></div>
        <div class="rail-scroll">${feed.topRatedMovies.map((x) => renderMediaCard(x)).join('')}</div>
      </section>
    `
        : ''
    }

    ${
      showTv
        ? `
      <section class="section-block">
        <div class="section-header"><h2 class="section-title">Popular TV Series</h2></div>
        <div class="rail-scroll">${feed.popularTv.map((x) => renderMediaCard(x)).join('')}</div>
      </section>
      <section class="section-block">
        <div class="section-header"><h2 class="section-title">Top Rated Series</h2></div>
        <div class="rail-scroll">${feed.topRatedTv.map((x) => renderMediaCard(x)).join('')}</div>
      </section>
    `
        : ''
    }

    ${
      showUpcoming && feed.upcoming.length
        ? `
      <section class="section-block">
        <div class="section-header">
          <h2 class="section-title">Upcoming Releases</h2>
          <span class="section-sub">Playback unlocks on release date</span>
        </div>
        <div class="rail-scroll">${feed.upcoming.map((x) => renderMediaCard(x)).join('')}</div>
      </section>
    `
        : ''
    }

    ${
      exploreMore.length
        ? `
      <section class="section-block">
        <div class="section-header"><h2 class="section-title">Explore More</h2></div>
        <div class="media-grid">${exploreMore.map((x) => renderMediaCard(x)).join('')}</div>
        <div style="margin-top:20px;text-align:center;">
          <button type="button" class="btn-glass" id="load-more-home-btn">Load More Titles</button>
        </div>
      </section>
    `
        : ''
    }
  `;
}

export function renderExploreView({ query, genreId, year, minRating, genres, results, loading }) {
  const recent = getRecentSearches();
  const quickCategories = [
    { id: 28, name: 'Action & Adventure' },
    { id: 10765, name: 'Sci-Fi & Fantasy' },
    { id: 35, name: 'Comedy' },
    { id: 18, name: 'Drama' },
    { id: 16, name: 'Animation' },
    { id: 80, name: 'Mystery & Crime' },
  ];

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 18 }, (_, i) => currentYear - i);

  return `
    <div class="section-header">
      <h1 class="section-title" style="font-size:1.5rem">Explore Movies &amp; Series</h1>
      <span class="section-sub">Unified search across films &amp; shows</span>
    </div>

    <form id="explore-search-form" class="explore-search-bar" role="search">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" stroke-linecap="round" />
      </svg>
      <input id="explore-query-input" type="search" value="${esc(query)}" placeholder="Search any movie or series name..." autocomplete="off" />
      <button type="submit" class="btn-primary" style="padding:8px 18px;font-size:0.86rem;">Search</button>
    </form>

    <div class="filter-grid">
      <select id="filter-genre" class="glass-select" aria-label="Genre filter">
        <option value="">All Genres</option>
        ${genres.map((g) => `<option value="${g.id}" ${String(genreId) === String(g.id) ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}
      </select>
      <select id="filter-year" class="glass-select" aria-label="Release year">
        <option value="">Any Year</option>
        ${years.map((y) => `<option value="${y}" ${String(year) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
      </select>
      <select id="filter-rating" class="glass-select" aria-label="Minimum rating">
        <option value="">Any Rating</option>
        <option value="8" ${minRating === '8' ? 'selected' : ''}>8.0+ ★</option>
        <option value="7" ${minRating === '7' ? 'selected' : ''}>7.0+ ★</option>
        <option value="6" ${minRating === '6' ? 'selected' : ''}>6.0+ ★</option>
      </select>
      ${
        query || genreId || year || minRating
          ? `<button type="button" class="filter-pill" id="reset-explore-filters">Reset Filters</button>`
          : ''
      }
    </div>

    ${
      recent.length
        ? `
      <div class="section-block" style="margin-bottom:18px;">
        <div class="section-header" style="margin-bottom:8px;">
          <span class="section-sub">Recent Searches</span>
          <button type="button" class="section-sub" id="clear-recent-searches">Clear</button>
        </div>
        <div class="pill-bar" style="margin-bottom:0;">
          ${recent.map((r) => `<button type="button" class="filter-pill" data-recent-query="${esc(r)}">${esc(r)}</button>`).join('')}
        </div>
      </div>
    `
        : ''
    }

    ${
      !query && !genreId && !year && !minRating
        ? `
      <div class="category-cards-grid">
        ${quickCategories
          .map(
            (c) => `<button type="button" class="category-tile" data-quick-genre="${c.id}"><span>${esc(c.name)}</span><span>→</span></button>`
          )
          .join('')}
      </div>
    `
        : ''
    }

    ${
      loading
        ? `<div class="media-grid">${Array.from({ length: 10 }).map(() => `<div class="skeleton-box" style="aspect-ratio:2/3;"></div>`).join('')}</div>`
        : results.length
          ? `<div class="media-grid">${results.map((x) => renderMediaCard(x)).join('')}</div>`
          : `<div class="panel-card"><p>No matching movies or series found.</p><p class="error-fix-hint">fix: try a shorter keyword or clear the year/rating filters above.</p></div>`
    }
  `;
}

export function renderDetailView({ detail, selectedSeason, episodes, loadingEpisodes }) {
  const upcoming = isUpcoming(detail);
  const inWatchlist = isInWatchlist(detail.id, detail.mediaType);
  const fav = isFavorite(detail.id, detail.mediaType);
  const trailer = (detail.videos || []).find((v) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser'));
  const cast = (detail.credits?.cast || []).slice(0, 14);
  const seasons = (detail.seasons || []).filter((s) => s.season_number >= 1);
  const related = [...(detail.recommendations || []), ...(detail.similar || [])].slice(0, 14);

  const prefs = getPrefs();
  const regionProviders = detail.watchProviders?.[prefs.region || 'IN']?.flatrate || detail.watchProviders?.US?.flatrate || [];

  return `
    <div style="margin-bottom:14px;">
      <button type="button" class="btn-glass" id="detail-back-btn">← Back</button>
    </div>

    <section class="detail-hero">
      <img class="detail-backdrop" src="${esc(imgUrl(detail.backdropPath || detail.posterPath, 'w1280'))}" alt="" />
      <div class="hero-scrim"></div>
      <div class="detail-layout">
        <img class="detail-poster" src="${esc(imgUrl(detail.posterPath, 'w500'))}" alt="${esc(detail.title)}" />
        <div>
          <h1 class="hero-title">${esc(detail.title)}</h1>
          <div class="hero-meta">
            ${detail.voteAverage ? `<span>★ ${Number(detail.voteAverage).toFixed(1)}</span>` : ''}
            ${detail.releaseDate ? `<span>• ${esc(detail.releaseDate)}</span>` : ''}
            ${detail.runtime ? `<span>• ${detail.runtime}m</span>` : ''}
            ${detail.number_of_seasons ? `<span>• ${detail.number_of_seasons} Seasons</span>` : ''}
          </div>
          <div class="genre-chips">
            ${(detail.genres || []).map((g) => `<span class="genre-chip">${esc(g.name)}</span>`).join('')}
          </div>
          <p style="line-height:1.6;color:#E2E8F0;max-width:74ch;margin-bottom:18px;">${esc(detail.overview || 'No synopsis available.')}</p>
          <div class="btn-row">
            ${
              upcoming
                ? `<button type="button" class="btn-primary" disabled>Releasing Soon${detail.releaseDate ? ` · ${esc(detail.releaseDate)}` : ''}</button>`
                : `<a href="#/play/${esc(detail.mediaType)}/${esc(detail.id)}${detail.mediaType === 'tv' ? `?s=${selectedSeason}&e=1` : ''}" class="btn-primary">▶ ${detail.mediaType === 'tv' ? `Play S${selectedSeason} · E1` : 'Play Movie'}</a>`
            }
            ${
              trailer
                ? `<button type="button" class="btn-glass" data-play-trailer="${esc(trailer.key)}" data-trailer-title="${esc(detail.title)} Trailer">▶ Trailer</button>`
                : ''
            }
            <button type="button" class="btn-glass" data-toggle-watchlist="${esc(detail.mediaType)}:${esc(detail.id)}">${inWatchlist ? '✓ Watchlist' : '+ Watchlist'}</button>
            <button type="button" class="btn-glass" data-toggle-favorite="${esc(detail.mediaType)}:${esc(detail.id)}">${fav ? '♥ Favorited' : '♡ Favorite'}</button>
            <button type="button" class="btn-glass" id="share-title-btn">Share</button>
          </div>
        </div>
      </div>
    </section>

    ${
      detail.mediaType === 'tv' && seasons.length
        ? `
      <section class="panel-card">
        <div class="section-header">
          <h2 class="section-title">Episodes</h2>
          <select id="detail-season-select" class="glass-select" aria-label="Select season">
            ${seasons.map((s) => `<option value="${s.season_number}" ${Number(selectedSeason) === Number(s.season_number) ? 'selected' : ''}>Season ${s.season_number} (${s.episode_count} eps)</option>`).join('')}
          </select>
        </div>
        ${
          loadingEpisodes
            ? `<div class="skeleton-box" style="height:120px;"></div>`
            : `
          <div class="episodes-list">
            ${episodes
              .map(
                (ep) => `
              <a href="#/play/tv/${esc(detail.id)}?s=${selectedSeason}&e=${ep.episode_number}" class="episode-card">
                <img class="episode-thumb" loading="lazy" src="${esc(imgUrl(ep.still_path || detail.backdropPath, 'w300'))}" alt="${esc(ep.name)}" />
                <div style="min-width:0;">
                  <div style="font-size:0.78rem;color:var(--pastel-pink);font-weight:700;">Episode ${ep.episode_number}</div>
                  <div style="font-weight:700;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(ep.name || `Episode ${ep.episode_number}`)}</div>
                  <div style="font-size:0.76rem;color:var(--text-muted);margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${esc(ep.overview || '')}</div>
                </div>
              </a>
            `
              )
              .join('')}
          </div>
        `
        }
      </section>
    `
        : ''
    }

    ${
      cast.length
        ? `
      <section class="section-block">
        <div class="section-header"><h2 class="section-title">Cast</h2></div>
        <div class="cast-row">
          ${cast
            .map(
              (c) => `
            <div class="cast-item">
              <img class="cast-avatar" loading="lazy" src="${esc(imgUrl(c.profile_path, 'w185') || fallbackPosterSvg(c.name))}" alt="${esc(c.name)}" />
              <div style="font-size:0.8rem;font-weight:600;">${esc(c.name)}</div>
              <div style="font-size:0.72rem;color:var(--text-muted);">${esc(c.character || '')}</div>
            </div>
          `
            )
            .join('')}
        </div>
      </section>
    `
        : ''
    }

    ${
      regionProviders.length
        ? `
      <section class="panel-card">
        <div class="section-header"><h2 class="section-title">Official Platforms (${esc(prefs.region || 'IN')})</h2></div>
        <div class="genre-chips">
          ${regionProviders.map((p) => `<span class="genre-chip">${esc(p.provider_name)}</span>`).join('')}
        </div>
      </section>
    `
        : ''
    }

    ${
      related.length
        ? `
      <section class="section-block">
        <div class="section-header"><h2 class="section-title">More Like This</h2></div>
        <div class="rail-scroll">${related.map((x) => renderMediaCard(x)).join('')}</div>
      </section>
    `
        : ''
    }
  `;
}

export function renderPlayerView({
  detail,
  providers,
  providerIndex,
  embedUrl,
  season,
  episode,
  episodes,
  errorCountdown,
}) {
  const upcoming = isUpcoming(detail);
  const currentProvider = providers[providerIndex];
  const recommended = [...(detail.recommendations || []), ...(detail.similar || [])].slice(0, 12);
  const nextEpisode = detail.mediaType === 'tv' ? episodes.find((e) => Number(e.episode_number) === Number(episode) + 1) : null;

  return `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;flex-wrap:wrap;">
      <a href="#/detail/${esc(detail.mediaType)}/${esc(detail.id)}" class="btn-glass">← Back to ${esc(detail.title)}</a>
      <span class="section-sub">${detail.mediaType === 'tv' ? `Season ${season} · Episode ${episode}` : 'Feature Film'}</span>
    </div>

    ${
      upcoming
        ? renderErrorCard(
            'Releasing Soon',
            `${detail.title} has not been released yet (${detail.releaseDate || 'TBA'}). Streaming starts on release day.`,
            'add this title to your watchlist so you can find it easily on release day.'
          )
        : `
      <div class="player-layout">
        <div>
          <div class="video-stage">
            <iframe
              id="stream-iframe"
              src="${esc(embedUrl)}"
              title="${esc(detail.title)} Player"
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowfullscreen
              referrerpolicy="origin"
            ></iframe>
          </div>

          <div class="player-toolbar">
            <div>
              <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:6px;">Active Server: <strong>${esc(currentProvider?.name || 'Alofter Server')}</strong></div>
              <div class="server-pills">
                ${providers
                  .map(
                    (p, idx) => `<button type="button" class="server-pill ${idx === providerIndex ? 'active' : ''}" data-select-server="${idx}">${esc(p.name)} · ${esc(p.quality || 'HD')}</button>`
                  )
                  .join('')}
              </div>
            </div>
            <div class="btn-row">
              ${
                nextEpisode
                  ? `<a href="#/play/tv/${esc(detail.id)}?s=${season}&e=${nextEpisode.episode_number}" class="btn-primary" style="padding:8px 16px;font-size:0.84rem;">Next Ep (${nextEpisode.episode_number}) →</a>`
                  : ''
              }
              <button type="button" class="btn-glass" id="report-stream-error-btn" style="padding:8px 14px;font-size:0.84rem;">Video not playing?</button>
            </div>
          </div>

          ${
            errorCountdown !== null
              ? `
            <div class="error-banner" role="alert">
              <strong>Just change the server and you're good to go!</strong>
              <p style="margin:6px 0 0;color:var(--text-secondary);">Auto-switching to the next available server in <strong>${errorCountdown}s</strong>... <button type="button" id="cancel-auto-switch-btn" style="text-decoration:underline;color:var(--pastel-pink);font-weight:700;">Cancel</button></p>
              <p class="error-fix-hint">fix: click another server pill above if this stream buffers or shows a blank frame.</p>
            </div>
          `
              : ''
          }

          ${
            detail.mediaType === 'tv' && episodes.length
              ? `
            <section class="panel-card" style="margin-top:18px;">
              <div class="section-header"><h2 class="section-title">Season ${season} Episodes</h2></div>
              <div class="episodes-list">
                ${episodes
                  .map(
                    (ep) => `
                  <a href="#/play/tv/${esc(detail.id)}?s=${season}&e=${ep.episode_number}" class="episode-card ${Number(ep.episode_number) === Number(episode) ? 'active' : ''}">
                    <img class="episode-thumb" loading="lazy" src="${esc(imgUrl(ep.still_path || detail.backdropPath, 'w300'))}" alt="${esc(ep.name)}" />
                    <div style="min-width:0;">
                      <div style="font-size:0.76rem;color:var(--pastel-pink);font-weight:700;">Ep ${ep.episode_number}</div>
                      <div style="font-weight:700;font-size:0.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(ep.name || `Episode ${ep.episode_number}`)}</div>
                    </div>
                  </a>
                `
                  )
                  .join('')}
              </div>
            </section>
          `
              : ''
          }
        </div>

        <aside class="panel-card" style="margin-bottom:0;">
          <div class="section-header"><h2 class="section-title">Recommended Next</h2></div>
          <div class="yt-rec-list">
            ${
              recommended.length
                ? recommended
                    .map(
                      (r) => `
                  <a href="#/detail/${esc(r.mediaType)}/${esc(r.id)}" class="yt-rec-item">
                    <img class="yt-rec-thumb" loading="lazy" src="${esc(imgUrl(r.backdropPath || r.posterPath, 'w300'))}" alt="${esc(r.title)}" />
                    <div style="min-width:0;">
                      <div style="font-weight:700;font-size:0.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.title)}</div>
                      <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">★ ${r.voteAverage ? Number(r.voteAverage).toFixed(1) : 'N/A'} · ${r.releaseDate ? esc(r.releaseDate.slice(0, 4)) : esc(r.mediaType.toUpperCase())}</div>
                    </div>
                  </a>
                `
                    )
                    .join('')
                : `<p class="section-sub">No recommendations found for this title.</p>`
            }
          </div>
        </aside>
      </div>
    `
    }
  `;
}

export function renderLibraryView(activeTab = 'history') {
  const history = getHistory();
  const watchlist = getWatchlist();
  const favorites = getFavorites();
  const activeItems = activeTab === 'history' ? history : activeTab === 'watchlist' ? watchlist : favorites;

  return `
    <div class="section-header">
      <h1 class="section-title" style="font-size:1.5rem">Your Library</h1>
      ${
        activeTab === 'history' && history.length
          ? `<button type="button" class="btn-glass" id="library-clear-history-btn">Clear History</button>`
          : ''
      }
    </div>

    <div class="pill-bar" role="tablist">
      <button type="button" class="filter-pill ${activeTab === 'history' ? 'active' : ''}" data-library-tab="history">History (${history.length})</button>
      <button type="button" class="filter-pill ${activeTab === 'watchlist' ? 'active' : ''}" data-library-tab="watchlist">Watchlist (${watchlist.length})</button>
      <button type="button" class="filter-pill ${activeTab === 'favorites' ? 'active' : ''}" data-library-tab="favorites">Favorites (${favorites.length})</button>
    </div>

    ${
      activeItems.length
        ? `
      <div class="media-grid">
        ${activeItems
          .map(
            (item) => `
          <div>
            ${renderMediaCard(item)}
            ${
              activeTab === 'history'
                ? `<button type="button" class="section-sub" style="margin-top:6px;padding:0 4px;" data-remove-history="${esc(item.mediaType)}:${esc(item.id)}">Remove</button>`
                : ''
            }
          </div>
        `
          )
          .join('')}
      </div>
    `
        : `
      <div class="panel-card">
        <p style="margin:0 0 8px;font-weight:600;">No items in ${esc(activeTab)} yet.</p>
        <p class="section-sub" style="margin:0;">Start watching or save titles from Home or Explore — everything stays synced locally on your browser.</p>
      </div>
    `
    }
  `;
}

export function renderSettingsView(providers = []) {
  const prefs = getPrefs();
  const userId = getUserId();

  return `
    <div class="section-header">
      <h1 class="section-title" style="font-size:1.5rem">Settings &amp; Feedback</h1>
      <span class="section-sub">ID: ${esc(userId)}</span>
    </div>

    <section class="panel-card">
      <h2 class="section-title" style="margin-bottom:8px;">Appearance &amp; Catalog</h2>
      <div class="setting-row">
        <div>
          <strong>Theme</strong>
          <div class="section-sub">Switch between Midnight Navy Dark and Clean Light</div>
        </div>
        <button type="button" class="switch-btn" id="toggle-theme-btn" aria-pressed="${prefs.theme === 'dark'}">${prefs.theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</button>
      </div>
      <div class="setting-row">
        <div>
          <strong>Region</strong>
          <div class="section-sub">Used for release dates and streaming platform tags</div>
        </div>
        <select id="setting-region-select" class="glass-select">
          ${['IN', 'US', 'GB', 'CA', 'AU', 'JP']
            .map((r) => `<option value="${r}" ${prefs.region === r ? 'selected' : ''}>${r}</option>`)
            .join('')}
        </select>
      </div>
      <div class="setting-row">
        <div>
          <strong>Language</strong>
          <div class="section-sub">Metadata display language</div>
        </div>
        <select id="setting-lang-select" class="glass-select">
          <option value="en-US" ${prefs.language === 'en-US' ? 'selected' : ''}>English (US)</option>
          <option value="hi-IN" ${prefs.language === 'hi-IN' ? 'selected' : ''}>Hindi (IN)</option>
        </select>
      </div>
      <div class="setting-row">
        <div>
          <strong>Include 18+ Titles</strong>
          <div class="section-sub">Show adult-rated search results</div>
        </div>
        <button type="button" class="switch-btn" id="toggle-adult-btn" aria-pressed="${prefs.includeAdult}">${prefs.includeAdult ? 'Enabled' : 'Off'}</button>
      </div>
    </section>

    <section class="panel-card">
      <h2 class="section-title" style="margin-bottom:8px;">Server Priority Order</h2>
      <p class="section-sub" style="margin-top:0;">Choose which streaming server loads first when you hit Play.</p>
      ${providers
        .map(
          (p, i) => `
        <div class="setting-row">
          <div>
            <strong>${esc(p.name)}</strong>
            <div class="section-sub">Quality: ${esc(p.quality || 'HD')}</div>
          </div>
          <div class="btn-row">
            <button type="button" class="btn-glass" style="padding:6px 12px;" data-move-provider="up:${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn-glass" style="padding:6px 12px;" data-move-provider="down:${i}" ${i === providers.length - 1 ? 'disabled' : ''}>↓</button>
          </div>
        </div>
      `
        )
        .join('')}
    </section>

    <section class="panel-card">
      <h2 class="section-title" style="margin-bottom:8px;">Rate &amp; Send Review</h2>
      <p class="section-sub" style="margin-top:0;">Reviews go straight to the developer via Telegram bot.</p>
      <form id="review-submit-form" style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <label for="review-stars-select" class="section-sub">Rating:</label>
          <select id="review-stars-select" class="glass-select">
            <option value="5">★★★★★ (5/5)</option>
            <option value="4">★★★★☆ (4/5)</option>
            <option value="3">★★★☆☆ (3/5)</option>
            <option value="2">★★☆☆☆ (2/5)</option>
            <option value="1">★☆☆☆☆ (1/5)</option>
          </select>
        </div>
        <textarea id="review-text-input" rows="3" placeholder="Tell us what works great or which movie link needs a fix..." style="width:100%;padding:12px;border-radius:12px;background:var(--bg-glass-pill);border:1px solid var(--border-glass);resize:vertical;"></textarea>
        <div>
          <button type="submit" class="btn-primary" id="review-submit-btn">Send Feedback</button>
        </div>
      </form>
    </section>

    <section class="panel-card">
      <h2 class="section-title" style="margin-bottom:8px;">Storage &amp; Android App</h2>
      <div class="setting-row">
        <div>
          <strong>Clear Cached Feeds</strong>
          <div class="section-sub">Refreshes trending and upcoming movie lists</div>
        </div>
        <button type="button" class="btn-glass" id="clear-cache-btn">Clear Cache</button>
      </div>
      <div class="setting-row">
        <div>
          <strong>Get Official Android APK</strong>
          <div class="section-sub">aloftr+ Mobile v1.1.0 &amp; community updates</div>
        </div>
        <div class="btn-row">
          <a href="https://github.com/02zenxbets-png/aloftr-updates/releases/latest" target="_blank" rel="noopener noreferrer" class="btn-primary" style="padding:8px 16px;font-size:0.86rem;">Download APK</a>
          <a href="https://t.me/aloftrplus" target="_blank" rel="noopener noreferrer" class="btn-glass" style="padding:8px 16px;font-size:0.86rem;">Telegram</a>
        </div>
      </div>
      <div class="setting-row">
        <div>
          <strong>Contact Developer</strong>
          <div class="section-sub">Report broken links or app suggestions</div>
        </div>
        <a href="mailto:raushan7m@gmail.com" class="btn-glass" style="padding:8px 16px;font-size:0.86rem;">raushan7m@gmail.com</a>
      </div>
    </section>
  `;
}
