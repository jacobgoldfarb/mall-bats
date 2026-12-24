import { app, speedLocked, refresh, selectBuild, selectObject } from '../app';
import { BUILD, type BuildId } from '../game/defs';
import { auctionBid, levelOf } from '../game/ops';
import type { GameState } from '../game/state';
import { AUCTION_DAY, dayOf } from '../game/time';
import { money, shortfall } from './format';
import { Scene } from './art';
import { BuildIcon, LockedLevel } from './widgets';

function pickWish(type: BuildId) {
  app.auctionOpen = false;
  app.buildOpen = true;
  app.buildCategory = BUILD[type].category;
  selectObject(null);
  selectBuild(type);
}

export function AuctionPlan({ s }: { s: GameState }) {
  const cushion = Math.floor(s.cash) - auctionBid(s) - 1;
  const days = (AUCTION_DAY * 1440 + 720 - s.time) / 1440;
  const balances = s.morningBalances ?? [];
  const net = balances.length < 2 ? null : Math.round((balances.at(-1)! - balances[0]) / (balances.length - 1));
  const wishes = s.crew.filter((c) => c.wish);
  const pending = wishes.filter((c) => !c.wishDone);
  const december = AUCTION_DAY - dayOf(s.time) <= 30;
  const showWishes = cushion >= 0 || december;
  const safe = !speedLocked(s) && !s.inspections.some((i) => i.kind === 'sweep') && app.closeCall === null
    && !s.crew.some((c) => c.state === 'fleeing');
  return (
    <div class="panel auction-plan">
      <div class="panel-head">
        <span>Dec 31 · Noon</span>
        <button class="btn small" onClick={() => (app.auctionOpen = false, refresh())}>Close</button>
      </div>
      <Scene name="auction" class="auction-art" />
      <div class="plan-body">
        <b>Winning bid today · {money(auctionBid(s) + 1)}</b>
        <div>
          {cushion >= 0
            ? `${money(cushion)} left after buying the mall`
            : days < 1
            ? `Save ${money(-cushion)} before noon`
            : `Save ${money(Math.ceil(-cushion / days))} a day at this bid`}
        </div>
        {net !== null && <small>Last {balances.length - 1}d after costs · {net < 0 ? '−' : '+'}{money(Math.abs(net))}/day</small>}
        {showWishes && wishes.length > 0 && (
          <>
            <strong>Crew wishes · {wishes.length - pending.length}/{wishes.length}</strong>
            {!pending.length && <span>Everybody got their wish.</span>}
            {pending.map((c) => {
              const id = c.wish!;
              const b = BUILD[id];
              const locked = levelOf(s) < b.level;
              const owned = s.objects.find((o) => o.type === id);
              const after = cushion - b.cost;
              const missing = shortfall(s, b.cost, b.parts);
              return (
                <button key={c.id} class="wish-pick" disabled={locked} onClick={() => {
                  if (!owned) return pickWish(id);
                  app.auctionOpen = false;
                  selectBuild(null);
                  app.view.layer = 1;
                  app.renderer?.centerOn(owned.x + 0.5, owned.y + 0.5);
                  selectObject(owned.id);
                  refresh();
                }}>
                  <BuildIcon type={id} size={32} />
                  <span>
                    <b>{c.name} · {b.name}</b>
                    {locked
                      ? (
                        <small>
                          <LockedLevel level={b.level} />
                        </small>
                      )
                      : owned
                      ? <small>Needs power</small>
                      : (
                        <>
                          <small>
                            {money(b.cost)}
                            {b.parts ? ` + ${b.parts} parts` : ''} · {money(Math.abs(after))}{' '}
                            {after < 0 ? 'short of winning bid' : 'left after bid'}
                          </small>
                          {missing && <small class="shortage">{missing} for this item</small>}
                        </>
                      )}
                  </span>
                </button>
              );
            })}
          </>
        )}
        {december && cushion >= 0 && (
          <>
            <button class="btn small" disabled={!safe} title="Stops for danger, new messages or a lost lead." onClick={() => {
              selectBuild(null);
              app.auctionOpen = false;
              app.paused = false;
              app.advancing = true;
              refresh();
            }}>
              Run to next event · 32×
            </button>
            {!safe && <small>Handle the trouble first.</small>}
          </>
        )}
      </div>
    </div>
  );
}
