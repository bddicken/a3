// Commanding soldiers: pick squads, give orders, watch the tally. The battle sandbox is nothing but this; a level
// of the game with an enemy in it (`level: true`) has the same squads and orders alongside the village's own HUD,
// without the sandbox's tally, tools and end-of-battle board.
//
//   click a squad            choose it (shift-click adds to the choice)
//   with squads chosen, any click is an order:
//     click the ground       march there and face that way
//     click an enemy         attack that squad (shift: storm it at the run)
//     click a ship of ours   (soldiers chosen) go aboard her, if she has room
//   H halt · C storm · [ ] narrower / wider · X split · L link · F all · 1-9 squads · Esc stands them down
//
// Ships are squads of one and take the same clicks (ships.js says what each click is to them: `purpose`). A cog with
// soldiers aboard lands them where the shore is clicked; one of our quays sends her to and fro for the goods on it.
//
// Linking: squads of one kind that are chosen together join at once; with nothing chosen to join, Link waits for
// a click on another squad of the kind (`linking`), on the field or in the roster, and that one is joined.
//
// Before the click, the pointer says what it would do (`hover`): the enemy squad it is over is lit red, the ground
// is marked where the squads would be sent, the pointer itself turns to a sword or a banner, and a tag beside it
// spells the order out.
import './battle.css';
import { STATS, TEAMS, canAttack } from './battle.js';
import { GROUND } from './world.js';
import { HULLS, isShip, boards, cargo, cargoWords, crew, embark, landAt, placesLeft, purpose, refit, signal } from './ships.js';
import { uIcon } from './ui.js';

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
// The orders' own marks are cut into stone, so they are solid and heavy (`cut`); the lighter ones go on the tag
// beside the pointer.
const cut = (d) => `<svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true">${d}</svg>`;
const line = (w = 2.6) => `fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const CUT = {
  roost: `<path d="M1 12 12 2l11 10h-4v9h-5v-7h-4v7H5v-9Z"/>`,
  follow: `<path d="M1 12Q12-4 23 12 12 28 1 12Z" ${line(2.4)}/><circle cx="12" cy="12" r="4.6"/>`,
  // a flag planted above the tide, and a shipwright's hammer
  ashore: `<rect x="6" y="1.500" width="2.600" height="16.500" rx="1.200"/><path d="M8.600 2.500h11l-3.200 4 3.200 4h-11z"/><path d="M1.500 21.500c2.300-2.400 4.700-2.400 7 0s4.700 2.400 7 0 4.700-2.400 7 0" ${line(2.6)}/>`,
  refit: `<path d="M3.500 20.500 12.500 11.500" ${line(3.6)}/><path d="M8.200 7.200 12 3.400l5.400 1.200 5 5-3.400 3.400-2.400-2.400-2.600 2.600z"/>`,
  // a hand held up
  halt: `<rect x="6.400" y="4.400" width="3" height="9.600" rx="1.500"/><rect x="9.800" y="2.600" width="3" height="11" rx="1.500"/><rect x="13.200" y="3.600" width="3" height="10" rx="1.500"/><rect x="16.600" y="6" width="2.900" height="8" rx="1.450"/><path d="M6.400 11.500h13.100v3.700c0 3.800-2.700 6.300-6.500 6.300-3.900 0-6.600-2.500-6.600-6.300z"/><path d="M3.300 11.400 7.800 16.600" ${line(3)}/>`,
  // a sword thrust forward, at the run
  storm: `<g transform="rotate(45 12 12)"><path d="M12-2.200l2.200 3.800v9h-4.400v-9z"/><rect x="6.800" y="10.400" width="10.400" height="2.600" rx="1.200"/><rect x="10.700" y="12.800" width="2.600" height="3.600"/><circle cx="12" cy="17.300" r="1.800"/><path d="M7.400 16.200v4.300M12 21.300v2.900M16.600 16.200v4.300" ${line(2.2)}/></g>`,
  narrower: `<path d="M2.500 6.500 9.500 12l-7 5.500zM21.500 6.500 14.500 12l7 5.500z"/><rect x="11" y="4.500" width="2" height="15" rx="1"/>`,
  wider: `<path d="M9 6.500 2 12l7 5.500zM15 6.500 22 12l-7 5.500z"/><rect x="11" y="4.500" width="2" height="15" rx="1"/>`,
  // one road that forks
  split: `<path d="M12 21.500v-6.500M12 15c0-4.500-5.300-4-5.800-8.800M12 15c0-4.500 5.300-4 5.800-8.800" ${line()}/><path d="M6.100 1.800 9.800 7.200H2.600zM17.900 1.800l3.500 5.400h-7.200z"/>`,
  // a man walking out at a door
  dismiss: `<path d="M13.500 2.500h7v19h-7" ${line(2.4)}/><circle cx="7.300" cy="5.300" r="2.300"/><path d="M7.300 9v5.200l-2.800 5.300M7.300 14.200l3 5.300M3.600 11.600 7.300 9.400l3.600 2.400" ${line(2.4)}/>`,
  // two links of a chain
  link: `<g transform="rotate(-45 12 12)" ${line()}><rect x="1.800" y="8.400" width="11.200" height="7.200" rx="3.600"/><rect x="11" y="8.400" width="11.200" height="7.200" rx="3.600"/></g>`,
};
const CRATE = '<rect x="4" y="7" width="16" height="12" rx="1"/><path d="M4 11.500h16M9.500 7v12M14.500 7v12"/>';
const ICON = {
  sail: '<path d="M3.500 16h17l-2.500 4.500H6z" fill="currentColor"/><path d="M12 16V3"/><path d="M12 4l6.500 8.500H12zM9.500 7 5 12.500h4.500z"/>',
  board: '<path d="M3 17h18l-2.500 4h-13z" fill="currentColor"/><path d="M12 13.500V3M8 9.500l4 4 4-4"/>',
  land: '<path d="M2.500 20c2-1.500 4-1.500 6 0s4 1.500 6 0 4-1.500 6 0"/><path d="M4 15.500 12 6l3.500 4M15.500 5v5h-5"/>',
  haul: CRATE,
  unload: CRATE,
  refit: '<path d="M4.500 19.500 13 11"/><path d="M10.500 5.500l8 8 2.500-2.500-5-5.500-3-1z" fill="currentColor"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  nolink: '<circle cx="12" cy="12" r="8"/><path d="M6.500 6.500l11 11"/>',
  attack: '<path d="M20 4 8.500 15.500"/><path d="M20 4h-5M20 4v5"/><path d="M6 12l6 6"/><path d="M8 16l-4 4"/>',
  move: '<path d="M6 21V3.500"/><path d="M6 4.500h12l-3 3.750 3 3.750H6z" fill="currentColor"/>',
  select: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.500" fill="currentColor"/>',
};
const plural = (n) => (n === 'Militia' ? n : /man$/.test(n) ? n.replace(/man$/, 'men') : n + 's');
const named = (kind, n = 2) => (n === 1 ? STATS[kind].name : plural(STATS[kind].name)); // "Bowman", "Bowmen"
const listed = (a, and = 'and') => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${and} ${a[a.length - 1]}`);
const loner = (kind) => STATS[kind].flying || isShip(kind); // (one by itself: it cannot be joined to another)
// "bowmen or crossbowmen", for a line of the board or the pointer's tag (past three kinds there is no room: `many` instead)
const kindWords = (kinds, and, many) => (kinds.length > 3 ? many : listed(kinds.map((k) => named(k).toLowerCase()), and));
const shield = (c) => `<svg class="shield" viewBox="0 0 20 23"><path d="M1 1h18v10c0 6-4 9-9 11C5 20 1 17 1 11z" fill="${c}" stroke="#2c1a0c" stroke-width="1.5"/><path d="M10 3v17M3 9h14" stroke="rgba(255,255,255,.55)" stroke-width="2"/></svg>`;

