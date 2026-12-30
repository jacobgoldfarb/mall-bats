import type { GameState } from './state';
import type { SpotId } from './layout';
import { MALL_SANTA } from './time';

export type BuildId =
  | 'deck'
  | 'carpet'
  | 'sleeping_bag'
  | 'crate'
  | 'cooler'
  | 'splice'
  | 'lamp'
  | 'hot_plate'
  | 'futon'
  | 'fridge'
  | 'foam'
  | 'fan'
  | 'crt'
  | 'tv'
  | 'rope'
  | 'lava_lamp'
  | 'workbench'
  | 'pc'
  | 'raccoon'
  | 'periscope'
  | 'bunk'
  | 'xmas'
  | 'heater'
  | 'scanner'
  | 'battery'
  | 'pod'
  | 'hammock'
  | 'arcade'
  | 'throne'
  | 'hot_tub'
  | 'asbestos'
  | 'siphon'
  | 'bean_bag'
  | 'card_table'
  | 'dartboard'
  | 'disco_ball'
  | 'ball_pit'
  | 'wet_floor'
  | 'tamagotchi'
  | 'hotdog'
  | 'portrait'
  | 'drip_bucket';

export type BuildCategory = 'structure' | 'living' | 'food' | 'stealth' | 'work';

export interface BuildDef {
  id: BuildId;
  name: string;
  lockedName?: string;
  category: BuildCategory;
  cost: number;
  parts?: number;
  level: number;
  arrival?: { day: number; hour: number };
  desc: string;
  flavor: string;
  power?: number;
  supply?: number;
  radius?: number;
  offGrid?: boolean;
  noise?: number;
  noiseWhen?: 'always' | 'use';
  smell?: number;
  comfort?: number;
  beds?: number;
  foodCap?: number;
  partsCap?: number;
  goodsCap?: number;
  insulation?: number;
  insulationRadius?: number;
  fanRadius?: number;
  light?: number;
  lightColor?: string;
  unique?: boolean;
  decoy?: boolean;
  drop?: boolean;
  periscope?: boolean;
  portable?: boolean;
  floor?: boolean;
  walkable?: boolean;
  seat?: boolean;
  lastsDays?: number;
  deterRadius?: number;
  deterUses?: number;
  hangout?: string;
  racket?: boolean;
  sabotage?: boolean;
  gift?: boolean;
}

