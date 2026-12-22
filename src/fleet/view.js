// The ships as the browser draws them, and what stands in the water by a building on the shore. The rules (ships.js) say
// where each ship lies, which way she heads and how fast; how she sits in the water, leans to the wind, trims her sails
// and goes down is worked out here. (The desktop game has its own: native/Assets/Scripts/Fleet.cs and Harbour.cs.)
import * as THREE from 'three';
import { toObject, weldParts, casterGeometry, CASTER } from '../geo.js';
import { smoothstep } from '../noise.js';
import { HULLS, SHIPS, WRECK, isShip } from '../hulls.js';
import { STATS } from '../battle.js';
import { shipModel, PLACES } from '../bld/ships.js';
import { harbourPart, jettyY, JETTY, WAYS } from '../bld/harbour.js';
import { goodsParts } from '../people.js';
import { Foam } from './foam.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
const rnd = (a, b) => a + Math.random() * (b - a);
const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color(1, 1, 1);
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const CHIPS = ['#a9764a', '#c89a63', '#7d4f2e', '#e2c08c'], FOAM = ['#ffffff', '#e4f4fb', '#c9e6f2'], FIRE = ['#fff2b0', '#ffb040', '#ff7a22'];

// Of each hull: how deep her keel is, half her length where she meets the sea, how far a full sail heels her (radians),
// and how high the rail is that the plank goes out from.
const LINES = {
  cog: { keel: 0.47, water: 1.56, heel: 0.045, rail: 0.64 },
  cutter: { keel: 0.37, water: 1.36, heel: 0.077, rail: 0.44 },
  galleon: { keel: 0.55, water: 2.2, heel: 0.037, rail: 1.02 },
};
const BREEZE = { x: 0.937, z: -0.349 }; // it blows from the south-west, as the smoke of the chimneys does
const DISTANT = 0.045; // past where a piece this big is a few pixels across, she is drawn from her plainer model (see View.lodBuildings)
const BUILT = [0.16, 0.38, 0.6, 0.7, 0.9, 1]; // how far her building has got by the end of each stage of the model

// The rise and fall of the sea under her. (The water is drawn flat, so it is no more than a breath.)
const swell = (x, z, t) => 0.024 * Math.sin(x * 0.55 + z * 0.9 - t * 1.25) + 0.013 * Math.sin(z * 1.7 - x * 0.8 - t * 1.9 + 1.3);
// How much sail she ought to have set: all of it when she is going somewhere, a scrap when she lies to, none at a berth or on the slip.
const canvas = (u) => (u.slide != null || u.moored ? 0 : Math.abs(u.pace) > 0.18 || ['move', 'attack', 'charge'].includes(u.squad?.order) ? 1 : 0.27);
const places = (list = [], room) => Array.from({ length: list.length / 4 }, (_, i) => ({ at: new THREE.Vector3(...list.slice(i * 4, i * 4 + 3)), turn: list[i * 4 + 3], room, who: null }));
const crewOf = (u) => (u.aboard || []).flatMap((g) => g.units);
const heap = (table, most = 12) => Object.entries(table || {}).flatMap(([key, n]) => Array(Math.max(0, n)).fill(key)).slice(0, most);

