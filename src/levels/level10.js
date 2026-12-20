// X · The Warlord's Hold. The last and the largest. A river cuts the country in two: the village in the
// south-west, and beyond the water everything that is his. A camp sits on the far bank of the upper ford, his
// horsemen out on the eastern plain watch the lower one, and on a crag-ringed hill under the snow line in the
// north-east stands the hold itself, with more men in it than the rest together. All three raid the village for
// as long as they stand. It will take every trade and the largest army yet to end it.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rim, ridge, crags, path, rag, within, tree, begin, village, folk, seam, war, camp, army, fog, landmark, raids, nextRaid, MENU } from './tools.js';

const HOME = { x: 14.5, z: 49.5, r: 7.5 };
const RIVER = [[-6, 21], [10, 25], [22, 30], [34, 39], [46, 43], [58, 45], [70, 49]];
const FORDS = [[22, 30], [46, 43]];
const FORD = { x: 26.5, z: 22.5 }, HORSE = { x: 54.5, z: 33.5 }, HOLD = { x: 45.5, z: 12.5 };
const RING = 10.5; // the crags round the hold stand this far out from it, with a gate to the south and another to the west
const NORTH = [[-4, 1], [16, 2], [30, 0]];
const CLEAR = [[HOME.x, HOME.z, HOME.r], [FORD.x, FORD.z, 7], [HORSE.x, HORSE.z, 7.5], [HOLD.x, HOLD.z, 9]];
const TORS = [[36, 26, 4, 3.2], [8, 12, 5, 3.4], [58, 57, 6, 3.6], [34, 58, 4.5, 3.0], [61, 20, 4.5, 3.2]];
const hills = (w, x, z) => {
  let m = ridge(w, x, z, NORTH, 8, 6.4);
  for (const [cx, cz, r, hh] of TORS) m += w.blob(x, z, cx, cz, r) * hh;
  // the ring of crag round the hold, open at its two gates
  const dx = x - HOLD.x, dz = z - HOLD.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
  const gate = Math.max(1 - smoothstep(0.2, 0.42, Math.abs(a)), 1 - smoothstep(0.2, 0.42, Math.abs(a + Math.PI / 2)));
  m += (1 - smoothstep(1.4, 3.6, Math.abs(d - RING) + rag(w, x, z, 0.3) * 1.2)) * 4.4 * (1 - gate);
  return m;
};
const riverAt = (w, x, z) => path(x, z, RIVER) + rag(w, x, z, 0.25) * 1.1;

// (set with tools/level-sim.mjs) Each of the three raids on its own clock for as long as it stands.
const band = (from, camp, say, list) => list.map(([at, b]) => ({ at, band: b, from, camp, say }));
const RAIDS = [
  ...band([FORD.x - 3, FORD.z + 5], 0, null, [
    [300, [['axeman', 6, 3]]], [600, [['axeman', 6, 3], ['bowman', 4, 4]]], [900, [['axeman', 8, 4], ['spearman', 4, 4], ['bowman', 4, 4]]],
    ...[1220, 1560, 1900, 2240, 2580, 2920, 3260, 3600, 3940, 4280].map((at) => [at, [['axeman', 8, 4], ['swordsman', 4, 4], ['spearman', 6, 3], ['bowman', 6, 3]]]),
  ]),
  ...band([HORSE.x - 6, HORSE.z + 6], 1, 'Horsemen are over the lower ford!', [
    [450, [['scout', 4, 4]]], [800, [['scout', 6, 3]]], [1150, [['scout', 6, 3], ['knight', 2, 2]]], [1500, [['scout', 6, 3], ['knight', 3, 3]]],
    ...[1880, 2260, 2640, 3020, 3400, 3780, 4160].map((at) => [at, [['scout', 6, 3], ['knight', 3, 3]]]),
  ]),
  ...band([HOLD.x, HOLD.z + RING + 3], 2, 'A host has marched out of the hold!', [
    [1000, [['swordsman', 6, 3], ['crossbowman', 4, 4]]], [1420, [['swordsman', 6, 3], ['pikeman', 4, 4], ['crossbowman', 4, 4]]],
    ...[1840, 2280, 2760, 3240, 3720, 4200, 4680].map((at) => [at, [['swordsman', 6, 3], ['pikeman', 4, 4], ['crossbowman', 4, 4], ['knight', 2, 2]]]),
  ]),
].sort((a, b) => a.at - b.at);

