import { LAYOUT } from '../game/layout';
import type { GameState } from '../game/state';
import { lightsOutForGood } from '../game/lastShift';
import { ellipse, type Ctx } from './draw';
import { isoX, isoY } from './iso';
import type { LightMap } from './lighting';
import { spill } from './shopLights';

const video = LAYOUT.roomIndex.blockbusted;
const videoWall = LAYOUT.rooms[video].x0;
const posterRows = [20, 21];
const dock = LAYOUT.rooms[LAYOUT.roomIndex.dock];
const entrance = LAYOUT.rooms[LAYOUT.roomIndex.entrance];
const doorX = (entrance.x0 + entrance.x1 + 1) / 2;
const doorY = entrance.y1 + 1;

const steel = '#262c38';
const ivory = '#fff6d0';

function videoStore(s: GameState) {
  const room = s.rooms[video];
  return !room.vacant && !room.tenant && !room.popup;
}

// Two original one-sheets, a western and a skyline. The mounts follow the
// shared wall so they disappear when the shop changes hands.
function poster(ctx: Ctx, row: number, lit: boolean) {
  const sunset = row === posterRows[0];
  const x = videoWall + 0.05, y = row - 0.15;
  ctx.save();
  ctx.transform(1, -0.5, 0, 1, isoX(x, y), isoY(x, y));
  ctx.fillStyle = steel;
  ctx.fillRect(-15, -42, 30, 42);
  ctx.fillStyle = lit ? ivory : '#7e8a96';
  ctx.fillRect(-13, -40, 26, 37);
  ctx.fillStyle = sunset ? '#841a2c' : '#111a3a';
  ctx.fillRect(-12, -39, 24, 35);
  ctx.fillStyle = sunset ? '#ec5b3c' : '#3f5878';
  ctx.fillRect(-12, -32, 24, 15);
  ctx.fillStyle = sunset ? '#ff9f1c' : '#5a7a9e';
  ctx.fillRect(-12, -29, 24, 8);
  ellipse(ctx, sunset ? -3 : 4, -26, 6, 6, sunset ? '#ffe6a1' : '#cbd3d8');
  if (sunset) {
    ctx.fillStyle = '#5b3924';
    for (let i = -12; i < 12; i++) {
      const h = Math.floor(5 + 3 * Math.cos(i * 0.4) + 2 * Math.sin(i));
      ctx.fillRect(i, -14 - h, 1, h);
    }
    ctx.fillStyle = '#45101c';
    ctx.fillRect(-12, -16, 24, 12);
    ctx.fillStyle = '#1b1622';
    ctx.fillRect(1, -19, 1, 8);
    ctx.fillRect(-2, -20, 7, 4);
    ctx.fillRect(0, -23, 3, 3);
  } else {
    for (let i = -12; i <= 9; i += 3) {
      const h = Math.floor(7 + 4 * Math.cos(i * 0.48));
      ctx.fillStyle = '#111a3a';
      ctx.fillRect(i, -12 - h, 3, h);
      ctx.fillStyle = '#ffc93e';
      ctx.fillRect(i, -10 - h, 1, 1);
    }
    ctx.fillStyle = '#111a3a';
    ctx.fillRect(-12, -13, 24, 9);
  }
  ctx.fillStyle = ivory;
  ctx.fillRect(-9, -37, 18, 2);
  ctx.fillRect(-6, -34, 12, 1);
  ctx.fillStyle = '#d6cabc';
  ctx.fillRect(-9, -9, 18, 1);
  ctx.fillRect(-6, -7, 12, 1);
  ctx.restore();
}

