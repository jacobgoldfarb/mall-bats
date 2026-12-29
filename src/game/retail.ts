import { counterTalk } from './dialogue';
import { countingStock, fountainDrained } from './rules/nightClosures';
import { moveAgent } from './engine/movement';
import { LAYOUT, W, idx } from './layout';
import { cleanupMinutes, lastLook, lightsOutForGood } from './lastShift';
import { hash2 } from './rng';
import type { GameState, Npc } from './state';
import { dayOf, mallHours, minuteOfDay, type Phase } from './time';
import { agentNode, goTo, ACCESS_SHOPPER, ACCESS_STAFF, nearestWalkableInRoom } from './world';

const dock = idx(47, 2);
const west = idx(2, 13);
const east = idx(45, 13);
const south = idx(23, 23);

function shift(id: string, entrance: number, post: number, customer: number, stock?: number) {
  return { room: LAYOUT.roomIndex[id], entrance, post, customer, stock };
}

// In clock-in order. Food counters span a whole row, with access only from the service corridor.
const shifts = [
  shift('sbarrito', dock, idx(20, 4), idx(20, 6)),
  shift('samgroovy', west, idx(8, 5), idx(8, 6), idx(9, 8)),
  shift('teriyaki', dock, idx(22, 4), idx(22, 6)),
  shift('blockbusted', south, idx(15, 21), idx(16, 21), idx(15, 18)),
  shift('cinnabomb', dock, idx(26, 4), idx(26, 6)),
  shift('radiohut', west, idx(15, 5), idx(15, 6), idx(16, 8)),
  shift('jubilee', dock, idx(24, 4), idx(24, 6)),
  shift('abercromp', west, idx(9, 22), idx(9, 21), idx(8, 19)),
  shift('funzone', east, idx(34, 9), idx(34, 8), idx(34, 6)),
  shift('boundaries', south, idx(13, 21), idx(12, 21), idx(12, 19)),
  shift('ebgamez', dock, idx(29, 5), idx(29, 6), idx(29, 8)),
  shift('kbtoyz', east, idx(34, 19), idx(35, 19), idx(34, 21)),
  shift('hotspot', west, idx(12, 5), idx(12, 6), idx(11, 8)),
  shift('bbw', south, idx(30, 21), idx(30, 20), idx(30, 17)),
  shift('spenceleys', dock, idx(38, 5), idx(38, 6), idx(39, 9)),
  shift('zalez', east, idx(39, 21), idx(39, 20), idx(39, 18)),
  shift('petpalace', south, idx(26, 20), idx(27, 20), idx(26, 18)),
  shift('searz', west, idx(3, 12), idx(4, 12), idx(2, 10)),
  shift('dillmans', east, idx(44, 12), idx(43, 12), idx(44, 10)),
  shift('claire', south, idx(20, 21), idx(21, 21), idx(20, 19)),
];
const byRoom = new Map(shifts.map((job) => [job.room, job]));
const food = shifts.filter((job) => LAYOUT.rooms[job.room].kind === 'food');
const tables = LAYOUT.fixtures.filter((f) => f.kind === 'table' && f.room === LAYOUT.roomIndex.foodcourt).map((f) => idx(f.x, f.y));
const seats = tables.flatMap((i) => [i + 1, i - 1]);
const rim = [idx(23, 15), idx(24, 15), idx(25, 14), idx(25, 13)];
const audience = [idx(22, 15), idx(23, 16), idx(22, 17), idx(23, 17)];
const busker = (s: GameState) => s.crew.find((c) => c.state === 'working' && c.activeJob === 'busk' && c.layer === 0);
const trading = (s: GameState, room: number) => !s.rooms[room].vacant && !s.rooms[room].popup;

// People on break from nearby stores join the regular shopping traffic.
// Count diners as they approach so a long walk never causes a second wave of spawns.
const breakRooms = ['hall', 'ebgamez', 'radiohut', 'funzone', 'hotspot', 'bbw', 'blockbusted', 'kbtoyz'].map((id) => LAYOUT.roomIndex[id]);

