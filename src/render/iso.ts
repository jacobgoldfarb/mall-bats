export const TW = 64;
export const TH = 32;

export function isoX(x: number, y: number) {
  return ((x - y) * TW) / 2;
}

export function isoY(x: number, y: number, z = 0) {
  return ((x + y) * TH) / 2 - z;
}

export function screenToWorld(sx: number, sy: number) {
  const a = sx / (TW / 2);
  const b = sy / (TH / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export const MIN_ZOOM = 0.45, MAX_ZOOM = 2.6;

// One art pixel spans a whole number of backing pixels at each stop.
export function pixelZoom(zoom: number, density: number, step: -1 | 0 | 1 = 0) {
  const pixels = zoom * density;
  const next = step > 0 ? Math.floor(pixels + 1e-8) + 1 : step < 0 ? Math.ceil(pixels - 1e-8) - 1 : Math.round(pixels);
  const target = next / density;
  return target < MIN_ZOOM || target > MAX_ZOOM ? zoom : target;
}

export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (amt >= 0) {
    r += (255 - r) * amt;
    g += (255 - g) * amt;
    b += (255 - b) * amt;
  } else {
    r *= 1 + amt;
    g *= 1 + amt;
    b *= 1 + amt;
  }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function mix(a: string, b: string, t: number): string {
  const na = parseInt(a.slice(1), 16);
  const nb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((na >> s) & 255) * (1 - t) + ((nb >> s) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
