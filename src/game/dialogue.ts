import { idx, LAYOUT } from './layout';
import { moodReport } from './needs';
import { hash2 } from './rng';
import type { Crew, GameState, Npc, RoomState } from './state';

// Each opener also works if the other Bat gets called away.
type Exchange = readonly [string, string?];
const upstairs = {
  hungry: [
    ['Who ate the last Pizza Pop?', 'I split it four ways.'],
    ['I can hear my stomach.', 'So can I.'],
    ['Any fries left?', 'Just the salt.'],
  ],
  beds: [
    ['Where do I sleep?', 'See that dry patch?'],
    ['I call the smooth plywood.', 'Save me a corner.'],
    ['Anyone got a spare pillow?', 'Roll up my coat.'],
  ],
  cold: [
    ['I can see my breath.', 'Keep the mitts on.'],
    ['My shampoo froze.', 'Mine too.'],
    ['I slept in my boots.', 'How was it?'],
  ],
  overtime: [
    ['Didn’t I just clock out?', 'That was yesterday.'],
    ['Both shifts again?', 'I’ll put coffee on.'],
    ['My break’s overdue.', 'By how many days?'],
    ['What day is it?', 'Still Tuesday in my head.'],
    ['I’m hearing the till in my sleep.', 'Cash or debit?'],
  ],
  tired: [
    ['Wake me for supper.', 'I’ll save you a plate.'],
    ['My feet are killing me.', 'Scoot over.'],
    ['I could sleep on the escalator.', 'Take the slow one.'],
    ['Even my socks hurt.', 'Take ’em off.'],
    ['Just resting my eyes.', 'Standing up?'],
  ],
  home: [
    ['I miss having a bathtub.', 'How wide’s the hatch?'],
    ['I miss having a front door.', 'We’ve got a trapdoor.'],
    ['I miss having a living room.', 'With a rug.'],
  ],
  lamp: [['I can read up here.', 'What’ve you got?'], ['Look at that. A reading light.', 'Pass me the comics.']],
  absent: [['I keep counting an extra plate.', 'Leave it out.'], ['It’s quiet up here.', 'I know.']],
  warm: [['I can feel my toes again.', 'Move over.'], ['My mitts are drying.', 'Mine are next.']],
  fed: [['That hit the spot.', 'Pass the ketchup.'], ['I missed eating like this.', 'Slow down.']],
  settled: [['My own bed.', 'I washed the pillowcase.'], ['No more splinters.', 'Night.']],
  leisure: [
    ['I needed this.', 'Me too.'],
    ['Five more minutes.', 'Make it ten.'],
    ['I’m staying right here.', 'Good spot.'],
  ],
  hotMeal: [['Careful, the bowl’s hot.', 'So’s the fork.'], ['Real steam.', 'Fogged up my glasses.']],
  smallTalk: [
    ['You hear that song again?', 'I know the bass part.'],
    ['Where’d you get that watch?', 'Lost and Found.'],
    ['You ever miss windows?', 'Only when it snows.'],
    ['Is that my good towel?', 'You have a good towel?'],
    ['What’s the rent down there?', 'Keep your voice down.'],
    ['Think they know?', 'They wave at the vents.'],
    ['Who gets the last slice?', 'Best two out of three.'],
    ['My mom’s coming to visit.', 'Does she climb?'],
  ],
} satisfies Record<string, Exchange[]>;

type Topic = keyof typeof upstairs;
export interface SpokenLine {
  topic: Topic;
  bat: number;
  text: string;
  until: number;
  reply?: { bat: number; text: string };
}

export interface HomeTalk {
  last: Partial<Record<Topic, { at: number; pick: number }>>;
  next: number;
  bedsAtShortage?: number;
  line?: SpokenLine;
}

const LINE_MINUTES = 16;
const DAY_MINUTES = 1440;
const CHAT_GAP_MINUTES = 120;

function available(s: GameState, c: Crew) {
  if (c.hiding || c.climb || c.detect > 0.02 || (c.bubble?.until ?? 0) > s.time) return false;
  if (c.state === 'toHome') return true;
  return c.layer === 1
    && (c.state === 'idle' || c.state === 'leisure' || c.state === 'eating' || c.state === 'working' || c.state === 'toLeisure');
}

function nearby(a: Crew, b: Crew) {
  return a !== b && a.layer === b.layer && Math.hypot(a.x - b.x, a.y - b.y) <= 4;
}

