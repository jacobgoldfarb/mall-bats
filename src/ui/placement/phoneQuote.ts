import { execute, executeDrag, type Command } from '../../game/commands';
import { BUILD } from '../../game/defs';
import { idx } from '../../game/layout';
import { auctionBid } from '../../game/ops';
import { haulPreview, MOVE_ENERGY } from '../../game/rules/construction';
import { forkGame } from '../../game/serialization';
import type { GameState, Placed } from '../../game/state';
import { previewPower } from '../../game/world';
import { money } from '../format';

function offlineNames(offline: Placed[]) {
  const counts = new Map<string, number>();
  for (const o of offline) {
    const name = BUILD[o.type].name;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return Array.from(counts, ([name, count]) => count > 1 ? `${name} ×${count}` : name).join(', ');
}

// Simulate the whole gesture on a fork. A reward can change cash after the last tile.
export function phoneQuote(s: GameState, cmd: Command) {
  const copy = forkGame(s);
  const area = 'tiles' in cmd;
  const { error, count, short } = area ? executeDrag(copy, cmd) : { error: execute(copy, cmd), count: 1, short: false };
  const delta = Math.round(copy.cash - s.cash - (copy.totalEarned - s.totalEarned));
  const parts = copy.parts - s.parts;
  const skipped = area ? cmd.tiles.length - count : 0;
  const losses = ['food', 'goods', 'parts'] as const;
  const warning = losses.filter((k) => copy[k] < s[k] && cmd.type === 'demolishArea').map((k) => `−${s[k] - copy[k]} ${k}`);
  if (s.flags.auctionKnown && delta < 0 && copy.cash <= auctionBid(s)) warning.push(`Bid ${money(auctionBid(s))}`);
  if (!error && cmd.type === 'build' && BUILD[cmd.item].power
    && !copy.objects.find((o) => o.type === cmd.item && o.x === cmd.x && o.y === cmd.y)?.powered) warning.push('No power');
  let offline: Placed[] = [];
  if (cmd.type === 'move' && !error) {
    const item = s.objects.find((o) => o.id === cmd.objectId);
    const carrier = item && haulPreview(s, item, cmd.x, cmd.y);
    if (carrier) warning.push(carrier.name + ' · ' + MOVE_ENERGY + ' Energy' + (carrier.late ? ' · Inspection before delivery' : ''));
    // A haul leaves the item at its old tile until delivery.
    const plan = item && previewPower(s, item.type, cmd.x, cmd.y, item.id);
    if (plan && !plan.candidate.powered) warning.push('No power');
    offline = plan?.disconnected ?? [];
  } else if (cmd.type === 'demolishArea' || cmd.type === 'build') {
    const unpowered = new Set(copy.objects.filter((o) => !o.powered).map((o) => o.id));
    offline = s.objects.filter((o) => o.powered && BUILD[o.type].power && unpowered.has(o.id));
  }
  if (offline.length) warning.push('Going offline · ' + offlineNames(offline));
  if (short && !error) warning.push('Not enough cash for every tile');
  if (area && skipped && !error) warning.push(`${skipped} skipped`);
  const change = delta ? `${delta > 0 ? '+' : ''}${money(Math.abs(delta))}` : '';
  const cost = [
    change,
    parts && !(parts < 0 && cmd.type === 'demolishArea') ? `${parts > 0 ? '+' : change ? '+ ' : ''}${Math.abs(parts)} parts` : '',
  ].filter(Boolean)
    .join(' ');
  const tiles = area ? cmd.tiles.filter(([x, y]) => s.deck[idx(x, y)] !== copy.deck[idx(x, y)]) : [];
  const previous = new Set(s.objects.map((o) => o.id));
  const added = area ? copy.objects.filter((o) => !previous.has(o.id)).map((o) => idx(o.x, o.y)) : [];
  const remaining = new Set(copy.objects.map((o) => o.id));
  return { error, count, cost, warning: warning.join(' · '), tiles, added,
    removed: cmd.type === 'demolishArea' ? s.objects.filter((o) => !remaining.has(o.id)).map((o) => o.id) : [] };
}
