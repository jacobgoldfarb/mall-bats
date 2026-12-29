import { useMemo, useState } from 'preact/hooks';
import { app, refresh, selectBuild, toast, buildLayer } from '../../app';
import { audio } from '../../audio/audio';
import { BUILD, CARPETS, canRotate, nextRotation } from '../../game/defs';
import { execute, type Command } from '../../game/commands';
import { phoneQuote } from './phoneQuote';
import { guideStep } from '../../game/objectives';
import type { GameState } from '../../game/state';
import { dragTiles, deckTap } from '../../render/placement';

function pending(): Command | null {
  const { build: item, moving, layer, demolish, rotation, carpet, knock, dragStart } = app.view;
  if (!app.aim) return null;
  const { x, y } = app.aim;
  if (knock) return { type: 'knock', x, y };
  if (moving !== null) return { type: 'move', objectId: moving, x, y, rotation };
  if (demolish || item === 'carpet' || item === 'deck' || item === 'foam') {
    const start = dragStart ?? app.aim;
    const tiles = dragTiles(start.x, start.y, x, y);
    if (demolish) return { type: 'demolishArea', tiles, layer };
    if (item === 'deck' || item === 'carpet' || item === 'foam') return { type: 'buildArea', item, tiles, rotation, swatch: carpet };
  }
  return item ? { type: 'build', item, x, y, rotation } : null;
}

export function Placement({ s }: { s: GameState }) {
  const v = app.view;
  const cmd = useMemo(pending, [app.aim, v.dragStart, v.knock, v.demolish, v.layer, v.rotation, v.carpet, v.build, v.moving]);
  const [revision, recheck] = useState(0);
  const quote = useMemo(() => cmd ? phoneQuote(s, cmd) : null, [s, cmd, revision, !!s.modals.length, s.cash, s.parts]);
  const reset = () => {
    app.aim = undefined;
    v.dragStart = null;
    refresh();
  };
  const act = v.knock ? 'Knock' : v.demolish ? 'Sell' : v.moving !== null ? 'Move' : 'Build';
  const first = quote?.removed[0];
  const sold = first === undefined ? null : s.objects.find((o) => o.id === first);
  const title = v.build ? BUILD[v.build].name : sold && quote?.count === 1 ? BUILD[sold.type].name : act;
  const step = v.objectiveOpen ? guideStep(s) : null;
  const guided = !!step && 'item' in step && step.item === v.build && v.moving === null;
  const corner = guided && v.build === 'deck' && deckTap(s, v.dragStart, v.hover);
  const area = v.demolish || v.build === 'deck' || v.build === 'carpet' || v.build === 'foam';
  const firstCorner = v.dragStart && v.dragStart.x === app.aim?.x && v.dragStart.y === app.aim?.y;
  const hint = !quote
    ? v.knock ? 'Pick a deck or the hatch.' : area ? 'Tap the first corner.' : 'Tap a tile.'
    : firstCorner && area
    ? 'Tap the opposite corner.'
    : null;
  function confirm() {
    if (!cmd || !quote || quote.error || app.menu !== 'none' || s.modals.length || s.over || app.sideways) return;
    if (JSON.stringify(phoneQuote(s, cmd)) !== JSON.stringify(quote)) {
      recheck(revision + 1);
      toast('Quote changed', 'info');
      return;
    }
    const err = execute(s, cmd);
    if (err) {
      toast(err, 'bad');
      return;
    }
    if (!v.knock) audio.play(v.demolish ? 'demolish' : 'build');
    selectBuild(null);
  }
  return (
    <div class="aim-panel panel">
      <div>
        <b>{title}</b>
        {v.dragStart && <button class="btn ghost" onClick={reset}>Reset</button>}
        {v.build && canRotate(v.build) && (
          <button class="btn ghost" onClick={() => {
            v.rotation = nextRotation(v.rotation);
            refresh();
          }}>
            Rotate
          </button>
        )}
        {v.build === 'carpet' && (
          <button class="btn ghost" style={{ borderBottom: '5px solid ' + CARPETS[v.carpet ?? 0].color }} onClick={() => {
            v.carpet = ((v.carpet ?? 0) + 1) % CARPETS.length;
            refresh();
          }}>
            Color
          </button>
        )}
      </div>
      {quote?.error || quote?.warning
        ? <p class="warn">{quote.error || quote.warning}</p>
        : hint && <p>{hint}</p>}
      <div>
        <button class="btn ghost" onClick={() => selectBuild(null)}>Cancel</button>
        <button class="btn ghost" onClick={() => {
          app.paused = !app.paused;
          refresh();
        }}>
          {app.paused ? 'Play' : 'Pause'}
        </button>
        <button class={`btn ${v.demolish ? 'danger' : ''}`}
          disabled={!quote || !!quote.error || !!v.build && v.layer !== buildLayer(v.build)} onClick={confirm}
          data-guide={guided && !corner && !!quote && !quote.error}
        >
          {act} {quote && quote.count > 1 ? '×' + quote.count : ''} {quote?.cost}
        </button>
      </div>
    </div>
  );
}
