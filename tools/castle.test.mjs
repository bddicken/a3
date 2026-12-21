// Castles: walls, gates, towers and the keep. Run with: node --test tools/
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, BUILDINGS, N } from '../src/world.js';
import { saveText, loadText } from '../src/save.js';
import { war } from '../src/levels/tools.js';

const make = (scenario = 'level1', opts = {}) => new World(11, { scenario, fog: false, ...opts });
const run = (w, seconds, until = () => false) => { for (let t = 0; t < seconds && !until(); t += 0.05) { w.update(0.05); w.events.length = 0; } };
// a square of finished wall round (x0..x1, z0..z1), with a gate in the middle of its south side
function ring(w, x0, z0, x1, z1, team = 0, gate = true) {
  const gx = (x0 + x1) >> 1;
  for (let x = x0; x <= x1; x++) for (const z of [z0, z1]) { w.clearTile(x, z); w.road[w.idx(x, z)] = 0; w.addBuilding(gate && z === z1 && x === gx ? 'gate' : 'wall', x, z, true, team); }
  for (let z = z0 + 1; z < z1; z++) for (const x of [x0, x1]) { w.clearTile(x, z); w.addBuilding('wall', x, z, true, team); }
  return { gx, gz: z1 };
}

test('a wall is laid a tile at a time, brought its stone and built, and nobody walks through it', () => {
  const w = make(), s = w.store;
  const row = s.ez + 3, x0 = s.ex - 3;
  for (let x = x0; x < x0 + 6; x++) { assert.ok(w.canPlace('wall', x, row), `no wall at ${x},${row}`); w.addBuilding('wall', x, row); }
  assert.equal(w.walkable(x0 + 2, row), false);
  run(w, 400, () => w.buildings.filter((b) => b.type === 'wall').every((b) => b.state === 'done'));
  assert.ok(w.buildings.filter((b) => b.type === 'wall').every((b) => b.state === 'done'), 'the wall was not finished');
  assert.equal(w.wallLinks(x0 + 2, row), 0b0011); // east and west
  assert.equal(w.wallLinks(x0, row), 0b0001);
  assert.equal(w.findPath(x0 + 2, row - 1, x0 + 2, row + 1).length > 2, true); // round the end of it
});

test('walls join slantwise only where there is no square way round', () => {
  const w = make();
  for (const [x, z] of [[40, 40], [41, 41], [42, 42], [42, 41]]) { w.clearTile(x, z); w.addBuilding('wall', x, z, true); }
  assert.equal(w.wallLinks(40, 40), 1 << 4); // south-east to (41, 41)
  assert.equal(w.wallLinks(41, 41), (1 << 0) | (1 << 7)); // east to (42, 41), north-west back to (40, 40); not slantwise to (42, 42)
  const p = w.findPath(40, 41, 41, 40);
  assert.ok(!p || p.length > 1, 'somebody stepped through a slantwise wall');
});

test('a gate lets its own side through and nobody else; a tower or a gate can be set into a standing wall', () => {
  const w = make();
  war(w);
  const { gx, gz } = ring(w, 36, 44, 44, 50);
  assert.ok(w.findPath(40, 47, 40, 55), 'our own could not get out at the gate');
  w.side = 1;
  assert.equal(w.findPath(40, 55, 40, 47), null);
  w.side = 0;
  assert.ok(w.canPlace('walltower', 36, 44));
  assert.equal(w.canPlace('wall', 36, 44), false);
  const stone = w.stock.stone;
  const t = w.addBuilding('walltower', 36, 44);
  assert.equal(w.stock.stone, stone + 1); // half the old wall's stone
  assert.equal(w.buildingAt(36, 44), t);
  assert.equal(w.pass[w.idx(gx, gz)], 1);
  w.demolish(w.buildingAt(gx, gz));
  assert.equal(w.pass[w.idx(gx, gz)], 0);
});

