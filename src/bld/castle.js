// The castle: the curtain wall and what stands on it. (The keep and the great tower are in keep.js, the palace and
// the chapel in palace.js.) Models are centred on the origin, front towards +z; 1 unit = 3.5 m = one tile.
//
// The wall is not one model. It is laid a tile at a time and joins to whatever stands beside it, square on or
// slantwise, so it is put together from a few pieces that the view sets out as the wall runs (walls.js):
//   run     half a tile of wall, from the middle of a tile to its edge (`wallRun` with length 0.5)
//   slant   the same to the tile's corner (length 0.7071)
//   pier    the block at the middle of a tile where the wall ends, turns or branches
// and each piece is made three times over, for close to, further off and far away (`detail` 0, 1, 2).
import { Geo, V } from '../geo.js';
import { HP, TAU, OAK, GOLD, IRON, FACE, ST, STONES, DRESSED, MORTAR, shade, stoneWall, stoneFace, pennant, banner, wallBanner, heaterShield } from '../kit.js';
import { stoneBox, hipRoof, parapet, cresset } from './civic.js';
import { LIV } from './livery.js';

// T: how thick the wall is; H: the height of the wall-walk; sunk: how far its footing goes into the ground (it
// follows the lie of the land, so on a slope some of it is buried)
export const WALL = { T: 0.46, H: 1.4, sunk: 0.42, top: 1.72 };
const DARK = '#2b2622';

// A length of curtain wall in the current frame: along +z from 0 to `len`, centred on x = 0, with the wall-walk
// and battlements on both sides.
export function wallRun(g, len, detail = 0) {
  const { T, H, sunk } = WALL, h = H + sunk, stage = g.stageId;
  g.stage(ST.walls);
  if (detail < 2) {
    g.mat('plaster', MORTAR).box(0, -sunk, len / 2, T - 0.02, h, len);
    for (const s of [1, -1]) {
      g.push({ y: -sunk, z: len / 2, ry: s * HP }).push({ z: T / 2 });
      stoneFace(g, len, h, { size: detail ? 1.9 : 1.2 });
      g.pop().pop();
    }
    // a string course under the walk throws a line of shadow along the wall
    if (!detail) for (const s of [1, -1]) g.mat('rock', DRESSED).box(s * (T / 2 + 0.012), H - 0.075, len / 2, 0.05, 0.035, len);
  } else g.mat('rock', '#b9b19c').box(0, -sunk, len / 2, T + 0.03, h, len);
  g.stage(ST.upper);
  // the wall-walk oversails a little, and is flagged
  g.mat('rock', DRESSED).box(0, H, len / 2, T + 0.11, 0.045, len);
  const walk = H + 0.045;
  if (!detail) {
    const n = Math.max(2, Math.round(len / 0.17)), sl = len / n;
    for (let i = 0; i < n; i++) g.mat('rock', STONES[(i * 3 + 1) % STONES.length]).box((g.rng() - 0.5) * 0.01, walk, (i + 0.5) * sl, T - 0.13, 0.01 + g.rng() * 0.004, sl - 0.008);
  }
  // battlements on either hand: a low course, and merlons a quarter of a tile apart, so the rhythm runs on from piece to piece
  const pT = 0.1, pH = 0.1, mH = 0.15, px = T / 2 + 0.055 - pT / 2, nm = Math.max(1, Math.round(len / 0.25)), pitch = len / nm;
  for (const s of [1, -1]) {
    if (detail < 2) {
      const n = Math.max(2, Math.round(len / (detail ? 0.25 : 0.16))), bl = len / n;
      for (let i = 0; i < n; i++) g.mat('rock', STONES[Math.floor(g.rng() * STONES.length)]).box(s * (px + (g.rng() - 0.5) * 0.006), walk, (i + 0.5) * bl, pT, pH, bl - 0.007);
    } else g.mat('rock', '#c4bca8').box(s * px, walk, len / 2, pT, pH, len);
    for (let i = 0; i < nm; i++) g.mat('rock', STONES[(i * 3 + (s > 0 ? 2 : 5)) % STONES.length]).box(s * px, walk + pH, (i + 0.5) * pitch, pT + 0.008, mH, pitch * 0.56);
  }
  g.stage(stage);
}

