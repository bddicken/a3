// Shared lighting rig: physical sky, sun with shadows, sky-based ambient
// (image-based lighting) and the post-processing chain. Used by both the game
// and the asset library so models look the same in each.

import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { N8AOPass } from 'n8ao';
import { lerp } from './noise.js';

const _c = new THREE.Color(), _c2 = new THREE.Color();

// ------------------------------------------------------------ atmosphere ----
// A few things every lit surface in the world shares, wired into three's own
// shader chunks once so that no material has to know about them:
//  - the shadows of drifting clouds, dimming the sun (and only the sun) as they pass;
//  - a rim of light on edges that turn away from the camera, tinted by the sun or
//    moon, which lifts figures and roof lines off the ground behind them;
//  - haze that warms toward the sun's side of the horizon instead of one flat colour.
// The values live in typed arrays, which three hands to every material by
// reference, so setting them here reaches every shader.
const ATMO = {
  sun: new Float32Array([0, 1, 0, 0]), // xyz: towards the sun (world); w: how deep a cloud's shadow is (0 = none)
  cloud: new Float32Array([0, 0, 0.045, 0.5]), // xy: drift; z: 1 / size; w: how much sky is clear
  rim: new Float32Array([0, 0, 0, 0.35]), // rgb: tint × strength; w: the share that shows even in shadow
  haze: new Float32Array([1, 1, 1, 0]), // rgb: the haze toward the sun; w: how far it takes over
  hazeDir: new Float32Array([0, 0, 1, 0]), // xz: the sun's compass bearing; w: how far from the eye the air stays clear
};
// How far from the eye the air stays perfectly clear, in world units (0 = haze from the lens on).
export function setClearDistance(d) { ATMO.hazeDir[3] = d; }
// Fog of war: a map of the land, white where it is known and black where it is not, that every surface in the
// world is multiplied by according to where it stands. So whatever is in the dark (ground, trees, tents, men,
// their banners, the smoke of their fire) is black on black, and nothing has to be hidden one thing at a time.
// `u` = [how strongly it is on (0 = no fog in this world), the map's width in tiles]. A material that must never
// be darkened (the moon) defines HV_NO_SHROUD.
export const SHROUD = { u: new Float32Array([0, 64, 0, 0]), map: { value: null } };
{
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  SHROUD.map.value = SHROUD.none = white;
  // (a texture cannot be shared through three's uniform tables as the arrays above are, since it copies those
  // for every material: so it is handed over as each material is compiled. A material with a hook of its own
  // calls this one from it.)
  SHROUD.hook = (sh) => { sh.uniforms.hvShroud = SHROUD.uniform; sh.uniforms.hvShroudMap = SHROUD.map; };
  SHROUD.uniform = { value: SHROUD.u };
  THREE.Material.prototype.onBeforeCompile = SHROUD.hook;
  const C = THREE.ShaderChunk;
  if (!C.fog_pars_fragment.includes('hvShroud')) {
    C.fog_pars_vertex += '\n#ifndef HV_NO_SHROUD\n\tvarying vec2 vHvShroud;\n#endif\n';
    C.fog_vertex += '\n#ifndef HV_NO_SHROUD\n\tvHvShroud = ( ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix ) ).xz;\n#endif\n';
    C.fog_pars_fragment += '\n#ifndef HV_NO_SHROUD\n\tuniform vec4 hvShroud;\n\tuniform sampler2D hvShroudMap;\n\tvarying vec2 vHvShroud;\n#endif\n';
    SHROUD.glsl = `
      #ifndef HV_NO_SHROUD
        if ( hvShroud.x > 0.0 ) {
          // (the map itself ends in the dark: nothing is known of what lies beyond it)
          vec2 hvEdge = min( vHvShroud, hvShroud.y - vHvShroud );
          float hvSeen = texture2D( hvShroudMap, vHvShroud / hvShroud.y ).r * smoothstep( 0.0, 3.0, min( hvEdge.x, hvEdge.y ) );
          gl_FragColor.rgb *= mix( 1.0, hvSeen * hvSeen, hvShroud.x );
        }
      #endif
    `;
  }
}
{
  const C = THREE.ShaderChunk;
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'physical', 'toon', 'points', 'sprite']) {
    const u = THREE.ShaderLib[k]?.uniforms;
    if (!u) continue;
    u.hvSun = { value: ATMO.sun }; u.hvCloud = { value: ATMO.cloud }; u.hvRim = { value: ATMO.rim };
    u.hvHaze = { value: ATMO.haze }; u.hvHazeDir = { value: ATMO.hazeDir };
  }
  const marker = 'getDirectionalLightInfo( directionalLight, directLight );';
  const direct = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const at = C.lights_fragment_begin.indexOf(marker), end = C.lights_fragment_begin.indexOf(direct, at);
  if (at >= 0 && end >= 0 && !C.lights_pars_begin.includes('hvSun')) {
    C.lights_pars_begin = `
      uniform vec4 hvSun, hvCloud, hvRim;
      // how much of the sun reaches a point on the land through the clouds drifting over it:
      // one layer of soft blobs — two bent wave trains laid across each other, which is as
      // cheap as a pattern gets (this runs for every lit pixel) and never repeats in view
      float hvCloudLight( vec3 wp ) {
        vec2 p = ( wp.xz - hvSun.xz * ( wp.y / max( hvSun.y, 0.25 ) ) ) * hvCloud.z + hvCloud.xy;
        vec2 w = sin( p.yx * vec2( 2.3, 1.9 ) + vec2( 1.3, 4.1 ) );
        vec2 c = sin( p * vec2( 3.1, 2.7 ) + 1.4 * w );
        float n = 0.5 + 0.25 * ( c.x + c.y ) + 0.06 * w.x * w.y;
        return 1.0 - hvSun.w * smoothstep( hvCloud.w - 0.2, hvCloud.w + 0.25, n );
      }
    ` + C.lights_pars_begin;
    C.lights_fragment_begin = C.lights_fragment_begin.slice(0, end) + `
      {
      vec3 hvOpenSun = directionalLight.color;
      if ( hvSun.w > 0.0 ) {
        float hvCl = hvCloudLight( cameraPosition + geometryPosition * mat3( viewMatrix ) );
        directLight.color *= hvCl; hvOpenSun *= hvCl;
      }
      ${direct}
        // the rim: strongest on edges seen side-on that face up and away from the eye, on the sun's side
        float hvF = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
        hvF *= hvF * hvF;
        vec3 hvRd = normalize( vec3( directLight.direction.x * 0.8, 0.55, -0.7 ) );
        float hvB = saturate( dot( geometryNormal, hvRd ) * 0.6 + 0.4 );
        float hvFlat = smoothstep( 0.8, 0.98, dot( geometryNormal, viewMatrix[ 1 ].xyz ) ); // level ground takes none
        vec3 hvRl = mix( directLight.color, hvOpenSun, hvRim.w );
        reflectedLight.directDiffuse += hvRl * hvRim.rgb * ( material.diffuseColor * 0.85 + 0.05 ) * ( hvF * hvB * ( 1.0 - hvFlat ) );
      }
    ` + C.lights_fragment_begin.slice(end + direct.length);
  }
  if (!C.fog_pars_fragment.includes('hvHaze')) {
    C.fog_pars_vertex += '\n#ifdef USE_FOG\n\tvarying vec3 vHvFogDir;\n#endif\n';
    C.fog_vertex += '\n#ifdef USE_FOG\n\tvHvFogDir = mvPosition.xyz * mat3( viewMatrix );\n#endif\n';
    C.fog_pars_fragment += '\n#ifdef USE_FOG\n\tuniform vec4 hvHaze, hvHazeDir;\n\tvarying vec3 vHvFogDir;\n#endif\n';
    C.fog_fragment = `
      #ifdef USE_FOG
        #ifdef FOG_EXP2
          // nothing hazes over within the clear distance (the whole of the land, however far out the
          // camera is); only the open sea beyond it fades into the sky
          float hvD = max( vFogDepth - hvHazeDir.w, 0.0 );
          float fogFactor = 1.0 - exp( - fogDensity * fogDensity * hvD * hvD );
        #else
          float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
        #endif
        // distance takes on the colour of the air: the sky's, and toward the sun a warmer, brighter one
        float hvS = max( dot( normalize( vHvFogDir.xz + 1e-5 ), hvHazeDir.xz ), 0.0 );
        gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, hvHaze.rgb, hvHaze.a * hvS * hvS ), fogFactor );
      #endif
    `;
  }
  if (SHROUD.glsl && !C.fog_fragment.includes('hvShroud')) C.fog_fragment += SHROUD.glsl; // (last: the dark covers the haze too)
}

