import type { ComponentChildren } from 'preact';
import { useState, useLayoutEffect, useRef } from 'preact/hooks';
import { app, refresh } from '../../app';
import { audio } from '../../audio/audio';
import { execute } from '../../game/commands';
import { coverState } from '../../game/crew';
import { JOB, BUILD, type JobId } from '../../game/defs';
import { shiftHours, shiftStatus } from '../../game/jobs';
import { guideStep } from '../../game/objectives';
import { routine, scheduledJob, type Shift } from '../../game/orders';
import { nightRisk } from '../../game/security';
import type { Crew, GameState } from '../../game/state';
import { powerLoss } from '../../game/world';
import { crewSprite } from '../../render/roster';
import { SecurityBadge } from '../BatStatus';
import { awayStatus, heatReading, nightWarning } from '../format';
import { Icon, SkillIcon } from '../icons';
import { jobOffer } from './jobOffer';
import { guideShift } from '../opening';
import { Portrait, SkillRow } from '../widgets';

type Board = { s: GameState; selected: Crew | null; shift: Shift; paired: boolean };
function compare(offer: ReturnType<typeof jobOffer>) {
  if (!offer.assigned && offer.unavailable) return offer.unavailable === 'Pick another Bat' ? 'Other role' : offer.unavailable;
  if (offer.e?.yields.startsWith('Chance')) return 'Chance';
  const yields = offer.e?.yields.replace(/ \+ \d+ goods$/, '');
  return yields?.split(' from ')[0].split(' for ')[0].replace(' blackout', '').replace(' off hottest bill', '').split(/(food|goods|parts)/)
    .map((v, i) =>
      i % 2
        ? (
          <span role="img" aria-label={v}>
            <Icon name={v} size={15} />
          </span>
        )
        : v
    );
}
function Roster({ s, selected, shift, paired }: Board) {
  const [folded, setFolded] = useState(false);
  const id = app.jobsPreview;
  const pair = paired && (id === 'zalez' || id === 'breakers');
  const compact = folded && selected;
  return (
    <section class="jb-team">
      <button class="jb-columns" aria-expanded={!compact} aria-controls="jb-roster" onClick={() => setFolded(!folded)}>
        <b>
          Bats <i />
        </b>
        {compact
          ? (
            <>
              <strong>{selected.name}</strong>
              <span>{JOB[scheduledJob(s, selected, shift)].name}</span>
              <span>Heat {Math.floor(selected.heat)}</span>
            </>
          )
          : (
            <>
              <small>{id ? JOB[id].name : 'Assigned'}</small>
              <span>Assigned</span>
              {id ? <span class="jb-est">{id === 'breakers' ? 'Blackout' : 'Estimate'}</span> : (
                <span class="jb-keys">
                  <SkillIcon stat="stealth" />
                  <SkillIcon stat="charm" />
                  <SkillIcon stat="handy" />
                </span>
              )}
              <span>Heat</span>
            </>
          )}
      </button>
      <div id="jb-roster" hidden={!!compact}>
        {s.crew.map((c) => {
          const away = c.state === 'away' ? awayStatus(s, c) : null;
          const assignment = away ? away.label : shiftStatus(s, c, shift) ?? JOB[scheduledJob(s, c, shift)].name;
          return (
            <button key={c.id} class="jb-row" disabled={!!away} aria-pressed={c === selected} onClick={() => {
              app.jobsCrew = c.id;
              audio.play('click');
              refresh();
            }}>
              <Portrait sprite={crewSprite(c)} look={c.look} size={36} />
              <b>
                {c.name}
                <SecurityBadge s={s} c={c} />
              </b>
              <span class="jb-duty">{assignment}</span>
              {away
                ? <span>{away.back}</span>
                : id
                ? <span class="jb-est">{compare(jobOffer(s, c, shift, JOB[id], pair))}</span>
                : <SkillRow s={s} crew={c} compact />}
              <span class={`jb-heat ${coverState(c)}`} title={heatReading(c)}>
                <small>Heat </small>
                {Math.floor(c.heat)}
                <i>
                  <b style={{ width: Math.min(c.heat, 100) + '%' }} />
                </i>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
function Decision({ s, shift, selected: c, paired, id }: { id: JobId; selected: Crew } & Board) {
  const offer = jobOffer(s, c, shift, JOB[id], paired && (id === 'zalez' || id === 'breakers'));
  const { assigned, once, canAdd, title, unavailable, blocked, waiting, schedule } = offer;
  const current = scheduledJob(s, c, shift);
  const regular = routine(c, shift);
  const danger = shift === 'night' && nightRisk(s, id) === 'high';
  const [error, setError] = useState<string | null>(null);
  function commit() {
    const err = assigned
      ? execute(s, { type: 'cancelJob', crewId: c.id, shift })
      : execute(s, { type: 'assignJob', crewId: c.id, shift, job: id });
    if (err) {
      setError(err);
      return;
    }
    audio.play('click');
    app.jobsPreview = undefined;
    refresh();
  }
  const prior = assigned
    ? current !== regular ? 'Back to ' + JOB[regular].name : `Rest every ${shift}`
    : once
    ? (shift === 'day' ? 'Today' : 'Tonight') + ' · Regular · ' + JOB[regular].name
    : 'Every ' + shift + ' · Was ' + JOB[current].name;
  const warnings = canAdd
    ? [
      shift === 'night' && nightWarning(s, c),
      danger && 'High risk',
      id === 'zalez' && 'Police sweep after entry',
      waiting ? 'Cut scheduled' : blocked,
      id === 'breakers' && offer.e?.limit,
      id === 'breakers' && offline(s),
    ].filter(Boolean).join(' · ')
    : null;
  const guided = app.view.objectiveOpen && guideShift(s, guideStep(s)) === shift && (id === 'busk' || id === 'fountain');
  return (
    <footer class="jb-confirm">
      {warnings && <div role="status">{warnings}</div>}
      {error && <div role="alert">{error}</div>}
      <div>
        <button class="btn ghost" aria-label="Cancel preview" onClick={() => {
          app.jobsPreview = undefined;
          refresh();
        }}>
          ×
        </button>
        <span>
          <b>{c.name} · {title}</b>
          {assigned || canAdd ? prior : unavailable}
        </span>
        <button class={`btn ${assigned ? 'danger' : ''}`} data-guide={guided && canAdd} disabled={!assigned && !canAdd} onClick={commit}>
          {assigned ? current === regular ? 'Clear job' : 'Cancel order' : schedule ? 'Schedule' : 'Assign'}
        </button>
      </div>
    </footer>
  );
}
function offline(s: GameState) {
  const names = new Set(powerLoss(s).map((o) => BUILD[o.type].name));
  if (s.objects.some((o) => o.type === 'pc')) names.add('eBay');
  return names.size ? 'Offline · ' + [...names].join(', ') : null;
}
export function PhoneJobs(
  { s, selected, shift, paired, tabs, children, close }: Board & { tabs: ComponentChildren; children: ComponentChildren;
    close: () => void },
) {
  const preview = app.jobsPreview;
  const list = useRef<HTMLDivElement>(null);
  const step = app.view.objectiveOpen ? guideStep(s) : null;
  const guide = guideShift(s, step);
  const [clear, setClear] = useState(false);
  const workers = s.crew.filter((c) => c.state !== 'away' && scheduledJob(s, c, shift) !== 'rest');
  const orders = workers.filter((c) => scheduledJob(s, c, shift) !== routine(c, shift));
  const clearable = orders.length ? orders : workers;
  useLayoutEffect(() => {
    list.current!.scrollTop = 0;
    setClear(false);
  }, [shift]);
  useLayoutEffect(() => {
    if (preview) list.current?.querySelector('.picking')?.scrollIntoView({ block: 'nearest' });
  }, [preview, selected]);
  return (
    <div class={`jb shift-${shift}`} role="dialog" aria-modal="true" aria-label="Job Board">
      <header>
        <h2>Job Board</h2>
        <span>
          <Icon name="alert" size={18} />Suspicion {Math.floor(s.suspicion)}
        </span>
        <button class="btn ghost" data-guide={step?.id === 'pay' && !guide} onClick={close}>Done</button>
      </header>
      <div class="jb-shift">
        {tabs}
        <span>{shiftHours(s, shift).split(' · ').pop()}</span>
      </div>
      {shift === 'day' && (s.flags.crackdownUntil ?? 0) > s.time && (
        <div class="event-tag">Double Heat · {Math.ceil((s.flags.crackdownUntil! - s.time) / 60)}h left</div>
      )}
      <Roster {...{ s, shift, selected, paired }} />
      <div class="jb-heading">
        <b>{shift === 'day' ? 'Day' : 'Night'} jobs</b>
        {selected
          ? (
            <>
              <Portrait look={selected.look} sprite={crewSprite(selected)} size={24} />
              <strong>{selected.name}</strong>
              <span>{coverState(selected) === 'wanted' ? 'Arrest at 100' : 'Energy ' + Math.round(selected.energy)}</span>
            </>
          )
          : 'All Bats away'}
      </div>
      <div class="jb-list" ref={list}>
        {children}
        {clearable.length > 1 && (
          <button class="btn ghost" onClick={() => setClear(!clear)}>
            {clear ? 'Keep jobs' : orders.length ? 'Cancel all orders' : `Clear all ${shift} jobs`}
          </button>
        )}
        {clear && clearable.length > 1 && (
          <button class="btn danger" onClick={() => {
            for (const c of clearable) execute(s, { type: 'cancelJob', crewId: c.id, shift });
            app.jobsPreview = undefined;
            setClear(false);
            refresh();
          }}>
            {orders.length ? 'Back to regular jobs' : 'Rest every ' + shift} · {clearable.map((c) => c.name).join(', ')}
          </button>
        )}
      </div>
      {preview && selected && <Decision key={preview + selected.id} {...{ s, shift, selected, paired, id: preview }} />}
    </div>
  );
}
