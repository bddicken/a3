// Food buildings: windmill, bakery, pig farm, butcher, vineyard and fisher's
// hut. Each is assembled from the shared kit (kit.js); helpers that only these
// buildings need (an octagonal tower, a cone roof, pigs, vines, nets) live here.

import { Geo, V } from '../geo.js';
import {
  ST, OAK, GREY, FRESH, IRON, STONES, DRESSED, MORTAR, HP, TAU, B, FACE, shade,
  stoneWall, stoneFace, timberBox, plankBox, door, windowAt, ivy, gableRoof, chimney, awning,
  barrel, crate, sack, firewood, cart, haystack, fence, bucket, trough,
} from '../kit.js';

const P8 = Math.PI / 8, C8 = Math.cos(P8), T8 = Math.tan(P8);

// ---------------------------------------------------------------- helpers ----

// One storey of an octagonal rubble tower: `ap` is the apothem (centre to the
// middle of a face). Face 0 looks front (+z), 1 front-right, 2 right, and so on.
// holes: as stoneFace, each with a `face` index.
function octTier(g, cx, y0, cz, ap, h, o = {}) {
  const fw = 2 * ap * T8, size = o.size || 1;
  g.mat('plaster', MORTAR).cyl(cx, y0, cz, (ap - 0.012) / C8, (ap - 0.012) / C8, h, { seg: 8, ry: P8 });
  for (let i = 0; i < 8; i++) {
    g.push({ x: cx, y: y0, z: cz, ry: i * 2 * P8 }).push({ z: ap });
    stoneFace(g, fw, h, { holes: (o.holes || []).filter((hl) => hl.face === i), size, inset: 0.03 });
    g.pop().pop();
  }
  // dressed quoins up each arris
  const R = ap / C8, n = Math.max(1, Math.round(h / (0.115 * size))), hq = h / n;
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * 2 * P8;
    g.push({ x: cx + Math.sin(a) * R, y: y0, z: cz + Math.cos(a) * R, ry: a });
    for (let k = 0; k < n; k++) g.mat('rock', (k + i) % 2 ? DRESSED : '#cfc7b2').box(0, k * hq + 0.004, -0.03, (k + i) % 2 ? 0.1 : 0.15, hq - 0.01, 0.1);
    g.pop();
  }
}

// A conical roof laid in rings of overlapping shingles.
function coneRoof(g, cx, y0, cz, r, h, key, tint, courses = 7) {
  const slope = Math.hypot(r, h), a = Math.atan2(h, r);
  g.mat(key, shade(tint, 0.6)).lathe(cx, y0, cz, [[r, 0], [0.001, h]], { seg: 16 });
  const len = (slope / courses) * 1.4;
  for (let k = 0; k < courses; k++) {
    const t = k / courses, rr = r * (1 - t) + 0.014, yy = y0 + h * t;
    const n = Math.max(5, Math.round((TAU * rr) / 0.125)), pw = (TAU * rr) / n;
    for (let i = 0; i < n; i++) {
      const th = ((i + (k % 2) * 0.5) / n) * TAU;
      g.push({ x: cx + Math.sin(th) * rr, y: yy, z: cz + Math.cos(th) * rr, ry: th });
      g.mat(key, shade(tint, 0.8 + g.rng() * 0.36)).box(0, (len / 2) * Math.sin(a) + 0.004, -(len / 2) * Math.cos(a), pw * 1.04, 0.014, len, { rx: a, grain: 2, skin: 'y+z+' });
      g.pop();
    }
  }
}

// An iron bracket with a sign hanging from it; `draw` adds the sign itself in a
// frame whose origin is the hanging point (the sign lies in the local YZ plane,
// thin in x, below y = 0).
function hangSign(g, x, y, z, face, out, draw) {
  const stage = g.stageId;
  g.stage(ST.fit).push({ x, y, z, ry: FACE[face] });
  g.mat('iron', IRON).box(0, 0, out / 2, 0.012, 0.012, out);
  g.beam(V(0, -0.1, 0.004), V(0, 0.004, out * 0.62), 0.009, 0.009);
  g.sphere(0, 0.006, out, 0.012, { seg: 6, rings: 4 });
  for (const k of [0.42, 0.88]) g.box(0, -0.04, out * k, 0.004, 0.04, 0.004);
  g.push({ y: -0.04, z: out * 0.65 });
  draw();
  g.pop().pop().stage(stage);
}

// A wicker basket; returns nothing, the caller heaps things in it.
function basket(g, x, y, z, r) {
  g.mat('rope', '#b89a62').lathe(x, y, z, [[r * 0.72, 0], [r * 0.92, r * 0.45], [r, r * 0.9]], { seg: 10, uvRep: [3, 1] });
  g.cyl(x, y, z, r * 0.72, r * 0.72, 0.006, { seg: 10 });
  g.mat('rope', '#9a7c4a').torus(x, y + r * 0.9, z, r, 0.007, { rx: HP, seg: 12 });
}

// A stocky pig, nose towards local +z.
function pig(g, x, z, ry, o = {}) {
  const c = o.tint || '#eaaaa0';
  g.push({ x, y: 0.012, z, ry, s: o.s || 1 });
  g.mat('skin', c).sphere(0, 0.115, 0, 0.085, { sx: 0.84, sy: 0.8, sz: 1.45, seg: 10, rings: 7 });
  g.sphere(0, 0.126, 0.125, 0.056, { sx: 0.92, sy: 0.9, seg: 8, rings: 6 });
  g.mat('skin', shade(c, 0.86)).cyl(0, 0, 0, 0.022, 0.026, 0.034, { x: 0, y: 0.116, z: 0.178, rx: HP, seg: 8 }); // snout
  for (const sx of [-1, 1]) {
    g.mat('skin', shade(c, 0.82)).box(sx * 0.036, 0.153, 0.118, 0.032, 0.04, 0.009, { rx: 0.6, rz: -sx * 0.45 }); // ears
    g.mat('iron', '#1a1614').sphere(sx * 0.03, 0.146, 0.166, 0.006, { seg: 5, rings: 3 });
    for (const sz of [-1, 1]) g.mat('skin', shade(c, 0.86)).cyl(sx * 0.044, 0, sz * 0.074, 0.018, 0.014, 0.066, { seg: 6 });
  }
  g.mat('skin', shade(c, 0.9)).torus(0, 0.142, -0.127, 0.014, 0.004, { ry: HP, seg: 8 }); // curly tail
  if (o.spots) {
    g.mat('skin', '#5c4038').sphere(0.03, 0.152, -0.03, 0.045, { sx: 0.9, sy: 0.5, sz: 1.1, seg: 7, rings: 5 });
    g.sphere(-0.045, 0.13, 0.05, 0.03, { sx: 0.6, sy: 0.9, seg: 6, rings: 4 });
  }
  g.pop();
}

