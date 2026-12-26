import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import soundCredits from '../audio/credits.txt?raw';
import { app, HUD_SIZE, refresh, resetView, subscribe, toast } from '../app';
import { audio } from '../audio/audio';
import { newGame } from '../game/create';
import { type SlotInfo, saveOnExit, firstEmptySlot, hasSave, latestSlot, listSlots, loadGame, saveGame } from '../platform/saves';
import { PLAYER_BODIES } from '../game/defs';
import { execute } from '../game/commands';
import { ACHIEVEMENTS, clearFeedback } from '../game/ops';
import type { Difficulty, GameState } from '../game/state';
import { LAYOUT } from '../game/layout';
import { Badge, Scene } from './art';
import { Ending } from './ending';
import { Icon } from './icons';
import { Portrait } from './widgets';
import { JobsMenu } from './jobs';
import { DIFFICULTIES, SlotCard, SlotMenu } from './saves';
import { NightWatch, BottomBar, BuildPanel, CrewPanel, MallNotices, LevelUpBanner, LogPanel, ModalView, ObjectiveCard, SelectedObject,
  Toasts, Tooltip, TopBar } from './hud';

export function startGame(s: GameState, slot = app.slot) {
  clearFeedback(s);
  resetView();
  app.state = s;
  app.phoneView = null;
  app.phoneBuzzUntil = 0;
  app.slot = slot;
  app.closeCall = null;
  app.closeUntil = 0;
  app.slowUntil = 0;
  app.advancing = false;
  app.levelUp = null;
  app.toasts = [];
  app.screen = 'game';
  app.menu = 'none';
  app.paused = false;
  app.speed = 1;
  app.view.selectedCrew = s.crew[0]?.id ?? null;
  app.crewExpanded = s.crew[0]?.id ?? null;
  app.renderer!.cam.zoom = 1.25;
  app.renderer!.centerOn(LAYOUT.hatch.x + 4, LAYOUT.hatch.y + 3);
  refresh();
}

function quitToTitle(menu: 'none' | 'newgame' = 'none') {
  if (app.state && !saveOnExit(app.state, app.slot)) {
    toast("Couldn't save. Try another slot or free up storage.", 'bad', 4500);
    return;
  }
  resetView();
  app.toasts = [];
  app.screen = 'title';
  app.state = null;
  app.menu = menu;
  refresh();
}

export function App() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const un = subscribe(() => setTick((t) => t + 1));
    const id = setInterval(() => setTick((t) => t + 1), 150);
    return () => {
      un();
      clearInterval(id);
    };
  }, []);

  if (app.screen === 'title') return <Title />;
  const s = app.state!;
  return (
    <>
      <div class="hud" style={{ zoom: app.hudSize / 100 }}>
        <TopBar s={s} />
        <div class="center-stack">
          {app.advancing && (
            <button class="btn small" onClick={() => (app.advancing = false, app.paused = true, refresh())}>
              32× · Stop<kbd>Space</kbd>
            </button>
          )}
          <ObjectiveCard s={s} />
          <MallNotices s={s} />
          <NightWatch s={s} />
          {app.paused && !s.modals.length && app.menu === 'none' && (
            <div class="paused-banner">
              PAUSED<kbd>Space</kbd>
            </div>
          )}
        </div>
        <BuildPanel s={s} />
        <CrewPanel s={s} />
        <LogPanel s={s} />
        <BottomBar s={s} />
        <SelectedObject s={s} />
        {!app.view.dragStart && app.menu === 'none' && !s.modals.length && <Tooltip s={s} />}
        <Toasts />
        <LevelUpBanner s={s} />
      </div>
      {!s.over && <ModalView s={s} />}
      {s.over && (
        <Ending
          s={s}
          onKeepPlaying={() => {
            execute(s, { type: 'keepPlaying' });
            if (!saveGame(s, app.slot)) toast("Couldn't save. Try another slot or free up storage.", 'bad', 4500);
            app.paused = false;
            refresh();
          }}
          onMenu={() => quitToTitle()}
          onNew={() => quitToTitle('newgame')}
        />
      )}
      {app.menu === 'pause' && <PauseMenu s={s} />}
      {app.menu === 'settings' && <Settings />}
      {app.menu === 'credits' && <Credits />}
      {app.menu === 'help' && <Help />}
      {app.menu === 'jobs' && <JobsMenu s={s} />}
      {app.menu === 'save' && <SlotMenu mode="save" s={s} />}
    </>
  );
}