export function setupRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.NeutralToneMapping;
  return renderer;
}

export class Lighting {
  // cloudShadows: let the shadows of clouds drift over the land (the game does; a model on a turntable is better without)
  constructor(scene, renderer, { shadowSize = 4096, cloudShadows = false } = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.dir = new THREE.Vector3(0, 1, 0);
    this.cloudShadows = cloudShadows;
    this.atmo = ATMO;

    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 2.5;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 320;
    // What is on layer 1 is drawn into the shadow map and nowhere else: a model's stand-in for casting its
    // shadow (see casterGeometry in geo.js), which the camera, on layer 0 alone, never sees.
    this.sun.shadow.camera.layers.enable(1);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x554433, 0.3);
    scene.add(this.sun, this.sun.target, this.hemi);

    this.sky = new Sky();
    this.sky.scale.setScalar(2400);
    // The physical sky is many times brighter than anything standing on the ground, and
    // shown as it is it burns out to white. Fold the sky we look at (not the one that
    // lights the world) down under a soft ceiling, so it keeps its blue and its clouds.
    const sm = this.sky.material;
    sm.uniforms.hvSkyGain = { value: 0.3 };
    sm.uniforms.hvSkyMax = { value: 1.5 };
    sm.uniforms.hvSkySat = { value: 1.15 };
    sm.fragmentShader = sm.fragmentShader
      .replace('uniform float showSunDisc;', 'uniform float showSunDisc;\nuniform float hvSkyGain, hvSkyMax, hvSkySat;')
      .replace('gl_FragColor = vec4( texColor, 1.0 );', `
        texColor *= hvSkyGain;
        float hvL = dot( texColor, vec3( 0.2126, 0.7152, 0.0722 ) );
        texColor = max( mix( vec3( hvL ), texColor, hvSkySat ), 0.0 ) * ( hvSkyMax / ( hvSkyMax + hvL ) );
        gl_FragColor = vec4( texColor, 1.0 );`);
    scene.add(this.sky);
    this.envScene = new THREE.Scene();
    this.envSky = new Sky();
    this.envSky.scale.setScalar(2400);
    this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null;

