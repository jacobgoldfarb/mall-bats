export interface NameTag {
  label: string;
  selected: boolean;
  x: number;
  y: number;
  width: number;
}

export const TAG_HEIGHT = 12;

// Reserve the selected Bat's spot first. Two Bats can share a bunk,
// but a longer stack would point at the next tile.
export function placeNameTags(tags: NameTag[]) {
  const visible: NameTag[] = [];
  const gap = 2;
  const row = TAG_HEIGHT + gap;
  tags.sort((a, b) => Number(b.selected) - Number(a.selected) || a.y - b.y);
  for (const tag of tags) {
    for (let y = tag.y; y <= tag.y + row; y++) {
      if (visible.some((other) => Math.abs(y - other.y) < row && Math.abs(tag.x - other.x) < (tag.width + other.width) / 2 + gap)) continue;
      visible.push({ ...tag, y });
      break;
    }
  }
  return visible;
}
