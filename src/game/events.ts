import { encodeChoice, type ChoiceAction } from './choices';
import { closeDays, samClosureDay } from './lastShift';
import { ARCHETYPES, JOB, TENANT_BY_ID, TRAITS, type JobId } from './defs';
import { inventoryStores, fountainDrained, fountainReopening } from './rules/nightClosures';
import { ZELLERS_RETURN_PARTS } from './rules/rewards';
import { BAIL_HOURS, jobBlocked, addCrew, freeSpace, goTo, makeCandidate } from './crew';
import { HIJINX_HOURS, resolveHijinx, startHijinx } from './hijinx';
import { isOwner, resolveAuction, tenantRent } from './ending';
import { scheduleNear } from './inspect';
import { idx, LAYOUT } from './layout';
import { cancelHaul } from './rules/construction';
import { addMood, canAffordFood, mealNeed, spendFood } from './needs';
import { pastime } from './downtime';
import { crewFull } from './recruit';
import { clearFriesAssignments } from './orders';
import { auctionBid, earn, levelOf, log, moment, pa, phone, pushModal, rand, sfx, unlock } from './ops';
import type { Candidate, Choice, GameState, NightScore, Visitor } from './state';
import { AUCTION_DAY, HALLOWEEN, MALL_SANTA, campaignDay, startDay, dayOf, formatClock, formatDeadline, mallHours, md } from './time';
import { ACCESS_STAFF, changeTenant, nearestWalkableInRoom, nodeOf, originalStoreOpen, removeObjects } from './world';

const LADDER_DAYS = 3;
export const DECLINE_VISITOR_LABEL = 'Get lost';

export const FOOD_CHOICES = {
  recruit: { cost: 3, label: 'Welcome to the ceiling' },
  feast: { cost: 10, label: 'Throw a feast' },
  xmasgary: { cost: 5, label: 'Leave him a real Christmas dinner' },
} as const;
type FoodAction = 'feast' | 'xmasgary' | { type: 'recruit'; visitorId: number };

export function recruitBlocked(s: GameState): string | null {
  if (crewFull(s)) return 'Crew full';
  if (!canAffordFood(s, FOOD_CHOICES.recruit.cost)) return 'Not enough food';
  return null;
}

function foodChoice(s: GameState, action: FoodAction): Choice {
  const key = typeof action === 'string' ? action : action.type;
  const { cost, label } = FOOD_CHOICES[key];
  const disabled = key === 'recruit' ? recruitBlocked(s) ?? undefined : canAffordFood(s, cost) ? undefined : 'Not enough food';
  return { action, label: `${label} (${cost} food)`, disabled };
}

export function refreshFoodChoice(s: GameState, choice: Choice) {
  const action = choice.action;
  if (action === 'feast' || action === 'xmasgary') Object.assign(choice, foodChoice(s, action));
  if (typeof action !== 'string' && action.type === 'recruit')
    Object.assign(choice, foodChoice(s, { type: 'recruit', visitorId: action.visitorId }));
}

export function visitorBody(s: GameState, v: Visitor) {
  const c = v.candidate;
  const traits = c.traits.map((t) => `${TRAITS[t].name}: ${TRAITS[t].desc}`).join('\n');
  const meals = `${mealNeed(s)} → ${mealNeed(s, c)} food per meal`;
  const impact = `${meals}\nUntil ${formatDeadline(v.until)}`;
  return [v.intro, `"${c.bio}"`, traits, impact].filter(Boolean).join('\n\n');
}

export function showVisitor(s: GameState, v: Visitor) {
  const c = v.candidate;
  const arch = ARCHETYPES.find((a) => a.id === c.archetype)!;
  pushModal(s, {
    title: `${c.name}, ${arch.title}`,
    art: 'recruit',
    body: visitorBody(s, v),
    data: { visitor: v.id },
    choices: [
      foodChoice(s, { type: 'recruit', visitorId: v.id }),
      { label: 'Not yet', action: 'ok' },
      { label: DECLINE_VISITOR_LABEL, action: { type: 'decline' as const, visitorId: v.id } },
    ],
  });
}

export function offerCandidate(s: GameState, c: Candidate, intro: string, referral?: string) {
  if (crewFull(s)) return;
  const v: Visitor = { id: s.nextId++, candidate: c, intro, until: s.time + LADDER_DAYS * 1440 };
  s.ladder.push(v);
  const requests = [
    'hey. got room for one more up there? i’m by the ladder.',
    'earl said to try this number. can i crash with you guys?',
    'just me and a backpack. got space?',
    'it’s me by the ladder. can we talk about moving in?',
  ];
  v.pageId = phone(s, referral ? '555-0142' : c.name, referral ?? requests[dayOf(s.time) % requests.length], { ...LAYOUT.hatch, layer: 1 });
}

export function visitorsLeave(s: GameState) {
  for (let i = s.ladder.length - 1; i >= 0; i--) {
    const v = s.ladder[i];
    if (v.until > s.time) continue;
    s.ladder.splice(i, 1);
    log(s, `${v.candidate.name} stopped waiting at the ladder.`, 'info');
  }
}

const RECRUIT_INTROS = [
  'You spot someone sleeping in the photo booth by Galaxy. Again.',
  'A kid keeps "losing" their ride home at closing time. Every night this week.',
  'Someone left a note taped to your ladder: "I know you\'re up there. Can I come up too?"',
  'Earl the janitor mentions a nephew who "needs a place to be for a while, no questions."',
  'You find someone hiding in the Sears dressing rooms at closing. They look at you. You look at them.',
];

