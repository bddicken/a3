// What stands by the water: the shipyard with an upturned hull for its roof, the shore battery, the quay, and the
// pieces that jetties and slipways are laid from. A building faces +z, in tiles; the pieces lie along +z, out to sea.
import { Geo, V } from '../geo.js';
import { ST, OAK, GREY, FRESH, HP, TAU, STONES, DRESSED, shade, barrel, crate, sack, door, windowAt, stoneWall, ladder, plankStack, banner, pennant, bucket, gableRoof, heaterShield } from '../kit.js';
import { LIV, LIVERIES } from './livery.js';
import { COLOURS, CUTTER, GALLEON, form, gun, lantern, lights, planking, rope, sheet, timber, tube, emblem } from './ships.js';

const lerp = (a, b, k) => a + (b - a) * k, PITCH = '#33241d', IRON = '#4d4a4c', HEMP = '#b79a68', GOLD = '#efb347';
const team = () => (LIV.main === LIVERIES[1].main ? 1 : 0);

// ------------------------------------------------------------- shipyard ----

// A beached hull turned over: `at` and the rest as in form(), with her keel up in the air along x and her bow at +x.
function upturned(F, x, y, z) {
  const H = form(F), over = (p) => V(x + p.z, y - p.y, z + p.x);
  return { ...H, at: (...a) => over(H.at(...a)), side: (...a) => over(H.side(...a)) };
}

