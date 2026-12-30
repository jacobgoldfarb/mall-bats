import { app, refresh } from '../../app';
import { runtime } from '../../game/engine/runtime';
import { isInspecting } from '../../game/inspect';
import type { GameState } from '../../game/state';
import { canRemind, phoneMessages } from './pager';

const FIRST_MS = 30_000;
const SECOND_MS = 90_000;

export class PhoneReminders {
  private game?: GameState;
  private unread: number[] = [];
  private repeats = 0;
  private remainingMs = FIRST_MS;
  private lastMs?: number;

  suspend() {
    this.lastMs = undefined;
  }

  update(s: GameState, nowMs: number, active: boolean, defer: boolean) {
    const { pages, fresh } = phoneMessages(s);
    const elapsed = this.lastMs == null ? 0 : nowMs - this.lastMs;
    this.lastMs = active ? nowMs : undefined;
    if (s !== this.game || fresh.length !== this.unread.length || fresh.some((p, i) => p.id !== this.unread[i])) {
      // A partial read restarts the quiet interval but keeps the batch's remaining allowance.
      if (s !== this.game || fresh.some((p) => !this.unread.includes(p.id))) this.repeats = 0;
      this.game = s;
      this.unread = fresh.map((p) => p.id);
      this.remainingMs = FIRST_MS;
      return;
    }
    if (!active || !fresh.length || this.repeats >= 2) return;
    this.remainingMs -= elapsed;
    if (this.remainingMs > 0 || defer) return;
    this.remainingMs = SECOND_MS - FIRST_MS;
    this.repeats++;
    for (let i = fresh.length - 1; i >= 0; i--) {
      if (canRemind(s, fresh[i], pages)) return fresh[i].id;
    }
  }
}

const reminders = new PhoneReminders();
// A hidden tab can stop delivering frames altogether.
globalThis.document?.addEventListener('visibilitychange', () => reminders.suspend());

export function phoneFeedback(s: GameState, now: number, running: boolean, panning: boolean) {
  const feedback = runtime(s);
  const active = running && !document.hidden && !app.phoneView && !app.logOpen && !app.sheet && !app.report && !app.auctionOpen
    && !(app.mobile && app.buildOpen);
  const gesture = panning || !!app.view.dragStart || (app.mobile && !!(app.view.build || app.view.demolish || app.view.knock));
  const danger = app.closeCall !== null || s.inspections.some(isInspecting) || s.crew.some((c) => c.state === 'fleeing');
  const reminder = reminders.update(s, now, active, gesture || danger);
  const arrival = feedback.incomingTextId;
  feedback.incomingTextId = undefined;
  if (arrival != null && !phoneMessages(s).fresh.some((p) => p.id === arrival)) {
    const index = feedback.sfxQueue.indexOf('phone');
    if (index >= 0) feedback.sfxQueue.splice(index, 1);
    return;
  }
  const id = arrival ?? reminder;
  if (id == null) return;
  if (arrival == null) feedback.sfxQueue.push('phone');
  app.phoneBuzz = { id, until: now + 4700 };
  refresh();
}
