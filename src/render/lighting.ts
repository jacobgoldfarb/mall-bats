import { LAYOUT } from '../game/layout';
import { hash2 } from '../game/rng';
import { moonPhase, type Daylight } from './daylight';
import { diamondPath, type Ctx } from './draw';
import { asphaltTint, vergeExtent } from './exterior';
import { TH, TW, isoX, isoY, mix, rgba, type Camera } from './iso';
import { propSprite } from './sprites';

const court = LAYOUT.rooms[LAYOUT.roomIndex.court];
const cx = isoX((court.x0 + court.x1 + 1) / 2, (court.y0 + court.y1 + 1) / 2);
const cy = isoY((court.x0 + court.x1 + 1) / 2, (court.y0 + court.y1 + 1) / 2);
const shadowCasters = LAYOUT.fixtures.filter((f) => f.kind === 'palm' || f.kind === 'fountain');
const lotFixtures = LAYOUT.fixtures.filter((f) => f.room === LAYOUT.roomIndex.outside || f.room === LAYOUT.roomIndex.dock);
const LIGHT_SCALE = 0.25;

// A pixel disc. The terminator follows an ellipse, with the right limb
// illuminated while waxing. Clip the surface markings to the lit pixels.
function moonDisc(ctx: Ctx, x: number, y: number, phase: number, lit: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(3, 3);
  ctx.beginPath();
  ctx.fillStyle = '#202443';
  for (let row = -9; row < 9; row++) {
    const edge = Math.round(Math.sqrt(81 - (row + 0.5) ** 2));
    ctx.fillRect(-edge, row, 2 * edge, 1);
    const width = Math.round(2 * edge * Math.max(0.08, lit));
    ctx.rect(phase < 0.5 ? edge - width : -edge, row, width, 1);
  }
  ctx.clip();
  ctx.fillStyle = '#edf8ff';
  ctx.fillRect(-9, -9, 18, 18);
  ctx.fillStyle = '#c4def6';
  ctx.fillRect(-6, -4, 4, 2);
  ctx.fillRect(-5, -5, 2, 4);
  ctx.fillRect(-2, -3, 2, 2);
  ctx.fillRect(4, -5, 2, 2);
  ctx.fillRect(2, 3, 4, 2);
  ctx.fillRect(3, 2, 2, 4);
  ctx.fillRect(-4, 4, 2, 1);
  ctx.restore();
}

