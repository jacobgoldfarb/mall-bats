import { jobArt } from './art';
import { moodStatBonus } from '../game/needs';
import { useState } from 'preact/hooks';
import { app, refresh } from '../app';
import { audio } from '../audio/audio';
import { MAX_PER_SPOT, coverState, jobBlocked, onlyToday, shiftNow, shiftKey } from '../game/crew';
import { BUILD, RAID_BONUS, fastRaid, JOB, JOBS, isTipJob, type JobDef, type JobId } from '../game/defs';
import { LAYOUT, idx } from '../game/layout';
import { powerLoss } from '../game/world';
import { formatClock } from '../game/time';
import { blackoutPlan, jobEstimate, shiftHours, shiftStatus } from '../game/jobs';
import { levelOf } from '../game/ops';
import type { Crew, GameState } from '../game/state';
import { crewSprite } from '../render/renderer';
import { SkillIcon } from './icons';
import { Bar, Dots, LockedLevel, Portrait } from './widgets';
import { orderDay, routine, scheduledJob, setAssignment, upcomingShift, type Shift } from '../game/orders';

const RISK_TEXT: Record<JobDef['risk'], string> = { none: 'Safe', low: 'Low risk', medium: 'Medium risk', high: 'High risk' };
const STAT_COLOR = { stealth: '#b28dff', charm: '#ff6db3', handy: '#ffc93e' };
const STATS = ['stealth', 'charm', 'handy'] as const;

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
  const size = portrait.clientWidth * app.uiScale;
  dragGhost.width = portrait.width;
  dragGhost.height = portrait.height;
  dragGhost.style.width = dragGhost.style.height = `${size}px`;
  dragGhost.getContext('2d')!.drawImage(portrait, 0, 0);
  e.dataTransfer!.setDragImage(dragGhost, size / 2, size / 2);
}

function setJob(s: GameState, c: Crew, shift: Shift, job: JobId) {
  setAssignment(s, c, shift, job);
  audio.play('click');
  refresh();
}

export function openJobs(crewId: number | null, shift?: Shift) {
  draggedCrew = null;
  app.jobsCrew = crewId;
  app.jobsShift = shift ?? app.jobsShift ?? upcomingShift(app.state!);
  app.menu = 'jobs';
  refresh();
}

function shiftJobs(s: GameState, shift: Shift): JobDef[] {
  return JOBS.filter((j) => j.id !== 'rest' && (j.shift === shift || j.shift === 'both')
    && (!(j.only || isTipJob(j.id)) || orderDay(s, j.id) !== null));
}

function eventLabel(def: JobDef) {
  if (isTipJob(def.id)) return 'Hot tip';
  if (def.id === 'doorbuster') return 'Black Friday';
  return null;
}

