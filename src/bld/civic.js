// Civic and military buildings: inn, school, barracks, watchtower, town hall
// and marketplace. Each is assembled from the shared kit (../kit.js) plus a
// few local pieces (hipped roofs, battlements, signs, stalls, yard furniture).
// Models are centred on the origin, front towards +z; 1 unit = 3.5 m.

import { Geo, V } from '../geo.js';
import {
  HP, TAU, B, OAK, GREY, BLUE, GOLD, IRON, FACE, ST, STONES, DRESSED, shade,
  stoneWall, buttress, timberBox, plankBox, door, windowAt, ivy, banner,
  gableRoof, leanRoof, chimney, awning, MORTAR, pennant, wallBanner, heaterShield,
  barrel, crate, sack, firewood, cart, fence, bucket,
} from '../kit.js';

// ---------------------------------------------------------------- pieces ----

// World (x, z) of a point `lx` along a face of the box (cx, cz, w, d).
const onFace = (cx, cz, w, d, face, lx, out = 0.002) =>
  face === 'f' ? [cx + lx, cz + d / 2 + out] : face === 'r' ? [cx + w / 2 + out, cz - lx]
    : face === 'b' ? [cx - lx, cz - d / 2 - out] : [cx - w / 2 - out, cz + lx];

// A rubble-stone box with its windows cut in. wins: [{ face, x, y, w, h, kind }]
// with x along the face and y above the wall's base; kind 'bars' (default) is a
// narrow barred opening, 'frame' a glazed timber casement under a stone lintel.
function stoneBox(g, cx, y0, cz, w, h, d, o = {}, wins = []) {
  const holes = (o.holes || []).concat(wins.map((q) => ({
    face: q.face, x0: q.x - q.w / 2 - 0.055, x1: q.x + q.w / 2 + 0.055, y0: q.y - 0.05, y1: q.y + q.h + 0.06,
  })));
  stoneWall(g, cx, y0, cz, w, h, d, { ...o, holes });
  for (const q of wins) {
    const [x, z] = onFace(cx, cz, w, d, q.face, q.x);
    if (q.kind === 'frame') {
      windowAt(g, x, y0 + q.y, z + (q.face === 'f' ? 0.002 : 0), q.face, q.w, q.h, { shutters: false });
      const stage = g.stageId;
      g.stage(ST.walls).push({ x, y: y0 + q.y, z, ry: FACE[q.face] });
      g.mat('rock', DRESSED).box(0, q.h + 0.022, 0.014, q.w + 0.15, 0.05, 0.062);
      g.box(0, -0.06, 0.014, q.w + 0.13, 0.036, 0.075);
      g.pop().stage(stage);
    } else windowAt(g, x, y0 + q.y, z, q.face, q.w, q.h, { stone: true });
  }
}

// One hip slope laid in courses, in the current frame: x across, z running
// down the slope from 0 to sLen, width growing from W0 at the top to W1.
function hipSlope(g, W0, W1, sLen, key, o = {}) {
  const thatch = key === 'thatch', tile = key === 'roofTile';
  const base = o.tint || (thatch || tile ? '#ffffff' : '#b8805a');
  const pitch = thatch ? 0.2 : tile ? 0.125 : 0.115, t = thatch ? 0.055 : tile ? 0.022 : 0.015;
  const pieceW = thatch ? 0.34 : tile ? 0.26 : 0.13, under = thatch ? 0.06 : 0.016;
  const wAt = (z) => W0 + (W1 - W0) * Math.min(1, Math.max(0, z / sLen));
  const uy = under * 0.5;
  g.mat(key, shade(base, 0.62));
  if (W0 > 0.01) g.poly([V(-W0 / 2, uy, 0), V(-W1 / 2, uy, sLen), V(W1 / 2, uy, sLen), V(W0 / 2, uy, 0)]);
  else g.poly([V(0, uy, 0), V(-W1 / 2, uy, sLen), V(W1 / 2, uy, sLen)]);
  const nC = Math.max(2, Math.round(sLen / pitch)), cl = sLen / nC, tilt = Math.atan2(t, cl) * 0.9;
  for (let k = 0; k < nC; k++) {
    const Wk = wAt(k * cl + cl * 0.65);
    if (Wk < 0.035) continue;
    const nP = Math.max(1, Math.round(Wk / pieceW)), pw = Wk / nP, off = (k % 2) * 0.5;
    for (let i = -1; i < nP; i++) {
      let x0 = -Wk / 2 + (i + off) * pw, x1 = x0 + pw;
      x0 = Math.max(x0, -Wk / 2); x1 = Math.min(x1, Wk / 2);
      if (x1 - x0 < 0.02) continue;
      const rag = thatch ? g.rng() * 0.05 : tile ? 0 : g.rng() * 0.016, len = Math.min(cl * 1.3 + rag, sLen - k * cl);
      g.mat(key, shade(base, 0.82 + g.rng() * 0.34)).box((x0 + x1) / 2, under * 0.55 + g.rng() * 0.004, k * cl + len / 2, x1 - x0, t, len, { grain: 2, rx: -tilt, skin: 'y+z+' });
    }
  }
}

// A hipped roof on the plan (w, d): a pyramid, or with o.ridge a short ridge
// along x. o: tint, over (eaves), finial (a gilded ball and spike).
function hipRoof(g, cx, y0, cz, w, d, rise, key, o = {}) {
  const stage = g.stageId, over = o.over ?? 0.07, ridge = Math.max(0, Math.min(o.ridge || 0, w - 0.1));
  const hf = d / 2, hs = (w - ridge) / 2, tint = o.tint;
  g.push({ x: cx, y: y0, z: cz });
  g.stage(ST.frame).mat('wood', o.rafter || OAK);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.beam(V(sx * ridge / 2, rise - 0.04, 0), V(sx * (w / 2 - 0.02), -0.02, sz * (d / 2 - 0.02)), 0.04, 0.045);
  for (const sz of [-1, 1]) g.beam(V(0, rise - 0.04, 0), V(0, -0.02, sz * (d / 2 - 0.02)), 0.034, 0.04);
  if (ridge) g.box(0, rise - 0.07, 0, ridge, 0.05, 0.04, { grain: 0 });
  else for (const sx of [-1, 1]) g.beam(V(0, rise - 0.04, 0), V(sx * (w / 2 - 0.02), -0.02, 0), 0.034, 0.04);
  g.stage(ST.roof);
  for (const f of ['f', 'b']) {
    const a = Math.atan2(rise, hf), sLen = Math.hypot(rise, hf) + over / Math.cos(a);
    g.push({ ry: FACE[f] }).push({ y: rise, rx: a });
    hipSlope(g, ridge, ridge + ((w - ridge) * (hf + over)) / hf, sLen, key, { tint });
    g.pop().pop();
  }
  for (const f of ['r', 'l']) {
    const a = Math.atan2(rise, hs), sLen = Math.hypot(rise, hs) + over / Math.cos(a);
    g.push({ ry: FACE[f] }).push({ y: rise, z: ridge / 2, rx: a });
    hipSlope(g, 0, (d * (hs + over)) / hs, sLen, key, { tint });
    g.pop().pop();
  }
  // hip and ridge cappings
  const tile = key === 'roofTile', capKey = tile ? 'roofTile' : key, capTint = shade(tint || (tile || key === 'thatch' ? '#ffffff' : '#b8805a'), tile ? 0.92 : 0.7);
  const cr = tile ? 0.034 : key === 'thatch' ? 0.05 : 0.028, lift = tile ? 0.035 : key === 'thatch' ? 0.05 : 0.024;
  g.mat(capKey, capTint);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    g.rod(V(sx * ridge / 2, rise + lift, 0), V(sx * (w / 2 + over), lift - (over * rise) / hf, sz * (d / 2 + over)), cr * 0.9, cr, { seg: 6 });
  if (ridge) g.rod(V(-ridge / 2 - 0.02, rise + lift, 0), V(ridge / 2 + 0.02, rise + lift, 0), cr, cr, { seg: 6 });
  if (o.finial) {
    g.mat('wood', OAK).cyl(0, rise, 0, 0.022, 0.03, 0.07, { seg: 6 });
    g.mat('paint', o.finial).sphere(0, rise + 0.095, 0, 0.036, { seg: 8, rings: 6 });
    g.cone(0, rise + 0.12, 0, 0.014, 0.13, { seg: 6 });
  }
  g.pop().stage(stage);
}

// Battlements round the top of a wall: a course of blocks with merlons on it.
function parapet(g, cx, y, cz, w, d, o = {}) {
  const t = o.t || 0.1, hP = o.h ?? 0.09, mh = o.mh ?? 0.12;
  for (const f of ['f', 'r', 'b', 'l']) {
    const fb = f === 'f' || f === 'b', fw = fb ? w : d, fd = fb ? d : w;
    g.push({ x: cx, y, z: cz, ry: FACE[f] }).push({ z: fd / 2 - t / 2 });
    let x = -fw / 2 + t;
    const end = fw / 2 - t;
    while (x < end - 0.01) {
      let len = 0.15 + g.rng() * 0.12;
      if (end - x - len < 0.1) len = end - x;
      g.mat('rock', STONES[Math.floor(g.rng() * STONES.length)]).box(x + len / 2, 0, (g.rng() - 0.5) * 0.008, len - 0.008, hP, t);
      x += len;
    }
    const n = Math.max(2, Math.round(fw / 0.27)), step = fw / n, mw = step * 0.55;
    for (let i = 1; i < n; i++) g.mat('rock', STONES[(i * 3 + 2) % STONES.length]).box(-fw / 2 + i * step, hP, 0, mw, mh, t + 0.006);
    g.pop().pop();
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    g.mat('rock', DRESSED).box(cx + sx * (w / 2 - t / 2), y, cz + sz * (d / 2 - t / 2), t + 0.014, hP + mh + 0.015, t + 0.014);
}

// A round rubble tower: a mortar core with courses of blocks laid round it,
// r at the foot and o.r1 at the head (a battered wall).
// holes: [{ a, w, y0, y1 }], openings w wide centred on bearing a (0 = front, HP = right).
function roundStone(g, cx, y0, cz, r, h, o = {}) {
  const size = o.size || 1, holes = o.holes || [], r1 = o.r1 ?? r;
  g.mat('plaster', MORTAR).cyl(cx, y0, cz, r1 - 0.03, r - 0.03, h, { seg: 18 });
  let y = 0;
  while (y < h - 0.015) {
    let ch = (0.105 - 0.03 * Math.min(1, (y0 + y) / 0.6) + g.rng() * 0.03) * size;
    if (h - y - ch < 0.05 * size) ch = h - y;
    const rr = r + (r1 - r) * ((y + ch / 2) / h), n = Math.max(8, Math.round((TAU * rr) / (0.2 * size))), da = TAU / n, off = g.rng() * da;
    for (let i = 0; i < n; i++) {
      let spans = [[off + i * da, off + (i + 1) * da]];
      for (const hl of holes) {
        if (hl.y0 > y0 + y + ch - 0.012 || hl.y1 < y0 + y + 0.012) continue;
        const hw = hl.w / 2 / rr;
        spans = spans.flatMap(([s, e]) => {
          const turn = Math.round((hl.a - (s + e) / 2) / TAU) * TAU, a = hl.a - hw - turn, b = hl.a + hw - turn;
          return b <= s || a >= e ? [[s, e]] : [[s, Math.min(e, a)], [Math.max(s, b), e]];
        }).filter(([s, e]) => (e - s) * rr > 0.03);
      }
      for (const [s, e] of spans) {
        const am = (s + e) / 2, len = 2 * rr * Math.sin((e - s) / 2), proud = 0.004 + g.rng() * 0.024 * Math.min(1.4, size);
        const rc = rr * Math.cos((e - s) / 2) + proud - 0.035;
        g.mat('rock', STONES[Math.floor(g.rng() * STONES.length)]).box(cx + Math.sin(am) * rc, y0 + y + 0.006, cz + Math.cos(am) * rc, len - 0.01, ch - 0.012, 0.07, { ry: am, skin: 'z+' });
      }
    }
    y += ch;
  }
}

// The crown of a round tower: a ring of corbels, a dressed course and battlements.
function roundCrown(g, cx, y, cz, r, o = {}) {
  const t = o.t || 0.09, hP = o.h ?? 0.09, mh = o.mh ?? 0.12, out = o.out ?? 0.07, R = r + out;
  const n = o.n || 2 * Math.max(4, Math.round((TAU * R) / 0.46)), da = TAU / n;
  for (let i = 0; i < n * 2; i++) {
    const a = (i * da) / 2;
    g.mat('rock', i % 2 ? DRESSED : '#cbc3ae').box(cx + Math.sin(a) * (r + out * 0.4), y - 0.09, cz + Math.cos(a) * (r + out * 0.4), 0.05, 0.09, out * 1.3 + 0.05, { ry: a });
  }
  g.mat('rock', DRESSED).cyl(cx, y, cz, R + 0.01, R + 0.01, 0.045, { seg: n * 2 });
  const rc = (R - t / 2) * Math.cos(da / 2), len = 2 * R * Math.sin(da / 2);
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * da, px = cx + Math.sin(a) * rc, pz = cz + Math.cos(a) * rc;
    g.mat('rock', STONES[(i * 3 + 1) % STONES.length]).box(px, y + 0.045, pz, len, hP, t, { ry: a });
    if (i % 2 === 0) g.mat('rock', STONES[(i * 3 + 2) % STONES.length]).box(px, y + 0.045 + hP, pz, len * 0.86, mh, t + 0.008, { ry: a });
  }
}

