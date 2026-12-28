import { expect, test } from 'bun:test';
import { ASSET } from '../../art/assets';
import manifest from '../../src/assets/sprites/manifest.json';
import { LAYOUT, type Fixture } from '../../src/game/layout';
import { fixtureSprite, fixtureVariant, zellersStock } from '../../src/render/departments';
import { readImg, crop } from './image';

const props = manifest.props as Record<string, { file: string }[]>;

function display(f: Fixture, day: number) {
  const id = fixtureSprite(f, zellersStock(day), (key) => !!props[key]);
  if (!id || !props[id]) throw new Error(`Missing ${f.kind} at ${f.x},${f.y}`);
  const seed = fixtureVariant(f, id);
  const slot = f.variant === undefined ? seed % props[id].length : seed;
  const spec = ASSET[id];
  if (spec.category !== 'prop') throw new Error(id);
  expect(props[id].length).toBe(spec.variants ?? 1);
  expect(props[id][slot]).toBeDefined();
  return props[id][slot].file;
}

test('placed merchandise has a matching art review slot throughout the selling season', () => {
  for (const f of LAYOUT.fixtures) {
    if (f.variant === undefined) continue;
    for (const day of [30, 31, 55, 56, 61, 86]) display(f, day);
  }
});

test('appliance stock stays in Sears and special displays break up repeated aisles', () => {
  const stock = (room: string, kind: Fixture['kind']) =>
    new Set(LAYOUT.fixtures.filter((f) => f.kind === kind && f.room === LAYOUT.roomIndex[room]).map((f) => display(f, 61)));
  const zellers = stock('dillmans', 'shelf');
  const sears = stock('searz', 'shelf');
  expect(zellers.size).toBe(2);
  expect(sears.size).toBe(4);
  for (const f of LAYOUT.fixtures.filter((f) => f.room === LAYOUT.roomIndex.searz && f.kind === 'shelf')) {
    expect(zellers.has(display(f, 61))).toBe(f.y >= 10);
  }
  expect(stock('blockbusted', 'shelf').size).toBe(4);
  expect(stock('kbtoyz', 'toybin').size).toBe(4);
  expect(stock('claire', 'display').size).toBe(2);
  expect(stock('spenceleys', 'display').size).toBe(3);
  expect(stock('jubilee', 'oven')).toEqual(new Set(['fixture.oven.jubilee.png']));
});

test('the clearance sign and the base stay put as stock sells through', () => {
  const [full, low] = [55, 56].map((day) => readImg('src/assets/sprites/' + props['fixture.' + zellersStock(day).clearance][0].file));
  expect([full.width, full.height]).toEqual([low.width, low.height]);
  for (const y of [0, full.height - 8]) expect(crop(full, 0, y, full.width, 8)).toEqual(crop(low, 0, y, low.width, 8));
  expect(full.data).not.toEqual(low.data);
});