const BUILDS_AS_WRITTEN: BuildDef[] = [
  { id: 'carpet', name: 'Carpeted Deck', category: 'structure', cost: 19, level: 2, desc: '35% quieter.',
    flavor: 'The cinema had three rolls left.' },
  { id: 'deck', name: 'Plywood Deck', category: 'structure', cost: 6, level: 1, desc: 'Supports gear and gives Bats a path.',
    flavor: 'Ceiling tiles hold four pounds. Plywood holds you.' },
  { id: 'sleeping_bag', name: 'Sleeping Bag', category: 'living', cost: 15, level: 1, portable: true, beds: 1, comfort: 1,
    desc: 'Sleeps one.', flavor: 'Smells like a sleepover from 1997.' },
  { id: 'crate', name: 'Milk Crate Stash', category: 'living', cost: 20, level: 1, portable: true, partsCap: 75, goodsCap: 40,
    desc: '+75 parts, +40 goods storage. Blocks Dale’s flashlight.', flavor: 'Property of Northgate Dairy. Allegedly.' },
  { id: 'cooler', name: 'Igloo Cooler', category: 'food', cost: 18, level: 2, portable: true, foodCap: 20,
    desc: '+20 food storage. Food still spoils.', flavor: 'Refilled nightly with food court ice.' },
  { id: 'splice', name: 'Power Splice', category: 'structure', cost: 25, parts: 5, level: 1, walkable: true, supply: 120, radius: 5,
    desc: 'Steal up to 120W. The room below gets the bill.', flavor: 'A wire nut and a prayer.' },
  { id: 'lamp', name: 'Desk Lamp', category: 'living', cost: 15, level: 1, portable: true, power: 5, comfort: 1, light: 3.2,
    lightColor: '255,214,150', desc: 'Lifts crew Mood.', flavor: 'Someone scratched their initials into the base.' },
  { id: 'hot_plate', name: 'Hot Plate', category: 'food', cost: 85, parts: 5, level: 2, portable: true, power: 40, smell: 5,
    noiseWhen: 'use', desc: 'Hot meals lift Mood. Strong smell.', flavor: 'Ramen tonight. Ramen every night.' },

  { id: 'futon', name: 'Futon', category: 'living', cost: 180, level: 4, beds: 1, comfort: 3, desc: 'Sleeps one.',
    flavor: 'Liberated from a dorm room clearance.' },
  { id: 'fridge', name: 'Mini-Fridge', category: 'food', cost: 250, parts: 15, level: 3, power: 20, foodCap: 60,
    desc: '+60 food storage. Nothing spoils.', flavor: 'Still has a Dave Matthews Band sticker.' },
  { id: 'foam', name: 'Egg-Crate Foam', category: 'stealth', cost: 35, level: 2, portable: true, walkable: true, insulation: 0.5,
    insulationRadius: 1, desc: 'Muffles nearby noise.', flavor: 'Still smells like the drummer’s basement.' },
  { id: 'fan', name: 'Box Fan', category: 'stealth', cost: 60, parts: 10, level: 3, portable: true, power: 8, noise: 0.15,
    noiseWhen: 'always', fanRadius: 2, desc: 'Clears nearby smells. Hums.', flavor: 'Blows the evidence toward NY Fries.' },
  { id: 'crt', name: 'CRT TV', category: 'living', cost: 250, parts: 5, level: 4, power: 35, comfort: 3, noise: 1.3, noiseWhen: 'use',
    light: 2.4, lightColor: '120,170,255', hangout: 'Watching TV', desc: 'Lifts crew Mood. Noisy.',
    flavor: 'Channel 3 comes in if you hold the antenna.' },
  { id: 'tv', name: 'CRT TV + PS2', category: 'living', cost: 550, parts: 15, level: 5, power: 35, comfort: 6, noise: 2.6, noiseWhen: 'use',
    light: 2.4, lightColor: '120,170,255', hangout: 'Playing Vice City', desc: 'Lifts crew Mood. Loud.',
    flavor: 'Vice City, volume down. Mostly.' },
  { id: 'rope', name: 'Rope Drop', category: 'structure', cost: 30, level: 2, drop: true,
    desc: 'A shortcut down into the store below. The loose tile gets noticed.', flavor: 'Mind the gap.' },
  { id: 'lava_lamp', name: 'Lava Lamp', category: 'living', cost: 75, parts: 5, level: 3, portable: true, power: 4, comfort: 2, light: 2.2,
    lightColor: '255,90,200', hangout: 'Staring at the lava lamp', desc: 'Lifts crew Mood.',
    flavor: "Spencer's floor model. It wasn't going to buy itself." },

  { id: 'workbench', name: 'Workbench', category: 'work', cost: 300, parts: 20, level: 4, power: 30, noise: 3.4, noiseWhen: 'use', light: 2,
    lightColor: '255,240,200', desc: 'Turns Parts into Goods. Loud.', flavor: 'Refurbished means it worked once.' },
  { id: 'siphon', name: 'Coin Siphon', category: 'work', cost: 450, parts: 25, level: 7, power: 10, racket: true,
    desc: 'Skims open registers below. Can jam.', flavor: 'Every till in Northgate comes up a little short. Nobody can prove why.' },
  { id: 'pc', name: 'Beige Box PC', category: 'work', cost: 950, parts: 30, level: 7, power: 50, unique: true, light: 1.6,
    lightColor: '140,255,190', desc: 'Sells goods on eBay while you sleep.', flavor: 'The fan sounds like a dial-up handshake.' },
  { id: 'raccoon', name: 'Taxidermy Raccoon', category: 'stealth', cost: 60, level: 5, decoy: true,
    desc: 'Distracts Dale or Pest Control once.', flavor: 'One glass eye. One shirt button.' },
  { id: 'asbestos', name: 'Asbestos Warning Sign', category: 'stealth', cost: 240, level: 5, deterRadius: 3, deterUses: 2,
    desc: 'Turns back Dale, Pest Control or the electrician.', flavor: "Laminated at Kinko's." },
  { id: 'wet_floor', name: 'Wet Floor Sign', category: 'stealth', cost: 40, level: 5, floor: true, lastsDays: 3,
    desc: 'Patrols avoid it for three days.', flavor: 'CUIDADO. PISO MOJADO.' },
  { id: 'tamagotchi', name: 'Beeping Tamagotchi', category: 'stealth', cost: 50, level: 6, floor: true,
    desc: 'Lures a guard once at night.', flavor: 'Gary named his Kevin.' },
  { id: 'periscope', name: 'Periscope', category: 'stealth', cost: 500, parts: 15, level: 5, periscope: true,
    desc: 'Makes Bats below harder to spot at night.', flavor: 'Two bus mirrors bolted to a dryer vent.' },
  { id: 'drip_bucket', name: 'Leaky Bucket', category: 'stealth', cost: 125, parts: 10, level: 7, sabotage: true, noise: 1.0,
    noiseWhen: 'always', desc: 'Draws complaints. Can drive tenants out. The bucket goes with them.',
    flavor: 'Earl patched the hole. You peeled off the tape.' },
  { id: 'bunk', name: 'Bunk Bed', category: 'living', cost: 425, parts: 10, level: 6, beds: 2, comfort: 2, desc: 'Sleeps two.',
    flavor: 'Top bunk is a privilege.' },
  { id: 'xmas', name: 'String Lights', category: 'living', cost: 25, parts: 5, level: 1, arrival: MALL_SANTA, portable: true, power: 6,
    comfort: 2, light: 2.8, lightColor: '255,120,120', desc: 'Lifts crew Mood.',
    flavor: 'Left up since December 2002. Most of the bulbs still work.' },

  { id: 'heater', name: 'Space Heater', category: 'living', cost: 175, parts: 10, level: 6, portable: true, power: 45, light: 1.6,
    lightColor: '255,110,40', desc: 'Keeps the crew warm in winter.', flavor: 'The ducts get cold in winter.' },
  { id: 'scanner', name: 'Radio Scanner', category: 'stealth', cost: 1100, parts: 25, level: 6, portable: true, power: 10, unique: true,
    desc: 'Listen in on mall staff. Draw less Suspicion.', flavor: 'Three frequencies on a strip of masking tape.' },
  { id: 'battery', name: 'Car Battery Bank', category: 'structure', cost: 1000, parts: 40, level: 8, supply: 200, radius: 6, offGrid: true,
    desc: 'Powers 200W. No store gets the bill.', flavor: 'Six Die-Hards and an inverter from The Source.' },
  { id: 'pod', name: 'Acoustic Panels', category: 'stealth', cost: 850, parts: 45, level: 8, insulation: 0.85, insulationRadius: 2,
    desc: 'Block most noise within two tiles.', flavor: 'The fitting rooms are short two doors.' },

  { id: 'hammock', name: 'Duct Hammock', category: 'living', cost: 650, level: 9, beds: 1, comfort: 4,
    desc: 'Sleeps one. The crew’s favourite bed.', flavor: 'Strung between two ducts like a king.' },
  { id: 'arcade', name: 'Arcade Cabinet', category: 'living', cost: 1600, parts: 70, level: 9, power: 60, comfort: 9, noise: 3,
    noiseWhen: 'use', light: 2.6, lightColor: '255,60,220', hangout: 'Going for the Galaga high score',
    desc: 'Lifts crew Mood. Sharpens Handy while hanging out. Loud.', flavor: 'Galaxy "lost" a Galaga.' },
  { id: 'bean_bag', name: 'Bean Bag', category: 'living', cost: 60, level: 3, seat: true, portable: true, comfort: 2,
    hangout: 'Sinking into the bean bag', desc: 'Lifts crew Mood.', flavor: 'Filled with mystery beads. Some of them are Skittles.' },
  { id: 'card_table', name: 'Card Table', category: 'living', cost: 55, level: 4, portable: true, comfort: 1,
    hangout: 'Heading to the card table', desc: 'Lifts crew Mood.', flavor: 'One leg is a stack of Yellow Pages.' },
  { id: 'dartboard', name: 'Dartboard', category: 'living', cost: 125, level: 7, comfort: 2, noise: 1.2, noiseWhen: 'use',
    hangout: "Throwing darts at the developer's headshot", desc: 'Lifts crew Mood. Noisy during games.',
    flavor: "The developer's face is pinned to the bullseye." },
  { id: 'disco_ball', name: 'Disco Ball', category: 'living', cost: 450, parts: 10, level: 8, power: 10, comfort: 4, light: 3,
    lightColor: '210,225,255', hangout: 'Practicing the Cha-Cha Slide', desc: 'Lifts crew Mood.',
    flavor: "Rescued from the Spencer's clearance bin. Still spins." },
  { id: 'ball_pit', name: 'Ball Pit', category: 'living', cost: 950, parts: 50, level: 9, seat: true, comfort: 7, noise: 1.5,
    noiseWhen: 'use', hangout: 'Swimming in the ball pit', desc: 'Lifts crew Mood. Helps Bats lay low. Rustles.',
    flavor: 'Galaxy condemned it. Galaxy was right.' },
  { id: 'throne', name: 'The Throne', category: 'living', cost: 2500, parts: 100, level: 8, seat: true, power: 30, comfort: 16,
    unique: true, light: 3, lightColor: '255,215,90', hangout: 'Sitting on the throne', desc: 'Lifts crew Mood. Every Bat works sharper.',
    flavor: 'A Sharper Image massage chair. It hums.' },
  {
    id: 'hot_tub',
    name: 'Hot Tub',
    lockedName: '?????',
    category: 'living',
    cost: 3000,
    parts: 85,
    level: 10,
    seat: true,
    power: 80,
    comfort: 10,
    smell: 0.66,
    noise: 1.2,
    noiseWhen: 'use',
    light: 2.4,
    lightColor: '43,255,240',
    hangout: 'Soaking in the hot tub',
    desc: 'Noisy jets. Smells of chlorine even between dips.',
    flavor: "Sears' display model. Filled one bucket at a time from the janitor's sink.",
  },

  { id: 'portrait', name: 'Employee of the Month', category: 'living', cost: 0, level: 1, gift: true, unique: true, portable: true,
    comfort: 3, desc: 'A framed portrait.', flavor: 'Department left blank.' },
  { id: 'hotdog', name: 'The Hot Dog', category: 'living', cost: 0, level: 1, gift: true, unique: true, comfort: 3,
    desc: 'Lifts crew Mood. The crew salutes it before bed.',
    flavor: 'Six feet of foam from the Food Court dumpster. It watches over us.' },
];

