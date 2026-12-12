# aloftr+ Streaming Web App (`AloftrStreamWeb`)

Full-featured web streaming companion mirroring the **aloftr+** Android app (`LibreStream`):
- **Midnight Navy & Pastel Glass UI**: Dark (`#0B0F22`) and Light themes, frosted floating bottom navigation capsule on mobile, and clean desktop header.
- **Unified Movies & Series Search**: Single search bar querying both films and TV series simultaneously with genre, year, and rating filters.
- **Upcoming Guard**: Unreleased films disable playback and show `Releasing Soon`.
- **Multi-Server Player + Auto-Failover**: Instant server switching across 3 configured servers plus a 5-second auto-switch error helper (`"Just change the server and you're good to go!"`), TV episode strip, and YouTube-style **Recommended Next** sidebar.
- **Local Library (`History` first)**: History, Watchlist, Favorites, Recent Searches, and Server Priority stored locally in the browser (`localStorage`).
- **ISP DNS Bypass Proxy**: Local Vite server & Cloudflare Pages Functions keep `TMDB_API_KEY`, server URLs (`PROVIDERS_JSON`), and `TELEGRAM_BOT_TOKEN` server-side only.

## Local Run

1. Make sure `.env` exists in `AloftrStreamWeb/` (already populated for local dev; never commit `.env`).
2. Install dependencies and run the development or preview server:

```bash
cd AloftrStreamWeb
npm.cmd install
npm.cmd run dev
```

Or preview the minified production bundle with the same `/api/*` proxy middleware:

```bash
npm.cmd run build
npx.cmd vite preview --port 4173
```

## Deploy to Cloudflare Pages (Recommended) or Vercel

Set these **Environment Variables** in your hosting dashboard (never in client code):
- `TMDB_API_KEY` — Your TMDB v3 API key
- `PROVIDERS_JSON` — JSON array of streaming servers (`[{"name":"Alofter Server 1","movieUrl":"...","tvUrl":"...","quality":"HD"}]`)
- `TELEGRAM_BOT_TOKEN` — Telegram bot token for user reviews
- `TELEGRAM_CHAT_ID` — Telegram chat/admin ID receiving reviews

Build settings:
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Functions directory (Cloudflare Pages):** `functions` (auto-detected)
