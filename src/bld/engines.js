// Siege engines: the catapult and the battering ram. Each is a model like a building's, with its moving piece
// apart (`spin`, as a windmill has its sails): the catapult's throwing arm, the ram's swinging beam. The moving
// piece is built about its own pivot, at rest; the game turns it about x. An engine faces +z.
import * as THREE from 'three';
import { Geo, V } from '../geo.js';
import { ST, OAK, GREY, HP, TAU, STONES, shade, pennant, heaterShield } from '../kit.js';
import { LIV } from './livery.js';

const DARK = '#6a6c70', BAND = '#85878c', ROPE = '#b39d70', LASH = '#9a855c';

// A squared timber along z that tapers: (w0 x h0) at z0 to (w1 x h1) at z1.
function taper(g, z0, z1, w0, h0, w1, h1, o = {}) {
  const len = z1 - z0, geo = new THREE.BoxGeometry(1, 1, len), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = p.getZ(i) / len + 0.5;
    p.setXY(i, p.getX(i) * (w0 + (w1 - w0) * k), p.getY(i) * (h0 + (h1 - h0) * k));
  }
  geo.computeVertexNormals();
  return g.add(geo, { z: (z0 + z1) / 2, grain: 2, ...o });
}

// A heavy cart wheel standing in the y-z plane: felloes, eight stout spokes, a hub and an iron tyre.
function spokedWheel(g, x, y, z, r, side) {
  g.push({ x, y, z });
  g.mat('wood', shade(OAK, 0.92)).torus(0, 0, 0, r - 0.022, 0.02, { ry: HP, seg: 18, tubeSeg: 5, sz: 0.85 });
  g.mat('wood', OAK);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.2, c = Math.cos(a), s = Math.sin(a);
    g.beam(V(0, s * 0.02, c * 0.02), V(0, s * (r - 0.03), c * (r - 0.03)), 0.018, 0.021);
  }
  g.mat('wood', shade(OAK, 0.8)).rod(V(-0.026, 0, 0), V(0.026, 0, 0), 0.03, 0.03, { seg: 8 });
  g.mat('iron', DARK).cyl(0, -0.018, 0, r, r, 0.036, { rz: HP, seg: 18, open: true });
  g.mat('iron', BAND).rod(V(side * 0.024, 0, 0), V(side * 0.04, 0, 0), 0.014, 0.011, { seg: 6 });
  g.pop();
}

// A solid wheel of thick boards, cross-battened on its outer face, shod with iron.
function solidWheel(g, x, y, z, r, side, turn = 0) {
  g.push({ x, y, z, rx: turn });
  g.mat('planks', '#9a8262').cyl(0, -0.021, 0, r, r, 0.042, { rz: HP, seg: 16 });
  g.mat('wood', shade(OAK, 0.9));
  for (const o of [-1, 1]) g.box(side * 0.025, o * r * 0.46 - 0.012, 0, 0.012, 0.024, r * 1.62, { grain: 2 });
  g.mat('wood', shade(OAK, 0.8)).rod(V(side * 0.018, 0, 0), V(side * 0.04, 0, 0), 0.032, 0.027, { seg: 8 });
  g.mat('iron', DARK).cyl(0, -0.023, 0, r + 0.003, r + 0.003, 0.046, { rz: HP, seg: 16, open: true });
  g.mat('iron', BAND).rod(V(side * 0.038, 0, 0), V(side * 0.047, 0, 0), 0.013, 0.01, { seg: 6 });
  g.pop();
}

const stud = (g, x, y, z, r = 0.008) => g.sphere(x, y, z, r, { seg: 5, rings: 3 });

// ---------------------------------------------------------------- catapult ----

