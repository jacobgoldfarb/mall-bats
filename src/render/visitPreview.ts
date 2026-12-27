import { BUILD } from '../game/defs';
import { INSPECTORS, isInspecting, type InspectionForecast } from '../game/inspect';
import { idx } from '../game/layout';
import type { GameState, Inspection, InspectionKind } from '../game/state';

export const visitColor: Record<InspectionKind, string> = {
  complaint: '#ffcd59',
  power: '#64d9ff',
  pest: '#a9ea78',
  fire: '#ff9667',
  sweep: '#ff6079',
};

export function visitQueue(s: GameState, selected?: number) {
  const visits = s.inspections.filter((i) => i.state !== 'done').sort((a, b) => a.at - b.at);
  const live = visits.find(isInspecting);
  const visit = live ?? visits.find((i) => i.id === selected) ?? visits[0];
  return { visits, visit };
}

export const visitor = (ins: Inspection) => ins.kind === 'complaint' ? 'Dale' : INSPECTORS[ins.kind].label;

export function diversionName(f: InspectionForecast) {
  if (f.sign) return 'Asbestos sign';
  if (f.decoy) return BUILD[f.decoy.type].name;
  return null;
}

export function tileWarning(ins: Inspection, f: InspectionForecast, tile: number) {
  if (!f.visible.has(tile)) return null;
  const who = visitor(ins);
  const diversion = diversionName(f);
  if (diversion) return who + ' · ' + diversion;
  const here = (o: { x: number; y: number }) => idx(o.x, o.y) === tile;
  if (f.confiscated.some(here)) {
    if (ins.kind === 'power') return who + ' · Splice at risk';
    return who + (f.deckTiles.includes(tile) ? ' · Gear and deck at risk' : ' · Gear at risk');
  }
  if (f.deckTiles.includes(tile)) return who + ' · Deck at risk';
  if (f.stashed.some(here)) return who + (ins.state === 'climbing' ? ' · Gear stashed' : ' · Crew can stash it');
  if (ins.kind !== 'power' && f.exposed.some(here)) return who + ' · In plain sight';
  if (here(ins) || (ins.partner && here(ins.partner))) return who + ' · Ladder';
  if (f.trails.some((path) => path.includes(tile))) {
    if (ins.kind === 'pest') return who + ' · Strong smell';
    return who + (ins.kind === 'fire' ? ' · Full circuit' : ' · Live wire');
  }
  return who + ' · Search area';
}
