import assert from 'node:assert/strict';
import { newGame } from '../src/game/create';
import { serializeGame } from '../src/game/serialization';
import { clearSave, loadGame, readSave, replaceSave, saveGame, saveOnExit, slotChanged, slotContents,
  slotInfo } from '../src/platform/saves';

export function checkSaveRecovery() {
  const key = 'dropceiling.save.slot3';
  const first = newGame({ name: 'Ada' }, 'normal', 7);
  const original = serializeGame(first);
  assert(replaceSave(first, 3, null));
  const other = loadGame(3)!;
  first.cash += 37;
  assert(saveGame(first, 3));
  const latest = serializeGame(first);
  assert(slotChanged(other, 3));
  assert(!saveGame(other, 3), 'a stale unload cannot undo a newer autosave');
  assert(!replaceSave(other, 3, original), 'the slot changed while confirming a replacement');
  assert(!clearSave(3, original), 'the slot changed while confirming deletion');
  other.over = { won: false, title: '', text: '' };
  assert(!saveOnExit(other, 3), 'a losing tab cannot delete a newer run');
  other.over = { won: true, endless: true, title: '', text: '' };
  assert(!saveOnExit(other, 3), 'a winning tab cannot overwrite a newer run');
  assert.equal(slotContents(3), latest);
  assert.equal(slotContents(3, true), original);
  assert(saveGame(first, 3));
  assert.equal(slotContents(3, true), original, 'saving twice keeps the last distinct backup');
  const write = localStorage.setItem;
  try {
    localStorage.setItem = (k, v) => {
      if (k === key) throw new Error('quota');
      write(k, v);
    };
    first.cash += 2;
    assert(!saveGame(first, 3));
    assert.equal(slotContents(3), latest);
    assert.equal(slotContents(3, true), original, 'a failed replacement keeps the previous backup');
    first.cash -= 2;
  } finally {
    localStorage.setItem = write;
  }
  const restored = readSave(slotContents(3, true)!)!;
  assert(replaceSave(restored, 3, latest));
  assert.equal(slotContents(3, true), latest, 'restoring a backup can be reversed');
  assert.equal(loadGame(3)!.cash, first.cash - 37);
  const file = JSON.parse(original);
  const prompt = file.modals[0].choices[0];
  const action = prompt.action;
  for (const invalid of ['hijinx:missing:0:1', 'hijinx:hotdog:99:1']) {
    prompt.action = invalid;
    assert.equal(readSave(JSON.stringify(file)), null, 'unplayable encounter in an imported save');
  }
  prompt.action = action;
  file.crew[0].nightJob = 'broken';
  assert.equal(readSave(JSON.stringify(file)), null);
  assert.equal(readSave('null'), null);
  assert.equal(readSave(original)?.modals[0].title, first.modals[0].title);
  localStorage.setItem(key, '{');
  assert(!loadGame(3));
  assert(replaceSave(first, 3, '{'));
  assert.equal(slotContents(3, true), latest, 'a corrupt slot never replaces the backup');
  assert(clearSave(3));
  assert(!saveGame(first, 3), 'a stale tab cannot restore a deleted slot');
  assert.equal(slotContents(3, true), null);
  const get = localStorage.getItem;
  try {
    localStorage.getItem = () => {
      throw new Error('storage denied');
    };
    assert.equal(slotInfo(3), null);
    assert(!saveGame(first, 3));
    assert(!clearSave(3));
  } finally {
    localStorage.getItem = get;
  }
  console.log('ok  stale tabs, save recovery, file validation and unavailable storage');
}
