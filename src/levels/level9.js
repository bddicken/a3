// IX · The Siege of Harrowgate. A whole town this time, with its mines, its smithies and a garrison of fifty,
// standing on a rise among snow-topped hills. Three roads lead to it, and down them comes the enemy's host: eight
// assaults, each heavier than the last, the last from all three roads at once. The town goes on working through
// it all, so what is lost can be made good, if the storehouse stands.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rim, seg, crags, rag, pool, within, tree, begin, village, folk, seam, war, army, raids, nextRaid, relief, MENU } from './tools.js';

const HOME = { x: 32.5, z: 35.5, r: 16 };
const ROADS = { n: [32.5, 5.5], e: [58.5, 37.5], sw: [7.5, 57.5] }; // where each road comes in
const KNOLLS = [[23, 14, 5, 3.4], [42, 14, 5, 3.4], [53, 27, 5, 3.2], [54, 48, 5.5, 3.2], [9, 45, 5, 3.2], [22, 58, 5, 3.0]]; // crags either side of each road
const CLEAR = [[HOME.x, HOME.z, 15], ...Object.values(ROADS).map(([x, z]) => [x, z, 5])];
const road = (x, z) => Math.max(...Object.values(ROADS).map(([rx, rz]) => 1 - smoothstep(3.5, 8.5, seg(x, z, HOME.x, HOME.z, rx, rz))));
const knolls = (w, x, z) => KNOLLS.reduce((m, [cx, cz, r, h]) => m + w.blob(x, z, cx, cz, r) * h, 0);

const RELIEF_AT = [36.5, 47.5]; // where the king's men fall in
const N_ = ROADS.n, E_ = ROADS.e, SW = ROADS.sw;
const WAY = new Map([[N_, 'north'], [E_, 'east'], [SW, 'south-west']]);
// (Set with tools/level-sim.mjs: nearly six hundred men in all. A bot that recruits everything the town can arm holds
// it with a third of its soldiers left and some eight buildings burnt; the garrison alone, never added to, is overrun by the sixth.)
const RAIDS = [
  { at: 120, from: N_, band: [['militia', 12, 4], ['axeman', 10, 5]] },
  { at: 290, from: E_, band: [['axeman', 12, 4], ['bowman', 8, 4], ['spearman', 8, 4]] },
  { at: 460, from: SW, band: [['axeman', 14, 5], ['spearman', 10, 5], ['scout', 8, 4], ['bowman', 8, 4]], also: [{ from: N_, band: [['militia', 12, 4]] }] },
  { at: 650, from: N_, band: [['axeman', 14, 5], ['bowman', 10, 5], ['swordsman', 6, 3]], also: [{ from: E_, band: [['axeman', 12, 4], ['spearman', 10, 5], ['bowman', 6, 3]] }] },
  { at: 850, from: SW, band: [['swordsman', 10, 5], ['axeman', 14, 5], ['bowman', 10, 5]], also: [{ from: N_, band: [['scout', 10, 5], ['axeman', 14, 5], ['crossbowman', 8, 4]] }] },
  { at: 1060, from: E_, band: [['swordsman', 12, 4], ['pikeman', 10, 5], ['crossbowman', 10, 5], ['axeman', 12, 4]], also: [{ from: SW, band: [['axeman', 14, 5], ['bowman', 12, 4], ['scout', 10, 5], ['militia', 10, 5]] }] },
  { at: 1290, from: N_, band: [['knight', 4, 4], ['swordsman', 10, 5], ['crossbowman', 8, 4], ['axeman', 10, 5]],
    also: [{ from: E_, band: [['axeman', 12, 4], ['bowman', 8, 4], ['pikeman', 8, 4]] }, { from: SW, band: [['pikeman', 6, 3], ['scout', 8, 4], ['militia', 10, 5], ['bowman', 6, 3]] }] },
  { at: 1540, from: N_, band: [['knight', 6, 3], ['swordsman', 12, 4], ['crossbowman', 8, 4], ['axeman', 12, 4]], say: 'The whole host is coming, by every road!',
    also: [{ from: E_, band: [['swordsman', 8, 4], ['pikeman', 8, 4], ['bowman', 10, 5], ['axeman', 10, 5]] }, { from: SW, band: [['swordsman', 6, 3], ['axeman', 12, 4], ['scout', 8, 4], ['militia', 10, 5], ['bowman', 8, 4]] }] },
];
for (const r of RAIDS) for (const a of [r, ...(r.also || [])]) a.way = WAY.get(a.from);