// --------------------------------------------------------------- windmill ----

export function mill() {
  const g = new Geo(61);
  const cx = 0.28, cz = -0.2, ph = 0.06;
  const a1 = 0.56, h1 = 0.72, a2 = 0.5, h2 = 0.6, a3 = 0.44, h3 = 0.46;
  const RED = '#b8402e', PL = '#f3e7c8';
  // footing: a broad ring of big blocks
  g.stage(ST.base).mat('rock', STONES[3]).cyl(cx, 0, cz, 0.655, 0.675, ph * 0.6, { seg: 8, ry: P8 });
  g.mat('rock', STONES[1]).cyl(cx, ph * 0.6, cz, 0.63, 0.645, ph * 0.4, { seg: 8, ry: P8 });

  // ground storey: thick rubble walls, the door facing front
  g.stage(ST.walls);
  octTier(g, cx, ph, cz, a1, h1, { size: 1.1, holes: [
    { face: 0, x0: -0.17, x1: 0.17, y0: 0, y1: 0.57 },
    { face: 1, x0: -0.08, x1: 0.08, y0: 0.27, y1: 0.535 }, { face: 7, x0: -0.08, x1: 0.08, y0: 0.27, y1: 0.535 },
  ] });
  g.push({ x: cx, y: 0, z: cz });
  door(g, 0, ph, a1 + 0.004, 'f', 0.24, 0.5, { paint: RED, frame: 'timber', arch: 0.07, lantern: 'r' });
  g.pop();
  for (const i of [1, 7]) {
    g.push({ x: cx, y: 0, z: cz, ry: i * 2 * P8 });
    windowAt(g, 0, ph + 0.31, a1 + 0.002, 'f', 0.11, 0.18, { stone: true });
    g.pop();
  }
  const y2 = ph + h1;
  g.mat('rock', DRESSED).cyl(cx, y2, cz, a1 / C8 + 0.012, a1 / C8 + 0.03, 0.04, { seg: 8, ry: P8 }); // string course

  // second storey, a little narrower, with the sack hatch and its hoist
  g.stage(ST.upper);
  octTier(g, cx, y2 + 0.04, cz, a2, h2, { holes: [
    { face: 1, x0: -0.145, x1: 0.145, y0: 0.05, y1: 0.46 },
    { face: 7, x0: -0.075, x1: 0.075, y0: 0.2, y1: 0.45 }, { face: 2, x0: -0.075, x1: 0.075, y0: 0.2, y1: 0.45 },
  ] });
  g.push({ x: cx, y: y2 + 0.04, z: cz, ry: 2 * P8 });
  door(g, 0, 0.07, a2 + 0.004, 'f', 0.2, 0.32, { paint: RED, frame: 'timber', steps: false });
  const yH = 0.5;
  g.stage(ST.fit).mat('wood', OAK).box(0, yH, a2 + 0.06, 0.04, 0.045, 0.18, { grain: 2 });
  g.beam(V(0, yH - 0.1, a2 + 0.01), V(0, yH, a2 + 0.11), 0.028, 0.028);
  g.mat('rope', '#8a7a5c').rod(V(0, yH, a2 + 0.115), V(0, yH - 0.2, a2 + 0.115), 0.004);
  sack(g, 0, yH - 0.2 - 0.236, a2 + 0.115, { tint: '#d8cfb4' });
  g.pop();
  for (const i of [7, 2]) {
    g.push({ x: cx, y: y2 + 0.04, z: cz, ry: i * 2 * P8 });
    windowAt(g, 0, 0.24, a2 + 0.002, 'f', 0.1, 0.17, { stone: true });
    g.pop();
  }
  const y3 = y2 + 0.04 + h2;
  g.stage(ST.upper).mat('wood', OAK).cyl(cx, y3, cz, a3 / C8 + 0.05, a2 / C8 + 0.01, 0.045, { seg: 8, ry: P8 }); // jetty ring

  // top storey: plaster in an oak frame
  g.stage(ST.frame);
  const y3b = y3 + 0.045, fw3 = 2 * a3 * T8, R3 = a3 / C8;
  g.mat('plaster', PL).cyl(cx, y3b, cz, R3, R3, h3, { seg: 8, ry: P8 });
  for (let i = 0; i < 8; i++) {
    g.push({ x: cx, y: y3b, z: cz, ry: i * 2 * P8 });
    g.mat('wood', OAK);
    g.box(0, 0, a3 + 0.004, fw3 + 0.02, B * 0.8, 0.03, { grain: 0 });
    g.box(0, h3 - B * 0.8, a3 + 0.004, fw3 + 0.02, B * 0.8, 0.03, { grain: 0 });
    if (i === 1 || i === 7 || i === 3) windowAt(g, 0, 0.15, a3 + 0.006, 'f', 0.11, 0.15, { shutters: false });
    else {
      const s = i % 2 ? 1 : -1;
      g.beam(V(s * (fw3 / 2 - 0.035), B * 0.8, a3 + 0.006), V(-s * (fw3 / 2 - 0.035), h3 - B * 0.8, a3 + 0.006), B * 0.6, 0.024);
    }
    g.pop();
    const a = (i + 0.5) * 2 * P8;
    g.push({ x: cx + Math.sin(a) * R3, y: y3b, z: cz + Math.cos(a) * R3, ry: a });
    g.mat('wood', OAK).box(0, 0, -0.012, B * 1.1, h3 - 0.004, B * 1.1, { grain: 1 }); // (a hair short of the plaster's top: see timberBox)
    g.pop();
  }

  // the cap: a painted drum under a shingled cone
  const y4 = y3b + h3, coneH = 0.56;
  g.mat('wood', OAK).cyl(cx, y4, cz, 0.53, 0.5, 0.03, { seg: 16 });
  g.mat('paint', RED).cyl(cx, y4 + 0.03, cz, 0.5, 0.5, 0.07, { seg: 16 });
  g.stage(ST.roof);
  coneRoof(g, cx, y4 + 0.1, cz, 0.57, coneH, 'shingle', '#8a5c42', 7);
  g.mat('iron', IRON).cyl(cx, y4 + 0.1 + coneH - 0.03, cz, 0.012, 0.03, 0.09, { seg: 6 });
  g.mat('iron', '#d8bc58').sphere(cx, y4 + 0.1 + coneH + 0.075, cz, 0.024, { seg: 8, rings: 5 });
  // windshaft, coming out through a boarded breast at the front of the cap
  const yh = y4 + 0.27, zs = 0.46;
  g.stage(ST.fit).mat('planks', shade(GREY, 0.8)).box(cx, yh - 0.12, cz + 0.4, 0.24, 0.22, 0.2, { grain: 1 });
  g.mat('wood', OAK);
  for (const s of [-1, 1]) g.beam(V(cx + s * 0.16, yh - 0.08, cz + 0.42), V(cx, yh + 0.14, cz + 0.42), 0.03, 0.2);
  g.rod(V(cx, yh, cz), V(cx, yh, zs), 0.034, 0.03, { seg: 8 });

  // sails: a separate part, so the game can turn them
  const g2 = new Geo(62), R = 0.68;
  g2.mat('wood', OAK).cyl(0, 0, 0, 0.058, 0.058, 0.1, { y: 0, rx: HP, seg: 10 });
  g2.mat('iron', IRON).cyl(0, 0, 0, 0.03, 0.03, 0.03, { y: 0, z: 0.06, rx: HP, seg: 8 });
  for (let k = 0; k < 4; k++) {
    g2.push({ rz: k * HP + 0.5 });
    g2.mat('wood', '#96785a').box(0, 0, 0, 0.034, R, 0.028, { grain: 1 }); // the stock
    g2.push({ ry: -0.16 }); // a little weather, so the sails bite the wind
    g2.mat('wood', '#a88c68');
    for (let j = 0; j < 7; j++) g2.box(0.1, 0.18 + (j * (R - 0.2)) / 6, 0, 0.22, 0.011, 0.012, { grain: 0 });
    g2.box(0.205, 0.17, 0, 0.012, R - 0.17, 0.012, { grain: 1 });
    g2.box(0.105, 0.17, 0, 0.01, R - 0.17, 0.01, { grain: 1 });
    g2.mat('planks', GREY).box(-0.045, 0.17, 0, 0.06, R - 0.17, 0.008, { grain: 1 }); // leading board
    g2.mat('fabric', k % 2 ? '#f0e8d4' : '#e9dfc6').box(0.102, 0.18, 0.01, 0.2, R - 0.2, 0.004);
    g2.pop().pop();
  }

  // yard: a millstone, sacks of flour, a loaded cart
  g.stage(ST.fit);
  g.push({ x: cx, y: 0, z: cz, ry: -2 * P8 });
  g.mat('rock', '#cbc6b8').cyl(0, 0, 0, 0.15, 0.15, 0.046, { x: 0, y: 0.152, z: a1 + 0.085, rx: HP - 0.24, seg: 14 });
  g.mat('wood', '#2a221a').cyl(0, 0, 0, 0.03, 0.03, 0.05, { x: 0, y: 0.152, z: a1 + 0.085, rx: HP - 0.24, seg: 8 });
  g.pop();
  sack(g, 0.8, 0, 0.42, { tint: '#d8cfb4', ry: 0.4 }); sack(g, 0.9, 0, 0.28, { tint: '#cfc5a8', ry: 1.6 });
  sack(g, 0.78, 0, 0.62, { tint: '#d8cfb4', lying: true, ry: 0.9 });
  barrel(g, -0.56, 0, -0.02); barrel(g, -0.62, 0, 0.2, { s: 0.85, tint: '#8f7352' });
  cart(g, -0.3, 0, 0.78, { ry: -HP - 0.1, load: 'sacks' });
  return {
    parts: g.build({ grime: 0.25 }), height: y4 + 0.1 + coneH, smoke: null,
    spin: [{ parts: g2.build(), at: [cx, yh, zs], axis: 'z', speed: 0.7 }],
  };
}

