import { dragTiles } from '../render/placement';
import { mobileInput } from './mobileInput';
import { closeSheets } from '../ui/sheets';
import { beginPan, panDelta, type Pan } from './pan';
import { guideStep } from '../game/objectives';
import { exposedStash } from '../game/homeDetails';
import { options } from '../platform/preferences';
import { execute, executeDrag } from '../game/commands';
import { app, buildLayer, refresh, selectBuild, selectObject, setXrayPeek, startMove, toast, toggleDemolish, toggleKnock, toggleXray,
  rosterId, rosterMember, switchLayer, selectSpeed, SPEEDS, toggleFollow } from '../app';
import { audio } from '../audio/audio';
import { BUILD, CARPETS, canRotate, nextRotation } from '../game/defs';
import { closeJobs, openJobs, selectJobsShift } from '../ui/jobs/navigation';
import { openPhone, closePhone } from '../ui/panels/pager';
import { allHome } from '../ui/panels/recall';
import { LAYOUT, idx, inBounds } from '../game/layout';
import { getDerived } from '../game/world';
import type { RosterId } from '../render/renderer';

let touchActive = () => false;
const keys = new Set<string>();
let pan: (Pan & { click?: () => void }) | null = null;

function endPan() {
  pan = null;
  if (app.renderer) app.renderer.canvas.style.cursor = '';
}

function worldActive() {
  return !app.sideways && app.screen === 'game' && app.menu === 'none' && !!app.state && !app.state.over && !app.state.modals.length;
}

