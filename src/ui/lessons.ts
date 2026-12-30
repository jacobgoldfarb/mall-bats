import type { AppState } from '../app';
import { getDerived, previewPower } from '../game/world';
import { shiftKey, freeSpace, jobBlocked } from '../game/crew';
import { BUILD, fastRaid, JOBS, LOT, type BuildId, type JobId } from '../game/defs';
import { forecastInspection } from '../game/inspect';
import { blackoutPlan } from '../game/jobs';
import { LAYOUT, W } from '../game/layout';
import { nextMeal } from '../game/needs';
import { canAfford, levelOf } from '../game/ops';
import { hotTipTarget, scheduledJob, upcomingShift, type Shift } from '../game/orders';
import { moveBlocked, haulPreview } from '../game/rules/construction';
import { TINKER_PARTS } from '../game/rules/rewards';
import { closeCall } from '../game/security';
import { STEP_MINUTES } from '../game/engine/clock';
import { tick, KIOSK_COST } from '../game/sim';
import type { Crew, GameState, Inspection, Lesson } from '../game/state';
import { storefront, roomLabel } from '../game/storefronts';
import { campaignDay, dayOf, minuteOfDay } from '../game/time';
import { visitQueue } from '../render/visitPreview';
import type { GuideTarget } from './opening';

export interface Suggestion {
  id: Lesson;
  text: string;
  target?: GuideTarget;
  control?: string;
  tile?: { x: number; y: number };
  job?: JobId;
  shift?: Shift;
}

export function initLessons(s: GameState, fresh: boolean) {
  if (s.flags.guideFrom !== undefined) return;
  // A returning player should not get a queue of first encounters from an established save.
  const established = !fresh && !!s.flags.auctionKnown;
  s.flags.guideFrom = established ? levelOf(s) + 1 : 1;
  if (established) {
    for (const id of ['recall', 'inspection', 'morning', 'food', 'visitor', 'escort', 'complaint', 'mood', 'shortage'] as const)
      finishLesson(s, id);
  }
}

export function finishLesson(s: GameState, id: Lesson) {
  s.flags[`lesson_${id}`] = 1;
}

export function setHints(s: GameState, ui: AppState, on: boolean) {
  ui.view.objectiveOpen = on;
  s.flags.guideHidden = on ? 0 : 1;
}

export function canInterrupt(ui: AppState) {
  const v = ui.view;
  return v.objectiveOpen && !v.hideUI && v.overlay === 'none' && !v.xray && !v.build && !v.demolish && !v.knock && !v.dragStart
    && !ui.sideways
    && ui.menu === 'none' && !ui.phoneView && !ui.logOpen && !ui.report && !ui.sheet && !ui.auctionOpen
    && ui.selectedStore === undefined && ui.selectedObj === null && !(ui.mobile && ui.buildOpen);
}

// A saved lesson pause doubles as the resume point. The seen flag survives choosing Play.
function firstWarning(s: GameState) {
  if (s.modals.length || s.over || s.flags.owner) return;
  const bat = closeCall(s);
  if (bat) {
    if (!s.flags.lesson_recall && bat.state !== 'fleeing' && bat.calledOff !== shiftKey(s)) return 'recall';
    return;
  }
  if (!s.flags.lesson_inspection && s.inspections.length && visitQueue(s).visit?.state === 'scheduled') return 'inspection';
}

// A frame at high speed can go from a close call to a chase before the HUD redraws.
export function advanceWithWarnings(s: GameState, ui: AppState, minutes: number, allowPause: boolean, autoCamera: boolean) {
  if (!allowPause || !canInterrupt(ui) || s.flags.lesson_recall && s.flags.lesson_inspection) {
    tick(s, minutes);
    return false;
  }
  if (pauseForWarning(s, ui, autoCamera)) return true;
  while (minutes > 0 && !s.modals.length && !s.over) {
    const step = s.flags.lesson_recall ? minutes : Math.min(minutes, STEP_MINUTES);
    tick(s, step);
    if (pauseForWarning(s, ui, autoCamera)) return true;
    minutes -= step;
  }
  return false;
}

