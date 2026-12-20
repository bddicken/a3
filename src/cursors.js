// The mouse pointer: a worn leather glove, modelled here and lit like the rest of the interface (ui-relief.js),
// then handed to the stylesheets as CSS variables (nothing is downloaded).
//
//   --cur-point      the glove pointing up and to the left, like an arrow: the ordinary pointer
//   --cur-hand       the same hand held upright: over anything that can be pressed
//   --cur-grab       an open hand: over something that can be dragged about
//   --cur-grabbing   the hand closed to a fist: while the map (or a model) is being dragged
//   --cur-build      a mason's hammer: while a building or the road is being placed
//   --cur-attack     a sword, point first: over an enemy the chosen squads would be sent against
//   --cur-march      a banner on its staff, to be planted: over ground the chosen squads would be sent to
//
// Each variable is a whole value for `cursor` (picture, hot spot, and the system pointer to fall back on), so a
// rule reads `cursor: var(--cur-hand, pointer)`. A pointer is 32 x 32 on the page (larger ones are dropped by
// browsers near the window's edge) and is handed over twice, at that size and at double for dense screens.
//
// A figure is a list of parts, each a height field: a finger is a tapering round bar with creases at its joints,
// the back of the hand and the cuff are cushions, the hammer's head a block. Where parts overlap the higher one
// shows. The heights are lit from the upper left, the hollows between the parts are darkened, and a fine dark
// line and a soft shadow are put round the whole so it stands off whatever is behind it.

import { layer, light, blur, rng } from './ui-relief.js';

const S = 32;        // the pointer's size on the page
const SS = 4;        // it is modelled at this many pixels to one, then brought down

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// what things are made of: colour, how much its surface varies, how shiny it is
const TONES = {
  glove: { rgb: [0.71, 0.49, 0.27], vary: 0.1, gloss: 0.1 },   // tan leather, handled smooth
  cuff: { rgb: [0.44, 0.25, 0.13], vary: 0.08, gloss: 0.06 },  // the gauntlet: thicker, darker hide
  wood: { rgb: [0.62, 0.42, 0.22], vary: 0.14, gloss: 0.05 },
  iron: { rgb: [0.56, 0.58, 0.61], vary: 0.07, gloss: 0.55 },
  steel: { rgb: [0.8, 0.83, 0.87], vary: 0.04, gloss: 0.7 },    // a blade, kept bright
  brass: { rgb: [0.86, 0.66, 0.24], vary: 0.06, gloss: 0.5 },
  red: { rgb: [0.72, 0.17, 0.12], vary: 0.08, gloss: 0.08 },    // a grip bound in red leather
  cloth: { rgb: [0.2, 0.41, 0.84], vary: 0.07, gloss: 0.05 },   // our own colour
  trim: { rgb: [0.95, 0.82, 0.3], vary: 0.05, gloss: 0.1 },
};

// ------------------------------------------------------------------- parts ----

// a finger, a thumb, a haft: a round bar from a to b, ra thick at a and rb at b, standing z off the hand.
// `creases` are where along it (0 at a, 1 at b) the leather folds over a joint.
const bar = (ax, ay, bx, by, ra, rb, o = {}) => ({ kind: 'bar', ax, ay, bx, by, ra, rb, z: 0, flat: 0.85, tone: 'glove', creases: [], ...o });
// the back of the hand, a cuff, a hammer's head: a block centred on (cx, cy), hx by hy to its edges, its corners
// rounded by `rc`, its top `top` high and falling away over `er` at the edges. `splay` widens it downwards.
const pad = (cx, cy, hx, hy, o = {}) => ({ kind: 'pad', cx, cy, hx, hy, rc: 3, er: 3, top: 2.2, splay: 0, z: 0, tone: 'glove', ...o });

