import { exposedStash } from './game/homeDetails';
import { options, preference } from './platform/preferences';
import { runtime } from './game/engine/runtime';
import { inject } from '@vercel/analytics';
import { render } from 'preact';

import { app, ceilingInspection, currentSpeed, followBat, rosterMember, selectBuild, selectObject, LEVEL_UP_MS, MINUTES_PER_SECOND, refresh,
  toast } from './app';
import { audio } from './audio/audio';
import { TITLE, gameScene } from './audio/score';
import { newGame } from './game/create';
import { analytics, installUmami } from './platform/analytics';
import { firstEmptySlot, loadGame, saveGame, slotChanged } from './platform/saves';
import { showSaveError } from './ui/saves';
import { auctionBid, ACHIEVEMENTS, clearFeedback } from './game/ops';
import { placeObject, tick } from './game/sim';
import { closeCall } from './game/security';
import { courtSound } from './game/retail';
import { scheduleInspection } from './game/inspect';
import type { GameState } from './game/state';
import { AUCTION_DAY, dayOf, phaseAt } from './game/time';
import { LAYOUT } from './game/layout';
import { attachInput, updateKeyboardPan } from './input/attachInput';
import { BODY_FONT, DISPLAY_FONT } from './render/draw';
import { pixelZoom } from './render/iso';
import { Renderer } from './render/renderer';
import { loadSprites } from './render/sprites';
import { App, startGame } from './ui/App';
import { advanceWithWarnings } from './ui/lessons';
import { phoneFeedback } from './ui/panels/phoneFeedback';
import '@fontsource/jersey-10/latin-400.css';
import '@fontsource/vt323/latin-400.css';
import './ui/styles.css';
import './ui/jobs/jobs.css';
import './ui/mobile.css';
import './ui/panels/phone.css';

if (location.protocol === 'https:') {
  inject();
  installUmami({ gameplay: !__DEV_TOOLS__ });
}

document.documentElement.style.setProperty('--menu-scale', String(app.hudSize / 100));
document.documentElement.classList.toggle('low-motion', !options.effects);
await Promise.all([
  loadSprites(),
  Promise.allSettled([document.fonts.load(`600 10px ${BODY_FONT}`), document.fonts.load(`20px ${DISPLAY_FONT}`)]),
]);
const canvas = document.getElementById('world') as HTMLCanvasElement;
const renderer = new Renderer(canvas);
app.renderer = renderer;
attachInput(canvas);
if (import.meta.env.DEV) Object.assign(window, { __app: app, __dev: { newGame, placeObject, startGame, tick, scheduleInspection } });
import.meta.hot?.dispose(() => location.reload());
if (__DEV_TOOLS__) import('./dev/mount').then((m) => m.mountDevTools());

const savedAudio = preference('audio');
if (savedAudio) {
  try {
    const saved = JSON.parse(savedAudio);
    for (const channel of ['master', 'music', 'sfx'] as const) {
      if (Number.isFinite(saved[channel])) audio.volume[channel] = Math.min(1, Math.max(0, saved[channel]));
    }
  } catch {}
}

function makeDemo() {
  const s = newGame({ name: 'Demo' }, 'normal', 2004);
  s.modals = [];
  s.cash = 1e6;
  s.time = 14 * 60;
  for (let x = 8; x <= 40; x++) for (const y of [2, 3]) placeObject(s, 'deck', x, y);
  for (let y = 4; y <= 9; y++) for (const x of [32, 33, 35, 36, 11, 12]) placeObject(s, 'deck', x, y);
  const items: [Parameters<typeof placeObject>[1], number, number][] = [
    ['splice', 33, 6],
    ['tv', 32, 6],
    ['lava_lamp', 35, 6],
    ['futon', 33, 8],
    ['lamp', 12, 5],
    ['splice', 12, 6],
    ['sleeping_bag', 11, 7],
    ['xmas', 20, 2],
    ['splice', 21, 3],
    ['hot_plate', 26, 3],
    ['arcade', 36, 5],
    ['raccoon', 30, 3],
  ];
  for (const [t, x, y] of items) placeObject(s, t, x, y);
  return s;
}

