import { app, buildLayer, followBat, focusTile, refresh, selectBuild, selectObject, startMove, speedLocked, SPEEDS, toast, toggleKnock, toggleXray } from '../app';
import { visibleBandit } from '../game/bandit';
import { callOff, shiftKey } from '../game/crew';
import { audio } from '../audio/audio';
import { SUSPICION_LEVELS, BUILD, CARPETS, LEVELS, MAX_LEVEL, TENANT_BY_ID, UPGRADES, canRotate, levelInfo, unlocksAt } from '../game/defs';
import { dailyTenantRent, isOwner, tenantRent, tenants } from '../game/ending';
import { resolveModal } from '../game/events';
import { SEARCH_MINUTES, INSPECTORS, signUsesLeft } from '../game/inspect';
import { LAYOUT, C_DUCT, C_AC, C_SKYLIGHT, C_NONE, idx, inBounds } from '../game/layout';
import { moodReport, MEALTIME_PRICE, TIRED_MOOD_ENERGY, LOW_MOOD, MEAL_HOURS, mealNeed, moodTarget } from '../game/needs';
import { feedBlocked, feedTamagotchi, KNOCK_RANGE, knockBlocked } from '../game/npc';
import { GUIDE_LEN, OBJECTIVES, objectiveProgress } from '../game/objectives';
import { suspicionDecay, suspicionGain, suspicionLevel, auctionBid, levelOf } from '../game/ops';
import { haulPreview, biggestTap, PREMIUM_PER_DAY, buildCost, startingCost, moveCost, clearJam, deckRemovalBlocked, demolishAt, removalCash, noiseCoverFactor, noiseField, popupName, powerCap, powerProjected, powerProjectRatio, rotateObject, upgradeObject } from '../game/sim';
import type { Crew, GameState, Inspection, Placed } from '../game/state';
import { weatherAt } from '../game/weather';
import { AUCTION_DAY, nightStart, mallHours, dayOf, formatClock, formatDate, morningOf, phaseAt, phaseLabel } from '../game/time';
import { getDerived, previewHome, powerLoss, previewPower } from '../game/world';
import { crewSprite } from '../render/renderer';
import { Badge, Scene, StoryArt } from './art';
import { Icon } from './icons';
import { Delta } from './delta';
import { Bar, BuildIcon, Portrait, PurchaseButton } from './widgets';
import { peakHeat, rampGradient, type HeatKind } from '../render/heat';
import { AuctionPlan } from './auction';
import { money, shortfall } from './format';
import { previewPlacement } from '../render/placement';

export { BuildPanel } from './panels/BuildPanel';
export { CrewPanel, allHome } from './panels/CrewPanel';
export { LogPanel } from './panels/LogPanel';

export function TopBar({ s }: { s: GameState }) {
  const day = dayOf(s.time);
  const phase = phaseAt(s.time);
  const d = getDerived(s);
  const level = levelOf(s);
  const lvl = suspicionLevel(s.suspicion);
  const bid = auctionBid(s);
  const daysLeft = AUCTION_DAY - day;
  const gap = Math.floor(s.cash) - bid;
  const locked = speedLocked(s);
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
        <div class="time">{formatClock(s.time)} <small class="weather">{weatherAt(s.time, s.seed).label}</small></div>
      </div>
      <div class="speeds">
        <button class={`btn ${app.paused ? 'on' : 'ghost'}`} onClick={() => ((app.paused = !app.paused), refresh())} title="Pause (Space)">
          <i class="glyph-pause" />
        </button>
        {SPEEDS.map((sp, i) => (
          <button class={`btn ${!app.paused && !app.advancing && (locked ? 1 : app.speed) === sp ? 'on' : 'ghost'}`} onClick={() => ((app.advancing = false), (app.slowUntil = 0), (app.speed = sp), (app.paused = false), refresh())} disabled={locked} title={locked ? 'Auto-slow · 1×' : `Speed ${sp}x (${i + 1})`}>
            {SPEEDS.slice(0, i + 1).map(() => (
              <i class="glyph-play" />
            ))}
          </button>
        ))}
      </div>
      <div class="divider" />
      <div class="stats">
        <div class="stat cash" title={isOwner(s) ? 'Rent comes in every morning.' : "Beat the developer's bid on Dec 31."}>
          <Icon name="cash" />
          <div>
            <b>{money(s.cash)}</b>
            <Delta value={s.cash} scope={s} format={money} />
            <small>{s.todayIncome > 0 ? `+${money(s.todayIncome)} TODAY` : 'CASH'}</small>
          </div>
        </div>
        <FoodStat s={s} cap={d.foodCap} fridge={!!d.fridge} />
        <Resource scope={s} icon="parts" label="Parts" value={s.parts} cap={d.partsCap} title="Gear is built from these. Spares become goods at a Workbench." />
        <Resource scope={s} icon="goods" label="Goods" value={s.goods} cap={d.goodsCap} title="Sell at Sears Returns, your kiosk, pop-up, or eBay." />
        <MoodStat s={s} />
      </div>
      <div class="divider" />
      <LevelMeter s={s} level={level} />
      <div class={`meter alert report-trigger lvl${lvl}`} onClick={() => toggleReport("security")} title={suspicionTitle(s, lvl)}>
        <Icon name="alert" />
        <div style={{ flex: 1 }}>
          <div class="meter-head">
            <span class="label">SUSPICION ▾</span>
            <b>{Math.floor(s.suspicion)} · {SUSPICION_LEVELS[lvl].name}</b>
          </div>
          <div class="alert-track">
            {SUSPICION_LEVELS.slice(1).map((l) => (
              <i style={{ left: `${l.at}%` }} />
            ))}
            <div class="alert-fill" style={{ width: `${s.suspicion}%` }} />
          </div>
          {s.spottedTonight && <span class="label">SPOTTED TONIGHT</span>}
        </div>
      </div>
      {isOwner(s) ? (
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
      ) : s.flags.auctionKnown ? (
        <>
        <button class="meter auction auction-toggle" aria-expanded={app.auctionOpen} onClick={() => {
          app.report = undefined;
          app.auctionOpen = !app.auctionOpen;
          app.advancing = false;
          refresh();
        }} title="Auction at noon, New Year's Eve. Every store that closes lowers the bid. Click for the plan.">
          <Icon name="auction" />
          <div>
            <span class="label">{`AUCTION · ${daysLeft > 0 ? `${daysLeft} DAYS` : 'TODAY'} ▾`}</span>
            <div class="meter-head">
              <b>{money(bid)}</b>
            </div>
            <span class={`verdict ${gap > 0 ? 'ahead' : ''}`}>{gap > 0 ? `AHEAD BY ${money(gap)}` : `SHORT ${money(1 - gap)}`}</span>
          </div>
        </button>
        {app.auctionOpen && <AuctionPlan s={s} />}
        </>
      ) : null}
      {app.report && <HouseReport s={s} />}
      <button class="btn small ghost menu-btn" onClick={() => ((app.menu = 'pause'), refresh())} title="Menu (Esc)">
        Menu<kbd>Esc</kbd>
      </button>
    </div>
  );
}

