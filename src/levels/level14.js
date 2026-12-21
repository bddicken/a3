// XIV · The Ember Strait. Two headlands command opposite ends of a drowned
// valley. The old coast road is still fordable in the east. The direct way
// to the enemy's nursery in the west is a short flight over open sea.
import { fbm, lerp, smoothstep, rag, ridge, crags, path, tree, within, begin, village, folk, seam,
  war, fort, curtain, army, find, landmark, afloat, MENU } from './tools.js';
import { NEST, takeWing } from '../dragons.js';

const HOME = { x: 18.5, z: 48.5, r: 9 };
const RED = { x: 14, z: 15.5 }, KEEP = { x: 46.5, z: 12.5 };
const PASS = [[42, 17], [53, 23], [50, 31], [53, 36], [45, 42], [32, 45]];
const CRAGS = [[[1, 12], [6, 6], [21, 3], [28, 10], [33, 20]], [[37, 57], [49, 52], [56, 56], [65, 46]], [[61, 2], [58, 11], [62, 20]]];
// From the saddle you see past the inlets to the outer islands.
const ISLES = [[-13, 21, 8, 7], [-18, 28, 5, 5], [-11, 40, 5, 6], [-9, 44, 4, 3],
  [18, -17, 9, 8], [26, -14, 6, 4], [76, 12, 9, 7], [81, 20, 5, 6], [36, 79, 7, 5]];
const land = (w, x, z) => Math.abs(z - 30 - Math.sin(0.156 * x) * 2.1) - 6.7 + rag(w, x, z, 0.13) * 4;
const spine = (w, x, z) => smoothstep(2.7, 6, Math.abs(z - 17.5)) * CRAGS.reduce((h, r) => Math.max(h, ridge(w, x, z, r, 6.8, 5, 0.63)), 0);
const CLEAR = [[15, 16, 8], [46, 14, 12], [19, 48, 12], [49, 40, 6], [32, 17, 5]];
const FIRST_FLIGHT = 85, INTERVAL = 210;
const nursery = (w) => w.buildings.find((b) => b.team && b.def.nest);

