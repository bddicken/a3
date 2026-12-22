// The game proper: the title menu, each level's goals, and the banner when they are met.
// (The village and battle demos are separate sandboxes and have none of this.)
import { BUILDINGS, RES_NAMES } from './world.js';
import { bIcon, rIcon, uIcon } from './ui.js';
import { STYLE } from './styles.js';
import { HULLS } from './hulls.js';
import { dressSign, ROPE_SCALE } from './ui-relief.js';
import { loadingNow } from './loading.js';
import { LEVELS, goalState } from './level-list.js';

export { LEVELS };

const TICK = '<svg class="tick" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.6l3.3 3.3L13 4.6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// two sprays of leaves curving up round a star
const LAUREL = '<svg class="laurel" viewBox="0 0 64 46" aria-hidden="true"><g fill="#f0c45a" stroke="#8a5a12" stroke-width=".7">' +
  [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (252 - i * 27) * Math.PI / 180, x = 32 + Math.cos(a) * 20, y = 22 - Math.sin(a) * 19, r = 118 - (252 - i * 27);
    const leaf = (X, R) => `<ellipse cx="${X.toFixed(1)}" cy="${y.toFixed(1)}" rx="6.4" ry="2.7" transform="rotate(${R.toFixed(0)} ${X.toFixed(1)} ${y.toFixed(1)})"/>`;
    return leaf(x, r) + leaf(64 - x, -r);
  }).join('') + '<path d="M32 12.5l2.9 6 6.6.9-4.8 4.6 1.2 6.500L32 27.400l-5.900 3.100 1.200-6.500-4.800-4.600 6.600-.9z"/></g></svg>';

const ROPE_AT = 52 * ROPE_SCALE; // how far in from each end of the menu board its ropes hang (campaign.css places them to match)

const SKULL = '<svg class="laurel" viewBox="0 0 64 46" aria-hidden="true"><g fill="none" stroke="#c9b48c" stroke-width="3" stroke-linecap="round"><path d="M14 8l36 30M50 8L14 38"/></g><g fill="#8a5a12" stroke="#f0c45a" stroke-width="1.4"><path d="M32 6l9 5v12c0 8-4 13-9 17-5-4-9-9-9-17V11z"/></g></svg>';
const LOST = { store: 'The storehouse has burnt to the ground', army: 'Your last soldier has fallen', time: 'Time has run out', keep: 'The keep has fallen' };

