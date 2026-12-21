// Records every sound and tune the game plays, so that the game has only to play them back.
// Usage: npm run bake:audio      (or: node tools/bake-audio.mjs)
//
// The sounds are synthesised with the Web Audio API (tools/audio/synth.js), which only a browser has: so this opens
// that page in a headless Chromium (Chrome, Chromium, Edge, Brave or Helium; or name one with CHROME=/path/to/it),
// asks it for each recording in turn, and then, here:
//   - cuts each one off where it has died away, and brings it up to full level (the index says how far to turn it
//     back down, so a quiet sound is not recorded quietly and lost in the encoder's noise);
//   - lays the effects end to end in one file and each set of music in another, a short click at the start of
//     each (`mark`) for the game to line the file up by, whatever a browser's decoder adds in front of it;
//   - encodes them as AAC (afconvert on a Mac, else ffmpeg) into public/audio/, and writes where everything lies
//     to src/audio-baked.js.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/audio'), INDEX = join(ROOT, 'src/audio-baked.js');
const RATE = 48000;
const MARK = 0.02, LEAD = 0.2, GAP = 0.06; // seconds: where the click is, where the first recording begins, the silence between two
const MARK_WITHIN = 0.12; // the click is looked for in this much of the start of a file (well short of LEAD, so it is never mistaken for the first recording)
const FULL = 0.9; // the level every recording is brought up to
const BITS = { sfx: 80000, music: 128000 }; // bits a second: one channel of effects, two of music

const die = (m) => { console.error(m); process.exit(1); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------- the browser ----
const BROWSERS = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Helium.app/Contents/MacOS/Helium',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
const browser = BROWSERS.find((p) => existsSync(p));
if (!browser) die('No Chromium-based browser found to synthesise the sounds in. Set CHROME=/path/to/one.');
const ENCODER = spawnSync('which', ['afconvert']).status === 0 ? 'afconvert' : spawnSync('which', ['ffmpeg']).status === 0 ? 'ffmpeg' : null;
if (!ENCODER) die('Neither afconvert (macOS) nor ffmpeg is on the PATH: nothing to encode the recordings with.');

const tmp = mkdtempSync(join(tmpdir(), 'a3-audio-'));
const server = http.createServer((q, r) => {
  const path = q.url.split('?')[0];
  if (path === '/') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><title>bake</title>'); }
  // the synthesiser, and (to check them) the files just written
  const file = path.startsWith('/out/') ? join(OUT, path.slice(5)) : join(ROOT, 'tools/audio', path);
  if (!existsSync(file) || path.includes('..')) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
  r.end(readFileSync(file));
}).listen(0);
const port = 9400 + Math.floor(Math.random() * 400);
const child = spawn(browser, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(tmp, 'profile')}`, '--no-first-run', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
const done = (code) => { child.kill('SIGKILL'); server.close(); try { rmSync(tmp, { recursive: true, force: true }); } catch {} process.exit(code); };
let target;
for (let i = 0; i < 60 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://localhost:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {} }
if (!target) { console.error(`${browser} did not start`); done(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let nextId = 0; const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { waiting.set(++nextId, r); ws.send(JSON.stringify({ id: nextId, method, params })); });
const evaluate = async (expression) => {
  const d = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  const bad = d.error || d.result?.exceptionDetails;
  if (bad) { console.error('in the browser:', bad.exception?.description || bad.text || bad.message); done(1); }
  return d.result.result.value;
};
await send('Page.enable');
await send('Page.navigate', { url: `http://localhost:${server.address().port}/` });
for (let i = 0; i < 50; i++) { await sleep(100); if ((await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true })).result?.result?.value === 'complete') break; }

// ----------------------------------------------------------- recording ----
const jobs = await evaluate(`import('/synth.js').then((m) => { if (m.RATE !== ${RATE}) throw new Error('rate'); return m.jobs(); })`);
console.log(`recording ${jobs.length} sounds in ${browser.split('/').pop()} …`);
for (const j of jobs) {
  // Chrome can replace the page's execution context during a long bake.
  const r = await evaluate(`import('/synth.js').then((m) => m.record(${JSON.stringify(j.id)}))`);
  const all = new Float32Array(new Uint8Array(Buffer.from(r.b64, 'base64')).buffer);
  j.pcm = Array.from({ length: r.channels }, (_, c) => all.subarray(c * r.frames, (c + 1) * r.frames));
  j.peak = j.pcm.reduce((m, d) => { for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > m) m = v; } return m; }, 0);
  if (!(j.peak > 1e-5)) { console.error(`${j.id} is silent`); done(1); }
}

// Cut a recording off where it has died away (`db` below its loudest, with a little over and a fade to nothing).
function trim(j, db, over, fade, peak = j.peak) {
  const floor = peak * 10 ** (db / 20);
  let last = 0;
  for (const d of j.pcm) for (let i = d.length - 1; i > last; i--) if (Math.abs(d[i]) > floor) { last = i; break; }
  const n = Math.min(j.pcm[0].length, last + Math.round(over * RATE)), f = Math.min(n, Math.round(fade * RATE));
  j.pcm = j.pcm.map((d) => { const o = d.slice(0, n); for (let i = 0; i < f; i++) o[n - 1 - i] *= i / f; return o; });
}
const round = (x) => Math.round(x * 1e6) / 1e6;

// One file: the click, then each recording at its own level `scale(j)`; `at` gives each its place.
function lay(list, channels, scale) {
  let n = Math.round(LEAD * RATE);
  for (const j of list) { j.at = n; n += j.pcm[0].length + Math.round(GAP * RATE); }
  n += Math.round(0.1 * RATE);
  const out = Array.from({ length: channels }, () => new Float32Array(n));
  for (const o of out) o[Math.round(MARK * RATE)] = FULL;
  for (const j of list) { const k = scale(j); j.pcm.forEach((d, c) => { const o = out[c]; for (let i = 0; i < d.length; i++) o[j.at + i] = d[i] * k; }); }
  return out;
}