// The same length of wall after the rams and the stones have been at it: a bite out of its top, most of its
// battlements gone, stones fallen at its foot. (Drawn in place of the sound wall once it is more than half way
// to coming down; it is mended again if the enemy is driven off.)
export function wallRunBroken(g, len) {
  const { T, H, sunk } = WALL, h = H + sunk, stage = g.stageId;
  const a = len * (0.28 + g.rng() * 0.1), b = len * (0.66 + g.rng() * 0.1), dip = 0.34 + g.rng() * 0.12; // the bite, along the run, and how deep
  g.stage(ST.walls);
  g.mat('plaster', shade(MORTAR, 0.8)).box(0, -sunk, len / 2, T - 0.02, h - dip, len);
  g.box(0, H - dip, a / 2, T - 0.02, dip, a);
  g.box(0, H - dip, (b + len) / 2, T - 0.02, dip, len - b);
  for (const s of [1, -1]) {
    g.push({ y: -sunk, z: len / 2, ry: s * HP }).push({ z: T / 2 });
    // (the face is laid in the frame of the run turned a quarter: along it is x there, from -len/2 to len/2)
    const x0 = s > 0 ? len / 2 - b : a - len / 2, x1 = s > 0 ? len / 2 - a : b - len / 2;
    stoneFace(g, len, h, { size: 1.5, holes: [{ x0, x1, y0: h - dip, y1: h + 0.1 }] });
    g.pop().pop();
  }
  // ragged ends of the bite, and soot on what is left
  for (const z of [a, b]) for (let i = 0; i < 3; i++) g.mat('rock', shade(STONES[(i * 3 + 2) % STONES.length], 0.62)).box((g.rng() - 0.5) * 0.2, H - dip + i * 0.09, z + (z === a ? -0.03 : 0.03), 0.16 + g.rng() * 0.12, 0.085, 0.09, { ry: g.rng() * 0.5 });
  g.stage(ST.upper);
  g.mat('rock', shade(DRESSED, 0.8)).box(0, H, a / 2, T + 0.11, 0.045, a);
  g.box(0, H, (b + len) / 2, T + 0.11, 0.045, len - b);
  const pT = 0.1, pH = 0.1, mH = 0.15, px = T / 2 + 0.055 - pT / 2, walk = H + 0.045;
  for (const s of [1, -1]) {
    g.mat('rock', STONES[2]).box(s * px, walk, a / 2, pT, pH, a);
    g.mat('rock', STONES[5]).box(s * px, walk, (b + len) / 2, pT, pH, len - b);
    if (s > 0) g.mat('rock', STONES[4]).box(s * px, walk + pH, a * 0.4, pT + 0.008, mH, 0.12); // one merlon left standing
  }
  // what has come down lies at the foot of the wall on either hand
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1, sz = 0.06 + g.rng() * 0.08;
    g.mat('rock', shade(STONES[Math.floor(g.rng() * STONES.length)], 0.75 + g.rng() * 0.2)).box(s * (T / 2 + 0.08 + g.rng() * 0.22), -0.01, len * (0.2 + g.rng() * 0.7), sz * 1.5, sz, sz * 1.1, { ry: g.rng() * 3, rz: (g.rng() - 0.5) * 0.6 });
  }
  g.stage(stage);
}

