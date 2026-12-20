// Mines and metal: the coal, iron and gold mines, the iron smelter, the mint
// and the tannery. Each is assembled from the shared kit (../kit.js) plus a few
// local pieces: rock mounds, ore heaps, mine carts, plank tracks, winches,
// bellows, strongboxes, tanning vats and hides laced into drying frames.
// Footprints are 2 x 2 tiles: x and z run from -1 to 1, the front is +z.

import * as THREE from 'three';
import { Geo, V } from '../geo.js';
import {
  HP, TAU, OAK, GREY, IRON, BLUE, GOLD, FACE, ST, DRESSED, shade,
  stoneWall, plankBox, door, windowAt, gableRoof, leanRoof, chimney, banner,
  barrel, crate, sack, bucket, logPile,
} from '../kit.js';

const DARK = '#0f0d0b'; // the black of an opening
const COAL = ['#232224', '#1b1a1c', '#2c2a2c', '#141416'];
const pick = (g, a) => a[Math.floor(g.rng() * a.length)];

// ---------------------------------------------------------------- pieces ----

// A craggy boulder: a faceted lump whose surface is pushed in and out. `r` is
// its greatest reach sideways, `sy` stretches it upward.
function crag(g, x, y, z, r, o = {}) {
  const geo = new THREE.IcosahedronGeometry(1, o.detail ?? 1);
  const p = geo.attributes.position, k = o.rough ?? 0.2, s = g.rng() * 40, rr = r / (1 + k), sy = o.sy ?? 1;
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
    const n = 0.65 * Math.sin(vx * 3.1 + s) * Math.sin(vy * 2.7 + s * 1.3) * Math.sin(vz * 3.7 + s * 0.7) + 0.35 * Math.sin(vx * 7 + vz * 5 + vy * 6 + s);
    const f = rr * (1 + k * n);
    p.setXYZ(i, vx * f, Math.max(vy * f * sy, -y - 0.015), vz * f);
  }
  geo.deleteAttribute('normal'); // flat facets read as fractured rock
  g.add(geo, { x, y, z, ry: g.rng() * TAU, tint: o.tint });
}

// A hillside built from crags: [x, y (centre), z, reach, upward stretch].
function mound(g, lumps, tints) {
  for (const [x, y, z, r, sy = 1] of lumps) {
    g.mat('rock', pick(g, tints));
    crag(g, x, y, z, r, { sy });
  }
}

// A tipped heap of loose lumps (ore, coal, slag, bark).
function heap(g, x, z, r, h, tints, o = {}) {
  const key = o.key || 'rock', y = o.y || 0;
  g.mat(key, tints[0]).lathe(x, y, z, [[r, 0], [r * 0.82, h * 0.3], [r * 0.5, h * 0.72], [r * 0.16, h * 0.97], [0.001, h]], { seg: 9 });
  const n = o.n ?? Math.round(12 + r * 70);
  for (let i = 0; i < n; i++) {
    const k = g.rng() ** 0.8, a = g.rng() * TAU, rr = r * (1 - k) * 0.85, s = Math.max(0.018, r * (0.13 + g.rng() * 0.11));
    g.mat(key, pick(g, tints)).blob(x + Math.cos(a) * rr, y + h * k * 0.92 + s * 0.2, z + Math.sin(a) * rr, s, { sy: 0.7, ry: g.rng() * TAU, detail: 0 });
  }
  if (o.fleck)
    for (let i = 0; i < o.fleck.n; i++) {
      const k = g.rng(), a = g.rng() * TAU, rr = r * (1 - k) * 0.8;
      g.mat(i < (o.fleck.glow || 0) ? 'glow' : 'paint', o.fleck.tint).blob(x + Math.cos(a) * rr, y + h * k + r * 0.12, z + Math.sin(a) * rr, 0.011 + g.rng() * 0.006, { detail: 0 });
    }
}

// A plank-railed track running along z, with rough sleepers.
function track(g, x, z0, z1) {
  const len = z1 - z0, n = Math.max(2, Math.round(len / 0.13));
  for (let i = 0; i <= n; i++)
    g.mat('wood', shade('#6a5440', 0.85 + g.rng() * 0.3)).box(x + (g.rng() - 0.5) * 0.015, 0, z0 + (len * i) / n, 0.3, 0.02, 0.05, { grain: 0, ry: (g.rng() - 0.5) * 0.08 });
  for (const sx of [-1, 1]) {
    g.mat('wood', GREY).box(x + sx * 0.09, 0.02, z0 + len / 2, 0.026, 0.022, len, { grain: 2 });
    g.mat('iron', '#6a6c70').box(x + sx * 0.09, 0.042, z0 + len / 2, 0.016, 0.003, len);
  }
}
const RAIL = 0.045; // top of the rails

// A wooden mine tub on four wheels; o.paint colours the boards, o.load heaps it.
function mineCart(g, x, y, z, o = {}) {
  const wr = 0.04, w = 0.2, l = 0.3, h = 0.14, by = wr * 2 + 0.012;
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * 0.06, wr + 0.02, 0, 0.028, 0.03, l + 0.06, { grain: 2 });
  for (const sz of [-1, 1]) {
    g.mat('iron', IRON).rod(V(-0.105, wr, sz * 0.095), V(0.105, wr, sz * 0.095), 0.007, 0.007, { seg: 6 });
    for (const sx of [-1, 1]) {
      g.mat('wood', '#6e5842').cyl(0, 0, 0, wr, wr, 0.02, { x: sx * 0.09, y: wr, z: sz * 0.095, rz: HP, seg: 10 });
      g.mat('iron', '#47494d').cyl(0, 0, 0, wr + 0.003, wr + 0.003, 0.012, { x: sx * 0.09, y: wr, z: sz * 0.095, rz: HP, seg: 10, open: true });
    }
  }
  const key = o.paint ? 'paint' : 'planks', tint = o.paint || '#a08a6c';
  g.mat('planks', '#7e6a52').box(0, by - 0.006, 0, w, 0.014, l, { grain: 2 });
  for (let k = 0; k < 3; k++) {
    // three boards a side, flaring outward towards the rim
    const yy = by + 0.008 + k * (h / 3), out = k * 0.011, bh = h / 3 - 0.005;
    for (const sx of [-1, 1]) g.mat(key, shade(tint, 0.86 + g.rng() * 0.26)).box(sx * (w / 2 + out), yy, 0, 0.014, bh, l + 2 * out, { grain: 2 });
    for (const sz of [-1, 1]) g.mat(key, shade(tint, 0.86 + g.rng() * 0.26)).box(0, yy, sz * (l / 2 + out), w + 2 * out + 0.014, bh, 0.014, { grain: 0 });
  }
  g.mat('iron', IRON);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) g.beam(V(sx * (w / 2 + 0.004), by, sz * (l / 2 + 0.004)), V(sx * (w / 2 + 0.028), by + h + 0.006, sz * (l / 2 + 0.028)), 0.02, 0.02);
  for (const sz of [-1, 1]) g.torus(0, by + 0.05, sz * (l / 2 + 0.036), 0.016, 0.004, { seg: 8 });
  if (o.load) {
    const top = by + h;
    g.mat('rock', o.load[0]).sphere(0, top - 0.03, 0, 1, { sx: w / 2 + 0.012, sy: 0.075, sz: l / 2 + 0.012, seg: 8, rings: 5 });
    for (let i = 0; i < 16; i++) {
      const px = (g.rng() - 0.5) * (w - 0.03), pz = (g.rng() - 0.5) * (l - 0.03), c = 1 - Math.max(Math.abs(px) / (w / 2), Math.abs(pz) / (l / 2));
      g.mat('rock', pick(g, o.load)).blob(px, top + c * 0.05, pz, 0.022 + g.rng() * 0.018, { sy: 0.75, ry: g.rng() * TAU, detail: 0 });
    }
    if (o.fleck) for (let i = 0; i < o.fleck.n; i++) g.mat(i < (o.fleck.glow || 0) ? 'glow' : 'paint', o.fleck.tint).blob((g.rng() - 0.5) * 0.13, top + 0.045, (g.rng() - 0.5) * 0.2, 0.011, { detail: 0 });
  }
  g.pop();
}

