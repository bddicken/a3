// Game simulation: map, pathfinding, buildings, units and the goods economy.
// Nothing in here knows about rendering.

import { mulberry32, makeNoise, fbm, lerp, clamp, smoothstep } from './noise.js';
import { Battle, ENGINES } from './battle.js';
import { CLUTCH, tendDragon } from './dragons.js';
import { BATTERY, SHIPS, porters, tendShipyard } from './ships.js';
import { pierFor, underPier } from './sea.js';
import { SCENARIOS, DEMOS } from './levels.js';
import { fort, curtain, war } from './levels/tools.js';

export const N = 64; // map is N x N tiles, one tile = one world unit
export const GROUND = { GRASS: 0, SAND: 1, WATER: 2, ROCK: 3 }; // (water and bare rock, 2 and up, cannot be walked or built on)
// What a mine digs: a level may lay seams of these in its hills, and a mine must then stand on one (see canPlace).
export const SEAMS = ['', 'coal', 'iron', 'gold'];

export const RES_NAMES = {
  log: 'Logs', plank: 'Planks', stone: 'Stone',
  grain: 'Grain', flour: 'Flour', bread: 'Bread', pig: 'Pigs', sausage: 'Sausages', wine: 'Wine', fish: 'Fish',
  skin: 'Hides', leather: 'Leather', coal: 'Coal', ore: 'Iron ore', goldore: 'Gold ore', iron: 'Iron', gold: 'Gold', horse: 'Horses',
  axe: 'Axes', spear: 'Spears', bow: 'Bows', shield: 'Wooden shields', jerkin: 'Leather armour',
  sword: 'Swords', pike: 'Pikes', crossbow: 'Crossbows', ironshield: 'Iron shields', mail: 'Iron armour',
};
export const RES = Object.keys(RES_NAMES);
export const RES_GROUPS = [
  ['Building', ['log', 'plank', 'stone']],
  ['Food', ['grain', 'flour', 'bread', 'pig', 'sausage', 'wine', 'fish']],
  ['Materials', ['skin', 'leather', 'coal', 'ore', 'goldore', 'iron', 'gold', 'horse']],
  ['Arms', ['axe', 'spear', 'bow', 'shield', 'jerkin', 'sword', 'pike', 'crossbow', 'ironshield', 'mail']],
];

// The arms can be asked for by number at the workshop that makes them (see World.order): what has been asked
// for is made before anything else there, and that workshop is brought what it works with before the others.
const ARMS = new Set(RES_GROUPS[3][1]);
export const orderable = (def) => (def.outs || (def.in && def.out ? [def.out] : [])).filter((r) => ARMS.has(r));

// A workshop turns `in` (one of each) into `out` every `work` seconds while its
// worker is inside; `outs` cycles through several products, `also` is a
// by-product, and no `in` at all means it produces from its own plot.
export const BUILDINGS = {
  storehouse: {
    name: 'Storehouse', w: 3, h: 3, cost: { plank: 6, stone: 5 }, buildTime: 30, hp: 420,
    desc: 'Where all goods are kept. Carriers and builders live here.',
  },
  woodcutter: {
    name: "Woodcutter's Lodge", short: 'Woodcutter', w: 2, h: 2, cost: { plank: 3, stone: 2 }, buildTime: 14,
    worker: 'woodcutter', out: 'log',
    desc: 'Fells nearby trees for logs and replants saplings.',
  },
  sawmill: {
    name: 'Sawmill', w: 3, h: 2, cost: { plank: 4, stone: 3 }, buildTime: 18,
    worker: 'sawyer', in: ['log'], out: 'plank', outN: 2,
    desc: 'Saws each log into two planks.',
  },
  quarry: {
    name: 'Quarry Hut', short: 'Quarry', w: 2, h: 2, cost: { plank: 3, stone: 2 }, buildTime: 14,
    worker: 'mason', out: 'stone',
    desc: 'Cuts stone from nearby outcrops.',
  },
  farm: {
    name: 'Farm', w: 3, h: 2, cost: { plank: 4, stone: 3 }, buildTime: 18,
    worker: 'farmer', out: 'grain',
    desc: 'Sows and harvests grain on the fields in front of it.',
  },
  // ---- food
  mill: {
    name: 'Windmill', w: 2, h: 2, cost: { plank: 4, stone: 3 }, buildTime: 18,
    worker: 'miller', in: ['grain'], out: 'flour',
    desc: 'Grinds grain into flour.',
  },
  bakery: {
    name: 'Bakery', w: 2, h: 2, cost: { plank: 4, stone: 3 }, buildTime: 18,
    worker: 'baker', in: ['flour'], out: 'bread', outN: 2,
    desc: 'Bakes two loaves from each sack of flour.',
  },
  pigfarm: {
    name: 'Pig Farm', w: 3, h: 2, cost: { plank: 4, stone: 3 }, buildTime: 18,
    worker: 'swineherd', in: ['grain'], out: 'pig', also: 'skin', work: 12,
    desc: 'Fattens pigs on grain. Gives pigs for the butcher and hides for the tannery.',
  },
  butcher: {
    name: "Butcher's", short: 'Butcher', w: 2, h: 2, cost: { plank: 4, stone: 3 }, buildTime: 18,
    worker: 'butcher', in: ['pig'], out: 'sausage', outN: 3,
    desc: 'Makes sausages from pigs.',
  },
  vineyard: {
    name: 'Vineyard', w: 3, h: 2, cost: { plank: 4, stone: 3 }, buildTime: 18,
    worker: 'vintner', in: [], out: 'wine', work: 16,
    desc: 'Grows grapes on its own rows and presses them into wine.',
  },
  fishery: {
    name: "Fisher's Hut", short: 'Fisher', w: 2, h: 2, cost: { plank: 3, stone: 1 }, buildTime: 14,
    worker: 'fisher', out: 'fish',
    desc: 'Catches fish from the nearest shore. Build it near water.',
  },
  inn: {
    name: 'Inn', w: 3, h: 3, cost: { plank: 6, stone: 5 }, buildTime: 28,
    worker: 'innkeeper', accept: ['bread', 'sausage', 'wine', 'fish'],
    desc: 'Serves bread, sausages, wine and fish to the villagers.',
  },
  // ---- mining and metal
  coalmine: {
    name: 'Coal Mine', w: 2, h: 2, cost: { plank: 5, stone: 3 }, buildTime: 20,
    worker: 'miner', in: [], out: 'coal', work: 11, seam: 'coal',
    desc: 'Digs coal for the smelters and smithies.',
  },
  ironmine: {
    name: 'Iron Mine', w: 2, h: 2, cost: { plank: 5, stone: 3 }, buildTime: 20,
    worker: 'miner', in: [], out: 'ore', work: 12, seam: 'iron',
    desc: 'Digs iron ore.',
  },
  goldmine: {
    name: 'Gold Mine', w: 2, h: 2, cost: { plank: 5, stone: 3 }, buildTime: 20,
    worker: 'miner', in: [], out: 'goldore', work: 14, seam: 'gold',
    desc: 'Digs gold ore.',
  },
  smelter: {
    name: 'Iron Smelter', short: 'Smelter', w: 2, h: 2, cost: { plank: 4, stone: 5 }, buildTime: 20,
    worker: 'smelter', in: ['ore', 'coal'], out: 'iron', work: 9,
    desc: 'Smelts iron ore with coal into iron bars.',
  },
  mint: {
    name: 'Mint', w: 2, h: 2, cost: { plank: 4, stone: 5 }, buildTime: 20,
    worker: 'smelter', in: ['goldore', 'coal'], out: 'gold', work: 9,
    desc: 'Refines gold ore with coal into gold, which pays for training.',
  },
  tannery: {
    name: 'Tannery', w: 2, h: 2, cost: { plank: 4, stone: 2 }, buildTime: 16,
    worker: 'tanner', in: ['skin'], out: 'leather', outN: 2, work: 9,
    desc: 'Tans hides into leather.',
  },
  // ---- workshops
  weaponshop: {
    name: 'Weapon Workshop', short: 'Weapon shop', w: 2, h: 2, cost: { plank: 5, stone: 2 }, buildTime: 18,
    worker: 'carpenter', in: ['plank'], outs: ['axe', 'spear', 'bow'], work: 9,
    desc: 'Carves axes, spears and bows from planks, in turn.',
  },
  armorshop: {
    name: 'Armour Workshop', short: 'Armour shop', w: 2, h: 2, cost: { plank: 5, stone: 2 }, buildTime: 18,
    worker: 'tanner', in: ['leather', 'plank'], out: 'jerkin', also: 'shield', work: 10,
    desc: 'Makes leather armour and wooden shields.',
  },
  weaponsmith: {
    name: 'Weapon Smithy', short: 'Weaponsmith', w: 2, h: 2, cost: { plank: 4, stone: 5 }, buildTime: 20,
    worker: 'smith', in: ['iron', 'coal'], outs: ['sword', 'pike', 'crossbow'], work: 10,
    desc: 'Forges swords, pikes and crossbows from iron, in turn.',
  },
  armorsmith: {
    name: 'Armour Smithy', short: 'Armoursmith', w: 2, h: 2, cost: { plank: 4, stone: 5 }, buildTime: 20,
    worker: 'smith', in: ['iron', 'coal'], outs: ['mail', 'ironshield'], work: 10,
    desc: 'Forges iron armour and iron shields, in turn.',
  },
  stables: {
    name: 'Stables', w: 3, h: 2, cost: { plank: 5, stone: 3 }, buildTime: 20,
    worker: 'groom', in: ['grain'], out: 'horse', work: 20,
    desc: 'Raises horses on grain.',
  },
  dragonfarm: {
    name: 'Dragon Farm', w: 4, h: 3, cost: { plank: 10, stone: 12 }, buildTime: 40, hp: 310,
    worker: 'groom', nest: true, accept: Object.keys(CLUTCH.cost),
    desc: 'Coal warms the egg, pigs feed the hatchling and leather makes a saddle. A rider takes wing when the dragon is grown.',
  },
  siegeshop: {
    name: 'Siege Workshop', short: 'Siege shop', w: 3, h: 2, cost: { plank: 6, stone: 4 }, buildTime: 24,
    worker: 'carpenter', engines: true, accept: ['plank', 'iron'],
    desc: 'Builds catapults and rams from planks and iron.',
  },
  // (`pier`: it stands by the sea, and runs a jetty out to deep water; `slip`: with a slipway for hulls beside it)
  shipyard: {
    name: 'Shipyard', w: 4, h: 3, cost: { plank: 10, stone: 6 }, buildTime: 34, hp: 240,
    worker: 'carpenter', ships: true, pier: { slip: true }, accept: ['plank', 'iron'],
    desc: 'Builds and mends ships, and lands what they bring home. Build it by the sea.',
  },
  // ---- town and defence
  school: {
    name: 'Schoolhouse', short: 'School', w: 3, h: 2, cost: { plank: 5, stone: 4 }, buildTime: 22,
    train: ['carrier', 'builder'],
    desc: 'Trains new carriers and builders for one gold each.',
  },
  barracks: {
    name: 'Barracks', w: 3, h: 3, cost: { plank: 6, stone: 8 }, buildTime: 32,
    recruit: true,
    desc: 'Equips soldiers from the arms in your stores.',
  },
  watchtower: {
    name: 'Watchtower', w: 2, h: 2, cost: { plank: 3, stone: 6 }, buildTime: 22, hp: 170, tower: true,
    desc: 'Archers fire on enemies within 9 tiles.',
  },
  battery: {
    name: 'Shore Battery', short: 'Battery', w: 2, h: 2, cost: { plank: 4, stone: 8, iron: 2 }, buildTime: 26, hp: 380, tower: true, battery: true, shoot: BATTERY,
    desc: 'Two cannon that fire on ships within 11 tiles. No use against soldiers.',
  },
  townhall: {
    name: 'Town Hall', w: 3, h: 3, cost: { plank: 8, stone: 8 }, buildTime: 36, hp: 300,
    desc: 'The seat of the settlement.',
  },
  market: {
    name: 'Marketplace', short: 'Market', w: 3, h: 3, cost: { plank: 6, stone: 4 }, buildTime: 24,
    trade: true,
    desc: 'Trade surplus goods: swap ten of one for five of another.',
  },
  // (on another island: what is made there is brought down to it, and waits for a ship. Nobody builds one: they are found)
  quay: {
    name: 'Quay', w: 2, h: 2, cost: { plank: 4, stone: 6 }, buildTime: 20, hp: 200, quay: true, pier: {}, accept: RES,
    desc: 'Goods made on this island wait here for a cog.',
  },
  // ---- the castle. `ring`: a piece of the curtain (walls join to these and to the keep, and nobody walks through
  // them); `gate`: its owner's people pass; `shoot`: its archers' reach, pace and strength (see Battle.towers)
  palisade: {
    name: 'Palisade', w: 1, h: 1, cost: { log: 1 }, buildTime: 4, hp: 110, ring: true, wall: true, wood: true,
    desc: 'A wooden wall, cheap and quick to build. Drag to lay a run. Stone wall joins to it and can be built over it.',
  },
  wall: {
    name: 'Stone Wall', short: 'Wall', w: 1, h: 1, cost: { stone: 2 }, buildTime: 7, hp: 320, ring: true, wall: true,
    desc: 'A strong stone wall. Drag to lay a run, straight or diagonal. Joins to walls, towers, gates and the keep.',
  },
  gate: {
    name: 'Gatehouse', short: 'Gate', w: 1, h: 1, cost: { plank: 3, stone: 5 }, buildTime: 16, hp: 260, ring: true, gate: true,
    desc: 'A gate in the wall. Your people pass through; enemies must break it down. Can be built into an existing wall.',
  },
  walltower: {
    name: 'Wall Tower', short: 'Tower', w: 1, h: 1, cost: { plank: 3, stone: 8 }, buildTime: 20, hp: 460, ring: true, tower: true,
    shoot: { range: 9.5, period: 1.6, power: 52, speed: 14, h: 3.1 },
    desc: 'A tower on the wall. Archers fire on enemies within 9 tiles. Can be built on an existing wall.',
  },
  bastion: {
    name: 'Great Tower', short: 'Great tower', w: 2, h: 2, cost: { plank: 6, stone: 16 }, buildTime: 32, hp: 780, ring: true, tower: true,
    shoot: { range: 11, period: 1.15, power: 54, speed: 15, h: 3.8 },
    desc: 'A large corner tower, stronger than a wall tower. Archers fire on enemies within 11 tiles.',
  },
  keep: {
    name: 'Keep', w: 3, h: 3, cost: { plank: 14, stone: 30 }, buildTime: 70, hp: 1200, keep: true, tower: true,
    shoot: { range: 11.5, period: 1.1, power: 56, speed: 15, h: 5.0 },
    desc: "The castle's strongest building. Archers fire on enemies within 11 tiles.",
  },
  palace: {
    name: 'Palace', w: 4, h: 3, cost: { plank: 14, stone: 16, gold: 3 }, buildTime: 60, hp: 520, tax: 60,
    desc: 'Earns 1 gold a minute, or 2 inside a closed ring of walls.',
  },
  chapel: {
    name: 'Chapel', w: 2, h: 2, cost: { plank: 5, stone: 7 }, buildTime: 26, heal: 7.5,
    desc: 'Resting soldiers within 7 tiles heal 3 times as fast.',
  },
};
export const BUILD_GROUPS = [
  ['Basics', ['woodcutter', 'sawmill', 'quarry', 'farm']],
  ['Food', ['mill', 'bakery', 'pigfarm', 'butcher', 'vineyard', 'fishery', 'inn']],
  ['Mining', ['coalmine', 'ironmine', 'goldmine', 'smelter', 'mint', 'tannery']],
  ['Workshops', ['weaponshop', 'armorshop', 'weaponsmith', 'armorsmith', 'stables', 'siegeshop', 'dragonfarm', 'shipyard']],
  ['Town', ['school', 'barracks', 'watchtower', 'battery', 'townhall', 'market']],
  ['Castle', ['palisade', 'wall', 'gate', 'walltower', 'bastion', 'keep', 'palace', 'chapel']],
];
export const CASTLE_GROUP = BUILD_GROUPS[5];
export const BUILD_MENU = BUILD_GROUPS.flatMap((g) => g[1]);

// What the barracks hands each kind of soldier.
export const SOLDIERS = {
  militia: { name: 'Militia', kit: { axe: 1 } },
  axeman: { name: 'Axe Fighter', kit: { axe: 1, shield: 1, jerkin: 1 } },
  spearman: { name: 'Spearman', kit: { spear: 1, jerkin: 1 } },
  bowman: { name: 'Bowman', ranged: true, kit: { bow: 1, jerkin: 1 } },
  swordsman: { name: 'Swordsman', kit: { sword: 1, ironshield: 1, mail: 1 } },
  pikeman: { name: 'Pikeman', kit: { pike: 1, mail: 1 } },
  crossbowman: { name: 'Crossbowman', ranged: true, kit: { crossbow: 1, mail: 1 } },
  scout: { name: 'Scout', mounted: true, kit: { axe: 1, shield: 1, jerkin: 1, horse: 1 } },
  knight: { name: 'Knight', mounted: true, kit: { sword: 1, ironshield: 1, mail: 1, horse: 1 } },
};
export const SOLDIER_KINDS = ['guard', ...Object.keys(SOLDIERS)];

