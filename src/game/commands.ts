import { coverInspection, garyCanCover } from './inspect';
import { knockCeiling, feedTamagotchi, feedBlocked } from './npc';
import { BUILD, inBuildCatalogue, canRotate, mirroredRotation, validRotation, type Rotation, CARPETS, JOB, KIOSK_LEVEL, POPUP_LEVEL,
  isTipJob, type JobId, type BuildId } from './defs';
import { MAX_PER_SPOT, callOff, callAllHome, planJob, shiftKey, shiftNow } from './crew';
import { levelOf } from './ops';
import { orderDay, scheduledJob, routine, setAssignment, type Shift } from './orders';
import { resolveModal, showVisitor } from './events';
import { keepPlaying, leaseTenant } from './ending';
import { placeObject, demolishAt, moveObject, rotateObject, upgradeObject, clearJam } from './rules/construction';
import { buyFood, leaseKiosk, openPopup, updateObjectives } from './sim';
import { inBounds, idx, N } from './layout';
import { visitDrag } from './rules/drag';
import { forkGame } from './serialization';
import type { Crew, GameState } from './state';
import type { ChoiceAction } from './choices';

// Older replays supply the horizontal flip directly.
type Orientation = { rotation?: Rotation; flipped?: boolean };

function requestedRotation(type: BuildId, { rotation, flipped }: Orientation, current: Rotation = 0) {
  if (rotation !== undefined) return rotation;
  if (flipped === undefined) return current;
  return flipped ? mirroredRotation(type) : 0;
}

type Drag = { tiles: [number, number][] } & (
  | { type: 'buildArea'; item: 'deck' | 'carpet' | 'foam'; rotation?: Rotation; swatch?: number }
  | { type: 'demolishArea'; layer: 0 | 1 }
);

type Single =
  | { type: 'guideAction'; action: 'pan' | 'mall' }
  | { type: 'cancelJob'; crewId: number; shift: Shift }
  | { type: 'assignJob'; crewId: number; shift: Shift; job: JobId }
  | ({ type: 'build'; item: BuildId; x: number; y: number; swatch?: number } & Orientation)
  | ({ type: 'move'; objectId: number; x: number; y: number } & Orientation)
  | { type: 'rotate' | 'upgrade' | 'clearJam' | 'feed'; objectId: number }
  | { type: 'callHome'; crewId: number }
  | { type: 'callAllHome' }
  | { type: 'knock'; x: number; y: number }
  | { type: 'coverInspection'; inspectionId: number }
  | { type: 'keepPlaying' }
  | { type: 'demolish'; x: number; y: number; layer: 0 | 1 }
  | { type: 'buyFood'; quantity: number }
  | { type: 'leaseKiosk' }
  | { type: 'openPopup'; room: number }
  | { type: 'leaseTenant'; room: number; tenant: string }
  | { type: 'visit'; visitorId: number }
  | { type: 'resolveChoice'; modalId: number; choice: ChoiceAction };

export type Command = Single | Drag;

export function offered(s: GameState, shift: Shift, job: JobId) {
  if (job === 'gary' && s.gary.recruited) return false;
  const def = JOB[job];
  return (def.shift === shift || def.shift === 'both') && (!(def.only || isTipJob(job)) || orderDay(s, job) !== null);
}

function capacity(s: GameState, job: JobId) {
  const def = JOB[job];
  if (isTipJob(job)) return s.score?.usesLeft ?? 0;
  if (job === 'breakers') return 1;
  if (def.spot) return MAX_PER_SPOT;
  if (def.home) return Math.max(1, s.objects.filter((o) => def.home!.includes(o.type) && o.powered).length);
  return Infinity;
}

