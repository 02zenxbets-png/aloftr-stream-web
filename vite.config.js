import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';

const dohCache = new Map();

function fetchJsonDirectIp(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers, timeout: 4500 }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode || 500, body: data }));
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Request timeout')));
  });
}

async function resolveTmdbIpsViaDoh() {
  const cached = dohCache.get('api.themoviedb.org');
  if (cached && Date.now() < cached.expiresAt) {
    return cached.ips;
  }
  const endpoints = [
    { url: 'https://dns.google/resolve?name=api.themoviedb.org&type=A', headers: {} },
    { url: 'https://cloudflare-dns.com/dns-query?name=api.themoviedb.org&type=A', headers: { Accept: 'application/dns-json' } },
    { url: 'https://8.8.8.8/resolve?name=api.themoviedb.org&type=A', headers: {} }
  ];
  try {
    const ips = await Promise.any(
      endpoints.map(async (ep) => {
        const res = await fetchJsonDirectIp(ep.url, ep.headers);
        if (res.status !== 200) throw new Error('DoH status ' + res.status);
        const parsed = JSON.parse(res.body);
        const found = (parsed.Answer || [])
          .filter((a) => a.type === 1 && /^\d+\.\d+\.\d+\.\d+$/.test(a.data))
          .map((a) => a.data);
        if (!found.length) throw new Error('No A records');
        return found;
      })
    );
    dohCache.set('api.themoviedb.org', { ips, expiresAt: Date.now() + 300_000 });
    return ips;
  } catch {
    return [];
  }
}

function proxyTmdbSingleIp(tmdbPath, queryParams, apiKey, resolvedIp) {
  return new Promise((resolve, reject) => {
    const qs = new URLSearchParams(queryParams);
    qs.set('api_key', apiKey);
    const fullPath = `/${tmdbPath.replace(/^\/+/, '')}?${qs.toString()}`;
    const options = {
      hostname: resolvedIp || 'api.themoviedb.org',
      port: 443,
      path: fullPath,
      method: 'GET',
      servername: 'api.themoviedb.org',
      headers: {
        Host: 'api.themoviedb.org',
        Accept: 'application/json'
      },
      timeout: 8000
    };
    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode || 500, body }));
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('TMDB timeout on ' + (resolvedIp || 'default'))));
    req.end();
  });
}

async function proxyTmdbPath(tmdbPath, queryParams, apiKey, ips) {
  const candidates = ips && ips.length ? ips : [null];
  let lastErr;
  for (const ip of candidates.slice(0, 3)) {
    try {
      return await proxyTmdbSingleIp(tmdbPath, queryParams, apiKey, ip);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('TMDB upstream failed');
}

function readLocalEnv(rootDir) {
  const envPath = path.join(rootDir, '.env');
  const merged = { ...loadEnv('', rootDir, '') };
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const idx = line.indexOf('=');
      if (idx > 0 && !line.trim().startsWith('#')) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k) merged[k] = v;
      }
    }
  }
  return merged;
}

function aloftrApiProxyPlugin() {
  const attachMiddleware = (middlewares, rootDir) => {
    middlewares.use(async (req, res, next) => {
      if (!req.url?.startsWith('/api/')) return next();

      const env = readLocalEnv(rootDir);
      const parsedUrl = new URL(req.url, 'http://localhost');

      if (parsedUrl.pathname === '/api/providers') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.end(env.PROVIDERS_JSON || '[]');
        return;
      }

      if (parsedUrl.pathname === '/api/tmdb') {
        const endpoint = parsedUrl.searchParams.get('path') || '';
        if (!endpoint || !endpoint.startsWith('3/')) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Invalid TMDB path' }));
          return;
        }
        const forwardParams = new URLSearchParams(parsedUrl.searchParams);
        forwardParams.delete('path');

        try {
          const ips = await resolveTmdbIpsViaDoh();
          const result = await proxyTmdbPath(endpoint, forwardParams, env.TMDB_API_KEY || '', ips);
          res.statusCode = result.status;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'public, max-age=600');
          res.end(result.body);
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message || 'Upstream TMDB error' }));
        }
        return;
      }

      if (parsedUrl.pathname === '/api/review' && req.method === 'POST') {
        let rawBody = '';
        req.on('data', (chunk) => { rawBody += chunk; });
        req.on('end', async () => {
          try {
            const { stars, reviewText, userId } = JSON.parse(rawBody || '{}');
            const token = (env.TELEGRAM_BOT_TOKEN || '').trim();
            const chatId = (env.TELEGRAM_CHAT_ID || '').trim();
            if (!token || !chatId) {
              res.statusCode = 503;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: false, error: 'Review bot not configured' }));
              return;
            }
            const text = `Aloftr+ Web Review\nRating: ${stars || 5}/5\nReview: ${(reviewText || '').trim() || '(No comment)'}\nUser ID: ${userId || 'web'}`;
            const payload = JSON.stringify({ chat_id: chatId, text });
            const tgReq = https.request(
              `https://api.telegram.org/bot${token}/sendMessage`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Content-Length': Buffer.byteLength(payload)
                }
              },
              (tgRes) => {
                let d = '';
                tgRes.on('data', (c) => { d += c; });
                tgRes.on('end', () => {
                  res.statusCode = tgRes.statusCode || 200;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ ok: (tgRes.statusCode || 500) < 300 }));
                });
              }
            );
            tgReq.on('error', (err) => {
              res.statusCode = 502;
              res.end(JSON.stringify({ ok: false, error: err.message }));
            });
            tgReq.write(payload);
            tgReq.end();
          } catch (e) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'Invalid request' }));
          }
        });
        return;
      }

      next();
    });
  };

  return {
    name: 'aloftr-api-proxy',
    configureServer(server) {
      attachMiddleware(server.middlewares, server.config.root);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares, server.config.root);
    }
  };
}

export default defineConfig({
  plugins: [aloftrApiProxyPlugin()],
  build: {
    outDir: 'dist',
    minify: 'esbuild',
    cssMinify: true
  }
});
