// What the carriers see to first. Run with: node --test tools/
import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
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