// ----------------------------------------------------------------- bakery ----

export function bakery() {
  const g = new Geo(63);
  const cx = 0.12, cz = -0.25, w = 1.3, d = 1.0, ph = 0.16, wh = 0.56, front = cz + d / 2;
  const RED = '#b8452e', PL = '#f4dfa6', fz = front + 0.014;
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w + 0.1, ph, d + 0.1, { size: 1.05, quoins: false });
  // two worn steps up to the door
  g.mat('rock', STONES[1]).box(0.5, 0, fz + 0.15, 0.5, 0.115, 0.26);
  g.mat('rock', STONES[4]).box(0.5, 0, fz + 0.33, 0.6, 0.055, 0.14);
  g.stage(ST.walls);
  timberBox(g, cx, ph, cz, w, wh, d, { plaster: PL, studs: 0.33 });
  door(g, 0.5, ph, fz, 'f', 0.26, 0.47, { paint: RED, frame: 'timber', arch: 0.06, lantern: 'r' });
  windowAt(g, cx + w / 2 + 0.014, ph + 0.2, cz - 0.08, 'r', 0.19, 0.2, { shutter: RED, flowers: ['#f6c832', '#fbf6ea', '#e2523a'] });
  windowAt(g, cx - 0.2, ph + 0.2, cz - d / 2 - 0.014, 'b', 0.18, 0.18, { shutter: RED });

  // the serving hatch: a lit opening, a shelf of loaves, the shutter propped up as a canopy
  g.stage(ST.fit).push({ x: -0.14, y: ph + 0.2, z: fz });
  g.mat('wood', '#2a2018').box(0, 0, -0.004, 0.4, 0.24, 0.012);
  g.mat('glass', '#ffffff').box(0, 0.02, 0.003, 0.36, 0.2, 0.006);
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * 0.215, -0.02, 0.012, 0.035, 0.29, 0.05, { grain: 1 });
  g.box(0, 0.24, 0.012, 0.47, 0.035, 0.05, { grain: 0 });
  g.mat('planks', '#b89a6c').box(0, -0.03, 0.085, 0.5, 0.022, 0.17, { grain: 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.beam(V(sx * 0.2, -0.14, 0.01), V(sx * 0.2, -0.03, 0.14), 0.024, 0.024);
  const crust = ['#c98a44', '#d89a50', '#b87a3a', '#e0aa62'];
  for (let i = 0; i < 5; i++) g.mat('leather', crust[i % 4]).sphere(-0.18 + i * 0.09, 0.012, 0.09 + (i % 2) * 0.03, 0.034, { sx: 1.25, sy: 0.72, seg: 8, rings: 5 });
  for (let i = 0; i < 3; i++) g.mat('leather', crust[(i + 1) % 4]).cyl(0, 0, 0, 0.016, 0.016, 0.15, { x: -0.12 + i * 0.12, y: 0.012, z: 0.14, rz: HP, ry: 0.3, seg: 6 }); // long loaves
  g.mat('paint', RED).box(0, 0.25 - 0.034 - 0.007, 0.104, 0.44, 0.014, 0.2, { rx: 0.35, grain: 0 });
  g.mat('wood', '#a88c66');
  for (const sx of [-1, 1]) g.rod(V(sx * 0.2, -0.008, 0.16), V(sx * 0.2, 0.18, 0.196), 0.006);
  g.pop();

  gableRoof(g, cx, ph + wh, cz, w, d, 0.6, { key: 'roofTile', gable: 'plaster', gableTint: PL, gableFrame: true, over: 0.08, overG: 0.07 });

  // the bread oven: a rubble plinth, a stone dome, and a fat stack behind it
  const ox = -0.75, oz = -0.17, oh = 0.34;
  g.stage(ST.walls);
  stoneWall(g, ox, 0, oz, 0.44, oh, 0.62, { size: 0.8 });
  g.mat('rock', DRESSED).box(ox, oh, oz, 0.47, 0.025, 0.65);
  g.stage(ST.upper).mat('rock', '#bdb39c').sphere(ox, oh + 0.02, oz - 0.03, 0.225, { t0: 0, t1: HP, seg: 12, rings: 6 });
  for (const [phi, n] of [[0.28, 5], [0.72, 9], [1.14, 11]])
    for (let i = 0; i < n; i++) {
      const az = (i / n) * TAU + phi;
      if (phi > 0.6 && Math.abs(Math.atan2(Math.sin(az), Math.cos(az))) < 0.55) continue; // leave the mouth clear
      g.push({ x: ox, y: oh + 0.02, z: oz - 0.03 }).push({ ry: az }).push({ rx: phi });
      g.mat('rock', STONES[(i * 3 + n) % STONES.length]).box(0, 0.2 + g.rng() * 0.012, 0, 0.085, 0.04, 0.07, { ry: g.rng() });
      g.pop().pop().pop();
    }
  // mouth: a dressed surround with embers glowing inside
  g.mat('rock', DRESSED).box(ox, oh + 0.02, oz + 0.215, 0.27, 0.21, 0.1);
  g.mat('rock', '#e6dfcc').box(ox, oh + 0.21, oz + 0.225, 0.31, 0.04, 0.1);
  g.stage(ST.fit).mat('wood', '#17110d').box(ox, oh + 0.035, oz + 0.266, 0.17, 0.14, 0.006);
  g.mat('glow', '#a84a18').box(ox, oh + 0.035, oz + 0.27, 0.13, 0.05, 0.005);
  chimney(g, ox, 0, -0.63, 0.3, 1.62);

  // the sign of the trade: a golden pretzel
  hangSign(g, cx + w / 2 + 0.014, ph + wh - 0.04, cz + d / 2 - 0.16, 'r', 0.2, () => {
    g.mat('leather', '#cc8a2e').torus(0, -0.068, 0, 0.058, 0.014, { ry: HP, seg: 14 });
    for (const s of [-1, 1]) {
      g.torus(0, -0.05, s * 0.022, 0.025, 0.011, { ry: HP, seg: 9 });
      g.rod(V(0.004, -0.085, s * 0.004), V(0.004, -0.125, -s * 0.04), 0.011, 0.012, { seg: 6 });
    }
  });

  // yard: flour, firewood for the oven, a peel, a basket of bread
  g.stage(ST.fit);
  sack(g, 0.08, 0, fz + 0.12, { tint: '#e6ddc8', ry: 0.5 }); sack(g, -0.04, 0, fz + 0.19, { tint: '#dcd2ba', ry: 1.9 });
  sack(g, 0.05, 0, fz + 0.34, { tint: '#e6ddc8', lying: true, ry: 0.4 });
  firewood(g, ox, 0.01, 0.36, 0.36, 0.2);
  g.mat('wood', '#b39c78').rod(V(-0.46, 0, 0.42), V(-0.5, 0.74, fz + 0.03), 0.008);
  g.mat('wood', '#c4ac84').box(-0.5, 0.73, fz + 0.03, 0.11, 0.15, 0.012, { grain: 1 });
  basket(g, -0.2, 0, 0.66, 0.085);
  for (let i = 0; i < 5; i++) g.mat('leather', crust[i % 4]).sphere(-0.2 + Math.cos(i * 1.3) * 0.035, 0.085 + (i === 4 ? 0.02 : 0), 0.66 + Math.sin(i * 1.3) * 0.035, 0.032, { sx: 1.2, sy: 0.75, seg: 7, rings: 5 });
  barrel(g, 0.87, 0, -0.56);
  return { parts: g.build({ grime: 0.25 }), height: ph + wh + 0.66, smoke: [ox, 1.78, -0.63] };
}

// --------------------------------------------------------------- pig farm ----

export function pigfarm() {
  const g = new Geo(64);
  const cx = -0.45, cz = -0.4, w = 1.9, d = 0.9, ph = 0.04, wh = 0.5, front = cz + d / 2;
  const ACC = '#d8a630';
  g.stage(ST.base).mat('rock', STONES[5]).box(cx, 0, cz, w + 0.1, ph, d + 0.1);
  // churned mud in the pens
  g.mat('plaster', '#5e4934').box(-0.92, 0, 0.48, 0.98, 0.012, 0.82);
  g.mat('plaster', '#5a4530').box(1.0, 0, 0.01, 0.82, 0.012, 1.76);
  for (const [mx, mz, mr] of [[-1.05, 0.55, 0.2], [-0.65, 0.35, 0.14], [0.9, 0.45, 0.22], [1.15, -0.25, 0.2], [0.85, -0.6, 0.16], [1.2, 0.7, 0.13]])
    g.mat('plaster', '#46352a').sphere(mx, 0.012, mz, mr, { sy: 0.06, sz: 0.75, seg: 9, rings: 4, ry: mx * 3 });

  // the sty: low rubble walls with pop-holes for the pigs
  g.stage(ST.walls);
  const lx = (wx) => wx - cx; // world x -> position along the front wall
  stoneWall(g, cx, ph, cz, w, wh, d, { holes: [
    { face: 'f', x0: lx(0) - 0.21, x1: lx(0) + 0.21, y0: 0, y1: 0.49 },
    { face: 'f', arch: true, cx: lx(-1.1), hs: 0.11, a: 0.095, b: 0.09 }, { face: 'f', arch: true, cx: lx(-0.72), hs: 0.11, a: 0.095, b: 0.09 },
    { face: 'f', x0: lx(0.3) - 0.07, x1: lx(0.3) + 0.07, y0: 0.2, y1: 0.42 },
    { face: 'r', arch: true, cx: 0, hs: 0.11, a: 0.095, b: 0.09 },
  ] });
  g.mat('wood', '#17120e');
  for (const wx of [-1.1, -0.72]) g.box(wx, ph, front + 0.001, 0.2, 0.2, 0.012);
  g.box(cx + w / 2 + 0.001, ph, cz, 0.012, 0.2, 0.2);
  door(g, 0, ph, front + 0.004, 'f', 0.3, 0.42, { paint: ACC, brace: true, frame: 'timber', lantern: 'r' });
  windowAt(g, 0.3, ph + 0.24, front + 0.002, 'f', 0.1, 0.14, { stone: true });
  gableRoof(g, cx, ph + wh, cz, w, d, 0.5, { key: 'thatch', gable: 'planks', gableTint: GREY, over: 0.08, overG: 0.08 });
  // loft hatch in the gable that faces the camera
  g.push({ x: cx + w / 2, y: ph + wh, z: cz });
  door(g, 0.012, 0.05, 0, 'r', 0.17, 0.2, { paint: ACC, frame: 'none', steps: false });
  g.pop();

  // pens: wattle hurdles and a plank gate
  g.stage(ST.fit);
  const H = { h: 0.2 };
  fence(g, V(-1.42, 0, 0.11), V(-1.42, 0, 0.9), H); fence(g, V(-1.42, 0, 0.9), V(-0.42, 0, 0.9), H); fence(g, V(-0.42, 0, 0.9), V(-0.42, 0, 0.11), H);
  fence(g, V(0.58, 0, 0.11), V(0.58, 0, 0.4), H); fence(g, V(0.58, 0, 0.74), V(0.58, 0, 0.9), H);
  fence(g, V(0.58, 0, 0.9), V(1.42, 0, 0.9), H); fence(g, V(1.42, 0, 0.9), V(1.42, 0, -0.88), H); fence(g, V(1.42, 0, -0.88), V(0.56, 0, -0.88), H);
  g.mat('wood', OAK);
  for (const gz of [0.41, 0.73]) g.rod(V(0.58, 0, gz), V(0.58, 0.27, gz), 0.016, 0.013, { seg: 6 });
  g.mat('planks', GREY);
  for (const gy of [0.05, 0.13, 0.21]) g.box(0.585, gy, 0.57, 0.012, 0.035, 0.3, { grain: 2 });
  g.beam(V(0.592, 0.05, 0.43), V(0.592, 0.24, 0.71), 0.012, 0.03);

  // the herd
  pig(g, 0.95, 0.5, 0.7); pig(g, 1.18, -0.12, -2.3, { tint: '#e2a094' }); pig(g, 0.86, -0.52, 2.6, { spots: true });
  pig(g, 1.2, 0.66, 2.0, { s: 0.6 }); pig(g, 1.05, 0.72, 2.5, { s: 0.55, tint: '#f0b4aa' });
  pig(g, -1.06, 0.52, 1.25, { spots: true }); pig(g, -0.7, 0.4, -0.7, { s: 0.62 });
  trough(g, 1.24, 0, 0.22, { ry: HP });
  trough(g, -0.9, 0, 0.78);
  for (const [sx, sz, sr] of [[-1.12, 0.24, 0.13], [-0.74, 0.22, 0.11], [0.74, -0.4, 0.14], [0.8, 0.2, 0.1]])
    g.mat('thatch', '#d9c88e').sphere(sx, 0.012, sz, sr, { sy: 0.22, seg: 8, rings: 4 }); // straw bedding spilling out
  // by the door: feed, a bucket, a fork
  sack(g, 0.4, 0, 0.2, { ry: 0.6 }); bucket(g, 0.36, 0, 0.38);
  haystack(g, -0.2, 0, 0.6, { s: 0.52 });
  g.mat('wood', '#b39c78').rod(V(-0.3, 0, 0.17), V(-0.3, 0.46, 0.085), 0.007);
  for (const k of [-1, 0, 1]) g.mat('iron', '#8a8d92').rod(V(-0.3 + k * 0.018, 0.46, 0.085), V(-0.3 + k * 0.02, 0.56, 0.08), 0.003);
  return { parts: g.build({ grime: 0.25 }), height: ph + wh + 0.62, smoke: null };
}

// ---------------------------------------------------------------- butcher ----

export function butcher() {
  const g = new Geo(65);
  const cx = 0.1, cz = -0.28, w = 1.36, d = 1.0, ph = 0.05, wh = 0.64, front = cz + d / 2;
  const RED = '#b02e26', WHITE = '#f2ece0';
  const dx = 0.45, hx = -0.2; // door and counter, world x
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w + 0.1, ph + 0.03, d + 0.1, { size: 1.4, quoins: false });
  g.stage(ST.walls);
  stoneWall(g, cx, ph, cz, w, wh, d, { holes: [
    { face: 'f', x0: dx - cx - 0.19, x1: dx - cx + 0.19, y0: 0, y1: 0.58 },
    { face: 'f', x0: hx - cx - 0.27, x1: hx - cx + 0.27, y0: 0.2, y1: 0.56 },
    { face: 'r', x0: -0.3 - 0.085, x1: -0.3 + 0.085, y0: 0.18, y1: 0.42 }, // local x runs towards the back on this face
  ] });
  door(g, dx, ph, front + 0.004, 'f', 0.26, 0.5, { paint: RED, frame: 'timber', lantern: 'r' });
  windowAt(g, cx + w / 2 + 0.002, ph + 0.2, cz + 0.3, 'r', 0.13, 0.19, { stone: true });

  // the counter: a stone slab set in the wall, the shop lit behind it
  g.stage(ST.fit).push({ x: hx, y: ph + 0.25, z: front + 0.004 });
  g.mat('wood', '#241a14').box(0, 0, -0.004, 0.5, 0.29, 0.012);
  g.mat('glass', '#ffffff').box(0, 0.03, 0.003, 0.44, 0.24, 0.006);
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * 0.255, -0.02, 0.014, 0.04, 0.33, 0.06, { grain: 1 });
  g.box(0, 0.29, 0.014, 0.56, 0.04, 0.06, { grain: 0 });
  g.mat('rock', DRESSED).box(0, -0.045, 0.06, 0.6, 0.045, 0.17);
  // on the slab: a ham, a coil of sausage, a block and knife
  g.mat('leather', '#b4604c').sphere(-0.17, 0.04, 0.08, 0.048, { sx: 1.5, sy: 0.75, seg: 8, rings: 5 });
  g.mat('leather', '#ecdcc4').cyl(0, 0, 0, 0.011, 0.014, 0.05, { x: -0.255, y: 0.045, z: 0.08, rz: HP, seg: 6 });
  for (const r of [0.045, 0.026]) g.mat('leather', '#a23a2c').torus(0.02, 0.012, 0.085, r, 0.011, { rx: HP, seg: 10 });
  g.mat('wood', '#c4a878').box(0.19, 0, 0.08, 0.12, 0.02, 0.09, { grain: 0 });
  g.mat('iron', '#b0b4b8').box(0.2, 0.02, 0.08, 0.07, 0.004, 0.035, { ry: 0.4 });
  g.pop();
  awning(g, hx, ph + 0.62, front + 0.03, 'f', 0.62, 0.36, { drop: 0.14, color: WHITE, stripe: RED });

  // roof with its gable to the street, so the eaves run down each side
  const yr = ph + wh, rise = 0.62;
  gableRoof(g, cx, yr, cz, d, w, rise, { key: 'shingle', tint: '#9a6a4c', ry: HP, gable: 'plaster', gableTint: '#f4ecd8', gableFrame: true, over: 0.08, overG: 0.07 });
  // painted board on the gable: a red pig on white
  g.stage(ST.fit).push({ x: cx, y: yr + 0.1, z: front + 0.034 });
  g.mat('wood', OAK).box(0, -0.012, 0, 0.44, 0.2, 0.016);
  g.mat('paint', WHITE).box(0, 0, 0.008, 0.4, 0.176, 0.012, { grain: 0 });
  g.mat('paint', RED).sphere(0, 0.09, 0.016, 0.085, { sx: 1.25, sy: 0.6, sz: 0.1, seg: 10, rings: 6 });
  g.sphere(0.11, 0.1, 0.016, 0.04, { sy: 0.85, sz: 0.2, seg: 8, rings: 5 });
  g.box(0.158, 0.085, 0.016, 0.026, 0.026, 0.008);
  for (const lx of [-0.06, -0.025, 0.035, 0.07]) g.box(lx, 0.022, 0.016, 0.02, 0.04, 0.008);
  g.pop();
  chimney(g, cx - 0.4, yr + 0.16, cz - 0.3, 0.2, 0.74);

  // under the right-hand eave: hams and sausages hung out to cure
  const rx = cx + w / 2 + 0.085, ry = yr - 0.09;
  g.stage(ST.fit).mat('wood', '#a88c66').rod(V(rx, ry, cz - 0.44), V(rx, ry, cz + 0.44), 0.01, 0.01, { seg: 6 });
  g.mat('iron', IRON);
  for (const bz of [-0.42, 0, 0.42]) { g.box(rx - 0.045, ry - 0.006, cz + bz, 0.1, 0.012, 0.012); g.beam(V(rx - 0.09, ry - 0.09, cz + bz), V(rx - 0.01, ry - 0.004, cz + bz), 0.008, 0.008); }
  for (const [hz, s] of [[-0.34, 1], [-0.19, 0.85], [-0.05, 1.05]]) {
    g.mat('rope', '#8a7a5c').rod(V(rx, ry, cz + hz), V(rx, ry - 0.05, cz + hz), 0.003);
    g.mat('leather', s > 0.9 ? '#b4604c' : '#a85442').sphere(rx, ry - 0.05 - 0.075 * s, cz + hz, 0.047 * s, { sx: 0.8, sy: 1.55, seg: 8, rings: 6 });
    g.mat('leather', '#ecdcc4').cyl(rx, ry - 0.066, cz + hz, 0.008, 0.011, 0.03, { seg: 6 });
  }
  for (const z0 of [0.08, 0.23]) {
    for (let i = 0; i <= 7; i++) {
      const t = i / 7, a = Math.cos(t * Math.PI) * 0.9;
      g.mat('leather', i % 2 ? '#a23a2c' : '#8f3024').sphere(rx, ry - 0.012 - 0.1 * Math.sin(t * Math.PI), cz + z0 + t * 0.12, 0.0135, { sy: 1.7, rx: a, seg: 6, rings: 4 });
    }
  }

  // yard: the block and cleaver, salt barrels
  g.push({ x: 0.82, y: 0, z: 0.68 });
  g.mat('bark').cyl(0, 0, 0, 0.085, 0.095, 0.17, { seg: 12 });
  g.mat('wood', '#d2bd94').cyl(0, 0.168, 0, 0.082, 0.082, 0.006, { seg: 12 });
  g.mat('iron', '#b0b4b8').box(0, 0.16, 0, 0.085, 0.07, 0.006, { ry: 0.5, rz: 0.12 });
  g.mat('wood', '#6a4a30').rod(V(0.035, 0.225, -0.02), V(0.11, 0.25, -0.06), 0.009, 0.009, { seg: 6 });
  g.pop();
  barrel(g, -0.78, 0, 0.36); barrel(g, -0.84, 0, 0.58, { s: 0.88 });
  crate(g, 0.86, 0, 0.36, { ry: 0.2 });
  bucket(g, 0.1, 0, 0.5);
  return { parts: g.build({ grime: 0.25 }), height: yr + rise + 0.05, smoke: [cx - 0.4, yr + 1.06, cz - 0.3] };
}

