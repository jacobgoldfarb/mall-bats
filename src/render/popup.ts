import { popupFixtures, type Fixture, type RoomDef } from '../game/layout';
import { box, diamondPath, DISPLAY_FONT, isoText, type Ctx } from './draw';
import { isoX, isoY } from './iso';
import { drawPropSprite } from './sprites';

// Stock is window dressing. Nothing here comes out of the player's ceiling.
const lots = [
  'till',
  'electronics',
  'toys',
  'seat',
  'gifts',
  'appliances',
  'tv',
  'bedding',
  'records',
  'lamp',
  'fridge',
  'games',
  'boxes',
] as const;
const stock = new Map<number, typeof lots[number]>();
for (const fixtures of popupFixtures) {
  fixtures.forEach((f, i) => stock.set(f.id, lots[i] ?? 'boxes'));
}

const holiday = { rug: '#276256', felt: '#b82945', trim: '#12635a', bulbs: ['#ffcc46', '#78ffcb', '#ff5878', '#fff1aa'] };
const halloween = { rug: '#593562', felt: '#703f89', trim: '#331e44', bulbs: ['#ff922f', '#e087ff', '#ccff66', '#ffd554'] };
export type PopupPalette = typeof holiday;
export const popupPalette = (name: string) => name === 'Haunt Hut' ? halloween : holiday;

export function popupGarland(ctx: Ctx, x: number, y: number, dir: 'N' | 'W', palette: PopupPalette) {
  ctx.save();
  // West edges run right to left on screen. Start at their far endpoint.
  if (dir === 'W') y++;
  ctx.translate(isoX(x, y), isoY(x, y, 17));
  ctx.transform(1, dir === 'N' ? 0.5 : -0.5, 0, 1, 0, 0);
  for (let i = 0; i < 32; i += 4) {
    const drop = Math.min(i, 28 - i) >> 1;
    ctx.fillStyle = palette.trim;
    ctx.fillRect(i, drop, 4, 5);
    ctx.fillStyle = i % 8 ? palette.rug : palette.felt;
    ctx.fillRect(i + 1, drop + 1, 3, 3);
  }
  ctx.fillStyle = '#ffc755';
  ctx.fillRect(14, 7, 4, 5);
  ctx.restore();
}

// A portable runner hides the previous tenant's flooring. Keep the old
// tiles visible around the edges of the room, even in the two-tile shops.
export function popupRug(ctx: Ctx, room: RoomDef, palette: PopupPalette) {
  const w = room.x1 - room.x0 + 1;
  const d = room.y1 - room.y0 + 1;
  const trim = Math.min(0.7, w * 0.12);
  const felt = palette.rug;
  ctx.save();
  ctx.globalAlpha = 0.88;
  for (const [inset, color] of [[0, '#37263a'], [0.04, felt], [0.13, '#e2ab68'], [0.18, felt]] as const) {
    ctx.beginPath();
    diamondPath(ctx, room.x0, room.y0, w, d, 0, trim + inset);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.fillStyle = palette === halloween ? '#ae6881' : '#59917c';
  for (let x = room.x0 + 1; x <= room.x1; x++) {
    for (let y = room.y0 + 1; y <= room.y1; y++) {
      const px = isoX(x, y), py = isoY(x, y);
      ctx.fillRect(px - 4, py - 1, 8, 2);
      ctx.fillRect(px - 1, py - 2, 2, 4);
    }
  }
  ctx.restore();
}

function lights(ctx: Ctx, width: number, palette: PopupPalette, t: number, on: boolean) {
  const count = Math.floor(width / 7);
  for (let i = 0; i <= count; i++) {
    const x = Math.round(i * width / count);
    const y = Math.round(2 * Math.abs(Math.sin(i * Math.PI * 2 / count)));
    ctx.fillStyle = '#302037';
    ctx.fillRect(x - 2, y, 4, 4);
    ctx.fillStyle = on ? palette.bulbs[i % 4] : '#766370';
    ctx.fillRect(x - 1.5, y + 1, 3, 3);
    if (on && Math.floor(t / 14 + i) % 5 === 0) {
      ctx.fillStyle = '#fffbe3';
      ctx.fillRect(x - 1, y + 1, 2, 2);
    }
  }
}

// A painted plank with mismatched tape, wired up over the old light box.
export function popupSign(ctx: Ctx, name: string, x: number, y: number, dir: 'x' | 'y', length: number, t: number, powered: boolean) {
  const palette = popupPalette(name);
  const w = Math.round(length * 32);
  ctx.save();
  ctx.translate(isoX(x, y), isoY(x, y, 40));
  ctx.transform(1, dir === 'x' ? 0.5 : -0.5, 0, 1, 0, 0);
  ctx.translate(-w / 2, 0);
  ctx.fillStyle = '#361b32';
  ctx.fillRect(-1, -12, w + 2, 24);
  ctx.fillStyle = palette.trim;
  ctx.fillRect(0, -11, w, 22);
  ctx.fillStyle = palette.felt;
  ctx.fillRect(2, -9, w - 4, 18);
  ctx.fillStyle = '#ffcf75';
  ctx.fillRect(2, -9, w - 4, 1);
  ctx.fillRect(2, 8, w - 4, 1);
  ctx.fillStyle = '#dfc396';
  ctx.fillRect(4, -13, 6, 6);
  ctx.fillRect(w - 10, -13, 6, 6);
  ctx.translate(3, 9);
  lights(ctx, w - 6, palette, t, powered);
  ctx.restore();
  isoText(ctx, name.toUpperCase(), x, y, 40, dir, 10, powered ? '#fff4cc' : '#c2b7b0', { maxWidth: w - 6 });
}

// A crooked price card clipped to the merchandise.
function ticket(ctx: Ctx, x: number, y: number, text: string, tilt: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const w = text.length * 4 + 6;
  ctx.fillStyle = '#492235';
  ctx.fillRect(-w / 2 - 1, -6, w + 2, 13);
  ctx.fillStyle = '#ffdb56';
  ctx.fillRect(-w / 2, -5, w, 10);
  ctx.fillStyle = '#f6ead2';
  ctx.fillRect(-3, -7, 6, 3);
  ctx.fillStyle = '#892034';
  ctx.font = '10px ' + DISPLAY_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0.5, w - 2);
  ctx.restore();
}

