import { LAYOUT, idx, type Fixture } from '../game/layout';
import { hash2 } from '../game/rng';
import { bootprints, mopAt } from '../game/slush';
import type { GameState } from '../game/state';
import { dayOf, phaseAt } from '../game/time';
import type { Weather } from '../game/weather';
import { BODY_FONT, diamondPath, DISPLAY_FONT, ellipse, type Ctx } from './draw';
import { isoX, isoY } from './iso';
import { characterSprite, drawCharacterFrame, drawPixelPatch } from './sprites';

export { lightsOutForGood } from '../game/lastShift';

interface Drawable {
  depth: number;
  order: number;
  fn: () => void;
}

// Like the lunch regular, these background characters have no collision,
// conversations or sight lines. World time drives their entrances and exits.
function passerby(ctx: Ctx, items: Drawable[], id: string, x: number, y: number, dir: number, t: number, opacity = 1) {
  const sprite = characterSprite(id);
  if (!sprite || opacity <= 0) return;
  items.push({ depth: x + y, order: 3, fn: () => {
    ctx.save();
    ctx.globalAlpha = Math.min(1, opacity);
    const px = isoX(x, y);
    const py = isoY(x, y);
    ellipse(ctx, px, py, 9, 4, '#1b162244');
    drawCharacterFrame(ctx, sprite, px, py, dir, t && sprite.walk ? 1 + Math.floor(t * 0.3) % sprite.walk : 0);
    ctx.restore();
  } });
}

// The beige car west of the crosswalk. The owner arrives just before
// 2:20, stops at the driver's window, and walks back the same way.
function sunfireOwner(ctx: Ctx, items: Drawable[], t: number, age: number) {
  if (!(age >= 4 && age < 36)) return;
  const progress = Math.min(14, age - 4, 36 - age);
  const walking = progress < 14;
  const y = 23.5 + Math.min(progress, 6) * 0.5;
  const x = 22.5 - Math.max(0, progress - 6) * 0.27;
  const dir = age < 20 ? progress < 6 ? 7 : 5 : progress < 6 ? 3 : 1;
  passerby(ctx, items, 'char.shopper.dad', x, y, walking ? dir : 5, walking ? t : 0, progress);
}

function headlights(ctx: Ctx, x: number, y: number) {
  for (const [px, py] of [[x - 35, y], [x - 17, y + 9]]) {
    ctx.save();
    ctx.translate(px, py);
    ctx.transform(1, -0.5, 0, 1, 0, 0);
    const beam = ctx.createLinearGradient(0, 0, -40, 0);
    beam.addColorStop(0, '#fff27dbb');
    beam.addColorStop(1, '#fff27d00');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(2, -2);
    ctx.lineTo(-40, -9);
    ctx.lineTo(-40, 11);
    ctx.lineTo(2, 3);
    ctx.fill();
    ctx.restore();
    ellipse(ctx, px, py, 8, 6, '#fff27d44');
    ctx.fillStyle = '#fff27d';
    ctx.fillRect(px - 3, py - 2, 6, 5);
    ctx.fillStyle = '#fbf6ec';
    ctx.fillRect(px - 2, py - 1, 4, 3);
  }
}

function ventKid(ctx: Ctx, items: Drawable[], s: GameState, t: number) {
  const age = s.time - (s.flags.ventKid ?? NaN);
  const store = s.rooms[LAYOUT.roomIndex.ebgamez];
  if (!(age >= 10) || store.vacant || store.popup || store.tenant) return;
  const visit = (age - 10) % 170;
  if (visit >= 30) return;
  const walk = Math.min(9, visit, 30 - visit);
  const x = 29.5;
  const y = 11.5 - walk / 3;
  if (walk < 9) return passerby(ctx, items, 'char.shopper.kid', x, y, visit < 9 ? 3 : 7, t, walk);
  const kid = characterSprite('char.shopper.kid');
  if (!kid) return;
  items.push({ depth: x + y, order: 3, fn: () => {
    ctx.save();
    ctx.translate(isoX(x, y), isoY(x, y));
    ellipse(ctx, 0, 0, 8, 4, '#1b162244');
    // Raise the chin and pivot the free arm around the shoulder. Keep
    // the balloon still in the other hand.
    const lift = Math.min(1, visit - 9, 21 - visit);
    drawPixelPatch(ctx, 0, -24, 32, (local) => {
      const rise = Math.round(2 * lift);
      local.drawImage(kid.img, 0, 0, 48, 22, -24, -22 - rise, 48, 22);
      local.drawImage(kid.img, 0, 22, 31, 24, -24, -rise, 31, 24 + rise);
      local.translate(7, 0);
      local.rotate(-lift * (2.3 + Math.sin(t * 0.27) * 0.44));
      local.drawImage(kid.img, 31, 22, 6, 14, 0, 0, 6, 14);
    });
    ctx.restore();
  } });
}

