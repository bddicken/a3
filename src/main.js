import * as THREE from 'three';
import { World, N, BUILDINGS } from './world.js';
import { View } from './view.js';
import { initUI } from './ui.js';
import { DEFAULT_STYLE } from './styles.js';
import { setupRenderer, createComposer, setClearDistance } from './lighting.js';
import { loadScans } from './scans.js';
import { GameAudio } from './audio.js';
import { initBattleUI } from './battle-ui.js';
import { STATS } from './battle.js';
import { fireAim } from './dragons.js';
import { isShip } from './hulls.js';
import { pierFor, underPier } from './sea.js';
import { LEVELS, initCampaign } from './campaign.js';
import { initIcons, iconsReady, rushIcons } from './icons.js';
import { PRESETS, BEST, fromPreset, tidy, resolve } from './quality.js';
import { openGame, saveGame, clearGame, hasGame } from './save.js';
import { waitFor, allAsked, loadingNow } from './loading.js';
import { artReady } from './ui-relief.js';

// The game opens on its title menu, with a level waiting behind it: the one last played, or the first
// (?level=2 goes straight into that level). ?demo=town is the finished demo village with its castle and ?demo=battle the battle sandbox.
const QUERY = new URLSearchParams(location.search);
const DEMO = QUERY.get('demo');
const BATTLE = DEMO === 'battle';
const SANDBOX = { siege: 'siege' }[DEMO] || null; // the siege sandbox (levels.js: DEMOS)
// A level is kept in the browser's storage as it is played and picked up again on the next visit
// (the demos are not; ?slot=name keeps saves and wins of its own, apart from the player's).
const SLOT = (QUERY.get('slot') || '').replace(/[^a-z0-9]/gi, '');
const saveKey = (L) => `hv-save-${L.scenario}${SLOT ? `-${SLOT}` : ''}`;
const wonKey = (L) => `${saveKey(L)}-won`;
const LAST_KEY = `hv-level${SLOT ? `-${SLOT}` : ''}`;
const levelLink = (L) => `./?level=${L.id}${SLOT ? `&slot=${SLOT}` : ''}`;
// What the player has of each level: a game in progress (`saved`) and a win (`won`). Every level is open from the
// start, to be played in any order; the menu only shows which are beaten.
function levelStatus(L) {
  let won = false;
  try { won = !!localStorage.getItem(wonKey(L)); } catch {}
  return { saved: hasGame(saveKey(L)), won };
}
let lastLevel = 1;
try { lastLevel = localStorage.getItem(LAST_KEY) || 1; } catch {}
if (!LEVELS[lastLevel]) lastLevel = 1;
const LEVEL = DEMO ? null : LEVELS[QUERY.get('level')] || LEVELS[lastLevel];
const MENU = !!LEVEL && !LEVELS[QUERY.get('level')];
document.body.classList.toggle('battle', BATTLE);
document.body.classList.toggle('level', !!LEVEL);
document.body.classList.toggle('menu', MENU);
document.body.classList.toggle('march', !!LEVEL?.march || DEMO === 'siege'); // a level with soldiers and no village: nothing to build, nothing in store

// The loading screen is up from the start (index.html) and stays until all of this has arrived: the interface's
// wood and stone, the world's textures, the first few pictures of the world, the pictures on the buttons, the menu's sign.
waitFor(artReady, 'interface');
await waitFor(loadScans(), 'textures'); // photoscanned textures, if present, before any material is built

const canvas = document.getElementById('game');
const renderer = setupRenderer(canvas);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 1, 4000);
const post = createComposer(renderer, scene, camera, { aoRadius: 0.7, aoIntensity: 2.6 });

const makeWorld = () => new World(11, { scenario: BATTLE ? 'battle' : SANDBOX ? SANDBOX : LEVEL ? LEVEL.scenario : 'town' });
const SAVE_KEY = LEVEL ? saveKey(LEVEL) : null;
const opened = SAVE_KEY ? openGame(SAVE_KEY, makeWorld) : { world: makeWorld(), extra: {}, resumed: false };
const world = opened.world;
const savedCam = opened.resumed && opened.extra.cam ? opened.extra.cam : null;
const view = new View(world, scene, renderer);
view.warmLater = (what) => post.warmLater(what); // (shaders for what fades from one model to another: see fade.js)
view.camera = camera; // (it draws only what this camera can see)
// How flat the camera may lie. Under fog of war the sky must stay out of the frame (it is the one thing the dark
// cannot cover), so the top of the picture may not rise to the horizon: half the lens's 30 degrees, and a little over.
// (ten degrees are kept back at either end: the camera neither lies as flat as it could, nor looks as nearly straight down)
const TEN = Math.PI / 18, MIN_PITCH = (world.seen ? 0.32 : 0.2) + TEN, MAX_PITCH = 1.25 - TEN;
initIcons({ renderer, scene, model: (type) => view.model(type), keys: Object.keys(BUILDINGS) }); // the HUD's building pictures are drawn from the models
rushIcons(true); // (nothing to keep smooth while the loading screen is up)
const audio = new GameAudio();
view.sound = (name, x, z, o) => audio.play(name, x, z, o);
// browsers hold sound back until the first click or key press
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => audio.start(), { capture: true });

// ---------------------------------------------------------------- camera ----

