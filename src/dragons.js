// Shared simulation. A clutch belongs to a farm until the rider takes off.
// After that a dragon is a one-creature squad with the ordinary army orders.
import { clamp, smoothstep } from './noise.js';
import { isShip, offHull } from './hulls.js';

export const CLUTCH = { cost: { coal: 2, pig: 2, leather: 1 }, hatch: 60, grow: 150 };
export const NEST = { x: 0.72, y: 0.84, z: 0.16 }; // local to the farm, in tiles
export const TAKEOFF = 1.8;
export const DRAGON = {
  name: 'Dragon Rider', flying: true, hp: 32, def: 2.3, speed: 4.2,
  ranged: { kind: 'fire', range: 8, airRange: 11, period: 5, power: 4, at: 0.19, stone: 68, wood: 72, splash: 1.65 },
};

// The age of the egg and then of the hatchling is measured in game seconds.
// The player can call off deliveries until the groom actually sets the egg.
export function nestStage(b) {
  if (!b.brood) return 'empty';
  if (!b.work) return 'supplies';
  return b.work < CLUTCH.hatch ? 'egg' : 'hatchling';
}

export function takeWing(w, b, u) {
  u.flyY = w.footY(b) + NEST.y + 0.94;
  u.liftedAt = w.time;
  u.takeoff = TAKEOFF;
  w.sfx('roar', b.cx, b.cz);
}

export function tendDragon(w, b, dt) {
  b.active = !!b.brood && b.staffed && w.live && !w.lost;
  if (!b.active || dt <= 0) return;
  if (!b.work) {
    const needs = Object.entries(CLUTCH.cost);
    if (needs.some(([r, n]) => b.inp[r] < n)) { b.active = false; return; }
    for (const [r, n] of needs) b.inp[r] -= n;
  }
  const age = b.work;
  b.work += dt;
  if (age < CLUTCH.hatch && b.work >= CLUTCH.hatch) {
    w.note('The egg has split! A hatchling is stretching its wings at the Dragon Farm.', b.cx, b.cz, 'good');
    w.sfx('hatch', b.cx, b.cz);
  }
  if (b.work < CLUTCH.hatch + CLUTCH.grow) return;
  const B = w.battle;
  const s = B.addSquad(0, 'dragon', 1, b.cx + NEST.x, b.cz + NEST.z, 0, 1);
  const u = s.units[0];
  takeWing(w, b, u);
  B.live.push(u);
  // Make room over the nest, even if the last rider is still on guard.
  const dx = (w.dragonsRaised || 0) % 2 ? -3 : 3;
  B.move(s, b.cx + dx, b.cz + (b.cz < B.bounds.z1 - 5 ? 4 : -4));
  w.dragonsRaised = (w.dragonsRaised || 0) + 1;
  b.work = 0; b.brood = false; b.active = false;
  w.note('A new dragon rider takes wing. Choose the rider to fly or attack.', u.x, u.z, 'good');
}

// Approximate the solid roof below each finial or swaying standard.
const ROOFS = {
  keep: 5.9, bastion: 5.4, walltower: 4.1, watchtower: 3.85, gate: 2.5,
  storehouse: 2.7, townhall: 2.8, barracks: 2.9, inn: 2.4, mill: 2.4, chapel: 2.5,
};

// Anticipate ridgelines and rooftops so the whole wingspan clears the ground.
// flyY is an absolute height, also used for picking and by incoming arrows.
export function flightHeight(w, u) {
  // The outer fingers pass almost six tiles from the shoulder. Sample the
  // whole swept disc so even a single-tile tower cannot fall between probes.
  // Bias it forward in flight and ease onto a rise before the next downbeat.
  const lead = (u.pace || 0) * 0.25;
  const cx = u.x + Math.sin(u.dir) * lead, cz = u.z + Math.cos(u.dir) * lead;
  let h = 0;
  for (let z = Math.floor(cz - 8); z <= cz + 8; z++) for (let x = Math.floor(cx - 8); x <= cx + 8; x++) {
    const d2 = (x + 0.5 - cx) ** 2 + (z + 0.5 - cz) ** 2;
    if (d2 > 64) continue;
    const b = w.buildingAt(x, z);
    let y;
    if (b) {
      const spire = b.def.nest && x < b.cx && z < b.cz + 0.5;
      const roof = spire ? 3.85 : ROOFS[b.type] ?? 1.9;
      y = w.footY(b) + roof * (b.state === 'site' ? b.progress : 1);
    } else y = w.heightAt(x + 0.5, z + 0.5);
    if (y > h) h = Math.max(h, y - Math.max(0, Math.sqrt(d2) - 5.35) * 1.65);
  }
  return h + 4.05 + Math.abs(u.bank || 0) * 1.12;
}

const delta = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const distance = (u, v) => Math.hypot(u.x - v.x, u.z - v.z);
const facing = (u, v) => Math.atan2(v.x - u.x, v.z - u.z);
const gone = (o) => !o || o.dead || o.state === 'gone';

