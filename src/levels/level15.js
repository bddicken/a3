// XV · The Iron Isle. A village on an island with timber, corn and coal, and not a grain of iron in it. That is dug and
// smelted on another island up the sound, and there are corsairs on a third. (The first level with ships in it: a cog
// for the iron, cutters to see her safely there and back, and a cog again to put the soldiers ashore.)
import { fbm, lerp, smoothstep, rag, crags, seg, tree, within, begin, village, folk, seam, war, camp, army, fog, find, outpost, raids, nextRaid, MENU, FOOT } from './tools.js';
import { station } from '../ships.js';

const HOME = { x: 18.5, z: 45.5, r: 10 }, COVE = { x: 48.5, z: 22.5 }, MINE = { x: 17, z: 12 };
// Each island: a line through the middle of it, and how far the land reaches to either side.
const ISLES = [
  [8, 49, 25, 43, 11.5], // home
  [10, 11, 21, 12, 6.6], // the iron isle
  [46, 18, 53, 26, 8.6], // the corsairs'
  [46, 50, 51, 53, 4.6], // a rock with a wreck on it
];
const STACKS = [[34, 27, 2.1, 3.4], [37.5, 29.5, 1.5, 2.3], [31, 5.5, 1.9, 3.1], [57.5, 40, 2.4, 3.6], [35.5, 57, 1.8, 2.7]];
// How far inside the nearest coast a spot is (less than nothing: out at sea).
const land = (w, x, z) => Math.max(...ISLES.map(([x0, z0, x1, z1, r]) => r - seg(x, z, x0, z0, x1, z1))) + rag(w, x, z, 0.12) * 4.4;
const hills = (w, x, z) => w.blob(x, z, 12, 9, 8.5) * 2.7 + w.blob(x, z, 53, 17, 8) * 2.6 + w.blob(x, z, 6, 55, 9) * 1.7;
// Where the corsairs' two cutters lie most of the time, and where they go hunting: across the way from the village to
// the iron. They are out for `stay` seconds of every `every`, so whoever has no guns yet can still slip through.
const HAUNT = [[46, 4.5], [56.5, 5.5], [60, 13]], LANE = [[35, 33], [32, 18], [37, 25.5]];
const HUNT = { at: 330, stay: 130, every: 260 };
// What they send over the water, for as long as the cove is theirs.
const OUT = [56.5, 35];
const raid = (at, ships, more = {}) => ({ at, from: OUT, camp: 1, ships, way: 'cove', ...more });
export const RAIDS = [
  raid(430, [['cog', [['axeman', 5, 3], ['bowman', 3, 3]]]], { warn: 45, hint: 'A corsair cog is taking soldiers aboard', say: 'A corsair cog is making for your shore!' }),
  raid(700, [['cog', [['axeman', 6, 3], ['militia', 4, 4], ['bowman', 3, 3]]]], { hint: 'The corsairs are putting to sea again', say: 'Corsairs are coming over the water!' }),
  raid(960, [['cog', [['axeman', 7, 4], ['militia', 4, 4], ['bowman', 4, 4]]], ['cutter', []]], { stay: 70, hint: 'A cog and a cutter are fitting out in the cove', say: 'Corsairs are coming, and a cutter with them!' }),
  raid(1230, [['cog', [['axeman', 6, 3], ['bowman', 4, 4]]], ['cog', [['militia', 8, 4], ['axeman', 4, 4]]]], { hint: 'Two cogs are taking soldiers aboard in the cove', say: 'Two corsair cogs are making for your shore!' }),
  raid(1510, [['cog', [['axeman', 8, 4], ['bowman', 6, 3]]], ['cutter', []], ['cutter', []]], { stay: 80, hint: 'The corsairs are putting to sea again', say: 'Corsairs are coming over the water!' }),
  ...[1800, 2090, 2380, 2670].map((at) => raid(at, [['cog', [['axeman', 8, 4], ['bowman', 6, 3]]], ['cog', [['axeman', 8, 4], ['militia', 6, 3]]], ['cutter', []]], { stay: 80, hint: 'Every hull in the cove is fitting out', say: 'The corsairs are coming in force!' })),
];
const CLEAR = [[18, 45, 11], [31, 42, 6], [48.5, 23, 8.5], [18, 13, 6.5], [24, 13, 4], [48, 51, 4]];

