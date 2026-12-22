// Villagers: stocky jointed figures (pelvis, spine, head, two-bone arms, legs
// with ankles, a wrist pivot for whatever they hold) with trade clothing, hair,
// headgear and tools, and their idle / walk / work / fight / cheer motion.
// Modelled in metres and scaled down to world units (1 unit = 3.5 m).
// The figure faces +z; its left side is +x. Tools are held in the right hand.

import * as THREE from 'three';
import { Geo, V, toObject, weld } from './geo.js';
import { fitBody, fitHorse, mirrorParts } from './physique.js';
import { fadeMaterial, fadeReady } from './fade.js';

export const S = 1 / 3.5;
// What sets each trade apart: dress, headgear, what they carry and how they
// hold and use it. `armor` 1 = leather, 2 = mail; `march` = a soldier's bearing.
// `sleeve`: 'bare' arms, a 'short' sleeve turned back over the upper arm (also `rolled`), or long.
const LOOK = {
  carrier: { sleeve: 'short', torso: 'mantle', hat: 'hood' },
  builder: { rolled: 1, belt: 'mallet', torso: 'kerchief', hat: 'straw', band: '#2f5fa8', tool: 'mallet', alt: 'shovel', work: 'hammer' },
  woodcutter: { sleeve: 'bare', belt: 'knife', torso: 'jerkin', fleece: 1, hat: 'cap', feather: 1, tool: 'axe', hold: 'shoulder', work: 'chop' },
  mason: { sleeve: 'bare', belt: 'chisel', apron: 1, hat: 'coif', tool: 'pick', hold: 'shoulder', work: 'chop' },
  farmer: { belt: 'satchel', torso: 'strap', hat: 'straw', band: '#b8382c', tool: 'scythe', hold: 'scythe', work: 'scythe' },
  sawyer: { sleeve: 'bare', apron: 1, hat: 'coif', tool: 'saw', work: 'saw' },
  guard: { armor: 2, torso: 'tabard', hat: 'kettle', belt: 'sword', tool: 'spear', shield: 'round', hold: 'upright', work: 'fight', fight: 'thrust', march: 1 },
  // the other trades
  miller: { rolled: 1, apron: 'cloth', hat: 'coif', tool: 'scoop', work: 'hammer' },
  baker: { rolled: 1, apron: 'cloth', hat: 'toque', tool: 'peel', hold: 'upright', work: 'saw' },
  swineherd: { torso: 'strap', hat: 'straw', band: '#6a8a3a', tool: 'crook', hold: 'upright', work: 'hammer' },
  butcher: { sleeve: 'bare', apron: 'cloth', stripes: '#3a6ab8', hat: 'cap', tool: 'cleaver', work: 'hammer' },
  vintner: { rolled: 1, torso: 'kerchief', hat: 'straw', band: '#7a3a8a', tool: 'basket', work: 'hammer' },
  fisher: { rolled: 1, torso: 'strap', hat: 'cap', tool: 'rod', hold: 'shoulder', work: 'hammer' },
  miner: { sleeve: 'bare', belt: 'chisel', torso: 'jerkin', hat: 'leathercap', lamp: 1, tool: 'pick', hold: 'shoulder', work: 'chop' },
  smelter: { sleeve: 'bare', gauntlets: '#6a4a2c', apron: 1, hat: 'leathercap', tool: 'tongs', work: 'saw' },
  smith: { sleeve: 'bare', apron: 1, hat: 'bandana', tool: 'hammer', work: 'hammer' },
  carpenter: { rolled: 1, belt: 'mallet', apron: 1, hat: 'cap', tool: 'saw', work: 'saw' },
  tanner: { sleeve: 'bare', gauntlets: '#4e3c2e', apron: 1, hat: 'coif', tool: 'knife', work: 'saw' },
  groom: { torso: 'kerchief', hat: 'cap', tool: 'fork', hold: 'upright', work: 'hammer' },
  innkeeper: { rolled: 1, vest: '#6a2a3a', apron: 'cloth', hat: 'none', tool: 'mug', work: 'hammer' },
  // soldiers
  militia: { sleeve: 'short', belt: 'knife', torso: 'strap', hat: 'leathercap', tool: 'battleaxe', hold: 'upright', work: 'fight', fight: 'slash', march: 1 },
  axeman: { sleeve: 'bare', armor: 1, hat: 'leathercap', tool: 'battleaxe', shield: 'round', hold: 'upright', work: 'fight', fight: 'slash', march: 1 },
  spearman: { armor: 1, hat: 'kettle', tool: 'spear', hold: 'upright', work: 'fight', fight: 'thrust', march: 1 },
  bowman: { armor: 1, hat: 'hood', feather: 1, quiver: 1, tool: 'bow', hold: 'upright', work: 'fight', fight: 'shoot', march: 1 },
  swordsman: { armor: 2, torso: 'tabard', hat: 'nasal', tool: 'sword', shield: 'heater', hold: 'upright', work: 'fight', fight: 'slash', march: 1 },
  pikeman: { armor: 2, torso: 'tabard', hat: 'sallet', belt: 'sword', tool: 'pike', hold: 'upright', work: 'fight', fight: 'thrust', march: 1 },
  crossbowman: { armor: 2, hat: 'kettle', quiver: 1, tool: 'crossbow', hold: 'side', work: 'fight', fight: 'shoot', march: 1 },
  // mounted
  scout: { armor: 1, hat: 'leathercap', feather: 1, tool: 'battleaxe', shield: 'round', hold: 'upright', work: 'fight', fight: 'slash', march: 1, mount: 'bay' },
  knight: { armor: 2, torso: 'tabard', hat: 'sallet', plume: 1, tool: 'sword', shield: 'heater', hold: 'upright', work: 'fight', fight: 'slash', march: 1, mount: 'grey', trapper: 1 },
};
export const VILLAGER_KINDS = Object.keys(LOOK);

const SKIN = ['#b98562', '#c8926c', '#a37452', '#bd8862'];
const HAIR = ['#3b2a1d', '#6a4526', '#a8763a', '#2b2521', '#8a8378', '#7a3a1c'];

// skeleton (metres)
const HIP_Y = 0.86, THIGH = 0.4, SHIN = 0.38, ANKLE = 0.08;
const SH_X = 0.3, SH_Y = 0.45, UPPER = 0.28, FORE = 0.285, HEAD_Y = 0.6;
const HP = Math.PI / 2, TAU = Math.PI * 2;

// four builds per trade: [girth, height]
const BUILD = [[1.0, 0.98], [1.06, 0.95], [0.97, 1.0], [1.03, 0.97]];
// The body itself (see physique.js) is modelled at its true size; what is hung on the hips and worn on the legs and head is scaled to it.
const FIT = { hips: [0.9, 0.76], chest: null, arm: null, fore: null, thigh: null, shin: 1.14, foot: 1.12, head: 1.06 };

// Every figure is built three times: in full, and (LOW = 1) as a lighter model for when
// it is too far away for the small things to show. The light one leaves out
// studs, laces and thin straps, rounds everything with fewer sides, and goes in
// a single plain material (ALB gives how dark each real material would look).
// And once more (LOW = 2) for when it is a few dozen pixels tall and no more: the distant
// model keeps what gives a figure its outline and its colours (the body, its clothes, its
// hat, what it holds) and nothing under some centimetres across, in the fewest sides that
// still look round from there. The shadow is cast from it too, wherever the full model is not showing.
let LOW = 0, ALB = null;
const _lc = new THREE.Color();
// (`held`: what a figure has in its hands, which is how its trade is known from far off: the distant model
// rounds that off like the rest, and leaves none of it out)
const mk = (seed, held = false) => {
  const g = new Geo(seed, { jitter: 0.05, uvMul: S });
  g.held = held;
  const { torus, mat, sphere, rod, lathe, cyl, beam } = g;
  if (!LOW) {
    g.torus = (x, y, z, r, tube, o = {}) => torus.call(g, x, y, z, r, tube, { tubeSeg: tube <= 0.012 ? 4 : 5, ...o }); // straps and rings need few sides at this size
    return g;
  }
  g.mat = (key, tint = '#ffffff') => {
    mat.call(g, key, tint);
    if (key !== 'glow') { g.tint = '#' + _lc.set(g.tint).multiply(ALB(key)).getHexString(); g.key = 'figure'; }
    return g;
  };
  const box = g.box;
  g.torus = (x, y, z, r, tube, o = {}) => (tube <= 0.011 ? g : torus.call(g, x, y, z, r, tube, { ...o, tubeSeg: 4, seg: Math.min(o.seg || 16, 8) }));
  g.sphere = (x, y, z, r, o = {}) => {
    const small = r * Math.max(o.sx || 1, o.sy || 1, o.sz || 1) < 0.05;
    return sphere.call(g, x, y, z, r, { ...o, seg: Math.min(o.seg || 12, small ? 6 : 8), rings: Math.min(o.rings || 8, small ? 4 : 5) });
  };
  g.rod = (a, b, r0, r1 = r0, o = {}) => (Math.max(r0, r1) <= 0.011 ? g : rod.call(g, a, b, r0, r1, { ...o, seg: Math.min(o.seg || 8, 5) }));
  g.lathe = (x, y, z, pts, o = {}) => lathe.call(g, x, y, z, pts, { ...o, seg: Math.min(o.seg || 12, 8) });
  g.box = (x, y, z, w, h, d, o = {}) => (Math.max(w, h, d) < 0.035 ? g : box.call(g, x, y, z, w, h, d, o));
  if (LOW < 2) return g;
  const lo = { torus: g.torus, rod: g.rod, box: g.box };
  g.torus = (x, y, z, r, tube, o = {}) => (held ? lo.torus(x, y, z, r, tube, o) : tube <= DISTANT_THIN ? g : torus.call(g, x, y, z, r, tube, { ...o, tubeSeg: 3, seg: Math.min(o.seg || 16, 6) }));
  g.sphere = (x, y, z, r, o = {}) => {
    const size = r * Math.max(o.sx || 1, o.sy || 1, o.sz || 1);
    if (size < DISTANT_SMALL / 2 && !held) return g;
    const small = size < 0.08, part = o.t0 || o.t1; // (a cap or a bowl needs its rings: they are shared out over the whole ball)
    // (round a thing off in six sides and its flats lie well inside the round: what is worn over something, a hat or a boot, is made that much bigger)
    return sphere.call(g, x, y, z, part ? r * DISTANT_OVER : r, { ...o, seg: Math.min(o.seg || 12, small ? 5 : 6), rings: Math.min(o.rings || 8, part ? 4 : small ? 3 : 4) });
  };
  // (a long thin thing, a spear's shaft or a bow, still shows as a line: a short one does not)
  g.rod = (a, b, r0, r1 = r0, o = {}) => { const r = Math.max(r0, r1); return r <= 0.011 || (!held && r < DISTANT_SMALL / 2 && a.distanceTo(b) < 0.2) ? g : rod.call(g, a, b, r0, r1, { ...o, seg: r < 0.03 ? 3 : 4 }); };
  g.lathe = (x, y, z, pts, o = {}) => lathe.call(g, x, y, z, pts.map(([r, h]) => [r * DISTANT_OVER, h]), { ...o, seg: Math.min(o.seg || 12, 6) });
  g.cyl = (x, y, z, rTop, rBot, h, o = {}) => cyl.call(g, x, y, z, rTop * DISTANT_OVER, rBot * DISTANT_OVER, h, { ...o, seg: Math.min(o.seg || 10, 6) });
  g.box = (x, y, z, w, h, d, o = {}) => (held ? lo.box(x, y, z, w, h, d, o) : Math.max(w, h, d) < DISTANT_SMALL ? g : box.call(g, x, y, z, w, h, d, o));
  g.beam = (a, b, w, d, o = {}) => (Math.max(w, d) < DISTANT_SMALL / 2 && !held ? g : beam.call(g, a, b, w, d, o));
  return g;
};
// What the distant model leaves out, in metres on the figure: anything under DISTANT_SMALL across, and straps
// and rings thinner than DISTANT_THIN. (The view brings it in where that much is a few pixels: DISTANT_FIGURE.)
const DISTANT_SMALL = 0.06, DISTANT_THIN = 0.02, DISTANT_OVER = 1.08;
export const DISTANT_FIGURE = DISTANT_SMALL;

// How a material tints what is drawn in it: its own colour times the average of its texture.
const albedoCache = new WeakMap();
function albedoOf(mats, key) {
  let table = albedoCache.get(mats);
  if (!table) albedoCache.set(mats, (table = {}));
  if (table[key]) return table[key];
  const m = mats[key], c = new THREE.Color(1, 1, 1);
  if (m?.color) c.copy(m.color);
  const img = m?.map?.image;
  if (img && typeof document !== 'undefined') {
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 8;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      cx.drawImage(img, 0, 0, 8, 8);
      const d = cx.getImageData(0, 0, 8, 8).data, avg = new THREE.Color(0, 0, 0), one = new THREE.Color();
      for (let i = 0; i < d.length; i += 4) avg.add(one.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace));
      c.multiply(avg.multiplyScalar(1 / 64));
    } catch { /* a texture that cannot be read back: leave the tint as it is */ }
  }
  return (table[key] = c);
}
// Stands in for a far model's material while the near one is showing: draws nothing, still casts the shadow.
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const _c = new THREE.Color();
const shade = (hex, k) => '#' + _c.set(hex).multiplyScalar(k).getHexString();
const _cb = new THREE.Color();
const blend = (a, b, t) => '#' + _c.set(a).lerp(_cb.set(b), t).getHexString();

// A point on the hips' oval at angle a (0 = front, positive towards the figure's left).
const hipPt = (a, r, y) => V(Math.sin(a) * r, y, Math.cos(a) * r * 0.84);
// Gilt edging down both sides of a tabard panel, front and back.
function tabEdge(g, y0, y1, r0, r1, sq, arc) {
  for (const back of [1, -1]) for (const k of [-1, 1]) g.beam(V(Math.sin(k * arc) * r0, y0, back * Math.cos(arc) * r0 * sq), V(Math.sin(k * arc) * r1, y1, back * Math.cos(arc) * r1 * sq), 0.016, 0.016);
}

// A curved cloth panel hanging over the front (or back) of the body.
function panel(g, y0, y1, rTop, rBot, squash, arc, back) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, y1 - y0, LOW === 2 ? 3 : 8, LOW === 2 ? 1 : LOW ? 2 : Math.max(1, Math.round((y1 - y0) / 0.09)), true, (back ? Math.PI : 0) - arc, arc * 2);
  g.add(geo, { x: 0, y: (y0 + y1) / 2, z: 0, sz: squash });
}

// A cloak down the back: narrow at the shoulders, so it hangs between the arms, spreading and falling
// into folds towards the hem. (y0 hem, y1 top; half-angle arcTop at the shoulders, arcBot at the hem.)
function cloak(g, y0, y1, rTop, rBot, squash, arcTop, arcBot, folds = 5, k0 = 0, out = 0) {
  const cols = LOW === 2 ? 4 : LOW ? 6 : 14, rows = k0 ? 1 : LOW === 2 ? 2 : LOW ? 3 : 6, geo = new THREE.PlaneGeometry(1, 1, cols, rows), a = geo.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const u = a.getX(i) * 2, k = k0 + (0.5 - a.getY(i)) * (1 - k0); // u: -1..1 across; k: 0 at the top, 1 at the hem (k0: only the strip below it)
    const th = u * (arcTop + (arcBot - arcTop) * k), r = out + rTop + (rBot - rTop) * k + Math.cos(u * folds * Math.PI) * 0.012 * k;
    a.setXYZ(i, Math.sin(th) * r, y1 + (y0 - y1) * k, -Math.cos(th) * r * squash);
  }
  geo.computeVertexNormals();
  g.add(geo, {});
}

// Small low-poly blob for locks, tufts, studs and the like.
const dab = (g, x, y, z, r, o = {}) => (LOW && r * Math.max(o.sx || 1, o.sy || 1, o.sz || 1) < (LOW === 2 && !g.held ? DISTANT_SMALL : 0.04) ? g : g.sphere(x, y, z, r, { seg: 6, rings: 4, ...o }));

// A strap from ear to ear under the chin.
function chinStrap(g) {
  g.mat('leather', '#3a2a1c').add(new THREE.TorusGeometry(0.098, 0.006, 5, 12, Math.PI), { x: 0, y: 0.115, z: 0.012, rz: Math.PI, sx: 0.95, sy: 1.02 });
  dab(g.mat('iron', '#c8a850'), 0.09, 0.09, 0.014, 0.009, { seg: 5, rings: 4 });
}

// An army's colours over a soldier's kit: the tabard and shield if they wear
// one, otherwise the tunic itself; hoods and caps in the darker shade.
function teamCloth(C, T, L) {
  const out = { ...C, tabard: T.color };
  if (L.armor !== 2) { out.tunic = T.color; out.sleeve = T.dark; out.hood = T.dark; if (L.hat === 'hood') out.hat = T.dark; }
  return out;
}