function LevelMeter({ s, level }: { s: GameState; level: number }) {
  const here = levelInfo(level);
  const next = level < MAX_LEVEL ? levelInfo(level + 1) : null;
  return (
    <div class="meter rank" onClick={() => ((app.report = undefined, app.levelsOpen = !app.levelsOpen), refresh())} title="See what's coming.">
      <Icon name="rank" />
      <div style={{ flex: 1 }}>
        <div class="meter-head">
          <span class="label">LV {level} {app.levelsOpen ? '▴' : '▾'}</span>
          <b>{here.title}</b>
        </div>
        {next ? <Bar value={((s.totalEarned - here.earned) / (next.earned - here.earned)) * 100} color="#dc348c" /> : <span class="label">MAX LEVEL</span>}
        {next && (
          <span class="label">
            NEXT · {next.theme.toUpperCase()} · {money(next.earned - s.totalEarned)}
          </span>
        )}
      </div>
      {app.levelsOpen && <LevelList s={s} level={level} />}
    </div>
  );
}

function LevelList({ s, level }: { s: GameState; level: number }) {
  return (
    <div class="level-list panel" onClick={(e) => e.stopPropagation()}>
      {LEVELS.map((l, i) => {
        const n = i + 1;
        return (
          <div class={`level-row ${n <= level ? 'done' : ''} ${n === level + 1 ? 'next' : ''}`}>
            <b>
              LV {n} · {l.title}
            </b>
            <span class="level-earned">{n <= level ? '✓' : money(l.earned - s.totalEarned)}</span>
            <i>{l.theme}</i>
            <small>{unlocksAt(n).join(' · ')}</small>
          </div>
        );
      })}
    </div>
  );
}

function roomLabel(s: GameState, ri: number) {
  const { popup, tenant } = s.rooms[ri];
  if (popup) return popupName(s);
  return (tenant && TENANT_BY_ID[tenant]?.name) || LAYOUT.rooms[ri].name;
}

function suspicionTitle(s: GameState, lvl: number): string {
  const top = Object.entries(s.tally.suspicion).sort((a, b) => b[1].amount - a[1].amount)[0];
  const cause = top && top[1].amount >= 0.5 ? [`${suspicionGain(top[1].amount)} today · ${top[0]}`] : [];
  return [...cause, `${SUSPICION_LEVELS[lvl].name}: ${SUSPICION_LEVELS[lvl].desc}`, 'Lie low and it fades. At 100%, the Bats are evicted.'].join('\n');
}

function FoodStat({ s, cap, fridge }: { s: GameState; cap: number; fridge: boolean }) {
  const hungry = s.missedMeals > 0;
  const short = Math.max(0, mealNeed(s) - s.food);
  const appetite = mealNeed(s) * MEAL_HOURS.length;
  const title = [`${mealNeed(s)} portions at 8 AM and 8 PM.`, short ? `Emergency food costs ${money(short * MEALTIME_PRICE)}. A missed meal costs ${s.lastMeal?.eaten === 0 ? 40 : 30} Mood.` : fridge ? '' : 'Spoils without a fridge.'].filter(Boolean).join('\n');
  return (
    <div class={`stat food ${hungry || short * MEALTIME_PRICE > s.cash ? 'empty' : s.food >= cap ? 'full' : ''}`} title={`${title}\nClick to stock up.`} onClick={() => ((app.buildOpen = true), (app.buildCategory = 'food'), refresh())}>
      <Icon name="food" />
      <div>
        <b>{Math.floor(s.food)}</b>
        <Delta value={s.food} scope={s} />
        <small>{hungry ? 'HUNGRY' : short ? `${short} SHORT` : `-${appetite} / DAY`} ▾</small>
      </div>
    </div>
  );
}

function toggleReport(report: typeof app.report) {
  app.report = app.report === report ? undefined : report;
  app.auctionOpen = app.levelsOpen = false;
  refresh();
}

function locateComplaint(s: GameState, ri: number) {
  const room = s.rooms[ri];
  const r = LAYOUT.rooms[ri];
  selectBuild(null);
  const culprit = room.hotW ? getDerived(s).objAt.get(idx(room.hotX, room.hotY)) : null;
  selectObject(culprit?.id ?? null);
  focusTile(room.hotW ? room.hotX : r.x0, room.hotW ? room.hotY : r.y0, 1);
  app.view.overlay = room.smellComplaint ? 'smell' : room.complaintCause === 'noises' ? 'noise' : 'none';
  toggleReport(undefined);
}

