// The keep and the great round tower: the two strongest things in a castle. Both are built in the livery of
// whoever raises them (see livery.js). Models are centred on the origin, front towards +z; 1 unit = 3.5 m.
import { Geo, V } from '../geo.js';
import {
  HP, TAU, OAK, IRON, FACE, ST, STONES, DRESSED, MORTAR, shade,
  stoneWall, door, windowAt, timberBox, plankBox, leanRoof, chimney, banner, pennant, wallBanner, heaterShield, barrel, crate, sack,
} from '../kit.js';
import { stoneBox, hipRoof, parapet, roundStone, coneRoof, brazier, shieldOn } from './civic.js';
import { LIV } from './livery.js';

const stone = (g) => STONES[Math.floor(g.rng() * STONES.length)];

// ---------------------------------------------------------------- pieces ----

// A battered plinth: (w, d) at its head, spreading by `out` each way at the foot. Rubble laid on the slope,
// great dressed stones up the corners. (Its head is left open: whatever stands on it closes it.)
function batter(g, cx, y0, cz, w, d, h, out, size = 1.5) {
  const a = Math.atan2(out, h), sl = Math.hypot(out, h);
  for (const f of ['f', 'r', 'b', 'l']) {
    const fb = f === 'f' || f === 'b', fw = fb ? w : d, fd = fb ? d : w;
    g.push({ x: cx, y: y0, z: cz, ry: FACE[f] });
    g.mat('plaster', MORTAR).poly([V(-fw / 2 - out, 0, fd / 2 + out), V(fw / 2 + out, 0, fd / 2 + out), V(fw / 2, h, fd / 2), V(-fw / 2, h, fd / 2)]);
    g.push({ z: fd / 2 + out, rx: -a });
    let y = 0;
    while (y < sl - 0.015) {
      let ch = (0.1 + g.rng() * 0.035) * size;
      if (sl - y - ch < 0.06 * size) ch = sl - y;
      const half = fw / 2 + out * (1 - (y + ch) / sl) - 0.05;
      let x = -half;
      while (x < half - 0.01) {
        let len = (0.12 + g.rng() * 0.16) * size;
        if (half - x - len < 0.08 * size) len = half - x;
        g.mat('rock', stone(g)).box(x + len / 2, y + 0.006, g.rng() * 0.03 - 0.028, len - 0.012, ch - 0.012, 0.07, { rz: (g.rng() - 0.5) * 0.03 });
        x += len;
      }
      y += ch;
    }
    g.pop().pop();
  }
  const n = Math.max(2, Math.round(h / 0.14));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < n; i++) {
    const s = i % 2 ? 0.17 : 0.2, in_ = s / 2 - 0.022;
    const at = (k) => V(cx + sx * (w / 2 + out * (1 - k) - in_), y0 + h * k, cz + sz * (d / 2 + out * (1 - k) - in_));
    g.mat('rock', i % 2 ? DRESSED : '#cfc7b2').beam(at(i / n), at((i + 1) / n - 0.012 / h), s, s);
  }
}

// The head of a square tower, thrown out on corbels with murder-holes between them: the wall's own head is at
// y, the paved floor of the gallery 0.06 above it, and battlements stand round that.
function machicolated(g, cx, y, cz, w, d, out, o = {}) {
  const steps = o.steps || 3, sh = 0.07;
  for (const f of ['f', 'r', 'b', 'l']) {
    const fb = f === 'f' || f === 'b', fw = fb ? w : d, fd = fb ? d : w;
    g.push({ x: cx, y, z: cz, ry: FACE[f] }).push({ z: fd / 2 });
    const n = Math.max(3, Math.round(fw / 0.2));
    for (let i = 0; i < n; i++)
      for (let k = 0; k < steps; k++) {
        const dk = out * (1 - (k * 0.9) / steps) + 0.02;
        g.mat('rock', k % 2 ? '#cbc3ae' : DRESSED).box(-fw / 2 + 0.07 + (i * (fw - 0.14)) / (n - 1), -(sh + 0.005) * (k + 1), dk / 2 - 0.02, 0.085, sh, dk);
      }
    for (let k = 0; k < steps; k++) {
      const dk = out * 1.42 * (1 - (k * 0.9) / steps) + 0.03;
      g.mat('rock', k % 2 ? '#cbc3ae' : DRESSED).box(fw / 2 + (dk / 2 - 0.03) * 0.707, -(sh + 0.005) * (k + 1), (dk / 2 - 0.03) * 0.707, 0.085, sh, dk, { ry: Math.PI / 4 });
    }
    g.mat('rock', '#3a3632').box(0, -0.02, out / 2, fw, 0.02, out - 0.02); // the shadowed slots between the corbels
    g.pop().pop();
  }
  const gw = w + 2 * out, gd = d + 2 * out, nf = Math.max(3, Math.round((gw - 0.2) / 0.17));
  g.mat('rock', DRESSED).box(cx, y, cz, gw, 0.05, gd);
  for (let i = 0; i < nf; i++) g.mat('rock', STONES[(i * 3) % STONES.length]).box(cx - gw / 2 + 0.1 + (i + 0.5) * ((gw - 0.2) / nf), y + 0.05, cz, (gw - 0.2) / nf - 0.006, 0.012, gd - 0.2);
  parapet(g, cx, y + 0.05, cz, gw, gd, { t: 0.1, h: o.h ?? 0.11, mh: o.mh ?? 0.14 });
}

