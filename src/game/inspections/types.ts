import { BUILD } from '../defs';
import type { Inspection, InspectionKind, Placed } from '../state';

interface Inspector {
  npc: string;
  who: string;
  label: string;
  message: (store: string, when: string, pending: number) => string;
  radius: number;
  search: 'beam' | 'wiring' | 'scent' | 'hazards' | 'sweep';
  evidence: (o: Placed, storesFood: boolean) => boolean;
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
    message: (store, when) => `Dale’s bringing his ladder to ${store}. ${when}.`,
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
    message: (store, when) => `they’ve booked an electrician for ${store}. ${when}.`,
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
    message: (store, when, pending) => {
      if (pending === 0) return `heads up. pest control’s checking above ${store}. ${when}.`;
      if (pending === 1) return `pest control’s checking above ${store} too. ${when}.`;
      return `pest control’s coming back ${when}. this time they’re above ${store}.`;
    },
    radius: 3,
    search: 'scent',
    evidence: (o, storesFood) => BUILD[o.type].category === 'food' || (o.type === 'crate' && storesFood),
    decoy: 'nearest',
    respectsSign: true,
    garyCanCancel: true,
    outcome: 'report',
  },
  fire: {
    npc: 'Fire Marshal',
    who: 'The Fire Marshal',
    label: 'Fire marshal',
    message: (store, when, pending) =>
      pending
        ? `fire marshal’s checking above ${store} too. ${when}.`
        : `just heard the fire marshal’s checking above ${store}. ${when}.`,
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
    message: (store, when) => `cops are searching the ceiling above ${store}. ${when}.`,
    radius: 5,
    search: 'sweep',
    evidence: () => true,
    decoy: false,
    respectsSign: false,
    garyCanCancel: false,
    outcome: 'seize',
  },
};

export const isInspecting = (ins: Inspection) => ins.state === 'walking' || ins.state === 'climbing';

export function signCovers(ins: Inspection, x: number, y: number, radius: number) {
  return INSPECTORS[ins.kind].respectsSign && Math.max(Math.abs(x - ins.x), Math.abs(y - ins.y)) <= radius;
}

export const canDecoy = (kind: InspectionKind) => !!INSPECTORS[kind].decoy;
