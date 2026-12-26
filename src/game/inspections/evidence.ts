import { BUILD } from '../defs';
import { LAYOUT, W, idx, inBounds } from '../layout';
import { sfx } from '../ops';
import type { GameState, Inspection, Placed } from '../state';
import { getDerived } from '../world';
import { INSPECTORS } from './types';
import { activeDale, distance, searchTiles, inBeam } from './search';

export interface InspectionForecast {
  verdict: 'sign' | 'raccoon' | 'search';
  exposed: Placed[];
  confiscated: Placed[];
  stashed: Placed[];
  decoy: Placed | null;
  sign: Placed | null;
  deckTiles: number[];
  crewHome: boolean;
  value: number;
  splits: boolean;
  visible: Set<number>;
  trails: number[][];
  haulers: number[];
}

const homeCrew = (s: GameState) => s.crew.filter((c) => c.layer === 1 && c.state !== 'away');

function splitsHome(s: GameState, torn: Set<number>): boolean {
  const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  const seen = new Set([hatch]);
  const queue = [hatch];
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % W;
    const y = Math.floor(i / W);
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ]) {
      if (!inBounds(nx, ny)) continue;
      const n = idx(nx, ny);
      if (seen.has(n) || !s.deck[n] || torn.has(n)) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return s.deck.some((v, i) => v && !torn.has(i) && !seen.has(i));
}

export const HAUL_ENERGY = 8;
export const COVER_ENERGY = 5;
export function takeCover(s: GameState, ins: Inspection) {
  if (ins.cover || activeDale(s) !== ins) return;
  ins.cover = true;
  ins.exposure = {};
  for (const c of homeCrew(s)) {
    c.energy = Math.max(0, c.energy - COVER_ENERGY);
    c.hiding = true;
    c.moving = false;
  }
}

export function inDaleSearch(s: GameState, ins: Inspection, report: InspectionForecast, tile: number) {
  return report.verdict === 'search' && !ins.cover && !ins.lightsOut && tile !== idx(LAYOUT.hatch.x, LAYOUT.hatch.y)
    && report.visible.has(tile) && getDerived(s).objAt.get(tile)?.type !== 'crate';
}

// The forecast covers the entire arc. Only sustained exposure in the moving beam counts.
export function sweepCrew(s: GameState, ins: Inspection, remaining: number, dt: number) {
  const report = forecastInspection(s, ins);
  if (report.verdict !== 'search') {
    ins.exposure = {};
    return;
  }
  const findings = ins.findings ??= [];
  for (const o of report.exposed) {
    if (inBeam(ins, o, remaining) && !findings.includes(o.type)) findings.push(o.type);
  }
  const exposure = ins.exposure ??= {};
  const seen = ins.seen ??= [];
  const present = homeCrew(s);
  for (const id of Object.keys(exposure)) if (!present.some((c) => c.id === Number(id))) delete exposure[Number(id)];
  for (const c of present) {
    if (seen.includes(c.id)) continue;
    const x = Math.floor(c.x), y = Math.floor(c.y);
    const tile = idx(x, y);
    const lit = inDaleSearch(s, ins, report, tile)
      && inBeam(ins, { x, y }, remaining);
    exposure[c.id] = lit ? (exposure[c.id] ?? 0) + dt : 0;
    if (exposure[c.id] >= 8) {
      seen.push(c.id);
      exposure[c.id] = 0;
      c.bubble = { text: '!', until: s.time + 12, tone: 'alert' };
      if (seen.length === 1) sfx(s, 'huh');
    }
  }
}

export function forecastInspection(s: GameState, ins: Inspection): InspectionForecast {
  const rule = INSPECTORS[ins.kind];
  const d = getDerived(s);
  const helpers = homeCrew(s);
  const crewHome = helpers.length > 0;
  const { visible, trails, priority } = searchTiles(s, ins);
  const base = { visible, trails, exposed: [], haulers: [], confiscated: [], stashed: [], decoy: null, sign: null, deckTiles: [], crewHome,
    value: 0, splits: false };
  const sign = !rule.respectsSign
    ? undefined
    : d.signs.find((o) => Math.max(Math.abs(o.x - ins.x), Math.abs(o.y - ins.y)) <= BUILD[o.type].deterRadius!);
  const witnessed = !!(ins.findings?.length || ins.seen?.length);
  if (sign && !witnessed) return { ...base, verdict: 'sign', sign };

  const inside = s.objects.filter((o) => !BUILD[o.type].floor && visible.has(idx(o.x, o.y)));
  const rank = (o: Placed) => o === priority ? -1 : distance(ins, o);
  const found = inside.filter((o) => rule.evidence(o, s)).sort((a, b) => rank(a) - rank(b));
  const available = ins.pack ? helpers.filter((c) => c.energy >= HAUL_ENERGY).sort((a, b) => b.energy - a.energy) : [];
  const carried = found.filter((o) => !BUILD[o.type].portable && !BUILD[o.type].drop && o.type !== 'splice')
    .sort((a, b) => BUILD[b.type].cost - BUILD[a.type].cost).slice(0, available.length);
  const stashed = found.filter((o) => (crewHome && BUILD[o.type].portable) || carried.includes(o));
  const exposed = found.filter((o) => !stashed.includes(o));
  const haulers = available.slice(0, carried.length).map((c) => c.id);
  const decoy = rule.decoy && inside.filter((o) => BUILD[o.type].decoy).sort((a, b) => distance(ins, a) - distance(ins, b))[0];
  const distracted = rule.decoy === 'beyondLadder' && exposed.every((o) => distance(ins, o) > 0);
  if (!witnessed && decoy && (distracted || !exposed.length || distance(ins, decoy) <= distance(ins, exposed[0]))) {
    return { ...base, verdict: 'raccoon', decoy, haulers, stashed };
  }

  // Inspectors report evidence. Only an electrician or the police can remove it.
  const confiscated = rule.outcome === 'seize' ? exposed : rule.outcome === 'disconnect' ? exposed.slice(0, 1) : [];
  const deckTiles: number[] = [];
  if (rule.outcome === 'seize') {
    const kept = new Set(stashed.map((o) => idx(o.x, o.y)));
    const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
    for (const i of visible) if (s.deck[i] && i !== hatch && !kept.has(i)) deckTiles.push(i);
  }
  const value = confiscated.reduce((a, o) => a + BUILD[o.type].cost, 0)
    + deckTiles.reduce((sum, i) => sum + (s.deck[i] >= 2 ? BUILD.carpet.cost : BUILD.deck.cost), 0);
  return { visible, trails, haulers, verdict: 'search', exposed, confiscated, stashed, deckTiles, value, crewHome, decoy: null, sign: null,
    splits: deckTiles.length > 0 && splitsHome(s, new Set(deckTiles)) };
}
