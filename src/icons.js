// Icons for the HUD, taken from the game's own models: each building is a small picture of
// itself, each trade and soldier a head-and-shoulders portrait of the real figure, each of
// the goods a chunky little still life in the game's materials. All are lit by the same
// bright fixed daylight (whatever look the player has chosen), on a transparent ground, with
// a thin dark rim and a breath of warm light around them so they stand clear of a dark
// board as well as a pale stone.
//
// The pictures are drawn with the game's renderer into a small off-screen target (no second
// WebGL context), one or two per frame once the game has drawn its own first frame, and kept.
// `bIconHtml`, `rIconHtml` and `uIconHtml` answer straight away with an <img>; until its
// picture exists the image is an empty one, and every matching <img> in the document is
// filled in as soon as it does.

import * as THREE from 'three';
import { STYLE } from './styles.js';
import { makeMaterials, disposeMaterials } from './materials.js';
import { Geo, V, toObject } from './geo.js';
import { OAK, HP, crate } from './kit.js';
import { mulberry32 } from './noise.js';
import { makeVillager, animateVillager, disposeVillager, goodsParts, VILLAGER_KINDS } from './people.js';
import { dragonMesh } from './dragon/mesh.js';
import { J, socket } from './dragon-pose.js';
import { isShip } from './hulls.js';
import { shipOnShow } from './fleet/show.js';
import { TEAMS } from './battle.js';
import { SHROUD } from './lighting.js';

const PX = 432; // every picture is drawn this large (and multisampled), then scaled down
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// The three kinds of picture. `out` is the size kept (pixels), `shown` the size written on the
// <img> (CSS pixels: the style sheet has the last word); `sun` the light's bearing; `rim` the dark
// edge (strength, width in pixels); `halo` the warm light around it (strength, spread); `shade`
// the pool of shadow underfoot; `fade` how much of the foot of the picture melts away; `sat` how
// much colour is added in the finish (LOOK.sat unless given: faces want less of it, not more).
const SETS = {
  b: { cls: 'bpic', attr: 'b', out: 144, shown: 44, yaw: 0.62, pitch: 0.5, sun: [0.3, 0.74, 0.6], exposure: 1.05, rim: [0.5, 1.25], halo: [0.22, 7], shade: 0.5 },
  r: { cls: 'rpic', attr: 'r', out: 72, shown: 20, yaw: 0.62, pitch: 0.5, sun: [0.3, 0.74, 0.6], exposure: 0.8, rim: [0.8, 1.1], halo: [0.5, 2.2], shade: 0.3 },
  u: { cls: 'upic', attr: 'u', out: 96, shown: 28, yaw: 0.42, pitch: 0.1, sun: [0.36, 0.3, 0.88], exposure: 1.0, rim: [0.7, 1.2], halo: [0.35, 3], shade: 0, fade: 0.14, sat: -0.5 },
};
// Where a model reads poorly when small, its picture is taken differently:
//   yaw, pitch   the camera's bearing and height (radians)
//   turn         the model itself is turned by this much first
//   spin         the angle turning parts (sails, wheels) are stopped at
//   shade        the shadow underfoot (0 = none);  exposure: how bright the picture is taken
const TUNE = {
  'b:mill': { yaw: 0.26, pitch: 0.34, spin: 0.285 }, // sails square on, standing in an X
  'b:market': { pitch: 0.66 }, // from higher up, over the stalls' awnings
  'b:road': { pitch: 0.7, yaw: 0.5, shade: 0.2 },
  'b:catapult': { spin: 0, yaw: 0.9, pitch: 0.3 }, 'b:ram': { spin: 0, yaw: 0.9, pitch: 0.3 }, // (their moving pieces at rest)
  'b:wall': { yaw: 0.45, pitch: 0.4 },
};
// The light and the finish, the same for every picture.
const LOOK = { sunPower: 5.0, sky: 1.5, env: 0.9, sat: 0.5, contrast: 1.06 };
const PAL = STYLE.pal;
const SUN = new THREE.Vector3();
const pics = new Map(); // id -> { url, keep }
const asked = [], rest = []; // ids waiting their turn
const shot = new Set(); // ids already drawn (their picture may still be on its way)
let host = null; // { renderer, scene, model(type) } from the game
let rig = null; // scene, lights, targets: made on first use, dropped when the queue runs dry
let pump = 0, started = false;
export const iconStats = { ms: 0, count: 0, worst: 0, turn: 0, first: 0, done: 0 }; // how long the pictures took (ms), for a look from the console

// ------------------------------------------------------------------ rig ----

const POST_FRAG = `
  uniform sampler2D tMap;
  uniform float uExposure, uSat, uContrast;
  varying vec2 vUv;
  const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
  // the tone curve the game itself uses (Khronos PBR Neutral)
  vec3 neutral(vec3 c) {
    const float startCompression = 0.8 - 0.04, desaturation = 0.15;
    float x = min(c.r, min(c.g, c.b));
    float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
    c -= offset;
    float peak = max(c.r, max(c.g, c.b));
    if (peak < startCompression) return c;
    float d = 1.0 - startCompression;
    float newPeak = 1.0 - d * d / (peak + d - startCompression);
    c *= newPeak / peak;
    float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
    return mix(c, vec3(newPeak), g);
  }
  void main() {
    vec4 t = texture2D(tMap, vec2(vUv.x, 1.0 - vUv.y));
    float a = clamp(t.a, 0.0, 1.0);
    vec3 c = a > 0.001 ? t.rgb / a : vec3(0.0);
    c = neutral(max(c, 0.0) * uExposure);
    c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    // a small picture wants a little more colour and bite than the wide view does
    float l = dot(c, LUMA);
    float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    c = mix(vec3(l), c, 1.0 + uSat * (1.0 - sat));
    c = (c - 0.5) * uContrast + 0.5;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), a);
  }`;

