// The graphics settings and the two things done to models and scenery to draw them faster. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PRESETS, BEST, RES, TERRAIN, LIGHT, AA, SLIDERS, fromPreset, tidy, resolve } from '../src/quality.js';
import { Geo, weld, weldLods, casterGeometry } from '../src/geo.js';
import { BUILDERS, buildingModel } from '../src/buildings.js';
import { Scatter, Sight } from '../src/cull.js';
import { treeModel, shrubModel, stoneModel, TREE_VARIANTS, SHRUB_VARIANTS } from '../src/nature.js';

test('every preset lands on a step of every slider, on any screen', () => {
  const tables = { res: RES, terrain: TERRAIN, light: LIGHT, aa: AA };
  for (const ratio of [1, 1.25, 1.5, 2]) {
    for (let i = 0; i <= BEST; i++) {
      const set = fromPreset(i, ratio);
      for (const S of SLIDERS) {
        assert.ok(tables[S.key][set[S.key]] !== undefined, `${PRESETS[i].name}: ${S.key} = ${set[S.key]}`);
        assert.equal(Object.keys(tables[S.key]).length, S.steps.length, `${S.key}: a name for every step`);
      }
      // never sharper than the preset asks for by more than a step, never softer than it asks
      const got = resolve(set, ratio).ratio, want = Math.min(ratio, PRESETS[i].ratio);
      assert.ok(got >= want - 0.02 && got <= want + ratio * 0.125 + 0.02, `${PRESETS[i].name} on a ${ratio}x screen draws ${got}, wanted ${want}`);
    }
  }
});

test('the best preset is every slider at its top, and each step down gives something up', () => {
  assert.deepEqual(fromPreset(BEST, 2), { res: 5, terrain: 4, light: 4, aa: 3 });
  let last = Infinity;
  for (let i = BEST; i >= 0; i--) {
    const s = fromPreset(i, 2), sum = s.res + s.terrain + s.light + s.aa;
    assert.ok(sum < last, `${PRESETS[i].name} is lighter than the one above it`);
    last = sum;
  }
  const low = resolve(fromPreset(0, 2), 2);
  assert.equal(low.shadow, 0); assert.equal(low.ao, false); assert.equal(low.aa, null); assert.equal(low.grass, 0);
});

test('a saved setting that makes no sense is put right', () => {
  const best = fromPreset(BEST, 2);
  assert.deepEqual(tidy({ res: 9, terrain: 'x', light: 2 }, best), { res: 5, terrain: 4, light: 2, aa: 3 });
  assert.deepEqual(tidy(null, best), best);
});

test('welding joins corners that are alike and leaves the triangles as they were', () => {
  const box = new THREE.BoxGeometry(1, 2, 3).toNonIndexed(), ball = new THREE.SphereGeometry(1, 12, 8).toNonIndexed();
  for (const [g, most] of [[box, 24], [ball, 120]]) {
    const w = weld(g), P = g.attributes.position, Q = w.attributes.position, N = g.attributes.normal, M = w.attributes.normal;
    assert.equal(w.index.count, P.count, 'as many corners named as there were');
    assert.ok(Q.count <= most, `${Q.count} corners kept of ${P.count}`);
    for (let i = 0; i < P.count; i++) {
      const j = w.index.getX(i);
      assert.ok(Math.abs(P.getX(i) - Q.getX(j)) < 1e-4 && Math.abs(P.getY(i) - Q.getY(j)) < 1e-4 && Math.abs(P.getZ(i) - Q.getZ(j)) < 1e-4);
      assert.ok(Math.abs(N.getX(i) - M.getX(j)) < 1e-4 && Math.abs(N.getY(i) - M.getY(j)) < 1e-4 && Math.abs(N.getZ(i) - M.getZ(j)) < 1e-4, 'a hard edge stays two corners');
    }
  }
  assert.equal(weld(weld(box)).index.count, 36, 'welding twice changes nothing');
});

test("a model's shadow caster has every triangle of every part, one-sided parts first", () => {
  const parts = [{ key: 'a', geometry: weld(new THREE.BoxGeometry(1, 1, 1).toNonIndexed()) }, { key: 'b', geometry: new THREE.BoxGeometry(2, 2, 2).toNonIndexed() }];
  const c = casterGeometry(parts, (key) => key === 'b');
  assert.equal(c.index.count, 72);
  assert.deepEqual(c.groups.map((g) => [g.start, g.count, g.materialIndex]), [[0, 36, 0], [36, 36, 1]]);
  assert.equal(c.attributes.position.count, 16, 'eight corners to a box, with nothing but their places to tell them apart');
  assert.equal(casterGeometry([parts[0]], () => false).groups.length, 1, 'no empty group for a side nothing has');
});