// Someone who noticed what the crew has been up to. Only for a kind of Bat the crew doesn't have yet.
const onDayJob = (s: GameState, job: JobId) => s.crew.find((c) => c.dayJob === job && c.state !== 'away');

const NOTICED_BY: { archetype: string; when: (s: GameState) => boolean; intro: (s: GameState) => string }[] = [
  {
    archetype: 'theater',
    when: (s) => !!onDayJob(s, 'busk'),
    intro: (s) =>
      `Someone started harmonizing with ${
        onDayJob(s, 'busk')!.name
      } at Center Court, and the tips doubled. Afterward they asked where you all sleep.`,
  },
  {
    archetype: 'techie',
    when: (s) => s.objects.some((o) => o.type === 'workbench'),
    intro: () =>
      'Someone knocked on the ladder holding a soldering iron. "I could hear that Workbench from the food court. You\'re doing it wrong."',
  },
  {
    archetype: 'searz',
    when: (s) => !!onDayJob(s, 'returns'),
    intro: (s) =>
      `The clerk at the Sears returns desk has processed a lot of ${
        onDayJob(s, 'returns')!.name
      }'s lost receipts. Today they got laid off, and they know exactly where you go.`,
  },
  {
    archetype: 'kiosk',
    when: (s) => s.business.kiosk || s.business.popupRoom >= 0,
    intro: () =>
      'Whoever runs the Dead Sea lotion cart across from yours has watched you sell all week. At closing, they asked where you go.',
  },
  {
    archetype: 'goth',
    when: (s) => s.stats.nightsClean >= 3,
    intro: () =>
      'Someone in all black has sat on the same food court bench every night after close. Gary has never seen them. They saw you.',
  },
];

const NOTICED_CHANCE = 0.6;

function offerRecruit(s: GameState) {
  if (crewFull(s)) return;
  const noticed = NOTICED_BY.filter((n) => n.when(s) && !s.crew.some((c) => c.archetype === n.archetype));
  const pick = noticed.length && rand(s).chance(NOTICED_CHANCE) ? rand(s).pick(noticed) : null;
  if (!pick) return offerCandidate(s, makeCandidate(s), rand(s).pick(RECRUIT_INTROS));
  offerCandidate(s, makeCandidate(s, pick.archetype, true), pick.intro(s));
}

const SALVAGE_DAYS = 3;
export const SALVAGE_STOCK = 40;

export const salvaging = (s: GameState) => (s.flags.salvageUntil ?? 0) > s.time;

export function closeStore(s: GameState, id: string, brokeLease = false) {
  const ri = LAYOUT.roomIndex[id];
  const rs = s.rooms[ri];
  if (rs.vacant) return;
  const lostRent = tenantRent(s, ri);
  const r = LAYOUT.rooms[ri];
  const name = rs.tenant ? TENANT_BY_ID[rs.tenant].name : r.name;
  const bucket = s.objects.find((o) => o.type === 'drip_bucket' && LAYOUT.roomAt[idx(o.x, o.y)] === ri);
  if (bucket) {
    if (bucket.haul) cancelHaul(s, bucket);
    removeObjects(s, new Set([bucket]));
    log(s, `The movers took the Leaky Bucket from ${name}.`, 'info', { x: bucket.x, y: bucket.y, layer: 1 });
  }
  changeTenant(s, ri, undefined);
  if (s.score?.room === ri || (id === 'ebgamez' && s.score?.id === 'halo2')) s.score = null;
  s.flags[`closedAt_${ri}`] = s.time;
  s.mallHealth = Math.max(0.1, s.mallHealth - 0.045);
  s.stats.storesClosed++;
  pa(s,
    brokeLease
      ? `${name} has closed its doors. Management thanks them for their years at Northgate.`
      : (r.closingLine ?? `${name} has closed its doors.`));
  const why = brokeLease ? `${name} broke its lease. The manager blamed "the building."` : `${name} closed for good.`;
  const after = isOwner(s) ? `That's $${lostRent} a day in rent gone.` : `The developer's bid drops to $${auctionBid(s).toLocaleString()}.`;
  moment(s, 'closed', `${name} closed`, s.flags.auctionKnown ? after : 'Power disconnected.');
  log(s, `${why} Power disconnected.`, 'warn', {
    x: Math.floor((r.x0 + r.x1) / 2),
    y: Math.floor((r.y0 + r.y1) / 2),
    layer: 1,
  });
  s.flags.salvageUntil = s.time + SALVAGE_DAYS * 1440;
  s.pools.stockroom = (s.pools.stockroom ?? 0) + SALVAGE_STOCK;
  log(s, `The movers wheeled what was left of ${name} into the back-hall stockroom. Nobody made a list.`, 'good', {
    ...LAYOUT.spots.stockroom,
    layer: 0,
  });
}

const HALLOWEEN_NAMES_HEAT = 30;
const FLICKER_MINUTES = 60;

export const flickering = (s: GameState) => (s.flags.flickerUntil ?? 0) > s.time;

interface Scripted {
  day: number | ((s: GameState) => number);
  hour: number;
  key: string;
  run: (s: GameState) => void;
}

const eventDay = (s: GameState, e: Scripted) => typeof e.day === 'number' ? e.day : e.day(s);
const afterStart = (days: number, originalDays = days) => (s: GameState) => startDay(s) + (s.campaignVersion === 2 ? days : originalDays);