export function lunchBreak(s: GameState, crowd: number) {
  const minute = Math.floor(minuteOfDay(s.time));
  const hours = mallHours(dayOf(s.time));
  if (!hours || minute < hours.open || minute >= hours.close - 30) return;
  const elapsed = minute - hours.open;
  if (elapsed % (elapsed < 30 ? 3 : 5)) return;
  const rush = (minute >= 630 && minute < 825) || (minute >= 975 && minute < 1140);
  const target = Math.min(16, Math.round(5 + 6 * crowd + (rush ? 5 : 0)));
  const visitors = s.npcs.filter((n) => n.foodTrip && n.state !== 'leaving');
  if (visitors.length >= target || !food.some((j) => trading(s, j.room))) return;
  const sources = breakRooms.filter((ri) => trading(s, ri));
  if (!sources.length) return;
  const source = sources[elapsed === 0 ? 0 : Math.floor(hash2(minute, s.seed, dayOf(s.time)) * sources.length)];
  const shop = LAYOUT.rooms[source];
  return { x: Math.floor((shop.x0 + shop.x1) / 2), y: shop.y0 === 4 ? shop.y1 : shop.y0 };
}

export function clockIn(s: GameState, hire: (x: number, y: number, room: number) => Npc) {
  const day = dayOf(s.time);
  const hours = mallHours(day);
  if (!hours) return;
  const start = hours.open < 360 ? hours.open - 60 : 360;
  const now = minuteOfDay(s.time);
  // Midday loads from older saves and the title demo skip the morning commute.
  const alreadyOpen = now >= hours.open;
  const present = new Set(s.npcs.filter((n) => n.kind === 'clerk').map((n) => n.route));
  shifts.forEach(({ room, entrance, post }, i) => {
    if (present.has(room) || !trading(s, room) || lightsOutForGood(s, room)) return;
    const slot = i === 0 ? 0 : i + hash2(day, room, s.seed) * 0.65;
    if (now < start + Math.floor(slot * (hours.open - start - 15) / shifts.length)) return;
    const from = alreadyOpen ? post : entrance;
    const n = hire(from % W, Math.floor(from / W), room);
    n.state = goTo(s, n, [post], ACCESS_STAFF) ? 'commute' : 'gone';
  });
}

function face(n: Npc, tile: number) {
  n.facing = Math.atan2(Math.floor(tile / W) + 0.5 - n.y, tile % W + 0.5 - n.x);
}

export const isCooking = (n: Npc) =>
  n.kind === 'clerk' && n.state === 'serving' && LAYOUT.rooms[n.route].kind === 'food' && n.timer < 14 && n.timer > 5;

// Trigger once when a rendered frame crosses the matching point of the action.
export function courtSound(n: Npc, elapsed: number) {
  const crossed = (time: number) => n.timer <= time && n.timer + elapsed > time;
  if (n.state === 'wishing' && crossed(5)) return 'splash';
  if (n.state === 'eating' && crossed(42)) return 'clink';
  if (n.state === 'serving' && LAYOUT.rooms[n.route].kind === 'food' && crossed(5)) return 'pickup';
}

export function checkCeiling(s: GameState, room: number) {
  const clerk = s.npcs.find((n) => n.kind === 'clerk' && n.route === room && (n.state === 'tending' || n.state === 'stocking'));
  if (!clerk) return;
  const rs = s.rooms[room];
  const r = LAYOUT.rooms[room];
  const spot = nearestWalkableInRoom(room, rs.hotW ? rs.hotX : (r.x0 + r.x1) / 2, rs.hotW ? rs.hotY : (r.y0 + r.y1) / 2);
  if (!goTo(s, clerk, [idx(spot.x, spot.y)], ACCESS_STAFF)) return;
  clerk.state = 'checkingCeiling';
  clerk.timer = 8;
  return clerk;
}