test('what a closed ring of walls shuts in is known, and the palace gathers its dues twice as fast inside one', () => {
  const w = make();
  w.clearTile(39, 46); w.clearTile(40, 46);
  for (let z = 45; z <= 49; z++) for (let x = 38; x <= 43; x++) w.clearTile(x, z);
  const p = w.addBuilding('palace', 38, 45, true);
  assert.equal(w.enclosed(p), false);
  ring(w, 36, 43, 44, 50);
  assert.equal(w.enclosed(p), true);
  assert.ok(w.walledIn()[w.idx(40, 49)] === 1 && !w.walledIn()[w.idx(40, 52)]);
  const gold = w.stock.gold;
  run(w, BUILDINGS.palace.tax / 2 + 2);
  assert.equal(w.stock.gold, gold + 1);
  w.demolish(w.buildingAt(36, 46));
  assert.equal(w.enclosed(p), false);
});

test('raiders who find the village walled in break down the gate, and a wall tower shoots them as they do', () => {
  const quiet = [{ at: 5, from: [32.5, 8.5], band: [['axeman', 8, 4]] }];
  const w = make('level4', { raids: quiet }), s = w.store;
  // (wall the whole village in: a ring well outside it)
  const b = w.buildings.reduce((a, o) => ({ x0: Math.min(a.x0, o.x - 2), z0: Math.min(a.z0, o.z - 2), x1: Math.max(a.x1, o.x + o.w + 1), z1: Math.max(a.z1, o.ez + 2) }), { x0: 99, z0: 99, x1: 0, z1: 0 });
  const laid = [];
  for (let x = b.x0; x <= b.x1; x++) for (const z of [b.z0, b.z1]) laid.push([x, z]);
  for (let z = b.z0 + 1; z < b.z1; z++) for (const x of [b.x0, b.x1]) laid.push([x, z]);
  let gate = null;
  for (const [x, z] of laid) {
    if (w.ground[w.idx(x, z)] >= 2) continue;
    w.clearTile(x, z); w.road[w.idx(x, z)] = 0; w.roadSites.delete(w.idx(x, z));
    if (w.buildingAt(x, z)) continue;
    const g = !gate && z === b.z0 && Math.abs(x - s.ex) < 2;
    const p = w.addBuilding(g ? 'gate' : 'wall', x, z, true);
    if (g) gate = p;
  }
  assert.ok(gate);
  assert.ok(w.enclosed(s), 'the storehouse is not walled in');
  run(w, 260, () => gate.state === 'gone');
  assert.equal(gate.state, 'gone', 'the raiders never broke the gate');
  assert.ok(w.notes.some((n) => /gate/.test(n.text)));
  // the same again with a tower either side of the gate: fewer of them live to get through it
  const v = make('level4', { raids: quiet });
  for (const [x, z] of laid) {
    if (v.ground[v.idx(x, z)] >= 2) continue;
    v.clearTile(x, z); v.road[v.idx(x, z)] = 0; v.roadSites.delete(v.idx(x, z));
    if (v.buildingAt(x, z)) continue;
    v.addBuilding(x === gate.x && z === gate.z ? 'gate' : z === gate.z && Math.abs(x - gate.x) === 1 ? 'walltower' : 'wall', x, z, true);
  }
  run(v, 260, () => !v.battle.alive(1));
  assert.ok(v.battle.alive(1) < w.battle.alive(1), `${v.battle.alive(1)} left with towers, ${w.battle.alive(1)} without`);
});

