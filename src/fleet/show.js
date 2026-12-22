// A ship to be looked at, not sailed: whole, under full sail, with her colours streaming aft. Both her picture on the
// orders (icons.js) and her place in the asset library (assets.js) are made of this.
import * as THREE from 'three';
import { toObject, weldParts } from '../geo.js';
import { shipModel } from '../bld/ships.js';

export function shipOnShow(kind, team, mats) {
  const { main, rig, flags } = shipModel(kind, team), axis = new THREE.Vector3(0, 0, 1), tilted = new THREE.Quaternion();
  const hung = (parts, at) => { const o = toObject(weldParts(parts), mats); if (at) o.position.set(...at); return o; };
  const object = hung(main), sails = [], colours = [];
  for (const { yard, sail, at, kind: cut, turn = 0, tilt = 0, free } of rig) {
    const spar = hung(yard, at), cloth = hung(sail), square = cut === 'square';
    spar.rotation.y = turn + free * (square ? 0.95 : -0.45); // (the wind is on her far side, and fills them all towards us)
    spar.quaternion.multiply(tilted.setFromAxisAngle(axis, tilt));
    cloth.scale.z = 0.95;
    spar.add(cloth); object.add(spar); sails.push(cloth);
  }
  for (const { cloth, at } of flags) { const o = hung(cloth, at); o.rotation.y = 1.9; object.add(o); colours.push(o); }
  return { object, sails, colours };
}
