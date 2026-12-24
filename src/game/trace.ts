import { runtime } from './engine/runtime';
import { shiftNow } from './crew';
import type { Crew, GameState } from './state';
import type { JobId } from './defs';
import type { Shift } from './orders';

export interface CrewDecision {
  time: number;
  crewId: number;
  name: string;
  shift: Shift | null;
  assigned: JobId;
  energy: number;
  from: Crew['state'];
  to: Crew['state'];
  blocked: string | null;
  retryAt?: number;
  thought: string;
}

// Observers stay local to the running game. A save, preview or fork starts unobserved.
export function traceCrew(s: GameState, sink: (event: CrewDecision) => void) {
  const game = runtime(s);
  const observer: NonNullable<typeof game.onCrewDecision> = (c, from, assigned, blocked) => {
    const retry = c.jobCooldown[assigned];
    sink({ time: s.time, crewId: c.id, name: c.name, shift: shiftNow(s), assigned, energy: c.energy, from, to: c.state, blocked,
      retryAt: retry && retry > s.time ? retry : undefined, thought: c.thought });
  };
  game.onCrewDecision = observer;
  return () => {
    if (game.onCrewDecision === observer) game.onCrewDecision = undefined;
  };
}
