// Indexed, vertex-painted surfaces. Every vertex carries its own blend of
// joints. Even the thin membrane and its raised veins bend together.
import { BufferGeometry, Color, Float32BufferAttribute, Quaternion, Uint16BufferAttribute, Vector3, Euler } from 'three';
import { clamp, smoothstep } from '../noise.js';

export const TAU = Math.PI * 2;
export const V = (x, y, z) => new Vector3(x, y, z);
const vec = (v) => Array.isArray(v) ? new Vector3(...v) : v;
const palette = new Map();
const C = (value) => {
  if (value.isColor) return value;
  if (!palette.has(value)) palette.set(value, new Color(value));
  return palette.get(value);
};
export const tint = (c, k) => C(c).clone().multiplyScalar(k);
export const mix = (a, b, t) => C(a).clone().lerp(C(b), clamp(t, 0, 1));
export const between = (a, b, t) => t <= 0 ? a : t >= 1 ? b : [a, 1 - t, b, t];

// Along a chain, use a smooth transition on either side of each joint.
// 'stops' are [position along the surface, new joint, half-width of blend].
export function chain(start, stops, x) {
  let joint = start;
  for (const [at, next, span] of stops) {
    if (x < at + span) return between(joint, next, smoothstep(at - span, at + span, x));
    joint = next;
  }
  return joint;
}

