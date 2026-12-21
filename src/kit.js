// Buildings and props, assembled from reusable architectural components:
// rubble-stone walls laid stone by stone, timber frames, log and board walls,
// plank doors with ironwork, pitched roofs laid in courses, chimneys and yard
// clutter. Everything is tagged with the construction stage it belongs to, so
// a building can be shown half built. 1 unit = 3.5 m.

import * as THREE from 'three';
import { Geo, V, STAGES } from './geo.js';

export const HP = Math.PI / 2, TAU = Math.PI * 2;
export const B = 0.055; // structural timber thickness (~19 cm)
export const OAK = '#84624a'; // aged oak (tints the pale timber texture down)
export const GREY = '#b89c78'; // sun-warmed, weathered boards
export const BLUE = '#2f62b8', GOLD = '#e8c044'; // the settlement's colours, flown from its banners
export const FRESH = '#ead9b4'; // newly sawn
export const IRON = '#55575c';
export const FACE = { f: 0, r: HP, b: Math.PI, l: -HP };
// Construction stages, in building order.
export const ST = { base: 0, walls: 1, upper: 2, frame: 3, roof: 4, fit: 5 };
export const STONES = ['#cfc8b6', '#bdb5a0', '#d9d2c0', '#aaa598', '#c8b898', '#b5a78a', '#a09e98', '#d4caaa', '#c0a888', '#a8adb2'];
export const DRESSED = '#ddd6c4', MORTAR = '#8d846f';

export const _col = new THREE.Color(), _c2 = new THREE.Color();
export const shade = (hex, k) => '#' + _col.set(hex).multiplyScalar(k).getHexString();

// ------------------------------------------------------------ components ----

// Lay rubble courses over a rectangle (or a gable triangle) in the current
// frame: x across, y up, z = 0 the wall face. Every stone is its own block,
// standing proud of the mortar by a different amount.
// holes: { x0, x1, y0, y1 } or an arched opening { arch, cx, hs, a, b }.
export function stoneFace(g, w, h, o = {}) {
  const holes = o.holes || [], size = o.size || 1, inset = o.inset || 0;
  g.mat('rock');
  let y = 0;
  while (y < h - 0.015) {
    let ch = (0.105 - 0.03 * Math.min(1, y / 0.6) + g.rng() * 0.03) * size; // heavier courses low down
    if (h - y - ch < 0.05 * size) ch = h - y;
    const ym = y + ch * 0.5, half = o.gable ? (w / 2) * (1 - ym / h) : w / 2 - inset;
    let spans = [[-half, half]];
    for (const hl of holes) {
      let a, b;
      if (hl.arch) {
        if (ym > hl.hs + hl.b) continue;
        const hw = ym <= hl.hs ? hl.a : hl.a * Math.sqrt(1 - ((ym - hl.hs) / hl.b) ** 2);
        a = hl.cx - hw; b = hl.cx + hw;
      } else {
        if (hl.y0 > y + ch - 0.012 || hl.y1 < y + 0.012) continue;
        a = hl.x0; b = hl.x1;
      }
      spans = spans.flatMap(([s, e]) => (b <= s || a >= e ? [[s, e]] : [[s, Math.min(e, a)], [Math.max(s, b), e]])).filter(([s, e]) => e - s > 0.025);
    }
    for (const [s, e] of spans) {
      let x = s;
      while (x < e - 0.01) {
        let len = (0.1 + g.rng() * 0.15) * size;
        if (e - x - len < 0.07 * size) len = e - x;
        const proud = 0.007 + g.rng() * 0.026 * Math.min(1.4, size), gap = 0.012;
        g.box(x + len / 2, y + gap / 2, proud - 0.035, len - gap, ch - gap, 0.07, { tint: STONES[Math.floor(g.rng() * STONES.length)], rz: (g.rng() - 0.5) * 0.045, skin: 'z+' });
        x += len;
      }
    }
    y += ch;
  }
}

// A free-standing rubble wall box: mortar core, a stone skin on each face and
// dressed quoins locking the corners.
export function stoneWall(g, cx, y0, cz, w, h, d, o = {}) {
  const size = o.size || 1, quoins = o.quoins !== false && h > 0.2;
  g.mat('plaster', o.mortar || MORTAR).box(cx, y0, cz, w - 0.01, h, d - 0.01);
  for (const f of ['f', 'r', 'b', 'l']) {
    if (o.skip && o.skip.includes(f)) continue;
    const fb = f === 'f' || f === 'b', fw = fb ? w : d, fd = fb ? d : w;
    g.push({ x: cx, y: y0, z: cz, ry: FACE[f] }).push({ z: fd / 2 });
    stoneFace(g, fw, h, { holes: (o.holes || []).filter((hl) => hl.face === f), size, inset: quoins ? 0.04 : 0 });
    g.pop().pop();
  }
  if (quoins) {
    const qh = 0.118 * size, n = Math.max(1, Math.round(h / qh)), hq = h / n;
    g.mat('rock', o.dressed || DRESSED);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        for (let i = 0; i < n; i++) {
          const long = (i + (sx * sz > 0 ? 0 : 1)) % 2 === 0, a = long ? 0.16 : 0.1, b = long ? 0.1 : 0.16;
          g.box(cx + sx * (w / 2 - a / 2 + 0.034), y0 + i * hq + 0.004, cz + sz * (d / 2 - b / 2 + 0.034), a, hq - 0.01, b);
        }
  }
}

// A stepped stone buttress leaning against a wall face.
export function buttress(g, x, y0, z, face, w, h, depth) {
  g.push({ x, y: y0, z, ry: FACE[face] });
  const n = Math.max(3, Math.round(h / 0.11));
  for (let i = 0; i < n; i++) {
    const k = i / n, dd = depth * (1 - k * k * 0.75), hh = h / n;
    g.mat('rock', STONES[(i * 3 + 1) % STONES.length]).box(0, i * hh, dd / 2 - 0.01, w - (i % 2) * 0.02, hh - 0.008, dd);
  }
  g.mat('rock', DRESSED).box(0, h, depth * 0.14, w + 0.02, 0.03, depth * 0.34, { rx: 0.5 });
  g.pop();
}