function reader(ctx: Ctx, items: Drawable[], s: GameState, t: number) {
  const room = LAYOUT.roomIndex.boundaries;
  const store = s.rooms[room];
  if (store.vacant || store.popup || store.tenant) return;
  const tub = s.objects.find((o) => o.type === 'hot_tub' && LAYOUT.roomAt[idx(o.x, o.y)] === room);
  const regular = characterSprite('char.shopper.senior');
  if (!tub || !regular) return;
  const x = tub.x <= 12 ? 12.5 : 13.5;
  const y = Math.max(17.5, Math.min(19.5, tub.y + 0.5));
  items.push({ depth: x + y, order: 3, fn: () => {
    ctx.save();
    ctx.translate(isoX(x, y), isoY(x, y));
    ellipse(ctx, 0, 0, 9, 4, '#1b162244');
    drawCharacterFrame(ctx, regular, 0, 0, 0, 0);
    const cycle = t % 180;
    const open = Math.min(1, Math.max(0, (cycle - 18) / 6), (180 - cycle) / 6);
    if (open) {
      ctx.fillStyle = '#262c38';
      ctx.fillRect(7, -64, 2, 43);
      ctx.fillRect(4, -21, 5, 2);
      ctx.translate(6, -61);
      ctx.scale(open, 1);
      // Scalloped panels of a red umbrella, darker on the right.
      for (let i = 0; i < 14; i++) {
        const r = Math.round(Math.sqrt(i * (26 - i)) * 1.68);
        ctx.fillStyle = '#45101c';
        ctx.fillRect(-r - 1, i, r * 2 + 2, 3);
        ctx.fillStyle = '#841a2c';
        ctx.fillRect(-r, i, 2 * r, 2);
        ctx.fillStyle = '#c4302e';
        ctx.fillRect(-r, i, Math.floor(1.45 * r), 1);
        ctx.fillStyle = '#ec5b3c';
        ctx.fillRect(-Math.round(0.65 * r), i, Math.round(r * 0.55), 2);
      }
      for (let i = -2; i <= 2; i++) ellipse(ctx, i * 9, 14, 4, 2, i < 1 ? '#c4302e' : '#841a2c');
    }
    ctx.restore();
    const drop = cycle % 25;
    if (drop < 16) {
      ctx.fillStyle = '#9dc9ff';
      ctx.fillRect(isoX(x, y) - 5, isoY(x, y) - 94 + Math.round(drop * 2.6), 2, 5);
    }
  } });
}

function tracks(ctx: Ctx, s: GameState, weather: Weather) {
  ctx.save();
  for (let y = 18; y < 24; y++)
    for (let x = 22; x < 26; x++) {
      if (!((s.flags.slush ?? 0) & bootprints(x, y))) continue;
      ctx.globalAlpha = (y - 16) / 9 + weather.snow * 0.12;
      for (let i = 0; i < 3; i++) {
        const fx = x + 0.33 + ((i + y) % 2) * 0.21 + hash2(y, i, x) * 0.16;
        const fy = y + (i + 0.5) / 3;
        const px = Math.round(isoX(fx, fy));
        const py = Math.round(isoY(fx, fy));
        ellipse(ctx, px, py, 4 + hash2(i, y, x) * 5, 3, '#5a657465');
        ctx.fillStyle = '#fbf6ec';
        ctx.fillRect(px - 4, py - 2, 4, 2);
        ctx.fillStyle = '#5f5561';
        ctx.fillRect(px, py - 2, 4, 2);
        ctx.fillRect(px - 3, py, 2, 2);
      }
    }
  ctx.restore();
}

