import { app, focusTile, refresh, selectBuild, selectObject } from '../app';
import { BUILD, UPGRADES, upgradeBase, type BuildId } from '../game/defs';
import { upgradeBlocked } from '../game/rules/construction';
import type { GameState, Placed } from '../game/state';

// Sets and wishes can ask for a finished piece before the player owns its base.
export function furniturePlan(s: GameState, id: BuildId) {
  const base = upgradeBase(id);
  const candidates = base ? s.objects.filter((o) => o.type === base.id && !o.haul) : [];
  const existing = candidates.find((o) => !upgradeBlocked(s, o)) ?? candidates[0];
  const upgrade = existing && UPGRADES[existing.type];
  return {
    item: base ?? BUILD[id],
    existing,
    cost: upgrade?.cash ?? BUILD[id].cost,
    parts: upgrade?.parts ?? BUILD[id].parts,
  };
}

export function inspectFurniture(o: Placed) {
  app.auctionOpen = false;
  selectBuild(null);
  focusTile(o.x, o.y, 1);
  selectObject(o.id);
  refresh();
}
