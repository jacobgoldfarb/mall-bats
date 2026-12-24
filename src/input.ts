import { execute } from './game/commands';
import { app, buildLayer, refresh, selectBuild, selectObject, setXrayPeek, startMove, toast, toggleDemolish, toggleKnock, toggleXray,
  speedLocked, SPEEDS } from './app';
import { audio } from './audio/audio';
import { BUILD, CARPETS } from './game/defs';
import { openJobs } from './ui/jobs';
import { allHome } from './ui/hud';
import { idx, inBounds } from './game/layout';
import { updateObjectives } from './game/sim';
import { haulPose } from './render/haul';
import { visitDrag } from './render/placement';
import { getDerived } from './game/world';

const keys = new Set<string>();

function worldActive() {
  return app.screen === 'game' && app.menu === 'none' && app.state && !app.state.over && !app.state.modals.length;
}

function dragTiles(x0: number, y0: number, x1: number, y1: number) {
  const pending: [number, number][] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
      if (inBounds(x, y)) pending.push([x, y]);
  return pending;
}

function placeRect(x0: number, y0: number, x1: number, y1: number) {
  const s = app.state!;
  const type = app.view.build!;
  const pending = dragTiles(x0, y0, x1, y1);
  let lastErr: string | null = null;
  let short = false;
  const placed = visitDrag(pending, (x, y) => {
    const err = execute(s, { type: 'build', item: type, x, y, swatch: app.view.carpet });
    if (err === 'Not enough cash') short = true;
    if (err) lastErr = err;
    return !err;
  });
  if (placed) audio.play('build');
  else if (lastErr) {
    toast(lastErr, 'bad');
    audio.play('bad');
  }
  if (placed && short) toast('Not enough cash for every tile', 'bad');
}

function pickCrew(sx: number, sy: number) {
  const s = app.state!;
  const r = app.renderer!;
  let best: number | null = null;
  let bd = 22;
  for (const c of s.crew) {
    if (c.layer !== app.view.layer || c.state === 'away' || (c.state === 'evacuating' && c.hiding)) continue;
    const pos = haulPose(s, c) ?? c;
    const p = r.worldToScreen(pos.x, pos.y, 14);
    const d = Math.hypot(p.x - sx, p.y - sy);
    if (d < bd) {
      bd = d;
      best = c.id;
    }
  }
  return best;
}

