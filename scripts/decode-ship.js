// GLB gemi modeli: base64 kaynağından çözüp public/assets/ship.glb olarak yazar.
// (Binary dosyalar git push'ta metin olarak gecemedigi icin build adiminda cozulur.)
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'tools', 'ship.b64');
const outDir = path.join(__dirname, '..', 'public', 'assets');
const out = path.join(outDir, 'ship.glb');

if (!fs.existsSync(src)) {
  // Model dosyasi repoda yoksa derleme bastan kirilmasin: oyun kutu gemiyle acilir.
  console.warn('tools/ship.b64 bulunamadi — kutu gemi modeliyle devam ediliyor.');
  process.exit(0);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(out, Buffer.from(fs.readFileSync(src, 'utf8').replace(/\s+/g, ''), 'base64'));
console.log('ship.glb yazildi:', fs.statSync(out).size, 'bayt');
