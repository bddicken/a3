// VIII · Two Banners. Broken, stony country: great blocks of crag with dusty ways winding between them. Two war
// bands have camped in it, one to the east and one in the north, and each sends raiders down on the village
// until its camp is broken. The village starts with walls of a sort (two towers and a small garrison) and every
// trade there is to build.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rim, crags, rag, pool, within, tree, begin, village, folk, seam, war, camp, army, fog, landmark, raids, nextRaid, MENU } from './tools.js';

const HOME = { x: 29.5, z: 46.5, r: 7.5 };
const EAST = { x: 54.5, z: 27.5 }, NORTH = { x: 17.5, z: 11.5 };
// the blocks of crag: [x, z, radius, height]
const BLOCKS = [[31, 25, 9.5, 4.4], [7, 30, 8, 4.2], [50, 45, 6.5, 3.8], [47, 9, 8, 4.6], [29, 6, 5, 3.6], [61, 58, 7, 3.6], [8, 58, 6, 3.4], [41, 31, 4, 3.2]];
const CLEAR = [[HOME.x, HOME.z, HOME.r], [EAST.x, EAST.z, 7.5], [NORTH.x, NORTH.z, 7.5], [36.5, 14.5, 3], [44.5, 50.5, 4]];
const blocks = (w, x, z) => BLOCKS.reduce((m, [cx, cz, r, h]) => m + w.blob(x + rag(w, x, z, 0.14) * 6, z + rag(w, z, x, 0.14) * 6, cx, cz, r) * h, 0);
// grass and bare earth lie in patches here; the village's own ground is good
const green = (w, x, z) => Math.max(w.blob(x, z, HOME.x, HOME.z + 3, 16), smoothstep(0.43, 0.56, fbm(w.nF, x * 0.07 + 7, z * 0.07 + 3, 3)) * 0.8);

// (set with tools/level-sim.mjs) Each camp raids on its own clock for as long as it stands.
const band = (from, camp, list) => list.map(([at, b]) => ({ at, band: b, from, camp }));
const RAIDS = [
  // (neither grows without end: each settles at a size the village can learn to live with, so that a slow start is not a lost game)
  ...band([EAST.x - 7, EAST.z + 5], 0, [
    [300, [['militia', 6, 3]]], [600, [['axeman', 6, 3], ['bowman', 3, 3]]], [900, [['axeman', 6, 3], ['scout', 4, 4]]],
    ...[1200, 1520, 1840, 2160, 2480, 2800, 3120, 3440, 3760].map((at) => [at, [['axeman', 8, 4], ['bowman', 5, 5], ['scout', 4, 4]]]),
  ]),
  ...band([NORTH.x + 2, NORTH.z + 9], 1, [
    [450, [['axeman', 5, 5]]], [760, [['axeman', 6, 3], ['spearman', 4, 4]]], [1060, [['swordsman', 4, 4], ['crossbowman', 3, 3]]], [1370, [['swordsman', 5, 5], ['pikeman', 3, 3], ['crossbowman', 3, 3]]],
    ...[1700, 2040, 2380, 2720, 3060, 3400, 3740].map((at) => [at, [['swordsman', 6, 3], ['pikeman', 4, 4], ['crossbowman', 4, 4]]]),
  ]),
].sort((a, b) => a.at - b.at);