function Title() {
  const latest = latestSlot();
  return (
    <div class="title-screen" onClickCapture={() => audio.start()}>
      <div class="vapor-grid" />
      <div class="title-card">
        <h1 class="title-logo">
          MALL
          <br />
          BATS
        </h1>
        <div class="title-tag">Live in the ceiling. Buy the mall.</div>
        <div class="title-buttons">
          {latest && (
            <button
              class="btn big"
              onClick={() => {
                const s = loadGame(latest.slot);
                if (s) startGame(s, latest.slot);
                else toast("That save couldn't be read.", 'bad', 3000);
              }}
            >
              Continue
            </button>
          )}
          {hasSave() && (
            <button
              class="btn big"
              onClick={() => {
                app.menu = 'load';
                refresh();
              }}
            >
              Load Game
            </button>
          )}
          <button
            class="btn big"
            onClick={() => {
              app.menu = 'newgame';
              refresh();
            }}
          >
            New Game
          </button>
          <button class="btn big" onClick={() => ((app.menu = 'help'), refresh())}>
            How to Play
          </button>
          <button class="btn big" onClick={() => ((app.menu = 'settings'), refresh())}>
            Settings
          </button>
          <button class="btn big" onClick={() => ((app.menu = 'credits'), refresh())}>
            Credits
          </button>
          {window.desktop && (
            <button class="btn big" onClick={() => window.desktop!.quit()}>
              Quit
            </button>
          )}
        </div>
        <div class="title-foot">♪ now playing: muzak_final_FINAL(2).mid</div>
      </div>
      <Toasts />
      {app.menu === 'newgame' && <NewGame />}
      {app.menu === 'load' && <SlotMenu mode="load" onLoad={(s, slot) => startGame(s, slot)} />}
      {app.menu === 'settings' && <Settings />}
      {app.menu === 'credits' && <Credits />}
      {app.menu === 'help' && <Help />}
    </div>
  );
}

type PlayerBody = (typeof PLAYER_BODIES)[number];

function oldestSlot(slots: (SlotInfo | null)[]): number {
  let best = 0;
  slots.forEach((info, i) => {
    if (info && info.savedAt < (slots[best]?.savedAt ?? Infinity)) best = i;
  });
  return best + 1;
}

function NewGame() {
  const [body, setBody] = useState<PlayerBody>(PLAYER_BODIES[0]);
  const [name, setName] = useState<string>(body.name);
  const [diff, setDiff] = useState<Difficulty>('normal');
  const slots = listSlots();
  const [slot, setSlot] = useState<number>(() => firstEmptySlot() ?? oldestSlot(slots));
  const taken = slots[slot - 1];
  const pickBody = (next: PlayerBody) => {
    if (PLAYER_BODIES.some((b) => b.name === name.trim())) setName(next.name);
    setBody(next);
  };
  return (
    <div class="modal-wrap">
      <div class="modal panel newgame">
        <h2>New Game</h2>
        <div class="who">
          <div class="bodies">
            {PLAYER_BODIES.map((b) => (
              <button aria-pressed={body.id === b.id} class={`body ${body.id === b.id ? 'on' : ''}`} onClick={() => pickBody(b)}
                title={b.name}
              >
                <Portrait sprite={b.sprite} size={58} bg={body.id === b.id ? '#8a2a6a' : '#2a1d3a'} />
              </button>
            ))}
          </div>
          <label class="field">
            <span>Your name</span>
            <input value={name} maxLength={14} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          </label>
        </div>
        <div class="diffs">
          {DIFFICULTIES.map((d) => (
            <button aria-pressed={diff === d.id} class={`diff ${diff === d.id ? 'on' : ''}`} onClick={() => setDiff(d.id)}>
              <b>{d.name}</b>
              <small>{d.desc}</small>
            </button>
          ))}
        </div>
        <div class="field slot-field">
          <span>Save slot</span>
          <div class="slots compact">
            {slots.map((info, i) => <SlotCard slot={i + 1} info={info} on={slot === i + 1} onClick={() => setSlot(i + 1)} />)}
          </div>
          <small class="slot-warn">{taken ? `Starting here erases ${taken.name}'s game.` : '\u00a0'}</small>
        </div>
        <div class="modal-choices">
          <button
            class={taken ? 'btn big danger' : 'btn big'}
            onClick={() => {
              const s = newGame({ name: name.trim() || body.name, sprite: body.sprite }, diff);
              if (!saveGame(s, slot)) {
                toast("Couldn't save. Try another slot or free up storage.", 'bad', 4500);
                return;
              }
              startGame(s, slot);
            }}
          >
            {taken ? 'Erase and start' : 'Start'}
          </button>
          <button class="btn big" onClick={() => ((app.menu = 'none'), refresh())}>
            Back
          </button>
        </div>
      </div>
    </div>
  );
}