// The pier at the middle of a tile where the wall ends, turns a corner or branches: a little higher than the
// wall, its corners dressed.
export function wallPier(g, detail = 0) {
  const { H, sunk } = WALL, W = 0.58, H1 = H + 0.13, stage = g.stageId;
  g.stage(ST.walls);
  if (detail < 2) stoneWall(g, 0, -sunk, 0, W, H1 + sunk, W, { size: detail ? 1.8 : 1.15 });
  else g.mat('rock', '#c2baa6').box(0, -sunk, 0, W + 0.03, H1 + sunk, W + 0.03);
  g.stage(ST.upper);
  g.mat('rock', DRESSED).box(0, H1, 0, W + 0.1, 0.045, W + 0.1);
  if (detail < 2) parapet(g, 0, H1 + 0.045, 0, W + 0.12, W + 0.12, { t: 0.1, h: 0.08, mh: 0.13 });
  else for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.mat('rock', DRESSED).box(sx * (W / 2 + 0.01), H1 + 0.045, sz * (W / 2 + 0.01), 0.12, 0.22, 0.12);
  g.stage(stage);
}

// What is left of a piece of wall that has been broken down: a heap of its stones.
export function wallRubble(g) {
  for (let i = 0; i < 26; i++) {
    const a = g.rng() * TAU, d = Math.sqrt(g.rng()) * 0.46, s = 0.07 + g.rng() * 0.1, up = Math.max(0, 0.2 - d * 0.42) * g.rng();
    g.mat('rock', shade(STONES[Math.floor(g.rng() * STONES.length)], 0.78 + g.rng() * 0.2)).box(Math.cos(a) * d, up - 0.02, Math.sin(a) * d, s * 1.5, s, s * 1.1, { ry: g.rng() * 3, rz: (g.rng() - 0.5) * 0.7, rx: (g.rng() - 0.5) * 0.5 });
  }
  g.mat('plaster', shade(MORTAR, 0.85)).cyl(0, -0.02, 0, 0.3, 0.52, 0.09, { seg: 9 });
}

// The scaffold round a piece of wall while it is going up: four poles, ledgers and a staging of planks.
export function wallScaffold(g) {
  const POLE = '#b8a280', hx = 0.42, hz = 0.36, H = WALL.H + 0.3;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.mat('wood', shade(POLE, 0.85 + g.rng() * 0.25)).rod(V(sx * hx, 0, sz * hz), V(sx * hx, H, sz * hz), 0.015, 0.011, { seg: 5 });
  for (const y of [0.5, 0.95]) {
    g.mat('wood', POLE);
    for (const sz of [-1, 1]) g.rod(V(-hx - 0.05, y, sz * hz), V(hx + 0.05, y, sz * hz), 0.011, 0.011, { seg: 5 });
    for (const sx of [-1, 1]) g.rod(V(sx * hx, y - 0.02, -hz - 0.05), V(sx * hx, y - 0.02, hz + 0.05), 0.011, 0.011, { seg: 5 });
    for (const sz of [-1, 1]) g.mat('wood', '#e2d1a8').box(0, y + 0.012, sz * (hz - 0.05), hx * 2 - 0.04, 0.012, 0.09, { grain: 0 });
  }
  for (const sz of [-1, 1]) g.mat('wood', POLE).rod(V(-hx, 0, sz * (hz + 0.012)), V(hx, 0.5, sz * (hz + 0.012)), 0.008, 0.008, { seg: 4 });
}

// ------------------------------------------------------------- palisade ----

