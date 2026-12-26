import { moveAgent } from '../engine/movement';
import { W } from '../layout';
import { sfx } from '../ops';
import type { GameState, Npc } from '../state';
import { ACCESS_STAFF, goTo, markDirty, nearestWalkableInRoom, nodeOf } from '../world';
import { INSPECTORS } from './types';
import { eastDoor, westDoor, SEARCH_MINUTES } from './search';
import { sweepCrew } from './evidence';
import { revealInspection } from './resolution';

function climb(n: Npc) {
  n.state = 'climb';
  n.timer = SEARCH_MINUTES;
}

function leave(s: GameState, n: Npc, door: number) {
  n.state = 'leave';
  goTo(s, n, [door], ACCESS_STAFF);
}

export function updateInspector(s: GameState, n: Npc, dt: number) {
  // Done inspections leave the schedule before the walk back is complete.
  if (n.state === 'leave') {
    if (moveAgent(n, n.speed, dt)) n.state = 'gone';
    return;
  }
  const ins = s.inspections.find((i) => i.id === n.inspectionId);
  if (!ins) {
    n.state = 'gone';
    return;
  }
  // The lead advances both officers so arrival, the clock and the loss happen once.
  if (n.id !== ins.npcId) return;
  const partner = ins.partner && s.npcs.find((p) => p.id === ins.partner!.npcId);
  if (n.state === 'walk') {
    const ready = moveAgent(n, n.speed, dt);
    const partnerReady = !partner || moveAgent(partner, partner.speed, dt);
    if (!ready || !partnerReady) return;
    ins.state = 'climbing';
    climb(n);
    if (partner) climb(partner);
    sfx(s, 'ladder');
    n.bubble = { text: partner ? 'Go.' : 'Hmm...', until: s.time + SEARCH_MINUTES, tone: 'info' };
    return;
  }
  if (n.state !== 'climb') return;
  n.timer -= dt;
  if (partner) partner.timer = n.timer;
  if (INSPECTORS[ins.kind].search === 'beam') sweepCrew(s, ins, n.timer, dt);
  if (n.timer > 0) return;
  revealInspection(s, ins);
  leave(s, n, westDoor);
  if (partner) leave(s, partner, eastDoor);
}

export function dispatchInspector(s: GameState, insId: number, spawnNpc: typeof import('../npc').spawnNpc) {
  const ins = s.inspections.find((i) => i.id === insId)!;
  function send(door: number, ladder: { x: number; y: number; npcId: number }) {
    const n = spawnNpc(s, 'inspector', door % W, Math.floor(door / W), {
      name: INSPECTORS[ins.kind].npc,
      inspectionId: ins.id,
      speed: 0.32,
    });
    ladder.npcId = n.id;
    const spot = ladder === ins ? nearestWalkableInRoom(ins.room, ladder.x, ladder.y) : ladder;
    n.state = 'walk';
    if (goTo(s, n, [nodeOf(0, spot.x, spot.y)], ACCESS_STAFF)) return;
    // A fixture can leave an otherwise walkable tile cut off from the doors.
    const beside = (i: number) => Math.abs(i % W - spot.x) <= 1 && Math.abs(Math.floor(i / W) - spot.y) <= 1;
    goTo(s, n, beside, ACCESS_STAFF);
  }
  ins.state = 'walking';
  send(westDoor, ins);
  if (ins.partner) send(eastDoor, ins.partner);
  if (ins.lightsOut) markDirty(s);
}
