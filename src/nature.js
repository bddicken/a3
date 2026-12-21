// Procedural vegetation and rocks: branching trees with leaf-cluster cards,
// conifers, fractured boulders, grass tufts and wheat.

import * as THREE from 'three';
import { Geo, REP, V, FAR_PIECE, weldParts } from './geo.js';
import { mulberry32 } from './noise.js';

const TAU = Math.PI * 2;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function finishGeo(pos, nrm, uv, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// Tapered tubes following a list of points: trunks, boughs and twigs.
class Tubes {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.idx = []; }
  limb(pts, radii, k, tint = 1) {
    const n = pts.length, base = this.pos.length / 3;
    const T = new THREE.Vector3(), N = new THREE.Vector3(1, 0, 0), B = new THREE.Vector3();
    T.subVectors(pts[1], pts[0]).normalize();
    if (Math.abs(T.x) > 0.9) N.set(0, 0, 1);
    const uRep = Math.max(1, Math.round(TAU * radii[0] * REP.bark));
    let vAcc = 0;
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)]).normalize();
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      if (i > 0) vAcc += pts[i].distanceTo(pts[i - 1]);
      const p = pts[i], r = radii[i];
      for (let j = 0; j <= k; j++) {
        const a = (j / k) * TAU, c = Math.cos(a), s = Math.sin(a);
        const dx = N.x * c + B.x * s, dy = N.y * c + B.y * s, dz = N.z * c + B.z * s;
        this.pos.push(p.x + dx * r, p.y + dy * r, p.z + dz * r);
        this.nrm.push(dx, dy, dz);
        this.uv.push((j / k) * uRep, vAcc * REP.bark);
        this.col.push(tint, tint, tint);
      }
    }
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < k; j++) {
        const a = base + i * (k + 1) + j, b = a + 1, c = a + k + 1, d = c + 1;
        this.idx.push(a, b, c, b, d, c);
      }
  }
  geometry() { return finishGeo(this.pos, this.nrm, this.uv, this.col, this.idx); }
}

// Textured cut-out quads: leaf clusters, conifer boughs.
class Cards {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.idx = []; }
  quad(a, b, c, d, uvs, nrm, cols) {
    const base = this.pos.length / 3;
    const P = [a, b, c, d];
    for (let i = 0; i < 4; i++) {
      this.pos.push(P[i].x, P[i].y, P[i].z);
      this.uv.push(uvs[i * 2], uvs[i * 2 + 1]);
      const n = nrm ? (Array.isArray(nrm) ? nrm[i] : nrm) : null;
      this.nrm.push(n ? n.x : 0, n ? n.y : 1, n ? n.z : 0);
      const cc = Array.isArray(cols) ? cols[i] : cols ?? 1;
      this.col.push(cc, cc, cc);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // Round the shading: normals point away from the crown centre, and the
  // inside of the crown is darkened as if self-shadowed.
  shadeAsCrown(rnd, tintFn) {
    const n = this.pos.length / 3;
    const c = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) c.add(p.fromArray(this.pos, i * 3));
    c.multiplyScalar(1 / n);
    let R = 0;
    for (let i = 0; i < n; i++) R = Math.max(R, p.fromArray(this.pos, i * 3).distanceTo(c));
    for (let q = 0; q < n; q += 4) {
      const tint = tintFn ? tintFn(rnd) : [1, 1, 1];
      for (let i = q; i < q + 4; i++) {
        p.fromArray(this.pos, i * 3).sub(c);
        const f = p.length() / R, up = p.y / R;
        p.normalize();
        p.y += 0.45;
        p.normalize();
        this.nrm[i * 3] = p.x; this.nrm[i * 3 + 1] = p.y; this.nrm[i * 3 + 2] = p.z;
        const k = (0.36 + 0.7 * Math.pow(f, 1.4)) * (0.9 + up * 0.22);
        this.col[i * 3] = k * tint[0]; this.col[i * 3 + 1] = k * tint[1]; this.col[i * 3 + 2] = k * tint[2];
      }
    }
  }
  geometry() { return finishGeo(this.pos, this.nrm, this.uv, this.col, this.idx); }
}