export class Sculpt {
  constructor(lods = false) { this.pieces = new Map(); this.lods = lods; }
  material(key) {
    let g = this.pieces.get(key);
    if (!g) {
      g = { p: [], uv: [], c: [], j: [], w: [], i: [], far: this.lods ? [] : null, plates: [] };
      this.pieces.set(key, g);
    }
    this.g = g;
    return this;
  }
  vertex(point, color, weights, u = 0, v = 0) {
    const g = this.g, c = C(color);
    const index = g.p.length / 3;
    g.p.push(point.x, point.y, point.z);
    g.uv.push(u, v);
    g.c.push(c.r, c.g, c.b);
    const j = typeof weights === 'function' ? weights(point, u, v) : weights;
    if (typeof j === 'number') {
      g.j.push(j, 0, 0, 0);
      g.w.push(1, 0, 0, 0);
    } else {
      g.j.push(j[0], j[2], j[4] ?? 0, j[6] ?? 0);
      g.w.push(j[1], j[3], j[5] ?? 0, j[7] ?? 0);
    }
    return index;
  }
  // grid() calls point(u,v,i,j) at each node. It can return a painted point
  // as [Vector3, colour, weights] instead of a plain Vector3.
  grid(cols, rows, point, color, weights, { wrap = false, flip = false, back = false } = {}) {
    const n = cols + (wrap ? 0 : 1), g = this.g;
    for (let side = 0; side <= +back; side++) {
      const first = g.p.length / 3;
      for (let j = 0; j <= rows; j++) for (let i = 0; i < n; i++) {
        const u = i / cols, v = j / rows;
        const value = point(u, v, i, j), p = value.isVector3 ? value : value[0];
        const c = value[1] ?? (typeof color === 'function' ? color(u, v, p) : color);
        this.vertex(p, side ? tint(c, 0.87) : c, value[2] ?? weights, u, v);
      }
      // Keep the same painted vertices and joint weights at a distance.
      // A second index buffer skips alternate rings and cross-sections.
      const index = (out, dx, dy) => {
        for (let j = 0; j < rows; j += dy) for (let i = 0; i < cols; i += dx) {
          const a = first + j * n + i, b = first + j * n + Math.min(i + dx, cols) % n;
          const next = n * Math.min(rows - j, dy), c = b + next, d = a + next;
          if (flip !== !!side) out.push(a, d, b, d, c, b);
          else out.push(a, b, d, d, b, c);
        }
      };
      index(g.i, 1, 1);
      if (g.far) index(g.far, cols >= 6 ? 2 : 1, rows >= 5 ? 2 : 1);
    }
  }
  // A sequence of cross-sections in the +z direction, [z,y,half width,
  // half height,x]. Optional power < 1 produces a strongly squared muzzle.
  loft(bone, rings, color, seg = 16, power = 1) {
    const round = (x) => Math.sign(x) * Math.pow(Math.abs(x), power);
    this.grid(seg, rings.length - 1, (u, v, i, j) => {
      const [z, y, r, h, x = 0] = rings[j], a = u * TAU;
      return V(x + r * round(Math.cos(a)), y + h * round(Math.sin(a)), z);
    }, color, bone, { wrap: true });
  }
  oval(bone, at, size, color, turn = null, seg = 10, rings = 6) {
    const q = turn && new Quaternion().setFromEuler(new Euler(...turn));
    const centre = vec(at);
    this.grid(seg, rings, (u, v) => {
      const a = u * TAU, b = (v - 0.5) * Math.PI, r = Math.cos(b);
      const p = V(size[0] * r * Math.cos(a), size[1] * r * Math.sin(a), size[2] * Math.sin(b));
      if (q) p.applyQuaternion(q);
      return p.add(centre);
    }, color, bone, { wrap: true });
  }
  // Cross sections perpendicular to a curved centre line. Each node has
  // [x,y,z,radius,optional second radius]. Transport the axes around bends.
  tube(bone, nodes, color, seg = 8) {
    const points = nodes.map(([x, y, z]) => V(x, y, z));
    let axis = V(1, 0, 0);
    const frames = points.map((p, i) => {
      const d = (points[i + 1] || p).clone().sub(points[i - 1] || p).normalize();
      if (Math.abs(axis.dot(d)) > 0.978) axis = Math.abs(d.y) > 0.8 ? V(0, 0, 1) : V(0, 1, 0);
      const b = d.clone().cross(axis).normalize();
      axis = b.clone().cross(d);
      return [axis.clone().multiplyScalar(nodes[i][3]), b.multiplyScalar(nodes[i][4] ?? nodes[i][3])];
    });
    this.grid(seg, nodes.length - 1, (u, v, i, j) => points[j].clone()
      .addScaledVector(frames[j][0], Math.cos(u * TAU)).addScaledVector(frames[j][1], Math.sin(u * TAU)),
    color, bone, { wrap: true });
  }
  cord(bone, points, r, color, seg = 6) {
    this.tube(bone, points.map((p) => [...vec(p).toArray(), r]), color, seg);
  }
  // A raised, pointed scute. The long axis follows the skin, the base sinks
  // into it, the edge lifts to cast a sliver of shadow on the next scale.
  plate(bone, centre, normal, dir, width, len, depth, color) {
    const p = vec(centre), n = vec(normal).clone().normalize();
    const x = vec(dir).clone().cross(n).normalize(), y = n.clone().cross(x);
    const pattern = [[0, -0.52, -0.22], [0.45, -0.31, -0.13], [0.5, 0.14, 0.04],
      [0.25, 0.39, 0.21], [0, 0.67, 0.36], [-0.25, 0.39, 0.21], [-0.5, 0.14, 0.04], [-0.45, -0.31, -0.13]];
    const first = this.vertex(p.clone().addScaledVector(n, depth), tint(color, 1.21), bone, 0.5, 0.45);
    for (const [a, b, h] of pattern) {
      this.vertex(p.clone().addScaledVector(x, a * width).addScaledVector(y, b * len).addScaledVector(n, h * depth),
        tint(color, 0.68 + 0.46 * (b + 0.52)), bone, 0.5 + a, 0.5 + b);
    }
    // The underside is inset. It closes the cut edge when seen along the
    // surface and casts a contact shadow on the row beneath it.
    this.g.plates.push([first, n]);
    const back = this.vertex(p.clone().addScaledVector(n, -depth * 1.6), tint(color, 0.26), bone);
    for (let i = 0; i < pattern.length; i++) {
      const a = first + 1 + i, b = first + 1 + (i + 1) % pattern.length;
      this.g.i.push(first, a, b, back, b, a);
      if (this.g.far && i % 2 === 0) {
        const c = first + 1 + (i + 2) % pattern.length;
        this.g.far.push(first, a, c, back, c, a);
      }
    }
  }
  finish() {
    const parts = [];
    for (const [key, g] of this.pieces) {
      if (!g.i.length) continue;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(g.p, 3));
      geometry.setAttribute('uv', new Float32BufferAttribute(g.uv, 2));
      geometry.setAttribute('color', new Float32BufferAttribute(g.c, 3));
      geometry.setAttribute('skinIndex', new Uint16BufferAttribute(g.j, 4));
      geometry.setAttribute('skinWeight', new Float32BufferAttribute(g.w, 4));
      geometry.setIndex(g.i);
      geometry.computeVertexNormals();
      // The underside must not pull the highlight round the cut edge.
      const normal = geometry.attributes.normal, q = new Vector3();
      for (const [first, n] of g.plates) for (let i = first; i < first + 9; i++) {
        q.fromBufferAttribute(normal, i).lerp(n, 0.73).normalize();
        normal.setXYZ(i, q.x, q.y, q.z);
      }
      geometry.computeBoundingSphere();
      const part = { key, geometry };
      if (g.far) {
        part.far = new BufferGeometry();
        for (const [name, attr] of Object.entries(geometry.attributes)) part.far.setAttribute(name, attr);
        part.far.setIndex(g.far);
      }
      parts.push(part);
    }
    return parts;
  }
}
