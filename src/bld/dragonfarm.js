// A stone brood oven with a basket of woven hazel above it. The keeper's
// lookout and tack room leave the whole east side open for the first flight.
import { Geo, V } from '../geo.js';
import { ST, TAU, OAK, DRESSED, shade, pennant, heaterShield, door, windowAt, barrel, crate, ladder, fence, trough } from '../kit.js';
import { coneRoof, roundStone, brazier } from './civic.js';
import { LIV } from './livery.js';
import { NEST } from '../dragons.js';

const brass = '#f0b951', iron = '#383b42', ember = '#ff6c18';
function oven(g) {
  g.push({ x: NEST.x, z: NEST.z });
  g.stage(ST.base);
  roundStone(g, 0, 0, 0, 1.08, 0.24, { size: 1.35, r1: 0.98 });
  g.stage(ST.walls);
  roundStone(g, 0, 0.24, 0, 0.96, 0.38, { size: 1.13, r1: 0.89 });
  g.mat('iron', iron).cyl(0, 0.6, 0, 1.07, 0.95, 0.08, { seg: 32 });
  g.mat('paint', brass).cyl(0, 0.673, 0, 1.064, 1.074, 0.035, { seg: 32 });
  for (let i = 0; i < 12; i++) {
    g.push({ ry: i * TAU / 12 });
    g.mat('iron', iron).box(0, 0.16, 0.963, 0.226, 0.35, 0.08, { rx: -0.22 });
    g.mat('glow', ember).box(0, 0.19, 1.006, 0.182, 0.27, 0.018, { rx: -0.22 });
    for (const dx of [-0.05, 0, 0.05]) g.mat('iron', iron).box(dx, 0.17, 1.022, 0.019, 0.312, 0.021, { rx: -0.22 });
    g.mat('paint', brass).sphere(0, 0.573, 0.952, 0.041, { seg: 8 });
    g.pop();
  }
  g.stage(ST.upper);
  g.mat('thatch', '#ba6b36').cyl(0, 0.7, 0, 0.97, 1, NEST.y - 0.7, { seg: 30 });
  for (let i = 0; i < 42; i++) {
    g.push({ ry: i * TAU / 42 });
    g.mat('wood', OAK).rod(V(0, 0.705, 0.93), V(0.055, 1.015 + g.rng() * 0.12, 1.05), 0.036, 0.025, { seg: 5 });
    for (let j = 0; j < 4; j++) {
      const y = 0.727 + j * 0.077, r = 0.95 + j * 0.021;
      const k = i % 2 ? 1 : -1;
      g.mat('wood', shade(j % 2 ? '#ca8a45' : '#8b4c28', 0.82 + g.rng() * 0.52));
      g.rod(V(-0.095, y, r + k * 0.04), V(0.093, y + 0.021, r - k * 0.04), 0.036, 0.038, { seg: 6 });
    }
    g.pop();
  }
  // Curved wisps lie in the bowl, with a higher rim of loose straw around
  // the clutch. Short broken stems catch the light between the longer ones.
  for (let k = 0; k < 175; k++) {
    const a = g.rng() * TAU, r = Math.sqrt(g.rng()) * 0.937;
    const h = NEST.y + 0.012 + 0.093 * r ** 3 + 0.036 * g.rng(), length = 0.108 + g.rng() * 0.297;
    g.push({ ry: a });
    g.mat('wood', shade(k % 3 ? '#dda04f' : '#eabe62', 0.62 + g.rng() * 0.57));
    g.rod(V(-length, h - 0.016, r - 0.076), V(0, h, r), 0.009, 0.018, { seg: 4 });
    g.rod(V(0, h, r), V(length * 0.816, h + 0.077 * g.rng(), r - 0.063), 0.018, 0.004, { seg: 4 });
    g.pop();
  }
  // A crown of swept, brass-capped horn rests round the back of the basket.
  for (let i = -3; i <= 3; i++) {
    g.push({ ry: Math.PI + i * 0.38 });
    const v = 1.48 - Math.abs(i) * 0.13;
    g.mat('paint', LIV.main).rod(V(0, 0.62, 1), V(0, 1.01, 1.089), 0.055, 0.087);
    g.mat('paint', brass).rod(V(0, 0.98, 1.085), V(0, 1.06, 1.1), 0.108, 0.095);
    g.mat('leather', '#ffdf9e').rod(V(0, 1.06, 1.1), V(0, v, 1.23), 0.076, 0.003);
    g.pop();
  }
  g.pop();
}