// ----------------------------------------------------------------- trees ----

// A tree is made four times over from the one growing of it, leaf for leaf in the same places:
//   parts    the whole of it, to be seen close to
//   far      for further off: limbs too thin to make out at that distance are left out (twigs, mostly, which the
//            crown all but hides anyway) and the rest are made of fewer pieces. The leaves are the same ones.
//   distant  for a long way off, and for weaker machines: the trunk alone, and every other clump of leaves, each a
//            little bigger so that the crown stays as full. (A conifer has none: with half its boughs gone it is
//            plainly a thinner tree, so it stays as it is far off.)
//   shadow   what casts its shadow, at any distance: the trunk and every other clump or bough, which is all the
//            same to the sun
// `tiers` says how small a thing has to be on the screen for each plainer model to do (see Scatter in cull.js):
// the far one where a twig can no longer be seen, the distant one where a leaf cannot.
export const DISTANT_PIECE = FAR_PIECE * 4;
const FAR_LIMB = FAR_PIECE / 2, DISTANT_LIMB = 0.04; // (how thick a limb is still drawn, as its radius where it starts)
const lodsOf = (parts, far, distant, shadow, height) => ({ parts, tiers: [{ parts: far, piece: FAR_PIECE }, { parts: distant, piece: DISTANT_PIECE }], shadow, height });
const woodOf = (W, key) => (W.idx.length ? [{ key, geometry: W.geometry() }] : []); // (a bush far off has no wood to speak of)

