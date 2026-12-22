// Ships: built at a yard by the sea, sailed round the land, laden, boarded, fought and sunk, with the same clock,
// orders and saved games as a player has. (The two levels they are played in are at the end.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, BUILDINGS, GROUND, N } from '../src/world.js';
import { STATS, canAttack } from '../src/battle.js';
import { BATTERY, HULLS, SHIPS, cargo, crew, descent, embark, flotilla, haul, inGunshot, landAt, layDown, offHull, placesLeft, station, unload } from '../src/ships.js';
import { chart, clearRun, offshore, pierFor, sound, strand, underPier, voyage, waterOf, waters } from '../src/sea.js';
import { saveText, loadText } from '../src/save.js';

const make = (opts = {}) => new World(11, { scenario: 'level15', fog: false, raids: [], garrison: [], corsairs: [], ...opts });
function advance(w, seconds, until = () => false, each = null) {
  for (let i = 0; i < Math.round(seconds * 20) && !until(); i++) {
    w.update(0.05);
    each?.();
    w.events.length = 0;
    w.battle.fx.length = 0;
  }
}
const YARD = [29, 41];
const ours = (w, kind) => w.battle.squads.filter((s) => s.team === 0 && s.kind === kind && s.units.length);
const quay = (w) => w.buildings.find((b) => b.def.quay);
const afloat = (w, list, side = 0) => flotilla(w.battle, side, list);
const men = (w) => w.battle.squads.filter((s) => s.team === 0 && !HULLS[s.kind]);

test('the chart knows land from water, how far off the shore is, and which waters join', () => {
  const w = make(), c = chart(w);
  for (let i = 0; i < N * N; i++) assert.equal(c.deep[i] > 0, w.ground[i] === GROUND.WATER);
  const small = waters(w, 1.2), big = waters(w, 1.5);
  assert.ok(small.size[1] > 1500 && big.size[1] > 1200);
  for (let i = 0; i < N * N; i++) if (big[i]) assert.ok(small[i]);
  // a way round the island: every leg of it in water with room for her
  const way = voyage(w, 37, 45, 3.5, 44, 1.5);
  assert.ok(way.length > 25);
  let x = 37, z = 45;
  for (const p of way) { assert.ok(sound(w, p.x, p.z) > 0.9, `${p.x}, ${p.z}`); assert.ok(Math.hypot(p.x - x, p.z - z) < 2.5); x = p.x; z = p.z; }
  assert.equal(voyage(w, 37, 45, 18, 45, 1.5), null); // (the middle of the island is nowhere near water she can sail in)
  assert.ok(!clearRun(w, 37, 45, 3.5, 44, 1.5));
});

test('a shipyard stands only where a jetty and a slip can reach deep water, and keeps its beach clear', () => {
  const w = make();
  assert.ok(!w.canPlace('shipyard', 17, 48));
  assert.ok(w.canPlace('shipyard', ...YARD));
  let n = 0;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (w.canPlace('shipyard', x, z)) n++;
  assert.ok(n >= 20, `${n} places for one`);
  const b = w.addBuilding('shipyard', ...YARD, true), p = b.pier;
  assert.ok(sound(w, p.berth.x, p.berth.z) >= 1.3);
  assert.ok(p.slip && Math.abs(p.slip.dir - p.dir) < 1e-9);
  const over = underPier(p), dry = over.filter(([x, z]) => w.ground[w.idx(x, z)] !== GROUND.WATER);
  assert.ok(dry.length && dry.every(([x, z]) => w.pierAt[w.idx(x, z)] && !w.isFree(x, z)));
  assert.ok(over.every(([x, z]) => chart(w).piers[w.idx(x, z)]));
  assert.ok(!w.canPlace('shipyard', YARD[0], YARD[1] + 3)); // (the first one's jetty is in the way)
  assert.ok(w.demolish(b));
  assert.ok(over.every(([x, z]) => !w.pierAt[w.idx(x, z)] && !chart(w).piers[w.idx(x, z)]));
  assert.ok(w.canPlace('shipyard', ...YARD));
});