export const BUILDS: BuildDef[] = [...BUILDS_AS_WRITTEN].sort((a, b) => a.level - b.level);

export const BUILD: Record<BuildId, BuildDef> = Object.fromEntries(BUILDS.map((b) => [b.id, b])) as Record<BuildId, BuildDef>;

export const CARPETS = [
  { name: 'Burgundy', color: '#984458' },
  { name: 'Dusty blue', color: '#527595' },
  { name: 'Olive', color: '#7d844c' },
];
export const canRotate = (type: BuildId) => BUILD[type].category !== 'structure';

// Clockwise quarter turns from the catalogue view. Some props start facing
// down-right, so their old horizontal mirror is one turn away instead of three.
export type Rotation = 0 | 1 | 2 | 3;
const clockwise = [1, 2, 3, 0] as const;
export const nextRotation = (rotation: Rotation) => clockwise[rotation];
export const validRotation = (n: number): n is Rotation => Number.isInteger(n) && n >= 0 && n < 4;
const facesRight = new Set<BuildId>([
  'sleeping_bag',
  'cooler',
  'foam',
  'pod',
  'fridge',
  'crt',
  'tv',
  'workbench',
  'siphon',
  'raccoon',
  'wet_floor',
  'asbestos',
  'bunk',
  'scanner',
  'hammock',
  'bean_bag',
  'disco_ball',
  'drip_bucket',
]);
export const mirroredRotation = (type: BuildId) => facesRight.has(type) ? 1 : 3;