const cam = BATTLE ? { tx: 32, tz: 33.5, yaw: 0.3, pitch: 0.67, dist: 46 } : SANDBOX ? { ...world._def.cam } : MENU ? { ...LEVEL.menuCam } : LEVEL ? { ...(savedCam || LEVEL.cam) } : { tx: 32, tz: 30.5, yaw: 0.36, pitch: 0.59, dist: 44 }; // (the demo village, with its castle at the head of it)
// The view turns an eighth of a turn either way from straight up the map (yaw 0, looking north) and no further, so
// the map always has the same side up. (The title menu's slow turn is let alone.)
const YAW_SWING = Math.PI / 4;
const clampYaw = (y) => Math.max(-YAW_SWING, Math.min(YAW_SWING, Math.atan2(Math.sin(y), Math.cos(y))));
if (!MENU) cam.yaw = clampYaw(cam.yaw); // (a camera saved before the limit)
const camGoal = { ...cam };
let flightLift = 0, flightZoom = 0, tracking = null;
const angle = (radians) => Math.atan2(Math.sin(radians), Math.cos(radians));
// Track the rider over one shoulder. A side view keeps the target and the
// fire in the same shot, clear of the near wing. The player can orbit freely
// while following. Leaving flight restores the strategy camera's bearing.
// (A ship is followed in the same way, from over the water.)
function followRider(dt) {
  const u = view.follow;
  if (!u) {
    if (tracking) {
      Object.assign(camGoal, tracking.before);
      tracking = null;
    }
    flightZoom *= Math.exp(-dt * 6);
    return 0;
  }
  if (!tracking || tracking.u !== u) {
    const before = tracking?.before || { yaw: camGoal.yaw, pitch: camGoal.pitch, dist: camGoal.dist };
    const side = Math.sin(camGoal.yaw - u.dir) >= 0 ? 1 : -1;
    tracking = { u, before, offset: side * 1.23, lead: 0, bearing: u.dir };
    camGoal.dist = Math.max(18, Math.min(camGoal.dist, 22));
    camGoal.pitch = Math.min(camGoal.pitch, 0.52);
  }
  const height = u.flyY ?? 0, target = isShip(u.kind) ? null : u.fire?.target || u.foe || u.squad.prey || u.squad.target?.units[0];
  const aim = u.fire || (target && fireAim(world, target));
  const horizontal = aim ? Math.hypot(aim.x - u.x, aim.z - u.z) : Infinity;
  const duel = target?.flyY != null;
  const fighting = horizontal < (duel ? 14 : 10);
  const otherHeight = aim?.y ?? height;
  const focus = duel ? Math.min(horizontal * 0.5, 5.5) : Math.min(horizontal * 0.41, 3.3);
  tracking.lead += ((fighting ? focus : 0.25) - tracking.lead) * (1 - Math.exp(-dt * 4));
  // Keep both ends of the flame in shot on steep dives and over ramparts.
  const pullback = !fighting ? 0 : duel ? 7 : Math.min(6, Math.max(0, height - otherHeight - 3.5));
  flightZoom += (pullback - flightZoom) * (1 - Math.exp(-dt * 4));
  tracking.bearing += angle(u.dir - tracking.bearing) * (1 - Math.exp(-dt * 5.4));
  camGoal.tx = u.x + Math.sin(tracking.bearing) * tracking.lead;
  camGoal.tz = u.z + Math.cos(tracking.bearing) * tracking.lead;
  camGoal.yaw = angle(tracking.bearing + tracking.offset);
  return height + (otherHeight - height) * tracking.lead / Math.max(7, horizontal);
}

function applyCamera() {
  const y0 = Math.max(0, world.heightAt(cam.tx, cam.tz)) + flightLift;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  camera.position.set(
    cam.tx + Math.sin(cam.yaw) * cp * cam.dist,
    y0 + sp * cam.dist,
    cam.tz + Math.cos(cam.yaw) * cp * cam.dist,
  );
  camera.lookAt(cam.tx, y0, cam.tz);
  // something heavy has come down near by (see View.jolt): the picture shudders, a few pixels and no more
  if (view.shake > 0.004) {
    const t = performance.now() * 0.001, a = view.shake * cam.dist * 0.0042;
    camera.position.x += Math.sin(t * 71) * a; camera.position.y += Math.sin(t * 93 + 1) * a * 0.8;
  }
  // the land never hazes over, however far out the camera is: only the open sea beyond it fades into the sky
  setClearDistance(cam.dist + Math.hypot(cam.tx - N / 2, cam.tz - N / 2) + N * 0.75);
}