function makeRig({ renderer, scene: gameScene }) {
  const S = { sunColor: '#fff0d2', hemiSky: '#a8c2ff', hemiGround: '#b49c5c' }; // plain midday light, whatever the game's own
  const scene = new THREE.Scene();
  // the same kinds of light, sky reflection and haze as the game's own scene, so that its
  // compiled shaders serve here too (the haze is there in name only)
  scene.fog = new THREE.FogExp2(0xffffff, 0);
  const sun = new THREE.DirectionalLight(S.sunColor, LOOK.sunPower);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 2;
  const hemi = new THREE.HemisphereLight(S.hemiSky, S.hemiGround, LOOK.sky);
  scene.add(sun, sun.target, hemi);
  // (by night the game lights lamps at its doors: as many here, unlit, keep the shaders the same)
  gameScene?.traverseVisible((o) => { if (o.isPointLight && !o.castShadow) scene.add(new THREE.PointLight(0xffffff, 0, o.distance, o.decay)); });

  // a plain summer sky to light the shaded sides and show in the window glass
  const dome = new THREE.SphereGeometry(50, 24, 12);
  const dp = dome.attributes.position, dc = new Float32Array(dp.count * 3);
  const top = new THREE.Color('#5d94e6'), mid = new THREE.Color('#dfeaf6'), low = new THREE.Color('#8a7a52'), c = new THREE.Color();
  for (let i = 0; i < dp.count; i++) {
    const y = dp.getY(i) / 50;
    if (y >= 0) c.copy(mid).lerp(top, Math.pow(y, 0.6)); else c.copy(mid).lerp(low, Math.min(1, -y * 4));
    c.multiplyScalar(y >= 0 ? 2.2 : 1.1).toArray(dc, i * 3);
  }
  dome.setAttribute('color', new THREE.BufferAttribute(dc, 3));
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(envScene, 0, 1, 200);
  pmrem.dispose();
  dome.dispose();
  envScene.children[0].material.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = LOOK.env;

  const target = new THREE.WebGLRenderTarget(PX, PX, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true });
  const flat = new THREE.WebGLRenderTarget(PX, PX, { depthBuffer: false });
  const postMat = new THREE.ShaderMaterial({
    uniforms: { tMap: { value: target.texture }, uExposure: { value: 1 }, uSat: { value: LOOK.sat }, uContrast: { value: LOOK.contrast } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: POST_FRAG, depthTest: false, depthWrite: false, fog: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
  quad.frustumCulled = false;
  const postScene = new THREE.Scene();
  postScene.add(quad);

  const big = canvas2d(PX);
  return {
    scene, sun, env, target, flat, postMat, quad, postScene,
    camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100),
    postCamera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    mats: makeMaterials(PAL),
    pixels: new Uint8Array(PX * PX * 4),
    big, sheets: {}, own: [],
  };
}

// (canvases kept in main memory: they are written to and read back, never shown)
function canvas2d(size) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const x = cv.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  return { cv, x };
}

function dropRig() {
  if (!rig) return;
  rig.env.dispose(); rig.target.dispose(); rig.flat.dispose();
  rig.postMat.dispose(); rig.quad.geometry.dispose();
  rig.sun.shadow.map?.dispose();
  disposeMaterials(rig.mats);
  for (const parts of rig.own) for (const p of parts) p.geometry.dispose();
  rig = null;
}

// -------------------------------------------------------------- subjects ----
// What stands in front of the camera for each id. A subject is { object } and, where the
// camera should not simply close in on the whole of it, `frame`: { centre, side } in the world.

// The road is not a building, but it sits in the same menu: a winding stretch of paved way and a fingerpost.
function roadParts() {
  const g = new Geo(41, { jitter: 0.08 });
  const rnd = mulberry32(9);
  const stones = ['#cfc6b0', '#b9b09a', '#ddd5c2', '#a9a08c', '#c6bba0', '#b0a894'];
  const at = (t) => [-0.95 + 1.9 * t, Math.sin(t * Math.PI * 1.7 - 0.5) * 0.3];
  const N = 24, W = 0.56, ACROSS = 5;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), [x, z] = at(t), [x1, z1] = at(t + 0.01), a = Math.atan2(z1 - z, x1 - x);
    // a bed of trodden earth with a kerb either side, and a row of setts across it
    g.mat('rock', '#8a6c46').box(x, 0, z, 0.1, 0.02, W + 0.1, { ry: -a });
    for (let k = 0; k < ACROSS; k++) {
      const off = ((k + 0.5) / ACROSS - 0.5) * W + (rnd() - 0.5) * 0.015, edge = k === 0 || k === ACROSS - 1;
      g.mat('masonry', edge ? '#9c927c' : stones[(rnd() * stones.length) | 0])
        .box(x - Math.sin(a) * off, 0.014, z + Math.cos(a) * off, 0.07 + rnd() * 0.012, (edge ? 0.034 : 0.022) + rnd() * 0.008, W / ACROSS - 0.014, { ry: -a + (rnd() - 0.5) * 0.25 });
    }
  }
  // the fingerpost at the bend
  const px = 0.28, pz = -0.5;
  g.mat('wood', OAK).rod(V(px, 0, pz), V(px, 0.74, pz), 0.028, 0.022);
  g.mat('rock', '#b8b0a0').cyl(px, 0, pz, 0.06, 0.075, 0.05, { seg: 8 });
  g.mat('planks', '#d8c49a').box(px + 0.15, 0.56, pz + 0.02, 0.36, 0.09, 0.02, { ry: 0.25, grain: 0 });
  g.mat('planks', '#cdb88c').box(px - 0.13, 0.43, pz + 0.02, 0.32, 0.085, 0.02, { ry: -0.5, grain: 0 });
  return g.build();
}

function buildingSubject(key, r, t) {
  let model;
  if (key === 'road') r.own.push((model = { parts: roadParts() }).parts);
  else model = host.model(key);
  const object = toObject(model.parts, r.mats);
  for (const sp of model.spin || []) {
    const o = toObject(sp.parts, r.mats);
    o.position.set(...sp.at);
    o.rotation[sp.axis || 'z'] = t.spin ?? 0.32;
    object.add(o);
  }
  return { object };
}

// ---- goods: made for the purpose from the game's materials, each one bold shape that still
// reads at the size of a letter. `flat` ones are built upright, facing the eye, like a sign.

