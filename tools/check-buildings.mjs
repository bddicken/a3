// Usage: node check.mjs <module path> [name ...]   — builds each exported building and reports size / triangle count.
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const [, , modPath, ...only] = process.argv;
const mod = await import(pathToFileURL(path.resolve(modPath)).href);
const src = mod.BUILDERS || mod.default || mod;
let bad = 0;
for (const [name, fn] of Object.entries(src)) {
  if (typeof fn !== 'function' || (only.length && !only.includes(name))) continue;
  if (!mod.BUILDERS && !/^[a-z]/.test(name)) continue;
  try {
    const m = fn();
    if (!m || !m.parts) continue;
    let tris = 0, nan = 0;
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    const keys = new Set();
    for (const p of m.parts) {
      keys.add(p.key);
      const a = p.geometry.attributes.position;
      tris += a.count / 3;
      for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) {
        const v = a.array[i * 3 + k];
        if (!Number.isFinite(v)) nan++;
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
    const f = (a) => a.map((v) => v.toFixed(2)).join(',');
    console.log(`${name.padEnd(16)} tris ${String(Math.round(tris)).padStart(6)}  min ${f(min)}  max ${f(max)}  height ${m.height?.toFixed(2)}  smoke ${m.smoke ? 'y' : 'n'}  mats ${[...keys].join(' ')}${nan ? '  NaN x' + nan : ''}`);
    if (nan) bad++;
  } catch (e) { bad++; console.log(`${name.padEnd(16)} FAILED: ${e.stack.split('\n').slice(0, 4).join(' | ')}`); }
}
process.exit(bad ? 1 : 0);
