import { J, TAIL } from '../dragon-pose.js';
import { lerp, smoothstep } from '../noise.js';
import { V, TAU, mix, tint, chain } from './sculpt.js';

// The rib cage, belly, neck and tail form one continuous skin. The plates
// and the bands of the harness follow the same cross sections and weights.
const spine = [
  [-4.77, -0.21, 0.002, 0.002], [-4.55, -0.29, 0.046, 0.041], [-4.07, -0.395, 0.085, 0.079],
  [-3.58, -0.462, 0.122, 0.104], [-3.14, -0.445, 0.16, 0.144], [-2.7, -0.384, 0.207, 0.185],
  [-2.26, -0.331, 0.267, 0.238], [-1.79, -0.247, 0.36, 0.342], [-1.32, -0.169, 0.435, 0.424],
  [-1.08, -0.092, 0.509, 0.521], [-0.78, -0.048, 0.548, 0.563], [-0.45, -0.026, 0.551, 0.607],
  [-0.14, -0.01, 0.586, 0.661], [0.2, 0.032, 0.643, 0.698], [0.48, 0.082, 0.628, 0.689],
  [0.74, 0.158, 0.541, 0.577], [0.98, 0.269, 0.437, 0.496], [1.23, 0.416, 0.358, 0.42],
  [1.46, 0.58, 0.302, 0.371], [1.7, 0.692, 0.289, 0.326], [1.93, 0.735, 0.312, 0.323],
  [2.14, 0.755, 0.348, 0.341], [2.33, 0.738, 0.314, 0.298],
];
const neck = [[0.59, J.neck, 0.32], [1.31, J.throat, 0.36], [2.01, J.skull, 0.32]];
const tail = TAIL.map((z, i) => [-z, J.tail + i, 0.254]);
export const skin = (q) => chain(J.chest, q.z < 0 ? tail : neck, Math.abs(q.z));
function ring(z) {
  const i = spine.findIndex((section) => section[0] >= z);
  if (i <= 0) return i ? spine.at(-1) : spine[0];
  const a = spine[i - 1], b = spine[i], k = (z - a[0]) / (b[0] - a[0]);
  return a.map((v, j) => lerp(v, b[j], k));
}
export function along(z, angle, offset = 0) {
  const [, y, width, height] = ring(z);
  return V(Math.cos(angle) * (width + offset), y + Math.sin(angle) * (height + offset), z);
}
export function band(g, z, width, lift, color) {
  g.grid(28, 4, (u, v) => along(z + width * (v - 0.5), TAU * u, lift + 0.011 * Math.sin(v * Math.PI)), color, skin, { wrap: true });
}
export function body(g, p, young) {
  g.material('enamel');
  const rings = [];
  for (const [z] of spine) {
    if (rings.length) rings.push(ring((z + rings.at(-1)[0]) / 2));
    rings.push(ring(z));
  }
  g.loft(skin, rings, (u, v, q) => {
    const h = Math.sin(u * TAU), line = Math.sin(q.z * 15 + h * 2);
    const c = mix(p.base, p.accent, 0.46 + 0.23 * line + h * 0.2);
    return mix(c, p.belly, smoothstep(0.59, 0.76, -h));
  }, 32);

  // Overlapping mail along the flanks. Ripples of colour break up the rows.
  for (let z = -4.29, i = 0; z < 2.08; i++) {
    const r = ring(z)[2], len = 0.108 + 0.35 * r;
    for (const side of [-1, 1]) {
      const rows = r < 0.13 ? 3 : young ? 4 : 6;
      for (let k = 0; k < rows; k++) {
        const a = -0.58 + k / (rows - 1) * 1.91;
        const angle = side === 1 ? a : Math.PI - a, at = z + (k % 2) * len * 0.31;
        const centre = along(at, angle, -r * 0.017);
        const delta = along(at - 0.06, angle).sub(centre);
        const n = V(Math.cos(angle), Math.sin(angle), 0);
        const glint = Math.sin(7.3 * z - a * 2.43) * 0.27 + Math.sin(k * 9.8 + i * 0.8) * 0.17;
        let c = mix(p.base, p.flash, 0.25 + glint + 0.25 * (a + 0.41));
        if (k === 0) c = mix(p.spark, p.accent, 0.44 + glint);
        g.plate(skin, centre, n, delta, r * 2.46 / (rows - 1), len, 0.023 + r * 0.083, c);
      }
    }
    z += len * 0.795;
  }
  for (let z = -3.93; z < 2.15;) {
    const width = ring(z)[2], len = 0.116 + 0.228 * width;
    const scale = z > 0.78 ? 1 : 0.84;
    g.grid(10, 4, (u, v) => {
      const theta = (u - 0.5) * 1.68, at = z + len * (v - 0.52) + 0.25 * Math.abs(theta) * len;
      const rise = 0.047 * (1 - v * v) * scale * (0.9 - Math.abs(theta) * 0.91);
      return along(at, 1.5 * Math.PI + theta, rise + 0.009);
    }, (u, v) => mix(p.belly, p.bellyEdge, v ** 3 * 0.84 + Math.abs(u - 0.5) * 0.61), skin);
    z += len * 0.88;
  }

  // A sail follows the spine but leaves a clear seat for the rider.
  for (const [start, end, step] of [[-4.12, -0.93, 0.235], [young ? -0.83 : 0.77, 2.15, 0.213]]) {
    for (let z = start; z < end; z += step) {
      const root = along(z, Math.PI * 0.5, -0.058), h = (z > 0 ? 0.47 : 0.41 - 0.071 * Math.abs(z)) * (young ? 0.71 : 1);
      const a = root.y, w = 0.053 + h * 0.102;
      g.grid(5, 6, (u, v) => {
        const at = z - u * step - v * h * 0.636;
        const y = lerp(along(z - u * step, Math.PI / 2, -0.082).y, a + h * (0.87 - 0.39 * Math.sin(u * Math.PI)), v);
        return V(0.017 * Math.sin(Math.PI * v), y, at);
      }, (u, v) => mix(p.blood, p.sail, v + 0.19), skin, { back: true });
      g.tube(skin, [[0, a, z, w, w * 1.57], [0, a + h * 0.42, z - h * 0.127, w * 0.716, w * 1.14],
        [0, a + h * 0.82, z - h * 0.41, w * 0.362, w * 0.67], [0, a + h, z - h * 0.848, 0.003]],
      (u, v) => mix(p.edge, p.spark, smoothstep(0.17, 0.81, v)), 8);
    }
  }
  // A forked rudder with a bright centre ridge.
  for (const side of [-1, 1]) {
    g.grid(7, 11, (u, v) => {
      const z = -3.71 - v * 1.024, a = ring(z);
      return V(side * u * (0.083 + Math.sin(Math.PI * v * 0.93) * 0.38), a[1] + u * (v * 0.21 - 0.048), z + u * 0.21 * Math.sin(v * TAU));
    }, (u, v) => mix(p.blood, u > 0.9 ? p.spark : p.sail, 0.17 + u * 0.87), skin, { back: true });
    g.tube(skin, [[0, -0.431, -3.76, 0.093], [side * 0.25, -0.427, -3.87, 0.081], [side * 0.479, -0.35, -4.2, 0.053],
      [side * 0.553, -0.28, -4.49, 0.002]], (u, v) => mix(p.edge, p.horn, v), 8);
  }
}