function pauseForWarning(s: GameState, ui: AppState, autoCamera: boolean) {
  const warning = firstWarning(s);
  if (!warning) return false;
  finishLesson(s, warning);
  ui.paused = true;
  ui.advancing = false;
  if (warning === 'inspection') {
    s.flags.guidePaused = visitQueue(s).visit.id;
  } else {
    s.flags.guidePaused = -1;
    const bat = closeCall(s)!;
    ui.closeCall = bat.id;
    if (autoCamera && (!ui.follow || ui.follow.target === bat.id)) {
      const guard = s.npcs.find((n) => n.id === bat.spottedBy);
      ui.view.layer = 0;
      ui.follow = null;
      ui.renderer?.centerOn((bat.x + (guard?.x ?? bat.x)) / 2, (bat.y + (guard?.y ?? bat.y)) / 2);
    }
  }
  return true;
}

function searchLesson(s: GameState, ui: AppState, visit: Inspection): Suggestion | undefined {
  const id = 'inspection';
  if (ui.view.inspectionId !== visit.id || ui.view.layer !== 1)
    return { id, text: 'Check the search area', control: 'visit' };
  const forecast = forecastInspection(s, visit);
  const item = forecast.exposed.find((o) => s.deck.some((deck, i) => {
    if (!deck || forecast.visible.has(i)) return false;
    const x = i % W, y = Math.floor(i / W);
    return !moveBlocked(s, o, x, y) && !haulPreview(s, o, x, y)?.late;
  }));
  if (!item || ui.selectedObj !== null && ui.selectedObj !== item.id) return;
  return { id, text: `${BUILD[item.type].name} in sight`, ...ui.selectedObj === item.id ? { control: 'move' } : { tile: item } };
}

function stock(ui: AppState, control: 'stock' | 'mood' | 'bid') {
  return ui.mobile && ui.sheet !== 'stats' ? 'stats' : control;
}

function build(ui: AppState, id: Lesson, text: string, item: BuildId | 'kiosk' | 'popup'): Suggestion {
  const business = item === 'kiosk' || item === 'popup';
  const category = business ? 'work' : BUILD[item].category;
  if (!ui.buildOpen) return { id, text, target: 'build' };
  if (ui.buildCategory !== category) return { id, text, target: category };
  return business ? { id, text, control: item } : { id, text, target: item };
}

function jobs(id: Lesson, text: string, shift: Shift, job?: JobId): Suggestion {
  return { id, text, shift, job, target: 'jobs' };
}

// A house can have dozens of candidate tiles. Reuse the result until its layout or power changes.
const fits = new WeakMap<ReturnType<typeof getDerived>, Map<BuildId, boolean>>();
function hasOutlet(s: GameState, item: BuildId) {
  const house = getDerived(s);
  const items = fits.get(house) ?? new Map<BuildId, boolean>();
  if (!items.has(item)) {
    items.set(item, s.deck.some((tile, i) => tile && previewPower(s, item, i % W, Math.floor(i / W), null)?.candidate.powered));
    fits.set(house, items);
  }
  return items.get(item);
}

