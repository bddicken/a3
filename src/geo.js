// Model-building helper. Assembles primitives into one geometry per material
// ("bucket"), generating texture coordinates at a consistent real-world scale
// so every surface can carry a PBR texture.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';

// Texture repeats per world unit (1 unit = 3.5 m).
export const REP = {
  plaster: 0.9, masonry: 1.7, rock: 0.75, bark: 1.3, wood: 1.5, planks: 2.4,
  roofTile: 2.0, thatch: 0.9, shingle: 2.0, fabric: 14, flag: 14, leather: 2, iron: 2,
  glass: 1, skin: 1, rope: 6, paint: 2.4,
};
const GRAINY = new Set(['wood', 'planks', 'bark', 'thatch', 'paint']);

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const STAGES = 6;

// Untextured paint and pale cloth blow out to pure white in full sun, so their
// tints are held under a ceiling (largest sRGB channel, 0..1).
const CAP = { paint: 0.76, fabric: 0.8, flag: 0.8, plaster: 0.84 };
const capCache = new Map();
function capTint(tint, cap) {
  if (typeof tint !== 'string' || tint.length !== 7) return tint;
  const key = tint + cap;
  let out = capCache.get(key);
  if (out === undefined) {
    const c = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16) / 255), m = Math.max(...c);
    out = m <= cap ? tint : '#' + c.map((v) => Math.round((v * cap / m) * 255).toString(16).padStart(2, '0')).join('');
    capCache.set(key, out);
  }
  return out;
}

// A building is made three times over from the one description (Geo.lods; see build):
//   in full   every piece of it, as the kit lays it: for the asset library, the pictures on the buttons, a plot
//             being built, and wherever the camera may go all the way round
//   near      what the game's own camera can see of that, and nothing changed that it can. It looks up the map from
//             the south, turned an eighth of a turn either way at most, and never from under the ground: so a face
//             that lies on the ground, or leans over towards the north, or is sunk inside a wall, is never in the
//             picture, and is not drawn
//   far       for a building far enough off that a peg or a hinge is less than a few pixels: the small pieces left
//             out, round things made of fewer flats, stones, boards and shingles drawn as the one face of them that
//             shows, and the back of the building plain: what is behind it is left out, and so is every small face
//             that looks north. (The back can be seen after all, edge-on, from the foot of a picture taken steeply
//             down with the camera turned as far as it goes: the walls are there, without their dressing.)
// and once more, plainest of all, as the sun sees it, for its shadow.
const FULL = 1, FAR = 2;
export const FAR_PIECE = 0.035; // (the view decides how far off "far" is from this: see View.lodBuildings)
const FAR_MIN = FAR_PIECE, FAR_THIN = 0.02; // a piece smaller than this (the square it would fill; its second-longest side) is left off far away
const BIG = 0.3; // a piece this much across both ways is part of the building's shell, and keeps every face
const NORTH_COT = 0.0875; // "looks north", far off: within five degrees of it
// Every way the game's camera can look at a thing: the directions from the thing to the camera, for the corners of
// the picture, over all the camera may tilt (main.js: 0.2 to 1.25) and turn (an eighth of a turn each way), through
// its lens of 30 degrees, in a window up to three times as wide as it is high.
const VIEWS = [];
for (const tilt of [0.2, 0.35, 0.5, 0.65, 0.8, 0.95, 1.1, 1.18, 1.25])
  for (const turn of [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1])
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const t = Math.tan(Math.PI / 12), xs = sx * t * 3, ys = sy * t, a = (turn * Math.PI) / 4;
      const x = -xs, y = Math.sin(tilt) - ys * Math.cos(tilt), z = Math.cos(tilt) + ys * Math.sin(tilt), k = 1 / Math.hypot(x, y, z);
      VIEWS.push([(x * Math.cos(a) + z * Math.sin(a)) * k, y * k, (-x * Math.sin(a) + z * Math.cos(a)) * k]);
    }
