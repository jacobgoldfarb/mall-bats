import type { BuildId } from '../game/defs';

type Paint = (ctx: CanvasRenderingContext2D, sprite: CanvasImageSource) => void;

// The cabinet, screen and crate stay in register when the controller arrives.
function plainTV(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(33, 29, 7, 15);
  for (let x = 23; x < 33; x++) {
    const bottom = 38 - Math.floor((x - 23) / 2);
    ctx.clearRect(x, bottom, 1, 44 - bottom);
    ctx.fillStyle = '#e1a87d';
    ctx.fillRect(x, bottom - 4, 1, 3);
    ctx.fillStyle = '#80532f';
    ctx.fillRect(x, bottom - 1, 1, 1);
  }
}

function secondJoystick(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#1b1622';
  ctx.fillRect(15, 42, 6, 2);
  ctx.fillRect(17, 37, 2, 6);
  ctx.fillStyle = '#cbd3d8';
  ctx.fillRect(17, 38, 1, 4);
  ctx.fillStyle = '#3f5878';
  ctx.fillRect(16, 36, 4, 4);
  ctx.fillStyle = '#2bfff0';
  ctx.fillRect(16, 35, 3, 4);
  ctx.fillRect(15, 36, 5, 2);
  ctx.fillStyle = '#fbf6ec';
  ctx.fillRect(16, 36, 2, 1);
}

function carbonFilter(ctx: CanvasRenderingContext2D) {
  for (let x = 0; x < 11; x++) {
    const y = 5 + Math.floor(x / 2);
    ctx.fillStyle = '#262c38';
    ctx.fillRect(x, y, 1, 11);
    ctx.fillStyle = '#5a6574';
    ctx.fillRect(x, y, 1, 1);
    if (x % 2) ctx.fillRect(x, y + 2, 1, 7);
  }
  ctx.fillStyle = '#5ccfc2';
  ctx.fillRect(1, 8, 3, 2);
  ctx.fillRect(7, 16, 3, 2);
}

function stackedCrates(ctx: CanvasRenderingContext2D, sprite: CanvasImageSource) {
  ctx.drawImage(sprite, 0, 0);
}

function doubleBurner(ctx: CanvasRenderingContext2D, sprite: CanvasImageSource) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(sprite, 16, 0);
  ctx.drawImage(sprite, 0, 8);
}

function modem(ctx: CanvasRenderingContext2D) {
  for (let x = 0; x < 12; x++) {
    const y = 2 + Math.floor(x / 2);
    ctx.fillStyle = '#262c38';
    ctx.fillRect(x + 9, y, 1, 4);
    ctx.fillStyle = '#5a6574';
    ctx.fillRect(x + 9, y - 1, 1, 2);
    if (x % 2 && x < 9) {
      ctx.fillStyle = '#7bc95b';
      ctx.fillRect(x + 9, y + 2, 1, 1);
    }
  }
}

export const upgradeArt: Record<string, { base: BuildId; front: Paint; rear?: Paint; extraWidth?: number; extraHeight?: number }> = {
  'build.crate.upgraded': { base: 'crate', front: stackedCrates, rear: stackedCrates, extraHeight: 14 },
  'build.hot_plate.upgraded': { base: 'hot_plate', front: doubleBurner, rear: doubleBurner, extraWidth: 16, extraHeight: 8 },
  'build.pc.upgraded': { base: 'pc', front: modem, rear: modem },
  'build.crt': { base: 'tv', front: plainTV },
  'build.arcade.upgraded': { base: 'arcade', front: secondJoystick },
  'build.fan.upgraded': { base: 'fan', front: carbonFilter, rear: carbonFilter },
};

export function furnitureArt(type: BuildId, upgraded?: boolean) {
  const id = 'build.' + type;
  return upgraded && upgradeArt[id + '.upgraded'] ? id + '.upgraded' : id;
}