function lookout(g) {
  g.push({ x: -1.125, z: -0.32 });
  g.stage(ST.base);
  roundStone(g, 0, 0, 0, 0.778, 0.276, { size: 1.32, r1: 0.68 });
  g.stage(ST.walls);
  roundStone(g, 0, 0.276, 0, 0.68, 0.9, { size: 1.1, r1: 0.612 });
  door(g, 0, 0.026, 0.735, 'f', 0.362, 0.629, { paint: LIV.main, arch: 0.142, frame: 'stone', grille: true });
  g.stage(ST.upper);
  g.mat('wood', OAK).cyl(0, 1.154, 0, 0.817, 0.711, 0.125, { seg: 12 });
  g.mat('plaster', '#ffdf9f').cyl(0, 1.274, 0, 0.686, 0.686, 0.64, { seg: 12 });
  for (let i = 0; i < 12; i++) {
    g.push({ ry: i * TAU / 12 });
    g.mat('wood', OAK).beam(V(0, 0.88, 0.603), V(0, 1.187, 0.787), 0.071, 0.084);
    g.box(0, 1.265, 0.688, 0.064, 0.764, 0.082);
    g.push({ ry: TAU / 24 });
    windowAt(g, 0, 1.397, 0.668, 'f', 0.146, 0.292);
    g.mat('paint', i % 2 ? LIV.main : LIV.trim).box(0, 1.2, 0.789, 0.391, 0.079, 0.037);
    g.pop().pop();
  }
  g.mat('wood', OAK).cyl(0, 1.873, 0, 0.835, 0.724, 0.105, { seg: 12 });
  g.stage(ST.roof);
  coneRoof(g, 0, 1.979, 0, 0.79, 1.145, 'shingle', { n: 12, tint: LIV.roof, over: 0.1, finial: brass });
  for (let i = 0; i < 6; i++) {
    g.push({ ry: i * TAU / 6 });
    g.mat('paint', brass).rod(V(0, 1.863, 0.93), V(0, 3.16, 0), 0.021, 0.013);
    g.sphere(0, 1.871, 0.927, 0.043, { seg: 7 });
    g.pop();
  }
  g.stage(ST.fit);
  pennant(g, 0, 3.15, 0, 0.796, { len: 1.23, fh: 0.269, ry: 0.21, color: LIV.main, trim: LIV.trim });
  // The guild sign, a gilt egg between two wings.
  heaterShield(g, 0, 0.993, 0.691, 'f', 0.368, { kind: 'plain', field: LIV.main, charge: brass });
  g.mat('paint', brass).sphere(0, 1.021, 0.75, 0.09, { sy: 1.39, sz: 0.7 });
  for (const sign of [-1, 1]) for (let i = 0; i < 3; i++) {
    g.rod(V(sign * 0.061, 1.047 - 0.048 * i, 0.747), V(sign * (0.344 - i * 0.044), 1.182 - i * 0.087, 0.709), 0.034, 0.004);
  }
  g.pop();
}

export function dragonfarm() {
  const g = new Geo(405);
  g.stage(ST.base).mat('rock', '#94856f').box(0, -0.035, 0, 3.88, 0.059, 2.91);
  lookout(g);
  oven(g);
  g.stage(ST.fit);
  for (const x of [-1.87, 1.86]) {
    fence(g, V(x, 0.026, -1.401), V(x, 0.026, 1.31));
    g.mat('rock', DRESSED).box(x, 0, 1.32, 0.189, 0.461, 0.197);
    brazier(g, x, 0.461, 1.32, 1.32);
  }
  for (const dx of [-1, 1]) fence(g, V(dx * 1.825, 0.026, 1.371), V(dx * 0.54, 0.026, 1.371));
  fence(g, V(-1.88, 0.026, -1.392), V(1.87, 0.026, -1.392));
  ladder(g, V(-0.284, 0.025, 1.047), V(0.026, 0.987, 0.865), 0.164);
  trough(g, -1.068, 0.03, 1.139, { ry: -0.12 });
  barrel(g, -1.616, 0.03, 0.789);
  for (let j = 0; j < 3; j++) crate(g, -0.34 + 0.29 * (j % 2), 0.029 + (j >> 1) * 0.241, -1.096, { ry: -0.057 });
  return { parts: g.build({ grime: 0.27 }), height: 3.956, smoke: [1.43, 0.98, -0.47] };
}