const SCRIPT: Scripted[] = [
  {
    day: afterStart(2),
    hour: 11,
    key: 'firstRecruit',
    run: (s) => {
      offerCandidate(s, makeCandidate(s, 'mallrat'), 'At the food court, someone in a trucker hat waves at you.',
        'heard ur living in the mall lol. my friend needs a place to crash. theyre cool i swear');
    },
  },
  {
    day: afterStart(4),
    hour: 9,
    key: 'auction',
    run: (s) => revealAuction(s),
  },
  {
    day: afterStart(6),
    hour: 23,
    key: 'garyIntro',
    run: (s) => log(s, 'The night guard ate dinner alone in the Security Office. His name tag said GARY.', 'info'),
  },
  { day: afterStart(11, 9), hour: 15, key: 'recruit2', run: offerRecruit },
  { day: samClosureDay, hour: 9, key: 'closeSam', run: (s) => closeStore(s, 'samgroovy') },
  { day: afterStart(19, 16), hour: 20, key: 'recruit3', run: offerRecruit },
  {
    day: afterStart(26, 21),
    hour: 7,
    key: 'grandma',
    run: (s) =>
      offerCandidate(
        s,
        makeCandidate(s, 'grandma'),
        'The Northgate Mallwalkers Club laps the concourse at 7 AM. One of them catches your eye, winks, and keeps walking. Later, she knocks on your ladder.',
      ),
  },
  {
    ...HALLOWEEN,
    key: 'halloween',
    run: (s) => {
      const hottest = [...s.crew].filter((c) => c.state !== 'away').sort((a, b) => b.heat - a.heat)[0];
      const spared = hottest && hottest.heat >= HALLOWEEN_NAMES_HEAT
        ? `Officer Dana walked right past ${hottest.name} in a Scream mask.`
        : 'Nobody recognizes anybody today.';
      s.flags.costumeDay = HALLOWEEN.day;
      s.crew.forEach((c) => (c.heat = 0));
      const room = freeSpace(s, 'food');
      const candy = Math.min(12, room);
      s.food += candy;
      pa(s, 'Happy Halloween, Northgate Mall! Costumes welcome all day. Trick-or-treating at participating stores 4 to 7 PM!');
      moment(s, 'halloween', 'Halloween at Northgate', candy ? `The candy counts. +${candy} food.` : 'No room in the stash for candy.');
      log(s, `Halloween: everyone is in costume. ${spared} Your crew grabbed ${candy} food in candy${candy < 12 ? ' (stash full)' : ''}.`,
        'good');
    },
  },
  { day: afterStart(39, 34), hour: 13, key: 'recruit4', run: offerRecruit },
  { day: closeDays.blockbusted, hour: 9, key: 'closeBlock', run: (s) => closeStore(s, 'blockbusted') },
  {
    day: 40,
    hour: 21,
    key: 'trainee',
    run: (s) => {
      s.flags.traineeNight = 40;
      pa(s, 'Security note: Trainee Kyle shadows the night shift tonight. Welcome aboard, Kyle!');
    },
  },
  { day: afterStart(44, 47), hour: 15, key: 'fire', run: (s) => {
    if (levelOf(s) >= 7) scheduleNear(s, 'fire', '', 2);
  } },
  { day: 50, hour: 8, key: 'cold', run: (s) => log(s, 'There was frost on the ducts this morning.', 'warn') },
  {
    ...MALL_SANTA,
    key: 'santa',
    run: (s) => {
      log(s, 'String lights filled the front bins at Zellers.', 'info');
      if (crewFull(s)) return;
      offerCandidate(
        s,
        makeCandidate(s, 'santa'),
        'The new Mall Santa started today. The OLD Mall Santa is sitting in the food court, still in the suit, eating a pretzel and staring into the middle distance.',
      );
    },
  },
  { day: afterStart(49, 52), hour: 18, key: 'recruit5', run: offerRecruit },
  {
    day: 55,
    hour: 12,
    key: 'thanksgiving',
    run: (s) =>
      pushModal(s, {
        title: 'Thanksgiving in the Ceiling',
        art: 'feast',
        body:
          "The mall is closed for Thanksgiving. The building is silent, except for Gary's radio playing the Lions game.\n\nThe crew is talking about family. Some have one. Some don't.",
        choices: [
          foodChoice(s, 'feast'),
          { label: 'Ramen as usual', action: 'ok' },
        ],
      }),
  },
  {
    day: 56,
    hour: 5,
    key: 'blackfriday',
    run: (s) => {
      pa(s, 'BLACK FRIDAY! Doors are OPEN! Doorbusters at Sears and Zellers! Please do not trample your fellow shoppers!');
      moment(s, 'blackfriday', 'Black Friday', 'Zellers shoppers are paying to skip the line.');
      log(s, 'The line at Zellers went twice around the fountain.', 'good');
    },
  },
  { day: closeDays.claire, hour: 9, key: 'closeClaire', run: (s) => closeStore(s, 'claire') },
  { day: afterStart(59, 64), hour: 14, key: 'recruit6', run: offerRecruit },
  {
    day: closeDays.kbtoyz,
    hour: 9,
    key: 'closeKB',
    run: (s) => {
      closeStore(s, 'kbtoyz');
      if (levelOf(s) >= 6) scheduleNear(s, 'pest', '', 3);
    },
  },
  {
    day: 74,
    hour: 22,
    key: 'flicker',
    run: (s) => {
      s.flags.flickerUntil = s.time + FLICKER_MINUTES;
      log(s, 'The concourse lights stuttered and came back. Gary smacked the breaker panel and wrote something on his clipboard.', 'info');
    },
  },
  {
    day: 75,
    hour: 22,
    key: 'blackout',
    run: (s) => {
      s.flags.blackoutUntil = s.time + 8 * 60;
      pa(s, 'Attention shoppers. Please follow the emergency lights.');
      moment(s, 'blackout', 'Blackout', 'Cameras and diamond sensors are down until morning.');
      log(s, 'The mall went dark. The meters stopped spinning.', 'good');
    },
  },
  { day: closeDays.radiohut, hour: 9, key: 'closeRadio', run: (s) => closeStore(s, 'radiohut') },
  { day: 84, hour: 9, key: 'xmasEve',
    run: (s) => pa(s, 'Merry Christmas Eve from Northgate Mall! We close at 6 PM. Get home safe, everyone.') },
  {
    day: 85,
    hour: 19,
    key: 'xmasGary',
    run: (s) => {
      if (s.gary.recruited || s.gary.replaced) return;
      pushModal(s, {
        title: 'Gary, Alone on Christmas',
        art: 'christmas',
        body:
          'The mall is closed for Christmas. Through a loose ceiling tile you can see Gary in the Security Office, eating a microwave turkey dinner and watching A Christmas Story on a 9-inch TV.\n\nHe raises his fork to nobody. "Merry Christmas."',
        choices: [
          foodChoice(s, 'xmasgary'),
          { label: 'Leave him be', action: 'ok' },
        ],
      });
    },
  },
  { day: 86, hour: 8, key: 'boxing', run: (s) => pa(s, 'Happy Boxing Day! Our Returns & Exchanges desks are open early!') },
  {
    day: 88,
    hour: 9,
    key: 'final',
    run: (s) =>
      log(s,
        `Three days until the auction. Developer bid: $${auctionBid(s).toLocaleString()}. Your cash: $${
          Math.floor(s.cash).toLocaleString()
        }.`, 'warn'),
  },
  { day: AUCTION_DAY, hour: 12, key: 'auctionDay', run: (s) => resolveAuction(s) },
];

