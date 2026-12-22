// What the levels are put together from: the shapes their land is built up out of, and the things a level sets
// out at its start (a village, its people, an enemy camp, seams of ore) or sends against the player as it goes.
// (Levels III to X; the first two were written into world.js before there were this many.)
import { fbm, lerp, smoothstep, clamp } from '../noise.js';
import { Battle } from '../battle.js';
import { descent } from '../ships.js';
import { N, RES, SEAMS, GROUND, BUILDINGS, CASTLE_GROUP } from '../world.js';

export { fbm, lerp, smoothstep, clamp };

// ------------------------------------------------------------------ land ----

// How far a point is from the nearest edge of the map (raggedly, so that nothing follows the edge in a ruled line).
export const edge = (w, x, z, rag = 5) => Math.min(x, z, N - x, N - z) + (fbm(w.nH, x * 0.2, z * 0.2 + 90, 2) - 0.5) * rag;
// Inland country runs on past the edge of the map, rising into the hills that close it in.
export const rim = (w, x, z, height = 1.5, reach = 10) => (1 - smoothstep(1.5, reach, edge(w, x, z))) * height;
// How far a point is from a line between two others, and from a path through several.
export function seg(x, z, x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(x - x0 - dx * t, z - z0 - dz * t);
}
export function path(x, z, pts) {
  let d = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) d = Math.min(d, seg(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
  return d;
}
// A ridge along a path: `height` at its crest, falling away to nothing `width` tiles to either side, its crest
// line broken into summits and saddles.
export function ridge(w, x, z, pts, width, height, rough = 0.35) {
  const k = 1 - smoothstep(0, width, path(x, z, pts));
  return k * height * (1 - rough + rough * 2 * fbm(w.nR, x * 0.11 + 5, z * 0.11 + 8, 2));
}
// What makes high ground into crags: sharp crests and gullies, more of them the higher the ground (`m`, the height
// of the hills at this spot before they are roughened; nothing is added below `from`).
export function crags(w, x, z, m, from = 1.6, amount = 1) {
  const k = smoothstep(from, from + 2.2, m);
  if (k <= 0) return 0;
  const crest = 1 - Math.abs(2 * fbm(w.nR, x * 0.19 + 41, z * 0.19 + 17, 3) - 1); // (a ridged noise: creases where it folds)
  return k * amount * ((crest - 0.55) * 2.6 + (fbm(w.nR, x * 0.47 + 9, z * 0.47 + 3, 2) - 0.5) * 1.5);
}
// A pond or a tarn: how far out into it a spot is (nothing on dry land, one in the middle). No two are alike and
// none is round: noise pulls the outline about, and it can lie longer one way than the other (`long`, turned by `turn`).
export function pool(w, x, z, cx, cz, r, { long = 1, turn = 0, warp = 0.55 } = {}) {
  const wx = x + rag(w, x + cx, z, 0.17) * r * warp, wz = z + rag(w, z + cz, x + 50, 0.17) * r * warp;
  const dx = wx - cx, dz = wz - cz, c = Math.cos(turn), sn = Math.sin(turn);
  return 1 - smoothstep(0.5, 1, Math.hypot((dx * c + dz * sn) / long, (dz * c - dx * sn) * long) / r);
}
// A little unevenness for the line where one kind of ground gives way to another.
export const rag = (w, x, z, f = 0.3) => fbm(w.nR, x * f + 13, z * f + 29, 2) - 0.5;
// Is a tile inside any of these rounds? ([x, z, radius] each: the village green, a camp, a seam of ore)
export const within = (list, x, z) => list.some(([cx, cz, r]) => Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < r);
// A tree of the kind that grows here: pines on the heights and in their own stands, broadleaves elsewhere.
export function tree(w, x, z, rng, pine = false) {
  const p = pine || fbm(w.nR, x * 0.07 + 30, z * 0.07, 2) > 0.58;
  w.addTree(x, z, p ? 'pine' : w.species(x, z, rng()), 1, true);
}

// ------------------------------------------------------------- the start ----

export const ALL_GOODS = null; // (a level that offers everything leaves the stores board to the game)
const BASICS = ['Basics', ['woodcutter', 'sawmill', 'quarry', 'farm']];
// The build menu as it grows from level to level.
export const MENU = {
  leather: [BASICS, ['Food', ['mill', 'bakery', 'pigfarm', 'butcher', 'fishery', 'inn']], ['Workshops', ['tannery', 'weaponshop', 'armorshop']], ['Town', ['school', 'barracks']]],
  iron: [BASICS, ['Food', ['mill', 'bakery', 'pigfarm', 'butcher', 'fishery', 'inn']], ['Mining', ['coalmine', 'ironmine', 'smelter']],
    ['Workshops', ['tannery', 'weaponshop', 'armorshop', 'weaponsmith', 'armorsmith']], ['Town', ['school', 'barracks']]],
  towers: [BASICS, ['Food', ['mill', 'bakery', 'pigfarm', 'butcher', 'vineyard', 'fishery', 'inn']], ['Mining', ['coalmine', 'ironmine', 'smelter']],
    ['Workshops', ['tannery', 'weaponshop', 'armorshop', 'weaponsmith', 'armorsmith']], ['Town', ['school', 'barracks', 'watchtower']]],
  all: [BASICS, ['Food', ['mill', 'bakery', 'pigfarm', 'butcher', 'vineyard', 'fishery', 'inn']], ['Mining', ['coalmine', 'ironmine', 'goldmine', 'smelter', 'mint']],
    ['Workshops', ['tannery', 'weaponshop', 'armorshop', 'weaponsmith', 'armorsmith', 'stables']], ['Town', ['school', 'barracks', 'watchtower', 'market', 'townhall']]],
};
export const FOOT = ['militia', 'axeman', 'spearman', 'bowman', 'swordsman', 'pikeman', 'crossbowman'];
// (and with the castle: walls, gates, towers, the keep, the palace and the chapel; and the siege workshop, where
// what breaks a castle is made)
Object.defineProperty(MENU, 'castle', { get: () => [...MENU.all.map(([name, list]) => (name === 'Workshops' ? [name, [...list, 'siegeshop']] : [name, list])), CASTLE_GROUP] }); // (looked up when a level asks: world.js is still being read when this file is)

// What is in the storehouse, what can be built, and which soldiers the barracks knows.
export function begin(w, { stock, build, goods, soldiers }) {
  for (const r of RES) w.stock[r] = 0;
  Object.assign(w.stock, stock);
  if (build) w.buildGroups = build;
  if (goods) w.resGroups = goods;
  if (soldiers) w.soldierKinds = soldiers;
}

// The village as it stands at the start: streets ([x0, z0, x1, z1]), the storehouse, and the other buildings.
export function village(w, { streets = [], store, buildings = [] }) {
  for (const s of streets) w.street(...s);
  w.store = w.found('storehouse', store[0], store[1]);
  const out = {};
  for (const [type, x, z] of buildings) {
    const b = w.found(type, x, z);
    if (b) (out[type] ||= []).push(b);
  }
  // (work is in hand as the level opens, so that there is something to see before the first order is given)
  if (out.sawmill) out.sawmill[0].inp.log = 2;
  if (out.inn) out.inn[0].inp.bread = 2;
  return out;
}

// Carriers and builders, standing about the storehouse.
export function folk(w, carriers, builders) {
  const s = w.store;
  const around = (x, z, r) => w.randomWalkableNear(x, z, r) || { x: s.ex, z: s.ez };
  for (let i = 0; i < carriers; i++) { const p = around(s.ex + (i % 2 ? 4 : -3), s.ez + 1, 3); w.spawn('carrier', p.x + 0.5, p.z + 0.5).dir = w.rng() * 6; }
  for (let i = 0; i < builders; i++) { const p = around(s.ex + 1, s.ez + 2, 2); w.spawn('builder', p.x + 0.5, p.z + 0.5).dir = w.rng() * 6; }
}

// A seam of coal, iron or gold in the ground round (cx, cz): mines of that kind can stand only on it.
export function seam(w, kind, cx, cz, r) {
  w.seams = true;
  const k = SEAMS.indexOf(kind);
  for (let z = Math.floor(cz - r - 1); z <= cz + r + 1; z++)
    for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      if (!w.inb(x, z) || w.ground[w.idx(x, z)] >= GROUND.WATER) continue;
      if (Math.hypot(x + 0.5 - cx, z + 0.5 - cz) + rag(w, x, z, 0.5) * 1.6 > r) continue;
      w.clearTile(x, z);
      w.oreAt[w.idx(x, z)] = k;
    }
}

