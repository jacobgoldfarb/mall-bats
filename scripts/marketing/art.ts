import { mkdirSync, writeFileSync } from 'node:fs';
import { loadPalette, paletteSwatch } from '../art/image';
import { balance, pixflux } from '../art/pixellab';
import { STYLE } from '../art/prompts';

const ICON_SUFFIX =
  'pixel art game ui icon, bold chunky readable silhouette, centered, fills the frame, 2004 shopping mall, quirky, light from upper left, transparent background, no text';

const SUBJECTS: Record<string, string> = {
  developer:
    'smug real estate developer in a shiny grey pinstripe suit and gold tie, slicked back hair, holding rolled up blueprints under one arm, half body portrait',
};

const OUT = 'marketing/art/raw';
const palette = paletteSwatch(loadPalette());
console.log('balance', JSON.stringify(await balance()));
mkdirSync(OUT, { recursive: true });

await Promise.all(
  Object.entries(SUBJECTS).flatMap(([id, subject]) =>
    Array.from({ length: 4 }, async (_, k) => {
      const seed = Math.floor(Math.random() * 1e9);
      const png = await pixflux({ ...STYLE.icon, description: `${subject}. ${ICON_SUFFIX}`, width: 64, height: 64, palette, seed,
        noBackground: true });
      writeFileSync(`${OUT}/${id}.${k}.png`, png);
      console.log(`${id}.${k} done`);
    })
  ),
);
