import { storefront } from './storefronts';
import { bedtime, mailedParcel, mallEncounters, morningMail } from './encounters';
import { homeMinute, markDeck, uncover } from './homeDetails';
import { garyBreakfast } from './gary';
import { trackSlush } from './slush';
import { BUILD, CARPETS, LOT, NOOK_SMELL, TENANT_BY_ID, UPGRADES, canRotate, type BuildId } from './defs';
import { agentNode, goTo, moveAgent, coolHeat, freeSpace, crewLeaves, crowdNow, idleBubble, noiseFromCrew, sendCrewHome,
  updateCrew } from './crew';
import { collectRent, evict, isOwner } from './ending';
import { SALVAGE_STOCK, closeStore, dailyCandidates, planDay, randomHourly, revealAuction, rollNightScore, runScript, salvaging,
  visitorsLeave } from './events';
import { banditForage, updateBandit } from './bandit';
import { costumesWearOff, ventOfferings } from './hijinx';
import { decoyPrice, inActiveInspection, inspectionHotspotUpdate, rollInspection, scheduleInspection } from './inspect';
import { C_OPEN, LAYOUT, N, W, H, idx, inBounds } from './layout';
import { FOOD_PRICE, MEAL_HOURS, TIRED_MOOD_ENERGY, remember, addMood, moodSalesMult, hourlyMood, serveMeal } from './needs';
import { checkObjectives, GUIDE_LEN } from './objectives';
import { auctionBid, earn, log, pa, pressure, pushModal, raiseSuspicion, rand, sfx, suspicionGain, suspicionDecay, suspicionLevel, transmit,
  unlock, updateCameras } from './ops';
import { detection, ensureStaff, onPatrolRoute, spawnDiner, spawnShopper, startInspector, trackStaffDoors, updateCrewDanger,
  updateMallItems, updateNpcs } from './npc';
import type { Crew, GameState, Placed } from './state';
import { AUCTION_DAY, dayOf, hourCurve, mallHours, md, minuteOfDay, phaseAt, seasonFactor, weekday, type Phase } from './time';
import { addObject, canPlace, getDerived, markDirty, roomTiles, storeHasPower, originalStoreOpen, revalidateRoutes,
  trimStorage } from './world';

export const noiseField = new Float32Array(N);

function spread(f: Float32Array, x: number, y: number, n: number) {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const k = dx === 0 && dy === 0 ? 1 : dx === 0 || dy === 0 ? 0.5 : 0.3;
      f[idx(nx, ny)] += n * k;
    }
  }
}

export function computeNoise(s: GameState) {
  noiseField.fill(0);
  const d = getDerived(s);
  for (const o of s.objects) {
    const def = BUILD[o.type];
    if (!def.noise || !o.powered) continue;
    if (def.noiseWhen === 'use' && o.usedUntil <= s.time) continue;
    spread(noiseField, o.x, o.y, def.noise);
  }
  noiseFromCrew(s, noiseField, spread);
  for (let i = 0; i < N; i++) noiseField[i] *= d.insulation[i];
}

function updateSmell(s: GameState, dt: number) {
  const d = getDerived(s);
  const neat = s.crew.some((c) => c.traits.includes('neat'));
  const smellMult = neat ? 0.5 : 1;
  const emit = (cx: number, cy: number, amt: number) => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (inBounds(x, y)) s.smell[idx(x, y)] += amt * (dx === 0 && dy === 0 ? 1 : 0.5);
      }
  };
  for (const p of d.hotPlates) {
    if (p.usedUntil <= s.time) continue;
    emit(p.x, p.y, BUILD.hot_plate.smell! * smellMult * (d.nookOf.get(p.id) === 'kitchen' ? NOOK_SMELL : 1) * dt);
  }
  for (const o of s.objects) {
    if (o.type === 'hot_tub' && o.powered) emit(o.x, o.y, 0.22 * smellMult * dt);
  }
  if (!d.fridge && s.food >= 8) {
    const foodBox = s.objects.find((o) => o.type === 'cooler' || o.type === 'crate');
    const fx = foodBox ? foodBox.x : LAYOUT.hatch.x;
    const fy = foodBox ? foodBox.y : LAYOUT.hatch.y;
    emit(fx, fy, 0.14 * smellMult * dt);
  }
  for (let i = 0; i < N; i++) {
    if (s.smell[i] <= 0.01) {
      s.smell[i] = 0;
      continue;
    }
    s.smell[i] = Math.min(150, s.smell[i] * Math.max(0, 1 - (0.015 + 0.05 * d.fanAt[i]) * dt));
  }
}

export function presence(s: GameState, roomIdx: number, phase: Phase): number {
  const r = LAYOUT.rooms[roomIdx];
  const m = minuteOfDay(s.time);
  const weekdayNow = weekday(dayOf(s.time));
  switch (r.kind) {
    case 'security':
      return phase === 'night' ? 0.6 : 1;
    case 'office':
      return weekdayNow > 0 && weekdayNow < 6 && m >= 540 && m < 1020 ? 1 : 0;
    case 'maint':
      return m >= 360 && m < 960 ? 0.6 : 0;
    case 'service':
      return phase === 'night' ? 0.1 : 0.3;
    default:
      return phase === 'open' ? 1 : phase === 'morning' ? 0.6 : phase === 'closing' ? 0.5 : 0;
  }
}

const isBlackFriday = (s: GameState) => {
  const [m, d] = md(dayOf(s.time));
  return m === 11 && d === 26;
};

const STRAIN_WARN = 2;
const STRAIN_CLOSE = 4;
const STRAIN_FADE_PER_DAY = 1 / 7;

function strainStore(s: GameState, ri: number) {
  const r = LAYOUT.rooms[ri];
  const rs = s.rooms[ri];
  if (r.kind !== 'store' || rs.vacant) return;
  const before = rs.strain;
  rs.strain += 1;
  const focus = { x: Math.floor((r.x0 + r.x1) / 2), y: Math.floor((r.y0 + r.y1) / 2), layer: 1 as const };
  if (rs.strain >= STRAIN_CLOSE) closeStore(s, r.id, true);
  else if (before < STRAIN_WARN && rs.strain >= STRAIN_WARN)
    log(s, `The manager at ${r.name} told Ms. Pruitt that one more bad week and they're breaking the lease.`, 'warn', focus);
}