// Scheduling a future job is legal even when the Bat cannot work it right now.
export function staffing(s: GameState, selected: Crew | null, shift: Shift, job: JobId) {
  const crew = s.crew.filter((c) => c.state !== 'away');
  const staff = crew.filter((c) => scheduledJob(s, c, shift) === job);
  const once = orderDay(s, job) !== null;
  const cap = capacity(s, job);
  // A temporary absence or one-off order keeps a regular spot. County releases return to Rest.
  const reserved = once || !Number.isFinite(cap)
    ? []
    : s.crew.filter((c) =>
      (c.state !== 'away' || c.awayReason === 'escort' || c.awayReason === 'probation')
      && routine(c, shift) === job && !staff.includes(c) && c !== selected
    );
  const off = selected && shiftNow(s) === shift && selected.calledOff === shiftKey(s);
  const unavailable = off && once
    ? `${selected.name} is off this shift`
    : staff.length + reserved.length >= cap
    ? 'Full'
    : null;
  return { staff, cap, reserved, once, off, unavailable };
}

// Check replay input before the first mutation. A repeated demolition coordinate
// could otherwise remove both the object and the deck underneath.
function validDrag(a: Drag) {
  if (a.type === 'buildArea' && !['deck', 'carpet', 'foam'].includes(a.item)) return false;
  if (a.type === 'demolishArea' && a.layer !== 0 && a.layer !== 1) return false;
  if (!Array.isArray(a.tiles) || !a.tiles.length || a.tiles.length > N) return false;
  const seen = new Set<number>();
  for (const tile of a.tiles) {
    if (!Array.isArray(tile) || tile.length !== 2) return false;
    const [x, y] = tile;
    if (!Number.isInteger(x) || !Number.isInteger(y) || !inBounds(x, y) || seen.has(idx(x, y))) return false;
    seen.add(idx(x, y));
  }
  return true;
}

// A drag is one player action. Its reward cannot pay for more tiles in the same drag.
export function executeDrag(s: GameState, a: Drag) {
  if (!validDrag(a)) return { count: 0, short: false, error: 'Invalid drag' };
  let lastError: string | null = null;
  let short = false;
  const count = visitDrag(a.tiles, (x, y) => {
    const error = a.type === 'buildArea'
      ? apply(s, { type: 'build', item: a.item, rotation: a.rotation, swatch: a.swatch, x, y })
      : apply(s, { type: 'demolish', layer: a.layer, x, y });
    if (error === 'Not enough cash') short = true;
    if (error && (error !== 'Nothing to remove' || !lastError)) lastError = error;
    return !error;
  });
  if (count) updateObjectives(s);
  return { count, short, error: count ? null : lastError ?? 'Out of bounds' };
}

export function execute(s: GameState, a: Command): string | null {
  if (a.type === 'buildArea' || a.type === 'demolishArea') return executeDrag(s, a).error;
  const error = apply(s, a);
  if (error === null && (a.type === 'build' || a.type === 'move' || a.type === 'demolish')) updateObjectives(s);
  return error;
}

