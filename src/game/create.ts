import { dateStarterBoard } from './homeDetails';
import { addCrew, fallAsleep, makeCandidate } from './crew';
import { setDeckTile } from './world';
import { idx, LAYOUT, N } from './layout';
import { log, pa, pushModal, rand, updateCameras } from './ops';
import type { Difficulty, GameState } from './state';
import { dayOf, startDay, dateOf } from './time';

export const SAVE_VERSION = 7;
export const openingTime = (day: number) => day * 1440 + 21 * 60 + 35;

export interface PlayerSetup {
  name: string;
  sprite?: string;
}

export function newGame(player: PlayerSetup, difficulty: Difficulty, seed = Math.floor(Math.random() * 1e9)): GameState {
  const campaignVersion = 2;
  const firstDay = startDay({ campaignVersion });
  const s: GameState = {
    campaignVersion,
    version: SAVE_VERSION,
    seed,
    rng: seed,
    time: openingTime(firstDay),
    difficulty,
    playerName: player.name,
    cash: { easy: 150, normal: 110, hard: 80 }[difficulty],
    food: 6,
    parts: 20,
    goods: 0,
    mood: 40,
    missedMeals: 0,
    miserable: 0,
    totalEarned: 0,
    level: 1,
    suspicion: 0,
    mallHealth: 0.9,
    deck: new Array(N).fill(0),
    objects: [],
    crew: [],
    npcs: [],
    cameras: [],
    inspections: [],
    rooms: LAYOUT.rooms.map(() => ({ complaint: 0, power: 0, vacant: false, popup: false, hotX: 0, hotY: 0, hotW: 0, lastWarn: -1,
      strain: 0, decoys: 0 })
    ),
    pools: {},
    smell: new Array(N).fill(0),
    log: [],
    modals: [],
    flags: {},
    gary: { affinity: 0, recruited: false, insider: false, replaced: false, coverWeek: -1 },
    business: { kiosk: false, popupRoom: -1 },
    objective: 0,
    stats: {
      caught: 0,
      spotted: 0,
      inspections: 0,
      inspectionsFoundNothing: 0,
      raccoons: 0,
      ebaySold: 0,
      fountainCash: 0,
      goodsCrafted: 0,
      nightsClean: 0,
      bestNightStreak: 0,
      peakCrew: 0,
      storesClosed: 0,
    },
    achievements: [],
    nextId: 1,
    ladder: [],
    agenda: [],
    tally: { suspicion: {} },
    bidPremium: 0,
    ebayTimer: 0,
    lastDay: -1,
    dailyIncome: [],
    auctionHistory: [],
    todayIncome: 0,
    spottedTonight: false,
    score: null,
    recentScoreIds: [],
    briefing: null,
    over: null,
  };
  s.lastDay = dayOf(s.time - 360);
  s.pools = { fountain: 60, dumpster: 24, vending: 10, arcade: 0, radiohut: 0, pallets: 0, lostfound: 0, samples: 0, zalez: 1 };
  s.cameras = LAYOUT.cameraSpots.map((c) => ({ ...c, phase: rand(s).range(0, Math.PI * 2), active: false }));
  updateCameras(s);

  const me = makeCandidate(s, 'drifter');
  me.name = player.name;
  me.sprite = player.sprite;
  me.bio = 'Got evicted on a Tuesday. Found the ladder on a Friday.';
  const board = { x: LAYOUT.hatch.x, y: LAYOUT.hatch.y + 1 };
  s.flags.starterBoard = idx(board.x, board.y);
  setDeckTile(s, s.flags.starterBoard, 1);
  dateStarterBoard(s);
  const bat = addCrew(s, me, { ...board, layer: 1 });
  bat.energy = 55;
  fallAsleep(bat);

  pa(s, 'Attention shoppers: Northgate Mall is now closed. Please make your way to the nearest exit.', 'routine');
  log(s, 'You climbed through the hatch above the Service Corridor.', 'info');
  pushModal(s, {
    title: `Friday, October ${dateOf(firstDay).getDate()}, 2004`,
    art: 'intro',
    body:
      `You got evicted on Tuesday. For three nights you've slept in the Northgate Mall food court bathroom, waking up before the janitors.\n\nTonight, hiding from Earl's mop cart in the Service Corridor, you saw it: a ceiling hatch above a ladder nobody uses.\n\nYou climbed up. It's dark. It's dusty. The muzak comes up through the tiles. Above two dozen stores and a fountain full of wishes, there's room for a kingdom.\n\nNever, ever let Gary see you.`,
    choices: [{ label: 'Climb up', action: 'ok' }],
  });
  return s;
}