// --- each trade's own bits and pieces -----------------------------------------
const apronR = (y) => 0.222 + ((0.04 - y) / 0.4) * 0.054; // the apron's skirt, over the hips
const apronPt = (a, y, out = 0.004) => { const r = apronR(y) + out; return V(Math.sin(a) * r, y, Math.cos(a) * r * 0.86); };
// A pocket sewn on the front of an apron, with the handles of whatever is kept in it.
function pocket(g, color, handles, key = 'leather') {
  panel(g.mat(key, color), -0.3, -0.17, apronR(-0.17) + 0.007, apronR(-0.3) + 0.007, 0.86, 0.34, false);
  panel(g.mat(key, shade(color, 0.7)), -0.185, -0.165, apronR(-0.165) + 0.01, apronR(-0.185) + 0.01, 0.86, 0.34, false);
  handles.forEach(([key, tint, r, top], i) => {
    const a = -0.2 + (0.4 * i) / Math.max(1, handles.length - 1) * (handles.length > 1 ? 1 : 0), lean = (i - (handles.length - 1) / 2) * 0.02;
    const q0 = apronPt(a, -0.2, 0.012), q1 = apronPt(a, top, 0.016); q1.x += lean;
    g.mat(key, tint).rod(q0, q1, r, r, { seg: 6 });
    dab(g, q1.x, q1.y, q1.z, r * 1.25);
  });
}
// A coil of rope hung at the hip.
function coil(g, side, y, z, color) {
  g.mat('fabric', color);
  for (let i = 0; i < 4; i++) g.torus(side * (0.243 + i * 0.008), y - i * 0.004, z + (i % 2) * 0.006, 0.07 - i * 0.004, 0.012, { ry: HP, seg: 10 });
  g.mat('leather', '#4a3020').box(side * 0.25, y + 0.05, z, 0.05, 0.06, 0.03);
}
// Leather pads strapped over the knees, for those who kneel at their work.
function kneePads(g) {
  g.mat('leather', '#4e3622').sphere(0, 0.0, 0.036, 0.064, { sz: 0.72, sy: 1.1, seg: 9, rings: 6 });
  g.mat('leather', '#33241a').torus(0, 0.0, 0.05, 0.05, 0.007, { sy: 1.1, seg: 10 }); // a stitched rim
  for (const y of [0.03, -0.035]) g.torus(0, y, 0, 0.08, 0.008, { rx: HP, seg: 10 }); // strapped on above and below
  dab(g.mat('iron', '#c8a850'), 0, 0.0, 0.083, 0.011, { seg: 5, rings: 4 });
}
function kit(kind, P, { C, L, bare, apronC, F }) {
  const H = P.hips, T = P.chest, D = P.head, faceZ = F.H.faceZ;
  // a sewn-on patch of cloth, on the front of the tunic
  const sewn = (x, y, w, tint, lean = 0) => { if (!LOW) F.put(T, 'fabric', F.T.patch(2, 2, (u, v, q) => { q.x = x + (u - 0.5) * w; q.y = y + (0.5 - v) * w + (u - 0.5) * lean; }, (o) => { o.off = 0.0085; o.c.set(tint); })); };
  const smudge = (x, y, r) => dab(D.mat('skin', shade(F.skin, 0.5)), x, y, faceZ(x, y) - r * 0.2, r, { sz: 0.3 });
  switch (kind) {
    case 'carrier':
      F.stud(0, 0.455, 0.019, '#d8b450', 0.022); // the cowl's brass clasp
      for (const k of [-1, 1]) T.mat('fabric', shade(C.hood, 0.6)).rod(F.on(k * 0.012, 0.445, false, 0.02), F.on(k * 0.034, 0.372, false, 0.013), 0.006, 0.006, { seg: 5 });
      coil(H, 1, -0.06, 0.0, '#c8b078');
      break;
    case 'builder':
      // a folding rule and a trowel stuck in the back of the belt
      H.mat('wood', '#e0b868').box(-0.07, 0.0, -0.2, 0.026, 0.2, 0.012, { rz: 0.1 });
      H.box(-0.035, 0.17, -0.2, 0.1, 0.026, 0.012, { rz: 0.1 });
      H.mat('wood', '#8a6238').rod(V(0.08, 0.06, -0.2), V(0.085, 0.15, -0.205), 0.014, 0.014, { seg: 6 });
      H.mat('iron', '#aeb4bc').box(0.078, -0.09, -0.2, 0.075, 0.15, 0.008);
      D.mat('wood', '#e0a030').rod(V(-0.093, 0.148, 0.056), V(-0.097, 0.163, -0.05), 0.006, 0.006, { seg: 5 }); // pencil behind the ear
      break;
    case 'woodcutter':
      // a hatchet through the back of the belt
      H.mat('wood', '#b08a58').rod(V(-0.05, 0.1, -0.2), V(-0.13, -0.2, -0.22), 0.015, 0.013, { seg: 6 });
      H.mat('iron', '#9aa0a8').box(-0.02, 0.07, -0.205, 0.1, 0.075, 0.02, { rz: 0.26 });
      H.mat('iron', '#d8dce0').box(0.03, 0.072, -0.205, 0.012, 0.085, 0.012, { rz: 0.26 });
      coil(H, -1, -0.07, -0.06, '#b8a070');
      break;
    case 'mason':
      kneePads(P.shin);
      // a lump hammer at the back, and stone dust down the apron
      H.mat('wood', '#b08a58').rod(V(0.07, 0.08, -0.2), V(0.1, -0.16, -0.215), 0.014, 0.014, { seg: 6 });
      H.mat('iron', '#7f858c').box(0.065, 0.075, -0.205, 0.11, 0.06, 0.06);
      for (const [a, y, r] of [[0.25, -0.12, 0.04], [-0.3, -0.24, 0.05], [0.05, -0.3, 0.035]]) { const q = apronPt(a, y, -0.004); dab(H.mat('fabric', '#dcd8cc'), q.x, q.y, q.z, r, { sz: 0.25, ry: a }); }
      break;
    case 'farmer':
      if (!bare) for (let i = 0; i < 3; i++) { // ears of wheat in the hat band
        const q0 = V(0.1, 0.222, 0.03 - i * 0.03), q1 = V(0.135 + i * 0.012, 0.325 - i * 0.02, 0.04 - i * 0.045);
        P.hat.mat('thatch', '#e8c860').rod(q0, q1, 0.004, 0.004, { seg: 4 });
        dab(P.hat, q1.x, q1.y, q1.z, 0.013, { sy: 2.2, rz: -0.3 });
      }
      // the whetstone horn for the scythe
      H.mat('leather', '#e8dcc0').rod(V(-0.11, 0.06, -0.19), V(-0.14, -0.12, -0.205), 0.03, 0.01, { seg: 7 });
      H.mat('rock', '#8a8d92').box(-0.105, 0.05, -0.19, 0.022, 0.07, 0.014);
      sewn(0.1, 0.2, 0.07, blend(C.tunic, '#fff2c8', 0.45), 0.012); // a patch
      break;
    case 'sawyer':
      pocket(H, shade(apronC, 0.82), [['wood', '#e0b868', 0.011, -0.09], ['iron', '#8a8d92', 0.008, -0.11], ['wood', '#a8763a', 0.012, -0.1]]);
      for (const sx of [-1, 1]) dab(T.mat('fabric', '#e8d8a8'), sx * 0.19, 0.527, 0.02, 0.045, { sy: 0.28 }); // sawdust on the shoulders
      break;
    case 'miller':
      F.drape(0.145, 0.24, 0.33, 0.085, '#e8dcc0'); // a sack-cloth over the shoulder
      dab(T.mat('fabric', '#f6f2e8'), -0.19, 0.527, 0.02, 0.05, { sy: 0.3 }); // flour everywhere
      { const q = F.on(-0.1, 0.43, false, 0.004); dab(T, q.x, q.y, q.z, 0.04, { sz: 0.3 }); }
      for (const [a, y, r] of [[0.3, -0.1, 0.045], [-0.2, -0.26, 0.05]]) { const q = apronPt(a, y, -0.004); dab(H.mat('fabric', '#fbf8f0'), q.x, q.y, q.z, r, { sz: 0.25, ry: a }); }
      dab(D.mat('fabric', '#f6f2e8'), 0.05, 0.085, faceZ(0.05, 0.085) - 0.0025, 0.014, { sz: 0.3 });
      break;
    case 'baker':
      // a striped towel tucked in the belt, a rolling pin in the pocket
      H.mat('fabric', '#f4efe2').box(0.2, -0.2, 0.125, 0.085, 0.22, 0.016, { ry: 0.95 });
      for (const y of [-0.17, -0.14]) H.mat('fabric', '#3a6ab8').box(0.2, y, 0.125, 0.088, 0.014, 0.019, { ry: 0.95 });
      pocket(H, '#d8cfb8', [['wood', '#c89858', 0.019, -0.06]], 'fabric');
      for (let i = 0; i < 3; i++) for (const k of [-1, 1]) F.stud(k * 0.04, 0.1 + i * 0.085, 0.011, '#d8b450', 0.019); // a double row of buttons
      break;
    case 'swineherd': {
      // a horn at the hip, a bag at the back, a blanket roll over the shoulders
      const pts = [V(-0.245, 0.01, 0.05), V(-0.262, -0.05, -0.02), V(-0.255, -0.1, -0.09), V(-0.235, -0.13, -0.15)];
      for (let i = 0; i < 3; i++) H.mat('leather', i === 2 ? '#4a3a2a' : '#eee2c4').rod(pts[i], pts[i + 1], 0.032 - i * 0.008, 0.024 - i * 0.008, { seg: 7 });
      H.mat('iron', '#d8b450').torus(-0.245, 0.01, 0.05, 0.032, 0.006, { rx: 1.0, ry: 0.6, seg: 9 });
      H.mat('leather', '#8a5a34').sphere(0.13, -0.09, -0.165, 0.09, { sy: 0.95, sz: 0.55, seg: 9, rings: 6 });
      H.mat('leather', '#6a4224').box(0.13, -0.07, -0.2, 0.15, 0.07, 0.03);
      dab(H.mat('iron', '#d8b450'), 0.13, -0.06, -0.218, 0.012);
      T.mat('fabric', '#8a9a5a').rod(V(-0.17, 0.43, -0.178), V(0.17, 0.45, -0.178), 0.048, 0.048, { seg: 9 });
      for (const sx of [-0.1, 0.1]) T.mat('leather', '#4a3020').torus(sx, 0.44, -0.178, 0.05, 0.007, { ry: HP, seg: 9 });
      break;
    }
    case 'butcher':
      // a striped apron and a sharpening steel
      for (const a of [-0.48, -0.16, 0.16, 0.48]) {
        H.mat('fabric', '#3a6ab8').beam(apronPt(a, 0.03), apronPt(a, -0.16), 0.024, 0.006); H.beam(apronPt(a, -0.16), apronPt(a, -0.355), 0.026, 0.006);
      }
      H.mat('iron', '#c8ccd2').rod(V(0.2, 0.0, 0.135), V(0.225, -0.24, 0.155), 0.008, 0.005, { seg: 6 });
      H.mat('wood', '#3a2a1c').rod(V(0.195, 0.07, 0.13), V(0.2, 0.0, 0.135), 0.014, 0.014, { seg: 6 });
      break;
    case 'vintner':
      // a leather flask at the hip, grapes in the hat band
      H.mat('leather', '#8a5a34').sphere(0.245, -0.1, 0.02, 0.07, { sx: 0.5, seg: 9, rings: 6 });
      H.mat('leather', '#6a4224').rod(V(0.245, -0.04, 0.02), V(0.245, 0.0, 0.02), 0.018, 0.014, { seg: 6 });
      dab(H.mat('wood', '#d8c090'), 0.245, 0.008, 0.02, 0.013);
      H.mat('leather', '#4a3020').torus(0.243, -0.1, 0.02, 0.071, 0.006, { ry: HP, sx: 0.5, seg: 10 });
      if (!bare) {
        for (let i = 0; i < 6; i++) dab(P.hat.mat('fabric', i % 2 ? '#7a3a9a' : '#5c2a7c'), 0.1 + (i % 2) * 0.02, 0.215 - (i >> 1) * 0.016, 0.07 - (i % 3) * 0.015, 0.014);
        for (const k of [0, 1]) dab(P.hat.mat('fabric', '#5c9a3a'), 0.09 + k * 0.03, 0.232, 0.055 - k * 0.04, 0.026, { sy: 0.2, rz: 0.4 - k * 0.8 });
      }
      break;
    case 'fisher':
      // a wicker creel at the hip, bright lures in the cap, a neckerchief
      H.mat('thatch', '#c8a868').cyl(0.215, -0.22, -0.02, 0.085, 0.07, 0.14, { sx: 0.62, seg: 10 });
      H.mat('thatch', '#a88848').cyl(0.215, -0.085, -0.02, 0.06, 0.09, 0.03, { sx: 0.62, seg: 10 });
      for (const y of [-0.19, -0.13]) H.mat('leather', '#6a4224').torus(0.215, y, -0.02, 0.083, 0.006, { rx: HP, sx: 0.62, seg: 10 });
      H.mat('leather', '#4a3020').box(0.222, -0.08, -0.02, 0.02, 0.11, 0.04);
      if (!bare) { dab(P.hat.mat('fabric', '#f0a030'), 0.1, 0.2, 0.04, 0.012, { sy: 1.8 }); dab(P.hat.mat('fabric', '#d03a2c'), 0.105, 0.195, 0.01, 0.01, { sy: 1.8 }); dab(P.hat.mat('fabric', '#f4efe2'), 0.098, 0.215, 0.025, 0.008, { sy: 2 }); }
      F.scarf('#f2ecd8', { stripe: '#3a6ab8', drop: 0.06 });
      break;
    case 'miner':
      kneePads(P.shin);
      coil(H, -1, -0.06, -0.04, '#b8a070');
      // a candle lantern on the belt
      H.mat('iron', '#5a5c60').box(0.215, -0.17, 0.11, 0.06, 0.085, 0.06, { ry: 0.8 });
      H.mat('glow', '#ffffff').box(0.215, -0.155, 0.11, 0.064, 0.05, 0.036, { ry: 0.8 });
      H.mat('iron', '#5a5c60').rod(V(0.215, -0.085, 0.11), V(0.21, 0.0, 0.12), 0.005, 0.005, { seg: 4 });
      smudge(0.058, 0.108, 0.016); smudge(-0.03, 0.19, 0.014); smudge(-0.062, 0.07, 0.012);
      break;
    case 'smelter':
      F.scarf('#b8382c', { drop: 0.045, bulk: 0.019, top: 0.635 }); // a scarf to pull up against the heat
      H.mat('iron', '#4a4c50').rod(V(0.06, 0.1, -0.2), V(0.1, -0.22, -0.22), 0.008, 0.008, { seg: 5 }); // a rake for the slag
      H.box(0.105, -0.25, -0.22, 0.07, 0.014, 0.014);
      smudge(-0.055, 0.1, 0.016); smudge(0.04, 0.185, 0.013);
      break;
    case 'smith':
      pocket(H, shade(apronC, 0.8), [['iron', '#4a4c50', 0.008, -0.07], ['iron', '#4a4c50', 0.008, -0.075], ['wood', '#a8763a', 0.012, -0.1]]);
      H.mat('iron', '#8f959c').add(new THREE.TorusGeometry(0.04, 0.009, 5, 9, 4.4), { x: 0.2, y: -0.12, z: 0.14, ry: 0.9, rz: -0.63 }); // a horseshoe for luck
      H.mat('leather', '#4a3020').box(0.2, -0.07, 0.14, 0.012, 0.09, 0.012);
      break;
    case 'carpenter':
      pocket(H, shade(apronC, 0.82), [['wood', '#d8a858', 0.011, -0.085], ['wood', '#c08a48', 0.011, -0.1], ['wood', '#d8a858', 0.011, -0.085]]);
      D.mat('wood', '#e0a030').rod(V(-0.093, 0.148, 0.056), V(-0.097, 0.163, -0.05), 0.006, 0.006, { seg: 5 }); // pencil behind the ear
      // a try-square through the back of the belt
      H.mat('wood', '#8a6238').box(-0.06, -0.02, -0.2, 0.03, 0.14, 0.02);
      H.mat('iron', '#c8ccd2').box(-0.01, 0.1, -0.2, 0.13, 0.024, 0.006);
      break;
    case 'tanner':
      // scraps of hide at the belt, tan-bark stains down the apron
      H.mat('leather', '#d8b488').box(0.2, -0.22, 0.125, 0.075, 0.24, 0.012, { ry: 0.95 });
      H.mat('leather', '#a8703e').box(0.215, -0.17, 0.1, 0.07, 0.19, 0.012, { ry: 1.2 });
      for (const [a, y, r] of [[0.2, -0.15, 0.05], [-0.25, -0.27, 0.06]]) { const q = apronPt(a, y, -0.004); dab(H.mat('leather', shade(apronC, 0.62)), q.x, q.y, q.z, r, { sz: 0.25, ry: a }); }
      break;
    case 'groom':
      coil(H, 1, -0.06, 0.0, '#b8a070');
      // a riding crop through the belt, a curry brush, and a straw to chew
      H.mat('leather', '#3a2a1c').rod(V(-0.12, -0.14, -0.21), V(0.12, 0.3, -0.225), 0.008, 0.005, { seg: 5 });
      H.mat('wood', '#a8763a').box(-0.19, -0.1, -0.12, 0.05, 0.08, 0.1, { ry: 0.9 });
      H.mat('thatch', '#d8c890').box(-0.215, -0.1, -0.14, 0.03, 0.08, 0.1, { ry: 0.9 });
      D.mat('thatch', '#e8d490').rod(V(0.018, 0.058, faceZ(0.018, 0.058)), V(0.075, 0.03, faceZ(0.018, 0.058) + 0.08), 0.0045, 0.003, { seg: 4 });
      break;
    case 'guard':
      // the town watch carry a horn
      H.mat('leather', '#eee2c4').rod(V(-0.25, 0.0, -0.02), V(-0.265, -0.1, -0.1), 0.032, 0.02, { seg: 7 });
      H.mat('leather', '#4a3a2a').rod(V(-0.265, -0.1, -0.1), V(-0.25, -0.15, -0.17), 0.02, 0.008, { seg: 6 });
      H.mat('iron', '#d2ae4a').torus(-0.25, 0.0, -0.02, 0.033, 0.006, { rx: 0.9, ry: 0.4, seg: 9 });
      break;
    case 'militia':
      // a rough scarf, a patched tunic and a feed-sack over the shoulder
      F.scarf('#b08a58', { drop: 0.055, bulk: 0.016 });
      sewn(-0.1, 0.16, 0.075, blend(C.tunic, '#fff2c8', 0.4), -0.014);
      T.mat('fabric', '#c8b488').sphere(0.05, 0.28, -0.178, 0.1, { sy: 1.3, sz: 0.6, seg: 9, rings: 6 });
      dab(T, 0.05, 0.42, -0.165, 0.04);
      break;
    case 'axeman':
      // a wolf-skin across the shoulders
      { const W = (P.mantle = mk(16));
        W.mat('fabric', '#8a7868').torus(0, 0.528, -0.008, 0.172, 0.05, { rx: HP, sy: 0.66, seg: 12 });
        for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2; dab(W.mat('fabric', i % 2 ? '#75655a' : '#9a8878'), Math.sin(a) * 0.2, 0.5 - (i % 3) * 0.012, -0.008 + Math.cos(a) * 0.14, 0.042, { sy: 0.8 }); } }
      T.mat('fabric', '#8a7868').sphere(0, 0.36, -0.132, 0.14, { sy: 1.2, sz: 0.4, seg: 9, rings: 6 });
      break;
    case 'spearman':
      // a buckler slung on the back
      T.push({ x: 0.02, y: 0.27, z: -0.172, rx: -HP + 0.12 });
      T.mat('planks', '#8a6a4a').cyl(0, 0, 0, 0.2, 0.2, 0.024, { seg: 14 });
      T.mat('fabric', C.tabard || C.tunic).cyl(0, 0.024, 0, 0.18, 0.18, 0.004, { seg: 14 });
      T.mat('iron', '#aeb4bc').torus(0, 0.016, 0, 0.2, 0.012, { rx: HP, seg: 16 });
      T.sphere(0, 0.03, 0, 0.055, { sy: 0.6, seg: 8, rings: 5 });
      T.pop();
      break;
    case 'bowman':
      F.stud(0, 0.372, 0.018, '#d2ae4a', 0.021); // a brooch
      // spare strings and a dagger at the belt
      H.mat('leather', '#3a2a1c').box(0.2, -0.17, 0.13, 0.035, 0.17, 0.03, { ry: 0.9 });
      H.mat('iron', '#c8ccd2').rod(V(0.19, 0.0, 0.14), V(0.185, 0.07, 0.145), 0.012, 0.012, { seg: 5 });
      break;
    case 'crossbowman':
      // a case of bolts at the hip, and the hook for spanning the bow
      H.mat('leather', '#5a3c22').box(-0.2, -0.22, -0.12, 0.09, 0.24, 0.06, { ry: -1.0 });
      for (let i = 0; i < 4; i++) H.mat('fabric', i % 2 ? '#c03a2c' : '#f2ecd8').box(-0.19 - (i % 2) * 0.022, 0.02, -0.105 - (i >> 1) * 0.026, 0.008, 0.07, 0.022, { ry: -1.0 });
      H.mat('iron', '#8a8d92').rod(V(0.08, 0.02, 0.2), V(0.08, -0.1, 0.215), 0.007, 0.007, { seg: 5 });
      H.add(new THREE.TorusGeometry(0.022, 0.006, 5, 7, 3.4), { x: 0.08, y: -0.12, z: 0.215, rz: 3.0 });
      break;
    case 'swordsman': case 'knight':
      // the scabbard at the hip
      if (L.mount) {
        // in the saddle it is slung back along the horse's flank, clear of the thigh
        const a = V(0.262, 0.05, -0.02), b = V(0.5, -0.3, -0.43), at = (k) => a.clone().lerp(b, k);
        H.mat('leather', '#2e221a').beam(a, b, 0.04, 0.06);
        H.mat('iron', '#d2ae4a').beam(at(-0.02), at(0.09), 0.048, 0.066);
        H.beam(at(0.9), at(1.02), 0.046, 0.064);
      } else {
        H.mat('leather', '#2e221a').box(0.255, -0.52, -0.05, 0.04, 0.6, 0.06, { rx: 0.28 });
        H.mat('iron', '#d2ae4a').box(0.255, 0.03, 0.03, 0.048, 0.05, 0.066, { rx: 0.28 });
        H.box(0.255, -0.5, -0.19, 0.046, 0.07, 0.064, { rx: 0.28 });
      }
      if (kind === 'knight') { // and a cloak in the house colour
        const K = (P.cape = mk(13));
        K.mat('fabric', shade(C.tabard, 0.72)); cloak(K, 0.02, 0.53, 0.2, 0.36, 0.74, 0.85, 0.78);
        K.mat('iron', '#d2ae4a'); cloak(K, 0.02, 0.53, 0.2, 0.36, 0.74, 0.85, 0.78, 5, 0.93, 0.004); // a gilt hem
        for (const sx of [-1, 1]) F.stud(sx * 0.145, 0.487, 0.022, '#d2ae4a', 0.028);
      }
      break;
    case 'scout':
      // a short riding cape
      (P.cape = mk(13)).mat('fabric', shade(C.tunic, 0.6)); cloak(P.cape, 0.16, 0.53, 0.2, 0.3, 0.74, 0.85, 0.8, 4);
      T.mat('fabric', shade(C.tunic, 0.6)).torus(0, 0.545, -0.008, 0.118, 0.03, { rx: HP, sy: 0.7, seg: 12 });
      dab(T.mat('iron', '#d2ae4a'), 0.0, 0.535, 0.108, 0.018, { sz: 0.5 });
      break;
    case 'innkeeper':
      F.drape(0.145, 0.27, 0.35, 0.08, '#f4efe2', { off: 0.0215 }); // the towel over the shoulder (the waistcoat is laid by fitBody)
      if (!LOW) F.put(T, 'fabric', F.T.patch(2, 1, (u, v, q) => { q.x = 0.104 + u * 0.082; q.y = 0.3 - v * 0.016; }, (o) => { o.off = 0.027; o.c.set('#c03a2c'); }));
      // the cellar keys
      H.mat('iron', '#d8b450').torus(0.215, -0.06, 0.125, 0.034, 0.005, { ry: 0.9, seg: 10 });
      for (let i = 0; i < 3; i++) { H.rod(V(0.2 + i * 0.012, -0.09, 0.135 - i * 0.012), V(0.195 + i * 0.018, -0.18 + i * 0.012, 0.14 - i * 0.016), 0.005, 0.005, { seg: 4 }); H.box(0.195 + i * 0.018, -0.2 + i * 0.012, 0.14 - i * 0.016, 0.02, 0.022, 0.006, { ry: 0.9 }); }
      break;
  }
}

