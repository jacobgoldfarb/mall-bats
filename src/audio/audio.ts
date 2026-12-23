import { stormClock, weatherAt } from '../game/weather';
import type { Sfx } from '../game/ops';
import { Instruments, midi } from './instruments';
import { BPM, PA_CHIME, TITLE, measure, scoreStep, type AudioScene, type Cue } from './score';

export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  music!: GainNode;
  sfxBus!: GainNode;
  ambience!: GainNode;
  filter!: BiquadFilterNode;
  reverb!: ConvolverNode;
  wet!: GainNode;
  private musicFader!: GainNode;
  private instruments?: Instruments;
  private scene = TITLE;
  private bar = measure('title', 0);
  private nextBar: Partial<Record<Cue, number>> = {};
  private tune = 1;
  private tempo = BPM.title;
  private dangerUntil = 0;
  private nextBeat = 0;
  private beat = 0;
  private hum: AudioBufferSourceNode | null = null;
  volume = { master: 0.8, music: 0.55, sfx: 0.8 };
  muted = false;

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 6000;
    this.filter.Q.value = 0.6;
    this.musicFader = ctx.createGain();
    this.musicFader.gain.value = this.volume.music;
    this.filter.connect(this.musicFader).connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0.85;
    this.music.connect(this.filter);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(3.2);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.35;
    const send = ctx.createBiquadFilter();
    send.type = 'highpass';
    send.frequency.value = 210;
    this.music.connect(send).connect(this.reverb);
    this.reverb.connect(this.wet);
    this.wet.connect(this.filter);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.ambience = ctx.createGain();
    this.ambience.gain.value = 0;
    this.ambience.connect(this.master);
    this.startHum();
    this.applyVolume();
    this.mix();
    this.nextBeat = ctx.currentTime + 0.1;
    window.setInterval(() => this.schedule(), 50);
  }

  applyVolume() {
    if (!this.ctx) return;
    const m = this.muted ? 0 : this.volume.master;
    this.master.gain.setTargetAtTime(m, this.ctx.currentTime, 0.05);
    this.setMusicVolume();
    this.sfxBus.gain.setTargetAtTime(this.volume.sfx, this.ctx.currentTime, 0.05);
  }

  // Make room for announcements and alarms. Moving the slider during a cue
  // cancels the pending restore, including when the new setting is zero.
  private setMusicVolume(duckSeconds = 0) {
    if (!this.musicFader) return;
    const t = this.ctx!.currentTime;
    const gain = this.musicFader.gain;
    gain.cancelScheduledValues(t);
    if (duckSeconds) gain.setTargetAtTime(this.volume.music * 0.55, t, 0.025);
    gain.setTargetAtTime(this.volume.music, t + duckSeconds, duckSeconds ? 0.26 : 0.04);
  }

  private impulse(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }

  private startHum() {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    src.connect(lp);
    lp.connect(this.ambience);
    src.start();
    this.hum = src;
  }

  setScene(next: AudioScene) {
    const prev = this.scene;
    if (next.cue === prev.cue && next.inCeiling === prev.inCeiling && next.decay === prev.decay && next.danger === prev.danger && next.blackout === prev.blackout) return;
    this.scene = next;
    if (next.cue === 'title' && this.ctx) this.air?.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    if (!this.ctx) return;
    if (prev.danger && !next.danger) this.dangerUntil = this.ctx.currentTime + 1.5;
    if (next.cue === 'title' || next.cue === 'won' || next.cue === 'lost') this.dangerUntil = 0;
    this.mix();
  }

  private mix() {
    const t = this.ctx!.currentTime;
    const { cue, inCeiling, decay, blackout } = this.scene;
    const night = cue === 'night';
    const open = cue === 'open' || cue === 'title' || cue === 'won';
    const cutoff = blackout ? 480 : inCeiling ? 1100 : night ? 4200 : 8900;
    this.filter.frequency.setTargetAtTime(cutoff * (1 - decay * 0.38), t, 0.18);
    this.wet.gain.setTargetAtTime((open ? 0.32 : 0.54) + decay * 0.38, t, 0.5);
    this.music.gain.setTargetAtTime(blackout ? 0.45 : open ? 0.97 : 0.74, t, 0.35);
    this.ambience.gain.setTargetAtTime(night ? (inCeiling ? 0.085 : 0.045) : inCeiling ? 0.04 : 0.02, t, 0.8);
    this.hum?.playbackRate.setTargetAtTime(inCeiling ? 0.8 : 1, t, 0.5);
  }

  private schedule() {
    const now = this.ctx!.currentTime;
    // A throttled tab can miss many bars. Resume the phrase without replaying a burst.
    if (this.nextBeat < now) this.nextBeat = now + 0.02;
    while (this.nextBeat < now + 0.25) {
      const target = BPM[this.scene.cue] - this.scene.decay * 16;
      this.tempo += (target - this.tempo) * 0.15;
      const eighth = 30 / this.tempo;
      this.playStep(this.beat++, this.nextBeat, eighth);
      this.nextBeat += eighth;
    }
  }

  private playStep(step: number, time: number, eighth: number) {
    const { cue, decay, danger, blackout } = this.scene;
    const pos = step % 8;
    if (pos === 0) {
      // Change charts only on the downbeat. Pick up at the next phrase on a
      // return visit, so even at 8x speed players hear more than the intro.
      let bar = this.nextBar[cue] ?? 0;
      if (cue !== this.bar.cue) bar = cue === 'won' || cue === 'lost' || cue === 'title' ? 0 : Math.ceil(bar / 4) * 4;
      this.bar = measure(cue, bar);
      this.tune = Math.pow(2, (-decay * 1.6) / 12);
      this.nextBar[cue] = bar + 1;
    }
    if (this.muted || !this.volume.music || !this.volume.master) return;
    this.instruments ??= new Instruments(this.ctx!, this.music, this.noise());
    for (const note of scoreStep(this.bar, pos, danger || time < this.dangerUntil, blackout)) {
      this.instruments.play(note, time, eighth, this.tune);
    }
  }

  private noiseBuf: AudioBuffer | null = null;
  private noise(): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, slide?: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g);
    g.connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(dur: number, freq: number, gain: number, delay = 0) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  private nextWeather = 0;
  private nextKeys = 0;
  private nextThunder = 0;
  private air?: { gain: GainNode; filter: BiquadFilterNode };

  environment(time: number, seed: number, t: number, keys: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.currentTime < this.nextWeather) return;
    const now = ctx.currentTime;
    this.nextWeather = now + 0.2;
    if (!this.air) {
      const src = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
      const wave = buffer.getChannelData(0);
      for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1;
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.sfxBus);
      src.start();
      this.air = { gain, filter };
    }
    const { rain, wind, snow, storm } = weatherAt(time, seed);
    const roof = this.scene.inCeiling;
    const gust = 0.72 + 0.2 * Math.sin(t / 71) + 0.08 * Math.sin(t / 16);
    this.air.filter.frequency.setTargetAtTime(240 + wind * 420 * gust + rain * (roof ? 1950 : 820), now, 0.5);
    this.air.gain.gain.setTargetAtTime((0.04 * wind * gust + 0.022 * rain + 0.01 * snow) * (roof ? 1 : 0.55), now, 0.35);
    if (this.muted || !this.volume.sfx) return;
    if (rain > 0.1 && Math.random() < 0.74) {
      this.burst(0.08, 950 + Math.random() * 1500, rain * (roof ? 0.04 : 0.012), Math.random() * 0.18);
    }
    if (storm > 0.45 && stormClock(t) < 10 && now > this.nextThunder) {
      this.nextThunder = now + 12;
      for (let i = 0; i < 7; i++) this.burst(0.46, 150 - i * 13, storm * (0.7 - i * 0.08), 0.45 + i * 0.19);
    }
    if (keys > 0 && now > this.nextKeys) {
      this.nextKeys = now + 3.7 + Math.random() * 2;
      [2970, 4070, 3610].forEach((f, i) => this.tone(f, 0.09, 'sine', keys * 0.009, i * 0.045));
    }
  }

  private nextCourtSound = 0;

  court(name: 'splash' | 'sizzle' | 'clink' | 'pickup', gain: number) {
    if (!this.ctx || this.muted || !this.volume.sfx || gain <= 0 || this.ctx.currentTime < this.nextCourtSound) return;
    this.nextCourtSound = this.ctx.currentTime + 0.48;
    switch (name) {
      case 'sizzle':
        this.burst(0.48, 4200, 0.055 * gain);
        this.burst(0.34, 5800, 0.035 * gain, 0.13);
        break;
      case 'clink':
        this.burst(0.1, 700, 0.075 * gain);
        this.tone(1180, 0.09, 'sine', 0.018 * gain, 0.06);
        break;
      case 'pickup':
        this.tone(1318, 0.32, 'sine', 0.021 * gain);
        this.tone(2672, 0.15, 'sine', 0.009 * gain);
        break;
      case 'splash':
        this.burst(0.24, 2450, 0.05 * gain);
        this.tone(440, 0.08, 'sine', 0.038 * gain, 0, 980);
        this.tone(750, 0.07, 'sine', 0.019 * gain, 0.09, 1300);
    }
  }

  play(name: Sfx) {
    if (!this.ctx || this.muted || !this.volume.sfx) return;
    if (name === 'chime' || name === 'caught' || name === 'levelup') this.setMusicVolume(1.1);
    if (name === 'spotted' || name === 'alert') this.setMusicVolume(0.5);
    switch (name) {
      case 'ladder':
        for (let i = 0; i < 3; i++) {
          this.burst(0.12, 740, 0.14, i * 0.18);
          this.tone(810 + 95 * i, 0.25, 'triangle', 0.055, i * 0.18);
        }
        break;
      case 'chime':
        PA_CHIME.forEach((n, i) => this.tone(midi(n), [1.2, 1.6, 1.8][i], 'sine', this.scene.inCeiling ? 0.061 : i === 2 ? 0.1 : 0.12, i * 0.38));
        break;
      case 'coin':
        this.tone(1568, 0.08, 'square', 0.04);
        this.tone(2093, 0.25, 'square', 0.04, 0.07);
        break;
      case 'cash':
        this.burst(0.12, 3000, 0.12);
        this.tone(2637, 0.4, 'triangle', 0.08, 0.08);
        this.tone(3136, 0.5, 'triangle', 0.06, 0.12);
        break;
      case 'build':
        this.burst(0.08, 400, 0.25);
        this.tone(110, 0.12, 'sine', 0.2);
        break;
      case 'demolish':
        this.burst(0.25, 800, 0.2);
        this.tone(180, 0.2, 'sawtooth', 0.05, 0, 60);
        break;
      case 'alert':
        this.tone(880, 0.18, 'square', 0.05);
        this.tone(660, 0.3, 'square', 0.05, 0.2);
        break;
      case 'spotted':
        this.tone(1200, 0.1, 'square', 0.07);
        this.tone(1200, 0.1, 'square', 0.07, 0.15);
        this.tone(1600, 0.25, 'square', 0.07, 0.3);
        break;
      case 'caught':
        this.tone(392, 0.4, 'sawtooth', 0.07);
        this.tone(311, 0.4, 'sawtooth', 0.07, 0.35);
        this.tone(262, 0.9, 'sawtooth', 0.07, 0.7);
        break;
      case 'escape':
        this.tone(523, 0.12, 'triangle', 0.08);
        this.tone(784, 0.3, 'triangle', 0.08, 0.1);
        break;
      case 'click':
        this.tone(1800, 0.03, 'square', 0.025);
        break;
      case 'pagerClose':
        this.burst(0.035, 2300, 0.18);
        this.tone(540, 0.048, 'triangle', 0.06, 0.012, 180);
        this.burst(0.026, 980, 0.1, 0.052);
        break;
      case 'phone':
        for (const delay of [0, 0.23]) {
          this.tone(108, 0.17, 'sawtooth', 0.021, delay, 128);
          this.tone(1318, 0.075, 'square', 0.029, delay + 0.045);
        }
        break;
      case 'squeak':
        this.tone(1800, 0.15, 'sine', 0.08, 0, 2600);
        this.tone(2200, 0.2, 'sine', 0.07, 0.18, 1500);
        break;
      case 'bad':
        this.tone(220, 0.5, 'triangle', 0.1, 0, 140);
        break;
      case 'good':
        this.tone(659, 0.15, 'triangle', 0.07);
        this.tone(784, 0.15, 'triangle', 0.07, 0.1);
        this.tone(1047, 0.35, 'triangle', 0.07, 0.2);
        break;
      case 'levelup':
        [523, 659, 784].forEach((f, i) => this.tone(f, 0.12, 'square', 0.045, i * 0.09));
        this.tone(1047, 0.8, 'square', 0.05, 0.3);
        this.tone(784, 0.8, 'triangle', 0.06, 0.3);
        this.tone(659, 0.8, 'triangle', 0.05, 0.3);
        this.burst(0.35, 6000, 0.04, 0.3);
        [2093, 2637, 3136, 4186].forEach((f, i) => this.tone(f, 0.14, 'sine', 0.03, 0.5 + i * 0.07));
        break;
      case 'climb':
        this.burst(0.05, 1200, 0.1);
        this.burst(0.05, 1000, 0.1, 0.12);
        break;
      case 'huh':
        this.tone(300, 0.25, 'sine', 0.06, 0, 420);
        break;
    }
  }
}

export const audio = new AudioEngine();
