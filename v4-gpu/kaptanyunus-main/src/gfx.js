// Gerstner deniz, fraktal ada, GPU instancing, bloom + renk düzenleme
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// ---------- GERSTNER DALGALARI ---------- [yönX, yönZ, boy, genlik]
const STEEP = 1.8;
const W = [[1, 0.3, 60, 0.65], [0.5, 1, 38, 0.42], [-0.3, 0.8, 25, 0.26], [0.9, -0.5, 16, 0.16]]
  .map(([dx, dz, len, a]) => {
    const l = Math.hypot(dx, dz), k = (Math.PI * 2) / len;
    return { dx: dx / l, dz: dz / l, k, a, w: Math.sqrt(9.8 * k) * 0.6 };
  });

// (x,z) noktasındaki yükseklik (genlik 1 için). Yatay kaymayı 3 adımda tersine çözer.
export function gerstnerHeight(x, z, t, amp) {
  let px = x, pz = z, y = 0;
  for (let n = 0; n < 4; n++) {
    let ox = 0, oz = 0;
    y = 0;
    for (const w of W) {
      const f = w.k * (w.dx * px + w.dz * pz) - w.w * t;
      const c = Math.cos(f) * w.a * STEEP * amp;
      ox += w.dx * c; oz += w.dz * c;
      y += Math.sin(f) * w.a;
    }
    px = x - ox; pz = z - oz;
  }
  return y;
}

