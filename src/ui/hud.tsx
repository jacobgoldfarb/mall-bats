import stashImage from '../assets/sprites/build.stash.png';
import { exposedStash } from '../game/homeDetails';
import { execute } from '../game/commands';
import { runtime } from '../game/engine/runtime';
import { app, buildLayer, followBat, refresh, selectObject, startMove, currentSpeed, selectSpeed, SPEEDS, toast, toggleKnock, toggleOverlay,
  switchLayer, toggleXray, toggleFollow } from '../app';
import { deskBreak } from '../game/downtime';
import { crewThought, shiftKey } from '../game/crew';
import { audio } from '../audio/audio';
import { BUILD, CARPETS, CLEAR_JAM_PARTS, NOOKS, TENANT_BY_ID, UPGRADES, canRotate, levelInfo, unlocksAt } from '../game/defs';
import { dailyTenantRent, isOwner, tenantRent, tenants } from '../game/ending';
import { visitQueue, tileWarning } from '../render/visitPreview';
import { VisitNotice } from './visit';
import { forecastInspection, signUsesLeft } from '../game/inspect';
import { LAYOUT, C_DUCT, C_AC, C_SKYLIGHT, C_NONE, idx, inBounds } from '../game/layout';
import { moodReport, MEALTIME_PRICE, LOW_MOOD, mealNeed } from '../game/needs';
import { feedBlocked, KNOCK_RANGE, knockBlocked } from '../game/npc';
import { GUIDE_LEN, guideStep, objectiveProgress } from '../game/objectives';
import { canAfford, levelOf, suspicionGain } from '../game/ops';
import { haulPreview, buildCost, moveCost, MOVE_ENERGY, deckRemovalBlocked, removalCash, noiseCoverFactor, powerCap, powerProjected,
  powerProjectRatio } from '../game/sim';
import type { Choice, Crew, GameState, Placed } from '../game/state';
import { roomLabel } from '../game/storefronts';
import { weatherAt } from '../game/weather';
import { guardShiftEnd, nightStart, mallHours, dayOf, formatClock, formatDate, phaseAt, phaseLabel } from '../game/time';
import { getDerived, previewHome, powerLoss, previewPower } from '../game/world';
import { crewSprite } from '../render/renderer';
import { Badge, jobArt, Scene, StoryArt } from './art';
import { Icon } from './icons';
import { Delta } from './delta';
import { LevelMeter } from './panels/Levels';
import { BuildIcon, Portrait, PurchaseButton, SkillRow } from './widgets';
import { peakHeat, rampGradient, type HeatKind } from '../render/heat';
import { locateComplaint, SuspicionMeter } from './panels/Scanner';
import { AuctionMeter } from './auction';
import { energyReading, heatReading, money } from './format';
import { previewPlacement } from '../render/placement';

export { BuildPanel } from './panels/BuildPanel';
export { CrewPanel, allHome } from './panels/CrewPanel';
export { LogPanel } from './panels/LogPanel';