export default {
  centre: HOME, inland: false, look: { time: 0.36 },
  height(w, x, z) {
    const d = land(w, x, z), m = hills(w, x, z);
    let h = 0.95 + (fbm(w.nH, x * 0.06 + 11, z * 0.06 + 4, 3) - 0.5) * 1.1 + m + crags(w, x, z, m, 1.3, 1.2);
    for (const [cx, cz, r] of [[HOME.x, HOME.z, 17], [31, 42, 9], [COVE.x, COVE.z, 10], [18, 13.5, 8]]) h = lerp(h, 0.95, w.blob(x, z, cx, cz, r) * 0.92);
    h = lerp(-1.7, h, smoothstep(-2.1, 2.7, d));
    for (const [cx, cz, r, rise] of STACKS) h += w.blob(x, z, cx, cz, r * 1.6) * (rise + 1.2 * rag(w, x, z, 0.42));
    return lerp(-1.7, h, smoothstep(0, 4, Math.min(x, z, 64 - x, 64 - z) + rag(w, x, z) * 1.5));
  },
  rocky(w, x, z, h) {
    if (STACKS.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r * 1.6)) return h > 0.1 ? 0.95 : 0;
    return smoothstep(1.5, 2.5, hills(w, x, z) + rag(w, x, z) * 0.6);
  },
  dry: (w, x, z) => w.blob(x, z, COVE.x, COVE.z, 9) * (0.7 + rag(w, x, z) * 0.6),
  forest(w, x, z, f) { return f + w.blob(x, z, 8, 40, 9) * 0.34 + w.blob(x, z, 22, 56, 9) * 0.32 + w.blob(x, z, 53, 27, 7) * 0.26; },
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z) && !(Math.hypot(x - 28.5, z - 50) < 2.3)) return;
    const stones = Math.hypot(x - 28.5, z - 50) < 2.3 || hills(w, x, z) > 0.8;
    if (stones && rng() < 0.72) w.addRock(x, z);
    else if (g === 0 && w.forestAt(x, z) > 0.55 && rng() < 0.5) tree(w, x, z, rng, z < 18);
  },
  setup(w, opts = {}) {
    begin(w, {
      stock: { log: 6, plank: 34, stone: 34, gold: 6, coal: 6, grain: 10, bread: 12, sausage: 6, fish: 8, wine: 4, leather: 4, axe: 4, shield: 3, jerkin: 5, bow: 3 },
      build: [MENU.iron[0], MENU.iron[1], ['Mining', ['coalmine']], ['Workshops', ['tannery', 'weaponshop', 'armorshop', 'weaponsmith', 'armorsmith', 'shipyard']], ['Town', ['school', 'barracks', 'watchtower', 'battery']]],
      goods: [['Building', ['log', 'plank', 'stone']], ['Food', ['grain', 'flour', 'bread', 'pig', 'sausage', 'wine', 'fish']], ['Materials', ['skin', 'leather', 'coal', 'iron', 'gold']],
        ['Arms', ['axe', 'spear', 'bow', 'shield', 'jerkin', 'sword', 'pike', 'crossbow', 'ironshield', 'mail']]],
      soldiers: FOOT,
    });
    seam(w, 'coal', 10, 53, 2.6);
    village(w, {
      streets: [[9, 46, 32, 46], [18, 40, 18, 52], [10, 52, 26, 52]],
      store: [16, 42],
      buildings: [['woodcutter', 10, 44], ['sawmill', 21, 44], ['quarry', 26, 50], ['inn', 12, 43], ['school', 20, 38], ['barracks', 26, 42],
        ['farm', 20, 50], ['mill', 12, 50], ['bakery', 15, 50], ['fishery', 13, 38]],
    });
    folk(w, 13, 4);
    outpost(w, { quay: [22, 12], streets: [[12, 15, 24, 15]], buildings: [['ironmine', 11, 13], ['smelter', 15, 13], ['coalmine', 18, 13]], carriers: 4, stock: { iron: 6 } });
    const B = war(w, opts), sails = B.addCamp({ x: 47, z: 6, leash: 12, alarm: 0, name: 'The corsair cutters', kind: 'cutter', n0: 0, afloat: 'The corsair cutters are gone. The sound is yours' });
    for (const [x, z] of opts.corsairs || HAUNT.slice(0, 2)) station(B, sails, 'cutter', x, z, 0, HAUNT);
    camp(w, { x: COVE.x, z: COVE.z, face: -0.9, name: 'Corsair Cove', leash: 9, tents: 6, stakes: 1, kind: 'axeman', spoils: { gold: 6, wine: 6, iron: 4 } },
      opts.garrison || [['axeman', 8, 4, 0, 3], ['swordsman', 4, 4, -3.4, 2.6], ['spearman', 6, 3, 3.4, 2.6], ['bowman', 6, 6, 0, 1]]);
    army(w, opts.army || [['axeman', 8, 4, 27.5, 47.8, 0.6], ['bowman', 5, 5, 23.5, 47.8, 0.6]]);
    find(w, { x: 43.5, z: 48.5, r: 5, kind: 'wreck', wet: true, rot: 0.9, give: { gold: 8, iron: 4, plank: 6 }, hintAt: 240,
      hint: 'There is a wreck on the rock to the east, with her hatches still on. A ship could lie alongside', say: 'Out of the wreck come 8 gold, 4 iron and 6 planks' });
    w._raidPlan = opts.raids || RAIDS;
    fog(w, opts);
    if (w.seen) w.reveal(MINE.x + 2, MINE.z + 1, 10);
  },
  tick(w) {
    const B = w.battle, sc = w.script, tip = (key, text, x, z) => { if (!sc[key]) { sc[key] = true; w.note(text, x, z); } };
    raids(w, w._raidPlan);
    // the cutters, out hunting or back in their own waters
    const out = w.clock >= HUNT.at && (w.clock - HUNT.at) % HUNT.every < HUNT.stay;
    if (out !== !!sc.hunting) {
      sc.hunting = out;
      for (const s of B.squads) if (s.home && s.camp === B.camps[0]) s.beat = out ? LANE : HAUNT;
      if (out && B.campLeft(B.camps[0])) w.note('Corsair cutters are out in the sound. A cog had better have warships by her, or stay at home until they are gone', LANE[2][0], LANE[2][1], 'warn');
    }
    if (w.won || w.lost) return;
    const yard = w.buildings.find((b) => b.def.ships && !b.team), quay = w.buildings.find((b) => b.def.quay);
    if (w.clock > 12 && !yard) tip('tipYard', 'A shipyard wants deep water close off the beach. The east shore, by the barracks, has it', 31.5, 42.5);
    if (yard?.state === 'done' && yard.staffed && !yard.making && !w.ships) tip('tipCog', 'The shipyard is ready. Select it and lay down a cog', yard.cx, yard.cz);
    const cog = B.squads.find((s) => s.team === 0 && s.kind === 'cog' && s.order === 'hold' && s.units.length);
    if (cog && quay) tip('tipRun', 'Select the cog, then click the quay on the iron isle. She will go to and fro for iron until she is told otherwise', quay.cx, quay.cz);
  },
  nextRaid: (w) => nextRaid(w, w._raidPlan),
};
