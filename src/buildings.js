// The settlement's buildings, each assembled from the shared kit (kit.js).

import * as THREE from 'three';
import { Geo, V, STAGES } from './geo.js';
import {
  B, BLUE, DRESSED, FACE, FRESH, GOLD, GREY, HP, IRON, MORTAR, OAK, SACK, ST, STONES, TAU, _c2, _col, awning, banner, barrel, bucket, buttress, cart, chimney, choppingBlock, crate, door, fence, firewood, flowerBox, gableRoof, haystack, ivy, ladder, leanRoof, logPile, logWalls, plankBox, plankStack, roofSlope, sack, shade, stoneBlocks, stoneFace, stoneWall, timberBox, trough, wheel, windowAt,
} from './kit.js';
import * as food from './bld/food.js';
import * as mining from './bld/mining.js';
import * as craft from './bld/craft.js';
import * as civic from './bld/civic.js';
import * as castle from './bld/castle.js';
import * as keeps from './bld/keep.js';
import * as palaces from './bld/palace.js';
import * as engines from './bld/engines.js';
import { dragonfarm } from './bld/dragonfarm.js';
import { shipyard, battery, quay } from './bld/harbour.js';

// -------------------------------------------------------------- buildings ----

function storehouse() {
  const g = new Geo(11);
  const cz = -0.14, gw = 2.3, gd = 1.86, gh = 0.72, ph = 0.07;
  const fw = 2.44, fd = 2.0, fh = 0.58, y1 = ph + gh, front = cz + gd / 2;
  const dw = 0.62, dh = 0.62, drise = 0.17;
  // footing of big rough blocks
  g.stage(ST.base);
  stoneWall(g, 0, 0, cz, gw + 0.12, ph + 0.05, gd + 0.12, { size: 1.5, quoins: false });
  // rubble-stone ground floor, pierced by the great arched doorway and two barred windows
  g.stage(ST.walls);
  stoneWall(g, 0, ph, cz, gw, gh, gd, { holes: [
    { face: 'f', arch: true, cx: 0, hs: dh - drise, a: dw / 2 + 0.085, b: drise + 0.085 },
    { face: 'f', x0: -0.9, x1: -0.66, y0: 0.22, y1: 0.535 }, { face: 'f', x0: 0.66, x1: 0.9, y0: 0.22, y1: 0.535 },
    { face: 'r', x0: -0.12, x1: 0.12, y0: 0.22, y1: 0.535 }, { face: 'l', x0: -0.12, x1: 0.12, y0: 0.22, y1: 0.535 },
  ] });
  for (const sx of [-1, 1]) buttress(g, sx * (gw / 2 - 0.13), 0, front + 0.02, 'f', 0.2, 0.56, 0.17);
  buttress(g, gw / 2 + 0.02, 0, cz - 0.5, 'r', 0.2, 0.5, 0.15);
  buttress(g, 0.3, 0, cz - gd / 2 - 0.02, 'b', 0.22, 0.52, 0.15);
  buttress(g, -0.6, 0, cz - gd / 2 - 0.02, 'b', 0.22, 0.52, 0.15);
  door(g, 0, ph, front + 0.004, 'f', dw, dh, { double: true, paint: '#2f6a4a', arch: drise, frame: 'stone', lantern: 'r' });
  for (const sx of [-1, 1]) windowAt(g, sx * 0.78, ph + 0.27, front + 0.002, 'f', 0.13, 0.21, { stone: true });
  windowAt(g, gw / 2 + 0.002, ph + 0.27, cz, 'r', 0.13, 0.21, { stone: true });
  windowAt(g, -gw / 2 - 0.002, ph + 0.27, cz, 'l', 0.13, 0.21, { stone: true });
  ivy(g, gw / 2 - 0.3, ph, front + 0.02, 'f', 0.5, 0.62);
  ivy(g, gw / 2 + 0.02, ph, cz + 0.55, 'r', 0.5, 0.5);
  // jettied timber upper floor on projecting joists
  g.stage(ST.upper).mat('wood', OAK);
  for (let i = 0; i <= 12; i++) g.box(-fw / 2 + 0.04 + (i * (fw - 0.08)) / 12, y1 - 0.045, cz, 0.045, 0.055, fd + 0.03, { grain: 2 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.beam(V(sx * (gw / 2 + 0.02), y1 - 0.2, cz + sz * (gd / 2 - 0.1)), V(sx * (fw / 2 - 0.01), y1 - 0.04, cz + sz * (gd / 2 - 0.1)), 0.05, 0.05); // corner brackets
  timberBox(g, 0, y1, cz, fw, fh, fd, { plaster: '#f6ecd2', studs: 0.36 });
  const f2 = cz + fd / 2 + 0.014;
  const sw = { shutter: '#b23a2c', flowers: ['#e23a34', '#f6c832', '#fbf6ea'] };
  for (const sx of [-1, 1]) windowAt(g, sx * 0.74, y1 + 0.2, f2, 'f', 0.2, 0.22, sw);
  windowAt(g, fw / 2 + 0.014, y1 + 0.2, cz + 0.1, 'r', 0.2, 0.22, sw);
  windowAt(g, -fw / 2 - 0.014, y1 + 0.2, cz - 0.2, 'l', 0.2, 0.22, sw);
  windowAt(g, 0.4, y1 + 0.2, cz - fd / 2 - 0.014, 'b', 0.2, 0.22, { shutter: '#b23a2c' });
  // loading door and hoist above the entrance
  door(g, 0, y1 + 0.03, f2, 'f', 0.3, 0.42, { paint: '#2f6a4a', frame: 'timber', steps: false });
  const yr = y1 + fh;
  gableRoof(g, 0, yr, cz, fw, fd, 1.02, { key: 'roofTile', gable: 'plaster', gableTint: '#f6ecd2', gableFrame: true, over: 0.08, overG: 0.07 });
  // hoist dormer
  g.stage(ST.frame).mat('wood', OAK);
  g.beam(V(0, yr + 0.3, cz + fd / 2 - 0.25), V(0, yr + 0.3, cz + fd / 2 + 0.36), 0.05, 0.06);
  g.beam(V(0, yr + 0.05, cz + fd / 2 + 0.01), V(0, yr + 0.3, cz + fd / 2 + 0.26), 0.035, 0.035);
  for (const sx of [-1, 1]) g.box(sx * 0.19, yr - 0.02, cz + fd / 2 - 0.1, 0.04, 0.36, 0.04, { grain: 1 });
  g.mat('plaster', '#f6ecd2').box(0, yr - 0.02, cz + fd / 2 - 0.14, 0.36, 0.34, 0.06);
  gableRoof(g, 0, yr + 0.32, cz + fd / 2 - 0.2, 0.62, 0.42, 0.2, { key: 'roofTile', ry: HP, over: 0.05, overG: 0.06, gable: 'planks', gableTint: OAK });
  g.stage(ST.fit).mat('rope', '#8a7a5c').rod(V(0, yr + 0.27, cz + fd / 2 + 0.33), V(0, y1 + 0.2, cz + fd / 2 + 0.33), 0.005);
  g.mat('iron', '#47494d').torus(0, y1 + 0.18, cz + fd / 2 + 0.33, 0.014, 0.004, { seg: 8 });
  g.mat('wood', OAK).cyl(0, 0, 0, 0.03, 0.03, 0.03, { x: 0, y: yr + 0.27, z: cz + fd / 2 + 0.33, rz: HP, seg: 8 });
  chimney(g, 0.72, yr + 0.3, cz - 0.3, 0.22, 0.95);
  banner(g, -fw / 2 - 0.06, yr + 0.9, cz, 0.72, { ry: 0.3 });
  // lean-to store on the left side
  const lx = -gw / 2 - 0.19;
  g.stage(ST.upper).mat('wood', OAK);
  for (const sz of [-0.55, 0.35]) { g.box(lx - 0.14, 0, cz + sz, 0.05, 0.5, 0.05, { grain: 1 }); g.beam(V(lx - 0.14, 0.5, cz + sz), V(-gw / 2, 0.68, cz + sz), 0.04, 0.04); g.beam(V(lx - 0.14, 0.3, cz + sz), V(lx + 0.02, 0.5, cz + sz), 0.03, 0.03); }
  g.box(lx - 0.14, 0.48, cz - 0.1, 0.045, 0.045, 0.98, { grain: 2 });
  leanRoof(g, -gw / 2 - 0.02, 0.74, cz - 0.1, 'l', 1.12, 0.46, 0.5, 'shingle', { tint: '#b0694a' });
  g.stage(ST.fit);
  barrel(g, lx - 0.02, 0, cz - 0.42); barrel(g, lx + 0.02, 0, cz - 0.2, { s: 0.92 }); barrel(g, lx - 0.04, 0, cz + 0.02);
  crate(g, lx, 0, cz + 0.26, { ry: 0.2 }); crate(g, lx + 0.02, 0.15, cz + 0.25, { ry: -0.15, s: 0.85 });
  // goods and a cart out front
  sack(g, -0.62, 0, front + 0.24, { ry: 0.4 }); sack(g, -0.5, 0, front + 0.3, { ry: 1.3 }); sack(g, -0.58, 0, front + 0.4, { lying: true, ry: 0.8 });
  barrel(g, 0.56, 0, front + 0.2); barrel(g, 0.74, 0, front + 0.26, { s: 0.9 });
  crate(g, 0.98, 0, front + 0.24, { ry: 0.3 });
  cart(g, 1.02, 0, front + 0.02 + 0.46, { ry: -1.2, load: 'sacks' });
  return { parts: g.build({ grime: 0.3 }), height: yr + 1.66, smoke: [0.72, yr + 1.38, cz - 0.3] };
}

function woodcutter() {
  const g = new Geo(21);
  const cx = -0.2, cz = -0.16, w = 1.22, d = 1.04, r = 0.04, n = 8, ph = 0.14;
  // fieldstone footing
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w + 0.18, ph, d + 0.18, { size: 1.15, quoins: false });
  g.stage(ST.walls);
  logWalls(g, cx, ph, cz, w, d, n, r);
  const top = ph + n * 2 * r + r, front = cz + d / 2 + r;
  const dx = cx - 0.2;
  door(g, dx, ph, front, 'f', 0.27, 0.5, { paint: '#3d8446', brace: true, frame: 'timber', lantern: 'l' });
  windowAt(g, cx + 0.3, ph + 0.24, front, 'f', 0.17, 0.18, { shutter: '#3d8446', flowers: ['#f6c832', '#fbf6ea', '#e86a9a'] });
  windowAt(g, cx + w / 2 + r, ph + 0.24, cz - 0.05, 'r', 0.17, 0.18, { shutter: '#3d8446' });
  // a small shingled hood over the door, on two brackets
  g.stage(ST.upper).mat('wood', OAK);
  for (const sx of [-1, 1]) {
    g.beam(V(dx + sx * 0.23, 0.69, front), V(dx + sx * 0.23, 0.69, front + 0.2), 0.035, 0.035);
    g.beam(V(dx + sx * 0.23, 0.52, front + 0.01), V(dx + sx * 0.23, 0.675, front + 0.17), 0.028, 0.028);
  }
  leanRoof(g, dx, 0.8, front - 0.02, 'f', 0.62, 0.27, 0.45, 'shingle', { tint: '#a8704c', moss: 0.3 });
  // antlers on the gable, over the window
  const ax = cx + 0.3, ay = ph + 0.52, az = front + 0.005;
  g.stage(ST.fit).mat('wood', '#6a4a30').box(ax, ay, az, 0.08, 0.09, 0.014);
  for (const sx of [-1, 1]) {
    g.mat('leather', '#b8ac90').rod(V(ax + sx * 0.02, ay + 0.05, az + 0.015), V(ax + sx * 0.11, ay + 0.12, az + 0.04), 0.008, 0.005, { seg: 5 });
    g.rod(V(ax + sx * 0.07, ay + 0.09, az + 0.03), V(ax + sx * 0.06, ay + 0.15, az + 0.05), 0.005, 0.003, { seg: 5 });
    g.rod(V(ax + sx * 0.11, ay + 0.12, az + 0.04), V(ax + sx * 0.15, ay + 0.17, az + 0.04), 0.005, 0.003, { seg: 5 });
  }
  gableRoof(g, cx, top, cz, w, d, 0.64, { key: 'shingle', tint: '#b0744c', moss: 0.28, gable: 'planks', gableTint: GREY, over: 0.07, overG: 0.08 });
  // field-stone chimney up the left gable
  const chx = cx - w / 2 - 0.1;
  g.stage(ST.walls);
  stoneWall(g, chx, 0, cz, 0.28, 0.56, 0.4, { size: 0.9, quoins: false });
  g.stage(ST.upper);
  stoneWall(g, chx + 0.015, 0.56, cz, 0.23, 0.5, 0.3, { size: 0.8, quoins: false });
  chimney(g, chx + 0.02, 1.06, cz, 0.19, 0.48);
  ivy(g, chx - 0.14, 0, cz + 0.05, 'l', 0.34, 0.7);
  // open woodshed against the right wall
  const sx0 = cx + w / 2 + r, sx1 = sx0 + 0.36;
  g.stage(ST.upper).mat('wood', OAK);
  for (const sz of [-0.36, 0.22]) g.rod(V(sx1, 0, cz + sz), V(sx1, 0.47, cz + sz), 0.024, 0.02, { seg: 7 });
  g.box(sx1, 0.45, cz - 0.07, 0.04, 0.04, 0.66, { grain: 2 });
  leanRoof(g, sx0 - 0.02, 0.66, cz - 0.07, 'r', 0.78, 0.44, 0.42, 'shingle', { tint: '#b0744c', moss: 0.2 });
  g.stage(ST.fit);
  firewood(g, sx0 + 0.19, 0.01, cz - 0.3, 0.3, 0.3, { ry: 0 });
  firewood(g, sx0 + 0.19, 0.01, cz - 0.14, 0.3, 0.24, { ry: 0 });
  firewood(g, sx0 + 0.19, 0.01, cz + 0.02, 0.3, 0.16, { ry: 0 });
  // yard
  choppingBlock(g, 0.64, 0, 0.6);
  logPile(g, 0.1, 0, 0.82, 0.9, [4, 3, 2], 0.045, { ry: 0.04 });
  // saw-buck with a log
  g.mat('wood', OAK);
  for (const sx of [-0.13, 0.13]) { g.rod(V(0.62 + sx, 0, 0.02), V(0.62 + sx, 0.2, 0.14), 0.011); g.rod(V(0.62 + sx, 0, 0.16), V(0.62 + sx, 0.2, 0.04), 0.011); }
  g.mat('bark').rod(V(0.38, 0.165, 0.09), V(0.88, 0.165, 0.09), 0.04, 0.036, { seg: 9 });
  bucket(g, cx + 0.2, 0, front + 0.16);
  return { parts: g.build({ grime: 0.25 }), height: top + 0.8, smoke: [chx + 0.02, 1.68, cz] };
}

function sawmill() {
  const g = new Geo(31);
  const cz = -0.14, h = 0.8, xs = [-1.32, -0.12, 1.32], zs = [-0.7, 0.42];
  const zc = (zs[0] + zs[1]) / 2 + cz + 0.14, dz = zs[1] - zs[0];
  // post-and-beam frame on padstones
  for (const x of xs)
    for (const z of zs) {
      g.stage(ST.base).mat('rock', STONES[2]).box(x, 0, z + cz + 0.14, 0.17, 0.05, 0.17, { ry: 0.2 });
      g.stage(ST.walls).mat('wood', OAK).box(x, 0.05, z + cz + 0.14, 0.075, h - 0.01, 0.075, { grain: 1 });
    }
  g.stage(ST.upper).mat('wood', OAK);
  for (const z of zs) {
    g.box(0, h + 0.04 - 0.07, z + cz + 0.14, 2.74, 0.07, 0.07, { grain: 0 });
    for (const x of xs) for (const s of [-1, 1]) {
      if ((x === xs[0] && s < 0) || (x === xs[2] && s > 0)) continue;
      g.beam(V(x, h - 0.22, z + cz + 0.14), V(x + s * 0.22, h - 0.03, z + cz + 0.14), 0.045, 0.045);
    }
  }
  for (const x of xs) {
    g.box(x, h + 0.04 - 0.07, zc, 0.07, 0.07, dz + 0.07, { grain: 2 });
    for (const s of [-1, 1]) g.beam(V(x, h - 0.22, zc + s * (dz / 2)), V(x, h - 0.03, zc + s * (dz / 2 - 0.22)), 0.045, 0.045);
  }
  gableRoof(g, 0, h + 0.04, zc, 2.74, dz + 0.07, 0.52, { key: 'shingle', tint: '#c89a5c', gable: 'planks', gableTint: GREY, over: 0.1, overG: 0.09 });
  // tool store in the left bay: a stone dwarf wall with painted boards above
  const bx = (xs[0] + xs[1]) / 2, sw = 1.13, sd = dz - 0.14, sz0 = zc - 0.05;
  g.stage(ST.walls);
  stoneWall(g, bx, 0, sz0, sw + 0.05, 0.26, sd + 0.05, { size: 0.85, holes: [{ face: 'f', x0: 0.2 - 0.17, x1: 0.2 + 0.17, y0: 0, y1: 0.3 }] });
  g.stage(ST.upper);
  plankBox(g, bx, 0.26, sz0, sw, h - 0.29, sd, { key: 'paint', tint: '#2f8a84' });
  door(g, bx + 0.2, 0.04, sz0 + sd / 2 + 0.03, 'f', 0.26, 0.52, { tint: '#b8966a', brace: true, frame: 'timber', lantern: 'r' });
  // saws hung on the store wall
  g.stage(ST.fit);
  for (const [ox, len] of [[-0.3, 0.3], [-0.16, 0.22]]) {
    g.mat('iron', '#9da2a8').box(bx + ox, 0.4, sz0 + sd / 2 + 0.03, 0.05, len, 0.004);
    g.mat('wood', '#8a6a48').box(bx + ox, 0.4 + len, sz0 + sd / 2 + 0.03, 0.075, 0.05, 0.016);
  }
  banner(g, xs[2] + 0.02, h + 0.02, zs[1] + cz + 0.14, 0.62, { ry: -0.2 });
  // sawing trestles carrying a half-sawn log
  const lx = 0.62, ly = 0.4;
  g.mat('wood', OAK);
  for (const x of [0.22, 1.02]) {
    for (const s of [-1, 1]) { g.rod(V(x, 0, zc + s * 0.22), V(x, ly - 0.07, zc + s * 0.06), 0.016); g.rod(V(x - 0.06, 0, zc + s * 0.2), V(x, ly - 0.2, zc + s * 0.1), 0.01); }
    g.box(x, ly - 0.09, zc, 0.05, 0.045, 0.3, { grain: 2 });
  }
  g.mat('bark').rod(V(lx - 0.62, ly + 0.04, zc), V(lx + 0.1, ly + 0.04, zc), 0.085, 0.08, { seg: 12 });
  g.mat('wood', FRESH).box(lx + 0.33, ly - 0.035, zc, 0.5, 0.15, 0.15, { grain: 0 });
  for (const k of [-1, 0, 1]) g.mat('wood', '#3a3028').box(lx + 0.33, ly - 0.03, zc + k * 0.037, 0.5, 0.152, 0.003);
  // two-man frame saw standing in the cut
  g.mat('wood', '#b39c78');
  for (const s of [-1, 1]) g.rod(V(lx + 0.06, ly - 0.28, zc + s * 0.07), V(lx + 0.14, ly + 0.5, zc + s * 0.07), 0.009);
  for (const yy of [-0.26, 0.48]) g.rod(V(lx + 0.06 + (yy + 0.28) * 0.103, ly + yy, zc - 0.09), V(lx + 0.06 + (yy + 0.28) * 0.103, ly + yy, zc + 0.09), 0.009);
  g.mat('iron', '#9da2a8').beam(V(lx + 0.065, ly - 0.24, zc), V(lx + 0.137, ly + 0.46, zc), 0.045, 0.003);
  // sawn timber stacked to season, logs waiting, sawdust
  plankStack(g, 0.72, 0, zc + dz / 2 + 0.34, 0.95, 5, { ry: HP });
  plankStack(g, -0.5, 0, zc + dz / 2 + 0.4, 0.8, 3, { ry: HP + 0.06 });
  logPile(g, 0.35, 0, zc - dz / 2 - 0.2, 1.3, [4, 3], 0.06);
  g.mat('thatch', '#e4d6b2');
  g.lathe(0.75, 0, zc + 0.02, [[0.2, 0], [0.11, 0.045], [0.001, 0.075]], { seg: 10 });
  g.lathe(1.12, 0, zc + 0.2, [[0.13, 0], [0.06, 0.035], [0.001, 0.055]], { seg: 10 });
  return { parts: g.build({ grime: 0.22 }), height: h + 0.78, smoke: null };
}

function quarry() {
  const g = new Geo(41);
  const cx = -0.3, cz = -0.2, w = 1.04, d = 0.94, h = 0.58, ph = 0.06;
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w + 0.12, ph + 0.04, d + 0.12, { size: 1.5, quoins: false });
  // a hut of big, roughly squared blocks
  const dx = -0.16, wy = 0.24;
  g.stage(ST.walls);
  stoneWall(g, cx, ph, cz, w, h, d, { size: 1.2, holes: [
    { face: 'f', x0: dx - 0.135 - 0.14, x1: dx + 0.135 + 0.14, y0: 0, y1: 0.59 },
    { face: 'f', x0: 0.27 - 0.115, x1: 0.27 + 0.115, y0: wy - 0.04, y1: wy + 0.215 },
    { face: 'r', x0: -0.115, x1: 0.115, y0: wy - 0.04, y1: wy + 0.215 },
  ] });
  const front = cz + d / 2 + 0.004;
  door(g, cx + dx, ph, front, 'f', 0.27, 0.48, { paint: '#2f62b8', frame: 'stone', grille: true, lantern: 'l' });
  windowAt(g, cx + 0.27, ph + wy, front, 'f', 0.13, 0.16, { stone: true });
  windowAt(g, cx + w / 2 + 0.004, ph + wy, cz, 'r', 0.13, 0.16, { stone: true });
  gableRoof(g, cx, ph + h, cz, w, d, 0.5, { key: 'thatch', gable: 'stone', stoneSize: 1.1, over: 0.07, overG: 0.07, barge: GREY });
  chimney(g, cx - 0.3, ph + h + 0.14, cz - 0.1, 0.18, 0.56);
  // canvas awning over the banker, where blocks are dressed
  awning(g, cx + w / 2 + 0.02, 0.6, cz + 0.12, 'r', 0.62, 0.5, { stripe: '#3a6ab8' });
  const bkx = cx + w / 2 + 0.3, bkz = cz + 0.12;
  g.stage(ST.fit);
  for (const s of [-1, 1]) g.mat('rock', STONES[3]).box(bkx, 0, bkz + s * 0.15, 0.2, 0.17, 0.1);
  g.mat('rock', '#e2dccc').box(bkx, 0.17, bkz, 0.26, 0.13, 0.4, { ry: 0.04 });
  g.mat('wood', '#8a7052').rod(V(bkx - 0.04, 0.3, bkz + 0.12), V(bkx + 0.06, 0.33, bkz + 0.04), 0.022, 0.022, { seg: 7 });
  g.mat('iron', '#8a8d92').rod(V(bkx + 0.02, 0.305, bkz - 0.1), V(bkx + 0.08, 0.305, bkz - 0.02), 0.007, 0.01, { seg: 5 });
  // shear-legs crane lifting a dressed block
  const tx = 0.74, tz = -0.52, th = 1.12;
  g.mat('wood', '#a89070');
  const apex = V(tx, th, tz);
  for (const [lx, lz] of [[-0.3, 0.2], [0.3, 0.2], [0, -0.36]]) g.rod(V(tx + lx, 0, tz + lz), apex.clone().add(V(lx * 0.03, 0.06, lz * 0.03)), 0.019, 0.014);
  g.mat('rope', '#8a7a5c');
  for (let k = 0; k < 4; k++) g.torus(tx, th - 0.04 + k * 0.014, tz, 0.028, 0.006, { rx: HP, seg: 8 });
  g.rod(V(tx, th - 0.06, tz), V(tx, 0.36, tz), 0.005);
  g.mat('iron', '#47494d').torus(tx, 0.345, tz, 0.016, 0.004, { seg: 8 });
  g.mat('rock', '#dbd6ca').box(tx, 0.12, tz, 0.26, 0.2, 0.2, { ry: 0.3 });
  g.mat('rope', '#8a7a5c');
  g.rod(V(tx - 0.07, 0.32, tz - 0.04), V(tx, 0.345, tz), 0.004); g.rod(V(tx + 0.07, 0.32, tz + 0.04), V(tx, 0.345, tz), 0.004);
  // windlass
  g.mat('wood', OAK);
  for (const s of [-1, 1]) g.box(tx + s * 0.13, 0, tz + 0.2, 0.03, 0.22, 0.03, { grain: 1 });
  g.rod(V(tx - 0.16, 0.19, tz + 0.2), V(tx + 0.16, 0.19, tz + 0.2), 0.022, 0.022);
  g.rod(V(tx + 0.17, 0.12, tz + 0.2), V(tx + 0.17, 0.27, tz + 0.2), 0.006);
  // worked stone
  stoneBlocks(g, 0.72, 0, 0.5, { more: true, ry: 0.1 });
  stoneBlocks(g, cx + 0.05, 0, cz + d / 2 + 0.4, { ry: -0.4 });
  // stone sledge
  g.mat('wood', OAK);
  for (const s of [-1, 1]) g.box(0.1, 0, 0.78 + s * 0.09, 0.44, 0.035, 0.03, { grain: 0 });
  for (const xx of [-0.05, 0.1, 0.25]) g.box(xx, 0.035, 0.78, 0.035, 0.02, 0.24, { grain: 2 });
  g.mat('rock', '#c9c4b6').box(0.11, 0.055, 0.78, 0.24, 0.15, 0.18, { ry: 0.05 });
  // tools leaning on the wall
  g.mat('wood', '#b39c78').rod(V(cx + 0.44, 0, front + 0.1), V(cx + 0.46, 0.4, front + 0.04), 0.008);
  g.mat('iron', '#8a8d92').box(cx + 0.46, 0.38, front + 0.04, 0.14, 0.022, 0.02);
  bucket(g, cx - 0.42, 0, front + 0.14);
  return { parts: g.build({ grime: 0.25 }), height: 1.36, smoke: [cx - 0.3, 1.42, cz - 0.1] };
}

