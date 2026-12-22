// White water for the browser's ships: patches of foam laid flat on the sea, each spreading and fading in its own time,
// the rings that go out from a splash, and the line of it along a hull. Lit as the land is, so that it is white by day
// and no brighter than the sea about it by night.
import * as THREE from 'three';

const TAU = Math.PI * 2;
function picture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// (always the same lace)
function dice(seed) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
const lace = () => picture(128, (g, S) => {
  const r = dice(11);
  for (let i = 0; i < 150; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 0.4, x = (0.5 + Math.cos(a) * d) * S, y = (0.5 + Math.sin(a) * d) * S, k = (0.02 + r() * 0.07) * S * (1.1 - d);
    const p = g.createRadialGradient(x, y, 0, x, y, k);
    p.addColorStop(0, `rgba(255,255,255,${0.5 * (1 - d * 1.9)})`); p.addColorStop(0.7, `rgba(255,255,255,${0.34 * (1 - d * 1.9)})`); p.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = p; g.fillRect(x - k, y - k, k * 2, k * 2);
  }
  g.globalCompositeOperation = 'destination-out'; // (and the holes in it)
  for (let i = 0; i < 70; i++) {
    const a = r() * TAU, d = 0.05 + r() * 0.38, k = (0.012 + r() * 0.042) * S, x = (0.5 + Math.cos(a) * d) * S, y = (0.5 + Math.sin(a) * d) * S, p = g.createRadialGradient(0, 0, 0, 0, 0, k), show = 0.3 + r() * 0.4;
    p.addColorStop(0, `rgba(0,0,0,${show})`); p.addColorStop(0.6, `rgba(0,0,0,${show * 0.8})`); p.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(x, y); g.rotate(r() * 3); g.scale(1, 0.4 + r() * 0.5); g.fillStyle = p; g.fillRect(-k, -k, k * 2, k * 2); g.restore();
  }
});
const hoop = () => picture(128, (g, S) => {
  const p = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.5);
  p.addColorStop(0, 'rgba(255,255,255,0)'); p.addColorStop(0.5, 'rgba(255,255,255,0.3)'); p.addColorStop(0.78, 'rgba(255,255,255,1)'); p.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = p; g.fillRect(0, 0, S, S);
});
// Her outline at the waterline, bow at the foot of the picture: broken water, thickest at the bow.
const outline = () => picture(512, (g, S) => {
  const r = dice(29), at = (t, s, out) => [S * (0.5 + s * (0.32 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)), 0.7) + out)), S * (0.5 + t * 0.44)];
  const dab = (x, y, k, show) => { const p = g.createRadialGradient(x, y, 0, x, y, k); p.addColorStop(0, `rgba(255,255,255,${show})`); p.addColorStop(0.55, `rgba(255,255,255,${show * 0.8})`); p.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = p; g.fillRect(x - k, y - k, k * 2, k * 2); };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 90; i++) { const t = r() * 2 - 1; dab(...at(t, s, (r() - 0.3) * 0.03), S * (0.014 + r() * 0.014), 0.16 + 0.1 * Math.max(0, t)); } // the milk of it
    for (let i = 0; i < 520; i++) { const t = r() * 2 - 1, d = r() * r(); dab(...at(t, s, -0.008 + d * 0.055), S * (0.003 + r() * 0.0095) * (1.25 - d) * (1 + 0.5 * Math.max(0, t)), 0.5 + 0.35 * r()); }
    g.globalCompositeOperation = 'destination-out'; // (and the holes in it)
    for (let i = 0; i < 190; i++) { const [x, y] = at(r() * 2 - 1, s, r() * 0.045), k = S * (0.0025 + r() * 0.0065); g.fillStyle = `rgba(0,0,0,${0.4 + r() * 0.5})`; g.beginPath(); g.ellipse(x, y, k, k * (0.5 + r() * 0.5), r() * 3, 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  }
});

const MAIN = 'void main() {';
class Patches {
  constructor(group, map, cap, order) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.show = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    this.show.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aShow', this.show);
    const mat = new THREE.MeshLambertMaterial({ color: '#f4fbff', map, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), hook = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, renderer) => {
      hook.call(mat, sh, renderer); // (the fog of war lies over it as over everything: lighting.js)
      sh.vertexShader = `attribute float aShow;\nvarying float vShow;\n${sh.vertexShader.replace(MAIN, `${MAIN}\n\tvShow = aShow;`)}`;
      // (only how thick it is comes from the picture: where that is thin, the canvas gives back its white in coloured specks)
      sh.fragmentShader = `varying float vShow;\n${sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= texture2D( map, vMapUv ).a * vShow;')}`;
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = order; this.mesh.count = 0;
    this.cap = cap; this.n = 0;
    group.add(this.mesh);
  }
  put(x, z, turn, wide, long, show) {
    if (this.n >= this.cap || show < 0.004) return;
    const m = this.mesh.instanceMatrix.array, i = this.n * 16, s = Math.sin(turn), c = Math.cos(turn);
    m[i] = c * wide; m[i + 1] = 0; m[i + 2] = -s * wide; m[i + 3] = 0;
    m[i + 4] = 0; m[i + 5] = 1; m[i + 6] = 0; m[i + 7] = 0;
    m[i + 8] = s * long; m[i + 9] = 0; m[i + 10] = c * long; m[i + 11] = 0;
    m[i + 12] = x; m[i + 13] = 0.018; m[i + 14] = z; m[i + 15] = 1;
    this.show.array[this.n++] = Math.min(1, show);
  }
  send() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.show.needsUpdate = true; }
    this.n = 0;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.map.dispose(); this.mesh.material.dispose(); }
}

export class Foam {
  constructor(group) {
    this.sets = { patch: new Patches(group, lace(), 1000, 1), ring: new Patches(group, hoop(), 60, 1), hull: new Patches(group, outline(), 40, 2) };
    this.list = [];
  }
  // A patch `size` across at (x, z), `show` of it to be seen at its best, that spreads to `grow` times that over its
  // `life` (seconds) and drifts as it was sent. `long`: so many times longer than it is wide, lying along `turn`.
  lay(x, z, size, show, life, { grow = 1.6, vx = 0, vz = 0, long = 1, turn = Math.random() * TAU } = {}) { if (this.list.length < 1000) this.list.push({ set: 'patch', x, z, size, show, life, grow, vx, vz, long, turn, t: 0 }); }
  ring(x, z, size, show, life) { if (this.list.length < 1000) this.list.push({ set: 'ring', x, z, size: 0.2, show, life, grow: (size * 2) / 0.2, vx: 0, vz: 0, long: 1, turn: 0, t: 0 }); }
  // (the water along a hull: asked for again every frame)
  lap(x, z, dir, beam, len, show) { this.sets.hull.put(x, z, dir, beam * 1.62, len * 1.17, show); }
  draw(dt) {
    const { list, sets } = this;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i], k = (p.t += dt) / p.life;
      if (k >= 1) { list[i] = list[list.length - 1]; list.pop(); continue; }
      const drag = 1 - Math.exp(-p.t * 0.9), wide = p.size * (1 + (p.grow - 1) * (p.set === 'ring' ? Math.sqrt(k) : k));
      sets[p.set].put(p.x + (p.vx * drag) / 0.9, p.z + (p.vz * drag) / 0.9, p.turn, wide, wide * p.long, p.show * Math.min(1, k * 9) * (1 - k) ** 1.4);
    }
    for (const s of Object.values(sets)) s.send();
  }
  dispose() { for (const s of Object.values(this.sets)) s.dispose(); }
}