// A many-sided spire laid in courses on a round (or square) top.
function coneRoof(g, cx, y0, cz, r, rise, key, o = {}) {
  const stage = g.stageId, n = o.n || 10, over = o.over ?? 0.04, da = TAU / n, hs = r * Math.cos(da / 2);
  const a = Math.atan2(rise, hs), sLen = Math.hypot(rise, hs) + over / Math.cos(a), W = 2 * Math.tan(da / 2) * (hs + over), R = (hs + over) / Math.cos(da / 2);
  g.push({ x: cx, y: y0, z: cz });
  g.stage(ST.frame).mat('wood', o.rafter || OAK);
  for (let i = 0; i < n; i += 2) g.beam(V(0, rise - 0.05, 0), V(Math.sin(i * da) * (r - 0.02), -0.02, Math.cos(i * da) * (r - 0.02)), 0.03, 0.035);
  g.stage(ST.roof);
  for (let i = 0; i < n; i++) {
    g.push({ ry: (i + 0.5) * da }).push({ y: rise, rx: a });
    hipSlope(g, 0, W, sLen, key, { tint: o.tint });
    g.pop().pop();
  }
  const tile = key === 'roofTile', cr = tile ? 0.026 : 0.02, lift = tile ? 0.03 : 0.02;
  g.mat(key, shade(o.tint || (tile ? '#ffffff' : '#b8805a'), tile ? 0.92 : 0.72));
  for (let i = 0; i < n; i++) g.rod(V(0, rise + lift, 0), V(Math.sin(i * da) * R, lift - (over * rise) / hs, Math.cos(i * da) * R), cr * 0.5, cr, { seg: 5 });
  if (o.finial) {
    g.mat('paint', o.finial).cyl(0, rise - 0.02, 0, 0.02, 0.05, 0.1, { seg: 8 });
    g.sphere(0, rise + 0.105, 0, 0.036, { seg: 8, rings: 6 });
  }
  g.pop().stage(stage);
}

// A painted board hanging from a scrolled iron bracket, square to the wall.
function hangingSign(g, x, y, z, face, o = {}) {
  const out = o.out || 0.32, bh = 0.2, bw = 0.2, stage = g.stageId;
  g.stage(ST.fit).push({ x, y, z, ry: FACE[face] });
  g.mat('iron', IRON).box(0, 0, out / 2, 0.014, 0.014, out);
  g.beam(V(0, -0.15, 0.004), V(0, -0.006, out * 0.62), 0.01, 0.01);
  g.torus(0, -0.05, out * 0.2, 0.03, 0.005, { ry: HP, seg: 10 });
  g.sphere(0, 0.007, out + 0.008, 0.012, { seg: 6, rings: 4 });
  const zc = out * 0.58;
  for (const s of [-1, 1]) g.box(0, -0.045, zc + s * (bw / 2 - 0.03), 0.005, 0.045, 0.005);
  g.mat('wood', OAK).box(0, -0.05 - bh - 0.012, zc, 0.026, bh + 0.024, bw + 0.024);
  for (const sx of [-1, 1]) {
    g.mat('paint', o.color || '#2f7a48').box(sx * 0.0135, -0.05 - bh, zc, 0.003, bh, bw);
    // a foaming tankard, gilded
    g.mat('paint', o.emblem || GOLD).cyl(0, 0, 0, 0.036, 0.042, 0.004, { x: sx * 0.016, y: -0.05 - bh * 0.56, z: zc - 0.01, rz: HP, seg: 10 });
    g.mat('paint', '#f6f0e0').cyl(0, 0, 0, 0.03, 0.03, 0.004, { x: sx * 0.0165, y: -0.05 - bh * 0.3, z: zc - 0.01, rz: HP, seg: 8 });
    g.mat('paint', o.emblem || GOLD).torus(sx * 0.016, -0.05 - bh * 0.56, zc + 0.045, 0.022, 0.006, { ry: HP, seg: 8 });
  }
  g.pop().stage(stage);
}

