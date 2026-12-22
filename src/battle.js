// The battle sandbox: two armies of squads on an open field.
//
// The rules follow the classic settlement-game model of combat: soldiers fight
// in squads that hold a formation of ranks and files; a squad is ordered as a
// whole (go there and face that way, attack that squad, storm, halt); every
// soldier has a few hit points, an attack and a defence value; blows from the
// flank and the rear land far more easily than from the front; pole weapons
// are weak in the line but deadly to horsemen; archers and crossbowmen shoot
// over the heads of the ranks in front but are helpless once reached; and
// riders are fast and hit hardest when they charge home.
//
// It runs without the renderer (see tools/battle-sim.mjs), so the numbers can
// be tuned by playing it thousands of times.

import { DRAGON, flightHeight, flyDragon, raidDragon, roostDragon } from './dragons.js';
import { HULLS, WRECK, offHull } from './hulls.js';
import { ballFalls, battery, captain, climb, crew, fendOff, fitOut, founder, guardShip, mend, refit, sailShip, struck } from './ships.js';
import { offshore } from './sea.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

// hp: blows it takes to fell them.  att / def: see `strike()`.  vsHorse: added to att against riders.
// reach: how far the weapon reaches (tiles).  period: seconds per blow or shot; at: where in that cycle it lands.
export const STATS = {
  militia: { name: 'Militia', hp: 2, att: 35, def: 1, speed: 1.3, period: 1.2, at: 0.68 },
  axeman: { name: 'Axe Fighter', hp: 3, att: 38, def: 2, shield: 1, speed: 1.25, period: 1.2, at: 0.68 },
  swordsman: { name: 'Swordsman', hp: 4, att: 55, def: 3, shield: 1, speed: 1.15, period: 1.2, at: 0.68 },
  spearman: { name: 'Spearman', hp: 3, att: 25, vsHorse: 70, def: 2, reach: 1.05, speed: 1.25, period: 1.43, at: 0.63 },
  pikeman: { name: 'Pikeman', hp: 4, att: 35, vsHorse: 60, def: 3, reach: 1.2, speed: 1.15, period: 1.43, at: 0.63 },
  bowman: { name: 'Bowman', hp: 2, att: 14, def: 1, speed: 1.3, period: 1.2, at: 0.68, ranged: { range: 9.5, min: 1.6, period: 2.5, at: 0.66, power: 44, speed: 13, kind: 'arrow' } },
  crossbowman: { name: 'Crossbowman', hp: 3, att: 16, def: 2, speed: 1.15, period: 1.2, at: 0.68, ranged: { range: 11, min: 1.8, period: 4.0, at: 0.5, power: 78, speed: 17, kind: 'bolt' } },
  scout: { name: 'Scout', hp: 4, att: 38, def: 2, shield: 1, mounted: 1, speed: 2.35, period: 1.2, at: 0.68 },
  knight: { name: 'Knight', hp: 5, att: 55, def: 3, shield: 1, mounted: 1, speed: 2.15, period: 1.2, at: 0.68 },
  // Siege engines (`engine`): slow, and no use against soldiers, who must be kept off them. They are for walls.
  // The catapult throws from beyond the reach of any tower's archers; the ram has to be brought up to the gate.
  // (`batter`: the attack a ram's blow is worth against a building; a catapult's stone is its `ranged.power`;
  // `proof`: how much of an arrow's force gets through its timbers and wet hides)
  catapult: { name: 'Catapult', hp: 7, att: 0, def: 3, engine: 1, proof: 0.25, speed: 0.62, period: 3, at: 0.5,
    ranged: { range: 19, min: 4.5, period: 7.5, at: 0.55, power: 1150, speed: 8.5, kind: 'stone', siege: true } },
  ram: { name: 'Battering Ram', hp: 12, att: 0, def: 3, engine: 1, proof: 0.25, speed: 0.72, period: 2.4, at: 0.62, reach: 1.0, batter: 560 },
  dragon: DRAGON,
  ...HULLS,
};
// (a ship's guns cannot be pointed at the sky, and there is no getting at a ship with a sword)
export const canAttack = (kind, foe) => {
  const st = STATS[kind], fs = STATS[foe];
  if (st.naval) return !!st.guns && !fs.flying;
  return (!fs.flying && !fs.naval) || (!!st.ranged && !st.engine);
};
export const ENGINES = { catapult: { name: 'Catapult', cost: { plank: 12, iron: 2 }, time: 75 }, ram: { name: 'Battering Ram', cost: { plank: 10, iron: 2 }, time: 60 } };
export const TEAMS = [
  { name: 'Blue', color: '#2c5fd0', dark: '#1d3f8c', trim: '#f2d24a' },
  { name: 'Red', color: '#cc342c', dark: '#8a211c', trim: '#f4efe2' },
];
const ARMOUR = 76; // how much attack it takes to be sure of beating one point of defence
const CHARGE = 1.45; // how much faster a storm attack moves
const FOOT_SPACE = 0.74, HORSE_SPACE = 1.2, ENGINE_SPACE = 2.0;
const BODY = { foot: 0.32, horse: 0.5, engine: 0.66 };
const spaceOf = (st) => (st.engine ? ENGINE_SPACE : st.mounted ? HORSE_SPACE : FOOT_SPACE), bodyOf = (st) => (st.engine ? BODY.engine : st.mounted ? BODY.horse : BODY.foot); // how much room a soldier takes (radius, tiles)
// A watchtower's archers: how far they see to shoot, how often, and how hard (an arrow as from a bow, a little surer for the height).
export const TOWER = { range: 9, period: 1.35, power: 52, speed: 14 };
const BATTER = 50; // attack it takes to do a building one point of harm
// The fallen: how long one lies where he fell before he sinks away (seconds), and when he is gone altogether.
// (Short, so that a glance at a fight tells who is still in it.)
export const FALLEN = { lie: 1.3, gone: 2.6 };
const REST = [12, 24]; // seconds of quiet in which a soldier standing easy gets over one wound: ours, the enemy's

// [kind, men, files, place along the line, place behind it]
const ARMY = [
  ['pikeman', 8, 4, -9.6, 0], ['swordsman', 8, 4, -4.8, 0], ['axeman', 8, 4, 0, 0], ['militia', 8, 4, 4.8, 0], ['spearman', 8, 4, 9.6, 0],
  ['bowman', 8, 4, -3.2, -3.4], ['crossbowman', 6, 3, 3.2, -3.4],
  ['scout', 5, 5, -16.5, -0.6], ['knight', 5, 5, 16.5, -0.6],
];

export class Battle {
  constructor(world, opts = {}) {
    this.w = world;
    this.rng = opts.rng || world.rng;
    this.squads = [];
    this.shots = [];
    this.fx = []; // things for the view to show: { type, x, z, ... }
    this.time = 0;
    this.over = null;
    this.ai = opts.ai || [false, true];
    this.aiDelay = opts.aiDelay ?? 14; // the enemy stands its ground this long unless provoked
    this.alarm = [false, false];
    this.losses = [0, 0];
    this.bounds = opts.bounds || { x0: 7.5, x1: 56.5, z0: 9.5, z1: 54.5 };
    this.margin = opts.skirmish ? 2 : 0; // tiles round the edge of the map that no soldier's way may use: they cannot stand out there
    this.nextSquad = 1;
    // In a level of the game the fighting is one part of a working village: there are woods, water and houses to go
    // round (`paths`), soldiers join as the barracks turns them out (`enlist`), the enemy keeps to its camp
    // (`camp`: { x, z, leash, alarm }), and nothing is "over" while the village stands: the level decides that.
    this.skirmish = !!opts.skirmish;
    this.paths = this.skirmish;
    this.camp = opts.camp || null; // (the first of them: the second level has only the one)
    this.camps = this.camp ? [this.camp] : []; // every camp the enemy holds: { x, z, leash, alarm, name, n0 }
    this.waves = []; // the war bands sent against the village so far: { id, n, at }
    this.foes0 = 0; // how many of the enemy there have been, all told
    this.cleared = 0; // when the last of them (so far) fell
    this.quiet = false; // none of the enemy left standing just now
    this.cheer = 0;
    this.deploy(opts.army || [ARMY, ARMY]);
    this.live = this.w.units.filter((u) => u.squad);
  }

  // What a saved game keeps of this (the soldiers themselves are kept with the rest of the world's people).
  keep() {
    const { squads, shots, time, over, alarm, losses, nextSquad, camp, camps, waves, foes0, cleared, quiet, ai, aiDelay, bounds } = this;
    return { squads, shots, time, over, alarm, losses, nextSquad, camp, camps, waves, foes0, cleared, quiet, ai, aiDelay, bounds };
  }
  restore(kept) {
    Object.assign(this, kept);
    if (!kept.camps) { this.camps = this.camp ? [this.camp] : []; this.waves = []; this.quiet = !!this.cleared; } // (a game saved before there could be more than one camp)
    this.fx = []; this.cheer = 0;
    this.live = this.w.units.filter((u) => u.squad && !u.dead);
  }

  // ------------------------------------------------------------- set-up ----

  deploy(armies) {
    const cz = 32, gap = 9.5;
    armies.forEach((army, team) => {
      const dir = team === 0 ? Math.PI : 0; // blue in the south facing north, red facing them
      const fx = Math.sin(dir), fz = Math.cos(dir), rx = Math.cos(dir), rz = -Math.sin(dir);
      for (const [kind, n, cols, along, back] of army) {
        const x = 32 + rx * along + fx * back, z = cz - fz * gap + rz * along + fz * back;
        this.addSquad(team, kind, n, x, z, dir, cols);
      }
    });
  }

  addSquad(team, kind, n, x, z, dir, cols) {
    const st = STATS[kind];
    const s = {
      id: this.nextSquad++, team, kind, units: [], x, z, dir, cols, order: 'hold', target: null, dest: null,
      melee: false, think: this.rng() * 1.2, cx: x, cz: z, size: n,
    };
    for (let i = 0; i < n; i++) {
      const p = this.slot(s, i, n);
      this.addUnit(s, p.x, p.z);
    }
    this.squads.push(s);
    return s;
  }

