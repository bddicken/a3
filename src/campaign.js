// The game proper: the title menu, each level's goals, and the banner when they are met.
// (The village and battle demos are separate sandboxes and have none of this.)
import { BUILDINGS, RES_NAMES } from './world.js';
import { bIcon, rIcon, uIcon } from './ui.js';
import { STYLES } from './styles.js';

// A goal is one of: { build: type } a finished building, { road: n } tiles of road laid,
// { make: good, n } goods produced, { muster: n } soldiers turned out by the barracks,
// { rout: true } the enemy's camp beaten to the last man.
export const LEVELS = {
  1: {
    id: 1, n: 'I', name: 'The First Hearth', scenario: 'level1',
    brief: 'Raise a village that feeds itself.',
    cam: { tx: 33.5, tz: 36, yaw: 0.36, pitch: 0.59, dist: 30 },
    menuCam: { tx: 31, tz: 37, yaw: 0.7, pitch: 0.42, dist: 46 },
    goals: [
      { build: 'woodcutter' }, { build: 'sawmill' }, { build: 'quarry' }, { road: 8 },
      { build: 'farm' }, { build: 'mill' }, { build: 'bakery' }, { build: 'inn' },
      { make: 'bread', n: 12 },
    ],
  },
  2: {
    id: 2, n: 'II', name: "Raiders' Ford", scenario: 'level2',
    brief: 'Arm the village and drive the raiders from their camp across the river.',
    cam: { tx: 30.5, tz: 41.5, yaw: 0.3, pitch: 0.59, dist: 34 },
    menuCam: { tx: 31, tz: 41, yaw: 0.8, pitch: 0.5, dist: 40 }, // (close on the village: the rest of the vale is still in the fog of war)
    goals: [
      { build: 'pigfarm' }, { build: 'butcher' }, { build: 'tannery' }, { build: 'weaponshop' }, { build: 'armorshop' },
      { build: 'barracks' }, { muster: 12 }, { rout: true },
    ],
  },
};

