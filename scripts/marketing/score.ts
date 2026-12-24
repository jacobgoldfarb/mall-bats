import { AudioEngine } from '../../src/audio/audio';
import type { Sfx } from '../../src/game/ops';
import { BEAT, CUTS, DROP, MUSIC_END, cuesOf, duration, type Cue } from './timeline';

const SR = 48000;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

interface Engine {
  ctx: AudioContext;
  master: GainNode;
  filter: BiquadFilterNode;
  music: GainNode;
  reverb: ConvolverNode;
  wet: GainNode;
  sfxBus: GainNode;
  impulse(seconds: number): AudioBuffer;
  playStep(step: number, time: number, spb: number): void;
  play(name: Sfx): void;
}

export function wireEngine(ctx: BaseAudioContext, out: AudioNode, clock: { now: number }): Engine {
  const e = new AudioEngine() as unknown as Engine;
  e.ctx = new Proxy(ctx, {
    get(target, key) {
      if (key === 'currentTime') return clock.now;
      const v = Reflect.get(target, key, target);
      return typeof v === 'function' ? v.bind(target) : v;
    },
  }) as unknown as AudioContext;
  e.master = ctx.createGain();
  e.master.connect(out);
  e.filter = ctx.createBiquadFilter();
  e.filter.type = 'lowpass';
  e.filter.frequency.value = 6000;
  e.filter.connect(e.master);
  e.music = ctx.createGain();
  e.music.gain.value = 0.55;
  e.music.connect(e.filter);
  e.reverb = ctx.createConvolver();
  e.reverb.buffer = e.impulse(3.2);
  e.wet = ctx.createGain();
  e.wet.gain.value = 0.35;
  e.music.connect(e.reverb);
  e.reverb.connect(e.wet);
  e.wet.connect(e.filter);
  e.sfxBus = ctx.createGain();
  e.sfxBus.gain.value = 1;
  e.sfxBus.connect(e.master);
  return e;
}

async function renderMuzak(seconds: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SR), SR);
  const e = wireEngine(ctx, ctx.destination, { now: 0 });
  const spb = 60 / 78 / 2;
  for (let step = 0, t = 0.02; t < seconds; step++, t += spb) e.playStep(step, t, spb);
  return ctx.startRendering();
}

function noiseBuffer(ctx: BaseAudioContext, seconds: number, brown = false): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.ceil(seconds * SR), SR);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    last = brown ? (last + 0.02 * w) / 1.02 : w;
    d[i] = brown ? last * 3.5 : w;
  }
  return buf;
}

