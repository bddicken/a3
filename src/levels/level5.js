// V · The Dry Marches. High, bare country with not a drop of standing water: dust and stone, and grass only in
// the hollows. Horsemen camp in the north-east and ride down to burn whatever stands furthest out. There is gold
// in the eastern scarp (new here: the gold mine, the mint, the market and the stables), and open ground made for riders.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rim, ridge, crags, rag, within, tree, begin, village, folk, seam, war, camp, army, fog, find, landmark, raids, nextRaid, MENU } from './tools.js';

const HOME = { x: 19.5, z: 43.5, r: 8.5 };
const CAMP = { x: 47.5, z: 14.5 };
// the hollows where grass and trees grow: the village's own, one to the south-east, a small one up by the old road
const DELLS = [[HOME.x, HOME.z + 2, 14], [41, 53, 9], [14, 17, 7], [36, 30, 5]];
const TORS = [[30, 24, 5.4, 2.9], [9, 28, 5.2, 2.8], [52, 31, 5, 2.7], [33, 43, 3.8, 2.6], [24, 8, 5.2, 2.8], [58, 52, 5, 3.2], [43, 3, 4, 2.6], [6, 56, 4.5, 2.6]]; // [x, z, radius, height]
const SCARP = [[66, 36], [56, 41], [50, 49], [52, 62]]; // the eastern scarp, gold at its foot
const CLEAR = [[HOME.x, HOME.z, HOME.r], [CAMP.x, CAMP.z, 7.5], [42.5, 53.5, 2.5], [37.5, 29.5, 4]];
// how good the ground is: one in the hollows, and here and there in patches between them; nothing out on the open down
const green = (w, x, z) => {
  const wx = x + rag(w, x, z, 0.11) * 7, wz = z + rag(w, z, x, 0.11) * 7; // (no hollow is a round one)
  let g = smoothstep(0.5, 0.62, fbm(w.nF, x * 0.075 + 31, z * 0.075 + 12, 3)) * 0.75;
  for (const [cx, cz, r] of DELLS) g = Math.max(g, w.blob(wx, wz, cx, cz, r));
  return g;
};
// the tors are heaps of broken rock more than they are hills: low, wide, and no two alike
const hills = (w, x, z) => {
  const wx = x + rag(w, x, z, 0.16) * 5, wz = z + rag(w, z, x, 0.16) * 5;
  let m = ridge(w, x, z, SCARP, 7, 4.2);
  for (const [cx, cz, r, hh] of TORS) m += w.blob(wx, wz, cx, cz, r) * hh;
  return m;
};

// (set with tools/level-sim.mjs) Riders come out of the camp every few minutes for as long as it stands.
const RAIDS = [
  [330, [['scout', 3, 3]]], [570, [['scout', 4, 4]]], [810, [['scout', 4, 4], ['bowman', 3, 3]]], [1050, [['scout', 5, 5], ['axeman', 3, 3]]],
  [1300, [['scout', 6, 3], ['axeman', 4, 4]]], [1570, [['scout', 6, 3], ['axeman', 5, 5], ['bowman', 3, 3]]], [1860, [['scout', 8, 4], ['axeman', 6, 3], ['bowman', 4, 4]]],
  [2160, [['scout', 8, 4], ['axeman', 8, 4], ['bowman', 5, 5]]], [2480, [['scout', 8, 4], ['axeman', 8, 4], ['spearman', 5, 5], ['bowman', 5, 5]]],
  [2800, [['scout', 10, 5], ['axeman', 8, 4], ['spearman', 6, 3], ['bowman', 6, 3]]], [3150, [['scout', 10, 5], ['axeman', 10, 5], ['spearman', 6, 3], ['bowman', 6, 3]]],
].map(([at, band]) => ({ at, band, from: [CAMP.x - 5, CAMP.z + 8], camp: 0, hint: 'Riders are saddling up at the camp', say: 'Riders are coming down from the north-east!' }));