const STEEL = '#a9b4c2', STEEL_D = '#77818f', STEEL_L = '#d4dbe4', GILT = '#f0bc28', HAFT = '#b08454';
// a flat three-cornered piece in the upright plane, one corner pointing along `ang` (0 = down, turning anticlockwise)
const tri = (g, x, y, r, th, ang, o = {}) => { g.push({ x, y, z: o.z || 0, rz: ang }); g.cyl(0, 0, 0, r, r, th, { x: 0, y: 0, z: 0, rx: HP, seg: 3, sx: o.sx ?? 1 }); g.pop(); };
const disc = (g, x, y, z, r, th, o = {}) => g.cyl(0, 0, 0, r, r, th, { x, y, z, rx: HP, seg: o.seg || 16 });
// a body garment seen from the front: jerkin or mail shirt
function shirt(g, key, tint, dark, sleeve) {
  g.mat(key, tint).cyl(0, 0, 0, 0.3, 0.36, 0.78, { seg: 12, sz: 0.5 });
  for (const s of [-1, 1]) { g.push({ x: s * 0.26, y: 0.72, rz: -s * 2.0 }); g.mat(key, tint).cyl(0, 0, 0, 0.15, 0.17, sleeve, { seg: 10, sz: 0.6 }); g.pop(); }
  g.mat(key, tint).sphere(0, 0.74, 0, 0.33, { sy: 0.34, sz: 0.5 });
  g.mat('leather', dark).cyl(0, 0.79, 0.02, 0.14, 0.14, 0.05, { seg: 10, sz: 0.6 }); // the neck
  g.mat(key, dark).cyl(0, 0, 0, 0.365, 0.37, 0.07, { seg: 12, sz: 0.5 }); // the hem
}
const GOODS = {
  log(g) {
    for (const [x, y, r] of [[-0.215, 0.2, 0.2], [0.205, 0.19, 0.19], [0, 0.52, 0.18]]) {
      g.mat('bark', '#b07a4c').rod(V(x, y, -0.5), V(x, y, 0.5), r, r, { seg: 12 });
      g.mat('wood', '#f0d6a2'); disc(g, x, y, 0.5, r * 0.92, 0.03, { seg: 12 });
      g.mat('wood', '#c99a5c'); disc(g, x, y, 0.512, r * 0.42, 0.012, { seg: 10 });
    }
  },
  plank(g) {
    [[0, 0, 0.06], [0.04, 0.13, -0.1], [-0.03, 0.26, 0.12]].forEach(([x, y, ry], i) =>
      g.mat('wood', ['#ecd29c', '#dcbe84', '#f2daa8'][i]).box(x, y, 0, 0.52, 0.11, 1.1, { ry, grain: 2 }));
  },
  stone(g) {
    g.mat('rock', '#dedace').box(-0.17, 0, 0.06, 0.5, 0.34, 0.44, { ry: 0.08 });
    g.mat('rock', '#c9c5b8').box(0.34, 0, -0.1, 0.42, 0.28, 0.4, { ry: -0.18 });
    g.mat('rock', '#ebe7dc').box(0.06, 0.34, 0, 0.46, 0.3, 0.4, { ry: 0.32 });
  },
  grain(g) { // a sheaf, bound at the waist
    g.mat('thatch', '#f0c848').lathe(0, 0, 0, [[0.3, 0], [0.2, 0.26], [0.11, 0.46], [0.2, 0.66], [0.38, 0.86], [0.001, 0.9]], { seg: 12 });
    for (let i = 0; i < 10; i++) { const a = i * 0.63, rr = i < 7 ? 0.32 : 0.12; g.push({ x: Math.cos(a) * rr, y: 0.86, z: Math.sin(a) * rr, rz: -Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5 }); g.mat('leather', i % 2 ? '#ffd858' : '#f4c63c').sphere(0, 0.12, 0, 0.08, { sy: 2.3, seg: 8, rings: 6 }); g.pop(); }
    g.mat('rope', '#a05c22').torus(0, 0.46, 0, 0.125, 0.045, { rx: HP, seg: 12 });
  },
  flour(g) { // a white sack, tied at the neck
    g.mat('fabric', '#efe8d8').lathe(0, 0, 0, [[0.001, 0], [0.3, 0.015], [0.41, 0.13], [0.44, 0.36], [0.4, 0.58], [0.26, 0.74], [0.11, 0.8], [0.13, 0.86], [0.24, 0.95], [0.001, 0.93]], { seg: 14, sz: 0.85, uvRep: [1, 0.5] });
    g.mat('rope', '#b07c3c').torus(0, 0.8, 0, 0.12, 0.045, { rx: HP, seg: 10, sz: 0.85 });
  },
  bread(g) {
    g.mat('leather', '#d8923c').sphere(0, 0.27, 0, 0.31, { sx: 1.7, sy: 0.86, sz: 1.05, seg: 16, rings: 10 });
    for (const x of [-0.24, 0, 0.24]) g.mat('leather', '#f8e0aa').box(x, 0.5 - Math.abs(x) * 0.2, 0.02, 0.06, 0.04, 0.36, { ry: 0.5 });
  },
  sausage(g) { // links hung in a loop
    const R = 0.4, n = 5, at = (a) => V(Math.sin(a) * R, -Math.cos(a) * R, 0);
    for (let i = 0; i < n; i++) {
      const a0 = -2.2 + (i * 4.4) / n + 0.1, a1 = -2.2 + ((i + 1) * 4.4) / n - 0.1, p = at(a0), q = at(a1);
      g.mat('leather', i % 2 ? '#c0503a' : '#a84030').rod(p, q, 0.105, 0.105, { seg: 10 });
      g.sphere(p.x, p.y, 0, 0.105); g.sphere(q.x, q.y, 0, 0.105);
    }
    g.mat('rope', '#efe2c0').rod(at(-2.25), V(0, 0.62, 0), 0.02).rod(at(2.25), V(0, 0.62, 0), 0.02);
  },
  wine(g) { // a cask on its side, the head painted the colour of what is in it
    g.mat('planks', '#b07c48').lathe(0, 0.38, -0.42, [[0.001, 0], [0.27, 0.005], [0.34, 0.2], [0.365, 0.42], [0.34, 0.64], [0.27, 0.835], [0.001, 0.84]], { rx: HP, seg: 16, uvRep: [2, 0.6] });
    for (const z of [-0.31, -0.13, 0.13, 0.31]) g.mat('leather', '#7c8088').torus(0, 0.38, z, Math.abs(z) > 0.2 ? 0.318 : 0.36, 0.028, { seg: 18 });
    g.mat('leather', '#7c2456'); disc(g, 0, 0.38, 0.425, 0.215, 0.02);
    for (const z of [-0.25, 0.25]) g.mat('wood', OAK).box(0, 0, z, 0.6, 0.07, 0.1);
  },
  fish(g) {
    g.mat('leather', '#5f9fdc').sphere(0, 0, 0, 0.3, { sx: 1.8, sy: 0.9, sz: 0.4, seg: 16, rings: 10 });
    g.mat('leather', '#e4f0f6').sphere(0.03, -0.09, 0.03, 0.26, { sx: 1.7, sy: 0.55, sz: 0.4, seg: 14, rings: 8 });
    g.mat('leather', '#2f6fb4'); tri(g, -0.62, 0, 0.3, 0.07, HP); tri(g, -0.02, 0.3, 0.15, 0.05, Math.PI); tri(g, 0.02, -0.26, 0.1, 0.05, 0);
    g.mat('leather', '#f4f6f8').sphere(0.36, 0.06, 0.1, 0.06); g.mat('leather', '#141c26').sphere(0.375, 0.06, 0.135, 0.034);
  },
  skin(g) { // a hide, stretched to dry
    g.mat('leather', '#d9ad74').sphere(0, 0, 0, 0.42, { sx: 0.95, sy: 1.25, sz: 0.1, seg: 14, rings: 10 });
    for (const [x, y, a] of [[-0.42, 0.42, 0.8], [0.42, 0.42, -0.8], [-0.42, -0.42, 2.3], [0.42, -0.42, -2.3]]) { g.push({ x, y, rz: a }); g.sphere(0, 0, 0, 0.2, { sx: 0.6, sy: 1.25, sz: 0.2 }); g.pop(); }
    g.sphere(0, 0.6, 0, 0.16, { sz: 0.25 }); g.sphere(0, -0.6, 0, 0.09, { sy: 1.6, sz: 0.3 });
    g.mat('leather', '#ecd0a0').sphere(0, 0, 0.03, 0.26, { sx: 0.9, sy: 1.3, sz: 0.1 });
  },
  leather(g) { // tanned, rolled and corded
    g.mat('leather', '#a9683a').rod(V(0, 0.27, -0.46), V(0, 0.27, 0.46), 0.27, 0.27, { seg: 14 });
    g.mat('leather', '#d09a62'); disc(g, 0, 0.27, 0.462, 0.25, 0.012); g.mat('leather', '#8a5026'); disc(g, 0, 0.27, 0.47, 0.17, 0.012); g.mat('leather', '#d09a62'); disc(g, 0, 0.27, 0.478, 0.09, 0.012);
    g.mat('leather', '#a9683a').box(0.3, 0, 0, 0.42, 0.04, 0.92); // the loose end
    for (const z of [-0.22, 0.22]) g.mat('rope', '#f0e2bc').torus(0, 0.27, z, 0.28, 0.028, { seg: 14 });
  },
  coal(g) { lumps(g, 'leather', ['#3b3d49', '#2d2f39', '#4b4e5c'], null); },
  ore(g) { lumps(g, 'rock', ['#a8907c', '#93806e', '#b49c86'], '#d0602a'); },
  goldore(g) { lumps(g, 'rock', ['#aaa69c', '#96928a', '#b8b4aa'], GILT); },
  iron(g) {
    // three bars, cast with sloping sides
    for (const [x, y, ry] of [[-0.27, 0, 0.05], [0.27, 0, -0.07], [0, 0.22, 0.02]]) {
      g.push({ x, y, ry });
      g.mat('leather', '#8b97a8').add(new THREE.CylinderGeometry(0.2, 0.3, 0.22, 4, 1, false, Math.PI / 4), { y: 0.11, sz: 2.0 });
      g.mat('leather', '#b9c3d0').box(0, 0.22, 0, 0.24, 0.01, 0.52);
      g.pop();
    }
  },
  gold(g) { // coin, stacked
    for (const [x, z, n] of [[-0.22, -0.06, 5], [0.24, 0.02, 3]])
      for (let i = 0; i < n; i++) g.mat('leather', i % 2 ? GILT : '#dca51c').cyl(x + ((i * 7) % 3 - 1) * 0.015, i * 0.085, z + ((i * 5) % 3 - 1) * 0.015, 0.25, 0.25, 0.075, { seg: 16 });
    g.push({ x: 0.06, y: 0.22, z: 0.36, rx: 1.1 }); g.mat('leather', '#f8d450').cyl(0, 0, 0, 0.23, 0.23, 0.07, { seg: 16 }); g.pop();
  },
  axe(g) {
    g.push({ rz: -0.6 });
    g.mat('wood', HAFT).rod(V(0, -0.66, 0), V(0, 0.62, 0), 0.055, 0.05);
    g.mat('leather', STEEL).add(new THREE.CylinderGeometry(0.38, 0.38, 0.07, 12, 1, false, 0, Math.PI), { x: 0.02, y: 0.34, rx: HP, sy: 1 });
    g.mat('leather', STEEL_L).add(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 12, 1, false, 0.5, Math.PI - 1), { x: 0.02, y: 0.34, rx: HP });
    g.mat('leather', STEEL_D).box(0, 0.24, 0, 0.14, 0.2, 0.1);
    g.pop();
  },
  spear(g) { polearm(g, 0.3, false); },
  pike(g) { polearm(g, 0.46, true); },
  bow(g) {
    g.push({ rz: 0.55 });
    g.mat('wood', '#b07a44').add(new THREE.TorusGeometry(0.62, 0.05, 8, 22, 2.3), { rz: -1.15 });
    const ex = Math.cos(1.15) * 0.62, ey = Math.sin(1.15) * 0.62;
    g.mat('rope', '#f4eedc').rod(V(ex, -ey, 0), V(ex, ey, 0), 0.016);
    g.mat('wood', '#e0c48e').rod(V(ex - 0.02, 0, 0.02), V(0.92, 0, 0.02), 0.026);
    g.mat('leather', STEEL); tri(g, 1.0, 0, 0.11, 0.05, HP, { z: 0.02 });
    g.mat('leather', '#c8452e'); tri(g, ex + 0.04, 0, 0.09, 0.04, HP, { z: 0.02 });
    g.pop();
  },
  shield(g) { // round, of boards, bound and bossed with iron
    g.mat('planks', '#c08c50'); disc(g, 0, 0, 0, 0.56, 0.07, { seg: 20 });
    g.mat('leather', STEEL).torus(0, 0, 0.02, 0.56, 0.05, { seg: 22 });
    g.sphere(0, 0, 0.05, 0.15, { sz: 0.7 });
    g.mat('leather', STEEL_D).box(0, -0.035, 0.04, 1.02, 0.07, 0.02).box(0, -0.5, 0.04, 0.07, 1.0, 0.02);
  },
  ironshield(g) { // a knight's: steel, with a gilt cross
    g.mat('leather', STEEL).box(0, 0.0, 0, 0.84, 0.5, 0.07); tri(g, 0, -0.2, 0.485, 0.07, 0, { sx: 1 });
    g.mat('leather', STEEL_L).box(0, 0.46, 0.01, 0.84, 0.05, 0.07);
    g.mat('leather', GILT).box(0, -0.52, 0.045, 0.13, 0.98, 0.02).box(0, 0.12, 0.045, 0.8, 0.13, 0.02);
  },
  jerkin(g) {
    shirt(g, 'leather', '#a8683a', '#6c3e1e', 0.3);
    for (const y of [0.3, 0.42, 0.54]) g.mat('rope', '#f0e2bc').box(0, y, 0.185, 0.16, 0.03, 0.02);
    g.mat('leather', '#6c3e1e').box(0, 0.08, 0.18, 0.03, 0.62, 0.02);
  },
  mail(g) { shirt(g, 'fabric', '#a4afbe', '#6d7785', 0.46); },
  sword(g) {
    g.push({ rz: -0.62 });
    g.mat('leather', STEEL).box(0, -0.2, 0, 0.13, 0.86, 0.04); tri(g, 0, 0.69, 0.075, 0.04, Math.PI, { sx: 1 });
    g.mat('leather', STEEL_L).box(0, -0.2, 0.012, 0.035, 0.84, 0.03);
    g.mat('leather', GILT).box(0, -0.28, 0, 0.46, 0.08, 0.09);
    g.mat('leather', '#5a3420').rod(V(0, -0.5, 0), V(0, -0.28, 0), 0.05);
    g.mat('leather', GILT).sphere(0, -0.56, 0, 0.085);
    g.pop();
  },
  crossbow(g) {
    g.push({ rz: -0.6 });
    g.mat('wood', '#a8743e').box(0, -0.62, 0, 0.13, 1.1, 0.12, { grain: 1 });
    g.mat('leather', STEEL).add(new THREE.TorusGeometry(0.62, 0.05, 8, 20, 1.7), { y: -0.28, rz: HP - 0.85 });
    const ex = Math.sin(0.85) * 0.62, ey = -0.28 + Math.cos(0.85) * 0.62;
    g.mat('rope', '#f4eedc').rod(V(-ex, ey, 0.05), V(0, -0.12, 0.07), 0.015).rod(V(ex, ey, 0.05), V(0, -0.12, 0.07), 0.015);
    g.mat('leather', STEEL_D).torus(0, 0.52, 0, 0.07, 0.022, { seg: 10 });
    g.mat('wood', '#e0c48e').rod(V(0, -0.1, 0.075), V(0, 0.42, 0.075), 0.022);
    g.pop();
  },
  crate(g) { crate(g, 0, 0, 0, { s: 4 }); },
};
const FLAT = { fish: 1, skin: 1, sausage: 1, axe: 1, spear: 1, pike: 1, bow: 1, shield: 1, ironshield: 1, jerkin: 1, mail: 1, sword: 1, crossbow: 1 };
// a heap of rough lumps, some of them flecked with what is in the rock
function lumps(g, key, tints, fleck) {
  const rnd = mulberry32(5);
  [[-0.3, 0.2, 0.06, 0.26], [0.26, 0.19, -0.02, 0.25], [0, 0.2, -0.3, 0.26], [0.02, 0.17, 0.3, 0.22], [-0.02, 0.5, 0.0, 0.25]].forEach(([x, y, z, r], i) => {
    g.mat(key, tints[i % tints.length]).blob(x, y, z, r, { detail: 0, ry: i * 1.3, rx: i * 0.7, sy: 0.9 });
    if (fleck) for (let k = 0; k < 3; k++) {
      const a = rnd() * 6.28, e = 0.2 + rnd() * 0.9;
      g.mat('leather', fleck).blob(x + Math.cos(a) * Math.sin(e) * r * 0.82, y + Math.cos(e) * r * 0.78, z + Math.sin(a) * Math.sin(e) * r * 0.82, r * (0.24 + rnd() * 0.12), { detail: 0, ry: a });
    }
  });
}
// a spear, or (longer in the head, and with a pennon) a pike
function polearm(g, head, pennon) {
  g.push({ rz: -0.62 });
  g.mat('wood', HAFT).rod(V(0, -0.75, 0), V(0, 0.5, 0), 0.045, 0.04);
  g.mat('leather', STEEL).cone(0, 0.48, 0, 0.11, head, { seg: 4, sz: 0.4 });
  g.mat('leather', STEEL_D).cyl(0, 0.42, 0, 0.055, 0.06, 0.1, { seg: 8 });
  if (pennon) { g.mat('leather', '#e8b020'); tri(g, -0.24, 0.26, 0.27, 0.03, -HP, { sx: 0.75 }); }
  g.pop();
}

