// ============================================================
// ÇIRAK AI istemcisi — OpenRouter üzerinden Claude'a giden ince katman.
// Sunucu tarafı: yerelde server.js "/ai", Vercel'de api/ai.js "/api/ai".
// Anahtar sunucuda tutulur; istemciye asla sızmaz. Bağlantı yoksa / hata olursa
// çağrı null döner ve oyun yerel hazır replerle devam eder.
// ============================================================

let goodEndpoint = null; // bir kez bul, sonra cache'le

async function tryEndpoint(url, payload, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    if (!r.ok) return null;
    const data = await r.json();
    if (data && data.ok && data.text) return data.text;
    return null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// durum: {seviye, puan, hp, hiz, ruzgar, para, balik, hazina, hedef, saat, yer}
// olay: 'greeting' | 'ambient' | 'damage' | 'levelup' | 'catch' | 'dock' | 'night' | 'storm' | null
export async function askCirak(durum, olay = 'ambient') {
  if (!goodEndpoint) {
    // Sırayla dene: Vercel fonksiyonu, sonra yerel proxy
    for (const ep of ['/api/ai', '/ai']) {
      const text = await tryEndpoint(ep, { durum, olay });
      if (text !== null) { goodEndpoint = ep; return text; }
    }
    return null;
  }
  return tryEndpoint(goodEndpoint, { durum, olay });
}
