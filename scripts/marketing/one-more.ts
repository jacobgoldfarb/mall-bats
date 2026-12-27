// Room for One More?  •  88 beats, 100 BPM, 30 fps
import { app } from '../../src/app';
import { BUILD, mirroredRotation } from '../../src/game/defs';
import { idx, LAYOUT } from '../../src/game/layout';
import { formatClock } from '../../src/game/time';
import { spawnNpc } from '../../src/game/npc';
import { clearFeedback } from '../../src/game/ops';
import { placeObject, tick } from '../../src/game/sim';
import type { GameState } from '../../src/game/state';
import { markDirty, getDerived } from '../../src/game/world';
import { characterSprite, drawPortrait } from '../../src/render/sprites';
import { purchases, starterGear, type Furnishing } from './bedroom';
import type { ViewState } from '../../src/render/renderer';
import { visitDrag } from '../../src/render/placement';
import { stage, type Scene } from './director';

const { dayWorld, nightWorld, drift, ease, easeOut, lerp, walkTo, bubble, put } = stage;
const beat = 0.6;
const ink = '#1b1027',
  pink = '#ff82b7',
  mint = '#70ffde',
  cream = '#fff3d8',
  gold = '#ffce58';
const clock = (b: number) => (b * beat * 1000) / 33;
const slide = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, beats: number) =>
  drift({ x: ax, y: ay, z: az }, { x: bx, y: by, z: bz }, beats);
type Ctx = CanvasRenderingContext2D;
type Take = {
  s: GameState;
  cam: Scene['cam'];
  layer?: 0 | 1;
  speed?: number;
  split?: (b: number) => number;
  act?: (b: number) => void;
  preview?: () => Partial<ViewState>;
  graphics?: (ctx: Ctx, b: number) => void;
};
const clamp = (f: number) => Math.max(0, Math.min(1, f));
function type(ctx: Ctx, size: number, face = 'Jersey 10') {
  ctx.font = `${size}px "${face}"`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
}
function box(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, cut = 0) {
  ctx.fillStyle = color;
  if (cut) {
    ctx.fillRect(x + cut, y, w - 2 * cut, h);
    ctx.fillRect(x, y + cut, cut, h - cut * 2);
    ctx.fillRect(x + w - cut, y + cut, cut, h - cut * 2);
  } else ctx.fillRect(x, y, w, h);
}
function lettering(ctx: Ctx, text: string, x: number, y: number, fill: string | CanvasGradient, width: number) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = ink;
  ctx.strokeText(text, x, y + width * 0.45);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}
function caption(ctx: Ctx, age: number, line: string, word: string, hue = mint, scale = 122) {
  if (age < 0) return;
  ctx.save();
  const k = easeOut(age / 0.39);
  ctx.translate(960, 925 + 85 * (1 - k));
  ctx.globalAlpha = k;
  type(ctx, scale);
  const left = ctx.measureText(line).width,
    right = ctx.measureText(word).width;
  lettering(ctx, line, -right / 2, 0, cream, 17);
  lettering(ctx, word, left / 2, 0, hue, 17);
  ctx.restore();
}

function location(ctx: Ctx, label: string) {
  type(ctx, 47, 'VT323');
  const w = ctx.measureText(label).width + 84;
  box(ctx, 80, 68, w, 72, ink, 8);
  box(ctx, 99, 91, 12, 28, pink);
  ctx.fillStyle = cream;
  ctx.fillText(label, 86 + w / 2, 103);
}