    // the night sky: a dome that pales toward the horizon and around the moon, stars
    // that twinkle, and a big friendly moon (shown by night presets)
    this.nightSky = new THREE.Mesh(new THREE.SphereGeometry(2300, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color('#081028') }, uHorizon: { value: new THREE.Color('#203a70') },
        uMoonCol: { value: new THREE.Color('#9cb8ff') }, uMoon: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform vec3 uZenith, uHorizon, uMoonCol, uMoon;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = mix(uZenith, uHorizon, exp(-max(d.y, 0.0) * 4.5));
          float m = max(dot(d, uMoon), 0.0);
          c += uMoonCol * (pow(m, 48.0) * 0.4 + pow(m, 7.0) * 0.1);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    this.nightSky.renderOrder = -10;
    this.nightSky.frustumCulled = false;
    const n = 1400, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), ph = new Float32Array(n);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const y = rnd() * 0.98 - 0.02, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y);
      pos.set([r * Math.cos(a) * 2000, y * 2000, r * Math.sin(a) * 2000], i * 3);
      const b = 0.3 + rnd() ** 3 * 1.3, w = rnd();
      col.set([b * (0.85 + w * 0.15), b * 0.92, b * (1 - w * 0.2)], i * 3);
      ph[i] = rnd();
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    sg.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
    this.stars = new THREE.Points(sg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uSize: { value: 2.6 * renderer.getPixelRatio() } },
      vertexShader: `
        attribute vec3 aCol; attribute float aPh;
        uniform float uTime, uSize;
        varying vec3 vC;
        void main() {
          // each star keeps its own slow, slightly irregular beat
          float tw = 0.74 + 0.26 * sin(uTime * (1.2 + fract(aPh * 7.3) * 2.6) + aPh * 40.0) * sin(uTime * 0.37 + aPh * 17.0);
          vC = aCol * tw;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uSize * (0.65 + 0.7 * fract(aPh * 3.7));
        }`,
      fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC, smoothstep(0.5, 0.12, d)); }',
    }));
    this.stars.frustumCulled = false;
    const mc = document.createElement('canvas');
    mc.width = mc.height = 256;
    const x = mc.getContext('2d');
    let g = x.createRadialGradient(128, 128, 40, 128, 128, 128);
    g.addColorStop(0, 'rgba(190,210,255,0.55)'); g.addColorStop(0.35, 'rgba(150,180,255,0.16)'); g.addColorStop(1, 'rgba(120,160,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    g = x.createRadialGradient(116, 116, 4, 128, 128, 46);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.8, '#f2f4ea'); g.addColorStop(1, '#dfe4e2');
    x.fillStyle = g; x.beginPath(); x.arc(128, 128, 45, 0, 7); x.fill();
    x.fillStyle = 'rgba(160,172,190,0.3)';
    for (const [cx, cy, r] of [[112, 116, 12], [140, 108, 8], [134, 142, 13], [108, 142, 6], [150, 128, 5]]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
    const mt = new THREE.CanvasTexture(mc);
    mt.colorSpace = THREE.SRGBColorSpace;
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, fog: false, depthWrite: false, transparent: true }));
    this.moon.material.defines = { HV_NO_SHROUD: '' }; // (it hangs far outside the map)
    this.moon.scale.setScalar(420);
    this.nightSky.visible = this.stars.visible = this.moon.visible = false;
    scene.add(this.nightSky, this.stars, this.moon);
  }

  // style: a preset from styles.js; t: time of day 0..1
  apply(style, t) {
    this.style = style;
    const day = Math.sin(t * Math.PI);
    const el = 0.13 + day * 0.85;
    const az = lerp(-1.8, 0.2, t);
    this.dir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const night = !!style.night;
    this.sun.color.set(style.sunColor);
    if (!night) this.sun.color.lerp(_c.set('#ff9050'), (1 - day) * 0.55);
    this.sky.visible = !night;
    this.nightSky.visible = this.stars.visible = this.moon.visible = night;
    this.moon.position.copy(this.dir).multiplyScalar(1700);
    if (night) {
      const nu = this.nightSky.material.uniforms;
      nu.uZenith.value.set(style.sky);
      nu.uHorizon.value.set(style.skyHorizon || style.fog);
      nu.uMoonCol.value.set(style.sunColor);
      nu.uMoon.value.copy(this.dir);
    }
    this.sun.intensity = style.sunIntensity * (0.55 + 0.45 * day);
    this.hemi.color.set(style.hemiSky);
    this.hemi.groundColor.set(style.hemiGround);
    this.hemi.intensity = style.hemiIntensity;
    for (const sky of [this.sky, this.envSky]) {
      const u = sky.material.uniforms;
      u.turbidity.value = style.turbidity;
      u.rayleigh.value = style.rayleigh * (1 + (1 - day) * 1.2);
      u.mieCoefficient.value = style.mie;
      u.mieDirectionalG.value = 0.8;
      u.sunPosition.value.copy(this.dir);
      u.cloudCoverage.value = style.clouds;
      u.cloudDensity.value = style.cloudDensity;
      u.cloudScale.value = 0.00035;
    }
    this.envSky.material.uniforms.showSunDisc.value = 0;
    const su = this.sky.material.uniforms;
    su.hvSkyGain.value = style.skyGain ?? 0.3;
    su.hvSkyMax.value = style.skyMax ?? 1.5;
    su.hvSkySat.value = style.skySat ?? 1.15;

    // what every lit surface shares (see ATMO above)
    const A = ATMO;
    A.sun.set([this.dir.x, this.dir.y, this.dir.z, this.cloudShadows ? style.cloudShadow ?? 0.25 : 0]);
    A.cloud[2] = 1 / (style.cloudSize ?? 15);
    A.cloud[3] = 1 - (style.cloudCover ?? 0.42);
    _c.set(style.rimColor || '#fff0dc').multiplyScalar(style.rim ?? 0.5);
    A.rim.set([_c.r, _c.g, _c.b, style.rimOpen ?? 0.35]);
    _c.set(style.hazeColor || style.fog);
    if (!night) _c.lerp(_c2.set('#ffb070'), (1 - day) * 0.3);
    A.haze.set([_c.r, _c.g, _c.b, style.haze ?? 0.6]);
    const hl = Math.hypot(this.dir.x, this.dir.z) || 1;
    A.hazeDir[0] = this.dir.x / hl; A.hazeDir[2] = this.dir.z / hl;

    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(this.envScene, 0, 1, 5000);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = style.envIntensity;
    this.renderer.toneMappingExposure = style.exposure;
    const fog = _c.set(style.fog);
    if (!night) fog.lerp(new THREE.Color('#e8a878'), (1 - day) * 0.35);
    this.scene.fog = new THREE.FogExp2(fog.getHex(), style.fogDensity);
    this.scene.background = night ? new THREE.Color(style.sky) : null;
  }

  tick(dt) {
    this.sky.material.uniforms.time.value += dt;
    this.stars.material.uniforms.uTime.value += dt;
    // the clouds' shadows drift downwind, a little under half a tile a second
    const k = dt * ATMO.cloud[2] * (this.style?.cloudDrift ?? 0.42);
    ATMO.cloud[0] -= k * 0.86;
    ATMO.cloud[1] -= k * 0.5;
  }

  // A smaller shadow map for a weaker machine (the offset that stops a surface shading itself grows with its grain).
  // 0: the sun casts no shadows at all.
  setShadowSize(size) {
    const sh = this.sun.shadow;
    this.sun.castShadow = size > 0;
    if (!size || sh.mapSize.x === size) return;
    sh.mapSize.set(size, size);
    sh.normalBias = 0.035 * Math.min(2, 4096 / size) ** 0.7;
    if (sh.map) { sh.map.dispose(); sh.map = null; }
  }

  // Keep the sun's shadow frustum centred on what the camera is looking at.
  follow(tx, ty, tz, radius) {
    const sc = this.sun.shadow.camera;
    if (sc.right !== radius) {
      sc.left = -radius; sc.right = radius; sc.top = radius; sc.bottom = -radius;
      sc.updateProjectionMatrix();
    }
    this.sun.target.position.set(tx, ty, tz);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 150);
  }
}

