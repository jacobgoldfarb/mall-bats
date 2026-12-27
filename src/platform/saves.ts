import { SAVE_VERSION } from '../game/create';
import { serializeGame, deserializeGame, forkGame } from '../game/serialization';
import { keepPlaying } from '../game/ending';
import { validHijinxChoice } from '../game/hijinx';
import { BUILD, JOB } from '../game/defs';
import { inBounds } from '../game/layout';
import { INSPECTORS } from '../game/inspections/types';
import type { GameState, Look, Difficulty } from '../game/state';

export const SAVE_SLOTS = 3;
const LEGACY_KEY = 'dropceiling.save.v1';
const slotKey = (slot: number) => `dropceiling.save.slot${slot}`;
const metaKey = (slot: number) => `${slotKey(slot)}.meta`;
const backupKey = (slot: number) => `${slotKey(slot)}.backup`;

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

// Compare against the full save, not the optional summary or a wall-clock timestamp.
// A missing slot is distinct from an inaccessible one. Neither grants write permission over a changed save.
export function slotContents(slot: number, backup = false): string | null | undefined {
  try {
    return localStorage.getItem(backup ? backupKey(slot) : slotKey(slot));
  } catch {
    return undefined;
  }
}

const sessions = new WeakMap<GameState, { slot: number; raw: string | null }>();

export function trackSave(s: GameState, slot: number, raw?: string | null) {
  if (raw === undefined && sessions.get(s)?.slot === slot) return;
  raw ??= null;
  sessions.set(s, { slot, raw });
}

export function slotChanged(s: GameState, slot: number) {
  const session = sessions.get(s);
  if (session?.slot !== slot) return false;
  const raw = slotContents(slot);
  return raw !== undefined && raw !== session.raw;
}

function cacheSummary(info: SlotInfo) {
  try {
    localStorage.setItem(metaKey(info.slot), JSON.stringify(info));
  } catch {
    localStorage.removeItem(metaKey(info.slot));
  }
}

function migrateLegacySave() {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return;
    const slot = [...Array(SAVE_SLOTS).keys()].map((i) => i + 1).find((n) => slotContents(n) === null);
    if (slot === undefined) return;
    const info = summarize(JSON.parse(raw) as GameState, slot, Date.now());
    localStorage.setItem(slotKey(slot), raw);
    cacheSummary(info);
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    return;
  }
}

// Validate world references before accepting a portable file or rotating a damaged slot into the backup.
export function readSave(raw: string): GameState | null {
  const s = deserializeGame(raw);
  if (!s || typeof s.playerName !== 'string' || !['easy', 'normal', 'hard'].includes(s.difficulty) || !s.crew.length) return null;
  try {
    if (![s.food, s.parts, s.goods, s.suspicion, s.mood, s.level, s.nextId, s.totalEarned].every(Number.isFinite)
      || !s.rooms.every((r) => r && typeof r.complaint === 'number')
      || !s.crew.every((c) =>
        typeof c.name === 'string' && c.look && c.xp && c.jobCooldown && Array.isArray(c.traits)
        && [c.dayJob, c.nightJob, c.activeJob, c.dayOrder?.job ?? 'rest', c.nightOrder?.job ?? 'rest'].every((j) => Object.hasOwn(JOB, j))
        && (!c.wish || Object.hasOwn(BUILD, c.wish))
      )
      || ![...s.crew, ...s.npcs].every((c) => inBounds(c.x, c.y) && Array.isArray(c.path))
      || !s.objects.every((o) => inBounds(o.x, o.y) && Number.isInteger(o.x) && Number.isInteger(o.y))
      || !s.inspections.every((i) => Object.hasOwn(INSPECTORS, i.kind) && s.rooms[i.room])
      || !s.modals.every((m) =>
        typeof m.body === 'string' && typeof m.title === 'string' && m.choices.some((c) => !c.disabled)
        && m.choices.every(({ label, action }) =>
          typeof label === 'string'
          && (typeof action === 'string' || action.type !== 'hijinx' || validHijinxChoice(action.key, action.index))
        )
      )
      || !s.cameras.every((c) => inBounds(c.x, c.y))
      || ![...s.log, ...(s.pager ?? [])].every((entry) => typeof entry.text === 'string' && Number.isFinite(entry.t))
      || !Array.isArray(s.auctionHistory) || !s.auctionHistory.every((d) => Number.isFinite(d.day) && Number.isFinite(d.cash))) return null;
    return s;
  } catch {
    return null;
  }
}

