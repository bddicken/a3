import { J, WING } from '../dragon-pose.js';
import { smoothstep } from '../noise.js';
import { V, mix, tint, chain } from './sculpt.js';

// The wrist carries a thumb hook and a fan of five fingers. There is no
// rigid wing plane. Each web is slung between the two bones that bound it.
const fingers = [
  [[3.54, 0.9, 1.97], [4.9, 0.47, 1.42], [5.88, -0.11, 0.41]],
  [[3.58, 0.68, 1.32], [4.55, 0.39, 0.04], [5.16, -0.28, -1.07]],
  [[3.22, 0.65, 0.72], [3.77, 0.12, -0.93], [4.13, -0.4, -2.09]],
  [[2.85, 0.49, 0.24], [2.83, 0.19, -1.17], [2.74, -0.39, -2.72]],
  [[2.44, 0.5, 0.17], [2.04, 0.14, -1.31], [1.43, -0.27, -2.28]],
  [[1.74, 0.61, 0.49], [1.12, 0.29, -0.54], [0.34, -0.02, -1.22]],
];
const finger = (k, v, s) => {
  const [a, b, c] = fingers[k], w = 1 - v;
  const at = (i) => w ** 3 * WING[2][i] + 3 * w * v * (w * a[i] + v * b[i]) + v ** 3 * c[i];
  return V(s * at(0), at(1), at(2));
};
const spot = (u, v, a, b) => Math.hypot((u - a) / 0.22, (v - b) / 0.095);
function painted(p, k, u, v) {
  const rim = Math.sin(Math.PI * u), grain = Math.sin(v * 12 + 5 * u + k * 1.75);
  const scallop = v + 0.03 * rim + 0.015 * grain;
  const belly = 0.32 + 0.58 * rim + grain * 0.064 + 0.063 * Math.sin(u * 21 + v * 4);
  let c = mix(p.blood, p.sail, Math.min(0.24 + 1.9 * v, 1) * belly);
  c = mix(c, p.sun, (0.68 + 0.14 * grain) * rim * smoothstep(0.12, 0.51, v) * (1 - smoothstep(0.48, 0.77, v)));
  c = mix(c, p.blood, smoothstep(0.71, 0.99, scallop) * 0.77);
  // A pair of nested bands follows the trailing edge. Gold flecks either
  // side of the cross-vein give the wings a recognisable heraldic pattern.
  c = mix(c, p.edge, smoothstep(0.85, 0.913, scallop) * 0.88);
  c = mix(c, p.sun, (1 - smoothstep(0.006, 0.041, Math.abs(scallop - 0.833))) * rim);
  c = mix(c, p.edge, (1 - smoothstep(0.016, 0.052, Math.min(u, 1 - u))) * 0.58);
  const eye = spot(u, v, 0.46 + 0.07 * Math.sin(k * 2.3), 0.72 - 0.028 * k);
  if (k === 0 || k === 3) {
    c = mix(c, p.blood, 1 - smoothstep(0.91, 1.19, eye));
    c = mix(c, p.sun, 1 - smoothstep(0.71, 0.87, eye));
    c = mix(c, p.edge, 1 - smoothstep(0.33, 0.62, eye));
  } else c = mix(c, p.sun, 0.83 * (1 - smoothstep(0.25, 0.63, eye)));
  return c;
}

