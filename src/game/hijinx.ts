import { installObject } from './rules/construction';
import { fountainDrained } from './rules/nightClosures';
import { HEAT_WANTED, addHeat, freeSpace, gainXp, heatTick } from './crew';
import type { CostumeId } from './defs';
import { LAYOUT, N, W } from './layout';
import { addMood, stat } from './needs';
import { earn, log, pa, phone, pushModal, rand, raiseSuspicion, sfx } from './ops';
import type { Crew, GameState } from './state';
import { dayOf, formatClock, mallHours, weekday } from './time';
import { canPlace, getDerived, originalStoreOpen } from './world';

type Stat = 'stealth' | 'charm' | 'handy';

interface HijinxChoice {
  label: (c: Crew) => string;
  disabled?: (s: GameState) => string | undefined;
  run: (s: GameState, c: Crew) => void;
}

type Where = 'mall' | 'home' | 'any';

interface Hijinx {
  key: string;
  art: string;
  title: string;
  where: Where;
  hours?: [number, number];
  when?: (s: GameState) => boolean;
  accepts?: (c: Crew) => boolean;
  body: (s: GameState, c: Crew) => string;
  choices: HijinxChoice[];
}

const passes = (s: GameState, c: Crew, k: Stat) => rand(s).chance(0.2 + stat(s, c, k) * 0.13);

function gain(s: GameState, k: { food?: number; parts?: number; goods?: number }) {
  for (const key of ['food', 'parts', 'goods'] as const) {
    const amount = k[key];
    if (amount) s[key] = Math.max(0, s[key] + Math.min(amount, freeSpace(s, key)));
  }
}

function complain(s: GameState, roomId: string, amount: number) {
  const rs = s.rooms[LAYOUT.roomIndex[roomId]];
  rs.complaint = Math.max(0, rs.complaint + amount);
}

const TRAINING_MINUTES = 4 * 60;
const WORKSHOP_ENERGY = 20;
const STAGE_FRIGHT_MOOD = 4;
const PORTRAIT_HEAT = 15;
const FUTON_PARTS = 8;
const FIRST_PRETZELS_DAYS = 3;
const PRETZEL_INTERVAL_DAYS = 7;
const PATROL_NOTE_DAYS = 3;
const WALLET_GOODWILL = 10;
export const HIJINX_HOURS: [number, number] = [9, 21];

type Focus = { x: number; y: number; layer: 0 | 1 };

const good = (s: GameState, text: string, focus?: Focus) => (log(s, text, 'good', focus), sfx(s, 'good'));
const bad = (s: GameState, text: string) => log(s, text, 'warn');
const MALLWALKER_DAYS = 7;
const HOTDOG_DAYS = 3;
const OFFERING_FOOD = 2;
const OFFERING_DAYS = 5;

function wear(s: GameState, c: Crew, id: CostumeId, days: number) {
  c.costume = { id, until: s.time + days * 1440 };
}

type Gift = 'hotdog' | 'portrait' | 'futon';

function giftSpot(s: GameState, type: Gift): { x: number; y: number } | null {
  const anchor = getDerived(s).beds[0]?.obj ?? LAYOUT.hatch;
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (let i = 0; i < N; i++) {
    if (!s.deck[i]) continue;
    const x = i % W;
    const y = Math.floor(i / W);
    const d = Math.hypot(x - anchor.x, y - anchor.y);
    if (d < bestD && !canPlace(s, type, x, y)) {
      best = { x, y };
      bestD = d;
    }
  }
  return best;
}

function placeGift(s: GameState, type: Gift, subject?: Crew): Focus | null {
  const spot = giftSpot(s, type);
  if (!spot) return null;
  const gift = installObject(s, type, spot.x, spot.y);
  if (subject) gift.portrait = { name: subject.name, sprite: subject.sprite ?? `char.crew.${subject.archetype}` };
  return { ...spot, layer: 1 };
}

