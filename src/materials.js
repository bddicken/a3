// The material library: one physically based material per surface type.
// Models reference these by key, so re-texturing a surface changes it everywhere.

import * as THREE from 'three';
import { sharedTextures, foliageTextures } from './textures.js';
import { getScans } from './scans.js';
import { SHROUD } from './lighting.js';

const Std = THREE.MeshStandardMaterial;

const WIND = {
  // slow whole-tree sway plus a little leaf flutter
  tree: `
    #ifdef USE_INSTANCING
      vec3 wp = instanceMatrix[3].xyz;
    #else
      vec3 wp = modelMatrix[3].xyz;
    #endif
    float wph = wp.x * 0.37 + wp.z * 0.51;
    float hgt = max(position.y, 0.0);
    float bend = hgt * hgt * 0.004 * uWind;
    transformed.x += (sin(uTime * 1.3 + wph) + sin(uTime * 2.9 + wph * 1.7) * 0.4) * bend;
    transformed.z += cos(uTime * 1.1 + wph * 1.3) * bend * 0.7;
    #ifdef FLUTTER
      transformed += normal * sin(uTime * 4.6 + position.x * 9.0 + position.z * 7.0 + wph) * 0.007 * uWind;
    #endif
  `,
  grass: `
    #ifdef USE_INSTANCING
      vec3 wp = instanceMatrix[3].xyz;
    #else
      vec3 wp = modelMatrix[3].xyz;
    #endif
    float wph = wp.x * 1.1 + wp.z * 0.9;
    float top = 1.0 - uv.y;
    transformed.x += (sin(uTime * 1.9 + wph) + sin(uTime * 3.7 + wph * 2.1) * 0.5) * 0.03 * top * uWind;
    transformed.z += cos(uTime * 1.5 + wph * 1.4) * 0.02 * top * uWind;
  `,
};

// A flag streams from its staff: a wave runs down the cloth, widest at the fly end.
WIND.flag = `
  #ifdef USE_INSTANCING
    vec3 wp = instanceMatrix[3].xyz;
  #else
    vec3 wp = modelMatrix[3].xyz;
  #endif
  float fph = wp.x * 0.9 + wp.z * 0.7;
  float gust = 0.75 + 0.25 * sin(uTime * 0.7 + fph * 0.3);
  float fw = sin(uTime * 5.4 - aWave.w * 17.0 + fph) + 0.45 * sin(uTime * 8.7 - aWave.w * 31.0 + fph * 1.7);
  transformed += aWave.xyz * fw * gust * uWind;
  transformed.y += length(aWave.xyz) * 0.4 * sin(uTime * 3.3 - aWave.w * 9.0 + fph) * uWind;
`;