export function catapult() {
  const g = new Geo(351);
  const R = 0.125, wx = 0.277, rx = 0.2, ry0 = 0.14, rh = 0.08, top = ry0 + rh; // the bed's rails: x = ±rx, top at 0.22
  const z0 = -0.5, z1 = 0.47, wz = [-0.29, 0.3];
  const pivot = [0, 0.53, 0.105], tilt = 0.4; // the arm's axle; how far the arm lies back below level
  const apex = V(0, 0.71, 0.21), footR = -0.08, footF = 0.44;

  // the bed: two oak rails on four spoked wheels
  g.stage(ST.base);
  for (const z of wz) {
    g.mat('wood', shade(OAK, 0.8)).rod(V(-wx - 0.02, R, z), V(wx + 0.02, R, z), 0.016, 0.016, { seg: 6 });
    for (const sx of [-1, 1]) {
      spokedWheel(g, sx * wx, R, z, R, sx);
      g.mat('wood', shade(OAK, 0.85)).box(sx * rx, 0.098, z, 0.066, 0.044, 0.08, { grain: 2 });
    }
  }
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * rx, ry0, (z0 + z1) / 2, 0.07, rh, z1 - z0, { grain: 2 });
  for (const z of [z0 + 0.035, -0.1, 0.12, z1 - 0.035]) g.box(0, ry0 + 0.006, z, 0.45, rh - 0.014, 0.06, { grain: 0 });
  // a deck of boards over the front of it
  for (let i = 0; i < 4; i++) g.mat('planks', shade(GREY, 0.82 + g.rng() * 0.28)).box(0, top, 0.165 + 0.076 * (i + 0.5), 0.47 - g.rng() * 0.012, 0.016, 0.072, { grain: 0 });
  const deck = top + 0.016;

  // two A-frames: the legs cross at the head, and the rear leg of each carries the arm's axle
  g.stage(ST.walls);
  for (const sx of [-1, 1]) {
    const x = sx * rx, a = V(x, top - 0.01, footR), b = V(x + sx * 0.003, deck - 0.01, footF), p = V(x, apex.y, apex.z);
    g.mat('wood', OAK).beam(a, p.clone().addScaledVector(p.clone().sub(a).normalize(), 0.07), 0.058, 0.066);
    g.mat('wood', shade(OAK, 1.06)).beam(b, p.clone().addScaledVector(p.clone().sub(b).normalize(), 0.07), 0.05, 0.06);
    // the bar of the A, on the outside
    g.stage(ST.upper).mat('wood', shade(OAK, 0.94)).box(sx * (rx + 0.043), 0.4, 0.2, 0.03, 0.05, 0.42, { grain: 2 });
    g.stage(ST.walls);
  }
  g.stage(ST.upper);
  // a brace across the front legs, and the bar the arm slams against, padded with hide where it strikes
  g.mat('wood', shade(OAK, 0.94)).box(0, 0.335, 0.425, 0.49, 0.038, 0.036, { grain: 0, rx: -0.44 });
  g.mat('wood', OAK).rod(V(-0.275, apex.y + 0.034, apex.z), V(0.275, apex.y + 0.034, apex.z), 0.03, 0.03, { seg: 8 });
  g.stage(ST.fit);
  g.mat('leather', '#56342a').rod(V(-0.105, apex.y + 0.034, apex.z), V(0.105, apex.y + 0.034, apex.z), 0.041, 0.041, { seg: 8 });
  g.mat('rope', ROPE);
  for (const sx of [-1, 1]) {
    for (const o of [-0.108, 0.108]) g.rod(V(o - 0.008, apex.y + 0.034, apex.z), V(o + 0.008, apex.y + 0.034, apex.z), 0.044, 0.044, { seg: 8 });
    // lashings where the legs cross
    g.mat('rope', LASH).box(sx * rx, apex.y - 0.045, apex.z, 0.07, 0.05, 0.085);
    g.mat('rope', ROPE);
  }

  // ironwork: straps at the feet, the plates the axle turns in, bolts
  for (const sx of [-1, 1]) {
    g.mat('iron', BAND);
    for (const z of [footR + 0.012, footF - 0.01]) g.box(sx * rx, top - 0.05, z, 0.078, 0.064, 0.03);
    for (const z of [z0 + 0.02, z1 - 0.015]) g.box(sx * rx, ry0 - 0.003, z, 0.076, rh + 0.006, 0.022);
    g.box(sx * (rx + 0.033), pivot[1] - 0.045, pivot[2], 0.012, 0.09, 0.075, { rx: -0.5 });
    g.mat('iron', DARK).rod(V(sx * (rx + 0.03), pivot[1], pivot[2]), V(sx * (rx + 0.058), pivot[1], pivot[2]), 0.027, 0.022, { seg: 8 });
    g.mat('iron', '#8a8c90');
    for (const z of [0.02, 0.38]) stud(g, sx * (rx + 0.06), 0.425, z);
  }

  // the windlass at the back that draws the arm down, with its handspikes and rope
  const wy = top + 0.016, wzz = -0.43;
  g.mat('wood', shade(OAK, 0.9));
  for (const sx of [-1, 1]) g.box(sx * rx, top, wzz, 0.06, 0.042, 0.085, { grain: 2 });
  g.mat('wood', shade(OAK, 1.1)).rod(V(-0.252, wy, wzz), V(0.252, wy, wzz), 0.021, 0.021, { seg: 8 });
  g.mat('rope', ROPE).rod(V(-0.075, wy, wzz), V(0.075, wy, wzz), 0.029, 0.029, { seg: 8 });
  g.rod(V(0.01, wy + 0.02, wzz + 0.02), V(0, 0.325, -0.292), 0.006, 0.006, { seg: 5 });
  g.mat('wood', '#b39c78');
  for (const sx of [-1, 1]) for (const a of [0.6, 0.6 + HP]) {
    const c = Math.cos(a) * 0.072, s = Math.sin(a) * 0.072;
    g.rod(V(sx * 0.246, wy - s, wzz - c), V(sx * 0.246, wy + s, wzz + c), 0.0065, 0.0065, { seg: 5 });
  }

  // a basket of stones on the deck, and a couple more beside it
  const bx = 0.015, bz = 0.31;
  g.mat('thatch', '#b08c54').lathe(bx, deck, bz, [[0.05, 0], [0.066, 0.035], [0.072, 0.082], [0.066, 0.088], [0.058, 0.078], [0.05, 0.02], [0.001, 0.02]], { seg: 10, uvRep: [2, 0.4] });
  g.mat('rope', '#8a744c').torus(bx, deck + 0.085, bz, 0.069, 0.006, { rx: HP, seg: 10, tubeSeg: 4 });
  const heap = [[0, 0.07, 0.03, 0.036, 2], [0.034, 0.066, -0.02, 0.033, 0], [-0.034, 0.064, -0.016, 0.032, 6], [0.002, 0.108, -0.004, 0.034, 3], [0.125, 0.03, 0.045, 0.034, 1], [-0.118, 0.028, 0.06, 0.031, 5]];
  for (const [ox, oy, oz, r, c] of heap) g.mat('rock', STONES[c]).blob(bx + ox, deck + oy, bz + oz, r);

  // whose it is: a shield on each frame and a pennant at the head
  for (const sx of [-1, 1]) heaterShield(g, sx * (rx + 0.06), 0.51, 0.2, sx > 0 ? 'r' : 'l', 0.13, { field: LIV.main, charge: LIV.trim, kind: sx > 0 ? 'pale' : 'cross' });
  pennant(g, -0.262, apex.y - 0.03, apex.z + 0.03, 0.34, { len: 0.32, fh: 0.095, ry: 1.9, color: LIV.main, trim: LIV.trim });

  // the throwing arm, about its axle: it lies back along -z, the cup low over the windlass
  const a = new Geo(352);
  a.stage(ST.fit);
  a.mat('wood', shade(OAK, 0.85)).rod(V(-0.232, 0, 0), V(0.232, 0, 0), 0.021, 0.021, { seg: 8 });
  a.push({ rx: -tilt });
  const L = 0.6, butt = 0.1, w = (z) => 0.04 + (0.076 - 0.04) * (z + L) / (L + butt), h = (z) => 0.04 + (0.084 - 0.04) * (z + L) / (L + butt);
  taper(a, -L, butt, w(-L), h(-L), w(butt), h(butt), { key: 'wood', tint: shade(OAK, 1.18) });
  a.mat('iron', BAND);
  for (const z of [butt - 0.012, 0, -0.17, -0.34, -0.49]) a.box(0, -h(z) / 2 - 0.005, z, w(z) + 0.01, h(z) + 0.01, 0.022);
  for (const sx of [-1, 1]) a.mat('iron', DARK).rod(V(sx * 0.045, 0, 0), V(sx * 0.062, 0, 0), 0.034, 0.034, { seg: 8 });
  // the cup, and the stone in it
  const cz = -L + 0.04, cy = 0.04, k = 1.22;
  a.mat('wood', shade(OAK, 0.8)).lathe(0, cy, cz, [[0.001, -0.046], [0.034, -0.04], [0.057, -0.018], [0.064, 0.012], [0.055, 0.012], [0.046, -0.012], [0.026, -0.028], [0.001, -0.03]].map(([r, hh]) => [r * k, hh * k]), { seg: 12, uvRep: [2, 0.4] });
  a.mat('iron', DARK).torus(0, cy + 0.012 * k, cz, 0.06 * k, 0.008, { rx: HP, seg: 12, tubeSeg: 4 });
  a.mat('rock', STONES[1]).sphere(0, cy + 0.02, cz, 0.052, { seg: 10, rings: 7 });
  // the ring the rope hooks to
  a.mat('iron', DARK).torus(0, -h(-0.42) / 2 - 0.012, -0.42, 0.014, 0.0045, { ry: HP, seg: 8, tubeSeg: 4 });
  a.pop();

  return { parts: g.build({ grime: 0.14 }), height: 0.79, spin: [{ parts: a.build(), at: pivot, axis: 'x', speed: 0 }] };
}

