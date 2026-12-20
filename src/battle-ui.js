// The battle sandbox's interface: pick squads, give orders, watch the tally.
//
//   click a squad            choose it (shift-click adds to the choice)
//   right-click the ground   march there and face that way
//   right-click an enemy     attack that squad (shift: storm it at the run)
//   H halt · C storm · [ ] narrower / wider · X split · L link · F all · 1-9 squads · Esc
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
};
const plural = (n) => (n === 'Militia' ? n : /man$/.test(n) ? n.replace(/man$/, 'men') : n + 's');
const shield = (c) => `<svg class="shield" viewBox="0 0 20 23"><path d="M1 1h18v10c0 6-4 9-9 11C5 20 1 17 1 11z" fill="${c}" stroke="#2c1a0c" stroke-width="1.5"/><path d="M10 3v17M3 9h14" stroke="rgba(255,255,255,.55)" stroke-width="2"/></svg>`;

export function initBattleUI({ world, view, audio, setSpeed }) {
  const B = world.battle, me = 0;
  const sel = new Set();
  view.battleSel = sel;
  const hud = document.getElementById('hud');
  const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); Object.assign(e, attrs); e.innerHTML = html; return e; };

  // --- the tally of both armies
  const tally = el('div', { id: 'bt-tally', className: 'panel' }, `<div class="side blue">${shield(TEAMS[0].color)}<span></span></div><div class="bar"><i></i></div><div class="side red">${shield(TEAMS[1].color)}<span></span></div>`);
  hud.appendChild(tally);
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
  const orders = el('div', { id: 'bt-orders', className: 'panel' }, `<div class="who"></div><div class="btns"></div><div id="bt-hint"></div>`);
  hud.appendChild(orders);
  const who = orders.querySelector('.who'), btns = orders.querySelector('.btns'), hint = orders.querySelector('#bt-hint');
  const ORDERS = [
    ['halt', 'Halt', 'h', () => each((s) => B.halt(s))],
    ['storm', 'Storm the nearest enemy', 'c', () => each((s) => { const t = s.target && s.target.units.length ? s.target : B.nearestSquad(s); if (t) B.attack(s, t, true); }, 'charge')],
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
  dock.appendChild(tools);
  const help = document.getElementById('help');
  if (help) help.innerHTML = [['Click', 'choose a squad'], ['Right-click', 'march / attack'], ['Shift + right-click', 'storm'], ['H', 'halt'], ['C', 'storm nearest'], ['[ ]', 'ranks'], ['X L', 'split / link'], ['F', 'whole army'], ['Drag', 'pan'], ['Right-drag', 'turn'], ['Space', 'pause']].map(([k, v]) => `<span><kbd>${k}</kbd></span><span>${v}</span>`).join('');

  let over = null;

  function each(fn, voice = 'yes') {
    let first = null;
    for (const s of sel) { fn(s); first ||= s; }
    if (first) audio.say(voice === 'charge' ? 'charge' : voice, first.cx, first.cz, { deep: true });
  }

  function choose(s, add) {
    if (!add) sel.clear();
    if (s) { if (add && sel.has(s)) sel.delete(s); else sel.add(s); audio.play('click'); audio.say('hup', s.cx, s.cz, { gain: 0.8, deep: true }); }
    refresh();
  }

  function unitNear(p, r = 0.9) {
    let best = null, bd = r;
    for (const u of B.live || []) {
      const d = Math.hypot(u.x - p.x, u.z - p.z) - (u.team === me ? 0.1 : 0);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }

  // left = choose, right = order
  function click(p, right, ev) {
    if (!p || B.over) return;
    const u = unitNear(p);
    if (!right) {
      if (u && u.team === me) choose(u.squad, ev.shiftKey);
      else if (u && sel.size) order(p, u, ev.shiftKey);
      else choose(null);
      return;
    }
    order(p, u, ev.shiftKey);
  }

  function order(p, u, storm) {
    if (!sel.size || B.ai[me]) return;
    if (u && u.team !== me) {
      each((s) => B.attack(s, u.squad, storm || !!STATS[s.kind].mounted), storm ? 'charge' : 'yes');
      view.battleMark = u.squad;
    } else {
      // keep the squads' places relative to each other, and turn them to face the way they go
      let cx = 0, cz = 0;
      for (const s of sel) { cx += s.cx; cz += s.cz; }
      cx /= sel.size; cz /= sel.size;
      const dir = Math.hypot(p.x - cx, p.z - cz) > 1 ? Math.atan2(p.x - cx, p.z - cz) : undefined;
      each((s) => B.move(s, p.x + (s.cx - cx), p.z + (s.cz - cz), dir));
      view.battleMark = null;
      view.orderMark?.(p.x, p.z);
    }
    refresh();
  }

  function key(k, ev) {
    const mine = B.squads.filter((s) => s.team === me);
    if (k === 'escape') { choose(null); return true; }
    if (k === 'f') { sel.clear(); for (const s of mine) sel.add(s); refresh(); return true; }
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
      hint.textContent = B.ai[me] ? 'Auto-battle: the computer commands both armies' : 'Click a squad, then right-click to send it';
    } else {
      const men = list.reduce((n, s) => n + s.units.length, 0), k = list[0].kind, same = list.every((s) => s.kind === k);
      const hp = list.reduce((n, s) => n + s.units.reduce((a, u) => a + u.hp, 0), 0), max = list.reduce((n, s) => n + s.units.length * STATS[s.kind].hp, 0);
      who.innerHTML = `${uIcon(same ? k : 'swordsman', null, me)}<div><b>${same ? (men > 1 ? plural(STATS[k].name) : STATS[k].name) : list.length + ' squads'}</b><span>${men} strong · ${Math.round((hp / max) * 100)}% fit</span></div>`;
      btns.style.display = '';
      hint.textContent = '';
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
    for (const c of cards.values()) {
      c.n.textContent = c.s.units.length;
      c.b.classList.toggle('sel', sel.has(c.s));
      c.b.classList.toggle('gone', !c.s.units.length);
    }
    refresh();
    if (B.over && !over) {
      const won = B.over.winner === me;
      over = el('div', { id: 'bt-over', className: `panel ${won ? 'win' : 'lose'}` }, `<h2>${won ? 'Victory!' : 'Defeat'}</h2><p>${a || b} of ${start[won ? 0 : 1]} still standing · ${B.losses[0]} blue and ${B.losses[1]} red fell</p><button>Fight again</button>`);
      over.querySelector('button').addEventListener('click', () => location.reload());
      hud.appendChild(over);
      sel.clear();
    }
  }

  update();
  return { click, key, update, sel, choose };
}
