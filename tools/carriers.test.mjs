// What the carriers see to first. Run with: node --test tools/
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, orderable } from '../src/world.js';
import { run } from './economy-sim.mjs';

// The demo town with everything stocked and nothing to carry, and a single carrier standing at the storehouse.
function quietTown() {
  const w = new World(11);
  const carriers = w.units.filter((u) => u.kind === 'carrier');
  w.units = w.units.filter((u) => u.kind !== 'carrier' || u === carriers[0]);
  for (const b of w.buildings) {
    for (const r of b.def.in || []) b.inp[r] = 3;
    for (const r of b.def.accept || []) b.inp[r] = 2;
    for (const r in b.out) b.out[r] = 0;
  }
  const c = carriers[0];
  c.x = w.store.ex + 0.5; c.z = w.store.ez + 0.5;
  for (const u of w.units) u.food = 1;
  return { w, c, the: (type) => w.buildings.find((b) => b.type === type) };
}

test('a quiet town leaves the carrier alone', () => {
  const { w, c } = quietTown();
  w.dispatch();
  assert.equal(c.task, null);
});

test('a door piled full is cleared before a workshop is topped up', () => {
  const { w, c, the } = quietTown();
  the('sawmill').inp.log = 2;   // could do with another log, but is working
  the('fishery').out.fish = 6;  // the fisher has had to stop
  w.dispatch();
  assert.equal(c.task.src, the('fishery'));
  assert.equal(c.task.dst.b, w.store);
});

test('only as much is urgent as gets the worker going again', () => {
  const { w, the } = quietTown();
  the('fishery').out.fish = 7;
  assert.equal(w.clogged(the('fishery')), 2);
  the('fishery').outRes.fish = 1; // a carrier is already coming for one
  assert.equal(w.clogged(the('fishery')), 1);
  the('stables').out.horse = 6;   // horses are not carried: nobody to wait for
  assert.equal(w.clogged(the('stables')), 0);
});

test('goods from a full door go straight to whoever wants them', () => {
  const { w, c, the } = quietTown();
  the('farm').out.grain = 6;
  the('mill').inp.grain = 2;
  w.dispatch();
  assert.equal(c.task.src, the('farm'));
  assert.equal(c.task.dst.b, the('mill'));
  assert.equal(the('mill').incoming.grain, 1);
});

test('a workshop that has run out comes before one that is only running low', () => {
  const { w, c, the } = quietTown();
  the('mill').inp.grain = 2;      // earlier in the town's list of buildings
  the('stables').inp.grain = 0;   // the groom is standing idle
  w.dispatch();
  assert.equal(c.task.dst.b, the('stables'));
});

test('a full door is not fed more to work with', () => {
  const { w, c, the } = quietTown();
  const m = the('mill');
  m.inp.grain = 0; m.out.flour = 6; // out of grain, but could not grind it anyway
  w.dispatch();
  assert.equal(c.task.src, m);
  assert.equal(c.task.res, 'flour');
});

test('whoever has waited longest is seen to first, even from further off', () => {
  const { w, c, the } = quietTown();
  const near = the('woodcutter'), far = the('coalmine');
  const d = (b) => Math.abs(b.ex - c.x) + Math.abs(b.ez - c.z);
  assert.ok(d(far) > d(near));
  near.out.log = 6; far.out.coal = 6;
  w.time = 200;
  near.stalled = { out: 195 }; far.stalled = { out: 60 };
  w.dispatch();
  assert.equal(c.task.src, far);
});

test('of two waits begun together the nearer is taken', () => {
  const { w, c, the } = quietTown();
  the('woodcutter').out.log = 6; the('coalmine').out.coal = 6;
  w.dispatch();
  assert.equal(c.task.src, the('woodcutter'));
});

test('a site with a builder waiting comes before stocking up', () => {
  const { w, c, the } = quietTown();
  the('sawmill').inp.log = 1;
  let site = null;
  for (let z = 20; z < 56 && !site; z++) for (let x = 10; x < 56 && !site; x++) if (w.canPlace('woodcutter', x, z)) site = w.addBuilding('woodcutter', x, z);
  assert.ok(site);
  w.dispatch();
  assert.equal(c.task.dst.b, site);
});

test('a carrier on the way to a meal is not sent off', () => {
  const { w, c, the } = quietTown();
  the('fishery').out.fish = 6;
  c.meal = { inn: the('inn'), phase: 'go' };
  w.dispatch();
  assert.equal(c.task, null);
});

test('nobody in the demo town waits long for a carrier', () => {
  const r = run({ scenario: 'town', minutes: 12 });
  for (const kind of ['full', 'empty']) assert.ok(r.byKind[kind].longest < 120, `${kind}: ${r.byKind[kind].worst} waited ${r.byKind[kind].longest.toFixed(0)}s`);
});

test('nobody on the first level waits long for a carrier', () => {
  const r = run({ scenario: 'level1', minutes: 12 });
  for (const kind in r.byKind) assert.ok(r.byKind[kind].longest < 120, `${kind}: ${r.byKind[kind].worst} waited ${r.byKind[kind].longest.toFixed(0)}s`);
});

