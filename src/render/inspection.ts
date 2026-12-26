import type { InspectionForecast } from '../game/inspect';
import type { Inspection } from '../game/state';
import { W, idx, inBounds } from '../game/layout';
import { visitColor } from './visitPreview';
import { diamondPath, type Ctx } from './draw';
import { isoX, isoY } from './iso';

// Trace only exposed edges. A crate can leave a notch in Dale's search or split it into islands.
function perimeter(tiles: Set<number>) {
  const path = new Path2D();
  for (const i of tiles) {
    const x = i % W, y = Math.floor(i / W);
    const edge = (dx: number, dy: number, ax: number, ay: number, bx: number, by: number) => {
      if (inBounds(x + dx, y + dy) && tiles.has(idx(x + dx, y + dy))) return;
      path.moveTo(isoX(ax, ay), isoY(ax, ay, 3));
      path.lineTo(isoX(bx, by), isoY(bx, by, 3));
    };
    edge(0, -1, x, y, x + 1, y);
    edge(1, 0, x + 1, y, x + 1, y + 1);
    edge(0, 1, x + 1, y + 1, x, y + 1);
    edge(-1, 0, x, y + 1, x, y);
  }
  return path;
}

export function drawSearchArea(ctx: Ctx, ins: Inspection, f: InspectionForecast) {
  const color = visitColor[ins.kind];
  const checking = ins.state === 'climbing';
  ctx.save();
  ctx.beginPath();
  for (const i of f.visible) diamondPath(ctx, i % W, Math.floor(i / W), 1, 1, 3, 0.025);
  ctx.fillStyle = color + '24';
  ctx.fill();
  ctx.strokeStyle = color + '65';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  const outline = perimeter(f.visible);
  ctx.strokeStyle = '#201629';
  ctx.lineWidth = 4;
  ctx.stroke(outline);
  if (!checking) ctx.setLineDash([7, 4]);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke(outline);
  ctx.setLineDash([]);

  if (f.verdict === 'search') {
    for (const trail of f.trails) {
      ctx.beginPath();
      for (const i of trail) {
        const x = i % W + .5, y = Math.floor(i / W) + .5;
        ctx.lineTo(isoX(x, y), isoY(x, y, 3));
      }
      ctx.strokeStyle = '#19151f';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.setLineDash(ins.kind === 'pest' ? [2, 4] : [7, 3]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  if (!checking) {
    for (const ladder of ins.partner ? [ins, ins.partner] : [ins]) {
      const x = isoX(ladder.x + .5, ladder.y + .5), y = isoY(ladder.x + .5, ladder.y + .5, 3);
      ctx.beginPath();
      diamondPath(ctx, ladder.x, ladder.y, 1, 1, 3, .08);
      ctx.fillStyle = '#1b1622cc';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      for (const dx of [-6, 4]) ctx.fillRect(x + dx, y - 9, 2, 18);
      for (const dy of [-6, -1, 4]) ctx.fillRect(x - 4, y + dy, 8, 2);
    }
  }
  ctx.restore();
}

export function drawEvidence(ctx: Ctx, ins: Inspection, f: InspectionForecast) {
  ctx.save();
  for (const i of f.deckTiles) {
    ctx.fillStyle = '#ff3e593d';
    ctx.strokeStyle = '#ff677e';
    ctx.beginPath();
    diamondPath(ctx, i % W, Math.floor(i / W), 1, 1, 3, 0.035);
    ctx.fill();
    ctx.stroke();
  }
  for (const o of f.exposed) {
    const lost = f.confiscated.includes(o);
    if (ins.kind === 'power' && !lost) continue;
    const x = isoX(o.x + .5, o.y + .5) + (o.x === ins.x && o.y === ins.y ? 14 : 0);
    const y = isoY(o.x + .5, o.y + .5, 3);
    ctx.beginPath();
    diamondPath(ctx, o.x, o.y, 1, 1, 3, .07);
    ctx.fillStyle = lost ? '#ff365757' : '#ffc23a42';
    ctx.fill();
    ctx.strokeStyle = lost ? '#ff6679' : '#ffe273';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#211528';
    ctx.fillRect(x - 6, y + 1, 12, 12);
    ctx.fillStyle = ctx.strokeStyle;
    if (lost) {
      for (let i = -3; i <= 3; i++) {
        ctx.fillRect(x + i - 1, y + 6 + i, 2, 2);
        ctx.fillRect(x + i - 1, y + 6 - i, 2, 2);
      }
    } else {
      ctx.fillRect(x - 1, y + 3, 2, 5);
      ctx.fillRect(x - 1, y + 9, 2, 2);
    }
  }
  ctx.restore();
}
