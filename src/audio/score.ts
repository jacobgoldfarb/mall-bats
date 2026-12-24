import type { GameState } from '../game/state';
import { phaseAt, type Phase } from '../game/time';
import { tapesFor, type Tape } from './tapes';

export type Cue = Phase | 'title' | 'won' | 'lost';
export interface AudioScene {
  cue: Cue;
  inCeiling: boolean;
  decay: number;
  danger: boolean;
  searching: boolean;
  blackout: boolean;
  run?: number;
  tapes: Tape[];
}

export const TITLE: AudioScene = { cue: 'title', inCeiling: false, decay: 0, danger: false, searching: false, blackout: false, tapes: [] };

export function gameScene(s: GameState, inCeiling: boolean): AudioScene {
  if (s.over) return { ...TITLE, cue: s.over.won ? 'won' : 'lost' };
  const cue = phaseAt(s.time);
  return {
    cue,
    run: s.seed,
    tapes: tapesFor(s, cue),
    inCeiling,
    decay: Math.min(1, Math.max(0, (0.9 - s.mallHealth) * 1.6)),
    danger: s.crew.some((c) => c.state === 'fleeing') || s.inspections.some((i) => i.state === 'walking' || i.state === 'climbing'),
    searching: s.inspections.some((i) => i.kind === 'complaint' && i.state === 'climbing'),
    blackout: s.flags.blackoutUntil > s.time,
  };
}

export const BPM: Record<Cue, number> = { title: 92, open: 90, closing: 78, night: 84, morning: 80, won: 94, lost: 64 };

// MIDI pitches. Two bass notes followed by the four-note keyboard voicing.
const CHORDS = {
  Cmaj9:  [36, 43, 52, 59, 62, 67],
  C6:     [36, 43, 52, 57, 60, 67],
  C_E:    [40, 48, 55, 60, 64, 67],
  C7:     [36, 46, 52, 58, 62, 67],
  Dm9:    [38, 45, 53, 57, 60, 64],
  Dm_G:   [43, 38, 53, 57, 60, 62],
  Em7:    [40, 35, 55, 59, 62, 67],
  E7:     [40, 35, 56, 59, 62, 65],
  Fmaj9:  [41, 36, 52, 57, 60, 67],
  Fm6:    [41, 36, 53, 56, 60, 62],
  G6:     [43, 38, 55, 59, 62, 64],
  G13:    [43, 38, 53, 59, 62, 64],
  Am9:    [33, 40, 52, 55, 59, 60],
  Am_G:   [43, 40, 52, 57, 60, 64],
  A7:     [33, 40, 52, 55, 61, 64],
  Bbmaj7: [34, 41, 53, 57, 62, 65],
  Bm7b5:  [35, 41, 53, 57, 59, 62],
};

// One row per bar. Lead notes are [eighth, pitch, length in eighths].
type Bar = [keyof typeof CHORDS, ...[number, number, number][]];
export const PA_CHIME = [76, 72, 67];
const [e, c, g] = PA_CHIME;

// Fountain Change. The PA call gets an answer on the upbeats.
const FOUNTAIN: Bar[] = [
  ['Fmaj9', [0, e, 1], [1, c, 1], [2, g, 2.5], [5, 69, 1], [6, 72, 1.5]],
  ['Em7', [1, 71, 2], [3, 67, 1], [4, 64, 3]],
  ['Dm9', [1, 65, 1], [2, 69, 1], [3, 72, 2], [5, 76, 1], [6, 74, 1], [7, 72, 1]],
  ['G13', [0, 71, 3], [5, 67, 1], [7, 74, 1]],
  ['Cmaj9', [0, e, 1], [1, c, 1], [2, g, 2], [5, 71, 1], [6, 72, 1], [7, 76, 1]],
  ['Am9', [1, 79, 2], [3, 76, 1], [4, 72, 2], [6, 71, 1]],
  ['Dm9', [0, 69, 3], [4, 65, 1], [5, 64, 1], [6, 62, 2]],
  ['Dm_G', [1, 67, 4]],
];

// Layaway. The fourth degree slips from major to minor under the same melody.
const LAYAWAY: Bar[] = [
  ['Fmaj9', [1, 72, 2], [3, 69, 1], [4, 67, 1], [5, 65, 2]],
  ['Fm6', [1, 72, 2], [3, 68, 1], [4, 67, 1], [5, 65, 2]],
  ['C_E', [0, 64, 3], [4, 67, 1], [5, 72, 2]],
  ['A7', [2, 73, 2], [5, 76, 2]],
  ['Dm9', [0, 77, 2], [3, 76, 1], [4, 74, 1], [5, 72, 2]],
  ['Em7', [0, 71, 2], [2, 67, 1], [3, 64, 2.5]],
  ['Bbmaj7', [1, 65, 1], [2, 69, 1], [3, 74, 2], [6, 72, 2]],
  ['G13', [1, 71, 3], [6, 69, 1], [7, 67, 1]],
];

