// The interface made of real things: weathered boards, blocks of cut stone, and hemp rope to hang a sign by.
//
// Wood and stone come from the photo scans the 3D world already uses (public/textures): the scan's colour and
// its relief are laid over a shape built here, and the whole is lit from the upper left, pixel by pixel. The
// rope has no scan: its strands are modelled as a height field and lit the same way.
//
// For the whole interface (set once the scans have loaded; until then, and if they cannot be loaded, the
// textures ui-tex.js draws by hand stay):
//   --tex-wood, --wood-size        the face of a board, lit: a tile that repeats without a seam. Its grain is
//                                  kept weaker than the menu sign's (GRAIN), so lettering on it reads cleanly.
//   --tex-edge-t, --tex-edge-b     the long edges of a board: worn pale and lit along the top, in shade below
//   --tex-block, --tex-block-dark  the face of a cut stone, pale and slate
//
// For the hanging signs (the title menu, the victory banner), which are made to measure:
//   dressSign(el)     el is a .sign: draws its board (sawn ends, worn edges, a hole for each rope), cuts and
//                     gilds its <h1>, and turns every .btn-stone inside into a cut block with its label
//                     engraved. Redraws when the sign changes size or a label changes.
//   --tex-rope, --rope-h           a length of rope that repeats upwards (12px wide)
//   --tex-knot-l/-r, --knot-h      its lower end: hitched round itself above the board, then down into a hole
//
// The real text stays in the page (for readers and keyboards); it is only made see-through where it has been cut.

const BASE = import.meta.env.BASE_URL + 'textures/';
const K = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1))); // canvas pixels to one on the page
let F = K; // canvas pixels to one page pixel's worth of detail (grain, chamfers, pits): more than K on a sign drawn larger than life

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// a wandering line: n values between -amp and amp that change smoothly, about once every `period`
function wander(r, n, amp, period) {
  const v = Array.from({ length: Math.ceil(n / period) + 2 }, r), o = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const f = i / period, i0 = f | 0, t = f - i0;
    o[i] = (v[i0] + (v[i0 + 1] - v[i0]) * t * t * (3 - 2 * t) - 0.5) * 2 * amp;
  }
  return o;
}

// ---------------------------------------------------------------- relief ----

// A picture in the making: for every pixel its height (in pixels), how solid it is, its colour, the fine relief
// of its surface (the x and y of its normal) and how shiny it is.
export function layer(W, H) {
  const n = W * H;
  return { W, H, h: new Float32Array(n), a: new Float32Array(n), col: new Float32Array(n * 3), dn: new Float32Array(n * 2), gloss: new Float32Array(n) };
}

// Light it from the upper left and return the canvas. `wrap`: the picture is a tile, so a pixel on one edge has
// the pixels of the opposite edge for neighbours.
export function light(L, amb = 0.42, wrap = false) {
  const { W, H, h, a, col, dn, gloss } = L;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
  const lx = -0.46, ly = -0.6, lz = 0.655;
  const hl = Math.hypot(lx, ly, lz + 1), hx = lx / hl, hy = ly / hl, hz = (lz + 1) / hl; // half way between the light and the eye
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      const al = a[i];
      if (al <= 0) continue;
      const xr = x < W - 1 ? i + 1 : wrap ? i + 1 - W : i, xl = x > 0 ? i - 1 : wrap ? i - 1 + W : i;
      const yd = y < H - 1 ? i + W : wrap ? i + W - W * H : i, yu = y > 0 ? i - W : wrap ? i - W + W * H : i;
      const nx = -(h[xr] - h[xl]) * 0.5 + dn[2 * i], ny = -(h[yd] - h[yu]) * 0.5 + dn[2 * i + 1];
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const k = amb + ((1 - amb) * Math.max(0, (nx * lx + ny * ly + lz) * inv)) / lz;
      const s = gloss[i] > 0 ? Math.pow(Math.max(0, (nx * hx + ny * hy + hz) * inv), 26) * gloss[i] : 0;
      const j = i * 4, q = i * 3;
      d[j] = Math.min(255, (col[q] * k + s) * 255);
      d[j + 1] = Math.min(255, (col[q + 1] * k + s * 0.92) * 255);
      d[j + 2] = Math.min(255, (col[q + 2] * k + s * 0.7) * 255);
      d[j + 3] = al * 255;
    }
  }
  g.putImageData(im, 0, 0);
  return c;
}

