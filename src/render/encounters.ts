import { hotDogAd } from '../game/encounters';
import { W } from '../game/layout';
import type { Crew, GameState, Npc } from '../game/state';
import { ellipse, type Ctx } from './draw';
import { isoX, isoY } from './iso';

export function flyingPillow(ctx: Ctx, s: GameState) {
  const { pillowAt, pillowFrom, pillowTo } = s.flags;
  if (pillowAt === undefined || pillowFrom === undefined || pillowTo === undefined) return;
  const age = s.time - pillowAt;
  if (!(age >= 0 && age < 6)) return;
  const p = Math.min(1, age / 4);
  const x = (1 - p) * (pillowFrom % W) + p * (pillowTo % W) + 0.5;
  const y = (1 - p) * Math.floor(pillowFrom / W) + p * Math.floor(pillowTo / W) + 0.5;
  const height = 11 + 88 * p * (1 - p) + (age > 4 ? 3 * Math.sin((age - 4) * Math.PI / 2) : 0);
  ctx.save();
  ctx.translate(Math.round(isoX(x, y)), Math.round(isoY(x, y, height)));
  ctx.rotate(0.2 + p * Math.PI);
  ctx.fillStyle = '#4e4165';
  ctx.fillRect(-8, -5, 16, 10);
  ctx.fillStyle = '#cec9ef';
  ctx.fillRect(-7, -4, 14, 8);
  ctx.fillStyle = '#fff5e4';
  ctx.fillRect(-6, -4, 12, 6);
  ctx.fillRect(-7, -3, 14, 4);
  ctx.restore();
}

export function hotDogPoster(ctx: Ctx) {
  const { x, y } = hotDogAd;
  ctx.save();
  ctx.translate(Math.round(isoX(x, y)), Math.round(isoY(x, y)));
  ellipse(ctx, 0, 0, 9, 3, '#29182c66');
  ctx.transform(1, 0.5, 0, 1, 0, 0);
  ctx.fillStyle = '#461832';
  ctx.fillRect(-8, -26, 16, 26);
  ctx.fillStyle = '#ffd655';
  ctx.fillRect(-7, -25, 14, 23);
  ctx.fillStyle = '#be2940';
  ctx.fillRect(-5, -22, 10, 14);
  ctx.fillStyle = '#ffb55b';
  ctx.fillRect(-4, -21, 8, 12);
  ctx.fillStyle = '#b43225';
  ctx.fillRect(-2, -23, 4, 16);
  ctx.fillStyle = '#fff3a9';
  for (let j = 0; j < 9; j++) ctx.fillRect(j % 4 === 1 ? 0 : j % 4 === 3 ? -2 : -1, -19 + j, 2, 1);
  ctx.fillStyle = '#9b2133';
  ctx.fillRect(-5, -6, 10, 2);
  ctx.restore();
}

export function snapshot(ctx: Ctx, s: GameState, n: Npc) {
  const age = s.time - (s.flags.photoAt ?? NaN);
  if (n.id !== s.flags.photographer || age < 0 || age >= 6) return;
  const target = s.crew.find((c) => c.id === s.flags.mascot);
  if (!target || target.layer !== 0) return;
  const side = isoX(target.x, target.y) > isoX(n.x, n.y) ? 1 : -1;
  ctx.save();
  ctx.translate(Math.round(isoX(n.x, n.y)) + side * 6, Math.round(isoY(n.x, n.y)) - 21);
  ctx.fillStyle = '#292334';
  ctx.fillRect(-5, -4, 11, 8);
  ctx.fillStyle = '#caccdc';
  ctx.fillRect(-4, -3, 9, 5);
  ctx.fillStyle = '#252e5a';
  ctx.fillRect(-2, -2, 4, 4);
  if (age > 2 && age < 3.5) {
    ctx.fillStyle = '#fffde5';
    ctx.fillRect(-1, -12, 2, 19);
    ctx.fillRect(-9, -4, 19, 2);
    ctx.fillRect(-3, -6, 7, 7);
  }
  ctx.restore();
}

export function shush(ctx: Ctx, s: GameState, c: Crew, px: number, py: number) {
  const age = s.time - (s.flags.shushAt ?? NaN);
  if (c.archetype !== 'santa' || c.layer !== 0 || !(age > 2 && age < 12)) return;
  ctx.save();
  ctx.translate(Math.round(px) + 1, Math.round(py) - 25 + Math.max(0, 4 - age) * 3);
  ctx.fillStyle = '#602638';
  ctx.fillRect(-2, -5, 4, 9);
  ctx.fillRect(-3, 0, 7, 6);
  ctx.fillStyle = '#fff8de';
  ctx.fillRect(-1, -4, 2, 7);
  ctx.fillRect(-2, 1, 5, 4);
  ctx.restore();
}

export function thankYouCard(ctx: Ctx, x: number, y: number) {
  ctx.save();
  ctx.translate(Math.round(isoX(x, y)), Math.round(isoY(x, y)) - 20);
  ctx.transform(1, 0.4, 0, 1, 0, 0);
  ctx.fillStyle = '#442235';
  ctx.fillRect(-7, -8, 14, 17);
  ctx.fillStyle = '#fff6de';
  ctx.fillRect(-6, -7, 12, 15);
  ctx.fillStyle = '#78c5c4';
  ctx.fillRect(-5, -6, 10, 10);
  ctx.fillStyle = '#532e36';
  ctx.fillRect(-4, -4, 8, 5);
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(-3, -4, 6, 6);
  ctx.fillStyle = '#b86a37';
  ctx.fillRect(1, -4, 3, 4);
  ctx.fillStyle = '#302035';
  for (const dx of [-2, 2]) ctx.fillRect(dx, -2, 1, 1);
  ctx.fillRect(-1, 0, 2, 1);
  ctx.fillRect(-2, 5, 4, 1);
  ctx.fillStyle = '#ff6376';
  ctx.fillRect(-2, 2, 4, 1);
  ctx.restore();
}
