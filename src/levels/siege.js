// The siege sandbox (?demo=siege): Ravenscar. The enemy's castle stands on a headland with the sea on three
// sides and crags along both shores, so the only way at it is across the neck: a curtain wall with a gatehouse
// between two great towers, an inner ward behind that, and the keep on the height. Your army is drawn up before
// it with catapults and rams, and nothing else to think about: no village, nothing to build. Knock down the
// towers that cover the gate, break in, beat the garrison and pull down the keep. ("Auto-siege" has the game
// command your side as well, to watch how it goes.)
import { N } from '../world.js';
import { fbm, lerp, smoothstep, edge, crags, rag, within, tree, begin, war, army, fort, curtain, prop } from './tools.js';

const CAMP = { x: 32.5, z: 49.5, r: 8 };
const HEAD = { x: 32.5, z: 16.5 };
const SHORE = [[17, 22, 6.5, 4.2], [48, 22, 6.5, 4.2], [14, 12, 6, 3.6], [51, 12, 6, 3.6], [8, 44, 6, 3.2], [57, 46, 6, 3.2]];
const CLEAR = [[HEAD.x, HEAD.z + 3, 15.5], [CAMP.x, CAMP.z - 3, 14], [32, 34, 9]];
const cragsAt = (w, x, z) => SHORE.reduce((m, [cx, cz, r, h]) => m + w.blob(x, z, cx, cz, r) * h, 0);

export const OUTER = [[19, 25], [25, 31], [39, 31], [45, 25]];
export const INNER = [[26, 11], [38, 11], [38, 21], [26, 21]];