function watchNight(s: GameState, now: number) {
  const danger = closeCall(s);
  app.closeCall = danger?.id ?? null;
  if (danger?.state !== 'fleeing') app.slowUntil = 0;
  const day = dayOf(s.time - 360);
  if (danger?.state === 'fleeing' && app.speed > 1 && s.flags.slowNight !== day && !app.view.dragStart) {
    s.flags.slowNight = day;
    app.slowUntil = now + 4000;
  }
}

let last = performance.now();
let titleT = 0;
let animationClock = 0;

function isRunning(s: GameState) {
  return !backgrounded && !app.sideways && !app.paused && app.menu === 'none' && !s.modals.length && !s.over;
}

function cameraIsFree(s: GameState) {
  const { build, demolish, knock, dragStart } = app.view;
  if (app.view.hideUI || app.selectedStore !== undefined || app.view.overlay !== 'none' || app.view.xray) return false;
  if (build || demolish || knock || dragStart || app.selectedObj !== null || app.follow !== null) return false;
  return !app.sheet && !(app.mobile && app.buildOpen) && !s.modals.length && !app.report && !app.auctionOpen && !app.phoneView
    && !app.logOpen;
}

function updateFollow(s: GameState, dt: number) {
  if (!app.follow) return;
  const { target, mode } = app.follow;
  const c = rosterMember(s, target);
  if (!c) {
    app.follow = null;
    return;
  }
  app.view.layer = c.layer;
  if (mode === 'trip' && c.layer === 1) app.follow = null;
  const p = renderer.worldToScreen(c.x, c.y);
  const smooth = 1 - Math.exp(-9 * dt);
  renderer.cam.x += (innerWidth / 2 - p.x) * smooth;
  renderer.cam.y += (innerHeight / 2 - p.y) * smooth;
}

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  renderer.trackFrame(dt);
  const panning = updateKeyboardPan(dt);

  if (app.screen === 'title') {
    audio.setScene(TITLE);
    // Nobody can answer a story prompt in the title screen demo.
    if (!app.demo || app.demo.over || app.demo.modals.length) app.demo = makeDemo();
    titleT += dt;
    tick(app.demo, dt * MINUTES_PER_SECOND * 2);
    app.demo.suspicion = 0;
    renderer.cam.zoom = pixelZoom(1.15, renderer.dpr);
    if (options.effects) renderer.centerOn(24 + Math.sin(titleT * 0.05) * 9, 8 + Math.cos(titleT * 0.04) * 3);
    else renderer.centerOn(24, 10);
    renderer.draw(app.demo, { ...app.view, layer: !options.effects || Math.floor(titleT / 14) % 2 === 0 ? 0 : 1, hover: null, build: null,
      demolish: false, knock: false, overlay: 'none', selectedCrew: null }, now / 33, true, options.effects);
    clearFeedback(app.demo);
  } else if (app.state) {
    const s = app.state;
    const feedback = runtime(s);
    const { achievementQueue, levelUpQueue, momentQueue, noticeQueue, sfxQueue } = feedback;
    const startDay = s.lastDay;
    const running = isRunning(s);
    if (!running || app.view.build || app.view.knock || app.view.demolish) app.advancing = false;
    if (running) {
      delete s.flags.guidePaused;
      const advance = (minutes: number) => {
        if (advanceWithWarnings(s, app, minutes, !panning && !document.hidden, options.autoCamera)) refresh();
      };
      const solo = s.crew.length === 1 ? s.crew[0] : undefined;
      const upstairs = solo?.layer === 1;
      const previousInspection = ceilingInspection(s);
      if (app.advancing) {
        const tip = s.score;
        const visitors = s.ladder.length;
        const startDate = dayOf(s.time);
        let left = dt * MINUTES_PER_SECOND * 32;
        while (left > 0) {
          const step = Math.min(left, 1);
          advance(step);
          left -= step;
          watchNight(s, now);
          if (app.paused || s.over || s.modals.length || ceilingInspection(s) || s.inspections.some((i) => i.kind === 'sweep')
            || noticeQueue.length
            || app.closeCall !== null
            || (s.score && s.score !== tip) || s.ladder.length > visitors
            || Math.floor(s.cash) <= auctionBid(s) || s.crew.some((c) => c.state === 'fleeing')
            || (dayOf(s.time) !== startDate && dayOf(s.time) === AUCTION_DAY))
          {
            app.advancing = false;
            app.paused = !s.over && !s.modals.length;
            refresh();
            break;
          }
        }
      } else {
        const before = s.time;
        advance(dt * MINUTES_PER_SECOND * currentSpeed(s, now));
        if (app.view.layer === 0 && phaseAt(s.time) === 'open' && !((s.flags.blackoutUntil ?? 0) > s.time)) {
          for (const n of s.npcs) {
            const sound = courtSound(n, s.time - before);
            if (!sound) continue;
            const p = renderer.worldToScreen(n.x, n.y);
            const distance = Math.hypot(p.x / innerWidth - 0.5, p.y / innerHeight - 0.5);
            audio.court(sound, Math.min(1, (0.6 - distance) * 2.5) * Math.min(1, renderer.cam.zoom));
          }
        }
        watchNight(s, now);
      }
      const visit = ceilingInspection(s);
      if (options.autoCamera && visit && visit !== previousInspection && !panning && cameraIsFree(s)) {
        app.view.layer = 1;
        renderer.centerOn(visit.x + 0.5, visit.y + 0.5);
      }
      if (options.autoCamera && upstairs && solo?.layer === 0 && solo.state === 'toWork' && phaseAt(s.time) === 'night'
        && app.view.layer === 1 && !visit && !panning && !app.advancing && cameraIsFree(s)) followBat(solo, 'trip');
      animationClock += (dt * 1000) / 33;
    }
    analytics?.frame(running);
    if (app.view.selectedCrew !== null && !rosterMember(s, app.view.selectedCrew)) {
      app.view.selectedCrew = null;
    }
    if (app.crewExpanded !== null && !rosterMember(s, app.crewExpanded)) {
      app.crewExpanded = null;
    }
    updateFollow(s, dt);
    // An inspection or expiry can remove an object while its tool is open.
    if (app.view.moving !== null && !s.objects.some((o) => o.id === app.view.moving)) selectBuild(null);
    if (app.selectedObj === 'stash') {
      if (app.view.layer !== 1 || app.view.build || app.view.demolish || app.view.knock || exposedStash(s) === undefined)
        selectObject(null);
    } else if (app.selectedObj !== null && !s.objects.some((o) => o.id === app.selectedObj)) selectObject(null);
    renderer.clampCamera();
    renderer.draw(s, app.view, animationClock, isRunning(s), options.effects);

    phoneFeedback(s, now, isRunning(s), !!panning);
    while (sfxQueue.length) audio.play(sfxQueue.shift()!);
    while (noticeQueue.length) toast(noticeQueue.shift()!, 'bad', 4500);
    if (levelUpQueue.length && !s.modals.length) {
      app.levelUp = { level: Math.max(...levelUpQueue), until: performance.now() + LEVEL_UP_MS };
      levelUpQueue.length = 0;
      refresh();
    }
    if (momentQueue.length && !s.over && !s.modals.length && app.menu === 'none' && !app.toasts.some((t) => t.moment && t.until > now)) {
      const m = momentQueue.shift()!;
      const duration = m.art === 'crackdown' || m.art === 'complaint' ? 6000 : 4200;
      toast(m.title, 'info', duration, { moment: m });
    }
    while (achievementQueue.length && (!s.modals.length || s.over)) {
      const id = achievementQueue.shift()!;
      toast(`Achievement: ${ACHIEVEMENTS[id]?.name ?? id}`, 'achievement', 4500, { badge: id });
      window.desktop?.unlockAchievement(id);
    }
    // A story prompt may have paused the game during this tick.
    const paused = !isRunning(s);
    audio.setScene(gameScene(s, app.view.layer === 1), paused);
    if (!paused) audio.environment(s, renderer, animationClock);
    if (s.lastDay !== startDay && !s.over && !saveGame(s, app.slot)) {
      showSaveError();
    }
  }
  requestAnimationFrame(frame);
}