// Does a face with this normal look away from all of them? (Most faces look one of a few ways: the answers are kept.)
const awayKept = new Map();
function looksAway(nx, ny, nz) {
  const key = Math.round(nx * 500) * 1e6 + Math.round(ny * 500) * 1e3 + Math.round(nz * 500);
  let out = awayKept.get(key);
  if (out === undefined) {
    out = true;
    for (const v of VIEWS) if (nx * v[0] + ny * v[1] + nz * v[2] > -0.003) { out = false; break; }
    awayKept.set(key, out);
  }
  return out;
}
const THIN_AIR = new Set(['glass', 'glow', 'flag']); // pieces that hide nothing behind them, and cast no shadow worth drawing
const FACES = { 'x+': 1, 'x-': 2, 'y+': 4, 'y-': 8, 'z+': 16, 'z-': 32 }; // a box's faces, in the order its triangles come
const faceMask = (s) => { let m = 0; for (let i = 0; i < s.length; i += 2) m |= FACES[s.slice(i, i + 2)]; return m; };
// Fewer flats round something round, for far away: by how big it is.
const farSeg = (r, seg) => Math.min(seg, r < 0.012 ? 3 : r < 0.03 ? 4 : r < 0.07 ? 5 : r < 0.15 ? 6 : r < 0.3 ? 8 : 12);
// Where the camera can be, as seen from a building: a spread of directions towards it (see Geo.sight).
const SIGHT = [];
for (const el of [6, 30, 58]) for (const az of [-75, -45, -15, 15, 45, 75]) { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; SIGHT.push([Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]); }
SIGHT.push([0, Math.sin(1.48), Math.cos(1.48)]);

// Is the point (x, y, z) inside the box `b` ({ inv, h })? `grow` < 0: well inside.
function inBox(b, x, y, z, grow) {
  const e = b.inv, h = b.h;
  return Math.abs(e[0] * x + e[4] * y + e[8] * z + e[12]) <= h[0] + grow && Math.abs(e[1] * x + e[5] * y + e[9] * z + e[13]) <= h[1] + grow && Math.abs(e[2] * x + e[6] * y + e[10] * z + e[14]) <= h[2] + grow;
}
// Does the ray from (x, y, z) along d run into the box?
function rayHits(b, x, y, z, d) {
  const e = b.inv, h = b.h;
  let t0 = 1e-4, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    const o = e[k] * x + e[k + 4] * y + e[k + 8] * z + e[k + 12], v = e[k] * d[0] + e[k + 4] * d[1] + e[k + 8] * d[2], hk = h[k] - 1e-4;
    if (Math.abs(v) < 1e-9) { if (Math.abs(o) > hk) return false; continue; }
    let a = (-hk - o) / v, c = (hk - o) / v;
    if (a > c) { const s = a; a = c; c = s; }
    if (a > t0) t0 = a;
    if (c < t1) t1 = c;
    if (t0 > t1) return false;
  }
  return true;
}
// The box round a piece as it stands in the model: [x0, y0, z0, x1, y1, z1].
function spanOf(g) {
  const P = g.attributes.position.array, s = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < s[k]) s[k] = v; if (v > s[k + 3]) s[k + 3] = v; }
  return s;
}
// Which of a piece's triangles are drawn (1) and which can be left out (0), near to or far off.
function shown(g, far, solids) {
  const u = g.userData, P = g.attributes.position.array, T = P.length / 9, keep = new Uint8Array(T).fill(1);
  // (a facing, far off: only the faces of it that are not laid against something)
  if (far && u.skin && T === 12) for (let t = 0; t < 12; t++) if (!((u.skin >> (t >> 1)) & 1)) keep[t] = 0;
  const small = u.closed && u.size[1] < BIG, s = u.span;
  const boxes = solids.filter((b) => b.piece !== g && !(s[0] > b.span[3] || s[3] < b.span[0] || s[1] > b.span[4] || s[4] < b.span[1] || s[2] > b.span[5] || s[5] < b.span[2]));
  if (!small && !boxes.length) return keep;
  for (let t = 0; t < T; t++) {
    if (!keep[t]) continue;
    const o = t * 9;
    if (small) {
      // a face of something solid that looks away from everywhere the camera can be: the faces that look towards it are in front
      const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-12) {
        nx /= len; ny /= len; nz /= len;
        // far off: one that looks north, or down. Near to: one no view of the camera's can catch, or that lies on the ground.
        if (far ? ny <= 1e-3 && nz <= 1e-3 && Math.abs(nx) <= -nz * NORTH_COT + 1e-3
          : (ny < -0.999 && Math.max(P[o + 1], P[o + 4], P[o + 7]) < 0.02) || looksAway(nx, ny, nz)) { keep[t] = 0; continue; }
      }
    }
    // a face sunk whole inside a wall or a block
    for (const b of boxes) if (inBox(b, P[o], P[o + 1], P[o + 2], -2e-4) && inBox(b, P[o + 3], P[o + 4], P[o + 5], -2e-4) && inBox(b, P[o + 6], P[o + 7], P[o + 8], -2e-4)) { keep[t] = 0; break; }
  }
  return keep;
}
// The triangles of `list` that `keeps` says are drawn, as one geometry (`names`: which attributes of them).
function gather(list, keeps, names) {
  let n = 0;
  for (const k of keeps) for (let t = 0; t < k.length; t++) n += k[t];
  if (!n) return null;
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const sz = list[0].attributes[name].itemSize, arr = new Float32Array(n * 3 * sz);
    let at = 0;
    list.forEach((g, i) => {
      const from = g.attributes[name].array, k = keeps[i], w = 3 * sz;
      for (let t = 0; t < k.length; t++) if (k[t]) { for (let j = 0; j < w; j++) arr[at + j] = from[t * w + j]; at += w; }
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, sz));
  }
  return out;
}
const grimed = (g, grime) => {
  const p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, p.getY(i) / grime));
    const k = 0.66 + 0.34 * t * t * (3 - 2 * t);
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
};