function farm() {
  const g = new Geo(51);
  const hx = -0.52, hz = -0.16, hw = 1.5, hd = 1.12, ph = 0.2, wh = 0.56;
  // farmhouse: timber frame on a fieldstone plinth, under deep thatch
  g.stage(ST.base);
  stoneWall(g, hx, 0, hz, hw + 0.1, ph, hd + 0.1, { size: 1.05, quoins: false });
  g.stage(ST.walls);
  timberBox(g, hx, ph, hz, hw, wh, hd, { plaster: '#f0d898' });
  const front = hz + hd / 2 + 0.014;
  const fwin = { shutter: '#3a74c0', flowers: ['#e23a34', '#fbf6ea', '#e86a9a'] };
  // steps up to the door
  g.stage(ST.base).mat('rock', STONES[1]).box(hx - 0.38, 0, front + 0.16, 0.46, 0.1, 0.24);
  g.mat('rock', STONES[4]).box(hx - 0.38, 0, front + 0.33, 0.56, 0.05, 0.16);
  g.stage(ST.walls);
  door(g, hx - 0.38, ph, front, 'f', 0.27, 0.48, { paint: '#3a74c0', frame: 'timber', arch: 0.06, lantern: 'l' });
  windowAt(g, hx + 0.26, ph + 0.22, front, 'f', 0.19, 0.2, fwin);
  windowAt(g, hx - hw / 2 - 0.014, ph + 0.22, hz, 'l', 0.19, 0.2, fwin);
  windowAt(g, hx + 0.1, ph + 0.24, hz - hd / 2 - 0.014, 'b', 0.18, 0.18, { shutter: '#3a74c0' });
  gableRoof(g, hx, ph + wh, hz, hw, hd, 0.78, { key: 'thatch', gable: 'plaster', gableTint: '#f0d898', gableFrame: true, over: 0.08, overG: 0.08 });
  chimney(g, hx + 0.4, ph + wh + 0.3, hz - 0.1, 0.19, 0.74);
  ivy(g, hx - hw / 2 + 0.2, 0, front + 0.03, 'f', 0.4, 0.55);
  // barn, ridge running front to back: boards over a stone dwarf wall
  const bx = 0.86, bz = -0.2, bw = 1.0, bd = 1.3, bh = 0.58, bf = bz + bd / 2;
  g.stage(ST.base).mat('rock', STONES[5]).box(bx, 0, bz, bw + 0.1, 0.04, bd + 0.1);
  g.stage(ST.walls);
  stoneWall(g, bx, 0.03, bz, bw + 0.06, 0.2, bd + 0.06, { size: 0.9, quoins: false, holes: [{ face: 'f', x0: -0.3, x1: 0.3, y0: -0.05, y1: 0.3 }] });
  g.stage(ST.upper);
  plankBox(g, bx, 0.05, bz, bw, bh, bd, { key: 'paint', tint: '#a8483a' });
  door(g, bx, 0.05, bf + 0.03, 'f', 0.52, 0.47, { double: true, tint: '#b8966a', brace: true, frame: 'timber', lantern: 'r' });
  // hay-loft door and hoist beam
  door(g, bx, 0.05 + bh + 0.04, bf + 0.02, 'f', 0.2, 0.2, { tint: '#9a7c58', frame: 'none', steps: false });
  g.stage(ST.frame).mat('wood', OAK).beam(V(bx, 0.05 + bh + 0.3, bf - 0.1), V(bx, 0.05 + bh + 0.3, bf + 0.3), 0.045, 0.05);
  g.stage(ST.fit).mat('rope', '#8a7a5c').rod(V(bx, 0.05 + bh + 0.28, bf + 0.27), V(bx, 0.05 + bh + 0.08, bf + 0.27), 0.005);
  g.mat('iron', '#47494d').torus(bx, 0.05 + bh + 0.065, bf + 0.27, 0.014, 0.004, { seg: 8 });
  gableRoof(g, bx, 0.05 + bh, bz, bd, bw, 0.58, { key: 'thatch', ry: HP, gable: 'paint', gableTint: '#a8483a', over: 0.07, overG: 0.08 });
  // yard
  g.stage(ST.fit);
  fence(g, V(-1.44, 0, 0.94), V(-0.86, 0, 0.94));
  fence(g, V(-1.44, 0, 0.94), V(-1.44, 0, 0.5));
  haystack(g, 1.16, 0, 0.78, { s: 0.92 });
  cart(g, 0.22, 0, 0.76, { ry: 0.5, load: 'hay' });
  trough(g, -1.12, 0, 0.72, { ry: 0.1 });
  barrel(g, hx + 0.02, 0, front + 0.1, { s: 0.9 });
  bucket(g, hx - 0.68, 0, front + 0.14);
  firewood(g, hx - hw / 2 - 0.1, 0.01, hz - 0.3, 0.34, 0.2, { ry: -HP });
  // pitchfork against the barn
  g.mat('wood', '#b39c78').rod(V(bx - 0.42, 0, bf + 0.12), V(bx - 0.42, 0.46, bf + 0.04), 0.007);
  for (const k of [-1, 0, 1]) g.mat('iron', '#8a8d92').rod(V(bx - 0.42 + k * 0.018, 0.46, bf + 0.04), V(bx - 0.42 + k * 0.02, 0.56, bf + 0.03), 0.003);
  return { parts: g.build({ grime: 0.28 }), height: ph + wh + 0.98, smoke: [hx + 0.4, ph + wh + 1.12, hz - 0.1] };
}