function goodsSubject(res, r) {
  if (res === 'horse') return horseSubject(r);
  let parts;
  if (res === 'pig') parts = goodsParts('pig'); // the piglet the carriers carry
  else {
    const g = new Geo(res.length * 7 + res.charCodeAt(0), { jitter: 0.04 });
    (GOODS[res] || GOODS.crate)(g);
    r.own.push((parts = g.build()));
  }
  const object = toObject(parts, r.mats);
  if (res === 'pig') object.rotation.y = 2.5;
  return { object, view: FLAT[res] ? { yaw: 0.3, pitch: 0.16, shade: 0 } : null };
}

// ---- people: the real figure, standing easy, from the chest up

const ALIAS = { worker: 'woodcutter', soldier: 'guard' }; // the head count's "workers" and "soldiers" are whole callings
function figure(kind, team, r, variant = 0) {
  const v = makeVillager(kind, variant, r.mats, PAL, team);
  // standing square and looking ahead: nothing left to the chance each figure is born with
  v.seed = 0; v.fidgetIn = 1e9; v.blink = 1e9;
  if (v.horse) v.horse.paw = 1e9;
  for (let i = 0; i < 24; i++) {
    v.clock = v.phase = 0;
    if (v.horse) v.horse.clock = v.horse.ph = 0;
    animateVillager(v, 'idle', null, 0.06, 0, r.mats);
  }
  return v;
}
// The game's figures are built broad, to read from high above. Seen close to that is too much of a
// good thing, so for the portrait the trunk is drawn in sideways (the head keeps its own width) and the arms thinned.
const BUST = { trunk: 0.7, arm: 0.86 };
function slim(v) {
  v.j.spine.scale.x *= BUST.trunk;
  v.j.head.scale.x /= BUST.trunk;
  for (const a of [v.j.shL, v.j.shR]) { a.scale.x *= BUST.arm; a.scale.z *= BUST.arm; }
}
const _p = new THREE.Vector3(), _q = new THREE.Vector3();
function unitSubject(key, r) {
  const [name, team] = key.split('@');
  if (name === 'dragon') {
    const model = dragonMesh(+team || 0);
    model.pose({ id: 1, pace: 2.1 }, 1.17);
    const centre = socket(model.joints, J.skull, [0, 0.816, 2.63]);
    return { object: model.object, frame: { centre, side: 2.66 }, view: { yaw: -1.1, pitch: 0.15, sun: [-0.61, 0.46, 0.8] }, done: model.dispose };
  }
  if (isShip(name)) return shipSubject(name, +team || 0, r);
  const kind = VILLAGER_KINDS.includes(ALIAS[name] || name) ? ALIAS[name] || name : 'carrier';
  const v = figure(kind, team != null ? TEAMS[+team] : null, r);
  slim(v);
  v.group.updateMatrixWorld(true);
  const head = v.j.head.getWorldPosition(_p).clone(), s = v.j.spine.getWorldScale(_q).y; // (how big the figure stands here)
  let frame;
  if (v.horse) {
    // rider and horse's head together
    const nose = v.horse.head.getWorldPosition(new THREE.Vector3());
    frame = { centre: head.clone().lerp(nose, 0.5).add(_q.set(0, 0.1 * s, 0)), side: head.distanceTo(nose) + 0.6 * s };
  } else frame = { centre: head.add(_q.set(0, 0.115 * s, 0)), side: 0.66 * s };
  // (a rider is seen from the sword side: from the other, the shield hides them)
  return { object: v.group, frame, view: v.horse ? { yaw: -0.75, pitch: 0.08, sun: [-0.5, 0.3, 0.8] } : null, done: () => disposeVillager(v) };
}
// A ship is shown whole, turned to show her side.
function shipSubject(kind, team, r) {
  const ship = shipOnShow(kind, team, r.mats).object;
  ship.rotation.y = -0.72;
  return { object: ship, view: { yaw: 0.48, pitch: 0.3, sun: [0.3, 0.62, 0.74], fade: 0, sat: 0.3 } };
}
// The horse on its own, for the stables' stock: a rider's mount with the rider folded away.
function horseSubject(r) {
  const v = figure('scout', null, r, 2); // (the chestnut)
  v.j.hips.scale.setScalar(1e-4);
  v.group.updateMatrixWorld(true);
  const body = v.horse.body.getWorldPosition(new THREE.Vector3()), nose = v.horse.head.getWorldPosition(new THREE.Vector3());
  const s = v.horse.mount.getWorldScale(_q).y;
  return { object: v.group, frame: { centre: body.lerp(nose, 0.34).add(_q.set(0, -0.1 * s, 0)), side: 2.45 * s }, view: { yaw: 1.1, pitch: 0.12, shade: 0, exposure: 1.0 }, done: () => disposeVillager(v) };
}