function buildParts(kind, variant, pal, team) {
  const L = LOOK[kind], C = team ? teamCloth(pal.cloth[kind], team, L) : pal.cloth[kind];
  const skin = SKIN[variant % SKIN.length], hairC = HAIR[(variant * 3 + kind.length) % HAIR.length];
  const trim = shade(C.tunic, 0.62), light = shade(C.tunic, 1.25);
  const guard = L.torso === 'tabard', mail = L.armor === 2, hide = L.armor === 1, soldier = !!L.march;
  const bare = L.hat === 'none' || (!soldier && variant === 3); // one build in four goes bare-headed
  const rolled = !!L.rolled;
  const apronC = C.apron || '#74502e', emblem = C.tabard || C.tunic;
  const apronKey = L.apron === 'cloth' ? 'fabric' : 'leather'; // linen aprons for the food trades, hide for the rest
  const P = {}, far = LOW === 2; // (far: the distant model, which goes without what is marked `!far` below)
  let g;

  // --- pelvis, belt and the skirt of the tunic
  g = P.hips = mk(1);
  g.mat('fabric', C.hose).sphere(0, -0.03, 0, 0.19, { sy: 0.7, sz: 0.84 });
  g.mat('fabric', C.tunic).lathe(0, 0, 0, [[0.212, 0.08], [0.23, -0.07], [0.25, -0.175], [0.257, -0.21]], { sz: 0.84, seg: 16 });
  g.mat('fabric', trim).lathe(0, 0, 0, [[0.254, -0.18], [0.263, -0.22]], { sz: 0.84, seg: 16 });
  g.mat('leather', '#3a2a1c').cyl(0, 0.02, 0, 0.222, 0.228, 0.062, { sz: 0.83, seg: 16 });
  if (!far) g.mat('iron', '#c8a850').box(0, 0.022, 0.186, 0.06, 0.058, 0.014);
  g.mat('leather', '#2a1d14').box(0, 0.034, 0.19, 0.032, 0.034, 0.012); // the buckle's frame
  g.mat('iron', '#c8a850').box(0.004, 0.047, 0.194, 0.04, 0.008, 0.008); // and its tongue
  if (!far) g.mat('leather', '#3a2a1c').box(0.05, -0.085, 0.192, 0.032, 0.11, 0.01, { rz: 0.14 }); // the belt's tail hangs down
  g.mat('iron', '#c8a850').box(0.058, -0.1, 0.193, 0.034, 0.022, 0.012, { rz: 0.14 });
  for (let i = 0; i < 9; i++) { const a = 0.75 + (i * (TAU - 1.5)) / 8, q = hipPt(a, 0.229, 0.05); dab(g, q.x, q.y, q.z, 0.0085, { seg: 5, rings: 4 }); } // studs
  // the skirt falls in folds, with a stitched pattern along the hem
  if (!guard && !far) {
    g.mat('fabric', shade(C.tunic, 0.9));
    for (let i = 0; i < 11; i++) { const a = 0.3 + (i * TAU) / 11 + (i % 3) * 0.07; g.rod(hipPt(a, 0.247, -0.2), hipPt(a, 0.214, 0.03), 0.024, 0.008, { seg: 5 }); }
    g.mat('fabric', blend(C.tunic, '#fff2c8', 0.7));
    for (let i = 0; i < 16; i++) { const q = hipPt((i * TAU) / 16, 0.2635, -0.2); g.box(q.x, q.y - 0.011, q.z, 0.017, 0.017, 0.006, { ry: (i * TAU) / 16, rz: 0.785 }); }
  }
  // belt pouch on the right
  g.mat('leather', '#7a5430').box(-0.15, -0.105, 0.165, 0.09, 0.11, 0.06, { ry: -0.5 });
  if (!far) g.mat('leather', '#5a3c22').box(-0.15, -0.035, 0.168, 0.096, 0.045, 0.066, { ry: -0.5 });
  dab(g.mat('iron', '#c8a850'), -0.167, -0.036, 0.198, 0.011); // its brass button
  if (!far) g.mat('leather', '#3a2a1c').box(-0.15, 0.0, 0.166, 0.03, 0.04, 0.07, { ry: -0.5 }); // belt loop
  if (L.belt === 'mallet') {
    // spare mallet hung from the belt
    g.mat('wood', '#b9a07a').rod(V(0.18, 0.03, 0.14), V(0.215, -0.25, 0.165), 0.014);
    g.mat('wood', '#8a7052').rod(V(0.135, 0.06, 0.175), V(0.225, 0.06, 0.105), 0.036, 0.036, { seg: 8 });
  }
  if (L.belt === 'chisel') g.mat('iron', '#8a8d92').rod(V(0.18, 0.07, 0.14), V(0.2, -0.13, 0.155), 0.011, 0.015, { seg: 6 });
  if (L.belt === 'knife') {
    g.mat('leather', '#4a3220').box(0.19, -0.2, 0.15, 0.04, 0.2, 0.05, { ry: 0.7 });
    g.mat('wood', '#3a2a1c').rod(V(0.19, 0.0, 0.15), V(0.19, 0.1, 0.155), 0.014);
  }
  if (L.belt === 'satchel') {
    // seed satchel
    g.mat('fabric', '#d6c8a0').sphere(0.19, -0.1, -0.11, 0.115, { sx: 0.8, sy: 0.95, sz: 0.7 });
    g.mat('fabric', '#b8a880').box(0.19, -0.05, -0.115, 0.16, 0.05, 0.15);
  }
  if (L.apron) panel(g.mat(apronKey, apronC), -0.36, 0.04, 0.222, 0.276, 0.86, 0.66, false);
  if (hide) for (let i = 0; i < 12; i++) { // the jerkin's skirt: overlapping leather tabs, each with a stud
    const a = (i * TAU) / 12, q = hipPt(a, 0.252 + (i % 2) * 0.008, -0.165 - (i % 2) * 0.02);
    g.mat('leather', i % 2 ? '#6e4a2c' : '#85582f').box(q.x, q.y, q.z, 0.125, 0.2 + (i % 2) * 0.02, 0.014, { ry: a });
    const k = hipPt(a, 0.268, -0.115); dab(g.mat('iron', '#c8ccd2'), k.x, k.y, k.z, 0.012, { seg: 5, rings: 4 });
  }
  if (mail) g.mat('iron', '#8f959c').lathe(0, 0, 0, guard ? [[0.22, 0.02], [0.248, -0.2], [0.256, -0.3]] : [[0.236, 0.02], [0.262, -0.15], [0.268, -0.2]], { sz: 0.84, seg: 16 }); // mail skirt
  if (mail) { g.mat('iron', '#7c828a'); for (const y of guard ? [-0.24, -0.29] : [-0.08, -0.14, -0.19]) g.torus(0, y, 0, guard ? 0.254 : 0.266 + (-0.08 - y) * 0.06, 0.005, { rx: HP, sy: 0.84, seg: 16 }); } // rows of rings
  if (guard) {
    for (const back of [false, true]) {
      panel(g.mat('fabric', C.tabard), -0.4, 0.04, 0.222, 0.282, 0.86, 0.62, back);
      panel(g.mat('iron', '#d2ae4a'), -0.4, -0.36, 0.279, 0.284, 0.86, 0.62, back);
    }
    tabEdge(g.mat('iron', '#d2ae4a'), 0.04, -0.36, 0.2245, 0.279, 0.86, 0.62);
    // the sword belt cinches the tabard
    g.mat('leather', '#3a2a1c').cyl(0, -0.005, 0, 0.238, 0.24, 0.052, { sz: 0.86, seg: 16 });
    g.mat('iron', '#d2ae4a').box(0, -0.008, 0.205, 0.06, 0.058, 0.014);
    g.mat('leather', '#2a1d14').box(0, 0.004, 0.209, 0.032, 0.034, 0.012);
  }
  if (L.belt === 'sword') {
    // sword at the left hip
    g.mat('leather', '#2e221a').box(0.245, -0.52, -0.05, 0.04, 0.6, 0.06, { rx: 0.28 });
    g.mat('iron', '#b8bcc2').box(0.245, 0.085, 0.045, 0.15, 0.024, 0.024);
    g.mat('leather', '#4a3020').rod(V(0.245, 0.1, 0.05), V(0.245, 0.22, 0.085), 0.016);
    g.mat('iron', '#d2ae4a').sphere(0.245, 0.235, 0.09, 0.026);
  }

  // the hat is its own part, so it can bob and settle a beat behind the head
  g = P.hat = mk(11);
  if (!bare) switch (L.hat) {
    case 'hood':
      g.mat('fabric', C.hood || C.tunic).sphere(0, 0.135, -0.004, 0.131, { t0: 0, t1: 1.8, rx: -0.55, sx: 0.92, sy: 1.08, seg: 14 });
      g.rod(V(0, 0.215, -0.1), V(0.02, 0.0, -0.2), 0.032, 0.012, { seg: 7 }); // liripipe
      if (L.feather) g.mat('fabric', '#f2ecd8').box(-0.1, 0.19, -0.02, 0.012, 0.17, 0.05, { rz: 0.35, rx: -0.3 });
      break;
    case 'straw':
      g.mat('thatch', '#e0cc8c').lathe(0, 0, 0, [[0.255, 0.18], [0.24, 0.198], [0.125, 0.215], [0.108, 0.216], [0.1, 0.29], [0.062, 0.312], [0.001, 0.316]], { seg: 18 });
      g.mat('fabric', L.band || '#2f5fa8').torus(0, 0.224, 0, 0.109, 0.013, { rx: HP });
      break;
    case 'cap':
      g.mat('fabric', C.hat || shade(C.tunic, 0.7)).sphere(0, 0.145, -0.004, 0.124, { t0: 0, t1: 1.45, rx: -0.25, sx: 0.92, sy: 1.1, seg: 14 });
      g.torus(0, 0.16, -0.008, 0.117, 0.018, { rx: HP - 0.25 });
      if (L.feather) g.mat('fabric', '#f2ecd8').box(-0.085, 0.2, -0.035, 0.012, 0.17, 0.05, { rz: 0.35, rx: -0.3 }); // feather
      break;
    case 'coif':
      g.mat('fabric', C.hat || '#dcd4be').sphere(0, 0.137, -0.004, 0.126, { t0: 0, t1: 1.6, rx: -0.45, sx: 0.92, sy: 1.08, seg: 14 });
      break;
    case 'toque':
      // the baker's tall soft cap
      g.mat('fabric', '#f4efe2').cyl(0, 0.175, -0.005, 0.105, 0.104, 0.06, { seg: 14 });
      g.sphere(0, 0.3, -0.01, 0.135, { sy: 0.78, seg: 14 });
      break;
    case 'bandana':
      g.mat('fabric', C.hat || '#b8382c').sphere(0, 0.14, -0.004, 0.125, { t0: 0, t1: 1.5, rx: -0.35, sx: 0.92, sy: 1.06, seg: 14 });
      g.sphere(0.01, 0.12, -0.125, 0.03, { sy: 0.8 }); // the knot
      g.box(0.03, 0.04, -0.13, 0.03, 0.09, 0.012, { rz: 0.3 });
      break;
    case 'leathercap':
      g.mat('leather', C.hat || '#6a4a30').sphere(0, 0.14, -0.004, 0.127, { t0: 0, t1: 1.6, rx: -0.4, sx: 0.92, sy: 1.08, seg: 14 });
      g.mat('iron', '#8a8d92').torus(0, 0.185, -0.004, 0.118, 0.012, { rx: HP - 0.1, sx: 0.92, seg: 16 });
      for (const sx of [-1, 1]) g.mat('leather', C.hat || '#6a4a30').box(sx * 0.098, 0.06, 0.0, 0.02, 0.11, 0.07); // ear flaps
      g.mat('leather', shade(C.hat || '#6a4a30', 0.62)); // stitched seams over the crown
      for (const ry of [0, HP]) g.add(new THREE.TorusGeometry(0.13, 0.006, 4, 10, Math.PI), { x: 0, y: 0.143, z: -0.004, ry, sx: ry ? 1 : 0.92, sy: 1.08 });
      dab(g.mat('iron', '#c8ccd2'), 0, 0.276, -0.004, 0.016);
      if (soldier) chinStrap(g);
      if (L.lamp) { g.mat('iron', '#6a6c70').box(0, 0.21, 0.11, 0.035, 0.05, 0.03); g.mat('glow', '#ffffff').box(0, 0.262, 0.112, 0.016, 0.03, 0.016); }
      break;
    case 'kettle':
      g.mat('iron', '#7f858c').sphere(0, 0.137, -0.006, 0.127, { t0: 0, t1: 1.95, rx: -0.7, sx: 0.92, sy: 1.08, seg: 14 }); // mail coif
      g.mat('iron', '#aeb4bc').lathe(0, 0, 0, [[0.238, 0.176], [0.15, 0.205], [0.125, 0.26], [0.075, 0.298], [0.001, 0.31]], { seg: 18 }); // kettle helm
      g.mat('iron', '#d2ae4a').torus(0, 0.207, 0, 0.15, 0.008, { rx: HP, seg: 18 });
      for (let i = 0; i < 8; i++) dab(g.mat('iron', '#e4e8ec'), Math.sin(i * 0.785) * 0.14, 0.222, Math.cos(i * 0.785) * 0.14, 0.01, { seg: 5, rings: 4 }); // rivets
      g.mat('iron', '#c8ccd2').box(0, 0.22, 0, 0.012, 0.088, 0.17); // a raised comb
      chinStrap(g);
      break;
    case 'nasal':
      // conical helm with a nose guard, over a mail coif
      g.mat('iron', '#7f858c').sphere(0, 0.137, -0.006, 0.127, { t0: 0, t1: 1.95, rx: -0.7, sx: 0.92, sy: 1.08, seg: 14 });
      g.mat('iron', '#b8bec6').lathe(0, 0, 0, [[0.118, 0.165], [0.116, 0.22], [0.092, 0.29], [0.05, 0.345], [0.001, 0.37]], { sx: 0.95, sz: 1.06, seg: 16 });
      g.mat('iron', '#d2ae4a').torus(0, 0.168, 0, 0.118, 0.011, { rx: HP, sx: 0.95, sy: 1.06, seg: 18 });
      g.mat('iron', '#b8bec6').box(0, 0.105, 0.133, 0.022, 0.11, 0.012, { rx: 0.1 });
      for (const sx of [-1, 1]) { g.box(sx * 0.1, 0.055, 0.035, 0.012, 0.115, 0.075, { rx: -0.15 }); dab(g.mat('iron', '#d2ae4a'), sx * 0.108, 0.14, 0.04, 0.011, { seg: 5, rings: 4 }); g.mat('iron', '#b8bec6'); } // cheek plates
      for (let i = -2; i <= 2; i++) dab(g.mat('iron', '#e4e8ec'), Math.sin(i * 0.5) * 0.114, 0.168, Math.cos(i * 0.5) * 0.128, 0.009, { seg: 5, rings: 4 }); // rivets on the brow band
      for (const k of [-1, 1]) g.mat('iron', '#9aa0a8').rod(V(k * 0.03, 0.18, 0.118), V(k * 0.012, 0.36, 0.0), 0.006, 0.004, { seg: 4 }); // seams up the crown
      g.mat('fabric', emblem).sphere(0, 0.4, 0, 0.03, { sy: 1.7 }); // plume
      break;
    case 'sallet':
      // rounded helm swept down at the back, with an eye slit
      g.mat('iron', '#7f858c').sphere(0, 0.137, -0.006, 0.127, { t0: 0, t1: 1.95, rx: -0.7, sx: 0.92, sy: 1.08, seg: 14 });
      g.mat('iron', '#b0b6be').sphere(0, 0.15, -0.012, 0.136, { t0: 0, t1: 1.62, rx: -0.3, sx: 0.94, sy: 1.02, sz: 1.14, seg: 16 });
      g.box(0, 0.07, -0.13, 0.16, 0.07, 0.07, { rx: 0.5 });
      g.mat('iron', '#d2ae4a').box(0, 0.168, 0.0, 0.012, 0.02, 0.3);
      g.mat('iron', '#d2ae4a').torus(0, 0.143, -0.012, 0.1365, 0.007, { rx: HP - 0.3, sx: 0.94, sy: 1.14, seg: 16 }); // its gilt rim, open over the face
      for (let i = -2; i <= 2; i++) dab(g.mat('iron', '#e4e8ec'), Math.sin(i * 0.42) * 0.127, 0.196 - Math.abs(i) * 0.006, -0.012 + Math.cos(i * 0.42) * 0.153, 0.008, { seg: 5, rings: 4 }); // rivets over the brow
      if (L.plume) for (let i = 0; i < 5; i++) g.mat('fabric', emblem).sphere(0, 0.3 + Math.sin(i * 0.7) * 0.07, 0.02 - i * 0.055, 0.05 - i * 0.004, { sx: 0.6 }); // a plume in the house colour
      break;
  }

  // --- legs (origin at the knee / ankle): cuffed boots. (The chest, head, arms and thighs are made by fitBody.)
  g = P.shin = mk(7);
  g.mat('fabric', C.hose).lathe(0, 0, 0, [[0.068, -0.2], [0.083, -0.1], [0.074, 0.0]], { seg: 10, sz: 1.08 });
  g.mat('leather', '#4a3424').lathe(0, 0, 0, [[0.06, -0.385], [0.063, -0.3], [0.076, -0.17]], { seg: 10 });
  g.mat('leather', '#6e4e30').torus(0, -0.172, 0, 0.074, 0.014, { rx: HP, seg: 10 });
  if (!far) g.mat('leather', '#8a6238').lathe(0, 0, 0, [[0.076, -0.215], [0.087, -0.185], [0.081, -0.16]], { seg: 10 }); // the boot top folded down
  if (!mail) {
    g.mat('leather', '#6e4e30').torus(0, -0.035, 0, 0.0775, 0.006, { rx: HP, seg: 10, sy: 1.08 }); // garter below the knee
    g.mat('fabric', '#d8c8a0');
    for (let i = 0; i < 3; i++) for (const k of [-1, 1]) g.box(0, -0.25 - i * 0.034, 0.0655 - i * 0.002, 0.042, 0.006, 0.006, { rz: k * 0.45 }); // laces
  }
  g.torus(0, -0.3, 0, 0.064, 0.009, { rx: HP, seg: 10 }); // ankle strap
  g.mat('iron', '#c8a850').box(0, -0.308, 0.06, 0.022, 0.02, 0.01);
  if (!far) g.mat('leather', '#6e4e30').sphere(0, -SHIN, 0, 0.058);
  if (mail) {
    g.mat('iron', '#aeb4bc').lathe(0, 0, 0, [[0.066, -0.36], [0.07, -0.3], [0.086, -0.17], [0.082, -0.04]], { seg: 10 }); // greave
    if (!far) g.sphere(0, 0.0, 0.03, 0.068, { sz: 0.8 }); // knee cop
    for (const k of [-1, 1]) dab(g, k * 0.066, 0.0, 0.01, 0.03, { sx: 0.35 }); // its wings
    dab(g.mat('iron', '#d2ae4a'), 0, 0.0, 0.086, 0.012);
    g.mat('iron', '#c8ccd2').box(0, -0.35, 0.074, 0.012, 0.3, 0.012, { rx: -0.05 }); // the ridge down the greave
    g.mat('iron', '#d2ae4a').torus(0, -0.045, 0, 0.083, 0.006, { rx: HP, seg: 10 });
  }
  g = P.foot = mk(10);
  g.mat('leather', '#4a3424').sphere(0, -0.032, 0.065, 0.064, { sx: 0.95, sy: 0.72, sz: 2.05 });
  if (!far) {
    g.mat('leather', '#33261c').sphere(0, -0.066, 0.064, 0.062, { sx: 0.98, sy: 0.24, sz: 2.2 });
    g.box(0, -0.081, -0.035, 0.1, 0.026, 0.066); // heel
    g.mat('leather', '#3d2b1e').sphere(0, -0.03, 0.148, 0.05, { sy: 0.68, seg: 10, rings: 6 }); // toe cap
    g.mat('leather', '#6e4e30').box(0, -0.012, 0.062, 0.122, 0.03, 0.03); // strap over the instep
    dab(g.mat('iron', '#c8a850'), 0, 0.02, 0.062, 0.011);
  }
  if (mail && !far) { // plated over the toes
    g.mat('iron', '#aeb4bc').sphere(0, -0.022, 0.112, 0.066, { sy: 0.72, sz: 1.5, seg: 10, rings: 6 });
    g.mat('iron', '#8f959c'); for (const z of [0.07, 0.12, 0.165]) g.torus(0, -0.028, z, 0.062 - (z - 0.07) * 0.2, 0.005, { sy: 0.74, seg: 9 });
  }

  const F = fitBody(P, { mk, low: LOW, alb: ALB, C, L, kind, kindIndex: VILLAGER_KINDS.indexOf(kind), variant, skin, hairC, bare, apronC, apronKey, dab, shade, blend, FORE });
  kit(kind, P, { C, L, bare, apronC, F });

  // --- what they hold (origin in the right fist; handles run along +z, the spear along +y)
  g = P.tool = mk(8, true);
  const WOODH = '#b9a07a', STEEL = '#c8ccd2', DARK = '#8a8d92';
  const hand = (g, tool) => {
  switch (tool) {
    case 'axe':
      g.mat('wood', WOODH).rod(V(0, 0, -0.18), V(0, 0, 0.68), 0.02, 0.017);
      g.mat('iron', DARK).box(0, -0.24, 0.6, 0.036, 0.27, 0.13);
      g.mat('iron', STEEL).box(0, -0.27, 0.66, 0.014, 0.25, 0.035);
      break;
    case 'mallet':
      g.mat('wood', WOODH).rod(V(0, 0, -0.1), V(0, 0, 0.4), 0.019);
      g.mat('wood', '#8a7052').rod(V(0, -0.12, 0.38), V(0, 0.12, 0.38), 0.062, 0.062, { seg: 10 });
      for (const yy of [-0.1, 0.1]) g.mat('iron', '#6a6c70').torus(0, yy, 0.38, 0.063, 0.007, { rx: HP, seg: 10 });
      break;
    case 'shovel':
      g.mat('wood', WOODH).rod(V(0, 0, -0.42), V(0, 0, 0.62), 0.019);
      g.rod(V(-0.06, 0, -0.42), V(0.06, 0, -0.42), 0.017);
      g.mat('iron', DARK).box(0, -0.012, 0.6, 0.19, 0.024, 0.27);
      g.mat('iron', STEEL).box(0, -0.008, 0.86, 0.17, 0.012, 0.03);
      break;
    case 'hammer': // the smith's: a short haft and a heavy iron head
      g.mat('wood', WOODH).rod(V(0, 0, -0.08), V(0, 0, 0.36), 0.019);
      g.mat('iron', '#5e6166').box(0, -0.11, 0.35, 0.075, 0.2, 0.085);
      break;
    case 'pick':
      g.mat('wood', WOODH).rod(V(0, 0, -0.16), V(0, 0, 0.66), 0.02);
      g.mat('iron', '#7d8086').beam(V(0, -0.33, 0.6), V(0, 0.0, 0.65), 0.034, 0.04);
      g.beam(V(0, 0.0, 0.65), V(0, 0.33, 0.6), 0.034, 0.04);
      break;
    case 'scythe':
      // long snath, blade sweeping out to the left
      g.mat('wood', WOODH).rod(V(0, 0, -0.35), V(0, 0, 0.95), 0.018);
      g.rod(V(0, 0, 0.3), V(0.0, 0.13, 0.3), 0.014);
      g.mat('iron', '#b8bcc2').box(0.26, -0.008, 0.95, 0.56, 0.014, 0.07, { ry: 0.25 });
      break;
    case 'saw':
      // bow saw
      g.mat('wood', WOODH).rod(V(0, -0.02, 0.0), V(0, 0.12, 0.0), 0.016);
      g.rod(V(0, 0.12, 0.0), V(0, 0.12, 0.7), 0.015);
      g.rod(V(0, 0.12, 0.7), V(0, -0.08, 0.7), 0.015);
      g.mat('iron', '#b8bcc2').box(0, -0.085, 0.35, 0.006, 0.045, 0.72);
      break;
    case 'scoop': // the miller's wooden grain shovel
      g.mat('wood', WOODH).rod(V(0, 0, -0.2), V(0, 0, 0.55), 0.018);
      g.mat('wood', '#d8c49a').box(0, -0.02, 0.55, 0.2, 0.03, 0.26);
      g.mat('fabric', '#f4efe2').box(0, 0.012, 0.6, 0.16, 0.03, 0.2); // a heap of flour
      break;
    case 'peel': // the baker's long oven paddle, carried upright with a loaf on it
      g.mat('wood', WOODH).rod(V(0, -0.6, 0.03), V(0, 0.95, 0.03), 0.016);
      g.mat('wood', '#d8c49a').box(0, 0.95, 0.03, 0.22, 0.3, 0.022);
      g.mat('leather', '#c68a3c').sphere(0, 1.12, 0.07, 0.085, { sz: 0.5, sy: 1.15 });
      break;
    case 'crook': // the swineherd's staff
      g.mat('wood', '#8a6a48').rod(V(0, -0.84, 0.04), V(0, 0.92, 0.04), 0.018, 0.015);
      g.torus(0.05, 0.92, 0.04, 0.05, 0.014, { seg: 10 });
      break;
    case 'cleaver':
      g.mat('wood', '#5a3c22').rod(V(0, 0, -0.05), V(0, 0, 0.13), 0.02);
      g.mat('iron', STEEL).box(0, -0.2, 0.26, 0.012, 0.22, 0.26);
      break;
    case 'basket': // the vintner's grape basket, hung from the hand
      g.mat('thatch', '#b89a5c').lathe(0, -0.36, 0.02, [[0.001, 0], [0.11, 0.01], [0.15, 0.2], [0.155, 0.24]], { seg: 12 });
      g.mat('rope', '#8a7248').torus(0, -0.12, 0.02, 0.13, 0.012, { ry: HP, seg: 12 });
      for (let i = 0; i < 9; i++) g.mat('leather', i % 3 ? '#6a2e7a' : '#8a3e9a').sphere((g.rng() - 0.5) * 0.18, -0.13 + g.rng() * 0.04, 0.02 + (g.rng() - 0.5) * 0.18, 0.038);
      break;
    case 'rod': // fishing rod with its line and a float
      g.mat('wood', '#a8905c').rod(V(0, 0, -0.25), V(0, 0.1, 1.7), 0.014, 0.005, { seg: 6 });
      g.mat('rope', '#e8e2d0').rod(V(0, 0.1, 1.7), V(0, -0.55, 1.72), 0.003, 0.003, { seg: 4 });
      g.mat('fabric', '#d8382c').sphere(0, -0.56, 1.72, 0.03);
      break;
    case 'tongs':
      for (const sx of [-1, 1]) g.mat('iron', '#4e5156').beam(V(sx * 0.03, 0, -0.1), V(-sx * 0.022, 0, 0.62), 0.016, 0.016);
      g.mat('glow', '#ffffff').box(0, -0.03, 0.6, 0.07, 0.06, 0.1); // a billet, red from the fire
      break;
    case 'knife': // the tanner's two-handled scraper
      g.mat('iron', STEEL).box(0, -0.025, 0.12, 0.3, 0.05, 0.012);
      for (const sx of [-1, 1]) g.mat('wood', '#5a3c22').rod(V(sx * 0.16, 0, 0.06), V(sx * 0.16, 0, 0.18), 0.018);
      break;
    case 'fork': // pitchfork
      g.mat('wood', WOODH).rod(V(0, -0.84, 0.04), V(0, 0.9, 0.04), 0.017);
      g.mat('iron', DARK).box(0, 0.9, 0.04, 0.16, 0.02, 0.02);
      for (const k of [-1, 0, 1]) g.rod(V(k * 0.07, 0.9, 0.04), V(k * 0.075, 1.2, 0.07), 0.008, 0.004, { seg: 5 });
      break;
    case 'mug': // a foaming tankard
      g.mat('wood', '#8a6a48').cyl(0, -0.1, 0.07, 0.06, 0.066, 0.17, { seg: 10 });
      for (const yy of [-0.08, 0.04]) g.mat('iron', DARK).torus(0, yy, 0.07, 0.065, 0.007, { rx: HP, seg: 10 });
      g.mat('fabric', '#fbf6ea').sphere(0, 0.08, 0.07, 0.058, { sy: 0.5 });
      break;
    case 'spear':
      g.mat('wood', '#a89070').rod(V(0, -0.84, 0.05), V(0, 1.3, 0.05), 0.017);
      g.mat('iron', STEEL).cone(0, 1.3, 0.05, 0.036, 0.24, { seg: 4, sz: 0.4 });
      g.mat('iron', DARK).box(0, 1.27, 0.05, 0.12, 0.02, 0.02);
      g.mat('fabric', emblem).sphere(0, 1.2, 0.05, 0.038, { sy: 1.9 }); // tassel
      break;
    case 'pike':
      g.mat('wood', '#a89070').rod(V(0, -0.84, 0.05), V(0, 2.25, 0.05), 0.018, 0.015);
      g.mat('iron', STEEL).cone(0, 2.25, 0.05, 0.03, 0.3, { seg: 4, sz: 0.4 });
      g.mat('iron', DARK).cyl(0, 2.17, 0.05, 0.022, 0.024, 0.09, { seg: 6 });
      g.mat('fabric', emblem).box(0.09, 1.95, 0.05, 0.18, 0.13, 0.006); // pennon
      break;
    case 'battleaxe': // held upright: a bearded blade on a stout haft
      g.mat('wood', '#8a6a48').rod(V(0, -0.2, 0.03), V(0, 0.62, 0.03), 0.02);
      g.mat('iron', DARK).box(0, 0.42, 0.11, 0.034, 0.2, 0.14);
      g.mat('iron', STEEL).box(0, 0.36, 0.19, 0.014, 0.32, 0.05);
      g.mat('iron', DARK).cone(0, 0.62, 0.03, 0.02, 0.07, { seg: 5 });
      break;
    case 'sword':
      g.mat('leather', '#4a3020').rod(V(0, -0.1, 0.03), V(0, 0.07, 0.03), 0.018);
      g.mat('iron', '#d2ae4a').sphere(0, -0.125, 0.03, 0.03);
      g.box(0, 0.07, 0.03, 0.024, 0.026, 0.2);
      g.mat('iron', STEEL).box(0, 0.095, 0.03, 0.014, 0.74, 0.052);
      g.cone(0, 0.835, 0.03, 0.026, 0.08, { seg: 4, sx: 0.28 });
      g.mat('iron', '#9da2a8').box(0, 0.12, 0.03, 0.017, 0.6, 0.016); // fuller
      break;
    case 'bow': {
      // a longbow held upright by the grip, string towards the archer
      const R = 0.95, n = 10;
      g.mat('wood', '#9a7448');
      for (let i = 0; i < n; i++) {
        const a0 = -0.62 + (1.24 * i) / n, a1 = -0.62 + (1.24 * (i + 1)) / n, th = 0.016 - Math.abs(i + 0.5 - n / 2) * 0.0016;
        g.rod(V(0, Math.sin(a0) * R, Math.cos(a0) * R - R + 0.07), V(0, Math.sin(a1) * R, Math.cos(a1) * R - R + 0.07), th, th, { seg: 6 });
      }
      g.mat('leather', '#4a3020').cyl(0, -0.06, 0.07, 0.02, 0.02, 0.12, { seg: 8 });
      g.mat('rope', '#efe9d6').rod(V(0, -Math.sin(0.62) * R, Math.cos(0.62) * R - R + 0.07), V(0, Math.sin(0.62) * R, Math.cos(0.62) * R - R + 0.07), 0.003, 0.003, { seg: 4 });
      break;
    }
    case 'crossbow':
      g.mat('wood', '#7a5a3a').box(0, -0.03, 0.2, 0.05, 0.06, 0.74);
      g.mat('iron', DARK).box(0, 0.0, 0.52, 0.66, 0.03, 0.035);
      for (const sx of [-1, 1]) g.mat('rope', '#efe9d6').rod(V(sx * 0.33, 0.015, 0.52), V(0, 0.035, 0.22), 0.003, 0.003, { seg: 4 });
      g.mat('iron', DARK).torus(0, -0.01, 0.6, 0.04, 0.008, { rx: HP, seg: 8 }); // stirrup
      g.mat('wood', '#d8c49a').rod(V(0, 0.045, 0.2), V(0, 0.045, 0.6), 0.008, 0.005, { seg: 5 }); // bolt
      break;
  }
  };
  hand(g, L.tool);
  if (L.alt) hand((P.alt = mk(9)), L.alt);
  if (L.shield) {
    // strapped to the left forearm, face outwards
    g = P.shield = mk(9, true);
    g.push({ x: 0.1, y: -0.14, z: 0, rz: -HP });
    if (L.shield === 'heater') {
      // flat-topped iron-bound shield with the settlement's cross
      g.mat('iron', '#9aa0a8').box(0, -0.012, 0.06, 0.52, 0.03, 0.4);
      g.cyl(0, -0.012, -0.14, 0.26, 0.26, 0.03, { seg: 3, sx: 1, sz: 1.5, ry: Math.PI });
      g.mat('fabric', emblem).box(0, 0.02, 0.06, 0.45, 0.004, 0.34);
      g.mat('iron', '#d2ae4a').box(0, 0.024, 0.02, 0.07, 0.004, 0.5);
      g.box(0, 0.024, 0.1, 0.4, 0.004, 0.07);
      g.box(0, 0.022, 0.245, 0.5, 0.006, 0.026); // gilt border
      for (const k of [-1, 1]) g.box(k * 0.247, 0.022, 0.06, 0.026, 0.006, 0.39);
      for (const [x, z] of [[-0.22, 0.22], [0.22, 0.22], [-0.22, -0.08], [0.22, -0.08], [0, -0.42]]) dab(g.mat('iron', '#e4e8ec'), x, 0.028, z, 0.016, { sy: 0.6 });
      for (const z of [-0.02, 0.14]) g.mat('leather', '#3a2a1c').box(0, -0.03, z, 0.3, 0.016, 0.04); // arm straps behind
    } else {
      g.mat('planks', '#8a6a4a').cyl(0, -0.012, 0, 0.35, 0.35, 0.028, { seg: 22 });
      g.mat('fabric', emblem).cyl(0, 0.017, 0, 0.32, 0.32, 0.004, { seg: 22 });
      g.mat('iron', '#d2ae4a').box(0, 0.02, 0, 0.6, 0.006, 0.07);
      g.box(0, 0.02, 0, 0.07, 0.006, 0.6);
      g.mat('iron', '#aeb4bc').torus(0, 0.008, 0, 0.35, 0.016, { rx: HP, seg: 26 });
      g.sphere(0, 0.022, 0, 0.078, { sy: 0.62 });
      g.mat('iron', '#d2ae4a').torus(0, 0.024, 0, 0.082, 0.008, { rx: HP, seg: 12 });
      for (let i = 0; i < 10; i++) dab(g.mat('iron', '#e4e8ec'), Math.sin(i * 0.628) * 0.35, 0.02, Math.cos(i * 0.628) * 0.35, 0.017, { sy: 0.7 }); // rim rivets
      for (const k of [-1, 1]) g.mat('planks', '#5e4630').box(k * 0.17, 0.0185, 0, 0.007, 0.004, 0.52); // the joints between its boards
      g.mat('leather', '#3a2a1c').box(0, -0.03, 0, 0.3, 0.016, 0.04);
    }
    g.pop();
  }
  const out = {};
  for (const k of Object.keys(P)) out[k] = P[k].build();
  for (const k of ['upperArm', 'foreArm', 'pad']) if (out[k]) out[k + 'R'] = mirrorParts(out[k]); // modelled as the left arm
  if (L.mount) out.horse = horseParts(L, C, variant);
  return out;
}

