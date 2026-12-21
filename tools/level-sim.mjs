// Plays levels III to X without the renderer, with a bot standing in for the player: it lays out the buildings a
// level asks for, recruits as the arms come in, keeps its soldiers at home while there are raiders about, and when
// it has enough of them marches on the enemy's camps. Reports when each thing happened and how it ended, so that
// garrisons, raids and deadlines can be set against what a village can really do.
// Usage: node tools/level-sim.mjs <level> [games=3] [key=value ...]
//   muster=N   soldiers to have before marching (default: the level's own)      minutes=N  give up after this long
//   idle=1     build and recruit nothing (what the level does to a player who does nothing)
//   fight=1    skip the village: the army in `army=` (kind:n,kind:n) against the level's enemy, straight away
//   rest=1     (with fight) the soldiers stand easy after each camp falls until their wounds have mended
//   auto=1     the level's own soldiers sent straight at the enemy; auto=2: the same, resting after each camp
//   opts=JSON  passed to the level's set-up (garrison, camps, posts, raids, army)   quiet=1  only the tally   news=1  the level's news too
//   roads=N    lay a road from each new building to the storehouse if that is no more than N tiles (default 9; 0: none)
//   trace=1    our strength and theirs every two minutes   gold=1  (level VII) how the gold mine, mint and builders stand
//   norecruit=1  build, but ask the barracks for nobody      hunt=1  go out after every engine, escorted or not
// The castle levels (XI to XIII) have more in their bots: `put` (a building at an exact tile), `walls` (runs of wall),
// `engines` (what the siege workshop keeps up), `siege` (camps are besieged: the catapults bring the towers down,
// then the wall is opened, and only then do the soldiers go in) and `needs` (engines to have before each march).
import { World, BUILDINGS, SOLDIERS } from '../src/world.js';
import { STATS } from '../src/battle.js';
import { mulberry32 } from '../src/noise.js';
import { LEVELS, goalState } from '../src/level-list.js';

const args = process.argv.slice(2), level = +args[0] || 3, games = +(args[1] || 3);
const opt = Object.fromEntries(args.slice(2).map((a) => a.split('=')));