export default {
  centre: HOME, inland: true,
  height(w, x, z) {
    let h = 0.95 + (fbm(w.nH, x * 0.05 + 53, z * 0.05 + 37, 3) - 0.5) * 1.8;
    h = Math.max(h, 0.5);
    const m = hills(w, x, z);
    h += m + crags(w, x, z, m, 1.5, 1.2);
    h += w.blob(x, z, HOLD.x, HOLD.z, 22) * 1.5; // the hold's hill
    h = lerp(h, 0.85, w.blob(x, z, HOME.x, HOME.z, 17) * 0.93);
    h = lerp(h, 2.6, w.blob(x, z, HOLD.x, HOLD.z, 9.5) * 0.95);
    h = lerp(h, 1.0, Math.max(w.blob(x, z, FORD.x, FORD.z, 10), w.blob(x, z, HORSE.x, HORSE.z, 11)) * 0.9);
    h += rim(w, x, z, 1.4, 8);
    // the river, shallow enough to wade at the two fords
    const fd = Math.min(...FORDS.map(([fx, fz]) => Math.hypot(x - fx, z - fz)));
    const bed = lerp(-0.9, 0.12, 1 - smoothstep(2.4, 4.4, fd));
    return lerp(h, bed, 1 - smoothstep(1.2, 3.4, riverAt(w, x, z)));
  },
  rocky: (w, x, z) => smoothstep(1.55, 2.25, hills(w, x, z) + rag(w, x, z) * 0.7),
  snow: (w, x, z, h) => smoothstep(4.6, 5.7, h + rag(w, x, z, 0.2) * 1.1),
  dry: (w, x, z) => w.blob(x, z, HORSE.x + 2, HORSE.z + 2, 15) * 0.9 * smoothstep(0.4, 0.6, fbm(w.nF, x * 0.08 + 3, z * 0.08 + 9, 2) + 0.12), // the horse camp's plain is grazed bare
  forest(w, x, z, f) {
    return f + w.blob(x, z, 6, 58, 10) * 0.34 + w.blob(x, z, 26, 46, 8) * 0.28 + w.blob(x, z, 12, 30, 7) * 0.2 + w.blob(x, z, 14, 12, 10) * 0.3 + w.blob(x, z, 30, 14, 7) * 0.24 + w.blob(x, z, 46, 54, 9) * 0.26 +
      (1 - smoothstep(2, 8, Math.min(x, N - x, N - z))) * 0.28;
  },
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z)) return;
    const rk = fbm(w.nR, x * 0.17, z * 0.17, 2), m = hills(w, x, z), h = w.heightAt(x + 0.5, z + 0.5);
    const outcrop = Math.hypot(x - 25.5, z - 47.5) < 2.3;
    const open = (x > 6 && x < 24 && z > 53 && z < 61) || Math.min(...FORDS.map(([fx, fz]) => Math.hypot(x - fx, z - fz))) < 6 || Math.hypot(x - HOLD.x, z - HOLD.z) < RING + 6;
    if (((m > 0.5 && rk > 0.45) || outcrop) && rng() < 0.75) w.addRock(x, z);
    else if (g === 0 && ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < (open ? 0.004 : 0.01))) tree(w, x, z, rng, h > 2 || z < 14);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 8, plank: 64, stone: 70, gold: 16, grain: 14, bread: 24, sausage: 14, fish: 8, wine: 8, coal: 16, ore: 6, iron: 10, leather: 4, skin: 2, axe: 4, spear: 3, bow: 3, shield: 4, jerkin: 6,
        sword: 4, pike: 1, crossbow: 1, ironshield: 4, mail: 6 },
      build: MENU.all,
    });
    seam(w, 'coal', 5.5, 36.5, 2.5);
    seam(w, 'iron', 11.5, 36.5, 2.3);
    seam(w, 'iron', 27.5, 55.5, 2.7);
    seam(w, 'gold', 36.5, 50.5, 2.5);
    seam(w, 'iron', 12.5, 17.5, 2.5); seam(w, 'coal', 40.5, 31.5, 2.4); // and more beyond the river, for whoever holds it
    village(w, {
      streets: [[4, 49, 30, 49], [5, 43, 31, 43], [8, 55, 28, 55], [15, 38, 15, 55], [5, 38, 24, 38]],
      store: [11, 46],
      buildings: [
        ['woodcutter', 4, 47], ['inn', 7, 46], ['school', 17, 47], ['sawmill', 21, 47], ['quarry', 25, 47],
        ['mill', 8, 53], ['bakery', 11, 53], ['farm', 17, 53], ['farm', 21, 53],
        ['tannery', 6, 41], ['weaponshop', 9, 41], ['armorshop', 12, 41], ['barracks', 17, 40], ['pigfarm', 21, 41], ['butcher', 25, 41],
        ['coalmine', 5, 36], ['ironmine', 11, 36], ['smelter', 16, 36], ['weaponsmith', 19, 36], ['armorsmith', 22, 36], ['watchtower', 27, 38], ['watchtower', 23, 32],
        // (the last village has had time to grow: a second mine, furnace and armourer)
        ['ironmine', 26, 53], ['smelter', 28, 47], ['armorsmith', 29, 41],
      ],
    });
    folk(w, 22, 4);
    landmark(w, 'stones', 45, 27, 0.2, 3); landmark(w, 'ruin', 20, 20, 0.4);
    war(w, opts);
    camp(w, { x: FORD.x, z: FORD.z, face: -0.55, name: 'The upper ford', leash: 9.5, tents: 5, kind: 'axeman', spoils: { gold: 6, sword: 4, ironshield: 4, mail: 4 } }, opts.camps?.[0] || CAMPS[0]);
    camp(w, { x: HORSE.x, z: HORSE.z, face: -0.85, name: 'The horse camp', leash: 10.5, tents: 6, kind: 'scout', spoils: { gold: 10, wine: 8, sausage: 10 }, freed: [['spearman', 8, 4]] }, opts.camps?.[1] || CAMPS[1]);
    camp(w, { x: HOLD.x, z: HOLD.z, face: 0, name: "The warlord's hold", leash: 11.5, tents: 9, stakes: 3, kind: 'knight' }, opts.camps?.[2] || CAMPS[2]);
    army(w, opts.army || [['axeman', 10, 5, 22.5, 45.5, Math.PI], ['spearman', 6, 3, 26.5, 45.2, Math.PI], ['bowman', 8, 4, 22.5, 46.9, Math.PI],
      ['swordsman', 8, 4, 18.5, 45.4, Math.PI], ['pikeman', 4, 4, 18.5, 46.9, Math.PI], ['crossbowman', 4, 4, 26.5, 46.8, Math.PI]]);
    w._raidPlan = opts.raids || RAIDS;
    w._sortie = opts.sortie || SORTIE;
    w._ride = opts.ride || RIDE;
    fog(w, opts);
  },
  tick(w) {
    raids(w, w._raidPlan);
    // he answers each camp that falls: his horsemen ride for the village after the first (if they are still his to
    // send), and after the second he throws in everything he has been keeping back outside the hold
    const B = w.battle, sc = w.script, fallen = B.camps.filter((c) => !B.campLeft(c)).length;
    const to = { x: w.store.cx, z: w.store.ez + 1 }, gate = { x: HOLD.x, z: HOLD.z + RING + 3 };
    if (!sc.ride && fallen >= 1) {
      sc.ride = w.clock + 70;
      if (B.campLeft(B.camps[1])) w.note('The horsemen are saddling up to answer for it', HORSE.x, HORSE.z, 'warn'); else sc.ride = 1;
    }
    if (sc.ride > 1 && w.clock >= sc.ride) {
      sc.ride = 1;
      if (B.campLeft(B.camps[1])) { B.raid(w._ride, { x: HORSE.x - 6, z: HORSE.z + 6 }, to); w.note('His horsemen are riding for the village!', HORSE.x - 6, HORSE.z + 6, 'alarm'); }
    }
    if (!sc.sortie && fallen >= 2) {
      sc.sortie = w.clock + 80;
      if (B.campLeft(B.camps[2])) w.note('The warlord is mustering every man he has left outside the hold', gate.x, gate.z, 'warn'); else sc.sortie = 1;
    }
    if (sc.sortie > 1 && w.clock >= sc.sortie) {
      sc.sortie = 1;
      if (B.campLeft(B.camps[2])) { B.raid(w._sortie, gate, to); w.note('The warlord has sent his last host against the village!', gate.x, gate.z, 'alarm'); }
    }
  },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
