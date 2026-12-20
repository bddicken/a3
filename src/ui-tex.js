// What the UI is made of: dark timber boards and castle stonework, drawn here on canvases when the page
// opens and handed to the stylesheets as CSS variables (nothing is downloaded).
//
//   --tex-wood          the face of one big dark board: faint grain, no joints (tile 512 x 256, seamless)
//   --mask-end-l/-r     the sawn end of a board, as a mask for the left / right edge of an element
//   --tex-end-l/-r      the shading of that sawn end (both kinds of end strip are 26 x 256 and repeat downwards)
//   --tex-masonry, --tex-masonry-dark   a coursed castle wall, 28px courses (tile 336 x 168): limestone, slate
//   --tex-block, --tex-block-dark       the face of one cut stone, no joints (tile 240 x 240, seamless)
//
// The grain and the tooling are kept faint, so lettering on top reads cleanly. Every wooden part of the
// interface is ONE board: no joints or seams across it, only its sawn ends.
// All are drawn at twice the size they are shown, so they stay sharp on a dense screen.

import './cursors.js'; // the mouse pointers are drawn the same way, in their own file
import './ui-relief.js'; // once the photo scans have loaded, the wood and stone drawn here give way to lit, real ones

const K = 2; // drawn at this many canvas pixels to one on the page

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hsl = (h, s, l, a = 1) => `hsla(${h.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%, ${a})`;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w * K; c.height = h * K;
  const g = c.getContext('2d');
  g.scale(K, K);
  return [c, g];
}

// fine tooth over the whole picture: every pixel a touch lighter or darker
function tooth(c, amount, r) {
  const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(im, 0, 0);
}

// ----------------------------------------------------------------- timber ----

// One board from x0 to x1, its top edge at y: its own shade, grain that runs its length and bends
// round the odd knot, a lit top edge and a shadowed bottom one.
function board(g, r, x0, x1, y, h, W, tone) {
  const hue = tone.h + (r() - 0.5) * 5, sat = tone.s + (r() - 0.5) * 8, lit = tone.l + (r() - 0.5) * tone.vary;
  g.save();
  g.beginPath(); g.rect(x0, y, x1 - x0, h); g.clip();
  const body = g.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, hsl(hue, sat, lit + 2.5)); body.addColorStop(0.5, hsl(hue, sat, lit)); body.addColorStop(1, hsl(hue, sat + 2, lit - 3.5));
  g.fillStyle = body; g.fillRect(x0, y, x1 - x0, h);

  // knots: where a branch grew; the grain parts round them
  const knots = [];
  if (x1 - x0 > 160 && r() < 0.3) knots.push({ x: x0 + 40 + r() * (x1 - x0 - 80), y: y + h * (0.3 + r() * 0.4), rx: 4 + r() * 4, ry: 2.4 + r() * 2 });
  const ph = r() * 6.28, f1 = 1 + ((r() * 3) | 0), f2 = 3 + ((r() * 4) | 0), sway = 0.6 + r() * 1.2;
  const lines = Math.round(h * 1.5);
  for (let i = 0; i < lines; i++) {
    const y0 = y + (i + r()) * (h / lines), dark = r() < 0.62, a = 0.03 + r() * r() * 0.1;
    g.strokeStyle = dark ? hsl(hue - 4, sat + 6, lit - tone.grain, a) : hsl(hue + 4, sat - 6, lit + tone.grain * 0.8, a * 0.8);
    g.lineWidth = 0.4 + r() * 0.9;
    g.beginPath();
    for (let x = x0 - 2; x <= x1 + 2; x += 4) {
      const u = (x / W) * 6.2832;
      let yy = y0 + Math.sin(u * f1 + ph) * sway + Math.sin(u * f2 + ph * 2 + i * 0.07) * sway * 0.4;
      for (const k of knots) {
        const dx = (x - k.x) / (k.rx * 3.2), dy = yy - k.y, push = Math.exp(-dx * dx) * k.ry * 2.2;
        yy += (dy >= 0 ? 1 : -1) * push * Math.exp(-Math.abs(dy) / (k.ry * 3.5));
      }
      if (x === x0 - 2) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
  }
  for (const k of knots) {
    for (let j = 4; j >= 0; j--) {
      g.fillStyle = hsl(hue - 6, sat + 8, lit - tone.grain * (0.5 + (4 - j) * 0.3), 0.3);
      g.beginPath(); g.ellipse(k.x, k.y, k.rx * (0.25 + j * 0.19), k.ry * (0.25 + j * 0.19), 0, 0, 6.2832); g.fill();
    }
    g.fillStyle = hsl(hue - 8, sat, Math.max(6, lit - tone.grain * 2.2), 0.6);
    g.beginPath(); g.ellipse(k.x, k.y, k.rx * 0.3, k.ry * 0.3, 0, 0, 6.2832); g.fill();
  }
  // pores and the odd dent
  for (let i = 0; i < (x1 - x0) * h * 0.012; i++) {
    g.fillStyle = hsl(hue - 4, sat, lit - tone.grain * 1.2, 0.06 + r() * 0.1);
    g.fillRect(x0 + r() * (x1 - x0), y + r() * h, 2 + r() * 7, 0.5);
  }
  // the board's own edges: lit along the top, in shadow along the bottom, worn pale at the arris
  g.fillStyle = hsl(hue + 4, sat - 8, Math.min(96, lit + tone.edge), 0.75); g.fillRect(x0, y, x1 - x0, 1);
  g.fillStyle = hsl(hue + 4, sat - 8, Math.min(96, lit + tone.edge), 0.3); g.fillRect(x0, y + 1, x1 - x0, 1);
  const sh = g.createLinearGradient(0, y + h - 5, 0, y + h);
  sh.addColorStop(0, 'rgba(20, 8, 0, 0)'); sh.addColorStop(1, `rgba(20, 8, 0, ${tone.shade})`);
  g.fillStyle = sh; g.fillRect(x0, y + h - 5, x1 - x0, 5);
  g.restore();
}

