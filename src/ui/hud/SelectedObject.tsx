import { useState } from 'preact/hooks';
import stashImage from '../../assets/sprites/build.stash.png';
import { execute } from '../../game/commands';
import { app, refresh, selectObject, startMove, toast, toggleDemolish } from '../../app';
import { audio } from '../../audio/audio';
import { BUILD, CLEAR_JAM_PARTS, STACKED_CRATES, UPGRADES, canRotate } from '../../game/defs';
import { signUsesLeft } from '../../game/inspect';
import { LAYOUT, idx } from '../../game/layout';
import { feedBlocked } from '../../game/npc';
import { suspicionGain } from '../../game/ops';
import { moveCost, removalCash, upgradeBlocked } from '../../game/rules/construction';
import { powerProjectRatio } from '../../game/sim';
import type { Crew, GameState, Placed } from '../../game/state';
import { roomLabel } from '../../game/storefronts';
import { phaseAt } from '../../game/time';
import { getDerived, powerLoss } from '../../game/world';
import { BuildIcon, PurchaseButton } from '../widgets';
import { locateComplaint } from '../panels/Scanner';
import { money, movePrice } from '../format';
import { toggleReport } from '../sheets';

function objectDescription(o: Placed) {
  const def = BUILD[o.type];
  if (def.beds || def.drop || def.supply) return null;
  if (def.power && !o.powered) return null;
  if (o.portrait) return o.portrait.name;
  if (o.type === 'crate' && o.upgraded)
    return `+${def.partsCap! * STACKED_CRATES} parts, +${def.goodsCap! * STACKED_CRATES} goods storage.`;
  if (o.type === 'workbench') return 'Loud.';
  if (def.comfort && !UPGRADES[o.type]?.target?.comfort)
    return [`Comfort ${def.comfort}`, def.desc].filter(Boolean).join(' · ');
  return def.desc;
}

function objectUsage(s: GameState, o: Placed, roomName: string): string[] {
  const def = BUILD[o.type];
  const names = (crew: Crew[]) => crew.map((c) => c.name).join(', ');
  if (def.beds) {
    const sleepers = s.crew.filter((c) => c.bedId === o.id);
    return [`Sleeps ${def.beds}. ${sleepers.length ? `Claimed by ${names(sleepers)}.` : 'Unclaimed.'}`];
  }
  if (o.type === 'workbench') {
    if (!o.powered) return [];
    const user = s.crew.find((c) => c.useObj === o.id && c.state === 'working');
    return [user ? `${user.name} is tinkering.` : 'Idle', '10 Parts → 5 Goods'];
  }
  if (def.sabotage) {
    const room = s.rooms[LAYOUT.roomAt[idx(o.x, o.y)]];
    if (room.vacant || room.popup) return ['No tenant below.'];
    const status = room.strain >= 3
      ? `${roomName} is packing up.`
      : room.strain >= 2
      ? `The manager at ${roomName} is talking about leaving.`
      : `Water is dripping into ${roomName}.`;
    return [status];
  }
  if (def.racket) {
    const room = s.rooms[LAYOUT.roomAt[idx(o.x, o.y)]];
    if (room.vacant || room.popup) return ['No registers to skim.'];
    if (o.jammed) return [];
    if (!o.powered) return [];
    if (phaseAt(s.time) !== 'open') return ['Waiting for the mall to open.'];
    return ['Skimming registers'];
  }
  if (def.deterUses) return [`Uses left · ${signUsesLeft(o)}`];
  const users = s.crew.filter((c) => c.useObj === o.id);
  return users.length ? [`In use by ${names(users)}.`] : [];
}

