// The ships, in the colours of either side: a round-bellied cog, a cutter and a galleon, and the guns they carry. A
// hull is planked strake by strake over one curved form, and everything else is set on that form. The bow is at +z and
// the waterline at y = 0, in tiles. What moves on her is made apart from the rest, each with the point it turns about:
// her yards, the sails under them (drawn up to the yard when she lies still) and her flags.

import * as THREE from 'three';
import { Geo, V } from '../geo.js';
import { shade, barrel, crate, sack, HP, TAU } from '../kit.js';

const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const OAK = '#7d4f2e', DECK = ['#c39a66', '#b98f5c', '#cba470', '#b48856'], HEMP = '#b79a68', IRON = '#4a4648';
export const COLOURS = [
  { plank: ['#93603a', '#a06a40', '#8a5936', '#aa7447'], tar: '#4a3022', wale: '#5c3b26', band: '#1f56a8', deep: '#153d7a', gold: '#efb347', pale: '#fbe7b2', cloth: '#f7edd2', stripe: '#2159ad', hem: '#e3a43c', silk: '#1c58bd', lid: '#c23a2c', fire: '#e9a23a' },
  { plank: ['#5a4038', '#64483c', '#523a34', '#6c4f42'], tar: '#2a1e1e', wale: '#33242a', band: '#a01f2b', deep: '#571a24', gold: '#dc9c3e', pale: '#efdcbc', cloth: '#bb2b33', stripe: '#3d2230', hem: '#e2a544', silk: '#cb2638', lid: '#e07f34', fire: '#e8d9b8' },
];
// What the browser's game has no material of its own for is drawn in the nearest it has.
const PLAIN = { brass: 'paint', copper: 'paint', enamel: 'paint', sail: 'fabric' };
export class Kit extends Geo {
  constructor(seed, plain) { super(seed, { jitter: 0.08 }); this.plain = plain; }
  mat(key, tint) { return super.mat((this.plain && PLAIN[key]) || key, tint); }
}

// ------------------------------------------------------------- shapes ------

// A curved sheet: f(u, v) over [u0, u1] x [v0, v1], cut into nu x nv and smooth to the light. It faces the way
// (along u) x (along v) points, or with `flip` the other way.
export function sheet(g, f, [u0, u1, nu], [v0, v1, nv], flip = false) {
  const n = (nu + 1) * (nv + 1), P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = [], eu = (u1 - u0) * 0.02, ev = (v1 - v0) * 0.02;
  for (let i = 0, k = 0; i <= nu; i++) for (let j = 0; j <= nv; j++, k++) {
    const u = lerp(u0, u1, i / nu), v = lerp(v0, v1, j / nv), p = f(u, v);
    const du = f(i < nu ? u + eu : u, v).sub(f(i ? u - eu : u, v)), dv = f(u, j < nv ? v + ev : v).sub(f(u, j ? v - ev : v));
    const m = du.cross(dv).normalize().multiplyScalar(flip ? -1 : 1);
    P.set([p.x, p.y, p.z], k * 3); N.set([m.x, m.y, m.z], k * 3);
    if (i < nu && j < nv) { const a = k, b = k + nv + 1; I.push(...(flip ? [a, b + 1, b, a, a + 1, b + 1] : [a, b, b + 1, a, b + 1, a + 1])); }
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setIndex(I);
  return g.add(G, { grain: 2 });
}
// A round bar bent along f(t), r thick (a number, or how thick it is at t).
export function tube(g, f, r, [t0, t1, n], seg = 5) {
  const thick = typeof r === 'number' ? () => r : r, e = (t1 - t0) / n / 8;
  const frame = (t) => {
    const p = f(t), d = f(Math.min(t1, t + e)).sub(f(Math.max(t0, t - e))).normalize(), up = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), a = V(0, 0, 0).crossVectors(up, d).normalize(), b = V(0, 0, 0).crossVectors(d, a);
    return { p, a, b };
  };
  const kept = new Map(), at = (t) => { let k = kept.get(t); if (!k) kept.set(t, k = frame(t)); return k; };
  return sheet(g, (t, w) => { const { p, a, b } = at(t), q = w * TAU, k = thick(t); return p.clone().addScaledVector(a, Math.cos(q) * k).addScaledVector(b, Math.sin(q) * k); }, [t0, t1, n], [0, 1, seg]);
}
// A squared timber w x h laid along f(t), its foot on the line.
export function timber(g, f, w, h, [t0, t1, n], ends = true) {
  const e = (t1 - t0) / n / 8, side = (t) => { const d = f(Math.min(t1, t + e)).sub(f(Math.max(t0, t - e))); return V(d.z, 0, -d.x).normalize(); };
  const c = (t, a, b) => f(t).addScaledVector(side(t), a * w / 2).add(V(0, b * h, 0));
  sheet(g, (t, k) => c(t, lerp(1, -1, k), 1), [t0, t1, n], [0, 1, 1]);
  sheet(g, (t, k) => c(t, lerp(-1, 1, k), 0), [t0, t1, n], [0, 1, 1]);
  sheet(g, (t, k) => c(t, 1, k), [t0, t1, n], [0, 1, 1]);
  sheet(g, (t, k) => c(t, -1, 1 - k), [t0, t1, n], [0, 1, 1]);
  if (ends) for (const t of [t0, t1]) g.poly([c(t, -1, 0), c(t, 1, 0), c(t, 1, 1), c(t, -1, 1)]);
  return g;
}
export const rope = (g, a, b, r = 0.007, tint = HEMP) => g.mat('rope', tint).rod(a, b, r, r, { seg: 4, open: true });
const gilt = (g, C) => g.mat('brass', C.gold);
// A flat shape drawn on something curved: `place` takes a point of the drawing to its place in the world.
function draw(g, place, pts, n = 2) {
  const [a, b, c, d = c] = pts, at = (u, v) => place(lerp(lerp(a[0], b[0], u), lerp(d[0], c[0], u), v), lerp(lerp(a[1], b[1], u), lerp(d[1], c[1], u), v));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g.poly([at(i / n, j / n), at((i + 1) / n, j / n), at((i + 1) / n, (j + 1) / n), at(i / n, (j + 1) / n)]);
}
// The device of either side, a unit wide: a compass sun, or a three-pointed thorn with a ruby in it. `place` takes a
// point of it and which layer that is in, one laid over another.
function device(g, team, C, place, fine) {
  const n = fine ? 32 : 16, on = (k) => (x, y) => place(x, y, k), p = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
  const ring = (k, r0, r1, m = n, steps = 1) => { for (let j = 0; j < steps; j++) for (let i = 0; i < m; i++) { const a = (i / m) * TAU, b = ((i + 1) / m) * TAU, q0 = lerp(r0, r1, j / steps), q1 = lerp(r0, r1, (j + 1) / steps); draw(g, on(k), q0 ? [p(a, q0), p(a, q1), p(b, q1), p(b, q0)] : [[0, 0], p(a, q1), p(b, q1)], 1); } };
  if (team) {
    g.mat('sail', '#20161f'); ring(0, 0, 0.9, n, fine ? 4 : 2);
    g.mat('sail', C.hem); ring(1, 0.88, 1);
    g.mat('sail', C.pale); draw(g, on(1), [[0, 0.86], [0.21, 0.08], [0, -0.84], [-0.21, 0.08]], fine ? 4 : 2);
    for (const s of [-1, 1]) { draw(g, on(1), [[s * 0.07, -0.66], [s * 0.68, -0.14], [s * 0.4, 0], [s * 0.13, -0.32]], fine ? 3 : 1); draw(g, on(1), [[s * 0.68, -0.14], [s * 0.58, 0.68], [s * 0.4, 0]], fine ? 3 : 1); }
    g.mat('sail', C.hem); ring(2, 0, 0.23, 12); g.mat('sail', '#ec3527'); ring(3, 0, 0.16, 10);
    return;
  }
  g.mat('sail', C.hem); ring(1, 0.87, 1);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, long = i % 2 === 0; g.mat('sail', long ? C.hem : '#d4452f'); draw(g, on(1), [p(a - 0.2, 0.34), p(a, long ? 0.82 : 0.62), p(a + 0.2, 0.34)], long && fine ? 3 : 1); }
  g.mat('sail', C.hem); ring(1, 0, 0.38, 16, fine ? 2 : 1);
  g.mat('sail', '#fff1c4'); ring(2, 0, 0.21, 12);
}

// --------------------------------------------------------------- hull ------

// The form of a hull. `half`: how far aft and forward of amidships it reaches at the keel; `rake`: how much farther at
// the rail; `beam`: half its breadth; `keel`, `rail`: how deep and how high amidships; `sheer`: how much higher the
// rail is at the stern and the bow; `stern`, `bow`: how full the ends are; `transom`: how broad the stern is cut off;
// `floor`: how broad the bottom is; `bilge`: how soon the side stands upright; `tumble`: how much it falls in again above.
export function form(F) {
  const wide = (t) => (t > 0 ? Math.pow(Math.max(0, 1 - Math.pow(t, F.bow[0])), F.bow[1]) : F.transom + (1 - F.transom) * Math.pow(Math.max(0, 1 - Math.pow(-t, F.stern[0])), F.stern[1]));
  const rail = (t) => F.rail + F.sheer[t > 0 ? 1 : 0] * Math.pow(Math.abs(t), F.curve || 2), keel = (t) => F.keel * (1 - (t > 0 ? 0.62 : 0.25) * Math.pow(Math.abs(t), 7));
  const belly = (h, t) => { const fl = F.floor * (1 - 0.72 * t * t), b = fl + (1 - fl) * Math.sin(Math.min(1, h * F.bilge) * HP); return b - (F.tumble || 0) * (h < 1 ? Math.pow(Math.max(0, h - 0.5) * 2, 1.6) : 1 + (h - 1) * 0.7); };
  const along = (t, h) => (t > 0 ? t * F.half[1] + t * t * F.rake[1] * (h - 0.35 * (1 - h) * (1 - h)) : t * F.half[0] - t * t * F.rake[0] * h);
  // `s` which side (-1 or 1), `t` where along her (-1 the stern .. 1 the bow), `h` how high up her side (0 the keel .. 1 the rail)
  const at = (s, t, h, lip = 0) => V(s * (Math.max(0.016, F.beam * wide(t) * belly(h, t)) + lip), lerp(keel(t), rail(t), h), along(t, h));
  const high = (t, y) => (y - keel(t)) / (rail(t) - keel(t));
  return { F, at, rail, keel, high, side: (s, t, y, lip = 0) => at(s, t, high(t, y), lip), deck: (t) => F.deck + (rail(t) - F.rail) * 0.55, half: (t, y) => at(1, t, high(t, y)).x };
}

