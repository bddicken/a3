// The athletic figure: a head, torso and limbs that are each one sculpted surface (a strong jaw, cheekbones,
// a set brow; a chest that tapers to the waist; the swell of each muscle) rather than balls and tubes stuck
// together, with hair, beard and clothing laid over them as shells that follow the same shape.
// Everything is in metres, in the space of the joint the part hangs from (see people.js).

import * as THREE from 'three';
import { V } from './geo.js';

const PI = Math.PI, HP = PI / 2, TAU = PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
// piecewise-linear lookup in [[x, y], ...]
const pw = (keys, x) => {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); }
  return keys[keys.length - 1][1];
};
// Catmull-Rom through column k of `keys`, t counted in keys
const cr = (keys, t, k) => {
  const n = keys.length - 1, i = Math.min(n - 1, Math.max(0, Math.floor(t))), s = clamp(t - i, 0, 1);
  const p0 = keys[Math.max(0, i - 1)][k], p1 = keys[i][k], p2 = keys[i + 1][k], p3 = keys[Math.min(n, i + 2)][k];
  return 0.5 * (2 * p1 + (p2 - p0) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s * s + (3 * p1 - p0 - 3 * p2 + p3) * s * s * s);
};

// ------------------------------------------------------------------ surfaces ----

// A smooth surface over a grid: at(u, v, o) gives each point (o.p), its colour (o.c) and whether it is wanted
// (o.keep; a square is left out when none of its corners are). `closed` joins u = 1 back onto u = 0.
// u runs anticlockwise seen from above and v downwards for the outside to face out; `flip` if not.
export function surface(nu, nv, at, { flip = false, uv = [1, 1], closed = true } = {}) {
  const cols = nu + 1, rows = nv + 1, n = cols * rows;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), tex = new Float32Array(n * 2), keep = new Uint8Array(n);
  const o = { p: new THREE.Vector3(), c: new THREE.Color(), keep: true };
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
    o.keep = true; o.c.setRGB(1, 1, 1);
    at(closed && i === nu ? 0 : i / nu, j / nv, o);
    pos[k * 3] = o.p.x; pos[k * 3 + 1] = o.p.y; pos[k * 3 + 2] = o.p.z;
    col[k * 3] = o.c.r; col[k * 3 + 1] = o.c.g; col[k * 3 + 2] = o.c.b;
    tex[k * 2] = (i / nu) * uv[0]; tex[k * 2 + 1] = (j / nv) * uv[1];
    keep[k] = o.keep ? 1 : 0;
  }
  const idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    if (!(keep[a] || keep[b] || keep[c] || keep[d])) continue;
    if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(tex, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // one normal where the grid meets itself: along the seam, and where a whole row is a single point
  const nor = g.attributes.normal, weld = (list) => {
    let x = 0, y = 0, z = 0;
    for (const k of list) { x += nor.getX(k); y += nor.getY(k); z += nor.getZ(k); }
    const l = Math.hypot(x, y, z) || 1;
    for (const k of list) nor.setXYZ(k, x / l, y / l, z / l);
  };
  if (closed) for (let j = 0; j < rows; j++) weld([j * cols, j * cols + nu]);
  for (const j of [0, nv]) {
    const a = j * cols, b = a + (nu >> 1);
    if (Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]) < 1e-5) weld(Array.from({ length: cols }, (_, i) => a + i));
  }
  return g;
}

// Clay pushed about: each entry moves what lies within its reach, most at its centre and not at all at its
// edge. { at: [x, y, z], r: [rx, ry, rz], d: [dx, dy, dz], mirror, below } (`below`: a shorter reach under
// the centre, for a muscle with a hard lower edge.)
function mould(list) {
  const L = [];
  for (const b of list) {
    L.push(b);
    if (b.mirror) L.push({ ...b, at: [-b.at[0], b.at[1], b.at[2]], d: [-b.d[0], b.d[1], b.d[2]] });
  }
  return (x, y, z, o) => {
    let ox = 0, oy = 0, oz = 0;
    for (const b of L) {
      const ex = (x - b.at[0]) / b.r[0], ey = (y - b.at[1]) / (b.below && y < b.at[1] ? b.below : b.r[1]), ez = (z - b.at[2]) / b.r[2];
      const q = ex * ex + ey * ey + ez * ez;
      if (q < 1) { const f = (1 - q) * (1 - q); ox += b.d[0] * f; oy += b.d[1] * f; oz += b.d[2] * f; }
    }
    o.x = x + ox; o.y = y + oy; o.z = z + oz;
    return o;
  };
}

// ---------------------------------------------------------------------- head ----
// Origin at the top of the neck, facing +z: chin near y = 0, eyes at 0.137, crown at 0.26.

const HEAD_Y = 0.125, HEAD_N = 2.35;
// where the hair begins, by how far round from the front (0) to the back (pi)
const HAIRLINE = [[0, 0.204], [0.5, 0.201], [0.85, 0.197], [1.02, 0.176], [1.17, 0.124], [1.3, 0.12], [1.4, 0.15], [1.8, 0.148], [1.98, 0.09], [2.3, 0.05], [PI, 0.04]];
// the top edge of a beard, likewise: under the lip, up past the corners of the mouth, along the cheek to the ear
const BEARDLINE = {
  full: [[0, 0.048], [0.24, 0.0492], [0.34, 0.058], [0.4, 0.072], [0.52, 0.075], [0.95, 0.085], [1.28, 0.112], [1.62, 0.115]],
  goatee: [[0, 0.048], [0.24, 0.0492], [0.34, 0.058], [0.4, 0.072], [0.48, 0.07], [0.56, 0.03], [0.68, -0.2], [1.62, -0.2]],
};
export function makeHead(vi = 0) {
  const jaw = [1, 1.06, 0.95, 1.03][vi], nose = [1, 1.1, 0.94, 1.04][vi], brow = [1, 1.12, 0.92, 1.04][vi], cheek = [1, 0.9, 1.1, 1][vi];
  // the plain shape: a skull that is fuller behind, a face that stays forward down to the chin
  const rest = (dx, dy, dz, o) => {
    let ax = 0.0885, az = dz > 0 ? 0.1 : 0.111;
    const ry = dy > 0 ? 0.135 : 0.138;
    if (dy < 0) { const s2 = dy * dy; ax *= 1 - 0.25 * s2 / jaw; az *= dz > 0 ? 1 + 0.3 * s2 : 1 + 0.42 * dy; }
    const r = 1 / Math.sqrt(Math.pow(Math.pow(Math.abs(dx / ax), HEAD_N) + Math.pow(Math.abs(dz / az), HEAD_N), 2 / HEAD_N) + (dy / ry) ** 2);
    o.x = dx * r; o.y = HEAD_Y + dy * r; o.z = dz * r;
    return o;
  };
  const _r = { x: 0, y: 0, z: 0 };
  const restFront = (x, y, o = {}) => {
    let z = 0.09;
    for (let i = 0; i < 10; i++) { const l = Math.hypot(x, y - HEAD_Y, z); z = rest(x / l, (y - HEAD_Y) / l, z / l, _r).z; }
    o.x = x; o.y = y; o.z = z;
    return o;
  };
  const F = (x, y, r, d, more = {}) => ({ at: [x, y, restFront(x, y).z], r, d, ...more }); // a push centred on the face
  const push = mould([
    F(0, 0.158, [0.078, 0.017, 0.045], [0, 0, 0.0075 * brow]), // the brow
    F(0.046, 0.159, [0.03, 0.014, 0.04], [0.001, 0, 0.003 * brow], { mirror: 1 }),
    F(0.037, 0.137, [0.025, 0.0165, 0.04], [0, 0, -0.0105], { mirror: 1 }), // the eyes set back under it
    F(0, 0.131, [0.0125, 0.04, 0.04], [0, 0, 0.0135 * nose]), // the bridge of the nose
    F(0, 0.102, [0.0175, 0.02, 0.04], [0, -0.001, 0.026 * nose]), // its tip
    F(0.0145, 0.095, [0.0105, 0.0105, 0.04], [0.0015, 0, 0.0105 * nose], { mirror: 1 }), // and wings
    F(0.061, 0.116, [0.034, 0.028, 0.05], [0.004 * cheek, 0, 0.0075 * cheek], { mirror: 1 }), // cheekbones
    F(0.062, 0.064, [0.03, 0.034, 0.055], [-0.0055 * cheek, 0, -0.004], { mirror: 1 }), // the hollow under them
    F(0, 0.06, [0.042, 0.03, 0.045], [0, 0, 0.005]), // the mouth stands forward a little
    F(0, 0.0665, [0.031, 0.0075, 0.04], [0, 0, 0.0034]), // upper lip
    F(0, 0.0505, [0.026, 0.0085, 0.04], [0, 0, 0.0044]), // lower lip
    F(0, 0.0588, [0.038, 0.0042, 0.04], [0, 0, -0.0042]), // the line between them
    F(0, 0.037, [0.024, 0.009, 0.04], [0, 0, -0.004]), // the dip above the chin
    F(0, 0.014, [0.042, 0.032, 0.05], [0, -0.006, 0.013 * jaw]), // a strong chin
    F(0.022, 0.008, [0.024, 0.022, 0.045], [0.003, -0.003, 0.005 * jaw], { mirror: 1 }), // squared at its corners
    { at: [0.07, 0.034, 0.012], r: [0.042, 0.042, 0.065], d: [0.0085 * jaw, -0.008, 0], mirror: 1 }, // the angle of the jaw
    { at: [0.082, 0.168, 0.048], r: [0.03, 0.04, 0.05], d: [-0.004, 0, 0], mirror: 1 }, // temples
  ]);
  const point = (dx, dy, dz, o) => { rest(dx, dy, dz, o); o.rx = o.x; o.ry = o.y; o.rz = o.z; return push(o.x, o.y, o.z, o); };
  const _f = {}, _g = {};
  // the point of the finished face in front of (x, y)
  const face = (x, y, out = 0) => {
    let xr = x, yr = y;
    for (let i = 0; i < 5; i++) { restFront(xr, yr, _f); push(_f.x, _f.y, _f.z, _g); xr += x - _g.x; yr += y - _g.y; }
    return V(x, y, _g.z + out);
  };
  const faceZ = (x, y) => face(x, y).z;
  // how far down from the crown (as an angle) the plain head is at height y, `th` round from the front
  const down = (th, y) => {
    let a = 0, b = PI; const s = Math.sin(th), c = Math.cos(th), q = {};
    for (let i = 0; i < 22; i++) { const m = (a + b) / 2, sp = Math.sin(m); if (rest(sp * s, Math.cos(m), sp * c, q).y > y) a = m; else b = m; }
    return (a + b) / 2;
  };
  // where a beard of this style grows (for the shadow of one shaved off)
  const beardMask = (o, style) => {
    const line = BEARDLINE[style], th = Math.atan2(Math.abs(o.rx), o.rz);
    return line && th < 1.6 ? sm((pw(line, th) - o.ry) / 0.012) * sm((1.55 - th) / 0.15) : 0;
  };
  return { rest, point, face, faceZ, down, beardMask };
}

