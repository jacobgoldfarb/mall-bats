import { foodStorage } from '../world';
import { BUILD } from '../defs';
import type { GameState, InspectionKind, Placed } from '../state';

interface Inspector {
  npc: string;
  who: string;
  label: string;
  radius: number;
  search: 'beam' | 'wiring' | 'scent' | 'hazards' | 'sweep';
  evidence: (o: Placed, s: GameState) => boolean;
  decoy: 'beyondLadder' | 'nearest' | false;
  respectsSign: boolean;
  garyCanCancel: boolean;
  outcome: 'report' | 'disconnect' | 'seize';
}

export const INSPECTORS: Record<InspectionKind, Inspector> = {
  complaint: {
    npc: 'Dale (Maintenance)',
    who: 'Dale',
    label: 'Maintenance',
    radius: 3,
    search: 'beam',
    evidence: ({ type }) => type !== 'crate' && type !== 'foam' && type !== 'asbestos' && type !== 'raccoon',
    decoy: 'beyondLadder',
    respectsSign: true,
    garyCanCancel: true,
    outcome: 'report',
  },
  power: {
    npc: 'Electrician',
    who: 'The electrician',
    label: 'Electrician',
    radius: 2,
    search: 'wiring',
    evidence: ({ type }) => type === 'splice',
    decoy: false,
    respectsSign: true,
    garyCanCancel: true,
    outcome: 'disconnect',
  },
  pest: {
    npc: 'Pest Control',
    who: 'Pest control',
    label: 'Pest control',
    radius: 3,
    search: 'scent',
    evidence: (o, s) => BUILD[o.type].category === 'food' || (o.type === 'crate' && foodStorage(s) === o),
    decoy: 'nearest',
    respectsSign: true,
    garyCanCancel: true,
    outcome: 'report',
  },
  fire: {
    npc: 'Fire Marshal',
    who: 'The Fire Marshal',
    label: 'Fire marshal',
    radius: 4,
    search: 'hazards',
    evidence: ({ type }) => type === 'splice' || type === 'heater' || type === 'hot_plate' || type === 'hot_tub',
    decoy: false,
    respectsSign: false,
    garyCanCancel: false,
    outcome: 'report',
  },
  sweep: {
    npc: 'Police',
    who: 'The police',
    label: 'Police sweep',
    radius: 5,
    search: 'sweep',
    evidence: () => true,
    decoy: false,
    respectsSign: false,
    garyCanCancel: false,
    outcome: 'seize',
  },
};

export const canDecoy = (kind: InspectionKind) => !!INSPECTORS[kind].decoy;
