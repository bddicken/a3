// DOM heads-up display: stores, people, speed, build menu, selected building — and the workshop drawer of demo tools.

import { BUILDINGS, BUILD_GROUPS, RES, RES_NAMES, RES_GROUPS, SOLDIERS, SOLDIER_KINDS, MAX_ORDER, orderable } from './world.js';
import { STYLES, STYLE } from './styles.js';
import { bIconHtml, rIconHtml, uIconHtml, eIconHtml } from './icons.js';
import { STATS, ENGINES } from './battle.js';
import { SHIPS, HULLS, isShip } from './hulls.js';
import { CLUTCH, nestStage } from './dragons.js';
import { SLIDERS } from './quality.js';

// What a soldier is worth in a fight, as a row of small figures under their name in the barracks: wounds they can
// take, attack, armour, and what is special to them (arrows, or a pole arm's edge over riders). The words are in
// the tooltips; `SOLDIER_NOTES` is the one-line answer to "why this one?".
const SOLDIER_NOTES = {
  militia: 'Cheap and quick to arm, but unarmoured: falls fast',
  axeman: 'The backbone of the line; the shield turns arrows',
  swordsman: 'The best soldier on foot',
  spearman: 'Stops riders; weaker against soldiers on foot',
  pikeman: 'Armoured, and stops riders',
  bowman: 'Shoots over the line; helpless hand to hand',
  crossbowman: 'Slow, heavy shots that pierce armour',
  scout: 'Fast light rider: runs down archers',
  knight: 'Heavy rider: hits hardest on the charge',
};
// What each kind of ship is for, on its button in the shipyard.
const SHIP_NOTES = {
  cog: `Carries <b>${HULLS.cog.room} soldiers</b> or <b>${HULLS.cog.hold} goods</b>. No guns`,
  cutter: `<b>Fast</b>: ${HULLS.cutter.guns.n} light guns a side`,
  galleon: `<b>Slow, strong</b>: ${HULLS.galleon.guns.n} heavy guns a side`,
};
const glyph = (d, line) => `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${d}" ${line ? 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"' : 'fill="currentColor"'}/></svg>`;
const STAT_GLYPHS = {
  life: glyph('M6 10.6 1.5 6.2C.2 4.900.4 2.700 2 1.900c1.300-.600 2.800-.200 4 1.300 1.200-1.500 2.700-1.900 4-1.300 1.600.800 1.800 3 .500 4.300z'),
  attack: glyph('M10.500 1.500 4.600 7.400M3 5.800l3.200 3.200M3.900 8.100 1.500 10.500', true),
  armour: glyph('M6 1 10.500 2.500v3.200c0 2.600-1.900 4.400-4.500 5.300C3.400 10.100 1.500 8.300 1.500 5.700V2.500z'),
  arrows: glyph('M1.500 10.500 10 2M10.500 5.200V1.500H6.800', true),
  riders: glyph('M3 10.500V6a3 3 0 0 1 6 0v4.500', true),
};
function soldierStats(kind) {
  const st = STATS[kind];
  if (!st) return '';
  const fig = (g, n, tip) => `<span class="stat" title="${tip}">${STAT_GLYPHS[g]}${n}</span>`;
  return '<span class="stats">' +
    fig('life', st.hp, `Falls after ${st.hp} wounds`) +
    fig('attack', st.att, `Attack ${st.att}${st.ranged ? ' hand to hand' : ''}`) +
    fig('armour', st.def + (st.shield ? '<sup>+</sup>' : ''), `Armour ${st.def}${st.shield ? ', and a shield against arrows from the front' : ''}`) +
    (st.ranged ? fig('arrows', st.ranged.power, `Shoots ${st.ranged.range} tiles, strength ${st.ranged.power}, once every ${st.ranged.period} seconds`) : '') +
    (st.vsHorse ? fig('riders', '+' + st.vsHorse, `${st.vsHorse} more attack against riders`) : '') +
    '</span>';
}

const $ = (id) => document.getElementById(id);
// Every picture in the HUD (buildings and the road, goods, villagers and soldiers) is a small
// rendering of the game's own models: see icons.js. The palette is not used: the pictures are
// taken in fixed daylight, whatever the look. `team` (0 or 1) dresses a soldier in an army's colours.
const bIcon = (key) => bIconHtml(key);
const rIcon = (r) => rIconHtml(r);
const uIcon = (kind, P, team) => (ENGINES[kind] ? eIconHtml(kind) : uIconHtml(kind, team));
const rName = (r) => RES_NAMES[r] || r;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export { bIcon, rIcon, uIcon };