// Wattle-and-daub box with an exposed oak frame.
export function timberBox(g, cx, y0, cz, w, h, d, o = {}) {
  const e = 0.014, t = 0.032, hx = w / 2, hz = d / 2;
  // The tops of the daub, the wall plates and the corner posts each stop a hair short of the next. While the
  // roof is not yet on they are looked down on, and three surfaces at one height would fight over every pixel.
  g.mat('plaster', o.plaster || '#ffffff').box(cx, y0, cz, w, h - 0.006, d);
  g.mat('wood', o.timber || OAK);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) g.box(cx + sx * (hx - B / 2 + e), y0, cz + sz * (hz - B / 2 + e), B * 1.15, h, B * 1.15, { grain: 1 });
  for (const yy of [y0, y0 + h - B]) {
    for (const sz of [-1, 1]) g.box(cx, yy, cz + sz * (hz - B / 2 + e), w + 2 * e, B - 0.002, B, { grain: 0 });
    for (const sx of [-1, 1]) g.box(cx + sx * (hx - B / 2 + e), yy, cz, B, B - 0.004, d + 2 * e, { grain: 2 });
  }
  const sp = o.studs || 0.4, mid = y0 + h * 0.5;
  // front / back
  for (const sz of [-1, 1]) {
    if (o.skip && o.skip.includes(sz > 0 ? 'f' : 'b')) continue;
    const zc = cz + sz * (hz + e - t / 2), n = Math.max(2, Math.round(w / sp));
    const skin = sz > 0 ? 'z+' : 'z-'; // (they lie on the daub: far off, only their faces are drawn)
    for (let i = 1; i < n; i++) g.box(cx - hx + (i * w) / n, y0 + B, zc, B * 0.75, h - 2 * B, t, { grain: 1, skin });
    if (h > 0.4) g.box(cx, mid, zc, w, B * 0.7, t, { grain: 0, skin });
    for (const s of [-1, 1])
      g.beam(V(cx + s * (hx - B), y0 + B, zc), V(cx + s * (hx - w / n), (h > 0.4 ? mid : y0 + h - B), zc), B * 0.7, t);
    // pegged joints
    g.mat('wood', '#4a3626');
    for (let i = 0; i <= n; i++) for (const yy of [y0 + B * 0.5, y0 + h - B * 0.5]) g.box(cx - hx + (i * w) / n * 0.985 + 0.01, yy - 0.006, zc + sz * 0.012, 0.012, 0.012, 0.014);
    g.mat('wood', o.timber || OAK);
  }
  // sides
  for (const sx of [-1, 1]) {
    if (o.skip && o.skip.includes(sx > 0 ? 'r' : 'l')) continue;
    const xc = cx + sx * (hx + e - t / 2), n = Math.max(2, Math.round(d / sp));
    const skin = sx > 0 ? 'x+' : 'x-';
    for (let i = 1; i < n; i++) g.box(xc, y0 + B, cz - hz + (i * d) / n, t, h - 2 * B, B * 0.75, { grain: 1, skin });
    if (h > 0.4) g.box(xc, mid, cz, t, B * 0.7, d, { grain: 2, skin });
    for (const s of [-1, 1])
      g.beam(V(xc, y0 + B, cz + s * (hz - B)), V(xc, (h > 0.4 ? mid : y0 + h - B), cz + s * (hz - d / n)), t, B * 0.7);
  }
}

// Vertical-board walls on a post frame (barns, sheds): every board its own plank.
export function plankBox(g, cx, y0, cz, w, h, d, o = {}) {
  const e = 0.012, key = o.key || 'planks', base = o.tint || GREY;
  g.mat('wood', '#3a3026').box(cx, y0, cz, w - 0.024, h, d - 0.024);
  for (const f of ['f', 'r', 'b', 'l']) {
    const fb = f === 'f' || f === 'b', fw = fb ? w : d, fd = fb ? d : w;
    g.push({ x: cx, y: y0, z: cz, ry: FACE[f] });
    const n = Math.max(3, Math.round(fw / 0.075)), bw = fw / n;
    for (let i = 0; i < n; i++)
      g.mat(key, shade(base, 0.84 + g.rng() * 0.3)).box(-fw / 2 + bw * (i + 0.5), 0, fd / 2 - 0.006 + g.rng() * 0.006, bw - 0.006, h - g.rng() * 0.012, 0.016, { grain: 1, skin: 'z+' });
    g.pop();
  }
  g.mat('wood', o.timber || OAK);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) g.box(cx + sx * (w / 2 - B / 2 + e), y0, cz + sz * (d / 2 - B / 2 + e), B, h, B, { grain: 1 });
  for (const yy of [y0, y0 + h * 0.52, y0 + h - B * 0.8]) {
    for (const sz of [-1, 1]) g.box(cx, yy, cz + sz * (d / 2 + e), w, B * 0.7, 0.024, { grain: 0 });
    for (const sx of [-1, 1]) g.box(cx + sx * (w / 2 + e), yy, cz, 0.024, B * 0.7, d, { grain: 2 });
  }
}

// Stacked round logs with crossed, overhanging corners.
export function logWalls(g, cx, y0, cz, w, d, n, r, tint = '#c9a26c') {
  const ov = 0.075;
  for (let i = 0; i < n; i++) {
    const y = y0 + r + i * 2 * r;
    g.mat('wood', shade(tint, 0.9 + g.rng() * 0.2));
    for (const sz of [-1, 1]) g.rod(V(cx - w / 2 - ov - g.rng() * 0.03, y, cz + sz * d / 2), V(cx + w / 2 + ov + g.rng() * 0.03, y, cz + sz * d / 2), r * 1.04, r * 1.04, { seg: 10 });
    for (const sx of [-1, 1]) g.rod(V(cx + sx * w / 2, y + r, cz - d / 2 - ov - g.rng() * 0.03), V(cx + sx * w / 2, y + r, cz + d / 2 + ov + g.rng() * 0.03), r * 1.04, r * 1.04, { seg: 10 });
  }
  // chinking: a dark core so no light shows between logs
  g.mat('plaster', '#8a7d68').box(cx, y0, cz, w - r * 0.6, n * 2 * r + r, d - r * 0.6);
}