function apply(s: GameState, a: Single): string | null {
  if (a.type === 'keepPlaying' && s.over?.endless) {
    keepPlaying(s);
    return null;
  }
  if (s.over || a.type === 'keepPlaying') return 'Game over';
  if (a.type === 'resolveChoice') return resolveModal(s, a.modalId, a.choice) ? null : 'Choice unavailable';
  if (s.modals.length) return 'Decision pending';
  switch (a.type) {
    case 'guideAction': {
      if (a.action === 'pan') s.flags.guidePan = 1;
      else if (a.action === 'mall') s.flags.guideMall = 1;
      else return 'Unavailable';
      return null;
    }
    case 'callHome': {
      const c = s.crew.find((c) => c.id === a.crewId);
      if (!c || c.state === 'away') return 'Unavailable';
      callOff(s, c);
      return null;
    }
    case 'callAllHome':
      return callAllHome(s) ? null : 'Nobody is out in the mall';
    case 'coverInspection': {
      const ins = s.inspections.find((i) => i.id === a.inspectionId);
      if (!ins || ins.state !== 'scheduled' || !garyCanCover(s, ins)) return 'Unavailable';
      coverInspection(s, ins);
      return null;
    }
    case 'rotate':
    case 'upgrade':
    case 'clearJam':
    case 'feed': {
      const o = s.objects.find((o) => o.id === a.objectId);
      if (!o) return 'Unavailable';
      if (a.type === 'upgrade') return upgradeObject(s, o);
      if (a.type === 'clearJam') return o.jammed ? clearJam(s, o) : 'Unavailable';
      if (a.type === 'rotate') return rotateObject(o);
      if (o.type !== 'tamagotchi') return 'Unavailable';
      const error = feedBlocked(s, o);
      if (error) return error;
      feedTamagotchi(s, o);
      return null;
    }
    case 'cancelJob': {
      const c = s.crew.find((c) => c.id === a.crewId);
      if (!c || c.state === 'away' || (a.shift !== 'night' && a.shift !== 'day')) return 'Unavailable';
      const job = scheduledJob(s, c, a.shift);
      if (job === 'rest') return null;
      // A one-off reserved its old spot. It can return even if a workstation lost power.
      setAssignment(s, c, a.shift, job === routine(c, a.shift) ? 'rest' : routine(c, a.shift));
      return null;
    }
    case 'assignJob': {
      const c = s.crew.find((c) => c.id === a.crewId);
      if (!Object.hasOwn(JOB, a.job) || (a.shift !== 'night' && a.shift !== 'day') || !c || c.state === 'away'
        || !offered(s, a.shift, a.job)) return 'Unavailable';
      if (!isTipJob(a.job) && levelOf(s) < JOB[a.job].level) return `Unlocks at Level ${JOB[a.job].level}`;
      if (scheduledJob(s, c, a.shift) === a.job) return null;
      const { unavailable } = staffing(s, c, a.shift, a.job);
      if (unavailable) return unavailable;
      const returningFromOrder = a.shift === 'night' && c.nightOrder?.job === 'rest' && c.state === 'toHome'
        && c.layer === 0 && !c.hiding && c.climb <= 0;
      setAssignment(s, c, a.shift, a.job);
      if (a.shift === 'day' && a.job !== 'rest' && !s.flags.auctionKnown) s.flags.guideDay = 1;
      if (returningFromOrder && planJob(s, c) !== 'rest') {
        c.state = 'idle';
        c.timer = 0;
      }
      return null;
    }
    case 'visit': {
      const visitor = s.ladder.find((v) => v.id === a.visitorId);
      if (!visitor) return 'Visitor left';
      showVisitor(s, visitor);
      s.flags.lesson_visitor = 1;
      return null;
    }
    case 'buyFood':
      if (!Number.isSafeInteger(a.quantity) || a.quantity <= 0) return 'Invalid quantity';
      return buyFood(s, a.quantity);
    case 'leaseKiosk':
      return levelOf(s) < KIOSK_LEVEL ? `Unlocks at Level ${KIOSK_LEVEL}` : leaseKiosk(s);
    case 'openPopup':
      return levelOf(s) < POPUP_LEVEL ? `Unlocks at Level ${POPUP_LEVEL}` : openPopup(s, a.room);
    case 'leaseTenant':
      return leaseTenant(s, a.room, a.tenant);
    case 'knock':
    case 'build':
    case 'demolish':
    case 'move': {
      if (!Number.isInteger(a.x) || !Number.isInteger(a.y)) return 'Out of bounds';
      if (a.type === 'knock') return knockCeiling(s, a.x, a.y);
      if (a.type === 'demolish') return demolishAt(s, a.x, a.y, a.layer);
      if (a.rotation !== undefined && !validRotation(a.rotation)) return 'Unavailable';
      if (a.type === 'move') {
        const o = s.objects.find((o) => o.id === a.objectId);
        if (!o) return 'Nothing to move';
        const error = moveObject(s, o, a.x, a.y);
        if (!error && canRotate(o.type)) o.rotation = requestedRotation(o.type, a, o.rotation);
        return error;
      }
      if (!Object.hasOwn(BUILD, a.item)) return 'Unknown item';
      const def = BUILD[a.item];
      if (!inBuildCatalogue(s, def) || levelOf(s) < def.level) return 'Unavailable';
      if (a.swatch !== undefined && (!Number.isInteger(a.swatch) || a.swatch < 0 || a.swatch >= CARPETS.length)) return 'Invalid colour';
      return placeObject(s, a.item, a.x, a.y, requestedRotation(a.item, a), a.swatch);
    }
  }
}

export function preview(s: GameState, command: Command) {
  const state = forkGame(s);
  const error = execute(state, command);
  return { error, state };
}