  // One more soldier for a squad, standing at (x, z).
  addUnit(s, x, z) {
    const st = STATS[s.kind];
    const u = this.w.spawn(s.kind, x, z);
    Object.assign(u, {
      ox: 0, oz: 0, dir: s.dir, team: s.team, squad: s, hp: st.hp, maxHp: st.hp, atk: 0, foe: null, mode: null, hurt: 0, block: 0,
      dead: false, deadT: 0, think: this.rng() * 0.3, attackers: 0, charge: false, pace: 0, food: 1,
    });
    if (st.flying) Object.assign(u, { flyY: flightHeight(this.w, u), bank: 0, cool: 0 });
    if (st.naval) Object.assign(u, fitOut(this.w, u));
    s.units.push(u);
    return u;
  }

  // A recruit steps out of the barracks `b` and falls in: with a squad of the same arm that is standing by on the
  // drill ground, if there is one with room, or else as the first of a new squad drawn up in front of the door.
  enlist(kind, b, team = 0) {
    const door = { x: b.ex + 0.5, z: b.ez + 0.5 };
    let s = this.squads.find((o) => o.team === team && o.kind === kind && o.order === 'hold' && o.units.length && o.units.length < (STATS[kind].engine ? 2 : 12) &&
      Math.hypot(o.cx - door.x, o.cz - (door.z + 3)) < 13);
    if (!s) {
      // the nearest open ground to the front of the barracks with room to draw up three ranks, clear of the squads already standing there
      const w = this.w, open = (x, z) => { for (let dz = -2; dz <= 0; dz++) for (let dx = -1; dx <= 1; dx++) if (!w.walkable(x + dx, z + dz) || w.road[w.idx(x + dx, z + dz)]) return false; return true; };
      let at = null, bd = Infinity;
      for (let dz = 1; dz <= 12; dz++)
        for (let dx = -10; dx <= 10; dx++) {
          const x = b.ex + dx, z = b.ez + dz, d = Math.hypot(dx, dz - 3) + Math.abs(dx) * 0.2;
          if (d >= bd || !open(x, z)) continue;
          if (this.squads.some((o) => o.team === team && o.units.length && Math.abs(o.x - (x + 0.5)) < 3.4 && Math.abs(o.z - (z + 0.5)) < 2.8)) continue;
          bd = d; at = { x: x + 0.5, z: z + 0.5 };
        }
      at ||= { x: door.x, z: door.z + 2.6 };
      s = this.addSquad(team, kind, 0, at.x, at.z, 0, STATS[kind].engine ? 2 : 4);
    }
    const u = this.addUnit(s, door.x, door.z);
    s.size = Math.max(s.size, s.units.length);
    return u;
  }

  // The enemy's camp: a squad posted there holds its place until someone comes within reach of the camp.
  post(team, kind, n, x, z, dir, cols, camp = this.camp) {
    const s = this.addSquad(team, kind, n, x, z, dir, cols);
    s.home = { x, z, dir };
    s.camp = camp;
    camp.n0 = (camp.n0 || 0) + n;
    this.foes0 += n;
    return s;
  }
  // One more camp for the enemy to hold.
  addCamp(camp) {
    this.camps.push(camp);
    this.camp ||= camp;
    return camp;
  }
  campOf(s) { return s.camp || this.camp; }
  nearCamp(o, c = this.camp) {
    return Math.hypot(o.cx - c.x, o.cz - c.z) < c.leash + (c.alarm > this.time ? 5 : 0);
  }
  // How many of a camp's own are still standing.
  campLeft(c) { let n = 0; for (const s of this.squads) if (s.home && this.campOf(s) === c) n += s.units.length; return n; }

  // A war band sent against the village: so many of each kind ([kind, men, files]) drawn up abreast at `from`,
  // who make for `to`, fight whoever stands in their way, and put what they reach to the torch (see thinkRaid).
  // (`wave`: a band coming another way as part of a raid already begun)
  raid(list, from, to, wave = null) {
    if (!wave) { wave = { id: this.waves.length, n: 0, at: this.time }; this.waves.push(wave); }
    const dir = Math.atan2(to.x - from.x, to.z - from.z), rx = Math.cos(dir), rz = -Math.sin(dir);
    list.forEach(([kind, n, cols = 4], i) => {
      const off = (i - (list.length - 1) / 2) * 4.4;
      const p = STATS[kind].flying ? this.clampPoint(from.x + rx * off, from.z + rz * off) : this.openNear(from.x + rx * off, from.z + rz * off);
      const s = this.addSquad(1, kind, n, p.x, p.z, dir, Math.min(cols, n));
      // (nobody falls in on the far side of a thicket from the rest of the squad, to be left behind there)
      if (!STATS[kind].flying) for (const u of s.units) if (!this.clear(p.x, p.z, u.x, u.z)) { u.x = p.x + (this.rng() - 0.5) * 0.4; u.z = p.z + (this.rng() - 0.5) * 0.4; }
      s.raid = { x: to.x, z: to.z };
      s.wave = wave.id;
      wave.n += n;
      this.foes0 += n;
    });
    this.live = this.w.units.filter((u) => u.squad && !u.dead);
    return wave;
  }
  waveLeft(id) { let n = 0; for (const s of this.squads) if (s.wave === id) n += s.units.length + crew(s.units[0]); return n; }
  wavesBeaten() { let n = 0; for (const w of this.waves) if (!this.waveLeft(w.id)) n++; return n; }

