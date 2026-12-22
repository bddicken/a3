// Seafaring. Shared simulation, like dragons.js: a ship is built on the slip of a shipyard, and once she is afloat she
// is a squad of one with the ordinary army orders. What is her own is how she goes about them. She keeps to water with
// room for her hull (see sea.js), gathers way slowly and comes round in a curve. Her guns stand along her sides, so
// she lays herself across whatever she is firing at. A cog has no guns: she carries soldiers, who go aboard and land
// over any beach she can lie off, and goods, which she fetches home from the quays of other islands.
import { N, GROUND, RES_NAMES } from './world.js';
import { STATS, canAttack } from './battle.js';
import { clamp } from './noise.js';
import { SHIPS, HULLS, BATTERY, WRECK, isShip, offHull } from './hulls.js';
import { chart, clearRun, offshore, perils, seaward, sound, strand, voyage, waterOf, waters } from './sea.js';

export { SHIPS, HULLS, BATTERY, WRECK, isShip, offHull };

const QUAY = 18; // goods an island's people will pile on their quay to wait for a ship
const NAMES = [
  ['Grey Heron', 'Saint Osric', 'Kittiwake', 'Good Hope', 'Marigold', 'Wayfarer', 'Evenstar', 'Sea Thrift', 'Blue Swift', 'Lantern', 'Dauntless', 'Lady of Acre', 'Storm Petrel', 'Harvest Home', 'Brave Tansy', 'North Star'],
  ['Red Tithe', 'Black Tern', 'Gallows Bird', 'Ember', 'Widowmaker', 'Carrion Crow', 'Iron Gull', 'Hard Bargain', 'Vulture', 'Burnt Oath', 'Reaver', 'Cold Harbour'],
];

const HALF = Math.PI / 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const facing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const gone = (o) => !o || o.dead || o.state === 'gone';
const LIE = { head: null, way: 0 }; // lying where she is
const team = (b) => b.team || 0;
const fleet = (B) => B.live.filter((u) => isShip(u.kind) && !u.dead);
const yards = (B, side) => B.w.buildings.filter((b) => b.def.ships && b.state === 'done' && team(b) === side && b.pier);

// What a ship has that a soldier has not (see Battle.addUnit).
export function fitOut(w, u) {
  const n = (w.christened ||= [0, 0]), list = NAMES[u.team];
  return { helm: 0, load: [0, 0], name: list[n[u.team]++ % list.length], hitT: -99 };
}

// ------------------------------------------------------------- the shipyard ----

// A place near a berth for a ship to lie at anchor, clear of the berth, of the slip and of whoever is there already.
function roadstead(B, u, p) {
  const w = B.w, st = HULLS[u.kind], m = waters(w, st.clear), mine = waterOf(w, u.x, u.z, st.clear), c = chart(w), b = B.bounds;
  const taken = fleet(B).filter((o) => o !== u).flatMap((o) => (o.squad.dest ? [o, o.squad.dest] : [o]));
  const sn = Math.sin(p.dir), cs = Math.cos(p.dir);
  let best = null, bd = Infinity;
  for (let z = Math.max(0, Math.floor(p.berth.z - 12)); z <= Math.min(N - 1, p.berth.z + 12); z++)
    for (let x = Math.max(0, Math.floor(p.berth.x - 12)); x <= Math.min(N - 1, p.berth.x + 12); x++) {
      const px = x + 0.5, pz = z + 0.5, i = z * N + x, d = Math.hypot(px - p.berth.x, pz - p.berth.z);
      if (m[i] !== mine || c.piers[i] || d < 4 || d + Math.hypot(px - u.x, pz - u.z) * 0.3 >= bd) continue;
      if (px < b.x0 || px > b.x1 || pz < b.z0 || pz > b.z1) continue;
      if (p.slip) { const dx = px - p.slip.x, dz = pz - p.slip.z, out = dx * sn + dz * cs; if (out < 11 && Math.abs(dx * cs - dz * sn) < 2.6) continue; } // (the way a new hull will come)
      if (taken.some((o) => Math.hypot(o.x - px, o.z - pz) < 4.2)) continue;
      bd = d + Math.hypot(px - u.x, pz - u.z) * 0.3; best = { x: px, z: pz };
    }
  return best;
}

// The hull in hand goes on with the shipwright at the yard and all her timber and iron brought. Then the shores are
// knocked away and she goes down the slip. (An enemy yard has its own timber. Whose hull comes next there is for the
// level to say: see layDown. She joins the ships of the camp that the yard belongs to, `b.camp`.)
export function tendShipyard(w, b, dt) {
  const B = w.battle, job = SHIPS[b.making];
  b.active = !!job && !!b.pier?.slip && !w.lost && (!!b.team || (b.staffed && !Object.keys(w.engineLacks(b)).length));
  if (!b.active || (b.work += dt) < job.time) return;
  const kind = b.making, at = b.pier.slip, sn = Math.sin(at.dir), cs = Math.cos(at.dir), from = HULLS[kind].len / 2 + 0.35;
  if (!b.team) for (const [r, n] of Object.entries(job.cost)) b.inp[r] -= n;
  b.work = 0; b.making = null; b.active = false;
  const s = B.addSquad(team(b), kind, 1, at.x + sn * from, at.z + cs * from, at.dir, 1), u = s.units[0];
  B.live.push(u);
  s.order = 'launch'; s.yard = b; u.slide = from;
  w.sfx('launch', u.x, u.z);
  if (!b.team) w.sfx('voice', b.cx, b.cz, { mood: 'cheer', delay: 2.4 });
  if (b.team) {
    if (b.camp) { s.camp = b.camp; s.home = { x: u.x, z: u.z, dir: at.dir }; b.camp.n0 = (b.camp.n0 || 0) + 1; B.foes0++; }
    return;
  }
  w.ships = (w.ships || 0) + 1;
  (w.launched ||= {})[kind] = (w.launched[kind] || 0) + 1;
  w.note(`The ${u.name} goes down the slip: ${kind === 'cog' ? 'a cog, to carry soldiers or goods' : `a ${HULLS[kind].name.toLowerCase()}, armed and manned`}`, u.x, u.z, 'good');
}
export function layDown(b, kind) {
  if (gone(b) || b.making) return false;
  b.making = kind; b.work = 0;
  return true;
}
function slideOut(B, s, u, dt) {
  const at = s.yard?.pier?.slip;
  if (!at || u.slide > 7) {
    const p = at && roadstead(B, u, s.yard.pier);
    s.order = 'hold'; s.yard = null; u.slide = null; // (afloat: she takes orders now)
    if (p) B.move(s, p.x, p.z);
    if (p && s.home) { s.home.x = p.x; s.home.z = p.z; }
    return;
  }
  u.pace = Math.min(HULLS[u.kind].speed * 1.1, u.pace + dt * (0.35 + u.slide * 0.16));
  u.slide += u.pace * dt;
  u.x = at.x + Math.sin(at.dir) * u.slide; u.z = at.z + Math.cos(at.dir) * u.slide; u.dir = at.dir;
}

// Lying by a shipyard of her own side with nobody firing at her, a ship is put right again (once a second).
export function mend(B, s) {
  const u = s.units[0];
  if (u.hp >= u.maxHp || B.time - u.hitT < 6 || Math.abs(u.pace) > 0.3) return;
  if (!yards(B, s.team).some((b) => far(u, b.pier.berth) < 7.5)) return;
  if ((u.restT = (u.restT || 0) + 1) >= 2) { u.restT = 0; u.hp = Math.min(u.maxHp, u.hp + (u.maxHp > 40 ? 2 : 1)); }
}
// Home to the nearest shipyard for that.
export function refit(B, s) {
  const u = s.units[0], yard = yards(B, s.team).sort((a, b) => far(u, a.pier.berth) - far(u, b.pier.berth))[0];
  if (!yard) return false;
  if (far(u, yard.pier.berth) < 7) { B.halt(s); return true; }
  const p = roadstead(B, u, yard.pier);
  if (!p) return false;
  B.move(s, p.x, p.z);
  return true;
}

