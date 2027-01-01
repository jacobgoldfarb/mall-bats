import { useState } from 'preact/hooks';
import { Icon } from './icons';
import { auctionProgress, auctionScale } from './auctionProgress';
import { app, ceilingInspection, refresh, selectBuild, selectObject } from '../app';
import { BUILD, buildName, inBuildCatalogue, type BuildId } from '../game/defs';
import { canAfford, levelOf } from '../game/ops';
import type { GameState } from '../game/state';
import { formatDate } from '../game/time';
import { furniturePlan, inspectFurniture } from './furniture';
import { money } from './format';
import { Scene } from './art';
import { BuildIcon, LockedLevel } from './widgets';

function pickWish(type: BuildId) {
  app.auctionOpen = false;
  app.buildOpen = true;
  app.buildCategory = BUILD[type].category;
  selectObject(null);
  selectBuild(type);
}

type Progress = ReturnType<typeof auctionProgress>;

export function AuctionMeter({ s }: { s: GameState }) {
  const progress = auctionProgress(s);
  const { december, daysLeft, bid, recent } = progress;
  const countdown = daysLeft === 0 ? 'Today' : daysLeft === 1 ? 'Tomorrow' : `${daysLeft} days`;
  const trend = recent ? `${recent.days}d cash ${recent.change}` : 'Dec 31 · Noon';
  return (
    <>
      <button data-lesson="bid" class="meter auction auction-toggle" aria-expanded={app.auctionOpen} onClick={() => {
        app.report = undefined;
        app.auctionOpen = !app.auctionOpen;
        if (app.auctionOpen && s.level >= 10) s.flags.lesson_bid = 1;
        app.advancing = false;
        refresh();
      }} title="Beat the developer’s bid at noon on Dec 31.">
        <Icon name="auction" />
        <div>
          <span class="label">Auction{december ? ` · ${countdown}` : recent ? ' · Dec 31' : ''} ▾</span>
          <div class="meter-head">
            <b>Bid {money(bid)}</b>
          </div>
          <span class={recent && recent.net > 0 ? 'verdict ahead' : 'verdict'}>{trend}</span>
        </div>
      </button>
      {app.auctionOpen && <AuctionPlan s={s} progress={progress} />}
    </>
  );
}

const CHART_WIDTH = 332;
const PLOT_LEFT = 43;
const PLOT_RIGHT = 323;
const PLOT_WIDTH = PLOT_RIGHT - PLOT_LEFT;
const shortDate = (day: number) => formatDate(day).slice(5, -6);

function AuctionChart({ history, progress }: { history: GameState['auctionHistory']; progress: Progress }) {
  const [hoverDay, setHoverDay] = useState<number | null>(null);
  const { day, cash, bid } = progress;
  const points = history.filter((p) => p.day < day);
  if (!points.length) return null;
  points.push({ day, cash, bid });
  const start = points[0].day;
  const { ticks, position } = auctionScale(points);
  const x = (d: number) => PLOT_LEFT + PLOT_WIDTH * (d - start) / (day - start);
  const y = (value: number) => 99 - 88 * position(value);
  const cashLine = points.map((p) => `${x(p.day)},${y(p.cash)}`).join(' ');
  const bidLine = points.flatMap((p) => p.bid === undefined ? [] : [`${x(p.day)},${y(p.bid)}`]).join(' ');
  const hovered = points.find((p) => p.day === hoverDay);
  const cursor = hovered ?? points.at(-1)!;
  return (
    <div class="auction-chart">
      <svg viewBox={`0 0 ${CHART_WIDTH} 124`} role="img"
        aria-label={`Cash and developer’s bid on a log scale, ${shortDate(start)} to ${shortDate(day)}`}
        onPointerMove={(e) => {
          const bounds = e.currentTarget.getBoundingClientRect();
          const fraction = ((e.clientX - bounds.left) * CHART_WIDTH / bounds.width - PLOT_LEFT) / PLOT_WIDTH;
          setHoverDay(start + Math.round(Math.min(1, Math.max(0, fraction)) * (day - start)));
        }} onPointerLeave={() => setHoverDay(null)}
      >
        {ticks.map((value) => (
          <g key={value}>
            <text x={PLOT_LEFT - 6} y={y(value) + 4} text-anchor="end">{value >= 1000 ? `$${value / 1000}k` : money(value)}</text>
            <path d={`M${PLOT_LEFT} ${y(value)}H${PLOT_RIGHT}`} stroke="var(--plum-3)" />
          </g>
        ))}
        <polygon points={`${PLOT_LEFT},99 ${cashLine} ${PLOT_RIGHT},99`} fill="var(--teal-2)" opacity="0.16" />
        <polyline points={bidLine} fill="none" stroke="var(--pink-3)" stroke-width="2.5" stroke-dasharray="6 3" />
        <polyline points={cashLine} fill="none" stroke="var(--teal-3)" stroke-width="2.5" stroke-linejoin="round" />
        {hovered && <path d={`M${x(cursor.day)} 6v98`} stroke="var(--muted)" />}
        {cursor.bid !== undefined && <rect x={x(cursor.day) - 3} y={y(cursor.bid) - 3} width="6" height="6" fill="var(--pink-3)" />}
        <circle cx={x(cursor.day)} cy={y(cursor.cash)} r="3.5" fill="var(--teal-4)" />
        {hovered
          ? (
            <text x={CHART_WIDTH / 2} y="118" text-anchor="middle" fill="var(--cream)">
              {shortDate(cursor.day)} · Cash {money(cursor.cash)}
              {cursor.bid !== undefined && ` · Bid ${money(cursor.bid)}`}
            </text>
          )
          : (
            <>
              <text x={PLOT_LEFT} y="118">{shortDate(start)}</text>
              <text x={PLOT_RIGHT} y="118" text-anchor="end">{shortDate(day)}</text>
            </>
          )}
      </svg>
    </div>
  );
}