test('a cog is built of planks brought to the yard, slides into the sea and lies at anchor', () => {
  const w = make(), yard = w.addBuilding('shipyard', ...YARD);
  assert.equal(w.buildShip(yard, 'cog'), false); // (not until it is built)
  advance(w, 120, () => yard.state === 'done');
  advance(w, 60, () => yard.staffed);
  assert.ok(yard.staffed);
  assert.equal(w.buildShip(yard, 'cog'), true);
  assert.equal(w.buildShip(yard, 'cutter'), false);
  assert.deepEqual(w.engineLacks(yard), { plank: 10 });
  assert.equal(w.buildShip(yard, null), true); // (called off before anything has been cut)
  assert.equal(yard.making, null);
  w.buildShip(yard, 'cog');
  advance(w, 90, () => yard.work > 0);
  const t = w.clock;
  assert.equal(w.buildShip(yard, null), false);
  advance(w, 90, () => w.ships);
  assert.ok(Math.abs(w.clock - t - SHIPS.cog.time) < 0.2);
  assert.equal(yard.inp.plank, 0);
  assert.deepEqual(w.launched, { cog: 1 });
  const [s] = ours(w, 'cog'), u = s.units[0];
  assert.equal(s.order, 'launch');
  w.battle.move(s, 40, 30); // (nobody can stop her half way down, or send her anywhere)
  assert.equal(s.order, 'launch');
  advance(w, 40, () => s.order === 'hold', () => { if (s.order !== 'launch') assert.ok(sound(w, u.x, u.z) > 0.5); });
  assert.equal(s.order, 'hold');
  assert.ok(sound(w, u.x, u.z) > 1 && Math.hypot(u.x - yard.pier.berth.x, u.z - yard.pier.berth.z) > 3);
  assert.ok(u.name && u.hp === HULLS.cog.hp);
});

test('ships keep to the water, go round the land, and do not pass through one another', () => {
  const w = make(), B = w.battle, [a, b] = afloat(w, [['galleon', 37, 40, 0], ['cutter', 41, 40, 0]]);
  B.move(a, 34, 59); B.move(b, 34, 59); // (round the southern point, between the island and the rock that lies off it)
  let near = Infinity;
  advance(w, 240, () => a.order === 'hold' && b.order === 'hold', () => {
    for (const s of [a, b]) { const u = s.units[0]; assert.ok(sound(w, u.x, u.z) > 0.5, `${s.kind} aground at ${u.x}, ${u.z}`); }
    near = Math.min(near, offHull(a.units[0], b.units[0].x, b.units[0].z));
  });
  assert.equal(a.order, 'hold'); assert.equal(b.order, 'hold');
  for (const s of [a, b]) assert.ok(Math.hypot(s.cx - 34, s.cz - 59) < 6, `${s.kind} at ${s.cx}, ${s.cz}`);
  assert.ok(near > 0.1, `hulls ${near} apart`);
  // sent inland, she goes as near as she can
  B.move(b, 18, 46);
  advance(w, 200, () => b.order === 'hold');
  assert.ok(sound(w, b.cx, b.cz) > 1);
});

test('a cog fetches iron from the quay of the other island and the carriers take it from the jetty to the store', () => {
  const w = make(), B = w.battle, yard = w.addBuilding('shipyard', ...YARD, true), q = quay(w);
  assert.ok(q.pier && q.isle === q.id && q.inp.iron > 0);
  const [s] = afloat(w, [['cog', 38, 40, 0]]), u = s.units[0], had = w.stock.iron;
  assert.equal(haul(B, s, yard), false);
  assert.equal(unload(B, s), false);
  assert.ok(haul(B, s, q));
  advance(w, 90, () => cargo(u) > 0);
  assert.ok(Math.hypot(u.x - q.pier.berth.x, u.z - q.pier.berth.z) < 0.6 && u.moored);
  advance(w, 160, () => (w.landed?.iron || 0) >= 12);
  assert.equal(w.landed.iron, 12);
  assert.ok(Math.hypot(u.x - yard.pier.berth.x, u.z - yard.pier.berth.z) < 0.6);
  advance(w, 60, () => w.stock.iron >= had + 8);
  assert.ok(w.stock.iron >= had + 8, `${w.stock.iron} iron in store`);
  assert.equal(s.order, 'haul'); // (and she is off again for more, until she is told otherwise)
  advance(w, 90, () => cargo(u) > 3);
  B.halt(s);
  assert.ok(unload(B, s));
  advance(w, 90, () => s.order === 'hold');
  assert.equal(cargo(u), 0);
  assert.equal(w.canDemolish(q), false); // (what stands on the other island is theirs)
});

