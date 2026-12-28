import { existsSync, readdirSync } from 'node:fs';
import type { FloorSpec, IconSpec, PropSpec } from '../../art/assets';
import { styleNeighbours } from '../../art/neighbours';
import { blank, blit, decode, encode, loadPalette, paletteSwatch, readImg } from './image';
import { pixflux, referenceImage, type ImageModel } from './pixellab';
import { STYLE } from './prompts';

// A discarded candidate can leave a hole. Never reuse a surviving pick or its metadata.
export function nextPick(dir: string) {
  if (!existsSync(dir)) return 0;
  return readdirSync(dir).reduce((next, file) => {
    const match = /^(\d+)(?:\.rear\.png|\.png|\.json)?$/.exec(file);
    return match ? Math.max(next, Number(match[1]) + 1) : next;
  }, 0);
}

export function imageModel(name = 'pixflux'): ImageModel {
  if (name === 'pixflux' || name === 'pro' || name === 'style' || name === 'edit') return name;
  throw new Error('Expected --model pixflux, pro, style or edit');
}

type Still = PropSpec | FloorSpec | IconSpec;

function approved(id: string) {
  return id.startsWith('icon.') ? `src/assets/icons/${id.slice(5)}.png` : `src/assets/sprites/${id}.png`;
}

function proReference(id: string) {
  return styleNeighbours(id).map(approved).find((file) => existsSync(file)) ?? approved(id);
}

export function defaultModel(spec: Still, reference?: string): ImageModel {
  if (!reference && !existsSync(proReference(spec.id))) return 'pixflux';
  return spec.category === 'floor' ? 'style' : 'pro';
}

export function imageBrief(spec: Still, model: ImageModel, path?: string) {
  const [width, height] = 'canvas' in spec ? spec.canvas : [spec.size, spec.size];
  const size = { width, height, input: undefined, reference: undefined };
  if (model === 'pixflux') {
    if (path) throw new Error('Use --model pro, style or edit for reference images');
    return size;
  }
  const reference = path ?? (model === 'pro' ? proReference(spec.id) : approved(spec.id));
  if (!existsSync(reference)) throw new Error(`No approved image for ${spec.id}. Pass --reference <png>.`);
  const src = readImg(reference);
  // Pro can use an unrelated neighbour at its native size. Style inherits its input canvas.
  if (model === 'pro') return { ...size, reference, input: { png: encode(src), width: src.width, height: src.height } };
  if (src.width > width || src.height > height)
    throw new Error(`${reference} won't fit ${width}×${height}. Choose a smaller reference or use pro.`);
  const padded = blank(width, height);
  blit(padded, src, Math.floor((width - src.width) / 2), Math.floor((height - src.height) / 2));
  return { ...size, reference, input: { png: encode(padded), width, height } };
}

export async function candidate(spec: Still, model: ImageModel, prompt: string, seed: number, brief: ReturnType<typeof imageBrief>) {
  const { width, height, reference, input } = brief;
  const opts = { description: prompt, seed, width, height, noBackground: spec.category !== 'floor' };
  const style = model === 'pixflux' ? STYLE[spec.category] : undefined;
  const png = model === 'pixflux'
    ? await pixflux({ ...opts, ...style, palette: paletteSwatch(loadPalette()) })
    : await referenceImage(model, { ...opts, reference: input! });
  const output = decode(png);
  return { png,
    metadata: { model, prompt, seed, width: output.width, height: output.height, requested: { width, height }, reference, style } };
}
