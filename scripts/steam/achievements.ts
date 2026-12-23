// Run with Bun. API names must match the game's unlock calls exactly.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { ACHIEVEMENTS } from '../../src/game/ops';

const out = 'release/steam/achievements';
mkdirSync(out, { recursive: true });
const rows = [['API Name', 'Display Name', 'Description', 'Set By', 'Hidden', 'Unlocked PNG', 'Locked PNG']];
for (const [id, info] of Object.entries(ACHIEVEMENTS)) {
  const floor = id === 'WALL_TO_WALL' ? 'deck' : id === 'SHOES_OFF' ? 'carpet' : null;
  const sprite = PNG.sync.read(readFileSync('src/assets/' + (floor ? 'sprites/floor.' + floor : 'badges/' + id) + '.png'));
  for (const locked of [false, true]) {
    const image = new PNG({ width: 256, height: 256 });
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const u = Math.floor(x / 8),
          v = Math.floor(y / 8);
        const i = (y * 256 + x) * 4;
        const tileX = (u - 15.5) / 28 + (v - 15.5) / 16 + 0.5;
        const tileY = (v - 15.5) / 16 - (u - 15.5) / 28 + 0.5;
        const sx = floor ? Math.floor(tileX * sprite.width) : u;
        const sy = floor ? Math.floor(tileY * sprite.height) : v;
        const j = (sy * sprite.width + sx) * 4;
        const a = sx >= 0 && sy >= 0 && sx < sprite.width && sy < sprite.height ? sprite.data[j + 3] / 255 : 0;
        const bg = [28 + v, 17 + v / 2, 49 + v];
        for (let c = 0; c < 3; c++) image.data[i + c] = a ? sprite.data[j + c] * a + bg[c] * (1 - a) : bg[c];
        if (locked) {
          const g = Math.round((image.data[i] * 0.3 + image.data[i + 1] * 0.6 + image.data[i + 2] * 0.1) * 0.62);
          image.data[i] = g;
          image.data[i + 1] = g;
          image.data[i + 2] = g + 8;
        }
        image.data[i + 3] = 255;
      }
    writeFileSync(out + '/' + id + (locked ? '-locked' : '') + '.png', PNG.sync.write(image));
  }
  rows.push([id, info.name, info.desc, 'Client', id === 'GARY' ? 'Yes' : 'No', id + '.png', id + '-locked.png']);
}
writeFileSync(
  out + '/Achievements.csv',
  rows.map((r) => r.map((v) => '"' + v.replaceAll('"', '""') + '"').join(',')).join('\r\n') + '\r\n',
);