export default {
  centre: HOME, inland: false, apron: true, look: { time: 0.22 },
  height(w, x, z) {
    const edge = Math.min(x, z, 64 - x, 64 - z);
    if (edge < -5) {
      const peak = ISLES.reduce((m, [cx, cz, r, rise]) => Math.max(m, w.blob(x, z, cx, cz, r) * rise), 0);
      return -1.6 + peak * (1 + rag(w, x, z, 0.36) * 0.61);
    }
    const hills = spine(w, x, z), d = land(w, x, z);
    let h = 1.18 + (fbm(w.nH, x * 0.063, z * 0.063, 3) - 0.5) * 1.12 + hills + crags(w, x, z, hills, 1.2, 1.36);
    h = lerp(h, 1.12, w.blob(x, z, HOME.x, HOME.z, 17) * 0.95);
    h += w.blob(x, z, KEEP.x, KEEP.z, 21) * 2.1 + w.blob(x, z, RED.x, RED.z, 11) * 1.55;
    h = lerp(-1.65, h, smoothstep(-2.4, 2.5, d));
    // Basalt stacks just far enough offshore for a ship to pass between.
    for (const [cx, cz, r, rise] of [[6, 29, 4, 5.4], [24, 30, 3.7, 5], [28, 28, 2.7, 3.2], [39, 32, 4, 4.9], [61, 27, 5, 5]]) {
      h += w.blob(x, z, cx, cz, r) * (rise + 1.4 * rag(w, x, z, 0.42));
    }
    h = Math.max(h, lerp(-1.65, 0.18, 1 - smoothstep(1.6, 4.2, path(x, z, PASS))));
    return lerp(-1.6, h, smoothstep(-4, 2, edge + rag(w, x, z) * 1.8));
  },
  rocky(w, x, z, h) {
    if (x < -5 || z < -5 || x > 69 || z > 69) return smoothstep(0.3, 1.5, h);
    if (Math.abs(z - 30) < 5 && h > 0.45 && x < 45) return 0.95;
    return smoothstep(1.25, 2.45, spine(w, x, z) + rag(w, x, z) * 0.56);
  },
  snow: (w, x, z, h) => smoothstep(4.55, 6.6, h + rag(w, x, z) * 1.35),
  dry: (w, x, z) => w.blob(x, z, RED.x, RED.z, 12) * (0.85 + rag(w, x, z) * 0.5),
  forest(w, x, z, f) {
    return f + w.blob(x, z, 6, 52, 11) * 0.34 + w.blob(x, z, 38, 51, 13) * 0.33 + w.blob(x, z, 32, 11, 16) * 0.24;
  },
  scatter(w, x, z, rng, g) {
    if (within(CLEAR, x, z) || path(x, z, PASS) < 3.1) return;
    const stones = (x - 32) ** 2 + (z - 52) ** 2 < 6 || spine(w, x, z) > 0.67;
    if (stones && rng() < 0.76) w.addRock(x, z);
    else if (g === 0 && w.forestAt(x, z) > 0.54 && rng() < 0.51) tree(w, x, z, rng, z < 30);
  },
  setup(w, opts = {}) {
    const build = MENU.castle.map(([name, list]) => [name, name === 'Workshops' ? [...list, 'dragonfarm'] : list]);
    begin(w, {
      build,
      stock: { log: 14, plank: 68, stone: 84, gold: 10, grain: 22, bread: 20, sausage: 16, fish: 8, wine: 8, coal: 12, ore: 4, iron: 8,
        pig: 6, skin: 4, leather: 6, axe: 4, bow: 6, jerkin: 6, crossbow: 4, mail: 6, sword: 2, ironshield: 2 },
    });
    seam(w, 'coal', 8.5, 42.5, 2.6); seam(w, 'coal', 36, 41, 2.4);
    seam(w, 'iron', 28, 42, 2.3); seam(w, 'gold', 28, 57, 2.5);
    const town = village(w, {
      streets: [[6, 44, 30, 44], [5, 50, 32, 50], [7, 56, 26, 56], [18, 42, 18, 56], [26, 44, 26, 55]],
      store: [14, 47],
      buildings: [
        ['dragonfarm', 13, 41], ['coalmine', 8, 42], ['watchtower', 11, 38], ['barracks', 23, 41],
        ['pigfarm', 7, 48], ['tannery', 11, 48], ['school', 20, 48], ['quarry', 27, 48], ['sawmill', 30, 48],
        ['farm', 7, 54], ['farm', 11, 54], ['mill', 15, 54], ['bakery', 19, 54], ['inn', 22, 53],
        ['woodcutter', 33, 48], ['woodcutter', 4, 48], ['weaponshop', 27, 46], ['armorshop', 30, 46],
      ],
    });
    folk(w, 18, 5);
    // There is food and fuel for a first order within arm's reach of the nest.
    Object.assign(town.dragonfarm[0].inp, { coal: 2, pig: 2, leather: 1 });
    afloat(w, 'ship', 32, 31, -1.18); afloat(w, 'boat', 20, 33, 0.6);
    landmark(w, 'ruin', 43, 42, -0.35); landmark(w, 'stones', 32, 16, 0.17, 3);
    const B = war(w, opts);
    fort(w, 'dragonfarm', 12, 14, 1);
    fort(w, 'watchtower', 18, 17, 1);
    curtain(w, [[9, 15], [9, 19], [17, 19]], { team: 1, closed: false, gates: [[14, 19]] });
    fort(w, 'keep', 45, 11, 1);
    fort(w, 'barracks', 40, 11, 1); fort(w, 'chapel', 51, 12, 1);
    curtain(w, [[41, 6], [51, 6], [54, 9], [54, 17], [51, 20], [41, 20], [38, 17], [38, 9]],
      { team: 1, gates: [[46, 20]], towers: [[41, 20], [51, 20], [54, 9]] });
    const guard = B.addCamp({ x: 38.5, z: 17.5, name: 'The Red Rider', kind: 'dragon', n0: 0, leash: 15, alarm: 0 });
    B.post(1, 'dragon', 1, guard.x, guard.z, -0.72, 1, guard);
    const crag = B.addCamp({ x: 48.5, z: 15.5, name: 'The garrison', kind: 'crossbowman', n0: 0, leash: 9, alarm: 0 });
    B.post(1, 'crossbowman', 4, 48.5, 16.5, 0, 4, crag);
    B.post(1, 'swordsman', 6, 46.5, 18.5, 0, 3, crag);
    const hearth = B.addCamp({ x: RED.x, z: RED.z + 2, name: 'The nest guard', kind: 'bowman', n0: 0, leash: 9, alarm: 0 });
    B.post(1, 'bowman', 4, hearth.x, hearth.z + 0.5, 0, 4, hearth);
    army(w, opts.army || [
      ['dragon', 1, 1, 23.8, 46.5, -0.66], ['crossbowman', 5, 5, 14.5, 39.5],
      ['bowman', 6, 3, 23, 39.5], ['swordsman', 6, 3, 26, 39.5],
    ]);
    find(w, { x: 32.5, z: 18.5, kind: 'fire', mend: true, give: { pig: 4, leather: 2, coal: 4 },
      hintAt: 145, hint: 'Fly to the standing stones between the two forts. The spring there heals your whole army once.',
      say: 'The spring mends every wound. The shepherds give you supplies for two more dragons.' });
    w.script.flight = opts.raids?.length === 0 ? null : FIRST_FLIGHT;
  },
  nextRaid(w) {
    return w.script.flight != null && nursery(w) ? Math.max(0, w.script.flight - w.clock) : null;
  },
  tick(w) {
    const sc = w.script;
    if (!sc.told && w.clock >= 15) {
      sc.told = true;
      if (!w.buildings.some((b) => b.brood)) w.note('Select the Dragon Farm beside the blue spire and choose Raise dragon. The first supplies are ready.', 15, 42.5);
    }
    if (!sc.orders && w.clock >= 27) {
      sc.orders = true;
      const rider = w.battle.squads.find((s) => !s.team && s.kind === 'dragon');
      if (rider?.order === 'hold' && rider.cz > 42) w.note('Press 1 to choose your rider. Click a target across the water, then press Y to follow the attack.', rider.cx, rider.cz);
    }
    if (sc.flight == null || w.won) return;
    const farm = nursery(w);
    if (!farm) {
      sc.flight = null;
      w.note('The red nest is ash. No more riders will cross the strait. The north wall of Ember Keep is the least defended.', RED.x, RED.z, 'good');
      return;
    }
    if (w.clock >= sc.flight - 35 && !sc.warned) {
      sc.warned = true;
      w.note('A red dragon is readying for flight. Keep your crossbows by the farm or strike the red nest first!', farm.cx, farm.cz, 'warn');
    }
    if (w.clock < sc.flight) return;
    const target = w.buildings.find((b) => b.def.nest && !b.team) || w.store;
    const from = { x: farm.cx + NEST.x, z: farm.cz + NEST.z };
    const wave = w.battle.raid([['dragon', 1, 1]], from, { x: target.cx, z: target.cz });
    takeWing(w, farm, w.battle.live.find((u) => u.squad.wave === wave.id));
    w.note('A dragon crosses the strait!', farm.cx, farm.cz, 'alarm');
    sc.flight += INTERVAL;
    sc.warned = false;
  },
};