export class Geo {
  // Whether models made from here on are made near and far as well as in full (buildings.js turns it on for a building).
  static lods = false;

  constructor(seed = 1, { jitter = 0.1, uvMul = 1 } = {}) {
    this.lods = Geo.lods;
    this.buckets = {};
    this.rng = mulberry32(seed);
    this.jitter = jitter;
    this.uvMul = uvMul;
    this.key = 'wood';
    this.tint = '#ffffff';
    this.stack = [new THREE.Matrix4()];
    this.stageId = 0;
  }

  // Construction stage (0..STAGES-1) of everything added from here on; parts keep
  // their triangles in stage order so a half-built model can be drawn.
  stage(n) { this.stageId = n; return this; }

  mat(key, tint = '#ffffff') { this.key = key; this.tint = CAP[key] ? capTint(tint, CAP[key]) : tint; return this; }

  // Nested transforms, for building a sub-assembly in its own local space.
  push({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    return this;
  }
  pop() { this.stack.pop(); return this; }

  // t: { x,y,z, rx,ry,rz, sx,sy,sz, matrix, tint, key, grain:0|1|2, uv:[su,sv] }
  // and, for a model that is made near and far as well (Geo.lods): `closed` = it is a solid with no way in,
  // `solid` = it is a plain block, `skin` = the faces of a block that show when it is laid against something
  // ('z+', 'y+z+', ...), `keep` = never left out however small. `far`: the same thing made of fewer triangles,
  // which stands in for it far off.
  add(g, t = {}, far = null) {
    const key = t.key || this.key;
    const ou = this.rng() * 7, ov = this.rng() * 7;
    _c.set(t.tint || this.tint).multiplyScalar(1 + (this.rng() - 0.5) * (t.jitter ?? this.jitter));
    const r = _c.r, gr = _c.g, b = _c.b;
    g = this.put(g, t, key, ou, ov, r, gr, b);
    if (far && this.lods) {
      g.userData.lod = FULL;
      this.put(far, t, key, ou, ov, r, gr, b).userData.lod = FAR;
    }
    return this;
  }

  // One geometry given its texture coordinates, its place and its colour, and put in its bucket.
  put(g, t, key, ou, ov, r, gr, b) {
    if (g.index) g = g.toNonIndexed();
    if (t.sx !== undefined || t.sy !== undefined || t.sz !== undefined)
      g.applyMatrix4(_m.makeScale(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1));
    const pos = g.attributes.position, n = pos.count;
    const rep = (REP[key] ?? 1) * this.uvMul;
    let size = null;
    if (this.lods) {
      // how big it is, before it is turned to where it goes: its three sides, longest first
      const s = spanOf(g), k = Math.cbrt(Math.abs(this.stack[this.stack.length - 1].determinant()));
      size = [(s[3] - s[0]) * k, (s[4] - s[1]) * k, (s[5] - s[2]) * k];
      g.userData.half = [(s[3] - s[0]) / 2, (s[4] - s[1]) / 2, (s[5] - s[2]) / 2];
    }
    if (t.uv && g.attributes.uv) {
      const uv = g.attributes.uv.array;
      for (let i = 0; i < n; i++) { uv[i * 2] = uv[i * 2] * t.uv[0] + ou; uv[i * 2 + 1] = uv[i * 2 + 1] * t.uv[1] + ov; }
    } else {
      // box projection, per triangle, in the primitive's own space
      const uv = new Float32Array(n * 2), P = pos.array, grain = t.grain;
      for (let i = 0; i < n; i += 3) {
        _a.fromArray(P, i * 3); _b.fromArray(P, i * 3 + 3); _d.fromArray(P, i * 3 + 6);
        _b.sub(_a); _d.sub(_a); _b.cross(_d);
        const ax = Math.abs(_b.x), ay = Math.abs(_b.y), az = Math.abs(_b.z);
        let ua, va;
        if (ay >= ax && ay >= az) { ua = 0; va = 2; } else if (ax >= az) { ua = 2; va = 1; } else { ua = 0; va = 1; }
        if (grain === ua) { const tmp = ua; ua = va; va = tmp; }
        for (let k = 0; k < 3; k++) {
          uv[(i + k) * 2] = P[(i + k) * 3 + ua] * rep + ou;
          uv[(i + k) * 2 + 1] = P[(i + k) * 3 + va] * rep + ov;
        }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    const place = new THREE.Matrix4();
    if (t.matrix) place.copy(t.matrix);
    else {
      _q.setFromEuler(_e.set(t.rx || 0, t.ry || 0, t.rz || 0));
      place.compose(_p.set(t.x || 0, t.y || 0, t.z || 0), _q, _s.set(1, 1, 1));
    }
    g.applyMatrix4(place);
    g.applyMatrix4(this.stack[this.stack.length - 1]);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = r; arr[i * 3 + 1] = gr; arr[i * 3 + 2] = b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    g.userData.stage = this.stageId;
    if (size) {
      const u = g.userData;
      u.closed = !!t.closed;
      u.keep = !!t.keep || key === 'glow';
      if (t.skin) u.skin = faceMask(t.skin);
      // (a block broad enough to hide things, and to have things sunk in it: where it stands, for asking what is behind or inside it)
      if (t.solid && !t.skin && !THIN_AIR.has(key) && size.slice().sort((x, y) => y - x)[1] >= 0.2)
        u.box = { piece: g, inv: place.premultiply(this.stack[this.stack.length - 1]).invert().elements.slice(), h: u.half };
      u.size = size.sort((x, y) => y - x);
    }
    (this.buckets[key] || (this.buckets[key] = [])).push(g);
    return g;
  }

  // How many pieces `key` holds so far (see fly).
  count(key) { return (this.buckets[key] || []).length; }

  // Cloth that flies in the wind: everything added to `key` since piece `from`
  // streams from the origin of the current frame along its +x, and may swing
  // out along its z. Each vertex is told how far it may move and how far down
  // the cloth it sits; the 'flag' material does the rest. `ripple` under 1 stretches the wave out, for a big cloth
  // (the wave is the length of a small pennant as it stands, which on a long banner is a row of little flutters).
  fly(key, from, len, amp = 0.05, ripple = 1) {
    const M = this.stack[this.stack.length - 1], list = this.buckets[key] || [];
    const o = new THREE.Vector3().applyMatrix4(M);
    const ax = new THREE.Vector3(1, 0, 0).transformDirection(M), out = new THREE.Vector3(0, 0, 1).transformDirection(M);
    const sc = new THREE.Vector3().setFromMatrixColumn(M, 0).length();
    for (let i = from; i < list.length; i++) {
      const p = list[i].attributes.position, w = new Float32Array(p.count * 4);
      for (let k = 0; k < p.count; k++) {
        const d = Math.max(0, _a.fromBufferAttribute(p, k).sub(o).dot(ax)) / sc;
        const a = Math.pow(Math.min(1, d / len), 1.3) * amp * sc;
        w[k * 4] = out.x * a; w[k * 4 + 1] = out.y * a; w[k * 4 + 2] = out.z * a; w[k * 4 + 3] = d * ripple;
      }
      list[i].setAttribute('aWave', new THREE.BufferAttribute(w, 4));
    }
    return this;
  }

  // A ready-made geometry (must already carry position/normal/uv/color).
  raw(key, g) {
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(this.stack[this.stack.length - 1]);
    g.userData.stage = this.stageId;
    (this.buckets[key] || (this.buckets[key] = [])).push(g);
    return this;
  }

  // Box centred on (x, z) with its base at y. Grain follows the longest side
  // unless o.grain (0 = x, 1 = y, 2 = z) says otherwise.
  box(x, y, z, w, h, d, o = {}) {
    let grain = o.grain;
    if (grain === undefined && GRAINY.has(o.key || this.key)) grain = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
    return this.add(new THREE.BoxGeometry(w, h, d), { x, y: y + h / 2, z, ...o, grain, closed: true, solid: true });
  }

  // Box of cross-section (w x d) running from point a to point b.
  beam(a, b, w, d, o = {}) {
    const dir = _d.subVectors(b, a), len = dir.length();
    _q.setFromUnitVectors(Y, dir.normalize());
    const m = new THREE.Matrix4().compose(_p.addVectors(a, b).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    return this.add(new THREE.BoxGeometry(w, len, d), { ...o, matrix: m, grain: 1, closed: true, solid: true });
  }

  // Round pole from a to b (r0 at a, r1 at b).
  rod(a, b, r0, r1 = r0, o = {}) {
    const dir = _d.subVectors(b, a), len = dir.length();
    _q.setFromUnitVectors(Y, dir.normalize());
    const m = new THREE.Matrix4().compose(_p.addVectors(a, b).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    const rep = (REP[o.key || this.key] ?? 1) * this.uvMul;
    const seg = o.seg || 8, few = this.lods ? farSeg(Math.max(r0, r1), seg) : seg;
    return this.add(new THREE.CylinderGeometry(r1, r0, len, seg, 1, !!o.open),
      { ...o, matrix: m, uv: [Math.max(1, Math.round(Math.PI * (r0 + r1) * rep)), len * rep], closed: !o.open },
      few < seg ? new THREE.CylinderGeometry(r1, r0, len, few, 1, !!o.open) : null);
  }

  cyl(x, y, z, rTop, rBot, h, o = {}) {
    const rep = (REP[o.key || this.key] ?? 1) * this.uvMul;
    const seg = o.seg || 10, few = this.lods ? farSeg(Math.max(rTop, rBot), seg) : seg;
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, !!o.open),
      { x, y: y + h / 2, z, ...o, uv: [Math.max(1, Math.round(Math.PI * (rTop + rBot) * rep)), h * rep], closed: !o.open },
      few < seg ? new THREE.CylinderGeometry(rTop, rBot, h, few, 1, !!o.open) : null);
  }

  cone(x, y, z, r, h, o = {}) { return this.cyl(x, y, z, 0.0001, r, h, o); }

  sphere(x, y, z, r, o = {}) {
    const seg = o.seg || 12, rings = o.rings || 8, whole = !o.t0 && !o.t1;
    // (far off, a ball is a pair of pyramids base to base, or little more)
    const fs = Math.min(seg, r < 0.06 ? 4 : r < 0.15 ? 6 : 8), fr = Math.min(rings, r < 0.06 ? 2 : r < 0.15 ? 3 : 5);
    return this.add(new THREE.SphereGeometry(r, seg, rings, 0, Math.PI * 2, o.t0 || 0, o.t1 || Math.PI), { x, y, z, ...o, closed: whole },
      this.lods && (fs < seg || fr < rings) ? new THREE.SphereGeometry(r, fs, fr, 0, Math.PI * 2, o.t0 || 0, o.t1 || Math.PI) : null);
  }

  blob(x, y, z, r, o = {}) {
    const detail = o.detail ?? 1;
    return this.add(new THREE.IcosahedronGeometry(r, detail), { x, y, z, ...o, closed: true },
      this.lods && detail > 0 && r < 0.3 ? new THREE.IcosahedronGeometry(r, 0) : null);
  }

  capsule(x, y, z, r, len, o = {}) {
    const rep = (REP[o.key || this.key] ?? 1) * this.uvMul;
    const seg = o.seg || 10, few = this.lods ? farSeg(r, seg) : seg;
    return this.add(new THREE.CapsuleGeometry(r, len, 4, seg),
      { x, y, z, ...o, uv: [Math.max(1, Math.round(2 * Math.PI * r * rep)), (len + 2 * r) * rep], closed: true },
      few < seg ? new THREE.CapsuleGeometry(r, len, 2, few) : null);
  }

  // Surface of revolution from [[radius, height], ...] profile points.
  lathe(x, y, z, pts, o = {}) {
    const seg = o.seg || 12, line = pts.map(([r, h]) => new THREE.Vector2(r, h));
    const g = new THREE.LatheGeometry(line, seg);
    const rep = (REP[o.key || this.key] ?? 1) * this.uvMul;
    const rMax = Math.max(...pts.map((p) => p[0])), hSpan = pts[pts.length - 1][1] - pts[0][1];
    const few = this.lods ? Math.max(5, farSeg(rMax, seg)) : seg;
    return this.add(g, { x, y, z, ...o, uv: o.uvRep || [Math.max(1, Math.round(2 * Math.PI * rMax * rep)), Math.abs(hSpan) * rep] },
      few < seg ? new THREE.LatheGeometry(line, few) : null);
  }

  torus(x, y, z, r, tube, o = {}) {
    const tubeSeg = o.tubeSeg || 6, seg = o.seg || 16, fs = Math.min(seg, r < 0.05 ? 5 : r < 0.15 ? 8 : 12);
    return this.add(new THREE.TorusGeometry(r, tube, tubeSeg, seg), { x, y, z, ...o, uv: [Math.max(1, Math.round(2 * Math.PI * r * (REP[o.key || this.key] ?? 1) * this.uvMul)), 1], closed: true },
      this.lods && (fs < seg || tubeSeg > 3) ? new THREE.TorusGeometry(r, tube, 3, fs) : null);
  }

  // Flat polygon from corner points (triangle fan), double-sided look comes
  // from the material; winding should be counter-clockwise seen from outside.
  poly(points, o = {}) {
    const v = [];
    for (let i = 1; i < points.length - 1; i++) v.push(points[0], points[i], points[i + 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v.flatMap((p) => [p.x, p.y, p.z])), 3));
    g.computeVertexNormals();
    return this.add(g, o);
  }

  // What of the model is out of sight from everywhere the game's camera can be (Geo.lods): each piece is looked
  // for from a spread of places, and one that has a wall or a roof between it and every one of them is marked
  // (`hid`) to be left out far off. -> the blocks that do the hiding.
  sight() {
    const solids = [], pieces = [];
    for (const key of Object.keys(this.buckets)) for (const g of this.buckets[key]) {
      const u = g.userData;
      u.span = spanOf(g);
      if (u.box) { u.box.span = u.span; solids.push(u.box); }
      else if (u.size && u.lod !== FULL) pieces.push(g);
    }
    for (const g of pieces) {
      const s = g.userData.span, len = [s[3] - s[0], s[4] - s[1], s[5] - s[2]], ax = len[0] >= len[1] && len[0] >= len[2] ? 0 : len[1] >= len[2] ? 1 : 2;
      const near = solids.filter((b) => !(s[1] > b.span[4])); // (nothing wholly below a piece hides it from above or beside)
      // its corners, and as many places along its length as keep them a quarter of a tile apart
      const n = Math.max(1, Math.ceil(len[ax] / 0.25)), p = [0, 0, 0];
      let hid = near.length > 0;
      for (let i = 0; i <= n && hid; i++)
        for (let c = 0; c < 4 && hid; c++) {
          const b1 = (ax + 1) % 3, b2 = (ax + 2) % 3;
          p[ax] = s[ax] + (len[ax] * i) / n; p[b1] = s[b1 + (c & 1 ? 3 : 0)]; p[b2] = s[b2 + (c & 2 ? 3 : 0)];
          for (const d of SIGHT) {
            let behind = false;
            for (const b of near) if (rayHits(b, p[0], p[1], p[2], d)) { behind = true; break; }
            if (!behind) { hid = false; break; }
          }
        }
      g.userData.hid = hid;
    }
    return solids;
  }

  // grime: height (world units) over which surfaces darken toward the ground.
  // A model made near and far as well (Geo.lods) comes back with more to it: each part says which of its
  // triangles the game's camera can see (`seen`: 1 or 0 for each), and the list of parts has the far model
  // (`far`: parts of its own) and the model as the sun sees it (`cast`: parts with nothing but where their corners are).
  build({ grime = 0 } = {}) {
    const out = [];
    const solids = this.lods ? this.sight() : null;
    if (solids) { out.far = []; out.cast = []; }
    for (const key of Object.keys(this.buckets)) {
      const all = this.buckets[key].slice().sort((a, b) => a.userData.stage - b.userData.stage);
      // cloth that was never told to fly hangs still
      if (key === 'flag') for (const f of all) if (!f.attributes.aWave) f.setAttribute('aWave', new THREE.BufferAttribute(new Float32Array(f.attributes.position.count * 4), 4));
      const list = solids ? all.filter((g) => g.userData.lod !== FAR) : all;
      const g = mergeGeometries(list, false);
      const stageEnds = [];
      for (let s = 0, i = 0, n = 0; s < STAGES; s++) {
        while (i < list.length && list[i].userData.stage <= s) n += list[i++].attributes.position.count;
        stageEnds.push(n);
      }
      if (grime) grimed(g, grime);
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const part = { key, geometry: g, stageEnds };
      out.push(part);
      if (!solids) continue;
      // near: the same corners, fewer of the triangles between them
      const near = new Uint8Array(g.attributes.position.count / 3);
      let at = 0;
      for (const piece of list) { const k = piece.userData.size ? shown(piece, false, solids) : null, T = piece.attributes.position.count / 3; if (k) near.set(k, at); else near.fill(1, at, at + T); at += T; }
      part.seen = near;
      // far: its own pieces
      const big = (u) => u.box || u.keep || (Math.sqrt(u.size[0] * u.size[1]) >= FAR_MIN && u.size[1] >= FAR_THIN);
      const names = Object.keys(g.attributes);
      const far = all.filter((p) => { const u = p.userData; return !u.size || (u.lod !== FULL && !u.hid && big(u)); });
      const fg = far.length ? gather(far, far.map((p) => (p.userData.size ? shown(p, true, solids) : new Uint8Array(p.attributes.position.count / 3).fill(1))), names) : null;
      if (fg) {
        if (grime) grimed(fg, grime);
        fg.boundingBox = g.boundingBox; fg.boundingSphere = g.boundingSphere;
        out.far.push({ key, geometry: fg });
      }
      // the sun's: the far pieces whole, but for the facings (what they are laid on throws the shadow)
      if (THIN_AIR.has(key)) continue;
      const cast = all.filter((p) => { const u = p.userData; return !u.size || (u.lod !== FULL && !u.skin && big(u)); });
      const cg = cast.length ? gather(cast, cast.map((p) => new Uint8Array(p.attributes.position.count / 3).fill(1)), ['position']) : null;
      if (cg) out.cast.push({ key, geometry: cg });
    }
    return out;
  }
}

// A model comes from the kit with every triangle keeping three corners of its own, so where triangles meet the
// graphics card works the same corner out several times over (six times, on a rounded surface). Welding gives
// the triangles that meet at a corner one corner between them: the same picture, for half the work or less.
// (Only corners alike in every way are joined: a hard edge, or a seam in the texture, stays two.) The triangles
// keep their order, so a model can still be drawn up to a point, as a building site is.
export function weld(geo, tol = 1e-4) {
  if (geo.index) return geo;
  const names = Object.keys(geo.attributes), attrs = names.map((k) => geo.attributes[k]);
  const n = attrs[0].count, width = attrs.reduce((sum, a) => sum + a.itemSize, 0);
  // each corner as a row of whole numbers (to the tolerance), to be compared exactly
  const q = new Int32Array(n * width);
  let col = 0;
  for (const a of attrs) {
    const arr = a.array, sz = a.itemSize, k = arr instanceof Float32Array ? 1 / tol : 1;
    for (let i = 0; i < n; i++) for (let j = 0; j < sz; j++) q[i * width + col + j] = Math.round(arr[i * sz + j] * k);
    col += sz;
  }
  let cap = 16;
  while (cap < n * 2) cap <<= 1;
  const table = new Int32Array(cap).fill(-1), first = new Uint32Array(n), index = new Uint32Array(n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const o = i * width;
    let h = 0x811c9dc5;
    for (let j = 0; j < width; j++) { h = Math.imul(h ^ q[o + j], 0x01000193); h ^= h >>> 13; }
    for (let s = h & (cap - 1); ; s = (s + 1) & (cap - 1)) {
      const t = table[s];
      if (t < 0) { table[s] = count; first[count] = i; index[i] = count++; break; }
      const p = first[t] * width;
      let same = true;
      for (let j = 0; j < width && same; j++) same = q[p + j] === q[o + j];
      if (same) { index[i] = t; break; }
    }
  }
  const out = new THREE.BufferGeometry();
  names.forEach((name, ai) => {
    const a = attrs[ai], sz = a.itemSize, from = a.array, arr = new from.constructor(count * sz);
    for (let u = 0; u < count; u++) { const i = first[u] * sz; for (let j = 0; j < sz; j++) arr[u * sz + j] = from[i + j]; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, sz, a.normalized));
  });
  out.setIndex(new THREE.BufferAttribute(count > 65535 ? index : new Uint16Array(index), 1));
  out.boundingBox = geo.boundingBox; out.boundingSphere = geo.boundingSphere;
  out.userData = geo.userData;
  return out;
}
// The same for a model's every part (in place; the unwelded geometry is let go).
export function weldParts(parts) {
  for (const p of parts) {
    if (!p.geometry || p.geometry.index) continue;
    const g = weld(p.geometry);
    p.geometry.dispose();
    p.geometry = g;
  }
  return parts;
}

// A building made near and far as well as in full (Geo.lods), welded. Its near model is the full one's corners
// over again with fewer triangles drawn between them (each part's `near`: a geometry, or nothing if none of it shows);
// its far model is parts of its own.
export function weldLods(m) {
  weldParts(m.parts);
  for (const p of m.parts) {
    const seen = p.seen, from = p.geometry.index.array;
    if (!seen) { p.near = p.geometry; continue; }
    let n = 0;
    for (let t = 0; t < seen.length; t++) n += seen[t];
    p.seen = null;
    if (n === seen.length) { p.near = p.geometry; continue; }
    if (!n) { p.near = null; continue; }
    const index = new from.constructor(n * 3);
    for (let t = 0, at = 0; t < seen.length; t++) if (seen[t]) { index[at++] = from[t * 3]; index[at++] = from[t * 3 + 1]; index[at++] = from[t * 3 + 2]; }
    const g = (p.near = new THREE.BufferGeometry());
    for (const k in p.geometry.attributes) g.setAttribute(k, p.geometry.attributes[k]);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.boundingBox = p.geometry.boundingBox; g.boundingSphere = p.geometry.boundingSphere;
  }
  weldParts(m.far);
  return m;
}

// A whole model as the sun sees it: every part in one piece, and nothing kept but where its corners are. Drawing a
// shadow needs no more, and a building of a dozen materials is then one thing to draw into the shadow map
// instead of a dozen. Parts that show one face only (`front(key)` says which) are kept apart from those that show
// both, since their shadows are drawn from the other side: geometry groups 0 and 1.
export function casterGeometry(parts, front) {
  const lists = [[], []];
  let n = 0;
  for (const p of parts) { lists[front(p.key) ? 0 : 1].push(p.geometry); n += p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count; }
  const pos = new Float32Array(n * 3), starts = [];
  let at = 0;
  for (const list of lists) {
    starts.push(at);
    for (const g of list) {
      const P = g.attributes.position, I = g.index;
      for (let i = 0, c = I ? I.count : P.count; i < c; i++, at++) { const v = I ? I.getX(i) : i; pos[at * 3] = P.getX(v); pos[at * 3 + 1] = P.getY(v); pos[at * 3 + 2] = P.getZ(v); }
    }
  }
  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const g = weld(raw);
  if (starts[1] > 0) g.addGroup(0, starts[1], 0);
  if (n > starts[1]) g.addGroup(starts[1], n - starts[1], 1);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// What a shadow is drawn in (the groups of casterGeometry, in order): never seen, being on a layer of its own, only
// whether a face is taken from one side or both matters.
export const CASTER = [new THREE.MeshBasicMaterial({ side: THREE.FrontSide }), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })];

// Turn built parts into a renderable object.
export function toObject(parts, mats, { shadow = true } = {}) {
  const group = new THREE.Group();
  for (const p of parts) {
    const m = new THREE.Mesh(p.geometry, mats[p.key]);
    m.castShadow = shadow;
    m.receiveShadow = true;
    // (a part sits where its group does: there is no place of its own to work out every frame)
    m.matrixAutoUpdate = false; m.matrixWorldNeedsUpdate = true;
    group.add(m);
  }
  return group;
}