export const CAMPS = [
  [['axeman', 10, 5, -3.6, 3.2], ['spearman', 8, 4, 3.6, 3.2], ['swordsman', 6, 3, 0, 4.8], ['bowman', 8, 8, 0, 1.2], ['crossbowman', 4, 4, 0, -0.4]],
  [['scout', 5, 5, -5.8, 2.4], ['scout', 5, 5, 5.8, 2.4], ['knight', 3, 3, 0, 4.6], ['axeman', 8, 4, -2.6, 2.2], ['bowman', 8, 4, 2.6, 2.0]],
  [['swordsman', 5, 5, -2.2, 4.6], ['swordsman', 5, 5, 2.2, 4.6], ['pikeman', 4, 4, -4.8, 3.2], ['pikeman', 4, 4, 4.8, 3.2], ['axeman', 10, 5, 0, 2.8],
    ['crossbowman', 4, 4, -2.4, 0.9], ['crossbowman', 4, 4, 2.4, 0.9], ['bowman', 6, 6, 0, -0.8], ['knight', 3, 3, -5.6, 0.2], ['knight', 3, 3, 5.6, 0.2]],
];
// What comes back at the village when a camp falls: his horsemen for the first, and for the second everything he has
// been keeping back.
export const RIDE = [['scout', 10, 5], ['knight', 4, 4]];
export const SORTIE = [['knight', 6, 3], ['swordsman', 10, 5], ['pikeman', 6, 3], ['crossbowman', 6, 3]];
