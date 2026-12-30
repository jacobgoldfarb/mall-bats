import type { ComplaintCause, HomeTalk } from './dialogue';
import type { ChoiceAction } from './choices';
import type { BuildId, CostumeId, JobId, Rotation, TraitId } from './defs';

export interface Look {
  skin: string;
  hair: string;
  hairStyle: number;
  top: string;
  bottom: string;
  shoes: string;
  hat?: string;
  hatColor?: string;
  build: number;
}

export interface Agent {
  id: number;
  x: number;
  y: number;
  layer: 0 | 1;
  path: number[];
  pathI: number;
  goal: number;
  facing: number;
  look: Look;
  moving: boolean;
  climb: number;
  bubble?: { text: string; until: number; tone?: 'alert' | 'info' | 'happy'; overheard?: number };
}

export type CrewState = 'idle' | 'toWork' | 'working' | 'toHome' | 'sleeping' | 'eating' | 'leisure' | 'toLeisure' | 'toBed' | 'fleeing'
  | 'evacuating' | 'ducking' | 'hauling' | 'toErrand' | 'errand' | 'away';

export interface Crew extends Agent {
  name: string;
  archetype: string;
  sprite?: string;
  costume?: { id: CostumeId; until: number };
  title: string;
  bio: string;
  stealth: number;
  charm: number;
  handy: number;
  traits: TraitId[];
  energy: number;
  workloadMinutes?: number;
  relaxedUntil?: number;
  heat: number;
  dayJob: JobId;
  nightJob: JobId;
  dayOrder?: { day: number; job: JobId };
  nightOrder?: { day: number; job: JobId };
  workedNight?: number;
  floorShifts?: Partial<Record<JobId, { day: number; count: number }>>;
  firstFloorShift?: number;
  regularOnFloor?: boolean;
  activeJob: JobId;
  jobCooldown: Partial<Record<JobId, number>>;
  state: CrewState;
  timer: number;
  workTimer: number;
  useObj: number;
  detect: number;
  bedId: number;
  favouriteSeats?: Partial<Record<BuildId, number>>;
  awayUntil: number;
  awayReason?: 'escort' | 'probation' | 'arrest' | 'bail' | 'county';
  guardRecord?: { offences: 1 | 2; at: number };
  joinedDay: number;
  earned: number;
  resumeThought?: string;
  lastDuck?: number;
  thought: string;
  spottedBy: number;
  waitUntil: number;
  calledOff: string;
  hiding: boolean;
  camWait: number;
  replanAt: number;
  xp: { stealth: number; charm: number; handy: number };
  wish?: BuildId;
  wishDone?: boolean;
}

export type NpcKind = 'clerk' | 'shopper' | 'guard' | 'dayguard' | 'janitor' | 'inspector';

export interface Npc extends Agent {
  kind: NpcKind;
  name: string;
  state: string;
  timer: number;
  route: number;
  routeI: number;
  speed: number;
  dests: number[];
  chaseId: number;
  lastSeen: { x: number; y: number; t: number };
  dog: boolean;
  inspectionId: number;
  isGary: boolean;
  hearCooldown: number;
  reverseRoute?: boolean;
  nextDetour?: number;
  lastStop?: number;
  knockWaryUntil?: number;
  purchase?: { room: number; reply: string; overheard?: number };
  leaveAt?: number;
  foodTrip?: boolean;
  meal?: number;
  bag?: string;
}

export interface Placed {
  id: number;
  type: BuildId;
  x: number;
  y: number;
  powered: boolean;
  tapRoom: number;
  usedUntil: number;
  supplyLoad: number;
  rotation: Rotation;
  jammed?: boolean;
  delivered?: boolean;
  expires?: number;
  luredBy?: number;
  beeping?: boolean;
  deterred?: number;
  upgraded?: boolean;
  placedAt?: number;
  catalogueCost?: number;
  portrait?: { name: string; sprite: string };
  movedAt?: number;
  haul?: { bat: number; x: number; y: number; fee: number; lifting: boolean };
}

export type InspectionKind = 'complaint' | 'power' | 'pest' | 'fire' | 'sweep';

