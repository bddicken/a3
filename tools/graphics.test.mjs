// The graphics settings and the two things done to models and scenery to draw them faster. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PRESETS, BEST, RES, TERRAIN, LIGHT, AA, SLIDERS, fromPreset, tidy, resolve } from '../src/quality.js';
import { weld, casterGeometry } from '../src/geo.js';
import { Scatter, Sight } from '../src/cull.js';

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
  const look = (v) => [...v.far, ...v.near].filter((m) => m.geometry).map((m) => {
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
    assert.ok(there.far.length > 0 && there.near.length > 0);
  }
  clearPeopleCache();
});

test('distant figures are moved every frame at the best setting, and never more often lower down', () => {
  assert.equal(TERRAIN[4].figures, 1);
  for (let i = 3; i >= 1; i--) assert.ok(TERRAIN[i].figures >= TERRAIN[i + 1].figures);
});