// Final colour grade, in display space: vibrance (lifts muted colours more than
// already-saturated ones), a touch of contrast, a lift of the middle tones, shadows
// leaning cool and lights leaning warm, a soft haze of light spreading from wherever
// the sun sits relative to the frame, and the faintest darkening into the corners.
// The picture comes to it as light (linear, unbounded) and leaves it as colours for the screen: the fold down to
// what a screen can show (tone mapping) and the screen's own curve are done here too, in the one pass over the
// picture, where they used to be a pass of their own before it.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, toneMappingExposure: { value: 1 },
    uSat: { value: 0.3 }, uContrast: { value: 1.05 }, uGamma: { value: 1 },
    uWarm: { value: new THREE.Vector3(1.03, 1.0, 0.95) },
    uShadow: { value: new THREE.Vector3(1, 1, 1) },
    uSun: { value: new THREE.Vector2(0.5, 1.5) }, uAspect: { value: 1 },
    uGlow: { value: 0.2 }, uGlowColor: { value: new THREE.Color('#ffdca6') },
    uRays: { value: 0 }, uVig: { value: 0.12 }, uTime: { value: 0 },
  },
  vertexShader: `
    precision highp float;
    uniform mat4 modelViewMatrix, projectionMatrix;
    attribute vec3 position; attribute vec2 uv;
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    precision highp float;
    uniform sampler2D tDiffuse;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    uniform float uSat, uContrast, uGamma, uGlow, uAspect, uRays, uVig, uTime;
    uniform vec3 uWarm, uShadow, uGlowColor;
    uniform vec2 uSun;
    varying vec2 vUv;
    const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
    void main() {
      vec4 t = texture2D(tDiffuse, vUv);
      #ifdef LINEAR_TONE_MAPPING
        t.rgb = LinearToneMapping(t.rgb);
      #elif defined(REINHARD_TONE_MAPPING)
        t.rgb = ReinhardToneMapping(t.rgb);
      #elif defined(CINEON_TONE_MAPPING)
        t.rgb = CineonToneMapping(t.rgb);
      #elif defined(ACES_FILMIC_TONE_MAPPING)
        t.rgb = ACESFilmicToneMapping(t.rgb);
      #elif defined(AGX_TONE_MAPPING)
        t.rgb = AgXToneMapping(t.rgb);
      #elif defined(NEUTRAL_TONE_MAPPING)
        t.rgb = NeutralToneMapping(t.rgb);
      #endif
      #ifdef SRGB_TRANSFER
        t = sRGBTransferOETF(t);
      #endif
      vec3 c = t.rgb;
      float l = dot(c, LUMA);
      float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
      c = mix(vec3(l), c, 1.0 + uSat * (1.0 - sat));
      c = max((c - 0.5) * uContrast + 0.5, 0.0);
      // brighter middle tones; black and white stay put. Done on brightness alone, so a strong
      // red or blue is lifted whole and keeps its depth instead of paling toward pink or sky
      float lg = max(dot(c, LUMA), 1e-4);
      c *= pow(lg, uGamma) / lg;
      // shade is never grey out of doors: it leans to the colour of the sky, sunlit things to the sun's
      c *= mix(uShadow, uWarm, smoothstep(0.06, 0.6, dot(c, LUMA)));
      // light in the air on the sun's side, falling across the frame in broad, slowly shifting shafts
      vec2 d = (vUv - uSun) * vec2(uAspect, 1.0);
      float g = exp(-dot(d, d) * 0.9) * uGlow;
      float a = atan(d.x, -d.y);
      float shaft = 0.5 + 0.5 * sin(a * 19.0 + 1.7 * sin(a * 7.0 + uTime * 0.11) + uTime * 0.05);
      g *= 1.0 + uRays * (shaft - 0.5);
      // (it gilds what is already lit far more than it veils what is dark, so the picture never goes milky)
      c = clamp(c, 0.0, 1.0);
      c = 1.0 - (1.0 - c) * (1.0 - uGlowColor * g * (0.3 + 0.7 * smoothstep(0.1, 0.7, dot(c, LUMA))));
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVig * smoothstep(0.16, 0.62, dot(q, q));
      // a grain too fine to see keeps the soft gradients from banding
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(c, t.a);
    }`,
};