// Something set down on a tile that is neither a building nor a growing thing (see camp.js for what there is).
export function prop(w, kind, x, z, rot = 0) {
  if (!w.inb(x, z) || w.propAt[w.idx(x, z)] || w.ground[w.idx(x, z)] >= GROUND.WATER) return;
  w.clearTile(x, z);
  w.propAt[w.idx(x, z)] = 1;
  w.props.push({ id: w.nextId++, kind, x, z, rot });
}

// ------------------------------------------------------------- castles ----

// The tiles from one to another, each a step to one of the eight next door: how a run of wall is laid.
export function tilesBetween(a, b) {
  const out = [];
  let x = a[0], z = a[1];
  const dx = Math.abs(b[0] - x), dz = Math.abs(b[1] - z), sx = Math.sign(b[0] - x), sz = Math.sign(b[1] - z);
  let err = dx - dz;
  for (let guard = 0; guard < 200; guard++) {
    out.push([x, z]);
    if (x === b[0] && z === b[1]) break;
    const e2 = 2 * err;
    if (e2 > -dz) { err -= dz; x += sx; }
    if (e2 < dx) { err += dx; z += sz; }
  }
  return out;
}
// A piece of a castle standing finished at exactly (x, z), ours or (`team` 1) the enemy's: the ground is cleared
// for it, and nothing is asked about what was there. (Where the tile is water or crag, nothing is put up.)
export function fort(w, type, x, z, team = 0) {
  const def = BUILDINGS[type];
  for (let dz = 0; dz < def.h; dz++)
    for (let dx = 0; dx < def.w; dx++) {
      const tx = x + dx, tz = z + dz;
      if (!w.inb(tx, tz) || w.ground[w.idx(tx, tz)] >= GROUND.WATER || w.bld[w.idx(tx, tz)]) return null;
    }
  for (let dz = -1; dz <= def.h; dz++)
    for (let dx = -1; dx <= def.w; dx++) {
      const tx = x + dx, tz = z + dz, inside = dx >= 0 && dz >= 0 && dx < def.w && dz < def.h;
      if (!w.inb(tx, tz)) continue;
      if (inside || def.w > 1) w.clearTile(tx, tz);
      if (inside && !def.gate) { w.road[w.idx(tx, tz)] = 0; w.fieldAt[w.idx(tx, tz)] = 0; }
    }
  return w.addBuilding(type, x, z, true, team);
}
// A curtain wall through `corners` ([x, z] tiles, in order; back to the first again unless `closed` is false),
// with gates and wall towers at the tiles named. Great towers and the keep are put up first (see `fort`): the wall
// runs up to whatever already stands in its way and on from the other side.
export function curtain(w, corners, { team = 0, closed = true, gates = [], towers = [] } = {}) {
  const at = (list, x, z) => list.some(([gx, gz]) => gx === x && gz === z);
  const pts = closed ? [...corners, corners[0]] : corners, out = [];
  for (let i = 0; i + 1 < pts.length; i++)
    for (const [x, z] of tilesBetween(pts[i], pts[i + 1])) {
      if (w.buildingAt(x, z)) continue;
      const b = fort(w, at(gates, x, z) ? 'gate' : at(towers, x, z) ? 'walltower' : 'wall', x, z, team);
      if (b) out.push(b);
    }
  return out;
}

