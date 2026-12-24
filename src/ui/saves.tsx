import { useState } from 'preact/hooks';
import { app, refresh, toast } from '../app';
import { canLoad, clearSave, listSlots, loadGame, saveGame, type SlotInfo } from '../platform/saves';
import type { Difficulty, GameState } from '../game/state';
import { dayOf, formatClock, formatDate } from '../game/time';
import { Portrait } from './widgets';

export const DIFFICULTIES: { id: Difficulty; name: string; desc: string }[] = [
  { id: 'easy', name: 'Easy', desc: 'Lazier guards, cheaper auction, forgiving suspicion.' },
  { id: 'normal', name: 'Normal', desc: 'Standard guards, bills, and auction bid.' },
  { id: 'hard', name: 'Hard', desc: 'Sharp-eyed guards, stingy power bills, a hungry developer.' },
];

const diffName = (d: Difficulty) => DIFFICULTIES.find((x) => x.id === d)?.name ?? d;

function savedLabel(at: number) {
  if (!at) return '';
  return new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function SlotCard(
  { slot, info, on, current, onClick, disabled }: { slot: number; info: SlotInfo | null; on?: boolean; current?: boolean;
    onClick: () => void; disabled?: boolean },
) {
  return (
    <button aria-pressed={on} class={`slot ${on ? 'on' : ''} ${info ? '' : 'empty'}`} onClick={onClick} disabled={disabled}>
      <span class="slot-num">
        Slot {slot}
        {current && <em>playing</em>}
      </span>
      {info
        ? (
          <span class="slot-body">
            <Portrait look={info.look} sprite={info.sprite} size={44} bg={on ? '#8a2a6a' : '#2a1d3a'} />
            <span class="slot-text">
              <b>{info.name}</b>
              <small>
                {formatDate(dayOf(info.time))} · {formatClock(info.time)}
              </small>
              <small>
                ${Math.floor(info.cash).toLocaleString()} · Level {info.level} · {info.crew} {info.crew === 1 ? 'Bat' : 'Bats'} ·{' '}
                {diffName(info.difficulty)}
              </small>
              {!canLoad(info)
                ? <small class="slot-warn">From another version of the game</small>
                : info.savedAt > 0 && <small class="slot-at">Saved {savedLabel(info.savedAt)}</small>}
            </span>
          </span>
        )
        : (
          <span class="slot-body">
            <span class="slot-text">
              <b>{disabled ? 'Empty' : '+ Empty slot'}</b>
            </span>
          </span>
        )}
    </button>
  );
}

type Confirm = { slot: number; kind: 'overwrite' | 'delete' } | null;

function back() {
  app.menu = app.screen === 'game' ? 'pause' : 'none';
  refresh();
}

export function SlotMenu({ mode, s, onLoad }: { mode: 'load' | 'save'; s?: GameState; onLoad?: (s: GameState, slot: number) => void }) {
  const [confirm, setConfirm] = useState<Confirm>(null);
  const slots = listSlots();

  const save = (slot: number) => {
    if (!s) return;
    if (!saveGame(s, slot)) {
      toast("Couldn't save. Storage is full.", 'bad', 3500);
      return;
    }
    app.slot = slot;
    app.menu = 'none';
    toast(`Saved to Slot ${slot}`, 'good', 2000);
  };

  const pick = (slot: number, info: SlotInfo | null) => {
    setConfirm(null);
    if (mode === 'load') {
      if (!canLoad(info)) return;
      const loaded = loadGame(slot);
      if (loaded) onLoad?.(loaded, slot);
      else toast("That save couldn't be read.", 'bad', 3000);
      return;
    }
    if (info && slot !== app.slot) setConfirm({ slot, kind: 'overwrite' });
    else save(slot);
  };

  const target = confirm && slots[confirm.slot - 1];
  return (
    <div class="modal-wrap">
      <div class="modal panel slots-menu">
        <h2>{mode === 'load' ? 'Load Game' : 'Save Game'}</h2>
        <div class="slots">
          {slots.map((info, i) => {
            const slot = i + 1;
            const current = app.screen === 'game' && slot === app.slot;
            return (
              <div class="slot-row">
                <SlotCard slot={slot} info={info} current={current} on={confirm?.slot === slot} disabled={mode === 'load' && !canLoad(info)}
                  onClick={() => pick(slot, info)}
                />
                {mode === 'load' && info && (
                  <button class="btn small ghost slot-del" title="Delete this save" onClick={() => setConfirm({ slot, kind: 'delete' })}>
                    Delete
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {confirm && target && (
          <div class="slot-confirm">
            <span>
              {confirm.kind === 'delete'
                ? `Delete ${target.name}'s game in Slot ${confirm.slot}?`
                : `Save over ${target.name}'s game in Slot ${confirm.slot}?`}
            </span>
            <button
              class="btn danger"
              onClick={() => {
                if (confirm.kind === 'delete') {
                  clearSave(confirm.slot);
                  setConfirm(null);
                  refresh();
                } else save(confirm.slot);
              }}
            >
              {confirm.kind === 'delete' ? 'Delete' : 'Save over it'}
            </button>
            <button class="btn ghost" onClick={() => setConfirm(null)}>
              Cancel
            </button>
          </div>
        )}
        <div class="modal-choices">
          <button class="btn big" onClick={back}>
            Back
          </button>
        </div>
      </div>
    </div>
  );
}
