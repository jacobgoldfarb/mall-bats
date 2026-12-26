import { CLOSING_SPAN, START_DATE, START_MONTH, START_YEAR, dayOf, mallHours, minuteOfDay } from '../game/time';
import { mix } from './iso';

const epochDays = (Date.UTC(START_YEAR, START_MONTH, START_DATE) - Date.UTC(2000, 0, 1, 12)) / 86400000;
const sinDeg = (angle: number) => Math.sin(angle * Math.PI / 180);

// Fraction of a lunation since new moon. Use Northgate's clock, independent
// of the player's time zone. Ontario switched to EST on October 31, 2004.
export function moonPhase(time: number) {
  const offset = time < 30 * 1440 + 120 ? 4 : 5;
  const days = epochDays + (time + offset * 60) / 1440;
  const t = days / 36525;
  // Approximate ecliptic longitudes in degrees, relative to J2000.
  // https://aa.usno.navy.mil/faq/sun_approx
  const anomaly = 357.529 + 0.98560028 * days;
  const sun = 280.459 + 0.98564736 * days + 1.915 * sinDeg(anomaly) + 0.020 * sinDeg(2 * anomaly);
  // Astronomical Almanac, https://ntrs.nasa.gov/citations/19890007522 (Appendix H)
  const moon = 218.32 + 481267.883 * t
    + 6.29 * sinDeg(134.9 + 477198.85 * t) - 1.27 * sinDeg(259.2 - 413335.38 * t)
    + 0.66 * sinDeg(235.7 + 890534.23 * t) + 0.21 * sinDeg(269.9 + 954397.7 * t)
    - 0.19 * sinDeg(357.5 + 35999.05 * t) - 0.11 * sinDeg(186.6 + 966404.05 * t);
  const turns = (moon - sun) / 360;
  return turns - Math.floor(turns);
}

// Times are relative to sunrise or sunset. The two ends of the ambient
// gradient describe the sunlit and shaded sides of the building.
interface Sky {
  sun: string;
  shade: string;
  glass: string;
  depth: number;
  beam: number;
  lamps: number;
}

const duskMinutes = 36;
const midnight: Sky = { sun: '#0a1030', shade: '#0a1030', glass: '#709bff', depth: 0.82, beam: 0, lamps: 1 };
const noon: Sky = { sun: '#fff5cb', shade: '#436ba0', glass: '#fff9d5', depth: 0.07, beam: 0.46, lamps: 0 };

function blend(a: Sky, b: Sky, t: number): Sky {
  return {
    sun: mix(a.sun, b.sun, t),
    shade: mix(a.shade, b.shade, t),
    glass: mix(a.glass, b.glass, t),
    depth: a.depth + (b.depth - a.depth) * t,
    beam: a.beam + (b.beam - a.beam) * t,
    lamps: a.lamps + (b.lamps - a.lamps) * t,
  };
}

const dawn: [number, Sky][] = [
  [-140, midnight],
  [-60, { sun: '#774c96', shade: '#122659', glass: '#b899ff', depth: 0.62, beam: 0, lamps: 1 }],
  [10, { sun: '#ff958e', shade: '#252d71', glass: '#ffb8a1', depth: 0.54, beam: 0.56, lamps: 0.58 }],
  [103, { sun: '#ffcf92', shade: '#46629c', glass: '#ffe2ae', depth: 0.28, beam: 0.83, lamps: 0 }],
  [230, noon],
];
const dusk: [number, Sky][] = [
  [-300, noon],
  [-145, { sun: '#ff971a', shade: '#562957', glass: '#ffb42f', depth: 0.43, beam: 0.94, lamps: 0 }],
  [-48, { sun: '#fb5824', shade: '#3a175a', glass: '#ff912b', depth: 0.56, beam: 1, lamps: 0.25 }],
  [5, { sun: '#bc3862', shade: '#322567', glass: '#ff857e', depth: 0.63, beam: 0.4, lamps: 0.68 }],
  [duskMinutes, { sun: '#553e60', shade: '#253158', glass: '#cbb2c3', depth: 0.64, beam: 0, lamps: 1 }],
];

function sample(keys: [number, Sky][], minute: number) {
  if (minute <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [end, b] = keys[i];
    if (minute > end) continue;
    const [start, a] = keys[i - 1];
    return blend(a, b, (minute - start) / (end - start));
  }
  return keys[keys.length - 1][1];
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

export function daylight(time: number) {
  const day = dayOf(time);
  const minute = minuteOfDay(time);
  // An artistic seasonal arc, shortest near the December solstice.
  const winter = Math.cos((day - 81) * Math.PI * 2 / 365);
  const rise = 372 + winter * 102;
  const set = 1128 - winter * 126;
  const mid = (rise + set) / 2;
  const base = minute < mid ? sample(dawn, minute - rise) : sample(dusk, minute - set);
  // Winter sunsets arrive early, but the glow still lasts through the dinner rush.
  const nightfall = clamp((minute - (19 * 60 + 15)) / 90);
  const blueHour = clamp((minute - set) / duskMinutes) * (1 - nightfall);
  const sky = nightfall ? blend(base, midnight, nightfall) : base;
  const direction = minute < rise ? -minute / rise : minute > set ? (1440 - minute) / (1440 - set) : (minute - mid) / ((set - rise) / 2);
  // Broad daylight outside peaks when the angled beams indoors are weakest.
  const altitude = Math.min(minute - rise, set - minute);
  const sunlight = clamp((altitude + 12) / 95);
  const skylight = clamp((altitude + 50) / 110);
  const stars = minute < mid ? sky.lamps * (1 - skylight) : nightfall;

  // Fluorescents come up as staff arrive and wind down during closing.
  // Late holiday shopping and an empty mall at noon have different lighting.
  const hours = mallHours(day);
  const start = hours && hours.open < 360 ? hours.open - 60 : 360;
  const power = hours ? clamp((minute - start) / 55) * clamp(1 - (minute - hours.close) / CLOSING_SPAN) : 0;
  return { ...sky, direction, power, sunlight, skylight, blueHour, stars };
}

export type Daylight = ReturnType<typeof daylight>;