// A canvas is emptied the moment it is given a new size, so it is only ever given one on the way into drawing
// a picture (frame, below). Done as the window reports each change, a change that fell on a frame the game
// sits out (every other one on a 120 Hz screen) left the empty canvas on show: the picture flashed as the
// window was dragged.
let sized = false;
function resize() { sized = false; }
function fitCanvas() {
  if (sized) return;
  sized = true;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
fitCanvas();

// Keeping it smooth. The graphics settings say what is drawn at all and how sharply at most (quality.js: four
// sliders in the options); within them the picture is drawn at that sharpness, and only if frames start to
// run long is it drawn a little smaller and scaled up. When there is room again it goes back, more warily
// each time it has to come down again. Until the player moves a slider for themselves the game also steps
// the settings themselves down, a preset at a time, if the smaller picture was still not enough.
const screenRatio = Math.min(window.devicePixelRatio, 2);
let tier = BEST, gfxAuto = true; // the preset the game is on, while it is the one choosing
let gfx = fromPreset(tier, screenRatio); // where the four sliders stand
try {
  const own = localStorage.getItem('hv-gfx-set'), old = localStorage.getItem('hv-gfx'), found = localStorage.getItem('hv-gfx-found');
  if (own) { gfx = tidy(JSON.parse(own), gfx); gfxAuto = false; } // the player's own choice
  else if (old && PRESETS[+old]) { gfx = fromPreset(+old, screenRatio); gfxAuto = false; } // (made when there was one slider for it all)
  else if (found !== null && PRESETS[+found]) { tier = +found; gfx = fromPreset(tier, screenRatio); } // what this machine turned out to manage last time
} catch {}
let fullRatio = screenRatio;
const scaler = { scale: 1, floor: 0.6, avg: 1 / 60, wait: 3, calm: 0, hold: 8, raised: 0 };
// (pictures drawn while the window is being dragged to a new size are slow for that reason alone: they say
// nothing about how sharp a picture this machine can keep up with)
window.addEventListener('resize', () => { resize(); scaler.wait = Math.max(scaler.wait, 1.5); });
function setScale(k) {
  scaler.scale = k;
  renderer.setPixelRatio(fullRatio * k);
  resize();
  scaler.wait = 1.5; // let the new size settle before judging it
}
function applyGraphics() {
  const Q = resolve(gfx, screenRatio);
  fullRatio = Q.ratio;
  // (the picture is not drawn smaller than one pixel to the CSS pixel by the game's own choice, until there is
  // nothing else left to give up; a player who has set the sliders has said what they will give up)
  scaler.floor = Math.max(0.6, Math.min(1, (gfxAuto && tier > 0 ? 1 : 0.75) / fullRatio));
  post.setQuality(Q);
  view.setQuality(Q);
  scaler.calm = 0; scaler.raised = 0; scaler.avg = 1 / 60;
  setScale(1);
  ui.setGraphics?.(gfx, gfxAuto ? PRESETS[tier].name : null, !gfxAuto || tier < BEST);
}
// The player moves a slider: from then on the settings are theirs.
function setGraphics(key, value) {
  gfx = tidy({ ...gfx, [key]: value }, gfx);
  gfxAuto = false;
  try { localStorage.setItem('hv-gfx-set', JSON.stringify(gfx)); localStorage.removeItem('hv-gfx'); } catch {}
  applyGraphics();
}
// ...or hands the choice back to the game, which starts again from the best.
function autoGraphics() {
  gfxAuto = true; tier = BEST;
  gfx = fromPreset(tier, screenRatio);
  try { for (const k of ['hv-gfx-set', 'hv-gfx', 'hv-gfx-found']) localStorage.removeItem(k); } catch {}
  scaler.hold = 8;
  applyGraphics();
}
function adaptResolution(raw) {
  const s = scaler;
  if (raw > 0.25 || document.hidden) { s.avg = 1 / 60; s.calm = 0; return; } // the page was not being drawn: nothing to learn
  // (one long frame is a hitch, not a slow machine: a shader being made, a crowd arriving. It counts for no more than a
  // frame half as long again as the run of them, so only frames that stay long bring the picture down.)
  s.avg += (Math.min(raw, s.avg * 1.5 + 0.004) - s.avg) * 0.06;
  s.raised += raw;
  if ((s.wait -= raw) > 0) return;
  if (s.avg > 1 / 45 && s.scale > s.floor + 0.01) {
    if (s.raised < 6) s.hold = Math.min(120, s.hold * 2); // it was the step up that did it: wait longer next time
    s.calm = 0;
    setScale(Math.max(s.floor, s.scale - 0.12));
  } else if (s.avg > 1 / 40 && gfxAuto && tier > 0) {
    gfx = fromPreset(--tier, screenRatio); // as small as the picture goes and still slow: leave something out
    applyGraphics();
    try { localStorage.setItem('hv-gfx-found', tier); } catch {}
    s.wait = 4;
  } else if (s.avg < 1 / 55 && s.scale < 1) {
    if ((s.calm += raw) > s.hold) { s.calm = 0; s.raised = 0; setScale(Math.min(1, s.scale + 0.12)); }
  } else s.calm = 0;
}

// ----------------------------------------------------------------- state ----

let tool = null; // null | 'road' | 'unroad' (takes road up) | building type
let speed = 1;
let selected = null;

const ui = initUI({
  world,
  onTool: setTool,
  onTime: (t) => view.setTime(t),
  onUnitScale: (s) => (view.unitScale = s),
  onSpeed: setSpeed,
  onGraphics: setGraphics,
  onGraphicsAuto: autoGraphics,
  audio,
});
applyGraphics();

function setTool(t) {
  if (t) view.follow = null;
  if (t !== tool) audio.play('click');
  // (a run of wall being dragged out is called off with the tool: nothing is laid or pulled down)
  if (drag.mode === 'wall') { drag.mode = null; drag.plan = null; drag.from = null; ui.setPlan?.(0); }
  tool = t;
  canvas.classList.toggle('tool', !!t);
  view.clearGhost();
  ui.setTool(t);
}

function setStyle(key) {
  view.setStyle(key);
  ui.setStyle(key);
  document.body.style.background = view.style.sky;
}

function setSpeed(v) {
  speed = v;
  ui.setSpeed(v);
}

function select(b) {
  if (b) armyUI?.choose(null); // a building or a squad, not both
  if (b && b !== selected) {
    audio.play('click');
    // whoever works there answers
    if (b.state === 'done' && b.staffed) audio.say(b.def.recruit ? 'hup' : 'hm', b.cx, b.cz, { delay: 0.08 });
  }
  selected = b;
  view.setSelection(b);
  ui.select(b);
  armyUI?.setAtArms(b && (b.def.recruit || b.def.tower || b.def.nest || b.def.ships || b.def.quay)); // the barracks, a watchtower or a shipyard: the squads' board comes up with it
}

// ----------------------------------------------------------------- input ----

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const keys = new Set();
const drag = { mode: null, x: 0, y: 0, moved: 0, anchor: null, lastTile: null };
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function setRay(ev) {
  ndc.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}

function pickTile(ev) {
  setRay(ev);
  const hit = raycaster.intersectObject(view.pickGround, false)[0];
  if (!hit) return null;
  const x = Math.floor(hit.point.x), z = Math.floor(hit.point.z);
  return world.inb(x, z) ? { x, z } : null;
}

// The point on the ground under the pointer (not snapped to a tile). At sea it is the water that is pointed at, and
// not the bed of it, which is some way further off.
const seaLevel = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function pickPoint(ev) {
  setRay(ev);
  const hit = raycaster.intersectObject(view.pickGround, false)[0];
  if (hit && hit.point.y >= 0) return hit.point;
  const p = raycaster.ray.intersectPlane(seaLevel, new THREE.Vector3());
  return p && world.inb(Math.floor(p.x), Math.floor(p.z)) ? p : null;
}

function planePoint(ev) {
  setRay(ev);
  groundPlane.constant = -Math.max(0, world.heightAt(cam.tx, cam.tz));
  return raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
}

function roadOk(x, z) {
  const i = world.idx(x, z);
  return world.inb(x, z) && world.seenAt(x, z) && !world.road[i] && !world.bld[i] && !world.rockAt[i] && !world.treeAt[i] && !world.propAt[i] &&
    !world.fieldAt[i] && world.ground[i] < 2;
}

function paintRoad(t) {
  // fill in every tile between the last painted one and this one (with Shift held, the road there is taken up instead)
  let { x, z } = drag.lastTile || t;
  for (let guard = 0; guard < 200; guard++) {
    if (drag.erase) { if (world.removeRoad(x, z)) audio.play('roadPlan', x + 0.5, z + 0.5); }
    else {
      if (roadOk(x, z)) audio.play('roadPlan', x + 0.5, z + 0.5);
      world.planRoad(x, z);
    }
    if (x === t.x && z === t.z) break;
    const dx = Math.sign(t.x - x), dz = Math.sign(t.z - z);
    if (Math.abs(t.x - x) >= Math.abs(t.z - z)) x += dx; else z += dz;
  }
  drag.lastTile = t;
}

// A run of wall from one tile to another: straight along a row or a column, slantwise corner to corner, or a
// mixture of the two where the run lies between (every step goes to one of the eight tiles next door).
function wallLine(a, b) {
  const out = [];
  let x = a.x, z = a.z;
  const dx = Math.abs(b.x - a.x), dz = Math.abs(b.z - a.z), sx = Math.sign(b.x - a.x), sz = Math.sign(b.z - a.z);
  let err = dx - dz;
  for (let guard = 0; guard < 110; guard++) {
    out.push({ x, z });
    if (x === b.x && z === b.z) break;
    const e2 = 2 * err;
    if (e2 > -dz) { err -= dz; x += sx; }
    if (e2 < dx) { err += dx; z += sz; }
  }
  return out;
}
// What a run being dragged out would do, tile by tile: lay a wall where one can go (or, with Shift, pull down what
// stands there of ours). Shown as it is dragged, and done when the button comes up.
function planWall(t) {
  const line = wallLine(drag.from || t, t);
  for (const p of line) p.ok = drag.erase ? !!world.ringAt(p.x, p.z)?.def.wall : world.canPlace(tool, p.x, p.z);
  if (!drag.erase) for (const p of line) p.has = !p.ok && !!world.ringAt(p.x, p.z);
  drag.plan = line;
  view.setPlan(line);
  ui.setPlan?.(line.filter((p) => p.ok).length, drag.erase);
}
function layWall() {
  if (!BUILDINGS[tool]?.wall) { drag.plan = null; drag.from = null; view.clearGhost(); ui.setPlan?.(0); return; }
  let n = 0;
  for (const p of drag.plan || []) {
    if (!p.ok) continue;
    if (drag.erase) { const b = world.ringAt(p.x, p.z); if (b && b.def.wall && world.demolish(b)) n++; }
    else if (world.canPlace(tool, p.x, p.z)) { world.addBuilding(tool, p.x, p.z); n++; }
  }
  if (n) { const p = drag.plan[drag.plan.length - 1]; audio.play(drag.erase ? 'roadPlan' : 'place', p.x + 0.5, p.z + 0.5); if (!drag.erase) audio.say('yes', p.x + 0.5, p.z + 0.5, { delay: 0.4 }); }
  else if (drag.plan?.length) audio.play('error');
  drag.plan = null; drag.from = null;
  view.clearGhost();
  ui.setPlan?.(0);
}

function updateHover(ev) {
  if (!tool) return;
  const t = pickTile(ev);
  if (!t) return view.clearGhost();
  if (BUILDINGS[tool]?.wall) return drag.mode === 'wall' ? planWall(t) : view.setHoverTile(t.x, t.z, ev.shiftKey ? !!world.ringAt(t.x, t.z)?.def.wall : world.canPlace(tool, t.x, t.z));
  if (tool === 'road' || tool === 'unroad') return view.setHoverTile(t.x, t.z, (drag.mode === 'road' ? drag.erase : tool === 'unroad' || ev.shiftKey) ? world.canRemoveRoad(t.x, t.z) : roadOk(t.x, t.z));
  const d = BUILDINGS[tool];
  const x = t.x - (d.w >> 1), z = t.z - (d.h >> 1), pier = d.pier && pierFor(world, x, z, d.w, d.h, d.pier);
  // (a farm shows where its fields would go, a mine the seam it has to stand on, a shipyard its jetty and its slip)
  view.setGhost(tool, x, z, d.w, d.h, world.canPlace(tool, x, z), tool === 'farm' ? world.fieldSpots(x, z, d) : pier ? underPier(pier) : d.seam ? world.seamSpots(d, x, z).filter(([sx, sz]) => sx < x || sz < z || sx >= x + d.w || sz >= z + d.h) : null);
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointerdown', (ev) => {
  trackPointer(ev);
  canvas.setPointerCapture(ev.pointerId);
  drag.x = ev.clientX; drag.y = ev.clientY; drag.moved = 0;
  if (ev.button === 2 || ev.button === 1) {
    drag.mode = 'rotate';
  } else if (tool === 'road' || tool === 'unroad') {
    drag.mode = 'road';
    drag.erase = tool === 'unroad' || ev.shiftKey; // Shift-drag takes road up, as the other tool always does
    drag.lastTile = null;
    const t = pickTile(ev);
    if (t) paintRoad(t);
  } else if (BUILDINGS[tool]?.wall) {
    // a run of wall (stone, or a palisade): from where the button goes down to where it comes up
    drag.mode = 'wall';
    drag.erase = ev.shiftKey;
    drag.from = pickTile(ev);
    if (drag.from) planWall(drag.from);
  } else if (tool) {
    drag.mode = 'place';
  } else {
    drag.mode = 'pan';
    drag.anchor = planePoint(ev);
  }
});