export default {
  centre: CAMP,
  cam: { tx: 32, tz: 36, yaw: 0.22, pitch: 0.6, dist: 54 },
  // what it asks of the player, as a level does (main.js hangs the goals board and the victory board on this)
  level: {
    n: '', name: 'The Siege of Ravenscar', march: true, scenario: 'siege',
    brief: "Ravenscar is his, and yours to take.\nCatapults out-range his towers: break\nthe ones that cover the gate, and then\nbring up the rams, and storm with your men.\nChoose squads, then click a tower, gate or wall\nto send them at it, till the keep shall fall.",
    goals: [{ camp: 0 }, { fall: 'keep', name: "Ravenscar's keep" }],
    end: 'Ravenscar has fallen. Reload the page to lay the siege again.',
  },
  height(w, x, z) {
    let h = 1.0 + (fbm(w.nH, x * 0.05 + 3, z * 0.05 + 77, 3) - 0.5) * 1.4;
    h = Math.max(h, 0.55);
    const m = cragsAt(w, x, z);
    h += m + crags(w, x, z, m, 1.5, 1.2);
    h = lerp(h, 2.1, w.blob(x, z, HEAD.x, HEAD.z + 2, 19) * 0.95); // the headland stands high
    h = lerp(h, 2.9, w.blob(x, z, HEAD.x, HEAD.z - 1, 9) * 0.9); // and the keep's own mound higher
    h = lerp(h, 1.0, w.blob(x, z, CAMP.x, CAMP.z - 2, 18) * 0.9);
    // the sea all round: the headland runs out into it northward
    // (north of the neck the land is no wider than the crags that guard its shores)
    const half = lerp(19.5, 34, smoothstep(26, 36, z)), side = half - Math.abs(x - 32.5) + rag(w, x, z, 0.2) * 2.5;
    const e = Math.min(edge(w, x, z, 5) + w.blob(x, z, HEAD.x, HEAD.z - 6, 16) * 3, side * 1.6);
    return lerp(-1.7, h, smoothstep(1.5, 7, e));
  },
  rocky: (w, x, z) => smoothstep(1.5, 2.2, cragsAt(w, x, z) + rag(w, x, z) * 0.6),
  dry: (w, x, z) => Math.max(w.blob(x, z, 32, 37, 11), w.blob(x, z, 32, 48, 15)) * 0.95 * smoothstep(0.34, 0.56, fbm(w.nF, x * 0.09 + 1, z * 0.09 + 6, 2) + 0.16), // the ground before the walls, and under the camp, is trampled bare
  forest(w, x, z, f) { return f + w.blob(x, z, 10, 56, 10) * 0.32 + w.blob(x, z, 54, 56, 10) * 0.32 + w.blob(x, z, 8, 32, 7) * 0.2 + w.blob(x, z, 56, 33, 7) * 0.2; },
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z)) return;
    const rk = fbm(w.nR, x * 0.17, z * 0.17, 2), m = cragsAt(w, x, z);
    if (m > 0.5 && rk > 0.45 && rng() < 0.7) w.addRock(x, z);
    else if (g === 0 && ((w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < 0.008)) tree(w, x, z, rng, z < 30);
  },
  setup(w, opts = {}) {
    begin(w, { stock: {}, build: [], goods: [] });
    const B = war(w, opts);
    // --- Ravenscar: the great towers and the keep first, then the walls that run between them
    fort(w, 'bastion', 24, 30, 1); fort(w, 'bastion', 39, 30, 1);
    fort(w, 'keep', 31, 13, 1);
    curtain(w, OUTER, { team: 1, closed: false, gates: [[32, 31]], towers: [[31, 31], [33, 31], [21, 27], [43, 27]] });
    curtain(w, INNER, { team: 1, gates: [[32, 21]], towers: [[26, 21], [38, 21], [26, 11], [38, 11]] });
    for (const [type, x, z] of [['barracks', 22, 21], ['chapel', 28, 16], ['palace', 40, 15], ['weaponsmith', 28, 24], ['inn', 34, 24], ['stables', 39, 21]]) fort(w, type, x, z, 1);
    const hold = B.addCamp({ x: 32.5, z: 26.5, leash: 8.5, alarm: 0, name: 'The garrison', kind: 'swordsman', n0: 0 });
    for (const [kind, n, cols, x, z] of opts.garrison || GARRISON) B.post(1, kind, n, x, z, 0, cols, hold);
    // --- the besiegers' camp, and the army drawn up in front of it
    for (const [kind, x, z, rot] of [['tent', 26, 53, 0.3], ['tent', 29, 55, 0.1], ['tent', 35, 55, -0.1], ['tent', 38, 53, -0.3], ['tent', 23, 50, 0.5], ['tent', 41, 50, -0.5], ['fire', 32, 54, 0], ['supplies', 30, 52, 0.4], ['supplies', 34, 52, -0.6], ['supplies', 21, 47, 0.2], ['stakes', 18, 42, 0.1], ['stakes', 46, 42, -0.1]]) prop(w, kind, x, z, rot);
    army(w, opts.army || HOST);
  },
};
// His garrison: [kind, men, files, x, z]. And the host before the walls: [kind, men, files, x, z, facing].
export const GARRISON = [
  ['swordsman', 8, 4, 29.5, 27.5], ['swordsman', 8, 4, 35.5, 27.5], ['pikeman', 8, 4, 32.5, 28.4], ['axeman', 10, 5, 32.5, 25.5],
  ['crossbowman', 8, 8, 28.5, 29.6], ['crossbowman', 8, 8, 36.5, 29.6], ['bowman', 8, 8, 32.5, 22.6], ['knight', 4, 4, 24.5, 26.5],
];
export const HOST = [
  ['swordsman', 12, 6, 29.5, 43.5, Math.PI], ['swordsman', 12, 6, 35.5, 43.5, Math.PI], ['axeman', 12, 6, 23.5, 44.2, Math.PI], ['pikeman', 10, 5, 41.5, 44.2, Math.PI],
  ['spearman', 10, 5, 32.5, 45.6, Math.PI], ['bowman', 12, 6, 27.5, 46.6, Math.PI], ['crossbowman', 10, 5, 37.5, 46.6, Math.PI], ['knight', 6, 6, 46.5, 46.5, Math.PI],
  ['catapult', 2, 2, 28.5, 49.2, Math.PI], ['catapult', 2, 2, 36.5, 49.2, Math.PI], ['ram', 2, 2, 32.5, 48.4, Math.PI],
];
