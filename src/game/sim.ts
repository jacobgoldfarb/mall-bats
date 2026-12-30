import { updateHomeTalk } from './dialogue';
import { advanceClock } from './engine/clock';
import { popupName, roomLabel, storefront } from './storefronts';
import { bedtime, mailedParcel, mallEncounters, morningMail } from './encounters';
import { homeMinute } from './homeDetails';
import { garyBreakfast } from './gary';
import { checkCeiling } from './retail';
import { trackSlush } from './slush';
import { BUILD, JAM_REDUCTION, LOT, NOOK_SMELL, SKIM_BONUS, TENANT_BY_ID, WIRE_SAVINGS } from './defs';
import { agentNode, coolHeat, freeSpace, crewLeaves, crowdNow, idleBubble, noiseFromCrew, sendCrewHome, updateCrew } from './crew';
import { collectRent, evict, isOwner } from './ending';
import { SALVAGE_STOCK, closeStore, dailyCandidates, planDay, randomHourly, revealAuction, rollNightScore, runScript, salvaging,
  visitorsLeave } from './events';
import { banditForage, updateBandit } from './bandit';
import { fountainDrained } from './rules/nightClosures';
import { costumesWearOff, ventOfferings, pretzelDelivery, patrolNote } from './hijinx';
import { inspectionHotspotUpdate, rollInspection, scheduleInspection } from './inspect';
import { LAYOUT, N, idx, inBounds } from './layout';
import { FOOD_PRICE, MEAL_HOURS, TIRED_MOOD_ENERGY, addMood, moodSalesMult, hourlyMood, serveMeal } from './needs';
import { checkObjectives, openingComplete } from './objectives';
import { auctionBid, earn, log, notify, pa, pressure, pushModal, raiseSuspicion, rand, sfx, suspicionGain, suspicionDecay, suspicionLevel,
  transmit, unlock, updateCameras } from './ops';
import { detection, ensureStaff, spawnDiner, spawnShopper, startInspector, trackStaffDoors, updateCrewDanger, updateMallItems,
  updateNpcs } from './npc';
import type { Crew, GameState, Placed } from './state';
import { AUCTION_DAY, campaignDay, dayOf, hourCurve, mallHours, md, minuteOfDay, phaseAt, seasonFactor, weekday, type Phase } from './time';
import { foodStorage, inNook, setPopup, getDerived, markDirty, roomTiles, storeHasPower, originalStoreOpen } from './world';
import { runtime } from './engine/runtime';
import { advanceHaul, cancelHaul, checkWishes } from './rules/construction';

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
  const { noiseField } = runtime(s);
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
    emit(p.x, p.y, BUILD.hot_plate.smell! * smellMult * (inNook(d, p.id, 'kitchen') ? NOOK_SMELL : 1) * dt);
  }
  for (const o of s.objects) {
    if (o.type === 'hot_tub' && o.powered) emit(o.x, o.y, BUILD.hot_tub.smell! * smellMult * dt);
  }
  const foodBox = foodStorage(s);
  if (foodBox) emit(foodBox.x, foodBox.y, 0.14 * smellMult * dt);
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
    log(s, `The manager at ${roomLabel(s, ri)} told Ms. Pruitt that one more bad week and they're breaking the lease.`, 'warn', focus);
}

function reportStore(s: GameState, ri: number, reason: string) {
  // Repeated noise on one work order shouldn't end a tenant's lease in an afternoon.
  if (s.inspections.some((i) => i.room === ri && i.state !== 'done' && (i.kind === 'complaint' || i.kind === 'sweep'))) return;
  const lockdown = suspicionLevel(s.suspicion) >= 4;
  strainStore(s, ri);
  if (lockdown) {
    if (!s.inspections.some((i) => i.kind === 'sweep' && i.state !== 'done'))
      scheduleInspection(s, ri, 'sweep', 'management called them.');
    return;
  }
  scheduleInspection(s, ri, 'complaint', reason);
}

export function noiseCoverFactor(s: GameState, phase = phaseAt(s.time)) {
  return phase === 'open' ? 0.55 + 0.45 * Math.min(1, crowdNow(s)) : 0.3;
}

const tenantCalls = {
  noises: 'That thumping’s back.',
  'a weird smell': 'Something smells off up here.',
  'a leak': 'Ceiling’s dripping again.',
  'a rope': 'There’s a rope hanging from the ceiling.',
  'missing coins': 'We’re short on change again.',
};

