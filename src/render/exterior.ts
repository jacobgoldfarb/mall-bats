import { H, LAYOUT, W } from '../game/layout';
import { hash2 } from '../game/rng';
import { dayOf, minuteOfDay } from '../game/time';
import { stormClock, type Weather } from '../game/weather';
import type { Daylight } from './daylight';
import { drawPropSprite, propSprite } from './sprites';
import { diamondPath, facePath, type Ctx } from './draw';
import { isoX, isoY, mix, rgba } from './iso';

const dock = LAYOUT.rooms[LAYOUT.roomIndex.dock];
const westWing = LAYOUT.rooms[LAYOUT.roomIndex.searz];
export const OUTER_H = 46;
export const WALL_H = 18;
export const vergeExtent = { rear: 6.55, side: 2 };

export function asphaltTint(sky: Daylight) {
  return rgba(mix(sky.glass, '#c9d5da', sky.sunlight), 0.31 * sky.sunlight + 0.06 * sky.skylight);
}

export function cloudCover(sky: Daylight, w: Weather, t: number, effects: boolean) {
  const cloud = w.cloud * (0.92 + Math.sin(t / 85) * 0.08);
  const flash = effects ? w.storm * Math.max(0, 1 - stormClock(t) / 8) : 0;
  sky.beam *= 1 - cloud;
  sky.sunlight *= 1 - cloud * 0.8;
  sky.depth = Math.max(0, sky.depth + 0.23 * cloud * (1 - sky.lamps) - flash * 0.18);
  sky.sun = mix(sky.sun, '#60708a', cloud * (1 - sky.lamps * 0.85));
  sky.glass = mix(sky.glass, '#a5bed9', cloud);
}

function snowCover(time: number, w: Weather) {
  return Math.min(0.92, Math.max(0, (dayOf(time) - 55) / 36) + 0.48 * w.snow);
}

function patch(ctx: Ctx, color: string, x: number, y: number, w: number, d: number) {
  ctx.beginPath();
  diamondPath(ctx, x, y, w, d);
  ctx.fillStyle = color;
  ctx.fill();
}

function truck(ctx: Ctx, x: number, y: number, garbage: boolean, t: number) {
  const sprite = propSprite(garbage ? 'fixture.refuse' : 'fixture.delivery');
  if (!sprite) return;
  patch(ctx, '#16243188', x - 0.04, y, 2.78, 1.13);
  const cx = Math.round(isoX(x + 1.3, y + 0.55));
  const cy = Math.round(isoY(x + 1.3, y + 0.55));
  ctx.drawImage(sprite.img, cx - Math.floor(sprite.w / 2), cy + Math.round(sprite.base / 4) - sprite.h);
  if (garbage && t % 23 < 9) {
    ctx.fillStyle = '#fff27d';
    ctx.fillRect(cx + 20, cy - 31, 3, 2);
  }
}

