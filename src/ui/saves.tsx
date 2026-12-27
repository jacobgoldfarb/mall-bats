import { useRef, useState } from 'preact/hooks';
import { app, refresh, toast } from '../app';
import { canLoad, clearSave, firstEmptySlot, listSlots, loadGame, readSave, replaceSave, slotChanged, slotContents,
  type SlotInfo } from '../platform/saves';
import { serializeGame } from '../game/serialization';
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
      {info?.version === -1 ? <span class="slot-warn">Unreadable save</span> : info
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

export function exportSave(s: GameState) {
  const file = new Blob([serializeGame(s)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = `Mall Bats - ${s.playerName.replace(/[^a-z0-9 _-]/gi, '_')} - ${formatDate(dayOf(s.time))}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export function showSaveError() {
  app.menu = 'saveError';
  refresh();
}

export function SaveProblem({ s, onDiscard }: { s: GameState; onDiscard: () => void }) {
  const [discard, setDiscard] = useState(false);
  const changed = slotChanged(s, app.slot);
  const empty = slotContents(app.slot) === undefined ? null : firstEmptySlot();
  const back = () => {
    app.menu = 'none';
    refresh();
  };
  const lost = s.over && !s.over.endless;
  return (
    <div class="modal-wrap">
      <div class="modal panel" role="alertdialog" aria-label="Save failed">
        <h2>{changed ? `Slot ${app.slot} changed` : "Couldn't save"}</h2>
        <div class="modal-body">
          <p>{changed ? 'Progress in this window is unsaved.' : 'Check storage space and permissions.'}</p>
        </div>
        <div class="title-buttons">
          {!lost && empty && (
            <button class="btn" onClick={() => {
              if (!replaceSave(s, empty, null)) return toast("Couldn't save a copy.", 'bad', 3500);
              app.slot = empty;
              back();
              toast(`Saved to Slot ${empty}`, 'good');
            }}>
              Save to Slot {empty}
            </button>
          )}
          {!lost && <button class="btn ghost" onClick={() => exportSave(s)}>Export save</button>}
          <button class="btn ghost" onClick={back}>Back</button>
          {!discard && <button class="btn ghost" onClick={() => setDiscard(true)}>Quit without saving</button>}
        </div>
        {discard && (
          <div class="slot-confirm">
            <span>Discard unsaved progress?</span>
            <button class="btn ghost" onClick={() => setDiscard(false)}>Cancel</button>
            <button class="btn danger" onClick={onDiscard}>Discard and quit</button>
          </div>
        )}
      </div>
    </div>
  );
}

type Pending =
  | { kind: 'delete'; slot: number; expected: string }
  | { kind: 'backup' | 'import'; game: GameState; slot: number | null; expected: string | null };

export function LoadMenu({ onLoad }: { onLoad: (s: GameState, slot: number) => void }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const slots = listSlots();
  const target = pending?.slot ? slots[pending.slot - 1] : null;
  const unreadable = () => toast("That save couldn't be read.", 'bad', 3000);
  const choose = (slot: number) => {
    if (pending?.kind === 'import') {
      const expected = slotContents(slot);
      if (expected === undefined) return unreadable();
      setPending({ ...pending, slot, expected });
      return;
    }
    const loaded = loadGame(slot);
    if (loaded) onLoad(loaded, slot);
    else unreadable();
  };
  const importFile = async (file: File) => {
    try {
      if (file.size > 5 * 1024 * 1024) return unreadable();
      const game = readSave(await file.text());
      if (!game) return unreadable();
      setPending({ kind: 'import', game, slot: firstEmptySlot(), expected: null });
    } catch {
      unreadable();
    }
  };
  const confirm = () => {
    if (!pending?.slot) return;
    const { slot, expected } = pending;
    if (pending.kind === 'delete') {
      if (!clearSave(slot, expected)) toast("Couldn't delete this save.", 'bad', 3500);
    } else if (replaceSave(pending.game, slot, expected)) {
      onLoad(pending.game, slot);
    } else {
      toast(slotContents(slot) !== expected ? `Slot ${slot} changed.` : "Couldn't save. Check storage space and permissions.", 'bad', 4000);
    }
    setPending(null);
  };
  return (
    <div class="modal-wrap">
      <div class="modal panel slots-menu">
        <h2>{pending?.kind === 'import' ? 'Import Save' : 'Load Game'}</h2>
        <div class="slots">
          {slots.map((info, i) => {
            const slot = i + 1;
            const backup = slotContents(slot, true);
            return (
              <div class="slot-row">
                <SlotCard slot={slot} info={info} on={pending?.slot === slot}
                  disabled={pending?.kind !== 'import' && (!!pending || !canLoad(info))} onClick={() => choose(slot)}
                />
                {!pending && (info || backup) && (
                  <div style={{ display: 'grid', gap: 4, alignContent: 'center' }}>
                    {canLoad(info) && (
                      <button class="btn small ghost" onClick={() => {
                        const s = loadGame(slot);
                        if (s) exportSave(s);
                        else unreadable();
                      }}>
                        Export
                      </button>
                    )}
                    {backup && (
                      <button class="btn small ghost" onClick={() => {
                        const game = readSave(backup), expected = slotContents(slot);
                        if (!game || expected === undefined) return unreadable();
                        setPending({ kind: 'backup', slot, expected, game });
                      }}>
                        Backup
                      </button>
                    )}
                    {info && (
                      <button class="btn small ghost" onClick={() => {
                        const expected = slotContents(slot);
                        if (!expected) return unreadable();
                        setPending({ kind: 'delete', slot, expected });
                      }}>
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {pending
          ? (
            <div class="slot-confirm">
              {pending.kind === 'delete'
                ? <span>Delete Slot {pending.slot}{slotContents(pending.slot, true) ? ' and its backup' : ''}?</span>
                : (
                  <>
                    <span>{pending.game.playerName} · {formatDate(dayOf(pending.game.time))} · {formatClock(pending.game.time)}</span>
                    {pending.slot === null
                      ? <span>Choose a save to replace.</span>
                      : target && <span>Replace {target.name}’s game in Slot {pending.slot}?</span>}
                  </>
                )}
              <button class="btn ghost" onClick={() => setPending(null)}>Cancel</button>
              <button class={target ? 'btn danger' : 'btn'} disabled={!pending.slot} onClick={confirm}>
                {pending.kind === 'delete' ? 'Delete' : pending.kind === 'backup' ? 'Restore backup' : 'Import'}
              </button>
            </div>
          )
          : (
            <div class="modal-choices">
              <button class="btn big ghost" onClick={() => ((app.menu = 'none'), refresh())}>Back</button>
              <input hidden type="file" accept=".json,application/json" ref={input} onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = '';
                if (file) void importFile(file);
              }} />
              <button class="btn big" onClick={() => input.current?.click()}>Import save</button>
            </div>
          )}
      </div>
    </div>
  );
}