function encode(name, chans, bits) {
  const n = chans[0].length, c = chans.length, wav = Buffer.alloc(44 + n * c * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * c * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(c, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * c * 2, 28); wav.writeUInt16LE(c * 2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * c * 2, 40);
  for (let i = 0, p = 44; i < n; i++) for (let k = 0; k < c; k++, p += 2) wav.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(chans[k][i] * 32767))), p);
  const src = join(tmp, name + '.wav'), dst = join(OUT, name + '.m4a');
  writeFileSync(src, wav);
  const r = ENCODER === 'afconvert'
    ? spawnSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String(bits), '-q', '127', src, dst], { encoding: 'utf8' })
    : spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-c:a', 'aac', '-b:a', String(bits), '-movflags', '+faststart', dst], { encoding: 'utf8' });
  if (r.status !== 0) { console.error(`${ENCODER} failed on ${name}:`, r.stderr || r.stdout); done(1); }
  return { file: name + '.m4a', seconds: n / RATE, bytes: readFileSync(dst) };
}

mkdirSync(OUT, { recursive: true });
const files = [], index = { rate: RATE, mark: MARK, markWithin: MARK_WITHIN, sfx: null, music: {} };

// the effects: each cut close and brought up to full level on its own
const sfx = jobs.filter((j) => j.kind === 'sfx');
for (const j of sfx) trim(j, -54, 0.03, 0.02);
{
  const f = encode('sfx', lay(sfx, 1, (j) => FULL / j.peak), BITS.sfx);
  files.push(f);
  const clips = {};
  for (const j of sfx) {
    const c = (clips[j.name] ||= { ...(j.rate ? { rate: j.rate } : {}), takes: [] });
    c.takes.push([round(j.at / RATE), round(j.pcm[0].length / RATE), +(j.peak / FULL).toPrecision(4)]); // where it begins, how long it is, how loud to play it
  }
  index.sfx = { file: f.file, clips };
}
// the music: the sections of a set all at one level, so that they sit together as they were written
for (const set of [...new Set(jobs.filter((j) => j.kind === 'music').map((j) => j.set))]) {
  const list = jobs.filter((j) => j.set === set), peak = Math.max(...list.map((j) => j.peak));
  for (const j of list) trim(j, -66, 0.05, 0.05, peak);
  const f = encode(`music-${set}`, lay(list, 2, () => FULL / peak), BITS.music);
  files.push(f);
  index.music[set] = { file: f.file, q: list[0].q, gain: +(peak / FULL).toPrecision(4), sections: Object.fromEntries(list.map((j) => [j.name, [round(j.at / RATE), round(j.pcm[0].length / RATE), j.bars]])) };
}
index.v = createHash('sha1').update(Buffer.concat(files.map((f) => f.bytes))).digest('hex').slice(0, 8);

// how each file comes back out of a decoder: its length, and where the click is found
for (const f of files) {
  const r = await evaluate(`(async () => { const b = await new OfflineAudioContext(1, 1, ${RATE}).decodeAudioData(await (await fetch('/out/${f.file}?' + Date.now())).arrayBuffer()), d = b.getChannelData(0); let pk = 0, at = 0; for (let i = 0; i < b.sampleRate * ${MARK_WITHIN}; i++) if (Math.abs(d[i]) > pk) { pk = Math.abs(d[i]); at = i; } return { seconds: b.duration, channels: b.numberOfChannels, mark: at / b.sampleRate, peak: pk }; })()`);
  console.log(`  ${f.file.padEnd(16)} ${f.seconds.toFixed(1).padStart(6)} s  ${(f.bytes.length / 1024).toFixed(0).padStart(5)} KB  ${r.channels} ch · decoded ${r.seconds.toFixed(3)} s, click found at ${(r.mark * 1000).toFixed(2)} ms (written at ${MARK * 1000} ms)`);
  if (Math.abs(r.mark - MARK) > 0.08 || r.peak < 0.2) { console.error('  the click was not found where it was written: the game could not line this file up'); done(1); }
}

const takes = Object.values(index.sfx.clips).reduce((n, c) => n + c.takes.length, 0);
writeFileSync(INDEX, `// Written by tools/bake-audio.mjs (npm run bake:audio): do not edit. Where each recording lies in public/audio/.
//   v       changes whenever the recordings do (the files are asked for with it, so an old copy is never played)
//   rate    samples a second, as recorded
//   mark    seconds into every file at which a click was written, for lining the decoded file up (src/audio.js); it is looked for in the first \`markWithin\`
//   sfx     clips: for each sound its takes as [begins at, lasts, how loud to play it]; \`rate\`: how far it may be played slow or fast
//   music   for each set its tempo (q: one quaver, seconds), level, and sections as [begins at, lasts, bars]
export default ${JSON.stringify(index, null, 1).replace(/\[\s+([^\[\]{}]*?)\s+\]/g, (_, a) => `[${a.replace(/\s+/g, ' ')}]`)};
`);
console.log(`${Object.keys(index.sfx.clips).length} sounds in ${takes} takes, ${Object.values(index.music).reduce((n, m) => n + Object.keys(m.sections).length, 0)} sections of music · ${(files.reduce((n, f) => n + f.bytes.length, 0) / 1048576).toFixed(2)} MB in public/audio/ · index in src/audio-baked.js (v ${index.v})`);
done(0);