function nail(g, x, y, s = 1) {
  g.fillStyle = 'rgba(20, 8, 0, 0.45)'; g.beginPath(); g.arc(x + 0.5 * s, y + 0.8 * s, 2.5 * s, 0, 6.2832); g.fill(); // its shadow, and the bruise in the wood
  const m = g.createRadialGradient(x - 0.7 * s, y - 0.8 * s, 0.2, x, y, 2.3 * s);
  m.addColorStop(0, '#c9ced3'); m.addColorStop(0.45, '#6d7378'); m.addColorStop(1, '#25282b');
  g.fillStyle = m; g.beginPath(); g.arc(x, y, 2.1 * s, 0, 6.2832); g.fill();
}

const WALNUT = { h: 24, s: 42, l: 21.5, vary: 3.5, grain: 7.5, edge: 13, shade: 0.5 };
const ENDW = 26; // width of an end strip

// Smooth noise that repeats every (px, py) cells, for figure that wanders instead of running in ruled lines.
function noise2(r, px, py) {
  const v = Array.from({ length: px * py }, () => r());
  const at = (x, y) => v[(((y % py) + py) % py) * px + (((x % px) + px) % px)];
  return (x, y) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

// The face of one big board. The grain wanders: it runs the length of the board but swells, pinches and
// swirls round knots, fades in and out, and is broken by flecks and patches of lighter and darker wood.
// It repeats without a seam in both directions, so a board can be any size.
function surface(tone, seed) {
  const W = 512, H = 256, [c, g] = canvas(W, H), r = rng(seed);
  const hue = tone.h, sat = tone.s, lit = tone.l;
  g.fillStyle = hsl(hue, sat, lit); g.fillRect(0, 0, W, H);
  const wrap = (x, y, rad, draw) => { for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) if (x + ox > -rad && x + ox < W + rad && y + oy > -rad && y + oy < H + rad) draw(x + ox, y + oy); };
  // patches of slightly lighter and darker wood, of no particular shape
  for (let i = 0; i < 46; i++) {
    const rx = 30 + r() * 90, ry = 10 + r() * 30, a = 0.04 + r() * 0.07, col = r() < 0.55 ? `rgba(6, 2, 0, ${a})` : `rgba(255, 206, 140, ${a * 0.6})`;
    wrap(r() * W, r() * H, rx, (x, y) => {
      g.save(); g.translate(x, y); g.scale(1, ry / rx);
      const b = g.createRadialGradient(0, 0, 0, 0, 0, rx); b.addColorStop(0, col); b.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = b; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
    });
  }
  const bend = noise2(r, 4, 3), wave = noise2(r, 9, 6), show = noise2(r, 7, 9);
  const knots = [];
  for (let i = 0; i < 5; i++) knots.push({ x: r() * W, y: r() * H, rx: 3 + r() * 5, ry: 1.8 + r() * 2.6, soft: i > 1 });
  const flow = (x, y) => {
    let yy = y + (bend(x / W * 4, y / H * 3) - 0.5) * 26 + (wave(x / W * 9, y / H * 6) - 0.5) * 7;
    for (const k of knots) for (const oy of [-H, 0, H]) for (const ox of [-W, 0, W]) {
      const dx = (x - k.x - ox) / (k.rx * 3.4), dy = yy - k.y - oy;
      if (Math.abs(dx) > 2.6 || Math.abs(dy) > 40) continue;
      yy += (dy >= 0 ? 1 : -1) * Math.exp(-dx * dx) * k.ry * 2.4 * Math.exp(-Math.abs(dy) / (k.ry * 3.6));
    }
    return yy;
  };
  const lines = Math.round(H * 1.15);
  for (let i = 0; i < lines; i++) {
    const y0 = (i + r()) * (H / lines), dark = r() < 0.6, a = 0.035 + r() * r() * 0.12, wd = 0.4 + r() * 1.0, STEP = 8;
    const col = dark ? [hue - 4, sat + 6, lit - tone.grain] : [hue + 4, sat - 6, lit + tone.grain * 0.8];
    g.lineWidth = wd;
    for (const oy of [-H, 0, H]) {
      if (y0 + oy < -24 || y0 + oy > H + 24) continue;
      let px = 0, py = flow(0, y0) + oy;
      for (let x = STEP; x <= W; x += STEP) {
        const yy = flow(x, y0) + oy, n = show(x / W * 7, y0 / H * 9);
        const k = Math.max(0, n * 2.4 - 0.55); // the line comes and goes along its length
        if (k > 0.02) { g.strokeStyle = hsl(col[0], col[1], col[2], Math.min(0.3, a * k)); g.beginPath(); g.moveTo(px, py); g.lineTo(x, yy); g.stroke(); }
        px = x; py = yy;
      }
    }
  }
  for (const k of knots) wrap(k.x, k.y, 12, (x, y) => {
    for (let j = 4; j >= 0; j--) {
      g.fillStyle = hsl(hue - 6, sat + 8, lit - tone.grain * (0.5 + (4 - j) * 0.3), k.soft ? 0.16 : 0.3);
      g.beginPath(); g.ellipse(x, y, k.rx * (0.25 + j * 0.19), k.ry * (0.25 + j * 0.19), 0, 0, 6.2832); g.fill();
    }
    if (!k.soft) { g.fillStyle = hsl(hue - 8, sat, Math.max(5, lit - tone.grain * 2.2), 0.6); g.beginPath(); g.ellipse(x, y, k.rx * 0.3, k.ry * 0.3, 0, 0, 6.2832); g.fill(); }
  });
  // flecks across the grain, pores along it, and a few fine checks
  for (let i = 0; i < 700; i++) {
    const x = r() * W, y = r() * H, len = 1.5 + r() * 5, lean = (r() - 0.5) * 0.9, dark = r() < 0.6;
    g.strokeStyle = dark ? hsl(hue - 4, sat, lit - tone.grain * 1.3, 0.08 + r() * 0.12) : hsl(hue + 6, sat - 8, lit + tone.grain * 1.3, 0.06 + r() * 0.1);
    g.lineWidth = 0.4 + r() * 0.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + len * lean); g.stroke();
  }
  for (let i = 0; i < 900; i++) { g.fillStyle = hsl(hue - 4, sat, lit - tone.grain * 1.2, 0.05 + r() * 0.1); g.beginPath(); g.arc(r() * W, r() * H, 0.3 + r() * 0.6, 0, 6.2832); g.fill(); }
  tooth(c, 6, r);
  return c;
}

