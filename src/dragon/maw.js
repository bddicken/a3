// Angular upper and lower jaw lines in profile. Lip height is independent
// of the bridge so the fangs show in a snarl even when the jaw is at rest.
import { J } from '../dragon-pose.js';
import { lerp } from '../noise.js';
import { V, mix, tint } from './sculpt.js';

const H = J.skull, L = J.jaw;
// z, crest, lip, width
const maxilla = [
  [1.88, 0.97, 0.55, 0.156], [2.035, 1.117, 0.467, 0.391], [2.24, 1.216, 0.424, 0.475],
  [2.404, 1.208, 0.452, 0.483], [2.519, 1.108, 0.521, 0.428], [2.65, 1.009, 0.588, 0.372],
  [2.762, 0.956, 0.592, 0.333], [2.895, 0.901, 0.576, 0.306], [3.03, 0.86, 0.542, 0.295],
  [3.159, 0.843, 0.51, 0.279], [3.252, 0.894, 0.516, 0.294], [3.383, 0.876, 0.495, 0.287],
  [3.52, 0.827, 0.438, 0.236], [3.614, 0.704, 0.391, 0.126], [3.683, 0.522, 0.381, 0.043], [3.693, 0.392, 0.38, 0.003],
];
const mandible = [
  [1.99, 0.35, 0.59, 0.096], [2.233, 0.269, 0.604, 0.349], [2.453, 0.255, 0.533, 0.385],
  [2.606, 0.278, 0.456, 0.318], [2.779, 0.242, 0.433, 0.294], [2.937, 0.211, 0.399, 0.266],
  [3.151, 0.203, 0.387, 0.259], [3.337, 0.219, 0.399, 0.238], [3.492, 0.252, 0.394, 0.171],
  [3.577, 0.324, 0.371, 0.071], [3.606, 0.351, 0.364, 0.003],
];
const profile = (table, z) => {
  const i = table.findIndex((r) => r[0] >= z);
  const a = table[Math.max(0, i - 1)], b = table[Math.max(1, i)], t = (z - a[0]) / (b[0] - a[0]);
  return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
};
const edge = [[0, 1], [0.36, 0.944], [0.65, 0.838], [0.885, 0.63], [0.983, 0.494], [1, 0.278],
  [0.97, 0.081], [0.936, 0], [0.871, -0.025], [0.68, 0.056], [0, 0.113]];
function bone(g, p, upper) {
  const table = upper ? maxilla : mandible, j = upper ? H : L;
  g.grid((edge.length - 1) * 2, table.length - 1, (u, v, i, k) => {
    const [z, crown, lip, w] = table[k];
    const a = i < edge.length ? i : 20 - i, [x, h] = edge[a];
    const point = V((i < edge.length ? 1 : -1) * x * w, lerp(lip, crown, h), z);
    let c = a > 7 ? '#361526' : upper ? mix(p.base, p.accent, 0.41 + 0.251 * Math.sin(29 * z + a)) : mix(p.belly, p.bellyEdge, h * 0.57);
    if (a === 7) c = p.edge;
    if (a < 3 && upper) c = mix(p.accent, p.base, 0.63);
    if (!upper && a > 3 && a < 7) c = mix(p.accent, p.base, 0.41);
    return [point, c];
  }, null, j, { wrap: true, flip: upper });
}

function tooth(g, s, z, length, r, upper, chipped) {
  const [, y, w] = profile(upper ? maxilla : mandible, z);
  const sign = upper ? -1 : 1;
  const x = s * (w * (upper ? 0.878 : 0.734) + (length > 0.18 ? 0.029 : 0));
  const at = (v, b) => [x + s * (0.091 * v * length + 0.023 * Math.sin(v * 2.53)),
    y + (v * length) * sign, z - v * v * length * 0.31, r * b, r * b * 1.25];
  const nodes = [at(-0.19, 0.92), at(0.08, 1), at(0.41, 0.744), at(0.64, 0.5)];
  if (chipped) nodes.push(at(0.69, 0.39), at(0.71, 0.001));
  else nodes.push(at(0.845, 0.21), at(1, 0.001));
  g.tube(upper ? H : L, nodes, (u, v) => mix('#84402b', '#fff0c1', Math.min(1, v * 1.8) * (0.85 + 0.14 * Math.cos(u * 19))), 9);
}

