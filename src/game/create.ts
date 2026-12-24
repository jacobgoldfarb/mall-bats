import { keepPlaying } from './ending';
import { repairRecruitNames } from './recruit';
import { migrateAssignment } from './orders';
import { ARCHETYPE_WISH, BUILD } from './defs';
import { addCrew, makeCandidate } from './crew';
import { LAYOUT, N } from './layout';
import { log, pa, pushModal, rand, updateCameras } from './ops';
import type { Difficulty, GameState, Look } from './state';
import { dayOf } from './time';
import { markDirty } from './world';

export const SAVE_VERSION = 6;

export interface PlayerSetup {
  name: string;
  sprite?: string;
}

export function newGame(player: PlayerSetup, difficulty: Difficulty, seed = Math.floor(Math.random() * 1e9)): GameState {
  rand.state = seed;
  const s: GameState = {
    version: SAVE_VERSION,
    seed,
    rng: seed,
    time: 21 * 60 + 35,
    difficulty,
    playerName: player.name,
    cash: { easy: 150, normal: 110, hard: 80 }[difficulty],
    food: 6,
    parts: 20,
    goods: 0,
    mood: 60,
    missedMeals: 0,
    miserable: 0,
    totalEarned: 0,
    level: 1,
    suspicion: 0,
    mallHealth: 0.9,
    deck: new Array(N).fill(0),
    objects: [],
    crew: [],
    npcs: [],
    cameras: LAYOUT.cameraSpots.map((c) => ({ ...c, phase: rand.range(0, Math.PI * 2), active: false })),
    inspections: [],
    rooms: LAYOUT.rooms.map(() => ({ complaint: 0, power: 0, vacant: false, popup: false, hotX: 0, hotY: 0, hotW: 0, lastWarn: -1,
      strain: 0, decoys: 0 })
    ),
    pools: {},
    smell: new Array(N).fill(0),
    log: [],
    modals: [],
    flags: {},
    gary: { affinity: 0, recruited: false, insider: false, replaced: false, coverWeek: -1 },
    business: { kiosk: false, popupRoom: -1 },
    objective: 0,
    stats: {
      caught: 0,
      spotted: 0,
      inspections: 0,
      inspectionsFoundNothing: 0,
      raccoons: 0,
      ebaySold: 0,
      fountainCash: 0,
      goodsCrafted: 0,
      nightsClean: 0,
      bestNightStreak: 0,
      peakCrew: 0,
      storesClosed: 0,
    },
    achievements: [],
    nextId: 1,
    ladder: [],
    agenda: [],
    tally: { suspicion: {} },
    bidPremium: 0,
    ebayTimer: 0,
    lastDay: -1,
    dailyIncome: [],
    todayIncome: 0,
    spottedTonight: false,
    score: null,
    briefing: null,
    over: null,
  };
  s.lastDay = dayOf(s.time - 360);
  s.pools = { fountain: 60, dumpster: 24, vending: 10, arcade: 0, radiohut: 0, pallets: 0, lostfound: 0, samples: 0, zalez: 1 };
  updateCameras(s);

  const me = makeCandidate(s, 'drifter');
  me.name = player.name;
  me.sprite = player.sprite;
  me.bio = 'Got evicted on a Tuesday. Found the ladder on a Friday.';
  addCrew(s, me).energy = 55;

  pa(s, 'Attention shoppers: Northgate Mall is now closed. Please make your way to the nearest exit.');
  log(s, 'You are in the ceiling above the Service Corridor. Lay some plywood before you put a foot through a tile.', 'info');
  pushModal(s, {
    title: 'Friday, October 1, 2004',
    art: 'intro',
    body:
      `You got evicted on Tuesday. For three nights you've slept in the Northgate Mall food court bathroom, waking up before the janitors.\n\nTonight, hiding from Earl's mop cart in the Service Corridor, you saw it: a ceiling hatch above a ladder nobody uses.\n\nYou climbed up. It's dark. It's dusty. The muzak comes up through the tiles. Above two dozen stores and a fountain full of wishes, there's room for a kingdom.\n\nSleep while the mall is open. Come out after close. Hang above everyone, like a bat.\n\nJust stay quiet. Keep your power use reasonable. And never, ever let Gary see you.`,
    choices: [{ label: 'Climb up', action: 'ok' }],
  });
  s.rng = rand.state;
  markDirty();
  return s;
}

export const SAVE_SLOTS = 3;
const LEGACY_KEY = 'dropceiling.save.v1';
const slotKey = (slot: number) => `dropceiling.save.slot${slot}`;
const metaKey = (slot: number) => `${slotKey(slot)}.meta`;

export interface SlotInfo {
  slot: number;
  version: number;
  name: string;
  look?: Look;
  sprite?: string;
  difficulty: Difficulty;
  time: number;
  cash: number;
  level: number;
  crew: number;
  savedAt: number;
}

function summarize(s: GameState, slot: number, savedAt: number): SlotInfo {
  const me = s.crew.find((c) => c.name === s.playerName) ?? s.crew[0];
  return { slot, version: s.version, name: s.playerName, look: me?.look, sprite: me?.sprite, difficulty: s.difficulty, time: s.time,
    cash: s.cash, level: s.level, crew: s.crew.length, savedAt };
}