export type JobId =
  | 'rest'
  | 'busk'
  | 'samples'
  | 'returns'
  | 'kiosk'
  | 'popup'
  | 'boundaries'
  | 'fountain'
  | 'dumpster'
  | 'vending'
  | 'arcade'
  | 'radiohut'
  | 'pallets'
  | 'lostfound'
  | 'gary'
  | 'stockroom'
  | 'tinker'
  | 'listings'
  | 'rig'
  | 'zalez'
  | 'doorbuster'
  | 'breakers'
  | 'score';

export type Stat = 'stealth' | 'charm' | 'handy';

export interface JobDef {
  id: JobId;
  name: string;
  shift: 'day' | 'night' | 'both';
  spot?: SpotId;
  home?: BuildId[];
  only?: [month: number, day: number];
  level: number;
  stat: Stat;
  cycle: number;
  heatPerHour?: [number, number, number];
  heatPerRefund?: [number, number, number];
  coolingPerHour?: number;
  desc: string;
  yields: string;
  risk: 'none' | 'low' | 'medium' | 'high';
}

export const JOBS: JobDef[] = [
  { id: 'rest', name: 'Rest', shift: 'both', level: 1, stat: 'stealth', cycle: 60, desc: 'Sleep, eat, hang out.', yields: 'Energy',
    risk: 'none' },
  { id: 'busk', name: 'Busk at Center Court', shift: 'day', spot: 'busk', level: 1, stat: 'charm', cycle: 30, heatPerHour: [0.7, 1.4, 2.3],
    desc: 'Acoustic Yellowcard covers by the fountain. Pays better when the mall is busy.', yields: '$', risk: 'low' },
  { id: 'samples', name: 'Sample Hunter', shift: 'day', spot: 'samples', level: 1, stat: 'charm', cycle: 30, heatPerHour: [2.5, 5, 8],
    desc: 'Tan Tan Wok hands out chicken on toothpicks. Take one. Take forty.', yields: 'Food', risk: 'low' },
  { id: 'boundaries', name: 'Read at Coles', shift: 'day', spot: 'boundaries', level: 2, stat: 'charm', cycle: 60,
    desc: 'Leaf through the repair manuals at Coles.', yields: 'Skill practice', risk: 'none' },
  { id: 'returns', name: 'Sears Returns', shift: 'day', spot: 'returns', level: 3, stat: 'charm', cycle: 60, heatPerHour: [0.5, 0.8, 1.2],
    heatPerRefund: [5, 7, 9], desc: '"I lost the receipt." The clerk has heard it before.', yields: 'Goods → $$', risk: 'medium' },
  { id: 'kiosk', name: 'Work the Kiosk', shift: 'day', spot: 'kiosk', level: 6, stat: 'charm', cycle: 45, coolingPerHour: 0.6,
    desc: 'Sell phone charms on the concourse.', yields: 'Goods → $', risk: 'none' },
  { id: 'popup', name: 'Staff the Pop-Up', shift: 'day', level: 9, stat: 'charm', cycle: 40, coolingPerHour: 0.8,
    desc: 'Sell goods at holiday markups.', yields: 'Goods → $$', risk: 'none' },
  { id: 'fountain', name: 'Fountain Fishing', shift: 'night', spot: 'fountain', level: 1, stat: 'handy', cycle: 15,
    desc: 'A magnet on a shoelace. Every wish has a price, and the price is about 11 cents.', yields: '$', risk: 'low' },
  { id: 'dumpster', name: 'Dumpster Dive', shift: 'night', spot: 'dumpster', level: 1, stat: 'handy', cycle: 20,
    desc: 'Food court leftovers hit the dock dumpsters after close.', yields: 'Food, sometimes parts', risk: 'low' },
  { id: 'vending', name: 'Vending Jiggle', shift: 'night', spot: 'vending', level: 2, stat: 'handy', cycle: 30,
    desc: 'The machine in the restroom hall gives up if you rock it right.', yields: 'Food, $', risk: 'low' },
  { id: 'gary', name: 'Leave Gary NY Fries', shift: 'night', spot: 'gary', level: 2, stat: 'charm', cycle: 30,
    desc: 'Gary eats alone in the Security Office.', yields: "Gary's goodwill", risk: 'medium' },
  { id: 'arcade', name: 'Token Shake', shift: 'night', spot: 'arcade', level: 4, stat: 'handy', cycle: 20,
    desc: "Galaxy's token machine has a loose panel. Galaxy counts its tokens.", yields: '$$', risk: 'medium' },
  { id: 'radiohut', name: 'The Source Salvage', shift: 'night', spot: 'radiohut', level: 5, stat: 'stealth', cycle: 30,
    desc: 'The back room is full of boxed returns marked DEFECTIVE. The Source counts its stock.', yields: 'Parts, goods', risk: 'medium' },
  { id: 'stockroom', name: 'Stockroom Pilfer', shift: 'night', spot: 'stockroom', level: 3, stat: 'stealth', cycle: 25,
    desc: 'Lift boxed goods. Inventory counts give you away.', yields: 'Goods', risk: 'low' },
  { id: 'pallets', name: 'Dock Pallets', shift: 'night', spot: 'pallets', level: 4, stat: 'handy', cycle: 25,
    desc: 'Return-to-vendor pallets from Zellers. Nobody inventories broken stuff.', yields: 'Parts', risk: 'low' },
  { id: 'lostfound', name: 'Lost & Found Raid', shift: 'night', spot: 'lostfound', level: 7, stat: 'stealth', cycle: 45,
    desc: 'Inside the Security Office. While Gary is out on patrol.', yields: 'Goods, $, parts', risk: 'high' },
  { id: 'zalez', name: 'The Charm Job', shift: 'night', spot: 'zalez', level: 9, stat: 'stealth', cycle: 60,
    desc: 'The diamonds are still in the display case. Motion sensors cover the floor.', yields: '$$$$', risk: 'high' },
  { id: 'breakers', name: 'Trip the Breakers', shift: 'night', spot: 'breakers', level: 8, stat: 'handy', cycle: 45,
    desc: 'Cuts power to cameras, Charm sensors and splices.', yields: 'Blackout', risk: 'high' },
  { id: 'score', name: "Tonight's Score", shift: 'night', level: 3, stat: 'stealth', cycle: 35, desc: 'Follow the Hot Tip before 6 AM.',
    yields: 'Hot tip haul', risk: 'high' },
  { id: 'doorbuster', name: 'Hold a Spot in Line', shift: 'day', spot: 'doorbuster', only: [11, 26], level: 1, stat: 'charm', cycle: 20,
    desc: 'Shoppers pay cash to skip the Zellers doorbuster line.', yields: '$$', risk: 'low' },
  { id: 'tinker', name: 'Tinker at Workbench', shift: 'both', home: ['workbench'], level: 4, stat: 'handy', cycle: 75,
    desc: 'Loud enough to hear downstairs.', yields: 'Parts → Goods', risk: 'none' },
  { id: 'rig', name: 'Rig the Meters', shift: 'both', home: ['splice'], level: 5, stat: 'handy', cycle: 45,
    desc: 'Fiddle with your hottest splice so the meter downstairs reads low.', yields: 'Smaller power bill', risk: 'none' },
  { id: 'listings', name: 'Sell on eBay', shift: 'both', home: ['pc'], level: 7, stat: 'charm', cycle: 45,
    desc: 'Write hype listings by hand. Sells faster and for more than auto-list.', yields: 'Goods → $', risk: 'none' },
];