// Leave the basket clear. Reserve a place for everyone flying home, including
// those still en route. If the ring is full, form another above and between
// its riders. This keeps the farm's healing radius the same for every flock.
export function roostDragon(B, s) {
  let farm = null, nearest = Infinity;
  for (const b of B.w.buildings) {
    if (!b.def.nest || b.state !== 'done' || (b.team || 0) !== s.team) continue;
    const d = Math.hypot(s.cx - b.cx, s.cz - b.cz);
    if (d < nearest) { farm = b; nearest = d; }
  }
  if (!farm) return false;
  const occupied = [];
  for (const o of B.squads) {
    const u = o.units[0];
    if (o !== s && o.team === s.team && u?.flyY != null) occupied.push(o.dest || u.perch || u);
  }
  for (let tier = 0; tier <= occupied.length; tier++) {
    let best = null;
    for (let i = 0; i < 7; i++) {
      const dir = (i * 2 + tier % 2) * Math.PI / 7;
      const p = B.clampPoint(farm.cx + 6 * Math.sin(dir), farm.cz + 6 * Math.cos(dir));
      if (occupied.some((o) => (o.tier || 0) === tier && distance(o, p) < 5.1)) continue;
      if (!best || distance(s, p) < distance(s, best)) best = { ...p, dir };
    }
    if (!best) continue;
    B.move(s, best.x, best.z, best.dir);
    Object.assign(s.dest, { farm, tier });
    return true;
  }
  return false;
}

// Aim at the centre of a roof or a soldier's chest. The breath travels to
// the same point on both clients. It is not a ground explosion in air duels.
export function fireAim(w, o) {
  if (o.squad) return { x: o.x, y: o.flyY ?? (isShip(o.kind) ? 0.8 : w.heightAt(o.x, o.z) + 0.52), z: o.z };
  const h = o.def.shoot?.h ?? (o.def.tower ? 2.3 : o.def.wall ? 1.2 : 1.55);
  return { x: o.cx, y: w.footY(o) + h * (o.state === 'site' ? o.progress : 1), z: o.cz };
}

function scorch(B, u, fire) {
  const victim = fire.target, R = DRAGON.ranged;
  if (!victim.squad) {
    const stone = !victim.def.wood && (victim.def.ring || victim.def.keep);
    B.w.hit(victim, stone ? R.stone : R.wood);
  }
  for (const o of B.live) {
    if (o.dead || o.team === u.team || (o.flyY != null) !== (victim.flyY != null)) continue;
    const ship = isShip(o.kind), d = ship ? offHull(o, fire.x, fire.z) : distance(o, fire);
    if (d > R.splash) continue;
    const damage = ship ? 5 : o.flyY != null ? R.power : d < 1.03 ? 2 : 1; // (pitch, tar and canvas)
    B.wound(o, u, 0, 'fire', damage);
  }
}

// Attack a specific squad member until it falls. When holding station the
// rider covers nearby friends, giving priority to the other side's dragons.
function quarry(B, s, u) {
  if (s.order === 'move') return null;
  if (s.order === 'raze') {
    if (!gone(s.prey)) return s.prey;
    B.halt(s);
  }
  const onOrder = s.target?.units.length;
  if (s.target && !onOrder) B.halt(s);
  if (onOrder && u.foe?.squad === s.target && !u.foe.dead) return u.foe;
  let best = null, score = Infinity;
  for (const o of onOrder ? s.target.units : B.live) {
    if (o.team === u.team || o.dead) continue;
    const d = distance(u, o);
    if (!onOrder && d > (o.flyY != null ? DRAGON.ranged.airRange : DRAGON.ranged.range)) continue;
    const value = d - (o.flyY != null ? 5 : 0) - (u.foe === o ? 1 : 0);
    if (value < score) { score = value; best = o; }
  }
  return best;
}

// A raid flies across the water to the village. Intercepting riders or archers
// can draw it off. A posted rider uses the normal camp alarm and leash.
export function raidDragon(B, s) {
  const threat = B.nearestSquad(s, 11, (o) => o.kind === 'dragon' ? -5 : 0);
  if (threat) { B.attack(s, threat); return; }
  if (s.order === 'raze' && !gone(s.prey)) return;
  let target = null, score = Infinity;
  for (const b of B.w.buildings) {
    if ((b.team || 0) === s.team || b.def.wall) continue;
    const d = Math.hypot(b.cx - s.raid.x, b.cz - s.raid.z) + (b.def.tower ? -3 : 0);
    if (d < score) { target = b; score = d; }
  }
  if (target) B.raze(s, target);
}