const VILLAGE = { x: 31.5, z: 35.5, r: 9.5 };
// the demo village's castle, on a rise north of it: the corners of its curtain wall (tiles), and the gate on the avenue
const CASTLE = { x0: 24, z0: 10, x1: 42, z1: 22, gate: 33 };
const LEVEL1 = { x: 33.5, z: 35.5, r: 5.5 };
// The second level: a village south of a river, a raiders' camp on the rise beyond it, one ford between.
const LEVEL2 = { x: 30.5, z: 42.5, r: 7 };
const CAMP = { x: 40.5, z: 13.5 }, FORD = { x: 30 };
const riverZ = (x) => 25.5 + Math.sin(x * 0.16 + 0.6) * 2.2 + Math.sin(x * 0.07 + 2) * 1.3;
// Which routine runs each kind of villager (default: the one named after it).
const BRAIN = {
  sawyer: 'insider', miller: 'insider', baker: 'insider', swineherd: 'insider', butcher: 'insider', vintner: 'insider',
  miner: 'insider', smelter: 'insider', smith: 'insider', carpenter: 'insider', tanner: 'insider', groom: 'insider', innkeeper: 'insider',
  militia: 'guard', axeman: 'guard', spearman: 'guard', bowman: 'guard', swordsman: 'guard', pikeman: 'guard', crossbowman: 'guard', scout: 'guard', knight: 'guard',
};
// What the trades that work indoors do when they step outside for a while.
const CHORES = {
  vintner: { anim: 'pick', time: 9 }, swineherd: { anim: 'scatter', time: 7 }, groom: { anim: 'dig', time: 8 },
  innkeeper: { anim: 'serve', time: 9, back: true },
};
// The bench, block or anvil a workshop sets up outside its door, and what its
// worker does there. `off` is how far back from it they stand, in metres.
export const STATIONS = {
  weaponsmith: { kind: 'anvil', anim: 'forge', off: 0.56 }, armorsmith: { kind: 'anvil', anim: 'forge', off: 0.56 },
  weaponshop: { kind: 'sawhorse', anim: 'saw', off: 0.5 }, siegeshop: { kind: 'sawhorse', anim: 'saw', off: 0.5 }, shipyard: { kind: 'sawhorse', anim: 'saw', off: 0.5 }, sawmill: { kind: 'sawhorse', anim: 'saw', off: 0.5 },
  armorshop: { kind: 'frame', anim: 'scrape', off: 0.46 }, tannery: { kind: 'frame', anim: 'scrape', off: 0.46 },
  butcher: { kind: 'block', anim: 'cleave', off: 0.52 }, mill: { kind: 'sacks', anim: 'scoop', off: 0.5 }, bakery: { kind: 'table', anim: 'knead', off: 0.5 },
  smelter: { kind: 'crucible', anim: 'stoke', off: 0.56 }, mint: { kind: 'crucible', anim: 'stoke', off: 0.56 },
  coalmine: { kind: 'heap', anim: 'work', off: 0.7, tint: 'coal' }, ironmine: { kind: 'heap', anim: 'work', off: 0.7, tint: 'iron' }, goldmine: { kind: 'heap', anim: 'work', off: 0.7, tint: 'gold' },
};
// Who holds the raiders' camp in the second level: [kind, men, files, place across the camp, place in front of the fire].
// (Set with tools/level2-sim.mjs so that the twelve soldiers the level asks for, sent straight at the camp with no
// more thought than that, win about three times in four, nine rarely do, and fifteen always.)
export const RAIDERS = [['militia', 6, 3, -3.4, 2.4], ['axeman', 3, 3, 0, 3.2], ['spearman', 3, 3, 3.4, 2.4], ['bowman', 3, 3, 0, 1.2]];
// How far each of ours can see into the fog of war, in tiles.
const SIGHT = { house: 10, site: 6, villager: 6, soldier: 10, ship: 13 };
const HUNGER = 900; // seconds from a full belly to an empty one
const FULL = 6; // goods waiting at a building's door at which its worker stops until some are carried off
export const MAX_ORDER = 99; // the most of one thing a workshop can be asked for at a time
const PATIENCE = 0.75; // carriers: each second somebody has waited counts like this many tiles less to walk
const MUSTER_ORDER = ['militia', 'axeman', 'spearman', 'swordsman', 'pikeman', 'bowman', 'crossbowman'];
// Mostly middling trees, with the odd sapling-sized one and a few giants.
const treeSize = (r) => (r > 0.93 ? 1.4 + (r - 0.93) * 4 : 0.7 + r * 0.66);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

class Heap {
  constructor() { this.f = []; this.v = []; }
  get size() { return this.v.length; }
  clear() { this.f.length = 0; this.v.length = 0; }
  push(f, v) {
    const F = this.f, V = this.v;
    let i = V.length;
    F.push(f); V.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (F[p] <= f) break;
      F[i] = F[p]; V[i] = V[p];
      i = p;
    }
    F[i] = f; V[i] = v;
  }
  pop() {
    const F = this.f, V = this.v;
    const top = V[0];
    const lf = F.pop(), lv = V.pop();
    const n = V.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && F[c + 1] < F[c]) c++;
        if (F[c] >= lf) break;
        F[i] = F[c]; V[i] = V[c];
        i = c;
      }
      F[i] = lf; V[i] = lv;
    }
    return top;
  }
}

export class World {
  // scenario: 'town' (the demo village and its castle), 'battle' (two armies on an open field), or a level of the game:
  // 'level1' (an empty valley to settle), 'level2' (a village to arm against the raiders over the river), or one of
  // 'level3' to 'level10', which are each described in a file of their own (levels.js)
  constructor(seed = 11, opts = {}) {
    this.scenario = opts.scenario || 'town';
    // the later levels are each described in levels.js: their land, what stands on it at the start, what happens as they are played
    const S = this._def = SCENARIOS[this.scenario] || DEMOS[this.scenario] || null;
    this.centre = S ? S.centre : this.scenario === 'level1' ? LEVEL1 : this.scenario === 'level2' ? LEVEL2 : VILLAGE; // where the settlement stands
    this.biome = S?.biome || null; // the look of the country, where it is not plain green meadow (see view.js)
    this.made = {}; // how much of each good has been produced, for the level's goals
    this.rng = mulberry32(seed);
    this.nH = makeNoise(seed * 3 + 1);
    this.nF = makeNoise(seed * 5 + 2);
    this.nR = makeNoise(seed * 7 + 3);

    this.hv = new Float32Array((N + 1) * (N + 1)); // vertex heights
    this.ground = new Uint8Array(N * N);
    this.road = new Uint8Array(N * N); // 0 none, 1 planned, 2 built
    this.bld = new Int16Array(N * N); // building id + 1
    this.treeAt = new Int32Array(N * N); // tree id + 1
    this.rockAt = new Int32Array(N * N); // rock id + 1
    this.fieldAt = new Int32Array(N * N); // field id + 1
    this.pierAt = new Uint8Array(N * N); // 1 where a jetty or a slipway runs over the beach: it can be walked on, and nothing else can stand there
    this.pierRev = 0; // goes up with every jetty built or lost (ships go round them: see sea.js)
    this.propAt = new Uint8Array(N * N); // 1 where something stands that is not a building: a tent, a fire, a line of stakes
    this.pass = new Uint8Array(N * N); // a gate that stands open to one side: that side's number + 1 (see walkable)
    this.side = 0; // whose steps are being worked out just now: ours (0) unless the battle says the enemy's (1)
    this.fortRev = 1; // goes up whenever a wall, tower, gate or keep is begun, finished or lost (what is walled in is worked out afresh)
    this.rubble = []; // where a piece of wall was broken down: { x, z }
    this.props = []; // { id, kind, x, z, rot }: what the raiders have put up (see setupLevel2)
    this.mustered = 0; // soldiers the barracks has turned out
    this.inland = S ? !!S.inland : this.scenario === 'level2'; // no sea round this map: the land runs on beyond its edges
    this.oreAt = new Uint8Array(N * N); // seams of coal, iron and gold (an index into SEAMS), where a level has them
    this.seams = false; // true where mines must stand on a seam
    this.clock = 0; // seconds of the level actually played (the world also runs behind the title menu; this does not)
    this.live = true;
    this.lost = null; // why the level is lost, once it is: 'store' (the storehouse burnt), 'army' (every soldier fallen), 'time'
    this.notes = []; // news for the player: { text, x, z, kind } (the game shows each and empties the list)
    this.seen = null; // fog of war, where a level has it: a mark on every tile that has been looked at (see seenAt)
    this.seenN = 0;
    this.lookT = 0;

    this.trees = new Map();
    this.rocks = new Map();
    this.fields = new Map();
    this.roadSites = new Map(); // tile index -> planned road
    this.buildings = [];
    this.units = [];
    this.events = [];
    this.nextId = 1;
    this.time = 0;
    this.dispatchT = 0;

    this.stock = {}; this.stockRes = {};
    for (const r of RES) { this.stock[r] = 0; this.stockRes[r] = 0; }
    Object.assign(this.stock, { log: 8, plank: 40, stone: 44, grain: 10, flour: 3, bread: 6, sausage: 3, wine: 3, fish: 3, coal: 6, ore: 3, goldore: 2, iron: 2, gold: 6, skin: 2, leather: 2 });
    this.meals = 0;

    this.groundDirty = true;
    this.terrainDirty = true;

    // pathfinding scratch
    this._g = new Float32Array(N * N);
    this._from = new Int32Array(N * N);
    this._stamp = new Int32Array(N * N);
    this._closed = new Int32Array(N * N);
    this._gen = 0;
    this._heap = new Heap();

    this.generate();
    if (this.scenario === 'battle') this.battle = new Battle(this, opts.battle);
    else if (this.scenario === 'level1') this.setupLevel1();
    else if (this.scenario === 'level2') this.setupLevel2(opts);
    else if (S) S.setup(this, opts);
    else this.setupStart();
  }

  // ---------------------------------------------------------------- map ----

  idx(x, z) { return z * N + x; }
  inb(x, z) { return x >= 0 && z >= 0 && x < N && z < N; }

  genHeight(x, z) {
    if (this._def) return this._def.height(this, x, z);
    if (this.scenario === 'battle') {
      // a broad, gently rolling meadow with the sea all round
      let h = 0.9 + (fbm(this.nH, x * 0.045, z * 0.045, 3) - 0.5) * 1.5 + this.blob(x, z, 10, 32, 12) * 0.5 + this.blob(x, z, 54, 30, 12) * 0.4;
      h = Math.max(h, 0.5);
      const e = Math.min(x, z, N - x, N - z) + (fbm(this.nH, x * 0.2, z * 0.2 + 90, 2) - 0.5) * 4;
      return lerp(-1.7, h, smoothstep(1.5, 7, e));
    }
    if (this.scenario === 'level1') {
      // a sheltered valley: open meadow round the first hearth, a river winding down the west side
      // to a bay, stony hills to the north-east
      let h = 0.8 + (fbm(this.nH, x * 0.05 + 7, z * 0.05 + 3, 3) - 0.5) * 1.8;
      h = Math.max(h, 0.45);
      h += this.blob(x, z, 51, 16, 14) * 2.3;
      h = lerp(h, 0.8, this.blob(x, z, LEVEL1.x, LEVEL1.z, 18) * 0.92);
      const rx = 15 + Math.sin(z * 0.17) * 3.5 + Math.sin(z * 0.07 + 1) * 2;
      h = lerp(h, -0.85, 1 - smoothstep(1.0, 3.4, Math.abs(x - rx)));
      h = lerp(h, -1.2, this.blob(x, z, 16, 55, 9));
      h = lerp(h, -0.9, this.blob(x, z, 22.5, 44.5, 7)); // a mere the river feeds, within a fisher's walk of the hearth
      const e = Math.min(x, z, N - x, N - z) + (fbm(this.nH, x * 0.2, z * 0.2 + 90, 2) - 0.5) * 5;
      return lerp(-1.7, h, smoothstep(1.5, 8, e));
    }
    if (this.scenario === 'level2') {
      // a broad vale cut in two by a river: the village meadow to the south, the raiders' rise to the north,
      // crags in the north-west and a stony shoulder east of the village
      let h = 0.85 + (fbm(this.nH, x * 0.05 + 21, z * 0.05 + 9, 3) - 0.5) * 1.7;
      h = Math.max(h, 0.5);
      h += this.blob(x, z, 11, 9, 12) * 2.1 + this.blob(x, z, 54, 40, 9) * 1.3;
      h = lerp(h, 0.8, this.blob(x, z, LEVEL2.x, LEVEL2.z, 21) * 0.93);
      h = lerp(h, 1.2, this.blob(x, z, CAMP.x, CAMP.z, 12) * 0.92);
      // this is inland country, not an island: the land runs on past the edge of the map on every side,
      // rising into the wooded hills that close the vale in
      const e = Math.min(x, z, N - x, N - z) + (fbm(this.nH, x * 0.2, z * 0.2 + 90, 2) - 0.5) * 5;
      h += (1 - smoothstep(1.5, 10, e)) * 1.5;
      // the river comes in at one side and leaves at the other; at the ford its bed comes up to a bank
      // of shingle that can be walked over
      const bed = lerp(-0.85, 0.1, 1 - smoothstep(2.3, 4.2, Math.abs(x - FORD.x)));
      return lerp(h, bed, 1 - smoothstep(0.9, 3.0, Math.abs(z - riverZ(x))));
    }
    let h = (fbm(this.nH, x * 0.05, z * 0.05, 4) - 0.5) * 3.4 + 1.0;
    h = Math.max(h, 0.42 + (fbm(this.nH, x * 0.11 + 40, z * 0.11, 2) - 0.5) * 0.5);
    // rocky high ground to the north-west
    h += this.blob(x, z, 12, 13, 13) * 2.4;
    // level ground for the town
    h = lerp(h, 0.8, this.blob(x, z, VILLAGE.x, VILLAGE.z, 30) * 0.94);
    // and a broad flat rise north of it for the castle, falling gently to the village and the shore
    const C = CASTLE, cx = (C.x0 + C.x1 + 1) / 2, cz = (C.z0 + C.z1) / 2 + 0.25;
    h = lerp(h, 1.4, 1 - smoothstep(0, 5, Math.hypot(Math.max(Math.abs(x - cx) - (C.x1 - C.x0) / 2 - 2.5, 0), Math.max(Math.abs(z - cz) - (C.z1 - C.z0) / 2 - 2.25, 0))));
    // a lake to the south-west and a pond to the north-east
    h = lerp(h, -1.3, this.blob(x, z, 15, 50, 10));
    h = lerp(h, -0.8, this.blob(x, z, 50, 14, 6));
    // the map is an island: fall away into the sea at the edges
    const e = Math.min(x, z, N - x, N - z) + (fbm(this.nH, x * 0.2, z * 0.2 + 90, 2) - 0.5) * 5;
    h = lerp(-1.7, h, smoothstep(1.5, 8, e));
    return h;
  }

  blob(x, z, cx, cz, r) {
    return 1 - smoothstep(r * 0.4, r, Math.hypot(x - cx, z - cz));
  }

  forestAt(x, z) {
    let f = fbm(this.nF, x * 0.085 + 10, z * 0.085 + 10, 3);
    if (this._def) return this._def.forest(this, x, z, f);
    if (this.scenario === 'level1') // woods to the north, a copse to the east, more along the river
      return f + this.blob(x, z, 33, 23, 10) * 0.34 + this.blob(x, z, 47, 39, 9) * 0.3 + this.blob(x, z, 27, 53, 8) * 0.22 + this.blob(x, z, 7, 30, 10) * 0.3;
    if (this.scenario === 'level2') // woods west of the village and south-east of it, and either side of the raiders' rise
      return f + this.blob(x, z, 12, 41, 11) * 0.36 + this.blob(x, z, 48, 53, 9) * 0.3 + this.blob(x, z, 20, 13, 10) * 0.3 + this.blob(x, z, 57, 17, 9) * 0.3 + this.blob(x, z, 51, 31, 7) * 0.2 +
        (1 - smoothstep(2, 8, Math.min(x, z, N - x, N - z))) * 0.3; // and the hills all round are wooded
    f += this.blob(x, z, 47, 31, 9) * 0.3;
    f += this.blob(x, z, 30, 20, 8) * 0.25;
    f += this.blob(x, z, 36, 50, 8) * 0.2;
    return f;
  }

  generate() {
    for (let z = 0; z <= N; z++)
      for (let x = 0; x <= N; x++) this.hv[z * (N + 1) + x] = this.genHeight(x, z);

    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        const h = this.heightAt(x + 0.5, z + 0.5);
        let g = h < 0.04 ? GROUND.WATER : h < 0.3 ? GROUND.SAND : GROUND.GRASS;
        // (a level's own country: crags too steep to climb, and ground too dry for anything to grow)
        if (g !== GROUND.WATER && this.rockyAt(x + 0.5, z + 0.5, h) >= 0.5) g = GROUND.ROCK;
        else if (g === GROUND.GRASS && this.dryAt(x + 0.5, z + 0.5, h) >= 0.5) g = GROUND.SAND;
        this.ground[this.idx(x, z)] = g;
      }

