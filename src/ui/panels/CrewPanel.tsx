import { execute } from '../../game/commands';
import { Icon, SkillIcon } from '../icons';
import { app, refresh, toast } from '../../app';
import { audio } from '../../audio/audio';
import { assignedJob, coverState, outInTheMall, shiftKey, shiftNow } from '../../game/crew';
import { shiftStatus } from '../../game/jobs';
import { scheduledJob } from '../../game/orders';
import { BUILD, COSTUMES, JOB, TRAITS } from '../../game/defs';
import { garyCanCover } from '../../game/inspect';
import { moodStatBonus, roommateEffect } from '../../game/needs';
import { levelOf } from '../../game/ops';
import type { Crew, GameState } from '../../game/state';
import { dayOf, formatClock, formatDate } from '../../game/time';
import { getDerived } from '../../game/world';
import { crewSprite } from '../../render/renderer';
import { openJobs } from '../jobs';
import { Bar, Dots, Portrait } from '../widgets';
import { money } from '../format';

export function allHome(s: GameState) {
  const error = execute(s, { type: 'callAllHome' });
  if (!error) audio.play('climb');
  else toast(error, 'info');
  refresh();
}

export function CrewPanel({ s }: { s: GameState }) {
  const beds = getDerived(s).beds.reduce((a, b) => a + b.slots, 0);
  const shortBeds = s.crew.length > beds;
  const out = s.crew.filter(outInTheMall).length;
  return (
    <div class="crewpanel panel">
      <div class="panel-head">
        <span>The Bats · {s.crew.length}</span>
        <button class="btn small" onClick={() => openJobs(app.view.selectedCrew ?? app.crewExpanded)}>
          Job Board<kbd>J</kbd>
        </button>
        <button class={`btn small ${out ? 'danger' : 'ghost'}`} disabled={!out} onClick={() => allHome(s)}
          title="Everyone in the mall drops what they're doing and comes home. They're off for the rest of the shift."
        >
          All home<kbd>G</kbd>
        </button>
        <small class={shortBeds ? 'warn' : ''}>
          {beds} {beds === 1 ? 'BED' : 'BEDS'}
        </small>
      </div>
      <div class="crew-list">
        {s.crew.map((c) => <CrewCard s={s} c={c} expanded={app.crewExpanded === c.id} />)}
      </div>
      {s.ladder.map((v) => (
        <button class="ladder-row" onClick={() => (execute(s, { type: 'visit', visitorId: v.id }), refresh())}>
          <Portrait look={v.candidate.look} sprite={crewSprite(v.candidate)} size={22} />
          <span>
            {v.candidate.name} is waiting at the ladder · until {formatClock(v.until)} on {formatDate(dayOf(v.until))}
          </span>
        </button>
      ))}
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
          <button class={`job-summary ${shift} ${live === shift ? 'live' : ''}`} onClick={() => openJobs(c.id, shift)}
            title="Open the Job Board"
          >
            <span>{shift === 'day' ? 'DAY' : 'NIGHT'}</span>
            <b>
              <i title={status ? JOB[job].name : undefined} class={status ? 'waiting' : live === shift && job !== 'rest' ? 'now' : ''}>
                {status ?? JOB[job].name}
              </i>
            </b>
          </button>
        );
      })}
    </div>
  );
}

function coverTitle(c: Crew): string {
  const cover = coverState(c);
  if (cover === 'clean') return 'Rest upstairs or work the kiosk to lower Heat.';
  return cover === 'wanted'
    ? `Security has ${c.name}'s photo behind the desk. Lay low or wear a kiosk name tag before Officer Dana makes an arrest.`
    : `Officer Dana is starting to recognize ${c.name}'s face. A day upstairs or at the kiosk cools it off.`;
}

