// Preview-only Thursday save. Use the real placement, job, tip and inspection rules.
import { newGame } from '../game/create';
import { LAYOUT, idx } from '../game/layout';
import { placeObject, tick } from '../game/sim';
import { resolveModal, rollNightScore } from '../game/events';
import { remember } from '../game/needs';
import type { GameState } from '../game/state';
import { rand, raiseSuspicion } from '../game/ops';
import { getDerived } from '../game/world';
import type { BuildId, JobId } from '../game/defs';
import { addBat, completeObjectives, setLevel, warpToDay } from './actions';

export function kingdomTrial() {
  const s = newGame({ name: 'Jace' }, 'normal', 2004);
  s.modals = [];
  completeObjectives(s);
  setLevel(s, 9);
  warpToDay(s, 62, 16);
  s.cash = s.parts = 100000;
  const build = (id: BuildId, x: number, y: number, colour = 0) => {
    const error = placeObject(s, id, x, y, false, colour);
    if (error) throw Error([id, x, y, error].join(' '));
  };
  for (let x = 10; x <= 39; x++) build('deck', x, 3);
  for (let y = 4; y <= 17; y++) build('deck', 12, y);
  for (let y = 4; y <= 16; y++) build('deck', 33, y);
  for (let x = 34; x <= 39; x++) build('deck', x, 16);
  for (let y = 14; y <= 18; y++) {
    for (const x of [12, 11, 10, 9, 8, 13, 14, 15]) {
      if (!s.deck[idx(x, y)]) build('deck', x, y);
      if (x <= 11 || y === 14) build('carpet', x, y, y === 14 ? 1 : 0);
    }
  }
  const items: [BuildId, number, number][] = [
    ['splice', 10, 14],
    ['splice', 14, 16],
    ['bunk', 8, 14],
    ['bunk', 9, 14],
    ['sleeping_bag', 8, 15],
    ['lamp', 9, 15],
    ['futon', 9, 18],
    ['lava_lamp', 8, 18],
    ['tv', 8, 17],
    ['bean_bag', 10, 17],
    ['xmas', 11, 14],
    ['card_table', 11, 16],
    ['hot_plate', 12, 15],
    ['fridge', 13, 14],
    ['workbench', 13, 17],
    ['crate', 15, 17],
    ['lamp', 14, 18],
    ['pc', 15, 14],
    ['rope', 39, 16],
    ['rope', 33, 10],
    ['rope', 15, 3],
  ];
  for (const item of items) build(...item);
  for (let i = 0; i < 5; i++) addBat(s);
  const nights: JobId[] = ['rest', 'stockroom', 'arcade', 'pallets', 'rest', 'rest'];
  const days: JobId[] = ['tinker', 'rest', 'kiosk', 'rest', 'rest', 'samples'];
  s.business.kiosk = true;
  Object.assign(s, { food: 18, parts: 80, cash: 21800, goods: 5, mood: 71, log: [], pager: [] });
  s.crew.forEach((c, i) => {
    const [x, y] = [[12, 17], [9, 17], [10, 15], [14, 15], [11, 18], [13, 16]][i];
    Object.assign(c, { x: x + 0.5, y: y + 0.5, energy: 98, heat: [3, 61, 12, 33, 0, 8][i], nightJob: nights[i], dayJob: days[i],
      thought: 'Getting ready for tonight' });
  });
  tick(s, 1);
  s.modals = [];
  s.score = null;
  s.pager = [];
  s.log = [];
  for (let i = 0; i < 200 && !s.score; i++) {
    delete s.flags.lastScoreDay;
    rollNightScore(s);
    if ((s as GameState).score?.id !== 'zalez') {
      s.score = null;
      s.pager = [];
      s.log = [];
    }
  }
  if (!s.score) throw Error('No Charm tip for the trial seed');
  s.suspicion = 18;
  raiseSuspicion(s, 6, 'The Source reported missing stock');
  const room = s.rooms[LAYOUT.roomIndex.boundaries];
  room.complaint = 85;
  room.power = 4;
  const bench = getDerived(s).objAt.get(idx(13, 17))!;
  bench.usedUntil = s.time + 25;
  remember(s, 'score', 'A big haul from the dock', 5, 1);
  tick(s, 1);
  s.rng = rand.state;
  return s;
}

// The same Coles work order just before Dale gets there. Run the actual night.
export function daleTrial() {
  const s = kingdomTrial();
  for (let i = 0; i < 942; i++) tick(s, 1);
  if (!s.inspections.some((i) => i.kind === 'complaint' && i.state === 'walking')) throw Error('Coles visit missing');
  return s;
}

// Let the crew work through the night and catch Dale's report on the radio.
export function scannerTrial() {
  const s = kingdomTrial();
  const error = placeObject(s, 'scanner', 11, 15);
  if (error) throw Error(error);
  for (let i = 0; i < 1320 && !(s.radio?.tenants && s.radio.maintenance && s.radio.security); i++) {
    tick(s, 1);
    const modal = s.modals[0];
    if (modal) resolveModal(s, modal.id, modal.choices.find((c) => !c.disabled)!.action);
  }
  return s;
}
