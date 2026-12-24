import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import type { Pair } from './compare-pair';

const { values } = parseArgs({ options: {
  baseline: { type: 'string' },
  'baseline-dir': { type: 'string' },
  seeds: { type: 'string', default: '6' },
  styles: { type: 'string', default: 'good' },
  difficulty: { type: 'string', default: 'normal' },
  minutes: { type: 'string' },
  json: { type: 'boolean' },
} });
const seeds = Number(values.seeds);
const styles = [...new Set(values.styles.split(','))];
const difficulty = values.difficulty;
const folder = values['baseline-dir'];
if (folder && values.baseline) throw new Error('Choose --baseline or --baseline-dir');
if (!Number.isSafeInteger(seeds) || seeds < 1) throw new Error('Expected a positive seed count');
if (!['normal', 'easy', 'hard'].includes(difficulty)) throw new Error('Expected easy, normal or hard');
if (styles.some((s) => !['good', 'bad', 'chaotic'].includes(s))) throw new Error('Expected --styles good,bad,chaotic or a subset');
if (values.minutes !== undefined && (!Number.isSafeInteger(Number(values.minutes)) || Number(values.minutes) < 1))
  throw new Error('Expected positive whole minutes');

function median(numbers: number[]) {
  if (!numbers.length) return null;
  numbers.sort((a, b) => a - b);
  const middle = Math.floor(numbers.length / 2);
  return numbers.length % 2 ? numbers[middle] : (numbers[middle - 1] + numbers[middle]) / 2;
}

function summary(games: Pair['current'][]) {
  const ended = games.filter((g) => g.won !== null);
  const profits = games.flatMap((g) => g.firstProfitDay ?? []);
  return { finished: ended.length, winPercent: ended.length ? ended.filter((g) => g.won).length * 100 / ended.length : null,
    medianCash: median(games.map((g) => g.cash)), meanArrests: games.reduce((sum, g) => sum + g.arrests, 0) / games.length,
    meanInspections: games.reduce((sum, g) => sum + g.inspections, 0) / games.length, medianFirstProfitDay: median(profits),
    profitableGames: profits.length };
}

async function compare(root: string) {
  const worker = fileURLToPath(new URL('./compare-pair.ts', import.meta.url));
  const jobs = styles.flatMap((style) => Array.from({ length: seeds }, (_, i) => ({ seed: i + 1, style })));
  const pairs: Pair[] = [];
  let next = 0;
  async function takeJobs() {
    while (next < jobs.length) {
      const index = next++;
      const { style, seed } = jobs[index];
      const args = [worker, root, difficulty, style, String(seed), values.minutes ?? 'Infinity'];
      const { stdout } = await promisify(execFile)(process.execPath, args);
      pairs[index] = JSON.parse(stdout);
    }
  }
  const results = await Promise.allSettled(Array.from({ length: Math.min(4, jobs.length) }, takeJobs));
  for (const result of results) if (result.status === 'rejected') throw result.reason;
  return styles.map((style) => {
    const games = pairs.filter((p) => p.style === style);
    return { style, baseline: summary(games.map((p) => p.baseline)), current: summary(games.map((p) => p.current)), pairs: games };
  });
}

const repo = fileURLToPath(new URL('../', import.meta.url));
const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, maxBuffer: 32 * 1024 * 1024 });
const baseline = folder
  ? resolve(folder)
  : git('rev-parse', '--verify', '--end-of-options', (values.baseline ?? 'HEAD') + '^{commit}').toString().trim();
const root = folder ? baseline : mkdtempSync(join(tmpdir(), 'mall-bats-'));
try {
  if (!folder) {
    const input = git('archive', '--format=tar', baseline, 'src/game', 'src/dev/autopilot.ts');
    execFileSync('tar', ['-xf', '-', '-C', root], { input });
  }
  const reports = await compare(root);
  const minutes = values.minutes ? Number(values.minutes) : null;
  if (values.json) console.log(JSON.stringify({ baseline, difficulty, seeds, minutes, reports }));
  else {
    console.log(`${baseline} vs working tree, ${difficulty}, seeds 1–${seeds}, ${minutes ? minutes + ' minutes' : 'full games'}`);
    for (const report of reports) {
      console.log(report.style);
      for (const [key, old] of Object.entries(report.baseline)) {
        const value = report.current[key as keyof typeof report.current];
        const show = (v: number | null) => v === null ? 'n/a' : Number(v.toFixed(2));
        console.log(`  ${key}: ${show(old)} -> ${show(value)}`);
      }
      for (const { seed, first } of report.pairs) {
        console.log(
          `  seed ${seed}: ` + (first
            ? `minute ${first.time}, ${first.stage}, ${first.field} ${first.baseline} -> ${first.current}`
            : 'no observed difference'),
        );
      }
    }
  }
} finally {
  if (!folder) rmSync(root, { recursive: true, force: true });
}