// A pickaxe leaning back (towards local -z) against whatever stands behind it.
function pickaxe(g, x, z, o = {}) {
  g.push({ x, y: 0, z, ry: o.ry || 0 });
  g.mat('wood', '#b39c78').rod(V(0, 0, 0), V(0, 0.33, -0.11), 0.009, 0.008, { seg: 6 });
  g.mat('iron', '#7a7d82');
  for (const sx of [-1, 1]) g.rod(V(0, 0.325, -0.108), V(sx * 0.1, 0.29, -0.1), 0.011, 0.004, { seg: 5 });
  g.pop();
}

// A shovel stood blade-down, leaning towards local -z.
function shovel(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', '#b39c78').rod(V(0, 0.06, 0), V(0, 0.4, -0.09), 0.008, 0.007, { seg: 6 });
  g.rod(V(-0.03, 0.4, -0.09), V(0.03, 0.4, -0.09), 0.007, 0.007, { seg: 5 });
  g.mat('iron', '#7a7d82').box(0, 0, 0.004, 0.065, 0.09, 0.008, { rx: 0.2 });
  g.pop();
}

// A hand winch: a drum between two A-frames, with a crank. Drum runs along local x.
function windlass(g, x, y, z, o = {}) {
  const w = o.w || 0.3, h = o.h || 0.24;
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) g.rod(V(sx * w / 2, 0, sz * 0.09), V(sx * w / 2, h + 0.03, 0), 0.014, 0.012, { seg: 6 });
    g.box(sx * w / 2, 0, 0, 0.03, 0.025, 0.24, { grain: 2 });
  }
  g.mat('wood', '#9a8262').rod(V(-w / 2 - 0.02, h, 0), V(w / 2 + 0.02, h, 0), 0.032, 0.032, { seg: 10 });
  g.mat('rope', '#8a7a5c');
  for (let k = -2; k <= 2; k++) g.torus(k * 0.022, h, 0, 0.036, 0.008, { ry: HP, seg: 10 });
  g.mat('iron', IRON);
  const cx = w / 2 + 0.03;
  g.rod(V(cx - 0.01, h, 0), V(cx + 0.02, h, 0), 0.006, 0.006, { seg: 5 });
  g.rod(V(cx + 0.02, h, 0), V(cx + 0.02, h + 0.07, 0.04), 0.006, 0.006, { seg: 5 });
  g.mat('wood', '#b39c78').rod(V(cx + 0.02, h + 0.07, 0.04), V(cx + 0.075, h + 0.07, 0.04), 0.008, 0.008, { seg: 6 });
  g.pop();
}

// A lantern hanging from a hook at (x, y, z).
function hangLantern(g, x, y, z) {
  g.mat('iron', IRON).box(x, y - 0.05, z, 0.004, 0.05, 0.004);
  g.cone(x, y - 0.062, z, 0.028, 0.02, { seg: 6 });
  g.mat('glow', '#ffffff').box(x, y - 0.105, z, 0.03, 0.042, 0.03);
  g.mat('iron', IRON).box(x, y - 0.113, z, 0.04, 0.008, 0.04);
}

// Dressed jambs and a ring of voussoirs round an open arch (no door leaf).
function stoneArch(g, x, y, z, face, w, hs, rise, k = 1) {
  g.push({ x, y, z, ry: FACE[face] });
  const tk = 0.085, nj = Math.max(2, Math.round(hs / 0.115)), hj = hs / nj;
  for (const sx of [-1, 1])
    for (let i = 0; i < nj; i++) {
      const jw = i % 2 ? 0.09 : 0.14;
      g.mat('rock', shade(i % 2 ? DRESSED : '#cfc7b2', k)).box(sx * (w / 2 + jw / 2), i * hj + 0.003, 0.005, jw, hj - 0.008, 0.1);
    }
  const a = w / 2 + tk / 2, b = rise + tk / 2, n = Math.max(7, Math.round((w + rise * 2) / 0.085) | 1);
  for (let i = 0; i < n; i++) {
    const th = (Math.PI * (i + 0.5)) / n, key = i === (n - 1) / 2;
    const seg = (Math.PI / n) * Math.hypot(a * Math.sin(th), b * Math.cos(th)) + 0.004, tkk = key ? tk + 0.035 : tk;
    g.mat('rock', shade(key ? '#e6dfcc' : i % 2 ? DRESSED : '#cbc3ae', k)).box(-a * Math.cos(th), hs + b * Math.sin(th) - tkk / 2 + (key ? 0.012 : 0), key ? 0.016 : 0.008, seg, tkk, 0.1, { rz: Math.atan2(b * Math.cos(th), a * Math.sin(th)) });
  }
  g.pop();
}
const archHole = (face, cx, w, hs, rise) => ({ face, arch: true, cx, hs, a: w / 2 + 0.085, b: rise + 0.085 });
const winHole = (face, lx, y, w, h) => ({ face, x0: lx - w / 2 - 0.055, x1: lx + w / 2 + 0.055, y0: y - 0.045, y1: y + h + 0.06 });

// Smith's bellows on a trestle, nozzle towards local -z, worked by a lever on a
// post (o.side = -1 puts the post on the left).
function bellows(g, x, y, z, o = {}) {
  const l = 0.38, w = 0.24, open = 0.42, sd = o.side || 1;
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', OAK);
  for (const zz of [-0.1, 0.16]) {
    for (const sx of [-1, 1]) g.rod(V(sx * 0.14, -y, zz), V(sx * 0.09, -0.012, zz), 0.013, 0.011, { seg: 6 });
    g.box(0, -0.037, zz, 0.24, 0.025, 0.03, { grain: 0 });
  }
  g.push({ z: -l / 2 });
  const board = (ang, key, tint, th, ww) => { g.push({ rx: -ang }); g.mat(key, tint).box(0, 0, l / 2, ww, th, l, { grain: 2 }); g.pop(); };
  board(0, 'planks', '#8a6a48', 0.016, w);
  for (let k = 1; k <= 5; k++) board((open * k) / 6, 'leather', k % 2 ? '#5a3a26' : '#6e4830', 0.02, w * 0.9); // the pleats
  board(open, 'planks', '#94724e', 0.016, w);
  g.mat('wood', OAK).box(0, -0.006, -0.01, 0.1, 0.07, 0.08);
  g.mat('iron', '#3c3e42').rod(V(0, 0.028, -0.03), V(0, 0.02, -0.21), 0.026, 0.011, { seg: 8 });
  const ty = l * Math.sin(open), tz = l * Math.cos(open);
  g.mat('wood', '#b39c78').rod(V(-0.06, ty + 0.012, tz + 0.012), V(0.06, ty + 0.012, tz + 0.012), 0.01, 0.01, { seg: 6 });
  g.pop();
  // lever: pull the rope and the top board rises
  const tip = V(0, ty + 0.02, -l / 2 + tz + 0.012), far = V(sd * 0.36, 0.36, 0.1), over = V(0, 0.56, tip.z);
  g.mat('wood', OAK).rod(V(sd * 0.2, -y, 0.12), V(sd * 0.2, 0.45, 0.12), 0.018, 0.015, { seg: 7 });
  g.mat('wood', '#9a8262').rod(far, over, 0.012, 0.012, { seg: 6 });
  g.mat('rope', '#8a7a5c').rod(over, tip, 0.004, 0.004, { seg: 4 });
  g.rod(far, V(far.x, 0.12, far.z), 0.004, 0.004, { seg: 4 });
  g.mat('wood', '#b39c78').rod(V(far.x - 0.035, 0.12, far.z), V(far.x + 0.035, 0.12, far.z), 0.008, 0.008, { seg: 5 });
  g.pop();
}

// An iron-bound chest with a barrel lid.
function strongbox(g, x, y, z, o = {}) {
  const w = 0.2, h = 0.105, d = 0.13;
  g.push({ x, y, z, ry: o.ry || 0, s: o.s || 1 });
  g.mat('planks', o.tint || '#6a5038').box(0, 0, 0, w, h, d, { grain: 0 });
  g.mat('planks', shade(o.tint || '#6a5038', 1.1)).cyl(0, 0, 0, d / 2, d / 2, w, { y: h, rz: HP, sx: 0.5, seg: 10 });
  g.mat('iron', '#3c3e42');
  for (const bx of [-0.075, 0, 0.075]) {
    g.box(bx, 0, 0, 0.018, h + 0.002, d + 0.008);
    g.cyl(0, 0, 0, d / 2 + 0.004, d / 2 + 0.004, 0.018, { x: bx, y: h, rz: HP, sx: 0.52, seg: 10 });
  }
  g.box(0, h - 0.035, d / 2 + 0.006, 0.04, 0.045, 0.006);
  g.mat('iron', '#b89a48').box(0, h - 0.028, d / 2 + 0.01, 0.012, 0.018, 0.004);
  g.mat('iron', '#3c3e42');
  for (const sx of [-1, 1]) g.torus(sx * (w / 2 + 0.008), h * 0.55, 0, 0.018, 0.004, { ry: HP, seg: 8 });
  g.pop();
}