export const isHomeJob = (job: JobId) => !!JOB[job].home;
export const isTipJob = (job: JobId) => job === 'score' || job === 'zalez';

export const JOB: Record<JobId, JobDef> = Object.fromEntries(JOBS.map((j) => [j.id, j])) as Record<JobId, JobDef>;

export type TraitId =
  | 'quick'
  | 'loud'
  | 'nightowl'
  | 'earlybird'
  | 'returnspro'
  | 'gearhead'
  | 'performer'
  | 'salesman'
  | 'invisible'
  | 'snorer'
  | 'jolly'
  | 'routes'
  | 'lightsleeper'
  | 'glutton'
  | 'neat';

export const TRAITS: Record<TraitId, { name: string; desc: string; good: boolean }> = {
  quick: { name: 'Quick', desc: 'Moves 25% faster.', good: true },
  loud: { name: 'Loud', desc: 'Footsteps make double noise.', good: false },
  nightowl: { name: 'Night Owl', desc: 'Tires 40% slower at night.', good: true },
  earlybird: { name: 'Early Bird', desc: 'Tires 40% slower by day.', good: true },
  returnspro: { name: 'Returns Pro', desc: '+40% from returns, stays under the radar.', good: true },
  gearhead: { name: 'Gearhead', desc: 'Tinkers 50% faster.', good: true },
  performer: { name: 'Performer', desc: 'Busking earns 60% more.', good: true },
  salesman: { name: 'Salesman', desc: 'Kiosk and pop-up sales +50%.', good: true },
  invisible: { name: 'Invisible by Day', desc: 'Nobody suspects a mall walker. Day jobs barely get noticed.', good: true },
  snorer: { name: 'Snorer', desc: 'Makes noise while sleeping.', good: false },
  jolly: { name: 'Jolly', desc: 'Cheers up the crew.', good: true },
  routes: { name: 'Knows the Routes', desc: 'Whole crew is 15% harder to spot.', good: true },
  lightsleeper: { name: 'Light Sleeper', desc: 'Recovers energy 30% faster.', good: true },
  glutton: { name: 'Glutton', desc: 'Eats 1.5 portions at every meal.', good: false },
  neat: { name: 'Neat Freak', desc: 'Cooking makes half the smell.', good: true },
};

// Each recruit has one authored portrait and walking sprite. Choose the name
// from the same character definition, including for scripted arrivals.
const guys = [
  'Tyler',
  'Josh',
  'Brandon',
  'Cody',
  'Shmuel',
  'Travis',
  'Kyle',
  'Justin',
  'Zach',
  'Derek',
  'Shane',
  'Chad',
  'Trevor',
  'Marcus',
  'Jared',
  'Jordan',
  'Corey',
  'Devon',
];
const girls = [
  'Brittany',
  'Kayla',
  'Ashley',
  'Amber',
  'Tiffany',
  'Megan',
  'Courtney',
  'Chelsea',
  'Crystal',
  'Heather',
  'Danielle',
  'Lindsay',
  'Misty',
  'Jenna',
  'Alyssa',
  'Raven',
  'Destiny',
  'Kelsey',
  'Sabrina',
];
const neutral = ['Jordan', 'Corey', 'Devon', 'Alex', 'Casey', 'Jamie', 'Riley', 'Sam', 'Taylor'];