test('soldiers board from the beach, are out of the world while they are aboard, and land where they are sent', () => {
  const w = make(), B = w.battle, [s] = afloat(w, [['cog', 36, 40, 0]]), u = s.units[0], list = men(w);
  const count = list.reduce((n, o) => n + o.units.length, 0), mans = list[0].units[0], ids = list.flatMap((o) => o.units.map((m) => m.id)).sort();
  mans.hp = 1;
  assert.ok(embark(B, list, u));
  advance(w, 90, () => s.order === 'hold');
  assert.equal(crew(u), count);
  assert.equal(placesLeft(u), HULLS.cog.room - count);
  assert.equal(men(w).length, 0);
  assert.equal(B.alive(0), count + 1);
  assert.ok(!w.units.some((o) => ids.includes(o.id)));
  // (nobody on the iron isle: they walk ashore there)
  assert.ok(landAt(B, s, 21, 15));
  advance(w, 120, () => s.order === 'hold');
  assert.equal(s.order, 'hold');
  assert.equal(crew(u), 0);
  assert.deepEqual(men(w).flatMap((o) => o.units.map((m) => m.id)).sort(), ids);
  assert.equal(mans.hp, 1);
  assert.deepEqual(men(w).map((o) => o.kind).sort(), list.map((o) => o.kind).sort());
  advance(w, 40);
  for (const o of men(w)) assert.ok(Math.hypot(o.cx - 21, o.cz - 15) < 5, `${o.kind} at ${o.cx}, ${o.cz}`);
  // more than she has places for: the rest are left on the beach
  B.addSquad(0, 'militia', 12, 18, 16, 0, 4); B.live = w.units.filter((o) => o.squad && !o.dead);
  assert.ok(embark(B, men(w), u));
  advance(w, 90, () => s.order === 'hold');
  assert.equal(placesLeft(u), 0);
  assert.equal(men(w).reduce((n, o) => n + o.units.length, 0), count + 12 - 16);
  assert.ok(men(w).every((o) => o.order === 'hold'));
});

test('only guns, and archers on the shore, can do anything to a ship', () => {
  assert.ok(!canAttack('axeman', 'cutter') && !canAttack('ram', 'cog') && !canAttack('catapult', 'cog'));
  assert.ok(canAttack('bowman', 'cutter') && canAttack('dragon', 'galleon') && canAttack('cutter', 'axeman') && !canAttack('cog', 'cutter') && !canAttack('galleon', 'dragon'));
  const w = make(), B = w.battle, [s] = afloat(w, [['cutter', 35, 50, 0]], 1), u = s.units[0], axes = B.squads.find((o) => o.kind === 'axeman'), bows = B.squads.find((o) => o.kind === 'bowman');
  B.attack(axes, s);
  assert.equal(axes.order, 'hold');
  B.attack(bows, s);
  assert.equal(bows.order, 'attack');
  advance(w, 40, () => u.hp < u.maxHp - 2);
  assert.ok(u.hp < u.maxHp);
});

test('two cutters fight broadside to broadside until one goes down, and the guns fire only from the side', () => {
  const w = make(), B = w.battle, [a] = afloat(w, [['cutter', 40, 38, 0]]), [b] = afloat(w, [['cutter', 40, 28, 0]], 1);
  b.home = { x: 40, z: 28, dir: 0, leash: 30 }; b.camp = B.addCamp({ x: 40, z: 28, leash: 9, alarm: 0, name: 'x', n0: 1 }); B.foes0++;
  let shots = 0;
  B.attack(a, b);
  advance(w, 240, () => !a.units.length || !b.units.length, () => {
    for (const f of B.fx) if (f.type === 'cannon') {
      shots++;
      const u = w.units.find((o) => o.id === f.ship), off = Math.abs(Math.atan2(Math.sin(f.dir - u.dir), Math.cos(f.dir - u.dir)));
      assert.ok(Math.abs(off - Math.PI / 2) < HULLS.cutter.guns.arc + 0.45, `fired ${off} from the bow`);
    }
  });
  assert.ok(!a.units.length || !b.units.length, `${a.units[0]?.hp} against ${b.units[0]?.hp}`);
  assert.ok(shots > 14, `${shots} shots`);
  assert.equal((w.sunk[0] || 0) + (w.sunk[1] || 0), 1);
  advance(w, 12);
  assert.equal(w.units.filter((o) => HULLS[o.kind]).length, 1); // (and what is left of the other is gone from sight)
});