// A stave-built tanning vat; liq = [material, tint] of what stands in it.
function vat(g, x, z, r, h, liq) {
  g.mat('planks', '#8f7658').lathe(x, 0, z, [[r * 0.9, 0], [r, h]], { seg: 14, uvRep: [3, 0.5] });
  g.mat('wood', '#5e4a36').cyl(x, 0, z, r * 0.9, r * 0.9, 0.01, { seg: 14 });
  g.mat('wood', '#7a6248').torus(x, h, z, r - 0.004, 0.011, { rx: HP, seg: 14 });
  g.mat('iron', '#47494d');
  for (const k of [0.22, 0.72]) { const rr = r * (0.9 + 0.1 * k) + 0.003; g.cyl(x, h * k, z, rr, rr, 0.016, { seg: 14, open: true }); }
  g.mat(liq[0], liq[1]).cyl(x, h - 0.04, z, r * 0.965, r * 0.965, 0.006, { seg: 14 });
}

// Half the outline of a flayed hide (x in frame widths, y in frame heights).
const HIDE = [[0, 0.1], [0.2, 0.13], [0.42, 0.03], [0.46, 0.2], [0.33, 0.3], [0.36, 0.7], [0.46, 0.8], [0.42, 0.97], [0.2, 0.87], [0, 0.92]];
// A hide laced into a pole frame, leaning back on two props.
function hideFrame(g, x, z, o = {}) {
  const w = o.w || 0.34, h = o.h || 0.42, lean = o.lean ?? 0.3;
  g.push({ x, y: 0, z, ry: o.ry || 0 });
  g.mat('wood', '#9a8466');
  const ty = h * Math.cos(lean), tz = -h * Math.sin(lean);
  for (const sx of [-1, 1]) g.rod(V(sx * w / 2, ty * 0.92, tz * 0.92), V(sx * w / 2, 0, tz - 0.16), 0.009, 0.008, { seg: 5 });
  g.push({ rx: -lean });
  for (const sx of [-1, 1]) g.rod(V(sx * w / 2, 0, 0), V(sx * w / 2, h + 0.05, 0), 0.011, 0.009, { seg: 6 });
  for (const yy of [0.07, h]) g.rod(V(-w / 2 - 0.03, yy, 0), V(w / 2 + 0.03, yy, 0), 0.009, 0.009, { seg: 6 });
  const P = (p) => V(p[0] * w, 0.07 + p[1] * (h - 0.07), 0.005);
  const pts = [...HIDE, ...HIDE.slice(1, -1).reverse().map(([a, b]) => [-a, b])];
  g.mat('leather', o.tint || '#c9a070').poly([P([0, 0.5]), ...pts.map(P), P(pts[0])]);
  g.mat('rope', '#d8ccb0');
  for (const [a, b] of pts) {
    const p = P([a, b]);
    if (Math.abs(a) > 0.4) g.rod(p, V(Math.sign(a) * w / 2, p.y + (b > 0.5 ? 0.02 : -0.02), 0), 0.003, 0.003, { seg: 4 });
    else if (b > 0.85) g.rod(p, V(p.x, h, 0), 0.003, 0.003, { seg: 4 });
    else if (b < 0.15) g.rod(p, V(p.x, 0.07, 0), 0.003, 0.003, { seg: 4 });
  }
  g.pop().pop();
}

// A wrought-iron railing between two points, and the stone pillar it runs to.
function railing(g, a, b, h = 0.3) {
  const n = Math.max(2, Math.round(a.distanceTo(b) / 0.06));
  g.mat('iron', '#3c3e42');
  for (const yy of [0.07, h - 0.05]) g.rod(V(a.x, yy, a.z), V(b.x, yy, b.z), 0.006, 0.006, { seg: 5 });
  for (let i = 1; i < n; i++) {
    const p = a.clone().lerp(b, i / n);
    g.rod(V(p.x, 0.03, p.z), V(p.x, h, p.z), 0.004, 0.004, { seg: 4 });
    g.cone(p.x, h, p.z, 0.008, 0.025, { seg: 4 });
  }
}
function pillar(g, x, z, h = 0.34) {
  g.mat('rock', DRESSED).box(x, 0, z, 0.09, h, 0.09);
  g.mat('rock', '#cfc7b2').box(x, h, z, 0.11, 0.025, 0.11);
  g.mat('rock', DRESSED).cone(x, h + 0.025, z, 0.06, 0.05, { seg: 4, ry: Math.PI / 4 });
}

// -------------------------------------------------------------- coal mine ----

// A timbered adit driven into a mound of dark rock; red paint, black coal.
export function coalmine() {
  const g = new Geo(61);
  const ROCK = ['#5c5852', '#4c4a46', '#68645c', '#403e3c', '#565048'], RED = '#b8412e', TIMB = '#7a5e46';
  const mx = 0.45; // the mine mouth
  g.stage(ST.base);
  track(g, mx, 0.1, 0.97);
  stoneWall(g, -0.55, 0, 0.5, 0.7, 0.07, 0.6, { size: 0.8, quoins: false }); // tool shed footing
  g.stage(ST.walls);
  mound(g, [
    [0.0, 0.12, -0.5, 0.5, 1.35], [-0.56, 0, -0.5, 0.43, 1.2], [0.58, 0.05, -0.54, 0.41, 1.5], [0.45, 0.6, -0.32, 0.3, 0.75],
    [-0.2, 0.36, -0.62, 0.36, 1.0], [0.3, 0.45, -0.68, 0.3, 1.1], [-0.12, 0, -0.06, 0.16, 1.6], [0.88, 0, -0.05, 0.12, 2.0],
    [0.45, 0.3, -0.2, 0.3, 1.0], [-0.24, 0.02, 0.1, 0.06, 0.8], [0.94, 0.02, 0.3, 0.05, 0.8],
  ], ROCK);
  // dry-stone revetments either side of the mouth
  stoneWall(g, 0.02, 0, 0.14, 0.3, 0.34, 0.14, { size: 1.1, quoins: false, skip: ['b'] });
  stoneWall(g, 0.86, 0, 0.14, 0.26, 0.28, 0.14, { size: 1.1, quoins: false, skip: ['b'] });
  // the adit: two heavy post-and-cap sets with lagging over and beside them
  g.stage(ST.upper);
  g.mat('wood', DARK).box(mx, 0, 0.02, 0.44, 0.6, 0.2);
  for (const zz of [0.16, 0.38]) {
    for (const sx of [-1, 1]) g.mat('wood', shade(TIMB, 0.9 + g.rng() * 0.2)).beam(V(mx + sx * 0.28, 0, zz), V(mx + sx * 0.23, 0.6, zz), 0.085, 0.085);
    g.mat('wood', TIMB).box(mx, 0.6, zz, 0.68, 0.09, 0.095, { grain: 0 });
    for (const sx of [-1, 1]) g.beam(V(mx + sx * 0.235, 0.4, zz), V(mx + sx * 0.1, 0.6, zz), 0.05, 0.05);
  }
  for (let i = 0; i < 7; i++) g.mat('planks', shade(GREY, 0.8 + g.rng() * 0.3)).box(mx - 0.285 + i * 0.095, 0.69, 0.18 + (g.rng() - 0.5) * 0.03, 0.088, 0.02, 0.48, { grain: 2 });
  for (const sx of [-1, 1])
    for (let k = 0; k < 3; k++) g.mat('planks', shade(GREY, 0.75 + g.rng() * 0.3)).box(mx + sx * 0.33, 0.05 + k * 0.19, 0.17, 0.02, 0.15, 0.46, { grain: 2 });
  // tool shed: boards on a stone footing, gable to the front
  const sx0 = -0.55, sz0 = 0.5;
  plankBox(g, sx0, 0.07, sz0, 0.62, 0.4, 0.52);
  door(g, sx0, 0.07, sz0 + 0.26 + 0.03, 'f', 0.2, 0.3, { paint: RED, frame: 'timber', steps: false, brace: true });
  gableRoof(g, sx0, 0.47, sz0, 0.52, 0.62, 0.26, { key: 'shingle', tint: '#a8704c', ry: HP, gable: 'planks', gableTint: GREY, over: 0.07, overG: 0.06 });
  banner(g, sx0, 0.72, sz0, 0.46, { color: RED, trim: '#f2e6c8', ry: 0.2 });
  g.stage(ST.fit);
  // name board with crossed picks, and a lantern for the shift
  g.mat('paint', RED).box(mx, 0.613, 0.432, 0.34, 0.066, 0.012, { grain: 0 });
  g.mat('iron', '#2a2a2c').box(mx, 0.64, 0.44, 0.11, 0.012, 0.004, { rz: 0.5 });
  g.box(mx, 0.64, 0.44, 0.11, 0.012, 0.004, { rz: -0.5 });
  hangLantern(g, mx - 0.2, 0.6, 0.45);
  mineCart(g, mx, RAIL, 0.66, { paint: RED, load: COAL });
  windlass(g, 0.05, 0, 0.58, { w: 0.28 });
  g.mat('rope', '#8a7a5c').rod(V(0.05, 0.22, 0.6), V(0.07, 0.02, 0.72), 0.004, 0.004, { seg: 4 });
  g.torus(0.07, 0.012, 0.76, 0.04, 0.008, { rx: HP, seg: 10 });
  g.mat('iron', IRON).torus(0.07, 0.02, 0.82, 0.014, 0.004, { rx: HP, seg: 8 });
  heap(g, 0.8, 0.62, 0.19, 0.2, COAL);
  heap(g, 0.03, 0.88, 0.09, 0.09, COAL);
  for (let i = 0; i < 7; i++) g.mat('rock', pick(g, COAL)).blob(0.55 + g.rng() * 0.4, 0.012, 0.86 + g.rng() * 0.1, 0.018 + g.rng() * 0.012, { sy: 0.7, detail: 0 });
  shovel(g, 0.72, 0.06, 0.7, { ry: 2.4 });
  pickaxe(g, 0.84, 0.36);
  pickaxe(g, 0.9, 0.4, { ry: -0.35 });
  logPile(g, -0.62, 0, 0.05, 0.5, [3, 2], 0.034); // pit props
  barrel(g, -0.12, 0, 0.3);
  bucket(g, 0.24, 0, 0.93);
  crate(g, -0.14, 0, 0.56, { ry: 0.1, s: 0.8 });
  return { parts: g.build({ grime: 0.25 }), height: 0.86, smoke: null };
}

