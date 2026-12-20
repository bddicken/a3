// Craft and war-industry buildings: the two smithies, the two workshops, the
// stables and the siege workshop. Same conventions as buildings.js: centred on
// the origin, front is +z, 1 unit = 3.5 m, parts tagged by construction stage.

import * as THREE from 'three';
import { Geo, V } from '../geo.js';
import {
  HP, TAU, OAK, GREY, FRESH, IRON, FACE, ST, STONES, DRESSED, shade,
  stoneWall, timberBox, plankBox, door, windowAt, ivy, banner, gableRoof, leanRoof, chimney,
  barrel, crate, logPile, haystack, plankStack, bucket, trough, wheel, ladder, heaterShield,
} from '../kit.js';

const STEEL = '#e2e6ec', BRASS = '#d8b04a', SOOT = '#2a2724', ASH = '#b39c78';

// ------------------------------------------------------------ local props ----

// An anvil on an elm stump, a hammer left lying on its face.
function anvil(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0, s: o.s || 1 });
  g.mat('bark').cyl(0, 0, 0, 0.075, 0.088, 0.15, { seg: 10 });
  g.mat('wood', '#cdb890').cyl(0, 0.148, 0, 0.072, 0.072, 0.006, { seg: 10 });
  g.mat('iron', '#5a5c62');
  g.box(0, 0.154, 0, 0.11, 0.024, 0.07);
  g.box(0, 0.178, 0, 0.055, 0.042, 0.045);
  g.box(0.005, 0.22, 0, 0.15, 0.038, 0.06);
  g.cyl(0, 0, 0, 0.004, 0.026, 0.09, { x: 0.125, y: 0.24, z: 0, rz: -HP, seg: 8 }); // horn
  g.mat('wood', '#a88c66').rod(V(-0.05, 0.264, 0.012), V(0.05, 0.264, -0.04), 0.006);
  g.mat('iron', '#33353a').box(-0.05, 0.258, 0.013, 0.024, 0.024, 0.046, { ry: 0.5 });
  g.pop();
}

// A treadle grindstone in its frame, over a drip trough.
function grindstone(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) {
    g.rod(V(sx * 0.05, 0, -0.1), V(sx * 0.05, 0.2, 0), 0.012);
    g.rod(V(sx * 0.05, 0, 0.1), V(sx * 0.05, 0.2, 0), 0.012);
    g.box(sx * 0.05, 0.045, 0, 0.02, 0.02, 0.15, { grain: 2 });
  }
  g.mat('rock', '#cfc8b4').cyl(0, 0, 0, 0.105, 0.105, 0.04, { x: 0, y: 0.2, z: 0, rz: HP, seg: 16 });
  g.mat('iron', IRON).rod(V(-0.08, 0.2, 0), V(0.095, 0.2, 0), 0.007);
  g.rod(V(0.095, 0.2, 0), V(0.095, 0.15, 0.035), 0.005);
  g.mat('wood', '#a88c66').rod(V(0.09, 0.15, 0.035), V(0.13, 0.15, 0.035), 0.007);
  g.mat('wood', GREY).box(0, 0.02, 0, 0.07, 0.04, 0.22, { grain: 2 });
  g.pop();
}

// A sword standing on its pommel at the origin, point up; rotate to hang or lean it.
function sword(g, x, y, z, o = {}) {
  g.push({ x, y, z, rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0 });
  const len = o.len || 0.2;
  g.mat('iron', BRASS).sphere(0, 0, 0, 0.009, { seg: 6, rings: 4 });
  g.mat('leather', '#4a3222').rod(V(0, 0.005, 0), V(0, 0.05, 0), 0.006, 0.006, { seg: 6 });
  g.mat('iron', BRASS).box(0, 0.05, 0, 0.06, 0.01, 0.012);
  g.mat('iron', STEEL).box(0, 0.06, 0, 0.018, len, 0.005);
  g.box(0, 0.056 + len, 0, 0.0127, 0.0127, 0.005, { rz: Math.PI / 4 });
  g.pop();
}

// A shaft from a to b; o.head: 'spear' | 'halberd' | 'axe' puts ironwork at b.
function pole(g, a, b, o = {}) {
  g.mat('wood', o.tint || ASH).rod(a, b, o.r || 0.0075, (o.r || 0.0075) * 0.85, { seg: 6 });
  if (!o.head) return;
  const d = b.clone().sub(a).normalize();
  if (o.head === 'axe') {
    g.mat('iron', '#9ea3aa').box(b.x + 0.022, b.y - 0.045, b.z, 0.05, 0.05, 0.012);
    g.mat('iron', STEEL).box(b.x + 0.05, b.y - 0.05, b.z, 0.008, 0.06, 0.013);
    return;
  }
  g.mat('iron', STEEL).rod(b.clone(), b.clone().addScaledVector(d, 0.085), 0.012, 0.001, { seg: 4 });
  if (o.head === 'halberd') {
    g.box(b.x + 0.026, b.y - 0.055, b.z, 0.04, 0.06, 0.005);
    g.box(b.x - 0.02, b.y - 0.03, b.z, 0.03, 0.012, 0.005);
  }
}

// Finished arms on show: swords hung by their guards, pole-arms leaning.
function weaponRack(g, x, y, z, o = {}) {
  const W = o.w || 0.56;
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) {
    g.box(sx * W / 2, 0, 0, 0.035, 0.5, 0.035, { grain: 1 });
    g.box(sx * W / 2, 0, 0, 0.04, 0.03, 0.24, { grain: 2 });
    g.beam(V(sx * W / 2, 0.03, 0.1), V(sx * W / 2, 0.22, 0.012), 0.022, 0.022);
    g.beam(V(sx * W / 2, 0.03, -0.1), V(sx * W / 2, 0.22, -0.012), 0.022, 0.022);
  }
  g.box(0, 0.41, 0.012, W, 0.028, 0.028, { grain: 0 });
  g.box(0, 0.13, 0.012, W, 0.024, 0.024, { grain: 0 });
  const ns = o.swords ?? 4;
  for (let i = 0; i < ns; i++) sword(g, -W / 2 + 0.08 + i * 0.075, 0.468, 0.036, { rz: Math.PI, rx: -0.06, len: 0.19 + (i % 2) * 0.03 });
  const heads = ['halberd', 'spear', 'halberd'];
  for (let i = 0; i < 3; i++) {
    const px = W / 2 - 0.2 + i * 0.07;
    pole(g, V(px, 0, 0.13), V(px + 0.01, 0.62, 0.02), { head: heads[i] });
  }
  g.pop();
}

// A round shield hung on a wall face: plain iron, or painted wood quartered in two colours.
function shieldAt(g, x, y, z, face, r, o = {}) {
  g.push({ x, y, z, ry: typeof face === 'number' ? face : FACE[face] }).push({ rx: o.tilt || 0, rz: o.rz || 0 });
  if (o.colors) {
    for (let q = 0; q < 4; q++)
      g.mat('paint', o.colors[q % 2]).add(new THREE.CylinderGeometry(r, r, 0.014, 5, 1, false, q * HP, HP), { rx: HP, z: 0.012 });
    g.mat('iron', '#9a9ca2').torus(0, 0, 0.018, r - 0.005, 0.006, { seg: 16 });
    g.mat('iron', '#b8bcc4').sphere(0, 0, 0.02, r * 0.24, { sz: 0.7, seg: 8, rings: 5 });
  } else {
    g.mat('iron', o.tint || '#b4bac2').cyl(0, 0, 0, r, r, 0.012, { x: 0, y: 0, z: 0.012, rx: HP, seg: 16 });
    g.mat('iron', STEEL).torus(0, 0, 0.018, r - 0.006, 0.007, { seg: 16 });
    g.sphere(0, 0, 0.02, r * 0.3, { sz: 0.75, seg: 8, rings: 5 });
    g.mat('iron', '#7c8088');
    for (let k = 0; k < 6; k++) g.sphere(Math.cos(k * 1.047) * r * 0.66, Math.sin(k * 1.047) * r * 0.66, 0.019, 0.007, { seg: 5, rings: 3 });
  }
  g.pop().pop();
}

// A wooden cross-stand wearing a breastplate, pauldrons and a helmet.
function armourStand(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', OAK);
  g.box(0, 0, 0, 0.2, 0.022, 0.035, { grain: 0 });
  g.box(0, 0, 0, 0.035, 0.022, 0.2, { grain: 2 });
  g.box(0, 0.02, 0, 0.028, 0.4, 0.028, { grain: 1 });
  g.box(0, 0.33, 0, 0.24, 0.024, 0.024, { grain: 0 });
  g.mat('iron', STEEL);
  g.sphere(0, 0.28, 0.004, 0.088, { sx: 1, sy: 1.12, sz: 0.72, seg: 12, rings: 8 }); // cuirass
  g.box(0, 0.2, 0.062, 0.012, 0.16, 0.012, { rx: 0.08 }); // the ridge down its front
  g.lathe(0, 0.15, 0.004, [[0.096, 0], [0.084, 0.05], [0.074, 0.07]], { seg: 12, sz: 0.74 }); // fauld
  for (const sx of [-1, 1]) g.sphere(sx * 0.105, 0.34, 0, 0.042, { sy: 0.8, seg: 8, rings: 6 }); // pauldrons
  g.mat('iron', '#eceff4').sphere(0, 0.455, 0, 0.052, { sy: 1.08, seg: 10, rings: 7 }); // helm
  g.mat('iron', '#9ea3aa').torus(0, 0.44, 0, 0.053, 0.006, { rx: HP, seg: 12 });
  g.box(0, 0.4, 0.05, 0.012, 0.05, 0.008);
  g.mat('fabric', o.plume || '#3a6ea8').cyl(0, 0.5, -0.005, 0.004, 0.014, 0.06, { seg: 6, rx: -0.3 });
  g.pop();
}

// A leather jerkin displayed on a T-stand.
function jerkinStand(g, x, y, z, o = {}) {
  const c = o.tint || '#8a5a34';
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', OAK);
  g.box(0, 0, 0, 0.18, 0.02, 0.03, { grain: 0 });
  g.box(0, 0, 0, 0.03, 0.02, 0.18, { grain: 2 });
  g.box(0, 0.02, 0, 0.024, 0.4, 0.024, { grain: 1 });
  g.box(0, 0.345, 0, 0.3, 0.022, 0.022, { grain: 0 });
  g.mat('leather', c).lathe(0, 0.14, 0, [[0.082, 0], [0.074, 0.07], [0.086, 0.17], [0.07, 0.215], [0.03, 0.235]], { seg: 12, sz: 0.62 });
  for (const sx of [-1, 1]) g.rod(V(sx * 0.07, 0.345, 0), V(sx * 0.15, 0.33, 0), 0.04, 0.036, { seg: 8 });
  g.mat('leather', shade(c, 0.55)).torus(0, 0.215, 0, 0.076, 0.008, { rx: HP, sy: 0.62, seg: 12 }); // belt
  g.mat('iron', BRASS);
  for (let k = 0; k < 4; k++) g.sphere(0, 0.25 + k * 0.03, 0.052 - k * 0.002, 0.006, { seg: 5, rings: 3 }); // studs down the front
  g.pop();
}

