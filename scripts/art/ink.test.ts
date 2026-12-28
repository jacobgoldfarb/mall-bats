import { expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import selections from '../../art/selections.json';
import { selection } from '../../art/selection';
import manifest from '../../src/assets/sprites/manifest.json';
import { blank, blit, crop, loadPalette, readImg, trim, flipX, type Img } from './image';
import { selectiveInk } from './ink';

// A stroke follows the silhouette through diagonals as well as horizontal runs.
// A dark wheel or coat alone has no bright inner edge and is allowed.
function longestStroke({ width, height, data }: Img) {
  const ink = new Set<number>();
  function luma(x: number, y: number) {
    if (x < 0 || x >= width || y < 0 || y >= height) return -1;
    const i = (y * width + x) * 4;
    return data[i + 3] ? (3 * data[i] + 6 * data[i + 1] + data[i + 2]) / 10 : -1;
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = luma(x, y);
      if (v < 0 || v > 55) continue;
      const neighbours = [luma(x + 1, y), luma(x - 1, y), luma(x, y + 1), luma(x, y - 1)];
      if (neighbours.includes(-1) && Math.max(...neighbours) >= v + 55) ink.add(y * width + x);
    }
  let longest = 0;
  for (const start of ink) {
    let length = 0;
    const stack = [start];
    while (stack.length) {
      const p = stack.pop()!;
      if (!ink.delete(p)) continue;
      length++;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = p % width + dx;
          if (x >= 0 && x < width) stack.push(p + dy * width + dx);
        }
    }
    longest = Math.max(length, longest);
  }
  return longest;
}

test('ink takes the local shade without sampling the next animation cel', () => {
  const palette = loadPalette();
  const cel = blank(8, 8);
  for (let i = 0; i < 64; i++) cel.data.set([...(i % 8 === 7 ? palette[0] : palette[21]), 255], 4 * i);
  const pair = blank(16, 8);
  blit(pair, cel, 0, 0);
  blit(pair, cel, 8, 0);
  expect(longestStroke(cel)).toBe(8);
  const alone = selectiveInk(cel, palette, 8);
  expect(longestStroke(alone)).toBe(0);
  expect(crop(selectiveInk(pair, palette, 8), 0, 0, 8, 8)).toEqual(alone);
});

test('check the silhouette of every shipped prop, icon and animation cel for continuous dark ink', () => {
  const frames = new Map(Object.values(manifest.characters).map(({ file, frame }) => [file, frame]));
  const failures: string[] = [];
  for (const folder of ['sprites', 'icons']) {
    const dir = 'src/assets/' + folder;
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.png') || file.startsWith('floor.')) continue;
      const sheet = readImg(dir + '/' + file);
      const frame = frames.get(file);
      const w = frame ?? sheet.width, h = frame ?? sheet.height;
      for (let y = 0; y < sheet.height; y += h)
        for (let x = 0; x < sheet.width; x += w) {
          const length = longestStroke(frame ? crop(sheet, x, y, w, h) : sheet);
          if (length >= 4) failures.push(`${file} at (${x},${y}) has ${length} connected dark edge pixels`);
        }
    }
  }
  expect(failures).toEqual([]);
});

function selectedSource(id: 'fixture.ladder' | 'build.hatch') {
  const { picks, flip } = selection(selections[id])!;
  const img = trim(readImg(`art/raw/${id}/${picks[0]}.png`));
  return flip ? flipX(img) : img;
}

test('the hatch shows the same hooks and steel rungs as the mall ladder', () => {
  // Compare source pixels before the hatch rim contributes reflected colour.
  const ladder = selectedSource('fixture.ladder');
  const hatch = selectedSource('build.hatch');
  expect(ladder.width).toBe(25);
  for (let y = 0; y < 22; y++)
    for (let x = 0; x < ladder.width; x++) {
      const src = (y * ladder.width + x) * 4;
      if (!ladder.data[src + 3]) continue;
      const dest = (y * hatch.width + x + 9) * 4;
      expect(hatch.data.subarray(dest, dest + 4)).toEqual(ladder.data.subarray(src, src + 4));
    }
});
