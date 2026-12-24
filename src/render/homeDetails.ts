import { CARPET_FADE, clockReset, screenSaver } from '../game/homeDetails';
import { LAYOUT, W } from '../game/layout';
import type { Crew, GameState, Placed } from '../game/state';
import { AUCTION_DAY, dateOf } from '../game/time';
import { getDerived } from '../game/world';
import { box, diamondPath, ellipse, rectBox, type Ctx } from './draw';
import { isoX, isoY } from './iso';

function scratchedDate(ctx: Ctx, tile: number, day: number) {
  const x = tile % W + 0.5;
  const y = Math.floor(tile / W) + 0.5;
  const d = dateOf(day);
  const date = `${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(-2)}`;
  ctx.save();
  ctx.transform(1, 0.5, -0.7, 0.5, isoX(x, y), isoY(x, y, 1));
  ctx.font = 'bold 7px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e6c48c';
  ctx.fillText(date, 0, 1, 26);
  ctx.fillStyle = '#5b3924';
  ctx.fillText(date, 0, 0, 26);
  ctx.restore();
}

function stash(ctx: Ctx, x: number, y: number) {
  ctx.save();
  ctx.translate(isoX(x + 0.5, y + 0.5), isoY(x + 0.5, y + 0.5, 1));
  ellipse(ctx, 0, 1, 15, 5, '#1b162248');
  // One striped sock, two copper-tops and the missing spork.
  ctx.fillStyle = '#463d48';
  ctx.fillRect(-8, -6, 7, 11);
  ctx.fillRect(-13, 0, 9, 6);
  ctx.fillStyle = '#ece2d2';
  ctx.fillRect(-7, -5, 5, 9);
  ctx.fillRect(-12, 1, 7, 4);
  ctx.fillStyle = '#c4302e';
  ctx.fillRect(-7, -4, 5, 1);
  ctx.fillRect(-7, -2, 5, 1);
  ctx.fillRect(-12, 1, 2, 4);
  for (let i = 0; i < 2; i++) {
    const dx = i * 3;
    const dy = i * 4;
    ctx.fillStyle = '#262c38';
    ctx.fillRect(dx, dy, 8, 3);
    ctx.fillStyle = '#7b7179';
    ctx.fillRect(dx, dy, 5, 1);
    ctx.fillStyle = '#cf781a';
    ctx.fillRect(dx + 5, dy, 2, 2);
    ctx.fillStyle = '#cbd3d8';
    ctx.fillRect(dx + 8, dy + 1, 1, 1);
  }
  ctx.fillStyle = '#fbf6ec';
  ctx.fillRect(2, -4, 11, 1);
  ctx.fillRect(10, -6, 3, 5);
  for (let i = 0; i < 3; i++) ctx.fillRect(13, -6 + i * 2, 2, 1);
  ctx.restore();
}

const cakeDay = (s: GameState) => s.flags.owner && s.time < (AUCTION_DAY + 1) * 1440 + 360;

function sheetCake(ctx: Ctx, s: GameState) {
  const { x, y } = LAYOUT.hatch;
  const occupied = getDerived(s).objAt;
  // Use the nearest clear piece of plywood. No blocked routes or extra storage.
  let best = Infinity, tx = x - 0.6, ty = y + 0.6;
  for (let i = 0; i < s.deck.length; i++) {
    if (!s.deck[i] || occupied.has(i)) continue;
    const a = i % W, b = Math.floor(i / W);
    const distance = Math.abs(a - x) + Math.abs(b - y);
    if (distance < best) {
      tx = a;
      ty = b;
      best = distance;
    }
  }
  rectBox(ctx, tx, ty, 0.75, 0.62, 1, '#b9ada5', 1, { top: '#ece2d2' });
  const x0 = tx + 0.18, y0 = ty + 0.26;
  // A missing corner exposes two layers of sponge.
  for (const [z, h, col] of [[2, 2, '#c99b5e'], [4, 1, '#951c66'], [5, 2, '#e6c48c'], [7, 1, '#fbf6ec']] as const) {
    box(ctx, x0, y0, 0.64, 0.32, h, col, z);
    box(ctx, x0, y0 + 0.32, 0.42, 0.16, h, col, z);
  }
  ctx.save();
  ctx.transform(1, 0.5, -1, 0.5, isoX(x0, y0), isoY(x0, y0, 8));
  ctx.fillStyle = '#ff6db3';
  for (let i = 0; i < 20; i += 3) {
    ctx.fillRect(i, 0, 2, 2);
    if (i < 13) ctx.fillRect(i, 13, 2, 2);
  }
  // The writing's been scraped away with the edge of a knife.
  ctx.fillStyle = '#d6cabc';
  ctx.fillRect(3, 5, 15, 4);
  ctx.fillStyle = '#2aa6a0';
  ctx.fillRect(2, 5, 2, 2);
  ctx.fillRect(6, 8, 3, 1);
  ctx.fillRect(17, 6, 1, 2);
  ctx.restore();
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
  const tile = s.flags.stashTile;
  if (tile !== undefined && s.deck[tile] && !getDerived(s).objAt.has(tile)) stash(ctx, tile % W, Math.floor(tile / W));
  if (s.flags.stashBehind !== undefined) {
    // Only the red toe pokes out from under the furniture.
    const hidingPlace = s.objects.find((o) => o.id === s.flags.stashBehind);
    if (hidingPlace) {
      const px = isoX(hidingPlace.x, hidingPlace.y) - 13, py = isoY(hidingPlace.x + 0.5, hidingPlace.y + 0.5) + 5;
      ctx.fillStyle = '#ece2d2';
      ctx.fillRect(px, py, 7, 3);
      ctx.fillStyle = '#c4302e';
      ctx.fillRect(px, py, 2, 3);
    }
  }
  if (cakeDay(s)) sheetCake(ctx, s);
}