// A hide laced into a pole frame to dry, leaning back a little.
function hideFrame(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 }).push({ rx: -0.16 });
  const w = 0.32, h = 0.42;
  g.mat('bark');
  for (const sx of [-1, 1]) g.rod(V(sx * w / 2, 0, 0), V(sx * w / 2, h + 0.04, 0), 0.011, 0.009, { seg: 6 });
  for (const yy of [0.05, h]) g.rod(V(-w / 2 - 0.03, yy, 0), V(w / 2 + 0.03, yy, 0), 0.009, 0.009, { seg: 6 });
  g.mat('leather', o.tint || '#c9a06a').sphere(0, (h + 0.05) / 2, 0, 0.13, { sx: 0.94, sy: 1.22, sz: 0.035, seg: 10, rings: 8 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.sphere(sx * 0.095, (h + 0.05) / 2 + sy * 0.125, 0, 0.04, { sx: 0.8, sy: 1.3, sz: 0.1, rz: -sx * sy * 0.6, seg: 7, rings: 5 });
  g.mat('rope', '#d8ccb0');
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU + 0.3, ex = Math.cos(a), ey = Math.sin(a);
    const fx = Math.max(-w / 2, Math.min(w / 2, ex * 0.3)), fy = Math.max(0.05, Math.min(h, (h + 0.05) / 2 + ey * 0.3));
    g.rod(V(ex * 0.118, (h + 0.05) / 2 + ey * 0.152, 0), V(fx, fy, 0), 0.0025, 0.0025, { seg: 4 });
  }
  g.pop();
  // a prop behind
  g.mat('bark').rod(V(0, 0, -0.2), V(0, 0.36, -0.058), 0.009, 0.008, { seg: 6 });
  g.pop();
}

// An unstrung bow hung on a wall face.
function bowAt(g, x, y, z, face, o = {}) {
  g.push({ x, y, z, ry: FACE[face] });
  const L = o.len || 0.32, n = 6, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1; pts.push(V(0.035 * (1 - t * t) - 0.01, t * L / 2, 0.016)); }
  g.mat('wood', o.tint || '#c9a060');
  for (let i = 0; i < n; i++) g.rod(pts[i], pts[i + 1], 0.0065 - Math.abs(i - 2.5) * 0.0008, 0.0065 - Math.abs(i - 2.5) * 0.0008, { seg: 5 });
  g.mat('leather', '#4a3222').rod(V(0.024, -0.025, 0.016), V(0.024, 0.025, 0.016), 0.008, 0.008, { seg: 6 });
  g.mat('wood', OAK).box(0.015, L / 2 - 0.04, 0.006, 0.03, 0.012, 0.03); // peg
  g.pop();
}

// A horse looking out over a half door: neck base at the origin, facing +z.
function horseHead(g, x, y, z, o = {}) {
  const c = o.tint || '#7a4a2a', dark = o.mane || shade(c, 0.4);
  g.push({ x, y, z, ry: o.ry || 0, s: o.s || 1 });
  g.mat('leather', c);
  g.rod(V(0, 0, -0.08), V(0, 0.1, 0.1), 0.062, 0.043, { seg: 9 });
  g.sphere(0, 0.105, 0.1, 0.046, { seg: 9, rings: 6 });
  g.rod(V(0, 0.115, 0.1), V(0, 0.035, 0.25), 0.043, 0.027, { seg: 9 });
  g.sphere(0, 0.031, 0.257, 0.029, { seg: 8, rings: 6 });
  g.sphere(0, 0.078, 0.13, 0.044, { sx: 1.05, seg: 8, rings: 6 }); // jowl
  g.mat('leather', shade(c, 0.55)).sphere(0, 0.024, 0.27, 0.021, { seg: 7, rings: 5 });
  for (const sx of [-1, 1]) {
    g.mat('leather', c).cyl(0, 0, 0, 0.001, 0.014, 0.05, { x: sx * 0.027, y: 0.168, z: 0.085, rz: -sx * 0.25, rx: 0.2, seg: 5 });
    g.mat('leather', '#17120e').sphere(sx * 0.037, 0.1, 0.14, 0.008, { seg: 5, rings: 4 });
  }
  g.mat('leather', dark).box(0, 0.078, 0.01, 0.018, 0.06, 0.2, { rx: -0.5 }); // mane
  g.sphere(0, 0.142, 0.118, 0.02, { sz: 1.4, seg: 6, rings: 4 }); // forelock
  if (o.blaze) g.mat('leather', '#f0e8d8').sphere(0, 0.1, 0.188, 0.018, { sx: 0.5, sz: 2.2, rx: 0.5, seg: 6, rings: 4 });
  g.mat('rope', '#d4c498').torus(0, 0.05, 0.222, 0.033, 0.004, { rx: 0.49, seg: 10 }); // halter
  g.pop();
}

// One stable door: the lower leaf shut, the upper leaf swung out, perhaps an occupant.
function stableDoor(g, x, y, z, w, h, o = {}) {
  const stage = g.stageId, hb = h * 0.5, paint = o.paint || '#c2602a';
  g.push({ x, y, z });
  g.stage(ST.upper).mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * (w / 2 + 0.018), 0, 0.014, 0.036, h + 0.02, 0.05, { grain: 1 });
  g.box(0, h, 0.016, w + 0.11, 0.045, 0.06, { grain: 0 });
  g.stage(ST.fit).mat('wood', '#17130f').box(0, 0, 0.002, w, h, 0.012);
  const n = 4, pw = w / n;
  for (let i = 0; i < n; i++) g.mat('paint', shade(paint, 0.86 + g.rng() * 0.26)).box(-w / 2 + pw * (i + 0.5), 0.004, 0.016, pw - 0.005, hb, 0.02, { grain: 1 });
  g.mat('wood', shade('#8f7252', 0.85)).box(0, hb - 0.03, 0.032, w - 0.02, 0.032, 0.012, { grain: 0 });
  g.box(0, 0.03, 0.032, w - 0.02, 0.03, 0.012, { grain: 0 });
  g.beam(V(-w / 2 + 0.02, 0.05, 0.034), V(w / 2 - 0.02, hb - 0.03, 0.034), 0.028, 0.01);
  g.mat('iron', IRON);
  for (const yy of [0.045, hb - 0.045]) g.box(-w / 2 + w * 0.3, yy, 0.04, w * 0.6, 0.016, 0.006);
  g.box(w / 2 - 0.03, hb - 0.09, 0.04, 0.035, 0.014, 0.008); // bolt
  // the upper leaf, hooked back at right angles to the wall
  g.push({ x: -w / 2 - 0.004, y: hb + 0.012, z: 0.03, ry: -1.42 });
  for (let i = 0; i < n; i++) g.mat('paint', shade(paint, 0.86 + g.rng() * 0.26)).box(pw * (i + 0.5), 0, 0, pw - 0.005, hb - 0.02, 0.018, { grain: 1 });
  g.mat('wood', shade('#8f7252', 0.85));
  for (const yy of [0.025, hb - 0.07]) g.box(w / 2, yy, 0.014, w - 0.02, 0.028, 0.01, { grain: 0 });
  g.pop();
  if (o.horse) horseHead(g, o.horse.dx || 0, hb + 0.02, 0.0, { s: 1.25, ...o.horse });
  g.stage(stage).pop();
}

// Post-and-rail paddock fence through a list of points.
function railFence(g, pts, o = {}) {
  const h = o.h || 0.27;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], len = a.distanceTo(b), n = Math.max(1, Math.round(len / 0.36));
    for (let i = (k ? 1 : 0); i <= n; i++) {
      const p = a.clone().lerp(b, i / n);
      g.mat('wood', OAK).box(p.x, 0, p.z, 0.04, h + 0.03, 0.04, { grain: 1, ry: g.rng() * 0.2 });
    }
    for (const yy of [h * 0.42, h * 0.9]) g.mat('wood', GREY).beam(V(a.x, yy, a.z), V(b.x, yy + (g.rng() - 0.5) * 0.012, b.z), 0.022, 0.03);
  }
}

// A saddle on a trestle, stirrups hanging.
function saddleRack(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', OAK).box(0, 0.22, 0, 0.3, 0.035, 0.04, { grain: 0 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.rod(V(sx * 0.13, 0, sz * 0.09), V(sx * 0.11, 0.23, sz * 0.012), 0.012);
  g.mat('fabric', '#b8342a').box(0, 0.256, 0, 0.17, 0.008, 0.2);
  g.mat('fabric', '#b8342a');
  for (const sz of [-1, 1]) g.box(0, 0.19, sz * 0.094, 0.17, 0.07, 0.006, { rx: -sz * 0.25 });
  g.mat('leather', '#6a3a22').sphere(0, 0.275, 0, 0.074, { sx: 1.05, sy: 0.42, sz: 1.15, seg: 10, rings: 6 });
  g.sphere(0.06, 0.292, 0, 0.034, { sy: 0.8, sz: 1.5, seg: 7, rings: 5 }); // cantle
  g.sphere(-0.062, 0.29, 0, 0.022, { seg: 6, rings: 4 }); // pommel
  for (const sz of [-1, 1]) {
    g.mat('leather', '#5a3020').box(-0.01, 0.17, sz * 0.085, 0.09, 0.095, 0.008, { rx: -sz * 0.22 });
    g.mat('leather', '#3a2418').rod(V(-0.01, 0.24, sz * 0.088), V(-0.01, 0.1, sz * 0.112), 0.004, 0.004, { seg: 4 });
    g.mat('iron', '#b8bcc4').torus(-0.01, 0.085, sz * 0.114, 0.018, 0.004, { ry: HP, seg: 8 });
  }
  g.pop();
}

function wheelbarrow(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  wheel(g, 0, 0.075, 0.2, 0.075);
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) {
    g.rod(V(sx * 0.03, 0.075, 0.2), V(sx * 0.1, 0.17, -0.34), 0.011, 0.009, { seg: 6 });
    g.rod(V(sx * 0.085, 0.14, -0.12), V(sx * 0.09, 0, -0.14), 0.011, 0.009, { seg: 6 });
  }
  g.push({ y: 0.14, z: -0.04, rx: 0.1 });
  g.mat('planks', '#a8947a').box(0, 0, 0, 0.2, 0.014, 0.3, { grain: 2 });
  for (const sx of [-1, 1]) g.box(sx * 0.105, 0.01, 0, 0.014, 0.085, 0.3, { grain: 2, rz: -sx * 0.22 });
  g.box(0, 0.01, 0.15, 0.2, 0.085, 0.014, { grain: 0, rx: 0.25 });
  if (o.load === 'hay') g.mat('thatch', '#d9c88e').sphere(0, 0.075, 0, 0.12, { sy: 0.6, sz: 1.2, seg: 9, rings: 6 });
  g.pop();
  g.pop();
}