// What is bright enough to glow. Unlike a plain threshold it lets light through
// gradually (sunlit plaster glows a little, a glint on the water a lot) and it has
// a ceiling, so a large bright area cannot flood the frame with white.
const GlowPickShader = `
  uniform sampler2D tDiffuse;
  uniform float luminosityThreshold, smoothWidth, uCap;
  varying vec2 vUv;
  void main() {
    vec3 c = min(texture2D(tDiffuse, vUv).rgb, vec3(48.0));
    float v = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float a = smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, v);
    gl_FragColor = vec4(c * a * (uCap / (uCap + v * a)), 1.0);
  }`;

// How the blurred layers of glow are put back together. A stock bloom adds every
// layer in full, so anything bright and *large* (open water toward the sun, a pale
// field) is added to itself several times over and spills across half the frame:
// that is what turns a picture milky. Here whatever the widest layer sees (the
// brightness of the region as a whole) is taken back out of the tighter ones, which
// leaves the glow on things that stand out from their surroundings: a sunlit gable,
// a glint, a lit window.
const GlowMixShader = `
  varying vec2 vUv;
  uniform sampler2D blurTexture1, blurTexture2, blurTexture3, blurTexture4, blurTexture5;
  uniform float bloomStrength, bloomRadius, uWide;
  uniform float bloomFactors[NUM_MIPS];
  float lerpBloomFactor(const in float factor) { return mix(factor, 1.2 - factor, bloomRadius); }
  void main() {
    vec3 wide = texture2D(blurTexture5, vUv).rgb, back = wide * uWide;
    vec3 bloom =
      lerpBloomFactor(bloomFactors[0]) * max(texture2D(blurTexture1, vUv).rgb - back, 0.0) +
      lerpBloomFactor(bloomFactors[1]) * max(texture2D(blurTexture2, vUv).rgb - back, 0.0) +
      lerpBloomFactor(bloomFactors[2]) * max(texture2D(blurTexture3, vUv).rgb - back, 0.0) +
      lerpBloomFactor(bloomFactors[3]) * max(texture2D(blurTexture4, vUv).rgb - back, 0.0) +
      lerpBloomFactor(bloomFactors[4]) * wide * (1.0 - uWide);
    bloom *= 3.0 * bloomStrength;
    gl_FragColor = vec4(bloom, max(bloom.r, max(bloom.g, bloom.b)));
  }`;

