import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { ASSETS, type AssetSpec, type FloorSpec } from '../../art/assets';
import { checkFurniture } from './continuity';
import { selection, type Selections } from '../../art/selection';
import { DIRECTIONS } from './pixellab';
import { encode } from './image';
import { prepareProp, prepareFloor, prepareCharacter, prepareIcon } from './prepare';

const selections: Selections = existsSync('art/selections.json')
  ? JSON.parse(readFileSync('art/selections.json', 'utf8'))
  : {};

export interface PropEntry {
  file: string;
  rear?: string;
  w: number;
  h: number;
  base: number;
}

export interface FloorEntry {
  file: string;
  size: number;
  tint: boolean;
  avg: [number, number, number];
}

export interface CharacterEntry {
  file: string;
  frame: number;
  dirs: string[];
  walk: number;
  sneak: number;
  footY: number;
}

const manifest: { props: Record<string, PropEntry[]>; floors: Record<string, FloorEntry>; characters: Record<string, CharacterEntry> } = {
  props: {},
  floors: {},
  characters: {},
};

function buildFloor(spec: FloorSpec, pick: number) {
  const img = prepareFloor(spec, pick);
  const sum = [0, 0, 0];
  for (let o = 0; o < img.data.length; o += 4) for (let c = 0; c < 3; c++) sum[c] += img.data[o + c];
  const px = img.width * img.height;
  const file = `${spec.id}.png`;
  writeFileSync(`${OUT}/${file}`, encode(img));
  manifest.floors[spec.id] = { file, size: img.width, tint: !!spec.tint,
    avg: sum.map((v) => Math.round(v / px)) as [number, number, number] };
}

function buildAsset(spec: AssetSpec) {
  const { picks = [], flip = false } = selection(selections[spec.id]) ?? {};
  const pick = picks[0];
  if (spec.category === 'character') {
    const dir = `art/raw/${spec.id}/0/rotations`;
    if (!spec.sheet && pick === undefined && !existsSync(dir)) return;
    const { img, ...pose } = prepareCharacter(spec, pick ?? 0);
    const file = `${spec.id}.png`;
    writeFileSync(`${OUT}/${file}`, encode(img));
    manifest.characters[spec.id] = { file, frame: pose.frame, dirs: DIRECTIONS, walk: pose.walk, sneak: pose.sneak, footY: pose.footY };
    return;
  }
  if (pick === undefined) return;
  if (spec.category === 'floor') return buildFloor(spec, pick);
  if (spec.category === 'icon') {
    const square = prepareIcon(spec, pick, flip);
    writeFileSync(`${ICONS}/${spec.id.slice('icon.'.length)}.png`, encode(square));
    return;
  }
  manifest.props[spec.id] = picks.map((index, v) => {
    const { img, rear: back, base } = prepareProp(spec, index, flip);

    if (img.width > spec.canvas[0] * 2 || img.height > spec.canvas[1] * 2)
      throw new Error(`${spec.id} #${index} exceeds twice the generation canvas. Check for a contact sheet or an incorrect file.`);
    const file = `${spec.id}${v ? `.${v}` : ''}.png`;
    const rear = back ? file.replace('.png', '.rear.png') : undefined;
    if (back) writeFileSync(`${OUT}/${rear}`, encode(back));
    writeFileSync(`${OUT}/${file}`, encode(img));
    return { file, rear, w: img.width, h: img.height, base };
  });
}

// Stage on the same volume. Keep both previous directories until both swaps succeed.
const stage = mkdtempSync('.art-build-');
const OUT = `${stage}/sprites`;
const ICONS = `${stage}/icons`;
const undo: (() => void)[] = [];
try {
  mkdirSync(OUT);
  mkdirSync(ICONS);
  for (const spec of ASSETS) buildAsset(spec);
  checkFurniture(OUT, manifest.props);
  writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 1));
  for (const name of ['sprites', 'icons']) {
    const live = `src/assets/${name}`;
    const backup = `${stage}/old-${name}`;
    const next = `${stage}/${name}`;
    if (existsSync(live)) {
      renameSync(live, backup);
      undo.push(() => renameSync(backup, live));
    }
    renameSync(next, live);
    undo.push(() => renameSync(live, next));
  }
  // A directory swap can leave Vite serving the previous dimensions with the new PNGs.
  // Signal the imported file only once both sets of assets are in place.
  const now = new Date();
  utimesSync('src/assets/sprites/manifest.json', now, now);
} catch (error) {
  for (const restore of undo.reverse()) restore();
  rmSync(stage, { recursive: true, force: true });
  throw error;
}
rmSync(stage, { recursive: true, force: true });
console.log(
  `Built ${Object.keys(manifest.props).length} props, ${Object.keys(manifest.floors).length} floors, ${
    Object.keys(manifest.characters).length
  } characters -> src/assets/sprites`,
);