export function updateClerk(s: GameState, n: Npc, dt: number, phase: Phase) {
  const job = byRoom.get(n.route);
  if (!job) {
    n.state = 'gone';
    return;
  }
  const afterHours = phase === 'closing' || phase === 'night';
  if ((afterHours && !countingStock(s, job.room)) || !trading(s, job.room) || n.state === 'offduty') {
    if (n.state !== 'offduty') {
      const elapsed = minuteOfDay(s.time) - (mallHours(dayOf(s.time))?.close ?? 0);
      const look = lastLook(s, job.room, elapsed);
      if (look >= 0 && look < 10 && LAYOUT.roomAt[agentNode(n)] === job.room) {
        n.moving = false;
        n.bubble = undefined;
        if (look < 8) n.facing = look < 4 ? Math.PI : 0;
        else face(n, job.post);
        return;
      }
      if (phase === 'closing' && trading(s, job.room) && elapsed < cleanupMinutes(n.route)) {
        if (n.state !== 'closingUp') {
          n.state = 'closingUp';
          n.bubble = undefined;
          goTo(s, n, [job.stock ?? job.post], ACCESS_STAFF);
        }
        if (moveAgent(n, n.speed, dt)) {
          n.moving = false;
          face(n, job.customer);
        }
        return;
      }
      n.state = 'offduty';
      n.bubble = undefined;
      if (!goTo(s, n, [dock, west, east, south], ACCESS_STAFF)) n.state = 'gone';
    }
    if (moveAgent(n, n.speed, dt)) n.state = 'gone';
    return;
  }
  if (n.state === 'checkingCeiling') {
    if (!moveAgent(n, n.speed, dt)) return;
    n.moving = false;
    if (n.timer === 8) n.bubble = { text: 'Right above here.', until: s.time + n.timer, tone: 'info', overheard: job.room };
    n.timer -= dt;
    n.facing = n.timer > 4 ? 0 : Math.PI;
    if (n.timer <= 0) {
      n.state = 'stocking';
      n.timer = 0;
    }
    return;
  }
  if (n.state === 'serving') {
    n.timer -= dt;
    if (LAYOUT.rooms[job.room].kind === 'food') face(n, isCooking(n) ? job.post + 1 : job.customer);
    if (n.timer > 0) return;
    n.state = 'tending';
    n.timer = 32;
  }
  if (n.state === 'tending' || n.state === 'stocking') {
    n.timer -= dt;
    if (n.timer > 0) return;
    const busy = s.npcs.some((a) => a.kind === 'shopper' && a.goal === job.customer);
    if (n.state === 'tending' && !busy && job.stock !== undefined && goTo(s, n, [job.stock], ACCESS_STAFF)) {
      n.state = 'walk';
    } else if (n.state === 'stocking' && goTo(s, n, [job.post], ACCESS_STAFF)) {
      n.state = 'walk';
    } else {
      n.timer = 16;
      face(n, busy || Math.sin(s.time + n.route) > 0 ? job.customer : job.post + 1);
    }
    return;
  }
  if (!moveAgent(n, n.speed, dt)) return;
  n.moving = false;
  n.state = n.goal === job.post ? 'tending' : 'stocking';
  n.timer = n.state === 'tending' ? 50 + n.route % 25 : 12;
  face(n, n.state === 'tending' ? job.customer : job.post);
}

export function shoppingStop(s: GameState, shopper: Npc, tile: number) {
  const ri = LAYOUT.roomAt[tile];
  const free = (stop: number) => !s.npcs.some((n) => n.kind === 'shopper' && n !== shopper && n.goal === stop);
  if (ri === LAYOUT.roomIndex.court) {
    const spots = (busker(s) ? audience : rim).filter(free);
    return spots.length ? spots[shopper.id % spots.length] : tile;
  }
  if (ri === LAYOUT.roomIndex.foodcourt) {
    const counters = food.filter((job) => trading(s, job.room));
    // Each two-tile counter has a register and one waiting spot.
    for (const offset of [0, 1]) {
      const spots = counters
        .filter((job) => offset === 1 || !s.npcs.some((a) => a.state === 'queue' && a.goal === job.customer + 1))
        .map((job) => job.customer + offset)
        .filter((i) => free(i) && !s.crew.some((c) => c.layer === 0 && c.goal === i));
      if (spots.length) return spots[Math.floor(hash2(shopper.id, tile, s.seed) * spots.length)];
    }
    return rim.find(free) ?? tile;
  }
  const job = byRoom.get(ri);
  if (job && trading(s, ri) && free(job.customer) && hash2(shopper.id, tile) >= 0.25) return job.customer;
  return tile;
}