// Folding tables with a striped cloth. All coordinates stay inside a single
// shop fixture so customers can walk right up to a display on either side.
function table(ctx: Ctx, x: number, y: number, palette: PopupPalette) {
  ctx.beginPath();
  diamondPath(ctx, x, y, 1, 1, 0, 0.04);
  ctx.fillStyle = '#311d3638';
  ctx.fill();
  for (const dx of [0.14, 0.8]) for (const dy of [0.14, 0.8]) box(ctx, x + dx, y + dy, 0.07, 0.07, 10, '#695063');
  box(ctx, x + 0.05, y + 0.05, 0.9, 0.9, 2, palette.trim, 5);
  box(ctx, x + 0.05, y + 0.05, 0.9, 0.9, 2, '#fff1c9', 7);
  box(ctx, x + 0.05, y + 0.05, 0.9, 0.9, 6, palette.felt, 9);
}

export function popupDisplay(ctx: Ctx, f: Fixture, palette: PopupPalette, t: number, powered: boolean) {
  const october = palette === halloween;
  const { x, y, w, d } = f;
  const px = isoX(x + w / 2, y + d / 2);
  const py = isoY(x + w / 2, y + d / 2);
  const lot = stock.get(f.id);
  if (!lot) return;
  const prop = (id: string, dx = 0, dy = 0, z = 0, dim = false) =>
    drawPropSprite(ctx, id, x + (w - 1) / 2 + dx, y + (d - 1) / 2 + dy, { z, dim, seed: f.seed });
  switch (lot) {
    case 'till':
      drawPropSprite(ctx, w > 1 ? 'fixture.counter.wide' : 'fixture.counter', x, y, { w, d });
      ctx.save();
      ctx.translate(px - 9 * (w + 1), py - 12);
      ctx.transform(1, 0.5, 0, 1, 0, 0);
      lights(ctx, 17 * w, palette, t, powered);
      ctx.restore();
      ticket(ctx, px + 6, py + 1, 'SALE', -0.1);
      break;
    case 'electronics':
      table(ctx, x, y, palette);
      prop('build.scanner', -0.18, 0.1, 15);
      prop('build.lava_lamp', 0.06, -0.25, 15, !powered);
      prop('build.tamagotchi', 0.19, 0.16, 15);
      ticket(ctx, px - 5, py - 3, 'AS IS', 0.1);
      break;
    case 'toys':
      table(ctx, x, y, palette);
      prop('build.raccoon', -0.08, -0.14, 15);
      // A ribbon makes the decoy raccoon a gift.
      if (!october) {
        ctx.fillStyle = '#a21d36';
        ctx.fillRect(px - 5, py - 31, 13, 4);
        ctx.fillRect(px - 2, py - 28, 2, 4);
        ctx.fillRect(px + 3, py - 28, 2, 3);
        ctx.fillStyle = '#ff4057';
        ctx.fillRect(px - 5, py - 32, 4, 5);
        ctx.fillRect(px + 4, py - 32, 4, 5);
        ctx.fillStyle = '#ffcd47';
        ctx.fillRect(px, py - 31, 3, 3);
      }
      prop('build.tamagotchi', 0.05, 0.23, 15);
      ticket(ctx, px + 7, py - 4, '$5', -0.15);
      break;
    case 'seat':
      prop('build.bean_bag', -0.08, -0.08);
      ticket(ctx, px + 9, py - 12, '$9', 0.15);
      break;
    case 'gifts':
      prop(october ? 'fixture.pumpkins' : 'fixture.presents');
      break;
    case 'appliances':
      table(ctx, x, y, palette);
      prop('build.heater', -0.16, -0.1, 15);
      prop('build.fan', 0.2, -0.1, 15);
      break;
    case 'tv':
      prop('build.tv', 0, 0, 0, !powered);
      ticket(ctx, px, py - 4, 'WORKS!', -0.09);
      break;
    case 'bedding':
      prop('build.futon');
      break;
    case 'records':
      prop('fixture.cdbin');
      ticket(ctx, px, py - 4, '$1', 0.12);
      break;
    case 'lamp':
      prop('build.crate');
      prop('build.lamp', 0, 0, 20, !powered);
      break;
    case 'fridge':
      prop('build.fridge');
      ticket(ctx, px, py - 13, '$20', -0.1);
      break;
    case 'games':
      prop('build.dartboard');
      break;
    case 'boxes':
      prop('fixture.boxes');
  }
}
