// At 8× a reply can arrive in under half a second. Hold one reply at most.
export class SpeechTrack<T extends object> {
  private current?: T;
  private waiting?: T;
  private untilMs = 0;

  read(line: T | undefined, nowMs: number) {
    if (this.current && nowMs < this.untilMs) {
      if (line && line !== this.current) this.waiting = line;
      return this.current;
    }
    const next = this.waiting ?? line;
    this.waiting = undefined;
    if (next !== this.current) this.untilMs = nowMs + 1800;
    this.current = next;
    return next;
  }
}

export interface Speech {
  x: number;
  y: number;
  text: string;
  tone?: 'alert' | 'info' | 'happy' | 'home';
  below?: string;
}

export interface SpeechBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

function priority(line: Speech) {
  if (line.tone === 'alert') return 4;
  if (line.tone === 'happy') return 3;
  if (line.tone === 'home') return 2;
  if (line.below) return 0;
  return line.tone === 'info' ? 1 : 0;
}

function wrap(text: string, measure: (text: string) => number) {
  if (measure(text) <= 130) return [text];
  const spaces = [...text.matchAll(/ /g)].map((m) => m.index);
  if (!spaces.length) return [text];
  const middle = text.length / 2;
  const split = spaces.reduce((a, b) => Math.abs(a - middle) < Math.abs(b - middle) ? a : b);
  return [text.slice(0, split), text.slice(split + 1)];
}

export function placeSpeech(lines: Speech[], measure: (text: string) => number, scale: number, occupied: SpeechBounds[]) {
  const placed = [];
  let muffled = false;
  for (const line of lines.sort((a, b) => priority(b) - priority(a))) {
    if (line.below && muffled) continue;
    const rows = wrap(line.text, measure);
    const width = Math.ceil(Math.max(...rows.map(measure), line.below ? measure(line.below) + 9 : 0)) + 12;
    const height = 6 + rows.length * 12 + (line.below ? 11 : 0);
    // Shift sideways before lifting the bubble. Keep the tail over its speaker.
    const shift = Math.max(0, width / 2 - 10);
    const offsets = [[0, 0], [shift, 0], [-shift, 0], [0, 15], [shift, 15], [-shift, 15]];
    if (line.below) offsets.push([0, -height - 32], [0, -height - 55]);
    for (const [index, [dx, lift]] of offsets.entries()) {
      const x = line.x + (dx - width / 2) * scale;
      const y = line.y - (lift + height + 6) * scale;
      const w = width * scale, h = height * scale;
      const blocked = occupied.some((b) => x < b.x + b.width + 2 && x + w + 2 > b.x && y < b.y + b.height + 2 && y + h + 2 > b.y);
      const urgent = line.tone === 'alert' || line.tone === 'happy';
      if (blocked && (!urgent || index < offsets.length - 1)) continue;
      occupied.push({ x, y, width: w, height: h });
      placed.push({ line, rows, x, y, width, height });
      if (line.below) muffled = true;
      break;
    }
  }
  return placed.reverse();
}
