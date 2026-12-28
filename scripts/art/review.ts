import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isDeepStrictEqual } from 'node:util';
import { ASSETS, type AssetSpec } from '../../art/assets';
import { selection, type ArtPick, type Selections } from '../../art/selection';
import { uniformPixels, uniformVariants } from '../../src/render/uniformPalette';
import { validateRear } from '../../art/rotations';
import { MODELS, isOriginal, variants, type Catalogue, type Candidate } from '../../src/art-review-data';
import type { CharacterEntry, FloorEntry, PropEntry } from './build';
import { bounds, encode, readImg, type Img } from './image';
import { prepareCharacter, prepareFloor, prepareIcon, prepareProp } from './prepare';

const SELECTIONS = 'art/selections.json';
const SPRITES = 'src/assets/sprites';
const MANIFEST = `${SPRITES}/manifest.json`;
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const selections = (file: string): Selections => existsSync(file) ? json(file) : {};

function candidates(spec: AssetSpec) {
  const dir = `art/raw/${spec.id}`;
  if (!existsSync(dir)) return [];
  if (spec.category === 'character' && spec.sheet) return existsSync(`${dir}/sheet.png`) ? [0] : [];
  return readdirSync(dir)
    .filter((name) =>
      spec.category === 'character' ? /^\d+$/.test(name) && existsSync(`${dir}/${name}/rotations/south.png`) : /^\d+\.png$/.test(name)
    )
    .map((name) => parseInt(name)).sort((a, b) => a - b);
}

function builtSprites() {
  const built: Catalogue['built'] = {};
  if (!existsSync(MANIFEST)) return built;
  const manifest: { props: Record<string, PropEntry[]>; floors: Record<string, FloorEntry>; characters: Record<string, CharacterEntry> } =
    json(MANIFEST);
  const version = statSync(MANIFEST).mtimeMs;
  const url = (file: string) => `/${SPRITES}/${file}?v=${version}`;
  for (const [id, list] of Object.entries(manifest.props)) {
    built[id] = list.map(({ file, rear, w, h, base }) => ({ src: url(file), rear: rear && url(rear), w, h, base }));
  }
  for (const [id, { file, size }] of Object.entries(manifest.floors)) built[id] = [{ src: url(file), w: size, h: size }];
  for (const [id, { file, frame, walk, sneak, footY }] of Object.entries(manifest.characters))
    built[id] = [{ src: url(file), w: frame, h: frame, pose: { walk, sneak, footY } }];
  for (const spec of ASSETS) {
    if (spec.category !== 'icon') continue;
    const file = `src/assets/icons/${spec.id.slice('icon.'.length)}.png`;
    if (existsSync(file)) built[spec.id] = [{ src: `/${file}?v=${version}`, w: spec.size, h: spec.size }];
  }
  return built;
}

function palette(img: Img) {
  const colors = new Map<number, number>();
  for (let i = 0; i < img.data.length; i += 4) {
    if (!img.data[i + 3]) continue;
    const color = (img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2];
    colors.set(color, (colors.get(color) ?? 0) + 1);
  }
  return [...colors].sort((a, b) => b[1] - a[1]).map(([c]) => '#' + c.toString(16).padStart(6, '0'));
}

const png = (img: Img) => 'data:image/png;base64,' + encode(img).toString('base64');

function preview(spec: AssetSpec, index: number, flip: boolean, uniform: string | null): Candidate {
  const path = `art/raw/${spec.id}/${index}`;
  const metaFile = spec.category === 'character' ? `${path}/character.json` : `${path}.json`;
  const { model, seed, prompt } = existsSync(metaFile) ? json(metaFile) : {};
  const common = { index, model, seed, prompt, touchesEdge: false };
  if (spec.category === 'character') {
    const { img, frame, walk, sneak, footY } = prepareCharacter(spec, index);
    const variant = uniformVariants(spec.id).find((item) => item.id === uniform);
    if (variant) uniformPixels(img.data, img.width, frame, variant);
    return { ...common, src: png(img), w: frame, h: frame, pose: { walk, sneak, footY }, colors: palette(img) };
  }
  if (spec.category === 'floor') {
    const img = prepareFloor(spec, index);
    return { ...common, src: png(img), w: img.width, h: img.height, colors: palette(img) };
  }
  const raw = readImg(`${path}.png`);
  const box = bounds(raw);
  const touchesEdge = !!box && !isOriginal(spec)
    && (box.x === 0 || box.y === 0 || box.x + box.w === raw.width || box.y + box.h === raw.height);
  const { img, rear, base, oversized } = spec.category === 'icon'
    ? { img: prepareIcon(spec, index, flip), rear: undefined, base: undefined, oversized: undefined }
    : prepareProp(spec, index, flip);
  return { ...common, src: png(img), w: img.width, h: img.height, base, oversized, rear: rear && png(rear), touchesEdge,
    colors: palette(img) };
}