// Her sides, laid from the keel up: each strake a run of planks, its foot lipped over the head of the one below.
export function planking(g, H, C, { n, nu, fine, colour, lip = 0.013, top = 1, stage = (j) => (j < n * 0.45 ? 1 : 2), gap = null }) {
  for (const s of [-1, 1]) for (let j = 0; j < n; j++) {
    const h0 = (j / n) * top, h1 = ((j + 1) / n) * top, [key, tint] = colour(j, n), c = Array.isArray(tint) ? tint : [tint];
    g.stage(stage(j));
    const cuts = fine && c.length > 1 ? [-1, -0.62, -0.2, 0.22, 0.6, 1].map((x, k) => (k && k < 5 ? x + (((j * 0.37 + k * 0.21) % 1) - 0.5) * 0.3 : x)) : [-1, 1];
    for (let k = 0; k < cuts.length - 1; k++) {
      if (gap?.(s, j, k)) continue;
      g.mat(key, c[(j * 2 + k + (s > 0 ? 1 : 0)) % c.length]);
      const m = Math.max(2, Math.round((nu * (cuts[k + 1] - cuts[k])) / 2));
      sheet(g, (t, h) => H.at(s, t, h, lip * (1 - (h - h0) / (h1 - h0)) + 0.001), [cuts[k], cuts[k + 1], m], [h0, h1, 1], s > 0);
    }
    if (fine && j && !gap) { g.mat('wood', C.tar); sheet(g, (t, k) => H.at(s, t, h0 + 0.002, lip * (1 - k)), [-1, 1, nu], [0, 1, 1], s < 0); }
  }
}
// The keel, the stem and the sternpost, and the frames that stand up from them: what there is of her before she is planked.
function bones(g, H, C, { fine, stem = 0.05, ribs = 9 }) {
  const F = H.F;
  g.stage(0).mat('wood', C.tar);
  timber(g, (t) => V(0, H.keel(t) - 0.05, lerp(-F.half[0], F.half[1] * 0.8, t)), stem * 1.5, 0.09, [0, 1, 3]);
  tube(g, (h) => { const p = H.at(1, 1, h); return V(0, p.y, p.z + 0.012); }, stem, [0, 1.12, fine ? 10 : 4], fine ? 6 : 4);
  if (!F.transom) tube(g, (h) => { const p = H.at(1, -1, h); return V(0, p.y, p.z - 0.012); }, stem, [0, 1.12, fine ? 6 : 3], fine ? 6 : 4);
  if (!fine) return;
  g.mat('wood', '#b98a58');
  for (let i = 0; i < ribs; i++) {
    const t = lerp(-0.86, 0.82, i / (ribs - 1));
    for (const s of [-1, 1]) timber(g, (h) => H.at(s, t, h, -0.05), 0.045, 0.02, [0.02, 0.97, 7], false);
  }
}
// The deck: planks laid along her, a little higher at the ends, from `t0` to `t1`.
function decking(g, H, y, [t0, t1, nt], n, tints = DECK, inset = 0.03) {
  for (let i = 0; i < n; i++) {
    g.mat('planks', tints[(i * 3) % tints.length]);
    sheet(g, (t, k) => { const yy = y(t), p = H.side(1, t, yy); return V(lerp(-1, 1, (i + k) / n) * Math.max(0.01, p.x - inset), yy, p.z); }, [t0, t1, nt], [0, 1, 1], false);
  }
}
// The inside of her bulwarks above the deck, and the rail along the top of them.
function bulwarks(g, H, C, { y, nu, fine, t0 = -1, t1 = 1, rail = C.deep, cap = 0.075, top = null }) {
  const high = top || H.rail;
  for (const s of [-1, 1]) {
    g.stage(2).mat('planks', shade(C.plank[1], 0.86));
    sheet(g, (t, k) => H.side(s, t, lerp(y(t) - 0.02, high(t), k), -0.034), [t0, t1, nu], [0, 1, 1], s < 0);
    if (fine) { g.mat('wood', C.wale); const n = Math.round(nu * 0.5); for (let i = 1; i < n; i++) { const t = lerp(t0, t1, i / n); g.beam(H.side(s, t, y(t), -0.05), H.side(s, t, high(t), -0.045), 0.034, 0.03); } }
    g.stage(4).mat('paint', rail);
    timber(g, (t) => { const p = H.side(s, t, high(t), -0.012); return p; }, cap, 0.026, [t0, t1, nu]);
    if (fine) { gilt(g, C); tube(g, (t) => H.side(s, t, high(t) + 0.004, 0.027), 0.0085, [t0, t1, nu], 4); }
  }
}
// A gilded or painted moulding along her side at the height h(t).
const moulding = (g, H, h, r, [t0, t1, n], seg = 4, lip = 0.012) => { for (const s of [-1, 1]) tube(g, (t) => H.at(s, t, h, lip), r, [t0, t1, n], seg); };

// ---------------------------------------------------------- masts, sails ---

function mast(g, C, { x = 0, y0, z, h, r = 0.055, rake = 0, fine, bands = 3 }) {
  const at = (k) => V(x, lerp(y0, h, k), z - rake * (lerp(y0, h, k) - y0));
  g.stage(4).mat('wood', '#a9764a').rod(at(0), at(1), r, r * 0.52, { seg: fine ? 10 : 6 });
  if (fine) for (let i = 0; i < bands; i++) { const k = 0.12 + i * 0.2; g.mat('rope', HEMP).cyl(0, 0, 0, r * (1.12 - k * 0.48), r * (1.14 - k * 0.48), 0.045, { x: at(k).x, y: at(k).y, z: at(k).z, seg: 9 }); }
  gilt(g, C).sphere(at(1).x, at(1).y + 0.03, at(1).z, r * 0.9, { seg: fine ? 8 : 5, rings: fine ? 6 : 3 });
  return at;
}
// The lookout's basket at a masthead.
function top(g, C, p, r, fine) {
  g.stage(4).mat('planks', C.band).cyl(p.x, p.y, p.z, r, r * 0.72, 0.13, { seg: fine ? 14 : 8, open: true });
  g.mat('planks', OAK).cyl(p.x, p.y + 0.005, p.z, r * 0.74, r * 0.7, 0.02, { seg: fine ? 14 : 8 });
  if (!fine) return;
  gilt(g, C); for (const [y, k] of [[0.004, 0.73], [0.13, 1]]) g.torus(p.x, p.y + y, p.z, r * k + 0.003, 0.011, { rx: HP, seg: 16, tubeSeg: 4 });
}
// The shrouds that stay a mast to her sides, with the ratlines the crew go up by.
function shrouds(g, H, foot, head, fine) {
  for (const s of [-1, 1]) {
    const ends = foot.map((t) => H.side(s, t, H.rail(t), 0.03)), up = head.clone().add(V(s * 0.03, 0, 0));
    g.stage(4);
    for (const p of ends) rope(g, p, up, 0.009, '#5a4632');
    if (!fine) continue;
    for (const p of ends) { g.mat('wood', '#3a281e').cyl(p.x, p.y - 0.012, p.z, 0.02, 0.02, 0.035, { seg: 6 }); }
    const n = Math.floor(ends[0].distanceTo(up) / 0.13);
    for (let i = 1; i < n * 0.9; i++) rope(g, ends[0].clone().lerp(up, i / n), ends[ends.length - 1].clone().lerp(up, i / n), 0.0055, '#8d7650');
  }
}
// A square sail and its yard, in a frame hung from the middle of the yard: broad cloths side by side, hemmed, bellied out forward.
function squareSail(kit, C, team, { w0, w1, h, belly, stripes, emblem = 0, fine = true, boom = 0.034 }) {
  const yard = kit(), g = kit();
  yard.mat('wood', '#8f6038');
  for (const s of [-1, 1]) yard.rod(V(0, 0, 0), V(s * (w0 + 0.13), 0, 0), boom, boom * 0.55, { seg: fine ? 8 : 5 });
  if (fine) {
    gilt(yard, C); for (const s of [-1, 1]) yard.sphere(s * (w0 + 0.135), 0, 0, boom * 0.8, { seg: 7, rings: 5 });
    for (let i = -4; i <= 4; i++) yard.mat('rope', HEMP).torus((i / 4) * w0 * 0.96, 0, 0, boom * 1.08, 0.008, { ry: HP, seg: 8, tubeSeg: 4 });
  }
  for (const s of [-1, 1]) rope(yard, V(s * w0, 0.02, 0), V(0, Math.min(0.42, w0 * 0.42), -0.04), 0.0065);
  const f = (u, v) => V(u * lerp(w0, w1, v) * (1 - 0.05 * Math.sin(v * Math.PI)), -0.03 - h * v + h * 0.085 * v * v * (1 - u * u), 0.03 + belly * Math.sin(v * Math.PI * 0.8) * (1 - 0.6 * u * u) + 0.012 * Math.sin(u * 21 + v * 3) * v);
  const n = stripes, hem = 0.045, nv = fine ? 10 : 5, nu = fine ? 3 : 1;
  for (let i = 0; i < n; i++) {
    const a = lerp(-1 + hem, 1 - hem, i / n), b = lerp(-1 + hem, 1 - hem, (i + 1) / n);
    g.mat('sail', i % 2 ? C.stripe : C.cloth); sheet(g, f, [a, b, nu], [0, 1 - hem, nv], true);
    g.mat('sail', C.hem); sheet(g, f, [a, b, nu], [1 - hem, 1, 1], true);
  }
  g.mat('sail', C.hem); for (const s of [-1, 1]) sheet(g, f, [Math.min(s, s * (1 - hem)), Math.max(s, s * (1 - hem)), 1], [0, 1, nv], true);
  if (fine) {
    g.mat('rope', HEMP); tube(g, (u) => f(u, 1), 0.009, [-1, 1, 14], 4); for (const s of [-1, 1]) tube(g, (v) => f(s, v), 0.009, [0, 1, 10], 4);
  }
  if (emblem) for (const s of [-1, 1]) device(g, team, C, (x, y, k) => { const v = 0.5 - (y * emblem) / h, w = lerp(w0, w1, v); return f((x * emblem) / w, v).add(V(0, 0, s * (0.007 + k * 0.0045))); }, fine);
  return { yard: yard.build(), sail: g.build() };
}
// A fore-and-aft sail between four corners (a, b): `a` along local x, `b` up. `spars`: [which part, from, to, how thick].
function trimmed(kit, C, { corners, belly, stripes, fine = true, spars = [], lines = [], lace = null }) {
  const yard = kit(), g = kit(), [A, B, D, E] = corners.map(([a, b]) => V(a, b, 0));
  // A foot fore, B foot aft, D head aft, E head fore
  const f = (u, v) => A.clone().lerp(B, u).lerp(E.clone().lerp(D, u), v).add(V(0, 0.05 * Math.sin(u * Math.PI) * (1 - v) * -1, belly * Math.sin(Math.PI * Math.pow(u, 0.8)) * Math.sin(Math.PI * clamp(v * 0.86 + 0.1, 0, 1)) + 0.008 * Math.sin(v * 19 + u * 4) * u));
  const n = stripes, hem = 0.05, nu = fine ? 8 : 4, nv = fine ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n;
    g.mat('sail', i % 2 ? C.stripe : C.cloth); sheet(g, f, [0, 1 - hem, nu], [a, b, nv]);
    g.mat('sail', C.hem); sheet(g, f, [1 - hem, 1, 1], [a, b, nv]);
  }
  if (fine) { g.mat('rope', HEMP); tube(g, (u) => f(u, 0), 0.008, [0, 1, 8], 4); tube(g, (v) => f(1, v), 0.008, [0, 1, 8], 4); tube(g, (v) => f(0, v), 0.008, [0, 1, 8], 4); }
  for (const [part, a, b, r] of spars) {
    const k = part === 'sail' ? g : yard;
    k.mat('wood', '#8f6038').rod(V(a[0], a[1], 0), V(b[0], b[1], 0), r, r * 0.62, { seg: fine ? 8 : 5 });
    if (fine) gilt(k, C).sphere(b[0], b[1], 0, r * 0.95, { seg: 7, rings: 5 });
  }
  for (const [part, a, b] of lines) rope(part === 'sail' ? g : yard, V(...a), V(...b), 0.0065);
  if (lace && fine) for (let i = 0; i <= lace.n; i++) { const p = V(...lace.a, 0).lerp(V(...lace.b, 0), i / lace.n); g.mat('rope', HEMP).torus(p.x, p.y, 0, 0.026, 0.006, { rz: lace.rz || 0, ry: HP, seg: 8, tubeSeg: 4 }); }
  return { yard: yard.build(), sail: g.build() };
}
// A long swallow-tailed pennant, streaming along local +x from its hoist.
export function streamer(kit, C, len, h, fine = true) {
  const g = kit(), from = g.count('flag'), n = fine ? 12 : 6;
  const at = (u, v) => { const cleft = u > 0.7 ? ((u - 0.7) / 0.3) * 0.26 * Math.max(0, 1 - Math.abs(2 * v - 1)) : 0; return V(u * len * (1 - cleft), h * (0.5 - v) * (1 - 0.42 * u) - 0.1 * len * u * u, 0.05 * len * Math.sin(u * 6.2) * u); };
  const bands = [0, 0.12, 0.42, 0.58, 0.88, 1];
  for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) {
    const u = i / n, w = (i + 1) / n;
    g.mat('flag', j === 0 || j === 4 || i === 0 ? C.gold : j === 2 ? C.pale : C.silk).poly([at(u, bands[j]), at(u, bands[j + 1]), at(w, bands[j + 1]), at(w, bands[j])]);
  }
  g.fly('flag', from, len, 0.1 * len, 1 / Math.max(1, len * 1.6));
  return g.build();
}

