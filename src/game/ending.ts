import { storefront, tenantTerms } from './storefronts';
import { TENANT_BY_ID } from './defs';
import { LAYOUT } from './layout';
import { auctionBid, earn, log, pa, sfx, unlock } from './ops';
import type { GameState, Scene } from './state';
import { markDirty } from './world';

/** Base daily rent at the far end of the mall. */
export const TENANT_RENT = 25;

export const isOwner = (s: GameState) => !!s.flags.owner;

const money = (n: number) => `$${Math.floor(n).toLocaleString()}`;

const guardName = (s: GameState) => (s.gary.replaced ? 'Officer Kowalski' : 'Gary');

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

function crewNames(s: GameState): string {
  const n = s.crew.map((c) => c.name);
  if (n.length <= 1) return n[0] ?? 'Nobody';
  if (n.length <= 4) return `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`;
  const rest = n.length - 3;
  return `${n.slice(0, 3).join(', ')} and ${WORDS[rest] ?? rest} others`;
}

export const tenants = (s: GameState) =>
  LAYOUT.rooms.filter((r, i) => r.kind === 'store' && !s.rooms[i].vacant && !s.rooms[i].popup).length;

export function tenantRent(s: GameState, ri: number): number {
  const id = s.rooms[ri].tenant;
  const tenant = id && TENANT_BY_ID[id];
  return tenant ? tenantTerms(ri, tenant).rent : Math.round(TENANT_RENT * storefront(ri).tenantRate);
}

export function dailyTenantRent(s: GameState): number {
  let total = 0;
  LAYOUT.rooms.forEach((r, i) => {
    if (r.kind !== 'store' || s.rooms[i].vacant || s.rooms[i].popup) return;
    total += tenantRent(s, i);
  });
  return total;
}

export function leaseTenant(s: GameState, roomIdx: number, tenantId: string): string | null {
  if (!isOwner(s)) return 'You do not own the mall yet';
  const def = TENANT_BY_ID[tenantId];
  if (!def) return 'Unknown tenant';
  const rs = s.rooms[roomIdx];
  const r = LAYOUT.rooms[roomIdx];
  if (!r || r.kind !== 'store' || !rs.vacant || rs.popup) return 'That storefront is not available';
  const { cost, rent } = tenantTerms(roomIdx, def);
  if (s.cash < cost) return `Needs $${cost}`;
  s.cash -= cost;
  rs.vacant = false;
  rs.tenant = def.id;
  rs.complaint = 0;
  rs.strain = 0;
  s.mallHealth = Math.min(1, s.mallHealth + 0.04);
  markDirty();
  pa(s, `Welcome ${def.name} to Northgate Mall, now open in the old ${r.name}!`);
  log(s, `You secretly leased the old ${r.name} to ${def.name} for $${rent}/day in rent.`, 'good', { x: Math.floor((r.x0 + r.x1) / 2),
    y: Math.floor((r.y0 + r.y1) / 2), layer: 0 });
  sfx('cash');
  return null;
}

const AUCTION_OPEN: Scene = {
  art: 'auction',
  label: 'FRIDAY, DECEMBER 31, 2004 · 12:00 PM',
  text: 'The auction is at Center Court. Prestige Lifestyle Developers brought a lawyer, a model of the condos, and a cake for after.',
};