// -------------------------------------------------------------- iron mine ----

// A stone portal with an arched mouth, and a timber headframe over a shaft;
// blue paint, rust-red ore.
export function ironmine() {
  const g = new Geo(62);
  const ROCK = ['#8a8072', '#7a6f60', '#968a78', '#6e665a', '#857a6a'], ORE = ['#9a4a2c', '#b05a34', '#7e3c26', '#8a5238', '#a8643c'], BLUEP = '#2f6aa8';
  const px = 0.48, pz = -0.12, pw = 0.9, pd = 0.5, ph = 0.76, front = pz + pd / 2;
  g.stage(ST.base);
  track(g, px, front + 0.03, 0.97);
  g.stage(ST.walls);
  mound(g, [
    [0.5, 0.1, -0.64, 0.34, 1.9], [0.5, 0.6, -0.66, 0.32, 1.35], [0.24, 0, -0.72, 0.27, 1.6], [0.84, 0, -0.52, 0.16, 2.6],
    [0.06, 0.02, -0.5, 0.1, 1.0], [0.95, 0.02, 0.26, 0.05, 0.8], [0.16, 0.02, 0.22, 0.05, 0.8],
  ], ROCK);
  // the portal house
  stoneWall(g, px, 0, pz, pw, ph, pd, { size: 1.1, holes: [archHole('f', 0, 0.4, 0.32, 0.14)] });
  stoneArch(g, px, 0, front + 0.004, 'f', 0.4, 0.32, 0.14);
  g.mat('wood', DARK).box(px, 0, front + 0.008, 0.4, 0.33, 0.012);
  g.cyl(0, 0, 0, 0.2, 0.2, 0.012, { x: px, y: 0.32, z: front + 0.008, rx: HP, sz: 0.7, seg: 18 });
  gableRoof(g, px, ph, pz, pw, pd, 0.26, { key: 'shingle', tint: '#9c7450', moss: 0.3, gable: 'stone', over: 0.07, overG: 0.05 });
  // a lean-to for tools against its left wall
  const lx = px - pw / 2;
  g.stage(ST.upper).mat('wood', OAK);
  for (const zz of [-0.22, 0.1]) {
    g.rod(V(lx - 0.27, 0, zz), V(lx - 0.27, 0.42, zz), 0.022, 0.018, { seg: 7 });
    g.beam(V(lx - 0.27, 0.42, zz), V(lx, 0.55, zz), 0.035, 0.035);
  }
  g.box(lx - 0.27, 0.41, -0.06, 0.04, 0.04, 0.4, { grain: 2 });
  leanRoof(g, lx - 0.01, 0.6, -0.06, 'l', 0.44, 0.36, 0.5, 'shingle', { tint: '#9c7450', moss: 0.2 });
  // the shaft: a stone collar with a timber curb
  const sx0 = -0.6, sz0 = -0.55, legB = 0.25, legT = 0.1, hy = 1.12;
  g.stage(ST.walls);
  stoneWall(g, sx0, 0, sz0, 0.44, 0.14, 0.44, { size: 0.8, quoins: false });
  g.mat('wood', DARK).box(sx0, 0.141, sz0, 0.32, 0.004, 0.32);
  g.stage(ST.upper).mat('wood', OAK);
  for (const s of [-1, 1]) {
    g.box(sx0, 0.14, sz0 + s * 0.19, 0.5, 0.045, 0.06, { grain: 0 });
    g.box(sx0 + s * 0.19, 0.14, sz0, 0.06, 0.045, 0.5, { grain: 2 });
  }
  // the headframe: four raking legs, girts and cross-braces
  g.stage(ST.frame).mat('wood', '#8a6a4e');
  for (const ax of [-1, 1])
    for (const az of [-1, 1]) g.beam(V(sx0 + ax * legB, 0, sz0 + az * legB), V(sx0 + ax * legT, hy, sz0 + az * legT), 0.05, 0.05);
  const at = (k) => legB + (legT - legB) * k;
  for (const k of [0.42, 0.78]) {
    const e = at(k), yy = hy * k;
    for (const s of [-1, 1]) {
      g.box(sx0, yy, sz0 + s * e, 2 * e + 0.05, 0.035, 0.035, { grain: 0 });
      g.box(sx0 + s * e, yy, sz0, 0.035, 0.035, 2 * e + 0.05, { grain: 2 });
    }
  }
  for (const [k0, k1] of [[0.03, 0.42], [0.45, 0.78]]) {
    const e0 = at(k0), e1 = at(k1), y0 = hy * k0, y1 = hy * k1;
    g.beam(V(sx0 - e0, y0, sz0 + e0), V(sx0 + e1, y1, sz0 + e1), 0.028, 0.028);
    g.beam(V(sx0 + e0, y0, sz0 + e0), V(sx0 - e1, y1, sz0 + e1), 0.028, 0.028);
    g.beam(V(sx0 + e0, y0, sz0 - e0), V(sx0 + e1, y1, sz0 + e1), 0.028, 0.028);
    g.beam(V(sx0 + e0, y0, sz0 + e0), V(sx0 + e1, y1, sz0 - e1), 0.028, 0.028);
  }
  for (const s of [-1, 1]) {
    g.box(sx0 + 0.05, hy, sz0 + s * 0.1, 0.5, 0.05, 0.05, { grain: 0 });
    g.box(sx0 + 0.1, hy + 0.05, sz0 + s * 0.1, 0.06, 0.08, 0.04);
  }
  // the sheave under its own little roof
  const wx = sx0 + 0.1, wy = hy + 0.13;
  g.mat('wood', OAK).torus(wx, wy, sz0, 0.088, 0.012, { seg: 18 });
  for (let k = 0; k < 6; k++) g.rod(V(wx, wy, sz0), V(wx + Math.cos(k * TAU / 6) * 0.085, wy + Math.sin(k * TAU / 6) * 0.085, sz0), 0.006, 0.006, { seg: 5 });
  g.mat('iron', IRON).torus(wx, wy, sz0, 0.1, 0.004, { seg: 18 });
  g.rod(V(wx, wy, sz0 - 0.13), V(wx, wy, sz0 + 0.13), 0.009, 0.009, { seg: 6 });
  g.mat('wood', OAK);
  for (const ax of [-1, 1])
    for (const az of [-1, 1]) g.box(sx0 + 0.05 + ax * 0.2, hy + 0.05, sz0 + az * 0.1, 0.03, 0.28, 0.03, { grain: 1 });
  for (const az of [-1, 1]) g.box(sx0 + 0.05, hy + 0.3, sz0 + az * 0.1, 0.46, 0.03, 0.035, { grain: 0 });
  gableRoof(g, sx0 + 0.05, hy + 0.33, sz0, 0.46, 0.3, 0.13, { key: 'shingle', tint: '#8f6a4a', gable: 'paint', gableTint: BLUEP, over: 0.05, overG: 0.04 });
  banner(g, sx0 + 0.05, hy + 0.47, sz0, 0.42, { color: BLUEP, trim: '#f2e6c8', ry: 0.3 });
  g.stage(ST.fit);
  // hoisting rope: down the shaft to the kibble, and back to the winch
  g.mat('rope', '#8a7a5c').rod(V(sx0, wy, sz0), V(sx0, 0.5, sz0), 0.004, 0.004, { seg: 4 });
  bucket(g, sx0, 0.41, sz0);
  g.mat('rock', pick(g, ORE)).blob(sx0, 0.49, sz0, 0.035, { sy: 0.6, detail: 0 });
  windlass(g, -0.15, 0, -0.58, { ry: HP, w: 0.26 });
  g.mat('rope', '#8a7a5c').rod(V(wx + 0.1, wy, sz0), V(-0.15, 0.27, -0.58), 0.004, 0.004, { seg: 4 });
  // name board and lantern
  g.mat('paint', BLUEP).box(px, 0.6, front + 0.05, 0.3, 0.055, 0.012, { grain: 0 });
  g.mat('iron', '#e8e2d2').box(px, 0.621, front + 0.058, 0.09, 0.011, 0.004, { rz: 0.5 });
  g.box(px, 0.621, front + 0.058, 0.09, 0.011, 0.004, { rz: -0.5 });
  g.mat('iron', IRON).box(px + 0.34, 0.5, front + 0.06, 0.01, 0.01, 0.1);
  hangLantern(g, px + 0.34, 0.5, front + 0.1);
  mineCart(g, px, RAIL, 0.62, { paint: BLUEP, load: ORE });
  heap(g, -0.5, 0.5, 0.27, 0.24, ORE);
  heap(g, -0.08, 0.85, 0.12, 0.1, ORE);
  for (let i = 0; i < 8; i++) g.mat('rock', pick(g, ORE)).blob(-0.3 + g.rng() * 0.5, 0.012, 0.62 + g.rng() * 0.3, 0.018 + g.rng() * 0.014, { sy: 0.7, detail: 0 });
  shovel(g, -0.4, 0.12, 0.56, { ry: 2.6 });
  barrel(g, -0.15, 0, -0.14);
  pickaxe(g, -0.08, 0.02, { ry: -HP });
  pickaxe(g, 0.85, 0.31);
  crate(g, 0.0, 0, 0.42, { ry: 0.3 });
  for (let i = 0; i < 5; i++) g.mat('rock', pick(g, ORE)).blob(-0.06 + g.rng() * 0.12, 0.165, 0.38 + g.rng() * 0.08, 0.03, { sy: 0.7, detail: 0 });
  return { parts: g.build({ grime: 0.25 }), height: 1.55, smoke: null };
}