function pager(ctx: Ctx, b: number) {
  const k = easeOut(b / 0.55);
  const shake = b < 0.66 ? 9 * Math.sin(b * 46) : 0;
  ctx.save();
  ctx.translate(960 + shake, 770 + 540 * (1 - k));
  ctx.rotate(shake * 0.003);
  box(ctx, -551, -207, 1102, 418, ink, 38);
  box(ctx, -541, -197, 1082, 374, '#978d91', 30);
  box(ctx, -536, -187, 1072, 381, '#483c50', 26);
  box(ctx, -526, -174, 1052, 354, '#2e2438', 22);
  type(ctx, 42, 'VT323');
  ctx.fillStyle = '#c5b2bf';
  ctx.fillText('NORTHGATE   /   PG-04', -286, -140);
  box(ctx, 438, -150, 41, 18, b % 1 < 0.55 ? mint : '#338b85', 4);
  box(ctx, -490, -105, 980, 210, ink, 12);
  box(ctx, -480, -95, 960, 190, '#94b58d', 6);
  box(ctx, -475, -84, 950, 174, '#d2eaa1', 4);
  box(ctx, -455, -66, 141, 137, '#506f61', 4);
  ctx.save();
  ctx.translate(-450, -61);
  ctx.beginPath();
  ctx.rect(0, 0, 131, 127);
  ctx.clip();
  const face = characterSprite('char.crew.goth');
  if (face) drawPortrait(ctx, face, 131);
  ctx.restore();
  type(ctx, 49, 'VT323');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#395141';
  ctx.fillText('KAYLA    /    WEST 49', -274, -43);
  box(ctx, -274, -12, 700, 4, '#8ba574');
  type(ctx, 76, 'VT323');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#21302e';
  if (b > 0.32) ctx.fillText('got room for one more?', -274, 39, 715);
  for (const x of [-415, -345, -275, -205]) box(ctx, x, 127, 39, 15, ink, 4);
  box(ctx, 145, 121, 126, 34, '#89818c', 6);
  box(ctx, 306, 121, 141, 34, b > 3.56 ? '#b8ffff' : '#2aa6a0', 6);
  ctx.restore();
}

// The first two scenes share the same bed and camera axis. The plywood
// grows out from the hatch in the same order on each render.
function lunch(s: GameState) {
  s.npcs = s.npcs.filter((n) => n.kind !== 'shopper' || n.x < 19 || n.x > 28 || n.y > 11);
  for (const [i, [x, y, left]] of [
    [20, 7, 1],
    [22, 7, 0],
    [24, 8, 0],
    [20, 9, 1],
    [27, 9, 0],
    [25, 7, 1],
    [24, 10, 1],
  ].entries()) {
    const meal = LAYOUT.roomIndex[['cinnabomb', 'sbarrito', 'jubilee', 'teriyaki'][i % 4]];
    const diner = spawnNpc(s, 'shopper', x, y, { state: 'eating', timer: 48 + i, meal, goal: idx(x, y) });
    diner.facing = left ? 0 : Math.PI;
  }
}

function starter(crowd: boolean) {
  const s = stage.baseState(crowd ? 760 : 945);
  if (crowd) {
    stage.warm(s, 42, 10);
    lunch(s);
  }
  const floor = stage.deckOrder(
    (x, y) => (y === 3 && x >= LAYOUT.hatch.x && x <= 19) || (x === 19 && y >= 4 && y <= 7) || (x >= 20 && x <= 21 && y >= 5 && y <= 7),
  );
  for (const i of floor) s.deck[i] = 1;
  markDirty(s);
  for (const item of starterGear) if (!put(s, ...item)) throw Error('Invalid starting item: ' + item);
  stage.populate(s, [{ arch: 'drifter', name: 'Jace', x: 20.5, y: 5.5, state: 'sleeping', bed: ['sleeping_bag', 20, 5] }]);
  delete s.pet;
  delete s.flags.ferret;
  getDerived(s);
  return s;
}

function intro(): Take {
  const s = starter(true);
  return {
    s,
    speed: 3.1,
    cam: slide(24.8, 9.1, 3.05, 20.75, 5.9, 4.15, 11.8),
    split: (b) => lerp(-4, 20, ease((b - 3.1) / 2.25)),
    act: (b) => {
      for (const n of s.npcs) delete n.bubble;
      if (b > 4) bubble(s.crew[0], s, 'zzz', 'info');
    },
    graphics(ctx, b) {
      if (b < 3.88) {
        location(ctx, 'NORTHGATE MALL   /   FALL 2004');
        caption(ctx, b, 'Nobody in the ', 'food court...', gold);
      } else if (b < 8) caption(ctx, b - 4, '...knows you live in the ', 'ceiling.');
      else pager(ctx, b - 8);
    },
  };
}

// Commit exactly the tiles highlighted by the game's build tool, including
// connectivity, materials, carpet costs, furniture orientation and set bonuses.
function purchase(s: GameState, step: (typeof purchases)[number]) {
  const { id, x, y, flip, drag } = step;
  if (!drag) {
    const error = placeObject(s, id, x, y, flip ? mirroredRotation(id) : 0);
    if (error) throw Error(id + ': ' + error);
    return;
  }
  const tiles: [number, number][] = [];
  for (let ty = Math.min(y, drag.y); ty <= Math.max(y, drag.y); ty++)
    for (let tx = Math.min(x, drag.x); tx <= Math.max(x, drag.x); tx++) tiles.push([tx, ty]);
  const count = visitDrag(tiles, (tx, ty) => !placeObject(s, id, tx, ty));
  if (count !== tiles.length) throw Error('Incomplete floor: ' + id);
}

