import { INSPECTORS } from '../game/inspect';
import type { InspectionKind } from '../game/state';
import { characterSprite, type CharacterSprite } from './sprites';

// The existing inspector sheet has separate ramps for the helmet and safety vest.
// Keep skin, shadows, clipboard and every direction of the walk cycle intact.
const original = [0xffc93e, 0xff9f1c, 0xcf781a, 0x874711, 0xec5b3c, 0xc4302e, 0x841a2c, 0x45101c];
const uniforms: Record<Exclude<InspectionKind, 'complaint'>, number[]> = {
  power: [0xfbf6ec, 0xc6e4ff, 0x86a3c0, 0x5a7a9e, 0x64d9ff, 0x2d8ace, 0x314d86, 0x202946],
  pest: [0xd6f592, 0x89cc63, 0x428c57, 0x235044, 0xfbf6ec, 0xd7e5cc, 0x82a99c, 0x36575c],
  fire: [0xff734e, 0xe93033, 0x9f213a, 0x52152e, 0xffd34a, 0xe88e24, 0x4f3944, 0x28283a],
  sweep: [0x6689af, 0x354e7f, 0x27385d, 0x181f39, 0x5775ad, 0x304576, 0x1e2b4d, 0x101932],
};
const sheets = new Map<string, CharacterSprite>();
export function inspectorSprite(name: string) {
  const base = 'char.npc.inspector';
  const cached = sheets.get(name);
  if (cached) return cached;
  const kind = (Object.keys(uniforms) as (keyof typeof uniforms)[]).find((k) => INSPECTORS[k].npc === name);
  if (!kind) return base;
  const sprite = characterSprite(base);
  if (!sprite) return base;
  const canvas = document.createElement('canvas');
  canvas.width = sprite.frame * (1 + sprite.walk + sprite.sneak);
  canvas.height = sprite.frame * sprite.dirs.length;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(sprite.img, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const index = original.indexOf((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    if (index < 0) continue;
    const color = uniforms[kind][index];
    data[i] = color >> 16;
    data[i + 1] = (color >> 8) & 255;
    data[i + 2] = color & 255;
  }
  ctx.putImageData(pixels, 0, 0);
  const result = { ...sprite, img: canvas };
  sheets.set(name, result);
  return result;
}
