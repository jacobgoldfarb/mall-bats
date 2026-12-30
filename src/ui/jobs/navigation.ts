import { app, refresh, selectBuild } from '../../app';
import { audio } from '../../audio/audio';
import type { JobId } from '../../game/defs';
import { guideStep } from '../../game/objectives';
import { upcomingShift, type Shift } from '../../game/orders';
import { suggestion } from '../lessons';
import { guideShift } from '../opening';
import { shiftJobs } from './jobOffer';

export function openJobs(crewId: typeof app.view.selectedCrew, shift?: Shift, scrollToJob?: JobId) {
  if (app.view.build || app.view.knock || app.view.demolish) selectBuild(null);
  app.jobsDragged = null;
  const s = app.state!;
  const solo = s.crew.length === 1 && s.crew[0].state !== 'away' ? s.crew[0].id : null;
  app.jobsCrew = crewId === 'bandit' ? null : crewId ?? solo;
  const guided = app.view.objectiveOpen ? guideShift(s, guideStep(s)) : null;
  app.jobsShift = shift ?? guided ?? suggestion(s, app)?.shift ?? app.jobsShift ?? upcomingShift(s);
  app.jobsPreview = scrollToJob && shiftJobs(s, app.jobsShift).open.some((j) => j.id === scrollToJob) ? scrollToJob : undefined;
  app.menu = 'jobs';
  refresh();
}

export function selectJobsShift(shift: Shift) {
  if (app.jobsShift === shift) return;
  app.jobsPreview = undefined;
  app.jobsShift = shift;
  audio.play('click');
  refresh();
}

export function closeJobs() {
  if (app.state?.lastMeal && app.jobsShift === 'day') app.state.flags.lesson_morning = 1;
  app.menu = 'none';
  app.jobsDragged = null;
  app.jobsPreview = undefined;
  refresh();
}
