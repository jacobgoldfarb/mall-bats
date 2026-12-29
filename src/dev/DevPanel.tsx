// Dev-only floating panel. Toggle with the backquote key (`). Never bundled into production builds.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { SPEEDS, app, currentSpeed, selectSpeed, focusTile, refresh, subscribe, toast } from '../app';
import { audio } from '../audio/audio';
import type { Cue } from '../audio/score';
import type { Tape } from '../audio/tapes';
import { coverState, HEAT_NOTICED, HEAT_WANTED } from '../game/crew';
import { levelsFor, SUSPICION_LEVELS } from '../game/defs';
import { closeStore, devEvents } from '../game/events';
import { HIJINX_KEYS } from '../game/hijinx';
import { auctionBid, suspicionLevel } from '../game/ops';
import type { Crew, Difficulty, GameState, InspectionKind } from '../game/state';
import { dayOf, formatClock, formatDate, phaseAt, seasonName, type Phase } from '../game/time';
import { markDirty } from '../game/world';
import { startGame } from '../ui/App';
import * as A from './actions';
import { PLAYSTYLES, simulate, type Playstyle } from './autopilot';
import { cueNames, effectNames, layerNames, music, tapeNames } from './music';
import { dev, saveSettings, setCheat, type Cheats } from './runtime';
import * as Snap from './snapshots';

const TABS = [
  ['start', 'Start'],
  ['state', 'State'],
  ['time', 'Time'],
  ['crew', 'Crew'],
  ['events', 'Events'],
  ['music', 'Music'],
  ['saves', 'Saves'],
] as const;

const PANEL_W = 340;

let setStatus: (msg: { text: string; bad?: boolean } | null) => void = () => {};

function say(text: string, bad = false) {
  setStatus({ text, bad });
  if (app.screen === 'game') toast(`[dev] ${text}`, bad ? 'bad' : 'info', 2200);
}

/** Run a sync action against the live game, then refresh everything that caches derived state. */
function act(fn: (s: GameState) => string | void | null | false, ok?: string) {
  return () => {
    const s = app.state;
    if (!s) return say('Start a game first', true);
    try {
      const err = fn(s);
      if (app.state) markDirty(app.state);
      refresh();
      if (typeof err === 'string') say(err, true);
      else if (err === false || err === null) say('Nothing happened', true);
      else if (ok) say(ok);
    } catch (e) {
      console.error(e);
      say(`Error: ${(e as Error).message}`, true);
    }
  };
}