export function costumesWearOff(s: GameState) {
  for (const c of s.crew) {
    if (!c.costume || c.costume.until > s.time) continue;
    const { id } = c.costume;
    delete c.costume;
    if (id === 'mallwalker') {
      log(s, `${c.name}'s Mallwalkers membership lapsed. Doris took back the visor.`, 'info');
      continue;
    }
    const hung = placeGift(s, 'hotdog');
    if (hung) good(s, `${c.name}'s hot dog suit finally split down the seam. The crew hung it from the rafters.`, hung);
    else log(s, `${c.name}'s hot dog suit finally split down the seam. ${c.name} is a person again.`, 'info');
  }
}

const storeOpen = (s: GameState, id: string) => originalStoreOpen(s, LAYOUT.roomIndex[id]);

export function pretzelDelivery(s: GameState) {
  const day = dayOf(s.time);
  if (day < (s.flags.pretzelDeliveryDay ?? Infinity)) return;
  const food = Math.min(3, freeSpace(s, 'food'));
  if (!food) return;
  s.flags.pretzelDeliveryDay = day + PRETZEL_INTERVAL_DAYS;
  s.food += food;
  log(s, `The pretzel vendor left a bag at the ladder. “For the one who caught the cart.” +${food} food.`, 'good', { ...LAYOUT.hatch,
    layer: 1 });
}

export function patrolNote(s: GameState) {
  const day = dayOf(s.time);
  if (s.flags.ventKid === undefined || day < dayOf(s.flags.ventKid) + PATROL_NOTE_DAYS) return;
  const hours = mallHours(day);
  if (!hours) return;
  delete s.flags.ventKid;
  s.flags.patrolMapUntil = (day + 1) * 1440 + 360;
  const desk = LAYOUT.nightRoutes[0][0];
  phone(s, 'EB Games kid',
    `thx for the codes. drew u tonight’s patrol route. shift starts at ${formatClock(hours.close)}. first ${desk.wait} min at the desk.`, {
    x: desk.x,
    y: desk.y,
    layer: 0,
  });
}

export function ventOfferings(s: GameState) {
  const until = s.flags.ventOfferingsUntil;
  if (until === undefined) return;
  if (!storeOpen(s, 'ebgamez') || dayOf(s.time) > until) {
    delete s.flags.ventOfferingsUntil;
    log(s,
      storeOpen(s, 'ebgamez')
        ? 'No Bagel Bites under the EB Games vent this morning. The kids have moved on to a new god.'
        : 'EB Games is dark. No more Bagel Bites under the vent.', 'info');
    return;
  }
  const food = Math.min(OFFERING_FOOD, freeSpace(s, 'food'));
  s.food += food;
  if (food) log(s, `Fresh Bagel Bites under the EB Games vent, left for the Voice of the Ceiling. +${food} food.`, 'good');
  else log(s, 'No room for the Bagel Bites under the EB Games vent.', 'info');
}