// A timber fighting gallery jettied out round the head of a square turret w wide (its wall-head at y).
function hoarding(g, x, y, z, w, hh, board) {
  const hw = w + 0.22;
  g.mat('wood', OAK);
  for (let i = 0; i < 4; i++) {
    const q = -hw / 2 + 0.05 + (i * (hw - 0.1)) / 3;
    g.box(x + q, y - 0.05, z, 0.045, 0.05, hw, { grain: 2 });
    g.box(x, y - 0.052, z + q, hw, 0.05, 0.045, { grain: 0 });
  }
  for (const s of [-1, 1]) for (const q of [-0.16, 0.16]) {
    g.beam(V(x + q, y - 0.3, z + s * w / 2), V(x + q, y - 0.05, z + s * (hw / 2 - 0.03)), 0.035, 0.035);
    g.beam(V(x + s * w / 2, y - 0.3, z + q), V(x + s * (hw / 2 - 0.03), y - 0.05, z + q), 0.035, 0.035);
  }
  plankBox(g, x, y, z, hw, hh, hw, { tint: board });
  g.mat('wood', '#1c1712');
  for (const f of ['f', 'r', 'b', 'l']) {
    g.push({ x, y, z, ry: FACE[f] });
    for (const sx of [-1, 1]) g.box(sx * 0.19, 0.08, hw / 2 + 0.006, 0.026, 0.12, 0.012);
    g.pop();
  }
  return hw;
}

// Dressed stones up one corner of a wall: (x, z) is the corner itself and (sx, sz) the way it points.
function quoins(g, x, y0, z, sx, sz, h, size = 1.2) {
  const n = Math.max(1, Math.round(h / (0.118 * size))), hq = h / n;
  g.mat('rock', DRESSED);
  for (let i = 0; i < n; i++) {
    const long = (i + (sx * sz > 0 ? 0 : 1)) % 2 === 0, a = long ? 0.16 : 0.1, b = long ? 0.1 : 0.16;
    g.box(x + sx * (0.034 - a / 2), y0 + i * hq + 0.004, z + sz * (0.034 - b / 2), a, hq - 0.01, b);
  }
}

// Arrow slits round a drum: [bearing, height] each, with the holes to leave for them.
const slitHoles = (slits) => slits.map(([a, y]) => ({ a, w: 0.17, y0: y - 0.05, y1: y + 0.28 }));
function slitsOn(g, cx, cz, slits, rAt) {
  for (const [a, y] of slits) {
    g.push({ x: cx, y: 0, z: cz, ry: a });
    windowAt(g, 0, y, rAt(y) + 0.004, 'f', 0.06, 0.22, { stone: true });
    g.pop();
  }
}

// Round shot heaped ready.
function shot(g, x, y, z, r = 0.04) {
  for (const [ox, oy, oz] of [[0, 0, 0], [2, 0, 0.2], [1, 0, 1.8], [-0.9, 0, 1.6], [1, 1.45, 0.9], [0.1, 1.45, 0.9]])
    g.mat('rock', '#cfc9ba').sphere(x + ox * r, y + r * 0.95 + oy * r, z + oz * r, r, { seg: 7, rings: 5 });
}

// ------------------------------------------------------------------ keep ----