function applyUiScale() {
  const phone = !window.desktop
    && (innerWidth <= 600 || (matchMedia('(pointer: coarse)').matches && innerHeight <= 600 && innerWidth <= 1100));
  if (phone !== app.mobile) {
    app.mobile = phone;
    app.sheet = undefined;
    app.buildOpen = false;
    app.view.dragStart = null;
    app.aim = undefined;
    app.view.hoverScreen = null;
  }
  app.sideways = phone && innerWidth > innerHeight && matchMedia('(orientation: landscape)').matches;
  document.documentElement.classList.toggle('mobile', phone);
  const scale = phone ? 1 : Math.max(0.62, Math.min(1.25, Math.min(window.innerWidth / 1560, window.innerHeight / 900)));
  document.documentElement.style.setProperty('--ui-scale', String(scale));
  app.uiScale = scale;
}

window.addEventListener('resize', () => {
  renderer.resize();
  applyUiScale();
  refresh();
});
applyUiScale();
window.addEventListener('storage', () => {
  if (app.state && slotChanged(app.state, app.slot)) showSaveError();
});
// A phone may discard a hidden tab before unload. Keep draft selections out of the save.
let backgrounded = false;
function checkpoint() {
  if (!app.state || app.state.over) return;
  if (!saveGame(app.state, app.slot)) showSaveError();
}
function hidePhone() {
  if (!app.mobile || backgrounded) return;
  backgrounded = true;
  app.advancing = false;
  if (options.pauseOnBlur && app.menu === 'none') app.paused = true;
  void audio.ctx?.suspend();
  checkpoint();
}
function showPhone() {
  if (!backgrounded || document.hidden) return;
  backgrounded = false;
  last = performance.now();
  void audio.ctx?.resume();
  refresh();
}
document.addEventListener('visibilitychange', () => document.hidden ? hidePhone() : showPhone());
window.addEventListener('pagehide', hidePhone);
window.addEventListener('pageshow', showPhone);
window.addEventListener('beforeunload', () => {
  if (!app.mobile) checkpoint();
});