function levelSuggestion(s: GameState, ui: AppState): Suggestion | undefined {
  const level = levelOf(s);
  if (level < (s.flags.guideFrom ?? 1) || !s.crew.some((c) => c.state !== 'away')) return;
  const afford = (item: BuildId) => canAfford(s, BUILD[item].cost, BUILD[item].parts) && hasOutlet(s, item);
  const working = (job: JobId) =>
    s.crew.some((c) => c.state !== 'away' && (scheduledJob(s, c, 'night') === job || scheduledJob(s, c, 'day') === job));
  const powered = (item: BuildId) => s.objects.some((o) => o.type === item && o.powered);
  const f = s.flags;
  switch (level) {
    case 2:
      if (!f.lesson_meal && !s.memories?.meal && !s.objects.some((o) => o.type === 'hot_plate') && afford('hot_plate'))
        return build(ui, 'meal', 'Serve a hot meal', 'hot_plate');
      break;
    case 3: {
      const job = hotTipTarget(s);
      if (!job || !s.score?.pageId || f.lesson_tip || f.firstTip || working(job)) return;
      if (ui.menu === 'jobs') return jobs('tip', 'Follow the Hot Tip', 'night', job);
      return { id: 'tip', text: 'Follow the Hot Tip', control: 'phone' };
    }
    case 4:
      if (f.lesson_bench || s.stats.goodsCrafted || freeSpace(s, 'goods') < LOT || working('tinker')) return;
      if (powered('workbench'))
        return s.parts >= TINKER_PARTS ? jobs('bench', 'Make goods at the Workbench', upcomingShift(s), 'tinker') : undefined;
      if (!s.objects.some((o) => o.type === 'workbench') && afford('workbench') && s.parts >= BUILD.workbench.parts! + TINKER_PARTS)
        return build(ui, 'bench', 'Set up a Workbench', 'workbench');
      break;
    case 5:
      if (f.lesson_tv) return;
      if (s.objects.some((o) => o.powered && BUILD[o.type].noise))
        return { id: 'tv', text: 'Check the Noise overlay', control: ui.mobile && ui.sheet !== 'view' ? 'menu' : 'noise' };
      if (!s.objects.some((o) => o.type === 'crt' || o.type === 'tv') && afford('crt')) return build(ui, 'tv', 'Set up a TV', 'crt');
      break;
    case 6:
      if (!s.goods || f.lesson_kiosk || f.firstKioskSale || working('kiosk')) return;
      if (s.business.kiosk) return jobs('kiosk', 'Make a kiosk sale', 'day', 'kiosk');
      if (s.cash >= KIOSK_COST) return build(ui, 'kiosk', 'Lease the Phone Charmz Kiosk', 'kiosk');
      break;
    case 7:
      if (!s.goods || f.lesson_ebay || s.stats.ebaySold || working('listings')) return;
      if (powered('pc') && s.crew.some((c) => c.state !== 'away' && !jobBlocked(s, c, 'listings')))
        return jobs('ebay', 'Sell on eBay', upcomingShift(s), 'listings');
      if (!s.objects.some((o) => o.type === 'pc') && afford('pc')) return build(ui, 'ebay', 'Set up a PC', 'pc');
      break;
    case 8: {
      if (f.lesson_raid || f.blackoutRaid) return;
      const crew = s.crew.filter((c) => c.state !== 'away' && c.calledOff !== shiftKey(s));
      const plan = blackoutPlan(s);
      const canRaid = (worker?: Crew) => JOBS.find((j) => fastRaid(j.id) && crew.some((c) => c !== worker && !jobBlocked(s, c, j.id)));
      if (!plan) {
        if (crew.some((c) => !jobBlocked(s, c, 'breakers') && canRaid(c) && blackoutPlan(s, c)?.overlap))
          return jobs('raid', 'Plan a blackout', 'night', 'breakers');
        return;
      }
      if (!plan.overlap || crew.some((c) => fastRaid(scheduledJob(s, c, 'night')))) return;
      const raid = canRaid(plan.worker);
      if (raid) return jobs('raid', 'Raid during the blackout', 'night', raid.id);
      break;
    }
    case 9:
      if (!f.lesson_popup && s.business.popupRoom < 0
        && s.rooms.some((r, i) => r.vacant && !r.popup && LAYOUT.rooms[i].kind === 'store' && s.cash >= storefront(i).cost))
        return build(ui, 'popup', 'Open a pop-up', 'popup');
      break;
    case 10:
      if (!f.lesson_bid) return { id: 'bid', text: 'Check the auction bid', control: stock(ui, 'bid') };
  }
}