// A boarded door: separate planks, strap hinges with studs, a ring pull.
// o: paint | tint, double, arch (rise of an arched head), frame 'timber' |
// 'stone' | 'none', brace (ledged and braced, for barns), grille.
export function door(g, x, y, z, face, w = 0.28, h = 0.52, o = {}) {
  g.push({ x, y, z, ry: FACE[face] });
  const rise = o.arch || 0, hs = h - rise, stage = g.stageId;
  const top = (px) => hs + (rise ? rise * Math.sqrt(Math.max(0, 1 - (px / (w / 2)) ** 2)) : 0);
  if (o.frame === 'stone') {
    // dressed jambs, and an arch of voussoirs (or one great lintel)
    g.stage(ST.walls);
    const tk = 0.085, nj = Math.max(2, Math.round(hs / 0.115)), hj = hs / nj;
    for (const sx of [-1, 1])
      for (let i = 0; i < nj; i++) {
        const jw = i % 2 ? 0.09 : 0.14;
        g.mat('rock', i % 2 ? DRESSED : '#cfc7b2').box(sx * (w / 2 + jw / 2), i * hj + 0.003, 0.005, jw, hj - 0.008, 0.1);
      }
    if (rise) {
      const a = w / 2 + tk / 2, b = rise + tk / 2, n = Math.max(7, Math.round((w + rise * 2) / 0.085) | 1);
      for (let i = 0; i < n; i++) {
        const th = (Math.PI * (i + 0.5)) / n, key = i === (n - 1) / 2;
        const seg = (Math.PI / n) * Math.hypot(a * Math.sin(th), b * Math.cos(th)) + 0.004, tkk = key ? tk + 0.035 : tk;
        g.mat('rock', key ? '#e6dfcc' : i % 2 ? DRESSED : '#cbc3ae').box(-a * Math.cos(th), hs + b * Math.sin(th) - tkk / 2 + (key ? 0.012 : 0), key ? 0.016 : 0.008, seg, tkk, 0.1, { rz: Math.atan2(b * Math.cos(th), a * Math.sin(th)) });
      }
    } else g.mat('rock', '#e0d9c6').box(0, hs + 0.002, 0.012, w + 0.34, 0.095, 0.11);
  } else if (o.frame !== 'none') {
    g.stage(ST.upper).mat('wood', o.frameTint || OAK);
    for (const sx of [-1, 1]) g.box(sx * (w / 2 + B * 0.45), 0, 0.012, B * 0.9, hs + B * 0.5, 0.06, { grain: 1 });
    g.box(0, h, 0.014, w + B * 2.6, B, 0.07, { grain: 0 });
    if (rise) for (const sx of [-1, 1]) g.beam(V(sx * (w / 2 + B * 0.2), hs, 0.03), V(sx * w * 0.14, h + 0.01, 0.03), B * 0.7, 0.05);
  }
  g.stage(ST.fit);
  // the leaf: a dark backing, then boards of slightly different colour and set
  g.mat('wood', '#2c241c').box(0, 0, -0.004, w, hs + rise * 0.6, 0.012);
  const n = Math.max(3, Math.round(w / 0.062)), pw = w / n, base = o.paint || o.tint || '#a8865e';
  for (let i = 0; i < n; i++) {
    const px = -w / 2 + pw * (i + 0.5), ph = Math.min(top(px - pw * 0.42), top(px + pw * 0.42));
    g.mat(o.paint ? 'paint' : 'planks', shade(base, 0.84 + g.rng() * 0.3)).box(px, 0.004, 0.004 + g.rng() * 0.005, pw - 0.005, ph - 0.004, 0.022, { grain: 1, skin: 'z+' });
  }
  const leaves = o.double ? [[-w / 2, 1], [w / 2, -1]] : [[-w / 2, 1]], lw = o.double ? w / 2 : w;
  if (o.double) g.mat('wood', '#241d16').box(0, 0, 0.012, 0.008, top(0) - 0.004, 0.022);
  if (o.brace) {
    // ledges and a diagonal brace on the face of each leaf
    for (const [hx, dir] of leaves) {
      const c = hx + dir * lw / 2;
      g.mat('wood', shade(o.tint || '#8f7252', 0.82));
      for (const k of [0.1, 0.82]) g.box(c, hs * k, 0.03, lw - 0.03, 0.045, 0.016, { grain: 0 });
      g.beam(V(c - dir * (lw / 2 - 0.03), hs * 0.16, 0.036), V(c + dir * (lw / 2 - 0.03), hs * 0.82, 0.036), 0.04, 0.014);
    }
  }
  // ironwork
  for (const [hx, dir] of leaves)
    for (const k of hs > 0.44 ? [0.13, 0.5, 0.86] : [0.2, 0.8]) {
      const yy = hs * k - 0.011, len = lw * 0.7;
      g.mat('iron', IRON).box(hx + dir * len / 2, yy, 0.034, len, 0.022, 0.007);
      g.box(hx + dir * (len + 0.006), yy - 0.006, 0.034, 0.026, 0.026, 0.007, { rz: Math.PI / 4 }); // spear-point tip
      g.box(hx + dir * 0.01, yy - 0.012, 0.036, 0.022, 0.046, 0.014); // pintle
      for (let s = 0; s < 3; s++) g.mat('iron', '#8a8c90').sphere(hx + dir * len * (0.18 + s * 0.3), yy + 0.011, 0.039, 0.0075, { seg: 5, rings: 3 });
    }
  for (const [hx, dir] of leaves) {
    const rx = hx + dir * (lw - Math.min(0.06, lw * 0.22));
    g.mat('iron', IRON).box(rx, hs * 0.42, 0.031, 0.034, 0.05, 0.006);
    g.torus(rx, hs * 0.44, 0.04, 0.02, 0.005, { seg: 10 });
  }
  if (o.lantern) {
    // a horn lantern on an iron bracket beside the door
    const lx = (o.lantern === 'l' ? -1 : 1) * (w / 2 + 0.12), ly = Math.max(0.36, hs * 0.86);
    g.mat('iron', IRON).box(lx, ly + 0.085, 0.045, 0.012, 0.012, 0.09);
    g.beam(V(lx, ly + 0.03, 0.004), V(lx, ly + 0.085, 0.07), 0.009, 0.009);
    g.box(lx, ly + 0.055, 0.082, 0.004, 0.03, 0.004);
    g.cone(lx, ly + 0.045, 0.082, 0.03, 0.022, { seg: 6 });
    g.mat('glow', '#ffffff').box(lx, ly, 0.082, 0.034, 0.045, 0.034);
    g.mat('iron', IRON).box(lx, ly - 0.008, 0.082, 0.044, 0.008, 0.044);
    for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(lx + ax * 0.018, ly, 0.082 + az * 0.018, 0.005, 0.045, 0.005);
  }
  if (o.grille) {
    g.mat('wood', '#1c1712').box(0, hs * 0.66, 0.024, 0.1, 0.09, 0.008);
    for (const k of [-1, 0, 1]) g.mat('iron', IRON).box(k * 0.03, hs * 0.66, 0.03, 0.007, 0.09, 0.007);
  }
  // worn stone steps
  if (o.steps !== false) {
    g.stage(ST.base).mat('rock', '#b9b3a2').box(0, -0.03, 0.085, w + 0.2, 0.034, 0.19);
    g.mat('rock', '#a9a394').box(0, -0.045, 0.2, w + 0.34, 0.03, 0.14);
  }
  g.stage(stage).pop();
}

export function windowAt(g, x, y, z, face, w = 0.2, h = 0.22, o = {}) {
  const f = 0.022, stage = g.stageId;
  g.stage(ST.fit).push({ x, y, z, ry: FACE[face] });
  g.mat('glass', g.rng() < 0.8 ? '#ffffff' : '#6a6a6a').box(0, 0, 0.004, w, h, 0.008); // most rooms are lit at night, a few stay dark
  if (o.stone) {
    // stone sill and lintel, and a pair of iron bars
    g.mat('rock', DRESSED).box(0, -0.04, 0.012, w + 0.1, 0.04, 0.07);
    g.box(0, h, 0.012, w + 0.13, 0.055, 0.06);
    for (const sx of [-1, 1]) g.mat('rock', '#cbc3ae').box(sx * (w / 2 + 0.02), 0, 0.006, 0.04, h, 0.05);
    for (let k = 0; k < 3; k++) g.mat('iron', IRON).box(-w / 2 + (w * (k + 0.5)) / 3, 0, 0.016, 0.007, h, 0.007);
    g.pop().stage(stage);
    return;
  }
  g.mat('wood', o.frame || OAK);
  g.box(0, -f, 0.012, w + 2 * f + 0.03, f, 0.055, { grain: 0 });
  g.box(0, h, 0.012, w + 2 * f, f, 0.045, { grain: 0 });
  for (const sx of [-1, 1]) g.box(sx * (w / 2 + f / 2), 0, 0.012, f, h, 0.045, { grain: 1 });
  // (the bars across the glass are what make it a window, even from far off: `keep`)
  g.box(0, 0, 0.012, 0.011, h, 0.02, { grain: 1, keep: true });
  g.box(0, h / 2 - 0.006, 0.012, w, 0.011, 0.02, { grain: 0, keep: true });
  if (o.shutters !== false) {
    for (const sx of [-1, 1]) {
      // two boards a side, on strap hinges
      for (const k of [0.25, 0.75]) {
        const bx = sx * (w / 2 + f + w * 0.5 * k + 0.004);
        g.mat(o.shutter ? 'paint' : 'planks', shade(o.shutter || '#9a7c5c', 0.88 + g.rng() * 0.24)).box(bx, 0, 0.012, w * 0.25 - 0.004, h, 0.014, { grain: 1, skin: 'z+' });
      }
      g.mat('iron', IRON);
      for (const yy of [h * 0.2, h * 0.72]) g.box(sx * (w / 2 + f + w * 0.2), yy, 0.02, w * 0.34, 0.012, 0.004);
    }
  }
  if (o.flowers) flowerBox(g, w, o.flowers);
  g.pop().stage(stage);
}

