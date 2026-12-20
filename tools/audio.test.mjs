// The game plays recordings (public/audio/, written by `npm run bake:audio`): every sound it asks for has to be among them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import BAKED from '../src/audio-baked.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const read = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? read(p) : f.endsWith('.js') ? [[p, readFileSync(p, 'utf8')]] : []; });
const sources = read(SRC), clips = BAKED.sfx.clips;

test('every recording file is there, and none is empty', () => {
  for (const f of [BAKED.sfx.file, ...Object.values(BAKED.music).map((m) => m.file)]) {
    const p = join(ROOT, 'public/audio', f);
    assert.ok(existsSync(p), `${f} is missing: run npm run bake:audio`);
    assert.ok(statSync(p).size > 50000, `${f} is too small to be a recording`);
  }
});

test('every sound the game plays by name has been recorded', () => {
  const asked = new Set();
  for (const [, text] of sources) {
    for (const m of text.matchAll(/\b(?:audio\.play|this\.sound|view\.sound|this\.play)\(\s*'([A-Za-z]+)'/g)) asked.add(m[1]);
    for (const m of text.matchAll(/\b(?:audio\.say|this\.say)\(\s*'([A-Za-z]+)'/g)) asked.add('voice.' + m[1]);
    for (const m of text.matchAll(/mood:\s*'([A-Za-z]+)'/g)) asked.add('voice.' + m[1]);
  }
  // what a working building sounds like, and the creatures of the place (src/audio.js)
  const audio = readFileSync(join(SRC, 'audio.js'), 'utf8');
  for (const m of audio.match(/const WORK_SOUNDS = \{[\s\S]*?\n\};/)[0].matchAll(/\['([a-zA-Z]+)',/g)) asked.add(m[1]);
  for (const m of audio.matchAll(/this\.clip\('([a-zA-Z]+)'/g)) asked.add(m[1]);
  asked.delete('voice'); // (a voice is asked for by its mood)
  assert.ok(asked.size > 30, `only ${asked.size} sounds found in the game's code: has the way they are asked for changed?`);
  const missing = [...asked].filter((n) => !clips[n]);
  assert.deepEqual(missing, [], 'sounds the game asks for that were never recorded (tools/audio/synth.js)');
});

test('every take lies inside its file, and every piece of music is made of sections that exist', () => {
  for (const [name, c] of Object.entries(clips)) {
    assert.ok(c.takes.length > 0, name);
    for (const [at, lasts, loud] of c.takes) assert.ok(at > BAKED.markWithin && lasts > 0.03 && loud > 0 && loud < 4, `${name}: ${at} ${lasts} ${loud}`);
    if (c.rate) assert.ok(c.rate[0] <= 1 && c.rate[1] >= 1 && c.rate[0] > 0.5 && c.rate[1] < 2, name);
  }
  const audio = readFileSync(join(SRC, 'audio.js'), 'utf8');
  const forms = audio.match(/const FORMS = \{[\s\S]*?\n\};/)[0];
  for (const set of ['day', 'night']) {
    const body = forms.match(new RegExp(`${set}: \\[([\\s\\S]*?)\\n  \\]|${set}: (\\[\\[.*\\]\\])`));
    const names = new Set([...(body[1] || body[2]).matchAll(/'([A-Z0-9+]+)'/g)].flatMap((m) => m[1].split('+')));
    assert.ok(names.size > 1, set);
    for (const n of names) assert.ok(BAKED.music[set].sections[n], `${set}: no section ${n}`);
    // a section has to last out its own bars: the next one begins on the bar line after them
    for (const [n, [, lasts, bars]] of Object.entries(BAKED.music[set].sections)) assert.ok(lasts >= bars * 6 * BAKED.music[set].q - 0.2, `${set} ${n} is cut short`);
  }
});