function StoreComplaint({ s, ri }: { s: GameState; ri: number }) {
  const room = s.rooms[ri];
  if (room.vacant || room.popup) return null;
  return (
    <div class="selobj panel">
      <div class="panel-head">
        <span>{roomLabel(s, ri)}</span>
        <button class="btn small ghost icon-btn" onClick={() => (selectObject(null), refresh())} title="Close (Esc)">×</button>
      </div>
      <div class="selobj-body">
        <div>
          <b>Complaints {Math.floor(room.complaint)}/100 · {suspicionGain(room.complaintRate ?? 0)}/hr</b>
          {room.complaint >= 75 && <div class="bad">{s.suspicion >= 80 ? 'Police sweep' : 'Dale visits'} at 100</div>}
          {room.complaint >= 15 && (
            <button data-lesson="source" class="btn small" onClick={() => locateComplaint(s, ri)}>
              {room.culprit ?? room.complaintCause ?? 'Look upstairs'} ↗
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function StashCard() {
  return (
    <div class="selobj panel" style={{ position: 'static' }}>
      <div class="panel-head">
        <span>Bandit’s stash</span>
        <button class="btn small ghost icon-btn" onClick={() => (selectObject(null), refresh())} title="Close (Esc)">×</button>
      </div>
      <div class="selobj-body">
        <img class="icon" width="80" src={stashImage} alt="" style={{ alignSelf: 'center' }} />
        <div>A left sock, two AA batteries and a spork.</div>
      </div>
    </div>
  );
}

function SpliceBill({ s, o }: { s: GameState; o: Placed }) {
  const room = LAYOUT.roomAt[idx(o.x, o.y)];
  const now = Math.round(100 * powerProjectRatio(s, room));
  const after = o.upgraded || !o.supplyLoad
    ? now
    : Math.round(100 * powerProjectRatio(s, room, s.objects.map((item) => item === o ? { ...item, upgraded: true } : item)));
  return (
    <div>
      Monday bill · {now}%{after !== now && <b class={after > 100 ? 'warn' : 'good'}> → {after}%</b>} of budget
    </div>
  );
}

function EquipmentUpgrade({ s, o }: { s: GameState; o: Placed }) {
  const [confirm, setConfirm] = useState(false);
  const upgrade = UPGRADES[o.type];
  if (!upgrade) return null;
  const { target } = upgrade;
  const blocked = upgradeBlocked(s, o);

  return (
    <section class={`equipment-upgrade ${o.upgraded ? 'installed' : ''}`} aria-label="Upgrade">
      <div class="upgrade-name">{upgrade.name}</div>
      <div>
        {target?.foodCap && <b>Food {BUILD[o.type].foodCap} → {target.foodCap} · </b>}
        {target?.power && <b>{target.power}W · </b>}
        {target?.comfort && <b>Comfort {BUILD[o.type].comfort} → {target.comfort}{upgrade.desc && ' · '}</b>}
        {!(o.type === 'crate' && o.upgraded) && upgrade.desc}
      </div>
      {blocked && !o.upgraded && <div class="warn">{blocked}</div>}
      {o.type === 'splice' && <SpliceBill s={s} o={o} />}
      {o.upgraded
        ? <div class="upgrade-installed good">Installed</div>
        : (
          <div class="upgrade-actions">
            {confirm && <button class="btn ghost" onClick={() => setConfirm(false)}>Cancel</button>}
            <PurchaseButton stock={s} cost={upgrade.cash} parts={upgrade.parts} disabled={!!blocked}
              onClick={() => {
                if (upgrade.level && !confirm) return setConfirm(true);
                const err = execute(s, { type: 'upgrade', objectId: o.id });
                if (err) toast(err, 'bad');
                refresh();
              }}
            >
              <span>{confirm ? 'Confirm' : 'Upgrade'}</span>
              <span>
                <span class={s.cash < upgrade.cash ? 'short' : ''}>{money(upgrade.cash)}</span>
                {upgrade.parts > 0 && <span class={s.parts < upgrade.parts ? 'short' : ''}> + {upgrade.parts} Parts</span>}
              </span>
            </PurchaseButton>
          </div>
        )}
    </section>
  );
}

export function SelectedObject({ s }: { s: GameState }) {
  if (app.selectedStore !== undefined) return <StoreComplaint s={s} ri={app.selectedStore} />;
  if (typeof app.selectedObj !== 'number') return null;
  const o = s.objects.find((x) => x.id === app.selectedObj);
  if (!o) return null;
  const def = BUILD[o.type];
  const ri = LAYOUT.roomAt[idx(o.x, o.y)];
  const rs = s.rooms[ri];
  const roomName = roomLabel(s, ri);
  const layer = def.floor ? 0 : 1;
  const feedError = o.type === 'tamagotchi' ? feedBlocked(s, o) : null;
  const description = objectDescription(o);
  return (
    <div class="selobj panel equipment">
      <div class="panel-head">
        <span>{def.name}</span>
        <button class="btn small ghost icon-btn" onClick={() => (selectObject(null), refresh())} title="Close (Esc)">
          ×
        </button>
      </div>
      <div class="selobj-body">
        <BuildIcon type={o.type} placed={o} size={56} portraitSprite={o.portrait?.sprite} />
        <div>
          {description && <div>{description}</div>}
          <div class="muted">
            {def.drop ? 'Drops into' : o.type === 'splice' && o.powered ? 'Billed to' : layer ? 'Above' : 'In'} {roomName}
          </div>
          {def.power && <div class={o.powered ? 'good' : 'bad'}>{o.powered ? 'Powered' : 'No power'}</div>}
          {def.supply && (
            <div>
              Load: {o.supplyLoad}/{def.supply}W {!o.powered
                ? (rs.vacant && !rs.popup && !def.offGrid ? '· store closed' : '· lights out')
                : def.offGrid
                ? '· off-grid'
                : ''}
            </div>
          )}
          {o.type === 'splice' && (
            <div class="usage">
              Without it · {powerLoss(s, o.id).map((p) => BUILD[p.type].name).join(', ') || 'all equipment stays on'}
            </div>
          )}
          {getDerived(s).nooks.filter((n) => n.members.some((item) => item.id === o.id)).map((n) => (
            <div class="good">{n.def.name} · {n.def.bonus}</div>
          ))}
          {objectUsage(s, o, roomName).map((line) => <div class="usage">{line}</div>)}

          {o.jammed && (
            <div class="equipment-jam">
              <b>Jammed</b>
              <PurchaseButton small stock={s} cost={0} parts={CLEAR_JAM_PARTS}
                onClick={() => {
                  const err = execute(s, { type: 'clearJam', objectId: o.id });
                  if (err) toast(err, 'bad');
                  else audio.play('build');
                  refresh();
                }}
              >
                Clear jam · {CLEAR_JAM_PARTS} Parts
              </PurchaseButton>
            </div>
          )}
          {o.type === 'scanner' && o.powered && <button class="btn small" onClick={() => toggleReport('security')}>Listen in</button>}
          {o.type === 'tamagotchi' && (
            <button class="btn small" disabled={!!feedError} onClick={() => (execute(s, { type: 'feed', objectId: o.id }), refresh())}>
              Lure guard{feedError && <small>{feedError}</small>}
            </button>
          )}
        </div>
      </div>
      <div class="flavor">"{def.flavor}"</div>
      <EquipmentUpgrade key={o.id} s={s} o={o} />
      <div class="equipment-tools" role="group" aria-label="Placement and sale">
        {canRotate(o.type) && (
          <button class="btn small ghost" disabled={!!o.haul}
            onClick={() => (execute(s, { type: 'rotate', objectId: o.id }), audio.play('click'), refresh())}
          >
            Rotate<kbd>R</kbd>
          </button>
        )}
        {!def.floor && (
          <button data-lesson="move" class="btn small ghost" disabled={!!o.haul} onClick={() => {
            if (s.flags.guidePaused && s.flags.guidePaused > 0) delete s.flags.guidePaused;
            startMove(o);
            refresh();
          }}>
            {o.haul ? 'Moving' : (
              <>
                Move<kbd>M</kbd>
                <small>{movePrice(moveCost(s, o))}</small>
              </>
            )}
          </button>
        )}
        <button
          class="btn small danger"
          disabled={!!o.haul}
          onClick={() => {
            if (!s.objects.includes(o)) return;
            if (app.mobile) {
              selectObject(null);
              toggleDemolish();
              app.view.layer = layer;
              app.aim = { x: o.x, y: o.y };
              refresh();
              return;
            }
            const err = execute(s, { type: 'demolish', x: o.x, y: o.y, layer: layer });
            if (err) return toast(err, 'bad');
            selectObject(null);
            audio.play('demolish');
            refresh();
          }}
        >
          Sell<small>+{money(removalCash(o))}</small>
        </button>
      </div>
    </div>
  );
}
