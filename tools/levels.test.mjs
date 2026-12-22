// Levels III to XVI: that each one can be made and played, and that what they add to the game (seams of ore, raids,
// watchtowers, defeat) does what it says. Run with: node --test tools/
import test from 'node:test';
import assert from 'node:assert/strict';
import { World, BUILDINGS, SEAMS, N } from '../src/world.js';
import { SCENARIOS } from '../src/levels.js';
import { saveText, loadText } from '../src/save.js';
import { LEVELS as LEVEL_LIST } from '../src/level-list.js';
import { HULLS } from '../src/hulls.js';
import { strand, voyage } from '../src/sea.js';

const make = (level, opts = {}) => new World(11, { scenario: `level${level}`, fog: false, ...opts });
const run = (w, seconds, until = () => false) => { for (let t = 0; t < seconds && !until(); t += 0.05) { w.update(0.05); w.events.length = 0; } };
const LEVELS = Object.keys(SCENARIOS).map((k) => +k.slice(5));
// Where a ship of ours lies at a level's shipyard (at the first place that will take one, if it has still to be built),
// and where ships of either side would put people ashore who are bound for a place.
const berth = (w) => {
  let yard = w.buildings.find((b) => b.def.ships && !b.team);
  for (let i = 0; i < N * N && !yard; i++) if (w.canPlace('shipyard', i % N, (i / N) | 0)) yard = w.found('shipyard', i % N, (i / N) | 0);
  return yard?.pier?.berth;
};
const landing = (w, from, x, z, side = 0) => from && strand(w, from, x, z, HULLS.cog.clear, { side, bounds: w.battle.bounds });

test('there are fourteen of them, III to XVI', () => assert.deepEqual(LEVELS, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]));

// (level XIII once asked for a siege workshop that its building menu did not offer)
test('whatever a level asks to have built is on its building menu', () => {
  for (const L of LEVELS) {
    const w = make(L), offered = new Set((w.buildGroups || []).flatMap(([, list]) => list));
    for (const g of LEVEL_LIST[L]?.goals || []) if (g.build) assert.ok(offered.has(g.build), `level ${L} asks for a ${g.build}, which cannot be chosen`);
    for (const [, list] of w.buildGroups || []) for (const t of list) assert.ok(BUILDINGS[t], `level ${L} offers a ${t}, which there is no such thing as`);
  }
});

test('a saved game takes the building menu of the level as it now is, not as it was when it was saved', () => {
  const w = make(13);
  run(w, 5);
  w.buildGroups = w.buildGroups.map(([name, list]) => [name, list.filter((t) => t !== 'siegeshop')]); // (as saved before the workshop was put on the menu)
  const text = saveText(w), again = make(13);
  assert.ok(loadText(again, text));
  assert.ok(again.buildGroups.some(([, list]) => list.includes('siegeshop')));
  assert.ok(Math.abs(again.time - w.time) < 1e-9);
});

for (const L of LEVELS) {
  test(`level ${L}: every camp and every raid can reach the village (or the army), and nothing stands in water or on a crag`, () => {
    const w = make(L), B = w.battle;
    for (const b of w.buildings) assert.ok(!b.def.wall || w.wallLinks(b.x, b.z, b.team || 0), `a piece of wall by itself at ${b.x},${b.z}`);
    for (const b of w.buildings) for (let dz = 0; dz < b.h; dz++) for (let dx = 0; dx < b.w; dx++) assert.ok(w.ground[w.idx(b.x + dx, b.z + dz)] < 2, `${b.type} at ${b.x},${b.z}`);
    for (const u of w.units) assert.ok(HULLS[u.kind] ? w.ground[w.idx(Math.floor(u.x), Math.floor(u.z))] === 2 : w.ground[w.idx(Math.floor(u.x), Math.floor(u.z))] < 2, `${u.kind} at ${u.x.toFixed(1)},${u.z.toFixed(1)}`);
    if (!B) return;
    const home = w.store ? [w.store.ex, w.store.ez] : [Math.floor(w.centre.x), Math.floor(w.centre.z)];
    const plan = (w._raidPlan || []).flatMap((r) => [r, ...(r.also || [])]), lie = w.battle.camps.some((c) => c.afloat) && berth(w);
    // (over the water: what ships of theirs set out for they can land at, and what we have to go for can be landed at too)
    for (const r of plan) if (r.ships) assert.ok(landing(w, { x: r.from[0], z: r.from[1] }, home[0], home[1], 1), `no way over the water for a raid from ${r.from}`);
    if (lie) for (const c of B.camps) assert.ok(c.afloat ? voyage(w, lie.x, lie.z, c.x, c.z, HULLS.galleon.clear) : landing(w, lie, c.x, c.z, 1), `no way over the water to ${c.name}`); // (up from the beach by his own gates: they have to be broken in for anybody else)
    const from = [...B.camps.filter(() => !lie).map((c) => [c.x, c.z, c.name]), ...plan.filter((r) => !r.ships).map((r) => [...r.from, 'a raid'])];
    w.side = 1; // (the enemy's own steps: his gates stand open to him)
    for (const [x, z, name] of from) {
      const p = B.openNear(x, z);
      // (where the village is walled in, a way that goes through the wall: that is what the raid is for)
      assert.ok(w.findPath(Math.floor(p.x), Math.floor(p.z), home[0], home[1], false, B.margin, w.buildings.some((o) => o.def.ring && !o.team)), `no way from ${name} at ${x},${z}`);
    }
    w.side = 0;
  });

  test(`level ${L}: a game half played can be saved and picked up again`, () => {
    const w = make(L);
    run(w, 400);
    const v = make(L);
    assert.ok(loadText(v, saveText(w, { cam: { tx: 1 } })), 'the save would not load');
    assert.equal(v.units.length, w.units.length);
    assert.equal(v.buildings.length, w.buildings.length);
    if (w.battle) { assert.equal(v.battle.alive(1), w.battle.alive(1)); assert.equal(v.battle.camps.length, w.battle.camps.length); assert.equal(v.battle.waves.length, w.battle.waves.length); }
    run(v, 60);
    assert.ok(Math.abs(v.clock - w.clock - 60) < 0.2);
  });
}