// What the bot builds, in order ([seconds, building, near x, near z]; near the village centre unless it says),
// which soldiers it asks the barracks for (best first), and when it marches.
const IRON = ['swordsman', 'pikeman', 'crossbowman'], LEATHER = ['axeman', 'spearman', 'bowman'];
const BOTS = {
  3: {
    build: [[3, 'coalmine'], [4, 'ironmine'], [5, 'smelter'], [6, 'weaponsmith'], [7, 'armorsmith'], [120, 'coalmine'], [240, 'ironmine'], [300, 'smelter'], [420, 'coalmine']],
    recruit: [...IRON], muster: 18,
  },
  4: {
    build: [[3, 'barracks'], [4, 'watchtower', 17, 31], [5, 'tannery'], [6, 'armorshop'], [60, 'watchtower', 46, 31], [150, 'butcher'], [260, 'weaponshop'], [400, 'watchtower', 20, 32], [500, 'watchtower', 44, 32], [520, 'farm'], [700, 'pigfarm']],
    recruit: [...LEATHER, 'militia'], posts: [[17.5, 33.5], [46.5, 33.5]],
  },
  5: {
    build: [[3, 'coalmine'], [4, 'stables'], [5, 'weaponshop'], [6, 'armorshop'], [7, 'pigfarm'], [60, 'goldmine'], [62, 'mint'], [150, 'farm'], [200, 'ironmine'], [202, 'smelter'], [260, 'weaponsmith'], [262, 'armorsmith'], [330, 'watchtower', 30, 37], [400, 'coalmine'], [480, 'farm'], [600, 'watchtower', 36, 45]],
    recruit: ['knight', 'scout', ...IRON, 'spearman', 'axeman', 'bowman'], muster: 30,
  },
  7: {
    build: [[3, 'farm'], [4, 'quarry', 37, 38], [5, 'vineyard'], [6, 'fishery'], [40, 'mill'], [42, 'bakery'], [44, 'farm'], [100, 'pigfarm'], [102, 'butcher'], [104, 'vineyard'], [160, 'coalmine', 40, 27], [162, 'goldmine', 43, 22], [164, 'mint', 40, 22], [240, 'vineyard'], [300, 'fishery'], [360, 'farm'], [420, 'pigfarm']],
  },
  8: {
    build: [[3, 'coalmine'], [4, 'ironmine'], [5, 'smelter'], [6, 'weaponsmith'], [7, 'armorsmith'], [100, 'watchtower', 40, 34], [140, 'watchtower', 20, 33], [200, 'coalmine'], [260, 'farm'], [320, 'stables'], [400, 'smelter'], [460, 'ironmine'], [600, 'watchtower', 42, 42], [700, 'coalmine']],
    recruit: [...IRON, ...LEATHER], camps: [[0, 32], [1, 40, 12]],
  },
  9: {
    build: [[3, 'watchtower', 34, 21], [4, 'watchtower', 54, 38], [5, 'watchtower', 12, 48], [100, 'coalmine'], [200, 'farm'], [300, 'watchtower', 28, 23], [400, 'watchtower', 52, 41], [500, 'watchtower', 16, 50]],
    recruit: ['knight', ...IRON, ...LEATHER, 'militia'],
  },
  10: {
    build: [[3, 'coalmine'], [4, 'farm'], [60, 'smelter'], [120, 'ironmine'], [180, 'stables'], [240, 'coalmine'], [300, 'watchtower', 29, 44], [360, 'weaponsmith'], [420, 'armorsmith'],
      [480, 'coalmine'], [540, 'farm'], [600, 'smelter'], [660, 'ironmine'], [740, 'watchtower', 26, 33], [840, 'pigfarm'], [940, 'armorshop'], [1040, 'coalmine']],
    recruit: [...IRON, 'knight', ...LEATHER], camps: [[0, 48, 14], [1, 56, 20], [2, 74, 36]],
  },
  // (the castle levels: `put` is what is set down at an exact tile, [seconds, building, x, z]; `walls` runs of wall, [seconds, x0, z0, x1, z1])
  11: {
    put: [[3, 'keep', 31, 27], [20, 'gate', 32, 23], [22, 'walltower', 30, 23], [24, 'walltower', 34, 23], [200, 'walltower', 32, 51], [420, 'walltower', 26, 23], [440, 'walltower', 38, 23]],
    walls: [[5, 24, 23, 40, 23], [60, 29, 51, 36, 51]],
    build: [[90, 'tannery'], [92, 'armorshop'], [94, 'weaponshop'], [240, 'pigfarm'], [300, 'butcher'], [400, 'farm']],
    recruit: [...LEATHER, 'militia'], posts: [[32.5, 26.5], [32.5, 48.5]],
  },
  12: {
    build: [[100, 'coalmine'], [200, 'farm']],
    recruit: ['knight', ...IRON, ...LEATHER, 'militia'], posts: [[36.5, 39.5], [21.5, 27.5]],
  },
  // (`engines`: what it asks the siege workshop for, in order, as the planks and iron come in)
  13: {
    build: [[3, 'siegeshop'], [5, 'farm'], [60, 'smelter'], [120, 'ironmine'], [300, 'weaponsmith'], [360, 'armorsmith'], [460, 'sawmill'], [520, 'woodcutter'], [600, 'smelter'], [800, 'pigfarm']],
    put: [[240, 'walltower', 27, 46], [640, 'walltower', 28, 51]],
    engines: { catapult: 3, ram: 2 },
    recruit: [...IRON, ...LEATHER], camps: [[0, 50, 14], [1, 70, 26]], siege: true, needs: [2, 5], // (`needs`: engines to have before marching on each)
  },
};

