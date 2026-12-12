// Vercel Serverless Function returning configured streaming embed providers
export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const raw = process.env.PROVIDERS_JSON || '[]';
  try {
    const parsed = JSON.parse(raw);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300');
    return res.status(200).json(Array.isArray(parsed) ? parsed : []);
  } catch {
    return res.status(500).json({ error: 'Invalid PROVIDERS_JSON configuration' });
  }
}