export default {
  centre: HOME, inland: true,
  height(w, x, z) {
    // long swells of open down, higher and rougher than the valleys of the earlier levels
    let h = 1.25 + (fbm(w.nH, x * 0.04 + 61, z * 0.04 + 23, 3) - 0.5) * 2.6;
    h = Math.max(h, 0.55);
    const m = hills(w, x, z);
    h += m + crags(w, x, z, m, 1.3, 1.1);
    h = lerp(h, 0.85, w.blob(x, z, HOME.x, HOME.z, 16) * 0.93);
    h = lerp(h, 1.5, w.blob(x, z, CAMP.x, CAMP.z, 11) * 0.93);
    return h + rim(w, x, z, 1.5, 9);
  },
  rocky: (w, x, z, h) => smoothstep(1.35, 2.0, hills(w, x, z) + rag(w, x, z) * 0.8),
  rock: ['#86745c', '#a8977c'], // warm sandstone, not the grey of the mountains
  dry: (w, x, z) => 1 - smoothstep(0.14, 0.52, green(w, x, z) + rag(w, x, z, 0.3) * 0.22),
  forest: (w, x, z, f) => f * 0.5 + smoothstep(0.3, 0.8, green(w, x, z)) * 0.31,
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z)) return;
    const rk = fbm(w.nR, x * 0.17, z * 0.17, 2), m = hills(w, x, z);
    const outcrop = Math.hypot(x - 33.5, z - 36.5) < 2.2;
    const open = x > 16 && x < 31 && z > 49 && z < 58; // the plough-land south of the village
    // stone lies about everywhere on the bare ground, thickest round the tors
    if (((m > 0.5 && rk > 0.45) || outcrop || (g === 1 && rk > 0.62 && rng() < 0.3)) && rng() < 0.75) w.addRock(x, z);
    else if (g === 0 && ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < 0.01)) tree(w, x, z, rng);
    else if (g === 1 && rng() < 0.004) tree(w, x, z, rng, true); // a lone pine out on the down
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 4, plank: 34, stone: 40, gold: 4, grain: 10, bread: 12, sausage: 6, wine: 4, coal: 4, leather: 2, axe: 2, spear: 3, jerkin: 3 },
      build: [MENU.all[0], ['Food', ['mill', 'bakery', 'pigfarm', 'butcher', 'vineyard', 'inn']], MENU.all[2], MENU.all[3], ['Town', ['school', 'barracks', 'watchtower', 'market']]],
    });
    village(w, {
      // (one street all the way round a green, the houses looking in on it from the north and out over the plough-land to the south)
      streets: [[9, 40, 32, 40], [9, 49, 29, 49], [9, 40, 9, 49], [29, 40, 29, 49]],
      store: [17, 37],
      buildings: [['woodcutter', 10, 38], ['inn', 13, 37], ['school', 21, 38], ['sawmill', 25, 38], ['quarry', 30, 38],
        ['tannery', 11, 47], ['mill', 14, 47], ['bakery', 17, 47], ['farm', 21, 47], ['barracks', 25, 46]],
    });
    folk(w, 18, 4);
    seam(w, 'coal', 12.5, 33.5, 2.8);
    seam(w, 'iron', 27.5, 29.5, 2.8);
    seam(w, 'gold', 47.5, 42.5, 3.0); // under the scarp, out where the riders come by
    seam(w, 'coal', 40.5, 22.5, 2.4);
    war(w, opts);
    camp(w, { x: CAMP.x, z: CAMP.z, face: -0.6, name: "The riders' camp", leash: 10, tents: 6, kind: 'scout' }, opts.garrison || GARRISON);
    army(w, [['spearman', 6, 3, 15.5, 43.5, Math.PI], ['axeman', 4, 4, 22.5, 43.5, Math.PI]]); // drawn up on the green
    landmark(w, 'stones', 37, 29, 0.3, 3);
    find(w, { x: 42.5, z: 53.5, kind: 'cart', give: { gold: 6, wine: 6, leather: 4 }, hintAt: 200,
      hint: "A trader's wagons were left in the hollow to the south-east when the riders came",
      say: "The trader's wagons: 6 gold, 6 wine and 4 leather are carried home" });
    w._raidPlan = opts.raids || RAIDS;
    fog(w, opts);
  },
  tick(w) { raids(w, w._raidPlan); },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
export const GARRISON = [['scout', 4, 4, -6.5, 2.2], ['scout', 4, 4, 6.5, 2.2], ['axeman', 6, 3, -2.4, 3.2], ['spearman', 5, 5, 2.4, 3.4], ['bowman', 5, 5, 0, 1.2]];