const $ = (id) => document.getElementById(id);
const medal = (L) => `<small class="n${L.n.length}"><i>${L.n}</i></small>`; // the level's numeral
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// `resumed`: the world was picked up from a save, and `saved` is what this kept with it (see `save` below).
// `link(L)` is the address of level L, `status(L)` what the player has of it: { saved, won }; `onWon()` notes a win.
// `onRetry()` starts the level afresh after a defeat; `onGoto(x, z)` turns the camera to a place a piece of news is about.
export function initCampaign({ world, level, menu, audio, onBegin, onKeepPlaying, onReset, onRetry, onGoto, resumed = false, saved = null, link = (L) => `./?level=${L.id}`, status = () => ({}), onWon = null }) {
  const P = STYLE.pal;
  const goalsEl = $('goals'), menuEl = $('menu'), winEl = $('victory');
  let open = menu, won = !!saved?.won, t0 = saved?.t0 ?? world.time, folded = false;

  // ---------------------------------------------------------------- menu ----
  let any = false; // is there anything to reset? (a game in progress, or a win)
  const stones = Object.values(LEVELS).map((L) => {
    // every level is open from the start; at the end of its stone is whether it has been beaten: a green seal with a tick, or an empty socket
    const st = status(L), inner = `${medal(L)}<span>${L.name}</span>`;
    const mark = st.won ? `<i class="mark won" title="Beaten">${TICK}</i>` : '<i class="mark" title="Not beaten yet"></i>';
    any ||= st.saved || st.won;
    // the level standing behind the menu begins where it is; another one loads its own valley
    return L === level
      ? `<button class="begin btn-stone" id="begin" title="${L.brief}">${inner}<em>${resumed ? 'Continue' : 'Begin'}</em>${mark}</button>`
      : `<a class="begin btn-stone" href="${link(L)}" title="${L.brief}">${inner}<em>${st.saved ? 'Continue' : 'Begin'}</em>${mark}</a>`;
  }).join('');
  menuEl.innerHTML = `
    <div class="hang">
    <div class="chains" aria-hidden="true"><i></i><i></i></div>
    <div class="sign wood">
      <h1 class="game-logo">
        <img class="crest" src="${import.meta.env.BASE_URL}emblem.svg" width="1248" height="312" alt="">
        <img class="wordmark" src="${import.meta.env.BASE_URL}wordmark.svg" width="964" height="164" alt="Axe &amp; Acre">
      </h1>
      <div class="pages">
      <div class="page front">
      <div class="levels">${stones}</div>
      <button class="again btn-stone" id="setup" title="Sound and graphics">Settings</button>
      <nav>
        <a class="btn-stone" href="./?demo=town" title="A finished village and its castle to look around and add to">Village</a>
        <a class="btn-stone" href="./?demo=battle" title="Two armies on an open field">Battle</a>
        <a class="btn-stone" href="./?demo=siege" title="An army before the walls of an enemy castle">Siege</a>
        <a class="btn-stone" href="./assets.html" title="Every model in the game">Models</a>
      </nav>
      </div>
      <div class="page setup" inert>
        <h2>Settings</h2>
        <div class="keys"><h3>Controls</h3>${$('help')?.innerHTML || ''}</div>
        <nav>
          ${any ? `<button class="btn-stone" id="reset" title="Forget every game and every win, and start again from the first level">Reset progress</button>` : ''}
          <button class="btn-stone" id="setback">Back</button>
        </nav>
      </div>
      </div>
    </div>
    </div>`;
  menuEl.hidden = !menu;
  // The sign has two faces, one behind the other: the levels, and the settings. The settings page borrows the sound
  // and graphics controls from the options panel (index.html: #settings; ui.js runs them) for as long as the menu is
  // up, and they go back there when the level begins.
  const [front, setup] = menuEl.querySelectorAll('.page');
  const controls = $('settings'), home = controls?.parentNode, homeNext = controls?.nextSibling;
  if (menu && controls) setup.querySelector('h2').after(controls);
  const page = (settings) => { front.inert = settings; setup.inert = !settings; audio.play('click'); };
  $('setup').onclick = () => page(true);
  $('setback').onclick = () => page(false);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && open && front.inert) page(false); });
  const signReady = dressSign(menuEl.querySelector('.sign'), { ropeAt: ROPE_AT, scale: ROPE_SCALE });
  // (a sandbox with goals is not one of the campaign's levels: there is no stone for it on the menu)
  ($('begin') || {}).onclick = () => {
    open = false;
    if (controls?.parentNode !== home) home.insertBefore(controls, homeNext);
    menuEl.classList.add('away');
    setTimeout(() => { menuEl.hidden = true; }, 500);
    if (!resumed) t0 = world.time;
    audio.play('click');
    onBegin();
  };
  // wiping the slate throws every saved village away, so it asks once
  const again = $('reset');
  if (again) {
    let sure = false, t = 0;
    again.onclick = () => {
      audio.play('click');
      if (sure) return onReset?.();
      sure = true;
      again.textContent = 'Lose everything?';
      again.classList.add('sure');
      clearTimeout(t);
      t = setTimeout(() => { sure = false; again.textContent = 'Reset progress'; again.classList.remove('sure'); }, 3500);
    };
  }

  // ---------------------------------------------------------------- news ----
  // Word of what has happened, hung under the top boards for a few seconds; a click on it turns the camera to the place.
  const notesEl = document.createElement('div');
  notesEl.id = 'notes';
  $('hud').append(notesEl);
  function note({ text, x, z, kind = 'news' }) {
    const el = document.createElement('button');
    el.className = `note wood ${kind}`;
    el.textContent = text;
    if (x != null) { el.title = 'Show me'; el.onclick = () => { onGoto?.(x, z); audio.play('click'); }; }
    else el.onclick = () => el.remove();
    notesEl.prepend(el);
    while (notesEl.children.length > 4) notesEl.lastChild.remove();
    setTimeout(() => { el.classList.add('gone'); setTimeout(() => el.remove(), 600); }, kind === 'brief' ? 14000 : kind === 'alarm' ? 11000 : 8000);
    if (kind === 'alarm') audio.play('horn'); else if (kind === 'bad') audio.play('error'); else if (kind !== 'brief') audio.play('bell');
  }

  // --------------------------------------------------------------- goals ----
  const B = world.battle;
  const state = (g) => goalState(world, g);
  const label = (g) => g.dragons ? 'Raise a dragon' : g.ships ? (g.of ? `${HULLS[g.of].name}${g.n > 1 ? 's' : ''} launched` : 'Ships launched') : g.landed ? `${RES_NAMES[g.landed]} by sea` : g.walled ? `${BUILDINGS[g.walled].short || BUILDINGS[g.walled].name} walled in` : g.fall ? g.name || `Their ${BUILDINGS[g.fall].name.toLowerCase()}` : g.engines ? 'Siege engines' :
    g.build ? BUILDINGS[g.build].short || BUILDINGS[g.build].name : g.road ? 'Roads' : g.muster ? g.name || 'Soldiers' : g.rout ? 'Raiders beaten' :
    g.camp != null ? B.camps[g.camp].name : g.waves ? 'Raids beaten off' : RES_NAMES[g.due != null ? world.rules.dues[g.due].res : g.make || g.stock];
  const icon = (g) => g.dragons ? uIcon('dragon', P, 0) : g.ships ? uIcon(g.of || 'cog', P, 0) : g.landed ? rIcon(g.landed, P) : g.walled ? bIcon('wall', P) : g.fall ? bIcon(g.fall, P) : g.engines ? bIcon('catapult', P) :
    g.build ? bIcon(g.build, P) : g.road ? bIcon('road', P) : g.muster ? uIcon(g.of ? g.of[0] : 'axeman', P, 0) : g.rout ? uIcon('militia', P, 1) :
    g.camp != null ? uIcon(B.camps[g.camp].kind || 'axeman', P, 1) : g.waves ? uIcon('axeman', P, 1) : rIcon(g.due != null ? world.rules.dues[g.due].res : g.make || g.stock, P);

  goalsEl.innerHTML = `<div class="wood">
    <button class="head" title="${level.brief}">${level.n ? medal(level) : ''}<b>${level.name}</b><span class="tally"></span></button>
    <ol>${level.goals.map((g, i) => `<li data-i="${i}"><span class="pic">${icon(g)}</span><span class="nm">${label(g)}</span><span class="st"></span></li>`).join('')}</ol>
    <p class="clock" hidden></p></div>`;
  $('hud').append(goalsEl); // with the rest of the HUD, so it hides and shows with it
  goalsEl.hidden = false;
  goalsEl.querySelector('.head').onclick = () => { folded = !folded; goalsEl.classList.toggle('folded', folded); audio.play('click'); };
  const rows = [...goalsEl.querySelectorAll('li')], tally = goalsEl.querySelector('.tally'), clockEl = goalsEl.querySelector('.clock');
  const was = level.goals.map((_, i) => !!saved?.was?.[i]);

  // ------------------------------------------------------------- victory ----
  const nextLevel = LEVELS[level.id + 1];
  if (won) onWon?.(); // a level won before this was kept track of
  // what the fighting cost, for the board: the enemy beaten, our own dead, what was burnt (nothing said of a level without any)
  function reckoning() {
    const burnt = world.scorch?.length || 0, parts = [];
    if (B?.losses[1]) parts.push(`<i>Enemy beaten <b>${B.losses[1]}</b></i>`);
    if (B?.losses[1] || B?.losses[0]) parts.push(`<i>Soldiers lost <b>${B.losses[0]}</b></i>`);
    if (burnt) parts.push(`<i>Buildings burnt <b>${burnt}</b></i>`);
    return parts.length ? `<p class="cost">${parts.join('')}</p>` : '';
  }
  function win() {
    won = true;
    onWon?.();
    winEl.innerHTML = `
      <div class="hang"><div class="sign wood">
        ${LAUREL}
        <h1>Victory</h1>
        <p><b>${level.name}</b><span>${clock(world.time - t0)}</span></p>
        ${reckoning()}
        ${nextLevel ? `<a class="begin btn-stone" href="${link(nextLevel)}" title="${nextLevel.brief}">${medal(nextLevel)}<span>${nextLevel.name}</span><em>Next</em></a>` : `<p class="end">${level.end || 'The last of them is beaten, and the land is yours to keep.'}</p>`}
        <nav><button class="btn-stone" id="keep">Keep playing</button><a class="btn-stone" href="./">Menu</a></nav>
      </div></div>`;
    winEl.hidden = false;
    dressSign(winEl.querySelector('.sign'), { seed: 19 });
    audio.play('fanfare');
    for (let i = 0; i < 4; i++) audio.say('cheer', undefined, undefined, { delay: 0.5 + i * 0.16 });
    $('keep').onclick = () => { winEl.hidden = true; audio.play('click'); onKeepPlaying?.(); };
  }

  // --------------------------------------------------------------- defeat ----
  let lost = false;
  function lose() {
    lost = true;
    winEl.innerHTML = `
      <div class="hang"><div class="sign wood lost">
        ${SKULL}
        <h1>Defeat</h1>
        <p><b>${world.lost === 'time' ? level.late || LOST.time : LOST[world.lost] || 'The level is lost'}</b></p>
        <nav><button class="btn-stone" id="retry">Try again</button><a class="btn-stone" href="./">Menu</a></nav>
      </div></div>`;
    winEl.hidden = false;
    winEl.classList.add('lost');
    dressSign(winEl.querySelector('.sign'), { seed: 23 });
    audio.play('drum');
    audio.say('no', undefined, undefined, { delay: 0.4, deep: true });
    $('retry').onclick = () => { audio.play('click'); onRetry?.(); };
  }

  // what the clock under the goals says: how long the level has left, or how long until the next raid
  function clockText() {
    if (won || lost) return '';
    const due = world.rules?.dues?.[world.shipped || 0];
    if (due) { const left = Math.max(0, due.by - world.clock); return `${RES_NAMES[due.res]} due in <b${left < 90 ? ' class="alarm"' : ''}>${clock(left)}</b>`; }
    if (level.deadline) return `${level.clockName || 'Time left'} <b>${clock(Math.max(0, level.deadline - world.clock))}</b>`;
    const t = world.nextRaid?.();
    if (t != null && B && (!B.alive(1) || level.goals.some((g) => g.dragons) && !B.waves.some((v) => B.waveLeft(v.id)))) return `Next raid in <b>${clock(t)}</b>`;
    if (t != null || (B && B.waves.length && B.alive(1))) return B.waves.some((v) => B.waveLeft(v.id)) ? '<b class="alarm">Raiders in the field</b>' : '';
    return '';
  }

  let briefed = resumed;
  function update() {
    // what this level is about, as it opens (whether from the menu or straight from the one before)
    if (!briefed && !open && !loadingNow()) { briefed = true; setTimeout(() => note({ text: level.brief, kind: 'brief' }), 900); }
    for (const m of world.notes.splice(0)) if (!open) note(m);
    if (world.lost && !lost && !won && !open) lose();
    const ct = clockText();
    if (clockEl.innerHTML !== ct) { clockEl.innerHTML = ct; clockEl.hidden = !ct; }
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
    if (n === rows.length && !won && !lost && !open) win();
  }

  // what a save keeps of this: the goals met, whether the level is won, and when it was begun
  // `ready` settles once the menu's sign has been dressed (see ui-relief.js): the loading screen waits for it
  return { update, note, get menu() { return open; }, get lost() { return lost; }, get save() { return { was: [...was], won, t0 }; }, level, ready: signReady };
}
