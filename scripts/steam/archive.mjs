// Run after building both depots on macOS. Never update ZIPs in place: deleted assets would survive.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve('release/steam');
const staging = mkdtempSync(root + '/.archives-');
const win = 'Mall-Bats-Windows-x64.zip';
const mac = 'Mall-Bats-macOS-Universal-TEST.zip';
const web = 'mall-bats-web.zip';
const sums = 'SHA256SUMS.txt';

function archive(folder, name) {
  console.log('Packing ' + name);
  execFileSync('zip', ['-qry', staging + '/' + name, '.', '-x', '*.DS_Store', '*/._*', '._*'], { cwd: folder });
  execFileSync('unzip', ['-tq', staging + '/' + name], { stdio: 'inherit' });
}

try {
  archive('dist', web);
  archive(root + '/depots/win-unpacked', win);
  archive(root + '/depots/mac-universal', mac);

  const checksums = [];
  const store = 'Mall-Bats-Steam-Store.zip';
  for (const name of [store, win, mac]) {
    const file = (name === store ? root : staging) + '/' + name;
    if (name === store && !existsSync(file)) continue;
    const hash = createHash('sha256');
    for await (const data of createReadStream(file)) hash.update(data);
    checksums.push(hash.digest('hex') + '  ' + name);
  }
  writeFileSync(staging + '/' + sums, checksums.join('\n') + '\n');
  renameSync(staging + '/' + web, resolve('release', web));
  for (const name of [win, mac, sums]) renameSync(staging + '/' + name, root + '/' + name);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