canvas.addEventListener('pointermove', (ev) => {
  trackPointer(ev);
  const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
  if (drag.mode === 'rotate') {
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 4) canvas.classList.add('grab'); // the hand takes hold of the map to turn it, as it does to pan
    camGoal.yaw -= dx * 0.006;
    if (view.follow && tracking) tracking.offset -= dx * 0.006;
    else if (!campaign?.menu) camGoal.yaw = clampYaw(camGoal.yaw);
    camGoal.pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, camGoal.pitch + dy * 0.004));
    cam.yaw = camGoal.yaw; cam.pitch = camGoal.pitch;
    drag.x = ev.clientX; drag.y = ev.clientY;
  } else if (drag.mode === 'pan') {
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = ev.clientX; drag.y = ev.clientY;
    if (drag.moved > 4 && drag.anchor) {
      view.follow = null;
      canvas.classList.add('grab');
      const p = planePoint(ev);
      if (p) {
        cam.tx = camGoal.tx = Math.max(0, Math.min(N, cam.tx + drag.anchor.x - p.x));
        cam.tz = camGoal.tz = Math.max(0, Math.min(N, cam.tz + drag.anchor.z - p.z));
        applyCamera();
        camera.updateMatrixWorld();
      }
    }
  } else if (drag.mode === 'road') {
    const t = pickTile(ev);
    if (t) paintRoad(t);
  }
  updateHover(ev);
});