// The browser only owns the asset it is saving. A generator or another review tab
// may have changed an unrelated sprite, job card or cutscene since the last poll.
export function savePick(file: string, spec: AssetSpec, expected: ArtPick | null, picks: number[], flip: boolean) {
  const current = selections(file);
  if (!isDeepStrictEqual(current[spec.id] ?? null, expected)) return 'Pick changed on disk. Reload to compare before saving.';
  const files = candidates(spec);
  if (spec.category === 'character' && spec.sheet) return 'Hand-drawn sheets have no selection.';
  if (!Array.isArray(picks) || picks.length > variants(spec) || picks.some((p) => !files.includes(p))
    || new Set(picks).size !== picks.length)
    return 'Invalid candidate list.';
  if (variants(spec) > 1 && picks.length < (selection(expected)?.picks.length ?? 0)) return 'Preserve existing variant slots.';
  if (picks.length === 0 && (spec.category !== 'character' || !files.includes(0))) return 'This asset needs a selection.';
  if (typeof flip !== 'boolean' || (flip && (spec.category === 'character' || spec.category === 'floor'))) return 'Invalid orientation.';
  for (const pick of picks) validateRear(spec.id, existsSync(`art/raw/${spec.id}/${pick}.rear.png`));
  if (!picks.length) delete current[spec.id];
  else {
    const pick = picks.length === 1 ? picks[0] : picks;
    current[spec.id] = flip ? { pick, flip } : pick;
  }
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(current, null, 2) + '\n');
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
}

async function readBody(req: IncomingMessage) {
  let data = '';
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 4096) throw new Error('Request too large');
  }
  return JSON.parse(data);
}

export async function reviewRequest(req: IncomingMessage, res: ServerResponse, jobs: Map<string, string>) {
  function run(key: string, args: string[]) {
    jobs.set(key, 'running');
    const child = spawn('bun', args, { stdio: 'inherit' });
    child.on('error', () => jobs.set(key, 'failed'));
    child.on('exit', (code) => jobs.set(key, code === 0 ? 'done' : 'failed'));
  }
  const send = (body: unknown, status = 200) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  };
  try {
    const url = new URL(req.url!, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/catalogue') {
      return send({
        selections: selections(SELECTIONS),
        candidates: Object.fromEntries(ASSETS.map((spec) => [spec.id, candidates(spec)])),
        built: builtSprites(),
        jobs: Object.fromEntries(jobs),
      } satisfies Catalogue);
    }
    if (req.method === 'GET' && url.pathname === '/preview') {
      const spec = ASSETS.find((s) => s.id === url.searchParams.get('id'));
      const index = Number(url.searchParams.get('index'));
      if (!spec || !candidates(spec).includes(index)) return send({ error: 'Unknown candidate.' }, 404);
      return send(preview(spec, index, url.searchParams.get('flip') === 'true', url.searchParams.get('uniform')));
    }
    if (req.method !== 'POST') return send({ error: 'Unknown request.' }, 404);
    if (req.headers['content-type'] !== 'application/json'
      || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host))
      return send({ error: 'Use Art Review on the dev server.' }, 403);
    const body = await readBody(req);
    if (jobs.get('build') === 'running') return send({ error: 'Build in progress.' }, 409);
    if (url.pathname === '/build') {
      run('build', ['scripts/art/build.ts']);
      return send({ ok: true });
    }
    const spec = ASSETS.find((s) => s.id === body.id);
    if (!spec) return send({ error: 'Unknown asset.' }, 404);
    if (url.pathname === '/selections') {
      const error = savePick(SELECTIONS, spec, body.expected, body.picks, body.flip);
      return error ? send({ error }, 409) : send({ ok: true });
    }
    if (url.pathname === '/generate' && !isOriginal(spec)) {
      if (jobs.get(spec.id) === 'running') return send({ error: 'Generation in progress.' }, 409);
      const { model } = body;
      if (model && (!MODELS.includes(model) || spec.category === 'character')) return send({ error: 'Unknown model.' }, 400);
      run(spec.id, [
        'scripts/art/generate.ts',
        '--exact',
        spec.id,
        '--n',
        spec.category === 'character' ? '1' : '2',
        ...model ? ['--model', model] : [],
      ]);
      return send({ ok: true });
    }
    return send({ error: 'Unknown request.' }, 404);
  } catch (error) {
    return send({ error: error instanceof Error ? error.message : 'Art Review failed.' }, 500);
  }
}