function shutter(ctx: Ctx, powered: boolean) {
  ctx.save();
  ctx.transform(-1, 0.5, 0, 1, isoX(dock.x0, 1), isoY(dock.x0, 1));
  ctx.fillStyle = steel;
  ctx.fillRect(-31, -36, 62, 36);
  ctx.fillStyle = '#5a6574';
  ctx.fillRect(-29, -34, 58, 33);
  ctx.fillStyle = '#3d4655';
  for (let h = -32; h < 0; h += 4) ctx.fillRect(-29, h, 58, 1);
  ctx.fillStyle = '#1b1622';
  ctx.fillRect(-32, -37, 64, 5);
  ctx.fillRect(-10, -44, 20, 8);
  ctx.fillStyle = '#a5afb8';
  ctx.fillRect(-32, -37, 64, 1);
  ctx.fillStyle = powered ? '#ff9f1c' : '#5a6574';
  ctx.fillRect(-9, -41, 18, 5);
  ctx.fillStyle = powered ? ivory : '#7e8a96';
  ctx.fillRect(-7, -40, 14, 2);
  // Stripes on the jambs leave the truck lane visibly clear.
  ctx.fillStyle = '#ffc93e';
  for (const dx of [-31, 28]) for (let h = -18; h < 0; h += 7) ctx.fillRect(dx, h, 3, 4);
  ctx.restore();
}

export function wallDetails(ctx: Ctx, s: GameState, x: number, y: number, powered: boolean) {
  if (x === dock.x0 && y === 1) shutter(ctx, powered);
  if (x === videoWall && posterRows.includes(y) && videoStore(s)) poster(ctx, y, powered && !lightsOutForGood(s, video));
}

// Small incandescent bulbs in evergreen swags. No extra floor illumination.
const entryTrim = { x: doorX, y: doorY, z: 47, width: 126 };
const dinerTrim = { x: 45.5, y: 4, z: 45, width: 90 };
type Trim = typeof entryTrim;

const sag = (i: number, width: number) => Math.round(5 * Math.abs(Math.sin(i / width * Math.PI * 3)));

function garland(ctx: Ctx, width: number, top: number, powered: boolean) {
  for (let i = 0; i < width; i += 2) {
    const x = i - width / 2;
    const y = top + sag(i, width);
    ctx.fillStyle = '#163824';
    ctx.fillRect(x, y - 2, 3, 4);
    ctx.fillStyle = '#286a3b';
    ctx.fillRect(x, y - 2, 1, 2);
  }
  for (let i = 4; i < width; i += 8) {
    const x = i - width / 2;
    const y = top + sag(i, width);
    ctx.fillStyle = powered ? '#ff9f1c85' : steel;
    ctx.fillRect(x - 1, y - 1, 5, 5);
    ctx.fillStyle = powered ? '#ffc93e' : '#7e8a96';
    ctx.fillRect(x, y, 3, 3);
    ctx.fillStyle = powered ? ivory : '#9a8f8f';
    ctx.fillRect(x, y, 2, 2);
  }
  for (const x of [-width / 2, -width / 6, width / 6, width / 2]) {
    ctx.fillStyle = '#841a2c';
    ctx.fillRect(x - 4, top - 2, 8, 4);
    ctx.fillRect(x - 2, top, 4, 4);
    ctx.fillStyle = '#ec5b3c';
    ctx.fillRect(x - 3, top - 2, 2, 2);
    ctx.fillRect(x + 1, top - 2, 2, 2);
  }
}

function revealBulbs(ctx: Ctx, trim: Trim, strength: number) {
  const { x, y, z, width } = trim;
  ctx.save();
  ctx.transform(1, 0.5, 0, 1, isoX(x, y), isoY(x, y, z));
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000000';
  ctx.globalAlpha = 0.9 * strength;
  for (let i = 4; i < width; i += 8) {
    const drop = sag(i, width);
    ctx.fillRect(i - width / 2 - 2, drop - 2, 7, 7);
  }
  ctx.restore();
}

export function restaurantGarland(ctx: Ctx, powered: boolean) {
  const { x, y, z, width } = dinerTrim;
  ctx.save();
  ctx.transform(1, 0.5, 0, 1, isoX(x, y), isoY(x, y, z));
  garland(ctx, width, 0, powered);
  ctx.restore();
}

export function entryMat(ctx: Ctx) {
  ctx.save();
  ctx.transform(1, 0.5, -1, 0.5, isoX(doorX, doorY - 1.2), isoY(doorX, doorY - 1.2));
  ctx.fillStyle = steel;
  ctx.fillRect(-52, -21, 104, 47);
  ctx.fillStyle = '#2d525b';
  ctx.fillRect(-50, -19, 100, 43);
  ctx.fillStyle = '#203f4d';
  for (let j = -17; j < 24; j += 4) ctx.fillRect(-50, j, 100, 2);
  ctx.fillStyle = '#b7b48d';
  ctx.fillRect(-43, -13, 86, 1);
  ctx.fillRect(-43, 16, 86, 1);
  ctx.restore();
}

