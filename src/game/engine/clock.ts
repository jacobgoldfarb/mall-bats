export const STEP_MINUTES = 0.5;

interface Clock {
  pendingMinutes?: number;
}

// A decision interrupts the clock. Never spend the unused part of a long advance after the player answers.
export function advanceClock<T extends Clock>(state: T, minutes: number, stopped: (s: T) => boolean, step: (s: T, dt: number) => void) {
  if (!Number.isFinite(minutes) || minutes <= 0 || stopped(state)) return;
  const elapsed = (state.pendingMinutes ?? 0) + minutes;
  const steps = Math.floor((elapsed + 1e-9) / STEP_MINUTES);
  const pending = elapsed - steps * STEP_MINUTES;
  state.pendingMinutes = pending < 1e-9 ? 0 : pending;
  for (let i = 0; i < steps; i++) {
    step(state, STEP_MINUTES);
    if (stopped(state)) {
      state.pendingMinutes = 0;
      break;
    }
  }
}
