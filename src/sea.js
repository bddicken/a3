// The sea as a sailor knows it: how far off the land each spot of water lies, which waters join up, the way from one
// place to another, where a ship can come close enough to a beach to land people on it, and where a jetty would reach
// water deep enough to lie in. All of it is worked out from the ground, which never changes once a map is made, so it
// is done once and kept (`_chart`; a saved game leaves it out and works it out again).
import { N, GROUND } from './world.js';
import { clamp } from './noise.js';

const FAR = 6; // tiles from the shore past which it is all the same to a ship
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const at = (x, z) => Math.floor(z) * N + Math.floor(x);
const inb = (x, z) => x >= 0 && z >= 0 && x < N && z < N;

// `deep`: tiles from the middle of each tile of water to the nearest land (on land it is less than nothing: how far
// it is to the water). `piers`: the tiles that jetties stand in, which ships go round.
export function chart(w) {
  const rev = w.pierRev || 0;
  let c = w._chart;
  if (!c) {
    const deep = new Float32Array(N * N), wet = (x, z) => w.ground[z * N + x] === GROUND.WATER;
    for (let i = 0; i < N * N; i++) deep[i] = w.ground[i] === GROUND.WATER ? FAR : -FAR;
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        const me = wet(x, z);
        if (!DIRS.some(([dx, dz]) => inb(x + dx, z + dz) && wet(x + dx, z + dz) !== me)) continue;
        for (let dz = -FAR; dz <= FAR; dz++)
          for (let dx = -FAR; dx <= FAR; dx++) {
            const j = (z + dz) * N + x + dx;
            if (!inb(x + dx, z + dz) || wet(x + dx, z + dz) === me) continue;
            const d = Math.hypot(Math.max(Math.abs(dx) - 0.5, 0), Math.max(Math.abs(dz) - 0.5, 0));
            if (d < Math.abs(deep[j])) deep[j] = me ? -d : d;
          }
      }
    c = w._chart = { deep, waters: {}, beaches: {}, piers: null, rev: -1 };
  }
  if (c.rev !== rev) {
    c.rev = rev;
    c.piers = new Uint8Array(N * N);
    for (const b of w.buildings) if (b.pier) for (const [x, z] of underPier(b.pier)) c.piers[z * N + x] = 1;
  }
  return c;
}

// How far off the land any point is, between the middles of the tiles as well as at them.
export function sound(w, x, z) {
  const D = chart(w).deep, fx = clamp(x - 0.5, 0, N - 1.001), fz = clamp(z - 0.5, 0, N - 1.001);
  const i = fx | 0, k = fz | 0, a = fx - i, b = fz - k, o = k * N + i;
  return (D[o] * (1 - a) + D[o + 1] * a) * (1 - b) + (D[o + N] * (1 - a) + D[o + N + 1] * a) * b;
}
// Which way the open water lies from a point near the shore.
export function seaward(w, x, z) {
  const gx = sound(w, x + 0.6, z) - sound(w, x - 0.6, z), gz = sound(w, x, z + 0.6) - sound(w, x, z - 0.6), g = Math.hypot(gx, gz);
  return g > 1e-4 ? { x: gx / g, z: gz / g } : { x: 0, z: 0 };
}

