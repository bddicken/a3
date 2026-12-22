// Saving a level in the browser's own storage, so that a reload (or tomorrow) picks up where the
// player left off.
//
// The world is a web of plain objects that point at one another (a carrier's task names a building,
// the building its worker, a field its farm), so it is written out as a numbered list of objects with
// the pointers between them kept as numbers, and put back together the same way. That copes with
// whatever the world holds without this file having to know its every field. What is left out:
//   - anything whose name starts with an underscore: scratch space, and marks the picture leaves on things
//   - functions (the dice and the noise the land was made from: a fresh world brings its own)
//   - a building's `def`, which is looked up again by its type
import { BUILDINGS } from './world.js';

// Raise this whenever the world changes shape in a way an old save would not survive: older saves are then dropped.
export const SAVE_VERSION = 1;

const TYPED = { Float32Array, Uint8Array, Int16Array, Int32Array, Uint16Array, Uint32Array, Float64Array, Int8Array };

function bytesToText(view) {
  const b = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

function textToTyped(name, text) {
  const s = atob(text), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new TYPED[name](b.buffer);
}

// Everything reachable from `root`, as a list: [kind, contents]. A pointer to another object is { r: its number }.
function pack(root) {
  const ids = new Map(), list = [];
  const enc = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : { n: String(v) };
    if (v === null || typeof v !== 'object') return typeof v === 'function' || v === undefined ? null : v;
    let id = ids.get(v);
    if (id !== undefined) return { r: id };
    id = list.length;
    ids.set(v, id);
    list.push(null);
    if (ArrayBuffer.isView(v)) list[id] = ['t', v.constructor.name, bytesToText(v)];
    else if (v instanceof Map) list[id] = ['m', [...v].map(([k, x]) => [enc(k), enc(x)])];
    else if (v instanceof Set) list[id] = ['s', [...v].map(enc)];
    else if (Array.isArray(v)) list[id] = ['a', v.map(enc)];
    else {
      const o = {};
      for (const k of Object.keys(v)) {
        const x = v[k];
        if (k[0] === '_' || typeof x === 'function' || x === undefined) continue;
        if (k === 'def' && BUILDINGS[v.type] === x) continue; // looked up again by type
        if (x && typeof x === 'object' && !ArrayBuffer.isView(x) && !(x instanceof Map) && !(x instanceof Set) && !Array.isArray(x)) {
          const p = Object.getPrototypeOf(x);
          if (p !== Object.prototype && p !== null) continue; // an instance of some class: not ours to keep
        }
        o[k] = enc(x);
      }
      list[id] = ['o', o];
    }
    return { r: id };
  };
  enc(root);
  return list;
}

function unpack(list) {
  const objs = list.map(([kind, a, b]) => kind === 't' ? textToTyped(a, b) : kind === 'm' ? new Map() : kind === 's' ? new Set() : kind === 'a' ? [] : {});
  const dec = (v) => (v && typeof v === 'object' ? ('r' in v ? objs[v.r] : Number(v.n)) : v);
  list.forEach(([kind, a], i) => {
    const o = objs[i];
    if (kind === 'm') for (const [k, x] of a) o.set(dec(k), dec(x));
    else if (kind === 's') for (const x of a) o.add(dec(x));
    else if (kind === 'a') for (const x of a) o.push(dec(x));
    else if (kind === 'o') {
      for (const k of Object.keys(a)) o[k] = dec(a[k]);
      if (o.type && BUILDINGS[o.type] && 'ex' in o) o.def = BUILDINGS[o.type];
    }
  });
  return objs[0];
}

// The world's state and whatever else goes with it (`extra`: the camera, the goals met), as text.
export function saveText(world, extra = {}) {
  const state = {};
  for (const k of Object.keys(world)) {
    if (k[0] === '_' || k === 'events' || k === 'removed' || typeof world[k] === 'function') continue;
    state[k] = world[k];
  }
  if (world.battle) state.battle = world.battle.keep(); // the soldiers' squads and orders, where a level has an enemy
  return JSON.stringify({ v: SAVE_VERSION, scenario: world.scenario, rev: world._def?.rev || 0, at: Date.now(), extra, world: pack(state) });
}

// Put a freshly made world of the same scenario back as it was saved. Returns the `extra` that was saved
// with it, or null if the text is not a save that can be used (the world is then untouched).
export function loadText(world, text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (!data || data.v !== SAVE_VERSION || data.scenario !== world.scenario || !Array.isArray(data.world)) return null;
  if ((data.rev || 0) !== (world._def?.rev || 0)) return null; // the level's map has been redrawn since: the old game does not fit it
  const state = unpack(data.world);
  for (const b of state.buildings) if (!b.def) return null; // a kind of building this version no longer has
  const fight = state.battle;
  delete state.battle;
  if (!!fight !== !!world.battle) return null;
  if (!!state.seen !== !!world.seen) return null; // saved before this level had its fog of war: the land itself was different then
  // (what can be built, which goods are shown and which soldiers trained belong to the level, not to the game that
  // was saved: a level whose menu has been put right since is put right for a game already begun)
  const menu = { buildGroups: world.buildGroups, resGroups: world.resGroups, soldierKinds: world.soldierKinds };
  Object.assign(world, state, menu);
  world._byId = world._chart = null; world.side = 0; // (who stands where is looked up afresh, and so are the jetties on the chart of the sea)
  if (fight) world.battle.restore(fight);
  world.events.length = 0;
  if (world.removed) world.removed.length = 0;
  world.groundDirty = world.terrainDirty = true;
  return data.extra || {};
}

export function saveGame(key, world, extra) {
  try { localStorage.setItem(key, saveText(world, extra)); return true; } catch { return false; } // storage full or shut off: play on unsaved
}

export function hasGame(key) {
  try { return !!localStorage.getItem(key); } catch { return false; }
}

export function clearGame(key) {
  try { localStorage.removeItem(key); } catch {}
}

// Makes the world for `key`: the saved one if there is a good save, else a fresh one. `make()` builds a
// fresh world. A save that will not load, or that falls over when the world is run, is thrown away.
export function openGame(key, make) {
  let text = null;
  try { text = localStorage.getItem(key); } catch {}
  if (text) {
    try {
      const world = make(), extra = loadText(world, text);
      if (extra) {
        // (a trial run on a second copy, so that a save that breaks the game cannot lock the player out of it)
        const trial = make();
        loadText(trial, text);
        for (let i = 0; i < 40; i++) trial.update(0.05);
        return { world, extra, resumed: true };
      }
    } catch (e) { console.warn('saved game could not be loaded', e); }
    clearGame(key);
  }
  return { world: make(), extra: {}, resumed: false };
}
