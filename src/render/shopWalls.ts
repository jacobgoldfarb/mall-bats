import { LAYOUT } from '../game/layout';
import type { GameState } from '../game/state';
import { originalStoreOpen } from '../game/world';
import type { Ctx } from './draw';
import { OUTER_H, WALL_H } from './exterior';
import { isoX, isoY, TH, TW } from './iso';

export const FRONT_H = 7;
const width = TW / 2;
const cream = '#f3e8c7';
const teal = '#276a6b';
const brass = '#b8955e';
const navy = '#273952';

type Rect = (x: number, y: number, w: number, h: number, color: string) => void;
type Band = (top: number, h: number, color: string) => void;

// Paint one tile face-on, with the floor at y = 0. Both wall directions
// share the same panels so lettering and symbols stay the right way round.
function panel(height: number, paint: (rect: Rect, band: Band) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const rect: Rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, height + y, w, h);
  };
  paint(rect, (top, h, color) => rect(0, -top, width, h, color));
  return canvas;
}

export function drawPanel(ctx: Ctx, x: number, y: number, dir: 'N' | 'W', image: HTMLCanvasElement) {
  const west = dir === 'W';
  ctx.save();
  ctx.transform(1, west ? -0.5 : 0.5, 0, 1, isoX(x, y) - (west ? width : 0), isoY(x, y) + (west ? TH / 2 : 0));
  ctx.drawImage(image, 0, -image.height);
  ctx.restore();
}

export const glazing = [7, 15].map((start) => panel(28, (rect, band) => {
  band(28, 3, '#5a6574');
  band(28, 1, '#b3bfbe');
  band(25, 21, '#a2d2eb42');
  band(5, 5, '#665e58');
  band(5, 1, '#d8c9a4');
  band(1, 1, '#36313a');
  rect(0, -27, 2, 26, '#585862');
  rect(1, -26, 1, 22, '#a4afaf');
  rect(31, -27, 1, 26, '#636268');
  for (let j = 0; j < 11; j++) {
    const x = start + Math.floor(j / 2);
    rect(x, -23 + j, 2, 1, '#ebffff91');
    rect(x + 4, -23 + j, 1, 1, '#ebffff74');
  }
}));

function gateFrame(closed: boolean) {
  return panel(34, (rect, band) => {
    band(34, 1, '#ffffff60');
    band(29, 1, '#201922a8');
    rect(0, -28, 2, 28, '#4a4650');
    rect(1, -28, 1, 27, '#9c9181');
    rect(30, -28, 2, 28, '#534e50');
    if (!closed) return;
    band(3, 3, '#5a5963');
    band(3, 1, '#928f90');
    rect(13, -4, 6, 3, '#3d3941');
  });
}

export const closedGate = gateFrame(true);
export const openGate = gateFrame(false);

export const staffDoor = panel(17, (rect) => {
  rect(5, -17, 22, 17, '#3f3942');
  rect(6, -16, 20, 16, '#a99c8c');
  rect(22, -10, 2, 5, '#2f3238');
  rect(21, -9, 3, 1, '#e2c798');
  rect(8, -3, 16, 2, '#776f6d');
  rect(13, -13, 6, 3, '#a22f38');
  rect(14, -12, 4, 1, '#efc8a4');
});

const concrete = [0, 1, 2, 3].map((variant) => panel(FRONT_H, (rect, band) => {
  band(FRONT_H, FRONT_H, '#978675');
  band(7, 1, '#f1dec0');
  band(6, 1, '#6c625e');
  band(1, 1, '#544b49');
  rect(0, -6, 1, 6, '#6a5f58');
  rect(1, -5, 1, 4, '#b8ab98');
  for (let i = 0; i < 4; i++) rect(3 + variant + i * 7, -2 - (variant + i) % 3, 1, 1, '#64534d85');
}));
const entryTrim = panel(FRONT_H, (_, band) => {
  band(7, 1, '#f1dec0');
  band(6, 5, '#246365');
  band(6, 1, '#74a298');
  band(1, 1, '#544b49');
});

