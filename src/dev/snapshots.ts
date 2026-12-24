// Dev-only named save slots, kept apart from the real save. Also file export/import for sharing repro states.
import { serializeGame, deserializeGame } from '../game/serialization';
import type { GameState } from '../game/state';
import { dayOf, formatDate } from '../game/time';

const INDEX_KEY = 'dropceiling.dev.snaps';
const slotKey = (name: string) => `dropceiling.dev.snap.${name}`;

export interface SnapMeta {
  name: string;
  savedAt: number;
  date: string;
  cash: number;
  level: number;
  crew: number;
}

export function listSnaps(): SnapMeta[] {
  try {
    return JSON.parse(localStorage.getItem(INDEX_KEY) ?? '[]');
  } catch {
    return [];
  }
}

const writeIndex = (list: SnapMeta[]) => localStorage.setItem(INDEX_KEY, JSON.stringify(list));

/** Throws if localStorage is full. */
export function saveSnap(name: string, s: GameState) {
  localStorage.setItem(slotKey(name), serializeGame(s));
  const meta: SnapMeta = { name, savedAt: Date.now(), date: formatDate(dayOf(s.time)), cash: Math.floor(s.cash), level: s.level,
    crew: s.crew.length };
  writeIndex([meta, ...listSnaps().filter((m) => m.name !== name)]);
}

export function deleteSnap(name: string) {
  localStorage.removeItem(slotKey(name));
  writeIndex(listSnaps().filter((m) => m.name !== name));
}

/** Parse a state and make it the live one for the sim (RNG + derived caches). */
export function hydrate(raw: string): GameState {
  const s = deserializeGame(raw);
  if (!s) throw new Error('Invalid or unsupported save');
  return s;
}

export function loadSnap(name: string): GameState {
  const raw = localStorage.getItem(slotKey(name));
  if (!raw) throw new Error(`No snapshot named "${name}"`);
  return hydrate(raw);
}

export function exportFile(s: GameState) {
  const blob = new Blob([serializeGame(s)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `mallbats-day${dayOf(s.time)}-lv${s.level}-${Date.now().toString(36)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function importFile(): Promise<GameState> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return reject(new Error('No file'));
      try {
        resolve(hydrate(await f.text()));
      } catch (e) {
        reject(e);
      }
    };
    input.click();
  });
}