// A planted window box, hung under the sill (drawn in the window's own frame).
export function flowerBox(g, w, cols) {
  const bw = w + 0.07;
  g.mat('planks', '#8f6c48').box(0, -0.082, 0.052, bw, 0.05, 0.062, { grain: 0 });
  const n = Math.max(4, Math.round(bw / 0.032));
  for (let i = 0; i < n; i++) {
    const fx = -bw / 2 + 0.016 + (i * (bw - 0.032)) / (n - 1);
    g.mat('leather', i % 2 ? '#5a9a38' : '#44822c').sphere(fx, -0.03, 0.052 + (g.rng() - 0.5) * 0.014, 0.026, { sy: 0.8, seg: 6 });
    g.mat('leather', cols[Math.floor(g.rng() * cols.length)]).sphere(fx + (g.rng() - 0.5) * 0.02, -0.004 + g.rng() * 0.014, 0.064 + (g.rng() - 0.5) * 0.024, 0.0135, { seg: 5, keep: true }); // (specks of colour that carry a long way)
  }
}

// Ivy creeping up a wall face (in a frame whose z = 0 is the wall).
export function ivy(g, x, y, z, face, w, h) {
  const stage = g.stageId;
  g.stage(ST.fit).push({ x, y, z, ry: FACE[face] });
  const n = Math.round(w * h * 260);
  for (let i = 0; i < n; i++) {
    const k = g.rng() ** 1.6, spread = (w / 2) * (1 - k * 0.6);
    g.mat('leather', ['#35682a', '#447a2c', '#2a5a22', '#528a34'][Math.floor(g.rng() * 4)])
      .sphere((g.rng() - 0.5) * 2 * spread, k * h, 0.012, 0.024 + g.rng() * 0.026, { sz: 0.45, sy: 0.8 + g.rng() * 0.4, seg: 6, rings: 4 });
  }
  g.pop().stage(stage);
}

// A pole flying the settlement's banner.
export function banner(g, x, y0, z, h, o = {}) {
  const stage = g.stageId;
  g.stage(ST.fit);
  g.mat('wood', '#a88c66').rod(V(x, y0, z), V(x, y0 + h, z), 0.013, 0.009, { seg: 6 });
  g.mat('iron', '#d8bc58').sphere(x, y0 + h + 0.014, z, 0.017, { seg: 6 });
  g.push({ x, y: y0 + h - 0.24, z, ry: o.ry || 0 });
  // the cloth in short lengths, so the wind can run a wave down it
  const fh = 0.2, n = 6, sw = 0.32 / n, from = g.count('flag');
  let px = 0.004, pz = 0;
  for (let i = 0; i < n; i++) {
    const yaw = Math.sin(i * 1.7 + 0.5) * 0.22, mx = px + Math.cos(yaw) * sw / 2, mz = pz - Math.sin(yaw) * sw / 2;
    g.mat('flag', o.color || BLUE).box(mx, 0, mz, sw + 0.004, fh, 0.005, { ry: yaw });
    g.mat('flag', o.trim || GOLD).box(mx, fh * 0.4, mz, sw + 0.005, fh * 0.2, 0.0065, { ry: yaw });
    px += Math.cos(yaw) * sw; pz -= Math.sin(yaw) * sw;
  }
  g.fly('flag', from, 0.32, 0.034);
  g.pop().stage(stage);
}

// One roof slope laid in overlapping courses, in the current frame: x across,
// z running down the slope from 0 to sLen, y the roof normal.
export function roofSlope(g, W, sLen, key, o = {}) {
  const thatch = key === 'thatch', tile = key === 'roofTile';
  const base = o.tint || (thatch ? '#ffffff' : tile ? '#ffffff' : '#b8805a');
  const pitch = thatch ? 0.2 : tile ? 0.125 : 0.115, t = thatch ? 0.055 : tile ? 0.022 : 0.015;
  const pieceW = thatch ? 0.34 : tile ? 0.3 : 0.13, under = o.thick ?? (thatch ? 0.06 : 0.016);
  // underlay, so nothing shows through between pieces
  g.mat(key, shade(base, 0.62)).box(0, 0, sLen / 2, W - 0.01, under, sLen - 0.01, { grain: 2 });
  const nC = Math.max(2, Math.round(sLen / pitch)), cl = sLen / nC, tilt = Math.atan2(t, cl) * 0.9;
  for (let k = 0; k < nC; k++) {
    const nP = Math.max(1, Math.round(W / pieceW)), pw = W / nP, off = (k % 2) * 0.5;
    for (let i = -1; i < nP; i++) {
      let x0 = -W / 2 + (i + off) * pw, x1 = x0 + pw;
      x0 = Math.max(x0, -W / 2); x1 = Math.min(x1, W / 2);
      if (x1 - x0 < 0.02) continue;
      const rag = thatch ? g.rng() * 0.05 : tile ? 0 : g.rng() * 0.018, len = Math.min(cl * 1.3 + rag, sLen - k * cl + (k === nC - 1 ? rag : 0));
      const moss = o.moss && g.rng() < o.moss * (0.25 + 0.75 * (k / nC)) * (0.4 + 0.6 * Math.sin(i * 0.9 + k * 0.5) ** 2);
      const tint = moss ? '#' + _col.set(shade(base, 0.9)).lerp(_c2.set(['#6f8448', '#627a40', '#7c8a4c'][Math.floor(g.rng() * 3)]), 0.4 + g.rng() * 0.3).getHexString() : shade(base, 0.82 + g.rng() * 0.34);
      g.mat(key, tint).box((x0 + x1) / 2, under * 0.55 + g.rng() * 0.004, k * cl + len / 2, x1 - x0 - (thatch || tile ? 0 : 0.004), t, len, { grain: 2, rx: -tilt, skin: 'y+z+' });
    }
  }
  if (thatch) g.mat(key, shade(base, 0.8)).box(0, under * 0.2, sLen - 0.012, W + 0.01, under + 0.05, 0.04, { grain: 2 }); // trimmed eave
}

