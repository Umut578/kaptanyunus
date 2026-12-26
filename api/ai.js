// Vercel serverless: /api/ai — OpenRouter (Claude) proxy.
// OPENROUTER_API_KEY ortam değişkeni Vercel panelinden eklenir (Project → Settings → Environment Variables).
// İsteğe bağlı: OPENROUTER_MODEL (varsayılan: anthropic/claude-sonnet-5.6)
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ ok: false, reason: 'sadece POST' }));
  }
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    res.statusCode = 501;
    return res.end(JSON.stringify({ ok: false, fallback: true, reason: 'OPENROUTER_API_KEY yok' }));
  }

  let ctx = {};
  try { ctx = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); } catch (e) { ctx = {}; }

  const prompt = `Sen "Çırak" adında genç, neşeli bir gemi çırağısın. Kaptan Yunus'un gemisinde çalışıyorsun.
Kaptana 1-2 kısa cümleyle hitap et. Türkçe konuş, denizci ağzıyla (kaptan, yelken, nizam, demir, etc.).
Durum bilgisi: ${JSON.stringify(ctx).slice(0, 600)}
SADECE Çırak'ın söyleyeceği cümleyi yaz, tırnak, açıklama veya emoji ekleme.`;

  const model = process.env.OPENROUTER_MODEL || 'anthropic/claude-sonnet-5.6';
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://kaptanyunus.vercel.app',
        'X-Title': 'Kaptan Yunus',
      },
      body: JSON.stringify({ model, max_tokens: 80, messages: [{ role: 'user', content: prompt }] }),
    });
    clearTimeout(timer);
    if (!r.ok) throw new Error(`OpenRouter ${r.status}`);
    const data = await r.json();
    const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '').trim();
    if (!text) throw new Error('bos yanit');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, text }));
  } catch (e) {
    res.statusCode = 502;
    res.end(JSON.stringify({ ok: false, fallback: true, reason: String(e.message || e) }));
  }
};