export interface Archetype {
  names: readonly string[];
  id: string;
  title: string;
  stealth: number;
  charm: number;
  handy: number;
  traits: TraitId[];
  bios: string[];
  look: { hat?: string; top: string[]; hair: string[] };
}

export const GARY_STEALTH = 6;

export const ARCHETYPES: Archetype[] = [
  { id: 'drifter', names: neutral, title: 'Evicted Drifter', stealth: 3, charm: 3, handy: 3, traits: [],
    bios: ['Got evicted on a Tuesday. Found the ladder on a Friday.'], look: { hat: 'beanie', top: ['#3a6ac8'], hair: ['#3a2a1a'] } },
  { id: 'mallrat', names: guys, title: 'Mall Rat', stealth: 4, charm: 3, handy: 1, traits: ['quick'],
    bios: ['Has spent every Saturday at Northgate Mall since 1999.', 'Knows every bench by name.'],
    look: { hat: 'trucker', top: ['#ff8fb8', '#8fd0ff', '#b0ff8f'], hair: ['#e8c87a', '#3a2a1a', '#7a4a2a'] } },
  { id: 'goth', names: girls, title: 'West 49 Dropout', stealth: 5, charm: 1, handy: 2, traits: ['nightowl'],
    bios: ['Quit West 49 after the manager played Hilary Duff.', 'Wears black. Blends into the dark.'],
    look: { top: ['#1a1a1a', '#2a0a1a'], hair: ['#111', '#4a0a3a', '#1a1a3a'] } },
  { id: 'searz', names: guys, title: 'Laid-off Sears Clerk', stealth: 2, charm: 3, handy: 4, traits: ['returnspro'],
    bios: ['Twenty-two years in Hardware. Downsized by a consultant.', 'Still has the employee discount card.'],
    look: { top: ['#1c4fa0'], hair: ['#888', '#5a4a3a'] } },
  { id: 'skater', names: guys, title: 'Skater Punk', stealth: 3, charm: 2, handy: 2, traits: ['quick', 'loud'],
    bios: ['Banned from the parking lot. Not from the ceiling.', 'Can kickflip. Cannot whisper.'],
    look: { hat: 'cap', top: ['#c84b3a', '#3a8a5a', '#e8c33a'], hair: ['#3a2a1a', '#e8c87a'] } },
  { id: 'techie', names: guys, title: 'Ex-Source Tech', stealth: 2, charm: 1, handy: 5, traits: ['gearhead'],
    bios: ['The back room was all returns marked DEFECTIVE.', 'Can fix anything with a soldering iron and spite.'],
    look: { top: ['#e8202a', '#555'], hair: ['#3a2a1a', '#111'] } },
  { id: 'theater', names: girls, title: 'Theater Kid', stealth: 2, charm: 5, handy: 1, traits: ['performer'],
    bios: ['Was Rizzo in Grease. Never recovered.', 'Will break into song.'],
    look: { top: ['#a24bff', '#ff5fa8'], hair: ['#b03a1a', '#3a2a1a'] } },
  { id: 'kiosk', names: guys, title: 'Kiosk Hustler', stealth: 2, charm: 5, handy: 2, traits: ['salesman'],
    bios: ['"Excuse me miss, can I ask you a question about your nails?"', 'Sold Dead Sea lotion to a man with no hands.'],
    look: { top: ['#111', '#fff'], hair: ['#111'] } },
  {
    id: 'grandma',
    names: ['Doris', 'Mildred', 'Bev', 'Lorraine'],
    title: 'Mall Walker',
    stealth: 1,
    charm: 4,
    handy: 3,
    traits: ['invisible', 'earlybird'],
    bios: ['Laps the concourse at 6 AM. Nobody has ever asked where she lives.', 'Tracksuit. Visor. Walkman. Legend.'],
    look: { hat: 'visor', top: ['#7a5cff', '#2aa6a0', '#ff4fa3'], hair: ['#ddd', '#bbb'] },
  },
  { id: 'runaway', names: neutral, title: 'Runaway', stealth: 4, charm: 2, handy: 2, traits: ['lightsleeper'],
    bios: ['Took the Greyhound as far as $40 would go.', "Doesn't talk about home."],
    look: { hat: 'hood', top: ['#555', '#3a5a3a', '#5a3a3a'], hair: ['#3a2a1a', '#7a4a2a'] } },
  { id: 'emo', names: neutral, title: 'Emo Kid', stealth: 3, charm: 2, handy: 3, traits: ['nightowl', 'glutton'],
    bios: ['Side bangs. Dashboard Confessional. Feelings.', 'Writes LiveJournal posts about the ceiling.'],
    look: { top: ['#1a1a1a', '#2a2a4a'], hair: ['#111'] } },
  { id: 'santa', names: ['Big Lou'], title: 'Ex-Mall Santa', stealth: 1, charm: 5, handy: 2, traits: ['snorer', 'jolly'],
    bios: ['Fired for napping on the job. In the chair. During photos.'], look: { top: ['#c8102e'], hair: ['#eee'] } },
  { id: 'gary', names: ['Gary'], title: 'Former Night Guard', stealth: GARY_STEALTH, charm: 2, handy: 3, traits: ['routes'],
    bios: ['Gary knows. Gary has always known. Gary is in.'], look: { hat: 'cap', top: ['#22304a'], hair: ['#5a4a3a'] } },
];

