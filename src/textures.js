// Procedural PBR texture generation. Every surface in the game gets a tiling
// albedo + normal map built here from layered noise, so nothing is flat-shaded.
// (These are generated, not photographed — the slots are the same ones scanned
// textures would drop into later.)

import * as THREE from 'three';
import { mulberry32 } from './noise.js';

const S = 512;
const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// ------------------------------------------------------- tileable fields ----

// Periodic fractal noise. sx / sy stretch the lattice to make streaks.
export function fbmField(size, freq, oct, seed, gain = 0.5, sx = 1, sy = 1) {
  const out = new Float32Array(size * size);
  const rnd = mulberry32(seed);
  let amp = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    const px = Math.max(1, Math.round(freq * sx * (1 << o))), py = Math.max(1, Math.round(freq * sy * (1 << o)));
    const grid = new Float32Array(px * py);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * py, iy = Math.floor(gy), fy = gy - iy, wy = fy * fy * (3 - 2 * fy);
      const y0 = (iy % py) * px, y1 = ((iy + 1) % py) * px;
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * px, ix = Math.floor(gx), fx = gx - ix, wx = fx * fx * (3 - 2 * fx);
        const x0 = ix % px, x1 = (ix + 1) % px;
        const a = grid[y0 + x0], b = grid[y0 + x1], c = grid[y1 + x0], d = grid[y1 + x1];
        out[y * size + x] += (a + (b - a) * wx + (c - a) * wy + (a - b - c + d) * wx * wy) * amp;
      }
    }
    norm += amp;
    amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

// Periodic Voronoi: f1 (distance to nearest), edge (f2 - f1), id (random per cell).
export function voronoi(size, nx, ny, seed, jitter = 0.95) {
  const rnd = mulberry32(seed);
  const px = new Float32Array(nx * ny), py = new Float32Array(nx * ny), pid = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      px[k] = i + 0.5 + (rnd() - 0.5) * jitter;
      py[k] = j + 0.5 + (rnd() - 0.5) * jitter;
      pid[k] = rnd();
    }
  const f1 = new Float32Array(size * size), edge = new Float32Array(size * size), id = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * ny, cy = Math.floor(v);
    for (let x = 0; x < size; x++) {
      const u = (x / size) * nx, cx = Math.floor(u);
      let d1 = 1e9, d2 = 1e9, best = 0;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const ci = cx + di, cj = cy + dj;
          const k = (((cj % ny) + ny) % ny) * nx + (((ci % nx) + nx) % nx);
          const ddx = px[k] + (ci - (((ci % nx) + nx) % nx)) - u, ddy = py[k] + (cj - (((cj % ny) + ny) % ny)) - v;
          const d = Math.sqrt(ddx * ddx + ddy * ddy);
          if (d < d1) { d2 = d1; d1 = d; best = pid[k]; } else if (d < d2) d2 = d;
        }
      const o = y * size + x;
      f1[o] = d1; edge[o] = d2 - d1; id[o] = best;
    }
  }
  return { f1, edge, id };
}

// ---------------------------------------------------------------- output ----

function finish(tex, srgb, aniso = 8) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