function reportStore(s: GameState, ri: number, reason: string) {
  // Repeated noise on one work order shouldn't end a tenant's lease in an afternoon.
  if (s.inspections.some((i) => i.room === ri && i.state !== 'done' && (i.kind === 'complaint' || i.kind === 'sweep'))) return;
  const lockdown = suspicionLevel(s.suspicion) >= 4;
  strainStore(s, ri);
  if (lockdown) {
    if (!s.inspections.some((i) => i.kind === 'sweep' && i.state !== 'done'))
      scheduleInspection(s, ri, 'sweep', 'Mall Management called the police.');
    return;
  }
  scheduleInspection(s, ri, 'complaint', reason);
}

export function noiseCoverFactor(s: GameState, phase = phaseAt(s.time)) {
  return phase === 'open' ? 0.55 + 0.45 * Math.min(1, crowdNow(s)) : 0.3;
}

function complaints(s: GameState, dt: number) {
  const phase = phaseAt(s.time);
  const cover = noiseCoverFactor(s, phase);
  const d = getDerived(s);
  const festival = isBlackFriday(s);
  for (let ri = 0; ri < LAYOUT.rooms.length; ri++) {
    const r = LAYOUT.rooms[ri];
    const rs = s.rooms[ri];
    if (!r.ceiling) continue;
    rs.complaintRate = -1.5;
    rs.complaint = Math.max(0, rs.complaint - 0.025 * dt);
    if (rs.vacant || rs.popup) {
      rs.complaint = 0;
      continue;
    }
    if (festival || s.inspections.some((i) => i.room === ri && i.state !== 'done' && (i.kind === 'complaint' || i.kind === 'sweep')))
      continue;
    const p = presence(s, ri, phase);
    if (p <= 0) continue;
    const tenant = rs.tenant ? TENANT_BY_ID[rs.tenant] : null;
    const noiseMask = tenant ? tenant.noiseMask : r.noiseMask;
    const smellMask = tenant ? tenant.smellMask : r.smellMask;
    const sensitivity = tenant ? tenant.sensitivity : r.sensitivity;
    const mask = noiseMask * cover;
    let noise = 0;
    let smell = 0;
    let drops = 0;
    let skims = 0;
    let drips = 0;
    for (const i of roomTiles(ri)) {
      noise += noiseField[i];
      smell += s.smell[i];
      if (d.drops.has(i)) drops++;
      const obj = d.objAt.get(i);
      if (phase === 'open' && isSkimming(s, obj)) skims++;
      if (phase === 'open' && obj?.type === 'drip_bucket') drips++;
    }
    const thumps = noise * (1 - mask) * 0.07;
    const odour = smell * (1 - smellMask) * 0.004;
    const rate = p * sensitivity * (thumps + odour + drops * 0.02 + skims * SKIM_COMPLAINT + drips * 0.06);
    rs.complaint += rate * dt;
    rs.complaintRate = (rate - 0.025) * 60;
    if (rs.complaint < 15) continue;
    const causes: [string, number][] = [
      ['noises', thumps],
      ['a weird smell', odour],
      ['a leak', drips * 0.06],
      ['a rope', drops * 0.02],
      ['missing coins', skims * SKIM_COMPLAINT],
    ];
    const [what, strength] = causes.reduce((best, cause) => cause[1] > best[1] ? cause : best);
    if (strength > 0) {
      const source = s.objects.filter((o) => {
        if (BUILD[o.type].floor) return false;
        const here = LAYOUT.roomAt[idx(o.x, o.y)] === ri;
        if (what === 'a leak') return here && o.type === 'drip_bucket';
        if (what === 'a rope') return here && BUILD[o.type].drop;
        if (what === 'missing coins') return here && isSkimming(s, o);
        if (o.x < r.x0 - 1 || o.x > r.x1 + 1 || o.y < r.y0 - 1 || o.y > r.y1 + 1) return false;
        if (what === 'a weird smell') return (o.type === 'hot_plate' && o.usedUntil > s.time) || (o.type === 'hot_tub' && o.powered);
        return o.powered && BUILD[o.type].noise && (BUILD[o.type].noiseWhen !== 'use' || o.usedUntil > s.time);
      }).sort((a, b) => (BUILD[b.type].noise ?? 0) - (BUILD[a.type].noise ?? 0))[0];
      rs.complaintCause = what;
      rs.culprit = source ? BUILD[source.type].name : what;
      rs.smellComplaint = what === 'a weird smell';
      if (source) {
        rs.hotX = source.x;
        rs.hotY = source.y;
        rs.hotW = Math.max(rs.hotW, strength);
      }
    }
    if (phase === 'open' && rs.complaint >= 40 && rate > 0.005 && rand.chance(0.025 * dt)) {
      const listener = s.npcs.find((n) =>
        (n.kind === 'clerk' || n.kind === 'shopper') && LAYOUT.roomAt[idx(Math.floor(n.x), Math.floor(n.y))] === ri
        && (n.bubble?.until ?? 0) < s.time
      );
      if (listener) {
        const line = what === 'a rope' ? 'Is that a rope?' : what === 'missing coins' ? 'Short again?' : what === 'a leak'
          ? rand.pick(['Is it leaking?', 'Wet tile...', 'Get a bucket.', 'My sleeve’s wet.'])
          : what === 'a weird smell'
          ? rand.pick(['Smell ramen?', "What's cooking?", 'Burnt popcorn?', 'Who’s making toast?'])
          : rand.pick(['Hear that?', 'Thumping overhead...', 'Pipes again?', 'Is someone up there?', 'There it goes again.']);
        listener.bubble = { text: line, until: s.time + 8, tone: 'info' };
      }
    }
    if (rs.complaint >= 60 && rs.lastWarn !== dayOf(s.time)) {
      rs.lastWarn = dayOf(s.time);
      transmit(s, 'tenants', `${tenant?.name ?? r.name} called again about ${what}. Dale, you there?`);
      log(s, `Staff at ${tenant?.name ?? r.name} keep complaining about ${what} in the ceiling.`, 'warn', { x: rs.hotW ? rs.hotX : r.x0,
        y: rs.hotW ? rs.hotY : r.y0, layer: 1 });
    }
    if (rs.complaint >= 100) {
      rs.complaint = COMPLAINT_AFTER_REPORT;
      reportStore(s, ri, `${tenant?.name ?? r.name} called maintenance about ${what} in the ceiling.`);
    }
  }
}