// ---------------------------------------------------------------- sailing ----

// The next point to steer for on the way to (x, z): the place itself if there is open water all the way.
function course(B, u, x, z, dt) {
  const w = B.w, clear = HULLS[u.kind].clear, shy = perils(w, u.team);
  if (clearRun(w, u.x, u.z, x, z, clear, shy)) { u.route = null; return { x, z, last: true }; }
  let r = u.route;
  if (!r || Math.hypot(r.x - x, r.z - z) > 1.5 || (r.age += dt) > 6) r = u.route = { x, z, age: 0, path: voyage(w, u.x, u.z, x, z, clear, shy) || voyage(w, u.x, u.z, x, z, clear * 0.62, shy) || [] }; // (by a narrower way than she likes, if there is no other)
  const p = r.path;
  while (p.length > 1 && Math.hypot(p[0].x - u.x, p[0].z - u.z) < 1.1) p.shift();
  let k = 0;
  while (k + 1 < p.length && k < 12 && clearRun(w, u.x, u.z, p[k + 1].x, p[k + 1].z, clear, shy)) k++;
  if (k) p.splice(0, k);
  return p.length ? { x: p[0].x, z: p[0].z, last: p.length === 1 } : { x, z, last: true };
}

// Is there the water for her to come about under way, round to that side (1: the way angles grow) by `turn` radians?
function swings(B, u, side, turn) {
  const st = HULLS[u.kind], r = (st.speed * 0.34) / (st.turn * 0.62), cx = u.x + side * r * Math.cos(u.dir), cz = u.z - side * r * Math.sin(u.dir);
  for (let a = 0.6; a < turn + 0.6; a += 0.6) {
    const d = u.dir + side * Math.min(a, turn), x = cx - side * r * Math.cos(d), z = cz + side * r * Math.sin(d);
    if (sound(B.w, x, z) < st.beam * 0.5 + 0.3 || sound(B.w, x + Math.sin(d) * st.len * 0.45, z + Math.cos(d) * st.len * 0.45) < st.beam * 0.3 + 0.2) return false;
  }
  return true;
}
// Another ship in the way, with `d` still to go: the heading that takes her past on the nearer side, if there is the
// water for it. (One that is going the same way is followed, and one that lies where she is making for is no hindrance.)
function giveWay(B, u, head, d) {
  const st = HULLS[u.kind];
  let near = null, gap = Infinity;
  for (const o of fleet(B)) {
    const g = far(o, u), T = HULLS[o.kind];
    if (o === u || g >= gap || g > Math.min(d - 1.5, (st.len + T.len) / 2 + 2.5) || o.squad.order === 'launch' || (o.pace > 0.5 && Math.cos(o.dir - head) > 0.4)) continue;
    const brg = facing(u, o), off = wrap(brg - head), lie = Math.abs(Math.sin(o.dir - brg)), room = st.beam / 2 + (lie * T.len) / 2.4 + ((1 - lie) * T.beam) / 2 + 0.45;
    if (Math.abs(off) < 1.3 && Math.abs(Math.sin(off)) * g < room) { near = { brg, off, turn: Math.asin(Math.min(0.97, room / g)) }; gap = g; }
  }
  if (!near) return head;
  const side = near.off >= 0 ? -1 : 1;
  for (const s of [side, -side]) { const h = wrap(near.brg + s * near.turn); if (roomy(B, u, h)) return h; }
  return head;
}
// The heading and the way to have on her to get to (x, z), slowing in good time. `there` once she lies on the spot.
function make(B, u, x, z, dt) {
  const st = HULLS[u.kind], d = Math.hypot(x - u.x, z - u.z);
  if (d < 0.4) return { head: null, way: 0, there: true };
  const p = course(B, u, x, z, dt), head = giveWay(B, u, facing(u, p), d), off = wrap(head - u.dir), turn = Math.abs(off);
  let way = p.last ? clamp(d / (st.speed * 1.6), 0.2, 1) : 1;
  // (she keeps way on her as she comes about, where there is the room for it, and turns on her heel where there is not, or
  // rather than circle the spot she is making for)
  if (turn > 0.5) way *= Math.max(swings(B, u, off < 0 ? -1 : 1, turn) ? 0.34 : 0.05, 1 - (turn - 0.5) * 0.85);
  if (d < 2.4 && turn > 0.45) way = Math.min(way, 0.1);
  return { head, way, there: false };
}

// In to a berth or a beach: up to it from astern, so that she lies along the shore when she gets there. The last of it
// she is warped in rather than sailed, sideways as much as forward and coming round as she goes. (Where the shore will
// not let her lie quite as she should, what counts as `there` is taken less strictly the longer she is about it.)
function dock(B, u, at, dt) {
  let L = u.lie;
  if (!L || L.x !== at.x || L.z !== at.z) L = u.lie = { x: at.x, z: at.z, dir: Math.cos(at.dir - facing(u, at)) >= 0 ? at.dir : wrap(at.dir + Math.PI), in: far(u, at) < 0.5 };
  if (!L.in) {
    const ax = at.x - Math.sin(L.dir) * 2.7, az = at.z - Math.cos(L.dir) * 2.7;
    if (Math.hypot(ax - u.x, az - u.z) < 1 || !clearRun(B.w, at.x, at.z, ax, az, HULLS[u.kind].clear * 0.85) || (far(u, at) < 4 && Math.abs(wrap(facing(u, at) - L.dir)) < 0.45)) L.in = true;
    else return { ...make(B, u, ax, az, dt), there: false };
  }
  const d = far(u, at), turn = Math.abs(wrap(L.dir - u.dir));
  if (L.there) return { head: null, way: 0, there: true };
  if (d > 2.4) return { ...make(B, u, at.x, at.z, dt), there: false };
  const k = Math.min(1, (Math.min(0.62, 0.12 + d * 0.6) * dt) / (d || 1)), slack = 0.1 + Math.max(0, (L.t = (L.t || 0) + dt) - 4) * 0.12;
  u.x += (at.x - u.x) * k; u.z += (at.z - u.z) * k;
  L.there = d < slack && turn < slack && u.pace < 0.2;
  return { head: L.dir, way: 0, there: L.there };
}