// -------------------------------------------------------------- gold mine ----

// A locked door in a wall of pale rock, a washing sluice and a sentry box;
// green paint, pale ore flecked with gold.
export function goldmine() {
  const g = new Geo(63);
  const PALE = ['#d8d0bc', '#c9c0aa', '#e2dac8', '#b8ae98', '#cfc4a6'], GREEN = '#2e7d4f', GOLDP = '#f0c030';
  const dx = 0.45, front = 0.13, dw = 0.3, dh = 0.52, rise = 0.12;
  g.stage(ST.walls);
  mound(g, [
    [0.45, 0.15, -0.5, 0.45, 1.6], [-0.2, 0, -0.55, 0.42, 1.5], [0.84, 0, -0.4, 0.16, 2.4], [0.2, 0.5, -0.6, 0.3, 1.2],
    [-0.7, 0, -0.62, 0.3, 1.3], [-0.05, 0, -0.08, 0.16, 2.2], [0.96, 0.02, 0.22, 0.04, 0.8], [-0.45, 0.02, -0.14, 0.06, 0.8],
  ], PALE);
  // the entrance: a stone face with an arched, iron-barred door
  stoneWall(g, dx, 0, 0, 0.9, 0.76, 0.26, { size: 1.15, holes: [archHole('f', 0, dw, dh - rise, rise)] });
  g.mat('rock', DRESSED).box(dx, 0.76, 0, 0.98, 0.04, 0.33);
  for (const sx of [-1, 1]) g.mat('rock', '#cfc7b2').box(dx + sx * 0.4, 0.8, 0, 0.14, 0.07, 0.3);
  door(g, dx, 0, front + 0.004, 'f', dw, dh, { paint: GREEN, arch: rise, frame: 'stone', grille: true, lantern: 'r', steps: false });
  g.stage(ST.base).mat('rock', '#b9b3a2').box(dx, 0, front + 0.1, 0.52, 0.02, 0.2);
  g.stage(ST.fit);
  // drawbar, staples and a padlock
  g.mat('iron', '#3c3e42').box(dx, 0.19, front + 0.048, 0.4, 0.03, 0.012);
  for (const sx of [-1, 1]) g.box(dx + sx * 0.18, 0.18, front + 0.05, 0.022, 0.05, 0.02);
  g.mat('iron', '#b89a48').box(dx, 0.135, front + 0.058, 0.04, 0.045, 0.016);
  g.mat('iron', '#3c3e42').torus(dx, 0.185, front + 0.058, 0.014, 0.004, { seg: 8 });
  // a gilded roundel over the door, and the mine's pennant
  g.mat('rock', DRESSED).cyl(0, 0, 0, 0.055, 0.055, 0.03, { x: dx, y: 0.7, z: front + 0.04, rx: HP, seg: 12 });
  g.mat('paint', GOLDP).cyl(0, 0, 0, 0.04, 0.04, 0.012, { x: dx, y: 0.7, z: front + 0.06, rx: HP, seg: 12 });
  banner(g, 0.84, 0.86, 0.02, 0.5, { color: GREEN, trim: GOLDP, ry: Math.PI - 0.3 });
  // sentry box
  const bx = -0.68, bz = 0.62;
  g.stage(ST.base).mat('rock', '#b9b3a2').box(bx, 0, bz, 0.4, 0.035, 0.38);
  g.stage(ST.upper);
  plankBox(g, bx, 0.03, bz, 0.34, 0.6, 0.32, { key: 'paint', tint: GREEN });
  g.mat('wood', '#17120e').box(bx, 0.04, bz + 0.178, 0.2, 0.46, 0.006);
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(bx + sx * 0.11, 0.03, bz + 0.18, 0.025, 0.48, 0.02, { grain: 1 });
  g.box(bx, 0.5, bz + 0.18, 0.25, 0.03, 0.022, { grain: 0 });
  gableRoof(g, bx, 0.63, bz, 0.32, 0.34, 0.2, { key: 'shingle', tint: '#a8704c', ry: HP, gable: 'paint', gableTint: '#e8c54a', over: 0.05, overG: 0.05 });
  g.stage(ST.fit);
  // halberd left leaning by the box
  g.mat('wood', '#b39c78').rod(V(-0.45, 0, 0.82), V(-0.49, 0.78, 0.77), 0.008, 0.007, { seg: 6 });
  g.mat('iron', '#9da2a8').box(-0.475, 0.66, 0.775, 0.075, 0.09, 0.006, { rz: 0.05 });
  g.cone(-0.49, 0.78, 0.77, 0.01, 0.09, { seg: 5 });
  // washing sluice: a riffled trough on trestles, fed from a raised water butt
  const s0 = V(-0.8, 0.44, -0.18), hd = 0.9, run = 0.8, drop = 0.24, sl = Math.atan2(drop, run), L = Math.hypot(run, drop);
  g.mat('wood', OAK);
  for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.rod(V(-0.87 + ax * 0.08, 0, -0.3 + az * 0.08), V(-0.87 + ax * 0.07, 0.19, -0.3 + az * 0.07), 0.013, 0.011, { seg: 6 });
  g.box(-0.87, 0.18, -0.3, 0.2, 0.02, 0.2, { grain: 0 });
  barrel(g, -0.87, 0.2, -0.3);
  g.mat('wood', GREY).beam(V(-0.85, 0.455, -0.26), V(-0.79, 0.45, -0.17), 0.034, 0.02);
  g.push({ x: s0.x, y: 0, z: s0.z, ry: hd });
  g.mat('wood', OAK);
  for (const s of [0.1, 0.68]) {
    const yy = s0.y - s * Math.tan(sl) - 0.012;
    for (const sx of [-1, 1]) g.rod(V(sx * 0.12, 0, s), V(sx * 0.085, yy, s), 0.013, 0.011, { seg: 6 });
    g.box(0, yy - 0.025, s, 0.2, 0.025, 0.03, { grain: 0 });
    g.beam(V(-0.11, 0.05, s), V(0.08, yy - 0.04, s), 0.02, 0.012);
  }
  g.push({ y: s0.y, rx: sl });
  g.mat('planks', GREY).box(0, -0.012, L / 2, 0.17, 0.012, L, { grain: 2 });
  for (const sx of [-1, 1]) g.mat('planks', shade(GREY, 0.9)).box(sx * 0.085, -0.012, L / 2, 0.012, 0.065, L, { grain: 2 });
  for (let i = 1; i < 9; i++) g.mat('wood', OAK).box(0, 0, (L * i) / 9, 0.16, 0.014, 0.012, { grain: 0 });
  g.mat('glass', '#22323a').box(0, 0.006, L / 2, 0.155, 0.003, L - 0.02);
  for (let i = 0; i < 9; i++) g.mat('paint', GOLDP).blob((g.rng() - 0.5) * 0.1, 0.014, (L * (1 + Math.floor(g.rng() * 8))) / 9 - 0.016, 0.006, { detail: 0 });
  g.pop().pop();
  // catch tub at the foot of it, and a pan of washed gold
  g.mat('planks', '#8f7658').lathe(-0.14, 0, 0.36, [[0.085, 0], [0.105, 0.1]], { seg: 12, uvRep: [2, 0.4] });
  g.mat('iron', '#47494d').cyl(-0.14, 0.05, 0.36, 0.098, 0.098, 0.014, { seg: 12, open: true });
  g.mat('glass', '#22323a').cyl(-0.14, 0.07, 0.36, 0.098, 0.098, 0.004, { seg: 12 });
  g.mat('iron', '#6a6c70').lathe(0.02, 0, 0.5, [[0.028, 0.004], [0.07, 0.028]], { seg: 12 });
  g.cyl(0.02, 0, 0.5, 0.028, 0.028, 0.005, { seg: 12 });
  for (let i = 0; i < 7; i++) g.mat(i < 2 ? 'glow' : 'paint', i < 2 ? '#ffd24a' : GOLDP).blob(0.02 + (g.rng() - 0.5) * 0.04, 0.012, 0.5 + (g.rng() - 0.5) * 0.04, 0.007 + g.rng() * 0.004, { detail: 0 });
  // ore, tub and strongbox
  const FLECK = { tint: GOLDP, n: 12, glow: 2 };
  heap(g, 0.82, 0.64, 0.16, 0.15, PALE, { fleck: FLECK });
  mineCart(g, 0.02, 0, 0.78, { ry: 1.25, paint: GREEN, load: PALE, fleck: { tint: GOLDP, n: 6, glow: 1 } });
  strongbox(g, -0.36, 0, 0.6, { ry: 0.3 });
  sack(g, 0.82, 0, 0.3, { ry: 0.6 });
  sack(g, 0.92, 0, 0.42, { ry: 1.8, tint: '#b8a47c' });
  pickaxe(g, 0.1, 0.26);
  for (let i = 0; i < 6; i++) g.mat('rock', pick(g, PALE)).blob(0.55 + g.rng() * 0.4, 0.012, 0.82 + g.rng() * 0.12, 0.018 + g.rng() * 0.012, { sy: 0.7, detail: 0 });
  return { parts: g.build({ grime: 0.25 }), height: 0.9, smoke: null };
}

