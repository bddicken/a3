// Original creature calls. Two uneven trains of glottal pulses excite a
// resonant throat. Add turbulent air and a slower chest vibration underneath.
// This runs only when baking the audio, never in the animation loop.
const tau = 2 * Math.PI;
function voice(S, dest, t, length, pitch, gain, lift) {
  const ctx = S.ctx, rate = ctx.sampleRate;
  const buf = ctx.createBuffer(1, Math.ceil(rate * length), rate), out = buf.getChannelData(0);
  let a = 0, b = 0, gravel = 0, jitter = 0, air = 0;
  for (let i = 0; i < out.length; i++) {
    const v = i / out.length, x = i / rate;
    const swell = Math.sin(Math.PI * Math.pow(v, 0.72)) ** 0.64;
    const bend = 0.76 + (0.34 + lift) * Math.exp(-((v - 0.251) ** 2) * 9.2) - v * 0.29;
    air += 0.219 * (S.rnd(-1, 1) - air);
    gravel += 0.014 * (S.rnd(-1, 1) - gravel);
    jitter += 0.0023 * (S.rnd(-1, 1) - jitter);
    const f = pitch * bend * (1 + 0.052 * Math.sin(59 * x) + 0.04 * Math.sin(131 * x) + 1.12 * jitter);
    a += tau * f / rate;
    b += tau * f * (1.512 + 0.111 * Math.cos(29 * x)) / rate;
    const throat = Math.sin(a + Math.sin(b) * 1.1) + Math.sin(b + 1.5 * gravel) * 0.55;
    const rasp = Math.tanh(2.86 * throat + gravel * 4.3) + 0.36 * Math.sin(a * 0.505);
    out[i] = (rasp * (1 + gravel * 3.21) + air * 1.21) * (0.78 + 0.2 * Math.cos(0.518 * a)) * swell;
  }
  const source = ctx.createBufferSource();
  source.buffer = buf;
  for (const [start, end, q, loud] of [[1.47, 0.97, 1.61, 0.87], [5.7, 3.41, 2.01, 1.71], [13.5, 7.14, 3.29, 1.21], [27.6, 23.7, 5.1, 0.41]]) {
    const filter = ctx.createBiquadFilter(), g = ctx.createGain();
    filter.type = 'bandpass'; filter.Q.value = q;
    filter.frequency.setValueAtTime(start * pitch, t);
    filter.frequency.linearRampToValueAtTime(1.35 * start * pitch, t + length * 0.28);
    filter.frequency.exponentialRampToValueAtTime(end * pitch, t + length);
    g.gain.value = gain * loud;
    source.connect(filter).connect(g).connect(dest);
  }
  source.start(t);
}

export const dragonSounds = {
  roar: { n: 2, len: 2.15, wet: 0.56, rate: [0.9, 1.09], make(S, t, d, take) {
    const f = take ? 81 : 66;
    voice(S, d, t, 1.84, f, 0.22, 0.39);
    voice(S, d, t + 0.174, 1.14, f * 2.54, 0.067, 0.76);
    S.hiss(d, t + 0.014, { f: 641, f1: 136, q: 1.82, dur: 1.61, gain: 0.46, attack: 0.36, rate: 0.28 });
    S.hiss(d, t + 1.32, { f: 481, f1: 172, q: 1.21, dur: 0.81, gain: 0.34, attack: 0.095, rate: 0.43 });
  } },
  hatch: { n: 1, len: 1.32, wet: 0.37, make(S, t, d) {
    for (let k = 0; k < 14; k++) {
      const q = t + k * 0.029 + S.rnd(0.031), r = S.rnd(1, 3);
      S.tone(d, q, { f: 367 * r, f1: 179 * r, type: 'triangle', dur: 0.071, gain: 0.25 });
      S.hiss(d, q, { f: 1478 * r, q: 2.81, dur: 0.054, gain: 0.21 });
    }
    for (const [at, f, f1, length] of [[0.452, 523, 1234, 0.217], [0.733, 1135, 410, 0.426]]) {
      S.tone(d, t + at, { f, f1, dur: length, type: 'triangle', gain: 0.129, curve: 'flat', attack: 0.06, vib: 0.053, vibRate: 24 });
      S.hiss(d, t + at, { f: f * 2, f1, dur: length, gain: 0.115, attack: 0.062, q: 2.51 });
    }
  } },
  breath: { n: 3, len: 1.96, wet: 0.39, rate: [0.95, 1.05], make(S, t, d) {
    voice(S, d, t, 1.14, S.rnd(55, 78), 0.095, 0.09);
    S.tone(d, t, { f: 138, f1: 32, dur: 0.89, gain: 0.36, attack: 0.042 });
    for (let i = 0; i < 7; i++) {
      const a = t + i * 0.159, burst = i === 3;
      S.hiss(d, a, { type: 'lowpass', f: S.rnd(255, 618), f1: 117, q: 0.97, dur: 0.91, attack: 0.135, gain: burst ? 1.07 : 0.69, rate: 0.35 });
      S.hiss(d, a, { f: S.rnd(736, 1510), f1: 255, q: 0.66, dur: 0.61, attack: 0.077, gain: 0.211, rate: 0.69 });
    }
    for (let i = 0; i < 32; i++) {
      S.hiss(d, t + S.rnd(0.45, 1.69), { f: S.rnd(2411, 6290), f1: 681, q: 1.95, dur: S.rnd(0.03, 0.107), gain: S.rnd(0.042, 0.179) });
    }
  } },
  wing: { n: 3, len: 0.84, wet: 0.11, rate: [0.88, 1.12], make(S, t, d) {
    S.hiss(d, t, { type: 'lowpass', f: 382, f1: 83, dur: 0.82, gain: 0.51, attack: 0.21, rate: 0.4 });
    S.hiss(d, t + 0.04, { f: 793, f1: 196, q: 0.75, dur: 0.57, gain: 0.14, attack: 0.11, rate: 0.53 });
    S.tone(d, t + 0.15, { f: 67, f1: 35, gain: 0.146, dur: 0.47, attack: 0.07 });
  } },
};
