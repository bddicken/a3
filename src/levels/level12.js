// XII · The Siege of Highcrag. A whole castle to hold, already standing: Highcrag sits on a shelf of the mountain
// with crags at its back, a curtain wall round the rest with two great towers and two gates, and inside it a keep,
// a palace, a chapel and a working town. The enemy's host comes up the valley road and round by the western ramp,
// six assaults in all, with rams from the second and catapults from the third: the catapults throw from beyond
// any tower's reach, so they have to be ridden down. The farms below the walls will burn. The keep must not fall.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, rim, ridge, crags, rag, seg, within, tree, begin, village, folk, seam, war, army, raids, nextRaid, relief, fort, curtain, MENU } from './tools.js';

const HOME = { x: 36.5, z: 28.5, r: 18 };
const BACK = [[6, 6], [20, 5], [36, 3], [52, 6], [60, 16], [62, 30]]; // the mountain behind and beside the castle
const SOUTH = [36.5, 60.5], WEST = [3.5, 27.5], EAST = [58.5, 52.5];
const ROADS = [SOUTH, WEST, EAST];
const CLEAR = [[HOME.x, HOME.z, 21], [SOUTH[0], SOUTH[1], 9], [WEST[0], WEST[1], 9], [EAST[0], EAST[1], 8], [36, 50, 8]]; // (room at each road's end for a host to draw up)
const KNOLLS = [[12, 46, 6, 3.4], [20, 58, 5, 3.0], [52, 60, 5, 3.0], [6, 14, 6, 3.4]];
const road = (x, z) => Math.max(1 - smoothstep(3, 7.5, seg(x, z, 36.5, 44, SOUTH[0], SOUTH[1])), 1 - smoothstep(3, 7.5, seg(x, z, 16, 27.5, WEST[0], WEST[1])), 1 - smoothstep(3, 7, seg(x, z, 40, 50, EAST[0], EAST[1])));
const hills = (w, x, z) => ridge(w, x, z, BACK, 9, 7.2) + KNOLLS.reduce((m, [cx, cz, r, h]) => m + w.blob(x, z, cx, cz, r) * h, 0);

// the curtain: from the crags in the north-west, down the west side, along the south and up the east to the crags again
export const WALLS = [[18, 11], [18, 36], [24, 42], [48, 42], [54, 36], [54, 21]];
const WAY = new Map([[SOUTH, 'valley road'], [WEST, 'western ramp'], [EAST, 'east']]);
// (Set with tools/level-sim.mjs: some three hundred and eighty men and a dozen engines in all. A bot that recruits
// what the castle can arm and sallies at whatever comes within reach holds it three times in four, with a third
// of its soldiers left; one that recruits nobody is overrun by the fifth assault.)
const RAIDS = [
  { at: 150, from: SOUTH, band: [['axeman', 12, 4], ['militia', 10, 5], ['bowman', 8, 4]] },
  { at: 400, from: SOUTH, band: [['axeman', 12, 4], ['spearman', 8, 4], ['bowman', 8, 4], ['ram', 1, 1]], say: 'They are coming up the valley road with a ram!' },
  { at: 680, from: WEST, band: [['swordsman', 8, 4], ['axeman', 10, 5], ['crossbowman', 6, 3], ['ram', 1, 1]], say: 'The western ramp! Swordsmen, and another ram',
    also: [{ from: SOUTH, band: [['catapult', 1, 1], ['spearman', 6, 3]] }] },
  { at: 980, from: SOUTH, band: [['swordsman', 10, 5], ['axeman', 12, 4], ['bowman', 8, 4], ['ram', 1, 1], ['catapult', 2, 2]], say: 'Catapults on the valley road: they will bring the gate towers down unless they are stopped',
    also: [{ from: EAST, band: [['scout', 6, 3], ['axeman', 8, 4]] }] },
  { at: 1300, from: WEST, band: [['swordsman', 12, 4], ['pikeman', 8, 4], ['crossbowman', 10, 5], ['ram', 1, 1], ['catapult', 1, 1]],
    also: [{ from: SOUTH, band: [['axeman', 12, 4], ['spearman', 8, 4], ['bowman', 8, 4], ['ram', 1, 1]] }] },
  { at: 1660, from: SOUTH, band: [['knight', 4, 4], ['swordsman', 14, 5], ['crossbowman', 10, 5], ['axeman', 14, 5], ['ram', 2, 2], ['catapult', 2, 2]], say: 'The whole host is on the move, by every road!',
    also: [{ from: WEST, band: [['swordsman', 10, 5], ['pikeman', 6, 3], ['bowman', 8, 4], ['ram', 1, 1]] }, { from: EAST, band: [['scout', 8, 4], ['axeman', 10, 5], ['militia', 8, 4]] }] },
];
for (const r of RAIDS) for (const a of [r, ...(r.also || [])]) a.way = WAY.get(a.from);