// The soldier under the pointer, judged on the screen, where a figure stands up off the ground (the spot of turf
// behind its head is a good step away from its feet): the one whose whole height, feet to crown, the pointer is
// nearest to, within a reach that grows with the figure as the camera comes close and is never less than a thumb's
// width far off.
// With squads chosen (`sel`) a click is an order, so the enemy is the easier to hit and our own the harder: a
// chosen squad's men are looked past altogether (a click among them sends them there), unless Shift is held to
// take the squad out of the choice, and the rest of ours must be pointed at squarely. (Not while a squad is being
// picked to link with, `linking`: then it is one of ours that is wanted.)
const _sp = new THREE.Vector3(), _sq = new THREE.Vector3();
function pickSoldier(ev, sel = null) {
  let best = null, bd = 1;
  const W = window.innerWidth, H = window.innerHeight, ordering = !!sel?.size, linking = !!(battleUI || armyUI)?.linking;
  for (const u of world.battle?.live || []) {
    if (u.team !== 0 && !world.seenAt(Math.floor(u.x), Math.floor(u.z))) continue; // nobody can be pointed at in the fog of war
    if (u.team === 0 && ordering && !ev.shiftKey && sel.has(u.squad)) continue;
    if (STATS[u.kind].flying) {
      setRay(ev);
      if (view.dragons?.hit(u, raycaster)) return u;
      continue;
    }
    if (isShip(u.kind)) { // (by her hull and her masts)
      const d = (view.fleet?.near(u, camera, ev.clientX, ev.clientY, W, H) ?? 9) * (u.team !== 0 ? 0.85 : ordering && !linking ? 1.3 : 0.95);
      if (d < bd) { bd = d; best = u; }
      continue;
    }
    const y = world.heightAt(u.x, u.z);
    _sp.set(u.x, y + view.unitScale * 0.06, u.z).project(camera);
    if (_sp.z > 1 || Math.max(Math.abs(_sp.x), Math.abs(_sp.y)) > 1.6) continue; // (behind us, or beside us: with the camera low he may stand level with it, and is drawn out over the whole picture)
    _sq.set(u.x, y + view.unitScale * (STATS[u.kind].mounted ? 0.86 : STATS[u.kind].engine ? 0.7 : 0.52), u.z).project(camera);
    const ax = (_sp.x * 0.5 + 0.5) * W, ay = (-_sp.y * 0.5 + 0.5) * H, bx = (_sq.x * 0.5 + 0.5) * W - ax, by = (-_sq.y * 0.5 + 0.5) * H - ay;
    const tall = Math.hypot(bx, by), t = Math.max(0, Math.min(1, ((ev.clientX - ax) * bx + (ev.clientY - ay) * by) / (tall * tall || 1)));
    const reach = Math.max(22, tall * 0.34) * (u.team !== 0 ? 1.2 : ordering && !linking ? 0.7 : 1.1);
    const d = Math.hypot(ev.clientX - ax - bx * t, ev.clientY - ay - by * t) / reach;
    if (d < bd) { bd = d; best = u; }
  }
  if (best && view.dragons) {
    setRay(ev);
    if (view.dragons.farmAt(raycaster, best)) return null;
  }
  return best;
}