// Pitched roof with its carpentry. Ridge runs along local X; (w, d) is the
// wall plan it sits on; o.ry = HP turns the ridge to run front-to-back.
export function gableRoof(g, cx, y0, cz, w, d, rise, o = {}) {
  const key = o.key || 'thatch', thatch = key === 'thatch', stage = g.stageId;
  const thick = thatch ? 0.115 : key === 'roofTile' ? 0.04 : 0.032, over = o.over ?? 0.09, overG = o.overG ?? 0.07;
  const a = Math.atan2(rise, d / 2), ext = over / Math.cos(a), sLen = Math.hypot(rise, d / 2) + ext;
  const W = w + 2 * overG;
  g.push({ x: cx, y: y0, z: cz, ry: o.ry || 0 });
  for (const side of [0, Math.PI]) {
    g.push({ ry: side }).push({ y: rise, rx: a }); // local z runs down the slope, local y is the roof normal
    g.stage(ST.frame).mat('wood', o.rafter || OAK);
    const n = Math.max(2, Math.round(w / 0.28));
    for (let i = 0; i <= n; i++) g.box(-w / 2 + (i * w) / n, -0.05, sLen / 2, 0.034, 0.046, sLen, { grain: 2 });
    for (let k = 1; k <= 4; k++) g.box(0, -0.008, (sLen * k) / 4.4, W - 0.03, 0.012, 0.028, { grain: 0 });
    g.stage(ST.roof);
    roofSlope(g, W, sLen, key, { tint: o.tint, moss: o.moss });
    g.pop().pop();
  }
  g.stage(ST.frame).mat('wood', o.rafter || OAK).box(0, rise - 0.07, 0, w, 0.06, 0.045, { grain: 0 }); // ridge beam
  g.stage(ST.roof);
  const x0 = -W / 2, x1 = W / 2;
  if (thatch) {
    // rolled ridge, pinned down with hazel spars
    g.mat('thatch', o.ridgeTint || '#e6d096').rod(V(x0 - 0.01, rise + thick * 0.72, 0), V(x1 + 0.01, rise + thick * 0.72, 0), thick * 0.95, thick * 0.95, { seg: 10 });
    g.mat('wood', '#6a5a48');
    for (const sz of [-1, 1]) {
      g.rod(V(x0, rise + thick * 0.5, sz * thick * 1.2), V(x1, rise + thick * 0.5, sz * thick * 1.2), 0.008);
      const nx = Math.round((x1 - x0) / 0.15);
      for (let i = 0; i < nx; i++) {
        const xa = x0 + ((x1 - x0) * (i + 0.5)) / nx;
        g.rod(V(xa - 0.06, rise + thick * 0.5, sz * thick * 1.22), V(xa + 0.06, rise + thick * 1.25, sz * thick * 0.72), 0.005);
        g.rod(V(xa + 0.06, rise + thick * 0.5, sz * thick * 1.22), V(xa - 0.06, rise + thick * 1.25, sz * thick * 0.72), 0.005);
      }
    }
  } else if (key === 'roofTile') {
    const n = Math.round((x1 - x0) / 0.1);
    for (let i = 0; i < n; i++) {
      const xa = x0 + ((x1 - x0) * i) / n, xb = x0 + ((x1 - x0) * (i + 1)) / n + 0.012;
      g.mat('roofTile', shade(o.tint || '#ffffff', 0.86 + g.rng() * 0.24)).rod(V(xa, rise + thick * 1.1, 0), V(xb, rise + thick * 1.25, 0), 0.036, 0.042, { seg: 8 });
    }
  } else {
    // ridge boards
    for (const sz of [-1, 1]) g.mat('wood', GREY).box(0, rise + thick * 0.75, sz * 0.028, W + 0.02, 0.014, 0.07, { grain: 0, rx: sz * a * 0.9 });
  }
  if (o.gable) {
    for (const sx of [-1, 1]) {
      const x = sx * w / 2;
      const pts = sx > 0 ? [V(x, 0, d / 2), V(x, 0, -d / 2), V(x, rise, 0)] : [V(x, 0, -d / 2), V(x, 0, d / 2), V(x, rise, 0)];
      if (o.gable === 'stone') {
        g.stage(ST.upper).mat('plaster', MORTAR).poly(pts);
        g.push({ x, ry: sx * HP });
        stoneFace(g, d, rise, { gable: true, size: o.stoneSize || 1 });
        g.pop();
      } else {
        g.stage(ST.frame).mat(o.gable, o.gableTint).poly(pts, { grain: 1 });
        if (o.gable === 'planks' || o.gable === 'paint') {
          // board-and-batten
          const nb = Math.max(4, Math.round(d / 0.085));
          for (let i = 1; i < nb; i++) {
            const zz = -d / 2 + (i * d) / nb, hh = rise * (1 - Math.abs(zz) / (d / 2)) - 0.03;
            if (hh > 0.04) g.mat(o.gable, shade(o.gableTint || GREY, 0.78 + g.rng() * 0.2)).box(x + sx * 0.008, 0, zz, 0.014, hh, 0.022, { grain: 1 });
          }
        }
      }
      if (o.gableFrame) {
        const xe = x + sx * 0.014;
        g.stage(ST.frame).mat('wood', OAK);
        g.box(xe, 0, 0, 0.032, rise - 0.05, B * 0.8, { grain: 1 });
        g.box(xe, rise * 0.4, 0, 0.032, B * 0.7, d * 0.56, { grain: 2 });
        g.box(xe, -B * 0.2, 0, 0.032, B, d, { grain: 2 });
        for (const sz of [-1, 1]) {
          g.beam(V(xe, 0, sz * (d / 2 - B / 2)), V(xe, rise - B * 0.4, 0), 0.032, B * 0.8);
          g.box(xe, 0, sz * d * 0.25, 0.032, rise * 0.4, B * 0.6, { grain: 1 });
        }
      }
    }
  }
  // bargeboards
  g.stage(ST.roof).mat('wood', o.barge || OAK);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const xb = sx * (w / 2 + overG + 0.006), lift = thick * 0.45;
      g.beam(V(xb, -over * Math.tan(a) + lift * Math.cos(a), sz * (d / 2 + over) + sz * lift * Math.sin(a)),
        V(xb, rise + lift + 0.01, 0), 0.016, thick + 0.04);
    }
  g.pop().stage(stage);
}

// A lean-to roof: its top edge at (x, y, z), sloping away along `face`.
export function leanRoof(g, x, y, z, face, W, sLen, slope, key, o = {}) {
  const stage = g.stageId;
  g.push({ x, y, z, ry: FACE[face] }).push({ rx: slope });
  g.stage(ST.frame).mat('wood', OAK);
  const n = Math.max(2, Math.round(W / 0.3));
  for (let i = 0; i <= n; i++) g.box(-W / 2 + 0.03 + (i * (W - 0.06)) / n, -0.04, sLen / 2, 0.03, 0.04, sLen, { grain: 2 });
  g.stage(ST.roof);
  roofSlope(g, W, sLen, key, o);
  g.pop().pop().stage(stage);
}