const _P = {};
// The head itself, painted: lips, a little colour in the cheeks, shade where the light would not reach,
// the shadow of a shaved jaw.
export function headSkin(H, skin, { nu = 48, nv = 40, stubble = 0, hairC = '#3b2a1d' } = {}) {
  const base = new THREE.Color(skin), lip = base.clone().lerp(new THREE.Color('#8e4038'), 0.46), warm = base.clone().lerp(new THREE.Color('#c8523e'), 0.28);
  const shadow = base.clone().lerp(new THREE.Color(hairC), 0.5).multiplyScalar(0.8);
  const dim = (c, e, k) => { if (e < 1) c.multiplyScalar(1 - k * (1 - e) * (1 - e)); };
  return surface(nu, nv, (u, v, o) => {
    const th = TAU * u - 0.45 * Math.sin(TAU * u); // more of the grid goes to the face than to the back of the head,
    const ps = PI * (v - (0.5 / TAU) * (Math.sin(TAU * (v - 0.58)) + Math.sin(TAU * 0.58))), sp = Math.sin(ps); // and to its features
    H.point(sp * Math.sin(th), Math.cos(ps), sp * Math.cos(th), _P);
    o.p.set(_P.x, _P.y, _P.z);
    const c = o.c.copy(base), x = Math.abs(_P.rx), y = _P.ry;
    if (_P.rz > 0) {
      let e = ((x - 0.05) / 0.032) ** 2 + ((y - 0.1) / 0.03) ** 2; if (e < 1) c.lerp(warm, 0.5 * (1 - e) * (1 - e));
      e = (x / 0.017) ** 2 + ((y - 0.102) / 0.017) ** 2; if (e < 1) c.lerp(warm, 0.3 * (1 - e));
      dim(c, ((x - 0.037) / 0.026) ** 2 + ((y - 0.142) / 0.017) ** 2, 0.3); // under the brow
      dim(c, ((x - 0.016) / 0.008) ** 2 + ((y - 0.122) / 0.03) ** 2, 0.12); // down the sides of the nose
      dim(c, (x / 0.02) ** 2 + ((y - 0.0885) / 0.006) ** 2, 0.3); // under its tip
      dim(c, (x / 0.024) ** 2 + ((y - 0.039) / 0.008) ** 2, 0.16); // under the lip
      dim(c, ((x - 0.058) / 0.026) ** 2 + ((y - 0.07) / 0.032) ** 2, 0.1); // the hollow of the cheek
      if (stubble) c.lerp(shadow, stubble * H.beardMask(_P, 'full'));
      e = (x / 0.0295) ** 2 + ((y - 0.0585) / 0.0098) ** 2; if (e < 1) c.lerp(lip, 0.8 * sm((1 - e) * 2.5));
    }
    c.multiplyScalar(1 - 0.2 * sm((0.012 - y) / 0.03)); // and under the jaw
  });
}

const HAIR = {
  // top, sides, lift at the front, locks round the head, where it parts, how far down the neck
  crop: { top: 0.017, side: 0.0075, quiff: 0.009, n: 22, part: 0, drop: 0 },
  swept: { top: 0.021, side: 0.014, quiff: 0.011, n: 16, part: 0, drop: 0.03, back: 0.012 },
  buzz: { top: 0.006, side: 0.0045, quiff: 0, n: 44, part: 0, drop: 0, fine: 1 },
  parted: { top: 0.021, side: 0.0095, quiff: 0.007, n: 18, part: 0.034, drop: 0 },
  hat: { top: 0.003, side: 0.008, quiff: 0, n: 22, part: 0, drop: 0.012, back: 0.006 }, // what shows under a hat
};
export const HAIR_STYLES = ['crop', 'swept', 'buzz', 'parted'];

// Hair: a shell over the scalp, its edge the hairline, thick on top and combed into locks.
export function hairShell(H, color, style, { nu = 60, nv = 26 } = {}) {
  const S = HAIR[style] || HAIR.crop, base = new THREE.Color(color);
  return surface(nu, nv, (u, v, o) => {
    const th = TAU * u, rd = th > PI ? TAU - th : th, line = pw(HAIRLINE, rd) - S.drop * sm((rd - 1.9) / 0.4);
    const edge = H.down(th, line), ps = edge * (1 - Math.pow(1 - v, 1.5)), sp = Math.sin(ps); // rows gather towards the hairline
    H.point(sp * Math.sin(th), Math.cos(ps), sp * Math.cos(th), _P);
    const in_ = (edge - ps) * 0.12, m = sm(in_ / lerp(0.018, 0.01, sm((rd - 0.9) / 0.4))), top = sm((_P.ry - 0.15) / 0.075), back = sm((-_P.rz - 0.03) / 0.06);
    let t = lerp(S.side + (S.back || 0) * back, S.top, top);
    t += S.quiff * Math.exp(-((in_ / 0.045) ** 2)) * sm((1.15 - rd) / 0.3); // it stands up off the brow
    // locks run from the brow over the crown to the nape; `a` counts across them
    const a = Math.atan2(_P.rx - S.part, _P.ry - 0.09) + (S.part ? 0.9 * _P.rz : 0);
    const lock = Math.sqrt(Math.abs(Math.sin(a * S.n * 0.5 + (S.fine ? 0 : 0.9 * Math.sin(_P.rz * 48 + a * 2.3)))));
    t *= S.fine ? 0.9 + 0.1 * lock : 0.58 + 0.42 * lock;
    const off = m * t - 0.0015 * (1 - m), l = Math.hypot(_P.x, _P.y - HEAD_Y, _P.z);
    o.p.set(_P.x * (1 + off / l), HEAD_Y + (_P.y - HEAD_Y) * (1 + off / l), _P.z * (1 + off / l));
    o.c.copy(base).multiplyScalar((S.fine ? 0.84 : 0.6) + (S.fine ? 0.1 : 0.42) * lock * (0.85 + 0.15 * top));
  });
}

// A beard, trimmed close: over the jaw and chin, its top edge clean along the cheek.
export function beardShell(H, color, style, { nu = 46, nv = 12 } = {}) {
  const base = new THREE.Color(color), long = style === 'goatee' ? 0.007 : 0.005, END = 2.9;
  return surface(nu, nv, (u, v, o) => {
    const th = -1.6 + 3.2 * u, edge = H.down(th, pw(BEARDLINE[style], Math.abs(th)));
    const ps = edge + Math.max(0, END - edge) * Math.pow(v, 1.4), sp = Math.sin(ps);
    H.point(sp * Math.sin(th), Math.cos(ps), sp * Math.cos(th), _P);
    const m = sm(((ps - edge) * 0.12) / 0.007) * sm((1.56 - Math.abs(th)) / 0.14) * sm((END - ps) / 0.25);
    const chin = Math.exp(-((th / 0.55) ** 2)) * sm((0.05 - _P.ry) / 0.04), comb = 0.5 + 0.5 * Math.cos(th * 52 + _P.ry * 60);
    const off = m * (0.0065 + long * chin) * (0.84 + 0.16 * comb) - 0.0015 * (1 - m), l = Math.hypot(_P.x, _P.y - HEAD_Y, _P.z);
    o.p.set(_P.x * (1 + off / l), HEAD_Y + (_P.y - HEAD_Y) * (1 + off / l), _P.z * (1 + off / l));
    o.keep = edge < END - 0.1;
    o.c.copy(base).multiplyScalar(0.72 + 0.3 * comb);
  }, { closed: false });
}

// A moustache: full over the lip, its ends turned down to the corners of the mouth.
function tachePatch(H, color) {
  const base = new THREE.Color(color), W = 0.039;
  return surface(14, 5, (u, v, o) => {
    const x = (2 * u - 1) * W, k = (x / W) ** 2, y0 = 0.0868 - 0.0075 * k, y1 = 0.0655 - 0.0075 * k * k, s = Math.sin(v * PI);
    const comb = 0.5 + 0.5 * Math.cos(x * 900);
    o.p.copy(H.face(x, lerp(y0, y1, v), -0.001 + 0.0062 * Math.pow(s, 0.7) * (0.85 + 0.15 * comb) * (1 - 0.35 * Math.exp(-((x / 0.004) ** 2)))));
    o.c.copy(base).multiplyScalar(0.72 + 0.3 * comb);
  }, { closed: false });
}

// An eyebrow: low, level and thick at the nose, tapering outwards.
function browPatch(H, side, color) {
  const base = new THREE.Color(color);
  return surface(8, 4, (u, v, o) => {
    const x = side * (0.0115 + 0.053 * u), yc = 0.1548 + 0.0038 * Math.sin(Math.min(1, u * 1.35) * HP) - 0.0035 * sm((u - 0.7) / 0.3);
    const h = lerp(0.0056, 0.002, sm((u - 0.15) / 0.85)) * sm(u / 0.1 + 0.45), s = Math.sin(v * PI);
    const p = H.face(x, yc + (0.5 - v) * 2 * h, 0.0008 + 0.0038 * s * sm((1 - u) / 0.2 + 0.3));
    o.p.copy(p);
    o.c.copy(base).multiplyScalar(0.8 + 0.2 * s);
  }, { closed: false, flip: side < 0 });
}

// ---------------------------------------------------------------------- body ----

// A torso or limb as a run of rings, top to bottom: [y, cx, cz, half-width, depth in front, depth behind, squareness].
// Its muscles are then pushed out of it (see mould).
function tube(keys, pushes, shadows = []) {
  const K = keys.length - 1;
  const ring = (t, o) => { for (let k = 0; k < 7; k++) o[k] = keys[0][k] === undefined ? 2 : cr(keys, t, k); o[3] = Math.max(0.0004, o[3]); o[4] = Math.max(0.0004, o[4]); o[5] = Math.max(0.0004, o[5]); return o; };
  const _k = [], rest = (th, t, o) => {
    const k = ring(t, _k), s = Math.sin(th), c = Math.cos(th), n = k[6] || 2, d = c > 0 ? k[4] : k[5];
    const r = Math.pow(Math.pow(Math.abs(s / k[3]), n) + Math.pow(Math.abs(c / d), n), -1 / n);
    o.x = k[1] + s * r; o.y = k[0]; o.z = k[2] + c * r;
    return o;
  };
  const tOf = (y) => { let a = 0, b = K; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (cr(keys, m, 0) > y) a = m; else b = m; } return (a + b) / 2; };
  // how far round the ring at t lies the point with this x, on the front or the back
  const thOf = (x, t, back) => {
    let a = 0, b = HP; const ax = Math.abs(x), q = {}, cx = ring(t, [])[1];
    for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (Math.abs(rest(back ? PI - m : m, t, q).x - cx) < ax) a = m; else b = m; }
    const th = back ? PI - (a + b) / 2 : (a + b) / 2;
    return x < 0 ? -th : th;
  };
  const push = mould(pushes.map((b) => (b.at[2] === 'front' || b.at[2] === 'back' ? { ...b, at: [b.at[0], b.at[1], rest(thOf(b.at[0], tOf(b.at[1]), b.at[2] === 'back'), tOf(b.at[1]), {}).z] } : b)));
  const place = (b) => (b.at[2] === 'front' || b.at[2] === 'back' ? { ...b, at: [b.at[0], b.at[1], rest(thOf(b.at[0], tOf(b.at[1]), b.at[2] === 'back'), tOf(b.at[1]), {}).z] } : b);
  const dark = shadows.flatMap((b) => (b.mirror ? [place(b), place({ ...b, at: [-b.at[0], b.at[1], b.at[2]] })] : [place(b)]));
  const _a = {}, _b = {}, _c = {}, _d = {}, _n = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3();
  // the finished surface at (th, t), moved `off` out along its normal; o.rx/ry/rz keep where it was before the muscles
  const at = (th, t, o, off = 0) => {
    rest(th, t, o); o.rx = o.x; o.ry = o.y; o.rz = o.z;
    push(o.x, o.y, o.z, o);
    if (off) { normal(th, t, _n); o.x += _n.x * off; o.y += _n.y * off; o.z += _n.z * off; }
    return o;
  };
  const fin = (th, t, o) => { rest(th, t, o); return push(o.x, o.y, o.z, o); };
  function normal(th, t, n) {
    const e = 0.02, t0 = Math.max(0, t - e), t1 = Math.min(K, t + e);
    fin(th - e, t, _a); fin(th + e, t, _b); fin(th, t0, _c); fin(th, t1, _d);
    _u.set(_b.x - _a.x, _b.y - _a.y, _b.z - _a.z); _v.set(_d.x - _c.x, _d.y - _c.y, _d.z - _c.z);
    return n.crossVectors(_v, _u).normalize();
  }
  // the point on the front (or back) at (x, y), `off` out from the surface, with the way out from it
  const surf = (x, y, back = false, off = 0) => {
    const t = tOf(y), th = thOf(x, t, back), o = at(th, t, {}, 0), n = normal(th, t, new THREE.Vector3());
    return { p: V(o.x + n.x * off, o.y + n.y * off, o.z + n.z * off), n };
  };
  // A skin over part of it: fn(o, th, t) is given o.rx/ry/rz and sets o.off, o.c, o.keep. `top(th)` lets the upper
  // edge follow a line (it gives the t to start from); `relief` shades the hollows between muscles and lifts their crowns.
  const mesh = (nu, nv, fn, { t0 = 0, t1 = K, th0 = 0, th1 = TAU, uv, top, bot, open, relief = 0, gather = 1 } = {}) => {
    const closed = !open && th1 - th0 > TAU - 1e-6, q = { c: null }, k = [];
    return surface(nu, nv, (u, v, o) => {
      let th = th0 + (th1 - th0) * u;
      const ta = top ? top(th) : t0, tb = bot ? bot(th) : t1, t = ta + (tb - ta) * Math.pow(v, gather);
      if (open) { const gap = open(t); th = gap + (TAU - 2 * gap) * u; } // (open down the front: `open(t)` is how far round each edge lies)
      rest(th, t, q); q.rx = q.x; q.ry = q.y; q.rz = q.z; q.off = 0; q.keep = true; q.c = o.c; q.v = v; q.u = u;
      fn(q, th, t);
      at(th, t, q, q.off);
      if (relief) {
        ring(t, k); push(q.rx, q.ry, q.rz, _a);
        const ox = q.rx - k[1], oz = q.rz - k[2], l = Math.hypot(ox, oz) || 1;
        let lit = 1 + clamp((((_a.x - q.rx) * ox + (_a.z - q.rz) * oz) / l) * relief, -0.24, 0.06);
        for (const b of dark) { const e = ((q.rx - b.at[0]) / b.r[0]) ** 2 + ((q.ry - b.at[1]) / b.r[1]) ** 2 + ((q.rz - b.at[2]) / b.r[2]) ** 2; if (e < 1) lit *= 1 - b.k * (1 - e) * (1 - e); }
        o.c.multiplyScalar(lit);
      }
      o.p.set(q.x, q.y, q.z); o.keep = q.keep;
    }, { closed, uv });
  };
  // A patch laid on the front (or back): xy(u, v, w) gives each point's w.x and w.y; fn(o, x, y, u, v) as for mesh.
  const patch = (nu, nv, xy, fn, { uv, back = false } = {}) => {
    const q = { c: null }, w = {};
    return surface(nu, nv, (u, v, o) => {
      xy(u, v, w);
      const t = tOf(w.y), th = thOf(w.x, t, back);
      q.off = 0; q.c = o.c; fn(q, w.x, w.y, u, v);
      at(th, t, q, q.off);
      o.p.set(q.x, q.y, q.z);
    }, { closed: false, uv, flip: back });
  };
  // ... one that runs from -hw(y) to hw(y) across, and from y0 down to y1
  const panel = (nu, nv, y0, y1, hw, fn, opts) => patch(nu, nv, (u, v, w) => { w.y = lerp(y0, y1, v); w.x = (2 * u - 1) * hw(w.y); }, fn, opts);
  const yOf = (t) => cr(keys, t, 0);
  // how high the top of the shoulder is, x out from the neck (a torso's upper slope)
  const crest = (x) => { let a = 0, b = tOf(0.45); const q = {}; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (rest(HP, m, q).x < Math.abs(x)) a = m; else b = m; } return yOf((a + b) / 2); };
  // the run of points for something hung over the shoulder at x: up the front from yF, over, and down the back to yB
  const over = (x, yF, yB, off, n = 5) => {
    const yc = crest(x), pts = [];
    for (let i = 0; i < n; i++) pts.push(surf(x, lerp(yF, yc, 1 - (1 - i / n) ** 2), false, off));
    pts.push(surf(x, yc, false, off));
    for (let i = 1; i <= n; i++) pts.push(surf(x, lerp(yc, yB, (i / n) ** 2), true, off));
    return pts;
  };
  return { K, rest, at, tOf, yOf, thOf, surf, mesh, patch, panel, normal, crest, over };
}