    const rng = this.rng;
    if (this._def) {
      for (let z = 1; z < N - 1; z++)
        for (let x = 1; x < N - 1; x++) {
          const g = this.ground[this.idx(x, z)];
          if (g === GROUND.GRASS || g === GROUND.SAND) this._def.scatter(this, x, z, rng, g);
        }
      return;
    }
    if (this.scenario === 'battle') {
      // woods and a few outcrops round the rim; the field itself is left clear for the armies
      for (let z = 1; z < N - 1; z++)
        for (let x = 1; x < N - 1; x++) {
          if (this.ground[this.idx(x, z)] !== GROUND.GRASS) continue;
          const edge = Math.min(x - 7, 56 - x, z - 9, 54 - z); // < 0 outside the field
          if (edge >= 0) continue;
          const f = this.forestAt(x, z) + Math.min(0.2, -edge * 0.05), r = rng();
          if (fbm(this.nR, x * 0.17, z * 0.17, 2) > 0.66 && r < 0.5) this.addRock(x, z);
          else if (f > 0.5 && r < 0.5) this.addTree(x, z, fbm(this.nR, x * 0.07 + 30, z * 0.07, 2) > 0.56 ? 'pine' : this.species(x, z, rng()), 1, true);
        }
      return;
    }
    if (this.scenario === 'level1') {
      for (let z = 1; z < N - 1; z++)
        for (let x = 1; x < N - 1; x++) {
          if (this.ground[this.idx(x, z)] !== GROUND.GRASS) continue;
          if (Math.hypot(x + 0.5 - LEVEL1.x, z + 0.5 - LEVEL1.z) < LEVEL1.r) continue; // the meadow where the settlement starts
          const hilly = this.blob(x, z, 51, 16, 14), rk = fbm(this.nR, x * 0.17, z * 0.17, 2);
          const outcrop = Math.hypot(x - 42.5, z - 28.5) < 2.3; // stone within reach of the first quarry
          const field = x > 26 && x < 42 && z > 38 && z < 48; // good ground for the first farm
          if (((hilly > 0.3 && rk > 0.55) || outcrop) && rng() < 0.8) this.addRock(x, z);
          else if ((!field && this.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < 0.008) {
            const pine = hilly > 0.2 || fbm(this.nR, x * 0.07 + 30, z * 0.07, 2) > 0.58;
            this.addTree(x, z, pine ? 'pine' : this.species(x, z, rng()), 1, true);
          }
        }
      return;
    }
    if (this.scenario === 'level2') {
      for (let z = 1; z < N - 1; z++)
        for (let x = 1; x < N - 1; x++) {
          if (this.ground[this.idx(x, z)] !== GROUND.GRASS) continue;
          if (Math.hypot(x + 0.5 - LEVEL2.x, z + 0.5 - LEVEL2.z) < LEVEL2.r) continue; // the village green
          if (Math.hypot(x + 0.5 - CAMP.x, z + 0.5 - CAMP.z) < 7.5) continue; // the raiders have cleared their rise
          const crag = this.blob(x, z, 11, 9, 12), shoulder = this.blob(x, z, 54, 40, 9), rk = fbm(this.nR, x * 0.17, z * 0.17, 2);
          const outcrop = Math.hypot(x - 45.5, z - 37.5) < 2.4; // stone within reach of the village quarry
          // open ground: the way from the village up to the ford and on to the camp, and the plough-land south of the village
          const open = (x > 24 && x < 45 && z > 17 && z < 40) || (x > 22 && x < 42 && z > 47 && z < 56);
          if (((crag > 0.3 && rk > 0.55) || (shoulder > 0.45 && rk > 0.5) || outcrop) && rng() < 0.8) this.addRock(x, z);
          else if ((!open && this.forestAt(x, z) > 0.56 && rng() < 0.5) || rng() < (open ? 0.004 : 0.01)) {
            const pine = crag > 0.2 || z < 18 || fbm(this.nR, x * 0.07 + 30, z * 0.07, 2) > 0.58;
            this.addTree(x, z, pine ? 'pine' : this.species(x, z, rng()), 1, true);
          }
        }
      return;
    }
    for (let z = 1; z < N - 1; z++)
      for (let x = 1; x < N - 1; x++) {
        if (this.ground[this.idx(x, z)] !== GROUND.GRASS) continue;
        const dv = Math.hypot(x + 0.5 - VILLAGE.x, z + 0.5 - VILLAGE.z);
        if (dv < VILLAGE.r * 0.55) continue;
        const hilly = this.blob(x, z, 12, 13, 13);
        const rk = fbm(this.nR, x * 0.17, z * 0.17, 2);
        const nearQuarry = Math.hypot(x - 21.5, z - 40.5) < 2.7;
        if (((hilly > 0.3 && rk > 0.57) || nearQuarry) && rng() < 0.8) {
          this.addRock(x, z);
        } else if ((this.forestAt(x, z) > 0.56 && rng() < 0.46) || rng() < 0.012) {
          const pine = hilly > 0.2 || fbm(this.nR, x * 0.07 + 30, z * 0.07, 2) > 0.56;
          this.addTree(x, z, pine ? 'pine' : this.species(x, z, rng()), 1, true);
        }
      }
  }

  // How bare the rock is at a spot (0..1; from a half up it is a crag nobody can cross), how dry the ground
  // (from a half up nothing is sown or planted there), and how deep the snow lies. Only the later levels have
  // any of the three; the picture of the land is painted from the same figures (view.js).
  rockyAt(x, z, h = this.heightAt(x, z)) { return this._def?.rocky ? this._def.rocky(this, x, z, h) : 0; }
  dryAt(x, z, h = this.heightAt(x, z)) { return this._def?.dry ? this._def.dry(this, x, z, h) : 0; }
  snowAt(x, z, h = this.heightAt(x, z)) { return this._def?.snow ? this._def.snow(this, x, z, h) : 0; }

  heightAt(x, z) {
    x = Math.max(0, Math.min(N - 0.0001, x));
    z = Math.max(0, Math.min(N - 0.0001, z));
    const x0 = x | 0, z0 = z | 0;
    const fx = x - x0, fz = z - z0;
    const i = z0 * (N + 1) + x0;
    const hv = this.hv;
    const a = hv[i], b = hv[i + 1], c = hv[i + N + 1], d = hv[i + N + 2];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }

  // Which broadleaf grows here: stands of birch, lines of poplar, oak and beech between.
  species(x, z, r) {
    const stand = fbm(this.nR, x * 0.09 + 70, z * 0.09 + 20, 2);
    if (stand > 0.6) return r < 0.7 ? 'birch' : r < 0.9 ? 'oakB' : 'poplar';
    if (stand < 0.4) return r < 0.55 ? 'oakA' : r < 0.8 ? 'oakB' : r < 0.92 ? 'poplar' : 'birch';
    return r < 0.36 ? 'oakA' : r < 0.72 ? 'oakB' : r < 0.9 ? 'birch' : 'poplar';
  }

  addTree(x, z, type, growth = 0.08, silent = false) {
    const rng = this.rng;
    const t = {
      id: this.nextId++, x, z, type, growth,
      ox: (rng() - 0.5) * 0.5, oz: (rng() - 0.5) * 0.5,
      rot: rng() * Math.PI * 2, scale: treeSize(rng()), tint: rng(),
      reserved: false,
    };
    this.trees.set(t.id, t);
    this.treeAt[this.idx(x, z)] = t.id + 1;
    if (!silent) this.events.push({ type: 'treeAdd', tree: t });
    return t;
  }

  addRock(x, z) {
    const rng = this.rng;
    const r = {
      id: this.nextId++, x, z, amount: 4 + ((rng() * 4) | 0), max: 8,
      rot: rng() * Math.PI * 2, variant: (rng() * 8) | 0, reserved: false,
    };
    this.rocks.set(r.id, r);
    this.rockAt[this.idx(x, z)] = r.id + 1;
    return r;
  }

  walkable(x, z) {
    if (x < 0 || z < 0 || x >= N || z >= N) return false;
    const i = z * N + x;
    if (this.bld[i]) return this.pass[i] === this.side + 1; // (a gate lets its own side through)
    if (this.ground[i] >= GROUND.WATER || this.rockAt[i] || this.propAt[i]) return false;
    const t = this.treeAt[i];
    if (t && this.trees.get(t - 1).growth > 0.35) return false;
    return true;
  }
  // The building standing on a tile (or being built there), if there is one.
  buildingAt(x, z) {
    if (x < 0 || z < 0 || x >= N || z >= N) return null;
    const id = this.bld[z * N + x];
    if (!id) return null;
    let m = this._byId; // (made afresh after a game is loaded: see save.js)
    if (!m) { m = this._byId = new Map(); for (const b of this.buildings) m.set(b.id, b); }
    return m.get(id - 1) || null;
  }

  // Fog of war (only where a level has it): the land is unknown until one of ours has been near it, and stays
  // known from then on. `seen` holds a mark for every tile that has been looked at.
  seenAt(x, z) { return !this.seen || (x >= 0 && z >= 0 && x < N && z < N && this.seen[z * N + x] > 0); }

  reveal(cx, cz, r) {
    const seen = this.seen, r2 = r * r;
    for (let z = Math.max(0, Math.floor(cz - r)); z <= Math.min(N - 1, Math.floor(cz + r)); z++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(N - 1, Math.floor(cx + r)); x++) {
        if (seen[z * N + x]) continue;
        const dx = x + 0.5 - cx, dz = z + 0.5 - cz;
        if (dx * dx + dz * dz <= r2) { seen[z * N + x] = 1; this.seenN++; }
      }
  }

  // Everyone and everything of ours looks about: a house sees further than someone on foot, a soldier furthest.
  look() {
    for (const b of this.buildings) if (!b.team) this.reveal(b.x + b.def.w / 2, b.z + b.def.h / 2, b.state === 'done' ? SIGHT.house : SIGHT.site);
    for (const u of this.units) if (!u.dead && u.team !== 1 && !u.inside) this.reveal(u.x, u.z, u.flyY != null ? 15 : u.load ? SIGHT.ship : u.squad ? SIGHT.soldier : SIGHT.villager);
  }

  // What stands on a tile, for somebody stepping diagonally past its corner: 0 nothing, 1 a grown tree, 2 a
  // rock, 3 water, a building or the edge of the map. Nobody cuts the corner of a house or of the lake, but a
  // trunk can be brushed past on either hand and a single boulder edged round (not the gap between two, nor
  // between a boulder and a trunk). Without that every stand of trees is a hedge and every outcrop a wall.
  corner(x, z) {
    if (x < 0 || z < 0 || x >= N || z >= N) return 3;
    const i = z * N + x;
    if (this.ground[i] >= GROUND.WATER || this.bld[i]) return 3;
    if (this.rockAt[i]) return 2;
    const t = this.treeAt[i];
    return t && this.trees.get(t - 1).growth > 0.35 ? 1 : 0;
  }

  // Free, open ground: nothing built, planted or planned on it.
  isFree(x, z) {
    if (!this.inb(x, z)) return false;
    const i = this.idx(x, z);
    return this.ground[i] < GROUND.WATER && !this.bld[i] && !this.rockAt[i] && !this.propAt[i] &&
      !this.treeAt[i] && !this.road[i] && !this.fieldAt[i] && !this.pierAt[i];
  }

  // -------------------------------------------------------- pathfinding ----

  // (`margin`: keep this many tiles in from the edge of the map, as soldiers must: see the battle's bounds)
  // (`breach`: for soldiers who mean to break in. Whatever of the other side's stands in the way counts as ground
  // that is slow to cross, the slower the stronger it is: the way found goes through the weakest of it.)
  findPath(sx, sz, tx, tz, adjacent = false, margin = 0, breach = false) {
    if (!this.inb(sx, sz) || !this.inb(tx, tz)) return null;
    if (adjacent) {
      if (Math.max(Math.abs(sx - tx), Math.abs(sz - tz)) <= 1 && !(sx === tx && sz === tz)) return [];
    } else {
      if (sx === tx && sz === tz) return [];
      if (!this.walkable(tx, tz) && !(breach && this.breachCost(tx, tz))) return null;
    }
    const gen = ++this._gen;
    const g = this._g, from = this._from, stamp = this._stamp, closed = this._closed;
    const heap = this._heap;
    heap.clear();
    const start = sz * N + sx, stuck = !this.walkable(sx, sz);
    g[start] = 0; from[start] = -1; stamp[start] = gen;
    heap.push(0, start);
    const road = this.road, fieldAt = this.fieldAt;
    let found = -1;
    while (heap.size) {
      const cur = heap.pop();
      if (closed[cur] === gen) continue;
      closed[cur] = gen;
      const cx = cur % N, cz = (cur / N) | 0;
      const ddx = Math.abs(cx - tx), ddz = Math.abs(cz - tz);
      if (adjacent ? (Math.max(ddx, ddz) <= 1 && cur !== tz * N + tx) : (ddx === 0 && ddz === 0)) {
        found = cur;
        break;
      }
      for (let k = 0; k < 8; k++) {
        const dx = DIRS[k][0], dz = DIRS[k][1];
        const nx = cx + dx, nz = cz + dz;
        let through = 0;
        if (!this.walkable(nx, nz) && !(breach && (through = this.breachCost(nx, nz)))) continue;
        if (margin && (nx < margin || nz < margin || nx >= N - margin || nz >= N - margin)) continue;
        // (somebody who has stepped in under a tree to fell it is standing in its tile: he may step out again the way he came,
        // corner or no corner, or a rock beside the trunk would keep him there for good)
        if (k >= 4 && !(cur === start && stuck) && this.corner(cx + dx, cz) + this.corner(cx, cz + dz) > 2) continue;
        const ni = nz * N + nx;
        if (closed[ni] === gen) continue;
        const base = road[ni] === 2 ? 1 : fieldAt[ni] ? 3 : 2.1;
        const ng = g[cur] + base * (k >= 4 ? 1.4142 : 1) + through;
        if (stamp[ni] !== gen || ng < g[ni]) {
          g[ni] = ng; from[ni] = cur; stamp[ni] = gen;
          const hx = Math.abs(nx - tx), hz = Math.abs(nz - tz);
          const h = Math.max(hx, hz) + 0.4142 * Math.min(hx, hz);
          heap.push(ng + h, ni);
        }
      }
    }
    if (found < 0) return null;
    const path = [];
    for (let c = found; c !== start; c = from[c]) path.push({ x: (c % N) + 0.5, z: ((c / N) | 0) + 0.5 });
    path.reverse();
    return path;
  }

  go(u, tx, tz, adjacent = false) {
    const path = this.findPath(Math.floor(u.x), Math.floor(u.z), tx, tz, adjacent);
    if (!path) { u.path = null; u.nav = 'failed'; return false; }
    if (path.length === 0) { u.path = null; u.nav = 'arrived'; return true; }
    u.path = path; u.nav = 'moving';
    return true;
  }

