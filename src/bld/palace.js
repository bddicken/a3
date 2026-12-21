// The palace and the chapel of a castle: the lord's house, and the little church beside it. Both are built in the
// livery of whoever raises them (see livery.js). Where the keep is rubble and battlements, the palace is ashlar:
// pale stone cut square and laid in even courses, with more glass in it than in the rest of the castle together.
// Models are centred on the origin, front towards +z; 1 unit = 3.5 m.
import { Geo, V } from '../geo.js';
import {
  HP, TAU, OAK, GREY, GOLD, FACE, ST, STONES, DRESSED, MORTAR,
  stoneWall, buttress, door, banner, pennant, wallBanner, heaterShield, gableRoof, fence,
} from '../kit.js';
import { onFace, hipRoof, coneRoof, roundStone, bell, bench } from './civic.js';
import { LIV } from './livery.js';

const ASH = ['#d0bd9f', '#c5b193', '#d8c8ad', '#bca98a', '#cdb999', '#c2b094', '#d3c0a3']; // cut limestone
const COPE = '#dccfb6', BED = '#857a64', LEAD = '#e4d9c2';
const GREENS = ['#3f7a30', '#356c2a', '#4a8636', '#2f6226'];
const AK = 'plaster'; // what the cut stone is drawn in
const pick = (g, list) => list[Math.floor(g.rng() * list.length)];

// ---------------------------------------------------------------- pieces ----

// Stone laid over a rectangle (or a gable triangle) in the current frame: x across, y up, z = 0 the wall face.
// Ashlar in even courses and a running bond, or with o.rubble the kit's rubble (see stoneFace there).
// holes: { x0, x1, y0, y1 }, an arched opening { arch, cx, hs, a, b, y0 } (from y0 up, or from the foot of the wall),
// or a round one { r, cx, cy }.
function laid(g, w, h, o = {}) {
  const holes = o.holes || [], size = o.size || 1, inset = o.inset || 0, rubble = !!o.rubble, pal = rubble ? STONES : ASH;
  const nA = Math.max(1, Math.round(h / (0.125 * size))), bl = 0.29 * size, gap = rubble ? 0.012 : 0.011;
  g.mat(rubble ? 'rock' : AK);
  for (let y = 0, k = 0; y < h - 0.015; k++) {
    let ch = rubble ? (0.105 - 0.03 * Math.min(1, y / 0.6) + g.rng() * 0.03) * size : h / nA;
    if (h - y - ch < 0.05 * size) ch = h - y;
    const ym = y + ch / 2, half = o.gable ? (w / 2) * (1 - ym / h) : w / 2 - inset;
    let spans = [[-half, half]];
    for (const hl of holes) {
      let a, b;
      if (hl.r) {
        const dy = Math.abs(ym - hl.cy);
        if (dy >= hl.r) continue;
        const hw = Math.sqrt(hl.r * hl.r - dy * dy);
        a = hl.cx - hw; b = hl.cx + hw;
      } else if (hl.arch) {
        if (ym > hl.hs + hl.b || ym < (hl.y0 ?? -1)) continue;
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
        let x1;
        if (rubble) {
          let len = (0.1 + g.rng() * 0.15) * size;
          if (e - x - len < 0.07 * size) len = e - x;
          x1 = x + len;
        } else {
          // the joints of a course fall where they would if the wall had no openings in it
          const j = (k % 2) * 0.5;
          x1 = (Math.floor(x / bl - j + 1e-4) + 1 + j) * bl;
          if (x1 - x < 0.07 * size) x1 += bl;
          if (e - x1 < 0.07 * size) x1 = e;
        }
        const proud = rubble ? 0.007 + g.rng() * 0.026 * Math.min(1.4, size) : 0.006 + g.rng() * 0.018;
        g.box((x + x1) / 2, y + gap / 2, proud - 0.035, x1 - x - gap, ch - gap, 0.07, { tint: pick(g, pal), rz: rubble ? (g.rng() - 0.5) * 0.045 : 0 });
        x = x1;
      }
    }
    y += ch;
  }
}

// A free-standing wall box, a skin of stone on each face (ashlar, or rubble with o.rubble) and long-and-short
// work up the corners.
function laidWall(g, cx, y0, cz, w, h, d, o = {}) {
  const size = o.size || 1, rubble = !!o.rubble, quoins = o.quoins !== false && h > 0.2;
  g.mat('plaster', rubble ? MORTAR : BED).box(cx, y0, cz, w - 0.01, h, d - 0.01);
  for (const f of ['f', 'r', 'b', 'l']) {
    if (o.skip && o.skip.includes(f)) continue;
    const fb = f === 'f' || f === 'b', fw = fb ? w : d, fd = fb ? d : w;
    g.push({ x: cx, y: y0, z: cz, ry: FACE[f] }).push({ z: fd / 2 });
    laid(g, fw, h, { holes: (o.holes || []).filter((hl) => hl.face === f), size, rubble, inset: quoins ? 0.04 : 0 });
    g.pop().pop();
  }
  if (quoins) {
    const n = Math.max(1, Math.round(h / ((rubble ? 0.118 : 0.125) * size))), hq = h / n;
    g.mat(rubble ? 'rock' : AK, rubble ? DRESSED : COPE);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        for (let i = 0; i < n; i++) {
          const long = (i + (sx * sz > 0 ? 0 : 1)) % 2 === 0, a = long ? 0.16 : 0.1, b = long ? 0.1 : 0.16;
          g.box(cx + sx * (w / 2 - a / 2 + 0.034), y0 + i * hq + 0.004, cz + sz * (d / 2 - b / 2 + 0.034), a, hq - 0.01, b);
        }
  }
}

// The ring of wedge stones round an arched head, in the current frame: the opening is 2a wide, its arch springs
// at hs and rises by `rise`. tk the depth of the ring, `deep` how far through the wall it goes.
function voussoirs(g, a, hs, rise, tk, deep = 0.09, z = 0.008) {
  const ea = a + tk / 2, eb = rise + tk / 2, n = Math.max(5, Math.round((2 * a + rise * 2) / 0.08) | 1);
  for (let i = 0; i < n; i++) {
    const th = (Math.PI * (i + 0.5)) / n, key = i === (n - 1) / 2;
    const seg = (Math.PI / n) * Math.hypot(ea * Math.sin(th), eb * Math.cos(th)) + 0.004, tkk = key ? tk + 0.028 : tk;
    g.mat(AK, key ? '#e6dac2' : i % 2 ? COPE : '#cdbea2').box(-ea * Math.cos(th), hs + eb * Math.sin(th) - tkk / 2 + (key ? 0.01 : 0), z + (key ? 0.008 : 0), seg, tkk, deep, { rz: Math.atan2(eb * Math.cos(th), ea * Math.sin(th)) });
  }
}

