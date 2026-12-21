// The castle sandbox (?demo=castle): Aldermere, a finished castle to look round and add to. An eight-sided outer
// curtain with great towers at its four long corners, three gates, a lower town between the walls with the palace
// in it, and an inner ward round the keep and the chapel. Farms and a mill lie outside the south gate, on the way
// down to the river. Nothing attacks it: the garrison drills, the palace gathers its dues, and the walls can be
// pulled about and built on with everything in the Castle tab.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rim, path, rag, pool, within, tree, begin, folk, war, army, fort, curtain, tilesBetween, MENU } from './tools.js';

const HOME = { x: 32.5, z: 30.5, r: 22 };
const RIVER = [[-6, 57], [12, 55], [26, 57.5], [40, 55.5], [52, 58], [70, 56]];
const CLEAR = [[HOME.x, HOME.z - 1, 21], [32, 46, 9]];
const riverAt = (w, x, z) => path(x, z, RIVER) + rag(w, x, z, 0.25) * 0.9;

// the outer curtain, corner to corner (the four short sides run slantwise)
export const OUTER = [[22, 17], [42, 17], [48, 23], [48, 35], [42, 41], [22, 41], [16, 35], [16, 23]];
export const INNER = [[26, 21], [38, 21], [38, 30], [26, 30]];

export default {
  centre: HOME, inland: true, apron: true,
  cam: { tx: 32, tz: 33, yaw: 0.32, pitch: 0.62, dist: 52 },
  height(w, x, z) {
    let h = 0.9 + (fbm(w.nH, x * 0.05 + 61, z * 0.05 + 23, 3) - 0.5) * 1.5;
    h = Math.max(h, 0.5);
    // hills to the north and west, crags in the north-east
    h += w.blob(x, z, 6, 8, 16) * 2.4 + w.blob(x, z, 58, 6, 13) * 3.0 + w.blob(x, z, 60, 30, 9) * 1.6;
    // the castle's own rise: a broad flat top, and the gentle slope down to the water meadows
    h = lerp(h, 1.7, w.blob(x, z, HOME.x, HOME.z - 1, 30) * 0.96);
    h = lerp(h, 0.95, w.blob(x, z, 32, 49, 13) * 0.9);
    h += rim(w, x, z, 1.3, 8);
    h = lerp(h, -0.85, 1 - smoothstep(1.3, 3.4, riverAt(w, x, z)));
    return lerp(h, -0.8, pool(w, x, z, 55.5, 47.5, 5.2, { long: 1.3, turn: 0.5 })); // the mere east of the mill
  },
  rocky: (w, x, z) => smoothstep(1.7, 2.4, w.blob(x, z, 58, 6, 13) * 3.0 + rag(w, x, z) * 0.7),
  forest(w, x, z, f) {
    return f + w.blob(x, z, 7, 34, 10) * 0.32 + w.blob(x, z, 9, 10, 12) * 0.3 + w.blob(x, z, 44, 7, 9) * 0.26 + w.blob(x, z, 57, 38, 8) * 0.24 + w.blob(x, z, 12, 50, 8) * 0.22 +
      (1 - smoothstep(2, 7, Math.min(x, N - x, z))) * 0.25;
  },
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z)) return;
    const rk = fbm(w.nR, x * 0.17, z * 0.17, 2), crag = w.blob(x, z, 58, 6, 13), h = w.heightAt(x + 0.5, z + 0.5);
    const outcrop = Math.hypot(x - 52.5, z - 20.5) < 2.4;
    const open = x > 20 && x < 46 && z > 42 && z < 54;
    if (((crag > 0.35 && rk > 0.45) || outcrop) && rng() < 0.75) w.addRock(x, z);
    else if (g === 0 && ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < (open ? 0.004 : 0.012))) tree(w, x, z, rng, h > 2.4);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 12, plank: 80, stone: 120, gold: 20, grain: 16, flour: 4, bread: 20, sausage: 12, fish: 10, wine: 12, coal: 10, iron: 8, leather: 6,
        axe: 4, spear: 4, bow: 4, shield: 4, jerkin: 6, sword: 4, pike: 2, crossbow: 2, ironshield: 4, mail: 4 },
      build: MENU.castle,
    });
    // streets first: the town between the walls, the avenue from the south gate up to the inner gate, the lane down to the river
    for (const s of [[18, 36, 46, 36], [19, 39, 45, 39], [32, 31, 32, 50], [17, 28, 25, 28], [39, 28, 47, 28], [25, 28, 25, 36], [39, 28, 39, 36], [32, 27, 32, 29], [22, 46, 44, 46], [29, 26, 29, 28], [29, 28, 32, 28]]) w.street(...s);
    // the great towers at the four long corners, and the keep: the walls run up to them
    for (const [x, z] of [[21, 16], [42, 16], [42, 41], [21, 41]]) fort(w, 'bastion', x, z);
    const keep = fort(w, 'keep', 31, 23);
    curtain(w, OUTER, { gates: [[32, 41], [48, 28], [16, 28]], towers: [[31, 41], [33, 41], [48, 23], [48, 35], [16, 35], [16, 23], [27, 17], [37, 17], [48, 27], [48, 29], [16, 27], [16, 29], [26, 41], [38, 41]] });
    curtain(w, INNER, { gates: [[32, 30]], towers: [[26, 21], [38, 21], [38, 30], [26, 30]] });
    // a palisade round the hamlet below the south gate, open where the lanes come through
    for (const run of [[[20, 43], [20, 51], [24, 53]], [[46, 43], [46, 51], [42, 53]], [[26, 53], [30, 53]], [[34, 53], [40, 53]]])
      for (let i = 0; i + 1 < run.length; i++) for (const [x, z] of tilesBetween(run[i], run[i + 1])) if (!w.buildingAt(x, z) && !w.road[w.idx(x, z)]) fort(w, 'palisade', x, z);
    w.store = w.found('storehouse', 27, 33);
    for (const [type, x, z] of [
      ['palace', 20, 33], ['barracks', 34, 33], ['inn', 41, 33],
      ['armorsmith', 21, 37], ['weaponsmith', 24, 37], ['school', 27, 37], ['stables', 40, 37],
      ['townhall', 20, 25], ['market', 41, 25],
      ['chapel', 28, 24],
      ['farm', 24, 44], ['farm', 28, 44], ['mill', 35, 44], ['bakery', 38, 44], ['woodcutter', 41, 44],
    ]) w.found(type, x, z);
    folk(w, 14, 4);
    war(w, opts);
    army(w, opts.army || [
      ['swordsman', 8, 4, 36.5, 38.2, 0], ['pikeman', 8, 4, 33.9, 38.2, 0], ['crossbowman', 6, 6, 35.2, 40.1, 0],
      ['bowman', 6, 6, 29.5, 28.9, 0], ['knight', 4, 4, 43.5, 30.5, -Math.PI / 2],
    ]);
  },
};