export function drawCakePlate(ctx: Ctx, s: GameState, c: Crew, px: number, py: number, facing: number, t: number) {
  if (c.layer !== 1 || !cakeDay(s) || c.hiding || c.moving || !['idle', 'eating', 'leisure'].includes(c.state)) return;
  const side = facing >= 0 ? 1 : -1;
  const x = Math.round(px) + side * 6, y = Math.round(py) - 11;
  ellipse(ctx, x, y, 6, 2, '#fbf6ec');
  ctx.fillStyle = '#c99b5e';
  ctx.fillRect(x - 3, y - 4, 6, 4);
  ctx.fillStyle = '#951c66';
  ctx.fillRect(x - 3, y - 2, 6, 1);
  ctx.fillStyle = '#ffb4d7';
  ctx.fillRect(x - 3, y - 5, 6, 1);
  const bite = Math.max(0, Math.sin(t * 0.12 + c.id));
  ctx.fillStyle = '#fbf6ec';
  ctx.fillRect(x - side * Math.round(bite * 4), y - 6 - Math.round(bite * 4), 2, 2);
}

// Screen transforms follow the two different slopes on the actual CRT sprites.
export function appliance(ctx: Ctx, s: GameState, o: Placed, t: number) {
  const type = o.type;
  if (type !== 'tv' && type !== 'pc' && type !== 'lava_lamp') return;
  const blackout = (s.flags.blackoutUntil ?? 0) > s.time;
  const age = s.flags.outageEnd === s.flags.blackoutUntil ? s.time - (s.flags.outageStart ?? NaN) : 0;
  const powered = o.powered;
  if (type === 'tv' && powered) return;
  if (type === 'pc' && powered && o.usedUntil > s.time) return;
  ctx.save();
  ctx.translate(isoX(o.x + 0.5, o.y + 0.5), isoY(o.x + 0.5, o.y + 0.5));
  if (type === 'tv') {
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
    if (o.flipped) {
      ctx.translate(8, 0);
      ctx.scale(-1, 1);
    }
    if (powered) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (clockReset(s, o)) {
        ctx.fillStyle = Math.floor(t / 16) % 2 ? '#ec5b3c' : '#45101c';
        ctx.font = 'bold 4px monospace';
        ctx.fillText('12:00', 4, 3, 8);
      } else {
        const { x, y, color } = screenSaver(s, o);
        const u = 3 * x + 2.5, v = 2.5 * y;
        const ink = ['#ff6db3', '#2bfff0', '#fff27d', '#c6ff2b'][color];
        ctx.fillStyle = ink;
        ctx.font = 'italic bold 3px sans-serif';
        ctx.fillText('DVD', u, v + 1.5, 5);
        ellipse(ctx, u, v + 3.1, 2, 0.35, ink);
      }
    }
  } else if (!powered && blackout && age < 45) {
    const heat = 1 - age / 45;
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, -21, 1, 0, -21, 17);
    glow.addColorStop(0, `rgba(255,109,179,${heat})`);
    glow.addColorStop(1, 'rgba(220,52,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-17, -38, 34, 34);
    ellipse(ctx, 0, -16 - heat * 13, 3, 4, `rgba(255,180,215,${heat})`);
  }
  ctx.restore();
}
