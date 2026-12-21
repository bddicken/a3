// The Ember Strait, using the same ticking clock, orders, damage and saved
// object graph as a player. No renderer or fast-forwarded production timers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { canAttack, STATS } from '../src/battle.js';
import { CLUTCH, nestStage } from '../src/dragons.js';
import { LEVELS, goalState } from '../src/level-list.js';
import { saveText, loadText } from '../src/save.js';

const make = (raids = []) => new World(11, { scenario: 'level14', raids });
const nest = (w, team = 0) => w.buildings.find((b) => b.def.nest && (b.team || 0) === team);
const squads = (w, kind = 'dragon', team = 0) => w.battle.squads.filter((s) => s.team === team && s.kind === kind && s.units.length);
const rider = (w) => squads(w)[0].units[0];
const goals = (w) => LEVELS[14].goals.map((g) => goalState(w, g).done);
function advance(w, seconds, until = () => false) {
  for (let i = 0; i < Math.round(seconds * 20) && !until(); i++) {
    w.update(0.05);
    w.events.length = 0;
    w.battle.fx.length = 0;
  }
}
function resume(w) {
  const copy = make();
  assert.ok(loadText(copy, saveText(w)));
  return copy;
}

test('one rider at the start, an egg, a growing hatchling and an independent rider after a save', () => {
  const w = make(), b = nest(w);
  assert.deepEqual(goals(w), [false, false, false, false]);
  assert.ok(w.buildGroups.some(([, kinds]) => kinds.includes('dragonfarm')));
  assert.equal(squads(w).length, 1);
  assert.equal(nestStage(b), 'empty');
  assert.equal(w.raiseDragon(nest(w, 1)), false);
  assert.equal(w.raiseDragon(b), true);
  assert.equal(w.raiseDragon(b), false);
  advance(w, CLUTCH.hatch - 1);
  assert.equal(nestStage(b), 'egg');
  assert.equal(w.raiseDragon(b, false), false);
  for (const r of Object.keys(CLUTCH.cost)) assert.equal(b.inp[r], 0);
  const v = resume(w);
  advance(v, 2);
  assert.equal(nestStage(nest(v)), 'hatchling');
  const u = resume(v);
  advance(u, CLUTCH.grow - 2);
  assert.equal(squads(u).length, 1);
  advance(u, 2);
  assert.equal(nestStage(nest(u)), 'empty');
  assert.equal(squads(u).length, 2);
  assert.ok(squads(u)[1].units[0].takeoff > 0);
  assert.equal(goals(u)[0], true);
  assert.equal(resume(u).dragonsRaised, 1);
  // The next order uses actual carriers. A waiting order can be cancelled.
  assert.ok(u.raiseDragon(nest(u)));
  assert.equal(nestStage(nest(u)), 'supplies');
  assert.ok(u.raiseDragon(nest(u), false));
  assert.equal(nestStage(nest(u)), 'empty');
  assert.ok(u.raiseDragon(nest(u)));
  advance(u, 90, () => nest(u).work > 0);
  assert.equal(nestStage(nest(u)), 'egg');
  for (const r of Object.keys(CLUTCH.cost)) assert.equal(nest(u).inp[r], 0);
});

test('flight ignores coastlines and walls and a recall brings the rider home to heal', () => {
  const w = make(), B = w.battle, u = rider(w);
  const x = 15.5, z = 29.5;
  assert.ok(!w.walkable(Math.floor(x), Math.floor(z)));
  B.move(u.squad, x, z);
  advance(w, 10);
  assert.equal(u.squad.order, 'hold');
  assert.ok(Math.hypot(u.x - x, u.z - z) < 0.1 && u.flyY > 3);
  B.move(u.squad, 9.5, 17.5);
  advance(w, 6);
  assert.ok(u.z < 19 && u.flyY > w.heightAt(u.x, u.z));
  assert.ok(B.roost(u.squad));
  advance(w, 15);
  assert.ok(Math.hypot(u.x - nest(w).cx, u.z - nest(w).cz) < 7);
  assert.ok(u.hp < u.maxHp);
  const hp = u.hp;
  advance(w, 6);
  assert.ok(u.hp >= Math.min(hp + 2, u.maxHp));
});

test('a winged raid crosses the water, takes real counterfire and stops when the red farm falls', () => {
  const w = make(null), B = w.battle;
  advance(w, 83);
  assert.equal(B.waves.length, 0);
  advance(w, 10);
  assert.equal(B.waves.length, 1);
  const raider = squads(w, 'dragon', 1).find((s) => s.raid).units[0];
  assert.ok(raider.z > 30);
  assert.ok(B.shots.some((shot) => shot.flyY && shot.kind !== 'stone') || raider.hp < raider.maxHp);
  advance(w, 45);
  assert.ok(raider.dead);
  w.hit(nest(w, 1), 1000);
  advance(w, 180);
  assert.equal(B.waves.length, 1);
  assert.equal(w._def.nextRaid(w), null);
});