// --------------------------------------------------------------- gear ------

// A gun on its carriage, or the barrel by itself, pointing along local +z.
export function gun(g, { x = 0, y = 0, z = 0, ry = 0, tilt = 0, s = 1, carriage = true, fine = true, metal = '#b9863e', key = 'brass' }) {
  g.push({ x, y, z, ry, s });
  if (carriage) {
    g.mat('wood', '#6e4128');
    for (const k of [-1, 1]) { g.box(k * 0.062, 0.035, -0.02, 0.026, 0.075, 0.3, { grain: 2 }); g.box(k * 0.062, 0.1, 0.02, 0.026, 0.05, 0.17, { grain: 2 }); }
    g.box(0, 0.04, -0.03, 0.12, 0.03, 0.26, { grain: 2 });
    if (fine) for (const zz of [-0.12, 0.09]) for (const k of [-1, 1]) g.mat('wood', '#3f2a1e').cyl(0, 0, 0, 0.04, 0.04, 0.026, { x: k * 0.09, y: 0.036, z: zz, rz: HP, seg: 9 });
    y = 0.135;
  } else y = 0;
  g.push({ y, rx: HP - tilt });
  g.mat(key, metal).lathe(0, 0, 0, [[0.001, -0.205], [0.017, -0.196], [0.021, -0.182], [0.013, -0.168], [0.03, -0.16], [0.054, -0.15], [0.057, -0.1], [0.05, -0.092], [0.048, 0.0], [0.052, 0.006], [0.052, 0.026], [0.043, 0.032], [0.037, 0.17], [0.05, 0.192], [0.049, 0.214], [0.03, 0.216]], { seg: fine ? 12 : 6 });
  g.mat('iron', '#121012').cyl(0, 0.206, 0, 0.03, 0.03, 0.011, { seg: fine ? 10 : 6 });
  if (fine) { g.mat(key, shade(metal, 1.25)); for (const [r, yy] of [[0.056, -0.128], [0.0525, 0.016], [0.041, 0.1]]) g.torus(0, yy, 0, r, 0.006, { rx: HP, seg: 12, tubeSeg: 4 }); g.rod(V(-0.075, 0, 0), V(0.075, 0, 0), 0.014, 0.014, { seg: 6 }); }
  g.pop().pop();
}
// A stern lantern on its bracket.
export function lantern(g, C, x, y, z, s = 1, fine = true) {
  g.push({ x, y, z, s });
  g.mat('iron', IRON).rod(V(0, -0.12, 0.05), V(0, 0, 0), 0.012, 0.012, { seg: 5 });
  g.mat('glow', '#ffeebb').cyl(0, 0.02, 0, 0.055, 0.042, 0.11, { seg: 6 });
  gilt(g, C).cyl(0, 0, 0, 0.05, 0.03, 0.025, { seg: 6 });
  g.mat('copper', C === COLOURS[0] ? '#2f8c88' : '#5a2f3c').cone(0, 0.13, 0, 0.075, 0.085, { seg: 6 });
  gilt(g, C).sphere(0, 0.225, 0, 0.017, { seg: 6, rings: 4 });
  if (fine) for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; g.rod(V(Math.sin(a) * 0.044, 0.02, Math.cos(a) * 0.044), V(Math.sin(a) * 0.058, 0.132, Math.cos(a) * 0.058), 0.005, 0.005, { seg: 4 }); }
  g.pop();
}
function shield(g, C, p, ry, r, i, fine) {
  g.push({ x: p.x, y: p.y, z: p.z, ry });
  g.mat('paint', i % 2 ? C.pale : C.band).cyl(0, 0, 0, r, r, 0.022, { y: 0, rx: HP, seg: fine ? 16 : 8 });
  gilt(g, C).torus(0, 0, 0.012, r * 0.95, r * 0.09, { seg: fine ? 16 : 8, tubeSeg: 4 });
  if (fine) { g.mat('paint', i % 2 ? C.band : C.gold); for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU, q = (b, d) => V(Math.sin(b) * d, Math.cos(b) * d, 0.0135); g.poly([q(a - 0.35, r * 0.3), q(a, r * 0.86), q(a + 0.35, r * 0.3)]); } }
  gilt(g, C).sphere(0, 0, 0.014, r * 0.3, { sz: 0.6, seg: 8, rings: 5 });
  g.pop();
}
// The device of either side in relief, a unit wide, facing local +z.
export function emblem(g, team, C, fine) {
  const p = (a, r, z) => V(Math.sin(a) * r, Math.cos(a) * r, z);
  g.mat('enamel', team ? '#241a22' : C.deep).cyl(0, 0, 0, 0.95, 0.98, 0.14, { y: 0, z: 0.05, rx: HP, seg: fine ? 20 : 10 });
  gilt(g, C).torus(0, 0, 0.13, 0.95, 0.085, { seg: fine ? 22 : 10, tubeSeg: 4 });
  if (team) {
    for (const s of [-1, 1]) { g.mat('enamel', C.pale).poly([V(0, -0.82, 0.16), V(s * 0.2, -0.05, 0.16), V(s * 0.72, 0.5, 0.15), V(s * 0.26, 0.3, 0.17)]); gilt(g, C).poly([V(0, 0.84, 0.17), V(s * 0.18, 0.22, 0.18), V(0, -0.3, 0.18)]); }
    g.mat('enamel', '#e8402f').sphere(0, 0.05, 0.19, 0.2, { sz: 0.6, seg: 8, rings: 5 });
  } else {
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.mat('brass', i % 2 ? C.gold : C.pale).poly([p(a - 0.19, 0.3, 0.15), p(a, i % 2 ? 0.66 : 0.84, 0.14), p(a + 0.19, 0.3, 0.15)]); }
    gilt(g, C).sphere(0, 0, 0.14, 0.34, { sz: 0.45, seg: 10, rings: 6 });
  }
}
// What a galleon carries under her bowsprit: an osprey stooping, or a horned serpent.
function figurehead(g, team, C, p, fine) {
  g.push({ x: p.x, y: p.y, z: p.z });
  const seg = fine ? 10 : 6;
  if (team) {
    const neck = (k) => V(0, lerp(-0.24, 0.24, k) + 0.05 * Math.sin(k * 3.1), lerp(-0.12, 0.1, k) + 0.12 * Math.sin(k * 3.6));
    g.mat('iron', '#57434a'); tube(g, neck, (k) => lerp(0.1, 0.062, k), [0, 1, fine ? 10 : 5], seg);
    g.sphere(0, 0.26, 0.13, 0.085, { sz: 1.35, seg, rings: 6 }); g.mat('iron', '#6b525a').rod(V(0, 0.27, 0.18), V(0, 0.225, 0.36), 0.06, 0.03, { seg: 6 });
    g.mat('paint', C.band).rod(V(0, 0.215, 0.16), V(0, 0.15, 0.32), 0.035, 0.018, { seg: 5 });
    for (const s of [-1, 1]) { gilt(g, C).rod(V(s * 0.05, 0.31, 0.1), V(s * 0.13, 0.44, -0.1), 0.022, 0.003, { seg: 5 }); g.mat('glow', '#ff9a4a').sphere(s * 0.058, 0.285, 0.21, 0.018, { seg: 6, rings: 4 }); if (fine) for (let i = 0; i < 4; i++) gilt(g, C).poly([neck(i / 4 + 0.05).add(V(s * 0.03, 0, -0.06)), neck(i / 4 + 0.22).add(V(s * 0.03, 0, -0.05)), neck(i / 4 + 0.1).add(V(s * 0.02, 0.03, -0.17))]); }
  } else {
    // (breast and neck in one sweep up from the stem, laid with feathers; a small fierce head, the bill hooked over)
    const neck = (k) => V(0, lerp(-0.26, 0.17, k), lerp(-0.16, 0.13, k) + 0.09 * Math.sin(k * 3));
    gilt(g, C); tube(g, neck, (k) => 0.035 + 0.075 * Math.sin(Math.min(1, k * 1.25) * 2.45), [0, 1, fine ? 9 : 4], seg);
    if (fine) for (let i = 0; i < 7; i++) for (const s of [-1, 0, 1]) { const q = neck(0.16 + i * 0.1), r = 0.03 + 0.075 * Math.sin(Math.min(1, (0.16 + i * 0.1) * 1.25) * 2.45), a = s * 0.75 + (i % 2) * 0.36; g.mat('brass', (i + s) % 2 ? C.pale : C.gold).sphere(q.x + Math.sin(a) * r, q.y, q.z + Math.cos(a) * r, 0.03, { sy: 1.6, sz: 0.5, rx: -0.3, seg: 6, rings: 4 }); }
    g.mat('enamel', '#fff3d2').sphere(0, 0.2, 0.15, 0.062, { sz: 1.35, sy: 0.92, seg, rings: 6 });
    gilt(g, C).rod(V(0, 0.2, 0.2), V(0, 0.185, 0.29), 0.034, 0.02, { seg: 6 }); g.rod(V(0, 0.192, 0.285), V(0, 0.125, 0.305), 0.021, 0.002, { seg: 5 });
    for (const s of [-1, 1]) {
      g.mat('enamel', '#2a2430').sphere(s * 0.05, 0.208, 0.195, 0.0115, { seg: 6, rings: 4 }); gilt(g, C).rod(V(s * 0.05, 0.228, 0.225), V(s * 0.058, 0.232, 0.13), 0.01, 0.006, { seg: 4 });
      for (let j = 0; j < (fine ? 5 : 2); j++) { const f = (a, b, c) => V(s * a, b - j * 0.045, c - j * 0.015); g.mat('brass', j % 2 ? C.pale : C.gold).poly([f(0.05, 0.12, 0.06), f(0.2 + j * 0.01, 0.16, -0.12), f(0.34 - j * 0.02, 0.25 - j * 0.02, -0.5), f(0.2, 0.08, -0.22), f(0.06, 0.03, -0.02)]); }
    }
  }
  g.pop();
}
// A row of lit windows between dark posts, in the plane z = 0 of the frame it is drawn in.
export function lights(g, C, w, y, h, n, fine) {
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * w, k = (w / n) * 0.66;
    g.mat('glass', '#fff0c8').box(x, y, 0.004, k, h, 0.012);
    if (fine) { g.mat('wood', '#2c1d18').box(x, y, 0.012, 0.008, h, 0.01); g.box(x, y + h * 0.5, 0.012, k, 0.008, 0.01); }
    gilt(g, C); g.box(x, y + h, 0.012, k + 0.03, 0.018, 0.024); g.box(x, y - 0.016, 0.012, k + 0.03, 0.018, 0.024);
  }
}
// A rail of turned posts along the line f(t), h high.
function balustrade(g, C, f, h, [t0, t1, n], fine) {
  g.mat('wood', C.wale); for (let i = 0; i <= n; i++) { const p = f(lerp(t0, t1, i / n)); g.rod(p, p.clone().add(V(0, h, 0)), 0.016, 0.012, { seg: fine ? 6 : 4 }); }
  g.mat('paint', C.band); timber(g, (t) => f(t).add(V(0, h, 0)), 0.05, 0.026, [t0, t1, n]);
  if (fine) { gilt(g, C); for (let i = 0; i <= n; i++) { const p = f(lerp(t0, t1, i / n)); g.sphere(p.x, p.y + h * 0.5, p.z, 0.021, { seg: 6, rings: 4 }); } }
}
function rudder(g, H, C, { h0 = 0, h1 = 1, w = 0.24 }) {
  const a = H.at(1, -1, h0), b = H.at(1, -1, h1), ax = -0.05;
  g.stage(3).mat('planks', C.tar).poly([V(0.022, a.y, a.z + ax), V(0.022, a.y, a.z + ax - w), V(0.022, b.y, b.z + ax - w * 0.55), V(0.022, b.y, b.z + ax)]);
  g.poly([V(-0.022, a.y, a.z + ax), V(-0.022, b.y, b.z + ax), V(-0.022, b.y, b.z + ax - w * 0.55), V(-0.022, a.y, a.z + ax - w)]);
  g.poly([V(0.022, a.y, a.z + ax - w), V(-0.022, a.y, a.z + ax - w), V(-0.022, b.y, b.z + ax - w * 0.55), V(0.022, b.y, b.z + ax - w * 0.55)]);
  g.mat('iron', IRON); for (const k of [0.2, 0.55, 0.88]) { const y = lerp(a.y, b.y, k), z = lerp(a.z, b.z, k) + ax; g.box(0, y, z - w * 0.3, 0.056, 0.026, w * 0.8); }
}

