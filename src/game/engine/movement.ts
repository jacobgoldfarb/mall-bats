import type { Mover } from '../state';
import { N, W } from '../layout';

export function moveAgent(a: Mover, speed: number, dt: number): boolean {
  let remaining = dt;
  a.moving = false;
  if (a.climb > 0) {
    a.climb = Math.max(0, a.climb - remaining);
    return false;
  }
  while (remaining > 0 && a.pathI < a.path.length) {
    const node = a.path[a.pathI];
    const layer = node >= N ? 1 : 0;
    const i = node % N;
    const tx = (i % W) + 0.5;
    const ty = Math.floor(i / W) + 0.5;
    if (layer !== a.layer) {
      a.layer = layer as 0 | 1;
      a.x = tx;
      a.y = ty;
      a.pathI++;
      a.climb = 3;
      return false;
    }
    const dx = tx - a.x;
    const dy = ty - a.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * remaining;
    a.moving = true;
    if (dist > 0.001) a.facing = Math.atan2(dy, dx);
    if (step >= dist) {
      a.x = tx;
      a.y = ty;
      remaining -= dist / speed;
      a.pathI++;
    } else {
      a.x += (dx / dist) * step;
      a.y += (dy / dist) * step;
      remaining = 0;
    }
  }
  return a.pathI >= a.path.length;
}
