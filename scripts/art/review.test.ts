import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ASSET } from '../../art/assets';
import { savePick } from './review';

test('review replaces ordered variants without changing another pick or accepting a stale save', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mall-bats-'));
  try {
    const file = join(dir, 'selections.json');
    const spec = ASSET['fixture.cctv'];
    const before = { pick: [0, 1, 2, 3, 4], flip: true };
    const after = { pick: [4, 3, 2, 1, 0], flip: true };
    const others = { 'fixture.table': 2, 'job.fountain': 3 };
    writeFileSync(file, JSON.stringify({ ...others, [spec.id]: before }));
    expect(savePick(file, spec, before, after.pick, true)).toBeUndefined();
    expect(savePick(file, spec, before, before.pick, false)).toMatch(/changed on disk/);
    for (const invalid of [[], [0, 1], [0, 1, 2, 3, 3], [0, 1, 2, 3, 400]]) {
      expect(savePick(file, spec, after, invalid, true)).toBeTruthy();
    }
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ ...others, [spec.id]: after });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
