// XI · Stone upon Stone. The first castle. The village lies in the bend of a river: water on three sides, crags
// to either hand where the bend opens northward, and between the crags a neck of open ground a dozen tiles wide.
// The only other way in is the ford below the village. The king's charter says: wall it. Close the neck and the
// ford, set a gate in the wall and towers on it, raise a keep behind, and then hold it, because the raiders who
// have had this valley to themselves come to see what has been built, with a ram the third time and a catapult
// the last. Water and crag close a ring as well as a wall does (inland: see World.shutAt).
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rim, path, crags, rag, within, tree, begin, village, folk, war, army, raids, nextRaid, MENU } from './tools.js';

const HOME = { x: 32.5, z: 38.5, r: 9 };
// (the river comes in from the west and goes out to the east; its first and last three points lie in the country
// beyond the map, where it winds on out of sight: nothing of it on the map itself hangs on them)
const RIVER = [[-70, 9], [-44, 22], [-24, 14], [-6, 19], [8, 21], [15, 28], [14, 40], [20, 50], [32, 54.5], [44, 50], [50, 40], [49, 28], [56, 21], [70, 19], [88, 13], [108, 23], [134, 10]];
const FORD = [32, 54.5];
const KNOLLS = [[19.5, 23, 8, 3.9], [44.8, 23, 8, 3.9], [6, 52, 6, 3.2], [58, 54, 6, 3.2], [8, 6, 7, 3.4], [57, 7, 7, 3.4]];
const NORTH = [32.5, 5.5], SOUTH = [32.5, 60.5];
const CLEAR = [[HOME.x, HOME.z, 10.5], [32, 29, 6], [27, 23, 4], [37, 23, 4], [FORD[0], FORD[1], 4.5], [NORTH[0], NORTH[1], 9], [SOUTH[0], SOUTH[1], 7]];
const knolls = (w, x, z) => KNOLLS.reduce((m, [cx, cz, r, h]) => m + w.blob(x, z, cx, cz, r) * h, 0);
const riverAt = (w, x, z) => path(x, z, RIVER) + rag(w, x, z, 0.25) * 0.8;

// (Set with tools/level-sim.mjs. The first two try the walls with nothing but axes; the third brings a ram to the
// north gate; the last comes at the neck and the ford together, with a catapult standing off behind the ram.)
const RAIDS = [
  { at: 560, from: NORTH, way: 'north', band: [['militia', 10, 5], ['axeman', 6, 3]] },
  { at: 820, from: SOUTH, way: 'ford', band: [['axeman', 10, 5], ['spearman', 6, 3], ['bowman', 6, 3]], say: 'Raiders are wading the ford!' },
  { at: 1100, from: NORTH, way: 'north', band: [['axeman', 12, 4], ['swordsman', 6, 3], ['spearman', 6, 3], ['bowman', 8, 4], ['ram', 1, 1]], say: 'Raiders from the north, and they have brought a ram!' },
  { at: 1400, from: NORTH, way: 'north', band: [['swordsman', 8, 4], ['axeman', 12, 4], ['bowman', 8, 4], ['ram', 1, 1], ['catapult', 1, 1]], say: 'They are back with a catapult, which throws from beyond your towers. Sally out and break it!',
    also: [{ from: SOUTH, way: 'ford', band: [['axeman', 10, 5], ['spearman', 8, 4]] }] },
];

