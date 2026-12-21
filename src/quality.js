// Graphics settings. Four things can be set, each on a slider of its own:
//   res      how sharp the picture is drawn: a share of the screen's own pixels
//   terrain  how much grows and stirs on the land: grass and flowers, bushes and loose stones, how finely the trees
//            are made, birds and butterflies, the wind, chimney smoke, how smoothly far-off villagers move
//   light    the sun's shadows, the soft shading in corners and under eaves, the glow round bright things
//   aa       how the stair-steps along edges are smoothed away
// The top of every slider is the game as it is meant to look; each step down leaves out something that is not
// needed to play, for a machine whose graphics card cannot keep up. Until the player moves a slider the game
// chooses for itself (PRESETS, from the best downwards, a step at a time for as long as frames run long).

// --- what each step of a slider stands for
// the share of the screen's own pixels that are drawn (the rest is made up by stretching the picture)
export const RES = { 1: 0.5, 2: 0.625, 3: 0.75, 4: 0.875, 5: 1 };
//   grass       how much of the meadow grass and flowers is drawn
//   scrub       and of the bushes and loose stones
//   lightTrees  trees and bushes with their wood in fewer pieces (see nature.js)
//   life        birds and butterflies
//   wind        trees, flags and crops moving in the wind
//   smoke       chimney smoke
//   figures     far-off villagers have their limbs moved only every so many frames (they still cross the ground
//               every frame; close to, every figure is moved every frame whatever this says)
//   small       a building far enough off is drawn from a plainer model, without its pegs, hinges and other small
//               pieces (geo.js), and a tree or a bush without its twigs, or further off again with fewer leaves
//               (nature.js): this is how many pixels across such a piece may be when that happens. The higher,
//               the nearer the camera must come before the full model is drawn.
export const TERRAIN = {
  1: { grass: 0, scrub: 0.4, lightTrees: true, life: false, wind: false, smoke: false, figures: 3, small: 9 },
  2: { grass: 0.3, scrub: 0.7, lightTrees: true, life: false, wind: true, smoke: true, figures: 2, small: 6 },
  3: { grass: 0.65, scrub: 1, lightTrees: false, life: true, wind: true, smoke: true, figures: 2, small: 4.5 },
  4: { grass: 1, scrub: 1, lightTrees: false, life: true, wind: true, smoke: true, figures: 1, small: 3 },
};
//   shadow       the size of the sun's shadow map (0: no shadows at all, which is half of everything drawn saved)
//   shadowEvery  draw the shadows afresh only every so many frames (it is the whole scene drawn again;
//                every second frame cannot be told from every frame, so even the best setting does that)
//   ao           the soft shading in corners and under eaves
//   bloom        the glow round bright things
export const LIGHT = {
  1: { shadow: 0, shadowEvery: 1, ao: false, bloom: false },
  2: { shadow: 2048, shadowEvery: 3, ao: false, bloom: false },
  3: { shadow: 2048, shadowEvery: 3, ao: true, bloom: true },
  4: { shadow: 4096, shadowEvery: 2, ao: true, bloom: true },
};
// off; a quick blur along the edges it finds (one pass over the picture); edges found and rebuilt properly (three passes)
export const AA = { 1: null, 2: 'fxaa', 3: 'smaa' };

// --- the sliders themselves, as the options panel shows them
export const SLIDERS = [
  { key: 'res', name: 'Resolution', steps: Object.values(RES).map((k) => `${Math.round(k * 100)}%`),
    title: 'How sharp the picture is drawn. Lower is softer and a great deal faster; the game also draws a little smaller by itself for as long as frames run long' },
  { key: 'terrain', name: 'Terrain detail', steps: ['Low', 'Medium', 'High', 'Best'],
    title: 'Grass and flowers, bushes and stones, how finely the trees are made, birds, the wind and chimney smoke, and how smoothly far-off villagers move' },
  { key: 'light', name: 'Lighting', steps: ['Flat', 'Low', 'Medium', 'High'],
    title: 'Shadows, the soft shading in corners, and the glow round bright things. Flat has no shadows at all: the fastest by far' },
  { key: 'aa', name: 'Anti-aliasing', steps: ['Off', 'Fast', 'Smooth'],
    title: 'Smooths the stair-steps along edges' },
];

// --- what the game picks for itself. `ratio`: the most screen pixels drawn per CSS pixel (a sharp screen has 2).
export const PRESETS = [
  { name: 'Lowest', ratio: 1, terrain: 1, light: 1, aa: 1 },
  { name: 'Low', ratio: 1, terrain: 1, light: 2, aa: 2 },
  { name: 'Medium', ratio: 1.25, terrain: 2, light: 3, aa: 3 },
  { name: 'High', ratio: 1.5, terrain: 3, light: 4, aa: 3 },
  { name: 'Best', ratio: 2, terrain: 4, light: 4, aa: 3 },
];
export const BEST = PRESETS.length - 1;

// A preset as slider positions, on a screen with `screenRatio` pixels to the CSS pixel.
export function fromPreset(i, screenRatio) {
  const P = PRESETS[i] || PRESETS[BEST], want = Math.min(1, P.ratio / screenRatio);
  let res = 5;
  for (const k of Object.keys(RES)) if (RES[k] >= want - 0.01) { res = +k; break; }
  return { res, terrain: P.terrain, light: P.light, aa: P.aa };
}

// Slider positions, whatever was handed in (a saved setting from an older version, say): each within its slider.
export function tidy(set, fallback) {
  const out = {};
  for (const [key, table] of [['res', RES], ['terrain', TERRAIN], ['light', LIGHT], ['aa', AA]]) out[key] = table[set?.[key]] !== undefined ? +set[key] : fallback[key];
  return out;
}

// The shading is drawn from a few scattered samples and then smoothed. On a smaller picture each grain of
// it covers more of the screen, and with too little smoothing it shimmers on everything that moves in the
// wind, so all but the sharpest picture smooth it twice as much (the pass's lighter modes, with fewer samples,
// are what flickered; they cost no less that could be measured).
const SMOOTH = { samples: 16, denoise: 16 };

// Everything the renderer and the scene are told, from the slider positions.
export function resolve(set, screenRatio) {
  const L = LIGHT[set.light];
  return {
    ...TERRAIN[set.terrain], ...L,
    ratio: screenRatio * RES[set.res],
    ao: L.ao ? (set.res === 5 && set.light === 4 ? 'Medium' : SMOOTH) : false,
    aa: AA[set.aa],
  };
}