// An arched window: the pane cut to the arch, dressed jambs and a ring of voussoirs, a stone mullion and transom.
// o: rise (of the arch: more than half the width makes a lancet), tk, sill, stain (colours of a painted window),
// head (the colour of a roundel of glass in the arch).
function archWin(g, x, y, z, face, w, h, o = {}) {
  const rise = o.rise ?? w / 2, hs = h - rise, a = w / 2, tk = o.tk || 0.055, stage = g.stageId;
  g.push({ x, y, z, ry: typeof face === 'number' ? face : FACE[face] });
  const pts = [V(-a, 0, 0.006), V(a, 0, 0.006)];
  for (let i = 0; i <= 8; i++) pts.push(V(a * Math.cos((Math.PI * i) / 8), hs + rise * Math.sin((Math.PI * i) / 8), 0.006));
  g.stage(ST.fit).mat('glass', g.rng() < 0.85 ? '#ffffff' : '#6a6a6a').poly(pts);
  if (o.stain) {
    // panes of coloured glass between the leads, a jewel in the middle of each
    const n = Math.max(2, Math.round(hs / (w * 0.9))), ph = hs / n;
    for (let i = 0; i < n; i++) {
      g.mat('paint', o.stain[i % o.stain.length]).box(0, i * ph + 0.008, 0.009, w - 0.026, ph - 0.014, 0.004);
      g.mat('paint', o.stain[(i + 1) % o.stain.length]).box(0, (i + 0.5) * ph - w * 0.17, 0.012, w * 0.34, w * 0.34, 0.004, { rz: Math.PI / 4 });
    }
    g.mat('paint', o.stain[n % o.stain.length]).cyl(0, 0, 0, a * 0.72, a * 0.72, 0.004, { x: 0, y: hs + rise * 0.3, z: 0.01, rx: HP, seg: 10, sy: Math.min(1.6, rise / a) });
  } else {
    if (w > 0.13) g.mat(AK, LEAD).box(0, 0, 0.012, 0.02, h - rise * 0.15, 0.018);
    if (h > 0.3) {
      g.mat(AK, LEAD).box(0, hs - 0.01, 0.012, w, 0.02, 0.018);
      for (const k of [0.33, 0.66]) g.mat('iron', '#2a2c30').box(0, hs * k - 0.005, 0.009, w, 0.008, 0.006);
    }
    if (o.head) g.mat('paint', o.head).cyl(0, 0, 0, rise * 0.4, rise * 0.4, 0.006, { x: 0, y: hs + rise * 0.42, z: 0.014, rx: HP, seg: 10 });
  }
  g.stage(ST.walls);
  const nj = Math.max(2, Math.round(hs / 0.11)), hj = hs / nj;
  for (const sx of [-1, 1])
    for (let i = 0; i < nj; i++) {
      const jw = i % 2 ? tk : tk + 0.03;
      g.mat(AK, i % 2 ? COPE : '#cdbea2').box(sx * (a + jw / 2), i * hj + 0.003, 0.008, jw, hj - 0.006, 0.085);
    }
  voussoirs(g, a, hs, rise, tk);
  if (o.sill !== false) g.mat(AK, COPE).box(0, -0.04, 0.016, w + 2 * tk + 0.05, 0.04, 0.1);
  g.pop().stage(stage);
}

// A square-headed window with a stone cross in it, under a hood.
function crossWin(g, x, y, z, face, w, h) {
  const stage = g.stageId;
  g.push({ x, y, z, ry: FACE[face] });
  g.stage(ST.fit).mat('glass', g.rng() < 0.8 ? '#ffffff' : '#6a6a6a').box(0, 0, 0.004, w, h, 0.008);
  g.mat(AK, LEAD).box(0, 0, 0.012, 0.02, h, 0.018);
  g.box(0, h * 0.62, 0.012, w, 0.02, 0.018);
  g.mat('iron', '#2a2c30').box(0, h * 0.3, 0.009, w, 0.008, 0.006);
  g.stage(ST.walls).mat('rock', COPE);
  for (const sx of [-1, 1]) g.box(sx * (w / 2 + 0.024), 0, 0.008, 0.048, h, 0.08);
  g.box(0, h, 0.012, w + 0.13, 0.05, 0.085);
  g.box(0, h + 0.05, 0.02, w + 0.17, 0.018, 0.1);
  g.box(0, -0.04, 0.016, w + 0.14, 0.04, 0.1);
  g.pop().stage(stage);
}

// A wall box with its windows cut in. wins: [{ face, x, y, w, h, rise, ... }], x along the face and y above the
// wall's foot; with a rise the window is arched (see archWin), without it square-headed.
function laidBox(g, cx, y0, cz, w, h, d, o = {}, wins = []) {
  const holes = (o.holes || []).concat(wins.map((q) => (q.rise
    ? { face: q.face, arch: true, cx: q.x, y0: q.y - 0.045, hs: q.y + q.h - q.rise, a: q.w / 2 + (q.tk || 0.055), b: q.rise + (q.tk || 0.055) }
    : { face: q.face, x0: q.x - q.w / 2 - 0.05, x1: q.x + q.w / 2 + 0.05, y0: q.y - 0.045, y1: q.y + q.h + 0.055 })));
  laidWall(g, cx, y0, cz, w, h, d, { ...o, holes });
  for (const q of wins) {
    const [x, z] = onFace(cx, cz, w, d, q.face, q.x);
    if (q.rise) archWin(g, x, y0 + q.y, z, q.face, q.w, q.h, q);
    else crossWin(g, x, y0 + q.y, z, q.face, q.w, q.h);
  }
}

// A round tower in ashlar (as roundStone in civic.js is in rubble). holes: [{ a, w, y0, y1 }], heights from the ground.
function roundAshlar(g, cx, y0, cz, r, h, o = {}) {
  const size = o.size || 1, holes = o.holes || [];
  g.mat('plaster', BED).cyl(cx, y0, cz, r - 0.03, r - 0.03, h, { seg: 18 });
  const nC = Math.max(1, Math.round(h / (0.125 * size))), ch = h / nC, n = Math.max(8, Math.round((TAU * r) / (0.24 * size))), da = TAU / n;
  for (let k = 0; k < nC; k++) {
    const y = y0 + k * ch;
    for (let i = 0; i < n; i++) {
      let spans = [[(i + (k % 2) * 0.5) * da, (i + 1 + (k % 2) * 0.5) * da]];
      for (const hl of holes) {
        if (hl.y0 > y + ch - 0.012 || hl.y1 < y + 0.012) continue;
        const hw = hl.w / 2 / r;
        spans = spans.flatMap(([s, e]) => {
          const turn = Math.round((hl.a - (s + e) / 2) / TAU) * TAU, a = hl.a - hw - turn, b = hl.a + hw - turn;
          return b <= s || a >= e ? [[s, e]] : [[s, Math.min(e, a)], [Math.max(s, b), e]];
        }).filter(([s, e]) => (e - s) * r > 0.03);
      }
      for (const [s, e] of spans) {
        const am = (s + e) / 2, len = 2 * r * Math.sin((e - s) / 2), rc = r * Math.cos((e - s) / 2) + 0.008 + g.rng() * 0.01 - 0.035;
        g.mat(AK, pick(g, ASH)).box(cx + Math.sin(am) * rc, y + 0.004, cz + Math.cos(am) * rc, len - 0.008, ch - 0.008, 0.07, { ry: am });
      }
    }
  }
}

// A crow-stepped gable, in a frame whose x runs across it, y up from the eaves, z = 0 its outer face: the wall
// climbs in steps above the roof behind it, each tread under a coping stone. o: t (thickness), steps, ext (how far
// the foot oversails the wall each side), finial (colour of a gilded ball on the top step).
function crowGable(g, wd, rise, o = {}) {
  const t = o.t || 0.13, n = o.steps || Math.max(3, Math.round(rise / 0.19)), sh = rise / n, ext = o.ext ?? 0.07;
  const nc = sh > 0.15 ? 2 : 1, ch = sh / nc, half = (i) => (wd / 2) * (1 - i / n) + ext;
  for (let i = 0; i <= n; i++) {
    const hw = half(i);
    for (let c = 0; c < nc; c++) {
      const nb = Math.max(1, Math.round((2 * hw) / 0.29)), bl = (2 * hw) / nb, odd = (i * nc + c) % 2 === 1 && nb > 1;
      let x = -hw;
      for (let b = 0; b < nb + (odd ? 1 : 0); b++) {
        const len = odd && (b === 0 || b === nb) ? bl / 2 : bl;
        g.mat(AK, pick(g, ASH)).box(x + len / 2, i * sh + c * ch + 0.003, -t / 2 + (g.rng() - 0.5) * 0.008, len - 0.008, ch - 0.006, t);
        x += len;
      }
    }
    g.mat(AK, COPE);
    if (i === n) g.box(0, (i + 1) * sh, -t / 2, 2 * hw + 0.03, 0.028, t + 0.035);
    else for (const s of [-1, 1]) g.box(s * (hw + half(i + 1)) / 2, (i + 1) * sh, -t / 2, hw - half(i + 1) + 0.03, 0.028, t + 0.035);
  }
  for (const s of [-1, 1]) g.mat(AK, COPE).box(s * (wd / 2 + ext / 2 - 0.004), -0.06, -t / 2, ext + 0.008, 0.06, t - 0.01);
  if (o.finial) finial(g, 0, (n + 1) * sh + 0.028, -t / 2, o.finial);
}

