// Plays the settlement without the renderer and reports how long villagers stood about waiting for a carrier.
// Usage: node tools/economy-sim.mjs [scenario=level1|town] [minutes=20] [seed=11] [--quiet]
//
// "Waiting on a carrier" means the goods exist (or the storehouse has room) and only the carrying is missing:
//   full    a building with six goods at the door, so its worker has stopped
//   empty   a staffed workshop out of an input that is lying in the storehouse or at another door
//   site    a building site whose builders have used up what was delivered, with more to be had
//   road    a builder with nothing to do while a planned road waits for a stone that is to be had
// For each the longest single wait and the total are given, in seconds.
import { World, BUILDINGS } from '../src/world.js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const quiet = process.argv.includes('--quiet');
const scenario = args[0] || 'level1', minutes = +args[1] || 20, seed = +args[2] || 11;

// What a player might do on the first level: a burst of building at the start, with roads between, then more as it goes.
const PLAN = [
  [2, 'woodcutter'], [3, 'quarry'], [4, 'sawmill'], [5, 'roads', 14], [20, 'farm'], [22, 'fishery'], [25, 'inn'],
  [60, 'mill'], [62, 'bakery'], [64, 'roads', 16], [120, 'woodcutter'], [125, 'farm'], [180, 'quarry'], [185, 'roads', 20],
  [300, 'sawmill'], [305, 'fishery'], [420, 'farm'], [425, 'mill'], [430, 'roads', 20], [600, 'bakery'], [605, 'woodcutter'],
];

export function place(w, type) {
  const c = w.centre;
  let best = null, bd = Infinity;
  for (let z = 2; z < 62; z++)
    for (let x = 2; x < 62; x++) {
      if (!w.canPlace(type, x, z)) continue;
      // (a tile of elbow room, so that the script does not wall its own doors in)
      const d = BUILDINGS[type];
      let clear = true;
      for (let dz = -1; dz <= d.h + 1 && clear; dz++)
        for (let dx = -1; dx <= d.w && clear; dx++) if (w.bld[w.idx(x + dx, z + dz)] || w.road[w.idx(x + dx, z + dz)]) clear = false;
      if (!clear) continue;
      const dist = Math.hypot(x - c.x, z - c.z);
      if (dist < bd) { bd = dist; best = [x, z]; }
    }
  return best && w.addBuilding(type, best[0], best[1]);
}

// A stretch of planned road out from the newest doorsteps towards the storehouse.
export function roads(w, n) {
  const s = w.store;
  for (const b of [...w.buildings].reverse()) {
    let x = b.ex, z = b.ez + 1;
    while (n > 0 && (x !== s.ex || z !== s.ez + 1)) {
      if (w.planRoad(x, z)) n--;
      const nx = x + Math.sign(s.ex - x), nz = z + Math.sign(s.ez + 1 - z);
      if (nx !== x && w.walkable(nx, z)) x = nx; else if (nz !== z && w.walkable(x, nz)) z = nz; else break;
    }
    if (n <= 0) break;
  }
}

const toBeHad = (w, res, b) => !!w.findSource(res, b.ex, b.ez, b);

// Who is waiting on a carrier right now: [key, kind] pairs.
export function waiting(w) {
  const out = [];
  for (const b of w.buildings) {
    if (b.cutOff > w.time) continue;
    if (b.state === 'done') {
      let goods = 0;
      for (const r in b.out) if (r !== 'horse') goods += b.out[r];
      if (w.outTotal(b) >= 6 && goods > 0) out.push([`${b.type}#${b.id}`, 'full']);
      else if (b.def.in && b.staffed) for (const r of b.def.in) if (b.inp[r] <= 0 && toBeHad(w, r, b)) { out.push([`${b.type}#${b.id}`, 'empty']); break; }
    } else if (b.state === 'site' && w.deliveredFrac(b) <= b.progress + 1e-6) {
      const idle = w.units.some((u) => u.kind === 'builder' && (!u.job || u.job.b === b));
      if (idle) for (const r in b.def.cost) if (b.delivered[r] < b.def.cost[r] && toBeHad(w, r, b)) { out.push([`site ${b.type}#${b.id}`, 'site']); break; }
    }
  }
  const free = w.units.filter((u) => u.kind === 'builder' && !u.job && !(u.cheer > 0)).length;
  if (free && w.stock.stone - w.stockRes.stone > 0) {
    let ready = 0, bare = 0;
    for (const r of w.roadSites.values()) { if (r.delivered && !r.claimed) ready++; else if (!r.delivered) bare++; }
    if (bare && ready < free) out.push(['roads', 'road']);
  }
  return out;
}

export function run({ scenario = 'level1', minutes = 20, seed = 11, plan = PLAN, log = () => {}, setup } = {}) {
  const w = new World(seed, { scenario });
  setup?.(w);
  const dt = 0.05, stats = new Map(), cur = new Map();
  let step = 0;
  for (let t = 0; t < minutes * 60; t += dt) {
    if (scenario === 'level1')
      while (step < plan.length && plan[step][0] <= t) {
        const [, what, n] = plan[step++];
        if (what === 'roads') roads(w, n);
        else if (!place(w, what)) log(`${t.toFixed(0)}s: no room for a ${what}`);
      }
    w.update(dt);
    w.events.length = 0;
    const now = new Set();
    for (const [key, kind] of waiting(w)) {
      const k = `${kind} ${key}`;
      now.add(k);
      cur.set(k, (cur.get(k) || 0) + dt);
      const s = stats.get(k) || { kind, total: 0, longest: 0 };
      s.total += dt;
      s.longest = Math.max(s.longest, cur.get(k));
      stats.set(k, s);
    }
    for (const k of cur.keys()) if (!now.has(k)) cur.delete(k);
  }
  const byKind = {};
  for (const [k, s] of stats) {
    const a = (byKind[s.kind] ||= { total: 0, longest: 0, worst: '' });
    a.total += s.total;
    if (s.longest > a.longest) { a.longest = s.longest; a.worst = k; }
  }
  // (anything still waiting when the run stops has been waiting that long, and counting)
  const still = [...cur].filter(([, v]) => v > 60).map(([k, v]) => `${k} (${v.toFixed(0)}s)`);
  return { w, stats, byKind, still };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = run({ scenario, minutes, seed, log: quiet ? undefined : console.log });
  const w = r.w;
  console.log(`${scenario}, seed ${seed}, ${minutes} min: ${w.buildings.filter((b) => b.state === 'done').length} buildings standing, ${w.buildings.filter((b) => b.state === 'site').length} sites, ${w.roadSites.size} roads unpaved, ${w.units.filter((u) => u.kind === 'carrier').length} carriers`);
  for (const kind of ['full', 'empty', 'site', 'road']) {
    const a = r.byKind[kind];
    console.log(`  ${kind.padEnd(6)} ${a ? `total ${a.total.toFixed(0).padStart(6)}s   longest ${a.longest.toFixed(0).padStart(5)}s  (${a.worst})` : 'never'}`);
  }
  if (!quiet) for (const [k, s] of [...r.stats].sort((a, b) => b[1].longest - a[1].longest).slice(0, 12)) console.log(`    ${k.padEnd(28)} longest ${s.longest.toFixed(0).padStart(5)}s  total ${s.total.toFixed(0).padStart(6)}s`);
  console.log(r.still.length ? `  still waiting at the end: ${r.still.join(', ')}` : '  nobody had been waiting long at the end');
  console.log(`  made: ${Object.entries(w.made).map(([k, v]) => `${k} ${v}`).join(', ')}   meals ${w.meals}`);
}
