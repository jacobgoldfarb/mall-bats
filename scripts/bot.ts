import { assertInvariants } from './invariants';
import { newGame } from '../src/game/create';
import { manage } from '../src/dev/autopilot';
import { execute } from '../src/game/commands';
import { LAYOUT } from '../src/game/layout';
import { auctionBid, levelOf } from '../src/game/ops';
import { tick } from '../src/game/sim';
import { dayOf, formatDate, minuteOfDay } from '../src/game/time';
import type { Difficulty } from '../src/game/state';

const difficulty = (process.argv[2] ?? 'normal') as Difficulty;
const seed = Number(process.argv[3] ?? 7);
const verbose = process.argv.includes('-v');
const s = newGame({ name: 'Jace' }, difficulty, seed);

const report = process.argv.includes('--report');
const pressure = { samples: 0, watchful: 0, concerned: 0, wanted: 0, peak: 0, mood: 0, low: 0, great: 0, parts: 0, outOfStock: 0 };
const visits: Record<string, number> = {};
const orders = new Set<number>();
let nov22: { cash: number; level: number; crew: number; mood: number; suspicion: number; spotted: number } | undefined;

let lastDay = -1;
let logSeen = 0; // LOGALL
while (!s.over) {
  while (s.modals.length) {
    const m = s.modals[0];
    const c = m.choices.find((x) => !x.disabled && x.action !== 'gary_insider') ?? m.choices.find((x) => !x.disabled)!;
    if (verbose) console.log(`  [modal] ${m.title} -> ${c.label}`);
    const err = execute(s, { type: 'resolveChoice', modalId: m.id, choice: c.action });
    if (err) throw new Error(err);
  }
  if (minuteOfDay(s.time) % 60 < 5) manage(s, 'good');
  tick(s, 5);
  assertInvariants(s);
  if (report) {
    for (const i of s.inspections) {
      if (orders.has(i.id)) continue;
      orders.add(i.id);
      const cause = i.reason.includes('routine ceiling') ? 'routine' : i.kind;
      visits[cause] = (visits[cause] ?? 0) + 1;
    }
    if (!nov22 && s.time >= 52 * 1440 + 720) {
      nov22 = { cash: Math.floor(s.cash), level: levelOf(s), crew: s.crew.length, mood: Math.round(s.mood),
        suspicion: Math.round(s.suspicion), spotted: s.stats.spotted };
    }
    if (dayOf(s.time) >= 31 && !s.over) {
      pressure.samples++;
      pressure.watchful += Number(s.suspicion >= 20);
      pressure.concerned += Number(s.suspicion >= 40);
      pressure.peak = Math.max(pressure.peak, s.suspicion);
      pressure.wanted += Number(s.crew.some((c) => c.state !== 'away' && c.heat >= 60));
      pressure.mood += s.mood;
      pressure.low += Number(s.mood < 30);
      pressure.great += Number(s.mood >= 80);
      pressure.parts += s.parts;
      pressure.outOfStock += Number(s.goods < 1);
    }
  }
  if (process.argv.includes('-l')) {
    for (const l of s.log)
      if (l.id > logSeen && (l.kind === 'bad' || l.kind === 'warn'))
        console.log(
          `    ${formatDate(dayOf(l.t))} ${Math.floor((l.t % 1440) / 60)}:${String(Math.floor(l.t % 60)).padStart(2, '0')} ${l.text} ${
            l.focus ? `@${l.focus.x},${l.focus.y}` : ''
          }`,
        );
    logSeen = s.log.at(-1)?.id ?? logSeen;
  }
  const d = dayOf(s.time);
  if (d !== lastDay) {
    lastDay = d;
    if (verbose || d % 7 === 0)
      console.log(
        `${formatDate(d).padEnd(18)} cash=$${s.cash.toFixed(0).padStart(6)} earned=$${s.totalEarned.toFixed(0).padStart(6)} yday=$${
          (s.dailyIncome.at(-1) ?? 0).toString().padStart(5)
        } lv=${levelOf(s)} food=${String(s.food).padStart(3)} parts=${s.parts} goods=${s.goods} sus=${
          s.suspicion.toFixed(1).padStart(5)
        } crew=${s.crew.length} bid=$${auctionBid(s)} caught=${s.stats.caught} spotted=${s.stats.spotted} insp=${s.stats.inspections}`,
      );
  }
}
console.log('OVER:', s.over.title,
  `cash=$${s.cash.toFixed(0)} bid=$${auctionBid(s)} day=${dayOf(s.time)}${
    s.over.margin !== undefined ? ` margin=${Math.round(s.over.margin * 100)}%` : ''
  }`);
console.log('stats', s.stats);
console.log(
  'complaints',
  s.rooms.map((r, i) => [LAYOUT.rooms[i].id, Math.round(r.complaint)]).filter((x) => (x[1] as number) > 5),
);
console.log('mood', s.mood.toFixed(0), 'missedMeals', s.missedMeals, s.crew.map((c) => `${c.name}: Heat ${c.heat.toFixed(0)}`).join(' '));
if (verbose) { for (const l of s.log.slice(-60)) console.log(`  [${l.kind}] ${l.text}`); }
if (report)
  console.log('REPORT', JSON.stringify({
    seed,
    result: s.over.title,
    cash: s.cash,
    margin: s.over.margin,
    nov22,
    spotted: s.stats.spotted,
    escorts: s.stats.escorts ?? 0,
    probations: s.stats.probations ?? 0,
    caught: s.stats.caught,
    visits,
    ...pressure,
  }));