// A gilded ball and spike.
function finial(g, x, y, z, col, s = 1) {
  g.mat('paint', col).cyl(x, y, z, 0.012 * s, 0.022 * s, 0.03 * s, { seg: 6 });
  g.sphere(x, y + 0.055 * s, z, 0.032 * s, { seg: 7, rings: 5 });
  g.cone(x, y + 0.08 * s, z, 0.013 * s, 0.11 * s, { seg: 5 });
}

// A stack of flues in cut stone, with a moulded cap and a row of pots.
function stack(g, x, y0, z, w, d, h, pots = 2) {
  const stage = g.stageId;
  g.stage(ST.roof);
  laidWall(g, x, y0, z, w, h, d, { size: 0.8, quoins: false });
  g.mat(AK, COPE).box(x, y0 + h * 0.62, z, w + 0.035, 0.025, d + 0.035);
  g.box(x, y0 + h, z, w + 0.07, 0.035, d + 0.07);
  g.mat(AK, '#dccfb6').box(x, y0 + h + 0.035, z, w + 0.01, 0.028, d + 0.01);
  for (let i = 0; i < pots; i++) g.mat('roofTile', '#b08666').cyl(x + (i - (pots - 1) / 2) * 0.095, y0 + h + 0.06, z, 0.03, 0.04, 0.085, { seg: 8, open: true });
  g.stage(stage);
}

// A stepped buttress in cut stone against a wall face.
function ashButtress(g, x, y0, z, face, w, h, depth) {
  g.push({ x, y: y0, z, ry: FACE[face] });
  const n = Math.max(3, Math.round(h / 0.115));
  for (let i = 0; i < n; i++) {
    const k = i / n, dd = depth * (k < 0.55 ? 1 : 0.6), hh = h / n;
    g.mat(AK, ASH[(i * 3 + 1) % ASH.length]).box(0, i * hh, dd / 2 - 0.01, w - (i % 2) * 0.016, hh - 0.007, dd);
  }
  g.mat(AK, COPE).box(0, h * 0.55 + 0.01, depth * 0.78, w + 0.02, 0.028, depth * 0.5, { rx: 0.6 });
  g.box(0, h, depth * 0.28, w + 0.02, 0.028, depth * 0.72, { rx: 0.6 });
  g.pop();
}

// A stone balustrade from (x0, z0) to (x1, z1), standing on y: turned balusters under a rail.
function balustrade(g, x0, z0, x1, z1, y, o = {}) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(len / 0.085)), h = o.h || 0.17;
  g.push({ x: x0, y, z: z0, ry: Math.atan2(-(z1 - z0), x1 - x0) });
  g.mat(AK, COPE);
  for (let i = 1; i < n; i++) g.lathe((i * len) / n, 0.01, 0, [[0.012, 0], [0.021, h * 0.3], [0.011, h - 0.03]], { seg: 5 });
  g.box(len / 2, 0, 0, len, 0.014, 0.05);
  g.mat(AK, o.rail || COPE).box(len / 2, h - 0.025, 0, len + 0.02, 0.028, 0.055);
  g.pop();
}
function post(g, x, y, z, h, ball) {
  g.mat(AK, COPE).box(x, y, z, 0.06, h, 0.06);
  g.box(x, y + h, z, 0.078, 0.018, 0.078);
  if (ball) g.mat('paint', ball).sphere(x, y + h + 0.046, z, 0.03, { seg: 7, rings: 5 });
}

// A lamp on an iron standard: lit at night.
function lamp(g, x, y, z, h, gilt) {
  g.mat('iron', '#2e3034').rod(V(x, y, z), V(x, y + h, z), 0.013, 0.008, { seg: 6 });
  g.cyl(x, y, z, 0.02, 0.034, 0.035, { seg: 6 });
  g.box(x, y + h - 0.008, z, 0.064, 0.009, 0.064);
  for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + ax * 0.026, y + h, z + az * 0.026, 0.006, 0.07, 0.006);
  g.mat('glow', '#ffffff').box(x, y + h, z, 0.048, 0.066, 0.048);
  g.mat('paint', gilt).cyl(x, y + h + 0.068, z, 0.006, 0.05, 0.04, { seg: 4, ry: Math.PI / 4 });
  g.sphere(x, y + h + 0.118, z, 0.012, { seg: 5, rings: 4 });
}

// A length of clipped box hedge.
function hedge(g, x0, z0, x1, z1, h = 0.085, t = 0.055) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 0.14));
  g.push({ x: x0, y: 0, z: z0, ry: Math.atan2(-(z1 - z0), x1 - x0) });
  for (let i = 0; i < n; i++) g.mat('leather', pick(g, GREENS)).box(((i + 0.5) * len) / n, 0, 0, len / n + 0.004, h + g.rng() * 0.008, t + g.rng() * 0.006);
  g.pop();
}

// A bed of flowers inside a box hedge, a clipped ball on a stem in the middle of it.
function flowerBed(g, cx, cz, w, d, cols) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, t = 0.028;
  hedge(g, x0, z0 + t, x1, z0 + t); hedge(g, x0, z1 - t, x1, z1 - t);
  hedge(g, x0 + t, z0 + 0.055, x0 + t, z1 - 0.055); hedge(g, x1 - t, z0 + 0.055, x1 - t, z1 - 0.055);
  g.mat('leather', '#4a3a2a').box(cx, 0, cz, w - 0.08, 0.03, d - 0.08);
  const n = Math.round((w - 0.14) / 0.06);
  for (let i = 0; i < n; i++) {
    const fx = x0 + 0.075 + (i * (w - 0.15)) / (n - 1), fz = cz + ((i % 2) - 0.5) * (d - 0.15) + (g.rng() - 0.5) * 0.015;
    if (Math.abs(fx - cx) < 0.05) continue;
    g.mat('leather', i % 2 ? '#5a9a38' : '#44822c').sphere(fx, 0.04, fz, 0.026, { sy: 0.8, seg: 5, rings: 3 });
    g.mat('leather', cols[i % cols.length]).sphere(fx + (g.rng() - 0.5) * 0.012, 0.068, fz, 0.017, { seg: 5, rings: 3 });
  }
  g.mat('bark').rod(V(cx, 0.02, cz), V(cx, 0.17, cz), 0.008, 0.007, { seg: 5 });
  g.mat('leather', GREENS[1]).sphere(cx, 0.22, cz, 0.068, { seg: 8, rings: 6 });
}

// A yew clipped to a cone, in a stone tub.
function topiary(g, x, z, h = 0.34) {
  g.mat(AK, COPE).lathe(x, 0, z, [[0.05, 0], [0.058, 0.02], [0.05, 0.035], [0.07, 0.1], [0.076, 0.1]], { seg: 8 });
  g.mat('leather', '#4a3a2a').cyl(x, 0.085, z, 0.066, 0.066, 0.01, { seg: 8 });
  g.mat('leather', GREENS[3]).lathe(x, 0.09, z, [[0.03, 0], [0.085, 0.045], [0.07, h * 0.5], [0.03, h * 0.86], [0.001, h]], { seg: 8 });
}