// The wooden wall: sharpened logs set upright in the ground and lashed to a rail. The same three pieces as the
// stone wall is put together from (a length along +z from 0 to `len`, and a post for the middle of a tile).
const LOGS = ['#9a7a52', '#8a6c48', '#a8875c', '#7e6444', '#94744e'];
export function palisadeRun(g, len, detail = 0) {
  const n = Math.max(2, Math.round(len / 0.118)), step = len / n, stage = g.stageId;
  g.stage(ST.walls);
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * step, r = 0.056 + g.rng() * 0.008, h = 1.0 + g.rng() * 0.2, x = (g.rng() - 0.5) * 0.02, lean = (g.rng() - 0.5) * 0.03;
    g.mat('wood', shade(LOGS[Math.floor(g.rng() * LOGS.length)], 0.85 + g.rng() * 0.25)).rod(V(x, -0.3, z), V(x + lean, h, z + lean * 0.5), r, r * 0.94, { seg: detail > 1 ? 4 : detail ? 5 : 7 });
    // the point, pale where the axe cut it
    g.mat('wood', shade('#d9c49a', 0.85 + g.rng() * 0.2)).cone(0, 0, 0, r * 0.95, 0.17, { x: x + lean, y: h, z: z + lean * 0.5, seg: detail > 1 ? 4 : detail ? 5 : 7 });
  }
  g.stage(ST.upper);
  if (detail < 2) {
    // a rail along the back and one along the front, and the lashings
    for (const [sx, y] of [[1, 0.74], [-1, 0.36]]) g.mat('wood', OAK).rod(V(sx * 0.07, y, 0), V(sx * 0.07, y + 0.01, len), 0.026, 0.026, { seg: 5 });
    if (!detail) for (let i = 0; i < n; i += 2) g.mat('rope', '#b8a67c').torus(0.015, 0.74, (i + 0.5) * step, 0.066, 0.009, { rx: HP, seg: 7 });
  }
  g.stage(stage);
}
export function palisadePost(g, detail = 0) {
  const stage = g.stageId;
  g.stage(ST.walls);
  g.mat('wood', shade(LOGS[1], 0.9)).rod(V(0, -0.3, 0), V(0, 1.36, 0), 0.095, 0.085, { seg: detail > 1 ? 5 : 8 });
  g.mat('wood', '#d9c49a').cone(0, 1.36, 0, 0.082, 0.2, { seg: detail > 1 ? 5 : 8 });
  if (detail < 2) for (const y of [0.4, 1.05]) g.mat('iron', IRON).cyl(0, y, 0, 0.097, 0.099, 0.035, { seg: 8 });
  g.stage(stage);
}
// What is left of a palisade broken through: stakes snapped off and thrown down.
export function palisadeWreck(g) {
  for (let i = 0; i < 7; i++) {
    const a = g.rng() * TAU, d = g.rng() * 0.36, len = 0.3 + g.rng() * 0.45, tilt = 0.08 + g.rng() * 0.25;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, b = g.rng() * TAU;
    g.mat('wood', shade(LOGS[i % LOGS.length], 0.7 + g.rng() * 0.25)).rod(V(x, 0.04, z), V(x + Math.cos(b) * len, 0.04 + len * tilt, z + Math.sin(b) * len), 0.055, 0.05, { seg: 5 });
  }
  for (let i = 0; i < 3; i++) g.mat('wood', shade(LOGS[i], 0.6)).rod(V((i - 1) * 0.2, -0.1, (g.rng() - 0.5) * 0.2), V((i - 1) * 0.2 + 0.03, 0.2 + g.rng() * 0.15, 0), 0.056, 0.05, { seg: 5 });
}

// The pieces a wall is put together from, at one level of detail, each as the parts of a model.
export function wallPieces(detail = 0, variant = 0) {
  const make = (seed, fn, grime = 0.22) => { const g = new Geo(seed); fn(g); return g.build({ grime }); };
  return {
    run: make(331 + variant * 7, (g) => wallRun(g, 0.5, detail)),
    slant: make(337 + variant * 7, (g) => wallRun(g, Math.SQRT1_2, detail)),
    pier: make(341, (g) => wallPier(g, detail)),
  };
}
export function palisadePieces(detail = 0, variant = 0) {
  const make = (seed, fn) => { const g = new Geo(seed); fn(g); return g.build({ grime: 0.3 }); };
  return {
    run: make(361 + variant * 5, (g) => palisadeRun(g, 0.5, detail)),
    slant: make(367 + variant * 5, (g) => palisadeRun(g, Math.SQRT1_2, detail)),
    pier: make(373, (g) => palisadePost(g, detail)),
  };
}
export const wallExtras = () => {
  const make = (seed, fn, grime = 0) => { const g = new Geo(seed); fn(g); return g.build({ grime }); };
  return {
    rubble: make(347, wallRubble, 0.2), scaffold: make(349, wallScaffold), wreck: make(379, palisadeWreck, 0.2),
    brokenRun: make(353, (g) => wallRunBroken(g, 0.5), 0.3), brokenSlant: make(359, (g) => wallRunBroken(g, Math.SQRT1_2), 0.3),
  };
};

