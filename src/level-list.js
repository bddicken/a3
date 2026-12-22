// The campaign's levels, in order: what each is called, what it asks of the player (`brief`: four to eight lines of
// verse, one to a line, that still name the work to be done), and where the camera starts.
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
//   { fall: type, name, n }  every building of that kind the enemy has, broken down (called `name` among the goals; `n` of them, if more than one)
//   { dragons: n }           riders raised from eggs at a Dragon Farm
//   { engines: n }           siege engines built at the siege workshop
//   { ships: n, of }         ships launched from a shipyard (`of`: only this kind)
//   { landed: good, n }      so many of a good brought home by sea and put ashore at a shipyard
// A level may also have a `deadline` (seconds of play, and `late`, what to say when it has passed), and `march: true`
// where there is no village to build, only soldiers to command. `cam` is where the camera starts, `menuCam` the
// view behind the title menu.
const RIDERS = ['scout', 'knight'], IRON = ['swordsman', 'pikeman', 'crossbowman', 'knight'];
export const LEVELS = {
  1: {
    id: 1, n: 'I', name: 'The First Hearth', scenario: 'level1',
    brief: "Fell trees, saw planks, and quarry stone,\nand lay a road to call your own.\nThen farm and mill and bake the bread\nuntil the inn sees all are fed.",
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
    brief: "Raiders camp across the ford,\nand bread alone will turn no sword.\nKeep pigs, tan hides, arm twelve to fight,\nthen cross and break their camp outright.",
    cam: { tx: 30.5, tz: 41.5, yaw: 0.3, pitch: 0.59, dist: 34 },
    menuCam: { tx: 31, tz: 41, yaw: 0.8, pitch: 0.5, dist: 40 }, // (close on the village: the rest of the vale is still in the fog of war)
    goals: [
      { build: 'pigfarm' }, { build: 'butcher' }, { build: 'tannery' }, { build: 'weaponshop' }, { build: 'armorshop' },
      { build: 'barracks' }, { muster: 12 }, { rout: true },
    ],
  },
  3: {
    id: 3, n: 'III', name: 'The Iron Hills', scenario: 'level3',
    brief: "Robbers in mail hold the pass up high,\nand smoke will draw them by and by.\nDig coal and iron, smelt, and smith\narms for twelve to rout them with.",
    cam: { tx: 22, tz: 43, yaw: 0.3, pitch: 0.6, dist: 36 },
    menuCam: { tx: 22, tz: 43, yaw: 0.75, pitch: 0.5, dist: 42 },
    goals: [
      { build: 'coalmine' }, { build: 'ironmine' }, { build: 'smelter' }, { build: 'weaponsmith' }, { build: 'armorsmith' },
      { muster: 12, of: IRON, name: 'Soldiers in mail' }, { camp: 0 },
    ],
  },
  4: {
    id: 4, n: 'IV', name: 'The Causeways', scenario: 'level4',
    brief: "Two causeways cross the fen to you,\nand raiders come by one, then two.\nRaise two watchtowers, arm eight men,\nand beat five raids back to the fen.",
    cam: { tx: 31, tz: 39, yaw: 0.3, pitch: 0.62, dist: 42 },
    menuCam: { tx: 32, tz: 34, yaw: 0.8, pitch: 0.5, dist: 54 },
    goals: [{ build: 'watchtower', n: 2 }, { build: 'barracks' }, { muster: 8 }, { waves: 5 }],
  },
  5: {
    id: 5, n: 'V', name: 'The Dry Marches', scenario: 'level5',
    brief: "Horsemen burn what stands alone\nin these dry hills of dust and stone.\nMine gold, mint coin, and stable horse:\nsix riders break their camp by force.",
    cam: { tx: 20, tz: 43, yaw: 0.3, pitch: 0.6, dist: 36 },
    menuCam: { tx: 20, tz: 44, yaw: 0.8, pitch: 0.5, dist: 40 },
    goals: [
      { build: 'coalmine' }, { build: 'goldmine' }, { build: 'mint' }, { make: 'gold', n: 6 }, { build: 'stables' },
      { muster: 6, of: RIDERS, name: 'Riders' }, { camp: 0 },
    ],
  },
  6: {
    id: 6, n: 'VI', name: 'The Winter Pass', scenario: 'level6', march: true,
    brief: "No village here, no fresh recruits:\none company in frozen boots.\nThree posts bar the pass: take all three,\nand spend your soldiers sparingly.",
    cam: { tx: 13, tz: 52, yaw: 0.55, pitch: 0.62, dist: 32 },
    menuCam: { tx: 13, tz: 52, yaw: 1.0, pitch: 0.5, dist: 36 },
    goals: [{ camp: 0 }, { camp: 1 }, { camp: 2 }],
  },
  7: {
    id: 7, n: 'VII', name: "The King's Tithe", scenario: 'level7', late: 'The ship has sailed without the tithe',
    brief: "The king's ship waits upon the tide,\nand his steward will not be denied:\nfirst fish, then bread, wine, sausage, gold,\neach in store by the hour told.",
    cam: { tx: 28, tz: 35, yaw: 0.3, pitch: 0.6, dist: 36 },
    menuCam: { tx: 30, tz: 32, yaw: 0.9, pitch: 0.44, dist: 56 },
    goals: [{ due: 0 }, { due: 1 }, { due: 2 }, { due: 3 }, { due: 4 }], // (what each is, and by when: src/levels/level7.js)
  },
  8: {
    id: 8, n: 'VIII', name: 'Two Banners', scenario: 'level8',
    brief: "Two banners fly among the crags,\nand raiders march beneath both flags.\nGuard home, and choose which first to break:\nboth camps hold captives and stores to take.",
    cam: { tx: 30, tz: 43, yaw: 0.3, pitch: 0.6, dist: 40 },
    menuCam: { tx: 30, tz: 44, yaw: 0.8, pitch: 0.5, dist: 42 },
    goals: [{ camp: 0 }, { camp: 1 }],
  },
  9: {
    id: 9, n: 'IX', name: 'Siege of Harrowgate', scenario: 'level9',
    brief: "Road by road the host comes down\non Harrowgate, the hilltop town.\nThrough eight assaults the storehouse must stand.\nHold on: the king has word in hand.",
    cam: { tx: 32, tz: 35, yaw: 0.3, pitch: 0.64, dist: 48 },
    menuCam: { tx: 32, tz: 35, yaw: 0.8, pitch: 0.46, dist: 60 },
    goals: [{ waves: 8 }],
  },
  10: {
    id: 10, n: 'X', name: "The Warlord's Hold", scenario: 'level10',
    brief: "Carry the war to the warlord's door:\ntake the ford on the farther shore,\nscatter his horse, storm the hold on the hill.\nHe answers each loss, and he raids you still.",
    cam: { tx: 16, tz: 45, yaw: 0.3, pitch: 0.6, dist: 40 },
    menuCam: { tx: 15, tz: 46, yaw: 0.8, pitch: 0.5, dist: 40 },
    goals: [{ camp: 0 }, { camp: 1 }, { camp: 2 }],
  },
  // ---- the castle levels
  11: {
    id: 11, n: 'XI', name: 'Stone upon Stone', scenario: 'level11',
    brief: "By the king's charter, in the river's bend,\nraise a keep, with a wall to defend:\nclose the north neck and the southern ford,\nand river and crag will be your ward.\nSet a gate and two towers in the wall,\nthen hold it when four raids come to call.",
    cam: { tx: 32, tz: 36, yaw: 0.3, pitch: 0.62, dist: 44 },
    menuCam: { tx: 32, tz: 36, yaw: 0.8, pitch: 0.5, dist: 56 },
    goals: [{ build: 'keep' }, { build: 'gate' }, { build: 'walltower', n: 2 }, { walled: 'keep' }, { waves: 4 }],
  },
  12: {
    id: 12, n: 'XII', name: 'Siege of Highcrag', scenario: 'level12',
    brief: "Highcrag is yours: wall, tower and keep.\nThe host climbs the road and the western steep\nsix times, with rams and then catapults\nthat out-range your towers in their assaults.\nRide out and break them before the wall:\ncome what may, the keep must not fall.",
    cam: { tx: 36, tz: 33, yaw: 0.3, pitch: 0.64, dist: 50 },
    menuCam: { tx: 36, tz: 31, yaw: 0.8, pitch: 0.46, dist: 62 },
    goals: [{ waves: 6 }],
  },
  13: {
    id: 13, n: 'XIII', name: 'The Black Keep', scenario: 'level13',
    brief: "He has walled the pass above the ford,\nand the Black Keep beyond it sends its horde.\nBuild a siege workshop and two engines of war:\ncatapults for towers, rams for each door.\nGuard them with soldiers. Break the pass,\nthen the castle, and the Black Keep last.",
    cam: { tx: 16, tz: 46, yaw: 0.3, pitch: 0.6, dist: 40 },
    menuCam: { tx: 15, tz: 47, yaw: 0.8, pitch: 0.5, dist: 40 },
    goals: [{ build: 'siegeshop' }, { engines: 2 }, { camp: 0 }, { camp: 1 }, { fall: 'keep', name: 'The Black Keep' }],
  },
  14: {
    id: 14, n: 'XIV', name: 'The Ember Strait', scenario: 'level14',
    end: 'The smoke lifts. Blue sails fill the strait once more.',
    brief: "One dragon flies beneath your flag.\nRaise one more to storm the crag.\nBurn the red nest in the west,\nthen put the Red Rider to the test.\nBeware the bolts, fly high and sweep\na river of fire through Ember Keep.",
    cam: { tx: 19.2, tz: 41.8, yaw: 0.427, pitch: 0.597, dist: 33 },
    menuCam: { tx: 18.6, tz: 42.2, yaw: 0.43, pitch: 0.548, dist: 34 },
    goals: [{ dragons: 1 }, { fall: 'dragonfarm', name: 'Burn the red nest' }, { camp: 0 }, { fall: 'keep', name: 'Ember Keep' }],
  },
  // ---- the sea
  15: {
    id: 15, n: 'XV', name: 'The Iron Isle', scenario: 'level15',
    brief: "There is no iron here at home:\nit lies on an isle across the foam.\nBuild a shipyard, launch a cog,\nand fetch twelve iron by chart and log.\nTwo corsair cutters hunt the sound:\narm your own and run them aground.\nThen land your soldiers at Corsair Cove\nand turn them out of their treasure trove.",
    cam: { tx: 25, tz: 44, yaw: 0.36, pitch: 0.6, dist: 40 },
    menuCam: { tx: 28, tz: 41, yaw: 0.8, pitch: 0.46, dist: 46 },
    goals: [{ build: 'shipyard' }, { ships: 1, of: 'cog' }, { landed: 'iron', n: 12 }, { camp: 0 }, { camp: 1 }],
  },
  16: {
    id: 16, n: 'XVI', name: 'The Red Admiral', scenario: 'level16',
    end: "The Admiral's flag is down, and the whole sound is yours.",
    brief: "Red sails come over from the eastern shore,\nwhere the Admiral fits out more and more.\nLaunch a galleon, five guns a side,\nand break his fleet upon the tide.\nHis batteries out-range all ships at sea:\nland soldiers behind them, and silence all three.\nBurn his shipyard, breach the wall,\nand see that the Admiral's keep shall fall.",
    cam: { tx: 17, tz: 42, yaw: 0.4, pitch: 0.58, dist: 42 },
    menuCam: { tx: 19, tz: 40, yaw: 0.8, pitch: 0.44, dist: 46 },
    goals: [{ ships: 1, of: 'galleon' }, { camp: 0 }, { fall: 'battery', n: 3, name: 'Shore batteries' }, { fall: 'shipyard', name: 'The red shipyard' }, { fall: 'keep', name: "The Admiral's keep" }],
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
    if (g.n) return count(g.n - left.length, g.n);
    return { done: !left.length, busy: !!b && (b.hp ?? world.maxHp(b)) < world.maxHp(b), count: b && b.hp != null && b.hp < world.maxHp(b) ? `${Math.round((1 - b.hp / world.maxHp(b)) * 100)}%` : '' };
  }
  if (g.dragons) {
    const result = count(world.dragonsRaised || 0, g.dragons);
    result.busy ||= world.buildings.some((b) => !b.team && b.brood);
    return result;
  }
  if (g.engines) {
    const n = world.engines || 0;
    return { done: n >= g.engines, busy: n > 0 || world.buildings.some((b) => b.making), count: `${Math.min(n, g.engines)}/${g.engines}` };
  }
  if (g.ships) {
    const n = g.of ? world.launched?.[g.of] || 0 : world.ships || 0;
    return { done: n >= g.ships, busy: n > 0 || world.buildings.some((b) => !b.team && b.def.ships && b.making && (!g.of || b.making === g.of)), count: g.ships > 1 ? `${Math.min(n, g.ships)}/${g.ships}` : '' };
  }
  if (g.landed) return count(world.landed?.[g.landed] || 0, g.n);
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