// The sky sits behind the cutaway. Draw at screen scale so the moon stays
// distant as the player zooms in on a Bat.
export function drawSky(ctx: Ctx, sky: Daylight, width: number, height: number, t: number, gameTime: number, cloud = 0) {
  ctx.save();
  const horizon = height * 0.4;
  const night = mix('#0b0a1a', sky.shade, 0.22);
  const blue = sky.blueHour * (1 - 0.55 * cloud);
  ctx.fillStyle = night;
  if (sky.skylight || blue) {
    const haze = mix(sky.glass, '#d0eaf4', sky.sunlight);
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    const skyColor = (day: string, evening: string) => mix(mix(night, day, sky.skylight), evening, blue);
    gradient.addColorStop(0, skyColor('#4999d1', '#222a51'));
    if (blue) gradient.addColorStop(0.2, skyColor(mix('#4999d1', haze, 0.5), '#525581'));
    gradient.addColorStop(0.4, skyColor(haze, '#c38583'));
    gradient.addColorStop(0.63, skyColor('#91bace', '#544464'));
    gradient.addColorStop(1, skyColor('#608baa', '#24223e'));
    ctx.fillStyle = gradient;
  }
  ctx.fillRect(0, 0, width, height);

  if (sky.stars) {
    ctx.fillStyle = '#e4ebff';
    for (let i = 0; i < 100; i++) {
      const x = Math.floor(hash2(i, 31) * width);
      const y = Math.floor(hash2(i, 32) * horizon);
      ctx.globalAlpha = sky.stars * (0.66 + Math.sin(t * 0.034 + i) * 0.32);
      ctx.fillRect(x, y, 2, 2);
      if (i % 11 === 0) {
        ctx.fillRect(x - 2, y, 6, 1);
        ctx.fillRect(x, y - 2, 1, 6);
      }
    }
  }

  const moon = sky.lamps > 0.5;
  const phase = moon ? moonPhase(gameTime) : 0;
  const lit = moon ? (1 - Math.cos(phase * 2 * Math.PI)) / 2 : 1;
  const x = Math.round(width * (0.5 - sky.direction * (moon ? -0.35 : 0.35)));
  const y = Math.round(horizon * (moon ? 0.37 + sky.direction ** 2 * 0.28 : 0.2 + sky.direction ** 2 * 0.62));
  const color = moon ? '#b6dfff' : sky.glass;
  ctx.globalAlpha = Math.abs(sky.lamps * 2 - 1) * (1 - cloud) * Math.min(1, lit * 40);
  const glow = ctx.createRadialGradient(x, y, 12, x, y, 146);
  glow.addColorStop(0, rgba(color, 0.52 * Math.sqrt(lit)));
  glow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(x - 146, y - 146, 292, 292);
  if (moon) {
    moonDisc(ctx, x, y, phase, lit);
  } else {
    ctx.fillStyle = mix(color, '#ffffff', 0.7);
    for (let row = -8; row <= 8; row++) {
      const edge = Math.round(Math.sqrt(72 - row * row));
      ctx.fillRect(x - 3 * edge, y + row * 3, 6 * edge, 3);
    }
  }

  ctx.fillStyle = mix(sky.glass, '#ffffff', sky.sunlight);
  for (let i = 0; i < 18 + cloud * 16; i++) {
    const left = Math.floor((hash2(i, 81) * (width + 180) + t * (0.09 + 0.08 * (i % 3))) % (width + 180)) - 180;
    const top = Math.floor((0.3 + hash2(i, 82) * 0.64) * horizon);
    ctx.globalAlpha = (1 - sky.lamps * 0.82) * 0.27 + sky.sunlight * 0.25 + cloud * 0.16;
    ctx.fillRect(left, top, 90 + Math.floor(hash2(i, 83) * 90), 3);
    const rise = 3 + 3 * Math.floor(hash2(i, 84) * 4);
    ctx.fillRect(left + 24, top - 3, 66, 3);
    ctx.fillRect(left + 39, top - 3 - rise, 39, rise);
    ctx.fillRect(left + 48, top - 6 - rise, 21, 3);
    if (i % 2) ctx.fillRect(left + 78, top - 9, 24, 6);
  }
  ctx.restore();
}

// One quarter-resolution surface for both darkness and spill. Stamp a soft
// falloff, stretched to match the projection, instead of building a gradient
// per lamp. Only fixed fixture colours are cached here.
export class LightMap {
  private canvas = document.createElement('canvas');
  readonly ctx = this.canvas.getContext('2d')!;
  private stamps = new Map<string, CanvasGradient>();
  private bounds = { left: 0, top: 0, right: 0, bottom: 0 };

  resize(width: number, height: number) {
    this.canvas.width = Math.ceil(width * LIGHT_SCALE);
    this.canvas.height = Math.ceil(height * LIGHT_SCALE);
  }