function distortionCurve(k: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

const CHORDS = {
  E: { root: 40, tones: [64, 68, 71] },
  B: { root: 47, tones: [71, 75, 78] },
  Cs: { root: 49, tones: [73, 76, 80] },
  A: { root: 45, tones: [69, 73, 76] },
};
type ChordName = keyof typeof CHORDS;
const PROGRESSION: ChordName[] = ['E', 'B', 'Cs', 'A'];

const HOOK = [
  [71, 0, 76, 78, 80, 0, 78, 76],
  [78, 0, 0, 76, 75, 76, 78, 0],
  [80, 0, 80, 78, 76, 0, 73, 0],
  [76, 0, 0, 0, 73, 76, 78, 80],
];

type Section = 'reveal' | 'build' | 'worlds' | 'night' | 'chaos' | 'gags' | 'stakes' | 'logo';
const SECTION_BEATS: [Section, number][] = [
  ['reveal', 0],
  ['build', 8],
  ['worlds', 20],
  ['night', 36],
  ['chaos', 52],
  ['gags', 74],
  ['stakes', 92],
  ['logo', 100],
];
const sectionAt = (beat: number) => [...SECTION_BEATS].reverse().find(([, b]) => beat >= b)![0];

function chordAt(bar: number): ChordName {
  if (bar === 23) return 'A';
  if (bar === 24) return 'B';
  if (bar >= 25) return 'E';
  return PROGRESSION[bar % 4];
}

export async function renderScore(cut: string): Promise<string> {
  const shots = CUTS[cut];
  const total = duration(shots) + 0.3;
  const muzak = await renderMuzak(DROP + 4);
  const ctx = new OfflineAudioContext(2, Math.ceil(total * SR), SR);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.2;
  const out = ctx.createGain();
  out.gain.value = 0.8;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.08;
  comp.connect(out);
  out.connect(limiter);
  limiter.connect(ctx.destination);

  const musicBus = ctx.createGain();
  musicBus.gain.value = 0.62;
  musicBus.connect(comp);
  const sfxBus = ctx.createGain();
  sfxBus.gain.value = 1.15;
  sfxBus.connect(comp);
  const ambBus = ctx.createGain();
  ambBus.gain.value = 1;
  ambBus.connect(comp);

  const room = ctx.createConvolver();
  room.buffer = (() => {
    const len = Math.floor(SR * 1.6);
    const b = ctx.createBuffer(2, len, SR);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return b;
  })();
  const roomSend = ctx.createGain();
  roomSend.gain.value = 0.18;
  roomSend.connect(room);
  room.connect(musicBus);

  const white = noiseBuffer(ctx, 2);
  const brown = noiseBuffer(ctx, 4, true);

  const cues = cuesOf(shots);
  const tapeStop = cues.find((c) => c.cue === 'tapestop')!.t;
  const breakerAt = cues.find((c) => c.cue === 'breaker')!.t;
  const endAt = shots.find((s) => s.id === 'end')!.start;

  const muz = ctx.createBufferSource();
  muz.buffer = muzak;
  const muzGain = ctx.createGain();
  muzGain.gain.setValueAtTime(0.0001, 0);
  muzGain.gain.exponentialRampToValueAtTime(5, 0.6);
  muzGain.gain.setValueAtTime(5, tapeStop);
  muzGain.gain.linearRampToValueAtTime(0, tapeStop + 0.75);
  muz.playbackRate.setValueAtTime(1, tapeStop);
  muz.playbackRate.linearRampToValueAtTime(0.08, tapeStop + 0.75);
  muz.connect(muzGain);
  muzGain.connect(musicBus);
  muz.start(0);
  muz.stop(tapeStop + 0.8);

  const reprise = ctx.createBufferSource();
  reprise.buffer = muzak;
  const repGain = ctx.createGain();
  repGain.gain.setValueAtTime(0, endAt);
  repGain.gain.linearRampToValueAtTime(3.5, endAt + 0.4);
  repGain.gain.setValueAtTime(3.5, total - 1.2);
  repGain.gain.linearRampToValueAtTime(0, total - 0.1);
  reprise.connect(repGain);
  repGain.connect(musicBus);
  reprise.start(endAt, 0.4);

  function loopNoise(buf: AudioBuffer, from: number, to: number, gain: number, filter: (f: BiquadFilterNode) => void, fade = 0.3) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    filter(f);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, from);
    g.gain.linearRampToValueAtTime(gain, from + fade);
    g.gain.setValueAtTime(gain, to);
    g.gain.linearRampToValueAtTime(0, to + 0.05);
    src.connect(f);
    f.connect(g);
    g.connect(ambBus);
    src.start(from);
    src.stop(to + 0.1);
    return g;
  }

  const walla = loopNoise(brown, 0, breakerAt, 0.12, (f) => {
    f.type = 'bandpass';
    f.frequency.value = 520;
    f.Q.value = 0.9;
  });
  for (let t = 0.4; t < breakerAt; t += 0.13) walla.gain.linearRampToValueAtTime(0.09 + Math.random() * 0.07, t);
  const hum = (from: number, to: number) =>
    loopNoise(brown, from, to, 0.07, (f) => {
      f.type = 'lowpass';
      f.frequency.value = 220;
    });
  hum(breakerAt, DROP + 0.05);
  hum(MUSIC_END, endAt);

  const env = (g: GainNode, t: number, peak: number, attack: number, decay: number) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  };

  function osc(type: OscillatorType, freq: number, t: number, dur: number, peak: number, dest: AudioNode, attack = 0.005) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    env(g, t, peak, attack, dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
    return o;
  }

  function noiseHit(t: number, dur: number, peak: number, type: BiquadFilterType, freq: number, dest: AudioNode, q = 0.8) {
    const src = ctx.createBufferSource();
    src.buffer = white;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    env(g, t, peak, 0.002, dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
    return f;
  }

  const drums = ctx.createGain();
  drums.gain.value = 1;
  drums.connect(musicBus);
  drums.connect(roomSend);

  function kick(t: number, peak = 0.9) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    const g = ctx.createGain();
    env(g, t, peak, 0.002, 0.28);
    o.connect(g);
    g.connect(drums);
    o.start(t);
    o.stop(t + 0.35);
    noiseHit(t, 0.012, 0.25, 'highpass', 3000, drums);
  }
  function snare(t: number, peak = 0.5) {
    noiseHit(t, 0.16, peak, 'bandpass', 1900, drums, 0.6);
    noiseHit(t, 0.09, peak * 0.6, 'highpass', 5000, drums);
    osc('triangle', 190, t, 0.08, peak * 0.5, drums);
  }
  const hat = (t: number, open = false, peak = 0.16) => noiseHit(t, open ? 0.18 : 0.035, peak, 'highpass', 8000, drums);
  const crash = (t: number, peak = 0.32) => noiseHit(t, 1.6, peak, 'highpass', 4500, drums, 0.3);
  const tom = (t: number, freq: number) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.2);
    const g = ctx.createGain();
    env(g, t, 0.5, 0.002, 0.22);
    o.connect(g);
    g.connect(drums);
    o.start(t);
    o.stop(t + 0.3);
  };

  const shaper = ctx.createWaveShaper();
  shaper.curve = distortionCurve(60);
  shaper.oversample = '4x';
  const gtrTone = ctx.createBiquadFilter();
  gtrTone.type = 'lowpass';
  gtrTone.frequency.value = 3800;
  const gtrHp = ctx.createBiquadFilter();
  gtrHp.type = 'highpass';
  gtrHp.frequency.value = 85;
  const gtrOut = ctx.createGain();
  gtrOut.gain.value = 0.22;
  shaper.connect(gtrTone);
  gtrTone.connect(gtrHp);
  gtrHp.connect(gtrOut);
  gtrOut.connect(musicBus);
  gtrOut.connect(roomSend);

  function chord(t: number, root: number, dur: number, muted: boolean, peak = 0.5) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = muted ? 700 : 5200;
    const g = ctx.createGain();
    env(g, t, peak, 0.004, muted ? 0.11 : dur);
    f.connect(g);
    g.connect(shaper);
    for (const n of [root, root + 7, root + 12])
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midi(n);
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + (muted ? 0.15 : dur) + 0.05);
      }
  }

  const bassBus = ctx.createBiquadFilter();
  bassBus.type = 'lowpass';
  bassBus.frequency.value = 900;
  const bassOut = ctx.createGain();
  bassOut.gain.value = 0.42;
  bassBus.connect(bassOut);
  bassOut.connect(musicBus);
  const bass = (t: number, note: number, dur: number) => {
    osc('square', midi(note), t, dur, 0.35, bassBus);
    osc('triangle', midi(note), t, dur, 0.5, bassBus);
  };

  const leadBus = ctx.createBiquadFilter();
  leadBus.type = 'lowpass';
  leadBus.frequency.value = 3400;
  const leadOut = ctx.createGain();
  leadOut.gain.value = 0.16;
  const echo = ctx.createDelay(1);
  echo.delayTime.value = BEAT * 0.75;
  const echoFb = ctx.createGain();
  echoFb.gain.value = 0.28;
  leadBus.connect(leadOut);
  leadOut.connect(musicBus);
  leadOut.connect(echo);
  echo.connect(echoFb);
  echoFb.connect(echo);
  echoFb.connect(musicBus);
  function lead(t: number, note: number, dur: number, peak = 0.5) {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = midi(note);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.5;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(14, t + Math.min(dur, 0.35));
    lfo.connect(depth);
    depth.connect(o.detune);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.setValueAtTime(peak * 0.8, t + dur * 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
    o.connect(g);
    g.connect(leadBus);
    o.start(t);
    lfo.start(t);
    o.stop(t + dur + 0.08);
    lfo.stop(t + dur + 0.08);
  }

  const E8 = BEAT / 2;
  const totalBeats = Math.round((MUSIC_END - DROP) / BEAT);
  for (let bar = 0; bar * 4 < totalBeats; bar++) {
    const b0 = bar * 4;
    const t0 = DROP + b0 * BEAT;
    const sec = sectionAt(b0);
    const c = CHORDS[chordAt(bar)];
    const beatT = (b: number) => t0 + b * BEAT;
    const sectionStart = SECTION_BEATS.some(([, b]) => b === b0);
    const fillBar = bar % 4 === 3 && sec !== 'logo' && sec !== 'stakes';

    if (sec === 'logo') {
      if (b0 === 100) {
        crash(beatT(0), 0.45);
        kick(beatT(0), 1);
        chord(beatT(0), c.root, BEAT * 6, false, 0.6);
        chord(beatT(4), c.root, BEAT * 5, false, 0.32);
        chord(beatT(8), c.root, BEAT * 5, false, 0.2);
        bass(beatT(0), c.root - 12, BEAT * 6);
        bass(beatT(4), c.root - 12, BEAT * 5);
        lead(beatT(0), 76, BEAT * 5);
        lead(beatT(0), 80, BEAT * 5, 0.3);
        hat(beatT(4), true, 0.1);
        hat(beatT(8), true, 0.07);
      }
      continue;
    }

    if (sectionStart && sec !== 'night') crash(beatT(0));

    for (let e = 0; e < 8; e++) {
      const t = t0 + e * E8;
      const onBeat = e % 2 === 0;
      const beatIx = e / 2;
      switch (sec) {
        case 'reveal':
        case 'worlds':
        case 'gags':
          if (e === 0 || e === 4 || e === 5) kick(t);
          if (e === 2 || e === 6) snare(t);
          hat(t, e === 7);
          chord(t, c.root, E8 * 0.95, false, e === 0 ? 0.6 : 0.42);
          bass(t, c.root - 12 + (e === 6 ? 12 : 0), E8 * 0.9);
          break;
        case 'build':
          if (onBeat) kick(t);
          if (e % 4 === 2) snare(t, 0.45);
          hat(t, false, 0.12);
          chord(t, c.root, E8, true, 0.55);
          bass(t, c.root - 12, E8 * 0.8);
          break;
        case 'night':
          if (e === 0 || e === 3) kick(t, 0.7);
          if (e === 4) snare(t, 0.25);
          hat(t, false, 0.07);
          if (e === 0 || e === 3 || e === 6) chord(t, c.root, E8, true, 0.4);
          bass(t, c.root - 12 + (e === 3 || e === 7 ? 7 : 0), E8 * 0.55);
          break;
        case 'chaos':
          if (onBeat) kick(t);
          else snare(t, 0.42);
          hat(t, false, 0.14);
          chord(t, c.root, E8 * 0.95, false, 0.45);
          bass(t, c.root - 12, E8 * 0.85);
          lead(t, (e % 2 ? 19 : 24) + c.root + 12, E8 * 0.9, 0.35);
          break;
        case 'stakes': {
          const roll = bar === 24 ? 4 : 2;
          for (let k = 0; k < roll; k++) snare(t + (k * E8) / roll, 0.18 + 0.32 * ((e * roll + k) / (8 * roll)) * (bar === 24 ? 1 : 0.6));
          if (onBeat) kick(t, 0.8);
          chord(t, c.root, E8, bar === 23, 0.45);
          bass(t, c.root - 12, E8 * 0.8);
          if (bar === 24 && e >= 4) tom(t, [220, 180, 150, 120][e - 4]);
          break;
        }
      }
      if (fillBar && beatIx === 3) {
        tom(t, e === 6 ? 200 : 140);
        tom(t + E8 / 2, e === 6 ? 170 : 110);
      }
    }

    const hookBar = HOOK[bar % 4];
    if (sec === 'reveal' || sec === 'worlds' || sec === 'gags') {
      for (let e = 0; e < 8; e++) {
        const n = hookBar[e];
        if (n <= 0) continue;
        let len = 1;
        while (e + len < 8 && hookBar[e + len] === 0) len++;
        lead(t0 + e * E8, n, E8 * len * 0.95);
      }
    }
    if (sec === 'build') {
      for (let s16 = 0; s16 < 16; s16++) {
        const n = c.tones[[0, 1, 2, 1][s16 % 4]] + (s16 >= 8 ? 12 : 0);
        lead(t0 + (s16 * BEAT) / 4, n, BEAT / 4.5, 0.22);
      }
    }
  }

  const clock = { now: 0 };
  const sfxOut = ctx.createGain();
  sfxOut.connect(sfxBus);
  const engine = wireEngine(ctx, sfxOut, clock);
  const GAME_SFX = new Set<Cue>([
    'chime',
    'coin',
    'cash',
    'build',
    'demolish',
    'alert',
    'spotted',
    'caught',
    'escape',
    'click',
    'phone',
    'squeak',
    'bad',
    'good',
    'levelup',
    'climb',
    'huh',
  ]);

  for (const { t, cue } of cues) {
    clock.now = t;
    if (GAME_SFX.has(cue)) {
      engine.play(cue as Sfx);
      continue;
    }
    switch (cue) {
      case 'thunk':
        engine.play('build');
        kick(t, 0.5);
        break;
      case 'zap': {
        const o = osc('sawtooth', 120, t, 0.18, 0.12, sfxBus);
        o.frequency.exponentialRampToValueAtTime(1800, t + 0.15);
        noiseHit(t, 0.12, 0.25, 'bandpass', 4000, sfxBus, 2);
        break;
      }
      case 'breaker': {
        const o = osc('sine', 70, t, 0.5, 0.9, sfxBus);
        o.frequency.exponentialRampToValueAtTime(28, t + 0.45);
        noiseHit(t, 0.08, 0.6, 'lowpass', 900, sfxBus);
        noiseHit(t + 0.02, 0.25, 0.25, 'bandpass', 2600, sfxBus, 3);
        break;
      }
      case 'step':
        noiseHit(t, 0.05, 0.35, 'lowpass', 500, sfxBus);
        noiseHit(t + 0.07, 0.04, 0.2, 'lowpass', 700, sfxBus);
        break;
      case 'whoosh': {
        const f = noiseHit(t - 0.12, 0.3, 0.35, 'bandpass', 500, sfxBus, 1.5);
        f.frequency.setValueAtTime(400, t - 0.12);
        f.frequency.exponentialRampToValueAtTime(5000, t + 0.15);
        break;
      }
      case 'riser': {
        const dur = cue === 'riser' && t < DROP ? DROP - t : BEAT * 1.5;
        const src = ctx.createBufferSource();
        src.buffer = white;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = 2;
        f.frequency.setValueAtTime(300, t);
        f.frequency.exponentialRampToValueAtTime(7000, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.45, t + dur);
        g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
        src.connect(f);
        f.connect(g);
        g.connect(sfxBus);
        src.start(t);
        src.stop(t + dur + 0.05);
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(110, t);
        o.frequency.exponentialRampToValueAtTime(880, t + dur);
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.0001, t);
        og.gain.exponentialRampToValueAtTime(0.08, t + dur);
        og.gain.linearRampToValueAtTime(0, t + dur + 0.02);
        o.connect(og);
        og.connect(sfxBus);
        o.start(t);
        o.stop(t + dur + 0.05);
        break;
      }
      case 'hit': {
        kick(t, 1);
        crash(t, 0.4);
        const o = osc('sine', 55, t, 1.1, 0.7, sfxBus);
        o.frequency.exponentialRampToValueAtTime(38, t + 1);
        break;
      }
      case 'stamp':
        kick(t, 0.9);
        noiseHit(t, 0.18, 0.6, 'lowpass', 1200, sfxBus);
        clock.now = t + 0.05;
        engine.play('cash');
        break;
      case 'siren':
        for (let k = 0; k < 4; k++) {
          osc('square', k % 2 ? 660 : 880, t + k * 0.2, 0.17, 0.05, sfxBus);
        }
        break;
    }
  }

  const rendered = await ctx.startRendering();
  return wavBase64(rendered);
}

export function wavBase64(buf: AudioBuffer): string {
  const ch = buf.numberOfChannels;
  const len = buf.length;
  const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  data.setUint32(4, 36 + len * ch * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, ch, true);
  data.setUint32(24, SR, true);
  data.setUint32(28, SR * ch * 2, true);
  data.setUint16(32, ch * 2, true);
  data.setUint16(34, 16, true);
  str(36, 'data');
  data.setUint32(40, len * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++)
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, chans[c][i]));
      data.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
  const bytes = new Uint8Array(data.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