function build(): Take {
  const s = starter(false);
  const arrival = [
    { x: LAYOUT.hatch.x + 0.5, y: LAYOUT.hatch.y + 0.5 },
    { x: 19.5, y: 3.5 },
    { x: 19.5, y: 7.5 },
    { x: 20.4, y: 7.5 },
  ];
  stage.populate(s, [
    { arch: 'drifter', name: 'Jace', x: 20.4, y: 7.5, facing: -1.7 },
    { arch: 'goth', name: 'Kayla', ...arrival[0] },
  ]);
  delete s.pet;
  delete s.flags.ferret;
  let placed = 0;
  let pointer = { x: 21.5, y: 7.5 };
  let preview: Partial<ViewState> = {};
  const pan = slide(20.75, 5.9, 4.15, 18.75, 6.55, 3.65, 2.7);
  const settle = slide(18.75, 6.55, 3.65, 19.5, 6.55, 3.88, 3.5);
  return {
    s,
    layer: 1,
    cam: (b) => (b < 7.5 ? pan(b - 2.9) : settle(b - 7.5)),
    preview: () => preview,
    act(b) {
      while (placed < purchases.length && purchases[placed].beat <= b) purchase(s, purchases[placed++]);
      const last = purchases[placed - 1] ?? { x: 21, y: 7, beat: -0.12 };
      const next = purchases[placed];
      preview = {};
      if (next) {
        const start = next.drag ?? next;
        const target = next.drag?.start ?? next.beat;
        const glide = ease((b - last.beat - 0.16) / (target - last.beat - 0.43));
        const drag = next.drag ? ease((b - target) / (next.beat - target - 0.17)) : 0;
        pointer = {
          x: lerp(lerp(last.x, start.x, glide), next.x, drag) + 0.5,
          y: lerp(lerp(last.y, start.y, glide), next.y, drag) + 0.5,
        };
        if (glide === 1)
          preview = {
            build: next.id,
            rotation: next.flip ? mirroredRotation(next.id) : 0,
            moving: null,
            carpet: 0,
            hover: { x: Math.floor(pointer.x), y: Math.floor(pointer.y) },
            dragStart: next.drag && b >= target ? next.drag : null,
          };
      }
      const [jace, kayla] = s.crew;
      walkTo(
        jace,
        [
          { x: 20.4, y: 7.5 },
          { x: 22.35, y: 7.5 },
        ],
        Math.max(0, (b - 6.4) * 1.9),
      );
      if (b > 7.45) jace.facing = 3.1;
      walkTo(kayla, arrival, Math.max(0, (b - 4.25) * 2.5));
      if (b >= 10.25) {
        kayla.facing = -2.48;
        bubble(kayla, s, 'nice', 'happy');
      }
      const d = getDerived(s);
      if (placed === purchases.length && (!d.nookSet.has('movie') || s.objects.some((o) => !o.powered)))
        throw Error('Movie Night needs a working TV, futon and lava lamp');
    },
    graphics(ctx, b) {
      if (b < 10.35) {
        const age = b - (purchases[placed - 1]?.beat ?? 0);
        const active = placed > 0 && age < 0.32 ? placed - 1 : Math.min(placed, purchases.length - 1);
        const { id } = purchases[active];
        const point = app.renderer!.worldToScreen(pointer.x, pointer.y);
        const d = 4;
        const lines = [
          'XX',
          'XWX',
          'XWWX',
          'XWWWX',
          'XWWWWX',
          'XWWWWWX',
          'XWWWWWWX',
          'XWWWWWWWX',
          'XWWWWXXXXX',
          'XWWXWWX',
          'XWX.XWWX',
          'XX..XWWX',
          '.....XX',
        ];
        ctx.save();
        ctx.translate((point.x * 1920) / innerWidth, (point.y * 1080) / innerHeight);
        const pulse = placed ? 1 - 0.22 * Math.exp(-10 * age) : 1;
        ctx.scale(pulse, pulse);
        lines.forEach((row, j) =>
          [...row].forEach((p, i) => {
            if (p !== '.') box(ctx, i * d, j * d, d, d, p === 'X' ? ink : cream);
          })
        );
        ctx.restore();
        location(ctx, BUILD[id].name.toUpperCase() + '   /   $' + BUILD[id].cost + (purchases[active].drag ? ' EACH' : ''));
      }
      caption(ctx, b, 'Make a little ', 'room.', pink);
    },
  };
}

