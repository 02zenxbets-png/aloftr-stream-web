export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const path = url.searchParams.get('path') || '';
  if (!path.startsWith('3/')) {
    return new Response(JSON.stringify({ error: 'Invalid TMDB path' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const forward = new URL(`https://api.themoviedb.org/${path}`);
  for (const [k, v] of url.searchParams.entries()) {
    if (k !== 'path') forward.searchParams.set(k, v);
  }
  forward.searchParams.set('api_key', env.TMDB_API_KEY || '');

  const upstream = await fetch(forward.toString(), {
    headers: { Accept: 'application/json' }
  });
  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=600'
    }
  });
}