test("soldiers sent at an enemy behind his own walls go at the wall, and at him when it is down; his towers shoot back", () => {
  const w = make('level6', { camps: [[], [], []] }), B = w.battle;
  for (const sq of [...B.squads]) { for (const u of sq.units) { u.dead = true; u.deadT = 99; } sq.units = []; }
  for (let z = 26; z <= 40; z++) for (let x = 22; x <= 42; x++) { w.clearTile(x, z); w.ground[w.idx(x, z)] = 0; }
  ring(w, 28, 28, 36, 34, 1);
  const t = w.addBuilding('walltower', 28, 28, true, 1);
  assert.equal(t.team, 1);
  const foe = B.addSquad(1, 'bowman', 4, 32.5, 31.5, 0, 4), mine = B.addSquad(0, 'swordsman', 12, 32.5, 39.5, Math.PI, 4);
  foe.home = { x: 32.5, z: 31.5, dir: 0 };
  B.live = w.units.filter((u) => u.squad && !u.dead);
  assert.equal(B.canReach(mine, foe.cx, foe.cz), false);
  B.attack(mine, foe);
  run(w, 8);
  assert.equal(mine.order, 'raze');
  assert.ok(mine.prey.def.gate, `they went at a ${mine.prey.type}`);
  run(w, 400, () => !foe.units.length || !mine.units.length);
  assert.equal(foe.units.length, 0, 'the bowmen inside were never reached');
  assert.ok(B.losses[0] > 0, 'nobody was hurt under the tower');
});

test('a castle half built can be saved and picked up again', () => {
  const w = make();
  ring(w, 36, 43, 44, 50);
  w.addBuilding('wall', 30, 45); w.addBuilding('keep', 38, 45);
  run(w, 60);
  const v = make();
  assert.ok(loadText(v, saveText(w)));
  assert.equal(v.buildings.length, w.buildings.length);
  assert.equal(v.buildingAt(36, 43).type, 'wall');
  assert.equal(v.pass[v.idx(40, 50)], 1);
  run(v, 30);
});

test('a catapult knocks a wall tower down from beyond the reach of its archers; a ram breaks a gate and is no use against soldiers', () => {
  const w = make('level6', { camps: [[], [], []] }), B = w.battle;
  for (const sq of [...B.squads]) { for (const u of sq.units) { u.dead = true; u.deadT = 99; } sq.units = []; }
  for (let z = 22; z <= 52; z++) for (let x = 20; x <= 44; x++) { w.clearTile(x, z); w.ground[w.idx(x, z)] = 0; }
  const { gx, gz } = ring(w, 28, 26, 36, 32, 1);
  const tower = w.addBuilding('walltower', 28, 32, true, 1), gate = w.buildingAt(gx, gz);
  run(w, 8); // (the cheer over the camps' men, who are not in this)
  const cat = B.addSquad(0, 'catapult', 2, 28.5, 48.5, Math.PI, 2), ram = B.addSquad(0, 'ram', 1, 33.5, 40.5, Math.PI, 1);
  B.live = w.units.filter((u) => u.squad && !u.dead);
  B.raze(cat, tower);
  run(w, 500, () => tower.state === 'gone');
  assert.equal(tower.state, 'gone', `the tower still has ${tower.hp} of ${w.maxHp(tower)}`);
  B.raze(ram, gate); // (not before: under the tower's archers a ram does not last)
  run(w, 200, () => gate.state === 'gone');
  assert.equal(gate.state, 'gone');
  assert.equal(cat.units.length, 2, 'the tower reached the catapults');
  assert.ok(Math.hypot(cat.cx - tower.cx, cat.cz - tower.cz) > BUILDINGS.walltower.shoot.range);
  // soldiers fall on a ram and break it up: it does not fight back
  const foe = B.addSquad(1, 'axeman', 4, ram.cx + 1, ram.cz + 3, 0, 4);
  B.live = w.units.filter((u) => u.squad && !u.dead);
  B.attack(foe, ram);
  run(w, 120, () => !ram.units.length);
  assert.equal(ram.units.length, 0);
  assert.equal(foe.units.length, 4);
});

