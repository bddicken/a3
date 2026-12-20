// Asset library: browse every model on its own, by ID.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STYLES, DEFAULT_STYLE } from './styles.js';
import { setupRenderer, Lighting, createComposer } from './lighting.js';
import { makeMaterials, disposeMaterials, makeTerrainMaterial, applyGlow } from './materials.js';
import { makeVillager, animateVillager, clearPeopleCache } from './people.js';
import { ASSETS, GROUPS } from './assets.js';
import { loadScans } from './scans.js';
import { waitFor, allAsked, setProgress } from './loading.js';
import { artReady } from './ui-relief.js';

await loadScans(); // photoscanned textures, if present, before any material is built

const $ = (id) => document.getElementById(id);
const canvas = $('stage');
const renderer = setupRenderer(canvas);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 4000);
const lighting = new Lighting(scene, renderer, { shadowSize: 2048 });
const post = createComposer(renderer, scene, camera, { aoRadius: 0.35, aoIntensity: 2.4 });
const controls = new OrbitControls(camera, canvas);
canvas.style.cursor = ''; // the controls pin the system pointer on the canvas: let the stylesheet's open hand and fist show
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;

const state = { id: null, style: DEFAULT_STYLE, time: 0.6, anim: 'idle', carry: null, spin: true, figure: true, ground: 'grass' };
let mats = null, ctx = null;
let current = null; // { asset, object, animate, radius, centre }
let figure = null;
const holder = new THREE.Group();
scene.add(holder);

// ---------------------------------------------------------------- ground ----

function flatTex(color, srgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 4;
  const x = c.getContext('2d');
  x.fillStyle = color;
  x.fillRect(0, 0, 4, 4);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const groundGeo = new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2);
const grassGround = new THREE.Mesh(groundGeo, null);
const studioGround = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: '#8f8d88', roughness: 0.95 }));
grassGround.receiveShadow = studioGround.receiveShadow = true;
scene.add(grassGround, studioGround);

// ----------------------------------------------------------------- style ----

function applyStyle(key) {
  state.style = key;
  const S = STYLES[key];
  disposeMaterials(mats);
  clearPeopleCache();
  mats = makeMaterials(S.pal);
  applyGlow(mats, S);
  ctx = { mats, pal: S.pal };
  if (grassGround.material) grassGround.material.dispose();
  grassGround.material = makeTerrainMaterial(flatTex(S.pal.grassA, true), flatTex('#000000', false), 2400);
  state.time = S.time;
  $('time').value = S.time;
  lighting.apply(S, state.time);
  figure = null;
  if (state.id) show(state.id, true);
}

// ------------------------------------------------------------------ show ----

function clearHolder() {
  for (const o of [...holder.children]) {
    holder.remove(o);
    o.traverse((n) => { if (n.geometry && !n.userData.keep) n.geometry.dispose(); });
  }
}

function measure(object) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1, 0.5));
  let tris = 0;
  object.traverse((n) => {
    if (!n.geometry || n.userData.far) return; // (a figure's far model is not on show here)
    const g = n.geometry, c = g.index ? g.index.count : g.attributes.position.count;
    tris += (c / 3) * (n.isInstancedMesh ? n.count : 1);
  });
  return { box, tris: Math.round(tris) };
}

function build(asset) {
  const made = asset.build(ctx);
  const m = measure(made.object);
  const size = m.box.getSize(new THREE.Vector3()), centre = m.box.getCenter(new THREE.Vector3());
  return { asset, ...made, ...m, size, centre, radius: Math.max(0.12, size.length() / 2) };
}