  // The nearest ground to a point that can be stood on.
  openNear(x, z, r = 6) {
    const w = this.w;
    let best = null, bd = Infinity;
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const tx = Math.floor(x) + dx, tz = Math.floor(z) + dz, d = Math.hypot(tx + 0.5 - x, tz + 0.5 - z);
        if (d < bd && w.walkable(tx, tz)) { bd = d; best = { x: tx + 0.5, z: tz + 0.5 }; }
      }
    return best || { x, z };
  }

  // ------------------------------------------------------- finding a way ----

  // Is the straight line between two points open ground?
  // (with a shoulder's width to spare on either side, so that nobody tries to squeeze past the corner of a house)
  clear(x0, z0, x1, z1) {
    const w = this.w, d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.22);
    const px = d ? (-(z1 - z0) / d) * 0.24 : 0, pz = d ? ((x1 - x0) / d) * 0.24 : 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (!w.walkable(Math.floor(x), Math.floor(z))) return false;
      if (i < n && (!w.walkable(Math.floor(x + px), Math.floor(z + pz)) || !w.walkable(Math.floor(x - px), Math.floor(z - pz)))) return false;
    }
    return true;
  }

  // The tiles to walk from one point to another (the last one may stop beside a place that cannot be stood on).
  pathTo(x0, z0, x1, z1) {
    const w = this.w, tx = Math.floor(x1), tz = Math.floor(z1);
    return w.findPath(Math.floor(x0), Math.floor(z0), tx, tz, !w.walkable(tx, tz), this.margin) || [];
  }

  // Where a squad should make for next on its way to (tx, tz): straight there over open ground, round by the
  // paths when there is a wood, a house or the river in between.
  waypoint(s, tx, tz, dt) {
    if (this.clear(s.x, s.z, tx, tz)) { s.route = null; return { x: tx, z: tz }; }
    let r = s.route;
    if (!r || Math.hypot(r.tx - tx, r.tz - tz) > 2 || (r.age += dt) > 3) r = s.route = { tx, tz, age: 0, path: this.pathTo(s.x, s.z, tx, tz) };
    const p = r.path;
    while (p.length && Math.hypot(p[0].x - s.x, p[0].z - s.z) < 0.6) p.shift();
    // cut the corners: the farthest step that can be seen from here
    let k = 0;
    while (k + 1 < p.length && k < 10 && this.clear(s.x, s.z, p[k + 1].x, p[k + 1].z)) k++;
    if (k) p.splice(0, k);
    return p.length ? p[0] : { x: tx, z: tz };
  }

  // A soldier making for a spot: straight there, or round by the paths if something stands between.
  goTo(u, x, z, speed, dt, maxDist) {
    const d = Math.hypot(x - u.x, z - u.z);
    if (!this.paths || d < 1.2 || this.clear(u.x, u.z, x, z)) { u.way = null; return this.step(u, x, z, speed, dt, maxDist); }
    if (!u.way || (u.wayT -= dt) <= 0 || Math.hypot(u.wayX - x, u.wayZ - z) > 2.5) {
      u.way = this.pathTo(u.x, u.z, x, z); u.wayT = 2 + (u.id % 7) * 0.1; u.wayX = x; u.wayZ = z;
    }
    const p = u.way;
    while (p.length && Math.hypot(p[0].x - u.x, p[0].z - u.z) < 0.35) p.shift();
    let k = 0;
    while (k + 1 < p.length && k < 6 && this.clear(u.x, u.z, p[k + 1].x, p[k + 1].z)) k++;
    if (k) p.splice(0, k);
    if (!p.length) return this.step(u, x, z, speed, dt, maxDist);
    this.step(u, p[0].x, p[0].z, speed, dt, 99);
  }

  // Where the i-th soldier of a squad stands: ranks of `cols` behind the front centre.
  slot(s, i, n = s.units.length) {
    const sp = spaceOf(STATS[s.kind]);
    const row = (i / s.cols) | 0, inRow = Math.min(s.cols, n - row * s.cols), col = i - row * s.cols;
    const lx = (col - (inRow - 1) / 2) * sp, lz = -row * sp;
    const sn = Math.sin(s.dir), cs = Math.cos(s.dir);
    return { x: s.x + cs * lx + sn * lz, z: s.z - sn * lx + cs * lz };
  }

  // ------------------------------------------------------------- orders ----

  clampPoint(x, z) {
    const b = this.bounds;
    return { x: clamp(x, b.x0, b.x1), z: clamp(z, b.z0, b.z1) };
  }

  // Where a squad sent to (x, z) would really end up: on the field, and not in the river or a house (the nearest
  // open ground to it instead).
  destFor(x, z, flying = false) {
    const p = this.clampPoint(x, z);
    if (!flying && this.paths && !this.w.walkable(Math.floor(p.x), Math.floor(p.z))) {
      const best = this.openNear(p.x, p.z, 5);
      p.x = best.x; p.z = best.z;
    }
    return p;
  }

  move(s, x, z, dir) {
    const st = STATS[s.kind], p = st.naval ? offshore(this.w, x, z, st.clear, s.units[0], Infinity, this.bounds) : this.destFor(x, z, st.flying);
    if (!p || s.order === 'launch') return;
    const d = Math.hypot(p.x - s.cx, p.z - s.cz);
    s.dest = { x: p.x, z: p.z, dir: dir ?? (d > 0.5 ? Math.atan2(p.x - s.cx, p.z - s.cz) : s.dir) };
    s.order = 'move'; s.target = null; s.melee = false; s.prey = null;
    // step off from where the men actually are, not from where the line was drawn up
    s.x = s.cx; s.z = s.cz;
  }

  attack(s, target, storm = false) {
    if (!target || target.team === s.team || !target.units.length || !canAttack(s.kind, target.kind) || s.order === 'launch') return;
    s.order = storm ? 'charge' : 'attack'; s.target = target; s.dest = null; s.prey = null; s.resume = null;
    s.x = s.cx; s.z = s.cz;
  }

  // Go at a building of the other side's (or a piece of their wall) until it is down.
  raze(s, b) {
    if (!b || b.state === 'gone' || (b.team || 0) === s.team || (STATS[s.kind].naval && !STATS[s.kind].guns) || s.order === 'launch') return;
    s.order = 'raze'; s.prey = b; s.target = null; s.dest = null; s.melee = false; s.resume = null; s.byT = 0;
    s.x = s.cx; s.z = s.cz;
  }

  // Where a squad draws up to go at a building: the nearest ground beside it that they can get to (its door may
  // be on the far side of a wall).
  standBy(s, b, dt = 0) {
    if (s.by && s.byFor === b && (s.byT -= dt) > 0) return s.by;
    const w = this.w, was = w.side, list = [];
    w.side = s.team;
    for (let z = b.z - 1; z <= b.z + b.h; z++)
      for (let x = b.x - 1; x <= b.x + b.w; x++) {
        if ((x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.h) || !w.walkable(x, z)) continue;
        list.push([Math.hypot(x + 0.5 - s.cx, z + 0.5 - s.cz), x, z]);
      }
    list.sort((p, q) => p[0] - q[0]);
    // (the nearest side that can be walked to: if the three nearest cannot, it is shut in, and no more are tried.
    // Archers and catapults need only come within reach: the nearest side will do for them.)
    let best = null;
    const far = !!STATS[s.kind].ranged, sx = Math.floor(s.cx), sz = Math.floor(s.cz), stuck = !w.walkable(sx, sz);
    for (const [d, x, z] of list.slice(0, far ? 1 : 3)) if (far || stuck || d < 1.5 || w.findPath(sx, sz, x, z, false, this.margin)) { best = { x: x + 0.5, z: z + 0.5, ok: true }; break; }
    w.side = was;
    s.by = best || { x: b.ex + 0.5, z: b.ez + 0.5, ok: false }; s.byFor = b; s.byT = 4;
    return s.by;
  }

  // How many tiles a squad would have to walk to get at another (Infinity if there is no way).
  stepsTo(s, o) {
    const w = this.w, was = w.side;
    w.side = s.team;
    const p = w.findPath(Math.floor(s.cx), Math.floor(s.cz), Math.floor(o.cx), Math.floor(o.cz), true, this.margin);
    w.side = was;
    return p ? p.length : Infinity;
  }
  // Can a squad walk to a place (or right up beside it)?
  // (`as`: reckoned as that side would walk it; the squad's own unless it says)
  canReach(s, x, z, as = s.team) {
    const w = this.w, sx = Math.floor(s.cx), sz = Math.floor(s.cz), tx = Math.floor(x), tz = Math.floor(z), was = w.side;
    w.side = as;
    try {
      if (!w.walkable(sx, sz)) return true; // (shoved on to bad ground for a moment: no telling)
      return !!w.findPath(sx, sz, tx, tz, !w.walkable(tx, tz), this.margin) || !!w.findPath(sx, sz, tx, tz, true, this.margin);
    } finally { w.side = was; }
  }
  // What of the other side's stands between a squad and a place it cannot walk to: the first thing in the way
  // along the way through that is quickest to break (a gate before a wall, a wall before a tower).
  inTheWay(s, x, z) {
    const w = this.w, was = w.side;
    w.side = s.team;
    try {
      const p = w.findPath(Math.floor(s.cx), Math.floor(s.cz), Math.floor(x), Math.floor(z), true, this.margin, true);
      if (!p) return null;
      for (const t of p) { const b = w.buildingAt(Math.floor(t.x), Math.floor(t.z)); if (b && (b.team || 0) !== s.team && !w.walkable(Math.floor(t.x), Math.floor(t.z))) return b; }
      const b = w.buildingAt(Math.floor(x), Math.floor(z));
      return b && (b.team || 0) !== s.team ? b : null;
    } finally { w.side = was; }
  }
  // A squad sent against an enemy it cannot get at (he is behind a wall) goes at the wall instead, and takes up the
  // chase again when it is through. Looked into every couple of seconds while they are on such an errand; archers
  // are left to shoot from where they can get to. True if they have turned to breaking in.
  breakIn(s, dt) {
    if (STATS[s.kind].ranged || STATS[s.kind].engine || !this.paths || !this.walled()) return false;
    if ((s.wayT = (s.wayT ?? this.rng() * 2) - dt) > 0) return false;
    s.wayT = 2 + this.rng();
    const t = s.target;
    if (!t || !t.units.length || this.canReach(s, t.cx, t.cz)) return false;
    const b = this.inTheWay(s, t.cx, t.cz);
    if (!b) return false;
    // (an army the game commands that has engines with it lets them make the breach: the soldiers stand off, out
    // of the towers' reach, until there is a way in or no engine left. A raiding band does not wait.)
    if (this.ai[s.team] && !s.raid && !s.home && this.squads.some((o) => o.team === s.team && STATS[o.kind].engine && o.units.length && !o.spent)) { this.standOff(s, b); return true; }
    const resume = { order: s.order, target: t };
    this.raze(s, b);
    s.resume = resume;
    return true;
  }
  // Out of bowshot of the wall they are waiting to see broken: back from it, the way they came.
  standOff(s, b) {
    const d = Math.hypot(s.cx - b.cx, s.cz - b.cz) || 1, want = (b.def.shoot ? b.def.shoot.range : 11) + 4.5;
    if (s.order === 'move' || Math.abs(d - want) < 2.5) { if (s.order !== 'move') { s.order = 'hold'; s.melee = false; s.x = s.cx; s.z = s.cz; } return; }
    this.move(s, b.cx + ((s.cx - b.cx) / d) * want, b.cz + ((s.cz - b.cz) / d) * want, Math.atan2(b.cx - s.cx, b.cz - s.cz));
  }

  // Are there any walls on the map at all? (Nobody need look for a way round what is not there.)
  walled() {
    const w = this.w;
    if (this._wallRev !== w.fortRev) { this._wallRev = w.fortRev; this._walled = w.buildings.some((b) => b.def.ring); }
    return this._walled;
  }

  halt(s) {
    if (s.order === 'launch') return; // (nobody can stop a ship half way down the slip)
    s.order = 'hold'; s.target = null; s.dest = null; s.melee = false; s.prey = null;
    s.x = s.cx; s.z = s.cz;
  }

  roost(s) { return STATS[s.kind].naval ? refit(this, s) : !!STATS[s.kind].flying && roostDragon(this, s); }

  // Wider and shallower, or narrower and deeper.
  setCols(s, cols) { s.cols = clamp(cols | 0, 1, Math.max(1, s.units.length)); }

  // Half the squad steps out as a squad of its own.
  split(s) {
    if (s.units.length < 2) return null;
    const half = s.units.splice(Math.ceil(s.units.length / 2));
    const sn = Math.sin(s.dir), cs = Math.cos(s.dir), w = spaceOf(STATS[s.kind]) * (Math.min(s.cols, half.length) + 1);
    const n = { ...s, id: this.nextSquad++, units: half, x: s.x + cs * w, z: s.z - sn * w, order: 'hold', target: null, dest: null, melee: false };
    for (const u of half) u.squad = n;
    s.cols = Math.min(s.cols, s.units.length); n.cols = Math.min(n.cols, half.length);
    this.squads.push(n);
    return n;
  }

  // One of the squad is stood down: the last man of the rear rank hands in his arms and goes home. Not while
  // they are fighting. A squad that loses its last man leaves the field with him.
  canDismiss(s) { return !STATS[s.kind].flying && !STATS[s.kind].naval && s.units.length > 0 && !s.melee && !s.units.some((u) => u.foe && !u.foe.dead); }
  dismiss(s) {
    if (!this.canDismiss(s)) return false;
    const u = s.units.pop(), i = this.w.units.indexOf(u);
    s.cols = Math.max(1, Math.min(s.cols, s.units.length));
    if (i >= 0) { this.w.units.splice(i, 1); (this.w.removed ||= []).push(u.id); }
    u.dead = true; u.foe = null; // (so that nobody goes on aiming at him)
    this.w.handIn?.(u.kind);
    return true;
  }

  // Two squads of the same kind fall in together: the men of `b` go over to `a`, which keeps its ground and its
  // orders, and widens its front so that the squad they make is still no more than three ranks deep.
  link(a, b) {
    if (a === b || a.team !== b.team || a.kind !== b.kind || STATS[a.kind].flying || STATS[a.kind].naval || !a.units.length || !b.units.length) return false;
    for (const u of b.units) { u.squad = a; a.units.push(u); }
    a.cols = clamp(Math.max(a.cols, b.cols, Math.ceil(a.units.length / 3)), 1, a.units.length);
    a.size = Math.max(a.size || 0, a.units.length);
    b.units = [];
    return true;
  }

  squadOf(u) { return u && !u.dead ? u.squad : null; }
  alive(team) { let n = 0; for (const s of this.squads) if (s.team === team) n += s.units.length + crew(s.units[0]); return n; }

  // ------------------------------------------------------------- update ----

  update(dt) {
    this.time += dt;
    const live = [];
    for (const u of this.w.units) {
      if (!u.squad) continue;
      if (u.dead) u.deadT += dt; else { live.push(u); u.attackers = 0; }
    }
    if ((this.ticks = (this.ticks || 0) + 1) & 1) live.reverse(); // neither side always strikes first
    for (const u of live) if (u.foe && !u.foe.dead && u.mode === 'melee') u.foe.attackers++;
    this.live = live;

    // (whose steps are being worked out decides which gates stand open: see World.walkable)
    const w = this.w;
    w.side = 0;
    for (let i = this.squads.length - 1; i >= 0; i--) {
      const s = this.squads[i];
      if (!s.units.length) { this.squads.splice(i, 1); continue; }
      w.side = s.team;
      this.updateSquad(s, dt);
    }
    for (const u of live) if (!u.dead) { w.side = u.team; this.updateUnit(u, dt); }
    this.separate(live, dt);
    w.side = 0;
    if (this.skirmish || this.forts) { this.towers(dt); this.rest(dt); }
    this.updateShots(dt);

    // the fallen are cleared away almost at once
    for (let i = this.w.units.length - 1; i >= 0; i--) {
      const u = this.w.units[i];
      if (u.dead && u.deadT > (STATS[u.kind]?.naval ? WRECK : FALLEN.gone)) { this.w.units.splice(i, 1); (this.w.removed ||= []).push(u.id); }
    }
    if (this.skirmish) {
      if (this.cheer > 0) this.cheer -= dt;
      const foes = this.alive(1);
      if (foes) this.quiet = false;
      else if (this.foes0 && !this.quiet) {
        // the last of the enemy (for now, at least) is down: a cheer goes up, and the soldiers stand easy
        this.quiet = true; this.cleared = this.time; this.cheer = 6;
        for (const s of this.squads) { if (STATS[s.kind].naval || s.order === 'board' || (s.order === 'raze' && s.prey && s.prey.state !== 'gone')) continue; const back = s.stand; this.halt(s); s.stand = back; } // (but whoever is breaking a wall down goes on with it)
        this.fx.push({ type: 'won' });
      }
      // a level may be lost with the last soldier (see the level's rules)
      if (this.w.rules?.army && foes && !this.alive(0) && !this.w.lost) this.w.lose('army', this.squads[0]?.cx, this.squads[0]?.cz);
    } else if (!this.over) {
      const a = this.alive(0), b = this.alive(1);
      if (!a || !b) {
        this.over = { winner: a ? 0 : b ? 1 : -1, time: this.time };
        for (const s of this.squads) this.halt(s);
        this.fx.push({ type: 'over', winner: this.over.winner });
      }
    }
  }

  updateSquad(s, dt) {
    const st = STATS[s.kind];
    let cx = 0, cz = 0, lag = 0;
    s.units.forEach((u, i) => { cx += u.x; cz += u.z; const p = this.slot(s, i); lag += Math.hypot(p.x - u.x, p.z - u.z); });
    const n = s.units.length;
    s.cx = cx / n; s.cz = cz / n; lag /= n;

    if (this.over) return;
    if ((s.think -= dt) <= 0) {
      if (this.ai[s.team]) { s.think = 1 + this.rng() * 0.6; this.thinkAI(s); }
      else if (this.skirmish) { s.think = 0.5 + this.rng() * 0.3; this.thinkGuard(s); }
    }

    if (st.flying || st.naval) return; // both steering and the rider's attack are handled in flyDragon (a ship's in sailShip)
    if (s.order === 'board') { s.x = s.cx; s.z = s.cz; s.melee = false; return; } // (each makes his own way down to the beach: see climb)
    let tx = s.x, tz = s.z, faceTo = null, storm = false;
    if ((s.order === 'attack' || s.order === 'charge') && this.breakIn(s, dt)) return;
    if (s.order === 'attack' || s.order === 'charge') {
      const t = s.target;
      if (!t || !t.units.length) {
        // the enemy squad is gone: look for the next one close by, or stand
        const next = this.nearestSquad(s, 9);
        if (next) s.target = next; else { this.halt(s); return; }
      } else {
        const d = Math.hypot(t.cx - s.cx, t.cz - s.cz);
        storm = s.order === 'charge';
        if (st.ranged) {
          // close to a comfortable range and shoot from there
          const want = st.ranged.range * 0.8;
          s.melee = false;
          if (d > want) { tx = t.cx; tz = t.cz; } else { tx = s.x; tz = s.z; }
          if (d > want && STATS[t.kind].naval) { const p = this.openNear(tx, tz, 12); tx = p.x; tz = p.z; if (!this.canReach(s, tx, tz)) { tx = s.x; tz = s.z; } } // (at a ship: from the nearest of the shore to her)
          faceTo = Math.atan2(t.cx - s.cx, t.cz - s.cz);
        } else {
          const was = s.melee;
          s.melee = d < 4.2 + (st.mounted ? 1.5 : 0);
          if (s.melee && !was) this.fx.push({ type: 'yell', x: s.cx, z: s.cz, n: s.units.length }); // in they go
          tx = t.cx; tz = t.cz;
          if (s.melee) { s.x = s.cx; s.z = s.cz; tx = s.x; tz = s.z; } // the line dissolves into the fight
          faceTo = Math.atan2(t.cx - s.cx, t.cz - s.cz);
        }
      }
    } else if (s.order === 'move' && s.dest) {
      tx = s.dest.x; tz = s.dest.z;
      if (Math.hypot(tx - s.x, tz - s.z) < 0.08) { s.order = 'hold'; s.dir = s.dest.dir; s.dest = null; }
    } else if (s.order === 'raze') {
      // up to the building's door, and there each man goes at the nearest wall (see batter)
      const b = s.prey;
      s.melee = false;
      if (!b || b.state === 'gone' || this.w.lost) {
        // down it comes (or it is no longer there to burn): on with whatever they were about when it stood in their way
        const was = s.resume;
        s.order = 'hold'; s.prey = null; s.resume = null; s.byT = 0;
        s.x = s.cx; s.z = s.cz; // (they stand where they are: not on into whatever else can reach them)
        if (was && was.target && was.target.units.length && !this.w.lost) { s.order = was.order; s.target = was.target; }
        else if (was && was.prey && was.prey.state !== 'gone' && !this.w.lost) { s.order = 'raze'; s.prey = was.prey; } // (the wall is down: now what they were sent at)
        else if (was && was.dest) { s.order = 'move'; s.dest = was.dest; }
      } else {
        const px = clamp(s.cx, b.x, b.x + b.w), pz = clamp(s.cz, b.z, b.z + b.h);
        if (Math.hypot(px - s.cx, pz - s.cz) > (st.ranged ? st.ranged.range * (st.ranged.siege ? 0.76 : 0.45) : st.engine ? 2.1 : 1.7)) {
          const p = this.standBy(s, b, dt);
          // (sent at something behind a wall: at the wall first, where it is weakest, and then at the thing itself)
          const way = !p.ok && this.walled() ? this.inTheWay(s, b.cx, b.cz) : null;
          if (way && way !== b) { const resume = s.resume || { order: 'raze', prey: b }; this.raze(s, way); s.resume = resume; return; }
          tx = p.x; tz = p.z;
        }
        else { s.x = s.cx; s.z = s.cz; tx = s.x; tz = s.z; }
        faceTo = Math.atan2(b.cx - s.cx, b.cz - s.cz);
      }
    } else s.melee = false;

    let dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
    if (this.paths && d > 0.08) {
      const p = this.waypoint(s, tx, tz, dt);
      dx = p.x - s.x; dz = p.z - s.z; d = Math.hypot(dx, dz) || 1e-6;
    }
    if (d > 0.08) {
      const head = Math.atan2(dx, dz), off = angDiff(head, s.dir);
      s.dir += clamp(off, -2.4 * dt, 2.4 * dt);
      // wheel first, then march; and wait for stragglers
      if (Math.abs(off) < 1.0) {
        const sp = st.speed * (storm ? CHARGE : 1) * (lag > 1.3 ? 0.45 : 1);
        const step = Math.min(d, sp * dt);
        const p = this.clampPoint(s.x + (dx / d) * step, s.z + (dz / d) * step);
        s.x = p.x; s.z = p.z;
      }
    } else if (faceTo !== null) s.dir += clamp(angDiff(faceTo, s.dir), -2.4 * dt, 2.4 * dt);
    else if (s.dest) s.dir += clamp(angDiff(s.dest.dir, s.dir), -2.4 * dt, 2.4 * dt);
    s.storm = storm;
  }

  nearestSquad(s, within = Infinity, score = null) {
    let best = null, bd = Infinity;
    for (const o of this.squads) {
      if (o.team === s.team || !o.units.length || !canAttack(s.kind, o.kind)) continue;
      if (s.home && !this.nearCamp(o, this.campOf(s))) continue; // the camp's own do not go looking for trouble
      if (s.home && !this.inside(s, o)) continue; // (nor out at their own gate: they hold their walls until somebody is through them)
      const d = Math.hypot(o.cx - s.cx, o.cz - s.cz);
      if (d > within) continue;
      if (STATS[o.kind].naval && !STATS[s.kind].naval && !STATS[s.kind].flying && d > STATS[s.kind].ranged.range) continue; // (nobody on foot goes after a ship: they shoot if she comes near)
      const v = d + (score ? score(o, d) : 0);
      if (v < bd) { bd = v; best = o; }
    }
    return best;
  }

  // Can one of a camp's own squads get at an enemy without going out through a gate of its own side's?
  inside(s, o) {
    if (STATS[s.kind].flying || STATS[o.kind].flying || STATS[s.kind].naval || STATS[o.kind].naval || !this.walled()) return true;
    const c = s.in;
    if (c && c.o === o && c.t > this.time) return c.ok;
    const ok = this.canReach(s, o.cx, o.cz, 9); // (reckoned with every gate shut, their own and the other side's: side 9 is nobody's)
    s.in = { o, t: this.time + 2.5, ok };
    return ok;
  }
  // The towers a side still has standing on its walls (and its keep), if the other side has brought engines
  // against them: while it has, its soldiers keep out of their reach and let the engines work.
  siegeOf(team) {
    // (engines that are at work, that is: when there is nothing more they can safely do, the soldiers go in)
    if (!this.walled() || !this.squads.some((o) => o.team === team && STATS[o.kind].ranged?.siege && o.units.length && !o.spent)) return null;
    const towers = this.w.buildings.filter((b) => b.def.tower && b.state === 'done' && (b.team || 0) !== team);
    return towers.length ? towers : null;
  }
  covered(o, towers) { return towers.some((b) => Math.hypot(b.cx - o.cx, b.cz - o.cz) < (b.def.shoot || TOWER).range + 1.5); }

  // The enemy commander: hold until provoked or the wait is up, then pick sensible fights.
  thinkAI(s) {
    const st = STATS[s.kind];
    if (st.naval) return captain(this, s);
    if (st.engine) return this.thinkEngine(s);
    if (s.raid) return this.thinkRaid(s);
    // (laying a siege: nobody under the towers is gone for, and nobody goes under them, while the engines are at work)
    const towers = s.home ? null : this.siegeOf(s.team), shy = towers ? (o) => (this.covered(o, towers) ? 1e6 : 0) : null;
    const near = this.nearestSquad(s, Infinity, shy);
    if (towers && (!near || this.covered(near, towers))) {
      // (and whoever finds themselves under the towers falls back on the engines, which stand out of reach)
      if (this.covered(s, towers)) {
        const e = this.squads.filter((o) => o.team === s.team && STATS[o.kind].ranged?.siege && o.units.length).reduce((a, o) => (!a || Math.hypot(o.cx - s.cx, o.cz - s.cz) < Math.hypot(a.cx - s.cx, a.cz - s.cz) ? o : a), null);
        if (e && s.order !== 'move') this.move(s, e.cx + ((s.id * 37) % 9) - 4, e.cz + ((s.id * 53) % 5) - 2 + (e.cz > s.cz ? 2 : -2));
      } else if (s.order === 'attack' || s.order === 'charge' || s.order === 'raze') this.halt(s);
      return;
    }
    if (!near && !s.home) return this.thinkSack(s);
    if (s.home) {
      if (!near) {
        // nobody within reach of the camp: back to the post
        const h = s.home;
        if (Math.hypot(s.x - h.x, s.z - h.z) > 0.3 && !(s.order === 'move' && s.dest && s.dest.x === h.x && s.dest.z === h.z)) this.move(s, h.x, h.z, h.dir);
        else if (s.order === 'attack' || s.order === 'charge') this.halt(s);
        return;
      }
      const c = this.campOf(s);
      c.alarm = Math.max(c.alarm, this.time + 4);
    }
    if (!near) return;
    const nd = Math.hypot(near.cx - s.cx, near.cz - s.cz);
    if (!this.alarm[s.team] && this.time < this.aiDelay && nd > 7.5) return;
    this.alarm[s.team] = true;
    if (st.ranged) {
      // shoot at what is nearest; step back if it gets too close and there is someone to hide behind
      const t = this.nearestSquad(s, Infinity, (o) => (STATS[o.kind].ranged ? -1.5 : 0) + (shy ? shy(o) : 0));
      if (nd < 3 && !STATS[near.kind].ranged && s.order !== 'move') {
        const guard = this.squads.find((o) => o.team === s.team && !STATS[o.kind].ranged && o.units.length >= 3 && Math.hypot(o.cx - s.cx, o.cz - s.cz) < 14);
        if (guard) { this.move(s, guard.cx + (guard.cx - near.cx) * 0.5, guard.cz + (guard.cz - near.cz) * 0.5, Math.atan2(near.cx - s.cx, near.cz - s.cz)); return; }
      }
      if (s.order !== 'move' || nd > 4) this.attack(s, t);
      return;
    }
    if (st.mounted) {
      // riders hang back until the foot are at grips (or the enemy comes for them), then go for the flanks and the archers
      const joined = this.squads.some((o) => o.team === s.team && !STATS[o.kind].mounted && o.melee) || !this.squads.some((o) => o.team === s.team && !STATS[o.kind].mounted);
      if (!joined && nd > 6.5) {
        // keep level with the line as it goes forward
        let fx = 0, fz = 0, n = 0;
        for (const o of this.squads) if (o.team === s.team && !STATS[o.kind].mounted && !STATS[o.kind].ranged) { fx += o.cx; fz += o.cz; n++; }
        if (n && Math.abs(fz / n - s.cz) > 2.5) this.move(s, s.cx, fz / n, s.dir);
        return;
      }
    }
    const pick = this.nearestSquad(s, Infinity, (o, d) => {
      const os = STATS[o.kind];
      let v = shy ? shy(o) : 0;
      if (st.vsHorse && os.mounted) v -= 6; // pole arms go for the horse
      if (st.mounted) v += os.ranged ? -9 : os.vsHorse ? 7 : 0; // riders run down the archers and keep clear of the pikes
      if (!st.mounted && !st.vsHorse && os.ranged) v -= 2;
      if (o === s.target) v -= 2.5; // don't dither
      // don't pile every squad on to the same enemy
      let busy = 0;
      for (const f of this.squads) if (f !== s && f.team === s.team && f.target === o) busy += f.units.length;
      return v + Math.max(0, busy - o.units.length) * 0.6;
    });
    if (pick && (pick !== s.target || (s.order !== 'attack' && s.order !== 'charge'))) this.attack(s, pick, !!st.mounted || nd < 9);
  }

  // Nobody left to fight, and the other side's buildings still standing: the nearest of them is pulled down (its
  // keep before anything else), through whatever wall is in the way. (The enemy's own bands do this as raiders:
  // see thinkRaid. This is for an army that is commanded by the game: the battle sandbox, a siege left to run.)
  thinkSack(s) {
    const w = this.w;
    if (w.lost || !this.paths || (s.order === 'raze' && s.prey && s.prey.state !== 'gone')) return;
    let best = null, bd = Infinity;
    for (const b of w.buildings) {
      if ((b.team || 0) === s.team || b.def.ring) continue;
      const d = Math.hypot(b.cx - s.cx, b.cz - s.cz) - (b.def.keep ? 30 : 0);
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) return;
    if (STATS[s.kind].flying) return this.raze(s, best);
    const by = this.standBy(s, best);
    this.raze(s, this.canReach(s, by.x, by.z) ? best : this.inTheWay(s, best.cx, best.cz) || best);
  }

  // An engine left to itself: at whatever of the other side's walls stands in the way to the heart of their
  // place (the storehouse, the keep, or the first of their buildings), then at the towers, then at what is left.
  thinkEngine(s) {
    const w = this.w, st = STATS[s.kind];
    if (w.lost || (s.order === 'raze' && s.prey && s.prey.state !== 'gone')) return;
    const theirs = w.buildings.filter((b) => (b.team || 0) !== s.team);
    if (!theirs.length) { if (s.raid && s.order !== 'move' && Math.hypot(s.raid.x - s.cx, s.raid.z - s.cz) > 14) this.move(s, s.raid.x, s.raid.z); return; }
    const far = (b) => Math.hypot(b.cx - s.cx, b.cz - s.cz), near = (list) => list.reduce((a, b) => (!a || far(b) < far(a) ? b : a), null);
    const towers = theirs.filter((b) => b.def.tower && b.state === 'done');
    const heart = (s.team ? w.store : null) || near(theirs.filter((b) => b.def.keep)) || near(theirs.filter((b) => !b.def.ring)) || near(theirs);
    const way = this.walled() && !this.canReach(s, heart.ex + 0.5, heart.ez + 0.5) ? this.inTheWay(s, heart.cx, heart.cz) : null;
    if (st.ranged) {
      // A catapult: the towers that can be thrown at from ground no other tower, and no archer of theirs, can
      // reach (the nearest first); then whatever bars the way in; then the heart of the place.
      const R = st.ranged.range * 0.74, bows = this.live.filter((o) => o.team !== s.team && !o.dead && STATS[o.kind].ranged);
      const safe = (b) => {
        const d = far(b) || 1, k = Math.max(0, d - R - Math.max(b.w, b.h) / 2) / d, x = s.cx + (b.cx - s.cx) * k, z = s.cz + (b.cz - s.cz) * k; // (where they would stand to throw at it)
        return !towers.some((t) => t !== b && Math.hypot(t.cx - x, t.cz - z) < (t.def.shoot || TOWER).range + 1) && !bows.some((o) => Math.hypot(o.x - x, o.z - z) < STATS[o.kind].ranged.range + 1);
      };
      const prey = near(towers.filter((b) => (b.def.ring || !way) && far(b) < 30 && safe(b))) || (way && safe(way) ? way : null) || (!way && safe(heart) ? heart : null);
      s.spent = !prey; // (nothing more it can safely do: the soldiers need not wait on it)
      if (prey) this.raze(s, prey);
      else if (s.raid && way) this.raze(s, way); // (a raiding band's does not wait for a better chance)
      else if (s.order !== 'hold') this.halt(s);
      return;
    }
    // A ram: at whatever bars the way in, but not under towers that a catapult of its own side could knock down first.
    const prey = way || heart;
    if (!s.raid && this.squads.some((o) => o.team === s.team && STATS[o.kind].ranged?.siege && o.units.length && !o.spent)) {
      const cover = towers.filter((b) => Math.hypot(b.cx - prey.cx, b.cz - prey.cz) < (b.def.shoot || TOWER).range);
      if (cover.length) { const t = near(towers); if (far(t) < (t.def.shoot || TOWER).range + 3) this.standOff(s, t); else if (s.order !== 'hold' && s.order !== 'move') this.halt(s); return; }
    }
    this.raze(s, prey);
  }

  // A raiding band: whoever of ours is near is fought first; with nobody in the way, the nearest building burns.
  thinkRaid(s) {
    const st = STATS[s.kind], w = this.w;
    if (st.flying) return raidDragon(this, s);
    if (st.engine) return this.thinkEngine(s);
    const near = this.nearestSquad(s, st.ranged ? 11 : 8.5);
    if (near) {
      const nd = Math.hypot(near.cx - s.cx, near.cz - s.cz);
      if (near !== s.target || (s.order !== 'attack' && s.order !== 'charge')) this.attack(s, near, !st.ranged && (!!st.mounted || nd < 7));
      return;
    }
    if (s.order === 'attack' || s.order === 'charge') this.halt(s);
    if (w.lost) return;
    if (s.order === 'raze' && s.prey && s.prey.state !== 'gone') return;
    // what to burn: the nearest building that can be walked to, a tower that is shooting at them before any other
    const sx = clamp(Math.floor(s.cx), 0, 1e9), sz = Math.floor(s.cz);
    const list = [];
    // (the curtain itself is not what they came for: a wall is gone at only when it stands between them and the rest)
    for (const b of w.buildings) {
      if ((b.team || 0) === s.team || (b.def.ring && !(b.def.tower && b.state === 'done'))) continue;
      const d = Math.hypot(b.cx - s.cx, b.cz - s.cz);
      if (b.def.ring && d > (b.def.shoot || TOWER).range * 0.5) continue; // (a tower on the wall only when they are right under it)
      list.push([d - (b.def.tower && b.state === 'done' && d < (b.def.shoot || TOWER).range + 1 ? 7 : 0) + (b === w.store ? 3 : 0), b]);
    }
    list.sort((a, b) => a[0] - b[0]);
    for (const [, b] of list.slice(0, 4)) {
      const by = b.def.ring ? this.standBy(s, b) : { x: b.ex + 0.5, z: b.ez + 0.5 }, bx = Math.floor(by.x), bz = Math.floor(by.z);
      if (!w.walkable(sx, sz) || w.findPath(sx, sz, bx, bz, !w.walkable(bx, bz), this.margin)) { this.raze(s, b); return; }
    }
    // nothing can be got at: it is all behind walls. Then the walls first, where they are weakest
    const goal = list.find(([, b]) => !b.def.ring) || list[0];
    if (goal && this.walled()) {
      const b = this.inTheWay(s, goal[1].cx, goal[1].cz);
      if (b) { this.raze(s, b); return; }
    }
    // nothing within reach: on towards the village
    if (Math.hypot(s.raid.x - s.cx, s.raid.z - s.cz) > 3 && s.order !== 'move') this.move(s, s.raid.x, s.raid.z);
  }

  // Our own squads, left to themselves: one standing easy goes for an enemy who comes close, and afterwards
  // takes up again the ground it was told to hold. (Archers shoot from where they stand as it is.)
  thinkGuard(s) {
    const st = STATS[s.kind];
    if (st.naval) return guardShip(this, s);
    if (s.order !== 'hold') return;
    const near = st.ranged || st.engine ? null : this.nearestSquad(s, 5.5);
    // (and not one who is on the far side of a wall: nobody opens the gate of their own accord)
    if (near && near.units.some((u) => this.w.seenAt(Math.floor(u.x), Math.floor(u.z))) && (!this.walled() || this.clear(s.cx, s.cz, near.cx, near.cz) || this.stepsTo(s, near) < 9)) {
      const stand = s.stand || { x: s.x, z: s.z, dir: s.dir };
      this.attack(s, near);
      s.stand = stand;
    } else if (s.stand) {
      const p = s.stand;
      if (Math.hypot(p.x - s.cx, p.z - s.cz) > 1.2) { this.move(s, p.x, p.z, p.dir); s.stand = p; }
      else s.stand = null;
    }
  }

  // A soldier of a band that is burning a building: up to its nearest wall, and at it. True while that is what he is about.
  batter(u, b, dt) {
    const st = STATS[u.kind], R = st.ranged;
    const px = clamp(u.x, b.x, b.x + b.w), pz = clamp(u.z, b.z, b.z + b.h), d = Math.hypot(px - u.x, pz - u.z);
    const reach = R ? R.range * (R.siege ? 0.72 : 0.6) : (st.reach || 0.74) + (st.mounted ? 0.3 : 0.1); // (archers stand off, but not beyond a tower's own reach; a catapult, beyond it)
    if (d > reach) {
      this.goTo(u, px, pz, st.speed * 1.1, dt, d - reach * 0.85);
      u.atk = 0;
      return true;
    }
    this.face(u, Math.atan2(px - u.x, pz - u.z), dt, 10);
    u.anim = 'fight'; u.pace = 0;
    const period = R ? R.period : st.period, at = R ? R.at : st.at, before = u.atk;
    u.atk += dt / period;
    if (before < at && u.atk >= at && R && R.siege) {
      // a stone from a catapult: the harm is done when it comes down (see updateShots), and it does not always come down true
      const wild = this.rng() < 0.2, tx = b.cx + (this.rng() - 0.5) * (b.w * 0.5 + (wild ? 2.4 : 0)), tz = b.cz + (this.rng() - 0.5) * (b.h * 0.5 + (wild ? 2.4 : 0)), dd = Math.hypot(tx - u.x, tz - u.z);
      this.shots.push({ kind: 'stone', team: u.team, by: u, x0: u.x, z0: u.z, h0: 0.9, x1: tx, z1: tz, t: 0, dur: dd / R.speed, arc: dd * 0.22, dist: dd, power: 0, range: R.range, dud: true, prey: wild ? null : b, dmg: (R.power * 0.6) / BATTER });
      this.fx.push({ type: 'loose', x: u.x, z: u.z, kind: 'stone' });
    } else if (before < at && u.atk >= at) {
      this.w.hit(b, (st.batter || (R ? R.power * 0.6 : st.att)) / BATTER);
      if (st.batter) this.fx.push({ type: 'smash', x: px, z: pz, ram: true });
      else if (R) {
        // (a burning arrow into the thatch: it is for show, the harm is done above)
        const tx = b.cx + (this.rng() - 0.5) * b.w * 0.6, tz = b.cz + (this.rng() - 0.5) * b.h * 0.6, dd = Math.hypot(tx - u.x, tz - u.z);
        this.shots.push({ kind: R.kind, team: u.team, by: u, x0: u.x, z0: u.z, x1: tx, z1: tz, t: 0, dur: dd / R.speed, arc: dd * 0.13, dist: dd, power: 0, range: R.range, dud: true });
        this.fx.push({ type: 'loose', x: u.x, z: u.z, kind: R.kind });
      } else this.fx.push({ type: 'batter', x: px, z: pz });
    }
    if (u.atk >= 1) u.atk = 0;
    return true;
  }

  // The watchtowers' archers: each shoots at the nearest of the enemy within its reach.
  // (and the towers of a castle wall, and its keep, each as its kind is manned: `def.shoot`; the enemy's shoot at us)
  towers(dt) {
    for (const b of this.w.buildings) {
      if (!b.def.tower || b.state !== 'done') continue;
      if (b.def.battery) { battery(this, b, dt); continue; }
      if ((b.shotT = (b.shotT ?? 1) - dt) > 0) continue;
      const T = b.def.shoot || TOWER, mine = b.team || 0;
      let foe = null, fd = T.range;
      for (const o of this.live) {
        if (o.team === mine || o.dead) continue;
        const d = Math.hypot(o.x - b.cx, o.z - b.cz);
        if (STATS[o.kind].naval && foe) continue; // (a ship only when there is nobody else to shoot at)
        if (d < fd || (foe && STATS[foe.kind].naval && d < T.range)) { fd = d; foe = o; }
      }
      if (!foe) { b.shotT = 0.35; continue; }
      b.shotT = T.period * (0.85 + this.rng() * 0.3);
      const dur = Math.hypot(fd, foe.flyY == null ? 0 : foe.flyY - this.w.heightAt(b.cx, b.cz) - (T.h || 2.3)) / T.speed;
      const lead = foe.pace ? foe.pace * dur * 0.8 : 0, err = 0.1 + fd * 0.03;
      const g = () => (this.rng() + this.rng() + this.rng() - 1.5) * 0.9;
      this.shots.push({
        kind: 'arrow', team: mine, by: { x: b.cx, z: b.cz }, x0: b.cx, z0: b.cz, h0: T.h || 2.3, high: true,
        x1: foe.x + Math.sin(foe.dir) * lead + g() * err, z1: foe.z + Math.cos(foe.dir) * lead + g() * err,
        t: 0, dur, arc: fd * 0.09, dist: fd, power: T.power, range: T.range * 1.4, flyY: foe.flyY,
      });
      this.fx.push({ type: 'loose', x: b.cx, z: b.cz, kind: 'arrow' });
    }
  }

  // Standing easy with no enemy near, soldiers get over their wounds one by one.
  rest(dt) {
    if ((this.restT = (this.restT || 0) + dt) < 1) return;
    this.restT -= 1;
    for (const s of this.squads) {
      if (STATS[s.kind].naval) { if (s.units.length) mend(this, s); continue; }
      const easy = s.order === 'hold' && !s.melee && !this.nearestSquad(s, STATS[s.kind].flying ? DRAGON.ranged.airRange : 9);
      const nest = STATS[s.kind].flying && this.w.buildings.some((b) => b.def.nest && b.state === 'done' && (b.team || 0) === s.team && Math.hypot(s.cx - b.cx, s.cz - b.cz) < 7);
      // (by the fire of a camp they have taken, ours mend three times as fast: somewhere to fall back to between fights)
      // (and within reach of a chapel of their own side)
      const warm = (s.team === 0 && this.camps.some((c) => c.taken && Math.hypot(s.cx - c.x, s.cz - c.z) < 7.5)) ||
        this.w.buildings.some((b) => b.def.heal && b.state === 'done' && (b.team || 0) === s.team && Math.hypot(s.cx - b.cx, s.cz - b.cz) < b.def.heal) ? 3 : 1;
      for (const u of s.units) {
        if (!easy || u.hp >= u.maxHp) { u.restT = 0; continue; }
        if ((u.restT = (u.restT || 0) + (nest ? 6 : warm)) >= REST[s.team]) { u.restT = 0; u.hp++; }
      }
    }
  }

  // Whom a soldier fights: someone in reach of the line when holding, anyone
  // near once the squad is committed; archers pick a mark within range.
  pickFoe(u) {
    const s = u.squad, st = STATS[u.kind];
    if (st.engine) return (u.mode = null);
    let near = null, nd = Infinity;
    for (const o of this.live) {
      if (o.team === u.team || o.dead || !canAttack(u.kind, o.kind)) continue;
      const d = Math.hypot(o.x - u.x, o.z - u.z);
      const v = d + o.attackers * 0.35 - (o.squad === s.target ? 0.5 : 0);
      if (v < nd) { nd = v; near = o; }
    }
    if (!near) return (u.mode = null);
    const d = Math.hypot(near.x - u.x, near.z - u.z);
    if (st.ranged && (d > st.ranged.min || STATS[near.kind].flying)) {
      if (s.order === 'move') return (u.mode = null);
      // a mark within range, by preference from the squad they were told to shoot
      let best = null, bs = Infinity;
      for (const o of this.live) {
        if (o.team === u.team || o.dead) continue;
        const od = Math.hypot(o.x - u.x, o.z - u.z);
        if (od > st.ranged.range || (od < st.ranged.min && !STATS[o.kind].flying)) continue;
        const v = od * (0.7 + this.rng() * 0.6) - (o.squad === s.target ? 3 : 0);
        if (v < bs) { bs = v; best = o; }
      }
      u.mode = best ? 'shoot' : null;
      return best;
    }
    const R = s.melee ? 5.5 : s.order === 'move' ? 0.95 : 2.0;
    if (d > R) return (u.mode = null);
    u.mode = 'melee';
    return near;
  }

  reach(u, foe) {
    const st = STATS[u.kind];
    return (st.reach || 0.74) + (st.mounted ? 0.22 : 0) + (STATS[foe.kind].mounted ? 0.22 : STATS[foe.kind].engine ? 0.36 : 0);
  }

  updateUnit(u, dt) {
    const s = u.squad, st = STATS[u.kind];
    u.hurt = Math.max(0, u.hurt - dt); u.block = Math.max(0, u.block - dt);
    if (st.flying) return flyDragon(this, u, dt);
    if (st.naval) return sailShip(this, u, dt);
    if (this.over) {
      u.foe = null; u.pace = 0;
      u.anim = this.over.winner === u.team ? 'cheer' : 'idle';
      return;
    }
    if (this.cheer > 0) { u.foe = null; u.pace = 0; u.anim = 'cheer'; return; }
    if ((u.think -= dt) <= 0 || (u.foe && u.foe.dead)) { u.think = 0.22 + this.rng() * 0.1; u.foe = this.pickFoe(u); }
    const foe = u.foe;
    u.pace = 0;
    if (u.hurt > 0.22) { u.anim = 'idle'; return; } // reeling from a blow

    if (foe && u.mode === 'shoot') {
      this.face(u, Math.atan2(foe.x - u.x, foe.z - u.z), dt, 9);
      u.anim = 'fight';
      const R = st.ranged, before = u.atk;
      u.atk += dt / R.period;
      if (before < R.at && u.atk >= R.at) this.loose(u, foe);
      if (u.atk >= 1) u.atk = 0;
      return;
    }
    if (foe && u.mode === 'melee') {
      const d = Math.hypot(foe.x - u.x, foe.z - u.z), reach = this.reach(u, foe);
      if (d > reach) {
        // close with them
        const sp = st.speed * (s.storm ? CHARGE : 1.12);
        if (d > reach + 0.5 && (s.storm || st.mounted)) u.charge = true;
        this.goTo(u, foe.x, foe.z, sp, dt, d - reach * 0.9);
        u.atk = Math.max(0, u.atk - dt); // a half-finished blow is lost
        return;
      }
      this.face(u, Math.atan2(foe.x - u.x, foe.z - u.z), dt, 10);
      u.anim = 'fight';
      const before = u.atk;
      u.atk += dt / st.period;
      if (before < st.at && u.atk >= st.at) this.strike(u, foe);
      if (u.atk >= 1) u.atk = 0;
      return;
    }
    if (s.order === 'raze' && s.prey && s.prey.state !== 'gone' && this.batter(u, s.prey, dt)) return;
    if (s.order === 'board') return climb(this, u, dt);
    u.atk = 0; u.charge = false;
    // back to the ranks
    const i = s.units.indexOf(u), p = this.slot(s, i);
    const d = Math.hypot(p.x - u.x, p.z - u.z);
    if (this.crowdedOut(u, p, d, dt)) { this.face(u, s.dir, dt, 6); u.anim = 'idle'; return; }
    if (d > 0.05) {
      const sp = st.speed * (s.storm ? CHARGE : 1) * (d > 0.6 ? 1.2 : d > 0.25 ? 1 : 0.7);
      this.goTo(u, p.x, p.z, sp, dt, d);
      if (d < 0.25) this.face(u, s.dir, dt, 6);
    } else { this.face(u, s.dir, dt, 6); u.anim = 'idle'; }
  }

  // A soldier whose place in the ranks is taken (another squad is standing in it, or it is inside a wall) cannot
  // keep it. Left to himself he never stops trying: a step in, shouldered back out, a turn, a step in again, for
  // as long as the two squads stand there, which is a whole line of men shuffling on the spot. So he takes stock
  // every third of a second while his place stands still: close to it and no nearer than he was, or in it and
  // being shoved about, he gives it up and stands easy wherever the shoving leaves him. He goes back when there
  // is room again, and follows at once when the squad moves or turns. True while he is standing so.
  crowdedOut(u, p, d, dt) {
    const r = (u.rk ||= { x: 0, z: 0, d: Infinity, t: 0, sh: 0, held: false, n: 0, tick: -9 });
    const moved = Math.hypot(p.x - r.x, p.z - r.z) > 0.02;
    // (back from a fight, or the squad has moved: begin again)
    if (r.tick !== this.ticks - 1 || (r.held && moved)) { r.held = false; r.n = 0; r.t = 0; r.d = Infinity; r.sh = 0; }
    r.tick = this.ticks;
    if (u.shoved === this.ticks - 1) r.sh += dt; // (see separate)
    if ((r.t -= dt) > 0) return r.held;
    if (r.held) {
      if (this.placeFree(u, p)) { r.held = false; r.d = Infinity; r.sh = 0; r.x = p.x; r.z = p.z; }
      r.t = 0.3;
      return r.held;
    }
    const there = d <= 0.05, shoved = r.sh > 0.15;
    const stuck = !moved && d < 1.2 && (there ? shoved : d > r.d - 0.03);
    if (there && !shoved) r.n = 0;
    r.x = p.x; r.z = p.z; r.d = d; r.sh = 0;
    // (a place he lost though it looked free is tried again less and less often)
    r.t = stuck ? Math.min(5, 0.3 * 2 ** r.n++) : 0.3;
    return (r.held = stuck);
  }

  // Could a soldier stand at p: open ground, and nobody else within a body's width of it?
  placeFree(u, p) {
    if (this.paths && !this.w.walkable(Math.floor(p.x), Math.floor(p.z))) return false;
    const ru = bodyOf(STATS[u.kind]);
    for (const o of this.live) {
      if (o === u || o.dead || STATS[o.kind].flying || STATS[o.kind].naval) continue;
      const dx = o.x - p.x, dz = o.z - p.z, r = ru + bodyOf(STATS[o.kind]) - 0.04;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }

  face(u, dir, dt, rate) { u.dir += angDiff(dir, u.dir) * Math.min(1, dt * rate); }

  // Would a step from one spot to another go slantwise between two buildings (or pieces of wall) that meet
  // corner to corner? Nobody squeezes through there: a wall that runs slantwise is as good as one that runs square.
  squeezes(x0, z0, x1, z1) {
    const ax = Math.floor(x0), az = Math.floor(z0), bx = Math.floor(x1), bz = Math.floor(z1);
    return ax !== bx && az !== bz && this.w.corner(bx, az) === 3 && this.w.corner(ax, bz) === 3;
  }

  step(u, tx, tz, speed, dt, maxDist) {
    const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz) || 1e-6;
    const st = Math.min(speed * dt, Math.max(0, maxDist));
    let nx = u.x + (dx / d) * st, nz = u.z + (dz / d) * st;
    const w = this.w;
    // (someone shoved on to ground that cannot be stood on is let straight back off it)
    if (!w.walkable(Math.floor(nx), Math.floor(nz)) && (!this.paths || w.walkable(Math.floor(u.x), Math.floor(u.z)))) {
      // slide along whatever is in the way
      if (w.walkable(Math.floor(nx), Math.floor(u.z))) nz = u.z;
      else if (w.walkable(Math.floor(u.x), Math.floor(nz))) nx = u.x;
      else { nx = u.x; nz = u.z; }
    }
    if (this.paths && this.squeezes(u.x, u.z, nx, nz)) { nx = u.x; nz = u.z; }
    u.x = nx; u.z = nz;
    this.face(u, Math.atan2(dx, dz), dt, 9);
    u.pace = speed;
    u.anim = speed > STATS[u.kind].speed * 1.3 ? 'charge' : 'walk';
  }

  // Soldiers do not stand on top of each other.
  separate(live, dt) {
    const k = Math.min(1, dt * 9), w = this.w;
    if (this.paths) for (const u of live) { u.px = u.x; u.pz = u.z; }
    for (let i = 0; i < live.length; i++) {
      const a = live[i], ra = bodyOf(STATS[a.kind]);
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j];
        if (STATS[a.kind].naval || STATS[b.kind].naval) continue; // (see fendOff)
        if (a.flyY != null || b.flyY != null) {
          if (a.flyY == null || b.flyY == null) continue;
          // Give other fliers wing room. Their shadows never push a soldier.
          const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
          if (d >= 5) continue;
          const dy = b.flyY - a.flyY;
          if (Math.abs(dy) >= 5) continue;
          const push = (Math.sqrt(25 - dy * dy) - d) * 0.5 * k;
          if (push <= 0) continue;
          const x = (d ? dx / d : 1) * push, z = (d ? dz / d : 0) * push;
          a.x -= x; a.z -= z; b.x += x; b.z += z;
          continue;
        }
        let dx = b.x - a.x, dz = b.z - a.z;
        if (dx > 1.4 || dx < -1.4 || dz > 1.4 || dz < -1.4) continue;
        const r = ra + bodyOf(STATS[b.kind]);
        let d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        // (two on exactly the same spot have no way to part: give them one, the same every time for the pair)
        if (d2 < 1e-8) { const t = (a.id * 0.618 + b.id * 0.371) * TAU; dx = Math.cos(t) * 1e-3; dz = Math.sin(t) * 1e-3; d2 = 1e-6; }
        a.shoved = b.shoved = this.ticks; // (what a soldier standing in the ranks goes by: see crowdedOut)
        const d = Math.sqrt(d2) || 1e-4, push = ((r - d) / d) * 0.5 * k;
        // riders shoulder men aside
        const wa = STATS[a.kind].engine ? 0.08 : STATS[a.kind].mounted ? 0.3 : 1, wb = STATS[b.kind].engine ? 0.08 : STATS[b.kind].mounted ? 0.3 : 1, sum = wa + wb;
        a.x -= dx * push * (2 * wa / sum); a.z -= dz * push * (2 * wa / sum);
        b.x += dx * push * (2 * wb / sum); b.z += dz * push * (2 * wb / sum);
      }
    }
    const bd = this.bounds;
    for (const u of live) {
      if (u.flyY != null) {
        // A rider is its own squad. Keep the banner and target where the
        // rider actually ended up after making room for other wings.
        u.x = u.squad.cx = u.squad.x = clamp(u.x, bd.x0, bd.x1);
        u.z = u.squad.cz = u.squad.z = clamp(u.z, bd.z0, bd.z1);
      } else {
        u.x = clamp(u.x, bd.x0 - 1, bd.x1 + 1);
        u.z = clamp(u.z, bd.z0 - 1, bd.z1 + 1);
      }
    }
    // nobody is jostled into the river or through a wall
    if (this.paths) for (const u of live) { if (u.flyY != null || STATS[u.kind].naval) continue; w.side = u.team; if ((!w.walkable(Math.floor(u.x), Math.floor(u.z)) && w.walkable(Math.floor(u.px), Math.floor(u.pz))) || this.squeezes(u.px, u.pz, u.x, u.z)) { u.x = u.px; u.z = u.pz; } }
    w.side = 0;
    fendOff(this, dt);
  }

  // How exposed the defender is to a blow from where the attacker stands: front, flank or rear.
  flank(u, foe) {
    const rel = Math.abs(angDiff(Math.atan2(u.x - foe.x, u.z - foe.z), foe.dir));
    return rel < 1.05 ? 1 : rel < 2.2 ? 1.45 : 1.9;
  }

  // A blow lands if a throw beats the odds: attack against armour, swung by where it comes from.
  strike(u, foe) {
    if (foe.dead || STATS[foe.kind].flying || STATS[foe.kind].naval) return;
    const st = STATS[u.kind], fs = STATS[foe.kind];
    const d = Math.hypot(foe.x - u.x, foe.z - u.z);
    if (d > this.reach(u, foe) + 0.3) return; // they stepped away
    if (this.paths && d > 0.8 && this.w.buildingAt(Math.floor((u.x + foe.x) / 2), Math.floor((u.z + foe.z) / 2))?.def.ring) return; // (nor through a wall, however long the pike)
    const fl = this.flank(u, foe);
    let att = st.att + (fs.mounted ? st.vsHorse || 0 : 0);
    let charged = false;
    if (u.charge) {
      u.charge = false;
      // a charge that runs on to a hedge of levelled pole arms comes to nothing
      const braced = fs.vsHorse && st.mounted && fl === 1;
      if (!braced) { att *= st.mounted ? 1.7 : 1.25; charged = true; }
    }
    const p = clamp((att * fl) / (ARMOUR * fs.def), 0.06, 0.92);
    this.alarm[foe.team] = true;
    if (this.rng() < p) this.wound(foe, u, charged && st.mounted ? 0.22 : 0.09, 'blow');
    else {
      foe.block = 0.45;
      this.fx.push({ type: 'block', x: foe.x, z: foe.z, steel: !!(fs.shield || fs.def >= 3), by: u.kind });
    }
  }

  wound(foe, by, knock, how, damage = 1) {
    foe.hp = Math.max(0, foe.hp - damage);
    if (STATS[foe.kind].naval) struck(this, foe);
    if (foe.flyY != null || STATS[foe.kind].naval) knock = 0;
    foe.hurt = 0.5;
    const dx = foe.x - by.x, dz = foe.z - by.z, d = Math.hypot(dx, dz) || 1;
    if (knock && (!this.paths || (this.w.walkable(Math.floor(foe.x + (dx / d) * knock), Math.floor(foe.z + (dz / d) * knock)) && !this.squeezes(foe.x, foe.z, foe.x + (dx / d) * knock, foe.z + (dz / d) * knock)))) { foe.x += (dx / d) * knock; foe.z += (dz / d) * knock; }
    this.alarm[foe.team] = true;
    if (foe.squad.home && this.campOf(foe.squad)) { const c = this.campOf(foe.squad); c.alarm = Math.max(c.alarm, this.time + 12); } // the whole camp turns out
    if (foe.hp <= 0) {
      foe.dead = true; foe.deadT = 0; foe.anim = 'die'; foe.foe = null; foe.pace = 0;
      if (foe.flyY != null) foe.fire = null;
      foe.fall = Math.atan2(dx, dz); // which way the blow threw them
      const s = foe.squad, i = s.units.indexOf(foe);
      if (i >= 0) s.units.splice(i, 1);
      s.cols = Math.max(1, Math.min(s.cols, s.units.length));
      this.losses[foe.team]++;
      if (STATS[foe.kind].naval) { founder(this, foe); return; }
      this.fx.push({ type: 'death', x: foe.x, z: foe.z, flyY: foe.flyY, kind: foe.kind, team: foe.team, how });
    } else this.fx.push({ type: 'hit', x: foe.x, z: foe.z, flyY: foe.flyY, kind: foe.kind, how });
  }

  // An arrow or bolt in the air. It comes down where the mark is expected to be; whoever is there takes it.
  loose(u, foe) {
    const R = STATS[u.kind].ranged;
    const d = Math.hypot(foe.x - u.x, foe.z - u.z), dur = Math.hypot(d, foe.flyY == null ? 0 : foe.flyY - this.w.heightAt(u.x, u.z) - 0.72) / R.speed;
    const lead = foe.pace ? foe.pace * dur * 0.8 : 0, err = 0.1 + d * 0.035;
    const g = () => (this.rng() + this.rng() + this.rng() - 1.5) * 0.9;
    const tx = foe.x + Math.sin(foe.dir) * lead + g() * err, tz = foe.z + Math.cos(foe.dir) * lead + g() * err;
    this.shots.push({ kind: R.kind, team: u.team, by: u, x0: u.x, z0: u.z, x1: tx, z1: tz, t: 0, dur, arc: d * (R.kind === 'bolt' ? 0.06 : 0.13), dist: d, power: R.power, range: R.range, flyY: foe.flyY });
    this.fx.push({ type: 'loose', x: u.x, z: u.z, kind: R.kind });
  }

  updateShots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const a = this.shots[i];
      a.t += dt;
      if (a.t < a.dur) continue;
      this.shots.splice(i, 1);
      if (a.kind === 'ball') { ballFalls(this, a); continue; }
      if (a.kind === 'stone') {
        // a catapult's stone comes down: on the wall it was thrown at (if that still stands), and on anybody standing where it lands
        if (a.prey && a.prey.state !== 'gone') this.w.hit(a.prey, a.dmg);
        this.fx.push({ type: 'smash', x: a.x1, z: a.z1, hit: !!a.prey, b: a.prey || null, dir: Math.atan2(a.x1 - a.x0, a.z1 - a.z0) });
        for (const o of this.live) if (!o.dead && o.flyY == null && !STATS[o.kind].naval && o.team !== a.team && Math.hypot(o.x - a.x1, o.z - a.z1) < 0.7 && this.rng() < 0.6) this.wound(o, a.by, 0.2, 'stone');
        continue;
      }
      if (a.dud) { this.fx.push({ type: 'stuck', x: a.x1, z: a.z1, kind: a.kind, dir: Math.atan2(a.x1 - a.x0, a.z1 - a.z0), quiet: true }); continue; }
      let hit = null, hd = a.flyY == null ? 0.4 : 1.18;
      for (const o of this.live) {
        if (o.dead || o.team === a.team || (o.flyY == null) !== (a.flyY == null)) continue;
        const d = STATS[o.kind].naval ? offHull(o, a.x1, a.z1) : Math.hypot(o.x - a.x1, o.z - a.z1, o.flyY == null ? 0 : o.flyY - a.flyY) - (STATS[o.kind].mounted ? 0.15 : 0);
        if (d < hd) { hd = d; hit = o; }
      }
      if (!hit) { if (a.flyY == null) this.fx.push({ type: 'stuck', x: a.x1, z: a.z1, kind: a.kind, dir: Math.atan2(a.x1 - a.x0, a.z1 - a.z0) }); continue; }
      const fs = STATS[hit.kind];
      // somebody close behind a wall of their own is hard to hit from the ground beyond it (from a tower's top, less so)
      if (!fs.flying && this.paths && this.w.cover(hit.x, hit.z, a.x0, a.z0, hit.team) && this.rng() < (a.high ? 0.3 : 0.6)) { this.fx.push({ type: 'stuck', x: a.x1, z: a.z1, kind: a.kind, dir: Math.atan2(a.x1 - a.x0, a.z1 - a.z0), quiet: true }); continue; }
      // a shield only helps against what comes from the front
      const front = Math.abs(angDiff(Math.atan2(a.x0 - hit.x, a.z0 - hit.z), hit.dir)) < 1.2;
      const def = fs.def + (fs.shield && front ? 1 : 0);
      const p = clamp((a.power * (fs.proof ?? 1) * (1 - 0.3 * (a.dist / a.range))) / (38 * def), fs.proof ? 0.04 : 0.08, 0.9);
      if (this.rng() < p) this.wound(hit, a.by, 0.05, a.kind);
      else { hit.block = 0.4; this.fx.push({ type: 'block', x: hit.x, z: hit.z, flyY: hit.flyY, steel: false, by: a.kind }); }
    }
  }
}
