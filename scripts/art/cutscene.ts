// Generates the ending cutscene panels with PixelLab's Pro image model.
// Candidates land in art/raw/cutscene.<id>/. Every panel after the first borrows
// the picked auction panel as its style image so the cutscene reads as one piece.
// `--build` copies the picks in art/selections.json to src/assets/cutscene/<id>.png.
//
//   bun scripts/art/cutscene.ts --only doors,sold --n 2
//   bun scripts/art/cutscene.ts --build
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { crop, encode, readImg } from './image';
import { api, balance, waitJob } from './pixellab';

const PANEL = { width: 400, height: 224 };

const SUFFIX =
  'Cinematic pixel art cutscene panel, late-era SNES / GBA adventure game, crisp hand-placed pixels, medium shading, selective dark outlines, no text, no letters, no logos. Northgate Mall, a dying 2004 Canadian shopping mall: teal and mauve, brass trim, terrazzo floor, fake palms.';

const CREW =
  'a ragtag crew of squatters: a drifter in a blue beanie, a grandma mall walker in a purple tracksuit and visor, a goth in all black, a skater in a red ball cap, an ex-mall Santa with a white beard, and an emo kid with side bangs';

interface Panel {
  prompt: string;
  /** Crop of the style panel to pass as a subject reference: [x, y, w, h, what it is]. */
  ref?: [number, number, number, number, string];
}

const PANELS: Record<string, Panel> = {
  auction: {
    prompt:
      "Wide shot of a shopping mall's center court turned into an auction room at noon. Rows of grey folding chairs face a wooden podium with an auctioneer in a brown suit. In the front row, a smug developer in a shiny grey pinstripe suit holds a bid paddle and rolled-up blueprints. Behind them a dry tiled fountain, potted fake palms and closed store gates. A scale model of condo towers sits on an easel. Drop ceiling of white acoustic tiles above.",
  },
  shoebox: {
    prompt:
      'Low angle looking up at the white acoustic drop ceiling above a mall auction. One ceiling tile has slid aside into darkness, and a battered cardboard shoebox is being lowered on an orange extension cord. Two pairs of eyes glint in the dark gap above. At the bottom of the frame, the backs of heads in folding chairs tilt up to look.',
  },
  count: {
    prompt:
      'Close-up of a folding table at an auction. An overflowing cardboard shoebox spills wet quarters, crumpled bills, rolled coins and printed receipts across the table, with a small puddle of fountain water under the coins. An auctioneer in a brown suit leans over it with reading glasses pushed up, counting, astonished.',
  },
  sold: {
    prompt:
      'Close-up of a smug real estate developer in a shiny grey pinstripe suit, his grin collapsing into shock in the front row of folding chairs. His rolled-up blueprints slip out from under his arm and his bid paddle droops. In the foreground a wooden gavel slams down on the podium with a burst of motion lines.',
    ref: [112, 118, 80, 106, 'This is the developer. Keep his face, hair and grey pinstripe suit.'],
  },
  cake: {
    prompt:
      'A smug real estate developer in a shiny grey pinstripe suit cuts a big white sheet cake decorated with little frosting condo towers, on a folding table at a mall auction. A lawyer in a dark suit claps beside him. Behind them the wooden podium, rows of empty grey folding chairs, a dry tiled fountain and a scale model of condo towers on an easel.',
    ref: [112, 118, 80, 106, 'This is the developer. Keep his face, hair and grey pinstripe suit.'],
  },
  doors: {
    prompt:
      `View from inside a shopping mall looking out through tall glass front doors into a bright snowy winter noon. ${CREW} walk out together into the daylight, seen from behind, long shadows on the terrazzo. A security guard in a navy uniform and cap holds one glass door open for them. Snowy parking lot outside.`,
  },
  midnight: {
    prompt:
      `A cozy secret hideout built inside a mall's drop ceiling at midnight on New Year's Eve. Plywood decking laid over ceiling tiles, extension cords, a glowing lava lamp, a futon, string lights, milk crates, a hot tub. ${CREW} raise paper cups and cheer. Through an open roof hatch above, fireworks burst over a snowy night sky.`,
  },
  lastnight: {
    prompt:
      `A dim makeshift hideout inside a mall's drop ceiling on New Year's Eve, packed up. Plywood floor, coiled extension cords, taped cardboard boxes. ${CREW} sit quietly in a row on the edge of the plywood with their backs to us, lit only by a single lava lamp. Through a gap in the ceiling tiles, the empty mall below. Melancholy, quiet.`,
  },
  evicted: {
    prompt:
      'A shopping mall concourse at 7 AM. Police officers and a maintenance man on a tall ladder pull down white drop ceiling tiles, revealing a hidden plywood hideout above: a futon, a glowing lava lamp, extension cords, a hot tub. Flashlight beams cut through falling dust. A bench and a fake palm below.',
  },
};

