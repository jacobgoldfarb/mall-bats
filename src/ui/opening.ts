import type { AppState } from '../app';
import { shiftKey, shiftNow } from '../game/crew';
import { BUILD, type BuildCategory, type BuildId } from '../game/defs';
import { guideStep, OBJECTIVES } from '../game/objectives';
import { scheduledJob } from '../game/orders';
import type { GameState } from '../game/state';
import { dayOf, formatClock, mallHours, nightStart, phaseAt } from '../game/time';

export type GuideTarget = 'build' | 'ceiling' | 'jobs' | 'play' | BuildCategory | BuildId | null;
type GuideView = Pick<AppState, 'buildOpen' | 'buildCategory' | 'paused'> & {
  view: Pick<AppState['view'], 'layer' | 'build' | 'moving' | 'objectiveOpen'>;
};

function openingAction(s: GameState, step: NonNullable<ReturnType<typeof guideStep>>) {
  if ('item' in step && s.cash >= BUILD[step.item].cost) return 'build';
  const off = shiftNow(s) === 'night' ? shiftKey(s) : null;
  const available = s.crew.filter((c) => c.state !== 'away' && c.calledOff !== off);
  if (!available.length) return null;
  const earning = available.some((c) => {
    const job = scheduledJob(s, c, 'night');
    return job === 'fountain' || job === 'vending' || job === 'arcade' || job === 'lostfound' || job === 'zalez'
      || (job === 'score' && s.score?.cash);
  });
  return earning ? 'play' : 'jobs';
}

export function guideShift(s: GameState, step: ReturnType<typeof guideStep>) {
  if (step?.id === 'day') return 'day';
  return step && openingAction(s, step) === 'jobs' ? 'night' : null;
}

export function openingPrompt(s: GameState, ui: GuideView) {
  const step = guideStep(s);
  if (!step) return null;
  const prompt = (target: GuideTarget, hint: string) => ({ step, target: ui.view.objectiveOpen ? target : null, hint });
  const action = openingAction(s, step);
  if (!action) {
    const waiting = s.crew.some((c) => c.state !== 'away') ? 'Off this shift' : 'Crew away';
    return { ...prompt(null, ''), step: { ...step, text: waiting } };
  }
  if (action === 'build' && 'item' in step) {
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
  if (action === 'jobs') return prompt('jobs', 'item' in step ? OBJECTIVES[2].hint : step.hint);
  if (ui.paused) return prompt('play', 'Start the clock (Space).');
  const hours = mallHours(dayOf(s.time));
  if (hours && phaseAt(s.time) === 'closing') return prompt(null, `Night shift starts at ${formatClock(nightStart(hours.close))}.`);
  return prompt(null, '');
}
