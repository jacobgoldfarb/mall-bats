import type { GameState, Modal } from '../game/state';
import { dayOf, formatDate } from '../game/time';
import { crewSprite } from '../render/renderer';
import { Icon } from './icons';
import { BuildIcon, Portrait } from './widgets';

const images = import.meta.glob<string>('../assets/{stories,scenes,jobs,badges}/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const jobArt = (id: string) => images[`../assets/jobs/${id}.png`];

export function Scene({ name, class: style }: { name: string; class: string }) {
  return <img class={`scene ${style}`} src={images[`../assets/scenes/${name}.png`]} draggable={false} alt="" />;
}

export function Badge({ id, size = 24 }: { id: string; size?: number }) {
  const src = images[`../assets/badges/${id}.png`];
  return src ? <img class="icon" src={src} width={size} height={size} draggable={false} alt="" /> : <Icon name="trophy" size={size} />;
}

const HIJINX = new Set(['wallet', 'mannequin', 'pretzel', 'ferret', 'psychic', 'mallwalkers', 'vent', 'hotdog', 'furby', 'glamour']);

export function DogPhoto({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 28" width={size} height={size * 7 / 6} role="img" aria-label="A Polaroid of a dog with one brown ear"
      style={{ transform: 'rotate(9deg)', flexShrink: 0, alignSelf: 'center' }} shape-rendering="crispEdges"
    >
      <path fill="#fff6de" d="M0 0h24v28H0z" />
      <path fill="#78c5c4" d="M2 2h20v20H2z" />
      <path fill="#638553" d="M2 16h20v6H2z" />
      <path fill="#532e36" d="M4 6h5V5h7v1h4v9h-3v7H7v-7H4z" />
      <path fill="#fff3d6" d="M5 7h4V6h6v1h3v7h-2v2h-1v2H9v-2H8v-2H5zM8 20h8v2H8z" />
      <path fill="#b86a37" d="M14 7h5v7h-2v-1h-4V9h1z" />
      <path fill="#302035" d="M8 10h2v2H8zM14 10h2v2h-2zM10 13h4v2h-4zM11 15h2v1h-2z" />
      <path fill="#ff6376" d="M11 16h2v2h-2zM8 18h8v2H8z" />
      <path fill="#e8a837" d="M11 20h2v2h-2z" />
      <path fill="#564156" d="M8 24h7v1H8zM16 24h1v1h-1z" />
    </svg>
  );
}

export function StoryArt({ s, modal }: { s: GameState; modal: Modal }) {
  const { data, choices } = modal;
  // Existing saves may still share the ladder and Gary art between two scenes.
  const action = choices[0]?.action;
  const art = action === 'laststand' ? 'laststand' : action === 'xmasgary' ? 'christmas' : modal.art;
  const src = images[`../assets/stories/${art}.png`];
  if (art === 'floorModel' || art === 'employee') {
    const bat = typeof action === 'object' && action.type === 'hijinx' && s.crew.find((c) => c.id === action.crewId);
    return (
      <div class="modal-art">
        <BuildIcon type={art === 'employee' ? 'portrait' : 'futon'} size={128} portraitSprite={bat ? crewSprite(bat) : undefined} />
      </div>
    );
  }
  if (art === 'workshop' || art === 'openMic')
    return (
      <div class="modal-art">
        <img class="scene" height={116} src={jobArt(art === 'workshop' ? 'tinker' : 'busk')} alt="" />
      </div>
    );
  if (art === 'wallet')
    return (
      <div class="modal-art">
        <Icon name="art.wallet" size={128} />
        <DogPhoto size={66} />
      </div>
    );
  if (!src)
    return (
      <div class="modal-art">
        <Icon name={`art.${art && HIJINX.has(art) ? art : 'pager'}`} size={128} />
      </div>
    );

  // Saves from before mugshots still carry the Bat's ID in the bail action.
  const caught = art === 'caught'
    && s.crew.find((c) => c.id === (data?.crewId ?? (typeof action === 'object' && 'crewId' in action ? action.crewId : undefined)));
  const visitor = art === 'recruit' && s.ladder.find((v) => v.id === data?.visitor)?.candidate;
  return (
    <div class="story" aria-hidden="true">
      <img class="scene" src={src} alt="" draggable={false} />
      {caught && (
        <div class="mugshot">
          <Portrait look={caught.look} sprite={crewSprite(caught)} size={108} bg={null} />
          <span>{caught.name}</span>
        </div>
      )}
      {visitor && (
        <div class="peeking">
          <Portrait look={visitor.look} sprite={crewSprite(visitor)} size={144} bg={null} />
        </div>
      )}
    </div>
  );
}

export function CrewPhoto({ s }: { s: GameState }) {
  if (!s.crew.length) return null;
  const size = Math.min(132, Math.floor(550 / (s.crew.length * 0.68 + 0.32)));
  return (
    <div class="crew-photo" role="img" aria-label={s.crew.map((c) => c.name).join(', ')}>
      <Scene name="atrium" class="photo-backdrop" />
      {s.crew.map((c) => (
        <div key={c.id} title={c.name} style={{ marginInline: `${-size * 0.16}px` }}>
          <Portrait look={c.look} sprite={crewSprite(c)} size={size} bg={null} full />
        </div>
      ))}
      <time>{formatDate(dayOf(s.time))}</time>
    </div>
  );
}
