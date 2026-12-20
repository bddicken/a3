// Everything you hear is synthesised here with the Web Audio API: no samples.
// Work sounds and voices are placed in the world (louder near the camera,
// panned across the screen); ambience and music follow the look and the hour.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = (list) => list[(Math.random() * list.length) | 0];
const midi = (m) => 440 * 2 ** ((m - 69) / 12);

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// 'D5', 'F#4', 'Bb3' -> midi number
const n2m = (s) => {
  const m = /^([A-G])([#b]?)(\d)$/.exec(s);
  return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1);
};

// ------------------------------------------------------------------ score ----
// An original tune in D dorian, six quavers to the bar. Each bar: the chord,
// then the melody as [note, quavers] pairs ('-' rests).
const CHORDS = {
  Dm: ['D3', 'A3', 'D4', 'F4'], C: ['C3', 'G3', 'C4', 'E4'], Am: ['A2', 'E3', 'A3', 'C4'],
  G: ['G2', 'D3', 'G3', 'B3'], F: ['F2', 'C3', 'F3', 'A3'],
};
const TUNE_A = [
  ['Dm', [['D5', 2], ['F5', 1], ['A5', 2], ['G5', 1]]],
  ['Dm', [['F5', 2], ['E5', 1], ['D5', 3]]],
  ['C', [['C5', 2], ['E5', 1], ['G5', 2], ['F5', 1]]],
  ['Am', [['E5', 3], ['A4', 3]]],
  ['Dm', [['D5', 2], ['F5', 1], ['A5', 2], ['C6', 1]]],
  ['G', [['B5', 2], ['A5', 1], ['G5', 3]]],
  ['Dm', [['F5', 1], ['G5', 1], ['A5', 1], ['G5', 1], ['F5', 1], ['E5', 1]]],
  ['Dm', [['D5', 5], ['-', 1]]],
];
const TUNE_B = [
  ['F', [['A5', 3], ['A5', 2], ['C6', 1]]],
  ['Dm', [['B5', 1], ['A5', 1], ['G5', 1], ['A5', 3]]],
  ['C', [['G5', 3], ['G5', 2], ['B5', 1]]],
  ['G', [['A5', 1], ['G5', 1], ['F5', 1], ['G5', 3]]],
  ['Dm', [['F5', 2], ['A5', 1], ['G5', 2], ['E5', 1]]],
  ['C', [['F5', 2], ['D5', 1], ['E5', 2], ['C5', 1]]],
  ['Am', [['D5', 1], ['E5', 1], ['F5', 1], ['E5', 1], ['D5', 1], ['C5', 1]]],
  ['Dm', [['D5', 5], ['-', 1]]],
];
const INTRO = [['Dm', []], ['Dm', []], ['C', []], ['Dm', []]];
// A slower, sparser night air over the same harmony.
const TUNE_N = [
  ['Dm', [['A4', 3], ['D5', 3]]],
  ['F', [['C5', 4], ['A4', 2]]],
  ['C', [['G4', 3], ['E5', 3]]],
  ['Dm', [['D5', 6]]],
  ['Am', [['E5', 3], ['C5', 3]]],
  ['F', [['A4', 4], ['C5', 2]]],
  ['G', [['B4', 3], ['D5', 3]]],
  ['Dm', [['D5', 5], ['-', 1]]],
];

// Flatten sections into timed events: { t (quavers), kind, m (midi), len }, in the order they sound.
// `form` picks the running order, so that one piece can lead straight into the next without being the same again.
function arrange(night, form = 0) {
  const ev = [];
  let t = 0;
  const section = (bars, { flute = true, drum = false, lute = true, octave = 0 }) => {
    for (const [chord, mel] of bars) {
      const ch = CHORDS[chord].map(n2m);
      ev.push({ t, kind: 'bass', m: ch[0], len: 5.5 });
      // a bass viol under that, down in the bottom octave: the root, stepping to the fifth on the second beat while the tune is moving
      if (flute && !night && mel[0][1] < 5) ev.push({ t, kind: 'viol', m: 36 + (ch[0] % 12), len: 2.9 }, { t: t + 3, kind: 'viol', m: 36 + ((ch[0] + 7) % 12), len: 2.6, v: 0.8 });
      else ev.push({ t, kind: 'viol', m: 36 + (ch[0] % 12), len: 5.6, v: 0.9 });
      if (lute) {
        // root, fifth, octave, third, octave, fifth
        [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[3] + 12, ch[2] + 12, ch[1] + 12].forEach((m, i) => {
          if (night && i % 2) return;
          ev.push({ t: t + i, kind: 'lute', m, len: night ? 4 : 2.2, v: i === 0 || i === 3 ? 1 : 0.7 });
        });
      }
      if (drum) {
        ev.push({ t, kind: 'drum' });
        ev.push({ t: t + 3, kind: 'tick' });
        ev.push({ t: t + 2, kind: 'shake' }, { t: t + 5, kind: 'shake' });
      }
      if (flute) {
        let q = 0;
        for (const [n, d] of mel) {
          if (n !== '-') ev.push({ t: t + q, kind: 'flute', m: n2m(n) + octave, len: d * 0.94 });
          q += d;
        }
      }
      t += 6;
    }
  };
  if (night) {
    section(INTRO, { flute: false });
    section(TUNE_N, {});
    if (form % 2) section(TUNE_N, { flute: false }); // the lute alone for a verse
    section(TUNE_N, { octave: 0 });
  } else if (form % 3 === 0) {
    section(INTRO, { flute: false });
    section(TUNE_A, {});
    section(TUNE_A, { drum: true });
    section(TUNE_B, { drum: true });
    section(TUNE_A, { drum: true });
    section(TUNE_B, { drum: true, octave: 0 });
    section(TUNE_A, { drum: false });
  } else if (form % 3 === 1) {
    section(INTRO, { flute: false });
    section(TUNE_B, {});
    section(TUNE_A, { drum: true });
    section(TUNE_B, { drum: true });
    section(TUNE_A, {});
  } else {
    section(TUNE_A, { flute: false }); // the lute alone: a rest for the ear that is not a silence
    section(TUNE_A, {});
    section(TUNE_B, { drum: true });
    section(TUNE_A, { drum: true });
    section(TUNE_B, {});
  }
  // Each bar was written a part at a time; the player below takes notes strictly in order of time.
  ev.sort((a, b) => a.t - b.t);
  return { ev, length: t };
}

// What a working building sounds like, and how often.
const WORK_SOUNDS = {
  sawmill: ['saw', 1.5], weaponshop: ['saw', 2.6], armorshop: ['tap', 1.4], siegeshop: ['tap', 1.1],
  weaponsmith: ['anvil', 2.3], armorsmith: ['anvil', 2.9], smelter: ['furnace', 3.2], mint: ['coin', 2.4],
  mill: ['creak', 3.6], bakery: ['furnace', 5], butcher: ['cleaver', 1.9], tannery: ['scrape', 2.2],
  coalmine: ['deep', 1.7], ironmine: ['deep', 1.9], goldmine: ['deep', 2.1], pigfarm: ['oink', 4.5],
  stables: ['neigh', 9], inn: ['chatter', 3.5], vineyard: ['tap', 4],
};

// Per-sound trim, so the quiet ones (voices, hisses) sit level with the knocks and clangs.
const LEVEL = {
  // knocks and clangs carry: keep them under the rest
  chop: 0.8, hammer: 0.75, pave: 0.8, pick: 0.75, anvil: 0.55, clash: 0.5, thunk: 0.6, crash: 0.9, drum: 0.75, bell: 0.85, cleaver: 0.75, tap: 0.8, place: 0.8,
  // soft sounds need lifting
  voice: 2.0, saw: 1.9, scythe: 1.9, furnace: 1.9, creak: 2.2, scrape: 2.4, oink: 2.0, neigh: 1.4, chatter: 1.7, splash: 1.9,
  reel: 2.0, click: 2, error: 2.3, roadPlan: 1.8, coin: 1.6, limb: 1.3, dig: 1.4, bow: 1.3, crossbow: 1.2, door: 1.0, drop: 0.9,
  creakFall: 1.5, fanfare: 1.1, step: 3,
};
// The least time between two of the same sound, so a busy town doesn't turn into a clatter.
const GAP = { default: 0.09, hoof: 0.07, voice: 0.22, clash: 0.16, thunk: 0.16, bow: 0.2, crossbow: 0.25, drop: 0.25, door: 0.3, anvil: 0.3, hammer: 0.11, oink: 0.8, chatter: 1.5 };
const MUSIC_GAIN = 0.44; // a bed under the town, not over it
const SFX_GAIN = 0.9;
const VIOL = 0.06; // the bass viol's bow stroke
// How many seconds of music are kept queued ahead of the audio clock. A stalled frame, a slow timer or a covered
// window has to last longer than this before a single note is late.
const LOOKAHEAD = 3;

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.on = true;
    this.musicOn = true;
    this.volume = 0.8;
    this.ear = { x: 32, z: 32, yaw: 0, dist: 34 };
    this.lastPlay = {}; this.recent = [];
    this.night = false;
    this.amb = {};
    this.timers = { bird: 2, gull: 6, cricket: 0, owl: 12 };
    this.song = null; // the piece being queued
    this.old = []; // pieces still ringing out
    this.pieces = 0;
    this.bTimers = new Map();
    this.voices = 0;
    try {
      const s = JSON.parse(localStorage.getItem('hv-sound') || '{}');
      if (s.on === false) this.on = false;
      if (s.music === false) this.musicOn = false;
      if (typeof s.volume === 'number') this.volume = s.volume;
    } catch {}
  }

  save() {
    try { localStorage.setItem('hv-sound', JSON.stringify({ on: this.on, music: this.musicOn, volume: this.volume })); } catch {}
  }

  // Browsers only allow sound after a click or key press: call this from one.
  start() {
    if (this.ctx) { this.wake(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.init(new AC());
    // The music is topped up from a timer as well as from the frame loop, so it plays on when frames are late
    // or stop altogether (a covered window, another tab in front).
    setInterval(() => this.updateMusic(), 100);
    // and if the browser put the sound to sleep while we were away, wake it when we are back
    const back = () => { if (!document.hidden) this.wake(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    window.addEventListener('pageshow', back);
  }

  wake() {
    const ctx = this.ctx;
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
  }

  // Build everything on a context: start() gives it a live one, a test can hand it an OfflineAudioContext.
  init(ctx) {
    this.ctx = ctx;
    // The master carries the volume; the Effects and Music switches each mute their own buses, not each other's.
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = (this.comp = ctx.createDynamicsCompressor());
    comp.threshold.value = -9; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.2;
    const makeup = ctx.createGain(); makeup.gain.value = 2.0; // the synth voices are quiet; the compressor catches the peaks
    const limit = (this.limit = ctx.createDynamicsCompressor()); // and a hard ceiling after it, so nothing ever clips
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.1;
    this.master.connect(makeup).connect(comp).connect(limit).connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.on ? SFX_GAIN : 0; this.sfx.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = this.musicOn ? MUSIC_GAIN : 0;
    // a gentle lift under the music, for warmth
    this.shelf = ctx.createBiquadFilter(); this.shelf.type = 'lowshelf'; this.shelf.frequency.value = 220; this.shelf.gain.value = 2;
    this.music.connect(this.shelf).connect(this.master);
    this.ambient = ctx.createGain(); this.ambient.gain.value = this.on ? 1 : 0; this.ambient.connect(this.master);
    // a short bright room for the music and voices
    const len = Math.floor(ctx.sampleRate * 1.3), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    this.reverb = ctx.createConvolver(); this.reverb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.22;
    this.reverb.connect(wet).connect(this.master);
    // what the effects and the music each send to the room, so that either can be switched off whole
    this.fxSend = ctx.createGain(); this.fxSend.gain.value = this.on ? 1 : 0; this.fxSend.connect(this.reverb);
    this.musicSend = ctx.createGain(); this.musicSend.gain.value = this.musicOn ? 1 : 0; this.musicSend.connect(this.reverb);
    // two seconds of white noise, reused by everything that hisses, thuds or splashes
    const nb = (this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // continuous beds: surf and wind in the leaves
    this.amb.sea = this.bed(520, 0.7, 'lowpass');
    this.amb.wind = this.bed(900, 0.5, 'bandpass');
  }

  bed(freq, q, type) {
    const ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuf; src.loop = true;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.ambient);
    src.start();
    return { f, g };
  }

  // Effects: the work sounds, voices and ambience. The music has its own switch and plays on without them.
  setOn(v) {
    this.on = v;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.sfx.gain.setTargetAtTime(v ? SFX_GAIN : 0, t, 0.05);
      this.ambient.gain.setTargetAtTime(v ? 1 : 0, t, 0.05);
      this.fxSend.gain.setTargetAtTime(v ? 1 : 0, t, 0.05);
    }
    this.save();
  }
  setMusic(v) {
    this.musicOn = v;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.music.gain.setTargetAtTime(v ? MUSIC_GAIN : 0, t, v ? 0.1 : 0.3);
      this.musicSend.gain.setTargetAtTime(v ? 1 : 0, t, v ? 0.1 : 0.3);
      this.updateMusic(); // off: let the piece go now; on: begin one now
    }
    this.save();
  }
  setVolume(v) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); this.save(); }

  // ------------------------------------------------------------ primitives ----

  // Where a sound in the world goes: { g: loudness 0..1, pan: -1..1 }, or null if out of earshot.
  place(x, z) {
    if (x === undefined) return { g: 1, pan: 0 };
    const e = this.ear, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
    const range = 7 + e.dist * 0.36;
    if (d > range * 2.2) return null;
    // what you are looking at is what you hear; from high up the town is a murmur
    const zoom = clamp(24 / e.dist, 0.3, 1.25);
    const g = zoom / (1 + (d / (range * 0.5)) ** 2);
    const right = dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw);
    return { g: clamp(g, 0, 1.2), pan: clamp(right / range, -0.9, 0.9) };
  }

  out(where, bus, wet = 0) {
    const ctx = this.ctx, g = ctx.createGain();
    g.gain.value = where.g;
    let node = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = where.pan; g.connect(p); node = p; }
    node.connect(bus || this.sfx);
    if (wet) { const w = ctx.createGain(); w.gain.value = wet; node.connect(w).connect(this.fxSend); }
    return g;
  }

  // One enveloped oscillator. f may glide to f1.
  tone(dest, t, { f, f1, type = 'sine', dur = 0.2, gain = 0.3, attack = 0.004, curve = 'exp', vib = 0, vibRate = 5.5 }) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    if (vib) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = vibRate; lg.gain.value = f * vib;
      l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    else { g.gain.setValueAtTime(gain, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur); }
    o.connect(g).connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  // A burst of filtered noise; the filter may sweep f -> f1.
  hiss(dest, t, { f = 1200, f1, q = 1, type = 'bandpass', dur = 0.15, gain = 0.3, attack = 0.003, rate = 1 }) {
    const ctx = this.ctx, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuf; s.playbackRate.value = rate;
    fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl).connect(g).connect(dest);
    s.start(t, Math.random() * 1.5, dur + 0.05);
  }

  // A sung syllable: a buzzing source through two vowel formants.
  syllable(dest, t, { pitch = 140, pitch1, vowel = 'a', dur = 0.16, gain = 0.25, type = 'sawtooth' }) {
    const ctx = this.ctx, F = { a: [760, 1250], o: [480, 880], e: [520, 1900], i: [320, 2300], u: [340, 760], ei: [440, 2100] }[vowel];
    const o = ctx.createOscillator(), env = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(pitch, t);
    o.frequency.linearRampToValueAtTime(pitch1 || pitch * 0.92, t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.025);
    env.gain.setValueAtTime(gain, t + dur * 0.6);
    env.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const [i, fq] of F.entries()) {
      const b = ctx.createBiquadFilter();
      b.type = 'bandpass'; b.frequency.value = fq; b.Q.value = 7;
      const g = ctx.createGain(); g.gain.value = i ? 0.55 : 1;
      o.connect(b).connect(g).connect(env);
    }
    env.connect(dest);
    o.start(t); o.stop(t + dur + 0.03);
  }

  // ---------------------------------------------------------------- sounds ----

  play(name, x, z, o = {}) {
    if (!this.ctx || !this.on || this.ctx.state !== 'running') return;
    const where = this.place(x, z);
    if (!where || where.g < 0.02) return;
    const t = this.ctx.currentTime + (o.delay || 0), fn = this['s_' + name];
    if (!fn) return;
    // one of a kind at a time, unless this one is clearly the nearer
    const last = this.lastPlay[name];
    if (last && t - last.t < (GAP[name] ?? GAP.default) && where.g < last.g * 1.6) return;
    this.lastPlay[name] = { t, g: where.g };
    // the more that is going on, the less each sound adds
    this.recent = this.recent.filter((r) => t - r < 0.6);
    if (this.recent.length > 14 && where.g < 0.35) return;
    this.recent.push(t);
    where.g *= (o.gain ?? 1) * (LEVEL[name] ?? 1) / Math.sqrt(1 + this.recent.length / 5);
    fn.call(this, t, where, o);
  }

  s_chop(t, w) {
    const d = this.out(w), p = rnd(0.88, 1.14);
    this.hiss(d, t, { f: 1500 * p, f1: 380, q: 1.4, dur: 0.11, gain: 0.55 });
    this.tone(d, t, { f: 190 * p, f1: 85, dur: 0.14, gain: 0.5 });
    this.tone(d, t, { f: 640 * p, f1: 420, type: 'triangle', dur: 0.05, gain: 0.18 });
  }
  s_limb(t, w) {
    const d = this.out(w), p = rnd(1.1, 1.4);
    this.hiss(d, t, { f: 2300 * p, f1: 800, q: 1.2, dur: 0.07, gain: 0.3 });
    this.tone(d, t, { f: 300 * p, f1: 160, dur: 0.08, gain: 0.22 });
    this.hiss(d, t + 0.02, { f: 5200, q: 0.6, dur: 0.16, gain: 0.07 }); // leaves
  }
  s_creakFall(t, w) {
    // the trunk groans over, then the crown comes down through the branches
    const d = this.out(w);
    for (let i = 0; i < 7; i++) this.tone(d, t + i * 0.13 + rnd(0.03), { f: rnd(95, 150) - i * 6, f1: rnd(60, 80), type: 'sawtooth', dur: 0.1, gain: 0.07 + i * 0.012 });
    this.hiss(d, t + 0.5, { f: 3800, f1: 900, q: 0.5, dur: 1.0, gain: 0.16, attack: 0.5 });
  }
  // a war horn: two long notes, the second a fifth above the first
  s_horn(t, w) {
    const d = this.out(w);
    for (const [at, f, dur] of [[0, 147, 0.9], [0.95, 220, 1.5]]) {
      this.tone(d, t + at, { f: f * 0.97, f1: f, type: 'sawtooth', dur, gain: 0.2 });
      this.tone(d, t + at, { f: f * 2.01, f1: f * 2, type: 'triangle', dur, gain: 0.12 });
      this.hiss(d, t + at, { f: f * 4, q: 2, dur: dur * 0.8, gain: 0.05, attack: 0.1 });
    }
  }
  s_crash(t, w) {
    const d = this.out(w);
    this.hiss(d, t, { f: 420, f1: 120, type: 'lowpass', dur: 0.55, gain: 0.8 });
    this.tone(d, t, { f: 85, f1: 38, dur: 0.4, gain: 0.7 });
    this.hiss(d, t + 0.03, { f: 4200, f1: 1500, q: 0.5, dur: 0.7, gain: 0.22 });
    for (let i = 0; i < 4; i++) this.hiss(d, t + 0.08 + i * 0.07, { f: rnd(900, 2200), q: 3, dur: 0.05, gain: 0.2 }); // snapping twigs
  }
  s_pick(t, w) {
    const d = this.out(w), p = rnd(0.9, 1.15);
    this.tone(d, t, { f: 1750 * p, type: 'triangle', dur: 0.09, gain: 0.26 });
    this.tone(d, t, { f: 2840 * p, dur: 0.06, gain: 0.14 });
    this.hiss(d, t, { f: 3400, q: 0.9, dur: 0.06, gain: 0.4 });
    this.tone(d, t, { f: 150, f1: 70, dur: 0.09, gain: 0.3 });
    this.hiss(d, t + 0.06, { f: 1700, q: 0.7, dur: 0.22, gain: 0.07 }); // falling grit
  }
  s_hammer(t, w) {
    const d = this.out(w), p = rnd(0.9, 1.12);
    this.tone(d, t, { f: 520 * p, f1: 330 * p, type: 'triangle', dur: 0.08, gain: 0.42 });
    this.tone(d, t, { f: 1240 * p, dur: 0.035, gain: 0.14 });
    this.hiss(d, t, { f: 2100, q: 1, dur: 0.035, gain: 0.3 });
  }
  s_pave(t, w) {
    const d = this.out(w), p = rnd(0.9, 1.1);
    this.tone(d, t, { f: 240 * p, f1: 120, dur: 0.09, gain: 0.45 });
    this.hiss(d, t, { f: 2600 * p, q: 1.5, dur: 0.04, gain: 0.25 });
    this.tone(d, t, { f: 1500 * p, type: 'triangle', dur: 0.035, gain: 0.08 });
  }
  s_scythe(t, w) {
    const d = this.out(w);
    this.hiss(d, t, { f: 1400, f1: 5200, q: 1.6, dur: 0.2, gain: 0.26, attack: 0.07 });
    this.hiss(d, t + 0.16, { f: 4800, f1: 1800, q: 1, dur: 0.16, gain: 0.14 });
  }
  s_dig(t, w) {
    const d = this.out(w);
    this.hiss(d, t, { f: 700, f1: 240, type: 'lowpass', dur: 0.14, gain: 0.4 });
    this.tone(d, t, { f: 110, f1: 60, dur: 0.1, gain: 0.3 });
  }
  s_saw(t, w) {
    // push and pull through green timber
    const d = this.out(w);
    for (let i = 0; i < 2; i++) {
      const t0 = t + i * 0.36;
      this.hiss(d, t0, { f: i ? 1500 : 2000, f1: i ? 2100 : 1400, q: 2.4, dur: 0.3, gain: 0.22, attack: 0.05 });
      this.tone(d, t0, { f: i ? 150 : 190, type: 'sawtooth', dur: 0.28, gain: 0.03, attack: 0.05 });
    }
  }
  s_tap(t, w) {
    const d = this.out(w);
    for (let i = 0; i < 3; i++) {
      const p = rnd(0.95, 1.08);
      this.tone(d, t + i * 0.19, { f: 760 * p, f1: 520, type: 'triangle', dur: 0.05, gain: 0.26 });
      this.hiss(d, t + i * 0.19, { f: 2600, q: 1, dur: 0.03, gain: 0.16 });
    }
  }
  s_anvil(t, w) {
    const d = this.out(w, null, 0.2), p = rnd(0.96, 1.05);
    for (const [f, g, dur] of [[1180, 0.2, 0.5], [1930, 0.14, 0.4], [2760, 0.1, 0.3], [4100, 0.06, 0.2]]) this.tone(d, t, { f: f * p, dur, gain: g });
    this.hiss(d, t, { f: 5200, q: 0.8, dur: 0.03, gain: 0.35 });
    this.tone(d, t, { f: 210, f1: 110, dur: 0.06, gain: 0.25 });
    // the light bounce of the hammer on the anvil's face
    this.tone(d, t + 0.17, { f: 1930 * p, dur: 0.14, gain: 0.06 });
  }
  s_clash(t, w) {
    const d = this.out(w, null, 0.15), p = rnd(0.85, 1.25);
    for (const [f, g, dur] of [[1620, 0.2, 0.3], [2480, 0.16, 0.24], [3870, 0.1, 0.18], [5300, 0.06, 0.12]]) this.tone(d, t, { f: f * p, dur, gain: g, type: 'triangle' });
    this.hiss(d, t, { f: 6200, q: 0.7, dur: 0.05, gain: 0.4 });
  }
  s_thunk(t, w) {
    // a blow landing on a wooden shield
    const d = this.out(w), p = rnd(0.9, 1.15);
    this.tone(d, t, { f: 260 * p, f1: 120, type: 'triangle', dur: 0.1, gain: 0.5 });
    this.hiss(d, t, { f: 1400, q: 1, dur: 0.05, gain: 0.3 });
  }
  s_bow(t, w) {
    const d = this.out(w);
    this.tone(d, t, { f: 330, f1: 205, type: 'triangle', dur: 0.16, gain: 0.32 });
    this.hiss(d, t + 0.01, { f: 2600, f1: 6500, q: 2, dur: 0.24, gain: 0.14, attack: 0.03 });
  }
  s_crossbow(t, w) {
    const d = this.out(w);
    this.tone(d, t, { f: 180, f1: 95, type: 'square', dur: 0.07, gain: 0.2 });
    this.hiss(d, t, { f: 1900, q: 1, dur: 0.04, gain: 0.4 });
    this.hiss(d, t + 0.01, { f: 3200, f1: 7000, q: 2, dur: 0.2, gain: 0.12, attack: 0.03 });
  }
  s_furnace(t, w) {
    const d = this.out(w);
    this.hiss(d, t, { f: 260, f1: 520, type: 'lowpass', dur: 1.3, gain: 0.22, attack: 0.5 });
    for (let i = 0; i < 3; i++) this.hiss(d, t + rnd(1.1), { f: rnd(2500, 4500), q: 4, dur: 0.03, gain: 0.1 }); // crackle
  }
  s_creak(t, w) {
    const d = this.out(w);
    for (let i = 0; i < 5; i++) this.tone(d, t + i * 0.15, { f: rnd(170, 210), f1: rnd(120, 150), type: 'sawtooth', dur: 0.12, gain: 0.035 });
    this.hiss(d, t, { f: 300, type: 'lowpass', dur: 1.0, gain: 0.06, attack: 0.4 }); // the stones turning
  }
  s_cleaver(t, w) {
    const d = this.out(w);
    this.tone(d, t, { f: 300, f1: 140, type: 'triangle', dur: 0.08, gain: 0.4 });
    this.hiss(d, t, { f: 3000, q: 1, dur: 0.03, gain: 0.28 });
  }
  s_scrape(t, w) {
    const d = this.out(w);
    this.hiss(d, t, { f: 900, f1: 1500, q: 3, dur: 0.4, gain: 0.14, attack: 0.1 });
  }
  s_deep(t, w) {
    // picks ringing somewhere down the adit
    const d = this.out(w, null, 0.6), p = rnd(0.85, 1.1);
    this.tone(d, t, { f: 1200 * p, type: 'triangle', dur: 0.08, gain: 0.1 });
    this.hiss(d, t, { f: 1500, q: 1, dur: 0.05, gain: 0.14 });
    this.tone(d, t, { f: 120, f1: 60, dur: 0.1, gain: 0.2 });
  }
  s_coin(t, w) {
    const d = this.out(w, null, 0.25);
    for (let i = 0; i < 3; i++) {
      const f = rnd(3800, 5200);
      this.tone(d, t + i * 0.07, { f, dur: 0.16, gain: 0.09 });
      this.tone(d, t + i * 0.07, { f: f * 1.48, dur: 0.1, gain: 0.05 });
    }
  }
  s_oink(t, w) {
    const d = this.out(w), n = 1 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const t0 = t + i * 0.2, p = rnd(150, 210);
      this.syllable(d, t0, { pitch: p, pitch1: p * 1.3, vowel: 'o', dur: 0.13, gain: 0.3, type: 'square' });
      this.hiss(d, t0, { f: 900, q: 3, dur: 0.12, gain: 0.1 });
    }
  }
  s_neigh(t, w) {
    const d = this.out(w);
    this.tone(d, t, { f: 1150, f1: 520, type: 'sawtooth', dur: 0.75, gain: 0.07, vib: 0.07, vibRate: 13, attack: 0.05 });
    this.syllable(d, t, { pitch: 620, pitch1: 300, vowel: 'e', dur: 0.75, gain: 0.2 });
    this.hiss(d, t + 0.8, { f: 700, q: 1, dur: 0.2, gain: 0.1, attack: 0.05 }); // a snort
  }
  s_chatter(t, w) {
    // a murmur of talk and a clunk of mugs from inside
    const d = this.out(w, null, 0.3);
    for (let i = 0; i < 4; i++) this.syllable(d, t + i * rnd(0.14, 0.22), { pitch: rnd(105, 190), vowel: pick(['a', 'o', 'e', 'u']), dur: rnd(0.1, 0.18), gain: 0.07 });
    if (Math.random() < 0.5) this.tone(d, t + rnd(0.6), { f: 700, f1: 480, type: 'triangle', dur: 0.05, gain: 0.12 });
  }
  s_splash(t, w) {
    const d = this.out(w);
    this.hiss(d, t, { f: 900, f1: 2800, q: 0.8, dur: 0.3, gain: 0.25, attack: 0.02 });
    this.tone(d, t, { f: 300, f1: 110, dur: 0.12, gain: 0.2 });
  }
  s_reel(t, w) {
    const d = this.out(w);
    for (let i = 0; i < 6; i++) this.tone(d, t + i * 0.045, { f: 2400, type: 'square', dur: 0.012, gain: 0.05 });
  }
  s_hoof(t, w) {
    const d = this.out(w), p = rnd(0.85, 1.2);
    this.tone(d, t, { f: 210 * p, f1: 120, dur: 0.05, gain: 0.3 });
    this.hiss(d, t, { f: 900 * p, f1: 500, q: 1.2, dur: 0.04, gain: 0.22 });
  }
  s_step(t, w) {
    this.hiss(this.out(w), t, { f: 500, type: 'lowpass', dur: 0.05, gain: 0.12 });
  }
  s_drop(t, w) {
    // goods set down on a floor
    const d = this.out(w);
    this.tone(d, t, { f: 170, f1: 80, dur: 0.1, gain: 0.3 });
    this.hiss(d, t, { f: 900, q: 0.8, dur: 0.06, gain: 0.16 });
  }
  s_door(t, w) {
    const d = this.out(w);
    this.tone(d, t, { f: 230, f1: 300, type: 'sawtooth', dur: 0.14, gain: 0.03 });
    this.tone(d, t + 0.16, { f: 150, f1: 70, type: 'triangle', dur: 0.08, gain: 0.26 });
  }
  s_place(t, w) {
    // a peg driven in: the plot is marked out
    const d = this.out(w, null, 0.2);
    this.s_hammer(t, w); this.s_hammer(t + 0.16, w);
    this.tone(d, t + 0.3, { f: midi(74), type: 'triangle', dur: 0.5, gain: 0.1 });
    this.tone(d, t + 0.3, { f: midi(81), type: 'triangle', dur: 0.5, gain: 0.07 });
  }
  s_roadPlan(t, w) {
    this.tone(this.out(w), t, { f: rnd(600, 700), f1: 420, type: 'triangle', dur: 0.05, gain: 0.14 });
  }
  s_click(t) {
    const d = this.out({ g: 1, pan: 0 });
    this.tone(d, t, { f: 880, f1: 660, type: 'triangle', dur: 0.045, gain: 0.12 });
  }
  s_error(t) {
    const d = this.out({ g: 1, pan: 0 });
    this.tone(d, t, { f: 220, f1: 160, type: 'square', dur: 0.13, gain: 0.07 });
  }
  s_fanfare(t, w) {
    // a building is finished: a rising horn call
    const d = this.out({ g: Math.max(0.5, w.g), pan: w.pan * 0.5 }, this.sfx, 0.35);
    [[62, 0, 0.16], [69, 0.16, 0.16], [74, 0.32, 0.16], [78, 0.48, 0.5]].forEach(([m, dt, dur]) => {
      this.tone(d, t + dt, { f: midi(m), type: 'sawtooth', dur, gain: 0.07, attack: 0.02, curve: 'flat' });
      this.tone(d, t + dt, { f: midi(m), type: 'triangle', dur, gain: 0.14, attack: 0.02, curve: 'flat' });
    });
    this.tone(d, t + 0.48, { f: midi(69), type: 'triangle', dur: 0.5, gain: 0.08, curve: 'flat' });
  }
  s_bell(t, w) {
    const d = this.out(w, null, 0.4);
    for (const [k, g, dur] of [[1, 0.2, 1.6], [2.0, 0.12, 1.2], [2.76, 0.08, 0.9], [5.4, 0.04, 0.5]]) this.tone(d, t, { f: 620 * k, dur, gain: g });
  }
  s_drum(t, w) {
    const d = this.out(w);
    for (const dt of [0, 0.22, 0.33, 0.44]) {
      this.tone(d, t + dt, { f: 150, f1: 70, dur: 0.14, gain: 0.4 });
      this.hiss(d, t + dt, { f: 2600, q: 0.6, dur: 0.04, gain: 0.14 });
    }
  }

  // Villager voices: wordless, cheerful syllables. `mood` picks the shape.
  s_voice(t, w, o) {
    if (this.voices > 3) return;
    this.voices++;
    setTimeout(() => this.voices--, 700);
    const d = this.out(w, null, 0.25), base = (o.pitch || rnd(112, 176)) * (o.deep ? 0.78 : 1);
    const S = (dt, vowel, k0, k1, dur, gain = 0.26) => this.syllable(d, t + dt, { pitch: base * k0, pitch1: base * k1, vowel, dur, gain });
    switch (o.mood) {
      case 'cheer': S(0, 'u', 1.1, 1.5, 0.16); S(0.15, 'ei', 1.6, 1.25, 0.4, 0.3); break; // "hoo-ray!"
      case 'hup': S(0, 'a', 1.25, 1.0, 0.12, 0.34); break;
      case 'oof': S(0, 'o', 1.15, 0.62, 0.24, 0.32); break; // knocked flat
      case 'charge': S(0, 'a', 1.0, 1.35, 0.34, 0.3); break; // a yell going in
      case 'heave': S(0, 'o', 0.9, 1.05, 0.14); S(0.2, 'a', 1.2, 0.85, 0.16, 0.3); break; // "hey-ho"
      case 'yes': S(0, 'a', 1.0, 1.1, 0.11); S(0.14, 'i', 1.3, 1.2, 0.13); break; // "aye!"
      case 'hm': S(0, 'u', 1.0, 0.92, 0.12, 0.2); S(0.17, 'u', 1.12, 1.25, 0.16, 0.2); break; // "hm-hm?"
      case 'no': S(0, 'o', 1.1, 0.95, 0.14); S(0.17, 'o', 0.9, 0.78, 0.2); break; // "oh no"
      case 'whistle':
        for (const [dt, m] of [[0, 84], [0.16, 88], [0.32, 86], [0.5, 91]]) this.tone(d, t + dt, { f: midi(m), dur: 0.14, gain: 0.05, vib: 0.01, attack: 0.02, curve: 'flat' });
        break;
      default: S(0, pick(['a', 'o', 'e']), 1.05, 0.95, 0.13); S(0.16, pick(['a', 'i', 'o']), 1.15, 1.0, 0.15);
    }
  }
  say(mood, x, z, o = {}) { this.play('voice', x, z, { ...o, mood }); }

  // ------------------------------------------------------------- ambience ----

  chirp(t, where) {
    // a little songbird phrase: quick upward and downward slides
    const d = this.out(where, this.ambient, 0.3), base = rnd(2600, 4600), n = 2 + ((Math.random() * 5) | 0), kind = (Math.random() * 3) | 0;
    for (let i = 0; i < n; i++) {
      const t0 = t + i * (kind === 2 ? 0.07 : 0.12), f = base * (1 + (kind === 1 ? i * 0.06 : (i % 2) * 0.18));
      this.tone(d, t0, { f, f1: f * (kind === 0 ? 1.35 : 0.8), dur: kind === 2 ? 0.045 : 0.08, gain: 0.05, attack: 0.008 });
    }
  }
  gull(t, where) {
    const d = this.out(where, this.ambient, 0.35);
    for (let i = 0; i < 2 + ((Math.random() * 3) | 0); i++) {
      const t0 = t + i * 0.34;
      this.tone(d, t0, { f: 1500, f1: 950, type: 'sawtooth', dur: 0.26, gain: 0.018, attack: 0.03, vib: 0.03, vibRate: 22 });
      this.syllable(d, t0, { pitch: 1250, pitch1: 800, vowel: 'a', dur: 0.26, gain: 0.07 });
    }
  }
  crickets(t) {
    const d = this.out({ g: 1, pan: rnd(-0.7, 0.7) }, this.ambient), f = rnd(4100, 4900);
    for (let i = 0; i < 14; i++) this.tone(d, t + i * 0.052, { f, dur: 0.028, gain: 0.012, attack: 0.004 });
  }
  owl(t) {
    const d = this.out({ g: 1, pan: rnd(-0.8, 0.8) }, this.ambient, 0.6);
    for (const [dt, dur] of [[0, 0.22], [0.36, 0.12], [0.52, 0.5]]) this.tone(d, t + dt, { f: 392, f1: 360, dur, gain: 0.06, attack: 0.04, curve: 'flat' });
  }

  // --------------------------------------------------------------- music ----

  // One note of piece `s` at time t. s.dry goes straight to the music bus, s.air to the bus and the room.
  note(ev, t, s) {
    const q = s.q, night = s.night, m = s.dry, f = midi(ev.m), dur = (ev.len || 1) * q;
    if (ev.kind === 'lute') {
      // a plucked string: bright at the attack, mellowing as it rings
      const ctx = this.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2.002;
      fl.type = 'lowpass'; fl.Q.value = 1.5;
      fl.frequency.setValueAtTime(f * 7, t); fl.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.28);
      const v = 0.085 * (ev.v || 1) * (night ? 0.8 : 1);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.5, dur * 1.6));
      o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(s.air);
      o.start(t); o2.start(t); o.stop(t + dur * 1.7 + 0.6); o2.stop(t + dur * 1.7 + 0.6);
    } else if (ev.kind === 'flute') {
      // a wooden flute: a pure tone with a breath of air and a late vibrato
      const d = this.ctx.createGain(); d.gain.value = night ? 0.55 : 1; d.connect(s.air);
      this.tone(d, t, { f, dur, gain: 0.085, attack: 0.045, curve: 'flat', vib: dur > q * 1.8 ? 0.006 : 0, vibRate: 5.2 });
      this.tone(d, t, { f: f * 2, dur, gain: 0.014, attack: 0.05, curve: 'flat' });
      this.hiss(d, t, { f: f * 2.2, q: 1.4, dur: Math.min(dur, 0.12), gain: 0.02, attack: 0.02 });
    } else if (ev.kind === 'bass') {
      this.tone(m, t, { f, type: 'triangle', dur, gain: night ? 0.05 : 0.07, attack: 0.03, curve: 'flat' });
    } else if (ev.kind === 'viol') {
      // a bass viol: a soft bow stroke that eases off, the fundamental with enough overtone to carry on small speakers
      const ctx = this.ctx, g = ctx.createGain(), v = VIOL * (ev.v || 1) * (night ? 0.6 : 1);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.06);
      g.gain.exponentialRampToValueAtTime(v * 0.6, t + dur * 0.85); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.09);
      for (const [k, a] of [[1, 1], [2, 0.4], [3, 0.18]]) {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.frequency.value = f * k; og.gain.value = a;
        o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.12);
      }
      g.connect(m);
    } else if (ev.kind === 'drum') {
      this.tone(m, t, { f: 120, f1: 62, dur: 0.2, gain: 0.2 });
      this.hiss(m, t, { f: 700, type: 'lowpass', dur: 0.06, gain: 0.08 });
    } else if (ev.kind === 'tick') {
      this.tone(m, t, { f: 240, f1: 170, type: 'triangle', dur: 0.07, gain: 0.09 });
    } else if (ev.kind === 'shake') {
      this.hiss(m, t, { f: 6500, q: 1.2, dur: 0.06, gain: 0.03 });
    }
  }

  // A piece of music: its notes in order, when it begins (t0), its pace (q, one quaver) and its own way out
  // to the speakers, so that it can be faded away under the piece that follows.
  piece(night, t0) {
    const ctx = this.ctx, dry = ctx.createGain(), air = ctx.createGain();
    dry.connect(this.music);
    air.connect(this.music); air.connect(this.musicSend);
    return { ...arrange(night, this.pieces++), i: 0, t0, q: night ? 0.36 : 0.215 + Math.random() * 0.02, night, dry, air };
  }

  // Let a piece go. With a fade (a time constant, seconds) whatever it still has queued dies away from `at`;
  // without one its last notes are left to ring.
  retire(s, at, fade) {
    if (fade) for (const g of [s.dry, s.air]) { g.gain.setValueAtTime(1, at); g.gain.setTargetAtTime(0, at, fade); }
    this.old.push({ s, until: at + 8 });
  }

  // Keeps LOOKAHEAD seconds of music queued on the audio clock, one piece leading straight into the next.
  // Called every frame and from a timer; how often or how unevenly does not matter, as each note is given its
  // own exact time and the queue is only ever topped up.
  updateMusic() {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.old.length) this.old = this.old.filter((o) => now < o.until || (o.s.dry.disconnect(), o.s.air.disconnect(), false));
    let s = this.song;
    if (!this.musicOn) { if (s) { this.retire(s, now, 0.2); this.song = null; } return; }
    if (!s) s = this.song = this.piece(this.night, now + 0.3);
    else if (s.night !== this.night) {
      // day has turned to night, or back: play to the next bar line, ease off, and lead straight into the other piece
      // (a piece that has not begun yet simply gives up its place)
      const bar = 6 * s.q, at = s.t0 > now ? s.t0 : s.t0 + Math.ceil((now + 0.7 - s.t0) / bar) * bar;
      this.retire(s, at - 0.5, 0.13);
      s = this.song = this.piece(this.night, at);
    }
    // If nothing called this for longer than the look-ahead (the machine slept, the page was frozen) the next
    // note is overdue. Pick the tune up where it stopped rather than cram what was missed into one chord.
    const due = s.t0 + s.ev[s.i].t * s.q;
    if (due < now + 0.05) s.t0 += now + 0.05 - due;
    for (;;) {
      for (; s.i < s.ev.length; s.i++) {
        const e = s.ev[s.i], t = s.t0 + e.t * s.q;
        if (t >= now + LOOKAHEAD) return;
        this.note(e, t, s);
      }
      // all of it is queued: the next piece begins on this one's last bar line
      const end = s.t0 + s.length * s.q;
      this.retire(s, end, 0);
      s = this.song = this.piece(this.night, end);
    }
  }

  // ---------------------------------------------------------------- update ----

  // cam: { tx, tz, yaw, dist }; world for the working buildings; `shore` = how near the camera is to water (0..1)
  update(dt, cam, world, { night = false, shore = 0, paused = false } = {}) {
    this.night = night; // the music follows at its next bar line
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.ear.x = cam.tx; this.ear.z = cam.tz; this.ear.yaw = cam.yaw; this.ear.dist = cam.dist;
    const now = this.ctx.currentTime, T = this.timers, close = clamp(34 / cam.dist, 0.4, 1.6);

    // beds
    const swell = 0.75 + 0.25 * Math.sin(now * 0.9) + 0.12 * Math.sin(now * 2.3);
    this.amb.sea.g.gain.setTargetAtTime(shore * 0.22 * swell * close, now, 0.3);
    this.amb.sea.f.frequency.setTargetAtTime(420 + 380 * swell, now, 0.4);
    this.amb.wind.g.gain.setTargetAtTime((0.05 + 0.04 * Math.sin(now * 0.23) + 0.03 * Math.sin(now * 0.61)) * (night ? 0.7 : 1), now, 0.6);
    this.amb.wind.f.frequency.setTargetAtTime(700 + 500 * (0.5 + 0.5 * Math.sin(now * 0.17)), now, 0.8);

    // creatures
    if (!night) {
      if ((T.bird -= dt) <= 0) { T.bird = rnd(1.2, 5.5); this.chirp(now + 0.02, { g: rnd(0.4, 1) * close, pan: rnd(-0.9, 0.9) }); }
      if (shore > 0.15 && (T.gull -= dt) <= 0) { T.gull = rnd(7, 18); this.gull(now + 0.02, { g: shore * rnd(0.5, 1), pan: rnd(-0.8, 0.8) }); }
    } else {
      if ((T.cricket -= dt) <= 0) { T.cricket = rnd(0.9, 2.2); this.crickets(now + 0.02); }
      if ((T.owl -= dt) <= 0) { T.owl = rnd(14, 34); this.owl(now + 0.02); }
    }

    // workshops with someone busy inside
    if (!paused && this.on) for (const b of world.buildings) {
      const ws = WORK_SOUNDS[b.type];
      if (!ws || b.state !== 'done' || !b.active) continue;
      if (b.station && b.worker && !b.worker.hidden) continue; // out at the bench: the blows themselves are heard
      let left = this.bTimers.get(b.id) ?? rnd(ws[1]);
      if ((left -= dt) <= 0) { left = ws[1] * rnd(0.8, 1.3); this.play(ws[0], b.cx, b.cz, { gain: 0.7 }); }
      this.bTimers.set(b.id, left);
    }
    this.updateMusic();
  }
}
