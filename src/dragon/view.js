import * as THREE from 'three';
import { smoothstep } from '../noise.js';
import { fadeMaterial, fadeReady } from '../fade.js';
import { NEST, CLUTCH, TAKEOFF } from '../dragons.js';
import { broodAt, chickScale, downstroke, flightScale, flightY, J, MOUTH, socket } from '../dragon-pose.js';
import { dragonMesh } from './mesh.js';
import { Firelight, makeBreath } from './fire.js';

const start = new THREE.Vector3(), end = new THREE.Vector3(), spark = new THREE.Vector3();
const ball = new THREE.Sphere(), inv = new THREE.Matrix4(), ray = new THREE.Ray();
const wrist = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), hit = new THREE.Vector3();
const body = [
  [J.chest, [0, 0, 0], 1.08], [J.rider, [0, 1.33, 0.03], 0.58],
  [J.throat, [0, 0.5, 1.41], 0.795], [J.skull, [0, 0.771, 2.548], 0.795],
  [J.skull, [0, 0.616, 3.24], 0.421], [J.tail, [0, -0.1, -1.13], 0.686],
  [J.tail + 3, [0, -0.3, -2.25], 0.56], [J.tail + 5, [0, -0.4, -3.31], 0.432],
  [J.tail + 7, [0, -0.331, -4.16], 0.44],
];

