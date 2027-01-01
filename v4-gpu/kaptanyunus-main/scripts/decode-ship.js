// GLB gemi modeli: base64 kaynağından çözüp public/assets/ship.glb olarak yazar.
// (Binary dosyalar git push'ta metin olarak gecemedigi icin build adiminda cozulur.)
const fs = require('fs');
const path = require('path');

// GitHub'da klasör adı tools veya Tools olabilir (büyük/küçük harf farkı):
// her iki yolu da dene, hangisi varsa onu kullan.
const candidates = [
  path.join(__dirname, '..', 'tools', 'ship.b64'),
  path.join(__dirname, '..', 'Tools', 'ship.b64'),
];
const src = candidates.find((p) => fs.existsSync(p));
const outDir = path.join(__dirname, '..', 'public', 'assets');
const out = path.join(outDir, 'ship.glb');

if (!src) {
  // Model dosyasi repoda yoksa derleme bastan kirilmasin: oyun kutu gemiyle acilir.
  console.warn('ship.b64 bulunamadi (tools/ veya Tools/) — kutu gemi modeliyle devam ediliyor.');
  process.exit(0);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(out, Buffer.from(fs.readFileSync(src, 'utf8').replace(/\s+/g, ''), 'base64'));
console.log('ship.glb yazildi:', fs.statSync(out).size, 'bayt  (kaynak:', path.relative(path.join(__dirname, '..'), src), ')');