// A work bench on four legs with a stretcher; its top is at y + 0.22.
function bench(g, x, y, z, w, d, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', o.tint || '#b89a70').box(0, 0.2, 0, w, 0.028, d, { grain: 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.025), 0.03, 0.2, 0.03, { grain: 1 });
  g.box(0, 0.06, 0, w - 0.06, 0.02, 0.025, { grain: 0 });
  g.pop();
}

// Squared posts on padstones with wall plates, ties and knee braces: the frame of an open hall.
function hallFrame(g, xs, zs, h) {
  const zc = (zs[0] + zs[1]) / 2, dz = zs[1] - zs[0], x0 = xs[0], x1 = xs[xs.length - 1];
  for (const x of xs)
    for (const z of zs) {
      g.stage(ST.base).mat('rock', STONES[2]).box(x, 0, z, 0.18, 0.05, 0.18, { ry: 0.2 });
      g.stage(ST.walls).mat('wood', OAK).box(x, 0.05, z, 0.08, h - 0.01, 0.08, { grain: 1 });
    }
  g.stage(ST.upper).mat('wood', OAK);
  for (const z of zs) {
    g.box((x0 + x1) / 2, h - 0.03, z, x1 - x0 + 0.1, 0.07, 0.07, { grain: 0 });
    for (const x of xs) for (const s of [-1, 1]) {
      if ((x === x0 && s < 0) || (x === x1 && s > 0)) continue;
      g.beam(V(x, h - 0.26, z), V(x + s * 0.24, h - 0.03, z), 0.045, 0.045);
    }
  }
  for (const x of xs) {
    g.box(x, h - 0.03, zc, 0.07, 0.07, dz + 0.07, { grain: 2 });
    for (const s of [-1, 1]) g.beam(V(x, h - 0.26, zc + s * (dz / 2)), V(x, h - 0.03, zc + s * (dz / 2 - 0.24)), 0.045, 0.045);
  }
}

// A painted board hung square to the wall from an iron bracket. o.emblem(g) draws
// the trade's device on each face: x across, y up from the board's middle, z out.
function tradeSign(g, x, y, z, face, o = {}) {
  const out = o.out || 0.3, bh = 0.21, bw = 0.21, stage = g.stageId, zc = out * 0.58;
  g.stage(ST.fit).push({ x, y, z, ry: FACE[face] });
  g.mat('iron', IRON).box(0, 0, out / 2, 0.014, 0.014, out);
  g.beam(V(0, -0.15, 0.004), V(0, -0.006, out * 0.62), 0.01, 0.01);
  g.sphere(0, 0.007, out + 0.008, 0.012, { seg: 6, rings: 4 });
  for (const s of [-1, 1]) g.box(0, -0.045, zc + s * (bw / 2 - 0.03), 0.005, 0.045, 0.005);
  g.mat('wood', OAK).box(0, -0.05 - bh - 0.012, zc, 0.026, bh + 0.024, bw + 0.024);
  for (const sx of [-1, 1]) {
    g.mat('paint', o.color || '#a52a22').box(sx * 0.0135, -0.05 - bh, zc, 0.003, bh, bw);
    g.push({ x: sx * 0.016, y: -0.05 - bh / 2, z: zc, ry: sx * HP });
    if (o.emblem) o.emblem(g);
    g.pop();
  }
  g.pop().stage(stage);
}

// Flames standing on a bed of coals; they light up at night.
function flames(g, x, y, z, s = 1, n = 5) {
  for (let k = 0; k < n; k++) {
    const a = k * 2.4, r = k ? 0.035 * s : 0;
    g.mat('glow', k % 2 ? '#ffb060' : '#ffffff').cone(x + Math.cos(a) * r, y, z + Math.sin(a) * r, (0.03 - k * 0.002) * s, (0.13 - k * 0.016) * s, { seg: 6 });
  }
}

// A straw archery butt on a tripod, with a few arrows in it.
function butt(g, x, z, ry = 0) {
  g.push({ x, y: 0, z, ry });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.rod(V(sx * 0.14, 0, 0.05), V(sx * 0.05, 0.44, -0.05), 0.011, 0.009, { seg: 5 });
  g.rod(V(0, 0, -0.22), V(0, 0.42, -0.06), 0.011, 0.009, { seg: 5 });
  g.push({ y: 0.27, z: -0.005, rx: -0.2 });
  g.mat('thatch', '#d8c68a').cyl(0, 0, 0, 0.155, 0.155, 0.065, { x: 0, y: 0, z: 0, rx: HP, seg: 14 });
  [['#f6f0e0', 0.13], ['#2f62b8', 0.092], ['#c23a2c', 0.058], ['#e8c044', 0.026]].forEach(([col, r], i) =>
    g.mat('paint', col).cyl(0, 0, 0, r, r, 0.004, { x: 0, y: 0, z: 0.034 + i * 0.002, rx: HP, seg: 14 }));
  for (const [ax, ay] of [[0.03, 0.02], [-0.05, 0.06], [0.07, -0.05]]) {
    g.mat('wood', '#c9b48c').rod(V(ax, ay, 0.03), V(ax * 1.3, ay * 1.2 + 0.02, 0.2), 0.003, 0.003, { seg: 4 });
    g.mat('fabric', '#f0ece0').box(ax * 1.28, ay * 1.19 + 0.012, 0.19, 0.003, 0.02, 0.03);
  }
  g.pop().pop();
}

// Finished bows hung on a rail, with axes and spears stood against it.
function bowRack(g, x, y, z, o = {}) {
  const W = o.w || 0.5;
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) {
    g.box(sx * W / 2, 0, 0, 0.035, 0.5, 0.035, { grain: 1 });
    g.box(sx * W / 2, 0, 0, 0.04, 0.03, 0.24, { grain: 2 });
    g.beam(V(sx * W / 2, 0.03, 0.1), V(sx * W / 2, 0.22, 0.012), 0.022, 0.022);
    g.beam(V(sx * W / 2, 0.03, -0.1), V(sx * W / 2, 0.22, -0.012), 0.022, 0.022);
  }
  g.box(0, 0.45, 0.012, W, 0.028, 0.028, { grain: 0 });
  g.box(0, 0.13, 0.012, W, 0.024, 0.024, { grain: 0 });
  ['#c9a060', '#b88a4a', '#d8b878'].forEach((t, i) => bowAt(g, -W / 2 + 0.07 + i * 0.085, 0.3, 0.026, 'f', { len: 0.34, tint: t }));
  pole(g, V(W / 2 - 0.17, 0, 0.13), V(W / 2 - 0.16, 0.5, 0.03), { head: 'axe', r: 0.008 });
  pole(g, V(W / 2 - 0.1, 0, 0.13), V(W / 2 - 0.09, 0.64, 0.02), { head: 'spear' });
  pole(g, V(W / 2 - 0.04, 0, 0.13), V(W / 2 - 0.03, 0.6, 0.02), { head: 'spear' });
  g.pop();
}

// A whole horse standing square, nose towards local +z; withers about 0.4 high.
function horse(g, x, y, z, o = {}) {
  const c = o.tint || '#8a5632', dark = o.mane || shade(c, 0.4);
  g.push({ x, y, z, ry: o.ry || 0, s: o.s || 1 });
  g.mat('leather', c);
  g.sphere(0, 0.3, 0, 0.1, { sx: 0.84, sy: 0.92, sz: 1.9, seg: 10, rings: 7 });
  g.sphere(0, 0.31, 0.14, 0.095, { sx: 0.86, seg: 9, rings: 6 });
  g.sphere(0, 0.315, -0.15, 0.1, { sx: 0.9, seg: 9, rings: 6 });
  for (const [lz, sx] of [[0.15, -1], [0.15, 1], [-0.17, -1], [-0.17, 1]]) {
    const kz = lz + (lz < 0 ? -0.018 : 0.006);
    g.mat('leather', c).rod(V(sx * 0.05, 0.28, lz), V(sx * 0.05, 0.14, kz), 0.032, 0.02, { seg: 6 });
    g.mat('leather', o.socks ? '#efe6d6' : c).rod(V(sx * 0.05, 0.14, kz), V(sx * 0.05, 0.025, lz), 0.018, 0.015, { seg: 6 });
    g.mat('leather', '#2a221c').cyl(sx * 0.05, 0, lz, 0.02, 0.024, 0.03, { seg: 6 });
  }
  horseHead(g, 0, 0.36, 0.2, { tint: c, mane: dark, blaze: o.blaze });
  g.mat('leather', dark).rod(V(0, 0.37, -0.235), V(0, 0.3, -0.29), 0.016, 0.02, { seg: 6 });
  g.rod(V(0, 0.3, -0.29), V(0, 0.12, -0.3), 0.022, 0.006, { seg: 6 });
  g.pop();
}

// A weathervane with a gilded running horse.
function horseVane(g, x, y, z, ry = 0.4) {
  g.mat('iron', IRON).rod(V(x, y, z), V(x, y + 0.32, z), 0.007, 0.004, { seg: 5 });
  g.box(x, y + 0.13, z, 0.17, 0.008, 0.008); g.box(x, y + 0.13, z, 0.008, 0.008, 0.17);
  g.push({ x, y: y + 0.21, z, ry });
  g.mat('paint', BRASS).box(0, 0.035, 0, 0.12, 0.05, 0.007);
  g.box(0.065, 0.07, 0, 0.034, 0.07, 0.007, { rz: -0.6 });
  g.box(0.1, 0.115, 0, 0.055, 0.024, 0.007, { rz: -0.35 });
  g.box(-0.07, 0.05, 0, 0.014, 0.06, 0.007, { rz: -1.0 });
  for (const [lx, rz] of [[0.05, -0.5], [0.03, 0.25], [-0.04, -0.3], [-0.055, 0.5]]) g.box(lx, -0.012, 0, 0.012, 0.055, 0.007, { rz });
  g.pop();
}

// A stone drinking trough.
function stoneTrough(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('rock', STONES[2]).box(0, 0, 0, 0.46, 0.09, 0.18);
  g.mat('rock', DRESSED);
  for (const s of [-1, 1]) { g.box(0, 0.09, s * 0.075, 0.47, 0.03, 0.035); g.box(s * 0.215, 0.09, 0, 0.04, 0.03, 0.12); }
  g.mat('glass', '#22323a').box(0, 0.1, 0, 0.4, 0.004, 0.12);
  g.pop();
}