// The same October weather front clears as the sun sets. The game clock
// drives sky colour, lamps and the moon, while weather animates in real time.
function rain(): Take {
  const s = dayWorld(26 * 1440 + 16 * 60 + 20, 36);
  s.seed = 1;
  return {
    s,
    speed: 3.4,
    cam: slide(23.8, 27.6, 3.32, 23.9, 24.35, 2.78, 4),
    graphics(ctx) {
      location(ctx, 'OCT 27   /   4:20 PM');
    },
  };
}

function dusk(): Take {
  const s = stage.baseState(26 * 1440);
  s.seed = 1;
  return {
    s,
    cam: slide(6, -5.6, 1.98, 9, -6.7, 1.67, 4),
    act(b) {
      s.time = 26 * 1440 + lerp(17 * 60 + 30, 22 * 60 + 8, ease(b / 4));
    },
    graphics(ctx) {
      location(ctx, 'OCT 27   /   ' + formatClock(Math.floor(s.time / 15) * 15).padStart(8));
    },
  };
}

function dawn(): Take {
  const s = stage.baseState(27 * 1440);
  s.seed = 4;
  return {
    s,
    cam: slide(23.9, 15.8, 2.6, 23.8, 13.3, 2.25, 4),
    act(b) {
      s.time = 27 * 1440 + lerp(5 * 60 + 45, 9 * 60 + 45, ease(b / 4));
    },
    graphics(ctx) {
      location(ctx, 'OCT 28   /   ' + formatClock(Math.floor(s.time / 15) * 15).padStart(8));
    },
  };
}

function nights(which: 'ladder' | 'coins' | 'chase' | 'escape'): Take {
  const rush = which === 'chase',
    escape = which === 'escape';
  const sc = rush || escape ? stage.chase(0, escape) : stage.scene(which === 'coins' ? 'night-fountain' : 'bats-out');
  return {
    s: sc.s,
    cam(b) {
      if (rush) {
        const c = sc.cam(b * 0.71);
        return { ...c, z: c.z * 1.32 };
      }
      if (escape) return slide(12.15, 3.1, 3.42, 13.25, 3.0, 3.75, 2)(b);
      if (which === 'ladder') return slide(10, 3.1, 3.8, 12.3, 2.8, 3.1, 4)(b);
      return slide(22, 14.3, 3.1, 23.4, 13.9, 3.85, 4)(b);
    },
    act(b) {
      sc.update?.(b * (escape ? 0.54 : rush ? 0.71 : which === 'coins' ? 0.46 : 0.6), 0);
    },
    graphics(ctx, b) {
      if (which === 'ladder') caption(ctx, b, 'Take the ', 'night shift.');
      if (which === 'coins') caption(ctx, b, 'Fish for ', 'change.', gold);
      if (rush && b > 0.7) caption(ctx, b - 0.7, '', 'RUN!', pink, 155);
    },
  };
}

function busk(): Take {
  const sc = stage.scene('gag-hotdog');
  sc.s.time += 27 * 1440;
  sc.s.npcs = sc.s.npcs.filter((n, i) => n.kind !== 'shopper' || (i % 8 === 0 && Math.hypot(n.x - 22.5, n.y - 16.5) > 3.5));
  return {
    s: sc.s,
    speed: 3.2,
    cam: slide(22.5, 15.95, 4.55, 22.4, 15.9, 3.85, 4),
    act() {
      // Hold the pose without the stock payout bubble, which clips the tall costume.
      sc.update?.(0, 0);
    },
    graphics(ctx, b) {
      const age = b - 0.48;
      if (age > 0 && age < 2.6) {
        const rise = easeOut(age / 0.6);
        ctx.save();
        ctx.globalAlpha = rise * clamp((2.6 - age) / 0.48);
        type(ctx, 100);
        lettering(ctx, '+$24', 890, 289 - 63 * rise - 18 * age, mint, 15);
        ctx.restore();
      }
      caption(ctx, b, 'Try a ', 'day job.', gold);
    },
  };
}

