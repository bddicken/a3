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

export class Geo {
  constructor(seed = 1, { jitter = 0.1, uvMul = 1 } = {}) {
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
  add(g, t = {}) {
    if (g.index) g = g.toNonIndexed();
    const key = t.key || this.key;
    if (t.sx !== undefined || t.sy !== undefined || t.sz !== undefined)
      g.applyMatrix4(_m.makeScale(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1));
    const pos = g.attributes.position, n = pos.count;
    const rep = (REP[key] ?? 1) * this.uvMul;
    const ou = this.rng() * 7, ov = this.rng() * 7;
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
    if (t.matrix) g.applyMatrix4(t.matrix);
    else {
      _q.setFromEuler(_e.set(t.rx || 0, t.ry || 0, t.rz || 0));
      g.applyMatrix4(_m.compose(_p.set(t.x || 0, t.y || 0, t.z || 0), _q, _s.set(1, 1, 1)));
    }
    g.applyMatrix4(this.stack[this.stack.length - 1]);
    const arr = new Float32Array(n * 3);
    _c.set(t.tint || this.tint).multiplyScalar(1 + (this.rng() - 0.5) * (t.jitter ?? this.jitter));
    for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    g.userData.stage = this.stageId;
    (this.buckets[key] || (this.buckets[key] = [])).push(g);
    return this;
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
    return this.add(new THREE.BoxGeometry(w, h, d), { x, y: y + h / 2, z, ...o, grain });
  }

  // Box of cross-section (w x d) running from point a to point b.
  beam(a, b, w, d, o = {}) {
    const dir = _d.subVectors(b, a), len = dir.length();
    _q.setFromUnitVectors(Y, dir.normalize());
    const m = new THREE.Matrix4().compose(_p.addVectors(a, b).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    return this.add(new THREE.BoxGeometry(w, len, d), { ...o, matrix: m, grain: 1 });
  }

  // Round pole from a to b (r0 at a, r1 at b).
  rod(a, b, r0, r1 = r0, o = {}) {
    const dir = _d.subVectors(b, a), len = dir.length();
    _q.setFromUnitVectors(Y, dir.normalize());
    const m = new THREE.Matrix4().compose(_p.addVectors(a, b).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    const rep = (REP[o.key || this.key] ?? 1) * this.uvMul;
    return this.add(new THREE.CylinderGeometry(r1, r0, len, o.seg || 8, 1, !!o.open),
      { ...o, matrix: m, uv: [Math.max(1, Math.round(Math.PI * (r0 + r1) * rep)), len * rep] });
  }

  cyl(x, y, z, rTop, rBot, h, o = {}) {
    const rep = (REP[o.key || this.key] ?? 1) * this.uvMul;
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, o.seg || 10, 1, !!o.open),
      { x, y: y + h / 2, z, ...o, uv: [Math.max(1, Math.round(Math.PI * (rTop + rBot) * rep)), h * rep] });
  }

  cone(x, y, z, r, h, o = {}) { return this.cyl(x, y, z, 0.0001, r, h, o); }

  sphere(x, y, z, r, o = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg || 12, o.rings || 8, 0, Math.PI * 2, o.t0 || 0, o.t1 || Math.PI), { x, y, z, ...o });
  }

  blob(x, y, z, r, o = {}) {
    return this.add(new THREE.IcosahedronGeometry(r, o.detail ?? 1), { x, y, z, ...o });
  }

  capsule(x, y, z, r, len, o = {}) {
    const rep = (REP[o.key || this.key] ?? 1) * this.uvMul;
    return this.add(new THREE.CapsuleGeometry(r, len, 4, o.seg || 10),
      { x, y, z, ...o, uv: [Math.max(1, Math.round(2 * Math.PI * r * rep)), (len + 2 * r) * rep] });
  }

  // Surface of revolution from [[radius, height], ...] profile points.
  lathe(x, y, z, pts, o = {}) {
    const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), o.seg || 12);
    const rep = (REP[o.key || this.key] ?? 1) * this.uvMul;
    const rMax = Math.max(...pts.map((p) => p[0])), hSpan = pts[pts.length - 1][1] - pts[0][1];
    return this.add(g, { x, y, z, ...o, uv: o.uvRep || [Math.max(1, Math.round(2 * Math.PI * rMax * rep)), Math.abs(hSpan) * rep] });
  }

  torus(x, y, z, r, tube, o = {}) {
    return this.add(new THREE.TorusGeometry(r, tube, o.tubeSeg || 6, o.seg || 16), { x, y, z, ...o, uv: [Math.max(1, Math.round(2 * Math.PI * r * (REP[o.key || this.key] ?? 1) * this.uvMul)), 1] });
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

  // grime: height (world units) over which surfaces darken toward the ground.
  build({ grime = 0 } = {}) {
    const out = [];
    for (const key of Object.keys(this.buckets)) {
      const list = this.buckets[key].slice().sort((a, b) => a.userData.stage - b.userData.stage);
      // cloth that was never told to fly hangs still
      if (key === 'flag') for (const f of list) if (!f.attributes.aWave) f.setAttribute('aWave', new THREE.BufferAttribute(new Float32Array(f.attributes.position.count * 4), 4));
      const g = mergeGeometries(list, false);
      const stageEnds = [];
      for (let s = 0, i = 0, n = 0; s < STAGES; s++) {
        while (i < list.length && list[i].userData.stage <= s) n += list[i++].attributes.position.count;
        stageEnds.push(n);
      }
      if (grime) {
        const p = g.attributes.position, c = g.attributes.color;
        for (let i = 0; i < p.count; i++) {
          const t = Math.min(1, Math.max(0, p.getY(i) / grime));
          const k = 0.66 + 0.34 * t * t * (3 - 2 * t);
          c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
        }
      }
      g.computeBoundingBox();
      g.computeBoundingSphere();
      out.push({ key, geometry: g, stageEnds });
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