/** The foreclosure news. Arrives when the to-do list is finished, or on Day 4 at the latest. */
export function revealAuction(s: GameState) {
  if (s.flags.auctionKnown) return;
  s.flags.auctionKnown = 1;
  pushModal(s, {
    title: 'NORTHGATE MALL IN FORECLOSURE',
    art: 'news',
    body:
      `The Daily Ledger, page B4:\n\n"The owners of Northgate Mall have defaulted on the mortgage. The property goes to public auction on Friday, December 31. Prestige Lifestyle Developers is expected to bid around $${
        auctionBid(s).toLocaleString()
      }. They plan to bulldoze it for luxury condos."\n\nYou read it twice. You look up at the ceiling.\n\nIf you have more cash than the developer at noon on New Year's Eve, the mall is yours.`,
    choices: [{ label: "Then I'm buying a mall.", action: 'ok' }],
  });
}

export function runScript(s: GameState, day: number, hour: number) {
  for (const e of SCRIPT) {
    if (e.hour !== hour || eventDay(s, e) !== day) continue;
    const key = `ev_${e.key}` as const;
    if (s.flags[key]) continue;
    s.flags[key] = 1;
    e.run(s);
  }
}

interface RandomEvent {
  setback?: boolean;
  key: string;
  weight: number | ((s: GameState) => number);
  hours?: [from: number, to: number];
  when: (s: GameState) => boolean;
  run: (s: GameState, hour: number) => void;
}

const weightOf = (s: GameState, e: RandomEvent) => (typeof e.weight === 'number' ? e.weight : e.weight(s));

const GARY_NAP_HOURS = 6;
// A fed Gary trusts the ceiling enough to sleep on shift. Full goodwill by 60.
const garyNapWeight = (s: GameState) => 0.4 + 1.6 * Math.min(1, s.gary.affinity / 60);

const beforeHalloween = (s: GameState) => {
  const [m, d] = md(dayOf(s.time));
  return m === 10 && d >= 23 && d <= 29;
};

const SETBACK_GAP_MINUTES = 5 * 1440;
const RETURNS_GAP_DAYS = 7;
const RECENT_TIPS = 2;
const MAINTENANCE_NIGHTS = 2;
const availableJob = (s: GameState, job: JobId) => s.crew.some((c) => c.state !== 'away' && !jobBlocked(s, c, job));

function inventoryOptions(s: GameState) {
  const day = dayOf(s.time);
  return inventoryStores.filter(({ job, room }) =>
    s.score?.room !== room && closeDays[LAYOUT.rooms[room].id] !== day + 1 && availableJob(s, job)
  );
}

function eligibleEvent(s: GameState, e: RandomEvent) {
  if (e.setback && ((s.flags.crackdownUntil ?? 0) > s.time || s.time - (s.flags.lastSetbackAt ?? -Infinity) < SETBACK_GAP_MINUTES))
    return false;
  return e.when(s);
}

function runEvent(s: GameState, e: RandomEvent, hour: number) {
  if (e.setback) s.flags.lastSetbackAt = s.time;
  e.run(s, hour);
}