function bandit(): Take {
  const s = dayWorld(27 * 1440 + 13 * 60, 12);
  lunch(s);
  s.npcs = s.npcs.filter((n) => Math.hypot(n.x - 22.5, n.y - 9.5) > 3.5);
  const n = spawnNpc(s, 'shopper', 22, 9, { state: 'eating', timer: 30, meal: LAYOUT.roomIndex.cinnabomb });
  n.x = 22.5;
  n.y = 9.5;
  n.facing = Math.PI;
  s.pet!.raid = { at: s.time, diner: n.id, x: n.x, y: n.y, snack: 'a handful of NY Fries, mostly intact' };
  return {
    s,
    cam: slide(22.65, 9.27, 4.2, 23, 10.56, 4.5, 4),
    act(b) {
      s.time = s.pet!.raid!.at + b * 3.12;
      if (b > 0.52) bubble(n, s, 'Hey! My fries!', 'alert');
    },
    graphics(ctx, b) {
      caption(ctx, b, 'Feed the ', 'crew.');
    },
  };
}

// Extend the original room on either side of the ducts. Keep a clear
// aisle between the games, beds, workshop and spa in every later shot.
export function furnished(s: GameState) {
  s.objects = s.objects.filter((o) => o.x < 14 || o.x > 37);
  for (let y = 5; y <= 9; y++)
    for (let x = 16; x <= 36; x++) {
      const i = idx(x, y);
      if (!s.deck[i]) continue;
      if (x < 25) s.deck[i] = x <= 18 && y <= 7 ? 2 : 1;
      else if (x !== 28 && x !== 31) s.deck[i] = x >= 32 || x <= 27 ? 3 : 2;
    }
  markDirty(s);
  const set: Furnishing[] = [
    ['splice', 16, 3],
    ...starterGear,
    ['splice', 24, 5],
    ['splice', 28, 3],
    ['splice', 31, 3],
    ['splice', 34, 3],
    ['splice', 37, 3],
    ['splice', 34, 10],
    ...purchases.filter((p) => !p.drag).map(({ id, x, y, flip }): Furnishing => [id, x, y, flip]),
    ['xmas', 25, 5],
    ['xmas', 26, 5],
    ['xmas', 27, 5],
    ['lava_lamp', 25, 7],
    ['lava_lamp', 27, 7],
    ['hot_tub', 26, 8],
    ['lamp', 29, 5],
    ['workbench', 30, 5],
    ['pc', 30, 7],
    ['crate', 29, 7],
    ['arcade', 32, 5],
    ['arcade', 33, 5],
    ['arcade', 35, 5],
    ['arcade', 36, 5],
    ['disco_ball', 32, 8],
    ['disco_ball', 36, 8],
    ['ball_pit', 33, 9],
    ['ball_pit', 35, 9],
    ['lava_lamp', 37, 5],
    ['sleeping_bag', 37, 9],
  ];
  for (const item of set) if (!put(s, ...item)) throw Error('Invalid placement: ' + item);
  stage.populate(s, [
    { arch: 'drifter', name: 'Jace', x: 17.4, y: 7.3, facing: -1.3 },
    { arch: 'goth', name: 'Kayla', x: 25.4, y: 8.5, facing: 0.1 },
    { arch: 'santa', name: 'Big Lou', x: 27.7, y: 8.5, facing: 3 },
    { arch: 'skater', name: 'Tyler', x: 33.5, y: 6.6, facing: -1.57 },
    { arch: 'kiosk', name: 'Ashley', x: 35.5, y: 6.6, facing: -1.57 },
    { arch: 'techie', name: 'Dustin', x: 30.5, y: 6.42, facing: -1.57, state: 'working', job: 'tinker' },
    { arch: 'emo', name: 'Raven', x: 22.5, y: 5.5, state: 'sleeping', bed: ['sleeping_bag', 22, 5] },
    { arch: 'mallrat', name: 'Chad', x: 11.5, y: 7.9, facing: -1.57 },
    { arch: 'searz', name: 'Earl', x: 40.5, y: 9.5, state: 'sleeping', bed: ['bunk', 40, 9] },
  ]);
  getDerived(s);
  return s;
}

