// ============================================================
// KAPTAN YUNUS - 3D Deniz Keşif Oyunu (v3 - Çırak AI, Balıkçılık, Gece, Liman)
// Seviyeler · Gece-Gündüz Döngüsü · Balık Tutma · Liman (Ev) · Çırak (OpenRouter)
// ============================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { askCirak } from './ai.js';
import { gerstnerHeight, makeSea, buildIsland, makeComposer } from './gfx.js';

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

// ---------- GECE-GÜNDÜZ PALETLERİ ----------
const SKY_DAY = { top: new THREE.Color(0x2f8fc9), mid: new THREE.Color(0x93d4ee), bottom: new THREE.Color(0xf6dfae) };
const SKY_SET = { top: new THREE.Color(0x5a4a8a), mid: new THREE.Color(0xd97f5a), bottom: new THREE.Color(0xffc98a) };
const SKY_NIGHT = { top: new THREE.Color(0x050a1e), mid: new THREE.Color(0x0b1630), bottom: new THREE.Color(0x14263e) };

// ---------- YILDIZLAR ----------
const starGeo = new THREE.BufferGeometry();
{
  const n = 420, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const az = Math.random() * Math.PI * 2;
    const el = Math.random() * Math.PI * 0.48;
    const r = 480;
    arr[i * 3] = Math.cos(az) * Math.cos(el) * r;
    arr[i * 3 + 1] = Math.sin(el) * r + 20;
    arr[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
}
const starMat = new THREE.PointsMaterial({ color: 0xcfe6ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

// ---------- AY ----------
const moonDisk = new THREE.Mesh(
  new THREE.SphereGeometry(9, 16, 16),
  new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false })
);
scene.add(moonDisk);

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
scene.add(sun.target);
const fill = new THREE.DirectionalLight(0xffd2a8, 0.5); // ters ışıkta gemiyi aydınlatır
scene.add(fill);

const sunDisk = new THREE.Mesh(
  new THREE.SphereGeometry(14, 20, 20),
  new THREE.MeshBasicMaterial({ color: 0xffe98a, fog: false })
);
sunDisk.position.set(160, 180, -260);
scene.add(sunDisk);

// ---------- DENİZ (vertex renkli, köpüklü) ----------
const SEA_SIZE = 640;
const SEA_SEG = IS_MOBILE ? 100 : 160;
const ocean = makeSea(SEA_SIZE, SEA_SEG);
const sea = ocean.mesh, seaMat = ocean.mat;
scene.add(sea);
const { composer, grade } = makeComposer(renderer, scene, camera, IS_MOBILE);

// Dalga şiddeti: rüzgâr güçlendikçe deniz kabarır
let waveAmp = 1;
const waveHeight = (x, z, t) => gerstnerHeight(x, z, t, waveAmp);
function updateSea(t) { ocean.uniforms.uTime.value = t; ocean.uniforms.uAmp.value = waveAmp; }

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

// ---------- GÜVERTE DONANIMI: ÇIRAK · FENER · OLTA ----------
const deckItems = new THREE.Group();

// Çırak (tayfa)
const cirakMesh = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 8), cartoonMat(0x3f7fbf));
  body.position.y = 0.65; body.castShadow = true; cirakMesh.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), cartoonMat(0xf0c8a0));
  head.position.y = 1.55; head.castShadow = true; cirakMesh.add(head);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.16, 10), cartoonMat(0xd64545));
  cap.position.y = 1.82; cap.castShadow = true; cirakMesh.add(cap);
}
cirakMesh.position.set(-0.9, 1.75, -0.4);
cirakMesh.rotation.y = 0.5;
deckItems.add(cirakMesh);

// Gemi feneri (gece yanar)
const lantern = new THREE.PointLight(0xffc873, 0, 30, 2);
lantern.position.set(0, 4.4, -1.8);
deckItems.add(lantern);
const lanternBulb = new THREE.Mesh(
  new THREE.SphereGeometry(0.24, 8, 8),
  new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0 })
);
lanternBulb.position.set(0, 4.4, -1.8);
deckItems.add(lanternBulb);

// Olta kamışı
const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 2.2, 6), cartoonMat(0x4a3220));
rod.position.set(0.95, 2.7, 0.6);
rod.rotation.set(-0.7, 0, -0.25);
deckItems.add(rod);

boat.add(deckItems);
scene.add(boat);