// fn(i, u, v, out) fills out[0..2] with 0..255 colour. v runs "up" the texture.
function colorTex(size, fn, srgb = true) {
  const c = canvas(size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data, out = [0, 0, 0];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      fn(i, (x + 0.5) / size, 1 - (y + 0.5) / size, out);
      d[i * 4] = out[0]; d[i * 4 + 1] = out[1]; d[i * 4 + 2] = out[2]; d[i * 4 + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return finish(new THREE.CanvasTexture(c), srgb);
}

function normalTex(h, size, strength) {
  const c = canvas(size), ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size), d = img.data;
  for (let y = 0; y < size; y++) {
    const ym = ((y - 1 + size) % size) * size, yp = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size, xp = (x + 1) % size;
      const dx = (h[y * size + xp] - h[y * size + xm]) * strength * size * 0.004;
      const dy = (h[yp + x] - h[ym + x]) * strength * size * 0.004;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const o = (y * size + x) * 4;
      d[o] = (-dx * inv * 0.5 + 0.5) * 255;
      d[o + 1] = (dy * inv * 0.5 + 0.5) * 255;
      d[o + 2] = (inv * 0.5 + 0.5) * 255;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finish(new THREE.CanvasTexture(c), false);
}

function ramp(stops) {
  const cs = stops.map(([t, h]) => [t, hex(h)]);
  return (t, out, mul = 1) => {
    t = clamp01(t);
    let k = 0;
    while (k < cs.length - 2 && t > cs[k + 1][0]) k++;
    const [t0, a] = cs[k], [t1, b] = cs[k + 1];
    const f = clamp01((t - t0) / (t1 - t0));
    out[0] = (a[0] + (b[0] - a[0]) * f) * mul;
    out[1] = (a[1] + (b[1] - a[1]) * f) * mul;
    out[2] = (a[2] + (b[2] - a[2]) * f) * mul;
  };
}

const lerpTo = (out, c, t) => { out[0] += (c[0] - out[0]) * t; out[1] += (c[1] - out[1]) * t; out[2] += (c[2] - out[2]) * t; };
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// -------------------------------------------------------------- surfaces ----

function rock() {
  const a = fbmField(S, 4, 6, 11, 0.55), b = fbmField(S, 9, 4, 12, 0.5), fine = fbmField(S, 48, 3, 13, 0.6);
  const cr = voronoi(S, 9, 7, 14);
  const h = new Float32Array(S * S);
  const crack = (i) => (1 - sstep(0, 0.018, cr.edge[i])) * sstep(0.5, 0.62, b[i]);
  for (let i = 0; i < h.length; i++) {
    const ridge = 1 - Math.abs(2 * a[i] - 1);
    h[i] = ridge * 0.6 + b[i] * 0.3 + fine[i] * 0.2 - crack(i) * 0.3;
  }
  const col = ramp([[0, '#4f4c47'], [0.4, '#77736b'], [0.7, '#918c81'], [1, '#aaa598']]);
  const stain = hex('#7d6e58'), lichen = hex('#8d9070');
  const map = colorTex(S, (i, u, v, o) => {
    col(h[i] * 0.9 + fine[i] * 0.25, o);
    lerpTo(o, stain, sstep(0.52, 0.75, b[i]) * 0.45);
    lerpTo(o, lichen, sstep(0.62, 0.8, a[i]) * sstep(0.5, 0.7, fine[i]) * 0.5);
    const cd = 1 - crack(i) * 0.4;
    o[0] *= cd; o[1] *= cd; o[2] *= cd;
  });
  return { map, normalMap: normalTex(h, S, 5) };
}

function bark() {
  const ridges = fbmField(S, 5, 4, 21, 0.6, 5, 1), plates = voronoi(S, 12, 4, 22), fine = fbmField(S, 40, 3, 23, 0.6, 2, 1);
  const h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++)
    h[i] = ridges[i] * 0.55 + sstep(0, 0.22, plates.edge[i]) * 0.45 + fine[i] * 0.2;
  const col = ramp([[0, '#231d18'], [0.35, '#4a3d31'], [0.7, '#6d5d4c'], [1, '#8a7a66']]);
  const moss = hex('#55603a');
  const map = colorTex(S, (i, u, v, o) => {
    col(h[i] * 0.95, o, 0.9 + plates.id[i] * 0.2);
    lerpTo(o, moss, sstep(0.6, 0.85, fbmAt(ridges, i)) * 0.25);
  });
  return { map, normalMap: normalTex(h, S, 6) };
}
const fbmAt = (f, i) => f[(i * 7 + 131071) % f.length];

function woodGrain(seed, planks) {
  const grain = fbmField(S, 4, 4, seed, 0.6, 22, 1), wave = fbmField(S, 3, 3, seed + 1, 0.5), fine = fbmField(S, 64, 2, seed + 2, 0.5, 4, 1);
  const h = new Float32Array(S * S);
  const tone = new Float32Array(S * S);
  const NP = 6;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      let g = grain[i] * 0.7 + fine[i] * 0.3;
      let t = 1, hh = 0.5 + g * 0.5;
      if (planks) {
        const u = x / S * NP, p = Math.floor(u), fu = u - p;
        // offset the grain per plank so boards don't line up
        g = grain[((y + p * 97) % S) * S + ((x + p * 53) % S)] * 0.7 + fine[i] * 0.3;
        t = 0.82 + hash(p, seed) * 0.3;
        const gap = Math.min(fu, 1 - fu) * (S / NP);
        const butt = Math.abs(((y / S + hash(p, 9)) % 1) - 0.5) * S;
        const edge = Math.min(sstep(0.5, 3.5, gap), sstep(0, 2.5, butt));
        hh = (0.35 + g * 0.5 + Math.sin(fu * Math.PI) * 0.15) * edge;
        t *= 0.35 + 0.65 * edge;
      }
      h[i] = hh;
      tone[i] = t * (0.8 + g * 0.4 + (wave[i] - 0.5) * 0.25);
    }
  const col = ramp([[0, '#5d4a35'], [0.45, '#8f7554'], [0.75, '#b39870'], [1, '#cdb48c']]);
  const map = colorTex(S, (i, u, v, o) => col(tone[i] * 0.72, o));
  return { map, normalMap: normalTex(h, S, planks ? 5 : 3) };
}

