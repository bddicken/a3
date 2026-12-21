// The castle's curtain wall, drawn. A wall is laid a tile at a time (world.js: a `wall` is a building of one tile)
// and joins to whatever of its own side stands beside it, so it is not a model but a few pieces set out afresh
// whenever the walls change: half a tile of wall towards each neighbour it joins, square on or slantwise, and a
// pier at the middle where it ends, turns or branches (bld/castle.js). Every piece is one model drawn many times.
//
// Each piece is made three times over, and each tile of wall is drawn from the one that suits how far off it is:
//   close    every stone laid, as the buildings are
//   near     the same wall in fewer, bigger stones
//   far      plain blocks under the same battlements
// and plainer still, once, for the sun's shadows.
import * as THREE from 'three';
import { weldParts, casterGeometry } from './geo.js';
import { wallPieces, palisadePieces, wallExtras, WALL } from './bld/castle.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]; // (as world.js has them)
const OPPOSITE = [0b0011, 0b1100, 0b10010000, 0b01100000]; // the pairs of joins that make a straight run: no pier wanted
const NEAR = 30, FAR = 62; // how far from the camera a tile of wall is drawn close, and near (beyond that: far)
const VARIANTS = 2; // close to, no two neighbouring tiles of a straight wall are laid alike
const CASTER = [new THREE.MeshBasicMaterial({ side: THREE.FrontSide }), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _s2 = new THREE.Vector3(), _e = new THREE.Euler();

// One piece drawn many times: an instanced mesh for each of its materials, grown as more are wanted.
class Lot {
  constructor(parent, parts, mats, { cast = false, receive = true } = {}) {
    this.parent = parent; this.n = 0; this.cap = 0; this.meshes = []; this.cast = cast; this.receive = receive;
    this.parts = cast ? [{ geometry: casterGeometry(parts, (key) => mats[key].side === THREE.FrontSide), material: CASTER }] : parts.map((p) => ({ geometry: p.geometry, material: mats[p.key] }));
    this.grow(64);
  }
  grow(cap) {
    for (const m of this.meshes) { this.parent.remove(m); m.dispose(); }
    this.cap = cap;
    this.meshes = this.parts.map((p) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, cap);
      im.count = 0; im.frustumCulled = false; im.castShadow = this.cast; im.receiveShadow = this.receive;
      im.matrixAutoUpdate = false; im.userData.sharedGeo = true; im.userData.keep = true;
      if (this.cast) im.layers.set(1); // (the sun's eye only: see View.finishedObject)
      this.parent.add(im);
      return im;
    });
  }
  begin() { this.n = 0; }
  put(m) {
    if (this.n >= this.cap) { const kept = this.meshes.map((im) => im.instanceMatrix.array.slice(0, this.n * 16)); this.grow(this.cap * 2); this.meshes.forEach((im, i) => im.instanceMatrix.array.set(kept[i])); }
    for (const im of this.meshes) m.toArray(im.instanceMatrix.array, this.n * 16);
    this.n++;
  }
  end() { for (const im of this.meshes) { im.count = this.n; im.visible = this.n > 0; im.instanceMatrix.needsUpdate = true; } }
}

export class Walls {
  constructor(view) {
    this.view = view;
    this.rev = -1; this.eye = new THREE.Vector3(1e9, 0, 0);
    this.tiles = []; // every tile of wall as it is drawn: { b, x, y, z, pieces: [[kind, x, z, ry]], site }
    this.fresh = new Map(); // heaps of rubble still coming up under a falling wall (see settle)
    this.lots = null;
  }

  // (after the view has thrown everything away and begun again: see View.rebuildAll)
  build() {
    const v = this.view, mats = v.mats, parent = v.dyn;
    for (const lot of this.all || []) { for (const im of lot.meshes) im.dispose(); for (const part of lot.parts) part.geometry.dispose(); }
    this.all = [];
    const L = (parts, o) => { const lot = new Lot(parent, weldParts(parts), mats, o); this.all.push(lot); return lot; };
    this.lots = { close: [], near: null, far: null, cast: null };
    for (let i = 0; i < VARIANTS; i++) { const p = wallPieces(0, i); this.lots.close.push({ run: L(p.run), slant: L(p.slant), pier: i ? null : L(p.pier) }); }
    for (const i of [1]) this.lots.close[i].pier = this.lots.close[0].pier;
    const near = wallPieces(1), far = wallPieces(2);
    this.lots.near = { run: L(near.run), slant: L(near.slant), pier: L(near.pier) };
    this.lots.far = { run: L(far.run), slant: L(far.slant), pier: L(far.pier) };
    const shade = wallPieces(2);
    this.lots.cast = { run: L(shade.run, { cast: true }), slant: L(shade.slant, { cast: true }), pier: L(shade.pier, { cast: true }) };
    // (and the palisade, the same three pieces in timber: close to and further off)
    const set = (p, o) => ({ run: L(p.run, o), slant: L(p.slant, o), pier: L(p.pier, o) });
    this.wood = { close: set(palisadePieces(0)), far: set(palisadePieces(1)), cast: set(palisadePieces(2), { cast: true }) };
    const ex = wallExtras();
    this.rubble = L(ex.rubble); this.scaffold = L(ex.scaffold); this.wreck = L(ex.wreck);
    this.broken = { run: L(ex.brokenRun), slant: L(ex.brokenSlant) }; // a wall more than half way to coming down (one detail does for every distance)
    this.rev = -1; this.rubbleN = -1; this.fresh.clear();
  }