export interface Inspection {
  pageId?: number;
  id: number;
  room: number;
  x: number;
  y: number;
  radius: number;
  kind: InspectionKind;
  at: number;
  state: 'scheduled' | 'walking' | 'climbing' | 'done';
  npcId: number;
  partner?: { x: number; y: number; npcId: number };
  reason: string;
  facing?: number;
  lightsOut?: boolean;
  pack?: boolean;
  distracted?: boolean;
  cover?: boolean;
  seen?: number[];
  // Evidence already caught in the moving beam survives a mid-search save.
  findings?: BuildId[];
  sightingGain?: number;
  exposure?: Record<number, number>;
}

export interface RoomState {
  complaint: number;
  complaintRate?: number;
  culprit?: string;
  smellComplaint?: boolean;
  complaintCause?: ComplaintCause;
  power: number;
  vacant: boolean;
  popup: boolean;
  hotX: number;
  hotY: number;
  hotW: number;
  lastWarn: number;
  ceilingCheckedAt?: number;
  managerWarned?: boolean;
  strain: number;
  decoys: number;
  tenant?: string;
}

export type LogKind = 'pa' | 'info' | 'good' | 'bad' | 'warn' | 'phone';

export interface LogEntry {
  id: number;
  t: number;
  text: string;
  kind: LogKind;
  from?: string;
  focus?: { x: number; y: number; layer: 0 | 1 };
}

export interface Choice {
  label: string;
  action: ChoiceAction;
  hint?: string;
  disabled?: string;
}

export interface Modal {
  id: number;
  title: string;
  body: string;
  art?: string;
  choices: Choice[];
  data?: Record<string, unknown>;
}

export interface Candidate {
  name: string;
  archetype: string;
  stealth: number;
  charm: number;
  handy: number;
  traits: TraitId[];
  bio: string;
  look: Look;
  sprite?: string;
}

export type Mover = Omit<Agent, 'id' | 'look' | 'bubble'>;

export interface Pet extends Mover {
  name: string;
  napping: boolean;
  timer: number;
  raid?: { at: number; diner: number; x: number; y: number; snack: string };
}

export interface Visitor {
  pageId?: number;
  id: number;
  candidate: Candidate;
  intro: string;
  until: number;
}

export interface Camera {
  x: number;
  y: number;
  angle: number;
  sweep: number;
  phase: number;
  active: boolean;
}

export interface Tally {
  suspicion: Record<string, { amount: number; count: number }>;
}

export interface GameStats {
  caught: number;
  escorts?: number;
  probations?: number;
  spotted: number;
  inspections: number;
  inspectionsFoundNothing: number;
  raccoons: number;
  ebaySold: number;
  fountainCash: number;
  goodsCrafted: number;
  nightsClean: number;
  bestNightStreak: number;
  peakCrew: number;
  storesClosed: number;
}

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface NightScore {
  pageId?: number;
  id: string;
  name: string;
  desc: string;
  x: number;
  y: number;
  room: number;
  stat: 'stealth' | 'charm' | 'handy';
  cash: number;
  goods: number;
  parts: number;
  usesLeft: number;
  expiresDay: number;
  needsRope?: boolean;
}

export interface Briefing {
  day: number;
  earned: number;
  cleanStreak: number;
  streakBonus: boolean;
  susNotes: string[];
  warnings: string[];
  scoreLine?: string;
  dismissed?: boolean;
}

export type RadioChannel = 'security' | 'tenants' | 'maintenance';

export type Lesson = 'recall' | 'inspection' | 'escort' | 'food' | 'shortage' | 'morning' | 'visitor' | 'complaint' | 'meal' | 'mood'
  | 'tip' | 'bench' | 'tv' | 'kiosk' | 'ebay' | 'raid' | 'popup' | 'bid';