// Helm and sail. `head`: the heading wanted (null: as she goes), `way`: how much of her speed (less than nothing: astern).
function sail(B, u, head, way, dt) {
  const w = B.w, st = HULLS[u.kind], s = u.squad;
  const rate = st.turn * (0.42 + 0.58 * Math.min(1, Math.abs(u.pace) / st.speed)), want = head == null ? 0 : clamp(wrap(head - u.dir) * 2.4, -rate, rate);
  u.helm += clamp(want - u.helm, -st.turn * 2 * dt, st.turn * 2 * dt);
  u.dir = wrap(u.dir + u.helm * dt);
  // (shot half to pieces, she is slower)
  const full = st.speed * (s.order === 'charge' ? 1.15 : 1) * (0.7 + 0.3 * Math.min(1, (2 * u.hp) / u.maxHp));
  // (and with land close ahead she takes the way off her)
  const reach = way < 0 ? -st.len * 0.5 : st.len * 0.5 + u.pace * 0.9, shoal = sound(w, u.x + Math.sin(u.dir) * reach, u.z + Math.cos(u.dir) * reach) < 0.3;
  u.pace += clamp(full * (shoal ? clamp(way, -0.15, 0.3) : way) - u.pace, -st.speed * (shoal ? 1.1 : 0.55) * dt, st.speed * 0.42 * dt);
  let x = u.x + Math.sin(u.dir) * u.pace * dt, z = u.z + Math.cos(u.dir) * u.pace * dt;
  // Bow, middle and stern are each kept off the land.
  for (const o of [0.4, 0, -0.4]) {
    const px = x + Math.sin(u.dir) * o * st.len, pz = z + Math.cos(u.dir) * o * st.len, short = st.beam * (o ? 0.3 : 0.5) + (o ? 0.15 : 0.3) - sound(w, px, pz);
    if (short <= 0) continue;
    const out = seaward(w, px, pz), k = Math.min(1, dt * 7) * Math.min(short, 1.5);
    x += out.x * k; z += out.z * k;
    if (o) u.dir = wrap(u.dir + ((out.x * Math.cos(u.dir) - out.z * Math.sin(u.dir)) * Math.sign(o) * k) / (st.len * 0.4));
  }
  const p = B.clampPoint(x, z);
  u.x = p.x; u.z = p.z;
}

// Hulls do not pass through one another. The lighter gives way more; neither is shoved ashore.
export function fendOff(B, dt) {
  const list = fleet(B).filter((u) => u.squad.order !== 'launch'), k = Math.min(1, dt * 5);
  const spine = (u, t) => ({ x: u.x + Math.sin(u.dir) * HULLS[u.kind].len * 0.38 * t, z: u.z + Math.cos(u.dir) * HULLS[u.kind].len * 0.38 * t });
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], A = HULLS[a.kind], C = HULLS[b.kind];
      if (far(a, b) > (A.len + C.len) / 2 + 0.6) continue;
      let gap = Infinity, nx = 0, nz = 0;
      for (const [p, q, sg] of [[a, b, 1], [b, a, -1]])
        for (const t of [-1, -0.5, 0, 0.5, 1]) {
          const o = spine(p, t), Q = HULLS[q.kind], sn = Math.sin(q.dir), cs = Math.cos(q.dir), along = clamp((o.x - q.x) * sn + (o.z - q.z) * cs, -Q.len * 0.38, Q.len * 0.38);
          const dx = q.x + sn * along - o.x, dz = q.z + cs * along - o.z, d = Math.hypot(dx, dz);
          if (d < gap) { gap = d; nx = sg * (dx / (d || 1)); nz = sg * (dz / (d || 1)); }
        }
      const short = (A.beam + C.beam) / 2 + 0.2 - gap;
      if (short <= 0) continue;
      if (gap < 1e-3) { nx = Math.cos(a.id); nz = Math.sin(a.id); }
      const ma = A.len * A.beam * (a.moored ? 6 : 1), mb = C.len * C.beam * (b.moored ? 6 : 1);
      for (const [u, sg, share] of [[a, -1, mb / (ma + mb)], [b, 1, ma / (ma + mb)]]) {
        const x = u.x + nx * sg * short * share * k, z = u.z + nz * sg * short * share * k;
        if (sound(B.w, x, z) > HULLS[u.kind].beam * 0.5) { const p = B.clampPoint(x, z); u.x = p.x; u.z = p.z; }
      }
    }
  for (const u of list) { u.squad.x = u.squad.cx = u.x; u.squad.z = u.squad.cz = u.z; }
}

// ----------------------------------------------------------------- orders ----

const TASKS = { hold: lieTo, move: passage, attack: fight, charge: fight, raze: bombardment, board: takeOn, land: putIn, haul: run };

export function sailShip(B, u, dt) {
  const s = u.squad;
  u.load[0] = Math.max(0, u.load[0] - dt); u.load[1] = Math.max(0, u.load[1] - dt);
  u.gangT = Math.max(0, (u.gangT || 0) - dt);
  if (s.order === 'launch') slideOut(B, s, u, dt);
  else {
    const idle = B.over || B.w.lost;
    u.moored = false; // (alongside a berth or a beach, with the plank out: the tasks that take her there say so)
    const o = idle ? LIE : (TASKS[s.order] || lieTo)(B, s, u, dt);
    if (u.moored) u.pace = u.helm = 0; else sail(B, u, o.head, o.way, dt);
    if (!idle) { gunnery(B, u, dt); bowmen(B, u, dt); }
  }
  s.x = s.cx = u.x; s.z = s.cz = u.z; s.dir = u.dir;
  u.anim = Math.abs(u.pace) > 0.15 ? 'sail' : 'idle';
}

// Lying to: she only swings to bring her guns to bear on an enemy who comes within reach of them.
function lieTo(B, s, u) {
  const G = HULLS[u.kind].guns, foe = G && mark(B, u, G.range);
  return foe ? { head: across(u, foe), way: 0 } : LIE;
}
function passage(B, s, u, dt) {
  const p = s.dest;
  u.lie = null;
  if (!p) { B.halt(s); return LIE; }
  const m = make(B, u, p.x, p.z, dt), d = far(u, p);
  // (whether she is getting anywhere: the shore can hold her off from a place that is close in to it)
  const g = s.log && s.log.to === p ? s.log : (s.log = { to: p, x: u.x, z: u.z, t: 0, still: 0 });
  if ((g.t += dt) >= 1) { g.still = Math.hypot(u.x - g.x, u.z - g.z) < 0.1 ? g.still + 1 : 0; g.x = u.x; g.z = u.z; g.t = 0; }
  // (there, or as near as the shore will let her come, or as the ships that got there first leave room for)
  if (m.there || (g.still > 1 && d < 3) || (d < 5 && fleet(B).some((o) => o !== u && o.team === u.team && o.squad.order !== 'move' && far(o, p) < d && far(o, u) < (HULLS[o.kind].len + HULLS[u.kind].len) / 2 + 0.5))) { s.log = null; B.halt(s); }
  else if (g.off > 0 || g.still > 2) return standOut(B, u, g, dt);
  return m;
}
// Held fast on the way somewhere, with no room to come about: out astern if that is where the way lies, or else out
// from the shore, until there is room.
function standOut(B, u, g, dt) {
  if (!(g.off > 0)) {
    const p = course(B, u, g.to.x, g.to.z, 0), out = seaward(B.w, u.x, u.z);
    g.off = 9; g.still = 0;
    if ((g.tries = (g.tries || 0) + 1) > 4) { B.halt(u.squad); return LIE; } // (there is no getting there)
    g.astern = Math.cos(facing(u, p) - u.dir) < 0;
    g.head = g.astern ? wrap(facing(u, p) + Math.PI) : Math.atan2(out.x, out.z);
  }
  g.off -= dt;
  if (g.off < 6 && sound(B.w, u.x, u.z) > HULLS[u.kind].len * 0.42) { g.off = 0; u.route = null; }
  return { head: g.head, way: g.astern ? -0.55 : 0.5 };
}