// Where the pointer is, for the squads' orders: what a click would do is shown before it is made (battle-ui.js).
const ptr = { x: 0, y: 0, shift: false, on: false, moved: false, wait: 0 };
function trackPointer(ev) { ptr.x = ev.clientX; ptr.y = ev.clientY; ptr.shift = ev.shiftKey; ptr.on = true; ptr.moved = true; }
canvas.addEventListener('pointerleave', () => { ptr.on = false; });
// (a building of ours under the pointer is chosen by a click, squads or no squads: it is not ground to be marched to)
function buildingAt(ev) {
  setRay(ev);
  const b = view.dragons?.farmAt(raycaster) ?? view.pickBuilding(raycaster);
  return b && b.team && !world.seenAt(b.x, b.z) ? null : b;
}
function foeBuildingAt(ev) { const b = buildingAt(ev); return b && b.team ? b : null; }
function updateAim() {
  const A = battleUI || armyUI;
  if (!A) return;
  if (!ptr.on || tool || campaign?.menu || (drag.mode && drag.moved > 4)) { A.hover(); return; }
  // (soldiers walk under a pointer that is held still, so it is looked at again a few times a second all the same)
  if (!ptr.moved && --ptr.wait > 0) return;
  ptr.moved = false; ptr.wait = 3;
  const ev = { clientX: ptr.x, clientY: ptr.y, shiftKey: ptr.shift };
  const u = pickSoldier(ev, A.sel), b = u ? null : buildingAt(ev), foe = b && (b.team || A.suits(b)) ? b : null; // (or one of ours that the chosen ships have business at)
  if (!u && (!A.sel.size || (armyUI && b && !foe))) { A.hover(); return; }
  A.hover(u ? null : pickPoint(ev), u, ptr, foe);
}

canvas.addEventListener('pointerup', (ev) => {
  const mode = drag.mode;
  drag.mode = null;
  canvas.classList.remove('grab');
  const click = drag.moved <= 4 && (mode === 'pan' || mode === 'rotate'); // (not a drag)
  ptr.moved = true;
  if (mode === 'wall') return layWall();
  if (battleUI) {
    // a click on a squad of ours chooses it; with squads chosen, a click of either button sends them
    // (against a wall or a building of the enemy's, if that is what the click is on)
    if (click) { const u = pickSoldier(ev, battleUI.sel); battleUI.click(pickPoint(ev), mode === 'rotate', ev, u, u ? null : foeBuildingAt(ev)); }
    return;
  }
  if (armyUI && click) {
    // in a level with soldiers the same, except that a click on a building is still the building's
    const u = pickSoldier(ev, armyUI.sel), b = u ? null : buildingAt(ev), foe = b && (b.team || armyUI.suits(b)) ? b : null;
    if ((u || mode === 'rotate' || !armyUI.sel.size || !b || foe) && armyUI.click(pickPoint(ev), mode === 'rotate', ev, u, foe)) return;
  }
  if (mode === 'place') {
    const t = pickTile(ev);
    const d = BUILDINGS[tool];
    if (t) {
      const x = t.x - (d.w >> 1), z = t.z - (d.h >> 1);
      if (world.canPlace(tool, x, z)) {
        const b = world.addBuilding(tool, x, z);
        audio.play('place', b.cx, b.cz);
        audio.say('yes', b.cx, b.cz, { delay: 0.5 });
        if (!ev.shiftKey) setTool(null);
        select(b);
      } else audio.play('error');
    }
  } else if (mode === 'pan' && drag.moved <= 4) {
    select(buildingAt(ev));
  }
});

canvas.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const k = Math.exp(ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0015));
  camGoal.dist = Math.max(4, Math.min(90, camGoal.dist * k));
}, { passive: false });

