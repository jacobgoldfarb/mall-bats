import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { checkFurniture } from './art/continuity';
import { validateRear } from '../art/rotations';
import { selection } from '../art/selection';
import selections from '../art/selections.json';
import manifest from '../src/assets/sprites/manifest.json';
import { pixelZoom } from '../src/render/iso';
import { bounds, despeckle, hardenAlpha, loadPalette, readImg } from './art/image';

export function checkSprites() {
  assert.equal(pixelZoom(1.25, 1), 1);
  assert.equal(pixelZoom(1.25, 2), 1.5);
  assert.equal(pixelZoom(1.7, 2, -1), 1.5);
  assert.equal(pixelZoom(1.7, 2, 1), 2);
  assert.equal(pixelZoom(1, 1, -1), 1);
  assert.equal(pixelZoom(2.5, 2, 1), 2.5);
  for (const density of [1, 1.25, 1.5, 1.73, 2]) {
    const zoom = pixelZoom(1.25, density);
    const closer = pixelZoom(zoom, density, 1);
    assert.equal(pixelZoom(closer, density, -1), zoom);
    assert(Math.abs((closer - zoom) * density - 1) < 1e-8);
  }

  assert.throws(() => validateRear('build.pc', false), /build\.pc needs a rear/);
  checkFurniture('src/assets/sprites', manifest.props);
  const palette = new Set(loadPalette().map(([r, g, b]) => r * 65536 + g * 256 + b));
  for (const folder of ['sprites', 'icons']) {
    const dir = 'src/assets/' + folder;
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.png')) continue;
      const { data } = readImg(dir + '/' + file);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        if (data[i + 3] !== 255) assert.fail(file + ' has translucent pixels');
        if (!palette.has(data[i] * 65536 + data[i + 1] * 256 + data[i + 2])) assert.fail(file + ' has a colour outside art/palette.hex');
      }
    }
  }
  for (const [id, variants] of Object.entries(manifest.props)) {
    for (const [i, entry] of variants.entries()) {
      if (!('rear' in entry) || typeof entry.rear !== 'string') continue;
      const pick = selection(selections[id as keyof typeof selections])?.picks[i];
      assert.notEqual(pick, undefined, id + ' needs a selected candidate');
      const source = readImg(`art/raw/${id}/${pick}.rear.png`);
      const original = bounds(despeckle(hardenAlpha(source), 8))!;
      const rear = readImg('src/assets/sprites/' + entry.rear);
      const front = readImg('src/assets/sprites/' + entry.file);
      const pose = bounds(rear)!;
      assert.deepEqual([front.width, front.height], [entry.w, entry.h], entry.file);
      assert.deepEqual([rear.width, rear.height], [entry.w, entry.h], entry.rear);
      assert.deepEqual([pose.w, pose.h], [original.w, original.h], entry.rear + ' should keep its native size');
    }
  }
}
