import { locateVisit } from '../visit';
import { execute } from '../../game/commands';
import { useEffect } from 'preact/hooks';
import { app, focusTile, refresh } from '../../app';
import { audio } from '../../audio/audio';
import { garyCanCover } from '../../game/inspect';
import { activeReturnsPageId } from '../../game/jobs';
import { hotTipTarget } from '../../game/orders';
import { campaignDay, dayOf, formatClock, formatDate, formatDeadline } from '../../game/time';
import type { GameState, LogEntry } from '../../game/state';
import { openJobs } from '../jobs';
import { DogPhoto } from '../art';

const unread = (s: GameState, page: LogEntry) => page.id > (s.flags.pagerRead ?? 0) && !s.readPages?.includes(page.id);

function incomingTextId() {
  return app.phoneBuzz && performance.now() < app.phoneBuzz.until ? app.phoneBuzz.id : undefined;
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

function Envelope() {
  return (
    <svg width="18" height="14" viewBox="0 0 16 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">
      <path fill-rule="evenodd" d="M0 0h16v12H0zM2 2v1h2v2h2v1h4V5h2V3h2V2zm0 3v5h12V5h-2v2h-2v1H6V7H4V5z" />
    </svg>
  );
}

interface Mail {
  s: GameState;
  pages: LogEntry[];
  fresh: LogEntry[];
  tip?: LogEntry;
}

function PhoneLinks({ s, tip, current }: Pick<Mail, 's' | 'tip'> & { current?: LogEntry }) {
  const visitor = s.ladder.find((v) => v.pageId !== current?.id);
  const hotTip = tip !== current ? tip : undefined;
  if (!visitor && !hotTip) return null;
  return (
    <div class="phone-links">
      {visitor && (
        <button onClick={() => openPhone(visitor.pageId)} title={`${visitor.candidate.name} is at the ladder`}>
          <Envelope /> Ladder
        </button>
      )}
      {hotTip && (
        <button onClick={() => openPhone(hotTip.id)} title={hotTip.text}>
          <Envelope /> Hot tip
        </button>
      )}
    </div>
  );
}

function FlipPhone({ s, pages, fresh, tip }: Mail) {
  const incoming = incomingTextId() != null;
  const index = pages.findIndex((p) => p.id === app.phoneView?.id);
  const i = index < 0 ? pages.length - 1 : index;
  const page = pages[i];
  const returns = page && page.id === activeReturnsPageId(s);
  const others = fresh.filter((p) => p !== page);
  const next = others[others.length - 1];
  const order = page && s.inspections.find((ins) => ins.pageId === page.id && ins.state === 'scheduled');
  const visitor = page && s.ladder.find((v) => v.pageId === page.id);
  useEffect(() => {
    // Pin the displayed page even if another comes in while reading.
    if (!app.phoneView || !page) return;
    app.phoneView.id = page.id;
    if (fresh.includes(page)) {
      (s.readPages ??= []).push(page.id);
      refresh();
    }
  }, [s, page?.id]);
  return (
    <section class={'logpanel flip-phone' + (incoming ? ' incoming' : '')} aria-label="Cellphone">
      <div class="phone-lid">
        <i class="earpiece" />
        <div class="phone-screen" aria-live="polite">
          <div class="phone-status">
            <i class="phone-signal" />
            <span>Messages</span>
            {page && <span>{i + 1}/{pages.length}</span>}
            <i class="phone-battery" />
          </div>
          {page
            ? (
              <>
                <div class="phone-sender">
                  <Envelope /> <b>{page.from}</b>
                </div>
                <time>{formatDate(dayOf(page.t)).slice(0, -6)} · {formatClock(page.t)}</time>
                <div class="phone-copy" key={page.id}>{page.text}</div>
                {visitor && <small>Until {formatDeadline(visitor.until)}</small>}
                {page === tip && <small>Ends at 6 AM</small>}
                {((page.from === 'Hot Tip' && page !== tip) || (page.from === 'Receiving' && !returns)) && <small>Ended</small>}
              </>
            )
            : (
              <div class="phone-empty">
                <Envelope />No messages
              </div>
            )}
        </div>
        <PhoneLinks s={s} tip={tip} current={page} />
      </div>
      <div class="phone-base">
        {app.mobile && (
          <button class="btn ghost" onClick={() => {
            closePhone();
            app.logOpen = true;
            refresh();
          }}>
            History
          </button>
        )}
        <div class="phone-hinge" />
        <div class="phone-keys">
          <button disabled={i <= 0} onClick={() => openPhone(pages[i - 1].id)}>◀ Older</button>
          <button class="phone-next" disabled={!next} onClick={() => next && openPhone(next.id)}>
            <Envelope /> Unread {others.length || ''}
          </button>
          <button disabled={i >= pages.length - 1} onClick={() => openPhone(pages[i + 1].id)}>Newer ▶</button>
          <button class="phone-locate" disabled={!page?.focus} onClick={() => {
            if (!page?.focus) return;
            if (order) locateVisit(order);
            else focusTile(page.focus.x, page.focus.y, page.focus.layer);
            closePhone();
          }}>
            Locate
          </button>
          {page && (page === tip || returns) && (
            <button class="phone-action" onClick={() => {
              closePhone();
              openJobs(app.view.selectedCrew ?? app.crewExpanded, 'night', returns ? 'pallets' : hotTipTarget(s));
            }}>
              {page === tip && s.score?.id === 'zalez' ? 'Plan' : 'Assign'}
            </button>
          )}
          {order && garyCanCover(s, order) && (
            <button class="phone-action" title="Once a week" onClick={() => {
              execute(s, { type: 'coverInspection', inspectionId: order.id });
              closePhone();
            }}>
              Ask Gary
            </button>
          )}
          {visitor && (
            <button class="phone-action" onClick={() => {
              execute(s, { type: 'visit', visitorId: visitor.id });
              closePhone();
            }}>
              Reply
            </button>
          )}
          <button class="phone-close" onClick={closePhone} title="Close phone (P)" aria-label="Close phone">
            <svg width="20" height="12" viewBox="0 0 10 6" fill="currentColor" aria-hidden="true">
              <path d="M0 2h1V1h2V0h4v1h2v1h1v3H7V2H3v3H0z" />
            </svg>
            End
          </button>
        </div>
      </div>
    </section>
  );
}

function Pocket({ s, pages, fresh, tip }: Mail) {
  const recent = pages[pages.length - 1];
  const id = incomingTextId();
  const incoming = id == null ? undefined : pages.find((p) => p.id === id);
  const [clock, period] = formatClock(s.time).split(' ');
  return (
    <div class={'pocket' + (incoming ? ' incoming' : '')}>
      <button class="pocket-open" key={recent?.id} title="Open phone (P)" aria-keyshortcuts="P"
        aria-label={`Open phone, ${fresh.length} unread${incoming ? ', new text from ' + incoming.from : ''}`} onClick={() => openPhone()}
      >
        <kbd>P</kbd>
        <span class="outer-screen">
          <span class="outer-status">
            {fresh.length
              ? (
                <span class="outer-unread">
                  <Envelope />
                  {fresh.length}
                </span>
              )
              : <i class="phone-signal" />}
            <i class="phone-battery" />
          </span>
          {incoming
            ? <strong>{incoming.from}</strong>
            : (
              <time>
                {clock}
                <small>{period}</small>
              </time>
            )}
        </span>
      </button>
      <PhoneLinks s={s} tip={tip} />
    </div>
  );
}

function Entry({ s, entry: l }: { s: GameState; entry: LogEntry }) {
  const message = l.kind === 'phone';
  const look = () => {
    if (message) openPhone(l.id);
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
  if (app.phoneView) {
    // History can still contain a message that rolled off the device.
    const id = app.phoneView.id;
    const archived = id && !pages.some((p) => p.id === id) && s.log.find((l) => l.id === id && l.kind === 'phone');
    return <FlipPhone s={s} pages={archived ? [archived, ...pages] : pages} fresh={fresh} tip={tip} />;
  }
  const last = s.log[s.log.length - 1];
  return (
    <section class={'logpanel pocket-dock' + (app.logOpen ? '' : ' mini')}>
      {app.logOpen && (
        <div class="log panel" aria-label="Mall history">
          {s.log.slice().reverse().map((l) => <Entry s={s} entry={l} key={l.id} />)}
        </div>
      )}
      {!app.logOpen && last && last.kind !== 'phone' && !app.toasts.some((t) => t.moment) && (
        <div class="activity-line" key={last.id}>
          <Entry s={s} entry={last} />
        </div>
      )}
      <button class="history-toggle" aria-label="History" title={app.logOpen ? 'Collapse history' : 'Expand history'}
        aria-expanded={app.logOpen} onClick={() => {
        app.logOpen = !app.logOpen;
        audio.play('click');
        refresh();
      }}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M2 4h2V2h2V0h4v2h2v2h2v3h-3V5H9V3H7v2H5v2H2zM0 10h16v2H0zM0 14h16v2H0z" />
        </svg>
        History
      </button>
      <Pocket s={s} pages={pages} fresh={fresh} tip={tip} />
    </section>
  );
}