const TONE_DEFINES = {
  [THREE.LinearToneMapping]: 'LINEAR_TONE_MAPPING', [THREE.ReinhardToneMapping]: 'REINHARD_TONE_MAPPING', [THREE.CineonToneMapping]: 'CINEON_TONE_MAPPING',
  [THREE.ACESFilmicToneMapping]: 'ACES_FILMIC_TONE_MAPPING', [THREE.AgXToneMapping]: 'AGX_TONE_MAPPING', [THREE.NeutralToneMapping]: 'NEUTRAL_TONE_MAPPING',
};
class GradePass extends Pass {
  constructor() {
    super();
    this.uniforms = THREE.UniformsUtils.clone(GradeShader.uniforms);
    this.material = new THREE.RawShaderMaterial({ name: 'Grade', uniforms: this.uniforms, vertexShader: GradeShader.vertexShader, fragmentShader: GradeShader.fragmentShader });
    this.quad = new FullScreenQuad(this.material);
    this.tone = this.space = null;
  }
  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    if (this.tone !== renderer.toneMapping || this.space !== renderer.outputColorSpace) {
      this.tone = renderer.toneMapping; this.space = renderer.outputColorSpace;
      this.material.defines = {};
      if (THREE.ColorManagement.getTransfer(this.space) === THREE.SRGBTransfer) this.material.defines.SRGB_TRANSFER = '';
      if (TONE_DEFINES[this.tone]) this.material.defines[TONE_DEFINES[this.tone]] = '';
      this.material.needsUpdate = true;
    }
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.material.dispose(); this.quad.dispose(); }
}