export function shipyard() {
  const g = new Geo(811), C = COLOURS[team()], cx = -0.44, cz = -0.44, w = 2.66, d = 1.48, ph = 0.1, h = 0.86, top = ph + h, front = cz + d / 2;
  // the hall: a stone footing, board walls on a stout frame, and big doors to bring timber in and spars out by
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w + 0.14, ph, d + 0.14, { size: 1.3, quoins: false });
  for (let i = 0; i < 9; i++) g.mat('planks', shade(GREY, 0.78 + g.rng() * 0.26)).box(1.42, 0.0, -1.2 + i * 0.2, 1.0, 0.035, 0.19, { grain: 0 }); // the saw floor
  g.stage(ST.walls);
  g.mat('wood', '#3a3026').box(cx, ph, cz, w - 0.03, h, d - 0.03);
  for (const [len, dep, ry] of [[w, d, 0], [d, w, HP], [w, d, Math.PI], [d, w, -HP]]) {
    g.push({ x: cx, y: ph, z: cz, ry });
    const n = Math.round(len / 0.12), bw = len / n;
    for (let i = 0; i < n; i++) g.mat('planks', shade(i % 5 === 2 ? '#a4845e' : '#b8966c', 0.84 + g.rng() * 0.28)).box(-len / 2 + bw * (i + 0.5), 0, dep / 2 - 0.004 + g.rng() * 0.006, bw - 0.007, h, 0.018, { grain: 1, skin: 'z+' });
    g.mat('wood', OAK);
    for (const yy of [0, h - 0.05]) g.box(0, yy, dep / 2 + 0.012, len + 0.03, 0.055, 0.032, { grain: 0 });
    const m = Math.max(2, Math.round(len / 0.66)); for (let i = 0; i <= m; i++) g.box(-len / 2 + (len * i) / m, 0, dep / 2 + 0.014, 0.062, h, 0.042, { grain: 1 });
    g.pop();
  }
  g.mat('paint', LIV.main).box(cx, top - 0.1, front + 0.03, w + 0.06, 0.075, 0.02);
  const dx = 0.4;
  door(g, dx, ph - 0.02, front + 0.02, 'f', 0.78, 0.66, { double: true, paint: LIV.main, brace: true, frame: 'timber', lantern: 'r' });
  for (const x of [-0.56, -1.24]) windowAt(g, x, ph + 0.3, front + 0.02, 'f', 0.24, 0.24, { shutter: LIV.main, flowers: x < -1 && !team() ? ['#e23a34', '#f6c832', '#fbf6ea'] : null });
  windowAt(g, cx - w / 2 - 0.02, ph + 0.28, cz + 0.02, 'l', 0.3, 0.26, { shutter: LIV.main });
  windowAt(g, -0.9, ph + 0.3, cz - d / 2 - 0.02, 'b', 0.24, 0.24, { shutter: LIV.main });

  // the roof: an old hull, too rotten to swim and too good to burn, keel to the sky; her bow stands out over the saw floor
  const R = upturned({ half: [1.44, 1.72], rake: [0.1, 0.56], beam: 0.95, keel: -0.98, rail: 0, sheer: [0.05, 0.12], stern: [4, 0.9], bow: [2.5, 0.72], transom: 0.8, floor: 0.12, bilge: 1.2, deck: 0 }, cx - 0.02, top + 0.03, cz);
  g.stage(ST.frame).mat('wood', OAK);
  for (let i = 0; i < 9; i++) { const t = lerp(-0.92, 0.7, i / 8); for (const s of [-1, 1]) timber(g, (k) => R.at(s, t, k, -0.05).add(V(0, -0.06, 0)), 0.05, 0.03, [0.1, 1, 6], false); }
  for (const s of [-1, 1]) timber(g, (t) => R.at(s, t, 1, -0.02), 0.07, 0.05, [-1, 1, 12]);
  const hull = [C.plank[0], C.plank[2], C.plank[1], C.plank[3]].map((c) => shade(c, 1.06)), keel = (k) => R.at(1, k, 0);
  planking(g, R, C, { n: 9, nu: 18, fine: true, lip: 0.017, stage: () => ST.roof, colour: (j) => (j === 8 ? ['paint', LIV.main] : j === 7 ? ['planks', shade(C.wale, 1.15)] : j < 2 ? ['planks', [shade(C.tar, 1.35), shade(C.tar, 1.15)]] : ['planks', hull]) });
  g.stage(ST.roof).mat('wood', shade(PITCH, 1.3));
  timber(g, (t) => { const p = keel(t); return V(p.x - (t < 0 ? 0.02 : 0), p.y - 0.025, cz); }, 0.09, 0.085, [-1, 1, 20]);
  tube(g, (k) => { const p = R.at(1, 1, k); return V(p.x + 0.012, p.y, cz); }, 0.052, [-0.02, 1.1, 10], 6);
  // the end she is cut off square at: boards, a round window, and gilding
  const a0 = R.at(1, -1, 0.6);
  for (let j = 0; j < 8; j++) { const q = (s, k) => { const p = R.at(s, -1, k, 0.012); return V(p.x - 0.006, p.y, p.z); }; g.mat(j === 6 ? 'paint' : 'planks', j === 6 ? LIV.main : shade(C.plank[(j * 3) % 4], 1.06)).poly([q(1, 1 - j / 8), q(1, 1 - (j + 1) / 8), q(-1, 1 - (j + 1) / 8), q(-1, 1 - j / 8)]); }
  g.stage(ST.fit);
  g.push({ x: a0.x - 0.02, y: top + 0.36, z: cz, ry: -HP });
  g.mat('glass', '#ffffff').cyl(0, 0, 0, 0.16, 0.16, 0.02, { y: 0, rx: HP, seg: 14 }); g.mat('wood', C.wale).torus(0, 0, 0.012, 0.165, 0.026, { seg: 18, tubeSeg: 5 });
  for (const rz of [0, HP]) g.mat('wood', C.wale).box(0, -0.15, 0.014, 0.014, 0.3, 0.014, { rz, y: 0 });
  g.pop();
  g.push({ x: a0.x - 0.03, y: top + 0.76, z: cz, ry: -HP, s: 0.1 }); plainBadge(g, C); g.pop();
  // a gilded moulding under the paint, and the lantern hung from her stem
  g.mat('paint', GOLD); for (const s of [-1, 1]) tube(g, (t) => R.at(s, t, 0.885, 0.018), 0.012, [-1, 1, 18], 4);
  const tip = R.at(1, 1, 1);
  g.mat('iron', IRON).rod(V(tip.x + 0.02, tip.y - 0.02, cz), V(tip.x + 0.02, tip.y - 0.12, cz), 0.006, 0.006, { seg: 5 });
  g.push({ x: tip.x + 0.02, y: tip.y - 0.35, z: cz }); hung(g); g.pop();
  // the forked post her bow rests on
  g.stage(ST.upper).mat('wood', OAK);
  for (const s of [-1, 1]) { const p = R.at(s, 0.42, 1); g.rod(V(p.x, 0, cz + s * 0.6), V(p.x, top + 0.02, cz + s * 0.66), 0.05, 0.042, { seg: 8 }); g.beam(V(p.x, top - 0.28, cz + s * 0.63), V(p.x - 0.24, top + 0.02, cz + s * 0.7), 0.045, 0.045); }
  g.stage(ST.fit);
  // under it, a baulk on the trestles with the saw still in it, and boards stacked to season
  for (const z of [-0.76, -0.22]) for (const s of [-1, 1]) { g.mat('wood', shade(OAK, 0.9)).beam(V(1.3 + s * 0.16, 0.035, z), V(1.3 - s * 0.05, 0.42, z), 0.04, 0.04); }
  g.mat('bark').rod(V(1.3, 0.46, -1.02), V(1.3, 0.46, 0.06), 0.082, 0.075, { seg: 10 }); g.mat('wood', '#dcc497'); g.cyl(0, 0, 0, 0.074, 0.074, 0.006, { x: 1.3, y: 0.46, z: 0.063, rx: HP, seg: 10 });
  g.mat('iron', '#9a9ca0').box(1.3, 0.3, -0.42, 0.006, 0.46, 0.09, { rz: 0.14 }); g.mat('wood', '#b9966a').box(1.345, 0.74, -0.42, 0.13, 0.026, 0.03);
  plankStack(g, 1.76, 0.035, -0.5, 1.15, 5);

  // the crane: a mast with a long jib, and a spar swinging from it
  const mx = -1.62, mz = 0.78, mh = 2.5, jib = V(mx + 1.02, 2.5, mz + 0.34);
  g.stage(ST.base); stoneWall(g, mx, 0, mz, 0.42, 0.12, 0.42, { size: 0.9, quoins: false });
  g.stage(ST.upper).mat('wood', OAK).rod(V(mx, 0.05, mz), V(mx, mh, mz), 0.062, 0.045, { seg: 9 });
  for (const [ax, az] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.beam(V(mx + ax * 0.24, 0.1, mz + az * 0.24), V(mx, 0.62, mz), 0.045, 0.045);
  g.stage(ST.fit).mat('wood', shade(OAK, 1.12)).rod(V(mx - 0.12, 1.3, mz - 0.04), jib, 0.045, 0.03, { seg: 8 });
  rope(g, V(mx, mh - 0.04, mz), jib, 0.009); rope(g, V(mx, mh - 0.02, mz), V(-1.9, 0.06, -0.02), 0.008);
  g.mat('rope', HEMP).rod(V(mx, 0.62, mz), V(mx, 0.8, mz), 0.082, 0.082, { seg: 9 });
  for (const s of [-1, 1]) g.mat('wood', '#b9966a').rod(V(mx - s * 0.15, 0.72, mz - 0.13), V(mx + s * 0.15, 0.72, mz + 0.13), 0.012, 0.012, { seg: 5 });
  g.mat('wood', C.wale).sphere(jib.x, jib.y - 0.09, jib.z, 0.055, { sz: 0.6, seg: 8, rings: 6 }); g.sphere(jib.x, 1.62, jib.z, 0.05, { sz: 0.6, seg: 8, rings: 6 });
  for (const o of [-0.018, 0.018]) rope(g, V(jib.x + o, jib.y - 0.1, jib.z), V(jib.x + o, 1.62, jib.z), 0.006);
  const spar = [V(jib.x - 0.46, 1.27, jib.z + 0.1), V(jib.x + 0.5, 1.37, jib.z - 0.11)];
  for (const k of [0.24, 0.76]) rope(g, V(jib.x, 1.6, jib.z), spar[0].clone().lerp(spar[1], k), 0.007);
  g.mat('wood', '#c99a63').rod(spar[0], spar[1], 0.036, 0.022, { seg: 8 });

  // in the yard a boat takes shape, her frames up and the first strakes on
  const B = form({ half: [0.5, 0.5], rake: [0.06, 0.14], beam: 0.2, keel: 0.02, rail: 0.3, sheer: [0.05, 0.07], stern: [2.6, 0.8], bow: [2, 0.9], transom: 0.4, floor: 0.2, bilge: 1.2, deck: 0.1 });
  g.push({ x: -0.72, y: 0.1, z: 0.98, ry: HP - 0.12 });
  g.mat('wood', C.wale); timber(g, (t) => V(0, 0, lerp(-0.52, 0.5, t)), 0.035, 0.035, [0, 1, 2]); tube(g, (k) => { const p = B.at(1, 1, k); return V(0, p.y, p.z); }, 0.018, [0, 1.15, 6], 5);
  g.mat('wood', FRESH); for (let i = 0; i < 9; i++) { const t = lerp(-0.92, 0.82, i / 8); for (const s of [-1, 1]) timber(g, (k) => B.at(s, t, k), 0.024, 0.02, [0.02, 1, 6], false); }
  planking(g, B, C, { n: 7, nu: 12, fine: false, stage: () => ST.fit, colour: (j) => ['planks', ['#d6b482', '#c9a672', '#dfc090'][j % 3]], gap: (s, j) => j > (s > 0 ? 2 : 3) });
  g.mat('wood', OAK); for (const z of [-0.3, 0.3]) { g.box(0, -0.1, z, 0.42, 0.06, 0.06); for (const s of [-1, 1]) g.beam(V(s * 0.2, -0.05, z), V(s * 0.15, 0.13, z), 0.035, 0.035); }
  g.pop();
  // pitch on the fire, for the seams, and what is always left about in a yard
  g.push({ x: 1.42, z: 0.86 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; g.mat('rock', STONES[i]).box(Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15, 0.1, 0.085, 0.075, { ry: a }); }
  g.mat('glow', '#ff9a40').cyl(0, 0.02, 0, 0.09, 0.11, 0.03, { seg: 8 }); g.mat('iron', '#2f2b2c').lathe(0, 0.12, 0, [[0.001, -0.02], [0.09, 0], [0.13, 0.06], [0.125, 0.13], [0.14, 0.145], [0.112, 0.14], [0.112, 0.11], [0.001, 0.11]], { seg: 12 });
  g.mat('leather', '#120d0c').cyl(0, 0.225, 0, 0.112, 0.112, 0.006, { seg: 12 });
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; g.mat('iron', IRON).rod(V(Math.sin(a) * 0.24, 0, Math.cos(a) * 0.24), V(0, 0.62, 0), 0.01, 0.008, { seg: 5 }); }
  g.rod(V(0, 0.6, 0), V(0, 0.27, 0), 0.005, 0.005, { seg: 4 }); g.pop();
  barrel(g, 1.78, 0, 0.72, { tint: '#6a5442' }); barrel(g, 1.8, 0, 0.96, { tint: '#6a5442', s: 0.92 }); bucket(g, 1.18, 0, 1.06);
  for (let i = 0; i < 4; i++) g.mat('rope', HEMP).torus(1.62, 0.022 + i * 0.03, 1.24, 0.11 - i * 0.006, 0.018, { rx: HP, seg: 14, tubeSeg: 4 });
  anchor(g, { x: -1.02, y: 0.02, z: front + 0.12, s: 0.62, rx: -0.22, rz: 0.12 });
  for (let i = 0; i < 3; i++) g.mat('wood', '#c5a476').rod(V(-0.16 + i * 0.05, 0.02, front + 0.2 - i * 0.02), V(-0.2 + i * 0.035, 1.02, front + 0.05), 0.012, 0.009, { seg: 5 });
  for (let i = 0; i < 3; i++) g.mat('wood', '#c5a476').box(-0.2 + i * 0.035, 0.86, front + 0.055, 0.05, 0.17, 0.008);
  pennant(g, mx, mh - 0.02, mz, 0.42, { len: 0.62, fh: 0.15, ry: 0.4, color: LIV.main, trim: LIV.trim });
  return { parts: g.build({ grime: 0.25 }), height: mh + 0.45 };
}
// The plain gilded device over a door: a sun, or a thorn.
function plainBadge(g, C) {
  g.mat('paint', team() ? '#241a22' : C.deep).cyl(0, 0, 0, 0.95, 0.98, 0.14, { y: 0, z: 0.05, rx: HP, seg: 16 }); g.mat('paint', GOLD).torus(0, 0, 0.12, 0.95, 0.1, { seg: 18, tubeSeg: 4 });
  const p = (a, r, z) => V(Math.sin(a) * r, Math.cos(a) * r, z);
  if (team()) { for (const s of [-1, 1]) g.mat('paint', C.pale).poly([V(0, -0.8, 0.15), V(s * 0.7, 0.1, 0.15), V(s * 0.5, 0.6, 0.15), V(s * 0.12, -0.1, 0.15)]); g.poly([V(0, 0.84, 0.16), V(0.2, 0.1, 0.16), V(0, -0.8, 0.16), V(-0.2, 0.1, 0.16)]); return; }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.mat('paint', i % 2 ? GOLD : C.pale).poly([p(a - 0.2, 0.3, 0.14), p(a, i % 2 ? 0.66 : 0.84, 0.14), p(a + 0.2, 0.3, 0.14)]); }
  g.mat('paint', GOLD).sphere(0, 0, 0.13, 0.34, { sz: 0.45, seg: 10, rings: 6 });
}
function hung(g) {
  g.mat('iron', IRON).cone(0, 0.15, 0, 0.075, 0.07, { seg: 6 }); g.mat('glow', '#ffeebb').cyl(0, 0.02, 0, 0.056, 0.046, 0.13, { seg: 6 }); g.mat('iron', IRON).cyl(0, 0, 0, 0.06, 0.05, 0.022, { seg: 6 });
  for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; g.rod(V(Math.sin(a) * 0.05, 0.02, Math.cos(a) * 0.05), V(Math.sin(a) * 0.062, 0.15, Math.cos(a) * 0.062), 0.005, 0.005, { seg: 4 }); }
}
export function anchor(g, { x = 0, y = 0, z = 0, s = 1, rx = 0, ry = 0, rz = 0 }) {
  g.push({ x, y, z, s, rx, ry, rz });
  g.mat('iron', '#3f3d40').rod(V(0, 0.05, 0), V(0, 0.98, 0), 0.036, 0.026, { seg: 7 }); g.torus(0, 1.05, 0, 0.07, 0.016, { seg: 14, tubeSeg: 5 });
  tube(g, (k) => { const a = lerp(-1.15, 1.15, k); return V(Math.sin(a) * 0.42, 0.46 - Math.cos(a) * 0.42, 0); }, (k) => 0.044 - Math.abs(k - 0.5) * 0.034, [0, 1, 12], 6);
  for (const k of [-1, 1]) g.poly([V(k * 0.47, 0.36, 0), V(k * 0.3, 0.32, 0.055), V(k * 0.3, 0.32, -0.055)]);
  g.mat('wood', OAK).rod(V(-0.34, 0.88, 0), V(0.34, 0.88, 0), 0.036, 0.036, { seg: 6 });
  g.pop();
}

