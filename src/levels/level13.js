// XIII · The Black Keep. The last of the castle levels turns it round: this time the castle is his. It stands on
// the moor in the north-east, eight-sided, with two great towers on its front, a garrison inside and the keep in
// the middle of it. Between it and the village runs the river, and where the road fords it he has walled the pass
// from crag to crag and set a gate in the wall. There is a second ford far down river, unwatched, and a long way
// round. He raids the village for as long as the castle is manned. Arrows do nothing to a wall: it takes rams and
// catapults from the siege workshop, and soldiers enough to keep his men off them while they work.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rim, path, crags, rag, pool, within, tree, begin, village, folk, seam, war, army, fog, raids, nextRaid, fort, curtain, find, landmark, MENU } from './tools.js';

const HOME = { x: 14.5, z: 49.5, r: 8 };
const RIVER = [[-6, 22], [9, 27], [21, 34], [33, 38.5], [45, 45.5], [57, 50], [70, 53]];
const FORDS = [[27, 36.5], [54, 49]];
const PASS = { x: 30.5, z: 29.5 }, KEEP = { x: 46.5, z: 15.5 };
const KNOLLS = [[19.5, 26.5, 7, 3.8], [41.5, 32.5, 8, 3.9], [40.5, 39.5, 4.5, 3.6], [5, 12, 7, 3.4], [61, 36, 5, 3.0], [26, 8, 6, 3.2], [36, 58, 6, 3.2], [60, 60, 6, 3.0]];
const CLEAR = [[HOME.x, HOME.z, 9], [PASS.x, PASS.z, 6.5], [KEEP.x, KEEP.z, 13.5], [27, 36.5, 5], [54, 49, 5]];
const knolls = (w, x, z) => KNOLLS.reduce((m, [cx, cz, r, h]) => m + w.blob(x, z, cx, cz, r) * h, 0);
const riverAt = (w, x, z) => path(x, z, RIVER) + rag(w, x, z, 0.25) * 0.9;

// his castle, corner to corner, and the wall across the pass
export const CASTLE = [[40, 6], [52, 6], [57, 11], [57, 19], [52, 24], [40, 24], [35, 19], [35, 11]];
export const BARRIER = [[23, 29], [37, 29]];
const GATE = [46.5, 27.5];
// (set with tools/level-sim.mjs: a patient bot takes the pass in a quarter of an hour and the castle in an hour
// and a quarter, storming it only when its catapults have every tower down that they can reach)
// He raids by the pass for as long as he holds it. When it is taken from him he
// sends a host to take it back, once; after that he keeps to his walls, and the siege is the player's to lay.
const RAIDS = [
  { at: 420, band: [['axeman', 8, 4], ['bowman', 4, 4]] },
  { at: 780, band: [['axeman', 10, 5], ['spearman', 6, 3], ['bowman', 6, 3]] },
  { at: 1160, band: [['swordsman', 6, 3], ['axeman', 10, 5], ['crossbowman', 6, 3], ['ram', 1, 1]], say: 'A host from the Black Keep, with a ram for your doors!' },
  ...[1560, 1960, 2360].map((at, i) => ({ at, band: [['swordsman', 8, 4], ['axeman', 10, 5], ['crossbowman', 6, 3], ['scout', 4, 4], ...(i % 2 ? [['ram', 1, 1]] : [])] })),
].map((r) => ({ ...r, from: GATE, camp: 0, way: 'Black Keep, by the pass' }));
export const ANSWER = [['knight', 4, 4], ['swordsman', 10, 5], ['axeman', 10, 5], ['crossbowman', 6, 3]];