const SUBJECT = { b: buildingSubject, r: goodsSubject, u: unitSubject };

// ----------------------------------------------------------------- shoot ----

const _v = new THREE.Vector3(), _box = new THREE.Box3();

// Draw one subject and hand back its picture (a canvas, reused: it is copied before the next call).
function shoot(id) {
  const R = host.renderer, r = rig, set = id[0], key = id.slice(2);
  let t = { ...SETS[set], ...TUNE[id] };
  const sub = SUBJECT[set](key, r, t);
  t = { ...t, ...sub.view, ...TUNE[id] };
  const object = sub.object;
  if (t.turn) object.rotation.y = t.turn;
  r.scene.add(object);
  object.updateMatrixWorld(true);

  // camera: square on to the middle of the subject from the chosen side
  const cam = r.camera;
  let centre, radius, side;
  if (sub.frame) { centre = sub.frame.centre; side = sub.frame.side; radius = side * 1.6; }
  else { _box.setFromObject(object); centre = _box.getCenter(new THREE.Vector3()); radius = _box.getSize(_v).length() / 2 + 0.2; }
  cam.position.set(Math.sin(t.yaw) * Math.cos(t.pitch), Math.sin(t.pitch), Math.cos(t.yaw) * Math.cos(t.pitch)).multiplyScalar(radius * 3).add(centre);
  cam.lookAt(centre);
  cam.near = radius; cam.far = radius * 5;
  cam.updateMatrixWorld(true);
  const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  let cx = 0, cy = 0;
  if (!sub.frame) {
    // ... then closed in on exactly what the model covers, as seen from there
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    object.traverse((m) => {
      const p = m.geometry?.attributes.position;
      if (!p) return;
      for (let i = 0, step = p.count > 4000 ? 2 : 1; i < p.count; i += step) {
        _v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
        if (_v.x < x0) x0 = _v.x; if (_v.x > x1) x1 = _v.x;
        if (_v.y < y0) y0 = _v.y; if (_v.y > y1) y1 = _v.y;
      }
    });
    // square, with a little air: more below, where the shadow lies
    side = Math.max(x1 - x0, y1 - y0) * (t.out < 100 ? 1.14 : 1.09);
    cx = (x0 + x1) / 2; cy = (y0 + y1) / 2 - side * 0.012;
  }
  cam.left = cx - side / 2; cam.right = cx + side / 2; cam.bottom = cy - side / 2; cam.top = cy + side / 2;
  cam.updateProjectionMatrix();

  SUN.fromArray(t.sun).normalize();
  r.sun.target.position.copy(centre);
  r.sun.position.copy(centre).addScaledVector(SUN, radius * 3);
  const sc = r.sun.shadow.camera;
  sc.left = sc.bottom = -radius; sc.right = sc.top = radius; sc.near = radius; sc.far = radius * 5;
  sc.updateProjectionMatrix();
  r.sun.shadow.normalBias = Math.min(0.02, radius * 0.012);

  // the things every lit surface shares with the game's scene (cloud shadow, rim light): ours for a moment
  const U = THREE.ShaderLib.standard.uniforms, saved = [];
  const lend = (name, vals) => { const a = U[name]?.value; if (a) { saved.push([a, Array.from(a)]); a.set(vals); } };
  lend('hvSun', [SUN.x, SUN.y, SUN.z, 0]);
  lend('hvRim', [0.6, 0.565, 0.52, 0.35]);
  saved.push([SHROUD.u, Array.from(SHROUD.u)]); // (and no fog of war over a picture for the HUD)
  SHROUD.u[0] = 0;

  r.postMat.uniforms.uExposure.value = t.exposure;
  r.postMat.uniforms.uSat.value = t.sat ?? LOOK.sat;
  const was = { target: R.getRenderTarget(), auto: R.autoClear, alpha: R.getClearAlpha(), colour: R.getClearColor(new THREE.Color()) };
  try {
    R.autoClear = true;
    R.setClearColor(0x000000, 0);
    R.setRenderTarget(r.target);
    R.render(r.scene, cam);
    R.setRenderTarget(r.flat);
    R.render(r.postScene, r.postCamera);
    R.readRenderTargetPixels(r.flat, 0, 0, PX, PX, r.pixels);
  } finally {
    R.setRenderTarget(was.target);
    R.setClearColor(was.colour, was.alpha);
    R.autoClear = was.auto;
    for (const [a, vals] of saved) a.set(vals);
    r.scene.remove(object);
    sub.done?.();
  }

  // where the model's footing falls in the picture, for the shadow under it
  let foot = null;
  if (t.shade && !sub.frame) foot = [[_box.min.x, _box.min.z], [_box.max.x, _box.min.z], [_box.max.x, _box.max.z], [_box.min.x, _box.max.z]].map(([x, z]) => {
    _v.set(centre.x + (x - centre.x) * 0.86, 0, centre.z + (z - centre.z) * 0.86).applyMatrix4(inv);
    return [((_v.x - cam.left) / side) * t.out, ((cam.top - _v.y) / side) * t.out];
  });
  return compose(r, t, foot);
}

