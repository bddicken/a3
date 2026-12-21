// The campaign's levels, in order: what each is called, what it asks of the player, and where the camera starts.
// (No pictures or pages here, so that tools/level-sim.mjs can read the same list the game does.)
// A goal is one of:
//   { build: type, n }       so many finished buildings of a kind (one, unless it says)
//   { road: n }              tiles of road laid
//   { make: good, n }        goods produced
//   { stock: good, n }       so many of a good lying in the storehouse at once
//   { muster: n, of, name }  soldiers turned out by the barracks (`of`: only these kinds, called `name`)
//   { rout: true }           the enemy beaten to the last man
//   { camp: i }              the enemy's i-th camp beaten to the last man
//   { waves: n }             so many raids beaten off
//   { due: i }               the i-th of the goods the level's rules call for, handed over (world.rules.dues)
//   { walled: type }         a finished building of that kind standing inside a closed ring of walls
//   { fall: type, name }     every building of that kind the enemy has, broken down (called `name` among the goals)
//   { engines: n }           siege engines built at the siege workshop
// A level may also have a `deadline` (seconds of play, and `late`, what to say when it has passed), and `march: true`
// where there is no village to build, only soldiers to command. `cam` is where the camera starts, `menuCam` the
// view behind the title menu.
const RIDERS = ['scout', 'knight'], IRON = ['swordsman', 'pikeman', 'crossbowman', 'knight'];
export const LEVELS = {
  1: {
    id: 1, n: 'I', name: 'The First Hearth', scenario: 'level1',
    brief: 'Raise a village that feeds itself.',
    cam: { tx: 33.5, tz: 36, yaw: 0.36, pitch: 0.59, dist: 30 },
    menuCam: { tx: 31, tz: 37, yaw: 0.7, pitch: 0.42, dist: 46 },
    goals: [
      { build: 'woodcutter' }, { build: 'sawmill' }, { build: 'quarry' }, { road: 8 },
      { build: 'farm' }, { build: 'mill' }, { build: 'bakery' }, { build: 'inn' },
      { make: 'bread', n: 12 },
    ],
  },
  2: {
    id: 2, n: 'II', name: "Raiders' Ford", scenario: 'level2',
    brief: 'Arm the village and drive the raiders from their camp across the river.',
    cam: { tx: 30.5, tz: 41.5, yaw: 0.3, pitch: 0.59, dist: 34 },
    menuCam: { tx: 31, tz: 41, yaw: 0.8, pitch: 0.5, dist: 40 }, // (close on the village: the rest of the vale is still in the fog of war)
    goals: [
      { build: 'pigfarm' }, { build: 'butcher' }, { build: 'tannery' }, { build: 'weaponshop' }, { build: 'armorshop' },
      { build: 'barracks' }, { muster: 12 }, { rout: true },
    ],
  },
  3: {
    id: 3, n: 'III', name: 'Iron in the Hills', scenario: 'level3',
    brief: 'Robbers in mail hold the pass, and they will come down to see what your smoke is. Dig coal and iron from the seams in the hillside, forge arms to match theirs, and clear them out.',
    cam: { tx: 22, tz: 43, yaw: 0.3, pitch: 0.6, dist: 36 },
    menuCam: { tx: 22, tz: 43, yaw: 0.75, pitch: 0.5, dist: 42 },
    goals: [
      { build: 'coalmine' }, { build: 'ironmine' }, { build: 'smelter' }, { build: 'weaponsmith' }, { build: 'armorsmith' },
      { muster: 12, of: IRON, name: 'Soldiers in mail' }, { camp: 0 },
    ],
  },
  4: {
    id: 4, n: 'IV', name: 'The Causeways', scenario: 'level4',
    brief: 'Raiders are coming over the fen, by one causeway and then by both. Build watchtowers, arm the village, and beat off five raids.',
    cam: { tx: 31, tz: 39, yaw: 0.3, pitch: 0.62, dist: 42 },
    menuCam: { tx: 32, tz: 34, yaw: 0.8, pitch: 0.5, dist: 54 },
    goals: [{ build: 'watchtower', n: 2 }, { build: 'barracks' }, { muster: 8 }, { waves: 5 }],
  },
  5: {
    id: 5, n: 'V', name: 'The Dry Marches', scenario: 'level5',
    brief: 'Bare hills, no water, and horsemen who burn what they can reach. Strike gold, raise riders of your own, and break their camp.',
    cam: { tx: 20, tz: 43, yaw: 0.3, pitch: 0.6, dist: 36 },
    menuCam: { tx: 20, tz: 44, yaw: 0.8, pitch: 0.5, dist: 40 },
    goals: [
      { build: 'coalmine' }, { build: 'goldmine' }, { build: 'mint' }, { make: 'gold', n: 6 }, { build: 'stables' },
      { muster: 6, of: RIDERS, name: 'Riders' }, { camp: 0 },
    ],
  },
  6: {
    id: 6, n: 'VI', name: 'The Winter Pass', scenario: 'level6', march: true,
    brief: 'No village this time: one company, snow, and three positions to carry before the pass is open. Fresh men are a long way behind you.',
    cam: { tx: 13, tz: 52, yaw: 0.55, pitch: 0.62, dist: 32 },
    menuCam: { tx: 13, tz: 52, yaw: 1.0, pitch: 0.5, dist: 36 },
    goals: [{ camp: 0 }, { camp: 1 }, { camp: 2 }],
  },
  7: {
    id: 7, n: 'VII', name: "The King's Tithe", scenario: 'level7', late: 'The ship has sailed without the tithe',
    brief: "The king's ship lies off the beach, and his steward calls for the tithe one thing at a time: fish first, then bread, wine, sausages and gold. Have each ready by its hour.",
    cam: { tx: 28, tz: 35, yaw: 0.3, pitch: 0.6, dist: 36 },
    menuCam: { tx: 30, tz: 32, yaw: 0.9, pitch: 0.44, dist: 56 },
    goals: [{ due: 0 }, { due: 1 }, { due: 2 }, { due: 3 }, { due: 4 }], // (what each is, and by when: src/levels/level7.js)
  },
  8: {
    id: 8, n: 'VIII', name: 'Two Banners', scenario: 'level8',
    brief: 'Two war bands have camped in the crags, and each sends raiders until its camp is broken. Hold the village, and choose which to break first: each holds captives and stores worth having.',
    cam: { tx: 30, tz: 43, yaw: 0.3, pitch: 0.6, dist: 40 },
    menuCam: { tx: 30, tz: 44, yaw: 0.8, pitch: 0.5, dist: 42 },
    goals: [{ camp: 0 }, { camp: 1 }],
  },
  9: {
    id: 9, n: 'IX', name: 'The Siege of Harrowgate', scenario: 'level9',
    brief: 'The whole host is coming down on the town, road by road. Hold Harrowgate through eight assaults: the storehouse must not burn. Word has gone to the king.',
    cam: { tx: 32, tz: 35, yaw: 0.3, pitch: 0.64, dist: 48 },
    menuCam: { tx: 32, tz: 35, yaw: 0.8, pitch: 0.46, dist: 60 },
    goals: [{ waves: 8 }],
  },
  10: {
    id: 10, n: 'X', name: "The Warlord's Hold", scenario: 'level10',
    brief: 'Carry the war to him. Take the ford, scatter his horsemen, and storm the hold on the hill. He raids while you prepare, and he answers every camp you take.',
    cam: { tx: 16, tz: 45, yaw: 0.3, pitch: 0.6, dist: 40 },
    menuCam: { tx: 15, tz: 46, yaw: 0.8, pitch: 0.5, dist: 40 },
    goals: [{ camp: 0 }, { camp: 1 }, { camp: 2 }],
  },
  // ---- the castle levels
  11: {
    id: 11, n: 'XI', name: 'Stone upon Stone', scenario: 'level11',
    brief: "The king's charter: fortify the river bend. Wall off the neck of land to the north and the ford to the south (river and crag do the rest), set a gate and towers in the wall, and raise a keep behind it. Then hold it, when the raiders come to see what you have built.",
    cam: { tx: 32, tz: 36, yaw: 0.3, pitch: 0.62, dist: 44 },
    menuCam: { tx: 32, tz: 36, yaw: 0.8, pitch: 0.5, dist: 56 },
    goals: [{ build: 'keep' }, { build: 'gate' }, { build: 'walltower', n: 2 }, { walled: 'keep' }, { waves: 4 }],
  },
  12: {
    id: 12, n: 'XII', name: 'The Siege of Highcrag', scenario: 'level12',
    brief: 'Highcrag is yours to hold: walls, towers, two gates and the keep. The host comes up the valley road and round by the western ramp, six assaults, with rams and then catapults. Catapults out-range every tower: ride out and break them. The keep must not fall.',
    cam: { tx: 36, tz: 33, yaw: 0.3, pitch: 0.64, dist: 50 },
    menuCam: { tx: 36, tz: 31, yaw: 0.8, pitch: 0.46, dist: 62 },
    goals: [{ waves: 6 }],
  },
  13: {
    id: 13, n: 'XIII', name: 'The Black Keep', scenario: 'level13',
    brief: 'This time the castle is his. He has walled the pass above the ford, and beyond it stands the Black Keep, whose garrison raids you while it lasts. Build a siege workshop: catapults for his towers, rams for his gates, soldiers to guard them. Break the pass, then the castle, then the keep itself.',
    cam: { tx: 16, tz: 46, yaw: 0.3, pitch: 0.6, dist: 40 },
    menuCam: { tx: 15, tz: 47, yaw: 0.8, pitch: 0.5, dist: 40 },
    goals: [{ build: 'siegeshop' }, { engines: 2 }, { camp: 0 }, { camp: 1 }, { fall: 'keep', name: 'The Black Keep' }],
  },
};