export function updateHomeTalk(s: GameState) {
  const talk: HomeTalk = s.homeTalk ??= { last: {}, next: 0 };
  if (s.inspections.some((i) => i.state === 'walking' || i.state === 'climbing')) {
    delete talk.line;
    return;
  }
  if (talk.line) {
    const { bat, reply, topic, until } = talk.line;
    const speaker = s.crew.find((c) => c.id === bat);
    if (!speaker || !available(s, speaker)) delete talk.line;
    else if (s.time >= until) {
      const other = reply && s.crew.find((c) => c.id === reply.bat);
      delete talk.line;
      if (other && available(s, other) && nearby(speaker, other)) {
        talk.line = { topic, ...reply, until: s.time + LINE_MINUTES };
      }
    }
    return;
  }
  if (Math.floor(s.time) % 5 || (!s.flags.auctionKnown && s.crew.length === 1 && !s.missedMeals)) return;
  const { last } = talk;
  const recent = (topic: Topic) => s.time - (last[topic]?.at ?? -Infinity) < DAY_MINUTES;
  if (s.time < talk.next && !recent('hungry') && !recent('cold') && !recent('beds')) return;
  const free = s.crew.filter((c) => available(s, c));
  if (!free.length) return;
  const home = free.filter((c) => c.layer === 1);
  const mood = moodReport(s);
  const pair = home.find((c) => c.state !== 'working' && home.some((b) => nearby(c, b)));
  const lead = pair ?? home[Math.floor(hash2(s.seed, s.time) * home.length)];
  const say = (topic: Topic, speaker = lead) => {
    if (!speaker || recent(topic)) return false;
    const other = home.find((b) => nearby(speaker, b) && !b.moving) ?? home.find((b) => nearby(speaker, b));
    const choices = upstairs[topic];
    const roll = Math.floor(hash2(speaker.id, s.time, s.seed) * choices.length);
    const pick = roll === last[topic]?.pick ? (roll + 1) % choices.length : roll;
    const [text, answer] = choices[pick];
    const reply = other && answer ? { bat: other.id, text: answer } : undefined;
    talk.line = { topic, bat: speaker.id, text, reply, until: s.time + LINE_MINUTES };
    last[topic] = { at: s.time, pick };
    talk.next = s.time + CHAT_GAP_MINUTES;
    return true;
  };
  if (!s.missedMeals && recent('hungry') && say('fed')) return;
  if (!mood.missingBeds && recent('beds') && mood.beds > (talk.bedsAtShortage ?? Infinity) && say('settled')) return;
  if (!mood.cold && recent('cold') && say('warm')) return;
  if (s.time < talk.next) return;
  // A tired Bat can go straight to sleep on reaching the hatch.
  const overworked = free.find((c) => mood.overworked.includes(c));
  if (overworked && say('overtime', overworked)) return;
  const tired = free.find((c) => mood.tired.includes(c));
  if (tired && say('tired', tired)) return;
  if (!home.length) return;
  if (s.missedMeals && say('hungry')) return;
  if (mood.missingBeds && say('beds', home.find((c) => c.bedId < 0) ?? lead)) {
    talk.bedsAtShortage = mood.beds;
    return;
  }
  if (mood.cold && say('cold')) return;
  if (s.crew.some((c) => c.state === 'away' && (c.awayReason === 'arrest' || c.awayReason === 'county')) && say('absent')) return;
  if (mood.wantsFurnishings && say('home')) return;
  if (s.missedMeals) return;
  const eating = home.find((c) => c.state === 'eating');
  if (eating && (s.memories?.meal?.until ?? 0) > s.time && say('hotMeal', eating)) return;
  if (last.lamp === undefined && s.objects.some((o) => o.type === 'lamp' && o.powered) && say('lamp')) return;
  const resting = home.find((c) => c.state === 'leisure' && c.useObj >= 0);
  if (resting && say('leisure', resting)) return;
  if (pair) say('smallTalk', pair);
}

export function homeLine(s: GameState, c: Crew, line = s.homeTalk?.line) {
  if (line?.bat === c.id && available(s, c)) return line.text;
}

const downstairs = {
  noises: [['Hear that thumping?', 'I thought it was the CD.'], ['They renovating upstairs?', 'There is no upstairs.']],
  'a weird smell': [['Smell toast?', 'I smell burnt toast.'], ['Is that garlic?', 'It’s coming through the vent.']],
  'a leak': [['Mind the drip.', 'Too late.'], ['Is it raining out?', 'Only in here.']],
  'a rope': [['See that rope?', 'How far up does it go?']],
  'missing coins': [['Short again.', 'Check under the drawer.']],
} satisfies Record<string, Exchange[]>;

export type ComplaintCause = keyof typeof downstairs;

export function counterTalk(room: RoomState, shopper: Npc, seed: number) {
  const cause = room.complaintCause;
  if (!cause || room.complaint < 30 || (room.complaintRate ?? 0) <= 0) return;
  const lines = downstairs[cause];
  if (!lines) return;
  const pick = hash2(shopper.id, shopper.goal, seed);
  if (pick < 0.5) return;
  return lines[Math.floor((pick - 0.5) * 2 * lines.length)];
}

export function overheardRoom(n: Npc) {
  const room = n.bubble?.overheard;
  if (room !== undefined && n.layer === 0 && LAYOUT.roomAt[idx(Math.floor(n.x), Math.floor(n.y))] === room) return room;
}
