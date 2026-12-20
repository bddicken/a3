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
};
export const TEAMS = [
  { name: 'Blue', color: '#2c5fd0', dark: '#1d3f8c', trim: '#f2d24a' },
  { name: 'Red', color: '#cc342c', dark: '#8a211c', trim: '#f4efe2' },
];
const ARMOUR = 76; // how much attack it takes to be sure of beating one point of defence
const CHARGE = 1.45; // how much faster a storm attack moves
const FOOT_SPACE = 0.74, HORSE_SPACE = 1.2;
const BODY = { foot: 0.32, horse: 0.5 }; // how much room a soldier takes (radius, tiles)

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
    this.nextSquad = 1;
    // In a level of the game the fighting is one part of a working village: there are woods, water and houses to go
    // round (`paths`), soldiers join as the barracks turns them out (`enlist`), the enemy keeps to its camp
    // (`camp`: { x, z, leash, alarm }), and nothing is "over" while the village stands: the level decides that.
    this.skirmish = !!opts.skirmish;
    this.paths = this.skirmish;
    this.camp = opts.camp || null;
    this.foes0 = 0; // how many the enemy began with
    this.cleared = 0; // when the last of them fell
    this.cheer = 0;
    this.deploy(opts.army || [ARMY, ARMY]);
    this.live = this.w.units.filter((u) => u.squad);
  }

  // What a saved game keeps of this (the soldiers themselves are kept with the rest of the world's people).
  keep() {
    const { squads, shots, time, over, alarm, losses, nextSquad, camp, foes0, cleared, ai, aiDelay, bounds } = this;
    return { squads, shots, time, over, alarm, losses, nextSquad, camp, foes0, cleared, ai, aiDelay, bounds };
  }
  restore(kept) {
    Object.assign(this, kept);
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
    s.units.push(u);
    return u;
  }

  // A recruit steps out of the barracks `b` and falls in: with a squad of the same arm that is standing by on the
  // drill ground, if there is one with room, or else as the first of a new squad drawn up in front of the door.
  enlist(kind, b, team = 0) {
    const door = { x: b.ex + 0.5, z: b.ez + 0.5 };
    let s = this.squads.find((o) => o.team === team && o.kind === kind && o.order === 'hold' && o.units.length && o.units.length < 12 &&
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
      s = this.addSquad(team, kind, 0, at.x, at.z, 0, 4);
    }
    const u = this.addUnit(s, door.x, door.z);
    s.size = Math.max(s.size, s.units.length);
    return u;
  }

  // The enemy's camp: a squad posted there holds its place until someone comes within reach of the camp.
  post(team, kind, n, x, z, dir, cols) {
    const s = this.addSquad(team, kind, n, x, z, dir, cols);
    s.home = { x, z, dir };
    this.foes0 += n;
    return s;
  }
  nearCamp(o) {
    const c = this.camp;
    return Math.hypot(o.cx - c.x, o.cz - c.z) < c.leash + (c.alarm > this.time ? 5 : 0);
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
    return w.findPath(Math.floor(x0), Math.floor(z0), tx, tz, !w.walkable(tx, tz)) || [];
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
    const sp = STATS[s.kind].mounted ? HORSE_SPACE : FOOT_SPACE;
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

  move(s, x, z, dir) {
    const p = this.clampPoint(x, z);
    if (this.paths && !this.w.walkable(Math.floor(p.x), Math.floor(p.z))) {
      // not into the river or a house: the nearest open ground to it
      let best = null, bd = Infinity;
      for (let dz = -5; dz <= 5; dz++)
        for (let dx = -5; dx <= 5; dx++) {
          const tx = Math.floor(p.x) + dx, tz = Math.floor(p.z) + dz, d = Math.hypot(tx + 0.5 - p.x, tz + 0.5 - p.z);
          if (d < bd && this.w.walkable(tx, tz)) { bd = d; best = { x: tx + 0.5, z: tz + 0.5 }; }
        }
      if (best) { p.x = best.x; p.z = best.z; }
    }
    const d = Math.hypot(p.x - s.cx, p.z - s.cz);
    s.dest = { x: p.x, z: p.z, dir: dir ?? (d > 0.5 ? Math.atan2(p.x - s.cx, p.z - s.cz) : s.dir) };
    s.order = 'move'; s.target = null; s.melee = false;
    // step off from where the men actually are, not from where the line was drawn up
    s.x = s.cx; s.z = s.cz;
  }

  attack(s, target, storm = false) {
    if (!target || target.team === s.team || !target.units.length) return;
    s.order = storm ? 'charge' : 'attack'; s.target = target; s.dest = null;
    s.x = s.cx; s.z = s.cz;
  }

  halt(s) {
    s.order = 'hold'; s.target = null; s.dest = null; s.melee = false;
    s.x = s.cx; s.z = s.cz;
  }

  // Wider and shallower, or narrower and deeper.
  setCols(s, cols) { s.cols = clamp(cols | 0, 1, Math.max(1, s.units.length)); }

  // Half the squad steps out as a squad of its own.
  split(s) {
    if (s.units.length < 2) return null;
    const half = s.units.splice(Math.ceil(s.units.length / 2));
    const sn = Math.sin(s.dir), cs = Math.cos(s.dir), w = (STATS[s.kind].mounted ? HORSE_SPACE : FOOT_SPACE) * (Math.min(s.cols, half.length) + 1);
    const n = { ...s, id: this.nextSquad++, units: half, x: s.x + cs * w, z: s.z - sn * w, order: 'hold', target: null, dest: null, melee: false };
    for (const u of half) u.squad = n;
    s.cols = Math.min(s.cols, s.units.length); n.cols = Math.min(n.cols, half.length);
    this.squads.push(n);
    return n;
  }

  // Two squads of the same kind fall in together.
  link(a, b) {
    if (a === b || a.team !== b.team || a.kind !== b.kind) return false;
    for (const u of b.units) { u.squad = a; a.units.push(u); }
    b.units = [];
    return true;
  }

  squadOf(u) { return u && !u.dead ? u.squad : null; }
  alive(team) { let n = 0; for (const s of this.squads) if (s.team === team) n += s.units.length; return n; }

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

    for (let i = this.squads.length - 1; i >= 0; i--) {
      const s = this.squads[i];
      if (!s.units.length) { this.squads.splice(i, 1); continue; }
      this.updateSquad(s, dt);
    }
    for (const u of live) this.updateUnit(u, dt);
    this.separate(live, dt);
    this.updateShots(dt);

    // the fallen are cleared away after a while
    for (let i = this.w.units.length - 1; i >= 0; i--) {
      const u = this.w.units[i];
      if (u.dead && u.deadT > 14) { this.w.units.splice(i, 1); (this.w.removed ||= []).push(u.id); }
    }
    if (this.skirmish) {
      if (this.cheer > 0) this.cheer -= dt;
      if (this.foes0 && !this.cleared && !this.alive(1)) {
        // the last of the enemy is down: a cheer goes up, and the soldiers stand easy
        this.cleared = this.time; this.cheer = 6;
        for (const s of this.squads) this.halt(s);
        this.fx.push({ type: 'won' });
      }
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
    if (this.ai[s.team] && (s.think -= dt) <= 0) { s.think = 1 + this.rng() * 0.6; this.thinkAI(s); }

    let tx = s.x, tz = s.z, faceTo = null, storm = false;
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
      if (o.team === s.team || !o.units.length) continue;
      if (s.home && !this.nearCamp(o)) continue; // the camp's own do not go looking for trouble
      const d = Math.hypot(o.cx - s.cx, o.cz - s.cz);
      if (d > within) continue;
      const v = d + (score ? score(o, d) : 0);
      if (v < bd) { bd = v; best = o; }
    }
    return best;
  }

  // The enemy commander: hold until provoked or the wait is up, then pick sensible fights.
  thinkAI(s) {
    const st = STATS[s.kind];
    const near = this.nearestSquad(s);
    if (s.home) {
      if (!near) {
        // nobody within reach of the camp: back to the post
        const h = s.home;
        if (Math.hypot(s.x - h.x, s.z - h.z) > 0.3 && !(s.order === 'move' && s.dest && s.dest.x === h.x && s.dest.z === h.z)) this.move(s, h.x, h.z, h.dir);
        else if (s.order === 'attack' || s.order === 'charge') this.halt(s);
        return;
      }
      this.camp.alarm = Math.max(this.camp.alarm, this.time + 4);
    }
    if (!near) return;
    const nd = Math.hypot(near.cx - s.cx, near.cz - s.cz);
    if (!this.alarm[s.team] && this.time < this.aiDelay && nd > 7.5) return;
    this.alarm[s.team] = true;
    if (st.ranged) {
      // shoot at what is nearest; step back if it gets too close and there is someone to hide behind
      const t = this.nearestSquad(s, Infinity, (o) => (STATS[o.kind].ranged ? -1.5 : 0));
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
      let v = 0;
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

  // Whom a soldier fights: someone in reach of the line when holding, anyone
  // near once the squad is committed; archers pick a mark within range.
  pickFoe(u) {
    const s = u.squad, st = STATS[u.kind];
    let near = null, nd = Infinity;
    for (const o of this.live) {
      if (o.team === u.team || o.dead) continue;
      const d = Math.hypot(o.x - u.x, o.z - u.z);
      const v = d + o.attackers * 0.35 - (o.squad === s.target ? 0.5 : 0);
      if (v < nd) { nd = v; near = o; }
    }
    if (!near) return (u.mode = null);
    const d = Math.hypot(near.x - u.x, near.z - u.z);
    if (st.ranged && d > st.ranged.min) {
      if (s.order === 'move') return (u.mode = null);
      // a mark within range, by preference from the squad they were told to shoot
      let best = null, bs = Infinity;
      for (const o of this.live) {
        if (o.team === u.team || o.dead) continue;
        const od = Math.hypot(o.x - u.x, o.z - u.z);
        if (od > st.ranged.range || od < st.ranged.min) continue;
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
    return (st.reach || 0.74) + (st.mounted ? 0.22 : 0) + (STATS[foe.kind].mounted ? 0.22 : 0);
  }

  updateUnit(u, dt) {
    const s = u.squad, st = STATS[u.kind];
    u.hurt = Math.max(0, u.hurt - dt); u.block = Math.max(0, u.block - dt);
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
    u.atk = 0; u.charge = false;
    // back to the ranks
    const i = s.units.indexOf(u), p = this.slot(s, i);
    const d = Math.hypot(p.x - u.x, p.z - u.z);
    if (d > 0.05) {
      const sp = st.speed * (s.storm ? CHARGE : 1) * (d > 0.6 ? 1.2 : d > 0.25 ? 1 : 0.7);
      this.goTo(u, p.x, p.z, sp, dt, d);
      if (d < 0.25) this.face(u, s.dir, dt, 6);
    } else { this.face(u, s.dir, dt, 6); u.anim = 'idle'; }
  }

  face(u, dir, dt, rate) { u.dir += angDiff(dir, u.dir) * Math.min(1, dt * rate); }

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
      const a = live[i], ra = STATS[a.kind].mounted ? BODY.horse : BODY.foot;
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j];
        const dx = b.x - a.x, dz = b.z - a.z;
        if (dx > 1 || dx < -1 || dz > 1 || dz < -1) continue;
        const r = ra + (STATS[b.kind].mounted ? BODY.horse : BODY.foot), d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        const d = Math.sqrt(d2) || 1e-4, push = ((r - d) / d) * 0.5 * k;
        // riders shoulder men aside
        const wa = STATS[a.kind].mounted ? 0.3 : 1, wb = STATS[b.kind].mounted ? 0.3 : 1, sum = wa + wb;
        a.x -= dx * push * (2 * wa / sum); a.z -= dz * push * (2 * wa / sum);
        b.x += dx * push * (2 * wb / sum); b.z += dz * push * (2 * wb / sum);
      }
    }
    const bd = this.bounds;
    for (const u of live) { u.x = clamp(u.x, bd.x0 - 1, bd.x1 + 1); u.z = clamp(u.z, bd.z0 - 1, bd.z1 + 1); }
    // nobody is jostled into the river or through a wall
    if (this.paths) for (const u of live) if (!w.walkable(Math.floor(u.x), Math.floor(u.z)) && w.walkable(Math.floor(u.px), Math.floor(u.pz))) { u.x = u.px; u.z = u.pz; }
  }

  // How exposed the defender is to a blow from where the attacker stands: front, flank or rear.
  flank(u, foe) {
    const rel = Math.abs(angDiff(Math.atan2(u.x - foe.x, u.z - foe.z), foe.dir));
    return rel < 1.05 ? 1 : rel < 2.2 ? 1.45 : 1.9;
  }

  // A blow lands if a throw beats the odds: attack against armour, swung by where it comes from.
  strike(u, foe) {
    if (foe.dead) return;
    const st = STATS[u.kind], fs = STATS[foe.kind];
    const d = Math.hypot(foe.x - u.x, foe.z - u.z);
    if (d > this.reach(u, foe) + 0.3) return; // they stepped away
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

  wound(foe, by, knock, how) {
    foe.hp -= 1;
    foe.hurt = 0.5;
    const dx = foe.x - by.x, dz = foe.z - by.z, d = Math.hypot(dx, dz) || 1;
    if (knock && (!this.paths || this.w.walkable(Math.floor(foe.x + (dx / d) * knock), Math.floor(foe.z + (dz / d) * knock)))) { foe.x += (dx / d) * knock; foe.z += (dz / d) * knock; }
    this.alarm[foe.team] = true;
    if (this.camp && foe.squad.home) this.camp.alarm = Math.max(this.camp.alarm, this.time + 12); // the whole camp turns out
    if (foe.hp <= 0) {
      foe.dead = true; foe.deadT = 0; foe.anim = 'die'; foe.foe = null; foe.pace = 0;
      foe.fall = Math.atan2(dx, dz); // which way the blow threw them
      const s = foe.squad, i = s.units.indexOf(foe);
      if (i >= 0) s.units.splice(i, 1);
      s.cols = Math.max(1, Math.min(s.cols, s.units.length));
      this.losses[foe.team]++;
      this.fx.push({ type: 'death', x: foe.x, z: foe.z, kind: foe.kind, team: foe.team, how });
    } else this.fx.push({ type: 'hit', x: foe.x, z: foe.z, kind: foe.kind, how });
  }

  // An arrow or bolt in the air. It comes down where the mark is expected to be; whoever is there takes it.
  loose(u, foe) {
    const R = STATS[u.kind].ranged;
    const d = Math.hypot(foe.x - u.x, foe.z - u.z), dur = d / R.speed;
    const lead = foe.pace ? foe.pace * dur * 0.8 : 0, err = 0.1 + d * 0.035;
    const g = () => (this.rng() + this.rng() + this.rng() - 1.5) * 0.9;
    const tx = foe.x + Math.sin(foe.dir) * lead + g() * err, tz = foe.z + Math.cos(foe.dir) * lead + g() * err;
    this.shots.push({ kind: R.kind, team: u.team, by: u, x0: u.x, z0: u.z, x1: tx, z1: tz, t: 0, dur, arc: d * (R.kind === 'bolt' ? 0.06 : 0.13), dist: d, power: R.power, range: R.range });
    this.fx.push({ type: 'loose', x: u.x, z: u.z, kind: R.kind });
  }

  updateShots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const a = this.shots[i];
      a.t += dt;
      if (a.t < a.dur) continue;
      this.shots.splice(i, 1);
      let hit = null, hd = 0.4;
      for (const o of this.live) {
        if (o.dead || o.team === a.team) continue;
        const d = Math.hypot(o.x - a.x1, o.z - a.z1) - (STATS[o.kind].mounted ? 0.15 : 0);
        if (d < hd) { hd = d; hit = o; }
      }
      if (!hit) { this.fx.push({ type: 'stuck', x: a.x1, z: a.z1, kind: a.kind, dir: Math.atan2(a.x1 - a.x0, a.z1 - a.z0) }); continue; }
      const fs = STATS[hit.kind];
      // a shield only helps against what comes from the front
      const front = Math.abs(angDiff(Math.atan2(a.x0 - hit.x, a.z0 - hit.z), hit.dir)) < 1.2;
      const def = fs.def + (fs.shield && front ? 1 : 0);
      const p = clamp((a.power * (1 - 0.3 * (a.dist / a.range))) / (38 * def), 0.08, 0.9);
      if (this.rng() < p) this.wound(hit, a.by, 0.05, a.kind);
      else { hit.block = 0.4; this.fx.push({ type: 'block', x: hit.x, z: hit.z, steel: false, by: a.kind }); }
    }
  }
}