// Olta ipi + şamandıra (dünya uzayında)
const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
const fishLine = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, -1, 0)]),
  lineMat
);
fishLine.visible = false;
scene.add(fishLine);
const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), cartoonMat(0xd64545));
bobber.visible = false;
scene.add(bobber);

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
    boat.add(deckItems); // çırak, fener ve oltayı gerçek modele de taşı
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
  coins: 0,            // kese
  fishBag: 0,          // torbadaki balık sayısı
  fishValue: 0,        // satılacak balık toplam değeri
  fishing: 'idle',     // idle | waiting | bite
  fishTimer: 0,
  biteWindow: 0,
  dayTime: 0.45,       // 0=şafak 0.25=öğle 0.5=günbatımı 0.75=gece yarısı
  docked: false,
  cirakCooldown: 10,
  aiPending: false,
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
  if (e.code === 'KeyF') actionPress();
  if (e.code === 'Space') reelPress();
  if (e.code === 'KeyR') repairPress();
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
{
  const b = document.getElementById('btn-action');
  if (b) b.addEventListener('pointerdown', (e) => { e.preventDefault(); initAudio(); actionPress(); });
}
if (IS_MOBILE) document.body.classList.add('touch-mode');

// ---------- ADALAR ----------
const islands = [];
function makeIsland(x, z, scale) {
  const g = new THREE.Group();
  buildIsland(g, 12, islands.length * 17.3 + 3.1);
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

// ---------- LİMAN (EV) ----------
const HOME = { x: 0, z: -34 };
function makeHome() {
  const g = new THREE.Group();
  buildIsland(g, 16, 91.7, true);

  // Deniz feneri
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 9, 12), cartoonMat(0xf2ede0));
  tower.position.set(3, 6.5, 3); tower.castShadow = true; g.add(tower);
  const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.6, 12), cartoonMat(0xd64545));
  lampRoom.position.set(3, 11.6, 3); lampRoom.castShadow = true; g.add(lampRoom);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.2, 12), cartoonMat(0x8a2f2f));
  roof.position.set(3, 13.1, 3); roof.castShadow = true; g.add(roof);
  const lampLight = new THREE.PointLight(0xffd98a, 0, 70, 1.6);
  lampLight.position.set(3, 11.8, 3);
  g.add(lampLight);

  // Liman evi
  const house = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 3.4), cartoonMat(0xf2ede0));
  house.position.set(-3, 3.4, 2); house.castShadow = true; g.add(house);
  const houseRoof = new THREE.Mesh(new THREE.ConeGeometry(3, 1.8, 4), cartoonMat(0xd64545));
  houseRoof.position.set(-3, 5.8, 2); houseRoof.rotation.y = Math.PI / 4; houseRoof.castShadow = true; g.add(houseRoof);

  // İskele (denize uzanan)
  const dock = new THREE.Group();
  const plankMat = cartoonMat(0x9b6a35);
  for (let i = 0; i < 7; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3, 0.25, 1.1), plankMat);
    plank.position.set(0, 1.5, 1.2 + i * 1.35);
    plank.castShadow = true; plank.receiveShadow = true;
    dock.add(plank);
  }
  dock.position.set(-3.2, 0, 12);
  g.add(dock);

  g.position.set(HOME.x, 0, HOME.z);
  scene.add(g);
  return { lampLight, group: g };
}
const home = makeHome();
islands.push({ x: HOME.x, z: HOME.z, radius: 16, mesh: home.group });
const dockPoint = { x: HOME.x - 3.2, z: HOME.z + 20 };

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
  cast: () => { tone(300, 90, 0.25, 'sine', 0.08); },
  bite: () => { tone(700, 1100, 0.08, 'square', 0.12); setTimeout(() => tone(900, 1400, 0.08, 'square', 0.12), 90); },
  coin: () => { tone(1046, 1568, 0.14, 'triangle', 0.14); },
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
const hudCoins = el('hud-coins'), hudFish = el('hud-fish');
const clockIcon = el('clock-icon'), clockText = el('clock-text');
const fishPrompt = el('fish-prompt');
const cirakBubble = el('cirak-bubble'), cirakTextEl = el('cirak-text');
const dockPanel = el('dock-panel'), dockText = el('dock-text');

let msgTimer = null;
function showMsg(text, color = '#ffd95e') {
  msgBanner.textContent = text;
  msgBanner.style.color = color;
  msgBanner.style.opacity = '1';
  if (msgTimer) clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { msgBanner.style.opacity = '0'; }, 1800);
}