const num = (v) => v.toFixed(5);
export function makeSea(size, seg) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
  const uniforms = { uTime: { value: 0 }, uAmp: { value: 1 } };
  const mat = new THREE.MeshPhongMaterial({ specular: 0x2e6478, shininess: 60, flatShading: true, transparent: true, opacity: 0.97 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    const waves = W.map((w) => `wave(vec2(${num(w.dx)},${num(w.dz)}),${num(w.k)},${num(w.a)},${num(w.w)},base,transformed);`).join('\n');
    s.vertexShader = `uniform float uTime; uniform float uAmp; varying float vH; varying vec2 vW;
      void wave(vec2 d, float k, float a, float w, vec2 p, inout vec3 v) {
        float f = k * dot(d, p) - w * uTime;
        v.xz += d * cos(f) * a * ${num(STEEP)} * uAmp;
        v.y += sin(f) * a * uAmp;
      }\n` + s.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = vec3(position);
      vec2 base = position.xz + modelMatrix[3].xz;
      ${waves}
      vH = transformed.y; vW = base;`);
    s.fragmentShader = `uniform float uTime; varying float vH; varying vec2 vW;\n` +
      s.fragmentShader.replace('#include <color_fragment>', `
      float d = clamp((vH + 1.4) / 2.8, 0.0, 1.0);
      vec3 sc = mix(vec3(0.004,0.035,0.055), vec3(0.008,0.125,0.17), smoothstep(0.0,0.55,d));
      sc = mix(sc, vec3(0.03,0.30,0.33), smoothstep(0.55,1.0,d));
      float n = sin(vW.x*1.7+uTime*2.1) * sin(vW.y*1.3-uTime*1.7) * sin((vW.x-vW.y)*0.6);
      sc = mix(sc, vec3(0.75), smoothstep(0.85, 1.25, vH + n*0.25));
      diffuseColor.rgb *= sc;`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return { mesh, mat, uniforms };
}

// ---------- FRAKTAL ADALAR ----------
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) {
  let s = 0, a = 0.5;
  for (let i = 0; i < 5; i++) { s += a * noise(x, y); x *= 2.03; y *= 2.03; a *= 0.5; }
  return s;
}

const phong = (color, extra) => new THREE.MeshPhongMaterial({ color, flatShading: true, ...extra });
const trunkGeo = new THREE.CylinderGeometry(0.18, 0.32, 3.6, 6).translate(0, 1.8, 0);
const leafGeo = new THREE.ConeGeometry(0.5, 2.6, 4).translate(0, 1.3, 0).scale(1, 1, 0.25).rotateX(Math.PI / 2);
const rockGeo = new THREE.DodecahedronGeometry(0.7, 0);
const bushGeo = new THREE.IcosahedronGeometry(0.55, 0);
const trunkMat = phong(0x8a5a2b), leafMat = phong(0x3fae4f), rockMat = phong(0x8b8579), bushMat = phong(0x4f9a45);

function instanced(group, geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((o, i) => { o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = m.receiveShadow = true;
  m.computeBoundingSphere();
  group.add(m);
}
const obj = (x, y, z, s = 1, ry = 0, rx = 0) => {
  const o = new THREE.Object3D();
  o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.order = 'YXZ'; o.rotation.set(rx, ry, 0);
  return o;
};

// radius: çarpışma yarıçapı; flat: liman için düz yapı alanı
export function buildIsland(group, radius, seed, flat = false) {
  const height = (x, z) => {
    const r = Math.hypot(x, z) / radius;
    const coast = r + (fbm(x * 0.16 + seed, z * 0.16) - 0.5) * (flat ? 0.15 : 0.55);
    const land = 1 - THREE.MathUtils.smoothstep(coast, 0.6, 1.0);
    if (flat) {
      const hill = Math.max(0, 1 - Math.hypot(x, z + 6) / 7);
      return -1.8 + land * (3.7 + hill * (4 + 3 * fbm(x * 0.3 + seed, z * 0.3)));
    }
    const peak = Math.pow(Math.max(0, 1 - r * 1.35), 1.4);
    return -1.8 + land * (2.9 + peak * 13 * fbm(x * 0.22, z * 0.22 + seed) + fbm(x * 0.5, z * 0.5) * 0.8);
  };

  const geo = new THREE.RingGeometry(0.01, radius * 1.15, 64, 30).rotateX(-Math.PI / 2);
  const p = geo.attributes.position, col = [], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = height(x, z);
    p.setY(i, y);
    c.set(y < 1.5 ? 0xf0d9a4 : y < 3.2 ? 0x74bd55 : y < 5.5 ? 0x3e8c46 : 0x8b8579);
    c.multiplyScalar(0.88 + noise(x * 1.3, z * 1.3) * 0.2);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const terrain = new THREE.Mesh(geo, phong(0xffffff, { vertexColors: true }));
  terrain.castShadow = terrain.receiveShadow = true;
  group.add(terrain);

  let k = seed;
  const rnd = () => hash(++k, seed);
  const scatter = (count, min, max, fn) => {
    for (let i = 0, n = 0; i < 900 && n < count; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * radius;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, y = height(x, z);
      // limanda binaların olduğu alanı boş bırak
      if (y < min || y > max || (flat && Math.abs(x) < 7 && z > -2)) continue;
      fn(x, y, z); n++;
    }
  };
  const trunks = [], leaves = [], rocks = [], bushes = [];
  scatter(flat ? 7 : 9, 1.1, 3.2, (x, y, z) => {
    const s = 0.75 + rnd() * 0.5;
    trunks.push(obj(x, y - 0.2, z, s));
    for (let j = 0; j < 7; j++) leaves.push(obj(x, y - 0.2 + 3.6 * s, z, s, (j / 7) * Math.PI * 2 + x, 0.15 + rnd() * 0.35));
  });
  scatter(26, 0.4, 6, (x, y, z) => rocks.push(obj(x, y, z, 0.3 + rnd() * 0.8, rnd() * 6)));
  scatter(70, 1.7, 5.5, (x, y, z) => bushes.push(obj(x, y + 0.15, z, 0.5 + rnd() * 0.8, rnd() * 6)));
  instanced(group, trunkGeo, trunkMat, trunks);
  instanced(group, leafGeo, leafMat, leaves);
  instanced(group, rockGeo, rockMat, rocks);
  instanced(group, bushGeo, bushMat, bushes);
}

// ---------- BLOOM + RENK DÜZENLEME ----------
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uWarm: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uWarm; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126,0.7152,0.0722));
      c = mix(vec3(l), c, 1.18);
      c = (c - 0.5) * 1.06 + 0.5;
      vec3 tint = mix(vec3(-0.02,0.01,0.05), vec3(0.07,0.025,-0.035), smoothstep(0.1,0.8,l));
      c += tint * uWarm;
      vec2 q = vUv - 0.5;
      c *= 1.0 - dot(q,q) * 0.45;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function makeComposer(renderer, scene, camera, mobile) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: mobile ? 0 : 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), mobile ? 0.4 : 0.55, 0.5, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  const resize = () => {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
  };
  resize();
  window.addEventListener('resize', resize);
  return { composer, grade };
}