export class DragonView {
  constructor(view) {
    this.v = view;
    this.models = new Map();
    this.farms = [];
    this.lights = new Firelight(view.dyn);
    this.frame = 0;
  }
  get(id, team, stage) {
    let m = this.models.get(id);
    if (!m) {
      m = dragonMesh(team, stage);
      if (stage === 'rider') for (const mesh of m.object.children) if (mesh.isMesh) {
        mesh.userData.whole = mesh.material;
        fadeReady(mesh.material, true);
      }
      this.v.dyn.add(m.object);
      this.models.set(id, m);
    }
    m.used = this.frame;
    return m;
  }
  // Test the posed silhouette. Checking the head, torso and segmented tail
  // plus a fan over each wing avoids skinning a hundred thousand triangles
  // on every pointer movement.
  hit(u, caster) {
    const m = this.models.get(u.id);
    if (!m || m.visibility < 0.4) return false;
    ray.copy(caster.ray).applyMatrix4(inv.copy(m.object.matrixWorld).invert());
    ball.center.set(0, 0, 0); ball.radius = 6.6;
    if (!ray.intersectsSphere(ball)) return false;
    for (const [joint, point, r] of body) {
      socket(m.joints, joint, point, ball.center);
      if (ray.intersectsSphere(ball.set(ball.center, r))) return true;
    }
    for (const s of [-1, 1]) {
      const i = s < 0 ? J.left : J.right;
      socket(m.joints, i + 2, [s * 2.48, 0.76, 1.51], wrist);
      a.set(s * 0.42, 0, 0.42);
      for (const [joint, x, y, z] of [[i + 1, 1.48, 0.52, -0.06], [J.chest, 0.43, 0, -1.2], [i + 1, 1.43, -0.27, -2.28],
        [i + 2, 2.74, -0.39, -2.72], [i + 3, 4.13, -0.4, -2.09], [i + 3, 5.16, -0.28, -1.07], [i + 3, 5.88, -0.11, 0.41],
        [i + 2, 3.67, 0.668, 1.609]]) {
        socket(m.joints, joint, [x * s, y, z], b);
        if (ray.intersectTriangle(wrist, a, b, false, hit)) return true;
        a.copy(b);
      }
    }
    return false;
  }
  // A point in the basket often projects onto a squad standing on the other
  // side of the farm. The visible egg, chick and lookout take that click.
  farmAt(caster, soldier) {
    const { ray } = caster;
    const w = this.v.world;
    let result = null;
    let closest = soldier ? ray.origin.distanceTo(a.set(soldier.x, w.heightAt(soldier.x, soldier.z) + 0.58, soldier.z)) : Infinity;
    const check = (farm, x, y, z, r) => {
      ball.center.set(x, y, z); ball.radius = r;
      if (!ray.intersectSphere(ball, hit)) return;
      const d = ray.origin.distanceTo(hit);
      if (d < closest) { closest = d; result = farm; }
    };
    for (const farm of this.farms) {
      const floor = w.footY(farm), x = farm.cx + NEST.x, z = farm.cz + NEST.z;
      check(farm, farm.cx, floor + 1.04, farm.cz, 0.65);
      check(farm, x, floor + 0.53, z, 1.03);
      check(farm, farm.cx - 1.12, floor + 1.48, farm.cz - 0.32, 0.79);
      check(farm, farm.cx - 1.12, floor + 2.15, farm.cz - 0.32, 0.62);
      const chick = this.models.get('chick' + farm.id)?.object;
      if (chick) {
        check(farm, x, chick.position.y, z, 1.62 * chick.scale.x);
        const m = this.models.get('chick' + farm.id);
        socket(m.joints, J.skull, [0, 0.7, 2.72], a).applyMatrix4(chick.matrixWorld);
        check(farm, a.x, a.y, a.z, 0.89 * chick.scale.x);
      } else if (this.models.has('egg' + farm.id)) check(farm, x, floor + 1.41, z, 0.47);
    }
    return result;
  }
  nest(w, farm) {
    const { stage, growth } = broodAt(w, farm);
    if (stage === 'empty' || stage === 'supplies') return;
    const young = stage === 'hatchling', age = growth * CLUTCH.grow;
    const x = farm.cx + NEST.x, y = w.footY(farm) + NEST.y + 0.055, z = farm.cz + NEST.z;
    if (!young || age < 3) {
      const egg = this.get('egg' + farm.id, farm.team, 'egg');
      egg.object.position.set(x, y, z);
      egg.object.scale.setScalar(young ? 1 - smoothstep(0.93, 3, age) : 0.78 + 0.22 * growth);
      egg.detail(this.eye.distanceTo(egg.object.position));
      egg.pose({ growth: young ? 0 : growth, open: young ? smoothstep(0, 0.71, age) : 0 }, w.time);
    }
    if (!young) return;
    const m = this.get('chick' + farm.id, farm.team, stage);
    const size = chickScale(growth) * (0.5 + 0.5 * smoothstep(0, 0.82, age));
    m.object.position.set(x, y + size * 1.28 + 0.143 * (1 - smoothstep(1, 3, age)), z);
    m.object.rotation.y = 0.492 + 0.211 * Math.sin(w.time * 0.516);
    m.object.scale.setScalar(size);
    m.detail(this.eye.distanceTo(m.object.position));
    m.pose(farm, w.time);
    if (!m.hatched && age < 1.38) {
      this.v.spray(x, y + 0.38, z, 21, ['#fff3a2', '#f19a2e', '#ff7824'], { speed: 0.55, up: 1.39, size: 0.029, life: 1.46 });
      m.hatched = true;
    }
  }
  wash(w, m, power) {
    // The air reaches the water late in the power stroke. A bank can put
    // just one wing near enough to lift spray, particularly along a shore.
    const o = m.object;
    for (const side of [-1, 1]) {
      socket(m.joints, (side < 0 ? J.left : J.right) + 3, [side * 5.16, -0.28, -1.07], wrist);
      wrist.multiplyScalar(o.scale.x).applyQuaternion(o.quaternion);
      const gust = power * (1 - smoothstep(1.3, 5.2, o.position.y + wrist.y));
      if (gust < 0.12) continue;
      const dir = Math.atan2(wrist.x, wrist.z);
      const x = o.position.x + wrist.x * 0.76, z = o.position.z + wrist.z * 0.76;
      if (w.heightAt(x, z) >= -0.16) continue;
      this.v.spray(x, 0.095, z, Math.ceil(24 * gust), ['#b3edff', '#fffef8', '#78ccfa'],
        { dir, spread: 3, speed: 3.46, up: 1.26 + 0.74 * gust, life: 0.61, size: 0.042, grav: 6.4 });
      this.v.billow(x, 0.085, z, 2.4 * Math.sin(dir), 0.31, 2.4 * Math.cos(dir), 1.84, '#d0f1ff', 0.37 * gust, 0.78);
    }
  }
  fly(w, u, dt) {
    const m = this.get(u.id, u.team, 'rider'), o = m.object;
    const floor = w.heightAt(u.x, u.z);
    o.position.set(u.x, flightY(u, floor), u.z);
    o.rotation.y = u.dir;
    o.scale.setScalar(flightScale(u) * (1 - smoothstep(1.76, 2.6, u.deadT)));
    m.pose(u, w.time);
    const eye = this.eye, distance = eye.distanceTo(o.position);
    m.detail(distance);
    // At street level a hovering rider can cover the entire farm. As the
    // camera passes under it, uncover the ground and let clicks through.
    const near = Math.min(this.v.camAt.dist * 0.65, 7);
    const visibility = this.v.follow === u ? 1 : smoothstep(near * 0.73, near, distance);
    if (m.visibility !== visibility) {
      m.visibility = visibility;
      o.visible = visibility > 0;
      if (o.visible) for (const mesh of o.children) if (mesh.isMesh) {
        const base = mesh.userData.whole;
        mesh.material = visibility < 1 && fadeReady(base, true) ? fadeMaterial(base, visibility) : base;
      }
    }
    if (dt > 0 && !u.dead && distance < 27) {
      const gain = downstroke(u, w.time, dt);
      if (gain > 0.2) this.v.sound('wing', u.x, u.z, { gain });
    }
    if (dt > 0 && !u.dead && distance < 42 && u.flyY < 8.5 && floor < 0) {
      const gust = downstroke(u, w.time - 0.51, dt);
      if (gust > 0.12) this.wash(w, m, gust);
    }
    if (!m.launched && dt > 0 && u.takeoff > TAKEOFF - 0.29) {
      // The first downstroke throws straw and sparks out of the brood oven.
      this.v.spray(u.x, u.flyY - 0.69, u.z, 42, ['#ffbc2a', '#ce793a', '#ffeb92'], { speed: 2.7, up: 1.93, size: 0.038, life: 1.25 });
      m.launched = true;
    }
    const f = u.fire;
    if (m.breath) m.breath.mesh.visible = false;
    if (!f) { m.prev = 0; return; }
    if (!m.breath) {
      m.breath = makeBreath(u.team);
      this.v.dyn.add(m.breath.mesh);
    }
    socket(m.joints, J.skull, MOUTH, start).multiplyScalar(o.scale.x).applyQuaternion(o.quaternion).add(o.position);
    end.set(f.x, f.y, f.z);
    start.lerp(end, -0.025);
    m.breath.draw(start, end, f.age, f.target.flyY != null);
    this.lights.shine(eye, start, end, f.age);
    const embers = ['#ff6315', '#ffe43d', '#fff6c6'];
    if (f.hit && (m.prev || 0) < 0.95) {
      this.v.spray(f.x, f.y, f.z, 29, embers, { speed: 2.6, up: 2.7, size: 0.041, life: 1.21 });
      this.v.billow(f.x, f.y + 0.1, f.z, 0.03, 0.68, 0, 1.96, '#462f2d', 0.72, 2.7);
    }
    if (f.age > 0.48 && f.age < 1.65 && dt > 0) {
      const t = Math.min(0.98, (f.age - 0.44) / 0.51) * Math.random();
      spark.lerpVectors(start, end, t);
      this.v.spray(spark.x, spark.y, spark.z, Math.ceil(48 * dt), embers, { speed: 0.7 + t, up: 1.53, size: 0.027, life: 0.74 });
      if (f.hit && Math.random() < dt * 13) {
        this.v.billow(f.x + Math.random() - 0.5, f.y, f.z + Math.random() - 0.5,
          Math.random() - 0.5, 0.82 + Math.random(), 0, 1.25, '#39272b', 0.79, 1.64);
      }
    }
    m.prev = f.age;
  }
  sync(w, dt) {
    this.frame++;
    this.eye = this.v.camera?.position ?? this.v.eye;
    this.lights.reset();
    for (const u of w.units) if (u.flyY != null && (!u.team || w.seenAt(Math.floor(u.x), Math.floor(u.z)))) this.fly(w, u, dt);
    this.farms.length = 0;
    for (const farm of w.buildings) if (farm.def.nest && farm.state === 'done' && (!farm.team || w.seenAt(farm.x, farm.z))) {
      this.farms.push(farm);
      this.nest(w, farm);
    }
    for (const [id, m] of this.models) if (m.used !== this.frame) this.remove(id, m);
  }
  remove(id, m) {
    m.object.removeFromParent();
    m.breath?.dispose();
    this.models.delete(id);
  }
  dispose() {
    for (const [id, m] of this.models) this.remove(id, m);
    this.lights.maw.removeFromParent();
    this.lights.burst.removeFromParent();
  }
}