// A flat strap along a run of points on the body ({p, n} each).
function ribbon(pts, w, thick, color) {
  const base = new THREE.Color(color), t = new THREE.Vector3(), ac = new THREE.Vector3(), n = pts.length - 1;
  return surface(n, 2, (u, v, o) => {
    const i = Math.round(u * n), a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], c = pts[i];
    t.subVectors(b.p, a.p).normalize(); ac.crossVectors(t, c.n).normalize();
    o.p.copy(c.p).addScaledVector(ac, (v - 0.5) * w).addScaledVector(c.n, v === 0.5 ? thick : thick * 0.3);
    o.c.copy(base).multiplyScalar(v === 0.5 ? 1 : 0.8);
  }, { closed: false });
}

// The torso (origin at the base of the spine; the shoulders are at (+-0.3, 0.45), the top of the neck at 0.6).
const TORSO = [
  [0.7, 0, 0.006, 0.056, 0.056, 0.058, 2], [0.63, 0, 0.006, 0.063, 0.061, 0.064, 2], [0.578, 0, 0.004, 0.074, 0.066, 0.071, 2],
  [0.548, 0, 0, 0.12, 0.075, 0.085, 2.1], [0.521, 0, 0, 0.2, 0.089, 0.099, 2.2], [0.492, 0, 0, 0.258, 0.105, 0.111, 2.3],
  [0.44, 0, 0, 0.27, 0.124, 0.122, 2.4], [0.37, 0, 0, 0.266, 0.134, 0.127, 2.5], [0.29, 0, 0, 0.238, 0.13, 0.122, 2.4],
  [0.2, 0, 0, 0.204, 0.122, 0.112, 2.3], [0.1, 0, 0, 0.177, 0.117, 0.105, 2.2], [0.02, 0, 0, 0.168, 0.115, 0.103, 2.2], [-0.08, 0, 0, 0.176, 0.117, 0.105, 2.2],
];
const once = (make) => { let made; return () => (made ||= make()); };
const makeTorso = once(() => tube(TORSO, [
  { at: [0.112, 0.372, 'front'], r: [0.115, 0.092, 0.09], below: 0.046, d: [0.006, 0, 0.042], mirror: 1 }, // the chest
  { at: [0, 0.37, 'front'], r: [0.022, 0.09, 0.07], d: [0, 0, -0.015] }, // and the cleft down its middle
  { at: [0.1, 0.502, 'front'], r: [0.09, 0.015, 0.05], d: [0, 0, 0.005], mirror: 1 }, // collarbones
  { at: [0.215, 0.27, -0.03], r: [0.075, 0.14, 0.13], d: [0.022, 0, -0.008], mirror: 1 }, // the back spreads under the arms
  { at: [0.12, 0.4, 'back'], r: [0.09, 0.085, 0.07], d: [0, 0, -0.014], mirror: 1 }, // shoulder blades
  { at: [0, 0.3, 'back'], r: [0.024, 0.22, 0.07], d: [0, 0, 0.012] }, // the furrow of the spine
  { at: [0.09, 0.548, -0.03], r: [0.075, 0.042, 0.075], d: [0, 0.011, -0.006], mirror: 1 }, // the muscle from neck to shoulder
], [
  { at: [0.112, 0.322, 'front'], r: [0.105, 0.024, 0.09], k: 0.34, mirror: 1 }, // the shadow under the chest
  { at: [0, 0.385, 'front'], r: [0.015, 0.075, 0.09], k: 0.3 },
  { at: [0, 0.3, 'back'], r: [0.016, 0.2, 0.07], k: 0.22 },
  { at: [0.12, 0.335, 'back'], r: [0.09, 0.02, 0.07], k: 0.14, mirror: 1 },
]));

// The left arm from the shoulder (outside is +x); the right is its mirror image.
const makeUpperArm = once(() => tube([
  [0.062, 0.006, 0, 0.002, 0.002, 0.002], [0.057, 0.006, 0, 0.032, 0.034, 0.034], [0.04, 0.008, 0, 0.056, 0.058, 0.058], [0.005, 0.012, 0, 0.076, 0.076, 0.076],
  [-0.05, 0.012, 0, 0.078, 0.079, 0.078], [-0.11, 0.004, 0.002, 0.07, 0.074, 0.076], [-0.165, 0, 0.004, 0.07, 0.081, 0.081], [-0.22, 0, 0.002, 0.066, 0.074, 0.073],
  [-0.265, 0, 0, 0.058, 0.06, 0.058], [-0.295, 0, 0, 0.05, 0.05, 0.05], [-0.32, 0, 0, 0.03, 0.03, 0.03], [-0.33, 0, 0, 0.002, 0.002, 0.002],
], [
  { at: [0.074, -0.035, 0], r: [0.06, 0.085, 0.1], below: 0.07, d: [0.012, 0, 0] }, // the cap of the shoulder
  { at: [0.03, -0.025, 0.07], r: [0.07, 0.075, 0.06], d: [0, 0, 0.008] },
  { at: [0.03, -0.025, -0.07], r: [0.07, 0.075, 0.06], d: [0, 0, -0.006] },
  { at: [0.066, -0.12, 0], r: [0.06, 0.024, 0.1], d: [-0.008, 0, 0] }, // where it ties in to the arm
  { at: [0, -0.165, 0.085], r: [0.064, 0.075, 0.06], below: 0.062, d: [0, 0, 0.028] }, // biceps
  { at: [0.03, -0.14, -0.08], r: [0.07, 0.09, 0.06], below: 0.07, d: [0.009, 0, -0.022] }, // triceps
  { at: [0.074, -0.19, 0.006], r: [0.03, 0.075, 0.028], d: [-0.008, 0, 0] }, // and the groove between them
  { at: [-0.07, -0.19, 0.006], r: [0.03, 0.075, 0.028], d: [0.005, 0, 0] },
], [
  { at: [0.07, -0.118, 0], r: [0.07, 0.018, 0.11], k: 0.3 },
  { at: [0.074, -0.19, 0.006], r: [0.022, 0.07, 0.022], k: 0.26 },
  { at: [0, -0.236, 0.075], r: [0.06, 0.016, 0.04], k: 0.22 },
]));
const makeForeArm = once(() => tube([
  [0.05, 0, 0, 0.002, 0.002, 0.002], [0.042, 0, 0, 0.03, 0.03, 0.03], [0.02, 0, 0, 0.052, 0.054, 0.054], [-0.02, 0, 0.002, 0.063, 0.068, 0.064],
  [-0.07, 0.002, 0.005, 0.066, 0.076, 0.066], [-0.13, 0, 0.002, 0.058, 0.063, 0.057], [-0.19, 0, 0, 0.047, 0.048, 0.045], [-0.24, 0, 0, 0.04, 0.038, 0.037], [-0.275, 0, 0, 0.038, 0.035, 0.035],
], [
  { at: [0.045, -0.055, 0.03], r: [0.05, 0.085, 0.06], d: [0.009, 0, 0.006] }, // the muscle over the elbow
  { at: [0, -0.13, 0.06], r: [0.02, 0.09, 0.03], d: [0, 0, -0.004] }, // and the tendons down the inside of the wrist
], [
  { at: [0, -0.14, 0.062], r: [0.014, 0.09, 0.03], k: 0.18 },
  { at: [0.06, -0.1, 0.0], r: [0.02, 0.09, 0.03], k: 0.14 },
]));
const makeThigh = once(() => tube([
  [0.07, 0, 0, 0.002, 0.002, 0.002], [0.062, 0, 0, 0.05, 0.05, 0.05], [0.03, 0, 0, 0.074, 0.08, 0.08], [-0.04, 0, 0.002, 0.082, 0.094, 0.092], // (slim where the skirt lies over it)
  [-0.13, 0, 0.006, 0.09, 0.1, 0.098], [-0.22, 0, 0.01, 0.1, 0.108, 0.098], [-0.3, 0, 0.004, 0.088, 0.09, 0.086], [-0.36, 0, 0, 0.08, 0.082, 0.08],
  [-0.4, 0, 0, 0.079, 0.082, 0.079], [-0.435, 0, 0, 0.055, 0.055, 0.055], [-0.45, 0, 0, 0.002, 0.002, 0.002],
], [
  { at: [0.02, -0.21, 0.11], r: [0.085, 0.13, 0.07], d: [0.004, 0, 0.012] }, // the big muscle down the front
  { at: [0.03, -0.31, 0.08], r: [0.05, 0.05, 0.05], d: [0, 0, 0.007] }, // and its head over the knee
  { at: [0, -0.2, -0.1], r: [0.09, 0.14, 0.06], d: [0, 0, -0.008] },
]));

// Turn a part's meshes left for right.
export function mirrorParts(parts) {
  return parts.map((part) => {
    const g = part.geometry.clone(), p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
    for (const a of Object.values(g.attributes)) {
      const s = a.itemSize, arr = a.array;
      for (let i = 0; i + 3 * s <= arr.length; i += 3 * s) for (let k = 0; k < s; k++) { const q = arr[i + s + k]; arr[i + s + k] = arr[i + 2 * s + k]; arr[i + 2 * s + k] = q; }
    }
    g.computeBoundingBox(); g.computeBoundingSphere();
    return { ...part, geometry: g };
  });
}

