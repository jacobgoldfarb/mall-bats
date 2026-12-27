import { drawPropSprite, propSprite } from './sprites';
import { hotDogAd } from '../game/encounters';
import { W } from '../game/layout';
import type { Crew, GameState, Npc } from '../game/state';
import { type Ctx } from './draw';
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
  const pillow = propSprite('build.pillow');
  if (pillow) ctx.drawImage(pillow.img, -Math.floor(pillow.w / 2), -Math.floor(pillow.h / 2));
  ctx.restore();
}

export function hotDogPoster(ctx: Ctx) {
  drawPropSprite(ctx, 'fixture.standee', hotDogAd.x - 0.5, hotDogAd.y + 0.2);
}

export function snapshot(ctx: Ctx, s: GameState, n: Npc) {
  const age = s.time - (s.flags.photoAt ?? NaN);
  if (n.id !== s.flags.photographer || age < 0 || age >= 6) return;
  const target = s.crew.find((c) => c.id === s.flags.mascot);
  if (!target || target.layer !== 0) return;
  const side = isoX(target.x, target.y) > isoX(n.x, n.y) ? 1 : -1;
  ctx.save();
  ctx.translate(Math.round(isoX(n.x, n.y)) + side * 6, Math.round(isoY(n.x, n.y)) - 21);
  const camera = propSprite('fixture.snapshot');
  if (camera) ctx.drawImage(camera.img, -6, -4);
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
  const card = propSprite('fixture.photo');
  if (!card) return;
  ctx.save();
  ctx.translate(Math.round(isoX(x, y)), Math.round(isoY(x, y)) - 20);
  ctx.transform(1, 0.4, 0, 1, 0, 0);
  ctx.drawImage(card.img, -7, -8, 14, 17);
  ctx.restore();
}