const _v = new THREE.Vector3();

export function createComposer(renderer, scene, camera, { aoRadius = 0.6, aoIntensity = 2.6 } = {}) {
  const composer = new EffectComposer(renderer);
  const w = window.innerWidth, h = window.innerHeight;
  const ao = new N8AOPass(scene, camera, w, h);
  ao.configuration.aoRadius = aoRadius;
  ao.configuration.distanceFalloff = 1;
  ao.configuration.intensity = aoIntensity;
  ao.configuration.halfRes = true;
  ao.configuration.gammaCorrection = false;
  ao.setQualityMode('Medium');
  // Left to itself the pass looks through the whole scene every frame for see-through things (water, smoke)
  // and draws them again to keep the shading off them: a third of the time of a frame, for a difference
  // nobody can see here.
  ao.autoDetectTransparency = false; // (this is what switches the search off; the setting below only says what was found)
  ao.configuration.transparencyAware = false;
  composer.addPass(ao);
  // the plain picture without that shading, for the lowest graphics setting
  const plain = new RenderPass(scene, camera);
  plain.enabled = false;
  composer.addPass(plain);
  // sunlit whites, bright roofs and glints on the water bleed a soft glow
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.3, 0.7, 1.0);
  bloom.highPassUniforms.uCap = { value: 1.2 };
  bloom.materialHighPassFilter.fragmentShader = GlowPickShader;
  bloom.materialHighPassFilter.needsUpdate = true;
  bloom.compositeMaterial.uniforms.uWide = { value: 0.85 };
  bloom.compositeMaterial.fragmentShader = GlowMixShader;
  bloom.compositeMaterial.needsUpdate = true;
  composer.addPass(bloom);
  const grade = new GradePass();
  composer.addPass(grade);
  // the stair-steps along edges, smoothed away: properly (edges found and rebuilt, three passes over the picture),
  // or by a quick blur along them (one pass), or left as they are
  const smaa = new SMAAPass();
  composer.addPass(smaa);
  const fxaa = new FXAAPass();
  fxaa.enabled = false;
  composer.addPass(fxaa);
  const aoColor = new THREE.Color();
  let clock = 0, last = performance.now();
  let shadowEvery = 1, frameNo = 0;
  return {
    composer, ao, bloom, grade,
    // How much to spend on a frame: `ao` false, one of the pass's own modes or { samples, denoise }, `bloom` on or off,
    // `shadowEvery` = draw the shadows afresh only every so many frames (they are the scene drawn twice), and
    // `aa` = how edges are smoothed: 'smaa', 'fxaa' or not at all.
    setQuality({ ao: mode = 'Medium', bloom: glow = true, shadowEvery: every = 1, aa = 'smaa' } = {}) {
      ao.enabled = !!mode;
      plain.enabled = !mode;
      if (typeof mode === 'string') ao.setQualityMode(mode);
      else if (mode) { ao.setQualityMode('Medium'); ao.configuration.aoSamples = mode.samples; ao.configuration.denoiseSamples = mode.denoise; }
      bloom.enabled = glow;
      smaa.enabled = aa === 'smaa';
      fxaa.enabled = aa === 'fxaa';
      shadowEvery = Math.max(1, every | 0);
    },
    setSize(w, h) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
      // The glow is a blur, and as wide as the picture it is made from is coarse: made from a sharp screen's every
      // pixel it cost four times the work and came out half as wide as on an ordinary screen (and changed width
      // whenever the picture was drawn smaller to keep up). It is made at one pixel to the CSS pixel at most.
      const k = Math.min(1, renderer.getPixelRatio());
      bloom.setSize(w * k, h * k);
    },
    // Make the shaders now of everything in the scene, showing or not. (A figure's close-up model is not drawn until the
    // camera comes near it, and the picture would stop then while its shaders were made; asked for together and ahead
    // of time, behind the loading screen, they are made side by side and nobody waits.)
    warm(what = scene) {
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(composer.renderTarget1); // (a shader is made for where it draws: a picture to be worked on, not the screen)
      renderer.compile(what, camera, scene);
      renderer.setRenderTarget(was);
    },
    // The same of something that is not wanted yet, without anybody waiting at all: the answer comes when they are made.
    warmLater(what) {
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(composer.renderTarget1);
      const made = renderer.compileAsync(what, camera, scene);
      renderer.setRenderTarget(was);
      return made;
    },
    // Render one frame with the look of the given Lighting rig.
    render(lighting) {
      const S = lighting && lighting.style, u = grade.uniforms;
      const now = performance.now();
      clock += Math.min(0.1, (now - last) / 1000);
      last = now;
      if (S) {
        bloom.strength = S.bloom ?? 0.3;
        bloom.threshold = S.bloomThreshold ?? 0.8;
        bloom.radius = S.bloomRadius ?? 0.7;
        bloom.highPassUniforms.smoothWidth.value = S.bloomKnee ?? 1.2;
        bloom.highPassUniforms.uCap.value = S.bloomCap ?? 1.2;
        bloom.compositeMaterial.uniforms.uWide.value = S.bloomWide ?? 0.85;
        // contact shadows take the colour of the shade, not black
        if (!aoColor.equals(_c.set(S.aoColor || '#000000'))) ao.configuration.color = aoColor.copy(_c).clone();
        u.uSat.value = S.saturation ?? 0.3;
        u.uContrast.value = S.contrast ?? 1.05;
        u.uGamma.value = S.gamma ?? 1;
        u.uWarm.value.fromArray(S.warm || [1.03, 1.0, 0.95]);
        u.uShadow.value.fromArray(S.shade || [1, 1, 1]);
        u.uGlowColor.value.set(S.glowColor || '#ffdca6');
        u.uRays.value = S.rays ?? 0.5;
        u.uVig.value = S.vignette ?? 0.12;
        u.uTime.value = clock;
        // where is the sun relative to the frame? (it may be well outside it)
        _v.copy(lighting.dir).transformDirection(camera.matrixWorldInverse);
        const f = Math.tan((camera.fov * Math.PI) / 360), z = Math.max(0.05, -_v.z);
        const sx = THREE.MathUtils.clamp(_v.x / z / (f * camera.aspect), -3, 3);
        const sy = THREE.MathUtils.clamp(_v.y / z / f, -3, 3);
        u.uSun.value.set(sx * 0.5 + 0.5, sy * 0.5 + 0.5);
        u.uAspect.value = camera.aspect;
        u.uGlow.value = (S.glow ?? 0.2) * THREE.MathUtils.smoothstep(-_v.z, -0.25, 0.3);
      }
      // (only this picture's shadows are held over: anything else drawn on the renderer keeps its own)
      const sm = renderer.shadowMap;
      sm.autoUpdate = frameNo++ % shadowEvery === 0;
      composer.render();
      sm.autoUpdate = true;
    },
  };
}