// ---------------------------------------------------------------- smelter ----

// A squat stone furnace with a tall tapering stack, built against a tiled
// working house; ochre door, glowing hearth.
export function smelter() {
  const g = new Geo(64);
  const OCHRE = '#d49a2a', SLAG = ['#4a4448', '#5c5258', '#3a3438', '#6a5a50'], ORE = ['#9a4a2c', '#b05a34', '#7e3c26', '#8a5238'];
  const hx = 0.33, hz = -0.3, hw = 1.04, hd = 0.8, ph = 0.06, wh = 0.56, front = hz + hd / 2, ddx = 0.45;
  g.stage(ST.base);
  stoneWall(g, hx, 0, hz, hw + 0.08, ph + 0.03, hd + 0.08, { size: 1.4, quoins: false });
  g.stage(ST.walls);
  stoneWall(g, hx, ph, hz, hw, wh, hd, { holes: [archHole('f', ddx - hx, 0.26, 0.38, 0.1), winHole('r', 0, 0.22, 0.16, 0.2), winHole('f', -0.25, 0.24, 0.13, 0.17)] });
  door(g, ddx, ph, front + 0.004, 'f', 0.26, 0.48, { paint: OCHRE, arch: 0.1, frame: 'stone', lantern: 'r' });
  windowAt(g, hx + hw / 2 + 0.004, ph + 0.22, hz, 'r', 0.16, 0.2, { stone: true });
  windowAt(g, hx - 0.25, ph + 0.24, front + 0.004, 'f', 0.13, 0.17, { stone: true });
  gableRoof(g, hx, ph + wh, hz, hw, hd, 0.44, { key: 'roofTile', gable: 'stone', over: 0.08, overG: 0.07 });
  // the furnace: a battered block with an arched hearth, bound with iron
  const fx = -0.53, fz = -0.35, ff = fz + 0.31;
  g.stage(ST.walls);
  stoneWall(g, fx, 0, fz, 0.62, 0.62, 0.62, { size: 1.25, holes: [archHole('f', 0, 0.26, 0.2, 0.12)] });
  stoneArch(g, fx, 0, ff + 0.004, 'f', 0.26, 0.2, 0.12, 0.8);
  g.mat('rock', '#b9b3a2').box(fx, 0, ff + 0.1, 0.4, 0.045, 0.14);
  g.mat('iron', IRON);
  for (const s of [-1, 1]) {
    g.box(fx, 0.47, fz + s * 0.354, 0.73, 0.03, 0.012);
    g.box(fx + s * 0.354, 0.47, fz, 0.012, 0.03, 0.73);
  }
  // its stack, stepping in as it climbs
  g.stage(ST.upper);
  let y = 0.62;
  for (const [w, h] of [[0.52, 0.34], [0.45, 0.32], [0.38, 0.3], [0.32, 0.28]]) {
    g.mat('rock', DRESSED).box(fx, y, fz, w + 0.07, 0.03, w + 0.07);
    stoneWall(g, fx, y + 0.03, fz, w, h - 0.03, w, { size: 0.95, quoins: false });
    y += h;
  }
  g.stage(ST.roof).mat('rock', DRESSED).box(fx, y, fz, 0.39, 0.04, 0.39);
  g.mat('wood', DARK).box(fx, y + 0.04, fz, 0.22, 0.003, 0.22);
  g.mat('glow', '#ff7a2a').box(fx, y + 0.041, fz, 0.12, 0.003, 0.12);
  g.stage(ST.fit);
  // the fire, seen through the hearth bars
  g.mat('glow', '#ff9a3c').box(fx, 0.045, ff + 0.008, 0.26, 0.16, 0.012);
  g.cyl(0, 0, 0, 0.13, 0.13, 0.012, { x: fx, y: 0.2, z: ff + 0.008, rx: HP, sz: 0.12 / 0.13, seg: 16 });
  for (let i = 0; i < 6; i++) g.mat('rock', pick(g, COAL)).blob(fx - 0.1 + i * 0.04, 0.06, ff + 0.03, 0.026, { sy: 0.7, detail: 0 });
  for (let k = -2; k <= 2; k++) g.mat('iron', '#2e2e30').box(fx + k * 0.05, 0.045, ff + 0.02, 0.008, 0.2, 0.008);
  // casting bed: iron run out into sand moulds
  g.mat('planks', '#8a7458').box(fx, 0, 0.34, 0.38, 0.036, 0.36, { grain: 0 });
  g.mat('plaster', '#d8c8a0').box(fx, 0.036, 0.34, 0.34, 0.006, 0.32);
  g.mat('glow', '#ff8030').box(fx, 0.042, 0.32, 0.028, 0.006, 0.3);
  for (const sx of [-1, 1])
    for (let k = 0; k < 4; k++) g.mat(k < 2 && sx > 0 ? 'glow' : 'iron', k < 2 && sx > 0 ? '#ff8030' : '#4a5060').box(fx + sx * 0.085, 0.042, 0.22 + k * 0.075, 0.12, 0.007, 0.036);
  bellows(g, -0.02, 0.24, 0.3, { ry: 0.98, side: -1 });
  // coal bunker
  const cx = 0.8, cz = 0.64;
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(cx + sx * 0.17, 0, cz + sz * 0.18, 0.035, 0.26, 0.035, { grain: 1 });
  for (let k = 0; k < 3; k++) {
    g.mat('planks', shade(GREY, 0.8 + g.rng() * 0.3)).box(cx, 0.01 + k * 0.078, cz - 0.18, 0.36, 0.07, 0.016, { grain: 0 });
    for (const sx of [-1, 1]) g.mat('planks', shade(GREY, 0.8 + g.rng() * 0.3)).box(cx + sx * 0.17, 0.01 + k * 0.078, cz, 0.016, 0.07, 0.38, { grain: 2 });
  }
  g.mat('planks', shade(GREY, 0.9)).box(cx, 0.01, cz + 0.18, 0.36, 0.07, 0.016, { grain: 0 });
  heap(g, cx, cz, 0.14, 0.2, COAL);
  shovel(g, cx - 0.08, 0.08, cz + 0.1, { ry: 2.8 });
  // bars of finished iron, a slag tip and ore waiting to be charged
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 4; i++) {
      const along = k % 2 === 0;
      g.mat('iron', shade('#5a6478', 0.9 + g.rng() * 0.2)).box(0.12 + (along ? 0 : (i - 1.5) * 0.06), k * 0.031, 0.76 + (along ? (i - 1.5) * 0.06 : 0), along ? 0.26 : 0.04, 0.028, along ? 0.04 : 0.26);
    }
  heap(g, -0.76, 0.8, 0.16, 0.13, SLAG);
  for (let i = 0; i < 4; i++) g.mat('iron', '#3a3c44').blob(-0.76 + (g.rng() - 0.5) * 0.2, 0.06 + g.rng() * 0.05, 0.8 + (g.rng() - 0.5) * 0.2, 0.025, { sy: 0.7, detail: 0 });
  heap(g, -0.88, 0.5, 0.09, 0.09, ORE);
  // long tongs and a rabble against the house wall
  g.mat('iron', '#3c3e42').rod(V(0.1, 0, front + 0.14), V(0.08, 0.46, front + 0.05), 0.006, 0.006, { seg: 5 });
  g.rod(V(0.14, 0, front + 0.14), V(0.1, 0.46, front + 0.05), 0.006, 0.006, { seg: 5 });
  bucket(g, -0.3, 0, 0.84);
  return { parts: g.build({ grime: 0.25 }), height: ph + wh + 0.48, smoke: [fx, y + 0.1, fz] };
}