const SKIM_COMPLAINT = 0.04;
const COMPLAINT_AFTER_REPORT = 25;
const JAM_CHANCE = 0.05;

function isSkimming(s: GameState, o: Placed | undefined): boolean {
  if (!o || !BUILD[o.type].racket || !o.powered || o.jammed) return false;
  const ri = LAYOUT.roomAt[idx(o.x, o.y)];
  return ri >= 0 && !s.rooms[ri].vacant && !s.rooms[ri].popup;
}

function skimRackets(s: GameState) {
  if (phaseAt(s.time) !== 'open') return;
  const crowd = crowdNow(s);
  for (const o of s.objects) {
    if (!isSkimming(s, o)) continue;
    const r = LAYOUT.rooms[LAYOUT.roomAt[idx(o.x, o.y)]];
    earn(s, Math.round(rand.range(4, 9) * (r.traffic ?? 0.6) * crowd * (o.upgraded ? 1.35 : 1)));
    if (rand.chance(o.upgraded ? JAM_CHANCE * 0.5 : JAM_CHANCE)) {
      o.jammed = true;
      log(s, `The Coin Siphon above ${r.name} jammed on a Canadian quarter. Clear it for 5 parts.`, 'warn', { x: o.x, y: o.y, layer: 1 });
    }
  }
}

function dripSabotage(s: GameState) {
  if (phaseAt(s.time) !== 'open') return;
  for (const o of s.objects) {
    if (o.type !== 'drip_bucket') continue;
    const ri = LAYOUT.roomAt[idx(o.x, o.y)];
    if (ri < 0 || LAYOUT.rooms[ri].kind !== 'store' || s.rooms[ri].vacant || s.rooms[ri].popup) continue;
    const rs = s.rooms[ri];
    const before = rs.strain;
    rs.strain += 0.06;
    if (rs.strain >= STRAIN_CLOSE) closeStore(s, LAYOUT.rooms[ri].id, true);
    else if (before < STRAIN_WARN && rs.strain >= STRAIN_WARN)
      log(s, `The manager at ${LAYOUT.rooms[ri].name} is furious about the ceiling leak and threatening to break the lease.`, 'warn', {
        x: o.x,
        y: o.y,
        layer: 1,
      });
  }
}

export function upgradeObject(s: GameState, o: Placed): string | null {
  const up = UPGRADES[o.type];
  if (!up) return 'Cannot be upgraded';
  if (o.upgraded) return 'Already upgraded';
  if (s.cash < up.cash) return `Needs $${up.cash}`;
  if (s.parts < up.parts) return `Needs ${up.parts} parts`;
  s.cash -= up.cash;
  s.parts -= up.parts;
  o.upgraded = true;
  log(s, `Upgraded ${BUILD[o.type].name} (${up.name}). ${up.desc}`, 'good', { x: o.x, y: o.y, layer: 1 });
  sfx('build');
  return null;
}

export function checkWishes(s: GameState) {
  for (const c of s.crew) {
    if (c.wishDone || !c.wish) continue;
    const met = s.objects.some((o) => o.type === c.wish && o.powered);
    if (!met) continue;
    c.wishDone = true;
    remember(s, 'wish', c.name + ' got a ' + BUILD[c.wish].name, 8);
    log(s, `${c.name} finally got a ${BUILD[c.wish].name}. Hasn't moved from it all morning.`, 'good', { x: Math.floor(c.x),
      y: Math.floor(c.y), layer: 1 });
    sfx('good');
  }
}

export function clearJam(s: GameState, o: Placed): string | null {
  if (s.parts < 5) return 'Needs 5 parts';
  s.parts -= 5;
  o.jammed = false;
  return null;
}

function powerAccrual(s: GameState, dt: number) {
  if ((s.flags.blackoutUntil ?? 0) > s.time) return;
  for (const o of s.objects) {
    const def = BUILD[o.type];
    if (!def.supply || def.offGrid || !o.powered || o.tapRoom < 0) continue;
    const mult = o.upgraded ? 0.7 : 1;
    s.rooms[o.tapRoom].power += (o.supplyLoad * mult * dt) / 60 / 1000;
  }
}

export const POWER_MULT = { easy: 1.4, normal: 1, hard: 0.8 };

export const powerCap = (s: GameState, ri: number) => LAYOUT.rooms[ri].powerCap * POWER_MULT[s.difficulty] * (3 - 2 * pressure(s, 6, 8));

export function powerProjected(s: GameState, ri: number, objects = s.objects): number {
  const rs = s.rooms[ri];
  if (!LAYOUT.rooms[ri]?.ceiling || !storeHasPower(s, ri)) return 0;
  let liveKw = 0;
  for (const o of objects) {
    const def = BUILD[o.type];
    if (!def.supply || def.offGrid || !o.powered || o.tapRoom !== ri) continue;
    liveKw += (o.supplyLoad * (o.upgraded ? 0.7 : 1)) / 1000;
  }
  const dayFromMon = (weekday(dayOf(s.time)) + 6) % 7;
  const elapsed = (dayFromMon * 24 + (minuteOfDay(s.time) - 480) / 60 + 168) % 168;
  const remaining = Math.max(0, 168 - elapsed);
  return rs.power + liveKw * remaining;
}

export const powerProjectRatio = (s: GameState, ri: number): number => {
  const cap = powerCap(s, ri);
  return cap > 0 ? powerProjected(s, ri) / cap : 0;
};

export function biggestTap(s: GameState, ri: number) {
  const tap = s.objects.filter((o) => o.type === 'splice' && o.tapRoom === ri).sort((a, b) => b.supplyLoad - a.supplyLoad)[0];
  return tap;
}

function overBudget(s: GameState, projection: number) {
  return LAYOUT.rooms
    .map((r, ri) => ({ ri, ratio: r.ceiling && storeHasPower(s, ri) ? (s.rooms[ri].power * projection) / powerCap(s, ri) : 0 }))
    .filter((o) => o.ratio > 1)
    .sort((a, b) => b.ratio - a.ratio);
}