function HouseReport({ s }: { s: GameState }) {
  const mode = app.report;
  const d = getDerived(s);
  const mood = moodReport(s);
  const lvl = suspicionLevel(s.suspicion);
  const next = SUSPICION_LEVELS[lvl + 1];
  const dawnDrop = Math.min(s.suspicion, suspicionDecay(s, !s.spottedTonight));
  const need = mealNeed(s);
  const short = Math.max(0, need - s.food);
  const changes = Object.entries(s.tally.suspicion).filter(([, v]) => v.amount)
    .sort((a, b) => Math.abs(b[1].amount) - Math.abs(a[1].amount));
  const stores = s.rooms.map((rs, i) => ({ rs, i, ratio: powerProjectRatio(s, i) }));
  const noisy = stores.filter(r => r.rs.complaint >= 15).sort((a,b) => b.rs.complaint - a.rs.complaint);
  const bills = stores.filter(r => r.ratio > 0).sort((a,b) => b.ratio - a.ratio);
  const heading = mode === 'mood' ? 'Life upstairs' : mode === 'stock' ? 'The stash' : 'Mall security';
  return <section class={'house-report panel ' + mode}>
    <div class="panel-head"><span>{heading}</span><button class="btn small ghost icon-btn" onClick={() => toggleReport(undefined)}>×</button></div>
    <div class="report-body">
      {mode === 'mood' ? <>
        <strong>Mood {Math.round(s.mood)} · {s.missedMeals ? 'Hungry' : s.mood >= 80 ? 'Thriving' : s.mood < 30 ? 'Miserable' : s.mood >= 60 ? 'Happy' : 'Getting by'}</strong>
        <small>Shared by the crew · {s.missedMeals ? 'Recovery waits for a full meal' : 'Trending toward ' + Math.round(mood.target)}</small>
        {mood.lines.map(l => <div class="report-row"><span>{l.label} {l.until && <small>· {Math.ceil((l.until - s.time) / 60)}h</small>}</span>
          <b class={l.value < 0 ? 'bad' : 'good'}>{l.value > 0 ? '+' : ''}{l.value}</b></div>)}
        {mood.tired.length > 0 && <small>Under {TIRED_MOOD_ENERGY} Energy · {mood.tired.map(c => c.name).join(', ')}. Give them a shift off.</small>}
        {s.lastMeal?.loss ? <div class="bad">Last meal · {s.lastMeal.eaten}/{s.lastMeal.need} portions · −{s.lastMeal.loss} Mood</div> : null}
        <h4>Next meal · {need} portions</h4>
        <div class={short * MEALTIME_PRICE > s.cash ? 'bad' : ''}>{short ? short * MEALTIME_PRICE <= s.cash ? 'Emergency burgers will cost ' + money(short * MEALTIME_PRICE) : 'Short by ' + (short - Math.floor(s.cash / MEALTIME_PRICE)) + ' portions after emergency purchases. Try Sample Hunter or Dumpster Dive.' : 'Enough food for everyone.'}</div>
        <small>Better Mood speeds work and sleep, and helps sales. At 80, skills improve.</small>
        <div class="report-links">{(['living','food'] as const).map(k => <button class="btn small ghost" onClick={() => {
          app.buildCategory = k; app.buildOpen = true; toggleReport(undefined);
        }}>{k === 'living' ? 'Furnish home' : 'Stock up'}</button>)}</div>
      </> : mode === 'stock' ? <>
        {(['parts','goods'] as const).map(k => <div class="report-row"><b>{k === 'parts' ? 'Parts' : 'Goods'}</b>
          <span>{s[k]} / {k === 'parts' ? d.partsCap : d.goodsCap} · {s.crew.reduce((a,c) => a + c.carrying[k], 0)} incoming</span></div>)}
        <h4>Workbench · 10 Parts → 5 Goods</h4>
        <div>{d.workbenches.length} powered · {s.crew.filter(c => c.activeJob === 'tinker' && c.state === 'working').length} busy</div>
        <small>Salvage Parts at The Source or the dock. Spend them on builds, repairs or Goods. Staff hear a busy bench.</small>
        <h4>Goods → Cash</h4>
        <div>{!s.goods ? 'Empty shelves. Tinker upstairs or raid the stockroom.' : 'Sell through Returns, the kiosk, a pop-up or eBay.'}</div>
        {s.business.popupRoom >= 0 && <small>Walk-ins need one Good per trading hour.</small>}
        {d.pc && <small>Automatic eBay listings {s.business.kiosk || s.business.popupRoom >= 0 ? 'leave 10 Goods for retail.' : 'run while the phone lines are live.'}</small>}
      </> : <>
        <strong>{SUSPICION_LEVELS[lvl].name} · {Math.floor(s.suspicion)}/100</strong>
        <div>{SUSPICION_LEVELS[lvl].desc}</div>
        <small>{next ? 'At ' + next.at + ' · ' + next.desc : 'At 100 · ' + (isOwner(s) ? 'Condemnation' : 'Eviction')}</small>
        {!!PREMIUM_PER_DAY[lvl] && !isOwner(s) && !!s.flags.auctionKnown && <div class="bad">Developer adds {money(PREMIUM_PER_DAY[lvl])} a day.</div>}
        <h4>Since 6 AM · {suspicionGain(changes.reduce((a,[,t]) => a + t.amount, 0))} net</h4>
        {changes.slice(0,5).map(([reason,t]) => <div class="report-row"><span>{reason}</span><b class={t.amount > 0 ? 'bad' : 'good'}>{suspicionGain(t.amount)}</b></div>)}
        {dawnDrop > 0 && <div class="report-row">
          <span>At 6 AM · {s.spottedTonight ? 'spotted' : 'if nobody gets spotted'}</span>
          <b class="good">{suspicionGain(-dawnDrop)}</b>
        </div>}
        <small>Quiet nights cool more Suspicion when the mall is on alert.</small>
        <h4>Tenant complaints · report at 100</h4>
        {!noisy.length && <small>All quiet downstairs.</small>}
        {noisy.map(({rs,i}) => <button class="report-row" onClick={() => locateComplaint(s,i)}><span>{roomLabel(s,i)} · {rs.culprit}</span><b>{Math.floor(rs.complaint)} ↗</b></button>)}
        {!!bills.length && <h4>Monday power review · projected</h4>}
        {bills.slice(0,4).map(({i,ratio}) => <button class="report-row" onClick={() => {
          const tap = biggestTap(s,i);
          selectBuild(null);
          if (tap) { focusTile(tap.x, tap.y, 1); selectObject(tap.id); }
          else focusTile(LAYOUT.rooms[i].x0, LAYOUT.rooms[i].y0, 1);
          app.view.overlay = 'power'; toggleReport(undefined);
        }}><span>{roomLabel(s,i)}</span><b class={ratio > 1 ? 'bad' : ''}>{Math.round(100 * ratio)}% ↗</b></button>)}
        {!!bills.length && <small>The highest bill over budget draws an electrician. Rig the meters or move loads to batteries.</small>}
      </>}
    </div>
  </section>;
}

