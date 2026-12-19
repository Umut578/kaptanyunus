// ============================================================
// KAPTAN YUNUS - 3D Deniz Keşif Oyunu (v2 - Gerçek Oyun Döngüsü)
// Seviyeler · Süre · Gövde Hasarı · Rüzgâr · Ses · Rekor
// ============================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// ---------- TEMEL KURULUM ----------
const canvas = document.getElementById('game-canvas');
const IS_MOBILE = /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent) || ('ontouchstart' in window && Math.min(window.innerWidth, window.innerHeight) < 700);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_MOBILE });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_MOBILE ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xaad9ea, 90, 340);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1200);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- GÖKYÜZÜ KUBBESİ ----------
const skyGeo = new THREE.SphereGeometry(500, 32, 20);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x2f8fc9) },
    midColor: { value: new THREE.Color(0x93d4ee) },
    bottomColor: { value: new THREE.Color(0xf6dfae) },
  },
  vertexShader: `
    varying vec3 vPos;
    void main() {
      vPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 topColor; uniform vec3 midColor; uniform vec3 bottomColor;
    varying vec3 vPos;
    void main() {
      float h = normalize(vPos).y;
      vec3 col = mix(bottomColor, midColor, smoothstep(-0.05, 0.25, h));
      col = mix(col, topColor, smoothstep(0.2, 0.75, h));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const sky = new THREE.Mesh(skyGeo, skyMat);
scene.add(sky);

// ---------- IŞIKLAR ----------
const hemi = new THREE.HemisphereLight(0xcfeeff, 0x1e6a7a, 0.8);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff2d0, 1.3);
sun.position.set(60, 90, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -120;
sun.shadow.camera.right = 120;
sun.shadow.camera.top = 120;
sun.shadow.camera.bottom = -120;
sun.shadow.camera.far = 400;
scene.add(sun);

const sunDisk = new THREE.Mesh(
  new THREE.SphereGeometry(14, 20, 20),
  new THREE.MeshBasicMaterial({ color: 0xffe98a, fog: false })
);
sunDisk.position.set(160, 180, -260);
scene.add(sunDisk);

// ---------- DENİZ (vertex renkli, köpüklü) ----------
const SEA_SIZE = 640;
const SEA_SEG = IS_MOBILE ? 90 : 140; // mobilde daha hafif deniz
const seaGeo = new THREE.PlaneGeometry(SEA_SIZE, SEA_SIZE, SEA_SEG, SEA_SEG);
seaGeo.rotateX(-Math.PI / 2);

const seaCol = new THREE.BufferAttribute(new Float32Array(seaGeo.attributes.position.count * 3), 3);
seaGeo.setAttribute('color', seaCol);

// Renkler ışık telafisiyle koyu tutuluyor (Phong toplam ışık ~1.6x çarpıyor)
const C_DEEP = new THREE.Color(0x0a4757).multiplyScalar(0.62);
const C_MID = new THREE.Color(0x0f7c8f).multiplyScalar(0.62);
const C_CREST = new THREE.Color(0x2fb3c4).multiplyScalar(0.62);
const C_FOAM = new THREE.Color(0xffffff).multiplyScalar(0.62);
const _c = new THREE.Color();

const seaMat = new THREE.MeshPhongMaterial({
  color: 0xffffff,
  vertexColors: true,
  specular: 0x2e6478,
  shininess: 24,
  transparent: true,
  opacity: 0.97,
  flatShading: true,
});

const sea = new THREE.Mesh(seaGeo, seaMat);
sea.receiveShadow = true;
scene.add(sea);

function waveHeight(x, z, t) {
  return (
    Math.sin(x * 0.055 + t * 1.1) * 0.55 +
    Math.sin(z * 0.045 + t * 0.9) * 0.5 +
    Math.sin((x + z) * 0.03 + t * 1.4) * 0.35 +
    Math.sin(x * 0.11 - t * 1.7) * 0.18 +
    Math.sin((x - z * 0.6) * 0.16 + t * 2.2) * 0.16 +
    Math.sin((x * 0.7 + z) * 0.24 - t * 2.6) * 0.09
  );
}

const seaPos = seaGeo.attributes.position;
function updateSea(t) {
  const ox = sea.position.x, oz = sea.position.z;
  const n = seaPos.count;
  for (let i = 0; i < n; i++) {
    const x = seaPos.getX(i);
    const z = seaPos.getZ(i);
    const wx = x + ox, wz = z + oz;
    const h = waveHeight(wx, wz, t);
    seaPos.setY(i, h);

    const depthT = THREE.MathUtils.clamp((h + 1.9) / 3.4, 0, 1);
    if (depthT < 0.5) _c.copy(C_DEEP).lerp(C_MID, depthT * 2);
    else _c.copy(C_MID).lerp(C_CREST, (depthT - 0.5) * 2);

    const noise = Math.sin(wx * 1.7 + t * 3.1) * Math.sin(wz * 1.3 - t * 2.3) * Math.sin((wx - wz) * 0.6);
    const foam = THREE.MathUtils.smoothstep(h + noise * 0.18, 1.5, 1.9);
    if (foam > 0) _c.lerp(C_FOAM, foam);

    seaCol.setXYZ(i, _c.r, _c.g, _c.b);
  }
  seaPos.needsUpdate = true;
  seaCol.needsUpdate = true;
  seaGeo.computeVertexNormals();
}

// ---------- YARDIMCI ----------
function cartoonMat(color, opts = {}) {
  return new THREE.MeshPhongMaterial({ color, flatShading: true, ...opts });
}

// ---------- GEMİ ----------
const boat = new THREE.Group();

// Kutu gemi (GLB yüklenene dek yedek)
const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 8), cartoonMat(0x8a5a2b));
hull.position.y = 0.9; hull.castShadow = true; boat.add(hull);
const bow = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.4, 4), cartoonMat(0x9b6631));
bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4;
bow.position.set(0, 0.9, 5.4); bow.castShadow = true; boat.add(bow);
const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.25, 7.4), cartoonMat(0xc79a5b));
deck.position.y = 1.75; deck.castShadow = true; boat.add(deck);
const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2.4), cartoonMat(0xf2f2ea));
cabin.position.set(0, 2.6, -1.8); cabin.castShadow = true; boat.add(cabin);
const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.3, 2.7), cartoonMat(0xd64545));
cabinRoof.position.set(0, 3.5, -1.8); cabinRoof.castShadow = true; boat.add(cabinRoof);
const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 6.4, 8), cartoonMat(0x6e4420));
mast.position.set(0, 5, 1.6); mast.castShadow = true; boat.add(mast);
const sailShape = new THREE.Shape();
sailShape.moveTo(0, 0); sailShape.lineTo(3.2, 0); sailShape.lineTo(0, 4.6); sailShape.closePath();
const sailGeo2 = new THREE.ShapeGeometry(sailShape, 6);
const sail = new THREE.Mesh(sailGeo2, new THREE.MeshPhongMaterial({
  color: 0xfff6e6, emissive: 0x6b5f4d, side: THREE.DoubleSide, flatShading: true,
}));
sail.position.set(0, 3.4, 1.6); sail.rotation.y = 0.12; sail.castShadow = true; boat.add(sail);
const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.7), cartoonMat(0x2b2b33, { side: THREE.DoubleSide }));
flag.position.set(0.7, 8.1, 1.6); boat.add(flag);

scene.add(boat);

// Su izi
const wakeGeo = new THREE.PlaneGeometry(2.6, 13);
wakeGeo.rotateX(-Math.PI / 2);
const wakeMat = new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0, depthWrite: false });
const wake = new THREE.Mesh(wakeGeo, wakeMat);
scene.add(wake);

// ---------- GERÇEK GEMİ MODELİ (GLB) ----------
const gltfLoader = new GLTFLoader();
gltfLoader.load(
  '/assets/ship.glb',
  (gltf) => {
    const ship = gltf.scene;
    const box = new THREE.Box3().setFromObject(ship);
    const size = box.getSize(new THREE.Vector3());
    const scale = 12 / Math.max(size.x, size.z, 0.001);
    ship.scale.setScalar(scale);
    box.setFromObject(ship);
    const center = box.getCenter(new THREE.Vector3());
    ship.position.x -= center.x;
    ship.position.z -= center.z;
    ship.position.y -= box.min.y;
    ship.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    while (boat.children.length) boat.remove(boat.children[0]);
    boat.add(ship);
  },
  undefined,
  (err) => console.error('Gemi modeli yüklenemedi, kutu gemiyle devam:', err)
);

// ---------- GEMİ DURUMU ----------
const state = {
  mode: 'menu',        // menu | playing | paused | gameover
  pos: new THREE.Vector3(0, 0, 0),
  heading: 0,
  speed: 0,
  turn: 0,
  hp: 100,
  maxHp: 100,
  score: 0,
  best: Number(localStorage.getItem('kaptanYunusBest') || 0),
  collected: 0,
  level: 1,
  timeLeft: 75,
  target: 8,
  windAngle: 0,
  windStrength: 1,
  invuln: 0,           // hasar bağışıklığı (sn)
  dolphinCooldown: 0,
  elapsed: 0,
};

const MAX_SPEED = 26;
const ACCEL = 14;
const BRAKE = 20;
const DRAG = 0.985;
const TURN_RATE = 1.5;
const LEVEL_TIME = 75;

const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyP' && (state.mode === 'playing' || state.mode === 'paused')) togglePause();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

const touch = { left: false, right: false, forward: false };
canvas.addEventListener('touchstart', (e) => {
  for (const t of e.touches) {
    if (t.clientX < window.innerWidth * 0.33) touch.left = true;
    else if (t.clientX > window.innerWidth * 0.66) touch.right = true;
    else touch.forward = true;
  }
}, { passive: true });
canvas.addEventListener('touchend', (e) => {
  if (e.touches.length === 0) touch.left = touch.right = touch.forward = false;
}, { passive: true });

// Mobil ekran butonları
function bindHold(id, prop) {
  const b = document.getElementById(id);
  if (!b) return;
  const on = (e) => { e.preventDefault(); touch[prop] = true; b.classList.add('active'); initAudio(); };
  const off = (e) => { e.preventDefault(); touch[prop] = false; b.classList.remove('active'); };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off);
  b.addEventListener('pointerleave', off);
  b.addEventListener('pointercancel', off);
}
bindHold('btn-left', 'left');
bindHold('btn-right', 'right');
bindHold('btn-forward', 'forward');
if (IS_MOBILE) document.body.classList.add('touch-mode');

// ---------- ADALAR ----------
const islands = [];
function makeIsland(x, z, scale) {
  const g = new THREE.Group();
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(9, 12, 2.4, 14), cartoonMat(0xf0d9a4));
  sand.position.y = 0.4; sand.receiveShadow = true; g.add(sand);
  const hill = new THREE.Mesh(new THREE.IcosahedronGeometry(5.5, 0), cartoonMat(0x67c26a));
  hill.position.y = 3.6; hill.scale.set(1.2, 0.85, 1.2); hill.castShadow = true; g.add(hill);
  for (let i = 0; i < 3; i++) {
    const palm = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 3.6, 6), cartoonMat(0x8a5a2b));
    trunk.position.y = 1.8;
    trunk.rotation.z = (Math.random() - 0.5) * 0.3;
    trunk.castShadow = true; palm.add(trunk);
    for (let j = 0; j < 5; j++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.4, 4), cartoonMat(0x3fae4f));
      leaf.position.set(Math.cos((j / 5) * Math.PI * 2) * 0.7, 3.7, Math.sin((j / 5) * Math.PI * 2) * 0.7);
      leaf.rotation.set(Math.sin((j / 5) * Math.PI * 2) * 0.7, 0, Math.cos((j / 5) * Math.PI * 2) * 0.7);
      leaf.castShadow = true; palm.add(leaf);
    }
    const ang = (i / 3) * Math.PI * 2 + Math.random();
    palm.position.set(Math.cos(ang) * 4, 1.6, Math.sin(ang) * 4);
    g.add(palm);
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  scene.add(g);
  islands.push({ x, z, radius: 12 * scale, mesh: g });
}
makeIsland(70, -55, 1.4);
makeIsland(-90, -110, 1.1);
makeIsland(130, 80, 1.0);
makeIsland(-60, 120, 1.2);
makeIsland(180, -160, 1.5);
makeIsland(-160, 40, 0.9);

// ---------- HAZİNELER ----------
const treasures = [];
const treasureMat = new THREE.MeshPhongMaterial({ color: 0xffcf3f, emissive: 0x8a5a00, flatShading: true, shininess: 120 });

function safeSpot() {
  let x, z, ok = false;
  while (!ok) {
    const ang = Math.random() * Math.PI * 2;
    const dist = 25 + Math.random() * 120;
    x = Math.cos(ang) * dist;
    z = Math.sin(ang) * dist;
    ok = islands.every((is) => Math.hypot(x - is.x, z - is.z) > is.radius + 8);
  }
  return { x, z };
}

function makeTreasure() {
  const g = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.5, 8), treasureMat);
  barrel.castShadow = true; g.add(barrel);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.12, 6, 16), cartoonMat(0xb57a12));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; g.add(ring);
  const p = safeSpot();
  g.position.set(p.x, 2.5, p.z);
  scene.add(g);
  treasures.push({ mesh: g, phase: Math.random() * Math.PI * 2, baseY: 2.5 });
  return g;
}
for (let i = 0; i < 14; i++) makeTreasure();

const sparkles = [];
function burst(pos) {
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.28),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffe066 : 0xfff3b0 })
    );
    s.position.copy(pos);
    const v = new THREE.Vector3((Math.random() - 0.5) * 9, Math.random() * 8 + 3, (Math.random() - 0.5) * 9);
    sparkles.push({ mesh: s, vel: v, life: 1 });
    scene.add(s);
  }
}

// ---------- YUNUSLAR ----------
const dolphins = [];
function makeDolphin() {
  const g = new THREE.Group();
  const bodyMat = cartoonMat(0x7ea8d8);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), bodyMat);
  body.scale.set(0.8, 0.85, 2.1); body.castShadow = true; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 8), bodyMat);
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.05, 2.2); g.add(nose);
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.0, 4), bodyMat);
  dorsal.position.set(0, 0.9, -0.2); dorsal.rotation.z = -0.25; g.add(dorsal);
  for (const sx of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 4), bodyMat);
    fin.position.set(sx * 0.65, -0.45, 0.9); fin.rotation.z = sx * 1.9; g.add(fin);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.3, 4), bodyMat);
  tail.position.set(0, 0.1, -2.4); tail.rotation.x = -Math.PI / 2; g.add(tail);
  scene.add(g);
  const d = { mesh: g, cx: 0, cz: 0, radius: 0, angle: Math.random() * Math.PI * 2, speed: 0.35 + Math.random() * 0.2, jumpPhase: Math.random() * Math.PI * 2 };
  dolphins.push(d);
  return d;
}
for (let i = 0; i < 4; i++) {
  const d = makeDolphin();
  const ang = (i / 4) * Math.PI * 2 + Math.random();
  const dist = 45 + Math.random() * 90;
  d.cx = Math.cos(ang) * dist;
  d.cz = Math.sin(ang) * dist;
  d.radius = 14 + Math.random() * 16;
}

// ---------- BULUTLAR ----------
const clouds = [];
for (let i = 0; i < 9; i++) {
  const c = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, fog: false });
  for (let j = 0; j < 4; j++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(4 + Math.random() * 3, 0), mat);
    puff.position.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 6);
    c.add(puff);
  }
  c.position.set((Math.random() - 0.5) * 500, 45 + Math.random() * 30, (Math.random() - 0.5) * 500);
  scene.add(c);
  clouds.push({ mesh: c, vx: 1 + Math.random() * 1.5 });
}

// ---------- SES MOTORU (WebAudio, dosyasız) ----------
let audioCtx = null;
let seaGainNode = null;

function initAudio() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    // Okyanus ambiyansı: filtrelenmiş beyaz gürültü + yavaş dalga LFO'su
    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.94 + white * 0.06; // kahverengi gürültüye yakın, daha boğuk
      data[i] = last * 3.2;
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 520;
    seaGainNode = audioCtx.createGain();
    seaGainNode.gain.value = 0.10;
    // Yavaş kabarma efekti
    const lfo = audioCtx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain).connect(seaGainNode.gain);
    src.connect(lp).connect(seaGainNode).connect(audioCtx.destination);
    src.start(); lfo.start();
  } catch (e) { /* sessiz devam */ }
}

function tone(freqA, freqB, dur, type = 'sine', vol = 0.15) {
  if (!audioCtx) return;
  try {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freqA, audioCtx.currentTime);
    if (freqB) o.frequency.exponentialRampToValueAtTime(freqB, audioCtx.currentTime + dur);
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur + 0.02);
  } catch (e) { /* yoksay */ }
}

const sfx = {
  collect: () => { tone(880, 1760, 0.22, 'sine', 0.16); setTimeout(() => tone(1320, 1980, 0.15, 'sine', 0.08), 60); },
  damage: () => { tone(130, 55, 0.3, 'square', 0.22); },
  levelUp: () => { tone(523, 659, 0.18, 'sine', 0.16); setTimeout(() => tone(659, 880, 0.25, 'sine', 0.16), 160); setTimeout(() => tone(880, 1318, 0.3, 'sine', 0.12), 340); },
  gameOver: () => { tone(330, 165, 0.5, 'sawtooth', 0.14); setTimeout(() => tone(220, 82, 0.8, 'sawtooth', 0.12), 350); },
  dolphin: () => { tone(1200, 2400, 0.12, 'sine', 0.1); },
  start: () => { tone(440, 880, 0.3, 'sine', 0.12); },
};

// ---------- HUD ----------
const el = (id) => document.getElementById(id);
const hudScore = el('hud-score'), hudBest = el('hud-best');
const hudLevel = el('hud-level'), hudTimer = el('hud-timer');
const hudCount = el('hud-count'), hudTarget = el('hud-target');
const hpBar = el('hp-bar'), speedBar = el('speed-bar');
const windArrow = el('wind-arrow'), windText = el('wind-text');
const vignette = el('vignette');
const msgBanner = el('msg-banner');
const titleScreen = el('title-screen'), startBtn = el('start-btn');
const overScreen = el('over-screen');
const overScore = el('over-score'), overLevel = el('over-level'), overCollected = el('over-collected');
const overBest = el('over-best'), restartBtn = el('restart-btn');
const pauseScreen = el('pause-screen');
const inGame = el('in-game-hud');

let msgTimer = null;
function showMsg(text, color = '#ffd95e') {
  msgBanner.textContent = text;
  msgBanner.style.color = color;
  msgBanner.style.opacity = '1';
  if (msgTimer) clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { msgBanner.style.opacity = '0'; }, 1800);
}

function flashDamage() {
  vignette.style.opacity = '0.85';
  setTimeout(() => { vignette.style.opacity = '0'; }, 180);
}

// ---------- OYUN AKIŞI ----------
function resetGame() {
  state.hp = state.maxHp;
  state.score = 0;
  state.collected = 0;
  state.level = 1;
  state.timeLeft = LEVEL_TIME;
  state.target = 8;
  state.speed = 0;
  state.turn = 0;
  state.heading = 0;
  state.pos.set(0, 0, 0);
  state.invuln = 0;
}

function startGame() {
  initAudio();
  resetGame();
  state.mode = 'playing';
  titleScreen.style.display = 'none';
  overScreen.style.display = 'none';
  pauseScreen.style.display = 'none';
  inGame.style.display = 'flex';
  sfx.start();
}

function togglePause() {
  if (state.mode === 'playing') {
    state.mode = 'paused';
    pauseScreen.style.display = 'flex';
    if (seaGainNode) seaGainNode.gain.value = 0.03;
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
    pauseScreen.style.display = 'none';
    if (seaGainNode) seaGainNode.gain.value = 0.10;
  }
}

function gameOver() {
  state.mode = 'gameover';
  sfx.gameOver();
  if (seaGainNode) seaGainNode.gain.value = 0.04;
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem('kaptanYunusBest', String(state.best));
    overBest.textContent = `YENİ REKOR! ${state.best}`;
    overBest.style.color = '#ffd95e';
  } else {
    overBest.textContent = `En iyi rekor: ${state.best}`;
    overBest.style.color = '#cfeef9';
  }
  overScore.textContent = String(state.score);
  overLevel.textContent = String(state.level);
  overCollected.textContent = String(state.collected);
  overScreen.style.display = 'flex';
  inGame.style.display = 'none';
}

function levelUp() {
  state.level += 1;
  state.target = 8 + (state.level - 1) * 3;
  state.timeLeft = LEVEL_TIME;
  state.score += 50;
  state.hp = Math.min(state.hp + 20, state.maxHp);
  sfx.levelUp();
  showMsg(`SEVİYE ${state.level}! Hedef: ${state.target} hazine`, '#7bf3a2');
}

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

// ---------- GÜNCELLEMELER ----------
function updateBoat(dt) {
  const fwd = (keys['ArrowUp'] || keys['KeyW'] || touch.forward) ? 1 : 0;
  const brake = (keys['ArrowDown'] || keys['KeyS']) ? 1 : 0;
  const left = (keys['ArrowLeft'] || keys['KeyA'] || touch.left) ? 1 : 0;
  const right = (keys['ArrowRight'] || keys['KeyD'] || touch.right) ? 1 : 0;

  // Rüzgâr: yelken rüzgârı yakalarsa hızlanır, tersine kürek çekerse yavaşlar
  const windDot = Math.sin(state.heading) * Math.sin(state.windAngle) + Math.cos(state.heading) * Math.cos(state.windAngle);
  const windFactor = 0.75 + windDot * 0.35 * state.windStrength;

  if (fwd) state.speed += ACCEL * windFactor * dt;
  if (brake) state.speed -= BRAKE * dt;
  state.speed *= Math.pow(DRAG, dt * 60);
  const maxEff = MAX_SPEED * (0.85 + windFactor * 0.15);
  state.speed = THREE.MathUtils.clamp(state.speed, -8, maxEff);

  const targetTurn = (left - right) * TURN_RATE * (0.35 + 0.65 * Math.min(Math.abs(state.speed) / MAX_SPEED, 1));
  state.turn += (targetTurn - state.turn) * Math.min(dt * 6, 1);
  state.heading += state.turn * dt;

  state.pos.x += Math.sin(state.heading) * state.speed * dt;
  state.pos.z += Math.cos(state.heading) * state.speed * dt;

  // Ada çarpışması: hasar + dışarı itme
  if (state.invuln > 0) state.invuln -= dt;
  for (const is of islands) {
    const dx = state.pos.x - is.x;
    const dz = state.pos.z - is.z;
    const d = Math.hypot(dx, dz);
    if (d < is.radius + 2.5) {
      const push = is.radius + 2.5 - d;
      state.pos.x += (dx / d) * push;
      state.pos.z += (dz / d) * push;
      if (state.invuln <= 0 && Math.abs(state.speed) > 4) {
        state.hp -= 12;
        state.invuln = 1.2;
        state.speed *= 0.3;
        sfx.damage();
        flashDamage();
        showMsg(`GÖVDE HASARI! -12 (${Math.max(state.hp, 0)}/100)`, '#ff7a59');
        if (state.hp <= 0) { state.hp = 0; gameOver(); return; }
      } else {
        state.speed *= 0.5;
      }
    }
  }

  // Sınır
  const distFromCenter = Math.hypot(state.pos.x, state.pos.z);
  if (distFromCenter > 240) {
    state.pos.multiplyScalar(240 / distFromCenter);
    state.speed *= 0.6;
    showMsg('Açık deniz sınırı! Geri dön kaptan.', '#cfeef9');
  }

  // Sallanma
  const t = state.elapsed;
  const wx = state.pos.x, wz = state.pos.z;
  const h = waveHeight(wx, wz, t);
  boat.position.set(wx, h + 0.45, wz);
  boat.rotation.y = state.heading;
  boat.rotation.z = Math.sin(t * 1.3) * 0.045 + state.turn * 0.12;
  boat.rotation.x = Math.sin(t * 0.9 + 1) * 0.035 + (fwd ? -0.02 : 0) + (brake ? 0.03 : 0);

  if (flag.parent === boat) flag.rotation.y = Math.sin(t * 6) * 0.3;

  // Su izi
  const spd = Math.abs(state.speed);
  wake.position.set(wx - Math.sin(state.heading) * 7.2, h + 0.55, wz - Math.cos(state.heading) * 7.2);
  wake.rotation.y = state.heading;
  wake.scale.set(1 + spd * 0.04, 1, 1 + spd * 0.05);
  wakeMat.opacity = Math.min(spd / 8, 1) * 0.5;
}

function updateTreasures() {
  for (let i = treasures.length - 1; i >= 0; i--) {
    const tr = treasures[i];
    tr.phase += 0.033;
    tr.mesh.position.y = tr.baseY + Math.sin(tr.phase) * 0.5;
    tr.mesh.rotation.y += 0.025;

    const d = Math.hypot(tr.mesh.position.x - state.pos.x, tr.mesh.position.z - state.pos.z);
    if (d < 3.6 && state.mode === 'playing') {
      burst(tr.mesh.position.clone());
      sfx.collect();
      state.score += 10;
      state.collected += 1;
      scene.remove(tr.mesh);
      treasures.splice(i, 1);
      makeTreasure();
      showMsg(`+10 Hazine! (${state.collected}/${state.target})`, '#ffd95e');

      if (state.collected >= state.target) levelUp();
    }
  }
}

function updateDolphins() {
  for (const d of dolphins) {
    d.angle += d.speed * 0.016;
    d.jumpPhase += 0.014;
    const jump = Math.max(0, Math.sin(d.jumpPhase));
    const arc = jump * jump * 6.5;
    const x = d.cx + Math.cos(d.angle) * d.radius;
    const z = d.cz + Math.sin(d.angle) * d.radius;
    d.mesh.position.set(x, 0.5 + arc + waveHeight(x, z, state.elapsed) * 0.4, z);
    const tangent = d.angle + Math.PI / 2 * (d.speed > 0 ? 1 : -1);
    d.mesh.rotation.y = -tangent + Math.PI / 2;
    d.mesh.rotation.z = Math.sin(d.jumpPhase) * 0.7;

    // Yakından geçme bonusu
    if (state.mode === 'playing' && state.dolphinCooldown <= 0) {
      const dist = Math.hypot(x - state.pos.x, z - state.pos.z);
      if (dist < 9) {
        state.score += 5;
        state.dolphinCooldown = 6;
        sfx.dolphin();
        showMsg('Yunus bonusu +5! 🐬', '#9be4f7');
      }
    }
  }
  if (state.dolphinCooldown > 0) state.dolphinCooldown -= 0.016;
}

function updateWind(dt) {
  // Rüzgâr yönü yavaşça döner, kuvveti dalgalanır
  state.windAngle += Math.sin(state.elapsed * 0.13) * 0.15 * dt;
  state.windStrength = 0.8 + Math.sin(state.elapsed * 0.09) * 0.25 + Math.sin(state.elapsed * 0.23) * 0.1;
}

function updateSparkles(dt) {
  for (let i = sparkles.length - 1; i >= 0; i--) {
    const s = sparkles[i];
    s.life -= dt * 1.4;
    s.vel.y -= 18 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    s.mesh.rotation.x += dt * 8;
    s.mesh.rotation.y += dt * 7;
    s.mesh.scale.setScalar(Math.max(s.life, 0.01));
    if (s.life <= 0) { scene.remove(s.mesh); sparkles.splice(i, 1); }
  }
}

function updateCamera(dt) {
  const behind = 18 + Math.min(Math.abs(state.speed) * 0.35, 6);
  const targetX = state.pos.x - Math.sin(state.heading) * behind;
  const targetZ = state.pos.z - Math.cos(state.heading) * behind;
  const targetY = boat.position.y + 9;
  camPos.x += (targetX - camPos.x) * Math.min(dt * 3.2, 1);
  camPos.y += (targetY - camPos.y) * Math.min(dt * 3.2, 1);
  camPos.z += (targetZ - camPos.z) * Math.min(dt * 3.2, 1);
  camera.position.copy(camPos);
  camTarget.set(state.pos.x, boat.position.y + 3, state.pos.z);
  camera.lookAt(camTarget);
}

function updateHUD() {
  hudScore.textContent = String(state.score);
  hudBest.textContent = String(state.best);
  hudLevel.textContent = String(state.level);
  hudCount.textContent = String(state.collected);
  hudTarget.textContent = String(state.target);
  const tl = Math.max(state.timeLeft, 0);
  hudTimer.textContent = `${Math.floor(tl / 60)}:${String(Math.floor(tl % 60)).padStart(2, '0')}`;
  hudTimer.style.color = tl < 15 ? '#ff7a59' : '#fff';
  hpBar.style.width = Math.max((state.hp / state.maxHp) * 100, 0) + '%';
  hpBar.style.background = state.hp > 50 ? 'linear-gradient(90deg,#6fe3a1,#3fbf72)'
    : state.hp > 25 ? 'linear-gradient(90deg,#ffd95e,#e0a030)'
    : 'linear-gradient(90deg,#ff7a59,#d04530)';
  speedBar.style.width = Math.min(Math.abs(state.speed) / MAX_SPEED * 100, 100) + '%';

  // Rüzgâr oku: gemiye göre göreli yön
  const rel = state.windAngle - state.heading;
  const deg = (-rel * 180 / Math.PI).toFixed(0);
  windArrow.style.transform = `rotate(${deg}deg)`;
  const wf = 0.75 + (Math.cos(rel) * 0.35 * state.windStrength);
  windText.textContent = wf > 1.05 ? 'RÜZGÂR ARKADAN' : wf > 0.9 ? 'YAN RÜZGÂR' : 'RÜZGÂR ÖNDEDİR';
}

// ---------- ANA DÖNGÜ ----------
const clock = new THREE.Clock();
const camPos = new THREE.Vector3(0, 12, -20);
const camTarget = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  state.elapsed += dt;
  const t = state.elapsed;

  updateSea(t);
  updateWind(dt);
  updateTreasures();
  updateDolphins();
  updateSparkles(dt);

  if (state.mode === 'playing') {
    updateBoat(dt);
    if (state.mode !== 'playing') { renderer.render(scene, camera); return; } // oyun bittiyse bu kareyi bitir
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) { gameOver(); }
  }

  for (const c of clouds) {
    c.mesh.position.x += c.vx * dt;
    if (c.mesh.position.x > 300) c.mesh.position.x = -300;
  }
  for (const is of islands) {
    is.mesh.position.y = waveHeight(is.x, is.z, t) * 0.15;
  }

  updateCamera(dt);
  updateHUD();
  drawMinimap();
  sunDisk.position.set(camera.position.x + 160, 180, camera.position.z - 260);
  sky.position.set(camera.position.x, 0, camera.position.z);
  sea.position.set(Math.round(camera.position.x / 8) * 8, 0, Math.round(camera.position.z / 8) * 8);

  renderer.render(scene, camera);
}

boat.position.set(0, 0.5, 0);
updateSea(0);
updateHUD();
animate();

// ---------- MİNİ-HARİTA ----------
const minimap = document.getElementById('minimap');
const mctx = minimap ? minimap.getContext('2d') : null;

function drawMinimap() {
  if (!mctx) return;
  const size = minimap.width;
  const c = size / 2;
  const R = c - 4;
  const WORLD = 260; // harita yarıçapı (oyun dünyası birimi)
  const s = R / WORLD;

  mctx.clearRect(0, 0, size, size);

  // Su zemini
  mctx.save();
  mctx.beginPath();
  mctx.arc(c, c, R, 0, Math.PI * 2);
  mctx.clip();
  const grd = mctx.createRadialGradient(c, c, 4, c, c, R);
  grd.addColorStop(0, '#0f7c8f');
  grd.addColorStop(1, '#063441');
  mctx.fillStyle = grd;
  mctx.fillRect(0, 0, size, size);

  // Adalar
  for (const is of islands) {
    mctx.fillStyle = '#67c26a';
    mctx.beginPath();
    mctx.arc(c + is.x * s, c + is.z * s, Math.max(is.radius * s, 3), 0, Math.PI * 2);
    mctx.fill();
  }

  // Hazineler (en yakın olanı parlat)
  let nearD = 1e9, nearT = null;
  for (const tr of treasures) {
    const dx = tr.mesh.position.x - state.pos.x;
    const dz = tr.mesh.position.z - state.pos.z;
    const d = dx * dx + dz * dz;
    if (d < nearD) { nearD = d; nearT = tr; }
  }
  for (const tr of treasures) {
    mctx.fillStyle = tr === nearT ? '#ffe98a' : '#b57a12';
    mctx.beginPath();
    mctx.arc(c + tr.mesh.position.x * s, c + tr.mesh.position.z * s, tr === nearT ? 3.5 : 2.2, 0, Math.PI * 2);
    mctx.fill();
  }

  // Yunuslar
  mctx.fillStyle = '#7ea8d8';
  for (const d of dolphins) {
    mctx.beginPath();
    mctx.arc(c + d.mesh.position.x * s, c + d.mesh.position.z * s, 2, 0, Math.PI * 2);
    mctx.fill();
  }

  // Gemi (yön oklu)
  const bx = c + state.pos.x * s, bz = c + state.pos.z * s;
  mctx.save();
  mctx.translate(bx, bz);
  mctx.rotate(state.heading);
  mctx.fillStyle = '#ffffff';
  mctx.beginPath();
  mctx.moveTo(0, 6); mctx.lineTo(4, -4); mctx.lineTo(0, -1.5); mctx.lineTo(-4, -4);
  mctx.closePath(); mctx.fill();
  mctx.restore();

  // Kenar halkası
  mctx.restore();
  mctx.strokeStyle = 'rgba(255,255,255,0.55)';
  mctx.lineWidth = 2;
  mctx.beginPath();
  mctx.arc(c, c, R, 0, Math.PI * 2);
  mctx.stroke();
}

// Hata ayıklama / test için dışa açık
window.__game = state;
