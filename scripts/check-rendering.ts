import assert from 'node:assert/strict';
import { app } from '../src/app';
import { placeNameTags, TAG_HEIGHT } from '../src/render/roster';

export function checkRendering() {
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
}
