import { STEP_MINUTES } from '../game/engine/clock';
import type { Agent, GameState } from '../game/state';

type Sample = { time: number; layer: number; x: number; y: number; dx: number; dy: number };

// Interpolate only consecutive samples. A warp, pause or ladder must snap to the actual tile.
export class Motion {
  private samples = new WeakMap<Agent, Sample>();
  running = false;

  pose<T extends Agent>(s: GameState, a: T): T {
    let sample = this.samples.get(a);
    if (!sample || sample.time !== s.time || !this.running) {
      const slide = this.running && a.moving && sample && sample.layer === a.layer && s.time - sample.time === STEP_MINUTES;
      sample = { time: s.time, layer: a.layer, x: a.x, y: a.y, dx: slide ? sample!.x - a.x : 0, dy: slide ? sample!.y - a.y : 0 };
      this.samples.set(a, sample);
    }
    if (!sample.dx && !sample.dy) return a;
    const left = 1 - (s.pendingMinutes ?? 0) / STEP_MINUTES;
    return { ...a, x: a.x + sample.dx * left, y: a.y + sample.dy * left };
  }
}