export function JobsMenu({ s }: { s: GameState }) {
  const crew = s.crew.filter((c) => c.state !== 'away');
  const selected = crew.find((x) => x.id === app.jobsCrew) ?? null;
  const dragging = crew.find(c => c.id === draggedCrew);
  const shift = app.jobsShift!;
  const level = levelOf(s);
  const jobs = shiftJobs(s, shift);
  const unlocked = (j: JobDef) => level >= j.level || isTipJob(j.id);
  const priority = (j: JobDef) => eventLabel(j) ? 2 : j.id === 'breakers' && s.score?.id === 'zalez' ? 1 : 0;
  const open = jobs.filter(unlocked).sort((a, b) => priority(b) - priority(a));
  const locked = jobs.filter((j) => !unlocked(j));
  const nextLevel = Math.min(...locked.map(j => j.level));
  const otherEvent = shiftJobs(s, shift === 'day' ? 'night' : 'day').find((j) => unlocked(j) && eventLabel(j));
  const close = () => ((app.menu = 'none'), (draggedCrew = null), refresh());
  return (
    <div class="modal-wrap" onClick={close}>
      <div class={`modal panel jobs-menu shift-${shift}`} onClick={(e) => e.stopPropagation()}>
        <div class="jobs-title">
          <h2>Job Board</h2>
          <div class="shift-tabs" title="Switch shift (Tab)">
            {(['day', 'night'] as const).map((sh) => (
              <button aria-pressed={shift === sh} class={`shift-tab ${sh} ${shift === sh ? 'on' : ''}`} onClick={() => ((app.jobsShift = sh), audio.play('click'), refresh())}>
                <b>
                  {sh === 'day' ? 'Day shift' : 'Night shift'}
                  {shift !== sh && <kbd>Tab</kbd>}
                  {shift !== sh && otherEvent && <span class="event-tag">{eventLabel(otherEvent)}</span>}
                </b>
                <small>{shiftHours(s, sh)}</small>
              </button>
            ))}
          </div>
          {shift === 'day' && s.flags.crackdownUntil > s.time &&
            <span class="event-tag">Double Heat · {Math.ceil((s.flags.crackdownUntil - s.time) / 60)}h left</span>}
          <button class="btn small ghost" onClick={close}>
            Done<kbd>J</kbd>
          </button>
        </div>
        <CrewTray s={s} crew={crew} selected={selected} shift={shift} />
        {shift === 'night' && level >= JOB.breakers.level && <NightPlan s={s} crew={crew} />}
        <div class="staff-grid"  key={shift}>
          {open.map((def) => (
            <StaffCard key={def.id} s={s} def={def} crew={crew} selected={dragging ?? selected} shift={shift} />
          ))}
          {locked.filter(j => j.level === nextLevel).map(j =>
            <div key={j.id} class="staff-card next-job" title={j.desc}>
              <b>{j.name}</b><LockedLevel level={j.level} />
            </div>)}
        </div>
        {locked.some(j => j.level > nextLevel) && (
          <div class="locked-row">
            {locked.filter(j => j.level > nextLevel).map((def) => (
              <span title={def.desc}>
                {def.name} <i>· LV {def.level}</i>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function NightPlan({ s, crew }: { s: GameState; crew: Crew[] }) {
  const plan = blackoutPlan(s);
  const raids = crew.filter(c => fastRaid(scheduledJob(s, c, 'night')));
  const offline = plan?.active ? s.objects.filter(o => BUILD[o.type].power && !o.powered) : powerLoss(s);
  const names = [...new Set(offline.map(o => BUILD[o.type].name))];
  const charm = s.score?.id === 'zalez';
  const rope = charm && s.objects.some(o => o.type === 'rope' && LAYOUT.roomAt[idx(o.x, o.y)] === LAYOUT.roomIndex.zalez);
  return <div class="night-plan">
    <div><b>{plan?.active ? 'Blackout until ' + formatClock(plan.until) : plan ?
      plan.worker?.name + ' in Electrical · ~' + formatClock(plan.cut) + '–' + formatClock(plan.until) + ' est.' : 'Trip the Breakers'}</b>
      <span>{plan && !plan.overlap ? 'Too late this shift' : 'Cameras & sensors off · +' + RAID_BONUS * 100 + '% raid speed'}
        {plan && raids.length ? ' · ' + raids.map(c => c.name).join(', ') : ''}</span></div>
    <small title={names.join(', ')}>{names.length ? 'Offline · ' + names.slice(0,3).join(', ') + (names.length > 3 ? ' and ' + (names.length - 3) + ' more' : '') + ' · ' : ''}eBay pauses. Batteries keep nearby gear running.</small>
    {charm && <div><b>Charm · tonight only</b><span>{rope ? '✓ Rope ready' : 'Needs a Rope Drop'} · {plan?.active ? 'Sensors off' : plan ? 'Stage at the rope until the cut' : 'Needs a Bat in Electrical'} · Police sweep after a break-in</span></div>}
  </div>;
}

function CrewTray({ s, crew, selected, shift }: { s: GameState; crew: Crew[]; selected: Crew | null; shift: Shift }) {
  const resting = crew.filter((c) => scheduledJob(s, c, shift) === 'rest').length;
  return (
    <div class="crew-tray">
      <div class="tray-head">
        <span class="tray-label">
          THE BATS
          {crew.length > 1 && (
            <>
              {' '}
              <kbd>←</kbd>
              <kbd>→</kbd>
            </>
          )}
        </span>
        <button class="btn small" disabled={!selected || scheduledJob(s, selected, shift) === 'rest'} onClick={() => selected && setJob(s, selected, shift, 'rest')} title={selected ? `Take ${selected.name} off this shift` : 'Select a Bat'}>
          Rest{selected ? ` ${selected.name}` : ''}
        </button>
        <button class="btn small" disabled={resting === crew.length} onClick={() => crew.forEach((c) => setJob(s, c, shift, 'rest'))}>
          Rest All
        </button>
      </div>
      <div class="tray-chips">
        {crew.map((c) => {
          const job = scheduledJob(s, c, shift);
          const status = shiftStatus(s, c, shift);
          const cover = coverState(c);
          return (
            <div
              class={`bat-chip ${selected === c ? 'on' : ''} ${job === 'rest' ? 'idle' : ''}`}
              draggable
              onDragStart={(e) => startDrag(e, c)}
              onDragEnd={() => ((draggedCrew = null), refresh())}
              onClick={() => ((app.jobsCrew = selected === c ? null : c.id), audio.play('click'), refresh())}
            >
              <Portrait look={c.look} sprite={crewSprite(c)} size={32} bg={c.layer === 0 ? '#3a1a2a' : '#1a2040'} />
              <div class="chip-body">
                <div class="chip-name">
                  <b title={`Heat ${Math.floor(c.heat)}/100 · Wanted at 60 · risk of arrest at 100`}>{c.name}</b>
                  {cover !== 'clean' && <i class={`cover-badge ${cover}`}>{cover === 'wanted' ? 'WANTED' : 'NOTICED'}</i>}
                </div>
                <small class={status ? 'waiting' : ''} title={status ? `${JOB[job].name} · ${status}` : JOB[job].name}>{status ?? JOB[job].name}</small>
                <div class="chip-stats">
                  {STATS.map((st) => (
                    <span title={st}>
                      <SkillIcon stat={st} />
                      <Dots n={c[st]} color={STAT_COLOR[st]} bonus={moodStatBonus(s, c, st)} />
                    </span>
                  ))}
                </div>
                <Bar value={c.energy} color={c.energy < 25 ? '#ec5b3c' : '#5ccfc2'} title={`Energy ${Math.round(c.energy)}`} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function maxStaffFor(s: GameState, def: JobDef): number {
  if (isTipJob(def.id)) return s.score?.usesLeft ?? 0;
  if (def.id === 'breakers') return 1;
  if (def.spot) return MAX_PER_SPOT;
  if (def.home) return Math.max(1, s.objects.filter((o) => def.home!.includes(o.type) && o.powered).length);
  return Infinity;
}

function StaffCard({ s, def, crew, selected, shift }: { s: GameState; def: JobDef; crew: Crew[]; selected: Crew | null; shift: Shift }) {
  const [over, setOver] = useState(false);
  const staff = crew.filter((c) => scheduledJob(s, c, shift) === def.id);
  const cap = maxStaffFor(s, def);
  const once = orderDay(s, def.id) !== null;
  const reserved = once ? 0 : crew.filter(c => routine(c, shift) === def.id && !staff.includes(c) && c !== selected).length;
  const atCap = staff.length + reserved >= cap;
  const preview = selected ?? staff[0] ?? crew[0];
  const e = preview ? jobEstimate(s, preview, def.id) : null;
  const blocked = preview && !def.only ? (shiftNow(s) === shift ? e?.blocked : jobBlocked(s, preview, def.id)) : null;
  const assigned = !!selected && staff.includes(selected);
  const off = selected && shiftNow(s) === shift && selected.calledOff === shiftKey(s);
  const unavailable = off && once && onlyToday(s, def.id) ? `${selected.name} is off this shift`
    : atCap ? 'Full' : null;
  const canAdd = !!selected && !assigned && !unavailable;
  const score = isTipJob(def.id) ? s.score : null;
  const event = eventLabel(def);
  const { name: title, desc, stat: statKey } = score ?? def;
  const schedule = blocked || off;
  const prompt = unavailable ?? (!selected ? 'Drop a Bat here' : schedule ? `Schedule ${selected.name}` : `Assign ${selected.name}`);
  const art = (score && jobArt(score.id)) || jobArt(def.id);
  return (
    <div
      class={`staff-card risk-${def.risk} ${event ? 'event-job' : ''} ${art ? 'has-art' : ''} ${over && draggedCrew !== null && canAdd ? 'over' : ''} ${canAdd ? 'can-add' : unavailable && !assigned ? 'closed' : ''} ${assigned ? 'has-pick' : ''}`}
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
      {event && (
        <div class="event-strip">
          <span class="event-tag">{event}</span>
          {score ? `${score.usesLeft} left tonight` : onlyToday(s, def.id) ? 'Until closing' : 'Coming up'}
        </div>
      )}
      <div class="jc-top">
        {art && (
          <div class="jc-art" aria-hidden="true">
            <img src={art} alt="" draggable={false} />
          </div>
        )}
        <div class="jc-head">
          <b>{title}</b>
          <i class={`risk ${def.risk}`}>{RISK_TEXT[def.risk]}</i>
        </div>
        {e && <div class="jc-yield">{e.yields}</div>}
        {e?.darkYield && <div class="jc-limit good">In darkness · {e.darkYield}</div>}
        {fastRaid(def.id) && !e?.darkYield && levelOf(s) >= JOB.breakers.level &&
          <div class="jc-limit good">{s.flags.blackoutUntil > s.time ? 'Blackout bonus active' : 'Faster in a blackout'}</div>}
        {shift === 'day' && preview && <div class="jc-limit">
          {def.id === 'returns' ? '↑↑ Heat per return' : def.sketch > 0 ? '↑ Draws attention' :
            def.home || def.sketch < 0 || def.id === 'boundaries' ? '↓ Cools Heat' : 'Regular Heat'}
          {selected && ` · ${selected.name} ${Math.floor(selected.heat)}/100`}
        </div>}
        <div class="jc-meta">
          <span>
            <SkillIcon stat={statKey} /> {statKey}
            {preview && (
              <Dots n={preview[statKey]} color={STAT_COLOR[statKey]} bonus={moodStatBonus(s, preview, statKey)} />
            )}
          </span>
          {Number.isFinite(cap) && (
            <span>
              {staff.length + reserved}/{cap}
            </span>
          )}
        </div>
        {e?.limit && <div class="jc-limit">{e.limit}</div>}
        {blocked && <div class="jc-blocked">{blocked}</div>}
      </div>
      <div class="job-slots">
        {staff.map((c) => (
          <button
            class={`slot-chip ${selected?.id === c.id ? 'on' : ''}`}
            draggable
            onDragStart={(ev) => (ev.stopPropagation(), startDrag(ev, c))}
            onDragEnd={() => ((draggedCrew = null), refresh())}
            onClick={(ev) => (ev.stopPropagation(), setJob(s, c, shift, once ? routine(c, shift) : 'rest'))}
            title={`Remove ${c.name} from this job`}
          >
            <Portrait look={c.look} sprite={crewSprite(c)} size={22} />
            <span>{c.name}</span>
          </button>
        ))}
        {!assigned && (!staff.length || selected || atCap) && (
          <span class={`slot-empty ${unavailable ? 'closed' : schedule ? 'schedule' : ''}`}>{prompt}</span>
        )}
      </div>
    </div>
  );
}