// A trebuchet half built, standing at rest: its long axis along local x, the
// throwing arm reared up over the yard and the weight box still unboarded.
function trebuchet(g, NEW) {
  const zf = 0.2, ay = 0.92;
  g.mat('wood', OAK);
  for (const s of [-1, 1]) g.box(0, 0.015, s * zf, 0.98, 0.065, 0.075, { grain: 0 });
  for (const x of [-0.44, 0, 0.44]) g.box(x, 0.07, 0, 0.07, 0.055, 2 * zf + 0.16, { grain: 2 });
  g.mat('wood', NEW);
  for (const s of [-1, 1]) {
    for (const sx of [-1, 1]) g.beam(V(sx * 0.33, 0.08, s * zf), V(sx * 0.02, ay + 0.03, s * zf), 0.06, 0.06);
    g.box(0, 0.44, s * zf, 0.4, 0.05, 0.045, { grain: 0 });
    g.mat('wood', OAK).box(0, ay - 0.04, s * zf, 0.13, 0.11, 0.085); // bearing blocks
    g.mat('wood', NEW);
  }
  // the side braces are cut, and lie ready at the head of the frame
  g.box(0.62, 0, 0.02, 0.56, 0.045, 0.045, { grain: 0, ry: 1.42 });
  g.box(0.68, 0, -0.03, 0.56, 0.045, 0.045, { grain: 0, ry: 1.52 });
  g.mat('iron', IRON).rod(V(0, ay, -zf - 0.07), V(0, ay, zf + 0.07), 0.02, 0.02, { seg: 8 });
  // the arm
  const dir = V(Math.cos(1.2), Math.sin(1.2), 0), ax = V(0, ay, 0);
  const tail = ax.clone().addScaledVector(dir, -0.3), mid = ax.clone().addScaledVector(dir, 0.4), tip = ax.clone().addScaledVector(dir, 1.02);
  g.mat('wood', NEW).beam(tail, mid, 0.085, 0.07);
  g.beam(mid.clone().addScaledVector(dir, -0.04), tip, 0.06, 0.05);
  g.mat('rope', '#c8b488');
  for (const k of [0.3, 0.44]) g.rod(ax.clone().addScaledVector(dir, k - 0.016), ax.clone().addScaledVector(dir, k + 0.016), 0.056, 0.056, { seg: 8 });
  g.mat('iron', IRON).rod(tip, tip.clone().addScaledVector(dir, 0.07).add(V(0.03, 0, 0)), 0.008, 0.004, { seg: 5 });
  // sling, hanging slack from the tip
  const pouch = V(tip.x + 0.02, tip.y - 0.62, 0);
  g.mat('rope', '#c8b488');
  for (const s of [-1, 1]) g.rod(tip.clone().add(V(0, 0, s * 0.012)), pouch.clone().add(V(0, 0.03, s * 0.04)), 0.004, 0.004, { seg: 4 });
  g.mat('leather', '#6a4a30').sphere(pouch.x, pouch.y, 0, 0.055, { sy: 0.45, sx: 0.8, seg: 8, rings: 5 });
  // the weight box hung from the arm's butt: frame up, two sides boarded, stones going in
  const bxc = tail.x, byt = tail.y - 0.06, bh = 0.3, bw = 0.26, bd = 0.26, by0 = byt - 0.08 - bh;
  g.mat('iron', IRON);
  for (const s of [-1, 1]) g.box(bxc, byt - 0.09, s * 0.06, 0.02, 0.16, 0.012);
  g.rod(V(bxc, tail.y, -0.09), V(bxc, tail.y, 0.09), 0.012, 0.012, { seg: 6 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) for (const s of [-1, 1]) g.box(bxc + sx * (bw / 2 - 0.018), by0, s * (bd / 2 - 0.018), 0.036, bh, 0.036, { grain: 1 });
  for (const yy of [by0, by0 + bh - 0.035]) {
    for (const s of [-1, 1]) g.box(bxc, yy, s * (bd / 2 - 0.018), bw, 0.035, 0.036, { grain: 0 });
    for (const sx of [-1, 1]) g.box(bxc + sx * (bw / 2 - 0.018), yy, 0, 0.036, 0.035, bd, { grain: 2 });
  }
  g.mat('planks', NEW).box(bxc, by0, 0, bw - 0.03, 0.014, bd - 0.03, { grain: 0 });
  for (let i = 0; i < 4; i++) {
    g.mat('planks', shade(NEW, 0.86 + g.rng() * 0.24)).box(bxc - bw / 2 + 0.035 + i * ((bw - 0.07) / 3), by0 + 0.03, -bd / 2 + 0.006, (bw - 0.07) / 3 - 0.004, bh - 0.06, 0.012, { grain: 1 });
    g.mat('planks', shade(NEW, 0.86 + g.rng() * 0.24)).box(bxc - bw / 2 + 0.006, by0 + 0.03, -bd / 2 + 0.035 + i * ((bd - 0.07) / 3), 0.012, bh - 0.06, (bd - 0.07) / 3 - 0.004, { grain: 1 });
  }
  for (const [ox, oz, oy, r] of [[-0.05, -0.04, 0, 0.05], [0.05, 0.04, 0, 0.048], [0.04, -0.06, 0.01, 0.04], [-0.04, 0.06, 0, 0.045], [0, 0, 0.07, 0.045]])
    g.mat('rock', STONES[Math.floor(g.rng() * STONES.length)]).sphere(bxc + ox, by0 + 0.014 + r * 0.85 + oy, oz, r, { sy: 0.85, seg: 7, rings: 5 });
  // windlass at the tail of the frame
  g.mat('wood', OAK);
  for (const s of [-1, 1]) g.box(-0.44, 0.08, s * zf, 0.06, 0.2, 0.06, { grain: 1 });
  g.rod(V(-0.44, 0.24, -zf - 0.05), V(-0.44, 0.24, zf + 0.05), 0.026, 0.026, { seg: 8 });
  g.mat('rope', '#c8b488').rod(V(-0.44, 0.24, -0.07), V(-0.44, 0.24, 0.07), 0.034, 0.034, { seg: 8 });
  g.mat('wood', ASH);
  for (const s of [-1, 1]) { g.rod(V(-0.44, 0.13, s * (zf + 0.04)), V(-0.44, 0.35, s * (zf + 0.04)), 0.006); g.rod(V(-0.55, 0.24, s * (zf + 0.04)), V(-0.33, 0.24, s * (zf + 0.04)), 0.006); }
}

// A ballista on its stand, aimed along local +z: stock, torsion frame, bow arms and a bolt in the groove.
function ballista(g, x, y, z, o = {}) {
  g.push({ x, y, z, ry: o.ry || 0 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) {
    g.rod(V(sx * 0.14, 0, 0.1), V(sx * 0.03, 0.27, 0.02), 0.014, 0.012, { seg: 6 });
    g.rod(V(sx * 0.12, 0, -0.16), V(sx * 0.02, 0.24, -0.06), 0.014, 0.012, { seg: 6 });
  }
  g.box(0, 0.09, -0.03, 0.22, 0.02, 0.02, { grain: 0 });
  g.push({ y: 0.27, rx: -0.14 });
  g.mat('wood', o.tint || '#d2b684').box(0, 0, -0.06, 0.05, 0.045, 0.56, { grain: 2 });
  g.mat('wood', OAK);
  for (const sx of [-1, 1]) g.box(sx * 0.075, -0.03, 0.2, 0.035, 0.15, 0.05, { grain: 1 });
  for (const yy of [-0.04, 0.1]) g.box(0, yy, 0.2, 0.2, 0.026, 0.055, { grain: 0 });
  g.mat('rope', '#c8b488');
  for (const sx of [-1, 1]) g.rod(V(sx * 0.05, -0.02, 0.2), V(sx * 0.05, 0.1, 0.2), 0.016, 0.016, { seg: 6 });
  for (const sx of [-1, 1]) {
    g.mat('wood', ASH).rod(V(sx * 0.05, 0.045, 0.2), V(sx * 0.27, 0.05, 0.13), 0.013, 0.008, { seg: 6 });
    g.mat('rope', '#e0d6b4').rod(V(sx * 0.27, 0.05, 0.13), V(0, 0.052, -0.14), 0.003, 0.003, { seg: 4 });
  }
  g.mat('wood', ASH).rod(V(0, 0.056, -0.14), V(0, 0.056, 0.3), 0.006, 0.006, { seg: 5 });
  g.mat('iron', STEEL).rod(V(0, 0.056, 0.3), V(0, 0.056, 0.37), 0.011, 0.001, { seg: 4 });
  g.mat('iron', IRON).box(0, 0.02, -0.3, 0.07, 0.03, 0.03);
  g.pop().pop();
}

// -------------------------------------------------------------- buildings ----

// Weapon smithy: a stone forge with a tiled roof and an open forge bay under a
// lean-to on its left, the hearth glowing at the front of the bay.
export function weaponsmith() {
  const g = new Geo(61);
  const RED = '#a52a22';
  const cx = 0.3, cz = -0.3, w = 1.2, d = 1.0, ph = 0.06, h = 0.62; // x -0.3..0.9, z -0.8..0.2
  const front = cz + d / 2 + 0.004, dx = 0.2, dw = 0.27, dh = 0.48, wl = cx - w / 2;
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w + 0.1, ph + 0.04, d + 0.1, { size: 1.4, quoins: false });
  g.mat('rock', STONES[6]).box(-0.62, 0, -0.3, 0.68, 0.035, 0.94); // flagged floor of the forge bay
  g.stage(ST.walls);
  stoneWall(g, cx, ph, cz, w, h, d, { size: 1.05, holes: [
    { face: 'f', x0: dx - dw / 2 - 0.14, x1: dx + dw / 2 + 0.14, y0: 0, y1: dh + 0.1 },
    { face: 'f', x0: -0.3 - 0.1, x1: -0.3 + 0.1, y0: 0.22, y1: 0.42 },
    { face: 'r', x0: -0.1, x1: 0.1, y0: 0.22, y1: 0.42 },
  ] });
  door(g, cx + dx, ph, front, 'f', dw, dh, { paint: RED, frame: 'stone', lantern: 'l', grille: true });
  windowAt(g, cx - 0.3, ph + 0.22, front + 0.01, 'f', 0.16, 0.2, { shutter: RED });
  windowAt(g, cx + w / 2 + 0.014, ph + 0.22, cz, 'r', 0.16, 0.2, { shutter: RED });
  gableRoof(g, cx, ph + h, cz, w, d, 0.5, { key: 'roofTile', gable: 'stone', over: 0.08, overG: 0.07 });
  // a painted sign board on the street gable: crossed blades
  g.stage(ST.fit).push({ x: cx + w / 2 + 0.03, y: ph + h + 0.14, z: cz, ry: HP });
  g.mat('paint', RED).box(0, -0.085, 0.004, 0.36, 0.17, 0.014);
  g.mat('wood', OAK).box(0, -0.1, 0, 0.39, 0.02, 0.02).box(0, 0.08, 0, 0.39, 0.02, 0.02);
  sword(g, -0.1, -0.045, 0.02, { rz: -1.15, len: 0.15 });
  sword(g, 0.1, -0.045, 0.024, { rz: 1.15, len: 0.15 });
  g.pop();
  // the trade's sign by the door, a louvred vent astride the ridge, and the smiths' colours
  tradeSign(g, cx + w / 2 - 0.07, ph + h, front, 'f', { color: RED, emblem: (q) => {
    sword(q, 0.05, -0.08, 0.004, { rz: 0.62, len: 0.1 }); sword(q, -0.05, -0.08, 0.009, { rz: -0.62, len: 0.1 });
  } });
  g.stage(ST.roof).mat('wood', '#2c241c').box(cx - 0.12, ph + h + 0.4, cz, 0.3, 0.16, 0.2);
  g.mat('wood', OAK);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) g.box(cx - 0.12, ph + h + 0.445 + k * 0.036, cz + s * 0.104, 0.31, 0.012, 0.03, { rx: s * 0.5, grain: 0 });
  gableRoof(g, cx - 0.12, ph + h + 0.56, cz, 0.3, 0.24, 0.085, { key: 'roofTile', over: 0.035, overG: 0.035 });
  banner(g, cx + w / 2 - 0.03, ph + h + 0.4, cz, 0.64, { color: RED, trim: BRASS, ry: Math.PI - 0.3 });

  // the forge bay: posts and a tiled lean-to against the left gable
  g.stage(ST.upper).mat('wood', OAK);
  for (const z of [-0.7, 0.1]) g.box(-0.92, 0.03, z, 0.065, 0.46, 0.065, { grain: 1 });
  g.box(-0.92, 0.485, -0.3, 0.06, 0.055, 0.9, { grain: 2 });
  g.beam(V(-0.92, 0.32, 0.1), V(-0.92, 0.49, -0.08), 0.04, 0.04);
  g.beam(V(-0.92, 0.32, -0.7), V(-0.92, 0.49, -0.52), 0.04, 0.04);
  leanRoof(g, wl - 0.01, 0.69, -0.3, 'l', 0.9, 0.7, 0.24, 'roofTile', {});
  // hearth, at the open front of the bay where its glow shows
  g.stage(ST.walls);
  stoneWall(g, -0.5, 0.03, -0.1, 0.36, 0.23, 0.4, { size: 0.75, quoins: false });
  g.mat('rock', '#3a3632').box(-0.5, 0.26, -0.1, 0.31, 0.018, 0.35);
  g.stage(ST.fit).mat('glow', '#ffffff').box(-0.5, 0.272, -0.08, 0.2, 0.026, 0.22);
  for (let k = 0; k < 9; k++) g.mat('rock', k % 3 ? SOOT : '#4a3028').blob(-0.5 + (g.rng() - 0.5) * 0.24, 0.29, -0.08 + (g.rng() - 0.5) * 0.28, 0.02 + g.rng() * 0.012, { detail: 0 });
  for (let k = 0; k < 3; k++) g.mat('glow', '#ffffff').blob(-0.5 + (k - 1) * 0.05, 0.3, -0.08 + (g.rng() - 0.5) * 0.1, 0.018, { detail: 0 });
  flames(g, -0.5, 0.29, -0.07, 0.95);
  // a sword blank heating in the fire, tongs beside it
  g.mat('iron', '#c86a3a').box(-0.44, 0.3, 0.0, 0.016, 0.006, 0.24, { ry: 0.25 });
  g.mat('iron', SOOT).rod(V(-0.62, 0.285, 0.02), V(-0.6, 0.3, 0.2), 0.004);
  // smoke hood on iron legs, and the stack through the lean-to
  g.stage(ST.upper).mat('iron', IRON);
  for (const [px, pz] of [[-0.66, 0.08], [-0.34, 0.08], [-0.66, -0.28], [-0.34, -0.28]]) g.rod(V(px, 0.26, pz), V(-0.48 + (px + 0.5) * 0.85, 0.52, -0.12 + (pz + 0.1) * 0.85), 0.007);
  g.mat('rock', '#8f887c').cyl(-0.48, 0.5, -0.12, 0.1, 0.25, 0.27, { seg: 4, ry: Math.PI / 4 });
  stoneWall(g, -0.46, 0.6, -0.14, 0.28, 0.52, 0.28, { size: 0.8, quoins: false });
  g.mat('rock', DRESSED).box(-0.46, 1.12, -0.14, 0.32, 0.035, 0.32);
  chimney(g, -0.46, 1.155, -0.14, 0.21, 0.4);
  g.stage(ST.fit).mat('glow', '#ffb060').cyl(-0.46, 1.66, -0.14, 0.03, 0.03, 0.01, { seg: 8 });
  // bellows behind the hearth
  g.stage(ST.fit).mat('wood', OAK).box(-0.5, 0.2, -0.46, 0.16, 0.014, 0.26, { rx: 0.12 });
  g.box(-0.5, 0.28, -0.47, 0.16, 0.014, 0.26, { rx: -0.1 });
  g.mat('leather', '#5a3a26').box(-0.5, 0.215, -0.47, 0.14, 0.065, 0.2);
  g.mat('iron', IRON).rod(V(-0.5, 0.24, -0.34), V(-0.5, 0.25, -0.27), 0.012, 0.006);
  // charcoal heap and a tool rail in the back of the bay
  g.mat('rock', SOOT).lathe(-0.78, 0.03, -0.52, [[0.15, 0], [0.09, 0.06], [0.001, 0.11]], { seg: 9 });
  g.mat('wood', OAK).box(wl - 0.02, 0.42, -0.5, 0.02, 0.025, 0.36, { grain: 2 });
  for (let k = 0; k < 4; k++) {
    g.mat('wood', ASH).rod(V(wl - 0.035, 0.42, -0.64 + k * 0.09), V(wl - 0.035, 0.24, -0.64 + k * 0.09), 0.005);
    g.mat('iron', '#33353a').box(wl - 0.035, 0.2, -0.64 + k * 0.09, 0.022, 0.045, 0.03);
  }

  // yard: anvil, quench trough, grindstone, the day's work on a rack
  anvil(g, -0.6, 0, 0.44, { ry: 0.35 });
  g.mat('glow', '#ff9a50').box(-0.6, 0.262, 0.47, 0.2, 0.006, 0.016, { ry: -0.45 }); // a blade on the anvil, still orange from the fire
  trough(g, -0.08, 0, 0.44, { ry: HP });
  grindstone(g, 0.04, 0, 0.8, { ry: 0.5 });
  weaponRack(g, -0.62, 0, 0.84, { w: 0.58 });
  barrel(g, 0.87, 0, 0.36);
  sword(g, 0.87, 0.41, 0.36, { rz: Math.PI - 0.15, len: 0.2 }); // quenching, point down in the barrel
  crate(g, 0.84, 0, 0.74, { ry: 0.2 });
  for (let k = 0; k < 4; k++) g.mat('iron', '#63666c').box(0.84 + (g.rng() - 0.5) * 0.02, 0.15 + (k >> 1) * 0.016, 0.71 + (k % 2) * 0.05, 0.17, 0.014, 0.03, { ry: 0.2 });
  ivy(g, cx + w / 2 + 0.02, ph, cz - 0.32, 'r', 0.34, 0.5);
  return { parts: g.build({ grime: 0.25 }), height: ph + h + 0.56, smoke: [-0.46, 1.8, -0.14] };
}

