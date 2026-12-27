import { useState } from 'preact/hooks';
import { app, refresh, toast } from '../app';
import { canLoad, clearSave, listSlots, loadGame, type SlotInfo } from '../platform/saves';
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
  { slot, info, on, onClick, disabled }: { slot: number; info: SlotInfo | null; on?: boolean; onClick: () => void; disabled?: boolean },
) {
  return (
    <button aria-pressed={on} class={`slot ${on ? 'on' : ''} ${info ? '' : 'empty'}`} onClick={onClick} disabled={disabled}>
      <span class="slot-num">Slot {slot}</span>
      {info
        ? (
          <span class="slot-body">
            <Portrait look={info.look} sprite={info.sprite} size={44} bg={on ? '#8a2a6a' : '#2a1d3a'} />
            <span class="slot-text">
              <b>{info.name}</b>
              <small>
                {formatDate(dayOf(info.time))} <span class="slot-time">{formatClock(info.time)}</span>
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

export function LoadMenu({ onLoad }: { onLoad: (s: GameState, slot: number) => void }) {
  const [deleteSlot, setDeleteSlot] = useState<number | null>(null);
  const slots = listSlots();
  const target = deleteSlot && slots[deleteSlot - 1];

  const load = (slot: number) => {
    setDeleteSlot(null);
    const loaded = loadGame(slot);
    if (loaded) onLoad(loaded, slot);
    else toast("That save couldn't be read.", 'bad', 3000);
  };

  return (
    <div class="modal-wrap">
      <div class="modal panel slots-menu">
        <h2>Load Game</h2>
        <div class="slots">
          {slots.map((info, i) => {
            const slot = i + 1;
            return (
              <div class="slot-row">
                <SlotCard slot={slot} info={info} on={deleteSlot === slot} disabled={!canLoad(info)} onClick={() => load(slot)} />
                {info && (
                  <button class="btn small ghost slot-del" title="Delete this save" onClick={() => setDeleteSlot(slot)}>
                    Delete
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {deleteSlot !== null && target
          ? (
            <div class="slot-confirm">
              <span>Delete {target.name}'s game in Slot {deleteSlot}?</span>
              <button class="btn ghost" onClick={() => setDeleteSlot(null)}>
                Cancel
              </button>
              <button class="btn danger" onClick={() => {
                clearSave(deleteSlot);
                setDeleteSlot(null);
                refresh();
              }}>
                Delete
              </button>
            </div>
          )
          : (
            <div class="modal-choices">
              <button class="btn big ghost" onClick={() => ((app.menu = 'none'), refresh())}>
                Back
              </button>
            </div>
          )}
      </div>
    </div>
  );
}
