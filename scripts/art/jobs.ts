// Generates pixel art right-edge backdrops for each Job Board card with PixelLab's Pro image model.
// Candidates land in art/raw/job.<id>/. Each mood borrows an existing cutscene panel as its
// style reference so every job card matches the game's late-era SNES/GBA 2004 mall palette.
// `--build` copies the `job.<id>` picks in art/selections.json to src/assets/jobs/<id>.png.
//
//   bun scripts/art/jobs.ts --only fountain,busk --n 1
//   bun scripts/art/jobs.ts --missing --n 1
//   bun scripts/art/jobs.ts --build
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { api, balance, pool, waitJob } from './pixellab';

const SIZE = { width: 144, height: 80 };
const CUTSCENE_SIZE = { width: 400, height: 224 };

type Mood = 'day' | 'night' | 'ceiling';

const STYLE_IMG: Record<Mood, string> = {
  day: 'src/assets/cutscene/auction.png',
  night: 'src/assets/cutscene/lastnight.png',
  ceiling: 'src/assets/cutscene/midnight.png',
};

const SUFFIX: Record<Mood, string> = {
  day:
    'Crisp late-era SNES / GBA pixel art vignette, hand-placed pixels, medium shading, selective dark outlines, no text, no letters, no logos. Framed with the main subject on the right two-thirds and quieter open mall background on the left. Warm daytime 2004 Canadian shopping mall: teal and mauve trim, terrazzo floor, skylight daylight.',
  night:
    'Crisp late-era SNES / GBA pixel art vignette, hand-placed pixels, medium shading, selective dark outlines, no text, no letters, no logos. Framed with the main subject on the right two-thirds and darker shadowed background on the left. Empty after-hours 2004 Canadian shopping mall at night: deep indigo shadows, teal tiles, dim security lights and neon glow.',
  ceiling:
    'Crisp late-era SNES / GBA pixel art vignette, hand-placed pixels, medium shading, selective dark outlines, no text, no letters, no logos. Framed with the main subject on the right two-thirds and darker ceiling rafters on the left. Cozy secret squatter hideout inside a 2004 mall drop ceiling: plywood decking, metal ducts, extension cords, warm lamp glow.',
};

interface JobArtSpec {
  mood: Mood;
  prompt: string;
}