// ------------------------------------------------------------------- mint ----

// A neat, well-guarded stone house with dressed quoins and barred windows;
// purple door, a gold-and-blue banner, ingots on the counting table.
export function mint() {
  const g = new Geo(65);
  const PURPLE = '#6a3f96', GOLDP = '#f0c030';
  const cz = -0.33, w = 1.5, d = 1.0, ph = 0.09, wh = 0.7, front = cz + d / 2, top = ph + wh, ddx = 0.45;
  g.stage(ST.base);
  stoneWall(g, 0, 0, cz, w + 0.07, ph + 0.02, d + 0.07, { size: 1.5, quoins: false });
  g.stage(ST.walls);
  stoneWall(g, 0, ph, cz, w, wh, d, { size: 0.85, holes: [
    archHole('f', ddx, 0.3, 0.42, 0.11), winHole('f', -0.34, 0.26, 0.15, 0.22),
    winHole('r', 0.14, 0.26, 0.15, 0.22), winHole('l', 0, 0.26, 0.15, 0.22),
  ] });
  // a dressed cornice under the eaves
  g.mat('rock', DRESSED);
  for (const s of [-1, 1]) {
    g.box(0, top - 0.045, cz + s * (d / 2 + 0.02), w + 0.09, 0.045, 0.05);
    g.box(s * (w / 2 + 0.02), top - 0.045, cz, 0.05, 0.045, d + 0.09);
  }
  door(g, ddx, ph, front + 0.004, 'f', 0.3, 0.53, { paint: PURPLE, arch: 0.11, frame: 'stone', grille: true, lantern: 'l' });
  windowAt(g, -0.34, ph + 0.26, front + 0.004, 'f', 0.15, 0.22, { stone: true });
  windowAt(g, w / 2 + 0.004, ph + 0.26, cz - 0.14, 'r', 0.15, 0.22, { stone: true });
  windowAt(g, -w / 2 - 0.004, ph + 0.26, cz, 'l', 0.15, 0.22, { stone: true });
  gableRoof(g, 0, top, cz, w, d, 0.56, { key: 'roofTile', gable: 'stone', stoneSize: 0.85, over: 0.08, overG: 0.07 });
  chimney(g, -0.42, top + 0.2, cz - 0.3, 0.2, 0.66);
  g.stage(ST.fit);
  // studs on the door, and a gilded coin roundel on the wall beside it
  for (const yy of [0.115, 0.275])
    for (let k = -2; k <= 2; k++) g.mat('iron', '#8a8c90').sphere(ddx + k * 0.055, ph + yy, front + 0.04, 0.009, { seg: 5, rings: 3 });
  g.mat('rock', DRESSED).cyl(0, 0, 0, 0.068, 0.068, 0.03, { x: -0.07, y: ph + 0.44, z: front + 0.036, rx: HP, seg: 14 });
  g.mat('paint', GOLDP).cyl(0, 0, 0, 0.05, 0.05, 0.012, { x: -0.07, y: ph + 0.44, z: front + 0.056, rx: HP, seg: 14 });
  g.mat('iron', '#b89a48').torus(-0.07, ph + 0.44, front + 0.063, 0.03, 0.004, { seg: 12 });
  // gilt finials on the ridge
  for (const s of [-1, 1]) {
    g.mat('iron', IRON).rod(V(s * (w / 2 + 0.03), top + 0.58, cz), V(s * (w / 2 + 0.03), top + 0.72, cz), 0.006, 0.004, { seg: 5 });
    g.mat('paint', GOLDP).sphere(s * (w / 2 + 0.03), top + 0.735, cz, 0.018, { seg: 7, rings: 5 });
  }
  // railed forecourt
  const rx = -0.9, rz = 0.93;
  railing(g, V(rx, 0, rz), V(-0.44, 0, rz));
  railing(g, V(-0.44, 0, rz), V(0.02, 0, rz));
  railing(g, V(rx, 0, rz), V(rx, 0, 0.26));
  for (const [ax, az] of [[rx, rz], [-0.44, rz], [0.02, rz], [rx, 0.26]]) pillar(g, ax, az);
  banner(g, -0.8, 0, 0.82, 1.18, { color: GOLD, trim: BLUE, ry: 0.25 });
  // strongboxes, and the counting table: a tray of ingots and a balance
  strongbox(g, -0.62, 0, 0.42, { ry: 0.1 });
  strongbox(g, -0.72, 0, 0.66, { ry: 0.6, s: 0.9, tint: '#5a4630' });
  const tx = -0.22, tz = 0.6, ty = 0.21;
  g.mat('wood', OAK);
  for (const ax of [-1, 1]) for (const az of [-1, 1]) g.box(tx + ax * 0.17, 0, tz + az * 0.09, 0.03, ty, 0.03, { grain: 1 });
  g.mat('planks', '#a8865e').box(tx, ty, tz, 0.4, 0.022, 0.24, { grain: 0 });
  g.mat('wood', '#4a3626').box(tx - 0.08, ty + 0.022, tz, 0.17, 0.01, 0.13);
  for (let i = 0; i < 3; i++)
    for (let k = 0; k < 2; k++) {
      const lit = i === 1;
      g.mat(lit ? 'glow' : 'paint', lit ? '#ffcf40' : shade(GOLDP, 0.9 + g.rng() * 0.2)).box(tx - 0.13 + i * 0.05, ty + 0.032, tz - 0.03 + k * 0.06, 0.04, 0.018, 0.024);
    }
  g.mat('paint', GOLDP).box(tx - 0.08, ty + 0.05, tz, 0.04, 0.018, 0.024, { ry: 0.4 });
  const sx0 = tx + 0.1, sy0 = ty + 0.022;
  g.mat('iron', '#b89a48').cyl(sx0, sy0, tz, 0.012, 0.03, 0.012, { seg: 8 });
  g.rod(V(sx0, sy0, tz), V(sx0, sy0 + 0.15, tz), 0.004, 0.004, { seg: 5 });
  g.rod(V(sx0 - 0.075, sy0 + 0.14, tz), V(sx0 + 0.075, sy0 + 0.15, tz), 0.004, 0.004, { seg: 5 });
  for (const s of [-1, 1]) {
    const px = sx0 + s * 0.072, py = sy0 + 0.145 + s * 0.005;
    g.mat('rope', '#8a7a5c').rod(V(px, py, tz), V(px, py - 0.075, tz), 0.002, 0.002, { seg: 4 });
    g.mat('iron', '#b89a48').lathe(px, py - 0.083, tz, [[0.004, 0], [0.03, 0.01]], { seg: 10 });
  }
  g.mat('paint', GOLDP).cyl(sx0 - 0.072, sy0 + 0.062, tz, 0.014, 0.014, 0.008, { seg: 8 });
  // sacks of coin, one spilled
  sack(g, -0.02, 0, 0.8, { ry: 0.5, tint: '#b8a47c' });
  sack(g, -0.14, 0, 0.83, { ry: 1.6, tint: '#a8946c' });
  for (let i = 0; i < 7; i++) g.mat('paint', GOLDP).cyl(0.06 + g.rng() * 0.1, 0.003 + i * 0.0005, 0.76 + g.rng() * 0.1, 0.013, 0.013, 0.004, { seg: 8 });
  return { parts: g.build({ grime: 0.25 }), height: top + 0.6, smoke: [-0.42, top + 0.96, cz - 0.3] };
}

