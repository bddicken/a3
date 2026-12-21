// Every sound and tune in the game, synthesised with the Web Audio API. This used to run in the game itself, a
// handful of oscillators and filters built afresh for every axe blow and every note; now it runs once, here, and
// the game plays the recordings (src/audio.js). `npm run bake:audio` (tools/bake-audio.mjs) opens this page in a
// headless browser, asks it for each recording in turn and writes them out as public/audio/*.m4a.
//
// To change a sound, change it here and bake again.

import { dragonSounds } from './dragons.js';

export const RATE = 48000;

const midi = (m) => 440 * 2 ** ((m - 69) / 12);
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// 'D5', 'F#4', 'Bb3' -> midi number
const n2m = (s) => {
  const m = /^([A-G])([#b]?)(\d)$/.exec(s);
  return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1);
};

// The same numbers every time a thing is baked, whatever is baked before it: each recording has its own run of them.
function seeded(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Two seconds of white noise, reused by everything that hisses, thuds or splashes; and the room: a short bright
// one, for the music and the voices (one side of it for the effects, which are recorded on one channel).
const NOISE = (() => { const r = seeded('noise'), d = new Float32Array(RATE * 2); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; return d; })();
const ROOM = [0, 1].map((c) => {
  const r = seeded('room' + c), len = Math.floor(RATE * 1.3), d = new Float32Array(len);
  for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * (1 - i / len) ** 2.6;
  return d;
});
const ROOM_TAIL = 1.35;
const WET = 0.22; // how loud the room comes back

// ---------------------------------------------------------------- bench ----
// What the sounds are made with, on one context: an enveloped oscillator, a burst of filtered noise, a sung
// syllable, and a way out (dry, with a share sent to the room).
class Bench {
  constructor(ctx, rng) {
    this.ctx = ctx; this.rng = rng;
    const nb = (this.noiseBuf = ctx.createBuffer(1, NOISE.length, RATE));
    nb.copyToChannel(NOISE, 0);
    this.room = null;
  }
  rnd(a = 1, b) { return b === undefined ? this.rng() * a : a + this.rng() * (b - a); }
  pick(list) { return list[(this.rng() * list.length) | 0]; }

  // into the room: `node` is heard there as loud as it comes
  toRoom(node) {
    const ctx = this.ctx;
    if (!this.room) {
      const ch = ctx.destination.channelCount, ir = ctx.createBuffer(ch, ROOM[0].length, RATE);
      for (let c = 0; c < ch; c++) ir.copyToChannel(ROOM[c], c);
      this.room = ctx.createConvolver(); this.room.buffer = ir;
      const wet = ctx.createGain(); wet.gain.value = WET;
      this.room.connect(wet).connect(ctx.destination);
    }
    node.connect(this.room);
  }

  // a way out for one sound: straight to the recording, and `wet` of it by way of the room
  out(wet = 0) {
    const g = this.ctx.createGain();
    g.connect(this.ctx.destination);
    if (wet) { const w = this.ctx.createGain(); w.gain.value = wet; g.connect(w); this.toRoom(w); }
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
    s.start(t, this.rng() * 1.5, dur + 0.05);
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
}

// --------------------------------------------------------------- sounds ----
// Each: how many takes are recorded (`n`: the game picks one at random), how long the sound runs before the room's
// tail (`len`), how much of it goes to the room (`wet`), and `make(S, t, d)`, which plays it on bench S at time t
// into the way out d. Where the game used to pitch a sound a little differently every time, the takes are recorded
// at the middle pitch (`p`) and `rate` is how far the game may play them slow or fast.
const hammer = (S, t, d, p) => {
  S.tone(d, t, { f: 520 * p, f1: 330 * p, type: 'triangle', dur: 0.08, gain: 0.42 });
  S.tone(d, t, { f: 1240 * p, dur: 0.035, gain: 0.14 });
  S.hiss(d, t, { f: 2100, q: 1, dur: 0.035, gain: 0.3 });
};
const SOUNDS = {
  chop: { n: 3, len: 0.2, rate: [0.88, 1.14], make(S, t, d) {
    S.hiss(d, t, { f: 1500, f1: 380, q: 1.4, dur: 0.11, gain: 0.55 });
    S.tone(d, t, { f: 190, f1: 85, dur: 0.14, gain: 0.5 });
    S.tone(d, t, { f: 640, f1: 420, type: 'triangle', dur: 0.05, gain: 0.18 });
  } },
  limb: { n: 2, len: 0.25, rate: [0.88, 1.12], make(S, t, d) {
    const p = 1.25;
    S.hiss(d, t, { f: 2300 * p, f1: 800, q: 1.2, dur: 0.07, gain: 0.3 });
    S.tone(d, t, { f: 300 * p, f1: 160, dur: 0.08, gain: 0.22 });
    S.hiss(d, t + 0.02, { f: 5200, q: 0.6, dur: 0.16, gain: 0.07 }); // leaves
  } },
  // the trunk groans over, then the crown comes down through the branches
  creakFall: { n: 3, len: 1.6, make(S, t, d) {
    for (let i = 0; i < 7; i++) S.tone(d, t + i * 0.13 + S.rnd(0.03), { f: S.rnd(95, 150) - i * 6, f1: S.rnd(60, 80), type: 'sawtooth', dur: 0.1, gain: 0.07 + i * 0.012 });
    S.hiss(d, t + 0.5, { f: 3800, f1: 900, q: 0.5, dur: 1.0, gain: 0.16, attack: 0.5 });
  } },
  // a war horn: two long notes, the second a fifth above the first
  horn: { n: 1, len: 2.55, make(S, t, d) {
    for (const [at, f, dur] of [[0, 147, 0.9], [0.95, 220, 1.5]]) {
      S.tone(d, t + at, { f: f * 0.97, f1: f, type: 'sawtooth', dur, gain: 0.2 });
      S.tone(d, t + at, { f: f * 2.01, f1: f * 2, type: 'triangle', dur, gain: 0.12 });
      S.hiss(d, t + at, { f: f * 4, q: 2, dur: dur * 0.8, gain: 0.05, attack: 0.1 });
    }
  } },
  crash: { n: 3, len: 0.85, make(S, t, d) {
    S.hiss(d, t, { f: 420, f1: 120, type: 'lowpass', dur: 0.55, gain: 0.8 });
    S.tone(d, t, { f: 85, f1: 38, dur: 0.4, gain: 0.7 });
    S.hiss(d, t + 0.03, { f: 4200, f1: 1500, q: 0.5, dur: 0.7, gain: 0.22 });
    for (let i = 0; i < 4; i++) S.hiss(d, t + 0.08 + i * 0.07, { f: S.rnd(900, 2200), q: 3, dur: 0.05, gain: 0.2 }); // snapping twigs
  } },
  // a catapult's stone come home: the crack of it, the thud that goes through the ground, and what it broke off
  // rattling down the wall after
  boulder: { n: 3, len: 1.45, wet: 0.3, rate: [0.9, 1.08], make(S, t, d) {
    S.hiss(d, t, { f: 3400, f1: 900, q: 0.7, dur: 0.07, gain: 0.9, attack: 0.001 });
    S.tone(d, t, { f: 190, f1: 70, type: 'triangle', dur: 0.12, gain: 0.7, attack: 0.001 });
    S.tone(d, t, { f: 74, f1: 30, dur: 0.62, gain: 0.95 });
    S.hiss(d, t, { f: 540, f1: 90, type: 'lowpass', dur: 0.7, gain: 0.85, rate: 0.5 });
    S.hiss(d, t + 0.04, { f: 2400, f1: 700, q: 0.5, dur: 0.5, gain: 0.24, rate: 0.7 }); // grit thrown wide
    let at = 0.12;
    for (let i = 0; i < 9; i++) {
      at += S.rnd(0.04, 0.09) * (1 + i * 0.22);
      const f = S.rnd(240, 900), g = 1 - i / 12;
      S.tone(d, t + at, { f, f1: f * 0.6, type: 'triangle', dur: 0.05, gain: 0.26 * g });
      S.hiss(d, t + at, { f: S.rnd(1500, 3200), q: 1.5, dur: 0.035, gain: 0.22 * g });
    }
  } },
  // a wall, a tower or a house coming down: it cracks, goes with a roar, the big pieces land one after another, and
  // the last of it rattles to rest
  collapse: { n: 2, len: 2.9, wet: 0.3, rate: [0.86, 1.12], make(S, t, d) {
    for (let i = 0; i < 3; i++) {
      const at = S.rnd(0.3);
      S.hiss(d, t + at, { f: S.rnd(1800, 3600), q: 2, dur: 0.05, gain: 0.5, attack: 0.001 });
      S.tone(d, t + at, { f: S.rnd(140, 220), f1: 80, type: 'sawtooth', dur: 0.07, gain: 0.2 });
    }
    S.hiss(d, t + 0.15, { f: 180, f1: 420, type: 'lowpass', dur: 0.9, gain: 0.8, attack: 0.45, rate: 0.25 });
    S.hiss(d, t + 0.6, { f: 480, f1: 90, type: 'lowpass', dur: 1.9, gain: 1.0, attack: 0.25, rate: 0.25 });
    S.tone(d, t + 0.55, { f: 58, f1: 28, dur: 1.5, gain: 0.8, attack: 0.2 });
    for (let i = 0; i < 5; i++) {
      const at = 0.5 + i * 0.22 + S.rnd(0.1);
      S.tone(d, t + at, { f: S.rnd(70, 110), f1: 36, dur: 0.32, gain: 0.7 - i * 0.08 });
      S.hiss(d, t + at, { f: 700, f1: 200, type: 'lowpass', dur: 0.2, gain: 0.5 });
    }
    for (const at of [0.4, 1.1]) S.hiss(d, t + at, { f: 3600, f1: 1100, q: 0.5, dur: 0.95, gain: 0.18, attack: 0.3, rate: 0.5 }); // grit and dust
    let at = 0.45;
    for (let i = 0; i < 22; i++) {
      at += S.rnd(0.03, 0.07) * (1 + i * 0.09);
      const f = S.rnd(220, 1100), g = 1 - i / 30;
      S.tone(d, t + at, { f, f1: f * 0.6, type: 'triangle', dur: 0.045, gain: 0.28 * g });
      S.hiss(d, t + at, { f: S.rnd(1500, 3400), q: 1.5, dur: 0.03, gain: 0.2 * g });
    }
  } },
  pick: { n: 3, len: 0.35, rate: [0.9, 1.15], make(S, t, d) {
    S.tone(d, t, { f: 1750, type: 'triangle', dur: 0.09, gain: 0.26 });
    S.tone(d, t, { f: 2840, dur: 0.06, gain: 0.14 });
    S.hiss(d, t, { f: 3400, q: 0.9, dur: 0.06, gain: 0.4 });
    S.tone(d, t, { f: 150, f1: 70, dur: 0.09, gain: 0.3 });
    S.hiss(d, t + 0.06, { f: 1700, q: 0.7, dur: 0.22, gain: 0.07 }); // falling grit
  } },
  hammer: { n: 3, len: 0.15, rate: [0.9, 1.12], make(S, t, d) { hammer(S, t, d, 1); } },
  pave: { n: 2, len: 0.15, rate: [0.9, 1.1], make(S, t, d) {
    S.tone(d, t, { f: 240, f1: 120, dur: 0.09, gain: 0.45 });
    S.hiss(d, t, { f: 2600, q: 1.5, dur: 0.04, gain: 0.25 });
    S.tone(d, t, { f: 1500, type: 'triangle', dur: 0.035, gain: 0.08 });
  } },
  scythe: { n: 2, len: 0.4, make(S, t, d) {
    S.hiss(d, t, { f: 1400, f1: 5200, q: 1.6, dur: 0.2, gain: 0.26, attack: 0.07 });
    S.hiss(d, t + 0.16, { f: 4800, f1: 1800, q: 1, dur: 0.16, gain: 0.14 });
  } },
  dig: { n: 2, len: 0.2, make(S, t, d) {
    S.hiss(d, t, { f: 700, f1: 240, type: 'lowpass', dur: 0.14, gain: 0.4 });
    S.tone(d, t, { f: 110, f1: 60, dur: 0.1, gain: 0.3 });
  } },
  // push and pull through green timber
  saw: { n: 2, len: 0.75, make(S, t, d) {
    for (let i = 0; i < 2; i++) {
      const t0 = t + i * 0.36;
      S.hiss(d, t0, { f: i ? 1500 : 2000, f1: i ? 2100 : 1400, q: 2.4, dur: 0.3, gain: 0.22, attack: 0.05 });
      S.tone(d, t0, { f: i ? 150 : 190, type: 'sawtooth', dur: 0.28, gain: 0.03, attack: 0.05 });
    }
  } },
  tap: { n: 3, len: 0.5, make(S, t, d) {
    for (let i = 0; i < 3; i++) {
      const p = S.rnd(0.95, 1.08);
      S.tone(d, t + i * 0.19, { f: 760 * p, f1: 520, type: 'triangle', dur: 0.05, gain: 0.26 });
      S.hiss(d, t + i * 0.19, { f: 2600, q: 1, dur: 0.03, gain: 0.16 });
    }
  } },
  anvil: { n: 2, len: 0.55, wet: 0.2, rate: [0.96, 1.05], make(S, t, d) {
    for (const [f, g, dur] of [[1180, 0.2, 0.5], [1930, 0.14, 0.4], [2760, 0.1, 0.3], [4100, 0.06, 0.2]]) S.tone(d, t, { f, dur, gain: g });
    S.hiss(d, t, { f: 5200, q: 0.8, dur: 0.03, gain: 0.35 });
    S.tone(d, t, { f: 210, f1: 110, dur: 0.06, gain: 0.25 });
    S.tone(d, t + 0.17, { f: 1930, dur: 0.14, gain: 0.06 }); // the light bounce of the hammer on the anvil's face
  } },
  clash: { n: 3, len: 0.35, wet: 0.15, rate: [0.85, 1.25], make(S, t, d) {
    for (const [f, g, dur] of [[1620, 0.2, 0.3], [2480, 0.16, 0.24], [3870, 0.1, 0.18], [5300, 0.06, 0.12]]) S.tone(d, t, { f, dur, gain: g, type: 'triangle' });
    S.hiss(d, t, { f: 6200, q: 0.7, dur: 0.05, gain: 0.4 });
  } },
  // a blow landing on a wooden shield
  thunk: { n: 2, len: 0.15, rate: [0.9, 1.15], make(S, t, d) {
    S.tone(d, t, { f: 260, f1: 120, type: 'triangle', dur: 0.1, gain: 0.5 });
    S.hiss(d, t, { f: 1400, q: 1, dur: 0.05, gain: 0.3 });
  } },
  bow: { n: 2, len: 0.3, make(S, t, d) {
    S.tone(d, t, { f: 330, f1: 205, type: 'triangle', dur: 0.16, gain: 0.32 });
    S.hiss(d, t + 0.01, { f: 2600, f1: 6500, q: 2, dur: 0.24, gain: 0.14, attack: 0.03 });
  } },
  crossbow: { n: 2, len: 0.3, make(S, t, d) {
    S.tone(d, t, { f: 180, f1: 95, type: 'square', dur: 0.07, gain: 0.2 });
    S.hiss(d, t, { f: 1900, q: 1, dur: 0.04, gain: 0.4 });
    S.hiss(d, t + 0.01, { f: 3200, f1: 7000, q: 2, dur: 0.2, gain: 0.12, attack: 0.03 });
  } },
  furnace: { n: 3, len: 1.4, make(S, t, d) {
    S.hiss(d, t, { f: 260, f1: 520, type: 'lowpass', dur: 1.3, gain: 0.22, attack: 0.5 });
    for (let i = 0; i < 3; i++) S.hiss(d, t + S.rnd(1.1), { f: S.rnd(2500, 4500), q: 4, dur: 0.03, gain: 0.1 }); // crackle
  } },
  creak: { n: 3, len: 1.1, make(S, t, d) {
    for (let i = 0; i < 5; i++) S.tone(d, t + i * 0.15, { f: S.rnd(170, 210), f1: S.rnd(120, 150), type: 'sawtooth', dur: 0.12, gain: 0.035 });
    S.hiss(d, t, { f: 300, type: 'lowpass', dur: 1.0, gain: 0.06, attack: 0.4 }); // the stones turning
  } },
  cleaver: { n: 2, len: 0.15, make(S, t, d) {
    S.tone(d, t, { f: 300, f1: 140, type: 'triangle', dur: 0.08, gain: 0.4 });
    S.hiss(d, t, { f: 3000, q: 1, dur: 0.03, gain: 0.28 });
  } },
  scrape: { n: 2, len: 0.45, make(S, t, d) { S.hiss(d, t, { f: 900, f1: 1500, q: 3, dur: 0.4, gain: 0.14, attack: 0.1 }); } },
  // picks ringing somewhere down the adit
  deep: { n: 2, len: 0.2, wet: 0.6, rate: [0.85, 1.1], make(S, t, d) {
    S.tone(d, t, { f: 1200, type: 'triangle', dur: 0.08, gain: 0.1 });
    S.hiss(d, t, { f: 1500, q: 1, dur: 0.05, gain: 0.14 });
    S.tone(d, t, { f: 120, f1: 60, dur: 0.1, gain: 0.2 });
  } },
  coin: { n: 4, len: 0.4, wet: 0.25, make(S, t, d) {
    for (let i = 0; i < 3; i++) {
      const f = S.rnd(3800, 5200);
      S.tone(d, t + i * 0.07, { f, dur: 0.16, gain: 0.09 });
      S.tone(d, t + i * 0.07, { f: f * 1.48, dur: 0.1, gain: 0.05 });
    }
  } },
  oink: { n: 5, len: 0.62, make(S, t, d, take) {
    const n = 1 + (take % 3);
    for (let i = 0; i < n; i++) {
      const t0 = t + i * 0.2, p = S.rnd(150, 210);
      S.syllable(d, t0, { pitch: p, pitch1: p * 1.3, vowel: 'o', dur: 0.13, gain: 0.3, type: 'square' });
      S.hiss(d, t0, { f: 900, q: 3, dur: 0.12, gain: 0.1 });
    }
  } },
  neigh: { n: 2, len: 1.1, make(S, t, d) {
    S.tone(d, t, { f: 1150, f1: 520, type: 'sawtooth', dur: 0.75, gain: 0.07, vib: 0.07, vibRate: 13, attack: 0.05 });
    S.syllable(d, t, { pitch: 620, pitch1: 300, vowel: 'e', dur: 0.75, gain: 0.2 });
    S.hiss(d, t + 0.8, { f: 700, q: 1, dur: 0.2, gain: 0.1, attack: 0.05 }); // a snort
  } },
  // a murmur of talk and a clunk of mugs from inside
  chatter: { n: 6, len: 0.95, wet: 0.3, make(S, t, d, take) {
    for (let i = 0; i < 4; i++) S.syllable(d, t + i * S.rnd(0.14, 0.22), { pitch: S.rnd(105, 190), vowel: S.pick(['a', 'o', 'e', 'u']), dur: S.rnd(0.1, 0.18), gain: 0.07 });
    if (take % 2) S.tone(d, t + S.rnd(0.6), { f: 700, f1: 480, type: 'triangle', dur: 0.05, gain: 0.12 });
  } },
  splash: { n: 2, len: 0.35, make(S, t, d) {
    S.hiss(d, t, { f: 900, f1: 2800, q: 0.8, dur: 0.3, gain: 0.25, attack: 0.02 });
    S.tone(d, t, { f: 300, f1: 110, dur: 0.12, gain: 0.2 });
  } },
  reel: { n: 1, len: 0.3, make(S, t, d) { for (let i = 0; i < 6; i++) S.tone(d, t + i * 0.045, { f: 2400, type: 'square', dur: 0.012, gain: 0.05 }); } },
  hoof: { n: 3, len: 0.1, rate: [0.85, 1.2], make(S, t, d) {
    S.tone(d, t, { f: 210, f1: 120, dur: 0.05, gain: 0.3 });
    S.hiss(d, t, { f: 900, f1: 500, q: 1.2, dur: 0.04, gain: 0.22 });
  } },
  step: { n: 3, len: 0.1, make(S, t, d) { S.hiss(d, t, { f: 500, type: 'lowpass', dur: 0.05, gain: 0.12 }); } },
  // goods set down on a floor
  drop: { n: 2, len: 0.15, make(S, t, d) {
    S.tone(d, t, { f: 170, f1: 80, dur: 0.1, gain: 0.3 });
    S.hiss(d, t, { f: 900, q: 0.8, dur: 0.06, gain: 0.16 });
  } },
  door: { n: 1, len: 0.3, make(S, t, d) {
    S.tone(d, t, { f: 230, f1: 300, type: 'sawtooth', dur: 0.14, gain: 0.03 });
    S.tone(d, t + 0.16, { f: 150, f1: 70, type: 'triangle', dur: 0.08, gain: 0.26 });
  } },
  // a peg driven in: the plot is marked out (the two blows are dry; the chime after them rings in the room)
  place: { n: 3, len: 0.85, wet: 0.2, own: true, make(S, t) {
    const dry = S.out(), d = S.out(0.2);
    hammer(S, t, dry, S.rnd(0.9, 1.12)); hammer(S, t + 0.16, dry, S.rnd(0.9, 1.12));
    S.tone(d, t + 0.3, { f: midi(74), type: 'triangle', dur: 0.5, gain: 0.1 });
    S.tone(d, t + 0.3, { f: midi(81), type: 'triangle', dur: 0.5, gain: 0.07 });
  } },
  roadPlan: { n: 1, len: 0.1, rate: [0.92, 1.08], make(S, t, d) { S.tone(d, t, { f: 650, f1: 420, type: 'triangle', dur: 0.05, gain: 0.14 }); } },
  click: { n: 1, len: 0.1, make(S, t, d) { S.tone(d, t, { f: 880, f1: 660, type: 'triangle', dur: 0.045, gain: 0.12 }); } },
  error: { n: 1, len: 0.2, make(S, t, d) { S.tone(d, t, { f: 220, f1: 160, type: 'square', dur: 0.13, gain: 0.07 }); } },
  // a building is finished: a rising horn call
  fanfare: { n: 1, len: 1.05, wet: 0.35, make(S, t, d) {
    [[62, 0, 0.16], [69, 0.16, 0.16], [74, 0.32, 0.16], [78, 0.48, 0.5]].forEach(([m, dt, dur]) => {
      S.tone(d, t + dt, { f: midi(m), type: 'sawtooth', dur, gain: 0.07, attack: 0.02, curve: 'flat' });
      S.tone(d, t + dt, { f: midi(m), type: 'triangle', dur, gain: 0.14, attack: 0.02, curve: 'flat' });
    });
    S.tone(d, t + 0.48, { f: midi(69), type: 'triangle', dur: 0.5, gain: 0.08, curve: 'flat' });
  } },
  bell: { n: 1, len: 1.7, wet: 0.4, make(S, t, d) {
    for (const [k, g, dur] of [[1, 0.2, 1.6], [2.0, 0.12, 1.2], [2.76, 0.08, 0.9], [5.4, 0.04, 0.5]]) S.tone(d, t, { f: 620 * k, dur, gain: g });
  } },
  drum: { n: 1, len: 0.65, make(S, t, d) {
    for (const dt of [0, 0.22, 0.33, 0.44]) {
      S.tone(d, t + dt, { f: 150, f1: 70, dur: 0.14, gain: 0.4 });
      S.hiss(d, t + dt, { f: 2600, q: 0.6, dur: 0.04, gain: 0.14 });
    }
  } },

  // ----- the creatures of the place
  // a little songbird phrase: quick upward and downward slides
  chirp: { n: 10, len: 0.9, wet: 0.3, rate: [0.94, 1.06], make(S, t, d, take) {
    const base = S.rnd(2600, 4600), n = 2 + ((S.rng() * 5) | 0), kind = take % 3;
    for (let i = 0; i < n; i++) {
      const t0 = t + i * (kind === 2 ? 0.07 : 0.12), f = base * (1 + (kind === 1 ? i * 0.06 : (i % 2) * 0.18));
      S.tone(d, t0, { f, f1: f * (kind === 0 ? 1.35 : 0.8), dur: kind === 2 ? 0.045 : 0.08, gain: 0.05, attack: 0.008 });
    }
  } },
  gull: { n: 3, len: 1.7, wet: 0.35, make(S, t, d, take) {
    for (let i = 0; i < 2 + take; i++) {
      const t0 = t + i * 0.34;
      S.tone(d, t0, { f: 1500, f1: 950, type: 'sawtooth', dur: 0.26, gain: 0.018, attack: 0.03, vib: 0.03, vibRate: 22 });
      S.syllable(d, t0, { pitch: 1250, pitch1: 800, vowel: 'a', dur: 0.26, gain: 0.07 });
    }
  } },
  crickets: { n: 1, len: 0.8, rate: [0.91, 1.09], make(S, t, d) { for (let i = 0; i < 14; i++) S.tone(d, t + i * 0.052, { f: 4500, dur: 0.028, gain: 0.012, attack: 0.004 }); } },
  owl: { n: 1, len: 1.1, wet: 0.6, make(S, t, d) {
    for (const [dt, dur] of [[0, 0.22], [0.36, 0.12], [0.52, 0.5]]) S.tone(d, t + dt, { f: 392, f1: 360, dur, gain: 0.06, attack: 0.04, curve: 'flat' });
  } },
};

// Villager voices: wordless, cheerful syllables. Each mood is recorded at two pitches, a low voice and a high
// one, and again a fifth or so down for the soldiers (`deep`); the game plays them a little slow or fast, which
// between them covers every pitch a voice used to be given (112 to 176, or 0.78 of that).
const VOICE_PITCH = [126, 158], VOICE_RATE = [0.89, 1.115], DEEP = 0.78;
const MOODS = {
  cheer: [0.6, (S) => { S(0, 'u', 1.1, 1.5, 0.16); S(0.15, 'ei', 1.6, 1.25, 0.4, 0.3); }], // "hoo-ray!"
  hup: [0.15, (S) => { S(0, 'a', 1.25, 1.0, 0.12, 0.34); }],
  oof: [0.3, (S) => { S(0, 'o', 1.15, 0.62, 0.24, 0.32); }], // knocked flat
  charge: [0.4, (S) => { S(0, 'a', 1.0, 1.35, 0.34, 0.3); }], // a yell going in
  heave: [0.4, (S) => { S(0, 'o', 0.9, 1.05, 0.14); S(0.2, 'a', 1.2, 0.85, 0.16, 0.3); }], // "hey-ho"
  yes: [0.3, (S) => { S(0, 'a', 1.0, 1.1, 0.11); S(0.14, 'i', 1.3, 1.2, 0.13); }], // "aye!"
  hm: [0.4, (S) => { S(0, 'u', 1.0, 0.92, 0.12, 0.2); S(0.17, 'u', 1.12, 1.25, 0.16, 0.2); }], // "hm-hm?"
  no: [0.4, (S) => { S(0, 'o', 1.1, 0.95, 0.14); S(0.17, 'o', 0.9, 0.78, 0.2); }], // "oh no"
};
// any other mood: two syllables, of whichever vowels (three ways of it are recorded)
const SAY = [['a', 'a'], ['o', 'i'], ['e', 'o']];
for (const deep of [false, true]) {
  const tag = deep ? '.deep' : '';
  const voice = (len, n, fn) => ({ n, len, wet: 0.25, rate: VOICE_RATE, voice: true, make(S, t, d, take) {
    const base = VOICE_PITCH[take % 2] * (deep ? DEEP : 1);
    fn((dt, vowel, k0, k1, dur, gain = 0.26) => S.syllable(d, t + dt, { pitch: base * k0, pitch1: base * k1, vowel, dur, gain }), take);
  } });
  for (const [mood, [len, fn]] of Object.entries(MOODS)) SOUNDS[`voice.${mood}${tag}`] = voice(len, 2, fn);
  SOUNDS[`voice.say${tag}`] = voice(0.35, 6, (S, take) => { const [a, b] = SAY[(take / 2) | 0]; S(0, a, 1.05, 0.95, 0.13); S(0.16, b, 1.15, 1.0, 0.15); });
}
SOUNDS['voice.whistle'] = { n: 1, len: 0.7, wet: 0.25, voice: true, make(S, t, d) {
  for (const [dt, m] of [[0, 84], [0.16, 88], [0.32, 86], [0.5, 91]]) S.tone(d, t + dt, { f: midi(m), dur: 0.14, gain: 0.05, vib: 0.01, attack: 0.02, curve: 'flat' });
} };

Object.assign(SOUNDS, dragonSounds);

// ---------------------------------------------------------------- score ----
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

// The music is recorded a section at a time (four or eight bars), each with its last notes left to ring; the game
// lays them end to end on the bar line in whatever order the piece wants (src/audio.js, FORMS), one ringing out
// under the next. The drums are a section of their own, laid over whichever tune they play under.
//   bars: the section's bars;  flute, lute, drum: who plays;  only: nothing but the drums
const Q = { day: 0.225, night: 0.36 }; // one quaver, seconds
const MUSIC = {
  day: {
    I: { bars: INTRO, flute: false },
    A: { bars: TUNE_A },
    A0: { bars: TUNE_A, flute: false }, // the lute alone: a rest for the ear that is not a silence
    B: { bars: TUNE_B },
    D: { bars: TUNE_A, drums: true },
  },
  night: {
    I: { bars: INTRO, flute: false },
    N: { bars: TUNE_N },
    N0: { bars: TUNE_N, flute: false }, // the lute alone for a verse
  },
};
const VIOL = 0.06; // the bass viol's bow stroke
const MUSIC_GAIN = 0.44; // what the dry music was turned down to before the room's share was added (see section)

// The notes of a section as timed events: { t (quavers), kind, m (midi), len }.
function arrange(night, { bars, flute = true, lute = true, drums = false }) {
  const ev = [];
  let t = 0;
  for (const [chord, mel] of bars) {
    const ch = CHORDS[chord].map(n2m);
    if (drums) {
      ev.push({ t, kind: 'drum' }, { t: t + 3, kind: 'tick' }, { t: t + 2, kind: 'shake' }, { t: t + 5, kind: 'shake' });
      t += 6;
      continue;
    }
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
    if (flute) {
      let q = 0;
      for (const [n, d] of mel) {
        if (n !== '-') ev.push({ t: t + q, kind: 'flute', m: n2m(n), len: d * 0.94 });
        q += d;
      }
    }
    t += 6;
  }
  return ev;
}

// One note at time t: `dry` goes straight to the recording, `air` to it and to the room.
function note(S, ev, t, q, night, dry, air) {
  const ctx = S.ctx, f = midi(ev.m), dur = (ev.len || 1) * q;
  if (ev.kind === 'lute') {
    // a plucked string: bright at the attack, mellowing as it rings
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2.002;
    fl.type = 'lowpass'; fl.Q.value = 1.5;
    fl.frequency.setValueAtTime(f * 7, t); fl.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.28);
    const v = 0.085 * (ev.v || 1) * (night ? 0.8 : 1);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.5, dur * 1.6));
    o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(air);
    o.start(t); o2.start(t); o.stop(t + dur * 1.7 + 0.6); o2.stop(t + dur * 1.7 + 0.6);
  } else if (ev.kind === 'flute') {
    // a wooden flute: a pure tone with a breath of air and a late vibrato
    const d = ctx.createGain(); d.gain.value = night ? 0.55 : 1; d.connect(air);
    S.tone(d, t, { f, dur, gain: 0.085, attack: 0.045, curve: 'flat', vib: dur > q * 1.8 ? 0.006 : 0, vibRate: 5.2 });
    S.tone(d, t, { f: f * 2, dur, gain: 0.014, attack: 0.05, curve: 'flat' });
    S.hiss(d, t, { f: f * 2.2, q: 1.4, dur: Math.min(dur, 0.12), gain: 0.02, attack: 0.02 });
  } else if (ev.kind === 'bass') {
    S.tone(dry, t, { f, type: 'triangle', dur, gain: night ? 0.05 : 0.07, attack: 0.03, curve: 'flat' });
  } else if (ev.kind === 'viol') {
    // a bass viol: a soft bow stroke that eases off, the fundamental with enough overtone to carry on small speakers
    const g = ctx.createGain(), v = VIOL * (ev.v || 1) * (night ? 0.6 : 1);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.06);
    g.gain.exponentialRampToValueAtTime(v * 0.6, t + dur * 0.85); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.09);
    for (const [k, a] of [[1, 1], [2, 0.4], [3, 0.18]]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.value = f * k; og.gain.value = a;
      o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.12);
    }
    g.connect(dry);
  } else if (ev.kind === 'drum') {
    S.tone(dry, t, { f: 120, f1: 62, dur: 0.2, gain: 0.2 });
    S.hiss(dry, t, { f: 700, type: 'lowpass', dur: 0.06, gain: 0.08 });
  } else if (ev.kind === 'tick') {
    S.tone(dry, t, { f: 240, f1: 170, type: 'triangle', dur: 0.07, gain: 0.09 });
  } else if (ev.kind === 'shake') {
    S.hiss(dry, t, { f: 6500, q: 1.2, dur: 0.06, gain: 0.03 });
  }
}

