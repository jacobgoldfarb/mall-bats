import { placeSpeech, SpeechTrack } from '../src/render/speech';
import assert from 'node:assert/strict';
import { beginPan, panDelta } from '../src/input/pan';
import { app } from '../src/app';
import { placeNameTags, TAG_HEIGHT } from '../src/render/roster';

function checkPan() {
  const idle = { build: null, demolish: false };
  const left = { button: 0, clientX: 100, clientY: 80 };
  const press = beginPan(left, idle);
  assert(press);
  for (const clientX of [104, 98, 103]) {
    assert.equal(panDelta(press, { clientX, clientY: 80 }), null, 'small movements do not accumulate into a pan');
  }
  assert(!press.dragging);
  assert.deepEqual(panDelta(press, { clientX: 103, clientY: 84 }), { dx: 3, dy: 4 }, 'the map catches up to the pointer at five pixels');
  assert.deepEqual(panDelta(press, left), { dx: -3, dy: -4 });
  assert(press.dragging, 'dragging back to the start still consumes the click');
  for (const view of [{ ...idle, build: 'deck' as const }, { ...idle, build: 'lamp' as const }, { ...idle, demolish: true }]) {
    assert.equal(beginPan(left, view), null, 'left drag belongs to the active placement or sale');
    for (const button of [1, 2]) {
      const pan = beginPan({ ...left, button }, view);
      assert(pan && !pan.dragging);
      assert.deepEqual(panDelta(pan, { clientX: 90, clientY: 80 }), { dx: -10, dy: 0 });
    }
  }
}

function checkSpeech() {
  const measure = (text: string) => text.length * 6;
  const bat = { text: 'I’m hearing the till in my sleep.', x: 30, y: 40, tone: 'home' as const };
  const voice = { text: 'Right above here.', below: 'Coles', x: 30, y: 40 };
  const guard = { text: '!', x: 30, y: 40, tone: 'alert' as const };
  const track = new SpeechTrack<typeof bat>();
  const answer = { ...bat, text: 'Cash or debit?' };
  assert.equal(track.read(bat, 0), bat);
  assert.equal(track.read(answer, 400), bat);
  assert.equal(track.read(undefined, 1800), answer);
  assert.equal(track.read(undefined, 3600), undefined);
  const [wrapped] = placeSpeech([bat], measure, 1, []);
  assert.equal(wrapped.rows.length, 2);
  assert.equal(wrapped.rows.join(' '), bat.text);
  const busy = placeSpeech([voice, { ...voice, x: 300 }, bat, guard], measure, 1, []);
  assert.equal(busy.at(-1)?.line, guard);
  assert.equal(busy.filter((b) => b.line.below).length, 1);
  const [under] = placeSpeech([voice], measure, 1, [{ x: -100, y: -80, width: 240, height: 130 }]);
  assert(under.y > 50, 'a voice from below can move under a crowd');
}

export function checkRendering() {
  checkSpeech();
  checkPan();
  const { renderer, view } = app;
  const pointer = view.hoverScreen;
  let pan = 0;
  try {
    Object.assign(app, { renderer: { screenToTile: (x: number, y: number) => ({ x: x + pan, y }) } });
    view.hoverScreen = { x: 8, y: 16 };
    assert.deepEqual(view.hover, { x: 8, y: 16 });
    pan++;
    assert.deepEqual(view.hover, { x: 9, y: 16 }, 'a stationary pointer follows the current camera');
    view.hoverScreen = null;
    assert.equal(view.hover, null);
  } finally {
    app.renderer = renderer;
    view.hoverScreen = pointer;
  }

  const tag = { x: 40, y: 60, width: 44, selected: false, label: 'First' };
  const visible = placeNameTags([
    tag,
    { ...tag, label: 'Second' },
    { ...tag, label: 'Selected', selected: true },
    { ...tag, label: 'Beside', x: 100 },
  ]);
  assert.deepEqual(visible.map((t) => t.label), ['Selected', 'First', 'Beside']);
  assert.equal(visible[0].y, tag.y);
  assert(visible[1].y > tag.y + TAG_HEIGHT, 'bunk mates have separate name tags');
  assert.equal(visible[2].y, tag.y);

  const back = { ...tag, selected: true, bed: { top: 20, bottom: 56, width: 48 } };
  const front = { ...tag, y: 92, bed: { top: 58, bottom: 88, width: 46 } };
  const packed = placeNameTags([front, back]);
  assert.equal(packed.length, 2);
  assert(packed[0].y + TAG_HEIGHT < back.bed.top, 'the rear label goes above its bed when the next pillow is in the way');
  assert.equal(packed[1].y, front.y);
}
