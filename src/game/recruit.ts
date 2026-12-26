import { ARCHETYPES, ARCHETYPE_WISH, MAX_BATS } from './defs';
import { LAYOUT } from './layout';
import { rand, unlock } from './ops';
import type { Candidate, Crew, GameState, Look } from './state';
import { hash2 } from './rng';
import { dayOf } from './time';
import { getDerived } from './world';

const SKINS = ['#f2d0b1', '#e0b08a', '#c68e62', '#a06a42', '#7a4e2e', '#5a3820', '#f7dcc5'];
const BOTTOMS = ['#2f4a7a', '#3a5a8a', '#22304a', '#5a5a5a', '#c8b48a', '#1a1a1a', '#6a7a9a'];
const SHOES = ['#eee', '#222', '#6a4a2a', '#c84b3a', '#3a3a3a'];

export function makeLook(s: GameState, arch: (typeof ARCHETYPES)[number] | null): Look {
  const top = arch
    ? rand(s).pick(arch.look.top)
    : rand(s).pick(['#ff8fb8', '#8fd0ff', '#b0ff8f', '#ffe08a', '#c84b3a', '#3a6ac8', '#eeeeee', '#222', '#a24bff', '#2aa6a0', '#ff9e1b']);
  const hair = arch ? rand(s).pick(arch.look.hair) : rand(s).pick(['#3a2a1a', '#e8c87a', '#111', '#7a4a2a', '#b03a1a', '#ddd', '#5a4a3a']);
  const hat = arch ? arch.look.hat : rand(s).chance(0.2) ? rand(s).pick(['trucker', 'cap', 'beanie', 'visor']) : undefined;
  return {
    skin: rand(s).pick(SKINS),
    hair,
    hairStyle: rand(s).int(0, 4),
    top,
    bottom: rand(s).pick(BOTTOMS),
    shoes: rand(s).pick(SHOES),
    hat,
    hatColor: rand(s).pick(['#c84b3a', '#222', '#3a6ac8', '#e8e8e8', '#2aa6a0', '#ff4fa3']),
    build: rand(s).range(0.9, 1.1),
  };
}

function availableNames(s: GameState, pool: readonly string[]) {
  const used = new Set([...s.crew.map((c) => c.name), ...s.ladder.map((v) => v.candidate.name)]);
  const free = pool.filter((name) => !used.has(name));
  return free.length ? free : pool;
}

// Older saves rolled every recruit from a mixed list. Leave the player and
// custom names alone and never consume simulation randomness during load.
const generatedNames = new Set(ARCHETYPES.flatMap((a) => a.names));

export function repairRecruitNames(s: GameState) {
  function repair(c: Pick<Candidate, 'name' | 'archetype' | 'sprite'>, id: number) {
    if (c.archetype === 'drifter' || !generatedNames.has(c.name)) return;
    if (c.sprite && c.sprite !== `char.crew.${c.archetype}`) return;
    const arch = ARCHETYPES.find((a) => a.id === c.archetype);
    if (!arch || arch.names.includes(c.name)) return;
    const choices = availableNames(s, arch.names);
    c.name = choices[Math.floor(hash2(id, s.seed) * choices.length)];
  }

  for (const c of s.crew) repair(c, c.id);
  for (const v of s.ladder) {
    const old = v.candidate.name;
    repair(v.candidate, v.id);
    const name = v.candidate.name;
    if (old === name) continue;
    for (const m of s.modals) {
      if (m.data?.visitor !== v.id) continue;
      m.title = m.title.replace(old, name);
      m.body = m.body.replaceAll(old, name);
    }
    for (const entry of [...s.log, ...(s.pager ?? [])]) {
      if (entry.id === v.pageId && entry.from === old) entry.from = name;
    }
  }
}

export function makeCandidate(s: GameState, archetypeId?: string, jitterStats = !archetypeId): Candidate {
  const pool = ARCHETYPES.filter((a) => !['drifter', 'santa', 'gary', 'grandma'].includes(a.id));
  const arch = archetypeId ? ARCHETYPES.find((a) => a.id === archetypeId)! : rand(s).pick(pool);
  const name = rand(s).pick(availableNames(s, arch.names));
  const jitter = (v: number) => jitterStats && v <= 5 ? Math.max(1, Math.min(5, v + rand(s).int(-1, 1))) : v;
  return {
    name,
    archetype: arch.id,
    stealth: jitter(arch.stealth),
    charm: jitter(arch.charm),
    handy: jitter(arch.handy),
    traits: [...arch.traits],
    bio: rand(s).pick(arch.bios),
    look: makeLook(s, arch),
  };
}

export const crewFull = (s: GameState) => s.crew.length >= MAX_BATS;

export function closeLadder(s: GameState) {
  s.ladder = [];
  s.modals = s.modals.filter((m) => m.art !== 'recruit');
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
  if (crewFull(s)) {
    closeLadder(s);
    unlock(s, 'FULL_HOUSE');
  }
  return crew;
}

export function bedCapacity(s: GameState): number {
  return getDerived(s).beds.reduce((a, b) => a + b.slots, 0);
}