// The fighting side of a level: our soldiers are the player's to command, the enemy's keep to their camps or come
// raiding as the level has it.
export function war(w, opts = {}) {
  return (w.battle = new Battle(w, {
    skirmish: true, army: [[], []], ai: [false, true], aiDelay: 0,
    bounds: { x0: 2.5, x1: N - 2.5, z0: 2.5, z1: N - 2.5 },
    ...opts.battle,
  }));
}

// Something afloat: it stands on the water, not on a tile (nothing walks there to be in its way).
export function afloat(w, kind, x, z, rot = 0) { w.props.push({ id: w.nextId++, kind, x: Math.floor(x), z: Math.floor(z), rot, afloat: true }); }
// People of our own side on another island: their workshops, their carriers, and the quay they bring down what they
// make to, where it waits for a ship (see ships.js). `stock`: what is lying on the quay already. Nobody at home builds
// there or fetches anything from there on foot.
export function outpost(w, { quay, buildings = [], streets = [], carriers = 3, stock = {} }) {
  for (const s of streets) w.street(...s);
  const q = fort(w, 'quay', ...quay);
  if (!q) return null;
  q.isle = q.id;
  Object.assign(q.inp, stock);
  for (const [type, x, z] of buildings) { const b = w.found(type, x, z); if (b) b.isle = q.id; }
  for (let i = 0; i < carriers; i++) {
    const p = w.randomWalkableNear(q.ex, q.ez + 1, 2) || { x: q.ex, z: q.ez }, u = w.spawn('carrier', p.x + 0.5, p.z + 0.5);
    u.isle = q.id; u.dir = w.rng() * 6;
  }
  return q;
}
// A landmark too big for one tile (a ring of old stones, a ruin): the ground round it is kept clear as well.
export function landmark(w, kind, x, z, rot = 0, r = 2) {
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (w.inb(x + dx, z + dz) && Math.hypot(dx, dz) <= r + 0.3) w.clearTile(x + dx, z + dz);
  prop(w, kind, x, z, rot);
}

