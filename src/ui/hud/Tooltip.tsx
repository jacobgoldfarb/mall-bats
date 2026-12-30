import { exposedStash } from '../../game/homeDetails';
import { runtime } from '../../game/engine/runtime';
import { app, buildLayer } from '../../app';
import { deskBreak } from '../../game/downtime';
import { crewThought } from '../../game/crew';
import { BUILD, fitsSet, NOOKS, TENANT_BY_ID, UPGRADES } from '../../game/defs';
import { isOwner, tenantRent } from '../../game/ending';
import { visitQueue, tileWarning } from '../../render/visitPreview';
import { forecastInspection } from '../../game/inspect';
import { LAYOUT, C_DUCT, C_AC, C_SKYLIGHT, C_NONE, idx, inBounds } from '../../game/layout';
import { suspicionGain } from '../../game/ops';
import { haulPreview, deckRemovalBlocked, removalCash } from '../../game/rules/construction';
import { noiseCoverFactor, powerCap, powerProjected, powerProjectRatio } from '../../game/sim';
import type { GameState } from '../../game/state';
import { roomLabel } from '../../game/storefronts';
import { guardShiftEnd, mallHours, dayOf, formatClock } from '../../game/time';
import { getDerived, previewHome, previewPower } from '../../game/world';
import { energyReading, heatReading, money, movePrice } from '../format';
import { previewPlacement } from '../../render/placement';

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
    if (BUILD[item].supply || BUILD[item].power || NOOKS.some((n) => n.items.some((piece) => fitsSet(piece, item)))) {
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
