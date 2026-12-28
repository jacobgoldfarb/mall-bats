import { runtime } from '../game/engine/runtime';
import { LAYOUT } from '../game/layout';
import type { WorldCue } from '../game/ops';
import type { GameState } from '../game/state';
import { BODY_FONT, type Ctx } from './draw';
import { isoX, isoY } from './iso';

const fountain = LAYOUT.fixtures.find((f) => f.kind === 'fountain')!;

function splash(ctx: Ctx, x: number, y: number, p: number) {
  const waterX = isoX(fountain.x + fountain.w / 2, fountain.y + fountain.d / 2);
  const waterY = isoY(fountain.x + fountain.w / 2, fountain.y + fountain.d / 2, 10);
  const dx = waterX - x;
  const dy = waterY - y;
  for (let i = 0; i < 3; i++) {
    const u = (p - i * 0.08) * 2;
    if (u < 0 || u >= 1) continue;
    const cx = Math.round(x + (1 - u) * dx);
    const cy = Math.round(y + (1 - u) * dy - 15 * u - (36 + i * 5) * 4 * u * (1 - u));
    const w = 1 + Math.round(2 * Math.abs(Math.cos(10 * u)));
    ctx.fillStyle = '#773e24';
    ctx.fillRect(cx - w - 1, cy - 4, 2 * w + 2, 9);
    ctx.fillStyle = '#ffc93e';
    ctx.fillRect(cx - w, cy - 3, 2 * w, 6);
    ctx.fillStyle = '#fff4c5';
    ctx.fillRect(cx - w, cy - 3, w, 3);
  }
  if (p >= 0.4) return;
  const u = p / 0.4;
  for (let i = -3; i <= 3; i++) {
    ctx.fillStyle = i % 2 ? '#ceffff' : '#57e4ef';
    ctx.fillRect(waterX + Math.round(i * u * 7), waterY - Math.round((20 - Math.abs(i) * 3) * 4 * u * (1 - u)), 2, 3);
  }
}

function drawCue(ctx: Ctx, cue: WorldCue, p: number, effects: boolean, row: number) {
  const x = Math.round(isoX(cue.x, cue.y));
  const y = Math.round(isoY(cue.x, cue.y));
  ctx.globalAlpha = Math.min(1, (1 - p) * 4);
  if (cue.kind === 'build') {
    if (!effects) return;
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const d = 13 + 20 * p;
      ctx.fillStyle = i % 2 ? '#e6c48c' : '#fff5de';
      ctx.fillRect(x + Math.round(Math.cos(angle) * d), y + Math.round(Math.sin(angle) * d / 2 - 9 * 4 * p * (1 - p)), 3, 2);
    }
    return;
  }
  if (cue.kind === 'fountain' && effects) splash(ctx, x, y, p);
  const label = cue.kind === 'wish' ? '♥ ' + cue.name : '+$' + cue.cash;
  const py = y - (cue.kind === 'wish' ? 42 : 59) - 16 * row - (effects ? Math.round(15 * p) : 0);
  ctx.font = '600 12px ' + BODY_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#1b1622';
  ctx.strokeText(label, x, py);
  ctx.fillStyle = cue.kind === 'wish' ? '#ffb4d7' : '#ffdf66';
  ctx.fillText(label, x, py);
}

// Effects follow wall time so that fast shifts stay legible and paused purchases settle.
export class WorldFeedback {
  private playing: { cue: WorldCue; start: number; row: number }[] = [];
  private game?: GameState;
  // A hidden HUD has no visible layer. Consume its cues like offscreen events.
  draw(ctx: Ctx, s: GameState, layer: 0 | 1 | null, effects: boolean) {
    if (this.game !== s) {
      this.playing = [];
      this.game = s;
    }
    const queue = runtime(s).worldQueue;
    if (!queue.length && !this.playing.length) return;
    const now = performance.now();
    for (const cue of queue) {
      if (cue.layer !== layer) continue;
      // Two Bats can share a wish, or fish from the same tile.
      let row = 0;
      while (cue.kind !== 'build'
        && this.playing.some(({ cue: other, row: occupied }) =>
          row === occupied && cue.kind === other.kind && other.x === cue.x && other.y === cue.y
        )) row++;
      this.playing.push({ cue, start: now, row });
    }
    queue.length = 0;
    ctx.save();
    this.playing = this.playing.filter(({ cue, start, row }) => {
      const p = (now - start) / (cue.kind === 'build' ? 380 : cue.kind === 'wish' ? 1700 : 1000);
      if (p >= 1 || cue.layer !== layer) return false;
      drawCue(ctx, cue, p, effects, row);
      return true;
    });
    ctx.restore();
  }
}