// An enemy camp at (x, z), its open side turned towards `face` (0 looks south, a quarter turn east): tents in an
// arc behind the fire, the standard, stakes to either side of the way in, and the garrison drawn up before the fire.
// `garrison`: [kind, men, files, place across the camp, place in front of the fire] for each squad.
export function camp(w, { x, z, face = 0, name = 'Camp', leash = 9, tents = 4, stakes = 2, kind = 'axeman', spoils = null, freed = null }, garrison) {
  const B = w.battle, c = B.addCamp({ x, z, leash, alarm: 0, name, kind, n0: 0, spoils, freed, face }); // (`kind`: whose picture stands for the camp among the goals)
  const cs = Math.cos(face), sn = Math.sin(face);
  const at = (dx, dz) => [x + dx * cs + dz * sn, z - dx * sn + dz * cs];
  const put = (kind, dx, dz, rot = 0) => { const [px, pz] = at(dx, dz); prop(w, kind, Math.floor(px), Math.floor(pz), rot + face); };
  put('fire', 0, -2); put('standard', 0, -4);
  for (let i = 0; i < tents; i++) {
    // (the first five in one arc, any more in a second one behind it)
    const row = i < 5 ? 0 : 1, n = row ? tents - 5 : Math.min(tents, 5), k = row ? i - 5 : i;
    const a = n > 1 ? (k / (n - 1) - 0.5) * (row ? 2.0 : 2.3) : 0, R = row ? 7.6 : 4.7;
    put('tent', Math.sin(a) * R, -2 - Math.cos(a) * R * (row ? 0.95 : 0.7) - (Math.abs(a) < 0.2 ? 1.6 : 0), -a * 0.45);
  }
  for (let i = 0; i < stakes; i++) for (const sd of [-1, 1]) put('stakes', sd * (4 + i), 5, -sd * (0.1 + i * 0.15));
  put('supplies', -5, 0, 0.4); put('supplies', 5, 0, -0.6);
  for (const [kind, n, cols, dx, dz] of garrison) { const [px, pz] = at(dx, dz); B.post(1, kind, n, px, pz, face, cols, c); }
  return c;
}

// (`spoils`: goods that are the village's once the camp has fallen, { good: so many }; `freed`: captives held there
// who take up arms for whoever breaks it, [kind, men, files] each)

