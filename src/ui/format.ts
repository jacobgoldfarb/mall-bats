import { coverState } from '../game/crew';
import { guardRecord, nextCatch, SPOTTED_HEAT } from '../game/security';
import type { Crew, GameState } from '../game/state';

export const money = (n: number) => `$${Math.floor(n).toLocaleString()}`;

export const heatReading = (c: Crew) => `${Math.floor(c.heat)}/100${coverState(c) === 'wanted' ? ' · Arrest at 100' : ''}`;

export function nightWarning(s: GameState, c: Crew) {
  if (guardRecord(s, c) >= 2) return 'Probation · Arrest if caught';
  const heat = c.heat + (c.state === 'fleeing' ? 0 : SPOTTED_HEAT);
  const next = nextCatch(s, c, heat);
  if (next === 'arrest') return 'Arrest if caught';
  if (next === 'probation') return 'Probation if caught';
  return '';
}
