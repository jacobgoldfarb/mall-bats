import { KIOSK_LEVEL } from '../game/defs';
import type { GameState } from '../game/state';
import { AUCTION_DAY, dayOf, type Phase } from '../game/time';
import type { AudioScene } from './score';

// One-shots. The return point is in the last note's decay, before the quiet
// tail of the recording. All five go through the same PA as the live score.
const tapes = {
  straws: { url: new URL('./music/two-straws.mp3', import.meta.url), gain: 0.40, tail: 1.1 },
  stock: { url: new URL('./music/dead-stock.mp3', import.meta.url), gain: 0.35, tail: 3.1 },
  anchor: { url: new URL('./music/anchor-tenant.mp3', import.meta.url), gain: 0.40, tail: 0.9 },
  snow: { url: new URL('./music/salt-on-the-skylight.mp3', import.meta.url), gain: 0.37, tail: 1.8 },
  last: { url: new URL('./music/the-last-escalator.mp3', import.meta.url), gain: 0.36, tail: 2.2 },
};
export type Tape = keyof typeof tapes;

export async function loadTape(ctx: AudioContext, tape: Tape) {
  const response = await fetch(tapes[tape].url);
  if (!response.ok) throw new Error(response.statusText);
  return ctx.decodeAudioData(await response.arrayBuffer());
}

// New material gets first refusal. Use milestones already in the save so
// loading a November game doesn't start the player back in October.
export function tapesFor(s: GameState, phase: Phase): Tape[] {
  const day = dayOf(s.time);
  if (!s.flags.owner && day >= AUCTION_DAY - 3) return day < AUCTION_DAY ? ['last'] : [];
  const choices: Tape[] = [];
  if (s.flags.ev_blackfriday && day < AUCTION_DAY && (phase !== 'open' || day === 56)) choices.push('snow');
  if (phase === 'night' && s.stats.storesClosed) choices.push('stock');
  if (phase === 'open') {
    if (s.level >= KIOSK_LEVEL) choices.push('anchor');
    if (s.stats.peakCrew >= 2 || s.level >= 2) choices.push('straws');
  }
  return choices;
}

// All spacing uses seconds of listening time, even at 8x or during advance.
export class Rotation {
  private played = new Map<Tape, number>();
  private lastEnd = -Infinity;

  constructor(private started: number) {}

  pick(scene: AudioScene, time: number) {
    if (scene.danger || scene.blackout || time < this.started + 16) return;
    let pick: Tape | undefined;
    for (const tape of scene.tapes) {
      const last = this.played.get(tape);
      if (tape === 'last') return last === undefined && time >= this.lastEnd + 30 ? tape : undefined;
      if (time < this.lastEnd + 135 || (last !== undefined && time < last + 540)) continue;
      if (last === undefined) return tape;
      if (!pick || last < this.played.get(pick)!) pick = tape;
    }
    return pick;
  }

  record(tape: Tape, end: number) {
    this.played.set(tape, end);
    this.lastEnd = end;
  }
}

interface Recording {
  tape: Tape;
  buffer?: AudioBuffer;
}

export class TapeDeck {
  private rotation: Rotation;
  private ready?: Recording;
  private retry = new Map<Tape, number>();
  private playing?: { tape: Tape; source: AudioBufferSourceNode; gain: GainNode; start: number };

  constructor(private ctx: AudioContext, private output: () => AudioNode) {
    this.rotation = new Rotation(ctx.currentTime);
  }

  get current() {
    const track = this.playing;
    if (!track) return;
    return { tape: track.tape, buffer: track.source.buffer!, position: Math.max(0, this.ctx.currentTime - track.start) };
  }

  // Keep at most one decoded tape on the shelf. A late download can't start
  // playback or replace the selection for a different shift.
  private async load(recording: Recording) {
    try {
      recording.buffer = await loadTape(this.ctx, recording.tape);
    } catch {
      this.retry.set(recording.tape, this.ctx.currentTime + 60);
      if (this.ready === recording) this.ready = undefined;
    }
  }

  // Called on bar boundaries. Leave the live score running until a whole
  // recording is ready and the outgoing phrase has finished.
  onBar(scene: AudioScene, time: number, phraseEnd: boolean) {
    const tape = this.rotation.pick(scene, time);
    if (!tape || time < (this.retry.get(tape) ?? 0)) return;
    if (this.ready?.tape !== tape) {
      this.ready = { tape };
      void this.load(this.ready);
    }
    const buffer = this.ready.buffer;
    if (!buffer || !phraseEnd) return;
    this.play(tape, buffer, time);
    this.ready = undefined;
    const end = time + buffer.duration;
    this.rotation.record(tape, end);
    return end - tapes[tape].tail;
  }

  // Manual previews share the PA and tape levels without touching rotation.
  play(tape: Tape, buffer: AudioBuffer, time: number, offset = 0, onEnd?: () => void) {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(tapes[tape].gain, time, 0.16);
    source.connect(gain).connect(this.output());
    source.start(time, offset);
    this.playing = { tape, source, gain, start: time - offset };
    source.onended = () => {
      if (this.playing?.source !== source) return;
      this.playing = undefined;
      onEnd?.();
    };
  }

  stop(fade = 0.12) {
    if (!this.playing) return;
    const { source, gain } = this.playing;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, fade);
    source.stop(now + fade * 7);
    this.playing = undefined;
    return now + 0.35;
  }
}
