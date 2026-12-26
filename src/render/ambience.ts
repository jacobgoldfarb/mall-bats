import { LAYOUT, idx, type Fixture } from '../game/layout';
import { isCooking } from '../game/retail';
import { hash2 } from '../game/rng';
import type { Npc } from '../game/state';
import { characterSprite, drawCharacterFrame } from './sprites';
import type { Ctx } from './draw';
import { isoX, isoY, shade } from './iso';

// All loops use the renderer clock, so pausing freezes even the smallest bits of spray.
function glint(ctx: Ctx, x: number, y: number, phase: number, color = '#fbf6ec') {
  if (phase >= 0.22) return;
  const radius = Math.round(4 * Math.sin(phase * Math.PI / 0.22));
  ctx.fillStyle = color;
  ctx.fillRect(x - radius, y, 2 * radius + 1, 1);
  ctx.fillRect(x, y - radius, 1, 2 * radius + 1);
}

function halo(ctx: Ctx, x: number, y: number, radius: number, color: string) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function grill(ctx: Ctx, x: number, y: number, t: number, fryer: boolean, cooking: boolean) {
  halo(ctx, x, y, cooking ? 46 : 27, cooking ? '#ff9f1c99' : '#ff9f1c55');
  if (cooking) {
    for (let i = -3; i <= 3; i++) {
      const h = Math.round((5 - Math.abs(i)) * (2.3 + Math.sin(i * 4 + t * 0.7)));
      ctx.fillStyle = '#ec5b3c';
      ctx.fillRect(x + i * 2, y - h, 2, h);
      ctx.fillStyle = '#fff27d';
      ctx.fillRect(x + i * 2, y - Math.round(h / 2), 2, Math.round(h / 2));
    }
  }
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const a = (t * 0.016 + i / 6) % 1;
    const dx = Math.round(x + (i % 2 ? 5 : -5) + Math.sin(6 * a + i) * 4 + 5 * a);
    const dy = Math.round(y - a * (cooking ? 56 : 38));
    const r = 2 + Math.floor(a * 5);
    ctx.globalAlpha = 0.74 * Math.sin(Math.PI * a);
    ctx.fillStyle = '#fbf6ec';
    ctx.fillRect(dx - r, dy - r + 2, r * 2, r * 2 - 4);
    ctx.fillRect(dx - r + 2, dy - r, r * 2 - 4, r * 2);
  }
  ctx.restore();
  if (fryer || cooking) {
    for (let i = 0; i < 5; i++) {
      const a = (t * 0.042 + i / 5) % 1;
      ctx.fillStyle = i % 2 ? '#fff27d' : '#ff9f1c';
      ctx.fillRect(x + Math.round((i - 2) * (2 + 3 * a)), y - Math.round(44 * a * (1 - a)), 2, 2);
    }
  }
}

