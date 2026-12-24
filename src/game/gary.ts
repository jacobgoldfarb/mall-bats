import { LAYOUT } from './layout';
import { log, sfx } from './ops';
import type { Crew, GameState, Npc } from './state';
import { dayOf, mallHours, minuteOfDay } from './time';

export function garyBreakfast(s: GameState) {
  if (!s.flags.garyDinner) return;
  delete s.flags.garyDinner;
  s.flags.garyCookiesUntil = s.time + 1440;
  log(s, 'A washed container by the hatch. Twelve cookies and a note. “I DIDN’T KNOW HOW MANY OF YOU THERE WERE. SO I MADE TWELVE. — GARY”',
    'good', { ...LAYOUT.hatch, layer: 1 });
}

export function knockBack(s: GameState, n: Npc, x: number, y: number) {
  if (!n.isGary || !s.gary.insider || Math.floor(n.x) !== x || Math.floor(n.y) !== y) return false;
  if (s.time - (s.flags.garyKnockAt ?? -Infinity) < 240) return false;
  s.flags.garyKnockAt = s.time;
  n.bubble = { text: 'Tap, tap.', until: s.time + 10 };
  sfx(s, 'knockBack');
  log(s, 'Tap, tap. A pause. Two taps from below.', 'good', { x, y, layer: 0 });
  return true;
}

function feedPet(s: GameState, gary: Npc | Crew, duration: number) {
  const { garyPetAt, garyFedAt } = s.flags;
  if (garyPetAt === undefined || s.time - (garyFedAt ?? garyPetAt) < 180) return;
  if ((gary.bubble?.until ?? 0) > s.time || gary.moving) return;
  s.flags.garyFedAt = s.time;
  s.flags.garyFeedingUntil = s.time + Math.min(8, duration);
  const age = dayOf(s.time) - dayOf(garyPetAt);
  gary.bubble = { text: age >= 14 ? 'Still hungry, pal?' : 'Supper time.', until: s.flags.garyFeedingUntil };
}

// Off the clock, Gary comes in through the south doors. Keep him out of
// the patrol list until closing so he can't spot or chase anyone here.
const commute = [[23, 23], [23, 16], [23, 15], [22, 15], [22, 11], [18, 11], [18, 3], [30, 3], [30, 2], [32, 2], [32, 1], [33, 1]];
const walkTime = commute.slice(1).map(([x, y], i) => 2 * Math.hypot(x - commute[i][0], y - commute[i][1]));
const listenTime = 8;
const commuteMinutes = walkTime.reduce((total, duration) => total + duration, listenTime);

export function onWayToWork(s: GameState) {
  if (s.gary.replaced) return;
  const hours = mallHours(dayOf(s.time));
  if (!hours) return;
  let elapsed = minuteOfDay(s.time) - hours.close + commuteMinutes;
  if (elapsed < 0 || elapsed >= commuteMinutes) return;
  for (let i = 1; i < commute.length; i++) {
    const [x, y] = commute[i - 1];
    if (i === 2) {
      if (elapsed < listenTime) return { x: x + 0.5, y: y + 0.5, facing: Math.PI, listening: true };
      elapsed -= listenTime;
    }
    const dx = commute[i][0] - x;
    const dy = commute[i][1] - y;
    const minutes = walkTime[i - 1];
    if (elapsed < minutes)
      return {
        x: x + 0.5 + dx * elapsed / minutes,
        y: y + 0.5 + dy * elapsed / minutes,
        facing: Math.atan2(dy, dx),
        listening: false,
      };
    elapsed -= minutes;
  }
}

export function rememberBusker(s: GameState) {
  if (s.gary.replaced || (s.flags.garyShows ?? 0) >= 2 || s.flags.garyShowDay === dayOf(s.time)) return;
  if (!s.crew.some((c) => c.state === 'working' && c.activeJob === 'busk' && c.layer === 0) || !onWayToWork(s)?.listening) return;
  s.flags.garyShowDay = dayOf(s.time);
  s.flags.garyShows = (s.flags.garyShows ?? 0) + 1;
}

export function offDutyGary(s: GameState) {
  if (s.flags.garyPetAt === undefined) return;
  const gary = s.crew.find((c) => c.archetype === 'gary');
  if (gary && gary.layer === 1 && (gary.state === 'leisure' || gary.state === 'idle') && !gary.hiding && gary.timer >= 3) {
    feedPet(s, gary, gary.timer);
  }
}

export function garyPatrol(s: GameState, n: Npc) {
  // Feed at an existing stop, keeping his route and detection timing intact.
  if (n.state === 'wait') {
    n.moving = false;
    if (n.timer >= 3) feedPet(s, n, n.timer);
  }
  if (n.state !== 'patrol' || !n.moving || (s.flags.garyShows ?? 0) < 2 || (n.bubble?.until ?? 0) > s.time) return;
  const spot = LAYOUT.spots.busk;
  if (s.time - (s.flags.garyWhistledAt ?? -Infinity) < 240 || Math.hypot(n.x - spot.x - 0.5, n.y - spot.y - 0.5) > 4) return;
  s.flags.garyWhistledAt = s.time;
  n.bubble = { text: '♪  ♫  ♪', until: s.time + 8 };
}
