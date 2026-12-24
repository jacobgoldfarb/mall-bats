import { runtime } from './game/engine/runtime';
import { inject } from '@vercel/analytics';
import { render } from 'preact';

import { app, speedLocked, followBat, selectBuild, selectObject, LEVEL_UP_MS, MINUTES_PER_SECOND, refresh, toast } from './app';
import { audio } from './audio/audio';
import { TITLE, gameScene } from './audio/score';
import { newGame } from './game/create';
import { firstEmptySlot, loadGame, saveGame } from './platform/saves';
import { auctionBid, ACHIEVEMENTS, clearFeedback } from './game/ops';
import { placeObject, tick } from './game/sim';
import { courtSound } from './game/retail';
import { activeDale, scheduleInspection } from './game/inspect';
import type { GameState } from './game/state';
import { AUCTION_DAY, dayOf, phaseAt } from './game/time';
import { LAYOUT } from './game/layout';
import { attachInput, updateKeyboardPan } from './input';
import { BODY_FONT, DISPLAY_FONT } from './render/draw';
import { Renderer } from './render/renderer';
import { loadSprites } from './render/sprites';
import { App, startGame } from './ui/App';
import '@fontsource/jersey-10/latin-400.css';
import '@fontsource/vt323/latin-400.css';
import './ui/styles.css';

if (location.protocol === 'https:') {
  inject();
  const umami = document.createElement('script');
  umami.defer = true;
  umami.src = 'https://cloud.umami.is/script.js';
  umami.dataset.websiteId = '306fb361-a730-4164-82a3-e320b28e7d73';
  document.head.append(umami);
}

await Promise.all([loadSprites(), document.fonts.load(`600 10px ${BODY_FONT}`), document.fonts.load(`20px ${DISPLAY_FONT}`)]);
const canvas = document.getElementById('world') as HTMLCanvasElement;
const renderer = new Renderer(canvas);
app.renderer = renderer;
attachInput(canvas);
if (import.meta.env.DEV) Object.assign(window, { __app: app, __dev: { newGame, placeObject, startGame, tick, scheduleInspection } });
import.meta.hot?.dispose(() => location.reload());
if (__DEV_TOOLS__) import('./dev/mount').then((m) => m.mountDevTools());

const savedAudio = localStorage.getItem('dropceiling.audio');
if (savedAudio) {
  try {
    Object.assign(audio.volume, JSON.parse(savedAudio));
  } catch {
    localStorage.removeItem('dropceiling.audio');
  }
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
  const night = phaseAt(s.time) === 'night';
  const bat = s.crew[0];
  if (night && bat?.layer === 0 && bat.state === 'toWork' && !s.flags.firstTrip && !s.flags.firstHaul) {
    s.flags.firstTrip = 1;
    if (s.objective === 2 && !s.flags.auctionKnown && !app.view.build && !app.view.dragStart && !app.view.demolish && !app.view.knock
      && app.selectedObj === null) followBat(bat);
  }
  const danger = night && s.crew.find((c) =>
    c.layer === 0 && c.state !== 'away' && c.state !== 'fleeing'
    && (c.carrying.food || c.carrying.parts || c.carrying.goods) && (c.detect > 0.12 || (c.camWait > 0 && !c.moving))
  );
  if (danger && app.closeCall !== danger.id) {
    app.closeCall = danger.id;
    app.closeUntil = now + 3600;
  } else if (!danger && now >= app.closeUntil) app.closeCall = null;
  const day = dayOf(s.time - 360);
  if (danger && app.autoSlow && app.speed > 1 && s.flags.slowNight !== day && !app.view.dragStart) {
    s.flags.slowNight = day;
    app.slowUntil = now + 4000;
  }
}

let last = performance.now();
let titleT = 0;
let animationClock = 0;