function plaster() {
  const a = fbmField(S, 3, 5, 41, 0.55), b = fbmField(S, 20, 4, 42, 0.6), fine = fbmField(S, 96, 2, 43, 0.5);
  const cr = voronoi(S, 5, 5, 44), mask = fbmField(S, 3, 2, 45);
  const drip = fbmField(S, 3, 3, 46, 0.5, 10, 1);
  const h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) {
    const crack = (1 - sstep(0, 0.025, cr.edge[i])) * sstep(0.55, 0.7, mask[i]);
    h[i] = b[i] * 0.6 + fine[i] * 0.4 - crack * 0.6;
  }
  const col = ramp([[0, '#b3a688'], [0.5, '#d6ccb4'], [1, '#ebe4d0']]);
  const dirt = hex('#8f8062'), dark = hex('#5b5142');
  const map = colorTex(S, (i, u, v, o) => {
    col(0.35 + a[i] * 0.45 + b[i] * 0.3, o);
    lerpTo(o, dirt, sstep(0.5, 0.8, drip[i]) * 0.3 + sstep(0.55, 0.8, a[i]) * 0.2);
    lerpTo(o, dark, (1 - sstep(0, 0.025, cr.edge[i])) * sstep(0.55, 0.7, mask[i]) * 0.6);
  });
  return { map, normalMap: normalTex(h, S, 1.6) };
}

function masonry() {
  const st = voronoi(S, 7, 12, 51, 0.9), a = fbmField(S, 24, 4, 52, 0.6), big = fbmField(S, 3, 3, 53);
  const h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) h[i] = sstep(0.012, 0.16, st.edge[i]) * (0.7 + st.id[i] * 0.3) + a[i] * 0.25;
  const stones = [hex('#8c7c62'), hex('#aa987a'), hex('#bcab8a'), hex('#9c8d74'), hex('#c6b89c'), hex('#a48f6c')];
  const mortar = hex('#b8ab8e'), mossC = hex('#6a7c42');
  const map = colorTex(S, (i, u, v, o) => {
    const c = stones[Math.floor(st.id[i] * stones.length) % stones.length];
    const k = 0.8 + a[i] * 0.4;
    o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k;
    lerpTo(o, mossC, sstep(0.6, 0.8, big[i]) * 0.3);
    lerpTo(o, mortar, 1 - sstep(0.012, 0.06, st.edge[i]));
  });
  return { map, normalMap: normalTex(h, S, 6) };
}