// how high a part stands at (x, y), and how much of that pixel it covers: [height, cover, darkening]
function sample(p, x, y, px) {
  if (p.kind === 'bar') {
    const bx = p.bx - p.ax, by = p.by - p.ay, len2 = bx * bx + by * by;
    const t = clamp01(((x - p.ax) * bx + (y - p.ay) * by) / len2), r = p.ra + (p.rb - p.ra) * t;
    const d = Math.hypot(x - p.ax - bx * t, y - p.ay - by * t);
    if (d > r + px) return null;
    let h = p.z + p.flat * Math.sqrt(Math.max(0, r * r - d * d)), dark = 0;
    const len = Math.sqrt(len2);
    for (const c of p.creases) { const g = Math.exp(-((((t - c) * len) / 0.42) ** 2)); h -= 0.3 * g; dark += 0.22 * g; }
    return [h, clamp01((r - d) / px + 0.5), dark];
  }
  const dy = y - p.cy, hx = p.hx + p.splay * dy;
  const qx = Math.abs(x - p.cx) - (hx - p.rc), qy = Math.abs(dy) - (p.hy - p.rc);
  const d = p.rc - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0); // how far inside the edge
  if (d < -px) return null;
  const e = clamp01(d / p.er);
  let h = p.z + p.top * (1 - (1 - e) * (1 - e)), dark = 0;
  if (p.roll) h += 0.55 * Math.exp(-(((dy - p.hy + 0.9) / 0.55) ** 2)); // the turned edge of a cuff
  if (p.stitch && Math.abs(dy + p.hy - 1.5) < 0.26 && (((x - p.cx) / 1.45 + 50) % 1) < 0.55) dark = -0.9; // pale thread
  return [h, clamp01(d / px + 0.5), dark];
}

// ----------------------------------------------------------------- figures ----

const J2 = [0.42, 0.73], J1 = [0.52]; // where a finger's joints fall along it; a thumb has one

// The pointing hand, seen from the back, upright with the tip of its finger at (0, 0): the caller turns it.
const pointing = () => [
  pad(6.7, 27.3, 7.4, 3.5, { tone: 'cuff', splay: 0.2, rc: 1.3, er: 2.4, top: 2.0, roll: true, stitch: true }),
  pad(6.7, 19.5, 8.7, 5.4, { splay: -0.24, rc: 4.2, er: 4.2, top: 2.4 }),             // the back of the hand
  bar(-0.4, 22.2, -5.0, 17.6, 3.1, 2.65, { z: 0.3 }),                                 // the thumb, held clear of the finger
  bar(-5.0, 17.6, -6.1, 13.0, 2.55, 2.0, { z: 0.3, creases: [0.08] }),
  bar(14.2, 17.6, 14.3, 12.9, 2.2, 2.05, { z: 0.6 }),                                 // three fingers curled under: only
  bar(10.1, 16.8, 10.1, 11.6, 2.45, 2.3, { z: 0.85 }),                                // their first joints show
  bar(5.5, 16.4, 5.5, 10.7, 2.6, 2.45, { z: 0.95 }),
  bar(0, 16.6, 0, 2.3, 2.95, 2.25, { z: 0.75, creases: J2 }),                         // the finger that points
];

const openHand = () => [
  pad(16.6, 27.7, 7.0, 3.3, { tone: 'cuff', splay: 0.2, rc: 1.3, er: 2.4, top: 2.0, roll: true, stitch: true }),
  bar(11.4, 22.8, 6.8, 18.6, 3.0, 2.5, { z: 0.2 }),                                   // the thumb, held out
  bar(6.8, 18.6, 3.7, 14.6, 2.4, 1.95, { z: 0.2, creases: [0.08] }),
  pad(16.5, 19.3, 7.6, 5.7, { splay: -0.14, rc: 4, er: 3.8, top: 2.3 }),              // the back of the hand
  bar(22.4, 15.8, 24.4, 7.9, 2.0, 1.65, { z: 0.5, creases: J2 }),                     // little finger first
  bar(18.8, 14.8, 19.7, 4.3, 2.2, 1.8, { z: 0.6, creases: J2 }),
  bar(14.8, 14.6, 14.3, 2.9, 2.3, 1.85, { z: 0.65, creases: J2 }),
  bar(10.9, 15.2, 9.1, 5.0, 2.25, 1.8, { z: 0.6, creases: J2 }),
];

