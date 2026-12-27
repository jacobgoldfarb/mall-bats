import { pathScratch } from './navigation';
import { N } from '../layout';
import { Rng } from '../rng';
import type { Crew, GameState } from '../state';
import type { Moment, Sfx, WorldCue } from '../ops';

type DecisionObserver = (crew: Crew, from: Crew['state'], assigned: Crew['activeJob'], blocked: string | null) => void;

function createRuntime(s: GameState) {
  return {
    rand: new Rng(s),
    onCrewDecision: undefined as DecisionObserver | undefined,
    noiseField: new Float32Array(N),
    crewDanger: new Float32Array(N),
    floorAvoid: new Float32Array(N),
    path: pathScratch(N * 2),
    worldQueue: [] as WorldCue[],
    sfxQueue: [] as Sfx[],
    incomingTextId: undefined as number | undefined,
    momentQueue: [] as Moment[],
    noticeQueue: [] as string[],
    levelUpQueue: [] as number[],
    achievementQueue: [] as string[],
  };
}

// The save owns the random cursor. Each live game gets its own scratch space and feedback.
const games = new WeakMap<GameState, ReturnType<typeof createRuntime>>();
export function runtime(s: GameState) {
  let game = games.get(s);
  if (!game) {
    game = createRuntime(s);
    games.set(s, game);
  }
  return game;
}