// Build the athletic figure's own parts into P: the chest and what is worn on it, the head (with its lids and
// its shout), arms, thighs and shoulder plates. Returns what `kit` needs to lay each trade's own things on the body.
// X: { mk, low, alb, C, L, kind, kindIndex, variant, skin, hairC, bare, apronC, apronKey, dab, shade, blend, FORE }
export function fitBody(P, X) {
  const { mk, low, C, L, kind, variant, hairC, bare, dab, shade, blend, FORE } = X;
  const Q = (n) => (low === 2 ? Math.max(4, Math.round(n * 0.2)) : low ? Math.max(6, Math.round(n * 0.34)) : n), Qs = (n) => (low === 2 ? 1 : low ? Math.max(1, Math.round(n * 0.5)) : n);
  const far = low === 2, Ql = (n) => (far ? 2 : Q(n)); // (the distant model: a limb is two rings long, and see below what it goes without)
  const put = (g, key, geo) => {
    if (low) { const a = X.alb(key), c = geo.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * a.r, c.getY(i) * a.g, c.getZ(i) * a.b); key = 'figure'; }
    g.raw(key, geo);
    return g;
  };
  const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
  const mail = L.armor === 2, hide = L.armor === 1, tabard = L.torso === 'tabard';
  const sleeve = mail ? 'mail' : L.sleeve || (hide || L.rolled ? 'short' : 'long');
  const skin = blend(X.skin, '#8a4e2c', 0.2); // out in the sun all day
  const skinC = col(skin), tunicC = col(C.tunic), trimC = col(C.tunic, 0.6);
  // a band round a limb or the body, from y0 down to y1, standing `off` proud
  const band = (g, key, U, y0, y1, off, color, n = 14) => (low && Math.abs(y0 - y1) < 0.035 ? g : put(g, key, U.mesh(Q(n), 2, (o) => { o.off = o.v === 0.5 ? off : off * 0.45; o.c.set(color); if (o.v !== 0.5) o.c.multiplyScalar(0.8); }, { t0: U.tOf(y0), t1: U.tOf(y1) })));
  const lay = (g, key, pts, w, thick, color) => (low && w < 0.035 ? g : put(g, key, ribbon(pts, w, thick, color)));
  let g;

  // --- torso: the neck and the top of the chest bare, a close tunic (or mail) over the rest
  const T = makeTorso();
  const chest = (g = P.chest = mk(2));
  const crew = low || mail; // (the far model's neck is plain; mail comes up to the throat)
  const neckline = (x, z) => (z > 0 && !crew ? Math.min(0.552, 0.402 + 2 * Math.sqrt(x * x + 0.0001)) : 0.552); // open at the throat
  put(g, 'skin', T.mesh(Q(32), Q(crew ? 8 : 16), (o) => { o.c.copy(skinC); o.keep = o.ry > neckline(o.rx, o.rz) - (low ? 0.012 : 0.035); }, { t1: T.tOf(crew ? 0.5 : 0.36), relief: 8 }));
  const edgeOf = (neck) => (th) => { // where a garment's neck lies, `th` round the body
    const q = {}; let y = 0.5;
    for (let i = 0; i < 6; i++) { T.rest(th, T.tOf(y), q); y = neck(q.x, q.z); }
    return T.tOf(y);
  };
  const vest = L.torso === 'jerkin' ? 'leather' : L.vest ? 'fabric' : null, gapX = (y) => 0.016 + 0.07 * sm((y - 0.2) / 0.32); // (a vest lies open this far each side)
  {
    const c0 = mail ? col('#8f959c') : tunicC, c1 = mail ? col('#7c828a') : trimC;
    put(g, mail ? 'iron' : 'fabric', T.mesh(Q(34), Q(22), (o) => {
      const d = neckline(o.rx, o.rz) - o.ry, hem = 1 - sm((d - 0.012) / 0.008);
      o.off = o.v === 0 ? -0.002 : low ? (hide || vest ? 0.005 : 0.012) : 0.0055 + 0.0035 * hem; // (the far model's coarser tunic stands clear of the body)
      o.c.copy(hem > 0.5 ? c1 : c0);
      // under a cuirass or a vest, only what shows of it is made
      if (hide) o.keep = d < 0.075;
      else if (vest) o.keep = o.ry > 0.505 || (o.rz > 0 && Math.abs(o.rx) < gapX(o.ry) + 0.04);
    }, { top: edgeOf(neckline), gather: 1.25, uv: [4, 3], relief: 3 }));
  }
  // small things set on the body: a stud, and a point `off` out from it
  const on = (x, y, back = false, off = 0.012) => T.surf(x, y, back, off).p;
  const stud = (x, y, r = 0.0105, color = '#c8a850', off = 0.016, back = false) => { if (low) return; const p = on(x, y, back, off); dab(chest.mat('iron', color), p.x, p.y, p.z, r, { sz: 0.5 }); };
  if (mail) {
    if (!tabard) for (const y of [0.06, 0.15, 0.24, 0.33]) band(g, 'iron', T, y + 0.007, y - 0.007, 0.0095, '#7c828a', 34); // rows of rings
    // a mail collar over the shoulders, edged with gilt at the throat
    put(g, 'iron', T.mesh(Q(26), Q(4), (o) => { o.off = (far ? 0.026 : low ? 0.016 : 0.008) + 0.006 * sm(o.v / 0.4); o.c.set(o.v === 1 ? '#7c828a' : '#8f959c'); }, { t0: T.tOf(0.6), t1: T.tOf(0.468), gather: 0.8 }));
    band(g, 'iron', T, 0.606, 0.588, 0.012, '#d2ae4a', 16);
  }
  if (hide) {
    // a boiled-leather cuirass, belted and studded, its straps buckled over the shoulders
    const body = col('#6e4a2c'), edge = col('#4a3020'), offH = far ? 0.034 : low ? 0.018 : 0.0135;
    put(g, 'leather', T.mesh(Q(34), Q(18), (o) => { o.off = o.v === 0 ? offH * 0.5 : offH; o.c.copy(o.v === 0 ? edge : body); }, { top: edgeOf((x, z) => neckline(x, z) - 0.034), gather: 1.2, uv: [3, 2], relief: 1.2 }));
    band(g, 'leather', T, 0.314, 0.288, offH + 0.006, '#4a3020', 34);
    band(g, 'leather', T, 0.084, 0.06, offH + 0.006, '#4a3020', 34);
    if (!low) {
      const o = {};
      for (let i = 0; i < 12; i++) { T.at((i + 0.5) * (TAU / 12), T.tOf(0.301), o, offH + 0.008); dab(g.mat('iron', '#c8ccd2'), o.x, o.y, o.z, 0.011, { seg: 5, rings: 4 }); }
      for (let i = 0; i < 3; i++) stud(0, 0.1 + i * 0.07, 0.012, '#b8bcc2', offH + 0.004);
      for (const sx of [-1, 1]) {
        lay(g, 'leather', T.over(sx * 0.14, 0.34, 0.34, offH + 0.003), 0.04, 0.004, '#4a3020');
        const b = on(sx * 0.14, 0.385, false, offH + 0.007); g.mat('iron', '#d2ae4a').box(b.x, b.y, b.z, 0.05, 0.034, 0.01, { rx: -0.25 });
      }
    }
  }
  if (vest) {
    // a leather jerkin (or a cloth waistcoat), open down the front
    const jc = L.vest || C.jerkin || '#5e3c22', body = col(jc), edge = col(jc, 0.62), offJ = far ? 0.034 : low ? 0.018 : 0.0135;
    put(g, vest, T.mesh(Q(32), Q(16), (o) => { const rim = o.u === 0 || o.u === 1 || o.v === 0; o.off = rim ? offJ * 0.6 : offJ; o.c.copy(rim ? edge : body); }, { t0: T.tOf(0.54), open: (t) => T.thOf(gapX(T.yOf(t)), t, false), uv: [3, 2], relief: 1.5 }));
    if (!low) for (let i = 0; i < 3; i++) { const y = 0.09 + i * 0.085, p = on(gapX(y) + 0.016, y, false, offJ + 0.005); g.mat('wood', '#3a2a1c').sphere(p.x, p.y, p.z, 0.012, { sz: 0.5, seg: 6, rings: 4 }); }
    if (L.fleece) { // turned back with fleece at the neck and down the front
      g.mat('fabric', '#d8c8a2').add(new THREE.TorusGeometry(0.106, 0.027, 6, 10, PI + 1.1), { x: 0, y: 0.556, z: -0.002, rx: HP, rz: -0.55, sy: 0.74 });
      for (const sx of [-1, 1]) {
        const pts = [];
        for (let i = 0; i <= 7; i++) { const y = lerp(0.535, 0.2, i / 7); pts.push(T.surf(sx * (gapX(y) + 0.013), y, false, offJ + 0.002)); }
        put(g, 'fabric', ribbon(pts, 0.042, 0.014, '#d8c8a2'));
      }
    }
  }
  if (tabard) {
    // a tabard in the house colour over the mail, front and back, edged and blazoned in gilt
    const tc = col(C.tabard), hw = (y) => lerp(0.118, 0.158, sm(y / 0.34)), offT = far ? 0.04 : low ? 0.021 : 0.0155; // (the coarser what lies under it, the further it has to stand off not to be poked through)
    for (const back of [false, true]) {
      put(g, 'fabric', T.panel(Q(12), Q(16), 0.5, -0.07, hw, (o) => { o.off = offT; o.c.copy(tc); }, { uv: [2, 3], back }));
      if (!low) for (const k of [-1, 1]) {
        const pts = [];
        for (let i = 0; i <= 10; i++) { const y = lerp(0.47, -0.065, i / 10); pts.push(T.surf(k * (hw(y) - 0.007), y, back, offT + 0.0012)); }
        lay(g, 'iron', pts, 0.016, 0.003, '#d2ae4a');
      }
    }
    const gilt = col('#d2ae4a'), bar = (nu, nv, xy, c = gilt, key = 'iron', up = 0.0035) => put(g, key, T.patch(nu, nv, xy, (o) => { o.off = offT + up; o.c.copy(c); }));
    if (kind === 'swordsman') { // two chevrons
      for (const yc of [0.14, 0.24]) for (const k of [-1, 1]) bar(Qs(5), 1, (u, v, w) => { w.x = k * u * 0.098; w.y = yc + 0.05 - 0.068 * u + (v - 0.5) * 0.034; });
    } else if (kind === 'pikeman') { // a lozenge
      bar(Qs(6), Qs(6), (u, v, w) => { w.x = (u - v) * 0.086; w.y = 0.185 + (u + v - 1) * 0.086; });
      bar(Qs(3), Qs(3), (u, v, w) => { w.x = (u - v) * 0.036; w.y = 0.185 + (u + v - 1) * 0.036; }, tc, 'fabric', 0.006);
    } else { // a cross
      bar(2, Qs(8), (u, v, w) => { w.x = (u - 0.5) * 0.05; w.y = lerp(0.3, 0.02, v); });
      bar(Qs(8), 2, (u, v, w) => { w.x = (u - 0.5) * 0.17; w.y = lerp(0.265, 0.215, v); }, gilt, 'iron', 0.0048);
      if (kind === 'knight' && !low) { // its arms barred at the ends
        for (const k of [-1, 1]) bar(1, 2, (u, v, w) => { w.x = k * 0.085 + (u - 0.5) * 0.02; w.y = lerp(0.278, 0.202, v); }, gilt, 'iron', 0.0052);
        for (const yy of [0.305, 0.02]) bar(3, 1, (u, v, w) => { w.x = (u - 0.5) * 0.085; w.y = yy + (0.5 - v) * 0.02; }, gilt, 'iron', 0.0052);
      }
    }
  }
  if (L.apron) {
    // the bib of the apron lies on the chest, held by straps that cross behind
    const ac = col(X.apronC), edge = col(X.apronC, 0.66), hw = (y) => lerp(0.148, 0.08, sm((y + 0.03) / 0.42)), up = vest ? 0.008 : 0;
    put(g, X.apronKey, T.panel(Q(14), Q(18), 0.4, -0.075, hw, (o, x, y) => {
      const e = Math.min(hw(y) - Math.abs(x), 0.4 - y);
      o.off = up + (far ? 0.03 : low ? 0.014 : 0.0072) + 0.007 * sm(e / 0.007);
      o.c.copy(e < 0.013 ? edge : ac);
    }, { uv: [2, 2] }));
    if (!low) for (const sx of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 5; i++) pts.push(T.surf(sx * (0.066 + 0.05 * (i / 5)), 0.385 + 0.163 * (i / 5), false, 0.0105 + up));
      for (let i = 1; i <= 9; i++) pts.push(T.surf(sx * (0.116 - 0.215 * (i / 9)), 0.548 - 0.53 * (i / 9), true, 0.0105 + up));
      lay(g, X.apronKey, pts, 0.034, 0.005, shade(X.apronC, 0.85));
      stud(sx * 0.066, 0.388, 0.0105, '#c8a850', 0.017 + up); // a brass stud where each is sewn on
      if (L.stripes) { // striped, as a butcher's is
        const st = [];
        for (let i = 0; i <= 8; i++) { const y = lerp(0.392, -0.07, i / 8); st.push(T.surf(sx * hw(y) * 0.42, y, false, 0.0152 + up)); }
        lay(g, 'fabric', st, 0.022, 0.0012, L.stripes);
      }
    }
  }
  // a cloth round the neck, knotted in front: its point hangs `drop` down the chest
  const scarf = (color, { drop = 0.075, bulk = 0.012, stripe = null, knot = 0.022, top = 0.61 } = {}) => {
    const c0 = col(color), c1 = stripe ? col(stripe) : c0, rows = Q(5);
    put(chest, 'fabric', T.mesh(Q(22), rows, (o) => { o.off = (far ? 0.02 : low ? 0.008 : 0.004) + bulk * sm(o.v / 0.4); o.c.copy(Math.round(o.v * rows) % 2 ? c1 : c0); if (o.v === 1) o.c.multiplyScalar(0.8); },
      { t0: T.tOf(top), bot: (th) => T.tOf(0.552 - drop * Math.pow(Math.max(0, Math.cos(th)), 3)), uv: [2, 1] }));
    if (knot && !low) {
      const p = on(0.004, 0.538, false, bulk + 0.012);
      chest.mat('fabric', color).sphere(p.x, p.y, p.z, knot, { sy: 0.85, seg: 7, rings: 5 });
      for (const k of [-1, 1]) chest.rod(V(p.x, p.y, p.z), on(k * 0.03 + 0.004, 0.538 - drop * 0.78, false, bulk + 0.01), knot * 0.6, knot * 0.3, { seg: 5 });
    }
  };
  // a strap from one shoulder down to the opposite hip, front and back
  const baldric = (fromRight, color, { w = 0.044, off = 0.0115 } = {}) => {
    const s = fromRight ? -1 : 1, x0 = 0.15, yc = T.crest(x0), n = 7, pts = [];
    for (let i = n; i >= 1; i--) pts.push(T.surf(s * (x0 - 0.33 * (i / n)), yc * (1 - i / n), false, off));
    pts.push(T.surf(s * x0, yc, false, off));
    for (let i = 1; i <= n; i++) pts.push(T.surf(s * (x0 - 0.33 * (i / n)), yc * (1 - i / n), true, off));
    lay(chest, 'leather', pts, w, 0.006, color);
  };
  // a cloth hung over one shoulder, down to yF in front and yB behind
  const drape = (x, yF, yB, w, color, { key = 'fabric', off = 0.0125 } = {}) => lay(chest, key, T.over(x, yF, yB, off, 6), w, 0.004, color);
  switch (L.torso) {
    case 'mantle': {
      // a hooded cowl: it lies on the chest and the top of the shoulders, clear of the arms
      const hc = col(C.hood), he = col(C.hood, 0.62);
      put(g, 'fabric', T.mesh(Q(30), Q(7), (o) => { o.off = (far ? 0.03 : low ? 0.012 : 0.006) + 0.008 * sm(o.v / 0.3); o.c.copy(o.v === 1 ? he : hc); },
        { t0: T.tOf(0.6), bot: (th) => T.tOf(0.53 - 0.118 * Math.pow(Math.abs(Math.cos(th)), 1.4)), gather: 0.75, uv: [3, 1] }));
      if (bare) g.mat('fabric', C.hood).sphere(0, 0.552, -0.108, 0.082, { sy: 0.7, sz: 0.8 }); // the hood thrown back
      break;
    }
    case 'kerchief': scarf(C.kerchief || '#c03a2c'); break;
    case 'strap': baldric(true, '#8a6a40'); break;
  }
  if (L.quiver) {
    // a quiver slung across the back, the fletchings showing over the shoulder
    g.mat('leather', '#5a3c22').rod(V(-0.13, 0.03, -0.158), V(0.1, 0.52, -0.168), 0.045, 0.05, { seg: 8 });
    for (let i = 0; i < 4; i++) g.mat('fabric', ['#f2ecd8', '#c03a2c', '#f2ecd8', '#3a6ab8'][i]).box(0.105 + (i % 2) * 0.028, 0.56, -0.18 + (i >> 1) * 0.028, 0.008, 0.1, 0.03, { rz: -0.44 });
    baldric(true, '#4a3020', { off: hide ? 0.02 : 0.0135, w: 0.04 });
  }

  // --- head
  const H = makeHead(variant), hat = bare ? null : L.hat, coif = hat === 'kettle' || hat === 'nasal' || hat === 'sallet';
  const beardStyle = [null, 'full', 'goatee', 'full'][(variant + (X.kindIndex >> 2)) % 4], brows = shade(hairC, 0.5);
  g = P.head = mk(3);
  put(g, 'skin', headSkin(H, skin, { nu: far ? 8 : Q(48), nv: far ? 6 : Q(40), stubble: beardStyle ? 0.1 : 0.34, hairC }));
  if (!coif) put(g, 'leather', hairShell(H, hairC, hat ? 'hat' : HAIR_STYLES[X.kindIndex % 4], { nu: far ? 8 : Q(52), nv: far ? 3 : Q(22) }));
  if (beardStyle) { put(g, 'leather', beardShell(H, hairC, beardStyle, { nu: far ? 6 : Q(40), nv: far ? 2 : Q(10) })); if (!low) put(g, 'leather', tachePatch(H, hairC)); }
  const eyeC = ['#3f76b4', '#5a3a22', '#4c7c4c', '#6a4a2c'][(variant + kind.length) % 4];
  const EX = 0.0365, EY = 0.1365, ER = 0.0128, EZ = H.faceZ(EX, EY) - 0.0028;
  for (const sx of [-1, 1]) {
    const x = sx * EX;
    if (far) { g.mat('leather', blend(eyeC, '#1c1410', 0.8)).add(new THREE.PlaneGeometry(0.032, 0.022), { x: x * 1.06, y: EY + 0.003, z: EZ + ER + 0.004 }); continue; } // (from that far, an eye is a dark mark)
    g.mat('skin', skin).sphere(sx * (H.point(sx, 0, -0.05, _P).x - 0.004), 0.127, -0.008, 0.021, { sx: 0.42, sy: 1.32, sz: 0.82, ry: -sx * 0.38 }); // ear
    dab(g.mat('skin', shade(skin, 0.74)), sx * (_P.x * sx + 0.003), 0.128, -0.002, 0.009, { sx: 0.4, sy: 1.5 });
    g.mat('leather', low ? shade(eyeC, 0.45) : '#a59e92').sphere(x, EY, EZ, ER, { sx: 1.14, seg: 10, rings: 8 }); // the eye (from far off, only its dark)
    dab(g.mat('leather', shade(eyeC, 0.3)), x, EY - 0.0004, EZ + ER * 0.78, 0.0072, { sz: 0.45, seg: 9, rings: 5 }); // the iris, dark at its rim
    dab(g.mat('leather', shade(eyeC, 0.44)), x, EY - 0.0004, EZ + ER * 0.78 + 0.0011, 0.0056, { sz: 0.4, seg: 9, rings: 5 });
    dab(g.mat('leather', '#120c08'), x, EY - 0.0004, EZ + ER * 0.78 + 0.0022, 0.0033, { sz: 0.4 });
    if (!low) g.mat('fabric', '#d8d4cc').sphere(x + 0.0024, EY + 0.0022, EZ + ER + 0.0001, 0.0011, { seg: 5, rings: 4 }); // a glint
    g.mat('leather', '#241710').sphere(x, EY, EZ, ER + 0.0009, { t0: 0, t1: 0.88, rx: 0.42, sx: 1.14, seg: 10, rings: 4 }); // the line of the lashes
    g.mat('skin', shade(skin, 0.88)).sphere(x, EY, EZ, ER + 0.0016, { t0: 0, t1: 0.76, rx: 0.42, sx: 1.14, seg: 10, rings: 4 }); // upper lid
    g.sphere(x, EY, EZ, ER + 0.0012, { t0: PI - 0.8, t1: 0.8, rx: -0.36, sx: 1.14, seg: 10, rings: 4 }); // lower lid
    if (!low) put(g, 'leather', browPatch(H, sx, brows));
    else g.mat('leather', brows).box(sx * 0.037, 0.153, H.faceZ(sx * 0.037, 0.155), 0.044, 0.009, 0.006);
  }
  if (!low) {
    // the mouth: closed, level, the corners just lifted
    const mw = 0.0285, lip = (x) => { const y = 0.0584 + 0.0036 * (x / mw) ** 2; return H.face(x, y, 0.0004); };
    g.mat('leather', '#4e2822');
    for (let i = 0; i < 8; i++) g.rod(lip(-mw + (i * mw) / 4), lip(-mw + ((i + 1) * mw) / 4), 0.0016, 0.0016, { seg: 4 });
    g = P.lids = mk(12);
    for (const sx of [-1, 1]) {
      g.mat('skin', shade(skin, 0.88)).sphere(sx * EX, EY, EZ, ER + 0.0018, { sx: 1.14, seg: 10, rings: 6 });
      g.mat('leather', '#241710').box(sx * EX, EY - 0.0052, EZ + ER - 0.0008, 0.026, 0.0022, 0.004);
    }
    g = P.shout = mk(14);
    const mz = H.faceZ(0, 0.056);
    g.mat('leather', '#3c1614').sphere(0, 0.054, mz - 0.01, 0.024, { sx: 1.05, sy: 0.95, sz: 0.62, seg: 9, rings: 6 });
    g.mat('fabric', '#f6f1e6').box(0, 0.064, mz - 0.001, 0.032, 0.006, 0.005);
    g.mat('skin', blend(skin, '#c8604e', 0.55)).sphere(0, 0.043, mz - 0.006, 0.014, { sx: 1.2, sy: 0.5, seg: 6, rings: 4 });
    g.mat('skin', blend(skin, '#a2463c', 0.42)).torus(0, 0.054, mz + 0.002, 0.024, 0.0045, { sx: 1.05, sy: 0.95, seg: 10 });
  }

  // --- arms: bare, or in a short sleeve turned back over the muscle, a long one, or mail
  const A = makeUpperArm();
  g = P.upperArm = mk(4);
  if (sleeve === 'bare') put(g, 'skin', A.mesh(Q(16), Ql(20), (o) => { o.c.copy(skinC); }, { relief: 10 }));
  else if (sleeve === 'short') {
    put(g, 'skin', A.mesh(Q(16), Ql(12), (o) => { o.c.copy(skinC); }, { t0: A.tOf(-0.1), relief: 10 }));
    put(g, 'fabric', A.mesh(Q(16), Ql(10), (o) => { o.off = low ? 0.009 : 0.0055; o.c.copy(tunicC); }, { t1: A.tOf(-0.142), relief: 4, uv: [2, 1] }));
    band(g, 'fabric', A, -0.116, -0.15, 0.0125, shade(C.tunic, 1.22), 16);
  } else {
    const c = mail ? col('#8f959c') : tunicC;
    put(g, mail ? 'iron' : 'fabric', A.mesh(Q(16), Ql(18), (o) => { o.off = low ? 0.007 : 0.0045; o.c.copy(c); }, { relief: mail ? 3 : 5, uv: [2, 2] }));
    if (mail) {
      band(g, 'iron', A, -0.135, -0.149, 0.009, '#7c828a', 16);
      band(g, 'iron', A, -0.2, -0.214, 0.009, '#7c828a', 16);
    }
  }
  if (kind === 'smith') put(g, 'leather', A.mesh(Q(18), 2, (o) => { o.off = 0.006; o.c.set('#4a3020'); }, { t0: A.tOf(-0.212), t1: A.tOf(-0.244) })); // an arm band
  const B = makeForeArm();
  g = P.foreArm = mk(5);
  const glove = mail ? '#4a3424' : L.gauntlets || null;
  if (sleeve === 'long' || mail) {
    const c = mail ? col(C.sleeve || '#a4aab2') : tunicC;
    put(g, 'fabric', B.mesh(Q(14), Ql(12), (o) => { o.off = low ? 0.007 : 0.0045; o.c.copy(c); }, { relief: 4, uv: [2, 2] }));
    if (!mail) { band(g, 'fabric', B, -0.226, -0.252, 0.0105, shade(C.tunic, 0.62)); band(g, 'fabric', B, -0.208, -0.22, 0.008, blend(C.tunic, '#fff2c8', 0.7)); } // cuff
  } else put(g, 'skin', B.mesh(Q(14), Ql(12), (o) => { o.c.copy(skinC); }, { relief: 7 }));
  if (mail) {
    put(g, 'iron', B.mesh(Q(14), Ql(6), (o) => { o.off = o.v === 0 || o.v === 1 ? 0.007 : 0.0115; o.c.set('#aeb4bc'); }, { t0: B.tOf(-0.05), t1: B.tOf(-0.236) })); // vambrace
    if (!far) g.mat('iron', '#aeb4bc').sphere(0, 0.004, -0.03, 0.058, { sz: 0.9, seg: 9, rings: 6 }); // elbow cop
    dab(g.mat('iron', '#d2ae4a'), 0, 0.004, -0.083, 0.011);
    for (const y of [-0.095, -0.185]) band(g, 'leather', B, y + 0.008, y - 0.008, 0.0155, '#3a2a1c');
    if (!far) put(g, 'iron', B.mesh(Q(14), 2, (o) => { o.off = 0.008 + 0.012 * (1 - o.v); o.c.set(o.v === 0 ? '#d2ae4a' : '#aeb4bc'); }, { t0: B.tOf(-0.2), t1: B.tOf(-0.262) })); // the gauntlet's flared cuff
  } else if (hide) {
    put(g, 'leather', B.mesh(Q(14), Ql(5), (o) => { o.off = o.v === 0 || o.v === 1 ? 0.004 : 0.0085; o.c.set('#5e3e24'); }, { t0: B.tOf(-0.06), t1: B.tOf(-0.228) })); // bracer
    for (const y of [-0.1, -0.19]) band(g, 'leather', B, y + 0.008, y - 0.008, 0.0125, '#3a2a1c');
    if (!low) { const o = {}; for (let i = 0; i < 3; i++) { B.at(PI, B.tOf(-0.1 - i * 0.045), o, 0.011); dab(g.mat('iron', '#c8ccd2'), o.x, o.y, o.z, 0.009, { seg: 5, rings: 4 }); } }
  } else if (glove) {
    // long work gloves to the elbow
    put(g, 'leather', B.mesh(Q(14), Ql(6), (o) => { o.off = o.v === 0 ? 0.013 : 0.008; o.c.set(glove); if (o.v === 0) o.c.multiplyScalar(0.7); }, { t0: B.tOf(-0.062), t1: B.K }));
    band(g, 'leather', B, -0.07, -0.088, 0.014, shade(glove, 0.7));
  } else if (sleeve !== 'long' && !low) for (const [y0, y1] of [[-0.2, -0.224], [-0.23, -0.254]]) put(g, 'leather', B.mesh(14, 2, (o) => { o.off = 0.0055; o.c.set('#6e4e30'); }, { t0: B.tOf(y0), t1: B.tOf(y1) })); // wrist wraps
  const hs = glove ? 1.17 : 1.1, hand = glove || skin, hk = glove ? 'leather' : 'skin';
  g.mat(hk, hand).sphere(0, -FORE, 0.004, 0.052 * hs, { sy: 1.3, sx: 0.74 }); // the fist
  if (!far) g.sphere(0, -FORE + 0.014, 0.045 * hs, 0.021 * hs, { sy: 1.3, seg: 8, rings: 6 });
  if (mail) g.mat('iron', '#aeb4bc'); // knuckle plates
  for (let i = 0; i < 4; i++) dab(g, 0, -FORE - (0.05 - (i === 0 || i === 3 ? 0.006 : 0)) * hs, (-0.03 + i * 0.021) * hs, 0.0165 * hs, { sx: 2.1 });
  g.mat(hk, shade(hand, 0.86));
  if (!far) for (let i = 0; i < 3; i++) g.box(0, -FORE - 0.052 * hs, (-0.0195 + i * 0.021) * hs, 0.06 * hs, 0.016, 0.003);
  // What is worn on the point of the shoulder is its own part (origin at the shoulder): it rides on the body
  // and only leans after the arm, so a raised arm does not drive it through the neck. (The left one; see mirrorParts.)
  if (hide || mail) {
    const pd = (P.pad = mk(15)), r = mail ? 0.1 : 0.096, key = mail ? 'iron' : 'leather', cy = -0.02, t1 = mail ? 1.5 : 1.42;
    pd.mat(key, mail ? '#aeb4bc' : '#5e3e24').sphere(0.012, cy, 0, r, { t0: 0, t1, sy: 0.9, seg: 12, rings: 7 });
    pd.mat(key, mail ? '#d2ae4a' : '#3a2a1c').torus(0.012, cy + 0.9 * r * Math.cos(t1), 0, r * Math.sin(t1) + 0.001, mail ? 0.007 : 0.006, { rx: HP, seg: 14 });
    if (mail) for (let i = 0; i < 4; i++) dab(pd.mat('iron', '#d2ae4a'), 0.012 + Math.sin(i * HP + 0.78) * r * 0.8, cy + 0.9 * r * 0.62, Math.cos(i * HP + 0.78) * r * 0.8, 0.0105, { seg: 5, rings: 4 }); // rivets
  }

  // --- thighs, in close hose
  const TH = makeThigh(), hoseC = col(C.hose), patched = !L.march && variant % 2 ? col(C.hose, 1.35) : null;
  g = P.thigh = mk(6);
  if (mail) { // mail to the knee
    put(g, 'iron', TH.mesh(Q(12), Ql(12), (o) => { o.off = 0.004; o.c.set('#8f959c'); }));
    for (const y of [-0.18, -0.28, -0.37]) band(g, 'iron', TH, y + 0.007, y - 0.007, 0.0085, '#7c828a', 12);
  } else put(g, 'fabric', TH.mesh(Q(12), Ql(12), (o) => { o.c.copy(hoseC); if (patched && o.rz > 0.04 && Math.abs(o.ry + 0.34) < 0.045 && Math.abs(o.rx) < 0.05) o.c.copy(patched); }, { uv: [2, 2] }));
  if (P.shin && !far) P.shin.mat('fabric', C.hose).sphere(0, -0.105, -0.026, 0.066, { sy: 1.45, sx: 0.98, seg: 10, rings: 7 }); // the calf
  return { H, T, A, B, chest, low, skin, on, stud, scarf, baldric, drape, lay, put, col };
}

