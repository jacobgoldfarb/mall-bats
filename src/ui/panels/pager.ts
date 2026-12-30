import { app, refresh } from '../../app';
import { audio } from '../../audio/audio';
import { activeReturnsPageId } from '../../game/jobs';
import { LAYOUT } from '../../game/layout';
import type { GameState, LogEntry } from '../../game/state';

export function phoneMessages(s: GameState) {
  const pages = s.pager ?? s.log.filter((l) => l.kind === 'phone');
  const fresh = pages.filter((page) => page.id > (s.flags.pagerRead ?? 0) && !s.readPages?.includes(page.id));
  return { pages, fresh };
}

export function activeTip(s: GameState, pages: LogEntry[]) {
  const score = s.score;
  if (!score || score.usesLeft <= 0) return;
  // Older saves predate the link between a score and its message.
  if (score.pageId != null)
    return pages.find((p) => p.id === score.pageId) ?? s.log.find((p) => p.id === score.pageId && p.kind === 'phone');
  return pages.slice().reverse().find((p) => p.from === 'Hot Tip' && p.text.startsWith(score.name));
}

export function canRemind(s: GameState, page: LogEntry, pages: LogEntry[]) {
  if (page.from === 'Hot Tip') return page === activeTip(s, pages);
  if (page.from === 'Receiving') return page.id === activeReturnsPageId(s);
  const at = page.focus;
  if (at?.layer === 1) {
    if (page.from === 'Night shift') return s.inspections.some((i) => i.pageId === page.id && i.state === 'scheduled');
    // Visitor texts keep their hatch location after the visitor leaves.
    if (at.x === LAYOUT.hatch.x && at.y === LAYOUT.hatch.y) return s.ladder.some((v) => v.pageId === page.id && v.until > s.time);
  }
  return true;
}

export function incomingBuzz() {
  return app.phoneBuzz && performance.now() < app.phoneBuzz.until ? app.phoneBuzz : null;
}

export function openPhone(id?: number) {
  if (id == null && app.state) {
    const { pages, fresh } = phoneMessages(app.state);
    id = (fresh.at(-1) ?? pages.at(-1))?.id;
  }
  audio.play(app.phoneView ? 'click' : 'phoneOpen');
  app.phoneView = { id };
  app.phoneBuzz = null;
  refresh();
}

export function closePhone() {
  app.phoneView = null;
  app.phoneBuzz = null;
  audio.play('phoneClose');
  refresh();
}
