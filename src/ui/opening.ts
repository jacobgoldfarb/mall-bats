import type { AppState } from '../app';
import { BUILD, type BuildCategory, type BuildId } from '../game/defs';
import { guideStep } from '../game/objectives';
import { scheduledJob } from '../game/orders';
import type { GameState } from '../game/state';
import { dayOf, formatClock, mallHours, nightStart, phaseAt } from '../game/time';

export type GuideTarget = 'build' | 'ceiling' | 'jobs' | 'play' | BuildCategory | BuildId | null;
type GuideView = Pick<AppState, 'buildOpen' | 'buildCategory' | 'paused'> & {
  view: Pick<AppState['view'], 'layer' | 'build' | 'moving' | 'objectiveOpen'>;
};

function needsNightPay(s: GameState) {
  return !s.crew.some((c) => {
    const job = scheduledJob(s, c, 'night');
    return job === 'fountain' || job === 'vending' || job === 'arcade' || job === 'lostfound' || job === 'zalez'
      || (job === 'score' && s.score?.cash);
  });
}

export function guideShift(s: GameState, step: ReturnType<typeof guideStep>) {
  if (step?.id === 'night' || step?.id === 'day') return step.id;
  if (step?.id === 'pay' && needsNightPay(s)) return 'night';
  return null;
}

export function openingPrompt(s: GameState, ui: GuideView) {
  const step = guideStep(s);
  if (!step) return null;
  const prompt = (target: GuideTarget, hint: string) => ({ step, target: ui.view.objectiveOpen ? target : null, hint });
  if ('item' in step) {
    const item = BUILD[step.item];
    if (ui.view.layer === 0) return prompt('ceiling', 'Back to the ceiling (Tab).');
    if (ui.view.build === step.item && ui.view.moving === null) {
      if (step.id === 'deck' && s.deck.some(Boolean)) return prompt(null, 'Drag from the edge of the plywood.');
      return prompt(null, step.hint);
    }
    if (!ui.buildOpen) return prompt('build', `Build (B) → ${item.name}`);
    if (ui.buildCategory !== item.category)
      return prompt(item.category, `${item.category === 'structure' ? 'Base' : 'Home'} → ${item.name}`);
    return prompt(step.item, item.name);
  }
  if (guideShift(s, step)) return prompt('jobs', step.hint);
  if (ui.paused) return prompt('play', 'Start the clock (Space).');
  const hours = mallHours(dayOf(s.time));
  if (hours && phaseAt(s.time) === 'closing') return prompt(null, `Night shift starts at ${formatClock(nightStart(hours.close))}.`);
  return prompt(null, '');
}