// The walls of a cabin, standing on her own sides from t0 to t1, and the bulkhead that closes it forward.
function cabin(g, H, [t0, t1], foot, head, n, C, deck) {
  const inn = (t, y) => H.side(1, t, Math.min(y, H.rail(t))).x - 0.03 - Math.max(0, y - H.rail(t)) * 0.12;
  for (const s of [-1, 1]) sheet(g, (t, k) => { const y = lerp(foot(t), head(t), k); return V(s * Math.max(0.02, inn(t, y)), y, H.side(1, t, H.rail(t)).z); }, [t0, t1, n], [0, 1, 1], s > 0);
  for (const [t, f] of [[t1, 1], [t0, -1]]) sheet(g, (u, k) => { const y = lerp(deck(t) - 0.02, head(t), k); return V(u * Math.max(0.02, inn(t, y)), y, H.side(1, t, H.rail(t)).z); }, [-1, 1, 4], [0, 1, 3], f < 0);
}
// What closes a stern that is cut off square: planked across from the keel to `y1`, a little hollowed.
function transom(g, H, C, { y1, n, fine, colour, stage = 2 }) {
  const y0 = H.keel(-1);
  for (let j = 0; j < n; j++) {
    const a = lerp(y0, y1, j / n), b = lerp(y0, y1, (j + 1) / n), [key, tint] = colour((a + b) / 2, j);
    g.stage((a + b) / 2 < H.rail(-1) * 0.6 ? 1 : stage).mat(key, tint);
    sheet(g, (u, k) => { const y = lerp(a, b, k), p = H.side(1, -1, y, (1 - k) * (fine ? 0.008 : 0)); return V(u * p.x, y, p.z - 0.03 * (1 - u * u) - (1 - k) * (fine ? 0.01 : 0)); }, [-1, 1, fine ? 6 : 2], [0, 1, 1], false);
  }
}
// Planks or paint on her sides above the rail: from y0(t) up to y1(t).
const topside = (g, H, [t0, t1, n], y0, y1, lip = 0.004) => { for (const s of [-1, 1]) sheet(g, (t, k) => H.side(s, t, lerp(y0(t), y1(t), k), lip), [t0, t1, n], [0, 1, 1], s > 0); };

// A fighting platform above the deck, narrower at its far end: a floor on a frame, and a parapet cut into merlons.
function castle(g, C, { z0, z1, w0, w1, y, h = 0.24, fine, skip = null }) {
  const c = [V(-w0 / 2, y, z0), V(w0 / 2, y, z0), V(w1 / 2, y, z1), V(-w1 / 2, y, z1)], wide = (z) => lerp(w0, w1, (z - z0) / (z1 - z0));
  g.stage(3);
  const n = 7; for (let i = 0; i < n; i++) { const a = lerp(z0, z1, i / n), b = lerp(z0, z1, (i + 1) / n); g.mat('planks', DECK[i % 4]).poly([V(-wide(a) / 2, y + 0.034, a), V(-wide(b) / 2, y + 0.034, b), V(wide(b) / 2, y + 0.034, b), V(wide(a) / 2, y + 0.034, a)]); }
  g.mat('planks', C.wale).poly([c[0], c[1], c[2], c[3]]);
  for (let i = 0; i < 4; i++) {
    if (skip && skip.includes(i)) continue;
    const a = c[i], b = c[(i + 1) % 4], len = a.distanceTo(b), m = Math.max(3, Math.round(len / 0.15) | 1), ry = Math.atan2(-(b.z - a.z), b.x - a.x);
    g.stage(3).mat('wood', C.wale).beam(a, b, 0.06, 0.06);
    if (fine) { gilt(g, C).beam(a.clone().add(V(0, -0.03, 0)), b.clone().add(V(0, -0.03, 0)), 0.072, 0.016); }
    g.stage(4);
    for (let k = 0; k < m; k++) {
      const p = a.clone().lerp(b, (k + 0.5) / m), high = k % 2 === 0;
      g.mat('paint', high ? C.band : C.deep).box(p.x, y + 0.03, p.z, len / m - 0.006, high ? h : h * 0.55, 0.034, { ry });
      if (fine) gilt(g, C).box(p.x, y + 0.03 + (high ? h : h * 0.55), p.z, len / m, 0.016, 0.046, { ry });
      if (fine && high) g.mat('brass', C.gold).sphere(p.x, y + 0.03 + h * 0.62, p.z, 0.021, { sy: 1.3, seg: 6, rings: 4 });
    }
  }
}