const fist = () => [
  pad(16.6, 26.6, 6.9, 3.3, { tone: 'cuff', splay: 0.2, rc: 1.3, er: 2.4, top: 2.0, roll: true, stitch: true }),
  pad(16.3, 18.0, 8.0, 5.8, { splay: -0.1, rc: 4.5, er: 4, top: 2.6 }),               // the back of the hand
  bar(22.2, 15.4, 22.3, 12.3, 2.1, 2.0, { z: 1.1 }),                                  // four knuckles along the top
  bar(18.3, 14.6, 18.3, 11.2, 2.35, 2.25, { z: 1.25 }),
  bar(14.2, 14.3, 14.2, 10.9, 2.45, 2.35, { z: 1.3 }),
  bar(10.1, 14.9, 10.1, 11.5, 2.35, 2.25, { z: 1.2 }),
  bar(9.3, 22.0, 7.7, 15.4, 2.9, 2.3, { z: 0.7, creases: J1 }),                       // the thumb laid along the side
];

// a mason's hammer, its head at (0, 0) and its haft running down: the caller turns it
const hammer = () => [
  bar(0, 2, 0, 25, 1.75, 1.95, { tone: 'wood', flat: 0.8 }),
  pad(0, 0, 8.8, 4.3, { tone: 'iron', rc: 1.0, er: 1.1, top: 2.7 }),
];

// a sword, its point at (0, 0) and the blade running down to the hilt: the caller turns it
const sword = () => [
  bar(0, 21.5, 0, 27, 1.6, 1.6, { tone: 'red', flat: 0.8, creases: [0.3, 0.65] }),     // the grip
  pad(0, 29, 2.5, 2.5, { tone: 'brass', rc: 2.4, er: 2, top: 2.2 }),                   // the pommel
  bar(0, 20, 0, 1.4, 2.5, 1.0, { tone: 'steel', flat: 0.55 }),                         // the blade, tapering to its point
  pad(0, 20.6, 6.6, 1.7, { tone: 'brass', rc: 1.2, er: 1.2, top: 2.6 }),               // the guard
];

// a banner: the foot of its staff at (0, 0), the cloth flying to the right at the top
const banner = () => [
  bar(0, 0, 0, -27, 1.25, 1.1, { tone: 'wood', flat: 0.8 }),
  pad(9.2, -19.6, 8.6, 6.2, { tone: 'cloth', rc: 1.2, er: 1.4, top: 1.5 }),
  pad(9.2, -19.6, 8.6, 1.5, { tone: 'trim', rc: 0.6, er: 0.8, top: 1.9 }),             // a stripe across it
  pad(0, -28, 2, 2, { tone: 'brass', rc: 1.9, er: 1.6, top: 2 }),                      // the knob on top
];

// what there is: the figure, how it is laid on the 32 x 32 square, its hot spot, and the pointer to use without it
const KINDS = {
  point: { draw: pointing, at: [3.7, 3.0], turn: -30, size: 0.81, hot: [3, 2], back: 'default' },
  hand: { draw: pointing, at: [10.6, 2.4], turn: -7, size: 0.85, hot: [10, 2], back: 'pointer' },
  grab: { draw: openHand, at: [0.2, -1.0], turn: 0, size: 1, hot: [16, 15], back: 'grab' },
  grabbing: { draw: fist, at: [0, -2.6], turn: 0, size: 1, hot: [16, 14], back: 'grabbing' },
  build: { draw: hammer, at: [9.6, 9.6], turn: -45, size: 0.92, hot: [9, 9], back: 'crosshair' },
  attack: { draw: sword, at: [3.6, 3.6], turn: -45, size: 0.9, hot: [3, 3], back: 'crosshair' },
  march: { draw: banner, at: [6, 29.5], turn: 6, size: 0.92, hot: [6, 29], back: 'pointer' },
};

// --------------------------------------------------------------- modelling ----

