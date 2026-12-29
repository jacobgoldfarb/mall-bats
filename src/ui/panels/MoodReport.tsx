import { app, refresh, selectBuild, switchLayer } from '../../app';
import { GREAT_MOOD, LOW_MOOD, MEALTIME_PRICE, moodReport, nextMeal } from '../../game/needs';
import { upcomingShift } from '../../game/orders';
import type { GameState } from '../../game/state';
import { formatClock } from '../../game/time';
import { openJobs } from '../jobs/navigation';

function browse(category: 'living' | 'food') {
  app.report = undefined;
  selectBuild(null);
  switchLayer(1);
  app.buildCategory = category;
  app.sheet = undefined;
  app.buildOpen = true;
  refresh();
}

type Factor = ReturnType<typeof moodReport>['lines'][number];

function FactorRow({ s, line }: { s: GameState; line: Factor }) {
  const { value, label, link, until } = line;
  const mark = <b aria-hidden="true">{value > 0 ? '✓' : '↓'}</b>;
  const style = 'mood-factor ' + (value > 0 ? 'good' : 'bad');
  if (Array.isArray(link)) {
    return (
      <div class={style}>
        {mark}
        <span>{label}</span>
        <div class="mood-bats">
          {link.map((c) => (
            <button key={c.id} title={`Job Board · ${c.name}`} onClick={() => {
              app.report = undefined;
              openJobs(c.id, upcomingShift(s));
            }}>
              {c.name} ↗
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (link) {
    return (
      <button class={style} onClick={() => browse(link)} title={link === 'living' ? 'Home' : 'Food'}>
        {mark}
        <span>{label}</span>
        <span>{until && <small>{Math.ceil((until - s.time) / 60)}h </small>}↗</span>
      </button>
    );
  }
  return (
    <div class={style}>
      {mark}
      <span>{label}</span>
      {until && <small>{Math.ceil((until - s.time) / 60)}h</small>}
    </div>
  );
}

export function MoodReport({ s }: { s: GameState }) {
  const { lines } = moodReport(s);
  const meal = nextMeal(s);
  const status = s.missedMeals ? 'Hungry' : s.mood >= GREAT_MOOD ? 'Thriving' : s.mood < LOW_MOOD
    ? 'Miserable'
    : s.mood >= 60
    ? 'Happy'
    : 'Getting by';
  return (
    <>
      <div class="mood-head">
        <strong>{status}</strong>
        <b>{Math.round(s.mood)} / 100</b>
      </div>
      {!!s.flags.packing && <b class="bad">Someone’s packing up to leave.</b>}
      <div class="mood-factors">
        {lines.filter((line) => line.value < 0).map((line) => <FactorRow s={s} line={line} />)}
        {lines.filter((line) => line.value > 0).map((line) => <FactorRow s={s} line={line} />)}
      </div>
      {s.lastMeal?.loss
        ? <div class="bad">Last meal · {s.lastMeal.eaten}/{s.lastMeal.need} portions · −{s.lastMeal.loss} Mood</div>
        : null}
      <h4>Next meal · {formatClock(meal.hour * 60)}</h4>
      <div class="report-row">
        <span>{meal.fromStash}/{meal.need} from the stash</span>
        {meal.bought > 0 && <b class="warn">${meal.bought * MEALTIME_PRICE} at mealtime</b>}
      </div>
      {meal.missing > 0 && <b class="bad">{meal.missing} {meal.missing === 1 ? 'portion' : 'portions'} missing</b>}
      <div class="report-links">
        <button class="btn small ghost" onClick={() => browse('living')}>Furnish home</button>
        <button class="btn small ghost" onClick={() => browse('food')}>Stock up</button>
      </div>
    </>
  );
}
