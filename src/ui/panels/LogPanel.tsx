import { app, focusTile, refresh } from '../../app';
import { formatClock } from '../../game/time';
import type { GameState } from '../../game/state';
import { Icon } from '../icons';

export function LogPanel({ s }: { s: GameState }) {
  const entries = (app.logOpen ? s.log.slice() : s.log.slice(-2)).reverse();
  return (
    <div class={`logpanel panel ${app.logOpen ? '' : 'mini'}`}>
      <div class="panel-head" onClick={() => ((app.logOpen = !app.logOpen), refresh())} title={app.logOpen ? 'Show less' : 'Show more'}>
        <span>
          <Icon name="pager" size={16} /> PA & Pager
        </span>
        <small>{app.logOpen ? 'LESS ▴' : 'MORE ▾'}</small>
      </div>
      <div class="log">
        {entries.map((l) => (
          <div
            class={`entry ${l.kind} ${l.focus ? 'has-focus' : ''}`}
            title={l.focus ? 'Click to look' : undefined}
            onClick={() => {
              if (l.focus) focusTile(l.focus.x, l.focus.y, l.focus.layer);
              refresh();
            }}
          >
            <time>{formatClock(l.t)}</time>
            {l.kind === 'pa' && <b class="pa">PA</b>}
            {l.kind === 'phone' && <b class="phone">{l.from}</b>}
            <span>{l.text}</span>
            {l.focus && <i class="go">LOOK</i>}
          </div>
        ))}
      </div>
    </div>
  );
}