// A rubble-stone chimney stack with a capstone and pot.
export function chimney(g, x, y0, z, w, h, o = {}) {
  const stage = g.stageId;
  g.stage(ST.roof);
  stoneWall(g, x, y0, z, w, h, w, { size: 0.62, quoins: false });
  g.mat('rock', DRESSED).box(x, y0 + h, z, w + 0.06, 0.04, w + 0.06);
  g.mat('rock', '#bdb5a0').box(x, y0 + h + 0.04, z, w - 0.02, 0.03, w - 0.02);
  g.mat('roofTile', '#b08666').cyl(x, y0 + h + 0.07, z, 0.034, 0.045, 0.075, { seg: 8, open: true });
  g.stage(stage);
}

// A canvas awning stretched from a wall out to two poles, sagging in the middle.
export function awning(g, x, y, z, face, W, out, o = {}) {
  const stage = g.stageId;
  g.stage(ST.fit).push({ x, y, z, ry: FACE[face] });
  const drop = o.drop ?? 0.16, n = 5, col = o.color || '#e8dcc0', stripe = o.stripe;
  for (let i = 0; i < n; i++) {
    const k0 = i / n, k1 = (i + 1) / n, sag = (k) => -drop * k - 0.035 * Math.sin(k * Math.PI);
    for (let s = 0; s < 5; s++) {
      const xa = -W / 2 + (W * s) / 5, xb = xa + W / 5;
      g.mat('fabric', stripe && s % 2 ? stripe : col).beam(V((xa + xb) / 2, sag(k0), out * k0), V((xa + xb) / 2, sag(k1), out * k1 + 0.004), W / 5, 0.006);
    }
  }
  g.mat('wood', '#a88c66');
  for (const sx of [-1, 1]) {
    g.rod(V(sx * (W / 2 - 0.02), -y, out), V(sx * (W / 2 - 0.02), -drop + 0.05, out), 0.014, 0.011, { seg: 6 });
    g.mat('rope', '#8a7a5c').rod(V(sx * (W / 2 - 0.02), -drop + 0.02, out), V(sx * (W / 2 + 0.16), -y, out + 0.14), 0.004);
    g.mat('wood', '#a88c66');
  }
  g.rod(V(-W / 2, -drop, out), V(W / 2, -drop, out), 0.01, 0.01, { seg: 6 });
  g.pop().stage(stage);
}

// ----------------------------------------------------------------- props ----

export function barrel(g, x, y, z, o = {}) {
  g.push({ x, y, z, s: o.s || 1, ry: o.ry || 0, rx: o.rx || 0 });
  g.mat('planks', o.tint || '#9c8669').lathe(0, 0, 0, [[0.074, 0], [0.091, 0.07], [0.097, 0.135], [0.091, 0.2], [0.074, 0.27]], { seg: 14, uvRep: [2, 0.6] });
  g.mat('wood', '#8f7a5f').cyl(0, 0.255, 0, 0.071, 0.071, 0.008, { seg: 14 });
  g.cyl(0, 0.005, 0, 0.071, 0.071, 0.008, { seg: 14 });
  g.mat('iron', '#47494d');
  for (const [r, yy] of [[0.08, 0.028], [0.0955, 0.1], [0.0955, 0.165], [0.08, 0.238]]) g.cyl(0, yy, 0, r + 0.0025, r + 0.0025, 0.013, { seg: 14, open: true });
  g.pop();
}

export function crate(g, x, y, z, o = {}) {
  const w = 0.2, h = 0.15, d = 0.16;
  g.push({ x, y, z, s: o.s || 1, ry: o.ry || 0 });
  g.mat('planks', o.tint || '#b09a7a').box(0, 0, 0, w, h, d, { grain: 0 });
  g.mat('wood', '#9a8466');
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.008), 0, sz * (d / 2 + 0.004), 0.022, h + 0.004, 0.01, { grain: 1 });
  for (const sz of [-1, 1]) for (const yy of [0, h - 0.018]) g.box(0, yy, sz * (d / 2 + 0.004), w, 0.02, 0.01, { grain: 0 });
  g.pop();
}

export const SACK = [[0.001, 0], [0.058, 0.004], [0.078, 0.03], [0.085, 0.085], [0.078, 0.14], [0.05, 0.183], [0.021, 0.198], [0.026, 0.213], [0.046, 0.236]];
export function sack(g, x, y, z, o = {}) {
  g.push({ x, y: y + (o.lying ? 0.066 : 0), z, ry: o.ry || 0, rz: o.lying ? 1.5 : 0 });
  g.mat('fabric', o.tint || '#a8946c').lathe(0, 0, 0, SACK, { seg: 12, sz: 0.8, uvRep: [1, 0.5] });
  g.mat('rope', '#6a5a40').torus(0, 0.198, 0, 0.022, 0.005, { rx: HP, seg: 10, sz: 0.8 });
  g.pop();
}

// Logs stacked in a pyramid, lying along local X.
export function logPile(g, x, y, z, len, rows, r, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  for (let i = 0; i < rows.length; i++)
    for (let j = 0; j < rows[i]; j++) {
      const zz = (j - (rows[i] - 1) / 2) * 2 * r * 1.02, yy = r + i * r * 1.74, l = len * (0.92 + g.rng() * 0.12), off = (g.rng() - 0.5) * 0.05;
      g.mat('bark').rod(V(-l / 2 + off, yy, zz), V(l / 2 + off, yy, zz), r, r * 0.92, { seg: 9 });
      for (const s of [-1, 1]) g.mat('wood', '#d6c198').cyl(0, 0, 0, r * 0.9, r * 0.9, 0.004, { x: s * (l / 2 + 0.002) + off, y: yy, z: zz, rz: HP, seg: 9 });
    }
  // stakes to stop it rolling
  g.mat('wood', OAK);
  const half = (rows[0] * r * 2.04) / 2 + 0.012;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.rod(V(sx * len * 0.3, 0, sz * half), V(sx * len * 0.3, r * 2.6, sz * half), 0.011);
  g.pop();
}

// A neat stack of split firewood, ends facing local +Z.
export function firewood(g, x, y, z, w, h, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  const r = 0.021, cols = Math.max(2, Math.round(w / (r * 2))), rows = Math.max(1, Math.round(h / (r * 1.8)));
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const xx = -w / 2 + (j + 0.5 + (i % 2) * 0.5) * (w / cols), yy = r + i * r * 1.8, l = 0.11 + g.rng() * 0.03;
      g.mat('bark').rod(V(xx, yy, -l / 2), V(xx, yy, l / 2), r, r, { seg: 5 });
      g.mat('wood', '#d9c69e').cyl(0, 0, 0, r * 0.9, r * 0.9, 0.003, { x: xx, y: yy, z: l / 2 + 0.001, rx: HP, seg: 5 });
    }
  g.pop();
}