function billReview(s: GameState) {
  const [worst, ...squeaked] = overBudget(s, 1);
  transmit(s, 'maintenance',
    worst ? `Send an electrician to ${LAYOUT.rooms[worst.ri].name}. The meter’s way up.` : 'Meters look fine this week. File the bills.');
  if (worst) {
    scheduleInspection(s, worst.ri, 'power', `The electric bill is ${Math.round(worst.ratio * 100)}% of normal.`, biggestTap(s, worst.ri));
    strainStore(s, worst.ri);
  }
  for (const rs of s.rooms) {
    rs.power = 0;
    rs.decoys = 0;
  }
  const others = squeaked.map((o) => LAYOUT.rooms[o.ri].name).join(', ');
  log(
    s,
    worst
      ? `Monday utility review: ${LAYOUT.rooms[worst.ri].name}'s bill got flagged.${others ? ` ${others} squeaked by.` : ''}`
      : 'Monday utility review: all electric bills look normal. Nice.',
    worst ? 'bad' : 'good',
  );
}

const DAYS_BEFORE_REVIEW = 4;

function billPreview(s: GameState) {
  const running = overBudget(s, 7 / DAYS_BEFORE_REVIEW);
  if (!running.length) return;
  const names = running.map((o) => LAYOUT.rooms[o.ri].name).join(', ');
  transmit(s, 'maintenance', `Keep an eye on the meter at ${LAYOUT.rooms[running[0].ri].name}.`);
  const at = biggestTap(s, running[0].ri);
  log(s, `The electric bills at ${names} are running high.`, 'warn', at && { ...at, layer: 1 });
}

function ebay(s: GameState, dt: number) {
  const d = getDerived(s);
  if (!d.pc || (s.flags.blackoutUntil ?? 0) > s.time) return;
  const hasStorefront = s.business.kiosk || s.business.popupRoom >= 0;
  const reserve = hasStorefront ? 10 : 0;
  if (s.goods <= reserve) return;
  const ebRi = LAYOUT.roomIndex['ebgamez'];
  const fastLine = LAYOUT.roomAt[idx(d.pc.x, d.pc.y)] === ebRi && originalStoreOpen(s, ebRi);
  s.ebayTimer += dt;
  const interval = fastLine ? 144 : 180;
  if (s.ebayTimer < interval) return;
  s.ebayTimer = 0;
  const lot = Math.min(LOT, s.goods - reserve);
  if (lot < 1) return;
  s.goods -= lot;
  const price = Math.round(rand.range(30, 52) * (lot / LOT) * moodSalesMult(s));
  earn(s, price);
  s.stats.ebaySold += lot;
  mailedParcel(s);
  if (s.stats.ebaySold >= 50) unlock(s, 'POWERSELLER');
  log(s,
    `eBay: "VINTAGE ${
      rand.pick(['WALKMAN', 'TAMAGOTCHI', 'GAME BOY COLOR', 'DISCMAN', 'FURBY', 'PALM PILOT', 'ZIP DRIVE', 'BOOMBOX'])
    } L@@K!! RARE" (lot of ${lot}) sold for $${price}.`, 'good');
  sfx('cash');
}

function refillPools(s: GameState) {
  const day = dayOf(s.time);
  const tf = seasonFactor(day) * (0.5 + 0.6 * s.mallHealth);
  const open = (id: string) => originalStoreOpen(s, LAYOUT.roomIndex[id]);
  s.pools.fountain = Math.round(30 + 90 * tf);
  s.pools.dumpster = Math.round(12 + 18 * tf);
  s.pools.vending = 10;
  s.pools.arcade = open('funzone') ? Math.round(60 + 140 * tf) : 0;
  s.pools.radiohut = open('radiohut') ? 75 : 0;
  s.pools.pallets = Math.round(60 + 40 * tf);
  s.pools.stockroom = 14 + (salvaging(s) ? SALVAGE_STOCK : 0);
  s.pools.lostfound = 5 + (tf > 1.5 ? 3 : 0);
  s.pools.samples = Math.round(24 + 12 * tf);
}

function creditNight(s: GameState) {
  s.stats.nightsClean++;
  s.stats.bestNightStreak = Math.max(s.stats.bestNightStreak, s.stats.nightsClean);
  if (s.stats.nightsClean >= 10) unlock(s, 'GHOST');
  if (s.stats.nightsClean > 0 && s.stats.nightsClean % 5 === 0) {
    addMood(s, 6);
    raiseSuspicion(s, -2, 'Five clean nights');
    log(s, `${s.stats.nightsClean} clean nights in a row. Crew mood up, Suspicion down.`, 'good');
    sfx('good');
  }
}

function newDay(s: GameState) {
  const day = dayOf(s.time);
  markDirty(); // Seasonal comfort can change without a placement.
  const d = getDerived(s);
  refillPools(s);
  if (!d.fridge && s.food > 0) {
    const spoiled = Math.ceil(s.food * 0.08);
    s.food -= spoiled;
    if (spoiled >= 2) log(s, `${spoiled} food spoiled overnight. A Mini-Fridge would fix that.`, 'info');
  }
  if (!(s.flags.blackoutUntil > s.time)) s.food = Math.min(s.food, d.foodCap);
  s.mallHealth = Math.max(0.1, s.mallHealth - 0.0035);
  for (const rs of s.rooms) rs.strain = Math.max(0, rs.strain - STRAIN_FADE_PER_DAY);

  raiseSuspicion(s, -suspicionDecay(s, !s.spottedTonight), s.spottedTonight ? 'Morning cooling' : 'Quiet night');
  updateCameras(s);
  delete s.flags.awaitingReturn;
  if (s.spottedTonight) s.stats.nightsClean = 0;
  else if (s.flags.safeReturn === day - 1) creditNight(s);
  else if (s.crew.some((c) => c.workedNight === day - 1)) s.flags.awaitingReturn = day - 1;
  s.spottedTonight = false;
  for (const c of s.crew) {
    if (c.nightOrder && c.nightOrder.day < day) delete c.nightOrder;
    if (c.dayOrder && c.dayOrder.day < day) delete c.dayOrder;
  }

  if (s.business.kiosk) {
    if (s.cash >= 20) s.cash -= 20;
    else {
      s.business.kiosk = false;
      log(s, "You couldn't make kiosk rent. The lease is gone.", 'bad');
    }
  }
  if (s.business.popupRoom >= 0) {
    const rent = storefront(s.business.popupRoom).rent;
    if (s.cash >= rent) s.cash -= rent;
    else {
      s.rooms[s.business.popupRoom].popup = false;
      s.business.popupRoom = -1;
      markDirty();
      log(s, "You couldn't make pop-up rent. The landlord changed the locks.", 'bad');
    }
  }

  misery(s);
  heistAftermath(s);
  if (!isOwner(s)) developerPressure(s);
  rollNightScore(s);
  checkWishes(s);
  if (day >= 1) morningReport(s);

  const balances = (s.morningBalances ??= []);
  balances.push(Math.floor(s.cash));
  if (balances.length > 8) balances.shift();
  s.dailyIncome.push(Math.round(s.todayIncome));
  s.todayIncome = 0;
  collectRent(s);
  dailyCandidates(s);
  s.gary.affinity = Math.max(0, s.gary.affinity - (s.gary.insider ? 0 : 1));
  morningMail(s);
  garyBreakfast(s);
  banditForage(s);
  ventOfferings(s);
  costumesWearOff(s);
  planDay(s);
  if (isOwner(s)) log(s, `Day ${day + 1}. Cash: $${Math.floor(s.cash).toLocaleString()}.`, 'info');
  else if (day >= 3)
    log(s, `Day ${day + 1}. Developer bid: $${auctionBid(s).toLocaleString()}. Cash: $${Math.floor(s.cash).toLocaleString()}.`, 'info');
}