function bench(g, x, y, z, len, ry = 0) {
  g.push({ x, y, z, ry });
  g.mat('planks', GREY).box(0, 0.105, 0, len, 0.02, 0.085, { grain: 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * (len / 2 - 0.05), 0, 0, 0.022, 0.105, 0.075, { grain: 1 });
  g.box(0, 0.045, 0, len - 0.1, 0.018, 0.018, { grain: 0 });
  g.pop();
}

function table(g, x, y, z, len, ry = 0) {
  g.push({ x, y, z, ry });
  g.mat('planks', '#b09672').box(0, 0.2, 0, len, 0.022, 0.21, { grain: 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.beam(V(sx * (len / 2 - 0.07), 0, sz * 0.09), V(sx * (len / 2 - 0.07), 0.2, sz * 0.02), 0.022, 0.022);
  g.box(0, 0.09, 0, len - 0.14, 0.018, 0.018, { grain: 0 });
  g.pop();
}

function tankard(g, x, y, z) {
  g.mat('iron', '#b4b6bc').cyl(x, y, z, 0.013, 0.015, 0.034, { seg: 8 });
  g.torus(x + 0.018, y + 0.018, z, 0.01, 0.003, { seg: 8 });
  g.mat('leather', '#f6f1e2').cyl(x, y + 0.034, z, 0.0125, 0.0125, 0.006, { seg: 8 });
}

// An iron fire basket; the coals and flames light up at night.
function fireBasket(g, x, y, z, s = 1) {
  g.push({ x, y, z, s });
  g.mat('iron', '#3c3e42').lathe(0, 0, 0, [[0.02, 0], [0.075, 0.03], [0.095, 0.09]], { seg: 10 });
  g.torus(0, 0.09, 0, 0.095, 0.007, { rx: HP, seg: 12 });
  for (let k = 0; k < 6; k++) g.rod(V(Math.cos(k * TAU / 6) * 0.03, 0.008, Math.sin(k * TAU / 6) * 0.03), V(Math.cos(k * TAU / 6) * 0.097, 0.092, Math.sin(k * TAU / 6) * 0.097), 0.005, 0.005, { seg: 4 });
  g.mat('glow', '#ffffff').sphere(0, 0.08, 0, 0.08, { sy: 0.45, seg: 8, rings: 5 });
  g.mat('glow', '#ffb060');
  for (const [fx, fz, h] of [[0, 0, 0.14], [0.03, 0.02, 0.09], [-0.03, -0.01, 0.1], [0, -0.035, 0.08]]) g.cone(fx, 0.09, fz, 0.03, h, { seg: 6 });
  g.pop();
}

// ... standing on three legs,
function brazier(g, x, y, z, s = 1) {
  g.push({ x, y, z, s });
  g.mat('iron', '#3c3e42');
  for (let k = 0; k < 3; k++) {
    const a = (k * TAU) / 3 + 0.4;
    g.rod(V(Math.cos(a) * 0.095, 0, Math.sin(a) * 0.095), V(Math.cos(a) * 0.04, 0.2, Math.sin(a) * 0.04), 0.008, 0.008, { seg: 5 });
  }
  fireBasket(g, 0, 0.19, 0);
  g.pop();
}

// ... or carried out from a wall on an iron arm.
function cresset(g, x, y, z, face, out = 0.2) {
  g.push({ x, y, z, ry: FACE[face] });
  g.mat('iron', '#3c3e42').box(0, 0, out / 2, 0.016, 0.016, out + 0.02);
  g.beam(V(0, -0.15, 0.004), V(0, -0.006, out * 0.72), 0.011, 0.011);
  fireBasket(g, 0, 0.014, out, 0.85);
  g.pop();
}

function bell(g, x, y, z, r) {
  g.mat('paint', '#c9a23c').lathe(x, y, z, [[r, 0], [r * 0.84, r * 0.14], [r * 0.6, r * 0.78], [r * 0.4, r * 1.08], [r * 0.14, r * 1.2], [0.001, r * 1.22]], { seg: 10 });
  g.mat('iron', '#2e2f33').sphere(x, y - r * 0.05, z, r * 0.2, { seg: 6, rings: 4 });
}

function noticeBoard(g, x, z, ry = 0) {
  g.push({ x, y: 0, z, ry });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * 0.17, 0, 0, 0.03, 0.44, 0.03, { grain: 1 });
  g.mat('planks', GREY).box(0, 0.17, 0, 0.32, 0.22, 0.016, { grain: 0 });
  for (const s of [-1, 1]) g.mat('shingle', '#9a5c3c').box(0, 0.43, s * 0.03, 0.42, 0.012, 0.085, { rx: s * 0.55 });
  g.mat('plaster', '#f6f0dc');
  g.box(-0.08, 0.25, 0.01, 0.09, 0.11, 0.004, { rz: 0.05 }); g.box(0.05, 0.27, 0.01, 0.1, 0.08, 0.004, { rz: -0.04 }); g.box(0.07, 0.19, 0.011, 0.07, 0.06, 0.004, { rz: 0.1 });
  g.mat('paint', '#b02a22').sphere(-0.08, 0.26, 0.014, 0.008, { seg: 5, rings: 3 });
  g.pop();
}

// Spears and round shields on a rack; the wall is behind it (local -z).
function weaponRack(g, x, z, ry = 0) {
  g.push({ x, y: 0, z, ry });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * 0.22, 0, 0, 0.03, 0.32, 0.03, { grain: 1 });
  for (const yy of [0.1, 0.28]) g.box(0, yy, 0.01, 0.48, 0.022, 0.022, { grain: 0 });
  for (let i = 0; i < 4; i++) {
    const xx = -0.17 + i * 0.075;
    g.mat('wood', '#b39c78').rod(V(xx, 0, 0.06), V(xx + (g.rng() - 0.5) * 0.02, 0.54, -0.02), 0.006, 0.006, { seg: 5 });
    g.mat('iron', '#a4a8ae').cone(0, 0, 0, 0.011, 0.06, { x: xx, y: 0.565, z: -0.024, rx: -0.15, seg: 5 });
  }
  for (const [sx, col] of [[0.13, BLUE], [0.13, GOLD]]) {
    const big = col === BLUE;
    g.mat('paint', col).cyl(0, 0, 0, big ? 0.085 : 0.03, big ? 0.085 : 0.03, 0.012, { x: sx, y: 0.17, z: big ? 0.035 : 0.044, rx: HP, seg: 12 });
  }
  g.mat('iron', '#8a8c90').torus(0.13, 0.17, 0.04, 0.085, 0.005, { seg: 14 });
  g.pop();
}

// A straw-stuffed pell for sword practice.
function dummy(g, x, z, ry = 0) {
  g.push({ x, y: 0, z, ry });
  g.mat('wood', OAK);
  g.rod(V(0, 0, 0), V(0, 0.42, 0), 0.016, 0.013, { seg: 6 });
  g.box(0, 0, 0, 0.22, 0.025, 0.03, { grain: 0 }); g.box(0, 0, 0, 0.03, 0.025, 0.22, { grain: 2 });
  g.rod(V(-0.15, 0.33, 0), V(0.15, 0.33, 0), 0.01, 0.01, { seg: 5 });
  g.mat('fabric', '#b89a64').lathe(0, 0.16, 0, [[0.03, 0], [0.066, 0.03], [0.072, 0.12], [0.056, 0.2], [0.02, 0.225]], { seg: 9 });
  g.sphere(0, 0.43, 0, 0.042, { seg: 8, rings: 6 });
  g.mat('rope', '#6a5a40').torus(0, 0.25, 0, 0.07, 0.005, { rx: HP, seg: 10 });
  g.mat('iron', '#9a9ca2').sphere(0, 0.44, 0, 0.047, { seg: 8, rings: 5, t0: 0, t1: HP });
  g.mat('paint', '#b8372a').cyl(0, 0, 0, 0.075, 0.075, 0.012, { x: -0.15, y: 0.3, z: 0.02, rx: HP, seg: 12 });
  g.mat('paint', GOLD).cyl(0, 0, 0, 0.022, 0.022, 0.012, { x: -0.15, y: 0.3, z: 0.028, rx: HP, seg: 8 });
  g.mat('wood', '#c9b48c').box(0.15, 0.3, 0.02, 0.014, 0.2, 0.01, { rz: -0.4 });
  g.pop();
}

function archeryButt(g, x, z, ry = 0) {
  g.push({ x, y: 0, z, ry });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.rod(V(sx * 0.15, 0, 0.05), V(sx * 0.05, 0.47, -0.05), 0.011, 0.009, { seg: 5 });
  g.rod(V(0, 0, -0.24), V(0, 0.45, -0.06), 0.011, 0.009, { seg: 5 });
  g.push({ y: 0.29, z: -0.005, rx: -0.2 });
  g.mat('thatch', '#d8c68a').cyl(0, 0, 0, 0.17, 0.17, 0.07, { x: 0, y: 0, z: 0, rx: HP, seg: 14 });
  const rings = [['#f6f0e0', 0.14], [BLUE, 0.1], ['#c23a2c', 0.064], [GOLD, 0.028]];
  rings.forEach(([col, r], i) => g.mat('paint', col).cyl(0, 0, 0, r, r, 0.004, { x: 0, y: 0, z: 0.036 + i * 0.002, rx: HP, seg: 14 }));
  for (const [ax, ay] of [[0.03, 0.02], [-0.05, 0.06], [0.07, -0.05]]) {
    g.mat('wood', '#c9b48c').rod(V(ax, ay, 0.03), V(ax * 1.3, ay * 1.2 + 0.02, 0.2), 0.003, 0.003, { seg: 4 });
    g.mat('fabric', '#f0ece0').box(ax * 1.28, ay * 1.19 + 0.012, 0.19, 0.003, 0.02, 0.03);
  }
  g.pop().pop();
}

// A balance with two hanging pans.
function scales(g, x, y, z) {
  g.push({ x, y, z });
  g.mat('wood', OAK).box(0, 0, 0, 0.12, 0.02, 0.12, { grain: 0 });
  g.rod(V(0, 0.02, 0), V(0, 0.34, 0), 0.012, 0.01, { seg: 6 });
  g.mat('iron', IRON).rod(V(-0.15, 0.33, 0), V(0.15, 0.33, 0), 0.006, 0.006, { seg: 5 });
  for (const sx of [-1, 1]) {
    const py = sx > 0 ? 0.16 : 0.19;
    for (let k = 0; k < 3; k++) {
      const a = (k * TAU) / 3;
      g.rod(V(sx * 0.14, 0.33, 0), V(sx * 0.14 + Math.cos(a) * 0.045, py, Math.sin(a) * 0.045), 0.002, 0.002, { seg: 4 });
    }
    g.mat('paint', '#c9a23c').cyl(sx * 0.14, py - 0.008, 0, 0.055, 0.04, 0.012, { seg: 10 });
    g.mat('iron', IRON);
  }
  g.mat('iron', '#6a6c70').cyl(0.14, 0.164, 0, 0.018, 0.022, 0.03, { seg: 8 });
  g.mat('fabric', '#b8a070').sphere(-0.14, 0.215, 0, 0.032, { sy: 0.8, seg: 7, rings: 5 });
  g.pop();
}

// A half-barrel tub of flowers.
function planter(g, x, z, cols) {
  g.mat('planks', '#9c8669').lathe(x, 0, z, [[0.085, 0], [0.105, 0.1]], { seg: 10, uvRep: [2, 0.3] });
  g.mat('iron', '#47494d').cyl(x, 0.06, z, 0.1, 0.1, 0.012, { seg: 10, open: true });
  g.mat('leather', '#4a3828').cyl(x, 0.085, z, 0.098, 0.098, 0.01, { seg: 10 });
  for (let i = 0; i < 9; i++) {
    const a = g.rng() * TAU, r = g.rng() * 0.07;
    g.mat('leather', i % 2 ? '#5a9a38' : '#44822c').sphere(x + Math.cos(a) * r, 0.12, z + Math.sin(a) * r, 0.036, { sy: 0.9, seg: 6, rings: 4 });
    g.mat('leather', cols[i % cols.length]).sphere(x + Math.cos(a) * r * 1.05, 0.15 + g.rng() * 0.02, z + Math.sin(a) * r * 1.05, 0.017, { seg: 5, rings: 4 });
  }
}

// A round shield hung on a wall face (drawn in the face's frame at lx, y).
function shieldOn(g, x, y, z, face, col, boss = GOLD, r = 0.08) {
  g.push({ x, y, z, ry: FACE[face] });
  g.mat('paint', col).cyl(0, 0, 0, r, r, 0.012, { x: 0, y: 0, z: 0.008, rx: HP, seg: 12 });
  g.mat('paint', boss).cyl(0, 0, 0, r * 0.3, r * 0.3, 0.012, { x: 0, y: 0, z: 0.016, rx: HP, seg: 8 });
  g.mat('iron', '#8a8c90').torus(0, 0, 0.014, r, 0.005, { seg: 14 });
  g.pop();
}

// ------------------------------------------------------------------- inn ----

export function inn() {
  const g = new Geo(211);
  const cz = -0.45, gw = 2.2, gd = 1.5, gh = 0.62, ph = 0.07;
  const fw = 2.34, fd = 1.64, fh = 0.5, y1 = ph + gh, front = cz + gd / 2;
  const dw = 0.36, dh = 0.56, dr = 0.12, CREAM = '#f4e2b8', RED = '#b8372a', GREEN = '#2f7a48';
  g.stage(ST.base);
  stoneWall(g, 0, 0, cz, gw + 0.12, ph + 0.05, gd + 0.12, { size: 1.5, quoins: false });
  // rubble ground floor: the tap-room, with shuttered windows set in deep reveals
  g.stage(ST.walls);
  const wy = 0.2, ww = 0.2, wh = 0.24, hw = ww + 0.052;
  stoneBox(g, 0, ph, cz, gw, gh, gd, { size: 1.1, holes: [
    { face: 'f', arch: true, cx: 0, hs: dh - dr, a: dw / 2 + 0.085, b: dr + 0.085 },
    { face: 'f', x0: -0.72 - hw, x1: -0.72 + hw, y0: wy - 0.04, y1: wy + wh + 0.04 },
    { face: 'f', x0: 0.72 - hw, x1: 0.72 + hw, y0: wy - 0.04, y1: wy + wh + 0.04 },
  ] }, [{ face: 'r', x: 0, y: 0.24, w: 0.13, h: 0.2 }, { face: 'b', x: 0.5, y: 0.24, w: 0.13, h: 0.2 }]);
  door(g, 0, ph, front + 0.004, 'f', dw, dh, { paint: GREEN, arch: dr, frame: 'stone', lantern: 'r' });
  const fl = ['#e23a34', '#f6c832', '#fbf6ea', '#e86a9a'];
  for (const sx of [-1, 1]) windowAt(g, sx * 0.72, ph + wy, front + 0.004, 'f', ww, wh, { shutter: RED, flowers: fl });
  ivy(g, gw / 2 + 0.02, ph, cz + 0.42, 'r', 0.4, 0.8);
  // the great hearth's stack, up the left gable
  stoneWall(g, -gw / 2 - 0.1, 0, cz - 0.1, 0.3, y1, 0.44, { size: 0.95, quoins: false });
  // posts either side of the door carry the jetty
  g.stage(ST.upper).mat('wood', OAK);
  for (const sx of [-1, 1]) {
    g.box(sx * 0.4, 0, front + 0.045, 0.05, y1 - 0.05, 0.05, { grain: 1 });
    g.beam(V(sx * 0.4, y1 - 0.24, front + 0.045), V(sx * 0.56, y1 - 0.06, front + 0.045), 0.035, 0.035);
  }
  for (let i = 0; i <= 12; i++) g.box(-fw / 2 + 0.04 + (i * (fw - 0.08)) / 12, y1 - 0.045, cz, 0.045, 0.055, fd + 0.03, { grain: 2 });
  timberBox(g, 0, y1, cz, fw, fh, fd, { plaster: CREAM, studs: 0.33 });
  stoneWall(g, -fw / 2 - 0.03, y1, cz - 0.1, 0.24, fh + 0.35, 0.34, { size: 0.85, quoins: false });
  const f2 = cz + fd / 2 + 0.014, sw = { shutter: RED, flowers: fl };
  for (const x of [-0.78, 0, 0.78]) windowAt(g, x, y1 + 0.16, f2, 'f', 0.19, 0.2, x ? sw : { shutter: RED });
  for (const lx of [-0.36, 0.36]) windowAt(g, fw / 2 + 0.014, y1 + 0.16, cz - lx, 'r', 0.19, 0.2, { shutter: RED });
  windowAt(g, -fw / 2 - 0.014, y1 + 0.16, cz + 0.42, 'l', 0.19, 0.2, { shutter: RED });
  windowAt(g, -0.4, y1 + 0.16, cz - fd / 2 - 0.014, 'b', 0.19, 0.2, { shutter: RED });
  const yr = y1 + fh;
  gableRoof(g, 0, yr, cz, fw, fd, 0.95, { key: 'thatch', gable: 'plaster', gableTint: CREAM, gableFrame: true, over: 0.09, overG: 0.08 });
  // a little shingled dormer breaking through the thatch
  const dfz = cz + fd / 2;
  g.stage(ST.frame).mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * 0.2, yr - 0.02, dfz - 0.02, 0.04, 0.46, 0.04, { grain: 1 });
  g.box(0, yr + 0.16, dfz - 0.01, 0.4, 0.035, 0.035, { grain: 0 });
  g.mat('plaster', CREAM).box(0, yr - 0.02, dfz - 0.2, 0.4, 0.46, 0.38);
  gableRoof(g, 0, yr + 0.44, dfz - 0.3, 0.7, 0.46, 0.2, { key: 'shingle', tint: '#8a5a3c', ry: HP, over: 0.04, overG: 0.05, gable: 'planks', gableTint: OAK });
  windowAt(g, 0, yr + 0.21, dfz - 0.006, 'f', 0.15, 0.17, { shutters: false });
  chimney(g, -fw / 2 - 0.02, y1 + fh + 0.35, cz - 0.1, 0.2, 0.95);
  chimney(g, 0.72, yr + 0.5, cz - 0.3, 0.2, 0.78);
  hangingSign(g, 0.42, y1 + 0.36, f2, 'f', { out: 0.34, color: GREEN });
  // the yard: a long table and benches, casks, firewood for the hearth
  g.stage(ST.fit);
  table(g, -0.8, 0, 0.98, 0.5);
  bench(g, -0.8, 0, 0.8, 0.46); bench(g, -0.8, 0, 1.16, 0.46);
  tankard(g, -0.92, 0.222, 0.95); tankard(g, -0.7, 0.222, 1.03); tankard(g, -0.78, 0.222, 0.93);
  g.mat('roofTile', '#c0703c').lathe(-0.62, 0.222, 0.95, [[0.016, 0], [0.026, 0.02], [0.02, 0.045], [0.011, 0.06], [0.014, 0.07]], { seg: 8 });
  barrel(g, 0.74, 0, 1.02); tankard(g, 0.72, 0.27, 1.01); tankard(g, 0.78, 0.27, 1.05);
  g.mat('bark');
  for (const [sx, sz] of [[0.52, 1.08], [0.92, 1.16]]) { g.cyl(sx, 0, sz, 0.05, 0.055, 0.11, { seg: 8 }); g.mat('wood', '#d2bd94').cyl(sx, 0.108, sz, 0.047, 0.047, 0.005, { seg: 8 }); g.mat('bark'); }
  barrel(g, 0.98, 0, front + 0.14); barrel(g, 1.16, 0, front + 0.22, { s: 0.9 }); barrel(g, 1.06, 0.27, front + 0.17, { s: 0.8 });
  crate(g, -0.34, 0, front + 0.16, { ry: 0.2, s: 0.8 });
  firewood(g, gw / 2 + 0.09, 0.01, cz - 0.42, 0.44, 0.22, { ry: HP });
  bucket(g, 0.42, 0, front + 0.18);
  sack(g, -1.2, 0, front + 0.2, { ry: 0.5 }); sack(g, -1.08, 0, front + 0.16, { ry: 1.4 });
  return { parts: g.build({ grime: 0.25 }), height: yr + 1.1, smoke: [-fw / 2 - 0.02, y1 + fh + 1.46, cz - 0.1] };
}

