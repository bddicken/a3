import { J } from '../dragon-pose.js';
import { V, mix, tint, chain, TAU } from './sculpt.js';
import { along, band, skin } from './body.js';

const R = J.rider, C = J.chest;
const boot = '#3d2023', hide = '#713628', warm = '#ac5326', steel = '#586a7c', dark = '#1c2636', light = '#b2c6d4';

function saddle(g, p) {
  g.material('leather');
  // Leather girth and breast collar. Their stitching follows the scales even
  // as the neck bends right down for an attack.
  for (const z of [-0.52, 0.4, 1.09]) {
    band(g, z, 0.157, 0.036, hide);
    for (const sign of [-1, 1]) band(g, z + sign * 0.059, 0.013, 0.052, p.gold);
    for (let k = 0; k < 18; k++) g.oval(skin, along(z, k * TAU / 18, 0.053), [0.031, 0.031, 0.031], p.gold, null, 7, 4);
  }
  g.material('fabric');
  g.grid(32, 16, (u, v) => {
    const lozenge = Math.abs(2 * v - 1);
    return along(-0.722 + v * 1.196, Math.PI / 2 + (u - 0.5) * (4.59 - 0.762 * lozenge), 0.073);
  }, (u, v) => Math.min(u, 1 - u, v, 1 - v) <= 0.036 ? p.gold : p.flag, skin);
  g.material('leather');
  g.oval(C, [0, 0.713, -0.091], [0.439, 0.144, 0.567], hide, null, 18, 9);
  g.oval(C, [0, 0.767, -0.149], [0.374, 0.121, 0.449], warm);
  g.oval(C, [0, 0.811, -0.486], [0.359, 0.231, 0.126], hide, [-0.32, 0, 0]);
  g.oval(C, [0, 0.819, 0.236], [0.243, 0.192, 0.146], boot);
  for (const s of [-1, 1]) {
    g.material('brass');
    for (const [x, y, z, r] of [[0.682, 0.037, -0.433, 0.125], [0.464, 0.292, 1.066, 0.113]]) {
      g.oval(skin, [s * x, y, z], [0.047, r, r], p.gold, null, 16, 9);
      g.oval(skin, [s * (x + 0.022), y, z], [0.047, r * 0.81, r * 0.81], p.flag, null, 16, 8);
      g.oval(skin, [s * (x + 0.044), y, z], [0.052, r * 0.46, r * 0.46], p.gold);
    }
    g.material('leather');
    const bridle = [];
    for (let i = 0; i <= 13; i++) {
      const t = i / 13;
      bridle.push([s * (0.15 + 0.482 * t + Math.sin(Math.PI * t) * 0.177),
        1.142 - t * 0.437 - Math.sin(Math.PI * t) * 0.22, 0.522 + 1.746 * t]);
    }
    const tie = (q) => q.z < 0.73 ? R : skin(q);
    g.cord(tie, bridle, 0.024, hide);
    g.cord(tie, bridle.map(([x, y, z]) => [x, y + 0.017, z]), 0.007, p.gold, 4);
    g.material('brass');
    const link = [];
    for (let i = 0; i <= 16; i++) link.push([s * 0.633, 0.68 + Math.cos(i * TAU / 16) * 0.083, 2.273 + Math.sin(i * TAU / 16) * 0.083]);
    g.cord(J.skull, link, 0.017, p.gold);
  }
}
function cape(g, p) {
  const bones = (q) => chain(R, [[-0.05, J.mantle, 0.15], [0.63, J.train, 0.31]], -q.z);
  const at = (u, v) => {
    const x = (u - 0.5) * (0.518 + v * 0.34);
    const z = 0.04 - 1.23 * v - v ** 6 * 0.213 * (Math.abs(u - 0.5) * 2 + Math.sin(u * 6.28) * 0.29);
    const y = 1.32 - 0.547 * v + 0.078 * Math.sin(v * 8) + 0.047 * Math.cos(u * 24 + v * 3) - x * x * 0.66;
    return V(x, y, z);
  };
  g.material('fabric');
  g.grid(24, 23, at, (u, v) => {
    const a = (u - 0.5) * 2, b = (v - 0.573) * 3.25;
    const cross = Math.abs(a * b) < 0.059 && Math.abs(a) + Math.abs(b) < 0.674;
    const edge = Math.min(u, 1 - u, 1 - v);
    return edge < 0.051 ? p.gold : cross ? p.trim : p.flag;
  }, bones, { back: true });
  for (const side of [0.042, 0.958]) g.cord(bones, Array.from({ length: 20 }, (_, i) => at(side, i / 19)), 0.011, p.gold);
}

