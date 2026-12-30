import { furnitureArt } from './upgradeArt';
import { BUILD } from '../game/defs';
import type { Crew, GameState } from '../game/state';
import { ellipse, type Ctx } from './draw';
import { isoX, isoY, TW } from './iso';
import { drawBuildable } from './objects';
import { furnitureSeed, furnitureView } from './placement';
import { drawPixelPatch, propSprite } from './sprites';

function ease(n: number) {
  const t = Math.min(1, n);
  return t * t * (3 - 2 * t);
}

// Keep the tow bar on one side through turns. Split the space between Bat
// and load, closing it up at both ends so the furniture lands on its tile.
export function haulPose(s: GameState, c: Crew) {
  if (c.state !== 'hauling') return;
  const item = s.objects.find((o) => o.haul?.bat === c.id && o.haul.lifting);
  if (!item?.haul) return;
  const target = item.haul;
  const side = isoX(target.x - item.x, target.y - item.y) >= 0 ? 1 : -1;
  const start = Math.hypot(c.x - item.x - 0.5, c.y - item.y - 0.5);
  const end = Math.hypot(c.x - target.x - 0.5, c.y - target.y - 0.5);
  const edge = Math.min(start, end);
  // Let the Bat walk ahead while the wheels stay over the pickup tile.
  const spread = Math.min(1, edge / 0.625);
  const offset = side * 11 * spread / TW;
  return { x: c.x + offset, y: c.y - offset, item, side, spread, lift: ease(edge / 0.38) };
}

export function drawDolly(ctx: Ctx, pose: NonNullable<ReturnType<typeof haulPose>>, t: number) {
  const { x, y, item, side, spread, lift } = pose;
  const gap = 31 * spread;
  const seed = furnitureSeed(item.x, item.y);
  const { mirror, rear } = furnitureView(item.type, item.rotation);
  const sprite = propSprite(furnitureArt(item.type, item.upgraded), seed, !!BUILD[item.type].power, rear);
  const fit = sprite ? Math.min(1, 35 / sprite.w, 42 / sprite.h) : 0.7;
  const scale = 1 + lift * (fit - 1);
  const px = isoX(x, y) - side * gap;
  const py = isoY(x, y) - 4 * spread;
  ctx.save();
  ctx.translate(Math.round(px), Math.round(py));
  ellipse(ctx, 0, 0, 18, 8, 'rgba(20,14,30,0.24)');
  if (lift > 0) {
    ctx.save();
    ctx.globalAlpha *= lift;
    const platform = propSprite('fixture.trolley');
    if (platform) {
      ctx.drawImage(platform.img, -20, -18);
      ctx.fillStyle = '#cbd3d8';
      for (const dx of [-15, 0, 16]) {
        ctx.fillRect(dx + Math.round(Math.cos(px / 2.5)), (dx === 0 ? 5 : -1) + Math.round(Math.sin(px / 2.5)), 1, 1);
      }
    }
    ctx.restore();
  }

  drawPixelPatch(ctx, 0, -24, 64, (local) => {
    local.translate(0, 24 - Math.round(8 * lift));
    local.scale(sprite && mirror ? -scale : scale, scale);
    if (sprite) local.drawImage(sprite.img, Math.round(-sprite.w / 2), Math.round(sprite.base / 4 - sprite.h));
    else
      drawBuildable(local, item.type, -0.5, -0.5, t, { powered: false, inUse: false, rotation: item.rotation,
        portraitSprite: item.portrait?.sprite });
  });

  if (spread > 0.55) {
    ctx.scale(side, 1);
    ctx.globalAlpha *= (spread - 0.55) / 0.45;
    ctx.beginPath();
    ctx.moveTo(13, -3);
    ctx.lineTo(gap - 10, -9);
    ctx.lineTo(gap - 2, -9);
    ctx.strokeStyle = '#1b1622';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#a5afb8';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffc93e';
    ctx.fillRect(11, -5, 4, 3);
  }
  ctx.restore();
}
