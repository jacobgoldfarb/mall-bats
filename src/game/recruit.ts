import { ARCHETYPES, ARCHETYPE_WISH, FIRST_NAMES } from './defs';
import { LAYOUT } from './layout';
import { rand, unlock } from './ops';
import type { Candidate, Crew, GameState, Look } from './state';
import { dayOf } from './time';
import { getDerived } from './world';

const SKINS = ['#f2d0b1', '#e0b08a', '#c68e62', '#a06a42', '#7a4e2e', '#5a3820', '#f7dcc5'];
const BOTTOMS = ['#2f4a7a', '#3a5a8a', '#22304a', '#5a5a5a', '#c8b48a', '#1a1a1a', '#6a7a9a'];
const SHOES = ['#eee', '#222', '#6a4a2a', '#c84b3a', '#3a3a3a'];

export function makeLook(arch: (typeof ARCHETYPES)[number] | null): Look {
  const top = arch ? rand.pick(arch.look.top) : rand.pick(['#ff8fb8', '#8fd0ff', '#b0ff8f', '#ffe08a', '#c84b3a', '#3a6ac8', '#eeeeee', '#222', '#a24bff', '#2aa6a0', '#ff9e1b']);
  const hair = arch ? rand.pick(arch.look.hair) : rand.pick(['#3a2a1a', '#e8c87a', '#111', '#7a4a2a', '#b03a1a', '#ddd', '#5a4a3a']);
  const hat = arch ? arch.look.hat : rand.chance(0.2) ? rand.pick(['trucker', 'cap', 'beanie', 'visor']) : undefined;
  return {
    skin: rand.pick(SKINS),
    hair,
    hairStyle: rand.int(0, 4),
    top,
    bottom: rand.pick(BOTTOMS),
    shoes: rand.pick(SHOES),
    hat,
    hatColor: rand.pick(['#c84b3a', '#222', '#3a6ac8', '#e8e8e8', '#2aa6a0', '#ff4fa3']),
    build: rand.range(0.9, 1.1),
  };
}

export function makeCandidate(s: GameState, archetypeId?: string, jitterStats = !archetypeId): Candidate {
  const pool = ARCHETYPES.filter((a) => !['drifter', 'santa', 'gary', 'grandma'].includes(a.id));
  const arch = archetypeId ? ARCHETYPES.find((a) => a.id === archetypeId)! : rand.pick(pool);
  const used = new Set(s.crew.map((c) => c.name));
  let name = rand.pick(FIRST_NAMES);
  for (let i = 0; i < 10 && used.has(name); i++) name = rand.pick(FIRST_NAMES);
  if (arch.id === 'grandma') name = rand.pick(['Doris', 'Mildred', 'Bev', 'Lorraine']);
  if (arch.id === 'santa') name = 'Big Lou';
  if (arch.id === 'gary') name = 'Gary';
  const jitter = (v: number) => Math.max(1, Math.min(5, v + (jitterStats ? rand.int(-1, 1) : 0)));
  return {
    name,
    archetype: arch.id,
    stealth: jitter(arch.stealth),
    charm: jitter(arch.charm),
    handy: jitter(arch.handy),
    traits: [...arch.traits],
    bio: rand.pick(arch.bios),
    look: makeLook(arch),
  };
}

export function addCrew(s: GameState, c: Candidate, at?: { x: number; y: number; layer: 0 | 1 }): Crew {
  const arch = ARCHETYPES.find((a) => a.id === c.archetype)!;
  const pos = at ?? { x: LAYOUT.hatch.x, y: LAYOUT.hatch.y, layer: 1 as const };
  const crew: Crew = {
    id: s.nextId++,
    x: pos.x + 0.5,
    y: pos.y + 0.5,
    layer: pos.layer,
    path: [],
    pathI: 0,
    goal: -1,
    facing: 0,
    look: c.look,
    moving: false,
    climb: 0,
    name: c.name,
    archetype: c.archetype,
    sprite: c.sprite,
    title: arch.title,
    bio: c.bio,
    stealth: c.stealth,
    charm: c.charm,
    handy: c.handy,
    traits: c.traits,
    energy: 75,
    heat: 0,
    dayJob: 'rest',
    nightJob: 'rest',
    activeJob: 'rest',
    jobCooldown: {},
    state: 'idle',
    timer: 0,
    workTimer: 0,
    useObj: -1,
    carrying: { cash: 0, food: 0, parts: 0, goods: 0 },
    detect: 0,
    bedId: -1,
    awayUntil: 0,
    joinedDay: dayOf(s.time),
    earned: 0,
    thought: 'Settling in',
    spottedBy: -1,
    waitUntil: 0,
    calledOff: '',
    hiding: false,
    replanAt: 0,
    camWait: 0,
    xp: { stealth: 0, charm: 0, handy: 0 },
    wish: ARCHETYPE_WISH[c.archetype],
    wishDone: false,
  };
  s.crew.push(crew);
  s.stats.peakCrew = Math.max(s.stats.peakCrew, s.crew.length);
  if (s.crew.length >= 8) unlock(s, 'FULL_HOUSE');
  return crew;
}

export function bedCapacity(s: GameState): number {
  return getDerived(s).beds.reduce((a, b) => a + b.slots, 0);
}
