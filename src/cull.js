// Scenery that stands on the map in its hundreds (trees, bushes, loose stones): one model drawn many times.
// Every one of them has its place kept here, but only those the camera can see, or whose shadow can fall
// where it sees, are handed to the graphics card each frame. On a big map that is a third of them or less,
// and they are otherwise drawn twice over: once for the picture and once for the sun's shadows.
// Those that are drawn are drawn no finer than can be seen: a model may come with plainer ones for further off,
// and with a plain one that casts its shadow whatever is drawn of it. One that goes from one model to another
// is for a moment drawn from both, the one fading in as the other fades out (fade.js).

import * as THREE from 'three';
import { fadeInstanced, FADE_TIME } from './fade.js';

const WHITE = new THREE.Color(1, 1, 1);
const FADING = 256; // the most of one model that can be on their way in or out at once (any more change at a stroke)

// A geometry over another's vertex data, with a number of its own for each place it is drawn at (see fadeInstanced).
function fadingView(src, fade) {
  const g = new THREE.BufferGeometry();
  for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
  g.setIndex(src.index);
  g.setAttribute('aFade', fade);
  g.userData.of = src;
  return g;
}
// (done with: but the vertex data is the other's still, and is let go of first, or it would be thrown away with this)
function dropView(g) {
  for (const k of Object.keys(g.attributes)) if (k !== 'aFade') g.deleteAttribute(k);
  g.setIndex(null);
  g.dispose();
}

// What a camera sees, and how far a shadow reaches along the ground: shared by everything that is culled.
export class Sight {
  constructor() {
    this.frustum = new THREE.Frustum();
    this.m = new THREE.Matrix4();
    this.sx = 0; this.sz = 0; // which way shadows fall along the ground, times their length per unit of height
    this.casts = false; // are there shadows at all
    this.eye = new THREE.Vector3(); // where the camera is
    this.now = 0; // the time, in seconds: what is drawn fades from one model to the next by it (0: it does not)
    this.reach = Infinity; // how far off a thing one unit across is still worth drawing: see `look`
    this.stamp = 0; // goes up whenever any of it changes
    this.on = false; // (nothing is culled until a camera has been looked through)
    this._last = new Float64Array(19); // (as exact as what it is compared with)
  }
  // sun: the unit vector toward the sun (null: nothing casts a shadow)
  // reach: the distance at which a thing one unit across is as small on the screen as is worth drawing (so a
  // piece of a model `s` across can be left out beyond `s * reach`: the view works it out from the size of the
  // picture and the graphics setting)
  look(camera, sun, reach = Infinity) {
    camera.updateMatrixWorld();
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // a low sun throws shadows a long way; past six times an object's height they are too faint and far to miss
    const k = sun ? Math.min(6, Math.hypot(sun.x, sun.z) / Math.max(0.05, sun.y)) / (Math.hypot(sun.x, sun.z) || 1) : 0;
    const sx = sun ? -sun.x * k : 0, sz = sun ? -sun.z * k : 0;
    const e = this.m.elements, l = this._last;
    let same = this.on && l[16] === sx && l[17] === sz && l[18] === reach && this.casts === !!sun;
    for (let i = 0; same && i < 16; i++) same = l[i] === e[i];
    if (same) return;
    l.set(e); l[16] = sx; l[17] = sz; l[18] = reach;
    this.sx = sx; this.sz = sz; this.casts = !!sun; this.reach = reach;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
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
  // Is the ball itself in the picture, never mind its shadow?
  holds(x, y, z, r) {
    if (!this.on) return true;
    const P = this.frustum.planes;
    for (let i = 0; i < 6; i++) { const p = P[i], n = p.normal; if (n.x * x + n.y * y + n.z * z + p.constant < -r) return false; }
    return true;
  }
}

export class Scatter {
  // parts: [{ geometry, material }], drawn together at each place; cap: the most places there can be
  // tiers: plainer models of the same thing, for further and further off: [{ geometries, piece }], with a
  //   geometry for each part (or null, where that part is left out). One is drawn in place of the full model
  //   once a piece of it `piece` across is too small to be worth drawing (Sight.reach).
  // shadow: the geometries, again one for each part or null, that cast the shadow in place of whatever is
  //   drawn. They go into the shadow map and nowhere else, so what is only there for its shadow, itself out of
  //   the picture, is not drawn in the picture at all.
  // fade: whether one that changes model does so by degrees
  constructor(parts, cap, { cast = true, receive = true, tiers = [], shadow = null, fade = true } = {}) {
    this.cap = cap;
    this.n = 0; // places in use (some of them may be empty: nothing of no size is drawn)
    this.share = 1; // how many of them are drawn at all (the first so-many: a thinner scatter for a weaker machine)
    this.mat = new Float32Array(cap * 16);
    this.ball = new Float32Array(cap * 4); // each one's bounding ball, where it stands
    this.tier = new Uint8Array(cap); // and which of its models it was last drawn from
    this.round = 1; // how many times they have been gone through (see cull)
    this.seen = new Uint32Array(cap); // each one's last time of being in the picture
    this.since = new Float64Array(cap); // when it began to change from one model to another (0: it is not changing)
    this.from = new Uint8Array(cap); // and from which
    this.cols = parts.map(() => null);
    this.dirty = true;
    this.stamp = -1;
    // a list of what is drawn from each model: one mesh for each part, with the one list of places between them
    const list = (layer, casts, n = cap, fading = false) => {
      const meshes = parts.map((p) => {
        const im = new THREE.InstancedMesh(p.geometry, fading ? fadeInstanced(p.material) : p.material, n);
        im.castShadow = casts; im.receiveShadow = receive;
        im.frustumCulled = false; // (it is done here instead, one at a time)
        im.count = 0; im.visible = false;
        im.matrixAutoUpdate = false; // (it is the instances that have places, not the mesh)
        im.layers.set(layer);
        return im;
      });
      const places = meshes[0].instanceMatrix;
      places.setUsage(THREE.DynamicDrawUsage);
      for (const im of meshes) im.instanceMatrix = places;
      const l = { meshes, places, has: parts.map(() => true), k: 0, cap: n, fade: null };
      if (fading) { l.fade = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); l.fade.setUsage(THREE.DynamicDrawUsage); }
      return l;
    };
    const apart = cast && !!shadow;
    this.lists = [list(0, cast && !apart), ...tiers.map(() => list(0, cast && !apart))];
    // (and beside each, a short list of those on their way to that model or from it)
    this.fades = fade && tiers.length ? this.lists.map(() => list(0, cast && !apart, Math.min(cap, FADING), true)) : null;
    this.coloured = this.fades ? [...this.lists, ...this.fades] : this.lists;
    this.shade = apart ? list(1, true) : null; // (layer 1: what only the sun sees, see lighting.js)
    this.all = [...this.coloured, ...(this.shade ? [this.shade] : [])];
    this.places = this.lists[0].places;
    this.meshes = this.all.flatMap((l) => l.meshes);
    this.setModel(parts.map((p) => p.geometry), tiers, shadow);
  }

