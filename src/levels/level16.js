// XVI · The Red Admiral. A harbour town on the western shore, a sea full of rocks, and on the eastern shore the
// Admiral's own harbour: his yard, three shore batteries, his flagship and the cutters that sail with her, and a
// walled keep on the rise behind. His guns out-range ours. The soldiers of a battery's own side of the water are
// another matter: whoever lands behind it can take it from the land. (Ships of the line, bombardment, landings.)
import { fbm, lerp, smoothstep, rag, crags, seg, tree, within, begin, village, folk, seam, war, fort, curtain, camp, army, fog, find, outpost, landmark, raids, nextRaid, MENU, FOOT } from './tools.js';
import { flotilla, layDown, station } from '../ships.js';

const HOME = { x: 11.5, z: 44.5, r: 9 }, RED = { x: 50.5, z: 26 }, KEEP = { x: 57.5, z: 21.5 };
const LAND = [
  [1, 24, 4, 64, 17], [9, 25, 21, 23, 4.8], [9, 60, 23, 61, 4.4], // the western shore, and the two heads of its bay
  [64, 0, 63, 44, 16], [47, 10, 54, 10, 5], [46, 39, 54, 39, 5], // the eastern shore, and its two
  [32, 51.5, 37, 52.5, 6.6], // the smiths' isle
];
const STACKS = [[31, 11, 2.3, 3.6], [36, 18.5, 1.6, 2.7], [29, 34.5, 1.7, 2.6], [35, 30, 2.3, 3.8], [47, 56, 2.2, 3.4], [55, 53.5, 1.8, 2.8]];
const land = (w, x, z) => Math.max(...LAND.map(([x0, z0, x1, z1, r]) => r - seg(x, z, x0, z0, x1, z1))) + rag(w, x, z, 0.12) * 4;
const hills = (w, x, z) => w.blob(x, z, 5, 27, 9) * 2.8 + w.blob(x, z, 4, 59, 8) * 2.4 + w.blob(x, z, 60, 6, 10) * 3.2 + w.blob(x, z, 61, 37, 10) * 3;
// His cutters' beat, off his harbour from one head to the other; and what he sends against us, for as long as he has a
// yard to fit it out in.
const BEAT = [[44.5, 16.5], [40, 24], [43.5, 32.5]], OUT = [44, 24];
const FLEET = 2; // cutters he keeps at sea: his yard makes good whatever he loses
const raid = (at, ships, stay, say) => ({ at, from: OUT, yard: true, ships, stay, warn: 45, hint: 'Sails are being bent on in the Admiral\'s harbour', say });
const LANDING = [['axeman', 8, 4], ['bowman', 4, 4]], HEAVY = [['swordsman', 6, 3], ['spearman', 6, 3], ['crossbowman', 4, 4]];
export const RAIDS = [
  raid(340, [['cutter', []], ['cutter', []]], 50, 'Two red cutters are standing in to bombard the harbour!'),
  raid(660, [['cog', LANDING], ['cutter', []]], 50, 'A red cog is making for the shore, and a cutter with her!'),
  raid(1010, [['cog', LANDING], ['cog', HEAVY]], 50, 'Two red cogs are making for the shore!'),
  raid(1390, [['galleon', []], ['cutter', []]], 90, 'A red galleon is standing in!'),
  raid(1800, [['cog', HEAVY], ['cog', HEAVY], ['cutter', []]], 70, 'The Admiral is sending his soldiers across!'),
  ...[2260, 2720, 3180, 3640].map((at, i) => raid(at, i % 2 ? [['cog', HEAVY], ['cog', LANDING], ['cutter', []], ['cutter', []]] : [['galleon', []], ['cog', HEAVY], ['cutter', []]], 80, 'The Admiral is coming in force!')),
];
export const GARRISON = {
  quay: [['axeman', 8, 4, 0, 2.6], ['spearman', 6, 3, -3.4, 1.2], ['bowman', 5, 5, 0, 0.4]],
  keep: [['swordsman', 6, 3, -2.2, 3], ['pikeman', 5, 3, 2.2, 3], ['crossbowman', 5, 5, 0, 1]],
};
const CLEAR = [[11, 45, 11], [16, 33, 5], [20, 23.5, 4], [50, 25, 8], [57, 21.5, 7.5], [47, 10, 4], [47, 39, 4], [34.5, 51.5, 6.5]];