export function jaws(g, p) {
  g.material('enamel');
  bone(g, p, true);
  bone(g, p, false);
  g.loft(L, [[2.256, 0.507, 0.198, 0.107], [2.601, 0.449, 0.255, 0.066], [2.893, 0.412, 0.167, 0.062],
    [3.167, 0.383, 0.132, 0.046], [3.378, 0.383, 0.015, 0.004]], '#932626');
  g.oval(H, [0, 0.54, 2.419], [0.284, 0.178, 0.172], '#5d1523');
  for (const s of [-1, 1]) {
    for (const [z, h, r] of [[2.563, 0.108, 0.04], [2.653, 0.151, 0.034], [2.754, 0.207, 0.052],
      [2.856, 0.1, 0.034], [2.931, 0.133, 0.029], [3.034, 0.249, 0.061], [3.154, 0.141, 0.038],
      [3.247, 0.089, 0.028], [3.346, 0.211, 0.053], [3.462, 0.134, 0.037], [3.552, 0.099, 0.034]]) {
      tooth(g, s, z, h, r, true, s === 1 ? z === 2.754 : z === 3.346);
    }
    for (const [z, h] of [[2.613, 0.095], [2.711, 0.135], [2.814, 0.088], [2.891, 0.124],
      [2.967, 0.09], [3.098, 0.123], [3.201, 0.211], [3.285, 0.092], [3.407, 0.142], [3.513, 0.091]]) {
      tooth(g, s, z, h, h > 0.18 ? 0.045 : 0.028, false, false);
    }
    const lip = (table) => table.slice(2, -1).map(([z, top, h, r]) => [s * r * 0.944, h, z, 0.018]);
    g.tube(H, lip(maxilla), p.edge, 6);
    g.tube(L, lip(mandible), '#301c28', 6);

    // Scutes on the muzzle run with the jaw line. Small pits between them
    // vary from flank to flank, with chalky old cuts in the dark hide.
    for (let k = 0; k < 11; k++) {
      const z = 2.628 + 0.084 * k, [top, bottom, w] = profile(maxilla, z);
      const clip = mix(p.base, p.accent, 0.63 + Math.sin(k * 1.7) * 0.19);
      for (let i = 0; i < 3; i++) {
        const h = 0.18 + 0.165 * i;
        g.plate(H, [s * w * (i === 2 ? 0.971 : 0.999), lerp(bottom, top, h), z + 0.024 * (i % 2)],
          [s, 0.33 * i, 0.065], [0, 0.08, -1], (top - bottom) * 0.211, 0.136, 0.019, tint(clip, 0.86 + i * 0.08));
      }
      g.oval(H, [s * 0.984 * w, bottom + 0.036, z], [0.012, 0.013, k % 3 ? 0.014 : 0.021], p.edge, null, 7, 4);
      const [low, high, width] = profile(mandible, z);
      g.plate(L, [s * width * 0.967, (high + low) / 2, z], [s, -0.4, 0], [0, -0.155, -1], 0.107, 0.115, 0.022, p.bellyEdge);
    }
    // Keel and elongated nares with a recessed, ember-lit inner slit.
    const point = (x, y, z, r, b) => [s * x, y, z, r, b];
    g.tube(H, [point(0.128, 0.807, 3.084, 0.024), point(0.159, 0.872, 3.239, 0.081),
      point(0.184, 0.828, 3.387, 0.099), point(0.154, 0.774, 3.492, 0.061), point(0.093, 0.677, 3.609, 0.01)],
    mix(p.edge, p.accent, 0.57), 9);
    const turn = [0.466, -s * 0.19, -s * 0.687];
    g.oval(H, [s * 0.232, 0.872, 3.363], [0.041, 0.019, 0.138], '#180f1a', turn, 12, 8);
    g.oval(H, [s * 0.239, 0.883, 3.383], [0.013, 0.011, 0.063], '#ac4123', turn);
    if (s < 0) for (const k of [0, 1]) {
      const groove = [];
      for (let i = 0; i < 9; i++) {
        const t = i / 8, z = 2.946 + 0.187 * t + 0.075 * k, [a, b, w] = profile(maxilla, z);
        groove.push([s * (w * (0.76 + Math.min(1, t * 2) * 0.237) + 0.014), lerp(a, b, 0.22 + t * 0.766), z, 0.002 + Math.sin(Math.PI * t) * 0.014]);
      }
      g.tube(H, groove, '#da8a71', 5);
    }
  }
}