// Taper from the upper muscle into a narrow ankle and a broad grasping
// foot. A single, smooth outline passes over the elbow, tendons and wrist.
function curve(nodes) {
  const result = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i - 1] || nodes[i], b = nodes[i], c = nodes[i + 1], d = nodes[i + 2] || c;
    for (let k = 0; k < 3; k++) {
      const v = k / 3;
      result.push(b.map((n, j) => n + v * 0.5 * (c[j] - a[j] + v * (2 * a[j] - 5 * n + 4 * c[j] - d[j] + v * (3 * (n - c[j]) + d[j] - a[j])))));
    }
  }
  result.push(nodes.at(-1));
  return result;
}

export function legs(g, p, young) {
  for (const s of [-1, 1]) for (const hind of [false, true]) {
    const j = (s < 0 ? J.left : J.right) + (hind ? 5 : 4);
    const z = hind ? -0.814 : 0.595, x = (hind ? 0.651 : 0.552) * s;
    const r = hind ? 0.343 : 0.269;
    const path = curve([
      [x * 0.68, 0.202, z - 0.04, 0.162], [x * 0.846, 0.006, z, r * 0.929],
      [x * 0.903, -0.182, z + (hind ? 0.045 : -0.013), r],
      [x * 1.024, -0.371, z + (hind ? 0.083 : -0.115), r * 0.847],
      [x * 1.107, -0.576, z + (hind ? 0.017 : -0.252), r * 0.76],
      [x * 1.161, -0.719, z - (hind ? 0.237 : 0.173), r * 0.654],
      [x * 1.089, -0.862, z - (hind ? 0.481 : 0.053), 0.121],
      [x * 1.028, -0.999, z - (hind ? 0.631 : 0.022), 0.108],
      [x, -1.084, z - (hind ? 0.728 : 0.081), 0.151],
      [x, -1.098, z - (hind ? 0.806 : 0.154), 0.107],
      [x, -1.108, z - (hind ? 0.877 : 0.223), 0.017],
    ]);
    const joint = path[12], foot = path[24];
    g.material('enamel');
    g.tube(j, path, (u, v) => mix(p.base, p.accent, (0.5 + 0.25 * Math.cos(u * TAU + 0.76)) * (1.19 - 0.59 * v)), 14);
    // Flattened scales around the outside of each muscle and down the shin.
    for (let i = 4; i <= 17; i += 2) {
      const [cx, cy, cz, size] = path[i], width = size * 0.824;
      const d = V(...path[i + 1]).sub(V(...path[i - 1])).normalize();
      const b = d.clone().cross(V(s, 0, 0)).normalize(), a = b.clone().cross(d);
      for (const k of [-2, -1, 0, 1, 2]) {
        const theta = k * 0.673 + (i % 4 ? 0.123 : 0);
        const n = a.clone().multiplyScalar(Math.cos(theta)).addScaledVector(b, Math.sin(theta));
        g.plate(j, V(cx, cy, cz).addScaledVector(n, 0.943 * size), n, d, width, 0.175 + size * 0.157, 0.039,
          mix(p.base, p.flash, 0.19 + 0.17 * Math.sin(i * 1.68 + k) + 0.09 * Math.cos(theta)));
      }
    }
    g.tube(j, [[joint[0], -0.582, joint[2], 0.111], [x * 1.224, -0.52, joint[2] - 0.245, 0.077],
      [x * 1.319, -0.439, joint[2] - 0.436, 0.002]], (u, v) => mix(p.base, p.horn, v), 8);
    // Three spread digits and an opposing shorter talon curl towards one
    // another. Each claw grades from dark horn at the quick to a pale tip.
    for (const k of [-1, 0, 1, 2]) {
      const dx = k === 2 ? 0.029 * s : k * 0.118, h = k === 2 ? 1 : -1;
      const tip = foot[2] + (k ? 0.22 : 0.264) * h;
      g.tube(j, curve([[x + 0.42 * dx, -1.044, foot[2], 0.087], [x + dx, -1.096, foot[2] + 0.103 * h, 0.082],
        [x + dx * 1.33, -1.166, tip - 0.039 * h, 0.071], [x + dx * 1.401, -1.213, tip, 0.024]]),
      (u, v) => mix(p.accent, p.edge, v * 0.991), 8);
      const len = k === 2 ? 0.82 : 1;
      const digit = (a, b, r0) => [x + dx * (1.35 - a * 0.67), -1.162 - a * len, tip + b * h, r0];
      g.tube(j, [digit(0, -0.041, 0.061), digit(0.047, 0.013, 0.064), digit(0.108, 0.043, 0.048),
        digit(0.18, 0.031, 0.031), digit(0.234, -0.022, 0.016), digit(0.247, -0.103, 0.001)],
      (u, v) => mix(p.hornRoot, p.horn, smoothstep(0.03, 0.82, v)), 9);
    }
    if (!young) {
      const cuff = (i, r0) => [...path[i].slice(0, 3), r0];
      g.material('leather');
      g.tube(j, [cuff(18, 0.142), cuff(19, 0.151), cuff(20, 0.134), cuff(21, 0.127)], '#633421', 12);
      g.material('brass');
      g.tube(j, [cuff(18, 0.154), cuff(19, 0.157)], p.gold, 12);
      g.tube(j, [cuff(20, 0.146), cuff(21, 0.133)], p.gold, 12);
    }
  }
}
