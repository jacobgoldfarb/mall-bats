import { remember, securityStress } from '../needs';
import { BUILD, type BuildId } from '../defs';
import { LAYOUT, idx } from '../layout';
import { log, moment, pa, raiseSuspicion, suspicionGain, sfx, transmit, unlock } from '../ops';
import type { GameState, Inspection, Placed } from '../state';
import { roomLabel } from '../storefronts';
import { markDirty, removeObjects, setDeckTile, revalidateRoutes, trimStorage } from '../world';
import { INSPECTORS } from './types';
import { distance } from './search';
import { forecastInspection, HAUL_ENERGY } from './evidence';

export const DECOY_PRICES = [25, 40, 60, 90];

export const decoyPrice = (s: GameState, room: number) => {
  if (room >= 0 && LAYOUT.rooms[room].id === 'petpalace') return DECOY_PRICES[0];
  return DECOY_PRICES[Math.min(DECOY_PRICES.length - 1, room >= 0 ? s.rooms[room].decoys : 0)];
};

export const signUsesLeft = (o: Placed) => (BUILD[o.type].deterUses ?? Infinity) - (o.deterred ?? 0);

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

// One report for the whole room. Multiple copies of the same object don't stack.
// Workshop clutter is ambiguous. A bedroom or kitchen is much harder to explain.
function weight(type: BuildId) {
  const def = BUILD[type];
  if (def.beds || type === 'hot_tub' || type === 'fridge' || type === 'hot_plate') return 6;
  if (def.category === 'living' || def.category === 'food' || type === 'pc') return 4;
  return 2;
}

const remarks: Partial<Record<BuildId, string>> = {
  crate: 'There’s food in this crate.',
  pc: 'Somebody left a computer up here.',
  workbench: 'There’s a workbench up here. Whose tools are these?',
  splice: 'That wire isn’t on the drawings.',
  sleeping_bag: 'Somebody’s been sleeping up here.',
  bunk: 'Somebody made both beds.',
  hammock: 'There’s a hammock tied to the joists.',
  futon: 'They’ve got a pullout couch.',
  fridge: 'There’s milk in the fridge.',
  hot_plate: 'Somebody’s been cooking up here.',
  hot_tub: 'How did they get a hot tub up here?',
  tv: 'Who paused the game?',
  rope: 'This rope goes right down to the floor.',
  arcade: 'That’s the machine we lost in August.',
  heater: 'That heater’s a fire hazard.',
};

export function finding(types: BuildId[], sawBat: boolean) {
  if (sawBat) return { points: 10, evidence: 'Spotted a Bat', quote: 'I saw somebody up there. They saw me too.' };
  const sorted = [...new Set(types)].sort((a, b) => weight(b) - weight(a));
  const first = sorted[0];
  if (!first) return { points: 0, evidence: 'Nothing found', quote: 'Dust and a couple of loose tiles.' };
  if (sorted.length > 1 && weight(sorted[1]) >= 4) {
    return { points: 8, evidence: BUILD[first].name + ' and ' + BUILD[sorted[1]].name,
      quote: `${BUILD[first].name}. ${BUILD[sorted[1]].name}. Someone lives up here.` };
  }
  if (first === 'pc' && sorted.includes('workbench')) {
    return { points: 4, evidence: 'Workbench and PC', quote: 'Workbench, computer… Who’s running a shop up here?' };
  }
  return { points: weight(first), evidence: BUILD[first].name,
    quote: remarks[first] ?? `${BUILD[first].name}, up in the ceiling. That’s new.` };
}