// The waters that a hull wanting `clear` tiles of room can sail between: every tile has the number of the one it is
// part of (0: no room for her there), and `size` says how many tiles each has. (The outermost two rows of the map are
// nobody's: soldiers and ships are both kept in from the edge, see Battle.bounds.)
const RIM = 2;
export function waters(w, clear) {
  const c = chart(w), room = (x, z) => x >= RIM && z >= RIM && x < N - RIM && z < N - RIM && c.deep[z * N + x] >= clear;
  let m = c.waters[clear];
  if (m) return m;
  m = c.waters[clear] = new Int16Array(N * N);
  m.size = [0];
  for (let i = 0; i < N * N; i++) {
    if (m[i] || !room(i % N, (i / N) | 0)) continue;
    const k = m.size.length, todo = [i];
    let n = 0;
    m[i] = k;
    while (todo.length) {
      const o = todo.pop(), x = o % N, z = (o / N) | 0;
      n++;
      for (const [dx, dz] of DIRS) {
        const j = (z + dz) * N + x + dx;
        if (room(x + dx, z + dz) && !m[j]) { m[j] = k; todo.push(j); }
      }
    }
    m.size.push(n);
  }
  return m;
}
// Which of them a ship is in (or lies nearest to: she may be alongside a jetty, closer in than she would sail).
export function waterOf(w, x, z, clear) {
  const m = waters(w, clear), here = inb(x, z) ? m[at(x, z)] : 0;
  if (here) return here;
  let best = 0, bd = 36;
  for (let dz = -5; dz <= 5; dz++)
    for (let dx = -5; dx <= 5; dx++) {
      const tx = Math.floor(x) + dx, tz = Math.floor(z) + dz, d = (tx + 0.5 - x) ** 2 + (tz + 0.5 - z) ** 2;
      if (d < bd && inb(tx, tz) && m[tz * N + tx]) { bd = d; best = m[tz * N + tx]; }
    }
  return best;
}

// The nearest spot to (x, z) that a ship lying at `from` can sail to, or null if there is none within `max`.
export function offshore(w, x, z, clear, from = null, max = Infinity, bounds = null) {
  const m = waters(w, clear), mine = from ? waterOf(w, from.x, from.z, clear) : 0, b = bounds || { x0: 2, x1: N - 2, z0: 2, z1: N - 2 };
  const c = chart(w);
  let best = null, bd = max;
  // (right where she was sent, if there is room there)
  if (inb(x, z) && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && m[at(x, z)] && !c.piers[at(x, z)] && (!mine || m[at(x, z)] === mine)) return { x, z, d: 0 };
  for (let tz = 0; tz < N; tz++)
    for (let tx = 0; tx < N; tx++) {
      const i = tz * N + tx, k = m[i];
      if (!k || (mine && k !== mine) || c.piers[i]) continue;
      const px = tx + 0.5, pz = tz + 0.5;
      if (px < b.x0 || px > b.x1 || pz < b.z0 || pz > b.z1) continue;
      const d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = { x: px, z: pz, d }; }
    }
  return best;
}

// The other side's shore batteries, as far as anybody has seen them, with how near is too near: a ship goes round
// where she can, if where she is bound for is not under their guns itself.
export function perils(w, side) {
  const out = [];
  for (const b of w.buildings) if (b.def.battery && b.state === 'done' && (b.team || 0) !== side && (side || w.seenAt(b.x, b.z))) out.push([b.cx, b.cz, b.def.shoot.range + 1]);
  return out;
}
const under = (list, x, z) => { for (const p of list) if (Math.hypot(x - p[0], z - p[1]) < p[2]) return true; return false; };

// Is the straight line between two points open water, with room for her all the way (and `shy` of those batteries)?
export function clearRun(w, x0, z0, x1, z1, clear, shy = []) {
  const c = chart(w), d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.4));
  const wary = shy.length && !under(shy, x0, z0) && !under(shy, x1, z1);
  for (let i = 1; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n, j = at(x, z);
    if (!inb(x, z) || c.deep[j] < clear || c.piers[j] || (wary && under(shy, x, z))) return false;
  }
  return true;
}

