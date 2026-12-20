// IV · The Causeways. A village on firm ground at the edge of a great fen. Raiders live on the far shore, and there
// are only two ways over the water: a causeway to the north-west and another to the north-east. They come by one,
// then the other, then both at once. Watchtowers (new here) and a few soldiers at each causeway will hold them.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rim, rag, path, pool, within, tree, begin, village, folk, war, prop, raids, nextRaid, MENU } from './tools.js';

const HOME = { x: 32.5, z: 42.5, r: 7.5 };
const WEST = 17.5, EAST = 46.5; // where the two causeways cross
const mereZ = (x) => 19.5 + Math.sin(x * 0.13 + 0.4) * 2.2 + Math.sin(x * 0.05 + 2) * 1.4; // the middle of the water, west to east
const WAYS = [[[16, 33], [18.6, 25], [16.2, 17], [17.5, 7]], [[47, 33], [44.8, 25], [47.6, 17], [46.5, 7]]]; // neither runs straight
const POOLS = [[31, 30.5, 3.6, { long: 1.5, turn: 0.2 }], [8, 33, 4.2, { long: 1.3, turn: 1.1 }], [57, 34, 4, { long: 1.4, turn: -0.6 }], [25, 57, 3.5, { long: 1.3, turn: 0.4 }]];
const skerries = (w, x, z) => Math.max(w.blob(x, z, 31.5, 19.5, 2.6), w.blob(x, z, 58.5, 20.5, 2.2), w.blob(x, z, 4.5, 18.5, 2.2), w.blob(x, z, 36.5, 15.5, 1.7));
const FROM_W = [WEST, 9.5], FROM_E = [EAST, 9.5];
const CLEAR = [[HOME.x, HOME.z, HOME.r], [22, 38, 5], [WEST, 28, 4], [EAST, 28, 4], [WEST, 8, 5], [EAST, 8, 5]];

// (set with tools/level-sim.mjs: two towers and a dozen men, well placed, hold all five; the village alone does not)
const W = { from: FROM_W, way: 'north-west' }, E = { from: FROM_E, way: 'north-east' };
const RAIDS = [
  { at: 270, ...W, band: [['militia', 6, 3]] },
  { at: 480, ...E, band: [['axeman', 5, 5], ['bowman', 3, 3]] },
  { at: 700, ...W, band: [['axeman', 6, 3], ['spearman', 4, 4]] },
  { at: 940, ...W, band: [['axeman', 6, 3], ['bowman', 3, 3]], also: [{ ...E, band: [['militia', 6, 3], ['spearman', 3, 3]] }] },
  { at: 1210, ...E, band: [['axeman', 8, 4], ['spearman', 4, 4], ['bowman', 4, 4]], also: [{ ...W, band: [['axeman', 5, 5], ['militia', 6, 3], ['bowman', 3, 3]] }] },
];