const exchanges: Record<string, string[][]> = {
  sbarrito: [
    ['Root beer?', 'Two straws.'],
    ['Onion rings?', 'Biggest you got.'],
    ['Frosted mug?', 'I’ve got time.'],
    ['For here?', 'Till my ride comes.'],
  ],
  teriyaki: [
    ['Free sample?', 'One more.'],
    ['Usual?', 'Extra sauce.'],
    ['Chopsticks?', 'Better give me a fork.'],
    ['How spicy?', 'I’ve got a shift.'],
  ],
  cinnabomb: [
    ['Gravy?', 'Drown it.'],
    ['Fork?', 'Two, please.'],
    ['Vinegar?', 'Pass the bottle.'],
    ['Sharing?', 'Absolutely not.'],
  ],
  jubilee: [
    ['Dip it?', 'Chocolate.'],
    ['Small?', 'It’s payday.'],
    ['Cone or cup?', 'Both. It melts.'],
    ['Extra spoon?', 'She said just a bite.'],
  ],
  samgroovy: [['Gift receipt?', 'It’s for me.'], ['Want the single?', 'I need the B-side.'], ['Heard this one?', 'It’s in my Discman.']],
  blockbusted: [['Late fees.', 'Again?'], ['DVD or tape?', 'Tape. Grandma’s.'], ['Back by noon.', 'This time, yeah.']],
  funzone: [['More tokens?', 'Last dollar.'], ['Cash these in?', 'Saving for the lamp.'], ['High score?', 'Those are my initials.']],
  petpalace: [['He talks.', 'What’d he say?'], ['Want to hold him?', 'Can he bite?'], ['Just looking?', 'My mom said no.']],
  ebgamez: [['Preorder?', 'Already did.'], ['Trade-in?', 'Don’t tell my brother.'], ['Memory card?', 'I learned my lesson.']],
  radiohut: [['Double A?', 'Triple. I checked.'], ['Need a cable?', 'This end’s yellow.']],
  boundaries: [['Bookmark?', 'I use the receipt.'], ['Found it?', 'Last copy.']],
  claire: [['Both ears?', 'Just the left.'], ['Want a mirror?', 'Give me a second.']],
  bbw: [['Try this one.', 'Cucumber melon?'], ['Another lotion?', 'Different purse.']],
  zalez: [['Know the size?', 'I brought a ring.'], ['Big day?', 'If she says yes.']],
};
const standard = [
  ['Need a bag?', 'Please.'],
  ['Gift wrap?', 'Sure.'],
  ['Cash or card?', 'Debit.'],
  ['Last one.', 'I’ll take it.'],
  ['Gift receipt?', 'Slip it in the bag.'],
  ['Exact change?', 'Somewhere in here.'],
  ['On hold?', 'Under my mom’s name.'],
];

// Leave room for the other half of an exchange, especially at adjacent tills.
export function roomToTalk(s: GameState, speaker: Npc) {
  return !s.npcs.some((n) => {
    const replying = n.purchase?.reply && n.timer >= 10;
    if (n.layer !== speaker.layer || (!replying && (n.bubble?.until ?? 0) <= s.time)) return false;
    return (n.x - speaker.x) ** 2 + (n.y - speaker.y) ** 2 < 2.5 ** 2;
  });
}

