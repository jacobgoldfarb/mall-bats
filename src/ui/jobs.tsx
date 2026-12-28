import { execute, staffing, offered } from '../game/commands';
import { jobArt } from './art';
import { guideShift } from './opening';
import { GUIDE_LEN, guideStep } from '../game/objectives';
import { dayHeatLabel } from '../game/rules/familiarity';
import { nightRisk, watchedSpot } from '../game/security';
import { awayStatus, heatReading } from './format';
import { AwayBat, BatMeters, SecurityBadge } from './BatStatus';
import { useState } from 'preact/hooks';
import { app, refresh, selectBuild } from '../app';
import { audio } from '../audio/audio';
import { charmRope, jobBlocked, LIVE_SENSORS, shiftKey, shiftNow } from '../game/crew';
import { BUILD, JOB, JOBS, isTipJob, type JobDef, type JobId } from '../game/defs';
import { powerLoss } from '../game/world';
import { formatClock } from '../game/time';
import { activeReturnsPageId, blackoutPlan, jobEstimate, jobLimitLabel, shiftHours, shiftStatus } from '../game/jobs';
import { ZELLERS_RETURN_PARTS } from '../game/rules/rewards';
import { levelOf } from '../game/ops';
import type { Crew, GameState } from '../game/state';
import { crewSprite } from '../render/renderer';
import { Icon, ShiftIcon, SkillIcon } from './icons';
import { LockedLevel, Portrait, SkillRow } from './widgets';
import { routine, scheduledJob, hotTipTarget, upcomingShift, type Shift } from '../game/orders';

const RISK_TEXT: Record<JobDef['risk'], string> = { none: 'Safe', low: 'Low risk', medium: 'Medium risk', high: 'High risk' };

let draggedCrew: number | null = null;

let dragGhost: HTMLCanvasElement | null = null;

// Chrome snapshots drag images without the #ui zoom, so the ghost has to live outside it.
function startDrag(e: DragEvent, c: Crew) {
  draggedCrew = c.id;
  refresh();
  e.dataTransfer!.setData('text/plain', String(c.id));
  const portrait = (e.currentTarget as HTMLElement).querySelector('canvas')!;
  if (!dragGhost) {
    dragGhost = document.createElement('canvas');
    dragGhost.style.cssText = 'position:fixed;left:-1000px;top:0;pointer-events:none';
    document.body.appendChild(dragGhost);
  }
  const size = portrait.getBoundingClientRect().width;
  dragGhost.width = portrait.width;
  dragGhost.height = portrait.height;
  dragGhost.style.width = dragGhost.style.height = `${size}px`;
  dragGhost.getContext('2d')!.drawImage(portrait, 0, 0);
  e.dataTransfer!.setDragImage(dragGhost, size / 2, size / 2);
}

function setJob(s: GameState, c: Crew, shift: Shift, job: JobId) {
  if (execute(s, { type: 'assignJob', crewId: c.id, shift, job })) return;
  audio.play('click');
  refresh();
}

function cancelJobs(s: GameState, crew: Crew[], shift: Shift) {
  for (const c of crew) execute(s, { type: 'cancelJob', crewId: c.id, shift });
  audio.play('click');
  refresh();
}

function cancelLabel(c: Crew, once: boolean, shift: Shift) {
  return once ? `${c.name} returns to ${JOB[routine(c, shift)].name}` : `${c.name} will rest every ${shift}.`;
}

export function openJobs(crewId: typeof app.view.selectedCrew, shift?: Shift, scrollToJob?: JobId) {
  if (app.view.build || app.view.knock || app.view.demolish) selectBuild(null);
  draggedCrew = null;
  const s = app.state!;
  const solo = s.crew.length === 1 && s.crew[0].state !== 'away' ? s.crew[0].id : null;
  app.jobsCrew = crewId === 'bandit' ? null : crewId ?? solo;
  const guided = app.view.objectiveOpen ? guideShift(s, guideStep(s)) : null;
  app.jobsShift = shift ?? guided ?? app.jobsShift ?? upcomingShift(s);
  app.menu = 'jobs';
  refresh();
  if (scrollToJob) {
    requestAnimationFrame(() => {
      document.querySelector(`.staff-card[data-job="${scrollToJob}"]`)?.scrollIntoView({ block: 'nearest' });
    });
  }
}