// ---- orders at the workshops that make arms

// Runs a workshop through `n` things made, with its bins kept full and its door kept clear.
function make(w, b, n) {
  const made = [];
  b.staffed = true;
  for (let i = 0; i < n; i++) {
    for (const r of b.def.in) b.inp[r] = 3;
    const before = { ...b.out };
    for (let t = 0; t < 400 && Object.keys(b.out).every((r) => b.out[r] === before[r]); t++) w.update(0.1);
    for (const r in b.out) { if (b.out[r] > before[r]) made.push(r); b.out[r] = 0; }
  }
  return made;
}

test('a workshop makes what was asked for first, then everything in turn again', () => {
  const { w, the } = quietTown();
  const smith = the('weaponsmith');
  assert.deepEqual(make(w, smith, 3).sort(), ['crossbow', 'pike', 'sword']);
  w.order(smith, 'pike', 2);
  w.order(smith, 'sword', 1);
  assert.deepEqual(make(w, smith, 3).sort(), ['pike', 'pike', 'sword']);
  assert.equal(w.ordered(smith), false);
  assert.deepEqual(make(w, smith, 3).sort(), ['crossbow', 'pike', 'sword']);
});

test('an order cannot be taken below nothing, nor for what the workshop does not make', () => {
  const { w, the } = quietTown();
  const smith = the('weaponsmith');
  w.order(smith, 'sword', -3);
  assert.equal(smith.orders.sword, 0);
  assert.equal(w.order(smith, 'mail', 1), false);
  assert.equal(w.order(the('sawmill'), 'plank', 1), false);
});

test('the workshop with an order to fill is brought iron before the one without', () => {
  for (const [asked, other] of [['armorsmith', 'weaponsmith'], ['weaponsmith', 'armorsmith']]) {
    const { w, c, the } = quietTown();
    w.stock.iron = 1;
    the(other).inp.iron = 0;  // has run right out, and would be seen to first
    the(asked).inp.iron = 2;  // is only running low
    w.order(the(asked), orderable(the(asked).def)[0], 5);
    w.dispatch();
    assert.equal(c.task.res, 'iron');
    assert.equal(c.task.dst.b, the(asked));
  }
});

test('once its bins are full the others are served again', () => {
  const { w, c, the } = quietTown();
  w.stock.iron = 1;
  the('weaponsmith').inp.iron = 0;
  w.order(the('armorsmith'), 'mail', 5); // (its bins are full already)
  w.dispatch();
  assert.equal(c.task.dst.b, the('weaponsmith'));
});

// ---- sending people away again

test('a carrier who is not needed can be dismissed, the idle one first, but never the last', () => {
  const w = new World(11);
  const carriers = () => w.units.filter((u) => u.kind === 'carrier');
  for (let t = 0; t < 20; t += 0.1) w.update(0.1); // (they have things to carry by now)
  if (carriers().every((u) => u.task)) w.cancelTask(carriers()[0]);
  const n = carriers().length, busy = carriers().filter((u) => u.task).length;
  assert.ok(n > 2 && busy > 0 && busy < n, `${busy} of ${n} busy`);
  assert.equal(w.dismiss('carrier'), true);
  assert.equal(carriers().length, n - 1);
  assert.equal(carriers().filter((u) => u.task).length, busy); // nobody was taken off a job
  while (w.dismiss('carrier'));
  assert.equal(carriers().length, 1);
  // what the others had been sent for is not left spoken for
  assert.ok(Object.values(w.stockRes).every((v) => v >= 0));
  for (const b of w.buildings) for (const r in b.incoming) assert.ok(b.incoming[r] >= 0, `${b.type} ${r}`);
  for (let t = 0; t < 60; t += 0.1) w.update(0.1); // and the town goes on with the one that is left
  assert.equal(w.dismiss('smith'), false);
});

test('a soldier stood down leaves the squad and hands the arms back in', () => {
  const w = new World(11, { scenario: 'level3', fog: false }), B = w.battle;
  const yard = w.buildings.find((b) => b.type === 'barracks' && b.state === 'done') || w.addBuilding('barracks', w.store.x + 6, w.store.z + 6, true);
  const s = B.enlist('axeman', yard) || B.squads.find((q) => q.team === 0 && q.kind === 'axeman');
  B.enlist('axeman', yard);
  const squad = B.squads.find((q) => q.team === 0 && q.kind === 'axeman');
  const men = squad.units.length, all = w.units.length, axes = w.stock.axe || 0;
  assert.ok(men >= 2);
  assert.equal(B.dismiss(squad), true);
  assert.equal(squad.units.length, men - 1);
  assert.equal(w.units.length, all - 1);
  assert.equal(w.stock.axe, axes + 1);
  while (B.dismiss(squad));
  for (let t = 0; t < 2; t += 0.05) w.update(0.05);
  assert.ok(!B.squads.includes(squad)); // the empty squad has left the field
});
