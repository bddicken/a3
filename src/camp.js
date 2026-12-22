// The raiders' camp: what a war band puts up when it settles on a hill for the season. Built in metres like the
// people and the workshop benches (the view scales them to match), with the open side of each piece towards +z.
import { wreckage } from './bld/ships.js';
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
    for (let i = 0; i < 4; i++) g.mat('flag', i % 2 ? CREAM : RED).box(0.045 + (i + 0.5) * 0.14, 0, 0, 0.145, 0.16 - i * 0.03, 0.008); // (clear of the pole)
    g.fly('flag', from, 0.6, 0.045);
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

  // the band's standard: a tall pole flying a long red swallow-tailed flag, shields nailed below it
  standard(g) {
    const H = 5.2;
    g.mat('wood', POLE).rod(V(0, 0, 0), V(0, H, 0), 0.075, 0.05, { seg: 7 });
    g.mat('iron', '#b8bcc2').cone(0, H, 0, 0.07, 0.42, { seg: 6 });
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      g.mat('rock', i % 2 ? '#f2ecdc' : '#dcd4c2').sphere(Math.cos(a) * 0.24, 0.08, Math.sin(a) * 0.24, 0.15 + (i % 3) * 0.03, { sy: 0.75, seg: 7, rings: 5 });
    }
    // The flag streams out from the pole's side, laced to it top, middle and bottom. It stands clear of the pole
    // and moves least where it is tied, so it never passes through the wood. It is one sheet cut into narrow
    // strips for the wind to run a wave down, and its device (a pale lozenge with a red heart, a pale bar at
    // either end) is the colour of the strips themselves, every corner on a strip's edge, so the device cannot
    // part from the cloth as it moves.
    const n = 16, len = 2.1, fh = 1.2, at = 0.085, C = 7 / n; // (C: the middle of the lozenge, on a strip's edge)
    g.push({ x: at, y: H - 0.2 - fh, z: 0 });
    for (const u of [0.05, 0.5, 0.95]) g.mat('rope', ROPE).rod(V(-at + 0.02, u * fh + 0.02, 0), V(0.012, u * fh, 0), 0.011, 0.011, { seg: 5 });
    const from = g.count('flag');
    const edge = (k) => {
      const h = fh * (1 - 0.2 * k), top = fh - 0.42 * k * k; // it narrows a little toward the fly, and droops
      const loz = 0.34 * Math.max(0, 1 - Math.abs(k - C) * n / 3), heart = 0.115 * Math.max(0, 1 - Math.abs(k - C) * n);
      const fork = 0.3 * Math.max(0, (k * n - 13) / 3); // the cut of the swallow tail
      return { x: k * len, z: 0.05 * k * Math.sin(k * 6.5 + 0.6), y: [0, 0.5 - loz, 0.5 - heart - fork, 0.5 + heart + fork, 0.5 + loz, 1].map((u) => top - h + u * h) };
    };
    for (let i = 0; i < n; i++) {
      const a = edge(i / n), b = edge((i + 1) / n), field = i === 1 || i === 11 ? CREAM : RED;
      [field, CREAM, i < 13 ? RED : null, CREAM, field].forEach((c, j) => {
        const pts = [V(a.x, a.y[j], a.z), V(b.x, b.y[j], b.z), V(b.x, b.y[j + 1], b.z), V(a.x, a.y[j + 1], a.z)];
        if (a.y[j + 1] - a.y[j] < 1e-5) pts.pop(); // (a corner of the device: a triangle)
        if (b.y[j + 1] - b.y[j] < 1e-5) pts.splice(2, 1);
        if (c && pts.length > 2) g.mat('flag', c).poly(pts, { jitter: 0 });
      });
    }
    g.fly('flag', from, len, 0.1, 0.3);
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

// ---- things that are not the raiders': what lies about the country for a level to make something of ----
const OAK = '#6e5236', OAK_DARK = '#4e3a28', DECK = '#a88a60', SAIL = '#e8dcc0', BLUE = '#2f5aa8', GOLD = '#e0b040', STONE = '#9a958c', STONE_DARK = '#7d786f';

