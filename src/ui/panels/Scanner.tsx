import { useEffect, useState } from 'preact/hooks';
import { app, focusTile, refresh, selectBuild, selectObject } from '../../app';
import { BUILD, SUSPICION_LEVELS } from '../../game/defs';
import { isOwner } from '../../game/ending';
import { LAYOUT, idx } from '../../game/layout';
import { suspicionGain, suspicionLevel } from '../../game/ops';
import { biggestTap, powerProjectRatio, PREMIUM_PER_DAY } from '../../game/sim';
import type { GameState, RadioChannel } from '../../game/state';
import { roomLabel } from '../../game/storefronts';
import { dayOf, formatClock, formatDate } from '../../game/time';
import { getDerived } from '../../game/world';
import { Icon } from '../icons';
import { money } from '../format';

function closeReport() {
  app.report = undefined;
  refresh();
}

export function locateComplaint(s: GameState, ri: number) {
  const room = s.rooms[ri];
  if (room.smellComplaint || room.complaintCause === 'noises') s.flags.lesson_complaint = 1;
  const r = LAYOUT.rooms[ri];
  selectBuild(null);
  const culprit = room.hotW ? getDerived(s).objAt.get(idx(room.hotX, room.hotY)) : null;
  selectObject(app.mobile ? null : culprit?.id ?? null);
  focusTile(room.hotW ? room.hotX : r.x0, room.hotW ? room.hotY : r.y0, 1);
  app.view.overlay = room.smellComplaint ? 'smell' : room.complaintCause === 'noises' ? 'noise' : 'none';
  closeReport();
}

type Feed = { s: GameState };

function Threat({ s }: Feed) {
  const lvl = suspicionLevel(s.suspicion);
  const current = SUSPICION_LEVELS[lvl];
  const next = SUSPICION_LEVELS[lvl + 1];
  return (
    <>
      <strong title={current.desc}>{current.name} · {Math.floor(s.suspicion)}/100</strong>
      <div class="radio-track" aria-hidden="true">
        <i style={{ width: s.suspicion + '%' }} />
      </div>
      {next
        ? <small title={next.desc}>{next.name} at {next.at}</small>
        : <b>Police on call · {isOwner(s) ? 'Condemnation' : 'Eviction'} at 100</b>}
      {!!PREMIUM_PER_DAY[lvl] && !isOwner(s) && !!s.flags.auctionKnown && <div>Developer’s bid +{money(PREMIUM_PER_DAY[lvl])}/day</div>}
    </>
  );
}

export function SuspicionMeter({ s, onToggle }: Feed & { onToggle: () => void }) {
  const [channel, tune] = useState<RadioChannel>('security');
  const powered = getDerived(s).scanner;
  const built = powered || s.objects.some((o) => o.type === 'scanner');
  const open = app.report === 'security';
  useEffect(() => {
    if (open && !powered && app.report === 'security') closeReport();
  }, [open, powered]);

  const lvl = suspicionLevel(s.suspicion);
  const tier = SUSPICION_LEVELS[lvl];
  const next = SUSPICION_LEVELS[lvl + 1];
  const value = Math.floor(s.suspicion);
  const danger = isOwner(s) ? 'Condemnation at 100' : 'Eviction at 100';
  const top = Object.entries(s.tally.suspicion).filter(([, t]) => t.amount > 0).sort((a, b) => b[1].amount - a[1].amount)[0];
  const hint = [
    built && !powered && BUILD.scanner.name + ' · No power',
    top?.[0],
    next ? next.name + ' at ' + next.at + ' · ' + next.desc : danger,
  ].filter(Boolean).join('\n');
  const status = (
    <div class="suspicion-display">
      <div class="meter-head">
        <span class="label">SUSPICION</span>
        <b>{value} · {tier.name}</b>
      </div>
      <div class="alert-track">
        {SUSPICION_LEVELS.slice(1).map((l) => <i key={l.at} style={{ left: l.at + '%' }} />)}
        <div class="alert-fill" style={{ width: s.suspicion + '%' }} />
      </div>
      {(s.spottedTonight || !next) && (
        <span class="alert-note">
          {s.spottedTonight && (next ? 'Spotted tonight' : 'Spotted')}
          {s.spottedTonight && !next && ' · '}
          {!next && danger}
        </span>
      )}
    </div>
  );
  const style = `meter alert lvl${lvl}`;
  if (!powered)
    return (
      <div class={style} role="meter" tabIndex={0} title={hint} aria-label={built ? 'Suspicion · Scanner offline' : 'Suspicion'}
        aria-valuenow={value} aria-valuetext={value + ' · ' + tier.name}
      >
        <Icon name="alert" />
        {status}
      </div>
    );
  return (
    <>
      <button class={style + ' radio-preview'} aria-expanded={open} title={BUILD.scanner.name} onClick={onToggle}>
        <i class="radio-side" aria-hidden="true">
          <i class="radio-led" />
          <i class="radio-grille" />
        </i>
        {status}
      </button>
      {open && <RadioScanner s={s} channel={channel} tune={tune} />}
    </>
  );
}

