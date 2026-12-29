import type { ViewState } from '../render/renderer';

const PAN_THRESHOLD_PX = 5;
type Point = Pick<MouseEvent, 'clientX' | 'clientY'>;

export function beginPan(e: Point & Pick<MouseEvent, 'button'>, view: Pick<ViewState, 'build' | 'demolish'>) {
  if (e.button === 0 && (view.build || view.demolish)) return null;
  if (e.button !== 0 && e.button !== 1 && e.button !== 2) return null;
  return { button: e.button, x: e.clientX, y: e.clientY, dragging: false };
}

export type Pan = NonNullable<ReturnType<typeof beginPan>>;

export function panDelta(pan: Pan, e: Point) {
  const dx = e.clientX - pan.x;
  const dy = e.clientY - pan.y;
  // Keep the press as the origin until the pointer leaves the click area.
  if (!pan.dragging && Math.hypot(dx, dy) < PAN_THRESHOLD_PX) return null;
  pan.dragging = true;
  pan.x = e.clientX;
  pan.y = e.clientY;
  return { dx, dy };
}