// Armour smithy: gable-on to the street under blue-grey shingles, with a great
// stepped chimney up its left wall and the hearth mouth glowing at its foot.
export function armorsmith() {
  const g = new Geo(62);
  const BLU = '#3a6ea8';
  const cx = 0.3, cz = -0.25, w = 1.2, d = 1.05, ph = 0.06, h = 0.6; // x -0.3..0.9, z -0.775..0.275
  const front = cz + d / 2 + 0.004, dx = 0.2, dw = 0.27, dh = 0.5, rise = 0.07;
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w + 0.1, ph + 0.04, d + 0.1, { size: 1.4, quoins: false });
  g.stage(ST.walls);
  stoneWall(g, cx, ph, cz, w, h, d, { size: 1.0, holes: [
    { face: 'f', arch: true, cx: dx, hs: dh - rise, a: dw / 2 + 0.085, b: rise + 0.085 },
    { face: 'f', x0: -0.32 - 0.105, x1: -0.32 + 0.105, y0: 0.22, y1: 0.42 },
    { face: 'r', x0: -0.115, x1: 0.115, y0: 0.2, y1: 0.455 },
  ] });
  door(g, cx + dx, ph, front, 'f', dw, dh, { paint: BLU, frame: 'stone', arch: rise, lantern: 'l' });
  windowAt(g, cx - 0.32, ph + 0.22, front + 0.01, 'f', 0.17, 0.2, { shutter: BLU });
  windowAt(g, cx + w / 2 + 0.004, ph + 0.24, cz, 'r', 0.13, 0.16, { stone: true });
  gableRoof(g, cx, ph + h, cz, d, w, 0.62, { key: 'shingle', tint: '#8c93a2', ry: HP, gable: 'plaster', gableTint: '#f2e6c8', gableFrame: true, over: 0.08, overG: 0.07 });
  // the trade shown on the walls: iron shields on the gable and the side
  g.stage(ST.fit);
  shieldAt(g, cx, ph + h + 0.24, cz + d / 2 + 0.036, 'f', 0.105);
  for (const s of [-1, 1]) shieldAt(g, cx + w / 2 + 0.035, ph + 0.34, cz + s * 0.33, 'r', 0.085, { tint: s > 0 ? '#b4bac2' : '#9aa6b8' });
  tradeSign(g, cx + w / 2 - 0.07, ph + h, front, 'f', { color: BLU, emblem: (q) => shieldAt(q, 0, 0, 0, 0, 0.075) });
  banner(g, cx, ph + h + 0.54, cz + d / 2 - 0.05, 0.62, { color: BLU, trim: '#e8ecf2', ry: 0.3 });

  // chimney breast against the left wall, stepped in twice on the way up
  g.stage(ST.walls);
  stoneWall(g, -0.47, 0, -0.1, 0.36, 0.62, 0.52, { size: 0.9, quoins: false, holes: [{ face: 'f', arch: true, cx: 0, hs: 0.15, a: 0.105, b: 0.1 }] });
  g.mat('rock', '#1c1916').box(-0.47, 0.02, 0.155, 0.2, 0.235, 0.02);
  g.mat('rock', DRESSED).box(-0.47, 0, 0.27, 0.34, 0.04, 0.2); // hearth stone
  g.stage(ST.fit).mat('glow', '#ffffff').box(-0.47, 0.035, 0.172, 0.15, 0.06, 0.014);
  for (let k = 0; k < 3; k++) g.mat('glow', '#ffffff').cone(-0.47 + (k - 1) * 0.045, 0.09, 0.172, 0.02, 0.06 + (k % 2) * 0.03, { seg: 5 });
  for (let k = 0; k < 5; k++) g.mat('rock', SOOT).blob(-0.47 + (g.rng() - 0.5) * 0.16, 0.05, 0.2 + g.rng() * 0.03, 0.02, { detail: 0 });
  flames(g, -0.47, 0.045, 0.2, 0.8, 4);
  g.stage(ST.upper);
  g.mat('rock', DRESSED).box(-0.47, 0.62, -0.1, 0.38, 0.03, 0.54);
  stoneWall(g, -0.45, 0.65, -0.1, 0.29, 0.4, 0.38, { size: 0.8, quoins: false });
  g.mat('rock', DRESSED).box(-0.45, 1.05, -0.1, 0.31, 0.028, 0.4);
  chimney(g, -0.44, 1.075, -0.1, 0.21, 0.42);
  g.stage(ST.fit).mat('glow', '#ffb060').cyl(-0.44, 1.6, -0.1, 0.03, 0.03, 0.01, { seg: 8 });

  // yard
  g.stage(ST.fit);
  anvil(g, -0.62, 0, 0.6, { ry: -0.5 });
  armourStand(g, -0.1, 0, 0.72, { ry: 0.25, plume: BLU });
  armourStand(g, 0.84, 0, 0.84, { ry: -0.35, plume: '#c8342a' });
  // bench under the window with helmets waiting for their straps
  bench(g, -0.03, 0, front + 0.1, 0.4, 0.11);
  for (const [bx, t] of [[-0.13, '#dfe3ea'], [0.0, '#c4cad4'], [0.12, '#e8ebf0']]) {
    g.mat('iron', t).sphere(bx, 0.242, front + 0.1, 0.042, { sy: 1.05, t0: 0, t1: HP * 1.15, seg: 9, rings: 5 });
    g.mat('iron', '#8a8f98').torus(bx, 0.233, front + 0.1, 0.042, 0.005, { rx: HP, seg: 10 });
  }
  // bar iron, stacked crosswise
  for (let l = 0; l < 3; l++)
    for (let k = 0; k < 3; k++) g.mat('iron', '#5e6168').box(0.86 + (l % 2 ? (k - 1) * 0.05 : 0), 0.004 + l * 0.02, 0.56 + (l % 2 ? 0 : (k - 1) * 0.05), l % 2 ? 0.03 : 0.17, 0.018, l % 2 ? 0.17 : 0.03);
  barrel(g, -0.84, 0, 0.26);
  g.mat('glass', '#22323a').cyl(-0.84, 0.262, 0.26, 0.068, 0.068, 0.004, { seg: 12 });
  bucket(g, 0.88, 0, 0.36);
  shieldAt(g, -0.3, 0.1, 0.9, -0.3, 0.1, { tilt: -0.5 }); // one more, leaning on its rim in the yard
  g.mat('wood', OAK).rod(V(-0.27, 0, 0.82), V(-0.29, 0.16, 0.89), 0.008);
  shieldAt(g, -0.52, 0.09, 0.92, 0.15, 0.09, { tilt: -0.5, tint: '#9aa6b8' });
  g.mat('wood', OAK).rod(V(-0.54, 0, 0.85), V(-0.53, 0.15, 0.91), 0.008);
  return { parts: g.build({ grime: 0.25 }), height: ph + h + 0.68, smoke: [-0.44, 1.62, -0.1] };
}

