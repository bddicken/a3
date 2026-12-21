// Prints a level's map as text, to look a layout over without the renderer.
// Usage: node tools/map.mjs <scenario> [heights]
//   ~ water   . grass   : dry ground   # crag   ^ snow on walkable ground   t tree   o stone   c i g seams of coal, iron, gold
//   = road   " field   capitals: buildings (S storehouse, otherwise the first letter; the enemy's in small letters)   % wall  & gate  ! wall tower  0 great tower
//     * camp props   E enemy   P our soldiers   @ villagers
import { World, N } from '../src/world.js';

const [, , scenario = 'level3', mode] = process.argv;
const w = new World(11, { scenario, fog: false });
if (mode === 'walled') { const m = w.walledIn(+(process.argv[4] || 0)); console.log('walled in:', m.count); }
const rows = [];
for (let z = 0; z < N; z++) {
  let row = '';
  for (let x = 0; x < N; x++) {
    const i = w.idx(x, z), h = w.heightAt(x + 0.5, z + 0.5);
    if (mode === 'heights') { row += h < 0 ? '~' : String.fromCharCode(48 + Math.min(9, Math.floor(h))); continue; }
    let c = ['.', ':', '~', '#'][w.ground[i]];
    if (c === '.' && w.snowAt(x + 0.5, z + 0.5, h) > 0.5) c = '^';
    if (w.oreAt[i]) c = ' cig'[w.oreAt[i]];
    if (w.treeAt[i]) c = 't';
    if (w.rockAt[i]) c = 'o';
    if (w.fieldAt[i]) c = '"';
    if (w.road[i]) c = '=';
    if (w.propAt[i]) c = '*';
    if (w.bld[i]) { const b = w.buildings.find((b) => b.id === w.bld[i] - 1); c = b.def.wall ? '%' : b.def.gate ? '&' : b.type === 'walltower' ? '!' : b.type === 'bastion' ? '0' : b.type === 'storehouse' ? 'S' : b.type[0].toUpperCase(); if (b.team && !b.def.ring) c = c.toLowerCase(); }
    row += c;
  }
  rows.push(row.split(''));
}
if (mode !== 'heights') for (const u of w.units) {
  const x = Math.floor(u.x), z = Math.floor(u.z);
  if (w.inb(x, z)) rows[z][x] = u.team === 1 ? 'E' : u.squad ? 'P' : '@';
}
console.log('    ' + Array.from({ length: N }, (_, x) => (x % 10 === 0 ? String(x / 10) : ' ')).join(''));
console.log('    ' + Array.from({ length: N }, (_, x) => String(x % 10)).join(''));
rows.forEach((r, z) => console.log(String(z).padStart(3) + ' ' + r.join('')));
const count = (g) => w.ground.reduce((n, v) => n + (v === g), 0);
console.log(`grass ${count(0)} dry ${count(1)} water ${count(2)} crag ${count(3)} · trees ${w.trees.size} stones ${w.rocks.size} · buildings ${w.buildings.length} · ours ${w.units.filter((u) => u.team !== 1).length} enemy ${w.battle ? w.battle.alive(1) : 0}`);