function shiftJobs(s: GameState, shift: Shift): JobDef[] {
  return JOBS.filter((j) => j.id !== 'rest' && offered(s, shift, j.id));
}

function eventLabel(s: GameState, def: JobDef) {
  if (def.id === hotTipTarget(s)) return 'Hot tip';
  if (def.id === 'doorbuster') return 'Black Friday';
  return null;
}

export function JobsMenu({ s }: { s: GameState }) {
  const crew = s.crew.filter((c) => c.state !== 'away');
  const selected = crew.find((c) => c.id === (draggedCrew ?? app.jobsCrew)) ?? null;
  const shift = app.jobsShift!;
  const step = app.view.objectiveOpen ? guideStep(s) : null;
  const guided = guideShift(s, step);
  const suggested = guided === shift ? shift === 'night' ? 'fountain' : 'busk' : null;
  const level = levelOf(s);
  const jobs = shiftJobs(s, shift);
  const unlocked = (j: JobDef) => level >= j.level || isTipJob(j.id);
  const open = jobs.filter(unlocked).sort((a, b) => Number(!!eventLabel(s, b)) - Number(!!eventLabel(s, a)));
  const paired = open.includes(JOB.zalez) && open.includes(JOB.breakers);
  const regular = paired ? open.filter((j) => j.id !== 'zalez' && j.id !== 'breakers') : open;
  const locked = jobs.filter((j) => !unlocked(j));
  const nextLevel = Math.min(...locked.map((j) => j.level));
  const otherEvent = shiftJobs(s, shift === 'day' ? 'night' : 'day').find((j) => unlocked(j) && eventLabel(s, j));
  const close = () => ((app.menu = 'none'), (draggedCrew = null), refresh());
  return (
    <div class="modal-wrap" onClick={close}>
      <div class={`modal panel jobs-menu shift-${shift} ${open.length === 2 && !paired ? 'two-jobs' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div class="jobs-title">
          <h2>Job Board</h2>
          <div class="shift-tabs" title="Switch shift (Tab)">
            {(['day', 'night'] as const).map((sh) => (
              <button data-guide={guided === sh && shift !== sh} aria-pressed={shift === sh}
                class={`shift-tab ${sh} ${shift === sh ? 'on' : ''}`} onClick={() => ((app.jobsShift = sh), audio.play('click'), refresh())}
              >
                <b>
                  {sh === 'day' ? 'Day shift' : 'Night shift'}
                  {shift !== sh && <kbd>Tab</kbd>}
                  {shift !== sh && otherEvent && <span class="event-tag">{eventLabel(s, otherEvent)}</span>}
                </b>
                <small>{shiftHours(s, sh)}</small>
              </button>
            ))}
          </div>
          {shift === 'day' && (s.flags.crackdownUntil ?? 0) > s.time
            && <span class="event-tag">Double Heat · {Math.ceil(((s.flags.crackdownUntil ?? 0) - s.time) / 60)}h left</span>}
          <button class="btn small ghost" data-guide={step?.id === 'pay' && !guided} onClick={close}>
            Done<kbd>J</kbd>
          </button>
        </div>
        {step && guided && (
          <div class="job-guide">
            <b>TO-DO · {step.number}/{GUIDE_LEN}</b> {step.text}
            {shift !== guided && <kbd>Tab</kbd>}
          </div>
        )}
        <CrewTray s={s} crew={crew} selected={selected} shift={shift} />
        <div class="staff-grid" key={shift}>
          {paired && <CharmPlan s={s} crew={crew} selected={selected} />}
          {regular.map((def) => (
            <StaffCard key={def.id} s={s} def={def} suggested={suggested === def.id} crew={crew} selected={selected} shift={shift} />
          ))}
          {locked.filter((j) => j.level === nextLevel).map((j) => (
            <div key={j.id} class="staff-card next-job" title={j.desc}>
              <b>{j.name}{j.shift === 'both' && <ShiftIcon shift={j.shift} />}</b>
              <LockedLevel level={j.level} />
            </div>
          ))}
        </div>
        {locked.some((j) => j.level > nextLevel) && (
          <details class="later-jobs" key={`later-${shift}`}>
            <summary>More jobs</summary>
            <div class="locked-row">
              {locked.filter((j) => j.level > nextLevel).map((def) => (
                <span title={def.desc}>
                  {def.name}
                  {def.shift === 'both' && <ShiftIcon shift={def.shift} />} <i>· LV {def.level}</i>
                </span>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}

type Team = { s: GameState; crew: Crew[]; selected: Crew | null };

function charmStatus(s: GameState) {
  const runner = staffing(s, null, 'night', 'zalez').staff[0];
  const electrician = staffing(s, null, 'night', 'breakers').staff[0];
  const plan = blackoutPlan(s);
  const calledOff = shiftNow(s) === 'night' && [runner, electrician].find((c) => c && c.calledOff === shiftKey(s));
  if (calledOff && (calledOff === runner || !plan?.active)) return calledOff.name + ' called off';
  if (!runner && !electrician && !plan?.active) return 'Two Bats needed';
  if (!runner) return 'Charm unstaffed';
  if (plan?.active) return 'Power out';
  if (!electrician) return 'Electrical unstaffed';
  if (!plan) return 'No route to Electrical';
  if (!plan.overlap) return 'Too late this shift';
  return 'Both assigned';
}

function CharmPlan({ s, crew, selected }: Team) {
  const rope = charmRope(s);
  return (
    <section class="charm-plan" aria-label="Charm and Electrical">
      <div class="event-strip">
        <span class="event-tag">Hot Tip · Tonight</span>
        <span>{rope ? 'Rope in place' : 'Needs a Rope Drop into Charm'} · {charmStatus(s)}</span>
      </div>
      <StaffCard s={s} crew={crew} selected={selected} shift="night" def={JOB.zalez} paired />
      <StaffCard s={s} crew={crew} selected={selected} shift="night" def={JOB.breakers} paired />
    </section>
  );
}

function BreakerEffects({ s }: { s: GameState }) {
  const plan = blackoutPlan(s);
  const offline = plan?.active ? s.objects.filter((o) => BUILD[o.type].power && !o.powered) : powerLoss(s);
  const names = [...new Set(offline.map((o) => BUILD[o.type].name))];
  names.sort((a, b) => Number(b === BUILD.scanner.name) - Number(a === BUILD.scanner.name));
  if (s.objects.some((o) => o.type === 'pc')) names.push('eBay');
  return (
    <>
      {plan && (
        <div class="jc-limit">
          {plan.active
            ? `Until ${formatClock(plan.until)}`
            : plan.overlap
            ? `~${formatClock(plan.cut)}–${formatClock(plan.until)}`
            : 'Too late this shift'}
        </div>
      )}
      {names.length > 0 && (
        <div class="jc-limit" title={names.join(', ')}>
          {plan?.active ? 'Offline' : 'Going offline'} · {names.slice(0, 2).join(', ')}
          {names.length > 2 && ` +${names.length - 2}`}
        </div>
      )}
    </>
  );
}

function CrewTray({ s, crew, selected, shift }: { s: GameState; crew: Crew[]; selected: Crew | null; shift: Shift }) {
  const working = crew.filter((c) => scheduledJob(s, c, shift) !== 'rest');
  const orders = working.filter((c) => scheduledJob(s, c, shift) !== routine(c, shift));
  const temporary = !!selected && orders.includes(selected);
  return (
    <div class="crew-tray">
      <div class="tray-head">
        <span class="tray-label">
          {!crew.length && 'All Bats away'}
          {selected && `${selected.name} · Heat ${heatReading(selected)}`}
          {selected && temporary && <span class="routine"> · Regular · {JOB[routine(selected, shift)].name}</span>}
          {crew.length > 1 && (
            <>
              {' '}
              <kbd>←</kbd>
              <kbd>→</kbd>
            </>
          )}
        </span>
        <button class="btn small" disabled={!selected || scheduledJob(s, selected, shift) === 'rest'}
          onClick={() => selected && cancelJobs(s, [selected], shift)}
          title={selected ? cancelLabel(selected, temporary, shift) : 'Select a Bat'}
        >
          {temporary ? 'Cancel order' : `Clear ${shift} job`}
        </button>
        {orders.length !== 1 && crew.length > 1 && (
          <button class="btn small ghost" disabled={!working.length}
            title={orders.length ? 'Back to regular jobs' : `Available Bats will rest every ${shift}.`}
            onClick={() => cancelJobs(s, orders.length ? orders : working, shift)}
          >
            {orders.length ? 'Cancel all orders' : `Clear all ${shift} jobs`}
          </button>
        )}
      </div>
      <div class="tray-chips">
        {s.crew.map((c) => {
          if (c.state === 'away') return <AwayBat key={c.id} s={s} c={c} compact />;
          const job = scheduledJob(s, c, shift);
          const status = shiftStatus(s, c, shift);
          return (
            <div
              key={c.id}
              class={`bat-chip ${selected === c ? 'on' : ''} ${job === 'rest' ? 'idle' : ''}`}
              draggable
              onDragStart={(e) => startDrag(e, c)}
              onDragEnd={() => ((draggedCrew = null), refresh())}
              onClick={() => ((app.jobsCrew = selected === c ? null : c.id), audio.play('click'), refresh())}
            >
              <Portrait look={c.look} sprite={crewSprite(c)} size={32} bg={c.layer === 0 ? '#3a1a2a' : '#1a2040'} />
              <div class="chip-body">
                <div class="chip-name">
                  <b title={`${c.name} · Heat ${heatReading(c)}`}>{c.name}</b>
                  <SecurityBadge s={s} c={c} />
                </div>
                <small class={status ? 'waiting' : ''} title={status ? `${JOB[job].name} · ${status}` : JOB[job].name}>
                  {status ?? JOB[job].name}
                </small>
                <SkillRow s={s} crew={c} compact />
                <BatMeters c={c} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StaffCard(
  { s, def, crew, selected, shift, paired, suggested }: Team & { def: JobDef; shift: Shift; paired?: boolean; suggested?: boolean },
) {
  const [over, setOver] = useState(false);
  const { staff, cap, reserved, off, unavailable: reason } = staffing(s, selected, shift, def.id);
  const otherRole = def.id === 'zalez' ? 'breakers' : 'zalez';
  const partner = paired && selected && scheduledJob(s, selected, shift) === otherRole;
  const unavailable = reason ?? (partner ? 'Pick another Bat' : null);
  const preview = paired && staff.length ? staff[0] : selected ?? staff[0] ?? crew[0];
  const e = preview ? jobEstimate(s, preview, def.id) : null;
  const blocked = preview && !def.only ? (shiftNow(s) === shift ? e?.blocked : jobBlocked(s, preview, def.id)) : null;
  const waiting = paired && blocked === LIVE_SENSORS && !!blackoutPlan(s)?.overlap;
  const assigned = !!selected && staff.includes(selected);
  const canAdd = !!selected && !assigned && !unavailable;
  const score = def.id === hotTipTarget(s) ? s.score : null;
  const event = eventLabel(s, def);
  const { desc, stat: statKey } = score ?? def;
  const title = def.id === 'score' && score ? score.name : def.name;
  const schedule = blocked || off;
  const prompt = paired && staff.length
    ? null
    : unavailable ?? (selected ? (schedule ? 'Schedule' : 'Assign') : paired && crew.length ? 'Pick a Bat' : null);
  const art = (score && jobArt(score.id)) || jobArt(def.id);
  const risk = shift === 'night' ? nightRisk(s, def.id) : null;
  return (
    <div
      data-job={def.id}
      data-guide={suggested && canAdd && !schedule}
      class={`staff-card ${risk ? `risk-${risk}` : ''} ${event || paired ? 'event-job' : ''} ${art ? 'has-art' : ''} ${
        over && draggedCrew !== null && canAdd ? 'over' : ''
      } ${canAdd ? 'can-add' : unavailable && !assigned ? 'closed' : ''} ${assigned ? 'has-pick' : ''}`}
      onDragOver={(ev) => {
        if (!canAdd || selected?.id !== draggedCrew) return;
        ev.preventDefault();
        if (!over) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(ev) => {
        ev.preventDefault();
        setOver(false);
        if (canAdd && selected.id === draggedCrew) setJob(s, selected, shift, def.id);
        draggedCrew = null;
      }}
      onClick={() => canAdd && setJob(s, selected, shift, def.id)}
      title={desc}
    >
      {event && !paired && (
        <div class="event-strip">
          <span class="event-tag">{event}</span>
          {score ? def.id === 'fountain' ? score.name : jobLimitLabel(score.usesLeft, 'hauls', shift) : 'Until closing'}
        </div>
      )}
      <div class="jc-top">
        {art && (
          <div class="jc-art" aria-hidden="true">
            <img src={art} alt="" draggable={false} />
          </div>
        )}
        <div class="jc-head">
          <b>{title}{def.shift === 'both' && <ShiftIcon shift={def.shift} />}</b>
          {risk && <i class={`risk ${risk}`}>{watchedSpot(s, def.id) ? `↑ ${RISK_TEXT[risk]}` : RISK_TEXT[risk]}</i>}
        </div>
        {e && <div class="jc-yield">{e.yields}</div>}
        {e?.darkYield && <div class="jc-limit good">In darkness · {e.darkYield}</div>}
        {shift === 'day' && preview && (
          <div class="jc-limit">
            {dayHeatLabel(preview, def.id, s.time)}
          </div>
        )}
        <div class="jc-meta">
          <span class="jc-skill">
            <SkillIcon stat={statKey} /> Uses {statKey}
          </span>
          {!paired && Number.isFinite(cap) && (
            <span>
              {staff.length + reserved.length}/{cap}
            </span>
          )}
        </div>
        {def.id === 'pallets' && activeReturnsPageId(s) != null && (
          <div class="dock-delivery">
            <Icon name="parts" size={18} />
            Extra {ZELLERS_RETURN_PARTS} parts tonight
          </div>
        )}
        {e?.limit && <div class="jc-limit">{e.limit}</div>}
        {def.id === 'breakers' && <BreakerEffects s={s} />}
        {def.id === 'zalez' && <div class="jc-blocked">Police sweep after a break-in</div>}
        {waiting
          ? <div class="jc-limit">{staff.length ? 'Waiting for the cut' : 'Cut scheduled'}</div>
          : blocked && <div class="jc-blocked">{blocked}</div>}
      </div>
      <div class="job-slots">
        {staff.map((c) => (
          <button
            class={`slot-chip ${selected?.id === c.id ? 'on' : ''}`}
            draggable
            onDragStart={(ev) => (ev.stopPropagation(), startDrag(ev, c))}
            onDragEnd={() => ((draggedCrew = null), refresh())}
            onClick={(ev) => (ev.stopPropagation(), cancelJobs(s, [c], shift))}
            title={cancelLabel(c, def.id !== routine(c, shift), shift)}
          >
            <Portrait look={c.look} sprite={crewSprite(c)} size={22} />
            <span>{c.name}</span>
          </button>
        ))}
        {reserved.map((c) => (
          <span class="slot-empty closed" title={c.state === 'away' ? awayStatus(s, c).title : undefined}>
            {c.name} · {c.state === 'away' ? 'Away' : 'Reserved'}
          </span>
        ))}
        {!assigned && prompt && <span class={`slot-empty ${unavailable ? 'closed' : schedule ? 'schedule' : ''}`}>{prompt}</span>}
      </div>
    </div>
  );
}
