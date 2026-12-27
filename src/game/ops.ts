import { levelsFor, SUSPICION_LEVELS, levelInfo, MAX_BATS } from './defs';
import { dayOf, md } from './time';
import { runtime } from './engine/runtime';
import type { Crew, GameState, InspectionKind, LogKind, Modal, RadioChannel } from './state';
import { getDerived } from './world';

export const rand = (s: GameState) => runtime(s).rand;

export type WorldCue = { x: number; y: number; layer: 0 | 1 } & (
  | { kind: 'build' }
  | { kind: 'fountain'; cash: number }
  | { kind: 'wish'; name: string }
);

export function worldCue(s: GameState, cue: WorldCue) {
  const queue = runtime(s).worldQueue;
  if (queue.length < 64 || cue.kind !== 'build') queue.push(cue);
  if (queue.length > 64) queue.shift();
}

export type Sfx = 'splash' | 'chime' | 'coin' | 'cash' | 'build' | 'demolish' | 'alert' | 'spotted' | 'caught' | 'escape' | 'click'
  | 'phoneOpen' | 'phoneClose' | 'phone' | 'squeak' | 'bad' | 'good' | 'levelup' | 'climb' | 'huh' | 'knockBack' | 'ladder';

export const sfx = (s: GameState, name: Sfx) => {
  const { sfxQueue } = runtime(s);
  if (sfxQueue.length < 12) sfxQueue.push(name);
};

// Illustrated updates never pause the simulation or interrupt fast-forward.
export interface Moment {
  art: 'crackdown' | 'closed' | 'returned' | 'left' | 'blackout' | 'heist' | 'blackfriday' | 'halloween' | 'clear' | InspectionKind;
  title: string;
  detail: string;
  bat?: Crew;
  inspectionRoom?: number;
}

export function moment(s: GameState, art: Moment['art'], title: string, detail: string, subject?: Pick<Moment, 'bat' | 'inspectionRoom'>) {
  const { momentQueue } = runtime(s);
  momentQueue.push({ art, title, detail, ...subject });
  if (momentQueue.length > 4) momentQueue.shift();
}

export function notify(s: GameState, text: string) {
  const { noticeQueue } = runtime(s);
  if (noticeQueue.length < 6) noticeQueue.push(text);
}

export function log(s: GameState, text: string, kind: LogKind = 'info', focus?: { x: number; y: number; layer: 0 | 1 }, from?: string) {
  const entry = { id: s.nextId++, t: s.time, text, kind, focus, from };
  if (kind === 'phone') {
    const pager = s.pager ??= s.log.filter((l) => l.kind === 'phone').slice(-23);
    pager.push(entry);
    if (pager.length > 24) {
      // A waiting visitor's page is the only way to reply.
      const oldest = pager.findIndex((page) => !s.ladder.some((v) => v.pageId === page.id));
      const [removed] = pager.splice(oldest, 1);
      if (s.readPages) s.readPages = s.readPages.filter((id) => id !== removed.id);
    }
  }
  s.log.push(entry);
  if (s.log.length > 120) s.log.splice(0, s.log.length - 120);
  return entry.id;
}

export function canAfford(stock: Pick<GameState, 'cash' | 'parts'>, cost: number, parts = 0) {
  return stock.cash >= cost && stock.parts >= parts;
}

export function clearFeedback(s: GameState, { keepAchievements = false } = {}) {
  runtime(s).incomingTextId = undefined;
  runtime(s).worldQueue.length = 0;
  const { sfxQueue, achievementQueue, levelUpQueue, noticeQueue, momentQueue } = runtime(s);
  if (!keepAchievements) achievementQueue.length = 0;
  sfxQueue.length = levelUpQueue.length = 0;
  noticeQueue.length = momentQueue.length = 0;
}

export function pa(s: GameState, text: string, kind: 'routine' | 'special' = 'special') {
  log(s, text, 'pa');
  if (kind === 'special' && !runtime(s).sfxQueue.includes('chime')) sfx(s, 'chime');
}

// The scanner holds the last call on each channel. No pages, alerts or RNG draws.
export function transmit(s: GameState, channel: RadioChannel, text: string) {
  if (getDerived(s).scanner) (s.radio ??= {})[channel] = { t: s.time, text };
}

export function phone(s: GameState, from: string, text: string, focus?: GameState['log'][number]['focus']) {
  const id = log(s, text, 'phone', focus, from);
  const feedback = runtime(s);
  // A visitor can text on the same morning tick as the tip. Keep the tip on the outer screen.
  if (feedback.incomingTextId == null || feedback.incomingTextId !== s.score?.pageId) feedback.incomingTextId = id;
  if (!feedback.sfxQueue.includes('phone')) sfx(s, 'phone');
  return id;
}

export function pushModal(s: GameState, m: Omit<Modal, 'id'>) {
  s.modals.push({ ...m, id: s.nextId++ });
}

export function earn(s: GameState, amount: number) {
  if (amount <= 0) return;
  s.cash += amount;
  s.totalEarned += amount;
  s.todayIncome += amount;
  // Doorbuster follows the calendar date, even across the 6 AM report.
  if (!s.achievements.includes('BLACK_FRIDAY')) {
    const day = dayOf(s.time);
    const [month, date] = md(day);
    if (month === 11 && date === 26) {
      if (s.flags.doorbusterDay !== day) {
        s.flags.doorbusterDay = day;
        s.flags.doorbusterIncome = 0;
      }
      s.flags.doorbusterIncome = (s.flags.doorbusterIncome ?? 0) + amount;
      if (s.flags.doorbusterIncome >= 1000) unlock(s, 'BLACK_FRIDAY');
    }
  }
  while (levelOf(s) > s.level) levelUp(s, s.level + 1);
}