const MISERY_WARN = 12;
const MISERY_QUIT = 18;

const worstOff = (s: GameState): Crew =>
  [...s.crew].filter((c) => c.state !== 'away').sort((a, b) => Number(b.bedId < 0) - Number(a.bedId < 0) || a.energy - b.energy)[0]
    ?? s.crew[0];

function misery(s: GameState) {
  if (!s.crew.length) return;
  if (s.crew.length === 1 && s.time < s.flags.lastStandUntil) return;
  if (s.miserable < MISERY_WARN) {
    s.flags.packing = 0;
    return;
  }
  if (s.miserable < MISERY_QUIT) {
    if (!s.flags.packing) log(s, `${worstOff(s).name} is packing a bag. Turn the mood around or they're gone by morning.`, 'bad');
    s.flags.packing = 1;
    return;
  }
  if (s.crew.length === 1 && !s.flags.lastChance) {
    s.flags.lastChance = 1;
    pushModal(s, {
      title: 'Last One in the Ceiling',
      art: 'laststand',
      body: `${
        s.crew[0].name
      } has their bag packed and one foot on the ladder. The bus station has heat. It has a vending machine.\n\nThen again, so does this place.`,
      choices: [{ label: 'Stay. Give it one more week.', action: 'laststand' }],
    });
    return;
  }
  crewLeaves(s, worstOff(s), 'The mood up here has been miserable for days. "I\'d rather sleep in the bus station."');
  s.miserable = 8;
  s.flags.packing = 0;
}

function heistAftermath(s: GameState) {
  if (s.flags.zalezHit !== 1) return;
  s.flags.zalezHit = 2;
  const ri = LAYOUT.roomIndex['zalez'];
  pa(s, 'Attention staff: Charm Diamond Centres will open late today. Police are on site.');
  raiseSuspicion(s, 15, 'Charm Diamond Centres reported a break-in');
  scheduleInspection(s, ri, 'sweep', 'Someone came through the ceiling at Charm.');
}

export const PREMIUM_PER_DAY = [0, 0, 0, 250, 500];

function developerPressure(s: GameState) {
  const lvl = suspicionLevel(s.suspicion);
  if (!s.flags.auctionKnown || !PREMIUM_PER_DAY[lvl]) {
    s.flags.premiumWarned = 0;
    return;
  }
  s.bidPremium += PREMIUM_PER_DAY[lvl];
  if (s.flags.premiumWarned) return;
  s.flags.premiumWarned = 1;
  log(s, 'Prestige Lifestyle heard there are squatters in the ceiling. They raised their bid.', 'bad');
}

const names = (crew: Crew[]) => crew.map((c) => c.name).join(' and ');

function morningReport(s: GameState) {
  const changes = Object.entries(s.tally.suspicion);
  const net = changes.reduce((sum, [, item]) => sum + item.amount, 0);
  const reductions = changes.filter(([, t]) => t.amount < 0);
  const reasons = changes
    .filter(([, t]) => t.amount >= 0.5)
    .sort((a, b) => b[1].amount - a[1].amount);
  const gained = reasons.reduce((a, [, t]) => a + t.amount, 0);
  const present = s.crew.filter((c) => c.state !== 'away');
  const hot = present.filter((c) => c.heat >= 60);
  const empty = present.filter((c) => c.energy < TIRED_MOOD_ENERGY);
  const earned = Math.round(s.todayIncome);
  const susNotes = [...reasons.slice(0, 3), ...reductions].map(([reason, t]) => `${reason} ${suspicionGain(t.amount)}`);
  const warnings: string[] = [];
  if (hot.length) warnings.push(`Officer Dana keeps noticing ${names(hot)}.`);
  if (empty.length) warnings.push(`${names(empty)} ${empty.length === 1 ? 'is' : 'are'} running on empty.`);
  const lines = [`Morning report: $${earned.toLocaleString()} came in yesterday.`];
  if (susNotes.length || net) lines.push(`Suspicion ${suspicionGain(net)} net · ${susNotes.join(' · ')}.`);
  for (const w of warnings) lines.push(w);
  log(s, lines.join(' '), gained >= 3 ? 'warn' : 'info');
  s.briefing = null;
  s.tally = { suspicion: {} };
}

function onHour(s: GameState) {
  const day = dayOf(s.time);
  const hour = Math.floor(minuteOfDay(s.time) / 60);
  hourlyMood(s);
  rollInspection(s);
  if (MEAL_HOURS.includes(hour)) serveMeal(s);
  runScript(s, day, hour);
  if (s.over) return;
  randomHourly(s, hour);
  if (hour === 14 && phaseAt(s.time) === 'open' && day % 5 === 2) {
    const pages = [
      'Would the owner of a beige Pontiac Sunfire please return to your vehicle? Your lights are on.',
      'A set of keys has been turned in to Customer Service. The keychain says “World’s Best Uncle.”',
      'The person who left a lasagna on the number 7 bus can pick it up at Customer Service.',
      'A reminder to staff. The fountain is filled with water from the city. Please stop putting fish in it.',
    ];
    const index = Math.floor(day / 5) % pages.length;
    if (index === 0) s.flags.sunfireAt = s.time;
    pa(s, pages[index]);
  }
  if (hour === 8 && weekday(day) === 1) billReview(s);
  if (hour === 8 && weekday(day) === 5) billPreview(s);
  if (s.business.popupRoom >= 0 && phaseAt(s.time) === 'open') {
    const amt = walkInIncome(s.business.popupRoom, crowdNow(s));
    if (amt > 0 && s.goods >= 1) {
      s.goods--;
      earn(s, amt);
    }
  }
  skimRackets(s);
  dripSabotage(s);
}

