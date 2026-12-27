import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { BUILD } from '../game/defs';
import { audio } from '../audio/audio';
import { ACHIEVEMENTS, type Sfx } from '../game/ops';
import type { CutsceneArt, GameState } from '../game/state';
import { campaignDay } from '../game/time';
import { Badge } from './art';
import { CrewPhoto } from './CrewPhoto';

const urls = import.meta.glob('../assets/cutscene/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const ART = Object.fromEntries(Object.entries(urls).map(([path, url]) => [path.split('/').pop()!.replace('.png', ''), url])) as Partial<
  Record<CutsceneArt, string>
>;

/** Panels are 400×224. The frame shows a slightly smaller window so the art can drift. */
const ART_W = 400;
const ART_H = 224;
const DRIFT = 8;
const VIEW_W = ART_W - DRIFT;
const VIEW_H = ART_H - DRIFT;
const CHARS_PER_SEC = 45;

const ART_SFX: Partial<Record<CutsceneArt, Sfx>> = {
  auction: 'chime',
  shoebox: 'squeak',
  count: 'coin',
  sold: 'cash',
  cake: 'bad',
  doors: 'escape',
  midnight: 'levelup',
  evicted: 'caught',
};

const money = (n: number) => `$${Math.floor(n).toLocaleString()}`;

function useViewport() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return size;
}

/** Whole-number scale when there's room, so the pixels stay square. */
function fitScale(w: number, h: number) {
  const fit = Math.min((w - 32) / VIEW_W, (h - 210) / VIEW_H);
  return fit >= 2 ? Math.floor(fit) : Math.max(0.5, fit);
}

export function Ending(
  { s, onKeepPlaying, onMenu, onNew }: { s: GameState; onKeepPlaying: () => void; onMenu: () => void; onNew: () => void },
) {
  const o = s.over!;
  const scenes = (o.scenes ?? []).filter((sc) => ART[sc.art]);
  const [index, setIndex] = useState(scenes.length ? 0 : -1);
  const [shown, setShown] = useState(0);
  const [run, setRun] = useState(0);
  const vp = useViewport();
  const k = fitScale(vp.w, vp.h);
  const scene = index >= 0 ? scenes[index] : null;
  const text = scene?.text ?? '';
  const typing = shown < text.length;
  const lastArt = scenes.at(-1)?.art;
  const art = scene?.art ?? lastArt;
  const played = useRef<number>(-1);
  const typingTimer = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    if (!scene) return;
    setShown(0);
    const start = performance.now();
    const id = window.setInterval(() => {
      const n = Math.floor(((performance.now() - start) / 1000) * CHARS_PER_SEC);
      setShown(n);
      if (n >= text.length) clearInterval(id);
    }, 30);
    typingTimer.current = id;
    if (played.current !== index && (index === 0 || scenes[index - 1].art !== scene.art)) {
      const name = ART_SFX[scene.art];
      if (name) audio.play(name);
    }
    played.current = index;
    return () => clearInterval(id);
  }, [index]);

  const advance = () => {
    if (!scene) return;
    if (typing) {
      clearInterval(typingTimer.current);
      setShown(text.length);
    } else setIndex(index + 1 < scenes.length ? index + 1 : -1);
  };
  const skip = () => setIndex(-1);

  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (index < 0) return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') advance();
      else if (e.key === 'Escape') skip();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const frame = { width: `${Math.round(VIEW_W * k)}px`, height: `${Math.round(VIEW_H * k)}px`, '--k': String(k) };
  const arts = [...new Set(scenes.map((sc) => sc.art))];

  return (
    <div class={`cutscene ${scene ? 'playing' : 'done'}`} onClick={advance}>
      {arts.length > 0 && (
        <div class="cut-frame" style={frame} key={run}>
          {arts.map((a, i) => (
            <img
              key={a}
              class={`cut-art ${a === art ? 'on' : ''} ${i % 2 ? 'drift-l' : 'drift-r'}`}
              src={ART[a]}
              alt=""
              draggable={false}
              style={{ width: `${Math.round(ART_W * k)}px`, height: `${Math.round(ART_H * k)}px` }}
            />
          ))}
        </div>
      )}
      {scene && (
        <div class="cut-caption" style={{ width: frame.width }}>
          <div class="cut-label">{scene.label ?? ' '}</div>
          <p>
            {text.slice(0, shown)}
            <span class="cut-ghost">{text.slice(shown)}</span>
          </p>
          <div class="cut-foot">
            <span class="cut-dots">
              {scenes.map((_, i) => <i class={i === index ? 'on' : i < index ? 'seen' : ''} />)}
            </span>
            <span class={`cut-next ${typing ? '' : 'ready'}`}>
              {index === scenes.length - 1 ? 'Finish' : 'Next'} <kbd>Space</kbd>
            </span>
          </div>
        </div>
      )}
      {scene && (
        <button
          class="btn small ghost cut-skip"
          onClick={(e) => {
            e.stopPropagation();
            skip();
          }}
        >
          Skip<kbd>Esc</kbd>
        </button>
      )}
      {!scene && (
        <Results s={s} onKeepPlaying={onKeepPlaying} onMenu={onMenu} onNew={onNew}
          onReplay={scenes.length ? () => (setRun(run + 1), setIndex(0)) : undefined}
        />
      )}
    </div>
  );
}