// ---------------------------------------------------------------- tannery ----

// A boarded workshop with an open lean-to, vats in the yard and hides laced
// into frames to dry; burnt-orange door and shutters.
export function tannery() {
  const g = new Geo(66);
  const ORANGE = '#d2642a', BARK = ['#8a5a36', '#7a4c2c', '#9c6a40', '#6a4226'];
  const cx = 0.3, cz = -0.4, w = 1.1, d = 0.9, sh = 0.2, wh = 0.44, top = sh + wh, front = cz + d / 2, ddx = 0.45;
  g.stage(ST.base);
  g.mat('rock', '#a9a394').box(cx, 0, cz, w + 0.12, 0.035, d + 0.12);
  g.stage(ST.walls);
  stoneWall(g, cx, 0.03, cz, w + 0.06, sh - 0.03, d + 0.06, { size: 0.9, quoins: false, holes: [{ face: 'f', x0: ddx - cx - 0.15, x1: ddx - cx + 0.15, y0: -0.05, y1: 0.3 }] });
  g.stage(ST.upper);
  plankBox(g, cx, sh, cz, w, wh, d);
  door(g, ddx, 0.03, front + 0.036, 'f', 0.27, 0.5, { paint: ORANGE, brace: true, frame: 'timber', lantern: 'r' });
  windowAt(g, -0.02, sh + 0.12, front + 0.02, 'f', 0.16, 0.18, { shutter: ORANGE });
  windowAt(g, cx + w / 2 + 0.02, sh + 0.12, cz + 0.05, 'r', 0.16, 0.18, { shutter: ORANGE });
  gableRoof(g, cx, top, cz, w, d, 0.46, { key: 'shingle', tint: '#a87850', moss: 0.2, gable: 'planks', gableTint: GREY, over: 0.08, overG: 0.07 });
  // open lean-to down the left side
  const lx = cx - w / 2;
  g.stage(ST.upper).mat('wood', OAK);
  for (const zz of [-0.78, -0.39, 0]) {
    g.rod(V(lx - 0.53, 0, cz + 0.4 + zz), V(lx - 0.53, 0.38, cz + 0.4 + zz), 0.024, 0.02, { seg: 7 });
    g.beam(V(lx - 0.53, 0.38, cz + 0.4 + zz), V(lx, 0.57, cz + 0.4 + zz), 0.035, 0.035);
  }
  g.box(lx - 0.53, 0.37, cz + 0.01, 0.045, 0.045, 0.86, { grain: 2 });
  leanRoof(g, lx - 0.01, 0.62, cz + 0.01, 'l', 0.88, 0.6, 0.38, 'shingle', { tint: '#a87850', moss: 0.25 });
  g.stage(ST.fit);
  // under it: oak bark for the liquor, barrels, and hides hung on a rail
  heap(g, -0.55, -0.6, 0.18, 0.15, BARK, { key: 'bark' });
  barrel(g, -0.42, 0, -0.22);
  barrel(g, -0.62, 0, -0.16, { s: 0.9 });
  g.mat('wood', '#9a8466').rod(V(lx, 0.34, 0.01), V(lx - 0.53, 0.34, 0.01), 0.009, 0.009, { seg: 6 });
  for (const [hx, tint, hh] of [[-0.36, '#c9a070', 0.25], [-0.5, '#a8322a', 0.22], [-0.64, '#b88a5a', 0.26]]) {
    g.mat('leather', tint).box(hx, 0.345 - hh, 0.018, 0.12, hh, 0.006, { rz: (g.rng() - 0.5) * 0.06 });
    g.box(hx, 0.345 - hh * 0.55, 0.002, 0.12, hh * 0.55, 0.006);
  }
  // three vats of liquor in the yard, each a different strength
  vat(g, -0.68, 0.34, 0.16, 0.2, ['glass', '#3a2616']);
  vat(g, -0.3, 0.74, 0.15, 0.19, ['leather', '#8a6a2a']);
  vat(g, -0.72, 0.76, 0.14, 0.18, ['leather', '#7a3220']);
  g.mat('leather', '#b88a5a').sphere(-0.6, 0.19, 0.42, 0.07, { sy: 0.3, sx: 1.2, seg: 8, rings: 5 }); // a hide hauled half out
  g.mat('wood', '#b39c78').rod(V(-0.3, 0.1, 0.74), V(-0.2, 0.46, 0.68), 0.009, 0.008, { seg: 6 }); // stirring pole
  // fleshing beam with a hide thrown over it
  const b0 = V(-0.44, 0.035, 0.4), b1 = V(-0.12, 0.3, 0.46);
  g.mat('wood', '#c2a67c').rod(b0, b1, 0.048, 0.044, { seg: 9 });
  g.mat('wood', OAK);
  for (const s of [-1, 1]) g.rod(V(-0.15 + 0.02, 0, 0.46 + s * 0.1), V(-0.17, 0.26, 0.455), 0.012, 0.011, { seg: 6 });
  g.mat('leather', '#d6b88a').rod(b0.clone().lerp(b1, 0.3), b0.clone().lerp(b1, 0.82), 0.055, 0.053, { seg: 9, open: true });
  g.mat('iron', '#9da2a8').rod(V(-0.22, 0.31, 0.39), V(-0.08, 0.34, 0.5), 0.004, 0.004, { seg: 4 });
  // drying frames
  hideFrame(g, 0.12, 0.64, { ry: 0.2, tint: '#c9a070' });
  hideFrame(g, 0.74, 0.62, { ry: -0.45, w: 0.32, h: 0.4, tint: '#a8322a' });
  // rolled leather ready to go
  for (const [rx, ry0, rz0, tint] of [[0.14, 0.036, 0.17, '#b8804a'], [0.14, 0.036, 0.25, '#9a5a30'], [0.14, 0.1, 0.21, '#c89a60']]) {
    g.mat('leather', tint).rod(V(rx - 0.1, ry0, rz0), V(rx + 0.1, ry0, rz0), 0.036, 0.036, { seg: 9 });
    g.mat('rope', '#6a5a40').torus(rx, ry0, rz0, 0.037, 0.004, { ry: HP, seg: 9 });
  }
  bucket(g, -0.46, 0, 0.58);
  bucket(g, 0.9, 0, 0.2);
  return { parts: g.build({ grime: 0.25 }), height: top + 0.5, smoke: null };
}