  moveAlong(u, dt) {
    const i = this.idx(Math.floor(u.x), Math.floor(u.z));
    let remaining = (this.road[i] === 2 ? 1.85 : 1.3) * (u.carry ? 0.92 : 1) * (u.food <= 0 ? 0.72 : 1) * (SOLDIERS[u.kind]?.mounted ? 1.5 : 1) * dt;
    while (remaining > 0 && u.path.length) {
      const p = u.path[0];
      if (!this.walkable(Math.floor(p.x), Math.floor(p.z))) { u.path = null; u.nav = 'failed'; return; }
      const dx = p.x - u.x, dz = p.z - u.z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-4) u.dir = Math.atan2(dx, dz);
      if (d <= remaining) { u.x = p.x; u.z = p.z; u.path.shift(); remaining -= d; }
      else { u.x += (dx / d) * remaining; u.z += (dz / d) * remaining; remaining = 0; }
    }
    u.anim = 'walk';
    if (!u.path.length) { u.path = null; u.nav = 'arrived'; }
  }

  randomWalkableNear(cx, cz, r) {
    for (let k = 0; k < 14; k++) {
      const x = Math.round(cx + (this.rng() - 0.5) * 2 * r);
      const z = Math.round(cz + (this.rng() - 0.5) * 2 * r);
      if (this.walkable(x, z)) return { x, z };
    }
    return null;
  }

  // ---------------------------------------------------------- buildings ----

  canPlace(type, x, z) {
    const def = BUILDINGS[type];
    let lo = Infinity, hi = -Infinity;
    if (def.ring && def.w === 1) return this.canFortify(def, x, z);
    for (let dz = 0; dz < def.h; dz++)
      for (let dx = 0; dx < def.w; dx++) if (!this.isFree(x + dx, z + dz) || !this.seenAt(x + dx, z + dz)) return false;
    for (let dz = 0; dz <= def.h; dz++)
      for (let dx = 0; dx <= def.w; dx++) {
        const h = this.hv[(z + dz) * (N + 1) + x + dx];
        lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
    if (hi - lo > 1.0 || lo < 0.12) return false;
    const ex = x + (def.w >> 1), ez = z + def.h;
    if (!this.walkable(ex, ez) || this.fieldAt[this.idx(ex, ez)]) return false;
    if (type === 'farm' && this.fieldSpots(x, z, def).length < 3) return false; // a farm needs room for its fields in front
    if (def.seam && this.seams && this.onSeam(def, x, z) < 2) return false; // a mine goes where there is something to dig
    if (def.pier && !pierFor(this, x, z, def.w, def.h, def.pier)) return false; // a shipyard where a jetty and a slip can reach deep water
    return true;
  }

  // A piece of the wall takes one tile and needs no doorstep. A gate or a tower may also go where a wall of ours
  // already runs (it takes the wall's place), and a gate where a road does (the road goes on through it).
  canFortify(def, x, z) {
    if (!this.inb(x, z) || !this.seenAt(x, z)) return false;
    const i = this.idx(x, z), old = this.buildingAt(x, z);
    if (old) { if ((def.wall && !(old.def.wood && !def.wood)) || !old.def.wall || old.team) return false; } // (stone may also be laid where a palisade of ours runs)
    else if (this.ground[i] >= GROUND.WATER || this.rockAt[i] || this.propAt[i] || this.fieldAt[i] || this.pierAt[i]) return false;
    else if (this.treeAt[i] && this.trees.get(this.treeAt[i] - 1).reserved) return false; // (a tree in the way is cleared, unless the woodcutter is at it this minute)
    else if (this.road[i] && (!def.gate || !this.canRemoveRoad(x, z))) return false;
    // A wall or a tower goes wherever a man can walk, however steep the bank or close the water: a wall that had to
    // stop a tile short of the crag or the river it runs to left a way round its end. (Only a gate wants level
    // ground: people have to walk through it.)
    if (!def.gate) return true;
    const [lo, hi] = this.tileSpan(x, z);
    return hi - lo <= 1.3 && lo >= 0.1;
  }
  // the lowest and the highest corner of a tile
  tileSpan(x, z) {
    let lo = Infinity, hi = -Infinity;
    for (let dz = 0; dz <= 1; dz++) for (let dx = 0; dx <= 1; dx++) { const h = this.hv[(z + dz) * (N + 1) + x + dx]; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return [lo, hi];
  }
  // How high the foot of a building stands. A piece of the curtain on a steep bank is set down at the foot of the
  // bank, not half way up it: it runs into the hillside, as a wall carried up to a crag does, with nothing under it
  // on the low side to creep through.
  footY(b) {
    const c = this.heightAt(b.cx, b.cz);
    if (!(b.def.ring && b.w === 1)) return c;
    const [lo, hi] = this.tileSpan(b.x, b.z);
    return hi - lo > 1.3 ? Math.min(c, lo + 0.35) : c;
  }

  // ------------------------------------------------------------- castles ----

  // Is there a piece of `team`'s curtain on this tile (wall, tower, gate, or the keep they may run up to)?
  // (`standing`: only one that is finished)
  ringAt(x, z, team = 0, standing = false) {
    const b = this.buildingAt(x, z);
    return !!b && (b.def.ring || b.def.keep) && (b.team || 0) === team && (!standing || b.state === 'done') ? b : null;
  }
  // Which way the wall runs on from a tile of it: a bit for each of the eight neighbours it joins to, in the order
  // of DIRS (east, west, south, north, then the four slantwise). It joins slantwise only where there is no square
  // way round to the same piece, so a wall never doubles up at a corner.
  wallLinks(x, z, team = 0) {
    let m = 0;
    for (let k = 0; k < 4; k++) if (this.ringAt(x + DIRS[k][0], z + DIRS[k][1], team)) m |= 1 << k;
    for (let k = 4; k < 8; k++) {
      const dx = DIRS[k][0], dz = DIRS[k][1];
      if (this.ringAt(x + dx, z + dz, team) && !this.ringAt(x + dx, z, team) && !this.ringAt(x, z + dz, team)) m |= 1 << k;
    }
    return m;
  }
  // Which way a gate's passage runs: north-south (false) unless the wall it is set in runs that way itself (true).
  gateTurned(b) {
    const t = b.team || 0, ew = !!this.ringAt(b.x - 1, b.z, t) + !!this.ringAt(b.x + 1, b.z, t), ns = !!this.ringAt(b.x, b.z - 1, t) + !!this.ringAt(b.x, b.z + 1, t);
    return ns > ew;
  }
  // Where the carriers set down the stone for a piece of wall, and the builders stand: a free tile beside it, on
  // the storehouse's side for choice. (`skip`: not this one again, nobody could get to it.)
  fortDoor(b, skip = null) {
    let best = null, bd = Infinity;
    const s = this.store || { cx: this.centre.x, cz: this.centre.z };
    for (let z = b.z - 1; z <= b.z + b.h; z++)
      for (let x = b.x - 1; x <= b.x + b.w; x++) {
        if ((x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.h) || !this.walkable(x, z) || (skip && skip.includes(z * N + x))) continue;
        const slant = (x < b.x || x >= b.x + b.w) && (z < b.z || z >= b.z + b.h);
        if (slant && this.corner(x, Math.max(b.z, Math.min(b.z + b.h - 1, z))) + this.corner(Math.max(b.x, Math.min(b.x + b.w - 1, x)), z) > 2) continue;
        const d = Math.hypot(x + 0.5 - s.cx, z + 0.5 - s.cz) + (slant ? 0.6 : 0);
        if (d < bd) { bd = d; best = { x, z }; }
      }
    if (best) { b.ex = best.x; b.ez = best.z; }
    return !!best;
  }
  // What a soldier breaking in has to get through on a tile, as so many tiles' worth of walking (0: nothing of the
  // other side's stands there, or nothing at all).
  breachCost(x, z) {
    const b = this.buildingAt(x, z);
    if (!b || (b.team || 0) === this.side) return 0;
    return 6 + (b.hp ?? this.maxHp(b)) / 9;
  }
  // The ground a closed ring of `team`'s walls shuts in: every tile that cannot be walked to from the edge of the
  // map without going through a wall, a tower, a gate, the keep, deep water or a crag. Kept until the walls change.
  walledIn(team = 0) {
    const key = `_in${team}`;
    let m = this[key];
    if (m && m.rev === this.fortRev && m.rocks === this.rocks.size) return m;
    m = this[key] = new Uint8Array(N * N); m.rev = this.fortRev; m.rocks = this.rocks.size;
    const shut = (x, z) => this.shutAt(x, z, team);
    const open = new Uint8Array(N * N), todo = [];
    const visit = (x, z) => { const i = z * N + x; if (!open[i] && !shut(x, z)) { open[i] = 1; todo.push(i); } };
    for (let k = 0; k < N; k++) { visit(k, 0); visit(k, N - 1); visit(0, k); visit(N - 1, k); }
    while (todo.length) {
      const i = todo.pop(), x = i % N, z = (i / N) | 0;
      for (let k = 0; k < 8; k++) {
        const nx = x + DIRS[k][0], nz = z + DIRS[k][1];
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        // (nobody squeezes between two pieces of wall that meet corner to corner)
        if (k >= 4 && shut(nx, z) && shut(x, nz)) continue;
        visit(nx, nz);
      }
    }
    let n = 0;
    for (let i = 0; i < N * N; i++) if (!open[i] && !shut(i % N, (i / N) | 0)) { m[i] = 1; n++; }
    m.count = n;
    return m;
  }
  // (what closes a ring besides the wall itself: a crag, and inland the water of a lake or a river. Round an
  // island the sea closes nothing: whoever comes, comes over it.)
  shutAt(x, z, team = 0) {
    const g = this.ground[z * N + x];
    return g === GROUND.ROCK || (g === GROUND.WATER && this.inland) || !!this.rockAt[z * N + x] || !!this.ringAt(x, z, team, true); // (a boulder closes the way as well, for as long as nobody quarries it)
  }
  // Does a building stand wholly inside a closed ring of its own side's walls? (The keep counts as its own wall.)
  enclosed(b) {
    const t = b.team || 0, m = this.walledIn(t);
    if (!m.count) return false;
    for (let dz = -1; dz <= b.h; dz++)
      for (let dx = -1; dx <= b.w; dx++) {
        const x = b.x + dx, z = b.z + dz;
        if (!this.inb(x, z) || this.buildingAt(x, z) === b) continue;
        if (!m[z * N + x] && !this.shutAt(x, z, t)) return false;
      }
    return true;
  }
  // Is somebody at (x, z) sheltered by a wall of their own from a shot that comes from (fx, fz)? The wall must be
  // right in front of them, between them and the bow.
  cover(x, z, fx, fz, team) {
    const d = Math.hypot(fx - x, fz - z);
    if (d < 1.6) return false;
    const ux = (fx - x) / d, uz = (fz - z) / d;
    for (const k of [0.75, 1.5]) if (this.ringAt(Math.floor(x + ux * k), Math.floor(z + uz * k), team, true)) return true;
    return false;
  }

  // How many tiles of a mine's footprint at (x, z) lie on the seam it digs.
  onSeam(def, x, z) {
    const k = SEAMS.indexOf(def.seam);
    let n = 0;
    for (let dz = 0; dz < def.h; dz++)
      for (let dx = 0; dx < def.w; dx++) if (this.inb(x + dx, z + dz) && this.oreAt[this.idx(x + dx, z + dz)] === k) n++;
    return n;
  }
  // The tiles of that seam near (x, z), to point them out to somebody holding the mine.
  seamSpots(def, x, z, r = 6, max = 20) {
    const k = SEAMS.indexOf(def.seam), out = [];
    if (!this.seams || k < 1) return out;
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const tx = x + dx, tz = z + dz;
        if (this.inb(tx, tz) && this.oreAt[this.idx(tx, tz)] === k && !this.bld[this.idx(tx, tz)] && this.seenAt(tx, tz)) out.push([tx, tz, Math.hypot(dx, dz)]);
      }
    return out.sort((a, b) => a[2] - b[2]).slice(0, max);
  }

  // A building's strength: what it takes to burn it down.
  maxHp(b) { return b.def.hp || 50 + b.w * b.h * 12; }
  // Somebody has taken an axe or a torch to it. The storehouse is the heart of the village: when that goes the level is lost.
  hit(b, dmg) {
    if (b.state === 'gone' || this.lost) return;
    b.hp = (b.hp ?? this.maxHp(b)) - dmg * (b.state === 'site' ? 2.5 : 1);
    b.hitT = this.time;
    if (b.hp > 0) return;
    b.hp = 0;
    if (b === this.store) { this.lose('store', b.cx, b.cz); return; }
    if (b.def.keep && !b.team && this.rules?.heart) { this.lose('keep', b.cx, b.cz); return; } // (a level may stand or fall with its keep)
    const what = b.def.short || b.def.name;
    if (b.team) this.note(b.def.ring ? `Their ${what.toLowerCase()} is down` : `Their ${what.toLowerCase()} has fallen`, b.cx, b.cz, 'good');
    else if (!b.def.wall) this.note(b.def.ring ? `The ${what.toLowerCase()} has been broken down` : `${what} burnt down`, b.cx, b.cz, 'bad');
    else if (this.time - (this.breachT ?? -99) > 15) { this.breachT = this.time; this.note(b.def.wood ? 'The palisade is broken through!' : 'The wall is breached!', b.cx, b.cz, 'bad'); }
    this.demolish(b, true);
  }
  lose(why, x, z) {
    if (this.lost) return;
    this.lost = why;
    this.events.push({ type: 'lost', why, x, z });
  }
  // Seconds until the enemy's next raid, where a level has raids in store (null when there are none to come).
  nextRaid() { return this._def?.nextRaid ? this._def.nextRaid(this) : null; }
  // News for the player, with the place it is about.
  note(text, x, z, kind = 'news') { if (this.notes.length < 12) this.notes.push({ text, x, z, kind }); }

  // (`team`: 1 for something of the enemy's, which nobody of ours builds, supplies or works in)
  addBuilding(type, x, z, instant = false, team = 0) {
    const def = BUILDINGS[type], small = def.ring && def.w === 1;
    // a gate or a tower set into a wall takes its place (half the wall's stone comes back, as for any pulling down)
    const old = small ? this.buildingAt(x, z) : null;
    if (old) this.demolish(old, false, true);
    if (small && this.treeAt[z * N + x]) {
      // a tree where the wall is to run comes down to make way
      const t = this.trees.get(this.treeAt[z * N + x] - 1);
      this.trees.delete(t.id); this.treeAt[z * N + x] = 0;
      t.fallDir = 0; t.limb = 1; t.taken = true;
      if (!instant) this.events.push({ type: 'treeFall', tree: t });
    }
    const b = {
      id: this.nextId++, type, def, x, z, w: def.w, h: def.h,
      cx: x + def.w / 2, cz: z + def.h / 2,
      ex: x + (def.w >> 1), ez: z + def.h,
      state: instant ? 'done' : 'site', progress: instant ? 1 : 0,
      delivered: {}, incoming: {}, inp: {}, out: {}, outRes: {}, orders: {}, work: 0, cycle: 0,
      staffed: false, active: false, builders: 0, fields: [], worker: null,
    };
    for (const r in def.cost) { b.delivered[r] = instant ? def.cost[r] : 0; b.incoming[r] = 0; }
    for (const r of def.in || def.accept || []) { b.incoming[r] = 0; b.inp[r] = 0; }
    for (const r of [def.out, def.also, ...(def.outs || [])]) if (r) { b.out[r] = 0; b.outRes[r] = 0; }
    if (team) b.team = team;
    if (def.pier && (b.pier = pierFor(this, x, z, def.w, def.h, def.pier))) this.layPier(b, 1);

    // level the ground under the footprint (a wall follows the lie of the land instead)
    if (!small) {
      let sum = 0, cnt = 0;
      for (let dz = 0; dz <= def.h; dz++)
        for (let dx = 0; dx <= def.w; dx++) { sum += this.hv[(z + dz) * (N + 1) + x + dx]; cnt++; }
      const avg = sum / cnt;
      for (let dz = 0; dz <= def.h; dz++)
        for (let dx = 0; dx <= def.w; dx++) this.hv[(z + dz) * (N + 1) + x + dx] = avg;
      this.terrainDirty = true;
    }

    for (let dz = 0; dz < def.h; dz++)
      for (let dx = 0; dx < def.w; dx++) this.bld[this.idx(x + dx, z + dz)] = b.id + 1;

    // the doorstep always becomes a road tile (a piece of wall has none: its stone is set down beside it)
    if (small) this.fortDoor(b);
    else if (!team && !def.ring) {
      const ei = this.idx(b.ex, b.ez);
      if (instant) this.road[ei] = 2;
      else this.planRoad(b.ex, b.ez);
    }

    this.buildings.push(b);
    this._byId?.set(b.id, b);
    if (this.rubble.length) this.rubble = this.rubble.filter((r) => r.x < x || r.x >= x + def.w || r.z < z || r.z >= z + def.h); // (what lay broken here is cleared away)
    if (def.ring || def.keep) this.fortRev++;
    this.groundDirty = true;
    if (instant) this.complete(b, true);
    return b;
  }

  // The beach a jetty and a slipway run over is kept clear for as long as they stand.
  layPier(b, on) {
    for (const [x, z] of underPier(b.pier)) if (this.ground[this.idx(x, z)] !== GROUND.WATER) this.pierAt[this.idx(x, z)] = on;
    this.pierRev++;
  }

  // Something worth hearing happened at (x, z); the view passes it to the audio.
  sfx(name, x, z, o) {
    if (this.events.length < 200) this.events.push({ type: 'sfx', name, x, z, o });
  }

  outTotal(b) {
    let n = 0;
    for (const r in b.out) n += b.out[r];
    return n;
  }

  // Schoolhouse: a new carrier or builder for one gold.
  train(b, kind) {
    if (b.state !== 'done' || !(b.def.train || []).includes(kind) || this.stock.gold - this.stockRes.gold < 1) return false;
    this.stock.gold--;
    this.sfx('coin', b.cx, b.cz); this.sfx('bell', b.cx, b.cz, { delay: 0.25, gain: 0.7 }); this.sfx('voice', b.cx, b.cz, { mood: 'yes', delay: 0.9 });
    const u = this.spawn(kind, b.ex + 0.5, b.ez + 0.5);
    u.idleT = 0.5;
    return true;
  }

  // Carriers and builders who are not needed can be sent away again (the gold is not given back). The last of
  // either stays: without a carrier or a builder nothing could be put right.
  canDismiss(kind) {
    if (kind !== 'carrier' && kind !== 'builder') return false;
    let n = 0;
    for (const u of this.units) if (u.kind === kind && u.team !== 1 && !u.dead && !u.isle) n++;
    return n > 1;
  }
  // (whoever has least in hand goes: an idle one before one at work, one walking empty before one with a load)
  dismiss(kind) {
    if (!this.canDismiss(kind)) return false;
    let who = null, least = Infinity;
    for (const u of this.units) {
      if (u.kind !== kind || u.team === 1 || u.dead || u.isle) continue;
      const busy = (u.carry ? 4 : 0) + (u.task || u.job ? 2 : 0) + (u.meal ? 1 : 0);
      if (busy < least) { least = busy; who = u; }
    }
    this.cancelTask(who); // (what they were carrying goes back to the store)
    this.releaseJob(who);
    this.units.splice(this.units.indexOf(who), 1);
    (this.removed ||= []).push(who.id);
    this.sfx('voice', who.x, who.z, { mood: 'hm' });
    return true;
  }
  // A soldier who is stood down hands their arms back in (see Battle.dismiss): they can equip another.
  handIn(type) {
    for (const [r, n] of Object.entries(SOLDIERS[type]?.kit || {})) {
      if (r !== 'horse') { this.stock[r] = (this.stock[r] || 0) + n; continue; }
      const st = this.buildings.find((s) => s.type === 'stables' && s.state === 'done' && !s.team);
      if (st) st.out.horse = (st.out.horse || 0) + n; // (with no stables left standing the horse is turned loose)
    }
  }

  canRecruit(type) {
    const k = SOLDIERS[type];
    if (this.soldierKinds && !this.soldierKinds.includes(type)) return false; // a level may know only some of the arms
    return !!k && Object.entries(k.kit).every(([r, n]) => (r === 'horse' ? this.horses() : this.stock[r] - this.stockRes[r]) >= n);
  }
  // Horses are not carried to the storehouse: they wait at the stables until a rider is mustered.
  horses() {
    let n = 0;
    for (const b of this.buildings) if (b.type === 'stables' && b.state === 'done' && !b.team) n += b.out.horse || 0;
    return n;
  }

  // Barracks: hand a recruit their kit; they muster on the ground in front.
  recruit(b, type) {
    if (b.state !== 'done' || !b.def.recruit || !this.canRecruit(type)) return false;
    for (const [r, n] of Object.entries(SOLDIERS[type].kit)) {
      if (r !== 'horse') { this.stock[r] -= n; continue; }
      const st = this.buildings.find((s) => s.type === 'stables' && s.state === 'done' && !s.team && s.out.horse > 0);
      st.out.horse--;
      this.sfx('neigh', st.cx, st.cz);
    }
    this.sfx('drum', b.cx, b.cz); this.sfx('voice', b.cx, b.cz, { mood: 'hup', delay: 0.6, deep: true });
    this.mustered = (this.mustered || 0) + 1;
    (this.musteredOf ||= {})[type] = (this.musteredOf[type] || 0) + 1;
    if (this.battle && this.scenario !== 'town') return void this.battle.enlist(type, b) || true; // in a level with an enemy they fall in as a squad to be commanded
    const u = this.spawn(type, b.ex + 0.5, b.ez + 0.5);
    this.muster(b, u, type);
    u.timer = 0.5;
    return true;
  }

  // A place in the ranks on the drill ground: two lines that face each other, melee
  // trades by type towards the west end, the archers at the east end.
  muster(b, u, type) {
    if (SOLDIERS[type].mounted) {
      // the horse stand out on the wing, in one line facing the same way
      const k = (b.riders = (b.riders || 0) + 1) - 1;
      u.post = { x: b.ex + 4 + (k % 4), z: b.ez + 2 }; // later riders double up along the same line
      u.facing = 0;
      return;
    }
    const col = MUSTER_ORDER.indexOf(type), n = (b.ranks ||= {})[type] = (b.ranks[type] || 0) + 1;
    const rank = (n - 1) % 2;
    u.post = { x: b.ex - 3 + col, z: b.ez + 1 + rank };
    u.facing = SOLDIERS[type].ranged ? Math.PI / 2 : rank ? Math.PI : 0;
  }

  // Reserve only what one clutch needs. The carriers deliver it in the same
  // way as the materials for a siege engine, even when stores start empty.
  raiseDragon(b, start = true) {
    if (!this.battle || !b?.def.nest || b.team || b.state !== 'done' || b.work || !!b.brood === start) return false;
    b.brood = start;
    this.sfx('click', b.cx, b.cz);
    return true;
  }

  // Siege workshop: an engine, from the planks and iron in store. It takes the carpenter a while; then it rolls
  // out to be commanded like a squad. (Only where there is an enemy to take it to.)
  // (Asked for, an engine is brought its planks and iron by the carriers as a building site is, ahead of the
  // workshops: it need not wait for the stores to fill. One at a time; asking for none calls it off.)
  canBuildEngine(kind) { return !!ENGINES[kind] && !!this.battle && this.scenario !== 'town'; }
  buildEngine(b, kind) {
    if (b.state !== 'done' || !b.def.engines || b.team) return false;
    if (!kind) { if (!b.making || b.work > 0) return false; b.making = null; return true; }
    if (b.making || !this.canBuildEngine(kind)) return false;
    b.making = kind; b.work = 0;
    this.sfx('click', b.cx, b.cz);
    return true;
  }
  // Shipyard: a ship, in just the same way.
  buildShip(b, kind) {
    if (b.state !== 'done' || !b.def.ships || b.team || !this.battle) return false;
    if (!kind) { if (!b.making || b.work > 0) return false; b.making = null; return true; }
    if (b.making || !SHIPS[kind] || !b.pier) return false;
    b.making = kind; b.work = 0;
    this.sfx('click', b.cx, b.cz);
    return true;
  }
  // What an engine or a ship in hand still lacks of each thing it is made of.
  engineLacks(b) {
    const out = {};
    for (const [r, n] of Object.entries((ENGINES[b.making] || SHIPS[b.making])?.cost || {})) if ((b.inp[r] || 0) < n) out[r] = n - (b.inp[r] || 0);
    return out;
  }

  // --- hunger: everyone gets peckish in time and walks to the inn for a meal ---

  freeToEat(u) {
    if (u.kind === 'innkeeper') return false;
    if (u.kind === 'carrier') return !u.task;
    if (u.kind === 'builder') return !u.job && !(u.cheer > 0);
    if (u.post) return !(u.drill > 0) && !u.drillCall;
    return !!u.home && u.state === 'rest' && u.hidden; // tradesfolk go between jobs
  }
  goEat(u) {
    let inn = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.type !== 'inn' || b.state !== 'done' || !b.staffed) continue;
      const d = Math.abs(b.ex - u.x) + Math.abs(b.ez - u.z);
      if (d < bd) { bd = d; inn = b; }
    }
    const was = u.hidden;
    u.hidden = false;
    if (!inn || !this.go(u, inn.ex, inn.ez)) { u.hidden = was; u.nav = 'none'; u.mealRetry = this.time + 30; if (!inn) u.bubble = u.food < 0.12 ? 'food' : null; return false; }
    u.meal = { inn, phase: 'go', home: was };
    u.bubble = 'food';
    return true;
  }
  mealtime(u, dt) {
    const m = u.meal, inn = m.inn;
    const done = (fed) => {
      u.meal = null; u.hidden = false; u.nav = 'none';
      if (fed) { u.food = 1; u.bubble = null; }
      else u.mealRetry = this.time + 45;
      if (m.home && u.home) this.goHome(u);
    };
    if (m.phase === 'go') {
      if (u.nav === 'failed' || inn.state !== 'done') return done(false);
      if (!this.approach(u, inn.ex + 0.5 - u.ox, inn.ez + 0.06 - u.oz, dt, 0.9)) return;
      const have = inn.def.accept.filter((r) => inn.inp[r] > 0);
      if (!have.length) { m.phase = 'wait'; m.t = 4; u.dir = 0; return; }
      inn.inp[have[(this.rng() * have.length) | 0]]--;
      this.meals++;
      m.phase = 'eat'; m.t = 4 + this.rng() * 2;
      u.hidden = true; u.bubble = null;
      this.sfx('door', inn.ex + 0.5, inn.ez + 0.5);
    } else if (m.phase === 'wait') {
      // the larder is bare: a moment at the door, then back to work on an empty stomach
      u.anim = 'idle';
      if ((m.t -= dt) <= 0) done(false);
    } else if ((m.t -= dt) <= 0) {
      u.x = inn.ex + 0.5; u.z = inn.ez + 0.5;
      this.sfx('voice', u.x, u.z, { mood: 'yes' });
      done(true);
    }
  }

  // Marketplace: ten of one good for five of another.
  trade(b, give, get) {
    if (b.state !== 'done' || !b.def.trade || give === get || this.stock[give] - this.stockRes[give] < 10) return false;
    this.stock[give] -= 10;
    this.stock[get] += 5;
    this.sfx('coin', b.cx, b.cz); this.sfx('coin', b.cx, b.cz, { delay: 0.25 });
    return true;
  }

  deliveredFrac(b) {
    let d = 0, c = 0;
    for (const r in b.def.cost) { d += b.delivered[r]; c += b.def.cost[r]; }
    return c ? d / c : 1;
  }

  complete(b, initial = false) {
    b.state = 'done';
    b.progress = 1;
    b.builders = 0;
    this.groundDirty = true;
    if (b.def.ring || b.def.keep) this.fortRev++;
    if (b.def.gate) this.pass[this.idx(b.x, b.z)] = (b.team || 0) + 1;
    if (b.type === 'farm') this.claimFields(b, initial);
    if (b.def.worker && !b.team) {
      const s = this.store || b;
      const u = this.spawn(b.def.worker, initial ? b.ex + 0.5 : s.ex + 0.5, initial ? b.ez + 0.5 : s.ez + 0.5);
      u.home = b;
      b.worker = u;
      if (initial) { u.hidden = true; u.state = 'rest'; u.timer = 1 + this.rng() * 4; b.staffed = true; }
      else { u.state = 'goHome'; this.go(u, b.ex, b.ez); }
    }
    if (!initial) this.events.push({ type: 'built', b });
  }

  // Pull a building (or a building site) down. Half of the timber and stone that went into it comes back to the
  // storehouse, along with any goods lying inside; whoever worked there is let go. The storehouse itself stays, and
  // what stands on another island is not ours to pull down.
  // (`sacked`: burnt by the enemy, when nothing comes back)
  canDemolish(b, sacked = false) { return !!b && b !== this.store && (sacked || !b.isle) && this.buildings.includes(b); }
  // (`swap`: something else is going up in its place at once, so there is nothing to see fall)
  demolish(b, sacked = false, swap = false) {
    if (!this.canDemolish(b, sacked)) return false;
    for (const u of this.units) {
      const t = u.task;
      if (t && (t.src === b || t.dst.b === b)) {
        // a carrier already walking off with a load for somewhere else just carries on
        if (t.phase === 'toSrc' && u.carry) t.phase = 'toDst';
        else if (t.phase === 'toDst' && t.dst.b !== b) continue;
        this.cancelTask(u);
      }
      if (u.job && u.job.b === b) this.releaseJob(u);
    }
    const wk = b.worker;
    if (wk) {
      const t = wk.target;
      if (t && typeof t === 'object') {
        if (t.reserved) t.reserved = false;       // the tree or rock they were walking to is free again
        if (t.taken === false) t.taken = true;    // a trunk they had felled does not lie there for ever
      }
      const i = this.units.indexOf(wk);
      if (i >= 0) { this.units.splice(i, 1); (this.removed ||= []).push(wk.id); }
      wk.home = null; b.worker = null;
    }
    if (!sacked) {
      for (const r in b.def.cost) this.stock[r] = (this.stock[r] || 0) + Math.floor((b.delivered[r] || 0) / 2);
      for (const r in b.inp) this.stock[r] = (this.stock[r] || 0) + Math.max(0, b.inp[r] || 0);
      for (const r in b.out) if (r !== 'horse') this.stock[r] = (this.stock[r] || 0) + Math.max(0, b.out[r] || 0);
    }
    for (const f of b.fields) { this.fields.delete(f.id); this.fieldAt[this.idx(f.x, f.z)] = 0; }
    b.fields.length = 0;
    for (let dz = 0; dz < b.h; dz++)
      for (let dx = 0; dx < b.w; dx++) { this.bld[this.idx(b.x + dx, b.z + dz)] = 0; this.pass[this.idx(b.x + dx, b.z + dz)] = 0; }
    this.buildings.splice(this.buildings.indexOf(b), 1);
    this._byId?.delete(b.id);
    b.state = 'gone'; b.active = false; b.staffed = false;
    if (b.pier) this.layPier(b, 0);
    this.groundDirty = true;
    if (b.def.ring || b.def.keep) this.fortRev++;
    // (a broken wall leaves a heap of its stones, which can be walked over; anything else that burns leaves its mark on the ground)
    if (sacked && b.def.ring && b.w === 1) { if (this.rubble.length < 400) this.rubble.push({ x: b.x, z: b.z, wood: !!b.def.wood }); }
    else if (sacked) (this.scorch ||= []).push({ x: b.cx, z: b.cz + 0.2, r: Math.max(b.w, b.h) / 2 + 0.7 });
    this.events.push({ type: 'razed', b, sacked, swap });
    return true;
  }

  // Tiles around a building site where builders can stand.
  siteSpot(b, k) {
    if (b.def.ring && b.w === 1) {
      // (a piece of wall: whichever side of it can be reached, the side its stone is set down on first)
      const all = [{ x: b.ex, z: b.ez }];
      for (const [dx, dz] of DIRS) if (b.x + dx !== b.ex || b.z + dz !== b.ez) all.push({ x: b.x + dx, z: b.z + dz });
      const free = all.filter((s) => this.walkable(s.x, s.z));
      return free.length ? free[k % Math.min(free.length, 3)] : null;
    }
    const spots = [{ x: b.ex, z: b.ez }];
    for (let x = b.x - 1; x <= b.x + b.w; x++) if (x !== b.ex) spots.push({ x, z: b.z + b.h });
    for (let z = b.z; z < b.z + b.h; z++) { spots.push({ x: b.x - 1, z }); spots.push({ x: b.x + b.w, z }); }
    const ok = spots.filter((s) => this.walkable(s.x, s.z));
    return ok.length ? ok[k % ok.length] : null;
  }

  planRoad(x, z) {
    if (!this.inb(x, z) || !this.seenAt(x, z)) return false;
    const i = this.idx(x, z);
    if (this.road[i] || this.bld[i] || this.rockAt[i] || this.treeAt[i] || this.fieldAt[i] || this.propAt[i]) return false;
    if (this.ground[i] >= GROUND.WATER) return false;
    this.road[i] = 1;
    this.roadSites.set(i, { i, x, z, delivered: 0, incoming: 0, claimed: false, progress: 0 });
    this.groundDirty = true;
    return true;
  }

  // Any stretch of road can be taken up again, planned or paved, except a building's doorstep
  // (which always keeps its paving).
  canRemoveRoad(x, z) {
    if (!this.inb(x, z) || !this.road[this.idx(x, z)]) return false;
    for (const b of this.buildings) if (b.ex === x && b.ez === z && !b.def.ring && !b.team) return false; // (a piece of wall has no doorstep of its own)
    return true;
  }

  removeRoad(x, z) {
    if (!this.canRemoveRoad(x, z)) return false;
    const i = this.idx(x, z), r = this.roadSites.get(i);
    if (r) {
      // whoever was on their way to it is let off, and a stone already set down there goes back to the store
      for (const u of this.units) {
        if (u.task && u.task.dst.road === r) this.cancelTask(u);
        if (u.job && u.job.road === r) this.releaseJob(u);
      }
      if (r.delivered) this.stock.stone = (this.stock.stone || 0) + 1;
      this.roadSites.delete(i);
    }
    this.road[i] = 0;
    this.groundDirty = true;
    return true;
  }

  // Where a farm standing at (x, z) lays its plots: always in front of it. The columns before the
  // building are taken row by row, outward from the row beyond the doorstep, wherever the grass is
  // free, until there are nine (so a street passing the door is stepped over, and a path up to the
  // door leaves plots on either side of it).
  fieldSpots(x, z, def = BUILDINGS.farm) {
    const out = [];
    for (let dz = 1; dz <= 5 && out.length < 9; dz++)
      for (let dx = 0; dx < def.w && out.length < 9; dx++) {
        const fx = x + dx, fz = z + def.h + dz;
        if (this.inb(fx, fz) && this.isFree(fx, fz) && this.ground[this.idx(fx, fz)] === GROUND.GRASS) out.push([fx, fz]);
      }
    return out;
  }

  claimFields(b, initial) {
    for (const [x, z] of this.fieldSpots(b.x, b.z, b.def)) {
        const f = { id: this.nextId++, x, z, stage: 'soil', growth: 0, b };
        if (initial) {
          const r = this.rng();
          if (r < 0.3) f.stage = 'ripe', f.growth = 1;
          else if (r < 0.85) f.stage = 'grow', f.growth = this.rng() * 0.9;
        }
        this.fields.set(f.id, f);
        this.fieldAt[this.idx(x, z)] = f.id + 1;
        b.fields.push(f);
      }
    this.groundDirty = true;
  }

  // -------------------------------------------------------------- units ----

  spawn(kind, x, z) {
    const u = {
      id: this.nextId++, kind, x, z, dir: 0, path: null, nav: 'none',
      carry: null, task: null, job: null, state: 'idle', timer: 0, wait: 0,
      hidden: false, anim: 'idle', home: null, idleT: this.rng() * 3, think: 0, trips: 0,
      food: 0.4 + ((this.nextId * 37) % 60) / 100, meal: null, bubble: null,
    };
    // each villager walks a little off the centre line, so groups don't stack up
    u.ox = (((u.id * 7) % 11) / 11) * 0.3 - 0.15;
    u.oz = (((u.id * 13) % 7) / 7) * 0.3 - 0.15;
    this.units.push(u);
    return u;
  }

  // Fell and clear whatever stands on a tile (used while laying out the town).
  clearTile(x, z) {
    if (!this.inb(x, z)) return;
    const i = this.idx(x, z);
    if (this.treeAt[i]) { this.trees.delete(this.treeAt[i] - 1); this.treeAt[i] = 0; }
    if (this.rockAt[i]) { this.rocks.delete(this.rockAt[i] - 1); this.rockAt[i] = 0; }
  }

  // A finished stretch of road between two points on the same row or column.
  street(x0, z0, x1, z1) {
    const dx = Math.sign(x1 - x0), dz = Math.sign(z1 - z0);
    for (let x = x0, z = z0; ; x += dx, z += dz) {
      const i = this.idx(x, z);
      if (this.inb(x, z) && this.ground[i] < GROUND.WATER && !this.bld[i]) { this.clearTile(x, z); this.road[i] = 2; }
      if (x === x1 && z === z1) break;
    }
  }

  // Put up a finished building at (x, z), or as near as the ground allows.
  found(type, x, z) {
    const def = BUILDINGS[type];
    const fits = (x, z) => {
      let lo = Infinity, hi = -Infinity;
      for (let dz = -1; dz <= def.h; dz++)
        for (let dx = -1; dx <= def.w; dx++) {
          if (!this.inb(x + dx, z + dz)) return false;
          const i = this.idx(x + dx, z + dz), inside = dx >= 0 && dz >= 0 && dx < def.w && dz < def.h;
          if (inside && (this.ground[i] >= GROUND.WATER || this.road[i] || this.fieldAt[i])) return false;
          if (this.bld[i]) return false; // keep a tile between neighbours
        }
      for (let dz = 0; dz <= def.h; dz++)
        for (let dx = 0; dx <= def.w; dx++) {
          const h = this.hv[(z + dz) * (N + 1) + x + dx];
          lo = Math.min(lo, h); hi = Math.max(hi, h);
        }
      const ei = this.idx(x + (def.w >> 1), z + def.h);
      return hi - lo <= 1.0 && lo >= 0.12 && this.ground[ei] < GROUND.WATER && !this.bld[ei] && !this.fieldAt[ei];
    };
    let at = null;
    for (let r = 0; r < 7 && !at; r++)
      for (let dz = -r; dz <= r && !at; dz++)
        for (let dx = -r; dx <= r && !at; dx++)
          if (Math.max(Math.abs(dx), Math.abs(dz)) === r && fits(x + dx, z + dz)) at = [x + dx, z + dz];
    if (!at) return null;
    for (let dz = -1; dz <= def.h + 1; dz++)
      for (let dx = -1; dx <= def.w; dx++) this.clearTile(at[0] + dx, at[1] + dz);
    const b = this.addBuilding(type, at[0], at[1], true);
    // a path from the doorstep down to the street, if it ended up set back from one
    for (let k = 1; k <= 4 && !this.road[this.idx(b.ex, b.ez + k)]; k++) {
      const i = this.idx(b.ex, b.ez + k);
      if (this.ground[i] >= GROUND.WATER || this.bld[i] || this.fieldAt[i]) break;
      let street = false;
      for (let j = k + 1; j <= 5; j++) if (this.road[this.idx(b.ex, b.ez + j)]) street = true;
      if (!street) break;
      this.clearTile(b.ex, b.ez + k); this.road[i] = 2;
    }
    return b;
  }

  // The demo town: every kind of building standing and staffed, on a plan of
  // three streets and three avenues, with every kind of soldier mustered, and a castle on the rise north of it.
  setupStart() {
    // streets run east-west, buildings stand on their north side with the door on the street
    this.street(13, 28, 49, 28); this.street(12, 34, 49, 34); this.street(22, 40, 49, 40); this.street(22, 46, 49, 46);
    this.street(22, 28, 22, 46); this.street(33, 28, 33, 46); this.street(44, 28, 44, 46);

    // The castle: a curtain wall with a great tower at each corner and a gate where the middle avenue comes up to
    // it, the keep at the head of the yard, the chapel and the palace either side. (Before the village's own
    // buildings, so that those leave the avenue and the walls their room.)
    const C = CASTLE;
    for (let z = C.z0 - 1; z <= C.z1 + 2; z++) for (let x = C.x0 - 1; x <= C.x1 + 1; x++) this.clearTile(x, z); // (and the ground before the gate)
    this.street(C.gate, C.z0 + 5, C.gate, 28); this.street(C.gate - 5, C.z0 + 7, C.gate + 5, C.z0 + 7);
    for (const [x, z] of [[C.x0 - 1, C.z0 - 1], [C.x1, C.z0 - 1], [C.x1, C.z1], [C.x0 - 1, C.z1]]) fort(this, 'bastion', x, z);
    fort(this, 'keep', C.gate - 1, C.z0 + 2);
    curtain(this, [[C.x0, C.z0], [C.x1, C.z0], [C.x1, C.z1], [C.x0, C.z1]], {
      gates: [[C.gate, C.z1]],
      towers: [[C.gate - 1, C.z1], [C.gate + 1, C.z1], [C.gate, C.z0], [C.x0, C.z0 + 6], [C.x1, C.z0 + 6], [C.x0 + 4, C.z1], [C.x1 - 4, C.z1]],
    });
    this.found('chapel', C.gate - 6, C.z0 + 5); this.found('palace', C.gate + 3, C.z0 + 4);

    this.store = this.found('storehouse', 29, 31);
    const plan = [
      // north street: mines against the hill, the metal trades, the garrison
      ['coalmine', 14, 26], ['ironmine', 17, 26], ['goldmine', 20, 26],
      ['smelter', 24, 26], ['mint', 27, 26], ['weaponsmith', 30, 26], ['armorsmith', 34, 26],
      ['barracks', 37, 25], ['watchtower', 42, 26], ['siegeshop', 46, 26],
      // main street: wood trades, school, storehouse, inn, mill and bakery
      ['weaponshop', 13, 32], ['armorshop', 16, 32], ['sawmill', 19, 32], ['school', 24, 32],
      ['woodcutter', 35, 32], ['inn', 38, 31], ['mill', 42, 32], ['bakery', 46, 32],
      // south street: quarry by the outcrop, town hall, market, the butcher's row
      ['quarry', 24, 38], ['townhall', 28, 37], ['market', 35, 37], ['butcher', 39, 38], ['tannery', 41, 38], ['pigfarm', 46, 38],
      // the lane by the lake: fisher, vines, farms and stables
      ['fishery', 24, 44], ['vineyard', 27, 44], ['farm', 35, 44], ['stables', 46, 44],
    ];
    for (const [type, x, z] of plan) this.found(type, x, z);
    const farm2 = this.found('farm', 40, 50);
    if (farm2) this.street(farm2.ex, 46, farm2.ex, farm2.ez);
    this.buildings.find((b) => b.type === 'sawmill').inp.log = 2;

    const s = this.store;
    const around = (x, z, r) => this.randomWalkableNear(x, z, r) || { x: s.ex, z: s.ez };
    for (let i = 0; i < 14; i++) {
      const p = around(s.ex + (i % 2 ? 8 : -6), s.ez + (i % 3) * 3, 5);
      this.spawn('carrier', p.x + 0.5, p.z + 0.5).dir = this.rng() * 6;
    }
    for (let i = 0; i < 4; i++) {
      const p = around(s.ex + 2, s.ez + 2, 3);
      this.spawn('builder', p.x + 0.5, p.z + 0.5).dir = this.rng() * 6;
    }
    // the garrison: town guards at the hall, one of each soldier drawn up by the barracks
    const hall = this.buildings.find((b) => b.type === 'townhall') || s;
    for (let i = 0; i < 3; i++) {
      const u = this.spawn('guard', hall.ex - 1.5 + i * 1.5 + 0.5, hall.ez + 1.5);
      u.post = { x: hall.ex - 1 + i, z: hall.ez + 1 };
      u.timer = this.rng() * 4;
    }
    // and a guard either side of the castle gate, and of the keep's door
    for (const [x, z] of [[C.gate - 1, C.z1 + 1], [C.gate + 1, C.z1 + 1], [C.gate - 1, C.z0 + 5], [C.gate + 1, C.z0 + 5]]) {
      const u = this.spawn('guard', x + 0.5, z + 0.5);
      u.post = { x, z };
      u.timer = this.rng() * 4;
    }
    const bar = this.buildings.find((b) => b.type === 'barracks');
    if (bar) {
      const kinds = Object.keys(SOLDIERS);
      for (let i = 0; i < kinds.length * 2; i++) {
        const u = this.spawn(kinds[i % kinds.length], bar.ex + 0.5, bar.ez + 1.5);
        this.muster(bar, u, u.kind);
        this.clearTile(u.post.x, u.post.z);
        u.x = u.post.x + 0.5; u.z = u.post.z + 0.5; u.dir = u.facing;
        u.timer = this.rng() * 4;
      }
    }
    // A peaceful practice ground for dragon orders. The garrison still drills.
    war(this);
  }

  // The first level: a storehouse and a schoolhouse in an empty valley, a handful of carriers and
  // builders, and enough planks, stone and food to raise a village that can feed itself.
  setupLevel1() {
    for (const r of RES) this.stock[r] = 0;
    Object.assign(this.stock, { plank: 34, stone: 36, gold: 5, bread: 8, sausage: 4, fish: 4, wine: 4 });
    this.buildGroups = [['Basics', ['woodcutter', 'sawmill', 'quarry', 'farm']], ['Food', ['mill', 'bakery', 'fishery', 'inn']], ['Town', ['school']]];
    this.resGroups = [['Building', ['log', 'plank', 'stone']], ['Food', ['grain', 'flour', 'bread', 'sausage', 'wine', 'fish']], ['Materials', ['gold']]];
    this.street(30, 37, 38, 37);
    this.store = this.found('storehouse', 31, 33);
    this.found('school', 36, 34);
    const s = this.store;
    const around = (x, z, r) => this.randomWalkableNear(x, z, r) || { x: s.ex, z: s.ez };
    for (let i = 0; i < 6; i++) { const p = around(s.ex + (i % 2 ? 3 : -2), s.ez + 2, 3); this.spawn('carrier', p.x + 0.5, p.z + 0.5).dir = this.rng() * 6; }
    for (let i = 0; i < 3; i++) { const p = around(s.ex + 1, s.ez + 3, 2); this.spawn('builder', p.x + 0.5, p.z + 0.5).dir = this.rng() * 6; }
    this.roads0 = this.roadsBuilt();
  }
  // The second level: the village is already standing and feeding itself (the trades of the first level), and
  // across the river a band of raiders has made camp. What the village lacks is arms and anyone to bear them.
  setupLevel2(opts = {}) {
    for (const r of RES) this.stock[r] = 0;
    Object.assign(this.stock, { log: 4, plank: 32, stone: 30, gold: 6, grain: 8, bread: 10, sausage: 4, fish: 4, wine: 4 });
    this.buildGroups = [
      ['Basics', ['woodcutter', 'sawmill', 'quarry', 'farm']], ['Food', ['mill', 'bakery', 'pigfarm', 'butcher', 'fishery', 'inn']],
      ['Workshops', ['tannery', 'weaponshop', 'armorshop']], ['Town', ['school', 'barracks']],
    ];
    this.resGroups = [
      ['Building', ['log', 'plank', 'stone']], ['Food', ['grain', 'flour', 'bread', 'pig', 'sausage', 'wine', 'fish']],
      ['Materials', ['skin', 'leather', 'gold']], ['Arms', ['axe', 'spear', 'bow', 'shield', 'jerkin']],
    ];
    this.soldierKinds = ['militia', 'axeman', 'spearman', 'bowman'];

    // the village: a high street with the lane to the fields running south from it
    this.street(18, 42, 43, 42); this.street(31, 42, 31, 48); this.street(23, 48, 38, 48);
    this.store = this.found('storehouse', 28, 39);
    for (const [type, x, z] of [
      ['woodcutter', 19, 40], ['inn', 23, 39], ['school', 33, 40], ['sawmill', 37, 40], ['quarry', 41, 40],
      ['mill', 24, 46], ['bakery', 27, 46], ['farm', 33, 46],
    ]) this.found(type, x, z);
    this.buildings.find((b) => b.type === 'sawmill').inp.log = 2;
    this.buildings.find((b) => b.type === 'inn').inp.bread = 2;
    const s = this.store;
    const around = (x, z, r) => this.randomWalkableNear(x, z, r) || { x: s.ex, z: s.ez };
    for (let i = 0; i < 12; i++) { const p = around(s.ex + (i % 2 ? 4 : -3), s.ez + 1, 3); this.spawn('carrier', p.x + 0.5, p.z + 0.5).dir = this.rng() * 6; }
    for (let i = 0; i < 3; i++) { const p = around(s.ex + 1, s.ez + 2, 2); this.spawn('builder', p.x + 0.5, p.z + 0.5).dir = this.rng() * 6; }

    // the raiders' camp: tents round a fire, their standard, stakes set against the ford
    const cx = Math.floor(CAMP.x), cz = Math.floor(CAMP.z);
    const prop = (kind, dx, dz, rot = 0) => {
      const x = cx + dx, z = cz + dz;
      this.clearTile(x, z);
      this.propAt[this.idx(x, z)] = 1;
      this.props.push({ id: this.nextId++, kind, x, z, rot });
    };
    prop('fire', 0, -2); prop('standard', 0, -4, 0);
    prop('tent', -4, -3, 0.5); prop('tent', -2, -5, 0.2); prop('tent', 2, -5, -0.2); prop('tent', 4, -3, -0.5);
    prop('stakes', -5, 5, 0.25); prop('stakes', -4, 5, 0.1); prop('stakes', 4, 5, -0.1); prop('stakes', 5, 5, -0.25);
    prop('supplies', -5, 0, 0.4); prop('supplies', 5, 0, -0.6);

    const B = this.battle = new Battle(this, {
      skirmish: true, army: [[], []], ai: [false, true], aiDelay: 0,
      bounds: { x0: 2.5, x1: N - 2.5, z0: 2.5, z1: N - 2.5 },
      camp: { x: CAMP.x, z: CAMP.z, leash: 9, alarm: 0 },
      ...opts.battle,
    });
    // [kind, men, files, place across the camp, place in front of the fire]
    for (const [kind, n, cols, dx, dz] of opts.raiders || RAIDERS) B.post(1, kind, n, CAMP.x + dx, CAMP.z + dz, 0, cols);
    // nothing is known of the country beyond what the village can see from its own doors
    if (opts.fog !== false) { this.seen = new Uint8Array(N * N); this.look(); }
  }
  roadsBuilt() { let n = 0; for (let i = 0; i < N * N; i++) if (this.road[i] === 2) n++; return n; }

  // ------------------------------------------------------------ economy ----

  // Where to fetch a good from: a workshop door that has it rather than the storehouse, and before any other a
  // door that is piled full, since its worker cannot go on until there is room again.
  findSource(res, x, z, exclude) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b === exclude || b.state !== 'done' || b.isle || b.cutOff > this.time || !(b.out[res] - b.outRes[res] > 0)) continue;
      const d = Math.abs(b.ex - x) + Math.abs(b.ez - z) - (this.outTotal(b) >= FULL ? 1000 : 0);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) return best;
    if (this.stock[res] - this.stockRes[res] > 0) return this.store;
    return null;
  }

  // How many goods must leave a building's door before its worker can go on, beyond those a carrier is
  // already coming for. (Horses are never carried, so a stable full of them is not waiting on anyone.)
  clogged(b) {
    let free = 0, spoken = 0;
    for (const r in b.out) { spoken += b.outRes[r]; if (r !== 'horse') free += b.out[r] - b.outRes[r]; }
    return Math.max(0, Math.min(free, this.outTotal(b) - (FULL - 1) - spoken));
  }

  // Asks a workshop for `n` more (or fewer) of one of the arms it makes.
  order(b, res, n) {
    if (b.state !== 'done' || !orderable(b.def).includes(res)) return false;
    const o = (b.orders ||= {});
    o[res] = Math.max(0, Math.min(MAX_ORDER, (o[res] || 0) + n));
    return true;
  }
  // whether it still has something to make that was asked for
  ordered(b) {
    for (const r in b.orders) if (b.orders[r] > 0) return true;
    return false;
  }

  // Hands out the carrying. Whatever somebody is standing idle for comes first, longest wait first:
  //   - goods piled up at a door, so that the worker inside has had to stop
  //   - a staffed workshop that has run out of something it works with
  //   - a building site or a planned road with a builder waiting for materials
  //   - an inn with a bare larder while villagers are hungry
  // Each free carrier takes the nearest of these, except that a wait counts for more the longer it has gone
  // on, so nobody is passed over for ever. After them the ordinary work, as carriers are left over: materials
  // for building, topping up the workshops and the inn, and last taking finished goods back to the storehouse.
  // A workshop with arms to make that were asked for is not kept waiting behind the others, though: what it
  // works with goes to it first, and the other workshops for arms that work with the same thing wait until
  // its bins are full.
  dispatch() {
    porters(this);
    const idle = this.units.filter((u) => u.kind === 'carrier' && !u.task && !u.meal && !u.isle); // (not one who is off to the inn, or who lives on another island)
    const nearest = (x, z) => {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < idle.length; i++) {
        const d = Math.abs(idle[i].x - x) + Math.abs(idle[i].z - z);
        if (d < bd) { bd = d; bi = i; }
      }
      return idle.splice(bi, 1)[0];
    };

    // Builders with nothing to do, less those a stone already lies ready for (or is on its way to).
    let hands = 0;
    for (const u of this.units) if (u.kind === 'builder' && !u.job) hands++;
    for (const r of this.roadSites.values()) if (!r.claimed && (r.delivered || r.incoming)) hands--;
    let hungry;

    const sought = (this.sought = new Set()); // what the workshops with an order to fill are short of
    for (const b of this.buildings)
      if (b.state === 'done' && !b.team && !(b.cutOff > this.time) && this.ordered(b))
        for (const res of b.def.in || []) if (b.inp[res] + b.incoming[res] < 3) sought.add(res);

    const urgent = [], needs = [];
    for (const b of this.buildings) {
      // (when each wait began is kept on the building, so that whoever has waited longest is seen to first)
      const was = b.stalled || {}, now = (b.stalled = {});
      const since = (key) => (now[key] = was[key] ?? this.time);
      if (b.team || b.isle || (b.def.ring && b.state === 'done')) continue; // (the enemy's; another island's; and a wall wants nothing once it stands)
      if (b.def.ring && (b.cutOff > this.time || !this.walkable(b.ex, b.ez))) {
        // (nobody can get to the side of it the stone was to be set down on: another side, each in its turn, and
        // when every side has been tried, the first again)
        if (!this.walkable(b.ex, b.ez) || !b.redoor) {
          b.redoor = true;
          (b.shut ||= []).push(b.ez * N + b.ex);
          if (this.fortDoor(b, b.shut)) b.cutOff = 0;
          else { b.shut.length = 0; this.fortDoor(b); }
        }
      } else b.redoor = false;
      if (b.cutOff > this.time) continue; // nobody could find a way there just now
      const had = (res) => !!this.findSource(res, b.ex, b.ez, b);
      if (b.state === 'site') {
        let cost = 0, got = 0;
        for (const res in b.def.cost) { cost += b.def.cost[res]; got += b.delivered[res] + b.incoming[res]; }
        // all that was brought has been built in and nothing more is on its way
        let starved = got - b.progress * cost < 0.5 && (b.builders > 0 || hands > 0);
        if (starved && !b.builders) hands--;
        for (const res in b.def.cost) {
          let need = b.def.cost[res] - b.delivered[res] - b.incoming[res];
          if (need > 0 && starved && had(res)) { urgent.push({ b, res, since: since('site') }); starved = false; need--; }
          while (need-- > 0) needs.push({ b, res, tier: 1 });
        }
      } else if (b.def.engines || b.def.nest || b.def.ships) {
        const cost = b.brood && !b.work ? CLUTCH.cost : (ENGINES[b.making] || SHIPS[b.making])?.cost;
        for (const [res, n] of Object.entries(cost || {})) {
          let need = n - b.inp[res] - b.incoming[res];
          if (need > 0 && !b.incoming[res] && had(res)) { urgent.push({ b, res, since: since('in ' + res) }); need--; } // (one load at a time is asked for at once: it is not left waiting behind the workshops' own wants)
          while (need-- > 0) needs.push({ b, res, tier: 1.2 });
        }
      } else if (b.def.accept) {
        let have = 0;
        for (const res of b.def.accept) have += b.inp[res] + b.incoming[res];
        let bare = b.type === 'inn' && have <= 0 && (hungry ??= this.units.some((u) => u.food < 0.3));
        for (const res of b.def.accept) {
          let need = 2 - b.inp[res] - b.incoming[res];
          if (need > 0 && bare && had(res)) { urgent.push({ b, res, since: since('larder') }); bare = false; need--; }
          while (need-- > 0) needs.push({ b, res, tier: 4 });
        }
      } else {
        const full = this.outTotal(b) >= FULL, first = this.ordered(b);
        for (const res of b.def.in || []) {
          let have = b.inp[res] + b.incoming[res];
          // another of the workshops that make arms has an order to fill and is waiting for the same thing
          // (only they stand back for it: the smelter goes on being fed, or there would be no iron for the order)
          const behind = !first && sought.has(res) && orderable(b.def).length > 0;
          if (have <= 0 && b.staffed && !full && !behind && had(res)) { urgent.push({ b, res, since: since('in ' + res) }); have++; }
          for (; have < 3; have++) needs.push({ b, res, tier: behind ? 3.5 : first ? 1.8 : have > 0 ? 3 : 2 }); // an empty bin before a half full one
        }
        for (let n = this.clogged(b); n > 0; n--) urgent.push({ from: b, since: since('out') });
      }
    }
    for (const r of this.roadSites.values()) {
      const bare = !r.delivered && !r.incoming;
      if (bare && hands > 0 && this.findSource('stone', r.x, r.z)) { hands--; urgent.push({ road: r, res: 'stone', since: (r.stalled ??= this.time) }); continue; }
      r.stalled = undefined;
      if (bare) needs.push({ road: r, res: 'stone', tier: 1.5 });
    }
    needs.sort((a, b) => a.tier - b.tier);
    const at = (d) => (d.b ? { b: d.b } : { road: d.road });
    const source = (d) => (d.b ? this.findSource(d.res, d.b.ex, d.b.ez, d.b) : this.findSource(d.res, d.road.x, d.road.z));

    while (urgent.length && idle.length) {
      let best = null, bu = 0, bs = Infinity;
      for (const j of urgent) {
        if (j.from) {
          // clearing a door: whichever good there is most of
          j.src = this.clogged(j.from) && !(j.from.cutOff > this.time) ? j.from : null; // (else something handed out a moment ago is already taking it)
          j.res = undefined;
          for (const r in j.from.out) if (r !== 'horse' && j.from.out[r] - j.from.outRes[r] > (j.res ? j.from.out[j.res] - j.from.outRes[j.res] : 0)) j.res = r;
        } else j.src = source(j);
        if (!j.src) continue;
        for (let i = 0; i < idle.length; i++) {
          const s = Math.abs(idle[i].x - j.src.ex) + Math.abs(idle[i].z - j.src.ez) - (this.time - j.since) * PATIENCE;
          if (s < bs) { bs = s; best = j; bu = i; }
        }
      }
      if (!best) break;
      urgent.splice(urgent.indexOf(best), 1);
      let dst = at(best);
      if (best.from) {
        // to whoever wants the good, else to the storehouse
        const want = needs.find((n) => !n.done && n.res === best.res && n.b !== best.from);
        if (want) want.done = true;
        dst = want ? at(want) : { b: this.store };
      }
      this.assign(idle.splice(bu, 1)[0], best.src, dst, best.res);
    }

    for (const d of needs) {
      if (!idle.length) return;
      if (d.done) continue;
      const src = source(d);
      if (!src) continue;
      this.assign(nearest(src.ex, src.ez), src, at(d), d.res);
    }
    // anything left over in a workshop goes back to the storehouse, the fullest door first
    const doors = this.buildings.filter((b) => b.state === 'done' && !b.team && !b.isle && !b.def.ring && !(b.cutOff > this.time)).sort((a, b) => this.outTotal(b) - this.outTotal(a));
    for (const b of doors)
      for (const res in b.out) {
        if (res === 'horse') continue; // horses stay in their stable
        while (b.out[res] - b.outRes[res] > 0 && idle.length) this.assign(nearest(b.ex, b.ez), b, { b: this.store }, res);
      }
  }

  assign(u, src, dst, res) {
    if (src === this.store) this.stockRes[res]++; else src.outRes[res]++;
    if (dst.road) dst.road.incoming = 1;
    else if (dst.b !== this.store) dst.b.incoming[res]++;
    u.task = { src, dst, res, phase: 'toSrc' };
    u.wait = 0.3;
    if (!this.go(u, src.ex, src.ez)) {
      // no way through (forest, water): leave that building alone for a while rather than keep trying
      if (src !== this.store) src.cutOff = this.time + 12;
      this.cancelTask(u);
    }
  }

  cancelTask(u) {
    const t = u.task;
    if (!t) return;
    // what is in their hands goes back to the store; with nothing picked up yet, the good is no longer spoken
    // for; and one who has set the load down already (and is only straightening up) has nothing to undo
    const done = t.phase !== 'toSrc' && !u.carry;
    if (u.carry) { this.stock[t.res]++; u.carry = null; }
    else if (!done) { if (t.src === this.store) this.stockRes[t.res]--; else t.src.outRes[t.res]--; }
    if (!done) {
      if (t.dst.road) t.dst.road.incoming = 0;
      else if (t.dst.b !== this.store) t.dst.b.incoming[t.res]--;
    }
    u.task = null; u.nav = 'none'; u.idleT = 1;
  }

  // ------------------------------------------------------------- brains ----

  loiter(u, dt) {
    u.anim = 'idle';
    u.idleT -= dt;
    if (u.idleT > 0) return;
    u.idleT = 5 + this.rng() * 6;
    const s = (u.isle && this.buildings.find((b) => b.id === u.isle)) || this.store; // (or their own quay, on another island)
    if (Math.hypot(u.x - (s.ex + 0.5), u.z - (s.ez + 1.5)) > 3.4) {
      const p = this.randomWalkableNear(s.ex, s.ez + 1, 2);
      if (p) this.go(u, p.x, p.z);
    }
  }

  carrier(u, dt) {
    const t = u.task;
    if (!t) return this.loiter(u, dt);
    if (u.nav === 'failed') return this.cancelTask(u);
    u.anim = 'idle';
    u.wait -= dt;
    if (u.wait > 0) return;
    if (t.phase === 'toSrc') {
      // stoop for the load
      if (!t.act) { t.act = 0.8; this.faceDoor(u, t.src); }
      u.anim = 'take';
      t.act -= dt;
      if (t.act <= 0.4 && !u.carry) {
        if (t.src === this.store) { this.stock[t.res]--; this.stockRes[t.res]--; }
        else { t.src.out[t.res]--; t.src.outRes[t.res]--; }
        u.carry = t.res;
      }
      if (t.act > 0) return;
      t.act = 0;
      t.phase = 'toDst';
      u.wait = 0.1;
      const d = t.dst;
      const ok = d.road ? this.go(u, d.road.x, d.road.z, true) : this.go(u, d.b.ex, d.b.ez);
      if (!ok) { if (d.b && d.b !== this.store) d.b.cutOff = this.time + 12; this.cancelTask(u); }
    } else {
      const d = t.dst;
      // set it down at the door (or on the roadbed)
      if (!t.act) { t.act = 0.8; if (d.b) this.faceDoor(u, d.b); }
      u.anim = 'putdown';
      t.act -= dt;
      if (t.act > 0.36) return;
      if (u.carry) {
        this.finishDelivery(u, t);
        u.carry = null;
      }
      if (t.act > 0) return;
      u.task = null; u.nav = 'none'; u.idleT = 2;
    }
  }
  faceDoor(u, b) { u.dir = b.def.ring ? Math.atan2(b.cx - u.x, b.cz - u.z) : Math.atan2(b.ex + 0.5 - u.x, b.ez - 0.6 - u.z); }
  finishDelivery(u, t) {
    {
      const d = t.dst;
      if (d.road) { d.road.incoming = 0; d.road.delivered = 1; }
      else if (d.b === this.store) this.stock[t.res]++;
      else {
        d.b.incoming[t.res]--;
        if (d.b.state === 'site') d.b.delivered[t.res]++; else d.b.inp[t.res]++;
      }
      this.sfx('drop', u.x, u.z);
    }
  }

  releaseJob(u) {
    const j = u.job;
    if (j) { if (j.road) j.road.claimed = false; else j.b.builders = Math.max(0, j.b.builders - 1); }
    u.job = null; u.nav = 'none';
  }

  builder(u, dt) {
    if (u.cheer > 0) { u.cheer -= dt; u.anim = 'cheer'; return; }
    const j = u.job;
    if (j) {
      if (u.nav === 'failed') return this.releaseJob(u);
      if (j.road) {
        const r = j.road;
        const cx = r.x + 0.5, cz = r.z + 0.5, dx = cx - u.ox - u.x, dz = cz - u.oz - u.z, d = Math.hypot(dx, dz) || 1;
        if (d > 0.52 && !this.approach(u, cx - (dx / d) * 0.46, cz - (dz / d) * 0.46, dt)) return;
        u.dir = Math.atan2(dx, dz);
        u.anim = 'pave';
        r.progress += dt / 2.6;
        if (r.progress >= 1) {
          this.road[r.i] = 2;
          this.roadSites.delete(r.i);
          this.groundDirty = true;
          u.job = null; u.nav = 'none';
        }
        return;
      }
      const b = j.b;
      if (b.state !== 'site') { u.job = null; u.nav = 'none'; return; }
      u.dir = Math.atan2(b.cx - u.x, b.cz - u.z);
      const frac = this.deliveredFrac(b);
      if (b.progress < frac - 1e-6) {
        u.anim = b.progress < 0.13 ? 'dig' : 'work';
        u.shift = (u.shift ?? 4 + this.rng() * 5) - dt;
        if (u.shift <= 0 && b.progress < 0.94) {
          // on to another corner of the job
          u.shift = 5 + this.rng() * 6;
          const spot = this.siteSpot(b, (this.rng() * 12) | 0);
          if (spot && (spot.x !== Math.floor(u.x) || spot.z !== Math.floor(u.z))) this.go(u, spot.x, spot.z);
        }
        b.progress = Math.min(frac, b.progress + dt / b.def.buildTime);
        if (b.progress >= 1 - 1e-6) {
          this.complete(b);
          for (const o of this.units) if (o.kind === 'builder' && o.job && o.job.b === b) o.cheer = 2.4; // job done!
        }
      } else u.anim = 'idle';
      return;
    }
    u.think -= dt;
    if (u.think > 0) { if (u.nav !== 'moving') this.loiter(u, dt); return; }
    u.think = 0.5;
    let best = null, bd = Infinity;
    for (const r of this.roadSites.values()) {
      if (!r.delivered || r.claimed) continue;
      const d = Math.abs(r.x - u.x) + Math.abs(r.z - u.z);
      if (d < bd) { bd = d; best = { road: r }; }
    }
    for (const b of this.buildings) {
      if (b.state !== 'site' || b.team || b.builders >= (b.def.wall ? 1 : 2) || this.deliveredFrac(b) <= b.progress) continue;
      const d = Math.abs(b.ex - u.x) + Math.abs(b.ez - u.z) - 3;
      if (d < bd) { bd = d; best = { b }; }
    }
    if (!best) return this.loiter(u, dt);
    if (best.road) {
      if (this.go(u, best.road.x, best.road.z, true)) { best.road.claimed = true; u.job = best; }
    } else {
      const spot = this.siteSpot(best.b, best.b.builders);
      if (spot && this.go(u, spot.x, spot.z)) { best.b.builders++; u.job = best; }
    }
    if (!u.job) u.nav = 'none';
  }

  guard(u, dt) {
    if (u.drill > 0) {
      // sparring with the opposite rank, or loosing at the butts
      u.drill -= dt;
      u.anim = u.drill > 0.4 ? 'fight' : 'idle';
      u.dir = u.drillDir;
      return;
    }
    if (u.drillCall) {
      // fall in: back to the post, then begin
      const p = u.post, dx = p.x + 0.5 - u.x, dz = p.z + 0.5 - u.z;
      if (Math.floor(u.x) !== p.x || Math.floor(u.z) !== p.z) {
        if (u.nav !== 'failed' && this.go(u, p.x, p.z)) return;
      } else if (!this.approach(u, p.x + 0.5 - u.ox, p.z + 0.5 - u.oz, dt)) return;
      u.drillCall = false;
      u.drill = 7 + (u.id % 3) * 0.3;
      u.drillDir = u.facing ?? 0;
      return;
    }
    u.anim = 'idle';
    u.timer -= dt;
    if (u.timer > 0) return;
    u.timer = 4 + this.rng() * 7;
    const p = this.randomWalkableNear(u.post.x, u.post.z, 2.5);
    if (p) this.go(u, p.x, p.z);
  }

  goHome(u) {
    u.state = 'goHome';
    u.hidden = false;
    if (!this.go(u, u.home.ex, u.home.ez)) u.timer = 2;
  }

  // Shared "walk home, drop what you carry, rest inside" logic.
  // Returns true if the worker is ready to pick a new job.
  homeCycle(u, dt, restTime) {
    const b = u.home;
    if (u.state === 'goHome') {
      if (u.nav === 'failed') {
        u.anim = 'idle';
        u.timer -= dt;
        if (u.timer <= 0) this.goHome(u);
        return false;
      }
      // up the step and in through the door
      if (!this.approach(u, b.ex + 0.5 - u.ox, b.ez + 0.06 - u.oz, dt, 0.9)) return false;
      if (u.carry) { b.out[u.carry] = (b.out[u.carry] || 0) + 1; u.carry = null; }
      b.staffed = true;
      u.hidden = true; u.state = 'rest'; u.timer = restTime; u.nav = 'none';
      this.sfx('door', b.ex + 0.5, b.ez + 0.5);
      return false;
    }
    if (u.state === 'rest') {
      u.timer -= dt;
      if (u.timer > 0) return false;
      if (this.outTotal(b) >= FULL) { u.timer = 2; return false; }
      return true;
    }
    return false;
  }

  // The nearest few trees or rocks (`map`; `at` says which stands on each tile) within `radius` of a building,
  // for its worker to try in turn. Nearest by the walk from the door, not as the crow flies: the stone that
  // lies closest is often walled in on the near side by its neighbours, and reaching it means going right
  // round the outcrop while another stands a few steps away. What cannot be reached at all is left out.
  nearestOf(map, at, b, radius, pred) {
    const gen = ++this._gen, g = this._g, stamp = this._stamp, closed = this._closed, heap = this._heap, road = this.road, fieldAt = this.fieldAt;
    const out = [], seen = new Set();
    heap.clear();
    const start = b.ez * N + b.ex;
    g[start] = 0; stamp[start] = gen;
    heap.push(0, start);
    while (heap.size && out.length < 5) {
      const cur = heap.pop();
      if (closed[cur] === gen) continue;
      closed[cur] = gen;
      const cx = cur % N, cz = (cur / N) | 0;
      for (let k = 0; k < 8; k++) {
        const dx = DIRS[k][0], dz = DIRS[k][1], nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        const ni = nz * N + nx, o = at[ni] && map.get(at[ni] - 1);
        // (standing here it is within arm's reach)
        if (o && !seen.has(o)) { seen.add(o); if (!o.reserved && pred(o) && Math.hypot(o.x + 0.5 - b.cx, o.z + 0.5 - b.cz) <= radius) out.push(o); }
        if (closed[ni] === gen || !this.walkable(nx, nz)) continue;
        if (k >= 4 && this.corner(cx + dx, cz) + this.corner(cx, cz + dz) > 2) continue;
        const ng = g[cur] + (road[ni] === 2 ? 1 : fieldAt[ni] ? 3 : 2.1) * (k >= 4 ? 1.4142 : 1);
        if (stamp[ni] !== gen || ng < g[ni]) { g[ni] = ng; stamp[ni] = gen; heap.push(ng, ni); }
      }
    }
    return out;
  }

  // Walk the last few steps straight to a spot (so the villager is drawn exactly
  // there), off the tile grid. True once arrived.
  approach(u, x, z, dt, speed = 1.1) {
    const dx = x - u.ox - u.x, dz = z - u.oz - u.z, d = Math.hypot(dx, dz);
    if (d < 0.02) return true;
    u.dir = Math.atan2(dx, dz);
    u.anim = 'walk';
    const s = Math.min(d, speed * dt);
    u.x += (dx / d) * s; u.z += (dz / d) * s;
    return false;
  }

  woodcutter(u, dt) {
    const b = u.home;
    if (this.homeCycle(u, dt, 2.5)) {
      u.trips++;
      if (u.trips % 3 !== 0) {
        for (const t of this.nearestOf(this.trees, this.treeAt, b, 13, (t) => t.growth >= 1)) {
          u.hidden = false;
          if (this.go(u, t.x, t.z, true)) { t.reserved = true; u.target = t; u.state = 'toTree'; return; }
        }
      }
      // nothing to fell (or it's a planting trip): plant a sapling
      for (let k = 0; k < 10; k++) {
        const x = Math.round(b.cx + (this.rng() - 0.5) * 14), z = Math.round(b.cz + (this.rng() - 0.5) * 14);
        if (!this.isFree(x, z) || this.ground[this.idx(x, z)] !== GROUND.GRASS) continue;
        if (Math.hypot(x + 0.5 - this.centre.x, z + 0.5 - this.centre.z) < (this.scenario === 'town' ? 7 : 5)) continue;
        u.hidden = false;
        if (this.go(u, x, z, true)) { u.target = { x, z }; u.state = 'toPlant'; return; }
      }
      u.hidden = true; u.nav = 'none'; u.state = 'rest'; u.timer = 3;
      return;
    }
    switch (u.state) {
      case 'toTree': {
        if (u.nav === 'failed') { u.target.reserved = false; return this.goHome(u); }
        // step right up to the trunk
        const t = u.target, tx = t.x + 0.5 + t.ox, tz = t.z + 0.5 + t.oz;
        const dx = tx - u.ox - u.x, dz = tz - u.oz - u.z, d = Math.hypot(dx, dz) || 1;
        if (d > 0.5 && !this.approach(u, tx - (dx / d) * 0.46, tz - (dz / d) * 0.46, dt)) break;
        u.dir = Math.atan2(dx, dz);
        u.state = 'chop'; u.timer = 4.1;
        break;
      }
      case 'chop':
        u.anim = 'work';
        u.timer -= dt;
        if (u.timer <= 0) {
          const t = u.target;
          t.fallDir = u.dir;
          t.limb = 0; t.taken = false;
          // where the trimmed log will lie, and where to stand to lift it
          const sx = Math.sin(u.dir), sz = Math.cos(u.dir);
          t.logX = t.x + 0.5 + t.ox + sx * 0.95; t.logZ = t.z + 0.5 + t.oz + sz * 0.95;
          this.trees.delete(t.id);
          this.treeAt[this.idx(t.x, t.z)] = 0;
          this.events.push({ type: 'treeFall', tree: t });
          u.state = 'fell'; u.timer = 1.75;
        }
        break;
      case 'fell': // stand back and watch it come down
        u.anim = 'idle';
        u.timer -= dt;
        if (u.timer <= 0) u.state = 'toLog';
        break;
      case 'toLog': {
        const t = u.target, d = t.fallDir;
        // stand beside the trunk with it on the left, facing along it
        if (!this.approach(u, t.logX - Math.cos(d) * 0.26 - Math.sin(d) * 0.1, t.logZ + Math.sin(d) * 0.26 - Math.cos(d) * 0.1, dt)) break;
        u.dir = d + 0.5;
        u.state = 'limb'; u.timer = 2.0;
        break;
      }
      case 'limb': // lop the branches off
        u.anim = 'work';
        u.timer -= dt;
        u.target.limb = Math.min(1, 1 - u.timer / 2.0);
        if (u.timer <= 0) { u.dir = u.target.fallDir; u.state = 'pickup'; u.timer = 1.0; }
        break;
      case 'pickup':
        u.anim = 'pickup';
        u.timer -= dt;
        if (u.timer <= 0.5 && !u.carry) { u.carry = 'log'; u.target.taken = true; this.sfx('voice', u.x, u.z, { mood: 'heave' }); }
        if (u.timer <= 0) this.goHome(u);
        break;
      case 'toPlant':
        if (u.nav === 'failed') return this.goHome(u);
        u.dir = Math.atan2(u.target.x + 0.5 - u.x, u.target.z + 0.5 - u.z);
        u.state = 'plant'; u.timer = 2;
        break;
      case 'plant':
        u.anim = 'plant';
        u.timer -= dt;
        if (u.timer <= 0) {
          const { x, z } = u.target;
          if (this.isFree(x, z)) this.addTree(x, z, this.rng() < 0.3 ? 'pine' : this.species(x, z, this.rng()), 0.08);
          this.goHome(u);
        }
        break;
    }
  }

  mason(u, dt) {
    const b = u.home;
    if (this.homeCycle(u, dt, 2.5)) {
      for (const r of this.nearestOf(this.rocks, this.rockAt, b, 14, (r) => r.amount > 0)) {
        u.hidden = false;
        if (this.go(u, r.x, r.z, true)) { r.reserved = true; u.target = r; u.state = 'toRock'; return; }
      }
      u.hidden = true; u.nav = 'none'; u.state = 'rest'; u.timer = 4;
      return;
    }
    switch (u.state) {
      case 'toRock':
        if (u.nav === 'failed') { u.target.reserved = false; return this.goHome(u); }
        u.dir = Math.atan2(u.target.x + 0.5 - u.x, u.target.z + 0.5 - u.z);
        u.state = 'mine'; u.timer = 5;
        break;
      case 'mine':
        u.anim = 'work';
        u.timer -= dt;
        if (u.timer <= 0) {
          const r = u.target;
          r.amount--;
          r.reserved = false;
          if (r.amount <= 0) {
            this.rocks.delete(r.id);
            this.rockAt[this.idx(r.x, r.z)] = 0;
            this.groundDirty = true;
          }
          this.events.push({ type: 'rock', rock: r });
          u.carry = 'stone';
          this.goHome(u);
        }
        break;
    }
  }

  farmer(u, dt) {
    const b = u.home;
    const pick = () => {
      const f = b.fields.find((f) => f.stage === 'ripe') || b.fields.find((f) => f.stage === 'soil');
      if (!f) return false;
      u.hidden = false;
      if (!this.go(u, f.x, f.z)) return false;
      u.target = f; u.state = 'toField';
      return true;
    };
    if (this.homeCycle(u, dt, 2)) {
      if (!pick()) { u.hidden = true; u.nav = 'none'; u.state = 'rest'; u.timer = 3; }
      return;
    }
    switch (u.state) {
      case 'toField':
        if (u.nav === 'failed') return this.goHome(u);
        u.state = 'fieldWork'; u.timer = u.target.stage === 'ripe' ? 3 : 3.6;
        break;
      case 'bind':
        u.anim = 'bind';
        u.timer -= dt;
        if (u.timer <= 0.5) u.carry = 'grain';
        if (u.timer <= 0) this.goHome(u);
        break;
      case 'fieldWork': {
        const f = u.target;
        if (f.stage === 'ripe') u.anim = 'work';
        else {
          // pace up and down the plot, broadcasting seed
          const k = clamp(1 - u.timer / 3.6, 0, 0.999), leg = Math.min(2, (k * 3) | 0), along = k * 3 - leg;
          const px = f.x + 0.25 + leg * 0.25, pz = f.z + 0.5 + (leg % 2 ? 0.3 - along * 0.6 : -0.3 + along * 0.6);
          u.x += (px - u.x) * Math.min(1, dt * 3); u.z += (pz - u.z) * Math.min(1, dt * 3);
          u.dir = leg % 2 ? Math.PI : 0;
          u.anim = 'sow';
        }
        u.timer -= dt;
        if (u.timer > 0) break;
        u.x = f.x + 0.5; u.z = f.z + 0.5;
        if (f.stage === 'ripe') {
          // the corn is down: gather it up and bind a sheaf
          f.stage = 'soil'; f.growth = 0;
          u.state = 'bind'; u.timer = 2.2; u.anim = 'bind';
        } else {
          f.stage = 'grow'; f.growth = 0;
          const next = b.fields.find((f) => f.stage === 'soil');
          if (next && this.go(u, next.x, next.z)) { u.target = next; u.state = 'toField'; }
          else this.goHome(u);
        }
        break;
      }
    }
  }

  // Works inside the workshop for good once arrived.
  // Where a workshop's outdoor bench stands: by the front wall, beside the door.
  stationOf(b) {
    if (b.station !== undefined || b.state !== 'done') return b.station || null;
    const def = STATIONS[b.type];
    b.station = null;
    if (!def) return null;
    let best = null, bs = Infinity;
    for (let x = b.x - 1; x <= b.x + b.w; x++) {
      if (x === b.ex || !this.walkable(x, b.ez) || this.fieldAt[this.idx(x, b.ez)]) continue;
      if (this.buildings.some((o) => o !== b && ((o.ex === x && o.ez === b.ez) || (o.station && o.station.tx === x && o.station.tz === b.ez)))) continue;
      const s = Math.abs(x - b.ex) + (x < b.x || x >= b.x + b.w ? 3 : 0) + (this.road[this.idx(x, b.ez)] ? 1.5 : 0);
      if (s < bs) { bs = s; best = x; }
    }
    if (best === null) return null;
    const z = b.ez + 0.2;
    return (b.station = { ...def, tx: best, tz: b.ez, x: best + 0.5, z, stand: z + def.off * (2 / 3.5) });
  }

  insider(u, dt) {
    const b = u.home, st = this.stationOf(b), chore = st ? { anim: st.anim, time: 15 } : CHORES[u.kind];
    if (!chore) return void this.homeCycle(u, dt, 1e9);
    if (st) {
      // a spell at the bench outside, then back in to the fire or the stores
      if (this.homeCycle(u, dt, 5 + this.rng() * 6)) {
        u.hidden = false;
        if (this.go(u, st.tx, st.tz)) { u.state = 'toBench'; this.sfx('door', b.ex + 0.5, b.ez + 0.5); }
        else { u.hidden = true; u.nav = 'none'; u.state = 'rest'; u.timer = 6; }
        return;
      }
      if (u.state === 'toBench') {
        if (u.nav === 'failed') return this.goHome(u);
        if (!this.approach(u, st.x - u.ox, st.stand - u.oz, dt, 0.9)) return;
        u.dir = Math.PI;
        u.state = 'chore'; u.timer = chore.time * (0.8 + this.rng() * 0.6);
      } else if (u.state === 'chore') {
        u.dir = Math.PI;
        u.anim = this.outTotal(b) >= FULL ? 'idle' : chore.anim; // nothing to do while the finished goods pile up
        u.timer -= dt;
        if (u.timer <= 0) this.goHome(u);
      }
      return;
    }
    if (this.homeCycle(u, dt, 10 + this.rng() * 10)) {
      // out of the door to a spot along the front of the yard
      const spots = [];
      for (let x = b.x - 1; x <= b.x + b.w; x++) if (x !== b.ex && this.walkable(x, b.ez) && !this.fieldAt[this.idx(x, b.ez)]) spots.push(x);
      const x = spots[(this.rng() * spots.length) | 0];
      u.hidden = false;
      if (x !== undefined && this.go(u, x, b.ez)) { u.state = 'toChore'; u.target = { x, z: b.ez }; this.sfx('door', b.ex + 0.5, b.ez + 0.5); }
      else { u.hidden = true; u.nav = 'none'; u.state = 'rest'; u.timer = 6; }
      return;
    }
    switch (u.state) {
      case 'toChore':
        if (u.nav === 'failed') return this.goHome(u);
        // right up to the fence, vines or doorway
        if (!this.approach(u, u.target.x + 0.5 - u.ox, b.ez + (chore.back ? 0.5 : 0.14) - u.oz, dt, 0.9)) break;
        u.dir = chore.back ? 0 : Math.PI;
        u.state = 'chore'; u.timer = chore.time * (0.8 + this.rng() * 0.5);
        break;
      case 'chore':
        u.anim = chore.anim;
        u.timer -= dt;
        if (u.timer <= 0) this.goHome(u);
        break;
    }
  }

  // Walks to the nearest shore, fishes a while, and brings the catch home.
  fisher(u, dt) {
    const b = u.home;
    if (this.homeCycle(u, dt, 2.5)) {
      let best = null, bd = Infinity;
      for (let z = Math.max(1, b.z - 11); z < Math.min(N - 1, b.z + 12); z++)
        for (let x = Math.max(1, b.x - 11); x < Math.min(N - 1, b.x + 12); x++) {
          if (!this.walkable(x, z)) continue;
          let wx = 0, wz = 0;
          for (const [dx, dz] of DIRS) if (this.ground[this.idx(x + dx, z + dz)] === GROUND.WATER) { wx += dx; wz += dz; }
          if (!wx && !wz) continue;
          const d = Math.abs(x - b.ex) + Math.abs(z - b.ez);
          if (d < bd) { bd = d; best = { x, z, dir: Math.atan2(wx, wz) }; }
        }
      if (best) {
        u.hidden = false;
        if (this.go(u, best.x, best.z)) { u.target = best; u.state = 'toShore'; return; }
      }
      u.hidden = true; u.nav = 'none'; u.state = 'rest'; u.timer = 5;
      return;
    }
    switch (u.state) {
      case 'toShore':
        if (u.nav === 'failed') return this.goHome(u);
        u.dir = u.target.dir;
        u.state = 'fish'; u.timer = 7;
        this.sfx('splash', u.x + Math.sin(u.dir) * 1.2, u.z + Math.cos(u.dir) * 1.2, { gain: 0.6 });
        break;
      case 'fish':
        u.anim = 'fish';
        u.timer -= dt;
        if (u.timer <= 0) { u.carry = 'fish'; this.sfx('reel', u.x, u.z); this.sfx('splash', u.x + Math.sin(u.dir), u.z + Math.cos(u.dir), { delay: 0.3 }); this.goHome(u); }
        break;
    }
  }

  // --------------------------------------------------------------- tick ----

  update(dt) {
    this.time += dt;
    this.side = 0; // (the villagers' own steps, whatever the battle left it at)
    if (this.live) this.clock += dt;
    if (this.seen && (this.lookT -= dt) <= 0) { this.lookT = 0.25; this.look(); }
    if (this.battle) {
      this.battle.update(dt);
      if (this.scenario === 'battle') return; // the sandbox is nothing but the fight
    }
    if (this._def?.tick && this.live && !this.lost) this._def.tick(this, dt);
    if (this.rules?.deadline && this.clock > this.rules.deadline && !this.won) this.lose('time');
    // goods owed one after another, each by its own time: handed over as soon as there are enough (see level VII)
    const due = this.rules?.dues?.[this.shipped || 0];
    if (due && this.live && !this.lost) {
      if (this.stock[due.res] - this.stockRes[due.res] >= due.n) {
        this.stock[due.res] -= due.n;
        this.shipped = (this.shipped || 0) + 1;
        const next = this.rules.dues[this.shipped];
        this.note(`${due.n} ${RES_NAMES[due.res].toLowerCase()} loaded aboard${next ? `. Next: ${next.n} ${RES_NAMES[next.res].toLowerCase()}` : ''}`, this.store?.cx, this.store?.cz, 'good');
        this.events.push({ type: 'shipped', res: due.res });
      } else if (this.clock > due.by && !this.won) this.lose('time');
    }
    this.dispatchT -= dt;
    if (this.dispatchT <= 0) { this.dispatchT = 0.4; this.dispatch(); }
    // word when a ring of our walls closes, or is broken open again (so that nobody need guess whether it has)
    if (this._ringRev !== this.fortRev && this.buildings.some((b) => b.def.ring && !b.team)) {
      const first = this._ringRev === undefined, n = this.walledIn(0).count, was = this.ringed || 0;
      this._ringRev = this.fortRev; this.ringed = n;
      if (!first && this.live && !this.lost) {
        const last = [...this.buildings].reverse().find((b) => b.def.ring && !b.team) || this.store;
        if (n && !was) this.note('The ring of walls is closed: what stands inside it is walled in', last?.cx, last?.cz, 'good');
        else if (!n && was) this.note('The ring of walls is open', this.store?.cx, this.store?.cz, 'warn');
      }
    }

    for (const t of this.trees.values()) if (t.growth < 1) t.growth = Math.min(1, t.growth + dt / 150);
    for (const f of this.fields.values()) {
      if (f.stage !== 'grow') continue;
      f.growth += dt / 55;
      if (f.growth >= 1) { f.growth = 1; f.stage = 'ripe'; }
    }

    for (const b of this.buildings) {
      // what the enemy has broken is mended again once they have been gone a while
      if (b.hp !== undefined && b.hp < this.maxHp(b) && this.time - (b.hitT || 0) > 12) b.hp = Math.min(this.maxHp(b), b.hp + dt * 3);
      if (b.state !== 'done') continue;
      const d = b.def;
      if (d.ring) continue;
      if (d.nest) {
        if (!b.team) tendDragon(this, b, dt);
        continue;
      }
      if (d.ships) { if (this.battle) tendShipyard(this, b, dt); continue; }
      if (d.quay) continue;
      if (d.engines) {
        // the siege workshop: the engine in hand is finished and rolled out
        b.active = !!b.making && b.staffed && !Object.keys(this.engineLacks(b)).length;
        if (b.active && (b.work += dt) >= ENGINES[b.making].time) {
          b.work = 0;
          for (const [r, n] of Object.entries(ENGINES[b.making].cost)) b.inp[r] -= n;
          this.battle.enlist(b.making, b);
          this.engines = (this.engines || 0) + 1;
          this.note(`A ${ENGINES[b.making].name.toLowerCase()} is ready at the siege workshop`, b.cx, b.cz + 2, 'good');
          b.making = null;
        }
        continue;
      }
      if (d.tax && !b.team) {
        // the palace's dues: a coin every so often, twice as often behind closed walls
        b.walled = this.enclosed(b);
        b.work += dt * (b.walled ? 2 : 1);
        b.active = true;
        if (b.work >= d.tax) { b.work = 0; this.stock.gold++; this.made.gold = (this.made.gold || 0) + 1; this.taxed = (this.taxed || 0) + 1; this.sfx('coin', b.cx, b.cz, { gain: 0.6 }); }
        continue;
      }
      if (d.in) {
        if (b.staffed && d.in.every((r) => b.inp[r] > 0) && this.outTotal(b) < FULL) {
          b.active = true;
          b.work += dt;
          if (b.work >= (d.work || 7)) {
            b.work = 0;
            for (const r of d.in) b.inp[r]--;
            // each of its products in turn; but what has been asked for first, and those in turn
            let res = d.out;
            if (d.outs) {
              const asked = d.outs.some((r) => b.orders?.[r] > 0);
              do res = d.outs[b.cycle++ % d.outs.length]; while (asked && !(b.orders[res] > 0));
            }
            if (b.orders?.[res] > 0) b.orders[res]--;
            b.out[res] += d.outN || 1;
            this.made[res] = (this.made[res] || 0) + (d.outN || 1);
            if (d.also) b.out[d.also]++;
          }
        } else b.active = false;
      } else if (b.type === 'inn') {
        b.active = b.staffed; // meals are served as hungry villagers come in: see mealtime()
      } else b.active = b.staffed && !!b.worker && b.worker.hidden;
    }

    // the sergeant calls a drill every so often
    this.drillT = (this.drillT ?? 8) - dt;
    if (this.drillT <= 0) {
      this.drillT = 40 + this.rng() * 25;
      let any = null;
      for (const u of this.units) if (u.post && SOLDIERS[u.kind]) { u.drillCall = true; any = u; }
      if (any) { this.sfx('drum', any.post.x, any.post.z); this.sfx('voice', any.post.x, any.post.z, { mood: 'hup', delay: 0.5, deep: true }); }
    }

    for (const u of this.units) {
      if (u.squad) continue; // soldiers under command are the battle's to move
      if (u.kind !== 'innkeeper' && !u.isle && !u.home?.isle) u.food = Math.max(0, u.food - dt / HUNGER); // (the innkeeper eats on the job; islanders feed themselves)
      if (u.nav === 'moving') {
        this.moveAlong(u, dt);
        if (u.nav === 'moving') continue;
      }
      if (u.meal) { this.mealtime(u, dt); continue; }
      if (u.food < 0.3 && this.time >= (u.mealRetry || 0) && this.freeToEat(u) && this.goEat(u)) continue;
      this[BRAIN[u.kind] || u.kind](u, dt);
    }
  }
}
