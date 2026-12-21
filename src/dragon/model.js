// The two broods have different scale, membrane, bone and heraldic colours.
// Kept in mesh data so both game clients, portraits and the gallery agree.
import { Sculpt, V, TAU, mix, tint } from './sculpt.js';
import { J } from '../dragon-pose.js';
import { body, legs } from './body.js';
import { head } from './head.js';
import { wings } from './wings.js';
import { armor } from './armor.js';
import { rider } from './rider.js';

const ocean = {
  base: '#103559', accent: '#147986', flash: '#34c1b7', edge: '#122439',
  belly: '#f6d685', bellyEdge: '#a96732', spark: '#ffc660', hornRoot: '#733927', horn: '#ffe4a3',
  blood: '#a62e24', sail: '#ef6a24', sun: '#ffcd60', eye: '#ffbd24',
  gold: '#f6bc47', ivory: '#ffeec8', flag: '#144ca9', trim: '#fff0c5', plume: '#e7341b',
};
const coal = {
  broken: true,
  base: '#381734', accent: '#87223a', flash: '#d74541', edge: '#22182e',
  belly: '#ffaf4f', bellyEdge: '#984028', spark: '#ff9c35', hornRoot: '#331f32', horn: '#ffc785',
  blood: '#651733', sail: '#cb2323', sun: '#ff7730', eye: '#ffed73',
  gold: '#ffb044', ivory: '#ffebae', flag: '#c01424', trim: '#ffde8d', plume: '#321d43',
};

export function dragonModel(team = 0, young = false, lods = false) {
  const g = new Sculpt(lods), p = team ? coal : ocean;
  body(g, p, young);
  legs(g, p, young);
  wings(g, p, young);
  head(g, p, young);
  if (!young) { armor(g, p); rider(g, p); }
  const parts = g.finish();
  // Shorter snout, broad forehead and larger eyes relative to the body.
  if (young) for (const { geometry } of parts) {
    const { position: v, skinIndex: j, normal } = geometry.attributes;
    const n = V(0, 0, 0);
    for (let i = 0; i < v.count; i++) {
      if (j.getX(i) !== J.skull && j.getX(i) !== J.jaw) continue;
      v.setXYZ(i, v.getX(i) * 1.23, 0.66 + (v.getY(i) - 0.66) * 1.26, 2.25 + (v.getZ(i) - 2.25) * 0.86);
      n.set(normal.getX(i) / 1.23, normal.getY(i) / 1.26, normal.getZ(i) / 0.86).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
    geometry.computeBoundingSphere();
  }
  return { parts, bones: J.count };
}

export function eggModel(team = 0, lods = false) {
  const g = new Sculpt(lods), p = team ? coal : ocean;
  const lat = (a) => 0.486 + Math.sin(a * 9) * 0.052 + Math.sin(a * 19) * 0.043 + Math.cos(a * 4) * 0.026;
  const at = (a, v, r = 0) => {
    const radius = (0.431 - (v - 0.5) * 0.118) * Math.sin(v * Math.PI) + r;
    return V(Math.cos(a) * radius, 0.565 - 0.573 * Math.cos(v * Math.PI), Math.sin(a) * radius);
  };
  g.material('enamel');
  for (const part of [0, 1]) {
    const height = (a, v) => part ? lat(a) * (1 - v) + v : v * lat(a);
    const inside = (a, h) => {
      const v = at(a, h).multiplyScalar(0.92);
      v.y += 0.565 * 0.08;
      return v;
    };
    g.grid(80, 21, (u, v) => {
      const a = u * TAU, h = height(a, v);
      const mottle = 0.46 + Math.sin(a * 8 - h * 11) * 0.24 + Math.cos(a * 14 + h * 39) * 0.167;
      return [at(a, h), mix(p.base, p.accent, mottle)];
    }, null, part, { wrap: true, flip: true });
    // A chalky lining and a broken rim are exposed as the shell opens.
    g.grid(80, 16, (u, v) => {
      const a = u * TAU, h = height(a, v);
      return [inside(a, h), mix(p.ivory, p.spark, 0.78 * Math.abs(h - 0.5) + 0.09 * Math.cos(13 * a))];
    }, null, part, { wrap: true });
    g.grid(80, 1, (u, v) => {
      const a = u * TAU;
      return v ? inside(a, lat(a)) : at(a, lat(a));
    }, p.ivory, part, { wrap: true, flip: !part });
    g.material('glow');
    g.cord(part, Array.from({ length: 81 }, (_, i) => at(i * TAU / 80, lat(i * TAU / 80), 0.001)), 0.011, p.spark);
    g.material('enamel');
  }
  for (let j = 1; j <= 8; j++) for (let i = 0; i < 15; i++) {
    const a = TAU * (i + 0.5 * (j % 2)) / 15, h = j * 0.098 + 0.054;
    if (Math.abs(h - lat(a)) < 0.081) continue;
    const n = V(Math.cos(a), (h - 0.5) * 2, Math.sin(a));
    const color = Math.sin(i * 7 + j * 3) > 0.63 ? p.gold : tint(p.flash, 0.52 + 0.34 * Math.sin(i + j * 7));
    g.plate(h < lat(a) ? 0 : 1, at(a, h, 0.003), n, [0, 1, 0], 0.144 * Math.sin(h * Math.PI), 0.179, 0.019, color);
  }
  return { parts: g.finish(), bones: 2 };
}
