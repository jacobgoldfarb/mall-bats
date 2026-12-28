import { snapToPalette, type Img, type RGB } from './image';

function light(data: Uint8Array, i: number) {
  return (data[i] * 3 + data[i + 1] * 6 + data[i + 2]) / 10;
}

// Replace ink with a shade of the adjacent material. Always read the original
// pixels, and never sample a neighbouring animation cel.
export function selectiveInk(img: Img, palette: RGB[], frame?: number) {
  const { width, height, data } = img;
  const out = { width, height, data: new Uint8Array(data) };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!data[i + 3] || light(data, i) > 90) continue;
      const x0 = frame ? x - x % frame : 0;
      const y0 = frame ? y - y % frame : 0;
      const x1 = frame ? x0 + frame : width;
      const y1 = frame ? y0 + frame : height;
      const top = y === y0 || !data[i - width * 4 + 3], left = x === x0 || !data[i - 4 + 3];
      const bottom = y === y1 - 1 || !data[i + width * 4 + 3], right = x === x1 - 1 || !data[i + 4 + 3];
      const outer = top || left || right || bottom;
      // Leave facial features and large shadow planes intact.
      if (!outer && (frame || light(data, i) > 52)) continue;

      let r = 0, g = 0, b = 0, weight = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          if (x + dx < x0 || x + dx >= x1 || y + dy < y0 || y + dy >= y1) continue;
          const j = i + (dy * width + dx) * 4;
          if (!data[j + 3] || j === i) continue;
          const w = (Math.abs(dx) + Math.abs(dy) === 1 ? 6 : 1) * (light(data, j) > light(data, i) + 20 ? 3 : 1);
          r += data[j] * w;
          g += data[j + 1] * w;
          b += data[j + 2] * w;
          weight += w;
        }
      if (!weight) continue;
      const lift = (r * 3 + g * 6 + b) / (weight * 10) - light(data, i);
      if (lift < (outer ? 10 : 36)) continue;
      const strength = outer ? (top && !bottom ? 0.96 : left && !right && !bottom ? 0.88 : 0.74) : 0.43;
      for (const [channel, total] of [r, g, b].entries()) {
        out.data[i + channel] = Math.round(data[i + channel] * (1 - strength) + total * strength / weight);
      }
    }
  return snapToPalette(out, palette);
}
