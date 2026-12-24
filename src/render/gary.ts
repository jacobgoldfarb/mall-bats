import { onWayToWork } from '../game/gary';
import { LAYOUT } from '../game/layout';
import type { Crew, GameState, Npc } from '../game/state';
import { ellipse, type Ctx } from './draw';
import { isoX, isoY } from './iso';
import { characterSprite, drawCharacterFrame, screenDirection } from './sprites';

export function garyCommute(ctx: Ctx, s: GameState, items: { depth: number; order: number; fn: () => void }[], t: number) {
  const pos = onWayToWork(s);
  if (!pos) return;
  const guard = characterSprite('char.npc.guard');
  if (!guard) return;
  const { x, y, facing, listening } = pos;
  items.push({ depth: x + y, order: 3, fn: () => {
    const px = isoX(x, y);
    const py = isoY(x, y);
    const col = !listening && guard.walk ? 1 + Math.floor(t * 0.3) % guard.walk : 0;
    ellipse(ctx, px, py, 9, 4, 'rgba(0,0,0,0.28)');
    drawCharacterFrame(ctx, guard, px, py, screenDirection(facing), col);
  } });
}

export function drawTamagotchi(ctx: Ctx, s: GameState, a: Npc | Crew, t: number) {
  if (!((s.flags.garyFeedingUntil ?? 0) > s.time)) return;
  if ('isGary' in a ? !a.isGary || a.state !== 'wait' : a.archetype !== 'gary' || a.moving) return;
  const side = Math.cos(a.facing) > Math.sin(a.facing) ? 1 : -1;
  const x = Math.round(isoX(a.x, a.y)) + 10 * side;
  const y = Math.round(isoY(a.x, a.y)) - (a.layer ? 13 : 16) + Math.round(Math.sin(t * 0.45));
  ctx.save();
  ctx.fillStyle = '#301934';
  ctx.fillRect(x - 4, y - 4, 9, 8);
  ctx.fillRect(x - 3, y - 5, 7, 10);
  ctx.fillStyle = '#ff74b6';
  ctx.fillRect(x - 3, y - 3, 7, 6);
  ctx.fillRect(x - 2, y - 4, 5, 8);
  ctx.fillStyle = '#d2ff9c';
  ctx.fillRect(x - 2, y - 2, 5, 3);
  ctx.fillStyle = '#301934';
  ctx.fillRect(x, y - 1, 1, 1);
  for (const i of [-2, 0, 2]) ctx.fillRect(x + i, y + 2, 1, 1);
  ctx.restore();
}

export function drawGaryCookies(ctx: Ctx, s: GameState) {
  if (!((s.flags.garyCookiesUntil ?? 0) > s.time)) return;
  const { x, y } = LAYOUT.hatch;
  ctx.save();
  ctx.translate(isoX(x, y) - 14, isoY(x, y) + 15);
  ellipse(ctx, 0, 3, 15, 8, 'rgba(26,12,22,0.48)');
  ctx.fillStyle = '#306782';
  ctx.fillRect(-13, -4, 26, 14);
  ctx.fillStyle = '#c6f3ef';
  ctx.fillRect(-13, -8, 26, 15);
  ctx.fillStyle = '#54869f';
  ctx.fillRect(-12, -7, 24, 13);
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 4; col++) {
      const dx = -11 + col * 6;
      const dy = -6 + row * 4;
      ctx.fillStyle = '#9a5327';
      ctx.fillRect(dx + 1, dy + 2, 3, 2);
      ctx.fillStyle = '#ffc574';
      ctx.fillRect(dx + 1, dy, 3, 3);
      ctx.fillRect(dx, dy + 1, 5, 1);
      ctx.fillStyle = '#562c1d';
      ctx.fillRect(dx + 1 + ((row + col) % 3), dy + 1, 1, 1);
    }
  ctx.translate(7, -8);
  ctx.rotate(0.24);
  ctx.fillStyle = '#fffbda';
  ctx.fillRect(-5, -7, 10, 8);
  ctx.fillStyle = '#253e69';
  for (let line = 0; line < 3; line++) ctx.fillRect(-4, -6 + line * 2, line === 2 ? 5 : 8, 1);
  ctx.restore();
}