// Shadow, light, rim, then the subject itself, scaled down to the picture's size.
function compose(r, t, foot) {
  const N = t.out, S = (r.sheets[N] ||= { small: canvas2d(N), tint: canvas2d(N), out: canvas2d(N) });
  const small = S.small.x, tint = S.tint.x, out = S.out.x;
  r.big.x.putImageData(new ImageData(new Uint8ClampedArray(r.pixels.buffer), PX, PX), 0, 0);
  small.globalCompositeOperation = 'copy';
  small.drawImage(r.big.cv, 0, 0, N, N);
  if (t.fade) {
    // a portrait has no lower edge: it melts away
    const g = small.createLinearGradient(0, N * (1 - t.fade), 0, N);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    small.globalCompositeOperation = 'destination-out';
    small.fillStyle = g;
    small.fillRect(0, N * (1 - t.fade), N, N * t.fade + 1);
  }
  // the silhouette, in the dark brown of the rim
  tint.globalCompositeOperation = 'copy';
  tint.drawImage(S.small.cv, 0, 0);
  tint.globalCompositeOperation = 'source-in';
  tint.fillStyle = '#1d1208';
  tint.fillRect(0, 0, N, N);

  out.clearRect(0, 0, N, N);
  // (shadows are thrown by drawing off to one side: only the blurred shadow lands in the picture)
  const FAR = N * 3;
  out.save();
  out.shadowOffsetX = FAR;
  if (foot) {
    // a soft pool of shade where the thing stands
    out.shadowColor = `rgba(14,8,2,${t.shade})`;
    out.shadowBlur = N * 0.05;
    out.beginPath();
    foot.forEach(([x, y], i) => (i ? out.lineTo(x - FAR, y) : out.moveTo(x - FAR, y)));
    out.closePath();
    out.fill();
  }
  // a breath of warm light around the whole, which lifts dark things off a dark board
  out.shadowColor = `rgba(255,236,196,${t.halo[0]})`;
  out.shadowBlur = t.halo[1];
  out.drawImage(S.tint.cv, -FAR, 0);
  out.restore();
  // the rim: the silhouette set a touch outward all round
  out.globalAlpha = t.rim[0];
  const d = t.rim[1];
  for (let i = 0; i < 8; i++) out.drawImage(S.tint.cv, Math.cos(i * Math.PI / 4) * d, Math.sin(i * Math.PI / 4) * d + d * 0.25);
  out.globalAlpha = 1;
  out.drawImage(S.small.cv, 0, 0);
  return S.out.cv;
}

