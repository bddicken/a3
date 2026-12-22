// Rendering: turns the World into a three.js scene using the shared asset
// library (see assets.js). Everything is rebuilt when the look preset changes.

import * as THREE from 'three';
import { N, GROUND } from './world.js';
import { STYLES } from './styles.js';
import { Lighting, SHROUD } from './lighting.js';
import { makeMaterials, disposeMaterials, makeTerrainMaterial, makeWaterMaterial, applyGlow } from './materials.js';
import { Geo, toObject, weldParts, weldLods, casterGeometry, CASTER, FAR_PIECE } from './geo.js';
import { treeModel, rockModel, shrubModel, stoneModel, grassGeometry, cropGeometry, TREE_VARIANTS, TREE_TINT, ROCK_VARIANTS, SHRUB_VARIANTS } from './nature.js';
import { buildingModel, scaffoldModel } from './buildings.js';
import { makeVillager, animateVillager, clearPeopleCache, goodsObject, setVillagerDetail, fadeVillager, canFadeVillager, disposeVillager, S as FIGURE_SCALE, DISTANT_FIGURE } from './people.js';
import { DragonView } from './dragon/view.js';
import { FleetView } from './fleet/view.js';
import { isShip } from './hulls.js';
import { wantFigure } from './figures.js';
import { mulberry32, makeNoise, fbm, smoothstep } from './noise.js';
import { stationModel } from './stations.js';
import { campModel } from './camp.js';
import { TEAMS, STATS, FALLEN } from './battle.js';
import { iconPicture } from './icons.js';
import { Scatter, Sight } from './cull.js';
import { Walls } from './walls.js';
import { setLivery } from './bld/livery.js';
import { WALL } from './bld/castle.js';
import { fadeMaterial, fadeReady, fadeProxies, clearFades, FADE_TIME } from './fade.js';

const PX = 24; // ground texture pixels per tile
const BEYOND = 46; // how many tiles the country runs on past the map's edge, on a level where it does
const BEYOND_GROWS = { north: 16, side: 20, south: 24 }; // how far out from each edge of the map grass, bushes and trees still grow (see View.beyondShare)
const BEYOND_PX = 2; // pixels per tile in the painted ground out there (half as fine as the map's natural ground is painted: the grain of the turf and the rock is in the shader, and that is the same everywhere)
const TREE_CAP = 1400;
const TREE_SCALE = 0.82;
const BITS = 1400; // loose chips, leaves, flakes and broken stone in the air at once
const EARTH = ['#6a5238', '#7a6244', '#5a4630'];
const CHIPS = ['#ecd9ac', '#dcc490', '#f2e2bc', '#c9a970'];
const LEAVES = ['#4f8230', '#628f34', '#3f7428', '#77963c'];
const NEEDLES = ['#2f5e30', '#285428', '#3d6a30'];
const FLAKES = ['#d9d4c8', '#bdb7a8', '#a8a294', '#ece8dc'];
const STONES = ['#7d786d', '#948e81', '#68645c', '#a39d90', '#59554e'];
const SPARKS = ['#ffe9a0', '#ffb040', '#ff7a22'];
// Where fire takes hold of a building, in the order it spreads: on top (how far from the middle, in footprints),
// or out of the south wall, which is the one the camera sees (how far along it, how far up).
const FIRE_SEATS = [['top', 0.03, 0.05], ['top', -0.27, 0.24], ['side', -0.16, 0.42], ['top', 0.29, 0.17], ['top', -0.26, -0.2], ['side', 0.2, 0.3], ['top', 0.27, -0.24]];
const DOWN = new THREE.Vector3(0, -1, 0), NORTH = new THREE.Vector3(0, 0, -1);
// A catapult's arm lets its stone go part of the way up (how far it has swung by then, of THROW_END in all, which is
// where it slams into the bar): there the stone is moving forward and up at about the angle it then flies at.
const THROW_END = 2.05, THROW_LETS_GO = 1.25, THROW_TIME = 0.1; // (THROW_TIME: the share of the time after the catch is slipped that the arm takes to fly up)
const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const TUFTS = 42000, FLOWERS = 6000;
const GLOW_PX = 8; // pixels per tile in the map of lamplight on the ground
const UP = new THREE.Vector3(0, 1, 0);
// seams of ore as they show in the ground (by their place in SEAMS): the earth over them, the flecks in it, and the lumps lying about
const ORE_EARTH = ['', '#2c2a2c', '#6a4e40', '#9a7c3a'], ORE_FLECK = ['', '#121113', '#7c4c38', '#d8b450'];
const ORE_LUMP = [null, [0.17, 0.17, 0.2], [0.5, 0.27, 0.19], [1.25, 0.92, 0.26]];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _v = new THREE.Vector3();
const _c = new THREE.Color();
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const WHITE = new THREE.Color(1, 1, 1);
const SOOT = new THREE.Color('#2b2623');
const GOLD = new THREE.Color('#ffd84a'), RED = new THREE.Color('#ff5040');
const PIP_BLUE = new THREE.Color('#5aa0ff'), PIP_RED = new THREE.Color('#ff6a5a'), PIP_OUT = new THREE.Color('#2a2622');
const PALE = new THREE.Color('#fff6d0'), HOT = new THREE.Color('#ff3a26'), MARCH = new THREE.Color('#ffe066');

