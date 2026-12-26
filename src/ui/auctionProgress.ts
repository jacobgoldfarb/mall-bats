import { auctionBid } from '../game/ops';
import type { GameState } from '../game/state';
import { AUCTION_DAY, dayOf } from '../game/time';
import { money } from './format';

const TREND_DAYS = 7;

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
