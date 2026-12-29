import { app, refresh } from '../../app';
import { audio } from '../../audio/audio';
import type { GameState } from '../../game/state';

export function phoneMessages(s: GameState) {
  const pages = s.pager ?? s.log.filter((l) => l.kind === 'phone');
  const fresh = pages.filter((page) => page.id > (s.flags.pagerRead ?? 0) && !s.readPages?.includes(page.id));
  return { pages, fresh };
}

export function openPhone(id?: number) {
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