// ---------------------------------------------------------------- school ----

export function school() {
  const g = new Geo(223);
  const cz = -0.2, w = 2.2, d = 1.25, ph = 0.16, wh = 0.68, front = cz + d / 2;
  const WHITE = '#f8f0dc', BLU = '#2f5fae', SHUT = '#3a6ec0';
  g.stage(ST.base);
  stoneWall(g, 0, 0, cz, w + 0.1, ph, d + 0.1, { size: 1.05, quoins: false });
  g.mat('rock', STONES[1]).box(0, 0, front + 0.17, 0.52, 0.11, 0.24);
  g.mat('rock', STONES[4]).box(0, 0, front + 0.34, 0.64, 0.055, 0.16);
  // one long, light schoolroom
  g.stage(ST.walls);
  timberBox(g, 0, ph, cz, w, wh, d, { plaster: WHITE, studs: 0.37 });
  const f = front + 0.014, fl = ['#3a74d0', '#fbf6ea', '#f6c832'];
  door(g, 0, ph, f, 'f', 0.3, 0.52, { paint: BLU, frame: 'timber', arch: 0.07, lantern: 'r', steps: false });
  const tall = { shutter: SHUT, flowers: fl };
  for (const sx of [-1, 1]) windowAt(g, sx * 0.66, ph + 0.2, f, 'f', 0.17, 0.32, tall);
  for (const lx of [-0.3, 0.3]) windowAt(g, w / 2 + 0.014, ph + 0.2, cz - lx, 'r', 0.17, 0.32, { shutter: SHUT });
  windowAt(g, -w / 2 - 0.014, ph + 0.2, cz, 'l', 0.17, 0.32, { shutter: SHUT });
  for (const sx of [-1, 1]) windowAt(g, sx * 0.55, ph + 0.2, cz - d / 2 - 0.014, 'b', 0.17, 0.32, { shutter: SHUT });
  const yr = ph + wh, rise = 0.72;
  gableRoof(g, 0, yr, cz, w, d, rise, { key: 'shingle', tint: '#a8603e', gable: 'plaster', gableTint: WHITE, gableFrame: true, over: 0.08, overG: 0.08 });
  // bell turret astride the ridge
  const ty = yr + rise - 0.1;
  g.stage(ST.roof).mat('paint', BLU).box(0, ty - 0.1, cz, 0.32, 0.23, 0.32);
  g.mat('wood', OAK).box(0, ty + 0.13, cz, 0.36, 0.022, 0.36, { grain: 0 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.box(sx * 0.13, ty + 0.15, cz + sz * 0.13, 0.036, 0.36, 0.036, { grain: 1 });
    g.beam(V(sx * 0.13, ty + 0.4, cz + sz * 0.13), V(sx * 0.045, ty + 0.5, cz + sz * 0.13), 0.022, 0.022);
  }
  g.box(0, ty + 0.51, cz, 0.34, 0.035, 0.34, { grain: 0 });
  g.box(0, ty + 0.455, cz, 0.3, 0.035, 0.035, { grain: 0 });
  g.stage(ST.fit);
  bell(g, 0, ty + 0.165, cz, 0.095);
  g.mat('iron', IRON).box(0, ty + 0.275, cz, 0.012, 0.18, 0.012);
  g.mat('rope', '#8a7a5c').rod(V(0.09, ty + 0.455, cz), V(0.105, ty + 0.15, cz + 0.03), 0.004);
  hipRoof(g, 0, ty + 0.545, cz, 0.34, 0.34, 0.3, 'shingle', { tint: '#a8603e', over: 0.05, finial: GOLD });
  chimney(g, -0.8, yr + 0.25, cz - 0.25, 0.19, 0.72);
  // yard
  g.stage(ST.fit);
  noticeBoard(g, 1.0, 0.76, -0.25);
  bench(g, -0.66, 0, front + 0.14, 0.5);
  bench(g, 0.66, 0, front + 0.14, 0.44);
  fence(g, V(-1.42, 0, 0.92), V(-0.5, 0, 0.92));
  fence(g, V(-1.42, 0, 0.92), V(-1.42, 0, 0.36));
  barrel(g, -1.22, 0, front + 0.02, { s: 0.9 });
  bucket(g, -1.06, 0, front + 0.14);
  firewood(g, w / 2 + 0.1, 0.01, cz - 0.42, 0.34, 0.18, { ry: HP });
  // a slate and an abacus left on the bench
  g.mat('iron', '#3a3c42').box(0.62, 0.126, front + 0.14, 0.07, 0.006, 0.055, { ry: 0.3 });
  g.mat('wood', '#c9b48c').box(0.76, 0.126, front + 0.14, 0.06, 0.05, 0.012);
  return { parts: g.build({ grime: 0.25 }), height: yr + rise + 0.1, smoke: [-0.8, yr + 1.1, cz - 0.25] };
}

// -------------------------------------------------------------- barracks ----

// One boarded face in the current frame: x across, y up, z = 0 the face.
function boards(g, w, h, tint, key = 'planks') {
  const n = Math.max(2, Math.round(w / 0.075)), bw = w / n;
  for (let i = 0; i < n; i++) g.mat(key, shade(tint, 0.84 + g.rng() * 0.3)).box(-w / 2 + bw * (i + 0.5), 0, -0.004 + g.rng() * 0.006, bw - 0.006, h - g.rng() * 0.01, 0.016, { grain: 1 });
}

export function barracks() {
  const g = new Geo(229);
  const RED = '#8a2e26', CRIM = '#b8342a', SLATE = '#6c88c4', BOARD = '#a07c54';
  // the hall
  const cx = 0.22, cz = -0.585, w = 2.04, d = 1.35, ph = 0.08, H = 1.02, front = cz + d / 2; // x -0.8..1.24, z -1.26..0.09
  // the gatehouse, standing forward of it
  const gx = 0.05, gw = 1.0, gd = 0.56, gH = 1.36, gz = front + 0.06, gf = gz + gd / 2;
  const dw = 0.5, dh = 0.66, dr = 0.18;
  // the great round tower on the front-left corner, and the stair turret behind
  const tx = -0.88, tz = -0.02, tr = 0.4, tH = 2.14;
  const bx = 1.0, bz = -1.02, bw = 0.56, bH = 1.62;
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w + 0.14, ph + 0.05, d + 0.14, { size: 1.6, quoins: false });
  stoneWall(g, gx, 0, gz + 0.1, gw + 0.12, ph + 0.05, gd - 0.08, { size: 1.6, quoins: false, skip: ['b'] });
  roundStone(g, tx, 0, tz, tr + 0.08, 0.22, { size: 1.5, r1: tr + 0.02 });

  // the hall: thick rubble walls and slit windows
  g.stage(ST.walls);
  const gl = gx - cx;
  stoneBox(g, cx, ph, cz, w, H, d, { size: 1.3, holes: [{ face: 'f', x0: gl - gw / 2 + 0.05, x1: gl + gw / 2 - 0.05, y0: 0, y1: H }] }, [
    { face: 'f', x: 0.65, y: 0.5, w: 0.07, h: 0.22 },
    { face: 'r', x: -0.24, y: 0.6, w: 0.07, h: 0.22 },
    { face: 'b', x: 0.5, y: 0.6, w: 0.07, h: 0.22 }, { face: 'b', x: -0.15, y: 0.6, w: 0.07, h: 0.22 },
    { face: 'l', x: -0.34, y: 0.6, w: 0.07, h: 0.22 },
  ]);
  for (const z of [-0.02, -0.62]) buttress(g, cx + w / 2 + 0.02, 0, z, 'r', 0.22, 0.72, 0.16);
  for (const x of [0.1, -0.5]) buttress(g, x, 0, cz - d / 2 - 0.02, 'b', 0.22, 0.72, 0.16);
  // gatehouse: the great gate under its arch
  stoneBox(g, gx, ph, gz, gw, H, gd, { size: 1.2, skip: ['b'], holes: [
    { face: 'f', arch: true, cx: 0, hs: dh - dr, a: dw / 2 + 0.085, b: dr + 0.085 },
  ] }, [{ face: 'r', x: -0.12, y: 0.56, w: 0.06, h: 0.2 }, { face: 'l', x: 0.12, y: 0.56, w: 0.06, h: 0.2 }]);
  door(g, gx, ph, gf + 0.004, 'f', dw, dh, { double: true, paint: RED, arch: dr, frame: 'stone' });
  g.stage(ST.fit).mat('iron', '#8a8c90');
  for (const yy of [0.07, 0.31, 0.41]) for (const xx of [-0.2, -0.13, -0.06, 0.06, 0.13, 0.2]) g.sphere(gx + xx, ph + yy, gf + 0.036, 0.011, { seg: 5, rings: 3 });
  // the teeth of the portcullis, drawn up into the head of the arch
  g.mat('iron', '#34363b');
  for (let k = -3; k <= 3; k++) {
    const px = gx + k * 0.066, top = ph + dh - dr + dr * Math.sqrt(1 - (k * 0.066 / (dw / 2)) ** 2), y0 = ph + dh - dr + 0.035;
    if (top - y0 > 0.02) g.box(px, y0, gf + 0.046, 0.016, top - y0, 0.014);
    g.cone(0, 0, 0, 0.012, 0.04, { x: px, y: y0 - 0.018, z: gf + 0.046, rx: Math.PI, seg: 4 });
  }
  g.box(gx, ph + dh - dr + 0.07, gf + 0.05, dw - 0.06, 0.016, 0.012);
  // round tower, lower lift
  const slits = [[0.78, 0.62], [-0.72, 1.24], [-1.7, 0.66], [-2.5, 1.3], [2.2, 1.5], [0.95, 1.58]];
  const holes = slits.map(([a, y]) => ({ a, w: 0.17, y0: y - 0.05, y1: y + 0.28 }));
  g.stage(ST.walls);
  roundStone(g, tx, 0.22, tz, tr + 0.015, 0.9, { size: 1.25, r1: tr, holes });
  // stair turret, as far as the wall-head
  stoneBox(g, bx, 0, bz, bw, ph + H, bw, { size: 1.2, skip: ['f', 'l'] }, [{ face: 'r', x: 0, y: 0.6, w: 0.07, h: 0.22 }, { face: 'b', x: 0, y: 0.7, w: 0.07, h: 0.22 }]);

  // upper works: wall-walks and battlements
  g.stage(ST.upper);
  g.mat('rock', DRESSED).box(cx, ph + H, cz, w + 0.07, 0.04, d + 0.07);
  parapet(g, cx, ph + H + 0.04, cz, w + 0.08, d + 0.08, { t: 0.11 });
  stoneWall(g, gx, ph + H, gz, gw, gH - H, gd, { size: 1.1 });
  g.mat('rock', DRESSED).box(gx, ph + gH, gz, gw + 0.07, 0.04, gd + 0.07);
  parapet(g, gx, ph + gH + 0.04, gz, gw + 0.08, gd + 0.08, { t: 0.1 });
  g.mat('rock', DRESSED).cyl(tx, 1.12, tz, tr + 0.03, tr + 0.03, 0.04, { seg: 20 });
  roundStone(g, tx, 1.16, tz, tr, tH - 1.16, { size: 1.1, holes });
  for (const [a, y] of slits) {
    g.push({ x: tx, y: 0, z: tz, ry: a });
    windowAt(g, 0, y, tr + 0.004, 'f', 0.06, 0.22, { stone: true });
    g.pop();
  }
  roundCrown(g, tx, tH, tz, tr, { out: 0.07 });
  stoneBox(g, bx, ph + H, bz, bw, bH - ph - H, bw, { size: 1.1 }, [{ face: 'f', x: 0, y: 0.1, w: 0.07, h: 0.2 }, { face: 'r', x: 0, y: 0.1, w: 0.07, h: 0.2 }]);
  // timber hoarding round the turret's head
  const hw = bw + 0.22, hh = 0.26;
  g.stage(ST.frame).mat('wood', OAK);
  for (let i = 0; i < 4; i++) {
    const o = -hw / 2 + 0.05 + (i * (hw - 0.1)) / 3;
    g.box(bx + o, bH - 0.05, bz, 0.045, 0.05, hw, { grain: 2 });
    g.box(bx, bH - 0.052, bz + o, hw, 0.05, 0.045, { grain: 0 });
  }
  for (const s of [-1, 1]) for (const o of [-0.18, 0.18]) {
    g.beam(V(bx + o, bH - 0.3, bz + s * bw / 2), V(bx + o, bH - 0.05, bz + s * (hw / 2 - 0.03)), 0.035, 0.035);
    g.beam(V(bx + s * bw / 2, bH - 0.3, bz + o), V(bx + s * (hw / 2 - 0.03), bH - 0.05, bz + o), 0.035, 0.035);
  }
  plankBox(g, bx, bH, bz, hw, hh, hw, { tint: BOARD });
  g.mat('wood', '#1c1712');
  for (const f of ['f', 'r', 'b', 'l']) {
    g.push({ x: bx, y: bH, z: bz, ry: FACE[f] });
    for (const sx of [-1, 1]) g.box(sx * 0.19, 0.08, hw / 2 + 0.006, 0.026, 0.12, 0.012);
    g.pop();
  }
  // brattice jettied out over the gate
  const by = ph + 0.99, bw2 = 0.6, bd2 = 0.17, bh2 = 0.27;
  g.mat('wood', OAK);
  for (const sx of [-1, 0, 1]) g.box(gx + sx * (bw2 / 2 - 0.04), by - 0.05, gf + bd2 / 2, 0.05, 0.05, bd2 + 0.02, { grain: 2 });
  for (const sx of [-1, 1]) g.beam(V(gx + sx * (bw2 / 2 - 0.04), by - 0.22, gf + 0.02), V(gx + sx * (bw2 / 2 - 0.04), by - 0.04, gf + bd2 - 0.02), 0.04, 0.04);
  g.mat('wood', '#3a3026').box(gx, by, gf + bd2 / 2, bw2 - 0.02, bh2, bd2 - 0.012);
  g.push({ x: gx, y: by, z: gf + bd2 }); boards(g, bw2, bh2, BOARD); g.pop();
  for (const sx of [-1, 1]) { g.push({ x: gx + sx * bw2 / 2, y: by, z: gf + bd2 / 2, ry: sx * HP }); boards(g, bd2, bh2, BOARD); g.pop(); }
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(gx + sx * (bw2 / 2 - 0.01), by, gf + bd2 - 0.004, 0.04, bh2, 0.04, { grain: 1 });
  for (const yy of [0, bh2 - 0.035]) g.box(gx, by + yy, gf + bd2 + 0.008, bw2 + 0.03, 0.035, 0.02, { grain: 0 });
  g.mat('wood', '#1c1712');
  for (const sx of [-1, 1]) { g.box(gx + sx * 0.19, by + 0.07, gf + bd2 + 0.01, 0.024, 0.13, 0.012); g.box(gx + sx * 0.19, by + 0.14, gf + bd2 + 0.01, 0.07, 0.022, 0.012); }
  leanRoof(g, gx, by + bh2 + 0.125, gf + 0.01, 'f', bw2 + 0.1, 0.27, 0.5, 'roofTile', {});

  // roofs: red tile on the hall and the turret, a blue spire on the great tower
  hipRoof(g, cx, ph + H + 0.05, cz, w - 0.3, d - 0.3, 0.72, 'roofTile', { ridge: 0.85, over: 0 });
  hipRoof(g, bx, bH + hh, bz, hw, hw, 0.46, 'roofTile', { over: 0.04 });
  coneRoof(g, tx, tH + 0.07, tz, tr - 0.02, 0.84, 'shingle', { tint: SLATE, n: 10, over: 0.02, finial: GOLD });
  pennant(g, tx, tH + 0.07 + 0.84 + 0.08, tz, 0.62, { len: 0.72, fh: 0.17, ry: 0.28 });
  g.stage(ST.fit);
  for (const sx of [-1, 1]) {
    g.mat('paint', GOLD).sphere(cx + sx * 0.44, ph + H + 0.05 + 0.72 + 0.075, cz, 0.032, { seg: 8, rings: 6 });
    g.cone(cx + sx * 0.44, ph + H + 0.05 + 0.72 + 0.09, cz, 0.013, 0.11, { seg: 6 });
  }
  banner(g, bx, bH + hh + 0.4, bz, 0.62, { ry: 0.3 });
  banner(g, gx, ph + gH + 0.05, gz - 0.06, 0.7, { ry: 0.22, color: CRIM });

  // the settlement's colours on the walls
  g.stage(ST.fit);
  heaterShield(g, gx, by + 0.14, gf + bd2 + 0.014, 'f', 0.15, { kind: 'cross' });
  for (const sx of [-1, 1]) wallBanner(g, gx + sx * 0.415, ph + 1.24, gf + 0.045, 'f', 0.13, 0.62, { color: sx < 0 ? BLUE : CRIM, emblem: 'diamond' });
  g.push({ x: tx, y: 0, z: tz, ry: 0.05 });
  wallBanner(g, 0, 1.84, tr + 0.03, 'f', 0.18, 0.66, { emblem: 'disc' });
  g.pop();
  heaterShield(g, cx + 0.42, ph + 0.86, front + 0.045, 'f', 0.14, { field: CRIM, kind: 'pale' });
  heaterShield(g, cx + 0.88, ph + 0.86, front + 0.045, 'f', 0.14, { field: BLUE, kind: 'fess' });
  heaterShield(g, cx + w / 2 + 0.045, ph + 0.88, -0.02, 'r', 0.14, { field: GOLD, charge: BLUE, kind: 'chief' });
  heaterShield(g, cx + w / 2 + 0.045, ph + 0.88, -0.62, 'r', 0.14, { field: BLUE, kind: 'cross' });
  wallBanner(g, 0.6, ph + 0.98, cz - d / 2 - 0.045, 'b', 0.18, 0.56, { color: CRIM, emblem: 'disc' });
  for (const [f, col] of [['f', BLUE], ['r', CRIM], ['b', GOLD]]) {
    g.push({ x: bx, y: bH + 0.13, z: bz, ry: FACE[f] });
    shieldOn(g, 0, 0, hw / 2 + 0.014, 'f', col, col === GOLD ? BLUE : GOLD, 0.07);
    g.pop();
  }

  // the drill yard, inside a low wall with a fire basket on each gate pier
  const yz = 1.36;
  g.stage(ST.walls);
  for (const sx of [-1, 1]) {
    const px = gx + sx * 0.52, ex = sx * 1.4;
    stoneWall(g, px, 0, yz, 0.18, 0.4, 0.18, { size: 0.8 });
    g.mat('rock', DRESSED).box(px, 0.4, yz, 0.23, 0.035, 0.23);
    stoneWall(g, (px + ex) / 2 + sx * 0.04, 0, yz, Math.abs(ex - px) - 0.08, 0.23, 0.11, { size: 1.15, quoins: false });
    g.mat('rock', DRESSED).box((px + ex) / 2 + sx * 0.04, 0.23, yz, Math.abs(ex - px) - 0.06, 0.03, 0.14);
    stoneWall(g, ex, 0, yz, 0.16, 0.3, 0.16, { size: 0.8, quoins: false });
    g.mat('rock', DRESSED).box(ex, 0.3, yz, 0.2, 0.03, 0.2);
    const z0 = sx < 0 ? 0.5 : 0.12, zl = yz - 0.08 - z0;
    stoneWall(g, ex, 0, z0 + zl / 2, 0.11, 0.23, zl, { size: 1.15, quoins: false });
    g.mat('rock', DRESSED).box(ex, 0.23, z0 + zl / 2, 0.14, 0.03, zl + 0.02);
  }
  g.stage(ST.fit);
  for (const sx of [-1, 1]) fireBasket(g, gx + sx * 0.52, 0.435, yz, 0.85);
  weaponRack(g, 0.92, front + 0.1);
  dummy(g, 1.0, 0.86, -0.5);
  archeryButt(g, -0.98, 1.0, 0.5);
  barrel(g, -0.5, 0, gf + 0.2, { s: 0.9 });
  g.mat('wood', '#b39c78');
  for (const [ox, oz] of [[0.02, 0.01], [-0.02, -0.01], [0, 0.025]]) g.rod(V(-0.5 + ox, 0.2, gf + 0.2 + oz), V(-0.5 + ox * 4, 0.56, gf + 0.2 + oz * 4), 0.005, 0.005, { seg: 5 });
  crate(g, 1.22, 0, 0.4, { ry: 0.3, s: 0.9 });
  return { parts: g.build({ grime: 0.25 }), height: ph + H + 1.3, smoke: null };
}

