import { execute } from '../../game/commands';
import type { GuideTarget } from '../opening';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useState } from 'preact/hooks';
import { app, buildLayer, refresh, selectBuild, toast, toggleDemolish } from '../../app';
import { audio } from '../../audio/audio';
import { freeSpace } from '../../game/crew';
import { BUILD, BUILDS, UPGRADES, buildName, inBuildCatalogue, KIOSK_LEVEL, fitsSet, NOOKS, NOOK_RADIUS, POPUP_LEVEL, TENANTS,
  type BuildCategory, type BuildId, type NookDef, type NookId } from '../../game/defs';
import { isOwner } from '../../game/ending';
import { LAYOUT } from '../../game/layout';
import { FOOD_PRICE, mealNeed } from '../../game/needs';
import { canAfford, levelOf } from '../../game/ops';
import { buildCost, KIOSK_COST, popupWalkIns } from '../../game/sim';
import { popupName, storefront, tenantTerms } from '../../game/storefronts';
import type { GameState, Placed } from '../../game/state';
import { getDerived } from '../../game/world';
import { Icon } from '../icons';
import { furniturePlan, inspectFurniture } from '../furniture';
import { money } from '../format';
import { BuildIcon, LockedLevel, PurchaseButton } from '../widgets';

const CATS: { id: BuildCategory | 'sets'; label: string; short: string }[] = [
  { id: 'structure', label: 'Structure and power', short: 'Base' },
  { id: 'living', label: 'Home', short: 'Home' },
  { id: 'food', label: 'Food', short: 'Food' },
  { id: 'stealth', label: 'Stealth', short: 'Hide' },
  { id: 'work', label: 'Work and business', short: 'Work' },
  { id: 'sets', label: 'Furniture sets', short: 'Sets' },
];

