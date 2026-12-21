// Everything you hear. None of it is made here any more: every sound and every section of the music is a
// recording (public/audio/*.m4a), synthesised and written out once by `npm run bake:audio` (tools/bake-audio.mjs;
// the instruments are in tools/audio/synth.js, and src/audio-baked.js says where each recording lies). Playing one
// is a single buffer, where making it was a handful of oscillators and filters built afresh for every axe blow and
// every note, and a room (a convolver) running under all of it.
// What is still done here: work sounds and voices are placed in the world (louder near the camera, panned across
// the screen), which take is played and how fast is chosen, and the music is laid section after section on the
// bar line. Only the surf and the wind are still live: each is a loop of noise through one filter that follows
// the camera, which there is nothing to record of.

import BAKED from './audio-baked.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = (list) => list[(Math.random() * list.length) | 0];

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'audio/';

// The running order of a piece of music: its sections, each with whatever is laid over it (D: the drums). One
// piece leads straight into the next, and takes the next form, so that it is not the same again.
const FORMS = {
  day: [
    ['I', 'A', 'A+D', 'B+D', 'A+D', 'B+D', 'A'],
    ['I', 'B', 'A+D', 'B+D', 'A'],
    ['A0', 'A', 'B+D', 'A+D', 'B'], // (it opens on the lute alone: a rest for the ear that is not a silence)
  ],
  night: [['I', 'N', 'N'], ['I', 'N', 'N0', 'N']],
};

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
  reel: 2.0, roadPlan: 1.8, coin: 1.6, limb: 1.3, dig: 1.4, bow: 1.3, crossbow: 1.2, door: 1.0, drop: 0.9,
  creakFall: 1.5, fanfare: 1.1, step: 3, boulder: 1.15, collapse: 1.2,
  wing: 0.65, hatch: 1.35, roar: 1.05, breath: 0.95,
};
// The least time between two of the same sound, so a busy town doesn't turn into a clatter.
const GAP = { default: 0.09, hoof: 0.07, voice: 0.22, clash: 0.16, thunk: 0.16, bow: 0.2, crossbow: 0.25, drop: 0.25, door: 0.3, anvil: 0.3, hammer: 0.11, oink: 0.8, chatter: 1.5, boulder: 0.14, collapse: 0.3,
  wing: 0.62, roar: 0.65, breath: 0.32 };