// the nearest spot to (x, z) where the building can go, with a tile of elbow room so that doors are not walled in
function place(w, type, x = w.centre.x, z = w.centre.z) {
  const d = BUILDINGS[type];
  let best = null, bd = Infinity;
  for (let tz = 2; tz < 62; tz++)
    for (let tx = 2; tx < 62; tx++) {
      const dist = Math.hypot(tx - x, tz - z);
      if (dist >= bd || !w.canPlace(type, tx, tz)) continue;
      let clear = true;
      for (let dz = -1; dz <= d.h + 1 && clear; dz++)
        for (let dx = -1; dx <= d.w && clear; dx++) if (w.bld[w.idx(tx + dx, tz + dz)] || w.road[w.idx(tx + dx, tz + dz)]) clear = false;
      if (clear) { bd = dist; best = [tx, tz]; }
    }
  const b = best && w.addBuilding(type, best[0], best[1]);
  // and a road from its door to the nearest one there is, as a player would lay it (roads=0: none)
  // (not all the way from an outlying mine, though: every tile is a stone the builders could have had)
  const way = (b && w.store && opt.roads !== '0' && w.findPath(b.ex, b.ez, w.store.ex, w.store.ez)) || [];
  if (way.length <= +(opt.roads || 9)) for (const t of way) w.planRoad(Math.floor(t.x), Math.floor(t.z));
  return b;
}