// Courses stack along V (v grows down-slope), tiles repeat along U.
function roofTiles() {
  const R = 7, C = 8;
  const a = fbmField(S, 5, 4, 61), fine = fbmField(S, 40, 3, 62);
  const h = new Float32Array(S * S), id = new Float32Array(S * S), shade = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x, u = x / S, v = 1 - y / S;
      const row = Math.floor(v * R), fv = v * R - row;
      const cu = u * C + (row % 2) * 0.5, col = Math.floor(cu), fu = cu - col;
      id[i] = hash(col % C, row);
      const arch = Math.sin(fu * Math.PI);
      h[i] = 0.2 + fv * 0.55 + arch * 0.3 + fine[i] * 0.06;
      shade[i] = sstep(0, 0.16, fv) * (0.55 + 0.45 * sstep(0, 0.22, Math.min(fu, 1 - fu) * 2));
    }
  const col = ramp([[0, '#8e3b24'], [0.4, '#b8502c'], [0.75, '#d26a38'], [1, '#e48c52']]);
  const soot = hex('#5a3c30'), lichen = hex('#a8a070');
  const map = colorTex(S, (i, u, v, o) => {
    col(id[i] * 0.8 + fine[i] * 0.3, o, 0.35 + 0.65 * shade[i]);
    lerpTo(o, soot, sstep(0.55, 0.8, a[i]) * 0.25);
    lerpTo(o, lichen, sstep(0.72, 0.85, fine[i]) * sstep(0.45, 0.6, a[i]) * 0.5);
  });
  return { map, normalMap: normalTex(h, S, 7) };
}

function thatch() {
  const str = fbmField(S, 3, 4, 71, 0.62, 44, 1), fine = fbmField(S, 4, 2, 72, 0.5, 64, 2), big = fbmField(S, 4, 3, 73);
  const R = 3;
  const h = new Float32Array(S * S), sh = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x, v = 1 - y / S;
      const vv = v * R + (big[i] - 0.5) * 0.25, fv = vv - Math.floor(vv);
      h[i] = str[i] * 0.6 + fine[i] * 0.3 + fv * 0.12;
      sh[i] = 0.82 + 0.18 * sstep(0, 0.2, fv);
    }
  const col = ramp([[0, '#54422a'], [0.4, '#927842'], [0.7, '#bc9c56'], [1, '#d8be7c']]);
  const grey = hex('#8c7c5c');
  const map = colorTex(S, (i, u, v, o) => {
    col(str[i] * 0.85 + fine[i] * 0.2, o, sh[i]);
    lerpTo(o, grey, sstep(0.5, 0.8, big[i]) * 0.25);
  });
  return { map, normalMap: normalTex(h, S, 5) };
}

// Neutral grey so wood shakes and slate can both be made by tinting.
function shingles() {
  const R = 8, C = 6;
  const grain = fbmField(S, 4, 3, 81, 0.6, 30, 1), a = fbmField(S, 5, 3, 82);
  const h = new Float32Array(S * S), tone = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x, u = x / S, v = 1 - y / S;
      const row = Math.floor(v * R), fv = v * R - row;
      const cu = u * C + hash(row, 3) * 3;
      let col = Math.floor(cu), fu = cu - col;
      const split = 0.35 + hash(col % C, row) * 0.3; // uneven widths
      const e = fu < split ? Math.min(fu, split - fu) : Math.min(fu - split, 1 - fu);
      if (fu >= split) col += 100;
      const gap = sstep(0.004, 0.03, e);
      h[i] = (0.25 + fv * 0.6 + grain[i] * 0.12) * (0.4 + 0.6 * gap);
      tone[i] = (0.72 + hash(col, row * 3.1) * 0.36 + (grain[i] - 0.5) * 0.25) * (0.5 + 0.5 * sstep(0, 0.14, fv)) * (0.45 + 0.55 * gap) * (0.9 + a[i] * 0.2);
    }
  const map = colorTex(S, (i, u, v, o) => { const t = clamp01(tone[i] * 0.72) * 255; o[0] = t; o[1] = t * 0.985; o[2] = t * 0.96; });
  return { map, normalMap: normalTex(h, S, 6) };
}

