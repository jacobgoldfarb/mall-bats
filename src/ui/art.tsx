import dogPhoto from '../assets/sprites/fixture.photo.png';
import type { GameState, Modal } from '../game/state';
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
    <img class="icon" src={dogPhoto} width={size} height={size * 7 / 6} alt="A Polaroid of a dog with one brown ear"
      style={{ transform: 'rotate(9deg)', flexShrink: 0, alignSelf: 'center' }}
    />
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
        <Icon name={art && HIJINX.has(art) ? `art.${art}` : 'phone'} size={128} />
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
