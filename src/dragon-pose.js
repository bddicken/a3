// The farm, the army and the turntable all use this skeleton. A joint maps a
// point in the sculpt's rest space into its current position. This lets the
// browser and the native mesh compiler share the very same skin and sockets.
import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from './noise.js';
import { CLUTCH, TAKEOFF, nestStage } from './dragons.js';

export const J = {
  chest: 0, neck: 1, throat: 2, skull: 3, jaw: 4, rider: 5, mantle: 6, train: 7,
  tail: 8, // eight links
  left: 16, right: 22, // shoulder, elbow, wrist, outermost fingers, foreleg, haunch
  count: 28,
};
export const MOUTH = [0, 0.248, 3.58];
export const TAIL = [-0.87, -1.32, -1.79, -2.26, -2.7, -3.14, -3.58, -3.99];
export const WING = [[0.46, 0.26, 0.44], [1.48, 0.52, -0.06], [2.48, 0.76, 1.51], [3.89, 0.52, 1.55]];

export function makePose(n = J.count) {
  return Array.from({ length: n }, () => ({ position: new Vector3(), quaternion: new Quaternion() }));
}
const neutral = new Quaternion();
const pivot = new Vector3(), moved = new Vector3(), angles = new Euler();
function turn(bone, parent, x, y, z, pitch, yaw, roll, folded, amount = 0) {
  const p = bone.position, q = bone.quaternion;
  pivot.set(x, y, z);
  p.copy(pivot);
  if (parent) p.applyQuaternion(parent.quaternion).add(parent.position);
  q.setFromEuler(angles.set(pitch, yaw, roll, 'YXZ'));
  if (parent) q.premultiply(parent.quaternion);
  if (folded) q.slerp(folded, amount);
  p.sub(moved.copy(pivot).applyQuaternion(q));
}
export function socket(pose, joint, point, out = new Vector3()) {
  const b = pose[joint];
  return out.fromArray(point).applyQuaternion(b.quaternion).add(b.position);
}

// The red hatchery shows the actual countdown to its next raid.
export function broodAt(w, b) {
  let stage = nestStage(b), age = b.work;
  if (b.team && w.script?.flight != null && !w.won) {
    age = Math.max(0, CLUTCH.hatch + CLUTCH.grow - (w.script.flight - w.clock));
    stage = age < CLUTCH.hatch ? 'egg' : 'hatchling';
  }
  const growth = stage === 'hatchling' ? (age - CLUTCH.hatch) / CLUTCH.grow : age / CLUTCH.hatch;
  return { stage, growth: clamp(growth, 0, 1) };
}

export const chickScale = (growth) => 0.203 + 0.28 * Math.sqrt(growth) + 0.143 * smoothstep(0.91, 1, growth);
export const flightScale = (u) => lerp(1, chickScale(1), smoothstep(0, TAKEOFF, u.takeoff || 0));
export function flightY(u, floor) {
  if (!u.deadT) return u.flyY;
  const t = u.deadT;
  return lerp(u.flyY, Math.max(-0.3, floor) + 0.58, Math.min(1, t * t / 1.65)) - 2.5 * smoothstep(1.45, 2.6, t);
}

const wingBeat = (t, young) => (young ? 9.3 : 4.26) * t + 0.18 * Math.sin(1.39 * t);
const flap = (t, flight) => 1 - flight * smoothstep(-0.35, 0.58, Math.sin(t * 1.04)) * 0.88;
// A newly saddled dragon always gathers its wings high before leaping,
// regardless of when the farm finished or which squad number it received.
const phaseTime = (u, time) => u.liftedAt == null ? time + (u.id || 0) * 1.917 : time - u.liftedAt + 0.356;

// The sound follows the shoulder just as it starts its power stroke.
export function downstroke(u, time, dt) {
  const t = phaseTime(u, time);
  const cycle = (v) => Math.floor((wingBeat(v, false) - 1.86) / (Math.PI * 2));
  return cycle(t) > cycle(t - dt) ? flap(t, clamp((u.pace || 0) / 4.2, 0, 1)) : 0;
}