function fountain(ctx: Ctx, x: number, y: number, t: number) {
  halo(ctx, x, y - 16, 65, '#2bfff05c');
  // Pulsing side jets land inside the basin. Stagger the peaks like a fountain show.
  for (const side of [-1, 1]) {
    const height = 39 + Math.sin(t * 0.064 + side) * 15 + Math.sin(t * 0.13) * 8;
    for (let i = 0; i < 27; i++) {
      const a = (t * 0.031 + i / 27) % 1;
      const dx = x + side * Math.round(11 + 21 * a + Math.sin(i * 5) * a * 2);
      const dy = y - 9 - Math.round(4 * height * a * (1 - a) + 6 * (1 - a));
      ctx.fillStyle = i % 4 === 0 ? '#fbf6ec' : i % 2 ? '#5ccfc2' : '#a9eedf';
      ctx.fillRect(dx, dy, a < 0.55 ? 3 : 2, Math.round(2 + Math.abs(a - 0.5) * 7));
    }
    const ripple = (t * 0.033 + (side + 1) / 4) % 1;
    for (let i = 0; i < 12; i++) {
      const a = (t * 0.045 + i / 12) % 1;
      const cx = x + side * 30;
      ctx.fillStyle = i % 2 ? '#fbf6ec' : '#2bfff0';
      ctx.fillRect(cx + Math.round((i - 6) * a * 2.6), y - 8 - Math.round((25 + i * 2) * a * (1 - a)), 2, 2);
      ctx.fillRect(cx + Math.round(Math.cos(i * 0.524) * ripple * 10), y - 8 + Math.round(Math.sin(i * 0.524) * ripple * 4), 2, 1);
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = (t * 0.06 + i / 9) % 1;
    ctx.fillStyle = i % 2 ? '#a9eedf' : '#fbf6ec';
    ctx.fillRect(x - 13 + i % 3, y - 41 + Math.round(34 * a * a), 2, 5);
  }
  glint(ctx, x + 21, y - 7, (t * 0.018) % 1, '#fff27d');
  glint(ctx, x + 5, y - 2, (t * 0.018 + 0.4) % 1);
}

export function fixtureEffects(ctx: Ctx, f: Fixture, t: number, cook?: Npc) {
  const x = isoX(f.x + f.w / 2, f.y + f.d / 2);
  const y = isoY(f.x + f.w / 2, f.y + f.d / 2);
  const offset = hash2(f.x, f.y);
  switch (f.kind) {
    case 'oven': {
      if (!cook) return;
      const cooking = isCooking(cook);
      const id = LAYOUT.rooms[f.room].id;
      if (id === 'jubilee') {
        halo(ctx, x, y - 30, cooking ? 42 : 25, '#9dc9ff88');
        for (let i = 0; i < (cooking ? 6 : 3); i++)
          glint(ctx, x - 10 + (i % 3) * 9, y - 38 - (i % 2) * 8 - Math.floor(i / 3) * 10, (t * 0.021 + i / 3) % 1, '#a9eedf');
      } else grill(ctx, x, y - 31, t + offset * 60, id === 'cinnabomb' || id === 'teriyaki', cooking);
      break;
    }
    case 'counter':
      if (cook?.state === 'serving' && cook.timer < 5) {
        const slide = Math.min(1, (5 - cook.timer) / 3);
        tray(ctx, x - 9 - Math.round(25 * slide), y - 22 + Math.round(12 * slide), f.room);
      }
      break;
    case 'fountain':
      fountain(ctx, x, y, t);
      break;
    case 'ventfan': {
      // The motor sits in the dark opening, behind a fixed grille.
      ctx.save();
      ctx.translate(x - 9, y - 18);
      ctx.transform(1, 0.5, 0, 1, 0, 0);
      ctx.fillStyle = '#7e8a96';
      for (let blade = 0; blade < 4; blade++) {
        const a = t * 0.1 + blade * Math.PI / 2;
        for (let r = 1; r < 7; r++)
          ctx.fillRect(Math.round(Math.cos(a) * r) - 1, Math.round(Math.sin(a) * r) - 1, 3, 3);
      }
      ctx.fillStyle = '#262c38';
      for (let line = -4; line <= 4; line += 4) ctx.fillRect(-7, line, 14, 1);
      ctx.fillStyle = '#cbd3d8';
      ctx.fillRect(-1, -1, 3, 3);
      ctx.restore();
      break;
    }
    case 'panel':
      ctx.fillStyle = Math.sin(t * 0.12 + f.x) > 0.8 ? '#c4ed7c' : '#286a3b';
      ctx.fillRect(x - 4, y - 42, 2, 2);
      break;
    case 'case':
      glint(ctx, x + Math.round(20 * offset - 10), y - 26, (t * 0.011 + offset) % 1, '#fff27d');
      break;
    case 'cabinet':
    case 'ddr': {
      const a = (t * 0.02 + offset) % 1;
      if (a > 0.35) break;
      const py = y - (f.kind === 'ddr' ? 55 : 66) - Math.round(a * 40);
      ctx.fillStyle = a < 0.18 ? '#2bfff0' : '#ff2bd6';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(x + i, py + i, 2, 2);
        ctx.fillRect(x - i, py + i, 2, 2);
      }
      ctx.fillRect(x, py + 3, 2, 4);
    }
  }
}