// ============================================================
// ÇIRAK: konuşma balonu + yerel yedek repler + OpenRouter/Claude köprüsü
// ============================================================
let cirakTimer = null;
function cirakSay(text) {
  if (!text) return;
  cirakBubble.style.display = 'block';
  cirakTextEl.textContent = text;
  if (cirakTimer) clearTimeout(cirakTimer);
  cirakTimer = setTimeout(() => { cirakBubble.style.display = 'none'; }, 6000);
}

const CIRAK_LINES = {
  ambient: [
    'Yelkenler nizamda kaptan, emrin bekler!',
    'Deniz bugün coşkulu, dikkatli seyredelim.',
    'Martılar uğultuyor... balık var sularında!',
    'Güverte tertemiz, nizam tamam kaptan.',
    'Rüzgârı arkana alırsan yelken doler kaptan.',
  ],
  night: [
    'Gece indi, feneri yaktım kaptan.',
    'Gökyüzü yıldız kaynağı... balıklar da uyanık!',
    'Geceleri balıklar daha cesur olur, bilirsin kaptan.',
  ],
  damage: [
    'Kaptan, gövde zarar gördü!',
    'Aman kaptan, o adalar hepimizi batırır!',
    'Omuzlashma oldu! Gövdeyi kontrol edin.',
  ],
  levelup: [
    'Yeni seviye, yeni hazineler kaptan!',
    'Nizam tamam, seyre devam kaptan!',
  ],
  catch: [
    'Elinize sağlık kaptan, iri balık!',
    'Kazana aldım kaptan, akşam pişer bu!',
  ],
  dock: [
    'Hoş geldiniz limana kaptan!',
    'Balıkları satıp gövdeyi onaralım kaptan.',
  ],
  cast: [
    'Olta suda kaptan, bekliyoruz.',
    'Sabır ister kaptan, balık kámildir.',
  ],
  escape: [
    'Kaçtı! Daha hızlı çekmeliydik kaptan.',
    'Of... bir dahaki sefere kaptan.',
  ],
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// OpenRouter/Claude'a bağlı Çırak — arka planda, sessizce. Arıza olursa yerel rep devreye girer.
let aiFails = 0;
async function cirakAI(event = 'ambient') {
  if (state.mode !== 'playing' && event !== 'greeting') return false;
  if (state.aiPending || aiFails >= 2) return false;
  state.aiPending = true;
  try {
    const text = await askCirak({
      seviye: state.level, puan: state.score, govde: Math.round(state.hp),
      hiz: Math.round(Math.abs(state.speed)), ruzgar: Number(state.windStrength.toFixed(2)),
      altin: state.coins, balik: state.fishBag,
      hazina: state.collected + '/' + state.target,
      saat: dayLabel(), yer: state.docked ? 'limanda' : 'açıkta',
    }, event);
    if (text) { cirakSay(text); aiFails = 0; return true; }
    aiFails += 1;
    return false;
  } catch (e) {
    aiFails += 1;
    return false;
  } finally {
    state.aiPending = false;
  }
}

function updateCirakAmbient(dt) {
  if (state.mode !== 'playing') return;
  state.cirakCooldown -= dt;
  if (state.cirakCooldown <= 0) {
    state.cirakCooldown = 26;
    cirakAI('ambient').then((ok) => {
      if (!ok) cirakSay(pick(isNight() ? CIRAK_LINES.night : CIRAK_LINES.ambient));
    });
  }
}

// ============================================================
// GECE-GÜNDÜZ DÖNGÜSÜ
// ============================================================
const DAY_LENGTH = 170; // tam tur (sn)
const FOG_DAY = new THREE.Color(0xaad9ea);
const FOG_DUSK = new THREE.Color(0xe8b58a);
const FOG_NIGHT = new THREE.Color(0x0a1626);
const SUN_COLOR = new THREE.Color(0xfff2d0);
const DUSK_COLOR = new THREE.Color(0xff9a4d);
const MOON_COLOR = new THREE.Color(0x9ab4ff);
const _fogC = new THREE.Color(), _sunC = new THREE.Color();
const _skyTop = new THREE.Color(), _skyMid = new THREE.Color(), _skyBot = new THREE.Color();
let _lastDayLabel = '';

function dayElev() { return Math.sin(state.dayTime * Math.PI * 2); }
function isNight() { return dayElev() < 0; }
function dayLabel() {
  const e = dayElev();
  if (e > 0.35) return 'GÜNDÜZ';
  if (e > 0) return Math.cos(state.dayTime * Math.PI * 2) > 0 ? 'SABAH' : 'AKŞAMÜSTÜ';
  if (e > -0.2) return 'GÜN BATIMI';
  return 'GECE';
}

function updateDayNight(dt) {
  const golden = Math.abs(dayElev() - 0.18) < 0.25; // altın saat daha yavaş aksın
  state.dayTime = (state.dayTime + (dt / DAY_LENGTH) * (golden ? 0.35 : 1)) % 1;
  const e = dayElev();
  const dayK = THREE.MathUtils.clamp(e * 2.2 + 0.15, 0, 1);        // 0 = gece, 1 = gündüz
  const duskK = THREE.MathUtils.clamp(1 - Math.abs(e - 0.12) * 2.2, 0, 1); // ufuk çizgisi = gün batımı

  _skyTop.copy(SKY_NIGHT.top).lerp(SKY_DAY.top, dayK).lerp(SKY_SET.top, duskK * 0.75);
  _skyMid.copy(SKY_NIGHT.mid).lerp(SKY_DAY.mid, dayK).lerp(SKY_SET.mid, duskK * 0.85);
  _skyBot.copy(SKY_NIGHT.bottom).lerp(SKY_DAY.bottom, dayK).lerp(SKY_SET.bottom, duskK * 0.95);
  skyMat.uniforms.topColor.value.copy(_skyTop);
  skyMat.uniforms.midColor.value.copy(_skyMid);
  skyMat.uniforms.bottomColor.value.copy(_skyBot);

  _fogC.copy(FOG_NIGHT).lerp(FOG_DAY, dayK).lerp(FOG_DUSK, duskK * 0.6);
  scene.fog.color.copy(_fogC);
  scene.fog.near = THREE.MathUtils.lerp(46, 90, dayK);
  scene.fog.far = THREE.MathUtils.lerp(190, 340, dayK);

  _sunC.copy(MOON_COLOR).lerp(SUN_COLOR, dayK).lerp(DUSK_COLOR, duskK * 0.7);
  sun.color.copy(_sunC);
  sun.intensity = 0.12 + dayK * 1.18 + duskK * 0.9;
  seaMat.specular.set(0x2e6478).lerp(DUSK_COLOR, duskK * 0.8);
  grade.uniforms.uWarm.value = duskK;
  hemi.intensity = 0.3 + dayK * 0.8 + duskK * 0.5;
  hemi.color.set(0xcfeeff).lerp(DUSK_COLOR, duskK * 0.5); // ters ışıkta dolgu

  // Güneş konumu (gündüz) — yön ışığı gemiyle gezsin, gölge hep yakın olsun
  const ang = state.dayTime * Math.PI * 2;
  const sy = Math.sin(ang);
  sun.position.set(state.pos.x + Math.cos(ang) * 90, Math.max(sy * 110, 28), state.pos.z + 45);
  sun.target.position.set(state.pos.x, 0, state.pos.z);
  sun.target.updateMatrixWorld();

  sunDisk.material.color.copy(_sunC).multiplyScalar(2.6); // bloom için HDR
  sunDisk.position.set(camera.position.x + Math.cos(ang) * 170, Math.max(sy * 120, -60), camera.position.z + 260);
  moonDisk.position.set(camera.position.x - Math.cos(ang) * 170, Math.max(-sy * 170, -60), camera.position.z - 220);

  starMat.opacity = (1 - dayK) * 0.9;
  stars.position.set(camera.position.x, 0, camera.position.z);

  // Fenerler (gece)
  const nightK = 1 - dayK;
  lantern.intensity = nightK * 1.9;
  lanternBulb.material.opacity = Math.min(nightK * 1.5, 1);
  home.lampLight.intensity = nightK * 2.8;

  // Deniz karartma (vertex renklerinin üstüne çarpan)
  seaMat.color.setScalar(0.3 + dayK * 0.7); // gece denizi karart

  // Saat etiketi + gece olayı
  const label = dayLabel();
  if (label !== _lastDayLabel) {
    if (label === 'GECE' && state.mode === 'playing') {
      showMsg('GECE ÇÖKTÜ — fenerler yandı', '#9be4f7');
      cirakSay(pick(CIRAK_LINES.night));
    }
    _lastDayLabel = label;
  }
}

// ============================================================
// BALIK TUTMA
// ============================================================
const FISH_TYPES = [
  { name: 'Sardalya', value: 6, weight: 50 },
  { name: 'Çupra', value: 12, weight: 30 },
  { name: 'Orkinos', value: 20, weight: 15 },
  { name: 'Kılıç Balığı', value: 35, weight: 5 },
];
const FISH_TOTAL_W = FISH_TYPES.reduce((a, f) => a + f.weight, 0);

function resetFishing() {
  state.fishing = 'idle';
  fishLine.visible = false;
  bobber.visible = false;
  fishPrompt.style.display = 'none';
  fishPrompt.className = '';
}

function catchFish() {
  let roll = Math.random() * FISH_TOTAL_W;
  let fish = FISH_TYPES[0];
  for (const f of FISH_TYPES) { if (roll < f.weight) { fish = f; break; } roll -= f.weight; }
  const bonus = isNight() ? 1.5 : 1;
  const val = Math.round(fish.value * bonus);
  state.fishBag += 1;
  state.fishValue += val;
  state.score += Math.round(val / 2);
  sfx.coin();
  splash(state.pos.x, state.pos.z);
  showMsg(fish.name + ' yakalandı! +' + val + ' altın değeri' + (bonus > 1 ? ' — gece avı bonusu!' : ''), '#9be4f7');
  cirakSay(pick(CIRAK_LINES.catch));
  resetFishing();
}

function splash(x, z) {
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(
      new THREE.TetrahedronGeometry(0.22),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xbfeaff : 0xffffff })
    );
    s.position.set(x, 0.8, z);
    const v = new THREE.Vector3((Math.random() - 0.5) * 7, Math.random() * 7 + 2, (Math.random() - 0.5) * 7);
    sparkles.push({ mesh: s, vel: v, life: 0.8 });
    scene.add(s);
  }
}