export const JOB_ART: Record<string, JobArtSpec> = {
  // Day shift jobs
  busk: {
    mood: 'day',
    prompt:
      'On the right side of a sunlit mall center court, an acoustic guitar propped next to an open worn guitar case holding a few crumpled dollar bills and coins, beside a potted fake palm and teal tiled fountain edge.',
  },
  samples: {
    mood: 'day',
    prompt:
      'On the right side of a bright mall food court counter, a silver serving tray piled high with glossy teriyaki chicken bites skewered on colorful toothpicks, next to a stack of little paper sample cups and a teal food court table.',
  },
  boundaries: {
    mood: 'day',
    prompt:
      'On the right side of a cozy 2004 mall bookstore corner, tall wooden shelves packed with colorful paperbacks, a stacked pile of thick repair manuals and sci-fi novels beside a steaming paper coffee cup on a carpet floor.',
  },
  returns: {
    mood: 'day',
    prompt:
      'On the right side of a department store customer service counter, a chunky beige 2004 cash register, a cardboard toaster box with a red tag, and a crisp stack of cash bills resting on the laminate counter.',
  },
  kiosk: {
    mood: 'day',
    prompt:
      'On the right side of a busy mall concourse, a bright teal-and-pink mall kiosk cart with a glass display case full of colorful 2004 flip-phone faceplates and dangling sparkly phone charms, plus a blue staff lanyard.',
  },
  popup: {
    mood: 'day',
    prompt:
      'On the right side of a festive holiday mall storefront, a pop-up holiday booth draped in red-and-gold tinsel garland, stacked gift boxes, shiny trinkets, and glowing fairy lights.',
  },
  doorbuster: {
    mood: 'day',
    prompt:
      'On the right side of a crowded mall entrance corridor, a folding camp chair and thermos set right in front of a closed metal department store security gate with eager early-morning shoppers queued behind a velvet rope.',
  },

  // Night shift mall jobs
  fountain: {
    mood: 'night',
    prompt:
      'On the right side of an empty dim mall center court at night, a turquoise-tiled wishing fountain glowing faintly under moonlight, with a shoelace tied to a horseshoe magnet dipping into the water surrounded by glinting quarters and loonies.',
  },
  dumpster: {
    mood: 'night',
    prompt:
      'On the right side of a dimly lit mall loading dock alley at night, an open green metal dumpster overflowing with white takeout boxes, food court bags, and a salvageable toaster wire sticking out under a single sodium lamp.',
  },
  vending: {
    mood: 'night',
    prompt:
      'On the right side of a quiet tile restroom hallway at night, a glowing backlit snack vending machine tilted slightly forward on its front feet, with chip bags and chocolate bars dangling near the pickup flap and loose coins on the floor.',
  },
  gary: {
    mood: 'night',
    prompt:
      'On the right side of a dimly lit mall security desk at night, a hot cardboard cup overflowing with golden french fries and gravy beside a navy security cap, a heavy metal flashlight, and a small glowing CRT monitor.',
  },
  arcade: {
    mood: 'night',
    prompt:
      'On the right side of a neon-lit closed mall arcade at night, a glowing magenta-and-cyan token change machine with a slightly pried bottom access panel and shiny brass arcade tokens spilling into the coin tray.',
  },
  radiohut: {
    mood: 'night',
    prompt:
      'On the right side of a darkened electronics store back room at night, metal wire shelves stacked with taped brown boxes, tangled coiled cables, circuit boards, Walkman headphones, and red clearance stickers in flashlight glow.',
  },
  stockroom: {
    mood: 'night',
    prompt:
      'On the right side of a shadowy mall back-of-house corridor at night, a crooked stack of overflowing cardboard shipping boxes revealing a dusty portable CD player, remote controls, and colorful bubble-wrapped electronics.',
  },
  pallets: {
    mood: 'night',
    prompt:
      'On the right side of a concrete mall receiving dock at night, wooden shipping pallets shrink-wrapped with busted boxed appliances, spare metal gears, and a yellow pallet jack parked beneath dim overhead strip lights.',
  },
  lostfound: {
    mood: 'night',
    prompt:
      'On the right side of a dark mall security office at night, an open metal storage bin labeled only with masking tape, overflowing with sunglasses, a shiny wristwatch, a purple Game Boy, a leather wallet, and keys beside security monitors.',
  },
  zalez: {
    mood: 'night',
    prompt:
      'On the right side of a sleek darkened jewelry store at night, a velvet-lined glass display case gleaming with diamond rings and gold necklaces while a knotted climbing rope dangles down from an open ceiling tile above, past a faint red laser beam.',
  },
  breakers: {
    mood: 'night',
    prompt:
      'On the right side of a dark concrete mall electrical room at night, a heavy industrial grey steel circuit breaker panel hanging open with rows of switches, a chunky red main lever, and tiny blue electrical sparks popping.',
  },
  score: {
    mood: 'night',
    prompt:
      'On the right side of a shadowy mall table at night, a folded mall floorplan map pinned with a glowing red pushpin, a blinking 2004 belt pager, a pair of walkie-talkies, and a flashlight beam highlighting a secret haul.',
  },

  // Both-shift ceiling home jobs
  tinker: {
    mood: 'ceiling',
    prompt:
      'On the right side of a cluttered plywood workbench in a mall drop ceiling, a glowing warm clip-on desk lamp illuminating a soldering iron, scattered screws, an open cassette player, duct tape, and neatly boxed refurbished gadgets.',
  },
  rig: {
    mood: 'ceiling',
    prompt:
      'On the right side of a dark drop-ceiling crawlspace, a glass-domed spinning electric utility meter wired into a tangle of orange extension cords, alligator clips, and blue wire nuts glowing faintly with a tiny spark.',
  },
  listings: {
    mood: 'ceiling',
    prompt:
      'On the right side of a plywood desk inside a mall drop ceiling, a chunky 2004 beige CRT computer monitor glowing bright green-and-blue, a white keyboard, a messy mouse pad, and a digital camera pointing at a boxed collectible.',
  },
};

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const rawDir = (id: string) => `art/raw/job.${id}`;
const existing = (id: string) => (existsSync(rawDir(id)) ? readdirSync(rawDir(id)).filter((f) => /^\d+\.png$/.test(f)).length : 0);
const picks =
  () => (existsSync('art/selections.json') ? (JSON.parse(readFileSync('art/selections.json', 'utf8')) as Record<string, unknown>) : {});