// soften a map (two passes of a box, which is near enough a bell)
export function blur(src, W, H, r) {
  let a = src, b = new Float32Array(src.length);
  const pass = (from, to, n, m, stepN, stepM) => {
    for (let j = 0; j < m; j++) {
      let sum = 0;
      const at = (i) => from[j * stepM + Math.min(n - 1, Math.max(0, i)) * stepN];
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) { to[j * stepM + i * stepN] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
  };
  for (let k = 0; k < 2; k++) {
    pass(a, b, W, H, 1, W);
    const c = k ? a : new Float32Array(src.length);
    pass(b, c, H, W, W, 1);
    a = c;
  }
  return a;
}

// ----------------------------------------------------------------- scans ----

function load(name) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error(`could not load ${name}`));
    im.src = BASE + name;
  });
}

// a scan's colour and relief as plain numbers, with how light it is on average and how much that varies
async function scan(id) {
  const [diff, nor] = await Promise.all([load(`${id}_diff_1k.jpg`), load(`${id}_nor_gl_1k.jpg`)]);
  const N = 1024;
  const px = (im) => {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, N, N);
    return g.getImageData(0, 0, N, N).data;
  };
  const rgb = px(diff);
  let m = 0, v = 0, n = 0;
  for (let i = 0; i < rgb.length; i += 44) { const l = (rgb[i] * 0.3 + rgb[i + 1] * 0.59 + rgb[i + 2] * 0.11) / 255; m += l; v += l * l; n++; }
  m /= n;
  return { N, rgb, nor: px(nor), mean: m, sd: Math.sqrt(Math.max(1e-6, v / n - m * m)) };
}

let scans;
const getScans = () => (scans ||= Promise.all([scan('rough_wood'), scan('rock_boulder_dry')]));

// Lay a scan over the whole layer. `step` is scan pixels to one of ours; `turn` lays it on its side (for grain
// that should run across); `tone(t, r, g, b, col, q)` turns the scan's colour (t = how light, 0 to 1, about its
// own average) into the surface's.
function lay(L, s, { step, turn = false, ox = 0, oy = 0, relief = 1, tone }) {
  const { W, H } = L, N = s.N, M = N - 1;
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      const u = ((turn ? y : x) * step + ox) & M, v = ((turn ? x : y) * step + oy) & M, j = (v * N + u) * 4;
      const r = s.rgb[j] / 255, g = s.rgb[j + 1] / 255, b = s.rgb[j + 2] / 255;
      tone(clamp01(0.5 + (r * 0.3 + g * 0.59 + b * 0.11 - s.mean) / (s.sd * 5)), r, g, b, L.col, i * 3);
      const nx = (s.nor[j] / 127.5 - 1) * relief, ny = -(s.nor[j + 1] / 127.5 - 1) * relief;
      L.dn[2 * i] = turn ? ny : nx; L.dn[2 * i + 1] = turn ? nx : ny;
    }
  }
}

// ------------------------------------------------------------- lettering ----

