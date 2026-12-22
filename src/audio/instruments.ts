import type { Note } from './score';

export const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/** All voices share the mall's room sound, but sit at different points in stereo. */
export class Instruments {
  private reed?: PeriodicWave;

  constructor(private ctx: BaseAudioContext, private output: AudioNode, private noise: AudioBuffer) {}

  private envelope(t: number, duration: number, peak: number, attack: number, sustain: number, pan = 0) {
    const g = this.ctx.createGain();
    const end = t + duration;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(peak * sustain, end);
    g.gain.linearRampToValueAtTime(0, end + 0.045);
    if (pan) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(this.output);
    } else g.connect(this.output);
    return g;
  }

  private osc(type: OscillatorType, freq: number, t: number, duration: number, dest: AudioNode) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(dest);
    o.start(t);
    o.stop(t + duration + 0.05);
    return o;
  }

  private hit(t: number, duration: number, gain: number, hat: boolean) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = hat ? 'highpass' : 'bandpass';
    filter.frequency.value = hat ? 6900 : 2100;
    filter.Q.value = hat ? 0.65 : 0.85;
    const g = this.envelope(t, duration, gain, 0.002, 0.006, hat ? 0.34 : -0.18);
    source.connect(filter).connect(g);
    source.start(t, Math.random() * 0.12);
    source.stop(t + duration + 0.05);
  }

  // A tine's bright attack dies out much faster than its fundamental.
  private tine(f: number, t: number, d: number, v: number, pan: number, bell: boolean) {
    const g = this.envelope(t, d, v, bell ? 0.009 : 0.006, bell ? 0.09 : 0.14, pan);
    const carrier = this.osc('sine', f, t, d, g);
    const mod = this.ctx.createGain();
    mod.gain.setValueAtTime(f * (bell ? 1.08 : 1.7), t);
    mod.gain.exponentialRampToValueAtTime(f * 0.08, t + (bell ? 0.16 : 0.45));
    this.osc('sine', f * (bell ? 3.002 : 2.001), t, d, mod);
    mod.connect(carrier.frequency);
    if (bell) {
      const shimmer = this.envelope(t, d, v * 0.32, 0.024, 0.18, -pan);
      this.osc('triangle', f * 1.004, t, d, shimmer);
    } else {
      const strike = this.envelope(t, 0.105, v * 0.13, 0.002, 0.005, pan);
      this.osc('sine', f * 7.02, t, 0.105, strike);
    }
  }

  // Soft rompler reed. Scoop into the note, then bring in vibrato as it holds.
  private wind(f: number, t: number, d: number, v: number) {
    this.reed ??= this.ctx.createPeriodicWave(new Float32Array(8), new Float32Array([0, 1, 0.4, 0.18, 0.15, 0.07, 0.04, 0.025]));
    const g = this.envelope(t, d, v * 0.089, 0.058, 0.32, -0.14);
    const o = this.osc('sine', f, t, d, g);
    o.setPeriodicWave(this.reed);
    o.detune.setValueAtTime(-28, t);
    o.detune.linearRampToValueAtTime(0, t + 0.075);
    const depth = this.ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(10, t + 0.45);
    this.osc('sine', 5.2, t, d, depth);
    depth.connect(o.detune);
  }

  play(note: Note, time: number, eighth: number, tune: number) {
    const t = time + note.offset * eighth;
    const d = note.length * eighth;
    const v = note.velocity;
    const f = midi(note.pitch) * tune;
    switch (note.voice) {
      case 'keys':
        this.tine(f, t, d, v * 0.054, (note.pitch - 61) / 15, false);
        break;
      case 'reed':
        this.wind(f, t, d, v);
        break;
      case 'bell':
        this.tine(f, t, d + 0.1, v * 0.083, 0.16, true);
        this.tine(f, t + eighth * 1.5, d, v * 0.022, -0.58, true);
        break;
      case 'pad':
        for (const side of [-1, 1]) {
          const swell = this.envelope(t, d + 0.35, v * 0.019, 0.55, 0.24, side * 0.78);
          this.osc('triangle', f * (1 + side * 0.003), t, d + 0.35, swell);
        }
        break;
      case 'pluck': {
        const pan = note.pitch % 2 ? 0.36 : -0.36;
        const body = this.envelope(t, d, v * 0.096, 0.006, 0.048, pan);
        this.osc('triangle', f, t, d, body);
        const pick = this.envelope(t, 0.15, v * 0.044, 0.003, 0.008, pan);
        this.osc('sine', f * 2.003, t, 0.15, pick);
        break;
      }
      case 'bass': {
        const body = this.envelope(t, d, v * 0.107, 0.014, 0.16);
        const o = this.osc('triangle', f, t, d, body);
        o.frequency.setValueAtTime(f * 1.04, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.055);
        this.osc('sine', f * 2, t, d, this.envelope(t, d, v * 0.039, 0.009, 0.025));
        break;
      }
      case 'kick': {
        const o = this.osc('sine', 145, t, d, this.envelope(t, d, v * 0.18, 0.003, 0.007));
        o.frequency.setValueAtTime(145, t);
        o.frequency.exponentialRampToValueAtTime(54, t + 0.075);
        o.frequency.exponentialRampToValueAtTime(45, t + d);
        break;
      }
      case 'rim':
        this.hit(t, d, v * 0.18, false);
        this.osc('triangle', 196, t, 0.105, this.envelope(t, 0.105, v * 0.075, 0.002, 0.01));
        this.osc('sine', 493, t, 0.05, this.envelope(t, 0.05, v * 0.04, 0.002, 0.01));
        break;
      case 'hat':
        this.hit(t, d, v * 0.078, true);
        break;
    }
  }
}