const SKYLIGHT: Bar[] = [
  ['Cmaj9', [0, 67, 1], [2, 71, 1], [3, 74, 2], [6, 76, 1]],
  ['Am9', [0, 72, 2], [3, 71, 1], [4, 69, 3]],
  ['Dm9', [0, 65, 1], [2, 69, 1], [3, 72, 2], [6, 74, 1]],
  ['G13', [0, 71, 3], [5, 67, 1], [6, 69, 1], [7, 71, 1]],
  ['Em7', [0, 74, 3], [4, 71, 1], [5, 67, 2]],
  ['A7', [1, 76, 1], [2, 73, 1], [3, 69, 2], [6, 67, 1]],
  ['Dm9', [0, 65, 2], [3, 64, 1], [4, 62, 3]],
  ['Dm_G', [3, 60, 3]],
];

// Service Corridor. Leave space between the low, delayed fragments of the call.
const CORRIDOR: Bar[] = [
  ['Am9', [1, e - 12, 2], [3, c - 12, 2], [6, g - 12, 2]],
  ['Em7', [3, 59, 1], [4, 62, 3]],
  ['Fmaj9', [1, 64, 2], [3, 60, 2], [6, 57, 2]],
  ['Dm9', [3, 60, 3]],
  ['Am9', [0, 72, 2], [3, 71, 2], [6, 67, 1]],
  ['Am_G', [1, 64, 4]],
  ['Bm7b5', [1, 65, 2], [3, 62, 1], [5, 59, 2]],
  ['E7', [4, 56, 2]],
];

const LAST_BUS: Bar[] = [
  ['Dm9', [0, 69, 3], [4, 72, 2], [6, 76, 1]],
  ['Am9', [1, 71, 1], [2, 69, 3]],
  ['Bbmaj7', [0, 65, 3], [4, 69, 2], [6, 74, 1]],
  ['G6', [1, 71, 1], [2, 67, 3]],
  ['Fmaj9', [1, 64, 2], [4, 60, 2]],
  ['Em7', [1, 62, 2], [4, 59, 2]],
  ['Dm9', [1, 60, 2], [4, 57, 2]],
  ['E7', [1, 59, 2], [4, 56, 2], [7, 59, 1]],
];

const THE_DEED: Bar[] = [
  ['C6', [0, g, 1], [1, c, 1], [2, e, 3], [5, 79, 1], [6, 81, 2]],
  ['G6', [0, 79, 3], [3, 76, 1], [4, 74, 3]],
  ['Am9', [1, 72, 1], [2, 76, 1], [3, 79, 3]],
  ['C7', [0, 82, 2], [3, 79, 1], [4, 76, 3]],
  ['Fmaj9', [0, 81, 2], [3, 79, 1], [4, 76, 2], [6, 72, 1]],
  ['Dm_G', [0, 74, 2], [3, 72, 2], [6, 67, 2]],
  ['Cmaj9', [0, e, 1], [1, c, 1], [2, g, 3]],
  ['C6', [0, 72, 6]],
];

const LAST_NIGHT: Bar[] = [
  ['Fmaj9', [0, e, 2], [2, c, 2], [4, g, 4]],
  ['Fm6', [2, 68, 4]],
  ['C_E', [0, 67, 3], [4, 64, 3]],
  ['Am9'],
  ['Dm9', [0, 65, 2], [2, 64, 2], [4, 60, 4]],
  ['Fm6', [2, 62, 4]],
  ['C6', [0, 60, 6]],
  ['C6'],
];

// A break trades the lead for an arpeggio, leaving room for the game's sounds.
type Section = [bars: Bar[], solo: 'bell' | 'reed' | 'pluck' | 'break'];
const FORM: Record<Cue, Section[]> = {
  title: [[FOUNTAIN, 'bell'], [LAYAWAY, 'reed'], [SKYLIGHT, 'break'], [SKYLIGHT, 'bell']],
  open: [[FOUNTAIN, 'bell'], [SKYLIGHT, 'break'], [LAYAWAY, 'reed'], [FOUNTAIN, 'break'], [SKYLIGHT, 'pluck'], [LAYAWAY, 'break']],
  night: [[CORRIDOR, 'pluck'], [LAST_BUS, 'break'], [LAST_BUS, 'reed'], [CORRIDOR, 'break']],
  morning: [[SKYLIGHT, 'pluck'], [FOUNTAIN, 'break'], [LAYAWAY, 'bell']],
  closing: [[LAYAWAY, 'reed'], [LAST_NIGHT, 'bell'], [FOUNTAIN, 'break']],
  won: [[THE_DEED, 'bell'], [FOUNTAIN, 'break'], [SKYLIGHT, 'reed']],
  lost: [[LAST_NIGHT, 'bell'], [LAYAWAY, 'break']],
};