export default {
  centre: HOME, inland: true, apron: true,
  height(w, x, z) {
    let h = 0.8 + (fbm(w.nH, x * 0.05 + 3, z * 0.05 + 41, 3) - 0.5) * 1.5;
    h = Math.max(h, 0.45);
    h += w.blob(x, z, 53, 50, 9) * 1.4 + w.blob(x, z, 8, 52, 9) * 1.2; // low hills east and west of the village
    h = lerp(h, 0.85, w.blob(x, z, HOME.x, HOME.z, 19) * 0.93);
    h += rim(w, x, z, 1.4, 9);
    h = lerp(h, 0.6, 1 - smoothstep(6, 11, z + rag(w, x, z, 0.1) * 3)); // the raiders' shore, low and flat
    // the fen: one water from side to side of the map, wide in some places and narrow in others, with bays and
    // spits all along both shores; and reedy pools on the village's side of it
    const d = Math.abs(z - mereZ(x)) - (5.6 + Math.sin(x * 0.11 + 1.3) * 2.1 + Math.sin(x * 0.23) * 1.1) + rag(w, x, z, 0.15) * 3.6 + rag(w, x + 70, z, 0.41) * 1.1;
    const way = Math.max(...WAYS.map((p) => 1 - smoothstep(1.5, 2.9, path(x, z, p) + rag(w, x, z, 0.5) * 0.7)));
    h = lerp(h, lerp(-0.95, 0.42, way), 1 - smoothstep(-1.3, 1.1, d));
    for (const [px, pz, r, o] of POOLS) h = lerp(h, -0.7, pool(w, x, z, px, pz, r, o));
    return h + skerries(w, x, z) * 1.5; // (and a few rocks standing out of the water)
    return h;
  },
  rocky: (w, x, z) => smoothstep(0.25, 0.6, skerries(w, x, z)),
  relief: 0.7,
  forest(w, x, z, f) {
    return f + w.blob(x, z, 10, 44, 10) * 0.36 + w.blob(x, z, 52, 53, 9) * 0.34 + w.blob(x, z, 32, 6, 12) * 0.2 + w.blob(x, z, 4, 8, 9) * 0.3 + w.blob(x, z, 60, 8, 9) * 0.3 +
      (1 - smoothstep(2, 8, Math.min(x, N - x, N - z))) * 0.3;
  },
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z) || g !== 0) return;
    const rk = fbm(w.nR, x * 0.17, z * 0.17, 2);
    const outcrop = Math.hypot(x - 45.5, z - 39.5) < 2.4 || Math.hypot(x - 14.5, z - 37.5) < 1.8; // stone for the quarry, and more to the west
    const open = (x > 12 && x < 52 && z > 26 && z < 40) || (x > 22 && x < 44 && z > 49 && z < 58); // the ground before the causeways, and the plough-land
    if (((w.blob(x, z, 53, 50, 9) > 0.45 && rk > 0.52) || outcrop) && rng() < 0.8) w.addRock(x, z);
    else if ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < (open ? 0.004 : 0.012)) tree(w, x, z, rng);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 4, plank: 38, stone: 40, gold: 6, grain: 8, bread: 10, sausage: 6, fish: 6, wine: 4, leather: 3, axe: 4, shield: 2, jerkin: 2 },
      build: [MENU.leather[0], ['Food', ['mill', 'bakery', 'pigfarm', 'butcher', 'vineyard', 'fishery', 'inn']], MENU.leather[2], ['Town', ['school', 'barracks', 'watchtower']]],
      goods: [['Building', ['log', 'plank', 'stone']], ['Food', ['grain', 'flour', 'bread', 'pig', 'sausage', 'wine', 'fish']],
        ['Materials', ['skin', 'leather', 'gold']], ['Arms', ['axe', 'spear', 'bow', 'shield', 'jerkin']]],
      soldiers: ['militia', 'axeman', 'spearman', 'bowman'],
    });
    village(w, {
      // (three short streets, each set a little further south and east than the last, with lanes between)
      streets: [[17, 39, 30, 39], [27, 43, 45, 43], [22, 49, 39, 49], [28, 39, 28, 43], [33, 43, 33, 49]],
      store: [30, 40],
      buildings: [['woodcutter', 17, 37], ['inn', 20, 36], ['weaponshop', 24, 37],
        ['school', 35, 41], ['sawmill', 39, 41], ['quarry', 43, 41],
        ['mill', 23, 47], ['bakery', 26, 47], ['farm', 29, 47], ['pigfarm', 35, 47]],
    });
    folk(w, 14, 4);
    war(w, opts);
    // where they come from: a camp at the far end of each causeway
    for (const x of [WEST, EAST]) {
      prop(w, 'fire', Math.floor(x), 5); prop(w, 'standard', Math.floor(x), 3);
      prop(w, 'tent', Math.floor(x) - 3, 4, 0.5); prop(w, 'tent', Math.floor(x) + 3, 4, -0.5); prop(w, 'tent', Math.floor(x) - 5, 7, 0.9); prop(w, 'supplies', Math.floor(x) + 4, 7, -0.4);
    }
    w._raidPlan = opts.raids || RAIDS;
  },
  tick(w) { raids(w, w._raidPlan); },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