// ----------------------------------------------------------------- jobs ----
// What there is to record: [{ id, kind: 'sfx' | 'music', name, take, channels, seconds, ...what the game needs to know }].
export function jobs() {
  const list = [];
  for (const [name, s] of Object.entries(SOUNDS)) {
    for (let take = 0; take < s.n; take++) list.push({ id: `sfx:${name}:${take}`, kind: 'sfx', name, take, channels: 1, seconds: s.len + 0.1 + (s.wet ? ROOM_TAIL : 0), rate: s.rate || null, voice: !!s.voice });
  }
  for (const [set, secs] of Object.entries(MUSIC)) {
    for (const [name, sec] of Object.entries(secs)) {
      const length = sec.bars.length * 6 * Q[set];
      list.push({ id: `music:${set}:${name}`, kind: 'music', set, name, channels: 2, seconds: length + (set === 'night' ? 4.6 : 3.2), bars: sec.bars.length, length, q: Q[set] });
    }
  }
  return list;
}

const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };

// Record one of them: its samples (32-bit floats, one channel after the other) in base64.
export async function record(id) {
  const job = jobs().find((j) => j.id === id);
  const ctx = new OfflineAudioContext(job.channels, Math.ceil(job.seconds * RATE), RATE);
  const S = new Bench(ctx, seeded(id));
  if (job.kind === 'sfx') {
    const s = SOUNDS[job.name];
    s.make(S, 0, s.own ? null : S.out(s.wet || 0), job.take); // (`own`: it makes its ways out itself)
  } else {
    const night = job.set === 'night';
    // As the game mixed it: the dry music turned down, a gentle lift under it for warmth, and the room on top
    // at its full share. All of it is recorded MUSIC_GAIN times louder than that, and the game turns it down again.
    const shelf = ctx.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = 220; shelf.gain.value = 2;
    shelf.connect(ctx.destination);
    const dry = ctx.createGain(), air = ctx.createGain(), send = ctx.createGain();
    dry.connect(shelf); air.connect(shelf);
    send.gain.value = 1 / MUSIC_GAIN; air.connect(send); S.toRoom(send);
    for (const ev of arrange(night, MUSIC[job.set][job.name])) note(S, ev, ev.t * job.q, job.q, night, dry, air);
  }
  const buf = await ctx.startRendering();
  const all = new Float32Array(buf.length * job.channels);
  for (let c = 0; c < job.channels; c++) all.set(buf.getChannelData(c), c * buf.length);
  return { frames: buf.length, channels: job.channels, b64: b64(new Uint8Array(all.buffer)) };
}