function tossCoin(ctx: Ctx, x: number, y: number, n: Npc) {
  const a = (11 - n.timer) / 6;
  if (a < 0) return;
  const tx = isoX(24, 14) + (n.x > 25 ? 19 : -13);
  const ty = isoY(24, 14) - 6;
  if (a < 1) {
    const cx = Math.round(x + (tx - x) * a);
    const cy = Math.round(y - 22 + (ty - y + 22) * a - 104 * a * (1 - a));
    ctx.fillStyle = '#874711';
    ctx.fillRect(cx - 2, cy - 2, 5, 5);
    ctx.fillStyle = '#ffc93e';
    ctx.fillRect(cx - 1, cy - 1, 3, 3);
    ctx.fillStyle = '#fff27d';
    ctx.fillRect(cx - 1, cy - 1, 2, 1);
  } else {
    const r = Math.round((a - 1) * 10);
    ctx.fillStyle = '#a9eedf';
    ctx.fillRect(tx - r - 2, ty, 3, 1);
    ctx.fillRect(tx + r, ty, 3, 1);
    glint(ctx, tx, ty, (a - 1) / 3);
  }
}

export function npcDetails(ctx: Ctx, n: Npc, px: number, py: number, t: number) {
  const x = Math.round(px);
  const y = Math.round(py);
  const side = Math.cos(n.facing) > Math.sin(n.facing) ? 1 : -1;
  if (n.kind === 'clerk') {
    const shop = LAYOUT.rooms[n.route];
    const front = Math.cos(n.facing) + Math.sin(n.facing) > 0;
    if (front) {
      // Store-coloured aprons and clipped name tags.
      if (shop.kind === 'food') {
        ctx.fillStyle = shade(shop.accent, -0.42);
        ctx.fillRect(x - 5, y - 22, 11, 10);
        ctx.fillStyle = shop.accent;
        ctx.fillRect(x - 4, y - 25, 8, 12);
        ctx.fillRect(x - 5, y - 18, 10, 4);
        ctx.fillStyle = shade(shop.accent, 0.4);
        ctx.fillRect(x - 4, y - 19, 8, 1);
        ctx.fillRect(x - 3, y - 17, 4, 1);
      }
      ctx.fillStyle = '#1b1622';
      ctx.fillRect(x - 3 + side * 2, y - 26, 7, 5);
      ctx.fillStyle = '#fbf6ec';
      ctx.fillRect(x - 2 + side * 2, y - 25, 5, 3);
      ctx.fillStyle = shop.accent;
      ctx.fillRect(x - 2 + side * 2, y - 25, 5, 1);
    }
    if (n.state === 'serving' && n.timer < 6) glint(ctx, x + side * 12, y - 24, (6 - n.timer) * 0.036, '#fff27d');
  }
  if (n.kind === 'janitor' && n.moving) glint(ctx, x - side * 12, y - 1, (t * 0.035 + n.route / 2) % 1, '#a9eedf');
  if (n.kind !== 'shopper') return;
  if (n.state === 'wishing') tossCoin(ctx, x, y, n);
  const bob = n.moving ? Math.round(Math.sin(t * 0.9)) : 0;
  if (n.state === 'toTable') {
    tray(ctx, x + side * 8, y - 18 + bob, n.meal);
  } else if (n.state === 'eating') {
    if (side < 0) {
      // The near chair back covers the sitter's legs.
      ctx.fillStyle = '#0f4a52';
      ctx.fillRect(x - 4, y - 13, 13, 12);
      ctx.fillStyle = '#2aa6a0';
      ctx.fillRect(x - 3, y - 12, 11, 9);
      ctx.fillStyle = '#5ccfc2';
      ctx.fillRect(x - 3, y - 12, 10, 2);
    }
    const bite = Math.max(0, Math.sin(t * 0.115 + n.id));
    if (bite > 0) {
      ctx.fillStyle = '#e1a87d';
      ctx.fillRect(x + side * 8 - 2, y - 14 - Math.round(bite * 10), 5, 4);
      ctx.fillStyle = '#ffc93e';
      ctx.fillRect(x + side * 8 - 2, y - 17 - Math.round(bite * 10), 4, 3);
    }
  } else if (n.bag) {
    const bx = x + side * 10;
    const by = y - 14 + bob;
    ctx.fillStyle = '#2e2734';
    ctx.fillRect(bx - 3, by - 4, 6, 1);
    ctx.fillRect(bx - 3, by - 3, 1, 3);
    ctx.fillRect(bx + 2, by - 3, 1, 3);
    ctx.fillRect(bx - 6, by, 12, 12);
    ctx.fillStyle = n.bag;
    ctx.fillRect(bx - 5, by + 1, 10, 10);
    ctx.fillStyle = shade(n.bag, -0.4);
    ctx.fillRect(bx + 2, by + 1, 3, 10);
    ctx.fillStyle = '#fbf6ec';
    ctx.fillRect(bx - 5, by + 3, 7, 2);
    ctx.fillRect(bx - 3, by + 7, 3, 1);
  }
}