test('the siege workshop builds engines from planks and iron, and the enemy brings his own against a walled village', () => {
  const quiet = [{ at: 5, from: [32.5, 8.5], band: [['ram', 1, 1], ['catapult', 1, 1], ['axeman', 6, 3]] }];
  const w = make('level4', { raids: quiet }), s = w.store;
  const shop = w.found('siegeshop', s.x - 4, s.z + 6);
  assert.ok(shop);
  w.stock.plank = 20; w.stock.iron = 6;
  run(w, 3);
  assert.equal(w.buildEngine(shop, 'catapult'), true);
  assert.equal(w.buildEngine(shop, 'ram'), false); // one at a time
  assert.equal(w.stock.iron, 6); // (nothing is taken until the carriers come for it)
  const b = w.buildings.reduce((a, o) => ({ x0: Math.min(a.x0, o.x - 2), z0: Math.min(a.z0, o.z - 2), x1: Math.max(a.x1, o.x + o.w + 1), z1: Math.max(a.z1, o.ez + 2) }), { x0: 99, z0: 99, x1: 0, z1: 0 });
  for (let x = b.x0; x <= b.x1; x++) for (const z of [b.z0, b.z1]) if (w.ground[w.idx(x, z)] < 2 && !w.buildingAt(x, z)) { w.clearTile(x, z); w.road[w.idx(x, z)] = 0; w.roadSites.delete(w.idx(x, z)); w.addBuilding('wall', x, z, true); }
  for (let z = b.z0 + 1; z < b.z1; z++) for (const x of [b.x0, b.x1]) if (w.ground[w.idx(x, z)] < 2 && !w.buildingAt(x, z)) { w.clearTile(x, z); w.road[w.idx(x, z)] = 0; w.roadSites.delete(w.idx(x, z)); w.addBuilding('wall', x, z, true); }
  const walls = w.buildings.filter((o) => o.def.wall).length;
  run(w, 170);
  assert.equal(w.battle.squads.filter((q) => q.team === 0 && q.kind === 'catapult').length, 1);
  assert.equal(w.stock.iron, 4);
  run(w, 400, () => w.buildings.filter((o) => o.def.wall).length < walls);
  assert.ok(w.buildings.filter((o) => o.def.wall).length < walls, 'his engines never made a breach');
});

test('a palisade is laid in logs, joins to stone, and stone can be laid over it', () => {
  const w = make(), s = w.store, z = s.ez + 4;
  w.stock.log = 10;
  for (let x = s.ex - 3; x <= s.ex + 2; x++) { assert.ok(w.canPlace('palisade', x, z)); w.addBuilding('palisade', x, z); }
  run(w, 200, () => w.buildings.filter((b) => b.type === 'palisade').every((b) => b.state === 'done'));
  assert.ok(w.buildings.filter((b) => b.type === 'palisade').every((b) => b.state === 'done'), 'the palisade was not finished');
  assert.equal(w.stock.log, 4);
  assert.equal(w.canPlace('palisade', s.ex, z), false); // not over itself
  assert.equal(w.canPlace('wall', s.ex, z), true); // stone over timber
  assert.equal(w.canPlace('gate', s.ex + 1, z), true);
  const stone = w.addBuilding('wall', s.ex, z, true);
  assert.equal(w.buildingAt(s.ex, z), stone);
  assert.equal(w.canPlace('palisade', s.ex, z), false); // and not timber back over stone
  assert.equal(w.wallLinks(s.ex, z), 0b0011);
  assert.ok(w.maxHp(stone) > 2 * w.maxHp(w.buildingAt(s.ex - 1, z)));
});

test('a garrison holds its walls: nobody sallies at the gate until somebody is through them', () => {
  const w = make('level13', { raids: [] }), B = w.battle, hold = B.camps[1];
  const mine = B.squads.filter((q) => q.team === 0);
  mine.forEach((q, i) => { q.x = 43.5 + i * 2.2; q.z = 26.6; q.dir = Math.PI; for (const u of q.units) { u.x = q.x + (u.id % 3) * 0.5; u.z = q.z + (u.id % 2) * 0.5; } }); // (drawn up right under the gate)
  run(w, 10);
  const out = B.squads.filter((q) => q.home && B.campOf(q) === hold && q.units.some((u) => u.z > 25));
  assert.equal(out.length, 0, `${out.map((q) => q.kind)} came out`);
  // (their archers shoot from behind the wall all the same)
  assert.ok(B.losses[0] > 0 || mine.some((q) => q.units.some((u) => u.hp < u.maxHp)), 'nobody was shot at from the walls');
  // (and ours, left to themselves, do not start on the gate of their own accord)
  assert.ok(mine.every((q) => q.order === 'hold'), mine.map((q) => q.order).join(' '));
  w.demolish(w.buildingAt(46, 24), true);
  let fought = false;
  run(w, 8, () => (fought ||= B.squads.some((q) => q.home && B.campOf(q) === hold && (q.order === 'attack' || q.order === 'charge' || q.melee))));
  assert.ok(fought, 'with the gate down they still did not fight');
});

