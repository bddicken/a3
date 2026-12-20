// Finding the way: which corners can be cut, and which tree or rock a worker sets out for. Run with: node --test tools/
import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';

// A stretch of open grass on the first level, cleared of whatever grew there, to set things out on.
function meadow() {
  const w = new World(11, { scenario: 'level1' });
  for (let z = 38; z < 50; z++) for (let x = 28; x < 42; x++) w.clearTile(x, z);
  for (let z = 40; z < 48; z++) for (let x = 30; x < 40; x++) assert.ok(w.walkable(x, z));
  return w;
}
const steps = (path) => path.map((p) => `${Math.floor(p.x)},${Math.floor(p.z)}`).join(' ');

test('a walker brushes between two trees standing corner to corner', () => {
  const w = meadow();
  w.addTree(33, 44, 'oakA', 1); w.addTree(32, 45, 'oakA', 1);
  assert.equal(steps(w.findPath(32, 44, 33, 45)), '33,45');
});

test('a single boulder can be edged round', () => {
  const w = meadow();
  w.addRock(33, 44);
  assert.equal(steps(w.findPath(32, 44, 33, 45)), '33,45');
});

test('but not the gap between two boulders, nor between a boulder and a trunk', () => {
  const w = meadow();
  w.addRock(33, 44); w.addRock(32, 45);
  assert.ok(w.findPath(32, 44, 33, 45).length > 1);
  const v = meadow();
  v.addRock(33, 44); v.addTree(32, 45, 'oakA', 1);
  assert.ok(v.findPath(32, 44, 33, 45).length > 1);
});

test('somebody standing in under a tree with a boulder beside it can still step out the way he came', () => {
  // (the woodcutter of level VII once stood like this for good: a trunk to the west of him, a boulder to the south,
  // and the only open tile the one between them)
  const w = meadow();
  w.addTree(34, 44, 'oakA', 1); // the tree he has stepped in under
  w.addTree(33, 44, 'oakA', 1); w.addRock(34, 45); // trunk and boulder either side of the way out
  for (const [x, z] of [[35, 44], [35, 43], [34, 43], [33, 43], [35, 45]]) w.addRock(x, z); // and no other way
  assert.equal(w.walkable(34, 44), false);
  const path = w.findPath(34, 44, 30, 47);
  assert.ok(path, 'no way out');
  assert.equal(steps(path).split(' ')[0], '33,45');
  // from open ground the same corner is still shut
  w.trees.delete(w.treeAt[w.idx(34, 44)] - 1); w.treeAt[w.idx(34, 44)] = 0;
  assert.equal(w.findPath(34, 44, 30, 47), null);
});

test('nobody cuts the corner of a building', () => {
  const w = meadow();
  const b = w.addBuilding('woodcutter', 33, 43, true); // stands on 33..34, 43..44
  const path = w.findPath(32, 44, 33, 45);
  assert.equal(steps(path), '32,45 33,45');
  assert.ok(b);
});

test('the mason sets out for the stone that is nearest on foot, not the one walled in behind others', () => {
  // A quarry hut with outcrop hard against its door: the stone closest as the crow flies can only be come at
  // from behind, right round the hill, while another lies beside the doorstep.
  const w = new World(11, { scenario: 'level1' });
  const b = w.addBuilding('quarry', 44, 26, true), m = b.worker;
  let longest = 0, trips = 0, last = null;
  for (let t = 0; t < 600; t += 0.05) {
    w.update(0.05); w.events.length = 0;
    if (m.state === 'toRock' && m.target !== last && m.path) { last = m.target; trips++; longest = Math.max(longest, m.path.length); }
    if (m.state !== 'toRock' && m.state !== 'mine') last = null;
  }
  assert.ok(trips > 20, `${trips} trips`);
  assert.ok(longest <= 10, `a trip of ${longest} tiles`);
});

test('what cannot be reached is not offered', () => {
  const w = meadow();
  const b = w.addBuilding('quarry', 33, 43, true);
  // a stone ringed by water cannot be walked to
  for (const r of [...w.rocks.values()]) { w.rocks.delete(r.id); w.rockAt[w.idx(r.x, r.z)] = 0; }
  const near = w.addRock(36, 46);
  const far = w.addRock(37, 41);
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (Math.max(Math.abs(dx), Math.abs(dz)) === 2) w.ground[w.idx(37 + dx, 41 + dz)] = 2;
  assert.deepEqual(w.nearestOf(w.rocks, w.rockAt, b, 14, (r) => r.amount > 0), [near]);
  assert.ok(far);
});