test('a mine goes only where there is a seam of what it digs, and every seam a level offers can be mined', () => {
  for (const L of LEVELS) {
    const w = make(L);
    const kinds = new Set(w.oreAt), menu = (w.buildGroups || []).flatMap((g) => g[1]);
    for (const type of ['coalmine', 'ironmine', 'goldmine']) {
      const def = BUILDINGS[type];
      if (!menu.includes(type)) continue;
      assert.ok(kinds.has(SEAMS.indexOf(def.seam)), `level ${L} offers a ${type} and has no ${def.seam}`);
      let on = 0, off = 0;
      for (let z = 2; z < N - 3; z++) for (let x = 2; x < N - 3; x++) if (w.canPlace(type, x, z)) { if (w.onSeam(def, x, z) >= 2) on++; else off++; }
      assert.ok(on > 0, `level ${L}: nowhere to put a ${type}`);
      assert.equal(off, 0, `level ${L}: a ${type} off its seam`);
    }
  }
});

test('raiders burn an undefended village, building by building, and the level is lost with the storehouse', () => {
  const w = make(4);
  run(w, 1500, () => w.lost);
  assert.equal(w.lost, 'store');
  assert.ok(w.scorch.length >= 5, `${w.scorch?.length} buildings burnt`);
  assert.ok(w.notes.some((n) => n.kind === 'alarm') && w.notes.some((n) => n.kind === 'bad'));
});

test('watchtowers shoot raiders down', () => {
  const quiet = [{ at: 5, from: [17.5, 7.5], band: [['militia', 4, 4]] }];
  const bare = make(4, { raids: quiet }), held = make(4, { raids: quiet });
  for (const [x, z] of [[15, 30], [19, 30], [17, 33]]) assert.ok(held.found('watchtower', x, z));
  run(bare, 240); run(held, 240);
  assert.equal(bare.battle.alive(1), 4);
  assert.equal(held.battle.alive(1), 0, 'the towers did not stop four militia');
  assert.equal(held.battle.wavesBeaten(), 1);
  assert.ok(!held.scorch);
});

test('a level with no village is lost with its last soldier', () => {
  const w = make(6);
  for (const s of w.battle.squads) if (s.team === 0) { for (const u of s.units) { u.dead = true; u.deadT = 0; } s.units.length = 0; }
  run(w, 2);
  assert.equal(w.lost, 'army');
});

test('the tithe is called for one lot at a time: each is taken when it is ready, and the level is lost with the first that is late', () => {
  const w = make(7), dues = w.rules.dues;
  assert.equal(dues.length, 5);
  for (let i = 1; i < dues.length; i++) assert.ok(dues[i].by > dues[i - 1].by);
  w.stock[dues[0].res] = dues[0].n + 3; w.stock[dues[1].res] = dues[1].n + 50; w.stock[dues[2].res] = 0;
  run(w, 2);
  assert.equal(w.shipped, 2); // (the second lot was lying ready, so it went with the next tick)
  assert.equal(w.stock[dues[0].res], 3);
  assert.equal(w.lost, null);
  const v = make(7);
  v.won = true;
  w.clock = v.clock = dues[2].by - 1;
  run(w, 3); run(v, 3);
  assert.equal(w.lost, 'time');
  assert.equal(v.lost, null);
});