function play(seed) {
  play.taken = 0;
  const bot = BOTS[level] || {}, idle = !!opt.idle;
  for (const p of [...(bot.put || []), ...(bot.walls || [])]) p.done = false;
  const w = new World(11, { scenario: `level${level}`, battle: { rng: mulberry32(seed) }, fog: false, ...JSON.parse(opt.opts || '{}') }); // (the bot knows the map: no fog of war) // opts: what the level's own set-up can be told (garrison, camps, raids, army)
  const B = w.battle, log = [], minutes = +opt.minutes || 75, MUSTER = +opt.muster || bot.muster || 0;
  const say = (t, text) => log.push(`${(t / 60).toFixed(1)}m ${text}`);
  const goals = opt.fight ? [] : LEVELS[level].goals, met = goals.map(() => false);
  if (opt.fight && !opt.auto) {
    // the army asked for, drawn up where the level's own soldiers stand (or by the storehouse)
    for (const s of [...B.squads]) if (s.team === 0) { for (const u of s.units) { u.dead = true; u.deadT = 99; } s.units = []; }
    const at = w.store ? { x: w.store.ex, z: w.store.ez + 3 } : w.centre;
    (opt.army || 'axeman:12').split(',').forEach((a, i) => { const [k, n] = a.split(':'); for (let left = +n, j = 0; left > 0; left -= 12, j++) B.addSquad(0, k, Math.min(12, left), at.x - 6 + i * 3.4, at.z + j * 3, Math.PI, 4); });
    B.ai[0] = true;
  }
  if (opt.auto) { B.ai[0] = true; opt.fight = 1; } // auto=1: the level's own soldiers, sent straight at the enemy
  let won = false, phase = 'home', goal = null, rally = null, since = 0, marched = 0;
  let step = 0, t = 0, camps = B ? B.camps.map(() => false) : [], wavesSeen = 0, lostBuildings = 0, n0 = w.buildings.length;
  const home = w.store ? { x: w.store.cx, z: w.store.cz } : w.centre;
  for (; t < minutes * 60; t += 0.05) {
    w.update(0.05); w.events.length = 0;
    for (const n of w.notes.splice(0)) if (opt.news) say(t, n.text);
    if (w.lost) { say(t, `LOST (${w.lost})`); break; }
    if (level === 7 && opt.gold && Math.round(t * 20) % 2400 === 0 && t > 1) say(t, `  gold chain: ${w.buildings.filter((b) => ['goldmine', 'mint', 'coalmine'].includes(b.type)).map((b) => `${b.type}@${b.x},${b.z} ${b.state} in${JSON.stringify(b.inp || {})} out${JSON.stringify(b.out || {})} w${b.worker ? 1 : 0}`).join(' | ')} · stock goldore ${w.stock.goldore} coal ${w.stock.coal} plank ${w.stock.plank} stone ${w.stock.stone} · idle carriers ${w.units.filter((u) => u.kind === 'carrier' && !u.task).length} · made stone ${w.made.stone || 0} plank ${w.made.plank || 0} log ${w.made.log || 0} · roads wanted ${w.roadSites.size} · sites ${w.buildings.filter((b) => b.state !== 'done').map((b) => b.type).join(',')} · quarry ${w.buildings.filter((b) => b.type === 'quarry').map((b) => `${b.x},${b.z} ${b.state} out${JSON.stringify(b.out)}`).join(';')} rocks ${w.rocks.size}`);
    if (level === 7 && Math.round(t * 20) % 3600 === 0 && t > 1) say(t, `bread ${w.stock.bread} sausage ${w.stock.sausage} wine ${w.stock.wine} fish ${w.stock.fish} gold ${w.stock.gold} · buildings ${w.buildings.filter((b) => b.state === 'done').length}`);
    if (Math.round(t * 20) % 20) continue;
    // --- once a second
    if (opt.trace && B && Math.round(t) % 120 === 0) say(t, `· ours ${B.alive(0)} theirs ${B.alive(1)} · buildings ${w.buildings.filter((b) => b.state === 'done').length} · burnt ${w.scorch ? w.scorch.length : 0} · ${phase} · mailed ${B.squads.reduce((n, sq) => n + (sq.team === 0 && (IRON.includes(sq.kind) || sq.kind === 'knight') ? sq.units.length : 0), 0)} engines ${B.squads.reduce((n, sq) => n + (sq.team === 0 && STATS[sq.kind].engine ? sq.units.length : 0), 0)} raiders ${B.squads.filter((sq) => sq.team === 1 && sq.raid && sq.units.length).map((sq) => `${sq.kind}${sq.units.length}@${sq.cx | 0},${sq.cz | 0}:${sq.order}`).join(' ')} iron ${w.stock.iron} plank ${w.stock.plank}`);
    goals.forEach((g, i) => { if (!met[i] && goalState(w, g).done) { met[i] = true; say(t, `goal: ${Object.entries(g).map(([k, v]) => `${k} ${Array.isArray(v) ? '' : v}`).join(' ').trim()}`); } });
    if (!idle && !opt.fight) {
      // what goes at an exact tile, and runs of wall (the castle levels)
      for (const p of bot.put || []) if (!p.done && p[0] <= t) { p.done = true; const [, type, x, z] = p; if (w.canPlace(type, x, z)) w.addBuilding(type, x, z); else say(t, `cannot put ${type} at ${x},${z}`); }
      for (const l of bot.walls || []) if (!l.done && l[0] <= t) {
        l.done = true;
        for (let x = l[1], z = l[2]; ; x += Math.sign(l[3] - x), z += Math.sign(l[4] - z)) { if (w.canPlace('wall', x, z)) w.addBuilding('wall', x, z); if (x === l[3] && z === l[4]) break; }
      }
      while (bot.build && step < bot.build.length && bot.build[step][0] <= t) {
        const [, type, x, z] = bot.build[step++];
        if (!place(w, type, x, z)) say(t, `no room for ${type}`);
      }
      // (a siege workshop that has been burnt is put up again, as anybody would)
      if (bot.engines && t > 30 && !w.buildings.some((b) => b.type === 'siegeshop') && !place(w, 'siegeshop')) say(t, 'no room for siegeshop');
      const shop = w.buildings.find((b) => b.type === 'siegeshop' && b.state === 'done');
      // (engines are kept up to strength: so many of each kind, the catapults first)
      if (shop && bot.engines && !shop.making) for (const [k, n] of Object.entries(bot.engines)) if (B.squads.reduce((a, sq) => a + (sq.team === 0 && sq.kind === k ? sq.units.length : 0), 0) < n && w.buildEngine(shop, k)) break;
      const bar = w.buildings.find((b) => b.type === 'barracks' && b.state === 'done');
      if (bar && bot.recruit && !opt.norecruit) for (const k of bot.recruit) while (w.canRecruit(k) && (k !== 'militia' || w.stock.axe - w.stockRes.axe >= 3)) w.recruit(bar, k);
    }
    if (goals.length && met.every(Boolean)) { say(t, 'every goal met'); won = true; break; }
    if (!B) continue;
    B.camps.forEach((c, i) => { if (!camps[i] && !B.campLeft(c)) { camps[i] = true; say(t, `${c.name} taken (ours left ${B.alive(0)})`); } });
    if (B.waves.length > wavesSeen) { wavesSeen = B.waves.length; }
    if (opt.fight) { if (!B.alive(0) || !B.alive(1)) break; if (opt.auto == 2 || opt.rest) {
      // auto=2: a commander with some patience: after each camp falls the soldiers stand easy until their wounds have mended
      const taken = camps.filter(Boolean).length;
      if (taken !== play.taken) { play.taken = taken; play.since = t; B.ai[0] = false; for (const sq of B.squads) if (sq.team === 0) B.halt(sq); }
      if (!B.ai[0] && (t - play.since > 150 || B.squads.every((sq) => sq.team !== 0 || sq.units.every((u) => u.hp >= u.maxHp)))) B.ai[0] = true;
    } continue; }
    // --- the bot as commander: at home while raiders are about; when it has enough soldiers for the next camp
    // on its list it draws them all up short of it, goes in together, and comes home again to mend and recruit
    const raiders = B.squads.filter((s) => s.team === 1 && s.raid && s.units.length);
    const mine = B.squads.filter((s) => s.team === 0 && s.units.length);
    const strength = B.alive(0), threat = raiders.filter((r) => Math.hypot(r.cx - home.x, r.cz - home.z) < 24 || (STATS[r.kind].engine && (opt.hunt || !raiders.some((o) => !STATS[o.kind].engine && Math.hypot(o.cx - r.cx, o.cz - r.cz) < 12)))); // (an engine left without an escort is ridden down wherever it stands)
    const standTo = () => {
      const posts = bot.posts || [[home.x, home.z + 4]];
      mine.forEach((s, i) => { const p = posts[i % posts.length], x = p[0] + ((i / posts.length) | 0) * 2.5 - 2, z = p[1] + ((i / posts.length) | 0) % 2; if (s.order === 'hold' && Math.hypot(s.cx - x, s.cz - z) > 4) B.move(s, x, z, Math.PI); });
    };
    if (phase === 'sack') continue;
    if (threat.length) {
      if (phase !== 'home') { phase = 'home'; B.ai[0] = false; say(t, `called home with ${strength}`); for (const s of mine) B.halt(s); }
      const walled = bot.hold ? w.walledIn(0) : null;
      for (const s of mine) {
        let near = null, nd = Infinity;
        if (bot.hold) {
          // Behind walls: the archers shoot from where they stand, the foot keep to their posts and go only for
          // whoever is through the wall or right under it, and the riders go out after the engines.
          const st = STATS[s.kind], at = (r) => Math.hypot(r.cx - s.cx, r.cz - s.cz);
          if (st.engine) continue;
          if (st.ranged) { if (s.order === 'attack' || s.order === 'charge') B.halt(s); continue; }
          const prey = threat.filter((r) => (st.mounted && STATS[r.kind].engine) || walled[Math.floor(r.cz) * 64 + Math.floor(r.cx)] || at(r) < 6);
          for (const r of prey) { const d = at(r) - (st.mounted && STATS[r.kind].engine ? 30 : 0); if (d < nd) { nd = d; near = r; } }
          if (near) { if (s.target !== near || (s.order !== 'attack' && s.order !== 'charge')) B.attack(s, near, true); }
          else if (s.order === 'attack' || s.order === 'charge') B.halt(s);
          continue;
        }
        for (const r of threat) { const d = Math.hypot(r.cx - s.cx, r.cz - s.cz); if (d < nd) { nd = d; near = r; } }
        if (near && s.target !== near) B.attack(s, near, !STATS[s.kind].ranged && nd < 7);
      }
    } else if (phase === 'home') {
      // (recruits who fell in while the others were away are brought into the squads of their kind)
      for (const a of mine) for (const b of mine) if (a !== b && a.kind === b.kind && a.units.length && b.units.length && a.units.length + b.units.length <= (STATS[a.kind].engine ? 2 : 12) && a.order === 'hold' && b.order === 'hold') B.link(a, b);
      standTo();
      const next = (bot.camps || B.camps.map((_, i) => [i, MUSTER])).find(([i]) => B.campLeft(B.camps[i]));
      const hale = mine.every((sq) => sq.units.every((u) => u.hp >= u.maxHp * 0.8));
      const mailed = mine.reduce((n, sq) => n + (IRON.includes(sq.kind) || sq.kind === 'knight' ? sq.units.length : 0), 0);
      const engines = mine.filter((sq) => STATS[sq.kind].engine).reduce((n, sq) => n + sq.units.length, 0);
      if (next && next[1] && strength >= (+opt.muster || next[1]) && mailed >= (next[2] || 0) && engines >= (bot.needs?.[next[0]] || 0) && (hale || t - since > 200)) {
        goal = B.camps[next[0]]; phase = 'rally'; since = t; marched = strength; play.breach = null;
        const d = Math.hypot(home.x - goal.x, home.z - goal.z), ux = (home.x - goal.x) / d, uz = (home.z - goal.z) / d;
        // (before a wall, they draw up out of reach of its towers)
        rally = B.openNear(goal.x + ux * (bot.siege ? goal.leash + 17 : goal.leash + 6), goal.z + uz * (bot.siege ? goal.leash + 17 : goal.leash + 6));
        mine.forEach((sq, i) => B.move(sq, rally.x + (i % 4 - 1.5) * 2.6 * uz - ((i / 4) | 0) * 2.4 * -ux, rally.z - (i % 4 - 1.5) * 2.6 * ux + ((i / 4) | 0) * 2.4 * uz, Math.atan2(-ux, -uz)));
        say(t, `marches on ${goal.name} with ${strength}: ${mine.map((sq) => `${sq.kind.slice(0, 4)}${sq.units.length}`).join(' ')}`);
      }
    } else if (phase === 'rally') {
      if (mine.filter((sq) => Math.hypot(sq.cx - rally.x, sq.cz - rally.z) < 7).length >= mine.length * 0.8 || t - since > (bot.siege ? 200 : 70)) { phase = bot.siege ? 'siege' : 'assault'; since = t; if (phase === 'assault') B.ai[0] = true; }
    } else if (phase === 'siege') {
      // A siege as a patient commander lays it: the catapults knock down the towers that cover the way in, then
      // they and the rams open the wall, the soldiers standing by to keep his men off the engines; and when
      // there is a way through (or no engine left to make one), in they all go.
      const eng = mine.filter((sq) => STATS[sq.kind].engine), foot = mine.filter((sq) => !STATS[sq.kind].engine);
      const towers = w.buildings.filter((b) => b.team === 1 && b.def.tower && b.def.ring && b.state === 'done' && Math.hypot(b.cx - goal.x, b.cz - goal.z) < 17);
      const nearest = (list, sq) => list.reduce((a, b) => (!a || Math.hypot(b.cx - sq.cx, b.cz - sq.cz) < Math.hypot(a.cx - sq.cx, a.cz - sq.cz) ? b : a), null);
      const way = foot.length ? B.inTheWay(foot[0], goal.x, goal.z) : null;
      if (way && !play.breach) play.breach = { x: way.cx, z: way.cz }; // (where they mean to go in: the towers that cover that spot come down first)
      const cover = towers; // (every tower that looks down on the place comes down before anybody goes in)
      for (const sq of eng) {
        if (sq.order === 'raze' && sq.prey && sq.prey.state !== 'gone') continue;
        if (STATS[sq.kind].ranged) { const b = nearest(cover, sq) || way; if (b) B.raze(sq, b); }
        else if (way && (!cover.length || t - since > 1500)) B.raze(sq, way);
      }
      for (const sq of foot) { const foe = B.nearestSquad(sq, 9); if (foe && sq.target !== foe && sq.order !== 'attack' && sq.order !== 'charge' && B.canReach(sq, foe.cx, foe.cz)) B.attack(sq, foe); }
      // (a way through, that is: not the long way round by the other ford)
      const far = foot.length ? Math.hypot(foot[0].cx - goal.x, foot[0].cz - goal.z) : 0;
      const path = foot.length ? w.findPath(Math.floor(foot[0].cx), Math.floor(foot[0].cz), Math.floor(goal.x), Math.floor(goal.z), true, B.margin) : null;
      const open = !!path && path.length < far * 2 + 8;
      if ((open && (!cover.length || t - since > 1500)) || !eng.length || t - since > 2400) { say(t, open ? `the way is open: in with ${strength}` : `storms it with ${strength}`); phase = 'assault'; B.ai[0] = true; }
    } else if (phase === 'assault') {
      // (the fighting itself is left to the game's own sense of a battle: who shoots, who charges, where the riders go)
      const left = B.campLeft(goal);
      if (!left || strength < marched * 0.3) {
        say(t, left ? `falls back with ${strength}` : `comes home with ${strength}`);
        phase = 'home'; since = t; B.ai[0] = false;
        for (const sq of mine) B.move(sq, home.x, home.z + 4, Math.PI);
      }
    }
    const keeps = w.buildings.filter((b) => b.team === 1 && b.def.keep);
    if (B.camps.length && B.camps.every((c) => !B.campLeft(c)) && keeps.length) {
      // every man of his is down, and the keep still stands: all of ours go at it (the game's own sense of that: Battle.thinkSack)
      if (phase !== 'sack') { phase = 'sack'; B.ai[0] = true; say(t, `goes at the keep with ${strength}`); }
      continue;
    }
    if (B.camps.length && B.camps.every((c) => !B.campLeft(c))) { say(t, 'every camp taken'); break; }
    if (w._def.nextRaid && w.nextRaid() == null && !B.alive(1) && !B.camps.length) { say(t, 'every raid beaten'); break; }
  }
  if (opt.dump && B) for (const s of B.squads) if (s.team === 1 && !s.home) say(t, `left: ${s.kind} ${s.units.length} ${s.order} at ${s.cx.toFixed(1)},${s.cz.toFixed(1)} anchor ${s.x.toFixed(1)},${s.z.toFixed(1)} prey ${s.prey ? `${s.prey.type}@${s.prey.ex},${s.prey.ez} ${s.prey.state}` : '-'} target ${s.target ? s.target.kind : '-'} walkable ${w.walkable(Math.floor(s.cx), Math.floor(s.cz))} units ${s.units.map((u) => `${u.x.toFixed(1)},${u.z.toFixed(1)},${u.anim}`).join(' ')}`);
  lostBuildings = w.scorch ? w.scorch.length : 0;
  const goods = level === 7 ? ` · lots handed over ${w.shipped || 0}/${w.rules.dues.length} · made ${['fish', 'bread', 'wine', 'sausage', 'gold'].map((r) => `${r} ${w.made[r] || 0}`).join(' ')} · meals ${w.meals}` : '';
  return { t, w, log, won, summary: `${w.lost ? 'LOST' : 'ok'} at ${(t / 60).toFixed(1)}m · mustered ${w.mustered} · ours ${B ? B.alive(0) : '-'} theirs ${B ? B.alive(1) : '-'} · waves ${B ? `${B.wavesBeaten()}/${B.waves.length}` : '-'} · buildings ${w.buildings.filter((b) => b.state === 'done').length} (burnt ${lostBuildings})${goods}` };
}

let wins = 0, left = 0, T = 0;
for (let g = 0; g < games; g++) {
  const r = play(100 + g), B = r.w.battle;
  const won = r.won || !r.w.lost && (!!B && (opt.fight ? !B.alive(1) : B.camps.every((c) => !B.campLeft(c)) && (!r.w._def.nextRaid || B.camps.length || r.w.nextRaid() == null)));
  if (won) { wins++; left += B ? B.alive(0) : 0; T += r.t; }
  if (!opt.quiet) { console.log(`game ${g}: ${r.summary}`); for (const l of r.log) console.log('    ' + l); }
}
console.log(`level ${level}: won ${wins}/${games}${wins ? ` · avg ${(T / wins / 60).toFixed(1)} min · avg ${(left / wins).toFixed(1)} of ours left` : ''}`);
