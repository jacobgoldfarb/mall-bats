// A 100 BPM pocket built around Northgate's three-note PA chime.
import { purchases } from './bedroom';
import { wireEngine, wavBase64 } from './score';
import type { Sfx } from '../../src/game/ops';
import { PA_CHIME } from '../../src/audio/score';

const beat = 0.6;
const rate = 48000;
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
const at = (b: number) => b * beat + (Math.abs((b % 0.5) - 0.25) < 1e-4 ? 0.022 : 0);

export async function renderScore() {
  const c = new OfflineAudioContext(2, Math.round(88 * beat * rate), rate);
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -15;
  comp.ratio.value = 3;
  comp.knee.value = 12;
  comp.attack.value = 0.008;
  comp.release.value = 0.19;
  const out = c.createGain();
  comp.connect(out).connect(c.destination);
  out.gain.setValueAtTime(0.86, 0);
  out.gain.setValueAtTime(0.86, at(85.7));
  out.gain.linearRampToValueAtTime(0, at(87.95));
  const clock = { now: 0 };
  const fx = wireEngine(c, comp, clock);
  fx.sfxBus.gain.value = 1.23;
  const bus = c.createGain();
  bus.connect(comp);
  const delay = c.createDelay();
  delay.delayTime.value = beat * 0.75;
  const send = c.createGain(),
    damp = c.createBiquadFilter();
  damp.frequency.value = 2800;
  send.gain.value = 0.17;
  bus.connect(delay).connect(damp).connect(send).connect(comp);
  send.connect(delay);
  const room = c.createGain();
  room.gain.value = 0.24;
  bus.connect(room).connect(fx.reverb);
  fx.wet.gain.value = 0.58;
  const pan = new Map<number, StereoPannerNode>();
  function side(p: number) {
    if (!pan.has(p)) {
      const node = c.createStereoPanner();
      node.pan.value = p;
      node.connect(bus);
      pan.set(p, node);
    }
    return pan.get(p)!;
  }

  function tone(
    b: number,
    f: number,
    sec: number,
    gain: number,
    dest: AudioNode,
    kind: OscillatorType = 'sine',
    rise = 0.004,
    end = f,
  ) {
    const t = at(b),
      o = c.createOscillator(),
      v = c.createGain();
    o.type = kind;
    o.frequency.setValueAtTime(f, t);
    if (f !== end) o.frequency.exponentialRampToValueAtTime(end, t + sec);
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(gain, t + rise);
    v.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    o.connect(v).connect(dest);
    o.start(t);
    o.stop(t + sec + 0.005);
  }

  const air = c.createBuffer(1, rate * 3, rate);
  const data = air.getChannelData(0);
  let seed = 2004;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    data[i] = seed / 2147483648;
  }
  function noise(b: number, dur: number, gain: number, freq: number, end = freq, rise = 0.003, dest: AudioNode = comp) {
    const t = at(b),
      n = c.createBufferSource(),
      bp = c.createBiquadFilter(),
      v = c.createGain();
    n.buffer = air;
    n.loop = true;
    bp.type = 'bandpass';
    bp.Q.value = 0.88;
    bp.frequency.setValueAtTime(freq, t);
    bp.frequency.exponentialRampToValueAtTime(end, t + dur);
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(gain, t + rise);
    v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp).connect(v).connect(dest);
    n.start(t, (b * 0.1) % 2);
    n.stop(t + dur);
  }

  function keys(b: number, n: number, g: number, d: number, p: number) {
    const f = hz(n),
      dest = side(p);
    // Soft tine attack and a slightly detuned body.
    tone(b, f, d, g, dest, 'sine', 0.014);
    tone(b, f * 1.004, d * 0.82, g * 0.31, dest, 'triangle', 0.02);
    tone(b, f * 2.006, d * 0.46, g * 0.31, dest);
    tone(b, f * 4.018, 0.17, g * 0.14, dest);
  }
  function chime(b: number, n: number, g = 0.078, len = 0.96) {
    const p = b % 1 === 0 ? -0.17 : 0.22;
    tone(b, hz(n), len, g, side(p), 'sine', 0.008);
    tone(b, hz(n) * 2.002, len * 0.48, g * 0.23, side(-p));
    tone(b, hz(n) * 3.975, 0.22, g * 0.12, side(p));
    tone(b, hz(n) / 2, len * 0.75, g * 0.34, side(0), 'triangle');
  }
  function bass(b: number, n: number, len = 0.94, level = 1) {
    tone(b, hz(n), len, 0.192 * level, comp, 'sine', 0.016);
    tone(b, hz(n) * 2, len * 0.81, 0.064 * level, comp, 'triangle', 0.01);
    tone(b, hz(n) * 2.01, 0.095, 0.054 * level, comp, 'sine', 0.003, hz(n));
  }
  function kick(b: number, g = 1) {
    tone(b, 139, 0.075, 0.28 * g, comp, 'sine', 0.002, 53);
    tone(b, 65, 0.4, 0.39 * g, comp, 'sine', 0.01, 41);
    noise(b, 0.045, 0.093 * g, 1800);
  }
  function snap(b: number, g = 1) {
    noise(b, 0.152, 0.19 * g, 2200, 1180);
    noise(b + 0.031, 0.27, 0.087 * g, 4400, 1600, 0.002, side(0.23));
    tone(b, 205, 0.128, 0.095 * g, comp, 'triangle', 0.003, 162);
    tone(b, 496, 0.05, 0.061 * g, comp, 'sine', 0.001, 376);
  }
  function sweep(b: number, d: number, vol = 0.12) {
    noise(b, d * beat, vol, 300, 5800, d * beat * 0.81, side(0.12));
    noise(b + d - 0.17, 0.42, vol * 0.58, 5200, 420, 0.04, side(-0.25));
  }
  function sound(b: number, id: Sfx) {
    clock.now = at(b);
    fx.play(id);
  }

  // Root, voicing and a two-bar answer to the mall's announcement.
  const chords = {
    C: [36, 55, 59, 64, 67, 74],
    Am: [33, 55, 60, 64, 67, 71],
    F: [41, 57, 60, 64, 67, 72],
    G: [43, 55, 59, 62, 65, 69],
    Em: [40, 55, 59, 62, 67, 71],
    Dm: [38, 53, 57, 60, 64, 69],
    Ab: [32, 56, 60, 63, 67, 72],
    B: [35, 54, 57, 63, 66, 71],
  };
  const bars = [
    'C',
    'F',
    'Dm',
    'C',
    'Am',
    'F',
    'Am',
    'G',
    'Dm',
    'G',
    'Em',
    'B',
    'C',
    'C',
    'Am',
    'F',
    'G',
    'Dm',
    'F',
    'G',
    'C',
    'C',
  ] as const;
  const phrases = [
    [0, 0, 0, 0, 0, 67, 71, 72],
    [76, 0, 72, 0, 67, 0, 69, 72],
    [0, 0, 0, 0, 65, 69, 72, 74],
    [76, 0, 72, 0, 67, 0, 71, 72],
    [76, 79, 0, 76, 74, 0, 72, 0],
    [69, 0, 72, 74, 76, 0, 79, 0],
    [76, 0, 0, 0, 72, 0, 0, 0],
    [71, 0, 0, 0, 0, 0, 67, 71],
    [77, 76, 74, 0, 69, 0, 72, 74],
    [71, 0, 67, 0, 69, 71, 74, 0],
    [0, 0, 0, 71, 76, 79, 83, 79],
    [78, 75, 71, 66, 63, 0, 0, 0],
    [72, 0, 0, 0, 67, 0, 71, 72],
    [76, 0, 72, 0, 67, 0, 71, 72],
    [76, 79, 0, 76, 74, 0, 72, 0],
    [81, 0, 79, 76, 72, 0, 69, 72],
    [74, 0, 71, 67, 69, 0, 71, 74],
    [77, 0, 0, 76, 0, 74, 0, 0],
    [72, 0, 76, 0, 79, 81, 0, 79],
    [83, 0, 79, 76, 74, 0, 71, 74],
    [76, 0, 72, 0, 67, 0, 72, 76],
    [84, 0, 0, 0, 0, 0, 0, 0],
  ];
  for (let j = 0; j < bars.length; j++) {
    const b = j * 4,
      [root, ...chord] = chords[bars[j]];
    const chase = j === 10 || j === 11,
      hush = j === 6 || j === 7 || j === 12;
    const groove = !hush && j >= 3 && j !== 17 && j < 21;
    const velocity = hush ? 0.48 : groove ? 1 : 0.84;
    for (const [i, n] of chord.entries()) {
      const pan = [-0.35, 0.23, -0.18, 0.41, 0.06][i];
      keys(b + i * 0.025, n, 0.067 * velocity, groove ? 1.66 : 3.82, pan);
      if (groove && !chase) keys(b + 2.5 + i * 0.01, n, 0.038, 1.17, -pan);
      if (j >= 18) {
        tone(b + 0.08, hz(n) * 0.996, 3.72, 0.035, side(-pan), 'triangle', 0.48);
        tone(b, hz(n) * 1.006, 3.47, 0.031, side(pan), 'sine', 0.61);
      }
    }
    if (!hush) bass(b, root, groove ? 1.27 : 2.5, groove ? 1 : 0.73);
    if (groove) {
      kick(b);
      kick(b + 1.75, 0.64);
      if (!chase) {
        kick(b + 2.5, 0.84);
        bass(b + 1.5, root + 7, 0.56, 0.75);
        bass(b + 2.5, root + 12, 0.85, 0.8);
        bass(b + 3.5, root + 7, 0.53, 0.65);
      } else {
        kick(b + 2);
        for (let i = 1; i < 7; i++) bass(b + i * 0.5, root + (i % 2 === 0 ? 0 : 12), 0.4, 0.8);
        for (let i = 0; i < 14; i++) tone(b + i * 0.25, hz(chord[i % 4]), 0.19, 0.038, side(i % 2 ? 0.28 : -0.28), 'triangle');
      }
      snap(b + 1, 0.9);
      if (j !== 11) snap(b + 3);
      for (let i = 0; i < 16; i++) {
        if (j === 11 && i >= 12) break;
        if (i % 2 && !chase && i % 8 !== 7) continue;
        noise(
          b + i / 4,
          i === 14 ? 0.23 : 0.082,
          i % 4 === 2 ? 0.054 : i % 2 ? 0.018 : 0.027,
          8150,
          6400,
          0.004,
          side(i % 4 === 2 ? 0.37 : -0.27),
        );
      }
    } else if (j === 1 || j === 2 || j === 17) {
      for (let i = 0; i < 4; i++) noise(b + i + 0.5, 0.16, 0.025, 7000, 4600, 0.003, side(0.4));
    }
    phrases[j].forEach((note, i) => {
      if (!note) return;
      const s = b + i / 2 + (i % 2 === 1 ? 0.032 : 0);
      chime(s, note, chase ? 0.053 : i % 2 ? 0.059 : 0.082, j === 21 ? 2.6 : i % 2 ? 0.59 : 1.16);
      if ([3, 4, 13, 14, 15, 18, 19, 20].includes(j)) tone(s, hz(note) * 0.998, 0.46, 0.031, side(-0.23), 'triangle', 0.02);
    });
  }
  // Small story sounds have their own space between phrases.
  PA_CHIME.forEach((note, i) => chime(0.13 + i * 0.635, note, 0.093, 1.84));
  noise(0, 4.7, 0.051, 830, 380, 0.25, side(-0.37));
  sweep(3.28, 1.33, 0.103);
  sound(8, 'phone');
  sound(11.6, 'phoneClose');
  let note = 0;
  for (const { beat: offset, drag } of purchases) {
    const start = 12 + offset;
    if (drag) {
      sound(12 + drag.start, 'click');
      tone(start, 178, 0.105, 0.082, side(0.23), 'sine', 0.001, 82);
    } else {
      chime(start, [60, 64, 67, 71, 72, 76, 79][note++], 0.046, 0.46);
    }
    sound(start, 'build');
  }
  sound(22.25, 'good');
  sweep(23, 1.1);
  // The rain clears over the service lot. Leave space in the piano
  // for drops against the roof and a distant roll of thunder.
  for (const pan of [-0.58, 0.58]) {
    noise(23.7, 4.2, 0.079, 4300, 1900, 1.6, side(pan));
    noise(24 + 0.08 * pan, 3.85, 0.067, 1210, 720, 1.25, side(pan));
    // Sample the seeded noise buffer to scatter the drops independently in each ear.
    for (let i = 0; i < 74; i++) {
      const k = i * 3 + (pan < 0 ? 0 : 222);
      const t = 26.32 + 2.35 * data[k];
      noise(t, 0.093, 0.026 + data[k + 1] * 0.014, 3400 + data[k + 2] * 1850, 1180, 0.003, side(pan));
    }
  }
  noise(25.4, 3.4, 0.57, 168, 58, 0.52);
  sweep(30.8, 1.2, 0.074);
  for (const b of [32.26, 33, 33.77, 46.97]) sound(b, 'climb');
  sound(37.18, 'coin');
  sound(38.36, 'coin');
  noise(36, 2.59, 0.078, 1400, 2400, 0.22, side(0.48));
  sweep(39.25, 0.75, 0.073);
  sound(40.65, 'spotted');
  for (let j = 0; j < 17; j++) noise(41.25 + j * 0.29, 0.15, 0.11, 420 + (j % 2) * 170, 212);
  sound(47.26, 'escape');
  // A moment at the fountain before the doors open.
  noise(47.9, 3.65, 0.079, 2050, 3520, 1.13, side(0.24));
  PA_CHIME.forEach((note, i) => chime(48.17 + i * 0.57, note, 0.072, 1.94));
  sweep(51.18, 0.82, 0.058);
  sound(52.48, 'cash');
  sound(56.57, 'squeak');
  for (let j = 0; j < 4; j++) {
    sound(60 + (j * 2) / 3, 'build');
    tone(60 + (j * 2) / 3, hz(60 + j * 3), 0.24, 0.053, side(-0.1), 'triangle', 0.004, hz(72 + j * 3));
  }
  sound(64.5, 'build');
  for (let j = 0; j < 12; j++)
    tone(64.54 + j * 0.21, 280 + (j % 3) * 72, 0.11, 0.05, side(j % 2 ? 0.36 : -0.36), 'sine', 0.01, 785);
  sweep(67, 1, 0.103);
  noise(68, 3.4, 0.09, 650, 1350, 0.81, side(0.33));
  sweep(71.35, 1.7, 0.124);
  for (const [i, n] of [60, 64, 67, 71, 74, 79, 84].entries()) chime(73 + i * 0.21, n, 0.056, 1.21);
  sweep(78.66, 1.34);
  kick(80, 0.75);
  sound(80, 'levelup');
  for (let j = 0; j < 5; j++) chime(84 + j * 0.17, [67, 72, 76, 79, 84][j], 0.046, 1.66);
  return wavBase64(await c.startRendering());
}
