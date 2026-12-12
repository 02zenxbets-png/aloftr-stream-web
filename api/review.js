// Vercel Serverless Function forwarding app reviews to Telegram bot
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return res.status(503).json({ ok: false, error: 'Review service not configured' });
  }

  try {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const stars = Math.min(5, Math.max(1, Number(payload.stars) || 5));
    const reviewText = String(payload.reviewText || '').trim().slice(0, 1200);
    const userId = String(payload.userId || 'Web User').trim().slice(0, 64);

    if (!reviewText) {
      return res.status(400).json({ ok: false, error: 'Please write a short review message.' });
    }

    const starBar = '★'.repeat(stars) + '☆'.repeat(5 - stars);
    const message = [
      '🎬 *Aloftr+ Web Review*',
      `Rating: ${starBar} (${stars}/5)`,
      `User: \`${userId.replace(/[`*_[\]()]/g, '')}\``,
      '',
      reviewText,
    ].join('\n');

    const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'Markdown',
      }),
    });

    if (!tgResp.ok) {
      return res.status(502).json({ ok: false, error: 'Telegram API rejected message' });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