  begin(cam: Camera, sky: Daylight, depth: number) {
    const l = this.ctx;
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalAlpha = 1;
    l.globalCompositeOperation = 'source-over';
    l.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const z = cam.zoom * LIGHT_SCALE;
    const bounds = this.bounds;
    bounds.left = -cam.x / cam.zoom;
    bounds.top = -cam.y / cam.zoom;
    bounds.right = bounds.left + this.canvas.width / z;
    bounds.bottom = bounds.top + this.canvas.height / z;
    const x = cam.x * LIGHT_SCALE + cx * z;
    const y = cam.y * LIGHT_SCALE + cy * z;
    const dx = 700 * sky.direction * z;
    const gradient = l.createLinearGradient(x - dx, y - 320 * z, x + dx, y + 320 * z);
    gradient.addColorStop(0, rgba(sky.sun, depth));
    gradient.addColorStop(1, rgba(sky.shade, depth));
    l.fillStyle = gradient;
    l.fillRect(0, 0, this.canvas.width, this.canvas.height);
    l.setTransform(z, 0, 0, z, cam.x * LIGHT_SCALE, cam.y * LIGHT_SCALE);

    // Start the sky fade beyond the grass, keeping the full lot in the scene lighting.
    l.globalCompositeOperation = 'destination-out';
    const spread = 48 + Math.max(0, 88 / cam.zoom - 48) * (1 - sky.lamps);
    for (const side of [-1, 1]) {
      const edgeX = side === 1 ? bounds.right : bounds.left;
      const top = bounds.top;
      const edgeY = -TH * (side === 1 ? vergeExtent.rear : vergeExtent.side);
      const height = side * edgeX / 2 + edgeY - top;
      if (height <= 0) continue;
      const fade = l.createLinearGradient(0, edgeY, spread * side, edgeY - 2 * spread);
      fade.addColorStop(0, 'transparent');
      fade.addColorStop(0.25, '#00000019');
      fade.addColorStop(0.75, '#00000091');
      fade.addColorStop(1, '#000000aa');
      l.fillStyle = fade;
      l.fillRect(bounds.left, top, this.canvas.width / z, height);
    }
  }

  private stamp(color: string) {
    let c = this.stamps.get(color);
    if (c) return c;
    c = this.ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    c.addColorStop(0, color);
    c.addColorStop(0.1, color);
    c.addColorStop(1, 'transparent');
    this.stamps.set(color, c);
    return c;
  }

  // Untinted pools reveal the original pixel art through the ambient layer.
  pool(x: number, y: number, radius: number, strength: number, color?: string, height = 0, aspect = 0.55) {
    if (strength <= 0) return;
    const l = this.ctx;
    const px = isoX(x, y);
    const py = isoY(x, y, height);
    const r = radius * TW / 2;
    const b = this.bounds;
    if (px + r < b.left || px - r > b.right || py + r * aspect < b.top || py - r * aspect > b.bottom) return;
    l.globalCompositeOperation = color ? 'source-over' : 'destination-out';
    l.globalAlpha = strength;
    l.save();
    l.translate(px, py);
    l.scale(r, r * aspect);
    l.fillStyle = this.stamp(color ?? '#000000');
    l.fillRect(-1, -1, 2, 2);
    l.restore();
  }

  end(ctx: Ctx, dpr: number) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.canvas, 0, 0, this.canvas.width * dpr / LIGHT_SCALE, this.canvas.height * dpr / LIGHT_SCALE);
    ctx.restore();
  }
}

// Project the same panes onto the terrazzo and the glass upstairs.
export class Skylight {
  private glass = new Path2D();
  private panes = new Path2D();
  private asphalt = new Path2D();
  private shadows = new Map<string, HTMLCanvasElement>();

