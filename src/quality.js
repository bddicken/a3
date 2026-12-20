// Graphics settings: 4 is the game as it is meant to look; each step down leaves out something that is
// not needed to play, for a machine whose graphics card cannot keep up.
//   ratio        the most screen pixels drawn per CSS pixel (a sharp screen has 2)
//   shadow       the size of the sun's shadow map
//   shadowEvery  draw the shadows afresh only every so many frames (it is the whole scene drawn again;
//                every second frame cannot be told from every frame, so even the best setting does that)
//   ao           the soft shading in corners and under eaves: one of the pass's modes, its sample counts, or none
//   bloom        the glow round bright things
//   grass        how much of the meadow grass and flowers is drawn
//   life         birds and butterflies
//   wind         trees, flags and crops moving in the wind
//   smoke        chimney smoke
// The shading is drawn from a few scattered samples and then smoothed. On a smaller picture each grain of
// it covers more of the screen, and with too little smoothing it shimmers on everything that moves in the
// wind, so the middle settings smooth it twice as much as the best one does (the pass's lighter modes,
// with fewer samples, are what flickered; they cost no less that could be measured).
const SMOOTH = { samples: 16, denoise: 16 };
export const TIERS = {
  1: { name: 'Low', ratio: 1, shadow: 2048, shadowEvery: 3, ao: false, bloom: false, grass: 0, life: false, wind: false, smoke: false },
  2: { name: 'Medium', ratio: 1.25, shadow: 2048, shadowEvery: 3, ao: SMOOTH, bloom: true, grass: 0.3, life: false, wind: true, smoke: true },
  3: { name: 'High', ratio: 1.5, shadow: 4096, shadowEvery: 2, ao: SMOOTH, bloom: true, grass: 0.65, life: true, wind: true, smoke: true },
  4: { name: 'Best', ratio: 2, shadow: 4096, shadowEvery: 2, ao: 'Medium', bloom: true, grass: 1, life: true, wind: true, smoke: true },
};
export const BEST = 4;