function lakePrint(rect: Rect, sunset: boolean) {
  const x = sunset ? 9 : 4;
  const w = sunset ? 21 : 24;
  rect(x, -36, w, 19, '#604438');
  rect(x + 1, -35, w - 2, 17, '#cead72');
  rect(x + 2, -34, w - 4, 15, cream);
  rect(x + 3, -33, w - 6, 13, sunset ? '#d89b76' : '#72949a');
  rect(x + 3, -25, w - 6, 5, '#376575');
  rect(x + 5, -31, 3, 3, '#f5d9a0');
  for (let i = 0; i < w - 6; i++) rect(x + 3 + i, -27 + Math.floor(Math.cos(i * 0.64)), 1, 3, '#324550');
  for (let j = 0; j < 4; j++) rect(x + w - 7 - j, -31 + j * 2, 1 + j * 2, 2, '#243a38');
  rect(x + w - 7, -23, 1, 2, '#243a38');
}

function catalogue(rect: Rect) {
  rect(6, -34, 20, 18, navy);
  rect(7, -33, 18, 16, cream);
  const swatches = ['#8b4e3d', '#568088', '#83818b'];
  for (let j = 0; j < swatches.length; j++) {
    rect(8, -32 + j * 5, 6, 4, swatches[j]);
    rect(15, -31 + j * 5, 8, 1, '#675e5f');
    rect(15, -29 + j * 5, 5, 1, '#8e8580');
  }
}

function searsWall(home: boolean, picture?: (rect: Rect) => void) {
  return panel(OUTER_H, (rect, band) => {
    band(OUTER_H, OUTER_H, home ? '#c2b19b' : '#bcc2c5');
    band(46, 2, navy);
    band(44, 1, brass);
    band(43, 1, '#f3e3c8');
    for (const i of [0, 16]) {
      rect(i, -42, 1, 34, '#4b3c343a');
      rect(i + 1, -42, 1, 34, '#fffbdf45');
    }
    if (!home) {
      for (let j = 12; j < 44; j += 4) band(j, 1, '#514e601b');
    }
    band(12, 12, home ? '#845543' : '#596574');
    band(12, 1, brass);
    band(11, 1, '#4f3e37');
    band(2, 2, '#393239');
    for (let i = 0; i < width; i += 8) {
      rect(i, -10, 1, 8, '#15132248');
      rect(i + 1, -10, 1, 7, '#f4ddbc27');
    }
    picture?.(rect);
  });
}

const wood = searsWall(true);
const slats = searsWall(false);
const searsDisplays = new Map([
  [13, searsWall(false, catalogue)],
  [14, searsWall(true, (rect) => lakePrint(rect, true))],
  [21, searsWall(true, (rect) => lakePrint(rect, false))],
]);

function tileWall(stripe: string, hall: boolean, phone = false) {
  return panel(WALL_H, (rect, band) => {
    band(WALL_H, WALL_H, hall ? '#d4cdb9' : '#e0d3bf');
    for (let j = 4; j < WALL_H; j += 4) band(j, 1, '#86746955');
    for (let i = 0; i < width; i += 4) rect(i, -WALL_H, 1, WALL_H, '#86746940');
    band(17, 2, stripe);
    band(18, 1, '#f6f0d5');
    band(4, 4, hall ? teal : '#5f5957');
    band(1, 1, '#38343c');
    if (!phone) return;
    rect(5, -17, 22, 14, teal);
    rect(6, -16, 20, 12, '#184f55');
    rect(10, -14, 12, 2, cream);
    rect(9, -13, 4, 3, cream);
    rect(19, -13, 4, 3, cream);
    rect(13, -11, 6, 4, cream);
    rect(12, -9, 8, 3, cream);
    rect(15, -10, 2, 2, teal);
  });
}

