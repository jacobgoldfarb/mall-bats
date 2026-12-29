import { guideStep } from '../game/objectives';
import type { GameState } from '../game/state';
import handUrl from '../ui/guide-hand.svg';
import { diamondPath, type Ctx } from './draw';
import { isoX, isoY } from './iso';
import { drawBuildable } from './objects';
import { deckTap, openingDeck, previewPlacement, suggestDeck, suggestFurnishing } from './placement';
import type { ViewState } from './renderer';

function mark(ctx: Ctx, x: number, y: number, active: boolean) {
  ctx.beginPath();
  diamondPath(ctx, x, y, 1, 1, 2, 0.04);
  ctx.fillStyle = active ? '#ffcf4880' : '#ffcf481c';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#20142e';
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = active ? '#fff4a3' : '#ffda53';
  if (!active) ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function dragArrow(ctx: Ctx, x: number, y: number, endX: number, endY: number) {
  const dx = isoX(endX, endY) - isoX(x, y);
  const dy = isoY(endX, endY) - isoY(x, y);
  ctx.save();
  ctx.translate(isoX(endX, endY), isoY(endX + 0.5, endY + 0.5, 2));
  ctx.rotate(Math.atan2(dy, dx));
  ctx.beginPath();
  ctx.moveTo(-Math.hypot(dx, dy), 0);
  ctx.lineTo(0, 0);
  ctx.moveTo(-7, -5);
  ctx.lineTo(0, 0);
  ctx.lineTo(-7, 5);
  ctx.strokeStyle = '#20142e';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = '#fff4a3';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export class PlacementGuide {
  private readonly hand = new Image();
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private startedMs = 0;

  constructor() {
    this.hand.src = handUrl;
  }

  draw(ctx: Ctx, s: GameState, v: ViewState, zoom: number, effects: boolean) {
    const step = v.objectiveOpen && v.layer === 1 && v.build && (v.tapPlacement || !v.dragStart) && v.moving === null && !s.modals.length
      ? guideStep(s)
      : null;
    if (!step || !('item' in step) || step.item !== v.build) {
      this.startedMs = 0;
      return;
    }
    if (v.tapPlacement) {
      ctx.save();
      if (step.item === 'deck') {
        const corner = deckTap(s, v.dragStart, v.hover);
        if (corner) {
          const [x, y] = corner;
          for (const [tx, ty] of openingDeck) mark(ctx, tx, ty, tx === x && ty === y);
          this.point(ctx, x, y, zoom, 'up');
        }
      } else if (!v.hover) {
        const tile = suggestFurnishing(s, step.item);
        if (tile) {
          mark(ctx, tile.x, tile.y, true);
          this.point(ctx, tile.x, tile.y, zoom, 'up');
        }
      }
      ctx.restore();
      return;
    }
    // The opening is paused. Run only the demonstration on wall time.
    const now = performance.now();
    if (!this.startedMs) this.startedMs = now;
    const motion = effects && !this.reduced.matches;
    const hover = v.hover;
    ctx.save();
    if (step.item === 'deck' && suggestDeck(s)) {
      const [x, y] = openingDeck[0];
      const [endX, endY] = openingDeck[openingDeck.length - 1];
      const elapsedMs = (now - this.startedMs) % 3000;
      const p = motion ? Math.min(1, Math.max(0, (elapsedMs - 750) / 1350)) : 0;
      const dx = (endX - x) * p, dy = (endY - y) * p;
      for (const [tx, ty] of openingDeck) mark(ctx, tx, ty, tx <= x + Math.round(dx) && ty >= y + Math.round(dy));
      if (!motion) dragArrow(ctx, x, y, endX, endY);
      if (hover?.x !== x || hover.y !== y) this.point(ctx, x + dx, y + dy, zoom, 'up');
    } else if (step.item !== 'deck' && (!hover || previewPlacement(s, step.item, hover.x, hover.y, null).error)) {
      const tile = suggestFurnishing(s, step.item);
      if (tile) {
        mark(ctx, tile.x, tile.y, true);
        ctx.globalAlpha = 0.72;
        drawBuildable(ctx, step.item, tile.x, tile.y, 0, { powered: true, inUse: false, alpha: 0.72, rotation: v.rotation });
        ctx.globalAlpha = 1;
        this.point(ctx, tile.x, tile.y, zoom, 'left');
      }
    }
    ctx.restore();
  }

  private point(ctx: Ctx, x: number, y: number, zoom: number, direction: 'up' | 'left') {
    if (!this.hand.naturalWidth) return;
    ctx.translate(isoX(x, y), isoY(x + 0.5, y + 0.5, 2));
    if (direction === 'up') ctx.rotate(Math.PI / 2);
    else ctx.translate(24, 0);
    ctx.scale(1 / zoom, 1 / zoom);
    ctx.drawImage(this.hand, 0, -this.hand.height * 0.375);
  }
}