// Weapon workshop: a carpenter's boarded shop under shingles, half of it an
// open work bay; spears, bows and axes stand about in the yard.
export function weaponshop() {
  const g = new Geo(63);
  const GRN = '#3f8a3a';
  const cz = -0.25, d = 1.0, h = 0.62, front = cz + d / 2, fl = 0.06; // z -0.75..0.25, x -0.9..0.9
  g.stage(ST.base);
  stoneWall(g, 0, 0, cz, 1.86, fl, d + 0.08, { size: 1.3, quoins: false });
  // the enclosed shop on the right
  g.stage(ST.walls);
  stoneWall(g, 0.45, fl - 0.02, cz, 0.94, 0.2, d + 0.04, { size: 0.8, quoins: false, holes: [{ face: 'f', x0: 0.05 - 0.17, x1: 0.05 + 0.17, y0: -0.05, y1: 0.3 }] });
  g.stage(ST.upper);
  plankBox(g, 0.45, 0.2, cz, 0.9, h - 0.2, d, { tint: '#c8a878' });
  door(g, 0.5, fl, front + 0.03, 'f', 0.26, 0.5, { paint: GRN, brace: true, frame: 'timber', lantern: 'l' });
  windowAt(g, 0.9 + 0.016, 0.3, cz, 'r', 0.17, 0.19, { shutter: GRN, flowers: ['#f6c832', '#fbf6ea', '#e23a34'] });
  g.stage(ST.fit);
  bowAt(g, 0.72, 0.4, front + 0.024, 'f', { len: 0.34 });
  bowAt(g, 0.78, 0.39, front + 0.024, 'f', { len: 0.3, tint: '#b88a4a' });
  tradeSign(g, 0.86, h, front + 0.014, 'f', { color: GRN, emblem: (q) => {
    bowAt(q, -0.04, 0, 0, 'f', { len: 0.16, tint: '#e8c044' });
    pole(q, V(-0.07, -0.085, 0.02), V(0.03, 0.015, 0.02), { head: 'spear', r: 0.004, tint: '#f2ead8' });
  } });
  // the open bay on the left: posts, plates, a boarded back and end
  g.stage(ST.walls).mat('wood', OAK);
  for (const z of [cz - d / 2 + 0.04, front - 0.04]) g.box(-0.86, fl, z, 0.075, h - fl - 0.02, 0.075, { grain: 1 });
  g.stage(ST.upper).mat('wood', OAK);
  g.box(-0.45, h - 0.07, front - 0.04, 0.9, 0.07, 0.065, { grain: 0 });
  g.box(-0.45, h - 0.07, cz - d / 2 + 0.04, 0.9, 0.07, 0.065, { grain: 0 });
  g.box(-0.86, h - 0.07, cz, 0.065, 0.07, d - 0.08, { grain: 2 });
  g.beam(V(-0.86, h - 0.3, front - 0.04), V(-0.62, h - 0.07, front - 0.04), 0.045, 0.045);
  g.beam(V(-0.02, h - 0.3, front - 0.04), V(-0.26, h - 0.07, front - 0.04), 0.045, 0.045);
  plankBox(g, -0.45, fl, cz - d / 2 + 0.035, 0.84, h - fl - 0.08, 0.04, { tint: GREY });
  plankBox(g, -0.87, fl, cz - 0.02, 0.04, h - fl - 0.08, d - 0.2, { tint: GREY });
  gableRoof(g, 0, h, cz, 1.8, d, 0.5, { key: 'shingle', tint: '#b98a58', gable: 'paint', gableTint: GRN, over: 0.08, overG: 0.07, moss: 0.12 });
  // a green-painted board along the bay's front plate
  g.stage(ST.fit).mat('paint', GRN).box(-0.45, h - 0.062, front - 0.004, 0.84, 0.045, 0.012);

  // in the bay: a shaving horse at the front, timber and shafts behind
  g.mat('wood', '#b89a70').box(-0.48, fl + 0.13, 0.02, 0.46, 0.035, 0.07, { grain: 0 });
  g.mat('wood', OAK);
  for (const [lx, lz] of [[-0.68, 0.07], [-0.68, -0.03], [-0.28, 0.07], [-0.28, -0.03]]) g.rod(V(lx, fl, lz + (lz > 0.02 ? 0.04 : -0.04)), V(lx + (lx < -0.5 ? 0.03 : -0.03), fl + 0.14, 0.02), 0.012);
  g.beam(V(-0.36, fl + 0.05, 0.02), V(-0.32, fl + 0.3, 0.02), 0.03, 0.03); // the clamp
  g.box(-0.32, fl + 0.28, 0.02, 0.05, 0.035, 0.09);
  g.box(-0.48, fl + 0.165, 0.02, 0.3, 0.02, 0.06, { rz: 0.14 });
  g.mat('wood', '#d8b878').rod(V(-0.62, fl + 0.2, 0.02), V(-0.2, fl + 0.26, 0.025), 0.007, 0.006, { seg: 6 }); // a stave being shaved
  for (let k = 0; k < 7; k++) pole(g, V(-0.74 + (k % 3) * 0.03, fl, -0.52 + (k % 2) * 0.03), V(-0.8 + (k % 3) * 0.012, 0.56, -0.66 + (k % 2) * 0.01));
  plankStack(g, -0.36, fl, -0.52, 0.5, 3, { ry: HP });
  // shavings
  for (let k = 0; k < 12; k++) g.mat('wood', FRESH).torus(-0.5 + (g.rng() - 0.5) * 0.5, fl + 0.012, 0.12 + (g.rng() - 0.5) * 0.14, 0.012 + g.rng() * 0.008, 0.003, { rx: g.rng() * 3, ry: g.rng() * 3, seg: 7 });
  g.mat('thatch', '#ead9b0').lathe(-0.6, fl, 0.14, [[0.1, 0], [0.05, 0.03], [0.001, 0.045]], { seg: 8 });

  // yard: bench with a bow in the vice, spears in a barrel, axes in the block
  bench(g, -0.55, 0, 0.56, 0.46, 0.15, { tint: '#c9ac80' });
  g.mat('iron', IRON).box(-0.4, 0.228, 0.6, 0.05, 0.04, 0.05);
  g.mat('wood', '#c9a060').rod(V(-0.74, 0.238, 0.55), V(-0.36, 0.25, 0.6), 0.007, 0.006, { seg: 6 });
  g.mat('wood', OAK).box(-0.66, 0.228, 0.6, 0.07, 0.035, 0.03); // a plane
  g.mat('iron', '#9da2a8').box(-0.56, 0.229, 0.5, 0.012, 0.004, 0.09, { ry: 0.4 }); // a chisel
  barrel(g, -0.08, 0, 0.5, { s: 0.92 });
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05;
    pole(g, V(-0.08 + Math.cos(a) * 0.02, 0.08, 0.5 + Math.sin(a) * 0.02), V(-0.08 + Math.cos(a) * 0.075, 0.6 + (k % 2) * 0.05, 0.5 + Math.sin(a) * 0.075), { head: 'spear' });
  }
  g.mat('bark').cyl(-0.82, 0, 0.84, 0.085, 0.095, 0.13, { seg: 12 });
  g.mat('wood', '#d2bd94').cyl(-0.82, 0.128, 0.84, 0.08, 0.08, 0.006, { seg: 12 });
  pole(g, V(-0.99, 0.4, 0.87), V(-0.87, 0.18, 0.85), { head: 'axe', r: 0.008 });
  pole(g, V(-0.68, 0.42, 0.92), V(-0.82, 0.18, 0.88), { head: 'axe', r: 0.008 });
  pole(g, V(-0.74, 0.4, 0.7), V(-0.83, 0.18, 0.8), { head: 'axe', r: 0.008 });
  bowRack(g, -0.22, 0, 0.88, { w: 0.5 });
  butt(g, 0.82, 0.76, -0.45);
  // a cask of arrows, fletched in three colours
  barrel(g, 0.86, 0, 0.42, { s: 0.9 });
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9, ax = 0.86 + Math.cos(a) * 0.03, az = 0.42 + Math.sin(a) * 0.03, top = 0.4 + (k % 3) * 0.02;
    g.mat('wood', '#d8c8a0').rod(V(ax, 0.15, az), V(ax + Math.cos(a) * 0.03, top, az + Math.sin(a) * 0.03), 0.003, 0.003, { seg: 4 });
    g.mat('fabric', ['#c8342a', '#f2ead8', '#2f62b8'][k % 3]).box(ax + Math.cos(a) * 0.027, top - 0.045, az + Math.sin(a) * 0.027, 0.02, 0.04, 0.004, { ry: -a });
  }
  banner(g, 0.86, h + 0.4, cz, 0.62, { color: GRN, trim: '#f2ead8', ry: Math.PI - 0.3 });
  return { parts: g.build({ grime: 0.25 }), height: h + 0.54, smoke: null };
}

