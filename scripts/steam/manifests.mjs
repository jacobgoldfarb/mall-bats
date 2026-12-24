// Local generation only. Never log in, upload, or publish a branch.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const release = args.at(-1) === '--upload-config';
if (release) args.pop();
if (
  args.length !== 3
  || new Set(args).size !== 3
  || args.some((value) => !/^[1-9]\d*$/.test(value) || Number(value) > 4294967295 || value === '480')
) {
  throw Error(
    'Supply three distinct real Steamworks IDs: node scripts/steam/manifests.mjs APP_ID WINDOWS_DEPOT_ID MAC_DEPOT_ID [--upload-config]',
  );
}
const [app, win, mac] = args;
// Check both depots before writing even the first VDF.
execFileSync('npm', ['run', 'steam:check'], { stdio: 'inherit', shell: process.platform === 'win32' });
const dir = resolve('release/steam/steampipe');
mkdirSync(dir + '/output', { recursive: true });
for (const [id, folder, launch] of [
  [win, 'win-unpacked', 'Mall Bats.exe'],
  [mac, 'mac-universal', 'Mall Bats.app'],
]) {
  const path = resolve('release/steam/depots', folder);
  if (!existsSync(path + '/' + launch)) throw Error('Missing ' + launch);
  const root = path.replaceAll('\\', '/');
  if (/["\r\n]/.test(root)) throw Error('Unsupported characters in depot path');
  writeFileSync(
    dir + '/depot_' + id + '.vdf',
    `"DepotBuild"
{
  "DepotID" "${id}"
  "ContentRoot" "${root}"
  "FileMapping"
  {
    "LocalPath" "*"
    "DepotPath" "."
    "Recursive" "1"
  }
  "FileExclusion" "steam_appid.txt"
  "FileExclusion" ".DS_Store"
  "FileExclusion" "._*"
}
`,
  );
}
const file = dir + '/app_' + app + (release ? '_upload' : '_preview') + '.vdf';
writeFileSync(
  file,
  `"AppBuild"
{
  "AppID" "${app}"
  "Desc" "Mall Bats Windows x64 and macOS Universal"
  "Preview" "${release ? 0 : 1}"
  "BuildOutput" "./output/"
  "Depots"
  {
    "${win}" "depot_${win}.vdf"
    "${mac}" "depot_${mac}.vdf"
  }
}
`,
);
console.log('Wrote ' + file);