// Every other card (of `group` together), each grown about its own middle.
function thinned(L, grow = 1.3, group = 1) {
  const C = new Cards();
  for (let q = 0, n = L.pos.length / 12; q < n; q++) {
    if (Math.floor(q / group) % 2) continue;
    const a = q * 4, base = C.pos.length / 3;
    let cx = 0, cy = 0, cz = 0;
    for (let i = a; i < a + 4; i++) { cx += L.pos[i * 3] / 4; cy += L.pos[i * 3 + 1] / 4; cz += L.pos[i * 3 + 2] / 4; }
    for (let i = a; i < a + 4; i++) {
      C.pos.push(cx + (L.pos[i * 3] - cx) * grow, cy + (L.pos[i * 3 + 1] - cy) * grow, cz + (L.pos[i * 3 + 2] - cz) * grow);
      C.nrm.push(L.nrm[i * 3], L.nrm[i * 3 + 1], L.nrm[i * 3 + 2]);
      C.uv.push(L.uv[i * 2], L.uv[i * 2 + 1]);
      C.col.push(L.col[i * 3], L.col[i * 3 + 1], L.col[i * 3 + 2]);
    }
    C.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return C.geometry();
}

// `light`: the same tree, branch for branch and leaf for leaf, with its wood in fewer pieces (a third of the
// triangles: most of a tree's are in boughs and twigs that the crown all but hides). For weaker machines.
function broadleaf(seed, o, light = false) {
  const rnd = mulberry32(seed);
  const W = new Tubes(), Wf = new Tubes(), Wd = new Tubes(), L = new Cards();
  const u = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();

  const leafCard = (c, size) => {
    n.set(rnd() - 0.5, rnd() - 0.5 + 0.5, rnd() - 0.5).normalize();
    a.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(n).normalize().multiplyScalar(size / 2);
    b.crossVectors(n, a).normalize().multiplyScalar(size / 2);
    const q = (rnd() * 4) | 0, u0 = (q % 2) * 0.5 + 0.01, v0 = (q >> 1) * 0.5 + 0.01, w = 0.48;
    L.quad(
      c.clone().sub(a).sub(b), c.clone().add(a).sub(b), c.clone().add(a).add(b), c.clone().sub(a).add(b),
      [u0, v0, u0 + w, v0, u0 + w, v0 + w, u0, v0 + w],
    );
  };

  const grow = (p, dir, len, r, depth) => {
    const segs = depth === 0 ? 6 : depth === 1 ? 4 : 2;
    const k = depth === 0 ? 9 : depth === 1 ? 6 : 4;
    const pts = [p.clone()], rad = [], d = dir.clone();
    for (let i = 1; i <= segs; i++) {
      const wob = depth === 0 ? 0.1 : 0.34;
      d.x += (rnd() - 0.5) * wob; d.z += (rnd() - 0.5) * wob;
      if (depth) d.y += 0.1;
      d.normalize();
      pts.push(pts[i - 1].clone().addScaledVector(d, len / segs));
    }
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      let rr = r * (1 - t * (depth === 0 ? 0.32 : 0.6));
      if (depth === 0) rr *= 1 + 0.9 * Math.exp(-t * 10);
      rad.push(Math.max(rr, 0.006));
    }
    if (light) {
      // (the limb keeps its course, and what grows from it its place: only the points along it are fewer)
      const keep = depth === 0 ? [0, 1, 2, 4, 6] : depth === 1 ? [0, 2, 4] : [0, 2];
      W.limb(keep.map((i) => pts[i]), keep.map((i) => rad[i]), depth === 0 ? 6 : depth === 1 ? 4 : 3, depth === 0 ? 1 : 0.9);
    } else W.limb(pts, rad, k, depth === 0 ? 1 : 0.9);
    // the same limb for further off, if it is thick enough to be seen from there
    if (r >= FAR_LIMB) {
      const keep = depth === 0 ? [0, 1, 2, 4, 6] : depth === 1 ? [0, 2, 4] : [0, 2];
      Wf.limb(keep.map((i) => pts[i]), keep.map((i) => rad[i]), depth === 0 ? 5 : r >= 0.03 ? 4 : 3, depth === 0 ? 1 : 0.9);
    }
    if (r >= DISTANT_LIMB) {
      const keep = depth === 0 ? [0, 1, 3, 6] : [0, segs];
      Wd.limb(keep.map((i) => pts[i]), keep.map((i) => rad[i]), 4, depth === 0 ? 1 : 0.9);
    }
    const at = (t) => {
      const f = Math.min(segs - 1e-4, t * segs), i = Math.floor(f);
      return { p: pts[i].clone().lerp(pts[i + 1], f - i), r: rad[i] + (rad[i + 1] - rad[i]) * (f - i) };
    };
    if (depth >= 2) {
      for (let c = 0; c < o.cards; c++) {
        const t = 0.25 + rnd() * 0.9;
        const s = at(Math.min(t, 1)).p;
        if (t > 1) s.addScaledVector(d, (t - 1) * len);
        s.x += (rnd() - 0.5) * 0.42; s.y += (rnd() - 0.5) * 0.36; s.z += (rnd() - 0.5) * 0.42;
        leafCard(s, o.cardSize * (0.75 + rnd() * 0.6));
      }
      return;
    }
    // side branches
    u.set(d.z, 0, -d.x);
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
    u.normalize();
    v.crossVectors(d, u).normalize();
    const kids = depth === 0 ? o.boughs : 3;
    const az0 = rnd() * TAU;
    for (let c = 0; c < kids; c++) {
      const t = depth === 0 ? o.fork + (1 - o.fork) * (c / Math.max(1, kids - 1)) : 0.4 + 0.55 * ((c + rnd() * 0.6) / kids);
      const s = at(t);
      const az = az0 + c * 2.399 + (rnd() - 0.5) * 0.7;
      const tilt = depth === 0 ? o.spread * (0.8 + rnd() * 0.4) : 0.65 + rnd() * 0.5;
      const cd = d.clone().multiplyScalar(Math.cos(tilt))
        .addScaledVector(u, Math.cos(az) * Math.sin(tilt)).addScaledVector(v, Math.sin(az) * Math.sin(tilt)).normalize();
      const cl = depth === 0 ? o.boughLen * (0.85 + rnd() * 0.3) : len * (0.6 + rnd() * 0.2);
      grow(s.p, cd, cl, s.r * (depth === 0 ? 0.52 : 0.6), depth + 1);
    }
    // the limb carries on past its last fork
    grow(pts[segs], d, depth === 0 ? o.leader : len * 0.62, rad[segs] * 0.85, depth + 1);
  };

  grow(V(0, -0.06, 0), V((rnd() - 0.5) * 0.14, 1, (rnd() - 0.5) * 0.14).normalize(), o.trunkH, o.trunkR, 0);
  L.shadeAsCrown(rnd, (r) => { const k = 0.9 + r() * 0.22; return [k * (0.95 + r() * 0.14), k, k * (0.92 + r() * 0.1)]; });
  let top = 0;
  for (let i = 1; i < L.pos.length; i += 3) top = Math.max(top, L.pos[i]);
  const leaves = { key: 'leaves', geometry: L.geometry() };
  const distant = [...woodOf(Wd, 'treeBark'), { key: 'leaves', geometry: thinned(L) }];
  return lodsOf([{ key: 'treeBark', geometry: W.geometry() }, leaves], [...woodOf(Wf, 'treeBark'), leaves], distant, distant, top);
}