function actionPress() {
  initAudio();
  if (state.mode !== 'playing') return;
  if (state.docked) { repairPress(); return; }
  if (state.fishing === 'idle') {
    if (Math.abs(state.speed) >= 3) { showMsg('Balık tutmak için yavaşla kaptan!', '#cfeef9'); return; }
    state.fishing = 'waiting';
    state.fishTimer = (3 + Math.random() * 6) * (isNight() ? 0.65 : 1);
    fishLine.visible = true;
    bobber.visible = true;
    fishPrompt.style.display = 'block';
    fishPrompt.className = '';
    fishPrompt.textContent = 'Olta suda... ısırığı bekle (F: geri çek)';
    sfx.cast();
    cirakSay(pick(CIRAK_LINES.cast));
  } else if (state.fishing === 'waiting') {
    resetFishing();
    showMsg('Olta toplandı.', '#cfeef9');
  } else if (state.fishing === 'bite') {
    catchFish();
  }
}

function reelPress() {
  if (state.fishing === 'bite') catchFish();
}

function updateFishing(dt) {
  if (state.fishing === 'idle') return;
  const t = state.elapsed;
  if (state.fishing === 'waiting') {
    state.fishTimer -= dt;
    if (state.fishTimer <= 0) {
      state.fishing = 'bite';
      state.biteWindow = 1.15;
      sfx.bite();
      fishPrompt.className = 'bite';
      fishPrompt.textContent = 'ISIRDI! ŞİMDİ ÇEK! (Boşluk / F)';
    }
  } else if (state.fishing === 'bite') {
    state.biteWindow -= dt;
    if (state.biteWindow <= 0) {
      cirakSay(pick(CIRAK_LINES.escape));
      showMsg('Balık kaçtı!', '#ff9a8a');
      resetFishing();
    }
  }
  // Olta ipi: kamışı ucundan şamandıraya
  const rodTip = new THREE.Vector3();
  rod.getWorldPosition(rodTip);
  rodTip.y += 1.1;
  const bx = state.pos.x + Math.sin(state.heading) * 6.5;
  const bz = state.pos.z + Math.cos(state.heading) * 6.5;
  const dip = state.fishing === 'bite' ? -0.55 : Math.sin(t * 2.2) * 0.12;
  bobber.position.set(bx, waveHeight(bx, bz, t) * waveAmp + 0.25 + dip, bz);
  const posAttr = fishLine.geometry.attributes.position;
  posAttr.setXYZ(0, rodTip.x, rodTip.y, rodTip.z);
  posAttr.setXYZ(1, bobber.position.x, bobber.position.y, bobber.position.z);
  posAttr.needsUpdate = true;
}

