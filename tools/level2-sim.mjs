// Plays the second level without the renderer: a simple bot lays out the new trades, recruits as the arms
// come in, and when it has enough soldiers sends them over the ford. Reports how long the mustering took and how
// the fight went, so the raiders' numbers and the level's goal can be set against each other.
// Usage: node tools/level2-sim.mjs [games] [soldiers to muster before attacking] [fight only: 1]
import { World } from '../src/world.js';
import { mulberry32 } from '../src/noise.js';

const [, , gamesArg, musterArg, fightOnly] = process.argv;
const games = +gamesArg || 5, MUSTER = +musterArg || 12;

// the nearest spot to (x, z) where the building can go
function place(w, type, x, z) {
  for (let r = 0; r < 12; r++)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++)
        if (Math.max(Math.abs(dx), Math.abs(dz)) === r && w.canPlace(type, x + dx, z + dz)) return w.addBuilding(type, x + dx, z + dz);
  return null;
}

function play(seed) {
  const raiders = process.env.RAIDERS ? JSON.parse(process.env.RAIDERS) : undefined; // to try other garrisons: [[kind, men, files, dx, dz], ...]
  const w = new World(11, { scenario: 'level2', raiders, battle: { rng: mulberry32(seed) } }); // the level's own map, different dice
  const B = w.battle, log = {};
  let bar = null;
  if (fightOnly) {
    // straight to the fight: a mixed company of the arms the level offers, drawn up south of the ford
    const mix = ['axeman', 'spearman', 'bowman'];
    for (let i = 0; i < 3; i++) B.addSquad(0, mix[i], Math.round(MUSTER / 3), 26 + i * 4, 31, Math.PI, 4);
    w.mustered = MUSTER;
  } else {
    const plan = [['pigfarm', 37, 51], ['butcher', 21, 46], ['tannery', 40, 45], ['weaponshop', 36, 44], ['armorshop', 39, 44], ['barracks', 27, 34], ['farm', 27, 51], ['woodcutter', 16, 44]];
    for (const [type, x, z] of plan) { const b = place(w, type, x, z); if (!b) console.log('no room for', type); if (type === 'barracks') bar = b; }
  }
  let t = 0, sent = 0;
  const built = () => w.buildings.filter((b) => b.state === 'done').length;
  while (t < 3600) {
    w.update(0.05); t += 0.05;
    if (!fightOnly && bar && bar.state === 'done' && Math.round(t * 20) % 20 === 0) {
      if (!log.barracks) log.barracks = t;
      for (const k of ['axeman', 'spearman', 'bowman']) if (w.mustered < MUSTER + 8 && w.canRecruit(k)) w.recruit(bar, k);
      // an axe with no armour to go with it makes a militiaman, once the axes are piling up
      if (w.stock.axe - w.stockRes.axe >= 3 && w.canRecruit('militia') && w.mustered < MUSTER + 8) w.recruit(bar, 'militia');
    }
    if (!sent && w.mustered >= MUSTER) { sent = t; B.ai[0] = true; log.muster = t; log.army = B.squads.filter((s) => s.team === 0).map((s) => `${s.kind.slice(0, 4)}${s.units.length}`).join(' '); }
    if (sent && (B.cleared || (!B.alive(0) && w.mustered >= MUSTER + 8))) break;
    if (sent && !B.alive(0) && fightOnly) break;
  }
  return { t, sent, won: !!B.cleared, left: [B.alive(0), B.alive(1)], mustered: w.mustered, log, built: built() };
}

let wins = 0, tm = 0, tf = 0;
for (let g = 0; g < games; g++) {
  const r = play(100 + g);
  if (r.won) wins++;
  tm += r.sent; tf += r.t - r.sent;
  console.log(`game ${g}: ${r.won ? 'won' : 'lost'} · mustered ${r.mustered} (${r.log.army || ''}) by ${(r.sent / 60).toFixed(1)} min · fight ${(r.t - r.sent).toFixed(0)} s · left blue ${r.left[0]} red ${r.left[1]} · barracks at ${((r.log.barracks || 0) / 60).toFixed(1)} min`);
}
console.log({ wins, games, avgMusterMin: (tm / games / 60).toFixed(1), avgFightSec: (tf / games).toFixed(0) });
