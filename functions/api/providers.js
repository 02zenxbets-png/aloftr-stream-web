export async function onRequestGet({ env }) {
  return new Response(env.PROVIDERS_JSON || '[]', {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300'
    }
  });
}