function PauseMenu({ s }: { s: GameState }) {
  return (
    <div class="modal-wrap">
      <div class="modal panel pause">
        <h2>Paused</h2>
        <div class="title-buttons">
          <button class="btn big" onClick={() => ((app.menu = 'none'), refresh())}>
            Resume
          </button>
          <button
            class="btn big"
            onClick={() => {
              app.menu = 'none';
              if (saveGame(s, app.slot)) toast(`Saved to Slot ${app.slot}`, 'good', 2000);
              else toast("Couldn't save. Storage is full.", 'bad', 3500);
            }}
          >
            Save
          </button>
          <button class="btn big" onClick={() => ((app.menu = 'save'), refresh())}>
            Save to Slot…
          </button>
          <button class="btn big" onClick={() => ((app.menu = 'help'), refresh())}>
            How to Play
          </button>
          <button class="btn big" onClick={() => ((app.menu = 'settings'), refresh())}>
            Settings
          </button>
          <button class="btn big" onClick={() => ((app.menu = 'credits'), refresh())}>
            Credits
          </button>
          <button class="btn big" onClick={() => quitToTitle()}>
            Save & Quit to Title
          </button>
          {window.desktop && (
            <button
              class="btn big"
              onClick={() => {
                if (saveGame(s, app.slot)) window.desktop!.quit();
                else toast("Couldn't save. Try another slot or free up storage.", 'bad', 4500);
              }}
            >
              Save & Quit Game
            </button>
          )}
        </div>
        {s.achievements.length > 0 && (
          <div class="achievements">
            {Object.entries(ACHIEVEMENTS).map(([id, a]) => (
              <i class={s.achievements.includes(id) ? '' : 'locked'} title={a.desc}>
                <Badge id={id} /> {a.name}
              </i>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function setHudSize(size: number) {
  app.hudSize = size;
  localStorage.setItem('dropceiling.hudSize', String(size));
  refresh();
}

function Credits() {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} class="modal panel credits" aria-labelledby="credits-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.stopPropagation();
      }} onClose={() => ((app.menu = app.screen === 'game' ? 'pause' : 'none'), refresh())}
    >
      <div class="story">
        <Scene name="atrium" class="credits-art" />
      </div>
      <h2 id="credits-title">Credits</h2>
      <dl>
        <dt>Created by</dt>
        <dd>Jacob Goldfarb</dd>
        <dt>Sprites</dt>
        <dd>PixelLab</dd>
        <dt>Fonts</dt>
        <dd>Jersey 10, Pixelify Sans, VT323</dd>
      </dl>
      <details class="sound-credits">
        <summary>Sound &amp; music credits</summary>
        <div tabIndex={0}>{soundCredits}</div>
      </details>
      <div class="credits-links">
        <a href="https://github.com/jacobgoldfarb/mall-bats/issues" target="_blank" rel="noopener noreferrer">Feedback on GitHub ↗</a>
        <a href="https://www.reddit.com/r/mallbats/" target="_blank" rel="noopener noreferrer">r/mallbats ↗</a>
      </div>
      <div class="modal-choices">
        <button class="btn big" autoFocus onClick={() => dialog.current?.close()}>Done</button>
      </div>
    </dialog>
  );
}

function Settings() {
  const v = audio.volume;
  const slider = (label: string, key: keyof typeof v) => (
    <label class="field">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={v[key]}
        onInput={(e) => {
          v[key] = Number((e.target as HTMLInputElement).value);
          audio.applyVolume();
          localStorage.setItem('dropceiling.audio', JSON.stringify(v));
          refresh();
        }}
      />
    </label>
  );
  return (
    <div class="modal-wrap">
      <div class="modal panel settings">
        <h2>Settings</h2>
        <div class="hud-size">
          <label class="field">
            <span>
              HUD size <b>{app.hudSize}%</b>
            </span>
            <input type="range" aria-label="HUD size" aria-valuetext={app.hudSize + '%'} min={HUD_SIZE.min} max={HUD_SIZE.max}
              step={HUD_SIZE.step} value={app.hudSize} onInput={(e) => setHudSize(e.currentTarget.valueAsNumber)}
            />
          </label>
          <button class="btn small ghost" disabled={app.hudSize === HUD_SIZE.default} onClick={() => setHudSize(HUD_SIZE.default)}>
            Reset
          </button>
        </div>
        {slider('Master volume', 'master')}
        {slider('Muzak', 'music')}
        {slider('Sound effects', 'sfx')}
        <label class="field check">
          <input
            type="checkbox"
            checked={app.watchDale}
            onChange={(e) => {
              app.watchDale = (e.target as HTMLInputElement).checked;
              localStorage.setItem('dropceiling.watchDale', app.watchDale ? '1' : '0');
              refresh();
            }}
          />
          <span>Show Dale when he opens the ceiling</span>
        </label>
        <label class="field check">
          <input type="checkbox" checked={app.autoSlow} onChange={(e) => {
            app.autoSlow = (e.target as HTMLInputElement).checked;
            app.slowUntil = 0;
            localStorage.setItem('dropceiling.slow', app.autoSlow ? '1' : '0');
            refresh();
          }} />
          <span>Slow down for Dale and the first close call each night</span>
        </label>
        {window.desktop && (
          <button class="btn" onClick={() => window.desktop!.toggleFullscreen()}>
            Toggle fullscreen
          </button>
        )}
        <div class="modal-choices">
          <button class="btn big" onClick={() => ((app.menu = app.screen === 'game' ? 'pause' : 'none'), refresh())}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function Help() {
  return (
    <div class="modal-wrap">
      <div class="modal panel help">
        <h2>How to Squat a Mall</h2>
        <div class="help-grid">
          <section>
            <h4>
              <Icon name="art.intro" /> The Ceiling
            </h4>
            <p>
              Your kingdom lives above the drop ceiling. Lay <b>plywood</b> out from the hatch in the Service Corridor, then move in.{' '}
              <b>Tab</b> flips between the ceiling and the mall.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="leisure" /> Noise & Smell
            </h4>
            <p>
              The <b>Noise</b> and <b>Smell</b> overlays show what reaches the stores below.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="art.gary" /> Inspections
            </h4>
            <p>
              Night shift texts you when a ceiling check is booked. The Bats hide on their own, but Dale can still spot a bed from his
              ladder. Police can tear up your home.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="food" /> Food & Mood
            </h4>
            <p>
              The Bats eat together at <b>8 AM and 8 PM</b>. A missed meal tanks the crew’s Mood until everybody eats.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="rank" /> Levels
            </h4>
            <p>
              The level meter shows upcoming jobs and gear.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="sets" /> Furniture Sets
            </h4>
            <p>
              Some furniture is better together. Check the <b>Sets</b> tab for the recipes.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="mall" /> Mall Floor
            </h4>
            <p>
              A Bat carries floor gear from the <b>Hide</b> tab down to the mall. Guards can spot them on the way.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="power" /> Power Bills
            </h4>
            <p>
              Each Power Splice runs up the bill downstairs. The electrician checks the bills on Mondays.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="work" /> Jobs
            </h4>
            <p>
              Give each Bat a day and night job on the <b>Job Board</b> (J). At 100 Heat, Officer Dana makes an arrest.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="alert" /> Suspicion
            </h4>
            <p>
              Security thinks someone lives upstairs. At <b>100%</b> Suspicion, the Bats are evicted.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="cash" /> The Goal
            </h4>
            <p>
              Northgate Mall goes to auction at noon on <b>Dec 31, 2004</b>. Have more <b>cash</b> than the developer bids.
            </p>
          </section>
          <section>
            <h4>
              <Icon name="phone" /> Cellphone
            </h4>
            <p>
              Press <b>P</b> to read your texts. Choose <b>Reply</b> to meet someone at the ladder. <b>History</b>{' '}
              keeps older texts and PA announcements.
            </p>
          </section>
          <section>
            <h4>Controls</h4>
            <p>
              Right-drag or WASD to pan · Wheel to zoom · Space to pause · 1/2/3 for speed · P Phone · B Build · Delete or Backspace to
              remove · M Move · R Rotate or change carpet colour · K Knock to lure guards · G All home · O cycle overlays · X toggle x-ray
              (or hold Alt) · Esc for the menu
            </p>
          </section>
        </div>
        <div class="modal-choices">
          <button class="btn big" onClick={() => ((app.menu = app.screen === 'game' ? 'pause' : 'none'), refresh())}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
