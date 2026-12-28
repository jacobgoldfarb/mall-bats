import { existsSync } from 'node:fs';
import { blank, blit, bounds, crop, readImg, type Img } from './image';
import { DIRECTIONS } from './pixellab';

// PixelLab centers each animation independently. Move each cycle as a unit to keep
// the intentional rise and fall between strides without a jump on entering motion.
export function finishCharacter(dir: string, sheet: Img, frame: number, footY: number, walk: number) {
  const output = blank(sheet.width, sheet.height);
  const path = `${dir}/retouch.png`;
  const retouch = existsSync(path) ? readImg(path) : null;
  if (retouch && (retouch.width !== sheet.width || retouch.height !== sheet.height)) {
    throw new Error(`${path} must match the built sheet, ${sheet.width}×${sheet.height}`);
  }
  DIRECTIONS.forEach((_, row) => {
    const poses = Array.from({ length: sheet.width / frame }, (_, col) => crop(sheet, col * frame, row * frame, frame, frame));
    const place = (cells: Img[], start: number) => {
      if (!cells.length) return;
      const boxes = cells.map((cell) => {
        const box = bounds(cell);
        if (!box) throw new Error(`${dir} empty character pose`);
        return box;
      });
      const lowest = Math.max(...boxes.map((b) => b.y + b.h));
      const dy = Math.max(footY - lowest, -Math.min(...boxes.map((b) => b.y)));
      cells.forEach((cell, i) => {
        const x = (start + i) * frame;
        const y = row * frame;
        // A nonempty retouch cel replaces the entire registered pose so a
        // pixel artist can change its silhouette without an eraser color.
        const edit = retouch && crop(retouch, x, y, frame, frame);
        if (edit && bounds(edit)) blit(output, edit, x, y);
        else blit(output, cell, x, y + dy);
      });
    };
    place(poses.slice(0, 1), 0);
    place(poses.slice(1, walk + 1), 1);
    place(poses.slice(1 + walk), 1 + walk);
  });
  sheet.data.set(output.data);
}