export function attachInput(canvas: HTMLCanvasElement) {
  touchActive = mobileInput(canvas, worldActive, clickWorld);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('mousedown', (e) => {
    if (app.mobile) return;
    audio.start();
    if (!worldActive() || !app.state || pan || app.view.dragStart) return;
    app.follow = null;
    app.report = undefined;
    app.auctionOpen = false;
    app.advancing = false;
    pan = beginPan(e, app.view);
    if (!pan) {
      if (e.button !== 0) return;
      if (app.view.build && app.view.layer !== buildLayer(app.view.build)) {
        app.view.layer = buildLayer(app.view.build);
        refresh();
        return;
      }
      const { x, y } = app.renderer!.screenToTile(e.clientX, e.clientY);
      app.view.dragStart = { x, y };
      return;
    }
    if (e.button !== 0) return;

    // Pick on press so a walking Bat can't slip out from under a click.
    const { layer, knock, hideUI } = app.view;
    const t = app.renderer!.screenToTile(e.clientX, e.clientY);
    const crew = !knock && !hideUI && app.renderer!.pickCrew(app.state, app.view, e.clientX, e.clientY);
    pan.click = () => {
      if (app.view.layer !== layer || app.view.knock !== knock || app.view.hideUI !== hideUI || app.view.build || app.view.demolish) return;
      clickWorld(t, crew ? rosterId(crew) : null);
    };
  });

  function clickWorld(t: { x: number; y: number }, crew: RosterId | null) {
    if (!app.state) return;
    if (app.view.hideUI) {
      app.view.hideUI = false;
      refresh();
      return;
    }
    if (app.view.knock) {
      const err = execute(app.state, { type: 'knock', x: t.x, y: t.y });
      if (err) {
        toast(err, 'bad');
        audio.play('bad');
      } else {
        app.view.knock = false;
      }
      refresh();
      return;
    }
    if (crew !== null) {
      if (!rosterMember(app.state, crew)) return;
      app.view.selectedCrew = app.crewExpanded = crew;
      selectObject(null);
      audio.play('click');
      refresh();
      return;
    }
    if (inBounds(t.x, t.y)) {
      const d = getDerived(app.state);
      const obj = (app.view.layer === 1 ? d.objAt : d.floorAt).get(idx(t.x, t.y));
      const stash = app.view.layer === 1 && exposedStash(app.state) === idx(t.x, t.y);
      selectObject(stash ? 'stash' : obj?.id ?? null);
      if (obj || stash) audio.play('click');
      else {
        const ri = LAYOUT.roomAt[idx(t.x, t.y)];
        if (app.state.rooms[ri]?.complaint >= 15) app.selectedStore = ri;
      }
    } else selectObject(null);
    app.view.selectedCrew = null;
    refresh();
  }

  function trackPointer(e: MouseEvent) {
    app.view.hoverScreen = worldActive() ? { x: e.clientX, y: e.clientY } : null;
  }
  canvas.addEventListener('mouseenter', trackPointer);
  canvas.addEventListener('mousemove', trackPointer);
  canvas.addEventListener('mouseleave', () => {
    app.view.hoverScreen = null;
  });

  function movePan(e: MouseEvent) {
    if (!pan || !worldActive() || !app.renderer) return;
    const delta = panDelta(pan, e);
    if (!delta) return;
    canvas.style.cursor = 'grabbing';
    app.view.hoverScreen = null;
    app.renderer.cam.x += delta.dx;
    app.renderer.cam.y += delta.dy;
    app.renderer.clampCamera();
  }
  window.addEventListener('mousemove', (e) => {
    if (e.buttons) movePan(e);
  });

  window.addEventListener('mouseup', (e) => {
    if (app.mobile) return;
    if (pan && e.button === pan.button) {
      movePan(e);
      const { dragging, click } = pan;
      endPan();
      if (!worldActive() || e.target !== canvas) return;
      trackPointer(e);
      if (dragging) return;
      if (e.button === 0) click?.();
      if (e.button === 2) {
        if (app.view.build || app.view.demolish || app.view.knock) selectBuild(null);
        else {
          app.view.selectedCrew = null;
          selectObject(null);
          refresh();
        }
      }
      return;
    }
    if (e.button !== 0 || !app.state || !app.view.dragStart) return;
    const start = app.view.dragStart;
    app.view.dragStart = null;
    if (!worldActive() || e.target !== canvas) return;
    const t = app.renderer!.screenToTile(e.clientX, e.clientY);
    const moving = app.state.objects.find((o) => o.id === app.view.moving);
    if (app.view.moving !== null && !moving) {
      selectBuild(null);
      return;
    }
    if (moving) {
      const err = execute(app.state, { type: 'move', objectId: moving.id, rotation: app.view.rotation, x: t.x, y: t.y });
      if (err) {
        toast(err, 'bad');
        audio.play('bad');
      } else {
        audio.play('build');
        selectBuild(null);
      }
    } else if (app.view.build) {
      const item = app.view.build;
      const step = app.view.objectiveOpen && !e.shiftKey ? guideStep(app.state) : null;
      if (item === 'deck' || item === 'carpet' || item === 'foam') {
        const tiles = dragTiles(start.x, start.y, t.x, t.y);
        if (!tiles.length) return;
        const { count, short, error } = executeDrag(app.state, { type: 'buildArea', item, tiles, rotation: app.view.rotation,
          swatch: app.view.carpet });
        if (count) audio.play('build');
        else if (error) {
          toast(error, 'bad');
          audio.play('bad');
        }
        if (count && short) toast('Not enough cash for every tile', 'bad');
      } else {
        const err = execute(app.state, { type: 'build', item: app.view.build, x: t.x, y: t.y, rotation: app.view.rotation });
        if (err) {
          toast(err, 'bad');
          audio.play('bad');
        } else {
          audio.play('build');
          if (BUILD[app.view.build].unique && !e.shiftKey) selectBuild(null);
        }
      }
      if (step && 'item' in step && step.item === item && step.done(app.state)) {
        selectBuild(null);
        if (step.id === 'bed') app.buildOpen = false;
      }
    } else if (app.view.demolish) {
      const tiles = dragTiles(start.x, start.y, t.x, t.y);
      if (!tiles.length) return;
      const { count, error } = executeDrag(app.state, { type: 'demolishArea', layer: app.view.layer, tiles });
      if (count) audio.play('demolish');
      else if (error && error !== 'Nothing to remove') {
        toast(error, 'bad');
        audio.play('bad');
      }
    }
    refresh();
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (!worldActive() || !app.renderer) return;
      app.follow = null;
      app.renderer.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
      app.renderer.clampCamera();
    },
    { passive: false },
  );

  window.addEventListener('keydown', (e) => {
    const target = e.target;
    if (e.isComposing || (target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select')))) return;
    if (e.ctrlKey || e.metaKey || (e.altKey && e.key !== 'Alt')) return;
    if (app.sideways || app.screen !== 'game' || !app.state || app.state.over || app.state.modals.length) return;
    if (app.mobile && e.key === 'Tab') return;
    if (app.mobile && e.key === 'Escape') {
      if (app.menu === 'jobs' && app.jobsPreview) {
        app.jobsPreview = undefined;
        refresh();
        return;
      }
      if (app.menu === 'none' && (app.sheet || app.buildOpen)) {
        closeSheets();
        refresh();
        return;
      }
    }
    if (app.menu === 'jobs') {
      if (!['Escape', 'Tab', 'j', 'J', 'ArrowLeft', 'ArrowRight', '[', ']'].includes(e.key) && !/^[1-9]$/.test(e.key)) return;
    } else if (app.menu !== 'none' && e.key !== 'Escape') return;
    if (e.repeat && !['ArrowLeft', 'ArrowRight', '[', ']'].includes(e.key)) {
      if (['Tab', ' ', 'Backspace'].includes(e.key)) e.preventDefault();
      return;
    }
    if (app.view.hideUI
      && !['h', 'home', '+', '=', '-', 'w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'tab'].includes(
        e.key.toLowerCase(),
      ))
    {
      app.view.hideUI = false;
      e.preventDefault();
      refresh();
      return;
    }
    if (app.menu === 'none') keys.add(e.key.toLowerCase());
    audio.start();
    if (app.menu === 'none' && ['Escape', 'o', 'O', '[', ']'].includes(e.key)) app.follow = null;
    switch (e.key) {
      case '+':
      case '=':
      case '-':
        e.preventDefault();
        app.follow = null;
        app.renderer!.stepZoom(e.key === '-' ? -1 : 1);
        break;
      case 'h':
      case 'H':
      case 'Home':
        e.preventDefault();
        selectBuild(null);
        selectObject(null);
        app.view.overlay = 'none';
        app.view.xray = false;
        app.logOpen = app.auctionOpen = app.advancing = false;
        app.phoneView = null;
        app.report = undefined;
        if (e.key === 'Home') {
          app.view.layer = 1;
          app.renderer!.frameHome(app.state, app.view.hideUI ? 0 : app.uiScale * app.hudSize / 100);
        } else app.view.hideUI = !app.view.hideUI;
        break;
      case 'Tab':
        e.preventDefault();
        app.view.dragStart = null;
        if (app.menu === 'jobs') return selectJobsShift(app.jobsShift === 'day' ? 'night' : 'day');
        switchLayer(app.view.layer === 0 ? 1 : 0);
        audio.play('climb');
        break;
      case ' ':
        e.preventDefault();
        app.paused = !app.paused;
        break;
      case '1':
      case '2':
      case '3':
      case '4':
      case '5':
      case '6':
      case '7':
      case '8':
      case '9':
        if (app.menu === 'jobs') {
          const pick = app.state.crew[Number(e.key) - 1];
          if (pick && pick.state !== 'away') {
            app.jobsCrew = pick.id;
            audio.play('click');
          }
        } else if (Number(e.key) <= SPEEDS.length) selectSpeed(app.state, SPEEDS[Number(e.key) - 1]);
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
      case '[':
      case ']': {
        const dir = e.key === 'ArrowLeft' || e.key === '[' ? -1 : 1;
        const jobs = app.menu === 'jobs';
        if (!jobs && e.key.startsWith('Arrow')) break;
        const ids: RosterId[] = app.state.crew.filter((c) => c.state !== 'away').map((c) => c.id);
        if (!jobs && app.state.flags.ferret) ids.push('bandit');
        if (!ids.length) break;
        e.preventDefault();
        const cur = ids.findIndex((id) => id === (jobs ? app.jobsCrew : app.view.selectedCrew));
        const next = ids[cur < 0 ? (dir > 0 ? 0 : ids.length - 1) : (cur + dir + ids.length) % ids.length];
        if (jobs && next !== 'bandit') app.jobsCrew = next;
        else app.view.selectedCrew = app.crewExpanded = next;
        audio.play('click');
        break;
      }
      case 'p':
      case 'P':
        if (app.phoneView) closePhone();
        else openPhone();
        return;
      case 'Escape':
        if (app.menu === 'jobs') return closeJobs();
        if (app.menu !== 'none') app.menu = app.menu === 'pause' ? 'none' : 'pause';
        else if (app.phoneView) return closePhone();
        else if (app.logOpen) app.logOpen = false;
        else if (app.report) app.report = undefined;
        else if (app.auctionOpen) app.auctionOpen = false;
        else if (app.view.build || app.view.demolish || app.view.knock) selectBuild(null);
        else if (app.view.selectedCrew !== null || app.selectedObj !== null || app.selectedStore !== undefined) {
          app.view.selectedCrew = null;
          selectObject(null);
        } else app.menu = 'pause';
        break;
      case 'k':
      case 'K': {
        const err = toggleKnock(app.state);
        if (err) toast(err, 'bad');
        audio.play(err ? 'bad' : 'click');
        break;
      }
      case 'b':
      case 'B':
        app.buildOpen = !app.buildOpen;
        break;
      case 'x':
      case 'X':
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        if (e.key === 'Delete' || e.key === 'Backspace') toggleDemolish();
        else toggleXray();
        audio.play('click');
        break;
      case 'o':
      case 'O': {
        const order = ['none', 'noise', 'smell', 'power'] as const;
        app.view.overlay = order[(order.indexOf(app.view.overlay) + 1) % order.length];
        if (app.view.overlay === 'power') app.view.layer = 1;
        break;
      }
      case 'Alt':
        e.preventDefault();
        setXrayPeek(true);
        break;
      case 'f':
      case 'F': {
        const id = app.view.selectedCrew ?? app.crewExpanded;
        const c = id === null ? null : rosterMember(app.state, id);
        if (c) toggleFollow(c);
        break;
      }
      case 'r':
      case 'R': {
        const obj = app.state.objects.find((o) => o.id === app.selectedObj);
        if (app.view.build === 'carpet') app.view.carpet = ((app.view.carpet ?? 0) + 1) % CARPETS.length;
        else if (app.view.build) {
          if (canRotate(app.view.build)) app.view.rotation = nextRotation(app.view.rotation);
        } else if (obj) execute(app.state, { type: 'rotate', objectId: obj.id });
        break;
      }
      case 'j':
      case 'J':
        if (app.menu === 'jobs') return closeJobs();
        return openJobs(app.view.selectedCrew ?? app.crewExpanded);
      case 'g':
      case 'G':
        allHome(app.state);
        break;
      case 'm':
      case 'M': {
        const obj = app.state.objects.find((o) => o.id === app.selectedObj);
        if (obj) startMove(obj);
        break;
      }
    }
    refresh();
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
    if (e.key === 'Alt') {
      setXrayPeek(false);
      refresh();
    }
  });
  window.addEventListener('blur', () => {
    if (options.pauseOnBlur && app.screen === 'game' && app.menu === 'none' && !app.state?.over) {
      app.paused = true;
      app.advancing = false;
    }
    endPan();
    if (!app.mobile) app.view.dragStart = null;
    app.view.hoverScreen = null;
    keys.clear();
    setXrayPeek(false);
    refresh();
  });
}

export function updateKeyboardPan(dt: number) {
  const r = app.renderer;
  const touching = touchActive();
  if (!r || !worldActive()) {
    if (pan) endPan();
    keys.clear();
    if (!app.mobile) app.view.dragStart = null;
    return;
  }
  const speed = 700 * dt;
  let dx = 0;
  let dy = 0;
  if (keys.has('w') || keys.has('arrowup')) dy += speed;
  if (keys.has('s') || keys.has('arrowdown')) dy -= speed;
  if (keys.has('a') || keys.has('arrowleft')) dx += speed;
  if (keys.has('d') || keys.has('arrowright')) dx -= speed;
  if (dx || dy) {
    app.follow = null;
    r.cam.x += dx;
    r.cam.y += dy;
    r.clampCamera();
  }
  return touching || pan !== null || dx !== 0 || dy !== 0;
}