const RANDOM_EVENTS: RandomEvent[] = [
  {
    key: 'inventory',
    setback: true,
    weight: 0.45,
    hours: [13, 17],
    when: (s) => !!mallHours(dayOf(s.time)) && inventoryOptions(s).length > 0,
    run: (s) => {
      const options = inventoryOptions(s);
      if (!options.length) return;
      const { room, job } = rand(s).pick(options);
      s.pools[job] = 0;
      s.flags.inventoryRoom = room;
      s.flags.inventoryUntil = (dayOf(s.time) + 1) * 1440 + 360;
      pa(s, `Attention staff. ${LAYOUT.rooms[room].name} will be taking inventory all night. Please leave the lights on.`);
    },
  },
  {
    key: 'maintenance',
    setback: true,
    weight: (s) => s.flags.lastFishingNight === dayOf(s.time) - 1 && (s.flags.fishingStreak ?? 0) >= 2 ? 0.65 : 0.2,
    hours: [12, 16],
    when: (s) => !!mallHours(dayOf(s.time)) && levelOf(s) >= 3 && s.score?.id !== 'charity' && availableJob(s, 'fountain'),
    run: (s) => {
      s.flags.fountainUntil = (dayOf(s.time) + MAINTENANCE_NIGHTS) * 1440 + 360;
      s.pools.fountain = 0;
      pa(s, `The Center Court fountain has been drained for cleaning. It reopens ${fountainReopening(s)}.`);
    },
  },
  {
    key: 'hijinx',
    weight: 2.5,
    hours: HIJINX_HOURS,
    when: (s) => s.crew.length > 0,
    run: (s, hour) => startHijinx(s, hour),
  },
  {
    key: 'raccoon',
    weight: 1,
    when: () => true,
    run: (s) => {
      s.rooms.forEach((r) => (r.complaint = Math.max(0, r.complaint - 25)));
      pa(s, 'Attention staff. Pest Control caught a raccoon above the Food Court. Thank you to everyone who called.');
    },
  },
  {
    key: 'garynap',
    weight: garyNapWeight,
    hours: [22, 23],
    when: (s) => !s.gary.replaced && (s.flags.patrolMapUntil ?? 0) <= s.time,
    run: (s) => {
      s.flags.garyAsleepUntil = s.time + GARY_NAP_HOURS * 60;
      phone(s, 'Night shift', 'Gary brought a pillow and a silk eye mask to work. Quiet night anticipated.', { x: 33, y: 1, layer: 0 });
      for (const n of s.npcs) {
        if (!n.isGary) continue;
        n.state = 'toNap';
        goTo(s, n, [nodeOf(0, 33, 1)], ACCESS_STAFF);
      }
    },
  },
  {
    key: 'crackdown',
    setback: true,
    weight: (s) => (beforeHalloween(s) ? 1.5 : 0.5),
    hours: [10, 11],
    when: (s) => s.crew.length > 1,
    run: (s) => {
      s.flags.crackdownUntil = s.time + 3 * 1440;
      moment(s, 'crackdown', 'Loitering crackdown', 'Day jobs draw double Heat for three days.');
      pa(
        s,
        beforeHalloween(s)
          ? 'Mall Management reminds guests: masks and costumes are not permitted until Halloween. Loitering is prohibited.'
          : 'Mall Management reminds guests: our Parental Escort Policy is now in effect. Loitering is prohibited.',
      );
    },
  },
  {
    key: 'clearance',
    weight: 1,
    hours: [20, 21],
    when: (s) => {
      if (levelOf(s) < JOB.pallets.level) return false;
      const day = dayOf(s.time);
      if (day - (s.flags.lastReturnsDay ?? -Infinity) < RETURNS_GAP_DAYS) return false;
      return s.flags.lastScoreDay !== day || s.recentScoreIds[0] !== 'docktruck';
    },
    run: (s) => {
      s.flags.lastReturnsDay = dayOf(s.time);
      s.pools.pallets = (s.pools.pallets ?? 0) + ZELLERS_RETURN_PARTS;
      s.flags.returnsPageId = phone(s, 'Receiving', 'just unloaded the Zellers returns. had to stack the pallets two high on the dock.', {
        x: 46,
        y: 3,
        layer: 0,
      });
    },
  },
  {
    key: 'looseTile',
    weight: 0.8,
    hours: [10, 20],
    when: (s) => s.objects.some((o) => o.type === 'rope'),
    run: (s) => {
      const r = rand(s).pick(s.objects.filter((o) => o.type === 'rope'));
      const ri = LAYOUT.roomAt[r.y * 48 + r.x];
      s.rooms[ri].complaint += 30;
      log(s, `A kid in ${LAYOUT.rooms[ri].name} pointed at your loose ceiling tile: "Mommy, there's a hole!" The manager looked up.`,
        'warn', { x: r.x, y: r.y, layer: 1 });
    },
  },
  {
    key: 'pestRandom',
    setback: true,
    weight: 0.3,
    when: (s) => levelOf(s) >= 6,
    run: (s) => scheduleNear(s, 'pest', '', 1),
  },
  {
    key: 'tip',
    weight: 1,
    when: (s) => s.crew.length > 0 && !fountainDrained(s),
    run: (s) => {
      const amt = rand(s).int(15, 45);
      earn(s, amt);
      log(s, `A tourist at the fountain tossed in a $${amt} wish. You fished it out before the janitor did.`, 'good');
    },
  },
];

const FIRST_EVENT_DAY = 3;
const DEFAULT_EVENT_HOURS: [number, number] = [8, 23];

interface ScoreSpec {
  id: string;
  name: string;
  desc: string;
  text: string;
  stat: 'stealth' | 'charm' | 'handy';
  roomId: string;
  spot?: { x: number; y: number };
  cash: [number, number];
  goods: number;
  parts: number;
  uses: number;
  needsRope?: boolean;
  when?: (s: GameState) => boolean;
}