// --------------------------------------------------------------------- horse ----
// A horse built the same way: barrel, neck, head and legs each one sculpted surface, with the mane and tail
// as combed shells. Parts are in the space of their own joint (see horseParts in people.js): z forward, y up.

// (a tube runs down its y; the barrel runs along the horse's z, so its rings are made lying down and stood up after)
const swapYZ = (g) => {
  for (const name of ['position', 'normal']) { const a = g.attributes[name]; for (let i = 0; i < a.count; i++) { const y = a.getY(i); a.setY(i, a.getZ(i)); a.setZ(i, y); } }
  const ix = g.index.array;
  for (let i = 0; i < ix.length; i += 3) { const q = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = q; }
  return g;
};
// the barrel: [z, -, height of its middle, half-width, how far up, how far down, squareness], breast to croup
const makeBarrel = once(() => tube([
  [0.715, 0, -0.03, 0.002, 0.002, 0.002, 2], [0.69, 0, -0.03, 0.125, 0.17, 0.17, 2.1], [0.6, 0, -0.01, 0.24, 0.285, 0.3, 2.2],
  [0.45, 0, 0, 0.285, 0.36, 0.372, 2.3], [0.25, 0, 0, 0.3, 0.368, 0.385, 2.3], [0.0, 0, 0, 0.3, 0.335, 0.366, 2.3],
  [-0.25, 0, 0, 0.298, 0.338, 0.318, 2.3], [-0.5, 0, 0, 0.318, 0.378, 0.3, 2.3], [-0.7, 0, 0, 0.29, 0.35, 0.292, 2.2],
  [-0.83, 0, 0.01, 0.2, 0.255, 0.22, 2.1], [-0.895, 0, 0.03, 0.002, 0.002, 0.002, 2],
], [
  { at: [0.25, 0.46, -0.16], r: [0.17, 0.2, 0.27], d: [0.085, 0.008, -0.006], mirror: 1 }, // the shoulder, down to the elbow
  { at: [0.1, 0.66, -0.1], r: [0.13, 0.1, 0.18], d: [0.008, 0.024, 0], mirror: 1 }, // the muscles of the breast
  { at: [0, 0.71, -0.12], r: [0.03, 0.09, 0.15], d: [0, -0.008, 0] }, // and the cleft between them
  { at: [0, 0.4, 0.36], r: [0.1, 0.2, 0.1], d: [0, 0, 0.034] }, // withers
  { at: [0.27, -0.56, 0.05], r: [0.15, 0.27, 0.32], d: [0.05, -0.012, 0.012], mirror: 1 }, // round, strong quarters
  { at: [0, -0.52, 0.37], r: [0.2, 0.25, 0.1], d: [0, 0, 0.02] }, // the croup
  { at: [0, -0.56, 0.4], r: [0.03, 0.26, 0.06], d: [0, 0, -0.014] }, // and the furrow down it
  { at: [0.31, -0.2, -0.04], r: [0.08, 0.13, 0.2], d: [-0.026, 0, 0], mirror: 1 }, // the hollow of the flank
  { at: [0.2, 0.2, -0.36], r: [0.14, 0.2, 0.08], d: [0, 0, -0.016], mirror: 1 }, // a deep girth
], [
  { at: [0.31, 0.27, -0.06], r: [0.1, 0.035, 0.26], k: 0.14, mirror: 1 }, // behind the shoulder
  { at: [0.31, -0.3, -0.06], r: [0.08, 0.05, 0.2], k: 0.2, mirror: 1 }, // in front of the stifle
  { at: [0, 0.71, -0.12], r: [0.022, 0.08, 0.14], k: 0.14 },
]));
// the neck from the shoulder to the poll: arched, deep at its base (the crest is behind, at -z)
const makeNeck = once(() => tube([
  [0.63, 0, 0.335, 0.002, 0.002, 0.002], [0.59, 0, 0.325, 0.084, 0.098, 0.104], [0.48, 0, 0.255, 0.104, 0.124, 0.17], [0.32, 0, 0.14, 0.128, 0.162, 0.232],
  [0.14, 0, 0.045, 0.158, 0.22, 0.265], [-0.04, 0, -0.03, 0.188, 0.262, 0.272], [-0.2, 0, -0.1, 0.212, 0.29, 0.26], [-0.32, 0, -0.13, 0.14, 0.18, 0.18], [-0.36, 0, -0.13, 0.002, 0.002, 0.002],
], [
  { at: [0.13, 0.02, 0.0], r: [0.1, 0.22, 0.22], d: [0.02, 0, 0], mirror: 1 }, // the muscle along its side
  { at: [0, 0.3, -0.06], r: [0.07, 0.22, 0.1], d: [0, 0.012, -0.022] }, // the crest
  { at: [0.085, 0.36, 0.2], r: [0.04, 0.2, 0.06], d: [-0.008, 0, 0], mirror: 1 }, // the groove above the windpipe
], [
  { at: [0.1, 0.34, 0.2], r: [0.04, 0.18, 0.06], k: 0.16, mirror: 1 },
]));
// the head, made hanging straight down from the poll and then set at its angle: the face is in front (+z), the jaw behind
const HEAD_TILT = -0.86;
const makeHorseHead = once(() => tube([
  [0.075, 0, -0.01, 0.002, 0.002, 0.002], [0.05, 0, -0.01, 0.066, 0.062, 0.072], [-0.03, 0, -0.012, 0.102, 0.082, 0.128, 2.3], [-0.12, 0, -0.016, 0.104, 0.08, 0.148, 2.3],
  [-0.22, 0, -0.01, 0.086, 0.07, 0.112, 2.2], [-0.32, 0, -0.004, 0.068, 0.06, 0.084, 2.2], [-0.4, 0, 0, 0.062, 0.057, 0.074, 2.2], [-0.47, 0, 0.002, 0.066, 0.06, 0.074, 2.3],
  [-0.515, 0, 0.002, 0.052, 0.046, 0.058, 2.2], [-0.535, 0, 0.002, 0.002, 0.002, 0.002],
], [
  { at: [0.086, -0.062, 0.04], r: [0.04, 0.045, 0.05], d: [0.013, 0, 0.007], mirror: 1 }, // the ridge over the eye
  { at: [0.072, -0.125, -0.085], r: [0.06, 0.085, 0.08], d: [0.015, 0, -0.008], mirror: 1 }, // the round of the jaw
  { at: [0.05, -0.27, 0.0], r: [0.04, 0.12, 0.07], d: [-0.008, 0, 0], mirror: 1 }, // the face narrows below the cheek
  { at: [0, -0.26, 'front'], r: [0.035, 0.2, 0.05], d: [0, 0, 0.007] }, // the bone of the nose
  { at: [0.048, -0.475, 0.03], r: [0.03, 0.036, 0.04], d: [0.012, 0, 0.005], mirror: 1 }, // nostrils
  { at: [0, -0.49, 'back'], r: [0.045, 0.045, 0.05], d: [0, -0.004, -0.012] }, // the lip and chin
], [
  { at: [0.07, -0.2, -0.02], r: [0.04, 0.09, 0.08], k: 0.16, mirror: 1 },
]));
// legs: the forearm and the gaskin (from the joint in the body down to the knee or hock), and the cannon below
const fat = (keys, k) => keys.map((r) => [r[0], r[1], r[2], r[3] * k, r[4] * k, r[5] * k]);
const makeForearm = once(() => tube(fat([
  [0.17, 0, 0, 0.002, 0.002, 0.002], [0.13, 0, 0, 0.085, 0.11, 0.11], [0.0, 0, 0, 0.108, 0.135, 0.135], [-0.13, 0, 0.004, 0.097, 0.112, 0.118],
  [-0.28, 0, 0.004, 0.072, 0.078, 0.086], [-0.4, 0, 0, 0.056, 0.058, 0.06], [-0.47, 0, 0.004, 0.061, 0.07, 0.058], [-0.52, 0, 0.002, 0.056, 0.06, 0.056], [-0.56, 0, 0, 0.002, 0.002, 0.002],
], 1.12), [
  { at: [0.05, -0.16, 0.06], r: [0.08, 0.14, 0.09], d: [0.012, 0, 0.014] }, // the muscle of the forearm
  { at: [0, -0.2, -0.09], r: [0.07, 0.16, 0.06], d: [0, 0, -0.012] },
]));
const makeGaskin = once(() => tube(fat([
  [0.2, 0, 0, 0.002, 0.002, 0.002], [0.15, 0, 0, 0.1, 0.14, 0.14], [0.0, 0, 0.01, 0.13, 0.185, 0.175], [-0.15, 0, 0.01, 0.116, 0.15, 0.155],
  [-0.3, 0, 0, 0.084, 0.09, 0.105], [-0.42, 0, -0.004, 0.06, 0.062, 0.074], [-0.49, 0, -0.008, 0.062, 0.062, 0.09], [-0.535, 0, -0.004, 0.054, 0.056, 0.064], [-0.565, 0, 0, 0.002, 0.002, 0.002],
], 1.1), [
  { at: [0.05, -0.08, 0.1], r: [0.1, 0.16, 0.1], d: [0.014, 0, 0.02] }, // the stifle and the muscle below it
  { at: [0, -0.25, -0.1], r: [0.07, 0.12, 0.06], d: [0, 0, -0.014] }, // the swell of the gaskin
]));
const makeCannon = once(() => tube(fat([
  [0.045, 0, 0, 0.002, 0.002, 0.002], [0.01, 0, 0, 0.056, 0.06, 0.058], [-0.07, 0, -0.002, 0.044, 0.042, 0.052], [-0.25, 0, -0.002, 0.042, 0.04, 0.052],
  [-0.335, 0, 0, 0.054, 0.052, 0.064], [-0.385, 0, 0.012, 0.042, 0.045, 0.043], [-0.412, 0, 0.02, 0.044, 0.048, 0.043], [-0.422, 0, 0.02, 0.002, 0.002, 0.002],
], 1.2), []));

