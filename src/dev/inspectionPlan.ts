import { canDecoy, forecastInspection, setLightsOut } from '../game/inspect';
import { W } from '../game/layout';
import { levelOf } from '../game/ops';
import { demolishAt, placeObject } from '../game/sim';
import type { GameState } from '../game/state';
import { getDerived } from '../game/world';

// Shared by the balance runner and the in-game autopilot.
export function reactToInspections(s: GameState) {
  for (const ins of s.inspections) {
    if (ins.state !== 'scheduled' || !forecastInspection(s, ins).confiscated.length) continue;
    setLightsOut(ins, true);
    if (!forecastInspection(s, ins).confiscated.length) continue;
    ins.pack = true;
    const forecast = forecastInspection(s, ins);
    if (!forecast.confiscated.length) continue;
    if (canDecoy(ins.kind) && levelOf(s) >= 5 && s.cash >= 45) {
      const nearest = forecast.confiscated[0];
      const distance = Math.hypot(nearest.x - ins.x, nearest.y - ins.y);
      for (const i of forecast.visible) {
        const x = i % W, y = Math.floor(i / W);
        if (!s.deck[i] || getDerived(s).objAt.has(i) || Math.hypot(x - ins.x, y - ins.y) > distance) continue;
        if (!placeObject(s, 'raccoon', x, y)) break;
      }
    }
    for (const o of forecastInspection(s, ins).confiscated) demolishAt(s, o.x, o.y);
  }
}
