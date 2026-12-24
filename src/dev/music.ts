import { audio, type MusicPreview } from '../audio/audio';
import type { Cue } from '../audio/score';
import { loadTape, type Tape, type TapeDeck } from '../audio/tapes';

export const tapeNames: Record<Tape, string> = {
  straws: 'Two Straws',
  stock: 'Dead Stock',
  anchor: 'Anchor Tenant',
  snow: 'Salt on the Skylight',
  last: 'The Last Escalator',
};

export const cueNames: Record<Cue, string> = {
  title: 'Title',
  morning: 'Morning',
  open: 'Open',
  closing: 'Closing',
  night: 'Night',
  won: 'Won',
  lost: 'Lost',
};

const effects = {
  Game: {},
  Calm: { danger: false, searching: false, blackout: false },
  Chase: { danger: true, searching: false, blackout: false },
  Dale: { danger: true, searching: true, blackout: false },
  Blackout: { danger: false, searching: false, blackout: true },
};
const layers = { Game: {}, Floor: { inCeiling: false }, Ceiling: { inCeiling: true } };

type Track = NonNullable<TapeDeck['current']>;

// Kept outside the tab so the panel can be hidden while listening. The
// engine clears this session when a game starts, changes or ends.
class MusicControls implements MusicPreview {
  cue?: Cue;
  hold = false;
  paused = false;
  private suspended?: Track;
  loading?: { tape: Tape };
  failed?: Tape;
  effect: keyof typeof effects = 'Game';
  layer: keyof typeof layers = 'Game';

  get mix() {
    return { ...effects[this.effect], ...layers[this.layer] };
  }
  get track() {
    return this.suspended ?? audio.nowPlaying.track;
  }
  get active() {
    return !!(this.loading || this.cue || this.hold || this.effect !== 'Game' || this.layer !== 'Game');
  }

  private clearTransport() {
    this.loading = undefined;
    this.failed = undefined;
    this.suspended = undefined;
    this.cue = undefined;
    this.hold = false;
    this.paused = false;
  }

  reset() {
    this.clearTransport();
    this.effect = 'Game';
    this.layer = 'Game';
  }

  auto() {
    const restart = this.hold || !!this.cue || !!this.track;
    this.reset();
    audio.previewMusic(undefined, restart ? 'restart' : 'mix');
  }

  applyMix() {
    audio.previewMusic(this.active ? this : undefined);
  }

  theme(cue: Cue) {
    this.clearTransport();
    this.cue = cue;
    audio.previewMusic(this, 'restart');
  }

  async select(tape: Tape) {
    const current = this.track;
    if (current?.tape === tape) return this.play(current, 0);
    // Take the score off air immediately, even on a slow download.
    this.clearTransport();
    const request = { tape };
    this.loading = request;
    this.hold = true;
    audio.previewMusic(this, 'restart');
    try {
      const buffer = await loadTape(audio.ctx!, tape);
      if (this.loading === request) this.play({ tape, buffer, position: 0 });
    } catch {
      if (this.loading !== request) return;
      this.loading = undefined;
      this.hold = false;
      this.failed = tape;
      this.applyMix();
    }
  }

  private play(track: Track, position = track.position) {
    this.clearTransport();
    this.hold = true;
    const deck = audio.previewMusic(this, 'restart')!;
    deck.play(track.tape, track.buffer, audio.ctx!.currentTime + 0.04, position, () => {
      this.hold = false;
      this.applyMix();
    });
  }

  togglePause() {
    this.loading = undefined;
    if (this.paused && this.suspended) return this.play(this.suspended);
    this.suspended = this.track;
    this.paused = !this.paused;
    this.hold = this.paused;
    // Hold a live theme at its current step. A tape needs a new source
    // when it resumes, so keep the buffer and offset and fade this one out.
    audio.previewMusic(this.active ? this : undefined, this.paused ? 'pause' : 'mix');
  }

  seek(position: number) {
    const track = this.track;
    if (!track) return;
    if (this.paused) this.suspended = { ...track, position };
    else this.play(track, position);
  }
}

export const music = new MusicControls();
export const effectNames = Object.keys(effects) as (keyof typeof effects)[];
export const layerNames = Object.keys(layers) as (keyof typeof layers)[];
