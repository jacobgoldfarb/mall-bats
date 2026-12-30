import { markDeck, uncover } from '../homeDetails';
import { BUILD, CARPETS, CLEAR_JAM_PARTS, UPGRADES, canRotate, nextRotation, type Rotation, type BuildId } from '../defs';
import { goTo, moveAgent, freeSpace } from '../crew';
import { decoyPrice, inActiveInspection, isInspecting, signUsesLeft } from '../inspect';
import { C_OPEN, LAYOUT, N, W, H, idx, inBounds } from '../layout';
import { remember } from '../needs';
import { levelOf, log, sfx, unlock, worldCue } from '../ops';
import type { Crew, GameState, Placed } from '../state';
import { markDirty, previewPower, setDeckTile, removeObjects, relocateObject, addObject, canPlace, getDerived, originalStoreOpen,
  revalidateRoutes, trimStorage } from '../world';

export function upgradeBlocked(s: GameState, o: Placed): string | null {
  const up = UPGRADES[o.type];
  if (!up) return 'Cannot be upgraded';
  if (o.upgraded) return 'Already upgraded';
  if (o.haul) return 'Move in progress';
  if (up.level && levelOf(s) < up.level) return `Unlocks at Level ${up.level}`;
  if (up.target?.power && up.target.power > (BUILD[o.type].power ?? 0)) {
    const plan = previewPower(s, up.target.id, o.x, o.y, o.id);
    if (!plan?.candidate.powered) return 'Needs ' + up.target.power + 'W';
    if (plan.disconnected.length) return 'Would cut power to ' + BUILD[plan.disconnected[0].type].name;
  }
  return null;
}

export function upgradeObject(s: GameState, o: Placed): string | null {
  const up = UPGRADES[o.type];
  if (!up) return 'Cannot be upgraded';
  const blocked = upgradeBlocked(s, o);
  if (blocked) return blocked;
  if (s.cash < up.cash) return `Needs $${up.cash}`;
  if (s.parts < up.parts) return `Needs ${up.parts} parts`;
  s.cash -= up.cash;
  s.parts -= up.parts;
  log(s, `${BUILD[o.type].name} · ${up.name} installed.`, 'good', { x: o.x, y: o.y, layer: 1 });
  if (up.target) {
    const before = getDerived(s).nooks.length;
    o.type = up.target.id;
    o.catalogueCost = up.target.cost;
    markDirty(s);
    afterPlacement(s, o, before);
  } else {
    o.upgraded = true;
    markDirty(s);
  }
  sfx(s, 'build');
  return null;
}

const wishNotes: Partial<Record<BuildId, string>> = {
  futon: 'claimed the side by the wall.',
  bean_bag: 'sank into the bean bag. Two socks stuck out.',
  lava_lamp: 'named the big blob.',
  card_table: 'dealt everybody in.',
  tv: 'wrote their initials on the good controller.',
  workbench: 'sorted the screws into muffin tins.',
  disco_ball: 'asked for the lights off.',
  xmas: 'left the lights up.',
  heater: 'put a pair of mittens on the heater.',
  hammock: 'called dibs on the hammock.',
  hot_tub: 'hung a towel on the ladder.',
  dartboard: 'put a strip of tape on the floor.',
};

export function checkWishes(s: GameState) {
  for (const c of s.crew) {
    if (c.wishDone || !c.wish) continue;
    const gift = s.objects.find((o) => o.type === c.wish && o.powered);
    if (!gift) continue;
    c.wishDone = true;
    remember(s, 'wish', c.name + ' got a ' + BUILD[c.wish].name, 8);
    log(s, `${c.name} ${wishNotes[c.wish] ?? 'got a ' + BUILD[c.wish].name + '.'}`, 'good', { x: gift.x, y: gift.y, layer: 1 });
    worldCue(s, { kind: 'wish', name: c.name, x: gift.x + 0.5, y: gift.y + 0.5, layer: 1 });
    sfx(s, 'good');
  }
}

export function clearJam(s: GameState, o: Placed): string | null {
  if (s.parts < CLEAR_JAM_PARTS) return `Needs ${CLEAR_JAM_PARTS} parts`;
  s.parts -= CLEAR_JAM_PARTS;
  o.jammed = false;
  return null;
}

