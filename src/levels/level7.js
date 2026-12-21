// VII · The King's Tithe. A fishing village on a shelf above the sea, the land climbing behind it in two great
// steps to the downs. No enemy here, only the clock: the king's ship sails in half an hour, and by then the tithe
// has to be lying in the storehouse. Everything is to be made, and the villagers eat while it is made.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rag, within, tree, begin, village, folk, seam, prop, afloat, MENU } from './tools.js';

const HOME = { x: 27.5, z: 36.5, r: 8 };
// How far inland a spot lies, in tiles from the waterline (the coast runs from the north-west corner round to the
// south-east one, with the sea to the south-west of it), and how far along the coast it is.
const inland = (w, x, z) => (x * 0.62 + (N - z) * 0.78) - 30 + Math.sin((x - z) * 0.09) * 3 + rag(w, x, z, 0.12) * 4.5;
const along = (x, z) => x * 0.78 - (N - z) * 0.62;
// The two steps up from the shelf: crags along most of their length, but each can be walked up in two places.
const STEPS = [{ at: 21, ramps: [-8, 22] }, { at: 37, ramps: [4, 30] }];
const ramp = (S, x, z) => S.ramps.reduce((k, a) => Math.max(k, 1 - smoothstep(2.2, 4.6, Math.abs(along(x, z) - a))), 0);
const CLEAR = [[HOME.x, HOME.z, HOME.r]];
// What the king is owed, in the order his steward calls for it: { good, how many, by when (seconds played) }. Each lot is
// taken out of the storehouse the moment it is there. (Set with tools/level-sim.mjs: a bot that builds briskly has each
// lot ready three or four minutes before its hour.)
export const DUES = [{ res: 'fish', n: 40, by: 480 }, { res: 'bread', n: 50, by: 690 }, { res: 'wine', n: 40, by: 930 }, { res: 'sausage', n: 50, by: 1260 }, { res: 'gold', n: 16, by: 1620 }];

export default {
  centre: HOME, inland: false, apron: true,
  // Late in the day: the sun stands low over the sea to the west, the shadows are long and the light is warm
  // (the ship sails with the tide, and the day is nearly done). Turned as far west as the view goes, the camera
  // looks into the sun's glare on the water.
  look: { time: 0.045 },
  height(w, x, z) {
    const u = inland(w, x, z);
    let h = 0.9 + (fbm(w.nH, x * 0.05 + 81, z * 0.05 + 5, 3) - 0.5) * 0.9;
    for (const S of STEPS) {
      const r = ramp(S, x, z);
      h += smoothstep(S.at - 1.2 - r * 4.3, S.at + 1.2 + r * 4.3, u) * 2.7; // (a ramp is the same step taken at a walk)
    }
    h = lerp(h, 0.9, w.blob(x, z, HOME.x, HOME.z, 13) * 0.9);
    h += smoothstep(50, 62, u) * 1.6; // and the downs behind it all
    // the beach, and the sea
    h = lerp(h, 0.22, 1 - smoothstep(1.5, 4.5, u));
    return lerp(-1.7, h, smoothstep(-5, 0.6, u));
  },
  rocky(w, x, z, h) {
    const u = inland(w, x, z);
    let k = 0;
    for (const S of STEPS) { const t = (u - S.at) / 1.5; k = Math.max(k, (1 - smoothstep(0.7, 1.25, Math.abs(t))) * (1 - ramp(S, x, z) * 1.7)); }
    return k * 0.9 + rag(w, x, z, 0.4) * 0.2;
  },
  forest(w, x, z, f) {
    const u = inland(w, x, z);
    return f + w.blob(x, z, 40, 44, 8) * 0.3 + w.blob(x, z, 14, 22, 8) * 0.32 + w.blob(x, z, 50, 14, 11) * 0.34 + w.blob(x, z, 30, 8, 9) * 0.3 + smoothstep(52, 60, u) * 0.3 - (1 - smoothstep(3, 8, u)) * 0.5;
  },
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z) || g !== 0) return;
    const u = inland(w, x, z), rk = fbm(w.nR, x * 0.17, z * 0.17, 2);
    const outcrop = Math.hypot(x - 37.5, z - 34.5) < 2.3 || Math.hypot(x - 20.5, z - 27.5) < 1.8; // stone on the shelf, at either end of the village
    const open = (x > 20 && x < 36 && z > 40 && z < 50) || (u > 25 && u < 33 && along(x, z) > 6 && along(x, z) < 22); // plough-land on the shelf, and more on the first step
    if ((outcrop || (w.rockyAt(x + 0.5, z + 0.5) > 0.18 && rk > 0.5)) && rng() < 0.75) w.addRock(x, z);
    else if ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < (open ? 0.004 : 0.01)) tree(w, x, z, rng, u > 40);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 6, plank: 44, stone: 42, gold: 5, grain: 6, bread: 8, sausage: 4, fish: 6, wine: 2 },
      build: [MENU.all[0], MENU.all[1], ['Mining', ['coalmine', 'goldmine', 'mint']], ['Town', ['school', 'market']]],
      goods: [['Building', ['log', 'plank', 'stone']], ['Food', ['grain', 'flour', 'bread', 'pig', 'sausage', 'wine', 'fish']], ['Materials', ['skin', 'coal', 'goldore', 'gold']]],
    });
    village(w, {
      // (the village follows the shore: an upper street and a lower one, and the fisher's hut down on the sand)
      streets: [[19, 33, 28, 33], [25, 38, 37, 38], [27, 33, 27, 38], [25, 38, 25, 41]],
      store: [22, 30],
      buildings: [['woodcutter', 19, 31], ['school', 26, 31], ['inn', 28, 35], ['sawmill', 32, 36], ['fishery', 23, 39]],
    });
    folk(w, 20, 5); // (a level that is all hauling: more hands than usual)
    afloat(w, 'ship', 11.5, 40.5, 0.9); // lying off the beach, bows to the south-east
    prop(w, 'boat', 26, 43, 2.5);
    // coal and gold in the face of the first step, up the eastern ramp
    seam(w, 'coal', 40.5, 26.5, 2.6);
    seam(w, 'gold', 44.5, 20.5, 2.6); // (well along the step from the ramp, so that the road up does not have to cross it)
    // the king's ship lies off the beach, and its boat calls for one thing after another, each by its own hour
    w.rules = { dues: opts.dues || DUES };
  },
};
