// These are the exact indexed meshes and poses shared with the native client.
// Exercise them in plain Node, without WebGL, a canvas or an asset server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { dragonModel, eggModel } from '../src/dragon/model.js';
import { TAKEOFF } from '../src/dragons.js';
import { World } from '../src/world.js';
import { J, MOUTH, makePose, poseDragon, poseEgg, socket, downstroke, chickScale, flightScale, flightY } from '../src/dragon-pose.js';

function checkMesh({ parts, bones }) {
  const joints = new Set(), keys = new Set();
  let span = 0;
  for (const { key, geometry, far } of parts) {
    keys.add(key);
    const { position, normal, skinIndex, skinWeight } = geometry.attributes;
    assert.ok(position.count && geometry.index.count && geometry.index.count % 3 === 0);
    assert.ok(geometry.index.array.every((i) => i < position.count));
    if (far) {
      assert.equal(far.attributes.position, position);
      assert.equal(far.attributes.skinWeight, skinWeight);
      assert.ok(far.index.count <= geometry.index.count && far.index.count % 3 === 0);
      assert.ok(far.index.array.every((i) => i < position.count));
    }
    for (const a of Object.values(geometry.attributes)) {
      assert.equal(a.count, position.count);
      assert.ok(a.array.every(Number.isFinite), key);
    }
    for (let i = 0; i < position.count; i++) {
      const n = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
      if (Math.abs(n - 1) > 1e-4) assert.fail(`${key} has a broken normal at ${i}`);
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        const j = skinIndex.getComponent(i, k), w = skinWeight.getComponent(i, k);
        if (j >= bones || w < 0) assert.fail(`${key} has a broken skin at ${i}`);
        if (w > 0) joints.add(j);
        sum += w;
      }
      if (Math.abs(sum - 1) > 1e-5) assert.fail(`${key} weights sum to ${sum} at ${i}`);
      span = Math.max(span, 2 * Math.abs(position.getX(i)));
    }
  }
  return { keys, joints, span };
}

for (const team of [0, 1]) test(`brood ${team} has complete skins, separate wing web and an adult rider`, () => {
  const adult = checkMesh(dragonModel(team, false, true)), young = checkMesh(dragonModel(team, true, true));
  for (const model of [adult, young]) {
    for (const key of ['membrane', 'leather', 'enamel', 'glow']) assert.ok(model.keys.has(key));
    assert.ok(model.joints.has(J.skull) && model.joints.has(J.jaw));
  }
  assert.ok(adult.span > 11 && adult.span < 13);
  assert.equal(adult.joints.size, J.count);
  assert.ok(!young.joints.has(J.rider) && !young.joints.has(J.train));
  assert.ok(chickScale(0) < chickScale(0.5) && chickScale(0.5) < chickScale(1));
  assert.equal(flightScale({ takeoff: 1.8 }), chickScale(1));
  assert.equal(flightScale({ takeoff: 0 }), 1);
  assert.equal(checkMesh(eggModel(team)).joints.size, 2);
});

test('the jaw opens, the mouth points down at a roof and levels out in an air duel', () => {
  const u = { id: 2, x: 0, z: 0, dir: 0, flyY: 5 };
  const pose = (fire) => poseDragon(makePose(), { ...u, fire }, 1.3);
  const idle = pose(null), roof = pose({ age: 1, x: 0, y: 1, z: 6.5 }), duel = pose({ age: 1, x: 0, y: 5, z: 10.2 });
  const gap = (p) => socket(p, J.jaw, [0, 0.36, 3.58]).distanceTo(socket(p, J.skull, [0, 0.4, 3.58]));
  assert.ok(gap(idle) < 0.13 && gap(roof) > 0.55);
  const mouth = (p) => socket(p, J.skull, MOUTH);
  assert.ok(mouth(roof).y < mouth(duel).y - 1);
  assert.ok(mouth(duel).z > 3.4);
  const shell = makePose(2);
  const top = () => socket(shell, 1, [0, 1.1, 0]);
  poseEgg(shell, 0, 1);
  const shut = top();
  poseEgg(shell, 0, 1, 1);
  assert.ok(shut.distanceTo(top()) > 0.7);
  assert.ok(socket(shell, 0, [0, 0, 0]).length() < 0.001);
});

test('wingbeats follow the game clock, clear the rider and die away into a glide', () => {
  const u = { id: 9, pace: 0, flyY: 6 }, pose = makePose();
  const hand = new Vector3();
  let high = -Infinity, low = Infinity, beats = 0, gliding = 0;
  for (let i = 1; i <= 600; i++) {
    const t = i / 60;
    poseDragon(pose, u, t);
    socket(pose, J.left + 3, [-5.88, -0.11, 0.41], hand);
    assert.ok(hand.x < -2.5);
    high = Math.max(high, hand.y); low = Math.min(low, hand.y);
    if (downstroke(u, t, 1 / 60)) beats++;
    if (downstroke({ ...u, pace: 4.2 }, t, 1 / 60) > 0.2) gliding++;
    for (const bone of pose) assert.ok(Math.abs(bone.quaternion.lengthSq() - 1) < 1e-5);
  }
  assert.ok(high - low > 5);
  assert.ok(beats >= 6 && beats <= 7 && gliding < beats);
  assert.equal(downstroke(u, 0.9, 0), 0);
  assert.ok(flightY({ ...u, deadT: 1.1 }, 0) < u.flyY);
});

test('a launch starts on the same power stroke and roar at any time of day', () => {
  for (const [id, liftedAt] of [[1, 2.5], [73, 435.1]]) {
    const pose = (t) => poseDragon(makePose(), { id, liftedAt, takeoff: TAKEOFF - t }, liftedAt + t);
    const wing = (p) => socket(p, J.right + 3, [5.88, -0.11, 0.41]);
    assert.ok(wing(pose(0.25)).y - wing(pose(0.86)).y > 5);
    assert.ok(downstroke({ id, liftedAt }, liftedAt + 0.09, 0.09) > 0);
    const p = pose(0.44);
    assert.ok(socket(p, J.jaw, [0, 0.36, 3.58]).distanceTo(socket(p, J.skull, [0, 0.4, 3.58])) > 0.55);
  }
});

test('a low pass clears the rocks and the wall tower under the outer wing', () => {
  const w = new World(11, { scenario: 'level14', raids: [] }), B = w.battle;
  const s = B.squads.find((o) => !o.team && o.kind === 'dragon'), u = s.units[0];
  const pose = makePose(), up = new Vector3(0, 1, 0), tip = new Vector3();
  B.move(s, 45, 21);
  let overTower = false;
  for (let i = 0; i < 420; i++) {
    w.update(1 / 30);
    poseDragon(pose, u, w.time);
    for (const side of [-1, 1]) for (const [x, y, z] of [[5.88, -0.11, 0.41], [5.16, -0.28, -1.07], [4.13, -0.4, -2.09]]) {
      socket(pose, (side < 0 ? J.left : J.right) + 3, [side * x, y, z], tip).applyAxisAngle(up, u.dir);
      const tx = u.x + tip.x, tz = u.z + tip.z, b = w.buildingAt(Math.floor(tx), Math.floor(tz));
      assert.ok(u.flyY + tip.y > Math.max(0, w.heightAt(tx, tz)));
      if (b?.type === 'walltower') {
        overTower = true;
        assert.ok(u.flyY + tip.y > w.footY(b) + 3.5);
      }
    }
  }
  assert.ok(overTower);
});