const b64 = (buf: Buffer) => ({ type: 'base64', base64: buf.toString('base64') });

async function generate(id: string, n: number) {
  const spec = JOB_ART[id];
  if (!spec) throw new Error(`Unknown job art id: ${id}`);
  const description = `${spec.prompt} ${SUFFIX[spec.mood]}`;
  const seed = Math.floor(Math.random() * 1e9);
  const stylePath = STYLE_IMG[spec.mood];
  const body: Record<string, unknown> = {
    description,
    image_size: SIZE,
    seed,
    no_background: false,
    style_image: {
      image: b64(readFileSync(stylePath)),
      size: CUTSCENE_SIZE,
      usage_description: 'Match this pixel size, outline, shading and 2004 mall colour palette.',
    },
    style_options: { color_palette: true, outline: true, detail: true, shading: true },
  };
  const job = await api.post<{ background_job_id: string }>('/generate-image-v2', body);
  const res = await waitJob(job.background_job_id);
  const first = ((res.images ?? []) as { base64?: string }[])[0];
  if (!first?.base64) throw new Error(`${id}: no image in ${JSON.stringify(res).slice(0, 300)}`);
  mkdirSync(rawDir(id), { recursive: true });
  writeFileSync(`${rawDir(id)}/${n}.png`, Buffer.from(first.base64.replace(/^data:image\/png;base64,/, ''), 'base64'));
  writeFileSync(`${rawDir(id)}/${n}.json`, JSON.stringify({ description, seed, size: SIZE, style: stylePath, mood: spec.mood }, null, 2));
  console.log(`job.${id}: candidate ${n}`);
}

function build() {
  const all = picks();
  mkdirSync('src/assets/jobs', { recursive: true });
  let count = 0;
  for (const id of Object.keys(JOB_ART)) {
    const pick = all[`job.${id}`];
    if (typeof pick !== 'number') {
      console.log(`job.${id}: no pick, skipped`);
      continue;
    }
    copyFileSync(`${rawDir(id)}/${pick}.png`, `src/assets/jobs/${id}.png`);
    console.log(`job.${id}: built from candidate ${pick}`);
    count++;
  }
  console.log(`Built ${count}/${Object.keys(JOB_ART).length} job backdrops into src/assets/jobs/`);
}

if (flag('build')) {
  build();
} else {
  const only = option('only')?.split(',') ?? Object.keys(JOB_ART);
  const targets = flag('missing') ? only.filter((id) => existing(id) === 0) : only;
  const n = Number(option('n') ?? 1);
  const concurrency = Number(option('concurrency') ?? 4);
  if (!targets.length) {
    console.log('Nothing to generate.');
    process.exit(0);
  }
  const before = (await balance()).subscription?.generations;
  console.log(`Generating ${targets.length} job backdrop(s) x${n} (${before} generations left)`);
  const tasks = targets.flatMap((id) => {
    const start = existing(id);
    return Array.from({ length: n }, (_, k) => ({ id, idx: start + k }));
  });
  await pool(tasks, concurrency, async ({ id, idx }) => {
    try {
      await generate(id, idx);
    } catch (e) {
      console.error(`job.${id} #${idx}: FAILED ${(e as Error).message}`);
    }
  });
  const after = (await balance()).subscription?.generations;
  console.log(`Done. Used ${before !== undefined && after !== undefined ? before - after : '?'} generations, ${after} left.`);
}
