import { homeLine, overheardRoom, type SpokenLine } from '../game/dialogue';
import { SpeechTrack, type Speech } from './speech';
import { clearanceSign } from '../game/lastShift';
import { WorldFeedback } from './feedback';
import { crewSprite, placeNameTags, TAG_HEIGHT, type NameTag } from './roster';
import { drawSearchArea, drawEvidence } from './inspection';
import { visitQueue, visitColor } from './visitPreview';
import { clerkSprite, inspectorSprite } from './uniforms';
import { Motion } from './motion';
import { runtime } from '../game/engine/runtime';
import { hotDogAd, lampAsleep, shopperRole, tiptoeing } from '../game/encounters';
import { flyingPillow, hotDogPoster, shush, snapshot, thankYouCard } from './encounters';
import { garyCommute, drawGaryCookies, drawTamagotchi } from './gary';
import { drawHomeFloor, drawCakePlate, cakeDay } from './homeDetails';
import { homeActivity, pastime } from '../game/downtime';
import { besideBed, hold, drawDeskBreak } from './downtime';
import { borrowedCabinet, shopGarland, farewellNote, lightsOutForGood, mallDetails, mallFixtureDetails } from './mallDetails';
import { BUILD, CARPETS, TENANT_BY_ID, canRotate, type Rotation, type BuildId, type JobId } from '../game/defs';
import { C_AC, C_DUCT, C_OPEN, E_GATE, E_GLASS, E_OPEN, E_PUBLIC, E_STAFF, H, LAYOUT, N, W, idx, inBounds, ceilingRoomAt,
  type RoomDef } from '../game/layout';
import { hash2 } from '../game/rng';
import { fountainDrained } from '../game/rules/nightClosures';
import { flickering } from '../game/events';
import { RAID_DURATION, visibleBandit } from '../game/bandit';
import { isCooking } from '../game/retail';
import { guardCone, knockBlocked, knockTarget, knockTargetError } from '../game/npc';
import { weatherAt } from '../game/weather';
import { OUTER_H, WALL_H, cloudCover, pavement, precipitation, roadsideTrees, verge } from './exterior';
import { daylight, type Daylight } from './daylight';
import { hatchGlow, serviceFloor, serviceLights, serviceWall } from './serviceWing';
import { drawSky, LightMap, Skylight } from './lighting';
import { entryMat, landmarkLights, restaurantGarland, southDoors, wallDetails } from './landmarks';
import { paintAccent, shopAccents } from './shopLights';
import { FRONT_H, closedGate, drawPanel, glazing, openGate, staffDoor, wallFinish } from './shopWalls';
import { zellersStock, type Stock } from './departments';
import { popupDisplay, popupGarland, popupPalette, popupRug, popupSign, type PopupPalette } from './popup';
import { dozingGuard, inspectionLadder, fixtureEffects, lunchRegular, npcDetails, palmLights, tableMeals, treeLights,
  tvScreens } from './ambience';
import { PlacementGuide } from './placementGuide';
import { previewDrag, previewPlacement } from './placement';
import { drawDolly, haulPose } from './haul';
import { HeatMap, peakHeatTile, roomTolerance } from './heat';
import type { Crew, GameState, Inspection, Npc, Pet, Placed } from '../game/state';
import { dayOf, minuteOfDay, phaseAt } from '../game/time';
import { type InspectionForecast, SEARCH_MINUTES, activeDale, beamAngle, forecastInspection, inBeam } from '../game/inspect';
import { CAMERA_FOV, CAMERA_RANGE, cameraAngle, getDerived, previewPower, sightPolygon } from '../game/world';
import { popupName, roomLabel } from '../game/storefronts';
import { noiseCoverFactor, powerProjectRatio, presence } from '../game/sim';
import { BODY_FONT, DISPLAY_FONT, bubble, drawSpeech, box, departmentSign, diamondPath, drawPerson, drawPet, faceQuad, isoText, roundRect,
  type Ctx, type WorkMotion } from './draw';
import { TH, TW, MIN_ZOOM, MAX_ZOOM, isoX, isoY, mix, pixelZoom, screenToWorld, shade, type Camera } from './iso';
import { drawBuildable, drawFixture, dryFountain, drawFloorSleeper, sleeperSprite } from './objects';
import { drawPropSprite, propSprite, screenDirection, texture, type Texture } from './sprites';

export type Overlay = 'none' | 'noise' | 'smell' | 'power';
export type RosterId = number | 'bandit';

export interface ViewState {
  readonly tapPlacement?: boolean;
  hideUI?: boolean;
  objectiveOpen?: boolean;
  inspectionId?: number;
  layer: 0 | 1;
  overlay: Overlay;
  readonly hover: { x: number; y: number } | null;
  hoverScreen?: { x: number; y: number } | null;
  build: BuildId | null;
  moving: number | null;
  demolish: boolean;
  knock: boolean;
  dragStart: { x: number; y: number } | null;
  selectedCrew: RosterId | null;
  xray: boolean;
  rotation: Rotation;
  carpet?: number;
}

interface Drawable {
  depth: number;
  order: number;
  fn: () => void;
}

const WORLD_PIXEL_BUDGET = 1_800_000;
const WORK_MOTION: Partial<Record<JobId, WorkMotion>> = {
  fountain: 'rummage',
  dumpster: 'rummage',
  samples: 'rummage',
  radiohut: 'rummage',
  pallets: 'rummage',
  stockroom: 'rummage',
  lostfound: 'rummage',
  gary: 'rummage',
  zalez: 'rummage',
  vending: 'jiggle',
  arcade: 'jiggle',
  busk: 'sway',
  tinker: 'hammer',
  rig: 'hammer',
  listings: 'pitch',
  kiosk: 'pitch',
  popup: 'pitch',
  returns: 'pitch',
  boundaries: 'pitch',
  doorbuster: 'sway',
  breakers: 'hammer',
  score: 'rummage',
};
const NPC_MOTION: Record<string, WorkMotion> = {
  stocking: 'rummage',
  serving: 'pitch',
  buying: 'pitch',
  eating: 'rummage',
  listening: 'pitch',
  wishing: 'pitch',
};
const MAP_X = isoX(0, H);
const MAP_W = isoX(W, 0) - MAP_X;
const MAP_H = isoY(W, H);

interface FloorLook {
  tex: Texture;
  mul: [number, number, number] | null;
  flip: boolean;
  carpet?: number;
}

function floorLook(id: string, x: number, y: number, color?: string): FloorLook | null {
  const tex = texture(id);
  if (!tex) return null;
  const n = color ? parseInt(color.slice(1), 16) : 0;
  const mul: FloorLook['mul'] = color ? [((n >> 16) & 255) / tex.avg[0], ((n >> 8) & 255) / tex.avg[1], (n & 255) / tex.avg[2]] : null;
  return { tex, mul, flip: !tex.tint && hash2(x, y, 21) > 0.5 };
}

function bakeIso(width: number, height: number, originX: number, lookAt: (tx: number, ty: number) => FloorLook | null,
  originY = 0): ImageData
{
  const img = new ImageData(width, height);
  const cache = new Map<number, FloorLook | null>();
  for (let py = 0; py < height; py++) {
    const b = (py + originY + 0.5) / (TH / 2);
    for (let px = 0; px < width; px++) {
      const a = (px + originX + 0.5) / (TW / 2);
      const wx = (a + b) / 2;
      const wy = (b - a) / 2;
      const tx = Math.floor(wx);
      const ty = Math.floor(wy);
      const key = ty * 4096 + tx;
      let look = cache.get(key);
      if (look === undefined) {
        look = lookAt(tx, ty);
        cache.set(key, look);
      }
      if (!look) continue;
      const { size, data } = look.tex;
      const span = size / 32;
      let u = ((((tx % span) + span) % span) + wx - tx) / span;
      const v = ((((ty % span) + span) % span) + wy - ty) / span;
      if (look.flip) u = 1 - u;
      const si = (Math.min(size - 1, Math.floor(v * size)) * size + Math.min(size - 1, Math.floor(u * size))) * 4;
      const o = (py * width + px) * 4;
      const m = look.mul;
      img.data[o] = m ? data[si] * m[0] : data[si];
      img.data[o + 1] = m ? data[si + 1] * m[1] : data[si + 1];
      img.data[o + 2] = m ? data[si + 2] * m[2] : data[si + 2];
      img.data[o + 3] = 255;
    }
  }
  return img;
}

function onContextRestored(canvas: HTMLCanvasElement, redraw: () => void) {
  canvas.addEventListener('contextrestored', redraw);
}

function roomScreenRect(r: RoomDef) {
  const left = Math.max(0, Math.floor(isoX(r.x0, r.y1 + 1) - MAP_X) - 2);
  const right = Math.min(MAP_W, Math.ceil(isoX(r.x1 + 1, r.y0) - MAP_X) + 2);
  const top = Math.max(0, Math.floor(isoY(r.x0, r.y0)) - 2);
  const bottom = Math.min(MAP_H, Math.ceil(isoY(r.x1 + 1, r.y1 + 1)) + 2);
  return { left, top, width: right - left, height: bottom - top };
}

const foodCounters = new Map(
  LAYOUT.fixtures.filter((f) => f.kind === 'counter' && LAYOUT.rooms[f.room]?.kind === 'food').map((f) => [f.room, f]),
);

function openCounter(s: GameState, room: number) {
  const counter = foodCounters.get(room);
  if (!counter || phaseAt(s.time) !== 'open') return;
  const { tenant, vacant, popup } = s.rooms[room];
  if (!tenant && !vacant && !popup) return counter;
}

