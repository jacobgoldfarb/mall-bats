import { stormClock, type Weather } from '../game/weather';
import type { soundField } from './world';

const files = {
  phone: new URL('./phone.mp3', import.meta.url),
  rain: new URL('./rain.mp3', import.meta.url),
  thunder: new URL('./thunder.mp3', import.meta.url),
  crowd: new URL('./crowd.mp3', import.meta.url),
  fountain: new URL('./fountain.mp3', import.meta.url),
  hvac: new URL('./hvac.mp3', import.meta.url),
  grill: new URL('./grill.mp3', import.meta.url),
  fryer: new URL('./fryer.mp3', import.meta.url),
};
type Clip = keyof typeof files;
type Bed = Exclude<Clip, 'thunder' | 'phone'>;
// Half a second of matching audio on either side keeps encoder padding out of the loops.
const lengths = { rain: 36, crowd: 19, fountain: 15, hvac: 7, grill: 7, fryer: 5 };
interface Voice {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  pan: StereoPannerNode;
}

export class Recordings {
  private buffers = new Map<Clip, AudioBuffer>();
  private retry = new Map<Clip, number>();
  private loops = new Map<Bed, Voice>();
  private thunder?: { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode; strength: number };
  private nextThunder = 0;

  constructor(private ctx: AudioContext, private output: GainNode) {
    this.buffer('phone');
  }

  // Phone alerts go straight to the effects bus, even while the mall ambience is paused.
  playPhone(output: GainNode) {
    const buffer = this.buffer('phone');
    if (!buffer) return false;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.48;
    source.connect(gain).connect(output);
    source.start();
    return true;
  }

  // Downloads never trigger playback. The camera, weather or game can change
  // during a decode, so only the next live update may start a source.
  private buffer(id: Clip) {
    const ready = this.buffers.get(id);
    if (!ready && this.ctx.currentTime >= (this.retry.get(id) ?? 0)) {
      this.retry.set(id, Infinity);
      void fetch(files[id])
        .then((response) => {
          if (!response.ok) throw new Error(response.statusText);
          return response.arrayBuffer();
        })
        .then((data) => this.ctx.decodeAudioData(data))
        .then((decoded) => this.buffers.set(id, decoded))
        .catch(() => this.retry.set(id, this.ctx.currentTime + 30));
    }
    return ready;
  }

  private fade(id: Bed) {
    const voice = this.loops.get(id);
    if (!voice) return;
    const now = this.ctx.currentTime;
    voice.gain.gain.setTargetAtTime(0, now, 0.075);
    voice.source.stop(now + 0.5);
    this.loops.delete(id);
  }

  stop() {
    for (const id of this.loops.keys()) this.fade(id);
    if (this.thunder) {
      this.thunder.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01);
      this.thunder.source.stop(this.ctx.currentTime + 0.08);
      this.thunder = undefined;
    }
  }

  private loop(id: Bed, level: number, position: number, cutoff: number) {
    if (level < 0.0005) return this.fade(id);
    const ctx = this.ctx;
    const now = ctx.currentTime;
    let voice = this.loops.get(id);
    const attack = id === 'fryer' || id === 'grill' ? 0.055 : 0.25;
    if (!voice) {
      const buffer = this.buffer(id);
      if (!buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = 0.5;
      source.loopEnd = source.loopStart + lengths[id];
      const filter = ctx.createBiquadFilter();
      filter.Q.value = -3;
      filter.frequency.value = cutoff;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      pan.pan.value = position;
      source.connect(filter).connect(gain).connect(pan).connect(this.output);
      source.start(now, source.loopStart + Math.random() * lengths[id]);
      voice = { source, filter, gain, pan };
      this.loops.set(id, voice);
    }
    voice.filter.frequency.setTargetAtTime(cutoff, now, 0.18);
    voice.gain.gain.setTargetAtTime(level, now, attack);
    voice.pan.pan.setTargetAtTime(position, now, 0.09);
  }

  mix(field: ReturnType<typeof soundField>, weather: Weather, roof: boolean, t: number) {
    const { water, hvac, crowd, grill, fryer } = field;
    this.loop('rain', weather.rain * (roof ? 0.115 : 0.072), 0, roof ? 7200 : 2500);
    this.loop('crowd', crowd.gain * 0.095, crowd.pan, roof ? 760 : 3000);
    this.loop('fountain', water.gain * 0.067, water.pan, roof ? 900 : 4600);
    this.loop('hvac', hvac.gain * 0.075, hvac.pan, 1500);
    this.loop('grill', grill.gain * 0.062, grill.pan, 5600);
    this.loop('fryer', fryer.gain * 0.065, fryer.pan, 5300);

    const ctx = this.ctx;
    const level = weather.storm * (roof ? 0.24 : 0.17);
    const cutoff = roof ? 3200 : 1150;
    if (this.thunder) {
      this.thunder.filter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.18);
      this.thunder.gain.gain.setTargetAtTime(level * this.thunder.strength, ctx.currentTime, 0.18);
      return;
    }
    // Warm the file as the storm front arrives. The flash is timed by the renderer.
    const buffer = weather.storm > 0 && this.buffer('thunder');
    if (!buffer || weather.storm <= 0.45 || stormClock(t) >= 10 || ctx.currentTime < this.nextThunder) return;
    this.nextThunder = ctx.currentTime + 12;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    const distance = Math.random();
    const strength = 1 - 0.44 * distance;
    gain.gain.value = level * strength;
    source.playbackRate.value = 1 - 0.15 * distance;
    source.connect(filter).connect(gain).connect(this.output);
    source.start(ctx.currentTime + 0.34 + distance * 1.2);
    this.thunder = { source, gain, filter, strength };
    source.onended = () => {
      if (this.thunder?.source === source) this.thunder = undefined;
    };
  }
}
