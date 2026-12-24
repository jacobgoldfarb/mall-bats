// Package installed game files, never an installer. Keep the test ID out of every depot.
import { extractFile, listPackage, uncache } from '@electron/asar';
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { PNG } from 'pngjs';

const root = 'release/steam';
const out = root + '/depots';
const resources = 'release/steam-resources';
const depots = { win: out + '/win-unpacked', mac: out + '/mac-universal' };
const macApp = resolve(depots.mac, 'Mall Bats.app');
const options = process.argv.slice(2);
const check = options.includes('--check');
const run = options.includes('--run');
if (check || run) {
  if (options.length !== 1) throw Error('Use --check or --run on its own');
} else if (options.some((o) => o !== '--mac' && o !== '--win')) throw Error('Use --win and/or --mac');

function prepareResources() {
  mkdirSync(resources + '/licenses', { recursive: true });
  for (const lib of [
    'steamworks.js',
    'preact',
    '@vercel/analytics',
    '@fontsource/jersey-10',
    '@fontsource/vt323',
    '@fontsource/pixelify-sans',
  ]) {
    copyFileSync('node_modules/' + lib + '/LICENSE', resources + '/licenses/' + lib.split('/').pop() + '.txt');
  }
  copyFileSync('LICENSE', resources + '/licenses/Mall-Bats-GPL.txt');

  // Use the game's pixel-art caution sign at a whole-number scale.
  const sprite = PNG.sync.read(readFileSync('public/favicon.png'));
  const icon = new PNG({ width: 1024, height: 1024 });
  for (let y = 0; y < 1024; y++)
    for (let x = 0; x < 1024; x++) {
      const u = Math.floor(x / 32),
        v = Math.floor(y / 32);
      const i = (y * 1024 + x) * 4;
      const j = (v * sprite.width + u) * 4;
      if (Math.min(u, 31 - u) + Math.min(v, 31 - v) < 3) continue;
      const bg = [27 + 2 * v, 15 + v, 51 + 2 * v];
      const a = sprite.data[j + 3] / 255;
      for (let c = 0; c < 3; c++) icon.data[i + c] = Math.round(sprite.data[j + c] * a + bg[c] * (1 - a));
      icon.data[i + 3] = 255;
    }
  writeFileSync(resources + '/icon.png', PNG.sync.write(icon));
}

for (const file of readdirSync('dist/assets').filter((f) => f.endsWith('.js'))) {
  if (/__dev:|__devtools:/.test(readFileSync('dist/assets/' + file, 'utf8')))
    throw Error('Development tools found. Use npm run steam:build');
}

// The app carries the packaging inputs that can't be compared directly in the archive.
const inputs = createHash('sha256');
for (const file of ['package.json', 'package-lock.json', 'scripts/steam/build.mjs', 'scripts/steam/entitlements.plist', 'LICENSE'])
  inputs.update(readFileSync(file));
const packagingId = inputs.digest('hex');

function build(target) {
  // macOS would reopen the old process even after replacing the app on disk.
  if (target === 'mac' && execFileSync('ps', ['-axo', 'comm='], { encoding: 'utf8' }).includes(macApp + '/Contents/MacOS/Mall Bats'))
    throw Error('Quit the running Steam build of Mall Bats before rebuilding it.');
  const arch = target === 'win' ? 'x64' : 'universal';
  const excluded = target === 'win' ? '{linux64,osx}' : '{linux64,win64}';
  const config = JSON.parse(readFileSync('package.json')).build;
  config.directories.output = out;
  config.extraMetadata = { packagingId };
  if (target === 'mac') {
    config.mac.x64ArchFiles = '**/steamworksjs.darwin-*.node';
    config.mac.entitlements = resolve('scripts/steam/entitlements.plist');
    config.mac.hardenedRuntime = true;
  }
  config[target].icon = resolve(resources + '/icon.png');
  config.files.push('!node_modules/steamworks.js/dist/' + excluded + '/**', '!**/*.lib');
  config.extraResources = [{ from: resources + '/licenses', to: 'licenses' }];
  const file = resources + '/' + target + '.json';
  writeFileSync(file, JSON.stringify(config, null, 2));
  execFileSync(process.execPath, ['node_modules/electron-builder/cli.js', '--config', file, '--' + target, '--' + arch, '--dir'], {
    stdio: 'inherit',
  });
  if (target === 'mac' && !existsSync(macApp + '/Contents/_CodeSignature/CodeResources')) {
    console.warn('No distribution signature. Applying an ad hoc signature for local testing only.');
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', macApp], { stdio: 'inherit' });
  }
}

// Compare the actual packaged game with the production build, including new and deleted assets.
function verify(target) {
  const dir = depots[target];
  if (!existsSync(dir)) throw Error('Missing depot');
  const files = readdirSync(dir, { recursive: true });
  if (files.some((f) => /steam_appid\.txt$|\.env$/.test(f))) throw Error('Unexpected development file in ' + dir);
  for (const path of target === 'win' ? ['Mall Bats.exe', 'steam_api64.dll'] : ['Mall Bats.app/Contents/MacOS/Mall Bats']) {
    if (!existsSync(dir + '/' + path)) throw Error('Missing ' + path);
  }
  const bindings = target === 'win'
    ? ['steamworksjs.win32-x64-msvc.node']
    : ['steamworksjs.darwin-arm64.node', 'steamworksjs.darwin-x64.node', 'libsteam_api.dylib'];
  for (const binding of bindings) {
    if (!files.some((f) => f.endsWith(binding))) throw Error('Missing Steam native module ' + binding);
  }
  const archive = join(dir, target === 'win' ? 'resources' : 'Mall Bats.app/Contents/Resources', 'app.asar');
  uncache(archive);
  const packed = new Set(listPackage(archive).map((path) => path.slice(1)));
  for (const folder of ['dist', 'electron']) {
    for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
      const path = join(entry.parentPath, entry.name);
      if (!packed.delete(path)) throw Error('Missing ' + path);
      if (entry.isFile() && !extractFile(archive, path).equals(readFileSync(path)))
        throw Error('Out of date: ' + path);
    }
    for (const path of packed) if (path.startsWith(folder + sep)) throw Error('Obsolete ' + path);
  }
  if (JSON.parse(extractFile(archive, 'package.json')).packagingId !== packagingId)
    throw Error('Packaging inputs changed');
  console.log(target + ': matches production');
}

function current(target) {
  try {
    verify(target);
    return true;
  } catch (error) {
    console.error(target + ': ' + error.message);
    return false;
  }
}

if (check) {
  const stale = Object.keys(depots).filter((target) => !current(target));
  if (stale.length) {
    console.error('Rebuild with npm run steam:build -- ' + stale.map((target) => '--' + target).join(' '));
    process.exitCode = 1;
  }
} else if (run) {
  const target = { darwin: 'mac', win32: 'win' }[process.platform];
  if (!target) throw Error('Steam builds support macOS and Windows');
  if (!current(target)) {
    prepareResources();
    build(target);
    verify(target);
  }
  if (target === 'mac') execFileSync('open', [macApp]);
  else spawn(resolve(depots.win, 'Mall Bats.exe'), [], { detached: true, stdio: 'ignore' }).unref();
} else {
  prepareResources();
  if (!options.length) options.push('--win');
  for (const target of Object.keys(depots).filter((key) => options.includes('--' + key))) {
    build(target);
    verify(target);
  }
}