for (const t of ['keydown', 'keyup']) window.addEventListener(t, (ev) => { if (ev.key === 'Shift') { ptr.shift = ev.shiftKey; ptr.moved = true; } });
window.addEventListener('keydown', (ev) => {
  if (ev.target.tagName === 'INPUT' || campaign?.menu) return;
  const k = ev.key.toLowerCase();
  keys.add(k);
  if (battleUI) {
    if (k === ' ') { setSpeed(speed ? 0 : 1); ev.preventDefault(); }
    else if (!ev.metaKey && !ev.ctrlKey && battleUI.key(k, ev)) keys.delete(k);
    return;
  }
  if (k === 'escape') { setTool(null); select(null); armyUI?.key(k, ev); } // (the squads: Esc calls off a link first, then stands them down)
  else if (armyUI && !ev.metaKey && !ev.ctrlKey && armyUI.key(k, ev)) keys.delete(k);
  else if (k === ' ') { setSpeed(speed ? 0 : 1); ev.preventDefault(); }
  else if (k === 'r') setTool(tool === 'road' ? null : 'road');
  else if (k === 'v' && ui.has?.('wall')) setTool(tool === 'wall' ? null : 'wall');
});
window.addEventListener('keyup', (ev) => keys.delete(ev.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

function updateCamera(dt) {
  const move = cam.dist * 0.9 * dt;
  let fx = 0, fz = 0;
  if (keys.has('w') || keys.has('arrowup')) fz += 1;
  if (keys.has('s') || keys.has('arrowdown')) fz -= 1;
  if (keys.has('d') || keys.has('arrowright')) fx += 1;
  if (keys.has('a') || keys.has('arrowleft')) fx -= 1;
  if (fx || fz) {
    view.follow = null;
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    camGoal.tx += (fx * cy - fz * sy) * move;
    camGoal.tz += (-fx * sy - fz * cy) * move;
  }
  const turn = ((+keys.has('e')) - (+keys.has('q'))) * dt * 1.6;
  if (tracking) tracking.offset += turn;
  else camGoal.yaw += turn;
  if (view.follow?.dead) view.follow = null;
  const flightHeight = followRider(dt);
  if (!view.follow && !campaign?.menu) camGoal.yaw = clampYaw(camGoal.yaw);
  camGoal.tx = Math.max(0, Math.min(N, camGoal.tx));
  camGoal.pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, camGoal.pitch)); // (a camera saved before the limits, or set from outside)
  camGoal.tz = Math.max(0, Math.min(N, camGoal.tz));
  if (campaign?.menu) camGoal.yaw += dt * 0.02; // the valley turns slowly behind the title menu
  if (glide > 0) glide -= dt;
  const k = 1 - Math.exp(-dt * (glide > 0 ? 2.2 : 14));
  cam.tx += (camGoal.tx - cam.tx) * k;
  cam.tz += (camGoal.tz - cam.tz) * k;
  cam.yaw = angle(cam.yaw + angle(camGoal.yaw - cam.yaw) * (view.follow ? 1 - Math.exp(-dt * 5) : k));
  cam.pitch += (camGoal.pitch - cam.pitch) * k;
  cam.dist += (camGoal.dist + flightZoom - cam.dist) * k;
  const lift = view.follow ? flightHeight - Math.max(0, world.heightAt(cam.tx, cam.tz)) : 0;
  flightLift += (lift - flightLift) * k;
  applyCamera();
}

// ------------------------------------------------------------------ loop ----

const battleUI = BATTLE ? initBattleUI({ world, view, audio, setSpeed }) : null;
// a level with an enemy in it: the same squads and orders, beside the village's own HUD
const armyUI = !BATTLE && world.battle ? initBattleUI({ world, view, audio, setSpeed, level: true, auto: DEMO === 'siege', onChoose: () => { if (selected) select(null); } }) : null;
// the level's goals, and the title menu in front of it until the player begins
// (a sandbox may ask something of the player as a level does: then it has the goals board and the victory board too, and nothing is saved)
const GOALS = LEVEL || world._def?.level || null;
const campaign = GOALS ? initCampaign({
  world, level: GOALS, menu: MENU, audio,
  resumed: opened.resumed, saved: opened.extra.campaign,
  link: levelLink,
  status: levelStatus,
  onWon() { world.won = true; if (LEVEL) try { localStorage.setItem(wonKey(LEVEL), '1'); } catch {} },
  // a place in the news: the camera goes there
  onGoto(x, z) { view.follow = null; camGoal.tx = x; camGoal.tz = z; glide = 0.9; },
  // after a defeat: the level from its beginning
  onRetry() { saving = false; if (SAVE_KEY) clearGame(SAVE_KEY); location.assign(LEVEL ? levelLink(LEVEL) : location.href); },
  onBegin() {
    document.body.classList.remove('menu');
    Object.assign(camGoal, savedCam || LEVEL.cam);
    glide = 2.5;
    try { history.replaceState(null, '', levelLink(LEVEL)); } catch {}
  },
  // wipe the slate: every level's save and every win go, and the page comes back to the title
  onReset() {
    saving = false;
    for (const L of Object.values(LEVELS)) {
      clearGame(saveKey(L));
      try { localStorage.removeItem(`${saveKey(L)}-won`); } catch {}
    }
    try { localStorage.removeItem(LAST_KEY); } catch {}
    location.assign(`./${SLOT ? `?slot=${SLOT}` : ''}`);
  },
}) : null;
// Only the browser's title menu needs a download. Keep the desktop player offline.
if (MENU && campaign) {
  const setup = document.getElementById('setup');
  const row = document.createElement('div');
  row.className = 'menu-actions';
  const mac = document.createElement('a');
  mac.className = 'again btn-stone';
  mac.textContent = 'Download for Mac';
  mac.href = './mac/';
  mac.title = 'Axe & Acre for Apple silicon';
  setup.before(row);
  row.append(setup, mac);
}
// the level being played is the one the title menu opens on next time
if (LEVEL && !MENU) try { localStorage.setItem(LAST_KEY, LEVEL.id); } catch {}
let saving = !!SAVE_KEY, saveT = 10;
function saveNow() {
  if (!saving || !campaign || campaign.menu) return; // nothing to keep until the player has begun
  if (world.lost) { saving = false; clearGame(SAVE_KEY); return; } // a lost level is begun again, not picked up
  const extra = { cam: { ...camGoal, ...tracking?.before }, campaign: campaign.save };
  if (saveGame(SAVE_KEY, world, extra)) return;
  // The browser gives a page only so much room, and ten villages do not all fit in it. When this one will not go
  // in, the games kept of other levels make way for it: those already won first (the win itself is kept apart).
  const others = Object.values(LEVELS).filter((L) => L !== LEVEL && hasGame(saveKey(L))).sort((a, b) => levelStatus(b).won - levelStatus(a).won);
  for (const L of others) { clearGame(saveKey(L)); if (saveGame(SAVE_KEY, world, extra)) return; }
}
// every few seconds, and whenever the page is put away or closed
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
let glide = 0; // seconds left of the slow sweep from the menu's view down to the village