export function startVisit(s: GameState, shopper: Npc) {
  const tile = agentNode(shopper);
  if (rim.includes(tile) && !fountainDrained(s)) {
    shopper.state = 'wishing';
    shopper.timer = 14;
    shopper.facing = Math.atan2(14 - shopper.y, 24 - shopper.x);
    return true;
  }
  if (audience.includes(tile)) {
    const act = busker(s);
    if (!act) return false;
    shopper.state = 'listening';
    shopper.timer = 24;
    face(shopper, agentNode(act));
    if (shopper.id % 3 === 0 && roomToTalk(s, shopper)) {
      const cheers = ['Play it again!', 'I know this one!', 'Do you take requests?', 'One more song!'];
      shopper.bubble = { text: cheers[Math.floor(hash2(shopper.id, s.seed) * cheers.length)], until: s.time + 9 };
    }
    return true;
  }
  const line = food.find((j) => j.customer + 1 === tile);
  if (line && trading(s, line.room)) {
    shopper.state = 'queue';
    shopper.timer = 32;
    face(shopper, line.post);
    return true;
  }
  const job = shifts.find((j) => j.customer === tile);
  if (!job || !trading(s, job.room)) return false;
  const clerk = s.npcs.find((n) => n.kind === 'clerk' && n.route === job.room && n.state === 'tending');
  if (!clerk) return false;
  face(clerk, tile);
  face(shopper, job.post);
  const lines = (!s.rooms[job.room].tenant && exchanges[LAYOUT.rooms[job.room].id]) || standard;
  const exchange = counterTalk(s.rooms[job.room], shopper, s.seed);
  const overheard = exchange ? job.room : undefined;
  const [ask, reply] = exchange ?? lines[Math.floor(hash2(shopper.id, job.room, s.seed) * lines.length)];
  clerk.state = 'serving';
  clerk.timer = 18;
  const speaking = roomToTalk(s, shopper);
  if (speaking) clerk.bubble = { text: ask, until: s.time + 8, overheard };
  shopper.state = 'buying';
  shopper.timer = 18;
  shopper.purchase = { room: job.room, reply: speaking ? reply : '', overheard };
  return true;
}

export function waitInLine(s: GameState, n: Npc, dt: number) {
  n.timer -= dt;
  const register = agentNode(n) - 1;
  if (!s.npcs.some((a) => a.kind === 'shopper' && a.goal === register) && goTo(s, n, [register], ACCESS_SHOPPER)) {
    n.state = 'walk';
    return false;
  }
  return n.timer <= 0;
}

export function sitDown(s: GameState, n: Npc) {
  n.state = 'eating';
  const table = tables.includes(n.goal - 1) ? n.goal - 1 : n.goal + 1;
  face(n, table);
  n.timer = 46 + n.id % 27;
  const friend = s.npcs.find((a) => a.state === 'eating' && a.goal === 2 * table - n.goal);
  if (friend && friend.timer > 9 && roomToTalk(s, friend)) {
    const lines = [
      'Try one.',
      'You want these?',
      'Trade you.',
      'Five more minutes.',
      'Still on break?',
      'Save my seat.',
      'Got a napkin?',
      'Your straw’s in the bag.',
    ];
    friend.bubble = { text: lines[n.id % lines.length], until: s.time + 8 };
  }
}

// Returns true when the shopper is ready for their next destination.
export function finishSale(s: GameState, n: Npc, dt: number) {
  const { room, reply, overheard } = n.purchase!;
  n.timer -= dt;
  if (reply && n.timer < 10 && n.timer + dt >= 10 && (n.bubble?.until ?? 0) <= s.time) {
    n.bubble = { text: reply, until: s.time + 8, overheard };
  }
  if (n.timer > 0) return false;
  n.purchase = undefined;
  if (!trading(s, room)) return true;
  if (LAYOUT.rooms[room].kind !== 'food') {
    n.bag = LAYOUT.rooms[room].accent;
    return true;
  }
  const free = seats.filter((i) => !s.npcs.some((other) => other.goal === i));
  if (!free.length) return true;
  // Some diners take the first chair. Others carry their tray further into the court.
  const goals = n.id % 2 ? free : [free[Math.floor(hash2(n.id, room) * free.length)]];
  if (!goTo(s, n, goals, ACCESS_SHOPPER)) return true;
  n.meal = room;
  n.state = 'toTable';
  return false;
}