function conifer(seed, o, light = false) {
  const rnd = mulberry32(seed);
  // (the light tree is what the whole one is seen as from further off: a light one has no far model of its own)
  const W = new Tubes(), Wf = light ? W : new Tubes(), Wd = new Tubes(), L = new Cards(), Lf = light ? L : new Cards(), Ld = new Cards();
  const H = o.height, lean = V((rnd() - 0.5) * 0.06, 1, (rnd() - 0.5) * 0.06).normalize();
  const pts = [], rad = [];
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    pts.push(V(lean.x * H * t, -0.06 + H * t, lean.z * H * t));
    rad.push(o.trunkR * (1 - t * 0.93) * (1 + 0.7 * Math.exp(-t * 14)));
  }
  if (!light) W.limb(pts, rad, 8);
  for (const [T, keep, k] of [[Wf, [0, 1, 3, 6, 9], 5], [Wd, [0, 1, 5, 9], 4]]) T.limb(keep.map((i) => pts[i]), keep.map((i) => rad[i]), k);
  const up = V(0, 1, 0), dir = new THREE.Vector3(), d2 = new THREE.Vector3(), side = new THREE.Vector3(), vert = new THREE.Vector3(), nrm = new THREE.Vector3();
  const levels = o.levels;
  let boughs = 0;
  const bough = (pb, az, pitch, len, w, shade) => {
    dir.set(Math.cos(az) * Math.cos(pitch), Math.sin(pitch), Math.sin(az) * Math.cos(pitch));
    d2.set(Math.cos(az) * Math.cos(pitch - 0.38), Math.sin(pitch - 0.38), Math.sin(az) * Math.cos(pitch - 0.38));
    const pm = pb.clone().addScaledVector(dir, len * 0.5), pt = pm.clone().addScaledVector(d2, len * 0.5);
    side.set(-Math.sin(az), 0, Math.cos(az)).multiplyScalar(w);
    vert.crossVectors(side, dir).normalize().multiplyScalar(w * 0.5);
    nrm.set(Math.cos(az) * 0.6, 0.75, Math.sin(az) * 0.6).normalize();
    const every = boughs++ % 2 === 0; // (for the shadow, every other bough, each half as wide again)
    for (const ax of [side, vert]) {
      const n = nrm.clone();
      // one card from the trunk to the tip, where the full bough has two with a bend between them
      const flat = (C, x = ax) => C.quad(pb.clone().sub(x), pb.clone().add(x), pt.clone().add(x), pt.clone().sub(x),
        [0, 1, 1, 1, 1, 0, 0, 0], n, [shade * 0.42, shade * 0.42, shade * 1.1, shade * 1.1]);
      flat(Lf);
      if (every) flat(Ld, ax.clone().multiplyScalar(1.5));
      if (light) continue;
      L.quad(pb.clone().sub(ax), pb.clone().add(ax), pm.clone().add(ax), pm.clone().sub(ax),
        [0, 1, 1, 1, 1, 0.5, 0, 0.5], n, [shade * 0.42, shade * 0.42, shade * 0.8, shade * 0.8]);
      L.quad(pm.clone().sub(ax), pm.clone().add(ax), pt.clone().add(ax), pt.clone().sub(ax),
        [0, 0.5, 1, 0.5, 1, 0, 0, 0], n, [shade * 0.8, shade * 0.8, shade * 1.1, shade * 1.1]);
    }
  };
  for (let l = 0; l < levels; l++) {
    const f = l / (levels - 1);
    const y = H * (o.skirt + (1 - o.skirt) * f * 0.96);
    const len = (o.spread * Math.pow(1 - f, 0.8) + 0.12) * (0.9 + rnd() * 0.2);
    const count = f > 0.85 ? 5 : f > 0.5 ? 7 : 9;
    const pitch = -0.5 + f * 0.95; // lower boughs droop, upper ones reach up
    const az0 = rnd() * TAU;
    for (let c = 0; c < count; c++) {
      const az = az0 + (c / count) * TAU + (rnd() - 0.5) * 0.4;
      const yy = y + (rnd() - 0.5) * 0.1;
      const pb = V(lean.x * yy, yy, lean.z * yy);
      const ll = len * (0.8 + rnd() * 0.35);
      bough(pb, az, pitch + (rnd() - 0.5) * 0.2, ll, Math.max(0.17, ll * 0.42), 0.7 + f * 0.34);
    }
  }
  // leader
  const tip = V(lean.x * H, H, lean.z * H);
  for (const ax of [V(0.11, 0, 0), V(0, 0, 0.11)]) {
    const base = tip.clone().addScaledVector(up, -0.45), top = tip.clone().addScaledVector(up, 0.12);
    for (const C of new Set([L, Lf, Ld])) C.quad(base.clone().sub(ax), base.clone().add(ax), top.clone().add(ax), top.clone().sub(ax), [0, 1, 1, 1, 1, 0, 0, 0], up, 1);
  }
  const parts = [{ key: 'pineBark', geometry: W.geometry() }, { key: 'pine', geometry: L.geometry() }];
  const far = light ? parts : [{ key: 'pineBark', geometry: Wf.geometry() }, { key: 'pine', geometry: Lf.geometry() }];
  return lodsOf(parts, far, far, [{ key: 'pineBark', geometry: Wd.geometry() }, { key: 'pine', geometry: Ld.geometry() }], H + 0.1);
}