// The way by water from one point to another, as a list of points (the last of them the place itself), or null. She
// keeps off the land where there is room to, and goes some way round to keep out of range of `shy`, the other side's
// batteries. (The world's own scratch space for finding ways serves here too.)
export function voyage(w, x0, z0, x1, z1, clear, shy = []) {
  const c = chart(w), mine = waterOf(w, x0, z0, clear), m = waters(w, clear);
  const from = offshore(w, x0, z0, clear, { x: x0, z: z0 }, 7), to = offshore(w, x1, z1, clear, { x: x0, z: z0 }, 7);
  if (!mine || !from || !to || m[at(to.x, to.z)] !== mine) return null;
  const start = at(from.x, from.z), goal = at(to.x, to.z), gx = goal % N, gz = (goal / N) | 0;
  const gen = ++w._gen, g = w._g, back = w._from, stamp = w._stamp, closed = w._closed, heap = w._heap;
  heap.clear();
  g[start] = 0; back[start] = -1; stamp[start] = gen;
  heap.push(0, start);
  let found = start === goal;
  while (heap.size && !found) {
    const cur = heap.pop();
    if (closed[cur] === gen) continue;
    closed[cur] = gen;
    if (cur === goal) { found = true; break; }
    const cx = cur % N, cz = (cur / N) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = cx + DIRS[k][0], nz = cz + DIRS[k][1], ni = nz * N + nx;
      if (!inb(nx, nz) || closed[ni] === gen || m[ni] !== mine || c.piers[ni]) continue;
      const ng = g[cur] + (k >= 4 ? 1.4142 : 1) * (1 + Math.max(0, clear + 1.6 - c.deep[ni]) ** 2 * 1.5 + (shy.length && under(shy, nx + 0.5, nz + 0.5) ? 2.5 : 0));
      if (stamp[ni] !== gen || ng < g[ni]) {
        g[ni] = ng; back[ni] = cur; stamp[ni] = gen;
        const hx = Math.abs(nx - gx), hz = Math.abs(nz - gz);
        heap.push(ng + Math.max(hx, hz) + 0.4142 * Math.min(hx, hz), ni);
      }
    }
  }
  if (!found) return null;
  const path = [];
  for (let o = goal; o !== start; o = back[o]) path.push({ x: (o % N) + 0.5, z: ((o / N) | 0) + 0.5 });
  path.reverse();
  if (from.d > 0.9) path.unshift({ x: from.x, z: from.z }); // (out from the jetty first)
  if (path.length) path[path.length - 1] = { x: to.x, z: to.z };
  else path.push({ x: to.x, z: to.z });
  return path;
}

// For each tile of land beside the sea, the nearest spot off it where a hull wanting `clear` can lie (its number
// and one; 0 where there is none within a plank's length).
function beaches(w, clear) {
  const c = chart(w);
  let m = c.beaches[clear];
  if (m) return m;
  m = c.beaches[clear] = new Int32Array(N * N);
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      if (w.ground[z * N + x] >= GROUND.WATER || c.deep[z * N + x] < -0.75) continue;
      let bd = 2.75;
      for (let dz = -3; dz <= 3; dz++)
        for (let dx = -3; dx <= 3; dx++) {
          const d = Math.hypot(dx, dz);
          if (d < bd && inb(x + dx, z + dz) && c.deep[(z + dz) * N + x + dx] >= clear) { bd = d; m[z * N + x] = (z + dz) * N + x + dx + 1; }
        }
    }
  return m;
}