// The pictures the battle's markers are cut from, painted once: the lit patch under a soldier the pointer is over,
// the mark on the ground where a squad would be sent, and the token that goes up over a soldier as he falls
// (a skull on his army's colour, so that a glance tells whose man it was).
let _marks = null;
function battleMarks() {
  if (_marks) return _marks;
  const TAU = Math.PI * 2;
  const tex = (S, draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    draw(c.getContext('2d'), S, S / 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const glow = tex(128, (g, S, c) => {
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.34)'); gr.addColorStop(0.7, 'rgba(255,255,255,1)');
    gr.addColorStop(0.88, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  });
  const goal = tex(256, (g, S, c) => {
    g.translate(c, c);
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.arc(0, 0, S * 0.3, 0, TAU); g.fill();
    g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = S * 0.045;
    g.beginPath(); g.arc(0, 0, S * 0.3, 0, TAU); g.stroke();
    g.beginPath(); g.arc(0, 0, S * 0.055, 0, TAU); g.fill();
    for (let i = 0; i < 4; i++) { // four heads pointing in at the spot
      g.beginPath(); g.moveTo(0, -S * 0.34); g.lineTo(-S * 0.085, -S * 0.48); g.lineTo(S * 0.085, -S * 0.48); g.closePath(); g.fill();
      g.rotate(TAU / 4);
    }
  });
  const fallen = (col) => tex(128, (g, S, c) => {
    const u = S / 100;
    g.fillStyle = '#1a0d05'; g.beginPath(); g.arc(c, c, 48 * u, 0, TAU); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(c, c, 42 * u, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2.5 * u; g.beginPath(); g.arc(c, c, 39 * u, 0, TAU); g.stroke();
    g.fillStyle = '#fbf4e0';
    g.beginPath(); g.arc(c, c - 5 * u, 23 * u, 0, TAU); g.fill();                       // the crown of the skull
    g.beginPath(); g.roundRect(c - 13 * u, c + 8 * u, 26 * u, 18 * u, 5 * u); g.fill(); // the jaw
    g.fillStyle = '#1a0d05';
    for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(c + sx * 9.5 * u, c - 3 * u, 6.5 * u, 7.5 * u, sx * 0.25, 0, TAU); g.fill(); }
    g.beginPath(); g.moveTo(c, c + 6 * u); g.lineTo(c - 3.5 * u, c + 13 * u); g.lineTo(c + 3.5 * u, c + 13 * u); g.closePath(); g.fill();
    for (const sx of [-1, 0, 1]) g.fillRect(c + sx * 6.5 * u - u, c + 17 * u, 2 * u, 9 * u);
  });
  return (_marks = { glow, goal, fallen: [fallen(TEAMS[0].color), fallen(TEAMS[1].color)] });
}
const _v2 = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _e1 = new THREE.Euler();
const _q0b = new THREE.Quaternion(), _upY = new THREE.Vector3(0, 1, 0), _zAxis = new THREE.Vector3(0, 0, 1), _arcCol = new THREE.Color();
const _c2 = new THREE.Color(), ONE = [1, 1, 1];
// A figure nobody can see (indoors, or out of the picture) need not work out where its every joint is. One whose
// pose is being held for this frame (see syncUnits) need not either: it is carried to its new place as it stood,
// joints and all, with whatever it has on its shoulder.
const _settle = THREE.Object3D.prototype.updateMatrixWorld, _bones = THREE.Skeleton.prototype.update, _carry = new THREE.Matrix4();
function figureWorld(force) {
  if (!this.visible) return;
  const v = this.figure;
  if (!v.held) { _settle.call(this, force); v.boned = false; v.at.copy(this.matrixWorld); return; }
  this.updateMatrix();
  this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
  this.matrixWorldNeedsUpdate = false;
  for (const m of v.far) m.matrixWorld.copy(this.matrixWorld); // (the body: the card keeps the joints it was last sent, and is told only where the whole of it is now)
  for (const m of v.dist) m.matrixWorld.copy(this.matrixWorld);
  if (v.bubble) v.bubble.updateMatrixWorld(true);
  const alt = v.toolAlt && v.toolAlt.visible;
  if (v.carryObj || alt) {
    _carry.copy(v.at).invert().premultiply(this.matrixWorld); // from where it was a frame ago to where it is
    if (v.carryObj) for (const m of v.carryObj.children) m.matrixWorld.premultiply(_carry);
    if (alt) for (const m of v.toolAlt.children) m.matrixWorld.premultiply(_carry);
  }
  v.at.copy(this.matrixWorld);
}
// (and its joints are sent to the card once each time they are worked out, not each time it is drawn)
function figureBones() { const v = this.figure; if (!v.boned) { v.boned = true; _bones.call(this); } }
// Something that stays where it is put: its place is worked out now, and again only when asked (o.updateMatrix()).
const still = (o) => { o.updateMatrix(); o.matrixAutoUpdate = false; return o; };
// A tree, bush or stone as a Scatter wants it: its plainer models for further off and the one that casts its shadow
// (nature.js), each as a geometry for every part of the full model, or nothing where that part is left out.
function scatterLods(model) {
  if (!model.tiers) return {};
  const pick = (list) => model.parts.map((p) => list.find((f) => f.key === p.key)?.geometry || null);
  return { tiers: model.tiers.map((t) => ({ geometries: pick(t.parts), piece: t.piece })), shadow: model.shadow ? pick(model.shadow) : null };
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex, a) => { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${a})`; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

// Share of the building work done by the end of each construction stage.
const BUBBLE_PICS = { food: 'bread' }; // what a villager is thinking of: the goods picture shown in their bubble
const SITE_SPLIT = [0.07, 0.32, 0.52, 0.66, 0.9, 1];

export class View {
  constructor(world, scene, renderer) {
    this.world = world;
    this.scene = scene;
    this.renderer = renderer;
    this.unitScale = 1.8; // people are drawn at 1.8 times true scale by default so they read from the game camera
    this.time = 0.6;
    this.nA = makeNoise(77);
    this.lighting = new Lighting(scene, renderer, { cloudShadows: true });

    // painted ground: colour map + a mask choosing the detail texture
    // (red = cobbles, green = bare earth, black = grass)
    const mk = (srgb) => {
      const canvas = makeCanvas(N * PX), base = makeCanvas(N * PX);
      const tex = new THREE.CanvasTexture(canvas);
      tex.flipY = false;
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return { canvas, base, tex, ctx: canvas.getContext('2d') };
    };
    this.gnd = mk(true);
    this.msk = mk(false);

    // The land the picture is made of: the map and, on a level whose country runs on past the map's edge (and is not
    // hidden by fog of war), `A` tiles more each way. All that is worked out about the lie of the land (its heights,
    // its crags, its shoreline, the colours it is painted) is worked out for the whole of that, in the same way and
    // as finely, so that nothing in the picture changes at the edge of the map.
    this.A = world._def?.apron && !world.seen ? BEYOND : 0;
    this.EN = N + 2 * this.A;
    this.layLand();
    if (this.A) {
      // (the ground out there as it is painted: see paintBase)
      const mkE = (srgb) => {
        const canvas = makeCanvas(this.EN * BEYOND_PX), tex = new THREE.CanvasTexture(canvas);
        tex.flipY = false;
        if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        return { canvas, tex, ctx: canvas.getContext('2d') };
      };
      this.gndE = mkE(true);
      this.mskE = mkE(false);
    }

    // terrain height as a texture, so the water knows how deep it is and where the shore runs
    // (four samples to the tile)
    const SS = (this.SS = this.EN * 4 + 1);
    this.shoreTex = new THREE.DataTexture(new Uint16Array(SS * SS * 4), SS, SS, THREE.RGBAFormat, THREE.HalfFloatType);
    this.shoreTex.magFilter = this.shoreTex.minFilter = THREE.LinearFilter;
    this.shoreH = new Float32Array(SS * SS);
    this.seaTime = { value: 0 }; // one clock for the water and the wet sand

    this.buildTerrainMesh();

    const wg = new THREE.PlaneGeometry(2800, 2800);
    wg.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wg, null);
    this.water.position.set(N / 2, 0, N / 2);
    this.water.receiveShadow = true;
    // the sea floor carries on beyond the island so open water looks the same everywhere
    this.seabed = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ roughness: 1 }));
    this.seabed.position.set(N / 2, -1.72, N / 2);
    scene.add(this.water, this.seabed);

    this.dyn = new THREE.Group(); // everything that is rebuilt on style change
    this.dyn.matrixAutoUpdate = false; // (it stands at the origin for good)
    scene.add(this.dyn);

    // warm light spilling from doorways at night: a fixed pool of lamps, moved to
    // whichever buildings are nearest the camera
    this.lamps = [];
    for (let i = 0; i < 7; i++) {
      const l = new THREE.PointLight('#ffb060', 0, 5.5, 1.7);
      l.visible = false;
      scene.add(l);
      this.lamps.push(l);
    }
    this.lampT = 0;
    // ...and, for every house however far off, the light its door and windows throw on the
    // ground: painted into a map of the land that the terrain adds to itself at night
    const gc = makeCanvas(N * GLOW_PX);
    this.glow = { canvas: gc, ctx: gc.getContext('2d'), tex: new THREE.CanvasTexture(gc), amt: { value: 0 }, sig: '' };
    this.glow.tex.flipY = false;
    this.glow.tex.colorSpace = THREE.SRGBColorSpace;

    // fog of war, where the world has it: the map of what is known, as the shaders read it
    SHROUD.u[0] = 0; SHROUD.u[1] = N;
    SHROUD.map.value = SHROUD.none;
    if (world.seen) {
      const data = new Uint8Array(N * N);
      const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
      tex.magFilter = tex.minFilter = THREE.LinearFilter;
      this.shroud = { data, tex, shown: new Float32Array(N * N), n: -1, src: null, busy: true };
      SHROUD.map.value = tex;
      SHROUD.u[0] = 1;
      this.updateShroud(0);
      // Nothing is known of what lies beyond the map either. The water and its bed run on out there as two
      // vast flat sheets, too coarse for the shaders to place the dark on exactly, so a plain black surround
      // lies over them from the map's edge outwards.
      const out = new THREE.Shape([[-1400, -1400], [1400, -1400], [1400, 1400], [-1400, 1400]].map(([x, y]) => new THREE.Vector2(x + N / 2, y + N / 2)));
      out.holes.push(new THREE.Path([[0.5, 0.5], [0.5, N - 0.5], [N - 0.5, N - 0.5], [N - 0.5, 0.5]].map(([x, y]) => new THREE.Vector2(x, y))));
      const og = new THREE.ShapeGeometry(out);
      og.rotateX(Math.PI / 2); // (x, y) -> (x, 0, y)
      const surround = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide, fog: false })); // (no haze: black is black)
      surround.material.defines = { HV_NO_SHROUD: '' };
      surround.position.y = 0.04;
      scene.add(surround);
      // ...and the land itself is a sheet with nothing under it: where it stands high at the map's edge, a camera
      // outside could look in beneath it. A black wall hangs from its edge all the way round.
      const V = N + 1, hv = world.hv, wall = [];
      const edge = (x0, z0, x1, z1) => {
        const h0 = hv[z0 * V + x0] + 0.02, h1 = hv[z1 * V + x1] + 0.02;
        wall.push(x0, h0, z0, x1, h1, z1, x0, -2, z0, x1, h1, z1, x1, -2, z1, x0, -2, z0);
      };
      for (let i = 0; i < N; i++) { edge(i, 0, i + 1, 0); edge(i, N, i + 1, N); edge(0, i, 0, i + 1); edge(N, i, N, i + 1); }
      const wg2 = new THREE.BufferGeometry();
      wg2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wall), 3));
      scene.add(new THREE.Mesh(wg2, surround.material));
    }

    this.bviews = new Map();
    this.uviews = new Map();
    this.fviews = new Map();
    this.rviews = new Map();
    this.models = new Map();
    this.ghosts = new Map();
    this.falling = [];
    this.wrecks = []; // buildings and walls on their way down (see collapse)
    this.shake = 0; // how hard the picture is being jolted (the game's camera reads it)
    this.shaking = [];
    this.stumps = [];
    this.rsites = new Map();
    this.smoke = [];
    // materials of smoke and of building sites that are done with, kept to be used again. (One thrown away takes its shader
    // with it when it is the last of its kind, and the next puff or the next plot stops the picture while that is made afresh.)
    this.puffMats = [];
    this.siteMats = new Map();
    this.sight = new Sight(); // what is in the picture, for leaving out what is not (cull.js)
    this.sound = () => {}; // set by the game: (name, x, z, options)
    this.treeT = 0;

    // placement helpers
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x7dff8a, transparent: true, opacity: 0.5, depthWrite: false });
    this.ghost = null;
    this.hiMat = new THREE.MeshBasicMaterial({ color: 0x7dff8a, transparent: true, opacity: 0.4, depthTest: false });
    this.hiMatBad = new THREE.MeshBasicMaterial({ color: 0xff5a4d, transparent: true, opacity: 0.45, depthTest: false });
    this.hiMatDoor = new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.6, depthTest: false });
    this.hiMatField = new THREE.MeshBasicMaterial({ color: 0xe9b83a, transparent: true, opacity: 0.55, depthTest: false }); // where a farm's plots will go
    const hg = new THREE.PlaneGeometry(0.92, 0.92);
    hg.rotateX(-Math.PI / 2);
    this.his = [];
    for (let i = 0; i < 120; i++) { // (enough for a long run of wall being laid out)
      const h = new THREE.Mesh(hg, this.hiMat);
      h.visible = false;
      h.renderOrder = 10;
      scene.add(h);
      this.his.push(h);
    }
    // the chosen building stands in a ring of warm light laid on the ground round its footings:
    // a gilt line with a soft glow either side, breathing slowly; the building itself hides the far side
    this.selMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { uHalf: { value: new THREE.Vector2(1, 1) }, uTime: this.seaTime, uIn: { value: 1 } },
      vertexShader: 'attribute vec2 aAt; varying vec2 vAt; void main() { vAt = aAt; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `
        uniform vec2 uHalf; uniform float uTime, uIn; varying vec2 vAt;
        float box( vec2 p, vec2 b, float r ) { vec2 q = abs( p ) - b + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }
        void main() {
          float d = box( vAt, uHalf * ( 1.0 + ( 1.0 - uIn ) * 0.25 ), 0.34 );
          float breath = 0.82 + 0.18 * sin( uTime * 2.4 );
          float line = smoothstep( 0.05, 0.018, abs( d ) );
          float glow = d > 0.0 ? exp( -d * 4.2 ) * 0.5 : exp( d * 3.0 ) * 0.3;
          float a = clamp( line * 0.92 + glow * breath, 0.0, 1.0 ) * uIn;
          vec3 gold = vec3( 1.0, 0.72, 0.2 ), cream = vec3( 1.0, 0.94, 0.72 );
          gl_FragColor = vec4( mix( gold, cream, line ) * ( 1.0 + line * 0.5 ), a );
        }`,
    });
    const SG = 14, sg = new THREE.BufferGeometry(), sidx = [];
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SG + 1) * (SG + 1) * 3), 3));
    sg.setAttribute('aAt', new THREE.BufferAttribute(new Float32Array((SG + 1) * (SG + 1) * 2), 2));
    for (let z = 0; z < SG; z++)
      for (let x = 0; x < SG; x++) { const a = z * (SG + 1) + x; sidx.push(a, a + SG + 1, a + 1, a + 1, a + SG + 1, a + SG + 2); }
    sg.setIndex(sidx);
    this.sel = new THREE.Mesh(sg, this.selMat);
    this.sel.frustumCulled = false;
    this.sel.renderOrder = 3;
    this.selGrid = SG;
    this.sel.visible = false;
    scene.add(this.sel);
  }

  // -------------------------------------------------------------- style ----

  setStyle(key) {
    this.styleKey = key;
    // (a level may ask for the look to be adjusted for its own country: `look` on its definition, laid over the style)
    const look = this.world._def?.look;
    const S = (this.style = look ? { ...STYLES[key], ...look } : STYLES[key]);
    this.pal = S.pal;
    this.time = S.time;
    this.lighting.apply(S, this.time);

    clearFades();
    disposeMaterials(this.mats);
    for (const m of [this.terrainMat, this.beyondMat, this.waterMat]) m?.dispose();
    this.mats = makeMaterials(S.pal);
    applyGlow(this.mats, S);
    for (const l of this.lamps) l.visible = !!S.night;
    this.glow.sig = '';
    const shore = { tex: this.shoreTex, time: this.seaTime, pal: S.pal, n: this.EN, origin: this.A };
    this.terrainMat = makeTerrainMaterial(this.gnd.tex, this.msk.tex, N, shore, S.night ? this.glow : null);
    this.terrain.material = this.terrainMat;
    if (this.A) {
      // the country beyond the map is the same ground, with its own painted maps (and it alone is far enough off to stand in the haze)
      this.beyondMat = makeTerrainMaterial(this.gndE.tex, this.mskE.tex, this.EN, shore, null, { origin: this.A, fog: true });
      for (const m of this.beyond || []) m.material = this.beyondMat;
    }
    this.waterMat = makeWaterMaterial(S.pal, this.shoreTex, this.EN, this.seaTime, this.A);
    this.waterMat.userData.u.uGlint.value = S.glint ?? 1;
    this.water.material = this.waterMat;
    this.seabed.material.color.set(S.pal.lakebed);
    this.rebuildAll();
  }

  setTime(t) { this.time = t; this.lighting.apply(this.style, t); }

  rebuildAll() {
    this.dragons?.dispose();
    this.dragons = null;
    this.fleet?.dispose();
    this.fleet = null;
    const kill = [];
    this.dyn.traverse((o) => { if (o.isMesh && !o.userData.sharedGeo) kill.push(o); });
    for (const o of kill) o.geometry.dispose();
    this.dyn.clear();
    for (const m of this.models.values()) {
      for (const p of m.parts) { p.geometry.dispose(); if (p.near && p.near !== p.geometry) p.near.dispose(); }
      for (const p of m.far) p.geometry.dispose();
      if (m.caster) m.caster.dispose();
      if (m.scaffold) for (const p of m.scaffold.parts) p.geometry.dispose();
    }
    this.models.clear();
    for (const m of this.rockModels || []) for (const p of m.parts) p.geometry.dispose();
    this.ghosts.clear();
    this.ghost = null;
    clearPeopleCache();
    this.bt = null; // battle markers are rebuilt with everything else
    this.bviews.clear();
    for (const v of this.uviews.values()) disposeVillager(v);
    this.uviews.clear();
    this.fviews.clear();
    this.rviews.clear();
    this.falling.length = 0;
    this.wrecks.length = 0;
    this.shaking.length = 0;
    this.stumps.length = 0;
    this.rsites.clear();
    for (const s of this.smoke) s.m.material.dispose();
    this.smoke.length = 0;
    this.cloudTex?.dispose(); this.cloudTex = null;
    for (const m of this.puffMats) m.dispose();
    this.puffMats.length = 0;
    for (const list of this.siteMats.values()) for (const m of list) m.dispose();
    this.siteMats.clear();
    this.cropGeo = cropGeometry();
    this.buildBits();
    this.buildBirds();
    this.nightT = 0;
    this.buildButterflies();

    this.paintBase(true);
    this.buildBeyond();
    this.buildTrees();
    this.buildRocks();
    (this.walls ||= new Walls(this)).build();
    this.buildProps();
    this.buildDecor();
    this.paintGround();
    this.applyQuality();
    // everybody who is about to be drawn is put on order now (figures.js), to be modelled while the rest of this goes on
    this.eviews = new Map(); // siege engines, which are not figures (see syncEngine)
    for (const u of this.world.units) if (!STATS[u.kind]?.engine && u.flyY == null && !isShip(u.kind)) wantFigure(u.kind, u.id, this.mats, this.pal, u.team != null ? TEAMS[u.team] : null);
  }

  // The fog of war lifting: the edge of the known land is soft (each tile takes after its neighbours), and newly
  // seen ground comes up out of the dark over a moment instead of snapping on.
  updateShroud(dt) {
    const sh = this.shroud, w = this.world, seen = w.seen;
    if (!sh || !seen) return;
    const fresh = sh.src !== seen; // a new game, or a saved one just put back: show it as it is, at once
    if (!fresh && !sh.busy && sh.n === w.seenN) return;
    sh.src = seen; sh.n = w.seenN;
    const k = fresh ? 1 : Math.min(1, dt * 2.6);
    let busy = false;
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        let t = 0;
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, nz = z + dz;
            if (nx >= 0 && nz >= 0 && nx < N && nz < N && seen[nz * N + nx]) t += dx || dz ? 1 : 2;
          }
        t /= 10;
        const i = z * N + x;
        let v = sh.shown[i];
        if (v === t) continue;
        v += (t - v) * k;
        if (Math.abs(t - v) < 0.004) v = t; else busy = true;
        sh.shown[i] = v;
        sh.data[i] = Math.round(v * 255);
      }
    sh.busy = busy;
    sh.tex.needsUpdate = true;
  }

  // ------------------------------------------------------------ terrain ----

  buildTerrainMesh() {
    // (a level with crags in it has a finer mesh, three points to the tile, so that the rock can stand up in
    // broken faces instead of lying in smooth mounds: see cragAt)
    const w = this.world, sub = (this.sub = w._def?.rocky ? 3 : 1), M = N * sub, V = M + 1;
    const pos = new Float32Array(V * V * 3), uv = new Float32Array(V * V * 2);
    const index = new Uint32Array(M * M * 6);
    for (let z = 0; z < V; z++)
      for (let x = 0; x < V; x++) {
        const i = z * V + x;
        pos[i * 3] = x / sub; pos[i * 3 + 2] = z / sub;
        uv[i * 2] = x / M; uv[i * 2 + 1] = z / M;
      }
    let k = 0;
    for (let z = 0; z < M; z++)
      for (let x = 0; x < M; x++) {
        const a = z * V + x, b = a + 1, c = a + V, d = c + 1;
        index[k++] = a; index[k++] = c; index[k++] = b;
        index[k++] = b; index[k++] = c; index[k++] = d;
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.terrain = new THREE.Mesh(g, null);
    this.terrain.receiveShadow = true;
    if (sub > 1) this.terrain.castShadow = true; // (crags throw shadows of their own)
    this.scene.add(this.terrain);
    if (sub > 1) {
      // (finding the ground under the pointer goes by a plain mesh, one point to the tile, however fine the drawn one is)
      const V1 = N + 1, p1 = new Float32Array(V1 * V1 * 3), i1 = new Uint32Array(N * N * 6);
      for (let z = 0, n = 0; z < V1; z++) for (let x = 0; x < V1; x++, n++) { p1[n * 3] = x; p1[n * 3 + 2] = z; }
      for (let z = 0, n = 0; z < N; z++) for (let x = 0; x < N; x++) { const a = z * V1 + x; i1[n++] = a; i1[n++] = a + V1; i1[n++] = a + 1; i1[n++] = a + 1; i1[n++] = a + V1; i1[n++] = a + V1 + 1; }
      const g1 = new THREE.BufferGeometry();
      g1.setAttribute('position', new THREE.BufferAttribute(p1, 3));
      g1.setIndex(new THREE.BufferAttribute(i1, 1));
      this.pickGround = new THREE.Mesh(g1, new THREE.MeshBasicMaterial());
    } else this.pickGround = this.terrain;
    this.updateTerrain();
  }

  // The heights the whole land goes by, a point to the tile: the map's own in the middle and, round them (where the
  // country runs on), hills that grow with distance from the map, so that the eye runs on to a horizon instead of
  // falling off into the sea. Nothing is ever built out there, so that part is worked out once.
  layLand() {
    const w = this.world, A = this.A, EN = this.EN, EV = EN + 1, V = N + 1, eh = (this.eh = new Float32Array(EV * EV));
    for (let j = 0; j < EV; j++)
      for (let i = 0; i < EV; i++) {
        const x = i - A, z = j - A;
        if (x >= 0 && z >= 0 && x <= N && z <= N) { eh[j * EV + i] = w.hv[z * V + x]; continue; } // (the map's own edge, so that the two meet)
        const out = Math.max(-x, -z, x - N, z - N), h = w.genHeight(x, z);
        const hills = smoothstep(5, 42, out) * 2.6 + (fbm(this.nA, x * 0.06 + 9, z * 0.06 + 4, 3) - 0.5) * smoothstep(3, 20, out) * 2.2;
        eh[j * EV + i] = h + hills * smoothstep(0.3, 0.9, h); // (none in the water or on a beach: they come in over the first rise behind it)
        // ...and the far rim of it goes down into the sea along a ragged coast, so that the country ends at a shore and not at a cut edge
        const coast = smoothstep(A - 15, A - 3, out + (fbm(this.nA, x * 0.07 + 31, z * 0.07 + 17, 2) - 0.5) * 12);
        if (coast > 0) eh[j * EV + i] += (-1.5 - eh[j * EV + i]) * coast;
      }
    // which tiles out there are crag (on the map the game itself says: world.ground)
    this.rockE = null;
    if (A && w._def?.rocky) {
      const rock = (this.rockE = new Uint8Array(EN * EN));
      for (let j = 0; j < EN; j++)
        for (let i = 0; i < EN; i++) {
          const x = i - A + 0.5, z = j - A + 0.5;
          if (x > 0 && z > 0 && x < N && z < N) continue;
          const h = this.landH(x, z);
          rock[j * EN + i] = h >= 0.04 && w.rockyAt(x, z, h) >= 0.5 ? 1 : 0;
        }
    }
  }
  // The height of the land anywhere, on the map or beyond it (off the lattice above)...
  landH(x, z) {
    const EN = this.EN, EV = EN + 1, e = this.eh;
    const fx = Math.max(0, Math.min(EN - 0.0001, x + this.A)), fz = Math.max(0, Math.min(EN - 0.0001, z + this.A));
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, o = j * EV + i;
    const a = e[o], b = e[o + 1], c = e[o + EV], d = e[o + EV + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }
  // ...and the same, asking the game itself wherever it has an answer.
  groundH(x, z) { return x >= 0 && z >= 0 && x <= N && z <= N ? this.world.heightAt(x, z) : this.landH(x, z); }
  // Is a tile crag? (On the map or beyond it.)
  rockAt(tx, tz) {
    if (tx >= 0 && tz >= 0 && tx < N && tz < N) return this.world.ground[tz * N + tx] === GROUND.ROCK;
    const R = this.rockE, i = tx + this.A, j = tz + this.A;
    return !!R && i >= 0 && j >= 0 && i < this.EN && j < this.EN && R[j * this.EN + i] === 1;
  }

  // How far in from the edge of the crags a spot is, in tiles (nothing on any ground that can be walked on, so
  // that whatever stands or walks there is on the same ground the game knows about).
  cragDepth(x, z) {
    const A = this.A, tx = Math.floor(x), tz = Math.floor(z);
    if (!this.rockAt(tx, tz)) return 0;
    let d = Math.min(x + A, z + A, N + A - x, N + A - z, 1.6); // (and nothing at the very edge of the land, where it stops)
    for (let j = tz - 2; j <= tz + 2; j++)
      for (let i = tx - 2; i <= tx + 2; i++) {
        if (i < -A || j < -A || i >= N + A || j >= N + A || this.rockAt(i, j)) continue;
        const dx = Math.max(i - x, 0, x - i - 1), dz = Math.max(j - z, 0, z - j - 1);
        d = Math.min(d, Math.hypot(dx, dz));
      }
    return d;
  }
  // What the crags add to the height of the ground there: broken crests and gullies, and the beds of the rock
  // standing out in ledges.
  cragAt(x, z, base = this.groundH(x, z)) {
    const d = this.cragDepth(x, z);
    if (d <= 0) return 0;
    const n = this.nA, k = smoothstep(0, 1.3, d), amp = this.world._def.relief ?? 1;
    const crest = 1 - Math.abs(2 * fbm(n, x * 0.41 + 7, z * 0.41 + 19, 2) - 1), fine = 1 - Math.abs(2 * n(x * 1.25 + 31, z * 1.25 + 3) - 1);
    let y = base + k * amp * (0.25 + crest * crest * 1.15 + fine * 0.42 - 0.3);
    // (ledges: the height gathered towards steps a little under a man's height apart, more so further in)
    const step = 0.62, f = y / step, r = Math.floor(f) + smoothstep(0.55, 0.95, f - Math.floor(f));
    y += (r * step - y) * 0.7 * k;
    return y - base;
  }
  // The same at a point of the drawn mesh (`i`, `j`: counted in the mesh's points from the corner of the whole
  // land). The crags never change: each is worked out once, the first time it is asked for.
  cragOf(i, j) {
    const s = this.sub, V = this.EN * s + 1, C = (this.cragY ||= new Float32Array(V * V).fill(NaN)), o = j * V + i;
    if (C[o] !== C[o]) { const x = i / s - this.A, z = j / s - this.A; C[o] = this.cragAt(x, z, this.groundH(x, z)); }
    return C[o];
  }
  // The ground as it is drawn: the height the game goes by, and the crags standing up out of it.
  groundY(x, z) {
    const h = this.groundH(x, z);
    if (this.sub === 1) return h;
    // (read off the mesh's own points)
    const s = this.sub, M = this.EN * s, fx = Math.max(0, Math.min(M - 0.001, (x + this.A) * s)), fz = Math.max(0, Math.min(M - 0.001, (z + this.A) * s));
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j;
    return h + (this.cragOf(i, j) * (1 - tx) + this.cragOf(i + 1, j) * tx) * (1 - tz) + (this.cragOf(i, j + 1) * (1 - tx) + this.cragOf(i + 1, j + 1) * tx) * tz;
  }

  updateTerrain() {
    const g = this.terrain.geometry, pos = g.attributes.position, w = this.world, hv = w.hv, sub = this.sub, A = this.A;
    // the lattice the whole land goes by is brought up to date, and what has changed in it since the last time noted
    const eh = this.eh, EV = this.EN + 1, V1 = N + 1;
    let x0 = N, z0 = N, x1 = -1, z1 = -1;
    for (let z = 0; z <= N; z++)
      for (let x = 0; x <= N; x++) {
        const o = (z + A) * EV + x + A, h = hv[z * V1 + x];
        if (eh[o] === h) continue;
        eh[o] = h;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (z < z0) z0 = z;
        if (z > z1) z1 = z;
      }
    if (sub === 1) for (let i = 0; i < hv.length; i++) pos.array[i * 3 + 1] = hv[i];
    else {
      const V = N * sub + 1, a = A * sub;
      for (let j = 0; j < V; j++)
        for (let i = 0; i < V; i++) pos.array[(j * V + i) * 3 + 1] = w.heightAt(i / sub, j / sub) + this.cragOf(i + a, j + a);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    this.joinEdge();
    g.computeBoundingSphere();
    g.computeBoundingBox();
    if (this.pickGround !== this.terrain) {
      const g1 = this.pickGround.geometry, p1 = g1.attributes.position;
      for (let i = 0; i < hv.length; i++) p1.array[i * 3 + 1] = hv[i];
      p1.needsUpdate = true;
      g1.computeBoundingSphere(); g1.computeBoundingBox();
    }
    // the shoreline: all of it the first time, and after that only round what has changed
    if (!this.shoreOpen) this.updateShore();
    else if (x1 >= x0) this.updateShore(x0 + A, z0 + A, x1 + A, z1 + A);
  }

  // Along the map's edge its mesh and that of the country beyond share their points: the same heights, and the same
  // slope for the light to fall on (each mesh by itself knows only its own side of the line, and the edge of the
  // map would show as a crease across every hillside).
  joinEdge() {
    const L = this.edge;
    if (!L) return;
    const T = this.terrain.geometry.attributes, tp = T.position.array, tn = T.normal.array, bp = L.pos.array, bn = L.nrm.array;
    let moved = false;
    for (let k = 0; k < L.pairs.length; k += 2) {
      const t = L.pairs[k] * 3, b = L.pairs[k + 1] * 3;
      if (bp[b + 1] !== tp[t + 1]) { bp[b + 1] = tp[t + 1]; moved = true; }
      tn[t] = bn[b]; tn[t + 1] = bn[b + 1]; tn[t + 2] = bn[b + 2];
    }
    T.normal.needsUpdate = true;
    if (moved) L.pos.needsUpdate = true;
  }

  // The shoreline as the water and ground shaders see it, four samples to the
  // tile: r = ground height, smoothed so the waterline has no corners;
  // g = distance out from the waterline in tiles (negative just inland);
  // b = how open the water is (1 sea, 0 lake or pond); a = how steep the beach is.
  // It covers the whole land (see the constructor). (x0, z0)-(x1, z1) is the part of the lattice that has changed
  // since the last time, in tiles from the corner of the whole land; nothing given, all of it is worked out.
  updateShore(x0 = 0, z0 = 0, x1 = this.EN, z1 = this.EN) {
    const hv = this.eh, EN = this.EN, V = EN + 1, SS = this.SS, FAR = 8;
    // What a change alters reaches FAR tiles from it and hardly further (the distance to the waterline is kept no
    // further out than that), so that much round it and a little more is written afresh: and it is worked out with
    // as much again round that, so that where the working stops has no say in what is written.
    const c0x = Math.max(0, x0 - FAR - 2), c0z = Math.max(0, z0 - FAR - 2), c1x = Math.min(EN, x1 + FAR + 2), c1z = Math.min(EN, z1 + FAR + 2);
    const t0x = Math.max(0, c0x - FAR), t0z = Math.max(0, c0z - FAR), t1x = Math.min(EN, c1x + FAR), t1z = Math.min(EN, c1z + FAR);
    const nx = t1x - t0x, nz = t1z - t0z, sx = nx * 4 + 1, sz = nz * 4 + 1, lx = nx + 1, lz = nz + 1; // (samples and lattice points in the working)
    // a smooth curve through the height grid, along x and then along z
    const cr = (a, b, c, e, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - e + t * (3 * (b - c) + e - a)));
    const rz0 = Math.max(0, t0z - 1), rz1 = Math.min(EN, t1z + 2);
    const row = new Float32Array((rz1 - rz0 + 1) * sx), H = new Float32Array(sx * sz);
    for (let z = rz0; z <= rz1; z++)
      for (let i = 0; i < sx; i++) {
        const gi = t0x * 4 + i, xa = Math.min(EN - 1, gi >> 2), o = z * V + xa;
        row[(z - rz0) * sx + i] = cr(hv[o - (xa > 0 ? 1 : 0)], hv[o], hv[o + 1], hv[o + (xa < EN - 1 ? 2 : 1)], gi / 4 - xa);
      }
    for (let j = 0; j < sz; j++) {
      const gj = t0z * 4 + j, za = Math.min(EN - 1, gj >> 2), t = gj / 4 - za;
      const r0 = ((za > 0 ? za - 1 : za) - rz0) * sx, r1 = (za - rz0) * sx, r2 = r1 + sx, r3 = ((za < EN - 1 ? za + 2 : za + 1) - rz0) * sx;
      for (let i = 0; i < sx; i++) H[j * sx + i] = cr(row[r0 + i], row[r1 + i], row[r2 + i], row[r3 + i], t);
    }
    // distance from the waterline: exact beside it, then spread outwards over the water
    const D = new Float32Array(sx * sz), slope = new Float32Array(sx * sz);
    for (let j = 0; j < sz; j++)
      for (let i = 0; i < sx; i++) {
        const o = j * sx + i, h = H[o];
        const l = H[i > 0 ? o - 1 : o], r = H[i < sx - 1 ? o + 1 : o], u = H[j > 0 ? o - sx : o], b = H[j < sz - 1 ? o + sx : o];
        const g = Math.hypot((r - l) * (i > 0 && i < sx - 1 ? 2 : 4), (b - u) * (j > 0 && j < sz - 1 ? 2 : 4));
        slope[o] = Math.max(0.04, Math.min(2, g));
        const edge = h < 0 ? l >= 0 || r >= 0 || u >= 0 || b >= 0 : l < 0 || r < 0 || u < 0 || b < 0;
        D[o] = edge ? Math.max(-0.25, Math.min(0.25, -h / Math.max(0.04, g))) : h < 0 ? FAR : -0.25;
      }
    const NX = [-1, 0, -1, 1, -2, -1, 1, 2], NZ = [0, -1, -1, -1, -1, -2, -2, -1], NW = [0.25, 0.25, 0.3536, 0.3536, 0.559, 0.559, 0.559, 0.559];
    for (let dir = 1; dir >= -1; dir -= 2)
      for (let j = dir > 0 ? 0 : sz - 1; j >= 0 && j < sz; j += dir)
        for (let i = dir > 0 ? 0 : sx - 1; i >= 0 && i < sx; i += dir) {
          const o = j * sx + i;
          if (H[o] >= 0) continue;
          let v = D[o];
          for (let k = 0; k < 8; k++) {
            const x = i + NX[k] * dir, z = j + NZ[k] * dir;
            if (x < 0 || z < 0 || x >= sx || z >= sz) continue;
            const q = D[z * sx + x];
            if (q >= 0 && q + NW[k] < v) v = q + NW[k];
          }
          D[o] = v;
        }
    // round the lines of equal distance off away from the beach, so wave fronts sweep
    // round a bay instead of meeting at a point
    {
      const A = new Float32Array(sx * sz), W = new Float32Array(sx * sz), B = new Float32Array(sx * sz);
      for (let o = 0; o < sx * sz; o++) { W[o] = H[o] < 0 ? 1 : 0; A[o] = H[o] < 0 ? D[o] : 0; }
      for (let pass = 0; pass < 3; pass++)
        for (const [src, step, n] of [[A, 1, sx], [B, sx, sz]]) {
          const dst = src === A ? B : A;
          for (let j = 0; j < sz; j++)
            for (let i = 0; i < sx; i++) {
              const o = j * sx + i, c = step === 1 ? i : j;
              let sum = 0, wt = 0;
              for (let k = -2; k <= 2; k++) {
                if (c + k < 0 || c + k >= n) continue;
                const q = o + k * step;
                sum += src[q] * W[q]; wt += W[q];
              }
              dst[o] = wt ? sum / wt : 0;
            }
        }
      for (let o = 0; o < sx * sz; o++) if (H[o] < 0) D[o] += (A[o] - D[o]) * smoothstep(0.15, 0.9, D[o]);
    }
    // how open the water is: the share of the horizon, looking out from each spot, that is
    // unbroken water for as far as can be seen. The sea coast sees half of it, a lagoon only
    // its mouth, a pond none; each beach then takes after the water it borders.
    let O = new Float32Array(lx * lz).fill(-1);
    const inland = !!this.world.inland;
    for (let z = 0; z < lz; z++)
      for (let x = 0; x < lx; x++) {
        const gx = t0x + x, gz = t0z + z;
        if (hv[gz * V + gx] >= 0) continue;
        // (water a long way from any shore is the open sea, or the middle of a lake, without looking: nothing is drawn
        // by it out there. Only where the working itself stops short of FAR tiles off can that not be told.)
        const sure = (t0x === 0 || x >= FAR) && (t1x === EN || nx - x >= FAR) && (t0z === 0 || z >= FAR) && (t1z === EN || nz - z >= FAR);
        if (sure && D[z * 4 * sx + x * 4] > FAR - 0.5) { O[z * lx + x] = inland ? 0 : 1; continue; }
        let open = 0;
        for (let a = 0; a < 16; a++) {
          const dx = Math.cos(a * 0.3927) * 0.7, dz = Math.sin(a * 0.3927) * 0.7;
          for (let px = gx + dx, pz = gz + dz, n = 0; ; px += dx, pz += dz, n++) {
            if (px < 0 || pz < 0 || px > EN || pz > EN || n > 90) { if (!inland) open++; break; } // (inland, water that runs off the land is a river going on its way, not the sea)
            if (hv[Math.round(pz) * V + Math.round(px)] >= 0) break;
          }
        }
        O[z * lx + x] = smoothstep(0.17, 0.42, open / 16);
      }
    for (let pass = 0; pass < 5; pass++) {
      const P = O.slice();
      for (let z = 0; z < lz; z++)
        for (let x = 0; x < lx; x++) {
          const o = z * lx + x;
          let sum = 0, cnt = 0;
          for (let k = 0; k < 4; k++) {
            const qx = x + (k === 0) - (k === 1), qz = z + (k === 2) - (k === 3);
            if (qx < 0 || qz < 0 || qx > nx || qz > nz || O[qz * lx + qx] < 0) continue;
            sum += O[qz * lx + qx]; cnt++;
          }
          // land joins in from the water's edge; water is smoothed a little
          if (cnt) P[o] = O[o] < 0 ? sum / cnt : (O[o] * 2 + sum) / (2 + cnt);
        }
      O = P;
    }
    // what was worked out is written down (all but the margin it was worked out with)
    const OO = (this.shoreOpen ||= new Float32Array(V * V)), HH = this.shoreH, d = this.shoreTex.image.data;
    for (let z = c0z; z <= c1z; z++) for (let x = c0x; x <= c1x; x++) OO[z * V + x] = O[(z - t0z) * lx + x - t0x];
    const hf = THREE.DataUtils.toHalfFloat;
    for (let gj = c0z * 4; gj <= c1z * 4; gj++)
      for (let gi = c0x * 4; gi <= c1x * 4; gi++) {
        const i = gi - t0x * 4, j = gj - t0z * 4, o = j * sx + i, G = gj * SS + gi;
        const xa = Math.min(nx - 1, i >> 2), za = Math.min(nz - 1, j >> 2), tx = i / 4 - xa, tz = j / 4 - za, c = za * lx + xa;
        const e = (Math.abs(O[c]) * (1 - tx) + Math.abs(O[c + 1]) * tx) * (1 - tz) + (Math.abs(O[c + lx]) * (1 - tx) + Math.abs(O[c + lx + 1]) * tx) * tz;
        HH[G] = H[o];
        d[G * 4] = hf(Math.max(-4, Math.min(8, H[o])));
        d[G * 4 + 1] = hf(D[o]);
        d[G * 4 + 2] = hf(e);
        d[G * 4 + 3] = hf(slope[o]);
      }
    this.shoreTex.needsUpdate = true;
  }

  // the smoothed ground height the shore shaders use, so the painted sand follows the same line
  shoreHeightAt(x, z) {
    const S = this.SS, fx = Math.max(0, Math.min(S - 1.001, (x + this.A) * 4)), fz = Math.max(0, Math.min(S - 1.001, (z + this.A) * 4));
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, o = j * S + i, H = this.shoreH;
    return (H[o] * (1 - tx) + H[o + 1] * tx) * (1 - tz) + (H[o + S] * (1 - tx) + H[o + S + 1] * tx) * tz;
  }

  // how open the water nearest a spot is (1 the sea, 0 a pond): see updateShore
  openAt(x, z) {
    const EN = this.EN, V = EN + 1, O = this.shoreOpen;
    x += this.A; z += this.A;
    const x0 = Math.max(0, Math.min(EN - 1, x | 0)), z0 = Math.max(0, Math.min(EN - 1, z | 0)), fx = Math.max(0, Math.min(1, x - x0)), fz = Math.max(0, Math.min(1, z - z0)), o = z0 * V + x0;
    return (Math.abs(O[o]) * (1 - fx) + Math.abs(O[o + 1]) * fx) * (1 - fz) + (Math.abs(O[o + V]) * (1 - fx) + Math.abs(O[o + V + 1]) * fx) * fz;
  }

  // The country beyond the map (on a level where it runs on: see the constructor), drawn as the map itself is: the
  // same ground, painted the same way (paintBase), on a mesh that is as fine as the map's own beside the map, with
  // the crags standing up in it, and coarser only well away. So there is no line in the picture where the map stops.
  buildBeyond() {
    const w = this.world, A = this.A;
    if (this.beyond || !A) return;
    const s = this.sub, EN = this.EN, lo = A * s, hi = (A + N) * s, all = EN * s, TV = N * s + 1;
    // The lines of the mesh, counted in points of the map's own mesh from the corner of the whole land: as close
    // together as the map's for `fine` tiles out from it, then wider apart by stages. (They stay close for longer
    // to the south of the map and to either side of it than to the north, which is only ever seen from far off:
    // see beyondShare.)
    const lines = (fine) => {
      const out = [];
      for (let d = 0; d < lo; ) { const t = d / s; d = Math.min(lo, d + (s === 1 ? (t < fine * 2 ? 1 : 2) : t < fine ? 1 : t < fine * 2 ? 2 : 3)); out.push(d); }
      return out;
    };
    const axis = (before, after) => {
      const ax = before.map((d) => lo - d).reverse();
      for (let i = lo; i <= hi; i++) ax.push(i);
      for (const d of after) ax.push(hi + d);
      return ax;
    };
    const far = lines(10), near = lines(20), ax = axis(near, near), az = axis(far, near), n0 = near.length, m0 = far.length; // (n0, m0: the lines that are the map's own west and north edges)
    const n = ax.length, nz = az.length, pos = new Float32Array(n * nz * 3), nrm = new Float32Array(n * nz * 3), uv = new Float32Array(n * nz * 2);
    const tp = this.terrain.geometry.attributes.position.array;
    for (let q = 0, o = 0; q < nz; q++)
      for (let p = 0; p < n; p++, o++) {
        const i = ax[p], j = az[q], x = (i - lo) / s, z = (j - lo) / s;
        pos[o * 3] = x; pos[o * 3 + 2] = z;
        // (where the map lies its own points are taken, so that the slope of the ground is known right across the line between the two)
        pos[o * 3 + 1] = i >= lo && i <= hi && j >= lo && j <= hi ? tp[((j - lo) * TV + i - lo) * 3 + 1] : this.landH(x, z) + (s > 1 ? this.cragOf(i, j) : 0);
        uv[o * 2] = i / all; uv[o * 2 + 1] = j / all;
      }
    // which way each point of it faces: worked out as three does for a mesh, from the faces that meet there
    const face = (a, b, c) => {
      const ux = pos[c] - pos[b], uy = pos[c + 1] - pos[b + 1], uz = pos[c + 2] - pos[b + 2], vx = pos[a] - pos[b], vy = pos[a + 1] - pos[b + 1], vz = pos[a + 2] - pos[b + 2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      for (const o of [a, b, c]) { nrm[o] += fx; nrm[o + 1] += fy; nrm[o + 2] += fz; }
    };
    for (let q = 0; q < nz - 1; q++)
      for (let p = 0; p < n - 1; p++) {
        const a = (q * n + p) * 3, b = a + 3, c = a + n * 3, d = c + 3;
        face(a, c, b); face(b, c, d);
      }
    for (let o = 0; o < nrm.length; o += 3) {
      const l = Math.hypot(nrm[o], nrm[o + 1], nrm[o + 2]) || 1;
      nrm[o] /= l; nrm[o + 1] /= l; nrm[o + 2] /= l;
    }
    // It is drawn in pieces (which share the one list of points), so that the pieces out of sight are not drawn at all.
    const posA = new THREE.BufferAttribute(pos, 3), nrmA = new THREE.BufferAttribute(nrm, 3), uvA = new THREE.BufferAttribute(uv, 2);
    const cuts = (a, at) => at.map((t) => a.findIndex((i) => i >= (t + A) * s));
    const cut = cuts(ax, [-A, -15, 0, N / 2, N, N + 15, N + A]), cutZ = cuts(az, [-A, -15, 0, N / 2, N, N + 15, N + 30, N + A]);
    this.beyond = [];
    for (let cq = 0; cq + 1 < cutZ.length; cq++)
      for (let cp = 0; cp + 1 < cut.length; cp++) {
        const idx = [];
        let y0 = Infinity, y1 = -Infinity;
        for (let q = cutZ[cq]; q < cutZ[cq + 1]; q++)
          for (let p = cut[cp]; p < cut[cp + 1]; p++) {
            if (ax[p] >= lo && ax[p + 1] <= hi && az[q] >= lo && az[q + 1] <= hi) continue; // the map itself lies here
            const a = q * n + p, b = a + 1, c = a + n, d = c + 1;
            const ya = pos[a * 3 + 1], yb = pos[b * 3 + 1], yc = pos[c * 3 + 1], yd = pos[d * 3 + 1], high = Math.max(ya, yb, yc, yd);
            if (high < -1.2) continue; // deep water: the sea's own bed lies under it already
            idx.push(a, c, b, b, c, d);
            y0 = Math.min(y0, ya, yb, yc, yd); y1 = Math.max(y1, high);
          }
        if (!idx.length) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', posA); g.setAttribute('normal', nrmA); g.setAttribute('uv', uvA);
        g.setIndex(idx);
        g.boundingBox = new THREE.Box3(new THREE.Vector3(pos[cut[cp] * 3], y0, pos[cutZ[cq] * n * 3 + 2]), new THREE.Vector3(pos[cut[cp + 1] * 3], y1, pos[cutZ[cq + 1] * n * 3 + 2]));
        g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
        const m = new THREE.Mesh(g, this.beyondMat);
        m.receiveShadow = true;
        m.castShadow = s > 1 && cp > 0 && cp < 5 && cq > 0 && cq < 6; // (crags near the map throw shadows as the map's own do)
        m.matrixAutoUpdate = false;
        this.scene.add(m);
        this.beyond.push(m);
      }
    // the points the two meshes share along the map's edge: [the map's, this one's] (see joinEdge)
    const pairs = [];
    for (let k = 0; k < TV; k++)
      for (const [i, j] of [[k, 0], [k, TV - 1], [0, k], [TV - 1, k]]) pairs.push(j * TV + i, (m0 + j) * n + n0 + i);
    this.edge = { pairs, pos: posA, nrm: nrmA };
    this.joinEdge();
    // trees on the nearer part of it, thinning with distance (they are drawn with the map's own)
    const rng = mulberry32(91), R = BEYOND_GROWS, wide = N + 2 * R.side, deep = N + R.north + R.south;
    this.beyondTrees = [];
    for (let k = Math.round((wide * deep - N * N) * 0.5); k > 0 && this.beyondTrees.length < 900; k--) {
      const x = -R.side + rng() * wide, z = -R.north + rng() * deep, out = Math.max(-x, -z, x - N, z - N);
      if (out < 0.3 || rng() >= this.beyondShare(x, z)) continue;
      const y = this.landH(x, z);
      if (y < 0.35 || w.forestAt(x, z) < 0.5 + rng() * 0.12 || w.rockyAt(x, z, y) > 0.3 || w.dryAt(x, z, y) > 0.5) continue;
      const pine = y > 2.2 || w.snowAt(x, z, y) > 0.2 || fbm(w.nR, x * 0.07 + 30, z * 0.07, 2) > 0.56;
      this.beyondTrees.push({ id: 900000 + k, x: Math.floor(x), z: Math.floor(z), ox: x - Math.floor(x) - 0.5, oz: z - Math.floor(z) - 0.5, y, type: pine ? 'pine' : w.species(x, z, rng()), growth: 1, rot: rng() * 6.3, scale: 0.8 + rng() * 0.7, tint: rng() });
    }
  }

  // Natural ground: meadow, forest floor, shoreline, lake bed.
  // (`beyond`: the country past the map's edge as well, which is painted once for each look and never changes after)
  paintBase(beyond = false) {
    const w = this.world, P = this.pal;
    const S = N * 4;
    const small = this.small || (this.small = makeCanvas(S)), smallM = this.smallM || (this.smallM = makeCanvas(S));
    const sctx = small.getContext('2d'), mctx = smallM.getContext('2d');
    const img = sctx.createImageData(S, S), imgM = mctx.createImageData(S, S);
    const d = img.data, dm = imgM.data;
    const cA = hexRgb(P.grassA), cB = hexRgb(P.grassB), cD = hexRgb(P.grassDark), cDry = hexRgb(P.grassDry);
    const cF1 = hexRgb(P.forestA), cF2 = hexRgb(P.forestB);
    const cS = hexRgb(P.sand), cW = hexRgb(P.sandWet), cL = hexRgb(P.lakebed), cR = hexRgb(P.stoneDark);
    const [cDirt, cDust] = (w._def?.earth || ['#6a5236', '#7c7244']).map(hexRgb), [cRk, cCrag] = (w._def?.rock || [P.stoneDark, '#857e72']).map(hexRgb); // (and its own rock: grey in the mountains, sandstone on the dry downs) // bare brown earth, and the dry grass that comes and goes on it (a level can have its own: frozen ground)
    const land = !!w.biome || !!w._def; // (levels III on: see world.rockyAt, dryAt, snowAt)
    // one point of the ground, on the map or beyond it: its colour into `d` and what it is made of into `dm`, at `o`
    const paint = (x, z, d, dm, o) => {
        // (deep water first: there is nothing to its bed but the one colour)
        const hs = this.shoreHeightAt(x, z);
        if (hs < -1.2) { d[o] = cL[0]; d[o + 1] = cL[1]; d[o + 2] = cL[2]; d[o + 3] = 255; dm[o] = 0; dm[o + 1] = 255; dm[o + 2] = 0; dm[o + 3] = 255; return; }
        const h = this.groundH(x, z);
        const n1 = fbm(this.nA, x * 0.11, z * 0.11, 3), n2 = this.nA(x * 0.9 + 70, z * 0.9 + 3), n3 = fbm(this.nA, x * 0.31 + 40, z * 0.31 + 9, 2);
        let c = mix(cA, cB, smoothstep(0.3, 0.7, n1));
        c = mix(c, cD, smoothstep(0.52, 0.75, n3) * 0.55);
        c = mix(c, cDry, smoothstep(0.62, 0.82, n1) * smoothstep(0.4, 0.6, n2) * 0.3);
        // under the trees: leaf litter and bare, shaded earth
        const forest = smoothstep(0.46, 0.66, w.forestAt(x, z) + (n2 - 0.5) * 0.12);
        c = mix(c, mix(cF1, cF2, n3), forest * 0.8);
        let earth = forest * (0.35 + n2 * 0.4);
        let crag = 0; // (bare rock: the ground shader draws its beds and joints, see makeTerrainMaterial)
        const k = 0.9 + n2 * 0.2;
        c = [c[0] * k, c[1] * k, c[2] * k];
        const nE0 = land ? fbm(this.nA, x * 0.53 + 21, z * 0.53 + 15, 2) : 0;
        if (!land) {
          const rocky = smoothstep(2.4, 3.5, h) * 0.5;
          c = mix(c, cR, rocky);
          earth = Math.max(earth, rocky);
        } else {
          // a later level's own country: ground too dry for grass, scree giving way to bare crag, and snow
          const dry = w.dryAt(x, z, h);
          if (dry > 0.01) {
            const k = smoothstep(0.12, 0.62, dry + (n2 - 0.5) * 0.2), kD = 0.9 + n3 * 0.2;
            // (never quite bare: something of the turf shows through, more where the finer noise says so)
            c = mix(c, mix(cDirt, cDust, smoothstep(0.34, 0.76, n1 + (nE0 - 0.5) * 0.5)).map((v) => v * kD), k * (0.78 + nE0 * 0.2));
            earth = Math.max(earth, k * (0.45 + nE0 * 0.5));
          }
          const rocky = w.rockyAt(x, z, h), snow = w.snowAt(x, z, h);
          // how steeply the ground stands here: a steep face is darker rock, and holds no snow
          const steep = rocky > 0.01 || snow > 0.01 ? Math.hypot(this.groundY(x + 0.3, z) - this.groundY(x - 0.3, z), this.groundY(x, z + 0.3) - this.groundY(x, z - 0.3)) / 0.6 : 0;
          if (rocky > 0.01) {
            const k = smoothstep(0.1, 0.58, rocky + (n2 - 0.5) * 0.14);
            // (the beds of the rock show as bands along the face of a crag)
            // and its joints as dark veins across it
            const vein = 1 - Math.abs(2 * fbm(this.nA, x * 0.83 + 3, z * 0.83 + 8, 2) - 1);
            const bed = (0.9 + 0.12 * Math.sin(h * 7.5 + n1 * 9) + (n3 - 0.5) * 0.3) * (1.16 - smoothstep(0.4, 1.8, steep) * 0.5) * (1 - smoothstep(0.8, 0.97, vein) * 0.32);
            c = mix(c, mix(cRk, cCrag, smoothstep(0.3, 0.7, n1)).map((v) => v * bed), k * 0.96);
            earth = Math.max(earth, k);
            crag = smoothstep(0.42, 0.6, rocky);
          }
          if (snow > 0.01) {
            const k = smoothstep(0.18, 0.62, snow + (n2 - 0.5) * 0.22 - smoothstep(1.0, 2.2, steep) * 0.72), kS = 0.95 + n3 * 0.07;
            c = mix(c, [236 * kS, 241 * kS, 248 * kS], k * 0.97);
            earth = Math.max(earth * (1 - k * 0.5), k * 0.35);
            crag *= 1 - k * 0.85; // (snow lies over the beds and joints of the rock)
          }
        }
        // shoreline: the turf gives out along a ragged edge with a fringe of dry grass;
        // the sand is pale and dry at the top of the beach and darker and damp by the water
        // (the waves themselves and the sand they wet are drawn live, see SHORE_GLSL)
        const nE = fbm(this.nA, x * 0.47 + 11, z * 0.47 + 5, 3);
        const top = hs + (nE - 0.5) * 0.3 + (n2 - 0.5) * 0.07;
        // (in the later levels a pond or a river has a narrower margin than the sea, and darker: more mud than sand)
        const open = land ? this.openAt(x, z) : 1, sh = 0.5 + open * 0.5;
        const shore = 1 - smoothstep(0.2 * sh, 0.36 * sh, top);
        c = mix(c, cDry, smoothstep(0.2 * sh, 0.34 * sh, top) * (1 - smoothstep(0.36 * sh, 0.56, top)) * 0.45);
        const damp = 1 - smoothstep(0.0, 0.2, hs + (nE - 0.5) * 0.1);
        const kS = 0.94 + n3 * 0.12;
        c = mix(c, mix(cS, cW, Math.min(1, damp * 0.4 + (1 - open) * 0.55)).map((v) => v * kS * (0.86 + open * 0.14)), shore);
        earth = Math.max(earth, shore);
        if (hs < 0) c = mix(cL, c, smoothstep(-1.15, -0.22, hs));
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
        dm[o] = 0; dm[o + 1] = earth * 255; dm[o + 2] = crag * 255; dm[o + 3] = 255;
    };
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) paint((px + 0.5) / 4, (py + 0.5) / 4, d, dm, (py * S + px) * 4);
    sctx.putImageData(img, 0, 0);
    mctx.putImageData(imgM, 0, 0);
    for (const [src, dst] of [[small, this.gnd.base], [smallM, this.msk.base]]) {
      const ctx = dst.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, 0, 0, N * PX, N * PX);
    }
    if (beyond && this.A) {
      // The country beyond the map: one picture of the whole land, in which the map's own part is a copy of the map's
      // (the two are drawn side by side, and have to agree along the line where they meet).
      const A = this.A, Q = BEYOND_PX, SE = this.EN * Q, a0 = (A + 1) * Q, a1 = (A + N - 1) * Q;
      const raw = makeCanvas(SE), rawM = makeCanvas(SE), rctx = raw.getContext('2d'), rmctx = rawM.getContext('2d');
      const im = rctx.createImageData(SE, SE), imM = rmctx.createImageData(SE, SE); // (clear to begin with: what is left so is the map)
      for (let py = 0; py < SE; py++)
        for (let px = 0; px < SE; px++) {
          if (px >= a0 && px < a1 && py >= a0 && py < a1) continue;
          paint((px + 0.5) / Q - A, (py + 0.5) / Q - A, im.data, imM.data, (py * SE + px) * 4);
        }
      rctx.putImageData(im, 0, 0);
      rmctx.putImageData(imM, 0, 0);
      for (const [T, over, src] of [[this.gndE, raw, small], [this.mskE, rawM, smallM]]) {
        T.ctx.imageSmoothingEnabled = true;
        T.ctx.imageSmoothingQuality = 'high';
        T.ctx.drawImage(src, A * Q, A * Q, N * Q, N * Q);
        T.ctx.drawImage(over, 0, 0);
        T.tex.needsUpdate = true;
      }
    }
  }

  // Everything people have done to the ground: yards, fields, roads.
  paintGround() {
    const w = this.world, P = this.pal, s = PX;
    const G = this.gnd.ctx, K = this.msk.ctx;
    for (const [ctx, base] of [[G, this.gnd.base], [K, this.msk.base]]) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.drawImage(base, 0, 0);
    }
    const EARTH = '#00ff00', COBBLE = '#ff0000';

    const soft = (ctx, x, z, rx, rz, color, alpha) => {
      ctx.save();
      ctx.translate(x * s, z * s);
      ctx.scale(rx * s, rz * s);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, rgba(color, alpha));
      g.addColorStop(0.55, rgba(color, alpha * 0.85));
      g.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    for (const r of w.rocks.values()) {
      soft(G, r.x + 0.5, r.z + 0.5, 0.85, 0.85, P.dirt, 0.6);
      soft(K, r.x + 0.5, r.z + 0.5, 0.85, 0.85, EARTH, 0.8);
    }
    for (const b of w.buildings) {
      // (a wall has only the strip of trodden earth it stands on)
      if (b.def.ring && b.w === 1) { soft(G, b.cx, b.cz, 0.68, 0.68, P.dirt, 0.8); soft(K, b.cx, b.cz, 0.68, 0.68, EARTH, 0.9); continue; }
      soft(G, b.cx, b.cz + 0.3, b.w / 2 + 0.75, b.h / 2 + 0.8, P.dirt, 0.92);
      soft(K, b.cx, b.cz + 0.3, b.w / 2 + 0.75, b.h / 2 + 0.8, EARTH, 1);
    }
    // seams of coal, iron and gold show at the surface: dark, rust-red and yellow earth
    if (w.seams) {
      for (let i = 0; i < N * N; i++) {
        const k = w.oreAt[i];
        if (!k) continue;
        const rng = mulberry32(i * 71 + 5), x = (i % N) + 0.5, z = ((i / N) | 0) + 0.5;
        soft(G, x + (rng() - 0.5) * 0.3, z + (rng() - 0.5) * 0.3, 0.8, 0.8, ORE_EARTH[k], 0.62);
        soft(K, x, z, 0.8, 0.8, EARTH, 0.9);
        for (let j = 0; j < 4; j++) soft(G, x + (rng() - 0.5) * 0.9, z + (rng() - 0.5) * 0.9, 0.14 + rng() * 0.12, 0.12 + rng() * 0.1, ORE_FLECK[k], 0.85);
      }
    }
    // where the enemy burnt a house down the ground stays black
    for (const sc of w.scorch || []) {
      soft(G, sc.x, sc.z, sc.r, sc.r * 0.85, '#241c16', 0.82);
      soft(K, sc.x, sc.z, sc.r, sc.r * 0.85, EARTH, 1);
    }
    // a camp wears the grass away: bare earth under every tent, and a trodden ring round the fire
    for (const p of w.props || []) {
      if (p.afloat) continue;
      const r = p.kind === 'fire' ? 2.6 : p.kind === 'tent' ? 1.5 : p.kind === 'stones' || p.kind === 'ruin' ? 2.1 : 0.95;
      soft(G, p.x + 0.5, p.z + 0.5, r, r, P.dirt, p.kind === 'fire' ? 0.8 : 0.7);
      soft(K, p.x + 0.5, p.z + 0.5, r, r, EARTH, 0.9);
    }

    // ploughed fields
    for (const f of w.fields.values()) {
      const x = f.x * s, z = f.z * s;
      G.fillStyle = P.soil;
      G.fillRect(x - 1, z - 1, s + 2, s + 2);
      K.fillStyle = EARTH;
      K.fillRect(x - 1, z - 1, s + 2, s + 2);
      G.strokeStyle = 'rgba(0,0,0,0.28)';
      G.lineWidth = 1.6;
      G.beginPath();
      for (let k = 0; k < 6; k++) { G.moveTo(x, z + ((k + 0.5) * s) / 6); G.lineTo(x + s, z + ((k + 0.5) * s) / 6); }
      G.stroke();
      G.strokeStyle = 'rgba(190,150,110,0.14)';
      G.beginPath();
      for (let k = 0; k < 6; k++) { G.moveTo(x, z + (k * s) / 6); G.lineTo(x + s, z + (k * s) / 6); }
      G.stroke();
    }

    const road = w.road;
    const at = (x, z) => (w.inb(x, z) ? road[z * N + x] : 0);
    const trace = (ctx, cls) => {
      ctx.beginPath();
      for (let z = 0; z < N; z++)
        for (let x = 0; x < N; x++) {
          if (road[z * N + x] !== cls) continue;
          const cx = (x + 0.5) * s, cz = (z + 0.5) * s;
          const nb = cls === 2 ? (a, b) => at(a, b) === 2 : (a, b) => at(a, b) >= 1;
          const line = (dx, dz) => { ctx.moveTo(cx, cz); ctx.lineTo(cx + dx * s, cz + dz * s); };
          line(0.001, 0);
          if (nb(x + 1, z)) line(1, 0);
          if (nb(x, z + 1)) line(0, 1);
          if (nb(x + 1, z + 1) && !nb(x + 1, z) && !nb(x, z + 1)) line(1, 1);
          if (nb(x - 1, z + 1) && !nb(x - 1, z) && !nb(x, z + 1)) line(-1, 1);
          if (cls === 1) {
            if (nb(x - 1, z)) line(-1, 0);
            if (nb(x, z - 1)) line(0, -1);
          }
        }
      for (const b of w.buildings) {
        if (b.team || b.def.ring || !road[b.ez * N + b.ex]) continue; // (no doorstep)
        if ((road[b.ez * N + b.ex] === 2) !== (cls === 2)) continue;
        ctx.moveTo((b.ex + 0.5) * s, (b.ez + 0.5) * s);
        ctx.lineTo((b.ex + 0.5) * s, (b.ez - 0.25) * s);
      }
    };
    const stroke = (ctx, cls, color, width, fill = true) => {
      trace(ctx, cls);
      ctx.strokeStyle = color;
      ctx.lineWidth = s * width;
      ctx.stroke();
      if (!fill) return;
      // roads more than one tile wide: pave the gap left between parallel strokes
      ctx.fillStyle = color;
      const ok = cls === 2 ? (a, b) => at(a, b) === 2 : (a, b) => at(a, b) >= 1;
      for (let z = 0; z < N - 1; z++)
        for (let x = 0; x < N - 1; x++)
          if (ok(x, z) && ok(x + 1, z) && ok(x, z + 1) && ok(x + 1, z + 1) && (cls === 2 || at(x, z) === 1 || at(x + 1, z + 1) === 1))
            ctx.fillRect((x + 0.5) * s, (z + 0.5) * s, s, s);
    };
    // planned roads: cleared earth with a marked centre line
    stroke(G, 1, rgba(P.dirt, 0.75), 0.66);
    stroke(K, 1, EARTH, 0.66);
    G.setLineDash([s * 0.16, s * 0.24]);
    stroke(G, 1, 'rgba(236,228,200,0.8)', 0.09, false);
    G.setLineDash([]);
    // built roads: trodden earth that spreads unevenly into the grass...
    for (let i = 0; i < N * N; i++) {
      if (road[i] !== 2) continue;
      const rng = mulberry32(i * 53 + 11), x = i % N, z = (i / N) | 0;
      for (let k = 0; k < 2; k++) {
        const bx = x + 0.5 + (rng() - 0.5) * 1.0, bz = z + 0.5 + (rng() - 0.5) * 1.0, r = 0.45 + rng() * 0.5, a = 0.35 + rng() * 0.3;
        soft(G, bx, bz, r, r, P.roadEdge, a);
        soft(K, bx, bz, r, r, EARTH, a + 0.15);
      }
    }
    for (const [wd, a] of [[1.14, 0.22], [1.0, 0.45], [0.86, 0.8]]) {
      stroke(G, 2, rgba(P.dirt, a), wd);
      stroke(K, 2, rgba(EARTH, a), wd);
    }
    // ...then the cobbles, feathered so the shader can break the edge up stone by stone
    for (const [wd, a] of [[0.8, 0.3], [0.72, 0.62], [0.63, 1]]) {
      stroke(G, 2, rgba(P.road, a), wd);
      stroke(K, 2, rgba(COBBLE, a), wd);
    }
    // worn places where the setts have sunk or gone and the earth shows through
    for (let i = 0; i < N * N; i++) {
      if (road[i] !== 2) continue;
      const rng = mulberry32(i * 97 + 3);
      if (rng() > 0.4) continue;
      const side = rng() < 0.5 ? -1 : 1, along = rng() < 0.5;
      const px = ((i % N) + 0.5 + (along ? (rng() - 0.5) * 0.8 : side * (0.2 + rng() * 0.12))) * s;
      const pz = (((i / N) | 0) + 0.5 + (along ? side * (0.2 + rng() * 0.12) : (rng() - 0.5) * 0.8)) * s;
      const ra = (0.1 + rng() * 0.14) * s, rb = (0.07 + rng() * 0.08) * s, rot = rng() * 3;
      for (const [ctx, col] of [[G, rgba(P.dirt, 0.55)], [K, rgba(EARTH, 0.75)]]) {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(px, pz, ra, rb, rot, 0, Math.PI * 2); ctx.fill();
      }
    }
    // wheel ruts and wear
    for (let i = 0; i < N * N; i++) {
      if (road[i] !== 2) continue;
      const rng = mulberry32(i * 31 + 7);
      const cx = ((i % N) + 0.5) * s, cz = (((i / N) | 0) + 0.5) * s;
      for (let k = 0; k < 5; k++) {
        G.fillStyle = k % 2 ? rgba(P.roadEdge, 0.22) : 'rgba(255,250,235,0.1)';
        G.beginPath();
        G.ellipse(cx + (rng() - 0.5) * s * 0.6, cz + (rng() - 0.5) * s * 0.6, 2 + rng() * 4, 1.5 + rng() * 3, rng() * 3, 0, Math.PI * 2);
        G.fill();
      }
    }
    this.gnd.tex.needsUpdate = true;
    this.msk.tex.needsUpdate = true;
    this.refreshDecor();
  }

  // ------------------------------------------------------------ quality ----

  // The graphics setting (see quality.js): what is left out of the scene on a weaker machine.
  setQuality(q) { this.q = q; this.applyQuality(); }

  applyQuality() {
    const q = this.q || {}, grass = q.grass ?? 1;
    // (the grass was scattered at random, so drawing the first so-many thins it evenly)
    for (const [im, n] of [[this.tufts, TUFTS], [this.flowers, FLOWERS], ...(this.grassBeyond || [])]) if (im) { im.count = Math.round(n * grass); im.visible = im.count > 0; }
    // the bushes and loose stones likewise; and the trees are all there, but with lighter wood
    for (const s of this.scrub || []) s.sc.setShare(s.thin ? q.scrub ?? 1 : 1);
    this.setLightTrees(!!q.lightTrees);
    if (this.mats?.uniforms?.uWind) this.mats.uniforms.uWind.value = q.wind === false ? 0 : 1;
    if (q.life === false) for (const b of this.birds || []) b.g.visible = false;
    this.lighting.setShadowSize(q.shadow ?? 4096);
  }

  // Trees and bushes in full, or with their wood in fewer pieces (see nature.js): the same ones in the same places.
  setLightTrees(light) {
    if (!this.treeSets || light === this.lightTrees) return;
    this.lightTrees = light;
    const swap = (sc, model) => { const old = new Set(sc.meshes.map((m) => m.geometry)), to = scatterLods(model); sc.setModel(model.parts.map((p) => p.geometry), to.tiers, to.shadow); for (const g of old) g.dispose(); };
    for (const sets of Object.values(this.treeSets)) for (const set of sets) swap(set.sc, treeModel(set.type, set.vi, light));
    for (const s of this.scrub || []) if (s.shrub != null) swap(s.sc, shrubModel(s.shrub, light));
  }

  // Hand the graphics card only the scenery that is in sight (see cull.js).
  cullScenery() {
    for (const sets of Object.values(this.treeSets || {})) for (const set of sets) set.sc.cull(this.sight);
    for (const s of this.scrub || []) s.sc.cull(this.sight);
  }

  // ------------------------------------------------------------- nature ----

  buildTrees() {
    this.treeSets = {};
    this.lightTrees = !!this.q?.lightTrees;
    for (const type of Object.keys(TREE_VARIANTS)) {
      this.treeSets[type] = TREE_VARIANTS[type].map((_, vi) => {
        const model = treeModel(type, vi, this.lightTrees);
        // (each kind of tree is one model drawn many times; only those in sight are drawn at all: cull.js;
        // and each from the model that its distance calls for, with a plain one to cast its shadow: nature.js)
        const sc = new Scatter(model.parts.map((p) => ({ geometry: p.geometry, material: this.mats[p.key] })), TREE_CAP, scatterLods(model));
        this.dyn.add(...sc.meshes);
        return { sc, type, vi, next: 0, free: [] };
      });
    }
    for (const t of this.world.trees.values()) this.addTree(t);
    for (const t of this.beyondTrees || []) this.addTree(t);
  }

  treeSet(t) { const sets = this.treeSets[t.type]; return sets[t.id % sets.length]; }

  addTree(t) {
    const set = this.treeSet(t);
    if (!set.free.length && set.next >= TREE_CAP) return;
    t._slot = set.free.length ? set.free.pop() : set.next++;
    const T = TREE_TINT[t.type], lf = (T && T.leaf) || ONE;
    _c.setRGB((0.82 + t.tint * 0.3) * lf[0], (0.86 + t.tint * 0.2) * lf[1], (0.78 + t.tint * 0.26) * lf[2]);
    if (T && T.bark) _c2.setRGB(...T.bark); else _c2.copy(WHITE);
    if (this.world._def?.snow) {
      // standing in the snow, a tree carries some of it: its green is paled and cooled
      const sn = Math.min(1, this.world.snowAt(t.x + 0.5, t.z + 0.5, t.y) * 1.3);
      if (sn > 0.02) { _c.r *= 1 + sn * 1.5; _c.g *= 1 + sn * 1.05; _c.b *= 1 + sn * 2.1; }
    }
    for (let part = 0; part < 2; part++) set.sc.setColorAt(part, t._slot, part === 0 ? _c2 : _c); // (bark first, then the leaves)
    this.setTreeMatrix(t, 0);
  }

  // `fall` tips the tree over (1 = flat on the ground) in its fall direction;
  // `shrink` scales it away towards the point `pull` tiles along the trunk.
  setTreeMatrix(t, fall, shrink = 1, pull = 0) {
    if (t._slot === undefined) return;
    const set = this.treeSet(t);
    const sc = TREE_SCALE * t.scale * (0.2 + 0.8 * t.growth) * shrink;
    const d = t.fallDir || 0;
    const bx = t.x + 0.5 + t.ox, bz = t.z + 0.5 + t.oz, k = pull * (1 - shrink);
    const x = bx + Math.sin(d) * k, z = bz + Math.cos(d) * k;
    _p.set(x, (t.y ?? this.world.heightAt(bx, bz)) - 0.02 + (fall > 0.5 ? 0.05 * (1 - shrink) : 0), z); // (t.y: a tree beyond the map, see buildBeyond)
    _q.setFromAxisAngle(UP, t.rot);
    if (fall) {
      _q2.setFromAxisAngle(_v.set(Math.cos(d), 0, -Math.sin(d)), fall * Math.PI * 0.5);
      _q.premultiply(_q2);
    }
    set.sc.setMatrixAt(t._slot, _m.compose(_p, _q, _s.setScalar(sc)));
    t._shown = t.growth;
  }

  buildRocks() {
    this.rockModels = Array.from({ length: ROCK_VARIANTS }, (_, v) => { const m = rockModel(v); weldParts(m.parts); return m; });
    for (const r of this.world.rocks.values()) {
      const m = toObject(this.rockModels[r.variant % ROCK_VARIANTS].parts, this.mats);
      m.traverse((o) => { o.userData.sharedGeo = true; });
      m.position.set(r.x + 0.5, this.world.heightAt(r.x + 0.5, r.z + 0.5) - 0.03, r.z + 0.5);
      m.rotation.y = r.rot;
      m.scale.setScalar(0.75 + 0.75 * (r.amount / r.max));
      still(m);
      this.dyn.add(m);
      this.rviews.set(r.id, m);
    }
  }

  // What stands about that is neither a building nor a growing thing: the raiders' tents, their fire and standard.
  buildProps() {
    this.pviews = [];
    this.propParts ||= {};
    for (const p of this.world.props || []) {
      const parts = (this.propParts[p.kind] ||= weldParts(campModel(p.kind).parts));
      const o = toObject(parts, this.mats);
      o.traverse((m) => { m.userData.sharedGeo = true; });
      o.position.set(p.x + 0.5, p.afloat ? 0 : this.world.heightAt(p.x + 0.5, p.z + 0.5) - 0.01, p.z + 0.5);
      o.rotation.y = p.rot;
      o.scale.setScalar(this.unitScale / 3.5);
      const v = { p, o, flames: null, smokeT: Math.random() };
      if (p.kind === 'fire') {
        // the flames themselves: three tongues of light that lick and waver (see updateEffects)
        v.flames = this.flames(o);
      }
      this.dyn.add(o);
      this.pviews.push(v);
    }
  }

  buildDecor() {
    const w = this.world, rng = mulberry32(5);
    const make = (geo, count) => {
      const im = new THREE.InstancedMesh(geo, this.mats.grass, count);
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.matrixAutoUpdate = false;
      this.dyn.add(im);
      return im;
    };
    this.decor = [];
    const tufts = (this.tufts = make(grassGeometry(false), TUFTS));
    const flowers = (this.flowers = make(grassGeometry(true), FLOWERS));
    const tried = [0, 0]; // (how many spots were tried for grass and for flowers: the country beyond the map is sown as thickly, see below)
    const place = (im, i, isFlower) => {
      for (let tries = 0; tries < 30; tries++) {
        const x = rng() * N, z = rng() * N;
        tried[+isFlower]++;
        const ti = w.idx(x | 0, z | 0);
        // (grass grows on the turf; on a level's dry ground too, thinly and yellowed; not in the snow or on scree)
        const dry = w._def?.dry ? w.dryAt(x, z) : 0;
        if (w.ground[ti] !== GROUND.GRASS && !(w.ground[ti] === GROUND.SAND && dry > 0.4 && w.heightAt(x, z) > 0.4)) continue;
        if (w._def && (w.snowAt(x, z) > 0.3 || w.rockyAt(x, z) > 0.22 || rng() < dry * (isFlower ? 0.95 : 0.72))) continue;
        const forest = w.forestAt(x, z);
        if (forest > 0.5 && rng() < 0.75) continue;
        // meadows come in drifts rather than an even carpet
        const patch = fbm(this.nA, x * 0.23 + 11, z * 0.23 + 5, 2);
        if (rng() > 0.25 + smoothstep(0.35, 0.65, patch) * (isFlower ? 1.2 : 0.75)) continue;
        const sc = (0.65 + rng() * 0.75) * (1 - dry * 0.25);
        const d = { im, i, x, z, ti, sc, rot: rng() * 6.3, hidden: false };
        const k = 0.8 + rng() * 0.35;
        im.setColorAt(i, _c.setRGB(k * (0.95 + rng() * 0.15) * (1 + dry * 0.55), k * (1 + dry * 0.22), k * (0.9 + rng() * 0.1) * (1 - dry * 0.3)));
        this.decor.push(d);
        this.setDecor(d, false);
        return;
      }
      im.setMatrixAt(i, _m.makeScale(0, 0, 0));
    };
    for (let i = 0; i < TUFTS; i++) place(tufts, i, false);
    for (let i = 0; i < FLOWERS; i++) place(flowers, i, true);
    for (const im of [tufts, flowers]) if (im.instanceColor) im.instanceColor.needsUpdate = true; // (in deep snow there may be none at all)

    // --- shrubs along the forest edge, loose field stones, reeds at the water
    // (each a model drawn many times over, and only where it is in sight: cull.js. `tag` says what it is, for the
    // graphics setting: { thin } may be drawn more sparsely, { shrub } has a lighter model. `parts` may be a whole
    // model, with its plainer ones for further off: see scatterLods)
    this.scrub = [];
    const scatterOf = (model, count, cast, tag) => {
      const parts = model.parts || model;
      const set = new Scatter(parts.map((p) => ({ geometry: p.geometry, material: p.mat || this.mats[p.key] })), count, { cast, ...scatterLods(model) });
      this.dyn.add(...set.meshes);
      this.scrub.push({ sc: set, ...tag });
      return set;
    };
    // (`pick` is asked about a spot, the kind of ground it is and whether a tree stands on it, and answers with
    // what is to stand there, or with nothing)
    const strewn = []; // each of them as it was scattered, to be carried on beyond the map
    const scatter = (model, count, cast, tag, pick) => {
      const set = scatterOf(model, count, cast, tag), parts = model.parts || model;
      let tried = 0;
      for (let i = 0; i < count; i++) {
        let d = null;
        for (let tries = 0; tries < 40 && !d; tries++) {
          const x = 1 + rng() * (N - 2), z = 1 + rng() * (N - 2), ti = w.idx(x | 0, z | 0);
          tried++;
          if (w.bld[ti] || w.road[ti] || w.fieldAt[ti] || w.rockAt[ti] || w.propAt[ti]) continue;
          const o = pick(x, z, w.ground[ti], !!w.treeAt[ti]);
          if (o) d = { set, i, x, z, ti, sc: o.sc, sy: o.sy, sink: o.sink, rot: rng() * 6.3, hidden: false };
          if (o) for (let k = 0; k < parts.length; k++) set.setColorAt(k, i, _c.setRGB(...(k === parts.length - 1 ? o.tint : [1, 1, 1])));
        }
        if (d) { this.decor.push(d); this.setDecor(d, false); }
      }
      strewn.push({ model, cast, tag, pick, tried });
    };
    const camps = w.battle?.camps || [];
    const fb = w.scenario === 'battle' ? w.battle.bounds : null, onField = (x, z) => !!fb && x > fb.x0 - 1 && x < fb.x1 + 1 && z > fb.z0 - 1 && z < fb.z1 + 1;
    for (let v = 0; v < SHRUB_VARIANTS; v++) {
      scatter(shrubModel(v, this.lightTrees), 110, true, { thin: true, shrub: v }, (x, z, g, tree) => {
        if (g !== GROUND.GRASS || tree) return null;
        if (onField(x, z) && rng() > 0.012) return null; // the battlefield is open ground
        if (camps.some((c) => Math.hypot(x - c.x, z - c.z) < 8.5)) return null; // and a camp is kept clear of scrub
        const h = this.groundH(x, z);
        if (w._def && (w.snowAt(x, z, h) > 0.4 || w.rockyAt(x, z, h) > 0.3)) return null;
        const f = w.forestAt(x, z);
        // thickest in a band round the woods, with the odd one out in the meadow
        if (rng() > (f > 0.44 && f < 0.6 ? 0.8 : f >= 0.6 ? 0.25 : 0.05)) return null;
        const k = 0.8 + rng() * 0.35, berry = rng() < 0.2;
        return { sc: TREE_SCALE * (0.7 + rng() * 0.7), tint: berry ? [k * 1.2, k * 0.95, k * 0.7] : [k * 0.95, k * 1.05, k * 0.85] };
      });
    }
    for (let v = 0; v < 3; v++) {
      scatter(stoneModel(900 + v * 13, 0.1), 90, true, { thin: true }, (x, z, g, tree) => {
        if (g === GROUND.WATER || tree) return null;
        const crag = g === GROUND.ROCK;
        const hilly = w._def ? Math.min(1, w.rockyAt(x, z, this.groundH(x, z)) * 2.2) : w.blob(x, z, 12, 13, 16), sand = g === GROUND.SAND;
        if (rng() > 0.06 + hilly * 0.7 + (sand ? 0.25 : 0)) return null;
        const k = 0.85 + rng() * 0.3, big = (rng() < 0.12 || (crag && rng() < 0.5)) && !onField(x, z);
        return { sc: (big ? 2.2 : 0.5) + rng() * 1.1, sy: 0.6 + rng() * 0.5, sink: 0.02, tint: [k * 1.02, k, k * 0.96] };
      });
    }
    // lumps of coal and ore lying on the seams
    if (w.seams) {
      const tiles = [];
      for (let i = 0; i < N * N; i++) if (w.oreAt[i]) tiles.push(i);
      const lump = stoneModel(977, 0.1), lumps = lump.parts, set = scatterOf(lump, Math.max(1, tiles.length * 2), true, {}); // (the lumps say where to dig: all of them, always)
      tiles.forEach((ti, n) => {
        const T = ORE_LUMP[w.oreAt[ti]];
        for (let j = 0; j < 2; j++) {
          const i = n * 2 + j, k = 0.75 + rng() * 0.5;
          const d = { set, i, x: (ti % N) + 0.12 + rng() * 0.76, z: ((ti / N) | 0) + 0.12 + rng() * 0.76, ti, sc: 0.7 + rng() * 1.1, sy: 0.6 + rng() * 0.5, sink: 0.02, rot: rng() * 6.3, hidden: false };
          for (let part = 0; part < lumps.length; part++) set.setColorAt(part, i, _c.setRGB(T[0] * k, T[1] * k, T[2] * k));
          this.decor.push(d);
          this.setDecor(d, false);
        }
      });
    }
    scatter([{ geometry: grassGeometry(false), mat: this.mats.grass }], 520, false, {}, (x, z, g) => {
      if (g >= GROUND.WATER) return null;
      const h = this.groundH(x, z);
      if (h > 0.2 || h < 0.03) return null; // only the wet margin
      const k = 0.62 + rng() * 0.25;
      return { sc: 1.5 + rng() * 1.2, sy: 2.2 + rng() * 1.4, tint: [k * 1.0, k * 0.98, k * 0.6] };
    });

    // --- and all of it again over the country beyond the map's edge, where there is any: as thick beside the map as
    // on it and thinning away with distance (see beyondShare), so that the meadow does not stop at a ruled line
    this.grassBeyond = [];
    if (!this.A) return;
    const R = BEYOND_GROWS, wide = N + 2 * R.side, deep = N + R.north + R.south, more = (wide * deep) / (N * N);
    // a spot out there, as likely as the share of things that grow there (and none where the map itself lies)
    const spot = (reach) => {
      const x = -R.side + rng() * wide, z = -R.north + rng() * deep;
      return (x < 0 || z < 0 || x > N || z > N) && rng() < this.beyondShare(x, z, reach) ? [x, z] : null;
    };
    // grass and flowers: in lots of 24 tiles square, so that only those in sight are drawn
    [tufts, flowers].forEach((like, f) => {
      const lots = Array.from({ length: 64 }, () => []);
      for (let n = Math.round(tried[f] * more); n > 0; n--) {
        const at = spot(1);
        if (!at) continue;
        const [x, z] = at, h = this.landH(x, z), g = this.groundAt(x, z), dry = w._def?.dry ? w.dryAt(x, z, h) : 0;
        if (g !== GROUND.GRASS && !(g === GROUND.SAND && dry > 0.4 && h > 0.4)) continue;
        if (w.snowAt(x, z, h) > 0.3 || w.rockyAt(x, z, h) > 0.22 || rng() < dry * (f ? 0.95 : 0.72)) continue;
        if (w.forestAt(x, z) > 0.5 && rng() < 0.75) continue;
        if (rng() > 0.25 + smoothstep(0.35, 0.65, fbm(this.nA, x * 0.23 + 11, z * 0.23 + 5, 2)) * (f ? 1.2 : 0.75)) continue;
        const k = 0.8 + rng() * 0.35;
        lots[Math.floor((x + R.side) / 26) + 8 * Math.floor((z + R.north) / 26)].push([x, z, (0.65 + rng() * 0.75) * (1 - dry * 0.25), rng() * 6.3, k * (0.95 + rng() * 0.15) * (1 + dry * 0.55), k * (1 + dry * 0.22), k * (0.9 + rng() * 0.1) * (1 - dry * 0.3)]);
      }
      for (const lot of lots) {
        if (!lot.length) continue;
        const im = new THREE.InstancedMesh(like.geometry, this.mats.grass, lot.length);
        im.receiveShadow = true;
        im.matrixAutoUpdate = false;
        lot.forEach(([x, z, sc, rot, r, g, b], i) => {
          im.setMatrixAt(i, _m.compose(_p.set(x, this.groundY(x, z) - 0.005, z), _q.setFromAxisAngle(UP, rot), _s.setScalar(sc)));
          im.setColorAt(i, _c.setRGB(r, g, b));
        });
        im.computeBoundingSphere();
        this.dyn.add(im);
        this.grassBeyond.push([im, lot.length]);
      }
    });
    // bushes, loose stones and reeds: each kind picked as it is on the map
    const trees = new Set((this.beyondTrees || []).map((t) => t.x + ',' + t.z));
    for (const { model, cast, tag, pick, tried } of strewn) {
      const found = [], parts = model.parts || model;
      for (let n = Math.round(tried * more); n > 0; n--) {
        const at = spot(0.5);
        if (!at) continue;
        const o = pick(at[0], at[1], this.groundAt(at[0], at[1]), trees.has(Math.floor(at[0]) + ',' + Math.floor(at[1])));
        if (o) found.push({ x: at[0], z: at[1], rot: rng() * 6.3, ...o });
      }
      if (!found.length) continue;
      const set = scatterOf(model, found.length, cast, { ...tag, beyond: true });
      found.forEach((d, i) => {
        for (let k = 0; k < parts.length; k++) set.setColorAt(k, i, _c.setRGB(...(k === parts.length - 1 ? d.tint : [1, 1, 1])));
        _s.setScalar(d.sc);
        if (d.sy) _s.y *= d.sy;
        set.setMatrixAt(i, _m.compose(_p.set(d.x, this.groundY(d.x, d.z) - 0.005 - (d.sink || 0) * d.sc, d.z), _q.setFromAxisAngle(UP, d.rot), _s));
      });
    }
  }

  // How much of what grows on the map grows at a spot beyond it: all of it beside the map, and less and less with
  // distance. The camera always looks northward, a little to one side or the other (its swing is limited: main.js),
  // so the country south of the map, and to either side of it, is what lies under the lens when that edge of the
  // map is in the picture, and stays full the furthest out; the country to the north is only ever seen from far off.
  // (`reach`: over that much of the usual distance. Bushes and stones, which are a great deal more to draw than a
  // tuft of grass, go half as far.)
  beyondShare(x, z, reach = 1) {
    const R = BEYOND_GROWS, side = Math.max(-x, x - N);
    return Math.min(1 - smoothstep(R.north * 0.15, R.north, -z / reach), 1 - smoothstep(R.south * 0.3, R.south, (z - N) / reach), 1 - smoothstep(R.side * 0.25, R.side, side / reach));
  }

  // What kind of ground a spot is, on the map or beyond it (out there, as the game would have called it).
  groundAt(x, z) {
    if (x >= 0 && z >= 0 && x < N && z < N) return this.world.ground[(z | 0) * N + (x | 0)];
    const h = this.landH(x, z);
    if (h < 0.04) return GROUND.WATER;
    if (this.rockAt(Math.floor(x), Math.floor(z))) return GROUND.ROCK;
    return h < 0.3 || this.world.dryAt(x, z, h) >= 0.5 ? GROUND.SAND : GROUND.GRASS;
  }

  setDecor(d, hidden) {
    d.hidden = hidden;
    _p.set(d.x, this.groundY(d.x, d.z) - 0.005, d.z);
    _q.setFromAxisAngle(UP, d.rot);
    if (d.sink) _p.y -= d.sink * d.sc;
    _s.setScalar(hidden ? 0 : d.sc);
    if (d.sy && !hidden) _s.y *= d.sy;
    _m.compose(_p, _q, _s);
    if (d.set) d.set.setMatrixAt(d.i, _m);
    else { d.im.setMatrixAt(d.i, _m); d.im.instanceMatrix.needsUpdate = true; }
  }

  refreshDecor() {
    const w = this.world;
    if (!this.decor) return;
    for (const d of this.decor) {
      const hide = !!(w.bld[d.ti] || w.road[d.ti] || w.fieldAt[d.ti] || w.rockAt[d.ti]);
      if (hide !== d.hidden) this.setDecor(d, hide);
    }
  }

  // ---------------------------------------------------------- buildings ----

  // (`team`: the enemy's castle is the same stone in other colours: see bld/livery.js)
  model(type, team = 0) {
    const key = team ? `${type}@${team}` : type;
    let m = this.models.get(key);
    if (!m) {
      // (in full, and as the game's camera sees it near to and far off: see geo.js)
      setLivery(team);
      try { m = buildingModel(type, { lods: true }); } finally { setLivery(0); }
      // (a building of the enemy's that was not made with a livery in mind: what is blue on it goes red, and blue slates dark)
      if (team) for (const part of [...m.parts, ...m.far, ...(m.spin || []).flatMap((sp) => sp.parts)]) {
        const c = part.geometry.attributes.color;
        for (let i = 0; i < c.count; i++) {
          const r = c.getX(i), g = c.getY(i), bl = c.getZ(i);
          if (bl < r * 1.3 || bl < g * 1.1) continue;
          if (part.key === 'shingle') { const l = (r + g + bl) / 3; c.setXYZ(i, l * 0.62, l * 0.5, l * 0.58); } else c.setXYZ(i, bl * 0.92, g * 0.4, r * 0.6);
        }
      }
      weldLods(m);
      for (const sp of m.spin || []) weldParts(sp.parts);
      this.models.set(key, m);
    }
    return m;
  }

  buildingObject(parts, mats) {
    const g = toObject(parts, mats);
    g.traverse((o) => { o.userData.sharedGeo = true; });
    return g;
  }

  // A finished building: its parts, which no longer cast shadows one by one, and a single plain copy of the
  // whole of it that does (drawn into the shadow map and nowhere else). Each part can be drawn in full, or as
  // the camera sees it near to, or far off (see lodBuildings): it begins in full.
  finishedObject(model) {
    const g = toObject(model.parts, this.mats, { shadow: false });
    const far = new Map(model.far.map((p) => [p.key, p.geometry]));
    model.parts.forEach((p, i) => { g.children[i].userData.lods = [p.geometry, p.near, far.get(p.key) || null]; fadeReady(this.mats[p.key]); });
    if (!model.caster) { model.caster = casterGeometry(model.cast, (key) => this.mats[key].side === THREE.FrontSide); model.cast = null; } // (the pieces it was made from are done with)
    const c = new THREE.Mesh(model.caster, CASTER);
    c.castShadow = true;
    c.layers.set(1);
    c.matrixAutoUpdate = false; c.matrixWorldNeedsUpdate = true;
    g.add(c);
    g.traverse((o) => { o.userData.sharedGeo = true; });
    return g;
  }

  // Which of its models each finished building is drawn in. Far off (how far is a matter of how many pixels
  // the picture has, and of the graphics setting), the far one: by then what it leaves out is `px` pixels across at
  // most. Nearer, the near one. And in full wherever the camera is free to go round the back (`allRound`: the
  // title menu, where the land turns).
  lodBuildings() {
    const cam = this.camera;
    if (!cam) return;
    const D = FAR_PIECE * this.sight.reach, c = cam.position, now = this.sight.now;
    for (const v of this.bviews.values()) {
      if (!v.done) continue;
      let k = 0;
      // (a gate turned to stand across a wall that runs north and south shows the camera a side the lighter models leave out)
      if (!this.allRound && !v.mesh.rotation.y) {
        const p = v.mesh.position, d = Math.hypot(p.x - c.x, p.y + v.model.height * 0.4 - c.y, p.z - c.z);
        k = d > D * (v.lod === 2 ? 0.93 : 1.07) ? 2 : 1; // (a little slack, so one on the line does not flicker between the two)
      }
      if (v.fade) this.fadeBuilding(v, now);
      if (k === v.lod && v.lodOf === v.mesh) continue;
      // One that was drawn from another model a moment ago goes over to this one by degrees (fade.js): each part
      // that is not the same in both is drawn from both for a while, the old in a mesh that is there for no more than that.
      if (v.fade) this.fadeBuilding(v, Infinity);
      const fade = v.lodOf === v.mesh && now > 0 ? { t0: now, mesh: v.mesh, parts: [] } : null;
      v.lod = k; v.lodOf = v.mesh;
      for (const m of v.mesh.children) {
        const lods = m.userData.lods;
        if (!lods) continue;
        const g = lods[k], old = m.visible ? m.geometry : null;
        if (fade && old !== g && fadeReady(m.material)) {
          const part = { m: g ? m : null, base: m.material, old: null };
          if (old) {
            const o = (part.old = new THREE.Mesh(old, fadeMaterial(m.material, 0, true)));
            o.receiveShadow = m.receiveShadow;
            o.matrix.copy(m.matrix); o.matrixAutoUpdate = false; o.matrixWorldNeedsUpdate = true;
            o.userData.sharedGeo = true;
          }
          if (g) m.material = fadeMaterial(m.material, 0);
          fade.parts.push(part);
        }
        m.visible = !!g;
        if (g) m.geometry = g;
      }
      if (fade && fade.parts.length) {
        for (const part of fade.parts) if (part.old) v.mesh.add(part.old);
        v.fade = fade;
      }
    }
  }

  // A building on its way from one model to another: how far it has got, and at the end, as it was before.
  fadeBuilding(v, now) {
    const fade = v.fade, t = (now - fade.t0) / FADE_TIME, over = !(t < 1) || fade.mesh !== v.mesh;
    for (const { m, base, old } of fade.parts) {
      if (m) m.material = over ? base : fadeMaterial(base, t);
      if (old) { if (over) old.removeFromParent(); else old.material = fadeMaterial(base, t, true); }
    }
    if (over) v.fade = null;
  }

  // Turning parts (windmill sails, water wheels) ride on the finished building.
  addSpins(v) {
    v.spins = (v.model.spin || []).map((sp) => {
      const o = this.buildingObject(sp.parts, this.mats);
      o.position.set(...sp.at);
      if (!sp.aim) o.rotation[sp.axis || 'z'] = Math.random() * 6.28;
      v.mesh.add(o);
      return { o, axis: sp.axis || 'z', speed: sp.speed ?? 0.7, rate: 0.3, aim: sp.aim };
    });
  }

  // A second geometry over the same vertex data, so a site can draw just the
  // triangles of the stages it has reached.
  viewGeometry(src) {
    const g = new THREE.BufferGeometry();
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    g.setIndex(src.index);
    g.boundingBox = src.boundingBox;
    g.boundingSphere = src.boundingSphere;
    return g;
  }

  // A model split for construction: `done` holds finished stages, `rising` the
  // stage in hand, revealed from the bottom up by `plane`.
  //
  // Cutting the stage in hand open lets the camera see inside it, where the underside of every wall and beam
  // lies flat on what was built before it, or on the ground: two surfaces at one depth, which fight for each
  // pixel as the camera turns. So those inner faces are drawn apart from the outer ones and set back a hair
  // in depth, and whatever they rest on is what shows.
  // A plot's materials, when it is finished or pulled down: put by for the next plot.
  dropSite(site) {
    if (!site) return;
    for (const m of site.mats) {
      let list = this.siteMats.get(m.userData.siteKind);
      if (!list) this.siteMats.set(m.userData.siteKind, (list = []));
      m.clippingPlanes = null;
      list.push(m);
    }
    site.mats.length = 0;
  }

  siteObject(parts, plane) {
    const group = new THREE.Group(), pieces = [], mats = [];
    const cut = (src, o) => {
      // (one from a plot that is finished, if there is one: see siteMats)
      const kind = `${src.uuid}:${o.side ?? ''}`;
      const m = this.siteMats.get(kind)?.pop() || Object.assign(src.clone(), { clipShadows: true, ...o });
      m.userData.siteKind = kind;
      m.clippingPlanes = [plane]; // (set after the copy, which would make a plane of its own that nothing moves)
      mats.push(m);
      return m;
    };
    for (const p of parts) {
      const src = this.mats[p.key], two = src.side === THREE.DoubleSide;
      const done = new THREE.Mesh(this.viewGeometry(p.geometry), src);
      const rising = [new THREE.Mesh(this.viewGeometry(p.geometry), cut(src, two ? { side: THREE.FrontSide, shadowSide: THREE.DoubleSide } : {}))];
      if (two) {
        const inner = new THREE.Mesh(rising[0].geometry, cut(src, { side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 }));
        inner.userData.noShadow = true; // (the outer mesh casts for both)
        rising.push(inner);
      }
      for (const m of [done, ...rising]) { m.castShadow = !m.userData.noShadow; m.receiveShadow = true; m.userData.sharedGeo = true; m.matrixAutoUpdate = false; m.matrixWorldNeedsUpdate = true; group.add(m); }
      pieces.push({ ends: p.stageEnds, done, rising });
    }
    return { group, pieces, mats };
  }

  // Show stages below `k` whole and stage `k` up to the clipping plane.
  setSiteStage(site, k) {
    for (const pc of site.pieces) {
      const a = k > 0 ? pc.ends[k - 1] : 0, b = pc.ends[Math.min(k, pc.ends.length - 1)];
      pc.done.geometry.setDrawRange(0, a);
      pc.done.visible = a > 0;
      pc.rising[0].geometry.setDrawRange(a, b - a);
      for (const m of pc.rising) m.visible = b > a;
    }
  }

  syncBuildings() {
    const w = this.world;
    for (const b of w.buildings) {
      if (b.def.wall) continue; // (the curtain wall is drawn all of a piece: walls.js)
      let v = this.bviews.get(b.id);
      if (!v) {
        const model = this.model(b.type, b.team || 0);
        const baseY = w.footY(b); // (the ground under the middle of it; a wall tower on a steep bank stands at the foot of the bank, as the wall does)
        v = { model, baseY, done: true, smokeT: Math.random() };
        if (b.state === 'site') {
          v.done = false;
          v.plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), baseY);
          v.site = this.siteObject(model.parts, v.plane);
          v.mesh = v.site.group;
          if (!model.scaffold) { model.scaffold = scaffoldModel(b.w, b.h, model.height * 0.82); weldParts(model.scaffold.parts); }
          v.scPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), baseY);
          v.scSite = this.siteObject(model.scaffold.parts, v.scPlane);
          this.setSiteStage(v.scSite, 1);
          v.scaffold = v.scSite.group;
          v.scaffold.position.set(b.cx, baseY, b.cz);
          still(v.scaffold);
          v.scH = 0;
          this.dyn.add(v.scaffold);
        } else { v.mesh = this.finishedObject(model); this.addSpins(v); }
        v.mesh.userData.building = b;
        v.mesh.position.set(b.cx, baseY, b.cz);
        still(v.mesh);
        this.dyn.add(v.mesh);
        this.bviews.set(b.id, v);
      }
      if (!v.done) {
        if (b.state === 'site') {
          // footing, walls, upper floor, roof timbers, roof covering, fittings
          let k = 0;
          while (k < SITE_SPLIT.length - 1 && b.progress >= SITE_SPLIT[k]) k++;
          const p0 = k ? SITE_SPLIT[k - 1] : 0, f = Math.min(1, (b.progress - p0) / (SITE_SPLIT[k] - p0));
          const [y0, y1] = v.model.stageY[k];
          const top = y0 + (y1 - y0) * f;
          this.setSiteStage(v.site, k);
          v.plane.constant = v.baseY + top + 0.004;
          v.mesh.visible = b.progress > 0.0005;
          // scaffolding climbs just ahead of the work and is struck during the fitting-out
          const H = v.model.scaffold.height * 1.12;
          const want = k === 0 ? 0 : k < 5 ? Math.min(H, Math.max(v.scWant || 0, top + 0.45)) : H * (1 - f);
          v.scWant = k < 5 ? want : 0;
          v.scH += (want - v.scH) * 0.06;
          v.scPlane.constant = v.baseY + v.scH;
        } else {
          v.done = true;
          const old = v.mesh;
          this.dyn.remove(old);
          this.dyn.remove(v.scaffold);
          for (const site of [v.site, v.scSite]) this.dropSite(site);
          v.site = v.scSite = null;
          v.mesh = this.finishedObject(v.model);
          this.addSpins(v);
          v.mesh.userData.building = b;
          v.mesh.position.copy(old.position);
          still(v.mesh);
          this.dyn.add(v.mesh);
          v.pop = 0;
        }
      }
      // a gate stands across the wall it is set in, whichever way that runs
      if (b.def.gate && v.fortRev !== w.fortRev) { v.fortRev = w.fortRev; const ry = w.gateTurned(b) ? Math.PI / 2 : 0; if (v.mesh.rotation.y !== ry) { v.mesh.rotation.y = ry; v.mesh.updateMatrix(); v.mesh.traverse((o) => { o.matrixWorldNeedsUpdate = true; }); } }
      // the workshop's bench, block or anvil outside its door
      if (v.done && v.station === undefined) v.station = this.stationObject(b);
      if (v.station) v.station.scale.setScalar(this.unitScale / 3.5);
    }
  }

  // A building pulled down: its model, scaffolding and bench go, in a cloud of dust.
  // A building is gone: knocked down by the enemy (`sacked`), or pulled down by its owner. (`swap`: something else is
  // going up in its place this moment, a gate set into a wall, and there is nothing to watch fall.)
  razeBuilding(b, sacked = false, swap = false) {
    const v = this.bviews.get(b.id), y = this.world.heightAt(b.cx, b.cz);
    if (this.selFor === b) this.setSelection(null);
    if (!v && b.def.wall) {
      // a piece of the curtain wall: it is not a model of its own, so one is made of it to bring down
      const o = swap || !this.running ? null : this.walls.ghost(b);
      if (o && this.wrecks.length < 40) {
        this.dyn.add(o);
        const dur = this.collapse(o, b, { H: WALL.top, sacked, wood: !!b.def.wood, wall: true });
        if (sacked) this.walls.settle(b, dur);
      } else if (!swap) {
        for (let i = 0; i < 4; i++) this.dust(b.x + Math.random(), y + 0.2 + Math.random() * 0.8, b.z + Math.random(), 0.5 + Math.random() * 0.5, '#d9d2b8', 0.36);
        this.sound('crash', b.cx, b.cz);
      }
      return;
    }
    if (!v) return;
    if (v.scaffold) this.dyn.remove(v.scaffold);
    for (const site of [v.site, v.scSite]) this.dropSite(site);
    if (v.station) this.dyn.remove(v.station);
    this.bviews.delete(b.id);
    if (v.done && !swap && this.running && this.wrecks.length < 40) { this.collapse(v.mesh, b, { H: v.model.height || 2, sacked, fires: v.fire > 0.05 ? v.fires : null, wood: !b.def.cost?.stone }); return; }
    // (one that was never finished has little to fall: its timbers are taken away in a cloud of dust)
    this.dyn.remove(v.mesh);
    for (let i = 0; i < 7; i++) this.dust(b.x + Math.random() * b.w, y + 0.1 + Math.random() * 0.5, b.z + Math.random() * b.h, 0.6 + Math.random() * 0.5, '#d9d2b8', 0.34);
    if (sacked) for (let i = 0; i < 8; i++) this.dust(b.x + Math.random() * b.w, y + 0.3 + Math.random() * 1.2, b.z + Math.random() * b.h, 0.7 + Math.random() * 0.7, '#2e2722', 0.5); // burnt, not pulled down: black smoke
    this.sound('crash', b.cx, b.cz);
  }

  // Bring something down: `o` (a finished building's model, or a tile of wall made into one) shudders, leans and goes
  // into its own footprint, shedding its stones and timbers as it goes, in a cloud of dust that rolls out from under
  // it. Knocked down by the enemy it goes hard; pulled down by its owner, quicker and with less thrown about.
  // Returns how long it takes.
  collapse(o, b, { H, sacked = false, fires = null, wood = false, wall = false }) {
    const area = b.w * b.h, tall = H / Math.max(b.w, b.h), a = Math.random() * 6.283;
    o.matrixAutoUpdate = true;
    o.userData.building = null;
    // what it is made of, to throw about: every corner of the model, in its own colour
    const meshes = [];
    let verts = 0;
    o.traverse((m) => { const g = m.isMesh && m.visible && m.layers.mask & 1 && m.geometry; if (g && g.attributes.position && !m.userData.flame) { meshes.push({ m, at: verts, n: g.attributes.position.count }); verts += g.attributes.position.count; } });
    const f = {
      o, b, x: o.position.x, y: o.position.y, z: o.position.z, ry: o.rotation.y, H, area, t: 0, sacked, fires, wood, wall, meshes, verts,
      dur: (wall ? 1.3 : 1.2 + 0.24 * H) * (sacked ? 1 : 0.8),
      lean: (tall > 1.5 ? 0.3 : 0.11) * (0.6 + Math.random() * 0.6), ax: Math.cos(a), az: Math.sin(a), seed: Math.random() * 9,
      bits: (sacked ? 1 : 0.5) * (wall ? 46 : 30 + 22 * area), acc: 0, dustT: 0,
      dustC: wood ? '#a8966f' : '#b3ab9b',
    };
    this.wrecks.push(f);
    this.sound('collapse', b.cx, b.cz, { gain: (wall ? 0.7 : Math.min(1.5, 0.85 + 0.07 * area)) * (sacked ? 1 : 0.7) });
    if (sacked) this.jolt(wall ? 0.3 : Math.min(1, 0.4 + 0.07 * area), b.cx, b.cz);
    return f.dur;
  }

  // one loose piece of what is coming down, from somewhere on it that is still above the ground
  shed(f, speed, up, big) {
    if (!f.verts) return;
    const w = this.world;
    for (let tries = 0; tries < 4; tries++) {
      let i = (Math.random() * f.verts) | 0, part = f.meshes[0];
      for (const p of f.meshes) if (i >= p.at) part = p;
      i -= part.at;
      const g = part.m.geometry;
      _v.fromBufferAttribute(g.attributes.position, i);
      part.m.localToWorld(_v);
      if (_v.y < w.heightAt(_v.x, _v.z) + 0.06) continue;
      if (g.attributes.color) _c.fromBufferAttribute(g.attributes.color, i).multiplyScalar(0.82); else _c.set(STONES[(Math.random() * STONES.length) | 0]);
      const dx = _v.x - f.x, dz = _v.z - f.z, d = Math.hypot(dx, dz) || 1, sp = speed * (0.3 + Math.random());
      const size = big ? 0.07 + Math.random() * 0.07 : 0.025 + Math.random() * 0.035;
      this.throwBit(_v.x, _v.y, _v.z, (dx / d) * sp + (Math.random() - 0.5) * 0.7, up * (0.2 + Math.random()), (dz / d) * sp + (Math.random() - 0.5) * 0.7, size, size * (big ? 0.55 + Math.random() * 0.4 : 0.3 + Math.random() * 0.4), 1.5 + Math.random() * 1.3, _c);
      return;
    }
  }

  updateWrecks(dt) {
    const w = this.world;
    for (let n = this.wrecks.length - 1; n >= 0; n--) {
      const f = this.wrecks[n], o = f.o, r = Math.sqrt(f.area) * 0.5;
      f.t += dt;
      const k = f.t / f.dur, gy = w.heightAt(f.x, f.z);
      if (k >= 1) {
        // gone: the last of it lands, and the dust that was under it rolls out over the ground
        this.dyn.remove(o);
        this.wrecks.splice(n, 1);
        const hard = f.sacked ? 1 : 0.55;
        for (let i = 0, N = Math.round((f.wall ? 6 : 8 + 3 * f.area) * hard); i < N; i++) {
          const a = (i / N) * 6.283 + Math.random() * 0.5, sp = (0.9 + Math.random() * 1.2) * (0.7 + r * 0.5);
          this.billow(f.x + Math.sin(a) * r * 0.6, gy + 0.15 + Math.random() * 0.35, f.z + Math.cos(a) * r * 0.6, Math.sin(a) * sp, 0.12 + Math.random() * 0.25, Math.cos(a) * sp, 0.7 + r * 0.6 + Math.random() * 0.5, f.dustC, 0.88, 1.6 + Math.random() * 1.2);
        }
        for (let i = 0; i < (f.wall ? 2 : 3 + f.area) * hard; i++) this.billow(f.x + (Math.random() - 0.5) * r * 2, gy + 0.3 + Math.random() * 0.6, f.z + (Math.random() - 0.5) * r * 2, 0.12, 0.3 + Math.random() * 0.3, 0, 1.0 + r * 0.6, f.dustC, 0.6, 3 + Math.random() * 1.5);
        this.spray(f.x, gy + 0.15, f.z, Math.round((f.wall ? 12 : 14 + 7 * f.area) * hard), f.wood ? CHIPS : STONES, { speed: 1.6 + r, up: 2.2, size: 0.07, life: 2, spread: r * 12, chunk: true });
        if (f.sacked) this.jolt(f.wall ? 0.35 : Math.min(1, 0.45 + 0.08 * f.area), f.x, f.z);
        continue;
      }
      // it shudders where it stands, then goes: slowly at first and faster, leaning as it sinks
      const fall = k < 0.14 ? 0 : ((k - 0.14) / 0.86) ** 2, sh = 0.03 * Math.min(1, k * 14) * (1 - fall * 0.6), e = sm(k);
      o.position.set(f.x + Math.sin(f.t * 47 + f.seed) * sh, f.y - fall * (f.H * 0.9 + 0.35), f.z + Math.cos(f.t * 53 + f.seed) * sh);
      o.rotation.set(f.ax * f.lean * e, f.ry, f.az * f.lean * e);
      o.scale.set(1, 1 - 0.22 * fall, 1);
      o.updateMatrixWorld(true);
      // what breaks off it on the way, more as it gathers speed
      f.acc += (f.bits / f.dur) * dt * (0.35 + 1.6 * k);
      while (f.acc >= 1) { f.acc--; this.shed(f, 0.9 + 1.5 * k, f.sacked ? 1.6 : 0.7, Math.random() < 0.34); }
      // and the dust it raises: thrown out along the ground from under it, and standing up over it
      if ((f.dustT -= dt) <= 0) {
        f.dustT = f.wall ? 0.09 : 0.055;
        const a = Math.random() * 6.283, sp = 0.5 + Math.random() * 0.9 + k;
        this.billow(f.x + Math.sin(a) * r * 0.8, gy + 0.1 + Math.random() * 0.3, f.z + Math.cos(a) * r * 0.8, Math.sin(a) * sp, 0.15 + Math.random() * 0.2, Math.cos(a) * sp, 0.5 + r * 0.45, f.dustC, 0.85, 1.2 + Math.random() * 0.8);
        if (Math.random() < 0.5) this.billow(f.x + (Math.random() - 0.5) * r * 1.4, gy + f.H * (1 - fall) * Math.random() * 0.8, f.z + (Math.random() - 0.5) * r * 1.4, 0.1, 0.5 + Math.random() * 0.5, 0, 0.55 + r * 0.45, f.fires ? '#2e2722' : f.dustC, f.fires ? 0.9 : 0.7, 1.6 + Math.random());
      }
      // (whatever was burning on it burns on as it goes)
      if (f.fires) f.fires.forEach((g, i) => { if (g.visible) this.flicker(g.userData.flames, w.time * 9 + i * 3, g.userData.size * (1 - 0.5 * fall)); });
    }
  }

  // The picture shudders when something heavy comes down: the more, the nearer it is to what the camera is looking at.
  jolt(amount, x, z) {
    const c = this.camAt;
    if (!c) return;
    const d = Math.hypot(x - c.tx, z - c.tz), near = Math.min(1, Math.max(0, 1.5 - d / (c.dist * 0.75)));
    this.shake = Math.min(1.2, Math.max(this.shake, amount * near));
  }

  stationObject(b) {
    const st = this.world.stationOf(b);
    if (!st) return null;
    this.stationParts ||= {};
    const key = st.kind + (st.tint || '');
    const parts = (this.stationParts[key] ||= weldParts(stationModel(st.kind, st).parts));
    const o = toObject(parts, this.mats);
    o.traverse((m) => { m.userData.sharedGeo = true; });
    o.position.set(st.x, this.world.heightAt(st.x, st.z), st.z);
    this.dyn.add(o);
    return o;
  }

  pickBuilding(raycaster) {
    const groups = [];
    for (const v of this.bviews.values()) groups.push(v.mesh);
    for (const q of this.fleet?.piers.values() || []) if (q.group.visible) groups.push(q.group); // (its jetty is a part of a shipyard)
    const hit = raycaster.intersectObjects(groups, true)[0];
    if (!hit) return this.walls.pick(raycaster.ray);
    let o = hit.object;
    while (o && !o.userData.building) o = o.parent;
    return o ? o.userData.building : null;
  }

  // -------------------------------------------------------------- units ----

  // A little thought bubble over a villager's head (what they are short of). The thing they are thinking of is the
  // same picture the stores bar shows for it, so a loaf is the same loaf everywhere.
  paintBubble(kind) {
    const B = (this.bubbles ||= {}), S = 160;
    const b = (B[kind] ||= { c: makeCanvas(S), full: false });
    const g = b.c.getContext('2d'), k = S / 96;
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#f8eccd'; g.strokeStyle = '#2e1a0a'; g.lineWidth = 3.4 * k; g.lineJoin = 'round';
    for (const [x, y, r] of [[48, 40, 35], [24, 80, 7], [13, 91, 3.6]]) { g.beginPath(); g.arc(x * k, y * k, r * k, 0, 6.3); g.fill(); g.stroke(); }
    // a soft highlight, so it reads as a puff rather than a flat disc
    g.fillStyle = 'rgba(255, 255, 255, 0.55)'; g.beginPath(); g.ellipse(40 * k, 24 * k, 20 * k, 9 * k, -0.35, 0, 6.3); g.fill();
    const want = BUBBLE_PICS[kind], pic = want && iconPicture('r', want);
    if (pic) { const d = 52 * k; g.imageSmoothingQuality = 'high'; g.drawImage(pic, 48 * k - d / 2, 41 * k - d / 2, d, d); }
    else if (!want) { g.fillStyle = '#2e1a0a'; g.font = `bold ${46 * k}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 48 * k, 43 * k); }
    b.full = !want || !!pic;
    if (b.mat) b.mat.map.needsUpdate = true;
    else {
      const tex = new THREE.CanvasTexture(b.c);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      b.mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xd8d8d8 });
    }
    return b;
  }
  setBubble(v, kind) {
    v.bubbleKind = kind || null;
    if (v.bubble) { v.group.remove(v.bubble); v.bubble = null; }
    if (!kind) return;
    const b = this.bubbles?.[kind];
    const mat = (b && b.full ? b : this.paintBubble(kind)).mat; // (painted again until its picture has been made)
    const sp = new THREE.Sprite(mat);
    sp.scale.setScalar(0.23);
    sp.position.set(0.05, 0.72, 0);
    sp.userData.sharedGeo = true; sp.userData.keepMat = true;
    v.group.add(sp);
    v.bubble = sp;
  }

  // Villagers who meet on the road wave to each other (a nod, if their hands are full).
  greetings(dt) {
    if ((this.greetIn = (this.greetIn ?? 1) - dt) > 0) return;
    this.greetIn = 0.35;
    const w = this.world, now = w.time, list = [];
    for (const u of w.units) {
      if (u.hidden || u.squad || (u.anim !== 'walk' && u.anim !== 'idle')) continue;
      const v = this.uviews.get(u.id);
      if (v && !v.greet && (v.greeted || 0) < now) list.push([u, v]);
    }
    for (let i = 0; i < list.length; i++) {
      const [a, va] = list[i];
      if (va.greet) continue;
      for (let j = i + 1; j < list.length; j++) {
        const [b, vb] = list[j];
        if (vb.greet || (a.anim === 'idle' && b.anim === 'idle')) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz;
        if (d2 > 2.4 || d2 < 0.09) continue;
        // only as they come towards one another, not once they have passed
        const fa = Math.sin(va.dir) * dx + Math.cos(va.dir) * dz, fb = -(Math.sin(vb.dir) * dx + Math.cos(vb.dir) * dz);
        if (fa < 0.2 || fb < 0.2) continue;
        va.greeted = vb.greeted = now + 14 + Math.random() * 10;
        if (Math.random() < 0.3) break;
        va.greet = { t: 0, side: Math.sign(Math.cos(va.dir) * dx - Math.sin(va.dir) * dz) || 1 };
        vb.greet = { t: 0.15, side: Math.sign(-Math.cos(vb.dir) * dx + Math.sin(vb.dir) * dz) || 1 };
        break;
      }
    }
  }

  // A siege engine: a model like a building's, with one piece that moves (the catapult's arm, the ram's beam),
  // rolled about the field as its squad goes and worked in time with the blows the battle counts.
  syncEngine(u, dt) {
    const w = this.world;
    let v = (this.eviews ||= new Map()).get(u.id);
    if (!v) {
      const model = this.model(u.kind, u.team || 0), sp = model.spin[0];
      const group = toObject(model.parts, this.mats), arm = toObject(sp.parts, this.mats);
      arm.position.set(...sp.at);
      group.add(arm);
      group.traverse((o) => { o.userData.sharedGeo = true; if (o.isMesh) o.matrixAutoUpdate = false; });
      this.dyn.add(group);
      v = { group, arm, dir: u.dir, swing: 0, stone: null, loaded: true };
      // (the stone in a catapult's cup is the one piece of rock on its arm: it is taken out when it has been thrown)
      if (STATS[u.kind].ranged) { v.stone = arm.children.find((o) => o.material === this.mats.rock) || null; v.stone?.geometry.computeBoundingSphere(); }
      this.eviews.set(u.id, v);
    }
    const y = u.deck ?? w.heightAt(u.x, u.z), S = this.unitScale * (u.size || 1);
    let dd = u.dir - v.dir;
    dd = Math.atan2(Math.sin(dd), Math.cos(dd));
    v.dir += dd * (u.deck != null ? 1 : Math.min(1, dt * 5));
    // it rides the slope it stands on
    const e = 0.45, px = u.deck != null ? 0 : (w.heightAt(u.x + Math.sin(v.dir) * e, u.z + Math.cos(v.dir) * e) - w.heightAt(u.x - Math.sin(v.dir) * e, u.z - Math.cos(v.dir) * e)) / (2 * e);
    let sunk = 0, tilt = 0;
    if (u.dead) { tilt = Math.min(1, u.deadT / 0.5) * 0.42; sunk = u.deadT > FALLEN.lie ? Math.min(1, (u.deadT - FALLEN.lie) / (FALLEN.gone - FALLEN.lie)) : 0; }
    v.group.position.set(u.x, y - sunk * 0.5 * S, u.z);
    v.group.rotation.set(-Math.atan(px), v.dir, tilt, 'YXZ');
    v.group.scale.setScalar(S);
    v.group.visible = this.sight.sees(u.x, y + 0.4 * S, u.z, S, S);
    // the moving piece
    const st = STATS[u.kind], at = st.ranged ? st.ranged.at : st.at, a = u.anim === 'fight' && !u.dead ? u.atk : -1;
    let want = 0;
    if (a >= 0 && st.ranged) {
      // the arm is wound down, let go, flies up against the bar, and is wound down again
      if (a < at) want = -0.1 * (a / at);
      else { const k = (a - at) / (1 - at); want = k < THROW_TIME ? (k / THROW_TIME) * THROW_END : THROW_END * Math.max(0, 1 - (k - THROW_TIME) / 0.75) ** 1.6; }
      v.swing = a >= at && (a - at) / (1 - at) < THROW_TIME ? want : v.swing + (want - v.swing) * Math.min(1, dt * 9);
    } else if (a >= 0) {
      // the beam is hauled back, swung into the gate, and swings back
      if (a < at) want = 0.2 * (a / at) ** 0.7;
      else { const k = (a - at) / (1 - at); want = k < 0.16 ? 0.2 - (k / 0.16) * 0.4 : -0.2 * Math.max(0, 1 - (k - 0.16) / 0.6); }
      v.swing = want;
    } else v.swing += (0 - v.swing) * Math.min(1, dt * 3);
    v.arm.rotation.x = v.swing;
    // the stone rides in the cup until the arm lets it go (from then on it is the one in the air: see syncBattle),
    // and there is another in the cup once the arm has been wound down again
    if (v.stone) {
      const k = a >= at ? (a - at) / (1 - at) : -1;
      if (k >= (THROW_TIME * THROW_LETS_GO) / THROW_END && k < 0.9) v.loaded = false;
      else if (v.swing < 0.15) v.loaded = true;
      v.stone.visible = v.loaded;
    }
  }

  // Where a catapult's stone leaves its cup, and how long after the catch is slipped: the shot begins there and then,
  // not at the foot of the engine. (Worked out once for each stone, from the engine as it stands at that moment.)
  stoneStart(a) {
    let s = (this.stoneStarts ||= new WeakMap()).get(a);
    if (s !== undefined) return s;
    const u = a.by, v = u && this.eviews?.get(u.id), R = u && STATS[u.kind]?.ranged;
    s = null;
    if (v && v.stone && R) {
      const c = v.stone.geometry.boundingSphere.center;
      _v.copy(c).applyAxisAngle(_p.set(1, 0, 0), THROW_LETS_GO).add(v.arm.position);
      v.group.updateMatrixWorld(true);
      v.group.localToWorld(_v);
      s = { x: _v.x, y: _v.y, z: _v.z, t: (R.period * (1 - R.at) * THROW_TIME * THROW_LETS_GO) / THROW_END, r: (v.stone.geometry.boundingSphere.radius * v.group.scale.x) / 0.13 };
    }
    this.stoneStarts.set(a, s);
    return s;
  }

  // Somebody is gone from the picture: a figure, or an engine.
  dismiss(id) {
    const v = this.uviews.get(id), e = this.eviews?.get(id);
    if (v) { this.dyn.remove(v.group); disposeVillager(v); this.uviews.delete(id); }
    if (e) { this.dyn.remove(e.group); this.eviews.delete(id); }
  }

  syncUnits(dt) {
    const w = this.world;
    // a bubble painted before its picture had been made is painted again once it has
    if (this.bubbles && (this.bubbleT = (this.bubbleT || 0) + 1) % 20 === 0) for (const k in this.bubbles) if (!this.bubbles[k].full) this.paintBubble(k);
    if (w.removed?.length) {
      for (const id of w.removed) this.dismiss(id);
      w.removed.length = 0;
    }
    this.unmade = 0;
    const frameNo = (this.unitFrame = (this.unitFrame || 0) + 1);
    // (those aboard a ship are drawn with the rest: `deck` is how high they stand. See fleet/view.js)
    for (const list of [w.units, this.fleet?.people || []]) for (const u of list) {
      if (u.flyY != null || isShip(u.kind)) continue;
      if (STATS[u.kind]?.engine) { this.syncEngine(u, dt); continue; }
      let v = this.uviews.get(u.id);
      if (!v) {
        // somebody not seen before is modelled on another thread, and steps into the picture when that is done (figures.js)
        const team = u.team != null ? TEAMS[u.team] : null;
        if (!wantFigure(u.kind, u.id, this.mats, this.pal, team)) { this.unmade++; continue; }
        v = makeVillager(u.kind, u.id, this.mats, this.pal, team);
        v.group.traverse((o) => { o.userData.sharedGeo = true; });
        canFadeVillager(v); // (asks for the shaders it will fade with: see fade.js)
        v.group.figure = v.skeleton.figure = v;
        v.at = new THREE.Matrix4();
        v.group.updateMatrixWorld = figureWorld;
        v.skeleton.update = figureBones;
        v.dir = u.dir;
        v.ox = u.ox; v.oz = u.oz;
        this.dyn.add(v.group);
        this.uviews.set(u.id, v);
      }
      v.group.visible = !u.hidden;
      if (u.hidden) continue;
      if ((u.bubble || null) !== (v.bubbleKind || null)) this.setBubble(v, u.bubble);
      if (v.bubble) v.bubble.position.y = 0.72 + Math.sin(w.time * 3 + u.id) * 0.012;
      const aboard = u.deck != null, x = aboard ? u.x : u.x + v.ox, z = aboard ? u.z : u.z + v.oz, y = aboard ? u.deck : w.heightAt(x, z);
      v.group.position.set(x, y, z);
      // out of the picture, shadow and all, it is not drawn (it goes on with its work all the same: that can be heard)
      const seen = (v.group.visible = this.sight.sees(x, y + 0.35 * this.unitScale, z, this.unitScale, this.unitScale));
      {
        // full detail near the camera, the lighter model beyond (with a little slack so it does not flicker), and
        // the distant one from where what that leaves out is a few pixels across and no more (see Sight.reach)
        const ex = x - this.eye.x, ez = z - this.eye.z, d2 = ex * ex + ez * ez + this.eye.y * this.eye.y, lim = this.unitScale * (v.low ? 7 : 8);
        const far = DISTANT_FIGURE * FIGURE_SCALE * this.unitScale * this.sight.reach * (v.low === 2 ? 0.93 : 1.07);
        const was = v.low, now = this.sight.now;
        setVillagerDetail(v, d2 > lim * lim ? (d2 > far * far ? 2 : 1) : 0);
        // (one that was in the picture a frame ago as another model goes over to this one by degrees: both are
        // drawn for a moment, see fade.js. One that has only now come into it was not seen as anything else.)
        if (v.low !== was) {
          const go = seen && v.seenAt === frameNo - 1 && now > 0 && canFadeVillager(v);
          if (v.fade && !go) fadeVillager(v, was, null);
          v.fade = go ? { from: was, t0: now } : null;
        }
        if (v.fade) {
          const t = (now - v.fade.t0) / FADE_TIME;
          if (t < 1 && seen) fadeVillager(v, v.fade.from, t);
          else { fadeVillager(v, v.fade.from, null); v.fade = null; }
        }
        if (seen) v.seenAt = frameNo;
      }
      // Its pose is worked out afresh every frame close to. Far off, where a figure is a few dozen pixels tall, the
      // graphics settings may say every second or third frame; and out of the picture it is every fourth (it has to
      // go on, for the blows that are heard). The time in between is kept and made up, and the figure still moves
      // over the ground every frame: only its limbs wait.
      const every = !seen ? 4 : v.low ? this.q?.figures || 1 : 1;
      const turn = every <= 1 || (frameNo + u.id) % every === 0 || v.wasSeen !== seen || v.wasLow !== v.low || !!v.fade; // (two models of it are showing: they keep step)
      v.wasSeen = seen; v.wasLow = v.low; v.held = !turn;
      v.owed = (v.owed || 0) + dt;
      let sunk = 0;
      if (u.squad) {
        // the battle keeps time for the blows; flinches and parries ease in and out
        v.sync = u.anim === 'fight' && !u.dead ? u.atk : null;
        v.flinch = (v.flinch || 0) + ((u.hurt > 0.12 ? 1 : 0) - (v.flinch || 0)) * Math.min(1, dt * 16);
        v.parry = (v.parry || 0) + ((u.block > 0.1 ? 1 : 0) - (v.parry || 0)) * Math.min(1, dt * 16);
        sunk = u.dead && u.deadT > FALLEN.lie ? Math.min(1, (u.deadT - FALLEN.lie) / (FALLEN.gone - FALLEN.lie)) : 0;
        if (sunk) v.group.position.y -= sunk * sunk * (v.horse ? 0.6 : 0.34) * this.unitScale; // the fallen sink away, and quickly
      }
      let dd = u.dir - v.dir;
      dd = Math.atan2(Math.sin(dd), Math.cos(dd));
      v.dir += dd * (aboard ? 1 : Math.min(1, dt * 12));
      v.group.rotation.y = v.dir;
      v.group.scale.setScalar(this.unitScale * (u.size || 1) * (1 - sunk * 0.25));
      // drive the legs from how fast the villager is really moving, so feet stay planted
      const moved = aboard ? 0 : Math.hypot(u.x - (v.lx ?? u.x), u.z - (v.lz ?? u.z)); // (it is the ship that moves)
      v.lx = u.x; v.lz = u.z;
      if (dt > 0) v.spd = (v.spd ?? 0) + (Math.min(3, moved / dt) - (v.spd ?? 0)) * Math.min(1, dt * 8);
      v.bare = !!u.bare;
      if (turn) { animateVillager(v, u.anim, u.carry || null, v.owed, Math.max(0.3, v.spd ?? 0), this.mats); v.owed = 0; }
      if (v.struck) { v.struck = 0; this.onStrike(u, x, z); }
      if (v.carryObj && !v.carryObj.userData.tagged) {
        v.carryObj.traverse((o) => { o.userData.sharedGeo = true; });
        v.carryObj.userData.tagged = true;
      }
    }
  }

  // ------------------------------------------------------------- battle ----

  // Squad banners, selection rings, wound pips, arrows in the air, and the sound and dust of the fighting.
  syncBattle(dt, cam) {
    const w = this.world, B = w.battle, k = this.unitScale / 2;
    if (!this.bt) {
      const ring = new THREE.RingGeometry(0.2, 0.26, 20).rotateX(-Math.PI / 2);
      const mk = (geo, mat, n) => { const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.userData.keep = true; this.dyn.add(im); return im; };
      this.bt = {
        rings: mk(ring, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }), 240),
        pips: mk(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, transparent: true }), 700),
        arrows: mk(new THREE.BoxGeometry(0.012, 0.012, 0.26), new THREE.MeshStandardMaterial({ color: '#b8a67c', roughness: 0.85 }), 400),
        stones: mk(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshStandardMaterial({ color: '#a9a498', roughness: 0.95, flatShading: true }), 40), // what the catapults throw
        balls: mk(new THREE.IcosahedronGeometry(0.075, 2), new THREE.MeshStandardMaterial({ color: '#26272c', roughness: 0.45, metalness: 0.5 }), 40), // and the ships' guns
        flags: new Map(), stuck: [], late: [],
      };
      this.bt.pips.renderOrder = 20;
      this.bt.arrows.castShadow = true; this.bt.stones.castShadow = true; this.bt.balls.castShadow = true;
      // the flash of a blade through the air: a crescent, bright in the middle and fading to its tips
      const arc = new THREE.RingGeometry(0.47, 0.56, 14, 1, -0.5, 2.2), ap = arc.attributes.position, ac = new Float32Array(ap.count * 3);
      for (let i = 0; i < ap.count; i++) {
        const a = Math.atan2(ap.getY(i), ap.getX(i)), r = Math.hypot(ap.getX(i), ap.getY(i));
        const t = Math.sin(Math.PI * Math.min(1, Math.max(0, (a + 0.5) / 2.2))) ** 1.5 * (r > 0.5 ? 0.85 : 0);
        ac[i * 3] = ac[i * 3 + 1] = ac[i * 3 + 2] = t;
      }
      arc.setAttribute('color', new THREE.BufferAttribute(ac, 3));
      this.bt.arcs = mk(arc, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), 96);
      this.bt.arcs.count = 0;
      this.bt.arcList = [];
      // what the pointer is over while there are squads to order: a lit patch under each man, a mark on the ground
      // where they would go, and an arrowhead bobbing over the place
      const M = battleMarks(), flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      const decal = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      this.bt.glow = mk(flat, decal(M.glow), 320);
      this.bt.glow.count = 0;
      // (each has its colours from the start: a board given its first colour in the middle of a fight would have its shader made then)
      for (const im of [this.bt.rings, this.bt.pips, this.bt.arcs, this.bt.glow]) im.setColorAt(0, WHITE);
      this.bt.goal = new THREE.Mesh(flat, decal(M.goal));
      this.bt.goal.material.color.copy(MARCH);
      const head = new THREE.ConeGeometry(0.5, 1, 4).rotateX(Math.PI);
      this.bt.arrow = new THREE.Group();
      this.bt.arrowMat = new THREE.MeshBasicMaterial({ toneMapped: false });
      const rim = new THREE.Mesh(head, new THREE.MeshBasicMaterial({ color: '#1a0d05', side: THREE.BackSide, toneMapped: false }));
      rim.scale.set(1.3, 1.16, 1.3);
      this.bt.arrow.add(new THREE.Mesh(head, this.bt.arrowMat), rim);
      for (const o of [this.bt.goal, this.bt.arrow]) { o.visible = false; o.frustumCulled = false; this.dyn.add(o); }
      // the token over a soldier as he falls, one board of them for each army
      this.bt.tokens = M.fallen.map((map) => { const im = mk(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }), 80); im.renderOrder = 21; im.count = 0; return im; });
      this.bt.fallen = [];
    }
    const bt = this.bt, sel = this.battleSel || new Set(), mark = this.battleMark || null, fleet = this.fleet;
    if (fleet) fleet.rings.count = 0; // (a ship has a line on the water round her, where a squad has rings or lit patches)

    // --- blades flashing
    {
      let a = 0;
      for (let i = bt.arcList.length - 1; i >= 0; i--) {
        const A = bt.arcList[i];
        if ((A.life -= dt) <= 0) { bt.arcList.splice(i, 1); continue; }
        if (a >= 96) continue;
        const f = A.life / 0.2, grow = (1.25 - f * 0.4) * k * A.size;
        _q1.setFromAxisAngle(_upY, A.dir - Math.PI / 2);
        if (A.sweep) _q1.multiply(_q0b.setFromEuler(_e1.set(-Math.PI / 2 + 0.25, 0, -0.6 + (1 - f) * 0.5)));
        else _q1.multiply(_q0b.setFromEuler(_e1.set(A.tilt, 0, (1 - f) * -0.45)));
        _m.compose(_v.set(A.x, A.y, A.z), _q1, _v2.set(grow, grow, grow));
        bt.arcs.setMatrixAt(a, _m); bt.arcs.setColorAt(a, _arcCol.setRGB(0.95 * f, 0.92 * f, 0.8 * f)); a++;
      }
      bt.arcs.count = a;
      bt.arcs.instanceMatrix.needsUpdate = true;
      if (bt.arcs.instanceColor) bt.arcs.instanceColor.needsUpdate = true;
    }

    // --- rings under the squad the chosen ones are sent against (red); the chosen squads themselves stand on
    // lit patches of gold (below, with what the pointer is over)
    let n = 0;
    const ringFor = (s, col) => {
      for (const u of s.units) {
        if (n >= 240) return;
        if (isShip(u.kind)) { fleet?.ring(u, col); continue; }
        const r = u.flyY != null ? 6.7 : (STATS[u.kind].mounted ? 1.7 : 1) * k;
        _m.compose(_v.set(u.x, u.flyY != null ? u.flyY - 1.52 : w.heightAt(u.x, u.z) + 0.03, u.z), _q0, _v2.set(r, 1, r));
        bt.rings.setMatrixAt(n, _m); bt.rings.setColorAt(n, col); n++;
      }
    };
    const marked = new Set();
    for (const s of sel) if (s.target && s.target.units.length) marked.add(s.target);
    if (mark && mark.units.length) marked.add(mark);
    for (const s of marked) ringFor(s, s.team === 0 ? GOLD : RED);
    // where a squad has just been sent: a ring that closes on the spot
    for (let i = (this.btMarks ||= []).length - 1; i >= 0; i--) {
      const mk = this.btMarks[i];
      if ((mk.life -= dt) <= 0) { this.btMarks.splice(i, 1); continue; }
      const r = (1 + mk.life * 3.5) * k;
      _m.compose(_v.set(mk.x, Math.max(0, w.heightAt(mk.x, mk.z)) + 0.04, mk.z), _q0, _v2.set(r, 1, r));
      if (n < 240) { bt.rings.setMatrixAt(n, _m); bt.rings.setColorAt(n, mk.foe ? RED : GOLD); n++; }
    }
    bt.rings.count = n;
    bt.rings.instanceMatrix.needsUpdate = true;
    if (bt.rings.instanceColor) bt.rings.instanceColor.needsUpdate = true;

    // --- what a click would do just now (battle-ui.js says: `battleHover`): the squad it would be an attack on
    // is lit red, man by man, under an arrowhead; a squad it would choose is lit pale; and open ground shows
    // the one mark the chosen squads would be sent to.
    // (It beats by the wall clock, not the game's: orders are given with the game paused, too.)
    {
      const H = this.battleHover || null, now = performance.now() / 1000, beat = 0.5 + 0.5 * Math.sin(now * 7), far = Math.max(1, (cam?.dist || 30) / 30);
      let g = 0, tip = null;
      const lit = (x, z, size, col) => {
        if (g >= 320) return;
        _m.compose(_v.set(x, Math.max(0, w.heightAt(x, z)) + 0.04, z), _q0, _v2.set(size, 1, size));
        bt.glow.setMatrixAt(g, _m); bt.glow.setColorAt(g, col); g++;
      };
      bt.goal.visible = false;
      for (const s of sel) {
        const size = STATS[s.kind].flying ? 3.04 : (STATS[s.kind].mounted ? 1.55 : 1) * k * 0.7;
        for (const u of s.units) if (isShip(u.kind)) fleet?.ring(u, GOLD); else if (u !== this.follow) lit(u.x, u.z, size, GOLD);
      }
      if (H && H.squad && H.squad.units.length) {
        const s = H.squad, foe = H.type === 'attack', horse = STATS[s.kind].mounted, hull = isShip(s.kind);
        if (hull) fleet?.ring(s.units[0], foe ? HOT : PALE, foe ? 0.06 + beat * 0.1 : 0.05);
        else for (const u of s.units) lit(u.x, u.z, (u.flyY != null ? 4 : horse ? 1.55 : 1) * k * (foe ? 0.78 + beat * 0.1 : 0.72), foe ? HOT : PALE);
        if (foe) tip = { x: s.cx, z: s.cz, h: STATS[s.kind].flying ? s.units[0].flyY + 2.79 - Math.max(0, w.heightAt(s.cx, s.cz)) : hull ? (fleet?.mast(s.units[0]) ?? 2) + 0.1 : (horse ? 1.05 : 0.7) * this.unitScale, col: HOT };
      } else if (H && H.type === 'move') {
        const size = k * far * (1.15 + beat * 0.1);
        bt.goal.visible = true;
        bt.goal.position.set(H.x, Math.max(0, w.heightAt(H.x, H.z)) + 0.06, H.z);
        bt.goal.rotation.y = now * 0.9;
        bt.goal.scale.set(size, 1, size);
        tip = { x: H.x, z: H.z, h: 0.3 * this.unitScale, col: MARCH };
      }
      bt.glow.count = g;
      bt.glow.instanceMatrix.needsUpdate = true;
      if (bt.glow.instanceColor) bt.glow.instanceColor.needsUpdate = true;
      bt.arrow.visible = !!tip;
      if (tip) {
        const size = 0.34 * k * Math.max(0.8, Math.min(3, (cam?.dist || 30) / 24));
        bt.arrowMat.color.copy(tip.col);
        bt.arrow.position.set(tip.x, Math.max(0, w.heightAt(tip.x, tip.z)) + tip.h + size * (0.75 + beat * 0.35), tip.z);
        bt.arrow.rotation.y = now * 2.2;
        bt.arrow.scale.set(size * 0.8, size, size * 0.8);
      }
    }

    // --- wound pips over anyone who has been hurt (and over the chosen squads)
    n = 0;
    const cq = cam ? _q1.setFromEuler(_e1.set(-cam.pitch, cam.yaw, 0, 'YXZ')) : _q0, ps = 0.05 * k * Math.max(1, (cam?.dist || 30) / 26);
    for (const u of B.live || []) {
      if ((u.hp >= u.maxHp && !sel.has(u.squad)) || (u.team && !w.seenAt(Math.floor(u.x), Math.floor(u.z)))) continue;
      const count = Math.min(u.maxHp, 10);
      const y = u.flyY != null ? u.flyY + 2.55 : isShip(u.kind) ? (fleet?.mast(u) ?? 2) + 0.42 : w.heightAt(u.x, u.z) + (STATS[u.kind].mounted ? 1.02 : 0.62) * this.unitScale;
      for (let i = 0; i < count && n < 700; i++) {
        _m.compose(_v.set(u.x, y, u.z).add(_v2.set((i - (count - 1) / 2) * ps * 1.25, 0, 0).applyQuaternion(cq)), cq, _v2.set(ps, ps, ps));
        bt.pips.setMatrixAt(n, _m); bt.pips.setColorAt(n, i * u.maxHp < u.hp * count ? (u.team === 0 ? PIP_BLUE : PIP_RED) : PIP_OUT); n++;
      }
    }
    bt.pips.count = n;
    bt.pips.instanceMatrix.needsUpdate = true;
    if (bt.pips.instanceColor) bt.pips.instanceColor.needsUpdate = true;

    // --- a token over each soldier as he falls: it springs up, rises a little way and is gone
    {
      const counts = [0, 0], size = 0.4 * k * Math.max(1, (cam?.dist || 30) / 28), LIFE = 1.25;
      for (let i = bt.fallen.length - 1; i >= 0; i--) {
        const f = bt.fallen[i];
        if ((f.t += dt) >= LIFE) { bt.fallen.splice(i, 1); continue; }
        const im = bt.tokens[f.team], c = counts[f.team];
        if (c >= 80) continue;
        const a = f.t / 0.16, up = a < 1 ? 1.25 * (1 - (1 - a) ** 2) : 1 + 0.25 * Math.exp(-(f.t - 0.16) * 14);
        const s = size * up * Math.min(1, (LIFE - f.t) / 0.25);
        _m.compose(_v.set(f.x, f.y + (f.h + 0.3 * (1 - Math.exp(-f.t * 3))) * this.unitScale, f.z), cq, _v2.set(s, s, s));
        im.setMatrixAt(c, _m);
        counts[f.team] = c + 1;
      }
      bt.tokens.forEach((im, t) => { im.count = counts[t]; im.instanceMatrix.needsUpdate = true; });
    }

    // --- a banner for every squad, carried beside its first man
    const seen = new Set();
    for (const s of B.squads) {
      const lead = s.units[0];
      if (!lead || STATS[s.kind].flying || isShip(s.kind)) continue; // (a ship flies her own)
      seen.add(s.id);
      let f = bt.flags.get(s.id);
      if (!f) { f = this.flagObject(s); bt.flags.set(s.id, f); this.dyn.add(f); }
      const bx = lead.x - Math.cos(lead.dir) * 0.2 * k * 2 - Math.sin(lead.dir) * 0.12, bz = lead.z + Math.sin(lead.dir) * 0.2 * k * 2 - Math.cos(lead.dir) * 0.12;
      f.position.set(bx, w.heightAt(bx, bz), bz);
      f.scale.setScalar(this.unitScale / 2);
      f.userData.cloth.rotation.y = Math.sin(w.time * 1.3 + s.id) * 0.22 + 0.3;
      f.userData.cloth.scale.y = sel.has(s) ? 1.25 : 1;
    }
    for (const [id, f] of bt.flags) if (!seen.has(id)) { this.dyn.remove(f); bt.flags.delete(id); }

    // --- arrows and bolts: in flight, then standing in the turf for a while
    n = 0;
    const put = (x, y, z, dx, dy, dz, bolt) => {
      if (n >= 400) return;
      _v.set(x, y, z);
      _m.lookAt(_v, _v2.set(x + dx, y + dy, z + dz), UP);
      _m.setPosition(_v);
      _m.scale(_v2.set(bolt ? 1.6 : 1, bolt ? 1.6 : 1, (bolt ? 0.7 : 1) * k * 1.6));
      bt.arrows.setMatrixAt(n++, _m);
    };
    let ns = 0, nb = 0;
    for (const a of B.shots) {
      const t = a.t / a.dur, x = a.x0 + (a.x1 - a.x0) * t, z = a.z0 + (a.z1 - a.z0) * t;
      if (a.kind === 'ball') { // (out of the gun's mouth: how high that is over the sea is known)
        if (nb < 40) bt.balls.setMatrixAt(nb++, _m.makeTranslation(x, a.h0 + (a.h1 + Math.max(0, w.heightAt(a.x1, a.z1)) - a.h0) * t + Math.sin(t * Math.PI) * a.arc, z));
        continue;
      }
      const y0 = w.heightAt(a.x0, a.z0) + (a.h0 ?? 0.4 * this.unitScale), y1 = a.flyY ?? w.heightAt(a.x1, a.z1) + 0.15; // (h0: loosed from a tower's top)
      const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * a.arc;
      if (a.kind === 'stone') {
        if (ns >= 40) continue;
        const lift = a.prey ? this.strikeAt(a.prey) - 0.15 : 0, from = this.stoneStart(a);
        if (!from) { _m.makeRotationX(a.t * 5).setPosition(x, y + lift * t, z); bt.stones.setMatrixAt(ns++, _m); continue; } // (its engine is gone: as it was reckoned)
        if (a.t < from.t) continue; // (still in the cup, on its way up)
        // out of the cup, and from there to where it comes down (the stone in the cup is smaller than one in the air is drawn: it grows as it goes)
        const f = Math.min(1, (a.t - from.t) / Math.max(0.05, a.dur - from.t)), size = from.r + (1 - from.r) * Math.min(1, f * 5);
        _m.makeRotationX(a.t * 5).scale(_v2.set(size, size, size)).setPosition(from.x + (a.x1 - from.x) * f, from.y + (y1 + lift - from.y) * f + Math.sin(f * Math.PI) * a.arc, from.z + (a.z1 - from.z) * f);
        bt.stones.setMatrixAt(ns++, _m);
        continue;
      }
      put(x, y, z, -(a.x1 - a.x0), -((y1 - y0) + Math.cos(t * Math.PI) * Math.PI * a.arc), -(a.z1 - a.z0), a.kind === 'bolt');
    }
    for (let i = bt.stuck.length - 1; i >= 0; i--) {
      const a = bt.stuck[i];
      a.life -= dt;
      if (a.life <= 0) { bt.stuck.splice(i, 1); continue; }
      put(a.x, a.y + 0.06 - Math.max(0, 1 - a.life) * 0.2, a.z, -Math.sin(a.dir) * 0.5, 0.85, -Math.cos(a.dir) * 0.5, a.kind === 'bolt');
    }
    bt.arrows.count = n;
    bt.arrows.instanceMatrix.needsUpdate = true;
    bt.stones.count = ns;
    bt.stones.instanceMatrix.needsUpdate = true;
    bt.balls.count = nb;
    bt.balls.instanceMatrix.needsUpdate = true;
    fleet?.ringed();

    // --- what just happened
    for (const e of B.fx) {
      if (fleet?.fx(e)) continue;
      const y = e.flyY ?? w.heightAt(e.x || 0, e.z || 0);
      if (e.type === 'breath') this.sound('breath', e.x, e.z);
      else if (e.type === 'death' && e.flyY != null) {
        this.sound('roar', e.x, e.z, { rate: 0.72 });
        bt.late.push({ t: 1.28, x: e.x, z: e.z, big: true });
      } else if (e.type === 'block') {
        this.sound(e.steel ? 'clash' : 'thunk', e.x, e.z, { gain: 0.8 });
        if (e.steel || e.flyY != null) this.spray(e.x, e.flyY ?? y + 0.45 * this.unitScale, e.z, 4, ['#fff2c0', '#ffd870'], { speed: 1.5, up: 0.8, size: 0.018, life: 0.35 });
      } else if (e.type === 'hit') {
        this.sound('thunk', e.x, e.z);
        this.spray(e.x, e.flyY ?? y + 0.45 * this.unitScale, e.z, 5, ['#fff6d8', '#ffe9a0', '#ffffff'], { speed: 1.3, up: 1.1, size: 0.022, life: 0.4 });
        if (e.flyY == null && Math.random() < 0.5) this.sound('voice', e.x, e.z, { mood: 'heave', gain: 0.7 });
      } else if (e.type === 'death' && STATS[e.kind].engine) {
        // an engine broken up: timber, not a body
        this.sound('crash', e.x, e.z, { gain: 0.9 });
        this.spray(e.x, y + 0.5, e.z, 16, CHIPS, { speed: 1.8, up: 1.6, size: 0.05, life: 0.9 });
        this.dust(e.x, y + 0.3, e.z, 0.8, '#cdbf9c', 0.4);
      } else if (e.type === 'smash') {
        if (e.ram) {
          // a ram's head gone home: splinters, and the dust shaken out of the gate
          this.sound('chop', e.x, e.z, { gain: 1.1 });
          this.sound('thunk', e.x, e.z, { gain: 1.2 });
          this.spray(e.x, y + 0.8, e.z, 9, CHIPS, { speed: 1.8, up: 1.6, size: 0.05, life: 0.9 });
          this.dust(e.x, y + 0.7, e.z, 0.5, '#d9d2b8', 0.38);
        } else this.stoneBurst(e, y);
      } else if (e.type === 'death') {
        this.sound('thunk', e.x, e.z, { gain: 1.1 });
        this.sound('voice', e.x, e.z, { mood: 'oof', gain: 0.9 });
        if (STATS[e.kind].mounted) this.sound('neigh', e.x, e.z, { gain: 0.8 });
        bt.late.push({ t: 0.72, x: e.x, z: e.z, big: !!STATS[e.kind].mounted });
        bt.fallen.push({ t: 0, x: e.x, y, z: e.z, team: e.team ? 1 : 0, h: STATS[e.kind].mounted ? 0.85 : 0.55 });
      } else if (e.type === 'loose') { if (e.kind === 'stone') { this.sound('thunk', e.x, e.z, { gain: 1.2 }); this.sound('door', e.x, e.z, { gain: 0.8 }); } else this.sound(e.kind === 'bolt' ? 'crossbow' : 'bow', e.x, e.z, { gain: 0.7 }); }
      else if (e.type === 'stuck') { if (!e.quiet) { bt.stuck.push({ x: e.x, y, z: e.z, dir: e.dir, kind: e.kind, life: 9 }); if (bt.stuck.length > 160) bt.stuck.shift(); } }
      else if (e.type === 'batter') {
        // an axe into a doorpost: chips fly
        this.sound('chop', e.x, e.z, { gain: 0.8 });
        this.spray(e.x, y + 0.5, e.z, 4, CHIPS, { speed: 1.2, up: 1.0, size: 0.03, life: 0.5 });
      }
      else if (e.type === 'over') { this.sound('fanfare', 32, 32); }
      else if (e.type === 'yell') for (let i = 0; i < Math.min(3, e.n); i++) this.sound('voice', e.x + i * 0.4, e.z, { mood: 'charge', delay: i * 0.09, deep: i % 2 === 0, gain: 0.8 });
    }
    B.fx.length = 0;
    // the thump and dust as a body comes to earth
    for (let i = bt.late.length - 1; i >= 0; i--) {
      const l = bt.late[i];
      if ((l.t -= dt) > 0) continue;
      bt.late.splice(i, 1);
      this.dust(l.x, w.heightAt(l.x, l.z) + 0.06, l.z, l.big ? 0.5 : 0.3, '#d8cdb4', 0.3);
      this.sound('drop', l.x, l.z, { gain: 0.9 });
    }
  }

  orderMark(x, z, foe = false) { (this.btMarks ||= []).push({ x, z, foe, life: 0.7 }); }

  // A squad's banner: a pole with a swallow-tailed flag in the army's colours and a device for the kind of troops.
  flagObject(s) {
    const T = TEAMS[s.team], g = new Geo(900 + s.team, { uvMul: 1 / 3.5 });
    g.mat('wood', '#8a6a48').cyl(0, 0, 0, 0.012, 0.012, 1.05, { seg: 6 });
    g.mat('iron', '#d2ae4a').sphere(0, 1.07, 0, 0.026);
    const pole = toObject(g.build(), this.mats);
    const c = new Geo(905 + s.team, { uvMul: 1 / 3.5 });
    // (the cloth hangs down from its top edge, which is where it is set on the pole: a chosen squad's is made taller
    // by letting it down, not by lifting it off the pole's head. A box is placed by its foot.)
    const FH = 0.2, BAND = 0.028, IN = 0.018, MARK = 0.09;
    for (let i = 0; i < 6; i++) {
      const x = 0.0283 + i * 0.0567;
      c.mat('flag', T.color).box(x, -FH, 0, 0.058, FH, 0.008);
      c.mat('flag', T.trim).box(x, -IN - BAND, 0, 0.058, BAND, 0.01); // a stripe along the top of the cloth,
      c.box(x, -FH + IN, 0, 0.058, BAND, 0.01);                       // and one along the foot
    }
    const kindMark = { militia: 1, axeman: 2, swordsman: 3, spearman: 1, pikeman: 2, bowman: 1, crossbowman: 2, scout: 1, knight: 3 }[s.kind] || 1;
    for (let i = 0; i < kindMark; i++) c.mat('flag', T.trim).box(0.1 + i * 0.07, -(FH + MARK) / 2, 0, 0.035, MARK, 0.012, { rz: Math.PI / 4 }); // (between the stripes)
    c.fly('flag', 0, 0.34, 0.03);
    const cloth = toObject(c.build(), this.mats);
    cloth.position.y = 1.02;
    const o = new THREE.Group();
    o.add(pole, cloth);
    o.userData.cloth = cloth;
    o.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    return o;
  }

  // ------------------------------------------------------------- fields ----

  syncFields() {
    const w = this.world;
    if (this.fviews.size > w.fields.size) // a farm was pulled down: its crops go with it
      for (const [id, m] of this.fviews) if (!w.fields.has(id)) { this.dyn.remove(m); this.fviews.delete(id); }
    for (const f of w.fields.values()) {
      let m = this.fviews.get(f.id);
      if (!m) {
        m = new THREE.Mesh(this.cropGeo, this.mats.crops[0]);
        m.userData.sharedGeo = true;
        m.position.set(f.x + 0.5, w.heightAt(f.x + 0.5, f.z + 0.5), f.z + 0.5);
        m.rotation.y = (f.id % 2) * Math.PI;
        m.receiveShadow = true;
        this.dyn.add(m);
        this.fviews.set(f.id, m);
      }
      m.visible = f.stage !== 'soil';
      if (!m.visible) continue;
      m.scale.set(1, 0.15 + 0.85 * f.growth, 1);
      m.material = this.mats.crops[Math.round(Math.max(0, (f.growth - 0.35) / 0.65) * 5)];
    }
  }

  // ------------------------------------------------------------ effects ----

  // One of each thing that is not in the scene yet but will be, for its shader to be made ahead of time (see main.js).
  warmObjects() {
    const g = new THREE.Group(), tri = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) tri.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
    for (const k of ['treeBark', 'pineBark', 'leaves', 'pine']) g.add(new THREE.Mesh(tri, this.mats[k])); // a tree as it falls: one by itself, not one of a stand
    const smoke = this.puffSprite();
    this.puffMats.push(smoke.material); // (kept, or its shader would go with it)
    g.add(smoke);
    return g;
  }

  // The shaders that things fade from one model to another with (fade.js) are made as soon as there is something
  // that may: `warmLater`, given by the game, has the renderer make them without the picture waiting.
  warmFades() {
    const w = fadeProxies();
    if (!w) return;
    if (this.warmLater) this.warmLater(w.group).then(w.done, w.done);
    else w.done();
  }

  // A sprite of smoke or dust: each fades by itself, so each has a material of its own (kept and used again, see puffMats).
  // (`cloud`: thick smoke or dust, with a body to it, where chimney smoke is a wisp)
  puffSprite(cloud = false) {
    const mat = this.puffMats.pop() || this.mats.puff.clone();
    mat.map = cloud ? this.cloudTexture() : this.mats.puff.map;
    mat.color.copy(this.mats.puff.color);
    mat.rotation = Math.random() * 6.3;
    mat.opacity = 0;
    return new THREE.Sprite(mat);
  }

  puff(x, y, z) {
    if (this.smoke.length > 90 || this.q?.smoke === false) return;
    const m = this.puffSprite();
    m.position.set(x, y, z);
    this.dyn.add(m);
    this.smoke.push({ m, life: 0, max: 3.4 + Math.random() * 1.6, vx: 0.16 + Math.random() * 0.1, vz: (Math.random() - 0.5) * 0.1, vy: 0.42, s0: 0.16, grow: 0.75, op: 0.42 });
  }

  // A short-lived puff of dust hugging the ground.
  dust(x, y, z, size = 0.3, color = '#d8cdb4', op = 0.34) {
    if (this.smoke.length > 130) return;
    const m = this.puffSprite();
    m.material.color.set(color);
    m.position.set(x, y, z);
    this.dyn.add(m);
    this.smoke.push({ m, life: 0, max: 0.8 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 0.25, vz: (Math.random() - 0.5) * 0.25, vy: 0.12, s0: size * 0.45, grow: size, op });
  }

  buildBits() {
    this.bitsMat?.dispose();
    this.bitsMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.bitsMat, BITS);
    im.frustumCulled = false;
    im.castShadow = true;
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < BITS; i++) { im.setMatrixAt(i, _m); im.setColorAt(i, WHITE); }
    this.dyn.add(im);
    this.bitsMesh = im;
    this.bits = Array.from({ length: BITS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), ax: new THREE.Vector3(), rot: 0, spin: 0, w: 0, h: 0, grav: 0, gy: 0, leaf: false }));
    this.bitNext = 0;
  }

  // Throw `n` loose bits from a point. `dir` aims them (radians, game heading),
  // `leaf` makes them flutter down instead of dropping, `chunk` makes lumps of them and not flakes, `grav` is how
  // hard they are pulled down (less than nothing: sparks, which rise), `glow` how much brighter than daylight they are.
  spray(x, y, z, n, colors, o = {}) {
    const { dir = null, speed = 1.4, up = 1.5, size = 0.035, leaf = false, spread = 1, life = 1.3, chunk = false, grav = null, glow = 1, arc = 2.2 } = o;
    for (let k = 0; k < n; k++) {
      const a = dir === null ? Math.random() * 6.283 : dir + (Math.random() - 0.5) * arc;
      const sp = speed * (0.35 + Math.random() * 0.75), w = size * (0.6 + Math.random() * 0.9);
      _c.set(colors[(Math.random() * colors.length) | 0]);
      if (glow !== 1) _c.multiplyScalar(glow);
      this.throwBit(x + (Math.random() - 0.5) * 0.12 * spread, y + (Math.random() - 0.5) * 0.1 * (chunk ? 1 : spread), z + (Math.random() - 0.5) * 0.12 * spread,
        Math.sin(a) * sp, up * (0.4 + Math.random() * 0.8), Math.cos(a) * sp,
        w, leaf ? w * 0.12 : w * (chunk ? 0.55 + Math.random() * 0.4 : 0.25 + Math.random() * 0.4), life * (0.7 + Math.random() * 0.6), _c, leaf ? 2.2 : grav ?? 7.5, leaf);
    }
  }

  // One loose bit: where it starts, how it is going, how big it is and for how long.
  throwBit(x, y, z, vx, vy, vz, w, h, life, color, grav = 7.5, leaf = false) {
    const b = this.bits[this.bitNext], i = this.bitNext;
    this.bitNext = (this.bitNext + 1) % BITS;
    b.p.set(x, y, z);
    b.v.set(vx, vy, vz);
    b.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    b.rot = Math.random() * 6.283;
    b.spin = (Math.random() - 0.5) * 22;
    b.w = w; b.h = h;
    b.leaf = leaf;
    b.grav = grav;
    b.gy = this.world.heightAt(x, z) + 0.01;
    b.life = b.max = life;
    b.seed = Math.random() * 6.283;
    this.bitsMesh.setColorAt(i, color);
    this.bitsMesh.instanceColor.needsUpdate = true;
  }

  // The picture of a cloud of dust or smoke: full in the middle and lumpy at the edge. (The light of the scene is
  // mixed as light is, not as the eye sees it, so a thin grey wisp over sunlit ground all but vanishes: what is meant
  // to be seen has to be nearly solid at its heart.)
  cloudTexture() {
    if (this.cloudTex) return this.cloudTex;
    const S = 128, c = makeCanvas(S), x = c.getContext('2d'), rnd = mulberry32(77);
    const blob = (cx, cy, r, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.72, `rgba(255,255,255,${a * 0.9})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); };
    blob(S / 2, S / 2, S * 0.33, 0.92);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + rnd() * 0.5, d = S * (0.2 + rnd() * 0.1); blob(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, S * (0.12 + rnd() * 0.08), 0.75 + rnd() * 0.2); }
    const t = (this.cloudTex = new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // Dust thrown: a cloud that starts off fast the way it is sent and slows as it spreads.
  billow(x, y, z, vx, vy, vz, size, color, op, life = 1.4) {
    if (this.smoke.length > 250) return;
    const m = this.puffSprite(true);
    m.material.color.set(color);
    m.position.set(x, y, z);
    this.dyn.add(m);
    this.smoke.push({ m, life: 0, max: life, vx, vz, vy, s0: size * 0.4, grow: size * 1.1, op, out: true, thick: true });
  }

  // Smoke off something burning: dark, and it climbs.
  plume(x, y, z, size, color, op) {
    if (this.smoke.length > 300) return;
    const m = this.puffSprite(true);
    m.material.color.set(color);
    m.position.set(x, y, z);
    this.dyn.add(m);
    this.smoke.push({ m, life: 0, max: 2.2 + Math.random() * 1.4, vx: 0.3 + Math.random() * 0.25, vz: (Math.random() - 0.5) * 0.2, vy: 1.25 + Math.random() * 0.6, s0: size * 0.55, grow: size * 1.0, op, thick: true });
  }

  // How far up something a catapult's stone strikes it.
  strikeAt(b) {
    if (b.def.wall) return WALL.H * 0.8;
    const v = this.bviews.get(b.id);
    return Math.min(2.4, Math.max(0.7, (v?.model.height || 2) * 0.55));
  }

  // A catapult's stone come down. On a wall or a building it bursts: a flash of dust, the stone and what it broke
  // thrown back the way it came and up over the wall, grit after it, and the dust left hanging. On open ground it
  // buries itself and throws up earth.
  stoneBurst(e, gy) {
    const b = e.hit && e.b ? e.b : null, wood = !!b && (b.def.wood || !b.def.cost?.stone), back = (e.dir ?? 0) + Math.PI;
    if (!b) {
      this.sound('boulder', e.x, e.z, { gain: 0.6 });
      this.spray(e.x, gy + 0.08, e.z, 16, EARTH, { speed: 1.9, up: 2.6, size: 0.06, life: 1.3, chunk: true });
      this.spray(e.x, gy + 0.08, e.z, 10, STONES, { speed: 2.6, up: 2, size: 0.035, life: 0.9 });
      for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283; this.billow(e.x, gy + 0.12, e.z, Math.sin(a) * 1.1, 0.3 + Math.random() * 0.4, Math.cos(a) * 1.1, 0.6, '#8f7c5a', 0.8, 1.1 + Math.random() * 0.6); }
      this.jolt(0.22, e.x, e.z);
      return;
    }
    const chips = wood ? CHIPS : STONES, pale = wood ? '#b39b6c' : '#b3ab9b';
    // (it strikes the face it was thrown at: the stone was aimed at the middle of the thing, which is inside it)
    const m = b.def.wall ? -0.24 : b.w === 1 ? -0.06 : 0.06, sx = Math.sin(back), sz = Math.cos(back);
    let x = e.x, z = e.z;
    for (let i = 0; i < 60 && x > b.x - m && x < b.x + b.w + m && z > b.z - m && z < b.z + b.h + m; i++) { x += sx * 0.05; z += sz * 0.05; }
    e = { ...e, x, z };
    const y = this.world.heightAt(b.cx, b.cz) + this.strikeAt(b);
    this.sound('boulder', e.x, e.z, { gain: 1.15 });
    if (wood) this.sound('crash', e.x, e.z, { gain: 0.6 });
    // the flash of it, and the cloud rolling out after
    this.billow(e.x, y, e.z, 0, 0.2, 0, 1.6, '#fff6dc', 0.95, 0.4);
    for (let i = 0; i < 10; i++) {
      const a = back + (Math.random() - 0.5) * (i < 6 ? 1.6 : 3.4), sp = 0.9 + Math.random() * 1.5;
      this.billow(e.x, y + (Math.random() - 0.5) * 0.4, e.z, Math.sin(a) * sp, 0.25 + Math.random() * 0.7, Math.cos(a) * sp, 0.8 + Math.random() * 0.5, pale, 0.9, 1.1 + Math.random() * 0.9);
    }
    for (let i = 0; i < 3; i++) this.billow(e.x + sx * 0.2 + (Math.random() - 0.5) * 0.6, y + 0.1 + Math.random() * 0.5, e.z + sz * 0.2 + (Math.random() - 0.5) * 0.6, sx * 0.2, 0.3 + Math.random() * 0.2, sz * 0.2, 1.0, pale, 0.5, 2.4 + Math.random() * 1.2);
    // the stone itself in pieces, and the blocks it knocked out: back at the men who threw it, and some clean over
    this.spray(e.x, y, e.z, 12, chips, { dir: back, arc: 2.6, speed: 2.8, up: 3.1, size: 0.11, life: 2.4, chunk: true, spread: 2.5 });
    this.spray(e.x, y, e.z, 7, chips, { speed: 2.2, up: 3.6, size: 0.085, life: 2.4, chunk: true, spread: 2.5 });
    this.spray(e.x, y, e.z, 30, wood ? CHIPS : FLAKES, { dir: back, arc: 3.4, speed: 3.6, up: 2.9, size: 0.05, life: 1.6, spread: 3 });
    this.spray(e.x, y, e.z, 22, wood ? CHIPS : FLAKES, { speed: 4.4, up: 3.4, size: 0.024, life: 0.9, spread: 2 });
    this.jolt(0.5, e.x, e.z);
  }

  updateBits(dt) {
    const im = this.bitsMesh;
    let any = false;
    for (let i = 0; i < BITS; i++) {
      const b = this.bits[i];
      if (b.life <= 0) continue;
      any = true;
      b.life -= dt;
      if (b.life <= 0) { _m.makeScale(0, 0, 0); im.setMatrixAt(i, _m); continue; }
      b.v.y -= b.grav * dt;
      if (b.leaf) {
        // leaves drift and side-slip on the way down
        if (b.v.y < -0.55) b.v.y = -0.55;
        b.v.x += Math.sin(b.seed + b.life * 6) * dt * 1.2 - b.v.x * dt * 1.5;
        b.v.z += Math.cos(b.seed * 1.7 + b.life * 5) * dt * 1.2 - b.v.z * dt * 1.5;
      }
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < b.gy) {
        b.p.y = b.gy;
        b.v.y *= -0.28; b.v.x *= 0.45; b.v.z *= 0.45; b.spin *= 0.3;
        if (Math.abs(b.v.y) < 0.25) { b.v.set(0, 0, 0); b.spin = 0; b.grav = 0; }
      }
      b.rot += b.spin * dt;
      _q.setFromAxisAngle(b.ax, b.rot);
      const f = Math.min(1, b.life / 0.35);
      _m.compose(b.p, _q, _s.set(b.w * f, b.h * f, b.w * f * 0.8));
      im.setMatrixAt(i, _m);
    }
    if (any) im.instanceMatrix.needsUpdate = true;
  }

  // A villager's tool has just landed a blow.
  onStrike(u, x, z) {
    const w = this.world, k = this.unitScale / 2;
    const fx = Math.sin(u.dir), fz = Math.cos(u.dir), y = w.heightAt(x, z);
    if (u.squad) {
      // in battle the blows are sounded where they land; only hooves are heard from here
      const st = STATS[u.kind];
      if (u.anim === 'fight' && !u.dead && this.bt && !st.ranged && !st.vsHorse) {
        // a cut: the blade leaves a flash in the air
        const v = this.uviews.get(u.id), up = (st.mounted ? 1.2 : 0.74) * this.unitScale * 0.5;
        const sweep = !st.mounted && ((v?.cut || 0) + Math.floor((v?.seed || 0) * 3)) % 3 === 1;
        this.bt.arcList.push({ x: x + fx * 0.16 * k, y: y + up * (sweep ? 0.9 : 1), z: z + fz * 0.16 * k, dir: v ? v.dir : u.dir, sweep, tilt: (Math.random() - 0.5) * 0.5, size: st.mounted ? 1.25 : 1, life: 0.2 });
      }
      if (u.anim === 'walk' || u.anim === 'charge') {
        this.sound('hoof', x, z, { gain: 0.8 });
        if (Math.random() < 0.4) this.dust(x, y + 0.04, z, 0.16, '#d8cdb4', 0.16);
      }
      return;
    }
    if (u.kind === 'woodcutter') {
      const t = u.target;
      if (u.state === 'chop' && t && t._slot !== undefined) {
        const tx = t.x + 0.5 + t.ox, tz = t.z + 0.5 + t.oz;
        this.spray(tx - fx * 0.06, y + 0.42 * k, tz - fz * 0.06, 7, CHIPS, { dir: u.dir + Math.PI, speed: 1.3, up: 1.3, size: 0.04 });
        this.sound('chop', tx, tz);
        t.fallDir = u.dir;
        if (!t._shake) this.shaking.push(t);
        t._shake = 1;
        // a few leaves shaken loose from the crown
        const pine = t.type === 'pine', top = TREE_SCALE * t.scale * (pine ? 2.4 : 1.9);
        this.spray(tx, y + top, tz, pine ? 3 : 5, pine ? NEEDLES : LEAVES, { speed: 0.5, up: 0.2, size: 0.045, leaf: true, spread: 7, life: 3 });
      } else if (u.state === 'limb' && t) {
        const pine = t.type === 'pine', r = 0.2 + Math.random() * 0.9;
        this.sound('limb', t.logX, t.logZ);
        this.spray(t.logX + fx * r, y + 0.12, t.logZ + fz * r, 7, pine ? NEEDLES : LEAVES, { speed: 0.9, up: 1.5, size: 0.048, leaf: true, spread: 4, life: 2.2 });
        this.spray(t.logX, y + 0.1, t.logZ, 3, CHIPS, { speed: 1, up: 1.2, size: 0.035 });
      } else {
        this.spray(x + fx * 0.3 * k, y + 0.05, z + fz * 0.3 * k, 3, EARTH, { speed: 0.7, up: 1.1, size: 0.035 }); // planting: clods of earth
        this.sound('dig', x, z);
      }
    } else if (u.kind === 'mason') {
      const r = u.target;
      if (!r) return;
      const rx = r.x + 0.5 - fx * 0.42, rz = r.z + 0.5 - fz * 0.42;
      this.spray(rx, y + 0.3, rz, 7, FLAKES, { dir: u.dir + Math.PI, speed: 1.5, up: 1.6, size: 0.04 });
      this.dust(rx, y + 0.3, rz, 0.36, '#e4dfd2');
      this.sound('pick', rx, rz);
    } else if (u.kind === 'builder') {
      const px = x + fx * 0.3 * k, pz = z + fz * 0.3 * k;
      if (u.anim === 'dig') {
        // earth thrown aside from the footings
        this.sound('dig', px, pz);
        this.spray(px, y + 0.08, pz, 6, EARTH, { dir: u.dir - 1.4, speed: 1.1, up: 1.5, size: 0.04 });
      } else if (u.anim === 'pave') {
        this.spray(px, y + 0.04, pz, 3, FLAKES, { speed: 0.6, up: 0.9, size: 0.026 });
        this.dust(px, y + 0.06, pz, 0.2, '#d8d2c4', 0.22);
        this.sound('pave', px, pz);
      } else {
        this.sound('hammer', px, pz);
        this.spray(px, y + 0.3 * k, pz, 3, CHIPS, { dir: u.dir + Math.PI, speed: 0.8, up: 1, size: 0.03 });
        if (Math.random() < 0.5) this.dust(px, y + 0.1, pz, 0.22, '#d8cdb4', 0.2);
      }
    } else if (u.kind === 'farmer') {
      const reaping = u.anim === 'work';
      if (reaping) this.sound('scythe', x, z);
      else this.spray(x + Math.cos(u.dir) * 0.3 * k + fx * 0.25 * k, y + 0.5 * k, z - Math.sin(u.dir) * 0.3 * k + fz * 0.25 * k, 7, ['#e8d48a', '#d8c070', '#f0e0a0'], { dir: u.dir, speed: 1.0, up: 0.5, size: 0.018, spread: 5, life: 0.9 }); // a handful of seed
      if (reaping) this.spray(x + fx * 0.4 * k, y + 0.12, z + fz * 0.4 * k, 4, ['#d8b84a', '#c8a43a', '#e4cc6a'], { speed: 0.8, up: 1.0, size: 0.03, leaf: true, spread: 3, life: 1.4 });
    } else if (u.state === 'chore' && u.home?.station) {
      // at the bench outside the workshop
      const st = u.home.station, a = u.anim, top = (h) => y + h * k * (2 / 3.5);
      if (a === 'forge') {
        this.sound('anvil', st.x, st.z, { gain: 0.75 });
        this.spray(st.x, top(0.68), st.z, 6, ['#fff2c0', '#ffd870', '#ff9a40'], { speed: 1.5, up: 1.2, size: 0.018, life: 0.45 });
      } else if (a === 'saw') {
        this.sound('saw', st.x, st.z, { gain: 0.7 });
        this.spray(st.x, top(0.6), st.z + 0.05, 3, CHIPS, { speed: 0.4, up: 0.2, size: 0.02, life: 0.8 });
      } else if (a === 'cleave') {
        this.sound('cleaver', st.x, st.z, { gain: 0.8 });
      } else if (a === 'knead' || a === 'scoop') {
        this.dust(st.x, top(0.7), st.z + 0.04, 0.2, '#f6f0e2', 0.3); // a puff of flour
        this.sound('tap', st.x, st.z, { gain: 0.5 });
      } else if (a === 'scrape') {
        this.sound('scrape', st.x, st.z, { gain: 0.8 });
      } else if (a === 'stoke') {
        this.dust(st.x - 0.3 * k, top(0.45), st.z + 0.03, 0.3, '#f4f6f8', 0.4); // steam off the quench
        this.sound('furnace', st.x, st.z, { gain: 0.6 });
      } else if (a === 'work') {
        this.sound('pick', st.x, st.z, { gain: 0.8 });
        this.spray(st.x, top(0.35), st.z, 5, st.tint === 'coal' ? ['#2a2622', '#3a3632', '#1e1c1a'] : FLAKES, { dir: u.dir + Math.PI, speed: 1.2, up: 1.4, size: 0.035 });
      }
    } else if (u.anim === 'walk') {
      // hooves (only riders report footfalls)
      this.sound('hoof', x, z);
      if (Math.random() < 0.3) this.dust(x, y + 0.04, z, 0.14, '#d8cdb4', 0.14);
    } else if (u.anim === 'scatter') {
      // feed flung over the fence
      this.spray(x + fx * 0.35 * k, y + 0.5 * k, z + fz * 0.35 * k, 7, ['#e8d48a', '#c8a85a', '#f0e0a0'], { dir: u.dir, speed: 1.1, up: 0.6, size: 0.02, spread: 5, life: 0.9 });
      if (Math.random() < 0.35) this.sound('oink', x + fx, z + fz);
    } else if (u.anim === 'dig') {
      // the groom forking hay
      this.spray(x + fx * 0.4 * k, y + 0.25 * k, z + fz * 0.4 * k, 6, ['#d8c070', '#c8b060', '#e4d08a'], { dir: u.dir - 1.4, speed: 0.9, up: 1.4, size: 0.035, leaf: true, spread: 4, life: 1.6 });
      this.sound('scythe', x, z, { gain: 0.5 });
    } else if (u.anim === 'pick') {
      if (Math.random() < 0.5) this.spray(x + fx * 0.35 * k, y + 0.45 * k, z + fz * 0.35 * k, 2, ['#4a7c2a', '#35661f'], { speed: 0.3, up: 0.2, size: 0.035, leaf: true, life: 1.4 });
    } else if (u.anim === 'fight') {
      // soldiers at drill
      const px = x + fx * 0.5 * k, pz = z + fz * 0.5 * k;
      if (u.kind === 'bowman') this.sound('bow', x, z, { gain: 0.6 });
      else if (u.kind === 'crossbowman') this.sound('crossbow', x, z, { gain: 0.6 });
      else {
        const steel = u.kind === 'swordsman' || Math.random() < 0.3;
        this.sound(steel ? 'clash' : 'thunk', px, pz, { gain: 0.6 });
        if (steel) this.spray(px, y + 0.55 * k, pz, 3, ['#fff2c0', '#ffd870'], { speed: 1.4, up: 0.8, size: 0.016, life: 0.35 }); // a spark off the blades
      }
    }
  }

  stumpObject(t) {
    this.stumpParts ||= {};
    const pine = t.type === 'pine';
    let parts = this.stumpParts[pine ? 'pine' : 'oak'];
    if (!parts) {
      const g = new Geo(pine ? 17 : 19);
      g.mat(pine ? 'pineBark' : 'treeBark').lathe(0, -0.02, 0, [[0.15, 0], [0.11, 0.04], [0.096, 0.1], [0.09, 0.17]], { seg: 10 });
      for (let i = 0; i < 4; i++) { // root flares
        const a = i * 1.57 + 0.4 + g.rng() * 0.5;
        g.rod(V3(Math.cos(a) * 0.07, 0.07, Math.sin(a) * 0.07), V3(Math.cos(a) * 0.21, -0.03, Math.sin(a) * 0.21), 0.035, 0.018, { seg: 6 });
      }
      // the fresh cut, a step where the hinge tore, and a few rings
      g.mat('wood', '#ead7a8').cyl(0, 0.15, 0, 0.088, 0.09, 0.02, { seg: 10 });
      g.mat('wood', '#f2e2ba').box(0.02, 0.165, -0.06, 0.1, 0.035, 0.03, { ry: 0.2 });
      g.mat('wood', '#cdb682').torus(0, 0.171, 0, 0.05, 0.003, { rx: Math.PI / 2, seg: 14 });
      g.torus(0.004, 0.171, 0.003, 0.026, 0.003, { rx: Math.PI / 2, seg: 10 });
      parts = this.stumpParts[pine ? 'pine' : 'oak'] = g.build();
    }
    const o = toObject(parts, this.mats);
    o.traverse((m) => { m.userData.sharedGeo = true; });
    return o;
  }

  startFall(t) {
    const w = this.world, bx = t.x + 0.5 + t.ox, bz = t.z + 0.5 + t.oz, by = w.heightAt(bx, bz);
    const f = { tree: t, t: 0, landed: false, log: null };
    this.falling.push(f);
    if (t._shake) { t._shake = 0; this.shaking.splice(this.shaking.indexOf(t), 1); }
    const stump = this.stumpObject(t);
    stump.position.set(bx, by, bz);
    stump.rotation.y = t.rot;
    stump.scale.setScalar(TREE_SCALE * t.scale * 1.05);
    this.dyn.add(stump);
    this.stumps.push({ m: stump, y: by, t: 0 });
    this.sound('creakFall', bx, bz);
    if (this.stumps.length > 60) this.dyn.remove(this.stumps.shift().m);
    this.spray(bx, by + 0.2, bz, 8, CHIPS, { speed: 0.9, up: 1.2, size: 0.04 });
  }

  updateTrees(dt) {
    const w = this.world;
    for (let i = this.shaking.length - 1; i >= 0; i--) {
      const t = this.shaking[i];
      t._shake *= Math.exp(-dt * 5.5);
      if (t._shake < 0.02 || t._slot === undefined) { t._shake = 0; this.shaking.splice(i, 1); if (t._slot !== undefined) this.setTreeMatrix(t, 0); continue; }
      this.setTreeMatrix(t, 0.028 * t._shake * Math.sin(t._shake * 24));
    }
    const T = 1.45;
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i], t = f.tree;
      f.t += dt;
      let a = 1;
      if (f.t < T) a = (f.t / T) ** 2.7; // a slow creak, then all at once
      else {
        const q = (f.t - T) / 0.6;
        if (q < 1) a = 1 - 0.05 * Math.sin(q * Math.PI) * (1 - q); // and a bounce as the crown hits
        if (!f.landed) {
          f.landed = true;
          const d = t.fallDir || 0, pine = t.type === 'pine', len = TREE_SCALE * t.scale * (pine ? 2.6 : 2.0);
          this.sound('crash', t.x + 0.5 + t.ox + Math.sin(d) * len * 0.6, t.z + 0.5 + t.oz + Math.cos(d) * len * 0.6);
          for (let k = 0; k < 4; k++) {
            const r = len * (0.45 + k * 0.18), x = t.x + 0.5 + t.ox + Math.sin(d) * r, z = t.z + 0.5 + t.oz + Math.cos(d) * r, y = w.heightAt(x, z);
            this.spray(x, y + 0.25, z, 9, pine ? NEEDLES : LEAVES, { speed: 1.5, up: 2.0, size: 0.052, leaf: true, spread: 5, life: 2.6 });
            this.dust(x, y + 0.12, z, 0.75, '#d9d2b8', 0.3);
          }
        }
      }
      const limb = sm(t.limb || 0);
      this.setTreeMatrix(t, a, 1 - limb, 0.95);
      if (limb > 0 && !f.log && !t.taken) {
        f.log = new THREE.Group();
        const o = goodsObject('log', this.mats);
        o.traverse((m) => { m.userData.sharedGeo = true; });
        f.log.add(o);
        f.log.position.set(t.logX, w.heightAt(t.logX, t.logZ) + 0.03 * this.unitScale, t.logZ);
        f.log.rotation.y = t.fallDir;
        this.dyn.add(f.log);
      }
      if (f.log) f.log.scale.setScalar(this.unitScale * (0.3 + 0.7 * limb));
      if (t.taken || f.t > 40) {
        if (f.log) this.dyn.remove(f.log);
        this.setTreeMatrix(t, 1, 0);
        if (t._slot !== undefined) { this.treeSet(t).free.push(t._slot); t._slot = undefined; }
        this.falling.splice(i, 1);
      }
    }
    // stumps weather for a while, then sink back into the ground
    for (let i = this.stumps.length - 1; i >= 0; i--) {
      const s = this.stumps[i];
      s.t += dt;
      if (s.t > 80) {
        s.m.position.y = s.y - (s.t - 80) * 0.04;
        if (s.t > 86) { this.dyn.remove(s.m); this.stumps.splice(i, 1); }
      }
    }
  }

  // ---------------------------------------------------------------- night ----

  updateNight(dt, cam) {
    const night = !!this.style.night;
    if (this.q?.life !== false) for (const b of this.birds) if (b.kind === 'gull') b.g.visible = !night;
    if (!night) return;
    const t = (this.nightT += dt);
    // candle flicker on every window and lantern
    const k = 1 + Math.sin(t * 9.1) * 0.035 + Math.sin(t * 23.7) * 0.025 + Math.sin(t * 3.3) * 0.03;
    applyGlow(this.mats, this.style, k);
    // doorway lamps follow the camera
    this.lampT -= dt;
    if (this.lampT <= 0) {
      this.lampT = 0.4;
      const done = this.world.buildings.filter((b) => b.state === 'done');
      const near = done.map((b) => ({ b, d: Math.hypot(b.ex - cam.tx, b.ez - cam.tz) })).sort((a, b) => a.d - b.d);
      this.lamps.forEach((l, i) => {
        const e = near[i];
        l.userData.on = !!e;
        if (e) l.position.set(e.b.ex + 0.5, this.world.heightAt(e.b.cx, e.b.cz) + 0.62, e.b.ez + 0.22);
      });
      // a house newly finished (or pulled down) changes where the lamplight lies
      const sig = done.length + ':' + done.reduce((s, b) => s + b.id, 0);
      if (sig !== this.glow.sig) { this.glow.sig = sig; this.paintGlow(done); }
    }
    // each flame has its own beat on top of the one they share
    this.lamps.forEach((l, i) => {
      const f = k + Math.sin(t * 7.3 + i * 1.9) * 0.05 + Math.sin(t * 16.7 + i * 4.1) * 0.035;
      l.intensity += ((l.userData.on ? 5.2 * f : 0) - l.intensity) * Math.min(1, dt * 4);
    });
    this.glow.amt.value = (this.style.groundGlow ?? 1.3) * k;
  }

  // The map of lamplight on the ground: a pool before each door, and a softer skirt
  // of window light round the walls.
  paintGlow(done) {
    const g = this.glow, x = g.ctx, P = GLOW_PX;
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#000';
    x.fillRect(0, 0, g.canvas.width, g.canvas.height);
    x.globalCompositeOperation = 'lighter';
    const pool = (cx, cz, r, a, col) => {
      const gr = x.createRadialGradient(cx * P, cz * P, 0, cx * P, cz * P, r * P);
      gr.addColorStop(0, `rgba(${col},${a})`);
      gr.addColorStop(0.4, `rgba(${col},${a * 0.42})`);
      gr.addColorStop(1, `rgba(${col},0)`);
      x.fillStyle = gr;
      x.fillRect((cx - r) * P, (cz - r) * P, 2 * r * P, 2 * r * P);
    };
    for (const b of done) {
      pool(b.ex + 0.5, b.ez + 0.25, 2.2, 0.8, '255,176,96');
      pool(b.cx, b.cz, Math.max(b.w, b.h) * 0.5 + 1.7, 0.5, '255,160,84');
    }
    g.tex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- birds ----

  // A bird with two-jointed wings: `s` is its wingspan in tiles.
  makeBird(s, body, wing, tip) {
    const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, side: THREE.DoubleSide });
    const mB = mat(body), mW = mat(wing), mT = mat(tip);
    const g = new THREE.Group();
    const add = (geo, m, parent = g) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; parent.add(o); return o; };
    const b = add(new THREE.SphereGeometry(1, 8, 6), mB);
    b.scale.set(s * 0.075, s * 0.07, s * 0.2);
    const head = add(new THREE.SphereGeometry(s * 0.055, 7, 5), mB);
    head.position.set(0, s * 0.02, s * 0.2);
    const beak = add(new THREE.ConeGeometry(s * 0.018, s * 0.07, 5), mat('#e8b040'));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, s * 0.015, s * 0.27);
    const flat = (pts) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
      geo.computeVertexNormals();
      return geo;
    };
    add(flat([[-s * 0.05, 0, -s * 0.16], [s * 0.05, 0, -s * 0.16], [s * 0.075, 0, -s * 0.34], [-s * 0.05, 0, -s * 0.16], [s * 0.075, 0, -s * 0.34], [-s * 0.075, 0, -s * 0.34]]), mW); // tail
    const wings = [];
    for (const sx of [-1, 1]) {
      const inner = new THREE.Group();
      inner.position.set(sx * s * 0.05, s * 0.02, s * 0.03);
      g.add(inner);
      const a = sx * s * 0.25;
      add(flat([[0, 0, s * 0.1], [a, 0, s * 0.085], [a, 0, -s * 0.07], [0, 0, s * 0.1], [a, 0, -s * 0.07], [0, 0, -s * 0.1]]), mW, inner);
      const outer = new THREE.Group();
      outer.position.x = a;
      inner.add(outer);
      const o = sx * s * 0.27;
      add(flat([[0, 0, s * 0.085], [o * 0.6, 0, s * 0.05], [0, 0, -s * 0.07], [o * 0.6, 0, s * 0.05], [o * 0.6, 0, -s * 0.06], [0, 0, -s * 0.07]]), mW, outer);
      add(flat([[o * 0.6, 0, s * 0.05], [o, 0, -s * 0.05], [o * 0.6, 0, -s * 0.06]]), mT, outer);
      wings.push({ inner, outer, sx });
    }
    g.traverse((o) => { o.userData.bird = true; });
    return { g, wings, mats: [mB, mW, mT] };
  }

  buildBirds() {
    const w = this.world, rng = mulberry32(91);
    for (const b of this.birds || []) for (const m of b.mats) m.dispose();
    this.birds = [];
    // gulls wheel over the nearest open water
    let wx = N / 2, wz = N / 2, best = Infinity;
    for (let z = 4; z < N - 4; z += 2)
      for (let x = 4; x < N - 4; x += 2) {
        if (w.heightAt(x, z) > -1.1) continue;
        const d = Math.hypot(x - N / 2, z - N / 2);
        if (d < best) { best = d; wx = x; wz = z; }
      }
    for (let i = 0; i < 3; i++) {
      const b = this.makeBird(0.62, '#d2d0ca', '#9aa0a8', '#34363c');
      Object.assign(b, { kind: 'gull', cx: wx + (rng() - 0.5) * 5, cz: wz + (rng() - 0.5) * 5, r: 4.5 + rng() * 4, a: rng() * 6.283, w: (0.16 + rng() * 0.08) * (i % 2 ? -1 : 1), h: 4.6 + rng() * 2.4, t: rng() * 20 });
      this.birds.push(b);
    }
    // and now and then a little flock crosses the valley
    const cols = ['#4a3a30', '#3a3230', '#5a4636', '#32302e', '#54402e', '#403630'];
    this.flock = { t: 4 + rng() * 6, birds: [], on: false };
    for (let i = 0; i < 6; i++) {
      const b = this.makeBird(0.34, cols[i], cols[(i + 2) % 6], '#2a2624');
      Object.assign(b, { kind: 'flock', ox: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.55 + (rng() - 0.5) * 0.2, oz: -Math.ceil(i / 2) * 0.6 + (rng() - 0.5) * 0.25, oy: (rng() - 0.5) * 0.5, t: rng() * 9 });
      b.g.visible = false;
      this.flock.birds.push(b);
      this.birds.push(b);
    }
    for (const b of this.birds) this.dyn.add(b.g);
  }

  // Butterflies over the meadows by day. Each is a pair of wings; all of them are drawn in one batch.
  buildButterflies() {
    const P = [], C = [];
    const fan = (pts) => { for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) { P.push(q[0], 0, q[1]); const k = q[0] > 0.7 ? 0.42 : 1; C.push(k, k, k); } };
    fan([[0, 0.08], [0.5, 0.95], [1.0, 0.72], [0.95, 0.14], [0, -0.04]]); // fore wing, dark at the tip
    fan([[0, 0], [0.8, -0.04], [0.74, -0.58], [0.3, -0.74], [0, -0.3]]); // hind wing
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.computeVertexNormals();
    this.flutterMat?.dispose();
    this.flutterMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.12 });
    const n = 26, im = (this.flutter = new THREE.InstancedMesh(g, this.flutterMat, n * 2));
    im.frustumCulled = false;
    const cols = ['#fff6e0', '#ffe14a', '#ff9a2e', '#8ec8ff', '#fff6e0', '#ffd0e4', '#ffb020'];
    this.flutterList = [];
    for (let i = 0; i < n; i++) {
      this.flutterList.push({ ok: false, x: 0, y: 0.3, z: 0, hx: 0, hz: 0, ax: 0, az: 0, ah: 0.3, aimT: 0, rest: 0, dir: Math.random() * 6.283, t: Math.random() * 9, p: Math.random() * 6.283, s: 0.042 + Math.random() * 0.022 });
      _c.set(cols[i % cols.length]);
      im.setColorAt(i * 2, _c); im.setColorAt(i * 2 + 1, _c);
    }
    im.count = 0;
    this.dyn.add(im);
  }

  updateButterflies(dt, cam) {
    const im = this.flutter, w = this.world;
    if (!im) return;
    const on = !this.style.night && cam.dist < 44 && this.q?.life !== false;
    im.visible = on;
    if (!on || dt <= 0) return;
    const L = this.flutterList;
    for (let i = 0; i < L.length; i++) {
      const b = L[i];
      b.t += dt;
      if (!b.ok || Math.abs(b.x - cam.tx) > 22 || Math.abs(b.z - cam.tz) > 22) {
        // keep them where the eye is: find a patch of open grass somewhere in view
        b.ok = false;
        for (let k = 0; k < 4 && !b.ok; k++) {
          const x = cam.tx + (Math.random() - 0.5) * 36, z = cam.tz + (Math.random() - 0.5) * 36;
          if (x < 2 || z < 2 || x > N - 3 || z > N - 3 || w.heightAt(x, z) < 0.12 || w.bld[Math.floor(z) * N + Math.floor(x)]) continue;
          b.ok = true; b.x = b.hx = x; b.z = b.hz = z; b.aimT = 0; b.rest = 0;
        }
      }
      if (!b.ok) { _m.makeScale(0, 0, 0); im.setMatrixAt(i * 2, _m); im.setMatrixAt(i * 2 + 1, _m); continue; }
      if ((b.aimT -= dt) <= 0) {
        b.ax = b.hx + (Math.random() - 0.5) * 2.6; b.az = b.hz + (Math.random() - 0.5) * 2.6;
        b.ah = 0.1 + Math.random() * 0.42; b.aimT = 0.7 + Math.random() * 1.6;
        if (Math.random() < 0.1) { b.rest = 2 + Math.random() * 3.5; b.aimT += b.rest; }
      }
      let flap;
      if (b.rest > 0) {
        // settled on a grass-head, slowly opening and closing its wings
        b.rest -= dt;
        b.y += (0.05 - b.y) * Math.min(1, dt * 4);
        flap = 0.95 + Math.sin(b.t * 2.4) * 0.5;
      } else {
        let d = Math.atan2(b.ax - b.x, b.az - b.z) + Math.sin(b.t * 6.3 + b.p) * 1.0 - b.dir;
        d -= Math.round(d / 6.2832) * 6.2832;
        b.dir += d * Math.min(1, dt * 4.5);
        const sp = 0.5 + Math.sin(b.t * 3.1 + b.p) * 0.22;
        b.x += Math.sin(b.dir) * sp * dt; b.z += Math.cos(b.dir) * sp * dt;
        b.y += (b.ah + Math.sin(b.t * 8.2 + b.p) * 0.06 - b.y) * Math.min(1, dt * 3);
        flap = 0.3 + Math.sin(b.t * 27 + b.p) * 0.95;
      }
      _p.set(b.x, w.heightAt(b.x, b.z) + b.y, b.z);
      _q.setFromAxisAngle(_upY, b.dir);
      _q0b.setFromAxisAngle(_zAxis, flap);
      _m.compose(_p, _q2.copy(_q).multiply(_q0b), _s.set(b.s, b.s, b.s));
      im.setMatrixAt(i * 2, _m);
      _q0b.setFromAxisAngle(_zAxis, -flap);
      _m.compose(_p, _q2.copy(_q).multiply(_q0b), _s.set(-b.s, b.s, b.s));
      im.setMatrixAt(i * 2 + 1, _m);
    }
    im.count = L.length * 2;
    im.instanceMatrix.needsUpdate = true;
  }

  updateBirds(dt) {
    if (!this.birds || this.q?.life === false) return;
    const flap = (b, amp, base, f) => {
      const p = Math.sin(b.t * f), q = Math.sin(b.t * f - 0.9);
      for (const wg of b.wings) { wg.inner.rotation.z = wg.sx * (base + p * amp); wg.outer.rotation.z = wg.sx * (q * amp * 0.9 - 0.12); }
    };
    for (const b of this.birds) {
      b.t += dt;
      if (b.kind !== 'gull') continue;
      b.a += b.w * dt;
      const r = b.r * (1 + 0.18 * Math.sin(b.t * 0.13));
      b.g.position.set(b.cx + Math.cos(b.a) * r, b.h + Math.sin(b.t * 0.31) * 0.7, b.cz + Math.sin(b.a) * r);
      b.g.rotation.set(0, -b.a + (b.w > 0 ? 0 : Math.PI), 0);
      b.g.rotateZ((b.w > 0 ? 1 : -1) * 0.32); // banked into the turn
      // long glides, with a few lazy beats now and then
      const beat = Math.max(0, Math.sin(b.t * 0.45 + b.r)) ** 4;
      flap(b, 0.1 + beat * 0.45, 0.16, 5.2);
    }
    const f = this.flock;
    f.t -= dt;
    if (!f.on && f.t <= 0) {
      // pick a line across the map, edge to edge
      const a = Math.random() * 6.283, R = N * 0.62;
      f.x = N / 2 - Math.sin(a) * R + (Math.random() - 0.5) * 14; f.z = N / 2 - Math.cos(a) * R + (Math.random() - 0.5) * 14;
      f.dir = a + (Math.random() - 0.5) * 0.5; f.left = (2 * R) / 4.6; f.h = 3.6 + Math.random() * 2; f.on = true; f.age = 0;
      for (const b of f.birds) b.g.visible = true;
    }
    if (f.on) {
      f.age += dt;
      const weave = Math.sin(f.age * 0.5) * 0.35, d = f.dir + weave;
      f.x += Math.sin(d) * 4.6 * dt; f.z += Math.cos(d) * 4.6 * dt;
      const c = Math.cos(d), s = Math.sin(d);
      for (const b of f.birds) {
        const bob = Math.sin(b.t * 2.1) * 0.12;
        b.g.position.set(f.x + b.ox * c + b.oz * s, f.h + b.oy + bob + Math.sin(f.age * 0.7 + b.ox) * 0.3, f.z - b.ox * s + b.oz * c);
        b.g.rotation.set(-Math.cos(b.t * 2.1) * 0.08, d, 0);
        b.g.rotateZ(-Math.cos(f.age * 0.5) * 0.25);
        // flap-bounding: a burst of quick beats, then a short tuck
        const burst = Math.sin(b.t * 2.1) > -0.35 ? 1 : 0.12;
        flap(b, 0.75 * burst, 0.1, 17);
      }
      if (f.age > f.left) { f.on = false; f.t = 14 + Math.random() * 22; for (const b of f.birds) b.g.visible = false; }
    }
  }

  // Roads being laid: the delivered stone waits on the plot, then cobbles go
  // down one by one as the builder works across it.
  syncRoadSites() {
    const w = this.world;
    if (!this.cobParts) {
      const g = new Geo(23), tints = ['#f4efe2', '#e6e0d0', '#fbf7ec', '#d8d2c2', '#ece2cc'];
      const n = 7;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const ii = j % 2 ? n - 1 - i : i; // boustrophedon, the way a paviour works
          const x = -0.43 + (ii + 0.5) * 0.123 + (g.rng() - 0.5) * 0.025 + (j % 2 ? 0.025 : -0.025), z = -0.43 + (j + 0.5) * 0.123 + (g.rng() - 0.5) * 0.025;
          g.mat('rock', tints[(g.rng() * tints.length) | 0]).sphere(x, 0.002, z, 0.058 + g.rng() * 0.012, { sy: 0.3, seg: 8, rings: 4 });
        }
      this.cobParts = g.build();
      this.cobStones = n * n;
    }
    for (const r of w.roadSites.values()) {
      let v = this.rsites.get(r.i);
      if (!v) {
        if (!r.delivered) continue;
        v = { r, group: new THREE.Group(), shown: -1 };
        const y = w.heightAt(r.x + 0.5, r.z + 0.5);
        v.group.position.set(r.x + 0.5, y + 0.012, r.z + 0.5);
        v.group.rotation.y = ((r.i * 7) % 4) * (Math.PI / 2);
        v.cobs = this.cobParts.map((p) => {
          const m = new THREE.Mesh(this.viewGeometry(p.geometry), this.mats[p.key]);
          m.receiveShadow = true;
          m.userData.sharedGeo = true;
          m.userData.per = p.geometry.attributes.position.count / this.cobStones;
          v.group.add(m);
          return m;
        });
        v.block = new THREE.Group();
        const o = goodsObject('stone', this.mats);
        o.traverse((m) => { m.userData.sharedGeo = true; });
        v.block.add(o);
        v.block.scale.setScalar(this.unitScale);
        v.block.position.set(0.18, 0.045 * this.unitScale, -0.14);
        v.block.rotation.y = 0.5;
        v.group.add(v.block);
        this.dyn.add(v.group);
        this.rsites.set(r.i, v);
      }
      const k = Math.min(this.cobStones, Math.floor(r.progress * (this.cobStones + 1)));
      if (k !== v.shown) {
        v.shown = k;
        for (const m of v.cobs) { m.geometry.setDrawRange(0, Math.round(k * m.userData.per)); m.visible = k > 0; }
      }
      v.block.scale.setScalar(this.unitScale * Math.max(0.001, 1 - sm((r.progress - 0.15) / 0.7)));
    }
    for (const [i, v] of this.rsites) if (!w.roadSites.has(i)) { this.dyn.remove(v.group); this.rsites.delete(i); }
  }

  updateEffects(dt) {
    for (const b of this.world.buildings) {
      const v = this.bviews.get(b.id);
      if (!v) continue;
      if (v.pop !== undefined && v.pop < 1) {
        v.pop = Math.min(1, v.pop + dt * 2.5);
        const k = 1 + Math.sin(v.pop * Math.PI) * 0.04;
        v.mesh.scale.set(k, 1 / k, k);
        v.mesh.updateMatrix();
      }
      if (v.spins) for (const sp of v.spins) {
        // sails idle round in the breeze and pick up when the mill is grinding
        // (the guns of a battery come round to where they are to fire)
        if (sp.aim) { const to = (b.aim ?? 0) - sp.o.rotation.y, d = Math.atan2(Math.sin(to), Math.cos(to)); sp.o.rotation.y += Math.max(-dt * 1.5, Math.min(dt * 1.5, d)); continue; }
        sp.rate += ((b.active ? 1 : 0.3) - sp.rate) * Math.min(1, dt * 0.8);
        sp.o.rotation[sp.axis] += sp.speed * sp.rate * dt;
      }
      this.burn(b, v, dt);
      if (!v.model.smoke || b.state !== 'done' || !b.active) continue;
      v.smokeT -= dt;
      if (v.smokeT <= 0) {
        v.smokeT = 0.3;
        const s = v.model.smoke;
        this.puff(b.cx + s[0], v.baseY + s[1], b.cz + s[2]);
      }
    }
    // the camp fire: flames that never hold still, and a thread of smoke
    for (const v of this.pviews || []) {
      v.o.scale.setScalar(this.unitScale / 3.5);
      if (!v.flames) continue;
      this.flicker(v.flames, this.world.time * 9 + v.p.id);
      if ((v.smokeT -= dt) <= 0) {
        v.smokeT = 0.45;
        this.puff(v.o.position.x, v.o.position.y + 0.55 * this.unitScale / 1.8, v.o.position.z);
      }
    }
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const s = this.smoke[i];
      s.life += dt;
      const k = s.life / s.max;
      if (k >= 1) { this.dyn.remove(s.m); this.puffMats.push(s.m.material); this.smoke.splice(i, 1); continue; }
      const go = s.out ? 2.4 * (1 - k) ** 2 : 1;
      s.m.position.x += s.vx * dt * (s.out ? go : 0.4 + k);
      s.m.position.z += s.vz * dt * go;
      s.m.position.y += (s.vy - k * s.vy * 0.48) * dt;
      s.m.scale.setScalar(s.s0 + k * s.grow);
      s.m.material.opacity = s.op * Math.min(1, k * (s.thick ? 14 : 8)) * (1 - k) ** (s.thick ? 0.75 : 1.4);
    }
    this.updateWrecks(dt);
    this.updateTrees(dt);
    this.updateBits(dt);
  }
  // (birds fly in real time, see update)

  // Tongues of flame on something that is alight (a camp fire, a house the enemy has set light to): three, one inside
  // another, and `side` more that lean out from the foot of them.
  flames(parent, side = 0) {
    this.flameGeo ||= new THREE.LatheGeometry([[0, 0], [0.13, 0.03], [0.175, 0.13], [0.16, 0.27], [0.11, 0.48], [0.058, 0.72], [0.02, 0.91], [0, 1]].map(([r, y]) => new THREE.Vector2(r, y)), 8);
    this.flameMats ||= ['#ff6a1c', '#ffa62e', '#ffe27a'].map((c, i) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9 - i * 0.06, depthWrite: false, toneMapped: false }));
    const list = this.flameMats.map((m, i) => {
      const f = new THREE.Mesh(this.flameGeo, m);
      f.position.set(i === 1 ? 0.07 : i === 2 ? -0.04 : 0, 0.1, i === 1 ? -0.05 : i === 2 ? 0.06 : 0);
      f.renderOrder = 4 + i;
      return f;
    });
    for (let k = 0; k < side; k++) {
      const f = new THREE.Mesh(this.flameGeo, this.flameMats[k % 2]), a = k * 2.5 + 0.7;
      f.userData.side = [Math.sin(a) * 0.24, Math.cos(a) * 0.24];
      f.renderOrder = 4;
      list.push(f);
    }
    for (const f of list) { f.userData.sharedGeo = true; f.userData.flame = true; f.raycast = () => {}; parent.add(f); }
    return list;
  }
  flicker(flames, t, size = 1) {
    flames.forEach((f, i) => {
      const sd = f.userData.side;
      const h = (sd ? 0.62 : [1.05, 0.8, 0.52][i]) * (1 + 0.16 * Math.sin(t * (1 + i * 0.37) + i * 2) + 0.08 * Math.sin(t * 2.3 + i));
      const r = (sd ? 0.95 : [1.5, 1.1, 0.7][i]) * (1 + 0.1 * Math.sin(t * 1.7 + i * 1.3));
      f.scale.set(r * size, h * size, r * size);
      if (sd) {
        f.position.set(sd[0] * size, 0.04 * size, sd[1] * size);
        f.rotation.set(sd[1] * 1.4 + Math.sin(t * 0.8 + i) * 0.12, 0, -sd[0] * 1.4 + Math.cos(t * 0.6 + i * 2) * 0.12);
      } else f.rotation.set(Math.sin(t * 0.8 + i) * 0.1, t * 0.3 * (i % 2 ? -1 : 1), Math.cos(t * 0.6 + i * 2) * 0.1);
    });
  }

  // Where on a building fire can take hold (FIRE_SEATS), found once for each model by looking for its real roof
  // and its real south wall: a flame set by guesswork stands in the air beside a narrow tower, or inside a broad one.
  fireSeats(v, b) {
    const M = v.model;
    if (M.fireSeats) return M.fireSeats;
    const o = v.mesh, H = M.height || 2, ray = (this.fireRay ||= new THREE.Raycaster());
    o.updateMatrixWorld(true);
    const hit = (from, dir, far) => { ray.set(from, dir); ray.far = far; return ray.intersectObject(o, true)[0]; };
    return (M.fireSeats = FIRE_SEATS.map(([kind, p, q]) => {
      if (kind === 'top') {
        for (const k of [1, 0.6, 0.25, 0]) {
          const h = hit(_v.set(o.position.x + p * b.w * k, o.position.y + H + 2, o.position.z + q * b.h * k), DOWN, H + 3);
          if (h && h.point.y - o.position.y > H * 0.3) { o.worldToLocal(_p.copy(h.point)); return { x: _p.x, y: _p.y - 0.07, z: _p.z, k: 1 }; }
        }
        return { x: 0, y: H * 0.7, z: 0, k: 1 };
      }
      const h = hit(_v.set(o.position.x + p * b.w, o.position.y + H * q, o.position.z + b.h * 0.5 + 3), NORTH, b.h + 4);
      if (!h) return { x: p * b.w * 0.5, y: H * 0.6, z: 0, k: 0.8 };
      o.worldToLocal(_p.copy(h.point));
      return { x: _p.x, y: _p.y, z: _p.z - 0.04, k: 0.72, lean: true };
    }));
  }

  // A building that has been broken into burns, and the more it has lost the more of it is alight and the higher the
  // flames stand: a lick of fire on the roof at the first blows, the whole of it ablaze by the time it is ready to
  // fall. While they are at it it burns at its fiercest; left alone it sinks to a low fire in what is badly broken,
  // and goes out as it is mended.
  burn(b, v, dt) {
    const w = this.world, max = w.maxHp(b), hurt = b.hp === undefined ? 0 : Math.min(1, Math.max(0, 1 - b.hp / max));
    const lit = hurt < 0.04 ? 0 : w.time - (b.hitT || 0) < 14 ? 0.24 + 0.76 * hurt : hurt > 0.25 ? 0.12 + 0.25 * hurt : 0;
    v.fire = (v.fire || 0) + (lit - (v.fire || 0)) * Math.min(1, dt * (lit > (v.fire || 0) ? 1.6 : 0.7));
    if (v.fire < 0.02) { if (v.fires) for (const g of v.fires) g.visible = false; return; }
    if (!v.done) return;
    if (!v.fires || v.firesOn !== v.mesh) {
      const seats = this.fireSeats(v, b);
      this.glowMat ||= new THREE.SpriteMaterial({ map: this.mats.puff.map, color: '#ff7a1e', transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
      v.firesOn = v.mesh;
      v.fires = seats.slice(0, b.w * b.h <= 1 ? 4 : b.w * b.h <= 4 ? 5 : 7).map((s) => {
        const g = new THREE.Group();
        g.position.set(s.x, s.y, s.z);
        if (s.lean) g.rotation.x = 0.5; // (out of the wall, and up it)
        g.userData.flames = this.flames(g, 2);
        const glow = (g.userData.glow = new THREE.Sprite(this.glowMat));
        glow.renderOrder = 3; glow.raycast = () => {}; glow.userData.flame = true;
        g.add(glow);
        g.userData.k = s.k;
        v.mesh.add(g);
        return g;
      });
    }
    const S = 0.62 + 0.3 * Math.sqrt(b.w * b.h), n = v.fires.length, t = w.time * 9 + b.id;
    let alight = 0;
    v.fires.forEach((g, i) => {
      const size = S * g.userData.k * sm((v.fire - (0.08 + (0.74 * i) / n)) / 0.2) * (0.42 + 0.95 * v.fire) * (1 - 0.06 * (i % 3));
      g.userData.size = size;
      g.visible = size > 0.04;
      if (!g.visible) return;
      alight++;
      this.flicker(g.userData.flames, t + i * 3, size);
      const gl = g.userData.glow;
      gl.position.y = size * 0.45;
      gl.scale.setScalar(size * (2.5 + 0.35 * Math.sin(t * 1.3 + i * 2) + 0.2 * Math.sin(t * 3.1 + i)));
    });
    if (!alight || (v.fireT = (v.fireT || 0) - dt) > 0) return;
    v.fireT = 0.2 - 0.12 * v.fire;
    // smoke off one of the fires, blacker and more of it the worse things are, and sparks going up with it
    const g = v.fires[(Math.random() * alight) | 0], sz = g.userData.size;
    _v.copy(g.position).applyEuler(v.mesh.rotation).add(v.mesh.position);
    this.plume(_v.x + (Math.random() - 0.5) * 0.2, _v.y + sz * 0.8, _v.z + (Math.random() - 0.5) * 0.2, (0.34 + 0.42 * v.fire) * S, _c.set('#6a625a').lerp(SOOT, Math.min(1, v.fire * 1.1)), 0.7 + 0.25 * v.fire);
    if (v.fire > 0.3 && Math.random() < 0.7) this.spray(_v.x, _v.y + sz * 0.5, _v.z, 1 + ((v.fire * 3) | 0), SPARKS, { speed: 0.5, up: 1.3 + sz, size: 0.02, life: 1.2, grav: -0.4, glow: 2.4, spread: sz * 3 });
    if (Math.random() < 0.2 + 0.25 * v.fire) this.sound('furnace', b.cx, b.cz, { gain: 0.5 + 0.9 * v.fire });
  }

  // ------------------------------------------------------------ helpers ----

  // `plots`: the tiles a farm set down here would sow, shown in gold
  setGhost(type, x, z, bw, bh, ok, plots) {
    let g = this.ghosts.get(type);
    if (!g) {
      g = new THREE.Group();
      for (const p of this.model(type).parts) {
        const m = new THREE.Mesh(p.geometry, this.ghostMat);
        m.userData.sharedGeo = true;
        g.add(m);
      }
      this.ghosts.set(type, g);
      this.dyn.add(g);
    }
    if (this.ghost && this.ghost !== g) this.ghost.visible = false;
    this.ghost = g;
    const cx = x + bw / 2, cz = z + bh / 2;
    g.position.set(cx, this.world.heightAt(cx, cz) + 0.03, cz);
    g.visible = true;
    this.ghostMat.color.set(ok ? 0x9dffa6 : 0xff6a5c);
    let k = 0;
    for (let dz = 0; dz < bh; dz++)
      for (let dx = 0; dx < bw; dx++) this.placeHi(k++, x + dx, z + dz, ok ? this.hiMat : this.hiMatBad);
    this.placeHi(k++, x + (bw >> 1), z + bh, ok ? this.hiMatDoor : this.hiMatBad);
    if (plots) for (const [px, pz] of plots) this.placeHi(k++, px, pz, this.hiMatField);
    for (; k < this.his.length; k++) this.his[k].visible = false;
  }

  placeHi(k, x, z, mat) {
    const h = this.his[k];
    if (!h) return;
    h.material = mat;
    h.position.set(x + 0.5, Math.max(0, this.world.heightAt(x + 0.5, z + 0.5)) + 0.05, z + 0.5);
    h.visible = true;
  }

  setHoverTile(x, z, ok) {
    if (this.ghost) this.ghost.visible = false;
    this.placeHi(0, x, z, ok ? this.hiMat : this.hiMatBad);
    for (let k = 1; k < this.his.length; k++) this.his[k].visible = false;
  }

  // A run of wall being laid out: every tile it would take, lit for whether a wall can go there.
  setPlan(tiles) {
    if (this.ghost) this.ghost.visible = false;
    let k = 0;
    for (const t of tiles) this.placeHi(k++, t.x, t.z, t.ok ? this.hiMat : t.has ? this.hiMatDoor : this.hiMatBad); // (pale where the wall already runs)
    for (; k < this.his.length; k++) this.his[k].visible = false;
  }

  clearGhost() {
    if (this.ghost) this.ghost.visible = false;
    for (const h of this.his) h.visible = false;
  }

  setSelection(b) {
    this.sel.visible = !!b;
    if (!b) { this.selFor = null; return; }
    if (this.selFor !== b) this.selMat.uniforms.uIn.value = 0; // a newly chosen one: the ring closes in round it
    this.selFor = b;
    // the ring is draped over the ground, so it follows any slope beside the footings
    const SG = this.selGrid, R = 1.5, pos = this.sel.geometry.attributes.position, at = this.sel.geometry.attributes.aAt;
    const hw = b.w / 2 + 0.14, hh = b.h / 2 + 0.14, base = this.world.heightAt(b.cx, b.cz);
    this.selMat.uniforms.uHalf.value.set(hw, hh);
    for (let z = 0, k = 0; z <= SG; z++)
      for (let x = 0; x <= SG; x++, k++) {
        const dx = (x / SG * 2 - 1) * (hw + R), dz = (z / SG * 2 - 1) * (hh + R);
        pos.setXYZ(k, b.cx + dx, Math.max(base, this.world.heightAt(b.cx + dx, b.cz + dz), 0.02) + 0.05, b.cz + dz);
        at.setXY(k, dx, dz);
      }
    pos.needsUpdate = at.needsUpdate = true;
  }

  // --------------------------------------------------------------- tick ----

  update(dt, cam, realDt = dt) {
    const w = this.world;
    this.camAt = cam;
    this.running = dt > 0; // (paused, nothing moves: whatever is pulled down then is simply gone, there being no time for it to fall in)
    this.shake = this.shake > 0.004 ? this.shake * Math.exp(-realDt * 6.5) : 0;
    this.sight.now = performance.now() / 1000; // (by the clock on the wall: a model fades into the next as fast whatever the game's pace)
    {
      const cp = Math.cos(cam.pitch);
      (this.eye ||= new THREE.Vector3()).set(cam.tx + Math.sin(cam.yaw) * cp * cam.dist, Math.sin(cam.pitch) * cam.dist, cam.tz + Math.cos(cam.yaw) * cp * cam.dist);
    }
    // what the camera sees this frame, and how far shadows reach into it (`camera` is set by the game; without one, everything is drawn)
    // and how far off a thing one unit across is `small` pixels in the picture (quality.js): past that, in proportion,
    // the small pieces of buildings, trees and bushes are left out
    this.warmFades();
    if (this.camera) this.sight.look(this.camera, this.lighting.sun.castShadow ? this.lighting.dir : null,
      (this.renderer.domElement.height * this.camera.projectionMatrix.elements[5]) / (2 * (this.q?.small ?? 3)));

    this.updateShroud(realDt);

    if (w.terrainDirty) {
      w.terrainDirty = false;
      this.updateTerrain();
      this.paintBase();
      w.groundDirty = true;
      for (const t of w.trees.values()) if (t._slot !== undefined) this.setTreeMatrix(t, 0);
      for (const d of this.decor) this.setDecor(d, d.hidden);
    }
    if (w.groundDirty) {
      w.groundDirty = false;
      this.paintGround();
    }

    for (const e of w.events) {
      if (e.type === 'sfx' && e.name === 'launch') this.fleet?.slipped(e.x, e.z);
      else if (e.type === 'sfx') this.sound(e.name, e.x, e.z, e.o);
      else if (e.type === 'built') {
        this.sound('fanfare', e.b.cx, e.b.cz);
        for (let i = 0; i < 3; i++) this.sound('voice', e.b.cx + i - 1, e.b.cz + 1.5, { mood: 'cheer', delay: 0.5 + i * 0.13 });
      } else if (e.type === 'razed') this.razeBuilding(e.b, e.sacked, e.swap);
      else if (e.type === 'lost') this.sound('crash', e.x, e.z);
      else if (e.type === 'treeAdd') this.addTree(e.tree);
      else if (e.type === 'treeFall') this.startFall(e.tree);
      else if (e.type === 'rock') {
        const m = this.rviews.get(e.rock.id);
        if (m) {
          if (e.rock.amount <= 0) { this.dyn.remove(m); this.rviews.delete(e.rock.id); }
          else { m.scale.setScalar(0.75 + 0.75 * (e.rock.amount / e.rock.max)); m.updateMatrix(); }
        }
      }
    }
    w.events.length = 0;

    this.treeT -= dt;
    if (this.treeT <= 0) {
      this.treeT = 1;
      for (const t of w.trees.values()) if (t._slot !== undefined && Math.abs(t.growth - t._shown) > 0.015) this.setTreeMatrix(t, 0);
    }

    this.syncBuildings();
    this.walls.update(this.eye);
    this.lodBuildings();
    if (!this.fleet && (w.buildings.some((b) => b.pier) || w.units.some((u) => isShip(u.kind)))) this.fleet = new FleetView(this);
    this.fleet?.sync(w, dt);
    this.syncUnits(dt);
    if (!this.dragons && w.battle && (w.buildings.some((b) => b.def.nest) || w.battle.live.some((u) => u.flyY != null))) this.dragons = new DragonView(this);
    this.dragons?.sync(w, dt);
    if (w.battle) this.syncBattle(dt, cam);
    if (w.scenario !== 'battle') this.greetings(dt);
    this.syncFields();
    this.syncRoadSites();
    this.updateEffects(dt);

    // wind, drifting clouds, rippling water
    this.mats.uniforms.uTime.value += realDt;
    this.lighting.tick(realDt);
    this.updateBirds(dt > 0 ? realDt : 0);
    this.updateButterflies(dt > 0 ? realDt : 0, cam);
    this.updateNight(realDt, cam);
    // the water plane itself stays dead level at y = 0 (the shore shaders rely on that);
    // the waves' rise and fall up the beach is drawn from this clock
    this.seaTime.value += realDt;
    if (this.sel.visible) { const u = this.selMat.uniforms.uIn; u.value = Math.min(1, u.value + realDt * 5); }
    const n = this.waterMat.normalMap;
    n.offset.x += realDt * 0.006;
    n.offset.y += realDt * 0.0035;

    // the sun's shadow frustum follows the camera
    this.lighting.follow(cam.tx, 0, cam.tz, Math.max(16, Math.min(60, cam.dist * 0.85)));
    this.cullScenery();
  }
}