const TICK = '<svg class="tick" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.6l3.3 3.3L13 4.6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CREST = `<svg class="crest" viewBox="0 0 32 36" aria-hidden="true">
  <path d="M3 3h26v15c0 8.500-6 13.500-13 16C9 31.500 3 26.500 3 18z" fill="#c2402c" stroke="#7a4f12" stroke-width="2.400" stroke-linejoin="round"/>
  <path d="M3 3h26v15c0 8.500-6 13.500-13 16C9 31.500 3 26.500 3 18z" fill="none" stroke="#f0c45a" stroke-width="1.200" stroke-linejoin="round"/>
  <path d="M16 7.500c.6 3.400 5 5 5 9.700a5 5 0 0 1-10 0c0-2 .9-3.200 1.900-4.300.2 1.500.8 2.300 1.600 2.700-.3-3.100.3-5.800 1.500-8.100z" fill="#f6cf5c"/>
  <path d="M16 14.500c.4 1.600 2.200 2.300 2.200 4.300a2.200 2.200 0 0 1-4.400 0c0-1.900 1.700-2.500 2.200-4.300z" fill="#fff3c4"/>
  <path d="M9.500 26h13" stroke="#f0c45a" stroke-width="1.800" stroke-linecap="round"/></svg>`;
// two sprays of leaves curving up round a star
const LAUREL = '<svg class="laurel" viewBox="0 0 64 46" aria-hidden="true"><g fill="#f0c45a" stroke="#8a5a12" stroke-width=".7">' +
  [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (252 - i * 27) * Math.PI / 180, x = 32 + Math.cos(a) * 20, y = 22 - Math.sin(a) * 19, r = 118 - (252 - i * 27);
    const leaf = (X, R) => `<ellipse cx="${X.toFixed(1)}" cy="${y.toFixed(1)}" rx="6.4" ry="2.7" transform="rotate(${R.toFixed(0)} ${X.toFixed(1)} ${y.toFixed(1)})"/>`;
    return leaf(x, r) + leaf(64 - x, -r);
  }).join('') + '<path d="M32 12.5l2.9 6 6.6.9-4.8 4.6 1.2 6.500L32 27.400l-5.900 3.100 1.200-6.500-4.800-4.600 6.600-.9z"/></g></svg>';

const $ = (id) => document.getElementById(id);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// `resumed`: the world was picked up from a save, and `saved` is what this kept with it (see `save` below).
// `link(L)` is the address of level L, `status(L)` what the player has of it: { saved, won }; `onWon()` notes a win.
export function initCampaign({ world, level, menu, audio, onBegin, onKeepPlaying, onNewGame, resumed = false, saved = null, link = (L) => `./?level=${L.id}`, status = () => ({}), onWon = null }) {
  const P = STYLES.summer.pal;
  const goalsEl = $('goals'), menuEl = $('menu'), winEl = $('victory');
  let open = menu, won = !!saved?.won, t0 = saved?.t0 ?? world.time, folded = false;

  // ---------------------------------------------------------------- menu ----
  menuEl.innerHTML = `
    <div class="hang">
    <div class="chains" aria-hidden="true"><i></i><i></i></div>
    <div class="sign wood">
      ${CREST}
      <h1>Axe <i>&amp;</i> Acre</h1>
      ${Object.values(LEVELS).map((L) => {
        const st = status(L), inner = `<small>${L.n}</small><span>${L.name}${st.won ? TICK : ''}</span>`;
        // the level standing behind the menu begins where it is; another one loads its own valley
        return L === level
          ? `<button class="begin btn-stone" id="begin" title="${L.brief}">${inner}<em>${resumed ? 'Continue' : 'Begin'}</em></button>`
          : `<a class="begin btn-stone" href="${link(L)}" title="${L.brief}">${inner}<em>${st.saved ? 'Continue' : 'Begin'}</em></a>`;
      }).join('')}
      ${resumed ? `<button class="again btn-stone" id="newgame" title="Start ${level.name} again from the beginning">New game <small>${level.n}</small></button>` : ''}
      <nav>
        <a class="btn-stone" href="./?demo=town" title="A finished village to look around">Village</a>
        <a class="btn-stone" href="./?demo=battle" title="Two armies on an open field">Battle</a>
        <a class="btn-stone" href="./assets.html" title="Every model in the game">Models</a>
      </nav>
    </div>
    </div>`;
  menuEl.hidden = !menu;
  $('begin').onclick = () => {
    open = false;
    menuEl.classList.add('away');
    setTimeout(() => { menuEl.hidden = true; }, 500);
    if (!resumed) t0 = world.time;
    audio.play('click');
    onBegin();
  };
  // starting over throws the saved village away, so it asks once
  const again = $('newgame');
  if (again) {
    let sure = false, t = 0;
    again.onclick = () => {
      audio.play('click');
      if (sure) return onNewGame?.();
      sure = true;
      again.textContent = 'Lose this village?';
      again.classList.add('sure');
      clearTimeout(t);
      t = setTimeout(() => { sure = false; again.innerHTML = `New game <small>${level.n}</small>`; again.classList.remove('sure'); }, 3500);
    };
  }

  // --------------------------------------------------------------- goals ----
  const state = (g) => {
    if (g.build) {
      const done = world.buildings.some((b) => b.type === g.build && b.state === 'done');
      return { done, busy: !done && world.buildings.some((b) => b.type === g.build) };
    }
    if (g.rout) {
      const B = world.battle, all = B?.foes0 || 0, left = B ? B.alive(1) : 0;
      return { done: all > 0 && !left, busy: left < all, count: `${all - left}/${all}` };
    }
    const have = g.road ? world.roadsBuilt() - world.roads0 : g.muster ? world.mustered || 0 : world.made[g.make] || 0, need = g.road || g.muster || g.n;
    return { done: have >= need, busy: have > 0, count: `${Math.min(have, need)}/${need}` };
  };
  const label = (g) => g.build ? BUILDINGS[g.build].short || BUILDINGS[g.build].name : g.road ? 'Roads' : g.muster ? 'Soldiers' : g.rout ? 'Raiders beaten' : RES_NAMES[g.make];
  const icon = (g) => g.build ? bIcon(g.build, P) : g.road ? bIcon('road', P) : g.muster ? uIcon('axeman', P, 0) : g.rout ? uIcon('militia', P, 1) : rIcon(g.make, P);

  goalsEl.innerHTML = `<div class="wood">
    <button class="head" title="${level.brief}"><small>${level.n}</small><b>${level.name}</b><span class="tally"></span></button>
    <ol>${level.goals.map((g, i) => `<li data-i="${i}"><span class="pic">${icon(g)}</span><span class="nm">${label(g)}</span><span class="st"></span></li>`).join('')}</ol></div>`;
  $('hud').append(goalsEl); // with the rest of the HUD, so it hides and shows with it
  goalsEl.hidden = false;
  goalsEl.querySelector('.head').onclick = () => { folded = !folded; goalsEl.classList.toggle('folded', folded); audio.play('click'); };
  const rows = [...goalsEl.querySelectorAll('li')], tally = goalsEl.querySelector('.tally');
  const was = level.goals.map((_, i) => !!saved?.was?.[i]);

  // ------------------------------------------------------------- victory ----
  const nextLevel = LEVELS[level.id + 1];
  if (won) onWon?.(); // a level won before this was kept track of
  function win() {
    won = true;
    onWon?.();
    winEl.innerHTML = `
      <div class="hang"><div class="sign wood">
        ${LAUREL}
        <h1>Victory</h1>
        <p><b>${level.name}</b><span>${clock(world.time - t0)}</span></p>
        ${nextLevel ? `<a class="begin btn-stone" href="${link(nextLevel)}" title="${nextLevel.brief}"><small>${nextLevel.n}</small><span>${nextLevel.name}</span><em>Next</em></a>` : ''}
        <nav><button class="btn-stone" id="keep">Keep playing</button><a class="btn-stone" href="./">Menu</a></nav>
      </div></div>`;
    winEl.hidden = false;
    audio.play('fanfare');
    for (let i = 0; i < 4; i++) audio.say('cheer', undefined, undefined, { delay: 0.5 + i * 0.16 });
    $('keep').onclick = () => { winEl.hidden = true; audio.play('click'); onKeepPlaying?.(); };
  }

  function update() {
    // the goals sit under the stores bar, however many lines that has wrapped to
    const top = $('topbar')?.getBoundingClientRect();
    if (top) goalsEl.style.top = `${Math.round(top.bottom + 8)}px`;
    let next = -1, n = 0;
    level.goals.forEach((g, i) => {
      const s0 = state(g), s = was[i] ? { ...s0, done: true, busy: false } : s0, row = rows[i]; // a goal once met stays met, even if the building is pulled down later
      if (s.done) n++;
      else if (next < 0 && !(g.build && s.busy)) next = i; // one already going up needs no more attention
      row.className = s.done ? 'done' : s.busy ? 'busy' : '';
      row.lastChild.innerHTML = s.done ? TICK : s.count || '';
      if (s.done && !was[i]) { was[i] = true; if (!open && world.time - t0 > 1) { row.classList.add('pop'); audio.play('bell'); } }
    });
    rows.forEach((r, i) => r.classList.toggle('next', i === next));
    tally.textContent = `${n}/${rows.length}`;
    // point out, in the build menu, the thing to build next
    const g = level.goals[next], want = !g || open ? null : g.build || (g.road ? 'road' : null);
    goalsEl.dataset.next = g ? Object.keys(g)[0] : '';
    const gi = g?.build ? (world.buildGroups || []).findIndex(([, list]) => list.includes(g.build)) : -1;
    for (const b of document.querySelectorAll('#buildbar .items button')) b.classList.toggle('hint', b.dataset.tool === want);
    document.querySelectorAll('#buildbar .tabs button').forEach((b, i) => b.classList.toggle('hint', i === gi && !b.classList.contains('on')));
    if (n === rows.length && !won && !open) win();
  }

  // what a save keeps of this: the goals met, whether the level is won, and when it was begun
  return { update, get menu() { return open; }, get save() { return { was: [...was], won, t0 }; }, level };
}
