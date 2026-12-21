import { jaws } from './maw.js';
import { J } from '../dragon-pose.js';
import { smoothstep } from '../noise.js';
import { V, mix, tint } from './sculpt.js';

const H = J.skull, L = J.jaw;
function hatchlingFace(g, p) {
  g.material('enamel');
  // A heavy, ridged brow tapers into a squared, slightly upturned snout.
  g.loft(H, [
    [1.907, 0.764, 0.141, 0.157], [2.03, 0.779, 0.335, 0.294], [2.201, 0.811, 0.431, 0.371],
    [2.381, 0.812, 0.456, 0.373], [2.555, 0.794, 0.417, 0.316],
    [2.706, 0.768, 0.337, 0.234], [2.87, 0.723, 0.29, 0.184], [3.05, 0.72, 0.308, 0.188],
    [3.214, 0.726, 0.337, 0.214], [3.337, 0.732, 0.31, 0.19], [3.425, 0.711, 0.22, 0.144],
    [3.466, 0.692, 0.012, 0.011],
  ], (u, v) => mix(p.base, p.accent, 0.27 + 0.44 * Math.sin(6.28 * u) + 0.16 * Math.cos(15 * v)), 24, 0.79);
  g.loft(L, [
    [2.068, 0.58, 0.172, 0.151], [2.315, 0.493, 0.366, 0.185], [2.58, 0.433, 0.369, 0.148],
    [2.804, 0.419, 0.282, 0.101], [3.151, 0.419, 0.276, 0.092], [3.322, 0.428, 0.237, 0.103],
    [3.428, 0.452, 0.155, 0.078], [3.45, 0.492, 0.004, 0.008],
  ], (u, v) => mix(p.belly, p.accent, smoothstep(-0.84, 0.1, Math.sin(6.28 * u))), 20, 0.78);

  // Mouth cavity, tongue and paired rows of interlocking teeth.
  g.oval(H, [0, 0.566, 2.891], [0.307, 0.082, 0.537], '#3b1020', null, 20, 12);
  g.oval(L, [0, 0.499, 2.871], [0.29, 0.061, 0.552], '#5f1523', null, 20, 12);
  g.oval(L, [0, 0.548, 2.774], [0.2, 0.079, 0.388], '#cc4037', [0.035, 0, 0], 18, 9);
  g.oval(H, [0, 0.525, 2.425], [0.257, 0.134, 0.13], '#c13b18');
  for (const s of [-1, 1]) {
    const A = (x, y, z, r, b) => [s * x, y, z, r, b];
    for (let i = 0; i < 9; i++) {
      const v = i / 8, z = 2.586 + v * 0.794, x = 0.244 + 0.077 * Math.exp(-v * 6) - 0.071 * v ** 8;
      const len = (i === 2 || i === 6 ? 0.187 : 0.094 + 0.012 * (i % 3)) * 0.7;
      const r = i === 2 || i === 6 ? 0.053 : 0.034;
      g.tube(H, [A(x, 0.609, z, r), A(x + 0.013, 0.53, z + 0.008, r * 0.91),
        A(x + 0.022, 0.561 - len, z - 0.043, 0.001)], p.ivory, 7);
      if (i === 8) continue;
      g.tube(L, [A(x - 0.013, 0.47, z + 0.055, 0.034), A(x - 0.022, 0.527, z + 0.057, 0.031),
        A(x - 0.033, 0.587 + (i === 5 ? 0.077 : 0), z + 0.034, 0.003)], p.ivory, 7);
    }
    // The eye sits inside a dark orbit, under a blade-shaped brow. A second,
    // tiny catchlight keeps a slit pupil readable even against a bright sky.
    const e = 1.39;
    const eye = (d, y = 0.843, z = 2.569) => [s * (0.37 + d * 0.787), y, z + d * 0.59];
    const turn = [0, -s * 0.632, -s * 0.051];
    g.oval(H, eye(0.024), [0.071, 0.132 * e, 0.199 * e], p.edge, turn, 14, 10);
    g.material('glow');
    g.oval(H, eye(0.064), [0.063, 0.087 * e, 0.128 * e], p.eye, turn, 18, 13);
    g.material('enamel');
    g.oval(H, eye(0.119, 0.847, 2.585), [0.022, 0.08 * e, 0.024 * e], '#170f1a', turn);
    g.oval(H, eye(0.143, 0.879, 2.557), [0.013, 0.019, 0.021], '#fff9cf', turn);
    g.tube(H, [A(0.251, 0.938, 2.811, 0.034), A(0.304, 0.971, 2.701, 0.079), A(0.396, 1.032, 2.508, 0.104),
      A(0.443, 1.067, 2.33, 0.135), A(0.532, 1.119, 2.101, 0.067), A(0.571, 1.201, 1.969, 0.001)],
    (u, v) => mix(p.accent, p.flash, v), 11);
    g.tube(H, [A(0.321, 0.719, 2.739, 0.034), A(0.422, 0.724, 2.525, 0.059),
      A(0.479, 0.821, 2.363, 0.083), A(0.587, 0.89, 2.058, 0.002)], p.accent, 10);
    for (let i = 0; i < 7; i++) {
      const z = 2.705 + i * 0.092, x = 0.307 - 0.039 * Math.sin(i * 0.81);
      for (let j = 0; j < 2; j++) {
        g.plate(H, [s * (x - 0.024 * j), 0.69 + 0.099 * j, z], [s, 0.18 + 0.47 * j, -0.05], [0, -0.27, -1],
          0.111, 0.136, 0.029, mix(p.base, p.accent, 0.56 + Math.cos(i * 0.75 + j) * 0.33));
      }
      g.oval(H, [s * (x + 0.009), 0.65, z + 0.019], [0.019, 0.018, 0.029], p.edge);
    }
    for (let k = 0; k < 6; k++) {
      const z = 2.517 + k * 0.149, r = k ? 0.26 : 0.326;
      g.plate(L, [s * r, 0.421, z], [s, -0.433, 0], [0, -0.19, -1], 0.111, 0.21, 0.035, p.belly);
    }
    // Nasal ridge and recessed nostrils with a coal-red glint inside.
    g.oval(H, [s * 0.194, 0.883, 3.216], [0.119, 0.081, 0.161], p.accent, [0.18, s * 0.15, -s * 0.35]);
    g.oval(H, [s * 0.207, 0.94, 3.25], [0.064, 0.038, 0.099], p.edge, [0.33, s * 0.15, -s * 0.39]);
    g.oval(H, [s * 0.215, 0.968, 3.252], [0.032, 0.012, 0.061], '#9a3117', [0.33, s * 0.15, -s * 0.39]);

  }
}