const SCORE_SPECS: ScoreSpec[] = [
  {
    id: 'safe',
    name: 'Food Court Drop Safe',
    text: 'Brinks never showed. whole day’s cash is still in the safe behind the Food Court.',
    desc: 'Brinks missed the pickup. The drop safe behind the Food Court is full.',
    stat: 'handy',
    roomId: 'foodcourt',
    spot: { x: 24, y: 7 },
    cash: [140, 240],
    goods: 0,
    parts: 0,
    uses: 2,
  },
  {
    id: 'halo2',
    name: 'EB Games Midnight Shipment',
    text: 'just saw the Halo 2 shipment for EB Games. still sealed, back in the Stockroom.',
    desc: "Unopened boxes of Halo 2 Collector's Editions stacked in the Stockroom.",
    stat: 'stealth',
    roomId: 'stock',
    spot: { x: 17, y: 1 },
    cash: [40, 80],
    goods: 15,
    parts: 0,
    uses: 2,
    when: (s) => originalStoreOpen(s, LAYOUT.roomIndex.ebgamez),
  },
  {
    id: 'docktruck',
    when: (s) => s.flags.lastReturnsDay !== dayOf(s.time),
    name: 'Unattended Zellers Trailer',
    text: 'that Zellers trailer on the dock? driver left it unlocked.',
    desc: 'A driver left the dock trailer unlocked overnight.',
    stat: 'handy',
    roomId: 'dock',
    spot: { x: 45, y: 3 },
    cash: [30, 70],
    goods: 10,
    parts: 30,
    uses: 2,
  },
  {
    id: 'charity',
    when: (s) => !fountainDrained(s),
    name: 'Charity Wishing Well',
    text: 'Lions Club had a fundraiser. you should see the bottom of the fountain.',
    desc: 'A Lions Club fundraiser filled the Center Court fountain with loonies.',
    stat: JOB.fountain.stat,
    roomId: 'court',
    spot: LAYOUT.spots.fountain,
    cash: [220, 380],
    goods: 0,
    parts: 0,
    uses: 1,
  },
  {
    id: 'unlocked',
    name: 'Unlocked Store Gate',
    text: 'walked past Spencer’s twice. gate’s still up.',
    desc: "The closer at Spencer's forgot to pull the gate down.",
    stat: 'stealth',
    roomId: 'spenceleys',
    cash: [80, 140],
    goods: 10,
    parts: 10,
    uses: 2,
    when: (s) => originalStoreOpen(s, LAYOUT.roomIndex.spenceleys),
  },
  {
    id: 'west49',
    name: 'West 49 Display Drop',
    text: 'West 49 left a whole stack of Element decks right behind the gate.',
    desc: 'Unboxed Element skate decks stacked behind the West 49 gate.',
    stat: 'handy',
    roomId: 'hotspot',
    cash: [110, 190],
    goods: 15,
    parts: 0,
    uses: 2,
    needsRope: true,
    when: (s) => levelOf(s) >= 4 && originalStoreOpen(s, LAYOUT.roomIndex.hotspot),
  },
  {
    id: 'ebvault',
    name: 'EB Games Trade-In Drawer',
    text: 'i watched them lock the gate at EB Games. they forgot the trade-in drawer.',
    desc: 'Someone left the trade-in cabinet unlocked behind the EB Games gate.',
    stat: 'stealth',
    roomId: 'ebgamez',
    cash: [120, 210],
    goods: 20,
    parts: 10,
    uses: 2,
    needsRope: true,
    when: (s) => levelOf(s) >= 4 && originalStoreOpen(s, LAYOUT.roomIndex.ebgamez),
  },
  {
    id: 'kbstock',
    name: 'KB Toys Furby Pallet',
    text: 'heard talking behind the KB Toys gate. turns out it’s a whole pallet of Furbies.',
    desc: 'Cases of mint Furbies piled behind the KB Toys gate.',
    stat: 'handy',
    roomId: 'kbtoyz',
    cash: [140, 240],
    goods: 20,
    parts: 15,
    uses: 2,
    needsRope: true,
    when: (s) => levelOf(s) >= 4 && originalStoreOpen(s, LAYOUT.roomIndex.kbtoyz),
  },
  {
    id: 'zalez',
    name: JOB.zalez.name,
    text: 'diamonds are still in the case at Charm. watch it, they’ve got motion sensors on the floor.',
    desc: JOB.zalez.desc,
    stat: JOB.zalez.stat,
    roomId: 'zalez',
    spot: LAYOUT.spots.zalez,
    cash: [0, 0], // The heist pays according to the assigned Bat's Stealth.
    goods: 10,
    parts: 0,
    uses: 1,
    needsRope: true,
    when: (s) => levelOf(s) >= JOB.zalez.level && originalStoreOpen(s, LAYOUT.roomIndex.zalez) && s.pools.zalez > 0,
  },
];

// Older saves kept the messages but no offer history.
export function restoreEventHistory(s: GameState) {
  if (s.recentScoreIds && (s.flags.lastReturnsDay === undefined || s.flags.returnsPageId !== undefined)) return;
  const messages = (s.pager ?? s.log).slice().reverse();
  const returns = messages.find((p) => p.from === 'Receiving');
  if (returns) {
    s.flags.lastReturnsDay ??= dayOf(returns.t);
    if (s.flags.lastReturnsDay === dayOf(returns.t)) s.flags.returnsPageId = returns.id;
  }
  if (s.recentScoreIds) return;
  s.recentScoreIds = [];
  for (const page of messages) {
    if (page.from !== 'Hot Tip') continue;
    const spec = SCORE_SPECS.find((sp) => page.text.startsWith(sp.name) || page.text.startsWith(sp.text));
    if (spec) s.recentScoreIds.push(spec.id);
    if (s.recentScoreIds.length === RECENT_TIPS) break;
  }
}

