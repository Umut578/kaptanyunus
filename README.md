# ⛵ Kaptan Yunus (v3)

Web tarayıcında çalışan, **Three.js** ile geliştirilmiş 3D deniz keşif oyunu. Kaptan ol, yelken aç, hedef süresi bitmeden hazineleri topla, balık tut, gece feneriyle limana dön!

## Özellikler

- 🌊 **Gerçekçi deniz** — 6 oktav dalga fiziği, köpük, derinlik renk geçişi; rüzgâr güçlendikçe deniz kabarır
- 🌙 **Gece-gündüz döngüsü** — gökyüzü paleti, sis, güneş/ay, yıldızlar sürekli döner; gece gemi feneri ve liman feneri yanar
- 🎣 **Balık tutma** — F ile olta at, ısırık anında Boşluk/F ile çek; 4 balık türü, gece avında 1.5x değer bonusu
- 🏠 **Liman (Ev)** — deniz fenerli ada; iskeleye yanaş: balıklar otomatik satılır, altınla gövde onarılır (R)
- 🧑‍✈️ **Çırak** — gemideki tayfa; oyun durumuna göre konuşur. OpenRouter üzerinden **Claude** ile canlı replik üretir, bağlantı yoksa yerel rep havuzuyla devam eder
- 🚢 **Gerçek gemi modeli** — GLB yelkenli, dalgalarda sallanıyor, su izi bırakıyor
- 💨 **Rüzgâr sistemi** — arkandan eserse hızlanırsın, önden eserse zorlanırsın
- 🎯 **Görev / seviye sistemi** — her seviyede 75 saniyede artan hedef hazine sayısı
- ❤️ **Gövde hasarı** — adalara çarpınca hasar, HP 0 olursa gemi batar
- 🔊 **Ses motoru** — WebAudio ile üretilen okyanus ambiyansı ve oyun sesleri (dosyasız)
- 🗺️ **Mini-harita** — adalar, liman (EV), hazineler, yunuslar canlı izlenir
- 📱 **Mobil destek** — dokunmatik dümen + olta/liman aksiyon butonu
- 🏆 **Rekor** — en iyi puan tarayıcıda saklanır

## Kontroller

| Tuş | İşlev |
|---|---|
| W / ↑ | Yelken aç |
| S / ↓ | Fren |
| A-D / ← → | Dümen |
| F | Olta at / geri çek / limanda onar |
| Boşluk | Isırık anında balığı çek |
| R | Limanda gövde onarımı |
| P | Duraklat |

Mobilde ◀ ▶ ▲ dümen butonları + 🎣 aksiyon butonu ile oynanır.

## Çırak AI (OpenRouter) kurulumu

Çırak varsayılan olarak yerel replerle konuşur. Canlı Claude replikleri için:

1. [openrouter.ai](https://openrouter.ai) üzerinde API anahtarı al
2. **Yerelde:** başlatırken ortam değişkeni ver:
   ```bash
   OPENROUTER_API_KEY=sk-or-v1-... npm start
   ```
3. **Vercel'de:** Project → Settings → Environment Variables → `OPENROUTER_API_KEY` ekle (deploy otomatik yeniden çalışır)
4. İsteğe bağlı: `OPENROUTER_MODEL` (varsayılan: `anthropic/claude-sonnet-5.6`)

Anahtar **asla tarayıcıya gönderilmez**; çağrı `server.js` içindeki `/ai` (yerel) veya `api/ai.js` (Vercel) proxy'sinden geçer. Anahtar yoksa / hata olursa oyun sessizce yerel replere döner.

## Çalıştırma

```bash
npm install
npm run build   # gemi modelini çözer + bundle üretir
npm start       # http://localhost:3000
```

## Teknolojiler

- [Three.js](https://threejs.org/) — 3D motor
- [esbuild](https://esbuild.github.io/) — bundle
- Node.js — statik sunucu + `/ai` OpenRouter proxy
- [OpenRouter](https://openrouter.ai) — Çırak AI replikleri (Claude)
- WebAudio API — prosedürel sesler

## Yapı

```
src/game.js          # tüm oyun mantığı
src/ai.js            # Çırak AI istemcisi (fallback'li)
api/ai.js            # Vercel serverless OpenRouter proxy
public/index.html    # arayüz (HUD, Çırak balonu, liman paneli, olta ipuçları)
tools/ship.b64       # gemi modeli (base64; build'de GLB'ye çözülür)
scripts/decode-ship.js
server.js            # port 3000 sunucu + /ai proxy
vercel.json          # Vercel deploy ayarı
```
## Sürümler
V3
v4 (güncel)