function spruce(ctx: Ctx, x: number, y: number, snow: number) {
  // Keep the boughs green until snow has settled on the verge.
  const tree = propSprite(snow > 0.42 + hash2(x, y) * 0.26 ? 'fixture.snowpine' : 'fixture.spruce');
  if (!tree) return;
  const px = Math.round(isoX(x, y));
  const py = Math.round(isoY(x, y));
  ctx.fillStyle = '#14253344';
  ctx.beginPath();
  ctx.ellipse(px, py - 2, 17, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.drawImage(tree.img, px - Math.floor(tree.w / 2), py - tree.h + 1);
}

// Staff parking backs onto the service corridor. The outer aisle stays clear
// for trucks, with a striped apron instead of spaces at the receiving dock.
const bays = [
  { start: 0.6, count: 4, occupied: [0, 2] },
  { start: 12, count: 4, occupied: [1, 2] },
  { start: 24, count: 6, occupied: [0, 3, 5] },
];

function roads(ctx: Ctx, surface: CanvasPattern | string, sky: Daylight) {
  patch(ctx, '#a6a199', -2, -6, W + 4, 2.52);
  patch(ctx, '#a6a199', -1, -3.6, W + 2, 3.52);
  // Fill the street and both halves of the rear lot together so the
  // daylight tint stays even where the bays meet the drive aisle.
  ctx.beginPath();
  diamondPath(ctx, -2, -5.88, W + 4, 2.28);
  diamondPath(ctx, -0.88, -3.63, W + 1.76, 3.05);
  // Break the curb where the loading apron meets the rear lot.
  diamondPath(ctx, dock.x0, -0.6, dock.x1 + 1 - dock.x0, 0.76);
  diamondPath(ctx, -2, H + 1.65, W + 4, 2.8);
  ctx.fillStyle = surface;
  ctx.fill();
  if (sky.skylight) {
    ctx.fillStyle = asphaltTint(sky);
    ctx.fill();
  }
}

function rearLot(ctx: Ctx, grass: string) {
  for (const { start, count } of bays) {
    for (let i = 0; i <= count; i++) {
      const x = start + i * 2.4;
      patch(ctx, '#d8d4bfbb', x, -3.56, 0.065, 2.94);
      if (i === count) break;
      patch(ctx, '#17182488', x + 0.62, -1.04, 1.25, 0.22);
      patch(ctx, '#aba594', x + 0.62, -1.07, 1.25, 0.14);
    }
  }
  for (const x of [10.5, 22.1, 38.8]) {
    patch(ctx, '#aaa597', x, -3.4, 1.2, 2.9);
    patch(ctx, grass, x + 0.12, -3.28, 0.96, 2.82);
  }

  const yellow = '#ecc766';
  patch(ctx, yellow, 40.5, -3.55, 7.5, 0.09);
  for (const x of [40.5, 42, 46.5, 48]) patch(ctx, yellow, x, -3.55, 0.08, 2.98);
  ctx.save();
  ctx.strokeStyle = yellow;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const x of [40.5, 46.5]) {
    for (let i = 0; i < 5; i++) {
      const y = -3.4 + 0.5 * i;
      ctx.moveTo(isoX(x, y), isoY(x, y));
      ctx.lineTo(isoX(x + 1.5, y + 0.65), isoY(x + 1.5, y + 0.65));
    }
  }
  ctx.stroke();
  ctx.restore();
}

function staffParking(ctx: Ctx, snow: number, minute: number) {
  for (const { start, occupied } of bays) {
    for (const i of occupied) {
      const x = start + i * 2.4;
      const seed = Math.floor(hash2(Math.round(x * 10), 1) * 1000);
      // The overnight shift keeps a couple of spaces near the back doors.
      if (i !== 0 && (minute < 445 + seed % 75 || minute > 1280 + seed % 55)) continue;
      drawPropSprite(ctx, 'fixture.car', x + 0.7, -2.8, { seed });
    }
  }
  for (const x of [11.1, 22.7, 39.4]) spruce(ctx, x, -2.03, snow);
}

export function verge(ctx: Ctx, time: number, w: Weather, t: number, surface: CanvasPattern | string, sky: Daylight) {
  const day = dayOf(time);
  const snow = snowCover(time, w);
  const grass = mix(day > 32 ? '#948861' : '#799356', '#dee6e9', snow);
  const { rear, side } = vergeExtent;
  patch(ctx, grass, -side, -rear, W + 2 * side, H + rear + side);
  patch(ctx, '#aba599', -0.16, -0.16, W + 0.32, H + 0.32);
  roads(ctx, surface, sky);
  rearLot(ctx, grass);
  patch(ctx, grass, -0.16, -0.16, 6, 4);
  for (const x of [0.4, 1.45, 3.8, 5.2]) spruce(ctx, x, 1.8 + hash2(x, 0) * 1.6, snow);
  for (let x = -1; x < W + 2; x += 2) {
    patch(ctx, '#e8cd87', x, H + 3, 0.97, 0.065);
  }
  for (let i = 0; i < 260; i++) {
    const side = i % 3;
    const a = hash2(i, 45);
    const b = hash2(i, 92);
    const x = side === 0 ? -2 + 52 * a : side === 1 ? -1.95 + 1.7 * b : W + 0.2 + 1.7 * b;
    const y = side === 0 ? H + 0.26 + 1.25 * b : a * H;
    ctx.fillStyle = i % 4 ? '#334d342e' : '#fff5aa72';
    ctx.fillRect(isoX(x, y), isoY(x, y), 2 + i % 5, 2);
  }
  for (const y of [0, 4, 8, 12, 17.5, 21, 25]) spruce(ctx, -1, y, snow);
  const m = minuteOfDay(time);
  // Vehicles in the drive aisle pass behind the parked cars.
  for (const start of [325, 805, 1330]) {
    const u = m - start;
    if (u >= 0 && u < 90) truck(ctx, u < 42 ? u : u < 80 ? 42 : 42 + (u - 80) * 0.4, -5.35, start === 1330, t);
  }
  staffParking(ctx, snow, m);
}

