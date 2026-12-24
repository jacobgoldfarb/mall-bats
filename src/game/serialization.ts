import { STEP_MINUTES } from './engine/clock';
import { decodeChoice, encodeChoice } from './choices';
import { SAVE_VERSION } from './create';
import { runtime } from './engine/runtime';
import { repairRecruitNames } from './recruit';
import { migrateAssignment } from './orders';
import { ARCHETYPE_WISH, BUILD } from './defs';
import { LAYOUT, N } from './layout';
import type { GameState } from './state';

// Noise and danger are sampled once per minute, before movement. Recomputing from
// the post-movement positions would change the next half-step after a reload.
function sparse(field: Float32Array) {
  const entries: [number, number][] = [];
  for (let i = 0; i < field.length; i++) if (field[i]) entries.push([i, field[i]]);
  return entries;
}

export function serializeGame(s: GameState) {
  const { noiseField, crewDanger } = runtime(s);
  const modals = s.modals.map((m) => ({ ...m, choices: m.choices.map((c) => ({ ...c, action: encodeChoice(c.action) })) }));
  return JSON.stringify({ ...s, modals, sampled: { noise: sparse(noiseField), danger: sparse(crewDanger) } });
}

export function forkGame(s: GameState) {
  const copy = structuredClone(s);
  const fields = runtime(copy);
  fields.noiseField.set(runtime(s).noiseField);
  fields.crewDanger.set(runtime(s).crewDanger);
  return copy;
}

function upgradeFromV4(s: GameState) {
  for (const c of s.crew) c.calledOff ??= '';
  for (const r of s.rooms) {
    r.strain ??= 0;
    r.decoys ??= 0;
  }
  s.gary.coverWeek ??= -1;
  s.ladder ??= [];
  s.agenda ??= [];
  s.tally ??= { suspicion: {} };
  s.bidPremium ??= 0;
  s.pools.zalez ??= 1;
  s.modals = s.modals.filter((m) => m.art !== 'recruit');
  s.version = 5;
}

function upgradeFromV5(s: GameState) {
  for (const c of s.crew) {
    c.xp ??= { stealth: 0, charm: 0, handy: 0 };
    c.wish ??= ARCHETYPE_WISH[c.archetype];
    c.wishDone ??= false;
  }
  s.score ??= null;
  s.briefing ??= null;
  s.version = SAVE_VERSION;
}

export function deserializeGame(raw: string): GameState | null {
  try {
    const s = JSON.parse(raw) as GameState & { sampled?: { noise: [number, number][]; danger: [number, number][] } };
    if (!s || !Number.isFinite(s.time) || !Number.isFinite(s.rng) || !Number.isFinite(s.cash)
      || !Array.isArray(s.deck) || s.deck.length !== N || !Array.isArray(s.smell) || s.smell.length !== N
      || !Array.isArray(s.rooms) || s.rooms.length !== LAYOUT.rooms.length
      || ![s.crew, s.objects, s.npcs, s.inspections, s.cameras, s.log, s.modals, s.achievements, s.dailyIncome].every(Array.isArray)
      || !s.flags || !s.gary || !s.pools || !s.business || !s.stats
      || s.objects.some((o) => !Object.hasOwn(BUILD, o.type))) return null;
    if (s.pendingMinutes !== undefined && (!Number.isFinite(s.pendingMinutes) || s.pendingMinutes < 0 || s.pendingMinutes >= STEP_MINUTES))
      return null;
    if (s.sampled) {
      const fields = runtime(s);
      for (const [i, v] of s.sampled.noise) fields.noiseField[i] = v;
      for (const [i, v] of s.sampled.danger) fields.crewDanger[i] = v;
      delete s.sampled;
    }
    return restoreGame(s);
  } catch {
    return null;
  }
}

function restoreGame(s: GameState): GameState | null {
  if (s.version === 4) upgradeFromV4(s);
  if (s.version === 5) upgradeFromV5(s);
  if (s.version !== SAVE_VERSION || !Array.isArray(s.ladder) || !Array.isArray(s.agenda)) return null;
  for (const modal of s.modals)
    for (const c of modal.choices) {
      if (typeof c.action !== 'string') return null;
      c.action = decodeChoice(c.action);
    }
  repairRecruitNames(s);
  for (const c of s.crew) {
    migrateAssignment(s, c);
    if (c.awayUntil === null) c.awayUntil = Infinity;
    for (const key of ['dayJob', 'nightJob', 'activeJob'] as const) {
      if (['lookout', 'scrap'].includes(c[key])) c[key] = 'rest';
    }
  }
  return s;
}
