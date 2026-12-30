import { BUILD } from '../game/defs';
import { W } from '../game/layout';
import { app, focusTile, refresh } from '../app';
import { forecastInspection, SEARCH_MINUTES } from '../game/inspect';
import type { GameState, Inspection } from '../game/state';
import { roomLabel } from '../game/storefronts';
import { dayOf, formatClock, morningOf } from '../game/time';
import { diversionName, visitColor, visitor } from '../render/visitPreview';
import { TH, TW } from '../render/iso';
import { money } from './format';

export function locateVisit(visit: Inspection) {
  app.view.inspectionId = visit.id;
  const r = app.renderer;
  if (r) {
    // Leave space for the build and crew panels when showing the whole search.
    let span = visit.radius * 2 + 1;
    if (app.state) {
      for (const i of forecastInspection(app.state, visit).visible) {
        const dx = Math.abs(i % W - visit.x), dy = Math.abs(Math.floor(i / W) - visit.y);
        span = Math.max(span, dx + dy + 1);
      }
    }
    const scale = app.uiScale * app.hudSize / 100;
    const side = app.mobile ? 12 : (340 + 20) * scale;
    const fit = Math.min((r.width - 2 * side) / (span * TW), (r.height - 320 * scale) / (span * TH));
    r.cam.zoom = Math.min(r.cam.zoom, Math.max(.45, fit));
  }
  focusTile(visit.x, visit.y, 1);
  refresh();
}

function when(s: GameState, visit: Inspection) {
  if (visit.state === 'scheduled') return morningOf(dayOf(s.time), dayOf(visit.at)).replace(' morning', '') + ' ' + formatClock(visit.at);
  if (visit.state === 'walking') return 'On the way';
  const minutes = s.npcs.find((n) => n.id === visit.npcId)?.timer ?? SEARCH_MINUTES;
  return Math.max(0, Math.ceil(minutes)) + 'm left';
}

export function VisitNotice({ s, visit, visits }: { s: GameState; visit: Inspection; visits: Inspection[] }) {
  const f = forecastInspection(s, visit);
  const next = visits[(visits.indexOf(visit) + 1) % visits.length];
  const risk = f.value
    ? money(f.value) + ' at risk' + (f.splits ? ' · Deck may split' : '')
    : f.exposed.length
    ? BUILD[f.exposed[0].type].name + ' in sight'
    : null;
  const decoy = diversionName(f);
  return (
    <div class={`visit-strip ${visit.state === 'climbing' ? 'live' : ''} ${visit.kind}`} role="status">
      <button data-lesson="visit" title="Show the search area upstairs" onClick={() => locateVisit(visit)}
        style={{ color: visitColor[visit.kind] }}
      >
        {visit.kind === 'complaint' ? 'Dale’s inspection' : visitor(visit)} · {roomLabel(s, visit.room)} ↗
      </button>
      <span>{when(s, visit)}</span>
      {decoy && <span>{decoy}</span>}
      {risk && <b class="bad">{risk}</b>}
      {visits.length > 1 && (visit.state === 'scheduled'
        ? (
          <button title={visitor(next) + ' · ' + roomLabel(s, next.room)} onClick={() => locateVisit(next)}>
            {visits.indexOf(visit) + 1}/{visits.length} ▸
          </button>
        )
        : <span>+{visits.length - 1} more</span>)}
    </div>
  );
}