export function keep() {
  const g = new Geo(311);
  const { main: MAIN, trim: TRIM, alt: ALT, roof: ROOF } = LIV;
  const DOOR = shade(ALT, 0.76), BOARD = '#a07c54', CREAM = '#f4e2b8';
  // the donjon: a great lower stage, and an upper one set back behind a wall-walk
  const zc = -0.2, W1 = 2.16, D1 = 2.06, ph = 0.5, y1 = 2.8, W2 = 1.62, D2 = 1.56, y2 = 4.51, out = 0.13;
  const front = zc + D1 / 2, back = zc - D1 / 2;
  // a turret clasps each corner, standing a little proud of the walls
  const tw = 0.5, tp = 0.06, tx = W1 / 2 - tw / 2 + tp, tzf = front - tw / 2 + tp, tzb = back + tw / 2 - tp;
  const frT = 3.5, blT = 3.3, brT = 5.1;
  // the forebuilding, with the great door
  const fw = 1.0, fd = 0.5, fz = front + fd / 2 - 0.02, ff = fz + fd / 2, fb = 0.13, fH = 2.0;
  const dw = 0.5, dh = 0.78, dr = 0.19;

  g.stage(ST.base);
  batter(g, 0, 0, zc, W1 + 2 * tp + 0.02, D1 + 2 * tp + 0.02, ph, 0.1, 1.6);
  g.mat('rock', DRESSED).box(0, ph - 0.035, zc, W1 + 2 * tp + 0.05, 0.04, D1 + 2 * tp + 0.05);
  stoneWall(g, 0, 0, fz + 0.02, fw + 0.1, fb, fd + 0.04, { size: 1.5, quoins: false, skip: ['b'] });
  for (let i = 0; i < 3; i++) g.mat('rock', ['#a9a394', '#b9b3a2', '#c6c0ae'][i]).box(0, 0, ff + 0.04 + (0.12 - i * 0.04) / 2, 0.9 - i * 0.1, 0.035 * (i + 1), 0.12 - i * 0.04);

  // lower stage (the turrets hide the ends of each face, the forebuilding the middle of the front)
  g.stage(ST.walls);
  const h1 = y1 - ph, cut = tw - tp - 0.02;
  const ends = (face, half) => [{ face, x0: -half, x1: -half + cut, y0: 0, y1: h1 }, { face, x0: half - cut, x1: half, y0: 0, y1: h1 }];
  const slit = (face, x, y, w = 0.07, h = 0.24) => ({ face, x, y, w, h });
  stoneBox(g, 0, ph, zc, W1, h1, D1, { size: 1.5, quoins: false, holes: [
    ...ends('f', W1 / 2), ...ends('b', W1 / 2), ...ends('r', D1 / 2), ...ends('l', D1 / 2),
    { face: 'f', x0: -fw / 2 + 0.04, x1: fw / 2 - 0.04, y0: 0, y1: fH - ph - 0.02 },
  ] }, [
    slit('r', -0.28, 1.56, 0.09, 0.34), slit('r', 0.28, 1.56, 0.09, 0.34), slit('l', -0.28, 1.56, 0.09, 0.34), slit('l', 0.28, 1.56, 0.09, 0.34),
    slit('b', 0, 1.56, 0.09, 0.34),
  ]);
  g.mat('rock', DRESSED).box(0, 1.8, zc, W1 + 0.08, 0.045, D1 + 0.08);
  // a corner turret: square to the wall-walk, and (but for the stair turret) on up to its own height
  const turret = (sx, sz, top, low, high) => {
    const x = sx * tx, z = sz > 0 ? tzf : tzb, corners = [[sx, sz], [-sx, sz], [sx, -sz]];
    g.stage(ST.walls);
    stoneBox(g, x, ph, z, tw, h1, tw, { size: 1.3, quoins: false, skip: [sx > 0 ? 'l' : 'r', sz > 0 ? 'b' : 'f'] }, low);
    for (const [qx, qz] of corners) quoins(g, x + (qx * tw) / 2, ph, z + (qz * tw) / 2, qx, qz, h1, 1.3);
    if (top > y1) {
      g.stage(ST.upper);
      stoneBox(g, x, y1, z, tw, top - y1, tw, { size: 1.3, quoins: false }, high);
      for (const [qx, qz] of corners) quoins(g, x + (qx * tw) / 2, y1, z + (qz * tw) / 2, qx, qz, top - y1, 1.3);
    }
  };
  turret(-1, 1, 0, [slit('f', 0, 0.9), slit('l', 0, 1.6)]);
  turret(1, 1, frT, [slit('f', 0, 1.5), slit('r', 0, 0.9)], [slit('f', 0, 0.2, 0.06, 0.2)]);
  turret(-1, -1, blT, [slit('l', 0, 1.2)], []);
  turret(1, -1, brT, [slit('r', 0, 1.5)], [slit('r', 0, 0.6), slit('r', 0, 1.7), slit('f', 0.05, 1.75, 0.06, 0.2), slit('b', 0, 1.2)]);
  // forebuilding and gate
  g.stage(ST.walls);
  stoneBox(g, 0, fb, fz, fw, fH - fb, fd, { size: 1.25, skip: ['b'], holes: [
    { face: 'f', arch: true, cx: 0, hs: dh - dr, a: dw / 2 + 0.085, b: dr + 0.085 },
  ] }, [slit('r', 0, 0.8, 0.06, 0.22), slit('l', 0, 0.8, 0.06, 0.22)]);
  door(g, 0, fb, ff + 0.004, 'f', dw, dh, { double: true, paint: DOOR, arch: dr, frame: 'stone', steps: false });
  g.stage(ST.fit).mat('iron', '#8a8c90');
  for (const yy of [0.08, 0.36, 0.5]) for (const xx of [-0.2, -0.13, -0.06, 0.06, 0.13, 0.2]) g.sphere(xx, fb + yy, ff + 0.036, 0.011, { seg: 5, rings: 3 });
  g.mat('iron', '#34363b');
  for (let k = -3; k <= 3; k++) {
    const px = k * 0.066, top = fb + dh - dr + dr * Math.sqrt(1 - (px / (dw / 2)) ** 2), y0 = fb + dh - dr + 0.035;
    if (top - y0 > 0.02) g.box(px, y0, ff + 0.046, 0.016, top - y0, 0.014);
    g.cone(0, 0, 0, 0.012, 0.04, { x: px, y: y0 - 0.018, z: ff + 0.046, rx: Math.PI, seg: 4 });
  }
  g.box(0, fb + dh - dr + 0.07, ff + 0.05, dw - 0.06, 0.016, 0.012);

  // upper works
  g.stage(ST.upper);
  g.mat('rock', DRESSED).box(0, fH, fz, fw + 0.07, 0.04, fd + 0.07);
  parapet(g, 0, fH + 0.04, fz, fw + 0.08, fd + 0.08, { t: 0.1 });
  g.mat('rock', DRESSED).box(0, y1, zc, W1 + 0.07, 0.04, D1 + 0.07);
  parapet(g, 0, y1 + 0.04, zc, W1 + 0.08, D1 + 0.08, { t: 0.11 });
  const hy = y1 + 0.04, h2 = y2 - hy;
  stoneBox(g, 0, hy, zc, W2, h2, D2, { size: 1.5, quoins: false }, [
    slit('f', -0.4, 0.72, 0.09, 0.34), slit('f', 0.4, 0.72, 0.09, 0.34),
    slit('r', -0.28, 0.72, 0.09, 0.34), slit('r', 0.28, 0.72, 0.09, 0.34),
    slit('l', -0.28, 0.72, 0.09, 0.34), slit('l', 0.28, 0.72, 0.09, 0.34), slit('b', 0, 0.72, 0.09, 0.34),
  ]);
  quoins(g, W2 / 2, frT, zc + D2 / 2, 1, 1, y2 - 0.22 - frT, 1.4);
  quoins(g, -W2 / 2, blT, zc - D2 / 2, -1, -1, y2 - 0.22 - blT, 1.4);
  g.mat('rock', DRESSED).box(0, hy + 0.44, zc, W2 + 0.08, 0.045, D2 + 0.08);
  machicolated(g, 0, y2, zc, W2, D2, out);
  // the low turret at the back keeps a watch fire; the tall one flies the second flag
  g.mat('rock', DRESSED).box(-tx, blT, tzb, tw + 0.07, 0.04, tw + 0.07);
  parapet(g, -tx, blT + 0.04, tzb, tw + 0.08, tw + 0.08, { t: 0.09 });
  machicolated(g, tx, brT, tzb, tw, tw, 0.06, { steps: 2, h: 0.09, mh: 0.12 });
  // the stair turret: round above the wall-walk, the tallest thing in the castle
  const rr = 0.3, rT = 5.55, rx = -tx, rz = tzf, spire = 1.02;
  const rs = [[0.5, 3.3], [-1.2, 3.85], [0.2, 4.4], [-0.9, 4.95], [1.1, 5.0]];
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    g.mat('rock', i % 2 ? DRESSED : '#cbc3ae').box(rx + Math.sin(a) * (rr - 0.03), y1 - 0.1, rz + Math.cos(a) * (rr - 0.03), 0.06, 0.1, 0.1, { ry: a });
  }
  g.mat('rock', DRESSED).cyl(rx, y1, rz, rr + 0.025, rr + 0.025, 0.05, { seg: 20 });
  roundStone(g, rx, y1 + 0.05, rz, rr, rT - y1 - 0.05, { size: 1.15, holes: [...slitHoles(rs), { a: 0.75 * Math.PI, w: 0.36, y0: y1, y1: y2 - 0.3 }] });
  slitsOn(g, rx, rz, rs, () => rr);
  {
    const n = 12, R = rr + 0.06, da = TAU / n, rc = (R - 0.04) * Math.cos(da / 2), len = 2 * R * Math.sin(da / 2);
    for (let i = 0; i < n * 2; i++) {
      const a = (i * da) / 2;
      g.mat('rock', i % 2 ? DRESSED : '#cbc3ae').box(rx + Math.sin(a) * (rr + 0.024), rT - 0.09, rz + Math.cos(a) * (rr + 0.024), 0.05, 0.09, 0.13, { ry: a });
    }
    g.mat('rock', DRESSED).cyl(rx, rT, rz, R + 0.01, R + 0.01, 0.045, { seg: n * 2 });
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) * da, px = rx + Math.sin(a) * rc, pz = rz + Math.cos(a) * rc;
      g.mat('rock', STONES[(i * 3 + 1) % STONES.length]).box(px, rT + 0.045, pz, len, 0.09, 0.08, { ry: a });
      if (i % 2 === 0) g.mat('rock', STONES[(i * 3 + 2) % STONES.length]).box(px, rT + 0.135, pz, len * 0.86, 0.12, 0.088, { ry: a });
    }
  }
  // a hoarding round the head of the turret by the gate
  g.stage(ST.frame);
  const hh = 0.26, hw = hoarding(g, tx, frT, tzf, tw, hh, BOARD);

  // the lord's lodging on the roof, timber-framed under slate
  const py = y2 + 0.062, cx = 0.05, cw = 0.98, cd = 0.9, chh = 0.42, rise = 0.86;
  g.stage(ST.upper);
  timberBox(g, cx, py, zc, cw, chh, cd, { plaster: CREAM, studs: 0.33 });
  for (const sx of [-1, 1]) windowAt(g, cx + sx * 0.26, py + 0.18, zc + cd / 2 + 0.014, 'f', 0.12, 0.14, { shutters: false });
  windowAt(g, cx + cw / 2 + 0.014, py + 0.18, zc, 'r', 0.12, 0.14, { shutters: false });
  hipRoof(g, cx, py + chh, zc, cw, cd, rise, 'shingle', { tint: ROOF, over: 0.1, finial: TRIM });
  chimney(g, cx + 0.3, py + chh + 0.1, zc - 0.22, 0.17, 0.74);
  hipRoof(g, tx, frT + hh, tzf, hw, hw, 0.56, 'roofTile', { over: 0.04, finial: TRIM });
  // a tiled pentice over the forebuilding
  const ly = fH + 0.58, run = fd - 0.16, drop = 0.44, lw = fw - 0.14;
  leanRoof(g, 0, ly, front + 0.03, 'f', lw, Math.hypot(run, drop), Math.atan2(drop, run), 'roofTile', {});
  g.stage(ST.frame);
  for (const sx of [-1, 1]) g.mat('planks', BOARD).poly([V(sx * (lw / 2 - 0.03), fH + 0.04, front), V(sx * (lw / 2 - 0.03), ly - 0.03, front), V(sx * (lw / 2 - 0.03), ly - drop - 0.03, front + run)], { grain: 1 });
  coneRoof(g, rx, rT + 0.07, rz, rr - 0.02, spire, 'shingle', { tint: ROOF, n: 10, over: 0.02, finial: TRIM });
  pennant(g, rx, rT + 0.07 + spire + 0.08, rz, 0.66, { len: 0.9, fh: 0.19, ry: 0.28, color: MAIN, trim: TRIM });
  banner(g, tx, brT + 0.06, tzb, 0.9, { ry: 0.3, color: ALT, trim: TRIM });

  // colours and arms
  g.stage(ST.fit);
  const zf = zc + D2 / 2;
  wallBanner(g, 0, y2 - 0.34, zf + 0.05, 'f', 0.42, 1.22, { color: MAIN, trim: TRIM, emblem: 'disc' });
  wallBanner(g, W2 / 2 + 0.05, y2 - 0.36, zc, 'r', 0.24, 0.86, { color: ALT, trim: TRIM, emblem: 'diamond' });
  wallBanner(g, -W2 / 2 - 0.05, y2 - 0.36, zc, 'l', 0.24, 0.86, { color: ALT, trim: TRIM, emblem: 'diamond' });
  const arms = [[MAIN, 'pale'], [ALT, 'cross'], [TRIM, 'chief'], [MAIN, 'fess'], [ALT, 'pale']];
  arms.forEach(([col, kind], i) => heaterShield(g, (i - 2) * 0.36, y2 + 0.075, zf + out + 0.004, 'f', 0.13, { field: col, charge: col === TRIM ? MAIN : TRIM, kind }));
  for (const s of [-1, 1]) [-0.4, 0, 0.4].forEach((o, i) => {
    const [col, kind] = arms[(i + (s > 0 ? 1 : 3)) % 5];
    heaterShield(g, s * (W2 / 2 + out + 0.004), y2 + 0.075, zc + o, s > 0 ? 'r' : 'l', 0.13, { field: col, charge: col === TRIM ? MAIN : TRIM, kind });
  });
  wallBanner(g, 0, y2 - 0.36, zc - D2 / 2 - 0.05, 'b', 0.24, 0.86, { color: MAIN, trim: TRIM, emblem: 'disc' });
  heaterShield(g, 0, 1.36, ff + 0.045, 'f', 0.22, { field: MAIN, charge: TRIM, kind: 'cross' });
  for (const sx of [-1, 1]) wallBanner(g, sx * 0.34, 1.84, ff + 0.045, 'f', 0.13, 0.66, { color: sx < 0 ? MAIN : ALT, trim: TRIM, emblem: 'diamond' });
  heaterShield(g, W1 / 2 + 0.045, 2.32, zc, 'r', 0.17, { field: MAIN, charge: TRIM, kind: 'pale' });
  heaterShield(g, -W1 / 2 - 0.045, 2.32, zc, 'l', 0.17, { field: MAIN, charge: TRIM, kind: 'fess' });
  for (const [f, col] of [['f', MAIN], ['r', ALT]]) {
    g.push({ x: tx, y: frT + 0.13, z: tzf, ry: FACE[f] });
    shieldOn(g, 0, 0, hw / 2 + 0.014, 'f', col, TRIM, 0.07);
    g.pop();
  }
  // watch fires, and the garrison's stores in the yard
  brazier(g, -tx, blT + 0.04, tzb, 1.1);
  for (const sx of [-1, 1]) brazier(g, sx * 0.68, 0, ff + 0.04, 1.05);
  barrel(g, 1.02, 0, 1.2); barrel(g, 1.19, 0, 1.3, { s: 0.9 });
  crate(g, 1.3, 0, 1.08, { ry: 0.3, s: 0.85 });
  shot(g, -1.1, 0, 1.2, 0.045);
  crate(g, -1.3, 0, 1.0, { ry: -0.25, s: 0.9 });
  sack(g, -0.95, 0, 1.36, { ry: 0.6 }); sack(g, -1.32, 0, 1.22, { lying: true, ry: 1.3 });
  return { parts: g.build({ grime: 0.25 }), height: py + chh + rise, smoke: [cx + 0.3, py + chh + 0.1 + 0.74 + 0.15, zc - 0.22] };
}