// A rope of hair along a run of points ([x, y, z, radius]), combed into strands.
function hank(pts, nu, color, dark = 0.7) {
  const base = new THREE.Color(color), n = pts.length - 1, c = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  const P = (k, i) => cr(pts, clamp(k, 0, n), i);
  return surface(nu, n * 2, (u, v, o) => {
    const k = v * n, r = Math.max(0.001, P(k, 3)), th = TAU * u;
    c.set(P(k, 0), P(k, 1), P(k, 2)); t.set(P(k + 0.05, 0) - P(k - 0.05, 0), P(k + 0.05, 1) - P(k - 0.05, 1), P(k + 0.05, 2) - P(k - 0.05, 2)).normalize();
    a.crossVectors(t, X).normalize(); b.crossVectors(t, a).normalize();
    const lock = Math.sqrt(Math.abs(Math.sin(th * 3.5 + 1.3 * Math.sin(k * 2.1 + th))));
    const rr = r * (0.8 + 0.2 * lock);
    o.p.copy(c).addScaledVector(b, Math.cos(th) * rr * 0.8).addScaledVector(a, Math.sin(th) * rr);
    o.c.copy(base).multiplyScalar(dark + (1 - dark) * lock);
  });
}

// Build the horse itself into H: body, neck, head, the four leg parts and the tail. Tack is hung on it by horseParts.
// X: { mk, low, alb, coat, mane, cloth, variant, trapper, dab, shade, blend }
export function fitHorse(H, X) {
  const { mk, low, coat, mane, cloth, variant, trapper, dab, shade, blend } = X;
  const far = low === 2, Q = (n) => (far ? Math.max(4, Math.round(n * 0.22)) : low ? Math.max(6, Math.round(n * 0.4)) : n);
  const put = (g, key, geo) => {
    if (low) { const a = X.alb(key), c = geo.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * a.r, c.getY(i) * a.g, c.getZ(i) * a.b); key = 'figure'; }
    g.raw(key, geo);
    return g;
  };
  const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
  const white = variant === 2, coatC = col(coat), under = col(blend(coat, '#f0e4d0', 0.22)), points = col(white ? '#e4dccc' : shade(coat, 0.5)), muzzle = col(shade(coat, 0.46));
  const q = {};
  let g;

  // --- the barrel
  const B = makeBarrel();
  g = H.body = mk(21);
  put(g, 'leather', swapYZ(B.mesh(Q(30), Q(28), (o) => { if (far && trapper) o.off = -0.03; o.c.copy(coatC).lerp(under, 0.8 * sm((-o.rz - 0.18) / 0.16)); }, { relief: 4.5 }))); // (far off and under a trapper, a little leaner: so coarse a horse would show through so coarse a cloth)
  // a cloth over the back: a blanket under the saddle, or a trapper to the knees
  if (trapper) {
    const tc = col(cloth), hem = col('#d2ae4a'), t0 = B.tOf(0.712), t1 = B.tOf(-0.86), TH = HP + 0.22, off = far ? 0.06 : low ? 0.04 : 0.03;
    // over the back it lies on the horse; below the widest of the barrel it hangs free, to a scalloped hem
    const tp = (u, s, extra, P) => {
      const a = Math.abs(s), sg = Math.sign(s), wave = Math.cos(u * 34), hang = a < 0.6 ? 0 : (a - 0.6) / 0.4 + extra;
      B.at((a < 0.6 ? s / 0.6 : sg) * TH, lerp(t0, t1, u), q, off);
      return P.set(q.x + sg * (hang * 0.035 * (1 + 0.5 * wave) + extra * 0.05), q.z - hang * (0.4 + 0.03 * wave), q.y);
    };
    put(g, 'fabric', surface(far ? 8 : Q(26), far ? 6 : Q(20), (u, v, o) => {
      const k = sm((Math.abs(2 * v - 1) - 0.6) / 0.4);
      tp(u, 2 * v - 1, 0, o.p);
      o.c.copy(tc).multiplyScalar(1 - 0.12 * k * (0.5 + 0.5 * Math.cos(u * 34 + 3.14)));
    }, { closed: false, uv: [4, 3] }));
    for (const sg of [-1, 1]) put(g, 'fabric', surface(Q(26), 1, (u, v, o) => { tp(u, sg, v * 0.09, o.p); o.c.copy(hem); }, { closed: false }));
  } else {
    const bc = col(cloth), edge = col(cloth, 0.62), t0 = B.tOf(0.24), t1 = B.tOf(-0.32);
    put(g, 'fabric', surface(Q(8), Q(14), (u, v, o) => {
      const e = Math.min(u, 1 - u, v, 1 - v);
      B.at((2 * v - 1) * 1.42, lerp(t0, t1, u), q, (far ? 0.04 : low ? 0.02 : 0.012) + 0.006 * sm(e / 0.1));
      o.p.set(q.x, q.z, q.y);
      o.c.copy(e < 0.06 ? edge : bc);
    }, { closed: false, uv: [2, 2] }));
  }

  // --- neck, with the mane along its crest and falling down one side
  const N = makeNeck();
  g = H.neck = mk(22);
  put(g, 'leather', N.mesh(Q(18), Q(14), (o) => { if (far && trapper) o.off = -0.015; o.c.copy(coatC); }, { relief: 4 }));
  if (trapper) {
    const tc = col(cloth), hem = col('#d2ae4a');
    put(g, 'fabric', N.mesh(Q(18), Q(5), (o) => { o.off = far ? 0.05 : low ? 0.03 : 0.02; o.c.copy(tc); }, { t0: N.tOf(0.26), t1: N.tOf(-0.3), uv: [2, 1] }));
    put(g, 'fabric', N.mesh(Q(18), 1, (o) => { o.off = far ? 0.056 : low ? 0.034 : 0.024; o.c.copy(hem); }, { t0: N.tOf(0.285), t1: N.tOf(0.24) }));
  }
  {
    const mc = col(mane), ta = N.tOf(0.6), tb = N.tOf(trapper ? 0.3 : -0.04);
    // the ridge of it, standing along the crest ...
    put(g, 'leather', surface(Q(14), 4, (u, v, o) => {
      const s = Math.sin(v * PI), lock = Math.sqrt(Math.abs(Math.sin(u * 24 + 2 * v)));
      N.at(PI + (v - 0.5) * 0.95, lerp(ta, tb, u), q, 0.004 + 0.04 * Math.pow(s, 0.7) * (0.8 + 0.2 * lock) * sm(u / 0.06) * sm((1 - u) / 0.08));
      o.p.set(q.x, q.y, q.z); o.c.copy(mc).multiplyScalar(0.66 + 0.34 * lock);
    }, { closed: false }));
    // ... and the locks that fall from it down the near side
    put(g, 'leather', surface(Q(36), Q(9), (u, v, o) => {
      const lock = 0.5 + 0.5 * Math.sin(u * 44 + 1.5 * Math.sin(u * 9)), len = (0.66 + 0.05 * Math.sin(u * 9) + 0.035 * Math.sin(u * 26)) * sm(u / 0.08 + 0.3) * sm((1 - u) / 0.1 + 0.2);
      N.at(PI - 0.2 - v * len, lerp(ta, tb, u), q, 0.016 + 0.014 * (1 - v) + 0.006 * lock);
      o.p.set(q.x, q.y - v * 0.04 * len, q.z); o.c.copy(mc).multiplyScalar(0.6 + 0.4 * lock * (1 - 0.3 * v));
    }, { closed: false }));
  }

  // --- head: a broad forehead, a deep cheek, a fine muzzle
  const HD = makeHorseHead(), M = new THREE.Matrix4().makeRotationX(HEAD_TILT).scale(new THREE.Vector3(1.14, 1.14, 1.14)).setPosition(0, 0.04, 0.075);
  const set = (geo) => geo.applyMatrix4(M), hp = (o) => new THREE.Vector3(o.x, o.y, o.z).applyMatrix4(M);
  const side = (sx, y, off, th = HP) => hp(HD.at(sx * th, HD.tOf(y), q, off));
  g = H.head = mk(23);
  put(g, 'leather', set(HD.mesh(Q(22), Q(22), (o) => {
    o.c.copy(coatC).lerp(muzzle, sm((-0.405 - o.ry) / 0.07));
    if (variant % 2 && o.rz > 0) o.c.lerp(col('#f0e8d8'), sm((0.03 - Math.abs(o.rx)) / 0.012) * sm((-0.02 - o.ry) / 0.04) * sm((o.ry + 0.44) / 0.05)); // a blaze
  }, { relief: 5 })));
  for (const sx of [-1, 1]) {
    // ears, pricked
    g.mat('leather', coat).rod(side(sx, 0.045, -0.02, 0.6), side(sx, 0.045, -0.02, 0.6).add(new THREE.Vector3(sx * 0.018, 0.15, 0.03)), 0.034, 0.005, { seg: 6 });
    if (!low) g.mat('leather', shade(coat, 0.55)).rod(side(sx, 0.045, -0.014, 0.5).add(new THREE.Vector3(sx * 0.004, 0.03, 0.012)), side(sx, 0.045, -0.02, 0.6).add(new THREE.Vector3(sx * 0.016, 0.125, 0.034)), 0.016, 0.003, { seg: 4 });
    // a dark, kind eye under its lid
    const e = side(sx, -0.068, -0.012, 1.22);
    g.mat('leather', '#17110d').sphere(e.x, e.y, e.z, 0.024, { seg: 8, rings: 6 });
    if (!low) {
      g.mat('fabric', '#f4f0e8').sphere(e.x + sx * 0.012, e.y + 0.009, e.z + 0.012, 0.0042, { seg: 5, rings: 4 });
      g.mat('leather', shade(coat, 0.8)).sphere(e.x, e.y + 0.003, e.z, 0.028, { t0: 0, t1: 1.05, rx: -0.5, rz: -sx * 0.5, seg: 8, rings: 4 });
      const n = side(sx, -0.478, 0.001, 0.62);
      g.mat('leather', '#17110d').sphere(n.x, n.y, n.z, 0.014, { sx: 0.8, sy: 1.3, seg: 6, rings: 4 }); // nostril
    }
  }
  if (!low) { const a = side(1, -0.5, 0.001, 2.2), b = side(-1, -0.5, 0.001, 2.2); g.mat('leather', '#2a1c18').rod(a, b, 0.0045, 0.0045, { seg: 4 }); } // the line of the mouth
  // the forelock, falling between the eyes
  put(g, 'leather', set(surface(Q(10), 4, (u, v, o) => {
    const lock = Math.sqrt(Math.abs(Math.sin(u * 14))), x = (u - 0.5) * 0.09;
    HD.at(HD.thOf(x, HD.tOf(0.05 - v * 0.2), false), HD.tOf(0.05 - v * (0.085 + 0.04 * lock) * (1 - 2.2 * Math.abs(u - 0.5) ** 2)), q, 0.006 + 0.016 * Math.sin(Math.min(1, v * 1.3) * PI) + 0.008 * (1 - v));
    o.p.set(q.x, q.y, q.z); o.c.set(mane).multiplyScalar(0.62 + 0.38 * lock);
  }, { closed: false })));

  // --- legs
  const leg = (seedN, U, yKnee) => {
    const up = mk(seedN), lo = mk(seedN + 1), C2 = makeCannon();
    // darker points (or white stockings)
    put(up, 'leather', U.mesh(Q(12), Q(12), (o) => { o.c.copy(coatC); if (!white) o.c.lerp(points, 0.85 * sm((-0.22 - o.ry) / 0.22)); }, { relief: 5 }));
    put(lo, 'leather', C2.mesh(Q(10), Q(10), (o) => { o.c.copy(points); if (white) o.c.lerp(coatC, sm((o.ry + 0.16) / 0.08)); else o.c.multiplyScalar(1 - 0.25 * sm((-0.27 - o.ry) / 0.1)); }));
    // the hoof, and its shoe
    lo.mat('leather', '#2a211a').lathe(0, 0, 0.026, [[0.001, -0.5], [0.086, -0.497], [0.072, -0.45], [0.06, -0.395], [0.001, -0.39]], { sz: 1.12, seg: low ? 6 : 10 });
    lo.mat('iron', '#8a8d92').torus(0, -0.494, 0.03, 0.082, 0.007, { rx: HP, sy: 1.1, seg: 9 });
    return [up, lo];
  };
  [H.foreUp, H.foreLo] = leg(24, makeForearm());
  [H.hindUp, H.hindLo] = leg(26, makeGaskin());

  // --- a full tail: carried out from the dock, then falling in one sweep
  g = H.tail = mk(28);
  put(g, 'leather', hank([[0, 0.06, 0.0, 0.04], [0, 0.05, -0.08, 0.06], [0, -0.04, -0.2, 0.082], [0, -0.26, -0.29, 0.108], [0, -0.52, -0.3, 0.106], [0, -0.76, -0.24, 0.074], [0, -0.94, -0.16, 0.03], [0, -1.0, -0.13, 0.004]], Q(12), mane, 0.62));

  // ------------------------------------------------------------------ tack ----
  const tack = '#4a3020', brass = '#d2ae4a', _n = new THREE.Vector3(), flapC = col(shade(tack, 1.3)), tackC = col(tack);
  // a point on the barrel, th round from the top of the back at z, with the way out from it
  const bp = (th, z, off = 0) => { const t = B.tOf(z); B.at(th, t, q, off); B.normal(th, t, _n); return { p: V(q.x, q.z, q.y), n: new THREE.Vector3(_n.x, _n.z, _n.y) }; };
  g = H.body;
  g.mat('leather', tack).sphere(0, 0.36, -0.03, 0.18, { sy: 0.42, sz: 1.45, seg: 10 }); // saddle
  g.sphere(0, 0.42, 0.2, 0.06, { sy: 1.3 });
  g.sphere(0, 0.43, -0.26, 0.085, { sx: 1.7, sz: 0.5 });
  g.mat('iron', brass).torus(0, 0.445, -0.262, 0.1, 0.008, { sx: 1.6, sy: 0.7, seg: 10 }); // gilt on the cantle
  const over = trapper ? 0.034 : 0;
  for (const sx of [-1, 1]) {
    // saddle flaps, stirrup leathers and irons
    put(g, 'leather', surface(Q(8), Q(8), (u, v, o) => {
      const w = 0.17 * Math.sqrt(Math.max(0.03, 1 - (v * 0.85) ** 2.4)), e = Math.min(u, 1 - u, 1 - v);
      const p = bp(sx * (0.5 + v * 1.3), -0.02 + (u - 0.5) * 2 * w + v * 0.04, over + 0.014 + 0.012 * sm(e / 0.15));
      o.p.copy(p.p); o.c.copy(flapC).multiplyScalar(0.82 + 0.18 * sm(e / 0.1));
    }, { closed: false }));
    g.mat('leather', '#2a1c14').rod(bp(sx * 1.2, 0.08, over + 0.03).p, V(sx * 0.375, -0.02, 0.29), 0.012, 0.012, { seg: 5 });
    g.mat('iron', '#8a8d92').torus(sx * 0.375, -0.09, 0.3, 0.068, 0.009, { ry: HP, seg: 8 });
    g.box(sx * 0.375, -0.168, 0.3, 0.06, 0.012, 0.1);
  }
  if (!trapper) {
    // the girth, and a breast strap round the chest with a boss on the breastbone
    put(g, 'leather', surface(Q(28), 2, (u, v, o) => {
      const p = bp(TAU * u, 0.2 + (v - 0.5) * 0.05, v === 0.5 ? 0.016 : 0.006);
      o.p.copy(p.p); o.c.copy(tackC).multiplyScalar(v === 0.5 ? 1 : 0.8);
    }, { closed: false }));
    for (const sx of [-1, 1]) { const b = bp(sx * 2.0, 0.2, 0.02).p; g.mat('iron', brass).box(b.x, b.y - 0.03, b.z, 0.02, 0.06, 0.05); }
    if (!low) {
      const pts = [0.2, 0.32, 0.44, 0.54, 0.62, 0.67, 0.7].map((z) => bp(1.25, z, 0.012));
      put(g, 'leather', ribbon([...pts, ...pts.slice().reverse().map(({ p, n }) => ({ p: V(-p.x, p.y, p.z), n: new THREE.Vector3(-n.x, n.y, n.z) }))], 0.04, 0.008, tack));
      dab(g.mat('iron', brass), 0, pts[6].p.y, 0.722, 0.03, { sz: 0.5 });
    }
    // a bedroll and saddlebags behind the saddle
    g.mat('fabric', '#b8a070').rod(V(-0.22, 0.44, -0.38), V(0.22, 0.44, -0.38), 0.075, 0.075, { seg: 9 });
    for (const sx of [-0.12, 0.12]) g.mat('leather', tack).torus(sx, 0.44, -0.38, 0.078, 0.008, { ry: HP, seg: 9 });
    for (const sx of [-1, 1]) {
      g.mat('leather', '#7a5430').box(sx * 0.355, 0.04, -0.4, 0.09, 0.2, 0.22);
      g.mat('leather', '#5a3c22').box(sx * 0.37, 0.16, -0.4, 0.08, 0.09, 0.23);
      dab(g.mat('iron', brass), sx * 0.415, 0.15, -0.4, 0.016);
    }
  } else {
    // gilt roundels on the trapper at shoulder and quarter
    for (const z of [-0.52, 0.47]) for (const sx of [-1, 1]) {
      const p = bp(sx * (HP + 0.05), z, 0.04).p;
      g.mat('iron', brass).sphere(p.x, p.y, p.z, 0.055, { sx: 0.3 });
      g.torus(p.x + sx * 0.004, p.y, p.z, 0.075, 0.007, { ry: HP, seg: 12 });
    }
  }
  // reins, from the bit back along the neck
  g = H.neck;
  for (const sx of [-1, 1]) g.mat('leather', tack).rod(V(sx * 0.128, 0.38, 0.265), V(sx * 0.232, -0.04, -0.02), 0.009, 0.009, { seg: 4 });
  g = H.head;
  if (!low) {
    // the bridle
    const hband = (y, w, off, th0, th1, n) => put(g, 'leather', set(surface(n, 2, (u, v, o) => {
      HD.at(lerp(th0, th1, u), HD.tOf(y + (0.5 - v) * w), q, v === 0.5 ? off : off * 0.4);
      o.p.set(q.x, q.y, q.z); o.c.copy(tackC).multiplyScalar(v === 0.5 ? 1 : 0.8);
    }, { closed: false })));
    hband(-0.385, 0.024, 0.007, 0, TAU, 16); // noseband
    hband(0.0, 0.022, 0.007, -1.5, 1.5, 10); // browband
    hband(-0.06, 0.02, 0.007, 1.75, TAU - 1.75, 10); // throat lash
    for (const sx of [-1, 1]) {
      const ys = [-0.455, -0.385, -0.3, -0.2, -0.1, 0.0, 0.05, 0.068], pts = ys.map((y) => side(sx, y, 0.007, 1.5));
      g.mat('leather', tack);
      for (let i = 0; i < pts.length - 1; i++) g.rod(pts[i], pts[i + 1], 0.008, 0.008, { seg: 4 }); // cheek strap, up over the poll
      g.rod(pts[0], V(sx * 0.128, -0.124, 0.002), 0.008, 0.008, { seg: 4 }); // the rein
      g.mat('iron', '#c8ccd2').torus(pts[0].x + sx * 0.004, pts[0].y, pts[0].z, 0.022, 0.005, { ry: HP, seg: 8 }); // bit ring
    }
    dab(g.mat('iron', brass), 0, side(1, 0.0, 0.008, 0.001).y, side(1, 0.0, 0.008, 0.001).z, 0.016, { sz: 0.5 });
  }
  if (trapper) {
    // a chanfron down the face and a plume between the ears
    const steel = col('#aeb4bc'), gilt = col(brass);
    put(g, 'iron', set(HD.panel(6, Q(10), 0.03, -0.4, (y) => 0.052 - 0.014 * sm((-0.15 - y) / 0.2), (o, x) => { o.off = 0.011; o.c.copy(Math.abs(x) < 0.01 ? gilt : steel); })));
    for (let i = 0; i < 4; i++) dab(g.mat('fabric', cloth), 0, 0.1 + i * 0.035, -0.04 - i * 0.02, 0.04 - i * 0.004, { sx: 0.7 });
    if (!low) { g = H.tail; g.mat('fabric', cloth).torus(0, -0.04, -0.2, 0.078, 0.016, { rx: -1.0, seg: 9 }); dab(g, 0.06, -0.09, -0.24, 0.03, { sy: 1.8, rz: -0.4 }); } // a ribbon in the tail
  }
}
