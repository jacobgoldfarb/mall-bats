import { BUILD } from '../game/defs';
import { LAYOUT } from '../game/layout';
import type { GameState } from '../game/state';
import { dayOf, formatDate } from '../game/time';
import { lampAsleep } from '../game/encounters';
import { daylight } from './daylight';
import { BODY_FONT, DISPLAY_FONT, drawPerson, drawPet, type Ctx } from './draw';
import { isoX, isoY } from './iso';
import type { Renderer } from './renderer';
import { crewSprite } from './roster';

const PRINT_W = 512, PRINT_H = 342, BORDER = 12;
const W = PRINT_W - 2 * BORDER, H = 270;

// Long runs of plywood to remote stores shouldn't shrink the living room to a speck.
// Find the most furnished group in a lens-width, then take its centre.
function composition(s: GameState) {
  const points = s.objects.filter((o) => !BUILD[o.type].floor).map(({ x, y }) => ({ x: isoX(x, y), y: isoY(x + 0.5, y + 0.5) }));
  if (!points.length) points.push({ x: isoX(LAYOUT.hatch.x, LAYOUT.hatch.y), y: isoY(LAYOUT.hatch.x + 0.5, LAYOUT.hatch.y + 0.5) });
  let group = points.slice(0, 1);
  for (const p of points) {
    const local = points.filter((q) => Math.abs(p.x - q.x) < 190 && Math.abs(p.y - q.y) < 86);
    if (local.length > group.length) group = local;
  }
  const xs = group.map((p) => p.x), ys = group.map((p) => p.y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const zoom = Math.min(2, W / (right - left + 76), 200 / (bottom - top + 66));
  const horizon = Math.min(110, 140 - 30 * zoom);
  return { zoom, x: W / 2 - zoom * (left + right) / 2, y: horizon - zoom * ((top + bottom) / 2 - 16) };
}

function backdrop(ctx: Ctx, s: GameState, renderer: Renderer) {
  const { x, y, zoom } = composition(s);
  ctx.fillStyle = '#221933';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(zoom, zoom);
  renderer.drawHome(ctx, s, 0, daylight(s.time), (s.flags.blackoutUntil ?? 0) <= s.time);
  ctx.globalCompositeOperation = 'screen';
  for (const o of s.objects) {
    const { light, lightColor } = BUILD[o.type];
    if (!light || !lightColor || !o.powered || lampAsleep(s, o)) continue;
    const x = isoX(o.x, o.y), y = isoY(o.x + 0.5, o.y + 0.5, 16), r = light * 20;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(${lightColor},.55)`);
    glow.addColorStop(1, `rgba(${lightColor},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  ctx.restore();
  const shade = ctx.createRadialGradient(W / 2, H / 2, 48, W / 2, H / 2, 276);
  shade.addColorStop(0, '#32173220');
  shade.addColorStop(1, '#120826dd');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  const shadow = ctx.createLinearGradient(0, H - 100, 0, H);
  shadow.addColorStop(0, '#10091800');
  shadow.addColorStop(1, '#100918dd');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, H - 100, W, 100);
}

function lineup(ctx: Ctx, s: GameState) {
  const n = s.crew.length;
  const step = Math.min(60, (W - 40) / n);
  const scale = step / 26;
  s.crew.forEach((c, i) => {
    const offset = i - (n - 1) / 2;
    ctx.save();
    ctx.translate(Math.round(W / 2 + offset * step), H - 23 - Math.round(14 * (offset * 2 / n) ** 2));
    ctx.scale(scale, scale);
    drawPerson(ctx, 0, 0, c.look, { sprite: crewSprite(c), walking: false, t: 0, facingScreen: 0 });
    ctx.restore();
  });
  if (s.flags.ferret && s.pet) {
    ctx.save();
    ctx.translate(W / 2 + step / 2, H - 13);
    ctx.scale(2, 2);
    drawPet(ctx, { ...s.pet, layer: 1, moving: false, facing: Math.PI / 4 }, 0, 0, 0);
    ctx.restore();
  }
}

export function drawCrewPhoto(canvas: HTMLCanvasElement, s: GameState, renderer: Renderer) {
  const scale = 3;
  canvas.width = PRINT_W * scale;
  canvas.height = PRINT_H * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#fff5de';
  ctx.fillRect(0, 0, PRINT_W, PRINT_H);
  ctx.save();
  ctx.translate(BORDER, BORDER);
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  backdrop(ctx, s, renderer);
  lineup(ctx, s);
  ctx.font = `27px ${DISPLAY_FONT}`;
  for (const [i, color] of ['#eb4c94', '#2aa6a0', '#fff5de'].entries()) {
    ctx.fillStyle = color;
    ctx.fillText('MALL BATS', 10, 27 - i * 2, 130);
  }
  ctx.font = `20px ${DISPLAY_FONT}`;
  ctx.textAlign = 'right';
  const date = formatDate(dayOf(s.time)).slice(5).toUpperCase();
  ctx.fillStyle = '#411629';
  ctx.fillText(date, W - 9, 24);
  ctx.fillStyle = '#ffc14f';
  ctx.fillText(date, W - 10, 23);
  ctx.restore();

  ctx.font = `30px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#281932';
  ctx.fillText('NORTHGATE MALL', BORDER, 310, 280);
  ctx.font = `600 14px ${BODY_FONT}`;
  ctx.fillText(s.crew.map((c) => c.name).join('  ·  '), BORDER, 328, W);
  ctx.translate(PRINT_W - BORDER, 292);
  ctx.transform(1, 0, -0.42, 1, 0, 0);
  ['#ffc348', '#eb4c94', '#2aa6a0'].forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(-14 - i * 17, 0, 14, 18);
  });
}