export class Renderer {
  ctx: Ctx;
  cam: Camera = { x: 0, y: 0, zoom: 1 };
  dpr = 1;
  width = 0;
  height = 0;
  private readonly feedback = new WorldFeedback();
  private readonly placementGuide = new PlacementGuide();
  private slowFrames = 0;
  private floorSig = '';
  private floor = new Map<string, Path2D>();
  private floorCanvas = document.createElement('canvas');
  private readonly lotSurface: CanvasPattern | string;
  private ceilingTiles = new Map<string, Path2D>();
  private ceilingCanvas: HTMLCanvasElement | null = null;
  private deckTiles: HTMLCanvasElement[] = [];
  private light = new LightMap();
  private heat = new HeatMap();
  private skylight = new Skylight();
  private interior = new Path2D();
  private signs: { room: number; x: number; y: number; dir: 'x' | 'y' }[] = [];
  private cones = new Map<string, { x: number; y: number }[]>();

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    // Dim only the building behind the ceiling, including its back walls.
    for (const { kind, x0, y0, x1, y1 } of LAYOUT.rooms) {
      if (kind === 'outside' || kind === 'dock') continue;
      const x = x1 + 1;
      const y = y1 + 1;
      this.interior.moveTo(isoX(x0, y0), isoY(x0, y0, OUTER_H));
      this.interior.lineTo(isoX(x, y0), isoY(x, y0, OUTER_H));
      this.interior.lineTo(isoX(x, y0), isoY(x, y0));
      this.interior.lineTo(isoX(x, y), isoY(x, y));
      this.interior.lineTo(isoX(x0, y), isoY(x0, y));
      this.interior.lineTo(isoX(x0, y), isoY(x0, y, OUTER_H));
      this.interior.closePath();
    }
    this.computeSigns();
    this.buildCeilingTiles();
    this.lotSurface = this.buildLotSurface();
    this.resize();
    onContextRestored(this.floorCanvas, () => (this.floorSig = ''));
  }

  resize() {
    this.slowFrames = 0;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.setDensity(Math.min(2, window.devicePixelRatio || 1));
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.light.resize(this.width, this.height);
  }

  private setDensity(dpr: number) {
    this.dpr = dpr;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
  }

  // On slow high-DPI displays, limit the cost of full-screen blends. Keep
  // CSS coordinates, picking and the DOM HUD intact. Retry native on resize.
  trackFrame(seconds: number) {
    if (this.dpr <= 1 || this.canvas.width * this.canvas.height <= WORLD_PIXEL_BUDGET) return;
    if (document.hidden || seconds >= 0.1) {
      this.slowFrames = 0;
      return;
    }
    this.slowFrames = Math.max(0, this.slowFrames + (seconds > 1 / 45 ? 1 : -2));
    if (this.slowFrames >= 60) this.setDensity(Math.max(1, Math.sqrt(WORLD_PIXEL_BUDGET / (this.width * this.height))));
  }

  centerOn(x: number, y: number) {
    this.cam.x = this.width / 2 - isoX(x, y) * this.cam.zoom;
    this.cam.y = this.height / 2 - isoY(x, y) * this.cam.zoom;
  }

  // Draw and pick at the same physical pixel, even on fractional-density displays.
  private get originX() {
    return Math.round(this.cam.x * this.dpr);
  }

  private get originY() {
    return Math.round(this.cam.y * this.dpr);
  }

  screenToTile(sx: number, sy: number) {
    const wx = (sx - this.originX / this.dpr) / this.cam.zoom;
    const wy = (sy - this.originY / this.dpr) / this.cam.zoom;
    const w = screenToWorld(wx, wy);
    return { x: Math.floor(w.x), y: Math.floor(w.y), fx: w.x, fy: w.y };
  }

  worldToScreen(x: number, y: number, z = 0) {
    return { x: isoX(x, y) * this.cam.zoom + this.originX / this.dpr, y: isoY(x, y, z) * this.cam.zoom + this.originY / this.dpr };
  }

  frameHome(s: GameState, uiScale: number) {
    let left = isoX(LAYOUT.hatch.x, LAYOUT.hatch.y), right = left;
    let top = isoY(LAYOUT.hatch.x + 0.5, LAYOUT.hatch.y + 0.5), bottom = top;
    s.deck.forEach((deck, i) => {
      if (!deck) return;
      const x = i % W + 0.5, y = Math.floor(i / W) + 0.5;
      left = Math.min(left, isoX(x, y));
      right = Math.max(right, isoX(x, y));
      top = Math.min(top, isoY(x, y));
      bottom = Math.max(bottom, isoY(x, y));
    });
    const width = Math.max(this.width * 0.4, this.width - 720 * uiScale);
    const height = Math.max(this.height * 0.5, this.height - 260 * uiScale);
    const z = this.cam.zoom = Math.min(2, width / (right - left + 100), height / (bottom - top + 120));
    this.cam.x = (this.width - z * (left + right)) / 2;
    this.cam.y = (this.height - z * (top + bottom - 32)) / 2;
  }

  stepZoom(step: -1 | 1) {
    const z = pixelZoom(this.cam.zoom, this.dpr, step);
    this.zoomAt(this.width / 2, this.height / 2, z / this.cam.zoom);
    this.clampCamera();
  }

  zoomAt(sx: number, sy: number, factor: number) {
    const z0 = this.cam.zoom;
    const z1 = Math.max(Math.min(z0, MIN_ZOOM), Math.min(MAX_ZOOM, z0 * factor));
    this.cam.x = sx - ((sx - this.cam.x) * z1) / z0;
    this.cam.y = sy - ((sy - this.cam.y) * z1) / z0;
    this.cam.zoom = z1;
  }

  clampCamera() {
    const z = this.cam.zoom;
    const minX = isoX(0, H) * z;
    const maxX = isoX(W, 0) * z;
    const minY = isoY(0, 0, 60) * z;
    const maxY = isoY(W, H) * z;
    this.cam.x = Math.min(this.width * 0.6 - minX, Math.max(this.width * 0.4 - maxX, this.cam.x));
    this.cam.y = Math.min(this.height * 0.6 - minY, Math.max(this.height * 0.4 - maxY, this.cam.y));
  }

  private computeSigns() {
    LAYOUT.rooms.forEach((r, ri) => {
      if (r.kind !== 'store' && r.kind !== 'food' && r.kind !== 'anchor') return;
      const fronts: { x: number; y: number; dir: 'x' | 'y' }[] = [];
      for (let y = r.y0; y <= r.y1 + 1; y++) {
        for (let x = r.x0; x <= r.x1 + 1; x++) {
          if (!inBounds(x, y)) continue;
          const i = idx(x, y);
          const eN = LAYOUT.edgeN[i];
          if ((eN === E_GATE || eN === E_GLASS) && (LAYOUT.roomAt[i] === ri || (y > 0 && LAYOUT.roomAt[idx(x, y - 1)] === ri)))
            fronts.push({ x: x + 0.5, y, dir: 'x' });
          const eW = LAYOUT.edgeW[i];
          if ((eW === E_GATE || eW === E_GLASS) && (LAYOUT.roomAt[i] === ri || (x > 0 && LAYOUT.roomAt[idx(x - 1, y)] === ri)))
            fronts.push({ x, y: y + 0.5, dir: 'y' });
        }
      }
      const xs = fronts.filter((f) => f.dir === 'x');
      const ys = fronts.filter((f) => f.dir === 'y');
      const main = xs.length >= ys.length ? xs : ys;
      if (!main.length) return;
      this.signs.push({
        room: ri,
        x: main.reduce((a, f) => a + f.x, 0) / main.length,
        y: main.reduce((a, f) => a + f.y, 0) / main.length,
        dir: main[0].dir,
      });
    });
  }

  private add(map: Map<string, Path2D>, color: string): Path2D {
    let p = map.get(color);
    if (!p) {
      p = new Path2D();
      map.set(color, p);
    }
    return p;
  }

  // Repeat the parking lot's projected texture on roads beyond the map.
  private buildLotSurface() {
    const lot = LAYOUT.rooms[LAYOUT.roomIndex.outside];
    if (!this.texturedFloor(lot, 0, 0, false)) return lot.floorColor;
    const tile = document.createElement('canvas');
    tile.width = TW;
    tile.height = TH;
    tile.getContext('2d')!.putImageData(bakeIso(TW, TH, 0, (x, y) => this.texturedFloor(lot, x, y, false)), 0, 0);
    return this.ctx.createPattern(tile, 'repeat') ?? lot.floorColor;
  }

  private buildFloors(s: GameState) {
    const sig = s.rooms.map((r) => (r.vacant ? (r.popup ? 'p' : 'v') : 'o')).join('');
    if (sig === this.floorSig) return;
    const previous = this.floorSig;
    this.floorSig = sig;
    this.floor.clear();
    const looks = new Map<number, FloorLook | null>();
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ri = LAYOUT.roomAt[idx(x, y)];
        if (ri < 0) continue;
        const r = LAYOUT.rooms[ri];
        const vacant = s.rooms[ri].vacant && !s.rooms[ri].popup;
        const look = this.texturedFloor(r, x, y, vacant);
        looks.set(idx(x, y), look);
        if (look) this.floorOverlay(r, x, y, vacant);
        else this.floorTile(r, x, y, vacant);
      }
    }
    const lookAt = (tx: number, ty: number) => (inBounds(tx, ty) ? (looks.get(idx(tx, ty)) ?? null) : null);
    const c = this.floorCanvas;
    const fctx = c.getContext('2d')!;
    const regions = previous.length === sig.length
      ? LAYOUT.rooms.filter((_, ri) => previous[ri] !== sig[ri]).map(roomScreenRect)
      : [{ left: 0, top: 0, width: MAP_W, height: MAP_H }];
    if (previous.length !== sig.length) {
      c.width = MAP_W;
      c.height = MAP_H;
    }
    for (const rect of regions) {
      fctx.setTransform(1, 0, 0, 1, 0, 0);
      fctx.putImageData(bakeIso(rect.width, rect.height, MAP_X + rect.left, lookAt, rect.top), rect.left, rect.top);
      fctx.save();
      fctx.translate(-MAP_X, 0);
      fctx.beginPath();
      fctx.rect(rect.left + MAP_X, rect.top, rect.width, rect.height);
      fctx.clip();
      for (const [color, path] of this.floor) {
        fctx.fillStyle = color;
        fctx.fill(path);
      }
      fctx.restore();
    }
  }

  private texturedFloor(r: RoomDef, x: number, y: number, vacant: boolean): FloorLook | null {
    if (vacant) return floorLook('floor.vacant', x, y) ?? floorLook('floor.concrete', x, y, '#58534b');
    if (r.id === 'searz' && y >= 15 && x < 5)
      return floorLook('floor.carpet', x, y, y < 18 && x < 4 ? '#7893aa' : '#b19c87');
    if (r.id === 'dillmans' && y <= 6)
      return floorLook('floor.tile', x, y, (x + y) % 2 ? '#a43737' : '#f4dfbc');
    const base = r.floorColor;
    switch (r.floor) {
      case 'court': {
        const ring = Math.max(Math.abs(x + 0.5 - 24), Math.abs(y + 0.5 - 14));
        return floorLook('floor.tile', x, y, Math.floor(ring) % 2 ? '#2aa6a0' : '#e8dcc6');
      }
      case 'checker':
        return floorLook('floor.tile', x, y, (x + y) % 2 ? base : '#2aa6a0');
      case 'asphalt':
        return floorLook('floor.asphalt', x, y) ?? floorLook('floor.concrete', x, y, base);
      case 'terrazzo':
      case 'arcade':
      case 'luxe':
        return floorLook(`floor.${r.floor}`, x, y);
      default:
        return floorLook(`floor.${r.floor}`, x, y, base) ?? floorLook('floor.tile', x, y, base);
    }
  }

  private floorOverlay(r: RoomDef, x: number, y: number, vacant: boolean) {
    if (vacant) return;
    if (r.kind === 'anchor' && y === 13) {
      for (const offset of [-0.45, 1.35]) diamondPath(this.add(this.floor, r.accent), x, y + offset, 1, 0.1);
    }
    if (r.id === 'searz' && x === 0 && y === 15) {
      for (const inset of [0.12, 0.23]) {
        const trim = this.add(this.floor, '#e6c48c');
        for (const dy of [inset, 3 - inset]) diamondPath(trim, x + inset, y + dy, 4 - inset * 2, 0.04);
        for (const dx of [inset, 4 - inset]) diamondPath(trim, x + dx, y + inset, 0.04, 3 - inset * 2);
      }
    }
    if (r.kind === 'entrance' && y === 22) {
      diamondPath(this.add(this.floor, '#3d4655'), x, y, 1, 1.7);
      for (let i = 1; i < 13; i++) diamondPath(this.add(this.floor, '#5a6574'), x, y + i / 8, 1, 0.05);
    }
    if (r.floor === 'asphalt' && y >= 25 && x > 0 && x % 3 === 0 && (x <= 21 || x >= 27))
      diamondPath(this.add(this.floor, '#d8d8d8'), x, y, 0.06, 1);
    if (r.floor === 'luxe' && (x === r.x0 || x === r.x1 || y === r.y0 || y === r.y1))
      diamondPath(this.add(this.floor, '#c9a23a'), x, y, 1, 1, 0, 0.35);
  }

  private floorTile(r: RoomDef, x: number, y: number, vacant: boolean) {
    const h = hash2(x, y, 11);
    const base = vacant ? '#58534b' : r.floorColor;
    const tile = (c: string) => diamondPath(this.add(this.floor, c), x, y);
    const dot = (c: string, fx: number, fy: number, sz = 1.2) => {
      const p = this.add(this.floor, c);
      const px = isoX(x + fx, y + fy);
      const py = isoY(x + fx, y + fy);
      p.rect(px - sz / 2, py - sz / 4, sz, sz / 2);
    };
    if (vacant) {
      tile((x + y) % 2 ? '#58534b' : '#5e5950');
      for (let k = 0; k < 3; k++) dot('#4a463f', hash2(x, y, k), hash2(y, x, k), 3);
      return;
    }
    switch (r.floor) {
      case 'terrazzo': {
        tile(h > 0.5 ? base : mix(base, '#ffffff', 0.12));
        for (let k = 0; k < 4; k++) dot(['#9a8a74', '#b06a5a', '#6a8a9a', '#ffffff'][k], hash2(x, y, k + 3), hash2(y, x, k + 9), 1.6);
        break;
      }
      case 'court': {
        const ring = Math.max(Math.abs(x + 0.5 - 24), Math.abs(y + 0.5 - 14));
        tile(Math.floor(ring) % 2 ? '#2aa6a0' : '#e8dcc6');
        break;
      }
      case 'checker':
        tile((x + y) % 2 ? base : '#2aa6a0');
        break;
      case 'carpet':
        tile(base);
        for (let k = 0; k < 2; k++) dot(shade(base, 0.25), hash2(x, y, k), hash2(y, x, k), 2.5);
        break;
      case 'wood': {
        tile(base);
        const p = this.add(this.floor, shade(base, -0.2));
        for (let k = 1; k < 4; k++) {
          p.moveTo(isoX(x, y + k / 4), isoY(x, y + k / 4));
          p.lineTo(isoX(x + 1, y + k / 4), isoY(x + 1, y + k / 4));
          p.lineTo(isoX(x + 1, y + k / 4 + 0.02), isoY(x + 1, y + k / 4 + 0.02));
          p.lineTo(isoX(x, y + k / 4 + 0.02), isoY(x, y + k / 4 + 0.02));
        }
        break;
      }
      case 'tile':
        tile((x + y) % 2 ? base : shade(base, -0.05));
        diamondPath(this.add(this.floor, shade(base, -0.12)), x + 0.47, y, 0.06, 1);
        diamondPath(this.add(this.floor, shade(base, -0.12)), x, y + 0.47, 1, 0.06);
        break;
      case 'black':
        tile((x + y) % 2 ? base : shade(base, 0.08));
        break;
      case 'arcade': {
        tile(base);
        const cols = ['#ff2bd6', '#2bfff0', '#ffe52b', '#7cff2b'];
        for (let k = 0; k < 3; k++) {
          const p = this.add(this.floor, cols[Math.floor(hash2(x, y, k) * 4)]);
          const fx = hash2(x, y, k + 5) * 0.8 + 0.1;
          const fy = hash2(y, x, k + 5) * 0.8 + 0.1;
          const px = isoX(x + fx, y + fy);
          const py = isoY(x + fx, y + fy);
          if (k === 0) {
            p.moveTo(px - 4, py);
            p.lineTo(px, py - 2);
            p.lineTo(px + 4, py);
            p.lineTo(px, py + 2);
            p.closePath();
          } else p.rect(px - 3, py - 0.8, 6, 1.6);
        }
        break;
      }
      case 'concrete':
        tile(h > 0.6 ? base : shade(base, -0.04));
        for (let k = 0; k < 2; k++) dot(shade(base, -0.18), hash2(x, y, k), hash2(y, x, k), 2);
        break;
      case 'asphalt': {
        tile(base);
        if (y >= 25 && x > 0 && x % 3 === 0 && (x <= 21 || x >= 27)) diamondPath(this.add(this.floor, '#d8d8d8'), x, y, 0.06, 1);
        break;
      }
      case 'luxe':
        tile(base);
        if (x === r.x0 || x === r.x1 || y === r.y0 || y === r.y1) diamondPath(this.add(this.floor, '#c9a23a'), x, y, 1, 1, 0, 0.35);
        break;
      case 'office':
        tile((x + y) % 2 ? base : shade(base, -0.06));
        break;
    }
  }

  private carpetTiles: HTMLCanvasElement[] = [];

  private buildCeilingTiles() {
    this.carpetTiles = CARPETS.map(({ color }) => {
      const tile = document.createElement('canvas');
      tile.width = TW;
      tile.height = TH;
      const look = floorLook('floor.carpet', 0, 0, color);
      tile.getContext('2d')!.putImageData(bakeIso(TW, TH, -TW / 2, (x, y) => x === 0 && y === 0 ? look : null), 0, 0);
      onContextRestored(tile, () => this.buildCeilingTiles());
      return tile;
    });
    const deck = texture('floor.deck');
    if (deck)
      this.deckTiles = [false, true].map((flip) => {
        const c = document.createElement('canvas');
        c.width = TW;
        c.height = TH;
        const dctx = c.getContext('2d')!;
        dctx.putImageData(
          bakeIso(TW, TH, -TW / 2, (tx, ty) => (tx === 0 && ty === 0 ? { tex: deck, mul: null, flip } : null)),
          0,
          0,
        );
        dctx.strokeStyle = 'rgba(70,40,20,0.45)';
        dctx.beginPath();
        dctx.moveTo(0, TH / 2);
        dctx.lineTo(TW / 2, TH - 0.5);
        dctx.lineTo(TW, TH / 2);
        dctx.stroke();
        onContextRestored(c, () => this.buildCeilingTiles());
        return c;
      });
    const open = (x: number, y: number) => inBounds(x, y) && [C_OPEN, C_DUCT, C_AC].includes(LAYOUT.ceilingKind[idx(x, y)]);
    const ceiling = floorLook('floor.ceiling', 0, 0);
    if (ceiling) {
      const c = (this.ceilingCanvas = document.createElement('canvas'));
      c.width = MAP_W;
      c.height = MAP_H;
      c.getContext('2d')!.putImageData(
        bakeIso(MAP_W, MAP_H, MAP_X, (tx, ty) => (open(tx, ty) ? { ...ceiling, flip: hash2(tx, ty, 4) > 0.5 } : null)),
        0,
        0,
      );
      onContextRestored(c, () => this.buildCeilingTiles());
      return;
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = LAYOUT.ceilingKind[idx(x, y)];
        if (k === C_OPEN || k === C_DUCT || k === C_AC) {
          diamondPath(this.add(this.ceilingTiles, hash2(x, y, 4) > 0.85 ? '#4a4652' : (x + y) % 2 ? '#3f3c46' : '#43404a'), x, y, 1, 1, 0,
            0.03);
          if (hash2(x, y, 9) > 0.9) diamondPath(this.add(this.ceilingTiles, '#5a4a3a'), x + 0.3, y + 0.3, 0.3, 0.25);
        }
      }
    }
  }

  private motion = new Motion();
  private voices = new WeakMap<GameState, {
    crew: SpeechTrack<SpokenLine>;
    below: SpeechTrack<NonNullable<Npc['bubble']>>;
  }>();

  draw(s: GameState, v: ViewState, t: number, running = false, effects = true) {
    this.motion.running = running;
    const ctx = this.ctx;
    const phase = phaseAt(s.time);
    const night = phase === 'night';
    const sky = daylight(s.time);
    const weather = weatherAt(s.time, s.seed);
    cloudCover(sky, weather, t, effects);
    const stutter = effects && flickering(s) && Math.sin(t * 0.7) + Math.sin(t * 0.23) > 1.3;
    const blackout = (s.flags.blackoutUntil ?? 0) > s.time || stutter;
    this.cones.clear();
    this.buildFloors(s);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    drawSky(ctx, sky, this.width, this.height, t, s.time, weather.cloud);
    const z = this.cam.zoom * this.dpr;
    ctx.setTransform(z, 0, 0, z, this.originX, this.originY);
    ctx.imageSmoothingEnabled = false;
    verge(ctx, s.time, weather, t, this.lotSurface, sky);
    ctx.drawImage(this.floorCanvas, MAP_X, 0);
    const popup = s.business.popupRoom;
    const sale = popup >= 0 ? popupPalette(popupName(s)) : null;
    if (sale) popupRug(ctx, LAYOUT.rooms[popup], sale);
    pavement(ctx, weather, t);
    this.skylight.parkingLot(ctx, sky);
    if (v.layer === 0) this.skylight.floor(ctx, sky);

    const items: Drawable[] = [];
    if (v.layer === 0) {
      if (!blackout) serviceFloor(ctx, sky.lamps);
      entryMat(ctx);
      mallDetails(ctx, s, items, t, weather);
      garyCommute(ctx, s, items, t);
      items.push({ depth: hotDogAd.x + hotDogAd.y, order: 2, fn: () => hotDogPoster(ctx) });
    }
    const stock = zellersStock(dayOf(s.time));
    this.collectWalls(s, items, v.layer === 1, sale, !blackout, stock.seasonal === 'tree');
    this.collectFixtures(s, items, t, night || v.layer === 1, !blackout, sale, v.layer === 0 ? sky.lamps : 0, stock);
    if (v.layer === 0) {
      this.collectAgents(s, items, t, 0);
      for (const o of s.objects)
        if (BUILD[o.type].floor)
          items.push({
            depth: o.x + o.y + 1,
            order: 2,
            fn: () => {
              ctx.save();
              ctx.globalAlpha = o.delivered ? 1 : 0.45;
              drawBuildable(ctx, o.type, o.x, o.y, t, { powered: true, inUse: false, rotation: o.rotation });
              ctx.restore();
              if (!o.delivered) {
                const carried = s.crew.some((c) => c.useObj === o.id && (c.state === 'toErrand' || c.state === 'errand'));
                const px = isoX(o.x + 0.5, o.y + 0.5);
                const py = isoY(o.x + 0.5, o.y + 0.5, 28);
                ctx.font = `600 9px ${BODY_FONT}`;
                ctx.textAlign = 'center';
                ctx.fillStyle = carried ? '#5ccfc2' : '#ffc93e';
                ctx.fillText(carried ? 'EN ROUTE' : 'NEEDS FREE BAT', px, py);
              }
            },
          });
    }
    items.sort((a, b) => a.depth - b.depth || a.order - b.order);
    for (const it of items) it.fn();
    roadsideTrees(ctx, weather, s.time);

    if (v.layer === 0) {
      this.drawLighting(s, sky, blackout, t, stock);
      this.drawCones(s, t);
      this.drawSigns(s, night, t, blackout, stock);
      if (!v.hideUI && (v.overlay === 'noise' || v.overlay === 'smell')) {
        this.heat.draw(ctx, s, v.overlay, v.layer);
        this.drawRoomLabels(s, v);
      }
      this.drawCameras(s, t, !blackout);
      if (!v.hideUI) {
        this.drawMallOverlays(s, t);
        this.drawAgentHud(s, v, 0, t * 33);
      }
    } else {
      this.drawCeiling(s, v, t, sky, !blackout && !activeDale(s)?.lightsOut);
    }
    if (effects) precipitation(ctx, weather, t);
    this.feedback.draw(ctx, s, v.hideUI ? null : v.layer, effects);
    if (v.hideUI) return;
    this.drawKnockRipple(s, t);
    this.placementGuide.draw(ctx, s, v, this.cam.zoom, effects);
    this.drawCursor(s, v, t);
  }

  private visible(x: number, y: number, margin: number) {
    const px = this.cam.x + isoX(x, y) * this.cam.zoom;
    const py = this.cam.y + isoY(x, y) * this.cam.zoom;
    const pad = margin * this.cam.zoom;
    return px >= -pad && py >= -pad && px <= this.width + pad && py <= this.height + pad;
  }

  private collectWalls(s: GameState, items: Drawable[], dim: boolean, sale: PopupPalette | null, powered: boolean, festive: boolean) {
    const ctx = this.ctx;
    const open = phaseAt(s.time) === 'open';
    const entry = LAYOUT.rooms[LAYOUT.roomIndex.entrance];
    if (!dim && this.visible(entry.x1, entry.y1 + 1, 170)) {
      items.push({ depth: entry.x1 + entry.y1 + 1.5, order: 0, fn: () => southDoors(ctx, s, powered, festive) });
    }
    for (let y = 0; y <= H; y++) {
      for (let x = 0; x <= W; x++) {
        for (const dir of ['N', 'W'] as const) {
          if (dir === 'N' && (x >= W || y >= H + 1)) continue;
          if (dir === 'W' && (y >= H || x >= W + 1)) continue;
          const inb = inBounds(x, y);
          const e = inb ? (dir === 'N' ? LAYOUT.edgeN[idx(x, y)] : LAYOUT.edgeW[idx(x, y)]) : 1;
          if (!inb) {
            const ox = dir === 'N' ? x : x - 1;
            const oy = dir === 'N' ? y - 1 : y;
            if (!inBounds(ox, oy) || LAYOUT.roomAt[idx(ox, oy)] < 0) continue;
          }
          if (e === E_OPEN || (!dim && e === E_PUBLIC)) continue;
          const here = inb ? LAYOUT.roomAt[idx(x, y)] : -1;
          const other = dir === 'N'
            ? (y > 0 && x < W ? LAYOUT.roomAt[idx(x, y - 1)] : -1)
            : x > 0 && y < H
            ? LAYOUT.roomAt[idx(x - 1, y)]
            : -1;
          if ((here < 0 && other < 0) || !this.visible(x, y, 52)) continue;
          const hereRoom = here >= 0 ? LAYOUT.rooms[here] : null;
          const front = here < 0 || hereRoom!.kind === 'outside';
          const outer = other < 0 || LAYOUT.rooms[other].kind === 'outside';
          // The dock opens onto the truck lane. Keep the cutaway walls along the mall.
          if ((front || here === LAYOUT.roomIndex.dock) && (outer || other === LAYOUT.roomIndex.dock)) continue;
          const height = front || (outer && hereRoom?.kind === 'entrance') ? FRONT_H : outer ? OUTER_H : WALL_H;
          const x0 = x;
          const y0 = y;
          const x1 = dir === 'N' ? x + 1 : x;
          const y1 = dir === 'N' ? y : y + 1;
          // The ends of a two-tile fixture tie the adjacent wall segments.
          // Its far wall goes under the sprite, its near wall over the feet.
          const behindX = dir === 'W' ? x - 1 : x;
          const behindY = dir === 'N' ? y - 1 : y;
          const behind = other >= 0 ? LAYOUT.fixtures[LAYOUT.fixtureAt[idx(behindX, behindY)]] : undefined;
          const gateRoom = [here, other].find((r) => r >= 0 && ['store', 'food', 'anchor'].includes(LAYOUT.rooms[r].kind)) ?? -1;
          items.push({
            depth: x + y + 0.5,
            order: behind && behind.w + behind.d === 3 ? 2 : 0,
            fn: () => {
              if (e === E_GATE) {
                const vacant = gateRoom >= 0 && s.rooms[gateRoom].vacant && !s.rooms[gateRoom].popup;
                const gr = gateRoom >= 0 ? LAYOUT.rooms[gateRoom] : null;
                if (openCounter(s, gateRoom)) return;
                const accent = gr && !vacant ? mix(gr.accent, '#837b72', 0.42) : '#666666';
                faceQuad(ctx, x0, y0, x1, y1, 28, 34, shade(accent, dim ? -0.4 : 0));
                const closed = !open || vacant;
                if (dim) {
                  const dx = dir === 'N' ? 0.06 : 0;
                  const dy = dir === 'W' ? 0.06 : 0;
                  faceQuad(ctx, x0, y0, x0 + dx, y0 + dy, 0, 28, '#777');
                  faceQuad(ctx, x1 - dx, y1 - dy, x1, y1, 0, 28, '#777');
                } else {
                  drawPanel(ctx, x, y, dir, closed ? closedGate : openGate);
                }
                if (closed) {
                  ctx.strokeStyle = dim ? 'rgba(120,120,130,0.5)' : 'rgba(150,150,160,0.85)';
                  ctx.lineWidth = 0.8;
                  ctx.beginPath();
                  for (let k = 1; k < 10; k++) {
                    const u = k / 10;
                    const gx = x0 + (x1 - x0) * u;
                    const gy = y0 + (y1 - y0) * u;
                    ctx.moveTo(isoX(gx, gy), isoY(gx, gy, 0));
                    ctx.lineTo(isoX(gx, gy), isoY(gx, gy, 28));
                  }
                  for (let k = 1; k < 5; k++) {
                    ctx.moveTo(isoX(x0, y0), isoY(x0, y0, k * 6));
                    ctx.lineTo(isoX(x1, y1), isoY(x1, y1, k * 6));
                  }
                  ctx.stroke();
                }
                return;
              }
              const base = front ? '#b8ab98' : hereRoom ? wallColor(hereRoom) : '#8a8070';
              const c = dim ? shade(base, -0.4) : base;
              if (e === E_GLASS || e === E_PUBLIC) {
                if (!dim) return drawPanel(ctx, x, y, dir, glazing[(dir === 'N' ? x : y) % 2]);
                faceQuad(ctx, x0, y0, x1, y1, 0, 4, shade(c, -0.1));
                ctx.save();
                ctx.globalAlpha = 0.35;
                faceQuad(ctx, x0, y0, x1, y1, 4, e === E_PUBLIC ? 30 : 26, '#bfe6ff');
                ctx.restore();
                faceQuad(ctx, x0, y0, x1, y1, e === E_PUBLIC ? 30 : 26, e === E_PUBLIC ? 34 : 28, '#888');
                return;
              }
              const finish = dim ? undefined : wallFinish(s, x, y, dir, here, other, height);
              if (finish) {
                drawPanel(ctx, x, y, dir, finish);
              } else {
                faceQuad(ctx, x0, y0, x1, y1, 0, height, c);
                faceQuad(ctx, x0, y0, x1, y1, 0, 2, shade(c, -0.28));
                faceQuad(ctx, x0, y0, x1, y1, height - 1.4, height, shade(c, 0.18));
              }
              const serviceBack = y === 0 && hereRoom && hereRoom.kind !== 'dock';
              if (dir === 'N' && (here === LAYOUT.roomIndex.corridor || serviceBack)) {
                return serviceWall(ctx, x, y, e === E_STAFF, powered && !dim, dim);
              }
              if (!dim && dir === 'W') wallDetails(ctx, s, x, y, powered);
              if (sale && here === s.business.popupRoom && e !== E_STAFF) {
                popupGarland(ctx, x, y, dir, sale);
              }
              // Paint the plaque on the final wall segment so neighbouring panels
              // don't overdraw its lettering.
              if (!dim && hereRoom?.kind === 'anchor' && !s.rooms[here].vacant && !s.rooms[here].popup) {
                if (dir === 'W' && x === 0) {
                  const name = y === 6 ? 'APPLIANCES' : y === 12 ? 'CATALOGUE PICKUP' : y === 19 ? 'HOME FURNISHINGS' : null;
                  if (name) departmentSign(ctx, name, x, y - 0.5, 31, 'y', 2.9, hereRoom.accent);
                }
                if (dir === 'N' && x === 46 && y === 4) {
                  for (const post of [44.2, 46.8]) faceQuad(ctx, post, y, post + 0.08, y, height, 24, '#5a6574');
                  departmentSign(ctx, 'FAMILY RESTAURANT', x - 0.5, y, 30, 'x', 3, hereRoom.accent);
                  if (festive) restaurantGarland(ctx, powered);
                }
              }
              if (e === E_STAFF) {
                if (!dim && dir === 'N' && other === LAYOUT.roomIndex.corridor) return drawPanel(ctx, x, y, dir, staffDoor);
                const m = 0.2;
                const ax = x0 + (x1 - x0) * m;
                const ay = y0 + (y1 - y0) * m;
                const bx = x1 - (x1 - x0) * m;
                const by = y1 - (y1 - y0) * m;
                faceQuad(ctx, ax, ay, bx, by, 0, Math.min(height - 1, 16), dim ? '#3a3a40' : '#6a6e78');
                ctx.fillStyle = '#c8102e';
                ctx.fillRect(isoX((ax + bx) / 2, (ay + by) / 2) - 2, isoY((ax + bx) / 2, (ay + by) / 2, 12), 4, 1.6);
              }
            },
          });
        }
      }
    }
  }

  private collectFixtures(s: GameState, items: Drawable[], t: number, dark: boolean, powered: boolean, sale: PopupPalette | null,
    lamps: number, stock: Stock)
  {
    const ctx = this.ctx;
    const minute = minuteOfDay(s.time);
    const lunch = !dark && minute >= 11 * 60 && minute < 14 * 60 && phaseAt(s.time) === 'open';
    const kitchens = new Map<number, Npc>();
    const diners = new Map<number, Npc>();
    if (!dark) {
      for (const n of s.npcs) {
        if (n.kind === 'clerk' && LAYOUT.rooms[n.route].kind === 'food' && (n.state === 'tending' || n.state === 'serving'))
          kitchens.set(n.route, n);
        if (n.state === 'eating') diners.set(n.goal, n);
      }
    }
    for (const f of LAYOUT.fixtures) {
      if (!this.visible(f.x + f.w / 2, f.y + f.d / 2, 128)) continue;
      if (f.kind === 'ladder') {
        // Keep the hooked rails visible from the aisle. The shelf sits behind the ladder.
        const { x, y } = f;
        items.push({ depth: x + y + 0.4, order: 1, fn: () => {
          drawFixture(ctx, f, t, dark, false, stock);
          drawPropSprite(ctx, 'fixture.shelf.maint', x - 0.86, y + 0.05);
        } });
        items.push({ depth: x + y + 1.4, order: 1, fn: () => drawPropSprite(ctx, 'fixture.boxes', x + 0.74, y + 0.03) });
        continue;
      }
      const rs = f.room >= 0 ? s.rooms[f.room] : null;
      const vacant = !!rs && rs.vacant && !rs.popup;
      items.push({
        depth: f.x + f.y + (f.w + f.d) / 2,
        order: 1,
        fn: () => {
          if (sale && rs?.popup) return popupDisplay(ctx, f, sale, t, powered && !dark);
          if (borrowedCabinet(s, f)) return;
          if (f.kind === 'fountain' && fountainDrained(s)) return dryFountain(ctx, f.x, f.y);
          drawFixture(ctx, f, t, dark, vacant, stock);
          mallFixtureDetails(ctx, s, f, t);
          if (f.kind === 'lostfound' && s.flags.dogCard) thankYouCard(ctx, f.x + 0.5, f.y + 0.5);
          if (f.kind === 'table' && f.room === LAYOUT.roomIndex.foodcourt && !vacant) tableMeals(ctx, f, diners, t);
          if (vacant) return;
          const accent = shopAccents[f.id];
          if (accent && !rs?.tenant) {
            paintAccent(ctx, f, accent, powered && !lightsOutForGood(s, f.room) && !(dark && accent.closesWithMall));
          }
          if (lunch && f.kind === 'booth' && f.x === 45) lunchRegular(ctx, f, t);
          if (f.kind === 'tvstack') tvScreens(ctx, f, t, powered);
          if (!powered) return;
          if (f.kind === 'palm' && lamps && !lightsOutForGood(s, f.room)) palmLights(ctx, f, lamps, t);
          if (f.kind === 'seasonal' && stock.seasonal === 'tree') treeLights(ctx, f, t);
          if (!dark || f.kind === 'fountain' || f.kind === 'panel' || f.kind === 'ventfan') fixtureEffects(ctx, f, t, kitchens.get(f.room));
        },
      });
    }
    if (s.business.kiosk) {
      items.push({
        depth: 11 + 13 + 1,
        order: 1,
        fn: () =>
          drawFixture(ctx, { id: -1, kind: 'kiosk', x: 11, y: 13, w: 1, d: 1, room: -1, blocks: false, color: '#2aa6a0', color2: '#fff',
            seed: 3, label: 'PHONE CHARMZ' }, t, dark, false, stock),
      });
    }
  }

  // The housings hang over the storefronts. Sort them above signs and palm leaves.
  private drawCameras(s: GameState, t: number, powered: boolean) {
    const ctx = this.ctx;
    s.cameras.forEach((c, i) => {
      if (!c.active) return;
      const dir = screenDirection(cameraAngle(c, s.time));
      const pose = Math.min(dir, 8 - dir);
      const sprite = propSprite('fixture.cctv', pose);
      if (!sprite) return;
      ctx.save();
      ctx.translate(Math.round(isoX(c.x, c.y)), Math.round(isoY(c.x, c.y, 43)));
      if (dir > 4) ctx.scale(-1, 1);
      ctx.drawImage(sprite.img, -Math.floor(sprite.w / 2), 0);
      if (powered && pose <= 2 && Math.floor(t * 0.12 + i) % 2) {
        const [dx, dy] = [[6, 14], [-2, 19], [3, 14]][pose];
        ctx.fillStyle = '#ec5b3c';
        ctx.fillRect(dx, dy, 2, 2);
      }
      ctx.restore();
    });
  }

  private collectAgents(s: GameState, items: Drawable[], t: number, layer: 0 | 1, stashed: Placed[] = []) {
    const ctx = this.ctx;
    const night = phaseAt(s.time) !== 'open' && phaseAt(s.time) !== 'morning';
    const pet = visibleBandit(s);
    const raid = pet?.layer === 0 ? pet.raid : undefined;
    for (const actor of s.npcs) {
      const n = this.motion.pose(s, actor);
      if (n.layer !== layer) continue;
      const reaction = raid?.diner === n.id ? s.time - raid.at : -1;
      items.push({ depth: n.x + n.y, order: 3, fn: () => {
        this.drawNpc(ctx, n, t, night, reaction);
        snapshot(ctx, s, n);
        drawDeskBreak(ctx, s, n, t);
        drawTamagotchi(ctx, s, n, t);
      } });
    }
    for (const actor of s.crew) {
      const c = this.motion.pose(s, actor);
      if (c.layer !== layer || c.state === 'away') continue;
      items.push({ depth: c.x + c.y, order: 4, fn: () => this.drawCrew(ctx, s, c, t, stashed) });
    }
    if (pet && pet.layer === layer) {
      items.push({
        depth: pet.x + pet.y,
        order: 3,
        fn: () => {
          ctx.save();
          if (raid) ctx.globalAlpha = Math.min(1, s.time - raid.at, raid.at + RAID_DURATION - s.time);
          drawPet(ctx, pet, isoX(pet.x, pet.y), isoY(pet.x, pet.y), t);
          ctx.restore();
        },
      });
    }
  }

  private facingScreen(a: { facing: number }) {
    const dx = Math.cos(a.facing);
    const dy = Math.sin(a.facing);
    return dx - dy;
  }

  private drawNpc(ctx: Ctx, n: Npc, t: number, night: boolean, raidAge: number) {
    const seated = n.state === 'eating';
    const cooking = isCooking(n);
    const shift = seated ? 0.34 * Math.cos(n.facing) : cooking ? 0.28 * Math.sin(Math.PI * (n.timer - 5) / 9) : 0;
    const px = isoX(n.x + shift, n.y);
    const jump = raidAge >= 0 && raidAge < 2 ? 5 * Math.sin(raidAge * Math.PI / 2) : 0;
    const py = isoY(n.x + shift, n.y, jump);
    if (n.state === 'asleep') return dozingGuard(ctx, px, py, t);
    if (n.kind === 'inspector' && n.state === 'climb') inspectionLadder(ctx, n, px, py, t);
    drawPerson(ctx, px, py, n.look, {
      crouch: seated,
      walking: n.moving,
      t: t + n.id * 7,
      facingScreen: this.facingScreen(n),
      facing: raidAge >= 0 ? Math.PI / 4 : n.facing,
      sprite: npcSprite(n),
      segway: n.kind === 'dayguard',
      flash: n.kind === 'guard' && night,
      dog: n.dog,
      mop: n.kind === 'janitor',
      work: raidAge >= 0 ? undefined : cooking ? 'hammer' : NPC_MOTION[n.state],
    });
    npcDetails(ctx, n, px, py, t);
    if (n.kind === 'inspector' && n.state !== 'climb') inspectionLadder(ctx, n, px, py, t);
  }

  private drawCrew(ctx: Ctx, s: GameState, c: Crew, t: number, stashed: Placed[]) {
    const haul = haulPose(s, c);
    const pos = haul ?? c;
    if (haul) drawDolly(ctx, haul, t);
    const px = isoX(pos.x, pos.y);
    const py = isoY(pos.x, pos.y);
    const sleeping = c.state === 'sleeping' && c.layer === 1;
    if (sleeping) {
      const bed = s.objects.find((o) => atBed(o, c));
      const sleepers = bed ? sleepersIn(s, bed) : [];
      const side = sleepers[0]?.id === c.id ? 1 : -1;
      if (bed && onDeck(bed, stashed)) {
        besideBed(ctx, pastime(c).item, bed, side);
        if (sleeperSprite(bed.type, sleepers.length)) return;
      } else {
        // Bunk mates share one tile even after the bed leaves on the dolly.
        const offset = sleepers.length > 1 ? side * 0.32 : 0;
        if (drawFloorSleeper(ctx, c.x - offset, c.y)) return;
      }
    }
    ctx.strokeStyle = c.state === 'fleeing' ? '#ff2d55' : '#2ad4c8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(px, py, 9, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    const shushing = c.archetype === 'santa' && c.layer === 0 && s.time - (s.flags.shushAt ?? NaN) < 12;
    const posing = c.id === s.flags.mascot && s.time - (s.flags.photoAt ?? NaN) < 6;
    const activity = homeActivity(s, c);
    const sprite = crewSprite(c);
    const facing = activity?.facing ?? c.facing;
    const facingScreen = this.facingScreen({ facing });
    drawPerson(ctx, px, py, c.look, {
      lift: haul?.lift,
      walking: c.moving,
      t: (haul ? t * 0.7 : t) + c.id * 5,
      facingScreen,
      facing: shushing || posing ? Math.PI / 4 : facing,
      sprite,
      crouch: c.hiding || tiptoeing(s, c) || posing || (c.layer === 1 && !c.moving && !sleeping && !haul),
      sleeping,
      alpha: c.hiding ? 0.65 : 1,
      work: c.state === 'working' ? WORK_MOTION[c.activeJob] : undefined,
    });
    // The skater's regular outfit already includes a board.
    const carryingBoard = activity?.item === 'board' && sprite === 'char.crew.skater';
    if (activity?.item && !carryingBoard && !cakeDay(s)) {
      hold(ctx, activity.item, px, py, facing, activity.item === 'cards' ? t : t + c.id * 5, activity.deal);
    }
    drawCakePlate(ctx, s, c, px, py, facingScreen, t);
    shush(ctx, s, c, px, py);
    drawTamagotchi(ctx, s, c, t);
  }

  private drawAgentHud(s: GameState, v: ViewState, layer: 0 | 1, nowMs: number) {
    const ctx = this.ctx;
    const tags: NameTag[] = [];
    const speech: Speech[] = [];
    const occupied = [];
    const quiet = v.build || v.demolish || v.knock || v.overlay !== 'none' || s.inspections.some((i) => i.state === 'climbing');
    let voices = this.voices.get(s);
    if (!voices) {
      voices = { crew: new SpeechTrack(), below: new SpeechTrack() };
      this.voices.set(s, voices);
    }
    const conversation = voices.crew.read(s.homeTalk?.line, nowMs);
    const listen = layer === 1 && !quiet && this.cam.zoom >= 0.8;
    let downstairs: Npc['bubble'];
    const addTag = (id: RosterId, label: string, pos: { x: number; y: number }, sleeper?: Crew) => {
      if (layer === 1 && (v.overlay === 'noise' || v.overlay === 'smell')) return;
      if (v.objectiveOpen && v.build && s.objective < 2 && !s.flags.auctionKnown && s.crew.length === 1) return;
      const selected = v.selectedCrew === id;
      if (!selected && this.cam.zoom <= 1.3) return;
      ctx.font = `600 10px ${BODY_FONT}`;
      const y = Math.round(isoY(pos.x, pos.y));
      const bed = sleeper && s.objects.find((o) => atBed(o, sleeper));
      const sprite = sleeper && propSprite(bed ? `build.${bed.type}` : 'build.floor_sleeper');
      const bottom = y + Math.round((sprite?.base ?? 0) / 4);
      tags.push({ label, selected, x: Math.round(isoX(pos.x, pos.y)), y: y + (sleeper ? 16 : 6),
        bed: sprite ? { top: bottom - sprite.h, bottom, width: sprite.w } : undefined,
        width: Math.ceil(ctx.measureText(label).width / 2) * 2 + 6 });
    };
    for (const actor of s.npcs) {
      const n = this.motion.pose(s, actor);
      if (n.state === 'asleep' || n.state === 'gone' || !n.bubble || n.bubble.until <= s.time) continue;
      if (n.layer !== layer) {
        if (listen && !downstairs && overheardRoom(n) !== undefined && this.visible(n.x, n.y, 0)) {
          downstairs = n.bubble;
        }
        continue;
      }
      const seated = n.state === 'eating';
      const x = seated ? n.x + 0.34 * Math.cos(n.facing) : n.x;
      const height = seated ? 40 : n.kind === 'shopper' || n.kind === 'clerk' ? 49 : 36;
      speech.push({ x: isoX(x, n.y), y: isoY(x, n.y, height), text: n.bubble.text, tone: n.bubble.tone });
    }
    const heard = voices.below.read(downstairs, nowMs);
    if (listen && heard) {
      const speaker = s.npcs.find((n) => n.bubble === heard);
      const room = speaker && overheardRoom(speaker);
      if (speaker && room !== undefined) {
        speech.push({ x: isoX(speaker.x, speaker.y), y: isoY(speaker.x, speaker.y), text: heard.text, below: roomLabel(s, room) });
      }
    }
    for (const actor of s.crew) {
      const c = this.motion.pose(s, actor);
      if (c.layer !== layer || c.state === 'away') continue;
      const pos = haulPose(s, c) ?? c;
      const px = isoX(pos.x, pos.y);
      const py = isoY(pos.x, pos.y, c.state === 'sleeping' ? 14 : 36);
      const lit = layer === 1 && s.inspections.some((i) => i.state === 'climbing' && (i.exposure?.[c.id] ?? 0) > 0);
      const text = quiet || !conversation ? undefined : homeLine(s, c, conversation);
      if (lit || (layer === 0 && !text && c.detect <= 0.02 && (!c.bubble || c.bubble.until <= s.time))) {
        ctx.save();
        ctx.translate(Math.round(px), Math.round(py - 11));
        ctx.fillStyle = '#142237';
        ctx.fillRect(-8, -2, 16, 4);
        ctx.fillRect(-4, 0, 8, 4);
        ctx.fillStyle = lit ? '#ff415d' : '#68f6de';
        ctx.fillRect(-2, 0, 4, 4);
        for (const side of [-1, 1]) {
          ctx.fillRect(side * 5 - 2, -1, 4, 2);
          ctx.fillRect(side * 3 - 1, 0, 2, 3);
        }
        ctx.restore();
      }
      occupied.push({ x: px - 10, y: py, width: 20, height: 33 });
      if (c.detect > 0.02 && layer === 0) {
        occupied.push({ x: px - 10, y: py - 16, width: 20, height: 20 });
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(px, py - 6, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = c.detect > 0.75 ? '#ff2d55' : c.detect > 0.22 ? '#ffb000' : '#ffe94a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py - 6, 7, -Math.PI / 2, -Math.PI / 2 + Math.min(1, c.detect) * Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.font = `600 10px ${BODY_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.detect >= 1 ? '!' : '?', px, py - 6);
      } else if (c.bubble && c.bubble.until > s.time) {
        speech.push({ x: px, y: py, text: c.bubble.text, tone: c.bubble.tone });
      } else if (text) speech.push({ x: px, y: py, text, tone: 'home' });
      if (c.state !== 'evacuating') addTag(c.id, c.name, pos, c.state === 'sleeping' ? c : undefined);
    }
    const pet = visibleBandit(s);
    if (pet?.layer === layer) addTag('bandit', pet.name, pet);
    ctx.font = `600 10px ${BODY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (const { label, selected, x, y, width } of placeNameTags(tags)) {
      ctx.fillStyle = selected ? 'rgba(42,212,200,0.95)' : 'rgba(10,10,20,0.7)';
      roundRect(ctx, x - width / 2, y, width, TAG_HEIGHT, 4);
      ctx.fill();
      ctx.fillStyle = selected ? '#06141a' : '#fff';
      ctx.fillText(label, x, y + 9);
      occupied.push({ x: x - width / 2, y, width, height: TAG_HEIGHT });
    }
    drawSpeech(ctx, speech, this.cam.zoom, occupied);
  }

  private conePath(ctx: Ctx | Path2D, x: number, y: number, facing: number, fov: number, range: number) {
    if (this.cones.size > 256) this.cones.clear();
    const key = `${x.toFixed(1)},${y.toFixed(1)},${facing.toFixed(2)},${fov.toFixed(2)},${range.toFixed(1)}`;
    let points = this.cones.get(key);
    if (!points) {
      points = sightPolygon(x, y, facing, fov, range);
      this.cones.set(key, points);
    }
    ctx.moveTo(isoX(x, y), isoY(x, y));
    for (const p of points) ctx.lineTo(isoX(p.x, p.y), isoY(p.x, p.y));
    ctx.closePath();
  }

  private drawCones(s: GameState, _t: number) {
    const ctx = this.ctx;
    const phase = phaseAt(s.time);
    const night = phase === 'night' || phase === 'closing';
    const command = getDerived(s).nookSet.has('command');
    for (const n of s.npcs) {
      if (n.layer !== 0) continue;
      if (n.kind !== 'guard' && n.kind !== 'dayguard' && n.kind !== 'janitor') continue;
      if (n.state === 'asleep' || n.state === 'offduty') continue;
      if (n.kind === 'janitor' && phase !== 'closing' && phase !== 'night') continue;
      const cone = guardCone(n, s);
      ctx.beginPath();
      this.conePath(ctx, n.x, n.y, n.facing, cone.fov, cone.range);
      const chase = n.state === 'chase';
      ctx.fillStyle = chase ? 'rgba(255,45,85,0.22)' : night ? 'rgba(255,240,170,0.16)' : 'rgba(80,140,255,0.10)';
      ctx.fill();
      ctx.strokeStyle = chase ? 'rgba(255,45,85,0.6)' : night ? 'rgba(255,240,170,0.35)' : 'rgba(80,140,255,0.25)';
      ctx.lineWidth = command ? 2 : 1;
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    const map = (s.flags.patrolMapUntil ?? 0) > s.time;
    if (map || (night && s.gary.insider && !s.gary.replaced)) this.drawPatrolRoute(0);
    if (map && s.npcs.some((n) => n.kind === 'guard' && n.route === 1 && n.state !== 'offduty')) this.drawPatrolRoute(1);
    if (night && (s.flags.blackoutUntil ?? 0) <= s.time) {
      for (const c of s.cameras) {
        if (!c.active) continue;
        ctx.beginPath();
        this.conePath(ctx, c.x, c.y, cameraAngle(c, s.time), CAMERA_FOV, CAMERA_RANGE);
        ctx.fillStyle = 'rgba(255,40,40,0.10)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,60,60,0.3)';
        ctx.stroke();
      }
    }
  }

  private drawPatrolRoute(index: number) {
    const ctx = this.ctx;
    const route = LAYOUT.nightRoutes[index];
    ctx.save();
    ctx.strokeStyle = 'rgba(255,201,62,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 6]);
    ctx.beginPath();
    route.forEach((wp, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, isoX(wp.x + 0.5, wp.y + 0.5), isoY(wp.x + 0.5, wp.y + 0.5)));
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  private drawLighting(s: GameState, sky: Daylight, blackout: boolean, t: number, stock: Stock) {
    const light = this.light;
    const power = blackout ? 0 : sky.power;
    const depth = blackout ? Math.min(0.91, sky.depth + 0.25) : sky.depth * (1 - 0.24 * power * sky.lamps);
    light.begin(this.cam, sky, depth);
    if (power > 0) {
      LAYOUT.rooms.forEach((r, ri) => {
        if (r.kind === 'outside' || r.kind === 'dock' || r.kind === 'concourse') return;
        if ((s.rooms[ri].vacant && !s.rooms[ri].popup) || lightsOutForGood(s, ri)) return;
        const radius = Math.min(8, Math.max(r.x1 - r.x0, r.y1 - r.y0) * 0.85 + 2);
        light.pool((r.x0 + r.x1 + 1) / 2, (r.y0 + r.y1 + 1) / 2, radius, (0.32 + 0.32 * sky.lamps) * power);
      });
    }
    // Keep the pool of natural light even when the mall loses power.
    light.pool(24, 14.5, 9, 0.18 * sky.beam + 0.13);
    if (!blackout && sky.lamps) {
      serviceLights(light, sky.lamps);
      landmarkLights(light, s, sky.lamps, stock.seasonal === 'tree');
      for (const [x, y] of [[7, 12], [40, 12]]) {
        light.pool(x, y, 3.4, 0.48 * sky.lamps);
        light.pool(x, y, 3, 0.17 * sky.lamps, '#ffcb80');
      }
      for (const sg of this.signs) {
        const room = s.rooms[sg.room];
        if ((room.vacant && !room.popup) || lightsOutForGood(s, sg.room) || !this.visible(sg.x, sg.y, 160)) continue;
        // Fluorescent light boxes cast a little warm white onto the shutters.
        light.pool(sg.x, sg.y, 2.8, 0.24 * sky.lamps, undefined, 20);
        light.pool(sg.x, sg.y, 2.4, 0.07 * sky.lamps, '#ffe6b9', 24);
      }
    }
    if (sky.lamps) this.drawFixtureLights(s, sky.lamps, blackout, stock);
    const l = light.ctx;
    for (const n of s.npcs) {
      if (n.kind !== 'guard' || n.state === 'asleep' || n.state === 'offduty' || n.layer !== 0) continue;
      const cone = guardCone(n, s);
      const px = isoX(n.x, n.y);
      const py = isoY(n.x, n.y);
      const g = l.createRadialGradient(px, py, 0, px, py, cone.range * TW * 0.55);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(1, 'rgba(0,0,0,0.2)');
      l.globalCompositeOperation = 'destination-out';
      l.globalAlpha = 1;
      l.fillStyle = g;
      l.beginPath();
      this.conePath(l, n.x, n.y, n.facing, cone.fov, cone.range);
      l.fill();
      light.pool(n.x, n.y, 1.7, 0.7);
    }
    for (const c of s.crew) if (c.layer === 0 && c.state !== 'away') light.pool(c.x, c.y, 1.5, 0.65);
    light.end(this.ctx, this.dpr);
    this.skylight.shafts(this.ctx, sky, t);
  }

  private drawFixtureLights(s: GameState, strength: number, blackout: boolean, stock: Stock) {
    const light = this.light;
    const night = phaseAt(s.time) === 'night';
    for (const f of LAYOUT.fixtures) {
      const x = f.x + f.w / 2;
      const y = f.y + f.d / 2;
      if (borrowedCabinet(s, f) || (f.room >= 0 && lightsOutForGood(s, f.room))) continue;
      if (f.kind === 'lamppost') {
        light.pool(x, y, 5, 0.88 * strength);
        light.pool(x, y, 5, 0.38 * strength, '#ffaf53');
        light.pool(x, y, 1.6, 0.74 * strength, '#ffd580', 80, 1);
        light.pool(x, y, 0.42, strength, '#fff6c6', 80, 1);
      } else if (!blackout && !s.rooms[f.room]?.vacant) {
        const accent = shopAccents[f.id];
        if (accent && !s.rooms[f.room]?.tenant && !s.rooms[f.room]?.popup && !(night && accent.closesWithMall)) {
          accent.glow(light, strength);
        }
        if (f.kind === 'fountain' && !fountainDrained(s)) {
          light.pool(x, y, 4.8, 0.86 * strength, undefined, 16);
          light.pool(x, y, 4.6, 0.24 * strength, '#68e0d6', 12);
        } else if (f.kind === 'directory') {
          light.pool(x, y, 1.8, 0.78 * strength, undefined, 24, 0.9);
          light.pool(x, y, 1.6, 0.18 * strength, '#fff2c9', 24, 0.9);
        } else if (f.kind === 'palm') {
          light.pool(x, y, 2.9, 0.82 * strength, undefined, 23, 0.75);
          light.pool(x, y, 2.6, 0.28 * strength, '#ffab50', 18, 0.8);
          light.pool(x, y, 0.96, 0.42 * strength, '#ffca65', 36, 1.3);
        } else if (f.kind === 'seasonal' && stock.seasonal === 'tree') {
          light.pool(x, y, 2.3, 0.74 * strength, undefined, 30, 0.9);
          light.pool(x, y, 2.1, 0.35 * strength, '#ffc93e', 28);
        } else if (f.kind === 'tvstack') {
          light.pool(x, y, 2.1, 0.68 * strength, undefined, 29, 0.85);
          light.pool(x + 0.5, y, 2.7, 0.32 * strength, f.color2, 20);
        } else if (f.kind === 'cabinet' || f.kind === 'vending' || f.kind === 'tokens' || f.kind === 'monitors' || f.kind === 'ddr') {
          light.pool(x, y, 2.6, 0.74 * strength, undefined, 25, 0.8);
          light.pool(x, y, 2.3, 0.32 * strength, f.color2, 30, 0.85);
        }
      }
    }
  }

  private drawSigns(s: GameState, night: boolean, t: number, blackout: boolean, stock: Stock) {
    const ctx = this.ctx;
    for (const front of this.signs) {
      const counter = openCounter(s, front.room);
      // The front panel is nine pixels left of the sprite's bottom centre.
      const sg = counter ? { ...front, x: counter.x + counter.w / 2, y: counter.y + counter.d / 2 + 9 / 32 } : front;
      if (!this.visible(sg.x, sg.y, 128)) continue;
      const r = LAYOUT.rooms[sg.room];
      const rs = s.rooms[sg.room];
      if (rs.popup) {
        const span = sg.dir === 'x' ? r.x1 - r.x0 + 1 : r.y1 - r.y0 + 1;
        popupSign(ctx, popupName(s), sg.x, sg.y, sg.dir, Math.min(3.6, span - 0.12), t, !night && !blackout);
        continue;
      }
      const vacant = rs.vacant;
      if (vacant) farewellNote(ctx, s, sg);
      const tenantName = rs.tenant ? TENANT_BY_ID[rs.tenant]?.name : null;
      const name = tenantName ? tenantName : vacant ? 'SPACE AVAILABLE' : r.name;
      const accent = tenantName ? '#5ccfc2' : r.accent;
      const neon = r.kind === 'store' && r.floor === 'arcade' && !tenantName && !vacant;
      const size = r.kind === 'anchor' ? 13 : r.kind === 'food' ? 6 : name.length > 12 ? 7 : 9;
      const z = counter ? 6 : r.kind === 'food' ? 31 : 44;
      const len = counter ? 1.375 : r.kind === 'food' ? 1.6 : Math.min(3.6, name.length * 0.24 + 0.6);
      const ax = sg.dir === 'x' ? sg.x - len / 2 : sg.x;
      const ay = sg.dir === 'x' ? sg.y : sg.y - len / 2;
      const bx = sg.dir === 'x' ? sg.x + len / 2 : sg.x;
      const by = sg.dir === 'x' ? sg.y : sg.y + len / 2;
      const powerFlicker = lightsOutForGood(s, sg.room)
        || !vacant && powerProjectRatio(s, sg.room) >= 0.9 && Math.sin(t * 2.4 + sg.room * 7) > 0.78;
      const panel = vacant ? '#2a2a2a' : mix('#181820', accent, 0.12);
      const letters = powerFlicker ? '#6a6370' : blackout ? '#aba7c0' : vacant
        ? '#aaa'
        : mix(accent, '#fff3d9', neon ? 0.45 : night ? 0.9 : 0.67);
      if (r.kind === 'store' && !vacant && !tenantName) {
        const sale = clearanceSign(s, sg.room);
        if (sale) {
          faceQuad(ctx, ax, ay, bx, by, z - 22, z - 10, '#9f2038');
          isoText(ctx, sale, sg.x, sg.y, z - 16, sg.dir, 8, '#fff5de', { maxWidth: len * 30 });
        } else if (stock.seasonal === 'tree') {
          shopGarland(ctx, sg.x, sg.y, z - size, sg.dir, len, !powerFlicker && !blackout && !night);
        }
      }
      const halfHeight = counter ? 4 : size * 0.9;
      faceQuad(ctx, ax, ay, bx, by, z - halfHeight, z + halfHeight, panel);
      isoText(ctx, name.toUpperCase(), sg.x, sg.y, z, sg.dir, size, letters, {
        glow: neon && !blackout && !powerFlicker ? accent : undefined,
        maxWidth: len * 40,
      });
    }
  }

  private drawMallOverlays(s: GameState, t: number) {
    const ctx = this.ctx;
    for (const ins of s.inspections) {
      if (ins.state === 'done' || ins.kind !== 'sweep') continue;
      const px = isoX(ins.x + 0.5, ins.y + 0.5);
      const py = isoY(ins.x + 0.5, ins.y + 0.5, 60 + Math.sin(t * 0.1) * 3);
      ctx.fillStyle = '#ff2d55';
      ctx.font = `24px ${DISPLAY_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('⚠', px, py);
    }
    if (s.score && s.score.usesLeft > 0) {
      const sc = s.score;
      const px = isoX(sc.x + 0.5, sc.y + 0.5);
      const py = isoY(sc.x + 0.5, sc.y + 0.5, 48 + Math.sin(t * 0.12) * 4);
      ctx.fillStyle = '#ffd000';
      ctx.strokeStyle = 'rgba(20,16,28,0.9)';
      ctx.lineWidth = 3;
      ctx.font = `700 11px ${BODY_FONT}`;
      ctx.textAlign = 'center';
      const label = sc.name.toUpperCase();
      ctx.strokeText(label, px, py);
      ctx.fillText(label, px, py);
    }
  }

  private drawCeiling(s: GameState, v: ViewState, t: number, sky: Daylight, hatchLit: boolean) {
    const ctx = this.ctx;
    const phase = phaseAt(s.time);
    const visit = s.inspections.length ? visitQueue(s, v.inspectionId).visit : undefined;
    const forecast = visit && forecastInspection(s, visit);
    const searching = visit?.state === 'climbing';
    const stashed = searching && forecast ? forecast.stashed : [];
    this.drawHome(ctx, s, t, sky, hatchLit, { v, stashed });
    flyingPillow(ctx, s);
    this.drawCeilingLighting(s, sky, stashed, hatchLit);
    if (v.hideUI) return;
    if (v.overlay === 'noise' || v.overlay === 'smell') this.heat.draw(ctx, s, v.overlay, 1);
    this.drawCeilingSignals(s, t, phase, stashed);
    this.drawCrewAndTipBelow(s);
    if (!searching || v.build || v.overlay !== 'none') this.drawRoomLabels(s, v);
    if (visit && forecast) this.drawInspection(s, visit, forecast, t);
    this.drawAgentHud(s, v, 1, t * 33);

    if (v.overlay === 'power') this.drawPowerOverlay(s, stashed);
  }

  // The print uses the same furniture and floor, with a posed crew in place of live activity.
  drawHome(ctx: Ctx, s: GameState, t: number, sky: Daylight, hatchLit: boolean, live?: { v: ViewState; stashed: Placed[] }) {
    ctx.save();
    ctx.fillStyle = live?.v.xray ? 'rgba(6,5,12,0.25)' : 'rgba(6,5,12,0.55)';
    ctx.fill(this.interior);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = live?.v.xray ? 0.25 : 0.86;
    if (this.ceilingCanvas) ctx.drawImage(this.ceilingCanvas, MAP_X, 0);
    for (const [color, path] of this.ceilingTiles) {
      ctx.fillStyle = color;
      ctx.fill(path);
    }
    ctx.restore();

    this.skylight.roof(ctx, sky);
    if (live) this.drawRoomOutlines(s);

    for (let i = 0; i < N; i++) {
      if (!s.deck[i]) continue;
      const x = i % W;
      const y = Math.floor(i / W);
      if (this.deckTiles.length) {
        ctx.drawImage(this.carpetTiles[s.deck[i] - 2] ?? this.deckTiles[hash2(x, y, 2) > 0.5 ? 1 : 0], isoX(x, y) - TW / 2, isoY(x, y, 1));
        continue;
      }
      ctx.fillStyle = hash2(x, y, 2) > 0.5 ? '#d2a66c' : '#dcb078';
      ctx.beginPath();
      diamondPath(ctx, x, y, 1, 1, 1, 0.01);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,230,180,0.35)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(90,60,30,0.45)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let k = 1; k < 3; k++) {
        ctx.moveTo(isoX(x + k / 3, y), isoY(x + k / 3, y, 1));
        ctx.lineTo(isoX(x + k / 3, y + 1), isoY(x + k / 3, y + 1, 1));
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(60,40,20,0.6)';
      for (const [fx, fy] of [
        [0.15, 0.15],
        [0.85, 0.85],
      ])
        ctx.fillRect(isoX(x + fx, y + fy) - 0.6, isoY(x + fx, y + fy, 1) - 0.4, 1.2, 0.8);
    }

    const hx = LAYOUT.hatch.x;
    const hy = LAYOUT.hatch.y;
    ctx.fillStyle = '#1b1622';
    ctx.beginPath();
    diamondPath(ctx, hx, hy, 1, 1, 2, 0.06);
    ctx.fill();
    drawPropSprite(ctx, 'build.hatch', hx, hy);
    if (hatchLit) hatchGlow(ctx, sky.lamps, t);
    drawHomeFloor(ctx, s);
    drawGaryCookies(ctx, s);

    const items: Drawable[] = [];
    for (let i = 0; i < N; i++) {
      const k = LAYOUT.ceilingKind[i];
      const x = i % W;
      const y = Math.floor(i / W);
      if (k === C_DUCT) {
        const horiz = (x > 0 && LAYOUT.ceilingKind[idx(x - 1, y)] === C_DUCT)
          || (x < W - 1 && LAYOUT.ceilingKind[idx(x + 1, y)] === C_DUCT);
        items.push({
          depth: x + y + 1,
          order: 1,
          fn: () => {
            const duct = propSprite('build.duct', hash2(x, y) < 0.14 ? 1 : 0);
            if (!duct) return;
            ctx.save();
            ctx.translate(isoX(x, y), isoY(x, y));
            if (!horiz) ctx.scale(-1, 1);
            ctx.drawImage(duct.img, -24, -9);
            ctx.restore();
          },
        });
      } else if (k === C_AC && (x === 0 || LAYOUT.ceilingKind[idx(x - 1, y)] !== C_AC)
        && (y === 0 || LAYOUT.ceilingKind[idx(x, y - 1)] !== C_AC))
      {
        items.push({
          depth: x + y + 2,
          order: 1,
          fn: () => {
            if (drawPropSprite(ctx, 'build.ac', x, y, { w: 2, d: 2 })) return;
            box(ctx, x + 0.05, y + 0.05, 1.9, 1.9, 30, '#8a9098', 0, { top: '#a8aeb6' });
            ctx.save();
            ctx.translate(isoX(x + 1, y + 1), isoY(x + 1, y + 1, 30));
            ctx.scale(1, 0.5);
            ctx.rotate(t * 0.2);
            ctx.fillStyle = '#555';
            ctx.beginPath();
            ctx.arc(0, 0, 18, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#888';
            for (let b = 0; b < 4; b++) {
              ctx.rotate(Math.PI / 2);
              ctx.fillRect(-3, 0, 6, 16);
            }
            ctx.restore();
          },
        });
      }
    }
    for (const o of s.objects) {
      if (BUILD[o.type].floor) continue;
      const target = o.haul;
      if (live && target) {
        const mover = target.lifting && s.crew.find((c) => c.id === target.bat);
        const distance = mover ? Math.hypot(mover.x - target.x - 0.5, mover.y - target.y - 0.5) : 2;
        if (distance > 1)
          items.push({ depth: target.x + target.y + 1, order: 2, fn: () => {
            ctx.save();
            ctx.globalAlpha = 0.42 * Math.min(1, distance - 1);
            drawBuildable(ctx, o.type, target.x, target.y, t, { powered: false, inUse: false, rotation: o.rotation, upgraded: o.upgraded,
              portraitSprite: o.portrait?.sprite });
            ctx.restore();
          } });
      }
      if (live && !onDeck(o, live.stashed)) continue;
      const inUse = o.usedUntil > s.time;
      items.push({ depth: o.x + o.y + 1, order: 2,
        fn: () =>
          drawBuildable(ctx, o.type, o.x, o.y, t, { powered: o.powered && !lampAsleep(s, o), inUse, rotation: o.rotation,
            alert: live && o.jammed, sleepers: live ? sleepersIn(s, o).length : 0, upgraded: o.upgraded, home: { s, o } }) });
    }
    if (live) this.collectAgents(s, items, t, 1, live.stashed);
    items.sort((a, b) => a.depth - b.depth || a.order - b.order);
    for (const it of items) it.fn();
  }

  private drawRoomOutlines(s: GameState) {
    const ctx = this.ctx;
    ctx.lineWidth = 1.4;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ri = ceilingRoomAt[idx(x, y)];
        if (ri < 0) continue;
        const col = complaintColor(s, ri, 0.45);
        ctx.strokeStyle = col;
        ctx.beginPath();
        if (y === 0 || ceilingRoomAt[idx(x, y - 1)] !== ri) {
          ctx.moveTo(isoX(x, y), isoY(x, y, 1));
          ctx.lineTo(isoX(x + 1, y), isoY(x + 1, y, 1));
        }
        if (x === 0 || ceilingRoomAt[idx(x - 1, y)] !== ri) {
          ctx.moveTo(isoX(x, y), isoY(x, y, 1));
          ctx.lineTo(isoX(x, y + 1), isoY(x, y + 1, 1));
        }
        if (y === H - 1 || ceilingRoomAt[idx(x, y + 1)] !== ri) {
          ctx.moveTo(isoX(x, y + 1), isoY(x, y + 1, 1));
          ctx.lineTo(isoX(x + 1, y + 1), isoY(x + 1, y + 1, 1));
        }
        if (x === W - 1 || ceilingRoomAt[idx(x + 1, y)] !== ri) {
          ctx.moveTo(isoX(x + 1, y), isoY(x + 1, y, 1));
          ctx.lineTo(isoX(x + 1, y + 1), isoY(x + 1, y + 1, 1));
        }
        ctx.stroke();
      }
    }
  }

  private drawPowerOverlay(s: GameState, stashed: Placed[]) {
    const ctx = this.ctx;
    for (const o of s.objects) {
      if (!onDeck(o, stashed)) continue;
      const def = BUILD[o.type];
      if (def.supply) {
        ctx.strokeStyle = o.powered ? 'rgba(255,214,60,0.9)' : 'rgba(255,60,60,0.9)';
        ctx.fillStyle = o.powered ? 'rgba(255,214,60,0.08)' : 'rgba(255,60,60,0.08)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(isoX(o.x + 0.5, o.y + 0.5), isoY(o.x + 0.5, o.y + 0.5), def.radius! * TW * 0.707, def.radius! * TH * 0.707, 0, 0,
          Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        const label = `${o.supplyLoad}/${def.supply}W`;
        ctx.font = `600 10px ${BODY_FONT}`;
        ctx.fillStyle = '#ffe94a';
        ctx.textAlign = 'center';
        ctx.fillText(label, isoX(o.x + 0.5, o.y + 0.5), isoY(o.x + 0.5, o.y + 0.5, 22));
      } else if (def.power) {
        ctx.fillStyle = o.powered ? '#ffe94a' : '#ff2d55';
        ctx.font = `600 12px ${BODY_FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(o.powered ? '⚡' : '✕', isoX(o.x + 0.5, o.y + 0.5), isoY(o.x + 0.5, o.y + 0.5, 30));
      }
    }
  }

  private drawCeilingLighting(s: GameState, sky: Daylight, stashed: Placed[], hatchLit: boolean) {
    const light = this.light;
    const dale = activeDale(s);
    const daylight = 0.21 + sky.depth * 0.46 - 0.08 * sky.power;
    const ambient = dale?.lightsOut ? 0.69 : dale?.state === 'climbing' ? Math.max(0.48, daylight) : daylight;
    light.begin(this.cam, sky, ambient);
    light.pool(24, 14.5, 10, 0.46 + sky.beam * 0.38);
    light.pool(24, 14.5, 12, 0.14 * sky.lamps, '#5788ff');
    light.pool(24, 14.5, 12, 0.17 * sky.beam, '#ffc067');
    const { x, y } = LAYOUT.hatch;
    if (hatchLit) {
      light.pool(x + 0.5, y + 0.5, 3, 0.72);
      light.pool(x + 0.5, y + 0.5, 2.8, 0.24 + 0.1 * sky.lamps, '#ffb359');
    }
    for (const c of s.crew) if (c.layer === 1 && c.state !== 'away' && !c.hiding) light.pool(c.x, c.y, 1.7, 0.58);
    for (const o of s.objects) {
      const def = BUILD[o.type];
      if (!def.light || !o.powered || !onDeck(o, stashed) || lampAsleep(s, o)) continue;
      light.pool(o.x + 0.5, o.y + 0.5, def.light * 1.3, 0.95);
      light.pool(o.x + 0.5, o.y + 0.5, def.light * 1.2, 0.34, `rgb(${def.lightColor})`, o.type === 'pc' ? 21 : 8);
    }
    light.end(this.ctx, this.dpr);
  }

  private drawCeilingSignals(s: GameState, t: number, phase: ReturnType<typeof phaseAt>, stashed: Placed[]) {
    const ctx = this.ctx;
    ctx.save();
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = idx(x, y);
        const ri = ceilingRoomAt[i];
        if (ri < 0) continue;
        const rs = s.rooms[ri];
        if (rs.vacant || rs.popup) continue;
        const r = LAYOUT.rooms[ri];
        const tenant = rs.tenant ? TENANT_BY_ID[rs.tenant] : null;
        const noiseMask = tenant ? tenant.noiseMask : r.noiseMask;
        const smellMask = tenant ? tenant.smellMask : r.smellMask;

        const n = runtime(s).noiseField[i];
        if (n * (1 - noiseMask) >= 0.45 && presence(s, ri, phase) > 0) {
          const isPeak = (x === 0 || n >= runtime(s).noiseField[idx(x - 1, y)])
            && (x === W - 1 || n >= runtime(s).noiseField[idx(x + 1, y)])
            && (y === 0 || n >= runtime(s).noiseField[idx(x, y - 1)])
            && (y === H - 1 || n >= runtime(s).noiseField[idx(x, y + 1)]);
          if (isPeak) {
            const px = isoX(x + 0.5, y + 0.5);
            const py = isoY(x + 0.5, y + 0.5, 2);
            const ph = (t * 0.04 + hash2(x, y, 3)) % 1;
            const rad = 5 + ph * Math.min(22, 10 + n * 4);
            ctx.strokeStyle = `rgba(255,145,95,${(1 - ph) * 0.48})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.ellipse(px, py, rad, rad * 0.5, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        const sm = s.smell[i];
        if (sm >= 6 && smellMask < 0.85) {
          const isPeak = (x === 0 || sm >= s.smell[idx(x - 1, y)])
            && (x === W - 1 || sm >= s.smell[idx(x + 1, y)])
            && (y === 0 || sm >= s.smell[idx(x, y - 1)])
            && (y === H - 1 || sm >= s.smell[idx(x, y + 1)]);
          if (isPeak) {
            const px = isoX(x + 0.5, y + 0.5);
            const py = isoY(x + 0.5, y + 0.5, 8);
            ctx.lineWidth = 1.3;
            for (let k = 0; k < 2; k++) {
              const ph = (t * 0.025 + k * 0.5 + hash2(x, y, k + 7)) % 1;
              const ox = (k === 0 ? -4 : 4) + Math.sin(ph * 6 + x) * 3;
              const oy = -ph * 22;
              ctx.strokeStyle = `rgba(198,224,110,${Math.sin(ph * Math.PI) * 0.45})`;
              ctx.beginPath();
              ctx.moveTo(px + ox, py + oy + 5);
              ctx.quadraticCurveTo(px + ox + 3, py + oy + 2, px + ox - 1, py + oy - 3);
              ctx.stroke();
            }
          }
        }
      }
    }

    for (const o of s.objects) {
      if (o.type !== 'splice' || !o.powered || o.tapRoom < 0 || !onDeck(o, stashed)) continue;
      const ratio = powerProjectRatio(s, o.tapRoom);
      if (ratio < 0.9) continue;
      const px = isoX(o.x + 0.5, o.y + 0.5);
      const py = isoY(o.x + 0.5, o.y + 0.5, 10);
      const pulse = 0.35 + 0.25 * Math.sin(t * 0.22 + o.id);
      ctx.strokeStyle = ratio > 1 ? `rgba(255,80,70,${pulse})` : `rgba(255,195,60,${pulse})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(px, py, 10, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCrewAndTipBelow(s: GameState) {
    const ctx = this.ctx;
    for (const c of s.crew) {
      if (c.layer !== 0 || c.state === 'away') continue;
      const px = isoX(c.x, c.y);
      const py = isoY(c.x, c.y);
      ctx.fillStyle = '#2ad4c8';
      ctx.beginPath();
      ctx.ellipse(px, py, 5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (s.score && s.score.usesLeft > 0) {
      const px = isoX(s.score.x + 0.5, s.score.y + 0.5);
      const py = isoY(s.score.x + 0.5, s.score.y + 0.5);
      ctx.fillStyle = '#ffd000';
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `700 9px ${BODY_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('HOT TIP', px, py - 7);
    }
  }

  private drawRoomLabels(s: GameState, v: ViewState) {
    const heat = v.overlay === 'noise' || v.overlay === 'smell' ? v.overlay : null;
    const cover = heat === 'noise' ? noiseCoverFactor(s) : 1;
    const peak = heat && v.layer === 1 ? peakHeatTile(s, heat) : -1;
    const peakX = isoX(peak % W + 0.5, Math.floor(peak / W) + 0.5);
    const peakY = isoY(peak % W + 0.5, Math.floor(peak / W) + 0.5, 1);
    const ctx = this.ctx;
    const hover = v.hover;
    const buildingHome = v.objectiveOpen && !s.flags.auctionKnown && s.objective < 2 && !s.inspections.length && v.overlay === 'none'
      && !v.xray && (!v.build || v.build === 'deck' || v.build === 'sleeping_bag');
    const rooms = v.layer === 1 ? ceilingRoomAt : LAYOUT.roomAt;
    const hoveredRoom = hover && inBounds(hover.x, hover.y) ? rooms[idx(hover.x, hover.y)] : -1;
    LAYOUT.rooms.forEach((r, ri) => {
      if (!r.ceiling || (!heat && r.kind === 'court')) return;
      const rs = s.rooms[ri];
      // Center Court occupies the middle of the concourse.
      const right = heat && r.kind === 'concourse' ? LAYOUT.rooms[LAYOUT.roomIndex.court].x0 : r.x1 + 1;
      const cxw = (r.x0 + right) / 2;
      const cyw = r.y1 - r.y0 >= 3 ? r.y0 + 1.2 : (r.y0 + r.y1 + 1) / 2;
      const px = isoX(cxw, cyw);
      let py = isoY(cxw, cyw, 2);
      const small = (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1) < 12;
      const hovered = hoveredRoom === ri;
      const showComplaint = heat && !rs.vacant && !rs.popup && rs.complaint >= 15;
      if (heat) {
        if (!hovered && !showComplaint && LAYOUT.roomAt[peak] !== ri && this.cam.zoom < (small ? 1.25 : 0.75)) return;
      } else if (small && this.cam.zoom < 0.9) return;
      if (buildingHome && !hovered && !rs.complaint) return;
      const tenantName = rs.tenant ? TENANT_BY_ID[rs.tenant]?.name : null;
      const name = rs.popup ? `${popupName(s)} (yours)` : tenantName ? `${tenantName} (tenant)` : rs.vacant ? `${r.name} (vacant)` : r.name;
      const tolerance = heat && v.layer === 0 ? roomTolerance(s, heat, ri, cover) : null;
      const powerRatio = v.overlay === 'power' ? powerProjectRatio(s, ri) : 0;
      const showPower = v.overlay === 'power' && (!rs.vacant || rs.popup) && (rs.power > 0.05 || powerRatio > 0.02);
      ctx.font = `600 ${small ? 9 : 10}px ${BODY_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const w = Math.max(ctx.measureText(name).width + 10, 50);
      const h = showPower ? 22 : 16;
      const detail = [tolerance?.label, showComplaint && `Complaints ${Math.floor(rs.complaint)}/100`].filter(Boolean).join(' · ');
      const detailWidth = detail ? ctx.measureText(detail).width + 10 : 0;
      if (peak >= 0 && Math.abs(peakX - px) < (Math.max(w, detailWidth) + TW) / 2) {
        const aboveTile = peakY - TH / 2 - (detail ? 24 : 10);
        if (py > aboveTile && py - 9 < peakY + TH / 2) py = aboveTile;
      }
      if (!hovered && !v.build && v.overlay === 'none'
        && s.crew.some((c) =>
          c.layer === 1 && c.state !== 'away' && Math.abs(isoX(c.x, c.y) - px) < w / 2 + 12 && Math.abs(isoY(c.x, c.y, 12) - py) < 29
        )) return;
      ctx.fillStyle = hovered ? 'rgba(15,74,82,0.95)' : 'rgba(27,22,34,0.62)';
      ctx.fillRect(px - w / 2, py - 9, w, h);
      if (hovered) {
        ctx.fillStyle = '#5ccfc2';
        ctx.fillRect(px - w / 2, py - 9, w, 1);
      }
      ctx.fillStyle = rs.vacant && !rs.popup ? '#9a8f8f' : '#fbf6ec';
      ctx.fillText(name, px, py - 1);
      if (showPower) {
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(px - w / 2 + 5, py + 7, w - 10, 3);
        ctx.fillStyle = powerRatio > 1 ? '#ff4f5e' : powerRatio >= 0.85 ? '#ffc93e' : '#5ccfc2';
        ctx.fillRect(px - w / 2 + 5, py + 7, (w - 10) * Math.min(1, powerRatio), 3);
        ctx.font = `600 9px ${BODY_FONT}`;
        ctx.fillStyle = powerRatio > 1 ? '#ff7a85' : powerRatio >= 0.85 ? '#ffd666' : '#8ef0e4';
        ctx.fillText(powerRatio > 1 ? 'OVERDRAWN' : powerRatio >= 0.85 ? 'RUNNING HOT' : 'TAPPED', px, py + 19);
      }
      if (detail) {
        ctx.fillStyle = 'rgba(22,17,36,0.9)';
        ctx.fillRect(px - detailWidth / 2, py + 7, detailWidth, 14);
        ctx.fillStyle = !showComplaint ? '#fbf6ec' : rs.complaint >= 90 ? '#ff8592' : '#ffd666';
        ctx.fillText(detail, px, py + 14);
      }
    });
  }

  private drawInspection(s: GameState, ins: Inspection, f: InspectionForecast, t: number) {
    const ctx = this.ctx;
    drawSearchArea(ctx, ins, f);
    drawEvidence(ctx, ins, f);
    if (ins.state !== 'climbing') return;
    const npc = s.npcs.find((n) => n.id === ins.npcId);
    if (!npc) return;
    const dale = ins.kind === 'complaint';
    const progress = 1 - npc.timer / SEARCH_MINUTES;
    const angle = beamAngle(ins, npc.timer);
    const px = isoX(ins.x + .5, ins.y + .5);
    const py = isoY(ins.x + .5, ins.y + .5, 3);
    ctx.save();
    if (dale && f.verdict === 'search') {
      // Clip to the same line of sight as the simulated beam.
      ctx.save();
      ctx.beginPath();
      for (const i of f.visible) diamondPath(ctx, i % W, Math.floor(i / W), 1, 1, 3);
      ctx.clip();
      ctx.translate(px, py);
      ctx.scale(1, 0.5);
      ctx.rotate(angle + Math.PI / 4);
      const reach = (ins.lightsOut ? 1.8 : ins.radius + 1.5) * TW / Math.SQRT2;
      const beam = ctx.createLinearGradient(0, 0, reach, 0);
      beam.addColorStop(0, 'rgba(255,255,228,0.86)');
      beam.addColorStop(0.68, 'rgba(255,236,150,0.44)');
      beam.addColorStop(1, 'rgba(255,207,91,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(reach, -reach * 0.25);
      ctx.lineTo(reach, reach * 0.25);
      ctx.lineTo(0, 4);
      ctx.fill();
      ctx.restore();
    }
    const head = (actor: Npc, px: number, py: number, facing: number) => {
      // Clip the inspector at the lip of the open ceiling tile.
      ctx.fillStyle = '#19151f';
      ctx.strokeStyle = visitColor[ins.kind];
      ctx.beginPath();
      ctx.ellipse(px, py, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.beginPath();
      ctx.rect(px - 16, py - 35, 32, 39);
      ctx.clip();
      drawPerson(ctx, px, py + 15 + Math.max(0, 1 - progress * 7) * 18, actor.look, { sprite: npcSprite(actor), t, walking: false, facing,
        facingScreen: Math.cos(facing) - Math.sin(facing) });
      ctx.restore();
    };
    head(npc, px, py, angle);
    if (ins.partner) {
      const partner = s.npcs.find((n) => n.id === ins.partner!.npcId);
      const { x, y } = ins.partner;
      if (partner) head(partner, isoX(x + .5, y + .5), isoY(x + .5, y + .5, 3), Math.atan2(ins.y - y, ins.x - x));
    }
    if (ins.kind !== 'complaint' && progress > 0.12 && progress < 0.42) {
      const line = f.verdict === 'sign' ? 'Nope.' : f.verdict === 'raccoon'
        ? 'There he is!'
        : {
          power: f.trails.length ? 'Where’s this wire go?' : 'Which breaker?',
          pest: f.trails.length ? 'Stronger over here.' : 'Any droppings?',
          fire: f.trails.length ? 'That line’s maxed out.' : 'Any heaters?',
          sweep: ins.partner ? 'You take that side.' : 'Police!',
        }[ins.kind];
      bubble(ctx, px, py - 40, line, ins.kind === 'sweep' ? 'alert' : 'info');
    }
    if (dale) {
      const target = f.exposed.find((o) => inBeam(ins, o, npc.timer));
      const name = target?.type === 'pc' ? 'A computer' : target && BUILD[target.type].name;
      const reaction = ins.seen?.length ? 'Hey!' : f.verdict === 'raccoon'
        ? 'Raccoon. Good enough.'
        : f.verdict === 'sign'
        ? 'Nope.'
        : name
        ? name + '?'
        : progress < 0.3
        ? 'Hmm…'
        : progress > 0.85
        ? 'Coffee time.'
        : '';
      if (reaction) bubble(ctx, px, py - 40, reaction, ins.seen?.length ? 'alert' : 'info');
    }
    ctx.restore();
  }

  private drawKnockRipple(s: GameState, t: number) {
    if ((s.flags.knockUntil ?? 0) <= s.time) return;
    const ctx = this.ctx;
    const x = s.flags.knockX ?? 0;
    const y = s.flags.knockY ?? 0;
    const px = isoX(x + 0.5, y + 0.5);
    const py = isoY(x + 0.5, y + 0.5, 4);
    ctx.save();
    for (let k = 0; k < 2; k++) {
      const ph = (t * 0.08 + k * 0.5) % 1;
      const rad = 8 + ph * 34;
      ctx.strokeStyle = `rgba(255,220,120,${(1 - ph) * 0.85})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(px, py, rad, rad * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  pickCrew(s: GameState, v: ViewState, sx: number, sy: number) {
    let nearest: Crew | Pet | undefined;
    let distance = 1;
    const width = Math.max(10, 15 * this.cam.zoom);
    for (const c of s.crew) {
      if (c.layer !== v.layer || c.state === 'away' || (c.state === 'evacuating' && c.hiding)) continue;
      const pos = haulPose(s, c) ?? c;
      const sleeping = c.state === 'sleeping';
      const p = this.worldToScreen(pos.x, pos.y, sleeping ? 6 : 17);
      const height = Math.max(10, (sleeping ? 12 : 22) * this.cam.zoom);
      const d = ((p.x - sx) / width) ** 2 + ((p.y - sy) / height) ** 2;
      if (d < distance) {
        nearest = c;
        distance = d;
      }
    }
    const pet = visibleBandit(s);
    if (pet?.layer === v.layer) {
      const p = this.worldToScreen(pet.x, pet.y, 6);
      const height = Math.max(8, 9 * this.cam.zoom);
      const d = ((p.x - sx) / width) ** 2 + ((p.y - sy) / height) ** 2;
      if (d < distance) return pet;
    }
    return nearest;
  }

  hoveredCrew(s: GameState, v: ViewState) {
    if (!v.hoverScreen || !v.hover || v.build || v.demolish || v.knock) return;
    return this.pickCrew(s, v, v.hoverScreen.x, v.hoverScreen.y);
  }

  hoveredPerson(s: GameState, v: ViewState) {
    const sc = v.hoverScreen;
    if (!v.hover || !sc || v.layer || v.build || v.demolish || v.knock) return;
    let best = 1;
    let person;
    for (const n of s.npcs) {
      if (n.layer) continue;
      const p = this.worldToScreen(n.x, n.y);
      const dx = (p.x - sc.x) / this.cam.zoom;
      const dy = (p.y - sc.y) / this.cam.zoom - 19;
      const dist = (dx / 13) ** 2 + (dy / 23) ** 2;
      if (dist < best) {
        best = dist;
        person = n;
      }
    }
    return person;
  }

  private drawCursor(s: GameState, v: ViewState, t: number) {
    const ctx = this.ctx;
    const knockError = v.knock && knockBlocked(s);
    if (v.knock && !knockError && v.layer === 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(92,207,194,0.12)';
      ctx.strokeStyle = 'rgba(92,207,194,0.28)';
      ctx.lineWidth = 0.8;
      for (let i = 0; i < N; i++) {
        if (knockTargetError(s, i % W, Math.floor(i / W))) continue;
        ctx.beginPath();
        diamondPath(ctx, i % W, Math.floor(i / W), 1, 1, 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    if (!v.hover || this.hoveredCrew(s, v) || this.hoveredPerson(s, v)) return;
    const { x, y } = v.hover;
    if (!inBounds(x, y)) return;
    if (v.knock) {
      const error = knockError || knockTargetError(s, x, y);
      const target = error ? null : knockTarget(s, x, y);
      const ok = !!target;
      ctx.fillStyle = ok ? 'rgba(255,210,80,0.32)' : 'rgba(255,45,85,0.25)';
      ctx.strokeStyle = ok ? '#ffd250' : '#ff2d55';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      diamondPath(ctx, x, y, 1, 1, 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = `700 10px ${BODY_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = ok ? '#ffd250' : '#ff7a90';
      const label = error || (target ? `Lure ${target.guard.name}` : 'No guard will follow');
      const sx = isoX(x + 0.5, y + 0.5);
      const sy = isoY(x + 0.5, y + 0.5, 18);
      ctx.strokeStyle = '#19162c';
      ctx.lineWidth = 3;
      ctx.strokeText(label, sx, sy);
      ctx.fillText(label, sx, sy);
      return;
    }
    if (v.build && v.layer === (BUILD[v.build].floor ? 0 : 1)) {
      const tiles: [number, number][] = [];
      if (v.dragStart && v.moving === null && (v.build === 'deck' || v.build === 'carpet' || v.build === 'foam')) {
        const x0 = Math.min(v.dragStart.x, x);
        const x1 = Math.max(v.dragStart.x, x);
        const y0 = Math.min(v.dragStart.y, y);
        const y1 = Math.max(v.dragStart.y, y);
        for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) tiles.push([xx, yy]);
      } else tiles.push([x, y]);
      const drag = tiles.length > 1 && (v.build === 'deck' || v.build === 'carpet' || v.build === 'foam')
        ? previewDrag(s, v.build, tiles)
        : null;
      const single = drag ? null : previewPlacement(s, v.build, x, y, v.moving);
      for (const [tx, ty] of tiles) {
        const price = drag?.get(idx(tx, ty));
        const invalid = single ? !!single.error : price === undefined;
        const short = single ? single.short : (price ?? 0) > s.cash;
        if (v.build === 'carpet' && this.carpetTiles.length && !invalid) {
          ctx.drawImage(this.carpetTiles[v.carpet ?? 0], isoX(tx, ty) - TW / 2, isoY(tx, ty, 1));
        }
        ctx.fillStyle = invalid ? 'rgba(255,45,85,0.35)' : short ? 'rgba(255,177,32,0.45)' : 'rgba(42,212,200,0.35)';
        ctx.strokeStyle = invalid ? '#ff6b86' : short ? '#ffc93e' : '#5ccfc2';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        diamondPath(ctx, tx, ty, 1, 1, 2);
        ctx.fill();
        ctx.stroke();
      }
      if (v.build !== 'deck' && v.build !== 'carpet') {
        ctx.save();
        ctx.globalAlpha = 0.7;
        const plan = previewPower(s, v.build, x, y, v.moving);
        const moving = v.moving === null ? undefined : s.objects.find((o) => o.id === v.moving);
        drawBuildable(ctx, v.build, x, y, t, { powered: plan?.candidate.powered ?? true, inUse: false, alpha: 0.7,
          upgraded: moving?.upgraded, portraitSprite: moving?.portrait?.sprite, rotation: canRotate(v.build) ? v.rotation : 0 });
        ctx.restore();
        const def = BUILD[v.build];
        const rad = def.radius ?? def.insulationRadius ?? def.deterRadius ?? (def.periscope ? 6 : def.fanRadius);
        if (rad) {
          ctx.strokeStyle = 'rgba(255,233,74,0.8)';
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          if (def.insulationRadius || def.fanRadius || def.deterRadius) diamondPath(ctx, x - rad, y - rad, rad * 2 + 1, rad * 2 + 1, 2);
          else ctx.ellipse(isoX(x + 0.5, y + 0.5), isoY(x + 0.5, y + 0.5), rad * TW * 0.707, rad * TH * 0.707, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      if (drag) {
        const total = Math.max(0, ...drag.values());
        const label = !total ? 'No valid tiles' : `$${total}`;
        const px = isoX(x + 0.5, y + 0.5);
        const py = isoY(x + 0.5, y + 0.5, 24);
        ctx.font = `600 12px ${BODY_FONT}`;
        ctx.textAlign = 'center';
        const width = ctx.measureText(label).width + 12;
        ctx.fillStyle = '#1b1622';
        ctx.fillRect(px - width / 2, py - 14, width, 19);
        ctx.fillStyle = !total ? '#ff6b86' : total > s.cash ? '#ffc93e' : '#a9eedf';
        ctx.fillText(label, px, py);
      }
      return;
    }
    if (v.demolish && v.dragStart) {
      const x0 = Math.min(x, v.dragStart.x);
      const y0 = Math.min(y, v.dragStart.y);
      ctx.fillStyle = 'rgba(255,45,85,0.22)';
      ctx.strokeStyle = '#ff2d55';
      ctx.lineWidth = 2;
      ctx.beginPath();
      diamondPath(ctx, x0, y0, Math.abs(x - v.dragStart.x) + 1, Math.abs(y - v.dragStart.y) + 1, 2);
      ctx.fill();
      ctx.stroke();
      return;
    }
    ctx.strokeStyle = v.demolish ? '#ff2d55' : 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    diamondPath(ctx, x, y, 1, 1, 2);
    ctx.stroke();
  }
}

// The simulation retains an item's source tile until the move completes.
const onDeck = (o: Placed, stashed: Placed[]) => !o.haul?.lifting && !stashed.includes(o);
const atBed = (bed: Placed, c: Crew) => bed.id === c.bedId && bed.x === Math.floor(c.x) && bed.y === Math.floor(c.y);
const sleepersIn = (s: GameState, bed: Placed) => s.crew.filter((c) => c.state === 'sleeping' && c.layer === 1 && atBed(bed, c));

function npcSprite(n: Npc) {
  if (n.kind === 'inspector') return inspectorSprite(n.name);
  if (n.kind === 'guard' && !n.isGary) return 'char.npc.officer';
  if (n.kind === 'clerk') return clerkSprite(LAYOUT.rooms[n.route]);
  if (n.kind !== 'shopper') return `char.npc.${n.kind}`;
  return `char.shopper.${shopperRole(n)}`;
}

function wallColor(r: RoomDef): string {
  switch (r.kind) {
    case 'store':
    case 'food':
      return mix(r.accent, '#d8d0c4', 0.55);
    case 'anchor':
      return mix(r.accent, '#e0d8cc', 0.7);
    case 'service':
    case 'maint':
    case 'dock':
      return '#8e8a82';
    case 'security':
    case 'office':
      return '#7a8494';
    default:
      return '#cbbfae';
  }
}

function complaintColor(s: GameState, ri: number, alpha: number): string {
  const rs = s.rooms[ri];
  if (rs.vacant || rs.popup) return `rgba(140,140,150,${alpha * 0.6})`;
  const c = Math.min(1, rs.complaint / 100);
  const r = Math.round(80 + 175 * c);
  const g = Math.round(220 - 170 * c);
  return `rgba(${r},${g},${Math.round(120 - 60 * c)},${alpha})`;
}