function onPhase(s: GameState, next: Phase) {
  if (next === 'morning' && s.score && s.score.expiresDay <= dayOf(s.time)) s.score = null;
  if (next === 'open') {
    const day = dayOf(s.time);
    // Special openings have their own announcement in the event calendar.
    if (![56, 84, 86].includes(day))
      pa(s, day === 1
        ? 'Good morning, shoppers! Welcome to Northgate Mall, where the fun never ends.'
        : 'Good morning, shoppers! Northgate Mall is now open.');
  }
  if (next === 'closing') {
    pa(s, 'Attention shoppers: Northgate Mall is now closed. Please make your way to the nearest exit. Thank you for shopping with us!');
    for (const c of s.crew)
      if (c.layer === 0 && c.state !== 'away' && c.state !== 'fleeing') sendCrewHome(s, c, 'Shift over. Heading home');
  }
  if (next === 'night') {
    const guard = s.gary.replaced ? 'Officer Kowalski' : 'Gary';
    log(s, `The lights dim. ${guard} starts his rounds.`, 'info');
  }
}

function perMinute(s: GameState) {
  computeNoise(s);
  updateSmell(s, 1);
  complaints(s, 1);
  powerAccrual(s, 1);
  ebay(s, 1);
  ensureStaff(s);
  updateCrewDanger(s);
  updateMallItems(s);
  homeMinute(s);
  trackSlush(s);
  const m = Math.floor(s.time);
  const hours = mallHours(dayOf(m));
  if (hours && minuteOfDay(m) === hours.close - 30)
    pa(s, 'Attention shoppers. Northgate Mall will close in thirty minutes. Please bring your purchases to the register.');
  if (m % 5 === 0) inspectionHotspotUpdate(s, noiseField, s.smell);
  if (phaseAt(s.time) === 'open') {
    mallEncounters(s);
    const crowd = crowdNow(s);
    spawnDiner(s, crowd);
    const target = Math.round(crowd * 34);
    const shoppers = s.npcs.filter((n) => n.kind === 'shopper' && !n.foodTrip).length;
    if (shoppers < target && rand.chance(0.6)) spawnShopper(s);
    if (shoppers < target - 8) spawnShopper(s);
  }
  for (const c of s.crew) idleBubble(s, c);
  bedtime(s);
  updateObjectives(s);
}

export function updateObjectives(s: GameState) {
  const prevObjective = s.objective;
  checkObjectives(s);
  if (s.objective >= GUIDE_LEN && prevObjective < GUIDE_LEN) revealAuction(s);
}

function substep(s: GameState, dt: number) {
  const prev = s.time;
  s.time += dt;
  if (s.ladder.length) visitorsLeave(s);
  const prevPhase = phaseAt(prev);
  const phase = phaseAt(s.time);
  if (phase !== prevPhase) onPhase(s, phase);
  const dayKey = dayOf(s.time - 360);
  if (dayKey !== s.lastDay) {
    s.lastDay = dayKey;
    newDay(s);
  }
  if (Math.floor(prev / 60) !== Math.floor(s.time / 60)) onHour(s);
  if (s.over) return;
  if (Math.floor(prev) !== Math.floor(s.time)) perMinute(s);

  updateNpcs(s, dt, noiseField);
  for (const c of s.crew) {
    const before = agentNode(c);
    const item = c.state === 'hauling' && s.objects.find((o) => o.haul?.bat === c.id);
    if (item) advanceHaul(s, c, item, dt);
    else {
      if (c.state === 'hauling') c.state = 'idle';
      updateCrew(s, c, dt);
    }
    if (c.workedNight !== undefined && c.layer === 1) {
      if (c.workedNight === dayKey) s.flags.safeReturn = dayKey;
      else if (s.flags.awaitingReturn === c.workedNight) {
        if (!s.spottedTonight) creditNight(s);
        delete s.flags.awaitingReturn;
      }
      delete c.workedNight;
    }
    coolHeat(s, c, dt);
    trackStaffDoors(s, c, before);
  }
  for (const o of s.objects) if (o.haul && !s.crew.some((c) => c.id === o.haul!.bat && c.state === 'hauling')) cancelHaul(s, o);
  updateBandit(s, dt);
  detection(s, dt);

  for (const ins of s.inspections) if (ins.state === 'scheduled' && ins.at <= s.time) startInspector(s, ins.id);
  s.inspections = s.inspections.filter((i) => i.state !== 'done');

  if (s.suspicion >= 100 && !s.over) evict(s);
  if (!s.over && s.crew.length === 0) {
    s.over = { won: false, title: 'THE CEILING IS EMPTY',
      text: 'Nobody is left in the ceiling. The plywood creaks under nobody at all. Below, the muzak plays on.' };
  }
  if (!s.over && !isOwner(s) && dayOf(s.time) > AUCTION_DAY) s.over = { won: false, title: 'TIME UP', text: 'The auction came and went.' };
}

export function tick(s: GameState, minutes: number) {
  let remaining = minutes;
  while (remaining > 0 && !s.over && s.modals.length === 0) {
    const dt = Math.min(0.5, remaining);
    substep(s, dt);
    remaining -= dt;
  }
  s.rng = rand.state;
}

const CARPET_UPGRADE = BUILD.carpet.cost - BUILD.deck.cost;
export const startingCost = (s: GameState, type: BuildId) => type === 'carpet' && s.deck.includes(1) ? CARPET_UPGRADE : BUILD[type].cost;

export const buildCost = (s: GameState, type: BuildId, x: number, y: number) =>
  type === 'carpet' && inBounds(x, y) && s.deck[idx(x, y)] === 1
    ? CARPET_UPGRADE
    : (type === 'raccoon' && inBounds(x, y) ? decoyPrice(s, LAYOUT.roomAt[idx(x, y)]) : BUILD[type].cost);

