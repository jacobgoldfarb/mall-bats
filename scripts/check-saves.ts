import assert from 'node:assert/strict';
import { newGame } from '../src/game/create';
import { auctionBid, raiseSuspicion } from '../src/game/ops';
import { deserializeGame, serializeGame } from '../src/game/serialization';
import { clearSave, loadGame, readSave, replaceSave, saveGame, saveOnExit, slotChanged, slotContents,
  slotInfo } from '../src/platform/saves';

function checkSaveFields(raw: string) {
  const file = JSON.parse(raw);
  const crew = file.crew[0];
  for (const invalid of [
    { mallHealth: undefined },
    { mallHealth: null },
    { bidPremium: undefined },
    { bidPremium: '0' },
    { auctionHistory: [{ day: 1, cash: 100, bid: 'unknown' }] },
    { tally: undefined },
    { tally: { suspicion: { report: null } } },
    { crew: [{ ...crew, costume: { id: 'missing', until: file.time + 60 } }] },
    { crew: [{ ...crew, traits: ['missing'] }] },
  ]) {
    const broken = JSON.stringify({ ...file, ...invalid });
    assert.equal(deserializeGame(broken), null, `invalid ${Object.keys(invalid)[0]} in a snapshot`);
    assert.equal(readSave(broken), null, `invalid ${Object.keys(invalid)[0]} in an imported save`);
  }

  const legacy = readSave(
    JSON.stringify({ ...file, version: 4, bidPremium: undefined, tally: undefined, auctionHistory: undefined, morningBalances: [100] }),
  );
  assert(legacy);
  assert.equal(auctionBid(legacy), auctionBid(file));
  assert.equal(legacy.auctionHistory[0].bid, undefined);
  raiseSuspicion(legacy, 1, 'report');
  assert.equal(legacy.tally.suspicion.report.count, 1);
}

export function checkSaveRecovery() {
  const key = 'dropceiling.save.slot3';
  const first = newGame({ name: 'Ada' }, 'normal', 7);
  const original = serializeGame(first);
  checkSaveFields(original);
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
  for (const damaged of ['{', JSON.stringify({ ...JSON.parse(original), bidPremium: undefined })]) {
    localStorage.setItem(key, damaged);
    assert(!loadGame(3));
    assert(replaceSave(first, 3, damaged));
    assert.equal(slotContents(3, true), latest, 'a corrupt slot never replaces the backup');
  }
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