export default {
  centre: HOME, inland: true, apron: true,
  height(w, x, z) {
    let h = 0.9 + (fbm(w.nH, x * 0.05 + 17, z * 0.05 + 29, 3) - 0.5) * 1.5;
    h = Math.max(h, 0.5);
    // hills all round the town, lower where the three roads come through them
    const out = smoothstep(17, 27, Math.hypot(x - HOME.x, z - HOME.z) + rag(w, x, z, 0.1) * 5);
    h += out * (1.5 + fbm(w.nR, x * 0.09 + 2, z * 0.09 + 6, 2) * 1.9) * (1 - road(x, z) * 0.85);
    const m = knolls(w, x, z);
    h += m + crags(w, x, z, m, 1.4, 1.1);
    h = lerp(h, 1.25, w.blob(x, z, HOME.x, HOME.z, 21) * 0.94); // the town's own rise
    h = lerp(h, -0.8, pool(w, x, z, 36.5, 53.5, 4.8, { long: 1.4, turn: 0.2 })); // the mill pond
    return h + rim(w, x, z, 1.2, 8);
  },
  rocky: (w, x, z) => smoothstep(1.5, 2.2, knolls(w, x, z) + rag(w, x, z) * 0.7),
  snow: (w, x, z, h) => smoothstep(2.25, 3.05, h + rag(w, x, z, 0.2) * 0.9),
  forest(w, x, z, f) {
    const out = smoothstep(15, 24, Math.hypot(x - HOME.x, z - HOME.z));
    return f + out * 0.2 * (1 - road(x, z)) + w.blob(x, z, 12, 26, 9) * 0.2 + w.blob(x, z, 50, 58, 9) * 0.2 - road(x, z) * 0.25;
  },
  scatter(w, x, z, rng) {
    if (within(CLEAR, x, z)) return;
    const rk = fbm(w.nR, x * 0.17, z * 0.17, 2), m = knolls(w, x, z), h = w.heightAt(x + 0.5, z + 0.5);
    const outcrop = Math.hypot(x - 21.5, z - 46.5) < 2.4; // stone for the town quarry
    const open = road(x, z) > 0.55 || (x > 38 && x < 52 && z > 42 && z < 50);
    if (((m > 0.5 && rk > 0.45) || outcrop) && rng() < 0.75) w.addRock(x, z);
    else if ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < (open ? 0.003 : 0.01)) tree(w, x, z, rng, h > 2);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: {
        log: 8, plank: 60, stone: 70, gold: 10, grain: 14, flour: 4, bread: 24, pig: 2, sausage: 16, fish: 10, wine: 10, skin: 3, leather: 6, coal: 12, ore: 4, iron: 6,
        axe: 6, spear: 4, bow: 4, shield: 6, jerkin: 8, sword: 4, pike: 3, crossbow: 3, ironshield: 4, mail: 6,
      },
      build: MENU.all,
    });
    seam(w, 'coal', 15.5, 28.5, 2.3); seam(w, 'iron', 20.5, 28.5, 2.3);
    seam(w, 'coal', 11.5, 36.5, 2.2); seam(w, 'gold', 50.5, 24.5, 2.2);
    const town = village(w, {
      streets: [[14, 30, 50, 30], [14, 36, 50, 36], [16, 42, 48, 42], [22, 30, 22, 42], [33, 30, 33, 42], [44, 30, 44, 42]],
      store: [27, 33],
      buildings: [
        // north street: the mines, the metal trades, the garrison
        ['coalmine', 15, 28], ['ironmine', 19, 28], ['smelter', 24, 28], ['weaponsmith', 27, 28], ['armorsmith', 30, 28], ['barracks', 35, 27], ['stables', 40, 28], ['watchtower', 46, 28],
        // high street: the leather trades, the storehouse, school and inn
        ['tannery', 15, 34], ['weaponshop', 18, 34], ['armorshop', 24, 34], ['school', 35, 34], ['inn', 39, 33], ['sawmill', 46, 34],
        // south street: wood and stone, the mill and bakery, the butcher's row, the farms
        ['woodcutter', 17, 40], ['quarry', 20, 40], ['mill', 24, 40], ['bakery', 27, 40], ['butcher', 30, 40], ['pigfarm', 35, 40], ['farm', 40, 40], ['farm', 45, 40],
        // towers out on each road
        ['watchtower', 30, 21], ['watchtower', 52, 34], ['watchtower', 16, 46],
      ],
    });
    if (town.stables) town.stables[0].out.horse = 3;
    folk(w, 26, 5);
    war(w, opts);
    army(w, opts.army || GARRISON);
    w._raidPlan = opts.raids || RAIDS;
  },
  tick(w) {
    raids(w, w._raidPlan);
    // word got out before the roads were cut: help comes in by the south before the worst of it. They draw up on the
    // open green below the south street, in plain sight of the town (not in the wood beyond the mill pond, where
    // they stood unnoticed)
    const sc = w.script;
    if (!sc.relief && w.clock >= 1010) {
      sc.relief = true;
      relief(w, [['knight', 6, 3], ['swordsman', 8, 4], ['crossbowman', 8, 4]], RELIEF_AT[0], RELIEF_AT[1]);
      w.note("Help from the king has come in by the south: six knights, eight swordsmen and eight crossbowmen stand below the south street", RELIEF_AT[0], RELIEF_AT[1], 'good');
    }
  },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
// The town's garrison as the siege opens: [kind, men, files, x, z, facing] (north is 3.14, east 1.57, south 0, west -1.57).
export const GARRISON = [
  ['swordsman', 8, 4, 32.5, 24.5, Math.PI], ['bowman', 6, 6, 32.5, 26.2, Math.PI], ['pikeman', 8, 4, 37.5, 24.5, Math.PI],
  ['axeman', 8, 4, 51.5, 38.5, Math.PI / 2], ['crossbowman', 6, 3, 49.5, 38.5, Math.PI / 2], ['spearman', 8, 4, 51.5, 32.2, Math.PI / 2],
  ['axeman', 8, 4, 18.5, 45.5, -2.2], ['bowman', 6, 6, 20.5, 44.2, -2.2],
  ['knight', 4, 4, 33.5, 44.5, 0],
];
