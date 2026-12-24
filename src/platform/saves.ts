import { SAVE_VERSION } from '../game/create';
import { serializeGame, deserializeGame, forkGame } from '../game/serialization';
import { keepPlaying } from '../game/ending';
import type { GameState, Look, Difficulty } from '../game/state';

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
    writeSlot(slot, serializeGame(s), summarize(s, slot, Date.now()));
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
  const endless = forkGame(s);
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

export function loadGame(slot: number): GameState | null {
  migrateLegacySave();
  const raw = localStorage.getItem(slotKey(slot));
  if (!raw) return null;
  return deserializeGame(raw);
}

export function clearSave(slot: number) {
  localStorage.removeItem(slotKey(slot));
  localStorage.removeItem(metaKey(slot));
}