const GRADES = [
  { min: 0.5, grade: 'S', name: 'Mall Mogul' },
  { min: 0.2, grade: 'A', name: 'Comfortable' },
  { min: 0.05, grade: 'B', name: 'Close enough' },
  { min: 0, grade: 'C', name: 'By a nose' },
];

function WinGrade({ s }: { s: GameState }) {
  const margin = s.over?.margin;
  if (margin === undefined) return null;
  const g = GRADES.find((x) => margin >= x.min)!;
  return (
    <div class="grade">
      Grade <b>{g.grade}</b> · {g.name}
      {s.stats.caught === 0 ? ' · nobody ever got caught' : ''}
    </div>
  );
}

function Results(
  { s, onKeepPlaying, onMenu, onNew, onReplay }: { s: GameState; onKeepPlaying: () => void; onMenu: () => void; onNew: () => void;
    onReplay?: () => void },
) {
  const o = s.over!;
  const max = Math.max(50, ...s.dailyIncome);
  return (
    <div class={`modal panel gameover ${o.won ? 'won' : 'lost'}`} onClick={(e) => e.stopPropagation()}>
      <h1>{o.title}</h1>
      <WinGrade s={s} />
      <CrewPhoto s={s} thumbnail />
      <div class="modal-body">{o.text.split('\n').map((p) => (p ? <p>{p}</p> : <br />))}</div>
      <div class="chart">
        {s.dailyIncome.map((v) => <i style={{ height: `${(v / max) * 100}%` }} title={`$${v}`} />)}
      </div>
      <div class="stats-grid">
        <span>Days survived</span>
        <b>{campaignDay(s) + 1}</b>
        <span>Total earned</span>
        <b>{money(s.totalEarned)}</b>
        {o.won && (
          <>
            <span>Crew wishes</span>
            <b title={s.crew.filter((c) => c.wishDone && c.wish).map((c) => `${c.name} · ${BUILD[c.wish!].name}`).join('\n')}>
              {s.crew.filter((c) => c.wishDone).length}/{s.crew.filter((c) => c.wish).length}
            </b>
          </>
        )}
        <span>Peak crew</span>
        <b>{s.stats.peakCrew}</b>
        <span>Fountain wishes fished</span>
        <b>{money(s.stats.fountainCash)}</b>
        <span>Goods crafted / eBay sold</span>
        <b>
          {s.stats.goodsCrafted} / {s.stats.ebaySold}
        </b>
        <span>Inspections survived</span>
        <b>{s.stats.inspections}</b>
        <span>Inspections dodged</span>
        <b>{s.stats.inspectionsFoundNothing + s.stats.raccoons}</b>
        <span>Raccoons blamed</span>
        <b>{s.stats.raccoons}</b>
        <span>Times spotted / caught</span>
        <b>
          {s.stats.spotted} / {s.stats.caught}
        </b>
        <span>Longest clean streak</span>
        <b>{s.stats.bestNightStreak} nights</b>
        <span>Stores that closed</span>
        <b>{s.stats.storesClosed}</b>
      </div>
      {s.achievements.length > 0 && (
        <div class="achievements">
          {s.achievements.map((a) => (
            <i title={ACHIEVEMENTS[a]?.desc}>
              <Badge id={a} /> {ACHIEVEMENTS[a]?.name}
            </i>
          ))}
        </div>
      )}
      <div class="modal-choices">
        <button class="btn big ghost" onClick={onMenu}>
          Main Menu
        </button>
        <button class={o.endless ? 'btn big ghost' : 'btn big'} onClick={onNew}>
          New Game
        </button>
        {o.endless && (
          <button class="btn big" onClick={onKeepPlaying}>
            Keep Playing
          </button>
        )}
      </div>
      {onReplay && (
        <button class="cut-replay" onClick={onReplay}>
          Watch the ending again
        </button>
      )}
    </div>
  );
}
