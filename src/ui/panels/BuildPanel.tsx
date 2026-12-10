import { app, refresh, selectBuild, toast } from '../../app';
import { audio } from '../../audio/audio';
import { BUILD, BUILDS, KIOSK_LEVEL, NOOKS, NOOK_RADIUS, nooksUsing, POPUP_LEVEL, TENANTS, levelInfo, type BuildCategory } from '../../game/defs';
import { isOwner, leaseTenant } from '../../game/ending';
import { LAYOUT } from '../../game/layout';
import { FOOD_PRICE, mealNeed } from '../../game/needs';
import { levelOf } from '../../game/ops';
import { KIOSK_COST, POPUP_COST, POPUP_RENT, buyFood, leaseKiosk, openPopup, popupName, popupWalkIns } from '../../game/sim';
import type { GameState } from '../../game/state';
import { getDerived } from '../../game/world';
import { Icon } from '../icons';
import { BuildIcon } from '../widgets';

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
            onClick={() => ((app.view.demolish = !app.view.demolish), (app.view.build = null), refresh())}
            title="Demolish (X): 60% refund"
          >
            Remove<kbd>X</kbd>
          </button>
          <button class="btn small ghost icon-btn" onClick={() => ((app.buildOpen = false), refresh())} title="Collapse (B)">
            –
          </button>
        </div>
      </div>
      <div class="cats">
        {CATS.map((c) => (
          <button class={`cat ${app.buildCategory === c.id ? 'on' : ''}`} onClick={() => ((app.buildCategory = c.id), audio.play('click'), refresh())} title={c.label}>
            <Icon name={c.id} />
            <small>{c.short}</small>
          </button>
        ))}
      </div>
      {app.buildCategory === 'sets' ? (
        <SetsPanel s={s} />
      ) : (
        <div class={`items ${app.buildCategory === 'work' || app.buildCategory === 'food' ? 'business' : ''}`}>
          {app.buildCategory === 'food' && <FoodCourtRun s={s} />}
          {items.map((b) => {
            const locked = level < b.level;
            const cant = s.cash < b.cost || s.parts < (b.parts ?? 0);
            const on = app.view.build === b.id;
            return (
              <button
                class={`item ${on ? 'on' : ''} ${locked ? 'locked' : ''} ${cant ? 'cant' : ''}`}
                disabled={locked}
                onClick={() => {
                  audio.play('click');
                  selectBuild(on ? null : b.id);
                }}
              >
                <BuildIcon type={b.id} />
                <div class="item-body">
                  <div class="item-name">
                    {b.name}
                    <b class={cant ? 'bad' : ''}>
                      ${b.cost}
                      {b.parts ? (
                        <span class={`part-cost ${s.parts < b.parts ? 'short' : ''}`}>
                          {' + '}
                          {b.parts}
                          <Icon name="parts" />
                        </span>
                      ) : null}
                    </b>
                  </div>
                  <div class="item-desc">{locked ? `Locked · Level ${b.level}: ${levelInfo(b.level).theme}` : b.desc}</div>
                  {!locked && (
                    <div class="item-tags">
                      {b.power ? <i class="tag power">USES {b.power}W</i> : null}
                      {b.supply ? <i class="tag supply">GIVES {b.supply}W</i> : null}
                      {b.noise ? <i class="tag noise">{b.noise >= 2.2 ? 'LOUD' : b.noise >= 1 ? 'NOISY' : 'HUMS'}</i> : null}
                      {b.smell ? <i class="tag smell">SMELLY</i> : null}
                      {b.comfort ? <i class="tag comfort">COMFY +{b.comfort}</i> : null}
                      {b.beds ? <i class="tag beds">BEDS {b.beds}</i> : null}
                      {b.partsCap ? (
                        <i class="tag stash">
                          +{b.partsCap}
                          <Icon name="parts" size={12} />
                        </i>
                      ) : null}
                      {b.goodsCap ? (
                        <i class="tag stash">
                          +{b.goodsCap}
                          <Icon name="goods" size={12} />
                        </i>
                      ) : null}
                      {b.foodCap ? (
                        <i class="tag stash">
                          +{b.foodCap}
                          <Icon name="food" size={12} />
                        </i>
                      ) : null}
                      {nooksUsing(b.id).map((n) => (
                        <i class="tag set">SET: {n.name.toUpperCase()}</i>
                      ))}
                    </div>
                  )}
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

function FoodCourtRun({ s }: { s: GameState }) {
  const { foodCap, fridge } = getDerived(s);
  const full = s.food >= foodCap;
  return (
    <div class="biz">
      <h4>
        <Icon name="food" /> Food Court Run
      </h4>
      <p>
        ${FOOD_PRICE} a portion. The crew eats {mealNeed(s)} at 8 AM and 8 PM.
      </p>
      <div class="row">
        {[5, 10, 25].map((n) => (
          <button
            class="btn small"
            disabled={full}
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
      <div class="muted small">{full ? 'The stash is full.' : `${Math.floor(s.food)}/${foodCap} stashed${fridge ? '' : '. Spoils without a fridge.'}`}</div>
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
          <div class={`biz nook ${count ? 'formed' : ''}`}>
            <h4>
              {n.name}
              {count ? <span class="ok-line"> ✓{count > 1 ? ` ×${count}` : ''}</span> : null}
            </h4>
            <p>{n.items.map((t) => BUILD[t].name).join(' + ')}</p>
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
      <div class="biz">
        <h4>
          <Icon name="business" /> Phone Charmz Kiosk
        </h4>
        <p>A concourse cart under a fake LLC. Sell goods by day and look like you belong. ${KIOSK_COST}, then $20/day.</p>
        {s.business.kiosk ? (
          <div class="ok-line">✓ Leased</div>
        ) : (
          <button
            class="btn"
            disabled={level < KIOSK_LEVEL || s.cash < KIOSK_COST}
            onClick={() => {
              const err = leaseKiosk(s);
              if (err) toast(err, 'bad');
              refresh();
            }}
          >
            {level < KIOSK_LEVEL ? `Locked · Level ${KIOSK_LEVEL}` : `Lease for $${KIOSK_COST}`}
          </button>
        )}
      </div>
      <div class="biz">
        <h4>
          <Icon name="goods" /> Seasonal Pop-Up
        </h4>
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
          <button class="btn" disabled>
            Locked · Level {POPUP_LEVEL}
          </button>
        ) : vacant.length === 0 ? (
          <div class="muted">No vacant stores yet. Give it time. This mall is dying.</div>
        ) : (
          vacant.map(({ i }) => (
            <button
              class="btn"
              disabled={s.cash < POPUP_COST}
              onClick={() => {
                const err = openPopup(s, i);
                if (err) toast(err, 'bad');
                refresh();
              }}
            >
              Open in old {LAYOUT.rooms[i].name} (${POPUP_COST})
            </button>
          ))
        )}
      </div>
      {isOwner(s) && vacant.length > 0 && (
        <div class="biz">
          <h4>
            <Icon name="mall" /> Lease Storefronts
          </h4>
          <p>Fill a vacant storefront with a new tenant. Raises daily rent and changes what's below.</p>
          {vacant.slice(0, 3).map(({ i }) => (
            <div class="tenant-room">
              <div class="muted small">Old {LAYOUT.rooms[i].name}:</div>
              <div class="row">
                {TENANTS.map((t) => (
                  <button
                    class="btn small"
                    disabled={s.cash < t.cost}
                    title={t.desc}
                    onClick={() => {
                      const err = leaseTenant(s, i, t.id);
                      if (err) toast(err, 'bad');
                      refresh();
                    }}
                  >
                    {t.name} (${t.cost} · ${t.rent}/d)
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