// Start with the aisle cabinet. Leave the service board at the back
// of the bay so its original collision and sight lines still make sense.
const cabinets = LAYOUT.fixtures.filter((f) => f.kind === 'cabinet' && f.room === LAYOUT.roomIndex.funzone)
  .sort((a, b) => Math.abs(a.x - 34) - Math.abs(b.x - 34));

function serviceBoard(ctx: Ctx, f: Fixture) {
  ctx.save();
  ctx.translate(isoX(f.x + 0.5, f.y + 0.18), isoY(f.x + 0.5, f.y + 0.18));
  ctx.transform(1, 0.5, 0, 1, 0, 0);
  ctx.fillStyle = '#291c40';
  ctx.fillRect(-11, -30, 22, 27);
  ctx.fillRect(-10, -6, 2, 7);
  ctx.fillRect(8, -6, 2, 7);
  ctx.fillStyle = '#81366e';
  ctx.fillRect(-10, -29, 20, 24);
  ctx.fillStyle = '#f6df9d';
  ctx.fillRect(-9, -25, 18, 15);
  ctx.fillStyle = '#4a1d48';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `10px ${DISPLAY_FONT}`;
  ctx.fillText('OUT OF', 0, -21, 16);
  ctx.fillText('ORDER', 0, -14, 16);
  ctx.restore();
}
export function borrowedCabinet(s: GameState, f: Fixture) {
  if (f.kind !== 'cabinet' || f.room !== LAYOUT.roomIndex.funzone || s.rooms[f.room].vacant || s.rooms[f.room].tenant) return false;
  let slot = cabinets.indexOf(f);
  if (slot < 0) return false;
  for (const o of s.objects) if (o.type === 'arcade' && slot-- === 0) return true;
  return false;
}

export function mallDetails(ctx: Ctx, s: GameState, items: Drawable[], t: number, weather: Weather) {
  for (const f of cabinets)
    if (borrowedCabinet(s, f)) {
      ctx.beginPath();
      diamondPath(ctx, f.x, f.y, 1, 1, 0, 0.09);
      items.push({ depth: f.x + f.y + 0.68, order: 2, fn: () => serviceBoard(ctx, f) });
      ctx.fillStyle = '#b28dff55';
      ctx.fill();
      for (const dx of [0.2, 0.8])
        for (const dy of [0.2, 0.8])
          ellipse(ctx, isoX(f.x + dx, f.y + dy), isoY(f.x + dx, f.y + dy), 2, 1, '#28154f');
    }
  if (s.flags.slush) tracks(ctx, s, weather);
  const mop = mopAt(s);
  if (mop) passerby(ctx, items, 'char.npc.janitor', mop.x, mop.y, mop.dir, t, Math.min(1, 24 - mop.y));
  if (phaseAt(s.time) !== 'open') return;
  sunfireOwner(ctx, items, t, s.time - (s.flags.sunfireAt ?? NaN));
  ventKid(ctx, items, s, t);
  reader(ctx, items, s, t);
}

const stores = LAYOUT.rooms.flatMap((room, i) => room.kind === 'store' ? [i] : []);

export function mallFixtureDetails(ctx: Ctx, s: GameState, f: Fixture, t: number) {
  if (f.kind !== 'car' && f.kind !== 'directory' && f.kind !== 'fountain') return;
  const x = isoX(f.x + f.w / 2, f.y + f.d / 2);
  const y = isoY(f.x + f.w / 2, f.y + f.d / 2);
  if (f.kind === 'car' && f.x === 19 && s.time >= (s.flags.sunfireAt ?? Infinity) && s.time - (s.flags.sunfireAt ?? NaN) < 20)
    headlights(ctx, x, y);
  if (f.kind === 'fountain' && (s.flags.pretzelWheel ?? 0) > 0) {
    ellipse(ctx, x - 15, y - 8, 8, 5, '#0f4a52');
    ellipse(ctx, x - 15, y - 9, 6, 3, '#7e8a96');
    ellipse(ctx, x - 15, y - 9, 4, 2, '#17767a');
    ctx.fillStyle = '#cbd3d8';
    ctx.fillRect(x - 15, y - 12, 1, 6);
    ctx.fillRect(x - 20, y - 9, 10, 1);
    ctx.fillStyle = '#e6c48c';
    ctx.fillRect(x - 16, y - 10, 3, 2);
    ctx.fillStyle = '#a9eedf';
    ctx.fillRect(x - 22 + Math.round(3 * Math.sin(t * 0.1)), y - 7, 8, 1);
  }
  if (f.kind === 'directory') {
    ctx.save();
    ctx.translate(x - 8, y - 34);
    stores.forEach((room, i) => {
      if (!s.rooms[room].vacant) return;
      const dx = (i % 2) * 6;
      const dy = Math.floor(i / 2) * 3;
      for (let col = 0; col < 2; col++) {
        const left = dx + col * 2;
        const top = dy + left / 2;
        ctx.fillStyle = '#463d48';
        ctx.fillRect(left, top + 1, 2, 2);
        ctx.fillStyle = i % 3 ? '#fbf6ec' : '#fff27d';
        ctx.fillRect(left, top, 2, 2);
      }
    });
    ctx.restore();
  }
}

