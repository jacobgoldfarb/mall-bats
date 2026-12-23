// Both cuts use the same purchases, pointer targets and sound cues.
import type { BuildId } from '../../src/game/defs';

export type Furnishing = [BuildId, number, number, boolean?];
export const starterGear: Furnishing[] = [
  ['splice', 19, 5],
  ['sleeping_bag', 20, 5, true],
  ['lamp', 21, 5],
  ['crate', 20, 6],
];

type Purchase = {
  beat: number;
  id: BuildId;
  x: number;
  y: number;
  flip?: boolean;
  drag?: { x: number; y: number; start: number };
};

export const purchases: Purchase[] = [
  // Widen the sleeping platform, then give Kayla the same bed and footlocker.
  { beat: 1.5, id: 'deck', x: 22, y: 5, drag: { x: 22, y: 7, start: 0.42 } },
  { beat: 2.5, id: 'sleeping_bag', x: 22, y: 5, flip: true },
  { beat: 3.25, id: 'crate', x: 22, y: 6 },
  // Keep x=19 clear from the hatch. Carpet a three-by-three TV room opposite the beds.
  { beat: 5.5, id: 'carpet', x: 16, y: 7, drag: { x: 18, y: 5, start: 4.42 } },
  { beat: 6.5, id: 'cooler', x: 16, y: 7 },
  { beat: 7.25, id: 'tv', x: 16, y: 6 },
  { beat: 8.25, id: 'lava_lamp', x: 16, y: 5 },
  { beat: 9, id: 'bean_bag', x: 18, y: 5, flip: true },
  { beat: 10, id: 'futon', x: 18, y: 6 },
];