// ----------------------------------------------------------------- queue ----

const selector = (id) => { const s = SETS[id[0]]; return `img.${s.cls}[data-${s.attr}]`; };
const matches = (el, id) => {
  const s = SETS[id[0]], [key, team] = id.slice(2).split('@');
  return el.dataset[s.attr] === key && (el.dataset.team ?? undefined) === team;
};

// Keep the picture, and show it wherever it is already wanted.
let pending = 0; // pictures taken but not yet handed to the page
function finish(id, canvas) {
  pending++;
  canvas.toBlob((blob) => {
    if (!blob) return void pending--;
    const url = URL.createObjectURL(blob), keep = new Image(), old = pics.get(id);
    keep.src = url; // held on to, so the picture stays decoded for menus drawn later
    keep.decode().catch(() => {}).then(() => pending--);
    pics.set(id, { url, keep });
    for (const el of document.querySelectorAll(selector(id))) if (matches(el, id)) el.src = url;
    if (old) setTimeout(() => URL.revokeObjectURL(old.url), 1000);
  }, 'image/png');
}

function next() {
  for (;;) {
    const id = asked.length ? asked.shift() : rest.shift();
    if (id === undefined || !shot.has(id)) return id;
  }
}

// While the loading screen is up there is no game to keep smooth: the pictures are taken as fast as they will come.
let rush = false;
export const rushIcons = (on) => { rush = on; };

