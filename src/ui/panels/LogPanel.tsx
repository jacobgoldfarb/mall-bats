import { locateVisit } from '../visit';
import { execute } from '../../game/commands';
import { useEffect } from 'preact/hooks';
import { app, focusTile, refresh } from '../../app';
import { audio } from '../../audio/audio';
import { garyCanCover } from '../../game/inspect';
import { campaignDay, dayOf, formatClock, formatDate } from '../../game/time';
import type { GameState, LogEntry } from '../../game/state';
import { openJobs } from '../jobs';
import { DogPhoto } from '../art';

const unread = (s: GameState, page: LogEntry) => page.id > (s.flags.pagerRead ?? 0) && !s.readPages?.includes(page.id);

export function openPager(id?: number) {
  app.pagerView = { id };
  app.pagerBuzzUntil = 0;
  audio.play('click');
  refresh();
}

function closePager() {
  app.pagerView = null;
  audio.play('pagerClose');
  refresh();
}

function Envelope() {
  return (
    <svg width="18" height="14" viewBox="0 0 16 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">
      <path fill-rule="evenodd" d="M0 0h16v12H0zM2 2v1h2v2h2v1h4V5h2V3h2V2zm0 3v5h12V5h-2v2h-2v1H6V7H4V5z" />
    </svg>
  );
}

function PagerFace({ lit }: { lit: boolean }) {
  return (
    <>
      <i class={'pager-led' + (lit ? ' lit' : '')} />
      <strong>NORTHGATE</strong>
      <span>PG–04</span>
      <i class="pager-speaker" />
    </>
  );
}

interface Mail {
  s: GameState;
  pages: LogEntry[];
  fresh: LogEntry[];
  tip?: LogEntry;
}

function PagerLinks({ s, tip, current }: Pick<Mail, 's' | 'tip'> & { current?: LogEntry }) {
  const visitor = s.ladder.find((v) => v.pageId !== current?.id);
  const hotTip = tip !== current ? tip : undefined;
  if (!visitor && !hotTip) return null;
  return (
    <div class="pager-links">
      {visitor && (
        <button onClick={() => openPager(visitor.pageId)} title={`${visitor.candidate.name} is at the ladder`}>
          <Envelope /> Ladder
        </button>
      )}
      {hotTip && (
        <button onClick={() => openPager(hotTip.id)} title={hotTip.text}>
          <Envelope /> Hot tip
        </button>
      )}
    </div>
  );
}

