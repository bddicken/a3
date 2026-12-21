import * as THREE from 'three';
import { poseDragon, poseEgg } from '../dragon-pose.js';
import { dragonModel, eggModel } from './model.js';
import { surface } from './surface.js';

// A single skin shared by all the material sections of one animal. The
// sculpt and its materials are shared by every rider of a given livery.
const models = new Map();

export function dragonMesh(team = 0, stage = 'rider') {
  const key = team + stage, young = stage === 'hatchling', egg = stage === 'egg';
  if (!models.has(key)) models.set(key, egg ? eggModel(team, true) : dragonModel(team, young, true));
  const model = models.get(key);
  const object = new THREE.Group(), joints = Array.from({ length: model.bones }, () => new THREE.Bone());
  const skeleton = new THREE.Skeleton(joints);
  object.add(...joints);
  const meshes = model.parts.map((part) => {
    const mesh = new THREE.SkinnedMesh(part.geometry, surface(part.key));
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), egg ? 1.6 : 6.7);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.sharedGeo = mesh.userData.keep = true;
    object.add(mesh);
    return mesh;
  });
  object.addEventListener('removed', () => skeleton.dispose());
  const pose = (u, time) => egg ? poseEgg(joints, u.growth, time, u.open) : poseDragon(joints, u, time, young);
  pose({ growth: 0.89 }, 0);
  let clock = 0, distant = false;
  return { object, joints, pose, stage, dispose() { skeleton.dispose(); },
    detail(distance) {
      const far = distance > (egg ? 18 : 38) * object.scale.x * (distant ? 0.94 : 1.06);
      if (far === distant) return;
      distant = far;
      meshes.forEach((m, i) => { m.geometry = far ? model.parts[i].far : model.parts[i].geometry; });
    },
    animate(dt) { clock += dt; pose({ growth: 0.91 }, clock); } };
}