// Where a ship lying at `ship` would put people ashore who are bound for (x, z), or take off people who are standing
// there: the spot of water, the tile of beach beside it, which way she lies, and how far there is to walk. The way on
// foot is what counts most, the way she has to sail much less. Null if no beach there can be reached by both.
// (`side`: who is walking; `taken(x, z)`: whether another ship already lies there. A beach out of range of the other
// side's batteries is worth a longer walk.)
export function strand(w, ship, x, z, clear, { side = 0, taken = null, bounds = null } = {}) {
  const m = waters(w, clear), mine = waterOf(w, ship.x, ship.z, clear), shore = beaches(w, clear), was = w.side, c = chart(w);
  const b = bounds || { x0: 2, x1: N - 2, z0: 2, z1: N - 2 }, shy = perils(w, side);
  if (!mine) return null;
  w.side = side;
  try {
    // from the nearest ground that can be stood on
    let from = -1, bd = 7;
    for (let dz = -6; dz <= 6; dz++)
      for (let dx = -6; dx <= 6; dx++) {
        const tx = Math.floor(x) + dx, tz = Math.floor(z) + dz, d = Math.hypot(tx + 0.5 - x, tz + 0.5 - z);
        if (d < bd && w.walkable(tx, tz)) { bd = d; from = tz * N + tx; }
      }
    if (from < 0) return null;
    const gen = ++w._gen, g = w._g, stamp = w._stamp, closed = w._closed, heap = w._heap;
    heap.clear();
    g[from] = 0; stamp[from] = gen;
    heap.push(0, from);
    let best = null, score = Infinity;
    while (heap.size) {
      const cur = heap.pop();
      if (closed[cur] === gen) continue;
      closed[cur] = gen;
      if (g[cur] > score || g[cur] > 60) break;
      const cx = cur % N, cz = (cur / N) | 0, sea = shore[cur] - 1;
      if (sea >= 0 && m[sea] === mine && !c.piers[sea]) {
        const sx = (sea % N) + 0.5, sz = ((sea / N) | 0) + 0.5;
        const v = g[cur] + Math.hypot(sx - ship.x, sz - ship.z) * 0.22 + (taken?.(sx, sz) ? 5 : 0) + (shy.length && under(shy, sx, sz) ? 9 : 0);
        if (v < score && sx >= b.x0 && sx <= b.x1 && sz >= b.z0 && sz <= b.z1) { score = v; best = { x: sx, z: sz, lx: cx + 0.5, lz: cz + 0.5, walk: g[cur] }; }
      }
      for (let k = 0; k < 8; k++) {
        const dx = DIRS[k][0], dz = DIRS[k][1], nx = cx + dx, nz = cz + dz, ni = nz * N + nx;
        if (!inb(nx, nz) || closed[ni] === gen || !w.walkable(nx, nz)) continue;
        if (k >= 4 && w.corner(cx + dx, cz) + w.corner(cx, cz + dz) > 2) continue;
        const ng = g[cur] + (k >= 4 ? 1.4142 : 1);
        if (stamp[ni] !== gen || ng < g[ni]) { g[ni] = ng; stamp[ni] = gen; heap.push(ng, ni); }
      }
    }
    if (best) {
      // she lies along the shore, not bows on to it, whichever way round she comes to it more easily
      const out = Math.atan2(best.x - best.lx, best.z - best.lz), along = Math.atan2(best.x - ship.x, best.z - ship.z);
      best.dir = Math.cos(out + Math.PI / 2 - along) >= 0 ? out + Math.PI / 2 : out - Math.PI / 2;
    }
    return best;
  } finally { w.side = was; }
}

// ----------------------------------------------------------------- jetties ----

const HEAD = 1.12; // from the end of a jetty to the middle of the ship lying across it
const LONGEST = 6; // tiles
const SLIP = 7; // tiles of slipway and sea room that a hull wants to be built on and to slide out over