function AuctionPlan({ s, progress }: { s: GameState; progress: Progress }) {
  const { cash, bid, cushion, recent, december } = progress;
  const level = levelOf(s);
  const wishes = s.crew.filter((c) => c.wish);
  const pending = wishes.filter((c) => !c.wishDone);
  const showWishes = cushion >= 0 || december;
  const fleeing = s.crew.find((c) => c.state === 'fleeing');
  const blocker = s.inspections.some((i) => i.kind === 'sweep')
    ? 'Police sweep'
    : fleeing
    ? `${fleeing.name} is running from security`
    : app.closeCall !== null
    ? 'Close call'
    : ceilingInspection(s)
    ? 'Inspection'
    : null;
  return (
    <div class="panel auction-plan">
      <div class="panel-head">
        <span>Auction · Dec 31 · Noon</span>
        <button class="btn small" onClick={() => (app.auctionOpen = false, refresh())}>Close</button>
      </div>
      <Scene name="auction" class="auction-art" />
      <div class="plan-body">
        <div class="auction-totals">
          <div>
            Your cash<b>{money(cash)}</b>
          </div>
          <div>
            Developer’s bid<b>{money(bid)}</b>
          </div>
        </div>
        <AuctionChart history={s.auctionHistory} progress={progress} />
        {recent && (
          <div class="auction-row">
            <span>Net cash · {recent.days === 1 ? 'last day' : `last ${recent.days} days`}</span>
            <b class={recent.net > 0 ? 'gain' : ''}>{recent.change}</b>
          </div>
        )}
        {showWishes && wishes.length > 0 && (
          <>
            <strong>Crew wishes · {wishes.length - pending.length}/{wishes.length}</strong>
            {pending.map((c) => {
              const id = c.wish!;
              const b = BUILD[id];
              const owned = s.objects.find((o) => o.type === id);
              const { item, existing, cost, parts } = furniturePlan(s, id);
              const locked = !owned && (!inBuildCatalogue(s, item) || level < b.level);
              const affordable = canAfford(s, cost, parts);
              return (
                <button key={c.id} class="wish-pick" disabled={locked} onClick={() => {
                  const placed = owned ?? existing;
                  if (placed) inspectFurniture(placed);
                  else pickWish(item.id);
                }}>
                  {!locked && <BuildIcon type={id} size={32} />}
                  <span>
                    <b>{c.name} · {buildName(b, level)}</b>
                    {locked
                      ? (
                        <small>
                          {b.arrival ? shortDate(b.arrival.day) : <LockedLevel level={b.level} />}
                        </small>
                      )
                      : owned
                      ? <small>Needs power</small>
                      : (
                        <small class={affordable ? '' : 'price-short'}>
                          {existing ? `Upgrade ${item.name} · ` : item !== b ? `${item.name} + upgrade · ` : ''}
                          {money(cost)}
                          {parts ? ` + ${parts} parts` : ''}
                          {cushion >= 0 && cost > cushion && ' · Would lose the lead'}
                        </small>
                      )}
                  </span>
                </button>
              );
            })}
          </>
        )}
        {december && cushion >= 0 && (
          <>
            <button class="btn small" disabled={!!blocker} title="Stops for danger, new messages or a lost lead." onClick={() => {
              selectBuild(null);
              app.auctionOpen = false;
              app.paused = false;
              if (app.mobile) app.sheet = undefined;
              app.advancing = true;
              refresh();
            }}>
              Run to next event{!app.mobile && ' · 32×'}
            </button>
            {blocker && <small>{blocker}</small>}
          </>
        )}
      </div>
    </div>
  );
}
