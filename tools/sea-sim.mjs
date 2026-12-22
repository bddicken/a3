// Plays the sea levels (XV and XVI) without the renderer, with a bot for the player: a shipyard, a cog on the iron
// run, warships to see her safe, soldiers kept at home while there are raiders about, and then a landing. It says when
// each thing happened and how it ended, so that raids, garrisons and the ships themselves can be set against it.
// (tools/level-sim.mjs does the same for the levels on land.)
// Usage: node tools/sea-sim.mjs <level> [games=3] [key=value ...]
//   minutes=N  give up after this long     men=N  soldiers to have before a landing     guns=N  warships to have before hunting
//   idle=1     build and order nothing     opts=JSON  passed to the level's set-up      quiet=1 only the tally
//   seed=N     of the first game       town=1     how the village stood at the end    left=1  what the enemy had left, and who was at it
//        news=1     the level's news too        trace=1    strengths every two minutes       battery=0  none are built
import { World, BUILDINGS } from '../src/world.js';
import { STATS } from '../src/battle.js';
import { HULLS, crew, embark, haul, inGunshot, landAt, placesLeft } from '../src/ships.js';
import { mulberry32 } from '../src/noise.js';
import { LEVELS, goalState } from '../src/level-list.js';

const args = process.argv.slice(2), level = +args[0] || 15, games = +(args[1] || 3);
const opt = Object.fromEntries(args.slice(2).map((a) => a.split('=')));
const FOOT = ['catapult', 'swordsman', 'pikeman', 'crossbowman', 'axeman', 'spearman', 'bowman', 'militia'];
// What the bot builds ([seconds, building, near x, near z]), the ships it keeps up (more once the enemy's are beaten),
// the warships and the soldiers it wants before it goes anywhere, and what it does there, in order. `hunt`: go after the
// ships of a camp. `land`: where to put the soldiers ashore (they go on from there by land until the next `land`).
// `camp`, `raze`: whom to beat and what to pull down. `guns`: what the ships see to. `siege`: what the catapults see to,
// while the soldiers stand by them (`stand`).
const BOTS = {
  15: {
    build: [[4, 'shipyard', 30, 41], [90, 'coalmine', 10, 52], [120, 'woodcutter', 8, 41], [200, 'pigfarm'], [240, 'weaponsmith'], [270, 'armorsmith'], [420, 'battery', 29, 37], [560, 'tannery'], [600, 'armorshop'], [640, 'weaponshop'], [760, 'battery', 30, 47]],
    ships: { cog: 1, cutter: 3 }, later: { cog: 2, cutter: 3 }, guns: 3, men: 20, more: 12, post: [18, 48], back: [11, 47],
    plan: [{ hunt: 0 }, { name: 'Corsair Cove', land: [48.5, 27.5], camp: 1 }],
  },
  16: {
    build: [[40, 'coalmine', 15, 29], [90, 'ironmine', 13, 25], [150, 'woodcutter', 7, 19], [240, 'smelter'], [300, 'siegeshop'], [360, 'armorsmith'], [420, 'battery', 17, 44], [480, 'weaponsmith']], engines: { catapult: 2 }, carriers: 34,
    ships: { cutter: 2, galleon: 1, cog: 2 }, later: { galleon: 2, cutter: 3 }, guns: 4, men: 28, more: 12, post: [15, 46], back: [6, 42],
    plan: [{ hunt: 0 }, { name: 'the south battery', land: [52.5, 51], camp: 1, raze: [[44, 39]], guns: [[44, 39]] },
      { name: 'the castle', stand: [52, 34], siege: [[50, 20], [55, 27], [55, 16], [55, 22], [51, 25], [58, 20]], raze: [[50, 20], [51, 25], [58, 20]], guns: [[50, 20], [55, 27], [55, 16], [51, 25]] },
      { name: 'the north battery', raze: [[46, 10]], guns: [[46, 10]] }],
  },
};
const far = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

function place(w, type, x = w.centre.x, z = w.centre.z) {
  const d = BUILDINGS[type];
  let best = null, bd = Infinity;
  for (let tz = 2; tz < 62; tz++)
    for (let tx = 2; tx < 62; tx++) {
      const dist = far(tx, tz, x, z);
      if (dist >= bd || !w.canPlace(type, tx, tz)) continue;
      let clear = true;
      for (let dz = -1; dz <= d.h + 1 && clear; dz++)
        for (let dx = -1; dx <= d.w && clear; dx++) if (w.bld[w.idx(tx + dx, tz + dz)] || w.road[w.idx(tx + dx, tz + dz)]) clear = false;
      if (clear && w.findPath(w.store.ex, w.store.ez, tx + (d.w >> 1), tz + d.h)) { bd = dist; best = [tx, tz]; }
    }
  const b = best && w.addBuilding(type, best[0], best[1]);
  const way = (b && w.findPath(b.ex, b.ez, w.store.ex, w.store.ez)) || [];
  if (way.length <= 9) for (const t of way) w.planRoad(Math.floor(t.x), Math.floor(t.z));
  return b;
}