  // Another cut of the same models (lighter ones, say), in the same places: as many tiers as it was made with.
  setModel(geometries, tiers = [], shadow = null) {
    const drawn = [geometries, ...tiers.map((t) => t.geometries)], all = [...drawn, ...(this.shade ? [shadow] : [])];
    const give = (l, geos) => l.meshes.forEach((im, i) => {
      const g = geos[i];
      l.has[i] = !!g;
      if (!g) im.visible = false;
      else if (!l.fade) im.geometry = g;
      else if (im.geometry.userData.of !== g) { if (im.geometry.userData.of) dropView(im.geometry); im.geometry = fadingView(g, l.fade); }
    });
    this.lists.forEach((l, t) => give(l, drawn[t]));
    if (this.fades) this.fades.forEach((l, t) => give(l, drawn[t]));
    if (this.shade) give(this.shade, shadow);
    this.round += 2; // (none of them is where it was seen last: they change at a stroke, as the models have)
    this.pieces = [0, ...tiers.map((t) => t.piece)];
    // (a tier that is the one before it over again is drawn with it: one thing to draw, not two)
    this.into = all.slice(0, this.lists.length).map((g, t) => t);
    for (let t = 1; t < this.lists.length; t++) if (all[t].every((g, i) => g === all[t - 1][i])) this.into[t] = this.into[t - 1];
    const box = new THREE.Box3();
    for (const geos of all) for (const g of geos) {
      if (!g) continue;
      if (!g.boundingBox) g.computeBoundingBox();
      box.union(g.boundingBox);
    }
    const s = box.getBoundingSphere(new THREE.Sphere());
    this.dirty = true;
    if (this.c && this.c.distanceTo(s.center) < 1e-4 && Math.abs(this.r - s.radius) < 1e-4) return;
    this.c = s.center.clone(); this.r = s.radius;
    for (let i = 0; i < this.n; i++) this.measure(i);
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
      for (const l of this.coloured) {
        const im = l.meshes[part];
        im.setColorAt(0, WHITE); // (makes the mesh its list of colours)
        im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
    }
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
    this.dirty = true;
  }

