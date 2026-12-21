// Going from one model of a thing to another (a building, a tree, a figure: drawn from fewer triangles the
// further off it is) without a jump. For a moment both are drawn, each through a screen of dots: the one coming
// is drawn in a growing share of the picture's pixels and the one going in what is left, so that between them
// every pixel is drawn once. Nothing is made see-through for it, so nothing has to be sorted, and shadows, which
// are cast by plain models of their own, do not change at all.
//
// A material that fades is another material to the graphics card, with a shader of its own (one that throws
// pixels away is dearer than one that does not: so only what is changing is drawn with it). It is not a copy of
// the one it stands for but a view of it, and whatever that one is given afterwards (the glow of a lit window at
// dusk) it has as well.

import * as THREE from 'three';

export const FADE_TIME = 0.25; // seconds from one model to the other
const STEPS = 8; // how many shares of the pixels a mesh passes through on the way (each a material: see fadeMaterial)

const DOTS = (f) => `
  {
    // (a different number between 0 and 1 for every pixel of the picture, with no pattern to them)
    float hvDot = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    // above 0: coming, drawn in that share of the pixels; below: going, drawn in all but that share of them
    if ( ${f} > 0.0 ? hvDot >= ${f} : hvDot < - ${f} ) discard;
  }
`;
const MAIN = 'void main() {';

let ids = 1e9; // (three tells materials apart by number, and counts its own up from nought)
const made = new Map(); // material → { steps: the fading ones for a mesh, inst: the one for an instanced mesh, ready }
const setOf = (base) => {
  let set = made.get(base);
  if (!set) made.set(base, (set = { steps: [], inst: null, ready: [] }));
  return set;
};

function variant(base, key, hook) {
  const m = Object.create(base);
  Object.defineProperty(m, 'id', { value: ids++ });
  m._listeners = undefined; // (what listens for the end of this one is not what listens for the end of that)
  m.onBeforeCompile = (sh, renderer) => { base.onBeforeCompile(sh, renderer); hook(sh); };
  m.customProgramCacheKey = () => `${base.customProgramCacheKey()}|fade-${key}`;
  return m;
}

// The material to draw a mesh with while it is `t` of the way (0 to 1) to being there (or, `out`, to being gone).
// One mesh cannot be told from the next of the same material by the shader, so the share is the material's: there
// is one for every step of the way, all with the one shader between them.
export function fadeMaterial(base, t, out = false) {
  const set = setOf(base), k = Math.min(STEPS - 1, Math.max(0, Math.floor(t * STEPS))), i = out ? k + STEPS : k;
  return (set.steps[i] ||= variant(base, 'mesh', (sh) => {
    sh.uniforms.hvFade = { value: ((out ? -1 : 1) * (k + 0.5)) / STEPS };
    sh.fragmentShader = `uniform float hvFade;\n${sh.fragmentShader.replace(MAIN, MAIN + DOTS('hvFade'))}`;
  }));
}

// And for a model drawn many times over at once (cull.js), where each has its own share to be drawn in: `aFade`,
// one number for each, above 0 for one that is coming and below for one that is going.
export function fadeInstanced(base) {
  const set = setOf(base);
  return (set.inst ||= variant(base, 'many', (sh) => {
    sh.vertexShader = `attribute float aFade;\nvarying float vHvFade;\n${sh.vertexShader.replace(MAIN, `${MAIN}\n\tvHvFade = aFade;`)}`;
    sh.fragmentShader = `varying float vHvFade;\n${sh.fragmentShader.replace(MAIN, MAIN + DOTS('vHvFade'))}`;
  }));
}

// A shader takes a moment to make, and the picture would stop for it if that were when it was first wanted. So
// those of a material are asked for as soon as something is made that may one day fade (`skinned`: a figure, whose
// shader is another again), and until they are there (fadeProxies) it changes at a stroke as it used to.
const waiting = [];
export function fadeReady(base, skinned = false) {
  const set = setOf(base), i = skinned ? 1 : 0;
  if (set.ready[i] === undefined) { set.ready[i] = false; waiting.push([set, i, base]); }
  return set.ready[i];
}

// What is waiting for its shaders: `group`, to hand to the renderer for them to be made of (it is never drawn),
// and `done`, to call when they have been.
let TRI = null;
export function fadeProxies() {
  if (!waiting.length) return null;
  if (!TRI) {
    TRI = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) TRI.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
  }
  const group = new THREE.Group(), batch = waiting.splice(0);
  for (const [, i, base] of batch) group.add(new (i ? THREE.SkinnedMesh : THREE.Mesh)(TRI, fadeMaterial(base, 0)));
  return { group, done: () => { for (const [set, i] of batch) set.ready[i] = true; } };
}

// The materials are being thrown away: so are these, and their shaders.
export function clearFades() {
  for (const set of made.values()) for (const m of [...set.steps, set.inst]) if (m) m.dispose();
  made.clear();
  waiting.length = 0;
}