function MoodStat({ s }: { s: GameState }) {
  const target = moodTarget(s);
  const low = s.mood < LOW_MOOD;
  return (
    <div class={`stat report-trigger ${low ? 'empty' : ''}`} onClick={() => toggleReport('mood')} title="What’s affecting the crew?">
      <Icon name="leisure" />
      <div>
        <b>{Math.round(s.mood)}</b>
        <Delta value={Math.round(s.mood)} scope={s} min={2} />
        <small>MOOD ▾ {target > s.mood + 2 ? '▲' : target < s.mood - 2 ? '▼' : ''}</small>
      </div>
    </div>
  );
}

function Resource({ icon, label, value, cap, title, vital, scope }: { icon: string; label: string; value: number; cap: number; title: string; vital?: boolean; scope: object }) {
  const state = value >= cap ? 'full' : vital && value <= 0 ? 'empty' : '';
  return (
    <div onClick={() => toggleReport('stock')} class={`stat report-trigger ${state}`} title={title}>
      <Icon name={icon} />
      <div>
        <b>{Math.floor(value)}</b>
        <Delta value={value} scope={scope} />
        <small>
          {state === 'full' ? 'FULL' : label.toUpperCase()} /{cap}
        </small>
      </div>
    </div>
  );
}


export function ObjectiveCard({ s }: { s: GameState }) {
  // Later objectives still pay out, but the auction news ends the tutorial.
  if (s.flags.auctionKnown || s.objective >= GUIDE_LEN) return null;
  const o = OBJECTIVES[s.objective];
  const prog = objectiveProgress(s);
  const open = app.objectiveOpen;
  const hours = mallHours(dayOf(s.time));
  return (
    <div class={`objective ${open ? '' : 'min'}`} onClick={() => ((app.objectiveOpen = !open), refresh())} title={open ? 'Click to minimize' : 'Click for details'}>
      {open && <Scene name={['deck', 'bed', 'fishing', 'lamp'][s.objective]} class="objective-art" />}
      <div class="obj-label">
        <span>
          TO-DO · {s.objective + 1}/{GUIDE_LEN}
        </span>
        <span>{open ? 'HIDE ▴' : 'HINT ▾'}</span>
      </div>
      <div class="obj-text">
        <i class="obj-check" /> {o.text} {prog && <b>{prog}</b>}
      </div>
      {open && <div class="obj-hint">{s.objective === 2 && s.crew[0]?.nightJob === 'fountain'
        ? (hours && phaseAt(s.time) === 'closing' ? `Fountain Fishing starts at ${formatClock(nightStart(hours.close))}.` : 'Cash goes straight into the stash. Food and gear travel home with the Bats.')
        : o.hint}</div>}
    </div>
  );
}

const whenText = (s: GameState, ins: Inspection) => (ins.state === 'scheduled' ? `${morningOf(dayOf(s.time), dayOf(ins.at)).replace(' morning', '')} ${formatClock(ins.at)}` : ins.state === 'climbing' ? Math.max(0, Math.ceil(s.npcs.find(n => n.id === ins.npcId)?.timer ?? SEARCH_MINUTES)) + 'm left' : 'on the way now');

export function MallNotices({ s }: { s: GameState }) {
  const upcoming = s.inspections.filter((i) => i.state !== 'done').sort((a, b) => a.at - b.at);
  const ri = s.rooms.reduce((best, r, i) => r.complaint >= 40 && (best < 0 || r.complaint > s.rooms[best].complaint) ? i : best, -1);
  const room = s.rooms[ri];
  const rate = Number((room?.complaintRate ?? 0).toFixed(1));
  const warning = room && <button class="complaint-bar" onClick={() => locateComplaint(s, ri)}
    title="Locate the source upstairs. At 100 the store calls for help.">
    <strong>{roomLabel(s, ri)}</strong>
    <span>{room.culprit ?? 'Staff grumbling'}</span>
    <b>Complaints {Math.floor(room.complaint)}/100 · {rate > 0 ? '+' : ''}{rate}/hr ↗</b>
  </button>;
  if (!upcoming.length) return warning ?? null;
  const visit = upcoming[0];
  const live = visit.state === 'climbing';
  const who = visit.kind === 'complaint' ? 'Dale' : INSPECTORS[visit.kind].label;
  return <>{warning}
    <div class={`visit-strip ${live ? 'live' : ''} ${visit.kind}`} role="status">
      <strong>{who} · {roomLabel(s, visit.room)}</strong>
      <span>{live ? 'In the ceiling' : whenText(s, visit)}</span>
      {upcoming.length > 1 && <span>+{upcoming.length - 1} more</span>}
    </div>
  </>;
}

export function NightWatch({ s }: { s: GameState }) {
  const danger = s.crew.find(c => c.id === app.closeCall);
  const first = s.objective === 2 && phaseAt(s.time) === 'night' && s.crew[0]?.layer === 0 ? s.crew[0] : null;
  const bat = danger ?? s.crew.find(c => c.id === app.follow) ?? first;
  if (!bat || bat.state === 'away' || app.view.knock || s.over) return null;
  const following = app.follow === bat.id;
  const knock = danger && !knockBlocked(s);
  return (
    <div class={`score-banner panel ${danger ? 'close-call' : ''}`}>
      <div class="score-main" onClick={() => followBat(bat)}>
        {danger && <div class="danger-art">
          <Scene name="danger" class="beam" />
          <Portrait look={bat.look} sprite={crewSprite(bat)} size={48} bg={null} />
        </div>}
        <span class="score-star">{danger ? (app.slowUntil > performance.now() ? 'CLOSE CALL · 1×' : 'CLOSE CALL') : bat.name}</span>
        <b>{danger ? `${bat.name} · ${bat.thought}` : bat.thought}</b>
      </div>
      <button class="btn small" onClick={() => following ? (app.follow = null, refresh()) : followBat(bat)}>{following ? 'Stop following' : 'Follow'}</button>
      {danger && bat.calledOff !== shiftKey(s) && bat.state !== 'toHome' &&
        <button class="btn small" onClick={() => (callOff(s, bat), refresh())}>Call home</button>}
      {knock && <button class="btn small" onClick={() => {
        followBat(bat);
        app.follow = null;
        app.view.knock = true;
        refresh();
      }}>Knock<kbd>K</kbd></button>}
    </div>
  );
}