// The end of that board as the saw left it: one cut, not quite straight, with a tooth to it and a splinter
// gone here and there. Returns the mask (where there is wood) and the shading that goes with it (raw pale
// wood right at the cut, then a little shadow). Repeats downwards without a seam.
function sawn(seed, right) {
  const H = 256, r = rng(seed), [mask, m] = canvas(ENDW, H), [shade, s] = canvas(ENDW, H);
  const ph = r() * 6.28, ph2 = r() * 6.28, splinters = [];
  for (let i = 0; i < 7; i++) splinters.push({ y: r() * H, d: 1 + r() * 1.8, h: 1.2 + r() * 2.5 });
  for (let y = 0; y < H; y += 0.5) {
    const u = (y / H) * 6.2832;
    let x = 2.2 + Math.sin(u * 2 + ph) * 0.9 + Math.sin(u * 7 + ph2) * 0.45 + Math.sin(u * 37 + ph) * 0.3 + (r() - 0.5) * 0.45;
    for (const k of splinters) { const d = Math.min(Math.abs(y - k.y), H - Math.abs(y - k.y)); if (d < k.h) x += k.d * (1 - d / k.h); }
    m.fillStyle = '#000'; m.fillRect(right ? 0 : x, y, ENDW - x, 0.5);
    const at = (d) => (right ? ENDW - x - d - 1 : x + d);
    s.fillStyle = 'rgba(226, 178, 120, 0.5)'; s.fillRect(at(0), y, 1, 0.5);
    s.fillStyle = 'rgba(8, 3, 0, 0.42)'; s.fillRect(at(1), y, 1, 0.5);
    s.fillStyle = 'rgba(8, 3, 0, 0.24)'; s.fillRect(at(2), y, 1, 0.5);
    s.fillStyle = 'rgba(8, 3, 0, 0.11)'; s.fillRect(right ? ENDW - x - 6 : x + 3, y, 3, 0.5);
  }
  return [mask, shade];
}

