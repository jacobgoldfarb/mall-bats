import { LAYOUT, type Fixture } from '../game/layout';
import { ellipse, type Ctx } from './draw';
import { isoX, isoY } from './iso';
import type { LightMap } from './lighting';

const ivory = '#fff6d0';
const steel = '#262c38';

interface Accent {
  paint: (ctx: Ctx, powered: boolean) => void;
  glow: (light: LightMap, strength: number) => void;
  closesWithMall?: boolean;
}

export function spill(light: LightMap, strength: number, x: number, y: number, z: number, radius: number, color: string, exposure: number,
  tint: number, aspect = 0.75)
{
  light.pool(x, y, radius, exposure * strength, undefined, z, aspect);
  light.pool(x, y, radius * 0.95, tint * strength, color, z, aspect);
}

function tableLamp(ctx: Ctx, powered: boolean) {
  ctx.fillStyle = steel;
  ctx.fillRect(-1, -47, 2, 24);
  ctx.fillStyle = '#45101c';
  ctx.fillRect(-3, -46, 6, 4);
  ctx.fillStyle = '#841a2c';
  ctx.fillRect(-6, -44, 12, 4);
  ctx.fillStyle = '#c4302e';
  ctx.fillRect(-8, -42, 16, 4);
  ctx.fillStyle = '#ec5b3c';
  ctx.fillRect(-6, -43, 4, 2);
  ellipse(ctx, 0, -38, 8, 2, powered ? '#ffc93e' : '#463d48');
  ellipse(ctx, 0, -37, 4, 2, powered ? ivory : '#7e8a96');
}

function phoneHood(ctx: Ctx, lit: boolean) {
  ctx.transform(1, 0.5, 0, 1, 0, 0);
  ctx.fillStyle = steel;
  ctx.fillRect(-13, -53, 25, 7);
  ctx.fillStyle = '#5a6574';
  ctx.fillRect(-12, -52, 22, 1);
  ctx.fillStyle = lit ? '#d9f4ef' : '#3d4655';
  ctx.fillRect(-11, -50, 21, 3);
  ctx.fillStyle = lit ? '#fbfff8' : '#7e8a96';
  ctx.fillRect(-10, -49, 19, 1);
}

function warmingRail(ctx: Ctx, powered: boolean) {
  ctx.transform(1, 0.5, 0, 1, 0, 0);
  ctx.fillStyle = steel;
  ctx.fillRect(-13, -42, 3, 16);
  ctx.fillRect(14, -42, 3, 16);
  ctx.fillStyle = '#a6733f';
  ctx.fillRect(-16, -45, 35, 5);
  ctx.fillStyle = powered ? ivory : '#463d48';
  ctx.fillRect(-15, -40, 33, 2);
}

function accent(f: Fixture): Accent | undefined {
  const x = f.x + f.w / 2, y = f.y + f.d / 2;
  switch (f.kind) {
    case 'showlamp':
      return {
        paint(ctx, powered) {
          if (!powered) return;
          ellipse(ctx, 0, -33, 12, 2, '#ffe69088');
          ellipse(ctx, 0, -33, 5, 1.5, ivory);
        },
        glow(light, strength) {
          spill(light, strength, x, y, 40, 1.55, '#ffba55', 1, 0.38, 1);
          spill(light, strength, x + 0.73, y + 0.15, 12, 3.1, '#ffac53', 0.77, 0.24);
        },
      };
    case 'booth':
      return {
        paint: tableLamp,
        glow(light, strength) {
          spill(light, strength, x, y, 30, 1.84, '#ffae50', 0.82, 0.29, 1);
        },
      };
    case 'piecase':
      return {
        paint(ctx, powered) {
          if (!powered) return;
          ctx.transform(1, 0.5, 0, 1, 0, 0);
          ctx.fillStyle = ivory;
          ctx.fillRect(-28, -33, 22, 2);
        },
        glow(light, strength) {
          spill(light, strength, x, y, 28, 2.15, '#ffcd79', 0.89, 0.28, 0.95);
        },
      };
    case 'photobooth':
      return {
        paint(ctx, powered) {
          if (!powered) return;
          ctx.transform(1, 0.5, 0, 1, 0, 0);
          ctx.fillStyle = '#ffc467';
          ctx.fillRect(-28, 9, 22, 2);
          ctx.fillStyle = ivory;
          ctx.fillRect(-21, 9, 10, 1);
          ctx.fillRect(-29, -45, 29, 1);
        },
        glow(light, strength) {
          spill(light, strength, x, y, 49, 1.42, '#ffe0ca', 0.75, 0.12, 0.92);
          spill(light, strength, x, y + 0.4, 3, 1.34, '#ffb25e', 0.73, 0.27, 0.55);
        },
      };
    case 'payphone': {
      const working = f.y === 8;
      return {
        paint: (ctx, powered) => phoneHood(ctx, powered && working),
        glow(light, strength) {
          if (!working) return;
          spill(light, strength, x, y, 44, 1.67, '#bddff9', 0.93, 0.26, 0.95);
          spill(light, strength, x, y + 0.3, 4, 2.1, '#aacbea', 0.54, 0.17);
        },
      };
    }
    case 'counter':
      if (f.room === LAYOUT.roomIndex.cinnabomb) {
        return {
          paint: warmingRail,
          closesWithMall: true,
          glow: (light, strength) => spill(light, strength, x, y, 31, 1.7, '#ffbe61', 0.84, 0.26),
        };
      }
      if (f.room !== LAYOUT.roomIndex.sbarrito) return;
      return {
        paint(ctx, powered) {
          if (!powered) return;
          ctx.strokeStyle = ivory;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-22, -33);
          ctx.lineTo(-10, -27);
          ctx.lineTo(21, -42);
          ctx.stroke();
        },
        glow(light, strength) {
          spill(light, strength, x, y, 32, 2.15, '#ffab47', 0.82, 0.28);
          spill(light, strength, x, y + 0.9, 2, 1.96, '#ffac5a', 0.49, 0.15);
        },
      };
  }
}

// The fixture list and sprite anchors are fixed for the lifetime of the map.
export const shopAccents = LAYOUT.fixtures.map(accent);

export function paintAccent(ctx: Ctx, f: Fixture, detail: Accent, powered: boolean) {
  const x = f.x + f.w / 2, y = f.y + f.d / 2;
  ctx.save();
  ctx.translate(isoX(x, y), isoY(x, y));
  detail.paint(ctx, powered);
  ctx.restore();
}