export function rider(g, p) {
  saddle(g, p);
  cape(g, p);
  g.oval(C, [0, 0.878, -0.105], [0.276, 0.132, 0.172], dark);
  // Boots in brass stirrups, cuisses, padded sleeves and gauntlets.
  for (const s of [-1, 1]) {
    const A = (x, y, z, r) => [x * s, y, z, r];
    g.material('leather');
    g.tube(C, [A(0.108, 0.871, -0.067, 0.144), A(0.354, 0.834, -0.177, 0.154), A(0.546, 0.725, -0.081, 0.128),
      A(0.723, 0.496, -0.006, 0.118)], dark, 10);
    g.tube(C, [A(0.7, 0.56, -0.023, 0.143), A(0.732, 0.382, -0.093, 0.122), A(0.753, 0.143, -0.148, 0.094)], boot, 12);
    g.oval(C, [s * 0.756, 0.131, -0.095], [0.101, 0.09, 0.19], boot);
    g.tube(R, [A(0.182, 1.27, 0.077, 0.101), A(0.297, 1.097, 0.21, 0.092),
      A(0.227, 1.075, 0.349, 0.073), A(0.164, 1.141, 0.514, 0.068)], hide, 10);
    g.oval(R, [s * 0.163, 1.148, 0.522], [0.068, 0.079, 0.083], boot);
    g.material('iron');
    g.oval(C, [s * 0.706, 0.549, -0.001], [0.128, 0.142, 0.143], steel);
    g.oval(R, [s * 0.197, 1.264, 0.094], [0.133, 0.118, 0.169], steel);
    g.tube(R, [A(0.288, 1.088, 0.263, 0.107), A(0.219, 1.101, 0.391, 0.084), A(0.176, 1.134, 0.47, 0.073)], steel);
    g.material('brass');
    g.tube(C, [A(0.693, 0.551, -0.029, 0.15), A(0.707, 0.508, -0.043, 0.156)], p.gold, 12);
    g.cord(C, [A(0.665, 0.348, -0.161), A(0.664, 0.059, -0.056), A(0.865, 0.061, -0.055), A(0.865, 0.269, -0.067), A(0.776, 0.401, -0.127)], 0.016, p.gold, 8);
    g.oval(R, [s * 0.225, 1.282, 0.074], [0.137, 0.035, 0.162], p.gold, [0.11, 0, -s * 0.44]);
    g.oval(R, [s * 0.197, 1.297, 0.092], [0.126, 0.093, 0.162], p.flag);
    for (const t of [0, 0.174]) g.tube(R, [A(0.284 - t * 0.53, 1.087 + t * 0.22, 0.275 + t, 0.109 - t * 0.131),
      A(0.272 - t * 0.53, 1.092 + t * 0.22, 0.296 + t, 0.108 - t * 0.131)], p.gold, 12);
  }
  g.material('iron');
  g.oval(R, [0, 1.103, 0.074], [0.199, 0.293, 0.16], steel, [0.345, 0, 0], 16, 11);
  g.material('leather');
  g.oval(R, [0, 0.966, 0.029], [0.192, 0.065, 0.154], boot);
  g.material('brass');
  g.oval(R, [0, 0.977, 0.184], [0.059, 0.047, 0.025], p.gold);
  g.plate(R, [0, 1.168, 0.25], [0, -0.286, 1], [0, -1, 0], 0.224, 0.234, 0.033, p.gold);
  // A veteran rider. Keep his face visible under the morion even when
  // the camera is low enough to see the dragon's eye.
  captain(g, p);
  sword(g, p);
}
function captain(g, p) {
  g.material('fabric');
  g.oval(R, [0, 1.35, 0.145], [0.174, 0.089, 0.146], p.flag);
  const hair = p.broken ? '#44262a' : '#40221e', tan = p.broken ? '#bb7444' : '#98522e';
  g.material('skin');
  g.oval(R, [0, 1.536, 0.195], [0.177, 0.214, 0.187], tan, [0.113, 0, 0], 18, 14);
  g.tube(R, [[0, 1.596, 0.367, 0.026], [0, 1.529, 0.386, 0.034],
    [0, 1.492, 0.413, 0.046], [0, 1.482, 0.377, 0.037]], tint(tan, 1.16), 9);
  g.oval(R, [0, 1.393, 0.304], [0.126, 0.096, 0.095], hair);
  for (const s of [-1, 1]) {
    g.material('skin');
    g.oval(R, [0.166 * s, 1.494, 0.194], [0.038, 0.066, 0.039], tan);
    g.oval(R, [0.073 * s, 1.54, 0.361], [0.043, 0.023, 0.018], '#ffe9ce', [0, s * 0.36, 0]);
    g.oval(R, [0.064 * s, 1.543, 0.376], [0.018, 0.019, 0.009], '#210e0b');
    g.oval(R, [0.058 * s, 1.549, 0.383], [0.005, 0.006, 0.005], '#fff5d1');
    g.oval(R, [0.078 * s, 1.568, 0.365], [0.063, 0.017, 0.016], hair, [0, s * 0.46, s * 0.217]);
    g.oval(R, [0.125 * s, 1.445, 0.289], [0.047, 0.076, 0.057], hair, [0, s * 0.29, -s * 0.29]);
    g.tube(R, [[s * 0.005, 1.46, 0.407, 0.019], [s * 0.056, 1.449, 0.408, 0.036],
      [s * 0.108, 1.435, 0.389, 0.025], [s * 0.153, 1.448, 0.37, 0.012], [s * 0.164, 1.49, 0.357, 0.002]], hair, 9);
    g.material('leather');
    g.cord(R, [[s * 0.173, 1.615, 0.281], [s * 0.159, 1.47, 0.267], [s * 0.121, 1.392, 0.31]], 0.021, boot);
    g.material('brass');
    g.oval(R, [s * 0.184, 1.517, 0.236], [0.024, 0.05, 0.043], p.gold);
  }
  g.material('iron');
  g.oval(R, [0, 1.678, 0.181], [0.199, 0.169, 0.221], steel, null, 22, 12);
  const brim = (a, r, dy) => [0.253 * Math.cos(a) * r, 1.602 + dy + 0.046 * Math.sin(a) ** 4 * r,
    0.181 + 0.283 * Math.sin(a) * r];
  g.grid(30, 4, (u, v) => V(...brim(TAU * u, 0.689 + 0.311 * v, 0.017 * (1 - v))), p.flag, R, { wrap: true, back: true });
  g.material('brass');
  g.cord(R, Array.from({ length: 37 }, (_, i) => brim(TAU * i / 36, 1, 0.004)), 0.014, p.gold, 7);
  g.oval(R, [0, 1.672, 0.193], [0.018, 0.188, 0.234], p.gold, null, 16, 9);
  g.oval(R, [0, 1.675, 0.406], [0.046, 0.051, 0.022], p.gold);
  g.oval(R, [0, 1.68, 0.423], [0.029, 0.034, 0.013], p.flag);
  for (let k = 0; k < 16; k++) g.oval(R, brim(TAU * k / 16, 0.794, 0.047), [0.013, 0.015, 0.013], p.gold, null, 6, 4);
  g.oval(R, [0, 1.835, 0.114], [0.071, 0.083, 0.073], p.gold);
  g.material('fabric');
  for (const k of [-1, 1, 0]) {
    // Three swept, notched vanes. Each plume catches a slightly different wind.
    const feather = (u, v) => {
      const width = (0.093 + k * 0.021) * Math.sin(Math.PI * v) ** 0.63;
      const wave = 1 - (v > 0.39 ? 0.28 * Math.max(0, Math.cos(v * 87 + u * 2)) ** 3 : 0);
      const x = k * v * 0.227 + 0.079 * Math.sin(v * Math.PI) + (u - 0.5) * width * wave;
      const y = 1.879 + (0.329 + k * 0.044) * Math.sin(v * Math.PI * 1.21) + (u - 0.5) * width * 2.7 * wave;
      return V(x, y, 0.117 - (0.913 - Math.abs(k) * 0.237) * v ** 1.28 - Math.sin(u * Math.PI) * 0.036);
    };
    const bones = (q) => chain(R, [[0.189, J.mantle, 0.315]], -q.z);
    g.grid(6, 32, feather, (u, v) => mix(k === 0 ? p.flag : k > 0 ? p.plume : p.trim, p.trim, 0.16 * u + 0.071 * Math.cos(v * 33)), bones, { back: true });
    g.cord(bones, Array.from({ length: 18 }, (_, i) => feather(0.5, i / 17)), 0.009, k < 0 ? p.gold : p.trim, 5);
  }
}

// A sheathed cutlass with a loop guard hangs against the saddle blanket.
function sword(g, p) {
  const hilt = V(0.658, 0.701, 0.043), end = V(0.641, 0.291, -1.156);
  const at = (t, h = 0, dx = 0) => {
    const a = hilt.clone().lerp(end, t);
    a.x += dx + 0.048 * Math.sin(Math.PI * t);
    a.y += h - 0.09 * Math.sin(Math.PI * t);
    return a.toArray();
  };
  g.material('leather');
  g.tube(C, [0, 0.36, 0.68, 1].map((t) => [...at(t), 0.038, 0.062 - t * 0.02]), boot, 9);
  g.cord(C, [at(-0.27), at(0.017)], 0.031, hide, 9);
  g.material('brass');
  for (const t of [0, 0.154, 0.925]) g.tube(C, [[...at(t), 0.048, 0.069], [...at(t + 0.036), 0.047, 0.071]], p.gold, 10);
  g.cord(C, [at(0, 0.113), at(0, -0.102), at(-0.055, -0.149, 0.034), at(-0.224, -0.107, 0.049), at(-0.261, 0)], 0.021, p.gold);
  g.oval(C, at(-0.282), [0.051, 0.05, 0.057], p.gold);
}
