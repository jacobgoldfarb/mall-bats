import { app, focusTile, refresh, selectBuild, selectObject, startMove, SPEEDS, toast, toggleXray } from '../app';
import { audio } from '../audio/audio';
import { SUSPICION_LEVELS, BUILD, LEVELS, MAX_LEVEL, TENANT_BY_ID, UPGRADES, canRotate, levelInfo, unlocksAt } from '../game/defs';
import { dailyTenantRent, isOwner, tenants } from '../game/ending';
import { resolveModal } from '../game/events';
import { INSPECTORS, coverInspection, forecastInspection, forecastLabel, garyCanCover, signUsesLeft, type InspectionForecast } from '../game/inspect';
import { LAYOUT, C_DUCT, C_AC, C_SKYLIGHT, C_NONE, idx, inBounds } from '../game/layout';
import { LOW_MOOD, MEAL_HOURS, mealNeed, moodTarget } from '../game/needs';
import { feedBlocked, feedTamagotchi, knockBlocked } from '../game/npc';
import { OBJECTIVES, objectiveProgress } from '../game/objectives';
import { suspicionLevel, auctionBid, levelOf } from '../game/ops';
import { buildCost, clearJam, demolishAt, noiseField, popupName, powerCap, powerProjectRatio, rotateObject, upgradeObject } from '../game/sim';
import type { Crew, GameState, Inspection, Placed } from '../game/state';
import { AUCTION_DAY, dayOf, formatClock, formatDate, morningOf, phaseAt, phaseLabel } from '../game/time';
import { getDerived } from '../game/world';
import { crewSprite } from '../render/renderer';
import { Icon } from './icons';
import { Delta } from './delta';
import { openJobs } from './jobs';
import { Bar, BuildIcon, Portrait } from './widgets';
import { peakHeat, rampGradient, type HeatKind } from '../render/heat';
import { money } from './format';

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
  const gap = s.cash - bid;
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
        <div class="time">{formatClock(s.time)}</div>
      </div>
      <div class="speeds">
        <button class={`btn ${app.paused ? 'on' : 'ghost'}`} onClick={() => ((app.paused = !app.paused), refresh())} title="Pause (Space)">
          <i class="glyph-pause" />
        </button>
        {SPEEDS.map((sp, i) => (
          <button class={`btn ${!app.paused && app.speed === sp ? 'on' : 'ghost'}`} onClick={() => ((app.speed = sp), (app.paused = false), refresh())} title={`Speed ${sp}x (${i + 1})`}>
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
      <div class={`meter alert lvl${lvl}`} title={suspicionTitle(lvl)}>
        <Icon name="alert" />
        <div style={{ flex: 1 }}>
          <div class="meter-head">
            <span class="label">SUSPICION</span>
            <b>{SUSPICION_LEVELS[lvl].name}</b>
          </div>
          <div class="alert-track">
            {SUSPICION_LEVELS.slice(1).map((l) => (
              <i style={{ left: `${l.at}%` }} />
            ))}
            <div class="alert-fill" style={{ width: `${s.suspicion}%` }} />
          </div>
          {(s.spottedTonight || s.suspicion >= 2) && <span class="label">{s.spottedTonight ? 'SPOTTED TONIGHT' : 'COOLING OFF'}</span>}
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
        <div class="meter auction" title="Auction at noon, New Year's Eve. Every store that closes lowers the bid.">
          <Icon name="auction" />
          <div>
            <span class="label">{`AUCTION · ${daysLeft > 0 ? `${daysLeft} DAYS` : 'TODAY'}`}</span>
            <div class="meter-head">
              <b>{money(bid)}</b>
            </div>
            <span class={`verdict ${gap > 0 ? 'ahead' : ''}`}>{gap > 0 ? `AHEAD BY ${money(gap)}` : `SHORT ${money(-gap)}`}</span>
          </div>
        </div>
      ) : null}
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
    <div class="meter rank" onClick={() => ((app.levelsOpen = !app.levelsOpen), refresh())} title="See what's coming.">
      <Icon name="rank" />
      <div style={{ flex: 1 }}>
        <div class="meter-head">
          <span class="label">LV {level}</span>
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

function suspicionTitle(lvl: number): string {
  return [`${SUSPICION_LEVELS[lvl].name}: ${SUSPICION_LEVELS[lvl].desc}`, 'Lie low and it fades. At 100%, the Bats are evicted.'].join('\n');
}

function FoodStat({ s, cap, fridge }: { s: GameState; cap: number; fridge: boolean }) {
  const hungry = s.missedMeals > 0;
  const appetite = mealNeed(s) * MEAL_HOURS.length;
  const title = [`${mealNeed(s)} portions at 8 AM and 8 PM.`, fridge ? '' : 'Spoils without a fridge.'].filter(Boolean).join('\n');
  return (
    <div class={`stat food ${hungry ? 'empty' : s.food >= cap ? 'full' : ''}`} title={`${title}\nClick to stock up.`} onClick={() => ((app.buildOpen = true), (app.buildCategory = 'food'), refresh())}>
      <Icon name="food" />
      <div>
        <b>{Math.floor(s.food)}</b>
        <Delta value={s.food} scope={s} />
        <small>{hungry ? 'HUNGRY' : `-${appetite} / DAY`}</small>
      </div>
    </div>
  );
}

function MoodStat({ s }: { s: GameState }) {
  const target = moodTarget(s);
  const low = s.mood < LOW_MOOD;
  const d = getDerived(s);
  const title = ['Happy Bats work faster. Miserable ones quit.', 'Comfort, beds and hot meals keep it up.', ...d.nooks.map((n) => `${n.def.name}: ${n.def.bonus}`)].join('\n');
  return (
    <div class={`stat ${low ? 'empty' : ''}`} title={title}>
      <Icon name="leisure" />
      <div>
        <b>{Math.round(s.mood)}</b>
        <Delta value={Math.round(s.mood)} scope={s} min={2} />
        <small>MOOD {target > s.mood + 2 ? '▲' : target < s.mood - 2 ? '▼' : ''}</small>
      </div>
    </div>
  );
}

function Resource({ icon, label, value, cap, title, vital, scope }: { icon: string; label: string; value: number; cap: number; title: string; vital?: boolean; scope: object }) {
  const state = value >= cap ? 'full' : vital && value <= 0 ? 'empty' : '';
  return (
    <div class={`stat ${state}`} title={title}>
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
  const o = OBJECTIVES[s.objective];
  if (!o) return null;
  const prog = objectiveProgress(s);
  const open = app.objectiveOpen;
  return (
    <div class={`objective ${open ? '' : 'min'}`} onClick={() => ((app.objectiveOpen = !open), refresh())} title={open ? 'Click to minimize' : 'Click for details'}>
      <div class="obj-label">
        <span>
          TO-DO · {s.objective + 1}/{OBJECTIVES.length}
        </span>
        <span>{open ? 'HIDE ▴' : 'HINT ▾'}</span>
      </div>
      <div class="obj-text">
        <i class="obj-check" /> {o.text} {prog && <b>{prog}</b>}
      </div>
      {open && <div class="obj-hint">{o.hint}</div>}
    </div>
  );
}

const isClean = (f: InspectionForecast) => f.verdict !== 'search' || (!f.confiscated.length && !f.deckTiles.length);
const whenText = (s: GameState, ins: Inspection) => (ins.state === 'scheduled' ? `${morningOf(dayOf(s.time), dayOf(ins.at)).replace(' morning', '')} ${formatClock(ins.at)}` : 'on the way now');

export function InspectionPanel({ s }: { s: GameState }) {
  const upcoming = s.inspections.filter((i) => i.state !== 'done').sort((a, b) => a.at - b.at);
  if (!upcoming.length) return null;
  const forecasts = upcoming.map((ins) => forecastInspection(s, ins));
  const risky = forecasts.filter((f) => !isClean(f)).length;
  const open = app.inspectionsOpen;
  const next = upcoming[0];
  const toggle = () => ((app.inspectionsOpen = !open), audio.play('click'), refresh());
  return (
    <div class={`inspections ${open ? 'open' : ''} ${risky ? 'risky' : 'clean'}`}>
      <button class="insp-bar" onClick={toggle} title={open ? 'Collapse' : 'Show inspections'}>
        <Icon name="alert" size={16} />
        <b>{upcoming.length === 1 ? 'Inspection' : `${upcoming.length} inspections`}</b>
        <span>
          {LAYOUT.rooms[next.room].name}, {whenText(s, next)}
        </span>
        <i>{risky ? `${risky} at risk` : 'covered'}</i>
        <em>{open ? 'LESS ▴' : 'MORE ▾'}</em>
      </button>
      {open && (
        <div class="insp-list">
          {upcoming.map((ins, k) => {
            const f = forecasts[k];
            return (
              <div class={`insp ${isClean(f) ? 'clean' : ''}`} onClick={() => (focusTile(ins.x, ins.y, 1), refresh())} title="Click to look">
                <div class="insp-head">
                  <b>
                    {INSPECTORS[ins.kind].label} · {LAYOUT.rooms[ins.room].name}
                  </b>
                  <span>{whenText(s, ins)}</span>
                </div>
                <div class={isClean(f) ? 'good' : 'bad'}>{forecastLabel(f)}</div>
                {garyCanCover(s, ins) && ins.state === 'scheduled' && (
                  <button
                    class="btn small"
                    onClick={(e) => {
                      e.stopPropagation();
                      coverInspection(s, ins);
                      refresh();
                    }}
                    title="Once a week"
                  >
                    Ask Gary to lose this one
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ScoreBanner({ s }: { s: GameState }) {
  const sc = s.score;
  if (!sc || sc.usesLeft <= 0) return null;
  return (
    <div class="score-banner panel">
      <div class="score-main" onClick={() => (focusTile(sc.x, sc.y, 0), refresh())} title="Click to locate on mall floor">
        <span class="score-star">HOT TIP</span>
        <b>{sc.name}</b>
        <small>{sc.desc}</small>
      </div>
      <button class="btn small" onClick={() => openJobs(app.view.selectedCrew ?? app.crewExpanded, 'night')}>
        Assign<kbd>J</kbd>
      </button>
    </div>
  );
}

const HEAT_LEGEND: Record<HeatKind, { low: string; high: string; idle: string; how: string }> = {
  noise: {
    low: 'Quiet',
    high: 'Loud',
    idle: 'Nothing up here is making noise right now.',
    how: 'Noise from your gear and footsteps leaks into the stores below. Stores with low noise cover complain first. Foam and the pod muffle it.',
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
  const night = phase === 'night';
  const afterHours = night || phase === 'closing';
  const knockErr = knockBlocked(s);
  const inMall = s.crew.filter((c) => c.layer === 0 && c.state !== 'away').length;
  return (
    <div class="bottombar panel">
      <div class="layer-switch" title="Switch view (Tab)">
        <button class={`btn ${app.view.layer === 1 ? 'on' : 'ghost'}`} onClick={() => ((app.view.layer = 1), audio.play('climb'), refresh())}>
          Ceiling
        </button>
        <button class={`btn ${app.view.layer === 0 ? 'on' : 'ghost'}`} onClick={() => ((app.view.layer = 0), audio.play('climb'), refresh())}>
          Mall{' '}
          {inMall > 0 && (
            <i class="badge" title={`${inMall} Bat${inMall === 1 ? '' : 's'} down in the mall`}>
              {inMall}
            </i>
          )}
        </button>
        <button
          class={`btn ${app.view.xray && app.view.layer === 1 ? 'on' : 'ghost'}`}
          title="Toggle ceiling x-ray to see the mall below (V, or hold Alt)"
          onClick={() => {
            toggleXray();
            audio.play('click');
            refresh();
          }}
        >
          X-Ray<kbd>V</kbd>
        </button>
      </div>
      <div class="overlays" title="Cycle overlays (O)">
        <span class="label">
          VIEW<kbd>O</kbd>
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
      {afterHours && (
        <button
          class={`btn small ${app.view.knock ? 'on' : 'ghost'}`}
          disabled={!!knockErr && !app.view.knock}
          title={knockErr ?? 'Tap your plywood to lure the nearest guard over (K)'}
          onClick={() => {
            if (app.view.knock) app.view.knock = false;
            else {
              selectBuild(null);
              app.view.knock = true;
            }
            audio.play('click');
            refresh();
          }}
        >
          Knock<kbd>K</kbd>
        </button>
      )}
      {(app.view.overlay === 'noise' || app.view.overlay === 'smell') && <HeatLegend s={s} kind={app.view.overlay} />}
      {app.view.knock ? (
        <div class="hint active">
          Click any tile with plywood above to lure the nearest guard.
          <span>
            <kbd>RMB</kbd>/<kbd>Esc</kbd> stop
          </span>
        </div>
      ) : app.view.build ? (
        <div class="hint active">
          {app.view.moving !== null ? 'Moving' : 'Placing'} {BUILD[app.view.build].name}. {app.view.moving === null && (app.view.build === 'deck' || app.view.build === 'foam') ? 'Drag to lay many. ' : ''}
          {app.view.build === 'raccoon' && app.view.hover && inBounds(app.view.hover.x, app.view.hover.y) && <PlacementPrice s={s} />}
          {canRotate(app.view.build) && (
            <span>
              <kbd>R</kbd>rotate
            </span>
          )}
          <span>
            <kbd>RMB</kbd>/<kbd>Esc</kbd> stop
          </span>
        </div>
      ) : app.view.demolish ? (
        <div class="hint active">
          Click or drag to remove (60% refund).
          <span>
            <kbd>RMB</kbd>/<kbd>Esc</kbd> stop
          </span>
        </div>
      ) : (
        <div class="hint">
          <span>
            <kbd>Tab</kbd>view
          </span>
          <span>
            <kbd>RMB</kbd>pan
          </span>
          <span>
            <kbd>H</kbd>hatch
          </span>
          {night && <span class="warn">Night: watch the flashlights</span>}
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
      {money(price)} above {LAYOUT.rooms[ri].name}
      {price > BUILD.raccoon.cost ? ". They've heard this one before." : '.'}{' '}
    </b>
  );
}

export function Tooltip({ s }: { s: GameState }) {
  const h = app.view.hover;
  const sc = app.hoverScreen;
  if (!h || !sc || !inBounds(h.x, h.y) || app.view.dragStart) return null;
  const ri = LAYOUT.roomAt[idx(h.x, h.y)];
  if (ri < 0) return null;
  const r = LAYOUT.rooms[ri];
  const rs = s.rooms[ri];
  const d = getDerived(s);
  const obj = d.objAt.get(idx(h.x, h.y));
  const ck = LAYOUT.ceilingKind[idx(h.x, h.y)];
  const pet = app.view.layer === 1 && s.flags.ferret && s.pet && Math.floor(s.pet.x) === h.x && Math.floor(s.pet.y) === h.y ? s.pet : null;
  const lines: string[] = [];
  if (app.view.layer === 1) {
    if (ck === C_DUCT) lines.push('HVAC duct: cannot build');
    else if (ck === C_AC) lines.push('Rooftop AC unit: cannot build');
    else if (ck === C_SKYLIGHT) lines.push('Skylight: everyone below would see you');
    else if (ck === C_NONE) lines.push(r.kind === 'anchor' ? 'Anchor store firewall: no access' : 'No ceiling access');
  }
  const cap = powerCap(s, ri);
  const tenant = rs.tenant ? TENANT_BY_ID[rs.tenant] : null;
  const noiseMask = tenant ? tenant.noiseMask : r.noiseMask;
  const smellMask = tenant ? tenant.smellMask : r.smellMask;
  const sensitivity = tenant ? tenant.sensitivity : r.sensitivity;
  const powerRatio = r.ceiling && !rs.vacant ? powerProjectRatio(s, ri) : 0;
  const ov = app.view.overlay;
  const vibe =
    (noiseMask >= 0.7 ? 'Loud inside, hides noise.' : noiseMask <= 0.25 ? 'Dead quiet, hears everything.' : sensitivity >= 1.1 ? 'Alert staff downstairs.' : 'Normal mall chatter.') +
    (smellMask >= 0.75 ? ' Exhaust hides smells.' : '');
  const showComplaint = rs.complaint >= 15;
  const showPower = ov === 'power' || powerRatio >= 0.85;
  const showManager = r.kind === 'store' && !rs.popup && rs.strain >= 1;
  const showGrid = r.ceiling && !rs.vacant && (ov !== 'none' || showComplaint || showPower || showManager);
  return (
    <div class="tooltip" style={{ left: `${(sc.x + 18) / app.uiScale}px`, top: `${(sc.y + 18) / app.uiScale}px` }}>
      <div class="tt-head">
        {app.view.layer === 1 ? 'Above ' : ''}
        <b>{rs.popup ? popupName(s) : tenant ? tenant.name : r.name}</b>
        {rs.vacant && !rs.popup && <i class="muted"> · vacant</i>}
        {tenant && <i class="good"> · ${tenant.rent}/day</i>}
      </div>
      {(tenant?.desc || r.blurb) && <div class="tt-blurb">{tenant?.desc ?? r.blurb}</div>}
      {r.ceiling && !rs.vacant && <div class="tt-line muted">{vibe}</div>}
      {showGrid && (
        <div class="tt-grid">
          {ov === 'noise' && (
            <>
              <span>Noise cover</span>
              <b>{Math.round(noiseMask * 100)}%</b>
            </>
          )}
          {ov === 'smell' && (
            <>
              <span>Smell cover</span>
              <b>{Math.round(smellMask * 100)}%</b>
            </>
          )}
          {showComplaint && (
            <>
              <span>Downstairs</span>
              <b class={rs.complaint >= 65 ? 'bad' : rs.complaint >= 35 ? 'warn' : ''}>
                {rs.complaint >= 75 ? 'About to call Dale' : rs.complaint >= 45 ? 'Staff grumbling' : 'Heard something'}
              </b>
            </>
          )}
          {showPower && (
            <>
              <span>Electric bill</span>
              <b class={powerRatio >= 1 ? 'bad' : powerRatio >= 0.85 ? 'warn' : ''}>
                {ov === 'power' ? `${rs.power.toFixed(1)} / ${cap.toFixed(0)} kWh` : powerRatio >= 1 ? 'Will flag Monday' : 'Running hot'}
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
      {obj && app.view.layer === 1 && (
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
          <b>Bandit</b> {pet.napping ? 'is asleep in a Pringles can.' : 'brings home a snack every morning.'}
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
    const user = s.crew.find((c) => c.useObj === o.id && c.state === 'working');
    return [user ? `${user.name} is tinkering.` : 'Free.'];
  }
  if (o.type === 'tamagotchi') return [!o.delivered ? 'Waiting for someone to carry it down.' : o.beeping ? 'Beeping. Someone will come looking.' : 'Quiet. Feed it after hours to start the beeping.'];
  if (def.racket) {
    if (o.jammed) return ['Jammed. Earning nothing until cleared.'];
    if (!o.powered) return ['Unpowered. Earning nothing.'];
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
  const room = LAYOUT.rooms[LAYOUT.roomAt[idx(o.x, o.y)]];
  const layer = def.floor ? 0 : 1;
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
            {layer ? 'Above' : 'In'} {room.name}
          </div>
          {def.power && <div class={o.powered ? 'good' : 'bad'}>{o.powered ? 'Powered' : 'No power. Needs a Splice or Battery nearby.'}</div>}
          {def.supply && (
            <div>
              Load: {o.supplyLoad}/{def.supply}W {def.offGrid ? '· off-grid' : o.tapRoom >= 0 ? `· billed to ${LAYOUT.rooms[o.tapRoom].name}` : '· store closed'}
            </div>
          )}
          {objectUsage(s, o, room.name).map((line) => (
            <div class="usage">{line}</div>
          ))}
          <div class="flavor">"{def.flavor}"</div>
          {UPGRADES[o.type] &&
            (o.upgraded ? (
              <div class="good">
                {UPGRADES[o.type]!.name}: {UPGRADES[o.type]!.desc}
              </div>
            ) : (
              <button
                class="btn small"
                disabled={s.cash < UPGRADES[o.type]!.cash || s.parts < UPGRADES[o.type]!.parts}
                title={UPGRADES[o.type]!.desc}
                onClick={() => {
                  const err = upgradeObject(s, o);
                  if (err) toast(err, 'bad');
                  refresh();
                }}
              >
                {UPGRADES[o.type]!.action} (${UPGRADES[o.type]!.cash} + {UPGRADES[o.type]!.parts}
                <Icon name="parts" size={14} />)
              </button>
            ))}
          {o.jammed && (
            <button
              class="btn small"
              disabled={s.parts < 5}
              onClick={() => {
                const err = clearJam(s, o);
                if (err) toast(err, 'bad');
                else audio.play('build');
                refresh();
              }}
            >
              Clear jam (5
              <Icon name="parts" size={14} />)
            </button>
          )}
          {o.type === 'tamagotchi' && (
            <button class="btn small" disabled={!!feedBlocked(s, o)} title={feedBlocked(s, o) ?? 'Starts the beeping. The nearest guard comes looking.'} onClick={() => (feedTamagotchi(s, o), refresh())}>
              Feed it
            </button>
          )}
          {canRotate(o.type) && !def.floor && (
            <button class="btn small" onClick={() => (rotateObject(o), audio.play('click'), refresh())}>
              Rotate<kbd>R</kbd>
            </button>
          )}
          {!def.floor && (
            <button class="btn small" onClick={() => (startMove(o), refresh())}>
              Move<kbd>M</kbd>
            </button>
          )}
          <button
            class="btn small danger"
            onClick={() => {
              demolishAt(s, o.x, o.y, layer);
              selectObject(null);
              audio.play('demolish');
              refresh();
            }}
          >
            Remove (+${Math.floor(def.cost * 0.6)})
          </button>
        </div>
      </div>
    </div>
  );
}

const ART = new Set(['intro', 'news', 'caught', 'gary', 'feast', 'wallet', 'mannequin', 'pretzel', 'ferret', 'psychic', 'mallwalkers', 'vent', 'hotdog', 'furby', 'glamour']);

export function ModalView({ s }: { s: GameState }) {
  const m = s.modals[0];
  if (!m) return null;
  const visitor = s.ladder.find((v) => v.id === m.data?.visitor)?.candidate;
  return (
    <div class="modal-wrap">
      <div class="modal panel">
        <div class={`modal-art art-${m.art ?? 'none'}`}>
          {m.art === 'recruit' && visitor ? (
            <Portrait look={visitor.look} sprite={crewSprite(visitor)} size={96} bg="#48298a" />
          ) : (
            <Icon name={`art.${ART.has(m.art ?? '') ? m.art : 'pager'}`} size={128} />
          )}
        </div>
        <h2>{m.title}</h2>
        <div class="modal-body">{m.body.split('\n').map((p) => (p ? <p>{p}</p> : <br />))}</div>
        <div class="modal-choices">
          {m.choices.map((c) => (
            <button
              class="btn big"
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
        <div class="levelup-kicker">LEVEL UP!</div>
        <div class="levelup-level">{shown.level}</div>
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
    <div class="toasts">
      {app.toasts.map((t) => (
        <div class={`toast ${t.tone}`} key={t.id}>
          {t.tone === 'achievement' && <Icon name="trophy" />}
          {t.text}
        </div>
      ))}
    </div>
  );
}

