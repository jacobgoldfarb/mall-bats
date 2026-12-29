import { jobArt } from '../art';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { execute } from '../../game/commands';
import { Icon } from '../icons';
import { app, refresh, rosterId, toast, toggleFollow } from '../../app';
import { audio } from '../../audio/audio';
import { BANDIT_SKILLS, visibleBandit } from '../../game/bandit';
import { crewThought, assignedJob, bedCapacity, coverState, outInTheMall, shiftKey, shiftNow } from '../../game/crew';
import { shiftStatus } from '../../game/jobs';
import { scheduledJob } from '../../game/orders';
import { BUILD, MAX_BATS, buildName, inBuildCatalogue, COSTUMES, JOB, TRAITS } from '../../game/defs';
import { garyCanCover } from '../../game/inspect';
import { levelOf } from '../../game/ops';
import type { Crew, GameState, Pet } from '../../game/state';
import { AwayBat, BatMeters, SecurityBadge } from '../BatStatus';
import { crewSprite } from '../../render/renderer';
import type { GuideTarget } from '../opening';
import { openJobs } from '../jobs';
import { Bar, Portrait, SkillRow } from '../widgets';
import { detectionReading, energyReading, heatReading } from '../format';

export function allHome(s: GameState) {
  const error = execute(s, { type: 'callAllHome' });
  if (!error) audio.play('climb');
  else toast(error, 'info');
  refresh();
}

export function CrewPanel({ s, target }: { s: GameState; target: GuideTarget }) {
  const [recall, setRecall] = useState(false);
  const pet = visibleBandit(s);
  const beds = bedCapacity(s);
  const shortBeds = s.crew.length > beds;
  const out = s.crew.filter(outInTheMall).length;
  return (
    <div class="crewpanel panel">
      <div class="panel-head">
        <span>Bats · {s.crew.length <= MAX_BATS ? `${s.crew.length}/${MAX_BATS}` : s.crew.length}</span>
        {!app.mobile && (
          <button class="btn small" data-guide={target === 'jobs'} onClick={() => openJobs(app.view.selectedCrew ?? app.crewExpanded)}>
            Job Board<kbd>J</kbd>
          </button>
        )}
        <button class={`btn small ${out ? 'danger' : 'ghost'}`} disabled={!out} onClick={() => app.mobile ? setRecall(!recall) : allHome(s)}
          title="Everyone in the mall drops what they're doing and comes home. They're off for the rest of the shift."
        >
          {recall ? 'Cancel' : 'All home'}
          <kbd>G</kbd>
        </button>
        <small class={shortBeds ? 'warn' : ''}>
          {beds} {beds === 1 ? 'BED' : 'BEDS'}
        </small>
        {app.mobile && (
          <button class="btn ghost" onClick={() => {
            app.sheet = undefined;
            refresh();
          }}>
            Done
          </button>
        )}
      </div>
      {recall && out > 0 && (
        <button class="btn danger" onClick={() => {
          allHome(s);
          setRecall(false);
        }}>
          Off this shift · {s.crew.filter(outInTheMall).map((c) => c.name).join(', ')}
        </button>
      )}
      <div class="crew-list">
        {s.crew.map((c) => c.state === 'away' ? <AwayBat key={c.id} s={s} c={c} /> : <CrewCard key={c.id} s={s} bat={c} />)}
        {pet && <CrewCard key="bandit" s={s} bat={pet} />}
      </div>
      {levelOf(s) >= JOB.gary.level && !s.gary.recruited && <GaryRow s={s} />}
    </div>
  );
}

function GaryRow({ s }: { s: GameState }) {
  const insiderText = `Gary is your man on the inside.${garyCanCover(s) ? ' He can lose one inspection this week.' : ''}`;
  return (
    <div class="gary-row" title={s.gary.insider ? undefined : 'Gary, night security.'}>
      <Icon name="art.gary" size={16} />
      <span>{s.gary.insider ? insiderText : `Gary's goodwill · ${Math.round(s.gary.affinity)}/100`}</span>
      {!s.gary.insider && <Bar value={s.gary.affinity} color="linear-gradient(90deg,#ffb000,#ff4fa3)" />}
    </div>
  );
}

function JobSummary({ s, c }: { s: GameState; c: Crew }) {
  const live = shiftNow(s);
  return (
    <div class="crew-jobs" onClick={(e) => e.stopPropagation()}>
      {(['day', 'night'] as const).map((shift) => {
        const job = live === shift ? assignedJob(s, c) : scheduledJob(s, c, shift);
        const status = shiftStatus(s, c, shift);
        return (
          <button class={`job-summary ${shift} ${live === shift ? 'live' : ''}`}
            onClick={() => openJobs(c.id, shift, app.mobile && job !== 'rest' ? job : undefined)}
            title={status ? JOB[job].name : 'Open the Job Board'}
          >
            {app.mobile && jobArt(job) && <img class="job-scene" alt="" src={jobArt(job)} />}
            <span>{shift === 'day' ? 'DAY' : 'NIGHT'}</span>
            <b>
              <i class={status ? 'waiting' : live === shift && job !== 'rest' ? 'now' : ''}>
                {status ?? JOB[job].name}
              </i>
            </b>
          </button>
        );
      })}
    </div>
  );
}