export class FleetView {
  constructor(view) {
    this.v = view;
    this.ships = new Map(); // by the ship's id
    this.piers = new Map(); // by the building's
    this.people = []; // everybody who stands on a deck: View.syncUnits draws them with the rest
    this.drift = []; // what is left on the water when a ship has gone down
    this.foam = new Foam(view.dyn);
    // a line on the water round a ship that is chosen, or pointed at, or fired on
    const ring = new THREE.RingGeometry(0.955, 1, 56).rotateX(-Math.PI / 2);
    this.rings = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 40);
    this.rings.frustumCulled = false; this.rings.renderOrder = 4; this.rings.count = 0;
    this.rings.setColorAt(0, WHITE);
    view.dyn.add(this.rings);
  }

  // Pieces of a model as something to draw. (They are kept from one ship to the next: see shipModel.)
  own(parts, shadow = true) {
    const o = toObject(weldParts(parts), this.v.mats, { shadow });
    o.traverse((m) => { m.userData.sharedGeo = true; });
    return o;
  }
  // Her yards with the sails under them, and her flags, each hung from its own point of `group`.
  rigging(group, model) {
    const { wood, fabric } = this.v.mats, light = (o) => { for (const m of o.children) m.castShadow = m.material === wood || m.material === fabric; return o; };
    const rig = model.rig.map((spar) => {
      const yard = light(this.own(spar.yard)), sail = light(this.own(spar.sail));
      yard.position.set(...spar.at);
      yard.add(sail); group.add(yard);
      return { spar, yard, sail, swing: 0, belly: 0.4 };
    });
    const flags = model.flags.map(({ at, cloth }) => { const o = this.own(cloth, false); o.position.set(...at); group.add(o); return o; });
    return { rig, flags };
  }
  launch(u) {
    const { v } = this, model = shipModel(u.kind, u.team || 0), group = new THREE.Group(), near = this.own(model.main, false), far = this.own(model.far, false);
    // (her hull throws one plain shadow, whichever of the two is drawn)
    model.caster ||= casterGeometry(model.far, (key) => v.mats[key].side === THREE.FrontSide);
    const caster = new THREE.Mesh(model.caster, CASTER);
    caster.castShadow = true; caster.layers.set(1); caster.matrixAutoUpdate = false; caster.userData.sharedGeo = true;
    group.add(near, far, caster);
    v.dyn.add(group);
    const at = PLACES[u.kind], s = {
      u, model, group, near, far, L: LINES[u.kind], H: HULLS[u.kind], ...this.rigging(group, model),
      seats: places(at.seats, 0.15), stalls: places(at.stalls, 0.3), bays: places(at.bays, 0.52), hands: places(at.hands, 0.15),
      set: canvas(u), roll: 0, rate: 0, run: 0, wait: 0, reach: 0, plank: null, load: '', lading: null, lost: false, wet: false,
    };
    // (whoever sails her is not in the rules, and never leaves her)
    s.hands.forEach((p, n) => { p.who = { id: 1e6 + u.id * 8 + n, kind: u.team ? 'militia' : 'fisher', team: u.team ? 1 : undefined, turn: 0 }; });
    s.all = [...s.seats, ...s.stalls, ...s.bays, ...s.hands];
    this.ships.set(u.id, s);
    return s;
  }
  strike(id, s) {
    s.group.removeFromParent();
    s.plank?.removeFromParent();
    for (const p of s.all) if (p.who) this.v.dismiss(p.who.id);
    this.ships.delete(id);
  }

  // --------------------------------------------------------------- every frame ----

  sync(w, dt) {
    const { v } = this;
    this.eye = v.camera?.position ?? v.eye;
    this.people.length = 0;
    this.time = v.seaTime.value;
    for (const u of w.units) {
      if (!isShip(u.kind)) continue;
      const s = this.ships.get(u.id) || this.launch(u);
      s.u = u; s.now = v.unitFrame;
      s.known = !u.team || w.seenAt(Math.floor(u.x), Math.floor(u.z));
      this.ride(s, u, dt);
      const height = s.model.height, o = s.group;
      o.visible = s.known && v.sight.sees(u.x, height * 0.45, u.z, Math.max(s.H.len, height) * 0.62, height);
      if (o.visible) {
        const d = this.eye.distanceTo(o.position), plain = d > DISTANT * v.sight.reach * (s.far.visible ? 0.94 : 1.06);
        s.far.visible = plain; s.near.visible = !plain;
        this.trim(s, u, dt);
      } else s.set = canvas(u);
      this.muster(s, u);
      if (!s.known) continue;
      if (u.dead) this.founder(s, u, dt);
      else { this.wake(s, u, dt); if (u.hp < u.maxHp * 0.5) this.smoulder(s, u, dt); }
      this.gangway(s, u, dt);
    }
    for (const [id, s] of this.ships) if (s.now !== v.unitFrame) this.strike(id, s);
    for (const b of w.buildings) if (b.pier) this.waterside(b, dt);
    for (const [id, q] of this.piers) if (q.b.state === 'gone' || !w.buildings.includes(q.b)) this.clearAway(id, q);
    this.flotsam(dt);
    this.foam.draw(dt);
  }

  // Where she is: carried by the swell, pressed over by the wind, thrown outwards in a turn and set rocking by her own
  // guns. A damaged ship lists, and lies deeper.
  ride(s, u, dt) {
    const { L, H } = s, t = this.time, sn = Math.sin(u.dir), cs = Math.cos(u.dir), hurt = 1 - Math.max(0, u.hp) / u.maxHp, hand = u.id % 2 ? 1 : -1;
    const l = 0.37 * H.len, bow = swell(u.x + sn * l, u.z + cs * l, t), stern = swell(u.x - sn * l, u.z - cs * l, t);
    const calm = u.moored ? 0.3 : 1, small = 1.5 - 0.13 * H.len, way = clamp(Math.abs(u.pace) / H.speed);
    let y = ((bow + stern) / 3 + swell(u.x, u.z, t) / 3) * calm - 0.06 * hurt;
    let pitch = Math.atan2(bow - stern, 2 * l) * 1.5 * calm + calm * small * 0.015 * (1 + way) * Math.sin(t * 1.31 + u.id * 2.1) + 0.019 * way; // (more than nothing: her bow is up)
    let roll = calm * small * 0.028 * Math.sin(t * 0.87 + u.id * 1.7);
    const side = BREEZE.x * cs - BREEZE.z * sn, lean = -side * L.heel * s.set + (u.helm || 0) * u.pace * 0.06 + hand * hurt * hurt * 0.12;
    for (let rest = Math.min(dt, 0.4); rest > 0; rest -= 0.03) { const d = Math.min(rest, 0.03); s.rate += ((lean - s.roll) * 8.5 - s.rate * 1.9) * d; s.roll += s.rate * d; }
    if (u.slide != null) {
      // from the head of the slip down into the water: she takes the slope of the ways until enough of her is afloat to
      // lift her, bow under first and then up and nodding
      const o = u.slide, land = this.v.world.heightAt(u.x - sn * o, u.z - cs * o), drop = land + 0.47, afloat = smoothstep(3.9, 6.6, o), dip = Math.exp(-((o - 4.7) ** 2) * 1.1);
      y = Math.max(y * afloat - 0.1 * dip, land + 0.05 - (o / WAYS) * drop + L.keel + 0.08 * drop);
      pitch = pitch * afloat - Math.atan2(drop, WAYS) * (1 - afloat) - 0.047 * dip;
      roll *= afloat;
      if (dt > 0 && o > 2.2 && o < 6.8 && (s.wait -= dt) <= 0) {
        s.wait = 0.05;
        const x = u.x + sn * H.len * 0.42, z = u.z + cs * H.len * 0.42, hard = clamp(u.pace / 1.6) * (1.35 - 0.75 * smoothstep(4.6, 6.8, o));
        for (const k of [-1, 1]) this.v.spray(x + cs * k * H.beam * 0.4, 0.06, z - sn * k * H.beam * 0.4, 3, FOAM, { dir: u.dir + k * 1.1, arc: 1, speed: 2.2 * hard, up: 2 * hard, size: 0.05, life: 0.8 });
        this.foam.lay(x, z, 0.8, 0.6 * hard, 2.6, { grow: 2.2 });
        if (!s.wet) { s.wet = true; this.fount(x, z, 1.5); this.foam.ring(x, z, 2.8, 0.5, 2.6); }
      }
    }
    if (u.dead) {
      // she fills, lies over, and is gone
      const k = clamp(u.deadT / WRECK), end = u.id % 3 ? 1 : -1;
      roll = roll * (1 - k) + hand * (0.3 * smoothstep(0, 0.22, k) + 0.94 * smoothstep(0.16, 0.86, k));
      pitch = pitch * (1 - k) + end * (0.087 * smoothstep(0, 0.3, k) + 0.33 * smoothstep(0.24, 0.9, k));
      y -= 0.16 * smoothstep(0, 0.2, k) + (1.6 + 0.42 * H.len) * smoothstep(0.17, 1, k) ** 1.35;
    }
    s.group.position.set(u.x, y, u.z);
    s.group.rotation.set(-pitch, u.dir, s.roll + roll, 'YXZ');
  }

  trim(s, u, dt) {
    const sn = Math.sin(u.dir), cs = Math.cos(u.dir), ahead = BREEZE.x * sn + BREEZE.z * cs, side = BREEZE.x * cs - BREEZE.z * sn, t = this.time;
    if (!u.dead) { const want = canvas(u); s.set = want > s.set ? Math.min(want, s.set + dt * 0.62) : Math.max(want, s.set - dt * 0.62); }
    const way = clamp(Math.abs(u.pace) / s.H.speed), gust = 1 + 0.09 * Math.sin(t * 1.7 + u.id) + 0.05 * Math.sin(t * 4.3 + u.id * 3), fill = lerp(0.2, 1, s.set) * (0.72 + 0.3 * way) * gust;
    for (const r of s.rig) {
      const { free = 0, turn = 0, tilt = 0, kind } = r.spar, lee = side >= 0 ? 1 : -1;
      // a square yard splits the angle between her head and the wind; a boom goes out to leeward, all the way before it
      const swing = kind === 'square' ? clamp(Math.atan2(side, ahead) * 0.5, -free, free) : -lee * free * lerp(0.25, 1, (ahead + 1) / 2) * lerp(0.35, 1, s.set);
      r.swing += (swing - r.swing) * (1 - Math.exp(-2.3 * dt));
      r.belly += ((kind === 'square' ? fill : lee * fill) - r.belly) * (1 - Math.exp(-4 * dt));
      const full = Math.abs(r.belly) < 0.07 ? (r.belly < 0 ? -0.07 : 0.07) : r.belly;
      r.yard.rotation.set(0, turn + r.swing, tilt, 'YXZ');
      r.sail.scale.set(1, lerp(0.115, 1, ease(s.set)), full * lerp(0.42, 1, s.set));
    }
    // (what the flags feel is the wind less her own way through it)
    _q.copy(s.group.quaternion).invert().multiply(_quat(Math.atan2(-(BREEZE.z * 3 - cs * u.pace), BREEZE.x * 3 - sn * u.pace)));
    for (const f of s.flags) f.quaternion.copy(_q);
  }

  // Everybody keeps the place they took when they came aboard; goods stand on the hatch, three to a row and two rows deep.
  muster(s, u) {
    const crew = crewOf(u), key = crew.map((o) => o.id).join();
    if (key !== s.roster) {
      s.roster = key;
      for (const list of [s.seats, s.stalls, s.bays]) for (const p of list) if (p.who && !crew.some((o) => o.id === p.who.id)) {
        if (!this.v.world.units.some((o) => o.id === p.who.id)) this.v.dismiss(p.who.id);
        p.who = null;
      }
      for (const o of crew) {
        if (s.all.some((p) => p.who?.id === o.id)) continue;
        const st = STATS[o.kind], p = this.free(s, st.engine ? s.bays : st.mounted ? s.stalls : s.seats);
        if (p) p.who = { id: o.id, kind: o.kind, team: o.team, turn: st.engine ? 0 : (((o.id * 37) % 31) - 15) * 0.0175 };
      }
    }
    const here = s.known && !(u.dead && u.deadT > 0.7), were = s.manned;
    s.manned = here;
    if (here) for (const p of s.all) { // (out of the picture too: see View.syncUnits)
      if (!p.who) continue;
      _p.copy(p.at).applyQuaternion(s.group.quaternion).add(s.group.position);
      // (our sailors are fishermen by trade: the rod is put by unless she is lying at anchor with nothing better to do)
      Object.assign(p.who, { x: _p.x, z: _p.z, deck: _p.y, dir: u.dir + p.turn + p.who.turn, anim: 'idle', ox: 0, oz: 0, atk: 0, size: 0.92, bare: p.who.kind === 'fisher' && (s.set > 0.35 || u.hp < u.maxHp || u.slide != null) });
      this.people.push(p.who);
    } else if (were) for (const p of s.all) if (p.who) this.v.dismiss(p.who.id);
    const load = heap(u.cargo), name = load.join();
    if (name === s.load) return;
    s.load = name;
    s.lading?.removeFromParent();
    if (!load.length) { s.lading = null; return; }
    s.lading = new THREE.Group();
    s.lading.position.set(...PLACES[u.kind].hold);
    load.forEach((res, i) => { const row = i % 6; this.stow(res, s.lading, 0.17 * ((row % 2) * 2 - 1), 0.21 * Math.floor(i / 6), 0.31 * (1 - (row >> 1)), row * 0.93 + i * 0.3, 0.95); });
    s.group.add(s.lading);
  }
  free(s, list) {
    let spare = null;
    for (const p of list) {
      if (p.who) continue;
      spare ||= p;
      if (![s.seats, s.stalls, s.bays].some((l) => l !== list && l.some((o) => o.who && o.at.distanceTo(p.at) < o.room + p.room))) return p;
    }
    return spare;
  }
  // Goods are modelled in the arms of whoever carries them. Here one is set down on its own base, no bigger than its neighbours.
  stow(res, parent, x, y, z, turn, scale) {
    const parts = weldParts(goodsParts(res)), box = new THREE.Box3();
    for (const p of parts) { if (!p.geometry.boundingBox) p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox); }
    const size = box.getSize(_a), mid = box.getCenter(_b), o = new THREE.Group(), inner = this.own(parts);
    inner.position.set(-mid.x, -box.min.y, -mid.z);
    o.add(inner);
    o.scale.setScalar(scale * Math.min(1.5, 0.36 / Math.max(0.05, size.x, size.z)));
    o.position.set(x, y, z); o.rotation.y = turn;
    parent.add(o);
  }

  // ------------------------------------------------------------- on the water ----

  // White water along her side and under her bow, and what she leaves behind her.
  wake(s, u, dt) {
    const { L, H } = s, sn = Math.sin(u.dir), cs = Math.cos(u.dir), way = clamp(Math.abs(u.pace) / H.speed), afloat = u.slide == null ? 1 : smoothstep(2.5, 5, u.slide);
    if (afloat > 0.05 && s.group.visible) this.foam.lap(u.x, u.z, u.dir, H.beam, L.water * 2, (0.3 + 0.5 * way) * afloat);
    if (!(dt > 0) || u.slide != null || u.pace < 0.12) return;
    s.run += u.pace * dt;
    for (let guard = 0; s.run > 0.2 && guard < 5; guard++) {
      s.run -= 0.2;
      const back = -L.water - 0.05 - s.run, fore = L.water * 0.84 - s.run, off = rnd(-0.24, 0.24) * H.beam;
      this.foam.lay(u.x + sn * back + cs * off, u.z + cs * back - sn * off, 0.36 * H.beam + 0.1, (0.13 + 0.29 * way) * (0.5 + 0.5 * way), rnd(3, 5.6) * (0.6 + 0.4 * way), { grow: 2.4 });
      for (const k of [-1, 1]) {
        const x = u.x + sn * fore + cs * k * H.beam * 0.24, z = u.z + cs * fore - sn * k * H.beam * 0.24;
        this.foam.lay(x, z, 0.16 + 0.03 * H.len, 0.62 * way * way, 1.5, { grow: 1.7, vx: cs * k * 0.34 * u.pace, vz: -sn * k * 0.34 * u.pace });
        // (the two long folds that open out behind her)
        this.foam.lay(x, z, 0.12, 0.3 * way, 4, { grow: 1.5, long: 4.6, turn: u.dir + k * 0.5, vx: cs * k * 0.32 * u.pace, vz: -sn * k * 0.32 * u.pace });
      }
    }
  }
  smoulder(s, u, dt) {
    if (!(dt > 0) || !s.group.visible || (s.wait -= dt) > 0) return;
    const bad = clamp(1 - u.hp / (u.maxHp * 0.5));
    s.wait = lerp(0.26, 0.09, bad);
    _p.set(rnd(-0.25, 0.25) * s.H.beam, s.L.rail * 0.8, rnd(-0.26, 0.3) * s.H.len).applyQuaternion(s.group.quaternion).add(s.group.position);
    this.v.plume(_p.x, _p.y, _p.z, 0.45 + 0.5 * bad, bad > 0.45 ? '#2f2925' : '#7b746b', 0.4 + 0.4 * bad);
    if (bad > 0.45) { this.v.spray(_p.x, _p.y, _p.z, 2, FIRE, { speed: 0.5, up: 1.5, size: 0.024, life: 1.1, grav: -0.4, glow: 2.4, spread: 3 }); this.v.billow(_p.x, _p.y, _p.z, 0.1, 0.5, 0, 0.34 + 0.3 * bad, '#ff9a3c', 0.75 * bad, 0.4); }
  }
  founder(s, u, dt) {
    const { L, H } = s, k = u.deadT / WRECK;
    if (!s.lost) {
      s.lost = true;
      if (k < 0.9) for (const [x, z, late, size] of H.len > 4 ? [[0, 0, 0.52, 0.72], [0.7, -0.8, 0.62, 0.5]] : [[0, 0, 0.52, 0.72]]) this.drift.push({ x: u.x + x, z: u.z + z, turn: u.id * 1.7 + x, age: Math.min(-0.1, u.deadT - WRECK * late), size: size + 0.1 * H.len, o: null });
    }
    if (k < 0.8) this.foam.lap(u.x, u.z, u.dir, H.beam * (1 - 0.2 * k), L.water * (2 - 0.9 * k), 0.8 * (1 - k));
    if (!(dt > 0) || k > 1 || (s.wait -= dt) > 0) return;
    s.wait = 0.08;
    const q = rnd(-0.45, 0.45) * H.len, a = rnd(-0.5, 0.5) * H.beam, x = u.x + Math.sin(u.dir) * q + Math.cos(u.dir) * a, z = u.z + Math.cos(u.dir) * q - Math.sin(u.dir) * a;
    this.v.spray(x, 0.05, z, 5, FOAM, { speed: 0.7, up: 2, size: 0.045, life: 0.8 });
    this.foam.lay(x, z, 0.5 + 0.06 * H.len, 0.7 * (1 - 0.6 * k), rnd(2, 4.4), { grow: 2.2 });
    if (k < 0.62) { this.v.plume(x, 0.3 * (1 - k), z, 0.8 * (1 - k) + 0.2, '#2f2925', 0.7); if (Math.random() < 0.3) this.v.spray(x, 0.4, z, 3, CHIPS, { speed: 1.4, up: 2.2, size: 0.06, life: 1.2, chunk: true }); }
  }
  flotsam(dt) {
    for (let i = this.drift.length - 1; i >= 0; i--) {
      const f = this.drift[i], t = this.time;
      f.age += dt;
      if (f.age < 0) continue;
      if (f.age > 46) { f.o?.removeFromParent(); this.drift.splice(i, 1); continue; }
      if (!f.o) { f.o = this.own(harbourPart('flotsam')); f.o.scale.setScalar(f.size); this.v.dyn.add(f.o); }
      f.o.position.set(f.x + BREEZE.x * f.age * 0.021, swell(f.x, f.z, t) + 0.02 - 0.62 * (1 - smoothstep(0, 1.7, f.age)) - 0.5 * smoothstep(39, 46, f.age), f.z + BREEZE.z * f.age * 0.021);
      f.o.rotation.set(0.07 * Math.sin(t * 1.4 + f.turn), f.turn + f.age * 0.03, 0.09 * Math.sin(t * 1.1 + f.turn * 2));
    }
  }
  // A plank from her rail to the first firm footing out from her side: the deck of a jetty, or the beach.
  gangway(s, u, dt) {
    const out = u.moored && u.plank && !u.dead;
    if (!out && !s.plank) return;
    if (!s.plank) { s.plank = this.own(harbourPart('gangplank')); s.reach = 0; this.v.dyn.add(s.plank); this.v.sound('hammer', u.x, u.z, { gain: 0.5, rate: 0.8 }); }
    s.reach = clamp(s.reach + (out ? dt : -dt) * 2.4);
    if (!out && s.reach <= 0) { s.plank.removeFromParent(); s.plank = null; return; }
    const hand = u.plank || 1, cs = Math.cos(u.dir) * hand, sn = -Math.sin(u.dir) * hand;
    let d = s.H.beam / 2 + 0.24;
    while (d < 2.9 && this.footing(u.x + cs * d, u.z + sn * d) <= 0.05) d += 0.08;
    d = Math.min(d + 0.22, 2.9);
    _a.set(hand * s.H.beam * 0.47, s.L.rail, 0.12).applyQuaternion(s.group.quaternion).add(s.group.position);
    _b.set(u.x + cs * d, Math.max(0.04, this.footing(u.x + cs * d, u.z + sn * d)) + 0.045, u.z + sn * d).sub(_a);
    const k = ease(s.reach), long = _b.length();
    s.plank.position.copy(_a).addScaledVector(_b, -0.55 * (1 - k));
    s.plank.rotation.set(-Math.asin(_b.y / long), Math.atan2(_b.x, _b.z), 0, 'YXZ');
    s.plank.scale.set(1, 1, long * lerp(0.5, 1, k));
  }
  // The height of whatever a man would stand on there.
  footing(x, z) {
    let y = this.v.world.heightAt(x, z);
    for (const q of this.piers.values()) {
      const dx = x - q.p.x0, dz = z - q.p.z0, along = dx * q.sn + dz * q.cs;
      if (q.up && along > 0 && along < q.len + 0.04 && Math.abs(dx * q.cs - dz * q.sn) < 0.46) y = Math.max(y, jettyY(q.p, q.land, along));
    }
    return y;
  }

  // ----------------------------------------------------------- by the shore ----

  // The jetty, laid from the land outwards as the building goes up: each piece one tile long, counted back from the head
  // of it, so that the short one is at the landward end. And the slipway beside it.
  lay(b) {
    const { v } = this, w = v.world, p = b.pier, sn = Math.sin(p.dir), cs = Math.cos(p.dir), len = Math.hypot(p.x1 - p.x0, p.z1 - p.z0), land = w.heightAt(p.x0, p.z0), n = Math.ceil(len);
    const q = { b, p, sn, cs, len, land, group: new THREE.Group(), sets: new Map(), up: false, goods: '', lying: null, making: '', stocks: null };
    q.group.userData.building = b;
    const put = (kind, x, y, z, due, tilt = 0, sy = 1, sz = 1) => { if (!q.sets.has(kind)) q.sets.set(kind, { at: [], shown: 0, meshes: null }); q.sets.get(kind).at.push({ x, y, z, tilt, sy, sz, due, t: -1 }); };
    const set = (kind, o, y, due, tilt, long) => put(kind, p.x0 + sn * o, y, p.z0 + cs * o, due, tilt, 1, long);
    for (let i = n - 1; i >= 0; i--) {
      const a = len - i - 0.5, due = 0.3 + (0.52 * (n - 1 - i)) / n, up = jettyY(p, land, Math.max(0, a - 0.5)), down = jettyY(p, land, a + 0.5), size = a < 0.5 ? a + 0.5 : 1;
      set('piles', a + 0.42, down, due);
      set('jetty', a < 0.5 ? size / 2 : a, (up + down) / 2, due + 0.26 / n, Math.atan2(up - down, size), size);
    }
    set('jettyend', len - 0.5, JETTY, 0.86);
    if (p.slip) { q.ways = w.heightAt(p.slip.x, p.slip.z); put('slipway', p.slip.x, q.ways + 0.05, p.slip.z, 0.6, 0, q.ways + 0.47); }
    for (const [kind, set] of q.sets) {
      set.meshes = weldParts(harbourPart(kind)).map((part) => {
        const im = new THREE.InstancedMesh(part.geometry, v.mats[part.key], set.at.length);
        im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.matrixAutoUpdate = false; im.count = 0; im.userData.sharedGeo = true;
        q.group.add(im);
        return im;
      });
    }
    v.dyn.add(q.group);
    this.piers.set(b.id, q);
    return q;
  }
  waterside(b, dt) {
    const { v } = this, known = !b.team || v.world.seenAt(b.x, b.z), first = !this.piers.has(b.id), q = this.piers.get(b.id) || this.lay(b), done = b.state === 'done' ? 1 : b.progress;
    q.group.visible = known;
    if (!known) return;
    for (const set of q.sets.values()) {
      let moved = false;
      while (set.shown < set.at.length && done >= set.at[set.shown].due) { set.at[set.shown++].t = first || !(dt > 0) ? -1 : 0; moved = true; }
      set.at.forEach((o, i) => {
        if (i >= set.shown || (o.t < 0 && !moved)) return;
        let y = o.y;
        if (o.t >= 0) {
          moved = true;
          const k = (o.t += dt) / 0.36;
          if (k < 1) y += 0.86 * (1 - k * k); // (driven home, or knocked down on to the bearers)
          else { o.t = -1; v.sound('hammer', o.x, o.z, { gain: 0.8, rate: 0.75 }); if (v.world.heightAt(o.x, o.z) < -0.02) { v.spray(o.x, 0.04, o.z, 7, FOAM, { speed: 1, up: 1.6, size: 0.036, life: 0.7 }); this.foam.ring(o.x, o.z, 0.9, 0.4, 1.3); } }
        }
        _m.compose(_p.set(o.x, y, o.z), _q.setFromEuler(_e.set(o.tilt, q.p.dir, 0, 'YXZ')), _s.set(1, o.sy, o.sz));
        for (const im of set.meshes) im.setMatrixAt(i, _m);
      });
      if (moved) for (const im of set.meshes) { im.count = set.shown; im.instanceMatrix.needsUpdate = true; im.boundingSphere = null; }
    }
    q.up = done > 0.4;
    this.stocks(q, b);
    // what lies waiting for a ship: on the quay, or along a shipyard's jetty out of the way
    const load = done < 1 ? [] : heap(b.def.quay ? b.inp : b.out, 10), name = load.join();
    if (name === q.goods) return;
    q.goods = name;
    q.lying?.removeFromParent();
    q.lying = null;
    if (!load.length) return;
    q.lying = new THREE.Group();
    const stacks = v.model(b.type, b.team || 0).stacks, y = v.world.footY(b);
    load.forEach((res, i) => {
      const o = q.len - 1.05 - 0.37 * (i >> 1), a = i % 2 ? 0.2 : -0.2, at = stacks?.[i] ? [b.cx + stacks[i][0], y + stacks[i][1], b.cz + stacks[i][2]] : [q.p.x0 + q.sn * o + q.cs * a, jettyY(q.p, q.land, o) + 0.004, q.p.z0 + q.cs * o - q.sn * a];
      this.stow(res, q.lying, ...at, q.p.dir + (((i * 47) % 40) - 20) * 0.0175, 0.86);
    });
    v.dyn.add(q.lying);
  }
  // A hull on the slip. She grows from the keel up with the shipwright's hours, and is launched from exactly where she stood.
  stocks(q, b) {
    const { v } = this, kind = (b.state === 'done' && q.p.slip && b.making) || '';
    if (kind !== q.making) {
      q.making = kind;
      if (q.stocks) { q.stocks.site.group.removeFromParent(); v.dropSite(q.stocks.site); q.stocks = null; }
      if (!kind) return;
      const model = shipModel(kind, b.team || 0), plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), site = v.siteObject(weldParts(model.main), plane), g = site.group;
      const o = HULLS[kind].len / 2 + 0.35, drop = q.ways + 0.47;
      g.position.set(q.p.slip.x + q.sn * o, q.ways + 0.05 - (o / WAYS) * drop + LINES[kind].keel + 0.08 * drop, q.p.slip.z + q.cs * o);
      g.rotation.set(Math.atan2(drop, WAYS), q.p.dir, 0, 'YXZ');
      model.spans ||= spans(model.main);
      const rig = this.rigging(g, model);
      for (const r of rig.rig) { r.yard.rotation.set(0, r.spar.turn || 0, r.spar.tilt || 0, 'YXZ'); r.sail.scale.set(1, 0.115, 0.03); }
      v.dyn.add(g);
      // (what is built is cut off level with her own waterline, not with the sea: she lies on a slope)
      plane.normal.copy(UP).applyQuaternion(g.quaternion).negate();
      q.stocks = { site, plane, model, ...rig, base: -plane.normal.dot(g.position) };
    }
    const s = q.stocks;
    if (!s) return;
    const f = clamp(b.work / SHIPS[kind].time);
    let k = 0;
    while (k < BUILT.length - 1 && f >= BUILT[k]) k++;
    const from = k ? BUILT[k - 1] : 0, [y0, y1] = s.model.spans[k];
    v.setSiteStage(s.site, k);
    s.plane.constant = s.base + lerp(y0, y1, clamp((f - from) / (BUILT[k] - from))) + 0.004;
    s.site.group.visible = f > 0.004;
    for (const r of s.rig) r.yard.visible = f > 0.92;
    for (const c of s.flags) c.visible = f > 0.96;
  }
  clearAway(id, q) {
    q.group.removeFromParent();
    q.lying?.removeFromParent();
    if (q.stocks) { q.stocks.site.group.removeFromParent(); this.v.dropSite(q.stocks.site); }
    this.piers.delete(id);
  }

  // --------------------------------------------------------- what happens at sea ----

  // A column of water where something heavy goes in.
  fount(x, z, k = 1) {
    this.v.spray(x, 0.05, z, Math.round(26 * k), FOAM, { speed: 0.75 * k, up: 4.4 * Math.sqrt(k), size: 0.05, life: 1.1, spread: 1.4 });
    this.v.spray(x, 0.05, z, Math.round(12 * k), FOAM, { speed: 2.1 * k, up: 2, size: 0.034, life: 0.7 });
    for (let i = 0; i < 3; i++) this.v.billow(x, 0.1 + i * 0.26 * k, z, rnd(-0.1, 0.1), 1.3 - i * 0.3, rnd(-0.1, 0.1), 0.62 * k, '#f2fafd', 0.62, 0.75);
  }
  // Returns whether that was all of it: what is left is for View.syncBattle.
  fx(e) {
    const { v } = this, x = e.x, z = e.z, sn = Math.sin(e.dir || 0), cs = Math.cos(e.dir || 0), s = e.ship != null ? this.ships.get(e.ship) : null;
    if (e.type === 'cannon') {
      // her own gun goes off: the smoke rolls out, and she rocks away from it
      const great = !s || s.u.kind === 'galleon', k = !s ? 1.12 : great ? 1 : 0.76, y = e.y + (s ? s.group.position.y : 0);
      if (s) s.rate += Math.sign(Math.sin(e.dir - s.u.dir)) * (great ? 0.08 : 0.14);
      v.sound('boulder', x, z, { gain: 1.15 * k, rate: rnd(0.52, 0.62) }); v.sound('drum', x, z, { gain: 1.2 * k, rate: rnd(0.44, 0.52) });
      v.billow(x + sn * 0.12, y, z + cs * 0.12, sn * 0.6, 0.02, cs * 0.6, 0.62 * k, '#fff0b8', 1, 0.17);
      v.spray(x, y, z, 9, FIRE, { dir: e.dir, arc: 0.5, speed: 4.6, up: 0.5, size: 0.028, life: 0.3, glow: 2.6 });
      for (let i = 0; i < 6; i++) { const f = 1.9 - i * 0.26, a = rnd(-0.16, 0.16) * (1 + i * 0.3); v.billow(x + sn * (0.1 + i * 0.07), y + rnd(-0.03, 0.05), z + cs * (0.1 + i * 0.07), (sn + cs * a) * f, 0.1 + i * 0.05, (cs - sn * a) * f, (0.5 + i * 0.09) * k, i % 2 ? '#e9e4da' : '#d3cdc3', 0.82, 1.5 + i * 0.28); }
      if (s) this.foam.lay(x + sn * 0.7, z + cs * 0.7, 0.7 * k, 0.4, 1.5, { grow: 1.8 });
      v.jolt(0.12 * k, x, z);
    } else if (e.type === 'crash') {
      if (s) s.rate -= Math.sign(Math.sin(e.dir - s.u.dir)) * 0.06;
      v.sound('crash', x, z, { gain: 0.95, rate: rnd(0.9, 1.1) });
      v.spray(x, 0.36, z, 22, CHIPS, { dir: e.dir + Math.PI, arc: 2.4, speed: 2.6, up: 2.4, size: 0.06, life: 1.3, spread: 2 });
      v.spray(x, 0.36, z, 6, CHIPS, { speed: 2, up: 3, size: 0.1, life: 1.6, chunk: true });
      for (let i = 0; i < 3; i++) v.billow(x - sn * 0.1, 0.34, z - cs * 0.1, -sn * rnd(0.3, 0.8), 0.3, -cs * rnd(0.3, 0.8), 0.5, '#b9a88c', 0.7, 0.9);
      this.fount(x - sn * 0.42, z - cs * 0.42, 0.5);
      v.jolt(0.16, x, z);
    } else if (e.type === 'splash') {
      v.sound('splash', x, z, { gain: 1, rate: rnd(0.5, 0.62) });
      this.fount(x, z);
      this.foam.ring(x, z, 1.4, 0.55, 1.7); this.foam.lay(x, z, 0.5, 0.85, 2.3, { grow: 1.9 });
    } else if (e.type === 'hop') {
      // up the plank, or over the side and through the shallows
      v.sound('step', x, z, { gain: 0.8 });
      if (v.world.heightAt(x, z) < 0.02) v.spray(x, 0.05, z, 8, FOAM, { speed: 0.9, up: 1.5, size: 0.034, life: 0.6 });
      else v.dust(x, v.world.heightAt(x, z) + 0.06, z, 0.3);
    } else if (e.type === 'sink') {
      const len = HULLS[e.kind].len;
      v.sound('crash', x, z, { gain: 1.3, rate: 0.6 }); v.sound('creakFall', x, z, { gain: 1.5, rate: 0.55, delay: 0.35 }); v.sound('splash', x, z, { gain: 1.2, rate: 0.45, delay: 1.5 });
      for (let i = 0; i < 4; i++) {
        const q = (i - 1.5) * 0.24 * len, a = x + sn * q, b = z + cs * q;
        v.spray(a, 0.4, b, 16, CHIPS, { speed: 2.4, up: 3.4, size: 0.075, life: 1.8, chunk: i % 2 === 0, spread: 3 });
        v.billow(a, 0.5, b, rnd(-0.4, 0.4), 0.9, rnd(-0.4, 0.4), 1.2, i % 2 ? '#5f554b' : '#8f8472', 0.85, 1.8);
        this.fount(a, b, 0.8);
      }
      if (e.kind !== 'cog') { v.billow(x, 0.7, z, 0, 0.5, 0, 1.9, '#ffd98a', 1, 0.28); for (let i = 0; i < 5; i++) v.billow(x, 0.7, z, rnd(-1.2, 1.2), rnd(0.8, 1.6), rnd(-1.2, 1.2), 1.4, '#3b332d', 0.9, 2.2); v.sound('boulder', x, z, { gain: 1.3, rate: 0.5 }); }
      this.foam.ring(x, z, 0.8 * len, 0.6, 3.2);
      v.jolt(0.4, x, z);
    } else if (isShip(e.kind) && (e.type === 'hit' || e.type === 'block' || e.type === 'death')) {
      // (an arrow in her planking. A ball has had its own say already.)
      if (e.type !== 'death' && e.how !== 'ball') { v.sound('thunk', x, z, { gain: 0.7 }); v.spray(x, 0.55, z, 3, CHIPS, { speed: 1.2, up: 1.2, size: 0.03, life: 0.6 }); }
    } else return false;
    return true;
  }
  slipped(x, z) { this.v.sound('creakFall', x, z, { gain: 1.5, rate: 0.7 }); this.v.sound('crash', x, z, { gain: 0.5, rate: 0.7, delay: 0.2 }); this.v.sound('splash', x, z, { gain: 1.4, rate: 0.5, delay: 3.4 }); }

  // --------------------------------------------------------------- pointing ----

  // How near a point of the picture (px, py) comes to her hull or her masts: 1 is just near enough.
  near(u, camera, px, py, W, H) {
    const s = this.ships.get(u.id);
    if (!s || !s.known) return 9;
    _p.set(u.x, 0.35, u.z).project(camera);
    if (_p.z > 1 || Math.max(Math.abs(_p.x), Math.abs(_p.y)) > 1.8) return 9; // (behind us, or a long way out of the picture)
    const on = (x, y, z, out) => { out.set(x, y, z).applyQuaternion(s.group.quaternion).add(s.group.position).project(camera); return out.z < 1 ? out.set((out.x * 0.5 + 0.5) * W, (-out.y * 0.5 + 0.5) * H, 0) : out.set(-9999, -9999, 0); };
    const mid = on(0, 0.35, 0, new THREE.Vector3()).clone(), girth = Math.max(20, on(0, 0.35 + s.H.beam * 0.72, 0, _a).distanceTo(mid)), l = s.H.len * 0.46;
    const reach = (a, b, r) => { const dx = b.x - a.x, dy = b.y - a.y, f = clamp(((px - a.x) * dx + (py - a.y) * dy) / Math.max(1e-4, dx * dx + dy * dy)); return Math.hypot(px - a.x - dx * f, py - a.y - dy * f) / r; };
    return Math.min(reach(on(0, 0.35, -l, _a), on(0, 0.35, l, _b), girth), reach(mid, on(0, s.model.height * 0.86, 0, _b), girth * 0.62));
  }
  // The lines round ships: called anew each frame, and shown by `ringed`.
  ring(u, colour, grow = 0) {
    const n = this.rings.count, s = this.ships.get(u.id);
    if (n >= 40 || !s?.known || u.dead) return;
    _m.compose(_p.set(u.x, 0.03, u.z), _quat(u.dir), _s.set(s.H.beam * 0.72 + 0.3 + grow, 1, s.H.len * 0.55 + 0.3 + grow));
    this.rings.setMatrixAt(n, _m); this.rings.setColorAt(n, colour);
    this.rings.count = n + 1;
  }
  ringed() { this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true; }
  mast(u) { return this.ships.get(u.id)?.model.height ?? 2; }

  dispose() {
    for (const [id, s] of this.ships) this.strike(id, s);
    for (const [id, q] of this.piers) this.clearAway(id, q);
    this.foam.dispose();
    this.rings.material.dispose();
  }
}

const _turn = new THREE.Quaternion();
function _quat(a) { return _turn.setFromAxisAngle(UP, a); }
// The lowest and highest point of each stage of her building, over every part.
function spans(parts) {
  const list = BUILT.map(() => [Infinity, -Infinity]);
  for (const p of parts) {
    const pos = p.geometry.attributes.position, idx = p.geometry.index;
    for (let i = 0, k = 0; i < idx.count; i++) { while (i >= p.stageEnds[k]) k++; const y = pos.getY(idx.getX(i)); if (y < list[k][0]) list[k][0] = y; if (y > list[k][1]) list[k][1] = y; }
  }
  return list.map(([a, b]) => (a > b ? [0, 0] : [a, b]));
}