function writeSlot(s: GameState, slot: number, expected: string | null | undefined, contents = s): boolean {
  if (expected === undefined) return false;
  try {
    const raw = serializeGame(contents);
    if (slotContents(slot) !== expected) return false;
    if (expected && expected !== raw && readSave(expected)) {
      const previous = slotContents(slot, true);
      if (previous === undefined) return false;
      localStorage.setItem(backupKey(slot), expected);
      if (slotContents(slot) !== expected) return false;
      try {
        localStorage.setItem(slotKey(slot), raw);
      } catch {
        // A larger replacement can exceed quota after the backup write succeeds.
        if (previous === null) localStorage.removeItem(backupKey(slot));
        else localStorage.setItem(backupKey(slot), previous);
        return false;
      }
    } else localStorage.setItem(slotKey(slot), raw);
    trackSave(s, slot, raw);
    cacheSummary(summarize(contents, slot, Date.now()));
    return true;
  } catch {
    return false;
  }
}

export function saveGame(s: GameState, slot: number): boolean {
  const session = sessions.get(s);
  return writeSlot(s, slot, session?.slot === slot ? session.raw : slotContents(slot));
}

// Explicit replacement requires the exact save seen when choosing the destination.
export function replaceSave(s: GameState, slot: number, expected: string | null | undefined) {
  return writeSlot(s, slot, expected);
}

// New Game and Main Menu both leave the current run before a destination
// slot is chosen. Keep the result screen intact if writing the win fails.
export function saveOnExit(s: GameState, slot: number): boolean {
  if (!s.over) return saveGame(s, slot);
  const session = sessions.get(s);
  const expected = session?.slot === slot ? session.raw : slotContents(slot);
  if (!s.over.endless) return clearSave(slot, expected);
  const endless = forkGame(s);
  keepPlaying(endless);
  return writeSlot(s, slot, expected, endless);
}

export function slotInfo(slot: number): SlotInfo | null {
  migrateLegacySave();
  const raw = slotContents(slot);
  if (raw == null) return null;
  try {
    const meta = localStorage.getItem(metaKey(slot));
    if (meta) {
      const info = JSON.parse(meta) as SlotInfo;
      if (info?.slot === slot && typeof info.name === 'string' && typeof info.difficulty === 'string'
        && [info.version, info.time, info.cash, info.level, info.crew, info.savedAt].every(Number.isFinite)) return info;
    }
  } catch {}
  try {
    const state = JSON.parse(raw) as GameState;
    if (typeof state.playerName !== 'string' || typeof state.difficulty !== 'string'
      || ![state.version, state.time, state.cash, state.level].every(Number.isFinite)) throw Error('Invalid summary');
    const info = summarize(state, slot, 0);
    cacheSummary(info);
    return info;
  } catch {
    return { slot, version: -1, name: 'Unreadable save', difficulty: 'normal', time: 0, cash: 0, level: 0, crew: 0, savedAt: 0 };
  }
}

export function listSlots(): (SlotInfo | null)[] {
  return [...Array(SAVE_SLOTS).keys()].map((i) => slotInfo(i + 1));
}

export function canLoad(info: SlotInfo | null): info is SlotInfo {
  return !!info && [4, 5, 6, SAVE_VERSION].includes(info.version);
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

export function loadGame(slot: number): GameState | null {
  migrateLegacySave();
  const raw = slotContents(slot);
  if (!raw) return null;
  const s = readSave(raw);
  if (s) trackSave(s, slot, raw);
  return s;
}

export function clearSave(slot: number, expected = slotContents(slot)): boolean {
  if (expected === undefined || slotContents(slot) !== expected) return false;
  try {
    localStorage.removeItem(backupKey(slot));
    localStorage.removeItem(metaKey(slot));
    localStorage.removeItem(slotKey(slot));
    return true;
  } catch {
    return false;
  }
}