function patch(mat, U, { noFlip = false, wind = null, flutter = false } = {}) {
  mat.onBeforeCompile = (sh) => {
    SHROUD.hook(sh);
    sh.uniforms.uTime = U.uTime;
    sh.uniforms.uWind = U.uWind;
    if (noFlip)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
        THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    if (wind)
      sh.vertexShader = `uniform float uTime;\nuniform float uWind;\n${wind === 'flag' ? 'attribute vec4 aWave;\n' : ''}${flutter ? '#define FLUTTER\n' : ''}` +
        sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND[wind]}`);
  };
  mat.customProgramCacheKey = () => `hv|${noFlip}|${wind}|${flutter}`;
  return mat;
}

export function makeMaterials(pal) {
  // photoscanned surfaces take the place of the generated ones where available
  const T = { ...sharedTextures(), ...(getScans()?.surfaces || {}) };
  const F = foliageTextures(pal);
  const U = { uTime: { value: 0 }, uWind: { value: 1 } };
  const v2 = (s) => new THREE.Vector2(s, s);
  const std = (t, o = {}) => new Std({
    map: t.map, normalMap: t.normalMap, vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, ...o,
    // a scan brings its own roughness and crevice shading
    ...(t.scan ? { roughnessMap: t.arm, aoMap: t.arm, aoMapIntensity: 0.8, roughness: 1, normalScale: v2(t.nScale) } : {}),
  });
  const cutout = (map, o = {}, p = {}) => patch(new Std({
    map, alphaTest: 0.4, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, ...o,
  }), U, { noFlip: true, ...p });

  const mats = {
    plaster: std(T.plaster, { roughness: 0.96, normalScale: v2(0.9) }),
    masonry: std(T.masonry, { roughness: 0.95, normalScale: v2(1.3) }),
    rock: std(T.rock, { roughness: 0.93, normalScale: v2(1.4) }),
    bark: std(T.bark, { roughness: 1, normalScale: v2(1.4) }),
    wood: std(T.wood, { roughness: 0.86 }),
    planks: std(T.planks, { roughness: 0.9, normalScale: v2(1.2) }),
    roofTile: std(T.roofTile, { roughness: 0.86, normalScale: v2(1.5) }),
    thatch: std(T.thatch, { roughness: 1, normalScale: v2(1.4) }),
    shingle: std(T.shingle, { roughness: 0.92, normalScale: v2(1.4) }),
    fabric: std(T.fabric, { roughness: 1, normalScale: v2(0.35) }),
    flag: patch(std(T.fabric, { roughness: 1, normalScale: v2(0.35) }), U, { wind: 'flag' }),
    rope: std(T.fabric, { roughness: 1 }),
    // painted boards: the board relief without the wood colour, so paint stays clean and bright
    paint: new Std({ normalMap: T.planks.normalMap, normalScale: v2(0.9), vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide }),
    leather: new Std({ vertexColors: true, roughness: 0.62, metalness: 0 }),
    skin: new Std({ vertexColors: true, roughness: 0.6, metalness: 0 }),
    iron: new Std({ vertexColors: true, color: '#6c6a68', roughness: 0.62, metalness: 0.3, envMapIntensity: 0.5 }),
    glass: new Std({ vertexColors: true, color: '#0d1418', roughness: 0.06, metalness: 0.3, envMapIntensity: 1.8 }),
    // trees
    treeBark: patch(std(T.bark, { roughness: 1, normalScale: v2(1.4), side: THREE.FrontSide }), U, { wind: 'tree' }),
    pineBark: patch(std(T.pineBark || T.bark, { roughness: 1, normalScale: v2(1.4), side: THREE.FrontSide }), U, { wind: 'tree' }),
    leaves: cutout(F.leaves, { roughness: 0.9, envMapIntensity: 0.55 }, { wind: 'tree', flutter: true }),
    pine: cutout(F.pine, { roughness: 0.95, envMapIntensity: 0.5 }, { wind: 'tree', flutter: true }),
    grass: cutout(F.grass, { alphaTest: 0.32, roughness: 1 }, { wind: 'grass' }),
  };
  // crop stages: young green through to ripe gold
  mats.crops = [];
  for (let i = 0; i <= 5; i++) {
    const c = new THREE.Color(pal.wheatYoung).lerp(new THREE.Color(pal.wheatRipe), i / 5);
    mats.crops.push(cutout(T.wheat, { color: c, alphaTest: 0.3, roughness: 1 }, { wind: 'grass' }));
  }
  mats.wheat = mats.crops[5];
  mats.wheatYoung = mats.crops[0];
  mats.puff = new THREE.SpriteMaterial({ map: T.puff, color: '#d9d4cb', transparent: true, opacity: 0.5, depthWrite: false });
  // lantern panes and candle flames: dull horn by day, lit at night (see applyGlow)
  mats.glow = new Std({ color: '#c9a860', roughness: 0.4, metalness: 0, emissive: '#ffb24a', emissiveIntensity: 0, vertexColors: true });
  // window glass carries the light of the room behind it, more or less brightly pane by pane
  mats.glass.emissive = new THREE.Color('#ffb04e');
  mats.glass.emissiveIntensity = 0;
  mats.glass.onBeforeCompile = (sh) => {
    SHROUD.hook(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= smoothstep(0.3, 0.95, vColor.r);');
  };
  mats.uniforms = U;
  mats.foliageTex = F;
  // Nearly none of these is ever in the haze: it begins beyond the land (lighting.js, setClearDistance), and they are
  // on it. Leaving the haze out of their shaders saves working it out, to no effect, for every pixel of them.
  // (Trees are the exception: they stand on the hills beyond the map's edge as well.)
  const beyond = new Set([mats.treeBark, mats.pineBark, mats.leaves, mats.pine]);
  for (const m of Object.values(mats)) for (const x of Array.isArray(m) ? m : [m]) if (x && x.isMaterial && !beyond.has(x)) x.fog = false;
  return mats;
}

// Light the windows and lanterns for a look preset (off by day). `k` flickers.
export function applyGlow(mats, style, k = 1) {
  const g = style.windowGlow || 0;
  mats.glass.emissiveIntensity = g * k;
  mats.glow.emissiveIntensity = g * 2.2 * k;
  mats.glass.envMapIntensity = g ? 0.5 : 1.8;
  // chimney smoke takes the colour of the light it rises into
  mats.puff.color.set(style.smoke || '#d9d4cb');
}

export function disposeMaterials(mats) {
  if (!mats) return;
  for (const m of Object.values(mats)) {
    if (Array.isArray(m)) m.forEach((x) => x.dispose());
    else if (m && m.isMaterial) m.dispose();
  }
  for (const t of Object.values(mats.foliageTex)) t.dispose();
}

// The shoreline, shared by the water and by the ground under it so that a wave
// breaking in the shallows runs on up the sand without a seam. `uShore` (see
// View.updateShore) holds r = ground height, g = distance out from the
// waterline in tiles, b = how open the water is (1 sea, 0 lake or pond) and
// a = how steep the beach is. `uShoreNz` is tiling noise, four kinds at once.
// (It covers `uShoreN` tiles each way, beginning `uShoreO` tiles before the map does: on a level whose country
// runs on past the map's edge, the shore runs on with it.)
const SHORE_GLSL = `
  uniform sampler2D uShore, uShoreNz;
  uniform float uShoreN, uShoreO, uSeaT, uFoamAmt;
  uniform vec3 uFoam, uShallow, uShoal;
  // thin water over the bed: rgb = its colour, a = how much of the bed it hides
  vec4 shoalWater(float thick) { return vec4(mix(uShoal, uShallow, smoothstep(0.05, 0.4, thick)), pow(smoothstep(0.0, 0.5, thick), 1.15)); }
  vec4 shoreAt(vec2 xz) { return texture2D(uShore, ((xz + uShoreO) * 4.0 + 0.5) / (uShoreN * 4.0 + 1.0)); }
  // gx, gy are the screen derivatives of xz, so this is safe to call inside a branch
  vec4 shNoise(vec2 xz, float f, vec2 off, vec2 gx, vec2 gy) { return textureGrad(uShoreNz, xz * f + off, gx * f, gy * f); }
  float shH(float k) { return fract(sin(k * 127.1 + 3.7) * 43758.5453); }
  // Where the wave train is in its cycle: the whole part says which wave, the
  // fraction how far through it. It wanders along the coast so a wave arrives
  // at one end of a beach before the other.
  float seaPhase(vec2 xz, vec2 gx, vec2 gy) { return uSeaT * 0.19 + 1.25 * shNoise(xz, 0.0075, vec2(0.31, 0.17), gx, gy).r; }
  // The sheet of water each wave pushes up the sand: a quick run up, a slow
  // drain back. Returns x = the height it reaches right now, y = foam (a solid
  // rim on the way up, left behind as dissolving lace on the way back),
  // z = how wet the sand is (the band the last wave reached, slowly drying).
  vec3 swash(vec2 xz, vec4 sd, float ph, vec4 nz, float aaH, vec2 gx, vec2 gy) {
    float k = floor(ph), p = ph - k, h = sd.r, lace = nz.b;
    float odd = mod(k, 2.0);
    vec4 lob = shNoise(xz, 0.13, vec2(uSeaT * 0.004), gx, gy); // each wave reaches further here, less far there
    float reach = min(mix(0.022, 0.1, sd.b), sd.a * 0.85);
    float aNow = reach * (0.45 + 0.3 * shH(k) + 0.55 * mix(lob.r, lob.g, odd));
    float aWas = reach * (0.45 + 0.3 * shH(k - 1.0) + 0.55 * mix(lob.g, lob.r, odd));
    float x = p / 0.27, y = clamp((p - 0.27) / 0.73, 0.0, 1.0);
    float up = p < 0.27 ? 1.0 - (1.0 - x) * (1.0 - x) : 1.0 - y * y * (3.0 - 2.0 * y);
    float R = mix(-0.3 * reach, aNow, up);
    float wd = sd.a * 0.09 + 0.003; // about a tenth of a tile, whatever the slope
    float F = aNow - (aNow - R) * (p < 0.27 ? 1.0 : 0.62); // the foam lags behind the retreating water
    float fade = p < 0.27 ? smoothstep(0.0, 0.05, p) : (1.0 - y) * (1.0 - y);
    float aa = max(wd * 0.2, aaH * 1.2);
    float wr = wd * (0.35 + 1.1 * lob.b) * (1.0 + 2.0 * y); // a rim of uneven width, spreading as it is left behind
    float rim = (1.0 - smoothstep(F - aa, F + aa, h)) * smoothstep(F - wr, F - wr * 0.25, h);
    float thr = mix(0.74, 0.22, fade);
    float foam = rim * smoothstep(thr, thr + 0.3, lace + (lob.a - 0.5) * 0.5) * smoothstep(0.0, 0.3, fade);
    // bubbles and streaks riding on the sheet behind the rim
    foam = max(foam, 0.55 * fade * smoothstep(0.0, wd * 0.5, R - h) * (1.0 - smoothstep(wd * 2.0, wd * 6.0, F - h)) * smoothstep(0.6, 0.78, nz.a + (lace - 0.5) * 0.4));
    float ts = p < 0.27 ? p + 0.73 : p - 0.27;
    float dl = max(R, (p < 0.27 ? aWas : aNow) * (1.0 - 0.4 * ts));
    float wet = 1.0 - smoothstep(dl - wd * 0.3, dl + wd * 0.5, h + (lace - 0.5) * wd * 0.6);
    return vec3(R, foam * mix(0.5, 1.0, sd.b) * uFoamAmt, wet);
  }
`;

let shoreNz = null;
function shoreNoise() {
  if (shoreNz) return shoreNz;
  const S = 128, d = new Uint8Array(S * S * 4);
  let seed = 9173;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const f = new Float32Array(S * S);
  for (let ch = 0; ch < 4; ch++) {
    // r, g: broad and soft; b, a: finer, for lace and bubbles
    const octs = ch < 2 ? [[16, 0.65], [32, 0.35]] : [[16, 0.42], [32, 0.34], [64, 0.24]];
    f.fill(0);
    for (const [c, amp] of octs) {
      const lat = Float32Array.from({ length: c * c }, rnd);
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const u = (x / S) * c, v = (y / S) * c, x0 = u | 0, y0 = v | 0;
          let fx = u - x0, fy = v - y0;
          fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
          const x1 = (x0 + 1) % c, y1 = (y0 + 1) % c;
          const a = lat[y0 * c + x0], b = lat[y0 * c + x1], e = lat[y1 * c + x0], g = lat[y1 * c + x1];
          f[y * S + x] += amp * (a + (b - a) * fx + (e - a) * fy + (a - b - e + g) * fx * fy);
        }
    }
    for (let i = 0; i < f.length; i++) d[i * 4 + ch] = Math.max(0, Math.min(255, ((f[i] - 0.5) * 1.6 + 0.5) * 255));
  }
  shoreNz = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  shoreNz.wrapS = shoreNz.wrapT = THREE.RepeatWrapping;
  shoreNz.magFilter = THREE.LinearFilter;
  shoreNz.minFilter = THREE.LinearMipmapLinearFilter;
  shoreNz.generateMipmaps = true;
  shoreNz.needsUpdate = true;
  return shoreNz;
}

function shoreUniforms(pal, tex, n, time, origin = 0) {
  return {
    uShore: { value: tex }, uShoreNz: { value: shoreNoise() }, uShoreN: { value: n }, uShoreO: { value: origin }, uSeaT: time,
    uFoam: { value: new THREE.Color(pal.foam || '#ffffff') }, uFoamAmt: { value: pal.foamAmt ?? 1 },
    uShallow: { value: new THREE.Color(pal.shallow || '#58c8c0') },
    uShoal: { value: new THREE.Color(pal.shoal || '#a8e8d4') },
  };
}

// Terrain: a painted macro colour map, multiplied by tiling detail textures
// (grass / earth / cobbles) chosen per-pixel by a painted mask. `shore`
// ({ tex, time, pal, n, origin }) adds the wet sand and the run of the waves up the beach.
// `glow` ({ tex, amt }) is the light that windows, doorways and fires throw on the
// ground at night: a map of the whole land, warm where there is something lit nearby.
// The painted maps cover `tiles` tiles each way, beginning `origin` tiles before the map does (the country beyond
// the map's edge has maps of its own, wider than the map's and beginning outside it: see View.buildBeyond); `fog`
// puts the ground in the haze, which only that far country ever stands in.
export function makeTerrainMaterial(macro, mask, tiles, shore, glow, { origin = 0, fog = false } = {}) {
  const G = getScans()?.ground || sharedTextures().ground;
  const sc = G.scale || [0.83, 0.71, 2.6]; // repeats per tile: grass, earth, cobbles
  const mat = new Std({ map: macro, roughness: 0.97, metalness: 0 });
  const su = shore && {
    ...shoreUniforms(shore.pal, shore.tex, shore.n ?? tiles, shore.time, shore.origin ?? 0),
    uWetTint: { value: new THREE.Color(shore.pal.wetTint || '#cbbfae') },
  };
  if (su) mat.defines = { ...mat.defines, HV_SHORE: '' };
  if (glow) mat.defines = { ...mat.defines, HV_GLOW: '' };
  mat.onBeforeCompile = (sh) => {
    SHROUD.hook(sh);
    if (glow) Object.assign(sh.uniforms, { uGlowMap: { value: glow.tex }, uGlowAmt: glow.amt });
    Object.assign(sh.uniforms, su, {
      uMask: { value: mask }, uTiles: { value: tiles }, uOrigin: { value: origin }, uSc: { value: new THREE.Vector3(...sc) },
      uGrass: { value: G.grass }, uGrassN: { value: G.grassN },
      uDirt: { value: G.dirt }, uDirtN: { value: G.dirtN },
      uCobble: { value: G.cobble }, uCobbleN: { value: G.cobbleN },
    });
    if (su) sh.vertexShader = 'varying float vHvY;\nvarying float vHvUp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHvY = position.y;\nvHvUp = normal.y;');
    sh.fragmentShader = (su ? SHORE_GLSL + 'uniform vec3 uWetTint;\nvarying float vHvY;\nvarying float vHvUp;\n' : '') + `
      uniform sampler2D uMask, uGrass, uGrassN, uDirt, uDirtN, uCobble, uCobbleN;
      #ifdef HV_GLOW
        uniform sampler2D uGlowMap;
        uniform float uGlowAmt;
      #endif
      uniform float uTiles, uOrigin;
      uniform vec3 uSc;
      vec3 hvDetailN;
      float hvWet = 0.0;
      float hvH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float hvN(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hvH(i), hvH(i + vec2(1.0, 0.0)), f.x), mix(hvH(i + vec2(0.0, 1.0)), hvH(i + vec2(1.0, 1.0)), f.x), f.y);
      }
    ` + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 wuv = vMapUv * uTiles - uOrigin;
        // nothing people wear into the ground has a ruled edge: wander the painted map a little
        vec2 wob = vec2(hvN(wuv * 1.7) + 0.5 * hvN(wuv * 4.3 + 3.1), hvN(wuv * 1.7 + 17.3) + 0.5 * hvN(wuv * 4.3 + 9.2)) - 0.75;
        vec2 muv = vMapUv + wob * 0.13 / uTiles;
        vec4 macroC = texture2D(map, muv);
        vec4 msk = texture2D(uMask, muv);
        vec3 dG = texture2D(uGrass, wuv * uSc.x).rgb * 0.6 + texture2D(uGrass, wuv.yx * uSc.x * 0.23 + 0.37).rgb * 0.4;
        vec3 dD = texture2D(uDirt, wuv * uSc.y).rgb;
        vec3 dC = texture2D(uCobble, wuv * uSc.z).rgb;
        // the paving breaks up stone by stone at its edge, and the bare earth frays into the grass
        float stone = dot(dC, vec3(0.3333));
        msk.r = smoothstep(0.36, 0.64, msk.r + (stone - 0.4) * 2.6 * msk.r * (1.0 - msk.r));
        msk.g = smoothstep(0.22, 0.78, msk.g + (hvN(wuv * 5.3) + 0.5 * hvN(wuv * 13.0) - 0.75) * 1.9 * msk.g * (1.0 - msk.g));
        vec3 det = mix(dG, dD, msk.g);
        det = mix(det, dC, msk.r);
        diffuseColor.rgb *= macroC.rgb * det * 2.0;
        #ifdef HV_SHORE
        if (msk.b > 0.02) {
          // bare crag (the mask's blue): the beds of the rock in bands along its faces, bent and broken,
          // dark joints across them, and every steep face darker than the ledges and tops
          float bend = hvN(wuv * 0.8) * 1.7 + hvN(wuv * 2.9) * 0.55;
          float bed = vHvY * 4.4 + bend;
          float band = hvN(vec2(bed, 7.3)) * 0.65 + hvN(vec2(bed * 3.3, 2.1)) * 0.35;
          float joint = 1.0 - smoothstep(0.0, 0.06, abs(hvN(wuv * 2.1 + 11.0) + 0.3 * hvN(wuv * 6.3) - 0.65));
          float up = smoothstep(0.3, 0.92, vHvUp);
          float k = (0.74 + band * 0.5) * (1.0 - joint * 0.17) * mix(0.72, 1.14, up);
          diffuseColor.rgb *= mix(1.0, k, msk.b);
        }
        #endif
        vec3 nG = texture2D(uGrassN, wuv * uSc.x).xyz * 2.0 - 1.0;
        vec3 nD = texture2D(uDirtN, wuv * uSc.y).xyz * 2.0 - 1.0;
        vec3 nC = texture2D(uCobbleN, wuv * uSc.z).xyz * 2.0 - 1.0;
        hvDetailN = mix(nG * vec3(0.7, 0.7, 1.0), nD, msk.g);
        hvDetailN = mix(hvDetailN, nC * vec3(1.2, 1.2, 1.0), msk.r);
        #ifdef HV_SHORE
        {
          // the beach: sand darkened where the last wave reached, a glossy sheet of water
          // sliding up and back over it, and the foam on its edge
          vec4 sd = shoreAt(wuv);
          vec2 gx = dFdx(wuv), gy = dFdy(wuv);
          float aaH = fwidth(sd.r);
          if (sd.r < 0.3) {
            float wet = 1.0, foam = 0.0, sheet = 0.0, thick = -sd.r;
            if (sd.r > -0.2) {
              float ph = seaPhase(wuv, gx, gy);
              vec4 nz = shNoise(wuv, 0.7, vec2(uSeaT * 0.011, -uSeaT * 0.007), gx, gy);
              vec3 sw = swash(wuv, sd, ph, nz, aaH, gx, gy);
              wet = sw.z; foam = sw.y;
              thick = sw.x - sd.r;
              sheet = smoothstep(0.0, 0.015, thick);
            }
            diffuseColor.rgb *= mix(vec3(1.0), uWetTint, wet * smoothstep(-0.22, -0.04, sd.r)); // under water the sand shows pale through it
            // the water plane is flat and this ground is not quite the smooth shore the waves
            // follow: where it stands proud of the plane, wear the thin water here instead
            vec4 thin = shoalWater(thick);
            diffuseColor.rgb = mix(diffuseColor.rgb, thin.rgb, thin.a * 0.84 * step(0.0, vHvY));
            diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, foam);
            hvWet = max(wet * 0.5, sheet * 0.8) * (1.0 - foam) * smoothstep(-0.2, -0.06, sd.r);
            hvDetailN.xy *= 1.0 - 0.6 * hvWet;
          }
        }
        #endif
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        {
          vec3 tX = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
          vec3 tZ = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
          normal = normalize(normal + (tX * hvDetailN.x + tZ * hvDetailN.y) * 0.9);
        }
      `)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        #ifdef HV_GLOW
          // lamplight lying on the ground: the ground's own colour, lit warm
          totalEmissiveRadiance += diffuseColor.rgb * texture2D(uGlowMap, vMapUv).rgb * uGlowAmt;
        #endif
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.8, msk.r);
        roughnessFactor = mix(roughnessFactor, 0.3, hvWet);
      `);
  };
  mat.customProgramCacheKey = () => (su ? 'hv-terrain-7-shore' : 'hv-terrain-7') + (glow ? '-glow' : '');
  mat.fog = fog; // (the map itself is never in the haze: see makeMaterials)
  return mat;
}

// Water: reflective and rippled out in the open; near the shore it thins to a
// clear turquoise and carries lines of foam that roll in and break on the sand.
// `depthTex` is the shore texture (see View.updateShore), `n` the map size and
// `time` a clock shared with the ground; without them it is plain open water.
// (`n` tiles each way, beginning `origin` tiles before the map does: see SHORE_GLSL.)
export function makeWaterMaterial(pal, depthTex, n, time = { value: 0 }, origin = 0) {
  const T = sharedTextures();
  const nm = T.waterN.clone();
  nm.wrapS = nm.wrapT = THREE.RepeatWrapping;
  nm.repeat.set(140, 140);
  nm.needsUpdate = true;
  const mat = new Std({
    color: pal.water, normalMap: nm, normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.84, envMapIntensity: 1.4,
  });
  const u = (mat.userData.u = {
    uTime: time,
    uCaustic: { value: pal.caustics ?? 1 },
    uGlint: { value: 1 }, // glitter on the water (set per look by the view)
    ...(depthTex ? shoreUniforms(pal, depthTex, n, time, origin) : null),
  });
  if (depthTex) mat.defines = { ...mat.defines, HV_SHORE: '' };
  mat.onBeforeCompile = (sh) => {
    SHROUD.hook(sh);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        uniform float uCaustic, uGlint, uTime;
        float gFoam = 0.0;
        float hvGH(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        #ifdef HV_SHORE
        ${SHORE_GLSL}
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef HV_SHORE
        {
          vec2 xz = vWPos.xz, gx = dFdx(xz), gy = dFdy(xz);
          vec4 sd = shoreAt(xz);
          float h = sd.r, dist = sd.g, open = sd.b;
          float ph = seaPhase(xz, gx, gy);
          vec4 nz = shNoise(xz, 0.7, vec2(uSeaT * 0.011, -uSeaT * 0.007), gx, gy);
          float lace = nz.b;
          vec3 sw = swash(xz, sd, ph, nz, fwidth(h), gx, gy);
          // how much water stands over the bed here, rising and falling with each wave:
          // clear over the sand at the very edge, turquoise in the shallows, then the deep colour
          float thick = sw.x - h;
          vec4 thin = shoalWater(thick);
          float deep = smoothstep(0.08, 1.1, thick);
          // sunlight netted on the sand under clear water
          float c1 = shNoise(xz, 0.16, vec2(uSeaT * 0.013, uSeaT * 0.008), gx, gy).r;
          float c2 = shNoise(xz, 0.21, vec2(0.37 - uSeaT * 0.011, uSeaT * 0.012), gx, gy).g;
          float shim = 1.0 - smoothstep(0.0, 0.2, abs(c1 - c2));
          shim *= shim * smoothstep(0.03, 0.2, thick) * (1.0 - smoothstep(0.25, 0.8, thick)) * uCaustic;
          // sets of waves: lines of foam that drift in from offshore, sharp on the leading
          // edge and trailing lace behind, broken along their length, boldest as they break
          float L = 1.1; // tiles from one line to the next
          float wph = ph + max(dist, 0.0) / L + 0.5 + (lace - 0.5) * 0.07;
          float id = floor(wph), s = wph - id - 0.5;
          float far = mix(1.4, 3.3, open);
          float inMap = min(min(xz.x, xz.y) + uShoreO, uShoreN - uShoreO - max(xz.x, xz.y));
          float near = (1.0 - smoothstep(far * 0.2, far, dist)) * smoothstep(-0.04, 0.06, dist) * smoothstep(0.0, 1.5, inMap);
          float tail = mix(0.1, 0.32, near);
          float crest = s < 0.0 ? smoothstep(-0.04 - fwidth(wph), 0.0, s) : 1.0 - smoothstep(0.0, tail, s);
          float gap = shNoise(xz, 0.05, vec2(id * 0.37, id * 0.61), gx, gy).g;
          float tk = max(s, 0.0) / tail;
          crest *= smoothstep(0.32, 0.55, gap + near * 0.28) * smoothstep(tk * 0.9 - 0.15, tk * 0.9 + 0.2, lace) * near * mix(0.55, 1.0, open) * uFoamAmt;
          gFoam = clamp(max(crest, sw.y), 0.0, 1.0);
          diffuseColor.rgb = mix(thin.rgb, diffuseColor.rgb, deep);
          diffuseColor.rgb *= 1.0 + 0.1 * near * sin(6.2832 * (wph - 0.62)); // the swell under the foam
          diffuseColor.rgb += (uShallow * 0.6 + 0.2) * shim * 0.4;
          diffuseColor.a = diffuseColor.a * thin.a + shim * 0.1;
          diffuseColor.rgb = mix(diffuseColor.rgb, uFoam, gFoam);
          diffuseColor.a = max(diffuseColor.a, gFoam * 0.94);
        }
        #endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.85, gFoam);')
      .replace('#include <opaque_fragment>', `
        {
          // looking into the sun, its reflection is hundreds of times brighter than the water
          // around it and would burn a flat white hole in the picture: fold the excess down
          // so that the path of light keeps its colour and its shimmer
          float wl = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          if (wl > 0.8) outgoingLight *= (0.8 + (wl - 0.8) / (1.0 + (wl - 0.8) / 0.55)) / wl;
        }
        #if NUM_DIR_LIGHTS > 0
        {
          // glitter: brief pin-points of the sun (or moon) winking on the ripples, thickest
          // along its reflection. Where they would be too fine to draw they are left out,
          // rather than left to crawl.
          // (laid out across the line of sight, so each one is a short dash lying along a ripple)
          vec2 gr = normalize(vec2(viewMatrix[0].x, viewMatrix[2].x) + 1e-5);
          vec2 gp = vec2(dot(vWPos.xz, gr) * 3.2, dot(vWPos.xz, vec2(-gr.y, gr.x)) * 8.0), gw = fwidth(gp);
          float gFade = (1.0 - smoothstep(0.3, 0.8, max(gw.x, gw.y))) * uGlint * (1.0 - gFoam);
          if (gFade > 0.0) {
            vec2 gi = floor(gp);
            float h = hvGH(gi), h2 = hvGH(gi + 17.3);
            float lobe = pow(max(dot(reflect(-normalize(vViewPosition), normal), directionalLights[0].direction), 0.0), 3.0);
            float wink = pow(max(sin(uTime * (1.4 + h * 2.6) + h * 50.0), 0.0), 14.0);
            float spot = smoothstep(0.1 + 0.16 * h, 0.0, length(fract(gp) - 0.5 - (vec2(h2, fract(h2 * 7.13)) - 0.5) * 0.5));
            outgoingLight += directionalLights[0].color * (spot * wink * step(0.74 - 0.4 * lobe, h2) * (0.2 + lobe) * gFade);
          }
        }
        #endif
        #include <opaque_fragment>`);
  };
  return mat;
}