const SPEED_ICONS = [
  [0, 'Pause (Space)', '<svg viewBox="0 0 16 14"><rect x="3.2" y="2" width="3.4" height="10" rx="1" fill="currentColor"/><rect x="9.4" y="2" width="3.4" height="10" rx="1" fill="currentColor"/></svg>'],
  [1, 'Normal speed', '<svg viewBox="0 0 16 14"><path d="M4.5 1.8l8 5.2-8 5.2z" fill="currentColor"/></svg>'],
  [2, 'Double speed', '<svg viewBox="0 0 16 14"><path d="M1.5 2l6.5 5-6.5 5zM8.5 2L15 7l-6.5 5z" fill="currentColor"/></svg>'],
  [4, 'Four times speed', '<svg viewBox="0 0 22 14" style="width:22px"><path d="M1 2l6.5 5L1 12zM8 2l6.5 5L8 12zM15 2l6.5 5-6.5 5z" fill="currentColor"/></svg>'],
];
const SPEAKER = '<svg viewBox="0 0 16 14"><path d="M2 5h2.8l4-3.2v10.4l-4-3.2H2z" fill="currentColor"/><path class="wave" d="M11 4.6c1.2 1.3 1.2 3.5 0 4.8M13 2.6c2.2 2.4 2.2 6.4 0 8.8" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>';
const NOTE = '<svg viewBox="0 0 16 14"><path d="M6 10.8V2.6l7-1.4v8.2" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/><ellipse cx="4.2" cy="10.9" rx="2.1" ry="1.6" fill="currentColor"/><ellipse cx="11.2" cy="9.5" rx="2.1" ry="1.6" fill="currentColor"/></svg>';
const ARROW = '<svg class="arrow" viewBox="0 0 16 16"><path d="M2 8h11M8.5 3.5L13 8l-4.5 4.5" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const RAZE = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3.2 15.2l7-7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M8.3 3.1l6.6 6.6-2.4 2.4-6.6-6.6z" fill="currentColor"/></svg>';
const WARN = '<svg viewBox="0 0 18 18"><path d="M9 1.8l7.6 13.7H1.4z" fill="#c8432e" stroke="#8f2618" stroke-width="1" stroke-linejoin="round"/><path d="M9 6.5v4.3" stroke="#fff3d6" stroke-width="1.8" stroke-linecap="round"/><circle cx="9" cy="13.1" r="1" fill="#fff3d6"/></svg>';
const BANNER = '<svg viewBox="0 0 24 24"><path d="M6 3v19" stroke="#f1dfb4" stroke-width="2" stroke-linecap="round"/><path d="M7 4h12l-3 4 3 4H7z" fill="#f6cf5c"/></svg>';

// build-menu tabs: a painted colour and a little emblem each
const TAB_STYLE = { Basics: ['#4f9440', 'plank'], Food: ['#d48a1c', 'bread'], Mining: ['#5f6f8c', 'goldore'], Workshops: ['#b9552a', 'sword'], Town: ['#2f62b8', null], Castle: ['#77808c', 'stone'] };
const TAB_FALLBACK = ['#4f9440', '#d48a1c', '#5f6f8c', '#b9552a', '#2f62b8', '#7a3a8a'];
const GROUP_TITLES = { Building: 'Building materials' };
const SEAM_LOOK = { coal: 'black', iron: 'rust-red', gold: 'yellow' };

