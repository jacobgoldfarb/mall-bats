import { app } from '../../app';
import { useState } from 'preact/hooks';
import { levelsFor, unlocksAt } from '../../game/defs';
import type { GameState } from '../../game/state';
import { Icon, ShiftIcon } from '../icons';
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
          {app.mobile && (
            <div class="panel-head">
              Levels<button class="btn ghost" onClick={onToggle}>Done</button>
            </div>
          )}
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
            u.kind === 'item' || u.kind === 'upgrade'
              ? (
                <span class="level-item" key={u.name} tabIndex={0} role="img" aria-label={u.name}>
                  {u.sprite ? <BuildIcon type={u.sprite} upgraded={u.kind === 'upgrade'} size={34} /> : '?'}
                  <span class="level-item-name">{u.name}</span>
                </span>
              )
              : (
                <div class="level-activity" key={u.name}>
                  {u.kind === 'job'
                    ? <ShiftIcon shift={u.shift} />
                    : <Icon name={u.kind === 'tip' ? 'phone' : 'business'} size={19} />}
                  {u.name}
                </div>
              )
          )}
        </div>
      )}
    </div>
  );
}