test('scenery out of sight is not handed over, and its shadow keeps it in', () => {
  const cam = new THREE.PerspectiveCamera(30, 1.5, 1, 4000);
  cam.position.set(0, 30, 30); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
  const mat = new THREE.MeshBasicMaterial(), sc = new Scatter([{ geometry: new THREE.BoxGeometry(1, 2, 1), material: mat }, { geometry: new THREE.BoxGeometry(2, 1, 2), material: mat }], 8);
  const at = (x, z, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
  sc.setMatrixAt(0, at(0, 0)); // in the middle of the picture
  sc.setMatrixAt(1, at(300, 0)); // far off to one side
  sc.setMatrixAt(2, at(2, 2, 0)); // of no size: felled, or built over
  sc.setMatrixAt(3, at(-1, 1));
  sc.setColorAt(1, 3, new THREE.Color(1, 0, 0));
  const sight = new Sight();
  assert.equal(sight.sees(300, 0, 0, 1), true, 'everything, until a camera has been looked through');
  sight.look(cam, null);
  sc.cull(sight);
  assert.equal(sc.shown, 2);
  assert.equal(sc.meshes[0].count, 2); assert.equal(sc.meshes[1].count, 2);
  assert.equal(sc.meshes[0].instanceMatrix, sc.meshes[1].instanceMatrix, 'one list of places for all the parts');
  assert.deepEqual([...sc.places.array.slice(16 + 12, 16 + 15)], [-1, 0, 1], 'the second one drawn is the fourth one placed');
  assert.deepEqual([...sc.meshes[1].instanceColor.array.slice(3, 6)], [1, 0, 0], 'and brings its colour with it');
  const stamp = sight.stamp;
  sight.look(cam, null);
  assert.equal(sight.stamp, stamp, 'a camera that has not moved is not looked through again');
  // something just out of the picture, on the side the sun is on, throws its shadow in
  const edge = 20; // (the picture is some 17 across to either side, down on the ground)
  assert.equal(sight.sees(edge, 1, 0, 1), false);
  sight.look(cam, new THREE.Vector3(0.9, 0.3, 0).normalize());
  assert.equal(sight.sees(edge, 1, 0, 1), true);
  assert.equal(sight.sees(-edge, 1, 0, 1), false, 'but not from the far side');
  sc.setShare(0.5); sc.cull(sight);
  assert.equal(sc.shown, 1, 'a thinner scatter draws the first so-many');
});

test('a figure modelled on another thread is the figure that would have been modelled here', async () => {
  const { makeVillager, packFigure, unpackFigure, figureKey, figureMade, clearPeopleCache } = await import('../src/people.js');
  const { STYLES } = await import('../src/styles.js');
  const one = new THREE.MeshStandardMaterial();
  const mats = () => new Proxy({}, { get: (t, k) => t[k] || one, set: (t, k, v) => { t[k] = v; return true; } });
  const pal = Object.values(STYLES)[0].pal, team = { color: '#cc342c', dark: '#8a211c', trim: '#f4efe2' };
  const sum = (a) => { let h = 0; for (let i = 0; i < a.length; i++) h = (h * 31 + Math.round(a[i] * 1000)) | 0; return h; };
  const look = (v) => [...v.far, ...v.dist, ...v.near].filter((m) => m.geometry).map((m) => {
    const g = m.geometry;
    return [g.attributes.position.count, g.index.count, ...['position', 'normal', 'color', 'skinIndex', 'skinWeight'].map((n) => sum(g.attributes[n].array)), sum(g.index.array), g.boundingSphere.radius.toFixed(4)].join('/');
  });
  for (const [kind, variant, t] of [['carrier', 1, null], ['knight', 6, team]]) {
    clearPeopleCache();
    const here = makeVillager(kind, variant, mats(), pal, t), want = look(here), joints = here.skeleton.bones.length;
    clearPeopleCache();
    const key = figureKey(kind, variant, t);
    // as the helper does it, and as its post arrives: copied, with the numbers themselves handed over
    const { data, transfer } = packFigure(kind, variant, pal, t, {});
    assert.equal(figureMade(key), false, 'nothing is kept where it was modelled');
    unpackFigure(key, structuredClone(data, { transfer }));
    assert.equal(figureMade(key), true);
    const there = makeVillager(kind, variant, mats(), pal, t);
    assert.deepEqual(look(there), want, `${kind}: every part, joint for joint`);
    assert.equal(there.skeleton.bones.length, joints);
    assert.ok(there.far.length > 0 && there.dist.length > 0 && there.near.length > 0);
  }
  clearPeopleCache();
});

test('a figure a long way off is drawn from a model of a quarter the triangles, with all that it holds', async () => {
  const { makeVillager, setVillagerDetail, clearPeopleCache, VILLAGER_KINDS } = await import('../src/people.js');
  const { STYLES } = await import('../src/styles.js');
  const mats = new Proxy({}, { get: (t, k) => (t[k] ||= new THREE.MeshStandardMaterial()), set: (t, k, v) => { t[k] = v; return true; } }); // (a material to each name)
  const pal = Object.values(STYLES)[0].pal, team = { color: '#cc342c', dark: '#8a211c', trim: '#f4efe2' };
  const tris = (list) => list.reduce((n, m) => n + m.geometry.index.count / 3, 0);
  // how many triangles hang from one joint, and how tall the whole is
  const on = (list, bone) => list.reduce((n, m) => { const g = m.geometry, si = g.attributes.skinIndex, ix = g.index.array; let k = 0; for (let t = 0; t < ix.length; t += 3) if (si.getX(ix[t]) === bone) k++; return n + k; }, 0);
  clearPeopleCache();
  let far = 0, dist = 0;
  for (const kind of VILLAGER_KINDS) {
    const v = makeVillager(kind, 1, mats, pal, team), f = tris(v.far), d = tris(v.dist);
    far += f; dist += d;
    assert.ok(d > 500 && d < f * 0.38, `${kind}: ${d} triangles a long way off, ${f} far off`);
    assert.equal(v.dist.length, v.far.length, `${kind}: as many strokes as the far model`);
    for (const m of [...v.far, ...v.dist]) assert.ok(m.material !== mats.figure || !m.geometry.attributes.uv, `${kind}: what is drawn in plain colour carries no place in a picture`);
    // what is in the hand is all there (a bow, a pike, a baker's peel: it is how a trade is told from far off)
    const tool = v.skeleton.bones.indexOf(v.j.tool.children[0]);
    if (tool >= 0 && on(v.far, tool)) assert.ok(on(v.dist, tool) > 0, `${kind}: still holds its tool`);
    // and it stands as tall and as wide as the far one, near enough
    const box = (list) => { const b = new THREE.Box3(); for (const m of list) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox); m.geometry.boundingBox = m.boundingBox; } return b; };
    const a = box(v.far), b = box(v.dist);
    for (const k of ['x', 'y', 'z']) { assert.ok(Math.abs(a.min[k] - b.min[k]) < 0.12 && Math.abs(a.max[k] - b.max[k]) < 0.12, `${kind}: the same size (${k}: ${a.min[k].toFixed(2)}..${a.max[k].toFixed(2)} and ${b.min[k].toFixed(2)}..${b.max[k].toFixed(2)})`); }
  }
  assert.ok(dist < far * 0.27, `all the kinds together: ${dist} of ${far}`);

  // which model shows, and which casts the shadow: in full the far one casts it (drawn in nothing); far off the
  // distant one does, where only the sun sees it (layer 1); a long way off the distant one is all there is
  const v = makeVillager('swordsman', 0, mats, pal, team), main = new THREE.Layers(), sun = new THREE.Layers();
  sun.enable(1);
  const state = () => ({
    seen: [v.near, v.far, v.dist].map((l) => l.some((m) => m.visible && m.layers.test(main) && m.material?.colorWrite !== false)),
    casts: [v.near, v.far, v.dist].map((l) => l.some((m) => m.visible && m.castShadow && m.layers.test(sun))),
  });
  assert.deepEqual(state(), { seen: [true, false, false], casts: [false, true, false] }, 'as it is made: in full');
  setVillagerDetail(v, 1);
  assert.deepEqual(state(), { seen: [false, true, false], casts: [false, false, true] }, 'far off');
  setVillagerDetail(v, 2);
  assert.deepEqual(state(), { seen: [false, false, true], casts: [false, false, true] }, 'a long way off');
  setVillagerDetail(v, true);
  assert.deepEqual(state(), { seen: [false, true, false], casts: [false, false, true] }, 'and back (true is far, as it was)');
  setVillagerDetail(v, 0);
  assert.deepEqual(state(), { seen: [true, false, false], casts: [false, true, false] }, 'and in full again');
  assert.equal(v.low, 0);
  clearPeopleCache();
});