export function attachInput(canvas: HTMLCanvasElement) {
  let panning = false;
  let panMoved = 0;
  let last = { x: 0, y: 0 };

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('mousedown', (e) => {
    audio.start();
    if (!worldActive() || !app.state) return;
    app.follow = null;
    app.report = undefined;
    app.auctionOpen = false;
    app.advancing = false;
    last = { x: e.clientX, y: e.clientY };
    if (e.button === 1 || e.button === 2) {
      canvas.style.cursor = 'grabbing';
      panning = true;
      panMoved = 0;
      return;
    }
    const t = app.renderer!.screenToTile(e.clientX, e.clientY);
    if (app.view.build) {
      if (app.view.layer !== buildLayer(app.view.build)) {
        app.view.layer = buildLayer(app.view.build);
        refresh();
        return;
      }
      app.view.dragStart = { x: t.x, y: t.y };
      return;
    }
    if (app.view.demolish) {
      app.view.dragStart = { x: t.x, y: t.y };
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
    const crew = pickCrew(e.clientX, e.clientY);
    if (crew !== null) {
      app.view.selectedCrew = crew;
      app.crewExpanded = crew;
      selectObject(null);
      audio.play('click');
      refresh();
      return;
    }
    if (inBounds(t.x, t.y)) {
      const d = getDerived(app.state);
      const obj = (app.view.layer === 1 ? d.objAt : d.floorAt).get(idx(t.x, t.y));
      selectObject(obj ? obj.id : null);
      if (obj) audio.play('click');
    } else selectObject(null);
    app.view.selectedCrew = null;
    refresh();
  });

  window.addEventListener('mousemove', (e) => {
    app.view.hoverScreen = { x: e.clientX, y: e.clientY };
    if (!worldActive() || !app.renderer) return;
    if (panning) {
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      panMoved += Math.abs(dx) + Math.abs(dy);
      app.renderer.cam.x += dx;
      app.renderer.cam.y += dy;
      app.renderer.clampCamera();
      last = { x: e.clientX, y: e.clientY };
      return;
    }
    const overUi = (e.target as HTMLElement) !== canvas;
    if (overUi) {
      app.view.hover = null;
      return;
    }
    const t = app.renderer.screenToTile(e.clientX, e.clientY);
    app.view.hover = { x: t.x, y: t.y };
  });

  window.addEventListener('mouseup', (e) => {
    if (panning && (e.button === 1 || e.button === 2)) {
      canvas.style.cursor = '';
      panning = false;
      if (worldActive() && e.button === 2 && panMoved < 5) {
        if (app.view.build || app.view.demolish || app.view.knock) {
          selectBuild(null);
        } else {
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
      const err = execute(app.state, { type: 'move', objectId: moving.id, flipped: app.view.flip, x: t.x, y: t.y });
      if (err) {
        toast(err, 'bad');
        audio.play('bad');
      } else {
        audio.play('build');
        selectBuild(null);
      }
    } else if (app.view.build) {
      const draggable = app.view.build === 'deck' || app.view.build === 'carpet' || app.view.build === 'foam';
      if (draggable) placeRect(start.x, start.y, t.x, t.y);
      else {
        const err = execute(app.state, { type: 'build', item: app.view.build, x: t.x, y: t.y, flipped: app.view.flip });
        if (err) {
          toast(err, 'bad');
          audio.play('bad');
        } else {
          audio.play('build');
          if (BUILD[app.view.build].unique && !e.shiftKey) selectBuild(null);
        }
      }
    } else if (app.view.demolish) {
      const s = app.state;
      let lastErr: string | null = null;
      // A bridge tile can become removable after the tiles beyond it are gone.
      // Successful tiles leave the queue so removing gear preserves its deck.
      const removed = visitDrag(dragTiles(start.x, start.y, t.x, t.y), (x, y) => {
        const err = execute(s, { type: 'demolish', x, y, layer: app.view.layer });
        if (err && err !== 'Nothing to remove') lastErr = err;
        return !err;
      });
      if (removed) audio.play('demolish');
      else if (lastErr) {
        toast(lastErr, 'bad');
        audio.play('bad');
      }
    }
    updateObjectives(app.state);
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
    if (app.screen !== 'game' || !app.state || app.state.over || app.state.modals.length) return;
    if (app.menu === 'jobs') {
      if (!['Escape', 'Tab', 'j', 'J', 'ArrowLeft', 'ArrowRight', '[', ']'].includes(e.key) && !/^[1-9]$/.test(e.key)) return;
    } else if (app.menu !== 'none' && e.key !== 'Escape') return;
    if (e.repeat && !['ArrowLeft', 'ArrowRight', '[', ']'].includes(e.key)) {
      if (['Tab', ' ', 'Backspace'].includes(e.key)) e.preventDefault();
      return;
    }
    if (app.menu === 'none') keys.add(e.key.toLowerCase());
    audio.start();
    if (['Tab', 'Escape', 'f', 'F', 'o', 'O', '[', ']'].includes(e.key)) app.follow = null;
    switch (e.key) {
      case 'Tab':
        e.preventDefault();
        app.view.dragStart = null;
        if (app.menu === 'jobs') {
          app.jobsShift = app.jobsShift === 'day' ? 'night' : 'day';
          audio.play('click');
        } else {
          app.view.layer = app.view.layer === 0 ? 1 : 0;
          audio.play('climb');
        }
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
          const crew = app.state.crew.filter((c) => c.state !== 'away');
          const pick = crew[Number(e.key) - 1];
          if (pick) {
            app.jobsCrew = pick.id;
            audio.play('click');
          }
        } else if (Number(e.key) <= SPEEDS.length && !speedLocked(app.state)) {
          app.advancing = false;
          app.speed = SPEEDS[Number(e.key) - 1];
          app.paused = false;
        }
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
      case '[':
      case ']': {
        const dir = e.key === 'ArrowLeft' || e.key === '[' ? -1 : 1;
        const crew = app.state.crew.filter((c) => c.state !== 'away');
        if (!crew.length) break;
        const jobs = app.menu === 'jobs';
        if (!jobs && e.key.startsWith('Arrow')) break;
        e.preventDefault();
        const cur = crew.findIndex((c) => c.id === (jobs ? app.jobsCrew : app.view.selectedCrew));
        const next = cur < 0 ? (dir > 0 ? 0 : crew.length - 1) : (cur + dir + crew.length) % crew.length;
        if (jobs) app.jobsCrew = crew[next].id;
        else app.view.selectedCrew = app.crewExpanded = crew[next].id;
        audio.play('click');
        break;
      }
      case 'p':
      case 'P':
        app.pagerView = app.pagerView ? null : {};
        app.pagerBuzzUntil = 0;
        audio.play(app.pagerView ? 'click' : 'pagerClose');
        break;
      case 'Escape':
        if (app.menu !== 'none') app.menu = app.menu === 'pause' || app.menu === 'jobs' ? 'none' : 'pause';
        else if (app.pagerView) {
          app.pagerView = null;
          audio.play('pagerClose');
        } else if (app.logOpen) app.logOpen = false;
        else if (app.report) app.report = undefined;
        else if (app.auctionOpen) app.auctionOpen = false;
        else if (app.view.build || app.view.demolish || app.view.knock) selectBuild(null);
        else if (app.view.selectedCrew !== null || app.selectedObj !== null) {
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
        const c = app.state.crew.find((x) => x.id === app.view.selectedCrew);
        if (c) {
          app.view.layer = c.layer;
          app.renderer!.centerOn(c.x, c.y);
        }
        break;
      }
      case 'r':
      case 'R': {
        const obj = app.state.objects.find((o) => o.id === app.selectedObj);
        if (app.view.build === 'carpet') app.view.carpet = ((app.view.carpet ?? 0) + 1) % CARPETS.length;
        else if (app.view.build) app.view.flip = !app.view.flip;
        else if (obj) execute(app.state, { type: 'rotate', objectId: obj.id });
        break;
      }
      case 'j':
      case 'J':
        if (app.menu === 'jobs') app.menu = 'none';
        else if (app.menu === 'none') openJobs(app.view.selectedCrew ?? app.crewExpanded);
        break;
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
    panning = false;
    canvas.style.cursor = '';
    app.view.dragStart = null;
    keys.clear();
    setXrayPeek(false);
    refresh();
  });
}

export function updateKeyboardPan(dt: number) {
  const r = app.renderer;
  if (!r || !worldActive()) {
    keys.clear();
    app.view.dragStart = null;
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
}