export default {
  centre: HOME, inland: true,
  height(w, x, z) {
    let h = 1.0 + (fbm(w.nH, x * 0.055 + 43, z * 0.055 + 67, 3) - 0.5) * 2.0;
    h = Math.max(h, 0.55);
    const m = blocks(w, x, z);
    h += m + crags(w, x, z, m, 1.4, 1.2);
    h = lerp(h, 0.85, w.blob(x, z, HOME.x, HOME.z, 17) * 0.93);
    h = lerp(h, 1.4, Math.max(w.blob(x, z, EAST.x, EAST.z, 11), w.blob(x, z, NORTH.x, NORTH.z, 11)) * 0.93);
    h = lerp(h, -0.9, pool(w, x, z, 16.5, 50.5, 5.2, { long: 1.3, turn: -0.5 })); // one pool, west of the village: all the water there is
    return h + rim(w, x, z, 1.5, 8);
  },
  rocky: (w, x, z) => smoothstep(1.55, 2.25, blocks(w, x, z) + rag(w, x, z) * 0.7),
  rock: ['#7d705e', '#9c8f7a'],
  dry: (w, x, z) => Math.max(smoothstep(0.5, 0.14, green(w, x, z) + rag(w, x, z, 0.16) * 0.3), smoothstep(0.5, 1.5, blocks(w, x, z)) * 0.9) * 0.95, // (and scree lies round the foot of every crag)
  forest: (w, x, z, f) => f * 0.55 + smoothstep(0.15, 0.6, green(w, x, z)) * 0.3 + w.blob(x, z, 40, 56, 8) * 0.16,
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z)) return;
    const rk = fbm(w.nR, x * 0.17, z * 0.17, 2), m = blocks(w, x, z);
    const outcrop = Math.hypot(x - 39.5, z - 43.5) < 2.2;
    const open = x > 20 && x < 40 && z > 51 && z < 60;
    if (((m > 0.45 && rk > 0.45) || outcrop || (g === 1 && rk > 0.64 && rng() < 0.3)) && rng() < 0.75) w.addRock(x, z);
    else if (g === 0 && ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < 0.01)) tree(w, x, z, rng);
    else if (g === 1 && rng() < 0.006) tree(w, x, z, rng, true);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 6, plank: 46, stone: 50, gold: 8, grain: 10, bread: 14, sausage: 8, fish: 6, wine: 6, coal: 6, leather: 4, skin: 2, axe: 4, spear: 3, bow: 3, shield: 3, jerkin: 4 },
      build: MENU.all,
    });
    village(w, {
      streets: [[18, 46, 41, 46], [30, 46, 30, 52], [22, 52, 37, 52], [30, 40, 30, 46]],
      store: [27, 43],
      buildings: [['woodcutter', 19, 44], ['inn', 22, 43], ['school', 32, 44], ['sawmill', 36, 44], ['quarry', 40, 44],
        ['mill', 22, 50], ['bakery', 25, 50], ['farm', 32, 50], ['pigfarm', 36, 50], ['butcher', 19, 50],
        ['tannery', 24, 38], ['weaponshop', 27, 38], ['armorshop', 32, 38], ['barracks', 35, 37],
        ['watchtower', 40, 38], ['watchtower', 21, 37]],
    });
    folk(w, 20, 4);
    seam(w, 'coal', 16.5, 40.5, 2.7);
    seam(w, 'iron', 46.5, 36.5, 2.5);
    seam(w, 'gold', 20.5, 26.5, 2.4);
    seam(w, 'iron', 43.5, 19.5, 2.4);
    landmark(w, 'ruin', 36, 14, 1.2); landmark(w, 'stones', 44, 50, 0, 3);
    war(w, opts);
    camp(w, { x: EAST.x, z: EAST.z, face: -1.2, name: 'The east camp', leash: 9.5, tents: 6, kind: 'axeman', spoils: { gold: 6, axe: 6, shield: 6, jerkin: 6 }, freed: [['spearman', 6, 3]] }, opts.camps?.[0] || CAMPS[0]);
    camp(w, { x: NORTH.x, z: NORTH.z, face: 0.25, name: 'The north camp', leash: 9.5, tents: 6, kind: 'swordsman', spoils: { gold: 6, sword: 4, ironshield: 4, mail: 6 }, freed: [['axeman', 6, 3]] }, opts.camps?.[1] || CAMPS[1]);
    army(w, opts.army || [['axeman', 8, 4, 35.5, 41.8, Math.PI], ['spearman', 4, 4, 26.5, 41.2, Math.PI], ['bowman', 6, 3, 31.5, 42.2, Math.PI]]);
    w._raidPlan = opts.raids || RAIDS;
    fog(w, opts);
  },
  tick(w) { raids(w, w._raidPlan); },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
export const CAMPS = [
  [['militia', 8, 4, -5, 2.6], ['axeman', 8, 4, 0, 3.4], ['bowman', 6, 6, 0, 1.2], ['scout', 5, 5, 6.5, 2.2]],
  [['swordsman', 6, 3, 0, 3.4], ['pikeman', 4, 4, -4.6, 2.6], ['axeman', 7, 4, 4.6, 2.6], ['crossbowman', 4, 4, 0, 1.2]],
];