function writeSlot(slot: number, raw: string, info: SlotInfo) {
  // The full save is authoritative. A failed replacement leaves the old slot intact.
  localStorage.setItem(slotKey(slot), raw);
  cacheSummary(info);
}

function cacheSummary(info: SlotInfo) {
  try {
    localStorage.setItem(metaKey(info.slot), JSON.stringify(info));
  } catch {
    // Don't show an older game's summary if the new one exceeded the quota.
    localStorage.removeItem(metaKey(info.slot));
  }
}

function migrateLegacySave() {
  const raw = localStorage.getItem(LEGACY_KEY);
  if (!raw) return;
  const slot = [...Array(SAVE_SLOTS).keys()].map((i) => i + 1).find((n) => !localStorage.getItem(slotKey(n)));
  if (slot === undefined) return;
  try {
    writeSlot(slot, raw, summarize(JSON.parse(raw) as GameState, slot, Date.now()));
  } catch {
    return;
  }
  localStorage.removeItem(LEGACY_KEY);
}

export function saveGame(s: GameState, slot: number): boolean {
  try {
    writeSlot(slot, JSON.stringify(s), summarize(s, slot, Date.now()));
    return true;
  } catch {
    return false;
  }
}

// New Game and Main Menu both leave the current run before a destination
// slot is chosen. Keep the result screen intact if writing the win fails.
export function saveOnExit(s: GameState, slot: number): boolean {
  if (!s.over) return saveGame(s, slot);
  if (!s.over.endless) {
    clearSave(slot);
    return true;
  }
  const endless = structuredClone(s);
  keepPlaying(endless);
  return saveGame(endless, slot);
}

export function slotInfo(slot: number): SlotInfo | null {
  migrateLegacySave();
  const meta = localStorage.getItem(metaKey(slot));
  if (meta) {
    try {
      const info = JSON.parse(meta) as SlotInfo;
      if (info?.slot === slot && typeof info.name === 'string' && typeof info.difficulty === 'string'
        && [info.version, info.time, info.cash, info.level, info.crew, info.savedAt].every(Number.isFinite)) return info;
    } catch {}
  }
  const raw = localStorage.getItem(slotKey(slot));
  if (!raw) return null;
  try {
    const info = summarize(JSON.parse(raw) as GameState, slot, 0);
    cacheSummary(info);
    return info;
  } catch {
    return null;
  }
}

export function listSlots(): (SlotInfo | null)[] {
  return [...Array(SAVE_SLOTS).keys()].map((i) => slotInfo(i + 1));
}

export function canLoad(info: SlotInfo | null): info is SlotInfo {
  return !!info && (info.version === SAVE_VERSION || info.version === 5 || info.version === 4);
}

export function latestSlot(): SlotInfo | null {
  return listSlots()
    .filter(canLoad)
    .reduce<SlotInfo | null>((best, i) => (!best || i.savedAt > best.savedAt ? i : best), null);
}

export function firstEmptySlot(): number | null {
  const i = listSlots().findIndex((info) => !info);
  return i < 0 ? null : i + 1;
}

export function hasSave(slot?: number): boolean {
  if (slot !== undefined) return !!slotInfo(slot);
  return listSlots().some(Boolean);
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

export function loadGame(slot: number): GameState | null {
  migrateLegacySave();
  const raw = localStorage.getItem(slotKey(slot));
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as GameState;
    if (!s || !Number.isFinite(s.time) || !Number.isFinite(s.rng) || !Number.isFinite(s.cash)
      || !Array.isArray(s.deck) || s.deck.length !== N || !Array.isArray(s.smell) || s.smell.length !== N
      || !Array.isArray(s.rooms) || s.rooms.length !== LAYOUT.rooms.length
      || ![s.crew, s.objects, s.npcs, s.inspections, s.cameras, s.log, s.modals, s.achievements, s.dailyIncome].every(Array.isArray)
      || !s.flags || !s.gary || !s.pools || !s.business || !s.stats
      || s.objects.some((o) => !Object.hasOwn(BUILD, o.type))) return null;
    return restoreGame(s);
  } catch {
    return null;
  }
}

function restoreGame(s: GameState): GameState | null {
  if (s.version === 4) upgradeFromV4(s);
  if (s.version === 5) upgradeFromV5(s);
  if (s.version !== SAVE_VERSION || !Array.isArray(s.ladder) || !Array.isArray(s.agenda)) return null;
  repairRecruitNames(s);
  for (const c of s.crew) {
    migrateAssignment(s, c);
    if (c.awayUntil === null) c.awayUntil = Infinity;
    for (const key of ['dayJob', 'nightJob', 'activeJob'] as const) {
      if (['lookout', 'scrap'].includes(c[key])) c[key] = 'rest';
    }
  }
  rand.state = s.rng;
  markDirty();
  return s;
}

export function clearSave(slot: number) {
  localStorage.removeItem(slotKey(slot));
  localStorage.removeItem(metaKey(slot));
}