// Where the lettering inside `el` falls: a map (0 to 1) the size of el, drawn with the same fonts at the places
// the page laid the words out. `pick(parent)` says which pieces of text to take. Null if there is none.
function lettering(el, pick) {
  const w = el.offsetWidth, h = el.offsetHeight, W = Math.round(w * K), H = Math.round(h * K);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(K, K);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  // the sign sways on its ropes (and drops in, and flies off): measure as if it hung still
  let inv = new DOMMatrix();
  try { inv = new DOMMatrix(getComputedStyle(el.closest('.hang') || el).transform).inverse(); } catch {}
  const box = el.getBoundingClientRect(), bx = box.left + box.width / 2, by = box.top + box.height / 2;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  let any = false;
  for (let n; (n = walk.nextNode()); ) {
    const txt = n.nodeValue, p = n.parentElement;
    if (!txt.trim() || !pick(p)) continue;
    const cs = getComputedStyle(p);
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ('letterSpacing' in g) g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    const spare = parseFloat(g.letterSpacing) || 0; // spacing follows the last letter too: it is not part of the word
    // the page may have broken the text over several lines: take it a line at a time (words whose boxes sit level)
    const lines = [];
    for (const m of txt.matchAll(/\S+/g)) {
      range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
      const r = range.getBoundingClientRect(), last = lines[lines.length - 1];
      if (!r.width) continue;
      if (last && Math.abs(r.top - last.top) < r.height / 2) last.end = m.index + m[0].length;
      else lines.push({ start: m.index, end: m.index + m[0].length, top: r.top });
    }
    for (const line of lines) {
      range.setStart(n, line.start); range.setEnd(n, line.end);
      const r = range.getBoundingClientRect();
      let s = txt.slice(line.start, line.end).replace(/\s+/g, ' ');
      if (cs.textTransform === 'uppercase') s = s.toUpperCase();
      const dx = r.left + r.width / 2 - bx, dy = r.top + r.height / 2 - by, m = g.measureText(s);
      g.fillText(s, w / 2 + inv.a * dx + inv.c * dy + spare / 2, h / 2 + inv.b * dx + inv.d * dy + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
      any = true;
    }
  }
  if (!any) return null;
  const d = g.getImageData(0, 0, W, H).data, T = new Float32Array(W * H);
  for (let i = 0; i < T.length; i++) T[i] = d[i * 4 + 3] / 255;
  return T;
}

// Cut lettering T into the layer, `depth` deep with sides `soft` wide, and `paint(col, q, t, i)` the floor of the cut. The side of the
// cut nearest the light throws its shadow on to that floor.
function engrave(L, T, depth, soft, paint) {
  const { W, H } = L, G = blur(T, W, H, Math.max(1, Math.round(soft * F)));
  const s = Math.max(1, Math.round(soft * 1.2 * F)), off = s + s * W;
  for (let i = 0; i < T.length; i++) {
    const g = G[i];
    if (g < 0.004) continue;
    L.h[i] -= depth * F * g;
    const t = T[i];
    if (t <= 0) continue;
    const q = i * 3;
    paint(L.col, q, t, i);
    const dark = 1 - 0.55 * t * Math.max(0, g - (i >= off ? G[i - off] : 0));
    L.col[q] *= dark; L.col[q + 1] *= dark; L.col[q + 2] *= dark;
  }
}

// ----------------------------------------------------------------- board ----

// The colour of the timber: dark and warm, nearly black in the checks, tawny on the ridges. `grain` is how far
// apart those two are let go (1 = as the scan has them), `shade` darkens the lot.
const timber = (grain, shade = 1) => (t, _r, _g, _b, col, q) => {
  const u = 0.5 + (t * t * (3 - 2 * t) - 0.5) * grain;
  col[q] = (0.105 + 0.4 * u) * shade; col[q + 1] = (0.055 + 0.255 * u) * shade; col[q + 2] = (0.028 + 0.13 * u) * shade;
};

// One weathered board w x h (page pixels): the grain runs along it, its ends are as the saw left them, its long
// edges are worn round and pale, and it has a hole drilled for each rope. `title` is lettering to cut and gild.
function board(wood, w, h, seed, holes, title) {
  const W = Math.round(w * K), H = Math.round(h * K), L = layer(W, H), r = rng(seed);
  lay(L, wood, {
    step: 1024 / (600 * F), turn: true, ox: r() * 1024, oy: r() * 1024, relief: 1.7,
    tone: timber(1),
  });
  // the outline: two sawn ends (a wavering cut with a tooth to it and a splinter gone here and there), two long edges
  const ends = [0, 1].map(() => {
    const e = wander(r, H, 1.1 * F, 7 * F);
    for (let y = 0; y < H; y++) e[y] += (r() - 0.5) * 0.5 * F;
    for (let k = 0; k < 4 + h / 60; k++) {
      const y0 = (r() * H) | 0, len = (1.5 + r() * 3.5) * F, deep = (0.8 + r() * 1.8) * F;
      for (let y = Math.max(0, y0 - len | 0); y < Math.min(H, y0 + len); y++) e[y] += deep * (1 - Math.abs(y - y0) / len);
    }
    return e;
  });
  const sides = [0, 1].map(() => wander(r, W, 0.55 * F, 70 * F));
  const grit = wander(r, W + H, 0.5, 2.5 * F);
  const C = 2.8 * F, PAD = 2.2 * F;
  const { h: hgt, a, col } = L;
  for (let y = 0, i = 0; y < H; y++) {
    const fall = 1.09 - 0.2 * (y / H); // light falls off down the board
    for (let x = 0; x < W; x++, i++) {
      const d = Math.min(x - PAD - ends[0][y], W - PAD - ends[1][y] - x, y - F - sides[0][x], H - F - sides[1][x] - y);
      if (d <= -0.5) continue;
      a[i] = clamp01(d + 0.5);
      const e = d < C ? Math.max(0, d) / C : 1;
      hgt[i] = C * 0.95 * (1 - (1 - e) * (1 - e));
      const q = i * 3;
      let k = fall * (0.9 + 0.1 * smooth(0, 16 * F, d)); // grime gathers towards the edges
      const worn = d < 2.4 * F ? (1 - d / (2.4 * F)) * (0.3 + 0.55 * (grit[x + y] + 0.5)) : 0; // bare wood along the arris
      col[q] = col[q] * k * (1 - worn) + 0.6 * worn; col[q + 1] = col[q + 1] * k * (1 - worn) + 0.43 * worn; col[q + 2] = col[q + 2] * k * (1 - worn) + 0.26 * worn;
    }
  }
  for (const [cx, cy] of holes) {
    const R = 5.3 * F, X = cx * K, Y = cy * K, far = R + 3 * F;
    for (let y = Math.max(0, (Y - far) | 0); y < Math.min(H, Y + far); y++) {
      for (let x = Math.max(0, (X - far) | 0); x < Math.min(W, X + far); x++) {
        const dist = Math.hypot(x - X, y - Y), t = smooth(R - 1.3 * F, R + 0.4 * F, dist), i = y * W + x, q = i * 3;
        hgt[i] -= (1 - t) * 3.2 * F;
        const lip = 0.25 * smooth(R + 2.2 * F, R + 0.5 * F, dist) * t, k = 0.07 + 0.93 * t; // dark inside, rubbed pale round the rim
        col[q] = col[q] * k * (1 - lip) + 0.58 * lip; col[q + 1] = col[q + 1] * k * (1 - lip) + 0.41 * lip; col[q + 2] = col[q + 2] * k * (1 - lip) + 0.25 * lip;
      }
    }
  }
  if (title) {
    engrave(L, title, 1.7, 0.7, (c, q, t, i) => { // gold leaf laid in the cut
      const v = 0.86 + 0.14 * (((i * 2654435761) >>> 0) / 4294967296);
      c[q] += (0.93 * v - c[q]) * t; c[q + 1] += (0.71 * v - c[q + 1]) * t; c[q + 2] += (0.27 * v - c[q + 2]) * t;
      L.gloss[i] = 0.55 * t;
    });
  }
  return light(L, 0.44);
}

// ----------------------------------------------------------------- stone ----

// the scan's own mottling, pulled most of the way to a warm grey; and the same rock as dark slate
const LIMESTONE = (t, R, G, B, col, q) => {
  const l = 0.47 + 0.38 * t, m = R * 0.3 + G * 0.59 + B * 0.11;
  col[q] = l * 1.01 + (R - m) * 0.55; col[q + 1] = l * 0.98 + (G - m) * 0.55; col[q + 2] = l * 0.9 + (B - m) * 0.55;
};
const SLATE = (t, R, G, B, col, q) => {
  const l = 0.2 + 0.2 * t, m = R * 0.3 + G * 0.59 + B * 0.11;
  col[q] = l * 0.95 + (R - m) * 0.25; col[q + 1] = l * 0.99 + (G - m) * 0.25; col[q + 2] = l * 1.07 + (B - m) * 0.25;
};

const hex = (s, back) => { const m = /^#?([0-9a-f]{6})$/i.exec((s || '').trim()); const v = m ? parseInt(m[1], 16) : back; return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };

// One block of cut limestone w x h: its face as the quarry left it (pitted, mottled), its arrises chamfered, a
// corner knocked off or an edge chipped here and there. `label` is lettering to cut into it, darkened with `ink`.
function stone(rock, w, h, seed, label, ink) {
  const W = Math.round(w * K), H = Math.round(h * K), L = layer(W, H), r = rng(seed);
  lay(L, rock, {
    step: 1024 / (330 * F), ox: r() * 1024, oy: r() * 1024, relief: 1.25,
    tone: LIMESTONE,
  });
  const edge = [wander(r, H, 0.6 * F, 10 * F), wander(r, H, 0.6 * F, 10 * F), wander(r, W, 0.6 * F, 16 * F), wander(r, W, 0.6 * F, 16 * F)];
  const corner = [0, 1, 2, 3].map(() => (r() < 0.75 ? (1.5 + r() * r() * 5.5) * F : 0)); // how much of each corner is gone
  const bites = [];
  for (let k = 0; k < 1 + ((w + h) / 140) * r(); k++) {
    const along = r(), rad = (1.3 + r() * 2.3) * F, sink = rad * (0.25 + r() * 0.4);
    const side = (r() * 4) | 0;
    bites.push(side < 2 ? [side ? W + sink - F : F - sink, along * H, rad] : [along * W, side === 2 ? F - sink : H + sink - F, rad]);
  }
  const C = 3.1 * F;
  const { h: hgt, a, col } = L;
  for (let y = 0, i = 0; y < H; y++) {
    const fall = 1.05 - 0.11 * (y / H);
    for (let x = 0; x < W; x++, i++) {
      const dl = x - F - edge[0][y], dr = W - F - edge[1][y] - x, dt = y - F - edge[2][x], db = H - F - edge[3][x] - y;
      let d = Math.min(dl, dr, dt, db);
      if (corner[0]) d = Math.min(d, (dl + dt - corner[0]) * 0.707);
      if (corner[1]) d = Math.min(d, (dr + dt - corner[1]) * 0.707);
      if (corner[2]) d = Math.min(d, (dl + db - corner[2]) * 0.707);
      if (corner[3]) d = Math.min(d, (dr + db - corner[3]) * 0.707);
      for (const b of bites) { const bd = Math.hypot(x - b[0], y - b[1]) - b[2]; if (bd < d) d = bd; }
      if (d <= -0.5) continue;
      a[i] = clamp01(d + 0.5);
      const e = d < C ? Math.max(0, d) / C : 1;
      hgt[i] = C * 0.82 * e * (1.18 - 0.18 * e);
      const q = i * 3, k = fall * (1 + 0.07 * (1 - e)); // a fresh cut is paler than a weathered face
      col[q] *= k; col[q + 1] *= k; col[q + 2] *= k;
    }
  }
  // pits: small holes that hold the dirt
  for (let n = w * h * 0.008; n > 0; n--) {
    const X = r() * W, Y = r() * H, rad = (0.4 + r() * r() * 1.1) * F, deep = (0.3 + r() * 0.7) * F, far = Math.ceil(rad * 2.2);
    for (let y = Math.max(0, (Y - far) | 0); y < Math.min(H, Y + far); y++) {
      for (let x = Math.max(0, (X - far) | 0); x < Math.min(W, X + far); x++) {
        const g = Math.exp(-((x - X) ** 2 + (y - Y) ** 2) / (rad * rad)), i = y * W + x, q = i * 3, k = 1 - 0.34 * g;
        hgt[i] -= deep * g; col[q] *= k; col[q + 1] *= k; col[q + 2] *= k;
      }
    }
  }
  if (label) {
    engrave(L, label, 0.9, 0.4, (c, q, t) => { // the cut is blacked in, as inscriptions are
      const p = 0.9 * t, g = 0.75 + 0.5 * (c[q] + c[q + 1] + c[q + 2]) / 3;
      c[q] += (ink[0] * g - c[q]) * p; c[q + 1] += (ink[1] * g - c[q + 1]) * p; c[q + 2] += (ink[2] * g - c[q + 2]) * p;
    });
  }
  return light(L, 0.46);
}

// ------------------------------------------------------------------ rope ----

export const ROPE_SCALE = 1.25; // the menu's sign and its ropes are a quarter larger than life (campaign.css sizes them to match)
const RK = K * ROPE_SCALE;
const RADIUS = 5.2 * RK;                  // of the rope
const PITCH = Math.round(7.4 * RK);       // from one strand to the next, along it
const FIBRE = Array.from({ length: 97 }, rng(77));

// Three-strand hemp rope along straight runs. A run is { a: [x, y], b: [x, y], z (how far it stands off the
// picture), phase (where along its twist it starts), dive (true: its far end goes down into a hole),
// fray (true: its far end is cut and unlaid) }. Runs may cross: the higher one shows.
function rope(W, H, runs) {
  const L = layer(W, H), top = new Float32Array(W * H).fill(-1e9);
  for (const run of runs) {
    const [ax, ay] = run.a, [bx, by] = run.b, len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
    const R = run.r || RADIUS, z0 = run.z || 0, far = R + 2;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - far)), x1 = Math.min(W, Math.ceil(Math.max(ax, bx) + far));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - far)), y1 = Math.min(H, Math.ceil(Math.max(ay, by) + far));
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const px = x - ax, py = y - ay, t = px * ux + py * uy;
        if (t < -R || t > len + R) continue;
        const side = px * uy - py * ux; // across the rope, to its right as it runs
        const over = t < 0 ? -t : t > len ? t - len : 0; // past an end: the end is rounded off
        const u = Math.sqrt(side * side + over * over) / R * Math.sign(side || 1);
        if (Math.abs(u) >= 1.06) continue;
        const uc = Math.max(-1, Math.min(1, u)), turn = (Math.asin(uc) * 3) / (Math.PI * 2) + (t + (run.phase || 0)) / PITCH;
        const s = turn - Math.floor(turn), m = 2 * s - 1, strand = Math.sqrt(Math.max(0, 1 - m * m)); // across one strand: 1 on its crown, 0 in the groove
        let al = clamp01((R * (0.9 + 0.1 * strand) - Math.abs(u) * R) + 0.5);
        if (run.fray && t > len - 4 * RK) { // the cut end: the yarns stand apart
          const yarn = FIBRE[(((u + 1.1) * 4.2) | 0) % 97];
          al *= t - (len - 4 * RK) < yarn * 5.5 * RK ? 1 : 0;
        }
        if (al <= 0) continue;
        const i = y * W + x, z = z0 + R * Math.sqrt(1 - uc * uc) * (0.7 + 0.3 * strand);
        if (z < top[i] && L.a[i] >= 1) continue;
        top[i] = z;
        L.h[i] = z; L.a[i] = Math.max(L.a[i], al);
        const which = ((Math.floor(turn) % 3) + 3) % 3;
        const yarn = FIBRE[(which * 31 + (((m + 1) * 3.6) | 0) * 7 + ((t / (3 * RK)) | 0)) % 97], fine = FIBRE[(x * 13 + y * 29) % 97];
        const pale = 0.22 + 0.34 * strand + 0.3 * yarn + 0.14 * fine;
        let k = (0.5 + 0.5 * Math.pow(strand, 0.4)) * (0.72 + 0.28 * Math.sqrt(1 - uc * uc)); // dark in the grooves and round the back
        if (run.dive) k *= 1 - 0.85 * smooth(len - 5 * RK, len + 0.5 * RK, t);
        const q = i * 3;
        L.col[q] = (0.4 + 0.46 * pale) * k; L.col[q + 1] = (0.28 + 0.42 * pale) * k; L.col[q + 2] = (0.13 + 0.31 * pale) * k;
      }
    }
  }
  return L;
}