export const TREE_VARIANTS = {
  oakA: [
    { fn: broadleaf, seed: 101, o: { trunkH: 1.15, trunkR: 0.085, boughs: 5, fork: 0.6, spread: 0.95, boughLen: 1.05, leader: 0.7, cards: 9, cardSize: 0.66 } },
    { fn: broadleaf, seed: 137, o: { trunkH: 0.95, trunkR: 0.1, boughs: 6, fork: 0.55, spread: 1.1, boughLen: 1.15, leader: 0.55, cards: 8, cardSize: 0.7 } },
    { fn: broadleaf, seed: 419, o: { trunkH: 1.0, trunkR: 0.13, boughs: 7, fork: 0.48, spread: 1.15, boughLen: 1.4, leader: 0.6, cards: 8, cardSize: 0.78 } }, // an old giant
    { fn: broadleaf, seed: 557, o: { trunkH: 0.8, trunkR: 0.09, boughs: 5, fork: 0.4, spread: 1.25, boughLen: 1.0, leader: 0.45, cards: 9, cardSize: 0.62 } }, // low and wide
  ],
  oakB: [
    { fn: broadleaf, seed: 211, o: { trunkH: 1.7, trunkR: 0.065, boughs: 4, fork: 0.62, spread: 0.62, boughLen: 0.8, leader: 0.75, cards: 9, cardSize: 0.56 } },
    { fn: broadleaf, seed: 263, o: { trunkH: 1.45, trunkR: 0.07, boughs: 5, fork: 0.5, spread: 0.75, boughLen: 0.85, leader: 0.8, cards: 8, cardSize: 0.6 } },
    { fn: broadleaf, seed: 601, o: { trunkH: 2.05, trunkR: 0.075, boughs: 5, fork: 0.66, spread: 0.7, boughLen: 0.9, leader: 0.9, cards: 9, cardSize: 0.6 } }, // high forest canopy
    { fn: broadleaf, seed: 677, o: { trunkH: 1.25, trunkR: 0.06, boughs: 6, fork: 0.42, spread: 0.85, boughLen: 0.7, leader: 0.7, cards: 8, cardSize: 0.52 } }, // rounder
  ],
  // birch: a slim pale trunk and a light, airy crown
  birch: [
    { fn: broadleaf, seed: 709, o: { trunkH: 1.6, trunkR: 0.048, boughs: 5, fork: 0.45, spread: 0.5, boughLen: 0.72, leader: 0.9, cards: 6, cardSize: 0.46 } },
    { fn: broadleaf, seed: 761, o: { trunkH: 1.35, trunkR: 0.044, boughs: 4, fork: 0.5, spread: 0.6, boughLen: 0.66, leader: 0.75, cards: 6, cardSize: 0.44 } },
    { fn: broadleaf, seed: 823, o: { trunkH: 1.9, trunkR: 0.052, boughs: 6, fork: 0.5, spread: 0.45, boughLen: 0.7, leader: 1.0, cards: 6, cardSize: 0.46 } },
  ],
  // poplar: a tall column of upswept boughs
  poplar: [
    { fn: broadleaf, seed: 877, o: { trunkH: 2.3, trunkR: 0.07, boughs: 11, fork: 0.16, spread: 0.22, boughLen: 0.62, leader: 1.0, cards: 7, cardSize: 0.44 } },
    { fn: broadleaf, seed: 941, o: { trunkH: 1.9, trunkR: 0.062, boughs: 10, fork: 0.18, spread: 0.24, boughLen: 0.56, leader: 0.9, cards: 7, cardSize: 0.44 } },
  ],
  pine: [
    { fn: conifer, seed: 307, o: { height: 4.1, trunkR: 0.075, levels: 19, spread: 1.0, skirt: 0.14 } },
    { fn: conifer, seed: 353, o: { height: 3.4, trunkR: 0.065, levels: 16, spread: 0.9, skirt: 0.2 } },
    { fn: conifer, seed: 1013, o: { height: 4.9, trunkR: 0.072, levels: 23, spread: 0.72, skirt: 0.24 } }, // a tall narrow spire
    { fn: conifer, seed: 1069, o: { height: 2.7, trunkR: 0.07, levels: 13, spread: 1.08, skirt: 0.07 } }, // short and bushy to the ground
  ],
};