// Older tips paid per haul. Move only unclaimed money into the shared fountain, once.
export function poolCharityCash(s: GameState) {
  const tip = s.score;
  if (tip?.id !== 'charity' || !tip.cash) return;
  s.pools.fountain += tip.cash * tip.usesLeft;
  tip.cash = 0;
  tip.usesLeft = 1;
}

export function rollNightScore(s: GameState) {
  const day = dayOf(s.time);
  if (s.score && day >= s.score.expiresDay) s.score = null;
  if (campaignDay(s) < 4 || levelOf(s) < 3 || s.score) return;
  const last = s.flags.lastScoreDay ?? -10;
  if (day - last < 2) return;
  if (day - last < 4 && !rand(s).chance(0.45)) return;
  let eligible = SCORE_SPECS.filter((sp) => !sp.when || sp.when(s));
  if (!eligible.length) return;
  // Newest first so a short list of open stores lets the oldest tip return first.
  for (const id of s.recentScoreIds) {
    if (eligible.length === 1) break;
    eligible = eligible.filter((sp) => sp.id !== id);
  }
  const pick = rand(s).pick(eligible);
  const ri = LAYOUT.roomIndex[pick.roomId];
  const r = LAYOUT.rooms[ri];
  const pt = pick.spot ?? nearestWalkableInRoom(ri, Math.floor((r.x0 + r.x1) / 2), Math.floor((r.y0 + r.y1) / 2));
  const scale = 1 + Math.min(1, levelOf(s) / 10) * 0.5;
  const score: NightScore = {
    id: pick.id,
    name: pick.name,
    desc: pick.desc,
    x: pt.x,
    y: pt.y,
    room: ri,
    stat: pick.stat,
    cash: Math.round(rand(s).int(pick.cash[0], pick.cash[1]) * scale),
    goods: pick.goods,
    parts: pick.parts,
    usesLeft: pick.uses,
    expiresDay: day + 1,
    needsRope: pick.needsRope,
  };
  s.score = score;
  poolCharityCash(s);
  s.recentScoreIds = [pick.id, ...s.recentScoreIds].slice(0, RECENT_TIPS);
  s.flags.lastScoreDay = day;
  const ropeNote = pick.needsRope && pick.id !== 'zalez' && !s.gary.recruited ? ' we’ll need a Rope Drop inside.' : '';
  score.pageId = phone(s, 'Hot Tip', pick.text + ropeNote, { x: score.x, y: score.y, layer: 0 });
}

export function planDay(s: GameState) {
  s.agenda = [];
  if (campaignDay(s) < FIRST_EVENT_DAY) return;
  const options = RANDOM_EVENTS.filter((e) => eligibleEvent(s, e));
  let roll = rand(s).next() * options.reduce((a, e) => a + weightOf(s, e), 0);
  const e = options.find((o) => (roll -= weightOf(s, o)) <= 0);
  if (!e) return;
  const [from, to] = e.hours ?? DEFAULT_EVENT_HOURS;
  s.agenda.push({ key: e.key, hour: rand(s).int(from, to - 1) });
}

export function randomHourly(s: GameState, hour: number) {
  const due = s.agenda.filter((a) => a.hour === hour);
  s.agenda = s.agenda.filter((a) => a.hour !== hour);
  for (const a of due) {
    const e = RANDOM_EVENTS.find((x) => x.key === a.key)!;
    if (eligibleEvent(s, e)) runEvent(s, e, hour);
  }
}

export function dailyCandidates(s: GameState) {
  // Earlier saves may still have deliveries arranged before a visitor left.
  if (s.contacts?.length) {
    const today = dayOf(s.time);
    for (const contact of s.contacts) {
      if (contact.day > today) continue;
      const due = contact.due ?? 2;
      const parts = Math.min(due, Math.floor(freeSpace(s, 'parts')));
      s.parts += parts;
      contact.due = due - parts;
      if (contact.due) contact.day = today + 1;
      if (parts)
        phone(s, contact.name, 'left the good bits from that stereo at the ladder. +' + parts + ' parts', { ...LAYOUT.hatch, layer: 1 });
    }
    s.contacts = s.contacts.filter((c) => c.due !== 0);
  }
  if (s.gary.affinity >= 100 && !s.flags.garyOffer && !s.gary.recruited) {
    s.flags.garyOffer = 1;
    unlock(s, 'GARY');
    pushModal(s, {
      title: 'Gary Knows',
      art: 'gary',
      body:
        `This morning there was a note taped to your ladder, in careful block capitals:\n\n"I KNOW YOU'RE UP THERE. I'VE KNOWN FOR A WHILE. THANKS FOR THE FRIES. I HATE THIS JOB. CAN I COME UP? — GARY"\n\nIf Gary quits, Officer Kowalski takes his shift.`,
      choices: [
        { label: 'Gary joins · Master keys and faster night jobs', action: 'gary_join' },
        { label: 'Gary stays · Patrol map and one routine inspection covered per week', action: 'gary_insider' },
      ],
    });
  }
}

