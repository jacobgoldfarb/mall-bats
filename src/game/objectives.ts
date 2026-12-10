import { BUILD } from './defs';
import { earn, log, sfx } from './ops';
import type { GameState } from './state';

export interface Objective {
  text: string;
  hint: string;
  reward: number;
  done: (s: GameState) => boolean;
}

const deckCount = (s: GameState) => s.deck.reduce((a, b) => a + b, 0);

export const GUIDE_LEN = 4;

export const OBJECTIVES: Objective[] = [
  { text: 'Lay 6 plywood decks', hint: 'Build menu (B), Plywood Deck. Drag out from the hatch.', reward: 10, done: (s) => deckCount(s) >= 6 },
  { text: 'Put down a Sleeping Bag', hint: 'Beds go on decks. Sleeping on bare plywood is miserable.', reward: 5, done: (s) => s.objects.some((o) => BUILD[o.type].beds) },
  {
    text: 'Work a night job and bring home the haul',
    hint: "Open the Job Board (J) and send someone Fountain Fishing. Stay out of Gary's flashlight.",
    reward: 10,
    done: (s) => !!s.flags.firstHaul,
  },
  {
    text: 'Power a Clip Lamp with a Power Splice',
    hint: 'Splices steal power from the store below. That store gets the bill.',
    reward: 10,
    done: (s) => s.objects.some((o) => o.type === 'lamp' && o.powered),
  },
  {
    text: 'Recruit a second Bat',
    hint: 'Build a second bed, then welcome a visitor at the ladder.',
    reward: 15,
    done: (s) => s.crew.length >= 2,
  },
  {
    text: 'Craft goods at a Workbench',
    hint: 'At Level 4, build a Workbench over a loud store and assign a Bat to Tinker.',
    reward: 25,
    done: (s) => s.stats.goodsCrafted > 0,
  },
  {
    text: 'Handle a ceiling inspection',
    hint: 'When a red zone appears, clear your gear out, leave a Decoy Raccoon, or post an Asbestos Sign.',
    reward: 25,
    done: (s) => s.stats.inspections > 0,
  },
  {
    text: 'Lease the Phone Charmz Kiosk',
    hint: 'At Level 6, open the Work tab in Build to lease a cart and sell goods by day.',
    reward: 50,
    done: (s) => s.business.kiosk,
  },
];

export function checkObjectives(s: GameState) {
  while (s.objective < OBJECTIVES.length && OBJECTIVES[s.objective].done(s)) {
    const o = OBJECTIVES[s.objective];
    if (o.reward) earn(s, o.reward);
    log(s, `Goal complete: ${o.text}${o.reward ? ` (+$${o.reward})` : ''}`, 'good');
    sfx('good');
    s.objective++;
  }
}

export function objectiveProgress(s: GameState): string {
  return s.objective === 0 ? `${Math.min(6, deckCount(s))}/6` : '';
}