function Security({ s }: Feed) {
  const changes = Object.entries(s.tally.suspicion).filter(([, t]) => t.amount)
    .sort((a, b) => Math.abs(b[1].amount) - Math.abs(a[1].amount));
  const net = changes.reduce((sum, [, t]) => sum + t.amount, 0);
  return (
    <>
      <Threat s={s} />
      <div class="radio-section">
        Since 6 AM <b>{suspicionGain(net)} net</b>
      </div>
      {!changes.length && <div>All quiet.</div>}
      {changes.map(([reason, t]) => (
        <div class="radio-row" key={reason}>
          <span>{reason}{t.count > 1 && ' ×' + t.count}</span>
          <b>{suspicionGain(t.amount)}</b>
        </div>
      ))}
    </>
  );
}

function Tenants({ s }: Feed) {
  const stores = s.rooms.map((room, i) => ({ room, i })).filter(({ room }) => room.complaint >= 15)
    .sort((a, b) => b.room.complaint - a.room.complaint);
  return (
    <>
      <strong title="At 100, the store calls for an inspection.">Store complaints</strong>
      {s.suspicion >= 80 && <b>Police sweep at 100</b>}
      {!stores.length && <div>All quiet downstairs.</div>}
      {stores.map(({ room, i }) => (
        <button class="radio-row" key={i} onClick={() => locateComplaint(s, i)}>
          <span>
            {roomLabel(s, i)}
            <small>{room.culprit ?? 'Staff grumbling'}</small>
          </span>
          <b>
            {Math.floor(room.complaint)}/100 ↗<small>{suspicionGain(room.complaintRate ?? 0)}/hr</small>
          </b>
        </button>
      ))}
    </>
  );
}

function Maintenance({ s }: Feed) {
  const bills = s.rooms.map((_, i) => ({ i, ratio: powerProjectRatio(s, i) }))
    .filter((r) => r.ratio > 0).sort((a, b) => b.ratio - a.ratio);
  return (
    <>
      <strong>Power bills</strong>
      <div class="radio-section">
        Mon · 8 AM <b>Forecast · % of budget</b>
      </div>
      {!bills.length && <div>All clear.</div>}
      {bills.map(({ i, ratio }, rank) => (
        <button class="radio-row" key={i} title={!rank && ratio > 1 ? 'Likely visit from the electrician.' : undefined} onClick={() => {
          const tap = biggestTap(s, i);
          selectBuild(null);
          selectObject(tap?.id ?? null);
          focusTile(tap?.x ?? LAYOUT.rooms[i].x0, tap?.y ?? LAYOUT.rooms[i].y0, 1);
          app.view.overlay = 'power';
          closeReport();
        }}>
          <span>{roomLabel(s, i)}</span>
          <b>
            <span class={ratio > 1 ? 'over-budget' : ''}>{Math.round(100 * ratio)}%</span> ↗
          </b>
        </button>
      ))}
    </>
  );
}

const channels: RadioChannel[] = ['security', 'tenants', 'maintenance'];

function RadioScanner({ s, channel, tune }: Feed & { channel: RadioChannel; tune: (c: RadioChannel) => void }) {
  const recentCall = (c: RadioChannel) => {
    const call = s.radio?.[c];
    return call && s.time - call.t < 1440 ? call : null;
  };
  const call = recentCall(channel);
  return (
    <section class="scanner" aria-label={BUILD.scanner.name}>
      <div class="radio-brand">
        <i class="radio-led" />
        <b>{BUILD.scanner.name}</b> SC–800 <i class="radio-grille" />
      </div>
      <div class="radio-lcd">
        <div class="radio-header">
          <b>CH 0{channels.indexOf(channel) + 1}</b> {channel} <i class="radio-signal" />
          {formatClock(s.time)}
        </div>
        <div class="radio-call" aria-live="polite">
          {call
            ? (
              <>
                <b>RX {dayOf(call.t) !== dayOf(s.time) && formatDate(dayOf(call.t)).slice(5, -6) + ' '}{formatClock(call.t)}</b>{' '}
                “{call.text}”
              </>
            )
            : 'Standby'}
        </div>
      </div>
      <div class="radio-keys">
        {channels.map((c) => (
          <button key={c} aria-pressed={c === channel} onClick={() => tune(c)}>
            {recentCall(c) && <i class="call-light" title="Recent call" />}
            {c}
          </button>
        ))}
        <button class="radio-off" title="Put away (Esc)" onClick={closeReport}>Exit</button>
      </div>
      <section class="radio-notes" aria-label="Bats’ notes">
        <div class="radio-notes-label">Bats’ notes</div>
        <div key={channel} class="radio-data">
          {channel === 'security' ? <Security s={s} /> : channel === 'tenants' ? <Tenants s={s} /> : <Maintenance s={s} />}
        </div>
      </section>
    </section>
  );
}
