import { LAYOUT } from '../game/layout';
import { box, ellipse, type Ctx } from './draw';
import { OUTER_H, WALL_H } from './exterior';
import { TH, isoX, isoY } from './iso';
import type { LightMap } from './lighting';

const hall = LAYOUT.rooms[LAYOUT.roomIndex.corridor];
const tubes = [9, 13, 18, 23, 29, 34, 39];
const singleTube = 23;
const workLights = [11, 19, 25, 36];
const litDoors = [10, 32];

// Draw the repeating masonry once, face on. The wall transform supplies the pitch.
function blockwork(height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  c.translate(0, height);
  c.fillStyle = '#b9ada5';
  c.fillRect(0, -height + 1, 32, height - 1);
  c.fillStyle = '#17767a';
  c.fillRect(0, -8, 32, 8);
  c.fillStyle = '#0f4a52';
  c.fillRect(0, -3, 32, 3);
  c.fillStyle = '#262c382b';
  for (let h = 0; h < height; h += 8) {
    c.fillRect(0, -h - 1, 32, 1);
    const joint = h % 16 ? 8 : 0;
    c.fillRect(joint, -h - 8, 1, 8);
    c.fillRect(joint + 16, -h - 8, 1, 8);
  }
  if (height === OUTER_H) {
    for (const top of [-40, -34]) {
      c.fillStyle = '#3d4655';
      c.fillRect(0, top, 32, 4);
      c.fillStyle = '#7e8a96';
      c.fillRect(0, top, 32, 2);
      c.fillStyle = '#cbd3d8';
      c.fillRect(0, top, 32, 1);
      c.fillStyle = '#262c38';
      c.fillRect(4, top - 1, 3, 6);
      c.fillStyle = '#a5afb8';
      c.fillRect(5, top - 1, 1, 4);
    }
  }
  return canvas;
}

const outer = blockwork(OUTER_H);
const inner = blockwork(WALL_H);

export function serviceWall(ctx: Ctx, x: number, y: number, door: boolean, powered: boolean, dim: boolean) {
  const rear = y === 0;
  const panel = rear ? outer : inner;
  ctx.save();
  ctx.transform(1, 0.5, 0, 1, isoX(x, y), isoY(x, y));
  if (dim) ctx.globalAlpha = 0.36;
  ctx.drawImage(panel, 0, -panel.height);
  if (door) {
    const lit = powered && litDoors.includes(x);
    ctx.fillStyle = '#262c38';
    ctx.fillRect(5, -17, 22, 17);
    ctx.fillStyle = '#5a6574';
    ctx.fillRect(7, -16, 18, 16);
    ctx.fillStyle = '#3d4655';
    ctx.fillRect(8, -6, 16, 5);
    ctx.fillStyle = '#cbd3d8';
    ctx.fillRect(20, -8, 4, 1);
    ctx.fillStyle = '#262c38';
    for (let h = 0; h < 3; h++) ctx.fillRect(11, -14 + h * 2, 9, 1);
    if (lit) {
      ctx.fillStyle = '#ffe6a6';
      ctx.fillRect(7, -1, 18, 1);
    }
  }
  ctx.restore();
  if (rear && workLights.includes(x)) workLamp(ctx, x, powered);
  if (!rear && tubes.includes(x)) fluorescent(ctx, x, powered);
}

function workLamp(ctx: Ctx, x: number, powered: boolean) {
  ctx.save();
  ctx.translate(isoX(x + 0.5, 0), isoY(x + 0.5, 0, 44));
  ctx.fillStyle = '#262c38';
  ctx.fillRect(-2, -3, 5, 8);
  ctx.fillRect(-8, -2, 9, 3);
  ctx.fillRect(-9, -1, 3, 7);
  ctx.fillStyle = '#a5afb8';
  ctx.fillRect(-7, -2, 6, 1);
  ctx.fillStyle = '#45101c';
  ctx.fillRect(-11, 3, 7, 5);
  ctx.fillRect(-14, 6, 13, 4);
  ctx.fillRect(-16, 9, 17, 3);
  ctx.fillStyle = '#c4302e';
  ctx.fillRect(-10, 4, 5, 4);
  ctx.fillRect(-13, 7, 10, 2);
  ctx.fillRect(-15, 9, 15, 2);
  ctx.fillStyle = '#ec5b3c';
  ctx.fillRect(-12, 7, 3, 2);
  ellipse(ctx, -7.5, 12, 7.5, 2, powered ? '#ffc93e' : '#3d4655');
  ellipse(ctx, -7.5, 13, 3, 2, powered ? '#fbf6ec' : '#7e8a96');
  ctx.restore();
}

function fluorescent(ctx: Ctx, x: number, powered: boolean) {
  const y = hall.y0;
  // Raise the steel housing clear of the cutaway wall on two upright brackets.
  for (const dx of [0.22, 0.78]) {
    box(ctx, x + dx, y, 0.06, 0.05, 16, '#5a6574', 14);
  }
  box(ctx, x + 0.04, y, 0.92, 0.15, 3, '#5a6574', 29, { top: '#7e8a96', right: '#262c38' });
  ctx.save();
  ctx.transform(1, 0.5, 0, 1, isoX(x, y + 0.15), isoY(x, y + 0.15, 29));
  ctx.fillStyle = '#262c38';
  ctx.fillRect(2, 0, 28, 5);
  ctx.fillStyle = powered ? '#effff6' : '#7e8a96';
  ctx.fillRect(4, 0, 24, 2);
  if (x !== singleTube) ctx.fillRect(4, 3, 24, 2);
  ctx.fillStyle = '#a5afb8';
  ctx.fillRect(2, -3, 28, 1);
  ctx.restore();
}