test('only archers, crossbowmen and dragons can target a dragon, and projectiles keep their altitude', () => {
  const w = make(), B = w.battle, u = rider(w);
  for (const [kind, stats] of Object.entries(STATS)) {
    assert.equal(canAttack(kind, 'dragon'), ['bowman', 'crossbowman', 'dragon'].includes(kind), stats.name);
  }
  const onFoot = squads(w, 'swordsman')[0].units[0];
  const below = B.addSquad(1, 'swordsman', 1, u.x, u.z, 0, 1).units[0];
  B.attack(below.squad, u.squad);
  assert.equal(below.squad.target, null);
  B.live.push(below);
  B.rng = () => 0;
  const shot = { team: 0, by: onFoot, x0: u.x - 2, z0: u.z, x1: u.x, z1: u.z, dur: 0.1, t: 0, dist: 2, range: 8, power: 70 };
  B.shots.push({ ...shot, kind: 'arrow', flyY: u.flyY });
  B.updateShots(0.2);
  assert.equal(below.hp, below.maxHp);
  B.shots.push({ ...shot, kind: 'bolt' });
  B.updateShots(0.2);
  assert.equal(below.hp, below.maxHp - 1);
  B.shots.push({ ...shot, team: 1, by: below, kind: 'stone' });
  B.updateShots(0.2);
  assert.equal(u.hp, u.maxHp);
  for (const kind of ['arrow', 'bolt']) B.shots.push({ ...shot, team: 1, by: below, kind, flyY: u.flyY });
  B.updateShots(0.2);
  assert.equal(u.hp, u.maxHp - 2);
});

test('a breath committed to a roof survives a save and deals damage exactly once', () => {
  const w = make();
  w.battle.raze(rider(w).squad, nest(w, 1));
  advance(w, 15, () => rider(w).fire?.age >= 0.5);
  const v = resume(w), b = nest(v, 1);
  assert.equal(rider(v).fire.target, b);
  assert.ok(!rider(v).fire.hit);
  advance(v, 0.6);
  assert.ok(rider(v).fire.hit);
  assert.ok(b.hp < v.maxHp(b));
  const after = resume(v);
  advance(after, 2.5);
  assert.equal(nest(after, 1).hp, b.hp);
});

test('The Ember Strait can be won with two riders by silencing the archers and approaching from the north', () => {
  const w = make(null), B = w.battle;
  const all = (op, ...args) => { for (const s of squads(w)) B[op](s, ...args); };
  const until = (t) => advance(w, t - w.clock);
  assert.ok(w.raiseDragon(nest(w)));
  until(2); all('attack', squads(w, 'bowman', 1)[0]);
  until(20); all('raze', nest(w, 1));
  until(44); all('roost');
  until(225);
  assert.equal(squads(w).length, 2);
  assert.deepEqual(goals(w), [true, true, false, false]);
  all('move', 29, 10);
  until(236); all('attack', squads(w, 'dragon', 1)[0]);
  until(266); all('move', 32.5, 18.5);
  until(272); all('move', 41, 3);
  until(281); all('raze', w.buildings.find((b) => b.team && b.def.keep));
  until(360);
  assert.equal(w.lost, null);
  assert.deepEqual(goals(w), [true, true, true, true]);
  assert.equal(B.waves.length, 0);
});

test('a second farm can be built, supplied and staffed while another egg is growing', () => {
  const w = make(), first = nest(w);
  assert.ok(w.canPlace('dragonfarm', 8, 45));
  const farm = w.addBuilding('dragonfarm', 8, 45);
  assert.equal(w.raiseDragon(farm), false);
  assert.ok(w.raiseDragon(first));
  w.update(0);
  assert.deepEqual(first.inp, CLUTCH.cost);
  advance(w, 90, () => farm.state === 'done');
  assert.ok(w.raiseDragon(farm));
  advance(w, 90, () => farm.work > 0);
  assert.equal(nestStage(farm), 'egg');
  assert.equal(nestStage(first), 'hatchling');
  assert.ok(farm.staffed && farm.worker.kind === 'groom');
  assert.deepEqual(farm.inp, { coal: 0, pig: 0, leather: 0 });
  const v = resume(w);
  advance(v, CLUTCH.hatch + CLUTCH.grow + 10);
  assert.equal(v.dragonsRaised, 2);
  assert.equal(squads(v).length, 3);
  assert.ok(squads(v).every((s) => s.units.length === 1 && s.units[0].squad === s));
  assert.equal(v.battle.link(squads(v)[0], squads(v)[1]), false);
  assert.equal(v.battle.canDismiss(squads(v)[0]), false);
});

