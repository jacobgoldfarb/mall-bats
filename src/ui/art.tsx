import type { GameState, Modal } from '../game/state';
import { dayOf, formatDate } from '../game/time';
import { crewSprite } from '../render/renderer';
import { Icon } from './icons';
import { Portrait } from './widgets';

const images = import.meta.glob<string>('../assets/{stories,scenes,jobs,badges}/*.png', {
  eager: true, query: '?url', import: 'default',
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

export function StoryArt({ s, modal }: { s: GameState; modal: Modal }) {
  const { data, choices } = modal;
  // Existing saves may still share the ladder and Gary art between two scenes.
  const action = choices[0]?.action;
  const art = action === 'laststand' ? 'laststand' : action === 'xmasgary' ? 'christmas' : modal.art;
  const src = images[`../assets/stories/${art}.png`];
  if (!src) return <div class="modal-art"><Icon name={`art.${art && HIJINX.has(art) ? art : 'pager'}`} size={128} /></div>;

  // Saves from before mugshots still carry the Bat's ID in the bail action.
  const caught = art === 'caught' && s.crew.find(c => c.id === (data?.crewId ?? Number(action?.split(':')[1])));
  const visitor = art === 'recruit' && s.ladder.find(v => v.id === data?.visitor)?.candidate;
  return (
    <div class="story" aria-hidden="true">
      <img class="scene" src={src} alt="" draggable={false} />
      {caught && <div class="mugshot">
        <Portrait look={caught.look} sprite={crewSprite(caught)} size={108} bg={null} />
        <span>{caught.name}</span>
      </div>}
      {visitor && <div class="peeking">
        <Portrait look={visitor.look} sprite={crewSprite(visitor)} size={144} bg={null} />
      </div>}
    </div>
  );
}

export function CrewPhoto({ s }: { s: GameState }) {
  if (!s.crew.length) return null;
  const size = Math.min(132, Math.floor(550 / (s.crew.length * 0.68 + 0.32)));
  return (
    <div class="crew-photo" role="img" aria-label={s.crew.map(c => c.name).join(', ')}>
      <Scene name="atrium" class="photo-backdrop" />
      {s.crew.map(c => <div key={c.id} title={c.name} style={{ marginInline: `${-size * 0.16}px` }}>
        <Portrait look={c.look} sprite={crewSprite(c)} size={size} bg={null} full />
      </div>)}
      <time>{formatDate(dayOf(s.time))}</time>
    </div>
  );
}