export default {
  centre: HOME, inland: true, apron: true,
  height(w, x, z) {
    let h = 0.9 + (fbm(w.nH, x * 0.05 + 83, z * 0.05 + 41, 3) - 0.5) * 1.5;
    h = Math.max(h, 0.5);
    const m = knolls(w, x, z);
    h += m + crags(w, x, z, m, 1.5, 1.1);
    h = lerp(h, 0.95, w.blob(x, z, HOME.x, HOME.z - 2, 19) * 0.93); // the meadow in the bend
    h = lerp(h, 1.25, w.blob(x, z, 32, 28, 9) * 0.8); // and the rise in the neck, where a keep would stand well
    h += rim(w, x, z, 1.3, 8);
    const fd = Math.hypot(x - FORD[0], z - FORD[1]);
    const bed = lerp(-0.9, 0.13, 1 - smoothstep(2.0, 3.6, fd));
    // (beyond the map the river runs in a broad, low valley: the hills out there stand back from it instead of shutting it in a gorge)
    const out = Math.max(-x, -z, x - N, z - N);
    if (out > 0) h = lerp(h, 0.34, (1 - smoothstep(2.5, 13, riverAt(w, x, z))) * smoothstep(0, 5, out));
    return lerp(h, bed, 1 - smoothstep(1.3, 3.3, riverAt(w, x, z)));
  },
  rocky: (w, x, z) => smoothstep(1.5, 2.2, knolls(w, x, z) + rag(w, x, z) * 0.6),
  forest(w, x, z, f) {
    return f + w.blob(x, z, 20, 37, 7) * 0.34 + w.blob(x, z, 20, 31, 6) * 0.4 + w.blob(x, z, 10, 34, 8) * 0.24 + w.blob(x, z, 56, 36, 9) * 0.3 + w.blob(x, z, 30, 12, 10) * 0.2 + w.blob(x, z, 46, 58, 8) * 0.24 +
      (1 - smoothstep(2, 7, Math.min(x, N - x, z, N - z))) * 0.25;
  },
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z)) return;
    const rk = fbm(w.nR, x * 0.17, z * 0.17, 2), m = knolls(w, x, z), h = w.heightAt(x + 0.5, z + 0.5);
    const outcrop = Math.hypot(x - 45.5, z - 36.5) < 2.5; // stone inside the bend, for the quarry and the walls
    const open = (x > 24 && x < 41 && z > 4 && z < 34) || (x > 22 && x < 43 && z > 46 && z < 52);
    if (((m > 0.5 && rk > 0.45) || outcrop) && rng() < 0.8) w.addRock(x, z);
    else if (g === 0 && ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < (open ? 0.003 : 0.01))) tree(w, x, z, rng, h > 2.2);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 8, plank: 56, stone: 96, gold: 8, grain: 12, flour: 3, bread: 16, sausage: 8, fish: 6, wine: 6, leather: 4, axe: 6, spear: 4, bow: 4, shield: 4, jerkin: 8 },
      build: [...MENU.leather.slice(0, 3), ['Town', ['school', 'barracks', 'watchtower']], ['Castle', ['palisade', 'wall', 'gate', 'walltower', 'keep', 'chapel']]],
      soldiers: ['militia', 'axeman', 'spearman', 'bowman'],
    });
    village(w, {
      streets: [[19, 41, 45, 41], [32, 35, 32, 47], [22, 47, 42, 47]],
      store: [27, 38],
      buildings: [
        ['woodcutter', 20, 39], ['inn', 23, 38], ['school', 34, 39], ['sawmill', 38, 39], ['quarry', 42, 39],
        ['farm', 23, 45], ['mill', 27, 45], ['bakery', 29, 45], ['barracks', 36, 44],
      ],
    });
    folk(w, 14, 5);
    war(w, opts);
    army(w, opts.army || [['bowman', 6, 6, 33.5, 33.5, Math.PI], ['spearman', 6, 6, 33.5, 32.2, Math.PI]]);
    w._raidPlan = opts.raids || RAIDS;
  },
  tick(w) {
    raids(w, w._raidPlan);
    // where the walls want to go, pointed out as the level opens (a click on the news turns the camera there)
    const sc = w.script;
    if (!sc.neck && w.clock >= 22) { sc.neck = true; w.note('The neck: a wall from crag to crag here, with a gate in it, shuts the north', 32.5, 23.5, 'news'); }
    if (!sc.ford && w.clock >= 46) { sc.ford = true; w.note('The ford: a short wall along this bank shuts the south. Drag the wall across; a palisade is quicker, stone is stronger', FORD[0], FORD[1] - 3, 'news'); }
  },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