export function TopBar({ s }: { s: GameState }) {
  const day = dayOf(s.time);
  const phase = phaseAt(s.time);
  const d = getDerived(s);
  const level = levelOf(s);
  const speed = currentSpeed(s);
  return (
    <div class="topbar panel">
      <div class="logo" onClick={() => ((app.menu = 'pause'), refresh())}>
        MALL<span>BATS</span>
      </div>
      <div class="clock">
        <div class="clock-top">
          <span class="date">{formatDate(day)}</span>
          <span class={`phase phase-${phase}`}>{phaseLabel(phase, day)}</span>
        </div>
        <div class="time">
          {formatClock(s.time)} <small class="weather">{weatherAt(s.time, s.seed).label}</small>
        </div>
      </div>
      <div class="speeds">
        <button class={`btn ${app.paused ? 'on' : 'ghost'}`} onClick={() => ((app.paused = !app.paused), refresh())} title="Pause (Space)">
          <i class="glyph-pause" />
        </button>
        {SPEEDS.map((sp, i) => (
          <button class={`btn ${!app.paused && !app.advancing && speed === sp ? 'on' : 'ghost'}`} onClick={() => selectSpeed(s, sp)}
            title={`Speed ${sp}x (${i + 1})`}
          >
            {SPEEDS.slice(0, i + 1).map(() => <i class="glyph-play" />)}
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
            <small>{s.todayIncome > 0 ? `+${money(s.todayIncome)} TODAY` : 'CASH'}</small>
          </div>
        </div>
        <button class="stock-toggle report-trigger" aria-expanded={app.report === 'stock'} onClick={() => toggleReport('stock')}>
          <FoodStat s={s} cap={d.foodCap} />
          <Resource scope={s} icon="parts" label="Parts" value={s.parts} cap={d.partsCap} />
          <Resource scope={s} icon="goods" label="Goods" value={s.goods} cap={d.goodsCap} />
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

const portionsLabel = (count: number) => `${count} ${count === 1 ? 'portion' : 'portions'}`;

function FoodStat({ s, cap }: { s: GameState; cap: number }) {
  const hungry = s.missedMeals > 0;
  const short = Math.max(0, mealNeed(s) - s.food);
  return (
    <div class={`stat food ${hungry || short * MEALTIME_PRICE > s.cash ? 'empty' : short ? 'short' : s.food >= cap ? 'full' : ''}`}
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

function toggleReport(report: typeof app.report) {
  app.report = app.report === report ? undefined : report;
  app.auctionOpen = false;
  refresh();
}

function HouseReport({ s }: { s: GameState }) {
  const mode = app.report;
  const d = getDerived(s);
  const mood = mode === 'mood' ? moodReport(s) : null;
  const need = mealNeed(s);
  const short = Math.max(0, need - s.food);
  const unfed = Math.max(0, short - Math.floor(s.cash / MEALTIME_PRICE));
  const heading = mode === 'mood' ? 'Life upstairs' : 'The stash';
  return (
    <section class={'house-report panel ' + mode}>
      <div class="panel-head">
        <span>{heading}</span>
        <button class="btn small ghost icon-btn" onClick={() => toggleReport(undefined)}>×</button>
      </div>
      <div class="report-body">
        {mood
          ? (
            <>
              <strong>
                Mood {Math.round(s.mood)}/100 ·{' '}
                {s.missedMeals ? 'Hungry' : s.mood >= 80 ? 'Thriving' : s.mood < 30 ? 'Miserable' : s.mood >= 60 ? 'Happy' : 'Getting by'}
              </strong>
              {mood.lines.map((l) => (
                <div class="report-row">
                  <span class={l.value < 0 ? 'bad' : 'good'}>
                    {l.label} {l.until && <small>· {Math.ceil((l.until - s.time) / 60)}h</small>}
                  </span>
                </div>
              ))}
              {s.lastMeal?.loss
                ? <div class="bad">Last meal · {s.lastMeal.eaten}/{s.lastMeal.need} portions · −{s.lastMeal.loss} Mood</div>
                : null}
              <h4>Next meal · {portionsLabel(need)}</h4>
              {unfed
                ? <div class="bad">{portionsLabel(unfed)} missing</div>
                : <div>Enough for everyone</div>}
              <div class="report-links">
                {(['living', 'food'] as const).map((k) => (
                  <button class="btn small ghost" onClick={() => {
                    app.buildCategory = k;
                    app.buildOpen = true;
                    toggleReport(undefined);
                  }}>
                    {k === 'living' ? 'Furnish home' : 'Stock up'}
                  </button>
                ))}
              </div>
            </>
          )
          : (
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
  const low = s.mood < LOW_MOOD;
  return (
    <button aria-expanded={app.report === 'mood'} class={`stat report-trigger ${low ? 'empty' : ''}`} onClick={() => toggleReport('mood')}
      title="What’s affecting the crew?"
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

export function ObjectiveCard({ s }: { s: GameState }) {
  const o = guideStep(s);
  if (!o) return null;
  const prog = o.id === 'deck' ? objectiveProgress(s) : '';
  const open = app.objectiveOpen;
  let hint: string = o.hint;
  if (app.view.layer === 0 && (o.id === 'deck' || o.id === 'bed' || o.id === 'splice' || o.id === 'lamp'))
    hint = 'Press Tab to return to the ceiling.';
  else if (o.id === 'pay' && s.crew.some((c) => c.nightJob === 'fountain')) {
    const hours = mallHours(dayOf(s.time));
    hint = app.paused
      ? 'Press Space to start the clock.'
      : hours && phaseAt(s.time) === 'closing'
      ? `Fountain Fishing starts at ${formatClock(nightStart(hours.close))}.`
      : 'Press 1, 2 or 3 to change speed.';
  }
  return (
    <div class={`objective ${open ? '' : 'min'}`} onClick={() => ((app.objectiveOpen = !open), refresh())} aria-expanded={open}>
      {open && (o.art === 'keys'
        ? <div class="objective-art pan-keys" aria-hidden="true">{['W', 'A', 'S', 'D'].map((key) => <kbd>{key}</kbd>)}</div>
        : o.art === 'busk' || o.art === 'fountain'
        ? <img class="scene objective-art" src={jobArt(o.art)} alt="" />
        : <Scene name={o.art} class="objective-art" />)}
      <div class="obj-label">
        <span>
          TO-DO · {o.number}/{GUIDE_LEN}
        </span>
        <span>{open ? 'HIDE ▴' : 'HINT ▾'}</span>
      </div>
      <div class="obj-text">
        <i class="obj-check" /> {o.text} {prog && <b>{prog}</b>}
      </div>
      {open && hint && <div class="obj-hint">{hint}</div>}
    </div>
  );
}

export function MallNotices({ s }: { s: GameState }) {
  const { visit, visits } = visitQueue(s, app.view.inspectionId);
  const urgent = s.suspicion >= 80 && !visits.some((v) => v.kind === 'sweep')
    ? s.rooms.findIndex((room) => room.complaint >= 90 && !room.vacant && !room.popup)
    : -1;
  const result = app.toasts.find((t) => t.moment?.inspectionRoom !== undefined && t.until > performance.now());
  const outcome = result?.moment && (
    <div class={`visit-strip outcome ${result.moment.art}`} key={result.id} role="status">
      <Scene class="visit-art" name={result.moment.art} />
      <div>
        <strong>{result.text}</strong>
        <div>{result.moment.detail}</div>
      </div>
    </div>
  );
  return (
    <>
      {visit && <VisitNotice s={s} visit={visit} visits={visits} />}
      {outcome}
      {urgent >= 0 && (
        <button class="btn small danger" onClick={() => locateComplaint(s, urgent)}>
          {roomLabel(s, urgent)} · Police sweep at 100 Complaints ↗
        </button>
      )}
    </>
  );
}

export function NightWatch({ s }: { s: GameState }) {
  const bat = s.crew.find((c) => c.id === app.closeCall);
  if (!bat || bat.state === 'away' || app.view.knock || s.over) return null;
  const following = app.follow?.target === bat.id;
  const knock = !knockBlocked(s);
  return (
    <div class="score-banner panel close-call">
      <div class="score-main" onClick={() => followBat(bat)}>
        <span class="score-star">
          {app.slowUntil > performance.now() ? 'CHASE · 1×' : bat.state === 'fleeing' ? 'CHASE' : 'CLOSE CALL'}
        </span>
        <b>{bat.name} · {bat.thought}</b>
      </div>
      <button class="btn small" onClick={() => toggleFollow(bat)}>
        {following ? 'Stop following' : 'Follow'}
      </button>
      {bat.calledOff !== shiftKey(s) && bat.state !== 'toHome' && bat.state !== 'fleeing'
        && <button class="btn small" onClick={() => (execute(s, { type: 'callHome', crewId: bat.id }), refresh())}>Call home</button>}
      {knock && (
        <button class="btn small" onClick={() => {
          followBat(bat);
          app.follow = null;
          app.view.knock = true;
          refresh();
        }}>
          Knock<kbd>K</kbd>
        </button>
      )}
    </div>
  );
}

const HEAT_LEGEND: Record<HeatKind, { low: string; high: string; idle: string }> = {
  noise: {
    low: 'Quiet',
    high: 'Loud',
    idle: 'All quiet.',
  },
  smell: {
    low: 'Faint',
    high: 'Reeking',
    idle: 'Clear air.',
  },
};

function HeatLegend({ s, kind }: { s: GameState; kind: HeatKind }) {
  const legend = HEAT_LEGEND[kind];
  const idle = peakHeat(s, kind) < 0.02;
  return (
    <div class="heat-legend panel">
      <div class="heat-scale">
        <span>{legend.low}</span>
        <i style={{ background: rampGradient(kind) }} />
        <span>{legend.high}</span>
      </div>
      {idle && <p>{legend.idle}</p>}
    </div>
  );
}

export function BottomBar({ s }: { s: GameState }) {
  const overlays = [
    { id: 'none', label: 'Plain' },
    { id: 'noise', label: 'Noise' },
    { id: 'smell', label: 'Smell' },
    { id: 'power', label: 'Power' },
  ] as const;
  const build = app.view.build;
  const hover = app.view.hover;
  const cost = build && hover ? buildCost(s, build, hover.x, hover.y) : build ? BUILD[build].cost : 0;
  const preview = build && app.view.moving === null && !canAfford(s, cost, BUILD[build].parts);
  const inMall = s.crew.filter((c) => c.layer === 0 && c.state !== 'away').length;
  return (
    <div class="bottombar panel">
      <div class="layer-switch" title="Switch view (Tab)">
        <button class={`btn ${app.view.layer === 1 ? 'on' : 'ghost'}`} onClick={() => (switchLayer(1), audio.play('climb'), refresh())}>
          Ceiling{app.view.layer === 0 && <kbd>Tab</kbd>}
        </button>
        <button class={`btn ${app.view.layer === 0 ? 'on' : 'ghost'}`} onClick={() => (switchLayer(0), audio.play('climb'), refresh())}>
          Mall{app.view.layer === 1 && <kbd>Tab</kbd>}
          {inMall > 0 && (
            <i class="badge" title={`${inMall} Bat${inMall === 1 ? '' : 's'} down in the mall`}>
              {inMall}
            </i>
          )}
        </button>
        <button
          class={`btn ${app.view.xray && app.view.layer === 1 ? 'on' : 'ghost'}`}
          title="Toggle ceiling x-ray to see the mall below (X, or hold Alt)"
          onClick={() => {
            toggleXray();
            audio.play('click');
            refresh();
          }}
        >
          X-Ray<kbd>X</kbd>
        </button>
      </div>
      <div class="overlays" title="Cycle overlays (O)">
        <span class="label">
          OVERLAYS<kbd>O</kbd>
        </span>
        {overlays.map((o) => (
          <button
            class={`chip ${app.view.overlay === o.id ? 'on' : ''}`}
            aria-pressed={app.view.overlay === o.id}
            onClick={() => toggleOverlay(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
      <button
        class={`btn small ${app.view.knock ? 'on' : 'ghost'}`}
        title={`Knock on a deck or the hatch to lure a guard up to ${KNOCK_RANGE} tiles away (K)`}
        onClick={() => {
          const err = toggleKnock(s);
          if (err) toast(err, 'bad');
          audio.play(err ? 'bad' : 'click');
          refresh();
        }}
      >
        Knock<kbd>K</kbd>
      </button>
      {(app.view.overlay === 'noise' || app.view.overlay === 'smell') && <HeatLegend s={s} kind={app.view.overlay} />}
      {app.view.knock
        ? (
          <div class="hint active">
            Pick a deck or the hatch.
            <span>
              <kbd>RMB</kbd>/<kbd>Esc</kbd> stop
            </span>
          </div>
        )
        : build
        ? (
          <div class="hint active">
            {app.view.layer !== buildLayer(build)
              ? (
                <span>
                  <kbd>Tab</kbd>Back to the {BUILD[build].floor ? 'mall' : 'ceiling'} for {BUILD[build].name}
                </span>
              )
              : (
                <span>
                  {app.view.moving !== null ? 'Moving' : preview ? 'Previewing' : 'Placing'} {BUILD[build].name}
                  {build === 'carpet' && (
                    <span style={{ borderBottom: '4px solid ' + CARPETS[app.view.carpet ?? 0].color }}>
                      {' '}
                      · {CARPETS[app.view.carpet ?? 0].name} (R)
                    </span>
                  )}
                  {app.view.moving === null && (build === 'deck' || build === 'carpet' || build === 'foam')
                    ? ' · Drag to build'
                    : ''}
                </span>
              )}
            {canRotate(build) && (
              <span>
                <kbd>R</kbd>rotate
              </span>
            )}
            <span>
              <kbd>RMB</kbd>/<kbd>Esc</kbd> stop
            </span>
          </div>
        )
        : app.view.demolish
        ? (
          <div class="hint active removing">
            Click or drag. Gear up to 60% · Plywood ${removalCash('deck')} · Carpet ${removalCash('carpet')}
            <span>
              <kbd>RMB</kbd>/<kbd>Esc</kbd> stop
            </span>
          </div>
        )
        : (
          <div class="hint">
            <span>
              <kbd>RMB</kbd>pan
            </span>
          </div>
        )}
    </div>
  );
}

const activity: Record<string, string> = {
  closingUp: 'Closing up',
  checkingCeiling: 'Checking the ceiling',
  commute: 'Heading to work',
  offduty: 'Heading home',
  asleep: 'Asleep on duty',
  toNap: 'Going on break',
  patrol: 'On patrol',
  chase: 'In pursuit',
  climb: 'Checking the ceiling',
  tending: 'At the till',
  stocking: 'Restocking',
  serving: 'Serving a customer',
  toTable: 'Looking for a seat',
  leaving: 'Heading out',
  wishing: 'Making a wish',
  eating: 'Eating lunch',
  wait: 'Waiting',
  leave: 'Returning to maintenance',
  walk: 'On the move',
  investigate: 'Investigating a noise',
};

function movePrice(cost: number) {
  return cost ? `${money(cost)} + ${MOVE_ENERGY} energy` : 'Free';
}

export function Tooltip({ s }: { s: GameState }) {
  const scale = app.uiScale * app.hudSize / 100;
  const h = app.view.hover;
  const sc = app.view.hoverScreen;
  if (!h || !sc || app.view.dragStart || app.view.knock) return null;
  const bat = app.renderer?.hoveredCrew(s, app.view);
  const personPosition = {
    left: Math.max(0, Math.min(sc.x / scale + 22, innerWidth / scale - 294)) + 'px',
    top: Math.min(sc.y / scale + 16, innerHeight / scale - 90) + 'px',
  };
  if (bat) {
    return (
      <div class="tooltip" style={personPosition}>
        <div class="tt-head">
          <b>{bat.name}</b> · {crewThought(s, bat)}
        </div>
        {'id' in bat && <div class="tt-line">{energyReading(bat)} · Heat {heatReading(bat)}</div>}
      </div>
    );
  }
  const n = app.renderer?.hoveredPerson(s, app.view);
  if (n) {
    const role =
      { shopper: 'Shopper', clerk: 'Staff', inspector: 'Inspector', guard: 'Night security', dayguard: 'Security',
        janitor: 'Maintenance' }[n.kind];
    const shop = n.kind === 'clerk' && LAYOUT.rooms[n.route];
    const close = mallHours(dayOf(s.time))?.close;
    const end = n.kind === 'janitor' ? n.leaveAt : n.kind === 'guard' ? guardShiftEnd(s.time) : n.kind === 'dayguard'
      ? close
      : shop && close
      ? close + (shop.kind === 'food' ? 42 : 24) + n.route % 17
      : undefined;
    const desk = deskBreak(s, n);
    const detail = desk === 'coffee'
      ? 'Drinking coffee'
      : desk === 'pad'
      ? 'Filling in the logbook'
      : activity[n.state] ?? (n.kind === 'shopper' ? 'Browsing' : 'On shift');
    return (
      <div class="tooltip" style={personPosition}>
        <div class="tt-head">
          <b>{n.name || (shop ? shop.name : role)}</b>
          {n.name || shop ? ' · ' + role : ''}
        </div>
        <div class="tt-line">{detail}{end !== undefined && n.state !== 'offduty' ? ' · Off at ' + formatClock(end) : ''}</div>
      </div>
    );
  }
  if (!inBounds(h.x, h.y)) return null;
  const ri = LAYOUT.roomAt[idx(h.x, h.y)];
  if (ri < 0) return null;
  const r = LAYOUT.rooms[ri];
  const rs = s.rooms[ri];
  const d = getDerived(s);
  const obj = (app.view.layer === 1 ? d.objAt : d.floorAt).get(idx(h.x, h.y));
  const deck = app.view.layer === 1 ? s.deck[idx(h.x, h.y)] : 0;
  const ck = LAYOUT.ceilingKind[idx(h.x, h.y)];
  const lines: string[] = [];
  if (app.view.layer === 1 && s.inspections.length) {
    const { visit } = visitQueue(s, app.view.inspectionId);
    if (visit) {
      const warning = tileWarning(visit, forecastInspection(s, visit), idx(h.x, h.y));
      if (warning) lines.push(warning);
    }
  }
  const type = app.view.build;
  const placement = type && app.view.layer === buildLayer(type)
    ? previewPlacement(s, type, h.x, h.y, app.view.moving)
    : null;
  if (!placement && app.view.layer === 1) {
    if (ck === C_DUCT) lines.push('HVAC duct: cannot build');
    else if (ck === C_AC) lines.push('Rooftop AC unit: cannot build');
    else if (ck === C_SKYLIGHT) lines.push('Skylight: everyone below would see you');
    else if (ck === C_NONE) lines.push(r.kind === 'anchor' ? 'Anchor store firewall: no access' : 'No ceiling access');
  }
  if (!placement?.error && app.view.layer === 1 && app.view.build) {
    const moving = s.objects.find((o) => o.id === app.view.moving);
    if (moving) {
      const haul = haulPreview(s, moving, h.x, h.y);
      if (haul)
        lines.push(!Number.isFinite(haul.minutes)
          ? 'No ceiling route'
          : `${haul.name} · ~${haul.minutes} min${haul.late ? ' · too late for inspection' : ''}`);
    }
    const item = app.view.build;
    if (BUILD[item].supply || BUILD[item].power || NOOKS.some((n) => n.items.includes(item))) {
      const after = previewHome(s, app.view.build, h.x, h.y, app.view.moving);
      for (const n of after.nooks) if (!d.nookSet.has(n.def.id)) lines.push(n.def.name);
      for (const n of d.nooks) if (!after.nookSet.has(n.def.id)) lines.push('Breaks ' + n.def.name);
    }
    const plan = previewPower(s, app.view.build, h.x, h.y, app.view.moving);
    if (plan) {
      if (!plan.candidate.powered) lines.push('Needs power here');
      if (plan.disconnected.length)
        lines.push(`Cuts power to ${[...new Set(plan.disconnected.map((o) => BUILD[o.type].name))].join(', ')}`);
      const taps = new Set(plan.objects.filter((o) => o.type === 'splice' && o.powered && o.supplyLoad).map((o) => o.tapRoom));
      for (const room of taps) {
        const projected = powerProjected(s, room, plan.objects);
        if (projected > powerCap(s, room) && projected > powerProjected(s, room)) {
          lines.push(`${roomLabel(s, room)} would go over budget Monday`);
        }
      }
    }
  }
  const cap = powerCap(s, ri);
  const tenant = rs.tenant ? TENANT_BY_ID[rs.tenant] : null;
  const noiseMask = tenant?.noiseMask ?? r.noiseMask;
  const smellMask = tenant ? tenant.smellMask : r.smellMask;
  const powerRatio = r.ceiling ? powerProjectRatio(s, ri) : 0;
  const ov = app.view.overlay;
  const showComplaint = !rs.popup && rs.complaint >= 15;
  const complaintSource = rs.culprit ?? rs.complaintCause;
  const showPower = ov === 'power' || powerRatio >= 0.85;
  const showManager = r.kind === 'store' && !rs.popup && rs.strain >= 1;
  const showCover = !rs.vacant && (ov === 'noise' || ov === 'smell');
  const showGrid = r.ceiling && (!rs.vacant || rs.popup) && (showCover || showComplaint || showPower || showManager);
  const left = sc.x + 290 * scale + 18 > window.innerWidth;
  const above = sc.y > window.innerHeight * 0.65;
  return (
    <div class="tooltip" style={{
      [left ? 'right' : 'left']: `${((left ? window.innerWidth - sc.x : sc.x) + 18) / scale}px`,
      [above ? 'bottom' : 'top']: `${((above ? window.innerHeight - sc.y : sc.y) + 18) / scale}px`,
    }}>
      {app.view.demolish && (
        <div class="tt-action invalid">
          {obj?.haul ? 'Move in progress' : obj
            ? `Sell ${BUILD[obj.type].name} · +${money(removalCash(obj))}`
            : !deck
            ? 'Nothing to sell'
            : deckRemovalBlocked(s, h.x, h.y) ?? (deck >= 2
              ? `Sell carpet · +${money(removalCash('carpet'))}`
              : `Sell plywood · +${money(removalCash('deck'))}`)}
        </div>
      )}
      {placement && type && (
        <div class={`tt-action ${placement.error ? 'invalid' : placement.short ? 'warn' : 'good'}`}>
          {placement.error || (app.view.moving !== null
            ? `Move · ${movePrice(placement.cost)}`
            : `${placement.short ? 'Cost' : 'Place for'} ${money(placement.cost)}${placement.parts ? ` + ${placement.parts} parts` : ''}`)}
        </div>
      )}
      <div class="tt-head">
        {app.view.layer === 1 ? 'Above ' : ''}
        <b>{roomLabel(s, ri)}</b>
        {rs.vacant && !rs.popup && <i class="muted"> · vacant</i>}
        {isOwner(s) && r.kind === 'store' && !rs.vacant && !rs.popup && <i class="good"> · ${tenantRent(s, ri)}/day</i>}
      </div>
      {!placement && !app.view.demolish && !rs.popup && !rs.vacant && (tenant?.desc || r.blurb) && (
        <div class="tt-blurb">{tenant?.desc ?? r.blurb}</div>
      )}
      {showGrid && (
        <div class="tt-grid">
          {showCover && ov === 'noise' && (
            <>
              <span>Noise cover</span>
              <b>{Math.round(noiseMask * noiseCoverFactor(s) * 100)}%</b>
            </>
          )}
          {showCover && ov === 'smell' && (
            <>
              <span>Smell cover</span>
              <b>{Math.round(smellMask * 100)}%</b>
            </>
          )}
          {showComplaint && (
            <>
              <span>Complaints</span>
              <b class={rs.complaint >= 65 ? 'bad' : rs.complaint >= 35 ? 'warn' : ''}>
                {Math.floor(rs.complaint)}/100 · {suspicionGain(rs.complaintRate ?? 0)}/hr
              </b>
              {complaintSource && (
                <>
                  <span>Cause</span>
                  <b>{complaintSource}</b>
                </>
              )}
              {rs.complaint >= 75 && (
                <>
                  <span>At 100</span>
                  <b class="bad">{s.suspicion >= 80 ? 'Police sweep' : 'Dale visits'}</b>
                </>
              )}
            </>
          )}
          {showPower && (
            <>
              <span>Electric bill</span>
              {ov === 'power' && (
                <>
                  <b>{rs.power.toFixed(1)} kWh</b>
                  <span>By Monday</span>
                </>
              )}
              <b class={powerRatio > 1 ? 'bad' : powerRatio >= 0.85 ? 'warn' : ''}>
                {ov === 'power'
                  ? `${(powerRatio * cap).toFixed(1)} / ${Number(cap.toFixed(1))} kWh`
                  : powerRatio > 1
                  ? 'Over Monday’s budget'
                  : 'Running hot'}
              </b>
            </>
          )}
          {showManager && (
            <>
              <span>Manager</span>
              <b class={rs.strain >= 2 ? 'bad' : ''}>
                {rs.strain >= 3 ? 'Packing up' : rs.strain >= 2 ? 'Talking about leaving' : 'Fed up'}
              </b>
            </>
          )}
        </div>
      )}
      {app.view.layer === 1 && ov === 'noise' && runtime(s).noiseField[idx(h.x, h.y)] > 0.05 && (
        <div class="tt-line">
          <i class="tag noise">NOISE</i> {runtime(s).noiseField[idx(h.x, h.y)].toFixed(1)} here
        </div>
      )}
      {app.view.layer === 1 && ov === 'smell' && s.smell[idx(h.x, h.y)] > 1 && (
        <div class="tt-line">
          <i class="tag smell">SMELL</i> {s.smell[idx(h.x, h.y)].toFixed(0)} here
        </div>
      )}
      {lines.map((l) => <div class="tt-line warn">{l}</div>)}
      {obj && !app.view.demolish && (
        <div class="tt-line">
          <b>
            {BUILD[obj.type].name}
            {obj.upgraded ? ` (${UPGRADES[obj.type]?.name ?? 'Upgraded'})` : ''}
          </b>{' '}
          {BUILD[obj.type].power ? obj.powered ? <span class="good">· powered</span> : <span class="bad">· no power</span> : ''}
          {BUILD[obj.type].supply ? ` · ${obj.supplyLoad}/${BUILD[obj.type].supply}W` : ''}
        </div>
      )}
      {deck && !type && !app.view.demolish && !app.view.knock && exposedStash(s) === idx(h.x, h.y)
        ? (
          <div class="tt-line">
            <b>Bandit’s stash</b>
          </div>
        )
        : null}
    </div>
  );
}

function objectUsage(s: GameState, o: Placed, roomName: string): string[] {
  const def = BUILD[o.type];
  const names = (crew: Crew[]) => crew.map((c) => c.name).join(', ');
  if (def.beds) {
    const sleepers = s.crew.filter((c) => c.bedId === o.id);
    return [`Sleeps ${def.beds}. ${sleepers.length ? `Claimed by ${names(sleepers)}.` : 'Unclaimed.'}`];
  }
  if (o.type === 'workbench') {
    if (!o.powered) return [];
    const user = s.crew.find((c) => c.useObj === o.id && c.state === 'working');
    return [user ? `${user.name} is tinkering.` : 'Idle', '10 Parts → 5 Goods'];
  }
  if (def.sabotage) {
    const room = s.rooms[LAYOUT.roomAt[idx(o.x, o.y)]];
    if (room.vacant || room.popup) return ['No tenant below.'];
    const status = room.strain >= 3
      ? `${roomName} is packing up.`
      : room.strain >= 2
      ? `The manager at ${roomName} is talking about leaving.`
      : `Water is dripping into ${roomName}.`;
    return [status];
  }
  if (def.racket) {
    const room = s.rooms[LAYOUT.roomAt[idx(o.x, o.y)]];
    if (room.vacant || room.popup) return ['No registers to skim.'];
    if (o.jammed) return [];
    if (!o.powered) return [];
    if (phaseAt(s.time) !== 'open') return ['Waiting for the mall to open.'];
    return ['Skimming registers'];
  }
  if (def.deterUses) return [`Uses left · ${signUsesLeft(o)}`];
  const users = s.crew.filter((c) => c.useObj === o.id);
  return users.length ? [`In use by ${names(users)}.`] : [];
}

function StoreComplaint({ s, ri }: { s: GameState; ri: number }) {
  const room = s.rooms[ri];
  if (room.vacant || room.popup) return null;
  return (
    <div class="selobj panel">
      <div class="panel-head">
        <span>{roomLabel(s, ri)}</span>
        <button class="btn small ghost icon-btn" onClick={() => (selectObject(null), refresh())} title="Close (Esc)">×</button>
      </div>
      <div class="selobj-body">
        <div>
          <b>Complaints {Math.floor(room.complaint)}/100 · {suspicionGain(room.complaintRate ?? 0)}/hr</b>
          {room.complaint >= 75 && <div class="bad">{s.suspicion >= 80 ? 'Police sweep' : 'Dale visits'} at 100</div>}
          {room.complaint >= 15 && (
            <button class="btn small" onClick={() => locateComplaint(s, ri)}>
              {room.culprit ?? room.complaintCause ?? 'Look upstairs'} ↗
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function StashCard() {
  return (
    <div class="selobj panel" style={{ position: 'static' }}>
      <div class="panel-head">
        <span>Bandit’s stash</span>
        <button class="btn small ghost icon-btn" onClick={() => (selectObject(null), refresh())} title="Close (Esc)">×</button>
      </div>
      <div class="selobj-body">
        <img class="icon" width="80" src={stashImage} alt="" style={{ alignSelf: 'center' }} />
        <div>A left sock, two AA batteries and a spork.</div>
      </div>
    </div>
  );
}

function SpliceBill({ s, o }: { s: GameState; o: Placed }) {
  const room = LAYOUT.roomAt[idx(o.x, o.y)];
  const now = Math.round(100 * powerProjectRatio(s, room));
  const after = o.upgraded || !o.supplyLoad
    ? now
    : Math.round(100 * powerProjectRatio(s, room, s.objects.map((item) => item === o ? { ...item, upgraded: true } : item)));
  return (
    <div>
      Monday bill · {now}%{after !== now && <b class={after > 100 ? 'warn' : 'good'}> → {after}%</b>} of budget
    </div>
  );
}

function EquipmentUpgrade({ s, o }: { s: GameState; o: Placed }) {
  const upgrade = UPGRADES[o.type];
  if (!upgrade) return null;
  return (
    <section class={`equipment-upgrade ${o.upgraded ? 'installed' : ''}`} aria-label="Upgrade">
      <div class="upgrade-name">{upgrade.name}</div>
      <div>{upgrade.desc}</div>
      {o.type === 'splice' && <SpliceBill s={s} o={o} />}
      {o.upgraded
        ? <div class="upgrade-installed good">Installed</div>
        : (
          <PurchaseButton stock={s} cost={upgrade.cash} parts={upgrade.parts}
            onClick={() => {
              const err = execute(s, { type: 'upgrade', objectId: o.id });
              if (err) toast(err, 'bad');
              refresh();
            }}
          >
            <span>Upgrade</span>
            <span>
              <span class={s.cash < upgrade.cash ? 'short' : ''}>{money(upgrade.cash)}</span>
              {' + '}
              <span class={s.parts < upgrade.parts ? 'short' : ''}>{upgrade.parts} Parts</span>
            </span>
          </PurchaseButton>
        )}
    </section>
  );
}

export function SelectedObject({ s }: { s: GameState }) {
  if (app.selectedStore !== undefined) return <StoreComplaint s={s} ri={app.selectedStore} />;
  if (typeof app.selectedObj !== 'number') return null;
  const o = s.objects.find((x) => x.id === app.selectedObj);
  if (!o) return null;
  const def = BUILD[o.type];
  const ri = LAYOUT.roomAt[idx(o.x, o.y)];
  const rs = s.rooms[ri];
  const roomName = roomLabel(s, ri);
  const layer = def.floor ? 0 : 1;
  const feedError = o.type === 'tamagotchi' ? feedBlocked(s, o) : null;
  return (
    <div class="selobj panel equipment">
      <div class="panel-head">
        <span>{def.name}</span>
        <button class="btn small ghost icon-btn" onClick={() => (selectObject(null), refresh())} title="Close (Esc)">
          ×
        </button>
      </div>
      <div class="selobj-body">
        <BuildIcon type={o.type} placed={o} fit size={56} portraitSprite={o.portrait?.sprite} />
        <div>
          {!def.beds && !def.drop && <div>{o.portrait?.name ?? def.desc}</div>}
          <div class="muted">
            {def.drop ? 'Drops into' : o.type === 'splice' && o.powered ? 'Billed to' : layer ? 'Above' : 'In'} {roomName}
          </div>
          {def.power && <div class={o.powered ? 'good' : 'bad'}>{o.powered ? 'Powered' : 'No power'}</div>}
          {def.supply && (
            <div>
              Load: {o.supplyLoad}/{def.supply}W {!o.powered
                ? (rs.vacant && !rs.popup && !def.offGrid ? '· store closed' : '· lights out')
                : def.offGrid
                ? '· off-grid'
                : ''}
            </div>
          )}
          {o.type === 'splice' && (
            <div class="usage">
              Without it · {powerLoss(s, o.id).map((p) => BUILD[p.type].name).join(', ') || 'all equipment stays on'}
            </div>
          )}
          {getDerived(s).nooks.filter((n) => n.members.some((item) => item.id === o.id)).map((n) => (
            <div class="good">{n.def.name} · {n.def.bonus}</div>
          ))}
          {objectUsage(s, o, roomName).map((line) => <div class="usage">{line}</div>)}

          {o.jammed && (
            <div class="equipment-jam">
              <b>Jammed</b>
              <PurchaseButton small stock={s} cost={0} parts={CLEAR_JAM_PARTS}
                onClick={() => {
                  const err = execute(s, { type: 'clearJam', objectId: o.id });
                  if (err) toast(err, 'bad');
                  else audio.play('build');
                  refresh();
                }}
              >
                Clear jam · {CLEAR_JAM_PARTS} Parts
              </PurchaseButton>
            </div>
          )}
          {o.type === 'scanner' && o.powered && <button class="btn small" onClick={() => toggleReport('security')}>Listen in</button>}
          {o.type === 'tamagotchi' && (
            <button class="btn small" disabled={!!feedError} onClick={() => (execute(s, { type: 'feed', objectId: o.id }), refresh())}>
              Lure guard{feedError && <small>{feedError}</small>}
            </button>
          )}
        </div>
      </div>
      <div class="flavor">"{def.flavor}"</div>
      <EquipmentUpgrade s={s} o={o} />
      <div class="equipment-tools" role="group" aria-label="Placement and sale">
        {canRotate(o.type) && (
          <button class="btn small ghost" disabled={!!o.haul}
            onClick={() => (execute(s, { type: 'rotate', objectId: o.id }), audio.play('click'), refresh())}
          >
            Rotate<kbd>R</kbd>
          </button>
        )}
        {!def.floor && (
          <button class="btn small ghost" disabled={!!o.haul} onClick={() => (startMove(o), refresh())}>
            {o.haul ? 'Moving' : (
              <>
                Move<kbd>M</kbd>
                <small>{movePrice(moveCost(s, o))}</small>
              </>
            )}
          </button>
        )}
        <button
          class="btn small danger"
          disabled={!!o.haul}
          onClick={() => {
            if (!s.objects.includes(o)) return;
            const err = execute(s, { type: 'demolish', x: o.x, y: o.y, layer: layer });
            if (err) return toast(err, 'bad');
            selectObject(null);
            audio.play('demolish');
            refresh();
          }}
        >
          Sell<small>+{money(removalCash(o))}</small>
        </button>
      </div>
    </div>
  );
}

function choiceButton({ action, disabled }: Choice, art?: string) {
  if (action === 'ok' && art === 'recruit') return 'btn big ghost';
  if (typeof action !== 'string') {
    if (action.type === 'cut' || action.type === 'decline') return 'btn big danger';
    if (action.type === 'bail' && disabled) return 'btn big underfunded';
  }
  return 'btn big';
}

export function ModalView({ s }: { s: GameState }) {
  const m = s.modals[0];
  if (!m) return null;
  const visitor = m.art === 'recruit' && s.ladder.find((v) => v.id === m.data?.visitor);
  return (
    <div class="modal-wrap">
      <div class="modal panel story-modal" key={m.id}>
        <StoryArt s={s} modal={m} />
        <h2>{m.title}</h2>
        {visitor && <SkillRow stats={visitor.candidate} />}
        <div class="modal-body">{m.body.split('\n').map((p) => (p ? <p>{p}</p> : <br />))}</div>
        <div class="modal-choices">
          {m.choices.map((c) => (
            <button
              class={choiceButton(c, m.art)}
              disabled={!!c.disabled}
              title={c.hint}
              onClick={() => {
                audio.start();
                audio.play('click');
                execute(s, { type: 'resolveChoice', modalId: m.id, choice: c.action });
                refresh();
              }}
            >
              {c.label}
              {c.disabled && <small>{c.disabled}</small>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const SPARK_COLORS = ['var(--pink-3)', 'var(--teal-3)', 'var(--cream)', 'var(--gold)'];
const SPARKS = Array.from({ length: 16 }, (_, i) => ({ angle: i * 22.5, color: SPARK_COLORS[i % 4], reach: i % 2 ? 230 : 300 }));

export function LevelUpBanner({ s }: { s: GameState }) {
  const shown = app.levelUp;
  if (!shown || shown.until < performance.now()) return null;
  const { title } = levelInfo(s, shown.level);
  const unlocks = unlocksAt(shown.level);
  return (
    <div class="levelup" key={shown.level}>
      <div class="levelup-rays" />
      {SPARKS.map((p) => (
        <i class="levelup-spark" key={p.angle} style={{ '--angle': `${p.angle}deg`, '--reach': `${p.reach}px`, '--color': p.color }} />
      ))}
      <div class="levelup-card" onClick={() => ((app.levelUp = null), refresh())}>
        <div class="levelup-room">
          <Scene name={`level${shown.level}`} class="room-art" />
          <div class="levelup-kicker">LEVEL UP!</div>
          <div class="levelup-level">{shown.level}</div>
        </div>
        <div class="levelup-title">{title}</div>
        {unlocks.length > 0 && (
          <div class="levelup-unlocks">
            <b>NEW</b>
            {unlocks.map((u) => <span key={u.name}>{u.name}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}

export function Toasts() {
  const now = performance.now();
  app.toasts = app.toasts.filter((t) => t.until > now);
  return (
    <div class={app.menu === 'none' ? 'toasts' : 'toasts over-menu'} role="status">
      {app.toasts.filter((t) => t.moment?.inspectionRoom === undefined).map((t) => (
        <div class={`toast ${t.tone}${t.moment ? ' moment ' + t.moment.art : ''}`} key={t.id}>
          {t.badge && <Badge id={t.badge} size={32} />}
          {t.moment
            ? (
              <>
                {t.moment.art === 'crackdown'
                  ? <Icon name="alert" size={44} />
                  : <Scene class="moment-art" name={t.moment.art} />}
                {t.moment.bat && <Portrait look={t.moment.bat.look} sprite={crewSprite(t.moment.bat)} size={44} />}
                <div>
                  <b>{t.text}</b>
                  {t.moment.detail}
                </div>
              </>
            )
            : t.text}
        </div>
      ))}
    </div>
  );
}