test('a galleon knocks down what stands within gunshot of the sea and nothing that stands further in', () => {
  const w = make(), B = w.battle, [s] = afloat(w, [['galleon', 38, 40, 0]], 1);
  const near = w.buildings.find((b) => b.type === 'barracks'), deep = w.buildings.find((b) => b.type === 'sawmill');
  assert.ok(inGunshot(B, s, near));
  assert.ok(!inGunshot(B, s, deep));
  B.ai[1] = false;
  B.raze(s, near);
  advance(w, 240, () => near.state === 'gone');
  assert.equal(near.state, 'gone');
  assert.ok(sound(w, s.cx, s.cz) > 1);
});

test('a shore battery fires on ships and on nobody else', () => {
  const w = make(), B = w.battle, b = w.addBuilding('battery', 30, 47, true);
  assert.equal(b.state, 'done');
  B.addSquad(1, 'militia', 3, 32, 52, 0, 3); B.live = w.units.filter((o) => o.squad && !o.dead);
  B.ai[1] = false;
  let shots = 0;
  const count = () => { for (const f of B.fx) if (f.type === 'cannon') shots++; };
  advance(w, 20, () => false, count);
  assert.equal(shots, 0);
  const [s] = afloat(w, [['cutter', 38, 48, 0]], 1);
  assert.ok(Math.hypot(s.cx - b.cx, s.cz - b.cz) < BATTERY.range);
  advance(w, 160, () => !s.units.length, count);
  assert.ok(shots > 8);
  assert.equal(s.units.length, 0);
});

test('whoever is aboard goes down with her', () => {
  const w = make(), B = w.battle, [s] = afloat(w, [['cog', 38, 40, 0, [['axeman', 6, 3], ['bowman', 4, 4]]]], 1);
  assert.equal(crew(s.units[0]), 10);
  assert.equal(B.alive(1), 11);
  B.wound(s.units[0], { x: 0, z: 0 }, 0, 'ball', 99);
  assert.deepEqual(B.losses, [0, 11]);
  assert.equal(B.alive(1), 0);
  assert.deepEqual(w.sunk, [0, 1]);
});

test('a raid comes in over the sea, puts its soldiers ashore, and the ship sails away', () => {
  const w = make(), B = w.battle, to = { x: w.store.cx, z: w.store.ez + 1 };
  const wave = descent(B, [['cog', [['axeman', 6, 3], ['bowman', 3, 3]]]], { x: 46, z: 32 }, to);
  assert.equal(wave.n, 10);
  const s = B.squads.find((o) => o.team && o.kind === 'cog');
  for (const o of men(w)) for (const u of o.units) u.hp = 0.01;
  advance(w, 150, () => B.squads.some((o) => o.team && o.kind === 'axeman'));
  assert.ok(B.squads.some((o) => o.team && o.kind === 'axeman' && o.raid && o.wave === wave.id));
  advance(w, 160, () => !s.units.length);
  assert.equal(s.units.length, 0);
  assert.deepEqual(w.sunk || [0, 0], [0, 0]); // (gone, not sunk)
  assert.ok(!w.units.some((u) => u.kind === 'cog'));
  advance(w, 400, () => B.waveLeft(wave.id) === 0 || w.buildings.some((b) => b.hp != null) || w.lost);
  assert.ok(w.buildings.some((b) => b.hp != null) || B.waveLeft(wave.id) < 9); // (and they fight or burn)
});