export function head(g, p, young) {
  if (young) hatchlingFace(g, p);
  else jaws(g, p);
  for (const s of [-1, 1]) {
    const A = (x, y, z, r, b) => [s * x, y, z, r, b];
    if (!young) glare(g, p, s);
    // The main horns sweep out, then curve up and back like a pair of sabres.
    // Incised growth rings grow farther apart towards the tips.
    const horn = (t, r) => A(0.254 + (0.644 * t - 0.175 * t * t) * (young ? 0.71 : 1),
      1.028 + (young ? 0.36 : 0.668) * t + 0.079 * Math.sin(t * Math.PI * 2.08),
      2.29 - (young ? 0.51 : 1.317) * t, r);
    const hornSize = (t) => (0.174 - 0.17 * t) * (young ? 0.69 : 1);
    const broken = !young && p.broken && s < 0, end = broken ? 0.73 : 1;
    const top = Array.from({ length: 31 }, (_, i) => horn(i * end / 30, hornSize(i * end / 30)));
    if (broken) top.push(horn(0.761, 0.007), horn(0.768, 0.002));
    g.tube(H, top, (u, v) => {
      const c = mix(p.hornRoot, p.horn, smoothstep(0.04, 0.78, v));
      return tint(c, 0.89 + 0.079 * Math.sin(u * 56) + 0.07 * Math.cos(97 * v + u * 5));
    }, 20);
    for (let k = 1; k < 9; k++) {
      const v = k * k * 0.0081 + 0.08, r = hornSize(v);
      g.tube(H, [horn(v - 0.016, r), horn(v, r + 0.008), horn(v + 0.012, r)], mix(p.hornRoot, p.horn, v * 1.07), 12);
    }
    for (let i = 0; i < 4; i++) {
      const y = 0.948 - i * 0.146, z = 2.223 + i * 0.034;
      g.tube(H, [A(0.286, y, z, 0.133), A(0.461, y, z - 0.122, 0.109),
        A(0.575, y + 0.092 - i * 0.054, z - 0.28, 0.064), A((young ? 0.643 : 0.843) - i * 0.042, y + 0.221 - i * 0.145, z - (young ? 0.44 : 0.697), 0.001)],
      (u, v) => mix(p.base, i === 1 ? p.horn : mix(p.accent, p.hornRoot, 0.25), v), 9);
      g.plate(H, V(s * 0.425, y - 0.034, z + 0.149), [s, 0.089, 0.21], [s * 0.12, -0.036, -1], 0.222, 0.49, 0.091,
        tint(p.accent, 0.97 + i * 0.14));
    }
    if (!young) {
      g.material('brass');
      for (const v of [0.159, 0.248]) g.tube(H, [horn(v, hornSize(v) + 0.016), horn(v + 0.046, hornSize(v) + 0.01)], p.gold, 15);
      g.material('enamel');
    }
  }
  g.plate(H, [0, 1.145, 2.336], [0, 1, 0.28], [0, 0.12, -1], 0.55, 0.56, 0.131, p.accent);
  g.plate(H, [0, 1.024, 2.646], [0, 1, 0.49], [0, 0.1, -1], 0.419, 0.552, 0.105, p.accent);
  g.tube(H, [[0, 0.804, 3.13, 0.143], [0, 0.957, 3.085, 0.095], [0, 1.057, 3.016, 0.061],
    [0, 1.167, 2.994, 0.002]], (u, v) => mix(p.hornRoot, p.horn, v), 9);
  for (const k of [-1, 0, 1]) {
    g.tube(L, [[0.117 * k, 0.327, 2.502, 0.073], [0.156 * k, 0.22, 2.441, 0.046],
      [0.182 * k, 0.027 + 0.074 * Math.abs(k), 2.287, 0.001]], p.horn, 7);
  }
}

