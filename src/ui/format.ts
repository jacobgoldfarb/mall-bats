import { MOVE_ENERGY } from '../game/rules/construction';
import { coverState } from '../game/crew';
import { nextCatch, probationUntil, SPOTTED_HEAT } from '../game/security';
import type { Crew, GameState } from '../game/state';
import { formatDeadline } from '../game/time';

export const money = (n: number) => `$${Math.floor(n).toLocaleString()}`;

export function movePrice(cost: number) {
  return cost ? `${money(cost)} + ${MOVE_ENERGY} energy` : 'Free';
}

export const energyReading = (c: Crew) => `Energy ${Math.round(c.energy)}/100`;
export const heatReading = (c: Crew) => `${Math.floor(c.heat)}/100${coverState(c) === 'wanted' ? ' · Arrest at 100' : ''}`;

const catchWarnings = {
  escort: null,
  probation: { label: 'Probation if caught', tone: 'noticed' },
  arrest: { label: 'Arrest if caught', tone: 'wanted' },
};

export function catchWarning(s: GameState, c: Crew) {
  if (c.state === 'away') return null;
  const heat = c.heat + (c.state === 'fleeing' ? 0 : SPOTTED_HEAT);
  return catchWarnings[nextCatch(s, c, heat)];
}

export function nightWarning(s: GameState, c: Crew) {
  return catchWarning(s, c)?.label ?? '';
}

function countdown(minutes: number) {
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes}m`;
  if (hours >= 24) return `${Math.floor(hours / 24)}d${hours % 24 ? ` ${hours % 24}h` : ''}`;
  return `${hours}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`;
}

export function awayStatus(s: GameState, c: Crew) {
  const reason = c.awayReason ?? 'arrest';
  const label = {
    escort: 'Escorted out',
    probation: 'Probation',
    bail: 'Bail posted',
    county: 'In county',
    arrest: Number.isFinite(c.awayUntil) ? 'Arrested' : 'In custody',
  }[reason];
  const back = Number.isFinite(c.awayUntil) ? `Back ${formatDeadline(c.awayUntil)}` : '';
  const remaining = back ? countdown(Math.max(1, Math.ceil(c.awayUntil - s.time))) : '';
  const icon = reason === 'escort' || reason === 'probation' ? reason : 'arrest';
  const until = reason === 'probation' ? probationUntil(s, c) : undefined;
  const title = back ? `${label} · ${back}` : label;
  return { label, icon, back, remaining,
    title: until === undefined ? title : `${title}\nProbation ends ${formatDeadline(until)}` } as const;
}

export function detectionReading(s: GameState, c: Crew) {
  if (c.state === 'fleeing') return 'Spotted';
  if (c.spottedBy === -2) return 'In view of a camera';
  const watcher = s.npcs.find((n) => n.id === c.spottedBy);
  if (watcher?.kind === 'janitor') return 'The janitor is watching';
  if (watcher?.kind === 'guard') return `${watcher.name} is watching`;
  return 'Detection';
}