// a ring of finished wall laid slantwise (a diamond) round (cx, cz)
function diamond(w, cx, cz, r, team = 0, state = true) {
  const out = [];
  for (let k = 0; k < r; k++) for (const [x, z] of [[cx + k, cz - r + k], [cx + r - k, cz + k], [cx - k, cz + r - k], [cx - r + k, cz - k]]) { w.clearTile(x, z); w.road[w.idx(x, z)] = 0; w.roadSites.delete(w.idx(x, z)); out.push(w.addBuilding('wall', x, z, state, team)); }
  return out;
}

test('a wall that runs slantwise keeps soldiers out as well as one that runs square', () => {
  const w = make('level6', { camps: [[], [], []] }), B = w.battle;
  for (const sq of [...B.squads]) { for (const u of sq.units) { u.dead = true; u.deadT = 99; } sq.units = []; }
  for (let z = 22; z <= 44; z++) for (let x = 22; x <= 44; x++) { w.clearTile(x, z); w.ground[w.idx(x, z)] = 0; }
  run(w, 8);
  const walls = diamond(w, 32, 32, 5, 1);
  for (const b of walls) b.hp = 1e9; // (nobody is to get in by breaking it)
  const inside = B.addSquad(1, 'bowman', 4, 32.5, 32.5, 0, 2), out = B.addSquad(0, 'axeman', 12, 32.5, 41.5, Math.PI, 4);
  inside.home = { x: 32.5, z: 32.5, dir: 0 };
  B.live = w.units.filter((u) => u.squad && !u.dead);
  assert.equal(w.findPath(32, 41, 32, 33), null);
  B.attack(out, inside, true);
  const m = w.walledIn(1);
  let through = 0;
  run(w, 90, () => { for (const u of out.units) if (m[Math.floor(u.z) * N + Math.floor(u.x)]) through++; return through > 0; });
  assert.equal(through, 0, 'somebody got through a slantwise wall that was still standing');
});

test('a gate can be set where a road runs through a wall, and a great tower is built though its south side is walled up', () => {
  const w = make('level11');
  // a wall across the village street, either side of the road, then the gate in the gap
  for (const x of [30, 31, 33, 34]) w.addBuilding('wall', x, 42);
  assert.ok(w.road[w.idx(32, 42)], 'no road there to try it on');
  assert.equal(w.canPlace('gate', 32, 42), true);
  // a great tower with a wall run into the middle of its south face, where its stone would have been set down
  let at = null;
  for (let z = 26; z < 34 && !at; z++) for (let x = 24; x < 40 && !at; x++) if (w.canPlace('bastion', x, z) && w.canPlace('wall', x + 1, z + 2)) at = [x, z];
  const t = w.addBuilding('bastion', at[0], at[1]);
  w.addBuilding('wall', t.ex, t.ez);
  run(w, 420, () => t.state === 'done');
  assert.equal(t.state, 'done', `the great tower stood at ${t.progress.toFixed(2)}`);
});

test('every piece of a slantwise ring gets its stone, whichever side of it the carriers can reach', () => {
  const w = make(), s = w.store;
  w.stock.stone = 80;
  const walls = diamond(w, 34, 43, 4, 0, false); // (on the open ground south of the hearth: no gate, so the carriers must come at every piece from outside)
  run(w, 600, () => walls.every((b) => b.state === 'done'));
  assert.deepEqual(walls.filter((b) => b.state !== 'done').map((b) => `${b.x},${b.z}`), []);
});

