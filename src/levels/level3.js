// III · Iron in the Hills. A village in a high valley, the hills round it full of coal and iron, and a band of
// well-armed robbers holding the pass to the north. Leather and wooden shields will not do against mail: the
// village has to mine, smelt and forge before it can march.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rim, ridge, crags, rag, pool, within, tree, begin, village, folk, seam, war, camp, army, fog, find, landmark, raids, nextRaid, MENU } from './tools.js';

const HOME = { x: 21.5, z: 45.5, r: 7 };
const HOLD = { x: 43.5, z: 13.5 };
const SPUR = [[-6, 28], [12, 25], [28, 24]]; // the shoulder of hill north of the village, with the seams in its flank
const EAST = [[66, -4], [59, 18], [57, 40], [62, 60]];
const NORTH = [[-4, 2], [22, 3], [44, 0], [66, 3]];
const TARN = { x: 46.5, z: 49.5 };
const CLEAR = [[HOME.x, HOME.z, HOME.r], [HOLD.x, HOLD.z, 7.5], [16.5, 15.5, 3], [35.5, 25.5, 3]];
// While the village forges, the robbers come down to see what the smoke is: a handful at first, never many (set with
// tools/level-sim.mjs so that the village watch and the first few soldiers in mail see each band off).
const RAIDS = [
  [300, [['militia', 5, 5]]], [560, [['axeman', 4, 4], ['bowman', 2, 2]]], [830, [['axeman', 5, 5], ['swordsman', 2, 2]]],
  ...[1130, 1460, 1790, 2120, 2450, 2780, 3110].map((at) => [at, [['axeman', 4, 4], ['swordsman', 2, 2], ['crossbowman', 1, 1]]]),
].map(([at, band]) => ({ at, band, from: [HOLD.x - 3, HOLD.z + 9], camp: 0, hint: 'Robbers are coming down from the pass', say: 'Robbers from the pass!' }));

export default {
  centre: HOME, inland: true,
  height(w, x, z) {
    let h = 0.9 + (fbm(w.nH, x * 0.05 + 31, z * 0.05 + 17, 3) - 0.5) * 1.7;
    h = Math.max(h, 0.5);
    let m = ridge(w, x, z, SPUR, 9, 4.6) + ridge(w, x, z, EAST, 10, 5.4) + ridge(w, x, z, NORTH, 9, 6.5);
    m += w.blob(x, z, 39, 31, 6.5) * 2.9; // a tor in the mouth of the pass: there is a way round it on either hand
    h += m + crags(w, x, z, m, 1.6, 1.4);
    h = lerp(h, 0.85, w.blob(x, z, HOME.x, HOME.z, 17) * 0.93);
    h = lerp(h, 1.7, w.blob(x, z, HOLD.x, HOLD.z, 11) * 0.93);
    h = lerp(h, -1.0, pool(w, x, z, TARN.x, TARN.z, 6.6, { long: 1.35, turn: 0.7 })); // a tarn under the eastern heights, for the fishers
    return h + rim(w, x, z, 1.4, 9);
  },
  rocky: (w, x, z, h) => smoothstep(2.75, 3.45, h + rag(w, x, z) * 0.9),
  snow: (w, x, z, h) => smoothstep(5.7, 6.8, h + rag(w, x, z, 0.2) * 1.2),
  forest(w, x, z, f) {
    return f + w.blob(x, z, 8, 44, 10) * 0.36 + w.blob(x, z, 30, 57, 9) * 0.3 + w.blob(x, z, 24, 14, 9) * 0.34 + w.blob(x, z, 52, 30, 8) * 0.3 +
      (1 - smoothstep(2, 8, Math.min(x, z, N - x, N - z))) * 0.3;
  },
  scatter(w, x, z, rng) {
    if (within(CLEAR, x, z)) return;
    const h = w.heightAt(x + 0.5, z + 0.5), rk = fbm(w.nR, x * 0.17, z * 0.17, 2);
    const outcrop = Math.hypot(x - 31.5, z - 40.5) < 2.3; // stone within reach of the village quarry
    const open = (x > 27 && x < 50 && z > 17 && z < 42) || (x > 14 && x < 34 && z > 50 && z < 58); // the way up to the pass, and the plough-land
    if (((h > 1.9 && rk > 0.5) || outcrop) && rng() < 0.75) w.addRock(x, z);
    else if ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < (open ? 0.004 : 0.01)) tree(w, x, z, rng, h > 1.7 || z < 22);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 4, plank: 36, stone: 34, gold: 6, grain: 8, bread: 10, sausage: 6, fish: 4, wine: 4, coal: 6, iron: 3, axe: 2, jerkin: 2, shield: 2 },
      build: MENU.iron,
      goods: [['Building', ['log', 'plank', 'stone']], ['Food', ['grain', 'flour', 'bread', 'pig', 'sausage', 'wine', 'fish']],
        ['Materials', ['skin', 'leather', 'coal', 'ore', 'iron', 'gold']], ['Arms', ['axe', 'spear', 'bow', 'shield', 'jerkin', 'sword', 'pike', 'crossbow', 'ironshield', 'mail']]],
      soldiers: ['militia', 'axeman', 'spearman', 'bowman', 'swordsman', 'pikeman', 'crossbowman'],
    });
    village(w, {
      streets: [[11, 45, 33, 45], [22, 45, 22, 51], [15, 51, 29, 51]],
      store: [19, 42],
      buildings: [['woodcutter', 11, 43], ['inn', 14, 42], ['school', 24, 43], ['sawmill', 28, 43], ['quarry', 32, 43],
        ['mill', 15, 49], ['bakery', 18, 49], ['farm', 24, 49], ['barracks', 26, 38]],
    });
    folk(w, 18, 4);
    seam(w, 'coal', 13.5, 36.5, 3.0);
    seam(w, 'iron', 28.5, 32.5, 2.9);
    seam(w, 'coal', 50.5, 38.5, 2.6); // more coal east of the tor, nearer the enemy
    war(w, opts);
    camp(w, { x: HOLD.x, z: HOLD.z, face: 0, name: 'The pass', leash: 9.5, tents: 5 }, opts.garrison || GARRISON);
    army(w, [['axeman', 6, 3, 27.5, 41.5, Math.PI]]); // the village watch, such as it is
    landmark(w, 'ruin', 35, 25, 0.6); // what is left of the tower that once watched the pass
    find(w, { x: 16.5, z: 15.5, give: { iron: 8, coal: 6, sword: 2 }, hintAt: 150,
      hint: 'Shepherds say the old miners left a store of iron in the dell beyond the long ridge, west of the pass',
      say: "The old miners' store: 8 iron, 6 coal and 2 swords are carried home" });
    w._raidPlan = opts.raids || RAIDS;
    fog(w, opts);
  },
  tick(w) { raids(w, w._raidPlan); },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
// Who holds the pass: [kind, men, files, place across the camp, place in front of the fire]. (Set with tools/level-sim.mjs so
// that the twelve soldiers in mail the level asks for, with the village watch, win two times in three when sent straight
// at it; sixteen in mail nearly always do, and no number of men in leather that the village could raise.)
export const GARRISON = [['axeman', 5, 5, -4.2, 2.6], ['swordsman', 3, 3, 0, 3.4], ['pikeman', 3, 3, 4.2, 2.6], ['crossbowman', 3, 3, 0, 1.2]];