export function serviceFloor(ctx: Ctx, lamps: number) {
  ctx.save();
  ctx.transform(1, 0.5, -1, 0.5, isoX(0, hall.y0), isoY(0, hall.y0));
  for (const x of tubes) {
    ctx.globalAlpha = (0.04 + 0.11 * lamps) * (x === singleTube ? 0.4 : 1);
    ctx.fillStyle = '#d2fff0';
    const start = x * 32;
    ctx.fillRect(start + 4, 26, 18, 1);
    ctx.fillRect(start + 9, 28, 10, 2);
    ctx.fillRect(start + 21, 28, 6, 1);
  }
  ctx.restore();
}

// Match the cutaway, from the high back wall down to the top of the shop partitions.
const wing = new Path2D();
const farX = hall.x1 + 1;
const frontY = hall.y1 + 1 - WALL_H / TH;
wing.moveTo(isoX(hall.x0, 0), isoY(hall.x0, 0, OUTER_H));
wing.lineTo(isoX(farX, 0), isoY(farX, 0, OUTER_H));
wing.lineTo(isoX(farX, 0), isoY(farX, 0));
wing.lineTo(isoX(farX, frontY), isoY(farX, frontY));
wing.lineTo(isoX(hall.x0, frontY), isoY(hall.x0, frontY));
wing.lineTo(isoX(hall.x0, 0), isoY(hall.x0, 0));
wing.closePath();

export function serviceLights(light: LightMap, lamps: number) {
  const l = light.ctx;
  l.save();
  l.clip(wing);
  for (const x of workLights) {
    light.pool(x + 0.5, 0.23, 0.83, lamps * 0.97, undefined, 35, 0.87);
    light.pool(x + 0.5, 0.43, 2.6, lamps * 0.79, undefined, 24, 0.74);
    light.pool(x + 0.5, 0.48, 2.2, lamps * 0.32, '#ffb054', 19, 0.73);
  }
  for (const x of tubes) {
    const strength = x === singleTube ? lamps * 0.38 : lamps;
    light.pool(x + 0.5, hall.y0 + 0.71, 2.75, strength * 0.89, undefined, 7);
    light.pool(x + 0.5, hall.y0 + 0.82, 2.5, strength * 0.35, '#b5ffe4', 6);
    light.pool(x + 0.5, hall.y0 + 0.15, 1.76, strength, undefined, 26, 0.66);
    light.pool(x + 0.5, hall.y0 + 0.15, 1.24, strength * 0.39, '#d2ffed', 24);
  }
  for (const x of litDoors) {
    light.pool(x + 0.5, hall.y0 + 0.22, 1.26, lamps * 0.65);
    light.pool(x + 0.5, hall.y0 + 0.22, 1.07, lamps * 0.33, '#ffb054');
  }
  l.restore();
}

// A trouble light hooked to the ladder, just under the lip of the hatch.
export function ladderLamp(ctx: Ctx, powered: boolean) {
  const { x, y } = LAYOUT.hatch;
  ctx.save();
  ctx.translate(isoX(x + 0.5, y + 0.5) + 10, isoY(x + 0.5, y + 0.5, 49));
  ctx.fillStyle = '#262c38';
  ctx.fillRect(-5, -17, 2, 10);
  ctx.fillRect(-5, -9, 6, 2);
  ctx.fillRect(-1, -8, 2, 5);
  ctx.fillRect(-4, -5, 8, 11);
  ctx.fillStyle = '#cf781a';
  ctx.fillRect(-3, -5, 6, 2);
  ctx.fillRect(-3, 4, 6, 1);
  ctx.fillStyle = powered ? '#ffc93e' : '#5a6574';
  ctx.fillRect(-3, -3, 6, 7);
  ctx.fillStyle = powered ? '#fbf6ec' : '#7e8a96';
  ctx.fillRect(-2, -2, 3, 5);
  ctx.fillStyle = '#463d48';
  ctx.fillRect(-3, 1, 6, 1);
  ctx.restore();
}

export function hatchGlow(ctx: Ctx, lamps: number, t: number) {
  const { x, y } = LAYOUT.hatch;
  ctx.save();
  ctx.translate(isoX(x + 0.5, y + 0.5), isoY(x + 0.5, y + 0.5));
  const glow = ctx.createRadialGradient(10, 0, 1, 10, 0, 24);
  glow.addColorStop(0, '#ffb13c');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.globalAlpha = 0.28 + lamps * 0.55;
  ctx.fillRect(-14, -24, 48, 48);
  ctx.fillStyle = '#fbf6ec';
  for (let i = 0; i < 5; i++) {
    const rise = (t * 0.006 + i * 0.2) % 1;
    ctx.globalAlpha = lamps * Math.sin(rise * Math.PI) * 0.8;
    ctx.fillRect(Math.round(8 + 6 * Math.sin(t * 0.04 + i * 8)), -Math.round(rise * 22), 1, 1);
  }
  ctx.restore();
}
