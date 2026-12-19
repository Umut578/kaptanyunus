# ⛵ Kaptan Yunus

Web tarayıcında çalışan, **Three.js** ile geliştirilmiş 3D deniz keşif oyunu. Kaptan ol, yelken aç, rüzgârı arkana al ve hedef süresi bitmeden hazineleri topla!

## Özellikler

- 🌊 **Gerçekçi deniz** — 6 oktav dalga fiziği, dalga tepelerinde köpük, derinlik renk geçişi
- 🚢 **Gerçek gemi modeli** — GLB yelkenli, dalgalarda sallanıyor, su izi (köpük) bırakıyor
- 💨 **Rüzgâr sistemi** — sürekli dönen rüzgâr; arkandan eserse hızlanırsın, önden eserse zorlanırsın
- 🎯 **Görev / seviye sistemi** — her seviyede 75 saniyede artan hedef hazine sayısı
- ❤️ **Gövde hasarı** — adalara çarpınca hasar alırsın, HP 0 olursa gemi batar
- 🔊 **Ses motoru** — WebAudio ile üretilen okyanus ambiyansı ve oyun sesleri (dosyasız)
- 🗺️ **Mini-harita** — adalar, hazineler, yunuslar ve gemini canlı izle
- 🐬 **Yunus bonusu** — yunuslara yakından geç, +5 puan kap
- 📱 **Mobil destek** — dokunmatik dümen butonları ve mobil performans modu
- 🏆 **Rekor** — en iyi puan tarayıcıda saklanır
- ⏸️ **Duraklatma** — P tuşu

## Kontroller

| Tuş | İşlev |
|---|---|
| W / ↑ | Yelken aç |
| S / ↓ | Fren |
| A-D / ← → | Dümen |
| P | Duraklat |

Mobilde ekrandaki ◀ ▶ ▲ butonlarıyla veya ekranın üçlerine dokunarak oynanır.

## Çalıştırma

```bash
npm install
npm run build   # gemi modelini çözer + bundle üretir
npm start       # http://localhost:3000
```

> Not: Gerçek gemi modeli için `tools/ship.b64` dosyası repoda bulunmalı. Dosya yoksa
> derleme hata vermez, oyun basit kutu gemiyle açılır.

## Teknolojiler

- [Three.js](https://threejs.org/) — 3D motor
- [esbuild](https://esbuild.github.io/) — bundle
- Node.js statik sunucu — önizleme
- WebAudio API — prosedürel sesler

## Yapı

```
src/game.js          # tüm oyun mantığı
public/index.html    # arayüz (HUD, ekranlar, mobil butonlar)
tools/ship.b64       # gemi modeli (base64; build'de GLB'ye çözülür)
scripts/decode-ship.js
server.js            # port 3000 statik sunucu
vercel.json          # Vercel deploy ayarı
```