function tray(ctx: Ctx, x: number, y: number, meal?: number) {
  const id = meal === undefined ? 'sbarrito' : LAYOUT.rooms[meal].id;
  ctx.fillStyle = '#463d48';
  ctx.fillRect(x - 9, y, 18, 3);
  ctx.fillStyle = '#2aa6a0';
  ctx.fillRect(x - 8, y, 16, 1);
  if (id === 'jubilee') {
    ctx.fillStyle = '#c99b5e';
    ctx.fillRect(x - 6, y - 5, 5, 5);
    ctx.fillStyle = '#ffb4d7';
    ctx.fillRect(x - 7, y - 8, 7, 4);
    ctx.fillStyle = '#fbf6ec';
    ctx.fillRect(x - 5, y - 10, 3, 4);
  } else if (id === 'teriyaki') {
    ctx.fillStyle = '#fbf6ec';
    ctx.fillRect(x - 7, y - 5, 7, 5);
    ctx.fillStyle = '#cf781a';
    ctx.fillRect(x - 8, y - 6, 9, 2);
    ctx.fillRect(x - 6, y - 10, 1, 5);
    ctx.fillRect(x - 4, y - 9, 1, 4);
  } else if (id === 'cinnabomb') {
    ctx.fillStyle = '#ffc93e';
    ctx.fillRect(x - 7, y - 8, 7, 5);
    ctx.fillRect(x - 5, y - 10, 2, 3);
    ctx.fillStyle = '#c4302e';
    ctx.fillRect(x - 7, y - 5, 7, 5);
  } else {
    ctx.fillStyle = '#ffc93e';
    ctx.fillRect(x - 8, y - 5, 9, 5);
    ctx.fillStyle = '#5b3924';
    ctx.fillRect(x - 8, y - 3, 9, 2);
  }
  ctx.fillStyle = '#c4302e';
  ctx.fillRect(x + 3, y - 8, 5, 8);
  ctx.fillStyle = '#fbf6ec';
  ctx.fillRect(x + 2, y - 8, 7, 2);
  ctx.fillRect(x + 5, y - 11, 1, 4);
}

