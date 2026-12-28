import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ASSETS } from '../art/assets';
import { selection, type Selections } from '../art/selection';
import selections from '../art/selections.json';
import type { CharacterEntry } from './art/build';
import { uniformPixels, uniformVariants } from '../src/render/uniformPalette';
import { bounds, crop, despeckle, hardenAlpha, readImg, loadPalette, trim, type Img } from './art/image';
import { DIRECTIONS } from './art/pixellab';

// Track the dominant colors on each prop against the idle pose. A far
// hand can be obscured, so compare only within one direction.
const accessories: Record<string, { item: string; colors: number[] }> = {
  'char.crew.skater': { item: 'skateboard', colors: [0xff9f1c, 0xcf781a] },
  'char.crew.kiosk': { item: 'sample bottle', colors: [0x7a4be0, 0xb28dff] },
  'char.shopper.kid': { item: 'balloon', colors: [0xc4302e] },
};

// These walks need colour and ground corrections only. Comparing the outline
// of each complete cel catches a pasted idle head even when the feet still land.
function checkWalkSilhouette(id: string, facing: string, step: number, pose: Img) {
  const pick = selection((selections as Selections)[id])?.picks[0] ?? 0;
  const source = readImg(`art/raw/${id}/${pick}/walking-6-frames/${facing}/${step}.png`);
  const original = trim(despeckle(hardenAlpha(source), 8));
  const actual = trim(pose);
  const label = `${id} ${facing} step ${step + 1} must preserve the walking silhouette`;
  assert.equal(actual.width, original.width, label);
  assert.equal(actual.height, original.height, label);
  for (let i = 3; i < actual.data.length; i += 4) assert.equal(actual.data[i], original.data[i], label);
}

function countColors(img: Img, colors: number[]) {
  let count = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    if (!img.data[i + 3]) continue;
    const rgb = (img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2];
    if (colors.includes(rgb)) count++;
  }
  return count;
}

function checkUniforms(id: string, sheet: Img, frame: number, palette: Set<number>) {
  const seen = new Set<string>();
  for (const variant of uniformVariants(id)) {
    const pixels = new Uint8ClampedArray(sheet.data);
    uniformPixels(pixels, sheet.width, frame, variant);
    let changed = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      assert.equal(pixels[i + 3], sheet.data[i + 3], variant.id);
      if (pixels[i] === sheet.data[i] && pixels[i + 1] === sheet.data[i + 1] && pixels[i + 2] === sheet.data[i + 2]) continue;
      const rgb = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
      assert(palette.has(rgb), `${variant.id} off-palette uniform`);
      changed++;
    }
    assert(changed > 0, `${variant.id} uniform no longer matches its source`);
    const idle = crop({ ...sheet, data: new Uint8Array(pixels.buffer) }, 0, 0, frame, frame);
    const key = Buffer.from(idle.data).toString('base64');
    assert(!seen.has(key), `${variant.id} duplicates another uniform`);
    seen.add(key);
  }
}

export function checkCharacterArt(dir = 'src/assets/sprites') {
  const { characters }: { characters: Record<string, CharacterEntry> } = JSON.parse(readFileSync(`${dir}/manifest.json`, 'utf8'));
  const palette = new Set(loadPalette().map(([r, g, b]) => (r << 16) | (g << 8) | b));
  for (const spec of ASSETS) {
    if (spec.category !== 'character') continue;
    const { id } = spec;
    assert(characters[id], `${id} missing from manifest`);
    const { file, frame, walk, sneak, footY } = characters[id];
    const sheet = readImg(`${dir}/${file}`);
    checkUniforms(id, sheet, frame, palette);
    assert.equal(sheet.height, frame * DIRECTIONS.length, file);
    // Hand-pixelled Bandit has additional poses and a separate shadow anchor.
    if (spec.sheet) continue;
    assert.equal(walk, spec.walk ? 6 : 0, `${id} missing a complete cycle`);
    assert.equal(sheet.width, frame * (1 + walk + sneak), file);
    const accessory = accessories[id];
    for (const [row, facing] of DIRECTIONS.entries()) {
      const name = `${id} facing ${facing}`;
      const poses: Img[] = Array.from({ length: walk + 1 }, (_, i) => crop(sheet, i * frame, row * frame, frame, frame));
      const [idle, ...steps] = poses.map((pose, i) => {
        const box = bounds(pose);
        assert(box, `${name} empty pose ${i}`);
        return { height: box.h, bottom: box.y + box.h };
      });
      assert.equal(idle.bottom, footY, `${name} idle anchor`);
      if (!walk) continue;
      assert.equal(Math.max(...steps.map((s) => s.bottom)), footY, `${name} stride never lands on its anchor`);
      const meanHeight = steps.reduce((sum, s) => sum + s.height, 0) / walk;
      assert(Math.abs(idle.height - meanHeight) <= 5, `${name} changes size in motion`);
      const strides = new Set<string>();
      const reference = accessory && countColors(poses[0], accessory.colors);
      for (const [i, pose] of poses.slice(1).entries()) {
        if (id === 'char.crew.theater' || id === 'char.crew.mallrat') checkWalkSilhouette(id, facing, i, pose);
        const feet = crop(pose, 0, footY - 12, frame, 12);
        strides.add(Buffer.from(feet.data).toString('base64'));
        if (!accessory) continue;
        assert(countColors(pose, accessory.colors) >= reference / 2, `${name} loses ${accessory.item} in step ${i + 1}`);
      }
      assert(strides.size >= 4, `${name} has too few distinct foot positions`);
    }
  }
}