// --------------------------------------------------------------- vineyard ----

function vineRow(g, x, z0, z1, n) {
  // posts and two wires
  for (const z of [z0, (z0 + z1) / 2, z1]) g.mat('bark').rod(V(x, 0, z), V(x + (g.rng() - 0.5) * 0.02, 0.4, z), 0.016, 0.012, { seg: 6 });
  g.mat('rope', '#6a5e48');
  for (const y of [0.2, 0.34]) g.rod(V(x, y, z0), V(x, y, z1), 0.003, 0.003, { seg: 4 });
  const green = ['#35661f', '#3f7426', '#2b561a', '#4a7c2a'], grape = ['#5a2a6a', '#6a3080', '#4a2458'];
  for (let k = 0; k < n; k++) {
    const z = z0 + 0.1 + ((z1 - z0 - 0.2) * k) / (n - 1);
    g.mat('bark', '#7a644c').rod(V(x, 0, z), V(x + (g.rng() - 0.5) * 0.03, 0.22, z + (g.rng() - 0.5) * 0.04), 0.013, 0.008, { seg: 5 });
    for (let i = 0; i < 5; i++)
      g.mat('leather', green[Math.floor(g.rng() * 4)]).blob(x + (g.rng() - 0.5) * 0.05, 0.2 + g.rng() * 0.2, z + (g.rng() - 0.5) * 0.24, 0.05 + g.rng() * 0.022, { detail: 0, sx: 0.62, ry: g.rng() * 3 });
    for (let i = 0; i < 2; i++) {
      const bx = x + (i ? 1 : -1) * (0.03 + g.rng() * 0.012), by = 0.15 + g.rng() * 0.06, bz = z + (g.rng() - 0.5) * 0.18;
      g.mat('leather', grape[Math.floor(g.rng() * 3)]).sphere(bx, by, bz, 0.02, { sy: 1.5, seg: 5, rings: 4 });
      g.blob(bx + 0.006, by + 0.022, bz + 0.012, 0.014, { detail: 0 });
      g.blob(bx - 0.004, by + 0.02, bz - 0.014, 0.013, { detail: 0 });
    }
  }
}