// An inset, forward-facing eye. The socket, iris, pupil and lids all follow
// the same tilted surface. The lower edge is curved, the brow cuts straight
// down into the front corner of the eye.
function glare(g, p, s) {
  const at = (t, h, depth) => V(s * (0.402 - 0.104 * t + depth * 0.782),
    0.851 - 0.078 * t + h, 2.599 + 0.133 * t + depth * 0.62);
  const eye = (t, v, r) => at(t, (v - 0.54) * (1 - t ** 2) ** 0.71 * r, 0.047 - t * t * 0.024);
  const tube = (nodes, c, seg = 8) => g.tube(H, nodes.map(([x, y, z, r, b]) => [s * x, y, z, r, b]), c, seg);
  g.grid(16, 6, (u, v) => {
    const t = (u * 2 - 1) * 0.996, q = eye(t, v, 0.231);
    q.x -= s * 0.018; return q;
  }, '#140e1c', H, { back: true });
  g.material('glow');
  g.grid(22, 8, (u, v) => {
    const t = (u * 2 - 1) * 0.908;
    const q = eye(t, v, 0.137);
    q.x += s * (0.009 + 0.006 * Math.sin(Math.PI * v));
    return [q, mix('#f95008', p.eye, Math.sin(u * Math.PI) ** 0.77 * (0.44 + 0.67 * Math.sin(v * Math.PI)))];
  }, null, H, { back: true });
  g.material('enamel');
  const slit = [0.046, -s * 0.666, -s * 0.023];
  g.oval(H, at(0.097, 0.001, 0.076), [0.012, 0.073, 0.018], '#120d16', slit, 12, 9);
  g.oval(H, at(-0.154, 0.016, 0.073), [0.007, 0.009, 0.018], '#fff7cb', slit, 8);
  const lid = (h, width) => Array.from({ length: 17 }, (_, i) => {
    const t = (i - 8) / 8;
    return [...at(t, h * (1 - t * t) ** 0.7, 0.061 - 0.016 * t * t).toArray(), width * (1 - t * t * 0.53)];
  });
  g.tube(H, lid(-0.095, 0.027), p.base, 7);
  g.tube(H, lid(0.077, 0.037), p.edge, 9);
  // Knuckled supraorbital ridge. The outer two points form a forked spur
  // instead of a round eyebrow. The deeper plane below stays in shadow.
  tube([[0.178, 0.817, 3.018, 0.014], [0.241, 0.854, 2.832, 0.079], [0.313, 0.88, 2.742, 0.107, 0.061],
    [0.416, 0.99, 2.615, 0.129, 0.08], [0.516, 1.081, 2.426, 0.131, 0.092], [0.572, 1.129, 2.278, 0.092],
    [0.722, 1.24, 1.978, 0.002]], (u, v) => mix(p.base, p.accent, Math.min(1, 1.32 * v)), 8);
  for (let i = 0; i < 5; i++) {
    const v = i / 4;
    g.plate(H, [s * (0.271 + 0.298 * v), 0.918 + 0.263 * v, 2.817 - 0.525 * v], [s * 0.554, 0.893, 0.314],
      [s * 0.455, 0.61, -1], 0.118 + v * 0.091, 0.199, 0.026, mix(p.base, p.flash, 0.26 + 0.32 * v));
  }
  tube([[0.276, 0.692, 2.841, 0.041], [0.366, 0.703, 2.702, 0.047], [0.451, 0.718, 2.566, 0.069],
    [0.531, 0.801, 2.392, 0.107], [0.622, 0.841, 2.22, 0.081], [0.778, 0.97, 1.918, 0.002]], p.accent, 9);
  // An old sword cut through one brow and the cheek below it.
  if (s === (p.broken ? -1 : 1)) {
    for (const cut of [
      [[0.304, 1.15, 2.501], [0.379, 1.112, 2.534], [0.442, 1.069, 2.58], [0.497, 1.01, 2.634], [0.479, 0.959, 2.663]],
      [[0.45, 0.798, 2.641], [0.449, 0.755, 2.64], [0.471, 0.707, 2.637], [0.421, 0.652, 2.608], [0.417, 0.589, 2.597]],
    ]) {
      tube(cut.map((v, k) => [...v, k % 4 ? 0.018 : 0.001]), '#733b40', 7);
      tube(cut.map(([x, y, z], k) => [x + 0.008, y + 0.002, z + 0.014, k % 4 ? 0.009 : 0.001]), '#e49d7d', 6);
    }
  }
}