const CARPET_UPGRADE = BUILD.carpet.cost - BUILD.deck.cost;

export const buildCost = (s: GameState, type: BuildId, x: number, y: number) =>
  type === 'carpet' && inBounds(x, y) && s.deck[idx(x, y)] === 1
    ? CARPET_UPGRADE
    : (type === 'raccoon' && inBounds(x, y) ? decoyPrice(s, LAYOUT.roomAt[idx(x, y)]) : BUILD[type].cost);

export function checkWallToWall(s: GameState) {
  const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  if (LAYOUT.ceilingKind.every((k, i) => k !== C_OPEN || i === hatch || !!s.deck[i])) unlock(s, 'WALL_TO_WALL');
}

export function placeObject(s: GameState, type: BuildId, x: number, y: number, rotation: Rotation = 0, swatch = 0): string | null {
  const err = canPlace(s, type, x, y);
  if (err) return err;
  const { parts = 0 } = BUILD[type];
  const cost = buildCost(s, type, x, y);
  if (s.cash < cost) return 'Not enough cash';
  if (s.parts < parts) return `Needs ${parts} parts`;
  s.cash -= cost;
  s.parts -= parts;
  if (type === 'deck' || type === 'carpet') {
    setDeckTile(s, idx(x, y), type === 'deck' ? 1 : 2 + swatch % CARPETS.length);
    markDeck(s, idx(x, y));
    worldCue(s, { kind: 'build', x: x + 0.5, y: y + 0.5, layer: 1 });
    if (type === 'carpet' && s.deck.filter((v) => v >= 2).length >= 100) unlock(s, 'SHOES_OFF');
    checkWallToWall(s);
    return null;
  }
  installObject(s, type, x, y, rotation);
  return null;
}

// Purchases and gifts can both complete a room or a Bat's wish.
export function installObject(s: GameState, type: BuildId, x: number, y: number, rotation: Rotation = 0) {
  const nooksBefore = getDerived(s).nooks.length;
  const obj = addObject(s, type, x, y, canRotate(type) ? rotation : 0);
  afterPlacement(s, obj, nooksBefore);
  return obj;
}

export function rotateObject(o: Placed) {
  if (o.haul || !canRotate(o.type)) return 'Unavailable';
  o.rotation = nextRotation(o.rotation);
  return null;
}