function fabric() {
  const n = 256, T = 56;
  const fine = fbmField(n, 24, 3, 91), big = fbmField(n, 4, 3, 92);
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = Math.sin((x / n) * T * TAU), b = Math.sin((y / n) * T * TAU);
      h[y * n + x] = (((Math.floor((x / n) * T * 2) + Math.floor((y / n) * T * 2)) & 1) ? a : b) * 0.5 + 0.5;
    }
  const map = colorTex(n, (i, u, v, o) => {
    const t = (0.78 + h[i] * 0.05 + (fine[i] - 0.5) * 0.16 + (big[i] - 0.5) * 0.16) * 255;
    o[0] = o[1] = o[2] = t;
  });
  return { map, normalMap: normalTex(h, n, 1.6) };
}

function waterNormal() {
  const n = 256, a = fbmField(n, 6, 4, 95, 0.55), b = fbmField(n, 14, 3, 96, 0.5);
  const h = new Float32Array(n * n);
  for (let i = 0; i < h.length; i++) h[i] = a[i] * 0.7 + b[i] * 0.3;
  return normalTex(h, n, 4);
}

// ------------------------------------------- terrain detail (multipliers) ----

// These are neutral "x2 overlay" maps: 0.5 leaves the painted ground colour
// untouched, brighter/darker adds blade- and pebble-scale variation.
function groundDetail() {
  // grass
  const g1 = fbmField(S, 40, 3, 101, 0.6), g2 = fbmField(S, 8, 3, 102), g3 = fbmField(S, 5, 2, 103, 0.5, 30, 6);
  const gh = new Float32Array(S * S);
  for (let i = 0; i < gh.length; i++) gh[i] = g1[i] * 0.7 + g3[i] * 0.3;
  const grass = colorTex(S, (i, u, v, o) => {
    const t = 0.5 + (g1[i] - 0.5) * 0.55 + (g2[i] - 0.5) * 0.3 + (g3[i] - 0.5) * 0.25;
    o[0] = clamp01(t + (g2[i] - 0.5) * 0.12) * 255; o[1] = clamp01(t) * 255; o[2] = clamp01(t - (g2[i] - 0.5) * 0.08) * 255;
  }, false);
  // bare earth with pebbles
  const d1 = fbmField(S, 16, 5, 111, 0.6), peb = voronoi(S, 26, 26, 112);
  const dh = new Float32Array(S * S);
  for (let i = 0; i < dh.length; i++) {
    const p = peb.id[i] > 0.62 ? 1 - sstep(0.12, 0.3, peb.f1[i]) : 0;
    dh[i] = d1[i] * 0.6 + p * 0.6;
  }
  const dirt = colorTex(S, (i, u, v, o) => {
    const p = peb.id[i] > 0.62 ? 1 - sstep(0.12, 0.3, peb.f1[i]) : 0;
    const t = clamp01(0.47 + (d1[i] - 0.5) * 0.55 + p * (0.1 + peb.id[i] * 0.25)) * 255;
    o[0] = t; o[1] = t * (1 - p * 0.04); o[2] = t * (1 - p * 0.02 + p * 0.06);
  }, false);
  // cobbles
  const cv = voronoi(S, 10, 10, 121), c1 = fbmField(S, 32, 3, 122, 0.6);
  const ch = new Float32Array(S * S);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.sqrt(sstep(0.02, 0.32, cv.edge[i])) * (0.75 + cv.id[i] * 0.25) + c1[i] * 0.12;
  const cobble = colorTex(S, (i, u, v, o) => {
    const stone = sstep(0.03, 0.14, cv.edge[i]);
    const t = clamp01((0.36 + cv.id[i] * 0.34 + (c1[i] - 0.5) * 0.2) * stone + 0.22 * (1 - stone));
    const warm = (hash(cv.id[i] * 91, 2) - 0.5) * 0.07;
    o[0] = clamp01(t + warm) * 255; o[1] = t * 255; o[2] = clamp01(t - warm) * 255;
  }, false);
  return {
    grass, grassN: normalTex(gh, S, 4), dirt, dirtN: normalTex(dh, S, 5), cobble, cobbleN: normalTex(ch, S, 8),
  };
}

// ---------------------------------------------------- cut-out card atlases ----