export default {
  centre: HOME, inland: true, apron: true,
  height(w, x, z) {
    let h = 1.0 + (fbm(w.nH, x * 0.05 + 29, z * 0.05 + 57, 3) - 0.5) * 1.5;
    h = Math.max(h, 0.55);
    const m = hills(w, x, z);
    h += (m + crags(w, x, z, m, 1.5, 1.2)) * (1 - road(x, z) * 0.9);
    h += smoothstep(52, 30, z) * 0.9; // the ground climbs northward to the castle's shelf
    h = lerp(h, 2.3, w.blob(x, z, HOME.x, HOME.z, 27) * 0.95); // the shelf itself
    return h + rim(w, x, z, 1.2, 7) * (1 - road(x, z));
  },
  rocky: (w, x, z) => smoothstep(1.5, 2.2, hills(w, x, z) * (1 - road(x, z) * 0.9) + rag(w, x, z) * 0.6) * (1 - w.blob(x, z, HOME.x, HOME.z + 1, 22)),
  snow: (w, x, z, h) => smoothstep(2.05, 2.75, h + rag(w, x, z, 0.2) * 0.9) + smoothstep(40, 10, z) * 0.3,
  look: { bloomThreshold: 1.5 },
  forest(w, x, z, f) {
    return f + w.blob(x, z, 12, 56, 9) * 0.26 + w.blob(x, z, 50, 50, 8) * 0.22 + w.blob(x, z, 8, 36, 8) * 0.24 + w.blob(x, z, 58, 42, 7) * 0.2 - road(x, z) * 0.3;
  },
  scatter(w, x, z, rng) {
    if (within(CLEAR, x, z)) return;
    const rk = fbm(w.nR, x * 0.17, z * 0.17, 2), m = hills(w, x, z), h = w.heightAt(x + 0.5, z + 0.5);
    const open = road(x, z) > 0.5 || (x > 24 && x < 50 && z > 43 && z < 56);
    if (m > 0.5 && rk > 0.45 && rng() < 0.7) w.addRock(x, z);
    else if ((!open && w.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < (open ? 0.003 : 0.012)) tree(w, x, z, rng, h > 1.8 || z < 40);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: {
        log: 10, plank: 70, stone: 110, gold: 14, grain: 20, flour: 6, bread: 30, pig: 2, sausage: 18, fish: 8, wine: 14, skin: 2, leather: 6, coal: 20, ore: 4, iron: 16,
        axe: 6, spear: 6, bow: 8, shield: 6, jerkin: 10, sword: 6, pike: 4, crossbow: 5, ironshield: 6, mail: 10,
      },
      build: MENU.castle.map(([name, list]) => [name, list.filter((t) => t !== 'goldmine' && t !== 'mint')]),
    });
    w.rules = { heart: true }; // the level is lost with the keep, as well as with the storehouse
    seam(w, 'coal', 23.5, 16.5, 2.2); seam(w, 'iron', 47.5, 15.5, 2.2); // (inside the walls, at the foot of the crags: the smithies can be kept going through the siege)
    for (const s of [[22, 33, 51, 33], [24, 37, 49, 37], [36, 24, 36, 58], [19, 27, 31, 27], [31, 27, 31, 33], [28, 47, 44, 47]]) w.street(...s);
    fort(w, 'bastion', 23, 41); fort(w, 'bastion', 48, 41);
    fort(w, 'keep', 35, 20);
    curtain(w, WALLS, {
      closed: false,
      gates: [[36, 42], [18, 27]],
      towers: [[35, 42], [37, 42], [18, 26], [18, 28], [18, 12], [18, 19], [18, 34], [30, 42], [42, 42], [54, 35], [54, 28], [54, 21], [21, 39], [51, 39]],
    });
    w.store = w.found('storehouse', 26, 30);
    const town = {};
    for (const [type, x, z] of [
      ['palace', 22, 24], ['chapel', 28, 25], ['inn', 31, 29], ['barracks', 38, 30], ['stables', 43, 31], ['siegeshop', 47, 31],
      ['weaponsmith', 24, 35], ['armorsmith', 27, 35], ['smelter', 30, 35], ['school', 32, 35], ['bakery', 38, 35], ['mill', 41, 35], ['tannery', 44, 35],
      ['townhall', 41, 24], ['market', 46, 24],
      ['farm', 28, 45], ['farm', 32, 45], ['farm', 40, 45], ['woodcutter', 44, 45],
    ]) { const b = w.found(type, x, z); if (b) (town[type] ||= []).push(b); }
    if (town.stables) town.stables[0].out.horse = 4;
    if (town.inn) town.inn[0].inp.bread = 2;
    folk(w, 22, 5);
    war(w, opts);
    army(w, opts.army || GARRISON);
    w._raidPlan = opts.raids || RAIDS;
  },
  tick(w) {
    raids(w, w._raidPlan);
    const sc = w.script;
    if (!sc.relief && w.clock >= 1320) {
      sc.relief = true;
      relief(w, [['knight', 8, 4], ['swordsman', 10, 5], ['crossbowman', 8, 4]], 36.5, 38.6, 0);
      w.note("The king's men have come over the mountain by the goat tracks: eight knights, ten swordsmen and eight crossbowmen stand in the lower ward", 36.5, 38.6, 'good');
    }
  },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
// The garrison as the siege opens: [kind, men, files, x, z, facing] (south is 0, west -1.57).
export const GARRISON = [
  ['swordsman', 8, 4, 34.5, 39.5, 0], ['pikeman', 8, 4, 38.5, 39.5, 0], ['crossbowman', 8, 8, 36.5, 40.6, 0], ['bowman', 8, 8, 30.5, 40.6, 0], ['bowman', 8, 8, 42.5, 40.6, 0],
  ['axeman', 8, 4, 21.5, 30.5, -Math.PI / 2], ['spearman', 8, 4, 21.5, 21.5, -Math.PI / 2], ['bowman', 6, 6, 20.2, 27.5, -Math.PI / 2],
  ['knight', 4, 4, 40.5, 27.5, 0],
];