const HIJINX: Hijinx[] = [
  {
    key: 'floorModel',
    art: 'floorModel',
    title: 'Floor Model',
    where: 'any',
    hours: [11, 18],
    when: (s) => storeOpen(s, 'searz') && s.flags.hjx_floorModel === undefined && !!giftSpot(s, 'futon'),
    body: () => 'Sears is throwing out the display futon. There’s a cigarette burn on the cushion. The price tag is still on it.',
    choices: [
      {
        label: () => 'Take the futon home',
        disabled: (s) => !giftSpot(s, 'futon') ? 'No free deck space' : undefined,
        run: (s, c) => {
          const at = placeGift(s, 'futon');
          if (at) good(s, `${c.name} got the futon up the ladder.`, at);
        },
      },
      {
        label: () => `Strip it for ${FUTON_PARTS} parts`,
        disabled: (s) => freeSpace(s, 'parts') < FUTON_PARTS ? 'Not enough storage' : undefined,
        run: (s, c) => {
          gain(s, { parts: FUTON_PARTS });
          good(s, `${c.name} saved the hinges and springs. +${FUTON_PARTS} parts.`);
        },
      },
      { label: () => 'Leave it', run: () => {} },
    ],
  },
  {
    key: 'workshop',
    art: 'workshop',
    title: 'Saturday at The Source',
    where: 'any',
    hours: [10, 18],
    when: (s) => weekday(dayOf(s.time)) === 6 && storeOpen(s, 'radiohut'),
    accepts: (c) => c.handy < 5 && c.energy >= WORKSHOP_ENERGY,
    body: () => 'The clerk has laid out twelve little radios for the free soldering workshop. Nobody’s signed up.',
    choices: [
      {
        label: (c) => `Send ${c.name} · Handy practice · −${WORKSHOP_ENERGY} Energy`,
        run: (s, c) => {
          c.energy = Math.max(0, c.energy - WORKSHOP_ENERGY);
          gainXp(s, c, 'handy', TRAINING_MINUTES);
          good(s, `${c.name} got a station on the first try. The clerk stayed to hear the weather.`);
        },
      },
      { label: () => 'Keep walking', run: () => {} },
    ],
  },
  {
    key: 'openMic',
    art: 'openMic',
    title: 'Open Mic Night',
    where: 'mall',
    hours: [17, 21],
    when: (s) => storeOpen(s, 'foodcourt'),
    accepts: (c) => c.charm < 5,
    body: (_s, c) => `The act at the Food Court hasn’t shown up. The emcee hands ${c.name} a mic and puts out a tip jar.`,
    choices: [
      {
        label: () => `Sing · Charm practice · Risk −${STAGE_FRIGHT_MOOD} Mood`,
        run: (s, c) => {
          const applause = passes(s, c, 'charm');
          gainXp(s, c, 'charm', TRAINING_MINUTES);
          if (!applause) {
            addMood(s, -STAGE_FRIGHT_MOOD);
            return bad(s, `${c.name} lost the words. Somebody switched the blender back on. −${STAGE_FRIGHT_MOOD} Mood.`);
          }
          const tips = rand(s).int(20, 40);
          earn(s, tips);
          good(s, `By the second verse the whole Food Court was singing with ${c.name}. $${tips} in tips.`);
        },
      },
      { label: () => 'Pass the mic', run: () => {} },
    ],
  },
  {
    key: 'employee',
    art: 'employee',
    title: 'Employee of the Month',
    where: 'mall',
    hours: [11, 20],
    when: (s) => s.flags.hjx_employee === undefined && !!giftSpot(s, 'portrait'),
    accepts: (c) => !!c.regularOnFloor && !c.costume && c.heat + PORTRAIT_HEAT < 100,
    body: (_s, c) =>
      `Three stores nominated ${c.name}. Nobody knows which one signs the paycheques.\n\nManagement wants a photo for the staff entrance. You get a framed copy.`,
    choices: [
      {
        label: (c) => `Pose for the portrait · +${PORTRAIT_HEAT} Heat${c.heat + PORTRAIT_HEAT >= HEAT_WANTED ? ' · Wanted' : ''}`,
        disabled: (s) => !giftSpot(s, 'portrait') ? 'No free deck space' : undefined,
        run: (s, c) => {
          const at = placeGift(s, 'portrait', c);
          if (!at) return;
          addHeat(c, PORTRAIT_HEAT);
          good(s, `${c.name} hung the portrait at home. Officer Dana took a copy for the desk. +${PORTRAIT_HEAT} Heat.`, at);
        },
      },
      { label: () => 'Quietly decline', run: () => {} },
    ],
  },
  {
    key: 'wallet',
    art: 'wallet',
    title: 'A Wallet Under the Bench',
    where: 'mall',
    body: (_s, c) => `${c.name} found a velcro wallet under a bench. Inside: $40, a Blockbuster card, and a Polaroid of somebody's dog.`,
    choices: [
      { label: () => 'Keep the $40', run: (s) => (earn(s, 40), sfx(s, 'cash')) },
      {
        label: () => 'Turn it in to Lost & Found',
        run: (s) => {
          if (!s.flags.dogCard) s.flags.walletThanks ??= dayOf(s.time) + 3;
          raiseSuspicion(s, -3, 'good deed');
          addMood(s, 4);
          if (s.gary.replaced)
            return good(s, 'Turned in the wallet. Officer Kowalski logged it without looking up. Things feel a bit lighter anyway.');
          s.gary.affinity = Math.min(100, s.gary.affinity + WALLET_GOODWILL);
          good(s, `Turned in the wallet. Gary was touched. Gary's goodwill +${WALLET_GOODWILL}.`);
        },
      },
    ],
  },
  {
    key: 'mannequin',
    art: 'mannequin',
    title: 'Window Dressing',
    where: 'mall',
    hours: [10, 20],
    when: (s) => storeOpen(s, 'abercromp'),
    body: (_s, c) =>
      `${c.name} dozed off behind the American Eagle window display. The visual merchandiser didn't notice. ${c.name} is now wearing cargo shorts, a puka shell necklace, and a SALE sign.\n\nA crowd is gathering.`,
    choices: [
      {
        label: () => 'Hold the pose until closing',
        run: (s, c) => {
          if (passes(s, c, 'stealth')) {
            gain(s, { goods: 5 });
            addMood(s, 3);
            good(s,
              `${c.name} held perfectly still for six hours. A teen took their picture for LiveJournal. They walked out at closing still wearing the $60 hoodie.`);
          } else {
            raiseSuspicion(s, 8, 'mannequin sneezed');
            complain(s, 'abercromp', 25);
            bad(s, `${c.name} sneezed. A woman screamed. ${c.name} ran out through the stockroom, still holding the SALE sign.`);
          }
        },
      },
      {
        label: () => 'Offer photos for five bucks',
        run: (s, c) => {
          if (passes(s, c, 'charm')) {
            const tips = rand(s).int(25, 55);
            earn(s, tips);
            heatTick(s, c, 15, 1);
            good(s, `${c.name} made $${tips} posing with shoppers. Someone brought a graduation gown.`);
          } else {
            raiseSuspicion(s, 5, 'window photos');
            bad(s, `The manager asked ${c.name} for a cut. Then he asked why the mannequin was breathing.`);
          }
        },
      },
    ],
  },
  {
    key: 'pretzel',
    when: (s) => !fountainDrained(s),
    art: 'pretzel',
    title: 'Runaway Pretzel Cart',
    where: 'mall',
    hours: [10, 20],
    body: () =>
      `The pretzel cart lost a wheel at the top of the Center Court ramp. It is rolling toward the fountain at alarming speed. The vendor is chasing it, yelling "MY SALT!"`,
    choices: [
      {
        label: (c) => `${c.name} dives in front of it`,
        run: (s, c) => {
          heatTick(s, c, 10, 1);
          if (passes(s, c, 'handy')) {
            s.flags.pretzelDeliveryDay ??= dayOf(s.time) + FIRST_PRETZELS_DAYS;
            gain(s, { food: 8 });
            good(s, `${c.name} caught the cart by the axle, one-handed. The vendor wept and paid them in pretzels.`);
          } else {
            s.flags.pretzelWheel = s.time;
            const coins = rand(s).int(8, 20);
            earn(s, coins);
            c.energy = Math.max(0, c.energy - 30);
            bad(s,
              `${c.name} and the cart both went into the fountain. The crowd applauded. ${c.name} climbed out with $${coins} in quarters stuck to them.`);
          }
        },
      },
      {
        label: () => 'Loot the wreckage',
        run: (s) => {
          s.flags.pretzelWheel = s.time;
          gain(s, { food: 5 });
          pa(s, 'Will the owner of a pretzel cart please come to the fountain. Your cart is in the fountain.');
          good(s, 'The crew ate pretzels out of a fountain. They were only a little wet.');
        },
      },
    ],
  },
  {
    key: 'ferret',
    art: 'ferret',
    title: 'A Ferret in the Ducts',
    where: 'home',
    when: (s) => !s.flags.ferret && storeOpen(s, 'petpalace'),
    body: (_s, c) =>
      `A ferret escaped from Pet Palace and moved into your ceiling. So far he has stolen a spork, two AA batteries, and ${c.name}'s left sock. He is staring at you. He is vibrating.`,
    choices: [
      {
        label: () => 'Keep him. His name is Bandit.',
        run: (s) => {
          s.flags.ferret = 1;
          gain(s, { parts: -5 });
          addMood(s, 6);
          good(s, 'Bandit lives here now. He sleeps in a Pringles can. Every morning he drags a snack back from the vents.');
        },
      },
      {
        label: () => 'Return him for the reward',
        run: (s) => {
          earn(s, 25);
          raiseSuspicion(s, 3, 'suspiciously good at ferrets');
          bad(s, 'Pet Palace paid the $25 reward, then asked where exactly you found him. You said "around."');
        },
      },
    ],
  },
  {
    key: 'psychic',
    when: (s) => !fountainDrained(s),
    art: 'psychic',
    title: 'Madame Zelda Senses Something',
    where: 'mall',
    hours: [10, 20],
    body: (_s, c) =>
      `The psychic at the Center Court kiosk grabs ${c.name}'s wrist as they walk by.\n\n“There’s something above you. Something expensive.”\n\nShe turns over a card, looks at it, and covers it with her hand.`,
    choices: [
      {
        label: () => 'Pay $20 for a reading',
        disabled: (s) => (s.cash < 20 ? 'Not enough cash' : undefined),
        run: (s) => {
          s.cash -= 20;
          const card = rand(s).int(0, 2);
          if (card === 0) {
            raiseSuspicion(s, -6, 'the spirits are calm');
            good(s, 'The Moon card. "The eyes that watch will grow tired." Mall security seems strangely relaxed today.');
          } else if (card === 1) {
            s.pools.fountain = (s.pools.fountain ?? 0) + 30;
            good(s, 'The Ace of Cups. "Wealth... from water." There is $30 more than usual in the fountain tonight.');
          } else {
            s.cash += 20;
            addMood(s, -2);
            bad(s, 'The Tower card. Madame Zelda refunds you out of pity and gives you a crystal "for the road."');
          }
        },
      },
      {
        label: () => 'Call her a fraud',
        run: (s, c) => {
          if (passes(s, c, 'charm')) {
            s.rooms.forEach((r) => (r.complaint = Math.max(0, r.complaint - 20)));
            good(s,
              `Madame Zelda, insulted, tells every store manager the mall is haunted. Now every thump in the ceiling is "probably just the ghost."`);
          } else {
            c.energy = Math.max(0, c.energy - 25);
            addMood(s, -5);
            bad(s, `Madame Zelda cursed ${c.name}. ${c.name} stubbed a toe, lost a shoe, and got gum in their hair, all within the hour.`);
          }
        },
      },
    ],
  },
  {
    key: 'mallwalkers',
    art: 'mallwalkers',
    title: 'Mallwalker Turf War',
    where: 'any',
    hours: [7, 11],
    body: (_s, c) =>
      `The Northgate Mallwalkers Club says ${c.name} has been cutting corners on their laps. Their captain, Doris, 81, in a matching teal tracksuit, demands satisfaction.\n\nThree laps. Loser buys Dairy Queen.`,
    choices: [
      {
        label: () => 'Race Doris',
        run: (s, c) => {
          if (rand(s).chance(0.25 + c.energy / 250)) {
            raiseSuspicion(s, -4, 'mallwalker approved');
            good(s,
              `${c.name} edged out Doris by a visor. The Mallwalkers now walk in formation around ${c.name} every morning, like a tiny teal Secret Service.`);
          } else {
            c.energy = Math.max(0, c.energy - 40);
            s.cash = Math.max(0, s.cash - 8);
            bad(s, `Doris lapped ${c.name} twice and didn't break a sweat. ${c.name} bought her a Blizzard. She ordered a large.`);
          }
        },
      },
      {
        label: () => 'Join the club ($10 dues)',
        disabled: (s) => (s.cash < 10 ? 'Not enough cash' : undefined),
        run: (s, c) => {
          s.cash -= 10;
          c.heat = Math.max(0, c.heat - 40);
          wear(s, c, 'mallwalker', MALLWALKER_DAYS);
          good(s, `${c.name} got a visor, a pedometer, and a laminated membership card. Nobody looks twice at a mallwalker.`);
        },
      },
    ],
  },
  {
    key: 'vent',
    art: 'vent',
    title: 'The Ceiling Speaks',
    where: 'home',
    hours: [10, 20],
    when: (s) => storeOpen(s, 'ebgamez'),
    body: (_s, c) =>
      `The vent over EB Games carries ${c.name}'s voice straight down. A kid playing the Halo 2 demo just asked the ceiling if it was God.`,
    choices: [
      {
        label: () => 'Speak as the Voice of the Ceiling',
        run: (s, c) => {
          if (passes(s, c, 'charm')) {
            gain(s, { food: OFFERING_FOOD });
            s.flags.ceilingVoice = 1;
            s.flags.ventOfferingsUntil = dayOf(s.time) + OFFERING_DAYS;
            good(s, 'The kids of EB Games now leave offerings of Bagel Bites under the vent. The Voice of the Ceiling is pleased.');
          } else {
            complain(s, 'ebgamez', 35);
            raiseSuspicion(s, 3, 'the ceiling swore');
            bad(s, 'A kid told his mom the ceiling said a bad word. His mom told the manager. The manager is staring at the vent.');
          }
        },
      },
      {
        label: () => 'Whisper him the cheat codes',
        run: (s) => {
          s.flags.ventKid ??= s.time;
          addMood(s, 3);
          good(s, "The kid beat the level. He looked up, nodded once, and told nobody. That's a good kid.");
        },
      },
    ],
  },
  {
    key: 'hotdog',
    art: 'hotdog',
    title: 'The Hot Dog Suit',
    where: 'any',
    body: (_s, c) =>
      `Someone threw a six-foot foam hot dog costume into the dumpster behind the Food Court. ${c.name} is already wearing it. You did not see them put it on.`,
    choices: [
      {
        label: () => 'Wear it around the mall',
        run: (s, c) => {
          const tips = rand(s).int(10, 30);
          c.heat = 0;
          earn(s, tips);
          wear(s, c, 'hotdog', HOTDOG_DAYS);
          good(s,
            `Nobody recognizes a hot dog. ${c.name} posed for photos with toddlers all afternoon and made $${tips}. The suit is staying on.`);
        },
      },
      {
        label: () => 'Sell it on eBay',
        run: (s) => {
          gain(s, { goods: 10 });
          good(s, 'Listed as "VINTAGE MASCOT SUIT RARE L@@K." Worth about ten goods to the right weirdo.');
        },
      },
      {
        label: () => 'Hang it in the ceiling',
        disabled: (
          s,
        ) => (s.objects.some((o) => o.type === 'hotdog')
          ? 'One hot dog is enough'
          : !giftSpot(s, 'hotdog')
          ? 'No free deck space'
          : undefined),
        run: (s) => {
          const at = placeGift(s, 'hotdog')!;
          good(s, 'The hot dog hangs from the rafters now. It watches over the crew. They salute it before bed.', at);
        },
      },
    ],
  },
  {
    key: 'furby',
    art: 'furby',
    title: 'The Furby Knows',
    where: 'home',
    when: (s) => storeOpen(s, 'kbtoyz'),
    body: (_s, c) =>
      `A Furby fell through a KB Toys vent and landed in your ceiling. It will not stop talking. It is learning words. It has learned "${c.name}."`,
    choices: [
      {
        label: () => 'Teach it to say "ceiling empty"',
        run: (s, c) => {
          if (passes(s, c, 'charm')) {
            raiseSuspicion(s, -5, 'the Furby vouched for you');
            good(s,
              'A clerk found the Furby in the morning. It said "CEILING EMPTY" and everyone laughed. Rumors of ceiling people sound sillier now.');
          } else {
            raiseSuspicion(s, 6, 'snitch Furby');
            bad(s,
              `A clerk found the Furby in the morning. It said "HI ${c.name.toUpperCase()}! ${c.name.toUpperCase()} UP THERE!" The clerk looked up for a long time.`);
          }
        },
      },
      {
        label: () => 'Take out the batteries',
        run: (s) => {
          gain(s, { parts: 5 });
          log(s, 'One last, slow "me... love... you..." and then silence. +5 parts.', 'info');
        },
      },
    ],
  },
  {
    key: 'glamour',
    art: 'glamour',
    title: 'Glamour Shots',
    where: 'mall',
    hours: [10, 20],
    body: (_s, c) =>
      `${c.name} wandered into the free makeover promo at the Glamour Shots booth. They now have frosted tips, a denim-on-denim outfit, and a feather boa. A photographer is fogging the backdrop.`,
    choices: [
      {
        label: () => 'Buy the photo package ($15)',
        disabled: (s) => (s.cash < 15 ? 'Not enough cash' : undefined),
        run: (s, c) => {
          s.cash -= 15;
          c.heat = Math.max(0, c.heat - 40);
          addMood(s, 5);
          good(s,
            `The crew framed ${c.name}'s soft-focus portrait over the futon. ${c.name} keeps the frosted tips. The mall cops don't recognize them at all.`);
        },
      },
      {
        label: () => 'Walk out with the fog machine',
        run: (s, c) => {
          gain(s, { parts: 15 });
          if (!passes(s, c, 'stealth')) raiseSuspicion(s, 4, 'missing fog machine');
          good(s, `${c.name} walked out of Glamour Shots inside a cloud of fog, carrying the fog machine. Stripped for 15 parts.`);
        },
      },
    ],
  },
];