// ============================================================
// LİMAN (EV): balık satışı + gövde onarımı
// ============================================================
function dockRepairCost() { return Math.ceil((state.maxHp - state.hp) / 2); }

function updateDockPanel() {
  const cost = dockRepairCost();
  dockText.innerHTML =
    'Balıklar liman kasasına satılır.<br />' +
    'Gövde: <b>' + Math.round(state.hp) + '/100</b> — Onarım: <b>' + cost + ' altın</b> (<b>R</b> tuşu ya da olta düğmesi)<br />' +
    'Kesede: <b>' + state.coins + '</b> altın';
}

function enterDock() {
  state.docked = true;
  dockPanel.style.display = 'block';
  if (state.fishBag > 0) {
    state.coins += state.fishValue;
    showMsg('Balıklar satıldı: +' + state.fishValue + ' altın (' + state.fishBag + ' balık)', '#ffd95e');
    state.fishBag = 0;
    state.fishValue = 0;
    sfx.coin();
  } else {
    showMsg('Limanda demirdeyiz kaptan.', '#cfeef9');
  }
  updateDockPanel();
  cirakSay(pick(CIRAK_LINES.dock));
  cirakAI('dock');
}

function exitDock() {
  state.docked = false;
  dockPanel.style.display = 'none';
}

