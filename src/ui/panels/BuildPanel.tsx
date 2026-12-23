import { useLayoutEffect } from 'preact/hooks';
import { app, refresh, selectBuild, toast, toggleDemolish } from '../../app';
import { audio } from '../../audio/audio';
import { freeSpace } from '../../game/crew';
import { BUILD, BUILDS, KIOSK_LEVEL, NOOKS, NOOK_RADIUS, POPUP_LEVEL, TENANTS, levelInfo, type BuildCategory, type NookId } from '../../game/defs';
import { isOwner, leaseTenant } from '../../game/ending';
import { LAYOUT } from '../../game/layout';
import { FOOD_PRICE, mealNeed } from '../../game/needs';
import { levelOf } from '../../game/ops';
import { KIOSK_COST, POPUP_COST, POPUP_RENT, buyFood, leaseKiosk, openPopup, popupName, popupWalkIns } from '../../game/sim';
import type { GameState } from '../../game/state';
import { getDerived } from '../../game/world';
import { Icon } from '../icons';
import { shortfall } from '../format';
import { BuildIcon, LockedLevel, PurchaseButton } from '../widgets';

const CATS: { id: BuildCategory | 'sets'; label: string; short: string }[] = [
  { id: 'structure', label: 'Structure and power', short: 'Base' },
  { id: 'living', label: 'Home', short: 'Home' },
  { id: 'food', label: 'Food', short: 'Food' },
  { id: 'stealth', label: 'Stealth', short: 'Hide' },
  { id: 'work', label: 'Work and business', short: 'Work' },
  { id: 'sets', label: 'Furniture sets', short: 'Sets' },
];