export function initBattleUI({ world, view, audio, setSpeed, level = false, auto: autoToo = false, onChoose = null }) {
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

  // --- your squads down the right. In a level of the game the board is not always up: only while a squad is
  // chosen, or a building of the soldiers' (`atArms`: main.js says so when one is selected)
  let atArms = false;
  const roster = el('div', { id: 'bt-roster', className: 'wood' });
  hud.appendChild(roster);
  const cards = new Map();
  function card(s, i) {
    const b = el('button', { className: 'bt-squad', title: isShip(s.kind) ? `${STATS[s.kind].name}: the ${s.units[0].name}` : STATS[s.kind].name }, `<span class="key">${i < 9 ? i + 1 : ''}</span>${uIcon(s.kind, null, me)}<span class="join">${svg(ICON.link)}</span><span class="n"></span>`);
    b.addEventListener('click', (ev) => { if (linking && canJoin(s)) joinWith(s); else choose(s, ev.shiftKey); });
    roster.appendChild(b);
    cards.set(s.id, { b, n: b.querySelector('.n'), s });
  }

  // --- orders for the chosen squads: who they are along the head of the board, the orders as stones set in three
  // slots under it (what they do, how they stand, how they are made up: `group`), and along its foot what a click will do
  const orders = el('div', { id: 'bt-orders', className: 'panel' }, `<div class="head"><span class="pic"></span><div class="who"><b></b><span></span></div><div class="fit" title="How many of the wounds they can take are still untaken"><span></span><div><i></i></div></div><button class="bt-done" title="Stand them down (Esc)" aria-label="Stand them down"><svg viewBox="0 0 12 12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" d="M2 2l8 8M10 2l-8 8"/></svg></button></div><div class="btns"></div><div id="bt-hint"></div>`);
  hud.appendChild(orders);
  const pic = orders.querySelector('.pic'), [whoName, whoSub] = orders.querySelectorAll('.who > *'), fitSay = orders.querySelector('.fit span'), fitBar = orders.querySelector('.fit i');
  const btns = orders.querySelector('.btns'), hint = orders.querySelector('#bt-hint');
  orders.querySelector('.bt-done').addEventListener('click', () => { audio.play('click'); choose(null); });
  // the tag that goes about with the pointer while there is an order to give, saying what a click would do
  const tag = el('div', { id: 'bt-aim', hidden: true });
  document.body.appendChild(tag);
  const field = document.getElementById('game');

  // Linking. Squads of one kind chosen together (`groups`) join at once. Failing that, Link waits (`linking`) for
  // a click on a squad that one of the chosen could join (`partners`: ours, of the same kind, not chosen).
  let linking = false;
  const mine = () => B.squads.filter((s) => s.team === me && s.units.length);
  const kindsOf = (list) => [...new Set(list.map((s) => s.kind))];
  const airborne = () => sel.size > 0 && [...sel].every((s) => STATS[s.kind].flying);
  const ships = () => [...sel].filter((s) => isShip(s.kind));
  const afloat = () => sel.size > 0 && ships().length === sel.size;
  const laden = () => ships().filter((s) => crew(s.units[0]));
  const men = (list) => list.reduce((n, s) => n + crew(s.units[0]), 0);
  // What it is to the ships among the chosen to be sent to a spot on the map, or at a building (see ships.js): some may
  // have nothing to do with it, so the first of these that any of them would do. `wet`: the spot is water.
  const wet = (p) => p.wet ?? (!world.inb(Math.floor(p.x), Math.floor(p.z)) || world.ground[world.idx(Math.floor(p.x), Math.floor(p.z))] === GROUND.WATER);
  function errand(p, b = null) {
    const asks = ships().map((s) => purpose(s, { b, wet: !p || wet(p) }));
    return ['raze', 'haul', 'unload', 'land', 'refit', 'sail'].find((a) => asks.includes(a)) || null;
  }
  const groups = () => kindsOf([...sel]).filter((k) => !loner(k)).map((k) => [...sel].filter((s) => s.kind === k)).filter((g) => g.length > 1);
  const canJoin = (s) => !loner(s.kind) && s.team === me && s.units.length > 0 && !sel.has(s) && [...sel].some((o) => o.kind === s.kind);
  const partners = () => mine().filter(canJoin);
  // The squads of `list` become one: the largest of them takes the others in, so the fewest men have to walk.
  function join(list) {
    const into = list.reduce((a, s) => (s.units.length > a.units.length ? s : a));
    for (const s of list) if (s !== into && B.link(into, s)) sel.delete(s);
    sel.add(into);
    audio.say('yes', into.cx, into.cz, { deep: true });
    return into;
  }
  // (the squad clicked on while Link waited: the chosen squads of its kind join it)
  function joinWith(s) {
    linking = false;
    join([s, ...[...sel].filter((o) => o.kind === s.kind)]);
    audio.play('click');
    refresh();
  }
  function link() {
    if (linking) { linking = false; return; }
    const g = groups();
    if (g.length) g.forEach(join);
    else linking = partners().length > 0;
  }

  // `say`: what the order does, in a few words, read out along the foot of the board while the pointer is on its
  // stone; `off(list)`: why it cannot be given to these squads just now, if it cannot (said there instead).
  const ORDERS = [
    { id: 'halt', group: 'Orders', name: 'Halt', key: 'h', say: 'Stop immediately', run: () => each((s) => B.halt(s)) },
    { id: 'storm', group: 'Orders', name: 'Storm', key: 'c', say: 'Charge the nearest enemy',
      off: (list) => afloat() && !list.some((s) => HULLS[s.kind].guns) && 'A cog has no guns',
      run: () => each((s) => { const t = s.target && s.target.units.length ? s.target : B.nearestSquad(s); if (t && known(t)) B.attack(s, t, true); }, 'charge') },
    { id: 'narrower', group: 'Ranks', name: 'Narrower', key: '[', say: 'Fewer men per rank', off: (list) => list.every((s) => s.cols <= 1) && 'Already in single file',
      run: () => each((s) => B.setCols(s, s.cols - 1)) },
    { id: 'wider', group: 'Ranks', name: 'Wider', key: ']', say: 'More men per rank', off: (list) => list.every((s) => s.cols >= s.units.length) && 'Already in a single rank',
      run: () => each((s) => B.setCols(s, s.cols + 1)) },
    { id: 'split', group: 'Squads', name: 'Split', key: 'x', say: 'Divide into two squads', off: (list) => !list.some((s) => s.units.length > 1) && 'Only one soldier',
      run: () => { for (const s of [...sel]) { const n = B.split(s); if (n) sel.add(n); } } },
    { id: 'link', group: 'Squads', name: 'Link', key: 'l', say: 'Join squads of the same kind', run: link,
      off: (list) => {
        if (linking || groups().length || partners().length) return false;
        const kinds = kindsOf(list);
        return kinds.length > 1 ? 'Different kinds cannot join' : `No other ${named(kinds[0]).toLowerCase()} to join`;
      } },
    // (only where there is a village to go home to; and no key, so that it is not given by a slip of the hand)
    ...(level ? [{ id: 'dismiss', group: 'Squads', name: 'Dismiss', say: 'Send one soldier home: the arms go back to the store',
      off: (list) => !list.some((s) => B.canDismiss(s)) && 'Not while they are fighting',
      run: () => { for (const s of [...sel]) B.dismiss(s); } }] : []),
    { id: 'ashore', group: 'Sea', name: 'Land', key: 'l', say: 'Put everybody ashore at the nearest beach', off: () => !laden().length && 'There is nobody aboard',
      run: () => { for (const s of laden()) landAt(B, s, s.cx, s.cz); } },
    { id: 'refit', group: 'Sea', name: 'Repair', key: 'g', say: 'Sail home to the shipyard and be put right',
      off: () => !(world.hasYard ?? world.buildings.some((b) => b.def.ships && !b.team && b.state === 'done')) && 'There is no shipyard to make for',
      run: () => { for (const s of ships()) refit(B, s); } },
    { id: 'roost', group: 'Flight', name: 'Roost', key: 'g', say: 'Return to a farm to heal',
      off: () => !airborne() || !(world.hasNest ?? world.buildings.some((b) => b.def.nest && !b.team && b.state === 'done')) && 'Build a Dragon Farm first',
      run: () => each((s) => B.roost(s)) },
    { id: 'follow', group: 'Flight', name: 'Follow', key: 'y', say: 'Keep the camera on this one · Pan to stop',
      off: () => !(airborne() || afloat()) || sel.size !== 1 && (afloat() ? 'Choose one ship' : 'Choose one rider'),
      run: () => { view.follow = view.follow ? null : [...sel][0].units[0]; } },
  ];
  const buttons = {};
  let pointed = null; // the order whose stone the pointer is on
  for (const o of ORDERS) {
    let row = btns.querySelector(`[data-group="${o.group}"] .row`);
    if (!row) { const g = el('div', { className: 'grp' }, '<div class="row"></div>'); g.dataset.group = o.group; btns.appendChild(g); row = g.querySelector('.row'); }
    const b = el('button', { className: 'bt-btn' }, `${cut(CUT[o.id])}<span>${o.name}</span>${o.key ? `<kbd>${o.key.toUpperCase()}</kbd>` : ''}`);
    b.dataset.order = o.id;
    b.setAttribute('aria-label', `${o.name}: ${o.say}`);
    b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') === 'true') { audio.play('error'); return; } o.run(); audio.play('click'); refresh(); });
    for (const t of ['pointerenter', 'focus']) b.addEventListener(t, () => { pointed = o; refresh(); });
    // (ui.js takes the focus off a stone as soon as it is clicked, so that Space is the game's again: that is no reason to stop talking about it)
    for (const t of ['pointerleave', 'blur']) b.addEventListener(t, () => { if (pointed === o && (t === 'pointerleave' || !b.matches(':hover'))) pointed = null; refresh(); });
    row.appendChild(b);
    buttons[o.id] = b;
  }
  // between the two stones that change them, the ranks themselves: a stud for every man, front rank uppermost
  const form = el('div', { className: 'bt-form' }, '<i></i>');
  buttons.wider.before(form);
  const formPic = form.querySelector('i');
  function ranksPicture(list) {
    const many = list.reduce((n, s) => n + s.cols + 1, -1) > 26; // (too many to tell the men apart: each squad is drawn as the block it makes)
    let x = 0, deep = 0, dots = '';
    for (const s of list) {
      const n = s.units.length, cols = Math.max(1, Math.min(s.cols, n)), rows = Math.ceil(n / cols);
      if (many) dots += `<rect x="${x + 0.1}" y=".1" width="${cols - 0.2}" height="${rows - 0.2}" rx=".3"/>`;
      // (a short last rank stands centred behind the others: see Battle.slot)
      else for (let i = 0; i < n; i++) { const row = (i / cols) | 0, inRow = Math.min(cols, n - row * cols); dots += `<circle cx="${x + (cols - inRow) / 2 + (i - row * cols) + 0.5}" cy="${row + 0.5}" r=".37"/>`; }
      x += cols + 1; deep = Math.max(deep, rows);
    }
    const w = x - 1, W = Math.max(w, 8), H = Math.max(deep, 3);
    return `<svg viewBox="${(w - W) / 2} ${(deep - H) / 2} ${W} ${H}" fill="currentColor" aria-hidden="true">${dots}</svg>`;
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
  else if (autoToo) {
    // (the siege sandbox: the game may be left to command the besiegers too)
    auto.textContent = 'Auto-siege';
    auto.title = 'Let the game command your army as well';
    const again2 = el('button', { className: 'dockbtn', title: 'Draw the army up before the walls again' }, 'New siege');
    again2.addEventListener('click', () => location.reload());
    const only = el('div', { id: 'bt-tools' });
    only.append(auto, again2);
    dock.appendChild(only);
  }
  const help = document.getElementById('help');
  if (help && level) help.insertAdjacentHTML('beforeend', '<div><kbd>Click</kbd> choose a squad</div><div><kbd>Shift + click</kbd> choose several</div><div><kbd>Then click</kbd> march / attack</div><div><kbd>F</kbd> all squads</div><div><kbd>L</kbd> link squads</div>' + (world.buildings.some((b) => b.team) ? '<div><kbd>Click his wall</kbd> break it down</div>' : ''));
  else if (help) help.innerHTML = [['Click', 'choose a squad'], ['Shift + click', 'choose several'], ['Then click', 'march / attack'], ['Shift + click', 'storm an enemy'], ['Esc', 'stand down'], ['H', 'halt'], ['C', 'storm nearest'], ['[ ]', 'ranks'], ['X L', 'split / link'], ['F', 'whole army'], ['Drag', 'pan'], ['Right-drag', 'turn'], ['Space', 'pause']].map(([k, v]) => `<span><kbd>${k}</kbd></span><span>${v}</span>`).join('');

  let over = null;

  function each(fn, voice = 'yes') {
    let first = null;
    for (const s of sel) { s.stand = null; fn(s); first ||= s; } // (an order from the player: whatever ground the squad was keeping of its own accord is forgotten)
    if (first) audio.say(voice === 'charge' ? 'charge' : voice, first.cx, first.cz, { deep: true });
  }

  function choose(s, add) {
    linking = false;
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

  // March the ground formation together. A rider scouting beyond the river
  // shouldn't pull that formation off course. Riders rally at the mark and
  // make room for one another as they arrive.
  function plan(p) {
    let cx = 0, cz = 0, n = 0;
    for (const s of sel) if (!loner(s.kind)) { cx += s.cx; cz += s.cz; n++; }
    if (!n) return {};
    cx /= n; cz /= n;
    return { cx, cz, dir: Math.hypot(p.x - cx, p.z - cz) > 1 ? Math.atan2(p.x - cx, p.z - cz) : undefined };
  }

  // What a click here would do, as things stand. `hit` is the soldier under the pointer, if the caller has worked
  // that out for itself (otherwise whoever stands nearest the point on the ground); `right`: the other button.
  //   { type: 'select', squad }   one of ours: it would be chosen
  //   { type: 'attack', squad }   an enemy, with squads chosen: they would go for it
  //   { type: 'move', x, z }      anywhere else, with squads chosen: they would march there
  // and while Link waits for a squad to join (`linking`), instead of all those:
  //   { type: 'link', squad }     one of ours of the right kind: the chosen would join it
  //   { type: 'nolink', squad }   anything else (`squad`: one of ours that cannot be joined): linking is called off
  //   { type: 'raze', b }         a wall or a building of the enemy's (`bld`), with squads chosen: they would go at it
  // and with ships among the chosen, or a ship of ours under the pointer:
  //   { type: 'board', squad }    soldiers are chosen and she has room for them: they would go aboard (Shift: choose her instead)
  //   { type: 'sail', x, z }      open water
  //   { type: 'land', x, z }      land, or something of the enemy's on it: those aboard would be put ashore for it
  //   { type: 'haul' | 'unload' | 'refit', b }   a quay or a shipyard of ours
  function intent(p, hit, right = false, bld = null, shift = false) {
    if (B.over) return null;
    let u = hit !== undefined ? hit : p ? unitNear(p) : null;
    if (u && u.team !== me && !known(u.squad)) u = null; // an enemy still in the fog of war cannot be picked out
    if (linking) return u && !right && canJoin(u.squad) ? { type: 'link', squad: u.squad } : { type: 'nolink', squad: u && u.team === me && !sel.has(u.squad) ? u.squad : null };
    if (u && u.team === me && isShip(u.kind) && !shift && !B.ai[me] && [...sel].some((s) => boards(s, u.squad))) return { type: 'board', squad: u.squad };
    if (u && u.team === me && !right) return { type: 'select', squad: u.squad };
    if (!sel.size || B.ai[me]) return null;
    if (u && u.team !== me) {
      const ok = [...sel].some((s) => canAttack(s.kind, u.kind));
      return { type: ok ? 'attack' : 'unreachable', squad: u.squad };
    }
    if (bld && bld.state !== 'gone') {
      const foe = (bld.team || 0) !== me, a = foe && !afloat() ? 'raze' : errand(p, bld);
      if (a) return { type: a, b: bld, x: bld.cx, z: bld.cz };
      return foe ? { type: 'unreachable', b: bld } : null;
    }
    return p ? { type: afloat() ? errand(p) : 'move', x: p.x, z: p.z } : null;
  }
  // Is a click on this building of ours an order for the ships that are chosen, and not a click on the building?
  const suits = (b) => !!b && !linking && !B.ai[me] && ships().length > 0 && !!errand(null, b);

  // With squads chosen any click is an order (shift: at the run); a click on one of ours chooses it instead.
  // True if the click meant something here.
  function click(p, right, ev, hit, bld = null) {
    const it = intent(p, hit, right, bld, ev.shiftKey);
    if (!it) return false;
    if (it.type === 'unreachable') { audio.play('error'); return true; }
    if (it.type === 'board') {
      const u = it.squad.units[0], list = [...sel].filter((s) => boards(s, it.squad));
      for (const s of list) s.stand = null;
      if (!embark(B, list, u)) { audio.play('error'); return true; }
      audio.say('yes', list[0].cx, list[0].cz, { deep: true });
      view.battleMark = null;
      refresh();
      return true;
    }
    if (it.b && it.type !== 'raze') { // (a quay, a shipyard, or the enemy's ground by one of his buildings)
      const list = ships();
      if (signal(B, list, { b: it.b, x: it.x, z: it.z })) { audio.say('yes', list[0].cx, list[0].cz, { deep: true }); view.battleMark = null; view.orderMark?.(it.x, it.z); } else audio.play('error');
      refresh();
      return true;
    }
    if (it.type === 'raze') {
      if (ships().length && !signal(B, ships(), { b: it.b, x: it.x, z: it.z }) && afloat()) { audio.play('error'); return true; }
      each((s) => { if (!isShip(s.kind)) B.raze(s, it.b); }, 'charge');
      view.battleMark = null;
      view.orderMark?.(it.b.cx, it.b.cz, true);
      refresh();
      return true;
    }
    if (it.type === 'link') joinWith(it.squad);
    else if (it.type === 'nolink') { linking = false; audio.play('click'); refresh(); }
    else if (it.type === 'select') choose(it.squad, ev.shiftKey);
    else order(p, it.type === 'attack' ? it.squad.units[0] : null, ev.shiftKey);
    return true;
  }

  // The pointer is at `at` ({ x, y } on the page, `shift` held or not), over the point p of the ground and the
  // soldier `hit`; or nowhere that matters (no arguments). The view lights what a click would touch (`battleHover`),
  // the pointer takes the shape of the order, and the tag beside it says it in words.
  let aimKey = '', tagW = 0, tagH = 0;
  function hover(p, hit, at, bld = null) {
    let it = at ? intent(p, hit, false, bld, !!at.shift) : null;
    if (it && it.type === 'select' && sel.has(it.squad) && sel.size === 1) it = null; // (already the one chosen: nothing to say)
    if (it && it.type === 'move') { const goal = B.destFor(p.x, p.z, airborne()); it.x = goal.x; it.z = goal.z; } // (where they would really end up: not in the river)
    view.battleHover = it && it.type === 'nolink' ? null : it && it.type === 'raze' ? { type: 'move', x: it.b.cx, z: it.b.cz, raze: true } // (a squad the chosen would join is lit as one that would be chosen is)
      : it && it.type === 'board' ? { ...it, type: 'select' } : it && it.x != null && it.type !== 'unreachable' ? { ...it, type: 'move' } : it;
    const type = it ? it.type : '', storm = !!at?.shift, aboard = type === 'land' ? men(laden()) : 0;
    const key = !it ? '' : type === 'move' ? (airborne() ? 'fly' : 'move') : it.b ? `${type}:${it.b.id}:${aboard}` : !it.squad ? type + aboard : `${type}:${it.squad.id}:${it.squad.units.length}:${storm}:${sel.has(it.squad)}:${sel.size}`;
    if (key !== aimKey) {
      aimKey = key;
      const cursor = type === 'unreachable' || type === 'nolink' ? '' : type === 'link' ? 'select' : type === 'raze' ? 'attack' : type === 'attack' || type === 'select' || !type ? type : 'move';
      for (const t of ['attack', 'move', 'select']) field?.classList.toggle(`aim-${t}`, t === cursor);
      tag.hidden = !it;
      tag.className = type === 'raze' ? 'attack' : type;
      if (it) {
        const s = it.squad, u = s?.units[0], name = !s ? '' : isShip(s.kind) ? `${STATS[s.kind].name} · the ${u.name}` : `${named(s.kind, s.units.length)} · ${s.units.length}`;
        const some = (n) => `${n} ${n === 1 ? 'soldier' : 'soldiers'}`;
        const want = kindWords(kindsOf(partners()), 'or', 'the same kind');
        const [head, sub] = type === 'sail' ? ['Click to sail here', '']
          : type === 'land' ? ['Click to land here', `${some(aboard)} will go ashore`]
          : type === 'board' ? ['Click to go aboard', `The ${u.name} <i>· room for ${placesLeft(u)}</i>`]
          : type === 'haul' ? ['Click to carry goods home', '<i>To and fro, until she is told otherwise</i>']
          : type === 'unload' ? ['Click to unload', ships().map((s) => cargoWords(s.units[0])).filter(Boolean).join(', ')]
          : type === 'refit' ? ['Click to repair', '<i>She lies by the yard until she is put right</i>']
          : type === 'raze' ? [`Click to attack the ${(it.b.def.short || it.b.def.name).toLowerCase()}`, afloat() ? '<i>With her guns, from the water</i>' : it.b.def.gate ? '<i>Break it down to get in</i>' : it.b.def.wall ? '<i>A gate is quicker to break than a wall</i>' : '']
          : type === 'attack' ? [storm ? 'Click to storm' : 'Click to attack', `${name}${storm ? '' : ' <i>· Shift: storm</i>'}`]
          : type === 'unreachable' ? ['Out of reach', it.b ? 'She has no guns, and nobody aboard to land' : isShip(s.kind) ? 'Use ships, bows or catapults' : afloat() ? 'She has no guns' : 'Use bows, crossbows or another dragon']
          : type === 'move' ? [airborne() ? 'Click to fly here' : 'Click to march here', '']
          : type === 'link' ? ['Click to link', `${name} <i>· ${s.units.length + [...sel].reduce((n, o) => n + (o.kind === s.kind ? o.units.length : 0), 0)} strong once joined</i>`]
          : type === 'nolink' ? (s ? [`${named(s.kind)} cannot join`, `Click a squad of ${want}`] : [`Click a squad of ${want}`, '<i>A click here calls it off</i>'])
          : [storm ? (sel.has(s) ? 'Click to leave out' : 'Click to add') : 'Click to choose', name];
        tag.innerHTML = `${svg(ICON[type === 'raze' ? 'attack' : type === 'unreachable' ? 'nolink' : type] || ICON.move)}<div><b>${head}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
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
      if (ships().length && !signal(B, ships(), { x: p.x, z: p.z }) && afloat()) { audio.play('error'); return; } // (there is no beach to land on there, or no way round by sea)
      each((s) => {
        if (STATS[s.kind].flying) B.move(s, p.x, p.z);
        else if (!isShip(s.kind)) B.move(s, p.x + (s.cx - cx), p.z + (s.cz - cz), dir);
      });
      view.battleMark = null;
      const goal = afloat() ? p : B.destFor(p.x, p.z, airborne());
      view.orderMark?.(goal.x, goal.z);
    }
    refresh();
  }

  function key(k, ev) {
    const all = mine();
    if (k === 'escape') { if (linking) { linking = false; refresh(); } else choose(null); return true; } // (the first Esc calls off a link, the next stands them down)
    if (level && !all.length) return false; // no soldiers yet: the keys are not ours
    if (k === 'f') { // (the whole army; once that is chosen, or if there is none, the fleet)
      const land = all.filter((s) => !isShip(s.kind)), sea = all.filter((s) => isShip(s.kind)), pick = sea.length && (!land.length || (sel.size === land.length && land.every((s) => sel.has(s)))) ? sea : land;
      linking = false; sel.clear(); for (const s of pick) sel.add(s); if (all.length) onChoose?.(all[0]); refresh(); return true; }
    if (k === 'tab') { ev.preventDefault(); const list = roster.querySelectorAll('.bt-squad:not(.gone)'); if (list.length) { const cur = [...list].findIndex((b) => b.classList.contains('sel')); list[(cur + 1) % list.length].click(); } return true; }
    if (k >= '1' && k <= '9') { const c = [...cards.values()][+k - 1]; if (c && c.s.units.length) choose(c.s, ev.shiftKey); return true; }
    const o = ORDERS.find((o) => o.key === k && (o.group !== 'Sea' || afloat()) && (o.group !== 'Flight' || airborne() || (afloat() && o.id === 'follow')) && !(afloat() && (o.group === 'Ranks' || o.group === 'Squads')));
    if (o && sel.size) { if (o.off?.([...sel])) audio.play('error'); else o.run(); refresh(); return true; }
    return false;
  }

  // What a ship is about, in a word or two.
  function doing(s) {
    const u = s.units[0];
    if (s.order === 'haul') return { out: 'Bound for the quay', load: 'Loading', home: 'Homeward bound', unload: 'Unloading' }[s.leg];
    return { launch: 'Going down the slip', move: 'Under way', attack: 'In action', charge: 'Closing in', raze: 'Firing on the shore', board: 'Taking soldiers aboard', land: u.moored ? 'Landing' : 'Standing in to land' }[s.order] || 'At anchor';
  }
  const held = (u) => (u && (crew(u) || cargo(u))) || ''; // how many are aboard her, or how much is

  // What the board shows is written only when it changes (`shown`): this runs several times a second.
  const shown = {};
  const put = (name, v, write) => { if (shown[name] !== v) { shown[name] = v; write(v); } };
  function refresh() {
    for (const s of sel) if (!s.units.length) sel.delete(s);
    const list = [...sel];
    const flying = airborne(), sea = afloat();
    orders.classList.toggle('flying', flying);
    orders.classList.toggle('afloat', sea);
    if (view.follow && (!(flying || sea) || list.length !== 1 || list[0].units[0] !== view.follow)) view.follow = null;
    buttons.follow.classList.toggle('on', !!view.follow);
    if (level) roster.hidden = !cards.size || !(list.length || atArms);
    if (linking && !partners().length) linking = false;
    orders.classList.toggle('none', !list.length);
    orders.classList.toggle('linking', linking);
    roster.classList.toggle('linking', linking);
    for (const c of cards.values()) c.b.classList.toggle('can', linking && canJoin(c.s));
    if (!list.length) {
      pointed = null;
      put('hint', level ? '' : B.ai[me] ? 'Auto-battle: the computer commands both armies' : 'Click a squad, then click where to send it', (v) => { hint.textContent = v; });
      return;
    }
    const strong = list.reduce((n, s) => n + s.units.length, 0), kinds = kindsOf(list), same = kinds.length === 1, hull = sea && list.length === 1 ? list[0].units[0] : null;
    const hp = list.reduce((n, s) => n + s.units.reduce((a, u) => a + u.hp, 0), 0), max = list.reduce((n, s) => n + s.units.length * STATS[s.kind].hp, 0), fit = Math.round((hp / max) * 100);
    const count = (k) => { const n = list.reduce((a, s) => a + (s.kind === k ? s.units.length : 0), 0); return `${n} ${named(k, n).toLowerCase()}`; };
    put('pic', same ? kinds[0] : 'swordsman', (k) => { pic.innerHTML = uIcon(k, null, me); });
    put('name', hull ? hull.name : same ? `${strong} ${named(kinds[0], strong)}` : `${list.length} ${sea ? 'ships' : 'squads'}`, (v) => { whoName.textContent = v; });
    const rider = flying && strong === 1 ? list[0].units[0] : null;
    const breath = rider && (rider.fire ? 'Breathing fire' : rider.cool > 0 ? `Fire in ${Math.ceil(rider.cool)}s` : 'Fire ready');
    const range = rider?.foe?.flyY != null ? STATS.dragon.ranged.airRange : STATS.dragon.ranged.range;
    const aboard = hull && (crew(hull) ? ` · ${crew(hull)} aboard` : cargo(hull) ? ` · ${cargo(hull)} goods` : ''), to = list.length === 1 && list[0].order === 'board' && !hull && (list[0].ship?.name || list[0].ship);
    put('sub', hull ? `${STATS[hull.kind].name}${aboard} · ${doing(list[0])}` : to ? `Going aboard the ${to}` : rider ? `${breath} · ${range} tiles` : same ? (list.length > 1 ? `${list.length} squads` : '') : kinds.length < 3 || sea ? kinds.map(count).join(', ') : `${strong} soldiers of ${kinds.length} kinds`, (v) => { whoSub.textContent = v; });
    put('sound', sea, (v) => { fitSay.parentNode.title = v ? 'How much of the hull is still sound' : 'How many of the wounds they can take are still untaken'; shown.fit = null; });
    put('fit', fit, (v) => { fitSay.textContent = sea ? `Hull ${v}%` : `${v}% fit`; fitBar.style.width = `${v}%`; fitBar.className = v < 34 ? 'low' : v < 67 ? 'mid' : ''; });

    const shape = list.map((s) => `${s.units.length}/${s.cols}`).join(' ');
    put('form', shape, () => { formPic.innerHTML = ranksPicture(list); });

    const off = {};
    for (const o of ORDERS) {
      off[o.id] = o.off?.(list) || '';
      // (not `disabled`: a stone that cannot be pressed just now must still say why when it is pointed at)
      put('off:' + o.id, !!off[o.id], (v) => buttons[o.id].setAttribute('aria-disabled', v));
    }
    buttons.storm.classList.toggle('on', list.some((s) => s.order === 'charge'));
    buttons.link.classList.toggle('on', linking);

    // the foot of the board: what the stone under the pointer would do, or else what a click on the field would
    let say;
    if (pointed) {
      say = `<b>${pointed.name}</b> ${pointed.key ? `<kbd>${pointed.key.toUpperCase()}</kbd> ` : ''}${off[pointed.id] ? `<em class="off">${off[pointed.id]}</em>` : pointed.say}`;
    } else if (linking) {
      say = `<b>Linking:</b> click a squad of <b>${kindWords(kindsOf(partners()), 'or', 'the same kind')}</b><br><em><kbd>Esc</kbd> to cancel</em>`;
    } else if (flying) {
      say = '<b>Click</b> to fly or breathe fire<br><em>Beware of archers and towers</em>';
    } else if (sea && list.some((s) => HULLS[s.kind].room)) {
      const who = {}, hold = {};
      for (const { aboard = [], cargo: c } of ships().map((s) => s.units[0])) { for (const g of aboard || []) who[g.kind] = (who[g.kind] || 0) + g.units.length; for (const r in c) hold[r] = (hold[r] || 0) + c[r]; }
      const names = Object.entries(who).map(([k, n]) => `${n} ${named(k, n).toLowerCase()}`);
      say = names.length ? `<b>Aboard:</b> ${names.length > 3 ? `${men(laden())} soldiers` : listed(names)}<br><em><b>Click</b> the shore to land them there</em>`
        : cargoWords({ cargo: hold }) ? `<b>In the hold:</b> ${cargoWords({ cargo: hold })}<br><em><b>Click</b> the shipyard to land it, or the sea to sail</em>`
        : '<b>Click</b> the sea to sail, or a <b>quay</b> for its goods<br><em>To take soldiers: choose them, then click her</em>';
    } else if (sea) {
      say = '<b>Click</b> to sail / attack<br><em>Guns bear to either side, not ahead</em>';
    } else {
      say = '<b>Click</b> to march / attack<br><em><b>Shift-click</b> to multi-select</em>';
    }
    put('hint', say, (v) => { hint.innerHTML = v; });
  }

  function update() {
    const a = B.alive(0), b = B.alive(1);
    nBlue.textContent = a; nRed.textContent = b;
    bar.style.width = `${(a / Math.max(1, a + b)) * 100}%`;
    // new squads (after a split) get a card; emptied ones fade
    B.squads.forEach((s) => { if (s.team === me && !cards.has(s.id)) card(s, cards.size); });
    if (level) {
      // squads come and go over a long game: wiped-out ones leave the board (when it shows at all: see refresh)
      for (const [id, c] of cards) if (!c.s.units.length) { c.b.remove(); cards.delete(id); }
      [...cards.values()].forEach((c, i) => { c.b.querySelector('.key').textContent = i < 9 ? i + 1 : ''; });
    }
    for (const c of cards.values()) {
      c.n.textContent = isShip(c.s.kind) ? held(c.s.units[0]) : c.s.units.length;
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
  return { click, key, update, sel, choose, hover, suits, get linking() { return linking; }, setAtArms(on) { atArms = !!on; refresh(); } };
}
