import { freeSpace, goTo, moveAgent } from './crew';
import { LAYOUT, N, W, idx } from './layout';
import { log, rand } from './ops';
import { roomToTalk } from './retail';
import { hash2 } from './rng';
import { dayOf, mallHours, minuteOfDay } from './time';
import type { GameState, Npc, Pet } from './state';
import { blocksWalking, getDerived } from './world';

export const BANDIT_SKILLS = { stealth: 5, charm: 5, handy: 0 } as const;

const SCURRY_SPEED = 0.5;
const WANDER_RADIUS = 6;
const HEEL_RADIUS = 1.5;
const NAP_CHANCE = 0.3;
const SNACKS = [
  'half a soft pretzel',
  'a sleeve of Bagel Bites',
  'a single chicken nugget',
  'a handful of NY Fries, mostly intact',
  'a bag of Funyuns',
  'three A&W onion rings',
];

export const RAID_DURATION = 13;
const TRAYS: Record<string, [string, string]> = {
  sbarrito: ['an A&W onion ring', 'My onion ring!'],
  teriyaki: ['half an egg roll', 'He got the crispy end!'],
  cinnabomb: ['a handful of NY Fries, mostly intact', 'Hey! My fries!'],
  jubilee: ['a chunk of waffle cone', 'Hey! My cone!'],
};

// A single seated witness, well after the order and the table greeting.
// Keep the haul until the usual morning delivery, even across a save.
export function raidTray(s: GameState, n: Npc) {
  const pet = s.pet;
  if (!s.flags.ferret || !pet || pet.raid || pet.napping || n.meal === undefined) return;
  // Only the front tables have a clear run out into the concourse.
  if (n.y < 9 || n.x > 27 || !roomToTalk(s, n)) return;
  const day = dayOf(s.time);
  const minute = minuteOfDay(s.time);
  const hours = mallHours(day);
  if (!hours || minute < 11.5 * 60 + hash2(day, s.seed) * 90 || minute >= hours.close - 15) return;
  const tray = TRAYS[LAYOUT.rooms[n.meal].id];
  if (!tray) return;
  const [snack, protest] = tray;
  const lines = ['AAAH! A FERRET!', protest, 'Under the table!', 'Oh, it’s you.', 'Eek! My ankle!', 'Fine. Just one.', 'He took it to go.'];
  const text = lines[(Math.floor(hash2(s.seed, 41) * lines.length) + day) % lines.length];
  n.bubble = { text, until: s.time + 11, tone: 'info' };
  pet.raid = { at: s.time, diner: n.id, x: n.x, y: n.y, snack };
}

// Show the dash out from under the chair without disturbing the ceiling
// path, wander timers or simulation random stream.
export function visibleBandit(s: GameState): Pet | undefined {
  if (!s.flags.ferret) return;
  const pet = s.pet ?? atHatch();
  const raid = pet.raid;
  if (!raid || s.time >= raid.at + RAID_DURATION) return pet;
  const age = s.time - raid.at;
  const dash = Math.min(1, age / 2);
  const run = Math.max(0, (age - 7) / (RAID_DURATION - 7));
  // Pass on the near side of the two palms.
  const west = raid.x === 22.5;
  const x = raid.x + (raid.x === 24.5 ? 1.8 : 0.65) * dash + (west ? 0 : 1.55 * run);
  const y = raid.y + 1.1 * dash + (west ? 1.55 * run : 0);
  return { ...pet, x, y, layer: 0, moving: dash < 1 || run > 0, napping: false, facing: west ? Math.PI / 2 : 0 };
}

const atHatch = (): Pet => ({
  name: 'Bandit',
  x: LAYOUT.hatch.x + 0.5,
  y: LAYOUT.hatch.y + 0.5,
  layer: 1,
  path: [],
  pathI: 0,
  goal: -1,
  facing: 0,
  moving: false,
  climb: 0,
  napping: false,
  timer: 0,
});

const onPlywood = (s: GameState, b: Pet) => {
  const i = idx(Math.floor(b.x), Math.floor(b.y));
  return s.deck[i] > 0 || i === idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
};

function wanderTarget(s: GameState, b: Pet): number | null {
  const awake = s.crew.filter((c) => c.layer === 1 && c.state !== 'away' && c.state !== 'sleeping');
  const heel = awake.length > 0 && rand(s).chance(0.5);
  const near = heel ? rand(s).pick(awake) : b;
  const radius = heel ? HEEL_RADIUS : WANDER_RADIUS;
  const d = getDerived(s);
  const tiles: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!s.deck[i]) continue;
    const o = d.objAt.get(i);
    if (o && blocksWalking(o)) continue;
    if (Math.hypot((i % W) + 0.5 - near.x, Math.floor(i / W) + 0.5 - near.y) <= radius) tiles.push(N + i);
  }
  return tiles.length ? rand(s).pick(tiles) : null;
}

export function updateBandit(s: GameState, dt: number) {
  if (!s.flags.ferret) return;
  if (!s.pet || !onPlywood(s, s.pet)) s.pet = { ...atHatch(), raid: s.pet?.raid };
  const b = s.pet;
  if (b.pathI < b.path.length) {
    moveAgent(b, SCURRY_SPEED, dt);
    return;
  }
  b.moving = false;
  b.timer -= dt;
  if (b.timer > 0) return;
  b.napping = !b.napping && rand(s).chance(NAP_CHANCE);
  if (b.napping) {
    b.timer = rand(s).range(60, 180);
    return;
  }
  const target = wanderTarget(s, b);
  if (target !== null && goTo(s, b, [target]) && b.path.some((n) => n < N)) b.path = [];
  b.timer = rand(s).range(4, 20);
}

export function banditForage(s: GameState) {
  if (!s.flags.ferret) return;
  const at = s.pet && { x: Math.floor(s.pet.x), y: Math.floor(s.pet.y), layer: 1 as const };
  const raid = s.pet?.raid;
  // Keep the same one random draw each morning, even on a successful raid.
  const fallback = rand(s).pick(SNACKS);
  const snack = raid?.snack ?? fallback;
  const pet = s.pet;
  if (pet) delete pet.raid;
  // On days without a witness downstairs, a nearby Bat can greet him instead.
  if (pet && !raid && !pet.napping) {
    const bat = s.crew.find((c) =>
      c.layer === 1 && !c.hiding && (c.state === 'idle' || c.state === 'leisure' || c.state === 'eating')
      && (c.bubble?.until ?? 0) <= s.time && Math.hypot(c.x - pet.x, c.y - pet.y) <= 2
    );
    if (bat) {
      const lines = ['Good boy, Bandit.', 'Did you pay for that?', 'Drop it. Drop it.'];
      bat.bubble = { text: lines[dayOf(s.time) % lines.length], until: s.time + 9 };
    }
  }
  if (!freeSpace(s, 'food')) {
    log(s, `Bandit dragged ${snack} back through the vents. The stash was full, so he ate it.`, 'info', at);
    return;
  }
  s.food += 1;
  log(s, `Bandit dragged ${snack} back through the vents. +1 food.`, 'good', at);
}
