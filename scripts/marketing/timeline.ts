import type { Sfx } from '../../src/game/ops';

export const BPM = 140;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;

export type CaptionStyle = 'slam' | 'tag' | 'pa' | 'log' | 'card' | 'logo' | 'end' | 'flash';

export interface Caption {
  at: number;
  dur?: number;
  style: CaptionStyle;
  text?: string;
  title?: string;
  art?: string;
  button?: string;
  from?: string;
}

export type Cue = Sfx | 'thunk' | 'tapestop' | 'breaker' | 'whoosh' | 'hit' | 'riser' | 'siren' | 'step' | 'zap' | 'stamp';

export interface ShotSpec {
  id: string;
  beats?: number;
  secs?: number;
  captions?: Caption[];
  cues?: [at: number, cue: Cue][];
}

const PRE: ShotSpec[] = [
  {
    id: 'open-wide',
    secs: 2.9,
    captions: [{ at: 0.3, dur: 2.5, style: 'tag', text: 'Northgate Mall · Fall 2004' }],
  },
  {
    id: 'open-foodcourt',
    secs: 2.7,
    captions: [{ at: 0.15, dur: 2.5, style: 'pa', text: 'Good morning, shoppers! Welcome to Northgate Mall, where the fun never ends.' }],
    cues: [[0.05, 'chime']],
  },
  {
    id: 'closing',
    secs: 2.4,
    captions: [{ at: 0.25, dur: 2.15, style: 'slam', text: 'The mall closes at 9.' }],
    cues: [
      [0.9, 'tapestop'],
      [1.55, 'breaker'],
    ],
  },
  {
    id: 'bats-out',
    secs: 2.2,
    captions: [{ at: 0.35, dur: 1.85, style: 'slam', text: "That's when the Bats come out." }],
    cues: [
      [0.15, 'climb'],
      [0.6, 'climb'],
      [1.05, 'climb'],
      [1.75, 'riser'],
    ],
  },
];

const POST: ShotSpec[] = [
  {
    id: 'reveal',
    beats: 8,
    captions: [
      { at: 0, dur: 0.08, style: 'flash' },
      { at: 0.5, dur: 7.5, style: 'slam', text: 'Build a kingdom|in the ceiling.' },
    ],
    cues: [[0, 'hit']],
  },
  {
    id: 'build',
    beats: 12,
    cues: [
      ...Array.from({ length: 14 }, (_, i) => [i * 0.25, 'click'] as [number, Cue]),
      ...[4, 4.67, 5.33, 6, 6.67, 7.33].map((b) => [b, 'zap'] as [number, Cue]),
      ...[8, 8.5, 9, 9.5, 10, 10.5].map((b) => [b, 'thunk'] as [number, Cue]),
      [11, 'hit'],
    ],
    captions: [
      { at: 0, dur: 8, style: 'slam', text: 'Lay plywood over the tiles.' },
      { at: 8, dur: 4, style: 'slam', text: 'Add a hot tub.' },
    ],
  },
  {
    id: 'worlds-1',
    beats: 8,
    captions: [
      { at: 0.25, dur: 3.75, style: 'slam', text: 'Friday at the food court.' },
      { at: 4, dur: 4, style: 'slam', text: 'Above the food court.' },
    ],
    cues: [[4, 'whoosh']],
  },
  { id: 'worlds-2', beats: 4, cues: [[2, 'whoosh']] },
  { id: 'worlds-3', beats: 4, cues: [[1, 'whoosh'], [2, 'whoosh'], [3, 'whoosh']] },
  {
    id: 'night-fountain',
    beats: 4,
    captions: [{ at: 0, dur: 4, style: 'slam', text: 'Come down after close.' }],
    cues: [[1.5, 'coin'], [3, 'coin']],
  },
  { id: 'night-vending', beats: 4, cues: [[1, 'thunk'], [2, 'thunk'], [3, 'cash']] },
  {
    id: 'night-fries',
    beats: 4,
    captions: [{ at: 0.5, dur: 3.5, style: 'slam', text: 'Leave Gary some fries.' }],
    cues: [[2, 'good']],
  },
  { id: 'night-stock', beats: 4, cues: [[2, 'coin']] },
  {
    id: 'chaos-spotted',
    beats: 4,
    captions: [{ at: 2, dur: 2, style: 'slam', text: "Don't get caught." }],
    cues: [[1, 'spotted'], [2, 'siren']],
  },
  { id: 'chaos-chase', beats: 5 },
  { id: 'chaos-escape', beats: 3, cues: [[1.1, 'climb'], [1.5, 'escape']] },
  {
    id: 'chaos-inspect',
    beats: 4,
    captions: [{ at: 0.5, dur: 3.5, style: 'slam', text: 'Hide the evidence.' }],
    cues: [[0, 'alert'], [2, 'alert']],
  },
  {
    id: 'chaos-raccoon',
    beats: 6,
    captions: [
      { at: 0, dur: 6, style: 'pa',
        text: 'Maintenance update: the noises in Galaxy were a RACCOON. Pest control has been notified. Carry on, shoppers.' },
      { at: 2, dur: 4, style: 'slam', text: 'It was raccoons.' },
    ],
    cues: [[0, 'chime'], [2, 'squeak']],
  },
  {
    id: 'gag-hotdog-card',
    beats: 3,
    captions: [{ at: 0, dur: 3, style: 'card', art: 'art.hotdog', title: 'The Hot Dog Suit',
      text: 'Someone threw a six-foot foam hot dog costume into the dumpster behind the Food Court. Kayla is already wearing it.',
      button: 'Wear it around the mall' }],
    cues: [[0, 'phone'], [2, 'click']],
  },
  {
    id: 'gag-hotdog',
    beats: 3,
    captions: [{ at: 0.25, dur: 2.75, style: 'log', text: 'Nobody recognizes a hot dog.' }],
    cues: [[0.5, 'cash']],
  },
  {
    id: 'gag-ferret-card',
    beats: 3,
    captions: [{ at: 0, dur: 3, style: 'card', art: 'art.ferret', title: 'A Ferret in the Ducts',
      text: 'He has stolen a spork, two AA batteries, and your left sock. He is staring at you. He is vibrating.',
      button: 'Keep him. His name is Bandit.' }],
    cues: [[0, 'phone'], [2, 'click']],
  },
  { id: 'gag-bandit', beats: 3, cues: [[0.5, 'squeak'], [2, 'squeak']] },
  {
    id: 'gag-furby-card',
    beats: 3,
    captions: [{ at: 0, dur: 3, style: 'card', art: 'art.furby', title: 'The Furby Knows',
      text: 'A Furby fell through a KB Toys vent. It will not stop talking. It has learned "Tyler."',
      button: 'Teach it to say "ceiling empty"' }],
    cues: [[0, 'phone'], [2, 'click']],
  },
  {
    id: 'gag-vent-card',
    beats: 3,
    captions: [{ at: 0, dur: 3, style: 'card', art: 'art.vent', title: 'The Ceiling Speaks',
      text: 'A kid playing the Halo 2 demo just asked the ceiling if it was God.', button: 'Speak as the Voice of the Ceiling' }],
    cues: [[0, 'phone'], [2, 'click']],
  },
  {
    id: 'stakes',
    beats: 8,
    captions: [
      { at: 0, dur: 4, style: 'card', art: '/marketing/art/developer.png', title: 'December 31, 2004',
        text: 'Northgate Mall goes to auction. The developer wants it for condos. The bulldozers come in March.', button: 'Outbid him' },
      { at: 4, dur: 4, style: 'slam', text: 'Buy the mall.' },
    ],
    cues: [[0, 'chime'], [2, 'click'], [4, 'coin'], [4.5, 'coin'], [5, 'coin'], [5.5, 'coin'], [6, 'stamp'], [6.5, 'riser']],
  },
  {
    id: 'logo',
    beats: 12,
    captions: [{ at: 0, dur: 12, style: 'logo' }],
    cues: [[0, 'hit']],
  },
];