const partCache = new Map();
const goodsCache = new Map();
const skinCache = new Map();

// A whole figure drawn in a few strokes instead of one per body part: every part's geometry goes into
// one mesh per material, each vertex tied to the joint its part hangs from. `pieces` lists the parts in
// the order their joints were made, which is the same for every figure of one kind.
function skinParts(pieces, which) {
  const by = new Map();
  pieces.forEach((pc, bone) => { for (const part of pc[which] || []) { let l = by.get(part.key); if (!l) by.set(part.key, (l = [])); l.push({ g: part.geometry, bone, weigh: pc.weigh }); } });
  // a part with `weigh` shares its vertices out between its own joint and others: weigh(x, y, z, put) calls put(joint, share)
  const jb = [], jw = [];
  const put = (b, w) => { if (w > 0.004) { jb.push(b); jw.push(w); } };
  const out = [];
  for (const [key, list] of by) {
    let n = 0;
    for (const e of list) n += e.g.attributes.position.count;
    const geo = new THREE.BufferGeometry(), first = list[0].g.attributes;
    for (const name of Object.keys(first)) {
      if (!list.every((e) => e.g.attributes[name])) continue;
      if (name === 'uv' && key === 'figure') continue; // (drawn in plain colour: and corners that differ only in where a picture would lie can then be one)
      const a0 = first[name], arr = new a0.array.constructor(n * a0.itemSize);
      let at = 0;
      for (const e of list) { arr.set(e.g.attributes[name].array, at); at += e.g.attributes[name].array.length; }
      geo.setAttribute(name, new THREE.BufferAttribute(arr, a0.itemSize, a0.normalized));
    }
    const idx = new Uint8Array(n * 4), wt = new Uint8Array(n * 4);
    let v = 0;
    for (const e of list) {
      const pos = e.g.attributes.position;
      for (let i = 0, c = pos.count; i < c; i++, v++) {
        if (!e.weigh) { idx[v * 4] = e.bone; wt[v * 4] = 255; continue; }
        jb.length = jw.length = 0;
        e.weigh(pos.getX(i), pos.getY(i), pos.getZ(i), put);
        if (!jb.length) { idx[v * 4] = e.bone; wt[v * 4] = 255; continue; }
        const order = jb.map((_, k) => k).sort((a, b) => jw[b] - jw[a]).slice(0, 4);
        let sum = 0, left = 255;
        for (const k of order) sum += jw[k];
        order.forEach((k, n) => { const q = n === order.length - 1 ? left : Math.min(left, Math.round((jw[k] / sum) * 255)); idx[v * 4 + n] = jb[k]; wt[v * 4 + n] = q; left -= q; });
      }
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4, true));
    out.push({ key, geometry: weld(geo) }); // (triangles that meet share their corners: far fewer for the card to place on the bones)
  }
  return out;
}

export function clearPeopleCache() {
  peopleEpoch++;
  for (const sk of skinCache.values()) for (const list of [sk.hi, sk.lo, sk.dist]) for (const part of list) part.geometry.dispose();
  skinCache.clear();
  // part lists can be nested one level (a rider's entry holds the horse's parts too)
  const drop = (x) => { if (Array.isArray(x)) for (const p of x) p.geometry?.dispose(); else for (const y of Object.values(x)) drop(y); };
  for (const c of [partCache, goodsCache]) for (const parts of c.values()) drop(parts);
  partCache.clear();
  goodsCache.clear();
}

// Every pose channel. Angles are joint rotations; `ik*` blend a hand towards a
// target point in spine space (`grip` = towards a point on the held tool instead).
const NEUTRAL = {
  hipY: HIP_Y, lift: 0, sq: 0, sway: 0, fwd: 0, hipsY: 0, hipsZ: 0,
  spineX: 0.03, spineY: 0, spineZ: 0, headX: 0, headY: 0, headZ: 0,
  shLx: 0.04, shLy: 0, shLz: 0.13, elL: -0.28, shRx: 0.04, shRy: 0, shRz: -0.13, elR: -0.28,
  hipLx: 0, hipLz: 0, knL: 0.04, anL: 0, hipRx: 0, hipRz: 0, knR: 0.04, anR: 0,
  toolX: 0, toolZ: 0, fallX: 0, fallZ: 0,
  ikL: 0, lx: 0.33, ly: -0.05, lz: 0.08, lpx: 1, lpy: -0.3, lpz: -0.3, grip: 0, gripZ: -0.13, gripY: 0,
  ikR: 0, rx: -0.33, ry: -0.05, rz: 0.08, rpx: -1, rpy: -0.3, rpz: -0.3,
};

// ---------------------------------------------------------------- horses ----
// Built in metres like the people, facing +z, hooves on the ground at y = 0.
const COATS = { bay: ['#7a4a2a', '#221812'], grey: ['#a69f94', '#55504a'], chestnut: ['#9c5c2e', '#c49a5c'], black: ['#3a2c24', '#15110e'] };
const COAT_ORDER = ['bay', 'grey', 'chestnut', 'black'];
const WITHERS = 1.12; // height of the middle of the barrel
const SADDLE = 0.8; // how far a seated rider's rig is lifted

function horseParts(L, C, variant) {
  const [coat, mane] = COATS[COAT_ORDER[(COAT_ORDER.indexOf(L.mount) + variant) % 4]];
  const H = {};
  fitHorse(H, { mk, low: LOW, alb: ALB, coat, mane, cloth: C.tabard || C.tunic, variant, trapper: !!L.trapper, dab, shade, blend });
  const out = {};
  for (const k of Object.keys(H)) out[k] = H[k].build();
  return out;
}

// ------------------------------------------------ figures made elsewhere ----
// Modelling a figure nobody has asked for before (its kind, its build, its colours) takes some tens of
// milliseconds: done between two frames it is seen as a stop, and a village's worth of them is seconds of a
// level's loading. So it can be done on another thread and handed over (figures.js): packFigure does the
// modelling there and wraps up what makeVillager keeps of it, unpackFigure puts that where makeVillager looks.
export const figureKey = (kind, variant, team) => `${kind}:${((variant % 4) + 4) % 4}:${team ? team.color : ''}`;
export const figureMade = (key) => skinCache.has(key);
export let peopleEpoch = 0; // goes up when everything made so far is thrown away (what was on order then is not wanted)
// How each material tints a far figure (it takes the look of a texture to work out, which only the page can do).
const albedoTables = new WeakMap();
export function figureAlbedo(mats) {
  let out = albedoTables.get(mats);
  if (!out) {
    out = {};
    for (const k of Object.keys(mats)) if (mats[k]?.isMaterial && mats[k].color) { const c = albedoOf(mats, k); out[k] = [c.r, c.g, c.b]; }
    albedoTables.set(mats, out);
  }
  return out;
}
function packGeometry(g, buffers) {
  const attrs = {};
  for (const [name, a] of Object.entries(g.attributes)) { attrs[name] = { array: a.array, itemSize: a.itemSize, normalized: a.normalized }; buffers.add(a.array.buffer); }
  if (g.index) buffers.add(g.index.array.buffer);
  return { attrs, index: g.index ? g.index.array : null, userData: g.userData };
}
function unpackGeometry(d) {
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(d.attrs)) g.setAttribute(name, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
  if (d.index) g.setIndex(new THREE.BufferAttribute(d.index, 1));
  g.userData = d.userData || {};
  return g;
}
// (a figure's table of parts: lists of parts, some under a name of their own, as a rider's horse is)
const eachPart = (x, f) => (Array.isArray(x) ? x.map(f) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, eachPart(v, f)])) : x);
// -> { data, transfer }: what to post, and the buffers that go with it rather than being copied
export function packFigure(kind, variant, pal, team, albedo) {
  const mats = {}, key = figureKey(kind, variant, team), buffers = new Set();
  for (const k of Object.keys(albedo)) mats[k] = { color: new THREE.Color(albedo[k][0], albedo[k][1], albedo[k][2]) };
  makeVillager(kind, variant, mats, pal, team);
  const P = partCache.get(key), sk = skinCache.get(key);
  const skin = (list) => list.map((part) => ({ key: part.key, geometry: packGeometry(part.geometry, buffers) }));
  const data = {
    parts: eachPart(P, (part) => ({ ...part, geometry: part.geometry ? packGeometry(part.geometry, buffers) : null })),
    hi: skin(sk.hi), lo: skin(sk.lo), dist: skin(sk.dist), box: [...sk.box.min.toArray(), ...sk.box.max.toArray()], sphere: [...sk.sphere.center.toArray(), sk.sphere.radius],
  };
  partCache.delete(key); skinCache.delete(key); // (its numbers go with the post: nothing is left here to keep)
  return { data, transfer: [...buffers] };
}
export function unpackFigure(key, data) {
  if (skinCache.has(key) || partCache.has(key)) return; // made here in the meantime
  partCache.set(key, eachPart(data.parts, (part) => {
    if (!part.geometry) return part;
    const g = unpackGeometry(part.geometry);
    g.computeBoundingBox(); g.computeBoundingSphere();
    return { ...part, geometry: g };
  }));
  const b = data.box, s = data.sphere;
  const box = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])), sphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]);
  const skin = (list) => list.map((part) => { const g = unpackGeometry(part.geometry); g.boundingBox = box; g.boundingSphere = sphere; return { key: part.key, geometry: g }; });
  skinCache.set(key, { hi: skin(data.hi), lo: skin(data.lo), dist: skin(data.dist), box, sphere });
}

// `team` (optional): { color, dark, trim } to dress a soldier in an army's colours.
export function makeVillager(kind, variant, mats, pal, team) {
  const vi = ((variant % 4) + 4) % 4;
  const key = figureKey(kind, variant, team);
  let P = partCache.get(key);
  mats.figure ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide, fog: false }); // (no haze on the land: see makeMaterials)
  if (!P) {
    P = buildParts(kind, vi, pal, team);
    ALB = (k) => albedoOf(mats, k);
    try { LOW = 1; P.lo = buildParts(kind, vi, pal, team); LOW = 2; P.dist = buildParts(kind, vi, pal, team); } finally { LOW = 0; ALB = null; }
    partCache.set(key, P);
  }
  const L = P.lo, near = [], far = [], dist = [], pieces = [], BULK = FIT;
  // (each part of the far model has its like in the distant one, under the same name)
  const distant = new Map();
  { const pair = (a, b) => { for (const k of Object.keys(a)) { if (Array.isArray(a[k])) distant.set(a[k], b?.[k] || []); else if (a[k] && typeof a[k] === 'object') pair(a[k], b?.[k]); } }; pair(L, P.dist); }
  // `bulk` fattens a part's mesh sideways without moving the joints hung from it;
  // `lo` is the same part in its lighter form (and with it goes its like in the distant model).
  // Parts are not drawn one by one: each is skinned to its holder (see skinParts);
  // `loose` parts, which come and go on their own, stay as ordinary meshes.
  const node = (parent, x, y, z, parts, bulk, lo, loose) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (parts && parts.length) {
      const o = new THREE.Group();
      if (loose) { const hi = toObject(parts, mats, { shadow: false }); o.add(hi); near.push(hi); }
      else pieces.push({ o, hi: parts, lo, dist: (lo && distant.get(lo)) || [] });
      if (bulk) o.scale.set(bulk[0] ?? bulk, 1, bulk[1] ?? bulk);
      g.add(o);
    }
    parent.add(g);
    return g;
  };
  // A joint that carries no part of its own: cloth hung on `parent` is shared out to it (see `weigh`),
  // so it can swing about (x, y) there. Returns its number among the joints of the skin.
  const hinge = (parent, x, y, bulk) => {
    const g = new THREE.Group(), o = new THREE.Group();
    g.position.set(x, y, 0);
    o.position.set(-x, -y, 0);
    if (bulk) o.scale.set(bulk[0] ?? bulk, 1, bulk[1] ?? bulk);
    o.matrixAutoUpdate = false; o.updateMatrix(); // (it never moves within its hinge)
    g.add(o); parent.add(g);
    g.userData.bone = pieces.push({ o, hi: [], lo: [], dist: [] }) - 1;
    return g;
  };
  const group = new THREE.Group();
  const frame = node(group, 0, 0, 0); // tips over when they fall
  const root = node(frame, 0, 0, 0);
  const hips = node(root, 0, HIP_Y, 0, P.hips, BULK.hips, L.hips);
  // the skirt of the tunic, an apron, a tabard: each quarter goes with the thigh under it
  const hipsAt = pieces.length - 1;
  // (and what hangs between the legs with whichever of them reaches further)
  const drape = {};
  for (const k of ['fl', 'bl', 'fr', 'br', 'fc', 'bc']) drape[k] = hinge(hips, k[1] === 'l' ? 0.11 : k[1] === 'r' ? -0.11 : 0, -0.02, BULK.hips);
  {
    const B = {};
    for (const k in drape) B[k] = drape[k].userData.bone;
    pieces[hipsAt].weigh = (x, y, z, put) => {
      // only what hangs outside the body, and more of it the further below the belt
      const w = sm((0.025 - y) / 0.115) * sm((Math.hypot(x, z / 0.84) - 0.192) / 0.014);
      const c = 1 - sm((Math.abs(x) - 0.02) / 0.09), f = sm((z + 0.06) / 0.12), side = x > 0 ? 'l' : 'r';
      put(hipsAt, 1 - w);
      put(B.fc, w * c * f); put(B.bc, w * c * (1 - f)); put(B['f' + side], w * (1 - c) * f); put(B['b' + side], w * (1 - c) * (1 - f));
    };
  }
  const spine = node(hips, 0, 0.04, 0, P.chest, BULK.chest, L.chest);
  // a mantle (or a pelt) over the shoulders: its flanks lift with the arms, front and back apart
  let lift = null;
  if (P.mantle) {
    node(spine, 0, 0, 0, P.mantle, BULK.chest, L.mantle);
    const at = pieces.length - 1;
    lift = { fl: hinge(spine, SH_X, SH_Y, BULK.chest), bl: hinge(spine, SH_X, SH_Y, BULK.chest), fr: hinge(spine, -SH_X, SH_Y, BULK.chest), br: hinge(spine, -SH_X, SH_Y, BULK.chest) };
    const B = [lift.fl, lift.bl, lift.fr, lift.br].map((h) => h.userData.bone);
    pieces[at].weigh = (x, y, z, put) => {
      const w = sm((Math.abs(x) - 0.1) / 0.15) * sm((0.575 - y) / 0.1), f = sm((z + 0.07) / 0.14), k = x > 0 ? 0 : 2;
      put(at, 1 - w); put(B[k], w * f); put(B[k + 1], w * (1 - f));
    };
  }
  const head = node(spine, 0, HEAD_Y, 0, P.head, null, L.head);
  const hat = node(head, 0, 0.2, 0, P.hat, null, L.hat); // pivots at the crown
  if (hat.children[0]) hat.children[0].position.y = -0.2;
  const lids = node(head, 0, 0, 0, P.lids, null, null, true), shout = node(head, 0, 0, 0, P.shout, null, null, true);
  lids.visible = shout.visible = false;
  const cape = P.cape ? node(spine, 0, 0.53, -0.1, P.cape, null, L.cape) : null; // hangs from the shoulders
  if (cape) cape.children[0].position.set(0, -0.53, 0.1);
  head.scale.setScalar(BULK.head); // big-headed: friendlier, and reads better from the game camera
  const shL = node(spine, SH_X, SH_Y, 0, P.upperArm, BULK.arm, L.upperArm), elL = node(shL, 0, -UPPER, 0, P.foreArm, BULK.fore, L.foreArm);
  const shR = node(spine, -SH_X, SH_Y, 0, P.upperArmR || P.upperArm, BULK.arm, L.upperArmR || L.upperArm), elR = node(shR, 0, -UPPER, 0, P.foreArmR || P.foreArm, BULK.fore, L.foreArmR || L.foreArm);
  const pads = P.pad ? [node(spine, SH_X, SH_Y, 0, P.pad, BULK.arm, L.pad), node(spine, -SH_X, SH_Y, 0, P.padR, BULK.arm, L.padR)] : null;
  const tool = node(elR, 0, -FORE, 0.012, P.tool, null, L.tool);
  const toolMain = tool.children[0] || null, toolAlt = P.alt ? toObject(P.alt, mats) : null;
  if (toolAlt) { toolAlt.visible = false; tool.add(toolAlt); }
  // a pointed shield turns on its straps so that its point hangs down however the arm is held
  let shield = null;
  if (P.shield && LOOK[kind].shield === 'heater') { shield = node(elL, 0.1, -0.14, 0, P.shield, null, L.shield); shield.children[0].position.set(-0.1, 0.14, 0); }
  else if (P.shield) node(elL, 0, 0, 0, P.shield, null, L.shield);
  const hipL = node(hips, 0.11, -0.02, 0, P.thigh, BULK.thigh, L.thigh), knL = node(hipL, 0, -THIGH, 0, P.shin, BULK.shin, L.shin), anL = node(knL, 0, -SHIN, 0, P.foot, BULK.foot, L.foot);
  const hipR = node(hips, -0.11, -0.02, 0, P.thigh, BULK.thigh, L.thigh), knR = node(hipR, 0, -THIGH, 0, P.shin, BULK.shin, L.shin), anR = node(knR, 0, -SHIN, 0, P.foot, BULK.foot, L.foot);
  const carrySlot = node(spine, 0, 0, 0);
  const seed = Math.random();
  const v = {
    group, frame, root, kind, carrySlot, carryRes: null, carryObj: null, toolMain, toolAlt, near, far, dist, low: 0,
    hat, lids, shout, cape, shield, drape, lift, pads, shieldA: 0, hatGain: bareHead(kind, vi) ? 0 : HAT_SWAY[LOOK[kind].hat] || 0, hatS: { x: 0, vx: 0, z: 0, vz: 0 }, capeS: { x: 0, v: 0 }, blink: 1 + Math.random() * 4,
    phase: Math.random() * 6, clock: Math.random() * 20, seed, amp: 0.9 + seed * 0.25,
    build: BUILD[vi], fidget: null, fidgetIn: 2 + Math.random() * 5,
    j: { hips, spine, head, shL, elL, shR, elR, hipL, knL, anL, hipR, knR, anR, tool },
    pose: { ...NEUTRAL },
  };
  if (P.horse) {
    const H = P.horse, HL = L.horse, mount = node(frame, 0, 0, 0);
    mount.scale.setScalar(S);
    const body = node(mount, 0, WITHERS, 0, H.body, null, HL.body);
    const neck = node(body, 0, 0.18, 0.52, H.neck, null, HL.neck), hd = node(neck, 0, 0.5, 0.3, H.head, null, HL.head);
    const tail = node(body, 0, 0.2, -0.76, H.tail, null, HL.tail);
    const leg4 = (x, z, up, lo) => { const a = node(body, x, -0.12, z, H[up], null, HL[up]), b = node(a, 0, -0.5, 0, H[lo], null, HL[lo]); return { up: a, lo: b, c: 0 }; };
    v.horse = {
      mount, body, neck, head: hd, tail, ph: Math.random() * 6, clock: Math.random() * 20, go: 0, paw: 3 + Math.random() * 8,
      // in footfall order for the walk: left hind, left fore, right hind, right fore
      legs: [leg4(0.19, -0.5, 'hindUp', 'hindLo'), leg4(0.18, 0.45, 'foreUp', 'foreLo'), leg4(-0.19, -0.5, 'hindUp', 'hindLo'), leg4(-0.18, 0.45, 'foreUp', 'foreLo')],
    };
    v.seat = SADDLE * S;
  }
  // (a part never moves within the joint that holds it: its place there is worked out once, not every frame)
  for (const pc of pieces) { pc.o.updateMatrix(); pc.o.matrixAutoUpdate = false; }
  // --- the body itself: one mesh per material up close, one for far off, one for further off still (see setVillagerDetail)
  applyPose(v);
  let sk = skinCache.get(key);
  if (!sk) {
    group.updateMatrixWorld(true);
    const box = new THREE.Box3(), b = new THREE.Box3();
    for (const pc of pieces) for (const part of pc.hi) box.union(b.copy(part.geometry.boundingBox).applyMatrix4(pc.o.matrixWorld));
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    sphere.radius = sphere.radius * 1.5 + 0.2; // room for a swung weapon, a leap or a fall
    skinCache.set(key, (sk = { hi: skinParts(pieces, 'hi'), lo: skinParts(pieces, 'lo'), dist: skinParts(pieces, 'dist'), box, sphere }));
    for (const list of [sk.hi, sk.lo, sk.dist]) for (const part of list) {
      part.geometry.boundingBox = box; part.geometry.boundingSphere = sphere;
    }
    // the separate parts it was made from are finished with
    for (const pc of pieces) for (const list of [pc.hi, pc.lo, pc.dist]) for (const part of list || []) if (part.geometry) { part.geometry.dispose(); part.geometry = null; }
  }
  const skeleton = (v.skeleton = new THREE.Skeleton(pieces.map((pc) => pc.o), pieces.map(() => new THREE.Matrix4())));
  const skinned = (part, mat) => {
    const m = new THREE.SkinnedMesh(part.geometry, mat);
    m.bind(skeleton, _ident);
    m.boundingBox = sk.box; m.boundingSphere = sk.sphere;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  for (const part of sk.hi) near.push(skinned(part, mats[part.key]));
  for (const part of sk.lo) { const m = skinned(part, SHADOW_ONLY); m.castShadow = true; m.userData.far = mats[part.key]; far.push(m); }
  for (const part of sk.dist) { const m = skinned(part, mats[part.key]); m.castShadow = true; m.visible = false; m.userData.far = mats[part.key]; dist.push(m); }
  return v;
}
const _ident = new THREE.Matrix4(), _pose = {};