export function initUI({ world, onTool, onTime, onUnitScale, onSpeed, onGraphics, onGraphicsAuto, audio }) {
  let tool = null;
  let selected = null;
  let P = STYLE.pal;
  const GROUPS = world.buildGroups || BUILD_GROUPS; // a level may offer only some of the buildings

  // ------------------------------------------------------------ workshop ----
  // time of day, villager size, sound: demo tooling, kept apart from the game HUD

  $('time').oninput = (e) => onTime(+e.target.value);
  $('uscale').oninput = (e) => onUnitScale(+e.target.value);

  const soundEl = $('sound');
  const toggle = (label, ico, get, set) => {
    const b = document.createElement('button');
    b.innerHTML = `${ico}${label}`;
    const paint = () => { b.classList.toggle('on', get()); b.setAttribute('aria-pressed', get()); };
    b.onclick = () => { audio.start(); set(!get()); paint(); };
    paint();
    soundEl.append(b);
  };
  toggle('Effects', SPEAKER, () => audio.on, (v) => audio.setOn(v));
  toggle('Music', NOTE, () => audio.musicOn, (v) => audio.setMusic(v));
  $('volume').value = audio.volume;
  $('volume').oninput = (e) => audio.setVolume(+e.target.value);
  // graphics: four sliders (quality.js), the top of each the game as it is meant to look. Left alone, the game sets
  // them for itself and says which of its presets it is on; once one is moved they are the player's, until
  // "Auto" hands them back.
  const gfxEl = $('gfx'), sliders = {};
  for (const S of SLIDERS) {
    const row = document.createElement('label');
    row.title = S.title;
    row.innerHTML = `<span>${S.name}</span><input type="range" min="1" max="${S.steps.length}" step="1" /><output></output>`;
    const input = row.querySelector('input'), out = row.querySelector('output');
    input.oninput = () => { out.textContent = S.steps[input.value - 1]; onGraphics?.(S.key, +input.value); };
    sliders[S.key] = { S, input, out };
    gfxEl.append(row);
  }
  // `preset`: the name of the one the game is on, if it is the game choosing; `reset`: whether there is anything
  // for "Auto" to undo (the player's own settings, or a step down the game took and has kept to since)
  const setGraphics = (set, preset, reset) => {
    for (const { S, input, out } of Object.values(sliders)) { input.value = set[S.key]; out.textContent = S.steps[set[S.key] - 1]; }
    $('gfxname').textContent = preset ? `Auto: ${preset}` : 'Custom';
    $('gfxauto').hidden = !reset;
  };
  $('gfxauto').onclick = () => onGraphicsAuto?.();

  // two keys on the top bar open and close the options and the controls card. Both start closed, every time.
  const drawer = (btn, panel) => {
    const paint = (open) => { panel.hidden = !open; btn.classList.toggle('on', open); btn.setAttribute('aria-expanded', open); };
    paint(false);
    btn.onclick = () => paint(panel.hidden);
  };
  $('workbtn').title = document.body.classList.contains('level') ? 'Options: sound, graphics, and the way back to the menu' : 'Workshop: sound, graphics and demo tools';
  drawer($('workbtn'), $('stylepanel'));
  drawer($('helpbtn'), $('help'));
  // (where there are walls to lay, the card of controls says how)
  if (GROUPS.some(([, list]) => list.includes('wall'))) [...$('help').children].find((d) => /road/.test(d.textContent))?.insertAdjacentHTML('afterend', '<div><kbd>V</kbd> wall <small>(drag a run)</small></div>');
  if (GROUPS.some(([, list]) => list.includes('shipyard'))) $('help').insertAdjacentHTML('beforeend',
    '<div><kbd>L</kbd> put soldiers ashore</div><div><kbd>G</kbd> sail home for repairs</div>');
  if (GROUPS.some(([, list]) => list.includes('dragonfarm'))) $('help').insertAdjacentHTML('beforeend',
    '<div><kbd>Y</kbd> follow rider</div><div><kbd>G</kbd> fly home to heal</div>');

  // a clicked button should not keep the keyboard: Space is pause
  $('hud').addEventListener('click', (e) => { if (e.detail) e.target.closest('button')?.blur(); });

  // --------------------------------------------------------------- speed ----

  const speeds = $('speeds');
  for (const [v, title, ico] of SPEED_ICONS) {
    const b = document.createElement('button');
    b.innerHTML = ico;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.dataset.v = v;
    b.onclick = () => onSpeed(v);
    speeds.append(b);
  }

  // ---------------------------------------------------------- build menu ----
  // the road, then one tab of buildings at a time; what a thing is and costs shows on hover

  const bar = $('buildbar');
  const tip = $('tip');
  const free = (r) => (world.stock[r] || 0) - (world.stockRes[r] || 0);
  const costHtml = (cost, live) => `<span class="cost">${Object.entries(cost).map(([r, n]) =>
    `<i${live ? ` data-need="${r}:${n}"` : ''} title="${rName(r)}">${n}${rIcon(r, P)}</i>`).join('')}</span>`;
  const showTip = (html) => { tip.innerHTML = html; tip.classList.add('show'); };
  let group = 0;

  function renderBar() {
    bar.innerHTML = '';
    if (!GROUPS.length) return; // (a level with nothing to build)
    const tabs = document.createElement('div');
    tabs.className = 'tabs'; // the kinds of building: short boards stacked above the buildings
    GROUPS.forEach(([name], i) => {
      const [colour, emblem] = TAB_STYLE[name] || [TAB_FALLBACK[i % TAB_FALLBACK.length], null];
      const t = document.createElement('button');
      t.innerHTML = `${emblem ? rIcon(emblem, P) : BANNER}${name}`;
      t.style.setProperty('--c', colour);
      t.className = i === group ? 'btn-wood on' : 'btn-wood';
      t.onclick = () => { group = i; audio.play('click'); renderBar(); };
      tabs.append(t);
    });
    const rowEl = document.createElement('div');
    rowEl.className = 'items wood';
    const add = (key, name, cost, hover, extra = '', pic = key) => {
      const b = document.createElement('button');
      b.dataset.tool = key;
      b.innerHTML = `${bIcon(pic, P)}<span class="nm">${name}</span>${cost}${extra}`;
      b.onclick = () => onTool(tool === key ? null : key);
      b.onmouseenter = () => showTip(hover);
      b.onmouseleave = showToolTip;
      if (tool === key) b.classList.add('on');
      rowEl.append(b);
    };
    for (const key of GROUPS[group][1]) {
      const d = BUILDINGS[key];
      add(key, d.short || d.name, costHtml(d.cost, true), `<b>${d.name}</b><span>${d.desc}${d.seam && world.seams ? ` Build it on a seam of ${d.seam}.` : ''}</span>${costHtml(d.cost)}${d.wall ? '<span>a tile</span>' : ''}`, key === 'wall' ? '<kbd class="key">V</kbd>' : '');
    }
    // the road is always the last tile, at the far right; the buildings of the open group fill in to its left
    const sep = document.createElement('div');
    sep.className = 'sep';
    rowEl.append(sep);
    add('road', 'Road', costHtml({ stone: 1 }, true),
      `<b>Road</b><span>Villagers walk faster on roads.</span>${costHtml({ stone: 1 })}<span>a tile</span>`, '<kbd class="key">R</kbd>');
    // and beside it the way to take a road up again (the picture is the road's, struck through: see style.css)
    add('unroad', 'Remove', '<span class="cost">road</span>',
      '<b>Remove road</b><span>Takes up a road, planned or paved. The stone set down for a planned one comes back.</span>', '', 'road');
    bar.append(tabs, rowEl);
    document.documentElement.style.setProperty('--build-h', `${bar.offsetHeight}px`); // the building panel sits above the menu, however tall it is
    paintCosts();
  }

  // what you are holding, and how to put it down
  let planN = 0, planErase = false; // a run of wall being dragged out: how many tiles of it can be laid (or pulled down)
  function showToolTip() {
    if (!tool) return tip.classList.remove('show');
    showTip(tool === 'road'
      ? '<b>Road</b><span>Drag across the ground to plan it</span><span><kbd>Shift</kbd> drag to remove · <kbd>Esc</kbd> done</span>'
      : tool === 'unroad' ? '<b>Remove road</b><span>Click a road, or drag along it, to take it up</span><span><kbd>Esc</kbd> done</span>'
      : BUILDINGS[tool].wall ? (planN ? `<b>${planErase ? 'Pull down' : BUILDINGS[tool].name}</b><span>${planN} ${planN === 1 ? 'tile' : 'tiles'}${planErase ? '' : ` · ${Object.entries(BUILDINGS[tool].cost).map(([r, n]) => `${planN * n} ${rName(r).toLowerCase()}`).join(', ')}`}</span><span>Let go to ${planErase ? 'pull it down' : 'lay it'}</span>`
        : `<b>${BUILDINGS[tool].name}</b><span>Drag from one end of the run to the other: straight, or slantwise</span><span><kbd>Shift</kbd> drag to pull wall down · <kbd>Esc</kbd> done</span>`)
      : BUILDINGS[tool].pier ? `<b>${BUILDINGS[tool].name}</b><span>Close by the sea, with deep water for its jetty and its slipway</span><span><kbd>Esc</kbd> cancel</span>`
      : BUILDINGS[tool].ring ? `<b>${BUILDINGS[tool].name}</b><span>On open ground, or set into a wall of yours that is already there</span><span><kbd>Shift</kbd> place more · <kbd>Esc</kbd> cancel</span>`
      : `<b>${BUILDINGS[tool].name}</b>${BUILDINGS[tool].seam && world.seams ? `<span>It must stand on a seam of ${BUILDINGS[tool].seam}: the ${SEAM_LOOK[BUILDINGS[tool].seam]} ground in the hills, shown in gold</span>` : ''}<span><kbd>Shift</kbd> place more · <kbd>Esc</kbd> cancel</span>`);
  }

  // costs you cannot cover yet show red (you may still plan the building)
  function paintCosts() {
    for (const el of bar.querySelectorAll('[data-need]')) {
      const [r, n] = el.dataset.need.split(':');
      el.classList.toggle('lack', free(r) < +n);
    }
  }

  // --------------------------------------------------------------- stores ----
  // Nothing on this board moves as the counts go up and down. On a level every good has its place from the
  // start, with room for three figures, and what there is none of is only drawn fainter. The demo town has
  // every good there is, too many for one line: there the building goods always show and each of the others
  // takes its place the first time there is some of it, and then keeps it.

  const seen = new Set();
  function renderStock() {
    // (a level with a long list of goods, like the second with its arms, is in the demo town's case: they cannot all have a place from the start)
    const all = !!world.resGroups && world.resGroups.reduce((n, g) => n + g[1].length, 0) <= 12;
    $('stock').classList.toggle('many', !all);
    $('stock').innerHTML = (world.resGroups || RES_GROUPS).map(([name, list], gi) =>
      `<div class="resgroup" data-group="${name}" title="${GROUP_TITLES[name] || name}">` + list.map((r) =>
        `<div class="res${gi && !all ? ' opt' : ''}" title="${rName(r)}">${rIcon(r, P)}<b data-res="${r}">0</b></div>`).join('') + '</div>').join('');
    paintStock(true);
  }
  function paintStock(force) {
    for (const el of $('stock').querySelectorAll('[data-res]')) {
      const r = el.dataset.res, n = world.stock[r] || 0;
      if (el.textContent !== String(n)) el.textContent = n;
      if (n) seen.add(r);
      el.parentNode.classList.toggle('zero', !n);
      el.parentNode.classList.toggle('unseen', !seen.has(r));
    }
    fitStock(force);
  }

  let stockSig = '';
  // The stores are one line for as long as they can be. If there are more kinds of goods than the window has
  // room for, the whole row is drawn a little smaller (down to half size). In a window too narrow even for
  // that they go on to a second line (a third, if it must be), at the largest size that keeps it to two, and
  // the board grows to hold them: nothing ever runs off its end.
  function fitStock(force) {
    const el = $('stock');
    const top = $('top'), bar = $('topbar'), status = $('status');
    // (the people counter beside it is part of the sum: when it grows, the stores have less room)
    const sig = [...el.querySelectorAll('[data-res]')].map((b) => (b.offsetParent ? b.textContent.length : 'x')).join('') + innerWidth + document.readyState + status.offsetWidth;
    if (sig === stockSig && !force) return hang();
    stockSig = sig;
    el.classList.remove('wrap');
    el.style.width = '';
    const size = (k) => el.style.setProperty('--fit', k.toFixed(3));
    size(1);
    const beside = getComputedStyle(top).flexWrap === 'nowrap' ? status.offsetWidth + 12 : 0;
    const room = top.clientWidth - beside - (bar.offsetWidth - el.offsetWidth) - 1;
    let fit = 1;
    for (let k = 0; k < 8 && el.scrollWidth > room && fit > 0.5; k++) { // (the figures keep their width, so it takes a few goes)
      fit = Math.max(0.5, fit * (room / el.scrollWidth) * 0.99);
      size(fit);
    }
    if (el.scrollWidth > room && room > 0) {
      const goods = [...el.querySelectorAll('.res')].filter((r) => r.offsetParent);
      const lines = () => new Set(goods.map((r) => r.offsetTop)).size;
      el.classList.add('wrap');
      el.style.width = `${room}px`;
      for (fit = 1; fit > 0.5 && (size(fit), lines() > 2); fit -= 0.1);
      if (fit <= 0.5) size(0.5);
      // a wrapped row keeps the full width it was offered: pull the board back in around the goods
      const left = el.getBoundingClientRect().left;
      el.style.width = `${Math.ceil(Math.max(...goods.map((r) => r.getBoundingClientRect().right)) - left)}px`;
    }
    hang();
  }
  // what hangs below the top boards (the goals, the drop-down panels, the Paused sign) follows them down
  let topH = 0;
  function hang() {
    const h = $('top').offsetHeight;
    if (h !== topH) document.documentElement.style.setProperty('--top-h', `${(topH = h)}px`);
  }
  window.addEventListener('resize', () => fitStock(true));

  // The stores are not up all the time: a key at the head of the board brings them out and puts them away
  // again. They start put away; how the player last left them is kept.
  function showStores(open, keep) {
    const btn = $('stockbtn');
    $('stock').hidden = !open;
    btn.classList.toggle('on', open);
    btn.setAttribute('aria-expanded', open);
    btn.title = open ? 'Hide the stores' : 'Show the stores';
    if (keep) try { localStorage.setItem('hv-stores', open ? '1' : '0'); } catch {}
    fitStock(true);
  }
  $('stockbtn').onclick = () => { audio?.play('click'); showStores($('stock').hidden, true); };
  { let open = false; try { open = localStorage.getItem('hv-stores') === '1'; } catch {} showStores(open); }

  // ---------------------------------------------------- selected building ----

  const icon = (r, cls = '') => `<span class="ico${cls}" title="${rName(r)}">${rIcon(r, P)}</span>`;
  const good = (r, n, of) => `<span class="good${n > 0 ? '' : ' zero'}" title="${rName(r)}">${rIcon(r, P)}<b>${n}</b>${of == null ? '' : `<small>/ ${of}</small>`}</span>`;
  const goods = (list, n, of) => `<div class="goods">${list.map((r) => good(r, n(r), of && of(r))).join('')}</div>`;
  const have = (r) => (r === 'horse' && world.horses ? world.horses() : free(r)); // horses wait at the stables, not in the store
  const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
  let trade = { give: 'stone', get: 'plank' };
  let lastInfo = '';

  let razeArm = null, razeT = 0; // the building whose Demolish button has been pressed once
  let pressing = false; // a pointer is down on the panel
  function renderInfo() {
    const el = $('info');
    const b = selected;
    el.hidden = !b;
    if (!b) { lastInfo = ''; return; }
    const d = b.def;
    let frac = null; // how far along the bar is; painted outside the markup so it can move without a rebuild
    let html = `<div class="wood"><div class="head"><span class="pic">${bIcon(b.type, P)}</span><h2>${d.name}</h2><button class="x" data-act="close" title="Close (Esc)" aria-label="Close"><svg viewBox="0 0 12 12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" d="M2 2l8 8M10 2l-8 8"/></svg></button></div><div class="body"><p>${d.desc}</p>`;
    if (b.cutOff > world.time) html += `<p class="warn">${WARN}<span>Carriers cannot find a way here. Clear the trees or build nearer the village.</span></p>`;
    // the enemy is at it (or has been): how much of it still stands
    if (b.hp !== undefined && b.hp < world.maxHp(b) - 1) html += `<p class="warn">${WARN}<span>${world.time - (b.hitT || 0) < 12 ? 'Under attack' : 'Being mended'}: ${Math.max(0, Math.round((b.hp / world.maxHp(b)) * 100))}% of it stands.${b === world.store ? ' If the storehouse burns, the village is lost.' : ''}</span></p>`;
    if (b.team) {
      html += `<div class="state wait">The enemy's</div>`;
      if (d.battery) html += kv('Its guns reach', `${Math.floor(d.shoot.range)} tiles`) + '<p class="note">They bear on ships alone. Soldiers who land beside it can take it from the shore.</p>';
      else if (d.tower) html += kv('Its archers reach', `${Math.floor((d.shoot || { range: 9 }).range)} tiles`);
    } else if (b.state === 'site') {
      frac = b.progress;
      html += `<h3>Under construction</h3><div class="bar"><i></i></div>` + goods(Object.keys(d.cost), (r) => b.delivered[r], (r) => d.cost[r]);
    } else if (b.type === 'storehouse') {
      for (const [name, list] of RES_GROUPS) {
        const have = list.filter((r) => world.stock[r] > 0);
        if (have.length) html += `<h3>${GROUP_TITLES[name] || name}</h3><div class="grid">${have.map((r) => good(r, world.stock[r])).join('')}</div>`;
      }
    } else {
      const ins = d.in || [], outs = Object.keys(b.out);
      if (d.accept && !d.engines && !d.nest && !d.ships && !d.quay) html += `<h3>${b.type === 'inn' ? 'Larder' : 'In stock'}</h3>` + goods(d.accept, (r) => b.inp[r]);
      if ((ins.length || outs.length) && !d.ships) {
        html += '<div class="flow">' +
          (ins.length ? `<div class="slot"><h3>Needs</h3>${goods(ins, (r) => b.inp[r])}</div>${ARROW}` : '') +
          (outs.length ? `<div class="slot"><h3>${ins.length ? 'Makes' : 'Ready'}</h3>${goods(outs, (r) => b.out[r])}</div>` : '') + '</div>';
      }
      if (d.in) { frac = b.work / (d.work || 7); html += '<div class="bar"><i></i></div>'; }
      if (d.worker && !d.nest) {
        let cls = '', text = 'Worker on the way', passed = false;
        if (b.staffed && (!d.in || b.active)) { cls = ' ok'; text = b.type === 'inn' ? 'Serving' : d.in ? 'Working' : 'At work'; }
        else if (b.staffed) {
          const miss = d.in.filter((r) => !(b.inp[r] > 0));
          cls = ' wait';
          text = miss.length ? `Waiting for ${miss.map((r) => icon(r)).join('')}` : 'Waiting for pick-up';
          // (it is being passed over: a workshop with an order to fill is brought the same thing first)
          passed = !world.ordered(b) && orderable(d).length > 0 && miss.some((r) => world.sought?.has(r));
        }
        html += `<div class="state${cls}">${text}</div>`;
        if (passed) html += '<p class="note">A workshop with an order to fill is being served first.</p>';
      }
      // the arms it makes can be asked for by number: those are made first, and it is brought what it works with first
      // (the panel stands on its bottom edge, so nothing below the buttons may change height as they are pressed)
      const arms = orderable(d);
      if (arms.length) {
        const step = (r, n, label, title, off) => `<button data-act="order" data-arg="${r}" data-n="${n}" title="${title}" aria-label="${title}" ${off ? 'disabled' : ''}>${label}</button>`;
        html += '<h3>Orders</h3><div class="orders">' + arms.map((r) => {
          const n = b.orders?.[r] || 0, pair = !d.outs && d.also;
          const name = pair ? `${rName(r)} and ${rName(d.also).toLowerCase()}` : rName(r);
          return `<div class="ord${n ? ' on' : ''}">${icon(r)}${pair ? icon(d.also) : ''}<span class="nm" title="${name}">${pair ? 'A set' : rName(r)}</span>` +
            step(r, -1, '−', 'Ask for one fewer (Shift: five)', !n) + `<b>${n}</b>` +
            step(r, 1, '+', 'Ask for one more (Shift: five)', n >= MAX_ORDER) + '</div>';
        }).join('') + '</div><p class="note">Whatever is asked for is made and supplied first.</p>';
      }
      if (d.tower && d.shoot) html += kv(d.battery ? 'Its guns reach' : 'Its archers reach', `${Math.floor(d.shoot.range)} tiles`);
      if (d.ring || d.keep) html += kv('Strength', `${Math.round(b.hp ?? world.maxHp(b))} / ${world.maxHp(b)}`);
      if (d.tax) {
        frac = b.work / d.tax;
        html += `<div class="bar"><i></i></div><div class="state${b.walled ? ' ok' : ' wait'}">${b.walled ? 'Behind closed walls: dues come in twice as fast' : 'Not walled in: close a ring of walls round it to double its dues'}</div>` + kv(`${icon('gold')}Dues gathered`, world.taxed || 0);
      }
      if (d.heal) html += kv('Soldiers mend faster within', `${Math.floor(d.heal)} tiles`);
      if (b.type === 'farm') html += kv('Ripe fields', `${b.fields.filter((f) => f.stage === 'ripe').length} / ${b.fields.length}`);
      if (b.type === 'inn') html += kv('Meals served', world.meals);
      if (d.train) {
        html += kv(`${icon('gold')}Gold in store`, free('gold')) + '<div class="acts two">' + d.train.map((k) =>
          `<button class="act unit" data-act="train" data-arg="${k}" title="Train a ${k} for 1 gold" ${free('gold') < 1 ? 'disabled' : ''}>${uIcon(k, P)}<span class="nm">${cap(k)}</span><span class="cost">1${icon('gold')}</span></button>`).join('') + '</div>' +
          // those not needed any more can be sent away again, down to the last one of each
          '<div class="acts two">' + d.train.map((k) =>
          `<button class="send" data-act="dismiss" data-arg="${k}" title="Send a ${k} away: the idlest one goes, and the gold is not given back" ${world.canDismiss(k) ? '' : 'disabled'}>Dismiss one <small>of ${world.units.filter((u) => u.kind === k && u.team !== 1 && !u.dead).length}</small></button>`).join('') + '</div>';
      }
      if (d.recruit) {
        html += '<h3>Recruit</h3><div class="acts">' + Object.entries(SOLDIERS).filter(([k]) => !world.soldierKinds || world.soldierKinds.includes(k)).map(([k, s]) => {
          const kit = Object.keys(s.kit).map((r) => `<span class="ico${have(r) < s.kit[r] ? ' lack' : ''}" title="${rName(r)}: ${have(r)} ${r === 'horse' ? 'at the stables' : 'in store'}">${rIcon(r, P)}</span>`).join('');
          // how many of them what is in store would equip: as many as there are of whichever piece of the kit is shortest
          const can = Math.max(0, Math.min(...Object.entries(s.kit).map(([r, n]) => Math.floor(have(r) / n))));
          return `<button class="act soldier" data-act="recruit" data-arg="${k}" title="${SOLDIER_NOTES[k] || ''}" ${world.canRecruit(k) ? '' : 'disabled'}>${uIcon(k, P)}<span class="nm"><span>${s.name}</span>${soldierStats(k)}</span><span class="kit">${kit}</span><span class="can${can ? '' : ' none'}" title="${can ? `There are arms in store for ${can} of them` : 'There are not the arms in store for one'}">×${can}</span><span class="seal">+</span></button>`;
        }).join('') + '</div>';
      }
      if (d.nest) {
        const stage = nestStage(b), cost = CLUTCH.cost;
        const time = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
        if (stage === 'empty') {
          const kit = Object.entries(cost).map(([r, n]) => `<span class="ico" title="${n} ${rName(r).toLowerCase()}"><b>${n}</b>${rIcon(r, P)}</span>`).join('');
          const supplied = Object.entries(cost).every(([r, n]) => b.inp[r] >= n);
          html += `<h3>${supplied ? 'All supplies ready' : 'Empty nest'}</h3><div class="acts">` +
            `<button class="act soldier engine" data-act="dragon" data-arg="raise">${uIcon('dragon', P, 0)}<span class="nm"><span>Raise dragon</span><span class="use">Hatch in ${time(CLUTCH.hatch)} · Grow in ${time(CLUTCH.grow)}</span></span><span class="kit">${kit}</span></button></div>`;
        } else if (stage === 'supplies') {
          const waiting = !b.staffed ? 'Waiting for the groom' : d.accept.some((r) => b.inp[r] < cost[r]) ? 'Waiting for deliveries' : 'Ready to incubate';
          html += '<h3>Supplies for one egg</h3>' + goods(d.accept, (r) => b.inp[r], (r) => cost[r]) +
            `<div class="state wait">${waiting}</div><button class="send" data-act="dragon" data-arg="cancel">Call it off</button>`;
        } else {
          const egg = stage === 'egg', age = egg ? b.work : b.work - CLUTCH.hatch, duration = egg ? CLUTCH.hatch : CLUTCH.grow;
          frac = age / duration;
          html += `<h3>${egg ? 'Incubating the egg' : 'Raising the hatchling'}</h3><div class="bar"><i></i></div>` +
            `<div class="state ${b.active ? 'ok' : 'wait'}">${b.active ? (egg ? 'Hatches' : 'Rider takes wing') + ' in ' + time(Math.ceil(duration - age)) : 'Waiting for the groom'}</div>`;
        }
        html += '<p class="note">Dragons can fly over walls. Watch for bows, crossbows and towers. Select a rider and press G to fly home and heal.</p>';
      }
      if (d.engines) {
        // the siege workshop: one engine at a time, brought its planks and iron as a building site is
        if (!world.battle || world.scenario === 'town') html += '<p class="note">There is nobody here to lay siege to.</p>';
        else {
          if (b.making) {
            const cost = ENGINES[b.making].cost, short = Object.keys(world.engineLacks(b)).length > 0;
            // (the bar is the whole job: the first half of it fills as the planks and iron are brought, the second as the engine is built)
            const need = Object.values(cost).reduce((a, n) => a + n, 0), got = Object.entries(cost).reduce((a, [r, n]) => a + Math.min(b.inp[r] || 0, n), 0);
            frac = 0.5 * (got / need) + 0.5 * (b.work / ENGINES[b.making].time);
            html += `<h3>Building a ${ENGINES[b.making].name.toLowerCase()}</h3>` + goods(Object.keys(cost), (r) => Math.min(b.inp[r], cost[r]), (r) => cost[r]) +
              `<div class="bar"><i></i></div><div class="state${short ? ' wait' : ' ok'}">${short ? 'Waiting for planks and iron' : b.staffed ? 'At work on it' : 'Waiting for the carpenter'}</div>`;
          }
          html += '<h3>Siege engines</h3><div class="acts">' + Object.entries(ENGINES).map(([k, e]) => {
            // (what each is for is written on it: there is nothing else in the game to say, and the two are not alike)
            const kit = Object.entries(e.cost).map(([r, n]) => `<span class="ico" title="${n} ${rName(r).toLowerCase()}"><b>${n}</b>${rIcon(r, P)}</span>`).join('');
            const use = k === 'catapult' ? 'Knocks down <b>towers and walls</b>.' : 'Bring up to <b>gates and walls</b> to break them.';
            return `<button class="act soldier engine" data-act="engine" data-arg="${k}" ${b.making ? 'disabled' : ''}>${uIcon(k, P)}<span class="nm"><span>${e.name}</span><span class="use">${use}</span></span><span class="kit">${kit}</span></button>`;
          }).join('') + '</div>' + (b.making && !b.work ? '<button class="send" data-act="engine" data-arg="">Call it off</button>' : '');
        }
      }
      if (d.ships) {
        // the shipyard: one hull on the slip at a time, brought her planks and iron as an engine is
        const job = SHIPS[b.making], short = job && Object.keys(world.engineLacks(b)).length > 0;
        if (job) {
          const need = Object.values(job.cost).reduce((a, n) => a + n, 0), got = Object.entries(job.cost).reduce((a, [r, n]) => a + Math.min(b.inp[r] || 0, n), 0);
          frac = 0.4 * (got / need) + 0.6 * (b.work / job.time);
          html += `<h3>Building a ${job.name.toLowerCase()}</h3>` + goods(Object.keys(job.cost), (r) => Math.min(b.inp[r], job.cost[r]), (r) => job.cost[r]) +
            `<div class="bar"><i></i></div><div class="state${short ? ' wait' : ' ok'}">${short ? `Waiting for ${Object.keys(world.engineLacks(b)).map((r) => icon(r)).join('')}` : b.staffed ? 'She is on the slip' : 'Waiting for the shipwright'}</div>`;
        }
        html += '<h3>Ships</h3><div class="acts">' + Object.entries(SHIPS).map(([k, e]) => {
          const kit = Object.entries(e.cost).map(([r, n]) => `<span class="ico${!job && free(r) + (b.inp[r] || 0) < n ? ' lack' : ''}" title="${n} ${rName(r).toLowerCase()}"><b>${n}</b>${rIcon(r, P)}</span>`).join('');
          return `<button class="act soldier engine ship" data-act="ship" data-arg="${k}" title="Lay down a ${e.name.toLowerCase()}: ${e.time} seconds' work once the timber is here" ${job ? 'disabled' : ''}>${uIcon(k, P, 0)}<span class="nm"><span>${e.name}</span><span class="use">${SHIP_NOTES[k]}</span></span><span class="kit">${kit}</span></button>`;
        }).join('') + '</div>' + (job && !b.work ? '<button class="send" data-act="ship" data-arg="">Call it off</button>' : '');
        const landed = Object.keys(b.out).filter((r) => b.out[r] > 0);
        if (landed.length) html += '<h3>Landed on the jetty</h3>' + goods(landed, (r) => b.out[r]);
        html += '<p class="note">Ships that lie by it are repaired.</p>';
      }
      if (d.quay) {
        const here = Object.keys(b.inp).filter((r) => b.inp[r] > 0);
        html += here.length ? '<h3>Waiting for a ship</h3><div class="grid">' + here.map((r) => good(r, b.inp[r])).join('') + '</div>' : '<div class="state wait">Nothing is waiting here yet</div>';
        html += '<p class="note">Choose a cog, then click here: she carries the goods home, and comes back for more.</p>';
      }
      if (d.trade) {
        const opts = (sel) => RES.filter((r) => r !== 'horse').map((r) => `<option value="${r}"${r === sel ? ' selected' : ''}>${rName(r)}</option>`).join('');
        const ok = free(trade.give) >= 10 && trade.give !== trade.get;
        html += `<div class="trade"><span>Give <b>10</b></span>${icon(trade.give)}<select data-sel="give" aria-label="Give">${opts(trade.give)}</select></div>` +
          `<div class="trade"><span>Get <b>5</b></span>${icon(trade.get)}<select data-sel="get" aria-label="Get">${opts(trade.get)}</select></div>` +
          `<button class="act primary btn-wood paint" data-act="trade" ${ok ? '' : 'disabled'}>Trade <small>${free(trade.give)} ${rName(trade.give).toLowerCase()} in store</small></button>`;
      }
    }
    // pulling it down: asked for twice, so a slip of the hand costs nothing
    if (world.canDemolish(b) && !b.team) {
      const sure = razeArm === b;
      html += `<button class="raze${sure ? ' sure' : ''}" data-act="raze" title="${b.state === 'site' ? 'Give up this building site' : 'Pull this building down'}: half its timber and stone come back">${RAZE}${sure ? 'Pull it down?' : 'Demolish'}</button>`;
    }
    html += '</div></div>';
    // leave the buttons alone unless something changed; and while one of them is being pressed, whatever has
    // changed: a button made anew between the press and the release never hears the click (at the faster speeds
    // a working building's panel changes several times a second, and Demolish and the rest missed as often as not)
    if (html !== lastInfo && !(pressing && lastInfo)) {
      lastInfo = html;
      el.innerHTML = html;
    }
    const fill = el.querySelector('.bar i');
    if (fill && frac != null) fill.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
  }

  $('info').addEventListener('pointerdown', () => { pressing = true; });
  for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, () => { pressing = false; }, true);
  $('info').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled || !selected) return;
    const { act, arg } = btn.dataset;
    if (act === 'close') return void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); // the game's own way out
    if (act === 'raze') {
      clearTimeout(razeT);
      if (razeArm !== selected) {
        razeArm = selected;
        razeT = setTimeout(() => { razeArm = null; renderInfo(); }, 3500);
        return void renderInfo();
      }
      razeArm = null;
      world.demolish(selected);
      return void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); // nothing is chosen any more
    }
    if (act === 'order') world.order(selected, arg, +btn.dataset.n * (e.shiftKey ? 5 : 1));
    else if (act === 'train') world.train(selected, arg);
    else if (act === 'dismiss') world.dismiss(arg);
    else if (act === 'recruit') world.recruit(selected, arg);
    else if (act === 'trade') world.trade(selected, trade.give, trade.get);
    else if (act === 'engine') world.buildEngine(selected, arg);
    else if (act === 'ship') world.buildShip(selected, arg);
    else if (act === 'dragon') world.raiseDragon(selected, arg === 'raise');
    renderInfo();
  });
  $('info').addEventListener('change', (e) => {
    const sel = e.target.dataset.sel;
    if (sel) { trade = { ...trade, [sel]: e.target.value }; renderInfo(); }
  });

  renderBar();
  renderStock();
  let popHtml = '';

  return {
    setGraphics,
    has: (key) => GROUPS.some(([, list]) => list.includes(key)), // is this something the level lets you build?
    setPlan(n, erase = false) { if (n !== planN || erase !== planErase) { planN = n; planErase = erase; showToolTip(); } },
    setTool(t) {
      tool = t;
      // a building picked some other way (a hotkey, say) brings its own tab forward
      const g = GROUPS.findIndex(([, list]) => list.includes(t));
      if (g >= 0 && g !== group) { group = g; renderBar(); }
      for (const b of bar.querySelectorAll('.items button')) b.classList.toggle('on', b.dataset.tool === t);
      showToolTip();
    },
    setStyle(key) {
      P = STYLES[key].pal;
      $('time').value = STYLES[key].time;
      renderBar();
      renderStock();
      lastInfo = popHtml = '';
    },
    setSpeed(v) {
      for (const b of speeds.children) b.classList.toggle('on', +b.dataset.v === v);
      document.body.classList.toggle('paused', !v);
    },
    select(b) { if (b !== selected) razeArm = null; selected = b; renderInfo(); },
    update() {
      paintStock();
      paintCosts();
      const own = world.units.filter((u) => !u.dead && u.team !== 1 && !isShip(u.kind)); // the enemy's men are not ours to count
      for (const u of world.units) if (!u.team && u.aboard) for (const g of u.aboard) own.push(...g.units.map(() => ({ kind: g.kind }))); // (and those at sea are)
      const count = (f) => own.filter(f).length;
      const carriers = count((u) => u.kind === 'carrier'), builders = count((u) => u.kind === 'builder'), soldiers = count((u) => SOLDIER_KINDS.includes(u.kind) || !!ENGINES[u.kind] || STATS[u.kind]?.flying);
      const chip = (k, name, n) => `<span class="chip" title="${name}">${uIcon(k, P)}<b>${n}</b></span>`;
      const pop = chip('carrier', 'Carriers', carriers) + chip('builder', 'Builders', builders) +
        chip('worker', 'Workers', own.length - carriers - builders - soldiers) + chip('soldier', 'Soldiers', soldiers);
      if (pop !== popHtml) $('pop').innerHTML = popHtml = pop;
      if (selected) renderInfo();
    },
  };
}