  constructor() {
    const lot = LAYOUT.rooms[LAYOUT.roomIndex.outside];
    const entrance = LAYOUT.rooms[LAYOUT.roomIndex.entrance];
    const dock = LAYOUT.rooms[LAYOUT.roomIndex.dock];
    diamondPath(this.asphalt, dock.x0, dock.y0, dock.x1 - dock.x0 + 1, dock.y1 - dock.y0 + 1);
    diamondPath(this.asphalt, lot.x0, lot.y0, lot.x1 - lot.x0 + 1, lot.y1 - lot.y0 + 1);
    diamondPath(this.asphalt, entrance.x0, lot.y0, entrance.x1 - entrance.x0 + 1, entrance.y1 + 1 - lot.y0);
    const { x0, x1, y0, y1 } = court;
    diamondPath(this.glass, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) diamondPath(this.panes, x, y, 1, 1, 0, 0.035);
    }
  }

  roof(ctx: Ctx, sky: Daylight) {
    ctx.save();
    const g = ctx.createLinearGradient(cx, cy - 120, cx, cy + 120);
    g.addColorStop(0, rgba(sky.shade, 0.42));
    g.addColorStop(1, rgba(sky.glass, 0.52));
    ctx.fillStyle = g;
    ctx.fill(this.glass);
    ctx.strokeStyle = rgba(sky.glass, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke(this.panes);
    ctx.clip(this.glass);
    ctx.translate(cx - sky.direction * 48, cy);
    ctx.transform(1, 0, sky.direction * 0.86, 1, 0, 0);
    ctx.fillStyle = rgba(sky.glass, 0.09 + sky.beam * 0.15);
    for (const [left, width] of [[-140, 12], [-116, 50], [70, 26], [104, 6]]) ctx.fillRect(left, -130, width, 260);
    ctx.restore();
  }

  floor(ctx: Ctx, sky: Daylight) {
    if (!sky.beam) return;
    ctx.save();
    ctx.translate(sky.direction * 155, 32);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(sky.glass, sky.beam * 0.24);
    ctx.fill(this.panes);
    ctx.restore();

    this.castShadows(ctx, shadowCasters, sky.direction, sky.beam);
  }

  parkingLot(ctx: Ctx, sky: Daylight) {
    if (!sky.skylight) return;
    ctx.save();
    ctx.fillStyle = asphaltTint(sky);
    ctx.fill(this.asphalt, 'evenodd');
    ctx.clip(this.asphalt, 'evenodd');
    this.castShadows(ctx, lotFixtures, sky.direction, sky.sunlight);
    ctx.restore();
  }

  // Project the sprite silhouettes underneath the actors.
  private castShadows(ctx: Ctx, fixtures: typeof shadowCasters, direction: number, strength: number) {
    if (!strength) return;
    ctx.save();
    ctx.globalAlpha = strength * 0.36;
    for (const f of fixtures) {
      const sprite = propSprite('fixture.' + f.kind, f.seed);
      if (!sprite) continue;
      let mask = this.shadows.get(sprite.file);
      if (!mask) {
        mask = document.createElement('canvas');
        mask.width = sprite.w;
        mask.height = sprite.h;
        const m = mask.getContext('2d')!;
        m.drawImage(sprite.img, 0, 0);
        m.globalCompositeOperation = 'source-in';
        m.fillStyle = '#231538';
        m.fillRect(0, 0, sprite.w, sprite.h);
        mask.addEventListener('contextrestored', () => this.shadows.delete(sprite.file));
        this.shadows.set(sprite.file, mask);
      }
      const x = f.x + f.w / 2;
      const y = f.y + f.d / 2;
      ctx.save();
      ctx.transform(1, 0, -direction * 1.15, -0.26, isoX(x, y), isoY(x, y));
      ctx.drawImage(mask, -sprite.w / 2, sprite.base / 4 - sprite.h);
      ctx.restore();
    }
    ctx.restore();
  }

  shafts(ctx: Ctx, sky: Daylight, t: number) {
    if (!sky.beam) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const slant = sky.direction * 0.86;
    ctx.translate(cx + sky.direction * 155, cy + 32);
    ctx.transform(1, 0, slant, 1, 0, 0);
    const g = ctx.createLinearGradient(0, -320, 0, 60);
    g.addColorStop(0, rgba(sky.glass, 0));
    g.addColorStop(0.7, rgba(sky.glass, 0.31 * sky.beam));
    g.addColorStop(1, rgba(sky.glass, 0));
    ctx.fillStyle = g;
    for (const [x, width] of [[-176, 20], [-146, 52], [-84, 7], [-32, 62], [38, 14], [90, 34], [132, 6]]) {
      ctx.fillRect(x, -320, width, 380);
    }
    ctx.fillStyle = mix(sky.glass, '#ffffff', 0.5);
    for (let i = 0; i < 48; i++) {
      const a = (t * 0.002 + hash2(i, 1)) % 1;
      ctx.globalAlpha = sky.beam * Math.sin(a * Math.PI);
      ctx.fillRect(Math.round(hash2(i, 2) * 300 - 160 + Math.sin(i + a * 8) * 6), Math.round(a * 240 - 215), 2, 2);
    }
    ctx.restore();
  }
}
