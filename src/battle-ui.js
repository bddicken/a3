// Commanding soldiers: pick squads, give orders, watch the tally. The battle sandbox is nothing but this; a level
// of the game with an enemy in it (`level: true`) has the same squads and orders alongside the village's own HUD,
// without the sandbox's tally, tools and end-of-battle board.
//
//   click a squad            choose it (shift-click adds to the choice)
//   with squads chosen, any click is an order:
//     click the ground       march there and face that way
//     click an enemy         attack that squad (shift: storm it at the run)
//   H halt · C storm · [ ] narrower / wider · X split · L link · F all · 1-9 squads · Esc stands them down
//
// Before the click, the pointer says what it would do (`hover`): the enemy squad it is over is lit red, the ground
// is marked where the squads would be sent, the pointer itself turns to a sword or a banner, and a tag beside it
// spells the order out.
import './battle.css';
import { STATS, TEAMS } from './battle.js';
import { uIcon } from './ui.js';

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const ICON = {
  halt: '<path d="M8 12V5.500a1.500 1.500 0 0 1 3 0V11m0-6.500a1.500 1.500 0 0 1 3 0V11m0-5a1.500 1.500 0 0 1 3 0v8c0 4-2 7-6 7-3 0-4-1-6-4l-2-3c-1-2 1-3 2-2l3 3"/>',
  storm: '<path d="M4 20 15 9"/><path d="M13 4l7 0 0 7-3-2-2-2z" fill="currentColor"/><path d="M3 9h5M2 13h4M5 5h4"/>',
  wider: '<path d="M3 12h18"/><path d="M7 8l-4 4 4 4M17 8l4 4-4 4"/>',
  narrower: '<path d="M3 12h6M15 12h6"/><path d="M6 8l4 4-4 4M18 8l-4 4 4 4"/>',
  split: '<path d="M12 21v-8"/><path d="M12 13 6 5M12 13l6-8"/><path d="M3 6l3-2 1 4M21 6l-3-2-1 4"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  attack: '<path d="M20 4 8.500 15.500"/><path d="M20 4h-5M20 4v5"/><path d="M6 12l6 6"/><path d="M8 16l-4 4"/>',
  move: '<path d="M6 21V3.500"/><path d="M6 4.500h12l-3 3.750 3 3.750H6z" fill="currentColor"/>',
  select: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.500" fill="currentColor"/>',
};
const plural = (n) => (n === 'Militia' ? n : /man$/.test(n) ? n.replace(/man$/, 'men') : n + 's');
const shield = (c) => `<svg class="shield" viewBox="0 0 20 23"><path d="M1 1h18v10c0 6-4 9-9 11C5 20 1 17 1 11z" fill="${c}" stroke="#2c1a0c" stroke-width="1.5"/><path d="M10 3v17M3 9h14" stroke="rgba(255,255,255,.55)" stroke-width="2"/></svg>`;