export default {
  centre: HOME, inland: true,
  height(w, x, z) {
    let h = 0.95 + (fbm(w.nH, x * 0.05 + 47, z * 0.05 + 11, 3) - 0.5) * 1.6;
    h = Math.max(h, 0.5);
    const m = knolls(w, x, z);
    h += m + crags(w, x, z, m, 1.5, 1.1);
    h += w.blob(x, z, KEEP.x, KEEP.z, 26) * 1.3; // the moor rises to his castle
    h = lerp(h, 0.9, w.blob(x, z, HOME.x, HOME.z, 17) * 0.93);
    h = lerp(h, 2.2, w.blob(x, z, KEEP.x, KEEP.z, 16) * 0.96);
    h = lerp(h, 1.15, w.blob(x, z, PASS.x, PASS.z, 8) * 0.85);
    h += rim(w, x, z, 1.3, 8);
    h = lerp(h, -0.7, pool(w, x, z, 58.5, 42.5, 3.6, { long: 1.5, turn: 0.9 })); // the mere above the lower ford
    const fd = Math.min(...FORDS.map(([fx, fz]) => Math.hypot(x - fx, z - fz)));
    const bed = lerp(-0.9, 0.13, 1 - smoothstep(2.2, 4.0, fd));
    return lerp(h, bed, 1 - smoothstep(1.2, 3.3, riverAt(w, x, z)));
  },
  rocky: (w, x, z) => smoothstep(1.5, 2.2, knolls(w, x, z) + rag(w, x, z) * 0.6),
  // the moor round his castle is grazed and trampled bare
  dry: (w, x, z) => w.blob(x, z, KEEP.x, KEEP.z + 3, 22) * 0.95 * smoothstep(0.36, 0.58, fbm(w.nF, x * 0.08 + 5, z * 0.08 + 2, 2) + 0.14),
  forest(w, x, z, f) {
    return f + w.blob(x, z, 6, 58, 10) * 0.34 + w.blob(x, z, 26, 50, 8) * 0.26 + w.blob(x, z, 8, 36, 8) * 0.26 + w.blob(x, z, 46, 56, 9) * 0.26 + w.blob(x, z, 14, 16, 9) * 0.3 +
      (1 - smoothstep(2, 7, Math.min(x, N - x, N - z))) * 0.25 - w.blob(x, z, KEEP.x, KEEP.z, 20) * 0.3;
  },
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z)) return;
    const rk = fbm(w.nR, x * 0.17, z * 0.17, 2), m = knolls(w, x, z), h = w.heightAt(x + 0.5, z + 0.5);
    const outcrop = Math.hypot(x - 24.5, z - 46.5) < 2.4;
    const open = (x > 6 && x < 24 && z > 53 && z < 61) || Math.hypot(x - KEEP.x, z - KEEP.z) < 19 || (x > 24 && x < 37 && z > 30 && z < 44);
    if (((m > 0.5 && rk > 0.45) || outcrop) && rng() < 0.75) w.addRock(x, z);
    else if (g === 0 && ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < (open ? 0.003 : 0.01))) tree(w, x, z, rng, h > 2.2 || z < 12);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 8, plank: 70, stone: 90, gold: 14, grain: 14, bread: 22, sausage: 12, fish: 8, wine: 8, coal: 14, ore: 6, iron: 10, leather: 4, skin: 2,
        axe: 4, spear: 3, bow: 4, shield: 4, jerkin: 6, sword: 4, pike: 2, crossbow: 2, ironshield: 4, mail: 6 },
      build: MENU.castle,
    });
    seam(w, 'coal', 5.5, 40.5, 2.5); seam(w, 'iron', 10.5, 40.5, 2.4); seam(w, 'iron', 27.5, 56.5, 2.5); seam(w, 'gold', 31.5, 51.5, 2.2);
    village(w, {
      streets: [[4, 50, 30, 50], [5, 44, 26, 44], [4, 56, 24, 56], [15, 42, 15, 56]],
      store: [11, 47],
      buildings: [
        ['woodcutter', 4, 48], ['inn', 7, 47], ['school', 17, 48], ['sawmill', 21, 48], ['quarry', 25, 48],
        ['mill', 8, 54], ['bakery', 11, 54], ['farm', 17, 54], ['farm', 21, 54],
        ['tannery', 6, 42], ['weaponshop', 9, 42], ['armorshop', 12, 42], ['barracks', 17, 41], ['pigfarm', 21, 42], ['butcher', 25, 42],
        ['coalmine', 5, 40], ['ironmine', 10, 40], ['smelter', 16, 38], ['weaponsmith', 19, 38], ['armorsmith', 22, 38],
        // (engines are timber: a second woodcutter by the east wood, and a second saw)
        ['woodcutter', 28, 48], ['sawmill', 4, 54],
      ],
    });
    folk(w, 20, 5);
    landmark(w, 'stones', 9, 20, 0.3, 3); landmark(w, 'ruin', 50, 37, 0.5);
    const B = war(w, opts);
    // --- the wall across the pass above the upper ford, crag to crag, with its gate and two towers
    curtain(w, BARRIER, { team: 1, closed: false, gates: [[30, 29]], towers: [[29, 29], [31, 29], [25, 29], [36, 29]] });
    const pass = B.addCamp({ x: PASS.x, z: PASS.z - 3, leash: 7.5, alarm: 0, name: 'The pass gate', kind: 'spearman', n0: 0, spoils: { iron: 8, plank: 16, stone: 20 } });
    for (const [kind, n, cols, dx, dz] of opts.camps?.[0] || HOSTS[0]) B.post(1, kind, n, PASS.x + dx, PASS.z - 3 + dz, 0, cols, pass);
    // --- the Black Keep
    fort(w, 'bastion', 39, 23, 1); fort(w, 'bastion', 52, 23, 1);
    fort(w, 'keep', 45, 10, 1);
    curtain(w, CASTLE, { team: 1, gates: [[46, 24], [35, 15]], towers: [[45, 24], [47, 24], [35, 11], [35, 19], [57, 11], [57, 19], [46, 6]] });
    for (const [type, x, z] of [['barracks', 38, 10], ['chapel', 52, 10], ['palace', 49, 16], ['stables', 38, 17], ['weaponsmith', 42, 18]]) fort(w, type, x, z, 1);
    const hold = B.addCamp({ x: KEEP.x, z: KEEP.z + 3.5, leash: 9.5, alarm: 0, name: 'The garrison', kind: 'swordsman', n0: 0 });
    for (const [kind, n, cols, dx, dz] of opts.camps?.[1] || HOSTS[1]) B.post(1, kind, n, KEEP.x + dx, KEEP.z + 3.5 + dz, 0, cols, hold);
    army(w, opts.army || [['axeman', 8, 4, 21.5, 45.5, Math.PI], ['spearman', 6, 3, 25.2, 45.4, Math.PI], ['bowman', 8, 4, 21.5, 46.9, Math.PI], ['swordsman', 6, 3, 18.2, 45.5, Math.PI]]);
    find(w, { x: 56.5, z: 53.5, kind: 'supplies', give: { iron: 6, plank: 12 }, say: 'A wrecked supply train by the lower ford: six iron and twelve planks, enough for another engine', hint: 'Carters say a supply train of his was lost by the lower ford, far down river', hintAt: 300 });
    w._raidPlan = opts.raids || RAIDS;
    w._answer = opts.answer || ANSWER;
    fog(w, opts);
  },
  tick(w) {
    raids(w, w._raidPlan);
    const B = w.battle, sc = w.script;
    if (!sc.answer && !B.campLeft(B.camps[0])) {
      sc.answer = w.clock + 100;
      if (B.campLeft(B.camps[1])) w.note('The Black Keep is mustering to take the pass back', GATE[0], GATE[1], 'warn'); else sc.answer = 1;
    }
    if (sc.answer > 1 && w.clock >= sc.answer) {
      sc.answer = 1;
      if (B.campLeft(B.camps[1])) { B.raid(w._answer, { x: GATE[0], z: GATE[1] }, { x: PASS.x, z: PASS.z + 2 }); w.note('His host is marching on the pass!', GATE[0], GATE[1], 'alarm'); }
    }
  },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
// Who holds the pass gate, and the castle: [kind, men, files, place across, place in front of the middle]
export const HOSTS = [
  [['spearman', 8, 4, -3.2, -0.5], ['axeman', 10, 5, 3.2, -0.5], ['swordsman', 6, 3, 0, -1.6], ['bowman', 8, 8, 0, 1.6]],
  [['swordsman', 8, 4, -3.6, 1.2], ['swordsman', 8, 4, 3.6, 1.2], ['pikeman', 8, 4, 0, 2.6], ['crossbowman', 8, 8, -4.6, 3.7], ['crossbowman', 8, 8, 4.6, 3.7], ['axeman', 8, 4, 0, 0], ['knight', 4, 4, -7.4, -1.6], ['bowman', 6, 6, 0, 3.9]],
];