  // Where every piece of the wall goes, worked out again whenever a wall is begun, finished or lost.
  layout() {
    const w = this.view.world;
    this.tiles.length = 0;
    let building = false;
    for (const b of w.buildings) {
      if (!b.def.wall) continue;
      const team = b.team || 0, links = w.wallLinks(b.x, b.z, team), pieces = [];
      let mask = 0;
      for (let k = 0; k < 8; k++) {
        if (!(links & (1 << k))) continue;
        const dx = DIRS[k][0], dz = DIRS[k][1], o = w.ringAt(b.x + dx, b.z + dz, team), big = o.w > 1;
        // a wall that runs along the side of a great tower or the keep does not reach out to it at every tile:
        // only one that comes up to it end on, with no wall beside it that touches the same thing
        if (big && k < 4) {
          const side = (sx, sz) => { const n = w.ringAt(b.x + sx, b.z + sz, team); return !!n && n.def.wall && w.ringAt(b.x + sx + dx, b.z + sz + dz, team) === o; };
          if (dx ? side(0, 1) || side(0, -1) : side(1, 0) || side(-1, 0)) continue;
        }
        mask |= 1 << k;
        if (o.def.wall && !!o.def.wood !== !!b.def.wood) mask |= 256; // (stone meeting timber: the stone ends in a pier)
        const kind = k < 4 ? 'run' : 'slant', ry = Math.atan2(dx, dz), len = k < 4 ? 0.5 : Math.SQRT1_2, ux = dx / Math.hypot(dx, dz), uz = dz / Math.hypot(dx, dz);
        pieces.push([kind, 0, 0, ry]);
        if (big) pieces.push([kind, ux * len, uz * len, ry]); // (on into the tower's own stone, whatever its shape)
      }
      if (!OPPOSITE.includes(mask) && !(b.def.wood && mask & 256 && OPPOSITE.includes(mask & 255))) pieces.push(['pier', 0, 0, 0]);
      const site = b.state === 'site';
      building ||= site;
      this.tiles.push({ b, x: b.cx, z: b.cz, y: w.heightAt(b.cx, b.cz), pieces, site, k: (b.x * 7 + b.z * 13) % VARIANTS, hurt: this.hurt(b) });
    }
    this.building = building;
  }

  // Has a tile of wall taken more than half of what it can?
  hurt(b) { return b.state === 'done' && b.hp !== undefined && b.hp < this.view.world.maxHp(b) * 0.5; }