const HEAT_LEGEND: Record<HeatKind, { low: string; high: string; idle: string; how: string }> = {
  noise: {
    low: 'Quiet',
    high: 'Loud',
    idle: 'Nothing up here is making noise right now.',
    how: 'Noise from your gear and footsteps leaks into the stores below. Crowds mask noise by day. Carpet, foam and pods help at night too.',
  },
  smell: {
    low: 'Faint',
    high: 'Reeking',
    idle: 'Nothing up here smells right now.',
    how: 'Cooking, spoiling food, and steam drift down and linger. Food courts hide it, bookstores do not. Box fans clear it.',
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
      <p>{idle ? legend.idle : legend.how}</p>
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
  const phase = phaseAt(s.time);
  const knockErr = knockBlocked(s);
  const build = app.view.build;
  const hover = app.view.hover;
  const cost = build && hover ? buildCost(s, build, hover.x, hover.y) : build ? startingCost(s, build) : 0;
  const preview = build && app.view.moving === null && shortfall(s, cost, BUILD[build].parts);
  const inMall = s.crew.filter((c) => c.layer === 0 && c.state !== 'away').length;
  return (
    <div class="bottombar panel">
      <div class="layer-switch" title="Switch view (Tab)">
        <button class={`btn ${app.view.layer === 1 ? 'on' : 'ghost'}`} onClick={() => ((app.follow = null), (app.view.layer = 1), audio.play('climb'), refresh())}>
          Ceiling{app.view.layer === 0 && <kbd>Tab</kbd>}
        </button>
        <button class={`btn ${app.view.layer === 0 ? 'on' : 'ghost'}`} onClick={() => ((app.view.layer = 0), audio.play('climb'), refresh())}>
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
            onClick={() => {
              app.view.overlay = o.id;
              if (o.id === 'power') app.view.layer = 1;
              refresh();
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
      {(
        <button
          class={`btn small ${app.view.knock ? 'on' : 'ghost'}`}
          disabled={!!knockErr && !app.view.knock}
          title={knockErr ?? `Knock on a deck or the hatch to lure a guard within ${KNOCK_RANGE} tiles (K)`}
          onClick={() => {
            const err = toggleKnock(s);
            if (err) toast(err, 'bad');
            audio.play(err ? 'bad' : 'click');
            refresh();
          }}
        >
          Knock<kbd>K</kbd>
          {knockErr && (phase === 'closing' || phase === 'night') && !app.view.knock && <small>{knockErr}</small>}
        </button>
      )}
      {(app.view.overlay === 'noise' || app.view.overlay === 'smell') && <HeatLegend s={s} kind={app.view.overlay} />}
      {app.view.knock ? (
        <div class="hint active">
          {knockErr ?? 'Knock on a deck or the hatch to lure a nearby guard.'}
          <span>
            <kbd>RMB</kbd>/<kbd>Esc</kbd> stop
          </span>
        </div>
      ) : build ? (
        <div class="hint active">
          {app.view.layer !== buildLayer(build) ? (
            <span><kbd>Tab</kbd>Back to the {BUILD[build].floor ? 'mall' : 'ceiling'} for {BUILD[build].name}</span>
          ) : (
            <span>
              {app.view.moving !== null ? 'Moving' : preview ? 'Previewing' : 'Placing'} {BUILD[build].name}
              {build === 'carpet' && <span style={{borderBottom: '4px solid ' + CARPETS[app.view.carpet ?? 0].color}}> · {CARPETS[app.view.carpet ?? 0].name} (R)</span>}
              {preview ? ` · ${preview}` : app.view.moving === null && (build === 'deck' || build === 'carpet' || build === 'foam') ? ' · Drag to build' : ''}
            </span>
          )}
          {app.view.moving === null && build === 'raccoon' && hover && inBounds(hover.x, hover.y) && <PlacementPrice s={s} />}
          {canRotate(build) && (
            <span>
              <kbd>R</kbd>rotate
            </span>
          )}
          <span>
            <kbd>RMB</kbd>/<kbd>Esc</kbd> stop
          </span>
        </div>
      ) : app.view.demolish ? (
        <div class="hint active removing">
          Click or drag. Gear 60% · Plywood ${removalCash('deck')} · Carpet ${removalCash('carpet')}
          <span>
            <kbd>RMB</kbd>/<kbd>Esc</kbd> stop
          </span>
        </div>
      ) : (
        <div class="hint">
          <span>
            <kbd>RMB</kbd>pan
          </span>
          <span>

          </span>
        </div>
      )}
    </div>
  );
}

function PlacementPrice({ s }: { s: GameState }) {
  const { x, y } = app.view.hover!;
  const ri = LAYOUT.roomAt[idx(x, y)];
  if (ri < 0) return null;
  const price = buildCost(s, 'raccoon', x, y);
  return (
    <b class={price > BUILD.raccoon.cost ? 'warn' : ''}>
      {money(price)} above {roomLabel(s, ri)}
      {price > BUILD.raccoon.cost ? ". They've heard this one before." : '.'}{' '}
    </b>
  );
}

const activity: Record<string, string> = {
  closingUp: 'Closing up', commute: 'Heading to work', offduty: 'Heading home', asleep: 'Asleep on duty',
  toNap: 'Going on break', patrol: 'On patrol', chase: 'In pursuit', climb: 'Checking the ceiling',
  tending: 'At the till', stocking: 'Restocking', serving: 'Serving a customer', toTable: 'Looking for a seat',
  leaving: 'Heading out', wishing: 'Making a wish', eating: 'Eating lunch', wait: 'Waiting',
  leave: 'Returning to maintenance', walk: 'On the move', investigate: 'Investigating a noise',
};

export function Tooltip({ s }: { s: GameState }) {
  const scale = app.uiScale * app.hudSize / 100;
  const h = app.view.hover;
  const sc = app.view.hoverScreen;
  if (!h || !sc || app.view.dragStart || app.view.knock) return null;
  const n = app.renderer?.hoveredPerson(s, app.view);
  if (n) {
    const role = { shopper: 'Shopper', clerk: 'Staff', inspector: 'Inspector', guard: 'Night security', dayguard: 'Security', janitor: 'Maintenance' }[n.kind];
    const shop = n.kind === 'clerk' && LAYOUT.rooms[n.route];
    const close = mallHours(dayOf(s.time))?.close;
    const end = n.kind === 'janitor' ? n.leaveAt : n.kind === 'guard' ? 360 : n.kind === 'dayguard' ? close :
      shop && close ? close + (shop.kind === 'food' ? 42 : 24) + n.route % 17 : undefined;
    const detail = activity[n.state] ?? (n.kind === 'shopper' ? 'Browsing' : 'On shift');
    return <div class="tooltip" style={{ left: Math.max(0, Math.min(sc.x / scale + 22, innerWidth / scale - 294)) + 'px', top: Math.min(sc.y / scale + 16, innerHeight / scale - 90) + 'px' }}>
      <div class="tt-head"><b>{n.name || (shop ? shop.name : role)}</b>{n.name || shop ? ' · ' + role : ''}</div>
      <div class="tt-line">{detail}{end !== undefined && n.state !== 'offduty' ? ' · until ' + formatClock(end) : ''}</div>
    </div>;
  }
  if (!inBounds(h.x, h.y)) return null;
  const ri = LAYOUT.roomAt[idx(h.x, h.y)];
  if (ri < 0) return null;
  const r = LAYOUT.rooms[ri];
  const rs = s.rooms[ri];
  const d = getDerived(s);
  const obj = (app.view.layer === 1 ? d.objAt : d.floorAt).get(idx(h.x, h.y));
  const ck = LAYOUT.ceilingKind[idx(h.x, h.y)];
  const bandit = visibleBandit(s);
  const pet = bandit?.layer === app.view.layer && Math.floor(bandit.x) === h.x && Math.floor(bandit.y) === h.y ? bandit : null;
  const lines: string[] = [];
  const type = app.view.build;
  const placement = type && app.view.layer === buildLayer(type)
    ? previewPlacement(s, type, h.x, h.y, app.view.moving) : null;
  if (!placement && app.view.layer === 1) {
    if (ck === C_DUCT) lines.push('HVAC duct: cannot build');
    else if (ck === C_AC) lines.push('Rooftop AC unit: cannot build');
    else if (ck === C_SKYLIGHT) lines.push('Skylight: everyone below would see you');
    else if (ck === C_NONE) lines.push(r.kind === 'anchor' ? 'Anchor store firewall: no access' : 'No ceiling access');
  }
  if (!placement?.error && app.view.layer === 1 && app.view.build) {
    const moving = s.objects.find(o => o.id === app.view.moving);
    if (moving) {
      const haul = haulPreview(s, moving, h.x, h.y);
      if (haul) lines.push(!Number.isFinite(haul.minutes) ? 'No ceiling route' :
        `${haul.name} · ~${haul.minutes} min · −5 energy${haul.late ? ' · too late for inspection' : ''}`);
    }
    if (BUILD[app.view.build].comfort || BUILD[app.view.build].supply || BUILD[app.view.build].power || app.view.build === 'foam') {
      const after = previewHome(s, app.view.build, h.x, h.y, app.view.moving);
      const change = Math.round(moodReport(s, after).target - moodTarget(s));
      if (change || BUILD[app.view.build].comfort) lines.push(change ? `Household Mood trend ${suspicionGain(change)}` : 'No change to household Mood');
      for (const n of after.nooks) if (!d.nookSet.has(n.def.id)) lines.push(n.def.name + ' · ' + n.def.bonus);
      for (const n of d.nooks) if (!after.nookSet.has(n.def.id)) lines.push('Breaks ' + n.def.name);
    }
    const plan = previewPower(s, app.view.build, h.x, h.y, app.view.moving);
    if (plan) {
      if (!plan.candidate.powered) lines.push('Needs power here');
      if (plan.disconnected.length) lines.push(`Cuts power to ${[...new Set(plan.disconnected.map(o => BUILD[o.type].name))].join(', ')}`);
      const taps = new Set(plan.objects.filter(o => o.type === 'splice' && o.powered && o.supplyLoad).map(o => o.tapRoom));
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
  const sensitivity = tenant ? tenant.sensitivity : r.sensitivity;
  const powerRatio = r.ceiling ? powerProjectRatio(s, ri) : 0;
  const ov = app.view.overlay;
  const vibe =
    (noiseMask >= 0.7 ? 'Loud inside, hides noise.' : noiseMask <= 0.25 ? 'Very little noise cover.' : sensitivity >= 1.1 ? 'Alert staff downstairs.' : 'Normal mall chatter.') +
    (smellMask >= 0.75 ? ' Exhaust hides smells.' : '');
  const showComplaint = !rs.popup && rs.complaint >= 15;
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
          {obj?.haul ? 'Move in progress' : obj ? `Remove ${BUILD[obj.type].name} · +${money(removalCash(obj.type))}` :
            app.view.layer === 0 ? 'Nothing to remove' :
            deckRemovalBlocked(s, h.x, h.y) ?? (s.deck[idx(h.x,h.y)] >= 2 ? `Remove carpet · +${money(removalCash('carpet'))}` : `Remove plywood · +${money(removalCash('deck'))}`)}
        </div>
      )}
      {placement && type && (
        <div class={`tt-action ${placement.error ? 'invalid' : placement.short ? 'warn' : 'good'}`}>
          {placement.error || (placement.short ? shortfall(s, placement.cost, placement.parts) :
            app.view.moving !== null ? (placement.cost ? 'Move for ' + money(placement.cost) : 'Move here') :
            `Place for ${money(placement.cost)}${placement.parts ? ` + ${placement.parts} parts` : ''}`)}
        </div>
      )}
      <div class="tt-head">
        {app.view.layer === 1 ? 'Above ' : ''}
        <b>{roomLabel(s, ri)}</b>
        {rs.vacant && !rs.popup && <i class="muted"> · vacant</i>}
        {isOwner(s) && r.kind === 'store' && !rs.vacant && !rs.popup && <i class="good"> · ${tenantRent(s, ri)}/day</i>}
      </div>
      {!rs.popup && !rs.vacant && (tenant?.desc || r.blurb) && <div class="tt-blurb">{tenant?.desc ?? r.blurb}</div>}
      {r.ceiling && !rs.vacant && !rs.popup && <div class="tt-line muted">{vibe}</div>}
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
              <b>{Math.floor(rs.complaint)}/100 · {Number((rs.complaintRate ?? 0).toFixed(1))}/hr</b>
              <span>{rs.culprit ?? 'Downstairs'}</span>
              <b class={rs.complaint >= 65 ? 'bad' : rs.complaint >= 35 ? 'warn' : ''}>
                {rs.complaint >= 75 ? (s.suspicion >= 80 ? 'Police at 100' : 'Dale at 100') : rs.complaint >= 45 ? 'Staff grumbling' : 'Heard something'}
              </b>
            </>
          )}
          {showPower && (
            <>
              <span>Electric bill</span>
              {ov === 'power' && <><b>{rs.power.toFixed(1)} kWh</b><span>By Monday</span></>}
              <b class={powerRatio > 1 ? 'bad' : powerRatio >= 0.85 ? 'warn' : ''}>
                {ov === 'power' ? `${(powerRatio * cap).toFixed(1)} / ${Number(cap.toFixed(1))} kWh` : powerRatio > 1 ? 'Over Monday’s budget' : 'Running hot'}
              </b>
            </>
          )}
          {showManager && (
            <>
              <span>Manager</span>
              <b class={rs.strain >= 2 ? 'bad' : ''}>{rs.strain >= 3 ? 'Packing up' : rs.strain >= 2 ? 'Talking about leaving' : 'Fed up'}</b>
            </>
          )}
        </div>
      )}
      {app.view.layer === 1 && ov === 'noise' && noiseField[idx(h.x, h.y)] > 0.05 && (
        <div class="tt-line">
          <i class="tag noise">NOISE</i> {noiseField[idx(h.x, h.y)].toFixed(1)} here
        </div>
      )}
      {app.view.layer === 1 && ov === 'smell' && s.smell[idx(h.x, h.y)] > 1 && (
        <div class="tt-line">
          <i class="tag smell">SMELL</i> {s.smell[idx(h.x, h.y)].toFixed(0)} here
        </div>
      )}
      {lines.map((l) => (
        <div class="tt-line warn">{l}</div>
      ))}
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
      {pet && (
        <div class="tt-line">
          <b>Bandit</b> {pet.layer === 0 ? 'is getting takeout.' : pet.napping ? 'is asleep in a Pringles can.' : 'brings home a snack every morning.'}
        </div>
      )}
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
    return [user ? `${user.name} is tinkering.` : 'Free.', '10 Parts → 5 Goods · loud while running'];
  }
  if (o.type === 'tamagotchi') return [!o.delivered ? 'Waiting for someone to carry it down.' : o.beeping ? 'Beeping. Someone will come looking.' : 'Quiet. Feed it after hours to start the beeping.'];
  if (def.sabotage) {
    const room = s.rooms[LAYOUT.roomAt[idx(o.x, o.y)]];
    if (room.vacant || room.popup) return ['No tenant below. Move it over another store.'];
    const status = room.strain >= 3 ? `${roomName} is packing up.` :
      room.strain >= 2 ? `The manager at ${roomName} is talking about leaving.` : `Water is dripping into ${roomName}.`;
    if (isOwner(s)) return [status, 'You’ll lose rent if they leave.'];
    if (s.flags.auctionKnown && s.mallHealth > 0.1) return [status, 'If they leave, the developer bids less.'];
    return [status];
  }
  if (def.racket) {
    const room = s.rooms[LAYOUT.roomAt[idx(o.x, o.y)]];
    if (room.vacant || room.popup) return ['No registers to skim. Move it over another store.'];
    if (o.jammed) return ['Jammed. Earning nothing until cleared.'];
    if (!o.powered) return ['Unpowered. Earning nothing.'];
    if (phaseAt(s.time) !== 'open') return ['Waiting for the mall to open.'];
    return [`Skimming ${roomName}'s registers. Busy stores pay more.`];
  }
  if (def.drop) return [`Drops into ${roomName}.`];
  if (def.deterUses) return [signUsesLeft(o) === 1 ? 'Good for one more inspection.' : `Good for ${signUsesLeft(o)} more inspections.`];
  const users = s.crew.filter((c) => c.useObj === o.id);
  return users.length ? [`In use by ${names(users)}.`] : [];
}