export function vineyard() {
  const g = new Geo(66);
  const cx = 0, cz = -0.5, w = 1.0, d = 0.8, ph = 0.05, wh = 0.56, front = cz + d / 2;
  const PLUM = '#6e2c5c';
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w + 0.1, ph + 0.03, d + 0.1, { size: 1.3, quoins: false });
  // the press-house: rubble walls, a wide arched door down to the cellar
  g.stage(ST.walls);
  stoneWall(g, cx, ph, cz, w, wh, d, { holes: [
    { face: 'f', arch: true, cx: 0, hs: 0.3, a: 0.19 + 0.085, b: 0.14 + 0.085 },
    { face: 'r', x0: -0.08, x1: 0.08, y0: 0.2, y1: 0.46 }, { face: 'l', x0: -0.08, x1: 0.08, y0: 0.2, y1: 0.46 },
  ] });
  door(g, 0, ph, front + 0.004, 'f', 0.38, 0.44, { double: true, paint: PLUM, arch: 0.14, frame: 'stone', lantern: 'r' });
  windowAt(g, cx + w / 2 + 0.002, ph + 0.24, cz, 'r', 0.12, 0.18, { stone: true });
  windowAt(g, cx - w / 2 - 0.002, ph + 0.24, cz, 'l', 0.12, 0.18, { stone: true });
  gableRoof(g, cx, ph + wh, cz, w, d, 0.48, { key: 'roofTile', gable: 'stone', over: 0.08, overG: 0.07 });
  // a bunch of grapes carved over the door, and a vine up the corner
  g.stage(ST.fit);
  for (const [bx, by] of [[-0.03, 0], [0, 0], [0.03, 0], [-0.015, -0.028], [0.015, -0.028], [0, -0.056]])
    g.mat('paint', PLUM).sphere(bx, ph + wh - 0.05 + by, front + 0.04, 0.017, { seg: 6, rings: 4 });
  g.mat('leather', '#4a8a2c').box(0.012, ph + wh - 0.04, front + 0.04, 0.04, 0.03, 0.008, { rz: 0.5 });
  ivy(g, cx + w / 2 + 0.02, ph, cz + 0.22, 'r', 0.36, 0.52);

  // the vines: three trellised rows either side of the path
  for (const x of [-1.36, -1.06, -0.76, 0.76, 1.06, 1.36]) vineRow(g, x, -0.88, 0.9, 7);

  // the vintage: casks on a stillage, a treading vat, a basket of grapes
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(-0.38 + sx * 0.06, 0, 0.53, 0.035, 0.03, 0.66, { grain: 2 });
  barrel(g, -0.38, 0.125, 0.23, { rx: HP, tint: '#8f7352' }); barrel(g, -0.38, 0.125, 0.55, { rx: HP, tint: '#9c8669' });
  barrel(g, 0.44, 0, 0.04, { tint: '#8f7352' });
  g.mat('planks', '#a08462').lathe(0.38, 0, 0.5, [[0.15, 0], [0.17, 0.19]], { seg: 14, uvRep: [3, 0.5] });
  g.mat('wood', '#8f7a5f').cyl(0.38, 0, 0.5, 0.15, 0.15, 0.01, { seg: 14 });
  g.mat('iron', '#47494d');
  for (const [yy, r] of [[0.04, 0.156], [0.14, 0.167]]) g.cyl(0.38, yy, 0.5, r + 0.003, r + 0.003, 0.014, { seg: 14, open: true });
  g.mat('leather', '#5a2a6a').sphere(0.38, 0.13, 0.5, 0.15, { sy: 0.35, seg: 10, rings: 5 });
  for (let i = 0; i < 7; i++) g.mat('leather', i % 2 ? '#6a3080' : '#4a2458').blob(0.38 + Math.cos(i * 0.9) * 0.08, 0.17 + (i % 3) * 0.008, 0.5 + Math.sin(i * 0.9) * 0.08, 0.026, { detail: 0 });
  basket(g, 0.3, 0, 0.82, 0.075);
  for (let i = 0; i < 6; i++) g.mat('leather', i % 2 ? '#6a3080' : '#5a2a6a').blob(0.3 + Math.cos(i * 1.05) * 0.035, 0.07 + (i === 5 ? 0.02 : 0), 0.82 + Math.sin(i * 1.05) * 0.035, 0.024, { detail: 0 });
  bucket(g, -0.36, 0, 0.92);
  return { parts: g.build({ grime: 0.25 }), height: ph + wh + 0.53, smoke: null };
}