function frame(c, snap) {
  const half = (camera.fov * Math.PI) / 360;
  const dist = c.radius / Math.sin(Math.min(half, Math.atan(Math.tan(half) * camera.aspect))) * 1.05;
  controls.target.copy(c.centre);
  if (snap) {
    const yaw = 0.62, pitch = 0.36;
    camera.position.set(c.centre.x + Math.sin(yaw) * Math.cos(pitch) * dist, c.centre.y + Math.sin(pitch) * dist, c.centre.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  }
  controls.minDistance = c.radius * 0.35;
  controls.maxDistance = c.radius * 12;
  camera.near = Math.max(0.01, c.radius * 0.02);
  camera.far = 4000;
  camera.updateProjectionMatrix();
  post.ao.configuration.aoRadius = Math.min(0.5, Math.max(0.05, c.radius * 0.22));
  post.ao.configuration.distanceFalloff = 1;
  controls.update();
}

function placeFigure(c) {
  if (figure) holder.remove(figure.group);
  const want = state.figure && !['V', 'M', 'E', 'G'].includes(c.asset.group);
  if (!want) return;
  if (!figure) figure = makeVillager('builder', 2, mats, ctx.pal);
  figure.group.traverse((n) => { n.userData.keep = true; });
  figure.group.position.set(c.box.max.x + 0.28, 0, Math.min(c.box.max.z, c.centre.z + 0.5));
  figure.group.rotation.y = 0.5;
  holder.add(figure.group);
}

function show(id, keepView = false) {
  const asset = ASSETS.find((a) => a.id === id) || ASSETS[0];
  state.id = asset.id;
  clearHolder();
  current = build(asset);
  holder.add(current.object);
  placeFigure(current);
  const hideGround = current.noGround === 'hide';
  grassGround.visible = !hideGround && state.ground === 'grass';
  studioGround.visible = !hideGround && state.ground === 'studio';
  frame(current, !keepView);

  // info card
  const s = current.size, m = (v) => (v * 3.5).toFixed(v * 3.5 < 2 ? 2 : 1);
  $('a-id').textContent = asset.id;
  $('a-name').textContent = asset.name;
  $('a-note').textContent = asset.note || '';
  $('a-stats').innerHTML =
    `<dt>Size (w × d × h)</dt><dd>${m(s.x)} × ${m(s.z)} × ${m(s.y)} m</dd>` +
    `<dt>Triangles</dt><dd>${current.tris.toLocaleString()}</dd>`;
  document.title = `${asset.id} ${asset.name} — Axe & Acre Asset Library`;
  for (const el of document.querySelectorAll('.item')) el.classList.toggle('on', el.dataset.id === asset.id);
  for (const el of document.querySelectorAll('#jump button')) el.classList.toggle('on', el.dataset.g === asset.group);
  const on = document.querySelector('.item.on');
  if (on && !keepView) on.scrollIntoView({ block: 'nearest' });
  if (location.hash !== `#${asset.id}`) history.replaceState(null, '', `#${asset.id}`);

  // animation controls (villagers only)
  const anims = $('anims');
  anims.hidden = !asset.anims;
  if (asset.anims) {
    const row = (label, opts, key) => `<div class="row"><span>${label}</span>${opts.map(([v, t]) =>
      `<button data-k="${key}" data-v="${v ?? ''}" class="${(state[key] ?? '') === (v ?? '') ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    anims.innerHTML = row('Pose', [['idle', 'Idle'], ['walk', 'Walk'], ['run', 'Jog'], ['work', 'Work'], ['pave', 'Pave'], ['dig', 'Dig'], ['sow', 'Sow'], ['plant', 'Plant'], ['pick', 'Pick'], ['serve', 'Serve'], ['pickup', 'Lift'], ['putdown', 'Set down'], ['bind', 'Bind sheaf'], ['fish', 'Fish'], ['forge', 'Forge'], ['saw', 'Saw'], ['cleave', 'Cleave'], ['knead', 'Knead'], ['scrape', 'Scrape'], ['stoke', 'Cast'], ['scoop', 'Scoop'], ['fight', 'Fight'], ['charge', 'Charge'], ['die', 'Fall'], ['cheer', 'Cheer']], 'anim') +
      row('Carrying', [[null, 'Nothing'], ['log', 'Log'], ['plank', 'Planks'], ['stone', 'Stone'], ['grain', 'Sack']], 'carry');
    for (const b of anims.querySelectorAll('button'))
      b.onclick = () => { state[b.dataset.k] = b.dataset.v || null; show(state.id, true); };
  }
}

// --------------------------------------------------------------- sidebar ----

function buildList() {
  const list = $('list'), jump = $('jump');
  list.classList.toggle('plain', new URLSearchParams(location.search).has('nothumbs')); // no pictures: a plain list of IDs
  for (const [g, title] of GROUPS) {
    const items = ASSETS.filter((a) => a.group === g);
    if (!items.length) continue;
    const sec = document.createElement('section');
    sec.dataset.g = g;
    sec.innerHTML = `<h3><i>${g}</i>${title}<small>${items[0].id} – ${items[items.length - 1].id}</small></h3><div class="grid"></div>`;
    for (const a of items) {
      const b = document.createElement('button');
      b.className = 'item';
      b.dataset.id = a.id;
      b.dataset.q = `${a.id} ${a.name} ${title}`.toLowerCase();
      b.title = `${a.id} ${a.name}`;
      b.innerHTML = `<canvas width="280" height="210"></canvas><div class="cap"><b>${a.id}</b><span>${a.name}</span></div>`;
      b.onclick = () => show(a.id);
      sec.querySelector('.grid').append(b);
    }
    list.append(sec);
    // one letter per group along the top, to jump straight to it
    const j = document.createElement('button');
    j.textContent = g;
    j.title = title;
    j.dataset.g = g;
    j.onclick = () => { list.scrollTop = sec.offsetTop - list.offsetTop; };
    jump.append(j);
  }
  const none = document.createElement('p');
  none.className = 'none';
  none.textContent = 'Nothing by that name.';
  none.hidden = true;
  list.append(none);
  $('search').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    let any = false;
    for (const el of document.querySelectorAll('.item')) el.hidden = !!q && !el.dataset.q.includes(q);
    for (const sec of list.querySelectorAll('section')) {
      sec.hidden = !sec.querySelector('.item:not([hidden])');
      any ||= !sec.hidden;
      jump.querySelector(`[data-g="${sec.dataset.g}"]`).disabled = sec.hidden;
    }
    none.hidden = any;
  };
}

