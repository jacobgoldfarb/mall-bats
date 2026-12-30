import { BUILD } from './defs';
import type { Crew, GameState, Npc, Placed } from './state';
import { rand } from './ops';

export type Keepsake = 'phone' | 'pad' | 'tape' | 'board' | 'coffee' | 'comic';
interface Pastime {
  item: Keepsake;
  brought: string;
  thoughts: [string, string];
}

const PASTIMES: Record<string, Pastime> = {
  drifter: { brought: 'a pad of graph paper', item: 'pad', thoughts: ['Sketching a floor plan', 'Writing down the good days'] },
  mallrat: { brought: 'a Nokia with one bar', item: 'phone', thoughts: ['Playing Snake', 'Texting the food court'] },
  goth: { brought: 'an unlabelled cassette', item: 'tape', thoughts: ['Rewinding side B', 'Making a tape for nobody'] },
  searz: { brought: 'the Sunday crossword', item: 'pad', thoughts: ['Doing the crossword in pen', 'Drawing plans for a porch'] },
  skater: { brought: 'a skateboard with one pink wheel', item: 'board', thoughts: ['Tightening the trucks', 'Spinning the pink wheel'] },
  techie: { brought: 'a phone marked DEFECTIVE', item: 'phone', thoughts: ['Fixing a stuck key', 'Changing the backlight'] },
  theater: { brought: 'a dog-eared script', item: 'pad', thoughts: ['Marking up a script', 'Reading both parts'] },
  kiosk: { brought: 'a work phone', item: 'phone', thoughts: ['Checking voicemail', 'Recording a new greeting'] },
  grandma: { brought: 'a yellow Walkman', item: 'tape', thoughts: ['Changing Walkman batteries', 'Taping over an ad'] },
  runaway: { brought: 'a comic missing its cover', item: 'comic', thoughts: ['Reading the last page first', 'Tracing a panel'] },
  emo: { brought: 'a spiral notebook', item: 'pad', thoughts: ['Writing a letter', 'Crossing out the last line'] },
  santa: { brought: 'a chipped mug', item: 'coffee', thoughts: ['Warming his hands', 'Dunking a ginger snap'] },
  gary: { brought: 'his night shift mug', item: 'coffee', thoughts: ['Refilling his old mug', 'Counting the exits'] },
};

export const pastime = (c: Crew) => Object.hasOwn(PASTIMES, c.archetype) ? PASTIMES[c.archetype] : PASTIMES.drifter;

export function idleThought(s: GameState, c: Crew) {
  const [first, second] = pastime(c).thoughts;
  const recent = c.guardRecord && s.time - c.guardRecord.at < 2 * 1440;
  const picture = c.id === s.flags.mascot && s.time - (s.flags.photoAt ?? -Infinity) < 1440;
  const thought = recent ? 'Listening for keys' : picture ? 'Practising that pose' : 'Listening to the muzak below';
  return rand(s).pick([first, second, thought]);
}

export function deskBreak(s: GameState, n: Npc) {
  if (!n.isGary || n.moving || n.state !== 'wait' || n.routeI !== 0 || (s.flags.garyFeedingUntil ?? 0) > s.time) return;
  return n.timer > 15 ? 'coffee' : 'pad';
}

export interface Activity {
  item?: Keepsake | 'controller' | 'cards';
  text?: string;
  facing?: number;
  deal?: number;
}

function feeding(s: GameState, c: Crew) {
  return c.archetype === 'gary' && (s.flags.garyFeedingUntil ?? 0) > s.time;
}

function lounging(c: Crew) {
  return c.state === 'leisure' && c.layer === 1 && !c.hiding && !c.moving;
}

function distance(c: Crew, o: Placed) {
  return Math.hypot(c.x - o.x - 0.5, c.y - o.y - 0.5);
}

const furniture = (s: GameState, c: Crew) => c.useObj < 0 ? undefined : s.objects.find((o) => o.id === c.useObj);

// A bystander can join in from a bean bag or bare plywood without taking a
// second furniture slot, starting another session or collecting extra comfort.
function gameAt(s: GameState, c: Crew, o = furniture(s, c)) {
  if ((o && o.type !== 'bean_bag') || feeding(s, c)) return;
  let nearest: { host: Crew; game: Placed } | undefined;
  for (const host of s.crew) {
    if (host.id === c.id || host.useObj < 0 || !lounging(host) || feeding(s, host)) continue;
    const game = furniture(s, host);
    if (!game?.powered || game.haul || (game.type !== 'tv' && game.type !== 'card_table')) continue;
    const range = distance(c, game);
    if (range > (game.type === 'tv' ? 2.6 : 1.5) || range < 0.5 || distance(host, game) > 1.5) continue;
    if (!nearest || range < distance(c, nearest.game)) nearest = { host, game };
  }
  return nearest;
}

export function homeActivity(s: GameState, c: Crew): Activity | undefined {
  if (!lounging(c)) return;
  if (feeding(s, c)) return { text: 'Feeding his Tamagotchi' };
  const o = furniture(s, c);
  if (o?.type === 'tv' && o.powered) return { item: 'controller', text: BUILD.tv.hangout };
  if (o?.type === 'arcade' && o.upgraded && o.powered && !o.haul) {
    const other = s.crew.find((bat) => bat !== c && lounging(bat) && bat.useObj === o.id);
    if (other) return { text: 'Playing against ' + other.name };
  }
  if (o?.type === 'card_table' && !o.haul) {
    const partners = s.crew.filter((guest) => guest.id !== c.id && lounging(guest) && gameAt(s, guest)?.host.id === c.id);
    const text = !partners.length
      ? 'Playing solitaire'
      : partners.length === 1
      ? `Playing cards with ${partners[0].name}`
      : 'Dealing cards';
    return { item: 'cards', text, deal: 0 };
  }
  const session = gameAt(s, c, o);
  if (session) {
    const { host, game } = session;
    const facing = Math.atan2(game.y + 0.5 - c.y, game.x + 0.5 - c.x);
    return game.type === 'tv'
      ? { text: `Watching ${host.name} play`, facing }
      : { item: 'cards', text: `Playing cards with ${host.name}`, facing, deal: 1 };
  }
  if (!o || o.type === 'bean_bag') return { item: pastime(c).item };
}