export const PLAYER_BODIES = [
  { id: 'he', name: 'Jace', sprite: 'char.crew.drifter' },
  { id: 'she', name: 'Jess', sprite: 'char.crew.drifter.f' },
] as const;

export type CostumeId = 'hotdog' | 'mallwalker';

export interface CostumeDef {
  name: string;
  desc: string;
  sprite?: string;
  dayHeat: number;
  nightDetect: number;
  busk: number;
}

export const COSTUMES: Record<CostumeId, CostumeDef> = {
  hotdog: {
    name: 'Hot Dog Suit',
    desc: 'Officer Dana ignores you by day and busking pays more. Hard to miss at night.',
    sprite: 'char.costume.hotdog',
    dayHeat: 0,
    nightDetect: 1.25,
    busk: 1.5,
  },
  mallwalker: {
    name: 'Mallwalker',
    sprite: 'char.costume.mallwalker',
    desc: 'Harder for Officer Dana to notice by day.',
    dayHeat: 0.5,
    nightDetect: 1,
    busk: 1,
  },
};

export type NookId = 'movie' | 'kitchen' | 'workshop' | 'bunkroom' | 'rumpus' | 'spa' | 'command';

export interface NookDef {
  id: NookId;
  name: string;
  items: BuildId[];
  comfort: number;
  bonus: string;
}

export const NOOK_RADIUS = 2;

export const fitsSet = (item: BuildId, type: BuildId) => type === item || UPGRADES[item]?.target?.id === type;

export const NOOKS: NookDef[] = [
  { id: 'movie', name: 'Movie Night', items: ['crt', 'futon', 'lava_lamp'], comfort: 7, bonus: 'Lose Heat faster' },
  { id: 'kitchen', name: 'Kitchenette', items: ['hot_plate', 'fridge', 'card_table'], comfort: 2, bonus: 'Less smell, warmer meals' },
  { id: 'workshop', name: 'Tool Corner', items: ['workbench', 'crate', 'lamp'], comfort: 0, bonus: 'Faster tinkering' },
  { id: 'bunkroom', name: 'Bunk Room', items: ['bunk', 'sleeping_bag', 'foam'], comfort: 0, bonus: 'Deeper sleep' },
  { id: 'rumpus', name: 'Rumpus Room', items: ['arcade', 'ball_pit', 'disco_ball'], comfort: 14, bonus: 'Tire more slowly' },
  { id: 'command', name: 'Command Center', items: ['pc', 'scanner', 'periscope'], comfort: 0, bonus: 'Clear sightlines, softer Suspicion' },
  { id: 'spa', name: 'Spa Night', items: ['hot_tub', 'xmas', 'hammock'], comfort: 8, bonus: 'Rest faster' },
];

export interface UpgradeDef {
  target?: BuildDef;
  level?: number;
  name: string;
  cash: number;
  parts: number;
  desc: string;
}

export const TOOL_SPEED_BONUS = 0.4;
export const WIRE_SAVINGS = 0.3;
export const SKIM_BONUS = 0.35;
export const JAM_REDUCTION = 0.5;
export const CLEAR_JAM_PARTS = 5;
export const STACKED_CRATES = 2;

function furnitureUpgrade(from: BuildDef, target: BuildDef, desc = target.desc): UpgradeDef {
  return { target, level: target.level, name: target.name, desc, cash: target.cost - from.cost,
    parts: (target.parts ?? 0) - (from.parts ?? 0) };
}

export const UPGRADES: Partial<Record<BuildId, UpgradeDef>> = {
  sleeping_bag: furnitureUpgrade(BUILD.sleeping_bag, BUILD.futon, ''),
  crate: { name: 'Stacked crates', level: 4, cash: 35, parts: 5, desc: 'Twice the storage.' },
  hot_plate: { name: 'Double burner', level: 5, cash: 110, parts: 10, desc: 'Cooks a meal in half the time.' },
  pc: { name: 'Broadband', level: 8, cash: 650, parts: 25, desc: 'eBay sales come in faster.' },
  cooler: furnitureUpgrade(BUILD.cooler, BUILD.fridge, 'Nothing spoils.'),
  foam: furnitureUpgrade(BUILD.foam, BUILD.pod),
  fan: { name: 'Carbon filter', level: 6, cash: 150, parts: 15, desc: 'Clears smells twice as fast.' },
  arcade: { name: 'Second joystick', level: 10, cash: 350, parts: 20, desc: 'Two can play.' },
  crt: furnitureUpgrade(BUILD.crt, BUILD.tv, 'Loud.'),
  workbench: { name: 'Power tools', cash: 40, parts: 35, desc: `Tinkering speed +${TOOL_SPEED_BONUS * 100}%` },
  splice: { name: 'Heavy-gauge wire', cash: 25, parts: 25, desc: `${WIRE_SAVINGS * 100}% less metered at this splice` },
  siphon: { name: 'Greased chute', cash: 50, parts: 35, desc: `+${SKIM_BONUS * 100}% per skim · Jam risk −${JAM_REDUCTION * 100}%` },
};

export interface TenantDef {
  id: string;
  name: string;
  cost: number;
  rent: number;
  noiseMask: number;
  smellMask: number;
  sensitivity: number;
  desc: string;
}