const TAIL: ShotSpec[] = [
  {
    id: 'stinger-gary',
    secs: 3.2,
    captions: [{ at: 1.3, dur: 1.9, style: 'log', from: 'Gary', text: '"...did that ceiling just creak?"' }],
    cues: [
      [0.2, 'step'],
      [0.7, 'step'],
      [1.15, 'huh'],
    ],
  },
  { id: 'stinger-reveal', secs: 2.6, cues: [[1.6, 'squeak']] },
  { id: 'end', secs: 3.2, captions: [{ at: 0, dur: 3.2, style: 'end' }] },
];

export interface Shot extends ShotSpec {
  start: number;
  dur: number;
  unit: number;
}

function lay(specs: ShotSpec[], start: number): Shot[] {
  let t = start;
  return specs.map((spec) => {
    const unit = spec.beats !== undefined ? BEAT : 1;
    const dur = spec.beats !== undefined ? spec.beats * BEAT : spec.secs!;
    const shot = { ...spec, start: t, dur, unit };
    t += dur;
    return shot;
  });
}

const pre = lay(PRE, 0);
export const DROP = pre[pre.length - 1].start + pre[pre.length - 1].dur;
const post = lay(POST, DROP);
export const MUSIC_END = post[post.length - 1].start + post[post.length - 1].dur;
const tail = lay(TAIL, MUSIC_END);

export const TRAILER: Shot[] = [...pre, ...post, ...tail];
export const LOGO_AT = post.find((s) => s.id === 'logo')!.start;

export const SECTIONS = {
  reveal: post.find((s) => s.id === 'reveal')!.start,
  night: post.find((s) => s.id === 'night-fountain')!.start,
  chaos: post.find((s) => s.id === 'chaos-spotted')!.start,
  gags: post.find((s) => s.id === 'gag-hotdog-card')!.start,
  stakes: post.find((s) => s.id === 'stakes')!.start,
  logo: LOGO_AT,
};

export const CUTS: Record<string, Shot[]> = {
  trailer: TRAILER,
  cutaway: lay([{ id: 'cutaway', secs: 6 }], 0),
};

export const duration = (shots: Shot[]) => shots[shots.length - 1].start + shots[shots.length - 1].dur;

export function cuesOf(shots: Shot[]): { t: number; cue: Cue }[] {
  return shots.flatMap((s) => (s.cues ?? []).map(([at, cue]) => ({ t: s.start + at * s.unit, cue })));
}