const MUSIC_GAIN = 0.44; // a bed under the town, not over it
const SFX_GAIN = 0.9;
// How many seconds of music are kept queued ahead of the audio clock. A stalled frame, a slow timer or a covered
// window has to last longer than this before a section is late.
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
    this.files = {}; // the recordings as they come off the wire: { name: a promise of the bytes }
    this.tapes = {}; // and decoded, ready to play: { name: { buf, shift } }
    try {
      const s = JSON.parse(localStorage.getItem('hv-sound') || '{}');
      if (s.on === false) this.on = false;
      if (s.music === false) this.musicOn = false;
      if (typeof s.volume === 'number') this.volume = s.volume;
    } catch {}
    // (fetched and decoded as the page opens, so that they are ready by the first click; the night's music waits until it is night)
    this.load('sfx', BAKED.sfx.file); this.load('day', BAKED.music.day.file);
  }

  save() {
    try { localStorage.setItem('hv-sound', JSON.stringify({ on: this.on, music: this.musicOn, volume: this.volume })); } catch {}
  }

  // ------------------------------------------------------- the recordings ----

  // The bytes of one of the files, asked for once.
  pull(name, file) {
    if (typeof fetch !== 'function') return null;
    return (this.files[name] ||= fetch(`${BASE}${file}?v=${BAKED.v}`).then((r) => { if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.arrayBuffer(); }));
  }

  // Decode one of the files (once), and find where it really begins: a decoder may put a little silence in front
  // of what was recorded, so every file opens with a click at a known time (BAKED.mark), and however far from
  // there it is found is how far everything else in the file has moved too.
  // (Decoding needs no sound to be allowed yet: an offline context does it, before the first click, and what it
  // decodes plays on the live one.)
  load(name, file) {
    if (this.tapes[name] !== undefined) return;
    const Off = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
    const decoder = this.ctx || (Off ? new Off(1, 1, BAKED.rate) : null);
    if (!decoder) return; // (nothing to decode with yet: init asks again)
    this.tapes[name] = null; // (on its way)
    this.pull(name, file)
      ?.then((bytes) => decoder.decodeAudioData(bytes))
      .then((buf) => {
        const d = buf.getChannelData(0), n = Math.min(d.length, Math.round(BAKED.markWithin * buf.sampleRate));
        let at = 0, peak = 0;
        for (let i = 0; i < n; i++) { const v = Math.abs(d[i]); if (v > peak) { peak = v; at = i; } }
        this.tapes[name] = { buf, shift: peak > 0.15 ? at / buf.sampleRate - BAKED.mark : 0 };
      })
      .catch((e) => { console.warn('sound:', e); delete this.files[name]; setTimeout(() => { if (this.tapes[name] === null) delete this.tapes[name]; }, 5000); }); // (and it may be asked for again in a while)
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

  // Build everything on a context: start() gives it a live one.
  init(ctx) {
    this.ctx = ctx;
    // The master carries the volume; the Effects and Music switches each mute their own buses, not each other's.
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = (this.comp = ctx.createDynamicsCompressor());
    comp.threshold.value = -9; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.2;
    const makeup = ctx.createGain(); makeup.gain.value = 2.0; // the recordings are played quietly; the compressor catches the peaks
    const limit = (this.limit = ctx.createDynamicsCompressor()); // and a hard ceiling after it, so nothing ever clips
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.1;
    this.master.connect(makeup).connect(comp).connect(limit).connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.on ? SFX_GAIN : 0; this.sfx.connect(this.master);
    // (the music's warmth and the room it and the voices sound in are in the recordings)
    this.music = ctx.createGain(); this.music.gain.value = this.musicOn ? MUSIC_GAIN : 0; this.music.connect(this.master);
    this.ambient = ctx.createGain(); this.ambient.gain.value = this.on ? 1 : 0; this.ambient.connect(this.master);
    // two seconds of white noise, for the surf and the wind in the leaves
    const nb = (this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.amb.sea = this.bed(520, 0.7, 'lowpass');
    this.amb.wind = this.bed(900, 0.5, 'bandpass');
    this.load('sfx', BAKED.sfx.file); this.load('day', BAKED.music.day.file); // (if they are not here already)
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
    }
    this.save();
  }
  setMusic(v) {
    this.musicOn = v;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.music.gain.setTargetAtTime(v ? MUSIC_GAIN : 0, t, v ? 0.1 : 0.3);
      this.updateMusic(); // off: let the piece go now; on: begin one now
    }
    this.save();
  }
  setVolume(v) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); this.save(); }

  // ---------------------------------------------------------------- sounds ----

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

  // Play one take of a recorded sound at time t, so loud and so far to one side. Where the sound was once pitched
  // a little differently every time it was made, the take is played a little slow or fast (`rate`), `tune` times
  // that if the caller wants it higher or lower still.
  clip(key, t, g, pan, bus = this.sfx, tune = 1) {
    const tape = this.tapes.sfx, c = BAKED.sfx.clips[key];
    if (!tape || !c) return;
    const ctx = this.ctx, [at, lasts, loud] = pick(c.takes);
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = tape.buf;
    src.playbackRate.value = (c.rate ? rnd(c.rate[0], c.rate[1]) : 1) * tune;
    gain.gain.value = g * loud;
    src.connect(gain);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; gain.connect(p).connect(bus); } else gain.connect(bus);
    src.start(t, at + tape.shift, lasts);
  }

  play(name, x, z, o = {}) {
    if (!this.ctx || !this.on || this.ctx.state !== 'running') return;
    const where = this.place(x, z);
    if (!where || where.g < 0.02) return;
    const t = this.ctx.currentTime + (o.delay || 0);
    if (name !== 'voice' && !BAKED.sfx.clips[name]) return;
    // one of a kind at a time, unless this one is clearly the nearer
    const last = this.lastPlay[name];
    if (last && t - last.t < (GAP[name] ?? GAP.default) && where.g < last.g * 1.6) return;
    this.lastPlay[name] = { t, g: where.g };
    // the more that is going on, the less each sound adds
    this.recent = this.recent.filter((r) => t - r < 0.6);
    if (this.recent.length > 14 && where.g < 0.35) return;
    this.recent.push(t);
    where.g *= (o.gain ?? 1) * (LEVEL[name] ?? 1) / Math.sqrt(1 + this.recent.length / 5);
    if (name === 'voice') this.voice(t, where, o);
    else if (name === 'click' || name === 'error') this.clip(name, t, 1, 0); // the board's own sounds: always as loud, always in the middle
    else if (name === 'fanfare') this.clip(name, t, Math.max(0.5, where.g), where.pan * 0.5); // a building is finished: heard wherever it is
    else this.clip(name, t, where.g, where.pan, this.sfx, o.rate ?? 1);
  }

  // Villager voices: wordless, cheerful syllables. `mood` picks the shape, `deep` a soldier's voice; each is
  // recorded as a low voice and a high one, and played a little slow or fast for all those between.
  voice(t, w, o) {
    if (this.voices > 3) return;
    this.voices++;
    setTimeout(() => this.voices--, 700);
    const C = BAKED.sfx.clips, mood = C[`voice.${o.mood}`] ? o.mood : 'say';
    this.clip(o.deep && C[`voice.${mood}.deep`] ? `voice.${mood}.deep` : `voice.${mood}`, t, w.g, w.pan);
  }
  say(mood, x, z, o = {}) { this.play('voice', x, z, { ...o, mood }); }

  // --------------------------------------------------------------- music ----

  // A piece of music: the sections it is made of, the time its next one begins (`next`), its pace (q, one quaver)
  // and its own way out to the speakers, so that it can be faded away under the piece that follows.
  piece(night, t0) {
    const ctx = this.ctx, set = night ? 'night' : 'day', M = BAKED.music[set], forms = FORMS[set];
    const out = ctx.createGain();
    out.gain.value = M.gain;
    out.connect(this.music);
    return { night, set, M, secs: forms[this.pieces++ % forms.length], i: 0, next: t0, bar: t0, q: M.q, out, srcs: [], ends: t0 };
  }

  // Let a piece go. With a fade (a time constant, seconds) whatever of it is still to sound dies away from `at`;
  // without one its last notes are left to ring.
  retire(s, at, fade) {
    if (fade) {
      s.out.gain.setValueAtTime(s.M.gain, at); s.out.gain.setTargetAtTime(0, at, fade);
      for (const src of s.srcs) { try { src.stop(at + fade * 8 + 0.2); } catch {} }
      s.ends = Math.min(s.ends, at + fade * 8 + 0.2);
    }
    this.old.push({ s, until: s.ends + 0.5 });
  }

  // Keeps LOOKAHEAD seconds of music queued on the audio clock, one section after another on the bar line and one
  // piece leading straight into the next. Called every frame and from a timer; how often or how unevenly does not
  // matter, as each section is given its own exact time and the queue is only ever topped up.
  updateMusic() {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.old.length) this.old = this.old.filter((o) => now < o.until || (o.s.out.disconnect(), false));
    let s = this.song;
    if (!this.musicOn) { if (s) { this.retire(s, now, 0.2); this.song = null; } return; }
    // (the music of the hour, once it is here: until then whatever is playing plays on)
    const want = this.night ? 'night' : 'day';
    if (!this.tapes[want]) { this.load(want, BAKED.music[want].file); if (!s) return; }
    else if (!s) s = this.song = this.piece(this.night, now + 0.3);
    else if (s.night !== this.night) {
      // day has turned to night, or back: play to the next bar line, ease off, and lead straight into the other piece
      // (a piece that has not begun yet simply gives up its place)
      const bar = 6 * s.q, at = s.bar > now ? s.bar : s.bar + Math.ceil((now + 0.7 - s.bar) / bar) * bar;
      this.retire(s, at - 0.5, 0.13);
      s = this.song = this.piece(this.night, at);
    }
    // If nothing called this for longer than the look-ahead (the machine slept, the page was frozen) the next
    // section is overdue. Pick the tune up from here rather than begin it in the past.
    if (s.next < now + 0.05) s.next = now + 0.05;
    const tape = this.tapes[s.set];
    for (;;) {
      for (; s.i < s.secs.length; s.i++) {
        const t = s.next;
        if (t >= now + LOOKAHEAD) return;
        const names = s.secs[s.i].split('+');
        for (const name of names) {
          const [at, lasts] = s.M.sections[name], src = ctx.createBufferSource();
          src.buffer = tape.buf;
          src.connect(s.out);
          src.start(t, at + tape.shift, lasts);
          s.srcs.push(src);
          s.ends = Math.max(s.ends, t + lasts);
        }
        s.bar = t;
        s.next = t + s.M.sections[names[0]][2] * 6 * s.q;
      }
      // all of it is queued: the next piece begins on this one's last bar line
      this.retire(s, s.next, 0);
      s = this.song = this.piece(s.night, s.next);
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

    // creatures: a songbird's phrase and the gulls by day, crickets and an owl by night
    const A = this.ambient;
    if (!night) {
      if ((T.bird -= dt) <= 0) { T.bird = rnd(1.2, 5.5); this.clip('chirp', now + 0.02, rnd(0.4, 1) * close, rnd(-0.9, 0.9), A); }
      if (shore > 0.15 && (T.gull -= dt) <= 0) { T.gull = rnd(7, 18); this.clip('gull', now + 0.02, shore * rnd(0.5, 1), rnd(-0.8, 0.8), A); }
    } else {
      if ((T.cricket -= dt) <= 0) { T.cricket = rnd(0.9, 2.2); this.clip('crickets', now + 0.02, 1, rnd(-0.7, 0.7), A); }
      if ((T.owl -= dt) <= 0) { T.owl = rnd(14, 34); this.clip('owl', now + 0.02, 1, rnd(-0.8, 0.8), A); }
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