// Canvas stores colour premultiplied, so fully transparent texels come back
// black and fringe the edges. Bleed neighbouring colour outwards to fix that.
function cutoutTexture(c) {
  const w = c.width, h = c.height;
  const img = c.getContext('2d').getImageData(0, 0, w, h), d = img.data;
  let solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = d[i * 4 + 3] > 8 ? 1 : 0;
  for (let it = 0; it < 8; it++) {
    const next = solid.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (solid[i]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const j = yy * w + xx;
            if (solid[j]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; n++; }
          }
        if (n) { d[i * 4] = r / n; d[i * 4 + 1] = g / n; d[i * 4 + 2] = b / n; next[i] = 1; }
      }
    solid = next;
  }
  const tex = new THREE.DataTexture(new Uint8Array(d.buffer), w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex; // note: v = 0 is the TOP of the canvas for these
}

function leafAtlas(cols, seed) {
  const c = canvas(512), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  const leaf = (x, y, ang, len, col, vein) => {
    const w = len * (0.3 + rnd() * 0.12);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.25, -w, len * 0.75, -w * 0.9, len, 0);
    ctx.bezierCurveTo(len * 0.75, w * 0.9, len * 0.25, w, 0, 0);
    ctx.fill();
    ctx.strokeStyle = vein;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len * 0.92, 0);
    ctx.stroke();
    ctx.restore();
  };
  for (let q = 0; q < 4; q++) {
    const ox = (q % 2) * 256, oy = (q >> 1) * 256;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox + 4, oy + 4, 248, 248);
    ctx.clip();
    const cx = ox + 128, cy = oy + 128;
    const pts = [];
    ctx.strokeStyle = '#3d3024';
    ctx.lineCap = 'round';
    for (let t = 0; t < 7; t++) {
      const a = rnd() * TAU, len = 55 + rnd() * 55;
      const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
      for (let k = 0; k < 12; k++) {
        const f = 0.25 + rnd() * 0.8;
        pts.push([cx + Math.cos(a) * len * f, cy + Math.sin(a) * len * f, a]);
      }
    }
    for (let k = 0; k < 70; k++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * 108;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, a]);
    }
    // back-to-front: dark leaves first, sunlit ones on top
    for (let layer = 0; layer < 3; layer++)
      for (const [x, y, a] of pts) {
        if (rnd() > 0.55) continue;
        const col = cols[Math.min(cols.length - 1, layer + ((rnd() * 2) | 0))];
        leaf(x + (rnd() - 0.5) * 16, y + (rnd() - 0.5) * 16, a + (rnd() - 0.5) * 2.4, 15 + rnd() * 12, col, layer === 2 ? 'rgba(255,255,220,0.25)' : 'rgba(0,0,0,0.2)');
      }
    ctx.restore();
  }
  return cutoutTexture(c);
}

function pineCard(cols, seed) {
  const c = canvas(128, 256), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.lineCap = 'round';
  const needles = (x0, y0, x1, y1, n, len) => {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    for (let i = 0; i < n; i++) {
      const f = rnd(), s = rnd() < 0.5 ? -1 : 1, l = len * (0.6 + rnd() * 0.6);
      const bx = x0 + dx * f, by = y0 + dy * f;
      ctx.strokeStyle = cols[(rnd() * cols.length) | 0];
      ctx.lineWidth = 1 + rnd() * 0.8;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + nx * s * l + (dx / L) * l * 0.7, by + ny * s * l + (dy / L) * l * 0.7);
      ctx.stroke();
    }
  };
  const twig = (x0, y0, x1, y1, w) => {
    ctx.strokeStyle = '#3a2c20';
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  };
  twig(64, 254, 64, 14, 3);
  for (let y = 246; y > 18; y -= 8) {
    const f = (y - 14) / 240, bell = Math.sin(Math.min(1, f * 1.25) * Math.PI * 0.62 + 0.25);
    const len = 8 + 50 * bell * (0.8 + rnd() * 0.3);
    for (const s of [-1, 1]) {
      const ex = 64 + s * len, ey = y - len * 0.7;
      twig(64, y, ex, ey, 1.4);
      needles(64, y, ex, ey, 70, 9);
    }
  }
  needles(64, 254, 64, 10, 260, 9);
  return cutoutTexture(c);
}

