import { LAYOUT, idx } from './layout';
import { log } from './ops';
import { roomToTalk } from './retail';
import type { Crew, GameState, Npc, Placed } from './state';
import { dayOf, md } from './time';
import { lineOfSight } from './world';

// Keep the actor a child for the whole visit, including before Lou spots them.
const shoppers = ['teen', 'dad', 'mom', 'prep', 'biz', 'kid', 'senior', 'scene'];
export const shopperRole = (n: Npc) => shoppers[n.id % shoppers.length];
export const hotDogAd = { x: 24.25, y: 5.9 };

function bystander(s: GameState, c: Crew, child = false) {
  return s.npcs.find((n) =>
    n.kind === 'shopper' && n.state !== 'gone' && n.state !== 'eating'
    && !n.purchase && (!child || shopperRole(n) === 'kid') && Math.hypot(n.x - c.x, n.y - c.y) < 2.8
    && lineOfSight(n.x, n.y, c.x, c.y) && roomToTalk(s, n)
  );
}

export function mallEncounters(s: GameState) {
  const day = dayOf(s.time);
  for (const c of s.crew) {
    if (c.layer !== 0 || c.state === 'away' || c.climb > 0) continue;
    if (c.archetype === 'searz' && c.state === 'working' && c.activeJob === 'returns' && !s.flags.searsHello) {
      const clerk = s.npcs.find((n) => n.kind === 'clerk' && n.route === LAYOUT.roomIndex.searz && n.state === 'tending');
      if (clerk && roomToTalk(s, clerk)) {
        clerk.bubble = { text: `${c.name}! How’ve you been?`, until: s.time + 13, tone: 'happy' };
        s.flags.searsHello = 1;
      }
    }
    if (c.archetype === 'santa' && s.flags.santaDay !== day && (c.state === 'working' || c.state === 'toWork')) {
      const [m, d] = md(day);
      const kid = m === 12 && d === 24 && bystander(s, c, true);
      if (kid) {
        kid.bubble = { text: 'Santa?', until: s.time + 10 };
        s.flags.santaDay = day;
        s.flags.shushAt = s.time;
        s.flags.santaKid = kid.id;
      }
    }
    // Day guards can't spot a mascot. Let the Bat blend in for a photo
    // while working the sample counter, without changing stealth or timers.
    if (c.costume?.id === 'hotdog' && (c.hiding || !c.moving) && s.flags.photoDay !== day
      && Math.hypot(c.x - hotDogAd.x, c.y - hotDogAd.y) < 2.5)
    {
      const shopper = bystander(s, c);
      if (shopper) {
        s.flags.photoDay = day;
        s.flags.photoAt = s.time;
        s.flags.photographer = shopper.id;
        s.flags.mascot = c.id;
        shopper.bubble = { text: 'Hold still.', until: s.time + 10 };
      }
    }
  }
}

// Only one outstanding parcel. A later sale can't change what the buyer got.
const feedback = [
  'Fast shipping. Item smells faintly of french fries.',
  'Packed in a pretzel box. Thanks for the salt.',
  'Found a little paw print on the packing slip.',
  'Excellent seller. Why is the return address a food court?',
  'Arrived dry despite the water stain on the box.',
  'Wrapped in a Sears receipt. My dad used to work there.',
];
export function mailedParcel(s: GameState) {
  if (s.flags.reviewDue !== undefined || s.time < (s.flags.nextReview ?? 0)) return;
  const choices = [3];
  if (s.flags.garyGiftDay !== undefined || s.objects.some((o) => o.type === 'hot_plate' && o.usedUntil > s.time - 1440 && o.usedUntil > 0))
    choices.push(0);
  if (s.flags.hjx_pretzel !== undefined) choices.push(1);
  if (s.flags.ferret) choices.push(2);
  if (s.objects.some((o) => o.type === 'drip_bucket')) choices.push(4);
  if (s.flags.searsHello) choices.push(5);
  const fresh = choices.filter((i) => !((s.flags.reviews ?? 0) & (1 << i)));
  if (!fresh.length) return;
  s.flags.lastReview = fresh.at(-1)!;
  s.flags.reviews = (s.flags.reviews ?? 0) | (1 << s.flags.lastReview);
  s.flags.reviewDue = dayOf(s.time) + 3;
}

export function morningMail(s: GameState) {
  const day = dayOf(s.time);
  if (day >= (s.flags.walletThanks ?? Infinity)) {
    delete s.flags.walletThanks;
    s.flags.dogCard = log(s, 'A thank-you card at Lost & Found. “Max insisted you have a copy.”', 'info', { ...LAYOUT.spots.lostfound,
      layer: 0 });
  }
  if (day >= (s.flags.reviewDue ?? Infinity)) {
    log(s, `eBay ★★★★★ “${feedback[s.flags.lastReview ?? 0]}”`, 'info');
    delete s.flags.reviewDue;
    s.flags.nextReview = s.time + 4 * 1440;
  }
}

export function lastHome(s: GameState, c: Crew) {
  if (c.state !== 'toHome' || c.workedNight === undefined) return;
  const others = s.crew.filter((b) => b !== c && b.state !== 'away');
  if (!others.length || !others.every((b) => b.state === 'sleeping')) return;
  s.flags.quietBat = c.id;
  s.flags.quietUntil = s.time + 30;
  const lamps = s.objects.filter((o) => o.type === 'lamp' && o.powered);
  const distance = (o: Placed) => Math.hypot(o.x + 0.5 - c.x, o.y + 0.5 - c.y);
  const nearest = lamps.sort((a, b) => distance(a) - distance(b))[0];
  if (nearest) {
    s.flags.bedtimeLamp = nearest.id;
    s.flags.lampOffAt = s.time + 5;
  }
}

export const tiptoeing = (s: GameState, c: Crew) =>
  c.layer === 1 && c.id === s.flags.quietBat
  && s.time < (s.flags.quietUntil ?? 0) && (c.state === 'toBed' || c.state === 'toLeisure');

export const lampAsleep = (s: GameState, o: Placed) => o.id === s.flags.bedtimeLamp && s.time >= (s.flags.lampOffAt ?? Infinity);

export function bedtime(s: GameState) {
  const f = s.flags;
  if (f.bedtimeLamp !== undefined && s.crew.some((c) =>
    c.state !== 'sleeping' && c.state !== 'away'
    && !(c.id === f.quietBat && s.time < (f.quietUntil ?? 0) && (c.state === 'toHome' || c.state === 'idle' || tiptoeing(s, c)))
  )) {
    delete f.bedtimeLamp;
  }
  if (s.time < (f.pillowAt ?? -Infinity) + 240) return;
  for (const c of s.crew) {
    if (c.state !== 'sleeping' || !c.traits.includes('lightsleeper')) continue;
    const snorer = s.crew.find((b) =>
      b !== c && b.state === 'sleeping' && b.traits.includes('snorer')
      && Math.hypot(c.x - b.x, c.y - b.y) < 2.6 && b.bubble?.text === 'ZZZ' && b.bubble.until > s.time
    );
    if (!snorer) continue;
    f.pillowAt = s.time;
    f.pillowFrom = idx(Math.floor(c.x), Math.floor(c.y));
    f.pillowTo = idx(Math.floor(snorer.x), Math.floor(snorer.y));
    break;
  }
}
