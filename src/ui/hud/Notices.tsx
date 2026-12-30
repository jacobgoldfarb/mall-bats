import { finishLesson, setHints, type Suggestion } from '../lessons';
import { execute } from '../../game/commands';
import { app, followBat, refresh, toggleFollow } from '../../app';
import { shiftKey } from '../../game/crew';
import { visitQueue } from '../../render/visitPreview';
import { VisitNotice } from '../visit';
import { knockBlocked } from '../../game/npc';
import type { openingPrompt } from '../opening';
import { GUIDE_LEN, objectiveProgress } from '../../game/objectives';
import type { GameState } from '../../game/state';
import { roomLabel } from '../../game/storefronts';
import { jobArt, Scene } from '../art';
import { locateComplaint } from '../panels/Scanner';

export function SuggestionCard({ s, cue }: { s: GameState; cue: Suggestion }) {
  if (app.phoneView || app.report || cue.id === 'recall' || cue.id === 'inspection' && !cue.tile) return null;
  return (
    <button class="objective suggestion" onClick={() => {
      if (cue.id === 'inspection') delete s.flags.guidePaused;
      finishLesson(s, cue.id);
      refresh();
    }}>
      <span class="obj-label">
        Suggestion <span>Skip ×</span>
      </span>
      <span class="obj-text">{cue.text}</span>
    </button>
  );
}

export function ObjectiveCard({ s, prompt }: { s: GameState; prompt: ReturnType<typeof openingPrompt> }) {
  if (!prompt) return null;
  const { step: o, hint } = prompt;
  const prog = o.id === 'deck' ? objectiveProgress(s) : '';
  const open = app.view.objectiveOpen;
  return (
    <div class={`objective ${open ? '' : 'min'}`} onClick={() => (setHints(s, app, !open), refresh())} aria-expanded={open}>
      {open && (o.art === 'busk' || o.art === 'fountain'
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
      {!app.mobile && open && hint && <div class="obj-hint">{hint}</div>}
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
  const slowing = app.slowUntil > performance.now();
  const knock = !knockBlocked(s);
  return (
    <div class="score-banner panel close-call">
      <div class="score-main" onClick={() => followBat(bat)}>
        <span class="score-star">
          {slowing || bat.state === 'fleeing' ? 'CHASE' : 'CLOSE CALL'}
          {slowing && !app.mobile && ' · 1×'}
        </span>
        <b>{bat.name} · {bat.thought}</b>
      </div>
      <button class="btn small" onClick={() => toggleFollow(bat)}>
        {following ? 'Stop following' : 'Follow'}
      </button>
      {bat.calledOff !== shiftKey(s) && bat.state !== 'toHome' && bat.state !== 'fleeing'
        && (
          <button data-lesson="recall" class="btn small" onClick={() => {
            execute(s, { type: 'callHome', crewId: bat.id });
            app.closeCall = null;
            delete s.flags.guidePaused;
            refresh();
          }}>
            Call home
          </button>
        )}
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
