export async function onRequestPost({ request, env }) {
  const token = (env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) {
    return new Response(JSON.stringify({ ok: false, error: 'Review bot not configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  const { stars, reviewText, userId } = await request.json();
  const text = `Aloftr+ Web Review\nRating: ${stars || 5}/5\nReview: ${(reviewText || '').trim() || '(No comment)'}\nUser ID: ${userId || 'web'}`;
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text })
  });
  return new Response(JSON.stringify({ ok: res.ok }), {
    status: res.ok ? 200 : 502,
    headers: { 'Content-Type': 'application/json' }
  });
}