  setShare(k) { if (k !== this.share) { this.share = k; this.dirty = true; } }

  // Hand over the ones in sight, each to the model it is far enough off for. Nothing is done while neither they
  // nor the view have changed, and none of them is part way from one model to another.
  cull(sight) {
    if (!this.dirty && this.stamp === sight.stamp) return;
    this.dirty = false; this.stamp = sight.stamp;
    const mat = this.mat, ball = this.ball, n = Math.min(this.n, Math.round(this.n * this.share));
    const L = this.lists, shade = sight.casts ? this.shade : null, cols = this.cols, tiers = this.pieces.length, eye = sight.eye, reach = sight.reach;
    const now = sight.now, F = now > 0 ? this.fades : null, round = ++this.round, seen = this.seen, since = this.since, into = this.into;
    let fading = 0;
    // one that is changing goes on the short lists of both its models, with how far it has got (see fadeInstanced)
    const put = (l, i, f) => {
      const k = l.k++, out = l.places.array, t = k * 16, o = i * 16;
      for (let j = 0; j < 16; j++) out[t + j] = mat[o + j];
      for (let p = 0; p < cols.length; p++) {
        const col = cols[p];
        if (!col) continue;
        const a = l.meshes[p].instanceColor.array;
        a[k * 3] = col[i * 3]; a[k * 3 + 1] = col[i * 3 + 1]; a[k * 3 + 2] = col[i * 3 + 2];
      }
      l.fade.array[k] = f;
    };
    for (const l of this.all) l.k = 0;
    for (let i = 0; i < n; i++) {
      const b = i * 4, r = ball[b + 3], x = ball[b], y = ball[b + 1], z = ball[b + 2];
      if (r <= 0 || !sight.sees(x, y, z, r)) continue;
      const o = i * 16;
      if (shade) {
        const out = shade.places.array, t = shade.k++ * 16;
        for (let j = 0; j < 16; j++) out[t + j] = mat[o + j];
        if (!sight.holds(x, y, z, r)) continue; // (its shadow is in the picture; it is not)
      }
      let tier = 0;
      if (tiers > 1) {
        // (how far off, as it would be for one of them full size; and with a little slack either way, so that one
        // on the line does not flicker between two models)
        const d = (Math.hypot(x - eye.x, y - eye.y, z - eye.z) * this.r) / r, was = this.tier[i];
        while (tier + 1 < tiers && d > this.pieces[tier + 1] * reach * (was > tier ? 0.93 : 1.07)) tier++;
        this.tier[i] = tier;
        if (F) {
          // (one that was in the picture the last time, drawn from another model: it changes by degrees. One that
          // has only now come into the picture was not seen as anything else)
          if (tier !== was) { since[i] = seen[i] === round - 1 && into[was] !== into[tier] ? now : 0; this.from[i] = into[was]; }
          seen[i] = round;
          if (since[i]) {
            const f = (now - since[i]) / FADE_TIME, a = F[this.from[i]], b = F[into[tier]];
            if (f < 1 && a !== b && a.k < a.cap && b.k < b.cap) {
              put(a, i, -f); put(b, i, Math.max(f, 1e-3));
              fading++;
              continue;
            }
            since[i] = 0;
          }
        }
      }
      const l = L[this.into[tier]], k = l.k++, out = l.places.array, t = k * 16;
      for (let j = 0; j < 16; j++) out[t + j] = mat[o + j];
      for (let p = 0; p < cols.length; p++) {
        const col = cols[p];
        if (!col) continue;
        const a = l.meshes[p].instanceColor.array;
        a[k * 3] = col[i * 3]; a[k * 3 + 1] = col[i * 3 + 1]; a[k * 3 + 2] = col[i * 3 + 2];
      }
    }
    const send = (attr, size, k) => { attr.clearUpdateRanges(); attr.addUpdateRange(0, k * size); attr.needsUpdate = true; };
    this.shown = fading;
    for (const l of this.all) {
      const k = l.k;
      if (l !== this.shade && !l.fade) this.shown += k;
      if (k) send(l.places, 16, k);
      if (k && l.fade) send(l.fade, 1, k);
      l.meshes.forEach((im, p) => {
        im.count = k; im.visible = k > 0 && l.has[p];
        if (k && l.has[p] && im.instanceColor) send(im.instanceColor, 3, k);
      });
    }
    if (fading) this.dirty = true; // (they go on changing though nothing else does)
  }

  dispose() {
    for (const im of this.meshes) im.dispose();
    if (this.fades) for (const l of this.fades) for (const im of l.meshes) if (im.geometry.userData.of) dropView(im.geometry);
  }
}
