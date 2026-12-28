import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ASSET, type PropSpec } from '../../art/assets';
import { defaultModel, imageBrief, imageModel, nextPick } from './candidate';

test('new picks preserve higher slots and orphaned metadata after discards', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mall-bats-candidates-'));
  try {
    for (const name of ['0.png', '3.png', '4.rear.png', '8.json', '9.notes', 'sheet.png']) writeFileSync(join(dir, name), '');
    expect(nextPick(dir)).toBe(9);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the same brief supports reference-based and reference-free models', () => {
  const table = ASSET['fixture.table'] as PropSpec;
  expect(defaultModel(table)).toBe('pro');
  expect(defaultModel({ ...table, id: 'unbuilt' })).toBe('pixflux');
  expect(imageBrief(table, 'pixflux').input).toBeUndefined();
  expect(imageBrief(table, 'edit').input).toMatchObject({ width: 64, height: 64 });
  expect(imageBrief(table, 'pro').input?.width).toBeGreaterThan(0);
  expect(() => imageBrief({ ...table, canvas: [1, 1] }, 'style')).toThrow(/fit/);
  expect(() => imageModel('unknown')).toThrow(/--model/);
});

test('family style guides new siblings without redirecting local edits', () => {
  const shelf = ASSET['fixture.shelf.bbw'] as PropSpec;
  const sibling = { ...shelf, id: 'fixture.shelf.new' };
  expect(defaultModel(sibling)).toBe('pro');
  expect(imageBrief(sibling, 'pro').reference).toBe('src/assets/sprites/fixture.shelf.ebgamez.png');
  expect(imageBrief(shelf, 'edit').reference).toBe('src/assets/sprites/fixture.shelf.bbw.png');
  const custom = 'src/assets/sprites/fixture.bench.png';
  expect(imageBrief(shelf, 'pro', custom).reference).toBe(custom);
});
