import { render } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { ASSETS, type AssetSpec } from '../art/assets';
import { styleNeighbours } from '../art/neighbours';
import { REQUIRED_REAR } from '../art/rotations';
import { uniformVariants } from './render/uniformPalette';
import { LAYOUT } from './game/layout';
import { selection } from '../art/selection';
import { MODELS, isOriginal, variants, type Candidate, type Catalogue, type Sprite } from './art-review-data';
import { Frame, Stage, type Motion } from './art-review-stage';
import '@fontsource/jersey-10/latin-400.css';
import './art-review.css';

const DIRECTIONS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
const CATEGORIES = ['prop', 'ceiling', 'floor', 'character', 'icon'];
const INITIAL = 'fixture.fountain';

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch('/__art/' + path,
    body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function describe(sprite?: Sprite) {
  if (!sprite) return '';
  return `${sprite.w} × ${sprite.h}${sprite.pose ? ' · foot ' + sprite.pose.footY : sprite.base ? ' · base ' + sprite.base : ''}`;
}

function shuffle(list: number[]) {
  const result = list.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function usePreviews(id: string, indices: number[], flip: boolean, uniform: string) {
  const [items, setItems] = useState<Candidate[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const signature = indices.join(',');
  useEffect(() => {
    let stale = false;
    setItems([]);
    setErrors([]);
    for (const index of indices) {
      api<Candidate>(`preview?id=${id}&index=${index}&flip=${flip}&uniform=${encodeURIComponent(uniform)}`)
        .then((result) => {
          if (!stale) setItems((prev) => [...prev, result]);
        })
        .catch((error) => {
          if (!stale) setErrors((prev) => [...prev, error.message]);
        });
    }
    return () => {
      stale = true;
    };
  }, [id, signature, flip, uniform]);
  return { items, errors };
}

function Studio({ spec, data, busy, submit, blind, setBlind, zoom, setZoom, dark, setDark }: {
  spec: AssetSpec;
  data: Catalogue;
  busy: boolean;
  submit: (path: string, body: unknown) => Promise<void>;
  blind: boolean;
  setBlind: (value: boolean) => void;
  zoom: number;
  setZoom: (value: number) => void;
  dark: boolean;
  setDark: (value: boolean) => void;
}) {
  const { id, category } = spec;
  const indices = data.candidates[id] ?? [];
  const expected = data.selections[id] ?? null;
  const { picks = [], flip: savedFlip = false } = selection(expected) ?? {};
  const automatic = category === 'character' && !spec.sheet && !picks.length && indices.includes(0);
  const sheet = category === 'character' && spec.sheet;
  const slots = variants(spec);
  const [slot, setSlot] = useState(0);
  const [flip, setFlip] = useState(savedFlip);
  const [rear, setRear] = useState(false);
  const [guides, setGuides] = useState(false);
  const [context, setContext] = useState(true);
  const [model, setModel] = useState('canvas' in spec && data.built[id]?.length ? 'pro' : '');
  const [reference, setReference] = useState('');
  const bed = id.replace(/\.sleeper2?$/, '');
  const bedViews = data.built[bed + '.sleeper'] ? [bed, bed + '.sleeper', bed + '.sleeper2'] : [];
  const requiredRear = REQUIRED_REAR.includes(id);
  const [motion, setMotion] = useState<Motion>({ direction: 0, cycle: category === 'character' && spec.walk === false ? 'idle' : 'walk',
    tick: 0 });
  const [play, setPlay] = useState(true);
  const order = useMemo(() => blind ? shuffle(indices) : indices, [blind, indices.join(',')]);
  const [focus, setFocus] = useState<number>();
  const unpicked = order.slice().reverse().find((n) => !picks.includes(n));
  const index = focus ?? (blind ? order[0] : requiredRear ? picks[slot] ?? unpicked : unpicked) ?? order[0];
  useEffect(() => {
    // Keep the judged candidate on stage when revealing its identity.
    if (blind) setFocus(index);
  }, [blind, index]);
  const label = (n: number) => blind ? String.fromCharCode(65 + order.indexOf(n)) : '#' + n;
  const uniforms = category === 'character' ? uniformVariants(id) : [];
  const [uniform, setUniform] = useState('');
  const { items, errors } = usePreviews(id, indices, flip, uniform);
  const find = (n: number) => items.find((item) => item.index === n);
  const active = find(index);
  const other = order.find((n) => n !== index);
  const neighbours = styleNeighbours(id).filter((other) => data.built[other]?.length);
  const pinned = !reference
    ? (blind && other !== undefined ? find(other) : data.built[id]?.[slot])
    : bedViews.includes(reference)
    ? data.built[reference]?.[slot]
    : neighbours.includes(reference)
    ? data.built[reference][0]
    : find(Number(reference));
  const pose = active?.pose;
  const frames = pose && motion.cycle !== 'idle' ? pose[motion.cycle] : 0;
  useEffect(() => {
    if (!play || !frames) return;
    const timer = setInterval(() => setMotion((m) => ({ ...m, tick: (m.tick + 1) % frames })), 140);
    return () => clearInterval(timer);
  }, [play, frames]);
  const view = { zoom, dark, guides, context, rear };
  const missingRear = requiredRear && !active?.rear;
  const picked = picks[slot] === index && savedFlip === flip;
  const duplicate = picks.includes(index) && picks[slot] !== index;
  const next = picks.slice();
  next[slot] = index;
  const save = (values: number[]) => submit('selections', { id, expected, picks: values, flip });
  const job = data.jobs[id];
  const modelName = (item: Candidate) => item.model ?? (isOriginal(spec) ? 'Original' : category === 'character' ? 'Character' : 'Legacy');
  const controls = (
    <div class="row controls">
      <div class="toggle">{[1, 2].map((z) => <button aria-pressed={zoom === z} onClick={() => setZoom(z)}>{z}×</button>)}</div>
      <div class="toggle">
        {['Light', 'Dark'].map((v, i) => <button aria-pressed={dark === !!i} onClick={() => setDark(!!i)}>{v}</button>)}
      </div>
      {category !== 'icon' && <button aria-pressed={context} onClick={() => setContext(!context)}>Neighbours</button>}
      <button aria-pressed={guides} onClick={() => setGuides(!guides)}>Anchors</button>
      {(pinned?.rear || items.some((c) => c.rear)) && <button aria-pressed={rear} onClick={() => setRear(!rear)}>Rear</button>}
      {category !== 'character' && category !== 'floor' && (
        <button aria-pressed={flip} onClick={() => setFlip(!flip)}>{slots > 1 ? 'Flip all fronts' : 'Flip front'}</button>
      )}
    </div>
  );
  return (
    <article>
      <div class="row spread">
        <div>
          <div class="eyebrow">{category} / {id.split('.').slice(0, -1).join('.')}</div>
          <h2>{id.split('.').at(-1)?.replaceAll('_', ' ')}</h2>
        </div>
        {controls}
      </div>
      <p>{spec.subject}{'quirk' in spec && spec.quirk && ' · ' + spec.quirk}</p>
      <div class="compare">
        <section>
          <div class="row spread cap">
            <select aria-label="Reference" value={reference} onChange={(e) => setReference(e.currentTarget.value)}>
              <option value="">
                {blind && other !== undefined
                  ? 'Candidate ' + label(other) + ' (auto)'
                  : 'Last build' + (slots > 1 ? ' · slot ' + (slot + 1) : '')}
              </option>
              {bedViews.map((view, i) =>
                data.built[view]?.[slot]
                && <option value={view}>{['Empty', 'One sleeper', 'Two sleepers'][i]}</option>
              )}
              {neighbours.length > 0 && (
                <optgroup label="Style references">
                  {neighbours.map((key) => <option value={key}>{key}</option>)}
                </optgroup>
              )}
              {order.map((n) => <option value={n}>Candidate {label(n)}</option>)}
            </select>
            <code>{describe(pinned)}</code>
          </div>
          <Stage {...{ id, sprite: pinned, view, built: data.built, motion }} />
        </section>
        <section class="proposal">
          <div class="row spread cap">
            <strong>{active ? 'Candidate ' + label(active.index) : indices.length ? 'Preparing…' : 'No candidates'}</strong>
            {uniforms.length > 0 && (
              <label>
                Uniform{' '}
                <select aria-label="Uniform" value={uniform} onChange={(e) => setUniform(e.currentTarget.value)}>
                  <option value="">Default</option>
                  {uniforms.map((item) => (
                    <option value={item.id}>{LAYOUT.rooms.find((r) => r.id === item.room)?.name ?? item.room}</option>
                  ))}
                </select>
              </label>
            )}
            <code>{describe(active)}</code>
          </div>
          <Stage {...{ id, sprite: active, view, built: data.built, motion }} />
        </section>
      </div>
      {active && pose && (
        <section class="motion">
          <div class="row">
            <div class="toggle">
              {(['idle', 'walk', 'sneak'] as const).map((cycle) => (
                <button aria-pressed={motion.cycle === cycle} disabled={cycle !== 'idle' && !pose[cycle]}
                  onClick={() => setMotion({ ...motion, cycle, tick: 0 })}
                >
                  {cycle}
                </button>
              ))}
            </div>
            {frames > 0 && (
              <>
                <button onClick={() => setPlay(!play)}>{play ? 'Pause' : 'Play'}</button>
                <input aria-label="Frame" type="range" min="0" max={frames - 1} value={motion.tick % frames} onInput={(e) => {
                  setPlay(false);
                  setMotion({ ...motion, tick: +e.currentTarget.value });
                }} />
                <code>{motion.tick % frames + 1} / {frames}</code>
              </>
            )}
          </div>
          <div class="directions">
            {DIRECTIONS.map((dir, direction) => (
              <button aria-pressed={motion.direction === direction} onClick={() => setMotion({ ...motion, direction })}>
                <Frame sprite={active} zoom={zoom} motion={{ ...motion, direction }} />
                {dir}
              </button>
            ))}
          </div>
        </section>
      )}
      {errors.map((error) => <p role="alert">{error}</p>)}
      {active && (
        <div class="row spread decision">
          <div class="row">
            <span class="swatches">{active.colors.map((color) => <i title={color} style={{ backgroundColor: color }} />)}</span>
            <code>{active.colors.length} colours</code>
            {active.touchesEdge && <b>Touches edge</b>}
            {active.oversized && <b>Over target width</b>}
            {missingRear && <b>Rear required</b>}
            {flip !== savedFlip && active.rear && <b>Rear stays fixed</b>}
          </div>
          {blind ? <button class="primary" onClick={() => setBlind(false)}>Reveal {label(index)}</button> : !sheet && (
            <div class="row">
              {slots > 1 && (
                <select aria-label="Variant slot" value={slot} onChange={(e) => {
                  const target = +e.currentTarget.value;
                  setSlot(target);
                  if (picks.includes(index)) setFocus(picks[target]);
                }}>
                  {Array.from({ length: slots }, (_, v) => (
                    <option value={v} disabled={v > picks.length}>
                      Slot {v + 1}
                      {picks[v] !== undefined && !blind ? ' · ' + label(picks[v]) : ''}
                    </option>
                  ))}
                </select>
              )}
              {category === 'character' && picks.length > 0 && indices.includes(0) && (
                <button class="quiet" onClick={() => save([])} disabled={busy}>
                  Use default
                </button>
              )}
              <button class="primary" disabled={busy || picked || duplicate || missingRear} onClick={() => {
                setFocus(index);
                save(next);
              }}>
                {picked ? 'Saved' : duplicate ? 'In another slot' : 'Save ' + label(index)}
              </button>
            </div>
          )}
        </div>
      )}
      <div class="row spread tray">
        <h3>
          Candidates <code>{indices.length}</code>
        </h3>
        {!isOriginal(spec) && !blind && (
          <div class="row">
            {job && <span role="status">{job}</span>}
            {category !== 'character' && (
              <select aria-label="Generation model" value={model} onChange={(e) => setModel(e.currentTarget.value)}>
                <option value="">Auto model</option>
                {MODELS.map((m) => <option value={m}>{m}</option>)}
              </select>
            )}
            <button disabled={busy || job === 'running'} onClick={() => submit('generate', { id, model })}>
              Generate {category === 'character' ? 1 : 2}
            </button>
          </div>
        )}
      </div>
      <div class="cards">
        {order.map((n) => {
          const item = find(n);
          const current = picks.includes(n);
          return (
            <button class="card" aria-pressed={n === index} key={n} disabled={!item} onClick={() => {
              setFocus(n);
              if (current && !blind) setSlot(picks.indexOf(n));
            }}>
              <span class="row spread">
                <strong>{label(n)}</strong>
                {!blind && (
                  <small>
                    {sheet
                      ? 'Sheet'
                      : current
                      ? slots > 1 ? 'Slot ' + (picks.indexOf(n) + 1) : 'Saved'
                      : automatic && n === 0
                      ? 'Default'
                      : item && modelName(item)}
                  </small>
                )}
              </span>
              <span class="thumb">
                {item && <Frame sprite={item} zoom={Math.max(item.w, item.h) > 70 ? 1 : 2} motion={motion} rear={rear && !!item.rear} />}
              </span>
              <small>
                {item
                  && (item.touchesEdge
                    ? 'Edge contact'
                    : item.oversized
                    ? 'Over target width'
                    : item.rear
                    ? 'Front + rear'
                    : item.w + ' × ' + item.h)}
              </small>
            </button>
          );
        })}
      </div>
      {active && !blind && (
        <details>
          <summary>{modelName(active)}{active.seed != null ? ' · Seed ' + active.seed : ''} · Source</summary>
          <p>{active.prompt ?? spec.subject}</p>
          {category !== 'character' && <img class="raw" alt="Raw candidate" src={`/art/raw/${id}/${index}.png`} />}
        </details>
      )}
    </article>
  );
}

function Review() {
  const [data, setData] = useState<Catalogue>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [id, setId] = useState(location.hash.slice(1) || INITIAL);
  const [blind, setBlind] = useState(false);
  const [dark, setDark] = useState(false);
  const [zoom, setZoom] = useState(2);
  const refresh = async (poll = false) => {
    const incoming = await api<Catalogue>('catalogue');
    setData((old) => poll && old ? { ...incoming, selections: old.selections } : incoming);
  };
  useEffect(() => {
    const navigate = () => setId(location.hash.slice(1) || INITIAL);
    window.addEventListener('hashchange', navigate);
    refresh().catch((e) => setError(e.message));
    const poll = setInterval(() => refresh(true).catch((e) => setError(e.message)), 5000);
    return () => {
      clearInterval(poll);
      window.removeEventListener('hashchange', navigate);
    };
  }, []);
  const submit = async (path: string, body: unknown) => {
    setBusy(true);
    setError('');
    try {
      await api(path, body);
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  function source(spec: AssetSpec) {
    const files = data?.candidates[spec.id] ?? [];
    const picks = selection(data?.selections[spec.id])?.picks ?? [];
    if (spec.category === 'character' && spec.sheet && files.length) return 'Sheet';
    if (spec.category === 'character' && !picks.length && files.includes(0)) return 'Default';
    return picks.length === variants(spec) && picks.every((n) => files.includes(n)) ? 'Picked' : 'Unpicked';
  }
  const ready = (spec: AssetSpec) => source(spec) !== 'Unpicked';
  const visible = ASSETS.filter((a) =>
    (!category || a.category === category)
    && (!status || (status === 'options' ? (data?.candidates[a.id]?.length ?? 0) > variants(a) : source(a) === status))
    && `${a.id} ${a.subject}`.toLowerCase().includes(query.trim().toLowerCase())
  );
  const spec = visible.find((a) => a.id === id) ?? visible[0];
  const building = data?.jobs.build === 'running';
  useEffect(() => {
    document.querySelector('nav [aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [spec?.id, !!data]);
  return (
    <>
      <header class="row spread">
        <h1>
          Mall Bats <span>Art Review</span>
        </h1>
        <div class="row">
          <a href="/art/reference-guide.png" target="_blank" rel="noreferrer">Reference sheet ↗</a>
          {data?.jobs.build && <span role="status">Build {data.jobs.build}</span>}
          <button aria-pressed={blind} onClick={() => setBlind(!blind)}>Blind review</button>
          <button class="primary" disabled={busy || building || !data} onClick={() => submit('build', {})}>Build sprites</button>
        </div>
      </header>
      {error && (
        <div role="alert" class="row alert">
          {error}
          <button onClick={() => location.reload()}>Reload</button>
        </div>
      )}
      <main>
        <aside>
          <div class="library">
            <input type="search" value={query} placeholder="Find asset or subject" aria-label="Search assets"
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
            <div class="row">
              <select aria-label="Category" value={category} onChange={(e) => setCategory(e.currentTarget.value)}>
                <option value="">All types</option>
                {CATEGORIES.map((c) => <option value={c}>{c}</option>)}
              </select>
              <select aria-label="Status" value={status} onChange={(e) => setStatus(e.currentTarget.value)}>
                <option value="">All picks</option>
                <option value="Unpicked">Unpicked</option>
                <option value="Picked">Picked</option>
                <option value="Default">Defaults</option>
                <option value="Sheet">Sheets</option>
                <option value="options">Alternates</option>
              </select>
            </div>
            <div class="row spread eyebrow">
              <span>{visible.length} assets</span>
              <span>{visible.filter(ready).length} ready</span>
            </div>
          </div>
          <nav aria-label="Asset library" class="asset-library">
            {visible.map((a) => (
              <a key={a.id} class="asset-link" href={'#' + a.id} aria-current={spec?.id === a.id ? 'true' : undefined}
                data-source={source(a)} title={a.id + ' · ' + source(a)}
              >
                <span class="asset-name">{a.id}</span>
                <small class="asset-count">{data?.candidates[a.id]?.length}</small>
              </a>
            ))}
          </nav>
        </aside>
        {data && spec
          ? <Studio key={spec.id} {...{ spec, data, busy: busy || building, submit, blind, setBlind, zoom, setZoom, dark, setDark }} />
          : <div class="empty">{data ? 'No matches' : 'Loading catalogue…'}</div>}
      </main>
    </>
  );
}
render(<Review />, document.getElementById('review')!);
