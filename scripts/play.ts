import { Rng } from '../src/game/rng';
import type { Playstyle } from '../src/dev/autopilot';
import type { GameState } from '../src/game/state';

type Autopilot = Pick<typeof import('../src/dev/autopilot'), 'manage' | 'resolveModals'>;

// Older revisions use Math.random for autopilot choices. Scope the override to a synchronous
// planning pass so each side gets the same independent stream, even after their games diverge.
export function seededPlayer(api: Autopilot, style: Playstyle, seed: number) {
  const choices = new Rng(seed ^ 0x514a3f02);
  return (s: GameState) => {
    const hourly = s.time % 60 < 5;
    if (!hourly && !s.modals.length) return;
    const random = Math.random;
    try {
      Math.random = () => choices.next();
      if (s.modals.length) api.resolveModals(s, style);
      if (s.modals.length && !s.over) throw new Error(`Seed ${seed}, minute ${s.time}: stuck on ${s.modals[0].title}`);
      if (hourly && !s.over) api.manage(s, style);
    } finally {
      Math.random = random;
    }
  };
}