test('soldiers sent at a building behind a wall go at the wall first, and at the building when it is down', () => {
  const w = make('level6', { camps: [[], [], []] }), B = w.battle;
  for (const sq of [...B.squads]) { for (const u of sq.units) { u.dead = true; u.deadT = 99; } sq.units = []; }
  for (let z = 22; z <= 44; z++) for (let x = 22; x <= 44; x++) { w.clearTile(x, z); w.ground[w.idx(x, z)] = 0; }
  run(w, 8);
  ring(w, 28, 28, 36, 34, 1);
  const hall = w.addBuilding('chapel', 31, 30, true, 1), mine = B.addSquad(0, 'swordsman', 12, 32.5, 39.5, Math.PI, 4);
  B.live = w.units.filter((u) => u.squad && !u.dead);
  B.raze(mine, hall);
  run(w, 6);
  assert.ok(mine.prey && mine.prey.def.ring, `they are at ${mine.prey?.type}`);
  run(w, 400, () => hall.state === 'gone');
  assert.equal(hall.state, 'gone');
});

test('a wall can be carried right up to a crag and to the water: every tile a man can stand on will take one, and a wall across the whole country leaves no way round its ends', () => {
  let checked = 0;
  for (const scenario of ['level11', 'level12', 'level13', 'castle', 'siege']) {
    const w = make(scenario);
    // every tile of open ground takes a wall, however steep it is or close to the water
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const i = w.idx(x, z);
      if (w.ground[i] >= 2 || w.bld[i] || w.road[i] || w.rockAt[i] || w.propAt[i] || w.fieldAt[i]) continue;
      if (w.treeAt[i] && w.trees.get(w.treeAt[i] - 1).reserved) continue;
      assert.ok(w.canPlace('wall', x, z), `${scenario}: no wall at ${x},${z}`);
      assert.ok(w.canPlace('walltower', x, z), `${scenario}: no tower at ${x},${z}`);
    }
    // a wall from one side of the map to the other, on every tile of a row that can be walked: nobody crosses it
    // but by breaking it (crags, boulders and water see to the rest)
    // (the row that has most open ground on it, of those nothing is built on or beside)
    const land = (z) => { let n = 0; for (let x = 0; x < N; x++) if (w.ground[w.idx(x, z)] < 2) n++; return n; };
    const row = Array.from({ length: N - 8 }, (_, k) => k + 4).filter((z) => { for (let x = 0; x < N; x++) if (w.bld[w.idx(x, z)] || w.bld[w.idx(x, z - 1)] || w.bld[w.idx(x, z + 1)]) return false; return true; }).sort((p, q) => land(q) - land(p))[0];
    if (row === undefined) continue;
    let laid = 0;
    for (let x = 0; x < N; x++) {
      const i = w.idx(x, row);
      if (w.ground[i] >= 2 || w.rockAt[i] || w.propAt[i]) continue;
      w.road[i] = 0; w.fieldAt[i] = 0;
      assert.ok(w.canPlace('wall', x, row), `${scenario}: no wall at ${x},${row}`);
      w.addBuilding('wall', x, row, true);
      laid++;
    }
    assert.ok(laid > 5, scenario);
    const open = (z) => { for (let x = 4; x < N - 4; x++) if (w.walkable(x, z)) return [x, z]; return null; };
    let a = null, b = null;
    for (let z = row - 2; z > 1 && !a; z--) a = open(z);
    for (let z = row + 2; z < N - 1 && !b; z++) b = open(z);
    if (!a || !b) continue;
    w.side = 1;
    const round = w.findPath(a[0], a[1], b[0], b[1], false, 0), through = w.findPath(a[0], a[1], b[0], b[1], false, 0, true);
    w.side = 0;
    checked++;
    assert.equal(round, null, `${scenario}: a way round the wall along row ${row}, from ${a} to ${b}`);
    assert.ok(through, `${scenario}: and no way through it either`);
  }
  assert.ok(checked >= 3, `only ${checked} of the walls across the map could be tried`);
});