Object.assign(BUILD, {
  // the king's ship: a round-bellied cog lying at anchor, one mast, a striped sail half brailed up, castles fore and aft
  // (afloat: its waterline is at y = 0, and what is below that is under the sea)
  ship(g) {
    const L = 15, W = 4.4;
    // the hull, clinker-dark, swelling amidships; then the deck let into it
    g.mat('planks', OAK).sphere(0, 0.2, 0, 1, { sx: W / 2, sy: 1.9, sz: L / 2, seg: 14, rings: 10 });
    g.mat('planks', OAK_DARK).sphere(0, 0.5, 0, 1, { sx: W / 2 + 0.06, sy: 0.5, sz: L / 2 + 0.05, seg: 14, rings: 6 }); // the wale
    g.mat('planks', DECK).box(0, 1.55, 0, W * 0.8, 0.12, L * 0.74);
    for (const s of [-1, 1]) g.mat('planks', OAK).box(s * W * 0.42, 1.5, 0, 0.14, 0.75, L * 0.7); // bulwarks
    // the castles: a high one aft with a rail, a small one at the bows
    g.mat('planks', OAK).box(0, 1.6, -L * 0.34, W * 0.82, 1.25, L * 0.2);
    g.mat('planks', DECK).box(0, 2.85, -L * 0.34, W * 0.9, 0.1, L * 0.22);
    g.mat('planks', OAK).box(0, 1.6, L * 0.38, W * 0.56, 0.8, L * 0.12);
    g.mat('planks', DECK).box(0, 2.4, L * 0.38, W * 0.64, 0.1, L * 0.14);
    for (const s of [-1, 1]) {
      g.mat('paint', BLUE).box(s * W * 0.45, 2.95, -L * 0.34, 0.08, 0.55, L * 0.22);
      for (let i = 0; i < 4; i++) roundShield(g, s * (W * 0.45 + 0.06), 2.0, -2.2 + i * 1.5, { ry: s * HP, tilt: 0, color: i % 2 ? GOLD : BLUE, trim: i % 2 ? BLUE : GOLD });
    }
    g.mat('paint', BLUE).box(0, 2.95, -L * 0.34 - L * 0.11, W * 0.9, 0.55, 0.08);
    g.mat('planks', OAK_DARK).box(0, -0.6, -L / 2 + 0.25, 0.14, 2.6, 0.9); // the rudder
    g.mat('wood', POLE).rod(V(0, 2.0, L * 0.4), V(0, 3.2, L / 2 + 2.2), 0.09, 0.05, { seg: 6 }); // the bowsprit
    // mast, yard and top
    const H = 11.5, Y = 9.2;
    g.mat('wood', POLE).rod(V(0, 1.5, 0.4), V(0, H, 0.4), 0.2, 0.11, { seg: 8 });
    g.rod(V(-3.6, Y, 0.55), V(3.6, Y, 0.55), 0.09, 0.07, { seg: 6 });
    g.mat('planks', OAK).cyl(0, H - 1.5, 0.4, 0.62, 0.48, 0.5, { seg: 10 });
    // the sail, in broad stripes, bellying forward a little as it hangs
    for (let i = 0; i < 6; i++) {
      const x = -3 + i * 1.2 + 0.6;
      g.mat('fabric', i % 2 ? BLUE : SAIL).box(x, Y - 5.4, 0.78 + (1 - Math.abs(i - 2.5) / 2.5) * 0.28, 1.21, 5.4, 0.05, { rx: 0.05 });
    }
    // stays and shrouds
    for (const s of [-1, 1]) for (const z of [-0.9, 0.4, 1.7]) g.mat('rope', ROPE).rod(V(s * W * 0.42, 2.2, z), V(0, H - 1.6, 0.4), 0.02, 0.02, { seg: 4 });
    g.mat('rope', ROPE).rod(V(0, H - 0.4, 0.4), V(0, 3.1, L / 2 + 2.0), 0.02, 0.02, { seg: 4 });
    g.rod(V(0, H - 0.4, 0.4), V(0, 3.0, -L * 0.42), 0.02, 0.02, { seg: 4 });
    // the king's pennant at the masthead
    g.push({ x: 0, y: H - 0.1, z: 0.4 });
    const from = g.count('flag');
    for (let i = 0; i < 6; i++) g.mat('flag', i % 2 ? GOLD : BLUE).box(0.1 + (i + 0.5) * 0.36, 0, 0, 0.37, 0.5 - i * 0.07, 0.01);
    g.fly('flag', from, 2.2, 0.16);
    g.pop();
  },

  // a ship's boat drawn up on the sand, its oars shipped
  boat(g) {
    g.mat('planks', OAK).sphere(0, 0.3, 0, 1, { sx: 0.8, sy: 0.55, sz: 2.3, seg: 10, rings: 8 });
    g.mat('planks', DECK).box(0, 0.42, 0, 1.3, 0.05, 3.6);
    for (const z of [-0.9, 0.2, 1.2]) g.mat('planks', OAK_DARK).box(0, 0.5, z, 1.4, 0.06, 0.26);
    for (const s of [-1, 1]) g.mat('wood', '#c8a678').rod(V(s * 0.5, 0.6, -1.6), V(s * 0.75, 0.72, 1.9), 0.035, 0.03, { seg: 5 });
    g.mat('paint', BLUE).box(0, 0.55, -2.15, 0.5, 0.3, 0.08);
  },

  // a trader's wagon, one wheel off, its load still roped down under a cloth
  cart(g) {
    g.mat('planks', '#a8845a').box(0, 0.72, 0, 1.5, 0.14, 2.9, { rz: 0.09 });
    for (const s of [-1, 1]) g.mat('planks', '#8f6f4a').box(s * 0.74, 0.8, 0, 0.08, 0.5, 2.9, { rz: 0.09 });
    g.mat('fabric', '#cdbd98').sphere(0, 1.25, 0.1, 1, { sx: 0.72, sy: 0.55, sz: 1.3, seg: 10, rings: 6 });
    for (const z of [-0.6, 0.7]) g.mat('rope', ROPE).torus(0, 1.22, z, 0.66, 0.02, { seg: 12, sy: 0.85 });
    for (const [x, z, on] of [[-0.86, -0.95, 1], [0.86, -0.95, 1], [-0.86, 0.95, 1], [1.5, 1.3, 0]]) {
      g.push(on ? { x, y: 0.6, z, rz: HP } : { x, y: 0.09, z, ry: 0.5 });
      g.mat('wood', OAK).torus(0, 0, 0, 0.56, 0.06, { rx: HP, seg: 14 });
      g.cyl(0, -0.07, 0, 0.11, 0.11, 0.14, { seg: 8 });
      for (let i = 0; i < 4; i++) g.rod(V(Math.cos(i * 0.785) * 0.54, 0, Math.sin(i * 0.785) * 0.54), V(-Math.cos(i * 0.785) * 0.54, 0, -Math.sin(i * 0.785) * 0.54), 0.03, 0.03, { seg: 4 });
      g.pop();
    }
    g.mat('wood', POLE).rod(V(-0.35, 0.7, 1.4), V(-0.5, 0.1, 3.4), 0.05, 0.04, { seg: 5 });
    g.rod(V(0.35, 0.7, 1.4), V(0.4, 0.1, 3.4), 0.05, 0.04, { seg: 5 });
    g.mat('planks', '#b8956a').box(1.5, 0, -0.4, 0.6, 0.45, 0.5, { ry: 0.5 });
  },

  // old stones stood on end in a ring by people nobody remembers, one of them fallen
  stones(g) {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.8976 + 0.2, r = 3.1, h = 1.7 + ((i * 7) % 5) * 0.28, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (i === 4) { g.mat('rock', STONE_DARK).box(x * 0.92, 0, z * 0.92, 0.75, 0.5, 2.3, { ry: a + 0.5, rx: 0.06 }); continue; }
      g.mat('rock', i % 2 ? STONE : STONE_DARK).box(x, -0.1, z, 0.85 + (i % 3) * 0.12, h, 0.5, { ry: -a + HP, rz: ((i % 3) - 1) * 0.06, rx: ((i % 2) - 0.5) * 0.08 });
    }
    g.mat('rock', STONE).box(0, 0, 0, 1.5, 0.42, 1.0, { ry: 0.4 });
  },

  // what is left of a watchtower: a round of wall, higher on one side than the other, its stones lying where they fell
  ruin(g) {
    const R = 1.75;
    for (let i = 0; i < 12; i++) {
      const a = i * 0.5236, h = [3.6, 3.9, 3.2, 2.2, 1.4, 0.7, 0.5, 0.9, 1.5, 2.1, 2.9, 3.4][i];
      g.mat('rock', i % 2 ? STONE : STONE_DARK).box(Math.cos(a) * R, 0, Math.sin(a) * R, 0.96, h, 0.5, { ry: -a + HP });
    }
    for (const [x, z, s] of [[2.6, 0.9, 0.45], [2.2, -1.6, 0.38], [3.1, -0.3, 0.3], [-0.4, 2.7, 0.36], [1.2, 2.4, 0.28]]) g.mat('rock', STONE).box(x, 0, z, s * 1.6, s, s * 1.2, { ry: x * 2 });
    g.mat('wood', OAK_DARK).beam(V(-1.3, 0.2, -0.6), V(0.9, 1.9, 0.4), 0.16, 0.16);
  },

  // a galleon on the rocks (afloat, as the king's ship is; the browser's game has no brass and no sailcloth of its own)
  wreck(g) {
    const mat = g.mat;
    g.mat = (key, tint) => mat.call(g, { brass: 'paint', sail: 'fabric' }[key] || key, tint);
    wreckage(g, 1.75);
    delete g.mat;
  },
});

export const CAMP_KINDS = Object.keys(BUILD);
// (how tall each stands, for whoever needs to see over it)
const HEIGHT = { standard: 5.6, ship: 11.5, ruin: 3.9, stones: 3, wreck: 5 };

export function campModel(kind) {
  const g = new Geo(820 + CAMP_KINDS.indexOf(kind) * 11, { jitter: 0.05, uvMul: 1 / 3.5 });
  BUILD[kind](g);
  return { parts: g.build({ grime: kind === 'ship' || kind === 'wreck' ? 0 : 0.3 }), height: HEIGHT[kind] || 2.6 };
}