// A fountain: a round basin, a stem and a bowl on it, a gilded finial.
function fountain(g, x, z, gilt) {
  g.push({ x, y: 0, z });
  g.mat(AK, '#dccfb6').cyl(0, 0, 0, 0.26, 0.27, 0.03, { seg: 14 });
  g.mat(AK, COPE).lathe(0, 0.03, 0, [[0.225, 0], [0.235, 0.02], [0.22, 0.035], [0.22, 0.085], [0.236, 0.1], [0.236, 0.12], [0.195, 0.12], [0.195, 0.03]], { seg: 14 });
  g.mat('glass', '#2e5266').cyl(0, 0.1, 0, 0.196, 0.196, 0.006, { seg: 14 });
  g.mat(AK, COPE).lathe(0, 0.03, 0, [[0.05, 0], [0.05, 0.09], [0.03, 0.11], [0.024, 0.27], [0.05, 0.3], [0.11, 0.33], [0.118, 0.35], [0.1, 0.35], [0.03, 0.325]], { seg: 10 });
  g.mat('glass', '#2e5266').cyl(0, 0.368, 0, 0.098, 0.098, 0.005, { seg: 10 });
  g.mat(AK, COPE).cyl(0, 0.355, 0, 0.014, 0.022, 0.09, { seg: 6 });
  finial(g, 0, 0.445, 0, gilt, 0.8);
  g.pop();
}

// ---------------------------------------------------------------- palace ----

