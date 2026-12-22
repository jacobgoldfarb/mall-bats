import { md } from '../game/time';

// The front bins sell through on sale days. The rear display changes stock
// without changing its footprint or interrupting anyone's route.
export function zellersStock(day: number) {
  const [month, date] = md(day);
  const sold = (month === 11 || month === 12) && date >= 26;
  const christmas = (month === 11 && date >= 15) || (month === 12 && !sold);
  const seasonal = month === 10 ? 'pumpkins' : christmas ? 'tree' : month === 12 ? 'pickedover' : 'toybin';
  const giftspot = christmas ? 'presents' : sold ? 'shelf' : 'clearance';
  return { seasonal, giftspot, clearance: sold ? 'pickedover' : 'clearance' };
}

export type Stock = ReturnType<typeof zellersStock>;