export function roadsideTrees(ctx: Ctx, w: Weather, time: number) {
  const snow = snowCover(time, w);
  for (let i = 0; i < H; i += 4) spruce(ctx, W + 1.22, i, snow);
  for (const x of [1, 5.8, 11.8, 18, 29.8, 36, 41.8, 47.8]) spruce(ctx, x, H + 1, snow);
}

export function pavement(ctx: Ctx, w: Weather, t: number) {
  for (const x of [0, 26]) {
    patch(ctx, '#aba799', x, 23, 22, 0.65);
    patch(ctx, '#e6cf90', x, 23.6, 22, 0.08);
  }
  for (let y = 24; y < H; y += 0.48) patch(ctx, '#d6d4cb', 22.45, y, 3.1, 0.21);
  if (w.rain > 0) {
    for (let i = 0; i < 32; i++) {
      const x = hash2(i, 31) * 46;
      const y = 23.8 + hash2(i, 17) * 3.7;
      patch(ctx, rgba('#819baa', w.rain * 0.32), x, y, 0.6 + hash2(i, 91), 0.32);
      patch(ctx, rgba('#c2dfeb', w.rain * 0.4), x + 0.3, y + 0.12, 0.3 + 0.2 * Math.sin(t / 9 + i), 0.037);
    }
  }
}

// A repeating field in projected world pixels. The camera only selects
// which copies to draw, so moving or resizing the view never reseeds it.
const fieldWidth = 1600;
const fieldHeight = 1280;
const particles = Array.from({ length: 1200 }, (_, i) => ({
  x: hash2(i, 43) * fieldWidth,
  y: hash2(i, 46) * fieldHeight,
  speed: 0.6 + hash2(i, 24) * 0.75,
}));

export function precipitation(ctx: Ctx, w: Weather, t: number) {
  if (!w.rain && !w.snow) return;
  const { a, d, e, f } = ctx.getTransform();
  const left = Math.floor(-e / a) - 8;
  const top = Math.floor(-f / d) - 8;
  const right = (ctx.canvas.width - e) / a;
  const bottom = (ctx.canvas.height - f) / d;
  const corner = westWing.x1 + 1;

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, right - left + 1, bottom - top + 1);
  // The glass over the court is part of the roof on both layers.
  diamondPath(ctx, 0, 0, W, 23);
  diamondPath(ctx, 22, 23, 4, 1);
  diamondPath(ctx, 0, 0, corner, westWing.y0);
  diamondPath(ctx, dock.x0, dock.y0, dock.x1 + 1 - dock.x0, dock.y1 + 1 - dock.y0);
  ctx.clip('evenodd');

  // Clip the raised faces separately. The short dock wall overlaps the
  // projected floor at its west end, so a single even-odd clip would reopen it.
  ctx.beginPath();
  ctx.rect(left, top, right - left + 1, bottom - top + 1);
  const base = -2 / d; // Overlap the floor by two screen pixels to seal antialiased edges.
  facePath(ctx, 0, westWing.y1 + 1, 0, westWing.y0, base, OUTER_H);
  facePath(ctx, 0, westWing.y0, corner, westWing.y0, base, OUTER_H);
  facePath(ctx, corner, westWing.y0, corner, 0, base, OUTER_H);
  facePath(ctx, corner, 0, dock.x0, 0, base, OUTER_H);
  facePath(ctx, dock.x0, dock.y1 + 1, dock.x1 + 1, dock.y1 + 1, base, WALL_H);
  ctx.clip('evenodd');

  const rain = w.rain > w.snow;
  ctx.globalAlpha = rain ? w.rain * 0.57 : w.snow * 0.85;
  ctx.fillStyle = rain ? '#bbdcf1' : '#fbfdff';
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const px = Math.floor(p.x + t * (rain ? 2.2 : 0.85) * p.speed + (rain ? 0 : 11 * Math.sin(i + t / 23)));
    const py = Math.floor(p.y + t * (rain ? 10 : 1.31) * p.speed);
    const x0 = px + Math.ceil((left - px) / fieldWidth) * fieldWidth;
    const y0 = py + Math.ceil((top - py) / fieldHeight) * fieldHeight;
    const size = p.speed > 1 ? 3 : 2;
    for (let y = y0; y < bottom; y += fieldHeight) {
      for (let x = x0; x < right; x += fieldWidth) {
        ctx.fillRect(x, y, rain ? 1 : size, rain ? 4 : size);
        if (rain) ctx.fillRect(x + 1, y + 4, 1, 4);
      }
    }
  }
  ctx.restore();
}
