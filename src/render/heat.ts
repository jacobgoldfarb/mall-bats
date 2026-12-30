import { runtime } from '../game/engine/runtime';
import { H, LAYOUT, N, W } from '../game/layout';
import { complaintFactors, noiseCoverFactor } from '../game/sim';
import type { GameState } from '../game/state';
import { TH, TW } from './iso';

export type HeatKind = 'noise' | 'smell';

type Stop = [at: number, r: number, g: number, b: number];

export const HEAT_RAMPS: Record<HeatKind, Stop[]> = {
  noise: [
    [0, 42, 119, 255],
    [0.18, 62, 207, 255],
    [0.48, 255, 224, 86],
    [0.75, 255, 128, 42],
    [1, 245, 34, 53],
  ],
  smell: [
    [0, 38, 203, 117],
    [0.18, 144, 227, 72],
    [0.44, 239, 213, 73],
    [0.72, 206, 132, 40],
    [1, 120, 55, 21],
  ],
};

const FULL_SCALE: Record<HeatKind, number> = { noise: 4, smell: 120 };
export const NO_TENANT = [146, 144, 157] as const;

export function heatField(s: GameState, kind: HeatKind) {
  return kind === 'noise' ? runtime(s).noiseField : s.smell;
}

export function peakHeatTile(s: GameState, kind: HeatKind) {
  const field = heatField(s, kind);
  let peak = -1;
  for (let i = 0; i < N; i++) {
    if (field[i] > (peak < 0 ? 0 : field[peak])) peak = i;
  }
  return peak;
}

// The part of complaints per unit of noise or smell that varies by room.
// Presence and past complaints don't change a tenant's tolerance.
export function roomTolerance(s: GameState, kind: HeatKind, ri: number, cover = noiseCoverFactor(s)) {
  const room = LAYOUT.rooms[ri];
  const rs = s.rooms[ri];
  if (!room?.ceiling || rs.vacant || rs.popup) return null;
  const tenant = complaintFactors(s, ri, cover);
  const mask = kind === 'noise' ? tenant.noiseMask : tenant.smellMask;
  const impact = Math.max(0, Math.min(1, (1 - mask) * tenant.sensitivity));
  const label = impact < 1 / 3 ? 'Tolerant' : impact < 2 / 3 ? 'Moderate' : 'Sensitive';
  return { impact, label, mask };
}

export function rampGradient(kind: HeatKind): string {
  return `linear-gradient(90deg, ${HEAT_RAMPS[kind].map(([at, r, g, b]) => `rgb(${r},${g},${b}) ${at * 100}%`).join(', ')})`;
}

function sample(ramp: Stop[], v: number): [number, number, number] {
  const hi = ramp.findIndex(([at]) => at >= v);
  if (hi <= 0) return [ramp[0][1], ramp[0][2], ramp[0][3]];
  const [a0, r0, g0, b0] = ramp[hi - 1];
  const [a1, r1, g1, b1] = ramp[hi];
  const k = (v - a0) / (a1 - a0);
  return [r0 + (r1 - r0) * k, g0 + (g1 - g0) * k, b0 + (b1 - b0) * k];
}

export function paintHeat(data: Uint8ClampedArray, s: GameState, kind: HeatKind, layer: 0 | 1) {
  const ramp = HEAT_RAMPS[kind];
  if (layer === 0) {
    const cover = noiseCoverFactor(s);
    const rooms = LAYOUT.rooms.map((_, ri) => {
      const tolerance = roomTolerance(s, kind, ri, cover);
      return tolerance ? sample(ramp, tolerance.impact) : NO_TENANT;
    });
    for (let i = 0; i < N; i++) {
      data.set(rooms[LAYOUT.roomAt[i]] ?? NO_TENANT, i * 4);
      data[i * 4 + 3] = 166;
    }
    return;
  }
  const field = heatField(s, kind);
  for (let i = 0; i < N; i++) {
    const v = Math.min(1, field[i] / FULL_SCALE[kind]);
    data.set(sample(ramp, v), i * 4);
    data[i * 4 + 3] = 130 + v * 58;
  }
}

export class HeatMap {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private pixels = this.ctx.createImageData(W, H);

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
  }

  draw(ctx: CanvasRenderingContext2D, s: GameState, kind: HeatKind, layer: 0 | 1) {
    paintHeat(this.pixels.data, s, kind, layer);
    this.ctx.putImageData(this.pixels, 0, 0);

    // Keep light and shadow from the artwork without mixing its hues into the scale.
    ctx.save();
    ctx.resetTransform();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = '#888';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();

    ctx.save();
    ctx.transform(TW / 2, TH / 2, -TW / 2, TH / 2, 0, -layer);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas, 0, 0);
    ctx.restore();
  }
}
