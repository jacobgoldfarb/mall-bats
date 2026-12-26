import { fountainDrained } from '../game/rules/nightClosures';
import { onWayToWork } from '../game/gary';
import { C_AC, LAYOUT, W, idx } from '../game/layout';
import { isCooking } from '../game/retail';
import type { GameState } from '../game/state';
import { phaseAt } from '../game/time';
import { isoX, isoY, screenToWorld, type Camera } from '../render/iso';

export interface Listener {
  cam: Camera;
  width: number;
  height: number;
}

const fountain = LAYOUT.fixtures.find((f) => f.kind === 'fountain')!;
const fan = LAYOUT.fixtures.find((f) => f.kind === 'ventfan')!;
const ovens = LAYOUT.fixtures.filter((f) => f.kind === 'oven' && f.room !== LAYOUT.roomIndex.jubilee);
const units: { x: number; y: number }[] = [];
LAYOUT.ceilingKind.forEach((kind, i, tiles) => {
  if (kind === C_AC && tiles[i - 1] !== C_AC && tiles[i - W] !== C_AC) {
    units.push({ x: i % W + 1, y: Math.floor(i / W) + 1 });
  }
});

const clamp = (x: number) => Math.max(0, Math.min(1, x));

// Use world distance for reach and projected position for left/right and screen edges.
// The same room should sound similar on a phone and a large desktop display.
export function soundField(s: GameState, { cam, width, height }: Listener, ceiling: boolean) {
  const center = screenToWorld((width / 2 - cam.x) / cam.zoom, (height / 2 - cam.y) / cam.zoom);
  const detail = Math.min(1, cam.zoom);
  const point = (x: number, y: number, radius: number) => {
    const dx = x - center.x;
    const dy = y - center.y;
    const u = isoX(dx, dy) * cam.zoom / width;
    const v = isoY(dx, dy) * cam.zoom / height;
    const edge = clamp((0.6 - Math.max(Math.abs(u), Math.abs(v))) * 4);
    const distance = Math.hypot(dx, dy) / radius;
    return { gain: edge * clamp(1 - distance * distance) ** 2, pan: Math.max(-0.8, Math.min(0.8, u * 2)) };
  };
  const phase = phaseAt(s.time);
  const powered = !((s.flags.blackoutUntil ?? 0) > s.time);
  const water = point(fountain.x + fountain.w / 2, fountain.y + fountain.d / 2, 9);
  water.gain *= powered && !fountainDrained(s) ? detail * (ceiling ? 0.16 : 1) : 0;

  // One motor sound for the mechanical room or the closest group of roof units.
  const hvac = point(fan.x + 0.5, fan.y + 0.5, 7);
  if (ceiling) {
    let weight = hvac.gain;
    let pan = hvac.pan * weight;
    for (const unit of units) {
      const motor = point(unit.x, unit.y, 6);
      hvac.gain = Math.max(hvac.gain, motor.gain);
      pan += motor.pan * motor.gain;
      weight += motor.gain;
    }
    hvac.pan = weight ? pan / weight : 0;
  }
  hvac.gain *= powered ? detail : 0;

  let shoppers = 0;
  let balance = 0;
  let keys = 0;
  let replacementKeys = 0;
  let gary = 0;
  let busker = 0;
  let arcade = 0;
  const commute = !ceiling && phase === 'open' ? onWayToWork(s) : undefined;
  if (commute && !commute.listening) keys = point(commute.x, commute.y, 12).gain;
  const grill = { gain: 0, pan: 0 };
  const fryer = { gain: 0, pan: 0 };
  for (const n of s.npcs) {
    if (n.layer !== 0 || n.state === 'gone') continue;
    if (n.kind === 'shopper' && (phase === 'open' || phase === 'closing')) {
      const shopper = point(n.x, n.y, 13);
      shoppers += shopper.gain;
      balance += shopper.pan * shopper.gain;
    }
    if (!ceiling && n.kind === 'guard' && n.route === 0 && n.state !== 'asleep' && n.state !== 'offduty') {
      const gain = point(n.x, n.y, 12).gain;
      if (n.isGary) {
        gary = gain;
        if (n.moving) keys = gain;
      } else if (n.moving && s.gary.replaced) replacementKeys = gain;
    }
    if (ceiling || !powered || phase !== 'open' || !isCooking(n)) continue;
    const oven = ovens.find((f) => f.room === n.route);
    if (!oven || s.rooms[n.route].vacant || s.rooms[n.route].popup) continue;
    const source = point(oven.x + 0.5, oven.y + 0.5, 8);
    const hot = n.route === LAYOUT.roomIndex.sbarrito ? grill : fryer;
    if (source.gain * detail > hot.gain) {
      hot.gain = source.gain * detail;
      hot.pan = source.pan;
    }
  }
  for (const c of s.crew) {
    if (c.state === 'away' || !!c.layer !== ceiling) continue;
    if (c.archetype === 'gary') {
      gary = point(c.x, c.y, 12).gain;
      if (c.moving && !c.hiding) keys = gary;
    }
    if (c.layer === 0 && c.state === 'working' && c.activeJob === 'busk') busker = Math.max(busker, point(c.x, c.y, 8).gain * detail);
  }
  const galaxy = LAYOUT.roomIndex.funzone;
  const shop = s.rooms[galaxy];
  if (powered && phase === 'open' && !shop.vacant && !shop.popup && !shop.tenant) {
    for (const o of s.objects) {
      if (o.type !== 'arcade' || !o.powered || o.usedUntil <= s.time || LAYOUT.roomAt[idx(o.x, o.y)] !== galaxy) continue;
      arcade = Math.max(arcade, point(o.x + 0.5, o.y + 0.5, 8).gain * detail);
    }
  }
  // A few stragglers cannot sustain the sound of a busy concourse.
  const crowd = {
    gain: clamp((shoppers - 1.5) / 9) * (ceiling ? 0.25 : 1) * (phase === 'closing' ? 0.55 : 1),
    pan: shoppers ? 0.55 * balance / shoppers : 0,
  };
  return { water, hvac, crowd, grill, fryer, keys, replacementKeys, gary, busker, listening: !!commute?.listening, arcade };
}