// How a goal stands in a world: { done, busy (begun but not finished), count (what to show beside it) }.
const count = (have, need) => ({ done: have >= need, busy: have > 0, count: `${Math.min(have, need)}/${need}` });
export function goalState(world, g) {
  const B = world.battle;
  if (g.build) {
    const n = world.buildings.filter((b) => b.type === g.build && b.state === 'done' && !b.team).length, need = g.n || 1;
    return { done: n >= need, busy: n < need && world.buildings.some((b) => b.type === g.build && b.state !== 'done' && !b.team), count: need > 1 ? `${Math.min(n, need)}/${need}` : '' };
  }
  if (g.walled) {
    const mine = world.buildings.filter((b) => b.type === g.walled && !b.team);
    return { done: mine.some((b) => b.state === 'done' && world.enclosed(b)), busy: mine.length > 0, count: '' };
  }
  if (g.fall) {
    const left = world.buildings.filter((b) => b.type === g.fall && b.team === 1), b = left[0];
    return { done: !left.length, busy: !!b && (b.hp ?? world.maxHp(b)) < world.maxHp(b), count: b && b.hp != null && b.hp < world.maxHp(b) ? `${Math.round((1 - b.hp / world.maxHp(b)) * 100)}%` : '' };
  }
  if (g.engines) {
    const n = world.engines || 0;
    return { done: n >= g.engines, busy: n > 0 || world.buildings.some((b) => b.making), count: `${Math.min(n, g.engines)}/${g.engines}` };
  }
  if (g.rout) {
    const all = B?.foes0 || 0, left = B ? B.alive(1) : 0;
    return { done: all > 0 && !left, busy: left < all, count: `${all - left}/${all}` };
  }
  if (g.camp != null) {
    const c = B.camps[g.camp], left = B.campLeft(c);
    return { done: !left, busy: left < c.n0, count: `${c.n0 - left}/${c.n0}` };
  }
  if (g.waves) {
    const beaten = Math.min(g.waves, B.wavesBeaten());
    return { done: beaten >= g.waves && B.waves.length >= g.waves, busy: B.waves.length > beaten, count: `${beaten}/${g.waves}` };
  }
  if (g.due != null) {
    const d = world.rules.dues[g.due], sent = (world.shipped || 0) > g.due, have = Math.min(d.n, world.stock[d.res] || 0);
    return { done: sent, busy: !sent && (world.shipped || 0) === g.due, count: `${have}/${d.n}` };
  }
  if (g.road) return count(world.roadsBuilt() - world.roads0, g.road);
  if (g.stock) return count(world.stock[g.stock] || 0, g.n);
  if (g.muster) return count(g.of ? g.of.reduce((n, k) => n + (world.musteredOf?.[k] || 0), 0) : world.mustered || 0, g.muster);
  return count(world.made[g.make] || 0, g.n);
}