test('distant figures are moved every frame at the best setting, and never more often lower down', () => {
  assert.equal(TERRAIN[4].figures, 1);
  for (let i = 3; i >= 1; i--) assert.ok(TERRAIN[i].figures >= TERRAIN[i + 1].figures);
});

// ---- buildings near and far (geo.js: Geo.lods; buildings.js)
const madeWithLods = (f) => { Geo.lods = true; try { const g = new Geo(3); f(g); return g.build(); } finally { Geo.lods = false; } };
const trisOf = (parts) => parts.reduce((n, p) => n + (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3, 0);

test('a model made near and far is still the same model in full', () => {
  for (const type of ['woodcutter', 'storehouse', 'mill']) {
    const plain = buildingModel(type), lods = buildingModel(type, { lods: true });
    assert.equal(lods.parts.length, plain.parts.length);
    plain.parts.forEach((p, i) => {
      const q = lods.parts[i];
      assert.equal(q.key, p.key);
      assert.deepEqual(q.stageEnds, p.stageEnds);
      for (const name of Object.keys(p.geometry.attributes)) assert.deepEqual(q.geometry.attributes[name].array, p.geometry.attributes[name].array, `${type} ${p.key} ${name}`);
    });
  }
});

test('near to, only what the camera cannot see is left out; far off, the small and the hidden go too', () => {
  const parts = madeWithLods((g) => {
    g.mat('rock').box(0, 0, 0, 3, 1, 1); // a block of a house
    g.mat('thatch').box(0, 1, 0, 3.4, 0.1, 1.6); // its roof, overhanging all round
    g.mat('wood').box(1.5, 0.3, 0, 0.2, 0.2, 0.2); // a beam end, half sunk in its east wall
    g.mat('iron').box(0.3, 1.095, 0.3, 0.01, 0.01, 0.01); // a nail in the roof
    g.mat('planks').box(0, 0.2, -0.62, 0.18, 0.18, 0.18); // a crate hung on the back wall under the eaves: out of sight from the south
    g.mat('paint').box(0, 0, 0.62, 0.18, 0.18, 0.18); // and one standing on the ground in front
  });
  const part = (list, key) => list.find((p) => p.key === key);
  const seen = (key) => part(parts, key).seen.reduce((a, b) => a + b, 0);
  assert.equal(seen('rock'), 12, 'the house keeps every face, its back too');
  assert.equal(seen('wood'), 10, 'the beam end loses the face that is in the wall');
  assert.equal(seen('iron'), 10, 'the nail its sunk underside');
  assert.equal(seen('planks'), 12, 'the crate behind is all there near to: looking steeply down, the camera can see the back of things');
  assert.equal(seen('paint'), 10, 'the crate in front loses the face it stands on');
  const far = (key) => { const p = part(parts.far, key); return p ? p.geometry.attributes.position.count / 3 : 0; };
  assert.equal(far('rock'), 12);
  assert.equal(far('thatch'), 12);
  assert.equal(far('wood'), 6, 'far off the beam end loses its north face and its underside as well');
  assert.equal(far('iron'), 0, 'a nail is not drawn far off');
  assert.equal(far('planks'), 0, 'nor what is behind the house');
  assert.equal(far('paint'), 8, 'what is in front is: less its back and its underside');
  // the sun sees round the back: the crate behind is in the shadow model, the nail is not
  const cast = (key) => { const p = part(parts.cast, key); return p ? p.geometry.attributes.position.count / 3 : 0; };
  assert.equal(cast('planks'), 12);
  assert.equal(cast('iron'), 0);
});

test('a facing is drawn far off as the one face of it that shows', () => {
  const parts = madeWithLods((g) => {
    g.mat('plaster').box(0, 0, 0, 1, 1, 0.4);
    g.mat('rock').box(0, 0.4, 0.2, 0.2, 0.1, 0.07, { skin: 'z+' }); // a stone on its south face
    g.mat('rock').box(0.5, 0.4, 0, 0.07, 0.1, 0.2, { skin: 'x+' }); // and one on its east
  });
  assert.equal(parts.far.find((p) => p.key === 'rock').geometry.attributes.position.count / 3, 4);
  assert.equal(parts.cast.find((p) => p.key === 'rock'), undefined, 'and throws no shadow of its own');
});

test('every building is lighter near to, and far off less than half of what it was', () => {
  let full = 0, far = 0, cast = 0;
  for (const type of Object.keys(BUILDERS)) {
    const m = buildingModel(type, { lods: true });
    const f = trisOf(m.parts), n = m.parts.reduce((s, p) => s + p.seen.reduce((a, b) => a + b, 0), 0), r = trisOf(m.far);
    assert.ok(n < f, `${type}: near ${n} of ${f}`);
    assert.ok(r < f * 0.66, `${type}: far ${r} of ${f}`);
    for (const p of m.far) assert.ok(m.parts.some((q) => q.key === p.key), `${type}: nothing far off that is not there in full (${p.key})`);
    // welded, the near model is the full one's corners over again
    weldLods(m);
    for (const p of m.parts) if (p.near && p.near !== p.geometry) { assert.equal(p.near.attributes.position, p.geometry.attributes.position); assert.ok(p.near.index.count < p.geometry.index.count); }
    full += f; far += r; cast += trisOf(m.cast);
  }
  assert.ok(far < full * 0.4, `far ${far} of ${full}`);
  assert.ok(cast < full * 0.4, `the sun's ${cast} of ${full}`);
});

test('the better the setting, the smaller what a far building or tree may leave out', () => {
  for (let i = 3; i >= 1; i--) assert.ok(TERRAIN[i].small >= TERRAIN[i + 1].small);
  assert.ok(TERRAIN[4].small > 0);
});

// ---- trees, bushes and stones near and far (nature.js; cull.js: Scatter's tiers)

test('scenery is drawn from a plainer model the further off it is, and casts its shadow from a plain one', () => {
  const cam = new THREE.PerspectiveCamera(30, 1.5, 1, 4000);
  cam.position.set(0, 0, 100); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const mat = new THREE.MeshBasicMaterial(), box = (s) => new THREE.BoxGeometry(s, s, s);
  const full = [box(1), box(1)], far = [box(0.9), full[1]], distant = [null, box(0.8)], shadow = [null, box(0.7)];
  const sc = new Scatter(full.map((geometry) => ({ geometry, material: mat })), 8, { tiers: [{ geometries: far, piece: 0.1 }, { geometries: distant, piece: 0.4 }], shadow });
  const at = (x, z, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
  sc.setMatrixAt(0, at(0, 90)); // 10 from the camera
  sc.setMatrixAt(1, at(0, 60)); // 40
  sc.setMatrixAt(2, at(0, 0)); // 100
  sc.setMatrixAt(3, at(0, 80, 0.25)); // 20 off, but a quarter the size: as small in the picture as one 80 off
  sc.setMatrixAt(4, at(44, 0)); // out of the picture (it is 40 to either side there), on the side the sun is on
  for (let i = 0; i < 5; i++) sc.setColorAt(1, i, new THREE.Color(i / 4, 0, 0));
  const sight = new Sight(), sun = new THREE.Vector3(0.9, 0, 0.3).normalize();
  // (a thing one unit across is worth drawing out to 250 off: so the far model is for beyond 25, the distant one for beyond 100)
  sight.look(cam, sun, 250);
  sc.cull(sight);
  const [a, b, c] = sc.lists, k = (l) => l.meshes.map((m) => (m.visible ? m.count : 0));
  assert.deepEqual([k(a), k(b), k(c)], [[1, 1], [3, 3], [0, 0]], 'one in full; two far off and the small one with them');
  assert.deepEqual(k(sc.shade), [0, 5], 'all five cast a shadow, the one out of the picture too, and from the one part that has a plain model');
  assert.deepEqual([b.meshes[0].geometry, b.meshes[1].geometry], far);
  assert.equal(b.meshes[1].instanceColor.array[3], 0.5, 'each brings its colour to the model it is drawn from');
  assert.ok(sc.lists.every((l) => l.meshes.every((m) => !m.castShadow && m.layers.mask === 1)), 'what is seen casts nothing');
  assert.ok(sc.shade.meshes.every((m) => m.castShadow && m.layers.mask === 2), 'and what casts is on the sun\'s own layer');
  sight.look(cam, sun, 50); // a weaker setting: far beyond 5, distant beyond 20
  sc.cull(sight);
  assert.deepEqual([k(a), k(b), k(c)], [[0, 0], [1, 1], [0, 3]], 'the distant model has no first part, and draws none');
  sight.look(cam, null, 50);
  sc.cull(sight);
  assert.deepEqual(k(sc.shade), [0, 0], 'no sun, no shadows');
  // one on the line between two models stays with the one it has
  sight.look(cam, null, 98); sc.cull(sight); // the line at 9.8: it is 10 off, and was last drawn far
  assert.deepEqual(k(a), [0, 0]);
  sight.look(cam, null, 250); sc.cull(sight); sight.look(cam, null, 102); sc.cull(sight); // the line at 10.2: and was last drawn in full
  assert.deepEqual(k(a), [1, 1]);
  // a tier that is the one before it over again is not a second thing to draw
  sc.setModel(full, [{ geometries: far, piece: 0.1 }, { geometries: far, piece: 0.4 }], shadow);
  sight.look(cam, null, 50); sc.cull(sight);
  assert.deepEqual([k(a), k(b), k(c)], [[0, 0], [4, 4], [0, 0]]);
  // and without plainer models, as it ever was: one list, casting its own shadow
  const plain = new Scatter([{ geometry: full[0], material: mat }], 4);
  assert.equal(plain.meshes.length, 1); assert.equal(plain.meshes[0].castShadow, true); assert.equal(plain.shade, null);
});

test('a tree far off has fewer triangles, the same leaves, and a trunk', () => {
  const tris = (parts) => parts.reduce((n, p) => n + p.geometry.index.count / 3, 0), of = (parts, key) => parts.find((p) => p.key === key)?.geometry;
  let full = 0, far = 0, distant = 0, shadow = 0;
  const models = [];
  for (const type of Object.keys(TREE_VARIANTS)) TREE_VARIANTS[type].forEach((_, vi) => models.push([type, treeModel(type, vi), treeModel(type, vi, true)]));
  for (const [type, m, light] of models) {
    const [f, d] = m.tiers, pine = type === 'pine';
    assert.ok(f.piece < d.piece);
    assert.ok(tris(f.parts) < tris(m.parts) * 0.62, `${type}: ${tris(f.parts)} of ${tris(m.parts)}`);
    assert.ok(tris(m.shadow) < tris(m.parts) * 0.3);
    for (const parts of [f.parts, d.parts, m.shadow]) assert.ok(of(parts, pine ? 'pineBark' : 'treeBark').index.count >= 24 * 3, 'the trunk stays at any distance');
    if (!pine) {
      assert.equal(of(f.parts, 'leaves'), of(m.parts, 'leaves'), 'the far model has the very leaves of the full one');
      assert.equal(of(d.parts, 'leaves').index.count * 2, of(m.parts, 'leaves').index.count, 'the distant one, every other clump');
      assert.deepEqual(m.shadow, d.parts);
      assert.equal(of(light.tiers[0].parts, 'treeBark').index.count, of(f.parts, 'treeBark').index.count, 'far off, a light tree is the same tree');
    } else {
      assert.deepEqual(d.parts, f.parts, 'a conifer is not thinned for the eye');
      assert.deepEqual(light.tiers[0].parts, light.parts, 'and a light one is already what the whole one is far off');
      assert.equal(tris(light.parts), tris(f.parts));
    }
    // (nothing plainer stands taller or wider than the tree itself, bar the grown clumps by a little)
    const box = (parts) => parts.reduce((b, p) => b.union(p.geometry.boundingBox), new THREE.Box3());
    const B = box(m.parts).expandByScalar(0.3);
    for (const parts of [f.parts, d.parts, m.shadow]) assert.ok(B.containsBox(box(parts)));
    full += tris(m.parts); far += tris(f.parts); distant += tris(d.parts); shadow += tris(m.shadow);
  }
  assert.ok(far < full * 0.5 && distant < far && shadow < full * 0.22, `far ${far}, distant ${distant}, shadow ${shadow} of ${full}`);
  for (let v = 0; v < SHRUB_VARIANTS; v++) {
    const m = shrubModel(v);
    assert.ok(tris(m.tiers[0].parts) < tris(m.parts) * 0.4);
    assert.ok(tris(m.shadow) < tris(m.parts) * 0.2);
    assert.equal(of(m.shadow, 'treeBark'), undefined, 'a bush far off is all leaves');
  }
  const stone = stoneModel(900, 0.1);
  assert.ok(tris(stone.tiers[0].parts) < tris(stone.parts) * 0.5);
  assert.equal(stone.shadow, stone.tiers[0].parts);
});

test('a material that fades is the material it stands for, with a shader that leaves pixels out', async () => {
  const { fadeMaterial, fadeInstanced, fadeReady, fadeProxies, clearFades } = await import('../src/fade.js');
  clearFades();
  const base = new THREE.MeshStandardMaterial({ color: '#804020', roughness: 0.6 });
  base.onBeforeCompile = (sh) => { sh.seen = true; };
  base.customProgramCacheKey = () => 'its-own';
  const coming = fadeMaterial(base, 0.3), going = fadeMaterial(base, 0.3, true);
  assert.equal(fadeMaterial(base, 0.31), coming, 'one for each step of the way, not one for each mesh');
  assert.notEqual(fadeMaterial(base, 0.9), coming);
  assert.ok(coming.id !== base.id && going.id !== base.id && coming.id !== going.id);
  assert.ok(coming.isMeshStandardMaterial && coming.roughness === 0.6);
  base.emissiveIntensity = 0.7; base.needsUpdate = true;
  assert.equal(coming.emissiveIntensity, 0.7, 'what the one is given afterwards, the other has');
  assert.equal(coming.version, base.version);
  assert.notEqual(coming.customProgramCacheKey(), base.customProgramCacheKey());
  assert.equal(coming.customProgramCacheKey(), going.customProgramCacheKey(), 'one shader between every step, both ways');
  const compile = (m) => { const sh = { uniforms: {}, vertexShader: 'void main() {\n}', fragmentShader: 'void main() {\n}' }; m.onBeforeCompile(sh, null); return sh; };
  const a = compile(coming), b = compile(going);
  assert.ok(a.seen, 'and its own changes to the shader are made first');
  assert.ok(a.fragmentShader.includes('discard') && a.fragmentShader.includes('uniform float hvFade'));
  assert.ok(a.uniforms.hvFade.value > 0 && a.uniforms.hvFade.value === -b.uniforms.hvFade.value, 'the one is drawn in the share of the pixels the other is not');
  // every step from 0 to 1, each way
  const shares = [0, 0.2, 0.5, 0.99, 1, 7].map((t) => compile(fadeMaterial(base, t)).uniforms.hvFade.value);
  assert.ok(shares.every((s, i) => s > 0 && s < 1 && (!i || s >= shares[i - 1])), `${shares}`);
  const many = compile(fadeInstanced(base));
  assert.equal(fadeInstanced(base), fadeInstanced(base));
  assert.ok(many.vertexShader.includes('attribute float aFade') && many.fragmentShader.includes('discard') && !many.uniforms.hvFade);
  assert.notEqual(fadeInstanced(base).customProgramCacheKey(), coming.customProgramCacheKey());
  // nothing fades until its shaders have been asked for and made
  assert.equal(fadeReady(base), false); assert.equal(fadeReady(base, true), false);
  const w = fadeProxies();
  assert.deepEqual(w.group.children.map((m) => [m.isSkinnedMesh === true, Object.getPrototypeOf(m.material) === base]), [[false, true], [true, true]]);
  assert.equal(fadeReady(base), false, 'asked for is not made');
  assert.equal(fadeProxies(), null, 'and they are asked for once');
  w.done();
  assert.ok(fadeReady(base) && fadeReady(base, true));
  let gone = 0;
  coming.addEventListener('dispose', () => gone++); base.addEventListener('dispose', () => { gone += 10; });
  clearFades();
  assert.equal(gone, 1, 'thrown away by itself: the material it stood for is not');
});

test('scenery that goes from one model to another is drawn from both for a quarter of a second', async () => {
  const { FADE_TIME } = await import('../src/fade.js');
  const cam = new THREE.PerspectiveCamera(30, 1.5, 1, 4000);
  cam.position.set(0, 0, 100); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const mat = new THREE.MeshBasicMaterial(), box = (s) => new THREE.BoxGeometry(s, s, s);
  const full = [box(1), box(1)], far = [box(0.9), full[1]], distant = [null, box(0.8)];
  const sc = new Scatter(full.map((geometry) => ({ geometry, material: mat })), 8, { tiers: [{ geometries: far, piece: 0.1 }, { geometries: distant, piece: 0.4 }] });
  const at = (x, z) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
  sc.setMatrixAt(0, at(0, 90)); // 10 from the camera
  sc.setMatrixAt(1, at(0, 60)); // 40
  sc.setMatrixAt(2, at(44, 80)); // out of the picture
  for (let i = 0; i < 3; i++) sc.setColorAt(1, i, new THREE.Color(i / 2, 0, 0));
  const sight = new Sight(), k = (l) => l.meshes.map((m) => (m.visible ? m.count : 0)), counts = () => [...sc.lists, ...sc.fades].map(k).join(' ');
  assert.equal(sc.fades.length, 3);
  assert.ok(sc.fades.every((l, t) => l.meshes.every((m, p) => Object.getPrototypeOf(m.material) === mat && l.has[p] === sc.lists[t].has[p]
    && (!l.has[p] || (m.geometry.attributes.aFade === l.fade && m.geometry.attributes.position === sc.lists[t].meshes[p].geometry.attributes.position)))), 'beside each model, the same one for those that are changing');
  sight.now = 10;
  sight.look(cam, null, 250); sc.cull(sight); // far beyond 25
  assert.equal(counts(), '1,1 1,1 0,0 0,0 0,0 0,0', 'seen for the first time, each is at once what it should be');
  sight.look(cam, null, 50); sc.cull(sight); // a weaker setting: far beyond 5, distant beyond 20
  assert.equal(counts(), '0,0 0,0 0,0 1,1 2,2 0,1', 'both are on the way: the near one from full to far, the other from far to distant');
  const [f0, f1, f2] = sc.fades.map((l) => Array.from(l.fade.array.slice(0, l.k)));
  assert.ok(f0[0] <= 0 && Object.is(Math.sign(f0[0]) || -1, -1) && f1.some((f) => f > 0) && f1.some((f) => f <= 0) && f2[0] > 0, 'going from the one, coming to the other');
  assert.equal(sc.fades[2].meshes[1].instanceColor.array[0], 0.5, 'in its own colour');
  assert.equal(sc.shown, 2);
  sight.now = 10 + FADE_TIME * 0.4; sc.cull(sight); // (nothing else has changed: it goes on all the same)
  assert.equal(counts(), '0,0 0,0 0,0 1,1 2,2 0,1');
  const part = sc.fades.map((l) => Array.from(l.fade.array.slice(0, l.k)));
  assert.ok(Math.abs(part[0][0] + 0.4) < 1e-6 && Math.abs(part[2][0] - 0.4) < 1e-6 && Math.abs(part[1][0] + part[1][1]) < 1e-6, `${part}`);
  sight.now = 10 + FADE_TIME * 1.01; sc.cull(sight);
  assert.equal(counts(), '0,0 1,1 0,1 0,0 0,0 0,0', 'and then from the one alone');
  const was = sc.places.version;
  sc.cull(sight);
  assert.equal(sc.places.version, was, 'after which nothing is done until something changes');
  // one that comes into the picture as the models change has nothing to fade from
  cam.position.x = 44; cam.updateMatrixWorld();
  sight.now = 20; sight.look(cam, null, 250); sc.cull(sight);
  assert.deepEqual(k(sc.lists[0]), [1, 1]); assert.ok(sc.fades.every((l) => l.k === 0));
  // with no clock, no fading; nor where it is not wanted, or there is nothing to go to
  cam.position.x = 0; cam.updateMatrixWorld();
  sight.now = 30; sight.look(cam, null, 250); sc.cull(sight); sight.now = 0; sight.look(cam, null, 50); sc.cull(sight);
  assert.equal(counts(), '0,0 1,1 0,1 0,0 0,0 0,0');
  assert.equal(new Scatter(full.map((geometry) => ({ geometry, material: mat })), 8, { tiers: [{ geometries: far, piece: 0.1 }], fade: false }).fades, null);
  assert.equal(new Scatter(full.map((geometry) => ({ geometry, material: mat })), 8).fades, null);
  // new models: the short lists are of the new ones, and the old views of the old are let go without taking their vertices with them
  const old = sc.fades[0].meshes[0].geometry, full2 = [box(1.1), box(1.1)];
  sc.setModel(full2, [{ geometries: far, piece: 0.1 }, { geometries: distant, piece: 0.4 }]);
  assert.equal(sc.fades[0].meshes[0].geometry.userData.of, full2[0]);
  assert.deepEqual(Object.keys(old.attributes), ['aFade']);
  assert.ok(full[0].attributes.position);
});

test('a figure goes from one of its models to the next with both showing, and casts one shadow', async () => {
  const { makeVillager, setVillagerDetail, fadeVillager, canFadeVillager, clearPeopleCache } = await import('../src/people.js');
  const { fadeProxies, clearFades } = await import('../src/fade.js');
  const { STYLES } = await import('../src/styles.js');
  clearFades();
  const mats = new Proxy({}, { get: (t, k) => (t[k] ||= new THREE.MeshStandardMaterial()), set: (t, k, v) => { t[k] = v; return true; } });
  clearPeopleCache();
  const v = makeVillager('woodcutter', 1, mats, Object.values(STYLES)[0].pal, null);
  const meshes = (list) => list.flatMap((o) => (o.isMesh ? [o] : o.children.filter((m) => m.isMesh)));
  const whole = new Map([...meshes(v.near), ...v.dist].map((m) => [m, m.material]));
  for (const m of v.far) whole.set(m, m.userData.far);
  // (what each is drawn as: nothing, its own material, one that is coming or going, or for the shadow alone)
  const how = (m, shown) => (!shown || !m.visible ? '-' : m.layers.mask !== 1 ? 'sun' : m.material === whole.get(m) ? 'whole' : Object.getPrototypeOf(m.material) !== whole.get(m) ? 'shadow'
    : (() => { const sh = { uniforms: {}, vertexShader: '', fragmentShader: '' }; m.material.onBeforeCompile(sh); return sh.uniforms.hvFade.value > 0 ? 'in' : 'out'; })());
  const state = () => [[v.near, true], [v.far, false], [v.dist, false]].map(([list, group]) => [...new Set((group ? list.flatMap((o) => meshes([o]).map((m) => how(m, o.visible))) : list.map((m) => how(m, true))))].join('+')).join(' ');
  const casts = () => [v.far, v.dist].map((l) => l.every((m) => m.visible && m.castShadow)).join(' ');
  assert.equal(canFadeVillager(v), false, 'not before its shaders are made');
  const w = fadeProxies();
  assert.ok(w.group.children.some((m) => m.isSkinnedMesh));
  w.done();
  assert.equal(canFadeVillager(v), true);
  assert.equal(state(), 'whole shadow -');
  setVillagerDetail(v, 1); fadeVillager(v, 0, 0.3);
  assert.equal(state(), 'out in sun'); assert.equal(casts(), 'false true');
  fadeVillager(v, 0, null);
  assert.equal(state(), '- whole sun');
  setVillagerDetail(v, 2); fadeVillager(v, 1, 0.5);
  assert.equal(state(), '- out in'); assert.equal(casts(), 'false true');
  fadeVillager(v, 1, null);
  assert.equal(state(), '- - whole');
  assert.ok(meshes(v.near).every((m) => m.material === whole.get(m)), 'what took no part is as it was');
  setVillagerDetail(v, 1); fadeVillager(v, 2, 0.5);
  assert.equal(state(), '- in out'); assert.equal(casts(), 'false true');
  setVillagerDetail(v, 0); fadeVillager(v, 1, 0.1); // (and on again before it is there)
  assert.equal(state(), 'in out -'); assert.equal(casts(), 'true false');
  fadeVillager(v, 1, null);
  assert.equal(state(), 'whole shadow -');
  setVillagerDetail(v, 2); fadeVillager(v, 0, 0.9); // (straight from full to distant, as on a weak setting)
  assert.equal(state(), 'out - in');
  setVillagerDetail(v, 0); fadeVillager(v, 2, 0.9);
  assert.equal(state(), 'in shadow out');
  fadeVillager(v, 2, null);
  assert.equal(state(), 'whole shadow -');
});