// smooth noise for the mottling of leather and the streaks of wood
const LATTICE = Array.from({ length: 256 }, rng(31));
function mottle(x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const at = (i, j) => LATTICE[((i * 37 + j * 101) % 256 + 256) % 256];
  const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

// the figure, lit, on a canvas SS times the pointer's size
function model(kind) {
  const def = KINDS[kind], parts = def.draw(), N = S * SS, L = layer(N, N);
  const a = (def.turn * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), k = def.size * SS, px = 1 / k;
  for (let y = 0, i = 0; y < N; y++) {
    for (let x = 0; x < N; x++, i++) {
      // from the canvas back to where the figure was drawn
      const X = (x + 0.5) / SS - def.at[0], Y = (y + 0.5) / SS - def.at[1];
      const lx = (X * ca + Y * sa) / def.size, ly = (-X * sa + Y * ca) / def.size;
      let best = null, high = -1e9, cover = 0;
      for (const p of parts) {
        const s = sample(p, lx, ly, px);
        if (!s) continue;
        if (s[1] > cover) cover = s[1];
        if (!best || (s[0] > high && s[1] > 0.5)) { high = s[0]; best = [p, s]; } // the highest part that is really there
      }
      if (!best || cover <= 0) continue;
      const [p, s] = best, T = TONES[p.tone], q = i * 3;
      L.a[i] = cover; L.h[i] = s[0] * k;
      const grain = p.tone === 'wood' ? mottle(lx * 9, ly * 0.9) : mottle(lx * 0.9, ly * 0.9) * 0.6 + mottle(lx * 4.3, ly * 4.3) * 0.4;
      const v = 1 + (grain - 0.5) * 2 * T.vary - Math.max(0, s[2]);
      const thread = s[2] < 0 ? -s[2] : 0; // a stitch: pale waxed thread
      L.col[q] = T.rgb[0] * v * (1 - thread) + 0.86 * thread; L.col[q + 1] = T.rgb[1] * v * (1 - thread) + 0.74 * thread; L.col[q + 2] = T.rgb[2] * v * (1 - thread) + 0.52 * thread;
      L.gloss[i] = T.gloss;
    }
  }
  // the hollows between fingers, round knuckles and under the hand's edge hold shadow
  const soft = blur(L.h, N, N, SS * 1.5 | 0);
  for (let i = 0; i < L.h.length; i++) {
    if (!L.a[i]) continue;
    const dark = 1 - 0.5 * clamp01((soft[i] - L.h[i]) / (1.1 * k)), q = i * 3;
    L.col[q] *= dark; L.col[q + 1] *= dark; L.col[q + 2] *= dark;
  }
  return light(L, 0.45);
}

const models = {};

// the finished pointer at k canvas pixels to one on the page: a soft shadow, a fine dark line, the lit figure
export function drawCursor(kind, k = 2) {
  const lit = (models[kind] ||= model(kind)), N = S * SS;
  // its outline: the same shape, all dark
  const ink = document.createElement('canvas');
  ink.width = ink.height = N;
  const ig = ink.getContext('2d');
  ig.drawImage(lit, 0, 0); ig.globalCompositeOperation = 'source-in'; ig.fillStyle = '#1d0e05'; ig.fillRect(0, 0, N, N);
  const big = document.createElement('canvas');
  big.width = big.height = N;
  const g = big.getContext('2d');
  g.save();
  g.shadowColor = 'rgba(0, 0, 0, 0.5)'; g.shadowBlur = 1.7 * SS; g.shadowOffsetX = 0.5 * SS; g.shadowOffsetY = 1.1 * SS;
  g.drawImage(ink, 0, 0);
  g.restore();
  const w = 0.62 * SS;
  for (let i = 0; i < 12; i++) g.drawImage(ink, Math.cos((i * Math.PI) / 6) * w, Math.sin((i * Math.PI) / 6) * w);
  g.drawImage(lit, 0, 0);
  // bring it down a half at a time, which keeps it crisp
  let c = big;
  for (let n = N / 2; n >= S * k; n /= 2) {
    const o = document.createElement('canvas');
    o.width = o.height = n;
    const og = o.getContext('2d');
    og.imageSmoothingQuality = 'high';
    og.drawImage(c, 0, 0, n, n);
    c = o;
  }
  return c;
}

export const CURSORS = Object.keys(KINDS);

try {
  const sets = ['image-set', '-webkit-image-set'].find((f) => CSS.supports('cursor', `${f}(url(a.png) 1x, url(b.png) 2x) 1 1, auto`));
  for (const kind of CURSORS) {
    const { hot, back } = KINDS[kind];
    const one = `url(${drawCursor(kind, 1).toDataURL('image/png')})`;
    const pic = sets ? `${sets}(${one} 1x, url(${drawCursor(kind, 2).toDataURL('image/png')}) 2x)` : one;
    document.documentElement.style.setProperty(`--cur-${kind}`, `${pic} ${hot[0]} ${hot[1]}, ${back}`);
  }
} catch (e) {
  console.warn('The pointers could not be drawn; the system ones are used.', e);
}