function grassCards(cols, dry, seed) {
  // two tufts side by side: plain, and one with seed heads / flowers
  const c = canvas(256, 128), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  for (let half = 0; half < 2; half++) {
    const ox = half * 128;
    ctx.save();
    ctx.beginPath(); ctx.rect(ox + 2, 0, 124, 128); ctx.clip();
    for (let i = 0; i < 64; i++) {
      const bx = ox + 26 + rnd() * 76, hgt = 44 + rnd() * 78, lean = (rnd() - 0.5) * 60 + (bx - ox - 64) * 0.5;
      const w = 1.4 + rnd() * 1.8;
      const tx = bx + lean, ty = 127 - hgt;
      const g = ctx.createLinearGradient(0, 127, 0, ty);
      const top = rnd() < 0.18 ? dry : cols[1 + ((rnd() * (cols.length - 1)) | 0)];
      g.addColorStop(0, cols[0]);
      g.addColorStop(1, top);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(bx - w, 128);
      ctx.quadraticCurveTo(bx - w + lean * 0.3, 127 - hgt * 0.6, tx, ty);
      ctx.quadraticCurveTo(bx + w + lean * 0.3, 127 - hgt * 0.6, bx + w, 128);
      ctx.fill();
      if (half === 1 && rnd() < 0.2) {
        ctx.fillStyle = rnd() < 0.4 ? '#e8e4d0' : rnd() < 0.5 ? '#d8c050' : '#b89a6a';
        ctx.beginPath(); ctx.ellipse(tx, ty, 1.8, 2.6, 0, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }
  return cutoutTexture(c);
}

function wheatCard(seed) {
  const c = canvas(256, 128), ctx = c.getContext('2d'), rnd = mulberry32(seed);
  ctx.lineCap = 'round';
  for (let i = 0; i < 44; i++) {
    const bx = 6 + rnd() * 244, h = 84 + rnd() * 34, lean = (rnd() - 0.5) * 16;
    const tx = bx + lean, ty = 127 - h;
    const l = 200 + rnd() * 50;
    ctx.strokeStyle = `rgb(${l * 0.86},${l * 0.84},${l * 0.7})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(bx, 128); ctx.quadraticCurveTo(bx, 127 - h * 0.5, tx, ty + 14); ctx.stroke();
    // leaf blade
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(bx, 127 - h * 0.3); ctx.quadraticCurveTo(bx + 8, 127 - h * 0.55, bx + (rnd() - 0.5) * 22, 127 - h * 0.5); ctx.stroke();
    // ear with awns
    ctx.fillStyle = `rgb(${l},${l * 0.97},${l * 0.8})`;
    ctx.save();
    ctx.translate(tx, ty + 8);
    ctx.rotate(lean * 0.02);
    ctx.beginPath(); ctx.ellipse(0, 0, 3, 10, 0, 0, TAU); ctx.fill();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = `rgba(${l},${l},${l * 0.85},0.9)`;
    for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(k * 0.6, -4 + Math.abs(k)); ctx.lineTo(k * 2.2, -17 + Math.abs(k) * 2); ctx.stroke(); }
    ctx.restore();
  }
  return cutoutTexture(c);
}

function puff() {
  const c = canvas(64), ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- public ----

let shared = null;

// Surfaces that never change with season / lighting.
export function sharedTextures() {
  if (shared) return shared;
  shared = {
    rock: rock(), bark: bark(), wood: woodGrain(31, false), planks: woodGrain(35, true),
    plaster: plaster(), masonry: masonry(), roofTile: roofTiles(), thatch: thatch(),
    shingle: shingles(), fabric: fabric(), waterN: waterNormal(), ground: groundDetail(),
    wheat: wheatCard(7), puff: puff(),
  };
  return shared;
}

// Foliage is drawn from the season's palette.
export function foliageTextures(pal) {
  return {
    leaves: leafAtlas(pal.leaves, 3),
    pine: pineCard(pal.needles, 5),
    grass: grassCards(pal.grass, pal.grassDry, 9),
  };
}
