import { refresh, toast } from '../../app';
import { audio } from '../../audio/audio';
import { execute } from '../../game/commands';
import type { GameState } from '../../game/state';

export function allHome(s: GameState) {
  const error = execute(s, { type: 'callAllHome' });
  if (!error) audio.play('climb');
  else toast(error, 'info');
  refresh();
}