// Armour workshop: leather jerkins and painted shields. A plastered frame
// house under thatch with mustard door and purple shutters, its wares hung
// along the front.
export function armorshop() {
  const g = new Geo(64);
  const MUS = '#d6a428', PUR = '#7a3a8a';
  const cx = 0.1, cz = -0.28, w = 1.5, d = 0.95, ph = 0.16, wh = 0.54; // x -0.65..0.85, z -0.755..0.195
  const front = cz + d / 2 + 0.014;
  g.stage(ST.base);
  stoneWall(g, cx, 0, cz, w + 0.1, ph, d + 0.1, { size: 1.05, quoins: false });
  g.mat('rock', STONES[1]).box(0.5, 0, front + 0.16, 0.46, 0.1, 0.24);
  g.mat('rock', STONES[4]).box(0.5, 0, front + 0.32, 0.56, 0.05, 0.16);
  g.stage(ST.walls);
  timberBox(g, cx, ph, cz, w, wh, d, { plaster: '#f4e4c0' });
  door(g, 0.5, ph, front, 'f', 0.27, 0.46, { paint: MUS, frame: 'timber', arch: 0.05, lantern: 'l' });
  windowAt(g, cx + w / 2 + 0.014, ph + 0.2, cz, 'r', 0.18, 0.2, { shutter: PUR, flowers: ['#f6c832', '#b05ac8', '#fbf6ea'] });
  windowAt(g, cx - 0.2, ph + 0.22, cz - d / 2 - 0.014, 'b', 0.18, 0.18, { shutter: PUR });
  gableRoof(g, cx, ph + wh, cz, w, d, 0.62, { key: 'thatch', gable: 'plaster', gableTint: '#f4e4c0', gableFrame: true, over: 0.08, overG: 0.08 });
  chimney(g, cx - 0.46, ph + wh + 0.25, cz - 0.16, 0.17, 0.62);
  // painted shields along the front, each quartered in its own colours
  g.stage(ST.fit);
  const PAIRS = [['#c8342a', '#f2ead8'], ['#2f62b8', '#e8c044'], ['#3d8446', '#f2ead8']];
  PAIRS.forEach((c, i) => shieldAt(g, -0.47 + i * 0.275, ph + 0.28, front + 0.012, 'f', 0.105, { colors: c, rz: i * 0.6 }));
  shieldAt(g, cx + w / 2 + 0.03, ph + wh + 0.2, cz, 'r', 0.1, { colors: [PUR, MUS] });
  tradeSign(g, cx + w / 2 - 0.07, ph + wh - 0.02, front, 'f', { color: PUR, emblem: (q) => shieldAt(q, 0, 0, 0, 0, 0.075, { colors: [MUS, '#f2ead8'] }) });
  banner(g, cx + w / 2 - 0.03, ph + wh + 0.5, cz, 0.64, { color: PUR, trim: MUS, ry: Math.PI - 0.3 });

  // yard
  hideFrame(g, -0.8, 0, 0.52, { ry: 0.25 });
  jerkinStand(g, -0.4, 0, 0.64, { ry: 0.2, tint: '#8a5a34' });
  jerkinStand(g, -0.06, 0, 0.84, { ry: -0.15, tint: '#b07a3e' });
  bench(g, 0.02, 0, 0.48, 0.38, 0.16, { tint: '#c4a67c' });
  // a shield on the bench half painted, pots of colour beside it
  g.push({ x: -0.03, y: 0.228, z: 0.48, rx: -HP });
  shieldAt(g, 0, 0, 0, 0, 0.085, { colors: ['#e8c044', '#d8ceb4'] });
  g.pop();
  [['#c8342a', 0.13, 0.44], ['#2f62b8', 0.16, 0.52], ['#e8c044', 0.1, 0.53]].forEach(([c, px, pz]) => {
    g.mat('planks', '#8f7a5f').cyl(px, 0.228, pz, 0.018, 0.016, 0.03, { seg: 8 });
    g.mat('paint', c).cyl(px, 0.256, pz, 0.014, 0.014, 0.004, { seg: 8 });
  });
  // finished shields leaning on the bench, folded hides, a barrel of tan bark
  g.push({ x: 0.02, y: 0.1, z: 0.6, rx: -0.42 });
  shieldAt(g, -0.09, 0, 0, 0, 0.1, { colors: ['#7a3a8a', '#e8c044'], rz: 0.4 });
  shieldAt(g, 0.1, 0, 0.012, 0, 0.1, { colors: ['#c8342a', '#2f62b8'] });
  g.pop();
  for (let k = 0; k < 5; k++) g.mat('leather', ['#b88a52', '#8a5a34', '#c9a06a', '#70482a', '#a8763e'][k]).box(-0.74 + (g.rng() - 0.5) * 0.02, k * 0.022, 0.88, 0.19, 0.02, 0.15, { ry: (g.rng() - 0.5) * 0.3 });
  barrel(g, 0.74, 0, 0.88, { s: 0.9 });
  // dyed hides and cloth on a line down the side of the yard
  const lx = 0.93;
  g.mat('bark');
  for (const z of [0.26, 0.96]) g.rod(V(lx, 0, z), V(lx, 0.52, z), 0.012, 0.009, { seg: 6 });
  g.mat('rope', '#d8ccb0').rod(V(lx, 0.49, 0.26), V(lx, 0.49, 0.96), 0.0035, 0.0035, { seg: 4 });
  [['#c8342a', 0.37, 0.2], [MUS, 0.52, 0.25], [PUR, 0.68, 0.2], ['#2f62b8', 0.84, 0.27]].forEach(([c, z, len]) => {
    g.mat('leather', c).box(lx + 0.007, 0.495 - len, z, 0.006, len, 0.12);
    g.box(lx - 0.007, 0.495 - len * 0.45, z, 0.006, len * 0.45, 0.12);
    g.box(lx, 0.49, z, 0.02, 0.008, 0.12);
  });
  ivy(g, cx - w / 2 + 0.16, 0, front + 0.02, 'f', 0.3, 0.4);
  return { parts: g.build({ grime: 0.25 }), height: ph + wh + 0.72, smoke: [cx - 0.46, ph + wh + 1.0, cz - 0.16] };
}

