import type { GameState } from '../game/state';
import type { Recordings } from './recordings';
import { soundField, type Listener } from './world';
import { weatherAt } from '../game/weather';
import type { Sfx } from '../game/ops';
import { Instruments, midi } from './instruments';
import { BPM, PA_CHIME, TITLE, measure, scoreStep, type AudioScene, type Cue } from './score';
import { TapeDeck } from './tapes';

export interface MusicPreview {
  cue?: Cue;
  hold: boolean;
  mix: Partial<Pick<AudioScene, 'inCeiling' | 'danger' | 'searching' | 'blackout'>>;
  reset(): void;
}

export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  music!: GainNode;
  sfxBus!: GainNode;
  ambience!: GainNode;
  private ambientSfx!: GainNode;
  private recordings?: Recordings;
  private paused = false;
  filter!: BiquadFilterNode;
  reverb!: ConvolverNode;
  wet!: GainNode;
  private musicOutput!: GainNode;
  private musicFader!: GainNode;
  private deck?: TapeDeck;
  private preview?: MusicPreview;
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
    this.connectMusic(ctx);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    // Keep weather and incidental sounds separate from buttons and alerts.
    this.ambientSfx = ctx.createGain();
    this.ambientSfx.gain.value = 0;
    this.ambientSfx.connect(this.sfxBus);
    // Load the sample player after the first audio gesture. A failed download
    // still leaves the music, alerts and synthesized weather working.
    void import('./recordings').then(({ Recordings }) => {
      this.recordings = new Recordings(ctx, this.ambientSfx);
    }).catch((error) => console.warn('Could not load ambient audio', error));
    this.ambience = ctx.createGain();
    this.ambience.gain.value = 0;
    this.ambience.connect(this.sfxBus);
    this.startHum();
    this.applyVolume();
    this.mix();
    this.nextBeat = ctx.currentTime + 0.1;
    window.setInterval(() => this.schedule(), 50);
  }

  private connectMusic(ctx: AudioContext) {
    const impulse = this.reverb?.buffer ?? this.impulse(3.2);
    this.musicOutput = ctx.createGain();
    this.musicOutput.connect(this.filter);
    this.music = ctx.createGain();
    this.music.gain.value = 0.85;
    this.music.connect(this.musicOutput);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulse;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.35;
    const send = ctx.createBiquadFilter();
    send.type = 'highpass';
    send.frequency.value = 210;
    this.music.connect(send).connect(this.reverb).connect(this.wet).connect(this.musicOutput);
  }

  // Stopping the scheduler leaves queued notes and several seconds of room
  // sound. Fade both paths together, then give the preview a fresh input.
  private silenceMusic() {
    if (!this.instruments && !this.deck?.current) return;
    const ctx = this.ctx!;
    const old = this.musicOutput;
    old.gain.setValueAtTime(1, ctx.currentTime);
    old.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.025);
    window.setTimeout(() => old.disconnect(), 100);
    this.deck?.stop(0.01);
    this.instruments = undefined;
    this.connectMusic(ctx);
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

  setScene(next: AudioScene, paused = false) {
    const prev = this.scene;
    // The programme can change without any change to the room mix.
    this.scene = next;
    const changedRun = next.run !== prev.run || (next.run === undefined && next.cue !== prev.cue);
    if (!changedRun && paused === this.paused && next.cue === prev.cue && next.inCeiling === prev.inCeiling
      && next.decay === prev.decay && next.danger === prev.danger && next.searching === prev.searching && next.blackout === prev.blackout)
      return;
    if (paused !== this.paused) {
      this.paused = paused;
      this.nextWeather = 0;
    }
    if (!this.ctx) return;
    if (prev.danger && !next.danger) this.dangerUntil = this.ctx.currentTime + 1.5;
    const finished = next.run === undefined;
    if (changedRun && this.preview) {
      this.silenceMusic();
      this.beat = 0;
      this.nextBeat = this.ctx.currentTime + 0.08;
    }
    if (changedRun || (next.blackout && !this.preview?.hold)) {
      const resume = this.deck?.stop();
      if (resume !== undefined) this.nextBeat = Math.min(this.nextBeat, resume);
    }
    if (changedRun) {
      this.preview?.reset();
      this.preview = undefined;
      this.deck = undefined;
      this.dangerUntil = 0;
    }
    if (finished || paused) this.recordings?.stop();
    this.mix();
  }

  get nowPlaying() {
    return { cue: this.bar.cue, track: this.deck?.current, scene: this.scene };
  }

  // A preview can hold the chart for a tape or pin a live theme. Keep the
  // actual scene intact so normal playback always returns to the current shift.
  previewMusic(preview: MusicPreview | undefined, action: 'mix' | 'restart' | 'pause' = 'mix') {
    if (!__DEV_TOOLS__) return;
    this.start();
    this.preview = preview;
    if (action !== 'mix') this.silenceMusic();
    if (action === 'restart') {
      this.beat = 0;
      this.nextBeat = this.ctx!.currentTime + 0.08;
      if (preview?.cue) this.nextBar[preview.cue] = 0;
    }
    this.mix();
    if (preview?.hold) {
      this.deck ??= new TapeDeck(this.ctx!, () => this.music);
      return this.deck;
    }
  }

  private get musicScene() {
    if (!this.preview) return this.scene;
    return { ...this.scene, ...this.preview.mix, cue: this.preview.cue ?? this.scene.cue };
  }

  private mix() {
    const t = this.ctx!.currentTime;
    const { cue, inCeiling, decay, blackout, danger, searching } = this.musicScene;
    const night = cue === 'night';
    const open = cue === 'open' || cue === 'title' || cue === 'won';
    // As Dale lifts the tile the room goes dry. Ease the space back in
    // when the beam is gone. The same gesture works over either score.
    const cutoff = blackout ? 480 : searching ? (inCeiling ? 680 : 1700) : inCeiling ? 1100 : night ? 4200 : 8900;
    const room = (open ? 0.32 : 0.54) + decay * 0.38;
    const level = open ? 0.97 : 0.74;
    this.filter.frequency.setTargetAtTime(cutoff * (1 - decay * 0.38), t, 0.18);
    this.wet.gain.setTargetAtTime(searching ? room * 0.3 : room, t, searching ? 0.18 : 0.65);
    this.music.gain.setTargetAtTime(blackout ? 0.45 : level * (searching ? 0.76 : danger ? 0.9 : 1), t, 0.35);
    const roof = this.scene.inCeiling;
    const hum = this.scene.cue === 'night' ? (roof ? 0.085 : 0.045) : roof ? 0.04 : 0.02;
    this.ambience.gain.setTargetAtTime(this.paused ? 0 : hum, t, this.paused ? 0.01 : 0.8);
    this.ambientSfx.gain.setTargetAtTime(this.paused || this.scene.cue === 'title' ? 0 : 1, t, this.paused ? 0.01 : 0.06);
    this.hum?.playbackRate.setTargetAtTime(roof ? 0.8 : 1, t, 0.5);
  }

  private schedule() {
    if (this.preview?.hold) return;
    const now = this.ctx!.currentTime;
    // A throttled tab can miss many bars. Resume the phrase without replaying a burst.
    if (this.nextBeat < now) this.nextBeat = now + 0.02;
    while (this.nextBeat < now + 0.25) {
      if (this.beat % 8 === 0 && !this.preview && this.scene.run !== undefined && !this.paused && !this.muted
        && this.volume.music && this.volume.master && this.nextBeat >= this.dangerUntil)
      {
        this.deck ??= new TapeDeck(this.ctx!, () => this.music);
        const phraseEnd = this.bar.cue !== this.scene.cue || (this.bar.bar + 1) % 4 === 0;
        const resume = this.deck.onBar(this.scene, this.nextBeat, phraseEnd);
        if (resume !== undefined) {
          // Hold the chart here. Clock changes still move the room mix, but
          // the next live downbeat lands in the recording's natural decay.
          this.nextBeat = resume;
          break;
        }
      }
      const target = BPM[this.musicScene.cue] - this.scene.decay * 16;
      this.tempo += (target - this.tempo) * 0.15;
      const eighth = 30 / this.tempo;
      this.playStep(this.beat++, this.nextBeat, eighth);
      this.nextBeat += eighth;
    }
  }

  private playStep(step: number, time: number, eighth: number) {
    const { cue, decay, danger, blackout } = this.musicScene;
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

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, slide?: number, output = this.sfxBus) {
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
    g.connect(output);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(dur: number, freq: number, gain: number, delay = 0, output = this.sfxBus) {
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
    g.connect(output);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  private nextWeather = 0;
  private nextKeys = 0;
  private nextReplacementKeys = 0;
  private lastBusker = -Infinity;
  private nextArcade = 0;
  private heardWhistle?: number;
  private heardPet?: number;
  private air?: { gain: GainNode; filter: BiquadFilterNode };

  environment(s: GameState, view: Listener, t: number) {
    const ctx = this.ctx;
    if (!ctx || this.paused || ctx.currentTime < this.nextWeather) return;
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
      src.connect(filter).connect(gain).connect(this.ambientSfx);
      src.start();
      this.air = { gain, filter };
    }
    const weather = weatherAt(s.time, s.seed);
    const { wind, snow } = weather;
    const roof = this.scene.inCeiling;
    const gust = 0.72 + 0.2 * Math.sin(t / 71) + 0.08 * Math.sin(t / 16);
    this.air.filter.frequency.setTargetAtTime(240 + wind * 420 * gust, now, 0.5);
    this.air.gain.gain.setTargetAtTime((0.04 * wind * gust + 0.01 * snow) * (roof ? 1 : 0.55), now, 0.35);
    if (this.muted || !this.volume.sfx || !this.volume.master) {
      this.recordings?.stop();
      return;
    }
    const field = soundField(s, view, roof);
    this.recordings?.mix(field, weather, roof, t);
    const { keys, replacementKeys, gary, busker, arcade } = field;
    if (keys > 0 && now > this.nextKeys) {
      this.nextKeys = now + 3.7 + Math.random() * 2;
      [2970, 4070, 3610].forEach((f, i) => this.tone(f, 0.09, 'sine', keys * 0.009, i * 0.045, undefined, this.ambientSfx));
    }
    if (replacementKeys > 0.05 && now > this.nextReplacementKeys) {
      this.nextReplacementKeys = now + 4.5;
      [2160, 2900, 2200, 3300].forEach((f, i) =>
        this.tone(f, 0.12, 'sine', replacementKeys * 0.009, i * 0.025, undefined, this.ambientSfx)
      );
    }
    if (gary > 0.05 && (s.flags.garyFeedingUntil ?? 0) > s.time && this.heardPet !== s.flags.garyFedAt) {
      this.heardPet = s.flags.garyFedAt;
      this.tone(1570, 0.09, 'square', 0.013 * gary, 0, undefined, this.ambientSfx);
      this.tone(2090, 0.17, 'square', 0.013 * gary, 0.1, undefined, this.ambientSfx);
    }
    // Keep incidental melodies out of a solo preview without muting alerts.
    if (this.preview?.hold || this.preview?.cue) return;
    // Play the hook as Gary stops to listen unless it has just sounded.
    if (busker > 0.1 && now - this.lastBusker > (field.listening ? 4 : 17)) {
      this.lastBusker = now;
      this.courtTune(busker, false);
    }
    if (gary > 0.05 && s.time - (s.flags.garyWhistledAt ?? NaN) < 8 && this.heardWhistle !== s.flags.garyWhistledAt) {
      this.heardWhistle = s.flags.garyWhistledAt;
      this.courtTune(gary, true);
    }
    if (arcade > 0.1 && now > this.nextArcade) {
      this.nextArcade = now + 23;
      // Both machines finish together. The one through the tile is softer.
      [72, 76, 79, 84].forEach((pitch, i) => {
        this.tone(midi(pitch), 0.21, 'square', arcade * (roof ? 0.013 : 0.004), i * 0.1, undefined, this.ambientSfx);
        this.tone(midi(pitch + 7), 0.24, 'triangle', arcade * (roof ? 0.009 : 0.025), i * 0.1, undefined, this.ambientSfx);
      });
    }
  }

  // One short phrase, picked on the guitar or whistled an octave higher.
  private courtTune(gain: number, whistle: boolean) {
    const ctx = this.ctx!;
    for (const [beat, pitch, length] of [[0, 67, 1], [1, 69, 1], [2, 74, 2], [5, 72, 2]]) {
      const delay = beat * 0.19;
      if (!whistle) {
        this.tone(midi(pitch), 0.48, 'triangle', gain * 0.045, delay, undefined, this.ambientSfx);
        this.tone(midi(pitch + 12), 0.13, 'sine', gain * 0.016, delay, undefined, this.ambientSfx);
        continue;
      }
      const start = ctx.currentTime + delay;
      const end = start + 0.18 * length;
      const voice = ctx.createOscillator();
      const envelope = ctx.createGain();
      const hz = midi(pitch + 12);
      voice.frequency.setValueAtTime(hz * 0.93, start);
      voice.frequency.linearRampToValueAtTime(hz, start + 0.055);
      voice.frequency.linearRampToValueAtTime(hz * 0.99, end);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(gain * 0.025, start + 0.035);
      envelope.gain.linearRampToValueAtTime(gain * 0.017, end - 0.04);
      envelope.gain.linearRampToValueAtTime(0, end);
      voice.connect(envelope).connect(this.ambientSfx);
      voice.start(start);
      voice.stop(end);
    }
  }

  private nextCourtSound = 0;

  court(name: 'splash' | 'clink' | 'pickup', gain: number) {
    if (!this.ctx || this.paused || this.muted || !this.volume.sfx || gain <= 0 || this.ctx.currentTime < this.nextCourtSound) return;
    this.nextCourtSound = this.ctx.currentTime + 0.48;
    switch (name) {
      case 'clink':
        this.burst(0.1, 700, 0.075 * gain, 0, this.ambientSfx);
        this.tone(1180, 0.09, 'sine', 0.018 * gain, 0.06, undefined, this.ambientSfx);
        break;
      case 'pickup':
        this.tone(1318, 0.32, 'sine', 0.021 * gain, 0, undefined, this.ambientSfx);
        this.tone(2672, 0.15, 'sine', 0.009 * gain, 0, undefined, this.ambientSfx);
        break;
      case 'splash':
        this.burst(0.24, 2450, 0.05 * gain, 0, this.ambientSfx);
        this.tone(440, 0.08, 'sine', 0.038 * gain, 0, 980, this.ambientSfx);
        this.tone(750, 0.07, 'sine', 0.019 * gain, 0.09, 1300, this.ambientSfx);
    }
  }

  play(name: Sfx) {
    if (!this.ctx || this.muted || !this.volume.sfx) return;
    if (name === 'chime' || name === 'caught' || name === 'levelup') this.setMusicVolume(1.1);
    if (name === 'spotted' || name === 'alert') this.setMusicVolume(0.5);
    switch (name) {
      case 'knockBack':
        for (const delay of [0.48, 0.66]) {
          this.burst(0.065, 650, 0.14, delay);
          this.tone(245, 0.12, 'triangle', 0.16, delay, 105);
        }
        break;
      case 'ladder':
        for (let i = 0; i < 3; i++) {
          this.burst(0.12, 740, 0.14, i * 0.18);
          this.tone(810 + 95 * i, 0.25, 'triangle', 0.055, i * 0.18);
        }
        break;
      case 'chime':
        PA_CHIME.forEach((n, i) =>
          this.tone(midi(n), [1.2, 1.6, 1.8][i], 'sine', this.scene.inCeiling ? 0.061 : i === 2 ? 0.1 : 0.12, i * 0.38)
        );
        break;
      case 'splash':
        this.burst(0.14, 2000, 0.07);
        this.tone(540, 0.085, 'sine', 0.045, 0, 1130);
        this.tone(760, 0.085, 'sine', 0.04, 0.05, 1420);
        this.tone(2100, 0.22, 'triangle', 0.055, 0.24);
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
      case 'phoneOpen':
        this.burst(0.03, 1600, 0.11);
        this.burst(0.04, 3600, 0.17, 0.105);
        this.tone(740, 0.046, 'triangle', 0.06, 0.11, 350);
        break;
      case 'phoneClose':
        this.burst(0.035, 2300, 0.18);
        this.tone(540, 0.048, 'triangle', 0.06, 0.012, 180);
        this.burst(0.026, 980, 0.1, 0.052);
        break;
      case 'phone':
        this.setMusicVolume(1.3);
        if (!this.recordings?.playPhone(this.sfxBus)) {
          for (const delay of [0, 0.76]) this.tone(125, 0.55, 'sawtooth', 0.04, delay, 145);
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