export const TENANTS: TenantDef[] = [
  { id: 'lancafe', name: 'Frag Shack LAN', cost: 600, rent: 45, noiseMask: 0.75, smellMask: 0.4, sensitivity: 0.4,
    desc: 'Counter-Strike and Bawls till 2 AM.' },
  { id: 'lasertag', name: 'Laser Quest', cost: 900, rent: 60, noiseMask: 0.9, smellMask: 0.35, sensitivity: 0.3,
    desc: 'Fog machines and birthday parties.' },
  { id: 'mattress', name: 'Sleep Kingdom', cost: 400, rent: 35, noiseMask: 0.25, smellMask: 0.2, sensitivity: 0.45,
    desc: 'Nobody ever shops here. Pays cash on time.' },
  { id: 'donuts', name: '24h Donut Hut', cost: 750, rent: 50, noiseMask: 0.55, smellMask: 0.95, sensitivity: 0.45,
    desc: 'Fryer oil round the clock.' },
];

export const TENANT_BY_ID: Record<string, TenantDef> = Object.fromEntries(TENANTS.map((t) => [t.id, t]));

export const ARCHETYPE_WISH: Record<string, BuildId> = {
  drifter: 'futon',
  mallrat: 'bean_bag',
  goth: 'lava_lamp',
  searz: 'card_table',
  skater: 'tv',
  techie: 'workbench',
  theater: 'disco_ball',
  kiosk: 'xmas',
  grandma: 'heater',
  runaway: 'hammock',
  emo: 'lava_lamp',
  santa: 'hot_tub',
  gary: 'dartboard',
};

export const NOOK_TINKER_SPEED = 1.3;
export const NOOK_SLEEP_SPEED = 1.3;
export const NOOK_SMELL = 0.5;

export const MAX_BATS = 6;
export const LOT = 5;
export const RAID_BONUS = 0.4;
export const fastRaid = (job: JobId) => ['stockroom', 'radiohut', 'pallets', 'arcade', 'vending'].includes(job);

const LEVELS = [
  { title: 'Squatter', earned: 0, originalEarned: 0 },
  { title: 'Mall Rat', earned: 200, originalEarned: 200 },
  { title: 'Mall Bat', earned: 600, originalEarned: 550 },
  { title: 'Grease Monkey', earned: 1500, originalEarned: 1200 },
  { title: 'Ghost', earned: 4200, originalEarned: 2200 },
  { title: 'Ceiling Baron', earned: 8200, originalEarned: 3800 },
  { title: 'Racketeer', earned: 14800, originalEarned: 6500 },
  { title: 'Duct Duke', earned: 26000, originalEarned: 12000 },
  { title: 'Mall Mogul', earned: 37000, originalEarned: 21000 },
  { title: 'Plenum Prince', earned: 49000, originalEarned: 34000 },
];

const ORIGINAL_LEVELS = LEVELS.map((level) => ({ ...level, earned: level.originalEarned }));
export const levelsFor = (s: GameState) => s.campaignVersion === 2 ? LEVELS : ORIGINAL_LEVELS;
export const MAX_LEVEL = LEVELS.length;
export const KIOSK_LEVEL = 6;
export const POPUP_LEVEL = 9;
export const levelInfo = (s: GameState, level: number) => levelsFor(s)[level - 1];

export function inBuildCatalogue(s: Pick<GameState, 'time'>, item: BuildDef) {
  if (item.gift) return false;
  const at = item.arrival;
  return !at || s.time >= at.day * 1440 + at.hour * 60;
}

export const buildName = (item: BuildDef, level: number) => level < item.level && item.lockedName ? item.lockedName : item.name;

type LevelUnlock =
  | { kind: 'item'; name: string; sprite: BuildId | null }
  | { kind: 'job'; name: string; shift: JobDef['shift'] }
  | { kind: 'upgrade'; name: string; sprite: BuildId }
  | { kind: 'lease' | 'tip'; name: string };

export function unlocksAt(level: number, currentLevel = level): LevelUnlock[] {
  if (level > currentLevel + 1) return [];
  const unlocks: LevelUnlock[] = [];
  for (const item of BUILDS) {
    if (item.level !== level || item.gift || item.arrival) continue;
    const name = buildName(item, currentLevel);
    unlocks.push({ kind: 'item', name, sprite: name === item.name ? item.id : null });
  }
  for (const item of BUILDS) {
    const upgrade = UPGRADES[item.id];
    if (upgrade?.level === level && !upgrade.target) unlocks.push({ kind: 'upgrade', name: upgrade.name, sprite: item.id });
  }
  if (level === KIOSK_LEVEL) unlocks.push({ kind: 'lease', name: 'Kiosk lease' });
  if (level === POPUP_LEVEL) unlocks.push({ kind: 'lease', name: 'Pop-up lease' });
  for (const job of JOBS) {
    if (job.level !== level || job.id === 'rest' || job.only) continue;
    if (job.id === 'score') unlocks.push({ kind: 'tip', name: 'Hot Tips' });
    else {
      const name = job.id === 'zalez' ? `${job.name} (Hot Tip)` : job.name;
      unlocks.push({ kind: 'job', name, shift: job.shift });
    }
  }
  return unlocks;
}

export const SUSPICION_LEVELS = [
  { at: 0, name: 'Calm', desc: 'One night guard. Two cameras.' },
  { at: 20, name: 'Watchful', desc: 'Extra cameras installed.' },
  { at: 40, name: 'Concerned', desc: 'A second night guard sweeps the stores.' },
  { at: 60, name: 'Alarmed', desc: 'K-9 unit. Guards spot you faster.' },
  { at: 80, name: 'Lockdown', desc: 'Motion sensors in the concourse. One more store complaint and the police sweep the ceiling.' },
];
