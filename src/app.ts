import { BUILD, type BuildCategory, type BuildId } from './game/defs';
import type { Moment } from './game/ops';
import type { Crew, GameState, Placed } from './game/state';
import type { Overlay, Renderer, ViewState } from './render/renderer';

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
  state: GameState | null;
  demo: GameState | null;
  view: ViewState;
  speed: number;
  paused: boolean;
  menu: 'none' | 'pause' | 'settings' | 'help' | 'newgame' | 'jobs' | 'load' | 'save';
  slot: number;
  jobsCrew: number | null;
  jobsShift: 'day' | 'night' | null;
  buildCategory: BuildCategory | 'sets';
  buildOpen: boolean;
  selectedObj: number | null;
  hoverScreen: { x: number; y: number } | null;
  toasts: Toast[];
  levelUp: { level: number; until: number } | null;
  renderer: Renderer | null;
  tick: number;
  logOpen: boolean;
  objectiveOpen: boolean;
  inspectionsOpen: boolean;
  levelsOpen: boolean;
  crewExpanded: number | null;
  follow: number | null;
  closeCall: number | null;
  autoSlow: boolean;
  slowUntil: number;
  auctionOpen: boolean;
  advancing: boolean;
  autoPause: boolean;
  uiScale: number;
}

export const app: AppState = {
  screen: 'title',
  state: null,
  demo: null,
  view: {
    layer: 1,
    overlay: 'none',
    hover: null,
    build: null,
    moving: null,
    demolish: false,
    knock: false,
    dragStart: null,
    selectedCrew: null,
    xray: false,
    flip: false,
  },
  speed: 1,
  paused: false,
  menu: 'none',
  slot: 1,
  jobsCrew: null,
  jobsShift: null,
  buildCategory: 'structure',
  buildOpen: true,
  selectedObj: null,
  hoverScreen: null,
  toasts: [],
  levelUp: null,
  renderer: null,
  tick: 0,
  logOpen: true,
  objectiveOpen: true,
  inspectionsOpen: false,
  levelsOpen: false,
  crewExpanded: null,
  follow: null,
  closeCall: null,
  autoSlow: localStorage.getItem('dropceiling.slow') !== '0',
  slowUntil: 0,
  auctionOpen: false,
  advancing: false,
  autoPause: localStorage.getItem('dropceiling.autopause') !== '0',
  uiScale: 1,
};

export const LEVEL_UP_MS = 5200;

let toastId = 1;
const listeners = new Set<() => void>();

export function refresh() {
  app.tick++;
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

export function focusPowerFor(type: BuildId | null) {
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

export function selectObject(id: number | null) {
  app.selectedObj = id;
  focusPowerFor(id === null ? null : (app.state?.objects.find((o) => o.id === id)?.type ?? null));
}

export const buildLayer = (id: BuildId): 0 | 1 => (BUILD[id].floor ? 0 : 1);

export function selectBuild(id: BuildId | null) {
  focusPowerFor(id);
  app.follow = null;
  app.view.build = id;
  app.view.moving = null;
  app.view.demolish = false;
  app.view.knock = false;
  app.view.dragStart = null;
  if (id) app.view.layer = buildLayer(id);
  refresh();
}

export function toggleDemolish() {
  const enable = !app.view.demolish;
  selectBuild(null);
  app.view.demolish = enable;
  refresh();
}

export function startMove(o: Placed) {
  selectBuild(o.type);
  app.view.moving = o.id;
  app.view.flip = !!o.flipped;
  app.selectedObj = null;
}

export function focusTile(x: number, y: number, layer?: 0 | 1) {
  app.follow = null;
  if (layer !== undefined) app.view.layer = layer;
  app.renderer?.centerOn(x + 0.5, y + 0.5);
}

let xrayPeek = false;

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

export function followBat(c: Crew) {
  selectBuild(null);
  selectObject(null);
  app.follow = c.id;
  app.view.selectedCrew = c.id;
  app.view.layer = c.layer;
  app.renderer?.centerOn(c.x, c.y);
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
