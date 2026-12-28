import { placeSpeech, type Speech, type SpeechBounds } from './speech';
import type { Look, Pet } from '../game/state';
import { isoX, isoY, shade } from './iso';
import { characterSprite, drawCharacterFrame, screenDirection, type CharacterSprite } from './sprites';

export type Ctx = CanvasRenderingContext2D;

export function diamondPath(p: Path2D | Ctx, x: number, y: number, w = 1, d = 1, z = 0, inset = 0) {
  p.moveTo(isoX(x + inset, y + inset), isoY(x + inset, y + inset, z));
  p.lineTo(isoX(x + w - inset, y + inset), isoY(x + w - inset, y + inset, z));
  p.lineTo(isoX(x + w - inset, y + d - inset), isoY(x + w - inset, y + d - inset, z));
  p.lineTo(isoX(x + inset, y + d - inset), isoY(x + inset, y + d - inset, z));
  p.closePath();
}

export function box(ctx: Ctx, x: number, y: number, w: number, d: number, h: number, color: string, z0 = 0,
  opts: { top?: string; left?: string; right?: string; stroke?: boolean } = {})
{
  const ax = isoX(x, y);
  const bx = isoX(x + w, y);
  const cx = isoX(x + w, y + d);
  const dx = isoX(x, y + d);
  const ay = isoY(x, y);
  const by = isoY(x + w, y);
  const cy = isoY(x + w, y + d);
  const dy = isoY(x, y + d);
  const z1 = z0 + h;
  ctx.fillStyle = opts.left ?? shade(color, -0.22);
  ctx.beginPath();
  ctx.moveTo(dx, dy - z0);
  ctx.lineTo(cx, cy - z0);
  ctx.lineTo(cx, cy - z1);
  ctx.lineTo(dx, dy - z1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = opts.right ?? shade(color, -0.38);
  ctx.beginPath();
  ctx.moveTo(bx, by - z0);
  ctx.lineTo(cx, cy - z0);
  ctx.lineTo(cx, cy - z1);
  ctx.lineTo(bx, by - z1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = opts.top ?? shade(color, 0.08);
  ctx.beginPath();
  ctx.moveTo(ax, ay - z1);
  ctx.lineTo(bx, by - z1);
  ctx.lineTo(cx, cy - z1);
  ctx.lineTo(dx, dy - z1);
  ctx.closePath();
  ctx.fill();
  if (opts.stroke) {
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
}

export function centeredBox(ctx: Ctx, tx: number, ty: number, size: number, h: number, color: string, z0 = 0,
  opts?: Parameters<typeof box>[8])
{
  const o = (1 - size) / 2;
  box(ctx, tx + o, ty + o, size, size, h, color, z0, opts);
}

export function rectBox(ctx: Ctx, tx: number, ty: number, w: number, d: number, h: number, color: string, z0 = 0,
  opts?: Parameters<typeof box>[8])
{
  box(ctx, tx + (1 - w) / 2, ty + (1 - d) / 2, w, d, h, color, z0, opts);
}

export function facePath(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number) {
  ctx.moveTo(isoX(x0, y0), isoY(x0, y0, z0));
  ctx.lineTo(isoX(x1, y1), isoY(x1, y1, z0));
  ctx.lineTo(isoX(x1, y1), isoY(x1, y1, z1));
  ctx.lineTo(isoX(x0, y0), isoY(x0, y0, z1));
  ctx.closePath();
}

export function faceQuad(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  facePath(ctx, x0, y0, x1, y1, z0, z1);
  ctx.fill();
}

export function ellipse(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export type WorkMotion = 'rummage' | 'jiggle' | 'sway' | 'hammer' | 'pitch';

export interface PersonOpts {
  walking: boolean;
  t: number;
  facingScreen: number;
  facing?: number;
  sprite?: string | CharacterSprite;
  crouch?: boolean;
  lift?: number;
  sleeping?: boolean;
  alpha?: number;
  segway?: boolean;
  flash?: boolean;
  dog?: boolean;
  mop?: boolean;
  ladder?: boolean;
  work?: WorkMotion;
}

function drawLadder(ctx: Ctx, px: number, py: number) {
  ctx.strokeStyle = '#b8b8b8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px - 9, py);
  ctx.lineTo(px - 11, py - 40);
  ctx.moveTo(px - 3, py);
  ctx.lineTo(px - 5, py - 40);
  for (let i = 1; i < 6; i++) {
    ctx.moveTo(px - 9 - i * 0.33, py - i * 7);
    ctx.lineTo(px - 3 - i * 0.33, py - i * 7);
  }
  ctx.stroke();
}

const WALK_FPS = 0.3;

function workPose(motion: WorkMotion | undefined, t: number) {
  switch (motion) {
    case 'rummage':
      return { bend: Math.round(6 * Math.max(0, Math.sin(t * 0.12))), lean: 0, shift: 0 };
    case 'jiggle':
      return { bend: 0, lean: 0, shift: Math.sin(t * 0.08) > 0.2 ? Math.round(Math.sin(t * 1.3) * 1.5) : 0 };
    case 'sway':
      return { bend: 0, lean: Math.round(Math.sin(t * 0.14) * 3), shift: 0 };
    case 'hammer':
      return { bend: Math.round(2 * Math.abs(Math.sin(t * 0.35))), lean: 0, shift: 0 };
    case 'pitch':
      return { bend: Math.round(Math.max(0, Math.sin(t * 0.09))), lean: Math.round(Math.sin(t * 0.045)), shift: 0 };
    default:
      return { bend: 0, lean: 0, shift: 0 };
  }
}

// Fold a few rows at the knees and waist. Keep the face and shoes at their native resolution.
function drawBentFrame(ctx: Ctx, sprite: CharacterSprite, px: number, py: number, dir: number, col: number, bend: number, lean: number) {
  const { frame, footY, img } = sprite;
  const x = Math.round(px - frame / 2);
  const y = Math.round(py - footY);
  let bottom = frame;
  for (let i = 0; i <= 4; i++) {
    const top = i === 4 ? 0 : footY - 7 - i * 5;
    const drop = Math.round(bend * i / 4);
    const dx = Math.round(lean * i / 4);
    const h = bottom - top - drop;
    ctx.drawImage(img, col * frame, dir * frame + top, frame, h, x + dx, y + top + drop, frame, h);
    bottom = top + drop;
  }
}

function drawNote(ctx: Ctx, px: number, py: number, t: number) {
  const rise = (t * 0.02) % 1;
  const x = Math.round(px + 9 + Math.sin(rise * 6) * 2);
  const y = Math.round(py - 38 - rise * 14);
  ctx.save();
  ctx.globalAlpha = 1 - rise;
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(x, y - 6, 1, 6);
  ctx.fillRect(x + 1, y - 6, 3, 1);
  ctx.fillRect(x + 3, y - 5, 1, 1);
  ctx.fillRect(x - 2, y - 1, 3, 2);
  ctx.restore();
}

function drawSpritePerson(ctx: Ctx, sprite: CharacterSprite, px: number, py: number, o: PersonOpts) {
  const dir = screenDirection(o.facing ?? Math.PI / 4);
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  ellipse(ctx, px, py, 9, 4, 'rgba(0,0,0,0.28)');
  if (o.sleeping) {
    ctx.translate(Math.round(px), Math.round(py) - 6);
    ctx.rotate(-Math.PI / 2);
    drawCharacterFrame(ctx, sprite, 0, sprite.footY - sprite.frame / 2, 0, 0);
    ctx.restore();
    return;
  }
  const frame = Math.floor(o.t * WALK_FPS);
  const sneaking = o.crouch && o.walking && sprite.sneak > 0;
  const col = sneaking ? 1 + sprite.walk + (frame % sprite.sneak) : o.walking && sprite.walk ? 1 + (frame % sprite.walk) : 0;
  const motion = o.walking ? undefined : o.work;
  const pose = workPose(motion, o.t);
  const crouch = o.lift !== undefined ? 1 - o.lift : o.crouch && !sneaking ? 1 : 0;
  const bend = Math.min(10, Math.round(crouch * 6) + pose.bend);
  const lean = pose.lean + Math.round((o.lift ?? 0) * o.facingScreen * 2);
  if (bend || lean) drawBentFrame(ctx, sprite, px + pose.shift, py, dir, col, bend, lean);
  else drawCharacterFrame(ctx, sprite, px + pose.shift, py, dir, col);
  ctx.restore();
  if (motion === 'sway') drawNote(ctx, px, py, o.t);
  if (o.ladder) drawLadder(ctx, px, py);
  if (o.dog) {
    const flip = o.facingScreen < 0 ? -1 : 1;
    const dog = characterSprite('char.npc.dog');
    if (dog) drawCharacterFrame(ctx, dog, px - 14 * flip, py + 4, dir, o.walking && dog.walk ? 1 + (frame % dog.walk) : 0);
    else drawDog(ctx, px - 12 * flip, py + 3, o.t, o.walking, flip);
  }
}

export function drawPet(ctx: Ctx, pet: Pet, px: number, py: number, t: number) {
  const sprite = characterSprite('char.npc.bandit');
  if (!sprite) return;
  const dir = screenDirection(pet.facing);
  const side = dir === 2 || dir === 6;
  ellipse(ctx, px, py, pet.napping ? 9 : side ? 10 : 7, side && !pet.napping ? 2.5 : 3.5, 'rgba(20,14,30,0.28)');
  // Bandit's last two columns are a nose twitch with a blink and a curled nap.
  let col = 0;
  if (pet.napping) col = sprite.walk + 2;
  else if (pet.moving) col = 1 + (Math.floor(t * WALK_FPS * 1.5) % sprite.walk);
  else if (t % 108 >= 104) col = sprite.walk + 1;
  drawCharacterFrame(ctx, sprite, px, py, dir, col);
  if (pet.layer === 0 && pet.raid) {
    // A golden morsel tucked under his nose on the way back to the vent.
    const x = Math.round(px) + (dir === 1 ? 13 : -13);
    const y = Math.round(py) - (pet.moving ? 3 : 4);
    ctx.fillStyle = '#80532f';
    ctx.fillRect(x - 2, y, 6, 4);
    ctx.fillStyle = '#ffc93e';
    ctx.fillRect(x - 1, y, 4, 3);
    ctx.fillStyle = '#fff27d';
    ctx.fillRect(x - 1, y, 2, 1);
  }
  if (!pet.napping) return;
  const rise = (t * 0.015) % 1;
  ctx.save();
  ctx.globalAlpha = 1 - rise;
  ctx.fillStyle = '#e8f0ff';
  ctx.font = `600 9px ${BODY_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('z', px + 6 + rise * 3, py - 14 - rise * 8);
  ctx.restore();
}

export function drawPerson(ctx: Ctx, px: number, py: number, look: Look, o: PersonOpts) {
  const sprite = typeof o.sprite === 'string' ? characterSprite(o.sprite) : o.sprite;
  if (sprite) return drawSpritePerson(ctx, sprite, px, py, o);
  const s = look.build;
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  ellipse(ctx, px, py, 7 * s, 3.4 * s, 'rgba(0,0,0,0.28)');
  if (o.sleeping) {
    ctx.translate(px, py - 3);
    ellipse(ctx, 0, 0, 11, 4.5, look.top);
    ellipse(ctx, -9, -1.5, 4.2, 3.6, look.skin);
    ctx.fillStyle = look.hair;
    ctx.beginPath();
    ctx.arc(-10.5, -2.5, 3.6, Math.PI * 0.8, Math.PI * 1.9);
    ctx.fill();
    ctx.restore();
    return;
  }
  const crouch = o.crouch ? 6 : 0;
  const flip = o.facingScreen < 0 ? -1 : 1;
  const step = o.walking ? Math.sin(o.t * 0.35) : 0;
  const bob = o.walking ? Math.abs(Math.cos(o.t * 0.35)) * 1.2 : 0;
  const y0 = py - bob;

  if (o.segway) {
    ctx.fillStyle = '#222';
    ctx.fillRect(px - 7, py - 3, 14, 3);
    ellipse(ctx, px - 6, py - 1, 2.5, 2.5, '#111');
    ellipse(ctx, px + 6, py - 1, 2.5, 2.5, '#111');
    ctx.fillStyle = '#555';
    ctx.fillRect(px + 3 * flip, py - 24, 1.6, 22);
    ctx.fillRect(px + 1 * flip - 3, py - 25, 7, 1.6);
  }
  const legTop = y0 - 10 + crouch * 0.5;
  const footY = o.segway ? py - 3 : y0;
  ctx.fillStyle = look.bottom;
  if (!o.segway && o.walking) {
    ctx.fillRect(px - 3.8, legTop, 3, footY - legTop - step * 1.6);
    ctx.fillRect(px + 0.8, legTop, 3, footY - legTop + step * 1.6 - 0.4);
  } else {
    ctx.fillRect(px - 3.8, legTop, 3, footY - legTop);
    ctx.fillRect(px + 0.8, legTop, 3, footY - legTop);
  }
  ctx.fillStyle = look.shoes;
  ctx.fillRect(px - 4.3, footY - 1.6 - (o.walking && !o.segway ? step * 1.6 : 0), 3.8, 1.8);
  ctx.fillRect(px + 0.5, footY - 1.6 + (o.walking && !o.segway ? step * 1.6 : 0), 3.8, 1.8);

  const bodyTop = y0 - 22 * s + crouch;
  ctx.fillStyle = look.top;
  roundRect(ctx, px - 5.8 * s, bodyTop, 11.6 * s, 13 * s - crouch * 0.2, 3.2);
  ctx.fill();
  ctx.fillStyle = shade(look.top, -0.25);
  ctx.fillRect(px - 5.8 * s, bodyTop + 9 * s, 11.6 * s, 1.4);
  const armSwing = o.walking ? step * 2 : 0;
  ctx.fillStyle = shade(look.top, -0.12);
  roundRect(ctx, px - 7.6 * s, bodyTop + 1.5 + armSwing, 2.6, 9, 1.3);
  ctx.fill();
  roundRect(ctx, px + 5 * s, bodyTop + 1.5 - armSwing, 2.6, 9, 1.3);
  ctx.fill();
  ctx.fillStyle = look.skin;
  ctx.fillRect(px - 7.6 * s, bodyTop + 9.8 + armSwing, 2.6, 2);
  ctx.fillRect(px + 5 * s, bodyTop + 9.8 - armSwing, 2.6, 2);

  if (o.flash) {
    ctx.fillStyle = '#333';
    ctx.fillRect(px + 5 * flip * s, bodyTop + 7, 5 * flip, 2.4);
    ellipse(ctx, px + 10 * flip * s, bodyTop + 8.2, 1.6, 1.6, '#fff8c0');
  }
  if (o.mop) {
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(px + 6 * flip, bodyTop + 5);
    ctx.lineTo(px + 12 * flip, py);
    ctx.stroke();
    ellipse(ctx, px + 12 * flip, py, 3.5, 1.5, '#ddd');
  }
  if (o.ladder) drawLadder(ctx, px, py);

  const headY = bodyTop - 4.6 * s;
  ellipse(ctx, px, headY, 4.7 * s, 4.9 * s, look.skin);
  ctx.fillStyle = look.hair;
  ctx.beginPath();
  switch (look.hairStyle) {
    case 0:
      ctx.arc(px, headY - 0.8, 4.9 * s, Math.PI, Math.PI * 2);
      break;
    case 1:
      ctx.arc(px, headY - 0.6, 5.1 * s, Math.PI * 0.85, Math.PI * 2.15);
      ctx.rect(px - 5 * s, headY - 1, 2, 7);
      ctx.rect(px + 3 * s, headY - 1, 2, 7);
      break;
    case 2:
      ctx.arc(px, headY - 1.2, 5 * s, Math.PI, Math.PI * 2);
      ctx.moveTo(px - 5 * s, headY - 1);
      ctx.lineTo(px + 1.5 * flip, headY + 2.5);
      ctx.lineTo(px + 5 * s, headY - 1);
      break;
    case 3:
      ctx.arc(px, headY - 1.4, 5.3 * s, Math.PI * 0.9, Math.PI * 2.1);
      ctx.arc(px, headY - 5.5, 2.4, 0, Math.PI * 2);
      break;
    default:
      ctx.arc(px, headY - 0.4, 5 * s, Math.PI * 0.95, Math.PI * 2.05);
      ctx.rect(px - 5.2 * s, headY - 1, 10.4 * s, 9);
  }
  ctx.fill();
  if (look.hat) {
    ctx.fillStyle = look.hatColor ?? '#222';
    ctx.beginPath();
    if (look.hat === 'beanie' || look.hat === 'hood') {
      ctx.arc(px, headY - 1.5, 5.3 * s, Math.PI, Math.PI * 2);
      ctx.fill();
      if (look.hat === 'hood') {
        ctx.fillStyle = look.top;
        ctx.beginPath();
        ctx.arc(px, headY - 0.5, 5.8 * s, Math.PI * 0.8, Math.PI * 2.2);
        ctx.fill();
        ellipse(ctx, px + flip * 0.8, headY + 0.8, 3.4, 3.6, look.skin);
      }
    } else if (look.hat === 'visor') {
      ctx.fillRect(px - 5 * s, headY - 3.6, 10 * s, 2);
      ctx.fillRect(px + (flip > 0 ? 2 : -8), headY - 2.2, 6, 1.6);
    } else if (look.hat === 'hardhat') {
      ctx.arc(px, headY - 1.6, 5.6 * s, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(px - 6.8 * s, headY - 2.2, 13.6 * s, 1.6);
    } else {
      ctx.arc(px, headY - 1.4, 5.1 * s, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(px + (flip > 0 ? 1 : -8), headY - 2.6, 7, 1.8);
      if (look.hat === 'trucker') {
        ctx.fillStyle = '#fff';
        ctx.fillRect(px - 2.5, headY - 5.5, 5, 2.4);
      }
    }
  }
  ctx.fillStyle = '#1a1a1a';
  if (o.facingScreen !== 0) {
    ctx.fillRect(px + flip * 1.6 - 0.6, headY - 0.2, 1.2, 1.4);
    ctx.fillRect(px + flip * 3.6 - 0.6, headY - 0.2, 1.1, 1.4);
  }
  ctx.restore();

  if (o.dog) drawDog(ctx, px - 12 * flip, py + 3, o.t, o.walking, flip);
}

export function drawDog(ctx: Ctx, px: number, py: number, t: number, walking: boolean, flip: number) {
  ellipse(ctx, px, py, 7, 2.6, 'rgba(0,0,0,0.25)');
  const b = walking ? Math.sin(t * 0.5) * 1.2 : 0;
  ctx.fillStyle = '#5a3a1a';
  ctx.fillRect(px - 5, py - 6, 2, 6 + b);
  ctx.fillRect(px + 3, py - 6, 2, 6 - b);
  roundRect(ctx, px - 7, py - 11, 14, 6, 3);
  ctx.fill();
  ctx.fillStyle = '#2a1a0a';
  roundRect(ctx, px + 4 * flip - 3, py - 15, 7, 6, 2.5);
  ctx.fill();
  ctx.fillRect(px + 8 * flip - (flip < 0 ? 3 : 0), py - 12.5, 3, 3);
  ctx.fillStyle = '#5a3a1a';
  ctx.fillRect(px - 8 * flip - 1, py - 13 + Math.sin(t * 0.8) * 1.5, 2, 4);
}

export const BODY_FONT = '"Pixelify Bats", Verdana, sans-serif';
export const DISPLAY_FONT = '"Jersey 10", "Pixelify Bats", "Arial Black", sans-serif';

export function bubble(ctx: Ctx, x: number, y: number, text: string, tone?: Speech['tone']) {
  drawSpeech(ctx, [{ x, y, text, tone }], 1, []);
}

const speechColors = { alert: '#ba1745', happy: '#83e8a3', info: '#ffd467', home: '#baf7e7', neutral: '#fff9eb' };

export function drawSpeech(ctx: Ctx, lines: Speech[], zoom: number, occupied: SpeechBounds[]) {
  if (!lines.length) return;
  const scale = Math.max(12 / zoom, Math.min(10, 18 / zoom)) / 10;
  ctx.save();
  const font = `600 10px ${BODY_FONT}`;
  ctx.font = font;
  const placed = placeSpeech(lines, (text) => ctx.measureText(text).width, scale, occupied);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  for (const { line, rows, x, y, width, height } of placed) {
    const { tone, below } = line;
    const bg = below ? '#282335' : speechColors[tone ?? 'neutral'];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const tail = (line.x - x) / scale;
    const tip = (line.y - y) / scale;
    ctx.fillStyle = 'rgba(13,10,18,.48)';
    roundRect(ctx, 1, 2, width, height, 5);
    ctx.fill();
    roundRect(ctx, 0, 0, width, height, 5);
    ctx.fillStyle = bg;
    ctx.strokeStyle = below ? '#b0a4bc' : '#181323';
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.fill();
    ctx.stroke();
    if (!below) {
      ctx.beginPath();
      ctx.moveTo(tail - 4, height - 0.5);
      ctx.lineTo(tail, tip);
      ctx.lineTo(tail + 3, height - 0.5);
      ctx.stroke();
      ctx.fill();
    }
    if (below) {
      ctx.font = `600 9px ${BODY_FONT}`;
      ctx.fillStyle = '#cbb5e8';
      ctx.fillText('↓ ' + below, width / 2, 9);
    }
    ctx.font = font;
    ctx.fillStyle = below ? '#f5edf9' : tone === 'alert' ? '#fff' : '#181323';
    rows.forEach((row, i) => ctx.fillText(row, width / 2, (below ? 20 : 9) + i * 12));
    ctx.restore();
  }
  ctx.restore();
}

export function isoText(ctx: Ctx, text: string, x: number, y: number, z: number, dir: 'x' | 'y', size: number, color: string,
  opts: { glow?: string; maxWidth?: number } = {})
{
  ctx.save();
  ctx.translate(isoX(x, y), isoY(x, y, z));
  ctx.transform(1, dir === 'x' ? 0.5 : -0.5, 0, 1, 0, 0);
  ctx.font = `${size * 1.3}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (opts.glow) {
    ctx.shadowColor = opts.glow;
    ctx.shadowBlur = 8;
  }
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0, opts.maxWidth);
  ctx.restore();
}

export function departmentSign(ctx: Ctx, text: string, x: number, y: number, z: number, dir: 'x' | 'y', length: number, color: string) {
  const dx = dir === 'x' ? length / 2 : 0;
  const dy = dir === 'y' ? length / 2 : 0;
  faceQuad(ctx, x - dx, y - dy, x + dx, y + dy, z - 8, z + 8, color);
  faceQuad(ctx, x - dx, y - dy, x + dx, y + dy, z - 8, z - 6, '#e6c48c');
  isoText(ctx, text, x, y, z + 1, dir, 9, '#fbf6ec', { maxWidth: length * 29 });
}
