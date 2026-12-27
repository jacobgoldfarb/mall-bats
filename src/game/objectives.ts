import { BUILD } from './defs';
import { earn, log, sfx } from './ops';
import { scheduledJob } from './orders';
import type { GameState } from './state';

export interface Objective {
  text: string;
  hint: string;
  reward: number;
  done: (s: GameState) => boolean;
}

const deckCount = (s: GameState) => s.deck.reduce((a, b) => a + Number(!!b), 0);

export const OPENING_GOALS = 4;

export const OBJECTIVES: Objective[] = [
  { text: 'Lay 6 deck tiles', hint: 'Base → Plywood Deck. Drag from beside the hatch.', reward: 10, done: (s) => deckCount(s) >= 6 },
  { text: 'Set up a bed', hint: 'Home → Sleeping Bag. Place it on the plywood.', reward: 5,
    done: (s) => s.objects.some((o) => BUILD[o.type].beds) },
  {
    text: 'Earn your first night pay',
    hint: 'Pick Fountain Fishing on the night shift (J).',
    reward: 10,
    done: (s) => !!s.flags.firstHaul,
  },
  {
    text: `Power a ${BUILD.lamp.name}`,
    hint: `Home → ${BUILD.lamp.name}. Place it near the splice.`,
    reward: 10,
    done: (s) => s.objects.some((o) => o.type === 'lamp' && o.powered),
  },
  {
    text: 'Recruit a second Bat',
    hint: 'When someone asks to move in, press P and choose Reply.',
    reward: 15,
    done: (s) => s.crew.length >= 2,
  },
  {
    text: 'Craft goods at a Workbench',
    hint: 'Tinker at a powered Workbench.',
    reward: 25,
    done: (s) => s.stats.goodsCrafted > 0,
  },
  {
    text: 'Get through a ceiling inspection',
    hint: 'The Bats hide on their own.',
    reward: 25,
    done: (s) => s.stats.inspections > 0,
  },
  {
    text: 'Lease the Phone Charmz Kiosk',
    hint: 'Build (B) → Work.',
    reward: 50,
    done: (s) => s.business.kiosk,
  },
];

// Only the original goals pay cash. Keep their saved indices independent of the controls in the guide.
const startedBuilding = (s: GameState) => s.objective > 0 || s.flags.firstBoard !== undefined;
const dayAssigned = (s: GameState) => !!s.flags.guideDay || s.crew.some((c) => scheduledJob(s, c, 'day') !== 'rest');

const GUIDE = [
  { id: 'pan', text: 'Look around with WASD', hint: 'You can also drag with the right mouse button.', art: 'keys',
    done: (s: GameState) => !!s.flags.guidePan || startedBuilding(s) },
  { id: 'mall', text: 'Take a look downstairs', hint: 'Press Tab to see the mall.', art: 'atrium',
    done: (s: GameState) => !!s.flags.guideMall || startedBuilding(s) },
  { ...OBJECTIVES[0], id: 'deck', art: 'deck', done: (s: GameState) => s.objective >= 1 },
  { ...OBJECTIVES[1], id: 'bed', art: 'bed', done: (s: GameState) => s.objective >= 2 },
  { id: 'night', text: 'Assign a night job', hint: 'Open the Job Board (J). Try Fountain Fishing.', art: 'fountain',
    done: (s: GameState) => !!s.flags.firstHaul || s.crew.some((c) => scheduledJob(s, c, 'night') !== 'rest') },
  { id: 'day', text: 'Assign a day job', hint: 'Job Board (J) → Day shift. Try Busk at Center Court.', art: 'busk', done: dayAssigned },
  { ...OBJECTIVES[2], id: 'pay', art: 'fishing', done: (s: GameState) => s.objective >= 3 || OBJECTIVES[2].done(s) },
  { id: 'splice', text: 'Install a Power Splice', hint: 'Base → Power Splice. Place it on the plywood.', art: 'power',
    done: (s: GameState) => s.objective >= OPENING_GOALS || s.objects.some((o) => o.type === 'splice') },
  { ...OBJECTIVES[3], id: 'lamp', art: 'lamp', done: (s: GameState) => s.objective >= OPENING_GOALS },
] as const;

export const GUIDE_LEN = GUIDE.length;

export function guideStep(s: GameState) {
  if (s.flags.auctionKnown) return null;
  const index = GUIDE.findIndex((step) => !step.done(s));
  return index < 0 ? null : { ...GUIDE[index], number: index + 1 };
}

export function openingComplete(s: GameState) {
  return s.objective >= OPENING_GOALS && dayAssigned(s);
}

export function checkObjectives(s: GameState) {
  while (s.objective < OBJECTIVES.length && OBJECTIVES[s.objective].done(s)) {
    const o = OBJECTIVES[s.objective];
    if (o.reward) earn(s, o.reward);
    log(s, `Goal complete: ${o.text}${o.reward ? ` (+$${o.reward})` : ''}`, 'good');
    sfx(s, 'good');
    s.objective++;
  }
}

export function objectiveProgress(s: GameState): string {
  return s.objective === 0 ? `${Math.min(6, deckCount(s))}/6` : '';
}