// Every picture asked for so far has been taken and is in the page.
export function iconsReady() {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const look = () => ((started && !asked.length && !rest.length && !pending) || performance.now() - t0 > 20000 ? resolve() : setTimeout(look, 40));
    look();
  });
}

// One turn at the queue. With frames coming, a turn is a few milliseconds: one picture, or two
// or three when they come quickly, so the game never misses a beat. With none coming (the
// tab is out of sight) there is no beat to miss.
function work(live) {
  pump = 0;
  if (!host) return;
  const t0 = performance.now(), budget = live && !rush ? 6 : 50;
  if (!iconStats.first) iconStats.first = t0;
  if (!rig) rig = makeRig(host); // (a turn of its own: the first picture follows in the next)
  else {
    let id;
    while ((id = next()) !== undefined) {
      const t1 = performance.now();
      shot.add(id);
      try {
        finish(id, shoot(id)); // (toBlob copies the canvas as it is called, so the next picture may be drawn at once)
      } catch (err) {
        console.error('icon failed', id, err);
      }
      const dt = performance.now() - t1;
      iconStats.ms += dt; iconStats.count++; iconStats.worst = Math.max(iconStats.worst, dt);
      if (performance.now() - t0 > budget) break;
    }
  }
  iconStats.turn = Math.max(iconStats.turn, performance.now() - t0);
  if (asked.length || rest.length) schedule();
  else { iconStats.done = performance.now(); dropRig(); }
}

function schedule() {
  if (pump || !host || !started || !(asked.length || rest.length)) return;
  pump = 1;
  // a frame's turn, or a timer's when frames are not coming
  let ran = false;
  const go = (live) => { if (!ran) { ran = true; clearTimeout(timer); work(live); } };
  const timer = setTimeout(go, 100, false);
  requestAnimationFrame(() => setTimeout(go, 0, true));
}

// what the screen is asking for comes first, in the order asked; the rest follow
function want(id, first) {
  if (shot.has(id)) return;
  const list = first ? asked : rest;
  if (!list.includes(id)) list.push(id);
  schedule();
}

// A finished picture as an image, for drawing somewhere other than the page (a thought bubble in the world).
// Null until it has been made; asking puts it at the front of the queue.
export function iconPicture(set, key) {
  const id = `${set}:${key}`, p = pics.get(id);
  if (p && p.keep.complete && p.keep.naturalWidth) return p.keep;
  want(id, true);
  return null;
}

// The game hands over its renderer, its scene and its store of building models; `keys` are all
// the buildings there are, drawn in the background after the things the screen is asking for.
export function initIcons({ renderer, scene, model, keys = [] }) {
  host = { renderer, scene, model };
  // Wait for the game's own first frame: its shaders are compiled by then and serve here too,
  // which is the difference between a hundredth of a second a picture and a tenth.
  const t0 = performance.now();
  const begin = () => {
    if (started) return;
    if (renderer.info.render.frame < 1 && performance.now() - t0 < 6000) return void setTimeout(begin, 80);
    started = true;
    for (const k of keys) want(`b:${k}`, false);
    schedule();
  };
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(begin, 0)));
  setTimeout(begin, 1000);
}

function html(set, key, team, size) {
  const s = SETS[set], id = `${set}:${key}${team == null ? '' : `@${team}`}`, pic = pics.get(id), n = size || s.shown;
  if (!pic) want(id, true);
  return `<img class="${s.cls}" data-${s.attr}="${key}"${team == null ? '' : ` data-team="${team}"`} alt="" width="${n}" height="${n}" src="${pic ? pic.url : BLANK}">`;
}
// A building (or 'road'), one of the goods, a villager or soldier (`team`: 0 or 1, for an army's colours).
export const bIconHtml = (key) => html('b', key);
export const rIconHtml = (res) => html('r', res);
export const uIconHtml = (kind, team) => html('u', kind, team);
// a siege engine among the soldiers: its picture is taken as a building's is, and shown at a soldier's size
export const eIconHtml = (kind) => html('b', kind, null, SETS.u.shown).replace('class="bpic"', 'class="bpic upic"');

// For trying things from the console: change the look or a picture's framing and take the pictures again.
export function retakeIcons({ look, tune, sets } = {}) {
  Object.assign(LOOK, look);
  for (const k in tune) TUNE[k] = { ...TUNE[k], ...tune[k] };
  for (const k in sets) Object.assign(SETS[k], sets[k]);
  dropRig();
  const ids = [...shot];
  shot.clear();
  for (const id of ids) want(id, false);
  return new Promise((resolve) => { const t = setInterval(() => { if (!asked.length && !rest.length) { clearInterval(t); setTimeout(resolve, 400); } }, 30); });
}