// ------------------------------------------------------------------ stone ----

const LIME = { h: 40, s: 14, l: 74, vary: 9, mortar: '#5d564a', lit: 0.62, shade: 0.38 };
const SLATE = { h: 214, s: 8, l: 38, vary: 5, mortar: '#191a1c', lit: 0.3, shade: 0.5 };

// One cut block: its own grey, a face dressed with the chisel, pits, lit top-left and shadowed bottom-right.
function block(g, r, x, y, w, h, tone, chip = true) {
  const hue = tone.h + (r() - 0.5) * 16, sat = tone.s + (r() - 0.5) * 8, lit = tone.l + (r() - 0.5) * tone.vary;
  g.save();
  g.beginPath();
  const cr = 1.6 + r() * 1.6;
  g.roundRect(x, y, w, h, cr);
  g.clip();
  const body = g.createLinearGradient(x, y, x + w * 0.3, y + h);
  body.addColorStop(0, hsl(hue, sat, lit + 3)); body.addColorStop(1, hsl(hue, sat, lit - 4));
  g.fillStyle = body; g.fillRect(x, y, w, h);
  // blotches of slightly different stone
  for (let i = 0; i < 5; i++) {
    const bx = x + r() * w, by = y + r() * h, br = 6 + r() * 16;
    const b = g.createRadialGradient(bx, by, 0, bx, by, br);
    b.addColorStop(0, hsl(hue + (r() - 0.5) * 20, sat + 4, lit + (r() - 0.5) * 10, 0.3)); b.addColorStop(1, hsl(hue, sat, lit, 0));
    g.fillStyle = b; g.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  // chisel marks: short strokes, all leaning the same way on one block
  const lean = (r() - 0.5) * 1.2;
  for (let i = 0; i < w * h * 0.05; i++) {
    const cx = x + r() * w, cy = y + r() * h, len = 1.5 + r() * 3.5, dark = r() < 0.55;
    g.strokeStyle = dark ? hsl(hue, sat, lit - 18, 0.05 + r() * 0.08) : hsl(hue, sat, Math.min(98, lit + 14), 0.06 + r() * 0.1);
    g.lineWidth = 0.5 + r() * 0.5;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + len, cy + len * lean); g.stroke();
  }
  // pits
  for (let i = 0; i < w * h * 0.006; i++) {
    const px = x + r() * w, py = y + r() * h, pr = 0.4 + r() * 0.9;
    g.fillStyle = hsl(hue, sat, lit - 26, 0.22); g.beginPath(); g.arc(px, py, pr, 0, 6.2832); g.fill();
    g.fillStyle = hsl(hue, sat, Math.min(98, lit + 16), 0.3); g.beginPath(); g.arc(px + pr * 0.5, py + pr * 0.6, pr * 0.7, 0, 6.2832); g.fill();
  }
  // now and then a hairline crack
  if (r() < 0.12) {
    g.strokeStyle = hsl(hue, sat, lit - 30, 0.3); g.lineWidth = 0.6;
    g.beginPath();
    let px = x + r() * w, py = y;
    g.moveTo(px, py);
    while (py < y + h) { px += (r() - 0.5) * 5; py += 2 + r() * 4; g.lineTo(px, py); }
    g.stroke();
  }
  // dressed margin: the arrises catch the light on top and left, and fall into shadow below and right
  g.lineWidth = 1.2;
  g.strokeStyle = `rgba(255, 252, 240, ${tone.lit})`; g.beginPath(); g.moveTo(x + 0.6, y + h); g.lineTo(x + 0.6, y + 0.6); g.lineTo(x + w, y + 0.6); g.stroke();
  g.strokeStyle = `rgba(16, 12, 6, ${tone.shade})`; g.beginPath(); g.moveTo(x + w - 0.6, y); g.lineTo(x + w - 0.6, y + h - 0.6); g.lineTo(x, y + h - 0.6); g.stroke();
  g.strokeStyle = `rgba(16, 12, 6, ${tone.shade * 0.4})`; g.beginPath(); g.moveTo(x + w - 1.8, y + 2); g.lineTo(x + w - 1.8, y + h - 1.8); g.lineTo(x + 2, y + h - 1.8); g.stroke();
  g.restore();
  // a corner knocked off, down to the mortar
  if (chip && r() < 0.3) {
    const s = 2.5 + r() * 3.5, right = r() < 0.5, low = r() < 0.5, cx = right ? x + w : x, cy = low ? y + h : y;
    g.fillStyle = tone.mortar;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + (right ? -s : s), cy); g.lineTo(cx, cy + (low ? -s : s)); g.closePath(); g.fill();
  }
}