export function placeObject(s: GameState, type: BuildId, x: number, y: number, flipped = false, swatch = 0): string | null {
  const err = canPlace(s, type, x, y);
  if (err) return err;
  const { parts = 0 } = BUILD[type];
  const cost = buildCost(s, type, x, y);
  if (s.cash < cost) return 'Not enough cash';
  if (s.parts < parts) return `Needs ${parts} parts`;
  s.cash -= cost;
  s.parts -= parts;
  if (type === 'deck' || type === 'carpet') {
    markDirty();
    s.deck[idx(x, y)] = type === 'deck' ? 1 : 2 + swatch % CARPETS.length;
    markDeck(s, idx(x, y));
    if (type === 'carpet' && s.deck.filter((v) => v >= 2).length >= 100) unlock(s, 'SHOES_OFF');
    const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
    if (LAYOUT.ceilingKind.every((k, i) => k !== C_OPEN || i === hatch || !!s.deck[i])) unlock(s, 'WALL_TO_WALL');
    return null;
  }
  const nooksBefore = getDerived(s).nooks.length;
  const obj = addObject(s, type, x, y, flipped && canRotate(type));
  afterPlacement(s, obj, nooksBefore);
  if (type === 'out_of_order' && onPatrolRoute(x + 0.5, y + 0.5))
    log(s, "Security walks right past this camera. The bag won't last long.", 'warn', { x, y, layer: 0 });
  return null;
}

export function rotateObject(o: Placed) {
  if (!o.haul && canRotate(o.type)) o.flipped = !o.flipped;
}

