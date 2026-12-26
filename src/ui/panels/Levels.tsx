import { useState } from 'preact/hooks';
import { levelsFor, unlocksAt, type JobDef } from '../../game/defs';
import type { GameState } from '../../game/state';
import { Icon } from '../icons';
import { Bar, BuildIcon } from '../widgets';

export function LevelMeter({ s, level, open, onToggle }: { s: GameState; level: number; open: boolean; onToggle: () => void }) {
  const ranks = levelsFor(s);
  const here = ranks[level - 1];
  const next = ranks[level];
  return (
    <div class="rank-menu" onKeyDown={(e) => {
      if (e.key === 'Tab' || e.key === ' ') e.stopPropagation();
    }}>
      <button class="meter rank" aria-expanded={open} onClick={onToggle}>
        <Icon name="rank" />
        <div style={{ flex: 1 }}>
          <div class="meter-head">
            <span class="label">LV {level} {open ? '▴' : '▾'}</span>
            <b>{here.title}</b>
          </div>
          {next && <Bar value={((s.totalEarned - here.earned) / (next.earned - here.earned)) * 100} color="#dc348c" />}
          <span class="label">{next ? `Next · ${next.title}` : 'Max level'}</span>
        </div>
      </button>
      {open && (
        <div class="level-list panel" key={level}>
          {ranks.map((rank, i) => <LevelRow key={rank.title} title={rank.title} rank={i + 1} current={level} />)}
        </div>
      )}
    </div>
  );
}

function LevelRow({ title, rank, current }: { title: string; rank: number; current: number }) {
  const status = rank < current ? 'done' : rank === current ? 'current' : rank === current + 1 ? 'next' : 'locked';
  const [open, setOpen] = useState(status === 'current' || status === 'next');
  const heading = <b>LV {rank} · {title}</b>;
  if (status === 'locked') {
    return (
      <div class="level-row locked">
        {heading}
        <i class="padlock" role="img" aria-label="Locked" />
      </div>
    );
  }
  return (
    <div class={`level-row ${status}`}>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        {heading}
        {status === 'done' ? <span class="level-check" aria-label="Earned">✓</span> : <span class="label">{status}</span>}
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div class="level-unlocks">
          {unlocksAt(rank, current).map((u) =>
            u.kind === 'item'
              ? (
                <span class="level-item" key={u.name} tabIndex={0} role="img" aria-label={u.name}>
                  {u.sprite ? <BuildIcon type={u.sprite} size={34} fit /> : '?'}
                  <span class="level-item-name">{u.name}</span>
                </span>
              )
              : (
                <div class="level-activity" key={u.name}>
                  {u.kind === 'job' ? <ShiftIcon shift={u.shift} /> : <Icon name={u.kind === 'tip' ? 'pager' : 'business'} size={19} />}
                  {u.name}
                </div>
              )
          )}
        </div>
      )}
    </div>
  );
}

function ShiftIcon({ shift }: { shift: JobDef['shift'] }) {
  const label = shift === 'both' ? 'Day and night' : shift === 'day' ? 'Day shift' : 'Night shift';
  return (
    <span class="level-shift" title={label} role="img" aria-label={label}>
      {shift !== 'night' && (
        <svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
          <path fill="var(--gold)"
            d="M7 0h2v3H7zM7 13h2v3H7zM0 7h3v2H0zM13 7h3v2h-3zM2 2h2v2H2zM12 2h2v2h-2zM2 12h2v2H2zM12 12h2v2h-2zM6 4h4v1h1v1h1v4h-1v1h-1v1H6v-1H5v-1H4V6h1V5h1z"
          />
        </svg>
      )}
      {shift !== 'day' && (
        <svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
          <path fill="#a9baff" d="M6 1h2v2H6v5h1v2h2v1h4v-1h2v2h-2v2h-3v1H6v-1H4v-2H2V9H1V6h1V4h2V2h2zM12 1h1v2h2v1h-2v2h-1V4h-2V3h2z" />
        </svg>
      )}
    </span>
  );
}
