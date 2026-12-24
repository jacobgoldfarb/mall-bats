// Package installed game files, never an installer. Keep the test ID out of every depot.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PNG } from 'pngjs';

const root = 'release/steam';
const out = root + '/depots';
const resources = 'release/steam-resources';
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
for (const file of readdirSync('dist/assets').filter((f) => f.endsWith('.js'))) {
  if (/__dev:|__devtools:/.test(readFileSync('dist/assets/' + file, 'utf8')))
    throw Error('Development tools found. Use npm run steam:build');
}
const options = process.argv.slice(2);
const mac = options.includes('--mac');
if (options.some((o) => o !== '--mac' && o !== '--win')) throw Error('Use --win and/or --mac');
function build(platform, arch) {
  const target = platform === 'win' ? 'win' : 'mac';
  const excluded = target === 'win' ? '{linux64,osx}' : '{linux64,win64}';
  const config = JSON.parse(readFileSync('package.json')).build;
  config.directories.output = out;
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
  execFileSync('node_modules/.bin/electron-builder', ['--config', file, '--' + target, '--' + arch, '--dir'], {
    stdio: 'inherit',
  });
  const dir = out + (target === 'win' ? '/win-unpacked' : '/mac-universal');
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
}
if (!mac || options.includes('--win')) build('win', 'x64');
if (mac) build('mac', 'universal');