export function choppingBlock(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('bark').cyl(0, 0, 0, 0.078, 0.086, 0.13, { seg: 12 });
  g.mat('wood', '#d2bd94').cyl(0, 0.128, 0, 0.074, 0.074, 0.006, { seg: 12 });
  // axe buried in the block
  g.mat('wood', '#b9a07a').rod(V(0.0, 0.16, 0.0), V(0.17, 0.33, 0.02), 0.008, 0.007);
  g.mat('iron', '#8a8d92').box(-0.012, 0.118, 0, 0.014, 0.065, 0.045, { rz: -0.78 });
  // a few split billets
  g.mat('wood', '#d9c69e');
  for (const [bx, bz, br] of [[0.14, 0.08, 0.3], [-0.13, 0.1, 1.2], [0.05, -0.15, 2.1]]) g.box(bx, 0, bz, 0.11, 0.03, 0.035, { ry: br, grain: 0 });
  g.pop();
}

export function wheel(g, x, y, z, r) {
  g.mat('wood', OAK).torus(x, y, z, r - 0.012, 0.012, { ry: HP, seg: 20 });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    g.rod(V(x, y, z), V(x, y + Math.sin(a) * (r - 0.02), z + Math.cos(a) * (r - 0.02)), 0.006, 0.006, { seg: 5 });
  }
  g.rod(V(x - 0.022, y, z), V(x + 0.022, y, z), 0.02, 0.02, { seg: 8 });
  g.mat('iron', '#47494d').torus(x, y, z, r, 0.005, { ry: HP, seg: 20 });
}