// The lord's house: a great hall over an arcade, a wing with a crow-stepped gable and an oriel, and between them
// the tower the door is in, under a steep slated roof. A stair turret at the far corner, a garden before the hall.
export function palace() {
  const g = new Geo(321), L = LIV;
  const ph = 0.1, WH = 1.6, ye = ph + WH, yF = ph + 0.84; // plinth, wall height to the eaves, the floor of the upper storey
  // the hall range: x -1.64..0.93, z -1.3..0.15
  const hx0 = -1.64, hx1 = 0.93, hw = hx1 - hx0, hcx = (hx0 + hx1) / 2, hz0 = -1.3, hzf = 0.15, hd = hzf - hz0, hcz = (hz0 + hzf) / 2, hRise = 1.15;
  // the wing: x 0.93..1.84, z -1.38..0.72, its ridge running back from a gable on the front
  const wx0 = 0.93, wx1 = 1.84, ww = wx1 - wx0, wcx = (wx0 + wx1) / 2, wz0 = -1.38, wzf = 0.72, wd = wzf - wz0, wcz = (wz0 + wzf) / 2, wRise = 0.82;
  // the entrance tower, standing forward in the angle between them: the great door is in the middle of its front
  const tcx = 0.5, tw = 0.86, tz0 = 0.05, tzf = 0.93, td = tzf - tz0, tcz = (tz0 + tzf) / 2, TH = 2.3, tTop = ph + TH, tx0 = tcx - tw / 2;
  const dw = 0.46, dh = 0.7, dr = 0.2;
  // the stair turret on the hall's front corner
  const rx = -1.6, rz = 0.2, rr = 0.25, rTop = 2.3;
  // the arcade along the hall's front, a terrace on top of it
  const lx0 = -1.33, lx1 = tx0, lw = lx1 - lx0, lcx = (lx0 + lx1) / 2, lz = 0.5, lt = 0.1, aH = 0.79, bay = lw / 3, aa = 0.17, ahs = 0.4;
  const bays = [0, 1, 2].map((i) => lx0 + (i + 0.5) * bay);

  // footings of rubble under it all
  g.stage(ST.base);
  stoneWall(g, hcx, 0, hcz, hw + 0.12, ph + 0.04, hd + 0.12, { size: 1.5, quoins: false });
  stoneWall(g, wcx, 0, wcz, ww + 0.12, ph + 0.035, wd + 0.12, { size: 1.5, quoins: false, skip: ['l'] });
  stoneWall(g, tcx, 0, tcz + 0.03, tw + 0.12, ph + 0.03, td + 0.06, { size: 1.5, quoins: false, skip: ['b'] });
  stoneWall(g, lcx, 0, (hzf + lz) / 2 + 0.02, lw, ph - 0.012, lz - hzf + 0.04, { size: 1.5, quoins: false, skip: ['b', 'r'] });
  g.mat(AK, '#dccfb6').box(lcx, ph - 0.012, (hzf + lz) / 2 + 0.02, lw + 0.03, 0.014, lz - hzf + 0.07);
  roundStone(g, rx, 0, rz, rr + 0.07, ph + 0.05, { size: 1.5, r1: rr + 0.03 });
  // the steps up to the door
  g.mat(AK, COPE).box(tcx, 0, tzf + 0.1, 0.78, ph, 0.22);
  g.mat(AK, '#e2d6be').box(tcx, 0, tzf + 0.24, 0.92, ph * 0.66, 0.2);
  g.mat(AK, '#d6c9b0').box(tcx, 0, tzf + 0.37, 1.06, ph * 0.33, 0.2);
  // (and the carpet laid down them, when all else is done)
  g.stage(ST.fit);
  [[0.1, ph + 0.004, 0.22], [0.24, ph * 0.66 + 0.004, 0.2], [0.37, ph * 0.33 + 0.004, 0.2]].forEach(([dz, top, dd]) => {
    g.mat('fabric', L.alt).box(tcx, 0.01, tzf + dz + 0.003, 0.3, top - 0.01, dd);
    for (const sx of [-1, 1]) g.mat('fabric', L.trim).box(tcx + sx * 0.15, 0.01, tzf + dz + 0.004, 0.03, top - 0.009, dd);
  });
  g.stage(ST.base);
  // the garden's gravel, inside a stone kerb
  const gx0 = -1.92, gx1 = -0.05, gz0 = 0.6, gz1 = 1.46, gcx = (gx0 + gx1) / 2, gcz = (gz0 + gz1) / 2;
  g.mat('plaster', '#e6d6b0').box(gcx, 0, gcz, gx1 - gx0 - 0.04, 0.012, gz1 - gz0 - 0.04);
  g.box(1.47, 0, 1.1, 0.86, 0.012, 0.7);
  for (const [ax, az, bx, bz] of [[gx0, gz1, gx1, gz1], [gx0, gz0, gx0, gz1], [gx1, 1.24, gx1, gz1], [gx0, gz0, -1.4, gz0]]) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 0.2);
    for (let i = 0; i < n; i++) g.mat(AK, pick(g, ASH)).box(ax + ((bx - ax) * (i + 0.5)) / n, 0, az + ((bz - az) * (i + 0.5)) / n, bx === ax ? 0.05 : len / n - 0.008, 0.035, bx === ax ? len / n - 0.008 : 0.05);
  }

  // the hall: cut stone, tall windows to the great chamber on the upper floor
  g.stage(ST.walls);
  const tall = { w: 0.2, h: 0.5, rise: 0.1 };
  laidBox(g, hcx, ph, hcz, hw, WH, hd, { skip: ['r'], holes: [
    { face: 'f', x0: tx0 - hcx, x1: hw / 2, y0: 0, y1: WH }, { face: 'f', x0: lx0 + 0.1 - hcx, x1: tx0 - hcx, y0: 0, y1: 0.76 }, // (behind the tower; in the shade of the arcade)
  ] }, [
    ...bays.map((x, i) => ({ face: 'f', x: x - hcx, y: 0.95, ...tall, head: [L.main, L.alt, L.main][i] })),
    ...bays.map((x) => ({ face: 'f', x: x - hcx, y: 0.2, w: 0.17, h: 0.36 })),
    { face: 'l', x: -0.3, y: 0.95, ...tall, head: L.alt }, { face: 'l', x: -0.3, y: 0.22, w: 0.16, h: 0.3 },
    { face: 'b', x: -0.86, y: 1.0, w: 0.17, h: 0.36 }, { face: 'b', x: 0, y: 1.0, w: 0.17, h: 0.36 }, { face: 'b', x: 0.86, y: 1.0, w: 0.17, h: 0.36 },
    { face: 'b', x: -0.43, y: 0.26, w: 0.14, h: 0.26 }, { face: 'b', x: 0.43, y: 0.26, w: 0.14, h: 0.26 },
  ]);
  for (const lx of [-1.26, -0.43, 0.43]) ashButtress(g, hcx - lx, 0, hz0 - 0.02, 'b', 0.2, 1.15, 0.15);
  ashButtress(g, hx0 - 0.02, 0, hcz - 0.56, 'l', 0.2, 1.15, 0.15);
  // the wing: the lord's own rooms
  laidBox(g, wcx, ph, wcz, ww, WH, wd, { skip: ['l'] }, [
    { face: 'f', x: 0, y: 0.16, w: 0.24, h: 0.5, rise: 0.12, head: L.main },
    { face: 'r', x: -0.62, y: 0.98, w: 0.17, h: 0.36 }, { face: 'r', x: 0.42, y: 0.98, w: 0.17, h: 0.36 },
    { face: 'r', x: -0.62, y: 0.2, w: 0.16, h: 0.4, rise: 0.08 }, { face: 'r', x: 0.42, y: 0.2, w: 0.16, h: 0.4, rise: 0.08 },
    { face: 'b', x: 0, y: 0.98, w: 0.17, h: 0.36 },
  ]);
  // the tower, as high as the eaves: the great door under its arch
  laidBox(g, tcx, ph, tcz, tw, WH, td, { skip: ['b'], holes: [
    { face: 'f', arch: true, cx: 0, hs: dh - dr, a: dw / 2 + 0.085, b: dr + 0.085 },
    { face: 'r', x0: tcz - wzf, x1: td / 2, y0: 0, y1: WH },
  ] }, [
    { face: 'f', x: 0, y: 0.95, w: 0.22, h: 0.47, rise: 0.11, sill: false, head: L.trim },
    { face: 'l', x: 0.2, y: 0.95, w: 0.16, h: 0.4, rise: 0.08 },
  ]);
  door(g, tcx, ph, tzf + 0.004, 'f', dw, dh, { double: true, paint: L.main, arch: dr, frame: 'stone', steps: false });
  g.stage(ST.fit).mat('paint', L.trim);
  for (const sx of [-1, 1]) {
    for (const yy of [0.1, 0.27, 0.44]) g.sphere(tcx + sx * 0.115, ph + yy, tzf + 0.034, 0.016, { seg: 6, rings: 4 });
    g.box(tcx + sx * 0.115, ph + 0.5, tzf + 0.034, 0.075, 0.075, 0.006, { rz: Math.PI / 4 });
  }
  // the stair turret's lower lift
  const slits = [[-0.55, 0.55], [0.3, 1.02], [-1.0, 1.42], [0.1, 1.84]];
  const sh = slits.map(([a, y]) => ({ a, w: 0.2, y0: y - 0.045, y1: y + 0.27 }));
  g.stage(ST.walls);
  roundAshlar(g, rx, ph + 0.05, rz, rr, 1.2 - ph - 0.05, { holes: sh });
  // the arcade: three arches on round columns, with the lord's arms between them
  const arches = bays.map((x) => ({ arch: true, cx: x - lcx, hs: ahs, a: aa + 0.05, b: aa + 0.05 }));
  g.push({ x: lcx, y: ph, z: lz }); laid(g, lw, aH, { holes: arches }); g.pop();
  g.push({ x: lcx, y: ph, z: lz - lt, ry: Math.PI }); laid(g, lw, aH, { holes: arches.map((h) => ({ ...h, cx: -h.cx })) }); g.pop();
  for (const x of bays) { g.push({ x, y: ph, z: lz - lt / 2 }); voussoirs(g, aa, ahs, aa, 0.05, lt + 0.03, 0); g.pop(); }
  for (let i = 0; i <= 3; i++) {
    const x = lx0 + i * bay + (i === 0 ? 0.045 : i === 3 ? -0.03 : 0);
    g.mat(AK, COPE).lathe(x, ph, lz - lt / 2, [[0.066, 0], [0.066, 0.03], [0.046, 0.052], [0.04, ahs - 0.07], [0.052, ahs - 0.05], [0.068, ahs - 0.028], [0.068, ahs]], { seg: 8 });
    g.box(x, ph + ahs - 0.006, lz - lt / 2, 0.15, 0.03, lt + 0.04);
  }
  laidWall(g, lx0 + 0.04, ph, (hzf + lz) / 2 - 0.02, 0.1, aH, lz - hzf - 0.04, { quoins: false, skip: ['b', 'r'] });

  // upper works: the terrace over the arcade
  g.stage(ST.upper);
  g.mat(AK, COPE).box(lcx - 0.01, ph + aH, (hzf + lz) / 2 + 0.015, lw + 0.04, yF - ph - aH, lz - hzf + 0.05);
  const bz = lz - 0.015, bx = lx0 + 0.02;
  for (let i = 0; i <= 3; i++) {
    const x = i === 3 ? lx1 - 0.035 : bx + (i * (lx1 - 0.035 - bx)) / 3;
    post(g, x, yF, bz, 0.19, i < 3 ? L.trim : null);
    if (i < 3) balustrade(g, x + 0.03, bz, bx + ((i + 1) * (lx1 - 0.035 - bx)) / 3 - 0.03, bz, yF);
  }
  balustrade(g, bx, bz - 0.03, bx, hzf + 0.1, yF);
  // cornices under the eaves
  g.mat(AK, COPE).box(hcx, ye - 0.045, hcz, hw + 0.07, 0.045, hd + 0.07);
  g.box(wcx, ye - 0.045, wcz, ww + 0.07, 0.045, wd + 0.07);
  // the gables climb above the roofs in crow steps
  for (const f of ['l', 'r']) {
    g.push({ x: f === 'l' ? hx0 - 0.014 : hx1 + 0.014, y: ye, z: hcz, ry: FACE[f] });
    crowGable(g, hd, hRise, { finial: L.trim });
    g.pop();
  }
  for (const f of ['f', 'b']) {
    g.push({ x: wcx, y: ye, z: f === 'f' ? wzf + 0.014 : wz0 - 0.014, ry: FACE[f] });
    crowGable(g, ww, wRise, { steps: 4, finial: L.trim });
    g.pop();
  }
  // the tower's upper lift: two little lights, a corbel table and a cornice
  laidBox(g, tcx, ye, tcz, tw, tTop - ye, td, {}, [
    { face: 'f', x: -0.1, y: 0.3, w: 0.1, h: 0.25, rise: 0.05, tk: 0.045 }, { face: 'f', x: 0.1, y: 0.3, w: 0.1, h: 0.25, rise: 0.05, tk: 0.045 },
    { face: 'l', x: 0, y: 0.3, w: 0.11, h: 0.25, rise: 0.055, tk: 0.045 }, { face: 'r', x: 0, y: 0.3, w: 0.11, h: 0.25, rise: 0.055, tk: 0.045 },
  ]);
  for (const f of ['f', 'r', 'b', 'l']) {
    const fb = f === 'f' || f === 'b', fw = fb ? tw : td, fd = fb ? td : tw;
    g.push({ x: tcx, y: tTop, z: tcz, ry: FACE[f] });
    for (let i = 0; i < 8; i++) g.mat(AK, i % 2 ? COPE : '#c9ba9e').box(-fw / 2 + 0.03 + (i * (fw - 0.06)) / 7, -0.075, fd / 2 + 0.025, 0.05, 0.075, 0.07);
    g.pop();
  }
  g.mat(AK, COPE).box(tcx, tTop, tcz, tw + 0.14, 0.05, td + 0.14);
  // the balcony over the door, on corbels, with the lord's cloth hung over its rail
  const by = yF, bzc = tzf + 0.13, bwd = 0.78;
  for (const o of [-0.34, -0.2, 0.2, 0.34])
    for (let k = 0; k < 3; k++) {
      const dk = 0.2 * (1 - k * 0.3);
      g.mat(AK, k % 2 ? '#c9ba9e' : COPE).box(tcx + o, by - 0.05 - 0.045 * (k + 1), tzf + dk / 2 - 0.01, 0.06, 0.043, dk);
    }
  g.mat(AK, COPE).box(tcx, by - 0.05, bzc - 0.01, bwd, 0.05, 0.28);
  for (const sx of [-1, 1]) {
    post(g, tcx + sx * (bwd / 2 - 0.035), by, bzc + 0.095, 0.19, L.trim);
    balustrade(g, tcx + sx * (bwd / 2 - 0.035), bzc + 0.065, tcx + sx * (bwd / 2 - 0.035), tzf + 0.03, by, { rail: COPE });
  }
  balustrade(g, tcx - bwd / 2 + 0.065, bzc + 0.095, tcx + bwd / 2 - 0.065, bzc + 0.095, by, { rail: COPE });
  g.stage(ST.fit);
  g.mat('fabric', L.main).box(tcx, by - 0.075, bzc + 0.128, 0.34, 0.245, 0.006);
  g.mat('fabric', L.trim).box(tcx, by - 0.075, bzc + 0.132, 0.36, 0.035, 0.006);
  g.box(tcx, by + 0.125, bzc + 0.132, 0.36, 0.035, 0.006);
  g.box(tcx, by + 0.15, bzc + 0.105, 0.34, 0.008, 0.06);
  g.mat('paint', L.trim).box(tcx, by - 0.01, bzc + 0.134, 0.085, 0.085, 0.006, { rz: Math.PI / 4 });
  // the turret's upper lift, and the ring of corbels under its spire
  g.stage(ST.upper);
  g.mat(AK, COPE).cyl(rx, 1.2, rz, rr + 0.022, rr + 0.022, 0.035, { seg: 18 });
  roundAshlar(g, rx, 1.235, rz, rr, rTop - 1.235, { holes: sh });
  for (const [a, y] of slits) {
    g.push({ x: rx, y: 0, z: rz, ry: a });
    archWin(g, 0, y, rr + 0.004, 'f', 0.09, 0.22, { rise: 0.045, tk: 0.045 });
    g.pop();
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    g.mat(AK, i % 2 ? COPE : '#c9ba9e').box(rx + Math.sin(a) * (rr + 0.022), rTop - 0.075, rz + Math.cos(a) * (rr + 0.022), 0.05, 0.075, 0.085, { ry: a });
  }
  g.mat(AK, COPE).cyl(rx, rTop, rz, rr + 0.065, rr + 0.065, 0.045, { seg: 20 });
  // the wing's oriel: a glazed bay on a corbel, under a cap of slates
  const ox = wcx, oy = yF + 0.1, oz = wzf + 0.045, or = 0.2, oh = 0.5, oap = or * Math.cos(Math.PI / 8);
  g.mat(AK, COPE).lathe(ox, oy - 0.21, oz, [[0.035, 0], [0.06, 0.05], [0.11, 0.1], [0.19, 0.17], [0.215, 0.18], [0.215, 0.21]], { seg: 8, ry: Math.PI / 8 });
  g.mat(AK, ASH[2]).cyl(ox, oy, oz, or, or, oh, { seg: 8, ry: Math.PI / 8 });
  g.mat(AK, COPE).cyl(ox, oy + oh - 0.045, oz, or + 0.014, or + 0.014, 0.045, { seg: 8, ry: Math.PI / 8 });
  g.cyl(ox, oy + 0.1, oz, or + 0.012, or + 0.012, 0.028, { seg: 8, ry: Math.PI / 8 });
  g.stage(ST.fit);
  [-1, 0, 1].forEach((k, i) => {
    g.push({ x: ox, y: oy, z: oz, ry: (k * Math.PI) / 4 });
    g.mat('glass', '#ffffff').box(0, 0.14, oap + 0.002, 0.105, 0.3, 0.006);
    g.mat(AK, LEAD).box(0, 0.14, oap + 0.006, 0.013, 0.3, 0.008);
    g.box(0, 0.33, oap + 0.006, 0.105, 0.013, 0.008);
    for (const sx of [-1, 1]) g.mat(AK, COPE).box(sx * 0.064, 0.13, oap + 0.004, 0.022, 0.32, 0.014);
    g.mat('paint', [L.alt, L.main, L.alt][i]).box(0, 0.022, oap + 0.003, 0.1, 0.07, 0.006);
    g.mat('paint', L.trim).box(0, 0.035, oap + 0.007, 0.042, 0.042, 0.005, { rz: Math.PI / 4 });
    g.pop();
  });
  g.push({ x: ox, y: oy + oh, z: oz, ry: Math.PI / 8 });
  coneRoof(g, 0, 0, 0, or + 0.02, 0.26, 'shingle', { tint: L.roof, n: 8, over: 0.03, finial: L.trim });
  g.pop();
  // dormers in cut stone, standing on the wall-head
  for (const x of bays) {
    const fz = hzf + 0.012, dwd = 0.3, dht = 0.34;
    g.stage(ST.upper).mat(AK, ASH[1]).box(x, ye - 0.02, fz - 0.18, dwd, dht + 0.02, 0.36);
    crossWin(g, x, ye + 0.07, fz + 0.002, 'f', 0.13, 0.19);
    g.push({ x, y: ye + dht, z: fz + 0.012 });
    crowGable(g, dwd, 0.2, { t: 0.07, steps: 2, ext: 0.03, finial: L.trim });
    g.pop();
    gableRoof(g, x, ye + dht, fz - 0.26, 0.44, dwd - 0.03, 0.2, { key: 'roofTile', ry: HP, over: 0.025, overG: 0 });
  }

  // roofs: red tile on hall and wing, slate on the tower and the turret
  gableRoof(g, hcx, ye, hcz, hw - 0.2, hd, hRise, { key: 'roofTile', over: 0.06, overG: 0 });
  gableRoof(g, wcx, ye, wcz, wd - 0.2, ww, wRise, { key: 'roofTile', ry: HP, over: 0.03, overG: 0 });
  const try0 = tTop + 0.05, tRise = 1.12, tRidge = 0.28;
  hipRoof(g, tcx, try0, tcz, tw + 0.12, td + 0.12, tRise, 'shingle', { tint: L.roof, ridge: tRidge, over: 0.05 });
  coneRoof(g, rx, rTop + 0.045, rz, rr + 0.055, 0.98, 'shingle', { tint: L.roof, n: 10, over: 0.02, finial: L.trim });
  g.stage(ST.fit);
  for (const sx of [-1, 1]) finial(g, tcx + sx * tRidge / 2, try0 + tRise + 0.02, tcz, L.trim, 1.15);
  banner(g, tcx, try0 + tRise, tcz, 0.72, { ry: 0.25, color: L.main, trim: L.trim });
  pennant(g, rx, rTop + 0.045 + 0.98 + 0.08, rz, 0.5, { len: 0.58, fh: 0.14, ry: 0.3, color: L.main, trim: L.trim });
  // chimneys: two astride the hall's ridge, one up the wing's flank
  const cy0 = ye + hRise - 0.34, cH = 0.66;
  stack(g, -1.0, cy0, hcz, 0.3, 0.2, cH, 3);
  stack(g, 0.3, cy0, hcz, 0.3, 0.2, cH, 3);
  g.stage(ST.walls);
  laidWall(g, wx1 + 0.05, 0, -0.1, 0.14, ye + 0.02, 0.36, { quoins: false, skip: ['l'] });
  g.mat(AK, COPE).box(wx1 + 0.04, ye + 0.02, -0.1, 0.17, 0.03, 0.4, { rz: 0.5 });
  stack(g, wx1 - 0.04, ye - 0.08, -0.1, 0.2, 0.28, 0.98, 2);

  // arms and colours
  g.stage(ST.fit);
  heaterShield(g, tcx, ye + 0.02, tzf + 0.024, 'f', 0.2, { field: L.main, charge: L.trim, kind: 'cross' });
  for (const sx of [-1, 1]) wallBanner(g, tcx + sx * 0.29, ph + 1.6, tzf + 0.046, 'f', 0.12, 0.56, { color: sx < 0 ? L.main : L.alt, trim: L.trim, emblem: 'diamond' });
  [[L.alt, L.trim, 'pale'], [L.main, L.trim, 'fess']].forEach(([field, charge, kind], i) =>
    heaterShield(g, lx0 + (i + 1) * bay, ph + 0.68, lz + 0.024, 'f', 0.13, { field, charge, kind }));
  heaterShield(g, wcx, ye + 0.5, wzf + 0.03, 'f', 0.15, { field: L.trim, charge: L.main, kind: 'chief' });
  heaterShield(g, hx0 - 0.03, ye + 0.5, hcz, 'l', 0.17, { field: L.main, charge: L.trim, kind: 'pale' });
  wallBanner(g, wx1 + 0.046, ph + 1.5, 0.42, 'r', 0.14, 0.6, { color: L.main, trim: L.trim, emblem: 'disc' });

  // the garden: four beds round a fountain, and yews in tubs before the wing
  const fl = [['#e23a34', '#fbf6ea'], ['#f6c832', '#e86a9a'], ['#fbf6ea', '#7a5ac8'], ['#e23a34', '#f6c832']];
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => flowerBed(g, gcx + sx * 0.6, gcz + sz * 0.29, 0.56, 0.22, fl[i]));
  fountain(g, gcx, gcz, L.trim);
  for (const sx of [-1, 1]) lamp(g, tcx + sx * 0.6, 0, tzf + 0.4, 0.36, L.trim);
  topiary(g, 1.2, 0.96); topiary(g, 1.74, 0.96);
  bench(g, 1.47, 0, 1.3, 0.42);
  topiary(g, -1.82, 0.74 - 0.26, 0.28);
  return { parts: g.build({ grime: 0.25 }), height: try0 + tRise, smoke: [-1.0, cy0 + cH + 0.16, hcz] };
}