export const BUILDERS = {
  storehouse, woodcutter, sawmill, quarry, farm, dragonfarm,
  shipyard, battery, quay,
  ...food, ...mining, ...craft,
  inn: civic.inn, school: civic.school, barracks: civic.barracks, watchtower: civic.watchtower, townhall: civic.townhall, market: civic.market, // (by name: civic.js also hands out the pieces the castle is made of)
  // the castle (a builder that is not a building of the game's, like the pieces a wall is put together from, has no entry in BUILDINGS)
  palisade: castle.palisade, wall: castle.wall, gate: castle.gate, walltower: castle.walltower, keep: keeps.keep, bastion: keeps.bastion, palace: palaces.palace, chapel: palaces.chapel,
  catapult: engines.catapult, ram: engines.ram,
};
// A siege engine ('catapult', 'ram'): a model like a building's, its moving piece apart (`spin`).
export const engineModel = (kind) => engines[kind]();

// Lowest and highest point of each construction stage, across every part.
function stageSpans(parts) {
  const spans = Array.from({ length: STAGES }, () => [Infinity, -Infinity]);
  for (const p of parts) {
    const pos = p.geometry.attributes.position;
    for (let i = 0, s = 0; i < pos.count; i++) {
      while (i >= p.stageEnds[s]) s++;
      const y = pos.getY(i);
      if (y < spans[s][0]) spans[s][0] = y;
      if (y > spans[s][1]) spans[s][1] = y;
    }
  }
  return spans.map(([a, b]) => (a > b ? [0, 0] : [a, b]));
}
// `lods`: made for the game as well, where it is drawn near to and far off and never seen from behind (see geo.js):
// the model then has `far` and `cast` as well as its parts, and each part a `near`.
export const buildingModel = (type, { lods = false } = {}) => {
  Geo.lods = lods;
  let m;
  try { m = BUILDERS[type](); } finally { Geo.lods = false; }
  m.stageY = stageSpans(m.parts);
  if (lods) { m.far = m.parts.far; m.cast = m.parts.cast; }
  return m;
};

