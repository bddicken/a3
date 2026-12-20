// Photoscanned surface textures (Poly Haven, CC0) served from public/textures.
//
// Each scan replaces the generated texture for one surface. Its colour is
// re-balanced to the generated texture's average, so the tints the models and
// palettes were designed with still land where intended; the fine colour
// variation, relief and roughness come straight from the scan. If the files are
// missing the game simply keeps its generated textures.

import * as THREE from 'three';
import { sharedTextures } from './textures.js';

const BASE = import.meta.env.BASE_URL + 'textures/';

// k      tiling relative to the generated texture it replaces
// flip   the scan's "up" runs against our V axis (roofing: courses overlap downhill)
// rot    quarter turn, for boards that run across the scan instead of up it
// match  how far to pull the scan's average colour to the generated texture's
// desat  remove the scan's own hue, for surfaces that are coloured by tint
// n      strength of the scan's relief
const SURFACES = {
  plaster: { id: 'white_rough_plaster', k: 1.8, match: 1, n: 0.8 },
  masonry: { id: 'stone_wall', k: 1.0, match: 0.75 },
  rock: { id: 'rock_boulder_dry', k: 1.5, match: 0.9 },
  bark: { id: 'bark_brown_02', k: 1.4, match: 0.8 },
  pineBark: { id: 'pine_bark', k: 1.0, match: 0.6, like: 'bark' },
  wood: { id: 'rough_wood', k: 1.6, match: 1 },
  planks: { id: 'weathered_brown_planks', k: 0.9, rot: true, match: 1 },
  roofTile: { id: 'clay_roof_tiles_02', k: 0.75, flip: true, match: 0.85 },
  thatch: { id: 'thatch_roof_angled', k: 2.6, flip: true, match: 1 },
  shingle: { id: 'roof_slates_02', k: 0.6, flip: true, match: 1, desat: 0.8 },
  fabric: { id: 'rough_linen', k: 1, noDiff: true, match: 1, n: 0.6 },
};

// Terrain detail layers. scale = repeats per map tile (3.5 m).
const GROUND = {
  grass: { id: 'leafy_grass', scale: 1.3, ao: 0.5, contrast: 1.5 },
  dirt: { id: 'dirt_floor', scale: 1.5, ao: 0.5, contrast: 1.1 },
  cobble: { id: 'cobblestone_floor_04', scale: 2.0, ao: 0.6, contrast: 0.9 },
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function loadImage(name) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error(`could not load ${name}`));
    im.src = BASE + name;
  });
}

function toPixels(img) {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  return { c, x, img: x.getImageData(0, 0, c.width, c.height) };
}

function meanOf(d) {
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4;
  return [r / n, g / n, b / n];
}

function generatedMean(tex) {
  const c = tex.image;
  return meanOf(c.getContext('2d').getImageData(0, 0, c.width, c.height).data);
}

// Pull the picture's average colour towards `target`, optionally removing its
// hue, darkening its crevices with the scan's ambient-occlusion map, and
// softening its contrast.
function rebalance(p, target, { match = 1, desat = 0, contrast = 1, ao = null, aoAmt = 0 }) {
  const d = p.img.data;
  if (desat > 0)
    for (let i = 0; i < d.length; i += 4) {
      const l = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      d[i] += (l - d[i]) * desat; d[i + 1] += (l - d[i + 1]) * desat; d[i + 2] += (l - d[i + 2]) * desat;
    }
  if (ao && aoAmt > 0)
    for (let i = 0; i < d.length; i += 4) {
      const k = 1 - aoAmt + (aoAmt * ao[i]) / 255;
      d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
    }
  const m = meanOf(d);
  for (let ch = 0; ch < 3; ch++) {
    const gain = clamp(1 + (target[ch] / Math.max(m[ch], 1) - 1) * match, 0.35, 3.2);
    const mid = m[ch] * gain;
    for (let i = ch; i < d.length; i += 4) d[i] = clamp(mid + (d[i] * gain - mid) * contrast, 0, 255);
  }
  p.x.putImageData(p.img, 0, 0);
  return p.c;
}

function makeTex(image, srgb, S = {}) {
  const t = image instanceof HTMLCanvasElement ? new THREE.CanvasTexture(image) : new THREE.Texture(image);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  const k = S.k || 1;
  t.repeat.set(k, S.flip ? -k : k);
  if (S.rot) t.rotation = Math.PI / 2;
  t.needsUpdate = true;
  return t;
}

async function loadSurface(key, S, T) {
  const [diff, nor, arm] = await Promise.all([
    S.noDiff ? null : loadImage(`${S.id}_diff_1k.jpg`),
    loadImage(`${S.id}_nor_gl_1k.jpg`),
    loadImage(`${S.id}_arm_1k.jpg`),
  ]);
  const target = generatedMean(T[S.like || key].map);
  let p;
  if (diff) p = toPixels(diff);
  else {
    // no colour scan (cloth is dyed by tint): build a pale weave from the occlusion map
    p = toPixels(arm);
    const d = p.img.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 170 + d[i] / 3;
  }
  return {
    scan: true, nScale: S.n ?? 1,
    map: makeTex(rebalance(p, target, S), true, S),
    normalMap: makeTex(nor, false, S),
    arm: makeTex(arm, false, S),
  };
}

async function loadGround(key, S, G) {
  const [diff, nor, arm] = await Promise.all([
    loadImage(`${S.id}_diff_1k.jpg`), loadImage(`${S.id}_nor_gl_1k.jpg`), loadImage(`${S.id}_arm_1k.jpg`),
  ]);
  // terrain layers are neutral "detail" that multiplies the painted ground colour
  const map = makeTex(rebalance(toPixels(diff), generatedMean(G[key]), {
    match: 1, contrast: S.contrast, ao: toPixels(arm).img.data, aoAmt: S.ao,
  }), false);
  return { map, normal: makeTex(nor, false) };
}

let scans = null, loading = null;

// The loaded scans, or null while loading / when unavailable.
export const getScans = () => scans;

export function loadScans() {
  if (!loading) loading = (async () => {
    try {
      const T = sharedTextures();
      const sKeys = Object.keys(SURFACES), gKeys = Object.keys(GROUND);
      const [surf, gnd] = await Promise.all([
        Promise.all(sKeys.map((k) => loadSurface(k, SURFACES[k], T))),
        Promise.all(gKeys.map((k) => loadGround(k, GROUND[k], T.ground))),
      ]);
      const surfaces = {}, ground = { scale: gKeys.map((k) => GROUND[k].scale) };
      sKeys.forEach((k, i) => (surfaces[k] = surf[i]));
      gKeys.forEach((k, i) => { ground[k] = gnd[i].map; ground[k + 'N'] = gnd[i].normal; });
      scans = { surfaces, ground };
    } catch (e) {
      console.warn('Scanned textures unavailable; using generated textures instead.', e.message);
      scans = null;
    }
    return scans;
  })();
  return loading;
}