test('a raiding ship fires on what stands along the shore, spares a quay, and does not stay for ever', () => {
  const w = make(), B = w.battle, q = quay(w), yard = w.addBuilding('shipyard', ...YARD, true);
  descent(B, [['cutter', []]], { x: 40, z: 30 }, { x: q.cx, z: q.cz }, { stay: 60 });
  const [a] = B.squads.filter((s) => s.team === 1);
  advance(w, 30);
  assert.notEqual(a.prey, q);
  advance(w, 200, () => !a.units.length);
  assert.equal(a.units.length, 0, 'she has sailed away');
  assert.equal(q.hp ?? w.maxHp(q), w.maxHp(q), 'the quay is untouched');
  // and off our own shore she fires on the shipyard
  descent(B, [['cutter', []]], { x: 44, z: 40 }, { x: yard.cx, z: yard.cz }, { stay: 60 });
  const b = B.squads.filter((s) => s.team === 1 && s.units.length)[0];
  advance(w, 50, () => (yard.hp ?? w.maxHp(yard)) < w.maxHp(yard));
  assert.equal(b.order, 'raze');
  assert.ok(yard.hp < w.maxHp(yard));
});

test('an enemy yard needs no carriers, and what it launches joins the ships that lie off it', () => {
  const w = make(), B = w.battle, b = w.addBuilding('shipyard', ...YARD, true, 1), c = B.addCamp({ x: 40, z: 42, leash: 9, alarm: 0, name: 'The red ships', kind: 'cutter', n0: 0, afloat: 'Gone' });
  station(B, c, 'cutter', 42, 36);
  assert.equal(c.n0, 1);
  b.camp = c;
  assert.ok(layDown(b, 'cutter'));
  assert.ok(!layDown(b, 'cutter'));
  advance(w, SHIPS.cutter.time + 1, () => c.n0 > 1);
  assert.equal(c.n0, 2);
  assert.equal(B.campLeft(c), 2);
  advance(w, 40);
  for (const s of B.squads.filter((o) => o.team && o.kind === 'cutter')) assert.ok(s.units[0].slide == null);
});

test('a ship is mended off a shipyard of her own side', () => {
  const w = make(), B = w.battle, yard = w.addBuilding('shipyard', ...YARD, true), [s] = afloat(w, [['cutter', 40, 30, 0]]), u = s.units[0];
  u.hp = 9;
  advance(w, 15);
  assert.equal(u.hp, 9);
  assert.ok(B.roost(s));
  advance(w, 90, () => u.hp === u.maxHp);
  assert.equal(u.hp, u.maxHp);
  assert.ok(Math.hypot(u.x - yard.pier.berth.x, u.z - yard.pier.berth.z) < 7.5);
});

test('a voyage, a cargo, a hull on the slip and soldiers at sea all survive a save', () => {
  const w = make({ garrison: undefined, corsairs: undefined }), B = w.battle, yard = w.addBuilding('shipyard', ...YARD, true);
  const [a, b, c] = afloat(w, [['cog', 38, 40, 0], ['cog', 40, 34, 0, [['axeman', 5, 3]]], ['cutter', 42, 38, 0]]);
  haul(B, a, quay(w)); landAt(B, b, 44, 27); B.attack(c, B.squads.find((s) => s.team));
  w.buildShip(yard, 'cog'); yard.inp.plank = 10;
  advance(w, 19);
  const copy = make({ garrison: undefined, corsairs: undefined });
  assert.ok(loadText(copy, saveText(w)));
  const state = (v) => v.battle.squads.map((s) => [s.team, s.kind, s.order, s.units.length, +s.cx.toFixed(6), +s.cz.toFixed(6), crew(s.units[0]), cargo(s.units[0])]);
  assert.deepEqual(state(copy), state(w));
  // (and they go on from there: the same yard goes on building, the same hold is filled and emptied)
  advance(copy, 130, () => copy.ships && (copy.landed?.iron || 0) >= 6);
  assert.equal(copy.ships, 1);
  assert.ok(copy.landed.iron >= 6);
  assert.ok(chart(copy).piers.some((v) => v));
  assert.equal(crew(copy.battle.squads.find((s) => s.id === b.id)?.units[0]), 0);
});