  update(eye) {
    const w = this.view.world;
    if (!this.lots) this.build();
    let redo = false;
    if (this.rev !== w.fortRev) { this.rev = w.fortRev; this.layout(); redo = true; }
    for (const t of this.tiles) { const h = this.hurt(t.b); if (h !== t.hurt) { t.hurt = h; redo = true; } }
    if (this.building) redo = true; // (a wall going up rises a little every frame)
    if (!redo && this.eye.distanceToSquared(eye) < 0.36) { this.drawRubble(); return; }
    this.eye.copy(eye);
    const { close, near, far, cast } = this.lots, W = this.wood, all = [...close, near, far, cast, W.close, W.far, W.cast];
    for (const set of all) for (const k of ['run', 'slant', 'pier']) set[k].begin();
    this.scaffold.begin(); this.broken.run.begin(); this.broken.slant.begin();
    const rise = WALL.top + WALL.sunk;
    for (const t of this.tiles) {
      const d = Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z);
      const wood = t.b.def.wood, set = wood ? (d < NEAR ? W.close : W.far) : d < NEAR ? close[t.k] : d < FAR ? near : far, shadow = wood ? W.cast : cast;
      // (a wall being built comes up out of its footing as the work goes on)
      const y = t.site ? t.y - rise * (1 - Math.min(1, Math.max(0, t.b.progress))) : t.y;
      for (const [kind, ox, oz, ry] of t.pieces) {
        _m.compose(_p.set(t.x + ox, y, t.z + oz), _q.setFromEuler(_e.set(0, ry, 0)), _s);
        (t.hurt && kind !== 'pier' && !wood ? this.broken[kind] : set[kind]).put(_m);
        shadow[kind].put(_m);
      }
      if (t.site && !wood) { _m.compose(_p.set(t.x, t.y, t.z), _q.identity(), _s); this.scaffold.put(_m); }
    }
    for (const set of all) for (const k of ['run', 'slant', 'pier']) set[k].end();
    this.scaffold.end(); this.broken.run.end(); this.broken.slant.end();
    this.rubbleN = -1;
    this.drawRubble();
  }

  // the heaps left where a wall was broken down (until something is built there again)
  drawRubble() {
    const w = this.view.world, list = w.rubble || [];
    const key = list.length * 1000 + w.buildings.length;
    if (key === this.rubbleN && !this.fresh.size) return;
    this.rubbleN = key;
    this.rubble.begin(); this.wreck.begin();
    for (const r of list) {
      if (w.bld[w.idx(r.x, r.z)]) continue;
      // (where the wall is still on its way down, the heap grows under it: see settle)
      const f = this.fresh.get(r.x + r.z * 1000);
      let k = 1;
      if (f) { k = (w.time - f.t) / f.dur; if (k >= 1 || k < 0) { this.fresh.delete(r.x + r.z * 1000); k = 1; } }
      _m.compose(_p.set(r.x + 0.5, w.heightAt(r.x + 0.5, r.z + 0.5), r.z + 0.5), _q.setFromEuler(_e.set(0, (r.x * 2.3 + r.z * 1.7) % 6.28, 0)), k < 1 ? _s2.set(0.55 + 0.45 * k, Math.max(0.02, k * k), 0.55 + 0.45 * k) : _s);
      (r.wood ? this.wreck : this.rubble).put(_m);
    }
    this.rubble.end(); this.wreck.end();
  }

  // A tile of wall that has just been lost, as a thing of its own for the view to bring down (View.razeBuilding):
  // its own pieces, and the half of each neighbouring wall that reached out to it and went with it. (This is asked
  // for before the walls are laid out again, while the tile is still in the last layout.)
  ghost(b) {
    const t = this.tiles.find((o) => o.b === b);
    if (!t || t.site || !this.lots) return null;
    const wood = !!b.def.wood, set = wood ? this.wood.close : t.hurt ? null : this.lots.near, g = new THREE.Group();
    const add = (kind, x, z, ry) => {
      const lot = wood || kind === 'pier' ? (wood ? this.wood.close : this.lots.near)[kind] : (set ? set[kind] : this.broken[kind]);
      for (const p of lot.parts) {
        const m = new THREE.Mesh(p.geometry, p.material);
        m.position.set(x, 0, z); m.rotation.y = ry; m.userData.sharedGeo = true; m.receiveShadow = true;
        g.add(m);
      }
    };
    for (const [kind, x, z, ry] of t.pieces) add(kind, x, z, ry);
    for (const o of this.tiles) {
      if (o === t || o.site || Math.abs(o.b.x - b.x) > 1 || Math.abs(o.b.z - b.z) > 1 || !!o.b.def.wood !== wood) continue;
      const dx = b.x - o.b.x, dz = b.z - o.b.z, ry = Math.atan2(dx, dz);
      for (const [kind, x, z, r] of o.pieces) if (kind !== 'pier' && !x && !z && Math.abs(Math.atan2(Math.sin(r - ry), Math.cos(r - ry))) < 0.01) add(kind, -dx, -dz, r);
    }
    g.position.set(t.x, t.y, t.z);
    return g;
  }

  // (the heap a falling wall leaves comes up as the wall goes down, over `dur` seconds of the game's time)
  settle(b, dur) { this.fresh.set(b.x + b.z * 1000, { t: this.view.world.time, dur }); }

  // The tile of wall a ray strikes, if any: walls are not models of their own to be picked out the usual way, so
  // the ray is walked forward until it comes down into one.
  pick(ray) {
    const w = this.view.world;
    if (!this.tiles.length) return null;
    const o = ray.origin, d = ray.direction;
    if (d.y >= -1e-3) return null;
    const t1 = (0 - o.y) / d.y + 6, t0 = Math.max(0, (8 - o.y) / d.y);
    for (let t = t0; t < t1; t += 0.07) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, b = w.buildingAt(Math.floor(x), Math.floor(z));
      if (!b || !b.def.wall) continue;
      const base = w.heightAt(b.cx, b.cz);
      if (y < base - 0.1) return null;
      if (y <= base + WALL.top && Math.abs(x - b.cx) < 0.5 && Math.abs(z - b.cz) < 0.5) return b;
    }
    return null;
  }
}