// -------------------------------------------------------------- battery ----

// A round stone platform with a breastwork, and two heavy guns side by side on a turning bed. The guns are apart from
// the rest (`spin`), turned about the middle of it to where the battery is aiming.
export const GUNBED = 0.72;
export function battery() {
  const g = new Geo(823), Y = GUNBED, C = COLOURS[team()];
  const rad = (y) => 0.97 - 0.11 * (y / Y);
  g.stage(ST.base).mat('plaster', '#8d846f').cyl(0, 0, 0, rad(Y) - 0.03, rad(0) - 0.03, Y, { seg: 24 });
  // courses of dressed stone, laid round
  for (let j = 0, y = 0; j < 6; j++) {
    const hh = [0.15, 0.13, 0.12, 0.115, 0.105, 0.1][j], n = 17, r = rad(y + hh / 2);
    g.stage(j < 3 ? ST.base : ST.walls);
    for (let i = 0; i < n; i++) { const a = ((i + (j % 2) * 0.5) / n) * TAU; g.mat('rock', j === 5 ? DRESSED : STONES[Math.floor(g.rng() * STONES.length)]).box(Math.sin(a) * (r - 0.05), y + 0.004, Math.cos(a) * (r - 0.05), (TAU * r) / n - 0.012, hh - 0.012, 0.13 + g.rng() * 0.02, { ry: a }); }
    y += hh;
  }
  // the breastwork: broad merlons, with a gap for a gun to look through between each pair
  g.stage(ST.upper).mat('planks', '#a98a60').cyl(0, Y - 0.012, 0, rad(Y) - 0.06, rad(Y) - 0.06, 0.02, { seg: 24 });
  for (let i = 0; i < 9; i++) for (const o of [-0.17, 0, 0.17]) { const a = ((i + 0.5) / 9) * TAU + o, r = rad(Y) - 0.075; g.mat('rock', STONES[(i * 3 + Math.round(o * 10) + 5) % STONES.length]).box(Math.sin(a) * r, Y, Math.cos(a) * r, 0.142, 0.13, 0.13, { ry: a }); g.mat('rock', DRESSED).box(Math.sin(a) * r, Y + 0.13, Math.cos(a) * r, 0.15, 0.035, 0.16, { ry: a }); }
  g.stage(ST.fit);
  // earth-filled baskets round the foot of it, a ladder, shot and powder
  for (const [x, z, s] of [[-0.84, 0.82, 1], [0.84, 0.82, 0.92], [-0.86, -0.82, 0.94], [0.86, -0.8, 1.02]]) {
    g.mat('thatch', '#a5824e').lathe(x, 0, z, [[0.13 * s, 0], [0.145 * s, 0.14 * s], [0.14 * s, 0.3 * s], [0.15 * s, 0.31 * s], [0.125 * s, 0.32 * s]], { seg: 12, uvRep: [3, 0.7] }); g.mat('rope', '#7c5f38'); for (const yy of [0.06, 0.16, 0.26]) g.torus(x, yy * s, z, 0.144 * s, 0.012, { rx: HP, seg: 12, tubeSeg: 4 });
    g.mat('leather', '#5d4a34').sphere(x, 0.29 * s, z, 0.125 * s, { sy: 0.5, seg: 9, rings: 5 }); if (!team()) for (let i = 0; i < 5; i++) g.mat('leather', i % 2 ? '#5a9a38' : '#44822c').sphere(x + (g.rng() - 0.5) * 0.17, 0.35 * s, z + (g.rng() - 0.5) * 0.17, 0.035, { sy: 1.3, seg: 5, rings: 4 });
  }
  ladder(g, V(0.0, 0.02, 1.16), V(0.0, Y + 0.17, 0.9), 0.2);
  const pile = (x, y, z) => { for (const [a, b, c] of [[0, 0, 0], [1, 0, 0], [0.5, 0, 0.87], [0.5, 0.8, 0.29]]) g.mat('iron', '#2f2d30').sphere(x + (a - 0.5) * 0.105, y + 0.052 + b * 0.105, z + (c - 0.3) * 0.105, 0.052, { seg: 8, rings: 6 }); };
  pile(-0.44, 0, 1.0); pile(0.56, Y + 0.008, -0.36); pile(-0.58, Y + 0.008, -0.3);
  barrel(g, 0.4, 0, 1.02, { s: 0.9, tint: '#8a6a4a' });
  // whose guns they are
  g.stage(ST.fit);
  banner(g, 0, Y, -0.72, 1.35, { color: LIV.main, trim: LIV.trim, ry: 0.35 });
  g.push({ x: 0, y: 0.36, z: rad(0.4) + 0.012, s: 0.001 }).pop();
  for (const s of [-1, 1]) { const a = s * 0.62; heaterShield(g, Math.sin(a) * (rad(0.4) + 0.03), 0.42, Math.cos(a) * (rad(0.4) + 0.03), a, 0.2, { field: LIV.main, charge: LIV.trim, kind: s > 0 ? 'pale' : 'cross' }); }
  // the bed, turning on its pivot, and the guns
  const b = new Geo(824);
  b.stage(ST.fit).mat('planks', '#8a6a46').cyl(0, 0.012, 0, 0.5, 0.5, 0.05, { seg: 20 }); b.mat('iron', IRON).torus(0, 0.04, 0, 0.5, 0.018, { rx: HP, seg: 24, tubeSeg: 4 });
  for (let i = -3; i <= 3; i++) b.mat('planks', shade('#a98a60', 0.86 + (i & 1) * 0.16)).box(i * 0.125, 0.058, 0, 0.118, 0.018, Math.sqrt(Math.max(0.01, 0.235 - (i * 0.125) ** 2)) * 2, { grain: 2 });
  for (const s of [-1, 1]) gun(b, { x: s * 0.2, y: 0.07, z: 0.04, s: 1.86, metal: team() ? '#4d4448' : '#9c7434', key: team() ? 'iron' : 'paint' });
  b.mat('wood', OAK).box(0, 0.076, -0.24, 0.14, 0.09, 0.2); b.mat('rope', HEMP).torus(0, 0.18, -0.24, 0.06, 0.016, { rx: HP, seg: 12, tubeSeg: 4 });
  return { parts: g.build({ grime: 0.2 }), height: Y + 1.4, spin: [{ parts: b.build(), axis: 'y', at: [0, Y, 0], speed: 0, aim: true }] };
}