type GameFlag = `lesson_${Lesson}` | 'guidePaused' | 'guideHidden' | 'guideFrom' | 'firstKioskSale' | 'blackoutRaid' | 'firstTip'
  | `ev_${string}` | `hjx_${string}` | `arrests_${number}` | `tired_${number}` | `closedAt_${number}` | 'auctionKnown' | 'awaitingReturn'
  | 'bedtimeLamp' | 'blackoutUntil' | 'boardDay' | 'ceilingVoice' | 'costumeDay' | 'crackdownUntil' | 'dogCard' | 'doorbusterDay'
  | 'doorbusterIncome' | 'ferret' | 'firstBoard' | 'firstHaul' | 'flickerUntil' | 'garyAsleepUntil' | 'garyCookiesUntil' | 'garyDinner'
  | 'garyFedAt' | 'garyFeedingUntil' | 'garyGiftDay' | 'garyKnockAt' | 'garyOffer' | 'garyPetAt' | 'garyShowDay' | 'garyShows'
  | 'garyWhistledAt' | 'kingdomTrial' | 'knockCooldown' | 'knockUntil' | 'knockX' | 'knockY' | 'lampOffAt' | 'lastChance' | 'lastReview'
  | 'lastScoreDay' | 'lastStandUntil' | 'mascot' | 'moppingAt' | 'nextReview' | 'outageEnd' | 'outageStart' | 'owner' | 'packing'
  | 'pagerRead' | 'pcOutageEnd' | 'photoAt' | 'photoDay' | 'photographer' | 'pillowAt' | 'pillowFrom' | 'pillowTo' | 'premiumWarned'
  | 'pretzelWheel' | 'quietBat' | 'quietUntil' | 'reviewDue' | 'reviews' | 'safeReturn' | 'salvageUntil' | 'santaDay' | 'santaKid'
  | 'searsHello' | 'shushAt' | 'slowNight' | 'slush' | 'starterBoard' | 'stashBehind' | 'stashFound' | 'stashTile' | 'sunfireAt' | 't1Noted'
  | 'traineeNight' | 'ventKid' | 'ventOfferingsUntil' | 'walletThanks' | 'wetFloorLeak' | 'zalezHit' | 'lastSetbackAt' | 'inventoryRoom'
  | 'inventoryUntil' | 'fountainUntil' | 'lastFishingNight' | 'fishingStreak' | 'pretzelDeliveryDay' | 'patrolMapUntil' | 'lastReturnsDay'
  | 'returnsPageId' | 'guidePan' | 'guideMall' | 'guideDay';

export interface GameState {
  campaignVersion: 1 | 2;
  version: number;
  seed: number;
  rng: number;
  pendingMinutes?: number;
  time: number;
  difficulty: Difficulty;
  playerName: string;
  cash: number;
  food: number;
  parts: number;
  goods: number;
  mood: number;
  homeTalk?: HomeTalk;
  memories?: Record<string, { label: string; value: number; until: number }>;
  lastMeal?: { time: number; need: number; eaten: number; loss: number; bill?: number };
  missedMeals: number;
  miserable: number;
  totalEarned: number;
  level: number;
  suspicion: number;
  mallHealth: number;
  deck: number[]; // 0 bare, 1 plywood, 2+ carpet swatch
  objects: Placed[];
  carpetMarks?: Record<number, number>;
  crew: Crew[];
  pet?: Pet;
  npcs: Npc[];
  cameras: Camera[];
  inspections: Inspection[];
  rooms: RoomState[];
  pools: Record<string, number>;
  raids?: Partial<Record<JobId, { last: number; previous?: number }>>;
  lastSighting?: { tile: number; at: number };
  smell: number[];
  log: LogEntry[];
  pager?: LogEntry[];
  readPages?: number[];
  contacts?: { name: string; day: number; due?: number }[];
  modals: Modal[];
  flags: Partial<Record<GameFlag, number>>;
  gary: { affinity: number; recruited: boolean; insider: boolean; replaced: boolean; coverWeek: number };
  business: { kiosk: boolean; popupRoom: number };
  objective: number;
  stats: GameStats;
  achievements: string[];
  nextId: number;
  ladder: Visitor[];
  agenda: { key: string; hour: number }[];
  tally: Tally;
  radio?: Partial<Record<RadioChannel, { t: number; text: string }>>;
  bidPremium: number;
  ebayTimer: number;
  lastDay: number;
  dailyIncome: number[];
  auctionHistory: { day: number; cash: number; bid?: number }[];
  todayIncome: number;
  spottedTonight: boolean;
  score: NightScore | null;
  recentScoreIds: string[];
  briefing: Briefing | null;
  over: GameOver | null;
}

export type CutsceneArt = 'auction' | 'shoebox' | 'count' | 'sold' | 'cake' | 'doors' | 'midnight' | 'lastnight' | 'evicted';

/** One caption of an ending cutscene. Consecutive scenes with the same art share the picture. */
export interface Scene {
  art: CutsceneArt;
  label?: string;
  text: string;
}

export interface GameOver {
  won: boolean;
  title: string;
  text: string;
  margin?: number;
  scenes?: Scene[];
  /** The player can keep playing after this ending. */
  endless?: boolean;
}
