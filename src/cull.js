// Scenery that stands on the map in its hundreds (trees, bushes, loose stones): one model drawn many times.
// Every one of them has its place kept here, but only those the camera can see, or whose shadow can fall
// where it sees, are handed to the graphics card each frame. On a big map that is a third of them or less,
// and they are otherwise drawn twice over: once for the picture and once for the sun's shadows.

import * as THREE from 'three';

const WHITE = new THREE.Color(1, 1, 1);

// What a camera sees, and how far a shadow reaches along the ground: shared by everything that is culled.
export class Sight {
  constructor() {
    this.frustum = new THREE.Frustum();
    this.m = new THREE.Matrix4();
    this.sx = 0; this.sz = 0; // which way shadows fall along the ground, times their length per unit of height
    this.stamp = 0; // goes up whenever any of it changes
    this.on = false; // (nothing is culled until a camera has been looked through)
    this._last = new Float64Array(18); // (as exact as what it is compared with)
  }
  // sun: the unit vector toward the sun (null: nothing casts a shadow)
  look(camera, sun) {
    camera.updateMatrixWorld();
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // a low sun throws shadows a long way; past six times an object's height they are too faint and far to miss
    const k = sun ? Math.min(6, Math.hypot(sun.x, sun.z) / Math.max(0.05, sun.y)) / (Math.hypot(sun.x, sun.z) || 1) : 0;
    const sx = sun ? -sun.x * k : 0, sz = sun ? -sun.z * k : 0;
    const e = this.m.elements, l = this._last;
    let same = this.on && l[16] === sx && l[17] === sz;
    for (let i = 0; same && i < 16; i++) same = l[i] === e[i];
    if (same) return;
    l.set(e); l[16] = sx; l[17] = sz;
    this.sx = sx; this.sz = sz;
    this.frustum.setFromProjectionMatrix(this.m);
    this.on = true;
    this.stamp++;
  }
  // Is a ball at (x, y, z), `r` across its middle and standing `h` tall, in the picture, itself or its shadow?
  sees(x, y, z, r, h = r * 2) {
    if (!this.on) return true;
    // the ball and its shadow together: a ball midway between them, wide enough to hold both
    const lx = this.sx * h * 0.5, lz = this.sz * h * 0.5, rr = r + Math.hypot(lx, lz), P = this.frustum.planes;
    x += lx; z += lz;
    for (let i = 0; i < 6; i++) { const p = P[i], n = p.normal; if (n.x * x + n.y * y + n.z * z + p.constant < -rr) return false; }
    return true;
  }
}

export class Scatter {
  // parts: [{ geometry, material }], drawn together at each place; cap: the most places there can be
  constructor(parts, cap, { cast = true, receive = true } = {}) {
    this.cap = cap;
    this.n = 0; // places in use (some of them may be empty: nothing of no size is drawn)
    this.share = 1; // how many of them are drawn at all (the first so-many: a thinner scatter for a weaker machine)
    this.mat = new Float32Array(cap * 16);
    this.ball = new Float32Array(cap * 4); // each one's bounding ball, where it stands
    this.cols = parts.map(() => null);
    this.dirty = true;
    this.stamp = -1;
    this.meshes = parts.map((p) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, cap);
      im.castShadow = cast; im.receiveShadow = receive;
      im.frustumCulled = false; // (it is done here instead, one at a time)
      im.count = 0; im.visible = false;
      im.matrixAutoUpdate = false; // (it is the instances that have places, not the mesh)
      return im;
    });
    // the places are the same for every part: one list of them does for all
    this.places = this.meshes[0].instanceMatrix;
    this.places.setUsage(THREE.DynamicDrawUsage);
    for (const im of this.meshes) im.instanceMatrix = this.places;
    this.setGeometries(parts.map((p) => p.geometry));
  }

  // Another cut of the same models (lighter ones, say), in the same places.
  setGeometries(geos) {
    const box = new THREE.Box3();
    geos.forEach((g, i) => {
      this.meshes[i].geometry = g;
      if (!g.boundingBox) g.computeBoundingBox();
      box.union(g.boundingBox);
    });
    const s = box.getBoundingSphere(new THREE.Sphere());
    if (this.c && this.c.distanceTo(s.center) < 1e-4 && Math.abs(this.r - s.radius) < 1e-4) return;
    this.c = s.center.clone(); this.r = s.radius;
    for (let i = 0; i < this.n; i++) this.measure(i);
    this.dirty = true;
  }

  measure(i) {
    const e = this.mat, o = i * 16, b = i * 4, c = this.c;
    const sx = e[o] * e[o] + e[o + 1] * e[o + 1] + e[o + 2] * e[o + 2], sy = e[o + 4] * e[o + 4] + e[o + 5] * e[o + 5] + e[o + 6] * e[o + 6], sz = e[o + 8] * e[o + 8] + e[o + 9] * e[o + 9] + e[o + 10] * e[o + 10];
    this.ball[b] = e[o] * c.x + e[o + 4] * c.y + e[o + 8] * c.z + e[o + 12];
    this.ball[b + 1] = e[o + 1] * c.x + e[o + 5] * c.y + e[o + 9] * c.z + e[o + 13];
    this.ball[b + 2] = e[o + 2] * c.x + e[o + 6] * c.y + e[o + 10] * c.z + e[o + 14];
    this.ball[b + 3] = this.r * Math.sqrt(Math.max(sx, sy, sz));
  }

  setMatrixAt(i, m) {
    m.toArray(this.mat, i * 16);
    if (i >= this.n) this.n = i + 1;
    this.measure(i);
    this.dirty = true;
  }

  setColorAt(part, i, color) {
    let col = this.cols[part];
    if (!col) {
      col = this.cols[part] = new Float32Array(this.cap * 3).fill(1);
      const im = this.meshes[part];
      im.setColorAt(0, WHITE); // (makes the mesh its list of colours)
      im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
    this.dirty = true;
  }

  setShare(k) { if (k !== this.share) { this.share = k; this.dirty = true; } }

  // Hand over the ones in sight. Nothing is done while neither they nor the view have changed.
  cull(sight) {
    if (!this.dirty && this.stamp === sight.stamp) return;
    this.dirty = false; this.stamp = sight.stamp;
    const out = this.places.array, mat = this.mat, ball = this.ball, n = Math.min(this.n, Math.round(this.n * this.share));
    let k = 0;
    for (let i = 0; i < n; i++) {
      const b = i * 4, r = ball[b + 3];
      if (r <= 0 || !sight.sees(ball[b], ball[b + 1], ball[b + 2], r)) continue;
      const o = i * 16, t = k * 16;
      for (let j = 0; j < 16; j++) out[t + j] = mat[o + j];
      for (let p = 0; p < this.cols.length; p++) {
        const col = this.cols[p];
        if (!col) continue;
        const a = this.meshes[p].instanceColor.array;
        a[k * 3] = col[i * 3]; a[k * 3 + 1] = col[i * 3 + 1]; a[k * 3 + 2] = col[i * 3 + 2];
      }
      k++;
    }
    this.shown = k;
    const send = (attr, size) => { attr.clearUpdateRanges(); attr.addUpdateRange(0, k * size); attr.needsUpdate = true; };
    if (k) send(this.places, 16);
    for (const im of this.meshes) {
      im.count = k; im.visible = k > 0;
      if (k && im.instanceColor) send(im.instanceColor, 3);
    }
  }

  dispose() { for (const im of this.meshes) im.dispose(); }
}