export function suggestion(s: GameState, ui: AppState): Suggestion | undefined {
  if (s.over || s.modals.length || s.flags.owner || !ui.view.objectiveOpen || ui.view.hideUI) return;
  const f = s.flags;
  if (ui.view.build || ui.view.demolish || ui.view.knock || ui.view.dragStart) return;
  if (ui.closeCall !== null) {
    const bat = closeCall(s);
    if (bat && ui.paused && f.guidePaused === -1 && bat.state !== 'fleeing' && bat.calledOff !== shiftKey(s))
      return { id: 'recall', text: 'Call home', control: 'recall' };
    return;
  }
  if (ui.paused && f.guidePaused) {
    const visit = s.inspections.find((i) => i.id === f.guidePaused && i.state === 'scheduled');
    if (visit && ui.phoneView)
      return ui.phoneView.id === visit.pageId ? { id: 'inspection', text: 'Check the search area', control: 'locate' } : undefined;
    if (visit) return searchLesson(s, ui, visit);
  }
  if (ui.mobile && ui.buildOpen && f.auctionKnown) {
    const cue = levelSuggestion(s, ui);
    return cue?.target && cue.target !== 'jobs' || cue?.control === 'kiosk' || cue?.control === 'popup' ? cue : undefined;
  }
  if (ui.auctionOpen || ui.logOpen || ui.view.overlay !== 'none' || ui.view.xray) return;
  if (ui.phoneView) {
    if (!f.lesson_visitor && s.ladder.length) return { id: 'visitor', text: 'Someone’s at the ladder', control: 'reply' };
    if (levelOf(s) === 3) {
      const tip = levelSuggestion(s, ui);
      if (tip) return { ...tip, control: 'tip' };
    }
    return;
  }
  const away = s.crew.find((c) => c.state === 'away' && c.awayReason === 'escort');
  if (away && !f.lesson_escort && ui.menu === 'none' && !ui.report && (!ui.sheet || ui.sheet === 'crew'))
    return { id: 'escort', text: `Check on ${away.name}`, control: ui.mobile && ui.sheet !== 'crew' ? 'crew' : 'away' };
  // A recall before the first payout can leave the opening waiting for another night.
  const waiting = !f.auctionKnown && !f.firstHaul && s.objective === 2 && campaignDay(s) === 1;
  if (!f.auctionKnown && !waiting) return;
  if (s.inspections.some((i) => i.state !== 'done') || ui.selectedObj !== null) return;
  const meal = nextMeal(s);
  if (ui.report) {
    if (!f.lesson_shortage && ui.report === 'stock' && meal.fromStash < meal.need)
      return { id: 'shortage', text: 'Check the food stash', control: 'stockUp' };
    return;
  }
  const ri = s.rooms.findIndex((r) => !r.vacant && !r.popup && r.complaint >= 15 && (r.complaintCause === 'noises' || r.smellComplaint));
  if (!f.lesson_complaint && ri >= 0) {
    const text = `Check on ${roomLabel(s, ri)}`;
    if (ui.selectedStore === ri) return { id: 'complaint', text, control: 'source' };
    if (ui.view.layer === 1) return { id: 'complaint', text, control: 'mall' };
    const r = LAYOUT.rooms[ri];
    const tile = { x: Math.floor((r.x0 + r.x1) / 2), y: Math.floor((r.y0 + r.y1) / 2) };
    return { id: 'complaint', text, tile };
  }
  if (!f.lesson_shortage && (meal.bought || meal.missing))
    return { id: 'shortage', text: 'Check the food stash', control: stock(ui, 'stock') };
  if (!f.lesson_mood && (s.memories?.meal?.until ?? 0) > s.time) return { id: 'mood', text: 'Check crew Mood', control: stock(ui, 'mood') };
  if (!f.lesson_visitor && s.ladder.length)
    return { id: 'visitor', text: 'Someone’s at the ladder', control: 'phone' };
  if (s.lastMeal && campaignDay(s) === 1 && dayOf(s.lastMeal.time) === dayOf(s.time) && minuteOfDay(s.time) < 12 * 60) {
    if (!f.lesson_food && s.lastMeal.need) return { id: 'food', text: 'Check the next meal', control: stock(ui, 'stock') };
    if (f.auctionKnown && !f.lesson_morning && !f.guideDay && s.crew.some((c) => c.state !== 'away')
      && s.crew.every((c) => c.dayJob === 'rest'))
      return jobs('morning', 'Look over the day shift', 'day');
  }
  return f.auctionKnown ? levelSuggestion(s, ui) : undefined;
}
