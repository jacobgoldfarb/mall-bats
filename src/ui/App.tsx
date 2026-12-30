import { closeSheets } from './sheets';
import { PhoneHud } from './hud/PhoneHud';
import { pixelZoom } from '../render/iso';
import { options, rememberPreference } from '../platform/preferences';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import soundCredits from '../audio/credits.txt?raw';
import { app, HUD_SIZE, refresh, resetView, subscribe, toast } from '../app';
import { audio } from '../audio/audio';
import { newGame, openingTime } from '../game/create';
import { startDay } from '../game/time';
import { guideStep } from '../game/objectives';
import { GuideHand } from './GuideHand';
import { initLessons, setHints, suggestion } from './lessons';
import { closeCall } from '../game/security';
import { openingPrompt } from './opening';
import { analytics } from '../platform/analytics';
import { saveOnExit, firstEmptySlot, latestSlot, listSlots, loadGame, saveGame, replaceSave, slotContents,
  trackSave } from '../platform/saves';
import { PLAYER_BODIES } from '../game/defs';
import { execute } from '../game/commands';
import { ACHIEVEMENTS, clearFeedback } from '../game/ops';
import type { Difficulty, GameState } from '../game/state';
import { LAYOUT } from '../game/layout';
import { Badge, Scene } from './art';
import { Ending } from './ending';
import { CrewPhoto } from './CrewPhoto';
import { Help } from './help';
import { Portrait } from './widgets';
import { JobsMenu } from './jobs/JobsMenu';
import { DIFFICULTIES, SlotCard, LoadMenu, SaveProblem, showSaveError, exportSave } from './saves';
import { BuildPanel } from './panels/BuildPanel';
import { CrewPanel } from './panels/CrewPanel';
import { LogPanel } from './panels/LogPanel';
import { TopBar } from './hud/TopBar';
import { SuggestionCard, ObjectiveCard, MallNotices, NightWatch } from './hud/Notices';
import { BottomBar } from './hud/BottomBar';
import { Tooltip } from './hud/Tooltip';
import { StashCard, SelectedObject } from './hud/SelectedObject';
import { ModalView, LevelUpBanner, Toasts } from './hud/Feedback';

export function startGame(s: GameState, slot = app.slot, source: 'new' | 'load' = 'load') {
  trackSave(s, slot);
  clearFeedback(s, { keepAchievements: true });
  resetView();
  app.state = s;
  app.phoneView = null;
  app.phoneBuzz = null;
  app.slot = slot;
  initLessons(s, source === 'new');
  app.view.objectiveOpen = !s.flags.guideHidden;
  app.closeCall = closeCall(s)?.id ?? null;
  app.slowUntil = 0;
  app.manualSpeedInspectionId = null;
  app.advancing = false;
  app.levelUp = null;
  app.toasts = [];
  app.screen = 'game';
  app.menu = 'none';
  const guiding = !!guideStep(s);
  app.paused = !!s.flags.guidePaused || source === 'new' || (guiding && s.time === openingTime(startDay(s)));
  app.buildOpen = !guiding && !app.mobile && !s.flags.guidePaused;
  app.speed = 1;
  app.view.selectedCrew = s.crew[0]?.id ?? null;
  app.crewExpanded = guiding ? null : app.view.selectedCrew;
  app.renderer!.cam.zoom = pixelZoom(1.25, app.renderer!.dpr);
  app.renderer!.centerOn(LAYOUT.hatch.x + 4, LAYOUT.hatch.y + 3);
  if (app.mobile) {
    if (guiding) {
      // Fit the sleeping Bat and the far corner of the suggested deck.
      app.renderer!.cam.zoom = app.renderer!.width < 360 ? 1.25 : 1.5;
      app.renderer!.centerOn(LAYOUT.hatch.x + 1.5, LAYOUT.hatch.y + .5);
    } else app.renderer!.frameHome(s, 0);
  }
  if (app.closeCall !== null && s.flags.guidePaused === -1 && options.autoCamera) {
    const bat = s.crew.find((c) => c.id === app.closeCall)!;
    app.view.layer = 0;
    app.renderer!.centerOn(bat.x, bat.y);
  }
  analytics?.start(s, source);
  refresh();
}

function quitToTitle(menu: 'none' | 'newgame' = 'none') {
  if (app.state && !saveOnExit(app.state, app.slot)) return showSaveError();
  returnToTitle(menu);
}

function returnToTitle(menu: 'none' | 'newgame' = 'none') {
  analytics?.end('menu');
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

  return (
    <>
      <div style={{ display: app.sideways ? 'none' : 'contents' }}>
        {app.screen === 'title' ? <Title /> : <Game s={app.state!} />}
      </div>
      {app.sideways && (
        <div class="turn-phone">
          <b>Mall Bats</b>Turn your phone upright.
        </div>
      )}
    </>
  );
}

