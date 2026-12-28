import { INSPECTORS } from '../game/inspect';
import type { RoomDef } from '../game/layout';
import { characterSprite, type CharacterSprite } from './sprites';
import { uniformPixels, uniformVariants, type Uniform } from './uniformPalette';

const sheets = new Map<string, CharacterSprite>();

export function inspectorSprite(name: string) {
  const base = 'char.npc.inspector';
  return dressed(base, uniformVariants(base).find((u) => u.inspection && INSPECTORS[u.inspection].npc === name));
}

export function clerkSprite(room: RoomDef) {
  const base = room.kind === 'food' ? 'char.npc.cook' : 'char.npc.retail';
  return dressed(base, uniformVariants(base).find((u) => u.room === room.id));
}

function dressed(base: string, uniform?: Uniform) {
  if (!uniform) return base;
  const cached = sheets.get(uniform.id);
  if (cached) return cached;
  const sprite = characterSprite(base);
  if (!sprite) return base;
  const canvas = document.createElement('canvas');
  canvas.width = sprite.frame * (1 + sprite.walk + sprite.sneak);
  canvas.height = sprite.frame * sprite.dirs.length;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(sprite.img, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  uniformPixels(pixels.data, canvas.width, sprite.frame, uniform);
  ctx.putImageData(pixels, 0, 0);
  const result = { ...sprite, img: canvas };
  sheets.set(uniform.id, result);
  return result;
}