export function farewellNote(ctx: Ctx, s: GameState, sign: { room: number; x: number; y: number; dir: string }) {
  const closed = s.flags[`closedAt_${sign.room}`];
  if (!closed || dayOf(s.time) > dayOf(closed) + 6) return;
  const store = LAYOUT.rooms[sign.room];
  ctx.save();
  ctx.translate(isoX(sign.x, sign.y), isoY(sign.x, sign.y, 16));
  ctx.transform(1, sign.dir === 'x' ? 0.46 : -0.53, 0, 1, 0, 0);
  ctx.fillStyle = '#463d48aa';
  ctx.fillRect(-32, -9, 66, 22);
  ctx.fillStyle = '#fbf6ec';
  ctx.fillRect(-33, -10, 66, 22);
  ctx.fillStyle = '#e6c48ccc';
  for (const x of [-27, 18]) ctx.fillRect(x, -12, 9, 4);
  ctx.fillStyle = '#1e2f6d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 8px ' + BODY_FONT;
  const years = store.id === 'boundaries' ? 17 : 2 + Math.floor(hash2(sign.room, s.seed) * 15);
  ctx.fillText('Thanks for ' + years + ' years, North Bay.', 0, -4, 62);
  ctx.fillText('— The staff at ' + store.name, 0, 5, 61);
  ctx.restore();
}

// Garlands are attached to the shop sign. Empty units keep only the farewell note.
export function shopGarland(ctx: Ctx, x: number, y: number, height: number, dir: 'x' | 'y', tiles: number, powered: boolean) {
  ctx.save();
  ctx.translate(isoX(x, y), isoY(x, y, height));
  ctx.transform(1, dir === 'x' ? 0.5 : -0.5, 0, 1, 0, 0);
  const span = Math.floor(tiles * 16);
  const lights = ['#ff6581', '#ffdf68', '#a9eedf', '#fff5de'];
  for (let i = -span; i <= span; i += 2) {
    const drop = Math.round(5 * Math.sin(Math.PI * Math.abs(i) / span));
    ctx.fillStyle = '#103b39';
    ctx.fillRect(i, drop, 3, 4);
    ctx.fillStyle = '#237658';
    ctx.fillRect(i, drop, 2, 2);
    if ((i + span) % 8) continue;
    ctx.fillStyle = powered ? lights[((i + span) / 8) % 4] : '#864853';
    ctx.fillRect(i, drop + 2, 2, 3);
    if (powered) {
      ctx.fillStyle = '#fff4b644';
      ctx.fillRect(i - 1, drop + 1, 4, 5);
    }
  }
  ctx.fillStyle = '#941b43';
  ctx.fillRect(-5, -2, 4, 6);
  ctx.fillRect(1, -2, 4, 6);
  ctx.fillRect(-3, 3, 2, 4);
  ctx.fillRect(1, 3, 2, 4);
  ctx.fillStyle = '#ed4450';
  ctx.fillRect(-5, -2, 3, 3);
  ctx.fillRect(2, -2, 3, 3);
  ctx.fillStyle = '#ffcd66';
  ctx.fillRect(-1, 0, 2, 2);
  ctx.restore();
}