function Game({ s }: { s: GameState }) {
  const cue = suggestion(s, app);
  const prompt = cue || app.closeCall !== null || s.flags.guidePaused ? null : openingPrompt(s, app);
  const guideVisible = prompt && app.view.objectiveOpen && !s.over && !s.modals.length;
  const panelOpen = app.mobile
    && (app.sheet || app.phoneView || app.logOpen || app.selectedObj !== null || app.selectedStore !== undefined);
  const guidingMap = guideVisible && app.menu === 'none' && !app.view.hideUI && !panelOpen;
  const onMap = app.menu === 'none' && !app.view.hideUI;
  const target = onMap && !panelOpen ? cue?.target ?? (guidingMap ? prompt.target : null) : null;
  const pointing = cue && (onMap || app.menu === 'jobs' && !!cue.shift || app.menu === 'pause' && cue.control === 'menu');
  return (
    <>
      <div class="hud" hidden={app.view.hideUI && app.menu === 'none' && !s.modals.length && !s.over} style={{ zoom: app.hudSize / 100 }}
        inert={app.menu !== 'none' || !!s.over || s.modals.length > 0}
      >
        {app.mobile ? <PhoneHud s={s} target={target} /> : <TopBar s={s} target={target} />}
        <div class="center-stack">
          {!app.mobile && app.advancing && (
            <button class="btn small" onClick={() => (app.advancing = false, app.paused = true, refresh())}>
              32× · Stop<kbd>Space</kbd>
            </button>
          )}
          {app.selectedObj === 'stash' ? <StashCard /> : cue ? <SuggestionCard s={s} cue={cue} /> : <ObjectiveCard s={s} prompt={prompt} />}
          <MallNotices s={s} />
          <NightWatch s={s} />
          {!app.mobile && !prompt && app.paused && !s.modals.length && app.menu === 'none' && (
            <div class="paused-banner">
              PAUSED<kbd>Space</kbd>
            </div>
          )}
        </div>
        {!app.mobile && (
          <>
            <BuildPanel s={s} target={target} />
            <CrewPanel s={s} target={target} />
            <LogPanel s={s} />
            <BottomBar s={s} target={target} />
          </>
        )}
        <SelectedObject s={s} />
        {!app.mobile && !app.view.dragStart && app.menu === 'none' && !s.modals.length && <Tooltip s={s} />}
        {(!app.mobile || app.menu === 'none' && !s.modals.length) && (
          <>
            <Toasts />
            <LevelUpBanner s={s} />
          </>
        )}
      </div>
      {!s.over && <ModalView s={s} />}
      {s.over && (
        <Ending
          s={s}
          onKeepPlaying={() => {
            execute(s, { type: 'keepPlaying' });
            if (!saveGame(s, app.slot)) showSaveError();
            app.paused = false;
            refresh();
          }}
          onMenu={() => quitToTitle()}
          onNew={() => quitToTitle('newgame')}
        />
      )}
      {app.menu === 'pause' && <PauseMenu s={s} />}
      {app.menu === 'saveError' && <SaveProblem s={s} onDiscard={() => returnToTitle()} />}
      {app.menu === 'settings' && <Settings />}
      {app.menu === 'help' && <Help />}
      {app.menu === 'jobs' && <JobsMenu s={s} />}
      {(pointing || guidingMap || guideVisible && app.menu === 'jobs') && <GuideHand cue={cue} />}
    </>
  );
}

function Title() {
  const latest = latestSlot();
  return (
    <div class="title-screen" onClickCapture={() => audio.start()}>
      <div class="atrium-floor" aria-hidden="true" />
      <div class="title-card" inert={app.menu !== 'none'}>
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
          <button
            class={latest ? 'btn big ghost' : 'btn big'}
            onClick={() => {
              app.menu = 'newgame';
              refresh();
            }}
          >
            New Game
          </button>
          <button
            class="btn big ghost"
            onClick={() => {
              app.menu = 'load';
              refresh();
            }}
          >
            Load Game
          </button>
          <button class="btn big ghost" onClick={() => ((app.menu = 'help'), refresh())}>
            How to Play
          </button>
          {window.desktop && (
            <button class="btn big ghost" onClick={() => window.desktop!.quit()}>
              Quit
            </button>
          )}
        </div>
        <div class="menu-links">
          <button onClick={() => ((app.menu = 'settings'), refresh())}>Settings</button>
          <button onClick={() => ((app.menu = 'credits'), refresh())}>Credits</button>
        </div>
        <div class="title-foot">♪ now playing: muzak_final_FINAL(2).mid</div>
      </div>
      <Toasts />
      {app.menu === 'newgame' && <NewGame />}
      {app.menu === 'load' && <LoadMenu onLoad={startGame} />}
      {app.menu === 'settings' && <Settings />}
      {app.menu === 'credits' && <Credits />}
      {app.menu === 'help' && <Help />}
    </div>
  );
}

type PlayerBody = (typeof PLAYER_BODIES)[number];