const STYLE_SOURCE = 'auction';

const args = process.argv.slice(2);
const option = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const rawDir = (id: string) => `art/raw/cutscene.${id}`;
const existing = (id: string) => (existsSync(rawDir(id)) ? readdirSync(rawDir(id)).filter((f) => /^\d+\.png$/.test(f)).length : 0);
const picks = () => JSON.parse(readFileSync('art/selections.json', 'utf8')) as Record<string, unknown>;

function stylePanel(): string | null {
  const pick = picks()[`cutscene.${STYLE_SOURCE}`];
  return typeof pick === 'number' ? `${rawDir(STYLE_SOURCE)}/${pick}.png` : null;
}

const b64 = (buf: Buffer) => ({ type: 'base64', base64: buf.toString('base64') });

async function generate(id: string, n: number) {
  const panel = PANELS[id];
  const description = `${panel.prompt} ${SUFFIX}`;
  const seed = Math.floor(Math.random() * 1e9);
  const style = id === STYLE_SOURCE ? null : stylePanel();
  const body: Record<string, unknown> = { description, image_size: PANEL, seed, no_background: false };
  if (style) {
    body.style_image = { image: b64(readFileSync(style)), size: PANEL,
      usage_description: 'Match this pixel size, outline, shading and colour palette.' };
    body.style_options = { color_palette: true, outline: true, detail: true, shading: true };
    if (panel.ref) {
      const [x, y, w, h, usage] = panel.ref;
      body.reference_images = [{ image: b64(encode(crop(readImg(style), x, y, w, h))), size: { width: w, height: h },
        usage_description: usage }];
    }
  }
  const job = await api.post<{ background_job_id: string }>('/generate-image-v2', body);
  const res = await waitJob(job.background_job_id);
  const first = ((res.images ?? []) as { base64?: string }[])[0];
  if (!first?.base64) throw new Error(`${id}: no image in ${JSON.stringify(res).slice(0, 300)}`);
  mkdirSync(rawDir(id), { recursive: true });
  writeFileSync(`${rawDir(id)}/${n}.png`, Buffer.from(first.base64.replace(/^data:image\/png;base64,/, ''), 'base64'));
  writeFileSync(`${rawDir(id)}/${n}.json`, JSON.stringify({ description, seed, size: PANEL, style, ref: panel.ref ?? null }, null, 2));
  console.log(`${id}: candidate ${n}`);
}

function build() {
  const all = picks();
  mkdirSync('src/assets/cutscene', { recursive: true });
  for (const id of Object.keys(PANELS)) {
    const pick = all[`cutscene.${id}`];
    if (typeof pick !== 'number') {
      console.log(`${id}: no pick, skipped`);
      continue;
    }
    copyFileSync(`${rawDir(id)}/${pick}.png`, `src/assets/cutscene/${id}.png`);
    console.log(`${id}: built from candidate ${pick}`);
  }
}

if (args.includes('--build')) build();
else {
  const only = option('only')?.split(',') ?? Object.keys(PANELS);
  const n = Number(option('n') ?? 2);
  console.log('generations left:', (await balance()).subscription?.generations);
  await Promise.all(
    only.flatMap((id) => {
      const start = existing(id);
      return Array.from({ length: n }, (_, k) => generate(id, start + k).catch((e) => console.error(`${id}: ${e.message}`)));
    }),
  );
  console.log('generations left:', (await balance()).subscription?.generations);
}
