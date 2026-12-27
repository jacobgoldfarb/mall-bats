import { onWayToWork } from '../game/gary';
import { LAYOUT } from '../game/layout';
import type { Crew, GameState, Npc } from '../game/state';
import { ellipse, type Ctx } from './draw';
import { isoX, isoY } from './iso';
import { characterSprite, drawCharacterFrame, screenDirection, propSprite } from './sprites';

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
  const pet = propSprite('fixture.handheld');
  if (pet) ctx.drawImage(pet.img, x - 4, y - 5);
}

export function drawGaryCookies(ctx: Ctx, s: GameState) {
  if (!((s.flags.garyCookiesUntil ?? 0) > s.time)) return;
  const { x, y } = LAYOUT.hatch;
  const tin = propSprite('build.cookies');
  if (!tin) return;
  const px = isoX(x + 0.5, y + 0.5) - 34;
  const py = isoY(x + 0.5, y + 0.5) + 15;
  ellipse(ctx, px, py, 17, 7, 'rgba(26,12,22,0.48)');
  ctx.drawImage(tin.img, px - Math.floor(tin.w / 2), py - tin.h + 6);
}