// a length that repeats up and down without a seam, and the two lower ends (mirror images of one another)
function ropes() {
  const W = Math.round(12 * RK), H = 3 * PITCH, M = 6; // drawn a little long and trimmed, so the light has neighbours at the joins
  const crop = (c, y, h) => { const o = document.createElement('canvas'); o.width = c.width; o.height = h; o.getContext('2d').drawImage(c, 0, -y); return o; };
  const tile = crop(light(rope(W, H + 2 * M, [{ a: [W / 2, -30], b: [W / 2, H + 30], phase: -30 - M - H }]), 0.4), M, H);

  const KW = Math.round(34 * RK), KH = 2 * H; // the lower end. The board's top edge is 16 page pixels above its foot; the hole 5.
  const knot = (side) => {
    const cx = KW / 2, edge = KH - 16 * RK, hole = KH - 5 * RK;
    const down = (run) => ({ ...run, a: [run.a[0], run.a[1] + M], b: [run.b[0], run.b[1] + M] }); // the trim is all at the top
    const L = rope(KW, KH + M, [
      { a: [cx + side * 2 * RK, edge - 9 * RK], b: [cx + side * 11 * RK, edge - 27 * RK], z: -RADIUS * 0.4, r: RADIUS * 0.88, phase: 3, fray: true }, // the loose end
      { a: [cx, -30 - M], b: [cx, hole], phase: -30 - M - KH, dive: true },
      { a: [cx - 5.4 * RK, edge - 6.4 * RK + side * 1.3 * RK], b: [cx + 5.4 * RK, edge - 6.4 * RK - side * 1.3 * RK], z: RADIUS * 0.95, r: RADIUS * 0.94, phase: 2 * RK },   // two turns
      { a: [cx - 5.4 * RK, edge - 15 * RK + side * 1.3 * RK], b: [cx + 5.4 * RK, edge - 15 * RK - side * 1.3 * RK], z: RADIUS * 0.95, r: RADIUS * 0.94, phase: 9 * RK },  // round itself
    ].map(down));
    const c = crop(light(L, 0.4), M, KH), g = c.getContext('2d'), im = g.getImageData(0, 0, KW, KH), d = im.data;
    // the shadow the rope throws on the board, below and to the right of it
    const cover = new Float32Array(KW * KH);
    for (let i = 0; i < cover.length; i++) cover[i] = d[i * 4 + 3] / 255;
    const soft = blur(cover, KW, KH, RK), off = Math.round(1.6 * RK) + Math.round(2.2 * RK) * KW;
    for (let y = Math.round(edge); y < KH; y++) {
      for (let x = 0; x < KW; x++) {
        const i = y * KW + x, j = i * 4, al = d[j + 3] / 255, sh = 0.55 * (i >= off ? soft[i - off] : 0) * smooth(edge, edge + 2.5 * RK, y);
        const out = al + (1 - al) * sh;
        if (out <= 0) continue;
        d[j] = (d[j] * al) / out; d[j + 1] = (d[j + 1] * al) / out; d[j + 2] = (d[j + 2] * al) / out; d[j + 3] = out * 255;
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  };
  const root = document.documentElement.style, url = (c) => `url(${c.toDataURL('image/png')})`;
  root.setProperty('--tex-rope', url(tile)); root.setProperty('--rope-h', `${H / K}px`);
  root.setProperty('--tex-knot-l', url(knot(-1))); root.setProperty('--tex-knot-r', url(knot(1))); root.setProperty('--knot-h', `${KH / K}px`);
}

try { ropes(); } catch (e) { console.warn('The ropes could not be drawn; the plain ones are used.', e); }

// ------------------------------------------------ the rest of the interface ----

const GRAIN = 0.5; // how strongly the grain shows on the interface's boards, against the menu sign's 1
const TK = 2;      // the tiles are drawn at two canvas pixels to one on the page, whatever the screen

// the face of a board, as a tile 512 x 512 on the page (one whole scan, so it meets itself on every side)
function woodTile(wood) {
  const L = layer(512 * TK, 512 * TK);
  lay(L, wood, { step: 1024 / (512 * TK), turn: true, relief: 1.7 * (0.35 + 0.65 * GRAIN), tone: timber(GRAIN, 0.9) });
  L.a.fill(1);
  return light(L, 0.44, true);
}

// the face of a stone, 240 x 240 on the page
function stoneTile(rock, tone) {
  const L = layer(240 * TK, 240 * TK);
  lay(L, rock, { step: 1024 / (240 * TK), relief: 0.9, tone });
  L.a.fill(1);
  return light(L, 0.46, true);
}

// The long edges of a board, as strips 512 x 5 that lie over its face: the arris rubbed down to bare wood, the
// upper one catching the light, the lower one in its own shade.
function edgeStrips() {
  const W = 512 * TK, H = 5 * TK, r = rng(5), grit = wander(r, W, 0.5, 3 * TK);
  return [false, true].map((low) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    for (let y = 0, j = 0; y < H; y++) {
      const dist = (low ? H - 1 - y : y) + 0.5, e = clamp01(dist / (2.8 * TK));
      for (let x = 0; x < W; x++, j += 4) {
        const worn = dist < 2.4 * TK ? (1 - dist / (2.4 * TK)) * (0.25 + 0.5 * (grit[x] + 0.5)) : 0;
        if (low) { // bare wood in shade, over the shadow of the edge turning under
          const sh = 0.6 * (1 - e) * (1 - e), w = worn * 0.6, al = w + (1 - w) * sh;
          d[j] = (92 * w) / al; d[j + 1] = (64 * w) / al; d[j + 2] = (38 * w) / al; d[j + 3] = al * 255;
        } else {
          const lit = 0.2 * (1 - e) * (1 - e), al = Math.min(0.9, worn + lit);
          d[j] = 196; d[j + 1] = 146; d[j + 2] = 92; d[j + 3] = al * 255;
        }
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  });
}

// a finished canvas as a picture the browser already has ready to show
const picture = (c) => new Promise((res) => c.toBlob((b) => {
  if (!b) return res(null);
  const url = URL.createObjectURL(b), im = new Image(), ok = () => res(`url(${url})`);
  im.src = url;
  im.decode().then(ok, ok);
}));

// Settles once the interface has its lit wood and stone (or has had to keep what ui-tex.js drew).
export const artReady = getScans().then(async ([wood, rock]) => {
  const [top, bottom] = edgeStrips();
  const names = ['--tex-wood', '--tex-edge-t', '--tex-edge-b', '--tex-block', '--tex-block-dark'];
  const urls = await Promise.all([woodTile(wood), top, bottom, stoneTile(rock, LIMESTONE), stoneTile(rock, SLATE)].map(picture));
  const root = document.documentElement.style;
  names.forEach((n, i) => { if (urls[i]) root.setProperty(n, urls[i]); }); // all at once, so the page changes once
  if (urls[0]) root.setProperty('--wood-size', '512px 512px');
}).catch((e) => console.warn('The interface keeps its drawn wood and stone:', e.message));

// ------------------------------------------------------------------ dress ----

// Hand a finished canvas to an element as its background, once the browser has it ready to show (the plain look
// stays until then, so nothing blinks). Settles when it is showing.
function put(el, canvas, cls) {
  return new Promise((done) => canvas.toBlob((blob) => {
    if (!blob) return done();
    const url = URL.createObjectURL(blob), im = new Image();
    const show = () => {
      done();
      if (!el.isConnected) return URL.revokeObjectURL(url);
      const old = el._art;
      el._art = url;
      el.style.backgroundImage = `url(${url})`;
      el.classList.add(...cls);
      if (old) setTimeout(() => URL.revokeObjectURL(old), 2000);
    };
    im.src = url;
    im.decode().then(show, show);
  }));
}

// Dress a sign and the stone buttons on it. `ropeAt` is how far in from each end its ropes hang (page pixels),
// if it has ropes: the board gets a hole for each. `scale` is how much larger than life the sign is laid out: its
// grain, chamfers and holes are drawn that much larger too. Returns a promise that settles when the sign is first dressed
// (at once, if it is not on show).
export function dressSign(sign, { ropeAt = 0, seed = 7, scale = 1 } = {}) {
  let job = 0, timer = 0;
  const seen = new Map(); // what each piece was last drawn as, so it is only redrawn when that changes
  const fresh = (el, key) => (seen.get(el) === key ? false : (seen.set(el, key), true));

  async function draw() {
    const mine = ++job;
    let wood, rock;
    try { [wood, rock] = await getScans(); await document.fonts?.ready; } catch (e) { return console.warn('The signs keep their plain look:', e.message); }
    const w = sign.offsetWidth, h = sign.offsetHeight;
    if (mine !== job || !sign.isConnected || !w || !h) return;
    const jobs = [];
    F = K * scale; // (everything from here to the end of the drawing is done in one go)
    // Only text headings are cut into the wood. The campaign logo is already gilded.
    const title = sign.querySelector('h1')?.textContent.trim();
    if (fresh(sign, `${w}x${h}|${title}`)) {
      const cut = title && lettering(sign, (p) => !!p.closest('h1'));
      jobs.push(put(sign, board(wood, w, h, seed, ropeAt ? [[ropeAt, 11 * scale], [w - ropeAt, 11 * scale]] : [], cut), cut ? ['real', 'cut'] : ['real']));
    }
    [...sign.querySelectorAll('.btn-stone')].forEach((b, n) => {
      const bw = b.offsetWidth, bh = b.offsetHeight, ink = getComputedStyle(b).getPropertyValue('--ink');
      if (!bw || !bh || !fresh(b, `${bw}x${bh}|${b.textContent}|${ink}`)) return;
      const label = lettering(b, (p) => !p.closest('em, small')); // those two are painted on, not cut
      jobs.push(put(b, stone(rock, bw, bh, seed * 101 + n * 17, label, hex(ink, 0x2b2620)), ['real']));
    });
    F = K;
    await Promise.all(jobs);
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(draw, 60); };
  new ResizeObserver(soon).observe(sign);
  new MutationObserver(soon).observe(sign, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  return draw();
}