// Soldiers of our own who are there from the start: [kind, men, files, x, z, facing].
export function army(w, list) {
  for (const [kind, n, cols, x, z, dir = Math.PI] of list) w.battle.addSquad(0, kind, n, x, z, dir, cols);
  w.battle.live = w.units.filter((u) => u.squad && !u.dead);
}

// Nothing is known of the country beyond what the village (or the army) can see from where it stands.
export function fog(w, opts) {
  if (opts.fog === false) return;
  w.seen = new Uint8Array(N * N);
  w.look();
}

// ----------------------------------------------------------- as it goes ----

const RES_WORDS = { gold: 'gold', bread: 'bread', sausage: 'sausages', wine: 'wine', fish: 'fish', iron: 'iron', coal: 'coal', plank: 'planks', stone: 'stone', leather: 'leather',
  axe: 'axes', spear: 'spears', bow: 'bows', shield: 'shields', jerkin: 'jerkins', sword: 'swords', pike: 'pikes', crossbow: 'crossbows', ironshield: 'iron shields', mail: 'mail coats' };
const KIND_WORDS = { militia: 'militia', axeman: 'axe fighters', spearman: 'spearmen', bowman: 'bowmen', swordsman: 'swordsmen', pikeman: 'pikemen', crossbowman: 'crossbowmen', scout: 'scouts', knight: 'knights' };
const listed = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] || '');
const goodsWords = (give) => listed(Object.entries(give).map(([r, n]) => `${n} ${RES_WORDS[r] || r}`));
const menWords = (join) => listed(join.map(([k, n]) => `${n} ${KIND_WORDS[k] || k}`));
// goods carried home to the storehouse; soldiers who fall in beside ours at a place
function grant(w, give) { for (const [r, n] of Object.entries(give || {})) w.stock[r] = (w.stock[r] || 0) + n; }
function fallIn(w, join, x, z, dir = Math.PI) {
  (join || []).forEach(([kind, n, cols = 4], i) => { const p = w.battle.openNear(x + (i - (join.length - 1) / 2) * 3.2, z); w.battle.addSquad(0, kind, n, p.x, p.z, dir, Math.min(cols, n)); });
  if (join?.length) w.battle.live = w.units.filter((u) => u.squad && !u.dead);
}

// Soldiers who come to join ours while the level is played: [kind, men, files] each, drawn up abreast at (x, z).
export function relief(w, list, x, z, dir = Math.PI) { fallIn(w, list, x, z, dir); }

// Something lying out in the country for whoever gets soldiers to it first: a store of goods (`give`), captives
// or stragglers who join (`join`), or a place to rest that mends every wound (`mend`). `say` is the news of it,
// `hint` what is said of it beforehand (at `hintAt` seconds), so that there is a reason to go and look.
// (`wet`: it lies in the water, for a ship to come upon)
export function find(w, { x, z, r = 3.4, kind = 'supplies', give = null, join = null, mend = false, say, hint = null, hintAt = 90, rot = 0.5, wet = false }) {
  if (wet) afloat(w, kind, x, z, rot); else prop(w, kind, Math.floor(x), Math.floor(z), rot);
  if (kind === 'supplies') prop(w, 'supplies', Math.floor(x) + 1, Math.floor(z), -0.9);
  ((w.script ||= {}).finds ||= []).push({ x, z, r, give, join, mend, say, hint, hintAt, done: false, told: false });
}