// A tile of wall as it stands by itself: for the picture on its button and for the model library.
export function wall() {
  const g = new Geo(301);
  for (const s of [1, -1]) { g.push({ ry: s * HP }); wallRun(g, 0.5, 0); g.pop(); }
  wallPier(g, 0);
  return { parts: g.build({ grime: 0.22 }), height: WALL.top, smoke: null };
}

// A tile of palisade as it stands by itself: for the picture on its button and for the model library.
export function palisade() {
  const g = new Geo(305);
  for (const s of [1, -1]) { g.push({ ry: s * HP }); palisadeRun(g, 0.5, 0); g.pop(); }
  palisadePost(g, 0);
  return { parts: g.build({ grime: 0.3 }), height: 1.4, smoke: null };
}

// ------------------------------------------------------------- gatehouse ----

// A gate tower astride the wall: the passage runs through it front to back (the view turns it a quarter where the
// wall itself runs north and south). The leaves stand open against the passage walls and the portcullis is drawn up.
export function gate() {
  const g = new Geo(302);
  const W = 1.05, D = 0.82, ph = 0.07, H = 2.04, a = 0.28, hs = 0.66, b = 0.26, { sunk } = WALL;
  const pw = W / 2 - a; // each pier's width
  g.stage(ST.base);
  for (const sx of [-1, 1]) stoneWall(g, sx * (a + pw / 2), -sunk, 0, pw + 0.1, sunk + ph, D + 0.1, { size: 1.5, quoins: false });
  // the passage floor: worn flags
  for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) g.mat('rock', shade(STONES[(i * 3 + k) % STONES.length], 0.8)).box((k - 0.5) * a + (g.rng() - 0.5) * 0.01, -0.05, -D / 2 + (i + 0.5) * (D / 5), a - 0.012, 0.062 + g.rng() * 0.005, D / 5 - 0.012);
  g.stage(ST.walls);
  // two piers and the wall over the arch: mortar cores, then the faces laid round them
  for (const sx of [-1, 1]) g.mat('plaster', MORTAR).box(sx * (a + pw / 2), ph, 0, pw - 0.02, H, D - 0.02);
  g.mat('plaster', MORTAR).box(0, ph + hs + b * 0.72, 0, 2 * a + 0.02, H - hs - b * 0.72, D - 0.02);
  const arch = { arch: true, cx: 0, hs, a: a + 0.02, b: b + 0.02 };
  for (const f of ['f', 'b']) {
    g.push({ y: ph, ry: FACE[f] }).push({ z: D / 2 });
    stoneFace(g, W, H, { holes: [arch], size: 1.2, inset: 0.04 });
    // the arch ring: dressed voussoirs with a proud keystone
    const A = a + 0.045, Bv = b + 0.045, n = 11;
    for (let i = 0; i < n; i++) {
      const th = (Math.PI * (i + 0.5)) / n, key = i === (n - 1) / 2, seg = (Math.PI / n) * Math.hypot(A * Math.sin(th), Bv * Math.cos(th)) + 0.004, tk = key ? 0.13 : 0.09;
      g.mat('rock', key ? '#e6dfcc' : i % 2 ? DRESSED : '#cbc3ae').box(-A * Math.cos(th), hs + Bv * Math.sin(th) - tk / 2 + (key ? 0.014 : 0), key ? 0.016 : 0.006, seg, tk, 0.1, { rz: Math.atan2(Bv * Math.cos(th), A * Math.sin(th)) });
    }
    // jambs
    const nj = 6, hj = hs / nj;
    for (const sx of [-1, 1]) for (let i = 0; i < nj; i++) g.mat('rock', i % 2 ? DRESSED : '#cfc7b2').box(sx * (a + 0.045 + (i % 2 ? 0 : 0.02)), i * hj + 0.003, 0.004, 0.09 + (i % 2 ? 0 : 0.04), hj - 0.008, 0.1);
    g.pop().pop();
  }
  for (const f of ['r', 'l']) {
    g.push({ y: ph, ry: FACE[f] }).push({ z: W / 2 });
    stoneFace(g, D, H, { size: 1.2, inset: 0.04 });
    g.pop().pop();
  }
  // dressed quoins up the four corners
  const qn = Math.round(H / 0.13), qh = H / qn;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < qn; i++) {
    const long = (i + (sx * sz > 0 ? 0 : 1)) % 2 === 0, qa = long ? 0.16 : 0.1, qb = long ? 0.1 : 0.16;
    g.mat('rock', DRESSED).box(sx * (W / 2 - qa / 2 + 0.034), ph + i * qh + 0.004, sz * (D / 2 - qb / 2 + 0.034), qa, qh - 0.01, qb);
  }
  // inside the passage: shadowed walls and the vault
  for (const sx of [-1, 1]) g.mat('rock', '#6a6458').box(sx * (a + 0.012), 0, 0, 0.03, ph + hs + b * 0.75, D - 0.1);
  g.mat('rock', '#4a453d').box(0, ph + hs + b * 0.72, 0, 2 * a + 0.04, 0.04, D - 0.1);
  // the leaves, swung back against the passage walls, and the portcullis drawn up into the head of the arch
  g.stage(ST.fit);
  for (const sx of [-1, 1]) {
    const lz = D / 2 - 0.2;
    for (let i = 0; i < 4; i++) g.mat('paint', shade(LIV.alt, 0.8 + g.rng() * 0.3)).box(sx * (a - 0.02), ph, lz - 0.15 + i * 0.075 + 0.0375, 0.022, hs + 0.1 - (i === 0 ? 0.05 : 0), 0.07, { grain: 1 });
    for (const yy of [0.12, 0.42]) g.mat('iron', IRON).box(sx * (a - 0.034), ph + yy, lz - 0.03, 0.008, 0.03, 0.27);
  }
  g.mat('iron', '#34363b');
  for (let k = -3; k <= 3; k++) {
    const px = k * 0.07, top = ph + hs + b * Math.sqrt(Math.max(0, 1 - (px / a) ** 2)), y0 = ph + hs + 0.03;
    if (top - y0 > 0.02) g.box(px, y0, D / 2 - 0.045, 0.017, top - y0, 0.015);
    g.cone(0, 0, 0, 0.012, 0.04, { x: px, y: y0 - 0.018, z: D / 2 - 0.045, rx: Math.PI, seg: 4 });
  }
  g.box(0, ph + hs + 0.06, D / 2 - 0.04, 2 * a - 0.05, 0.016, 0.012);
  // the head of the gatehouse: a wall-walk and battlements, with a brattice of boards jettied out over the arch
  g.stage(ST.upper);
  const yt = ph + H;
  g.mat('rock', DRESSED).box(0, yt, 0, W + 0.1, 0.05, D + 0.1);
  parapet(g, 0, yt + 0.05, 0, W + 0.12, D + 0.12, { t: 0.1, h: 0.1, mh: 0.14 });
  for (const f of ['f', 'b']) {
    g.push({ ry: FACE[f] });
    const by = ph + hs + b + 0.2, bw = 0.5, bd = 0.15, bh = 0.26, z0 = D / 2;
    g.stage(ST.frame).mat('wood', OAK);
    for (const sx of [-1, 1]) {
      g.box(sx * (bw / 2 - 0.04), by - 0.05, z0 + bd / 2, 0.05, 0.05, bd + 0.02, { grain: 2 });
      g.beam(V(sx * (bw / 2 - 0.04), by - 0.2, z0 + 0.02), V(sx * (bw / 2 - 0.04), by - 0.04, z0 + bd - 0.02), 0.04, 0.04);
    }
    g.mat('wood', '#3a3026').box(0, by, z0 + bd / 2, bw - 0.02, bh, bd - 0.012);
    const nb = 7, bwd = bw / nb;
    for (let i = 0; i < nb; i++) g.mat('planks', shade('#a07c54', 0.84 + g.rng() * 0.3)).box(-bw / 2 + bwd * (i + 0.5), by, z0 + bd - 0.004 + g.rng() * 0.006, bwd - 0.006, bh - g.rng() * 0.01, 0.016, { grain: 1 });
    g.mat('wood', '#1c1712');
    for (const sx of [-1, 1]) g.box(sx * 0.15, by + 0.07, z0 + bd + 0.01, 0.024, 0.12, 0.012);
    // a little pent roof of slates over it
    g.stage(ST.roof);
    for (let k = 0; k < 3; k++) g.mat('shingle', shade(LIV.roof, 0.85 + k * 0.1)).box(0, by + bh + 0.1 - k * 0.045, z0 + 0.03 + k * 0.07, bw + 0.1, 0.02, 0.1, { rx: 0.5, grain: 2 });
    g.stage(ST.fit);
    heaterShield(g, 0, by + 0.13, z0 + bd + 0.014, 'f', 0.14, { field: LIV.main, charge: LIV.trim, kind: 'cross' });
    for (const sx of [-1, 1]) cresset(g, sx * (W / 2 - 0.13), ph + hs + 0.12, z0, 'f', 0.14);
    g.pop();
  }
  g.stage(ST.fit);
  banner(g, 0, yt + 0.05, 0, 0.74, { ry: 0.25, color: LIV.main, trim: LIV.trim });
  for (const sx of [-1, 1]) wallBanner(g, sx * (W / 2 - 0.14), yt - 0.04, D / 2 + 0.04, 'f', 0.13, 0.44, { color: sx < 0 ? LIV.main : LIV.alt, trim: LIV.trim, emblem: 'diamond' });
  return { parts: g.build({ grime: 0.25 }), height: yt + 0.3, smoke: null };
}