// How each species' bark and foliage are tinted (instance colour, multiplied in).
export const TREE_TINT = {
  birch: { bark: [2.5, 2.45, 2.3], leaf: [1.12, 1.16, 0.78] },
  poplar: { bark: [1.25, 1.25, 1.15], leaf: [0.92, 1.08, 0.82] },
  oakB: { leaf: [0.96, 1.0, 0.9] },
};

// Shrubs: a crown with next to no trunk, for hedgerows and the forest edge.
const SHRUBS = [
  { seed: 1201, o: { trunkH: 0.16, trunkR: 0.035, boughs: 6, fork: 0.3, spread: 1.15, boughLen: 0.42, leader: 0.28, cards: 7, cardSize: 0.42 } },
  { seed: 1259, o: { trunkH: 0.1, trunkR: 0.03, boughs: 5, fork: 0.3, spread: 1.3, boughLen: 0.34, leader: 0.2, cards: 7, cardSize: 0.36 } },
  { seed: 1301, o: { trunkH: 0.24, trunkR: 0.035, boughs: 7, fork: 0.35, spread: 0.9, boughLen: 0.5, leader: 0.4, cards: 6, cardSize: 0.44 } },
];
export const SHRUB_VARIANTS = SHRUBS.length;
export function shrubModel(variant, light = false) {
  const v = SHRUBS[variant % SHRUBS.length];
  return broadleaf(v.seed, v.o, light);
}