// Render each asset once to make its thumbnail.
async function makeThumbs() {
  const items = [...document.querySelectorAll('.item')];
  for (let i = 0; i < items.length; i++) {
    const el = items[i];
    setProgress(i / items.length);
    // yield so the progress paints; don't depend on rAF alone, which stalls in a hidden tab
    await new Promise((r) => { const t = setTimeout(r, 40); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
    try {
      const asset = ASSETS.find((a) => a.id === el.dataset.id);
      clearHolder();
      const c = build(asset);
      holder.add(c.object);
      grassGround.visible = c.noGround !== 'hide';
      studioGround.visible = false;
      if (c.animate) c.animate(0.016, { anim: 'idle', carry: null });
      frame(c, true);
      lighting.follow(c.centre.x, 0, c.centre.z, Math.max(3, c.radius * 2));
      post.render(lighting);
      const W = canvas.width, H = canvas.height, cw = Math.min(W, (H * 4) / 3) * 0.86, ch = (cw * 3) / 4;
      el.querySelector('canvas').getContext('2d').drawImage(canvas, (W - cw) / 2, (H - ch) / 2, cw, ch, 0, 0, 280, 210);
    } catch (err) {
      console.error('thumbnail failed', el.dataset.id, err);
    }
  }
  clearHolder();
}

// ------------------------------------------------------------------ boot ----

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

$('time').oninput = (e) => { state.time = +e.target.value; lighting.apply(STYLES[state.style], state.time); };
$('ground').onchange = (e) => { state.ground = e.target.value; show(state.id, true); };
$('spin').onchange = (e) => { state.spin = e.target.checked; };
$('figure').onchange = (e) => { state.figure = e.target.checked; show(state.id, true); };
canvas.addEventListener('pointerdown', () => { state.spin = false; $('spin').checked = false; });
window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (id && id !== state.id) show(id); });
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const i = ASSETS.findIndex((a) => a.id === state.id);
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { show(ASSETS[(i + 1) % ASSETS.length].id); e.preventDefault(); }
  if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { show(ASSETS[(i + ASSETS.length - 1) % ASSETS.length].id); e.preventDefault(); }
});

let last = performance.now();
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (current) {
    mats.uniforms.uTime.value += dt;
    lighting.tick(dt);
    if (current.animate) current.animate(dt, state);
    if (figure) animateVillager(figure, 'idle', null, dt, 0, mats);
    controls.autoRotate = state.spin;
    controls.autoRotateSpeed = 1.4;
    controls.update();
    lighting.follow(current.centre.x, 0, current.centre.z, Math.max(3, current.radius * 2.2));
    post.render(lighting);
  }
  requestAnimationFrame(tick);
}

buildList();
resize();
applyStyle(DEFAULT_STYLE);
window.viewer = { show, state, scene, camera, controls, renderer, lighting, post, get current() { return current; }, get mats() { return mats; } };
// the loading screen (assets.html) stays up until the interface has its wood and stone and every thumbnail is made
waitFor(artReady, 'interface');
waitFor((async () => {
  if (!new URLSearchParams(location.search).has('nothumbs')) await makeThumbs();
  show(location.hash.slice(1) || 'B-01');
  requestAnimationFrame(tick);
})(), 'thumbnails');
allAsked();
