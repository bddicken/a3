// The raiders' camp: what a war band puts up when it settles on a hill for the season. Built in metres like the
// people and the workshop benches (the view scales them to match), with the open side of each piece towards +z.
import { Geo, V } from './geo.js';

const HP = Math.PI / 2;
const CANVAS = '#d8c8a0', CANVAS_DARK = '#c2b086', RED = '#c2382c', CREAM = '#f0e2bc', POLE = '#8a6a48', ROPE = '#9a8052';

// A round shield of painted boards with an iron boss, its face towards +z before the tilt.
function roundShield(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 }).push({ rx: o.tilt ?? -0.35 });
  g.mat('paint', o.color || RED).cyl(0, 0, 0, 0.36, 0.36, 0.04, { rx: HP, seg: 14 });
  g.mat('paint', o.trim || CREAM).cyl(0, 0, 0.012, 0.36, 0.36, 0.022, { rx: HP, seg: 4 }); // a cross of pale boards
  g.mat('iron', '#8a8d92').torus(0, 0.02, 0, 0.36, 0.022, { seg: 14 });
  g.sphere(0, 0.02, 0.03, 0.09, { sz: 0.7, seg: 8, rings: 5 });
  g.pop().pop();
}

const BUILD = {
  // a ridge tent of patched canvas with a red skirt, its flaps tied back and a pennant at the peak
  tent(g) {
    const L = 3.1, W = 2.7, H = 2.05, S = Math.hypot(H, W / 2), lean = Math.atan2(W / 2, H);
    g.mat('wood', POLE).rod(V(0, 0, L / 2), V(0, H + 0.42, L / 2), 0.05, 0.035, { seg: 6 });
    g.rod(V(0, 0, -L / 2), V(0, H + 0.14, -L / 2), 0.05, 0.04, { seg: 6 });
    g.rod(V(0, H, -L / 2 - 0.16), V(0, H, L / 2 + 0.16), 0.04, 0.04, { seg: 6 });
    for (const s of [-1, 1]) {
      // the two slopes, each in three widths of cloth, a darker patch on one
      for (let i = 0; i < 3; i++) {
        const z = -L / 2 + (i + 0.5) * (L / 3);
        g.mat('fabric', i === 1 && s > 0 ? CANVAS_DARK : CANVAS).box(s * W / 4, H / 2 - S / 2, z, 0.03, S, L / 3 + 0.01, { rz: s * lean });
      }
      const f = 0.11; // the red skirt along the foot of the slope
      g.mat('fabric', RED).box(s * (W / 2) * (1 - f) + s * 0.012, H * f - 0.26 + 0.006, 0, 0.034, 0.52, L + 0.02, { rz: s * lean });
      // guy ropes out to their pegs
      for (const z of [-L / 2, 0, L / 2]) {
        g.mat('rope', ROPE).rod(V(s * W * 0.36, H * 0.3, z), V(s * (W / 2 + 0.75), 0.02, z), 0.012, 0.012, { seg: 5 });
        g.mat('wood', POLE).rod(V(s * (W / 2 + 0.7), 0, z), V(s * (W / 2 + 0.82), 0.2, z), 0.022, 0.03, { seg: 5 });
      }
    }
    // the back is closed; the front stands open on the dark inside, a flap tied back either side
    g.mat('fabric', CANVAS_DARK).poly([V(-W / 2, 0, -L / 2), V(0, H, -L / 2), V(W / 2, 0, -L / 2)]);
    g.mat('fabric', '#3a2c20').poly([V(-W / 2 + 0.1, 0, L / 2 - 0.12), V(W / 2 - 0.1, 0, L / 2 - 0.12), V(0, H - 0.12, L / 2 - 0.12)]);
    for (const s of [-1, 1]) g.mat('fabric', CANVAS).poly([V(0, H, L / 2), V(s * W / 2, 0, L / 2), V(s * 0.62, 0, L / 2 + 0.1), V(s * 0.3, H * 0.55, L / 2 + 0.04)]);
    for (const z of [L / 2 + 1.5, -L / 2 - 1.3]) g.mat('rope', ROPE).rod(V(0, H, Math.sign(z) * L / 2), V(0, 0.02, z), 0.012, 0.012, { seg: 5 });
    // the pennant
    g.push({ x: 0, y: H + 0.24, z: L / 2 });
    const from = g.count('flag');
    for (let i = 0; i < 4; i++) g.mat('flag', i % 2 ? CREAM : RED).box(0.03 + (i + 0.5) * 0.14, 0, 0, 0.145, 0.16 - i * 0.03, 0.008);
    g.fly('flag', from, 0.6, 0.07);
    g.pop();
    // a shield and a bedroll left by the door
    roundShield(g, -W / 2 - 0.1, 0.36, L / 2 - 0.5, { ry: -1.1, tilt: -0.3 });
    g.mat('leather', '#8a6a48').capsule(0.95, 0.13, L / 2 + 0.55, 0.13, 0.6, { rz: HP, ry: 0.4 });
  },

  // the camp fire: a ring of stones, a cone of logs over the embers, a pot on a tripod and two logs to sit on
  fire(g) {
    g.mat('rock', '#6a625a').cyl(0, 0, 0, 0.62, 0.66, 0.035, { seg: 12 });
    for (let i = 0; i < 10; i++) {
      const a = i * 0.628 + 0.2, r = 0.68 + (i % 3) * 0.03;
      g.mat('rock', i % 2 ? '#f2ecdc' : '#dcd4c2').sphere(Math.cos(a) * r, 0.09, Math.sin(a) * r, 0.16 + (i % 3) * 0.025, { sy: 0.75, seg: 7, rings: 5 });
    }
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + 0.3;
      g.mat('bark', i % 2 ? '#8a6c50' : '#5e4a3a').rod(V(Math.cos(a) * 0.42, 0.03, Math.sin(a) * 0.42), V(Math.cos(a + 0.5) * 0.05, 0.6, Math.sin(a + 0.5) * 0.05), 0.065, 0.05, { seg: 6 });
    }
    g.mat('glow', '#ffffff').sphere(0, 0.06, 0, 0.3, { sy: 0.35, seg: 8, rings: 5 });
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.9;
      g.mat('wood', POLE).rod(V(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95), V(Math.cos(a) * 0.03, 1.9, Math.sin(a) * 0.03), 0.035, 0.028, { seg: 6 });
    }
    g.mat('iron', '#3a3c40').rod(V(0, 1.8, 0), V(0, 1.25, 0), 0.01, 0.01, { seg: 4 });
    g.sphere(0, 1.05, 0, 0.24, { sy: 0.85, seg: 10, rings: 6 });
    g.torus(0, 1.2, 0, 0.19, 0.022, { rx: HP, seg: 10 });
    for (const [x, z, ry] of [[1.6, 0.5, 0.3], [-1.5, 0.9, -0.5]]) {
      g.mat('bark', '#a08464').rod(V(x - Math.cos(ry) * 0.75, 0.17, z + Math.sin(ry) * 0.75), V(x + Math.cos(ry) * 0.75, 0.17, z - Math.sin(ry) * 0.75), 0.17, 0.16, { seg: 8 });
    }
  },

  // the band's standard: a tall pole with a long red banner hung from a yard, shields nailed below it
  standard(g) {
    const H = 5.2;
    g.mat('wood', POLE).rod(V(0, 0, 0), V(0, H, 0), 0.075, 0.05, { seg: 7 });
    g.rod(V(-0.78, H - 0.5, 0), V(0.78, H - 0.5, 0), 0.04, 0.04, { seg: 6 });
    g.mat('iron', '#b8bcc2').cone(0, H, 0, 0.07, 0.42, { seg: 6 });
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      g.mat('rock', i % 2 ? '#f2ecdc' : '#dcd4c2').sphere(Math.cos(a) * 0.24, 0.08, Math.sin(a) * 0.24, 0.15 + (i % 3) * 0.03, { sy: 0.75, seg: 7, rings: 5 });
    }
    // the cloth hangs down from the yard: its own frame has +x pointing at the ground, so the wind can lift the foot
    g.push({ x: 0, y: H - 0.54, z: 0.045, rz: -HP });
    const from = g.count('flag'), n = 7, len = 2.6, seg = len / n, w = 1.3;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * seg;
      if (i < n - 1) {
        g.mat('flag', RED).box(x, -w / 2, 0, seg + 0.01, w, 0.012);
        if (i === 1) g.mat('flag', CREAM).box(x, -w / 2, 0.004, seg * 0.5, w + 0.004, 0.014);
        if (i === 5) g.mat('flag', CREAM).box(x, -w / 2, 0.004, seg * 0.36, w + 0.004, 0.014);
      } else for (const s of [-1, 1]) g.mat('flag', RED).box(x, s > 0 ? 0.12 : -w / 2, 0, seg + 0.01, w / 2 - 0.12, 0.012); // a forked foot
    }
    // the device: a pale lozenge with a red heart
    g.mat('flag', CREAM).box(len * 0.5, -0.33, 0.006, 0.66, 0.66, 0.014, { rz: Math.PI / 4 });
    g.mat('flag', RED).box(len * 0.5, -0.14, 0.012, 0.28, 0.28, 0.014, { rz: Math.PI / 4 });
    g.fly('flag', from, len, 0.2);
    g.pop();
    roundShield(g, 0, 1.5, 0.09, { tilt: 0 });
    roundShield(g, 0, 0.75, 0.1, { tilt: 0, color: CREAM, trim: RED });
  },

  // a length of sharpened stakes braced on a log, set to meet a rush
  stakes(g) {
    g.mat('bark', '#a08464').rod(V(-1.0, 0.5, 0), V(1.0, 0.5, 0), 0.085, 0.08, { seg: 7 });
    for (let i = 0; i < 6; i++) {
      const x = -0.86 + i * 0.344, k = (i % 2) * 0.12;
      g.mat('wood', '#c8a678').rod(V(x, 0, -0.62 - k), V(x, 1.1 + k, 0.5 + k * 0.5), 0.055, 0.045, { seg: 6 });
      g.mat('wood', '#e6d2a6').rod(V(x, 1.1 + k, 0.5 + k * 0.5), V(x, 1.36 + k * 1.1, 0.75 + k * 0.6), 0.045, 0.006, { seg: 6 });
    }
    for (const x of [-0.7, 0.7]) g.mat('wood', POLE).rod(V(x, 0, 0.55), V(x, 0.86, -0.36), 0.05, 0.045, { seg: 6 });
  },

  // what they have carried off: casks, chests and sacks, with spears stacked against them
  supplies(g) {
    for (const [x, z, h] of [[-0.5, -0.2, 0.9], [0.45, -0.35, 0.82]]) {
      g.mat('wood', '#7a5a3c').lathe(x, 0, z, [[0.3, 0], [0.37, h * 0.3], [0.38, h * 0.55], [0.31, h]], { seg: 10 });
      g.mat('wood', '#6a4c32').cyl(x, h - 0.03, z, 0.3, 0.3, 0.03, { seg: 10 });
      for (const y of [0.18, 0.72]) g.mat('iron', '#4a4c50').torus(x, h * y, z, y < 0.5 ? 0.355 : 0.345, 0.015, { rx: HP, seg: 12 });
    }
    g.mat('planks', '#a8845a').box(0.1, 0, 0.55, 0.78, 0.5, 0.56, { ry: 0.3 });
    g.mat('iron', '#4a4c50').box(0.1, 0.2, 0.55, 0.8, 0.05, 0.58, { ry: 0.3 });
    g.mat('planks', '#b8956a').box(0.2, 0.5, 0.5, 0.5, 0.36, 0.42, { ry: -0.2 });
    g.mat('fabric', '#cdbd98').sphere(-0.75, 0.2, 0.6, 0.27, { sy: 0.85, sx: 1.15 });
    g.mat('fabric', '#bfae88').sphere(-1.0, 0.16, 0.2, 0.24, { sy: 0.8 });
    for (let i = 0; i < 3; i++) {
      g.mat('wood', '#a08258').rod(V(0.9 + i * 0.1, 0, 0.2 - i * 0.16), V(0.52, 2.15, -0.3), 0.022, 0.018, { seg: 5 });
      g.mat('iron', '#b8bcc2').rod(V(0.52, 2.15, -0.3), V(0.5 - i * 0.02, 2.42, -0.36 + i * 0.01), 0.03, 0.004, { seg: 5 });
    }
    roundShield(g, -0.05, 0.37, 0.98, { ry: 0.2, tilt: -0.32, color: CREAM, trim: RED });
  },
};

export const CAMP_KINDS = Object.keys(BUILD);

export function campModel(kind) {
  const g = new Geo(820 + CAMP_KINDS.indexOf(kind) * 11, { jitter: 0.05, uvMul: 1 / 3.5 });
  BUILD[kind](g);
  return { parts: g.build({ grime: 0.3 }), height: kind === 'standard' ? 5.6 : 2.6 };
}