function repairPress() {
  if (!state.docked || state.mode !== 'playing') return;
  if (state.hp >= state.maxHp) { showMsg('Gövde tertemiz kaptan.', '#cfeef9'); return; }
  const cost = dockRepairCost();
  if (state.coins < cost) { showMsg('Altın yetmiyor! Onarım ' + cost + ' altın.', '#ff7a59'); return; }
  state.coins -= cost;
  state.hp = state.maxHp;
  sfx.coin();
  showMsg('Gövde onarıldı!', '#7bf3a2');
  updateDockPanel();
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
  state.coins = 0;
  state.fishBag = 0;
  state.fishValue = 0;
  state.dayTime = 0.45;
  resetFishing();
  exitDock();
  state.cirakCooldown = 10;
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
  cirakSay('Hoş geldin kaptan! Ben Çırak — emrin bekler.');
  cirakAI('greeting');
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
  cirakSay(pick(CIRAK_LINES.levelup));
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
        cirakSay(pick(CIRAK_LINES.damage));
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

  // Liman: iskeleye yavaş yanaşınca demir at
  const dd = Math.hypot(state.pos.x - dockPoint.x, state.pos.z - dockPoint.z);
  const nearDock = dd < 6.5;
  if (nearDock && Math.abs(state.speed) < 1.5 && state.fishing === 'idle') {
    if (!state.docked) enterDock();
  } else if (state.docked && (!nearDock || Math.abs(state.speed) > 2)) {
    exitDock();
  }

  // Sallanma
  const t = state.elapsed;
  const wx = state.pos.x, wz = state.pos.z;
  const h = waveHeight(wx, wz, t) * waveAmp;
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

  // Kese / balık / saat
  hudCoins.textContent = String(state.coins);
  hudFish.textContent = String(state.fishBag);
  const elev = dayElev();
  clockText.textContent = dayLabel();
  clockText.style.color = elev > 0 ? '#ffd95e' : '#9be4f7';
  clockIcon.textContent = elev > 0 ? '☀' : '☾';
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
  waveAmp = 0.82 + state.windStrength * 0.3;
  updateDayNight(dt);
  updateFishing(dt);
  updateTreasures();
  updateDolphins();
  updateSparkles(dt);

  if (state.mode === 'playing') {
    updateBoat(dt);
    if (state.mode !== 'playing') { composer.render(); return; } // oyun bittiyse bu kareyi bitir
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
  fill.position.set(camera.position.x - state.pos.x, 10, camera.position.z - state.pos.z);
  updateHUD();
  updateCirakAmbient(dt);
  drawMinimap();
  sky.position.set(camera.position.x, 0, camera.position.z);
  sea.position.set(Math.round(camera.position.x / (SEA_SIZE / SEA_SEG)) * (SEA_SIZE / SEA_SEG), 0, Math.round(camera.position.z / (SEA_SIZE / SEA_SEG)) * (SEA_SIZE / SEA_SEG));

  composer.render();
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

  // Liman (ev) — altın halka
  mctx.fillStyle = '#ffd95e';
  mctx.beginPath();
  mctx.arc(c + HOME.x * s, c + HOME.z * s, 5.5, 0, Math.PI * 2);
  mctx.fill();
  mctx.fillStyle = '#08344a';
  mctx.font = 'bold 7px sans-serif';
  mctx.textAlign = 'center';
  mctx.fillText('EV', c + HOME.x * s, c + HOME.z * s + 2.5);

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
window.__test = { actionPress, repairPress, dockPoint, isNight, state };
