import { REQUIRED_REAR, validateRear } from '../../art/rotations';
import type { PropEntry } from './build';
import { readImg } from './image';

// Regions that can move between successive poses, in the approved native canvases.
// Protect the ladder, end poster, foot of the mattress and both hammock supports.
type Region = [left: number, top: number, right: number, bottom: number];
const poses: { from: string; to: string; front: Region; rear: Region }[] = [
  { from: 'sleeping_bag', to: 'sleeping_bag.sleeper', front: [3, 0, 21, 15], rear: [22, 6, 42, 23] },
  { from: 'futon', to: 'futon.sleeper', front: [4, 1, 43, 26], rear: [6, 4, 41, 25] },
  { from: 'hammock', to: 'hammock.sleeper', front: [15, 16, 31, 28], rear: [15, 18, 35, 28] },
  { from: 'bunk', to: 'bunk.sleeper', front: [5, 21, 23, 34], rear: [26, 25, 42, 39] },
  { from: 'bunk.sleeper', to: 'bunk.sleeper2', front: [5, 3, 23, 16], rear: [26, 7, 42, 21] },
];

export function sharesBedFrame(id: string) {
  return poses.some(({ from, to }) => id === 'build.' + from || id === 'build.' + to);
}

function checkPose(dir: string, base: string, occupied: string, [left, top, right, bottom]: Region) {
  const a = readImg(dir + '/' + base);
  const b = readImg(dir + '/' + occupied);
  if (a.width !== b.width || a.height !== b.height) throw new Error(`${occupied} must match the dimensions of ${base}`);
  let changed = false;
  for (let i = 0; i < a.data.length; i += 4) {
    if (!a.data[i + 3] && !b.data[i + 3]) continue;
    if (a.data[i] === b.data[i] && a.data[i + 1] === b.data[i + 1] && a.data[i + 2] === b.data[i + 2] && a.data[i + 3] === b.data[i + 3])
      continue;
    const x = i / 4 % a.width;
    const y = Math.floor(i / 4 / a.width);
    if (x < left || x >= right || y < top || y >= bottom)
      throw new Error(`${occupied} changes the frame at (${x}, ${y}) compared with ${base}`);
    changed = true;
  }
  if (!changed) throw new Error(`${occupied} is identical to ${base}`);
}

export function checkFurniture(dir: string, props: Record<string, PropEntry[]>) {
  for (const id of REQUIRED_REAR) {
    if (!props[id]?.length) throw new Error(`${id} needs a selection with a rear view`);
    for (const entry of props[id]) validateRear(id, !!entry.rear);
  }
  for (const { from, to, front, rear } of poses) {
    const empty = props['build.' + from];
    const occupied = props['build.' + to];
    if (empty.length !== occupied.length) throw new Error(`${to} needs one pose per ${from} variant`);
    for (const [i, bed] of empty.entries()) {
      const pose = occupied[i];
      if (bed.base !== pose.base) throw new Error(`${pose.file} shifts the anchor of ${bed.file}`);
      checkPose(dir, bed.file, pose.file, front);
      checkPose(dir, bed.rear!, pose.rear!, rear);
    }
  }
}