export function flyDragon(B, u, dt) {
  const s = u.squad, R = DRAGON.ranged;
  const idle = B.over || B.w.lost;
  if (s.dest?.farm?.state === 'gone' && !roostDragon(B, s)) B.halt(s);
  const target = idle ? null : quarry(B, s, u);
  if (u.perch && (target || s.order !== 'hold' || gone(u.perch.farm))) u.perch = null;
  const point = target ? fireAim(B.w, target) : idle ? null : s.dest || u.perch;
  const duel = target?.flyY != null;
  const range = duel ? R.airRange : R.range;
  u.foe = target?.squad ? target : null;
  u.cool = Math.max(0, (u.cool || 0) - dt);
  u.takeoff = Math.max(0, (u.takeoff || 0) - dt);
  let bank = 0, speed = 0, orbit = 0;
  if (point) {
    const d = distance(u, point);
    // A wingmate passing through the mark on its way elsewhere has not
    // claimed it. Only settle early for riders sharing our destination.
    const arrived = !target && (d < (point.farm ? 0.35 : 0.1) || (!point.farm && d < 5 && B.live.some((o) => o !== u && o.team === u.team &&
      o.flyY != null && !o.dead && (!o.squad.dest || distance(o.squad.dest, point) < 0.25) &&
      distance(o, point) < d && distance(o, u) <= 5.1)));
    const turn = delta((arrived ? point.dir : facing(u, point)) - u.dir);
    const rate = 2.1 * dt;
    u.dir += clamp(turn, -rate, rate);
    // Flare to brake before the mark. Back-wing if someone passes underneath.
    // Two full necks reach seven tiles between them. Duel further out so
    // there is room for both jaws, even in a head-on pass.
    const near = duel ? 9.4 : 4.5, far = duel ? 10.2 : 6.5;
    const gap = target ? (d > far + 0.05 ? d - far : d < near - 0.05 ? d - near : 0) : d;
    const limit = DRAGON.speed * (s.order === 'charge' ? 1.25 : 1);
    speed = clamp(gap * 2.4, -1.7, limit) * Math.max(0, Math.cos(turn)) * (1 - smoothstep(0.25, TAKEOFF, u.takeoff));
    bank = clamp(turn * 0.75, -0.56, 0.56) * clamp((u.pace + 2) / 4, 0, 1);
    if (duel && !u.takeoff) {
      // Keep the head trained on the opponent while both circle the fight.
      orbit = (1 - smoothstep(far, range + 1, d)) * Math.max(0, Math.cos(turn));
      bank -= orbit * 0.22;
    }
    if (arrived) {
      speed = 0;
      if (s.dest && Math.abs(turn) <= rate) {
        if (point.farm && !gone(point.farm)) u.perch = point;
        B.halt(s);
      }
    }
    if (target && !u.fire && !u.cool && d <= range && Math.abs(turn) < 0.24 && !u.takeoff) {
      u.fire = { ...point, target, age: 0 };
      u.cool = R.period;
    }
  }
  u.bank += (bank - u.bank) * Math.min(1, dt * 5);
  // Reverse the arc between salvos so holding riders don't drift away from
  // the ground they guard, or swing the camera through full turns.
  const side = orbit * 1.21 * Math.sin(B.time * Math.PI / R.period);
  const sn = Math.sin(u.dir), cs = Math.cos(u.dir);
  const p = B.clampPoint(u.x + (sn * speed + cs * side) * dt, u.z + (cs * speed - sn * side) * dt);
  u.pace = speed;
  u.x = s.x = s.cx = p.x; u.z = s.z = s.cz = p.z;
  s.dir = u.dir;
  const rise = orbit * (0.98 + 0.92 * Math.sin(B.time * 0.64 + u.team * Math.PI));
  // The upper ring clears even a rider hovering over a nearby tower.
  const perchY = point?.tier ? B.w.footY(point.farm) + 7.8 + point.tier * 5.3 : 0;
  const want = Math.max(perchY, flightHeight(B.w, u)) + Math.max(0, speed) * 0.2 + rise;
  const lift = smoothstep(0, 0.43, TAKEOFF - u.takeoff);
  u.flyY += (want - u.flyY) * lift * Math.min(1, dt * (want > u.flyY ? 2.4 : 1.3));

  const fire = u.fire;
  if (fire) {
    if (idle || s.order === 'move' || (!fire.hit && (target !== fire.target || gone(target) || distance(u, point) > range + 1))) u.fire = null;
    else {
      const age = fire.age;
      fire.age += dt;
      if (!gone(fire.target)) {
        Object.assign(fire, fireAim(B.w, fire.target));
        if (fire.target.flyY != null) {
          // Strike the breastplate, below and in front of the rider.
          fire.x += 0.83 * Math.sin(fire.target.dir);
          fire.z += 0.83 * Math.cos(fire.target.dir);
          fire.y -= 0.29;
        }
      }
      if (age < 0.48 && fire.age >= 0.48) B.fx.push({ type: 'breath', x: u.x, z: u.z });
      if (!fire.hit && fire.age >= R.period * R.at) { fire.hit = true; scorch(B, u, fire); }
      if (fire.age >= 2.2) u.fire = null;
    }
  }
  u.atk = u.fire ? u.fire.age / R.period : 0;
  u.anim = u.fire ? 'fight' : Math.abs(speed) > 0.1 ? 'fly' : 'idle';
}