// What is seen to in every level as it goes: a camp that has fallen gives up its spoils and its captives, and
// whatever lies out in the country is found by the first soldiers of ours to reach it.
export function after(w) {
  const B = w.battle, sc = (w.script ||= {});
  if ((sc.afterT = (sc.afterT || 0) + 1) % 15) return; // (four times a second is plenty)
  if (!B) return;
  B.camps.forEach((c, i) => {
    if (c.taken || B.campLeft(c)) return;
    c.taken = true;
    const last = B.camps.every((o) => o.taken || !o.n0 || !B.campLeft(o));
    if (c.afloat) { w.note(c.afloat, c.x, c.z, 'good'); return; } // (a `camp` of ships: there is no fire to sit down by, only the news that they are gone)
    grant(w, c.spoils);
    fallIn(w, c.freed, c.x, c.z + 1.5, Math.PI);
    const parts = [];
    if (c.spoils && w.store) parts.push(`its stores are carried home: ${goodsWords(c.spoils)}`);
    if (c.freed) parts.push(`${menWords(c.freed)} held there take up arms for you`);
    if (!last) parts.push('wounds mend faster by its fire');
    if (!last || parts.length) w.note(`${c.name} has fallen${parts.length ? `: ${parts.join('; ')}` : ''}`, c.x, c.z, 'good');
  });
  for (const f of sc.finds || []) {
    if (f.done) continue;
    if (f.hint && !f.told && w.clock >= f.hintAt) { f.told = true; if (w.seen) w.reveal(f.x, f.z, 3.5); w.note(f.hint, f.x, f.z, 'news'); } // (and the place is marked on the map: a window in the fog)
    if (!B.live.some((u) => u.team === 0 && !u.dead && Math.hypot(u.x - f.x, u.z - f.z) < f.r)) continue;
    f.done = true;
    grant(w, f.give);
    fallIn(w, f.join, f.x, f.z + 2);
    if (f.mend) for (const s of B.squads) if (s.team === 0) for (const u of s.units) u.hp = u.maxHp;
    w.note(f.say, f.x, f.z, 'good');
  }
}

const COMPASS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
// Which way a place lies from the village, in words.
export function bearing(w, x, z) {
  const a = Math.atan2(x - w.centre.x, z - w.centre.z);
  return COMPASS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

// Which way (or ways) a raid comes from, in words: what the level calls each (`way`), or the compass point.
const ways = (w, r) => [r, ...(r.also || [])].map((a) => a.way || bearing(w, a.from[0], a.from[1])).filter((b, i, l) => l.indexOf(b) === i).join(' and the ');

// The raids a level has in store, each sent when its time comes: { at (seconds played), from: [x, z],
// band: [[kind, men, files], ...], also: [{ from, band }, ...] (more bands in the same raid, coming another way),
// camp (only while that camp, by number, still stands), say }. Word of it is given a little before (`warn`
// seconds, 40 unless the raid says otherwise). With `ships` ([[kind, soldiers aboard], ...]) in place of a band it
// comes by sea, and whoever has guns lies off afterwards and fires on the shore for `stay` seconds. (`yard`: only
// while the enemy still has a shipyard to send it from)
const coming = (w, r) => (r.camp == null || w.battle.campLeft(w.battle.camps[r.camp]) > 0) && (!r.yard || w.buildings.some((b) => b.team && b.def.ships));
export function raids(w, plan) {
  const B = w.battle, sc = (w.script ||= {}), live = (r) => coming(w, r);
  sc.raid ||= 0; sc.warned ||= 0;
  while (sc.warned < plan.length && w.clock >= plan[sc.warned].at - (plan[sc.warned].warn ?? 40)) {
    const r = plan[sc.warned++];
    if (live(r) && (r.warn ?? 40) > 0) w.note(r.hint || `Raiders are gathering to the ${ways(w, r)}`, r.from[0], r.from[1], 'warn');
  }
  while (sc.raid < plan.length && w.clock >= plan[sc.raid].at) {
    const r = plan[sc.raid++];
    if (!live(r)) continue;
    const to = r.to ? { x: r.to[0], z: r.to[1] } : { x: w.store ? w.store.cx : w.centre.x, z: w.store ? w.store.ez + 1 : w.centre.z };
    const wave = r.ships ? descent(B, r.ships, { x: r.from[0], z: r.from[1] }, to, { stay: r.stay }) : B.raid(r.band, { x: r.from[0], z: r.from[1] }, to);
    for (const a of r.also || []) B.raid(a.band, { x: a.from[0], z: a.from[1] }, to, wave);
    w.note(r.say || `Raiders from the ${ways(w, r)}!`, r.from[0], r.from[1], 'alarm');
  }
}
// How long until the next raid that will really come, in seconds (null when there are no more).
export function nextRaid(w, plan) {
  for (let k = w.script?.raid || 0; k < plan.length; k++) if (coming(w, plan[k])) return Math.max(0, plan[k].at - w.clock);
  return null;
}