export function initBattleUI({ world, view, audio, setSpeed, level = false, onChoose = null }) {
  const B = world.battle, me = 0;
  document.body.classList.toggle('army', level);
  const sel = new Set();
  view.battleSel = sel;
  const hud = document.getElementById('hud');
  const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); Object.assign(e, attrs); e.innerHTML = html; return e; };

  // --- the tally of both armies
  const tally = el('div', { id: 'bt-tally', className: 'panel' }, `<div class="side blue">${shield(TEAMS[0].color)}<span></span></div><div class="bar"><i></i></div><div class="side red">${shield(TEAMS[1].color)}<span></span></div>`);
  if (!level) hud.appendChild(tally);
  const [nBlue, nRed] = tally.querySelectorAll('.side span'), bar = tally.querySelector('.bar i');
  const start = [B.alive(0), B.alive(1)];

  // --- your squads down the left
  const roster = el('div', { id: 'bt-roster', className: 'wood' });
  hud.appendChild(roster);
  const cards = new Map();
  function card(s, i) {
    const b = el('button', { className: 'bt-squad', title: STATS[s.kind].name }, `<span class="key">${i < 9 ? i + 1 : ''}</span>${uIcon(s.kind, null, me)}<span class="n"></span>`);
    b.addEventListener('click', (ev) => choose(s, ev.shiftKey));
    roster.appendChild(b);
    cards.set(s.id, { b, n: b.querySelector('.n'), s });
  }

  // --- orders for the chosen squads
  const orders = el('div', { id: 'bt-orders', className: 'panel' }, `<div class="who"></div><div class="btns"></div><button class="bt-done" title="Stand them down (Esc)" aria-label="Stand them down">×</button><div id="bt-hint"></div>`);
  hud.appendChild(orders);
  const who = orders.querySelector('.who'), btns = orders.querySelector('.btns'), hint = orders.querySelector('#bt-hint');
  orders.querySelector('.bt-done').addEventListener('click', () => { audio.play('click'); choose(null); });
  // the tag that goes about with the pointer while there is an order to give, saying what a click would do
  const tag = el('div', { id: 'bt-aim', hidden: true });
  document.body.appendChild(tag);
  const field = document.getElementById('game');
  const ORDERS = [
    ['halt', 'Halt', 'h', () => each((s) => B.halt(s))],
    ['storm', 'Storm the nearest enemy', 'c', () => each((s) => { const t = s.target && s.target.units.length ? s.target : B.nearestSquad(s); if (t && known(t)) B.attack(s, t, true); }, 'charge')],
    ['narrower', 'Narrower, deeper ranks', '[', () => each((s) => B.setCols(s, s.cols - 1))],
    ['wider', 'Wider, shallower ranks', ']', () => each((s) => B.setCols(s, s.cols + 1))],
    ['split', 'Split the squad in two', 'x', () => { for (const s of [...sel]) { const n = B.split(s); if (n) sel.add(n); } }],
    ['link', 'Link squads of the same kind', 'l', () => { const list = [...sel]; for (let i = 1; i < list.length; i++) if (B.link(list[0], list[i])) sel.delete(list[i]); }],
  ];
  const buttons = {};
  for (const [id, title, key, fn] of ORDERS) {
    const b = el('button', { className: 'bt-btn', title: `${title} (${key.toUpperCase()})` }, svg(ICON[id]) + `<kbd>${key.toUpperCase()}</kbd>`);
    b.addEventListener('click', () => { fn(); audio.play('click'); refresh(); });
    btns.appendChild(b);
    buttons[id] = b;
  }

  // --- sandbox tools, beside the dock buttons: the enemy's wait, auto-battle, a fresh battle, the other demo
  const tools = el('div', { id: 'bt-tools' });
  const dock = document.getElementById('dockbtns') || hud;
  const auto = el('button', { className: 'dockbtn', title: 'Let the computer command your army too' }, 'Auto-battle');
  auto.addEventListener('click', () => { B.ai[me] = !B.ai[me]; auto.classList.toggle('on', B.ai[me]); if (B.ai[me]) { B.aiDelay = 0; sel.clear(); } else for (const s of B.squads) if (s.team === me) B.halt(s); refresh(); });
  const again = el('button', { className: 'dockbtn', title: 'Draw both armies up again' }, 'New battle');
  again.addEventListener('click', () => location.reload());
  const back = el('a', { className: 'dockbtn', href: './?demo=town', title: 'The village demo' }, 'Village');
  back.style.textDecoration = 'none';
  tools.append(auto, again, back);
  if (!level) dock.appendChild(tools);
  const help = document.getElementById('help');
  if (help && level) help.insertAdjacentHTML('beforeend', '<div><kbd>Click</kbd> choose a squad</div><div><kbd>Then click</kbd> march / attack</div><div><kbd>F</kbd> all squads</div>');
  else if (help) help.innerHTML = [['Click', 'choose a squad'], ['Then click', 'march / attack'], ['Shift + click', 'storm'], ['Esc', 'stand down'], ['H', 'halt'], ['C', 'storm nearest'], ['[ ]', 'ranks'], ['X L', 'split / link'], ['F', 'whole army'], ['Drag', 'pan'], ['Right-drag', 'turn'], ['Space', 'pause']].map(([k, v]) => `<span><kbd>${k}</kbd></span><span>${v}</span>`).join('');

  let over = null;

  function each(fn, voice = 'yes') {
    let first = null;
    for (const s of sel) { s.stand = null; fn(s); first ||= s; } // (an order from the player: whatever ground the squad was keeping of its own accord is forgotten)
    if (first) audio.say(voice === 'charge' ? 'charge' : voice, first.cx, first.cz, { deep: true });
  }

  function choose(s, add) {
    if (!add) sel.clear();
    if (s) { if (add && sel.has(s)) sel.delete(s); else sel.add(s); audio.play('click'); audio.say('hup', s.cx, s.cz, { gain: 0.8, deep: true }); }
    if (s) onChoose?.(s);
    refresh();
  }

  // has any of that squad been seen? (always, where there is no fog of war)
  const known = (s) => !world.seen || s.units.some((u) => world.seenAt(Math.floor(u.x), Math.floor(u.z)));

  function unitNear(p, r = 0.9) {
    let best = null, bd = r;
    for (const u of B.live || []) {
      const d = Math.hypot(u.x - p.x, u.z - p.z) - (u.team === me ? 0.1 : 0);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }

  // Where the chosen squads would go if sent to p: each keeps its place relative to the others, and they turn
  // to face the way they go.
  function plan(p) {
    let cx = 0, cz = 0;
    for (const s of sel) { cx += s.cx; cz += s.cz; }
    cx /= sel.size; cz /= sel.size;
    return { cx, cz, dir: Math.hypot(p.x - cx, p.z - cz) > 1 ? Math.atan2(p.x - cx, p.z - cz) : undefined };
  }

  // What a click here would do, as things stand. `hit` is the soldier under the pointer, if the caller has worked
  // that out for itself (otherwise whoever stands nearest the point on the ground); `right`: the other button.
  //   { type: 'select', squad }   one of ours: it would be chosen
  //   { type: 'attack', squad }   an enemy, with squads chosen: they would go for it
  //   { type: 'move', x, z }      anywhere else, with squads chosen: they would march there
  function intent(p, hit, right = false) {
    if (B.over) return null;
    let u = hit !== undefined ? hit : p ? unitNear(p) : null;
    if (u && u.team !== me && !known(u.squad)) u = null; // an enemy still in the fog of war cannot be picked out
    if (u && u.team === me && !right) return { type: 'select', squad: u.squad };
    if (!sel.size || B.ai[me]) return null;
    if (u && u.team !== me) return { type: 'attack', squad: u.squad };
    return p ? { type: 'move', x: p.x, z: p.z } : null;
  }

  // With squads chosen any click is an order (shift: at the run); a click on one of ours chooses it instead.
  // True if the click meant something here.
  function click(p, right, ev, hit) {
    const it = intent(p, hit, right);
    if (!it) return false;
    if (it.type === 'select') choose(it.squad, ev.shiftKey);
    else order(p, it.type === 'attack' ? it.squad.units[0] : null, ev.shiftKey);
    return true;
  }

  // The pointer is at `at` ({ x, y } on the page, `shift` held or not), over the point p of the ground and the
  // soldier `hit`; or nowhere that matters (no arguments). The view lights what a click would touch (`battleHover`),
  // the pointer takes the shape of the order, and the tag beside it says it in words.
  let aimKey = '', tagW = 0, tagH = 0;
  function hover(p, hit, at) {
    let it = at ? intent(p, hit) : null;
    if (it && it.type === 'select' && sel.has(it.squad) && sel.size === 1) it = null; // (already the one chosen: nothing to say)
    if (it && it.type === 'move') { const goal = B.destFor(p.x, p.z); it.x = goal.x; it.z = goal.z; } // (where they would really end up: not in the river)
    view.battleHover = it;
    const type = it ? it.type : '', storm = !!at?.shift;
    const key = !it ? '' : type === 'move' ? 'move' : `${type}:${it.squad.id}:${it.squad.units.length}:${storm}:${sel.has(it.squad)}`;
    if (key !== aimKey) {
      aimKey = key;
      for (const t of ['attack', 'move', 'select']) field?.classList.toggle(`aim-${t}`, t === type);
      tag.hidden = !it;
      tag.className = type;
      if (it) {
        const s = it.squad, name = s ? `${s.units.length > 1 ? plural(STATS[s.kind].name) : STATS[s.kind].name} · ${s.units.length}` : '';
        const [head, sub] = type === 'attack' ? [storm ? 'Click to storm' : 'Click to attack', `${name}${storm ? '' : ' <i>· Shift: storm</i>'}`]
          : type === 'move' ? ['Click to march here', '']
          : [storm ? (sel.has(s) ? 'Click to leave out' : 'Click to add') : 'Click to choose', name];
        tag.innerHTML = `${svg(ICON[type])}<div><b>${head}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
        tagW = tag.offsetWidth; tagH = tag.offsetHeight;
      }
    }
    if (it) {
      // beside the pointer, below and to the right; on the other side of it near the window's edge
      const x = at.x + 22 + tagW > window.innerWidth - 6 ? at.x - 14 - tagW : at.x + 22, y = at.y + 26 + tagH > window.innerHeight - 6 ? at.y - 12 - tagH : at.y + 26;
      tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
    return type;
  }

  function order(p, u, storm) {
    if (!sel.size || B.ai[me]) return;
    if (u && u.team !== me) {
      each((s) => B.attack(s, u.squad, storm || !!STATS[s.kind].mounted), storm ? 'charge' : 'yes');
      view.battleMark = u.squad;
      view.orderMark?.(u.squad.cx, u.squad.cz, true);
    } else if (p) {
      const { cx, cz, dir } = plan(p);
      each((s) => B.move(s, p.x + (s.cx - cx), p.z + (s.cz - cz), dir));
      view.battleMark = null;
      const goal = B.destFor(p.x, p.z);
      view.orderMark?.(goal.x, goal.z);
    }
    refresh();
  }

  function key(k, ev) {
    const mine = B.squads.filter((s) => s.team === me);
    if (k === 'escape') { choose(null); return true; }
    if (level && !mine.length) return false; // no soldiers yet: the keys are not ours
    if (k === 'f') { sel.clear(); for (const s of mine) sel.add(s); if (mine.length) onChoose?.(mine[0]); refresh(); return true; }
    if (k === 'tab') { ev.preventDefault(); const list = roster.querySelectorAll('.bt-squad:not(.gone)'); if (list.length) { const cur = [...list].findIndex((b) => b.classList.contains('sel')); list[(cur + 1) % list.length].click(); } return true; }
    if (k >= '1' && k <= '9') { const c = [...cards.values()][+k - 1]; if (c && c.s.units.length) choose(c.s, ev.shiftKey); return true; }
    const o = ORDERS.find((o) => o[2] === k);
    if (o && sel.size) { o[3](); refresh(); return true; }
    return false;
  }

  function refresh() {
    for (const s of sel) if (!s.units.length) sel.delete(s);
    const list = [...sel];
    orders.classList.toggle('none', !list.length);
    if (!list.length) {
      who.innerHTML = '';
      btns.style.display = 'none';
      hint.dataset.on = '';
      hint.textContent = level ? '' : B.ai[me] ? 'Auto-battle: the computer commands both armies' : 'Click a squad, then click where to send it';
    } else {
      const men = list.reduce((n, s) => n + s.units.length, 0), k = list[0].kind, same = list.every((s) => s.kind === k);
      const hp = list.reduce((n, s) => n + s.units.reduce((a, u) => a + u.hp, 0), 0), max = list.reduce((n, s) => n + s.units.length * STATS[s.kind].hp, 0);
      who.innerHTML = `${uIcon(same ? k : 'swordsman', null, me)}<div><b>${same ? (men > 1 ? plural(STATS[k].name) : STATS[k].name) : list.length + ' squads'}</b><span>${men} strong · ${Math.round((hp / max) * 100)}% fit</span></div>`;
      btns.style.display = '';
      if (hint.dataset.on !== '1') hint.innerHTML = 'Awaiting orders: <b>click the ground</b> to march, <b>click an enemy</b> to attack';
      hint.dataset.on = '1';
      buttons.link.disabled = !(list.length > 1 && same);
      buttons.split.disabled = !list.some((s) => s.units.length > 1);
      buttons.storm.classList.toggle('on', list.some((s) => s.order === 'charge'));
    }
  }

  function update() {
    const a = B.alive(0), b = B.alive(1);
    nBlue.textContent = a; nRed.textContent = b;
    bar.style.width = `${(a / Math.max(1, a + b)) * 100}%`;
    // new squads (after a split) get a card; emptied ones fade
    B.squads.forEach((s) => { if (s.team === me && !cards.has(s.id)) card(s, cards.size); });
    if (level) {
      // squads come and go over a long game: wiped-out ones leave the board, and the board itself shows only when there is someone on it
      for (const [id, c] of cards) if (!c.s.units.length) { c.b.remove(); cards.delete(id); }
      [...cards.values()].forEach((c, i) => { c.b.querySelector('.key').textContent = i < 9 ? i + 1 : ''; });
      roster.hidden = !cards.size;
    }
    for (const c of cards.values()) {
      c.n.textContent = c.s.units.length;
      c.b.classList.toggle('sel', sel.has(c.s));
      c.b.classList.toggle('gone', !c.s.units.length);
    }
    refresh();
    if (B.over && !over && !level) {
      const won = B.over.winner === me;
      over = el('div', { id: 'bt-over', className: `panel ${won ? 'win' : 'lose'}` }, `<h2>${won ? 'Victory!' : 'Defeat'}</h2><p>${a || b} of ${start[won ? 0 : 1]} still standing · ${B.losses[0]} blue and ${B.losses[1]} red fell</p><button>Fight again</button>`);
      over.querySelector('button').addEventListener('click', () => location.reload());
      hud.appendChild(over);
      sel.clear();
    }
  }

  update();
  return { click, key, update, sel, choose, hover };
}