export function BuildPanel({ s, target }: { s: GameState; target: GuideTarget }) {
  const [inspected, setInspected] = useState<{ piece: BuildId; nook: NookDef } | null>(null);
  const { piece, nook } = inspected ?? {};
  useLayoutEffect(() => {
    if (!piece) return;
    const selector = app.buildCategory === 'sets' ? '[data-nook="' + (nook && nook.id) + '"]' : '[data-piece="' + piece + '"]';
    document.querySelector(selector)?.scrollIntoView({ block: 'nearest' });
  }, [piece, nook, app.buildCategory]);
  const level = levelOf(s);
  useLayoutEffect(() => {
    if (app.view.build) document.querySelector('.buildpanel .item.on')?.scrollIntoView({ block: 'nearest' });
  }, [app.view.build, app.buildOpen, app.buildCategory]);
  if (!app.buildOpen) {
    return (
      <div class="buildpanel panel collapsed">
        <button class="btn" data-guide={target === 'build'} onClick={() => ((app.buildOpen = true), refresh())} title="Open build menu (B)">
          <Icon name="structure" size={16} /> Build<kbd>B</kbd>
        </button>
      </div>
    );
  }
  const items = BUILDS.filter((b) => b.category === app.buildCategory && inBuildCatalogue(s, b));
  return (
    <div class="buildpanel panel">
      <div class="panel-head">
        <span>
          Build <kbd>B</kbd>
        </span>
        <div class="tools">
          {app.mobile && (
            <span>
              {s.parts}
              <Icon name="parts" size={20} />
            </span>
          )}
          <button
            class={`btn small ${app.view.demolish ? 'danger' : 'ghost'}`}
            aria-pressed={app.view.demolish}
            onClick={toggleDemolish}
            title="Sell (Delete or Backspace)"
          >
            Sell<kbd>Del</kbd>
          </button>
          <button class="btn small ghost icon-btn" onClick={() => ((app.buildOpen = false), refresh())} title="Collapse (B)">
            –
          </button>
        </div>
      </div>
      <div class="cats">
        {CATS.map((c) => (
          <button data-guide={target === c.id} aria-pressed={app.buildCategory === c.id}
            class={`cat ${app.buildCategory === c.id ? 'on' : ''}`}
            onClick={() => (setInspected(null), (app.buildCategory = c.id), audio.play('click'), refresh())} title={c.label}
          >
            <Icon name={c.id} />
            <small>{c.short}</small>
          </button>
        ))}
      </div>
      {app.buildCategory === 'sets'
        ? (
          <SetsPanel s={s} inspect={(id, nook) => {
            setInspected({ piece: id, nook });
            app.buildCategory = BUILD[id].category;
            refresh();
          }} />
        )
        : (
          <div key={app.buildCategory} class={`items ${app.buildCategory === 'work' || app.buildCategory === 'food' ? 'business' : ''}`}>
            {app.buildCategory === 'food' && <FoodCourtRun s={s} />}
            {items.map((b) => {
              const locked = level < b.level;
              const upgrade = UPGRADES[b.id]?.target;
              const on = app.view.build === b.id;
              const moving = on && app.view.moving !== null;
              const owned = b.unique && s.objects.some((o) => o.type === b.id);
              const tile = on && app.view.layer === buildLayer(b.id) ? app.view.hover : null;
              const cost = tile ? buildCost(s, b.id, tile.x, tile.y) : b.cost;
              const missing = !locked && !moving && !owned && !canAfford(s, cost, b.parts);
              return (
                <button
                  key={b.id}
                  data-piece={b.id}
                  data-guide={target === b.id}
                  class={`item ${on || piece === b.id ? 'on' : ''} ${locked ? 'locked' : ''} ${missing ? 'underfunded' : ''}`}
                  disabled={locked || (owned && !on)}
                  aria-pressed={on}
                  onClick={() => {
                    audio.play('click');
                    if (on) selectBuild(null);
                    else selectBuild(b.id);
                  }}
                >
                  {!locked && <BuildIcon type={b.id} />}
                  <div class="item-body">
                    <div class="item-name">
                      {buildName(b, level)}
                      {moving || owned ? <span class="ok-line">{moving ? 'Moving' : '✓ Built'}</span> : (
                        <b>
                          <span class={!locked && s.cash < cost ? 'short' : ''}>${cost}</span>
                          {b.parts
                            ? (
                              <span class={`part-cost ${!locked && s.parts < b.parts ? 'short' : ''}`}>
                                + {b.parts}
                                <Icon name="parts" size={14} />
                              </span>
                            )
                            : null}
                        </b>
                      )}
                    </div>
                    <div class="item-desc">
                      {locked ? <LockedLevel level={b.level} /> : (
                        <>
                          {b.comfort && <b>Comfort {b.comfort}{(b.power || b.desc) && ' · '}</b>}
                          {b.power && `${b.power}W`}
                          {b.power && b.desc && ' · '}
                          {b.desc}
                          {b.deterUses && ` ${b.deterUses} uses.`}
                          {upgrade && <div class="upgrade-path">→ {upgrade.name} · Lv {upgrade.level}</div>}
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
            {app.buildCategory === 'work' && <BusinessCards s={s} />}
          </div>
        )}
      {nook && piece && app.buildCategory !== 'sets' && (
        <div class="set-return">
          <span>{BUILD[piece].flavor}</span>
          <button class="btn" onClick={() => {
            app.buildCategory = 'sets';
            refresh();
          }}>
            {nook.name}
          </button>
        </div>
      )}
      {app.view.build && <div class="flavor">"{BUILD[app.view.build].flavor}"</div>}
    </div>
  );
}

const buildArt = import.meta.glob<string>('../../assets/build/*.png', { eager: true, query: '?url', import: 'default' });

function BuildArt({ id }: { id: NookId | 'food' | 'kiosk' | 'popup' | 'storefronts' }) {
  return <img class="biz-art" src={buildArt[`../../assets/build/${id}.png`]} alt="" draggable={false} />;
}

function FoodCourtRun({ s }: { s: GameState }) {
  const { foodCap, fridge } = getDerived(s);
  const space = freeSpace(s, 'food');
  const limit = Math.min(space, Math.floor(s.cash / FOOD_PRICE));
  const quantities = [...new Set([5, 10, 25].map((n) => Math.min(n, limit)))].filter((n) => n > 0);
  return (
    <div class="biz">
      <BuildArt id="food" />
      <h4>Food Court Run</h4>
      <p>
        ${FOOD_PRICE}/portion · {mealNeed(s)} per meal
      </p>
      <div class="row">
        {!space
          ? <span class="muted">No room in the stash</span>
          : !quantities.length && <button class="btn small underfunded" disabled>+1 (${FOOD_PRICE})</button>}
        {quantities.map((n) => (
          <button
            class="btn small"
            onClick={() => {
              const err = execute(s, { type: 'buyFood', quantity: n });
              if (err) toast(err, 'bad');
              else audio.play('cash');
              refresh();
            }}
          >
            +{n} (${n * FOOD_PRICE})
          </button>
        ))}
      </div>
      <div class="muted small">
        {Math.floor(s.food)}/{foodCap} stashed{fridge ? '' : ' · Unrefrigerated'}
      </div>
    </div>
  );
}

function SetPiece({ s, id, built, inspect }: { s: GameState; id: BuildId; built?: Placed; inspect: (id: BuildId) => void }) {
  const level = levelOf(s);
  const b = BUILD[built?.type ?? id];
  const { item, existing } = furniturePlan(s, id);
  const placed = built ?? existing;
  const locked = !built && level < b.level;
  let action: ComponentChildren;
  if (built) action = built.powered ? 'Built' : 'Needs power';
  else if (locked) action = 'Level ' + b.level;
  else if (existing) action = 'Upgrade ' + item.name;
  else if (item !== b) action = item.name + ' first';
  else action = (
      <>
        {money(b.cost)}
        {b.parts && (
          <>
            {' '}
            +{b.parts}
            <Icon name="parts" size={15} />
          </>
        )}
      </>
    );

  const open = () => placed ? inspectFurniture(placed) : inspect(item.id);
  if (!app.mobile) {
    return (
      <button class={built?.powered ? 'good' : ''} disabled={locked} onClick={open} title={typeof action === 'string' ? action : undefined}>
        {buildName(b, level)}
      </button>
    );
  }
  return (
    <button disabled={locked} onClick={open}>
      <BuildIcon type={b.id} placed={built} size={28} />
      {buildName(b, level)}
      <span>{action}</span>
    </button>
  );
}

function SetsPanel({ s, inspect }: { s: GameState; inspect: (id: BuildId, nook: NookDef) => void }) {
  const d = getDerived(s);
  const level = levelOf(s);
  const Pieces = app.mobile ? 'div' : 'p';
  return (
    <div class="items business">
      <p class="muted small">Within {NOOK_RADIUS} tiles</p>
      {NOOKS.map((n) => {
        if (n.id === 'spa' && level < BUILD.hot_tub.level) {
          return (
            <div key={n.id} class="biz nook locked">
              <h4>?????????</h4>
              <p>????? + ????? + ?????</p>
              <div class="nook-bonus">????????????</div>
            </div>
          );
        }
        const formed = d.nooks.filter((x) => x.def.id === n.id);
        const count = formed.length;
        return (
          <div key={n.id} data-nook={n.id} class={`biz nook ${count ? 'formed' : ''}`}>
            <BuildArt id={n.id} />
            <h4 aria-label={count ? `${n.name}, ${count} formed` : undefined}>
              {n.name}
              {count > 1 && <span class="ok-line">×{count}</span>}
            </h4>
            <Pieces class={app.mobile ? 'nook-choices' : 'nook-pieces'}>
              {n.items.map((id, i) => {
                const matches = s.objects.filter((o) => fitsSet(id, o.type));
                const built = formed[0]?.members[i] ?? matches.find((o) => o.powered) ?? matches[0];
                return <SetPiece key={id} s={s} id={id} built={built} inspect={(base) => inspect(base, n)} />;
              })}
            </Pieces>
            <div class="nook-bonus">{n.bonus}</div>
          </div>
        );
      })}
    </div>
  );
}

function LeaseButton({ s, cost, room, children }: { s: GameState; cost: number; room?: number; children: ComponentChildren }) {
  const missing = !canAfford(s, cost);
  return (
    <button class={`btn ${missing ? 'underfunded' : ''}`} disabled={missing} data-lesson={room === undefined ? 'kiosk' : 'popup'}
      onClick={() => {
        const err = execute(s, room === undefined ? { type: 'leaseKiosk' } : { type: 'openPopup', room });
        if (err) toast(err, 'bad');
        refresh();
      }}
    >
      {children}
    </button>
  );
}

function PopupLease({ s, i }: { s: GameState; i: number }) {
  const { cost, rent, salesBonus } = storefront(i);
  const walkIns = popupWalkIns(s, i);
  if (s.business.popupRoom === i)
    return (
      <>
        <p class="ok-line">{popupName(s)} in the old {LAYOUT.rooms[i].name}</p>
        <p>Rent ${rent}/day{salesBonus > 0 && ` · Sales +${salesBonus}%`}</p>
        <p class={walkIns < rent ? 'bad' : 'good'}>Walk-ins · ~${walkIns}/day with stock</p>
      </>
    );
  return (
    <LeaseButton s={s} cost={cost} room={i}>
      <span>
        {LAYOUT.rooms[i].name}
        <b>Open {money(cost)}</b>
      </span>
      <small>${rent}/day · ~${walkIns} walk-ins{salesBonus > 0 && ` · +${salesBonus}% sales`}</small>
    </LeaseButton>
  );
}

function BusinessCards({ s }: { s: GameState }) {
  const level = levelOf(s);
  const vacant = s.rooms.map((r, i) => ({ r, i })).filter(({ r, i }) => r.vacant && !r.popup && LAYOUT.rooms[i].kind === 'store');
  vacant.sort((a, b) => storefront(a.i).steps - storefront(b.i).steps);
  return (
    <>
      <div class={s.business.kiosk ? 'biz formed' : 'biz unowned'}>
        {level >= KIOSK_LEVEL && <BuildArt id="kiosk" />}
        <h4>Phone Charmz Kiosk</h4>
        <p>Sell Goods on the concourse. $20/day rent.</p>
        {s.business.kiosk ? <div class="ok-line">✓ Leased</div> : level < KIOSK_LEVEL
          ? (
            <span>
              <LockedLevel level={KIOSK_LEVEL} /> · ${KIOSK_COST}
            </span>
          )
          : (
            <LeaseButton s={s} cost={KIOSK_COST}>
              Lease for ${KIOSK_COST}
            </LeaseButton>
          )}
      </div>
      <div class={s.business.popupRoom >= 0 ? 'biz formed' : 'biz unowned'}>
        {level >= POPUP_LEVEL && <BuildArt id="popup" />}
        <h4>Seasonal Pop-Up</h4>
        {s.business.popupRoom >= 0
          ? <PopupLease s={s} i={s.business.popupRoom} />
          : level < POPUP_LEVEL
          ? <LockedLevel level={POPUP_LEVEL} />
          : vacant.length === 0
          ? <div class="muted">No vacant stores.</div>
          : (
            <div class="popup-leases">
              {vacant.map(({ i }) => <PopupLease key={i} s={s} i={i} />)}
            </div>
          )}
      </div>
      {isOwner(s) && vacant.length > 0 && (
        <div class="biz">
          <BuildArt id="storefronts" />
          <h4>Lease Storefronts</h4>
          {vacant.map(({ i }) => (
            <div class="tenant-room" key={i}>
              <div class="muted small">Old {LAYOUT.rooms[i].name}:</div>
              <div class="row">
                {TENANTS.map((t) => {
                  const { cost, rent } = tenantTerms(i, t);
                  return (
                    <PurchaseButton key={t.id} stock={s} cost={cost} small title={t.desc}
                      onClick={() => {
                        const err = execute(s, { type: 'leaseTenant', room: i, tenant: t.id });
                        if (err) toast(err, 'bad');
                        refresh();
                      }}
                    >
                      {t.name} (${cost} · ${rent}/d)
                    </PurchaseButton>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