export function revealInspection(s: GameState, ins: Inspection) {
  const forecast = forecastInspection(s, ins);
  ins.state = 'done';
  if (ins.lightsOut) markDirty(s);
  s.stats.inspections++;
  const rs = s.rooms[ins.room];
  const roomName = roomLabel(s, ins.room);
  const focus = { x: ins.x, y: ins.y, layer: 1 as const };
  const who = INSPECTORS[ins.kind].who;

  const title = (ins.kind === 'complaint' ? 'Dale' : INSPECTORS[ins.kind].label) + ' · ' + roomName;
  const { confiscated, stashed, deckTiles, value, splits } = forecast;
  const subject = { inspectionRoom: ins.room };
  const reporting = INSPECTORS[ins.kind].outcome === 'report';
  if (forecast.verdict !== 'search') {
    const detail = forecast.verdict === 'sign' ? 'They saw the sign and left.' : 'They blamed the raccoon.';
    moment(s, 'clear', title, detail, subject);
  }

  if (forecast.verdict === 'sign') {
    rs.complaint = Math.max(0, rs.complaint - 30);
    s.stats.inspectionsFoundNothing++;
    const sign = forecast.sign!;
    const second = (sign.deterred ?? 0) > 0;
    sign.deterred = (sign.deterred ?? 0) + 1;
    const spent = signUsesLeft(sign) <= 0;
    if (spent) {
      removeObjects(s, new Set([sign]));
    }
    const aside = spent
      ? ' On the way out, they peeled the sign off and took it.'
      : second
      ? ' They did squint at it longer this time.'
      : '';
    log(s, `${who} shined a flashlight on the ASBESTOS sign above ${roomName}, said "nope," and wrote it up as checked.${aside}`, 'good',
      focus);
    sfx(s, 'good');
    return;
  }

  for (const c of s.crew) {
    if (forecast.haulers.includes(c.id)) c.energy = Math.max(0, c.energy - HAUL_ENERGY);
  }

  if (forecast.verdict === 'raccoon') {
    const pair = s.objects.some((o) =>
      o.type === 'raccoon' && o !== forecast.decoy
      && forecast.visible.has(idx(o.x, o.y)) && distance(o, forecast.decoy!) <= Math.SQRT2
    );
    const petPalace = (rs.tenant || LAYOUT.rooms[ins.room].id) === 'petpalace';
    const again = rs.decoys > 0 && !petPalace;
    const nextPrice = petPalace ? DECOY_PRICES[0] : DECOY_PRICES[Math.min(DECOY_PRICES.length - 1, rs.decoys + 1)];
    if (!petPalace) rs.decoys++;
    rs.complaint = 0;
    s.stats.raccoons++;
    transmit(s, 'maintenance', `Found a raccoon above ${roomName}. Tell the staff they can stop calling.`);
    if (forecast.decoy) removeObjects(s, new Set([forecast.decoy]));
    unlock(s, 'RACCOONS');
    sfx(s, 'squeak');
    pa(s, pair
      ? `Pest Control reports a breeding pair of raccoons above ${roomName}. Please do not feed them.`
      : `Maintenance update: the noises in ${roomName} were a RACCOON. Pest control has been notified. Carry on, shoppers.`);
    log(
      s,
      again
        ? `"Another raccoon? Same one?" The decoy above ${roomName} worked. The next one here costs $${nextPrice}.`
        : `"IT WAS RACCOONS." Pest control hauled the decoy out of the ceiling above ${roomName}. Worth every penny.`,
      'good',
      focus,
    );
    return;
  }

  if (reporting) {
    // Direct resolution and legacy saves may have no recorded sweep.
    const types = ins.findings ?? forecast.exposed.map((o) => o.type);
    const result = finding(types, !!ins.seen?.length);
    const positive = result.points > 0;
    transmit(s, 'maintenance', `${who} at ${roomName}. ${result.quote}`);
    // Older saves applied a sighting immediately. Never collect that penalty twice.
    const gain = ins.sightingGain
      ?? raiseSuspicion(s, positive ? result.points : -2, who + ' above ' + roomName + ' · ' + result.evidence);
    if (positive) {
      if (result.points >= 6) securityStress(s, who + ' found evidence', result.points === 10 ? 6 : 4);
      rs.complaint = 0;
      sfx(s, 'bad');
    } else {
      rs.complaint = Math.max(0, rs.complaint - 20);
      s.stats.inspectionsFoundNothing++;
      unlock(s, 'NOTHING');
      sfx(s, 'good');
    }
    const detail = '“' + result.quote + '” · ' + suspicionGain(gain) + ' Suspicion';
    moment(s, positive ? ins.kind : 'clear', title, result.evidence + ' · ' + suspicionGain(gain) + ' Suspicion', subject);
    log(s, who + ' above ' + roomName + ' · ' + detail, positive ? 'warn' : 'good', focus);
    return;
  }

  const decks = deckTiles.length;
  const lost = new Set(confiscated);
  for (const i of deckTiles) setDeckTile(s, i, 0);
  for (const c of s.crew) {
    if (confiscated.some((o) => o.id === c.bedId)) c.bedId = -1;
    if (confiscated.some((o) => o.id === c.useObj)) c.useObj = -1;
  }
  if (stashed.length)
    log(s, `The Bats scrambled and carried ${count(stashed.length, 'item')} out of the zone before the ladder went up.`, 'info', focus);
  if (confiscated.length || decks) {
    removeObjects(s, lost);
    trimStorage(s);
    const raid = INSPECTORS[ins.kind].outcome === 'seize';
    if (raid) {
      securityStress(s, 'Police raided the ceiling', 8);
      revalidateRoutes(s);
    }
    if (confiscated.some((o) => s.crew.some((c) => Object.values(c.favouriteSeats ?? {}).includes(o.id)))) {
      remember(s, 'loss', 'Lost a favourite seat', -5, 1);
    }
    const gain = raiseSuspicion(s, raid ? Math.min(13, 4 + confiscated.length * 1.1 + decks * 0.08) : 4, `Evidence above ${roomName}`);
    rs.complaint = 0;
    sfx(s, 'bad');
    moment(s, ins.kind, title,
      (raid ? count(decks, 'deck') + ' and ' + count(confiscated.length, 'item') : BUILD[confiscated[0].type].name)
        + ' lost · $' + value + ' · ' + suspicionGain(gain) + ' Suspicion', subject);
    if (raid) {
      pa(s, `Attention staff. Evidence of trespassers found above ${roomName}.`);
      log(s, `Police tore out ${count(decks, 'deck')} and took ${count(confiscated.length, 'item')} worth $${value} in all.`, 'bad', focus);
    } else {
      const splice = confiscated[0];
      const store = roomLabel(s, LAYOUT.roomAt[idx(splice.x, splice.y)]);
      log(s, `The electrician disconnected a power splice above ${store} ($${value}).`, 'bad', { x: splice.x, y: splice.y, layer: 1 });
    }
    if (splits) log(s, 'The missing deck tiles cut home in two. Lay a new path back to the hatch.', 'warn', focus);
  } else {
    moment(s, 'clear', title, 'Nothing found.', subject);
    s.stats.inspectionsFoundNothing++;
    if (INSPECTORS[ins.kind].outcome === 'seize') {
      log(s, `The police swept the ceiling above ${roomName} and came up empty. They left boot marks on the drywall.`, 'info', focus);
    } else {
      rs.complaint = Math.max(0, rs.complaint - 20);
      raiseSuspicion(s, -2, 'nothing found');
      unlock(s, 'NOTHING');
      log(s, `${who} poked a head into the ceiling above ${roomName}. "Nothing up here but dust. Must be the pipes."`, 'good', focus);
      sfx(s, 'good');
    }
  }
}