export function wings(g, p, young) {
  for (const s of [-1, 1]) {
    const j = s < 0 ? J.left : J.right;
    const stops = [[0.53, j, 0.25], [1.51, j + 1, 0.42], [2.46, j + 2, 0.47], [3.89, j + 3, 0.81]];
    const skin = (pt) => chain(J.chest, stops, Math.abs(pt.x));
    const web = (k, u, v) => {
      const a = finger(k, v, s), b = finger(k + 1, v, s);
      // The trailing edge loses area between fingers. Camber rises toward
      // the loaded wrist, then falls away to a fine, rippling outer margin.
      const arc = Math.sin(u * Math.PI), pull = arc ** 0.73 * v ** 3;
      const q = a.lerp(b, u);
      if (!young) {
        // A few old tears, different on each wing. The ragged cut and the
        // dark seam share the curve so no loose threads float off the web.
        const n = (k * 3 + s + (p.broken ? 7 : 1)) % 11;
        const cut = (x, w) => Math.max(0, 1 - Math.abs(u - x) / w);
        const damage = (cut((4 + n) / 24, 0.048) * (n % 4 ? 0.034 : 0.138) +
          cut((16 + (n % 6)) / 24, 0.057) * (n % 2 ? 0.082 : 0.029) +
          cut((13 - (n % 3)) / 24, 0.046) * 0.024) * (p.broken ? 1.15 : 1);
        q.lerp(V(s * WING[2][0], WING[2][1], WING[2][2]), damage * v ** 11);
      }
      q.x -= s * (q.x * s - WING[2][0]) * pull * 0.118;
      q.z += (WING[2][2] - q.z) * pull * (k === 0 ? 0.27 : 0.138);
      q.y += arc * Math.sin(v * Math.PI * 0.94) * (0.137 + 0.031 * Math.sin(u * 20 + v * 6));
      return q;
    };
    for (let k = 0; k < fingers.length - 1; k++) {
      g.material('membrane');
      // Start inside the knuckle, just clear of the point where all five
      // fingers coincide. Each patch then has a well-defined normal.
      g.grid(young ? 12 : 24, young ? 14 : 34, (u, v) => [web(k, u, 0.006 + 0.994 * v), painted(p, k, u, v)], null, skin, { back: true, flip: s === 1 });
      g.material('leather');
      for (const side of [false, true]) {
        const edge = [];
        for (let i = 0; i <= 24; i++) edge.push(web(k, i / 24, side ? 1 : 0.965));
        g.cord(skin, edge, side ? 0.023 : 0.009, side ? p.edge : p.spark, 5);
      }
      if (young) continue;
      for (let i = 0; i < 7; i++) {
        const vein = [], side = i % 2, start = 0.097 + i * 0.105;
        for (let h = 0; h <= 8; h++) {
          const t = h / 8, v = start + t * (0.93 - start) * 0.55;
          const u = side + (side ? -1 : 1) * (0.52 + 0.18 * Math.sin(i)) * t ** 0.82;
          const q = web(k, u, v);
          vein.push([q.x, q.y + 0.004, q.z, 0.011 * (1 - t) + 0.0005]);
        }
        g.tube(skin, vein, mix(p.blood, p.sail, 0.46), 4);
      }
    }
    // The inner gusset fills the crook between the upper arm and the flank.
    g.material('membrane');
    g.grid(9, 18, (u, v) => {
      const q = web(4, 1, 0.55 + v * 0.45);
      q.lerp(V(s * (0.5 - v * 0.18), 0.201 - v * 0.21, 0.44 - v * 1.66), u);
      q.y += Math.sin(u * Math.PI) * 0.14 * (1 - v);
      return q;
    }, (u, v) => mix(p.blood, p.sail, v * 0.62), skin, { back: true });
    g.material('enamel');
    for (let k = 0; k < 5; k++) {
      const bone = [], ridge = [], width = k ? 0.103 : 0.164;
      for (let i = 0; i <= 20; i++) {
        const v = i / 20, q = finger(k, v, s), r = (1 - v) ** 1.46 * width + (k ? 0.025 : 0.041);
        bone.push([q.x, q.y, q.z, r, r * 0.89]);
        ridge.push([q.x, q.y + r * 0.79, q.z, r * 0.33, r * 0.3]);
      }
      g.tube(skin, bone, (u, v) => mix(p.edge, p.base, 0.59 * (1 - v)), k ? 7 : 10);
      g.tube(skin, ridge, k ? p.accent : p.flash, 5);
      const tip = finger(k, 1, s), spur = tip.clone().sub(finger(k, 0.9, s)).normalize();
      const claw = (t, r) => [...tip.clone().addScaledVector(spur, t).toArray(), r];
      g.tube(skin, [claw(-0.047, 0.029), claw(0, k ? 0.038 : 0.056), claw(k ? 0.113 : 0.243, 0.001)], p.horn, 7);
    }
    const A = (x, y, z, r, h) => [s * x, y, z, r, h];
    const leading = [A(0.29, 0.24, 0.33, 0.27), A(0.59, 0.334, 0.415, 0.302), A(0.89, 0.395, 0.29, 0.237),
      A(1.31, 0.482, 0, 0.175), A(1.48, 0.52, -0.06, 0.179), A(1.638, 0.576, 0.14, 0.179),
      A(1.88, 0.635, 0.63, 0.158), A(2.29, 0.73, 1.321, 0.124), A(2.48, 0.76, 1.51, 0.155), A(2.74, 0.75, 1.568, 0.097)];
    g.tube(skin, leading, (u, v) => mix(p.base, p.accent, 0.46 + 0.25 * Math.cos(6.28 * u + v)), 14);
    for (const [x, y, z, r] of [leading[1], leading[4], leading[8]]) {
      g.oval(skin, [x, y, z], [r * 1.07, r, r * 1.102], p.accent);
    }
    for (let k = 0; k < 6; k++) {
      const v = k / 6, r = 0.292 - 0.127 * v;
      const x = s * (0.63 + v * 0.88), y = 0.362 + v * 0.16, z = 0.434 - v * 0.516;
      for (const a of [-0.022, 0.69, 1.37, 2.07]) {
        const n = V(s * 0.464, Math.sin(a), Math.cos(a) * 0.88).normalize();
        g.plate(skin, V(x, y, z).addScaledVector(n, r * 0.96), n, [s, 0.15, -0.627],
          r * 0.942, 0.299, 0.06, mix(p.base, p.flash, 0.42 + 0.24 * Math.cos(a + k)));
      }
    }
    for (let k = 0; k < 9; k++) {
      const v = k / 9, r = 0.175 - v * 0.043;
      const x = s * (1.54 + v * 0.97), y = 0.552 + v * 0.219, z = 0.012 + v * 1.53;
      g.plate(skin, [x - s * r * 0.58, y + r * 0.66, z + r * 0.34], [-s * 0.52, 0.755, 0.33], [s * 0.5, 0, 1], 0.254, 0.346, 0.078,
        mix(p.base, p.flash, 0.376 + 0.21 * Math.sin(2.81 * k)));
    }
    // A long ivory thumb and a recurved elbow spur.
    g.tube(skin, [A(2.38, 0.77, 1.44, 0.117), A(2.459, 0.83, 1.598, 0.122), A(2.509, 0.945, 1.814, 0.073),
      A(2.461, 1.017, 1.995, 0.039), A(2.367, 1.03, 2.099, 0.001)], (u, v) => mix(p.hornRoot, p.horn, v * 1.6), 10);
    g.tube(skin, [A(1.413, 0.5, -0.01, 0.123), A(1.6, 0.669, -0.18, 0.098), A(1.83, 0.859, -0.397, 0.001)], p.horn, 8);
    if (!young) {
      g.material('brass');
      for (const v of [0.085, 0.67]) {
        const q = (b) => A(1.661 + b * 0.718, 0.581 + b * 0.173, 0.19 + b * 1.211, 0.198 - b * 0.053);
        g.material('leather');
        g.tube(skin, [q(v), q(v + 0.124)], '#693f31', 14);
        g.material('brass');
        const rim = (t) => { const a = q(t); a[3] += 0.012; return a; };
        g.tube(skin, [rim(v), rim(v + 0.024)], '#c68b42', 14);
        g.tube(skin, [rim(v + 0.108), rim(v + 0.139)], '#e0ae5d', 14);
        for (let k = 0; k < 9; k++) {
          const [x, y, z, r] = q(v + 0.063), a = k * Math.PI * 2 / 9;
          g.oval(skin, [x + s * r * Math.cos(a) * 0.86, y + r * Math.sin(a), z - r * Math.cos(a) * 0.52],
            [0.017, 0.017, 0.017], p.gold, null, 6, 4);
        }
      }
    }
  }
}