test('no free clutch while paused, no phantom rider from a destroyed nest, and a surviving rider can still fight', () => {
  const w = make(), b = nest(w);
  w.live = false;
  assert.ok(w.raiseDragon(b));
  advance(w, 2);
  assert.deepEqual(b.inp, CLUTCH.cost);
  assert.equal(b.work, 0);
  w.live = true;
  advance(w, CLUTCH.hatch + 5);
  assert.equal(nestStage(b), 'hatchling');
  w.hit(b, w.maxHp(b));
  assert.equal(b.state, 'gone');
  assert.equal(w.raiseDragon(b), false);
  assert.equal(w.battle.roost(rider(w).squad), false);
  advance(w, CLUTCH.grow);
  assert.equal(squads(w).length, 1);
  assert.equal(goals(w)[0], false);
  w.battle.raze(rider(w).squad, nest(w, 1));
  advance(w, 12);
  assert.ok(nest(w, 1).hp < w.maxHp(nest(w, 1)));
});

test('two aerial opponents exchange fire above soldiers without scorching the ground', () => {
  const w = make(), B = w.battle;
  B.ai[1] = false;
  const blue = B.addSquad(0, 'dragon', 1, 26, 29, Math.PI / 2, 1);
  const red = B.addSquad(1, 'dragon', 1, 36, 29, -Math.PI / 2, 1);
  const below = B.addSquad(1, 'swordsman', 1, 36, 29, 0, 1).units[0];
  B.attack(blue, red); B.attack(red, blue);
  advance(w, 1.1);
  for (const s of [red, blue]) {
    const u = s.units[0];
    assert.ok(u.fire?.hit && u.fire.target.flyY != null);
    assert.equal(u.hp, u.maxHp - STATS.dragon.ranged.power);
  }
  assert.equal(below.hp, below.maxHp);
  advance(w, 2);
  assert.ok(Math.hypot(blue.cx - red.cx, blue.cz - red.cz) >= 9);
  assert.ok(Math.abs(blue.cz - red.cz) > 1);
  assert.ok(blue.units[0].cool > 0 && !blue.units[0].fire);
});

test('a ground salvo catches adjacent enemies but spares friends and an enemy overhead', () => {
  const w = make(), B = w.battle;
  B.ai[1] = false;
  const blue = B.addSquad(0, 'dragon', 1, 23, 52, Math.PI / 2, 1);
  const line = B.addSquad(1, 'swordsman', 3, 29.5, 52, -Math.PI / 2, 3);
  const friend = B.addSquad(0, 'swordsman', 1, 30.5, 52, 0, 1);
  const above = B.addSquad(1, 'dragon', 1, 29.5, 52, 0, 1);
  B.move(above, 29.5, 54);
  B.attack(blue, line);
  advance(w, 0.55);
  const health = friend.units[0].hp;
  advance(w, 0.45);
  assert.ok(blue.units[0].fire.hit);
  assert.ok(line.units.every((u) => u.hp < u.maxHp));
  assert.equal(friend.units[0].hp, health);
  assert.equal(above.units[0].hp, above.units[0].maxHp);
});

test('riders rally at the corner without leaving the battlefield or stacking', () => {
  const w = make(), B = w.battle;
  const riders = Array.from({ length: 5 }, (_, i) => B.addSquad(0, 'dragon', 1, 6 + i * 7, 52 + i, -0.2, 1));
  for (const s of riders) B.move(s, 100, 90);
  advance(w, 32);
  for (const s of riders) {
    const u = s.units[0];
    assert.equal(s.order, 'hold');
    assert.equal(s.cx, u.x);
    assert.equal(s.cz, u.z);
    assert.ok(u.x <= B.bounds.x1 && u.z <= B.bounds.z1);
    for (const other of riders) if (s !== other) assert.ok(Math.hypot(u.x - other.cx, u.z - other.cz, u.flyY - other.units[0].flyY) > 4.9);
  }
});

test('a crowded recall reserves room at the farm, survives a save and heals the whole flight', () => {
  const w = make(), B = w.battle, b = nest(w);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.44;
    B.addSquad(0, 'dragon', 1, b.cx + Math.sin(a) * 11.65, b.cz + Math.cos(a) * 11.65, 1, 1);
  }
  for (const s of squads(w)) {
    s.units[0].hp = 10;
    assert.ok(B.roost(s));
    assert.equal(s.dest.farm, b);
  }
  advance(w, 1);
  const v = resume(w);
  advance(v, 25);
  const flock = squads(v);
  assert.equal(flock.length, 10);
  for (const s of flock) {
    assert.equal(s.order, 'hold');
    assert.equal(s.units[0].perch.farm, nest(v));
    assert.ok(Math.hypot(s.cx - b.cx, s.cz - b.cz) < 7 && s.units[0].hp >= 16);
  }
  const top = flock.find((s) => s.units[0].perch.tier);
  assert.ok(top);
  v.battle.move(top, 17, 30);
  advance(v, 5);
  assert.ok(!top.units[0].perch && top.units[0].flyY < 9);
});