export function treeModel(type, variant, light = false) {
  const v = TREE_VARIANTS[type][variant % TREE_VARIANTS[type].length];
  return v.fn(v.seed, v.o, light);
}

// ----------------------------------------------------------------- rocks ----

// A boulder is a sphere cut by random planes, which gives the flat faces and
// sharp arrises of fractured stone.
function boulder(g, rnd, x, y, z, r, squash, detail = r > 0.22 ? 3 : 2) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const planes = [];
  const count = 7 + ((rnd() * 5) | 0);
  for (let i = 0; i < count; i++) {
    const n = V(rnd() - 0.5, (rnd() - 0.5) * 0.9, rnd() - 0.5).normalize();
    planes.push([n, 0.55 + rnd() * 0.38]);
  }
  const p = geo.attributes.position, nrm = geo.attributes.normal, d = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    let rr = 1;
    nn.copy(d);
    for (const [n, c] of planes) {
      const dn = d.dot(n);
      if (dn > 1e-3 && c / dn < rr) { rr = c / dn; nn.copy(n); }
    }
    // faces keep their plane's normal (flat, with a soft arris where two meet)
    nn.lerp(d, 0.06);
    nn.y /= squash;
    nn.normalize();
    nrm.setXYZ(i, nn.x, nn.y, nn.z);
    rr *= 1 + Math.sin(d.x * 9 + d.y * 7) * Math.cos(d.z * 8 + d.x * 3) * 0.02;
    p.setXYZ(i, d.x * rr * r, d.y * rr * r * squash, d.z * rr * r);
  }
  g.add(geo, { x, y, z, ry: rnd() * TAU, rx: (rnd() - 0.5) * 0.4 });
}

// The outcrops: [main radius, squash, how many lesser boulders, how far out, their size, base colour, form]
const ROCKS = [
  [0.34, 0.72, 2, 0.24, 0.13, '#dcd6ca'], [0.37, 0.72, 3, 0.24, 0.13, '#dcd6ca'], [0.4, 0.72, 4, 0.24, 0.13, '#dcd6ca'],
  [0.27, 1.45, 3, 0.26, 0.1, '#d0cac0', 'spire'], // a standing stone with a leaning neighbour
  [0.46, 0.42, 3, 0.3, 0.16, '#e2dac9', 'slab'], // low flat shelves
  [0.2, 0.8, 8, 0.2, 0.1, '#d6d0c6'], // a jumble of small boulders
  [0.47, 0.92, 1, 0.38, 0.1, '#ccc7bf'], // one great boulder
  [0.32, 0.55, 4, 0.2, 0.14, '#e4dac6', 'stack'], // ledges piled on each other
];
export const ROCK_VARIANTS = ROCKS.length;

