import { execute, type Command } from './commands';
import { tick } from './sim';
import type { GameState } from './state';

export type Input = Command | { type: 'advance'; minutes: number };

// Relative advances let a recording resume from any save or fork.
export function replay(s: GameState, inputs: readonly Input[]) {
  for (const [index, input] of inputs.entries()) {
    if (input.type === 'advance') {
      if (!Number.isFinite(input.minutes) || input.minutes < 0) throw new Error(`Invalid advance at input ${index}`);
      if (s.modals.length || s.over) throw new Error(`Clock stopped at input ${index}`);
      tick(s, input.minutes);
      continue;
    }
    const error = execute(s, input);
    if (error !== null) throw new Error(`Input ${index} (${input.type}): ${error ?? 'unknown command'}`);
  }
  return s;
}