export function SelectedObject({ s }: { s: GameState }) {
  if (app.selectedObj === null) return null;
  const o = s.objects.find((x) => x.id === app.selectedObj);
  if (!o) return null;
  const def = BUILD[o.type];
  const ri = LAYOUT.roomAt[idx(o.x, o.y)];
  const rs = s.rooms[ri];
  const roomName = roomLabel(s, ri);
  const layer = def.floor ? 0 : 1;
  const upgrade = UPGRADES[o.type];
  const feedError = o.type === 'tamagotchi' ? feedBlocked(s, o) : null;
  return (
    <div class="selobj panel">
      <div class="panel-head">
        <span>{def.name}</span>
        <button class="btn small ghost icon-btn" onClick={() => (selectObject(null), refresh())} title="Close (Esc)">
          ×
        </button>
      </div>
      <div class="selobj-body">
        <BuildIcon type={o.type} size={56} />
        <div>
          <div>{def.desc}</div>
          <div class="muted">
            {layer ? 'Above' : 'In'} {roomName}
          </div>
          {def.power && <div class={o.powered ? 'good' : 'bad'}>{o.powered ? 'Powered' : 'No power. Check supply and range.'}</div>}
          {def.supply && (
            <div>
              Load: {o.supplyLoad}/{def.supply}W {!o.powered ? (rs.vacant && !rs.popup && !def.offGrid ? '· store closed' : '· lights out') : def.offGrid ? '· off-grid' : `· billed to ${roomName}`}
            </div>
          )}
          {o.type === 'splice' && <div class="usage">Monday bill · {Math.round(100 * powerProjectRatio(s, ri))}% of budget
            <div>Without it · {powerLoss(s, o.id).map(p => BUILD[p.type].name).join(', ') || 'all equipment stays on'}</div></div>}
          {getDerived(s).nooks.filter(n => n.members.some(item => item.id === o.id)).map(n =>
            <div class="good">{n.def.name} · {n.def.bonus}</div>)}
          {objectUsage(s, o, roomName).map((line) => (
            <div class="usage">{line}</div>
          ))}
          <div class="flavor">"{def.flavor}"</div>
          {upgrade &&
            (o.upgraded ? (
              <div class="good">
                {upgrade.name}: {upgrade.desc}
              </div>
            ) : (
              <PurchaseButton small stock={s} cost={upgrade.cash} parts={upgrade.parts}
                title={upgrade.desc}
                onClick={() => {
                  const err = upgradeObject(s, o);
                  if (err) toast(err, 'bad');
                  refresh();
                }}
              >
                {upgrade.action} (${upgrade.cash} + {upgrade.parts}
                <Icon name="parts" size={14} />)
              </PurchaseButton>
            ))}
          {o.jammed && (
            <PurchaseButton small stock={s} cost={0} parts={5}
              onClick={() => {
                const err = clearJam(s, o);
                if (err) toast(err, 'bad');
                else audio.play('build');
                refresh();
              }}
            >
              Clear jam (5
              <Icon name="parts" size={14} />)
            </PurchaseButton>
          )}
          {o.type === 'tamagotchi' && (
            <button class="btn small" disabled={!!feedError} title={feedError ?? 'Starts the beeping. The nearest guard comes looking.'} onClick={() => (feedTamagotchi(s, o), refresh())}>
              Feed it{feedError && <small>{feedError}</small>}
            </button>
          )}
          {canRotate(o.type) && (
            <button class="btn small" disabled={!!o.haul} onClick={() => (rotateObject(o), audio.play('click'), refresh())}>
              Rotate<kbd>R</kbd>
            </button>
          )}
          {!def.floor && (
            <button class="btn small" disabled={!!o.haul} title="Portable gear moves free. After 10 minutes, moving heavy gear costs 5 energy and 10% of its base price, rounded up." onClick={() => (startMove(o), refresh())}>
              {o.haul ? 'Moving' : 'Move'}{!o.haul && moveCost(s, o) ? ' · ' + money(moveCost(s, o)) : ''}<kbd>M</kbd>
            </button>
          )}
          <button
            class="btn small danger"
            disabled={!!o.haul}
            onClick={() => {
              if (!s.objects.includes(o)) return;
              const err = demolishAt(s, o.x, o.y, layer);
              if (err) return toast(err, 'bad');
              selectObject(null);
              audio.play('demolish');
              refresh();
            }}
          >
            Remove (+${removalCash(o.type)})
          </button>
        </div>
      </div>
    </div>
  );
}