function awayText(s: GameState, c: Crew): string {
  if (c.awayUntil === Infinity) return 'In custody';
  if (c.awayUntil - s.time < 1440) return `Released, back around ${formatClock(c.awayUntil)}`;
  return `In county until ${formatDate(dayOf(c.awayUntil))}`;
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

function CrewCard({ s, c, expanded }: { s: GameState; c: Crew; expanded: boolean }) {
  const away = c.state === 'away';
  const where = away ? awayText(s, c) : c.layer === 0 ? 'In the mall' : 'In the ceiling';
  const selected = app.view.selectedCrew === c.id;
  const cover = coverState(c);
  return (
    <div
      class={`crew ${selected ? 'sel' : ''} ${away ? 'away' : ''} ${c.state === 'fleeing' ? 'fleeing' : ''}`}
      onClick={() => {
        if (away) return;
        app.follow = null;
        app.view.selectedCrew = c.id;
        app.crewExpanded = expanded ? null : c.id;
        refresh();
      }}
    >
      <div class="crew-top">
        <Portrait look={c.look} sprite={crewSprite(c)} size={40} bg={c.layer === 0 ? '#3a1a2a' : '#1a2040'} />
        <div class="crew-id">
          <div class="crew-name">
            {c.name} <small>{c.title}</small>
            {cover !== 'clean' && !away && (
              <i class={`cover-badge ${cover}`} title={coverTitle(c)}>
                {cover === 'wanted' ? 'WANTED' : 'NOTICED'}
              </i>
            )}
          </div>
          <div class="crew-thought">
            <span class={c.layer === 0 ? 'in-mall' : ''}>{where}</span> · {c.thought}
          </div>
          <div class="crew-bars">
            <Bar value={c.energy} color={c.energy < 25 ? '#ec5b3c' : '#5ccfc2'} label="ENERGY" title="Rest restores energy." />
          </div>
        </div>
        {!away && <span class="crew-toggle" aria-hidden="true">{expanded ? '▴' : '▾'}</span>}
        {c.detect > 0.05 && c.layer === 0 && (
          <div class="detect" style={{ '--d': `${Math.min(1, c.detect) * 360}deg` } as Record<string, string>} />
        )}
      </div>
      {!away && <JobSummary s={s} c={c} />}
      {expanded && !away && (
        <div class="crew-detail" onClick={(e) => e.stopPropagation()}>
          {c.heat >= 5 && (
            <div class="cover-bar">
              <small>{Math.floor(c.heat)}/100 · {c.heat >= 60 ? 'Arrest risk at 100' : 'Wanted at 60'}</small>
              <Bar value={c.heat} color={cover === 'wanted' ? '#ff2d55' : '#ffb000'} label="HEAT" title={coverTitle(c)} />
            </div>
          )}
          <div class="statline">
            <span>
              <SkillIcon stat="stealth" /> <Dots n={c.stealth} color="#b28dff" bonus={moodStatBonus(s, c, 'stealth')} />
            </span>
            <span>
              <SkillIcon stat="charm" /> <Dots n={c.charm} color="#ff6db3" bonus={moodStatBonus(s, c, 'charm')} />
            </span>
            <span>
              <SkillIcon stat="handy" /> <Dots n={c.handy} color="#ffc93e" bonus={moodStatBonus(s, c, 'handy')} />
            </span>
          </div>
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
          <div class="bio">"{c.bio}"</div>
          {s.crew.map((other) => {
            const link = other !== c && c.state !== 'away' && other.state !== 'away' && roommateEffect(c, other);
            return link && (
              <div class={link.mood > 0 ? 'good' : 'warn'} title="Crew mood">
                {other.name} · {link.text} ({link.mood > 0 ? '+' : ''}
                {link.mood})
              </div>
            );
          })}
          {c.wish && (c.wishDone || levelOf(s) >= BUILD[c.wish].level - 1) && (
            <div class={`wish-line ${c.wishDone ? 'good' : 'muted'}`}>
              {c.wishDone ? `Got a ${BUILD[c.wish].name} · faster work` : `Wants a ${BUILD[c.wish].name}.`}
            </div>
          )}
          <div class="row">
            <button class="btn small"
              onClick={() => ((app.follow = null), (app.view.layer = c.layer), app.renderer?.centerOn(c.x, c.y), refresh())}
            >
              Find<kbd>F</kbd>
            </button>
            <button class="btn small" onClick={() => openJobs(c.id)}>
              Jobs<kbd>J</kbd>
            </button>
            {shiftNow(s) && c.calledOff !== shiftKey(s) && (c.layer === 0 || assignedJob(s, c) !== 'rest') && (
              <button class="btn small danger" onClick={() => (execute(s, { type: 'callHome', crewId: c.id }), refresh())}
                title="Comes home and sits out the rest of this shift."
              >
                {c.layer === 0 ? 'Call home' : 'Off this shift'}
              </button>
            )}
            <span class="muted">Earned {money(c.earned)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
