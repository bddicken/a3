import { J } from '../dragon-pose.js';
import { V, TAU, mix, tint, chain } from './sculpt.js';
import { along, skin } from './body.js';

// Hammered steel lames overlap the wing shoulders. Each lower plate passes
// under the one above it so the wing can fold without opening gaps.
const steel = '#334156', copper = '#a05c31', brass = '#d8a358', nick = '#b3b6af';
function trim(g, bone, edge, r, count = 20, color = brass) {
  g.cord(bone, Array.from({ length: count + 1 }, (_, i) => edge(i / count)), r, color);
}
function lame(g, bone, at, color, cols = 15) {
  g.material('iron');
  g.grid(cols, 8, (u, v) => at(u, v, 0), (u, v) => {
    const line = Math.sin(5 * Math.PI * u);
    const c = tint(color, 0.59 + 0.35 * Math.cos(3 * v) + 0.18 * line);
    return mix(c, nick, Math.sin(u * 41 + v * 12) > 0.947 ? 0.17 : 0);
  }, bone, { back: true });
  g.material('brass');
  trim(g, bone, (u) => at(u, 0.96, 0.002), 0.017);
  trim(g, bone, (u) => at(u, 0.854, 0.006), 0.006, 20, copper);
  for (const u of [0.094, 0.302, 0.5, 0.698, 0.906]) {
    const a = at(u, 0.748, 0.011);
    g.oval(bone, a, [0.023, 0.023, 0.023], u === 0.302 ? copper : brass, null, 7, 4);
  }
  // Small pale striations sit inside longer dark cuts.
  for (const [a, b, du, dv] of [[0.224, 0.67, 0.076, -0.46], [0.26, 0.69, 0.06, -0.298], [0.764, 0.28, 0.105, 0.341]]) {
    for (const k of [0, 1]) {
      const cut = [0, 0.26, 0.55, 1].map((t) => [...at(a + du * t + 0.003 * k, b + dv * t, 0.009).toArray(),
        t === 1 || !t ? 0.001 : k ? 0.003 : 0.007]);
      g.tube(bone, cut, k ? nick : '#2a1d25', 4);
    }
  }
}

export function armor(g, p) {
  for (const s of [-1, 1]) {
    const j = s < 0 ? J.left : J.right;
    const shoulder = (v) => chain(J.chest, [[0.53, j, 0.25], [1.51, j + 1, 0.42]], Math.abs(v.x));
    for (const k of [2, 1, 0]) {
      const at = (u, v, lift) => {
        const a = (u - 0.5) * 3.22 - 0.564, cusp = Math.cos(2 * Math.PI * u);
        const t = k * 0.178 + v * (0.263 - 0.042 * cusp);
        const r = 0.393 - 0.127 * v - k * 0.051 + 0.021 * Math.cos(6 * Math.PI * u) + lift;
        return V(s * (0.467 + t + 0.33 * r * Math.sin(a)), 0.358 + t * 0.133 + Math.cos(a) * r, 0.439 - t * 0.485 + r * Math.sin(a));
      };
      lame(g, shoulder, at, k === 1 ? p.flag : steel);
    }
    // High cheek guards and a brass rosette at the rein attachment.
    const guard = (u, v, h) => {
      const y = 0.807 - 0.419 * u + 0.151 * v, x = 0.459 + 0.097 * v + 0.079 * Math.sin(u * Math.PI);
      return V(s * (x + h), y, 2.491 - 0.463 * v - 0.079 * u + 0.076 * Math.cos(TAU * u));
    };
    lame(g, J.skull, guard, steel);
    g.material('brass');
    g.oval(J.skull, [s * 0.588, 0.653, 2.253], [0.048, 0.088, 0.091], brass);
    g.oval(J.skull, [s * 0.623, 0.653, 2.253], [0.028, 0.063, 0.061], p.flag);
    g.oval(J.skull, [s * 0.646, 0.653, 2.253], [0.017, 0.033, 0.03], p.gold);
    // Three grooved, gilded plates along the neck. Leave the gullet clear.
    for (const k of [0, 1, 2]) {
      const neck = (u, v, h) => {
        const a = (s > 0 ? 0 : Math.PI) + s * (1.22 * u - 0.419);
        const z = 1.373 + k * 0.187 - v * (0.228 + 0.067 * Math.sin(Math.PI * u));
        return along(z, a, 0.061 + v * 0.032 + h + 0.024 * Math.sin(Math.PI * u));
      };
      lame(g, skin, neck, k === 1 ? mix(steel, p.flag, 0.436) : steel, 11);
    }
  }
}