function wouldDisconnectDeck(s: GameState, rx: number, ry: number): boolean {
  const removeI = idx(rx, ry);
  const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  const seen = new Set([hatch]);
  const queue = [hatch];
  while (queue.length) {
    const cur = queue.pop()!;
    const cx = cur % W;
    const cy = Math.floor(cur / W);
    for (const [nx, ny] of [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ]) {
      if (!inBounds(nx, ny)) continue;
      const n = idx(nx, ny);
      if (n === removeI || seen.has(n) || !s.deck[n]) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  for (let i = 0; i < N; i++) if (i !== removeI && s.deck[i] && !seen.has(i)) return true;
  return false;
}

// Correct a new placement for free during its first ten game minutes.
export function moveCost(s: GameState, o: Placed, x?: number, y?: number) {
  if (BUILD[o.type].portable || (x === o.x && y === o.y) || s.time - (o.placedAt ?? -Infinity) < 10) return 0;
  return Math.ceil(BUILD[o.type].cost / 10);
}

export const MOVE_ENERGY = 5;
const availableMover = (c: Crew) =>
  c.layer === 1 && c.energy >= MOVE_ENERGY && c.climb <= 0
  && !['away', 'hauling', 'evacuating', 'toErrand', 'errand', 'fleeing'].includes(c.state);

export function cancelHaul(s: GameState, o: Placed) {
  s.cash += o.haul!.fee;
  delete o.haul;
  log(s, 'Move interrupted. The fee was refunded.', 'warn');
}

export function advanceHaul(s: GameState, bat: Crew, o: Placed, dt: number) {
  const haul = o.haul!;
  const interrupted = s.inspections.some(isInspecting)
    || bat.path.slice(bat.pathI).some((n) => n < N || (!s.deck[n - N] && n - N !== idx(LAYOUT.hatch.x, LAYOUT.hatch.y)));
  if (!interrupted && !moveAgent(bat, haul.lifting ? 0.16 : 0.34, dt)) return;
  if (!interrupted && !haul.lifting && goTo(s, bat, [N + idx(haul.x, haul.y)]) && bat.path.every((n) => n >= N)) {
    haul.lifting = true;
    bat.thought = 'Carrying ' + BUILD[o.type].name;
    return;
  }
  bat.state = 'idle';
  bat.timer = 0;
  bat.thought = '';
  bat.path = [];
  bat.moving = false;
  if (interrupted || !haul.lifting || canPlace(s, o.type, haul.x, haul.y, o)) return cancelHaul(s, o);
  bat.energy = Math.max(0, bat.energy - MOVE_ENERGY);
  delete o.haul;
  finishMove(s, o, haul.x, haul.y);
}

export function moveBlocked(s: GameState, o: Placed, x: number, y: number): string | null {
  if (BUILD[o.type].floor) return 'Floor gear stays where it was set up';
  if (o.haul) return 'Move in progress';
  if (o.x === x && o.y === y) return null;
  if (!BUILD[o.type].portable && inActiveInspection(s, o.x, o.y)) return 'Wait until the inspection ends to move this.';
  const error = canPlace(s, o.type, x, y, o);
  if (error) return error;
  const fee = moveCost(s, o, x, y);
  if (s.cash < fee) return 'Needs $' + fee;
  if (fee && s.inspections.some(isInspecting)) return 'Wait for the ladder to come down';
  if (fee && !s.crew.some(availableMover)) return `Needs a Bat upstairs with ${MOVE_ENERGY} energy`;
  return null;
}

// Walk the same two paths as a real mover on a copy. The item remains exposed
// until delivery and is refunded if the inspector arrives early.
export function haulPreview(s: GameState, o: Placed, x: number, y: number) {
  const carrier = s.crew.find(availableMover);
  if (!carrier || !moveCost(s, o, x, y)) return null;
  const copy = { ...carrier };
  const leg = (tx: number, ty: number, speed: number) => {
    if (!goTo(s, copy, [N + idx(tx, ty)]) || copy.path.some((n) => n < N)) return Infinity;
    let distance = 0;
    for (const n of copy.path.slice(1)) {
      const px = n % W + 0.5, py = Math.floor((n - N) / W) + 0.5;
      distance += Math.hypot(px - copy.x, py - copy.y);
      copy.x = px;
      copy.y = py;
    }
    return distance / speed;
  };
  const minutes = Math.ceil(leg(o.x, o.y, 0.34) + leg(x, y, 0.16) + 1);
  const late = s.inspections.some((i) => i.state === 'scheduled' && s.time + minutes >= i.at);
  return { name: carrier.name, minutes, late };
}

export function moveObject(s: GameState, o: Placed, x: number, y: number): string | null {
  const err = moveBlocked(s, o, x, y);
  if (err || (o.x === x && o.y === y)) return err;
  const fee = moveCost(s, o, x, y);
  if (!fee) return finishMove(s, o, x, y);
  const bat = s.crew.find(availableMover)!;
  if (!goTo(s, bat, [N + idx(o.x, o.y)]) || bat.path.some((n) => n < N)) {
    bat.path = [];
    bat.state = 'idle';
    return 'No ceiling route';
  }
  bat.useObj = -1;
  bat.timer = 0;
  bat.state = 'hauling';
  bat.thought = 'Moving ' + BUILD[o.type].name;
  s.cash -= fee;
  o.haul = { bat: bat.id, x, y, fee, lifting: false };
  return null;
}

function finishMove(s: GameState, o: Placed, x: number, y: number) {
  const nooksBefore = getDerived(s).nooks.length;
  uncover(s, o);
  relocateObject(s, o, x, y);
  releaseUsers(s, o);
  if (BUILD[o.type].drop) revalidateRoutes(s);
  afterPlacement(s, o, nooksBefore);
  return null;
}

function afterPlacement(s: GameState, { id, type, x, y }: Placed, nooksBefore: number) {
  if (!BUILD[type].floor) worldCue(s, { kind: 'build', x: x + 0.5, y: y + 0.5, layer: 1 });
  const { nooks } = getDerived(s);
  const formed = nooks.find((n) => n.members.some((m) => m.id === id));
  if (formed && nooks.length > nooksBefore) {
    log(s, `${formed.def.name} is set up.`, 'good', { x, y, layer: 1 });
    sfx(s, 'good');
  }
  if (type === 'pc' && LAYOUT.roomAt[idx(x, y)] === LAYOUT.roomIndex['ebgamez'] && originalStoreOpen(s, LAYOUT.roomIndex.ebgamez)
    && !s.flags.t1Noted)
  {
    s.flags.t1Noted = 1;
    log(s, "Picked up EB Games' T1 line through the floor. Listings fly up.", 'good', { x, y, layer: 1 });
  }
  checkWishes(s);
}

function releaseUsers(s: GameState, o: Placed) {
  for (const c of s.crew) {
    if (c.useObj !== o.id && !(c.bedId === o.id && (c.state === 'sleeping' || c.state === 'toBed'))) continue;
    c.useObj = -1;
    c.state = 'idle';
    c.timer = 0;
    c.path = [];
    c.moving = false;
  }
}

// Older saves predate catalogueCost. Keep their original resale values.
const LEGACY_COSTS: Partial<Record<BuildId, number>> = {
  crate: 12,
  lamp: 10,
  bean_bag: 25,
  card_table: 20,
  hot_plate: 35,
  futon: 70,
  fridge: 85,
  heater: 50,
  bunk: 140,
  hammock: 95,
  lava_lamp: 30,
  dartboard: 35,
  tv: 120,
  disco_ball: 90,
  ball_pit: 120,
  arcade: 180,
  throne: 375,
  hot_tub: 220,
  workbench: 150,
  siphon: 180,
  foam: 16,
  fan: 22,
  raccoon: 25,
  asbestos: 40,
  wet_floor: 15,
  tamagotchi: 30,
  drip_bucket: 45,
  periscope: 90,
  scanner: 220,
  pc: 260,
  pod: 285,
  battery: 320,
};

export function removalCash(item: BuildId | Placed) {
  if (item === 'deck') return 3;
  if (typeof item === 'string') return Math.floor(BUILD[item].cost * 0.6);
  const def = BUILD[item.type];
  const cost = item.catalogueCost ?? LEGACY_COSTS[item.type] ?? def.cost;
  const remaining = def.deterUses ? Math.max(0, signUsesLeft(item)) / def.deterUses : 1;
  return Math.floor(cost * 0.6 * remaining);
}

export function deckRemovalBlocked(s: GameState, x: number, y: number): string | null {
  if (!s.deck[idx(x, y)]) return 'Nothing to remove';
  if (s.crew.some((c) => c.layer === 1 && Math.floor(c.x) === x && Math.floor(c.y) === y)) return 'Someone is standing there';
  if (s.objects.some((o) => o.haul?.x === x && o.haul.y === y)) return 'Reserved for a move';
  if (wouldDisconnectDeck(s, x, y)) return 'Would cut off part of home';
  return null;
}

export function demolishAt(s: GameState, x: number, y: number, layer: 0 | 1 = 1): string | null {
  if (!inBounds(x, y)) return 'Out of bounds';
  const i = idx(x, y);
  const d = getDerived(s);
  const obj = (layer === 0 ? d.floorAt : d.objAt).get(i);
  if (obj) {
    if (layer === 1 && inActiveInspection(s, x, y)) return 'Wait for the ladder to come down';
    if (obj.haul) return 'Move in progress';
    uncover(s, obj);
    removeObjects(s, new Set([obj]));
    s.cash += removalCash(obj);
    releaseUsers(s, obj);
    for (const c of s.crew) if (c.bedId === obj.id) c.bedId = -1;
    trimStorage(s);
    s.parts += Math.min(freeSpace(s, 'parts'), Math.floor((BUILD[obj.type].parts ?? 0) / 2));
    if (BUILD[obj.type].drop) revalidateRoutes(s);
    return null;
  }
  if (layer === 0) return 'Nothing to remove';
  const err = deckRemovalBlocked(s, x, y);
  if (err) return err;
  s.cash += removalCash(s.deck[i] >= 2 ? 'carpet' : 'deck');
  setDeckTile(s, i, 0);
  revalidateRoutes(s);
  return null;
}

export function deckCount(s: GameState) {
  let n = 0;
  for (let i = 0; i < W * H; i++) if (s.deck[i]) n++;
  return n;
}