// Free what a figure holds on the graphics card for itself (its meshes are shared with its fellows).
export function disposeVillager(v) { v.skeleton?.dispose(); }

// How freely each kind of headgear moves on the head.
const HAT_SWAY = { straw: 1, toque: 1.25, hood: 0.8, cap: 0.6, coif: 0.4, bandana: 0.4, leathercap: 0.35, kettle: 0.3, nasal: 0.22, sallet: 0.22 };
const bareHead = (kind, vi) => LOOK[kind].hat === 'none' || (!LOOK[kind].march && vi === 3);

// Show a figure in full (0), as its lighter self (1: far) or as its plainest (2: distant). In full, the far model
// is there for the shadow alone; far off, the distant one is, and only the sun is shown it (layer 1: see Lighting).
export function setVillagerDetail(v, low) {
  low = +low;
  if (v.low === low) return;
  v.low = low;
  settle(v);
}
function settle(v) {
  const low = v.low;
  for (const o of v.near) o.visible = low === 0;
  for (const m of v.far) { m.visible = low < 2; m.material = low ? m.userData.far : SHADOW_ONLY; m.castShadow = low === 0; }
  for (const m of v.dist) { m.visible = low > 0; m.layers.set(low === 2 ? 0 : 1); }
  if (!v.fading) return;
  v.fading = false;
  for (const m of v.dist) m.material = m.userData.far;
  for (const o of v.near) eachMesh(o, (m) => { if (m.userData.whole) m.material = m.userData.whole; });
}
// (most of the full model is skinned meshes, but what comes and goes in a hand is a group of plain ones)
const eachMesh = (o, fn) => { if (o.isMesh) fn(o); else for (const m of o.children) if (m.isMesh) fn(m); };
const modelOf = (v, low) => (low === 0 ? v.near : low === 1 ? v.far : v.dist);

// Going from one of those to another by degrees (fade.js): `t` of the way (0 to 1) from the model it was shown as,
// `from`, to the one it is set to now, with both of them drawn; or, with no `t`, there.
export function fadeVillager(v, from, t) {
  settle(v);
  if (t == null || from === v.low) return;
  v.fading = true;
  for (const [low, out] of [[from, true], [v.low, false]])
    for (const o of modelOf(v, low)) {
      o.visible = true;
      if (low === 2) o.layers.set(0);
      eachMesh(o, (m) => { m.material = fadeMaterial(low ? m.userData.far : (m.userData.whole ||= m.material), t, out); });
    }
}
// Can it? Not until the shaders it would fade with are made, which this asks for.
export function canFadeVillager(v) {
  let can = true;
  for (const o of v.near) eachMesh(o, (m) => { can = fadeReady(m.userData.whole || m.material, !!m.isSkinnedMesh) && can; });
  for (const m of [...v.far, ...v.dist]) can = fadeReady(m.userData.far, true) && can;
  return can;
}

// A rider and their horse: the horse walks, trots, fidgets and stamps; the rider
// sits astride with the reins in the shield hand, whatever the arms are doing.
function ride(v, t, anim, dt, speed, charge) {
  const h = v.horse, moving = anim === 'walk' || anim === 'run', busy = anim === 'fight' || anim === 'work' || anim === 'cheer';
  if (anim === 'die') {
    // down on its side, legs folding, neck stretched out
    const d = sm((v.actT - 0.2) / 0.55);
    for (const L of h.legs) { L.up.rotation.x += (0.5 * d - L.up.rotation.x) * Math.min(1, dt * 10); L.lo.rotation.x += (1.1 * d - L.lo.rotation.x) * Math.min(1, dt * 10); }
    h.neck.rotation.x += (0.5 * d - h.neck.rotation.x) * Math.min(1, dt * 8);
    h.head.rotation.x += (0.1 - h.head.rotation.x) * Math.min(1, dt * 8);
    h.body.rotation.x *= 1 - Math.min(1, dt * 8);
    return;
  }
  const mps = (speed * 3.5) / Math.max(0.5, v.group.scale.x);
  const trot = moving ? sm((mps - 1.7) / 0.8) : 0;
  h.clock += dt;
  h.go += ((moving ? 1 : 0) - h.go) * Math.min(1, dt * 5);
  // at the charge the trot opens into a gallop: hind feet, then fore feet, then a moment with all four off the ground
  const gal = (h.gal = (h.gal || 0) + ((moving && (charge || mps > 5.6) ? 1 : 0) - (h.gal || 0)) * Math.min(1, dt * 3.5));
  h.ph += dt * TAU * (moving ? clamp(mps / 2.0, 0.7, 2.1) * (1 - gal * 0.14) : busy ? 1.15 : 0);
  const amp = h.go * (0.4 + trot * 0.12 + gal * 0.26) + (busy ? (1 - h.go) * 0.11 : 0);
  // standing easy: one hind leg rested on its toe, and now and then a shake of the head
  const still = !moving && !busy ? 1 - h.go : 0;
  const rest = still * sm((Math.sin(h.clock * 0.21 + v.seed * 13) - 0.2) / 0.3);
  const shake = still * Math.max(0, Math.sin(h.clock * 0.43 + v.seed * 11) - 0.94) * 16;
  // pawing the ground now and then while standing
  h.paw -= dt;
  if (h.paw < -1.6) h.paw = 5 + Math.random() * 9;
  const paw = !moving && !busy && h.paw < 0 ? Math.sin((-h.paw / 1.6) * Math.PI) : 0;
  for (let i = 0; i < 4; i++) {
    const L = h.legs[i], fore = i % 2;
    const off = fore ? (i === 1 ? 0.25 + trot * 0.25 + gal * 0.5 : 0.75 + trot * 0.25 + gal * 0.1) : i === 0 ? gal * 0.3 : 0.5 - gal * 0.08;
    const a = h.ph + off * TAU, s = Math.sin(a), c = Math.cos(a), air = Math.max(0, c);
    let up = -s * amp * (fore ? 1 : 0.85), lo = air * amp * (fore ? 2.3 - gal * 0.5 : 1.7);
    if (!fore) { up += 0.2 - gal * 0.12; lo -= 0.24; } // the hind leg's set: thigh back, cannon upright
    if (i === 2 && rest) { up += rest * 0.1; lo += rest * 0.42; }
    if (fore && i === 1 && paw) { up -= paw * 0.5; lo += paw * (0.9 + Math.sin(h.clock * 11) * 0.35); }
    L.up.rotation.x += (up - L.up.rotation.x) * Math.min(1, dt * 18);
    L.lo.rotation.x += (lo - L.lo.rotation.x) * Math.min(1, dt * 18);
    if (h.go > 0.6 && L.c > 0 && c <= 0) v.struck = (v.struck || 0) + 1; // a hoof comes down
    L.c = c;
  }
  const beat = Math.abs(Math.sin(h.ph * (1 + trot))), leap = gal * h.go * Math.cos(h.ph - 1.9), pitch = -gal * h.go * Math.cos(h.ph - 2.3) * 0.085;
  const bob = h.go * beat * (0.022 + trot * 0.03) * (1 - gal) + leap * 0.06 + (busy ? Math.abs(Math.sin(h.ph)) * 0.012 : 0) - rest * 0.012;
  const breathe = Math.sin(h.clock * 1.4) * 0.006;
  h.body.position.y = WITHERS + bob + breathe;
  // in the fight the horse half-rears as its rider strikes
  const rear = anim === 'fight' ? Math.max(0, Math.sin(v.phase - 2.9)) : 0;
  h.body.rotation.x = h.go * Math.sin(h.ph * 2) * 0.012 * (1 + trot) * (1 - gal) + pitch - rear * 0.16;
  h.body.rotation.z = rest * 0.03;
  if (rear) for (const i of [1, 3]) { h.legs[i].up.rotation.x -= rear * 0.5; h.legs[i].lo.rotation.x += rear * 0.9; }
  const look = Math.sin(h.clock * 0.37 + v.seed * 9) * 0.5 + Math.sin(h.clock * 0.9) * 0.2;
  const toss = busy ? Math.max(0, Math.sin(h.ph * 0.5)) * 0.25 : 0;
  h.neck.rotation.x = 0.12 + h.go * (Math.sin(h.ph * 2 + 0.6) * 0.07 * (1 - gal) + 0.12) + gal * (0.3 - pitch * 1.6) - toss * 0.5 + paw * 0.35 + (1 - h.go) * Math.sin(h.clock * 0.23 + v.seed * 5) * 0.08;
  h.neck.rotation.y = (1 - h.go) * look * 0.3;
  h.neck.rotation.z = Math.sin(h.clock * 19) * 0.05 * shake;
  h.head.rotation.x = 0.3 - h.go * Math.sin(h.ph * 2) * 0.05 * (1 - gal) - gal * 0.22 + toss * 0.4 + paw * 0.2;
  h.head.rotation.y = (1 - h.go) * look * 0.35;
  h.head.rotation.z = Math.sin(h.clock * 19) * 0.22 * shake;
  const swish = Math.max(0, Math.sin(h.clock * 0.8 + v.seed * 7) - 0.6) * 2.5;
  h.tail.rotation.z = Math.sin(h.clock * 6) * 0.5 * swish + Math.sin(h.ph) * 0.12 * h.go;
  h.tail.rotation.x = -h.go * (0.25 + trot * 0.3 + gal * (0.5 + leap * 0.15)) - swish * 0.1;

  // the rider: astride, moving with the horse's back
  v.seat = (SADDLE + bob + breathe) * S;
  t.hipY = HIP_Y; t.lift = 0; t.sq = 0; t.sway = 0; t.fwd = 0; t.hipsZ = 0; t.hipsY *= 0.25;
  const grip = h.go * Math.sin(h.ph * 2) * 0.04;
  t.hipLx = t.hipRx = -1.02 + grip; t.hipLz = 0.46; t.hipRz = -0.46;
  t.knL = t.knR = 1.12 - grip; t.anL = t.anR = -0.12;
  if (gal > 0.01) {
    // up out of the saddle and forward over the horse's neck, giving with each stride
    v.seat += gal * (0.035 + leap * 0.012) * S;
    t.hipLx += gal * 0.16; t.hipRx += gal * 0.16; t.knL -= gal * 0.2; t.knR -= gal * 0.2;
    t.spineX += gal * (0.2 + pitch * 1.4); t.headX -= gal * 0.16;
  }
  t.spineX = clamp(t.spineX, -0.2, 0.32 + gal * 0.3) + h.go * (0.05 + trot * 0.06 + Math.sin(h.ph * 2 + 1) * 0.03 * (1 - gal));
  t.spineZ *= 0.4; t.headX -= h.go * 0.04;
  if (!busy) setL(t, 0.07, 0.17 + bob * 2, 0.3, 1, -0.3, -0.5); // reins
}

// Goods as carried on the left shoulder / in the arms (spine space, metres).
// How each kind of goods is carried: hugged in both arms, or up on the left shoulder.
const ARMS = { stone: 1, bread: 1, sausage: 1, fish: 1, pig: 1, ore: 1, goldore: 1, coal: 1, iron: 1, gold: 1, shield: 1, ironshield: 1, jerkin: 1, mail: 1 };
const SACKS = { grain: 1, flour: 1 };
const HEAVY = { stone: 1, ore: 1, goldore: 1, iron: 1, coal: 1 };
const goodsAt = (res) => (res === 'stone' ? [0, 0.1, 0.36] : ARMS[res] ? [0, 0.0, 0.36] : res === 'plank' ? [0.25, 0.56, 0] : SACKS[res] ? [0.3, 0.53, 0] : [0.27, 0.55, 0]);

// Wicker basket held against the belly; returns the height its contents sit at.
function basket(g) {
  g.mat('thatch', '#b89a5c').lathe(0, 0.0, 0.36, [[0.001, 0], [0.13, 0.008], [0.175, 0.13], [0.185, 0.17]], { seg: 14 });
  g.mat('rope', '#8a7248').torus(0, 0.17, 0.36, 0.185, 0.014, { rx: HP, seg: 14 });
  g.mat('thatch', '#8a7248').cyl(0, 0.12, 0.36, 0.165, 0.15, 0.02, { seg: 12 });
  return 0.14;
}
// A bundle of shafts over the shoulder with something at the business end.
function shafts(g, n, len, tint, head) {
  for (let i = 0; i < n; i++) {
    const x = 0.27 + (i - (n - 1) / 2) * 0.035, y = 0.63 + (i % 2) * 0.03, z0 = -len * 0.42, z1 = len * 0.58;
    g.mat('wood', tint).rod(V(x, y, z0), V(x, y, z1), 0.013, 0.012, { seg: 6 });
    head(x, y, z1, i);
  }
  for (const z of [-0.12, 0.2]) g.mat('rope', '#6a5a40').torus(0.27, 0.645, z, 0.045 + n * 0.006, 0.008, { seg: 8 });
}

export function goodsParts(res) {
  let parts = goodsCache.get(res);
  if (parts) return parts;
  const g = mk(res.length * 5 + res.charCodeAt(0));
  const STEEL = '#c8ccd2', DARK = '#8a8d92';
  const sackAt = (tint, tie) => {
    const pts = [[0.001, 0], [0.16, 0.012], [0.21, 0.09], [0.225, 0.24], [0.2, 0.4], [0.13, 0.5], [0.055, 0.54], [0.065, 0.58], [0.12, 0.64]];
    g.mat('fabric', tint).lathe(0.3, 0.7, -0.3, pts, { rx: HP, sz: 0.74, seg: 12, uvRep: [1, 0.5] });
    g.mat('rope', tie).torus(0.3, 0.7, 0.24, 0.058, 0.012, { sy: 0.74 });
  };
  const roll = (tint, endTint, r) => {
    g.mat('leather', tint).rod(V(0.27, 0.66, -0.42), V(0.27, 0.66, 0.42), r, r, { seg: 12 });
    for (const z of [-0.425, 0.425]) g.mat('leather', endTint).cyl(0, 0, 0, r * 0.96, r * 0.96, 0.008, { x: 0.27, y: 0.66, z, rx: HP, seg: 12 });
    for (const z of [-0.2, 0.2]) g.mat('rope', '#6a5a40').torus(0.27, 0.66, z, r + 0.004, 0.009, { seg: 10 });
  };
  switch (res) {
    case 'log':
      g.mat('bark').rod(V(0.27, 0.65, -0.8), V(0.27, 0.65, 0.85), 0.1, 0.09, { seg: 10 });
      g.mat('wood', '#d9c49a').cyl(0, 0, 0, 0.085, 0.085, 0.006, { x: 0.27, y: 0.65, z: 0.853, rx: HP });
      g.cyl(0, 0, 0, 0.094, 0.094, 0.006, { x: 0.27, y: 0.65, z: -0.803, rx: HP });
      break;
    case 'plank':
      g.mat('wood', '#e2cda2').box(0.25, 0.56, 0.05, 0.24, 0.04, 2.3, { grain: 2 });
      g.box(0.26, 0.605, 0.0, 0.23, 0.04, 2.25, { grain: 2 });
      g.box(0.24, 0.65, 0.08, 0.22, 0.04, 2.2, { grain: 2 });
      break;
    case 'stone':
      g.mat('rock', '#d8d4c8').box(0, 0.1, 0.36, 0.38, 0.27, 0.29, { ry: 0.1 });
      break;
    case 'flour': sackAt('#d8d0bc', '#8a7a5c'); break;
    case 'bread': {
      const y = basket(g);
      for (const [x, z, ry] of [[-0.06, 0.33, 0.3], [0.07, 0.4, -0.5], [0.0, 0.36, 1.2]]) g.mat('leather', '#c6883e').sphere(x, y + 0.05 + (ry > 1 ? 0.06 : 0), z, 0.07, { sx: 1.5, sy: 0.72, ry });
      break;
    }
    case 'sausage': {
      const y = basket(g);
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9, r = 0.085;
        g.mat('leather', i % 2 ? '#a84a38' : '#8e3a2c').rod(V(Math.cos(a) * r, y + 0.04 + (i % 3) * 0.022, 0.36 + Math.sin(a) * r), V(Math.cos(a + 0.8) * r, y + 0.045 + (i % 3) * 0.022, 0.36 + Math.sin(a + 0.8) * r), 0.03, 0.03, { seg: 7 });
      }
      break;
    }
    case 'fish': {
      const y = basket(g);
      for (const [x, z, ry, t] of [[-0.03, 0.33, 0.2, '#8fb4cc'], [0.03, 0.4, -0.3, '#a8c4d4'], [0.0, 0.36, 1.3, '#7fa2bc']]) {
        g.push({ x, y: y + 0.05 + (ry > 1 ? 0.05 : 0), z, ry });
        g.mat('iron', t).sphere(0, 0, 0, 0.05, { sx: 2.5, sy: 0.9, sz: 0.5 });
        g.cone(0.17, 0, 0, 0.05, 0.08, { rz: HP, seg: 4, sz: 0.3 });
        g.pop();
      }
      break;
    }
    case 'coal': case 'ore': case 'goldore': {
      const y = basket(g);
      const base = res === 'coal' ? '#2e2e34' : '#8a7a70', fleck = res === 'ore' ? '#b8562c' : res === 'goldore' ? '#e8b830' : '#4a4a54';
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = 0.03 + (i % 3) * 0.035;
        g.mat(res === 'goldore' && i % 3 === 0 ? 'iron' : 'rock', i % 3 === 0 ? fleck : base).box(Math.cos(a) * r, y + 0.02 + (i % 4) * 0.022, 0.36 + Math.sin(a) * r, 0.085, 0.07, 0.08, { ry: a, rx: 0.4 });
      }
      break;
    }
    case 'pig': {
      // a piglet tucked under the arms, looking about
      g.push({ x: 0, y: 0.13, z: 0.37, ry: HP });
      g.mat('skin', '#f0a8a0').sphere(0, 0, 0, 0.13, { sx: 1.55, sy: 0.95 });
      g.sphere(0.21, 0.05, 0, 0.09, { sx: 1.1 });
      g.mat('skin', '#e08c84').cyl(0.3, 0.035, 0, 0.036, 0.04, 0.045, { rz: -HP, seg: 8 });
      for (const sz of [-1, 1]) {
        g.mat('skin', '#e08c84').cone(0.2, 0.12, sz * 0.055, 0.035, 0.07, { seg: 4, rx: sz * 0.5 });
        g.mat('leather', '#2a1d14').sphere(0.265, 0.075, sz * 0.045, 0.011);
        for (const lx of [-0.1, 0.1]) g.mat('skin', '#e89c94').cyl(lx, -0.17, sz * 0.06, 0.03, 0.024, 0.1, { seg: 6 });
      }
      g.mat('skin', '#e08c84').torus(-0.2, 0.05, 0, 0.03, 0.01, { seg: 8 });
      g.pop();
      break;
    }
    case 'iron':
      for (const [x, y, ry] of [[-0.09, 0.04, 0.05], [0.09, 0.04, -0.06], [0, 0.115, 0.5]]) g.mat('iron', '#9aa0a8').box(x, y, 0.36, 0.15, 0.07, 0.32, { ry });
      break;
    case 'gold':
      // a small strongbox, lid ajar
      g.mat('planks', '#7a5a3a').box(0, 0.02, 0.36, 0.36, 0.17, 0.24);
      for (const x of [-0.13, 0.13]) g.mat('iron', DARK).box(x, 0.018, 0.36, 0.03, 0.176, 0.246);
      g.mat('iron', '#e8b830').box(0, 0.185, 0.36, 0.32, 0.03, 0.2);
      for (let i = 0; i < 5; i++) g.cyl(-0.1 + i * 0.05, 0.215, 0.33 + (i % 2) * 0.06, 0.03, 0.03, 0.012, { seg: 10 });
      g.mat('planks', '#7a5a3a').box(0, 0.2, 0.26, 0.36, 0.03, 0.24, { rx: -1.0 });
      break;
    case 'shield':
      g.push({ x: 0, y: 0.2, z: 0.42, rx: HP - 0.25 });
      g.mat('planks', '#8a6a4a').cyl(0, -0.012, 0, 0.3, 0.3, 0.028, { seg: 20 });
      g.mat('iron', '#aeb4bc').torus(0, 0.008, 0, 0.3, 0.014, { rx: HP, seg: 22 });
      g.sphere(0, 0.02, 0, 0.07, { sy: 0.62 });
      g.mat('iron', DARK).box(0, 0.016, 0, 0.52, 0.006, 0.05); g.box(0, 0.016, 0, 0.05, 0.006, 0.52);
      g.pop();
      break;
    case 'ironshield':
      g.push({ x: 0, y: 0.22, z: 0.42, rx: HP - 0.25 });
      g.mat('iron', '#9aa0a8').box(0, -0.012, -0.06, 0.46, 0.03, 0.36);
      g.cyl(0, -0.012, 0.13, 0.23, 0.23, 0.03, { seg: 3, sz: 1.4 });
      g.mat('iron', '#d2ae4a').box(0, 0.02, -0.02, 0.06, 0.004, 0.46); g.box(0, 0.02, -0.09, 0.36, 0.004, 0.06);
      g.pop();
      break;
    case 'jerkin': case 'mail': {
      // folded and tied with a cord
      const key = res === 'mail' ? 'iron' : 'leather', t = res === 'mail' ? '#8f959c' : '#7a5230';
      g.mat(key, t).box(0, 0.02, 0.36, 0.38, 0.09, 0.3);
      g.mat(key, shade(t, 0.85)).box(0.01, 0.11, 0.365, 0.36, 0.08, 0.28, { ry: 0.08 });
      g.mat('rope', '#d8c8a0').box(0, 0.018, 0.36, 0.035, 0.18, 0.31); g.box(0, 0.018, 0.36, 0.39, 0.18, 0.035);
      break;
    }
    case 'skin': roll('#d8b488', '#f0e4cc', 0.1); break;
    case 'leather': roll('#8a5a34', '#a8703e', 0.085); break;
    case 'wine':
      // a small cask on the shoulder
      g.mat('wood', '#9a6a3c').lathe(0.27, 0.67, -0.27, [[0.001, 0], [0.105, 0.002], [0.135, 0.15], [0.14, 0.27], [0.135, 0.39], [0.105, 0.538], [0.001, 0.54]], { rx: HP, seg: 12 });
      for (const z of [-0.2, -0.08, 0.08, 0.2]) g.mat('iron', '#5e6166').torus(0.27, 0.67, z, 0.127 + (Math.abs(z) < 0.1 ? 0.012 : 0), 0.009, { seg: 14 });
      break;
    case 'axe':
      shafts(g, 2, 0.85, '#8a6a48', (x, y, z) => { g.mat('iron', DARK).box(x, y - 0.14, z - 0.1, 0.03, 0.17, 0.13); g.mat('iron', STEEL).box(x, y - 0.17, z - 0.1, 0.012, 0.04, 0.17); });
      break;
    case 'spear':
      shafts(g, 3, 2.0, '#a89070', (x, y, z) => g.mat('iron', STEEL).cone(x, y, z, 0.03, 0.2, { rx: HP, seg: 4, sx: 0.4 }));
      break;
    case 'pike':
      shafts(g, 3, 2.8, '#a89070', (x, y, z) => g.mat('iron', STEEL).cone(x, y, z, 0.026, 0.26, { rx: HP, seg: 4, sx: 0.4 }));
      break;
    case 'bow':
      for (let k = 0; k < 2; k++) {
        const x = 0.25 + k * 0.045, R = 1.0, n = 8;
        for (let i = 0; i < n; i++) {
          const a0 = -0.6 + (1.2 * i) / n, a1 = -0.6 + (1.2 * (i + 1)) / n;
          g.mat('wood', '#9a7448').rod(V(x, 0.62 + Math.cos(a0) * R - R + 0.14, Math.sin(a0) * R), V(x, 0.62 + Math.cos(a1) * R - R + 0.14, Math.sin(a1) * R), 0.013, 0.013, { seg: 6 });
        }
        g.mat('rope', '#efe9d6').rod(V(x, 0.62 + Math.cos(0.6) * R - R + 0.14, -Math.sin(0.6) * R), V(x, 0.62 + Math.cos(0.6) * R - R + 0.14, Math.sin(0.6) * R), 0.003, 0.003, { seg: 4 });
      }
      break;
    case 'sword':
      for (let k = 0; k < 2; k++) {
        const x = 0.25 + k * 0.05, y = 0.63 + k * 0.02;
        g.mat('leather', '#3a2a1c').box(x, y - 0.03, 0.1, 0.022, 0.06, 0.8);
        g.mat('iron', '#d2ae4a').box(x, y - 0.012, -0.32, 0.16, 0.024, 0.026);
        g.mat('leather', '#4a3020').rod(V(x, y, -0.34), V(x, y, -0.47), 0.016);
        g.mat('iron', '#d2ae4a').sphere(x, y, -0.49, 0.026);
      }
      g.mat('rope', '#6a5a40').torus(0.275, 0.64, 0.1, 0.05, 0.008, { seg: 8 });
      break;
    case 'crossbow':
      g.mat('wood', '#7a5a3a').box(0.27, 0.61, 0.0, 0.05, 0.06, 0.74);
      g.mat('iron', DARK).box(0.27, 0.645, 0.32, 0.66, 0.03, 0.035);
      for (const sx of [-1, 1]) g.mat('rope', '#efe9d6').rod(V(0.27 + sx * 0.33, 0.66, 0.32), V(0.27, 0.68, 0.02), 0.003, 0.003, { seg: 4 });
      break;
    default: sackAt('#b8a070', '#6a5a40'); // grain and anything else: a tied sack
  }
  parts = g.build();
  goodsCache.set(res, parts);
  return parts;
}

