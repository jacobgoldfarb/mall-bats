import { drawPropSprite, propSprite } from './sprites';
import { CARPET_FADE, clockReset, exposedStash } from '../game/homeDetails';
import { LAYOUT, W } from '../game/layout';
import type { Crew, GameState, Placed } from '../game/state';
import { AUCTION_DAY, dateOf } from '../game/time';
import { getDerived } from '../game/world';
import { BODY_FONT, diamondPath, DISPLAY_FONT, ellipse, type Ctx } from './draw';
import { isoX, isoY } from './iso';

function scratchedDate(ctx: Ctx, tile: number, day: number) {
  const x = tile % W + 0.5;
  // Leave the middle of the board for the sleeping Bat.
  const y = Math.floor(tile / W) + 0.16;
  const d = dateOf(day);
  const date = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
  ctx.save();
  ctx.transform(1, 0.5, -0.7, 0.5, isoX(x, y), isoY(x, y, 1));
  ctx.font = `700 8px ${BODY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e6c48c';
  ctx.fillText(date, 0, 1, 26);
  ctx.fillStyle = '#472512';
  ctx.fillText(date, 0, 0, 26);
  ctx.restore();
}

export const cakeDay = (s: GameState) => s.flags.owner && s.time < (AUCTION_DAY + 1) * 1440 + 360;

function sheetCake(ctx: Ctx, s: GameState) {
  const { x, y } = LAYOUT.hatch;
  const occupied = getDerived(s).objAt;
  const stash = exposedStash(s);
  // Use the nearest clear piece of plywood. No blocked routes or extra storage.
  let best = Infinity, tx = x - 0.6, ty = y + 0.6;
  for (let i = 0; i < s.deck.length; i++) {
    if (!s.deck[i] || occupied.has(i) || i === stash) continue;
    const a = i % W, b = Math.floor(i / W);
    const distance = Math.abs(a - x) + Math.abs(b - y);
    if (distance < best) {
      tx = a;
      ty = b;
      best = distance;
    }
  }
  drawPropSprite(ctx, 'build.cake', tx, ty, { z: 1 });
}

export function drawHomeFloor(ctx: Ctx, s: GameState) {
  const first = s.flags.firstBoard;
  if (first !== undefined && s.flags.boardDay !== undefined && s.deck[first] === 1) scratchedDate(ctx, first, s.flags.boardDay);
  for (const key in s.carpetMarks) {
    const tile = Number(key);
    const fade = (s.carpetMarks[tile] - s.time) / CARPET_FADE;
    if (s.deck[tile] <= 1 || fade <= 0) continue;
    ctx.fillStyle = `rgba(251,246,236,${fade * 0.27})`;
    ctx.beginPath();
    diamondPath(ctx, tile % W + 0.09, Math.floor(tile / W) + 0.18, 0.82, 0.64, 1);
    ctx.fill();
  }
  const tile = exposedStash(s);
  // Centre the flat pile on the clickable diamond, including the cuff and spork.
  if (tile !== undefined) drawPropSprite(ctx, 'build.stash', tile % W, Math.floor(tile / W), { z: -2 });
  if (s.flags.stashBehind !== undefined) {
    // Only the red toe pokes out from under the furniture.
    const hidingPlace = s.objects.find((o) => o.id === s.flags.stashBehind);
    const stash = propSprite('build.stash');
    if (hidingPlace && stash) {
      const px = isoX(hidingPlace.x, hidingPlace.y) - 13, py = isoY(hidingPlace.x + 0.5, hidingPlace.y + 0.5) + 5;
      ctx.drawImage(stash.img, 0, 14, 9, 7, px, py, 9, 7);
    }
  }
  if (cakeDay(s)) sheetCake(ctx, s);
}

export function drawCakePlate(ctx: Ctx, s: GameState, c: Crew, px: number, py: number, facing: number, t: number) {
  if (c.layer !== 1 || !cakeDay(s) || c.hiding || c.moving || !['idle', 'eating', 'leisure'].includes(c.state)) return;
  const side = facing >= 0 ? 1 : -1;
  const x = Math.round(px) + side * 6, y = Math.round(py) - 11;
  const slice = propSprite('fixture.slice');
  if (!slice) return;
  ctx.drawImage(slice.img, x - 6, y - 7);
  const bite = Math.max(0, Math.sin(t * 0.12 + c.id));
  ctx.fillStyle = '#fbf6ec';
  ctx.fillRect(x - side * Math.round(bite * 4), y - 6 - Math.round(bite * 4), 2, 2);
}

// Screen transforms follow the two different slopes on the actual CRT sprites.
export function appliance(ctx: Ctx, s: GameState, o: Placed, t: number, mirror: boolean) {
  const type = o.type;
  const tv = type === 'tv' || type === 'crt';
  if (!tv && type !== 'pc' && type !== 'lava_lamp') return;
  const blackout = (s.flags.blackoutUntil ?? 0) > s.time;
  const age = s.flags.outageEnd === s.flags.blackoutUntil ? s.time - (s.flags.outageStart ?? NaN) : 0;
  const powered = o.powered;
  if (tv && powered) return;
  if (type === 'pc' && powered && !clockReset(s, o)) return;
  ctx.save();
  ctx.translate(isoX(o.x + 0.5, o.y + 0.5), isoY(o.x + 0.5, o.y + 0.5));
  if (tv) {
    ctx.transform(1, -0.5, 0, 1, -3, -21);
    ctx.fillStyle = '#262c38';
    ctx.fillRect(0, 0, 10, 10);
    if (!powered && blackout && age < 4) {
      const w = Math.max(1, Math.min(10, (2.6 - age) * 9));
      const h = Math.max(1, 10 - age * 10);
      ctx.fillStyle = '#fbf6ec';
      ctx.globalAlpha *= Math.min(1, 4 - age);
      ctx.fillRect(5 - w / 2, 5 - h / 2, w, h);
    }
  } else if (type === 'pc') {
    ctx.transform(1, 0.5, 0, 1, -7, -25);
    ctx.fillStyle = '#111a3a';
    ctx.fillRect(0, 0, 8, 6);
    if (powered) {
      if (mirror) {
        ctx.translate(8, 0);
        ctx.scale(-1, 1);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = Math.floor(t / 16) % 2 ? '#ec5b3c' : '#45101c';
      ctx.font = `6px ${DISPLAY_FONT}`;
      ctx.fillText('12:00', 4, 3, 8);
    }
  } else if (!powered && blackout && age < 45) {
    const heat = 1 - age / 45;
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, -12, 1, 0, -12, 14);
    glow.addColorStop(0, `rgba(255,109,179,${heat})`);
    glow.addColorStop(1, 'rgba(220,52,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-14, -26, 28, 28);
    ellipse(ctx, 0, -8 - heat * 8, 2, 3, `rgba(255,180,215,${heat})`);
  }
  ctx.restore();
}