// A building plot under way, sized to a footprint. Stage 0 is the pegged-out
// plot with materials waiting; stage 1 the pole scaffolding, which the game
// raises with the walls: lashed standards and ledgers, cross-braces, three
// plank stagings, ladders and a hoist.
export function scaffoldModel(w, h, H) {
  const g = new Geo(7);
  const hx = w / 2 - 0.08, hz = h / 2 - 0.08;
  g.stage(0);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) g.mat('wood', FRESH).rod(V(sx * hx, 0, sz * hz), V(sx * hx + sx * 0.012, 0.17, sz * hz + sz * 0.012), 0.012, 0.008, { seg: 5 });
  g.mat('rope', '#e0d6b4');
  for (const sz of [-1, 1]) g.rod(V(-hx, 0.13, sz * hz), V(hx, 0.13, sz * hz), 0.003, 0.003, { seg: 4 });
  for (const sx of [-1, 1]) g.rod(V(sx * hx, 0.13, -hz), V(sx * hx, 0.13, hz), 0.003, 0.003, { seg: 4 });
  plankStack(g, -hx + 0.2, 0, hz + 0.24, 0.5, 2, { ry: HP });
  stoneBlocks(g, hx - 0.35, 0, hz + 0.22, { ry: 0.2 });
  // mortar trough and a sawhorse
  g.mat('wood', GREY).box(-hx - 0.16, 0, 0.1, 0.16, 0.05, 0.3, { grain: 2 });
  g.mat('plaster', '#b8b0a0').box(-hx - 0.16, 0.05, 0.1, 0.13, 0.008, 0.27);
  g.mat('wood', OAK);
  for (const s of [-1, 1]) { g.rod(V(-hx - 0.2 + s * 0.05, 0, -0.5 - 0.1), V(-hx - 0.2, 0.2, -0.5 - 0.1), 0.01); g.rod(V(-hx - 0.2 + s * 0.05, 0, -0.5 + 0.2), V(-hx - 0.2, 0.2, -0.5 + 0.2), 0.01); }
  g.box(-hx - 0.2, 0.19, -0.45, 0.04, 0.03, 0.42, { grain: 2 });
  g.mat('wood', FRESH).box(-hx - 0.2, 0.22, -0.45, 0.09, 0.014, 0.6, { grain: 2, ry: 0.12 });

  g.stage(1);
  const nx = Math.max(2, Math.round(w / 0.6)), nz = Math.max(2, Math.round(h / 0.6));
  const posts = [];
  for (let i = 0; i <= nx; i++) for (const sz of [-1, 1]) posts.push([-hx + (2 * hx * i) / nx, sz * hz]);
  for (let i = 1; i < nz; i++) for (const sx of [-1, 1]) posts.push([sx * hx, -hz + (2 * hz * i) / nz]);
  const POLE = '#b8a280';
  for (const [x, z] of posts) g.mat('wood', shade(POLE, 0.85 + g.rng() * 0.25)).rod(V(x, 0, z), V(x + (g.rng() - 0.5) * 0.03, H * (0.98 + g.rng() * 0.08), z + (g.rng() - 0.5) * 0.03), 0.016, 0.012, { seg: 6 });
  const levels = [H * 0.3, H * 0.6, H * 0.88];
  levels.forEach((y, li) => {
    g.mat('wood', POLE);
    for (const sz of [-1, 1]) g.rod(V(-hx - 0.08, y, sz * hz), V(hx + 0.08, y + (g.rng() - 0.5) * 0.02, sz * hz), 0.012, 0.012, { seg: 6 });
    for (const sx of [-1, 1]) g.rod(V(sx * hx, y - 0.022, -hz - 0.08), V(sx * hx, y - 0.022, hz + 0.08), 0.012, 0.012, { seg: 6 });
    // putlogs reaching in towards the wall
    for (let i = 0; i <= nx; i++) { const x = -hx + (2 * hx * i) / nx; g.rod(V(x, y - 0.012, hz + 0.05), V(x, y - 0.012, hz - 0.26), 0.01, 0.01, { seg: 5 }); }
    // rope lashings at every joint
    g.mat('rope', '#8a7a5c');
    for (const [x, z] of posts) g.torus(x, y - 0.008, z, 0.021, 0.007, { rx: HP, seg: 6 });
    // plank stagings along the front and both sides
    for (let k = 0; k < 3; k++) g.mat('wood', shade(FRESH, 0.82 + g.rng() * 0.26)).box((g.rng() - 0.5) * 0.06, y + 0.012, hz - 0.045 - k * 0.07, hx * 2 - 0.06, 0.012, 0.064, { grain: 0 });
    for (const sx of [-1, 1])
      for (let k = 0; k < 2; k++) g.mat('wood', shade(FRESH, 0.82 + g.rng() * 0.26)).box(sx * (hx - 0.045 - k * 0.07), y + 0.012, -0.12, 0.064, 0.012, hz * 2 - 0.34, { grain: 2 });
    g.mat('wood', POLE).rod(V(-hx, y + 0.17, hz), V(hx, y + 0.17, hz), 0.008, 0.008, { seg: 5 }); // guard rail
    // cross-braces, alternating bay by bay
    const yb = li ? levels[li - 1] : 0;
    for (let i = 0; i < nx; i++) {
      const xa = -hx + (2 * hx * i) / nx, xb = -hx + (2 * hx * (i + 1)) / nx, flip = (i + li) % 2;
      for (const sz of [-1, 1]) g.rod(V(flip ? xb : xa, yb, sz * (hz + 0.014)), V(flip ? xa : xb, y, sz * (hz + 0.014)), 0.009, 0.009, { seg: 5 });
    }
    for (let i = 0; i < nz; i++) {
      const za = -hz + (2 * hz * i) / nz, zb = -hz + (2 * hz * (i + 1)) / nz, flip = (i + li) % 2;
      for (const sx of [-1, 1]) g.rod(V(sx * (hx + 0.014), yb, flip ? zb : za), V(sx * (hx + 0.014), y, flip ? za : zb), 0.009, 0.009, { seg: 5 });
    }
  });
  ladder(g, V(0.12, 0, hz + 0.24), V(0.12, levels[0] + 0.14, hz + 0.03));
  ladder(g, V(-hx + 0.34, levels[0], hz - 0.03), V(-hx + 0.34, levels[1] + 0.14, hz - 0.14));
  ladder(g, V(hx - 0.34, levels[1], hz - 0.03), V(hx - 0.34, levels[2] + 0.14, hz - 0.14));
  // hoist: a jib with a pulley, rope and bucket
  g.mat('wood', POLE).rod(V(hx, H * 0.9, hz), V(hx + 0.04, H * 1.02, hz + 0.36), 0.015, 0.012, { seg: 6 });
  g.rod(V(hx, H * 0.7, hz), V(hx + 0.03, H * 0.98, hz + 0.26), 0.01, 0.01, { seg: 5 });
  g.mat('wood', OAK).cyl(0, 0, 0, 0.03, 0.03, 0.03, { x: hx + 0.04, y: H * 1.0, z: hz + 0.36, rz: HP, seg: 8 });
  g.mat('rope', '#8a7a5c').rod(V(hx + 0.04, H * 1.0, hz + 0.36), V(hx + 0.04, 0.34, hz + 0.36), 0.004, 0.004, { seg: 4 });
  bucket(g, hx + 0.04, 0.2, hz + 0.36);
  return { parts: g.build(), height: H };
}

