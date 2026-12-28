import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { ASSET, ASSETS, type AssetSpec, type CharacterSpec, type FloorSpec, type IconSpec, type PropSpec } from '../../art/assets';
import { candidate, defaultModel, imageBrief, imageModel, nextPick } from './candidate';
import { DIRECTIONS, animateCharacter, balance, createCharacter, download, getCharacter, pool } from './pixellab';
import { STYLE, promptFor } from './prompts';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Missing value for --${name}`);
  return args[i + 1];
};

const exact = option('exact');
const requested = option('model')?.split(',').map(imageModel);
if (requested && new Set(requested).size !== requested.length) throw new Error('Duplicate image model');
const reference = option('reference');
const customPrompt = option('prompt');
const only = option('only')?.split(',');
const skip = option('skip')?.split(',') ?? [];
const category = option('category');
const count = option('n') ? Number(option('n')) : undefined;
const concurrency = Number(option('concurrency') ?? 8);

const rawDir = (id: string) => `art/raw/${id}`;
const nextIndex = (id: string) => nextPick(rawDir(id));
if (flag('exact') && (!exact || !ASSET[exact])) throw new Error('Expected --exact <asset id>');
if ((reference || customPrompt) && !exact) throw new Error('Use --exact <asset id> with a custom prompt or reference');
if (![count ?? 1, concurrency].every((n) => Number.isSafeInteger(n) && n > 0)) throw new Error('Expected positive integer counts');

const targets = ASSETS.filter(
  (a) =>
    (!exact || exact === a.id) && !('handDrawn' in a && a.handDrawn) && (!only || only.some((o) => a.id === o || a.id.startsWith(`${o}.`)))
    && !skip.includes(a.id)
    && (!category || a.category === category)
    && (!flag('missing') || nextIndex(a.id) === 0),
);

if (!targets.length) {
  console.log('Nothing to generate.');
  process.exit(0);
}

let failures = 0;
const log = (line: string) => {
  console.log(line);
  appendFileSync('art/raw/generate.log', `${new Date().toISOString()} ${line}\n`);
};
mkdirSync('art/raw', { recursive: true });

type Still = PropSpec | FloorSpec | IconSpec;

function plan(spec: Still) {
  const models = requested ?? [defaultModel(spec, reference)];
  const n = count ?? (spec.category === 'floor' ? 3 : spec.category === 'icon' ? 4 : spec.candidates ?? 4);
  const prompt = customPrompt ?? promptFor(spec);
  const briefs = models.map((model) => ({ model, brief: imageBrief(spec, model, reference) }));
  return { n, prompt, briefs };
}

async function generateImage(spec: Still) {
  const { n, prompt, briefs } = plan(spec);
  mkdirSync(rawDir(spec.id), { recursive: true });
  const start = nextIndex(spec.id);
  const jobs = Array.from({ length: n }, () => {
    const seed = Math.floor(Math.random() * 1e9);
    return briefs.map(({ model, brief }) => ({ model, brief, seed }));
  }).flat();
  const results = await Promise.allSettled(
    jobs.map(async ({ model, brief, seed }, k) => {
      const { png, metadata } = await candidate(spec, model, prompt, seed, brief);
      const file = `${rawDir(spec.id)}/${start + k}`;
      writeFileSync(file + '.png', png, { flag: 'wx' });
      writeFileSync(file + '.json', JSON.stringify(metadata, null, 2), { flag: 'wx' });
    }),
  );
  const errors = results.filter((result) => result.status === 'rejected');
  log(`${spec.id}: +${jobs.length - errors.length} candidates (${briefs.map((b) => b.model).join(', ')})`);
  if (errors.length) throw errors[0].reason;
}

const walkTemplate = (spec: CharacterSpec) => (spec.template === 'dog' ? 'walk-6-frames' : 'walking-6-frames');

async function generateCharacter(spec: CharacterSpec) {
  if (spec.sheet) return;
  const style = STYLE.character;
  const id = await createCharacter({ description: customPrompt ?? promptFor(spec),
    reference: reference ? readFileSync(reference) : undefined, size: spec.template === 'dog' ? 36 : 48, outline: style.outline!,
    detail: style.detail!, view: style.view!, template: spec.template });
  log(`${spec.id}: character ${id} created`);
  const templates = [spec.walk && walkTemplate(spec), spec.sneak && 'sneaking'].filter(Boolean) as string[];
  for (const t of templates) {
    await animateCharacter(id, t);
    log(`${spec.id}: ${t} animated`);
  }
  await downloadCharacter(spec.id, id);
}

async function downloadCharacter(assetId: string, id: string) {
  const dir = `${rawDir(assetId)}/${nextIndex(assetId)}`;
  const detail = await getCharacter(id);
  mkdirSync(rawDir(assetId), { recursive: true });
  mkdirSync(dir);
  mkdirSync(`${dir}/rotations`, { recursive: true });
  for (const d of DIRECTIONS) writeFileSync(`${dir}/rotations/${d}.png`, await download(detail.rotation_urls![d]));
  for (const anim of detail.animations) {
    for (const { direction, frames } of anim.directions) {
      mkdirSync(`${dir}/${anim.animation_type}/${direction}`, { recursive: true });
      for (const [i, url] of frames.entries()) writeFileSync(`${dir}/${anim.animation_type}/${direction}/${i}.png`, await download(url));
    }
  }
  writeFileSync(`${dir}/character.json`, JSON.stringify({ id, prompt: detail.prompt, animations: detail.animations }, null, 2));
  log(`${assetId}: downloaded ${id} to ${dir}`);
}

const imports = option('import');
const animations = option('animate');
if (flag('dry-run') && (imports || animations)) throw new Error('Dry runs are for candidate generation only');
if (imports || animations) {
  for (const pair of (animations ?? imports)!.split(',')) {
    const [assetId, characterId] = pair.split('=');
    while ((await getCharacter(characterId)).status === 'pending') await new Promise((r) => setTimeout(r, 10_000));
    if (animations) await animateCharacter(characterId, walkTemplate(ASSET[assetId] as CharacterSpec));
    await downloadCharacter(assetId, characterId);
  }
  process.exit(0);
}

if (flag('dry-run')) {
  for (const spec of targets) {
    if (spec.category === 'character') {
      if (!spec.sheet) console.log(spec.id, 'character-v3', reference ?? '');
      continue;
    }
    const { n, prompt, briefs } = plan(spec);
    for (const { model, brief } of briefs) {
      console.log(spec.id, n, model, `${brief.width}×${brief.height}`, brief.reference ?? '', prompt);
    }
  }
  process.exit(0);
}

const before = (await balance()).subscription?.generations;
console.log(`Generating ${targets.length} assets (${before} generations left)`);

await pool(targets, concurrency, async (spec: AssetSpec) => {
  if (flag('missing') && nextIndex(spec.id) > 0) return;
  try {
    if (spec.category === 'character') await generateCharacter(spec);
    else await generateImage(spec);
  } catch (e) {
    failures++;
    log(`${spec.id}: FAILED ${(e as Error).message}`);
  }
});

const after = (await balance()).subscription?.generations;
console.log(`Done. Used ${before !== undefined && after !== undefined ? before - after : '?'} generations, ${after} left.`);

if (failures) process.exitCode = 1;