export function resolveAuction(s: GameState) {
  const bid = auctionBid(s);
  const cash = Math.floor(s.cash);
  if (cash > bid) {
    unlock(s, 'KING');
    const price = bid + 1;
    const wet = s.stats.fountainCash >= 50 ? ` ${money(s.stats.fountainCash)} of it is still wet.` : '';
    const one = s.crew.length === 1;
    const wishes = s.crew.filter((c) => c.wish);
    const allHappy = wishes.length > 0 && wishes.every((c) => c.wishDone);
    const santa = wishes.find((c) => c.wish === 'hot_tub' && c.wishDone);
    const memory = santa
      ? `${santa.name} watches the fireworks from the hot tub. The bubbles drown out the PA.`
      : allHappy
      ? 'Upstairs, every last wish on the back of the food court receipt is crossed out.'
      : null;
    const door = s.gary.insider && !s.gary.replaced
      ? 'Gary holds the door. He knew the whole time.'
      : `${guardName(s)} holds the door. He doesn't ask.`;
    s.over = {
      won: true,
      endless: true,
      margin: (cash - bid) / bid,
      title: 'KING OF NORTHGATE',
      text: `You bought Northgate Mall for ${money(price)} and kept ${
        money(cash - price)
      } in change.\n\nKeep playing and every open store pays you rent. Nobody told Mall Management who the new owners are, so ${
        guardName(s)
      } still works nights.`,
      scenes: [
        AUCTION_OPEN,
        { art: 'auction', text: `"I have ${money(bid)} from Prestige Lifestyle. Going once. Going twice."` },
        { art: 'shoebox', text: 'A ceiling tile slides aside. A shoebox comes down on an extension cord.' },
        { art: 'count', text: `The auctioneer counts it twice. ${money(cash)}.${wet}` },
        { art: 'sold', text: `"Sold, for ${money(price)}, to..." The auctioneer looks up. "...the ceiling?"` },
        ...(s.flags.ceilingVoice || s.flags.ventOfferingsUntil !== undefined
          ? [{ art: 'sold' as const, text: 'A kid in the crowd looks up. “I told you.”' }]
          : []),
        { art: 'sold', text: 'Prestige Lifestyle Developers leaves the cake.' },
        { art: 'doors', label: '12:15 PM',
          text: `${crewNames(s)} ${one ? 'climbs' : 'climb'} down the ladder and ${
            one ? 'walks' : 'walk'
          } out the front doors in broad daylight.` },
        { art: 'doors', text: door },
        { art: 'midnight', label: 'SATURDAY, JANUARY 1, 2005 · 12:00 AM',
          text: 'At midnight the Bats own a whole mall: the fountain, the food court, and every ceiling tile.' },
        ...(memory ? [{ art: 'midnight' as const, text: memory }] : []),
        { art: 'midnight', text: one ? 'You still sleep in the ceiling.' : 'Everyone still sleeps in the ceiling.' },
      ],
    };
    s.cash -= price;
  } else {
    const short = bid - cash + 1;
    const shortLine = cash === bid ? 'You matched their bid, $1 short of beating them.' : `You were ${money(short)} short.`;
    s.over = {
      won: false,
      title: 'SOLD TO THE DEVELOPER',
      text: shortLine,
      scenes: [
        AUCTION_OPEN,
        { art: 'auction', text: `"I have ${money(bid)} from Prestige Lifestyle. Going once. Going twice."` },
        { art: 'cake', text: `"Sold, for ${money(bid)}, to Prestige Lifestyle Developers." Nobody looks up.` },
        { art: 'cake', text: 'They cut the cake.' },
        { art: 'lastnight', label: "NEW YEAR'S EVE",
          text: `Up in the ceiling, the shoebox holds ${money(cash)}. It needed ${money(short)} more.` },
        { art: 'lastnight',
          text:
            'The bulldozers come in March. Tonight the Bats sit on the plywood and listen to the muzak one more time. It sounds slower than it used to.' },
      ],
    };
  }
}

export function evict(s: GameState) {
  unlock(s, 'EVICTED');
  const owner = isOwner(s);
  s.over = {
    won: false,
    title: owner ? 'CONDEMNED' : 'EVICTED',
    text: owner
      ? 'Northgate Mall still belongs to a numbered company. Nobody is allowed to live in it.'
      : 'Your crew is trespassed from the property for life.',
    scenes: [
      { art: 'evicted', label: '7:00 AM',
        text: `Eight police officers and Dale from Maintenance pull down every ceiling tile in Northgate Mall.` },
      { art: 'evicted', text: 'They find the plywood. The extension cords. The futon. A LiveJournal printout titled "my kingdom."' },
      owner
        ? { art: 'evicted',
          text: 'The deed says the Bats own the building. The fire marshal says nobody lives in its ceiling. The fire marshal wins.' }
        : { art: 'evicted',
          text: "The Bats are trespassed from the property for life. Somewhere above Spencer's, a lava lamp is still glowing." },
    ],
  };
}

/** After winning: the run continues with the Bats as the mall's secret owners. */
export function keepPlaying(s: GameState) {
  s.flags.owner = 1;
  s.over = null;
  pa(s, 'Attention shoppers: Northgate Mall is under new ownership. The new owners are very private people.');
  log(s, 'Someone scraped “CONGRATULATIONS” off the cake. There were paper plates in the box.', 'info', { ...LAYOUT.hatch, layer: 1 });
  log(s, 'Northgate is yours. Open stores pay daily rent, and you can lease out vacant storefronts in the Work tab.', 'good');
  sfx('good');
}

/** Morning rent from every store still open. Runs when a new mall-day starts. */
export function collectRent(s: GameState) {
  if (!isOwner(s)) return;
  const n = tenants(s);
  const total = dailyTenantRent(s);
  if (!n || !total) return;
  earn(s, total);
  log(s, `${n} store${n === 1 ? '' : 's'} paid ${money(total)} in rent.`, 'good');
}
