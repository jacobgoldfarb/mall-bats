import { dateStarterBoard } from './homeDetails';
import { STEP_MINUTES } from './engine/clock';
import { decodeChoice, encodeChoice } from './choices';
import { SAVE_VERSION } from './create';
import { runtime } from './engine/runtime';
import { closeLadder, crewFull, repairRecruitNames } from './recruit';
import { DECLINE_VISITOR_LABEL, poolCharityCash, refreshChoice, restoreEventHistory, visitorBody } from './events';
import { earn, log } from './ops';
import { clearFriesAssignments, migrateAssignment } from './orders';
import { checkWallToWall } from './rules/construction';
import { ARCHETYPE_WISH, BUILD, COSTUMES, GARY_STEALTH, MAX_BATS, mirroredRotation, TRAITS, validRotation } from './defs';
import { LAYOUT, N } from './layout';
import type { Crew, GameState, Placed } from './state';
import { trimStorage } from './world';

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
  s.version = 6;
}

function upgradeFromV6(s: GameState) {
  type LegacyCrew = Crew & { carrying?: Pick<GameState, 'cash' | 'food' | 'parts' | 'goods'> };
  let addedStock = false;
  for (const c of s.crew as LegacyCrew[]) {
    const cargo = c.carrying;
    delete c.carrying;
    if (!cargo) continue;
    if (cargo.cash > 0) {
      earn(s, cargo.cash);
      c.earned += cargo.cash;
    }
    for (const key of ['food', 'parts', 'goods'] as const) {
      if (cargo[key] > 0) {
        s[key] += cargo[key];
        addedStock = true;
      }
    }
  }
  // Honor space reserved before a blackout, even while the fridge is off.
  if (addedStock) trimStorage(s);
  s.version = SAVE_VERSION;
}

const RETIRED_ITEMS: Record<string, number> = { out_of_order: 20 };

// Items cut from the game are bought back at full price so their saves still load.
function buyBackRetired(s: GameState) {
  s.objects = s.objects.filter((o) => {
    if (!Object.hasOwn(RETIRED_ITEMS, o.type)) return true;
    s.cash += RETIRED_ITEMS[o.type];
    return false;
  });
}

export function deserializeGame(raw: string): GameState | null {
  try {
    const s = JSON.parse(raw) as GameState & { sampled?: { noise: [number, number][]; danger: [number, number][] } };
    if (!s || !Number.isFinite(s.time) || !Number.isFinite(s.rng) || !Number.isFinite(s.cash)
      || !Array.isArray(s.deck) || s.deck.length !== N || !Array.isArray(s.smell) || s.smell.length !== N
      || !Array.isArray(s.rooms) || s.rooms.length !== LAYOUT.rooms.length
      || ![s.crew, s.objects, s.npcs, s.inspections, s.cameras, s.log, s.modals, s.achievements, s.dailyIncome].every(Array.isArray)
      || !s.flags || !s.gary || !s.pools || !s.business || !s.stats) return null;
    buyBackRetired(s);
    if (s.objects.some((o) => !Object.hasOwn(BUILD, o.type))) return null;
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

function validAuction(s: GameState) {
  return Number.isFinite(s.mallHealth) && s.mallHealth >= 0 && s.mallHealth <= 1
    && Number.isSafeInteger(s.bidPremium) && s.bidPremium >= 0
    && Array.isArray(s.auctionHistory)
    && s.auctionHistory.every(({ day, cash, bid }) =>
      Number.isFinite(day) && Number.isFinite(cash) && (bid === undefined || Number.isFinite(bid))
    );
}

function validTally(s: GameState) {
  const entries = s.tally?.suspicion;
  return entries && typeof entries === 'object' && !Array.isArray(entries)
    && Object.values(entries).every((t) => Number.isFinite(t?.amount) && Number.isFinite(t.count));
}

function validTraits(traits: Crew['traits']) {
  return Array.isArray(traits) && traits.every((id) => Object.hasOwn(TRAITS, id));
}

function restoreGame(s: GameState & { morningBalances?: number[] }): GameState | null {
  s.campaignVersion ??= 1;
  if (s.campaignVersion !== 1 && s.campaignVersion !== 2) return null;
  if (s.version === 4) upgradeFromV4(s);
  if (s.version === 5) upgradeFromV5(s);
  if (s.version === 6) upgradeFromV6(s);
  if (s.version !== SAVE_VERSION || !Array.isArray(s.ladder) || !Array.isArray(s.agenda)) return null;
  for (const o of s.objects as (Placed & { flipped?: boolean })[]) {
    o.rotation ??= o.flipped ? mirroredRotation(o.type) : 0;
    delete o.flipped;
    if (!validRotation(o.rotation)) return null;
  }
  restoreEventHistory(s);
  dateStarterBoard(s);
  poolCharityCash(s);
  // Earlier saves only kept cash. Leave the bid absent until its first observation.
  if (!s.auctionHistory) {
    const balances = s.morningBalances ?? [];
    s.auctionHistory = balances.map((cash, i) => ({ day: s.lastDay - balances.length + 1 + i, cash }));
    delete s.morningBalances;
  }
  if (!validAuction(s) || !validTally(s)) return null;
  if (s.crew.some((c) => !validTraits(c.traits) || (c.costume && !Object.hasOwn(COSTUMES, c.costume.id)))) return null;
  if (crewFull(s)) closeLadder(s);
  if (s.ladder.some((v) => !validTraits(v.candidate.traits))) return null;
  if (s.stats.peakCrew >= MAX_BATS && !s.achievements.includes('FULL_HOUSE')) s.achievements.push('FULL_HOUSE');
  // A home may already be complete now that the South Entrance doors have no ceiling.
  checkWallToWall(s);
  for (const modal of s.modals) {
    if (modal.art === 'recruit') {
      const visitor = s.ladder.find((v) => v.id === modal.data?.visitor);
      if (visitor) modal.body = visitorBody(s, visitor);
    }
    for (const c of modal.choices) {
      if (typeof c.action !== 'string') return null;
      c.action = decodeChoice(c.action);
      refreshChoice(s, c);
      if (typeof c.action !== 'string' && c.action.type === 'decline') c.label = DECLINE_VISITOR_LABEL;
    }
  }
  repairRecruitNames(s);
  if (s.gary.recruited) clearFriesAssignments(s);
  // Older saves could keep a visitor after their page rolled off the pager.
  for (const v of s.ladder) {
    if (s.pager?.some((p) => p.id === v.pageId)) continue;
    v.pageId = log(s, 'still by the ladder. got room?', 'phone', { ...LAYOUT.hatch, layer: 1 }, v.candidate.name);
  }
  for (const c of s.crew) {
    if (c.archetype === 'gary') c.stealth = GARY_STEALTH;
    migrateAssignment(s, c);
    if (c.awayUntil === null) c.awayUntil = Infinity;
    for (const key of ['dayJob', 'nightJob', 'activeJob'] as const) {
      if (['lookout', 'scrap'].includes(c[key])) c[key] = 'rest';
    }
  }
  return s;
}