render(<App />, document.getElementById('ui')!);
document.getElementById('startup')?.remove();
renderer.centerOn(LAYOUT.hatch.x, LAYOUT.hatch.y);
const preview = new URLSearchParams(location.search).get('try');
if ((import.meta.env.DEV || import.meta.env.VITE_KINGDOM_PREVIEW === '1')
  && (preview === 'kingdom' || preview === 'dale' || preview === 'scanner'))
{
  // Reloading this page resumes its trial. A fresh link only uses an empty slot.
  const previous = history.state?.kingdomSlot;
  const saved = previous && loadGame(previous);
  const resume = saved?.flags.kingdomTrial && !saved.over;
  const slot = resume ? previous : firstEmptySlot();
  if (slot) {
    const { kingdomTrial, daleTrial, scannerTrial } = await import('./dev/kingdom');
    const trial = resume ? saved : preview === 'dale' ? daleTrial() : preview === 'scanner' ? scannerTrial() : kingdomTrial();
    trial.flags.kingdomTrial = 1;
    history.replaceState({ kingdomSlot: slot }, '');
    startGame(trial, slot);
    app.paused = true;
    app.buildOpen = false;
    app.jobsShift = 'night';
    if (preview === 'dale' && !resume) app.view.layer = 0;
    renderer.cam.zoom = 1.7;
    renderer.centerOn(12, 16);
    refresh();
  }
}
requestAnimationFrame(frame);