function NewGame() {
  const [body, setBody] = useState<PlayerBody>(PLAYER_BODIES[0]);
  const [name, setName] = useState<string>(body.name);
  const [diff, setDiff] = useState<Difficulty>('normal');
  const slots = listSlots();
  const [slot, setSlot] = useState(firstEmptySlot);
  const [expected, setExpected] = useState<string | null | undefined>(null);
  const taken = slot === null ? null : slots[slot - 1];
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
            {slots.map((info, i) => (
              <SlotCard slot={i + 1} info={info} on={slot === i + 1} onClick={() => {
                setSlot(i + 1);
                setExpected(slotContents(i + 1));
              }} />
            ))}
          </div>
          <small class="slot-warn">
            {slot === null ? 'Choose a save to replace.' : taken ? `Starting here replaces ${taken.name}'s game.` : '\u00a0'}
          </small>
        </div>
        <div class="modal-choices">
          <button class="btn big ghost" onClick={() => ((app.menu = 'none'), refresh())}>
            Back
          </button>
          <button
            class={taken ? 'btn big danger' : 'btn big'}
            disabled={slot === null}
            onClick={() => {
              if (slot === null) return;
              const s = newGame({ name: name.trim() || body.name, sprite: body.sprite }, diff);
              if (!replaceSave(s, slot, expected)) {
                const changed = slotContents(slot);
                if (changed !== undefined && changed !== expected) {
                  setSlot(null);
                  toast('That slot changed. Choose a save slot.', 'bad', 4500);
                  return;
                }
                toast("Couldn't save. Check storage space and permissions.", 'bad', 4500);
                return;
              }
              startGame(s, slot, 'new');
            }}
          >
            {taken ? 'Replace and start' : 'Start'}
          </button>
        </div>
      </div>
    </div>
  );
}

function PauseMenu({ s }: { s: GameState }) {
  const achievements = Object.entries(ACHIEVEMENTS);
  const earned = achievements.filter(([id]) => s.achievements.includes(id)).length;
  return (
    <div class="modal-wrap">
      <div class="modal panel pause">
        <h2>Paused</h2>
        <div class="title-buttons">
          <button class="btn big" onClick={() => ((app.menu = 'none'), refresh())}>
            Resume
          </button>
          {app.mobile && !app.view.build && !app.view.demolish && !app.view.knock && (
            <button data-lesson="view" class="btn big ghost" onClick={() => {
              closeSheets();
              app.menu = 'none';
              app.sheet = 'view';
              refresh();
            }}>
              View
            </button>
          )}
          <button
            class="btn big ghost"
            onClick={() => {
              app.menu = 'none';
              if (saveGame(s, app.slot)) toast(`Saved to Slot ${app.slot}`, 'good', 2000);
              else showSaveError();
            }}
          >
            Save
          </button>
          <button class="btn big ghost" onClick={() => exportSave(s)}>Export save</button>
          <button class="btn big ghost" onClick={() => quitToTitle()}>
            Save & Quit to Title
          </button>
          {window.desktop && (
            <button
              class="btn big ghost"
              onClick={() => {
                if (saveGame(s, app.slot)) window.desktop!.quit();
                else showSaveError();
              }}
            >
              Save & Quit Game
            </button>
          )}
        </div>
        <div class="menu-links">
          <button onClick={() => ((app.menu = 'help'), refresh())}>How to Play</button>
          <button onClick={() => ((app.menu = 'settings'), refresh())}>Settings</button>
          <CrewPhoto s={s} />
        </div>
        <details class="pause-achievements">
          <summary>Achievements ({earned}/{achievements.length})</summary>
          <div class="achievements">
            {achievements.map(([id, a]) => (
              <i class={s.achievements.includes(id) ? '' : 'locked'} title={a.desc}>
                <Badge id={id} /> {a.name}
              </i>
            ))}
          </div>
        </details>
      </div>
    </div>
  );
}

function setHudSize(size: number) {
  app.hudSize = size;
  rememberPreference('hudSize', String(size));
  document.documentElement.style.setProperty('--menu-scale', String(size / 100));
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
      }} onClose={() => ((app.menu = 'none'), refresh())}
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
  const option = (key: keyof typeof options, label: string) => (
    <label class="option">
      <input type="checkbox" checked={options[key]} onChange={(e) => {
        options[key] = e.currentTarget.checked;
        rememberPreference(key, String(options[key]));
        document.documentElement.classList.toggle('low-motion', !options.effects);
        refresh();
      }} />
      {label}
    </label>
  );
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
          rememberPreference('audio', JSON.stringify(v));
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
              Interface size <b>{app.hudSize}%</b>
            </span>
            <input type="range" aria-label="Interface size" aria-valuetext={app.hudSize + '%'} min={HUD_SIZE.min} max={HUD_SIZE.max}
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
        <div class="options">
          {option('pauseOnBlur', 'Pause when I switch windows')}
          {option('autoCamera', 'Follow solo night trips and inspections')}
          {option('effects', 'Screen effects')}
          {app.state && (
            <label class="field">
              <input type="checkbox" checked={app.view.objectiveOpen} onChange={() => {
                setHints(app.state!, app, !app.view.objectiveOpen);
                refresh();
              }} />Hints and first-time pauses
            </label>
          )}
        </div>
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