function doorOpening(s: GameState) {
  let nearest = 2;
  for (const agents of [s.npcs, s.crew]) {
    for (const a of agents) {
      if (a.layer !== 0 || a.state === 'away') continue;
      nearest = Math.min(nearest, Math.max(Math.abs(a.y - doorY), Math.abs(a.x - doorX) - 1.6));
    }
  }
  return Math.max(0, Math.min(1, (1.8 - nearest) / 1.1));
}

export function southDoors(ctx: Ctx, s: GameState, powered: boolean, festive: boolean) {
  const open = doorOpening(s);
  // All four entrance tiles are walkable. The two leaves on each side
  // telescope into a narrow stack at the outer jamb.
  const gap = Math.round(open * 56);
  const seam = Math.round(31 + open * 27);
  ctx.save();
  ctx.transform(1, 0.5, 0, 1, isoX(doorX, doorY), isoY(doorX, doorY));
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.globalAlpha = 1 - open * 0.45;
    ctx.fillStyle = '#84bbc23b';
    ctx.fillRect(gap, -33, 64 - gap, 33);
    ctx.fillStyle = '#8a9a96';
    ctx.fillRect(gap, -13, 64 - gap, 2);
    ctx.fillStyle = '#166165';
    ctx.fillRect(gap, -16, 64 - gap, 3);
    for (const dx of [gap, seam, 61]) {
      ctx.fillStyle = '#243643';
      ctx.fillRect(dx, -35, 3, 35);
      ctx.fillStyle = '#a5afb8';
      ctx.fillRect(dx, -34, 1, 32);
    }
    ctx.strokeStyle = '#edffff75';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (open < 0.75) {
      for (const dx of [gap + 5, seam + 5]) {
        ctx.moveTo(dx, -29);
        ctx.lineTo(dx + 5, -20);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1 - open * 0.79;
  ctx.fillStyle = '#1f333e';
  ctx.fillRect(-66, -43, 132, 11);
  ctx.fillStyle = '#17767a';
  ctx.fillRect(-66, -42, 132, 6);
  ctx.fillStyle = '#c6d5ce';
  ctx.fillRect(-66, -42, 132, 1);
  for (const dx of [-48, 16]) {
    ctx.fillStyle = '#5a6574';
    ctx.fillRect(dx - 1, -36, 34, 5);
    ctx.fillStyle = powered ? ivory : '#7e8a96';
    ctx.fillRect(dx, -35, 32, 3);
  }
  ctx.fillStyle = steel;
  ctx.fillRect(-4, -36, 8, 5);
  if (festive) garland(ctx, entryTrim.width, -entryTrim.z, powered);
  ctx.restore();
}

export function landmarkLights(light: LightMap, s: GameState, lamps: number, festive: boolean) {
  if (festive) {
    revealBulbs(light.ctx, entryTrim, lamps * (1 - doorOpening(s)));
    const diner = s.rooms[LAYOUT.roomIndex.dillmans];
    if (!diner.vacant && !diner.popup) revealBulbs(light.ctx, dinerTrim, lamps);
  }
  for (const x of [doorX - 1, doorX + 1]) {
    spill(light, lamps, x, doorY, 31, 2.12, '#ffdc96', 0.77, 0.2);
    spill(light, lamps, x, doorY - 0.2, 2, 2.15, '#ffd58e', 0.64, 0.18);
  }
  spill(light, lamps, dock.x0 + 0.12, 1, 36, 2.08, '#ffa642', 0.92, 0.37, 0.9);
  spill(light, lamps, dock.x0 + 1.5, 1.2, 2, 3, '#ffa649', 0.72, 0.23);
  if (!videoStore(s) || lightsOutForGood(s, video)) return;
  for (const row of posterRows) {
    const sunset = row === posterRows[0];
    spill(light, lamps, videoWall + 0.05, row - 0.15, 24, 1.13, sunset ? '#ffb169' : '#85b8ff', 0.94, 0.14, 0.98);
    spill(light, lamps, videoWall + 0.55, row - 0.15, 2, 1.38, sunset ? '#ff964b' : '#729bff', 0.32, 0.13);
  }
}
