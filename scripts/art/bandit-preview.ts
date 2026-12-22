import { mkdirSync, writeFileSync } from 'node:fs';
import { blank, blit, decode, despeckle, hardenAlpha, snapToPalette, writeImg, loadPalette } from './image';
import { DIRECTIONS, animateCharacter, balance, createCharacter, download, getCharacter, type Direction } from './pixellab';

const description =
  'small cream and tan pet ferret with a dark brown mask, pink nose and a long low body. pixel art game character, full body, cozy quirky';

const left = (await balance()).subscription?.generations;
console.log(`generations left: ${left}`);

const id = await createCharacter({
  description,
  size: 48,
  outline: 'selective outline',
  detail: 'medium detail',
  view: 'low top-down',
  template: 'dog',
});
console.log(`character ${id}`);

await animateCharacter(id, 'walk-6-frames');
console.log('walk animated');

const detail = await getCharacter(id);
const dir = 'art/raw/char.npc.bandit/0';
mkdirSync(`${dir}/rotations`, { recursive: true });
const rotations: Record<string, Buffer> = {};
for (const d of DIRECTIONS) {
  const png = await download(detail.rotation_urls![d]);
  writeFileSync(`${dir}/rotations/${d}.png`, png);
  rotations[d] = png;
}
const walk = detail.animations.find((a) => a.animation_type === 'walk-6-frames');
if (!walk) throw new Error('no walk animation');
const walks: Record<string, Buffer[]> = {};
for (const group of walk.directions) {
  walks[group.direction] = [];
  mkdirSync(`${dir}/walk-6-frames/${group.direction}`, { recursive: true });
  for (const [i, url] of group.frames.entries()) {
    const png = await download(url);
    writeFileSync(`${dir}/walk-6-frames/${group.direction}/${i}.png`, png);
    walks[group.direction].push(png);
  }
}
writeFileSync(`${dir}/character.json`, JSON.stringify({ id, description }, null, 2));

const palette = loadPalette();
const clean = (buf: Buffer) => snapToPalette(despeckle(hardenAlpha(decode(buf)), 8), palette);
const rows = DIRECTIONS.map((d: Direction) => ({
  idle: clean(rotations[d]),
  walk: (walks[d] ?? []).map(clean),
}));
const frame = 48;
const sheet = blank(frame * 7, frame * 8);
const place = (img: ReturnType<typeof clean>, col: number, row: number) => {
  const dx = col * frame + Math.floor((frame - img.width) / 2);
  const dy = row * frame + (frame - img.height);
  blit(sheet, img, dx, dy);
};
rows.forEach((r, row) => {
  place(r.idle, 0, row);
  r.walk.slice(0, 6).forEach((f, i) => place(f, 1 + i, row));
});
const out = '/Users/jacobgoldfarb/.cursor/projects/Users-jacobgoldfarb-Developer-jacobgoldfarb/assets/bandit-sheet.png';
writeImg(out, sheet);
console.log(`wrote ${out}`);