// ------------------------------------------------------------ watchtower ----

export function watchtower() {
  const g = new Geo(233);
  const cx = 0.16, cz = -0.2, w1 = 1.0, h1 = 1.1, w2 = 0.86, h2 = 1.0, ph = 0.1;
  const front = cz + w1 / 2, dxw = 0.3, OCHRE = '#c8962e', SLATE = '#6c88c4', CRIM = '#b8342a';
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w1 + 0.18, ph + 0.04, w1 + 0.18, { size: 1.6, quoins: false });
  // lower stage, braced by buttresses
  g.stage(ST.walls);
  const dl = dxw - cx;
  stoneBox(g, cx, ph, cz, w1, h1, w1, { size: 1.3, holes: [{ face: 'f', x0: dl - 0.275, x1: dl + 0.275, y0: 0, y1: 0.59 }] }, [
    { face: 'f', x: -0.2, y: 0.74, w: 0.07, h: 0.2 }, { face: 'r', x: 0, y: 0.5, w: 0.07, h: 0.22 },
    { face: 'l', x: 0, y: 0.72, w: 0.07, h: 0.22 }, { face: 'b', x: 0, y: 0.5, w: 0.07, h: 0.22 },
  ]);
  door(g, dxw, ph, front + 0.004, 'f', 0.27, 0.48, { paint: OCHRE, frame: 'stone', grille: true, lantern: 'l' });
  buttress(g, cx - w1 / 2 + 0.13, 0, front + 0.02, 'f', 0.2, 0.8, 0.18);
  for (const sz of [-1, 1]) buttress(g, cx + w1 / 2 + 0.02, 0, cz + sz * 0.33, 'r', 0.2, 0.8, 0.16);
  for (const sz of [-1, 1]) buttress(g, cx - w1 / 2 - 0.02, 0, cz + sz * 0.33, 'l', 0.2, 0.8, 0.16);
  buttress(g, cx, 0, cz - w1 / 2 - 0.02, 'b', 0.24, 0.8, 0.16);
  // the shaft, set back above a string course
  g.stage(ST.upper);
  g.mat('rock', DRESSED).box(cx, ph + h1, cz, w1 + 0.05, 0.05, w1 + 0.05);
  const y2 = ph + h1 + 0.05;
  stoneBox(g, cx, y2, cz, w2, h2, w2, { size: 1.2 }, [
    { face: 'f', x: 0.24, y: 0.12, w: 0.07, h: 0.22 }, { face: 'r', x: -0.1, y: 0.5, w: 0.07, h: 0.22 },
    { face: 'l', x: 0.1, y: 0.3, w: 0.07, h: 0.22 }, { face: 'b', x: 0, y: 0.5, w: 0.07, h: 0.22 },
  ]);
  // the fighting top: a battlemented platform thrown out on stone corbels
  const yt = y2 + h2, gw = 1.24, hg = gw / 2, out = (gw - w2) / 2;
  for (const f of ['f', 'r', 'b', 'l']) {
    g.push({ x: cx, y: yt, z: cz, ry: FACE[f] }).push({ z: w2 / 2 });
    for (let i = 0; i < 5; i++)
      for (let k = 0; k < 3; k++) {
        const dk = out * (1 - k * 0.3) + 0.02;
        g.mat('rock', k % 2 ? '#cbc3ae' : DRESSED).box(-w2 / 2 + 0.07 + (i * (w2 - 0.14)) / 4, -0.075 * (k + 1), dk / 2 - 0.02, 0.085, 0.07, dk);
      }
    for (let k = 0; k < 3; k++) {
      const dk = out * 1.42 * (1 - k * 0.3) + 0.03;
      g.mat('rock', k % 2 ? '#cbc3ae' : DRESSED).box(w2 / 2 + (dk / 2 - 0.03) * 0.707, -0.075 * (k + 1), (dk / 2 - 0.03) * 0.707, 0.085, 0.07, dk, { ry: Math.PI / 4 });
    }
    g.mat('rock', '#3a3632').box(0, -0.02, out / 2, w2, 0.02, out - 0.02); // the shadowed slots between the corbels
    g.pop().pop();
  }
  g.mat('rock', DRESSED).box(cx, yt, cz, gw, 0.05, gw);
  for (let i = 0; i < 7; i++) g.mat('rock', STONES[(i * 3) % STONES.length]).box(cx - hg + 0.1 + (i + 0.5) * ((gw - 0.2) / 7), yt + 0.05, cz, (gw - 0.2) / 7 - 0.006, 0.012, gw - 0.2);
  const py = yt + 0.05;
  parapet(g, cx, py, cz, gw, gw, { t: 0.1, h: 0.11, mh: 0.13 });
  // four oak posts carry a steep slated cap clear of the battlements
  const postH = 0.56, pr = hg - 0.22;
  g.stage(ST.frame).mat('wood', OAK);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.box(cx + sx * pr, py, cz + sz * pr, 0.065, postH, 0.065, { grain: 1 });
    g.beam(V(cx + sx * pr, py + postH - 0.2, cz + sz * pr), V(cx + sx * (pr - 0.2), py + postH, cz + sz * pr), 0.04, 0.04);
    g.beam(V(cx + sx * pr, py + postH - 0.2, cz + sz * pr), V(cx + sx * pr, py + postH, cz + sz * (pr - 0.2)), 0.04, 0.04);
  }
  for (const s of [-1, 1]) {
    g.box(cx, py + postH, cz + s * pr, 2 * pr + 0.2, 0.055, 0.065, { grain: 0 });
    g.box(cx + s * pr, py + postH, cz, 0.065, 0.055, 2 * pr + 0.2, { grain: 2 });
  }
  const yr = py + postH + 0.055, rise = 0.78;
  hipRoof(g, cx, yr, cz, 2 * pr + 0.2, 2 * pr + 0.2, rise, 'shingle', { tint: SLATE, over: 0.08, finial: GOLD });
  const top = yr + rise;
  pennant(g, cx, top + 0.1, cz, 0.6, { len: 0.68, fh: 0.16, ry: 0.28 });
  g.stage(ST.fit);
  // the beacon, the alarm bell and a cresset hung out where the whole valley can see it
  brazier(g, cx, py, cz, 1.3);
  const bx = cx + 0.26, bz = cz + w2 / 2, bly = yt - 0.52;
  g.mat('iron', IRON).box(bx, bly + 0.14, bz + 0.09, 0.016, 0.016, 0.2);
  g.beam(V(bx, bly - 0.02, bz + 0.01), V(bx, bly + 0.14, bz + 0.15), 0.012, 0.012);
  g.box(bx, bly + 0.1, bz + 0.17, 0.008, 0.045, 0.008);
  bell(g, bx, bly, bz + 0.17, 0.08);
  g.mat('rope', '#8a7a5c').rod(V(bx, bly, bz + 0.17), V(bx + 0.02, ph + 0.62, front + 0.03), 0.004, 0.004, { seg: 4 });
  for (const sx of [-1, 1]) cresset(g, cx + sx * (hg - 0.05), py + 0.2, cz + hg, 'f', 0.2);
  // shot for the machicolations, heaped by the parapet
  for (const [ox, oy, oz] of [[0, 0, 0], [0.08, 0, 0.01], [0.04, 0, 0.075], [0.04, 0.06, 0.03]]) g.mat('rock', '#cfc9ba').sphere(cx + 0.2 + ox, py + 0.045 + oy, cz - hg + 0.2 + oz, 0.04, { seg: 7, rings: 5 });
  // arms and colours
  for (const [o, col, kind] of [[-0.36, BLUE, 'pale'], [0, CRIM, 'cross'], [0.36, GOLD, 'chief']]) heaterShield(g, cx + o, py + 0.02, cz + hg + 0.004, 'f', 0.12, { field: col, charge: col === GOLD ? BLUE : GOLD, kind });
  heaterShield(g, cx + hg + 0.004, py + 0.02, cz, 'r', 0.12, { field: BLUE, kind: 'fess' });
  heaterShield(g, cx - hg - 0.004, py + 0.02, cz, 'l', 0.12, { field: CRIM, kind: 'pale' });
  wallBanner(g, cx - 0.14, yt - 0.3, cz + w2 / 2 + 0.045, 'f', 0.2, 0.8, { emblem: 'disc' });
  wallBanner(g, cx + w2 / 2 + 0.045, yt - 0.34, cz + 0.16, 'r', 0.17, 0.62, { color: CRIM, emblem: 'diamond' });
  // a jib on the left hauls up a basket of stones
  const jx = cx - hg - 0.22, jz = cz + 0.08, jy = py + postH + 0.01, by = 0.86;
  g.stage(ST.frame).mat('wood', OAK).beam(V(cx - pr + 0.1, jy, jz), V(jx - 0.03, jy, jz), 0.05, 0.055);
  g.beam(V(cx - pr, py + postH - 0.26, jz), V(jx + 0.1, jy - 0.02, jz), 0.035, 0.035);
  g.stage(ST.fit).mat('wood', OAK).cyl(0, 0, 0, 0.032, 0.032, 0.03, { x: jx, y: jy - 0.04, z: jz, rx: HP, seg: 8 });
  g.mat('rope', '#8a7a5c').rod(V(jx, jy - 0.05, jz), V(jx, by + 0.2, jz), 0.0045, 0.0045, { seg: 4 });
  for (let k = 0; k < 3; k++) g.rod(V(jx, by + 0.2, jz), V(jx + Math.cos(k * 2.1) * 0.075, by + 0.085, jz + Math.sin(k * 2.1) * 0.075), 0.003, 0.003, { seg: 4 });
  g.mat('thatch', '#c8a868').lathe(jx, by, jz, [[0.055, 0], [0.082, 0.09]], { seg: 9 });
  g.cyl(jx, by, jz, 0.055, 0.055, 0.008, { seg: 9 });
  for (const [ox, oz, oy] of [[-0.03, 0, 0], [0.03, 0.02, 0], [0, -0.03, 0.01], [0, 0.01, 0.045]]) g.mat('rock', '#cfc9ba').sphere(jx + ox, by + 0.075 + oy, jz + oz, 0.034, { seg: 6, rings: 4 });
  for (const [ox, oz, oy, r] of [[0, 0, 0, 0.05], [0.1, 0.03, 0, 0.045], [0.05, 0.1, 0, 0.05], [-0.06, 0.08, 0, 0.04], [0.04, 0.045, 0.07, 0.045], [0.13, 0.13, 0, 0.04], [-0.04, -0.08, 0, 0.045]])
    g.mat('rock', STONES[Math.floor(g.rng() * STONES.length)]).sphere(jx - 0.04 + ox, r * 0.8 + oy, jz + oz, r, { sy: 0.85, seg: 7, rings: 5 });
  // fuel for the beacon, and the watch's bits and pieces
  firewood(g, 0.76, 0.01, 0.76, 0.32, 0.2, { ry: 0.2 });
  weaponRack(g, -0.56, 0.8, 0.25);
  barrel(g, -0.1, 0, front + 0.26, { s: 0.9 });
  crate(g, -0.72, 0, -0.76, { ry: 0.4, s: 0.85 });
  bucket(g, 0.6, 0, front + 0.2);
  return { parts: g.build({ grime: 0.25 }), height: yt + 0.8, smoke: null };
}