export function DevPanel() {
  const [, setTick] = useState(0);
  const [phoneOpen, setPhoneOpen] = useState(false);
  function togglePanel() {
    if (app.mobile) return setPhoneOpen((open) => !open);
    dev.open = !dev.open;
    saveSettings();
    refresh();
  }
  const [status, _setStatus] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState<{ label: string; p: number } | null>(null);
  setStatus = _setStatus;

  useEffect(() => {
    const un = subscribe(() => setTick((t) => t + 1));
    const id = setInterval(() => setTick((t) => t + 1), 250);
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.key !== '`' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      togglePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      un();
      clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  /** Long-running work (simulation). Pauses the live game while it runs. */
  const run = async (label: string, fn: (progress: (p: number) => void) => Promise<string | void>) => {
    if (busy) return;
    const before = app.state;
    const wasPaused = app.paused;
    app.paused = true;
    setBusy({ label, p: 0 });
    try {
      const msg = await fn((p) => setBusy({ label, p }));
      say(msg || `${label}: done`);
    } catch (e) {
      console.error(e);
      say(`Error: ${(e as Error).message}`, true);
    } finally {
      if (app.state === before) app.paused = wasPaused; // a new scenario keeps startGame()'s unpaused state
      setBusy(null);
      if (app.state) markDirty(app.state);
      refresh();
    }
  };

  if (app.sideways || (app.mobile && !phoneOpen && app.menu !== 'pause')) return null;
  if (!(app.mobile ? phoneOpen : dev.open))
    return (
      <button class="dev-pill" title="Dev tools (`)" onClick={togglePanel}>
        DEV
      </button>
    );

  const x = dev.x < 0 ? window.innerWidth - PANEL_W - 16 : Math.min(dev.x, window.innerWidth - 80);
  const y = Math.max(0, Math.min(dev.y, window.innerHeight - 40));
  const s = app.state;

  return (
    <div
      class="dev-panel panel"
      style={{ left: `${x}px`, top: `${y}px`, width: `${PANEL_W}px` }}
      // Drop focus after a click so Space/Enter go to the game, not back into the last dev button.
      onClick={(e) => (e.target as HTMLElement).closest('button')?.blur()}
    >
      <DragHead close={togglePanel} />
      <div class="dev-row dev-autoplay" title="Autoplay plays the live game: answers modals and manages builds/jobs every game hour">
        <span class="dev-label">Autoplay</span>
        <Seg
          value={dev.autoplay ?? 'off'}
          options={[['off', 'Off'], ...PLAYSTYLES.map((p) => [p.id, p.name] as [string, string])]}
          onPick={(v) => {
            dev.autoplay = v === 'off' ? null : (v as Playstyle);
            saveSettings();
            say(v === 'off' ? 'Autoplay off' : `Autoplaying as ${v}`);
          }}
        />
      </div>
      <div class="dev-tabs">
        {TABS.map(([id, label]) => (
          <button class={`dev-tab ${dev.tab === id ? 'on' : ''}`} onClick={() => ((dev.tab = id), saveSettings(), setTick((t) => t + 1))}>
            {label}
          </button>
        ))}
      </div>
      <div class="dev-body">
        {busy
          ? (
            <div class="dev-busy">
              <div>{busy.label}…</div>
              <div class="dev-bar">
                <i style={{ width: `${Math.round(busy.p * 100)}%` }} />
              </div>
            </div>
          )
          : dev.tab === 'start'
          ? <StartTab run={run} />
          : dev.tab === 'saves'
          ? <SavesTab s={s} />
          : dev.tab === 'music'
          ? <MusicTab />
          : !s
          ? <p class="dev-note">No game running. Use Start, or load a snapshot from Saves.</p>
          : dev.tab === 'state'
          ? <StateTab s={s} />
          : dev.tab === 'time'
          ? <TimeTab s={s} run={run} />
          : dev.tab === 'crew'
          ? <CrewTab s={s} />
          : <EventsTab s={s} />}
      </div>
      {status && <div class={`dev-status ${status.bad ? 'bad' : ''}`}>{status.text}</div>}
    </div>
  );
}

function DragHead({ close }: { close: () => void }) {
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const onDown = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const box = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect();
    drag.current = { dx: e.clientX - box.left, dy: e.clientY - box.top };
    const move = (m: MouseEvent) => {
      dev.x = Math.max(0, m.clientX - drag.current!.dx);
      dev.y = Math.max(0, m.clientY - drag.current!.dy);
      refresh();
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      saveSettings();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };
  return (
    <div class="dev-head" onMouseDown={onDown}>
      <b>DEV TOOLS</b>
      <span class="dev-hint">` to hide</span>
      <button class="btn small ghost" onClick={close}>
        ×
      </button>
    </div>
  );
}

// ---------- widgets ----------

function Seg({ value, options, onPick }: { value: string; options: [string, string][]; onPick: (v: string) => void }) {
  return (
    <div class="dev-seg">
      {options.map(([v, label]) => (
        <button class={`btn small ${value === v ? 'on' : 'ghost'}`} onClick={() => (onPick(v), refresh())}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Shows the live value; while focused it holds your draft until Enter/blur. */
function NumField(
  { label, value, onSet, step = 1, hint }: { label: string; value: number; onSet: (n: number) => void; step?: number; hint?: string },
) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft.trim() !== '' && !Number.isNaN(Number(draft))) onSet(Number(draft));
    setDraft(null);
    if (app.state) markDirty(app.state);
    refresh();
  };
  const bump = (d: number) => (onSet(value + d), refresh());
  return (
    <label class="dev-num">
      <span>{label}</span>
      <button class="btn small ghost" onClick={() => bump(-step)}>
        −
      </button>
      <input
        type="number"
        value={draft ?? (Number.isInteger(value) ? value : value.toFixed(2))}
        onFocus={() => setDraft(String(Number.isInteger(value) ? value : value.toFixed(2)))}
        onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <button class="btn small ghost" onClick={() => bump(step)}>
        +
      </button>
      {hint && <em>{hint}</em>}
    </label>
  );
}

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="dev-section">
      <h4>{title}</h4>
      {children}
    </section>
  );
}

const Btn = ({ label, title, onClick, tone }: { label: string; title?: string; onClick: () => void; tone?: 'danger' | 'on' }) => (
  <button class={`btn small ${tone ?? ''}`} title={title} onClick={onClick}>
    {label}
  </button>
);

// ---------- tabs ----------

const elapsed = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function MusicTab() {
  const { cue, scene } = audio.nowPlaying;
  const track = music.track;
  const [drag, setDrag] = useState<number | null>(null);
  const title = music.loading ? tapeNames[music.loading.tape] : track ? tapeNames[track.tape] : cueNames[music.cue ?? cue];
  const position = drag ?? track?.position ?? 0;
  return (
    <div class="dev-music">
      <Section title={music.paused ? 'Paused' : music.active ? 'Preview' : 'Automatic'}>
        <div class="dev-row">
          <strong>{audio.ctx ? title : 'Audio off'}</strong>
          {track && <span>{elapsed(position)} / {elapsed(track.buffer.duration)}</span>}
        </div>
        {track && (
          <input type="range" aria-label="Track position" min="0" max={track.buffer.duration} step="0.1" value={position}
            onInput={(e) => setDrag(e.currentTarget.valueAsNumber)}
            onChange={(e) => {
              music.seek(e.currentTarget.valueAsNumber);
              setDrag(null);
            }}
          />
        )}
        <div class="dev-row">
          <Btn label={!music.active && track ? 'Skip' : 'Auto'} tone={!music.active && !track ? 'on' : undefined}
            onClick={() => music.auto()}
          />
          <Btn label={music.paused ? 'Resume' : audio.ctx ? 'Pause' : 'Play'} onClick={() => {
            if (audio.ctx) music.togglePause();
            else audio.start();
          }} />
          <Btn label="Restart" onClick={() => track ? music.select(track.tape) : music.theme(music.cue ?? cue)} />
        </div>
        <label class="dev-row">
          <span class="dev-label">Music</span>
          <input type="range" min="0" max="1" step="0.05" value={audio.volume.music}
            onInput={(e) => {
              audio.start();
              audio.volume.music = e.currentTarget.valueAsNumber;
              audio.applyVolume();
              refresh();
            }}
          />
          <span>{Math.round(audio.volume.music * 100)}%</span>
        </label>
        {(!audio.volume.master || audio.muted) && <p class="dev-note">Master volume muted</p>}
      </Section>
      <Section title="House tapes">
        {(Object.keys(tapeNames) as Tape[]).map((id) => (
          <button class={`btn small ${track?.tape === id ? 'on' : 'ghost'}`} onClick={() => music.select(id)}>
            {tapeNames[id]}
            <small>
              {music.loading?.tape === id ? 'Loading…' : music.failed === id
                ? 'Retry'
                : track?.tape === id
                ? (music.paused ? 'Paused' : 'Playing')
                : scene.tapes.includes(id)
                ? 'In rotation'
                : 'Play'}
            </small>
          </button>
        ))}
      </Section>
      <Section title="Live themes">
        <Seg value={music.cue ?? ''} options={Object.entries(cueNames)} onPick={(v) => music.theme(v as Cue)} />
      </Section>
      <Section title="Event mix">
        <Seg value={music.effect} options={effectNames.map((v) => [v, v])} onPick={(v) => {
          music.effect = v as typeof music.effect;
          music.applyMix();
        }} />
      </Section>
      <Section title="Listening from">
        <Seg value={music.layer} options={layerNames.map((v) => [v, v])} onPick={(v) => {
          music.layer = v as typeof music.layer;
          music.applyMix();
        }} />
      </Section>
    </div>
  );
}

let startOpts: A.ScenarioOptions & { seedText: string } = { stage: 'mid', difficulty: 'normal', mode: 'instant', style: 'good',
  seedText: '' };

function StartTab({ run }: { run: (label: string, fn: (p: (n: number) => void) => Promise<string | void>) => void }) {
  const o = startOpts;
  const set = (patch: Partial<typeof startOpts>) => ((startOpts = { ...startOpts, ...patch }), refresh());
  const stage = A.STAGES.find((x) => x.id === o.stage)!;
  const go = () =>
    run(o.mode === 'simulate' ? `Simulating ${stage.day} days as ${o.style}` : `Building ${stage.name}`, async (progress) => {
      const seed = o.seedText.trim() ? Number(o.seedText) : undefined;
      const { state, stopped } = await A.buildScenario({ ...o, seed }, progress);
      startGame(state);
      return `Started ${stage.name} (seed ${state.seed})${stopped ? `, stopped early: ${stopped}` : ''}`;
    });
  return (
    <>
      <Section title="Stage">
        <Seg value={o.stage} options={A.STAGES.map((x) => [x.id, x.name])} onPick={(v) => set({ stage: v as A.StageId })} />
        <p class="dev-note">{stage.desc}</p>
      </Section>
      <Section title="How to get there">
        <Seg
          value={o.mode}
          options={[
            ['instant', 'Instant'],
            ['simulate', 'Simulate'],
          ]}
          onPick={(v) => set({ mode: v as 'instant' | 'simulate' })}
        />
        <p class="dev-note">
          {o.mode === 'instant'
            ? 'Fakes it: lays the standard base, sets level, crew and cash, warps the date. Fast but tidy.'
            : 'Actually plays every day with the playstyle below. Slow (a few seconds per 30 days) but the state is real.'}
        </p>
        {o.mode === 'simulate' && (
          <div class="dev-row">
            <span class="dev-label">Play as</span>
            <Seg value={o.style} options={PLAYSTYLES.map((p) => [p.id, p.name])} onPick={(v) => set({ style: v as Playstyle })} />
          </div>
        )}
      </Section>
      <Section title="Game">
        <div class="dev-row">
          <span class="dev-label">Difficulty</span>
          <Seg
            value={o.difficulty}
            options={[
              ['easy', 'Easy'],
              ['normal', 'Normal'],
              ['hard', 'Hard'],
            ]}
            onPick={(v) => set({ difficulty: v as Difficulty })}
          />
        </div>
        <label class="dev-row">
          <span class="dev-label">Seed</span>
          <input class="dev-input" placeholder="random" value={o.seedText}
            onInput={(e) => set({ seedText: (e.target as HTMLInputElement).value })}
          />
          {app.state && <Btn label="Use current" onClick={() => set({ seedText: String(app.state!.seed) })} />}
        </label>
      </Section>
      <div class="dev-actions">
        <Btn label={`Start ${stage.name}`} tone="on" onClick={go} />
      </div>
      <p class="dev-note">
        Heads up: the game autosaves daily, so a sandbox overwrites your normal Continue save. Snapshot first if you care.
      </p>
    </>
  );
}

function StateTab({ s }: { s: GameState }) {
  const susLvl = SUSPICION_LEVELS[suspicionLevel(s.suspicion)].name;
  const res = (k: A.Resource) => (n: number) => A.setResource(s, k, n);
  return (
    <>
      <Section title="Resources">
        <NumField label="Cash" value={Math.floor(s.cash)} step={100} onSet={res('cash')} hint={`bid $${auctionBid(s).toLocaleString()}`} />
        <NumField label="Food" value={s.food} step={5} onSet={res('food')} />
        <NumField label="Parts" value={s.parts} step={10} onSet={res('parts')} />
        <NumField label="Goods" value={s.goods} step={5} onSet={res('goods')} />
      </Section>
      <Section title="Meters">
        <NumField label="Suspicion" value={Math.round(s.suspicion)} step={10} onSet={res('suspicion')} hint={susLvl} />
        <div class="dev-seg dev-indent">
          {SUSPICION_LEVELS.map((l) => <Btn label={l.name} title={l.desc} onClick={act((x) => A.setResource(x, 'suspicion', l.at + 2))} />)}
        </div>
        <NumField label="Mood" value={Math.round(s.mood)} step={10} onSet={res('mood')} />
        <NumField label="Misery" value={s.miserable} step={1} onSet={res('miserable')} hint="18 = someone quits" />
        <NumField label="Mall hp" value={s.mallHealth} step={0.05} onSet={res('mallHealth')} hint="lowers the bid" />
      </Section>
      <Section title={`Level ${s.level}: ${levelsFor(s)[s.level - 1].title}`}>
        <div class="dev-seg">
          {levelsFor(s).map((l, i) => (
            <button class={`btn small ${s.level === i + 1 ? 'on' : 'ghost'}`} title={`${l.title} ($${l.earned})`}
              onClick={act((x) => A.setLevel(x, i + 1))}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <Btn label="Finish tutorial goals" onClick={act(A.completeObjectives, 'Tutorial goals done')} />
      </Section>
      <Section title="Stamps">
        <div class="dev-grid">
          {A.STAMPS.map((p) => <Btn label={p.name} title={p.desc} onClick={act(p.apply, p.name)} />)}
        </div>
      </Section>
      <Section title="Cheats (held every frame)">
        {(
          [
            ['lockSuspicion', 'Lock suspicion at current value'],
            ['infiniteCash', 'Infinite cash'],
            ['noHunger', 'No hunger'],
            ['fullEnergy', 'Crew never tires'],
            ['noHeat', 'Crew never builds Heat'],
          ] as [keyof Cheats, string][]
        ).map(([k, label]) => (
          <label class="dev-check">
            <input type="checkbox" checked={dev.cheats[k]}
              onChange={(e) => (setCheat(k, (e.target as HTMLInputElement).checked), refresh())}
            />
            {label}
          </label>
        ))}
      </Section>
      <Section title="Unstick">
        <div class="dev-grid">
          <Btn label={`Clear modals (${s.modals.length})`} onClick={act((x) => void (x.modals = []))} />
          <Btn label="Undo game over" onClick={act((x) => (x.over ? void (x.over = null) : 'Game is not over'))} />
          <Btn label="Clear inspections" onClick={act((x) => void (x.inspections = []))} />
        </div>
      </Section>
    </>
  );
}

const PHASES: [Phase, string][] = [
  ['night', 'Night'],
  ['morning', 'Morning'],
  ['open', 'Open'],
  ['closing', 'Closing'],
];

let warpDay = '';
let warpHour = '22';

function TimeTab({ s, run }: { s: GameState; run: (label: string, fn: (p: (n: number) => void) => Promise<string | void>) => void }) {
  const style = dev.autoplay;
  const ff = (label: string, minutes: number) => () =>
    run(label, async (p) => {
      const r = await simulate(s, minutes, style, p);
      return r.stopped ? `Stopped after ${Math.round(r.minutes / 60)}h: ${r.stopped}` : `${label}: done`;
    });
  return (
    <>
      <Section title="Now">
        <p class="dev-now">
          <b>{formatDate(dayOf(s.time))}</b> · {formatClock(s.time)} · {phaseAt(s.time)} · {seasonName(dayOf(s.time))} · day {dayOf(s.time)}
        </p>
      </Section>
      <Section title="Speed">
        <div class="dev-seg">
          <button class={`btn small ${app.paused ? 'on' : 'ghost'}`} onClick={() => ((app.paused = !app.paused), refresh())}>
            {app.paused ? 'Paused' : 'Pause'}
          </button>
          {[...SPEEDS, 20, 60].map((n) => (
            <button class={`btn small ${currentSpeed(s) === n ? 'on' : 'ghost'}`} onClick={() => selectSpeed(s, n)}>
              {n}×
            </button>
          ))}
        </div>
      </Section>
      <Section title="Fast-forward (the sim really runs)">
        <p class="dev-note">
          {style ? `Modals answered as ${style} (autoplay).` : 'Stops at the first modal. Turn on autoplay to push through.'}
        </p>
        <div class="dev-grid">
          {PHASES.map(([ph, label]) => (
            <Btn
              label={`→ ${label}`}
              onClick={() =>
                run(`Skipping to ${label}`, async () => {
                  const r = await A.skipToPhase(s, ph, style);
                  return r.stopped ? `Stopped: ${r.stopped}` : `Now ${formatClock(s.time)}`;
                })}
            />
          ))}
          <Btn label="+1 hour" onClick={ff('+1 hour', 60)} />
          <Btn label="+1 day" onClick={ff('+1 day', 1440)} />
          <Btn label="+7 days" onClick={ff('+7 days', 7 * 1440)} />
        </div>
      </Section>
      <Section title="Warp (instant, skips events)">
        <p class="dev-note">Skipped scripted events don't fire, except store closures, which are replayed. Crew are sent home.</p>
        <div class="dev-row">
          <span class="dev-label">Day</span>
          <input class="dev-input short" placeholder={String(dayOf(s.time))} value={warpDay}
            onInput={(e) => (warpDay = (e.target as HTMLInputElement).value)}
          />
          <span class="dev-label">Hour</span>
          <input class="dev-input short" value={warpHour} onInput={(e) => (warpHour = (e.target as HTMLInputElement).value)} />
          <Btn
            label="Warp"
            onClick={act((x) => {
              const d = Number(warpDay || dayOf(x.time));
              if (!(d >= 0 && d <= 91)) return 'Day must be 0–91';
              A.warpToDay(x, d, Number(warpHour) || 0);
            }, 'Warped')}
          />
        </div>
        <div class="dev-grid">
          {A.DATES.map((d) => (
            <Btn label={d.name} title={`${formatDate(d.day)} ${d.hour}:00`}
              onClick={act((x) => A.warpToDay(x, d.day, d.hour), `Warped to ${d.name}`)}
            />
          ))}
        </div>
      </Section>
    </>
  );
}

let addArchetype = '';

function BatEditor({ c }: { c: Crew }) {
  const state = (action: A.BatAction) => act((s) => A.setBatState(s, c, action));
  const setHeat = (value: number) => A.setBatStat(c, 'heat', value);
  const unlock = (key: 'noHeat' | 'fullEnergy') => act(() => setCheat(key, false));
  return (
    <div class="dev-bat-editor">
      {dev.cheats.noHeat
        ? <Btn label="Disable crew Heat lock" onClick={unlock('noHeat')} />
        : (
          <>
            <NumField label="Heat" value={c.heat} step={5} hint={coverState(c)} onSet={setHeat} />
            <div class="dev-seg">
              <Btn label="0" onClick={act(() => setHeat(0))} />
              <Btn label="5 · Bar" onClick={act(() => setHeat(5))} />
              <Btn label={`${HEAT_NOTICED} · Noticed`} onClick={act(() => setHeat(HEAT_NOTICED))} />
              <Btn label={`${HEAT_WANTED} · Wanted`} onClick={act(() => setHeat(HEAT_WANTED))} />
              <Btn label="100" onClick={act(() => setHeat(100))} />
            </div>
          </>
        )}
      {dev.cheats.fullEnergy
        ? <Btn label="Disable crew Energy lock" onClick={unlock('fullEnergy')} />
        : <NumField label="Energy" value={c.energy} step={10} onSet={(v) => A.setBatStat(c, 'energy', v)} />}
      <NumField label="Detect %" value={c.detect * 100} step={10} onSet={(v) => A.setBatStat(c, 'detect', v / 100)} />
      <NumField label="Stealth" value={c.stealth} onSet={(v) => A.setBatStat(c, 'stealth', v)} />
      <NumField label="Charm" value={c.charm} onSet={(v) => A.setBatStat(c, 'charm', v)} />
      <NumField label="Handy" value={c.handy} onSet={(v) => A.setBatStat(c, 'handy', v)} />
      <div class="dev-row">
        {c.state === 'away'
          ? <Btn label="Release" onClick={state('release')} />
          : (
            <>
              <Btn label="Idle at hatch" title="Teleport home" onClick={state('home')} />
              <Btn label="Call off" title="Rest for this shift" onClick={state('recall')} />
              {c.layer === 0 && <Btn label="Flee" onClick={state('flee')} />}
              <Btn label="Caught" title="Trigger arrest and bail" onClick={state('caught')} />
            </>
          )}
      </div>
    </div>
  );
}

function CrewTab({ s }: { s: GameState }) {
  const [editing, setEditing] = useState<number | null>(null);
  const toggleEditor = (id: number) => {
    if (editing === id) return setEditing(null);
    setEditing(id);
    app.view.selectedCrew = app.crewExpanded = id;
    refresh();
  };
  return (
    <>
      <Section title={`Crew (${s.crew.length})`}>
        <Btn label={app.paused ? 'Resume' : 'Pause'} onClick={() => ((app.paused = !app.paused), refresh())} />
        <div class="dev-crew">
          {s.crew.map((c) => (
            <div key={c.id}>
              <div class="dev-bat">
                <button
                  class="dev-bat-name"
                  title="Select and center on this Bat"
                  onClick={() => {
                    app.view.selectedCrew = c.id;
                    app.crewExpanded = c.id;
                    focusTile(Math.floor(c.x), Math.floor(c.y), c.layer);
                    refresh();
                  }}
                >
                  <b>{c.name}</b> <small>{c.archetype}</small>
                  <br />
                  <small>
                    {c.state} · {c.layer ? 'ceiling' : 'mall'} · E{Math.round(c.energy)} · H{Math.floor(c.heat)}
                  </small>
                </button>
                <Btn label={editing === c.id ? 'Done' : 'Edit'} onClick={() => toggleEditor(c.id)} />
                <Btn label="E↑" title="Full energy" onClick={act(() => void (c.energy = 100))} />
                <Btn label="H↓" title="Zero heat" onClick={act(() => void (c.heat = 0))} />
                <Btn label="×" tone="danger" title="Remove from crew" onClick={act((x) => A.removeBat(x, c.id))} />
              </div>
              {editing === c.id && <BatEditor c={c} />}
            </div>
          ))}
        </div>
      </Section>
      <Section title="Add a Bat">
        <div class="dev-row">
          <select class="dev-input" value={addArchetype} onChange={(e) => (addArchetype = (e.target as HTMLSelectElement).value)}>
            <option value="">random archetype</option>
            {A.ARCHETYPE_IDS.map((id) => <option value={id}>{id}</option>)}
          </select>
          <Btn label="Add" onClick={act((x) => void A.addBat(x, addArchetype), 'Bat added')} />
          <Btn label="+3" onClick={act((x) => void [0, 1, 2].forEach(() => A.addBat(x)), '3 Bats added')} />
        </div>
      </Section>
      <Section title="Everyone">
        <div class="dev-grid">
          <Btn label="Energize" onClick={act((x) => A.setAllCrew(x, { energy: 100 }))} />
          <Btn label="Exhaust" onClick={act((x) => A.setAllCrew(x, { energy: 8 }))} />
          <Btn label="Cool off" onClick={act((x) => A.setAllCrew(x, { heat: 0 }))} />
          <Btn label="Heat 80" onClick={act((x) => A.setAllCrew(x, { heat: 80 }))} />
          <Btn label="Teleport home" onClick={act(A.homeAll, 'Everyone is at the hatch')} />
          <Btn label="Release jailed" onClick={act(A.releaseAll)} />
        </div>
      </Section>
    </>
  );
}

let inspectNow = true;
let storeToClose = '';

function EventsTab({ s }: { s: GameState }) {
  const stores = A.closableStores(s);
  return (
    <>
      <Section title="Situations">
        <div class="dev-grid">
          {A.SITUATIONS.map((x) => <Btn label={x.name} title={x.desc} onClick={act(x.run, x.name)} />)}
        </div>
      </Section>
      <Section title="Inspection over home">
        <Seg
          value={inspectNow ? 'now' : 'morning'}
          options={[
            ['now', 'Start now'],
            ['morning', 'Next morning'],
          ]}
          onPick={(v) => (inspectNow = v === 'now')}
        />
        <div class="dev-grid">
          {A.INSPECTION_KINDS.map((k: InspectionKind) => (
            <Btn label={k}
              onClick={act((x) => (A.triggerInspection(x, k, inspectNow) ? undefined : 'Could not place one (no free room near home?)'),
                `${k} inspection scheduled`)}
            />
          ))}
        </div>
      </Section>
      <Section title="Close a store">
        <div class="dev-row">
          <select class="dev-input" value={storeToClose} onChange={(e) => (storeToClose = (e.target as HTMLSelectElement).value)}>
            <option value="">pick a store…</option>
            {stores.map((r) => <option value={r.id}>{r.name}</option>)}
          </select>
          <Btn label="Close" onClick={act((x) => (storeToClose ? void closeStore(x, storeToClose) : 'Pick a store'))} />
        </div>
      </Section>
      <Section title="Hijinx">
        <div class="dev-grid">
          {HIJINX_KEYS.map((k) => <Btn label={k} onClick={act((x) => (A.fireHijinx(x, k) ? undefined : 'No Bat available'))} />)}
        </div>
      </Section>
      <Section title="Random events">
        <div class="dev-grid">
          {devEvents.random().map((k) => (
            <Btn label={k}
              onClick={act((x) => (A.fireRandom(x, k) ? undefined : `${k}: conditions weren't met, fired anyway`), `Fired ${k}`)}
            />
          ))}
        </div>
      </Section>
      <Section title="Scripted (fire now, or warp to 1h before)">
        <div class="dev-script">
          {devEvents.scripted(s).map((e) => (
            <div class={`dev-script-row ${s.flags[`ev_${e.key}`] ? 'seen' : ''}`}>
              <span>
                d{e.day} {String(e.hour).padStart(2, '0')}:00 <b>{e.key}</b>
              </span>
              <Btn label="Fire" onClick={act((x) => A.fireScripted(x, e.key), `Fired ${e.key}`)} />
              <Btn
                label="Go"
                onClick={act((x) => {
                  A.warpTo(x, e.day * 1440 + (e.hour - 1) * 60);
                  delete x.flags[`ev_${e.key}`]; // let it fire again even if it already ran
                }, `Warped to 1h before ${e.key}`)}
              />
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}

let snapName = '';

function SavesTab({ s }: { s: GameState | null }) {
  const snaps = Snap.listSnaps();
  const load = (fn: () => GameState | Promise<GameState>, label: string) => async () => {
    try {
      startGame(await fn());
      say(`Loaded ${label}`);
    } catch (e) {
      say(`Load failed: ${(e as Error).message}`, true);
    }
  };
  return (
    <>
      {s && (
        <Section title="Snapshot current game">
          <div class="dev-row">
            <input class="dev-input" placeholder={`day${dayOf(s.time)}-lv${s.level}`} value={snapName}
              onInput={(e) => (snapName = (e.target as HTMLInputElement).value)}
            />
            <Btn
              label="Save"
              tone="on"
              onClick={() => {
                const name = snapName.trim() || `day${dayOf(s.time)}-lv${s.level}`;
                try {
                  Snap.saveSnap(name, s);
                  snapName = '';
                  say(`Saved "${name}"`);
                } catch (e) {
                  say(`Save failed (storage full?): ${(e as Error).message}`, true);
                }
                refresh();
              }}
            />
          </div>
        </Section>
      )}
      <Section title={`Snapshots (${snaps.length})`}>
        {!snaps.length && <p class="dev-note">None yet. They live in this browser's localStorage, separate from the real save.</p>}
        {snaps.map((m) => (
          <div class="dev-script-row">
            <span>
              <b>{m.name}</b>
              <br />
              <small>
                {m.date} · Lv{m.level} · ${m.cash.toLocaleString()} · {m.crew} Bats
              </small>
            </span>
            <Btn label="Load" onClick={load(() => Snap.loadSnap(m.name), m.name)} />
            <Btn label="×" tone="danger" onClick={() => (Snap.deleteSnap(m.name), refresh())} />
          </div>
        ))}
      </Section>
      <Section title="Files (share a repro)">
        <div class="dev-grid">
          {s && <Btn label="Export .json" onClick={() => Snap.exportFile(s)} />}
          <Btn label="Import .json" onClick={load(Snap.importFile, 'file')} />
        </div>
      </Section>
    </>
  );
}