const HIJINX_BY_KEY = Object.fromEntries(HIJINX.map((h) => [h.key, h]));

function inHours(s: GameState, h: Hijinx, hour: number): boolean {
  if (!h.hours) return true;
  const open = mallHours(dayOf(s.time));
  return !!open && hour >= h.hours[0] && hour < Math.min(h.hours[1], open.close / 60);
}

const isAt = (c: Crew, where: Where) =>
  c.state !== 'away' && c.state !== 'fleeing' && c.state !== 'sleeping' && (where === 'any' || (where === 'mall') === (c.layer === 0));

const canTakePart = (c: Crew, h: Hijinx) => isAt(c, h.where) && (!h.accepts || h.accepts(c));

export function startHijinx(s: GameState, hour: number) {
  const eligible = HIJINX.filter((h) => inHours(s, h, hour) && (!h.when || h.when(s)) && s.crew.some((c) => canTakePart(c, h)));
  if (!eligible.length) return;
  const lastSeen = (h: Hijinx) => s.flags[`hjx_${h.key}`] ?? -99;
  const stalest = Math.min(...eligible.map(lastSeen));
  const h = rand(s).pick(eligible.filter((e) => lastSeen(e) <= stalest + 7));
  const c = rand(s).pick(s.crew.filter((x) => canTakePart(x, h)));
  showHijinx(s, h, c);
}

function showHijinx(s: GameState, h: Hijinx, c: Crew) {
  s.flags[`hjx_${h.key}`] = dayOf(s.time);
  pushModal(s, {
    title: h.title,
    art: h.art,
    body: h.body(s, c),
    choices: h.choices.map((ch, i) => ({ label: ch.label(c), action: { type: 'hijinx' as const, key: h.key, index: i, crewId: c.id },
      disabled: ch.disabled?.(s) })
    ),
  });
}

export function resolveHijinx(s: GameState, key: string, choice: number, crewId: number) {
  const c = s.crew.find((x) => x.id === crewId);
  if (c) HIJINX_BY_KEY[key].choices[choice].run(s, c);
}

// Dev tools only: fire a specific hijinx, preferring a Bat who is in the right place.
export const HIJINX_KEYS = HIJINX.map((h) => h.key);

export function forceHijinx(s: GameState, key: string): boolean {
  const h = HIJINX_BY_KEY[key];
  if (!h) return false;
  const c = s.crew.find((x) => canTakePart(x, h)) ?? s.crew.find((x) => x.state !== 'away');
  if (!c) return false;
  showHijinx(s, h, c);
  return true;
}