export const COG = form({ half: [1.64, 1.6], rake: [0.2, 0.42], beam: 0.75, keel: -0.42, rail: 0.6, sheer: [0.26, 0.22], stern: [2.9, 0.72], bow: [2.4, 0.76], transom: 0, floor: 0.5, bilge: 1.25, deck: 0.34 });
export const CUTTER = form({ half: [1.42, 1.32], rake: [0.2, 0.36], beam: 0.515, keel: -0.32, rail: 0.42, sheer: [0.2, 0.24], stern: [2.6, 0.8], bow: [1.85, 0.96], transom: 0.56, floor: 0.22, bilge: 1.12, deck: 0.23 });
export const GALLEON = form({ half: [2.3, 2.12], rake: [0.3, 0.5], beam: 0.92, keel: -0.5, rail: 0.96, sheer: [0.28, 0.16], stern: [2.7, 0.82], bow: [2.5, 0.72], transom: 0.6, floor: 0.42, bilge: 1.7, tumble: 0.2, deck: 0.8 });

const HULL = {
  // Broad and deep, for carrying: an open waist, a little castle at either end, and one mast with one great sail.
  cog(g, kit, C, team, fine) {
    const H = COG, nu = fine ? 26 : 10, y = H.deck, band = [C.plank[0], C.plank[1], C.plank[2], C.plank[3]];
    bones(g, H, C, { fine, stem: 0.055 });
    if (fine) planking(g, H, C, { n: 9, nu, fine, colour: (j) => (j < 3 ? ['planks', [shade(C.tar, 1.1), C.tar]] : j === 6 ? ['planks', C.wale] : j === 8 ? ['paint', C.band] : ['planks', band]) });
    else planking(g, H, C, { n: 5, nu, fine, colour: (j) => (j < 2 ? ['planks', C.tar] : j === 4 ? ['paint', C.band] : ['planks', band[j]]) });
    g.stage(3); decking(g, H, y, [-0.93, 0.93, fine ? 12 : 5], fine ? 11 : 4);
    bulwarks(g, H, C, { y, nu: fine ? 22 : 8, fine });
    if (fine) { g.stage(4); gilt(g, C); moulding(g, H, 0.89, 0.013, [-1, 1, 26]); g.mat('wood', C.wale); moulding(g, H, 0.7, 0.024, [-1, 1, 26], 5); for (const s of [-1, 1]) for (let i = -8; i <= 8; i++) { const p = H.at(s, i / 8.6, 0.7, 0.034); g.mat('iron', IRON).sphere(p.x, p.y, p.z, 0.011, { seg: 5, rings: 3 }); } }
    rudder(g, H, C, { h0: 0.03, h1: 0.96 });
    // the cabin under the after castle, and the castles
    const cy = 1.06, z0 = -2.02, z1 = -1.0;
    g.stage(3).mat('planks', C.plank[2]); cabin(g, H, [-0.985, -0.6], (t) => H.rail(t) - 0.02, () => cy, fine ? 8 : 3, C, y);
    g.push({ z: H.at(1, -0.6, 0.9).z + 0.012 });
    g.mat('planks', C.tar).box(0, y(-0.6), 0, 0.24, 0.5, 0.03);
    if (fine) { g.mat('wood', C.wale); for (const s of [-1, 1]) g.box(s * 0.135, y(-0.6), 0.008, 0.032, 0.54, 0.04); g.box(0, y(-0.6) + 0.51, 0.008, 0.32, 0.034, 0.044); gilt(g, C).sphere(0.075, y(-0.6) + 0.25, 0.026, 0.014, { seg: 6, rings: 4 }); }
    for (const s of [-1, 1]) { g.push({ x: s * 0.32, y: y(-0.6) + 0.24, z: -0.004 }); lights(g, C, 0.2, 0, 0.19, 1, fine); g.pop(); }
    g.pop();
    for (const s of [-1, 1]) for (const t of [-0.98, -0.8, -0.6]) { const p = H.side(s, t, H.rail(t), -0.01); g.stage(3).mat('wood', C.wale).beam(p, V(s * lerp(0.6, 0.64, (t + 0.98) / 0.38), cy, p.z + 0.02), 0.055, 0.055); }
    castle(g, C, { z0, z1, w0: 1.2, w1: 1.36, y: cy, h: 0.26, fine });
    for (const s of [-1, 1]) for (const t of [0.72, 0.9]) { const p = H.side(s, t, H.rail(t), -0.01); g.stage(3).mat('wood', C.wale).beam(p, V(s * lerp(0.46, 0.33, (t - 0.72) / 0.18), 1.0, p.z + 0.02), 0.05, 0.05); }
    castle(g, C, { z0: 1.3, z1: 2.16, w0: 1.06, w1: 0.6, y: 1.0, h: 0.22, fine });
    g.stage(5);
    // the hatch over the hold, and what always lies about on a deck
    const hy = y(0.3) + 0.004;
    g.mat('wood', C.wale); for (const s of [-1, 1]) { g.box(s * 0.31, hy, 0.68, 0.045, 0.06, 0.68); g.box(0, hy, 0.68 + s * 0.32, 0.66, 0.06, 0.045); }
    g.mat('wood', '#2a1c16').box(0, hy, 0.68, 0.6, 0.02, 0.62);
    if (fine) { g.mat('wood', '#a37547'); for (let i = 0; i < 6; i++) { g.box(-0.25 + i * 0.1, hy + 0.034, 0.68, 0.028, 0.02, 0.62, { grain: 2 }); g.box(0, hy + 0.036, 0.43 + i * 0.1, 0.6, 0.02, 0.028, { grain: 0 }); } }
    if (fine) {
      barrel(g, -0.38, y(0.6), 1.08, { s: 0.9 }); barrel(g, -0.21, y(0.6), 1.12, { s: 0.9 }); crate(g, 0.33, y(0.6), 1.12, { s: 0.95, ry: 0.3 });
      for (let i = 0; i < 4; i++) g.mat('rope', HEMP).torus(0.5, y(-0.4) + 0.018 + i * 0.028, -0.88, 0.085 - i * 0.004, 0.016, { rx: HP, seg: 14, tubeSeg: 4 });
      g.mat('wood', C.wale).rod(V(-0.3, y(0.5) + 0.2, 1.24), V(0.3, y(0.5) + 0.2, 1.24), 0.06, 0.06, { seg: 8 }); // the windlass
      for (const s of [-1, 1]) g.box(s * 0.3, y(0.5), 1.24, 0.05, 0.3, 0.1);
      // the tiller, and an anchor at the bow
      g.mat('wood', '#a9764a').rod(V(0, cy + 0.2, -2.1), V(0, cy + 0.26, -1.55), 0.022, 0.016, { seg: 6 });
      for (const s of [-1, 1]) { const p = H.side(s, 0.74, H.rail(0.74) - 0.06, 0.045); g.mat('iron', IRON).rod(p, V(p.x, p.y - 0.3, p.z), 0.014, 0.014, { seg: 5 }); g.torus(p.x, p.y - 0.24, p.z, 0.085, 0.015, { rz: Math.PI, ry: HP, seg: 12, tubeSeg: 4 }); g.mat('wood', C.wale).rod(V(p.x, p.y - 0.03, p.z - 0.1), V(p.x, p.y - 0.03, p.z + 0.1), 0.016, 0.016, { seg: 5 }); }
    }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z = -1.8 + i * 0.32; shield(g, C, V(s * (lerp(0.6, 0.68, (z + 2.02) / 1.02) + 0.03), cy + 0.13, z), s * HP, 0.115, i, fine); }
    // mast, top, stays
    const m = mast(g, C, { y0: y(0), z: 0.02, h: 3.72, r: 0.066, fine });
    top(g, C, V(0, 3.12, 0.02), 0.17, fine);
    shrouds(g, H, fine ? [-0.2, -0.06, 0.08, 0.22] : [-0.2, 0.2], V(0, 3.06, 0.02), fine);
    rope(g, V(0, 1.3, 2.14), m(0.92), 0.0085); for (const s of [-1, 1]) rope(g, V(s * 0.56, 1.32, -1.98), m(0.92), 0.0075);
    lantern(g, C, 0, cy + 0.5, -2.06, 1, fine);
    g.mat('wood', C.wale).rod(V(0, cy, -2.03), V(0, cy + 0.42, -2.03), 0.016, 0.014, { seg: 5 });
    const s = squareSail(kit, C, team, { w0: 1.06, w1: 1.13, h: 1.42, belly: 0.36, stripes: 9, emblem: 0.4, fine });
    return {
      rig: [{ ...s, at: [0, 2.86, 0.1], kind: 'square', free: 0.6 }],
      flags: [{ at: [0, 3.78, 0.02], cloth: streamer(kit, C, 0.95, 0.2, fine) }],
    };
  },

  // Low and narrow, for speed: one raked mast with a gaff sail and a jib, and two light guns a side firing over the rail.
  cutter(g, kit, C, team, fine) {
    const H = CUTTER, nu = fine ? 24 : 9, y = H.deck, wood = [C.plank[1], C.plank[3], C.plank[0], C.plank[2]];
    const hue = (j, n) => { const h = (j + 0.5) / n; return h < 0.4 ? ['planks', C.tar] : h < 0.56 ? ['planks', wood] : h < 0.68 ? ['paint', C.pale] : h < 0.94 ? ['paint', C.band] : ['planks', C.wale]; };
    bones(g, H, C, { fine, stem: 0.042, ribs: 8 });
    planking(g, H, C, { n: fine ? 9 : 5, nu, fine, lip: 0.01, colour: hue });
    transom(g, H, C, { y1: H.rail(-1) + 0.02, n: fine ? 6 : 3, fine, colour: (yy) => (yy < 0.05 ? ['planks', C.tar] : yy > 0.3 ? ['paint', C.band] : ['planks', wood[1]]) });
    g.stage(3); decking(g, H, y, [-0.97, 0.93, fine ? 12 : 5], fine ? 9 : 4);
    bulwarks(g, H, C, { y, nu: fine ? 20 : 8, fine, cap: 0.06 });
    if (fine) { g.stage(4); gilt(g, C); moulding(g, H, 0.665, 0.009, [-1, 1, 24]); moulding(g, H, 0.555, 0.009, [-1, 1, 24]); }
    rudder(g, H, C, { h0: 0.03, h1: 0.9, w: 0.2 });
    // the stern: a pair of lights, a gilded moulding over them, a lantern
    const st = H.at(1, -1, 1);
    g.stage(5).push({ y: 0, z: st.z - 0.045, ry: Math.PI });
    for (const s of [-1, 1]) { g.push({ x: s * 0.13, y: 0.36 }); lights(g, C, 0.17, 0, 0.1, 1, fine); g.pop(); }
    gilt(g, C); for (let i = 0; i < 8; i++) { const a = lerp(-1, 1, i / 8), b = lerp(-1, 1, (i + 1) / 8), q = (u) => V(u * st.x * 1.03, st.y + 0.1 * (1 - u * u), 0.02); g.rod(q(a), q(b), 0.016, 0.016, { seg: 5 }); }
    g.mat('paint', C.deep).poly([V(-st.x, st.y - 0.01, 0.008), V(st.x, st.y - 0.01, 0.008), V(st.x * 0.5, st.y + 0.075, 0.008), V(0, st.y + 0.1, 0.008), V(-st.x * 0.5, st.y + 0.075, 0.008)]);
    g.pop();
    lantern(g, C, 0, st.y + 0.24, st.z - 0.08, 0.9, fine);
    // the bowsprit, and a gilded scroll under it
    const stem = H.at(1, 1, 1.05), tip = V(0, 0.98, 2.3);
    g.stage(4).mat('wood', '#a9764a').rod(V(0, 0.5, 1.15), tip, 0.036, 0.02, { seg: fine ? 8 : 5 });
    g.stage(5); gilt(g, C); g.sphere(tip.x, tip.y, tip.z + 0.01, 0.026, { seg: 6, rings: 4 });
    if (fine) { tube(g, (k) => { const a = k * 5.2, r = 0.085 * (1 - k * 0.72); return V(0, stem.y - 0.06 + Math.cos(a) * r, stem.z + 0.06 + Math.sin(a) * r); }, (k) => 0.024 * (1 - k * 0.55), [0, 1, 16], 5); for (const s of [-1, 1]) tube(g, (k) => H.side(s, 1 - k * 0.34, H.rail(1 - k * 0.34) - 0.1 - 0.03 * Math.sin(k * 6), 0.012), (k) => 0.017 * (1 - k * 0.8), [0, 1, 8], 4); }
    rope(g, tip, H.at(1, 1, 0.55), 0.007);
    // guns, on low platforms so that they look over the rail
    for (const z of [-0.52, 0.42]) for (const s of [-1, 1]) {
      const t = z / 1.4;
      g.stage(5).mat('planks', C.plank[2]).box(s * 0.25, y(t), z, 0.27, 0.07, 0.24);
      gun(g, { x: s * 0.29, y: y(t) + 0.07, z, ry: s * HP, s: 1.02, fine, metal: team ? '#54494c' : '#b9863e', key: team ? 'iron' : 'brass' });
      if (fine) { g.mat('iron', '#2b2829'); for (const [a, b] of [[0, 0], [0.05, 0], [0.025, 0.04]]) g.sphere(s * 0.12, y(t) + 0.02 + b, z + 0.13 + a, 0.022, { seg: 6, rings: 4 }); }
    }
    if (fine) {
      for (let i = 0; i < 4; i++) g.mat('rope', HEMP).torus(-0.12, y(0.5) + 0.016 + i * 0.024, 0.86, 0.075 - i * 0.004, 0.014, { rx: HP, seg: 12, tubeSeg: 4 });
      crate(g, 0.02, y(-0.2), -0.1, { s: 0.85, ry: 0.2 }); barrel(g, 0.16, y(0.5), 0.8, { s: 0.75 });
      g.mat('wood', '#a9764a').rod(V(0, y(-1) + 0.32, st.z + 0.02), V(0, y(-0.8) + 0.36, st.z + 0.5), 0.018, 0.013, { seg: 6 });
    }
    const rake = 0.1, my = 1.2, m = mast(g, C, { y0: y(0.2), z: 0.3, h: 3.3, r: 0.05, rake, fine, bands: 4 }), at = (yy) => V(0, yy, 0.3 - rake * (yy - y(0.2)));
    shrouds(g, H, fine ? [-0.02, 0.1, 0.22] : [0, 0.2], at(2.55), fine);
    rope(g, tip, at(3.1), 0.0075); for (const s of [-1, 1]) rope(g, H.side(s, -0.8, H.rail(-0.8)), at(2.75), 0.007);
    const p = at(my), main = trimmed(kit, C, {
      corners: [[0.06, 0.02], [1.6, 0.07], [1.2, 1.72], [0.02, 1.0]], belly: 0.26, stripes: 7, fine,
      spars: [['yard', [-0.06, -0.02], [1.74, 0.03], 0.03], ['sail', [-0.04, 0.98], [1.3, 1.82], 0.027]], lace: { a: [0.02, 0.1], b: [0.0, 0.95], n: 5 },
    });
    const jib = trimmed(kit, C, { corners: [[0, 0.02], [1.38, 0.12], [2.02, 1.66], [1.98, 1.67]], belly: 0.2, stripes: 6, fine });
    return {
      rig: [{ ...main, at: [0, p.y, p.z], kind: 'gaff', turn: HP, tilt: 0, free: 0.5 }, { ...jib, at: [0, tip.y + 0.02, tip.z - 0.08], kind: 'jib', turn: HP, tilt: 0, free: 0.12 }],
      flags: [{ at: [0, 3.36, at(3.3).z], cloth: streamer(kit, C, 1.15, 0.17, fine) }],
    };
  },

  // High and heavy: five guns a side behind ports, castles fore and aft, a gallery of lights across the stern, three masts.
  galleon(g, kit, C, team, fine) {
    const H = GALLEON, nu = fine ? 30 : 12, y = H.deck, wood = [C.plank[0], C.plank[1], C.plank[3], C.plank[2]];
    const hue = (j, n) => { const h = (j + 0.5) / n; return h < 0.34 ? ['planks', C.tar] : h < 0.5 ? ['planks', wood] : h < 0.58 ? ['planks', C.wale] : h < 0.84 ? ['paint', C.band] : h < 0.92 ? ['planks', C.wale] : ['planks', wood]; };
    bones(g, H, C, { fine, stem: 0.065, ribs: 11 });
    planking(g, H, C, { n: fine ? 12 : 6, nu, fine, colour: hue });
    const quarter = 1.36, poop = 1.84, fore = 1.3, qt = -0.34, pt = -0.7, ft = 0.44, up = (a) => () => a;
    transom(g, H, C, { y1: poop + 0.26, n: fine ? 11 : 5, fine, stage: 3, colour: (yy) => (yy < 0.1 ? ['planks', C.tar] : yy < 0.55 ? ['planks', wood[1]] : ['paint', yy > 1.75 ? C.band : C.deep]) });
    g.stage(3); decking(g, H, y, [qt - 0.02, 0.95, fine ? 11 : 4], fine ? 13 : 5);
    bulwarks(g, H, C, { y, nu: fine ? 16 : 7, fine, t0: qt, t1: ft });
    // the after castle, two steps up, and the forecastle: her sides carried up, floored over and closed with bulkheads
    for (const [a, b, floor, wall, top2] of [[-1, qt, quarter, 0.2, 1], [-1, pt, poop, 0.2, 1], [ft, 0.985, fore, 0.17, 0]]) {
      const lo = (t) => (floor === poop ? quarter + 0.2 : H.rail(t) - 0.01), hi = up(floor + wall), n = fine ? 10 : 4;
      g.stage(3).mat('paint', floor === quarter ? C.deep : C.band); topside(g, H, [a, b, n], lo, hi);
      g.mat('planks', shade(C.plank[1], 0.86)); for (const s of [-1, 1]) sheet(g, (t, k) => H.side(s, t, lerp(floor, floor + wall, k), -0.03), [a, b, n], [0, 1, 1], s < 0);
      decking(g, H, up(floor), [a, b, fine ? 6 : 2], fine ? 11 : 4);
      g.stage(4).mat('paint', C.band); for (const s of [-1, 1]) timber(g, (t) => H.side(s, t, floor + wall, -0.01), 0.07, 0.026, [a, b, n]);
      if (fine) { gilt(g, C); for (const s of [-1, 1]) for (const yy of [floor - 0.01, floor + wall + 0.012]) tube(g, (t) => H.side(s, t, yy, 0.018), 0.012, [a, b, n], 4); }
      // the bulkhead that faces the waist, with a door and lights, and the rail over it
      const t = top2 ? b : a, face = top2 ? 1 : -1, p = H.side(1, t, floor), under = floor === poop ? quarter : y(t);
      g.stage(3).mat('planks', C.plank[2]).box(0, under - 0.02, p.z - face * 0.012, p.x * 1.94, floor - under + 0.02, 0.024);
      g.push({ y: under, z: p.z + face * 0.002, ry: face > 0 ? 0 : Math.PI });
      g.stage(5).mat('planks', C.tar).box(0, 0, 0.006, 0.22, (floor - under) * 0.8, 0.02);
      if (fine) { gilt(g, C); g.box(0, (floor - under) * 0.8, 0.008, 0.27, 0.02, 0.03); for (const s of [-1, 1]) g.box(s * 0.125, 0, 0.008, 0.02, (floor - under) * 0.8, 0.03); }
      for (const s of [-1, 1]) { g.push({ x: s * p.x * 0.58, y: (floor - under) * 0.36 }); lights(g, C, 0.36, 0, (floor - under) * 0.36, 2, fine); g.pop(); }
      g.pop().stage(4);
      balustrade(g, C, (k) => V(k * p.x * 0.96, floor, p.z - face * 0.03), wall, [-1, 1, fine ? 10 : 4], fine);
      if (fine && floor !== fore) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const f0 = under + ((floor - under) * i) / 5; g.stage(5).mat('planks', DECK[i % 4]).box(s * (p.x - 0.17), f0, p.z + 0.21 - i * 0.042, 0.2, 0.024, 0.055); }
    }
    if (fine) { g.stage(4); gilt(g, C); for (const h of [0.585, 0.838]) moulding(g, H, h, 0.013, [-1, 1, 30]); }
    // gun ports, their lids triced up, and the muzzles run out
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      const t = lerp(-0.5, 0.5, i / 4), q = H.at(s, t, 0.7, 0.004), a = H.at(s, t - 0.03, 0.7), b = H.at(s, t + 0.03, 0.7), ry = Math.atan2(b.x - a.x, b.z - a.z) + s * HP;
      g.stage(5).push({ x: q.x, y: q.y, z: q.z, ry });
      gilt(g, C); g.box(0, -0.115, 0.002, 0.25, 0.23, 0.02);
      g.mat('wood', '#140f10').box(0, -0.093, 0.004, 0.2, 0.186, 0.026);
      g.push({ y: 0.115, z: 0.01, rx: -1.05 }); g.mat('paint', C.lid).box(0, -0.2, 0.0, 0.22, 0.2, 0.022); if (fine) { g.mat('iron', IRON); for (const k of [-1, 1]) g.box(k * 0.06, -0.19, 0.012, 0.02, 0.18, 0.008); } g.pop();
      gun(g, { y: -0.008, z: 0.0, carriage: false, s: 1.15, fine, metal: team ? '#54494c' : '#b9863e', key: team ? 'iron' : 'brass' });
      g.pop();
    }
    rudder(g, H, C, { h0: 0.02, h1: 0.6, w: 0.3 });
    // the stern gallery: two rows of lights, gilded, with the device over them and three lanterns above
    const sz = (yy) => H.side(1, -1, yy).z - 0.03;
    for (const [yy, n, h] of [[0.72, 4, 0.2], [1.12, 5, 0.24]]) { g.stage(5).push({ y: yy, z: sz(yy + h / 2) - 0.008, ry: Math.PI }); lights(g, C, H.side(1, -1, yy).x * 1.72, 0, h, n, fine); g.pop(); }
    gilt(g, C); for (const yy of [0.62, 1.02, 1.46, poop + 0.26]) { const w = H.side(1, -1, yy).x + 0.02; g.box(0, yy - 0.014, sz(yy) - 0.004, w * 2, 0.03, 0.05); }
    g.push({ y: 1.7, z: sz(1.7) - 0.02, ry: Math.PI, s: 0.17 }); emblem(g, team, C, fine); g.pop();
    for (const s of [-1, 0, 1]) lantern(g, C, s * 0.42, poop + (s ? 0.46 : 0.54), sz(poop) - 0.06, s ? 1.05 : 1.35, fine);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const t = lerp(-0.92, -0.46, i / 3), q = H.side(s, t, quarter + 0.1 - (i > 1 ? 0 : 0), 0.024); shield(g, C, q, s * (HP + 0.08), 0.1, i, fine); }
    // the beak, and what flies under the bowsprit
    const bow = H.at(1, 1, 0.9), nose = V(0, 1.12, 3.12);
    g.stage(4).mat('planks', C.wale);
    for (const s of [-1, 1]) { const r = H.side(s, 0.8, 0.86), r2 = H.side(s, 0.8, 0.6); g.beam(r, nose, 0.05, 0.05); g.beam(r2, V(0, 0.92, 3.0), 0.05, 0.05); if (fine) for (let i = 1; i < 5; i++) { const k = i / 5; g.mat('wood', C.tar).beam(r.clone().lerp(nose, k), r2.clone().lerp(V(0, 0.92, 3.0), k), 0.03, 0.03); } g.mat('planks', C.wale); }
    g.mat('planks', DECK[1]).poly([H.side(-1, 0.86, 0.9), H.side(1, 0.86, 0.9), V(0.03, 1.1, 2.98), V(-0.03, 1.1, 2.98)]);
    g.stage(5); figurehead(g, team, C, nose, fine);
    const sprit = [V(0, 1.36, 2.1), V(0, 2.12, 3.75)];
    g.stage(4).mat('wood', '#a9764a').rod(sprit[0], sprit[1], 0.055, 0.028, { seg: fine ? 9 : 5 });
    gilt(g, C).sphere(sprit[1].x, sprit[1].y, sprit[1].z, 0.034, { seg: 6, rings: 4 });
    rope(g, sprit[1], V(0, 1.0, 3.0), 0.008);
    if (fine) {
      for (const s of [-1, 1]) { const p = H.side(s, 0.7, 0.88, 0.05); g.stage(5).mat('iron', IRON).rod(p, V(p.x, p.y - 0.38, p.z), 0.018, 0.018, { seg: 5 }); g.torus(p.x, p.y - 0.3, p.z, 0.11, 0.019, { rz: Math.PI, ry: HP, seg: 12, tubeSeg: 4 }); g.mat('wood', C.wale).rod(V(p.x, p.y - 0.03, p.z - 0.13), V(p.x, p.y - 0.03, p.z + 0.13), 0.02, 0.02, { seg: 5 }); }
      const hy = y(0) + 0.004;
      g.mat('wood', C.wale).box(0, hy, 0.62, 0.62, 0.05, 0.5); g.mat('wood', '#2a1c16').box(0, hy + 0.03, 0.62, 0.54, 0.024, 0.42);
      g.mat('wood', '#a37547'); for (let i = 0; i < 5; i++) { g.box(-0.2 + i * 0.1, hy + 0.044, 0.62, 0.026, 0.018, 0.42, { grain: 2 }); if (i < 4) g.box(0, hy + 0.046, 0.47 + i * 0.1, 0.54, 0.018, 0.026, { grain: 0 }); }
      barrel(g, 0.56, y(0.3), 0.8, { s: 0.95 }); barrel(g, 0.6, y(0.3), 0.58, { s: 0.95 }); crate(g, -0.56, y(0.3), 0.74, { s: 1 }); crate(g, -0.56, y(0.3) + 0.15, 0.74, { s: 0.8, ry: 0.4 });
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.mat('rope', HEMP).torus(s * 0.55, y(-0.2) + 0.018 + i * 0.03, -0.45, 0.1, 0.017, { rx: HP, seg: 12, tubeSeg: 4 });
      // the wheel
      const wz = -1.22; g.mat('wood', C.wale).box(0, quarter, wz, 0.07, 0.26, 0.07); g.mat('wood', '#8a4d28').torus(0, quarter + 0.32, wz + 0.05, 0.125, 0.017, { seg: 18, tubeSeg: 5 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.mat('wood', '#a9764a').rod(V(0, quarter + 0.32, wz + 0.05), V(Math.sin(a) * 0.18, quarter + 0.32 + Math.cos(a) * 0.18, wz + 0.05), 0.01, 0.008, { seg: 5 }); }
      gilt(g, C).sphere(0, quarter + 0.32, wz + 0.06, 0.03, { seg: 7, rings: 5 });
    }
    // masts, tops, stays
    const F = mast(g, C, { y0: fore, z: 1.36, h: 4.2, r: 0.062, fine }), M = mast(g, C, { y0: y(0), z: -0.06, h: 4.95, r: 0.078, rake: 0.015, fine }), Z = mast(g, C, { y0: quarter, z: -1.6, h: 3.75, r: 0.052, rake: 0.03, fine });
    top(g, C, V(0, 3.24, 1.36), 0.17, fine); top(g, C, V(0, 3.62, -0.1), 0.2, fine);
    shrouds(g, H, fine ? [-0.14, -0.05, 0.04, 0.13] : [-0.12, 0.12], V(0, 3.6, -0.1), fine);
    for (const [mz, t0, t1, hy, floor] of [[1.36, 0.5, 0.68, 3.22, fore], [-1.64, -0.76, -0.6, 2.95, quarter]]) for (const s of [-1, 1]) for (let i = 0; i < (fine ? 3 : 2); i++) rope(g, H.side(s, lerp(t0, t1, i / (fine ? 2 : 1)), floor + 0.2, 0.02), V(s * 0.02, hy, mz), 0.008, '#5a4632');
    rope(g, sprit[1], V(0, 4.1, 1.36), 0.008); rope(g, V(0, 1.75, 2.95), V(0, 3.25, 1.36), 0.009); rope(g, V(0, fore + 0.05, 1.5), V(0, 3.6, -0.08), 0.009); rope(g, V(0, 3.24, 1.36), V(0, 4.8, -0.1), 0.0075); rope(g, V(0, y(0) + 0.1, -0.2), V(0, 3.0, -1.64), 0.008); rope(g, V(0, 3.62, -0.1), V(0, 3.65, -1.66), 0.007);
    const sq = (o) => squareSail(kit, C, team, { fine, ...o });
    const lateen = trimmed(kit, C, { corners: [[-0.78, -0.1], [0.62, -1.28], [1.2, -0.03], [-0.86, -0.03]], belly: 0.18, stripes: 6, fine, spars: [['yard', [1.32, 0], [-0.98, 0], 0.03]] });
    return {
      rig: [
        { ...sq({ w0: 0.86, w1: 0.93, h: 1.12, belly: 0.27, stripes: 7 }), at: [0, 2.94, 1.45], kind: 'square', free: 0.55 },
        { ...sq({ w0: 0.56, w1: 0.8, h: 0.8, belly: 0.2, stripes: 5, boom: 0.026 }), at: [0, 3.9, 1.43], kind: 'square', free: 0.55 },
        { ...sq({ w0: 1.12, w1: 1.2, h: 1.42, belly: 0.36, stripes: 9, emblem: 0.42 }), at: [0, 3.3, 0.02], kind: 'square', free: 0.55 },
        { ...sq({ w0: 0.7, w1: 1.02, h: 0.98, belly: 0.25, stripes: 7, boom: 0.028 }), at: [0, 4.5, -0.02], kind: 'square', free: 0.55 },
        { ...lateen, at: [0, 2.94, -1.6], kind: 'lateen', turn: HP, tilt: 0.7, free: 0.3 },
      ],
      flags: [{ at: [0, 5.02, -0.13], cloth: streamer(kit, C, 1.2, 0.22, fine) }, { at: [0, 4.26, 1.36], cloth: streamer(kit, C, 0.8, 0.16, fine) }, { at: [0, 3.81, -1.67], cloth: streamer(kit, C, 0.8, 0.16, fine) }],
    };
  },
};

