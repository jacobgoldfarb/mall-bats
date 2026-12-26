import { auctionBid } from '../game/ops';
import type { GameState } from '../game/state';
import { AUCTION_DAY, dayOf } from '../game/time';
import { money } from './format';

const TREND_DAYS = 7;

export function auctionScale(points: GameState['auctionHistory']) {
  const values = points.flatMap(({ cash, bid }) => bid === undefined ? [cash] : [cash, bid]);
  const min = Math.min(...values);
  const top = Math.ceil(Math.log10(Math.max(10, ...values)));
  // Zero has its own baseline below $1, outside the logarithmic range.
  const bottom = min <= 0 ? -1 : Math.min(top - 1, Math.floor(Math.log10(min)));
  const position = (value: number) => value <= 0 ? 0 : (Math.log10(value) - bottom) / (top - bottom);
  const ticks = bottom < 0 ? [0] : [];
  for (let power = Math.max(0, bottom); power < top; power++) {
    const unit = 10 ** power;
    ticks.push(unit);
    if (top - bottom <= 2) ticks.push(2 * unit, 5 * unit);
  }
  ticks.push(10 ** top);
  return { ticks, position };
}

function signedCash(value: number) {
  return `${value < 0 ? '−' : value > 0 ? '+' : ''}${money(Math.abs(value))}`;
}

function recentCash(history: GameState['auctionHistory']) {
  const last = history.at(-1);
  const first = history[Math.max(0, history.length - 1 - TREND_DAYS)];
  if (!last || first.day === last.day) return null;
  const days = last.day - first.day;
  const net = last.cash - first.cash;
  return { days, net, change: signedCash(net) };
}

export function auctionProgress(s: GameState) {
  const day = dayOf(s.time);
  const bid = auctionBid(s);
  const cash = Math.floor(s.cash);
  const daysLeft = AUCTION_DAY - day;
  const december = daysLeft <= 30;
  const cushion = cash - bid - 1;
  const recent = recentCash(s.auctionHistory);
  return { day, bid, cash, daysLeft, december, cushion, recent };
}