const hallTile = tileWall(teal, true);
const phoneTile = tileWall(teal, true, true);
const kitchens = LAYOUT.rooms.map((r) => r.kind === 'food' ? tileWall(r.accent, false) : undefined);

const arcade = [1, 4, 7].map((seed) => panel(WALL_H, (rect, band) => {
  band(WALL_H, WALL_H, '#302452');
  band(18, 1, '#686199');
  band(4, 4, '#191733');
  for (let i = 0; i < width; i++) {
    const rise = Math.round(Math.abs(i - 16) * 0.5);
    rect(i, -6 - rise, 1, 2, '#825588');
    rect(i, -9 - rise, 1, 1, '#576491');
  }
  for (const i of [4, 12, 20, 29]) rect(i, -5 - (seed * i) % 11, 1, 1, '#d3b7be');
}));

function zellersWall(special: boolean) {
  return panel(WALL_H, (rect, band) => {
    band(WALL_H, WALL_H, '#e1d4bf');
    band(18, 1, '#eddcc2');
    band(16, 3, '#a6323a');
    band(12, 1, '#ce9270');
    band(3, 3, '#685b5a');
    for (let i = 0; i < width; i += 8) rect(i, -11, 1, 8, '#734f482a');
    if (!special) return;
    rect(7, -16, 18, 12, '#8f252d');
    rect(8, -15, 16, 10, '#bb2f37');
    rect(10, -13, 5, 6, cream);
    rect(16, -13, 6, 2, cream);
    rect(16, -10, 4, 1, cream);
  });
}

// A strip of unfaded paint, two fixing holes and the torn end of a foam mounting pad.
const strippedWall = [false, true].map((scar) => panel(WALL_H, (rect, band) => {
  band(WALL_H, WALL_H, '#ab9d8d');
  band(3, 3, '#685b5a');
  band(3, 1, '#887a70');
  if (!scar) return;
  rect(3, -16, 26, 9, '#c7baa8');
  rect(3, -7, 26, 1, '#988877');
  for (const x of [5, 25]) {
    rect(x, -13, 2, 2, '#e0d2c0');
    rect(x, -14, 2, 2, '#6e625f');
  }
  rect(18, -10, 5, 2, '#e1d6c3');
  rect(21, -8, 2, 2, '#918279');
}));

const redStripe = zellersWall(false);
const specials = zellersWall(true);
const rooms = LAYOUT.roomIndex;
const entrance = LAYOUT.rooms[rooms.entrance];

export function wallFinish(s: GameState, x: number, y: number, dir: 'N' | 'W', here: number, other: number, height: number) {
  if (height === FRONT_H && here === rooms.outside && dir === 'N') {
    if (x === entrance.x0 - 2 || x === entrance.x1 + 2) return entryTrim;
    return concrete[x % concrete.length];
  }
  if (height === OUTER_H && here === rooms.searz) {
    if (dir === 'N') return slats;
    const material = y >= 14 ? wood : slats;
    return originalStoreOpen(s, here) ? searsDisplays.get(y) ?? material : material;
  }
  if (height !== WALL_H) return;
  if (s.rooms[here]?.vacant && !s.rooms[here].popup) {
    const r = LAYOUT.rooms[here];
    const centre = dir === 'N' ? x === Math.floor((r.x0 + r.x1) / 2) : y === Math.floor((r.y0 + r.y1) / 2);
    return strippedWall[centre ? 1 : 0];
  }
  if (here === rooms.hall || other === rooms.hall) {
    return here === rooms.hall && dir === 'W' && y === 6 ? phoneTile : hallTile;
  }
  if (!originalStoreOpen(s, here)) return;
  if (here === rooms.funzone) return arcade[(x + y) % arcade.length];
  if (here === rooms.dillmans) return dir === 'W' && (y === 8 || y === 18) ? specials : redStripe;
  return kitchens[here];
}