// ----------------------------------------------------------------- quay ----

// A stone landing with a crane over the water and a roof to keep the goods dry. (Where the goods lie: QUAYSIDE.)
export const QUAYSIDE = [[-0.5, 0.2, -0.42], [-0.18, 0.2, -0.42], [-0.5, 0.2, -0.1], [-0.18, 0.2, -0.1], [0.2, 0.2, 0.36], [0.52, 0.2, 0.36], [-0.5, 0.2, 0.36], [-0.16, 0.2, 0.36], [0.2, 0.2, 0.66], [-0.5, 0.2, 0.68]];
export function quay() {
  const g = new Geo(837), Y = 0.2;
  g.stage(ST.base).mat('plaster', '#8d846f').box(0, 0, 0, 1.84, Y - 0.03, 1.84);
  for (const ry of [0, HP, Math.PI, -HP]) { g.push({ ry }); for (let i = 0; i < 7; i++) { g.mat('rock', STONES[Math.floor(g.rng() * 10)]).box(-0.81 + i * 0.27, 0, 0.9, 0.255, 0.1, 0.12); g.mat('rock', i % 2 ? DRESSED : '#cfc7b2').box(-0.81 + i * 0.27, 0.105, 0.905, 0.262, 0.1, 0.17); } g.pop(); }
  g.stage(ST.walls);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) g.mat('rock', shade(['#c4bba6', '#b9b09b', '#cdc4b0', '#bfb298'][(i * 5 + j * 3) % 4], 0.95)).box(-0.68 + i * 0.272, Y - 0.05, -0.68 + j * 0.272, 0.262, 0.05 + g.rng() * 0.008, 0.262);
  // the shelter
  g.stage(ST.upper).mat('wood', OAK);
  for (const x of [-0.72, 0.06]) for (const z of [-0.68, 0.14]) { g.box(x, Y, z, 0.06, 0.62, 0.06); for (const s of [-1, 1]) if ((x < -0.3) === (s > 0)) g.beam(V(x, Y + 0.42, z), V(x + s * 0.18, Y + 0.61, z), 0.035, 0.035); }
  for (const z of [-0.68, 0.14]) g.box(-0.33, Y + 0.6, z, 0.9, 0.055, 0.06, { grain: 0 }); for (const x of [-0.72, 0.06]) g.box(x, Y + 0.6, -0.27, 0.06, 0.055, 0.9, { grain: 2 });
  gableRoof(g, -0.33, Y + 0.65, -0.27, 0.86, 0.88, 0.36, { key: 'shingle', tint: '#b0704a', moss: 0.2, over: 0.09, overG: 0.08, gable: 'planks', gableTint: GREY });
  // the crane
  const px = 0.6, pz = -0.4, jib = V(1.16, 1.36, -0.72);
  g.stage(ST.upper).mat('wood', OAK).rod(V(px, Y, pz), V(px, 1.2, pz), 0.055, 0.046, { seg: 8 }); g.beam(V(px, 0.62, pz), jib, 0.05, 0.055); g.beam(V(px - 0.18, 1.13, pz + 0.1), jib, 0.045, 0.05);
  g.stage(ST.fit).mat('wood', shade(OAK, 0.8)).cyl(jib.x, jib.y - 0.03, jib.z, 0.045, 0.045, 0.03, { rz: HP, seg: 9 }); rope(g, V(jib.x, jib.y, jib.z), V(jib.x, 0.74, jib.z), 0.007);
  g.mat('iron', IRON).torus(jib.x, 0.71, jib.z, 0.03, 0.008, { seg: 8, tubeSeg: 4 }); g.mat('rope', HEMP).rod(V(px - 0.1, 0.5, pz + 0.06), V(px + 0.1, 0.5, pz - 0.06), 0.04, 0.04, { seg: 8 });
  for (const s of [-1, 1]) g.mat('wood', '#b9966a').rod(V(px + s * 0.13, 0.4, pz - s * 0.08), V(px + s * 0.13, 0.6, pz - s * 0.08), 0.01, 0.01, { seg: 5 });
  // bollards with a turn of rope on them, a lamp, and an anchor nobody has moved
  for (const [x, z] of [[-0.8, 0.8], [0.8, 0.8], [0.8, -0.8]]) { g.mat('wood', shade(OAK, 0.72)).cyl(x, Y, z, 0.062, 0.055, 0.17, { seg: 9 }); g.mat('iron', IRON).cyl(x, Y + 0.17, z, 0.07, 0.066, 0.025, { seg: 9 }); }
  g.mat('rope', HEMP); for (let i = 0; i < 3; i++) g.torus(0.8, Y + 0.04 + i * 0.026, 0.8, 0.066, 0.014, { rx: HP, seg: 10, tubeSeg: 4 });
  g.mat('wood', OAK).rod(V(0.84, Y, 0.1), V(0.84, 1.0, 0.1), 0.024, 0.018, { seg: 6 }); g.mat('iron', IRON).beam(V(0.84, 0.98, 0.1), V(0.7, 0.98, 0.1), 0.014, 0.014); g.push({ x: 0.7, y: 0.76, z: 0.1, s: 1.05 }); hung(g); g.pop();
  anchor(g, { x: 0.42, y: Y, z: -0.74, s: 0.5, rx: -0.3, ry: 0.4 });
  banner(g, -0.8, Y, 0.4, 0.86, { color: LIV.main, trim: LIV.trim, ry: 0.5 });
  return { parts: g.build({ grime: 0.15 }), height: 1.5, stacks: QUAYSIDE };
}