export function cart(g, x, y, z, o = {}) {
  const wr = 0.11;
  g.push({ x, y, z, ry: o.ry || 0 });
  g.push({ y: wr, rx: -0.19 }); // tipped forward to rest on its shafts
  g.mat('planks', '#a8947a').box(0, 0.02, -0.02, 0.26, 0.016, 0.44, { grain: 2 });
  for (const sx of [-1, 1]) g.box(sx * 0.135, 0.034, -0.02, 0.014, 0.085, 0.44, { grain: 2 });
  g.box(0, 0.034, -0.245, 0.27, 0.085, 0.014, { grain: 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) {
    g.rod(V(sx * 0.125, 0.012, -0.24), V(sx * 0.105, 0.012, 0.62), 0.012, 0.009);
    for (const zz of [-0.18, 0.02, 0.18]) g.box(sx * 0.135, 0.02, zz, 0.02, 0.1, 0.014, { grain: 1 });
  }
  g.rod(V(-0.105, 0.012, 0.6), V(0.105, 0.012, 0.6), 0.008);
  g.rod(V(-0.18, 0, 0), V(0.18, 0, 0), 0.013);
  if (o.load === 'sacks') { sack(g, -0.05, 0.036, -0.1, { lying: true, ry: 0.3 }); sack(g, 0.05, 0.036, 0.06, { lying: true, ry: 1.9 }); sack(g, 0, 0.1, -0.03, { lying: true, ry: 1.2 }); }
  if (o.load === 'hay') g.mat('thatch', '#d9c88e').sphere(0, 0.12, -0.03, 0.17, { sy: 0.62, sz: 1.25, seg: 10 });
  g.pop();
  for (const sx of [-1, 1]) wheel(g, sx * 0.165, wr, 0, wr);
  g.pop();
}

export function haystack(g, x, y, z, o = {}) {
  g.push({ x, y, z, s: o.s || 1 });
  g.mat('thatch', '#d4c48c').lathe(0, 0, 0, [[0.27, 0], [0.31, 0.1], [0.28, 0.27], [0.17, 0.46], [0.05, 0.58], [0.001, 0.6]], { seg: 14 });
  g.mat('wood', OAK).rod(V(0, 0.5, 0), V(0.01, 0.72, 0), 0.01);
  g.pop();
}

// Woven wattle hurdle between two points.
export function fence(g, a, b, o = {}) {
  const len = a.distanceTo(b), n = Math.max(1, Math.round(len / 0.19)), h = o.h || 0.24;
  const at = (i) => a.clone().lerp(b, i / n);
  const nrm = V(-(b.z - a.z) / len, 0, (b.x - a.x) / len);
  for (let i = 0; i <= n; i++) {
    const p = at(i);
    g.mat('bark').rod(V(p.x, 0, p.z), V(p.x + (g.rng() - 0.5) * 0.012, h + 0.03, p.z), 0.011, 0.008, { seg: 6 });
  }
  g.mat('bark', '#b8a890');
  for (let r = 0; r < 6; r++) {
    const y = 0.04 + (r * (h - 0.05)) / 5;
    for (let i = 0; i < n; i++) {
      const s = ((i + r) % 2 ? 1 : -1) * 0.012;
      const p = at(i).addScaledVector(nrm, s), q = at(i + 1).addScaledVector(nrm, -s);
      g.rod(V(p.x, y, p.z), V(q.x, y + (g.rng() - 0.5) * 0.01, q.z), 0.006, 0.006, { seg: 5 });
    }
  }
}

export function ladder(g, a, b, w = 0.1) {
  const side = V(b.z - a.z, 0, -(b.x - a.x));
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize().multiplyScalar(w / 2);
  g.mat('wood', '#b39c78');
  for (const s of [-1, 1]) g.rod(a.clone().addScaledVector(side, s), b.clone().addScaledVector(side, s), 0.008, 0.008, { seg: 6 });
  const n = Math.round(a.distanceTo(b) / 0.085);
  for (let i = 1; i < n; i++) {
    const p = a.clone().lerp(b, i / n);
    g.rod(p.clone().addScaledVector(side, -1), p.clone().addScaledVector(side, 1), 0.006, 0.006, { seg: 5 });
  }
}

export function plankStack(g, x, y, z, len, layers, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  for (let i = 0; i < layers; i++) {
    const yy = 0.02 + i * 0.03;
    for (let j = -1; j <= 1; j++) g.mat('wood', FRESH).box(j * 0.075 + (g.rng() - 0.5) * 0.008, yy, (g.rng() - 0.5) * 0.03, 0.068, 0.014, len, { grain: 2 });
    if (i < layers - 1) for (const zz of [-len * 0.33, 0, len * 0.33]) g.mat('wood', '#a58c68').box(0, yy + 0.014, zz, 0.24, 0.016, 0.02, { grain: 0 });
  }
  for (const zz of [-len * 0.33, len * 0.33]) g.mat('wood', OAK).box(0, 0, zz, 0.26, 0.02, 0.035, { grain: 0 });
  g.pop();
}

export function stoneBlocks(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  const tint = o.tint || '#d9d4c8';
  const put = (bx, by, bz, w, h, d, r) => g.mat('rock', tint).box(bx, by, bz, w, h, d, { ry: r });
  put(0, 0, 0, 0.24, 0.14, 0.17, 0.05); put(0.26, 0, 0.02, 0.22, 0.14, 0.17, -0.08); put(0.12, 0.14, 0.01, 0.25, 0.13, 0.16, 0.12);
  put(0.05, 0, 0.21, 0.2, 0.12, 0.15, 0.3);
  if (o.more) { put(-0.24, 0, 0.06, 0.18, 0.11, 0.15, 0.6); put(0.3, 0.14, 0.03, 0.16, 0.1, 0.14, -0.3); }
  g.pop();
}

export function bucket(g, x, y, z) {
  g.mat('planks', '#9c8669').lathe(x, y, z, [[0.035, 0], [0.045, 0.085]], { seg: 10, uvRep: [1, 0.3] });
  g.mat('wood', '#8f7a5f').cyl(x, y, z, 0.035, 0.035, 0.006, { seg: 10 });
  g.mat('iron', '#47494d').cyl(x, y + 0.06, z, 0.044, 0.044, 0.008, { seg: 10, open: true });
  g.torus(x, y + 0.085, z, 0.043, 0.003, { seg: 10, sy: 1.3 });
}

export function trough(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', GREY);
  g.box(0, 0.03, 0, 0.34, 0.012, 0.1, { grain: 0 });
  for (const sz of [-1, 1]) g.box(0, 0.03, sz * 0.05, 0.34, 0.06, 0.012, { grain: 0 });
  for (const sx of [-1, 1]) { g.box(sx * 0.165, 0.03, 0, 0.012, 0.06, 0.1, { grain: 2 }); g.box(sx * 0.12, 0, 0, 0.025, 0.035, 0.12, { grain: 2 }); }
  g.mat('glass', '#22323a').box(0, 0.072, 0, 0.32, 0.002, 0.085);
  g.pop();
}


// ------------------------------------------------------- flags and arms ----

// A tall staff flying a long swallow-tailed pennant, streaming along local +x
// (turned by o.ry). o: len, fh (hoist height), color, trim.
export function pennant(g, x, y0, z, h, o = {}) {
  const stage = g.stageId, len = o.len || 0.6, fh = o.fh || 0.15, n = 6, seg = len / n;
  g.stage(ST.fit);
  g.mat('wood', '#a88c66').rod(V(x, y0, z), V(x, y0 + h, z), 0.014, 0.009, { seg: 6 });
  g.mat('paint', GOLD).sphere(x, y0 + h + 0.016, z, 0.02, { seg: 6, rings: 5 });
  g.push({ x, y: y0 + h - fh - 0.025, z, ry: o.ry || 0 });
  let px = 0.01, pz = 0;
  const from = g.count('flag');
  for (let i = 0; i < n; i++) {
    const k = i / n, yaw = Math.sin(i * 1.9 + 0.7) * 0.28, hh = fh * (1 - 0.45 * k), sag = 0.16 * len * k * k;
    const mx = px + Math.cos(yaw) * seg / 2, mz = pz - Math.sin(yaw) * seg / 2, yc = fh / 2 - sag - hh / 2;
    if (i < n - 1) {
      g.mat('flag', o.color || BLUE).box(mx, yc, mz, seg + 0.006, hh, 0.005, { ry: yaw });
      g.mat('flag', o.trim || GOLD).box(mx, yc + hh * 0.36, mz, seg + 0.007, hh * 0.28, 0.0065, { ry: yaw });
    } else {
      // the forked tail
      for (const s of [-1, 1]) g.mat('flag', s > 0 ? (o.color || BLUE) : (o.trim || GOLD)).box(mx + seg * 0.2, yc + hh * (s > 0 ? 0.6 : 0.02), mz, seg * 1.4, hh * 0.38, 0.005, { ry: yaw, rz: s * 0.12 });
    }
    px += Math.cos(yaw) * seg; pz -= Math.sin(yaw) * seg;
  }
  g.fly('flag', from, len, 0.05);
  g.pop().stage(stage);
}

// A long cloth hung flat against a wall face from a rod, with a pointed foot:
// its top edge at (x, y, z). o: color, trim, emblem ('disc' | 'bar' | 'diamond' | none).
export function wallBanner(g, x, y, z, face, w, len, o = {}) {
  const stage = g.stageId, col = o.color || BLUE, trim = o.trim || GOLD, s = w / Math.SQRT2, body = len - w / 2;
  g.stage(ST.fit).push({ x, y, z, ry: typeof face === 'number' ? face : FACE[face] });
  g.mat('wood', OAK).rod(V(-w / 2 - 0.035, 0.004, 0.028), V(w / 2 + 0.035, 0.004, 0.028), 0.009, 0.009, { seg: 6 });
  for (const sx of [-1, 1]) {
    g.mat('iron', IRON).box(sx * (w / 2 + 0.02), -0.006, 0.014, 0.012, 0.02, 0.03);
    g.mat('paint', GOLD).sphere(sx * (w / 2 + 0.04), 0.004, 0.028, 0.013, { seg: 6, rings: 4 });
  }
  g.mat('fabric', col).box(0, -body, 0.024, w, body + 0.012, 0.006);
  g.box(0, -body - s / 2, 0.024, s, s, 0.006, { rz: Math.PI / 4 });
  g.mat('fabric', trim).box(0, -0.055, 0.026, w + 0.002, 0.03, 0.006);
  g.box(0, -body + 0.012, 0.026, w + 0.002, 0.022, 0.006);
  const ey = -body * 0.55;
  if (o.emblem === 'bar') g.box(0, -body + 0.04, 0.026, w * 0.26, body - 0.1, 0.006);
  else if (o.emblem === 'diamond') g.box(0, ey - w * 0.22, 0.026, w * 0.44, w * 0.44, 0.006, { rz: Math.PI / 4 });
  else if (o.emblem !== 'none') g.mat('paint', trim).cyl(0, 0, 0, w * 0.27, w * 0.27, 0.005, { x: 0, y: ey, z: 0.028, rx: HP, seg: 12 });
  g.pop().stage(stage);
}

// A heraldic (heater) shield hung on a wall face, w wide: (x, y, z) is the middle
// of the line where its square top meets its pointed foot.
// o: field, charge (colours), kind 'pale' | 'fess' | 'cross' | 'chief' | 'plain', tilt.
export function heaterShield(g, x, y, z, face, w = 0.14, o = {}) {
  const field = o.field || BLUE, charge = o.charge || GOLD, s = w / Math.SQRT2, hb = w * 0.62, kind = o.kind || 'pale';
  g.push({ x, y, z, ry: typeof face === 'number' ? face : FACE[face] }).push({ rx: o.tilt || 0, rz: o.rz || 0 });
  g.mat('iron', '#6e7178').box(0, -0.008, 0.008, w + 0.016, hb + 0.016, 0.01);
  g.box(0, -s / 2 - 0.011, 0.008, s + 0.011, s + 0.011, 0.01, { rz: Math.PI / 4 });
  g.mat('paint', field).box(0, 0, 0.014, w, hb, 0.012);
  g.box(0, -s / 2, 0.014, s, s, 0.012, { rz: Math.PI / 4 });
  g.mat('paint', charge);
  if (kind === 'pale' || kind === 'cross') g.box(0, -w * 0.33, 0.018, w * 0.26, hb + w * 0.33, 0.012);
  if (kind === 'fess' || kind === 'cross') g.box(0, hb * 0.42, 0.018, w, w * 0.24, 0.012);
  if (kind === 'chief') g.box(0, hb * 0.62, 0.018, w, hb * 0.38, 0.012);
  if (kind === 'plain' || kind === 'chief') g.sphere(0, hb * 0.2, 0.02, w * 0.14, { sz: 0.6, seg: 7, rings: 4 });
  g.pop().pop();
}