export function ModalView({ s }: { s: GameState }) {
  const m = s.modals[0];
  if (!m) return null;
  return (
    <div class="modal-wrap">
      <div class="modal panel story-modal" key={m.id}>
        <StoryArt s={s} modal={m} />
        <h2>{m.title}</h2>
        <div class="modal-body">{m.body.split('\n').map((p) => (p ? <p>{p}</p> : <br />))}</div>
        <div class="modal-choices">
          {m.choices.map((c) => (
            <button
              class={`btn big${c.disabled && c.action.startsWith('bail:') ? ' underfunded' : ''}`}
              disabled={!!c.disabled}
              title={c.disabled ?? c.hint}
              onClick={() => {
                audio.start();
                audio.play('click');
                resolveModal(s, m.id, c.action);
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

export function LevelUpBanner() {
  const shown = app.levelUp;
  if (!shown || shown.until < performance.now()) return null;
  const { title, theme } = levelInfo(shown.level);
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
        <div class="levelup-theme">{theme}</div>
        {unlocks.length > 0 && (
          <div class="levelup-unlocks">
            <b>NEW</b>
            {unlocks.map((u) => (
              <span key={u}>{u}</span>
            ))}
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
      {app.announcement && app.announcement.until > now && app.menu === 'none' && !app.state?.modals.length &&
        <div key={app.announcement.until} class="pa-caption">
          <svg viewBox="0 0 20 16" width="30" height="24" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">
            <path d="M1 5h4V4h2V2h2V1h1v14H9v-1H7v-2H5v-1H1zM12 5h2v6h-2zM15 2h2v2h-2zm2 2h2v8h-2zm-2 8h2v2h-2z" />
          </svg>
          <div><b>Northgate PA</b>{app.announcement.text}</div>
        </div>}

      {app.toasts.map((t) => (
        <div class={`toast ${t.tone}${t.moment ? ' moment ' + t.moment.art : ''}`} key={t.id}>
          {t.badge && <Badge id={t.badge} size={32} />}
          {t.moment ? <>
            {t.moment.art === 'crackdown' ? <Icon name="alert" size={44} /> : <Scene class="moment-art" name={t.moment.art} />}
            {t.moment.bat && <Portrait look={t.moment.bat.look} sprite={crewSprite(t.moment.bat)} size={44} />}
            <div><b>{t.text}</b>{t.moment.detail}</div>
          </> : t.text}
        </div>
      ))}
    </div>
  );
}