function wouldDisconnectDeck(s: GameState, rx: number, ry: number): boolean {
  const removeI = idx(rx, ry);
  const hatch = idx(LAYOUT.hatch.x, LAYOUT.hatch.y);
  const seen = new Set([hatch]);
  const queue = [hatch];
  while (queue.length) {
    const cur = queue.pop()!;
    const cx = cur % W;
    const cy = Math.floor(cur / W);
    for (const [nx, ny] of [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ]) {
      if (!inBounds(nx, ny)) continue;
      const n = idx(nx, ny);
      if (n === removeI || seen.has(n) || !s.deck[n]) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  for (let i = 0; i < N; i++) if (i !== removeI && s.deck[i] && !seen.has(i)) return true;
  return false;
}

// Correct a new placement for free during its first ten game minutes.
export function moveCost(s: GameState, o: Placed, x?: number, y?: number) {
  if (BUILD[o.type].portable || (x === o.x && y === o.y) || s.time - (o.placedAt ?? -Infinity) < 10) return 0;
  return Math.ceil(BUILD[o.type].cost / 10);
}

export const MOVE_ENERGY = 5;
const availableMover = (c: Crew) =>
  c.layer === 1 && c.energy >= MOVE_ENERGY && c.climb <= 0
  && !['away', 'hauling', 'evacuating', 'toErrand', 'errand', 'fleeing'].includes(c.state);

function cancelHaul(s: GameState, o: Placed) {
  s.cash += o.haul!.fee;
  delete o.haul;
  log(s, 'Move interrupted. The fee was refunded.', 'warn');
}

function advanceHaul(s: GameState, bat: Crew, o: Placed, dt: number) {
  const haul = o.haul!;
  const interrupted = s.inspections.some((i) => i.state === 'walking' || i.state === 'climbing')
    || bat.path.slice(bat.pathI).some((n) => n < N || (!s.deck[n - N] && n - N !== idx(LAYOUT.hatch.x, LAYOUT.hatch.y)));
  if (!interrupted && !moveAgent(bat, haul.lifting ? 0.16 : 0.34, dt)) return;
  if (!interrupted && !haul.lifting && goTo(s, bat, [N + idx(haul.x, haul.y)]) && bat.path.every((n) => n >= N)) {
    haul.lifting = true;
    bat.thought = 'Carrying ' + BUILD[o.type].name;
    return;
  }
  bat.state = 'idle';
  bat.timer = 0;
  bat.thought = '';
  bat.path = [];
  bat.moving = false;
  if (interrupted || !haul.lifting || canPlace(s, o.type, haul.x, haul.y, o)) return cancelHaul(s, o);
  bat.energy = Math.max(0, bat.energy - MOVE_ENERGY);
  delete o.haul;
  finishMove(s, o, haul.x, haul.y);
}

export function moveBlocked(s: GameState, o: Placed, x: number, y: number): string | null {
  if (BUILD[o.type].floor) return 'Floor gear stays where it was set up';
  if (o.haul) return 'Move in progress';
  if (o.x === x && o.y === y) return null;
  if (!BUILD[o.type].portable && inActiveInspection(s, o.x, o.y)) return 'Wait until the inspection ends to move this.';
  const error = canPlace(s, o.type, x, y, o);
  if (error) return error;
  const fee = moveCost(s, o, x, y);
  if (s.cash < fee) return 'Needs $' + fee;
  if (fee && s.inspections.some((i) => i.state === 'walking' || i.state === 'climbing')) return 'Wait for the ladder to come down';
  if (fee && !s.crew.some(availableMover)) return `Needs a Bat upstairs with ${MOVE_ENERGY} energy`;
  return null;
}

// Walk the same two paths as a real mover on a copy. The item remains exposed
// until delivery and is refunded if the inspector arrives early.
export function haulPreview(s: GameState, o: Placed, x: number, y: number) {
  const carrier = s.crew.find(availableMover);
  if (!carrier || !moveCost(s, o, x, y)) return null;
  const copy = { ...carrier };
  const leg = (tx: number, ty: number, speed: number) => {
    if (!goTo(s, copy, [N + idx(tx, ty)]) || copy.path.some((n) => n < N)) return Infinity;
    let distance = 0;
    for (const n of copy.path.slice(1)) {
      const px = n % W + 0.5, py = Math.floor((n - N) / W) + 0.5;
      distance += Math.hypot(px - copy.x, py - copy.y);
      copy.x = px;
      copy.y = py;
    }
    return distance / speed;
  };
  const minutes = Math.ceil(leg(o.x, o.y, 0.34) + leg(x, y, 0.16) + 1);
  const late = s.inspections.some((i) => i.state === 'scheduled' && s.time + minutes >= i.at);
  return { name: carrier.name, minutes, late };
}

export function moveObject(s: GameState, o: Placed, x: number, y: number): string | null {
  const err = moveBlocked(s, o, x, y);
  if (err || (o.x === x && o.y === y)) return err;
  const fee = moveCost(s, o, x, y);
  if (!fee) return finishMove(s, o, x, y);
  const bat = s.crew.find(availableMover)!;
  if (!goTo(s, bat, [N + idx(o.x, o.y)]) || bat.path.some((n) => n < N)) {
    bat.path = [];
    bat.state = 'idle';
    return 'No ceiling route';
  }
  bat.useObj = -1;
  bat.timer = 0;
  bat.state = 'hauling';
  bat.thought = 'Moving ' + BUILD[o.type].name;
  s.cash -= fee;
  o.haul = { bat: bat.id, x, y, fee, lifting: false };
  return null;
}

function finishMove(s: GameState, o: Placed, x: number, y: number) {
  const nooksBefore = getDerived(s).nooks.length;
  uncover(s, o);
  o.x = x;
  o.y = y;
  releaseUsers(s, o);
  markDirty();
  if (BUILD[o.type].drop) revalidateRoutes(s);
  afterPlacement(s, o, nooksBefore);
  return null;
}

function afterPlacement(s: GameState, { id, type, x, y }: Placed, nooksBefore: number) {
  const { nooks } = getDerived(s);
  const formed = nooks.find((n) => n.members.some((m) => m.id === id));
  if (formed && nooks.length > nooksBefore) {
    log(s, `${formed.def.name} is set up. ${formed.def.bonus}.`, 'good', { x, y, layer: 1 });
    sfx('good');
  }
  if (type === 'pc' && LAYOUT.roomAt[idx(x, y)] === LAYOUT.roomIndex['ebgamez'] && originalStoreOpen(s, LAYOUT.roomIndex.ebgamez)
    && !s.flags.t1Noted)
  {
    s.flags.t1Noted = 1;
    log(s, "Picked up EB Games' T1 line through the floor. Listings fly up.", 'good', { x, y, layer: 1 });
  }
  checkWishes(s);
}

function releaseUsers(s: GameState, o: Placed) {
  for (const c of s.crew) {
    if (c.useObj !== o.id && !(c.bedId === o.id && (c.state === 'sleeping' || c.state === 'toBed'))) continue;
    c.useObj = -1;
    c.state = 'idle';
    c.timer = 0;
    c.path = [];
    c.moving = false;
  }
}

export const removalCash = (type: BuildId) => type === 'deck' ? 3 : Math.floor(BUILD[type].cost * 0.6);

export function deckRemovalBlocked(s: GameState, x: number, y: number): string | null {
  if (!s.deck[idx(x, y)]) return 'Nothing to remove';
  if (s.crew.some((c) => c.layer === 1 && Math.floor(c.x) === x && Math.floor(c.y) === y)) return 'Someone is standing there';
  if (s.objects.some((o) => o.haul?.x === x && o.haul.y === y)) return 'Reserved for a move';
  if (wouldDisconnectDeck(s, x, y)) return 'Would cut off part of home';
  return null;
}

export function demolishAt(s: GameState, x: number, y: number, layer: 0 | 1 = 1): string | null {
  if (!inBounds(x, y)) return 'Out of bounds';
  const i = idx(x, y);
  const d = getDerived(s);
  const obj = (layer === 0 ? d.floorAt : d.objAt).get(i);
  if (obj) {
    if (layer === 1 && inActiveInspection(s, x, y)) return 'Wait for the ladder to come down';
    if (obj.haul) return 'Move in progress';
    uncover(s, obj);
    s.objects = s.objects.filter((o) => o !== obj);
    s.cash += removalCash(obj.type);
    releaseUsers(s, obj);
    for (const c of s.crew) if (c.bedId === obj.id) c.bedId = -1;
    markDirty();
    trimStorage(s);
    s.parts += Math.min(freeSpace(s, 'parts'), Math.floor((BUILD[obj.type].parts ?? 0) / 2));
    if (BUILD[obj.type].drop) revalidateRoutes(s);
    return null;
  }
  if (layer === 0) return 'Nothing to remove';
  const err = deckRemovalBlocked(s, x, y);
  if (err) return err;
  s.cash += removalCash(s.deck[i] >= 2 ? 'carpet' : 'deck');
  s.deck[i] = 0;
  markDirty();
  revalidateRoutes(s);
  return null;
}

export function deckCount(s: GameState) {
  let n = 0;
  for (let i = 0; i < W * H; i++) if (s.deck[i]) n++;
  return n;
}

export const KIOSK_COST = 500;
function walkInIncome(ri: number, crowd: number) {
  return Math.round(12 * storefront(ri).traffic * crowd);
}

export function popupWalkIns(s: GameState, ri: number): number {
  const day = dayOf(s.time);
  const hours = mallHours(day);
  if (!hours) return 0;
  let total = 0;
  const traffic = seasonFactor(day) * (0.5 + 0.6 * s.mallHealth);
  for (let h = Math.ceil(hours.open / 60); h < hours.close / 60; h++) total += walkInIncome(ri, traffic * hourCurve(h * 60));
  return total;
}
export function leaseKiosk(s: GameState): string | null {
  if (s.business.kiosk) return 'Already leased';
  if (s.cash < KIOSK_COST) return 'Not enough cash';
  s.cash -= KIOSK_COST;
  s.business.kiosk = true;
  log(s, 'You signed a kiosk lease under the name "Phone Charmz LLC". Ms. Pruitt shook your hand. She has no idea.', 'good');
  sfx('cash');
  return null;
}

export function popupName(s: GameState): string {
  const [m] = md(dayOf(s.time));
  return m === 10 ? 'Haunt Hut' : "Santa's Surplus";
}

export function openPopup(s: GameState, roomIdx: number): string | null {
  const rs = s.rooms[roomIdx];
  if (s.business.popupRoom >= 0) return 'Already leased';
  if (!rs?.vacant || rs.popup || LAYOUT.rooms[roomIdx].kind !== 'store') return 'That store is not available';
  const { cost } = storefront(roomIdx);
  if (s.cash < cost) return 'Not enough cash';
  s.cash -= cost;
  rs.popup = true;
  s.business.popupRoom = roomIdx;
  markDirty();
  log(s, `${popupName(s)} is now open in the old ${LAYOUT.rooms[roomIdx].name}.`, 'good');
  sfx('cash');
  return null;
}

export function buyFood(s: GameState, n: number): string | null {
  const room = freeSpace(s, 'food');
  const amt = Math.min(n, room, Math.floor(s.cash / FOOD_PRICE));
  if (amt <= 0) return room <= 0 ? 'No room after incoming food' : 'Not enough cash';
  s.cash -= amt * FOOD_PRICE;
  s.food += amt;
  return null;
}