export function BuildPanel({ s }: { s: GameState }) {
  const level = levelOf(s);
  useLayoutEffect(() => {
    if (app.view.build) document.querySelector('.buildpanel .item.on')?.scrollIntoView({ block: 'nearest' });
  }, [app.view.build, app.buildOpen, app.buildCategory]);
  if (!app.buildOpen) {
    return (
      <div class="buildpanel panel collapsed">
        <button class="btn" onClick={() => ((app.buildOpen = true), refresh())} title="Open build menu (B)">
          <Icon name="structure" size={16} /> Build<kbd>B</kbd>
        </button>
      </div>
    );
  }
  const items = BUILDS.filter((b) => b.category === app.buildCategory && !b.gift).sort((a, b) => a.level - b.level);
  return (
    <div class="buildpanel panel">
      <div class="panel-head">
        <span>
          Build <kbd>B</kbd>
        </span>
        <div class="tools">
          <button
            class={`btn small ${app.view.demolish ? 'danger' : 'ghost'}`}
            aria-pressed={app.view.demolish}
            onClick={toggleDemolish}
            title="Remove gear or carpet for 60%, plywood for $3 (Delete or Backspace)"
          >
            Remove<kbd>Del</kbd>
          </button>
          <button class="btn small ghost icon-btn" onClick={() => ((app.buildOpen = false), refresh())} title="Collapse (B)">
            –
          </button>
        </div>
      </div>
      <div class="cats">
        {CATS.map((c) => (
          <button aria-pressed={app.buildCategory === c.id} class={`cat ${app.buildCategory === c.id ? 'on' : ''}`} onClick={() => ((app.buildCategory = c.id), audio.play('click'), refresh())} title={c.label}>
            <Icon name={c.id} />
            <small>{c.short}</small>
          </button>
        ))}
      </div>
      {app.buildCategory === 'sets' ? (
        <SetsPanel s={s} />
      ) : (
        <div key={app.buildCategory} class={`items ${app.buildCategory === 'work' || app.buildCategory === 'food' ? 'business' : ''}`}>
          {app.buildCategory === 'food' && <FoodCourtRun s={s} />}
          {items.map((b) => {
            const locked = level < b.level;
            const on = app.view.build === b.id;
            const moving = on && app.view.moving !== null;
            const owned = b.unique && s.objects.some(o => o.type === b.id);
            const missing = locked || moving || owned ? '' : shortfall(s, b.cost, b.parts);
            return (
              <button
                key={b.id}
                class={`item ${on ? 'on' : ''} ${locked ? 'locked' : ''} ${missing ? 'underfunded' : ''}`}
                disabled={locked || (owned && !on)}
                aria-pressed={on}
                title={missing ? 'Select to preview placement' : undefined}
                onClick={() => {
                  audio.play('click');
                  selectBuild(on ? null : b.id);
                }}
              >
                <BuildIcon type={b.id} />
                <div class="item-body">
                  <div class="item-name">
                    {b.name}
                    {moving || owned ? (
                      <span class="ok-line">{moving ? 'Moving' : '✓ Built'}</span>
                    ) : (
                      <b>
                        <span class={!locked && s.cash < b.cost ? 'short' : ''}>{b.id === 'raccoon' && 'From '}${b.cost}</span>
                        {b.parts ? (
                          <span class={`part-cost ${!locked && s.parts < b.parts ? 'short' : ''}`}>
                            + {b.parts}<Icon name="parts" size={14} />
                          </span>
                        ) : null}
                      </b>
                    )}
                  </div>
                  <div class="item-desc">
                    {locked ? (
                      <><LockedLevel level={b.level} /> · {levelInfo(b.level).theme}</>
                    ) : (
                      b.power ? `${b.desc} Uses\u00a0${b.power}W.` : b.desc
                    )}
                  </div>
                  {missing && <span class="tag shortage">{missing}</span>}
                </div>
              </button>
            );
          })}
          {app.buildCategory === 'work' && <BusinessCards s={s} />}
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
  const incoming = foodCap - space - s.food;
  const limit = Math.min(space, Math.floor(s.cash / FOOD_PRICE));
  const quantities = [...new Set([5, 10, 25].map(n => Math.min(n, limit)))].filter(n => n > 0);
  return (
    <div class="biz">
      <BuildArt id="food" />
      <h4>Food Court Run</h4>
      <p>
        ${FOOD_PRICE} a portion. The crew eats {mealNeed(s)} at 8 AM and 8 PM.
      </p>
      <div class="row">
        {!space ? <span class="muted">No room in the stash</span> :
          !quantities.length && <span class="tag shortage">{shortfall(s, FOOD_PRICE)} for one portion</span>}
        {quantities.map((n) => (
          <button
            class="btn small"
            onClick={() => {
              const err = buyFood(s, n);
              if (err) toast(err, 'bad');
              else audio.play('cash');
              refresh();
            }}
          >
            +{n} (${n * FOOD_PRICE})
          </button>
        ))}
      </div>
      <div class="muted small">{incoming > 0 ? `${s.food}/${foodCap} stashed · ${incoming} on the way` : `${Math.floor(s.food)}/${foodCap} stashed${fridge ? '' : '. Spoils without a fridge.'}`}</div>
    </div>
  );
}

function SetsPanel({ s }: { s: GameState }) {
  const d = getDerived(s);
  return (
    <div class="items business">
      <p class="muted small">Put these within {NOOK_RADIUS} tiles of each other.</p>
      {NOOKS.map((n) => {
        const count = d.nooks.filter((x) => x.def.id === n.id).length;
        return (
          <div key={n.id} class={`biz nook ${count ? 'formed' : ''}`}>
            <BuildArt id={n.id} />
            <h4 aria-label={count ? `${n.name}, ${count} formed` : undefined}>
              {n.name}
              {count > 1 && <span class="ok-line">×{count}</span>}
            </h4>
            <p>
              {n.items.map((t, i) => (
                <span class="nook-piece" key={t}>{i > 0 && ' + '}{BUILD[t].name}</span>
              ))}
            </p>
            <div class="nook-bonus">{n.bonus}</div>
          </div>
        );
      })}
    </div>
  );
}

function BusinessCards({ s }: { s: GameState }) {
  const level = levelOf(s);
  const vacant = s.rooms.map((r, i) => ({ r, i })).filter(({ r, i }) => r.vacant && !r.popup && LAYOUT.rooms[i].kind === 'store');
  return (
    <>
      <div class={s.business.kiosk ? 'biz formed' : 'biz unowned'}>
        <BuildArt id="kiosk" />
        <h4>Phone Charmz Kiosk</h4>
        <p>A concourse cart under a fake LLC. Sell goods by day and look like you belong. ${KIOSK_COST}, then $20/day.</p>
        {s.business.kiosk ? (
          <div class="ok-line">✓ Leased</div>
        ) : level < KIOSK_LEVEL ? (
          <LockedLevel level={KIOSK_LEVEL} />
        ) : (
          <PurchaseButton stock={s} cost={KIOSK_COST}
            onClick={() => {
              const err = leaseKiosk(s);
              if (err) toast(err, 'bad');
              refresh();
            }}
          >
            Lease for ${KIOSK_COST}
          </PurchaseButton>
        )}
      </div>
      <div class={s.business.popupRoom >= 0 ? 'biz formed' : 'biz unowned'}>
        <BuildArt id="popup" />
        <h4>Seasonal Pop-Up</h4>
        <p>Open shop in a dead storefront. Holiday shoppers pay anything. ${POPUP_COST}, then ${POPUP_RENT}/day.</p>
        {level >= POPUP_LEVEL && (
          <p class={popupWalkIns(s) < POPUP_RENT ? 'bad' : 'good'}>
            Walk-ins today: about ${popupWalkIns(s)}.
          </p>
        )}
        {s.business.popupRoom >= 0 ? (
          <div class="ok-line">
            ✓ {popupName(s)} in the old {LAYOUT.rooms[s.business.popupRoom].name}
          </div>
        ) : level < POPUP_LEVEL ? (
          <LockedLevel level={POPUP_LEVEL} />
        ) : vacant.length === 0 ? (
          <div class="muted">No vacant stores yet. Give it time. This mall is dying.</div>
        ) : (
          vacant.map(({ i }) => (
            <PurchaseButton stock={s} cost={POPUP_COST}
              onClick={() => {
                const err = openPopup(s, i);
                if (err) toast(err, 'bad');
                refresh();
              }}
            >
              Open in old {LAYOUT.rooms[i].name} (${POPUP_COST})
            </PurchaseButton>
          ))
        )}
      </div>
      {isOwner(s) && vacant.length > 0 && (
        <div class="biz">
          <BuildArt id="storefronts" />
          <h4>Lease Storefronts</h4>
          <p>Fill a vacant storefront with a new tenant. Raises daily rent and changes what's below.</p>
          {vacant.slice(0, 3).map(({ i }) => (
            <div class="tenant-room">
              <div class="muted small">Old {LAYOUT.rooms[i].name}:</div>
              <div class="row">
                {TENANTS.map((t) => (
                  <PurchaseButton stock={s} cost={t.cost} small
                    title={t.desc}
                    onClick={() => {
                      const err = leaseTenant(s, i, t.id);
                      if (err) toast(err, 'bad');
                      refresh();
                    }}
                  >
                    {t.name} (${t.cost} · ${t.rent}/d)
                  </PurchaseButton>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
