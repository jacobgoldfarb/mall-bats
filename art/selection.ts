export type ArtPick = number | number[] | { pick: number | number[]; flip?: boolean };
export type Selections = Record<string, ArtPick>;

export function selection(value?: ArtPick | null) {
  if (value == null) return null;
  if (typeof value === 'number' || Array.isArray(value)) return { picks: [value].flat(), flip: false };
  return { picks: [value.pick].flat(), flip: !!value.flip };
}