setStyle(DEFAULT_STYLE); // the game has one look (styles.js)
setSpeed(1);

// How much open water lies around what the camera is looking at (0..1), for the surf.
let shore = 0, shoreT = 0, chatT = 6;
function updateSound(dt) {
  if ((shoreT -= dt) <= 0) {
    shoreT = 0.4;
    let wet = 0, n = 0;
    const R = Math.min(22, cam.dist * 0.45);
    for (let a = 0; a < 12; a++)
      for (const k of [0.35, 0.7, 1]) { n++; if (world.heightAt(cam.tx + Math.sin(a * 0.5236) * R * k, cam.tz + Math.cos(a * 0.5236) * R * k) < 0.02) wet++; }
    shore = Math.min(1, (wet / n) * 2.2);
  }
  // now and then somebody out and about whistles or hums to themselves
  if (speed && !BATTLE && (chatT -= dt) <= 0) {
    chatT = 7 + Math.random() * 12;
    const out = world.units.filter((u) => !u.hidden && !u.squad && Math.hypot(u.x - cam.tx, u.z - cam.tz) < cam.dist * 0.5);
    if (out.length) {
      const u = out[(Math.random() * out.length) | 0];
      audio.say(u.carry ? 'heave' : Math.random() < 0.5 ? 'whistle' : 'hm', u.x, u.z, { gain: 0.6 });
    }
  }
  audio.update(dt, cam, world, { night: !!view.style.night, shore, paused: !speed });
}

let last = performance.now();
let uiT = 0;
// The loading screen lifts once a few pictures of the world have been drawn (its shaders are made by then, and
// the interface has asked for its pictures), those pictures have all been taken, and the menu's sign is dressed.
let drawn = 0, firstFrames;
waitFor(new Promise((r) => { firstFrames = r; }).then(() => performance.mark('loaded:frames')).then(iconsReady).then(() => rushIcons(false)), 'icons');
if (campaign) waitFor(campaign.ready, 'sign');
// ...and everybody in it has been modelled (on other threads: figures.js) and drawn, close-up shaders and all
let peopleIn;
waitFor(new Promise((r) => { peopleIn = r; }), 'people');
allAsked();
// Sixty pictures a second is plenty: a faster screen (120 Hz and up) would otherwise have the graphics
// card draw everything twice as often for no gain that can be seen in a game of this pace.
const MIN_FRAME = 1000 / 60 * 0.8;
function frame(now) {
  if (now - last < MIN_FRAME) { requestAnimationFrame(frame); return; }
  const dt = Math.min(0.1, (now - last) / 1000);
  adaptResolution((now - last) / 1000);
  last = now;

  fitCanvas();
  // the world holds still behind the loading screen, and so does a fight that was saved, behind the title menu
  const pace = loadingNow() || (campaign?.menu && opened.resumed && world.battle) ? 0 : speed;
  world.live = !campaign?.menu; // (a level's clock, and what it has in store, wait for the player to begin)
  if (drawn < 1e6 && ++drawn === 4) firstFrames();
  let simDt = dt * pace;
  while (simDt > 1e-6) {
    const step = Math.min(simDt, 0.05);
    world.update(step);
    simDt -= step;
  }

  updateCamera(dt);
  updateAim();
  view.allRound = !!campaign?.menu || !!view.follow || Math.abs(cam.yaw) > YAW_SWING + 0.001;
  view.update(dt * pace, cam, dt);
  post.render(view.lighting);
  if (peopleIn && drawn >= 2 && !view.unmade) { post.warm(); post.warm(view.warmObjects()); peopleIn(); peopleIn = null; } // (behind the loading screen still)
  updateSound(dt);

  uiT -= dt;
  if (uiT <= 0) { uiT = 0.25; ui.update(); battleUI?.update(); armyUI?.update(); campaign?.update(); }
  if (saving && (saveT -= dt) <= 0) { saveT = 10; saveNow(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// handy for poking at things from the console
window.game = {
  THREE, world, view, cam, camGoal, camera, setStyle, setTool, setSpeed, renderer, post, audio, battleUI, armyUI, campaign, saveNow,
  // advance and draw by hand: tick(seconds of game time, frames)
  tick(sec = 1 / 60, frames = 1) {
    fitCanvas();
    for (let i = 0; i < frames; i++) { world.update(sec); updateCamera(1 / 60); view.update(sec, cam, 1 / 60); }
    post.render(view.lighting);
  },
};