// Stand-alone props for the asset library.
export const PROPS = {
  barrel: (g) => barrel(g, 0, 0, 0),
  crate: (g) => { crate(g, 0, 0, 0); crate(g, 0.02, 0.15, 0.01, { ry: 0.3, s: 0.85 }); },
  sacks: (g) => { sack(g, -0.07, 0, 0); sack(g, 0.08, 0, 0.03, { ry: 1.1 }); sack(g, 0, 0, 0.14, { lying: true, ry: 0.6 }); },
  cart: (g) => cart(g, 0, 0, 0, { load: 'sacks' }),
  haycart: (g) => cart(g, 0, 0, 0, { load: 'hay' }),
  logpile: (g) => logPile(g, 0, 0, 0, 1.0, [4, 3, 2], 0.05),
  firewood: (g) => firewood(g, 0, 0, 0, 0.4, 0.26),
  choppingblock: (g) => choppingBlock(g, 0, 0, 0),
  planks: (g) => plankStack(g, 0, 0, 0, 0.95, 5),
  stoneblocks: (g) => stoneBlocks(g, 0, 0, 0, { more: true }),
  haystack: (g) => haystack(g, 0, 0, 0),
  fence: (g) => fence(g, V(-0.6, 0, 0), V(0.6, 0, 0)),
  trough: (g) => { trough(g, 0, 0, 0); bucket(g, 0.25, 0, 0.1); },
  ladder: (g) => ladder(g, V(0, 0, 0.25), V(0, 0.9, 0)),
};
export function propModel(name) {
  const g = new Geo(name.length * 31);
  PROPS[name](g);
  return { parts: g.build({ grime: 0.2 }) };
}
