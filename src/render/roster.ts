import type { Crew } from '../game/state';
import { COSTUMES } from '../game/defs';

export const crewSprite = (c: Pick<Crew, 'archetype' | 'sprite' | 'costume'>) =>
  (c.costume && COSTUMES[c.costume.id].sprite) || c.sprite || `char.crew.${c.archetype}`;

export interface NameTag {
  label: string;
  selected: boolean;
  x: number;
  y: number;
  width: number;
  bed?: { top: number; bottom: number; width: number };
}

export const TAG_HEIGHT = 12;

// Reserve the selected Bat's spot first. Two Bats can share a bunk,
// but a longer stack would point at the next tile.
export function placeNameTags(tags: NameTag[]) {
  const visible: NameTag[] = [];
  const gap = 2;
  const row = TAG_HEIGHT + gap;
  const beds = tags.flatMap(({ x, bed }) => bed ? [{ x, ...bed }] : []);
  tags.sort((a, b) => Number(b.selected) - Number(a.selected) || a.y - b.y);
  for (const tag of tags) {
    // A label below a bed can land on the pillow in the next row.
    const free = (y: number) =>
      !visible.some((other) => Math.abs(y - other.y) < row && Math.abs(tag.x - other.x) < (tag.width + other.width) / 2 + gap)
      && !beds.some((bed) => y < bed.bottom && y + TAG_HEIGHT > bed.top && Math.abs(tag.x - bed.x) < (tag.width + bed.width) / 2);
    let y = tag.y;
    while (y <= tag.y + row && !free(y)) y++;
    if (y <= tag.y + row) visible.push({ ...tag, y });
    else if (tag.bed && free(tag.bed.top - row)) visible.push({ ...tag, y: tag.bed.top - row });
    else if (tag.selected) visible.push(tag);
  }
  return visible;
}