// ------------------------------------------------- jetties and slipways ----

// A tile's length of jetty deck, its boards at y = 0; and the pair of piles that stand under each join.
export const JETTY = 0.46, WAYS = 6.8; // how high a jetty's deck lies over the sea; how long a slip is
const PARTS = {
  jetty(g) {
    for (const s of [-1, 1]) g.mat('wood', shade(OAK, 0.8)).box(s * 0.28, -0.1, 0, 0.075, 0.07, 1.02, { grain: 2 });
    for (let i = 0; i < 9; i++) g.mat('planks', shade(['#b3966c', '#a88a62', '#bfa278'][i % 3], 0.88 + g.rng() * 0.22)).box((g.rng() - 0.5) * 0.03, -0.034 + g.rng() * 0.006, -0.5 + (i + 0.5) / 9, 0.84 + g.rng() * 0.05, 0.03, 0.098, { ry: (g.rng() - 0.5) * 0.03, grain: 0 });
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) g.mat('iron', '#5d5a5a').sphere(s * 0.28, 0.001, -0.5 + (i + 0.5) / 9, 0.009, { sy: 0.4, seg: 5, rings: 3 });
  },
  piles(g) {
    for (const s of [-1, 1]) { const lean = s * 0.05; g.mat('bark', '#9a8064').rod(V(s * 0.42 + lean * 3, -2.3, 0), V(s * 0.42, 0.17, 0), 0.068, 0.055, { seg: 8 }); g.mat('wood', '#c9ab7c').cyl(s * 0.42, 0.168, 0, 0.052, 0.054, 0.012, { seg: 8 }); g.mat('rope', HEMP); for (let i = 0; i < 3; i++) g.torus(s * 0.42, -0.1 + i * 0.022, 0, 0.066, 0.012, { rx: HP, seg: 9, tubeSeg: 4 }); }
    g.mat('wood', shade(OAK, 0.72)).box(0, -0.165, 0, 1.02, 0.07, 0.07, { grain: 0 }); for (const s of [-1, 1]) g.beam(V(s * 0.42, -0.62, 0.02), V(-s * 0.36, -0.14, 0.02), 0.045, 0.03);
  },
  // the head of it: bollards to make fast to, a lamp, and a ladder down to the water
  jettyend(g) {
    for (const s of [-1, 1]) { g.mat('wood', shade(OAK, 0.66)).cyl(s * 0.3, -0.02, 0.34, 0.056, 0.05, 0.19, { seg: 9 }); g.mat('iron', IRON).cyl(s * 0.3, 0.165, 0.34, 0.066, 0.06, 0.026, { seg: 9 }); g.mat('rope', HEMP); for (let i = 0; i < 3; i++) g.torus(s * 0.3, 0.03 + i * 0.026, 0.34, 0.06, 0.013, { rx: HP, seg: 10, tubeSeg: 4 }); }
    g.mat('wood', OAK).rod(V(-0.4, -0.05, -0.12), V(-0.4, 0.82, -0.12), 0.024, 0.018, { seg: 6 }); g.mat('iron', IRON).beam(V(-0.4, 0.79, -0.12), V(-0.27, 0.79, -0.12), 0.014, 0.014); g.push({ x: -0.27, y: 0.57, z: -0.12 }); hung(g); g.pop();
    ladder(g, V(0.45, -0.9, 0.1), V(0.45, 0.06, 0.1), 0.2);
    barrel(g, 0.32, 0, -0.2, { s: 0.86 });
  },
  // the slipway, from y = 0 at its head down to y = -1 at WAYS out: two greased rails on a cradle of timbers
  slipway(g) {
    const n = 11, y = (z) => -z / WAYS;
    for (const s of [-1, 1]) {
      g.mat('wood', '#a8794c').beam(V(s * 0.36, y(0) + 0.03, 0), V(s * 0.36, y(WAYS) + 0.03, WAYS), 0.11, 0.075); g.mat('wood', '#d8b784').beam(V(s * 0.36, y(0) + 0.072, 0), V(s * 0.36, y(WAYS) + 0.072, WAYS), 0.075, 0.016);
      g.mat('wood', shade(OAK, 0.78)).beam(V(s * 0.84, y(0) - 0.03, 0), V(s * 0.84, y(WAYS) - 0.03, WAYS), 0.075, 0.065);
    }
    for (let i = 0; i <= n; i++) { const z = 0.08 + (i / n) * (WAYS - 0.2); g.mat('wood', shade(OAK, 0.8 + (i % 3) * 0.1)).box(0, y(z) - 0.075, z, 1.9, 0.062, 0.1, { grain: 0 }); if (i > 1) for (const s of [-1, 1]) g.mat('bark', '#8f7659').rod(V(s * 0.72, y(z) - 1.6, z), V(s * 0.72, y(z) - 0.04, z), 0.05, 0.045, { seg: 7 }); }
    // the posts that steady a hull while she is building
    for (const z of [0.9, 2.1, 3.3]) for (const s of [-1, 1]) { g.mat('wood', '#b98a58').rod(V(s * 0.9, y(z) - 0.05, z), V(s * 0.9, y(z) + 0.62, z), 0.032, 0.026, { seg: 7 }); g.mat('rope', HEMP).torus(s * 0.9, y(z) + 0.55, z, 0.034, 0.01, { rx: HP, seg: 8, tubeSeg: 4 }); }
  },
  // the plank from a ship's rail to the shore: from z = 0 (the ship) to z = 1
  gangplank(g) {
    for (const s of [-1, 1]) g.mat('wood', shade(OAK, 0.85)).box(s * 0.12, -0.035, 0.5, 0.035, 0.035, 1.06, { grain: 2 });
    for (let i = 0; i < 3; i++) g.mat('planks', ['#c2a172', '#b39263', '#caaa7c'][i]).box((i - 1) * 0.096, 0, 0.5, 0.092, 0.018, 1.06, { grain: 2 });
    for (let i = 0; i < 7; i++) g.mat('wood', '#8a6a46').box(0, 0.018, 0.07 + i * 0.145, 0.27, 0.014, 0.025, { grain: 0 });
  },
  // what is left on the water when a ship has gone down
  flotsam(g) {
    for (const [x, z, ry, l] of [[-0.3, 0.1, 0.4, 0.9], [0.35, -0.25, 1.5, 0.7], [0.1, 0.45, -0.5, 0.6]]) g.mat('planks', '#8a6442').box(x, -0.02, z, l, 0.035, 0.12, { ry, grain: 0 });
    g.mat('wood', '#a9764a').rod(V(-0.7, 0.01, -0.35), V(0.3, 0.02, -0.55), 0.035, 0.026, { seg: 7 }); barrel(g, 0.5, 0.0, 0.3, { rx: 1.5, ry: 0.6, s: 0.95 }); crate(g, -0.45, -0.06, 0.5, { ry: 0.7 });
    g.mat('fabric', '#e9dfc4').box(-0.55, 0.0, -0.05, 0.42, 0.014, 0.3, { ry: 0.3 });
  },
};
const kept = new Map();
export function harbourPart(kind) {
  if (!kept.has(kind)) { const g = new Geo(850 + Object.keys(PARTS).indexOf(kind)); PARTS[kind](g); kept.set(kind, g.build()); }
  return kept.get(kind);
}
export const HARBOUR_PARTS = Object.keys(PARTS);

// How high a jetty's deck lies `o` tiles out along it, over ground that is `y0` at its landward end: down a ramp, and level from there.
export const jettyY = (p, y0, o) => { const len = Math.hypot(p.x1 - p.x0, p.z1 - p.z0), run = Math.min(len - 0.6, Math.max(0.7, Math.abs(y0 - JETTY) * 2.2)); return lerp(y0 + 0.05, JETTY, Math.min(1, Math.max(0, o / run))); };
