import { app, refresh, rosterId, selectObject } from './app';
import { audio } from './audio/audio';
import type { RosterId } from './render/renderer';
import { inBounds } from './game/layout';
type Point = { x: number; y: number };

export function closeSheets() {
  app.sheet = undefined;
  app.buildOpen = app.logOpen = app.auctionOpen = false;
  app.report = undefined;
  app.phoneView = null;
  selectObject(null);
}
export function mobileInput(canvas: HTMLCanvasElement, active: () => boolean, pick: (tile: Point, crew: RosterId | null) => void) {
  const points = new Map<number, Point>();
  let tap: (() => void) | undefined;
  let pinching = false;
  function cancel() {
    points.clear();
    tap = undefined;
    pinching = false;
  }
  function pair() {
    const [a, b] = points.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!app.mobile || !active() || !app.state || e.button !== 0) return;
    e.preventDefault();
    app.advancing = false;
    audio.start();
    canvas.setPointerCapture(e.pointerId);
    const { clientX: x, clientY: y } = e;
    points.set(e.pointerId, { x, y });
    if (points.size > 1) {
      tap = undefined;
      pinching = true;
      app.follow = null;
      return;
    }
    const view = app.view;
    const t = app.renderer!.screenToTile(x, y);
    const member = app.renderer!.pickCrew(app.state, view, x, y);
    const { layer, build, demolish, knock } = view;
    const state = app.state;
    tap = () => {
      if (state !== app.state || view !== app.view || layer !== view.layer || view.build !== build || view.knock !== knock
        || view.demolish !== demolish) return;
      if (view.hideUI) {
        view.hideUI = false;
        refresh();
        return;
      }
      if (build || demolish || knock) {
        if (!inBounds(t.x, t.y)) return;
        if (demolish || build === 'deck' || build === 'foam' || build === 'carpet') {
          view.dragStart ??= t;
        }
        app.aim = t;
        refresh();
        return;
      }
      const dismiss = app.sheet || app.buildOpen || app.phoneView || app.logOpen || app.auctionOpen || app.report;
      closeSheets();
      if (!dismiss) {
        pick(t, member ? rosterId(member) : null);
        if (member && view.selectedCrew !== null) app.sheet = 'crew';
      }
      refresh();
    };
  });
  function move(e: PointerEvent) {
    const p = points.get(e.pointerId);
    if (!p) return;
    if (!active() || !app.mobile) {
      cancel();
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (tap && Math.hypot(dx, dy) < 8) return;
    tap = undefined;
    app.follow = null;
    const r = app.renderer!;
    const start = points.size === 2 ? pair() : null;
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (start) {
      const end = pair();
      r.zoomAt(start.x, start.y, end.d / start.d);
      r.cam.x += end.x - start.x;
      r.cam.y += end.y - start.y;
    } else if (!pinching) {
      r.cam.x += dx;
      r.cam.y += dy;
    }
    r.clampCamera();
  }
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', (e) => {
    if (!points.has(e.pointerId)) return;
    move(e);
    points.delete(e.pointerId);
    if (points.size) return;
    const action = tap;
    cancel();
    if (active() && document.elementFromPoint(e.clientX, e.clientY) === canvas) action?.();
  });
  for (const event of ['lostpointercapture', 'pointercancel'] as const)
    canvas.addEventListener(event, (e) => {
      if (points.has(e.pointerId)) cancel();
    });
  document.addEventListener('visibilitychange', cancel);
  window.addEventListener('pagehide', cancel);
  window.addEventListener('blur', cancel);
  window.addEventListener('resize', cancel);
  return () => {
    if (!active()) cancel();
    return points.size > 0;
  };
}
