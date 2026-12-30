import { preference } from './platform/preferences';
import { knockBlocked } from './game/npc';
import { BUILD, type BuildCategory, type JobId, type BuildId } from './game/defs';
import type { Moment } from './game/ops';
import type { Crew, GameState, Pet, Placed } from './game/state';
import { visibleBandit } from './game/bandit';
import type { Overlay, Renderer, RosterId, ViewState } from './render/renderer';

export type Screen = 'title' | 'game';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'bad' | 'good' | 'achievement';
  badge?: string;
  moment?: Moment;
  until: number;
}

export interface AppState {
  screen: Screen;
  mobile: boolean;
  sideways: boolean;
  sheet?: 'crew' | 'view' | 'speed' | 'stats';
  aim?: { x: number; y: number };
  state: GameState | null;
  demo: GameState | null;
  view: ViewState;
  speed: number;
  paused: boolean;
  menu: 'none' | 'pause' | 'settings' | 'credits' | 'help' | 'newgame' | 'jobs' | 'load' | 'saveError';
  slot: number;
  jobsCrew: number | null;
  jobsDragged: number | null;
  jobsPreview?: JobId;
  jobsShift: 'day' | 'night' | null;
  buildCategory: BuildCategory | 'sets';
  buildOpen: boolean;
  selectedObj: number | 'stash' | null;
  selectedStore?: number;
  toasts: Toast[];
  levelUp: { level: number; until: number } | null;
  renderer: Renderer | null;
  logOpen: boolean;
  phoneBuzz: { id: number; until: number } | null;
  phoneView: { id?: number } | null;
  report?: 'mood' | 'security' | 'stock' | 'levels';
  crewExpanded: RosterId | null;
  follow: { target: RosterId; mode: 'manual' | 'trip' } | null;
  closeCall: number | null;
  manualSpeedInspectionId: number | null;
  slowUntil: number;
  auctionOpen: boolean;
  advancing: boolean;
  uiScale: number;
  hudSize: number;
}

function freshView(): ViewState {
  return {
    layer: 1,
    objectiveOpen: true,
    get tapPlacement() {
      return app.mobile;
    },
    overlay: 'none',
    // The camera can move without a mouse event. Pick from the live view
    // so the ghost, quote and release all refer to the same tile.
    get hover() {
      if (app.mobile) return app.aim ?? null;
      const p = this.hoverScreen;
      if (!p || !app.renderer) return null;
      const { x, y } = app.renderer.screenToTile(p.x, p.y);
      return { x, y };
    },
    hoverScreen: null,
    build: null,
    moving: null,
    demolish: false,
    knock: false,
    dragStart: null,
    selectedCrew: null,
    xray: false,
    carpet: 0,
    rotation: 0,
  };
}

export const HUD_SIZE = { min: 85, max: 130, step: 5, default: 100 };
const savedHudSize = Number(preference('hudSize'));

export const app: AppState = {
  screen: 'title',
  mobile: false,
  sideways: false,
  state: null,
  demo: null,
  view: freshView(),
  speed: 1,
  paused: false,
  menu: 'none',
  slot: 1,
  jobsCrew: null,
  jobsDragged: null,
  jobsShift: null,
  buildCategory: 'structure',
  buildOpen: true,
  selectedObj: null,
  toasts: [],
  levelUp: null,
  renderer: null,
  logOpen: false,
  phoneBuzz: null,
  phoneView: null,
  crewExpanded: null,
  follow: null,
  closeCall: null,
  manualSpeedInspectionId: null,
  slowUntil: 0,
  auctionOpen: false,
  advancing: false,
  uiScale: 1,
  hudSize: savedHudSize >= HUD_SIZE.min && savedHudSize <= HUD_SIZE.max && savedHudSize % HUD_SIZE.step === 0
    ? savedHudSize
    : HUD_SIZE.default,
};

export const LEVEL_UP_MS = 5200;

let toastId = 1;
const listeners = new Set<() => void>();