export function tableMeals(ctx: Ctx, f: Fixture, diners: Map<number, Npc>, t: number) {
  const x = isoX(f.x + 0.5, f.y + 0.5);
  const y = isoY(f.x + 0.5, f.y + 0.5);
  for (const side of [-1, 1]) {
    const guest = diners.get(idx(f.x + side, f.y));
    if (!guest) continue;
    tray(ctx, x + side * 7, y - 16 + side * 4, guest.meal);
    if (guest.timer > 28 && guest.meal !== LAYOUT.roomIndex.jubilee) {
      const a = (t * 0.03 + guest.id * 0.32) % 1;
      ctx.fillStyle = 'rgba(251,246,236,0.85)';
      ctx.fillRect(x + side * 7 - 4 + Math.round(Math.sin(a * 6) * 2), y - 23 + side * 4 - Math.round(a * 11), 2, 3);
    }
  }
}

// Both tubes share one in-store feed. Draw in the plane of the glass so the
// scan and the little sailboat stop at the bezel, even during a blackout.
export function tvScreens(ctx: Ctx, f: Fixture, t: number, powered: boolean) {
  const x = isoX(f.x + 0.5, f.y + 0.5);
  const y = isoY(f.x + 0.5, f.y + 0.5);
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, -0.5, 0, 1, 0, 0);
  const boat = Math.floor((t * 0.09) % 29) - 5;
  for (const top of [-43, -19]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-1, top - 1, 22, 16);
    ctx.clip();
    if (powered) {
      ctx.fillStyle = '#fbf6ec';
      for (let i = 0; i < 5; i++) ctx.fillRect(boat - i, top + 5 + i, i + 1, 1);
      ctx.fillStyle = '#841a2c';
      ctx.fillRect(boat - 5, top + 10, 8, 2);
      ctx.fillStyle = 'rgba(169,238,223,0.28)';
      ctx.fillRect(0, top + Math.floor(t * 0.5) % 30, 20, 1);
    } else {
      ctx.fillStyle = '#262c38';
      ctx.fillRect(-1, top - 1, 22, 16);
    }
    ctx.restore();
  }
  ctx.restore();
}

export function treeLights(ctx: Ctx, f: Fixture, t: number) {
  const x = isoX(f.x + 0.5, f.y + 0.5);
  const y = isoY(f.x + 0.5, f.y + 0.5);
  glint(ctx, x, y - 66, (t * 0.014 + f.x / 3) % 1, '#fff27d');
  for (let i = 0; i < 7; i++) {
    if (Math.sin(t * 0.09 + i * 5 + f.x) < 0) continue;
    const dx = Math.round(Math.cos(i * 3) * (5 + i * 2));
    ctx.fillStyle = i % 2 ? '#fff27d' : '#2bfff0';
    ctx.fillRect(x + dx, y - 50 + i * 6, 2, 2);
  }
}

// The lunch regular is part of the booth scene, with no collision or AI.
export function lunchRegular(ctx: Ctx, f: Fixture, t: number) {
  const regular = characterSprite('char.shopper.senior');
  if (!regular) return;
  const x = isoX(f.x + 0.5, f.y + 1);
  const y = isoY(f.x + 0.5, f.y + 1);
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-4, -65);
  ctx.lineTo(32, -65);
  ctx.lineTo(32, -19);
  ctx.lineTo(-4, -31);
  ctx.clip();
  drawCharacterFrame(ctx, regular, 14, -10, 7, 0);
  ctx.restore();
  // Steam above the coffee as he reads the paper.
  for (let i = 0; i < 3; i++) {
    const age = (t * 0.018 + i / 3) % 1;
    ctx.fillStyle = `rgba(251,246,236,${0.75 * (1 - age)})`;
    ctx.fillRect(x + 10 + Math.round(Math.sin(8 * age)), y - 26 - Math.round(11 * age), 2, 2);
  }
}

