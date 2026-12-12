// Vercel Serverless Function for TMDB API v3 proxy
const ALLOWED_ROOTS = [
  '3/trending/', '3/movie/', '3/tv/', '3/discover/',
  '3/search/', '3/genre/', '3/configuration',
];

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'TMDB_API_KEY not configured' });
  }

  const path = String(req.query.path || '');
  if (!path || !ALLOWED_ROOTS.some((prefix) => path.startsWith(prefix)) || path.includes('..')) {
    return res.status(400).json({ error: 'Invalid TMDB endpoint path' });
  }

  const target = new URL(`https://api.themoviedb.org/${path}`);
  for (const [k, v] of Object.entries(req.query)) {
    if (k !== 'path' && k !== 'api_key' && v !== undefined) {
      target.searchParams.set(k, Array.isArray(v) ? v[0] : String(v));
    }
  }
  target.searchParams.set('api_key', apiKey);

  try {
    const upstream = await fetch(target.toString(), {
      headers: { Accept: 'application/json' },
    });
    const body = await upstream.text();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', upstream.ok ? 'public, s-maxage=600, stale-while-revalidate=300' : 'no-store');
    return res.status(upstream.status).send(body);
  } catch (err) {
    return res.status(502).json({ error: 'TMDB upstream unavailable', detail: err.message });
  }
}