// ------------------------------------------------------------ wall tower ----

// A square tower standing on the wall: doors on to the wall-walk on either hand, a corbelled fighting top, and a
// slated cap carried clear of the battlements on four posts.
export function walltower() {
  const g = new Geo(303);
  const W = 1.05, ph = 0.08, h1 = 1.9, w2 = 0.92, H = 2.9, gw = 1.24, hg = gw / 2, { sunk } = WALL;
  g.stage(ST.base);
  stoneWall(g, 0, -sunk, 0, W + 0.12, sunk + ph, W + 0.12, { size: 1.6, quoins: false });
  g.stage(ST.walls);
  stoneBox(g, 0, ph, 0, W, h1, W, { size: 1.3 }, [
    { face: 'f', x: 0, y: 0.62, w: 0.06, h: 0.26 }, { face: 'b', x: 0, y: 0.62, w: 0.06, h: 0.26 }, { face: 'f', x: 0.24, y: 1.36, w: 0.06, h: 0.24 },
  ]);
  // the doorways on to the wall-walk, either side
  for (const f of ['r', 'l']) {
    g.push({ ry: FACE[f] }).push({ z: W / 2 });
    g.mat('rock', DARK).box(0, WALL.H + 0.05, 0.012, 0.2, 0.36, 0.03);
    g.mat('rock', DRESSED).box(0, WALL.H + 0.41, 0.02, 0.3, 0.05, 0.05);
    for (const sx of [-1, 1]) g.mat('rock', '#cfc7b2').box(sx * 0.125, WALL.H + 0.05, 0.02, 0.05, 0.36, 0.05);
    g.pop().pop();
  }
  g.stage(ST.upper);
  const y2 = ph + h1;
  g.mat('rock', DRESSED).box(0, y2, 0, W + 0.05, 0.05, W + 0.05);
  stoneBox(g, 0, y2 + 0.05, 0, w2, H - y2 - 0.05, w2, { size: 1.15 }, [
    { face: 'f', x: 0.18, y: 0.2, w: 0.06, h: 0.22 }, { face: 'r', x: -0.1, y: 0.24, w: 0.06, h: 0.22 },
    { face: 'l', x: 0.1, y: 0.2, w: 0.06, h: 0.22 }, { face: 'b', x: -0.16, y: 0.24, w: 0.06, h: 0.22 },
  ]);
  // the fighting top on its corbels
  const yt = H, out = (gw - w2) / 2;
  for (const f of ['f', 'r', 'b', 'l']) {
    g.push({ y: yt, ry: FACE[f] }).push({ z: w2 / 2 });
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) {
      const dk = out * (1 - k * 0.3) + 0.02;
      g.mat('rock', k % 2 ? '#cbc3ae' : DRESSED).box(-w2 / 2 + 0.07 + (i * (w2 - 0.14)) / 4, -0.07 * (k + 1), dk / 2 - 0.02, 0.085, 0.065, dk);
    }
    for (let k = 0; k < 3; k++) {
      const dk = out * 1.42 * (1 - k * 0.3) + 0.03;
      g.mat('rock', k % 2 ? '#cbc3ae' : DRESSED).box(w2 / 2 + (dk / 2 - 0.03) * 0.707, -0.07 * (k + 1), (dk / 2 - 0.03) * 0.707, 0.085, 0.065, dk, { ry: Math.PI / 4 });
    }
    g.mat('rock', '#3a3632').box(0, -0.02, out / 2, w2, 0.02, out - 0.02);
    g.pop().pop();
  }
  g.mat('rock', DRESSED).box(0, yt, 0, gw, 0.05, gw);
  const py = yt + 0.05;
  parapet(g, 0, py, 0, gw, gw, { t: 0.1, h: 0.11, mh: 0.14 });
  const postH = 0.46, pr = hg - 0.2;
  g.stage(ST.frame).mat('wood', OAK);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.box(sx * pr, py, sz * pr, 0.06, postH, 0.06, { grain: 1 });
    g.beam(V(sx * pr, py + postH - 0.17, sz * pr), V(sx * (pr - 0.17), py + postH, sz * pr), 0.036, 0.036);
    g.beam(V(sx * pr, py + postH - 0.17, sz * pr), V(sx * pr, py + postH, sz * (pr - 0.17)), 0.036, 0.036);
  }
  for (const s of [-1, 1]) {
    g.box(0, py + postH, s * pr, 2 * pr + 0.18, 0.05, 0.06, { grain: 0 });
    g.box(s * pr, py + postH, 0, 0.06, 0.05, 2 * pr + 0.18, { grain: 2 });
  }
  const yr = py + postH + 0.05, rise = 0.72;
  hipRoof(g, 0, yr, 0, 2 * pr + 0.2, 2 * pr + 0.2, rise, 'shingle', { tint: LIV.roof, over: 0.08, finial: GOLD });
  pennant(g, 0, yr + rise + 0.1, 0, 0.52, { len: 0.6, fh: 0.15, ry: 0.28, color: LIV.main, trim: LIV.trim });
  g.stage(ST.fit);
  for (const [f, kind, col] of [['f', 'pale', LIV.main], ['b', 'cross', LIV.alt], ['r', 'fess', LIV.main], ['l', 'chief', LIV.alt]]) {
    g.push({ ry: FACE[f] });
    heaterShield(g, 0, py + 0.02, hg + 0.004, 'f', 0.13, { field: col, charge: LIV.trim, kind });
    g.pop();
  }
  wallBanner(g, -0.2, y2 - 0.1, W / 2 + 0.04, 'f', 0.17, 0.66, { color: LIV.main, trim: LIV.trim, emblem: 'disc' });
  return { parts: g.build({ grime: 0.25 }), height: yt + 0.6, smoke: null };
}