// One of our own galleons, a winter on the rocks: heeled over with her back broken, half her planks gone from her frames.
export function wreckage(g, scale = 1) {
  const H = GALLEON, C = { plank: ['#7d6a56', '#8a7762', '#6c5b4b', '#94806a'], tar: '#322a24', wale: '#4a3c32' }, y = H.deck, P = (h) => { let v = Math.sin(h * 127.1) * 43758.5; return v - Math.floor(v); };
  g.push({ s: scale, y: 0.02, rz: 0.46, rx: -0.13 });
  bones(g, H, C, { fine: false, stem: 0.065 });
  g.stage(1);
  for (let i = 0; i < 17; i++) for (const s of [-1, 1]) { const t = lerp(-0.93, 0.86, i / 16), broken = P(i * 3.7 + s) * 0.5 * (Math.abs(t) < 0.5 ? 1 : 0.3); g.mat('wood', i % 3 ? '#a08a6e' : '#87745c'); timber(g, (h) => H.at(s, t, h, -0.045), 0.06, 0.035, [0.02, 1.06 - broken, 8]); }
  planking(g, H, C, { n: 12, nu: 26, fine: true, colour: (j) => ['planks', j < 4 ? [C.tar, C.wale] : j === 6 || j === 10 ? C.wale : C.plank], gap: (s, j, k) => P(j * 5.3 + k * 11.9 + s * 2.1) < (j < 4 ? 0.08 : k === 2 || k === 3 ? 0.56 : 0.22) });
  // (what is left of her blue, and of her gilding)
  g.mat('paint', '#4d6888'); for (const [s, a, b, h] of [[1, -0.96, -0.6, 0.72], [-1, -0.9, -0.5, 0.72], [1, 0.55, 0.9, 0.7]]) sheet(g, (t, k) => H.at(s, t, h + k * 0.09, 0.014), [a, b, 6], [0, 1, 1], s > 0);
  transom(g, H, C, { y1: 1.62, n: 9, fine: true, colour: (yy, j) => (j === 5 ? ['paint', '#4d6888'] : ['planks', C.plank[j % 4]]) });
  g.push({ y: 1.1, z: H.side(1, -1, 1.2).z - 0.04, ry: Math.PI }); for (let i = -1; i <= 1; i++) { g.mat('wood', '#2a211c').box(i * 0.25, 0, 0.004, 0.16, 0.2, 0.02); if (i < 1) g.mat('brass', '#a9823e').box(i * 0.25, 0.2, 0.01, 0.2, 0.022, 0.03); } g.pop();
  for (let i = 0; i < 11; i++) if (P(i * 7.7) > 0.3) { g.mat('planks', C.plank[i % 4]); sheet(g, (t, k) => { const p = H.side(1, t, y(t)); return V(lerp(-1, 1, (i + k * 0.94) / 11) * (p.x - 0.03), y(t), p.z); }, [0.12 + P(i) * 0.2, 0.86, 6], [0, 1, 1]); }
  for (let i = 0; i < 9; i++) if (P(i * 4.1) > 0.25) { g.mat('planks', C.plank[(i + 1) % 4]); sheet(g, (t, k) => { const p = H.side(1, t, 1.36); return V(lerp(-1, 1, (i + k * 0.94) / 9) * (p.x - 0.03), 1.36, p.z); }, [-0.97, -0.44 - P(i + 9) * 0.22, 6], [0, 1, 1]); }
  // the stump of the mainmast, splintered, and the rest of it over the side with the yard and the rags of the sail
  g.mat('wood', '#a08a6e').rod(V(0, 0.5, -0.06), V(0.02, 2.05, -0.06), 0.08, 0.072, { seg: 9 }); for (let i = 0; i < 6; i++) { const a = i * 1.05; g.rod(V(Math.sin(a) * 0.045, 2.0, Math.cos(a) * 0.045 - 0.06), V(Math.sin(a) * 0.05, 2.16 + P(i) * 0.24, Math.cos(a) * 0.05 - 0.06), 0.028, 0.003, { seg: 5 }); }
  g.rod(V(0, 1.4, -1.55), V(-0.1, 2.75, -1.75), 0.055, 0.04, { seg: 8 });
  g.push({ x: -0.55, y: 1.12, z: 0.12, rz: 1.18, ry: 0.3 });
  g.mat('wood', '#9c8568').rod(V(0, -0.55, 0), V(0, 2.5, 0), 0.07, 0.045, { seg: 8 }); g.rod(V(-1.0, 1.55, 0.06), V(1.0, 1.7, 0.06), 0.034, 0.022, { seg: 7 });
  const rag = (u, v) => V(u * 0.9, 1.6 + u * 0.07 - v * (0.75 + 0.3 * Math.sin(u * 7)), 0.09 + 0.2 * Math.sin(v * 2.4) + 0.05 * Math.sin(u * 9 + v * 4));
  for (let i = 0; i < 7; i++) if (i !== 3) { g.mat('sail', i % 2 ? '#7d93ae' : '#d8ccb0'); sheet(g, rag, [-1 + (i * 2) / 7, -1 + ((i + 1) * 2) / 7, 2], [0, 0.55 + P(i * 2.3) * 0.45, 6]); }
  g.pop();
  for (const [a, b] of [[V(0.6, 1.0, 0.4), V(0.05, 2.0, -0.06)], [V(-0.7, 1.0, -0.6), V(-0.06, 2.6, -1.72)], [V(0.5, 1.4, -1.9), V(-0.09, 2.7, -1.74)]]) rope(g, a, b, 0.009, '#8a7b5e');
  g.mat('wood', '#a08a6e').rod(V(0, 1.2, 2.0), V(0.05, 1.75, 3.05), 0.05, 0.034, { seg: 7 });
  // weed along her, and a chest that slid down the deck
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, t = lerp(-0.85, 0.85, P(i * 1.7)), h = 0.3 + P(i * 2.9) * 0.16, p = H.at(s, t, h, 0.02); g.mat('leather', ['#3f5a2c', '#52702f', '#2f4a30'][i % 3]).beam(p, V(p.x + s * 0.02, p.y - 0.12 - P(i) * 0.14, p.z + (P(i * 5) - 0.5) * 0.1), 0.035, 0.012); }
  g.push({ x: 0.42, y: y(0.4) + 0.01, z: 0.85, ry: 0.5 }); g.mat('planks', '#7c5836').box(0, 0, 0, 0.3, 0.15, 0.2); g.mat('brass', '#d9a441'); for (const x of [-0.11, 0.11]) g.box(x, -0.002, 0, 0.03, 0.156, 0.208); g.mat('planks', '#6e4c2e').box(0, 0.17, -0.09, 0.3, 0.05, 0.2, { rx: -0.9 }); for (let i = 0; i < 9; i++) g.mat('brass', '#f0be4e').sphere((P(i) - 0.5) * 0.22, 0.15 + P(i * 3) * 0.02, (P(i * 7) - 0.5) * 0.13, 0.026, { sy: 0.5, seg: 6, rings: 4 }); g.pop();
  barrel(g, -0.35, y(0.5), 1.1, { rx: 1.5, s: 0.95 });
  g.pop();
}