// ------------------------------------------------------------- town hall ----

export function townhall() {
  const g = new Geo(239);
  const cz = -0.42, gw = 2.3, gd = 1.56, gh = 0.72, ph = 0.12;
  const fw = 2.44, fd = 1.7, fh = 0.6, y1 = ph + gh, front = cz + gd / 2;
  const dw = 0.56, dh = 0.68, dr = 0.2, PALE = '#f7eeda', BLU = '#2a58a8';
  g.stage(ST.base);
  stoneWall(g, 0, 0, cz, gw + 0.14, ph, gd + 0.14, { size: 1.5, quoins: false });
  g.mat('rock', DRESSED).box(0, 0, front + 0.17, 1.14, 0.085, 0.34);
  g.mat('rock', '#cfc8b6').box(0, 0, front + 0.4, 1.34, 0.045, 0.2);
  // council chamber floor: squared stone, tall glazed windows, a great double door
  g.stage(ST.walls);
  stoneBox(g, 0, ph, cz, gw, gh, gd, { size: 1.15, mortar: '#a39b86', holes: [
    { face: 'f', arch: true, cx: 0, hs: dh - dr, a: dw / 2 + 0.085, b: dr + 0.085 },
  ] }, [
    { face: 'f', x: -0.76, y: 0.2, w: 0.16, h: 0.32, kind: 'frame' }, { face: 'f', x: 0.76, y: 0.2, w: 0.16, h: 0.32, kind: 'frame' },
    { face: 'r', x: -0.36, y: 0.2, w: 0.16, h: 0.32, kind: 'frame' }, { face: 'r', x: 0.36, y: 0.2, w: 0.16, h: 0.32, kind: 'frame' },
    { face: 'l', x: 0, y: 0.2, w: 0.16, h: 0.32, kind: 'frame' }, { face: 'b', x: 0.5, y: 0.24, w: 0.13, h: 0.2 },
  ]);
  door(g, 0, ph, front + 0.004, 'f', dw, dh, { double: true, paint: BLU, arch: dr, frame: 'stone', lantern: 'r', steps: false });
  g.stage(ST.fit).mat('paint', GOLD);
  for (const sx of [-1, 1]) for (const yy of [0.12, 0.3]) g.box(sx * 0.14, ph + yy, front + 0.034, 0.13, 0.13, 0.006, { rz: Math.PI / 4 });
  // two columns carry a shallow balcony over the door
  g.stage(ST.walls);
  const colZ = front + 0.14, colH = y1 - 0.06 - 0.085;
  for (const sx of [-1, 1])
    g.mat('rock', DRESSED).lathe(sx * 0.47, 0.085, colZ, [[0.075, 0], [0.075, 0.035], [0.052, 0.06], [0.046, colH - 0.07], [0.06, colH - 0.04], [0.078, colH - 0.02], [0.078, colH]], { seg: 10 });
  g.stage(ST.upper);
  g.mat('rock', DRESSED).box(0, y1 - 0.06, front + 0.11, 1.18, 0.06, 0.25);
  g.mat('rock', '#cfc8b6').box(0, y1 - 0.085, front + 0.1, 1.1, 0.03, 0.2);
  for (let i = 0; i <= 12; i++) g.mat('wood', OAK).box(-fw / 2 + 0.04 + (i * (fw - 0.08)) / 12, y1 - 0.045, cz, 0.045, 0.055, fd + 0.03, { grain: 2 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.beam(V(sx * (gw / 2 + 0.02), y1 - 0.2, cz + sz * (gd / 2 - 0.1)), V(sx * (fw / 2 - 0.01), y1 - 0.04, cz + sz * (gd / 2 - 0.1)), 0.05, 0.05);
  timberBox(g, 0, y1, cz, fw, fh, fd, { plaster: PALE, studs: 0.3 });
  const f2 = cz + fd / 2 + 0.014, fl = ['#3a74d0', '#f6c832', '#fbf6ea'];
  door(g, 0, y1 + 0.02, f2, 'f', 0.28, 0.46, { paint: BLU, frame: 'timber', arch: 0.07, steps: false });
  for (const sx of [-1, 1]) windowAt(g, sx * 0.86, y1 + 0.2, f2, 'f', 0.19, 0.24, { shutter: BLU, flowers: fl });
  for (const lx of [-0.4, 0.4]) windowAt(g, fw / 2 + 0.014, y1 + 0.2, cz - lx, 'r', 0.19, 0.24, { shutter: BLU, flowers: fl });
  windowAt(g, -fw / 2 - 0.014, y1 + 0.2, cz, 'l', 0.19, 0.24, { shutter: BLU });
  for (const sx of [-1, 1]) windowAt(g, sx * 0.6, y1 + 0.2, cz - fd / 2 - 0.014, 'b', 0.19, 0.24, { shutter: BLU });
  // balustrade, with the settlement's cloth hung over it
  g.stage(ST.fit);
  const bz = front + 0.2, bx = 0.56;
  g.mat('rock', DRESSED);
  for (const sx of [-1, 1]) g.box(sx * bx, y1, bz, 0.05, 0.2, 0.05);
  for (let i = 1; i < 10; i++) if (i < 4 || i > 6) g.cyl(-bx + (i * 2 * bx) / 10, y1, bz, 0.012, 0.018, 0.15, { seg: 6 });
  g.mat('paint', GOLD).box(0, y1 + 0.15, bz, 2 * bx + 0.06, 0.025, 0.045);
  for (const sx of [-1, 1]) g.box(sx * bx, y1 + 0.15, (bz + f2) / 2, 0.04, 0.025, bz - f2);
  for (const sx of [-1, 1]) g.sphere(sx * bx, y1 + 0.225, bz, 0.03, { seg: 7, rings: 5 });
  g.mat('fabric', BLUE).box(0, y1 - 0.03, bz + 0.03, 0.36, 0.2, 0.006);
  g.mat('fabric', GOLD).box(0, y1 - 0.03, bz + 0.034, 0.38, 0.035, 0.006);
  g.box(0, y1 + 0.135, bz + 0.034, 0.38, 0.035, 0.006);
  g.mat('paint', GOLD).cyl(0, 0, 0, 0.05, 0.05, 0.006, { x: 0, y: y1 + 0.07, z: bz + 0.036, rx: HP, seg: 12 });
  const yr = y1 + fh, rise = 1.08;
  gableRoof(g, 0, yr, cz, fw, fd, rise, { key: 'roofTile', gable: 'plaster', gableTint: PALE, gableFrame: true, over: 0.09, overG: 0.09 });
  // a pair of dormers
  const dfz = cz + fd / 2;
  for (const sx of [-1, 1]) {
    g.stage(ST.frame).mat('wood', OAK);
    for (const s of [-1, 1]) g.box(sx * 0.66 + s * 0.15, yr, dfz - 0.12, 0.035, 0.4, 0.035, { grain: 1 });
    g.mat('plaster', PALE).box(sx * 0.66, yr, dfz - 0.23, 0.3, 0.4, 0.22);
    gableRoof(g, sx * 0.66, yr + 0.4, dfz - 0.36, 0.6, 0.36, 0.17, { key: 'roofTile', ry: HP, over: 0.04, overG: 0.05, gable: 'planks', gableTint: OAK });
    windowAt(g, sx * 0.66, yr + 0.2, dfz - 0.116, 'f', 0.13, 0.15, { shutters: false });
  }
  // clock turret on the ridge, under a little spire with a gilded finial
  const tb = yr + rise - 0.36, tw = 0.44, th = 0.72;
  g.stage(ST.roof);
  plankBox(g, 0, tb, cz, tw, th, tw, { key: 'paint', tint: BLU });
  g.mat('paint', GOLD).box(0, tb + th, cz, tw + 0.08, 0.04, tw + 0.08);
  for (const f of ['f', 'r']) {
    g.push({ x: 0, y: tb + th - 0.18, z: cz, ry: FACE[f] }).push({ z: tw / 2 + 0.012 });
    g.mat('plaster', '#f3ecd8').cyl(0, 0, 0, 0.12, 0.12, 0.012, { x: 0, y: 0, z: 0.006, rx: HP, seg: 18 });
    g.mat('paint', GOLD).torus(0, 0, 0.012, 0.12, 0.012, { seg: 18 });
    for (let k = 0; k < 12; k++) g.box(Math.sin((k * TAU) / 12) * 0.094, Math.cos((k * TAU) / 12) * 0.094 - 0.008, 0.014, 0.012, 0.016, 0.004);
    g.mat('iron', '#26272b').box(0, 0, 0.016, 0.012, 0.085, 0.004, { rz: -0.5 });
    g.box(0.022, -0.006, 0.017, 0.01, 0.06, 0.004, { rz: -2.0 });
    g.sphere(0, 0, 0.018, 0.012, { seg: 6, rings: 4 });
    g.pop().pop();
  }
  hipRoof(g, 0, tb + th + 0.04, cz, tw + 0.04, tw + 0.04, 0.52, 'shingle', { tint: '#7f8fae', over: 0.05, finial: GOLD });
  chimney(g, 0.86, yr + 0.36, cz - 0.4, 0.22, 0.95);
  banner(g, -fw / 2 - 0.06, yr + 0.62, cz, 0.84, { ry: 0.3 });
  banner(g, fw / 2 + 0.06, yr + 0.62, cz, 0.84, { ry: Math.PI - 0.3 });
  // tubs of flowers by the steps
  g.stage(ST.fit);
  planter(g, -0.82, front + 0.24, ['#e23a34', '#f6c832', '#fbf6ea']);
  planter(g, 0.82, front + 0.24, ['#3a74d0', '#f6c832', '#fbf6ea']);
  noticeBoard(g, -1.12, 0.92, 0.3);
  bench(g, 1.08, 0, front + 0.5, 0.44, -0.2);
  return { parts: g.build({ grime: 0.25 }), height: yr + rise + 0.12, smoke: [0.86, yr + 1.45, cz - 0.4] };
}

// ---------------------------------------------------------------- market ----

// A trader's stall: a striped awning rising to the front, a trestle table.
function stall(g, x, z, face, W, o) {
  const hb = 0.56, out = 0.46;
  g.stage(ST.upper).push({ x, y: 0, z, ry: FACE[face] });
  g.mat('wood', '#a88c66');
  for (const sx of [-1, 1]) g.rod(V(sx * (W / 2 - 0.02), 0, 0), V(sx * (W / 2 - 0.02), hb + 0.03, 0), 0.014, 0.011, { seg: 6 });
  g.rod(V(-W / 2, hb, 0), V(W / 2, hb, 0), 0.01, 0.01, { seg: 6 });
  g.mat('fabric', o.stripe).box(0, 0.24, -0.004, W - 0.06, hb - 0.26, 0.006);
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) for (const sz of [0.12, 0.4]) g.box(sx * (W / 2 - 0.1), 0, sz, 0.026, 0.2, 0.026, { grain: 1 });
  for (const sx of [-1, 1]) g.box(sx * (W / 2 - 0.1), 0.1, 0.26, 0.02, 0.02, 0.3, { grain: 2 });
  g.mat('planks', GREY).box(0, 0.2, 0.26, W - 0.08, 0.02, 0.38, { grain: 0 });
  g.pop();
  awning(g, x, hb, z, face, W, out, { drop: -0.12, color: '#f4ead2', stripe: o.stripe });
  g.stage(ST.fit).push({ x, y: 0, z, ry: FACE[face] });
  o.goods(g, W, 0.22);
  g.pop();
}

const heap = (g, x, y, z, n, r, cols, sy = 0.85) => {
  for (let i = 0; i < n; i++) {
    const a = g.rng() * TAU, d = g.rng() * r * 1.6, up = i > n * 0.6 ? r * 1.2 : 0;
    g.mat('leather', cols[i % cols.length]).sphere(x + Math.cos(a) * d, y + r * sy + up, z + Math.sin(a) * d, r, { sy, seg: 6, rings: 4 });
  }
};

export function market() {
  const g = new Geo(241);
  // flagged square
  g.stage(ST.base);
  const n = 9, s = 2.8 / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      g.mat('rock', STONES[Math.floor(g.rng() * STONES.length)]).box(-1.4 + (i + 0.5) * s + (g.rng() - 0.5) * 0.02, 0, -1.4 + (j + 0.5) * s + (g.rng() - 0.5) * 0.02, s - 0.018, 0.02 + g.rng() * 0.008, s - 0.018, { ry: (g.rng() - 0.5) * 0.04, skin: 'y+' });
  // the market cross: stepped plinth, four stone pillars, a shingled roof
  const mx = 0, mz = -0.2, pr = 0.31;
  g.mat('rock', DRESSED).cyl(mx, 0.02, mz, 0.56, 0.6, 0.075, { seg: 8, ry: TAU / 16 });
  g.mat('rock', '#cfc8b6').cyl(mx, 0.095, mz, 0.45, 0.48, 0.07, { seg: 8, ry: TAU / 16 });
  const y0 = 0.165, ch = 0.74;
  g.stage(ST.walls);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    g.mat('rock', DRESSED).lathe(mx + sx * pr, y0, mz + sz * pr, [[0.07, 0], [0.07, 0.035], [0.05, 0.06], [0.044, ch - 0.07], [0.058, ch - 0.04], [0.072, ch - 0.02], [0.072, ch]], { seg: 9 });
  g.stage(ST.frame).mat('wood', OAK);
  const yb = y0 + ch, bw = 2 * pr + 0.2;
  for (const sgn of [-1, 1]) {
    g.box(mx, yb, mz + sgn * pr, bw, 0.06, 0.07, { grain: 0 });
    g.box(mx + sgn * pr, yb + 0.002, mz, 0.07, 0.06, bw, { grain: 2 });
    for (const t of [-1, 1]) {
      g.beam(V(mx + t * (pr - 0.02), yb - 0.2, mz + sgn * pr), V(mx + t * 0.1, yb, mz + sgn * pr), 0.035, 0.035);
      g.beam(V(mx + sgn * pr, yb - 0.2, mz + t * (pr - 0.02)), V(mx + sgn * pr, yb, mz + t * 0.1), 0.035, 0.035);
    }
  }
  hipRoof(g, mx, yb + 0.06, mz, bw, bw, 0.46, 'shingle', { tint: '#a86440', over: 0.08, finial: GOLD });
  const top = yb + 0.06 + 0.46;
  // weathervane
  g.stage(ST.fit).mat('iron', IRON).rod(V(mx, top + 0.2, mz), V(mx, top + 0.4, mz), 0.004, 0.004, { seg: 4 });
  g.box(mx, top + 0.33, mz, 0.2, 0.008, 0.008, { ry: 0.5 });
  g.mat('paint', GOLD).box(mx + 0.07, top + 0.34, mz - 0.04, 0.07, 0.05, 0.006, { ry: 0.5 });
  scales(g, mx + 0.04, y0, mz + 0.22);
  sack(g, mx - 0.24, y0, mz + 0.1, { ry: 0.6 }); sack(g, mx + 0.16, y0, mz - 0.12, { ry: 2.0 }); barrel(g, mx - 0.1, y0, mz - 0.14, { s: 0.8 });
  // stalls
  stall(g, -0.9, 0.44, 'f', 0.8, { stripe: '#c8362c', goods: (q, W, ty) => {
    // greengrocer: crates of apples and cabbages, pumpkins on the ground
    crate(q, -0.22, ty, 0.3, { s: 0.62, ry: 0.1 }); heap(q, -0.22, ty + 0.085, 0.3, 9, 0.022, ['#c8322a', '#d84a30', '#b82a26']);
    crate(q, 0.0, ty, 0.3, { s: 0.62, ry: -0.08 }); heap(q, 0.0, ty + 0.085, 0.3, 6, 0.03, ['#5a9a38', '#74ac48', '#4a8a30']);
    crate(q, 0.22, ty, 0.3, { s: 0.62 }); heap(q, 0.22, ty + 0.085, 0.3, 9, 0.02, ['#e8c040', '#f0a030', '#e8d060']);
    heap(q, -0.2, ty - 0.012, 0.14, 5, 0.018, ['#7a2a5a', '#c8322a']);
    for (const [px, pz, r] of [[-0.3, 0.6, 0.06], [-0.16, 0.64, 0.05], [0.34, 0.6, 0.055]]) q.mat('leather', '#e08a2a').sphere(px, r * 0.75, pz, r, { sy: 0.75, seg: 8, rings: 5 });
    sack(q, 0.14, 0, 0.62, { ry: 0.7 });
  } });
  stall(g, 0.9, 0.44, 'f', 0.8, { stripe: '#2f62b8', goods: (q, W, ty) => {
    // baker and draper: loaves in baskets, bolts of cloth
    for (const bx of [-0.24, -0.04]) {
      q.mat('thatch', '#c8a868').lathe(bx, ty, 0.3, [[0.05, 0], [0.075, 0.045]], { seg: 9 });
      for (let i = 0; i < 5; i++) q.mat('leather', i % 2 ? '#c8964e' : '#b47c3a').sphere(bx + (q.rng() - 0.5) * 0.07, ty + 0.045 + i * 0.006, 0.3 + (q.rng() - 0.5) * 0.06, 0.026, { sx: 1.5, sy: 0.6, seg: 6, rings: 4, ry: q.rng() * 3 });
    }
    ['#b8372a', '#e8c044', '#2f7a48', '#6a3a8a'].forEach((col, i) =>
      q.mat('fabric', col).cyl(0, 0, 0, 0.028, 0.028, 0.24, { x: 0.22, y: ty + 0.028 + (i > 1 ? 0.05 : 0), z: 0.2 + (i % 2) * 0.062 + (i > 1 ? 0.03 : 0), rz: HP, seg: 8 }));
    q.mat('fabric', '#2f62b8').box(0.22, ty, 0.4, 0.2, 0.012, 0.1);
    barrel(q, -0.3, 0, 0.62, { s: 0.8 });
    crate(q, 0.3, 0, 0.62, { s: 0.75, ry: 0.3 });
  } });
  stall(g, 0.8, -0.72, 'r', 0.8, { stripe: '#2f8a50', goods: (q, W, ty) => {
    // potter and fishmonger
    for (const [px, pz, sc] of [[-0.26, 0.2, 1], [-0.14, 0.34, 0.8], [-0.02, 0.2, 1.15], [-0.26, 0.38, 0.7]])
      q.mat('roofTile', sc > 0.9 ? '#c8784a' : '#b06a40').lathe(px, ty, pz, [[0.02 * sc, 0], [0.042 * sc, 0.03 * sc], [0.036 * sc, 0.07 * sc], [0.02 * sc, 0.09 * sc], [0.026 * sc, 0.105 * sc]], { seg: 9 });
    q.mat('rock', '#d8d4c8').box(0.22, ty, 0.3, 0.28, 0.012, 0.22);
    for (let i = 0; i < 6; i++) q.mat('iron', i % 2 ? '#b8c8d4' : '#9ab0c0').sphere(0.14 + (i % 3) * 0.075, ty + 0.022, 0.24 + Math.floor(i / 3) * 0.1, 0.018, { sx: 0.7, sz: 2.2, sy: 0.6, seg: 6, rings: 4, ry: 0.2 });
    barrel(q, 0.3, 0, 0.62, { s: 0.8 });
    q.mat('roofTile', '#b06a40').lathe(-0.28, 0, 0.62, [[0.04, 0], [0.085, 0.07], [0.07, 0.16], [0.04, 0.2], [0.05, 0.22]], { seg: 10 });
  } });
  stall(g, -0.92, -1.22, 'f', 0.8, { stripe: '#e0a82a', goods: (q, W, ty) => {
    // cheesemonger and vintner
    for (const [px, pz, k] of [[-0.24, 0.24, 2], [-0.06, 0.3, 1], [-0.22, 0.4, 1]])
      for (let i = 0; i < k; i++) q.mat('leather', i ? '#f0d060' : '#e8b83a').cyl(px, ty + i * 0.034, pz, 0.05, 0.052, 0.032, { seg: 10 });
    for (const [px, pz] of [[0.14, 0.22], [0.24, 0.3], [0.16, 0.38]])
      q.mat('roofTile', '#8a5a3a').lathe(px, ty, pz, [[0.018, 0], [0.03, 0.025], [0.024, 0.06], [0.01, 0.08], [0.012, 0.095]], { seg: 8 });
    barrel(q, 0.26, 0, 0.62, { s: 0.85 });
    sack(q, -0.26, 0, 0.62, { ry: 1.1 });
  } });
  // carts and casks about the square
  g.stage(ST.fit);
  cart(g, 0.02, 0, 1.16, { ry: Math.PI + 0.22, load: 'sacks' });
  barrel(g, 0.66, 0, 0.16); barrel(g, 0.82, 0, 0.06, { s: 0.9 });
  crate(g, -0.72, 0, -0.34, { ry: 0.3 }); crate(g, -0.7, 0.15, -0.35, { ry: -0.2, s: 0.8 });
  sack(g, 0.62, 0, -1.2, { ry: 0.4 }); sack(g, 0.5, 0, -1.28, { lying: true, ry: 1.2 });
  banner(g, -1.32, 0, 1.3, 1.05, { ry: 0.35 });
  return { parts: g.build({ grime: 0.25 }), height: top, smoke: null };
}

// (the pieces above that the castle's buildings are made of as well: see castle.js, keep.js, palace.js)
export { onFace, stoneBox, hipSlope, hipRoof, parapet, roundStone, roundCrown, coneRoof, hangingSign, bench, fireBasket, brazier, cresset, bell, weaponRack, planter, shieldOn, boards };