// The heading that puts a mark square on whichever side is nearer to facing it.
function across(u, o) {
  const brg = facing(u, o), side = wrap(brg - u.dir) >= 0 ? 1 : -1;
  return wrap(brg - side * HALF);
}
// Is there water to sail in that way, for a few lengths ahead?
function roomy(B, u, head) {
  const st = HULLS[u.kind], b = B.bounds;
  for (const d of [1.4, 2.8, 4.2]) {
    const x = u.x + Math.sin(head) * d, z = u.z + Math.cos(head) * d;
    if (sound(B.w, x, z) < st.clear * 0.8 || x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false;
  }
  return true;
}

function fight(B, s, u, dt) {
  const G = HULLS[u.kind].guns, t = s.target;
  u.lie = null;
  if (!G || !t || !t.units.length) {
    const next = G && B.nearestSquad(s, G.range + 2);
    if (next) s.target = next; else B.halt(s);
    return LIE;
  }
  const foe = t.units.reduce((a, o) => (!a || far(o, u) < far(a, u) ? o : a), null);
  if (!isShip(foe.kind)) return standOff(B, s, u, foe.x, foe.z, 0, dt);
  // Another ship: up to her, and then round her, a good gun's length off, with one side always towards her.
  const d = far(u, foe), brg = facing(u, foe), want = G.range * (s.order === 'charge' ? 0.36 : 0.6);
  if (d > G.range || !clearRun(B.w, u.x, u.z, foe.x, foe.z, 0.3)) return make(B, u, foe.x, foe.z, dt);
  if (!u.tack || (u.tackT -= dt) <= 0) { u.tack = wrap(brg - u.dir) >= 0 ? 1 : -1; u.tackT = 3.5; }
  const close = clamp((d - want) / want, -0.95, 0.95), best = brg - u.tack * (HALF - close * 0.95);
  for (const a of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) if (roomy(B, u, best + a)) return { head: wrap(best + a), way: close < -0.4 ? 0.95 : 0.7 };
  u.tack = -u.tack; u.tackT = 3.5; // (no sea room on this hand: about, and round the other way)
  const out = seaward(B.w, u.x, u.z);
  return { head: out.x || out.z ? Math.atan2(out.x, out.z) : wrap(u.dir + Math.PI), way: 0.4 };
}

// At something on land: to the nearest water its guns can reach it from, and there she lies across from it.
function standOff(B, s, u, x, z, size, dt) {
  const G = HULLS[u.kind].guns, reach = G.range * 0.88 + size, at = { x, z };
  if (far(u, at) <= reach) return { head: across(u, at), way: 0 };
  let p = u.spot;
  if (!p || Math.hypot(p.mx - x, p.mz - z) > 1.5 || (p.t -= dt) <= 0) p = u.spot = { ...(firingSpot(B, u, x, z, reach) || { none: true }), mx: x, mz: z, t: 5 };
  if (p.none) { B.halt(s); return LIE; }
  return make(B, u, p.x, p.z, dt);
}
// (null if no water she can sail to is near enough)
export function firingSpot(B, u, x, z, reach = HULLS[u.kind].guns.range * 0.88) {
  const w = B.w, st = HULLS[u.kind], m = waters(w, st.clear), mine = waterOf(w, u.x, u.z, st.clear), b = B.bounds;
  let best = null, bd = Infinity;
  for (let tz = Math.max(0, Math.floor(z - reach)); tz <= Math.min(N - 1, z + reach); tz++)
    for (let tx = Math.max(0, Math.floor(x - reach)); tx <= Math.min(N - 1, x + reach); tx++) {
      const px = tx + 0.5, pz = tz + 0.5, d = Math.hypot(px - x, pz - z);
      if (m[tz * N + tx] !== mine || d > reach - 0.3 || px < b.x0 || px > b.x1 || pz < b.z0 || pz > b.z1) continue;
      const v = Math.hypot(px - u.x, pz - u.z) - d * 0.5;
      if (v < bd) { bd = v; best = { x: px, z: pz }; }
    }
  return best;
}
const girth = (b) => Math.min(b.w, b.h) / 2;
// Can a ship get within gunshot of a building at all?
export function inGunshot(B, s, b) { const u = s.units[0]; return !!(u && HULLS[u.kind]?.guns && firingSpot(B, u, b.cx, b.cz, HULLS[u.kind].guns.range * 0.88 + girth(b))); }
function bombardment(B, s, u, dt) {
  const b = s.prey;
  if (!HULLS[u.kind].guns || gone(b) || B.w.lost) { B.halt(s); return LIE; }
  return standOff(B, s, u, b.cx, b.cz, girth(b), dt);
}

// --------------------------------------------------------------- the guns ----

// Whom a ship or a battery fires at when nobody says: another ship before anybody on land, and then the nearest.
// (`ok`: only these. An enemy nobody has seen yet, in the fog of war, is left alone.)
function mark(B, u, range, ok = null) {
  const w = B.w, mine = team(u);
  let best = null, bd = Infinity;
  for (const o of B.live) {
    if (o.team === mine || o.dead || o.flyY != null) continue;
    const ship = isShip(o.kind), d = Math.hypot(o.x - u.x, o.z - u.z) - (ship ? HULLS[o.kind].beam / 2 : 0);
    if (d > range || (!mine && !w.seenAt(Math.floor(o.x), Math.floor(o.z))) || (ok && !ok(o))) continue;
    const v = d - (ship ? 30 : 0) - (o.squad === u.squad?.target ? 60 : 0);
    if (v < bd) { bd = v; best = o; }
  }
  return best;
}
const bears = (u, x, z, side, G, size) => Math.hypot(x - u.x, z - u.z) <= G.range + size && Math.abs(wrap(facing(u, { x, z }) - u.dir - (side ? HALF : -HALF))) < G.arc;

// (load[0] is the larboard side's, load[1] the starboard's: seconds until its guns are ready again)
function gunnery(B, u, dt) {
  const st = HULLS[u.kind], G = st.guns, v = u.salvo;
  if (!G) return;
  if (v) {
    for (v.t -= dt; v.n > 0 && v.t <= 0; v.t += G.gap) {
      v.n--;
      const along = ((v.n + 0.5) / G.n - 0.5) * st.len * 0.52, over = (v.side ? 1 : -1) * st.beam * 0.5, sn = Math.sin(u.dir), cs = Math.cos(u.dir);
      if (!gone(v.at)) v.last = v.at;
      fire(B, u, u.team, u.x + sn * along + cs * over, u.z + cs * along - sn * over, G.h, v.last, G, u.id);
    }
    if (v.n <= 0) u.salvo = null;
    return;
  }
  if ((u.lookT = (u.lookT || 0) - dt) > 0) return;
  u.lookT = 0.2;
  const b = u.squad.order === 'raze' && !gone(u.squad.prey) ? u.squad.prey : null;
  for (const side of [0, 1]) {
    if (u.load[side] > 0) continue;
    const at = b && bears(u, b.cx, b.cz, side, G, girth(b)) ? b : mark(B, u, G.range, (o) => bears(u, o.x, o.z, side, G, isShip(o.kind) ? HULLS[o.kind].beam / 2 : 0));
    if (!at) continue;
    u.salvo = { side, n: G.n, t: 0, at, last: at };
    u.load[side] = G.period * (0.92 + B.rng() * 0.16);
    return;
  }
}

// One gun is fired: from (x0, z0) at a ship, a soldier or a building. The ball comes down where the mark is expected to be.
function fire(B, by, side, x0, z0, h0, o, G, ship = null) {
  const g = () => (B.rng() + B.rng() + B.rng() - 1.5) * 0.9, st = o.squad ? STATS[o.kind] : null;
  let x = o.cx ?? o.x, z = o.cz ?? o.z;
  if (st) {
    const on = (o.pace || 0) * (Math.hypot(x - x0, z - z0) / G.speed) + (st.naval ? (B.rng() - 0.5) * st.len * 0.55 : 0);
    x += Math.sin(o.dir) * on; z += Math.cos(o.dir) * on;
  } else { x += (B.rng() - 0.5) * o.w * 0.6; z += (B.rng() - 0.5) * o.h * 0.6; }
  const err = G.err * (0.3 + 0.7 * Math.min(1, Math.hypot(x - x0, z - z0) / G.range));
  x += g() * err; z += g() * err;
  const d = Math.hypot(x - x0, z - z0);
  B.shots.push({
    kind: 'ball', team: side, by, x0, z0, h0, x1: x, z1: z, h1: st ? (st.naval ? 0.2 + st.beam * 0.12 : 0.25) : 0.7, t: 0, dur: d / G.speed, arc: 0.1 + d * 0.03, dist: d, range: G.range, power: 0,
    dmg: G.dmg, wreck: G.wreck, prey: st ? null : o,
  });
  B.fx.push({ type: 'cannon', x: x0, z: z0, y: h0, dir: Math.atan2(x - x0, z - z0), ship });
}

// A ball comes down: into a ship's side, on a building, among soldiers, or in the sea.
export function ballFalls(B, a) {
  const w = B.w, x = a.x1, z = a.z1, dir = Math.atan2(x - a.x0, z - a.z0), tx = Math.floor(x), tz = Math.floor(z);
  for (const o of B.live) {
    if (o.dead || o.team === a.team || !isShip(o.kind) || offHull(o, x, z) > 0.16) continue;
    B.fx.push({ type: 'crash', x, z, dir, ship: o.id });
    B.wound(o, a.by, 0, 'ball', a.dmg);
    return;
  }
  const near = a.prey && a.prey.state !== 'gone' && Math.hypot(Math.max(a.prey.x - x, x - a.prey.x - a.prey.w, 0), Math.max(a.prey.z - z, z - a.prey.z - a.prey.h, 0)) < 0.45 ? a.prey : null;
  const b = near || w.buildingAt(tx, tz);
  if (!b && w.inb(tx, tz) && w.ground[tz * N + tx] === GROUND.WATER) { B.fx.push({ type: 'splash', x, z }); return; }
  const theirs = b && team(b) !== a.team;
  if (theirs) w.hit(b, a.wreck);
  B.fx.push({ type: 'smash', x, z, hit: !!theirs, b: theirs ? b : null, dir, ball: true });
  for (const o of B.live) if (!o.dead && o.flyY == null && !isShip(o.kind) && o.team !== a.team && Math.hypot(o.x - x, o.z - z) < 0.75 && B.rng() < 0.6) B.wound(o, a.by, 0.25, 'ball', 2);
}

// A shore battery's two guns, one after the other, at whatever ship of the other side's is nearest.
export function battery(B, b, dt) {
  const G = b.def.shoot;
  if (b.shots2) {
    if ((b.shotT -= dt) > 0) return;
    b.shots2 = false;
    if (!gone(b.aimAt)) aimed(B, b, b.aimAt, 1);
    b.shotT = G.period * (0.9 + B.rng() * 0.2);
    return;
  }
  if ((b.shotT = (b.shotT ?? 1) - dt) > 0) return;
  const foe = mark(B, { x: b.cx, z: b.cz, team: team(b) }, G.range, (o) => isShip(o.kind));
  if (!foe) { b.shotT = 0.35; b.aimAt = null; return; }
  b.aimAt = foe; b.shots2 = true; b.shotT = G.gap;
  aimed(B, b, foe, -1);
}
function aimed(B, b, foe, hand) {
  const dir = (b.aim = Math.atan2(foe.x - b.cx, foe.z - b.cz)), sn = Math.sin(dir), cs = Math.cos(dir);
  fire(B, { x: b.cx, z: b.cz }, team(b), b.cx + sn * 0.75 + cs * 0.32 * hand, b.cz + cs * 0.75 - sn * 0.32 * hand, B.w.footY(b) + b.def.shoot.h, foe, b.def.shoot);
}

// One of ours is hit: word of it is sent once, and not again until she has been left in peace for a while.
export function struck(B, u) {
  if (!u.team && u.hp > 0 && B.time - u.hitT > 25) B.w.note(`The ${u.name} is under fire`, u.x, u.z, 'warn');
  u.hitT = B.time;
}
// She goes down, and everybody aboard with her.
export function founder(B, u) {
  const lost = crew(u), w = B.w;
  B.losses[u.team] += lost;
  (w.sunk ||= [0, 0])[u.team]++;
  B.fx.push({ type: 'sink', x: u.x, z: u.z, dir: u.dir, kind: u.kind, team: u.team, ship: u.id });
  const name = HULLS[u.kind].name.toLowerCase();
  w.note(u.team ? `Their ${name}, the ${u.name}, is sunk${lost ? ` with ${lost} aboard` : ''}` : `The ${u.name} has gone down${lost ? ` with ${lost} soldiers aboard` : ''}`, u.x, u.z, u.team ? 'good' : 'bad');
}

// ------------------------------------------------------------- passengers ----

const place = (kind) => (STATS[kind].engine ? 4 : STATS[kind].mounted ? 2 : 1);
export const crew = (u) => (u?.aboard || []).reduce((n, g) => n + g.units.length, 0);
export const placesLeft = (u) => (HULLS[u.kind]?.room || 0) - (u.aboard || []).reduce((n, g) => n + g.units.length * place(g.kind), 0);
export const cargo = (u) => Object.values(u?.cargo || {}).reduce((a, n) => a + n, 0);
export const canBoard = (kind) => !STATS[kind].naval && !STATS[kind].flying;

// (whoever goes aboard is out of the world until they land: nobody can see them, shoot at them or give them orders)
function stow(B, u, o, from) {
  const w = B.w, g = (u.aboard ||= []).find((g) => g.kind === o.kind && g.from === from.id) || (u.aboard.push({ kind: o.kind, from: from.id, cols: from.cols, units: [] }), u.aboard[u.aboard.length - 1]);
  const i = w.units.indexOf(o), k = from.units.indexOf(o);
  if (i >= 0) { w.units.splice(i, 1); (w.removed ||= []).push(o.id); }
  if (k >= 0) from.units.splice(k, 1);
  from.cols = Math.max(1, Math.min(from.cols, from.units.length));
  o.squad = null; o.foe = null; o.way = null; o.rk = null; o.dead = true; o.deadT = 0; // (out of everybody's reckoning, as the fallen are, until he is ashore again)
  g.units.push(o);
}

// What one of our ships would do about whatever has been pointed at while she is chosen: `foe`, a squad of the other
// side's; `b`, a building of either; or else a spot on the map (`wet`: it is water). Null if it is nothing to her.
// (For the pointer to say so beforehand, as well as for the click itself: see signal. It asks nothing of the world, so
// that a display which has only been told what is aboard her can work it out too.)
export function purpose(s, { foe = null, b = null, wet = true }) {
  const u = s.units[0], st = HULLS[s.kind];
  if (!u || s.order === 'launch') return null;
  if (foe) return canAttack(s.kind, foe.kind) ? 'attack' : null;
  if (b && team(b)) return st.guns ? 'raze' : crew(u) ? 'land' : null;
  if (b?.def.quay && st.hold) return 'haul';
  if (b?.def.ships) return cargo(u) ? 'unload' : u.hp < u.maxHp ? 'refit' : null; // (nothing for her to do there: the click is for the yard)
  return b ? null : !wet && crew(u) ? 'land' : 'sail';
}
// She is told to see to it. '' if she will, and otherwise why she cannot, for the player to be told.
function bid(B, s, { foe, b, x, z, storm }) {
  const w = B.w, tx = Math.floor(x), tz = Math.floor(z), wet = !w.inb(tx, tz) || w.ground[tz * N + tx] === GROUND.WATER;
  switch (purpose(s, { foe, b, wet })) {
    case 'attack': B.attack(s, foe, storm); return '';
    case 'raze': if (!inGunshot(B, s, b)) return 'Her guns cannot reach that from the water'; B.raze(s, b); return '';
    case 'haul': return haul(B, s, b) ? '' : 'There is no way round to that quay by sea';
    case 'unload': return unload(B, s) ? '' : 'There is no shipyard to land her cargo at';
    case 'refit': return refit(B, s) ? '' : 'There is no shipyard to make for';
    case 'land': return landAt(B, s, x, z) ? '' : 'There is no beach there that she can land on';
    case 'sail': B.move(s, x, z); return s.order === 'move' ? '' : 'She cannot get there by sea';
    default: return 'There is nothing for her to do there';
  }
}
// The same signal to several ships at once: each does whatever it means to her. (Warships keep the places they have to
// one another, drawn in where they lie far apart.) False, and the player is told why, if none of them can do it.
export function signal(B, list, { foe = null, b = null, x, z, storm = false }) {
  const war = foe || b ? [] : list.filter((s) => HULLS[s.kind].guns), n = war.length || 1;
  const mx = war.reduce((a, s) => a + s.cx, 0) / n, mz = war.reduce((a, s) => a + s.cz, 0) / n, k = Math.min(1, 5 / (Math.max(0, ...war.map((s) => Math.hypot(s.cx - mx, s.cz - mz))) || 1));
  let why = '', heard = false;
  for (const s of list) {
    const on = war.includes(s) ? k : 0, no = bid(B, s, { foe, b, x: x + (s.cx - mx) * on, z: z + (s.cz - mz) * on, storm });
    s.stand = null;
    if (no) why ||= no; else heard = true;
  }
  if (!heard && why) B.w.note(why, x, z, 'warn');
  return heard;
}
// Would this squad go aboard that ship, if it were told to?
export const boards = (s, ship) => !!ship?.units.length && ship.team === s.team && canBoard(s.kind) && placesLeft(ship.units[0]) > 0 && ship.order !== 'launch';

// Soldiers are told to go aboard: they make for the beach where she can take them off, and she comes in to meet them.
export function embark(B, list, u) {
  list = list.filter((s) => s.team === u.team && s.units.length && canBoard(s.kind));
  if (!list.length || u.dead || placesLeft(u) <= 0 || u.squad.order === 'launch') return false;
  const cs = u.squad, big = list.reduce((a, s) => (s.units.length > a.units.length ? s : a));
  let at = cs.order === 'board' && cs.strand;
  if (!at) at = beach(B, u, big.cx, big.cz);
  if (!at) return false;
  if (cs.order !== 'board') { B.halt(cs); cs.order = 'board'; cs.strand = at; }
  for (const s of list) { B.halt(s); s.order = 'board'; s.ship = u; s.stand = null; }
  return true;
}
const beach = (B, u, x, z) => strand(B.w, u, x, z, HULLS[u.kind].clear, { side: u.team, bounds: B.bounds, taken: (px, pz) => fleet(B).some((o) => o !== u && (Math.hypot(o.x - px, o.z - pz) < 2.6 || (o.squad.strand && (o.squad.order === 'land' || o.squad.order === 'board') && Math.hypot(o.squad.strand.x - px, o.squad.strand.z - pz) < 3.4))) });

function takeOn(B, s, u, dt) {
  const m = dock(B, u, s.strand, dt);
  u.moored = m.there; u.plank = m.there ? shoreSide(u, s.strand) : 0;
  if (placesLeft(u) <= 0 || !B.squads.some((o) => o.order === 'board' && o.ship === u && o.units.length)) B.halt(s);
  return m;
}
// which hand the shore is on
const shoreSide = (u, at) => (wrap(Math.atan2(at.lx - u.x, at.lz - u.z) - u.dir) >= 0 ? 1 : -1);

// One of a squad that is going aboard: down to the beach, and up the plank when it is his turn.
export function climb(B, u, dt) {
  const s = u.squad, ship = s.ship, at = ship?.squad?.strand;
  if (gone(ship) || ship.squad.order !== 'board' || !at) { B.halt(s); return; }
  const d = Math.hypot(at.lx - u.x, at.lz - u.z), st = STATS[u.kind];
  u.atk = 0; u.charge = false;
  if (ship.moored && (d < 1.7 || offHull(ship, u.x, u.z) < 1.5)) {
    if (placesLeft(ship) < place(u.kind)) { B.halt(s); return; }
    if (ship.gangT <= 0) { ship.gangT = 0.2 * place(u.kind); B.fx.push({ type: 'hop', x: u.x, z: u.z, ship: ship.id, kind: u.kind, team: u.team, on: true }); stow(B, ship, u, s); return; }
  }
  if (d > (ship.moored ? 0.5 : 1.3 + (u.id % 5) * 0.35)) B.goTo(u, at.lx, at.lz, st.speed * 1.1, dt, d);
  else { B.face(u, facing(u, ship), dt, 6); u.anim = 'idle'; }
}

// Everybody aboard is to be put ashore for (x, z): over whichever beach leaves them the shortest walk.
export function landAt(B, s, x, z) {
  const u = s.units[0];
  if (!u || !crew(u) || s.order === 'launch') return false;
  const at = beach(B, u, x, z);
  if (!at) return false;
  B.halt(s);
  s.order = 'land'; s.strand = at; s.onward = { x, z };
  return true;
}
function putIn(B, s, u, dt) {
  const at = s.strand, m = dock(B, u, at, dt), w = B.w;
  u.moored = m.there; u.plank = m.there ? shoreSide(u, at) : 0;
  if (!m.there || u.gangT > 0) return m;
  const g = u.aboard?.[0];
  if (!g) { ashore(B, s); B.halt(s); return m; }
  const o = g.units.shift(), ix = at.lx - at.x, iz = at.lz - at.z, il = Math.hypot(ix, iz) || 1, was = w.side;
  u.gangT = 0.22 * place(g.kind);
  w.side = u.team;
  if (!g.squad) {
    // each squad falls in again a few steps up the beach, the first in the middle and the others to either side
    const n = (s.landed ||= []).length, off = n ? (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 3 : 0, p = B.openNear(at.lx + (ix / il) * 2.4 - (iz / il) * off, at.lz + (iz / il) * 2.4 + (ix / il) * off);
    const size = g.units.length + 1;
    g.squad = B.addSquad(u.team, g.kind, 0, p.x, p.z, Math.atan2(ix, iz), Math.max(1, Math.min(g.cols, size)));
    g.squad.size = size;
    if (s.raid) { g.squad.raid = { ...s.raid }; g.squad.wave = s.wave; }
    s.landed.push(g.squad);
  }
  const jx = at.lx + (B.rng() - 0.5) * 0.7, jz = at.lz + (B.rng() - 0.5) * 0.7, ok = w.walkable(Math.floor(jx), Math.floor(jz));
  Object.assign(o, { x: ok ? jx : at.lx, z: ok ? jz : at.lz, dir: Math.atan2(ix, iz), squad: g.squad, dead: false, foe: null, mode: null, atk: 0, pace: 0, path: null, nav: 'none' });
  w.side = was;
  g.squad.units.push(o); w.units.push(o); B.live.push(o);
  B.fx.push({ type: 'hop', x: o.x, z: o.z, ship: u.id, kind: o.kind, team: o.team, on: false });
  if (!g.units.length) u.aboard.shift();
  return m;
}
// (the last of them is over the side: on they go, abreast)
function ashore(B, s) {
  const to = s.onward, list = (s.landed || []).filter((n) => n.units.length);
  s.landed = null;
  if (!to || s.raid) return;
  const at = s.strand, dir = Math.atan2(to.x - at.lx, to.z - at.lz), far2 = Math.hypot(to.x - at.lx, to.z - at.lz) > 2.5;
  list.forEach((n, i) => { const off = (i - (list.length - 1) / 2) * 3.4; if (far2) B.move(n, to.x + Math.cos(dir) * off, to.z - Math.sin(dir) * off, dir); });
}

// Archers aboard a cog shoot over her side at whoever comes near.
function bowmen(B, u, dt) {
  for (const g of u.aboard || []) {
    const R = STATS[g.kind].ranged;
    if (!R || R.siege || (g.t = (g.t ?? 1) - dt) > 0) continue;
    g.t = R.period / Math.min(g.units.length, 8);
    const foe = mark(B, u, R.range - 0.5);
    if (!foe) { g.t = 0.4; continue; }
    const o = g.units[(B.rng() * g.units.length) | 0], a = (B.rng() - 0.5) * HULLS[u.kind].len * 0.6;
    o.x = u.x + Math.sin(u.dir) * a; o.z = u.z + Math.cos(u.dir) * a;
    B.loose(o, foe);
    B.shots[B.shots.length - 1].h0 = 0.75;
  }
}

// ------------------------------------------------------------------ goods ----

// A cog on a run: out to a quay for what is waiting on it, home to the nearest shipyard with it, and out again, for
// as long as nobody tells her otherwise.
export function haul(B, s, q) {
  const u = s.units[0];
  if (!u || !HULLS[u.kind]?.hold || !q?.def.quay || !q.pier || team(q) !== s.team || s.order === 'launch') return false;
  if (!voyage(B.w, u.x, u.z, q.pier.berth.x, q.pier.berth.z, HULLS[u.kind].clear)) return false;
  B.halt(s);
  s.order = 'haul'; s.quay = q; s.leg = cargo(u) >= HULLS[u.kind].hold ? 'home' : 'out'; s.t = 0;
  return true;
}
// Home with whatever is aboard, and no further.
export function unload(B, s) {
  const u = s.units[0];
  if (!u || !cargo(u) || !yards(B, s.team).length) return false;
  B.halt(s);
  s.order = 'haul'; s.quay = null; s.leg = 'home'; s.t = 0;
  return true;
}
// Another ship lying in a berth that is wanted. One of ours with nothing to do there is sent out to anchor.
function occupied(B, u, p) {
  const o = fleet(B).find((o) => o !== u && far(o, p.berth) < 2.6);
  if (o && o.team === u.team && o.squad.order === 'hold') { const r = roadstead(B, o, p); if (r) B.move(o.squad, r.x, r.z); }
  return !!o;
}
function run(B, s, u, dt) {
  const w = B.w, st = HULLS[u.kind], home = s.leg === 'home' || s.leg === 'unload';
  let b = s.quay;
  if (home) {
    if (gone(s.yard) || s.leg === 'home') s.yard = yards(B, s.team).sort((a, c) => far(u, a.pier.berth) - far(u, c.pier.berth))[0] || null;
    b = s.yard;
  }
  if (gone(b)) {
    if (home) w.note(`The ${u.name} has a cargo and no shipyard to land it at`, u.x, u.z, 'warn');
    B.halt(s);
    return LIE;
  }
  const p = b.pier;
  // (somebody else is alongside: she waits her turn a little way off)
  if (far(u, p.berth) < 7 && far(u, p.berth) > 2.6 && occupied(B, u, p)) return LIE;
  const m = dock(B, u, p.berth, dt);
  if (!m.there) return m;
  u.moored = true;
  if (s.leg === 'out') { s.leg = 'load'; s.t = 0.6; }
  else if (s.leg === 'home') { s.leg = 'unload'; s.t = 0.6; }
  if ((s.t -= dt) > 0) return m;
  const hold = (u.cargo ||= {});
  if (s.leg === 'load') {
    s.t = 0.5;
    // whatever there is most of, one at a time
    let res = null;
    for (const r in b.inp) if (b.inp[r] > (res ? b.inp[res] : 0)) res = r;
    if (res) { b.inp[res]--; hold[res] = (hold[res] || 0) + 1; w.sfx('drop', u.x, u.z); s.wait = 0; }
    else if ((s.wait = (s.wait || 0) + 0.5) > 5 && cargo(u)) s.leg = 'home'; // (nothing more has come down for a while: home with what there is)
    if (cargo(u) >= st.hold) s.leg = 'home';
  } else {
    const res = Object.keys(hold).find((r) => hold[r] > 0);
    if (!res) { u.cargo = null; s.leg = 'out'; if (!s.quay) B.halt(s); return m; }
    s.t = 0.4;
    hold[res]--;
    // (what the shipyard itself is waiting for it keeps; the carriers fetch the rest from the jetty)
    if (w.engineLacks(b)[res]) b.inp[res]++; else { b.out[res] = (b.out[res] || 0) + 1; b.outRes[res] ||= 0; }
    (w.landed ||= {})[res] = (w.landed[res] || 0) + 1;
    w.sfx('drop', u.x, u.z);
    if (!cargo(u)) { u.cargo = null; s.leg = 'out'; w.events.push({ type: 'unloaded' }); if (!s.quay || gone(s.quay)) B.halt(s); }
  }
  return m;
}
// What she has aboard, in words.
export const cargoWords = (u) => Object.entries(u?.cargo || {}).filter(([, n]) => n > 0).map(([r, n]) => `${n} ${RES_NAMES[r].toLowerCase()}`).join(', ');

// An island's own people. Their workshops are kept supplied from one another first (whichever was brought something
// longest ago before the rest); whatever none of them works with goes down to the quay, to wait there for a ship.
export function porters(w) {
  for (const q of w.buildings) {
    if (!q.def.quay || q.state !== 'done' || q.team) continue;
    const isle = w.buildings.filter((b) => b.isle === q.id && b !== q && b.state === 'done' && !(b.cutOff > w.time)), ready = (b, r) => (b.out[r] || 0) - (b.outRes[r] || 0);
    let held = 0;
    for (const r in q.inp) held += q.inp[r] + q.incoming[r];
    for (const u of w.units) {
      if (u.isle !== q.id || u.kind !== 'carrier' || u.task) continue;
      let src = null, dst = q, res = null, most = 0;
      for (const b of isle)
        for (const r of b.def.in || []) {
          if (b.inp[r] + b.incoming[r] >= 2 || (src && (b.fed || 0) >= (dst.fed || 0))) continue;
          const from = isle.find((o) => o !== b && ready(o, r) > 0);
          if (from) { src = from; dst = b; res = r; }
        }
      if (src) dst.fed = w.time;
      if (!src && held < QUAY) {
        for (const b of isle) for (const r in b.out) if (r !== 'horse' && ready(b, r) > most && !isle.some((o) => o.def.in?.includes(r))) { most = ready(b, r); src = b; res = r; }
        if (src) held++;
      }
      if (!src) break;
      w.assign(u, src, { b: dst }, res);
    }
  }
}

// --------------------------------------------------------- left to himself ----

// A ship of ours with no orders goes for an enemy ship that comes close, and afterwards back to where she lay.
export function guardShip(B, s) {
  const G = HULLS[s.kind].guns;
  if (s.order !== 'hold' || !G) return;
  const near = B.nearestSquad(s, G.range + 1.5, (o) => (isShip(o.kind) ? 0 : 1e6));
  if (near && isShip(near.kind) && near.units.some((o) => B.w.seenAt(Math.floor(o.x), Math.floor(o.z)))) {
    const stand = s.stand || { x: s.x, z: s.z };
    B.attack(s, near);
    s.stand = stand;
  } else if (s.stand) {
    const p = s.stand;
    if (Math.hypot(p.x - s.cx, p.z - s.cz) > 2.5) { B.move(s, p.x, p.z); s.stand = p; } else s.stand = null;
  }
}

// Whom an enemy captain goes for: a ship she can make out from her masthead, so long as going after it does not take
// her far from her own waters, or else somebody ashore whom her guns can reach from where she is. (With her camp
// roused she looks further. Whoever she is after already she does not easily let go.)
const LOOKOUT = 11.5;
function chase(B, s) {
  const u = s.units[0], G = HULLS[s.kind].guns, posts = s.home ? s.beat || [[s.home.x, s.home.z]] : null, roused = s.home && B.campOf(s)?.alarm > B.time ? 1.6 : 1;
  let best = null, bd = Infinity;
  for (const o of B.squads) {
    if (!G || o.team === s.team || !o.units.length || !canAttack(s.kind, o.kind)) continue;
    const ship = isShip(o.kind), on = (o === s.target ? 1.35 : 1) * roused, d = Math.hypot(o.cx - u.x, o.cz - u.z);
    if (d > (ship ? LOOKOUT * on : G.range)) continue;
    if (posts && !posts.some(([x, z]) => Math.hypot(o.cx - x, o.cz - z) < (s.home.leash || 11) * on)) continue;
    const v = d - (ship ? 8 : 0) - (o === s.target ? 3 : 0);
    if (v < bd) { bd = v; best = o; }
  }
  return best;
}

// An enemy captain. A ship with a station (`home`) keeps to the waters round it, or to its beat ([x, z] points, gone
// round in turn); one that is raiding lands the soldiers she has aboard, or lies off and fires on what stands along
// the shore; and when her business is done she sails away.
export function captain(B, s) {
  const u = s.units[0], G = HULLS[s.kind].guns, w = B.w;
  if (s.order === 'launch' || s.order === 'land') return;
  if (s.away) {
    if (far(u, s.away) < 2.5) leave(B, s);
    else if (s.order !== 'move') B.move(s, s.away.x, s.away.z);
    return;
  }
  const near = chase(B, s);
  if (near) {
    if (near !== s.target || (s.order !== 'attack' && s.order !== 'charge')) B.attack(s, near);
    if (s.home) { const c = B.campOf(s); if (c) c.alarm = Math.max(c.alarm, B.time + 4); }
    return;
  }
  if (s.order === 'attack' || s.order === 'charge') B.halt(s);
  if (s.raid) {
    if (w.lost) return;
    if (crew(u)) { if (!landAt(B, s, s.raid.x, s.raid.z) && s.order !== 'move') B.move(s, s.raid.x, s.raid.z); return; }
    if (!G || (s.raid.until && B.time > s.raid.until)) { s.away = away(B, u); return; }
    if (s.order === 'raze' && !gone(s.prey)) return;
    // what to fire on: the guns that could fire back first, then whatever is nearest to where she was sent (a quay
    // she spares, and the goods on it: nobody could build it again)
    const list = w.buildings.filter((b) => team(b) !== s.team && !b.def.wall && !b.def.quay).map((b) => [Math.hypot(b.cx - s.raid.x, b.cz - s.raid.z) + far(u, { x: b.cx, z: b.cz }) * 0.3 - (b.def.battery ? 9 : 0) + (b === w.store ? 8 : 0), b]).sort((a, b) => a[0] - b[0]);
    for (const [, b] of list.slice(0, 8)) if (inGunshot(B, s, b)) { B.raze(s, b); s.raid.until ??= B.time + (s.raid.stay || 110); return; }
    // (nothing there that she can reach: she looks in all the same, and is not there for ever)
    if (s.order !== 'move' && Math.hypot(s.raid.x - u.x, s.raid.z - u.z) > 4) B.move(s, s.raid.x, s.raid.z);
    s.raid.until ??= B.time + (s.raid.stay || 110);
    return;
  }
  if (s.beat && s.order === 'hold') { s.beatAt = ((s.beatAt ?? -1) + 1) % s.beat.length; B.move(s, ...s.beat[s.beatAt]); return; }
  const h = s.home;
  if (h && !s.beat && s.order === 'hold' && Math.hypot(u.x - h.x, u.z - h.z) > 2) B.move(s, h.x, h.z);
}
// (over the horizon: the nearest edge of the map that she can sail to)
function away(B, u) {
  const b = B.bounds, w = B.w, clear = HULLS[u.kind].clear, from = u.squad.from || u;
  const list = [[from.x, from.z], [b.x0, u.z], [b.x1, u.z], [u.x, b.z0], [u.x, b.z1]].map(([x, z]) => offshore(w, x, z, clear, u, Infinity, b)).filter(Boolean);
  return list.sort((p, q) => edgeway(b, p) * 3 + far(p, u) - edgeway(b, q) * 3 - far(q, u))[0] || { x: u.x, z: u.z };
}
const edgeway = (b, p) => Math.min(p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z);
function leave(B, s) {
  const u = s.units[0], w = B.w, i = w.units.indexOf(u);
  if (i >= 0) { w.units.splice(i, 1); (w.removed ||= []).push(u.id); }
  u.dead = true; s.units = [];
}

// ------------------------------------------------------------- set-up ----

// Ships of either side that are there from the start, or that come later: [kind, x, z, facing, passengers].
// `passengers`: [kind, men, files] each. Returns their squads.
export function flotilla(B, side, list) {
  const w = B.w, out = [];
  for (const [kind, x, z, dir = 0, riders = []] of list) {
    const p = offshore(w, x, z, HULLS[kind].clear, null, 12, B.bounds) || { x, z };
    const s = B.addSquad(side, kind, 1, p.x, p.z, dir, 1);
    for (const [k, n, cols = 4] of riders) {
      const t = { id: B.nextSquad++, team: side, kind: k, units: [], x: p.x, z: p.z, dir, cols: Math.min(cols, n) };
      for (let i = 0; i < n; i++) stow(B, s.units[0], B.addUnit(t, p.x, p.z), t);
    }
    out.push(s);
  }
  B.live = w.units.filter((u) => u.squad && !u.dead);
  return out;
}
// An enemy ship on station, counted with a camp of theirs: her captain keeps within its leash.
export function station(B, camp, kind, x, z, dir = 0, beat = null) {
  const [s] = flotilla(B, 1, [[kind, x, z, dir]]);
  s.home = { x: s.x, z: s.z, dir }; s.camp = camp;
  if (beat) s.beat = beat;
  camp.n0 = (camp.n0 || 0) + 1; B.foes0++;
  return s;
}
// A raid by sea on (to.x, to.z), sailing in from `from`: [kind, passengers] for each ship.
export function descent(B, list, from, to, { wave = null, stay = 0 } = {}) {
  if (!wave) { wave = { id: B.waves.length, n: 0, at: B.time }; B.waves.push(wave); }
  const dir = facing(from, to), rx = Math.cos(dir), rz = -Math.sin(dir);
  const all = flotilla(B, 1, list.map(([kind, riders], i) => { const off = (i - (list.length - 1) / 2) * 4.6; return [kind, from.x + rx * off, from.z + rz * off, dir, riders]; }));
  for (const s of all) {
    s.raid = { x: to.x, z: to.z, stay }; s.wave = wave.id; s.from = { x: s.x, z: s.z };
    const n = 1 + crew(s.units[0]);
    wave.n += n; B.foes0 += n;
  }
  return wave;
}