// A wall in courses: blocks of uneven length, each course breaking joint with the one below.
function masonry(tone, seed) {
  const W = 336, CH = 28, ROWS = 6, H = CH * ROWS, M = 1.6, [c, g] = canvas(W, H), r = rng(seed);
  g.fillStyle = tone.mortar; g.fillRect(0, 0, W, H);
  // the mortar is gritty and sits back in shadow
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0, 0, 0, 0.22)' : 'rgba(255, 245, 220, 0.14)'; g.fillRect(r() * W, r() * H, 1, 1); }
  for (let row = 0; row < ROWS; row++) {
    const y = row * CH;
    const widths = [];
    let left = W;
    while (left > 0) { const w = Math.min(left, 48 + r() * 40); widths.push(left - w < 30 ? left : w); left -= widths[widths.length - 1]; }
    let x = -(row % 2 ? 26 : 0) - r() * 12;
    const start = x;
    for (const w of widths) {
      for (const off of [0, W]) if (x + off < W && x + off + w > 0) { const rr = rng(seed * 31 + row * 97 + Math.round(x - start)); block(g, rr, x + off + M / 2, y + M / 2, w - M, CH - M, tone); }
      x += w;
    }
  }
  tooth(c, 6, r);
  return c;
}

// The bare face of one stone, big enough to cut any small block from. It repeats without a seam.
function face(tone, seed) {
  const S = 240, [c, g] = canvas(S, S), r = rng(seed);
  g.fillStyle = hsl(tone.h, tone.s, tone.l); g.fillRect(0, 0, S, S);
  const wrap = (x, y, rad, draw) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox > -rad && x + ox < S + rad && y + oy > -rad && y + oy < S + rad) draw(x + ox, y + oy); };
  for (let i = 0; i < 40; i++) {
    const br = 14 + r() * 26, col = hsl(tone.h + (r() - 0.5) * 18, tone.s + 3, tone.l + (r() - 0.5) * 9, 0.3), clear = hsl(tone.h, tone.s, tone.l, 0);
    wrap(r() * S, r() * S, br, (x, y) => { const b = g.createRadialGradient(x, y, 0, x, y, br); b.addColorStop(0, col); b.addColorStop(1, clear); g.fillStyle = b; g.fillRect(x - br, y - br, br * 2, br * 2); });
  }
  for (let i = 0; i < 2600; i++) {
    const len = 1.5 + r() * 3.5, lean = (r() - 0.5) * 0.5, dark = r() < 0.55;
    g.strokeStyle = dark ? hsl(tone.h, tone.s, tone.l - 18, 0.05 + r() * 0.08) : hsl(tone.h, tone.s, Math.min(98, tone.l + 14), 0.06 + r() * 0.1);
    g.lineWidth = 0.5 + r() * 0.5;
    wrap(r() * S, r() * S, 6, (x, y) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + len * lean); g.stroke(); });
  }
  for (let i = 0; i < 300; i++) {
    const pr = 0.4 + r() * 0.9;
    wrap(r() * S, r() * S, 3, (x, y) => {
      g.fillStyle = hsl(tone.h, tone.s, tone.l - 26, 0.22); g.beginPath(); g.arc(x, y, pr, 0, 6.2832); g.fill();
      g.fillStyle = hsl(tone.h, tone.s, Math.min(98, tone.l + 16), 0.3); g.beginPath(); g.arc(x + pr * 0.5, y + pr * 0.6, pr * 0.7, 0, 6.2832); g.fill();
    });
  }
  tooth(c, 6, r);
  return c;
}

// ------------------------------------------------------------------- set ----

const set = (name, c) => document.documentElement.style.setProperty(name, `url(${c.toDataURL('image/png')})`);

try {
  set('--tex-wood', surface(WALNUT, 23));
  for (const side of ['l', 'r']) {
    const [mask, shade] = sawn(side === 'r' ? 161 : 61, side === 'r');
    set(`--mask-end-${side}`, mask);
    set(`--tex-end-${side}`, shade);
  }
  set('--tex-masonry', masonry(LIME, 5));
  set('--tex-masonry-dark', masonry(SLATE, 9));
  set('--tex-block', face(LIME, 13));
  set('--tex-block-dark', face(SLATE, 17));
  document.documentElement.classList.add('hv-tex');
} catch (e) {
  console.warn('UI textures could not be drawn; the plain fallback is used.', e);
}
