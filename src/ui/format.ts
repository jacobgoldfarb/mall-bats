import { coverState } from '../game/crew';
import type { Crew } from '../game/state';

export const money = (n: number) => `$${Math.floor(n).toLocaleString()}`;

export const heatReading = (c: Crew) => `${Math.floor(c.heat)}/100${coverState(c) === 'wanted' ? ' · Arrest at 100' : ''}`;