// Gary dozes upright. Keep the chair planted while his head nods.
export function dozingGuard(ctx: Ctx, x: number, y: number, t: number) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const ink = '#191832';
  rect(-10, -26, 17, 21, ink);
  rect(-9, -24, 15, 18, '#784246');
  rect(-8, -7, 3, 8, ink);
  rect(4, -7, 3, 8, ink);
  const guard = characterSprite('char.npc.guard');
  if (guard) {
    // Fold the southeast pose at the hips and tuck the chin into the collar.
    const f = guard.frame;
    const sy = f + guard.footY;
    const left = -f / 2;
    ctx.drawImage(guard.img, 0, sy - 10, f, 11, left + 7, -9, f, 11);
    ctx.drawImage(guard.img, 0, sy - 25, f, 15, left, -22, f, 14);
    const nod = Math.round(Math.sin(t / 27));
    const headHeight = guard.footY - 24;
    ctx.drawImage(guard.img, 0, f, f, headHeight, left + 2, -15 - headHeight + nod, f, headHeight);
    rect(1, -25 + nod, 3, 1, ink);
    rect(7, -25 + nod, 3, 1, ink);
  } else {
    rect(-6, -22, 14, 16, '#ffc93e');
    rect(-4, -31, 13, 11, '#dda273');
    rect(-4, -32, 6, 4, '#5b3924');
    rect(2, -31, 5, 2, '#5b3924');
    rect(1, -23, 7, 2, '#5b3924');
    rect(0, -26, 3, 1, ink);
    rect(6, -26, 3, 1, ink);
  }
  rect(-9, -12, 8, 3, '#b28b71');
  rect(-9, -10, 8, 2, '#553645');
  const z = Math.floor(t / 12) % 9;
  ctx.globalAlpha = (9 - z) / 9;
  for (const [a, b, w] of [[0, 0, 5], [3, 1, 2], [2, 2, 1], [0, 3, 2], [0, 4, 5]])
    rect(14 + a + Math.floor(z / 3), -34 + b - z, w, 1, '#ddf4ff');
  ctx.restore();
}

export function inspectionLadder(ctx: Ctx, n: Npc, x: number, y: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  if (n.state === 'climb') ctx.translate(-11, -24);
  else {
    ctx.translate(0, -18 + Math.round(Math.sin(t * 0.66)));
    ctx.rotate(Math.cos(n.facing) > Math.sin(n.facing) ? 1.1 : -1.1);
  }
  for (let i = -20; i <= 20; i += 8) {
    ctx.fillStyle = '#657587';
    ctx.fillRect(-6, i, 12, 3);
    ctx.fillStyle = '#deeaf1';
    ctx.fillRect(-6, i, 12, 1);
  }
  for (const side of [-7, 5]) {
    ctx.fillStyle = '#5a3928';
    ctx.fillRect(side, -25, 4, 50);
    ctx.fillStyle = '#f6b245';
    ctx.fillRect(side, -24, 3, 46);
  }
  ctx.restore();
}

export function palmLights(ctx: Ctx, f: Fixture, lamps: number, t: number) {
  const x = isoX(f.x + 0.5, f.y + 0.5);
  const y = isoY(f.x + 0.5, f.y + 0.5);
  ctx.save();
  ctx.globalAlpha = lamps;
  for (let i = 0; i < 6; i++) {
    const px = x + (i < 3 ? 3 : 2);
    const py = y - 20 - i * 6;
    ctx.fillStyle = '#5b3924';
    ctx.fillRect(px - 4, py, 4, 1);
    ctx.fillRect(px, py - 1, 4, 1);
    ctx.fillStyle = '#ffc93e';
    ctx.fillRect(px - 4, py, 2, 2);
    ctx.fillRect(px + 2, py - 2, 2, 2);
    ctx.fillStyle = '#fbf6ec';
    ctx.fillRect(px - 1, py - 1, 2, 2);
  }
  glint(ctx, x + 2, y - 33, (t * 0.005 + hash2(f.x, f.y)) % 1, '#fff5c5');
  ctx.restore();
}
