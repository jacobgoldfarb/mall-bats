import { BUILD } from './defs';
import { earn, log, sfx } from './ops';
import type { GameState } from './state';

export interface Objective {
  text: string;
  hint: string;
  reward: number;
  done: (s: GameState) => boolean;
}

const deckCount = (s: GameState) => s.deck.reduce((a, b) => a + Number(!!b), 0);

export const GUIDE_LEN = 4;

export const OBJECTIVES: Objective[] = [
  { text: 'Lay 6 deck tiles', hint: 'Build (B) · Plywood Deck. Start at the hatch.', reward: 10, done: (s) => deckCount(s) >= 6 },
  { text: 'Set up a bed', hint: 'Place a Sleeping Bag on a deck. Any bed counts.', reward: 5,
    done: (s) => s.objects.some((o) => BUILD[o.type].beds) },
  {
    text: 'Earn your first dollar after closing',
    hint: 'Open the Job Board (J). Pick Fountain Fishing on the night shift.',
    reward: 10,
    done: (s) => !!s.flags.firstHaul,
  },
  {
    text: 'Power a Clip Lamp',
    hint: 'Power Splice · Build (B) → Base.',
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
