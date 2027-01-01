import { app, refresh, currentSpeed, selectSpeed, SPEEDS } from '../../app';
import { dailyTenantRent, isOwner, tenants } from '../../game/ending';
import { MealReport, MoodReport } from '../panels/MoodReport';
import { LOW_MOOD, nextMeal } from '../../game/needs';
import type { GuideTarget } from '../opening';
import { levelOf } from '../../game/ops';
import type { GameState } from '../../game/state';
import { weatherAt } from '../../game/weather';
import { dayOf, formatClock, formatDate, phaseAt, phaseLabel } from '../../game/time';
import { getDerived } from '../../game/world';
import { Icon } from '../icons';
import { Delta } from '../delta';
import { LevelMeter } from '../panels/Levels';
import { SuspicionMeter } from '../panels/Scanner';
import { AuctionMeter } from '../auction';
import { money } from '../format';
import { toggleReport } from '../sheets';

export function SpeedArrows({ index }: { index: number }) {
  return <>{SPEEDS.slice(0, index + 1).map(() => <i class="glyph-play" aria-hidden="true" />)}</>;
}

export function TopBar({ s, target }: { s: GameState; target: GuideTarget }) {
  const day = dayOf(s.time);
  const phase = phaseAt(s.time);
  const d = getDerived(s);
  const level = levelOf(s);
  const speed = currentSpeed(s);
  return (
    <div class="topbar panel">
      {app.mobile && (
        <button class="btn ghost" onClick={() => {
          app.report = undefined;
          app.auctionOpen = false;
          app.sheet = undefined;
          refresh();
        }}>
          Done
        </button>
      )}
      <div class="logo" onClick={() => ((app.menu = 'pause'), refresh())}>
        MALL<span>BATS</span>
      </div>
      <div class="clock">
        <div class="clock-top">
          <span class="date">{formatDate(day)}</span>
          <span class={`phase phase-${phase}`}>{phaseLabel(phase, day)}</span>
        </div>
        <div class="time">
          {formatClock(s.time)}{' '}
          <small class="weather">
            {app.paused && !s.flags.auctionKnown ? app.mobile ? 'PAUSED' : 'PAUSED · SPACE' : weatherAt(s.time, s.seed).label}
          </small>
        </div>
      </div>
      <div class="speeds">
        <button class={`btn ${app.paused ? 'on' : 'ghost'}`} onClick={() => ((app.paused = !app.paused), refresh())}
          title={app.paused ? 'Resume (Space)' : 'Pause (Space)'}
        >
          <i class="glyph-pause" />
        </button>
        {SPEEDS.map((sp, i) => (
          <button class={`btn ${!app.paused && !app.advancing && speed === sp ? 'on' : 'ghost'}`} data-guide={target === 'play' && sp === 1}
            onClick={() => selectSpeed(s, sp)} title={`Speed ${sp}x (${i + 1})`}
          >
            <SpeedArrows index={i} />
          </button>
        ))}
      </div>
      <div class="divider" />
      <div class="stats">
        <div class="stat cash">
          <Icon name="cash" />
          <div>
            <b>{money(s.cash)}</b>
            <Delta value={s.cash} scope={s} format={money} />
            <small>{s.todayIncome > 0 ? `${money(s.todayIncome)} EARNED` : 'CASH'}</small>
          </div>
        </div>
        <button data-lesson="stock" class="stock-toggle report-trigger" aria-expanded={app.report === 'stock'}
          onClick={() => toggleReport('stock')}
        >
          <FoodStat s={s} cap={d.foodCap} />
          <Resource scope={s} icon="parts" label="Parts" value={s.parts} cap={d.partsCap} />
          {(s.flags.auctionKnown || s.goods > 0) && <Resource scope={s} icon="goods" label="Goods" value={s.goods} cap={d.goodsCap} />}
        </button>
        <MoodStat s={s} />
      </div>
      <div class="divider" />
      <LevelMeter s={s} level={level} open={app.report === 'levels'} onToggle={() => toggleReport('levels')} />
      <SuspicionMeter s={s} onToggle={() => toggleReport('security')} />
      {isOwner(s)
        ? (
          <div class="meter auction" title="Every open store pays rent each morning.">
            <Icon name="mall" />
            <div>
              <span class="label">NORTHGATE · YOURS</span>
              <div class="meter-head">
                <b>{tenants(s)} STORES</b>
              </div>
              <span class="verdict ahead">RENT {money(dailyTenantRent(s))}/DAY</span>
            </div>
          </div>
        )
        : s.flags.auctionKnown && <AuctionMeter s={s} />}
      {(app.report === 'stock' || app.report === 'mood') && <HouseReport s={s} />}
      <button class="btn small ghost menu-btn" onClick={() => ((app.menu = 'pause'), refresh())} title="Menu (Esc)">
        Menu<kbd>Esc</kbd>
      </button>
    </div>
  );
}