// ----------------------------------------------------------- fisher's hut ----

function fish(g, x, y, z, s = 1) {
  // hung by the tail
  g.mat('iron', '#c4ccd0').sphere(x, y - 0.055 * s, z, 0.03 * s, { sx: 0.38, sy: 1.8, sz: 0.85, seg: 7, rings: 5 });
  g.mat('iron', '#9aa4aa').box(x, y - 0.012 * s, z, 0.006, 0.022 * s, 0.03 * s);
}

export function fishery() {
  const g = new Geo(67);
  const cx = 0.2, cz = -0.38, w = 1.08, d = 0.8, dk = 0.15, wh = 0.56, front = cz + d / 2;
  const BLUEP = '#3a78b4', SILVER = '#a8a08e', dx = 0.47;
  // a board deck on short posts, each on a pad stone
  g.stage(ST.base);
  const x0 = cx - w / 2 - 0.06, x1 = cx + w / 2 + 0.06, z0 = cz - d / 2 - 0.04, z1 = 0.42;
  for (const px of [x0 + 0.05, (x0 + x1) / 2, x1 - 0.05])
    for (const pz of [z0 + 0.05, (z0 + z1) / 2, z1 - 0.05]) {
      g.mat('rock', STONES[(Math.round(px * 7 + pz * 5) + 20) % STONES.length]).box(px, 0, pz, 0.16, 0.05, 0.16, { ry: px + pz });
      g.mat('wood', OAK).rod(V(px, 0.04, pz), V(px, dk - 0.03, pz), 0.032, 0.03, { seg: 7 });
    }
  g.mat('wood', OAK);
  for (const pz of [z0 + 0.05, (z0 + z1) / 2, z1 - 0.05]) g.box((x0 + x1) / 2, dk - 0.065, pz, x1 - x0, 0.045, 0.05, { grain: 0 });
  const nb = Math.round((z1 - z0) / 0.088), bw = (z1 - z0) / nb;
  for (let i = 0; i < nb; i++)
    g.mat('planks', shade(SILVER, 0.82 + g.rng() * 0.3)).box((x0 + x1) / 2 + (g.rng() - 0.5) * 0.02, dk - 0.02, z0 + bw * (i + 0.5), x1 - x0 + g.rng() * 0.03, 0.02, bw - 0.006, { grain: 0 });
  // plank steps down from the deck
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.beam(V(dx + sx * 0.17, dk - 0.03, z1), V(dx + sx * 0.17, 0.0, z1 + 0.2), 0.022, 0.05);
  g.mat('planks', SILVER).box(dx, 0.075, z1 + 0.06, 0.36, 0.018, 0.09, { grain: 0 });
  g.box(dx, 0.022, z1 + 0.15, 0.36, 0.018, 0.09, { grain: 0 });

  // the hut: weathered boards, blue paintwork
  g.stage(ST.walls);
  plankBox(g, cx, dk, cz, w, wh, d, { tint: SILVER });
  door(g, dx, dk, front + 0.03, 'f', 0.25, 0.46, { paint: BLUEP, brace: true, frame: 'timber', steps: false, lantern: 'l' });
  windowAt(g, 0, dk + 0.22, front + 0.022, 'f', 0.16, 0.18, { shutter: BLUEP });
  windowAt(g, cx + w / 2 + 0.022, dk + 0.22, cz - 0.14, 'r', 0.17, 0.18, { shutter: BLUEP, flowers: ['#fbf6ea', '#f6c832', '#6aa8e0'] });
  gableRoof(g, cx, dk + wh, cz, w, d, 0.5, { key: 'shingle', tint: '#8f7a66', moss: 0.22, gable: 'planks', gableTint: SILVER, over: 0.08, overG: 0.08 });
  // smoke-house stack up the left gable
  const chx = cx - w / 2 - 0.1;
  g.stage(ST.walls);
  stoneWall(g, chx, 0, cz, 0.22, 0.78, 0.3, { size: 0.8, quoins: false });
  chimney(g, chx + 0.01, 0.78, cz, 0.18, 0.72);

  // nets hung out to dry along the left side
  g.stage(ST.fit);
  const nx = -0.86, nz0 = -0.72, nz1 = 0.24, nh = 0.72;
  g.mat('wood', '#a88c66');
  for (const pz of [nz0, nz1]) g.rod(V(nx, 0, pz), V(nx + 0.01, nh + 0.06, pz), 0.016, 0.012, { seg: 6 });
  const topY = (t) => nh - 0.09 * Math.sin(t * Math.PI), nv = 11, lean = 0.07;
  g.mat('rope', '#8a8468');
  for (let i = 0; i < nv; i++) {
    const t = i / (nv - 1), z = nz0 + (nz1 - nz0) * t;
    g.rod(V(nx, topY(t), z), V(nx + lean, 0.1 + 0.03 * Math.sin(t * 9), z), 0.003, 0.003, { seg: 4 });
    if (i < nv - 1) {
      const t2 = (i + 1) / (nv - 1), zb = nz0 + (nz1 - nz0) * t2;
      for (let k = 0; k <= 5; k++) {
        const f = k / 5.6;
        g.rod(V(nx + lean * f, topY(t) + (0.1 - topY(t)) * f, z), V(nx + lean * f, topY(t2) + (0.1 - topY(t2)) * f, zb), 0.003, 0.003, { seg: 4 });
      }
    }
    if (i % 2 === 0) g.mat('leather', '#b4623a').sphere(nx, topY(t) + 0.004, z, 0.016, { seg: 6, rings: 4 }), g.mat('rope', '#8a8468');
  }
  g.mat('rope', '#7a7458').sphere(-0.64, 0.03, 0.12, 0.12, { sy: 0.42, seg: 9, rings: 5 }); // a net heaped on the ground
  g.mat('leather', '#b4623a');
  for (const [fx, fz] of [[-0.6, 0.08], [-0.7, 0.16], [-0.62, 0.2]]) g.sphere(fx, 0.078, fz, 0.016, { seg: 6, rings: 4 });

  // the drying rack down the right side
  const rkx = 0.9;
  g.mat('wood', '#a88c66');
  for (const pz of [-0.3, 0.38]) { g.rod(V(rkx, 0, pz), V(rkx, 0.66, pz), 0.016, 0.013, { seg: 6 }); g.beam(V(rkx, 0, pz - 0.12), V(rkx, 0.3, pz), 0.02, 0.02); }
  for (const ry of [0.62, 0.42]) g.rod(V(rkx, ry, -0.34), V(rkx, ry, 0.42), 0.009, 0.009, { seg: 6 });
  for (let i = 0; i < 7; i++) { fish(g, rkx, 0.615, -0.25 + i * 0.095, 0.9 + (i % 3) * 0.1); fish(g, rkx, 0.415, -0.21 + i * 0.09, 0.8 + ((i + 1) % 3) * 0.1); }

  // an upturned boat, oars against the wall
  g.push({ x: -0.38, y: 0, z: 0.7, ry: 1.36 });
  g.mat('planks', '#8a6e52').sphere(0, 0.015, 0, 1, { t0: 0, t1: HP, sx: 0.17, sy: 0.18, sz: 0.45, seg: 12, rings: 6 });
  g.mat('paint', BLUEP).sphere(0, 0.015, 0, 1, { t0: 1.22, t1: HP - 1.22, sx: 0.176, sy: 0.18, sz: 0.458, seg: 12, rings: 2 });
  g.mat('wood', OAK);
  const keel = [[-0.44, 0.045], [-0.3, 0.15], [-0.12, 0.196], [0.12, 0.196], [0.3, 0.15], [0.44, 0.045]];
  for (let i = 0; i < keel.length - 1; i++) g.beam(V(0, keel[i][1], keel[i][0]), V(0, keel[i + 1][1], keel[i + 1][0]), 0.02, 0.022);
  for (const kz of [-0.2, 0, 0.2]) g.box(0, 0, kz * 1.6, 0.3, 0.03, 0.035, { grain: 0 }); // chocks
  g.pop();
  for (const [ox, lean2] of [[-0.3, 0.015], [-0.23, -0.015]]) {
    g.mat('wood', '#b39c78').rod(V(ox, dk, front + 0.2), V(ox + lean2, 0.5, front + 0.05), 0.009, 0.008, { seg: 6 });
    g.mat('paint', BLUEP).box(ox + lean2, 0.48, front + 0.044, 0.055, 0.19, 0.01, { grain: 1 });
  }
  // on the deck: barrels of salt fish, a basket of the catch
  barrel(g, -0.06, dk, 0.28, { s: 0.9 }); barrel(g, 0.12, dk, 0.22, { s: 0.82, tint: '#8f7352' });
  basket(g, 0.74, dk, 0.24, 0.08);
  for (let i = 0; i < 5; i++) g.mat('iron', '#c4ccd0').sphere(0.74 + Math.cos(i * 1.3) * 0.02, dk + 0.075, 0.24 + Math.sin(i * 1.3) * 0.02, 0.028, { sx: 0.5, sy: 0.4, sz: 1.7, ry: i * 1.3, seg: 6, rings: 4 });
  crate(g, 0.8, 0, 0.64, { ry: 0.3, s: 0.9 });
  bucket(g, 0.2, 0, 0.66);
  return { parts: g.build({ grime: 0.25 }), height: dk + wh + 0.55, smoke: [chx + 0.01, 1.66, cz] };
}