export default {
  centre: HOME, inland: false, look: { time: 0.62 },
  height(w, x, z) {
    const d = land(w, x, z), m = hills(w, x, z);
    let h = 0.95 + (fbm(w.nH, x * 0.06 + 31, z * 0.06 + 17, 3) - 0.5) * 1.1 + m + crags(w, x, z, m, 1.3, 1.25);
    for (const [cx, cz, r, y] of [[HOME.x, HOME.z, 18, 0.95], [16, 33, 9, 1], [RED.x, RED.z, 11, 0.95], [KEEP.x, KEEP.z, 11, 2.1], [34.5, 52, 9, 0.85]]) h = lerp(h, y, w.blob(x, z, cx, cz, r) * 0.93);
    h = lerp(-1.7, h, smoothstep(-2.1, 2.7, d));
    for (const [cx, cz, r, rise] of STACKS) h += w.blob(x, z, cx, cz, r * 1.6) * (rise + 1.2 * rag(w, x, z, 0.42));
    return lerp(-1.7, h, smoothstep(-4, 1.5, Math.min(x, z, 64 - x, 64 - z) + rag(w, x, z) * 1.6));
  },
  rocky(w, x, z, h) {
    if (STACKS.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r * 1.6)) return h > 0.1 ? 0.95 : 0;
    return smoothstep(1.5, 2.5, hills(w, x, z) + rag(w, x, z) * 0.6);
  },
  dry: (w, x, z) => w.blob(x, z, 55, 23, 13) * (0.6 + rag(w, x, z) * 0.6),
  forest(w, x, z, f) { return f + w.blob(x, z, 5, 14, 9) * 0.4 + w.blob(x, z, 5, 34, 9) * 0.34 + w.blob(x, z, 8, 57, 9) * 0.3 + w.blob(x, z, 59, 33, 7) * 0.3 + w.blob(x, z, 57, 10, 8) * 0.3; },
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z) && !(Math.hypot(x - 20, z - 52) < 2.4)) return;
    const stones = Math.hypot(x - 20, z - 52) < 2.4 || hills(w, x, z) > 0.8;
    if (stones && rng() < 0.72) w.addRock(x, z);
    else if (g === 0 && w.forestAt(x, z) > 0.55 && rng() < 0.5) tree(w, x, z, rng, x > 40);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 10, plank: 60, stone: 56, gold: 12, coal: 18, ore: 4, iron: 18, grain: 14, bread: 22, sausage: 14, fish: 14, wine: 10, leather: 6, skin: 2,
        axe: 4, spear: 3, bow: 4, shield: 4, jerkin: 11, sword: 3, pike: 2, crossbow: 2, ironshield: 3, mail: 7 },
      build: MENU.castle.map(([name, list]) => [name, name === 'Workshops' ? [...list, 'shipyard'] : name === 'Town' ? [...list, 'battery'] : list]),
    });
    seam(w, 'coal', 4.5, 33, 2.6); seam(w, 'coal', 16, 30.5, 2.4); seam(w, 'iron', 10, 30.5, 2.6); seam(w, 'iron', 13.5, 26, 2.4); seam(w, 'gold', 20.5, 60, 2.5);
    village(w, {
      streets: [[4, 41, 19, 41], [4, 47, 20, 47], [5, 53, 17, 53], [11, 35, 11, 53], [11, 35, 17, 35]],
      store: [12, 43],
      buildings: [['shipyard', 14, 37], ['barracks', 16, 44], ['school', 8, 45], ['inn', 4, 44], ['sawmill', 8, 39], ['woodcutter', 5, 40], ['woodcutter', 7, 25], ['quarry', 16, 51],
        ['coalmine', 4, 33], ['ironmine', 9, 30], ['smelter', 7, 36], ['watchtower', 17, 41],
        ['mill', 5, 51], ['bakery', 8, 51], ['farm', 13, 50], ['farm', 9, 56], ['pigfarm', 13, 56], ['tannery', 16, 56], ['fishery', 17, 49], ['battery', 21, 24]],
    });
    folk(w, 24, 5);
    // The smiths of the middle isle: iron and coal under their feet, and nobody to carry off what they forge.
    outpost(w, { quay: [31, 48], streets: [[29, 52, 40, 52], [33, 49, 33, 52]], buildings: [['ironmine', 35, 50], ['coalmine', 38, 50], ['smelter', 30, 50], ['weaponsmith', 31, 54], ['armorsmith', 35, 54], ['armorsmith', 38, 54]], carriers: 5,
      stock: { sword: 6, mail: 9, ironshield: 6, pike: 2, crossbow: 1 } });
    // --- the eastern shore
    const B = war(w, opts), G = opts.garrison || GARRISON;
    const yard = fort(w, 'shipyard', 51, 25, 1);
    for (const [x, z] of [[46, 10], [44, 39], [50, 20]]) fort(w, 'battery', x, z, 1);
    fort(w, 'keep', 58, 20, 1); fort(w, 'barracks', 58, 24, 1);
    curtain(w, [[63, 16], [55, 16], [55, 27], [63, 27]], { team: 1, closed: false, gates: [[55, 22]], towers: [[55, 16], [55, 27]] });
    const fleet = B.addCamp({ x: 45, z: 24, leash: 12, alarm: 0, name: 'The red fleet', kind: 'galleon', n0: 0, afloat: 'The red fleet is broken. The sea is ours' });
    if (yard) yard.camp = fleet;
    if (opts.fleet !== false) {
      const flag = station(B, fleet, 'galleon', 45.8, 29.4, 0); // (south of the jetty: the hulls he launches need the water north of it)
      flag.units[0].name = 'Queen of Embers';
      for (let i = 0; i < FLEET; i++) station(B, fleet, 'cutter', ...BEAT[i], 0, BEAT.map((_, k) => BEAT[(k + i) % 3]));
    }
    camp(w, { x: 53.5, z: 31, face: -0.5, name: 'The harbour guard', leash: 9, tents: 3, stakes: 0, kind: 'axeman', spoils: { gold: 6, iron: 6, plank: 10 } }, G.quay);
    const guard = B.addCamp({ x: 57.5, z: 22, leash: 8, alarm: 0, name: "The Admiral's guard", kind: 'swordsman', n0: 0 });
    for (const [kind, n, cols, dx, dz] of G.keep) B.post(1, kind, n, guard.x + dx, guard.z + dz, -Math.PI / 2, cols, guard);
    army(w, opts.army || [['swordsman', 8, 4, 16.5, 42.5, 1.2], ['pikeman', 4, 4, 17.4, 46.6, 1.2], ['crossbowman', 6, 6, 14.6, 48.6, 1.2], ['axeman', 6, 3, 17, 48.7, 1.2]]);
    if (opts.fleet !== false) flotilla(B, 0, [['cutter', 25, 33.5, 2.5], ['cutter', 23, 49.5, 2.4], ['cog', 23.5, 45, 2.6]]);
    find(w, { x: 45, z: 53.5, r: 5, kind: 'wreck', wet: true, rot: 2.2, give: { gold: 10, iron: 8, plank: 12 }, hintAt: 200,
      hint: 'One of our own galleons went on the rocks to the south-east last winter, and nobody has been to her since', say: 'Out of the wreck come 10 gold, 8 iron and 12 planks' });
    landmark(w, 'ruin', 21, 21, 0.3);
    w._raidPlan = opts.raids || RAIDS;
    fog(w, opts);
    if (w.seen) { w.reveal(34, 51, 7); w.reveal(RED.x, RED.z, 9); w.reveal(KEEP.x, KEEP.z, 7); }
  },
  tick(w) {
    const B = w.battle, sc = w.script, tip = (key, text, x, z, kind) => { if (!sc[key]) { sc[key] = true; w.note(text, x, z, kind); } };
    raids(w, w._raidPlan);
    // his yard makes good what he loses at sea, one hull at a time
    const yard = w.buildings.find((b) => b.team && b.def.ships);
    if (yard && !yard.making && (sc.keel = (sc.keel || 0) + 1) > 20 * 210) {
      sc.keel = 0;
      const n = (kind) => B.squads.filter((s) => s.camp === B.camps[0] && s.kind === kind && s.units.length).length;
      if (n('cutter') < FLEET) layDown(yard, 'cutter');
    }
    if (yard) sc.yard = [yard.cx, yard.cz]; else if (sc.yard && !w.lost) tip('tipYard', 'The red yard is burnt. No more ships will come out of it', ...sc.yard, 'good');
    for (const s of B.squads) if (s.camp === B.camps[0] && s.kind === 'cutter' && s.home && !s.beat && s.order === 'hold') s.beat = BEAT;
    if (w.won || w.lost) return;
    const quay = w.buildings.find((b) => b.def.quay);
    if (w.clock > 14 && quay) tip('tipRun', 'The smiths of the middle isle have swords and mail waiting on their quay. Select the cog, then click the quay', quay.cx, quay.cz);
    if (w.launched?.galleon || w.clock > 520) tip('tipGuns', 'The Admiral\'s batteries out-range any ship, but they are no use against soldiers. Land some behind one, and it can be taken from the shore', 47, 11);
  },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