// Stables: a long thatched range of loose boxes behind half doors, a paddock
// at one end of the yard and hay at the other.
export function stables() {
  const g = new Geo(65);
  const RUST = '#c2602a';
  const cz = -0.3, w = 2.6, d = 0.9, h = 0.56, front = cz + d / 2, top = 0.05 + h; // x -1.3..1.3, z -0.75..0.15
  const boxes = [-1.0, -0.5, 0.5, 1.0];
  g.stage(ST.base).mat('rock', STONES[5]).box(0, 0, cz, w + 0.12, 0.04, d + 0.12);
  g.stage(ST.walls);
  stoneWall(g, 0, 0.03, cz, w + 0.06, 0.2, d + 0.06, { size: 0.9, quoins: false, holes: [...boxes, 0].map((x) => ({ face: 'f', x0: x - 0.19, x1: x + 0.19, y0: -0.05, y1: 0.3 })) });
  g.stage(ST.upper);
  plankBox(g, 0, 0.05, cz, w, h, d, { tint: '#c4a276' });
  // the tack-room door in the middle, loose boxes either side
  door(g, 0, 0.05, front + 0.03, 'f', 0.27, 0.48, { paint: RUST, brace: true, frame: 'timber', lantern: 'l' });
  stableDoor(g, -1.0, 0.05, front + 0.03, 0.27, 0.47, { paint: RUST, horse: { tint: '#7a4a2a', ry: 0.35, blaze: true } });
  stableDoor(g, -0.5, 0.05, front + 0.03, 0.27, 0.47, { paint: RUST });
  stableDoor(g, 0.5, 0.05, front + 0.03, 0.27, 0.47, { paint: RUST, horse: { tint: '#b9b2a6', mane: '#4a4640', ry: -0.08, dx: 0.03 } });
  stableDoor(g, 1.0, 0.05, front + 0.03, 0.27, 0.47, { paint: RUST, horse: { tint: '#3a2a22', ry: 0.25, dx: 0.02 } });
  gableRoof(g, 0, top, cz, w, d, 0.5, { key: 'thatch', gable: 'planks', gableTint: '#c4a276', over: 0.08, overG: 0.08 });
  // hay-loft door and hoist on the right gable
  door(g, w / 2 + 0.022, top + 0.03, cz, 'r', 0.2, 0.22, { paint: RUST, frame: 'none', steps: false });
  g.stage(ST.frame).mat('wood', OAK).beam(V(w / 2 - 0.1, top + 0.33, cz), V(w / 2 + 0.17, top + 0.33, cz), 0.045, 0.05);
  g.stage(ST.fit).mat('rope', '#8a7a5c').rod(V(w / 2 + 0.14, top + 0.31, cz), V(w / 2 + 0.14, top + 0.1, cz), 0.005);
  g.mat('iron', '#47494d').torus(w / 2 + 0.14, top + 0.085, cz, 0.014, 0.004, { seg: 8 });

  // a hay-loft dormer over the tack-room door, a bale swinging from its hoist
  const dz = front - 0.13, dy = top + 0.24;
  g.stage(ST.frame).mat('wood', '#3a3026').box(0, top - 0.02, dz, 0.42, 0.26, 0.28);
  g.push({ x: 0, y: top - 0.02, z: front + 0.012 });
  for (let i = 0; i < 6; i++) g.mat('planks', shade('#c4a276', 0.84 + g.rng() * 0.3)).box(-0.21 + 0.07 * (i + 0.5), 0, 0, 0.064, 0.26, 0.016, { grain: 1 });
  g.pop();
  for (const sx of [-1, 1]) g.mat('planks', '#b8966a').box(sx * 0.214, top - 0.02, dz, 0.016, 0.26, 0.28, { grain: 2 });
  gableRoof(g, 0, dy, front - 0.25, 0.54, 0.46, 0.18, { key: 'thatch', ry: HP, gable: 'planks', gableTint: '#c4a276', over: 0.05, overG: 0.05 });
  door(g, 0, top + 0.01, front + 0.024, 'f', 0.2, 0.2, { paint: RUST, frame: 'none', steps: false });
  g.stage(ST.frame).mat('wood', OAK).beam(V(0, dy + 0.07, front - 0.2), V(0, dy + 0.07, front + 0.36), 0.045, 0.05);
  g.beam(V(0, dy - 0.06, front + 0.03), V(0, dy + 0.06, front + 0.22), 0.03, 0.03);
  g.stage(ST.fit).mat('wood', OAK).cyl(0, 0, 0, 0.028, 0.028, 0.03, { x: 0, y: dy + 0.03, z: front + 0.32, rz: HP, seg: 8 });
  g.mat('rope', '#8a7a5c').rod(V(0, dy + 0.03, front + 0.32), V(0, 0.76, front + 0.32), 0.005);
  g.mat('thatch', '#dccb90').box(0, 0.63, front + 0.32, 0.2, 0.11, 0.13, { ry: 0.3, grain: 0 });
  for (const s of [-1, 1]) g.mat('rope', '#8a7a5c').box(Math.cos(0.3) * s * 0.05, 0.629, front + 0.32 - Math.sin(0.3) * s * 0.05, 0.008, 0.113, 0.134, { ry: 0.3 });
  g.mat('rope', '#8a7a5c');
  for (const s of [-1, 1]) g.rod(V(0, 0.77, front + 0.32), V(s * 0.05, 0.74, front + 0.32 - s * 0.015), 0.004, 0.004, { seg: 4 });
  // a lucky horseshoe on the dormer, a gilded horse to tell the wind, the grooms' colours
  g.mat('iron', '#b8bcc4').add(new THREE.TorusGeometry(0.038, 0.009, 5, 10, Math.PI * 1.5), { x: 0, y: dy + 0.045, z: front + 0.03, rz: Math.PI * 1.25 });
  horseVane(g, -0.62, top + 0.56, cz);
  banner(g, -w / 2 + 0.03, top + 0.42, cz, 0.62, { color: RUST, trim: '#f2ead8', ry: 0.3 });

  // paddock at the right-hand end, a palomino at the stone trough
  railFence(g, [V(0.3, 0, front + 0.06), V(0.3, 0, 0.92), V(1.42, 0, 0.92), V(1.42, 0, front + 0.06)]);
  stoneTrough(g, 1.1, 0, 0.74, { ry: 0.1 });
  horse(g, 0.74, 0, 0.5, { ry: 1.0, s: 0.9, tint: '#c89a5a', mane: '#efe2c0', socks: true, blaze: true });
  bucket(g, 0.46, 0, 0.8);
  // hay, tack and barrow at the left
  haystack(g, -1.2, 0, 0.62, { s: 0.6 });
  for (const [bx, by, bz, r] of [[-0.86, 0, 0.84, 0.1], [-0.84, 0.11, 0.85, -0.2], [-0.6, 0, 0.9, 0.5]]) {
    g.mat('thatch', '#dccb90').box(bx, by, bz, 0.22, 0.11, 0.13, { ry: r, grain: 0 });
    for (const s of [-1, 1]) g.mat('rope', '#8a7a5c').box(bx + Math.cos(r) * s * 0.055, by + 0.001, bz - Math.sin(r) * s * 0.055, 0.008, 0.112, 0.134, { ry: r });
  }
  saddleRack(g, -0.8, 0, 0.62, { ry: 0.1 });
  wheelbarrow(g, -0.3, 0, 0.62, { ry: 2.6, load: 'hay' });
  // pitchfork and broom against the wall
  g.mat('wood', ASH).rod(V(0.21, 0, front + 0.16), V(0.22, 0.5, front + 0.07), 0.007);
  for (const k of [-1, 0, 1]) g.mat('iron', '#8a8d92').rod(V(0.22 + k * 0.018, 0.5, front + 0.07), V(0.22 + k * 0.021, 0.6, front + 0.06), 0.003);
  g.mat('wood', ASH).rod(V(-0.75, 0.05, front + 0.15), V(-0.75, 0.48, front + 0.07), 0.006);
  g.mat('thatch', '#b89a5a').cone(-0.75, 0, front + 0.155, 0.04, 0.09, { seg: 7 });
  barrel(g, -1.36, 0, 0.26, { s: 0.85 });
  return { parts: g.build({ grime: 0.25 }), height: top + 0.66, smoke: null };
}

// Siege workshop: an open timber hall with a navy-painted tool store in its
// left bay, and a catapult taking shape on the yard in front of it.
export function siegeshop() {
  const g = new Geo(66);
  const NAVY = '#2c468a', GOLD = '#d8b23a', NEW = '#d2b684';
  const xs = [-1.36, -0.5, 0.42, 1.36], zs = [-0.8, 0.05], h = 0.86, zc = (zs[0] + zs[1]) / 2, dz = zs[1] - zs[0];
  g.stage(ST.base).mat('rock', STONES[3]).box(0, 0, zc, 2.76, 0.03, dz + 0.1); // beaten floor
  hallFrame(g, xs, zs, h);
  gableRoof(g, 0, h + 0.04, zc, 2.8, dz + 0.08, 0.5, { key: 'shingle', tint: '#a8794e', gable: 'paint', gableTint: NAVY, over: 0.09, overG: 0.07 });
  // tool store in the left bay: stone below, painted boards above
  const bx = -0.93, sz0 = zc, sw = 0.78, sd = 0.76, sf = sz0 + sd / 2;
  g.stage(ST.walls);
  stoneWall(g, bx, 0, sz0, sw + 0.05, 0.25, sd + 0.05, { size: 0.85, quoins: false, holes: [{ face: 'f', x0: 0.1 - 0.17, x1: 0.1 + 0.17, y0: 0, y1: 0.3 }] });
  g.stage(ST.upper);
  plankBox(g, bx, 0.25, sz0, sw, h - 0.3, sd, { key: 'paint', tint: NAVY });
  g.mat('paint', GOLD).box(bx, 0.6, sf + 0.012, sw + 0.01, 0.035, 0.012); // a gold band round the boards
  g.box(bx + sw / 2 + 0.012, 0.6, sz0, 0.012, 0.035, sd + 0.01);
  door(g, bx + 0.1, 0.04, sf + 0.03, 'f', 0.26, 0.52, { tint: '#b8966a', brace: true, frame: 'timber', lantern: 'r' });
  windowAt(g, bx + sw / 2 + 0.016, 0.34, sz0 - 0.1, 'r', 0.16, 0.18, { shutter: GOLD });
  banner(g, -1.3, 0, 0.3, 0.95, { color: '#b8342a', trim: GOLD });
  g.stage(ST.fit);
  heaterShield(g, bx - 0.19, 0.5, sf + 0.02, 'f', 0.15, { field: GOLD, charge: NAVY, kind: 'cross' });
  banner(g, 1.32, h + 0.44, zc, 0.62, { color: NAVY, trim: GOLD, ry: Math.PI - 0.3 });

  // under the roof: bench and tools, baulks and boards, rope and stores
  g.stage(ST.fit);
  bench(g, 0.45, 0.03, -0.64, 0.74, 0.17);
  g.mat('wood', OAK).box(0.25, 0.258, -0.64, 0.075, 0.045, 0.045, { ry: 0.5 }); // mallet
  g.mat('wood', ASH).rod(V(0.25, 0.28, -0.64), V(0.38, 0.268, -0.58), 0.006);
  g.mat('iron', IRON).rod(V(0.5, 0.264, -0.68), V(0.72, 0.264, -0.62), 0.005); // auger
  g.mat('wood', ASH).rod(V(0.49, 0.264, -0.73), V(0.51, 0.264, -0.63), 0.007);
  for (let k = 0; k < 5; k++) {
    const up = k > 2;
    g.mat('wood', shade(NEW, 0.9 + g.rng() * 0.2)).box(-0.05 + (g.rng() - 0.5) * 0.05, 0.03 + (up ? 0.072 : 0), -0.32 + (up ? k - 3.5 : k - 1) * 0.085, 0.72, 0.07, 0.075, { grain: 0 });
  }
  ballista(g, 0.96, 0.03, -0.2, { ry: 0.3, tint: NEW });
  for (let k = 0; k < 3; k++) g.mat('rope', '#c8b488').torus(-0.3, 0.045 + k * 0.026, -0.62, 0.075 - k * 0.004, 0.014, { rx: HP, seg: 12 });
  barrel(g, -0.38, 0.03, -0.12);
  crate(g, 1.2, 0.03, -0.62, { ry: 0.3 });

  // the engine: a trebuchet going up in the yard, a ladder against its frame
  g.push({ x: 0.7, y: 0, z: 0.42 });
  trebuchet(g, NEW);
  ladder(g, V(0.36, 0, 0.3), V(0.1, 0.84, 0.235), 0.1);
  g.pop();
  // round shot stacked in a pyramid, rope
  for (let l = 0; l < 3; l++)
    for (let i = 0; i < 3 - l; i++)
      for (let j = 0; j < 3 - l; j++) g.mat('rock', l % 2 ? '#c4beae' : '#d2ccbe').sphere(-0.42 + (i - (2 - l) / 2) * 0.088, 0.044 + l * 0.063, 0.36 + (j - (2 - l) / 2) * 0.088, 0.044, { seg: 8, rings: 5 });
  for (let k = 0; k < 3; k++) g.mat('rope', '#c8b488').torus(-0.3, 0.015 + k * 0.026, 0.62, 0.075 - k * 0.004, 0.014, { rx: HP, seg: 12 });

  // timber waiting to be worked, one baulk on the trestles with a saw in the cut
  logPile(g, -0.98, 0, 0.76, 0.74, [3, 2], 0.05);
  g.mat('wood', OAK);
  for (const x of [0.66, 1.26])
    for (const s of [-1, 1]) { g.rod(V(x, 0, 0.86 + s * 0.13), V(x, 0.2, 0.86 - s * 0.03), 0.014); g.rod(V(x - 0.06, 0, 0.86 + s * 0.11), V(x, 0.12, 0.86 + s * 0.04), 0.009); }
  g.mat('wood', NEW).box(0.96, 0.2, 0.86, 0.82, 0.075, 0.075, { grain: 0 });
  g.mat('iron', '#9da2a8').box(1.0, 0.2, 0.86, 0.004, 0.2, 0.05);
  g.mat('wood', OAK).box(1.0, 0.39, 0.86, 0.016, 0.04, 0.07);
  g.mat('thatch', '#e4d6b2').lathe(1.0, 0, 0.84, [[0.1, 0], [0.05, 0.03], [0.001, 0.045]], { seg: 8 });
  return { parts: g.build({ grime: 0.25 }), height: h + 0.6, smoke: null };
}
