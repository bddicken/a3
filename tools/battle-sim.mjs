// Plays the battle sandbox without the renderer, AI against AI, and reports how it went.
// Usage: node tools/battle-sim.mjs [games] [duel kindA kindB]
import { World } from '../src/world.js';
import { STATS } from '../src/battle.js';

const [, , gamesArg, mode, ka, kb] = process.argv;
const games = +gamesArg || 10;

function play(seed, army) {
  const w = new World(seed, { scenario: 'battle', battle: { ai: [true, true], aiDelay: 0, army } });
  const b = w.battle;
  let t = 0;
  while (!b.over && t < 600) { w.update(0.05); t += 0.05; }
  return { winner: b.over ? b.over.winner : -1, t, left: [b.alive(0), b.alive(1)], b, w };
}

if (mode === 'duel') {
  // every kind against every other, equal numbers, to see who beats whom
  const kinds = ka ? [ka] : Object.keys(STATS), others = kb ? [kb] : Object.keys(STATS);
  console.log('rows beat columns (wins out of ' + games + ', avg survivors of the winner side)');
  console.log(''.padEnd(13) + others.map((k) => k.slice(0, 7).padStart(9)).join(''));
  for (const a of kinds) {
    let line = a.padEnd(13);
    for (const c of others) {
      let wins = 0, left = 0;
      for (let g = 0; g < games; g++) {
        const n = 8;
        const r = play(100 + g, [[[a, n, 4, 0, 0]], [[c, n, 4, 0, 0]]]);
        if (r.winner === 0) { wins++; left += r.left[0]; }
      }
      line += `${wins}`.padStart(5) + (wins ? `/${(left / wins).toFixed(1)}` : '/-').padStart(4);
    }
    console.log(line);
  }
} else {
  let w0 = 0, w1 = 0, draw = 0, T = 0;
  for (let g = 0; g < games; g++) {
    const r = play(20 + g);
    if (r.winner === 0) w0++; else if (r.winner === 1) w1++; else draw++;
    T += r.t;
    console.log(`game ${g}: winner ${r.winner < 0 ? 'none' : r.winner ? 'red' : 'blue'} after ${r.t.toFixed(0)} s, left blue ${r.left[0]} red ${r.left[1]}`, r.b.squads.map((s) => `${s.team ? 'R' : 'B'}:${s.kind.slice(0, 4)}${s.units.length}`).join(' '));
  }
  console.log({ blue: w0, red: w1, unfinished: draw, avgTime: (T / games).toFixed(0) });
}