// Standalone goods as they would sit on the ground (for the asset library).
export function goodsObject(res, mats) {
  const o = new THREE.Group();
  const inner = toObject(goodsParts(res), mats);
  const [ox, oy, oz] = goodsAt(res);
  inner.position.set(-ox, -oy, -oz);
  o.add(inner);
  o.scale.setScalar(S);
  return o;
}

// ------------------------------------------------------------- animation ----

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const frac = (x) => x - Math.floor(x);

// How each trade carries itself.
const GAIT = {
  carrier: { bob: 0.03, sway: 0.07, twist: 0.2, arm: 0.62, lean: 0.13 },
  builder: { bob: 0.032, sway: 0.08, twist: 0.22, arm: 0.55, lean: 0.1 },
  woodcutter: { bob: 0.03, sway: 0.12, twist: 0.3, arm: 0.6, lean: 0.07 }, // a swagger
  mason: { bob: 0.026, sway: 0.1, twist: 0.2, arm: 0.45, lean: 0.12 }, // heavy
  farmer: { bob: 0.042, sway: 0.08, twist: 0.24, arm: 0.6, lean: 0.1 }, // loping
  sawyer: { bob: 0.03, sway: 0.09, twist: 0.22, arm: 0.55, lean: 0.1 },
  guard: { bob: 0.02, sway: 0.045, twist: 0.12, arm: 0.3, lean: 0.04 }, // a march
};
const DEFAULT_GAIT = { bob: 0.03, sway: 0.09, twist: 0.22, arm: 0.55, lean: 0.1 };
const gaitOf = (kind) => GAIT[kind] || (LOOK[kind].march ? GAIT.guard : DEFAULT_GAIT);

// Two-bone leg: put the ankle `fz` ahead of the root and `lift` off the ground,
// keeping the sole level apart from `pitch` (toes down when positive).
function leg(t, side, fz, lift = 0, pitch = 0) {
  lift += pitch > 0 ? Math.sin(pitch) * 0.19 : Math.sin(-pitch) * 0.07; // roll over the toe / heel
  fz -= t.fwd;
  const dy = Math.max(0.2, t.hipY - 0.02 - ANKLE - lift);
  const D = Math.min(Math.hypot(dy, fz), THIGH + SHIN - 0.004);
  const k = Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - D * D) / (2 * THIGH * SHIN), -1, 1));
  const beta = Math.acos(clamp((THIGH * THIGH + D * D - SHIN * SHIN) / (2 * THIGH * D), -1, 1));
  const hip = -(Math.atan2(fz, dy) + beta), knee = Math.PI - k;
  t[`hip${side}x`] = hip; t[`kn${side}`] = knee; t[`an${side}`] = -(hip + knee) + pitch;
}

// One footfall cycle, u in 0..1: planted and sliding back for the first `st` of
// it, then lifted and swung forward. Below st = 0.5 there is a moment of flight: a jog.
function step(t, side, u, L, H, st) {
  if (u < st) {
    const w = u / st;
    leg(t, side, L * (1 - 2 * w), 0, -0.22 * (1 - sm(w * 5)) + 0.35 * sm((w - 0.75) * 4)); // heel strike … toe-off
  } else {
    const w = (u - st) / (1 - st);
    leg(t, side, L * (2 * sm(w) - 1), Math.sin(w * Math.PI) * H, 0.35 * (1 - w) * (1 - w) - 0.22 * w * w + Math.sin(w * Math.PI) * H * 1.6);
  }
}

// Wind-up and strike: 1 = raised, 0 = struck. Slow lift, a beat at the top, a fast blow, a recoil.
function strike(u) {
  if (u < 0.46) return sm(u / 0.46);
  if (u < 0.56) return 1;
  if (u < 0.68) { const k = (u - 0.56) / 0.12; return 1 - k * k; }
  return Math.sin(((u - 0.68) / 0.32) * Math.PI) * 0.07;
}

const setL = (t, x, y, z, px, py, pz, w = 1) => { t.ikL = w; t.lx = x; t.ly = y; t.lz = z; t.lpx = px; t.lpy = py; t.lpz = pz; };
const setR = (t, x, y, z, px, py, pz, w = 1) => { t.ikR = w; t.rx = x; t.ry = y; t.rz = z; t.rpx = px; t.rpy = py; t.rpz = pz; };

// How the right hand holds its tool when it isn't being used.
function restTool(v, t, bounce = 0) {
  const hold = LOOK[v.kind].hold;
  if (hold === 'upright') { t.shRx = -0.12; t.elR = -0.5; t.shRz = -0.2; t.aim = bounce * 0.5; } // spear, staff or sword upright
  else if (hold === 'shoulder') { t.shRx = -0.3 + bounce; t.elR = -1.85; t.shRz = -0.05; t.aim = -2.6 + bounce; t.toolZ = Math.PI; }
  else if (hold === 'scythe') { t.shRx = -0.15 + bounce; t.elR = -0.95; t.aim = -HP + 0.12; t.toolZ = Math.PI; } // scythe upright, blade away
}

function animWalk(v, t, dt, speed, carry) {
  const G = gaitOf(v.kind), a = v.amp;
  const mps = Math.max(0.4, (speed * 3.5) / Math.max(0.5, v.group.scale.x)); // ground speed in the figure's own metres
  const run = sm((mps - 1.3) / 1.0) * (HEAVY[carry] ? 0.5 : 1); // 0 = walk, 1 = jog
  const L = clamp(0.2 + mps * 0.1, 0.24, 0.36) * (carry ? 0.9 : 1);
  const st = 0.6 - run * 0.19;
  v.phase += dt * TAU * clamp((st * 0.5 * mps) / L, 0.7, 1.75); // cadence that keeps planted feet from sliding
  const ph = v.phase, s = Math.sin(ph), c = Math.cos(ph), u = frac(ph / TAU);
  const sway = G.sway * (HEAVY[carry] ? 1.6 : 1) * a * (1 - run * 0.4);
  // walking dips between steps and rises over the planted foot; jogging sinks into each step and springs off it
  const bob = -Math.cos(2 * ph - 0.4) * G.bob * 1.3 * (1 - run) - Math.cos(2 * ph - 2.4) * 0.046 * run * (carry ? 0.7 : 1);
  t.hipY = HIP_Y - 0.05 - run * 0.035 - (carry ? 0.015 : 0) + bob * a;
  const H = (0.1 + run * 0.1) * a;
  step(t, 'L', u, L, H, st);
  step(t, 'R', frac(u + 0.5), L, H, st);
  // pelvis leads with the forward leg and rides up over the planted one; chest and arms counter it
  const tw = G.twist * (1 + run * 0.4);
  t.hipsY = -c * tw * 0.45; t.hipsZ = s * sway; t.sway = s * sway * 0.25;
  t.hipLz = t.hipRz = -t.hipsZ;
  const lean = G.lean + run * 0.13;
  t.spineX = lean + Math.sin(2 * ph) * 0.025; t.spineY = c * tw; t.spineZ = -s * sway * 1.6;
  t.headY = -c * tw * 0.5; t.headX = -lean * 0.7 + Math.cos(2 * ph + 1.3) * 0.055; t.headZ = s * sway * 0.5 + Math.sin(ph + 0.6) * 0.05; // a nod and a roll of the head in time
  t.sq = Math.cos(2 * ph - 0.9) * 0.012 * (carry ? 0.5 : 1); // a little spring in every step
  const arm = (G.arm + run * 0.25) * a, bend = 0.4 + run * 0.75, k = G.arm / 0.6;
  t.shLx = c * arm; t.elL = -bend - Math.max(0, -c) * 0.6 * k;
  t.shRx = -c * arm; t.elR = -bend - Math.max(0, c) * 0.6 * k;
  t.shLz = 0.16; t.shRz = -0.16;
  restTool(v, t, Math.sin(2 * ph) * 0.04);
  const K = LOOK[v.kind];
  if (K.hold === 'upright') {
    t.shRx = -0.25; t.elR = -1.25; t.aim = -0.14 + Math.sin(2 * ph) * 0.03; // carried at the slope
    if (K.shield) { t.shLx = -0.15 + c * 0.1; t.elL = -0.55; }
  } else if (K.tool === 'crossbow') { t.shRx = -0.3; t.elR = -1.1; t.aim = -0.5; setL(t, 0.02, 0.36, 0.3, 1, -0.4, 0.2); t.grip = 1; t.gripZ = 0.42; t.gripY = -0.03; }
}

function animIdle(v, t, dt, carry) {
  v.phase += dt * 1.5;
  v.clock += dt;
  const b = Math.sin(v.phase), T = v.clock, guard = !!LOOK[v.kind].march;
  // breathing, and weight settling slowly from one foot to the other
  const w = Math.sin(T * 0.45 + v.seed * 6) * (guard ? 0.3 : 1);
  t.hipY = HIP_Y - 0.012 - Math.abs(w) * 0.012;
  t.hipsZ = w * 0.07; t.sway = w * 0.03; t.spineZ = -w * 0.1; t.headZ = w * 0.03;
  t.hipLz = t.hipRz = -t.hipsZ;
  leg(t, 'L', 0.02 + Math.max(0, -w) * 0.05); leg(t, 'R', -0.02 + Math.max(0, w) * 0.05);
  t.spineX = 0.03 + b * 0.018; t.shLz = 0.13 + b * 0.012; t.shRz = -0.13 - b * 0.012;
  // looking about
  t.headY = Math.sin(T * 0.31 + v.seed * 9) * 0.35 + Math.sin(T * 0.83 + v.seed * 4) * 0.15;
  t.headX = Math.sin(T * 0.52 + v.seed * 2) * 0.06 + b * 0.02;
  t.spineY = t.headY * 0.2;
  restTool(v, t);
  if (guard) {
    t.shLx = 0.02; t.elL = -0.2;
    // standing in the ranks is dull work: a roll of the shoulders, a glance down the line, a stamp, a rap on the shield
    v.fidgetIn -= dt;
    if (!v.fidget && v.fidgetIn <= 0 && !v.horse) v.fidget = { type: DRILL[Math.floor(Math.random() * (LOOK[v.kind].shield ? 4 : 3))], t: 0 };
    const f = v.fidget;
    if (f) {
      f.t += dt;
      const dur = 2.0, e = sm(f.t / 0.3) * sm((dur - f.t) / 0.35);
      if (f.type === 'roll') {
        const a = f.t * 5.5;
        t.shLz += Math.max(0, Math.sin(a)) * 0.2 * e; t.shRz -= Math.max(0, Math.sin(a + 1.2)) * 0.2 * e;
        t.spineZ += Math.sin(a) * 0.05 * e; t.headZ -= Math.sin(a) * 0.1 * e; t.hipY += 0.01 * e;
      } else if (f.type === 'glance') {
        const side = v.seed < 0.5 ? 1 : -1;
        t.headY = t.headY * (1 - e) + side * 0.85 * e; t.spineY += side * 0.18 * e; t.headX += 0.05 * e;
      } else if (f.type === 'stamp') {
        const k = Math.max(0, Math.sin(f.t * 7)) * e;
        leg(t, 'R', 0.04, 0.09 * k); t.hipY += 0.012 * k; t.sway = (t.sway || 0) + 0.02 * e;
      } else {
        // weapon rapped twice on the rim of the shield
        const k = Math.max(0, Math.sin(f.t * 9)) * e;
        t.shLx = -0.75 * e; t.shLy = -1.0 * e; t.elL = -0.2 - 1.2 * e;
        t.shRx += (-0.9 - 0.25 * k - t.shRx) * e; t.elR += (-1.3 + 0.3 * k - t.elR) * e; t.shRy = 0.5 * e; t.aim = (t.aim ?? 0.55) + (0.9 - (t.aim ?? 0.55)) * e;
      }
      if (f.t >= dur) { v.fidget = null; v.fidgetIn = 4 + Math.random() * 9; }
    }
    return;
  }
  if (carry) return;
  // now and then: a scratch of the head, a stretch, hands on hips
  v.fidgetIn -= dt;
  if (!v.fidget && v.fidgetIn <= 0) v.fidget = { type: FIDGETS[Math.floor(Math.random() * FIDGETS.length)], t: 0 };
  if (v.fidget) {
    const f = v.fidget;
    f.t += dt;
    const dur = FIDGET_TIME[f.type] || 2.3, e = sm(f.t / 0.35) * sm((dur - f.t) / 0.4);
    if (f.type === 'scratch') {
      setL(t, 0.14, 0.82 + Math.sin(f.t * 15) * 0.02, -0.01 + Math.cos(f.t * 15) * 0.02, 1, 0.5, -0.1, e);
      t.headZ += 0.16 * e; t.headX += 0.1 * e;
    } else if (f.type === 'stretch') {
      t.shLx += (-2.75 - t.shLx) * e; t.elL += (-0.5 - t.elL) * e; t.shLz += 0.45 * e;
      if (!LOOK[v.kind].hold) { t.shRx += (-2.75 - t.shRx) * e; t.elR += (-0.5 - t.elR) * e; t.shRz -= 0.45 * e; t.aim = (t.aim ?? 0.55) - 1.2 * e; }
      t.spineX -= 0.22 * e; t.headX -= 0.25 * e; t.hipY += 0.008 * e;
    } else if (f.type === 'wave') {
      // a cheery wave to whoever is passing
      setL(t, 0.34 + Math.sin(f.t * 9) * 0.09, 0.84, 0.12, 1, -0.6, 0.1, e);
      t.headZ += 0.12 * e; t.headX -= 0.06 * e; t.hipY += 0.01 * e;
    } else if (f.type === 'yawn') {
      // a great yawn behind the hand, eyes screwed shut
      const big = sm((f.t - 0.3) / 0.5) * sm((dur - 0.3 - f.t) / 0.5);
      setL(t, 0.03, 0.66, 0.2, 1, -0.3, 0.2, e);
      t.headX -= 0.3 * big; t.spineX -= 0.12 * big; t.hipY += 0.014 * big; t.shRz -= 0.12 * big; t.headY *= 1 - e;
      v.shut = big > 0.4; v.open = big > 0.25;
    } else if (f.type === 'look') {
      // shading the eyes to look far off, one way and then the other
      const turn = Math.sin(f.t * 1.7) * 0.65 * e;
      setL(t, 0.1, 0.81, 0.15, 1, 0.3, 0.1, e);
      t.headY = t.headY * (1 - e) + turn; t.spineY = turn * 0.4; t.spineX += 0.07 * e; t.headX -= 0.05 * e; t.hipY += 0.012 * e;
    } else if (f.type === 'tap') {
      // a hand on the hip and a foot tapping
      const up = Math.max(0, Math.sin(f.t * 9.5)) * e;
      setL(t, 0.27, 0.0, 0.05, 1, 0, -0.6, e);
      leg(t, 'R', 0.11 * e, 0, -0.34 * up);
      t.headX += 0.03 * up; t.hipsZ += 0.04 * e; t.spineZ -= 0.05 * e;
    } else if (f.type === 'rock') {
      // rocking on the heels, pleased with the day
      const r = Math.sin(f.t * 4.2) * e;
      t.fwd = r * 0.025; t.spineX -= r * 0.05; t.hipY += Math.abs(r) * 0.012;
      t.anL = (t.anL || 0) - Math.max(0, r) * 0.12; t.anR = (t.anR || 0) - Math.max(0, r) * 0.12;
    } else {
      setL(t, 0.27, 0.0, 0.05, 1, 0, -0.6, e);
      t.spineX -= 0.06 * e;
    }
    if (f.t >= dur) { v.fidget = null; v.fidgetIn = 3 + Math.random() * 6; }
  }
}

const DRILL = ['roll', 'glance', 'stamp', 'rap'];
const BROW = -0.05; // how the brows tilt (negative: lower towards the nose)
const FIDGETS = ['scratch', 'stretch', 'hips', 'wave', 'rock', 'yawn', 'look', 'tap'];
const FIDGET_TIME = { hips: 3.4, yawn: 2.8, look: 3.7, tap: 3.2 };

// Flags the frame a blow lands (cycle position `at`), so the game can throw
// chips and shake whatever was hit. The game clears `v.struck` when it reads it.
function landed(v, u, ...ats) {
  if (v.lastU !== undefined) for (const at of ats) if (v.lastU < at && u >= at) v.struck = (v.struck || 0) + 1;
  v.lastU = u;
}

// Nobody works like a machine: every so often a worker straightens up and
// wipes their brow. Returns how far into that breather they are (0..1).
function breather(v, every = 9.5) {
  v.bias ??= Math.random() * every;
  const b = (v.actT + v.bias) % every;
  return sm((b - (every - 1.9)) / 0.35) * (1 - sm((b - (every - 0.45)) / 0.4));
}
function wipeBrow(t, w) {
  if (w < 0.003) return;
  t.spineX += (-0.06 - t.spineX) * w; t.spineY *= 1 - w; t.hipY += (HIP_Y - 0.02 - t.hipY) * w;
  t.headX += (-0.12 - t.headX) * w; t.headZ += 0.1 * w;
  t.grip *= 1 - w;
  const wave = Math.sin(clamp(w, 0, 1) * Math.PI) * 0.05;
  setL(t, 0.05 - wave, 0.735, 0.185, 1, -0.3, 0.3, w); // forearm across the forehead
  t.ikR *= 1 - w; t.shRx += (-0.1 - t.shRx) * w; t.elR += (-0.35 - t.elR) * w;
  if (t.aim !== null) t.aim += (0.9 - t.aim) * w;
}

// Kneeling to set cobbles: the left hand beds a stone, the mallet taps it home.
function animPave(v, t, dt) {
  v.phase += dt * 4.6;
  const u = frac(v.phase / TAU);
  const r = u < 0.25 ? strike((u / 0.25) * 0.9) * 0.55 : u < 0.5 ? strike(((u - 0.25) / 0.25) * 0.9) * 0.55 : strike((u - 0.5) / 0.5);
  landed(v, u, 0.84);
  const set = Math.sin(v.phase * 0.5) * 0.5 + 0.5; // the left hand shuffles the next stone into place
  t.hipY = HIP_Y - 0.4 - (1 - r) * 0.015; t.fwd = 0.02;
  leg(t, 'L', 0.25); leg(t, 'R', -0.22, 0, 1.15);
  t.spineX = 0.78 - r * 0.1; t.spineY = 0.1 + r * 0.14; t.hipsY = -0.1;
  t.headX = -0.18 - r * 0.1; t.headY = -0.1;
  setR(t, -0.19, 0.1 + r * 0.22, 0.4 - r * 0.2, -1, -0.2, -0.5);
  t.aim = 1.35 - r * 1.5;
  setL(t, 0.12 + set * 0.1, 0.02, 0.44 - set * 0.06, 1, -0.2, -0.4);
}

// Stooping to lift a load from the ground on the left and swing it up.
function animPickup(v, t, dur = 1.0) {
  const k = v.actT / dur;
  const down = sm(k / 0.36) * (1 - sm((k - 0.5) / 0.4));
  t.hipY = HIP_Y - 0.05 - down * 0.36; t.fwd = down * 0.05;
  leg(t, 'L', 0.2); leg(t, 'R', -0.16, 0, 0.15 + down * 0.5);
  t.spineX = 0.08 + down * 0.92; t.spineY = down * 0.6; t.hipsY = down * 0.25;
  t.headX = -down * 0.3; t.headY = down * 0.25;
  if (down > 0.02) {
    setL(t, 0.42, 0.2, 0.3, 1, -0.2, -0.5, down);
    setR(t, 0.18, 0.22, 0.42, -1, -0.2, -0.5, down);
  }
  t.sq = -0.03 * Math.sin(clamp((k - 0.5) / 0.3, 0, 1) * Math.PI); // the heave
  t.aim = 0.55;
}

function animWork(v, t, dt) {
  const kind = LOOK[v.kind].work || 'hammer';
  if (kind === 'fight') return animFight(v, t, dt);
  if (kind === 'chop') {
    // two-handed overhead blow: lean back as it rises, drop the whole body into the strike
    v.phase += dt * (v.kind === 'mason' ? 4.3 : 5.0);
    const u = frac(v.phase / TAU), r = strike(u), hit = u > 0.68 && u < 0.8 ? Math.sin(((u - 0.68) / 0.12) * Math.PI) : 0;
    landed(v, u, 0.68);
    t.hipY = HIP_Y - 0.07 - (1 - r) * 0.09; t.fwd = (1 - r) * 0.06;
    leg(t, 'L', 0.2); leg(t, 'R', -0.17, 0, 0.18);
    t.shRx = -0.5 - r * 2.2; t.elR = -0.9 + r * 0.4; t.shRz = 0.25;
    t.spineX = 0.46 - r * 0.66; t.spineY = 0.16 - r * 0.14; t.hipsY = -0.12;
    t.headX = -0.2 + r * 0.38; t.aim = 0.5 - r * 2.67;
    t.ikL = 1; t.grip = 1; t.gripZ = -0.13; t.lpx = 0.8; t.lpy = -0.5; t.lpz = 0.2;
    t.sq = -0.035 * hit;
  } else if (kind === 'hammer') {
    // crouched over the work: two quick taps and a big one, the free hand steadying
    v.phase += dt * 4.2;
    const u = frac(v.phase / TAU);
    const r = u < 0.2 ? strike((u / 0.2) * 0.9) * 0.5 : u < 0.4 ? strike(((u - 0.2) / 0.2) * 0.9) * 0.5 : strike((u - 0.4) / 0.6);
    landed(v, u, 0.81);
    t.hipY = HIP_Y - 0.15 - (1 - r) * 0.02;
    leg(t, 'L', 0.2); leg(t, 'R', -0.14, 0, 0.25);
    t.spineX = 0.5 - r * 0.12; t.spineY = 0.2 + r * 0.12; t.headX = 0.12 - r * 0.2;
    t.shRx = -0.75 - r * 0.95; t.elR = -1.0 - r * 0.75; t.shRz = 0.1; t.aim = 0.25 - r * 2.12;
    t.shLx = -0.95; t.elL = -0.75; t.shLz = -0.2;
  } else if (kind === 'scythe') {
    // wide sweeps from the hips, both hands on the snath, a half-step with each one
    v.phase += dt * 3.6;
    const a = Math.sin(v.phase - 0.55 * Math.sin(v.phase)), da = Math.cos(v.phase);
    t.hipY = HIP_Y - 0.1;
    leg(t, 'L', 0.18 + a * 0.06, Math.max(0, da) * 0.025); leg(t, 'R', -0.15 - a * 0.06);
    t.hipsY = a * 0.25; t.spineY = a * 0.7; t.spineX = 0.34; t.spineZ = -a * 0.06;
    t.headY = -a * 0.45; t.headX = 0.12;
    t.shRx = -0.8 + a * 0.1; t.elR = -0.4; t.shRz = 0.3; t.aim = 0.92;
    t.ikL = 1; t.grip = 1; t.gripZ = -0.3; t.lpx = 1; t.lpy = -0.4; t.lpz = 0;
  } else {
    // sawing: long strokes driven from the legs and back
    v.phase += dt * 6.4;
    const p = Math.sin(v.phase);
    t.hipY = HIP_Y - 0.1 + p * 0.012;
    leg(t, 'L', 0.22 + p * 0.03); leg(t, 'R', -0.18 + p * 0.03, 0, 0.15);
    t.spineX = 0.4 + p * 0.1; t.spineY = p * 0.2 + 0.1; t.headX = 0.05 - p * 0.05;
    t.shRx = -0.55 - p * 0.5; t.elR = -1.3 + p * 0.55; t.shRz = 0.12; t.aim = 0.15;
    t.shLx = -0.9; t.elL = -0.7; t.shLz = -0.25;
  }
}

