import { drawPixelPatch, propSprite } from './sprites';
import { deskBreak, type Activity, type Keepsake } from '../game/downtime';
import type { GameState, Npc, Placed } from '../game/state';
import { type Ctx, ellipse } from './draw';
import { isoX, isoY } from './iso';

type Item = NonNullable<Activity['item']>;

export function besideBed(ctx: Ctx, item: Keepsake, bed: Placed, side: number) {
  const sprite = propSprite('fixture.' + item);
  if (!sprite) return;
  // Keep a sleeper's belongings on the plywood even when the bag is at the edge.
  const bag = bed.type === 'sleeping_bag';
  const dx = bag ? (bed.rotation % 2 ? 23 : -23) : side * (bed.type === 'hammock' ? 10 : 15);
  const x = isoX(bed.x + 0.5, bed.y + 0.5) + dx;
  const y = isoY(bed.x + 0.5, bed.y + 0.5) + (bag ? 0 : 12);
  drawPixelPatch(ctx, x, y, 16, (local) => {
    const { w, h, img } = sprite;
    ellipse(local, 0, 1, w * 0.55, 2, '#1c16306b');
    if (item === 'coffee' || item === 'board') {
      local.drawImage(img, -Math.floor(w / 2), 1 - h);
      return;
    }
    // Lay the handheld sprite flat on the deck.
    local.transform(0.5, 0.25, -0.5, 0.25, 0, 0);
    local.drawImage(img, -Math.floor(w / 2), -Math.floor(h / 2));
  });
}

export function hold(ctx: Ctx, item: Item, px: number, py: number, facing: number, t: number, deal?: number) {
  const side = Math.cos(facing) < Math.sin(facing) ? -1 : 1;
  const sprite = propSprite('fixture.' + item);
  if (!sprite) return;
  const reach = deal === undefined ? 0 : Math.round(6 * Math.max(0, Math.sin(t * 0.1 + deal * Math.PI)) ** 6);
  const sip = item === 'coffee' ? Math.round(6 * Math.max(0, Math.sin(t * 0.057)) ** 4) : 0;
  const x = Math.round(px) + side * (7 - Math.floor(sip / 2)) - Math.floor(sprite.w / 2);
  const y = Math.round(py) - 8 - sprite.h - sip + Math.round(Math.sin(t * 0.1));
  ctx.save();
  ctx.translate(x, y);
  ctx.drawImage(sprite.img, 0, 0);
  if (item === 'pad') {
    ctx.fillStyle = '#ee9e27';
    for (let i = 0; i < 7; i++) ctx.fillRect(3 + i + Math.round(2 * Math.sin(t * 0.32)), 7 - i, 2, 1);
  } else if (item === 'coffee') {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = '#fffbda9c';
      ctx.fillRect(4 + Math.round(Math.sin(t * 0.17 + i * 0.8)), -2 - i, 1, 1);
    }
  } else if (item === 'cards' && reach) {
    ctx.translate(side * reach, Math.floor(reach / 2));
    ctx.fillStyle = '#1c1630';
    ctx.fillRect(3, 0, 6, 8);
    ctx.fillStyle = '#fffbda';
    ctx.fillRect(4, 1, 4, 6);
    ctx.fillStyle = '#d43443';
    ctx.fillRect(5, 3, 2, 2);
  } else if (item === 'controller' || item === 'phone') {
    ctx.fillStyle = '#fff293';
    if (item === 'phone') ctx.fillRect(1 + Math.floor(t / 5) % 3, 6, 1, 1);
    else ctx.fillRect(Math.floor(t / 6) % 2 ? 11 : 13, 3, 1, 1);
  } else if (item === 'tape') {
    ctx.fillStyle = '#1c1630';
    ctx.fillRect(3, 5, 1 + Math.floor(t / 8) % 2, 1);
  }
  ctx.restore();
}

export function drawDeskBreak(ctx: Ctx, s: GameState, n: Npc, t: number) {
  const item = deskBreak(s, n);
  if (item) hold(ctx, item, isoX(n.x, n.y), isoY(n.x, n.y, 4), n.facing, t);
}