// The jetty that a building of bw x bh tiles at (x, z) runs out to deep water from one of its sides, and the berth
// across the end of it: { x0, z0, x1, z1, dir, berth: { x, z, dir } }, `dir` being the way out to sea. A shipyard
// (`slip`) has a slipway beside the jetty as well, two tiles wide, for the hulls to be built on and launched from
// ({ x, z, dir }: the middle of its landward end). The berth then lies to the other side, clear of whatever is
// launched. Null where the water is too far off or too shallow, or something stands in the way.
// (`ex`: the column of its doorstep, which is left clear; `clear`: how much room the biggest hull to lie there wants)
export function pierFor(w, x, z, bw, bh, { clear = 1.5, slip = false, ex = x + (bw >> 1) } = {}) {
  const c = chart(w), m = waters(w, clear);
  // (what a jetty or a slip may be laid over: 0 open water, 1 bare ground, 2 neither)
  const over = (tx, tz) => {
    if (tx < 4 || tz < 4 || tx > N - 5 || tz > N - 5) return 2;
    const i = tz * N + tx;
    if (w.ground[i] === GROUND.WATER) return c.piers[i] ? 2 : 0;
    return w.ground[i] === GROUND.ROCK || w.bld[i] || w.rockAt[i] || w.propAt[i] || w.fieldAt[i] || w.treeAt[i] || w.pierAt[i] ? 2 : 1;
  };
  let best = null, score = Infinity;
  for (const [dx, dz, side] of [[0, -1, bw], [0, 1, bw], [-1, 0, bh], [1, 0, bh]]) {
    // (the middle of that side of the building, and the way along it)
    const ox = x + (dx > 0 ? bw : dx < 0 ? 0 : bw / 2), oz = z + (dz > 0 ? bh : dz < 0 ? 0 : bh / 2), ax = dz ? 1 : 0, az = dx ? 1 : 0;
    const tile = (along, out) => [Math.floor(ox + ax * along + dx * (out + 0.5)), Math.floor(oz + az * along + dz * (out + 0.5))];
    const door = (along) => dz > 0 && Math.floor(ox + along) === ex;
    for (let i = 0; i < side; i++) {
      const off = i - (side - 1) / 2;
      if (door(off)) continue;
      let k = 0, sea = false, reach = -1;
      for (; k < LONGEST; k++) {
        const [tx, tz] = tile(off, k), what = over(tx, tz);
        if (what === 2 || (what === 1 && sea)) break; // (once out over the water it does not come back to land)
        if (what === 1) continue;
        sea = true;
        if (c.deep[tz * N + tx] >= clear && m.size[m[tz * N + tx]] >= 90) { reach = k; break; }
      }
      if (reach < 0) continue;
      for (const hand of [1, -1]) {
        const shift = slip ? 1.3 * hand : 0, bx = ox + ax * (off + shift) + dx * (reach + 0.5), bz = oz + az * (off + shift) + dz * (reach + 0.5);
        // room for the length of a ship across the end of it
        if (![-2.6, 0, 2.6].every((o) => sound(w, bx + ax * o, bz + az * o) >= (o ? 0.85 : clear * 0.9))) continue;
        let way = null;
        if (slip) {
          const mid = off - 2.5 * hand;
          let ok = true, wet = 0;
          for (let o = 0; o < SLIP && ok; o++)
            for (const a of [mid - 0.5, mid + 0.5]) {
              const what = over(...tile(a, o));
              if (door(a) || what === 2 || (what === 1 && (wet || o > 3))) ok = false;
              else if (!what && a > mid) wet++;
            }
          const lx = ox + ax * mid + dx * SLIP, lz = oz + az * mid + dz * SLIP;
          if (!ok || wet < 3 || sound(w, lx, lz) < clear || m[at(lx, lz)] !== m[at(bx, bz)]) continue;
          way = { x: ox + ax * mid, z: oz + az * mid, dir: Math.atan2(dx, dz) };
        }
        const v = reach + (dz > 0 ? 1.2 : 0) + Math.abs(off) * (slip ? -0.1 : 0.3);
        if (v >= score) continue;
        score = v;
        const out = Math.atan2(dx, dz), ahead = (dir) => sound(w, bx + Math.sin(dir) * 5, bz + Math.cos(dir) * 5) + sound(w, bx + Math.sin(dir) * 9, bz + Math.cos(dir) * 9);
        best = {
          x0: ox + ax * off, z0: oz + az * off, x1: ox + ax * off + dx * (reach + 0.5 - HEAD), z1: oz + az * off + dz * (reach + 0.5 - HEAD), dir: out,
          berth: { x: bx, z: bz, dir: ahead(out + Math.PI / 2) >= ahead(out - Math.PI / 2) ? out + Math.PI / 2 : out - Math.PI / 2 },
          ...(way ? { slip: way } : {}),
        };
      }
    }
  }
  return best;
}
// The tiles a jetty stands over, and the slipway beside it, land and water both.
export function underPier(p) {
  const out = [], seen = new Set(), put = (x, z) => { x = Math.floor(x); z = Math.floor(z); if (inb(x, z) && !seen.has(z * N + x)) { seen.add(z * N + x); out.push([x, z]); } };
  const sn = Math.sin(p.dir), cs = Math.cos(p.dir), long = Math.hypot(p.x1 - p.x0, p.z1 - p.z0);
  for (let o = 0.5; o < long + 0.4; o++) put(p.x0 + sn * o, p.z0 + cs * o);
  if (p.slip) for (let o = 0.5; o < SLIP - 1; o++) for (const a of [-0.5, 0.5]) put(p.slip.x + sn * o + cs * a, p.slip.z + cs * o - sn * a);
  return out;
}