function isRunning(s: GameState) {
  return !app.paused && app.menu === 'none' && !s.modals.length && !s.over;
}

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  renderer.trackFrame(dt);
  updateKeyboardPan(dt);

  if (app.screen === 'title') {
    audio.setScene(TITLE);
    // Nobody can answer a story prompt in the title screen demo.
    if (!app.demo || app.demo.over || app.demo.modals.length) app.demo = makeDemo();
    titleT += dt;
    tick(app.demo, dt * MINUTES_PER_SECOND * 2);
    app.demo.suspicion = 0;
    renderer.cam.zoom = 1.15;
    renderer.centerOn(24 + Math.sin(titleT * 0.05) * 9, 8 + Math.cos(titleT * 0.04) * 3);
    renderer.draw(app.demo, { ...app.view, layer: Math.floor(titleT / 14) % 2 === 0 ? 0 : 1, hover: null, build: null, demolish: false,
      knock: false, overlay: 'none', selectedCrew: null }, now / 33, true);
    clearFeedback(app.demo);
  } else if (app.state) {
    const s = app.state;
    const { achievementQueue, levelUpQueue, momentQueue, noticeQueue, paQueue, sfxQueue } = runtime(s);
    const startDay = s.lastDay;
    const running = isRunning(s);
    if (!running || app.view.build || app.view.knock || app.view.demolish) app.advancing = false;
    if (running) {
      const firstPay = s.flags.firstPay;
      if (app.advancing) {
        const tip = s.score;
        const visitors = s.ladder.length;
        const startDate = dayOf(s.time);
        let left = dt * MINUTES_PER_SECOND * (speedLocked(s, now) ? 1 : 32);
        while (left > 0) {
          const step = Math.min(left, 1);
          tick(s, step);
          left -= step;
          watchNight(s, now);
          if (s.over || s.modals.length || speedLocked(s, now) || s.inspections.some((i) => i.kind === 'sweep') || noticeQueue.length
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
        const watching = activeDale(s)?.state === 'climbing';
        tick(s, dt * MINUTES_PER_SECOND * (speedLocked(s, now) ? 1 : app.speed));
        const dale = activeDale(s);
        if (!watching && dale?.state === 'climbing' && app.watchDale && app.follow === null
          && !app.view.build && !app.view.demolish && !app.view.dragStart && app.selectedObj === null
          && !s.modals.length && !app.report && !app.auctionOpen && !app.pagerView)
        {
          app.view.layer = 1;
          renderer.centerOn(dale.x + 0.5, dale.y + 0.5);
        }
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
      if (!s.flags.wishTip && dayOf(s.time) >= AUCTION_DAY - 30 && s.flags.auctionKnown && !s.flags.owner && s.cash > auctionBid(s)
        && s.crew.some((c) => !c.wishDone && c.wish))
      {
        s.flags.wishTip = 1;
        toast('Ahead of the bid. Click Auction to see the crew’s wishes.', 'good', 6500);
      }
      if (!firstPay && s.flags.firstPay) {
        const name = s.crew.find((c) => c.id === s.flags.firstPayBat)?.name ?? s.playerName;
        toast(`First night pay · ${name} put $${s.flags.firstPay} in the stash.`, 'good', 4200);
      }
      animationClock += (dt * 1000) / 33;
    }
    if (app.follow !== null) {
      const c = s.crew.find((b) => b.id === app.follow);
      if (!c || c.state === 'away' || c.layer === 1 || app.view.layer !== 0 || app.view.build) {
        if (c?.layer === 1 && app.view.layer === 0) app.view.layer = 1;
        app.follow = null;
      } else {
        const p = renderer.worldToScreen(c.x, c.y);
        const smooth = 1 - Math.exp(-9 * dt);
        renderer.cam.x += (innerWidth / 2 - p.x) * smooth;
        renderer.cam.y += (innerHeight / 2 - p.y) * smooth;
      }
    }
    // An inspection or expiry can remove an object while its tool is open.
    if (app.view.moving !== null && !s.objects.some((o) => o.id === app.view.moving)) selectBuild(null);
    if (app.selectedObj !== null && !s.objects.some((o) => o.id === app.selectedObj)) selectObject(null);
    renderer.clampCamera();
    renderer.draw(s, app.view, animationClock, isRunning(s));

    while (sfxQueue.length) {
      const sound = sfxQueue.shift()!;
      if (sound === 'phone') app.pagerBuzzUntil = now + 4700;
      audio.play(sound);
    }
    // Fast-forward can cross an entire shift. Don't announce yesterday's closing.
    while (paQueue.length && s.time - paQueue[0].at > 25) paQueue.shift();
    if (paQueue.length && !s.over && !s.modals.length && app.menu === 'none' && (!app.announcement || app.announcement.until <= now)) {
      const { text } = paQueue.shift()!;
      app.announcement = { text, until: now + Math.max(4200, text.length * 54) };
      audio.play('chime');
      refresh();
    }
    while (noticeQueue.length) toast(noticeQueue.shift()!, 'bad', 4500);
    if (levelUpQueue.length && !s.modals.length) {
      app.levelUp = { level: Math.max(...levelUpQueue), until: performance.now() + LEVEL_UP_MS };
      levelUpQueue.length = 0;
      refresh();
    }
    if (momentQueue.length && !s.over && !s.modals.length && app.menu === 'none' && !app.toasts.some((t) => t.moment && t.until > now)) {
      const m = momentQueue.shift()!;
      if (!m.tip || (m.tip === s.score && m.tip.usesLeft > 0)) {
        const duration = m.tip ? 8000 : m.art === 'crackdown' || m.art === 'complaint' ? 6000 : 4200;
        toast(m.title, 'info', duration, { moment: m });
      }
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
      toast("Couldn't autosave. Storage is full.", 'bad', 4500);
    }
  }
  requestAnimationFrame(frame);
}

function applyUiScale() {
  const scale = Math.max(0.62, Math.min(1.25, Math.min(window.innerWidth / 1560, window.innerHeight / 900)));
  document.documentElement.style.setProperty('--ui-scale', String(scale));
  app.uiScale = scale;
}

window.addEventListener('resize', () => {
  renderer.resize();
  applyUiScale();
});
applyUiScale();
window.addEventListener('beforeunload', () => {
  if (app.state && !app.state.over) saveGame(app.state, app.slot);
});

render(<App />, document.getElementById('ui')!);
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
    if (preview === 'scanner') app.report = 'security';
    if (preview === 'dale' && !resume) app.view.layer = 0;
    renderer.cam.zoom = 1.7;
    renderer.centerOn(12, 16);
    refresh();
  }
}
requestAnimationFrame(frame);
