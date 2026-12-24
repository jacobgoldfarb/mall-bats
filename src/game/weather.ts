import { hash2 } from './rng';

// Six-hour fronts blend for the first 45 minutes. Cosmetics never advance the sim RNG.
function front(slot: number, seed: number) {
  const roll = hash2(slot, 53, seed);
  const cold = hash2(slot, 67, seed) < Math.max(0, Math.min(0.95, (slot / 4 - 23) / 46));
  const wet = roll < 0.3;
  const storm = !cold && roll < 0.072;
  const wind = storm || (roll > 0.48 && roll < 0.64);
  return {
    label: storm ? 'Thunder' : wet ? cold ? 'Snow' : 'Rain' : wind ? 'Windy' : roll < 0.48 ? 'Cloudy' : 'Clear',
    cloud: storm ? 1 : wet ? 0.84 : roll < 0.48 ? 0.65 : wind ? 0.32 : 0,
    wind: wind ? 1 : wet ? 0.45 : 0.08,
    snow: wet && cold ? 1 : 0,
    rain: wet && !cold ? 1 : 0,
    storm: Number(storm),
  };
}

export function weatherAt(time: number, seed: number) {
  const slot = Math.floor(time / 360);
  const a = front(slot - 1, seed);
  const b = front(slot, seed);
  const f = Math.min(1, (time - slot * 360) / 45);
  const mix = (key: Exclude<keyof typeof a, 'label'>) => a[key] + (b[key] - a[key]) * f;
  return { label: (f < 0.5 ? a : b).label, cloud: mix('cloud'), wind: mix('wind'), snow: mix('snow'), rain: mix('rain'),
    storm: mix('storm') };
}
export type Weather = ReturnType<typeof weatherAt>;
export const stormClock = (t: number) => (t + 230) % 577;
