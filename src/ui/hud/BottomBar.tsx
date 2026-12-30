import { app, buildLayer, refresh, toast, toggleKnock, toggleOverlay, switchLayer, toggleXray } from '../../app';
import { audio } from '../../audio/audio';
import { BUILD, CARPETS, canRotate } from '../../game/defs';
import { KNOCK_RANGE, knockBlocked } from '../../game/npc';
import { useState } from 'preact/hooks';
import type { GuideTarget } from '../opening';
import { canAfford } from '../../game/ops';
import { buildCost, removalCash } from '../../game/rules/construction';
import type { GameState } from '../../game/state';
import { phaseAt } from '../../game/time';
import { LAYOUT } from '../../game/layout';
import { roomLabel } from '../../game/storefronts';
import { NO_TENANT, peakHeatTile, rampGradient, type HeatKind } from '../../render/heat';
import './heat.css';

const HEAT_LEGEND = {
  noise: { name: 'Noise', low: 'Quiet', high: 'Loud', idle: 'All quiet.' },
  smell: { name: 'Smell', low: 'Clear', high: 'Reeking', idle: 'Clear air.' },
};

export function HeatLegend({ s, kind }: { s: GameState; kind: HeatKind }) {
  const legend = HEAT_LEGEND[kind];
  const mall = app.view.layer === 0;
  const peak = mall ? -1 : peakHeatTile(s, kind);
  const room = LAYOUT.roomAt[peak];
  return (
    <div class="heat-legend panel">
      <div class="heat-key">
        <div class="heat-heading">
          <b>{legend.name}{mall ? ' tolerance' : ''}</b>
          {mall
            ? (
              <span>
                <i style={{ background: `rgb(${NO_TENANT.join(',')})` }} />No tenant
              </span>
            )
            : <span>{peak < 0 ? legend.idle : room >= 0 ? 'Peak · ' + roomLabel(s, room) : ''}</span>}
        </div>
        <div class="heat-scale">
          <span>{mall ? 'Tolerant' : legend.low}</span>
          <i style={{ background: rampGradient(kind) }} />
          <span>{mall ? 'Sensitive' : legend.high}</span>
        </div>
      </div>
      {app.mobile && app.sheet !== 'view' && <button class="btn ghost" onClick={() => toggleOverlay('none')}>Plain</button>}
    </div>
  );
}

export function BottomBar({ s, target }: { s: GameState; target: GuideTarget }) {
  const [expanded, setExpanded] = useState(false);
  const overlays = [
    { id: 'none', label: 'Plain' },
    { id: 'noise', label: 'Noise' },
    { id: 'smell', label: 'Smell' },
    { id: 'power', label: 'Power' },
  ] as const;
  const compact = app.view.objectiveOpen && !s.flags.auctionKnown && app.view.overlay === 'none';
  const showOverlays = !compact || expanded;
  const showKnock = !app.view.objectiveOpen || s.flags.auctionKnown || app.view.knock || s.flags.firstHaul || phaseAt(s.time) === 'night'
    || s.crew.some((c) => c.nightJob !== 'rest');
  const build = app.view.build;
  const hover = app.view.hover;
  const cost = build && hover ? buildCost(s, build, hover.x, hover.y) : build ? BUILD[build].cost : 0;
  const preview = build && app.view.moving === null && !canAfford(s, cost, BUILD[build].parts);
  const inMall = s.crew.filter((c) => c.layer === 0 && c.state !== 'away').length;
  return (
    <div class={`bottombar panel ${showOverlays ? '' : 'compact'}`}>
      <div class="layer-switch" title="Switch view (Tab)">
        {!app.mobile && (
          <>
            <button class={`btn ${app.view.layer === 1 ? 'on' : 'ghost'}`} data-guide={target === 'ceiling'}
              onClick={() => (switchLayer(1), audio.play('climb'), refresh())}
            >
              Ceiling{app.view.layer === 0 && <kbd>Tab</kbd>}
            </button>
            <button data-lesson="mall" class={`btn ${app.view.layer === 0 ? 'on' : 'ghost'}`}
              onClick={() => (switchLayer(0), audio.play('climb'), refresh())}
            >
              Mall{app.view.layer === 1 && <kbd>Tab</kbd>}
              {inMall > 0 && (
                <i class="badge" title={`${inMall} Bat${inMall === 1 ? '' : 's'} down in the mall`}>
                  {inMall}
                </i>
              )}
            </button>
          </>
        )}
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
        {!compact
          ? (
            <span class="label">
              OVERLAYS<kbd>O</kbd>
            </span>
          )
          : (
            <button class="btn small ghost" aria-expanded={showOverlays} onClick={() => setExpanded(!expanded)}>
              Overlays<kbd>O</kbd> {expanded ? '▴' : '▾'}
            </button>
          )}
        {showOverlays && overlays.map((o) => (
          <button
            data-overlay={o.id}
            class={`chip ${app.view.overlay === o.id ? 'on' : ''}`}
            aria-pressed={app.view.overlay === o.id}
            onClick={() => {
              setExpanded(false);
              toggleOverlay(o.id);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
      {showKnock && (
        <button
          class={`btn small ${app.view.knock ? 'on' : 'ghost'}`}
          title={knockBlocked(s) ?? `Knock on a deck or the hatch to lure a guard up to ${KNOCK_RANGE} tiles away (K)`}
          onClick={() => {
            const err = toggleKnock(s);
            if (err) toast(err, 'bad');
            audio.play(err ? 'bad' : 'click');
            refresh();
          }}
        >
          Knock<kbd>K</kbd>
        </button>
      )}
      {(app.view.overlay === 'noise' || app.view.overlay === 'smell') && <HeatLegend s={s} kind={app.view.overlay} />}
      {app.mobile ? null : app.view.knock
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
              Drag or <kbd>WASD</kbd> to pan
            </span>
          </div>
        )}
    </div>
  );
}