// Cut and parry: the weapon whips up and back, then comes down across the body
// with the whole trunk behind it; the shield (if any) stays up in front.
function animSlash(v, t, dt) {
  const L = LOOK[v.kind];
  v.phase += dt * 5.2;
  const u = frac(v.phase / TAU), r = strike(u), hit = u > 0.68 && u < 0.82 ? Math.sin(((u - 0.68) / 0.14) * Math.PI) : 0;
  if (v.lastU !== undefined && u < v.lastU - 0.5) v.cut = (v.cut || 0) + 1;
  const sweep = !v.horse && ((v.cut || 0) + Math.floor(v.seed * 3)) % 3 === 1;
  landed(v, u, 0.68);
  t.hipY = HIP_Y - 0.1 - (1 - r) * 0.05; t.fwd = (1 - r) * 0.1 - r * 0.03;
  leg(t, 'L', 0.24 + (1 - r) * 0.06); leg(t, 'R', -0.22, 0, 0.25 + (1 - r) * 0.2);
  t.spineX = 0.3 - r * 0.38; t.spineY = -0.5 + r * 0.95; t.hipsY = -0.2 + r * 0.15;
  t.headY = 0.35 - r * 0.6; t.headX = -0.05;
  t.shRx = -0.75 - r * 2.0; t.elR = -0.35 - r * 1.1; t.shRz = -0.25 + r * 0.1;
  t.aim = 1.45 - r * 2.2; t.toolZ = 0;
  if (L.shield) { t.shLx = -0.8 + hit * 0.15; t.shLy = -1.2; t.elL = -1.45; t.shLz = -0.1; }
  else { t.shLx = 0.3 - r * 0.9; t.elL = -0.9; t.shLz = 0.35; } // the free arm swings for balance
  if (sweep) {
    // a flat cut: wound up wide on the weapon side, then swept across the body
    t.shRx = -1.2 - r * 0.2; t.shRz = -0.12 - r * 1.1; t.shRy = 0.75 - r * 1.35; t.elR = -0.5 - r * 0.55;
    t.aim = 1.4 - r * 0.25; t.toolZ = -0.5 * r;
    t.spineY = -0.8 + r * 1.4; t.spineZ = 0.14 - r * 0.24; t.spineX = 0.2 - r * 0.1; t.hipsY = -0.3 + r * 0.3;
  }
  t.sq = -0.03 * hit;
}

// Nock, draw to the cheek, hold a breath, loose. The archer stands side-on
// with the bow arm out; a crossbow is shouldered, shot and spanned again.
function animShoot(v, t, dt) {
  const L = LOOK[v.kind];
  v.phase += dt * 2.6;
  const u = frac(v.phase / TAU);
  if (L.tool === 'crossbow') {
    const up = sm(u / 0.18) * (1 - sm((u - 0.62) / 0.12)), kick = u > 0.5 && u < 0.6 ? Math.sin(((u - 0.5) / 0.1) * Math.PI) : 0;
    landed(v, u, 0.5);
    t.hipY = HIP_Y - 0.06 - (1 - up) * 0.1; leg(t, 'L', 0.22); leg(t, 'R', -0.2, 0, 0.2);
    t.spineX = 0.08 + (1 - up) * 0.5 - kick * 0.08; t.spineY = -0.3 * up; t.headY = 0.25 * up; t.headX = (1 - up) * 0.25;
    t.shRx = -0.5 - up * 0.95; t.elR = -1.25 + up * 0.3; t.shRz = -0.1; t.aim = (1 - up) * 1.1 - kick * 0.12;
    setL(t, 0, 0.3, 0.3, 1, -0.5, 0.1); t.grip = 1; t.gripZ = 0.4 - (1 - up) * 0.25; t.gripY = -0.03;
    return;
  }
  const raise = sm(u / 0.2) * (1 - sm((u - 0.8) / 0.18));
  const draw = sm((u - 0.2) / 0.3) * (u < 0.66 ? 1 : 0), snap = u >= 0.66 && u < 0.76 ? 1 - (u - 0.66) / 0.1 : 0;
  landed(v, u, 0.66);
  t.hipY = HIP_Y - 0.06; leg(t, 'L', -0.12, 0, 0.15); leg(t, 'R', 0.16);
  // bow shoulder (the right) leads towards the target; the chest opens as the string comes back
  t.hipsY = 0.3 * raise; t.spineY = 0.25 * raise + 0.3 * draw; t.headY = -(0.5 * raise + 0.3 * draw); t.spineX = -0.05 * draw;
  t.shRx = -0.12 - raise * 1.42; t.elR = -0.5 + raise * 0.42; t.shRz = -0.2 - raise * 0.25 - draw * 0.3;
  t.aim = 0.0 - snap * 0.12; t.toolZ = 0;
  // the string hand: from the bow back to the cheek, then flung open
  const pull = draw + snap * 0.25;
  setL(t, -0.02 + snap * 0.2, 0.6, 0.13 - snap * 0.1, 1, -0.2, -0.6, raise);
  t.grip = raise * (1 - pull); t.gripZ = -0.05; t.gripY = 0.02;
}

function animFight(v, t, dt) {
  const style = LOOK[v.kind].fight;
  if (style === 'slash') return animSlash(v, t, dt);
  if (style === 'shoot') return animShoot(v, t, dt);
  const two = !LOOK[v.kind].shield;
  // behind the shield: draw the spear back, lunge, hold, recover
  v.phase += dt * 4.4;
  const u = frac(v.phase / TAU);
  const wind = sm((u - 0.38) / 0.18) * (1 - sm((u - 0.58) / 0.07));
  const th = sm((u - 0.58) / 0.07) * (1 - sm((u - 0.8) / 0.2));
  t.hipY = HIP_Y - 0.11 + Math.sin(v.phase * 2) * 0.012 - th * 0.05; t.fwd = th * 0.16 - wind * 0.04;
  leg(t, 'L', 0.26 + th * 0.12); leg(t, 'R', -0.24, 0, 0.3 + th * 0.2);
  t.spineX = 0.16 + th * 0.26 - wind * 0.08; t.spineY = -0.42 - wind * 0.25 + th * 0.75; t.hipsY = -0.25 + th * 0.2;
  t.headY = 0.35 + wind * 0.2 - th * 0.5; t.headX = -0.05;
  t.shLx = -0.75 + th * 0.2; t.shLy = -1.25; t.elL = -1.45; t.shLz = -0.1; // shield across the body
  t.shRx = 0.25 + wind * 0.55 - th * 1.65; t.elR = -1.0 + th * 0.85; t.shRz = -0.2;
  t.aim = 1.5 - wind * 0.12; t.toolZ = 0;
  if (two) { t.shLy = 0; setL(t, 0, 0.3, 0.35, 1, -0.4, 0); t.grip = 1; t.gripY = 0.5; t.gripZ = 0.05; } // both hands on the shaft
}

// Fishing: the rod held out over the water, a patient sway, and now and then a strike.
function animFishing(v, t, dt) {
  v.phase += dt * 1.2;
  const u = frac(v.phase / (TAU * 2)), tug = u > 0.86 ? Math.sin(((u - 0.86) / 0.14) * Math.PI) : 0;
  t.hipY = HIP_Y - 0.03; leg(t, 'L', 0.1); leg(t, 'R', -0.08);
  t.spineX = 0.1 - tug * 0.25; t.spineY = Math.sin(v.phase * 0.5) * 0.08; t.headX = 0.12 - tug * 0.2;
  t.shRx = -0.75 - tug * 0.5 + Math.sin(v.phase) * 0.03; t.elR = -0.75 - tug * 0.45; t.shRz = -0.1;
  t.aim = -0.38 - tug * 0.55 + Math.sin(v.phase) * 0.03; t.toolZ = 0;
  setL(t, 0, 0.3, 0.3, 1, -0.5, 0); t.grip = 1; t.gripZ = 0.26; t.gripY = 0;
  if (v.actT < 1.3) {
    // the cast: rod swept back over the shoulder, then whipped out over the water
    const k = v.actT / 1.3, back = sm(k / 0.4) * (1 - sm((k - 0.5) / 0.14)), thru = sm((k - 0.5) / 0.14) * (1 - sm((k - 0.7) / 0.3));
    t.shRx += -1.6 * back - 0.35 * thru; t.elR += -0.5 * back + 0.4 * thru; t.aim += -1.9 * back + 0.5 * thru;
    t.spineX += -0.22 * back + 0.25 * thru; t.spineY += 0.3 * back - 0.2 * thru; t.fwd = thru * 0.06;
    t.grip = 1 - back;
  }
}

// Shovelling (or forking hay): drive the blade in, lever it back, swing the load aside.
function animDig(v, t, dt) {
  const up = LOOK[v.kind].hold === 'upright' ? HP : 0; // staffs and forks are modelled standing up
  v.phase += dt * 3.3;
  const u = frac(v.phase / TAU);
  const push = sm(u / 0.22) * (1 - sm((u - 0.32) / 0.14));
  const toss = sm((u - 0.42) / 0.2) * (1 - sm((u - 0.78) / 0.2));
  landed(v, u, 0.22);
  t.hipY = HIP_Y - 0.08 - push * 0.11; t.fwd = push * 0.05;
  leg(t, 'L', 0.24, 0, 0); leg(t, 'R', -0.17, 0, 0.2 + push * 0.15);
  t.spineX = 0.3 + push * 0.36 - toss * 0.14; t.spineY = 0.12 - toss * 0.8; t.hipsY = -toss * 0.3;
  t.headX = 0.12 - toss * 0.05; t.headY = -toss * 0.25;
  t.shRx = -0.45 + push * 0.25 + toss * 0.18; t.elR = -0.95 + push * 0.55 + toss * 0.28; t.shRz = 0.12 - toss * 0.1;
  t.aim = up + 0.95 + push * 0.32 - toss * 0.72;
  t.ikL = 1; t.grip = 1; t.lpx = 1; t.lpy = -0.4; t.lpz = 0;
  if (up) { t.gripY = 0.42; t.gripZ = 0.04; } else { t.gripZ = 0.38; t.gripY = 0; }
  t.sq = -0.02 * push;
}

// Broadcasting seed (or feed): slow steps, a hand dipped in the bag and flung wide.
function animScatter(v, t, dt) {
  v.phase += dt * 3.1;
  const u = frac(v.phase / TAU), s = Math.sin(v.phase * 0.5), c = Math.cos(v.phase * 0.5);
  const cast = sm((u - 0.12) / 0.26) * (1 - sm((u - 0.5) / 0.3));
  const dip = sm((u - 0.72) / 0.12) * (1 - sm((u - 0.92) / 0.08));
  landed(v, u, 0.3);
  t.hipY = HIP_Y - 0.03 - Math.abs(s) * 0.012;
  leg(t, 'L', s * 0.13, Math.max(0, c) * 0.035); leg(t, 'R', -s * 0.13, Math.max(0, -c) * 0.035);
  t.spineX = 0.08 + dip * 0.1; t.spineY = 0.3 - cast * 0.75; t.hipsY = -cast * 0.12;
  t.headY = 0.15 - cast * 0.45; t.headX = 0.05 + dip * 0.15;
  // the left hand: from the bag at the right hip, out and across in a wide arc
  setL(t, -0.1 + cast * 0.86, 0.08 + cast * 0.36 - dip * 0.04, 0.24 + Math.sin(cast * Math.PI) * 0.26 - cast * 0.08, 1, -0.4, -0.3);
  if (LOOK[v.kind].hold === 'upright') restTool(v, t); // a staff stays planted in the other hand
  else { setR(t, -0.2, 0.06, 0.2, -1, -0.2, -0.5); t.aim = 0.55; } // holding the bag open
}

// Kneeling to plant: scoop a hollow, set the sapling, pat the earth down around it.
function animPlant(v, t, dt) {
  v.phase += dt * 4.6;
  const u = frac(v.phase / TAU), a = Math.max(0, Math.sin(v.phase)), b = Math.max(0, -Math.sin(v.phase));
  landed(v, u, 0.25);
  t.hipY = HIP_Y - 0.4 - a * 0.01; t.fwd = 0.02;
  leg(t, 'L', 0.25); leg(t, 'R', -0.22, 0, 1.15);
  t.spineX = 0.8 + a * 0.05; t.spineY = Math.sin(v.phase * 0.5) * 0.14; t.hipsY = -0.1;
  t.headX = -0.2; t.headY = -Math.sin(v.phase * 0.5) * 0.1;
  setL(t, 0.13, 0.03 + b * 0.11, 0.42, 1, -0.2, -0.4);
  setR(t, -0.13, 0.03 + a * 0.11, 0.42, -1, -0.2, -0.4);
  t.aim = 1.3;
}

// Picking: reach into the vine, twist a bunch free, drop it in the basket.
function animPick(v, t, dt) {
  v.phase += dt * 3.0;
  const u = frac(v.phase / TAU), side = Math.sin(v.phase * 0.21 + v.seed * 6) * 0.14;
  const out = sm(u / 0.28) * (1 - sm((u - 0.45) / 0.18)), drop = sm((u - 0.58) / 0.15) * (1 - sm((u - 0.86) / 0.14));
  landed(v, u, 0.4);
  t.hipY = HIP_Y - 0.05 - out * 0.05 - drop * 0.02; leg(t, 'L', 0.15); leg(t, 'R', -0.11);
  t.spineX = 0.12 + out * 0.3; t.spineY = side - drop * 0.4; t.headX = 0.05 + out * 0.12 + drop * 0.25; t.headY = side - drop * 0.35;
  setL(t, 0.16 + side - drop * 0.4, 0.22 + out * 0.16 - drop * 0.28, 0.3 + out * 0.22 - drop * 0.12, 1, -0.3, -0.4);
  t.shRx = -0.22 - drop * 0.15; t.elR = -0.5; t.shRz = -0.1; t.aim = 0; // the basket hangs level
}

// The innkeeper at the door: a tankard raised to passers-by and a big wave.
function animServe(v, t, dt) {
  v.phase += dt * 2.2;
  v.clock += dt;
  const u = frac(v.phase / TAU), up = sm(u / 0.2) * (1 - sm((u - 0.7) / 0.25)), wave = Math.sin(v.clock * 9) * 0.16 * up;
  const w = Math.sin(v.clock * 0.9);
  t.hipY = HIP_Y - 0.015 - up * 0.01 + Math.abs(Math.sin(v.clock * 4.4)) * 0.02 * up; t.sway = w * 0.02; t.hipsZ = w * 0.05; t.spineZ = -w * 0.06;
  leg(t, 'L', 0.05); leg(t, 'R', -0.05);
  t.spineX = -0.06 * up; t.spineY = w * 0.25; t.headY = w * 0.3; t.headX = -0.12 * up;
  t.shRx = -0.5 - up * 1.5; t.elR = -1.2 + up * 0.5; t.shRz = -0.2 - up * 0.2; t.aim = 0; // the mug stays upright
  t.shLx = 0.04 - up * 2.6; t.elL = -0.3 - up * 0.4 + wave; t.shLz = 0.13 + up * 0.5;
}

// Binding a sheaf: stoop, sweep the cut corn together with both arms, a twist of straw round it, and up.
function animBind(v, t) {
  const k = clamp(v.actT / 2.2, 0, 1);
  const down = sm(k / 0.22) * (1 - sm((k - 0.7) / 0.25));
  const gather = sm((k - 0.12) / 0.3), tie = k > 0.42 && k < 0.72 ? Math.sin((k - 0.42) * 42) : 0;
  t.hipY = HIP_Y - 0.05 - down * 0.34; t.fwd = down * 0.06;
  leg(t, 'L', 0.2); leg(t, 'R', -0.17, 0, 0.15 + down * 0.5);
  t.spineX = 0.08 + down * 0.9; t.spineY = tie * 0.06; t.headX = -down * 0.25;
  const wide = (1 - gather) * 0.3;
  if (down > 0.02) {
    setL(t, 0.1 + wide, 0.2 + tie * 0.03, 0.4 - wide * 0.3, 1, -0.2, -0.5, down);
    setR(t, -0.1 - wide, 0.2 - tie * 0.03, 0.4 - wide * 0.3, -1, -0.2, -0.5, down);
  }
  t.sq = -0.03 * Math.sin(clamp((k - 0.72) / 0.25, 0, 1) * Math.PI); // the heave
}

// ---- at the bench, block or anvil outside the workshop (it stands just in front)

// The smith: two ringing taps and a full blow, tongs steadying the billet on the anvil.
function animForge(v, t, dt) {
  const w = breather(v);
  v.phase += dt * 4.3 * (1 - w);
  const u = frac(v.phase / TAU);
  const r = u < 0.2 ? strike((u / 0.2) * 0.9) * 0.42 : u < 0.4 ? strike(((u - 0.2) / 0.2) * 0.9) * 0.42 : strike((u - 0.4) / 0.6);
  const hit = u > 0.8 && u < 0.9 ? Math.sin(((u - 0.8) / 0.1) * Math.PI) : 0;
  landed(v, u, 0.151, 0.351, 0.808);
  t.hipY = HIP_Y - 0.09 - (1 - r) * 0.035; t.fwd = 0.03 + (1 - r) * 0.02;
  leg(t, 'L', 0.22); leg(t, 'R', -0.18, 0, 0.2);
  t.spineX = 0.36 - r * 0.2; t.spineY = 0.12 + r * 0.26; t.hipsY = -0.08;
  t.headX = 0.2 - r * 0.2; t.headY = -r * 0.12;
  setR(t, -0.13 - r * 0.05, 0.0 + r * 0.5, 0.33 - r * 0.2, -1, -0.1, -0.6);
  t.aim = 0.32 - r * 2.0;
  setL(t, 0.15, -0.03, 0.4, 1, -0.3, -0.4); // tongs hand
  t.sq = -0.03 * hit;
  wipeBrow(t, w);
}

// Sawing a board on the horse: one hand pinning it, long strokes from the shoulder and the back.
function animSaw(v, t, dt) {
  const w = breather(v, 8);
  v.phase += dt * 7.2 * (1 - w);
  const p = Math.sin(v.phase), u = frac(v.phase / TAU);
  landed(v, u, 0.02);
  t.hipY = HIP_Y - 0.1 + p * 0.012; t.fwd = 0.04 + p * 0.025;
  leg(t, 'L', 0.27); leg(t, 'R', -0.2, 0, 0.2);
  t.spineX = 0.44 + p * 0.07; t.spineY = -0.16 + p * 0.2; t.hipsY = p * 0.06;
  t.headX = 0.18; t.headY = 0.1 - p * 0.1;
  setR(t, -0.15, 0.07 - p * 0.05, 0.27 + p * 0.14, -1, -0.3, -0.6);
  t.aim = 0.55 + p * 0.07;
  setL(t, 0.2, -0.01, 0.41, 1, -0.3, -0.4);
  wipeBrow(t, w);
}

// The butcher: quick, sure chops of the cleaver, the other hand feeding the joint along the block.
function animCleave(v, t, dt) {
  const w = breather(v, 11);
  v.phase += dt * 6.2 * (1 - w);
  const u = frac(v.phase / TAU), r = strike(u) * 0.75, hit = u > 0.68 && u < 0.8 ? Math.sin(((u - 0.68) / 0.12) * Math.PI) : 0;
  const feed = Math.sin(v.phase * 0.25) * 0.5 + 0.5;
  landed(v, u, 0.68);
  t.hipY = HIP_Y - 0.07 - hit * 0.02; t.fwd = 0.03;
  leg(t, 'L', 0.2); leg(t, 'R', -0.16, 0, 0.15);
  t.spineX = 0.34 - r * 0.14; t.spineY = 0.1 + r * 0.16; t.headX = 0.24 - r * 0.12;
  setR(t, -0.1 - r * 0.04, 0.0 + r * 0.4, 0.34 - r * 0.12, -1, -0.1, -0.6);
  t.aim = 0.4 - r * 1.7;
  setL(t, 0.1 + feed * 0.08, -0.03, 0.41, 1, -0.3, -0.4);
  t.sq = -0.025 * hit;
  wipeBrow(t, w);
}

// The baker kneading: weight rocked forward through the heels of both hands, then a fold and a slap.
function animKnead(v, t, dt) {
  const w = breather(v, 10);
  v.phase += dt * 5.4 * (1 - w);
  const c = v.phase / TAU, u = frac(c), slap = (c | 0) % 4 === 3;
  const p = Math.sin(v.phase), q = Math.cos(v.phase);
  const up = slap ? Math.sin(clamp(u / 0.7, 0, 1) * Math.PI) : 0;
  landed(v, u, slap ? 0.72 : 2);
  t.hipY = HIP_Y - 0.08 - Math.max(0, p) * 0.03; t.fwd = 0.04 + p * 0.04;
  leg(t, 'L', 0.13, 0, Math.max(0, p) * 0.1); leg(t, 'R', -0.12, 0, 0.1 + Math.max(0, p) * 0.22);
  t.spineX = 0.42 + p * 0.12 - up * 0.16; t.spineY = q * 0.12; t.hipsZ = q * 0.03;
  t.headX = 0.2; t.headZ = q * 0.07;
  setL(t, 0.11, 0.0 - Math.max(0, p) * 0.03 + up * 0.2, 0.34 + p * 0.09 + q * 0.02, 1, -0.2, -0.5);
  setR(t, -0.11, 0.0 - Math.max(0, p) * 0.03 + up * 0.26, 0.34 + p * 0.09 - q * 0.02, -1, -0.2, -0.5);
  wipeBrow(t, w);
}

// The tanner: long two-handed draws of the knife down the stretched hide.
function animScrape(v, t, dt) {
  const w = breather(v, 10.5);
  v.phase += dt * 3.6 * (1 - w);
  const u = frac(v.phase / TAU), d = u < 0.62 ? sm(u / 0.62) : 1 - sm((u - 0.62) / 0.38), off = u < 0.62 ? 0 : Math.sin(((u - 0.62) / 0.38) * Math.PI);
  const side = Math.sin(v.phase * 0.2) * 0.1;
  landed(v, u, 0.08);
  t.hipY = HIP_Y - 0.04 - d * 0.13; t.fwd = 0.04 - off * 0.03;
  leg(t, 'L', 0.2); leg(t, 'R', -0.17, 0, 0.15 + d * 0.22);
  t.spineX = 0.14 + d * 0.3; t.spineY = side; t.headX = -0.08 + d * 0.22;
  setR(t, -0.1 + side, 0.5 - d * 0.36, 0.36 + d * 0.06 - off * 0.07, -1, -0.3, -0.4);
  t.aim = 1.15;
  setL(t, 0.1 + side, 0.5 - d * 0.36, 0.36 + d * 0.06 - off * 0.07, 1, -0.3, -0.4);
  wipeBrow(t, w);
}