// Where people stand on her: x, the height of the deck there, z and the way they face, four numbers to each. `seats` are
// for soldiers on their way somewhere, `stalls` for riders (as long as two), `bays` for engines; `hands` sail her.
// `hold`: the middle of the hatch that goods are stowed on.
const planks = (H, half) => (x, z, turn = 0) => [x, H.deck(z / half), z, turn];
const onCog = planks(COG, 1.62), onCutter = planks(CUTTER, 1.4), rows = (xs, zs) => zs.flatMap((z) => xs.flatMap((x) => onCog(x, z)));
export const PLACES = {
  cog: {
    seats: [...rows([-0.17, 0.17, -0.47, 0.47], [-0.3, -0.61, -0.9]), ...rows([-0.51, 0.51], [0.11, 0.42, 0.74, 1.05])],
    stalls: [...onCog(-0.31, -0.55), ...onCog(0.31, -0.55), ...onCog(-0.47, 0.42), ...onCog(0.47, 0.42), ...onCog(0, 0.86), ...onCog(0, -0.3)],
    bays: [...onCog(0, -0.52), ...onCog(0, 0.7)],
    hold: [0, COG.deck(0.3) + 0.055, 0.68],
    hands: [0, 1.095, -1.72, 0, 0, 1.035, 1.62, 0],
  },
  cutter: { hands: [...onCutter(0, -0.98), ...onCutter(-0.1, -0.34, -1.4), ...onCutter(0.1, 0.6, 1.4)] },
  galleon: { hands: [0, 1.36, -1.46, 0, -0.38, 1.84, -1.95, 2.6, -0.34, 0.82, 0.16, -1.57, 0.34, 0.82, -0.42, 1.57, 0.2, 1.3, 1.72, 0.3, 0.36, 0.83, 0.3, 1.57] },
};

export const SHIP_KINDS = Object.keys(HULL);
const cache = new Map();
// -> { main, far: parts of the hull; rig: [{ yard, sail: parts, at, kind, turn, tilt, free }]; flags: [{ cloth: parts, at }] }.
// `plain`: with the materials the browser's game has.
export function shipModel(kind, team = 0, { plain = true, far = true } = {}) {
  const key = `${kind}${team}${plain}${far}`;
  if (cache.has(key)) return cache.get(key);
  const C = COLOURS[team ? 1 : 0], seed = 640 + SHIP_KINDS.indexOf(kind) * 13;
  const make = (fine) => { let n = 0; const g = new Kit(seed, plain), kit = () => new Kit(seed + 1 + n++, plain); const r = HULL[kind](g, kit, C, team, fine); return { ...r, main: g.build() }; };
  const near = make(true), out = { ...near, far: far ? make(false).main : null, height: Math.max(...near.flags.map((f) => f.at[1])) };
  cache.set(key, out);
  return out;
}