function play(seed) {
  const bot = BOTS[level], w = new World(11, { scenario: `level${level}`, battle: { rng: mulberry32(seed) }, fog: false, ...JSON.parse(opt.opts || '{}') });
  const B = w.battle, log = [], minutes = +opt.minutes || 60, say = (t, text) => log.push(`${(t / 60).toFixed(1)}m ${text}`);
  const goals = LEVELS[level].goals, met = goals.map(() => false), home = { x: w.store.cx, z: w.store.cz }, post = bot.post;
  let step = 0, t = 0, won = false, phase = 'home', since = 0, stage = 0, sent = 0, held = false, camps = B.camps.map(() => false);
  for (; t < minutes * 60; t += 0.05) {
    w.update(0.05); w.events.length = 0; B.fx.length = 0;
    for (const n of w.notes.splice(0)) if (opt.news || /sunk|gone down|slip/.test(n.text)) say(t, n.text);
    if (w.lost) { say(t, `LOST (${w.lost})`); break; }
    if (Math.round(t * 20) % 20) continue;
    goals.forEach((g, i) => { if (!met[i] && goalState(w, g).done) { met[i] = true; say(t, `goal: ${Object.entries(g).map(([k, v]) => `${k} ${v}`).join(' ')}`); } });
    if (met.every(Boolean)) { say(t, 'every goal met'); won = true; break; }
    B.camps.forEach((c, i) => { if (!camps[i] && c.n0 && !B.campLeft(c)) { camps[i] = true; say(t, `${c.name} beaten`); } });
    const mine = B.squads.filter((s) => s.team === 0 && s.units.length), foes = B.squads.filter((s) => s.team === 1 && s.units.length);
    const men = mine.filter((s) => !STATS[s.kind].naval), cogs = mine.filter((s) => s.kind === 'cog'), guns = mine.filter((s) => HULLS[s.kind]?.guns);
    const count = (list) => list.reduce((n, s) => n + s.units.length, 0), aboard = cogs.reduce((n, s) => n + crew(s.units[0]), 0), strength = count(men) + aboard;
    // (what the next thing on the plan is: whatever has been seen to already is passed over)
    const at = ([x, z]) => w.buildings.find((b) => b.team && b.x === x && b.z === z), todo = (p) => (p.hunt != null && B.campLeft(B.camps[p.hunt])) || (p.camp != null && B.campLeft(B.camps[p.camp])) || (p.raze || []).some(at);
    while (stage < bot.plan.length && !todo(bot.plan[stage])) { if (bot.plan[stage].name) say(t, `${bot.plan[stage].name} is taken · ${strength} men`); stage++; }
    const P = bot.plan[stage] || {}, beach = bot.plan.slice(0, stage + 1).findLast((p) => p.land)?.land;
    const here = men.filter((s) => far(s.cx, s.cz, home.x, home.z) < 24), party = men.filter((s) => !here.includes(s)), ashore = count(party);
    if (opt.trace && Math.round(t) % 120 === 0) say(t, `· ${phase} ${P.name || 'the hunt'} · men ${strength} (${count(party)} away) cogs ${cogs.length} guns ${guns.map((s) => `${s.kind}:${s.units[0].hp}`)} · foes ${foes.map((s) => `${s.kind}:${s.units.length}${s.raid ? 'r' : ''}`).join(' ')} · plank ${w.stock.plank} iron ${w.stock.iron} coal ${w.stock.coal} ore ${w.stock.ore} stone ${w.stock.stone} arms ${['axe', 'spear', 'bow', 'shield', 'jerkin', 'sword', 'pike', 'crossbow', 'ironshield', 'mail'].map((r) => w.stock[r])} landed ${JSON.stringify(w.landed || {})} · burnt ${w.scorch?.length || 0}`);
    if (opt.idle) continue;
    // --- the village
    while (step < bot.build.length && bot.build[step][0] <= t) { const [, type, x, z] = bot.build[step++]; if (type === 'battery' && opt.battery === '0') continue; if (!place(w, type, x, z)) say(t, `no room for ${type}`); }
    const bar = w.buildings.find((b) => b.type === 'barracks' && b.state === 'done');
    const school = w.buildings.find((b) => b.type === 'school' && b.state === 'done');
    if (school && Math.round(t) % 12 === 0 && w.units.filter((u) => u.kind === 'carrier' && !u.isle).length < (bot.carriers || 20)) w.train(school, 'carrier');
    const shop = w.buildings.find((b) => b.type === 'siegeshop' && b.state === 'done');
    if (shop && !shop.making) for (const [k, n] of Object.entries(bot.engines || {})) if (mine.filter((s) => s.kind === k).reduce((m, s) => m + s.units.length, 0) + cogs.reduce((m, s) => m + (s.units[0].aboard || []).filter((g) => g.kind === k).length, 0) < n && w.buildEngine(shop, k)) break;
    if (bar) for (const k of FOOT.slice(1)) while (w.canRecruit(k) && (k !== 'militia' || w.stock.axe - w.stockRes.axe >= 3)) w.recruit(bar, k);
    const have = (k) => mine.filter((s) => s.kind === k).length;
    for (const yard of w.buildings.filter((b) => b.def.ships && !b.team && b.state === 'done')) {
      if (yard.making) continue;
      const next = Object.entries(bot.ships).find(([k, n]) => have(k) < n) || Object.entries(bot.later).find(([k, n]) => have(k) < n);
      if (next && w.buildShip(yard, next[0])) say(t, `lays down a ${next[0]}`);
    }
    if (!w.buildings.some((b) => b.def.ships && !b.team) && t > 20) place(w, 'shipyard', ...(bot.build.find((b) => b[1] === 'shipyard')?.slice(2) || [home.x, home.z]));
    const sails = foes.filter((s) => HULLS[s.kind]), quay = w.buildings.find((b) => b.def.quay && b.state === 'done'), yard = w.buildings.find((b) => b.def.ships && !b.team && b.state === 'done');
    const nearest = (list, s) => list.reduce((a, o) => (!a || far(o.cx, o.cz, s.cx, s.cz) < far(a.cx, a.cz, s.cx, s.cz) ? o : a), null);
    // --- the warships: after whoever comes near the harbour or the cogs, then after the enemy's own ships when there are
    // enough of ours, and then in support of the soldiers. Nobody lies under a shore battery's guns for longer than it takes.
    const under = (x, z, r = 13.5) => w.buildings.some((b) => b.team && b.def.battery && far(b.cx, b.cz, x, z) < r);
    const close = sails.filter((s) => (far(s.cx, s.cz, home.x, home.z) < 27 || cogs.some((c) => far(s.cx, s.cz, c.cx, c.cz) < 13)) && (guns.length > 2 || !under(s.cx, s.cz, 11)));
    const fleetUp = guns.length >= (+opt.guns || bot.guns) && guns.every((s) => s.units[0].hp > s.units[0].maxHp * 0.7);
    if (P.hunt != null && fleetUp && !held) { held = true; say(t, `hunts with ${guns.map((s) => s.kind)}`); }
    if (P.hunt == null || !guns.length) held = false;
    const front = ashore ? { x: party.reduce((n, s) => n + s.cx * s.units.length, 0) / ashore, z: party.reduce((n, s) => n + s.cz * s.units.length, 0) / ashore } : beach && phase === 'sail' ? { x: beach[0], z: beach[1] } : null;
    for (const s of guns) {
      if (s.order === 'launch') continue;
      const u = s.units[0], lie = yard?.pier.berth, off = lie ? far(s.cx, s.cz, lie.x, lie.z) : 0;
      if (u.hp < u.maxHp * 0.4) s.hurt = true; else if (u.hp > u.maxHp * 0.85) s.hurt = false;
      if (s.hurt && yard) { if (s.order !== 'move' && off > 7) B.roost(s); else if (s.order !== 'move' && s.order !== 'hold') B.halt(s); continue; } // (home to be put right, and not out again before she is)
      const prey = close.length ? nearest(close, s) : held ? nearest(sails, s) : null;
      if (prey) { if (s.target !== prey) B.attack(s, prey); continue; }
      if (s.order === 'attack' && (!s.target?.units.length || under(s.cx, s.cz, 12))) B.halt(s);
      const mark = (P.guns || []).map(at).find((b) => b && (s.kind === 'galleon' || !b.def.battery)), fit = u.hp > u.maxHp * (s.prey ? 0.35 : 0.75);
      if (mark && fit && inGunshot(B, s, mark)) { if (s.prey !== mark) B.raze(s, mark); }
      else if (mark && !fit && s.order === 'raze' && yard) B.roost(s);
      else if (front) {
        const f = nearest(foes.filter((o) => !HULLS[o.kind] && far(o.cx, o.cz, front.x, front.z) < 10), s);
        if (under(s.cx, s.cz, 12.6)) { if (s.order !== 'move') B.move(s, 33, 44); }
        else if (f && far(f.cx, f.cz, s.cx, s.cz) < 14 && !under(f.cx, f.cz, 14)) { if (s.target !== f) B.attack(s, f); }
        else if (s.order === 'hold' && far(s.cx, s.cz, front.x, front.z) > 14 && !under(front.x - 6, front.z, 13)) B.move(s, front.x - 6, front.z);
      } else if (s.order === 'hold' && lie && (off > 9 || (u.hp < u.maxHp && off > 7))) B.roost(s);
    }
    // --- the soldiers at home: after raiders, and otherwise together by the harbour
    // (out of the way of a ship's guns while there is nothing of ours afloat to see her off)
    const raiders = foes.filter((s) => s.raid && !HULLS[s.kind]), shot = (s) => guns.length < 2 && sails.some((o) => HULLS[o.kind].guns && far(o.cx, o.cz, s.cx, s.cz) < 13);
    if (raiders.length) for (const s of here) { if (s.order === 'board') continue; const near = nearest(raiders, s); if (s.target !== near) B.attack(s, near, !STATS[s.kind].ranged && far(near.cx, near.cz, s.cx, s.cz) < 7); }
    else if (phase !== 'board') {
      for (const a of here) for (const b of here) if (a !== b && a.kind === b.kind && a.units.length && b.units.length && a.units.length + b.units.length <= 12) B.link(a, b);
      here.forEach((s, i) => {
        if (s.order !== 'hold') return;
        const [x, z] = shot(s) ? [bot.back[0], bot.back[1] + i] : [post[0] + (i % 4) * 2.4 - 3.6, post[1] + (((i / 4) | 0) % 3) * 2];
        if (far(s.cx, s.cz, x, z) > 6) B.move(s, x, z);
      });
    }
    // --- the cogs: to and fro for goods while the way is clear or there are guns to go with them; and over with the
    // soldiers when there are enough of them, and again with whoever has been trained since
    const danger = sails.some((o) => HULLS[o.kind].guns && cogs.some((c) => far(o.cx, o.cz, c.cx, c.cz) < 15)) && guns.length < 2, afloat = cogs.filter((s) => s.order !== 'launch');
    if (opt.why && phase === 'home' && beach && Math.round(t) % 120 === 0) say(t, `  stays: cogs ${afloat.map((c) => `${c.order}${crew(c.units[0])}`)} here ${count(here)} raiders ${raiders.length} due ${w.nextRaid()?.toFixed(0)} hurt ${here.filter((s) => s.units.some((u) => u.hp < u.maxHp * 0.7)).map((s) => `${s.kind} ${s.order} ${s.units.map((u) => u.hp)} at ${s.cx.toFixed(0)},${s.cz.toFixed(0)}`)}`);
    if (phase === 'home') {
      const due = w.nextRaid(), room = afloat.reduce((n, s) => n + placesLeft(s.units[0]), 0), want = ashore ? bot.more : +opt.men || bot.men;
      if (beach && P.name && afloat.length >= (ashore ? 1 : bot.later.cog || 1) && count(here) >= want && !raiders.length && (ashore || due == null || due > 45) && here.every((s) => s.units.every((u) => u.hp > u.maxHp * 0.5))) {
        phase = 'board'; since = t;
        for (const c of afloat) B.halt(c);
        let k = 0; sent = 0;
        for (const s of [...here].sort((a, b) => FOOT.indexOf(a.kind) - FOOT.indexOf(b.kind))) { if (sent >= room) break; const c = afloat[k % afloat.length]; if (embark(B, [s], c.units[0])) { k++; sent += s.units.length; } }
        sent = Math.min(sent, room);
        say(t, `boards ${sent}: ${here.map((s) => `${s.kind}${s.units.length}`).join(' ')}`);
      } else for (const s of afloat) {
        if (crew(s.units[0])) { if (s.order === 'hold') landAt(B, s, post[0], post[1]); }
        else if (danger && s.order === 'haul' && s.leg === 'out') B.roost(s);
        else if (!danger && s.order === 'hold' && quay && s === afloat[0]) haul(B, s, quay);
      }
    } else if (phase === 'board' && (afloat.every((s) => s.order === 'hold') || t - since > 70)) {
      const laden = afloat.filter((s) => crew(s.units[0]));
      phase = laden.length ? 'sail' : 'home'; since = t;
      laden.forEach((s, i) => landAt(B, s, beach[0] + (i ? 2.5 : -1), beach[1]));
      if (laden.length) say(t, `sails with ${laden.map((s) => crew(s.units[0]))} aboard`);
    } else if (phase === 'sail') {
      const laden = afloat.filter((s) => crew(s.units[0]));
      if (!laden.length) { phase = 'home'; for (const s of afloat) if (yard) B.roost(s); say(t, `${count(party)} ashore`); }
      else for (const s of laden) if (s.order === 'hold') landAt(B, s, beach[0], beach[1]);
    }
    // --- the soldiers over there: on to whatever is next while they are strong enough, and back to the beach when not
    if (party.length) {
      const strong = ashore >= (P.men || 14) && phase !== 'sail', prey = (P.raze || []).map(at).find(Boolean), mark = (P.siege || []).map(at).find(Boolean), to = P.stand || (strong ? null : beach);
      for (const s of party) {
        if (s.order === 'board') continue;
        if (STATS[s.kind].engine) { if (mark && strong) { if (s.prey !== mark) B.raze(s, mark); } else if (s.order === 'hold' && to && far(s.cx, s.cz, to[0], to[1]) > 5) B.move(s, to[0], to[1]); continue; }
        const near = B.nearestSquad(s, strong && P.camp != null ? 26 : 9), can = near && !HULLS[near.kind] && B.canReach(s, near.cx, near.cz);
        if (can && (strong || far(near.cx, near.cz, s.cx, s.cz) < 7)) { if (s.target !== near) B.attack(s, near, !STATS[s.kind].ranged && far(near.cx, near.cz, s.cx, s.cz) < 9); }
        else if (strong && prey && !mark) { if (s.prey !== prey && (s.order === 'hold' || s.order === 'raze')) B.raze(s, prey); }
        else if (to && s.order === 'hold' && far(s.cx, s.cz, to[0], to[1]) > (P.stand ? 5 : 9)) B.move(s, to[0], to[1]);
      }
    }
  }
  const sunk = w.sunk || [0, 0];
  return { t, w, log, won, summary: `${won ? 'won' : w.lost ? 'LOST' : 'unfinished'} at ${(t / 60).toFixed(1)}m · ours ${B.alive(0)} theirs ${B.alive(1)} · ships lost ${sunk[0]}, sunk ${sunk[1]} · waves ${B.wavesBeaten()}/${B.waves.length} · burnt ${w.scorch?.length || 0} · landed ${JSON.stringify(w.landed || {})}` };
}