const kill = (w, c) => { for (const s of w.battle.squads) if (s.home && w.battle.campOf(s) === c) { for (const u of s.units) { u.dead = true; u.deadT = 99; } s.units = []; } };

test('a camp that falls gives up its stores and its captives', () => {
  const w = make(8, { raids: [] }), B = w.battle, c = B.camps[0], axes = w.stock.axe, ours = B.alive(0);
  kill(w, c);
  run(w, 2);
  assert.equal(w.stock.axe, axes + c.spoils.axe);
  assert.equal(B.alive(0), ours + c.freed.reduce((n, f) => n + f[1], 0));
  assert.ok(w.notes.some((n) => n.kind === 'good' && n.text.includes(c.name)));
  run(w, 2);
  assert.equal(w.stock.axe, axes + c.spoils.axe); // (once only)
});

test('what lies out in the country is found by the first soldiers to reach it, and every such thing can be reached', () => {
  for (const L of LEVELS) {
    const w = make(L, { raids: [] }), B = w.battle, finds = w.script?.finds || [];
    const home = w.store ? [w.store.ex, w.store.ez] : [Math.floor(w.centre.x), Math.floor(w.centre.z)];
    const lie = B?.camps.some((c) => c.afloat) && berth(w);
    for (const f of finds) assert.ok(lie ? voyage(w, lie.x, lie.z, f.x, f.z, HULLS.cog.clear) || landing(w, lie, f.x, f.z) : w.findPath(home[0], home[1], Math.floor(f.x), Math.floor(f.z), true, B.margin), `level ${L}: no way to the find at ${f.x},${f.z}`);
    for (const p of w.props) if (!p.afloat) assert.ok(w.ground[w.idx(p.x, p.z)] < 2, `level ${L}: ${p.kind} at ${p.x},${p.z}`);
  }
  const w = make(3, { raids: [] }), f = w.script.finds[0], iron = w.stock.iron, s = w.battle.squads.find((q) => q.team === 0);
  run(w, 2);
  assert.equal(f.done, false);
  for (const u of s.units) { u.x = f.x + 1; u.z = f.z + 1; }
  run(w, 2);
  assert.equal(f.done, true);
  assert.equal(w.stock.iron, iron + f.give.iron);
});

test('the warlord answers each camp that falls: his horsemen for the first, his last host for the second', () => {
  const w = make(10, { raids: [] }), B = w.battle;
  run(w, 5);
  assert.equal(B.waves.length, 0);
  kill(w, B.camps[0]);
  run(w, 80);
  assert.equal(B.waves.length, 1);
  kill(w, B.camps[1]);
  run(w, 90);
  assert.equal(B.waves.length, 2);
  run(w, 60);
  assert.equal(B.waves.length, 2);
});

test('robbers come down on the village in the hills while it forges, for as long as they hold the pass', () => {
  const w = make(3), B = w.battle;
  w.clock = 290;
  run(w, 15);
  assert.equal(B.waves.length, 1);
  kill(w, B.camps[0]);
  assert.equal(w.nextRaid(), null);
});

test('soldiers standing easy get over their wounds', () => {
  const w = make(6), s = w.battle.squads.find((q) => q.team === 0);
  for (const u of s.units) u.hp = 1;
  run(w, 60);
  assert.ok(s.units.every((u) => u.hp === u.maxHp), s.units.map((u) => u.hp).join(' '));
});

test('nothing happens to a level waiting behind the title menu', () => {
  const w = make(4);
  w.live = false;
  run(w, 600);
  assert.equal(w.clock, 0);
  assert.equal(w.battle.waves.length, 0);
});

test('by the fire of a camp they have taken, soldiers mend three times as fast', () => {
  const w = make(6), B = w.battle, c = B.camps[0];
  kill(w, c);
  run(w, 1);
  assert.ok(c.taken);
  const near = B.addSquad(0, 'axeman', 4, c.x + 1, c.z + 2, 0, 4), far = B.squads.find((q) => q.team === 0 && q !== near && q.units.length && Math.hypot(q.cx - c.x, q.cz - c.z) > 12);
  B.live = w.units.filter((u) => u.squad && !u.dead);
  for (const u of [...near.units, ...far.units]) u.hp = 1;
  run(w, 9);
  assert.equal(near.units[0].hp, 3); // (two wounds mended in the time one takes anywhere else)
  assert.equal(far.units[0].hp, 1);
});
