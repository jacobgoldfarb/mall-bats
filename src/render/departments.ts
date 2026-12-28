import { LAYOUT, type Fixture } from '../game/layout';
import { md } from '../game/time';

// The front bins sell through on sale days. The rear display changes stock
// without changing its footprint or interrupting anyone's route.
export function zellersStock(day: number) {
  const [month, date] = md(day);
  const sold = (month === 11 || month === 12) && date >= 26;
  const christmas = (month === 11 && date >= 15) || (month === 12 && !sold);
  const seasonal = month === 10 ? 'pumpkins' : christmas ? 'tree' : month === 12 ? 'pickedover' : 'toybin';
  const giftspot = christmas ? 'presents' : sold ? 'shelf' : 'clearance';
  return { seasonal, giftspot, clearance: sold ? 'pickedover' : 'clearance' };
}

export type Stock = ReturnType<typeof zellersStock>;

const KIOSK_SPRITES: Record<string, string> = {
  'CELL-U-LAR': 'fixture.kiosk.cellular',
  'SHADES HUT': 'fixture.kiosk.shades',
  'PHONE CHARMZ': 'fixture.kiosk.charmz',
};

export function fixtureSprite(f: Fixture, stock: Stock, hasProp: (id: string) => boolean): string | null {
  if (f.kind === 'seasonal' || f.kind === 'clearance' || f.kind === 'giftspot') return 'fixture.' + stock[f.kind];
  const room = f.room >= 0 ? LAYOUT.rooms[f.room] : null;
  const options = f.kind === 'kiosk'
    ? [KIOSK_SPRITES[f.label ?? ''], 'fixture.kiosk.charmz']
    : f.kind === 'counter'
    ? [room?.kind === 'food' && `fixture.counter.${room.id}`, f.w > 1 ? 'fixture.counter.wide' : 'fixture.counter']
    : [room && `fixture.${f.kind}.${room.id}`, `fixture.${f.kind}`];
  return options.find((id): id is string => !!id && hasProp(id)) ?? null;
}

export function fixtureVariant(f: Fixture, sprite: string) {
  // The PA calls out the beige coupe by the crossing. Reserve the last slot for it.
  if (sprite === 'fixture.car') return f.x === 19 ? 4 : f.seed % 4;
  if (sprite === 'fixture.bench') return f.x === 33 ? 1 : 0;
  if (sprite === 'fixture.shelf.ebgamez') {
    const room = LAYOUT.rooms[f.room];
    if (f.x === room.x0 && f.y === room.y1 - 1) return 2;
    return (f.x + f.y) % 3 === 0 ? 1 : 0;
  }
  return f.variant ?? f.seed;
}