let wins = 0, T = 0;
for (let g = 0; g < games; g++) {
  const r = play((+opt.seed || 100) + g);
  if (opt.town) console.log(r.w.buildings.filter((b) => !b.team && !b.isle).map((b) => `${b.type}@${b.x},${b.z} ${b.state} ${b.staffed ? 'staffed' : ''} ${b.making || ''} in ${JSON.stringify(b.inp)} out ${JSON.stringify(b.out)}`).join('\n'), '\n', JSON.stringify(r.w.units.filter((u) => !u.squad).reduce((o, u) => { const k = `${u.kind}${u.isle ? '*' : ''} ${u.state}`; o[k] = (o[k] || 0) + 1; return o; }, {})), JSON.stringify(r.w.stock));
  if (opt.left) console.log(`${r.w.buildings.filter((b) => b.team).map((b) => `${b.type}@${b.x},${b.z} ${Math.round(b.hp ?? r.w.maxHp(b))}`).join(' · ')}\n${r.w.battle.squads.filter((s) => !s.team && s.units.length).map((s) => `${s.kind}${s.units.length} ${s.order}${s.prey ? ' ' + s.prey.type : ''} at ${s.cx.toFixed(1)},${s.cz.toFixed(1)}${s.dest ? ` for ${s.dest.x.toFixed(1)},${s.dest.z.toFixed(1)}` : ''} ${s.units.map((u) => u.hp)}`).join('\n')}`);
  if (r.won) { wins++; T += r.t; }
  if (!opt.quiet) { console.log(`game ${g}: ${r.summary}`); for (const l of r.log) console.log('    ' + l); } else console.log(`game ${g}: ${r.summary}`);
}
console.log(`level ${level}: won ${wins}/${games}${wins ? ` · avg ${(T / wins / 60).toFixed(1)} min` : ''}`);