// The downstroke leads at the shoulder. On the return stroke the long fingers
// trail the wrist and the elbow draws in. The outer vanes keep moving after
// the rider eases into a glide. All time here is simulation time.
export function poseDragon(p, u, time, young = false) {
  const t = phaseTime(u, time);
  const flight = clamp((u.pace || 0) / 4.2, 0, 1), bank = u.bank || 0;
  const f = u.fire, age = f?.age || 0, hurt = u.hurt || 0;
  const launch = TAKEOFF - (u.takeoff || 0);
  const roar = smoothstep(0, 0.26, launch) * (1 - smoothstep(0.74, 1.56, launch));
  const strike = smoothstep(0, 0.55, age) * (1 - smoothstep(1.56, 2.2, age));
  const gape = smoothstep(0.06, 0.5, age) * (1 - smoothstep(1.36, 1.84, age)) + 0.86 * roar;
  const call = Math.pow(Math.max(0, Math.sin(t * 0.79)), 14) * (1 - strike);
  const fall = smoothstep(0, 1.3, u.deadT || 0);
  const stretch = young ? Math.pow(Math.max(0, Math.sin(t * 1.15)), 3) : 0;
  const flapping = young ? stretch : flap(t, flight);
  const beat = wingBeat(t, young);
  const wave = (lag) => Math.sin(beat - lag - 0.17 * Math.cos(beat - lag));
  const rise = young ? 0.022 * Math.sin(t * 4) : -flapping * 0.14 * wave(0.41) + 0.054 * Math.sin(t * 1.85);
  const pitch = (young ? -0.15 : -0.102 + 0.128 * flight) + 0.046 * wave(0.8) * flapping + 0.18 * strike + 0.48 * fall - 0.19 * roar;
  turn(p[0], null, 0, 0, 0, pitch, 0, -bank + 0.026 * Math.sin(1.47 * t) + 1.24 * fall);
  p[0].position.y += rise - 0.13 * hurt;

  // Lead the stream with the skull, lower the neck and brace the back. A
  // target on a parapet needs much less pitch than a soldier below the snout.
  let down = 0, aim = 0;
  if (f) {
    const dx = f.x - u.x, dz = f.z - u.z;
    down = clamp(Math.atan2(u.flyY + 0.55 - f.y, Math.max(0.3, Math.hypot(dx, dz) - 0.94)), -0.85, 1.32);
    const offset = Math.atan2(dx, dz) - u.dir;
    aim = clamp(Math.atan2(Math.sin(offset), Math.cos(offset)), -0.66, 0.66);
  }
  const glance = (young ? 0.54 : 0.19 - flight * 0.15) * Math.sin(t * 1.31) + 0.12 * Math.sin(t * 0.43) + bank * 0.42;
  const look = lerp(glance, aim, strike);
  const bow = lerp((young ? -0.41 : 0.065) + 0.09 * Math.sin(1.65 * t) - 0.21 * call, down - pitch, strike);
  turn(p[J.neck], p[0], 0, 0.15, 0.59, bow * 0.32, look * 0.23, 0);
  turn(p[J.throat], p[J.neck], 0, 0.49, 1.31, bow * 0.41, look * 0.43, 0);
  turn(p[J.skull], p[J.throat], 0, 0.72, 2.01, bow * 0.27 + (young ? 0.51 : 0.114) - 0.21 * gape,
    look * 0.34, bank * 0.54 + Math.sin(t * 2.1) * (young ? 0.19 : 0.043));
  turn(p[J.jaw], p[J.skull], 0, 0.58, 2.24, 0.015 + 0.465 * gape + (young ? 0.34 : 0.15) * call, 0, 0);

  turn(p[J.rider], p[0], 0, 0.75, -0.07, 0.18 * flight - 0.13 * strike + 0.23 * roar - 0.055 * wave(0.9), look * 0.36, bank * 0.36);
  turn(p[J.mantle], p[J.rider], 0, 1.24, 0.01, 0.33 * flight + 0.128 * Math.sin(t * 5.6), 0.14 * Math.sin(t * 3.7), bank * 0.5);
  turn(p[J.train], p[J.mantle], 0, 1.04, -0.63, 0.17 * Math.sin(t * 5.6 - 1.14), 0.18 * Math.sin(t * 3.7 - 1.42), 0);
  for (let i = 0; i < TAIL.length; i++) {
    const k = J.tail + i;
    turn(p[k], i ? p[k - 1] : p[0], 0, -0.148 - 0.04 * i, TAIL[i],
      (young ? 0.047 : -0.012 + flight * 0.019) + 0.063 * Math.sin(beat - i * 0.56 - 1.2),
      (young ? 0.36 : -bank * 0.24) + 0.148 * Math.sin(t * 2.49 - i * 0.55), 0);
  }
  for (const sign of [-1, 1]) {
    const i = sign < 0 ? J.left : J.right;
    const fold = 0.72 * fall;
    const a = 0.13 + flapping * 0.678 * wave(0) + fold * 0.68 - 0.104 * bank * sign;
    const b = 0.14 + flapping * 0.667 * wave(0.46) + fold * 0.95;
    const c = -0.096 + flapping * 0.804 * wave(0.89) - fold * 0.77;
    const d = -0.18 + flapping * 0.907 * wave(1.32) - fold * 1.13;
    const wing = (j, x, y, z) => {
      // A young animal wraps the fan back along its flanks, leading with
      // the knuckles, and unfolds it periodically to practise a few strokes.
      if (young) {
        const [rx, ry, rz] = [[0, 0.52, 0.115], [-0.44, -0.433, 0.19],
          [-0.684, 1.186, -0.16], [-0.453, 1.418, -0.182]][j];
        neutral.setFromEuler(angles.set(rx, ry * sign, rz * sign, 'YXZ')).premultiply(p[0].quaternion);
      }
      turn(p[i + j], j ? p[i + j - 1] : p[0],
        WING[j][0] * sign, WING[j][1], WING[j][2], x, y * sign, z * sign,
        young && neutral, 1 - 0.68 * stretch);
    };
    wing(0, 0.103 * flapping * Math.cos(beat), 0.16 * flight + 0.32 * fold, a);
    wing(1, -0.095 * wave(1.3), -0.09 * wave(0.4) - 0.59 * fold, b - a);
    wing(2, 0.102 * flapping * wave(1.75), 0.112 * wave(0) + 1.44 * fold, c - b);
    wing(3, 0.038 * flapping * wave(2.1), 0.078 * wave(0.5), d - c);
    const tuck = young ? -0.45 : 0.16 * flight + 0.052 * wave(1.2) - fall;
    turn(p[i + 4], p[0], 0.4 * sign, -0.07, 0.53, tuck, 0.038 * sign, 0.076 * sign);
    turn(p[i + 5], p[0], 0.4 * sign, -0.08, -0.8, tuck * 0.81, 0, 0.081 * sign);
  }
  return p;
}

// Two jagged halves, cut from the very same latitude on the shell.
export function poseEgg(p, progress, time, open = 0) {
  const shake = smoothstep(0.62, 1, progress) * (0.54 + 0.46 * Math.sin(3.2 * time));
  turn(p[0], null, 0, 0, 0, shake * 0.103 * Math.cos(17 * time), 0, 0.14 * shake * Math.sin(19 * time));
  turn(p[1], p[0], 0, 0.57, -0.41, -1.52 * open, 0, 0.15 * open);
  p[1].position.y += 0.045 * shake + 0.24 * Math.sin(Math.PI * open);
  return p;
}