// ---------------------------------------------------------------- chapel ----

// The castle chapel: a short nave under a steep roof, its west front to the yard with a rose window over the
// door; a bell turret with a spire and a cross at one corner, an apse behind, a few graves beside it.
export function chapel() {
  const g = new Geo(322), L = LIV;
  const ph = 0.08, cx = 0.34, nw = 0.9, zf = 0.56, zb = -0.52, nd = zf - zb, cz = (zf + zb) / 2, WH = 0.95, ye = ph + WH, rise = 0.84;
  const tx = -0.2, tz = 0.4, tw = 0.4, tH = 1.28; // the bell turret
  const ar = 0.34, az = zb - 0.04, aH = 0.76; // the apse
  const dw = 0.3, dh = 0.56, dr = 0.17, rose = 0.18;
  const glass = [L.main, L.alt, L.trim];
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, nw + 0.12, ph + 0.04, nd + 0.12, { size: 1.4, quoins: false });
  stoneWall(g, tx, 0, tz, tw + 0.1, ph + 0.03, tw + 0.1, { size: 1.4, quoins: false });
  roundStone(g, cx, 0, az, ar + 0.06, ph + 0.03, { size: 1.4, r1: ar + 0.03 });
  g.mat('rock', DRESSED).box(cx, 0, zf + 0.12, dw + 0.26, ph, 0.2);
  g.mat('rock', '#bdb5a0').box(cx, 0, zf + 0.25, dw + 0.42, ph * 0.5, 0.18);

  // the nave: rubble walls between buttresses, a lancet of painted glass in each bay
  g.stage(ST.walls);
  const lancet = { w: 0.11, h: 0.44, rise: 0.11, tk: 0.045, stain: glass };
  laidBox(g, cx, ph, cz, nw, WH, nd, { rubble: true, skip: ['b'], holes: [
    { face: 'f', arch: true, cx: 0, hs: dh - dr, a: dw / 2 + 0.085, b: dr + 0.085 },
    { face: 'f', r: rose + 0.02, cx: 0, cy: WH },
  ] }, [
    ...[-0.34, 0, 0.34].map((x) => ({ face: 'r', x, y: 0.3, ...lancet })),
    ...[-0.02, 0.32].map((x) => ({ face: 'l', x: -x, y: 0.3, ...lancet })),
  ]);
  door(g, cx, ph, zf + 0.004, 'f', dw, dh, { paint: L.main, arch: dr, frame: 'stone', lantern: 'r', steps: false });
  for (const z of [-0.17, 0.17, 0.5]) buttress(g, cx + nw / 2 + 0.02, 0, cz - z, 'r', 0.15, 0.8, 0.13);
  for (const z of [-0.17, 0.5]) buttress(g, cx - nw / 2 - 0.02, 0, cz - z, 'l', 0.15, 0.8, 0.13);
  buttress(g, cx + nw / 2 - 0.09, 0, zf + 0.02, 'f', 0.15, 0.8, 0.13);
  // the apse
  const lights = [Math.PI, Math.PI - 1.0, Math.PI + 1.0];
  roundStone(g, cx, ph, az, ar, aH, { size: 0.95, holes: lights.map((a) => ({ a, w: 0.2, y0: ph + 0.2, y1: ph + 0.66 })) });
  lights.forEach((a) => {
    g.push({ x: cx, y: 0, z: az, ry: a });
    archWin(g, 0, ph + 0.24, ar + 0.004, 'f', 0.1, 0.38, { rise: 0.1, tk: 0.045, stain: glass });
    g.pop();
  });
  g.mat('rock', DRESSED).cyl(cx, ph + aH, az, ar + 0.03, ar + 0.03, 0.035, { seg: 18 });
  // the bell turret
  laidBox(g, tx, ph, tz, tw, tH, tw, { rubble: true, size: 0.9 }, [
    { face: 'f', x: 0, y: 0.3, w: 0.07, h: 0.24, rise: 0.035, tk: 0.04 }, { face: 'l', x: 0, y: 0.6, w: 0.07, h: 0.24, rise: 0.035, tk: 0.04 },
  ]);

  // gables, coped in dressed stone, the rose window in the west one
  g.stage(ST.upper);
  for (const f of ['f', 'b']) {
    g.push({ x: cx, y: ye, z: f === 'f' ? zf : zb, ry: FACE[f] });
    // (the gable stands a hand higher than the roof behind it, and the coping lies on that)
    const gw = nw + 0.14, gr = rise + 0.13, sl = Math.hypot(gw / 2, gr);
    g.mat('plaster', MORTAR).poly([V(-gw / 2, 0, -0.005), V(gw / 2, 0, -0.005), V(0, gr, -0.005)]);
    g.poly([V(gw / 2, 0, -0.1), V(-gw / 2, 0, -0.1), V(0, gr, -0.1)]);
    laid(g, gw, gr, { gable: true, rubble: true, holes: f === 'f' ? [{ r: rose + 0.02, cx: 0, cy: 0 }] : [] });
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const k0 = i / 5, k1 = (i + 1) / 5 - 0.008 / sl, at = (k) => V(sx * (gw / 2 + 0.02) * (1 - k), gr * k + 0.012, -0.05);
        g.mat('rock', i % 2 ? DRESSED : '#e6dfcc').beam(at(k0), at(k1), 0.05, 0.16);
      }
      g.mat('rock', DRESSED).box(sx * (gw / 2 - 0.015), -0.07, -0.05, 0.1, 0.1, 0.16);
    }
    g.mat('rock', '#e6dfcc').box(0, gr - 0.02, -0.05, 0.12, 0.09, 0.16);
    if (f === 'f') {
      // a stone cross on the gable
      g.mat('rock', '#e6dfcc').box(0, gr + 0.07, -0.05, 0.04, 0.2, 0.04);
      g.box(0, gr + 0.17, -0.05, 0.13, 0.04, 0.04);
    }
    g.pop();
  }
  g.push({ x: cx, y: ye, z: zf + 0.002 });
  g.stage(ST.fit).mat('glass', '#ffffff').cyl(0, 0, 0, rose, rose, 0.008, { x: 0, y: 0, z: 0.004, rx: HP, seg: 18 });
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    g.mat('paint', glass[k % 2]).cyl(0, 0, 0, 0.042, 0.042, 0.004, { x: Math.sin(a) * 0.105, y: Math.cos(a) * 0.105, z: 0.011, rx: HP, seg: 8 });
  }
  g.mat('paint', GOLD).cyl(0, 0, 0, 0.046, 0.046, 0.004, { x: 0, y: 0, z: 0.012, rx: HP, seg: 10 });
  g.mat(AK, LEAD);
  for (let k = 0; k < 4; k++) g.box(0, -rose, 0.012, 0.012, 2 * rose, 0.012, { rz: (k * Math.PI) / 4 + Math.PI / 8 });
  g.torus(0, 0, 0.012, 0.055, 0.008, { seg: 12, tubeSeg: 4 });
  g.stage(ST.upper).mat('rock', '#e6dfcc').torus(0, 0, 0.014, rose + 0.012, 0.03, { seg: 20, tubeSeg: 6 });
  g.pop();
  // the belfry: four piers and the bell between them
  const yb = ph + tH, bh = 0.3;
  g.mat('rock', DRESSED).box(tx, yb, tz, tw + 0.06, 0.04, tw + 0.06);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = tx + sx * (tw / 2 - 0.05), pz = tz + sz * (tw / 2 - 0.05);
    for (let i = 0; i < 3; i++) g.mat('rock', STONES[(i * 3 + (sx + 1) + (sz + 1) * 2) % STONES.length]).box(px, yb + 0.04 + (i * bh) / 3, pz, 0.1 - (i % 2) * 0.008, bh / 3 - 0.006, 0.1 - (i % 2) * 0.008);
  }
  for (const f of ['f', 'r', 'b', 'l']) {
    g.push({ x: tx, y: yb + 0.04 + bh, z: tz, ry: FACE[f] });
    for (let i = 0; i < 3; i++) g.mat('rock', i === 1 ? '#e6dfcc' : DRESSED).box((i - 1) * (tw / 3), -0.002, tw / 2 - 0.05, tw / 3 - 0.006, 0.075, 0.1);
    for (const sx of [-1, 1]) g.mat('rock', DRESSED).box(sx * (tw / 2 - 0.125), -0.045, tw / 2 - 0.05, 0.06, 0.06, 0.09, { rz: sx * 0.78 });
    g.pop();
  }
  g.stage(ST.frame).mat('wood', OAK).box(tx, yb + 0.04 + bh - 0.05, tz, tw - 0.1, 0.04, 0.04, { grain: 0 });
  g.stage(ST.fit);
  bell(g, tx, yb + 0.1, tz, 0.085);
  g.mat('iron', '#2e2f33').box(tx, yb + 0.2, tz, 0.012, 0.1, 0.012);
  const ys = yb + 0.04 + bh + 0.073, sr = (tw / 2 + 0.035) / Math.cos(Math.PI / 8), sRise = 0.62;
  g.stage(ST.upper).mat('rock', '#e6dfcc').box(tx, ys, tz, tw + 0.09, 0.035, tw + 0.09);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.mat('rock', DRESSED).box(tx + sx * (tw / 2 - 0.005), ys + 0.035, tz + sz * (tw / 2 - 0.005), 0.07, 0.05, 0.07);
    g.cyl(tx + sx * (tw / 2 - 0.005), ys + 0.085, tz + sz * (tw / 2 - 0.005), 0.001, 0.046, 0.13, { seg: 4, ry: Math.PI / 4 });
  }

  // roofs: red tile on the nave and the apse, the spire slated in the livery's colour, a gilded cross on top of it
  gableRoof(g, cx, ye, cz, nd - 0.16, nw, rise, { key: 'roofTile', ry: HP, over: 0.06, overG: 0 });
  coneRoof(g, cx, ph + aH + 0.035, az, ar + 0.03, 0.5, 'roofTile', { n: 10, over: 0.03 });
  g.push({ x: tx, y: ys + 0.035, z: tz, ry: Math.PI / 8 });
  coneRoof(g, 0, 0, 0, sr, sRise, 'shingle', { tint: L.roof, n: 8, over: 0.0 });
  g.pop();
  const yc = ys + 0.035 + sRise;
  g.stage(ST.fit).mat('paint', GOLD).cyl(tx, yc - 0.03, tz, 0.014, 0.034, 0.07, { seg: 8 });
  g.sphere(tx, yc + 0.06, tz, 0.032, { seg: 8, rings: 6 });
  g.box(tx, yc + 0.08, tz, 0.03, 0.22, 0.03);
  g.box(tx, yc + 0.19, tz, 0.14, 0.03, 0.03);

  // the livery on the turret, and the yard: graves, a bed of herbs, a bench by the door
  wallBanner(g, tx, ph + tH - 0.06, tz + tw / 2 + 0.046, 'f', 0.14, 0.5, { color: L.main, trim: L.trim, emblem: 'bar' });
  const grave = (x, z, ry, kind) => {
    g.push({ x, y: 0, z, ry });
    g.mat('leather', kind ? '#6b5a40' : '#4f7a34').sphere(0, -0.01, 0.14, 0.062, { sy: 0.55, sz: 1.8, seg: 8, rings: 5 });
    if (kind) {
      g.mat('rock', STONES[3]).box(0, 0, 0, 0.045, 0.26, 0.04);
      g.box(0, 0.15, 0, 0.15, 0.042, 0.038);
    } else {
      g.mat('rock', STONES[6]).box(0, 0, 0, 0.13, 0.15, 0.04);
      g.cyl(0, 0, 0, 0.065, 0.065, 0.04, { x: 0, y: 0.15, z: 0, rx: HP, seg: 10 });
    }
    g.pop();
  };
  grave(-0.72, -0.62, 0.12, 1); grave(-0.42, -0.7, -0.1, 0); grave(-0.7, -0.2, 0.05, 0); grave(-0.4, -0.28, -0.06, 1);
  fence(g, V(-0.94, 0, -0.92), V(-0.94, 0, 0.1), { h: 0.2 });
  fence(g, V(-0.94, 0, -0.92), V(-0.16, 0, -0.92), { h: 0.2 });
  // a yew in the churchyard
  g.mat('bark').rod(V(-0.68, 0, 0.14), V(-0.68, 0.12, 0.14), 0.02, 0.016, { seg: 6 });
  g.mat('leather', '#1f4a1c').lathe(-0.68, 0.08, 0.14, [[0.05, 0], [0.13, 0.06], [0.135, 0.15], [0.1, 0.2], [0.11, 0.28], [0.06, 0.4], [0.055, 0.45], [0.001, 0.54]], { seg: 8 });
  // herbs
  const hx = -0.68, hz = 0.62, hbw = 0.44, hbd = 0.3;
  g.mat('planks', GREY);
  for (const sz of [-1, 1]) g.box(hx, 0, hz + sz * hbd / 2, hbw, 0.05, 0.016, { grain: 0 });
  for (const sx of [-1, 1]) g.box(hx + sx * hbw / 2, 0, hz, 0.016, 0.05, hbd, { grain: 2 });
  g.mat('leather', '#4a3a2a').box(hx, 0, hz, hbw - 0.02, 0.03, hbd - 0.02);
  for (let i = 0; i < 12; i++) {
    const fx = hx - hbw / 2 + 0.05 + (i % 4) * ((hbw - 0.1) / 3), fz = hz - hbd / 2 + 0.055 + Math.floor(i / 4) * ((hbd - 0.11) / 2);
    g.mat('leather', pick(g, ['#5a9a38', '#6aa848', '#44822c', '#7aa46a'])).sphere(fx, 0.04, fz, 0.03 + g.rng() * 0.012, { sy: 0.85, seg: 6, rings: 4 });
    if (i % 3 !== 1) g.mat('leather', ['#8a6ac8', '#fbf6ea', '#e8d060'][Math.floor(i / 4)]).sphere(fx + 0.006, 0.07, fz, 0.014, { seg: 5, rings: 3 });
  }
  return { parts: g.build({ grime: 0.25 }), height: yc, smoke: null };
}