export type Voice = 'keys' | 'pad' | 'bass' | 'bell' | 'reed' | 'pluck' | 'kick' | 'rim' | 'hat';
export interface Note {
  voice: Voice;
  pitch: number;
  length: number;
  velocity: number;
  offset: number;
}

export function measure(cue: Cue, bar: number) {
  const form = FORM[cue];
  const part = Math.floor(bar / 8) % form.length;
  const [section, solo] = form[part];
  const [chord, ...lead] = section[bar % 8];
  const [root, alternate, ...keys] = CHORDS[chord];
  // Let the winning cadence ring out before the quieter results loop.
  const cadence = section === THE_DEED && bar % 8 === 7;
  return { cue, bar, root, alternate, keys, lead, solo, bridge: part % 3 === 1, cadence };
}

type Measure = ReturnType<typeof measure>;

// The clock runs in eighths. Fractional offsets give the kit a little swing and
// roll the pianist's chords. Danger can enter on any eighth without a key change.
export function scoreStep(m: Measure, step: number, danger: boolean, blackout: boolean): Note[] {
  const { cue, bar, root, alternate, keys, lead, solo, bridge } = m;
  const notes: Note[] = [];
  const add = (voice: Voice, pitch: number, length: number, velocity = 1, offset = 0) => {
    notes.push({ voice, pitch, length, velocity, offset });
  };
  const night = cue === 'night';
  const quiet = cue === 'morning' || cue === 'closing' || cue === 'lost' || m.cadence;
  const turn = bar % 4 === 3;
  const oddBar = bar % 2 === 1;
  const swing = step % 2 ? (night ? 0.05 : 0.09) : 0;

  if (step === 0 && (night || quiet || bridge || blackout || cue === 'won')) {
    keys.forEach((n) => add('pad', n, 7.8, blackout ? 0.65 : 1));
  }
  if (danger) {
    add('pluck', [root + 12, keys[1], keys[0] + 12, keys[2]][step % 4], 0.72, step % 2 ? 0.78 : 1.18, swing);
    if (step % 2 === 0) add('kick', 0, 0.7, 0.85);
    if (step % 2) add('hat', 0, 0.12, 0.7, 0.55);
  }
  if (blackout) return notes;

  if (!night && (step === 0 || (!quiet && step === (bridge ? 3 : 5)))) {
    keys.forEach((n, i) => add('keys', n, step === 0 ? (quiet ? 7 : 4.4) : 1.8, step === 0 ? 1 : 0.62, swing + i * 0.026));
  }

  if (solo === 'break') {
    const index = (oddBar ? [1, -1, 3, 2, -1, -1, 1, -1] : [-1, 0, 1, 3, -1, 2, -1, 1])[step];
    if (index >= 0 && (!turn || step < 4)) add('pluck', keys[index] + 12, 1.6, danger ? 0.36 : 0.74, swing);
  } else {
    for (const [at, n, length] of lead) {
      if (at === step) add(solo, n, length, (danger ? 0.5 : 1) * (step % 2 ? 0.88 : 1), swing);
    }
    if (night && !danger && oddBar && (step === 0 || step === 7)) add('bell', keys[step ? 1 : 3] + 12, 2, 0.37);
  }

  if (step === 0) add('bass', root, quiet ? 6 : night ? 2.4 : 2.9);
  if (quiet) return notes;
  if (step === 3 && !bridge) add('bass', oddBar ? alternate : root + 12, 0.8, 0.66, swing);
  if (step === (bridge || oddBar ? 4 : 5)) add('bass', oddBar ? root : alternate, 1.5, 0.85, swing);
  if (turn && step === 7) {
    const next = measure(cue, bar + 1).root;
    add('bass', next + (root < next ? -1 : 1), 0.8, 0.65, swing);
  }

  // Drop the kit for four bars at a time, then let it back in with a pickup.
  const rest = solo === 'break' && bar % 8 < 4;
  const kick = step === 0 || step === (night || bridge ? 3 : 5) || (oddBar && !night && step === 4);
  if (!danger && !rest && kick) add('kick', 0, 0.8, step ? 0.8 : 1, swing);
  if (!rest && (night ? step === 4 : step === 2 || step === 6)) add('rim', 0, 0.45, night ? 0.65 : 1, 0.038);
  if ((!rest || turn) && (step % 2 || (!night && !bridge))) {
    add('hat', 0, turn && step === 7 ? 0.55 : 0.18, step % 2 ? 0.85 : 0.4, swing);
  }
  if (turn && step === 6) add('hat', 0, 0.13, 0.5, 0.54);
  return notes;
}