export function complaintFactors(s: GameState, ri: number, cover = noiseCoverFactor(s)) {
  const tenant = s.rooms[ri].tenant;
  const { noiseMask, smellMask, sensitivity } = (tenant && TENANT_BY_ID[tenant]) || LAYOUT.rooms[ri];
  return { noiseMask: noiseMask * cover, smellMask, sensitivity };
}

function complaints(s: GameState, dt: number) {
  const { noiseField } = runtime(s);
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
    if (rs.complaint < 80 || rs.vacant || rs.popup) delete rs.managerWarned;
    if (rs.vacant || rs.popup) {
      rs.complaint = 0;
      continue;
    }
    if (festival || s.inspections.some((i) => i.room === ri && i.state !== 'done' && (i.kind === 'complaint' || i.kind === 'sweep')))
      continue;
    const p = presence(s, ri, phase);
    if (p <= 0) continue;
    const { noiseMask, smellMask, sensitivity } = complaintFactors(s, ri, cover);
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
    const thumps = noise * (1 - noiseMask) * 0.07;
    const odour = smell * (1 - smellMask) * 0.004;
    const rate = p * sensitivity * (thumps + odour + drops * 0.02 + skims * SKIM_COMPLAINT + drips * 0.06);
    rs.complaint += rate * dt;
    rs.complaintRate = (rate - 0.025) * 60;
    if (rs.complaint < 15) continue;
    const causes: [keyof typeof tenantCalls, number][] = [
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
    if (phase === 'open' && rs.complaint >= 50 && strength > 0 && (rs.ceilingCheckedAt ?? -Infinity) + 180 <= s.time) {
      if (checkCeiling(s, ri)) rs.ceilingCheckedAt = s.time;
    }
    if (phase === 'open' && rs.complaint >= 30 && rate > 0.005 && rand(s).chance(0.025 * dt)) {
      const listener = s.npcs.find((n) =>
        ((n.kind === 'clerk' && n.state !== 'checkingCeiling') || n.kind === 'shopper')
        && LAYOUT.roomAt[idx(Math.floor(n.x), Math.floor(n.y))] === ri
        && (n.bubble?.until ?? 0) < s.time
      );
      if (listener) {
        const line = what === 'a rope' ? 'Is that a rope?' : what === 'missing coins' ? 'Short again?' : what === 'a leak'
          ? rand(s).pick(['Is it leaking?', 'Wet tile...', 'Get a bucket.', 'My sleeve’s wet.'])
          : what === 'a weird smell'
          ? rand(s).pick(['Smell ramen?', "What's cooking?", 'Burnt popcorn?', 'Who’s making toast?'])
          : rand(s).pick(['Hear that?', 'Thumping overhead...', 'Pipes again?', 'Is someone up there?', 'There it goes again.']);
        listener.bubble = { text: line, until: s.time + 8, tone: 'info', overheard: ri };
      }
    }
    if (rs.complaint >= 70 && rs.lastWarn !== dayOf(s.time) && strength > 0) {
      rs.lastWarn = dayOf(s.time);
      const name = roomLabel(s, ri);
      transmit(s, 'tenants', `${name} to Maintenance. ${tenantCalls[what]}`);
      log(s, `${name} called Maintenance about ${what}.`, 'warn', { x: rs.hotW ? rs.hotX : r.x0, y: rs.hotW ? rs.hotY : r.y0, layer: 1 });
    }
    if (rs.complaint >= 90 && !rs.managerWarned) {
      rs.managerWarned = true;
      const warning = `${roomLabel(s, ri)} asked for the mall manager.`;
      log(s, warning, 'warn', { x: rs.hotW ? rs.hotX : r.x0, y: rs.hotW ? rs.hotY : r.y0, layer: 1 });
      notify(s, warning);
    }
    if (rs.complaint >= 100) {
      rs.complaint = COMPLAINT_AFTER_REPORT;
      reportStore(s, ri, what === 'noises' ? 'they heard us.' : `they called about ${what}.`);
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
    earn(s, Math.round(rand(s).range(4, 9) * (r.traffic ?? 0.6) * crowd * (o.upgraded ? 1 + SKIM_BONUS : 1)));
    if (rand(s).chance(JAM_CHANCE * (o.upgraded ? 1 - JAM_REDUCTION : 1))) {
      o.jammed = true;
      log(s, `The Coin Siphon above ${r.name} jammed on a Canadian quarter.`, 'warn', { x: o.x, y: o.y, layer: 1 });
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

const meteredWatts = (o: Placed) => o.supplyLoad * (o.upgraded ? 1 - WIRE_SAVINGS : 1);

function powerAccrual(s: GameState, dt: number) {
  if ((s.flags.blackoutUntil ?? 0) > s.time) return;
  for (const o of s.objects) {
    const def = BUILD[o.type];
    if (!def.supply || def.offGrid || !o.powered || o.tapRoom < 0) continue;
    s.rooms[o.tapRoom].power += (meteredWatts(o) * dt) / 60 / 1000;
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
    liveKw += meteredWatts(o) / 1000;
  }
  const dayFromMon = (weekday(dayOf(s.time)) + 6) % 7;
  const elapsed = (dayFromMon * 24 + (minuteOfDay(s.time) - 480) / 60 + 168) % 168;
  const remaining = Math.max(0, 168 - elapsed);
  return rs.power + liveKw * remaining;
}

export const powerProjectRatio = (s: GameState, ri: number, objects = s.objects): number => {
  const cap = powerCap(s, ri);
  return cap > 0 ? powerProjected(s, ri, objects) / cap : 0;
};

export function biggestTap(s: GameState, ri: number) {
  const tap = s.objects.filter((o) => o.type === 'splice' && o.tapRoom === ri).sort((a, b) => b.supplyLoad - a.supplyLoad)[0];
  return tap;
}

function overBudget(s: GameState, projection: number) {
  return LAYOUT.rooms
    .map((r, ri) => ({ ri, ratio: r.ceiling && storeHasPower(s, ri) ? (s.rooms[ri].power * projection) / powerCap(s, ri) : 0 }))
    .filter((o) => o.ratio > 1)
    .map((o) => ({ ...o, name: roomLabel(s, o.ri) }))
    .sort((a, b) => b.ratio - a.ratio);
}

function billReview(s: GameState) {
  const [worst, ...squeaked] = overBudget(s, 1);
  transmit(s, 'maintenance',
    worst ? `Send an electrician to ${worst.name}. The meter’s way up.` : 'Meters look fine this week. File the bills.');
  if (worst) {
    scheduleInspection(s, worst.ri, 'power', `we ran their bill up to ${Math.round(worst.ratio * 100)}% of budget.`,
      biggestTap(s, worst.ri));
    strainStore(s, worst.ri);
  }
  for (const rs of s.rooms) {
    rs.power = 0;
    rs.decoys = 0;
  }
  const others = squeaked.map((o) => o.name).join(', ');
  log(
    s,
    worst
      ? `Monday utility review flagged the bill at ${worst.name}.${others ? ` ${others} squeaked by.` : ''}`
      : 'Monday utility review: all electric bills look normal. Nice.',
    worst ? 'bad' : 'good',
  );
}

const DAYS_BEFORE_REVIEW = 4;

function billPreview(s: GameState) {
  const running = overBudget(s, 7 / DAYS_BEFORE_REVIEW);
  if (!running.length) return;
  const names = running.map((o) => o.name).join(', ');
  transmit(s, 'maintenance', `Keep an eye on the meter at ${running[0].name}.`);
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
  const interval = (fastLine ? 144 : 180) - (d.pc.upgraded ? 30 : 0);
  if (s.ebayTimer < interval) return;
  s.ebayTimer = 0;
  const lot = Math.min(LOT, s.goods - reserve);
  if (lot < 1) return;
  s.goods -= lot;
  const price = Math.round(rand(s).range(30, 52) * (lot / LOT) * moodSalesMult(s));
  earn(s, price);
  s.stats.ebaySold += lot;
  mailedParcel(s);
  if (s.stats.ebaySold >= 50) unlock(s, 'POWERSELLER');
  const item = rand(s).pick(['Walkman', 'Tamagotchi', 'Game Boy Color', 'Discman', 'Furby', 'Palm Pilot', 'Zip Drive', 'Boombox']);
  const listing = s.stats.ebaySold === lot ? `“VINTAGE ${item.toUpperCase()} L@@K!! RARE”` : item;
  log(s, `eBay · ${listing} ×${lot} sold for $${price}.`, 'good');
  sfx(s, 'cash');
}

function refillPools(s: GameState) {
  const day = dayOf(s.time);
  const tf = seasonFactor(day) * (0.5 + 0.6 * s.mallHealth);
  const open = (id: string) => originalStoreOpen(s, LAYOUT.roomIndex[id]);
  s.pools.fountain = fountainDrained(s) ? 0 : Math.round(30 + 90 * tf);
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
    log(s, `${s.stats.nightsClean} clean nights in a row.`, 'good');
    sfx(s, 'good');
  }
}

function newDay(s: GameState) {
  const day = dayOf(s.time);
  markDirty(s); // Seasonal comfort can change without a placement.
  const d = getDerived(s);
  refillPools(s);
  if (!d.fridge && s.food > 0) {
    const spoiled = Math.ceil(s.food * 0.08);
    s.food -= spoiled;
    if (spoiled >= 2) log(s, `${spoiled} food spoiled overnight.`, 'info');
  }
  if (!((s.flags.blackoutUntil ?? 0) > s.time)) s.food = Math.min(s.food, d.foodCap);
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
      setPopup(s, s.business.popupRoom, false);
      log(s, "You couldn't make pop-up rent. The landlord changed the locks.", 'bad');
    }
  }

  misery(s);
  heistAftermath(s);
  if (!isOwner(s)) developerPressure(s);
  rollNightScore(s);
  checkWishes(s);
  const elapsedDays = campaignDay(s);
  if (elapsedDays >= 1) morningReport(s);

  if (!isOwner(s)) {
    const history = s.auctionHistory;
    while (history.length && history.at(-1)!.day >= day) history.pop();
    history.push({ day, cash: Math.floor(s.cash), bid: auctionBid(s) });
  }
  s.dailyIncome.push(Math.round(s.todayIncome));
  s.todayIncome = 0;
  collectRent(s);
  dailyCandidates(s);
  s.gary.affinity = Math.max(0, s.gary.affinity - (s.gary.insider ? 0 : 1));
  morningMail(s);
  garyBreakfast(s);
  banditForage(s);
  ventOfferings(s);
  patrolNote(s);
  costumesWearOff(s);
  planDay(s);
  if (isOwner(s)) log(s, `Day ${elapsedDays + 1}. Cash: $${Math.floor(s.cash).toLocaleString()}.`, 'info');
  else if (elapsedDays >= 3)
    log(s, `Day ${elapsedDays + 1}. Developer bid: $${auctionBid(s).toLocaleString()}. Cash: $${Math.floor(s.cash).toLocaleString()}.`,
      'info');
}

const MISERY_WARN = 12;
const MISERY_QUIT = 18;

const worstOff = (s: GameState): Crew => s.crew.filter((c) => c.state !== 'away').sort((a, b) => a.energy - b.energy)[0] ?? s.crew[0];

function misery(s: GameState) {
  if (!s.crew.length) return;
  if (s.crew.length === 1 && s.time < (s.flags.lastStandUntil ?? 0)) return;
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
  scheduleInspection(s, ri, 'sweep', 'they know we came through the ceiling.');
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
  if (hour === 14 && phaseAt(s.time) === 'open' && day % 5 === 2 && s.flags.lastSetbackAt !== s.time) {
    const pages = [
      'Would the owner of a beige Pontiac Sunfire please return to your vehicle? Your lights are on.',
      'A set of keys has been turned in to Customer Service. The keychain says “World’s Best Uncle.”',
      'The person who left a lasagna on the number 7 bus can pick it up at Customer Service.',
      'A reminder to staff. The fountain is filled with water from the city. Please stop putting fish in it.',
    ];
    const index = Math.floor(day / 5) % pages.length;
    if (index === 0) s.flags.sunfireAt = s.time;
    if (index !== 3 || !fountainDrained(s)) pa(s, pages[index]);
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

const NOVEMBER_OPENINGS: Record<number, string> = {
  5: 'Now hiring holiday cashiers! Applications at Customer Service. Please bring a pen.',
  16: 'Attention merchants. Extra cash registers for the Christmas rush are ready at the loading dock.',
  24: 'Black Friday doors open at 5 AM. The line for Zellers starts outside, please.',
  29: 'Our holiday hours start Wednesday. Northgate will stay open until 10 PM Monday through Saturday.',
};

const DECEMBER_OPENINGS: Record<number, string> = {
  2: 'Would the person wrapping gifts in the Food Court please return the scissors to Customer Service.',
  8: 'The choir left a red scarf in the Food Court. It’s at Customer Service.',
  15: 'A reminder to staff. The name on the lunch bag is the person the lunch belongs to.',
  21: 'Lost and Found has seven left mittens and one right. All children’s sizes.',
  27: 'Merchants, please bring your garlands to Receiving. Leave the bulbs in this year.',
  31: 'Good morning, shoppers. The auction begins at noon in Center Court.',
};

function announceOpening(s: GameState) {
  if (campaignDay(s) === 1) return pa(s, 'Good morning, shoppers! Welcome to Northgate Mall, where the fun never ends.');
  const [month, date] = md(dayOf(s.time));
  if (month === 11 && NOVEMBER_OPENINGS[date]) return pa(s, NOVEMBER_OPENINGS[date]);
  if (month === 12 && DECEMBER_OPENINGS[date] && !s.flags.owner) return pa(s, DECEMBER_OPENINGS[date], 'routine');
  pa(s, 'Good morning, shoppers! Northgate Mall is now open.', 'routine');
}

function onPhase(s: GameState, next: Phase) {
  if (next === 'morning' && s.score && s.score.expiresDay <= dayOf(s.time)) s.score = null;
  if (next === 'open') {
    const day = dayOf(s.time);
    // Special openings have their own announcement in the event calendar.
    if (![56, 84, 86].includes(day)) announceOpening(s);
  }
  if (next === 'closing') {
    pretzelDelivery(s);
    pa(s, 'Attention shoppers: Northgate Mall is now closed. Please make your way to the nearest exit. Thank you for shopping with us!',
      'routine');
    for (const c of s.crew)
      if (c.layer === 0 && c.state !== 'away' && c.state !== 'fleeing') sendCrewHome(s, c, 'Shift over. Heading home');
  }
  if (next === 'night') {
    const guard = s.gary.replaced ? 'Officer Kowalski' : 'Gary';
    log(s, `The lights dim. ${guard} starts his rounds.`, 'info');
  }
}

function perMinute(s: GameState) {
  const { noiseField } = runtime(s);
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
    pa(s, 'Attention shoppers. Northgate Mall will close in thirty minutes. Please bring your purchases to the register.', 'routine');
  if (m % 5 === 0) inspectionHotspotUpdate(s, noiseField, s.smell);
  if (phaseAt(s.time) === 'open') {
    mallEncounters(s);
    const crowd = crowdNow(s);
    spawnDiner(s, crowd);
    const target = Math.round(crowd * 34);
    const shoppers = s.npcs.filter((n) => n.kind === 'shopper' && !n.foodTrip).length;
    if (shoppers < target && rand(s).chance(0.6)) spawnShopper(s);
    if (shoppers < target - 8) spawnShopper(s);
  }
  for (const c of s.crew) idleBubble(s, c);
  updateHomeTalk(s);
  bedtime(s);
  updateObjectives(s);
}

export function updateObjectives(s: GameState) {
  checkObjectives(s);
  if (!s.flags.auctionKnown && openingComplete(s)) revealAuction(s);
}

function substep(s: GameState, dt: number) {
  const { noiseField } = runtime(s);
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

const stopped = (s: GameState) => !!s.over || s.modals.length > 0;

export function tick(s: GameState, minutes: number) {
  advanceClock(s, minutes, stopped, substep);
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
  sfx(s, 'cash');
  return null;
}

export function openPopup(s: GameState, roomIdx: number): string | null {
  const rs = s.rooms[roomIdx];
  if (s.business.popupRoom >= 0) return 'Already leased';
  if (!rs?.vacant || rs.popup || LAYOUT.rooms[roomIdx].kind !== 'store') return 'That store is not available';
  const { cost } = storefront(roomIdx);
  if (s.cash < cost) return 'Not enough cash';
  s.cash -= cost;
  setPopup(s, roomIdx, true);
  log(s, `${popupName(s)} is now open in the old ${LAYOUT.rooms[roomIdx].name}.`, 'good');
  sfx(s, 'cash');
  return null;
}

export function buyFood(s: GameState, n: number): string | null {
  const room = freeSpace(s, 'food');
  const amt = Math.min(n, room, Math.floor(s.cash / FOOD_PRICE));
  if (amt <= 0) return room <= 0 ? 'Food storage full' : 'Not enough cash';
  s.cash -= amt * FOOD_PRICE;
  s.food += amt;
  return null;
}

export { upgradeObject, checkWishes, clearJam, buildCost, placeObject, rotateObject, moveCost, MOVE_ENERGY, moveBlocked, haulPreview,
  moveObject, removalCash, deckRemovalBlocked, demolishAt, deckCount } from './rules/construction';