function Pager({ s, pages, fresh, tip }: Mail) {
  const id = app.pagerView?.id ?? fresh[fresh.length - 1]?.id;
  const index = pages.findIndex((p) => p.id === id);
  const i = index < 0 ? pages.length - 1 : index;
  const page = pages[i];
  const others = fresh.filter((p) => p !== page);
  const next = others[others.length - 1];
  const order = page && s.inspections.find((ins) => ins.pageId === page.id && ins.state === 'scheduled');
  const visitor = page && s.ladder.find((v) => v.pageId === page.id);
  useEffect(() => {
    // Pin the displayed page even if another comes in while reading.
    if (!app.pagerView || !page) return;
    app.pagerView.id = page.id;
    if (fresh.includes(page)) {
      (s.readPages ??= []).push(page.id);
      refresh();
    }
  }, [s, page?.id]);
  return (
    <section class="logpanel pager" aria-label="Pocket pager">
      <div class="pager-case">
        <div class="pager-brand">
          <PagerFace lit={!!next} />
          <PagerLinks s={s} tip={tip} current={page} />
          <button class="pager-close" onClick={closePager} title="Put away (P)" aria-label="Close pager">×</button>
        </div>
        <div class="pager-screen" aria-live="polite">
          <div class="pager-status">
            <i class="pager-signal" />
            <span>{page ? formatDate(dayOf(page.t)).slice(0, -6) : 'STANDBY'}</span>
            <span>{formatClock(page?.t ?? s.time)}</span>
            <span>{page ? pages.length - i : 0} / {pages.length}</span>
            <i class="pager-battery" />
          </div>
          <div class="pager-copy" key={page?.id}>
            <b>{page?.from ?? 'No messages'}</b>
            {visitor && <small>Until {formatClock(visitor.until)} · {formatDate(dayOf(visitor.until)).slice(0, -6)}</small>}
            {page && page === tip && <small>Ends at 6 AM</small>}
            {page?.from === 'Hot Tip' && page !== tip && <small>Ended</small>}
            <div>{page?.text ?? 'Standing by.'}</div>
          </div>
        </div>
        <div class="pager-keys">
          <button disabled={i <= 0} onClick={() => openPager(pages[i - 1].id)}>◀ Older</button>
          <button disabled={i >= pages.length - 1} onClick={() => openPager(pages[i + 1].id)}>Newer ▶</button>
          <button class="pager-next" disabled={!next} onClick={() => next && openPager(next.id)}>Unread {others.length || ''}</button>
          <button class="pager-locate" disabled={!page?.focus} onClick={() => {
            if (!page?.focus) return;
            if (order) locateVisit(order);
            else focusTile(page.focus.x, page.focus.y, page.focus.layer);
            closePager();
          }}>
            Locate
          </button>
          {page && page === tip && (
            <button class="pager-action" onClick={() => {
              closePager();
              openJobs(app.view.selectedCrew ?? app.crewExpanded, 'night');
            }}>
              {s.score?.id === 'zalez' ? 'Plan' : 'Assign'}
            </button>
          )}
          {order && garyCanCover(s, order) && (
            <button class="pager-action" title="Once a week" onClick={() => {
              execute(s, { type: 'coverInspection', inspectionId: order.id });
              closePager();
            }}>
              Ask Gary
            </button>
          )}
          {visitor && (
            <button class="pager-action" onClick={() => {
              execute(s, { type: 'visit', visitorId: visitor.id });
              closePager();
            }}>
              Reply
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function Pocket({ s, pages, fresh, tip }: Mail) {
  const now = performance.now();
  const recent = pages[pages.length - 1];
  const incoming = !!recent && now < app.pagerBuzzUntil;
  const preview = incoming ? recent : fresh[fresh.length - 1] ?? recent;
  const cycle = now % 15000;
  const display = !preview || cycle > 11500 ? formatClock(s.time) : cycle < 4500 ? preview.from : preview.text;
  return (
    <div class={'pocket pager' + (incoming ? ' incoming' : '')} key={recent?.id}>
      <div class="pager-case">
        <button class="pocket-open" title="Open pocket pager (P)" aria-label={'Open pager, ' + fresh.length + ' unread'}
          onClick={() => openPager(preview?.id)}
        >
          <span class="pager-brand">
            <PagerFace lit={!!fresh.length} />
            <kbd>P</kbd>
          </span>
          <span class="pager-screen">
            <span class="pager-line">
              <i class="pager-signal" />
              <strong class="idle-display">{display}</strong>
              <strong class="raised-display">{preview?.from ?? formatClock(s.time)}</strong>
              {fresh.length > 0 && <span class="new-count">{fresh.length} new</span>}
              <i class="pager-battery" />
            </span>
            <span class="pager-snippet">{preview?.text ?? 'No messages'}</span>
          </span>
        </button>
        <PagerLinks s={s} tip={tip} />
      </div>
    </div>
  );
}

function Entry({ s, entry: l }: { s: GameState; entry: LogEntry }) {
  const message = l.kind === 'phone';
  const look = () => {
    if (message) openPager(l.id);
    else if (l.focus) {
      focusTile(l.focus.x, l.focus.y, l.focus.layer);
      refresh();
    }
  };
  const content = (
    <>
      <time>{dayOf(l.t) !== dayOf(s.time) ? 'D' + (campaignDay(s, l.t) + 1) + ' ' : ''}{formatClock(l.t)}</time>
      {l.kind === 'pa' && <b class="pa">PA</b>}
      {message && <b class="phone">{l.from}</b>}
      {l.id === s.flags.dogCard && <DogPhoto size={32} />}
      <span>{l.text}</span>
      {(message || l.focus) && <i class="go">{message ? 'Read' : 'Look'}</i>}
    </>
  );
  return message || l.focus
    ? <button class={'entry has-focus ' + l.kind} onClick={look}>{content}</button>
    : <div class={'entry ' + l.kind}>{content}</div>;
}

export function LogPanel({ s }: { s: GameState }) {
  const pages = s.pager ?? s.log.filter((l) => l.kind === 'phone');
  const fresh = pages.filter((p) => unread(s, p));
  const score = s.score;
  // Older saves predate the link between a score and its message.
  const tip = score && score.usesLeft > 0
    ? pages.slice().reverse().find((p) => score.pageId ? p.id === score.pageId : p.from === 'Hot Tip' && p.text.startsWith(score.name))
    : undefined;
  if (app.pagerView) {
    // History can still contain a message that rolled off the device.
    const id = app.pagerView.id;
    const archived = id && !pages.some((p) => p.id === id) && s.log.find((l) => l.id === id && l.kind === 'phone');
    return <Pager s={s} pages={archived ? [archived, ...pages] : pages} fresh={fresh} tip={tip} />;
  }
  const last = s.log[s.log.length - 1];
  return (
    <section class={'logpanel pocket-dock' + (app.logOpen ? '' : ' mini')}>
      {app.logOpen
        ? (
          <div class="log panel" aria-label="Mall history">
            {s.log.slice().reverse().map((l) => <Entry s={s} entry={l} key={l.id} />)}
          </div>
        )
        : last && last.kind !== 'phone' && !app.toasts.some((t) => t.moment)
          && (
            <div class="activity-line" key={last.id}>
              <Entry s={s} entry={last} />
            </div>
          )}
      <div class="dock-row">
        <Pocket s={s} pages={pages} fresh={fresh} tip={tip} />
        <button class="history-toggle" aria-expanded={app.logOpen} onClick={() => {
          app.logOpen = !app.logOpen;
          audio.play('click');
          refresh();
        }}>
          History {app.logOpen ? '▾' : '▴'}
        </button>
      </div>
    </section>
  );
}
