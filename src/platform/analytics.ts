import type { GameState } from '../game/state';
import { campaignDay } from '../game/time';

type Properties = Record<string, string | number | boolean>;
type Track = (name: string, data: Properties) => void;
const CHECKPOINT_MS = 5 * 60 * 1000;

function begin(s: GameState, now: number) {
  return {
    game: s,
    last: now,
    visibleMs: 0,
    runningMs: 0,
    checkpointMs: 0,
    level: s.level,
    achievements: s.achievements.length,
    over: s.over,
  };
}

type Session = ReturnType<typeof begin>;

export function createAnalytics(track: Track, now = () => performance.now()) {
  let visible = true;
  let session: Session | undefined;

  function send(play: Session, name: string, extra?: Properties) {
    const s = play.game;
    track(name, {
      difficulty: s.difficulty,
      day: campaignDay(s) + 1,
      level: s.level,
      crew: s.crew.length,
      owner: !!s.flags.owner,
      durationSeconds: Math.floor(play.visibleMs / 1000),
      runningSeconds: Math.floor(play.runningMs / 1000),
      ...extra,
    });
  }

  function update(play: Session, running: boolean) {
    const time = now();
    if (visible) {
      play.visibleMs += time - play.last;
      if (running) play.runningMs += time - play.last;
    }
    play.last = time;

    // The HUD can combine levels or defer a banner behind a decision.
    const s = play.game;
    while (play.level < s.level) send(play, 'level-up', { level: ++play.level });
    while (play.achievements < s.achievements.length) send(play, 'achievement', { achievement: s.achievements[play.achievements++] });
    if (s.over === play.over) return;
    play.over = s.over;
    if (s.over) send(play, s.over.won ? 'victory' : 'defeat', { ending: s.over.title });
    else send(play, 'keep-playing');
  }

  function checkpoint(play: Session, reason: 'hidden' | 'interval') {
    if (play.visibleMs === play.checkpointMs) return;
    play.checkpointMs = play.visibleMs;
    send(play, 'session-checkpoint', { reason });
  }

  function end(reason: 'menu' | 'pagehide' | 'restart') {
    if (!session) return;
    update(session, false);
    send(session, 'session-end', { reason });
    session = undefined;
  }

  return {
    start(s: GameState, source: 'new' | 'load') {
      end('restart');
      if (s.flags.kingdomTrial) return;
      session = begin(s, now());
      send(session, source === 'new' ? 'game-start' : 'game-load');
    },
    frame(running: boolean) {
      if (!session) return;
      update(session, running);
      if (session.visibleMs - session.checkpointMs >= CHECKPOINT_MS) checkpoint(session, 'interval');
    },
    visibility(show: boolean) {
      if (show === visible) return;
      if (session) {
        update(session, false);
        if (!show) checkpoint(session, 'hidden');
      }
      visible = show;
    },
    end,
  };
}

export let analytics: ReturnType<typeof createAnalytics> | undefined;

async function sendToUmami(name: string, data: Properties) {
  try {
    const { umami } = window as Window & { umami?: { track: Track } };
    await umami?.track(name, data);
  } catch {
    // A blocked tracker must never stop the game loop.
  }
}

function trackGameplay(script: HTMLScriptElement) {
  let pending: Parameters<Track>[] | undefined = [];
  analytics = createAnalytics((name, data) => {
    if (!pending) void sendToUmami(name, data);
    else if (pending.length < 32) pending.push([name, data]);
  });
  script.onload = () => {
    pending?.forEach(([name, data]) => void sendToUmami(name, data));
    pending = undefined;
  };
  script.onerror = () => {
    pending = undefined;
    analytics = undefined;
  };

  const visibility = () => analytics?.visibility(!document.hidden);
  visibility();
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pageshow', visibility);
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) analytics?.visibility(false);
    else analytics?.end('pagehide');
  });
}

export function installUmami({ gameplay }: { gameplay: boolean }) {
  const script = document.createElement('script');
  script.defer = true;
  script.src = 'https://cloud.umami.is/script.js';
  script.dataset.websiteId = '306fb361-a730-4164-82a3-e320b28e7d73';
  if (gameplay) trackGameplay(script);
  document.head.append(script);
}
