import { useLayoutEffect, useRef } from 'preact/hooks';
import { app, refresh } from '../app';
import { Scene } from './art';

const PLAN = [
  { art: 'deck', copy: 'Lay plywood out from the hatch. Give everybody a bed.' },
  { art: 'fishing', copy: 'Give each Bat a day job and a night job.' },
  { art: 'danger', copy: 'Don’t get noticed. At 100 Suspicion, you’re evicted.' },
  { art: 'auction', copy: 'Have more cash than the developer at noon on Dec 31.' },
];

const STUCK = [
  ['Can’t build there?', 'Plywood has to connect to the hatch. Everything else sits on plywood.'],
  ['Nothing turns on?', 'Put a Power Splice nearby. Each one only has so many watts.'],
  ['Bat won’t work?', 'Check the Job Board. Worn-out Bats sleep first.'],
  ['Crew miserable?', 'They eat at 8 AM and 8 PM, and everybody wants a bed.'],
  ['Inspector coming?', 'Your phone says where and when. Bats hide. Furniture doesn’t.'],
];

const CONTROLS: [string[], string][] = [
  [['WASD'], 'Pan, or drag the map'],
  [['RMB'], 'Drag to pan while building. Click to cancel.'],
  [['Wheel'], 'Zoom'],
  [['+', '−'], 'Zoom in steps'],
  [['Home'], 'Frame home'],
  [['H'], 'Hide or show controls'],
  [['Tab'], 'Ceiling or mall'],
  [['X'], 'X-ray'],
  [['O'], 'Overlays'],
  [['Space'], 'Pause'],
  [['1', '2', '3'], 'Speed'],
  [['B'], 'Build'],
  [['R'], 'Rotate or recolour'],
  [['M'], 'Move'],
  [['Del'], 'Sell'],
  [['J'], 'Job Board'],
  [['P'], 'Phone'],
  [['F'], 'Follow Bat'],
  [['K'], 'Knock to lure a guard'],
  [['G'], 'Everybody home'],
];

const TOUCH_CONTROLS: [string[], string][] = [
  [['Map'], 'Drag to pan. Pinch to zoom.'],
  [['Ceiling / Mall'], 'Switch floors at the top.'],
  [['Speed'], 'Tap Speed or the clock.'],
  [['Plywood'], 'Tap opposite corners, then Build.'],
  [['Jobs'], 'Tap a job to compare Bats.'],
  [['Menu → View'], 'X-Ray, overlays and Home'],
];

export function Help() {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    dialog.current?.showModal();
    if (app.mobile && dialog.current) dialog.current.scrollTop = 0;
  }, []);

  return (
    <dialog ref={dialog} class="modal panel help" aria-labelledby="help-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.stopPropagation();
      }} onClose={() => ((app.menu = app.screen === 'game' ? 'pause' : 'none'), refresh())}
    >
      <h2 id="help-title">How to Squat a Mall</h2>
      <ol class="help-plan">
        {PLAN.map(({ art, copy }) => (
          <li key={art}>
            <Scene name={art} class="help-art" />
            {copy}
          </li>
        ))}
      </ol>
      <div class="help-columns">
        <dl class="help-stuck">
          {STUCK.map(([problem, answer]) => (
            <div key={problem}>
              <dt>{problem}</dt>
              <dd>{answer}</dd>
            </div>
          ))}
        </dl>
        <dl class="help-controls">
          {(app.mobile ? TOUCH_CONTROLS : CONTROLS).map(([keys, action]) => (
            <div key={action}>
              <dt>{app.mobile ? keys[0] : keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div class="modal-choices">
        <button class="btn big" autoFocus onClick={() => dialog.current?.close()}>Got it</button>
      </div>
    </dialog>
  );
}