export function resolveModal(s: GameState, modalId: number, action: ChoiceAction) {
  const modal = s.modals[0];
  if (modal?.id !== modalId) return false;
  const selected = modal.choices.find((c) => !c.disabled && encodeChoice(c.action) === encodeChoice(action));
  if (!selected) return false;
  refreshFoodChoice(s, selected);
  if (selected.disabled) return false;
  s.modals.shift();
  applyChoice(s, selected.action);
  // Two Bats can be caught in one tick. The first decision can change
  // which options are still possible for the second.
  const next = s.modals[0];
  if (next) { for (const choice of next.choices) refreshFoodChoice(s, choice); }
  if (next?.art === 'caught') {
    for (const choice of next.choices) {
      const a = choice.action;
      if (typeof a === 'string') continue;
      if (a.type === 'bail') choice.disabled = s.cash < a.cash ? 'Not enough cash' : undefined;
      if (a.type === 'cut' && s.crew.length <= 1) choice.disabled = 'Last Bat';
    }
  }
  return true;
}

function applyChoice(s: GameState, action: ChoiceAction) {
  const choice = typeof action === 'string' ? { type: action } : action;
  switch (choice.type) {
    case 'ok':
      return;
    case 'recruit': {
      const v = s.ladder.find((x) => x.id === choice.visitorId);
      if (!v || crewFull(s) || !spendFood(s, FOOD_CHOICES.recruit.cost)) return;
      s.ladder = s.ladder.filter((x) => x !== v);
      const c = addCrew(s, v.candidate);
      log(s, `${c.name} moved in with ${pastime(c).brought}.`, 'good', { x: Math.floor(c.x), y: Math.floor(c.y), layer: 1 });
      sfx(s, 'good');
      return;
    }
    case 'decline': {
      const v = s.ladder.find((x) => x.id === choice.visitorId);
      if (!v) return;
      s.ladder = s.ladder.filter((x) => x !== v);
      log(s, `${v.candidate.name} left the ladder.`, 'info');
      return;
    }
    case 'laststand':
      s.flags.lastStandUntil = s.time + 7 * 1440;
      s.flags.packing = 0;
      s.miserable = 0;
      addMood(s, 15);
      log(s, `${s.crew[0]?.name ?? 'You'} unpacked the bag. One more week.`, 'info');
      return;
    case 'bail': {
      const c = s.crew.find((x) => x.id === choice.crewId);
      if (!c) return;
      const hours = choice.hours ?? BAIL_HOURS;
      s.cash -= choice.cash;
      c.awayReason = 'bail';
      c.awayUntil = s.time + hours * 60;
      log(s, `You posted bail for ${c.name}. They're released and will sneak back up the ladder around ${formatClock(c.awayUntil)}.`,
        'info');
      return;
    }
    case 'wait': {
      const c = s.crew.find((x) => x.id === choice.crewId);
      if (!c) return;
      c.awayReason = 'county';
      c.awayUntil = s.time + 5 * 1440;
      log(s, `${c.name} will sit it out in county. Five days.`, 'info');
      return;
    }
    case 'cut': {
      const c = s.crew.find((x) => x.id === choice.crewId);
      if (!c) return;
      s.crew = s.crew.filter((x) => x !== c);
      const message = `${c.name} left the crew`;
      moment(s, 'left', message, '', { bat: c });
      log(s, message + '.', 'bad');
      return;
    }
    case 'feast':
      if (!spendFood(s, FOOD_CHOICES.feast.cost)) return;
      addMood(s, 25);
      log(s, 'A Thanksgiving feast of food court leftovers, served on a plywood table. Best night in the ceiling yet.', 'good');
      sfx(s, 'good');
      return;
    case 'hijinx':
      resolveHijinx(s, choice.key, choice.index, choice.crewId);
      return;
    case 'xmasgary':
      if (!spendFood(s, FOOD_CHOICES.xmasgary.cost)) return;
      s.flags.garyDinner = 1;
      s.gary.affinity = Math.min(100, s.gary.affinity + 40);
      log(s, 'Gary found a Christmas dinner outside his door. He stood there for a long time. Gary goodwill +40.', 'good');
      sfx(s, 'good');
      return;
    case 'gary_join': {
      s.gary.recruited = true;
      s.gary.replaced = true;
      clearFriesAssignments(s);
      const g = addCrew(s, makeCandidate(s, 'gary'));
      for (const n of s.npcs) if (n.isGary) n.state = 'offduty';
      log(s, `${g.name} turned in his badge and climbed the ladder. "So THIS is where the extension cords went."`, 'good');
      pa(s, 'Please welcome Officer Kowalski to the Northgate Mall night security team.');
      return;
    }
    case 'gary_insider':
      s.gary.insider = true;
      log(s, 'Gary stays on the job. From now on he takes the long way around, and whistles before corners.', 'good');
      return;
  }
}

// Dev tools only: lets the in-game dev panel list and fire events on demand.
export const devEvents = {
  scripted: (s: GameState) => SCRIPT.map((e) => ({ key: e.key, day: eventDay(s, e), hour: e.hour })),
  random: () => RANDOM_EVENTS.map((e) => e.key),
  fireScripted(s: GameState, key: string) {
    const e = SCRIPT.find((x) => x.key === key);
    if (!e) return;
    s.flags[`ev_${e.key}`] = 1;
    e.run(s);
  },
  fireRandom(s: GameState, key: string, hour: number): boolean {
    const e = RANDOM_EVENTS.find((x) => x.key === key);
    if (!e) return false;
    const ok = eligibleEvent(s, e);
    runEvent(s, e, hour);
    return ok;
  },
};