// The smelter: tongs into the casting bed, a bright bar lifted out, swung round and quenched in the tub.
function animStoke(v, t, dt) {
  const w = breather(v, 12);
  v.phase += dt * 2.3 * (1 - w);
  const u = frac(v.phase / TAU);
  const dip = sm(u / 0.16) * (1 - sm((u - 0.28) / 0.12));
  const turn = sm((u - 0.36) / 0.16) * (1 - sm((u - 0.82) / 0.15));
  const dunk = sm((u - 0.54) / 0.08) * (1 - sm((u - 0.72) / 0.09));
  landed(v, u, 0.6);
  t.hipY = HIP_Y - 0.1 - dip * 0.17 - dunk * 0.1; t.fwd = dip * 0.06;
  leg(t, 'L', 0.24); leg(t, 'R', -0.18, 0, 0.2 + dip * 0.2);
  t.spineX = 0.26 + dip * 0.42 + dunk * 0.22; t.spineY = -turn * 0.95; t.hipsY = -turn * 0.3;
  t.headX = 0.16 - turn * 0.1; t.headY = -turn * 0.2 + dip * 0.05;
  setR(t, -0.12, 0.18 - dip * 0.12 - dunk * 0.1, 0.38, -1, -0.3, -0.5);
  t.aim = 0.5 + dip * 0.35 + dunk * 0.45;
  t.ikL = 1; t.grip = 1; t.gripZ = 0.1; t.gripY = 0; t.lpx = 1; t.lpy = -0.4; t.lpz = -0.2;
  wipeBrow(t, w);
}

// The miller: a scoop dug into the open sack, lifted, and let run back to judge the grind.
function animScoop(v, t, dt) {
  const w = breather(v, 11);
  v.phase += dt * 2.7 * (1 - w);
  const u = frac(v.phase / TAU);
  const dip = sm(u / 0.2) * (1 - sm((u - 0.28) / 0.14));
  const lift = sm((u - 0.36) / 0.2) * (1 - sm((u - 0.86) / 0.14));
  const pour = sm((u - 0.56) / 0.1) * (1 - sm((u - 0.8) / 0.1));
  landed(v, u, 0.6);
  t.hipY = HIP_Y - 0.06 - dip * 0.13; t.fwd = 0.02 + dip * 0.04;
  leg(t, 'L', 0.2); leg(t, 'R', -0.16, 0, 0.15 + dip * 0.2);
  t.spineX = 0.22 + dip * 0.42 - lift * 0.1; t.spineY = 0.08 + lift * 0.1; t.headX = 0.2 - lift * 0.05; t.headZ = pour * 0.1;
  setR(t, -0.1, 0.06 - dip * 0.14 + lift * 0.15, 0.36 + dip * 0.05 - lift * 0.03, -1, -0.3, -0.5);
  t.aim = 0.35 + dip * 0.6 - lift * 0.55 + pour * 1.25;
  setL(t, 0.16, 0.0 - dip * 0.1 + lift * 0.06, 0.37, 1, -0.3, -0.4);
  wipeBrow(t, w);
}

// Struck down. On foot: a stagger, the knees go, and over backwards (or on
// to the face), limbs loose. A rider's horse goes down on its side with him.
function animDie(v, t) {
  const k = v.actT, back = v.seed < 0.7 ? 1 : -1;
  v.open = k < 0.8;
  const stag = sm(k / 0.22), fall = sm((k - 0.2) / 0.55), down = fall * fall, land = k > 0.75 ? Math.exp(-(k - 0.75) * 7) * Math.sin((k - 0.75) * 22) * 0.05 : 0;
  if (v.horse) {
    t.fallZ = (v.seed < 0.5 ? 1 : -1) * down * 1.5;
    t.spineX = -0.2 * stag; t.headX = -0.3 * stag; t.spineZ = down * 0.3;
    t.shLx = -0.6 * stag; t.shLz = 0.9 * stag; t.shRx = -0.4 * stag; t.shRz = -0.9 * stag; t.elL = -0.5; t.elR = -0.4;
    t.aim = 1.2;
    return;
  }
  t.fallX = -back * (down * 1.52 + land);
  t.lift = down * 0.13;
  t.hipY = HIP_Y - stag * 0.1 + down * 0.06; t.fwd = -back * stag * 0.08 * (1 - down);
  t.spineX = -back * stag * 0.35 * (1 - down * 0.8); t.headX = -back * (stag * 0.4 - down * 0.25); t.headZ = down * 0.3;
  t.spineZ = down * 0.12 * (v.seed - 0.5) * 4;
  // arms flung wide, then slack on the ground; one knee drawn up
  t.shLx = -0.9 * stag * (1 - down) - down * 0.2; t.shLz = 0.5 * stag + down * 0.75; t.elL = -0.9 + down * 0.5;
  t.shRx = -0.7 * stag * (1 - down) - down * 0.15; t.shRz = -0.5 * stag - down * 0.6; t.elR = -0.8 + down * 0.45;
  t.hipLx = -0.25 * stag - down * 0.5 * back; t.knL = 0.5 * stag + down * 0.55; t.hipLz = down * 0.18;
  t.hipRx = 0.1 * stag; t.knR = 0.3 * stag * (1 - down) + 0.06; t.hipRz = -down * 0.14;
  t.anL = t.anR = 0.5 * down;
  t.aim = 1.4;
}

// Storming in: the run, with the weapon brought down to the charge and a yell on the lips.
function animCharge(v, t, dt, speed) {
  animWalk(v, t, dt, speed, null);
  const L = LOOK[v.kind], bounce = Math.sin(v.phase * 2) * 0.04;
  t.spineX += 0.14; t.headX -= 0.12;
  if (L.fight === 'thrust') {
    // levelled, both hands if there is no shield
    t.shRx = -0.55 + bounce; t.elR = -0.9; t.shRz = -0.12; t.aim = 1.5; t.toolZ = 0;
    if (!L.shield) { setL(t, 0, 0.3, 0.35, 1, -0.4, 0); t.grip = 1; t.gripY = 0.5; t.gripZ = 0.05; }
  } else if (L.fight === 'slash') {
    // blade back over the shoulder, ready to come down
    t.shRx = -2.1 + bounce; t.elR = -1.2; t.shRz = -0.3; t.aim = -0.9; t.toolZ = 0;
  }
  if (L.shield) { t.shLx = -0.75; t.shLy = -1.15; t.elL = -1.4; t.shLz = -0.1; }
}

function animCheer(v, t, dt) {
  // crouch, leap with both arms thrown up, land with a squash
  v.phase += dt * 5.6;
  const u = frac(v.phase / TAU);
  const crouch = sm(u / 0.2) * (1 - sm((u - 0.2) / 0.1)) + sm((u - 0.72) / 0.08) * (1 - sm((u - 0.8) / 0.2)) * 0.7;
  const air = u > 0.28 && u < 0.72 ? Math.sin(((u - 0.28) / 0.44) * Math.PI) : 0;
  const up = sm((u - 0.15) / 0.2) * (1 - sm((u - 0.85) / 0.15) * 0.5);
  t.hipY = HIP_Y - 0.02 - crouch * 0.14; t.lift = air * 0.26; t.sq = -crouch * 0.06 + air * 0.04;
  leg(t, 'L', 0.03, 0, air * 0.5); leg(t, 'R', -0.03, 0, air * 0.5);
  if (air > 0) { t.knL += air * 0.5; t.knR += air * 0.35; t.hipLx -= air * 0.3; }
  v.open = up > 0.5; // a good loud hurrah
  const wave = Math.sin(v.phase * 3) * 0.18;
  t.shLx = 0.04 - up * 2.85; t.elL = -0.3 - up * 0.3 + wave * up; t.shLz = 0.13 + up * 0.45;
  t.shRx = 0.04 - up * 2.85; t.elR = -0.3 - up * 0.3 - wave * up; t.shRz = -0.13 - up * 0.45;
  t.spineX = 0.03 + crouch * 0.25 - air * 0.18; t.headX = -up * 0.3 + crouch * 0.2;
  t.spineY = Math.sin(v.phase) * 0.12 * up;
  t.aim = LOOK[v.kind].hold === 'upright' ? 0.1 : 0.55 - up * 2.2;
}

const BRIMMED = { straw: 1, kettle: 1 };
const NO_TOOL = { pickup: 1, take: 1, putdown: 1, sow: 1, plant: 1, knead: 1, bind: 1 }; // the tool is set down for these
const BRISK = { work: 1, fight: 1, pave: 1, dig: 1, forge: 1, cleave: 1, saw: 1, die: 1 };
const BENCH = { forge: animForge, saw: animSaw, cleave: animCleave, knead: animKnead, scrape: animScrape, stoke: animStoke, scoop: animScoop };
const _d = new THREE.Vector3(), _pl = new THREE.Vector3(), _xx = new THREE.Vector3(), _yy = new THREE.Vector3(), _zz = new THREE.Vector3();
const _tg = new THREE.Vector3(), _gp = new THREE.Vector3(), _pole = new THREE.Vector3();
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion();

// Turn a shoulder and elbow so the hand reaches `target` (spine space), with
// the elbow swung towards `pole`; `w` blends from the jointed pose.
function reach(sh, el, target, pole, w) {
  _d.copy(target).sub(sh.position);
  const D = clamp(_d.length(), 0.1, UPPER + FORE - 0.004);
  _d.normalize();
  _pl.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_pl.lengthSq() < 1e-6) _pl.set(_d.y, -_d.x, 0);
  _pl.normalize();
  const A = Math.acos(clamp((UPPER * UPPER + D * D - FORE * FORE) / (2 * UPPER * D), -1, 1));
  _yy.copy(_d).multiplyScalar(-Math.cos(A)).addScaledVector(_pl, -Math.sin(A)); // upper arm runs along -y
  _zz.copy(_d).multiplyScalar(Math.sin(A)).addScaledVector(_pl, -Math.cos(A)); // the way the forearm folds
  _xx.crossVectors(_yy, _zz);
  sh.quaternion.slerp(_q.setFromRotationMatrix(_m4.makeBasis(_xx, _yy, _zz)), w);
  const k = Math.acos(clamp((UPPER * UPPER + FORE * FORE - D * D) / (2 * UPPER * FORE), -1, 1));
  el.rotation.x += (-(Math.PI - k) - el.rotation.x) * w;
}

function applyPose(v) {
  const j = v.j, p = v.pose, [gx, gy] = v.build;
  v.root.position.y = p.lift * S + (v.seat || 0);
  v.frame.rotation.set(p.fallX, 0, p.fallZ);
  v.root.scale.set(S * gx * (1 - p.sq * 0.5), S * gy * (1 + p.sq), S * gx * (1 - p.sq * 0.5));
  j.hips.position.set(p.sway, p.hipY, p.fwd);
  j.hips.rotation.set(0, p.hipsY, p.hipsZ);
  j.spine.rotation.set(p.spineX, p.spineY, p.spineZ);
  j.head.rotation.set(p.headX, p.headY, p.headZ);
  j.shL.rotation.set(p.shLx, p.shLy, p.shLz); j.elL.rotation.x = p.elL;
  j.shR.rotation.set(p.shRx, p.shRy, p.shRz); j.elR.rotation.x = p.elR;
  j.hipL.rotation.set(p.hipLx, 0, p.hipLz); j.knL.rotation.x = p.knL; j.anL.rotation.x = p.anL;
  j.hipR.rotation.set(p.hipRx, 0, p.hipRz); j.knR.rotation.x = p.knR; j.anR.rotation.x = p.anR;
  j.tool.rotation.set(p.toolX, 0, p.toolZ);
  if (p.ikR > 0.003) reach(j.shR, j.elR, _tg.set(p.rx, p.ry, p.rz), _pole.set(p.rpx, p.rpy, p.rpz), Math.min(1, p.ikR));
  if (p.ikL > 0.003) {
    _tg.set(p.lx, p.ly, p.lz);
    if (p.grip > 0.003) {
      // second hand on the tool, wherever the right arm has swung it
      j.shR.updateMatrix(); j.elR.updateMatrix(); j.tool.updateMatrix();
      _gp.set(0, p.gripY, p.gripZ).applyMatrix4(j.tool.matrix).applyMatrix4(j.elR.matrix).applyMatrix4(j.shR.matrix);
      _tg.lerp(_gp, Math.min(1, p.grip));
    }
    reach(j.shL, j.elL, _tg, _pole.set(p.lpx, p.lpy, p.lpz), Math.min(1, p.ikL));
  }
  // what is worn follows the limb under it: each quarter of a skirt swings with its thigh, but only the
  // way that thigh pushes it (the front is carried forward by a knee, and hangs when the leg goes back)
  const d = v.drape;
  d.fl.rotation.set(Math.min(0, p.hipLx), 0, Math.max(0, p.hipLz)); d.bl.rotation.set(Math.max(0, p.hipLx), 0, Math.max(0, p.hipLz));
  d.fr.rotation.set(Math.min(0, p.hipRx), 0, Math.min(0, p.hipRz)); d.br.rotation.set(Math.max(0, p.hipRx), 0, Math.min(0, p.hipRz));
  d.fc.rotation.x = Math.min(0, p.hipLx, p.hipRx); d.bc.rotation.x = Math.max(0, p.hipLx, p.hipRx);
  if (v.pads) { v.pads[0].quaternion.identity().slerp(j.shL.quaternion, PAD_FOLLOW); v.pads[1].quaternion.identity().slerp(j.shR.quaternion, PAD_FOLLOW); }
  if (v.lift) { raise(v.lift.fl, v.lift.bl, j.shL.quaternion, 1); raise(v.lift.fr, v.lift.br, j.shR.quaternion, -1); }
}

// How far a shoulder plate leans after the arm it sits over.
const PAD_FOLLOW = 0.5;
// Lift the flank of a mantle clear of an arm that is raised under it.
function raise(F, B, q, side) {
  _va.set(0, -1, 0).applyQuaternion(q);
  const e = Math.acos(clamp(-_va.y, -1, 1)), h = Math.hypot(_va.x, _va.z), g = clamp((e - 0.3) * 0.85, 0, 1.15);
  const out = h > 1e-4 ? Math.max(0, (side * _va.x) / h) : 0, fwd = h > 1e-4 ? _va.z / h : 0;
  F.rotation.set(-g * Math.max(0, fwd), 0, side * g * out);
  B.rotation.set(g * Math.max(0, -fwd), 0, side * g * out);
}

const _qa = new THREE.Quaternion(), _va = new THREE.Vector3();

// The things that follow the body rather than lead it: a hat settling after each
// step, a cape streaming behind, the eyes blinking.
function secondary(v, anim, dt, speed) {
  const p = v.pose, h = Math.min(dt, 0.04);
  if (h <= 0) return;
  const y = p.hipY + p.lift + (v.seat || 0) / S, hx = p.headX + p.spineX, hz = p.headZ + p.spineZ + p.hipsZ;
  if (v.prevY === undefined) { v.prevY = y; v.prevHX = hx; v.prevHZ = hz; }
  const vy = clamp((y - v.prevY) / h, -1.5, 1.5), wx = clamp((hx - v.prevHX) / h, -6, 6), wz = clamp((hz - v.prevHZ) / h, -6, 6);
  v.prevY = y; v.prevHX = hx; v.prevHZ = hz;
  const dead = anim === 'die' && v.actT > 0.35, T = (v.wind = (v.wind || v.seed * 20) + dt);
  if (v.shield && anim !== 'die') {
    // which way is down, as the forearm sees it
    const fa = v.j.elL, fr = v.frame;
    _qa.copy(fa.quaternion);
    for (let o = fa.parent; o && o !== fr; o = o.parent) _qa.premultiply(o.quaternion);
    _va.set(0, 1, 0).applyQuaternion(_qa.invert()); // the figure's up, in the forearm's own axes
    if (Math.hypot(_va.y, _va.z) > 0.35) {
      let d = Math.atan2(-_va.y, _va.z) - v.shieldA;
      d -= Math.round(d / TAU) * TAU;
      v.shieldA += d * Math.min(1, h * 12);
      v.shield.rotation.x = v.shieldA;
    }
  }
  if (v.hatGain) {
    const s = v.hatS, gn = v.hatGain;
    const tx = (vy * 0.17 - wx * 0.04) * gn + (dead ? 0.4 * Math.min(1, gn * 2) : 0), tz = -wz * 0.04 * gn + (dead ? 0.25 * gn : 0);
    s.vx += ((tx - s.x) * 150 - s.vx * 9) * h; s.x += s.vx * h;
    s.vz += ((tz - s.z) * 150 - s.vz * 9) * h; s.z += s.vz * h;
    v.hat.rotation.set(clamp(s.x, -0.35, 0.5), 0, clamp(s.z, -0.35, 0.35));
  }
  if (v.cape) {
    const c = v.capeS, going = anim === 'walk' || anim === 'run' || anim === 'charge';
    const mps = going ? (speed * 3.5) / Math.max(0.5, v.group.scale.x) : 0, flow = clamp(mps * 0.17, 0, 0.8);
    const tx = flow + vy * 0.12 + Math.max(0, -p.spineX) * 0.9 + Math.sin(T * 5.3) * (0.02 + flow * 0.1);
    c.v += ((tx - c.x) * 60 - c.v * 7) * h; c.x += c.v * h;
    v.cape.rotation.set(clamp(c.x, v.horse ? 0.3 : -0.05, 1.0), 0, Math.sin(T * 3.1) * (0.015 + flow * 0.07));
  }
  v.blink -= dt;
  if (v.blink < -0.11) v.blink = Math.random() < 0.2 ? 0.22 : 2.2 + Math.random() * 4;
  v.lids.visible = dead || v.shut || v.blink < 0;
  v.shout.visible = !!v.open && !v.low;
}

// anim: 'idle' | 'walk' | 'work' | 'pave' | 'dig' | 'sow' | 'scatter' | 'plant' | 'pick' | 'serve' | 'fish' |
// 'pickup' | 'take' | 'putdown' | 'fight' | 'cheer'; speed in world units / second
// (the walk turns into a jog as it rises).
export function animateVillager(v, anim, carry, dt, speed, mats) {
  const t = Object.assign(_pose, NEUTRAL); // (one scratch pose serves every figure in turn)
  t.aim = null;
  v.shut = false; v.open = anim === 'charge';
  if (v.lastAnim !== anim) { v.lastAnim = anim; v.actT = 0; v.lastU = undefined; }
  v.actT += dt;
  if (v.sync != null && anim === 'fight') v.phase = v.sync * TAU; // the battle times the blows; the pose follows
  if (v.horse && (anim === 'walk' || anim === 'run')) animIdle(v, t, dt, carry);
  else if (anim === 'walk' || anim === 'run') animWalk(v, t, dt, speed, carry);
  else if (anim === 'work') animWork(v, t, dt);
  else if (anim === 'pave') animPave(v, t, dt);
  else if (anim === 'fish') animFishing(v, t, dt);
  else if (anim === 'pickup') animPickup(v, t);
  else if (anim === 'take' || anim === 'putdown') animPickup(v, t, 0.8);
  else if (anim === 'dig') animDig(v, t, dt);
  else if (anim === 'sow' || anim === 'scatter') animScatter(v, t, dt);
  else if (anim === 'plant') animPlant(v, t, dt);
  else if (anim === 'pick') animPick(v, t, dt);
  else if (anim === 'serve') animServe(v, t, dt);
  else if (anim === 'bind') animBind(v, t);
  else if (anim === 'fight') animFight(v, t, dt);
  else if (anim === 'die') animDie(v, t);
  else if (anim === 'charge') { if (v.horse) animIdle(v, t, dt, carry); else animCharge(v, t, dt, speed); }
  else if (BENCH[anim]) BENCH[anim](v, t, dt);
  else if (anim === 'cheer') animCheer(v, t, dt);
  else animIdle(v, t, dt, carry);

  if (ARMS[carry]) {
    // hugged against the belly, leaning back against the weight
    const heavy = HEAVY[carry] ? 1 : 0.5;
    setL(t, 0.215, 0.14, 0.38, 1, -0.3, -0.6);
    setR(t, -0.215, 0.14, 0.38, -1, -0.3, -0.6);
    t.grip = 0; t.spineX = -0.14 * heavy; t.spineY *= 0.3; t.headX = 0.1 * heavy;
  } else if (carry) {
    // on the left shoulder, steadied with the left hand; lean a little away from the load
    if (SACKS[carry]) setL(t, 0.3, 0.72, 0.31, 0.6, -1, 0.2);
    else setL(t, 0.375, 0.735, 0.2, 1, -0.3, 0.3);
    t.grip = 0; t.spineY *= 0.25; t.spineZ = t.spineZ * 0.5 + 0.06; t.spineX *= 0.6; t.headZ += 0.14; t.headY -= 0.1;
    if (BRIMMED[LOOK[v.kind].hat] && v.hatGain) { t.headZ += 0.2; t.spineZ += 0.04; } // a wide brim is tipped clear of the load
  }
  if (v.greet) {
    // a wave (or, hands full, a nod) to someone passing; `side` is which way they are
    const gr = v.greet, e = sm(gr.t / 0.25) * sm((1.5 - gr.t) / 0.3);
    gr.t += dt;
    if (gr.t >= 1.5 || anim === 'die' || anim === 'fight') v.greet = null;
    else {
      t.headY += gr.side * 0.75 * e; t.spineY += gr.side * 0.16 * e; t.headZ -= gr.side * 0.08 * e;
      if (!carry && !LOOK[v.kind].shield && (anim === 'walk' || anim === 'idle')) setL(t, 0.3 + Math.sin(gr.t * 11) * 0.07, 0.86, 0.14, 1, -0.6, 0.1, e);
      else t.headX += 0.14 * Math.max(0, Math.sin(gr.t * 6.5)) * e;
    }
  }
  if (anim !== 'die') {
    const f = v.flinch || 0, g = v.parry || 0;
    if (f > 0.01) {
      // rocked back by a blow
      t.spineX -= 0.42 * f; t.headX -= 0.3 * f; t.hipY -= 0.05 * f; t.fwd -= 0.07 * f; t.spineZ += 0.14 * f * (v.seed < 0.5 ? 1 : -1);
      t.shLz += 0.3 * f; t.shRz -= 0.25 * f;
    }
    if (g > 0.01) {
      // shield or guard thrown up to turn a blow
      if (LOOK[v.kind].shield) { t.shLx += (-1.25 - t.shLx) * g; t.shLy += (-0.9 - t.shLy) * g; t.elL += (-1.5 - t.elL) * g; }
      else { t.shRx += (-1.5 - t.shRx) * g * 0.7; t.elR += (-1.3 - t.elR) * g * 0.7; if (t.aim !== null) t.aim += (-0.5 - t.aim) * g * 0.7; }
      t.spineX -= 0.12 * g; t.hipY -= 0.03 * g;
    }
  }
  if (v.horse) ride(v, t, anim === 'charge' ? 'run' : anim, dt, speed, anim === 'charge');
  if (v.horse && anim === 'charge') {
    // leaning into the gallop, sword or axe carried high
    t.spineX += 0.2; t.shRx = -2.0; t.elR = -1.0; t.shRz = -0.3; t.aim = -0.8; t.toolZ = 0;
  }
  // the tool keeps its own pitch in the world whatever the arm is doing
  t.toolX = (t.aim ?? 0.55) - t.shRx - t.elR - t.spineX;
  v.j.tool.visible = !v.bare && !ARMS[carry] && !NO_TOOL[anim];
  let showTool = v.j.tool.visible;
  if (v.toolAlt) { const alt = anim === 'dig'; v.toolAlt.visible = alt; if (alt) showTool = false; }
  if (v.toolMain && v.toolShown !== showTool) { v.toolShown = showTool; v.toolMain.scale.setScalar(showTool ? 1 : 0); v.toolMain.updateMatrix(); } // (its holder is a joint of the skinned body)

  // ease every channel towards its target: quick enough to keep a blow sharp,
  // slow enough that limbs overlap and settle instead of snapping
  const p = v.pose, k = 1 - Math.exp(-dt * (BRISK[anim] ? 20 : 14));
  for (const key in p) p[key] += (t[key] - p[key]) * k;
  applyPose(v);
  secondary(v, anim, dt, speed);

  if (v.carryRes !== carry) {
    if (v.carryObj) v.carrySlot.remove(v.carryObj);
    v.carryObj = carry ? toObject(goodsParts(carry), mats) : null;
    if (v.carryObj) v.carrySlot.add(v.carryObj);
    v.carryRes = carry;
  }
}