function FoodStat({ s, cap }: { s: GameState; cap: number }) {
  const hungry = s.missedMeals > 0;
  const meal = nextMeal(s);
  return (
    <div class={`stat food ${hungry || meal.missing ? 'empty' : meal.bought ? 'short' : s.food >= cap ? 'full' : ''}`}
      title="Each Bat eats breakfast and dinner every day."
    >
      <Icon name="food" />
      <div>
        <b>{Math.floor(s.food)}</b>
        <Delta value={s.food} scope={s} />
        <small>{hungry ? 'Hungry' : `Food /${cap}`}</small>
      </div>
    </div>
  );
}

function HouseReport({ s }: { s: GameState }) {
  const mode = app.report;
  const d = getDerived(s);
  const heading = mode === 'mood' ? 'Life upstairs' : 'The stash';
  return (
    <section class={'house-report panel ' + mode}>
      <div class="panel-head">
        <span>{heading}</span>
        <button class="btn small ghost icon-btn" onClick={() => toggleReport(undefined)}>×</button>
      </div>
      <div class="report-body">
        {mode === 'mood' ? <MoodReport s={s} /> : (
          <>
            {([
              ['Food', s.food, d.foodCap],
              ['Parts', s.parts, d.partsCap],
              ['Goods', s.goods, d.goodsCap],
            ] as const).map(([label, count, capacity]) => (
              <div class="report-row" key={label}>
                <b>{label}</b>
                <span>{Math.floor(count)} / {capacity}</span>
              </div>
            ))}
            <MealReport s={s} />
            {s.objects.some((o) => o.type === 'workbench') && (
              <>
                <h4>Workbench · 10 Parts → 5 Goods</h4>
                <div>
                  {d.workbenches.length} powered · {s.crew.filter((c) => c.activeJob === 'tinker' && c.state === 'working').length} busy
                </div>
              </>
            )}
            {(s.business.kiosk || s.business.popupRoom >= 0 || d.pc) && <h4>Sales</h4>}
            {s.business.kiosk && <div>Kiosk · {s.goods ? 'In stock' : 'Sold out'}</div>}
            {s.business.popupRoom >= 0 && <div>Pop-up · {s.goods ? 'In stock' : 'Sold out'}</div>}
            {d.pc && (
              <div title={s.business.kiosk || s.business.popupRoom >= 0 ? 'Auto-listing leaves 10 Goods on the shelf.' : undefined}>
                eBay · {(s.flags.blackoutUntil ?? 0) > s.time ? 'Phone lines down' : s.stats.ebaySold + ' sold'}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function MoodStat({ s }: { s: GameState }) {
  const low = s.mood < LOW_MOOD || s.missedMeals > 0;
  return (
    <button data-lesson="mood" aria-expanded={app.report === 'mood'} class={`stat report-trigger ${low ? 'empty' : ''}`}
      onClick={() => toggleReport('mood')} title="What’s affecting the crew?"
    >
      <Icon name="leisure" />
      <div>
        <b>
          {Math.round(s.mood)}
          <span class="mood-max muted">/100</span>
        </b>
        <Delta value={Math.round(s.mood)} scope={s} min={2} />
        <small>MOOD ▾</small>
      </div>
    </button>
  );
}

function Resource({ icon, label, value, cap, scope }: { icon: string; label: string; value: number; cap: number; scope: object }) {
  return (
    <div class={value >= cap ? 'stat full' : 'stat'}>
      <Icon name={icon} />
      <div>
        <b>{Math.floor(value)}</b>
        <Delta value={value} scope={scope} />
        <small>
          {value >= cap ? 'FULL' : label.toUpperCase()} /{cap}
        </small>
      </div>
    </div>
  );
}