export function rockModel(variant) {
  const [R, sq, n, out, small, tint, form] = ROCKS[variant % ROCKS.length];
  const g = new Geo(500 + variant * 17, { jitter: 0.12 });
  const rnd = g.rng;
  g.mat('rock', tint);
  boulder(g, rnd, 0, R * sq * 0.3, 0, R, sq);
  if (form === 'spire') boulder(g, rnd, 0.2, 0.2, 0.08, 0.19, 1.6);
  if (form === 'stack') { boulder(g, rnd, 0.05, 0.3, -0.03, 0.25, 0.5); boulder(g, rnd, -0.04, 0.46, 0.04, 0.17, 0.55); }
  for (let i = 0; i < n; i++) {
    const a = (i / Math.max(1, n)) * TAU + rnd(), rad = out + rnd() * 0.16, s = small + rnd() * 0.14;
    boulder(g, rnd, Math.cos(a) * rad, s * 0.35, Math.sin(a) * rad, s, form === 'slab' ? 0.4 + rnd() * 0.15 : 0.7 + rnd() * 0.25);
  }
  const parts = g.build();
  // moss on upward faces, damp darkening near the ground
  const geo = parts[0].geometry, P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color;
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i), ny = N.getY(i);
    const speck = Math.sin(P.getX(i) * 23.1 + P.getZ(i) * 17.7) * 0.5 + 0.5;
    const moss = sstep(0.55, 0.95, ny) * sstep(0.25, 0.7, speck) * 0.75;
    const ao = 0.6 + 0.4 * sstep(0, 0.2, y);
    C.setXYZ(i, C.getX(i) * ao * (1 - moss * 0.42), C.getY(i) * ao * (1 - moss * 0.18), C.getZ(i) * ao * (1 - moss * 0.6));
  }
  return { parts, height: form === 'spire' ? 0.8 : 0.5 };
}

// A single dressed/rough stone, used for scattered field stones and props.
// (From further off the same stone, broken along the same planes, in fewer faces; and that one casts the shadow.)
export function stoneModel(seed, r = 0.1) {
  const make = (detail) => {
    const g = new Geo(seed, { jitter: 0.1 });
    g.mat('rock');
    boulder(g, g.rng, 0, r * 0.4, 0, r, 0.7, detail);
    return weldParts(g.build());
  };
  const far = make(1);
  return { parts: make(), tiers: [{ parts: far, piece: FAR_PIECE }], shadow: far, height: r };
}

// ------------------------------------------------------- ground cover ----

function cardGeo(quads) {
  const c = new Cards();
  for (const q of quads) c.quad(...q);
  return c.geometry();
}

// Two crossed cut-out quads. flowers = use the right half of the atlas.
export function grassGeometry(flowers = false) {
  const w = 0.11, h = 0.115, u0 = flowers ? 0.5 : 0, u1 = u0 + 0.5;
  const up = V(0, 1, 0), quads = [];
  for (const a of [0.3, 0.3 + Math.PI / 2 + 0.2, 0.3 + Math.PI * 1.2]) {
    const dx = Math.cos(a) * w, dz = Math.sin(a) * w, lx = Math.sin(a) * 0.03, lz = -Math.cos(a) * 0.03;
    quads.push([V(-dx, 0, -dz), V(dx, 0, dz), V(dx + lx, h, dz + lz), V(-dx + lx, h, -dz + lz), [u0, 1, u1, 1, u1, 0, u0, 0], up, [0.95, 0.95, 1.3, 1.3]]);
  }
  return cardGeo(quads);
}

// One tile's worth of standing wheat: rows of cut-out stalk cards.
export function cropGeometry() {
  const rnd = mulberry32(77), up = V(0, 1, 0), quads = [];
  const h = 0.3;
  for (let r = 0; r < 9; r++) {
    const z = -0.44 + r * 0.11 + (rnd() - 0.5) * 0.03, lean = (rnd() - 0.5) * 0.06, u0 = rnd() * 0.4;
    quads.push([V(-0.5, 0, z), V(0.5, 0, z), V(0.5, h, z + lean), V(-0.5, h, z + lean), [u0, 1, u0 + 0.6, 1, u0 + 0.6, 0, u0, 0], up, [0.55, 0.55, 1, 1]]);
  }
  for (let r = 0; r < 6; r++) {
    const x = -0.42 + r * 0.168 + (rnd() - 0.5) * 0.04, lean = (rnd() - 0.5) * 0.06, u0 = rnd() * 0.4;
    quads.push([V(x, 0, -0.5), V(x, 0, 0.5), V(x + lean, h, 0.5), V(x + lean, h, -0.5), [u0, 1, u0 + 0.6, 1, u0 + 0.6, 0, u0, 0], up, [0.55, 0.55, 1, 1]]);
  }
  return cardGeo(quads);
}