// ----------------------------------------------------------- battering ram ----

const HIDES = ['#7a444a', '#8f5a58', '#5f383c', '#96685e', '#6c4446', '#845050'];

export function ram() {
  const g = new Geo(353);
  const zc = -0.08, L = 0.98, zb = zc - L / 2, zf = zc + L / 2; // the penthouse stands a little back: the beam pokes out in front
  const R = 0.115, wx = 0.28, rx = 0.2, ry0 = 0.125, rh = 0.07, top = ry0 + rh;
  const eaveX = 0.255, eaveY = 0.29, ridge = 0.65, slope = Math.atan2(ridge - eaveY, eaveX), sLen = Math.hypot(ridge - eaveY, eaveX) + 0.035;
  const hang = 0.575, drop = 0.3; // the ridge beam's underside, where the beam hangs from; how far below

  // the carriage: rails and cross-beams on six solid wheels
  g.stage(ST.base);
  [-0.335, 0, 0.335].forEach((dz, i) => {
    const z = zc + dz;
    g.mat('wood', shade(OAK, 0.8)).rod(V(-wx - 0.02, R, z), V(wx + 0.02, R, z), 0.017, 0.017, { seg: 6 });
    for (const sx of [-1, 1]) {
      solidWheel(g, sx * wx, R, z, R, sx, 0.5 + i * 0.9 + sx * 0.3);
      g.mat('wood', shade(OAK, 0.85)).box(sx * rx, 0.09, z, 0.066, 0.04, 0.08, { grain: 2 });
    }
  });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * rx, ry0, zc, 0.07, rh, L, { grain: 2 });
  for (const z of [zb + 0.035, zc - 0.17, zc + 0.17, zf - 0.035]) g.box(0, ry0 - 0.03, z, 0.45, 0.05, 0.06, { grain: 0 }); // slung low: the beam swings over them

  // short posts, wall plates and a skirt of boards down each side
  g.stage(ST.walls);
  const stations = [-0.455, -0.152, 0.152, 0.455];
  for (const sx of [-1, 1]) {
    g.mat('wood', OAK);
    for (const dz of stations) g.box(sx * 0.207, top, zc + dz, 0.05, 0.1, 0.052, { grain: 1 });
    g.box(sx * 0.207, top + 0.095, zc, 0.052, 0.04, L, { grain: 2 });
    for (let i = 0; i < 2; i++) g.mat('planks', shade(GREY, 0.74 + g.rng() * 0.2)).box(sx * 0.238, top + 0.004 + i * 0.048, zc, 0.012, 0.045, L - 0.03 - g.rng() * 0.02, { grain: 2 });
  }

  // the roof: rafters to a ridge beam, a collar at each open end
  g.stage(ST.frame).mat('wood', OAK);
  g.box(0, hang, zc, 0.05, 0.05, L, { grain: 2 });
  for (const z of [zb + 0.035, zf - 0.035]) g.box(0, 0.5, z, 0.2, 0.04, 0.036, { grain: 0 });
  for (const side of [0, Math.PI]) {
    g.push({ y: ridge, z: zc, ry: side }).push({ rz: -slope }); // x runs down the slope, y is the roof's normal
    g.stage(ST.frame).mat('wood', OAK);
    for (const dz of stations) g.box(sLen / 2 - 0.02, -0.044, dz, sLen - 0.05, 0.042, 0.042, { grain: 0 });
    // boards laid down the slope
    g.stage(ST.roof);
    const Lr = L + 0.05, n = 11, bw = Lr / n;
    g.mat('planks', shade(GREY, 0.5)).box(sLen / 2, -0.004, 0, sLen - 0.012, 0.006, Lr - 0.012, { grain: 0 });
    for (let i = 0; i < n; i++) g.mat('planks', shade(GREY, 0.78 + g.rng() * 0.3)).box(sLen / 2 + g.rng() * 0.012, g.rng() * 0.004, -Lr / 2 + bw * (i + 0.5), sLen, 0.013, bw - 0.005, { grain: 0 });
    // wet hides nailed over them, lapping one another
    const hides = side === 0
      ? [[0.0, 0.3, -0.51, -0.2, 0.03], [0.015, 0.25, -0.17, 0.15, -0.04], [0.0, 0.33, 0.17, 0.51, 0.02], [0.23, 0.49, -0.41, -0.09, -0.05], [0.21, 0.485, 0.03, 0.29, 0.06]]
      : [[0.0, 0.27, -0.5, -0.15, -0.03], [0.0, 0.35, -0.11, 0.21, 0.04], [0.02, 0.26, 0.25, 0.51, -0.02], [0.25, 0.49, -0.32, 0.0, 0.05], [0.2, 0.48, 0.2, 0.47, -0.06]];
    hides.forEach(([x0, x1, za, zb2, rot], i) => {
      const col = HIDES[(i * 2 + (side ? 1 : 0)) % HIDES.length], y = 0.018 + i * 0.003, w = (zb2 - za) / 3;
      g.mat('thatch', col);
      // in three strips, for a ragged lower edge; the legs of the skin hang at its corners
      for (let j = 0; j < 3; j++) {
        const xe = x1 + (j === 1 ? -0.012 - g.rng() * 0.02 : 0.012 + g.rng() * 0.02);
        g.box((x0 + xe) / 2, y, za + w * (j + 0.5), xe - x0, 0.006, w + 0.002, { ry: rot, jitter: 0.03 });
      }
    });
    g.mat('wood', shade(OAK, 0.82));
    for (const z of side ? [-0.13, 0.23] : [-0.185, 0.16]) g.box(sLen / 2 - 0.02, 0.031, z, sLen - 0.06, 0.012, 0.02, { grain: 0 });
    g.pop().pop();
  }
  // a hide over the ridge, and battens to hold it
  g.stage(ST.roof).mat('thatch', HIDES[2]).rod(V(0, ridge + 0.012, zb - 0.03), V(0, ridge + 0.012, zf + 0.03), 0.03, 0.03, { seg: 8 });
  g.mat('wood', shade(OAK, 0.9));
  for (const dz of [-0.36, 0, 0.36]) g.box(0, ridge + 0.02, zc + dz, 0.1, 0.028, 0.03, { grain: 0 });

  // iron at the ends of the rails, and the hook the beam hangs from
  g.stage(ST.fit).mat('iron', BAND);
  for (const sx of [-1, 1]) for (const z of [zb + 0.02, zf - 0.02]) g.box(sx * rx, ry0 - 0.003, z, 0.076, rh + 0.006, 0.022);
  g.box(0, hang - 0.006, 0, 0.062, 0.062, 0.04);

  // whose it is: a shield over each open end, one on each slope, a pennant on the ridge
  const col = { field: LIV.main, charge: LIV.trim };
  heaterShield(g, 0, 0.54, zf - 0.014, 'f', 0.13, { ...col, kind: 'cross' });
  heaterShield(g, 0, 0.54, zb + 0.014, 'b', 0.12, { ...col, kind: 'pale' });
  for (const side of [0, Math.PI]) {
    g.push({ y: ridge, z: zc, ry: side }).push({ rz: -slope }).push({ x: 0.2, y: 0.04, z: side ? -0.33 : 0.33, rx: -HP, rz: HP });
    heaterShield(g, 0, 0, 0, 0, 0.15, { ...col, kind: side ? 'fess' : 'pale' });
    g.pop().pop().pop();
  }
  pennant(g, 0, ridge + 0.03, zc - 0.2, 0.32, { len: 0.32, fh: 0.095, ry: HP + 0.25, color: LIV.main, trim: LIV.trim });

  // the beam, hanging from the ridge by two slings that meet at the hook
  const b = new Geo(354);
  b.stage(ST.fit);
  const y = -drop, br = 0.052, zt = -0.56, zh = 0.47;
  b.mat('wood', shade(OAK, 0.95)).rod(V(0, y, zt), V(0, y, zh + 0.03), br * 0.92, br, { seg: 10 });
  b.mat('wood', '#c9ae84').cyl(0, 0, 0, br * 0.8, br * 0.8, 0.004, { x: 0, y, z: zt - 0.002, rx: HP, seg: 10 });
  b.mat('iron', BAND);
  for (const z of [zt + 0.03, -0.33, 0.33]) b.rod(V(0, y, z - 0.014), V(0, y, z + 0.014), br + 0.006, br + 0.006, { seg: 10 });
  // the head: an iron ram's head, socketed on the beam, with curling horns in the owner's metal
  b.mat('iron', '#9a9ca2').lathe(0, y, zh, [[0.06, 0], [0.068, 0.014], [0.068, 0.075], [0.064, 0.115], [0.053, 0.146], [0.034, 0.166], [0.001, 0.173]], { rx: HP, seg: 10 });
  b.mat('iron', '#8a8c90');
  for (let k = 0; k < 6; k++) stud(b, Math.cos(k * TAU / 6 + 0.5) * 0.068, y + Math.sin(k * TAU / 6 + 0.5) * 0.068, zh + 0.036, 0.009);
  b.mat('paint', shade(LIV.trim, 0.74));
  for (const sx of [-1, 1]) {
    // each horn sweeps back from the brow, down and round to the front, thinning as it goes
    const n = 8, at = (i) => {
      const t = i / n, th = 1.0 + t * 4.8, rho = 0.052 * (1 - 0.5 * t);
      return V(sx * (0.05 + 0.04 * t), y + 0.018 + Math.sin(th) * rho, zh + 0.066 + Math.cos(th) * rho);
    };
    for (let i = 0; i < n; i++) b.rod(at(i), at(i + 1.15), 0.022 * (1 - 0.8 * i / n), 0.022 * (1 - 0.8 * (i + 1) / n), { seg: 6 });
  }
  // slings
  b.mat('iron', DARK).torus(0, -0.022, 0, 0.018, 0.006, { ry: HP, seg: 8, tubeSeg: 4 });
  b.mat('rope', ROPE);
  for (const s of [-1, 1]) {
    for (const sx of [-1, 1]) b.rod(V(0, -0.035, s * 0.012), V(sx * 0.03, y + br * 0.8, s * 0.33), 0.0075, 0.0075, { seg: 5 });
    for (const o of [-0.022, 0.022]) b.rod(V(0, y, s * 0.33 + o - 0.006), V(0, y, s * 0.33 + o + 0.006), br + 0.011, br + 0.011, { seg: 10 });
  }

  return { parts: g.build({ grime: 0.14 }), height: 0.69, spin: [{ parts: b.build(), at: [0, hang, 0], axis: 'x', speed: 0 }] };
}