export const levelOf = (s: GameState) => levelsFor(s).filter((l) => s.totalEarned >= l.earned).length;

export function pressure(s: GameState, fromLevel: number, fullAtLevel: number): number {
  const from = levelInfo(s, fromLevel).earned;
  const full = levelInfo(s, fullAtLevel).earned;
  return Math.min(1, Math.max(0, (s.totalEarned - from) / (full - from)));
}

function levelUp(s: GameState, level: number) {
  s.level = level;
  const { title } = levelInfo(s, level);
  log(s, `Level ${level} · ${title}`, 'good');
  // Reserve the retired warning IDs so replays keep the same Bat and shopper IDs.
  if (level === 3 || level === 4 || level === 6) s.nextId++;
  runtime(s).levelUpQueue.push(level);
  sfx(s, 'levelup');
}

export function suspicionLevel(alert: number): number {
  let lvl = 0;
  SUSPICION_LEVELS.forEach((l, i) => {
    if (alert >= l.at) lvl = i;
  });
  return lvl;
}

const BASE_SUSPICION_DECAY = { easy: 2.6, normal: 1.5, hard: 1.0 };
export const CLEAN_NIGHT_DECAY = 1.5;

export function suspicionDecay(s: GameState, cleanNight: boolean): number {
  // A quiet night helps more when management is already watching.
  const extra = Math.min(2, Math.max(0, s.suspicion - 15) * 0.05);
  const quiet = cleanNight ? CLEAN_NIGHT_DECAY + extra : 0;
  return BASE_SUSPICION_DECAY[s.difficulty] + quiet + s.suspicion * 0.05;
}

const DIFF_SUSPICION = { easy: 0.7, normal: 1, hard: 1.3 };

export function suspicionGain(amount: number) {
  return (amount > 0 ? '+' : amount < 0 ? '−' : '')
    + (amount && Math.abs(amount) < 0.05 ? '<0.1' : Number(Math.abs(amount).toFixed(1)));
}

export function projectedSuspicion(s: GameState, amount: number) {
  if (amount <= 0) return amount;
  const d = getDerived(s);
  const mitigation = d.nookSet.has('command') ? 0.75 : d.scanner ? 0.85 : 1;
  return amount * DIFF_SUSPICION[s.difficulty] * mitigation * (s.gary.insider ? 0.85 : 1);
}

export function raiseSuspicion(s: GameState, amount: number, reason: string) {
  const before = suspicionLevel(s.suspicion);
  const a = projectedSuspicion(s, amount);
  const applied = Math.max(0, Math.min(100, s.suspicion + a)) - s.suspicion;
  s.suspicion += applied;
  const entry = (s.tally.suspicion[reason] ??= { amount: 0, count: 0 });
  entry.amount += applied;
  entry.count++;
  if (a >= 2 && applied > 0) log(s, `Suspicion ${suspicionGain(applied)} · ${reason}`, 'bad');
  const after = suspicionLevel(s.suspicion);
  if (after < before) updateCameras(s);
  if (after > before) {
    sfx(s, 'alert');
    const lvl = SUSPICION_LEVELS[after];
    pa(s, `Security memo: threat level raised to ${lvl.name.toUpperCase()}. ${lvl.desc}`);
    updateCameras(s);
  }
  return applied;
}

export function updateCameras(s: GameState) {
  const lvl = suspicionLevel(s.suspicion);
  const count = [2, 4, 5, 7, 8][lvl];
  s.cameras.forEach((c, i) => (c.active = i < count));
}

export function unlock(s: GameState, id: string) {
  if (s.achievements.includes(id)) return;
  s.achievements.push(id);
  runtime(s).achievementQueue.push(id);
}

export const ACHIEVEMENTS: Record<string, { name: string; desc: string }> = {
  WALL_TO_WALL: { name: 'Wall to Wall', desc: 'Floor every buildable ceiling tile.' },
  SHOES_OFF: { name: 'No Shoes Upstairs', desc: 'Carpet 100 tiles at home.' },
  FIRST_NIGHT: { name: 'Home Sweet Plenum', desc: 'Earn cash on a night job downstairs.' },
  WISHING_WELL: { name: 'Every Wish Has a Price', desc: 'Fish $100 out of the fountain.' },
  RACCOONS: { name: 'It Was Raccoons', desc: 'Have an inspector blame your Taxidermy Raccoon.' },
  GARY: { name: "Gary's Friend", desc: "Earn Gary's trust." },
  POWERSELLER: { name: 'eBay Power Seller', desc: 'Sell 50 goods on eBay.' },
  BLACK_FRIDAY: { name: 'Doorbuster', desc: 'Earn $1,000 on Black Friday.' },
  GHOST: { name: 'Ghost of Northgate', desc: 'Go 10 nights in a row without being spotted.' },
  FULL_HOUSE: { name: 'Full House', desc: `Have ${MAX_BATS} Bats in your crew.` },
  KING: { name: 'King of Northgate', desc: 'Win the auction.' },
  EVICTED: { name: 'Trespassed', desc: 'Get evicted.' },
  NOTHING: { name: 'Must Be the Pipes', desc: 'Have an inspection find nothing.' },
};

export function auctionBid(s: GameState): number {
  const mult = { easy: 0.75, normal: 1, hard: 1.25 }[s.difficulty];
  return Math.round(((22500 + 30000 * s.mallHealth + s.bidPremium) * mult) / 100) * 100;
}