function upgrade(spa: boolean): Take {
  const s = furnished(nightWorld(60 * 1440 + 19 * 60 + 15));
  const additions = s.objects.filter((o) => o.type === (spa ? 'hot_tub' : 'arcade'));
  s.objects = s.objects.filter((o) => !additions.includes(o));
  markDirty(s);
  let done = 0;
  return {
    s,
    layer: 1,
    cam: spa ? slide(26.55, 8.35, 4.55, 26.45, 8.45, 3.42, 4) : slide(33.15, 6.25, 4.26, 34.88, 6.45, 3.5, 4),
    act(b) {
      const count = spa ? Number(b >= 0.5) : Math.floor(b * 1.5) + 1;
      while (done < Math.min(count, additions.length)) {
        s.objects.push(additions[done++]);
        markDirty(s);
      }
      if (spa && b > 1.1) bubble(s.crew[1], s, 'oh wow', 'happy');
      walkTo(
        s.pet!,
        [
          { x: 23.5, y: 9.9 },
          { x: 26.5, y: 9.9 },
          { x: 29, y: 9.9 },
        ],
        b * 1.28,
      );
    },
    graphics(ctx, b) {
      if (!spa) caption(ctx, b, 'Buy the ', 'essentials.', gold);
      else caption(ctx, b, '', 'Obviously.', pink);
    },
  };
}

function december(): Take {
  const s = dayWorld(91 * 1440 + 621, 9);
  s.seed = 2;
  return {
    s,
    speed: 3,
    cam: slide(22.4, 26.8, 2.32, 24, 23.4, 2, 5),
    graphics(ctx, b) {
      location(ctx, 'DEC 31   /   10:21 AM');
      caption(ctx, b, 'By ', 'New Year’s Eve...', gold);
    },
  };
}

function kingdom(): Take {
  const s = furnished(dayWorld(91 * 1440 + 652, 14));
  s.seed = 2;
  lunch(s);
  const cam = slide(23.8, 11.7, 2.15, 23.8, 10.7, 1.08, 7);
  return {
    s,
    speed: 3.6,
    cam,
    split: () => 10.99,
    graphics(ctx, b) {
      caption(ctx, b, 'Buy the ', 'whole mall.', mint, 146);
    },
  };
}

function sparkle(ctx: Ctx, x: number, y: number, n: number) {
  const size = 4 + Math.round(9 * n);
  for (let i = -3; i <= 3; i++) {
    const w = [7, 3, 1, 1][Math.abs(i)];
    box(ctx, x - (size * w) / 2, y + i * size, size * w, size, cream);
  }
}
function logo(steam = false): Take {
  const s = furnished(nightWorld(90 * 1440 + 18 * 60));
  return {
    s,
    layer: 1,
    cam: slide(22.5, 8.1, 1.65, 24.5, 7.9, 1.36, 8),
    graphics(ctx, b) {
      box(ctx, 0, 0, 1920, 1080, '#170824a9');
      ctx.save();
      ctx.translate(960, 411);
      const z = 1 + 0.32 * Math.exp(-6 * b);
      ctx.scale(z, z);
      ctx.transform(1, -0.063, 0, 1, 0, 0);
      type(ctx, 382);
      ctx.letterSpacing = '11px';
      for (const [word, y] of [
        ['MALL', -134],
        ['BATS', 136],
      ] as const) {
        const g = ctx.createLinearGradient(0, y - 114, 0, y + 120);
        g.addColorStop(0, '#fff6dc');
        g.addColorStop(0.44, '#92f4e0');
        g.addColorStop(0.48, '#2aa6a0');
        g.addColorStop(0.49, '#147786');
        g.addColorStop(0.95, '#7fffee');
        lettering(ctx, word, 22, y + 30, '#16767d', 36);
        lettering(ctx, word, 14, y + 16, '#dc348c', 25);
        ctx.fillStyle = g;
        ctx.fillText(word, 0, y);
      }
      sparkle(ctx, -488, -162, (1 + Math.sin(b * 3)) / 2);
      sparkle(ctx, 476, 110, (1 + Math.cos(b * 3)) / 2);
      ctx.restore();
      const t = easeOut((b - 0.55) / 0.55);
      ctx.globalAlpha = t;
      type(ctx, 81);
      lettering(ctx, 'Live in the ceiling. Buy the mall.', 960, 777, cream, 13);
      const y = 907 + 35 * (1 - t);
      box(ctx, 548, y - 56, 824, 124, ink, 14);
      box(ctx, 558, y - 46, 804, 105, '#9a235b', 9);
      box(ctx, 558, y - 50, 804, 98, '#d22f7d', 9);
      box(ctx, 569, y - 50, 782, 5, pink);
      type(ctx, 70);
      ctx.fillStyle = '#fff6dc';
      ctx.fillText(steam ? 'WISHLIST ON STEAM' : 'PLAY FREE AT MALLBATS.CA', 960, y);
      ctx.globalAlpha = 1;
    },
  };
}