function CostumeChip({ s, costume }: { s: GameState; costume: NonNullable<Crew['costume']> }) {
  const def = COSTUMES[costume.id];
  const days = Math.max(1, Math.ceil((costume.until - s.time) / 1440));
  return (
    <i class="trait good" title={def.desc}>
      {def.name} · {days}d
    </i>
  );
}

function CrewCard({ s, bat }: { s: GameState; bat: Crew | Pet }) {
  const card = useRef<HTMLDivElement>(null);
  const id = rosterId(bat);
  const selected = app.view.selectedCrew === id;
  const expanded = app.crewExpanded === id;
  const c = 'id' in bat ? bat : null;
  useLayoutEffect(() => {
    if (expanded) card.current?.scrollIntoView({ block: 'nearest' });
  }, [expanded, app.hudSize]);
  const thought = crewThought(s, bat);
  const where = bat.layer === 0 ? 'In the mall' : 'In the ceiling';
  return (
    <div ref={card} class={`crew ${selected ? 'sel' : ''} ${c?.state === 'fleeing' ? 'fleeing' : ''}`}
      onClick={() => {
        if (!selected) app.follow = null;
        app.view.selectedCrew = id;
        app.crewExpanded = expanded ? null : id;
        refresh();
      }}
    >
      <div class="crew-top">
        <Portrait look={c?.look} sprite={c ? crewSprite(c) : 'char.npc.bandit'} size={40} bg={bat.layer === 0 ? '#3a1a2a' : '#1a2040'} />
        <div class="crew-id">
          <div class="crew-name"
            title={c
              ? `${c.name} · ${c.title} · Heat ${heatReading(c)}\n“${c.bio}”`
              : 'Bandit · Ferret\nBrings home a snack every morning.'}
          >
            <b>{bat.name}</b> {c ? <CrewBadges s={s} c={c} /> : <small>Ferret</small>}
          </div>
          <div class="crew-thought" title={`${where} · ${thought}`}>
            <span class={bat.layer === 0 ? 'in-mall' : ''}>{where}</span> · {thought}
          </div>
          {c && <BatMeters c={c} />}
        </div>
        {c && c.detect > 0.05 && c.layer === 0
          ? (
            <div class="detect" title={detectionReading(s, c)}
              style={{ '--d': `${Math.min(1, c.detect) * 360}deg` } as Record<string, string>}
            />
          )
          : <span class="crew-toggle" aria-hidden="true">{expanded ? '▴' : '▾'}</span>}
      </div>
      {c
        && (expanded || s.flags.auctionKnown || s.objective >= 2 || c.dayJob !== 'rest' || c.nightJob !== 'rest' || c.dayOrder
          || c.nightOrder)
        && <JobSummary s={s} c={c} />}
      {expanded && (
        <div class="crew-detail" onClick={(e) => e.stopPropagation()}>
          {c ? <CrewDetails s={s} c={c} /> : <SkillRow stats={BANDIT_SKILLS} />}
          <div class="row">
            <button class="btn small" onClick={() => toggleFollow(bat)}>
              {app.follow?.target === id ? 'Stop following' : 'Follow'}
              {(app.view.selectedCrew ?? app.crewExpanded) === id && <kbd>F</kbd>}
            </button>
            {c && shiftNow(s) && c.calledOff !== shiftKey(s) && (c.layer === 0 || assignedJob(s, c) !== 'rest') && (
              <button class="btn small danger" onClick={() => (execute(s, { type: 'callHome', crewId: c.id }), refresh())}
                title="Sits out this shift. Keeps the regular job."
              >
                {c.layer === 0 ? 'Call home' : 'Off this shift'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function CrewBadges({ s, c }: { s: GameState; c: Crew }) {
  const free = shiftNow(s) && assignedJob(s, c) === 'rest' && c.calledOff !== shiftKey(s) && (c.state === 'idle' || c.state === 'leisure');
  const badge = c.state === 'fleeing'
    ? <i class="crew-state chased">Chase</i>
    : c.energy < 25
    ? <i class="crew-state">Tired</i>
    : free
    ? <i class="crew-state free">Chilling</i>
    : null;
  return (
    <>
      {badge ?? <small>{c.title}</small>}
      <SecurityBadge s={s} c={c} />
    </>
  );
}

function CrewDetails({ s, c }: { s: GameState; c: Crew }) {
  const level = levelOf(s);
  return (
    <>
      <div class="crew-readings">
        <span>{energyReading(c)}</span>
        <span class={coverState(c) === 'wanted' ? 'warn' : ''}>Heat {heatReading(c)}</span>
      </div>
      <SkillRow s={s} crew={c} />
      {(c.traits.length > 0 || c.costume) && (
        <div class="traits">
          {c.costume && <CostumeChip s={s} costume={c.costume} />}
          {c.traits.map((t) => (
            <i class={`trait ${TRAITS[t].good ? 'good' : 'bad'}`} title={TRAITS[t].desc}>
              {TRAITS[t].name}
            </i>
          ))}
        </div>
      )}
      {s.crew.length < 5 && <div class="bio">"{c.bio}"</div>}
      {c.wish && (c.wishDone || (inBuildCatalogue(s, BUILD[c.wish]) && level >= BUILD[c.wish].level - 1)) && (
        <div class={`wish-line ${c.wishDone ? 'good' : 'muted'}`}>
          {c.wishDone ? `Got a ${BUILD[c.wish].name}` : `Wants a ${buildName(BUILD[c.wish], level)}.`}
        </div>
      )}
    </>
  );
}