export function refresh() {
  for (const l of listeners) l();
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function toast(text: string, tone: Toast['tone'] = 'info', ms = 2600, art?: Pick<Toast, 'badge' | 'moment'>) {
  app.toasts.push({ id: toastId++, text, tone, ...art, until: performance.now() + ms });
  if (app.toasts.length > 4) app.toasts.shift();
  refresh();
}

let overlayBeforePowerFocus: Overlay | null = null;

export function switchLayer(layer: 0 | 1) {
  if (layer === 1 && app.follow?.mode === 'trip' && app.view.objectiveOpen && app.state && !app.state.flags.auctionKnown) {
    app.renderer?.frameHome(app.state, app.mobile ? 0 : app.uiScale * app.hudSize / 100);
  }
  app.follow = null;
  app.view.dragStart = null;
  app.aim = undefined;
  app.view.layer = layer;
}

export function toggleOverlay(overlay: Overlay) {
  app.follow = null;
  overlayBeforePowerFocus = null;
  app.view.overlay = app.view.overlay === overlay ? 'none' : overlay;
  if (app.view.overlay === 'power') app.view.layer = 1;
  if (app.view.overlay === 'noise' && app.state?.level === 5) app.state.flags.lesson_tv = 1;
  refresh();
}

function focusPowerFor(type: BuildId | null) {
  const def = type && BUILD[type];
  const powered = !!def && (!!def.power || !!def.supply);
  if (powered && app.view.overlay !== 'power') {
    overlayBeforePowerFocus = app.view.overlay;
    app.view.overlay = 'power';
  } else if (!powered && overlayBeforePowerFocus !== null) {
    app.view.overlay = overlayBeforePowerFocus;
    overlayBeforePowerFocus = null;
  }
}

export function selectObject(id: AppState['selectedObj']) {
  app.selectedStore = undefined;
  app.selectedObj = id;
  focusPowerFor(id === null ? null : (app.state?.objects.find((o) => o.id === id)?.type ?? null));
}

export const buildLayer = (id: BuildId): 0 | 1 => (BUILD[id].floor ? 0 : 1);

export function selectBuild(id: BuildId | null) {
  focusPowerFor(id);
  app.follow = null;
  app.selectedStore = undefined;
  app.aim = undefined;
  if (app.mobile && id) {
    app.buildOpen = false;
    app.sheet = undefined;
    app.selectedObj = null;
  }
  app.view.build = id;
  app.view.moving = null;
  app.view.demolish = false;
  app.view.knock = false;
  app.view.dragStart = null;
  if (id) app.view.layer = buildLayer(id);
  refresh();
}

export function toggleKnock(s: GameState) {
  if (app.view.knock) app.view.knock = false;
  else {
    const err = knockBlocked(s);
    if (err) return err;
    selectBuild(null);
    app.view.knock = true;
  }
  return null;
}

export function toggleDemolish() {
  const enable = !app.view.demolish;
  selectBuild(null);
  app.view.demolish = enable;
  refresh();
}

export function startMove(o: Placed) {
  if (o.haul || BUILD[o.type].floor) return;
  selectBuild(o.type);
  app.view.moving = o.id;
  app.view.rotation = o.rotation;
  app.selectedObj = null;
}

export function focusTile(x: number, y: number, layer?: 0 | 1) {
  app.follow = null;
  if (app.mobile) {
    app.sheet = undefined;
    app.buildOpen = false;
    app.logOpen = false;
  }
  if (layer !== undefined) app.view.layer = layer;
  app.renderer?.centerOn(x + 0.5, y + 0.5);
}

let xrayPeek = false;

export function resetView() {
  overlayBeforePowerFocus = null;
  xrayPeek = false;
  app.view = freshView();
  app.sheet = undefined;
  app.aim = undefined;
  app.jobsPreview = undefined;
  app.selectedStore = undefined;
  app.report = undefined;
  app.selectedObj =
    app.jobsCrew =
    app.crewExpanded =
    app.follow =
      null;
  app.jobsDragged = null;
  app.jobsShift = null;
  app.logOpen = app.auctionOpen = false;
  app.buildCategory = 'structure';
  app.buildOpen = true;
}

export function toggleXray() {
  app.follow = null;
  xrayPeek = false;
  if (app.view.layer === 0) {
    app.view.layer = 1;
    app.view.xray = true;
  } else {
    app.view.xray = !app.view.xray;
  }
}

export function setXrayPeek(on: boolean) {
  if (on) {
    if (!app.view.xray) {
      app.view.xray = true;
      xrayPeek = true;
    }
  } else if (xrayPeek) {
    app.view.xray = false;
    xrayPeek = false;
  }
}

export const rosterId = (c: Crew | Pet): RosterId => 'id' in c ? c.id : 'bandit';

export function rosterMember(s: GameState, id: RosterId) {
  return id === 'bandit' ? visibleBandit(s) : s.crew.find((c) => c.id === id && c.state !== 'away');
}

export function followBat(c: Crew | Pet, mode: 'manual' | 'trip' = 'manual') {
  selectBuild(null);
  selectObject(null);
  const target = rosterId(c);
  if (app.mobile) app.sheet = undefined;
  app.follow = { target, mode };
  app.view.selectedCrew = target;
  app.view.layer = c.layer;
  app.renderer?.centerOn(c.x, c.y);
  refresh();
}

export function toggleFollow(c: Crew | Pet) {
  if (app.follow?.target !== rosterId(c)) return followBat(c);
  app.follow = null;
  refresh();
}

export const ceilingInspection = (s: GameState) => s.inspections.find((i) => i.state === 'climbing');

export function currentSpeed(s: GameState, now = performance.now()) {
  const inspection = ceilingInspection(s);
  const slow = now < app.slowUntil || (inspection && inspection.id !== app.manualSpeedInspectionId);
  return slow ? 1 : app.speed;
}

export function selectSpeed(s: GameState, speed: number) {
  app.advancing = false;
  app.slowUntil = 0;
  app.manualSpeedInspectionId = ceilingInspection(s)?.id ?? null;
  app.speed = speed;
  app.paused = false;
  refresh();
}

export const SPEEDS = [1, 3, 8];
export const MINUTES_PER_SECOND = 5;

declare global {
  interface Window {
    desktop?: {
      isDesktop: boolean;
      quit: () => void;
      toggleFullscreen: () => void;
      unlockAchievement: (id: string) => void;
    };
  }
}