const cuts: [number, () => Take][] = [
  [0, intro],
  [12, build],
  [24, rain],
  [28, dusk],
  [32, () => nights('ladder')],
  [36, () => nights('coins')],
  [40, () => nights('chase')],
  [46, () => nights('escape')],
  [48, dawn],
  [52, busk],
  [56, bandit],
  [60, () => upgrade(false)],
  [64, () => upgrade(true)],
  [68, december],
  [73, kingdom],
  [80, logo],
];

export async function install({ fps, clean, cut: edition }: { fps: number; clean: boolean; cut: string }) {
  await document.fonts.load('64px "VT323"');
  document.querySelectorAll('body > :not(#world)').forEach((el) => ((el as HTMLElement).style.display = 'none'));
  const r = app.renderer!;
  Object.assign(r, { drawRoomLabels: () => {} });
  const ctx = r.ctx;
  const area = innerWidth / 1920;
  const buf = document.createElement('canvas');
  buf.width = r.canvas.width;
  buf.height = r.canvas.height;
  const shade = ctx.createLinearGradient(0, 550, 0, 1080);
  shade.addColorStop(0, '#130e2200');
  shade.addColorStop(1, '#11091cd9');
  const edge = ctx.createRadialGradient(960, 518, 340, 960, 518, 1110);
  edge.addColorStop(0, '#190b2800');
  edge.addColorStop(1, '#18092266');
  let current = -1,
    take: Take,
    frame = 0;
  const vt = window as unknown as { __vt: { after: () => void }; __director: { seek: (t: number) => void } };
  vt.__director = {
    seek(t) {
      frame = Math.round(t * fps);
    },
  };
  vt.__vt.after = () => {
    const B = frame++ / (fps * beat);
    let cut = cuts.length - 1;
    while (cut > 0 && cuts[cut][0] > B) cut--;
    if (cut !== current) {
      const scene = cuts[cut][1];
      take = scene === logo && edition === 'one-more-steam' ? logo(true) : scene();
      current = cut;
    }
    const b = B - cuts[cut][0],
      s = take.s;
    if (take.speed) {
      tick(s, take.speed / fps);
      stage.clearQueues(s);
    }
    clearFeedback(s);
    take.act?.(b);
    const camera = take.cam(b);
    r.cam.zoom = area * camera.z;
    r.centerOn(camera.x, camera.y);
    const view = { ...app.view, hover: null, hoverScreen: null, selectedCrew: null, xray: true, ...(!clean && take.preview?.()) };
    const draw = (layer: 0 | 1) => r.draw(s, { ...view, layer }, clock(B));
    const line = take.split?.(b);
    if (line === undefined || line <= -4 || line >= 20) draw(line === undefined ? (take.layer ?? 0) : line <= -4 ? 0 : 1);
    else {
      draw(0);
      buf.getContext('2d')!.drawImage(r.canvas, 0, 0);
      draw(1);
      const a = r.worldToScreen(-50, line),
        z = r.worldToScreen(100, line);
      ctx.save();
      ctx.resetTransform();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(z.x, z.y);
      ctx.lineTo(z.x, z.y + 1e5);
      ctx.lineTo(a.x, a.y + 1e5);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(buf, 0, 0);
      for (const [color, width] of [
        [ink, 22],
        [mint, 12],
      ] as const) {
        ctx.lineWidth = width * area;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
      ctx.restore();
    }
    if (B >= 32 && B < 48) {
      ctx.save();
      ctx.resetTransform();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.44;
      ctx.drawImage(r.canvas, 0, 0);
      ctx.restore();
    }
    ctx.save();
    ctx.setTransform(area, 0, 0, area, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 1920, 1080);
    if (!clean) {
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 1920, 1080);
      take.graphics?.(ctx, b);
    }
    if (B > 87) box(ctx, 0, 0, 1920, 1080, `rgba(17,8,29,${ease(B - 87)})`);
    ctx.restore();
  };
  return 88 * beat;
}
