import { coverState } from '../game/crew';
import { probationUntil } from '../game/security';
import type { Crew, GameState } from '../game/state';
import { formatDeadline } from '../game/time';
import { crewSprite } from '../render/roster';
import { awayStatus, catchWarning, energyReading, heatReading } from './format';
import { Bar, Portrait } from './widgets';

const signs = {
  escort: 'M1 1h8v3H7V3H3v10h4v-1h2v3H1zM5 7h6V4h1v1h1v1h1v1h1v2h-1v1h-1v1h-1v1h-1V9H5z',
  probation: 'M2 1h12v9h-2v2h-2v2H9v1H7v-1H6v-2H4v-2H2zM7 3v5h2V3zM7 9v2h2V9z',
  arrest: 'M5 1h6v2h2v4h2v8H1V7h2V3h2zM5 3v4h6V3zM7 9v4h2V9z',
};

function StatusIcon({ kind }: { kind: keyof typeof signs }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
      <path fill="currentColor" fill-rule="evenodd" d={signs[kind]} />
    </svg>
  );
}

type BatProps = { s: GameState; c: Crew; compact?: boolean };

const heatColor = { clean: '#ded4cd', noticed: 'var(--gold)', wanted: '#ff7990' };

export function BatMeters({ c }: { c: Crew }) {
  return (
    <div class="crew-bars">
      <Bar value={c.energy} color={c.energy < 25 ? 'var(--red-hi)' : 'var(--teal-3)'} label="Energy" title={energyReading(c)} />
      <Bar value={c.heat} color={heatColor[coverState(c)]} label="Heat" title={`Heat ${heatReading(c)}`} />
    </div>
  );
}

export function AwayBat({ s, c, compact }: BatProps) {
  const { label, icon, back, remaining, title } = awayStatus(s, c);
  return (
    <div class={`${compact ? 'bat-chip' : 'crew'} away away-${icon}`} title={`${c.name} · ${title}`} aria-disabled="true">
      <Portrait look={c.look} sprite={crewSprite(c)} size={compact ? 32 : 40} />
      <div class="away-body">
        <div class="away-head">
          <b>{c.name}</b>
          {remaining && <span>{remaining}</span>}
        </div>
        <div class="away-reason">
          <StatusIcon kind={icon} />
          {label}
        </div>
        {back && <div class="away-back">{back}</div>}
      </div>
    </div>
  );
}

export function SecurityBadge({ s, c }: BatProps) {
  if (c.state === 'away') return null;
  const cover = coverState(c);
  const warning = catchWarning(s, c);
  if (!warning && cover === 'clean') return null;
  const until = probationUntil(s, c);
  const detail = until !== undefined
    ? `On probation until ${formatDeadline(until)}`
    : warning
    ? `${warning.label} after hours`
    : cover === 'wanted'
    ? `Security has ${c.name}'s photo behind the desk.`
    : `Officer Dana is starting to recognize ${c.name}'s face.`;
  const heatStatus = warning && cover !== 'clean' ? (cover === 'wanted' ? 'Wanted · ' : 'Noticed · ') : '';
  return (
    <i class={`cover-badge ${warning?.tone ?? cover}`} style={warning ? { display: 'inline-block' } : undefined}
      title={`${detail}\n${heatStatus}Heat ${heatReading(c)}`}
    >
      {until !== undefined && <StatusIcon kind="probation" />}
      {warning?.label ?? cover}
    </i>
  );
}
