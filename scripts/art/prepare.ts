import { existsSync, readdirSync } from 'node:fs';
import type { CharacterSpec, FloorSpec, IconSpec, PropSpec } from '../../art/assets';
import { sharesBedFrame } from './continuity';
import { selectiveInk } from './ink';
import { finishCharacter } from './character';
import { DIRECTIONS } from './pixellab';
import { blank, blit, bounds, despeckle, flipX, hardenAlpha, loadPalette, readImg, snapToPalette, trim, type Img, type RGB } from './image';

const palette = loadPalette();
const clean = (img: Img) => snapToPalette(despeckle(hardenAlpha(img), 8), palette);

// Match the renderer's bottom centre, including its rounding for odd widths.
function padBase(img: Img, w: number, h: number) {
  if (img.width === w && img.height === h) return img;
  const out = blank(w, h);
  blit(out, img, Math.floor(w / 2) - Math.floor(img.width / 2), h - img.height);
  return out;
}

export function prepareProp(spec: PropSpec, pick: number, flip: boolean) {
  let img = trim(clean(readImg(`art/raw/${spec.id}/${pick}.png`)));
  if (flip) img = flipX(img);
  // A blanket change must never re-colour the adjoining bed frame.
  const finish = (pose: Img) => sharesBedFrame(spec.id) ? pose : selectiveInk(pose, palette);
  img = finish(img);
  const oversized = img.width > spec.width * 4 / 3;
  const base = Math.round(spec.base ? (spec.base * img.width) / spec.width : img.width);
  // Rear picks are half-turns of the shipped front, including its selected flip.
  const source = `art/raw/${spec.id}/${pick}.rear.png`;
  if (existsSync(source)) {
    const back = finish(clean(readImg(source)));
    // Aligned frames can have intentional padding, e.g. above the turned saucepan handle.
    const pose = back.width === img.width && back.height === img.height ? back : trim(back);
    const w = Math.max(img.width, pose.width);
    const h = Math.max(img.height, pose.height);
    img = padBase(img, w, h);
    return { img, oversized, rear: padBase(pose, w, h), base };
  }
  return { img, oversized, base };
}

export function prepareFloor(spec: FloorSpec, pick: number) {
  const img = snapToPalette(readImg(`art/raw/${spec.id}/${pick}.png`), palette);
  for (let o = 3; o < img.data.length; o += 4) img.data[o] = 255;
  return img;
}

function colorsOf(imgs: Img[]): RGB[] {
  const seen = new Map<number, RGB>();
  for (const img of imgs)
    for (let o = 0; o < img.data.length; o += 4)
      if (img.data[o + 3])
        seen.set((img.data[o] << 16) | (img.data[o + 1] << 8) | img.data[o + 2], [img.data[o], img.data[o + 1], img.data[o + 2]]);
  return [...seen.values()];
}

// PixelLab centers the same character on different canvas sizes. Keep a pixel of clearance around the widest stride.
function poseSize(img: Img) {
  const b = bounds(img);
  if (!b) return 0;
  const dx = Math.max(img.width / 2 - b.x, b.x + b.w - img.width / 2);
  const dy = Math.max(img.height / 2 - b.y, b.y + b.h - img.height / 2);
  return 2 * (Math.ceil(Math.max(dx, dy)) + 1);
}

function frames(dir: string, anim: string, direction: string, colors: RGB[]) {
  const path = `${dir}/${anim}/${direction}`;
  if (!existsSync(path)) return [];
  return readdirSync(path)
    .filter((f) => f.endsWith('.png'))
    .sort((a, b) => parseInt(a) - parseInt(b))
    .map((f) => snapToPalette(clean(readImg(`${path}/${f}`)), colors));
}

export function prepareCharacter(spec: CharacterSpec, pick: number) {
  // Hand-pixelled sheets include extra poses after the walk cycle.
  if (spec.sheet) {
    const sheet = readImg(`art/raw/${spec.id}/sheet.png`);
    const frame = sheet.height / DIRECTIONS.length;
    return { img: selectiveInk(snapToPalette(sheet, palette), palette, frame), frame, walk: spec.sheet.walk, sneak: 0,
      footY: spec.sheet.footY };
  }
  const dir = `art/raw/${spec.id}/${pick}`;
  const rotations = DIRECTIONS.map((d) => clean(readImg(`${dir}/rotations/${d}.png`)));
  const colors = colorsOf(rotations);
  const rows = DIRECTIONS.map((d, i) => ({
    rotation: rotations[i],
    walk: frames(dir, existsSync(`${dir}/walk-6-frames`) ? 'walk-6-frames' : 'walking-6-frames', d, colors),
    sneak: frames(dir, 'sneaking', d, colors),
  }));
  const standing = Math.max(...rotations.map((img) => Math.max(img.width, img.height)));
  const poses = rows.flatMap((r) => [...r.walk, ...r.sneak]);
  const frame = Math.max(standing, ...poses.filter((img) => img.width > standing || img.height > standing).map(poseSize));
  const walk = Math.min(...rows.map((r) => r.walk.length));
  const sneak = Math.min(...rows.map((r) => r.sneak.length));
  const sheet = blank(frame * (1 + walk + sneak), frame * DIRECTIONS.length);
  const place = (img: Img, col: number, row: number) =>
    blit(sheet, img, col * frame + Math.floor((frame - img.width) / 2), row * frame + Math.floor((frame - img.height) / 2));
  rows.forEach((r, row) => {
    place(r.rotation, 0, row);
    r.walk.slice(0, walk).forEach((f, i) => place(f, 1 + i, row));
    r.sneak.slice(0, sneak).forEach((f, i) => place(f, 1 + walk + i, row));
  });
  const south = bounds(rows[0].rotation)!;
  const footY = Math.floor((frame - rows[0].rotation.height) / 2) + south.y + south.h;
  finishCharacter(dir, sheet, frame, footY, walk);
  return { img: selectiveInk(sheet, palette, frame), frame, walk, sneak, footY };
}

export function prepareIcon(spec: IconSpec, pick: number, flip: boolean) {
  let img = trim(clean(readImg(`art/raw/${spec.id}/${pick}.png`)));
  if (flip) img = flipX(img);
  const square = blank(spec.size, spec.size);
  blit(square, img, Math.floor((spec.size - img.width) / 2), Math.floor((spec.size - img.height) / 2));
  return selectiveInk(square, palette);
}