// ----------------------------------------------------------- great tower ----

export function bastion() {
  const g = new Geo(312);
  const { main: MAIN, trim: TRIM, alt: ALT, roof: ROOF } = LIV;
  // the drum: 0.95 at the foot and never under 0.9 below the wall-walks that meet it, whichever way they come
  const R0 = 0.94, Ra = 0.914, hF = 0.4, R1 = 0.908, hA = 2.0, R2 = 0.87, yB = 2.86, yC = 3.555, out = 0.09;
  const rAt = (y) => (y < hF ? R0 + (Ra - R0) * (y / hF) : y < hA ? Ra + (R1 - Ra) * ((y - hF) / (hA - hF)) : R2);
  const E = Math.PI / 8; // slits low down stand between the eight ways a wall may come
  const low = [[E, 0.5], [3 * E, 0.85], [5 * E, 1.2], [7 * E, 1.55], [-E, 1.2], [-3 * E, 1.55], [-5 * E, 0.5], [-7 * E, 0.85]];
  const mid = [[-0.62, 2.22], [0.92, 2.46], [2.5, 2.22], [-2.2, 2.46]];
  const holes = slitHoles([...low, ...mid]);
  const dw = 0.19, dh = 0.44, dhole = { a: 0, w: dw + 0.2, y0: 0, y1: dh + 0.08 };

  g.stage(ST.base);
  roundStone(g, 0, 0, 0, R0, hF, { size: 1.5, r1: Ra, holes: [dhole] });
  g.mat('rock', DRESSED).cyl(0, hF, 0, Ra + 0.012, Ra + 0.016, 0.035, { seg: 32 });
  g.stage(ST.walls);
  roundStone(g, 0, hF + 0.035, 0, Ra, hA - hF - 0.035, { size: 1.4, r1: R1, holes: [...holes, dhole] });
  door(g, 0, 0, R0 - 0.022, 'f', dw, dh, { paint: shade(ALT, 0.76), arch: 0.075, frame: 'stone', steps: false, grille: true });
  g.mat('rock', '#b9b3a2').box(0, 0, R0 + 0.012, dw + 0.12, 0.022, 0.07);
  g.mat('rock', DRESSED).cyl(0, hA, 0, R1 + 0.03, R1 + 0.03, 0.05, { seg: 32 });
  g.stage(ST.upper);
  roundStone(g, 0, hA + 0.05, 0, R2, yB - hA - 0.05, { size: 1.35, holes });
  g.mat('rock', DRESSED).cyl(0, yB, 0, R2 + 0.03, R2 + 0.03, 0.045, { seg: 32 });
  roundStone(g, 0, yB + 0.045, 0, R2, yC - yB - 0.045, { size: 1.35 });
  slitsOn(g, 0, 0, [...low, ...mid], rAt);

  // the crown: a gallery on a ring of corbels, murder-holes between them
  const R = R2 + out, n = 24, da = TAU / n, t = 0.1, hP = 0.1, mh = 0.14;
  for (let i = 0; i < n; i++) {
    const a = i * da;
    for (let k = 0; k < 3; k++) {
      const dk = out * (1 - k * 0.3) + 0.03, rc = R2 + dk / 2 - 0.02;
      g.mat('rock', k % 2 ? '#cbc3ae' : DRESSED).box(Math.sin(a) * rc, yC - 0.075 * (k + 1), Math.cos(a) * rc, 0.085, 0.07, dk, { ry: a });
    }
  }
  g.mat('rock', '#3a3632').cyl(0, yC - 0.02, 0, R - 0.015, R - 0.015, 0.02, { seg: n * 2 });
  g.mat('rock', DRESSED).cyl(0, yC, 0, R + 0.01, R + 0.01, 0.045, { seg: n * 2 });
  const yP = yC + 0.045, rcp = (R - t / 2) * Math.cos(da / 2), len = 2 * R * Math.sin(da / 2);
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * da, px = Math.sin(a) * rcp, pz = Math.cos(a) * rcp;
    g.mat('rock', STONES[(i * 3 + 1) % STONES.length]).box(px, yP, pz, len, hP, t, { ry: a });
    if (i % 2 === 0) g.mat('rock', STONES[(i * 3 + 2) % STONES.length]).box(px, yP + hP, pz, len * 0.84, mh, t + 0.008, { ry: a });
  }
  // the turret within the wall-walk
  const ri = 0.5, hT = 0.74, wn = [1.0, -1.1, 2.3, -2.4];
  for (const [rad, cnt, dep] of [[0.6, 16, 0.2], [0.775, 22, 0.15]])
    for (let i = 0; i < cnt; i++) {
      const a = (i * TAU) / cnt + rad;
      g.mat('rock', stone(g)).box(Math.sin(a) * rad, yP, Math.cos(a) * rad, (TAU * (rad - dep / 2)) / cnt - 0.008, 0.012, dep - 0.008, { ry: a });
    }
  roundStone(g, 0, yP, 0, ri, hT, { size: 1.1, holes: [{ a: 0, w: 0.3, y0: yP, y1: yP + 0.44 }, ...wn.map((a) => ({ a, w: 0.19, y0: yP + 0.24, y1: yP + 0.58 }))] });
  door(g, 0, yP + 0.012, ri + 0.004, 'f', 0.17, 0.36, { paint: MAIN, frame: 'timber', arch: 0.05, steps: false });
  for (const a of wn) {
    g.push({ ry: a });
    windowAt(g, 0, yP + 0.3, ri + 0.004, 'f', 0.07, 0.2, { stone: true });
    g.pop();
  }
  g.mat('rock', DRESSED).cyl(0, yP + hT, 0, ri + 0.035, ri + 0.035, 0.04, { seg: 24 });
  const yr = yP + hT + 0.04, rise = 1.42;
  coneRoof(g, 0, yr, 0, ri + 0.03, rise, 'shingle', { tint: ROOF, n: 12, over: 0.08, finial: TRIM });
  pennant(g, 0, yr + rise + 0.08, 0, 0.64, { len: 0.84, fh: 0.19, ry: 0.28, color: MAIN, trim: TRIM });
  // lucarnes low on the spire, a lit window in each
  const re = ri + 0.11, yd = yr + 0.1, dz = re * (1 - 0.1 / rise) - 0.02;
  for (const a of [0.52, -0.62, 2.1, -2.2, 3.5]) {
    g.push({ y: yd, ry: a });
    g.stage(ST.frame).mat('wood', OAK);
    for (const sx of [-1, 1]) g.box(sx * 0.075, 0, dz - 0.015, 0.028, 0.2, 0.03, { grain: 1 });
    g.box(0, 0.185, dz - 0.015, 0.18, 0.028, 0.032, { grain: 0 });
    g.box(0, 0, dz - 0.015, 0.18, 0.026, 0.036, { grain: 0 });
    g.mat('plaster', '#f4e2b8').box(0, 0.02, dz - 0.14, 0.15, 0.15, 0.24);
    g.box(0, 0.117, dz - 0.14, 0.105, 0.105, 0.24, { rz: Math.PI / 4 });
    g.stage(ST.roof);
    for (const sx of [-1, 1]) g.mat('shingle', shade(ROOF, 0.86)).box(sx * 0.06, 0.2, dz - 0.13, 0.17, 0.018, 0.36, { rz: -sx * 0.82, grain: 2 });
    g.mat('paint', TRIM).sphere(0, 0.285, dz + 0.045, 0.016, { seg: 6, rings: 4 });
    g.stage(ST.fit).mat('glass', '#ffffff').box(0, 0.03, dz - 0.012, 0.12, 0.15, 0.008);
    g.mat('wood', OAK).box(0, 0.03, dz - 0.008, 0.012, 0.15, 0.01, { grain: 1 });
    g.pop();
  }

  // colours: a great banner down the front and a ring of shields under the gallery
  g.stage(ST.fit);
  wallBanner(g, 0, yC - 0.3, R2 + 0.05, 'f', 0.28, 1.12, { color: MAIN, trim: TRIM, emblem: 'disc' });
  const kinds = ['pale', 'cross', 'chief', 'fess'];
  for (let i = 1; i < 15; i++) {
    const a = (i * TAU) / 15, col = [MAIN, ALT, TRIM][i % 3];
    heaterShield(g, Math.sin(a) * (R2 + 0.032), yC - 0.5, Math.cos(a) * (R2 + 0.032), a, 0.14, { field: col, charge: col === TRIM ? MAIN : TRIM, kind: kinds[i % 4] });
  }
  brazier(g, -0.5, yP + 0.012, 0.47, 1.05);
  shot(g, 0.5, yP + 0.012, 0.42, 0.04);
  return { parts: g.build({ grime: 0.25 }), height: yr + rise * 0.6, smoke: null };
}
