// Kaptan Yunus - statik dosya sunucusu (port 3000)
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// ============================================================
// /ai — OpenRouter (Claude) proxy: Çırak konuşmaları için.
// Anahtar ASLA istemciye gitmez; OPENROUTER_API_KEY env değişkeniyle beslenir.
// Anahtar yoksa 501 döner, oyun yerel hazır replerle devam eder.
// ============================================================
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || 'anthropic/claude-sonnet-5.6';

async function handleAI(req, res) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    res.writeHead(501, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ ok: false, fallback: true, reason: 'OPENROUTER_API_KEY yok' }));
  }
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 8000) { req.destroy(); return; }
  }
  let ctx;
  try { ctx = JSON.parse(body); } catch (e) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ ok: false, reason: 'bozuk istek' }));
  }

  const prompt = `Sen "Çırak" adında genç, neşeli bir gemi çırağısın. Kaptan Yunus'un gemisinde çalışıyorsun.
Kaptana 1-2 kısa cümleyle hitap et. Türkçe konuş, denizci ağzıyla (kaptan, yelken, nizam, demir, etc.).
Durum bilgisi: ${JSON.stringify(ctx).slice(0, 600)}
SADECE Çırak'ın söyleyeceği cümleyi yaz, tırnak, açıklama veya emoji ekleme.`;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(OPENROUTER_URL, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://kaptanyunus.vercel.app',
        'X-Title': 'Kaptan Yunus',
      },
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
        max_tokens: 80,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    clearTimeout(timer);
    if (!r.ok) throw new Error(`OpenRouter ${r.status}`);
    const data = await r.json();
    const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '').trim();
    if (!text) throw new Error('bos yanit');
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, text }));
  } catch (e) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, fallback: true, reason: String(e.message || e) }));
  }
}

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);

  if (urlPath === '/ai' && req.method === 'POST') {
    return handleAI(req, res).catch(() => {
      try { res.writeHead(500); res.end('{}'); } catch (e) { /* yoksay */ }
    });
  }

  if (urlPath === '/') urlPath = '/index.html';

  const filePath = path.join(PUBLIC_DIR, urlPath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 - Bulunamadi');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Kaptan Yunus hazir: http://0.0.0.0:${PORT}`);
});
