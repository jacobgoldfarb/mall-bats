import { execute } from '../../game/commands';
import { app, refresh } from '../../app';
import { audio } from '../../audio/audio';
import { levelInfo, unlocksAt } from '../../game/defs';
import type { Choice, GameState } from '../../game/state';
import { crewSprite } from '../../render/roster';
import { Badge, Scene, StoryArt } from '../art';
import { Icon } from '../icons';
import { Portrait, SkillRow } from '../widgets';

function choiceButton({ action, disabled }: Choice, art?: string) {
  if (action === 'ok' && art === 'recruit') return 'btn big ghost';
  if (typeof action !== 'string') {
    if (action.type === 'cut' || action.type === 'decline') return 'btn big danger';
    if (action.type === 'bail' && disabled) return 'btn big underfunded';
  }
  return 'btn big';
}

export function ModalView({ s }: { s: GameState }) {
  const m = s.modals[0];
  if (!m) return null;
  const visitor = m.art === 'recruit' && s.ladder.find((v) => v.id === m.data?.visitor);
  return (
    <div class="modal-wrap">
      <div class="modal panel story-modal" key={m.id}>
        <StoryArt s={s} modal={m} />
        <h2>{m.title}</h2>
        {visitor && <SkillRow stats={visitor.candidate} />}
        <div class="modal-body">{m.body.split('\n').map((p) => (p ? <p>{p}</p> : <br />))}</div>
        <div class="modal-choices">
          {m.choices.map((c) => (
            <button
              class={choiceButton(c, m.art)}
              disabled={!!c.disabled}
              title={c.hint}
              onClick={() => {
                audio.start();
                audio.play('click');
                execute(s, { type: 'resolveChoice', modalId: m.id, choice: c.action });
                refresh();
              }}
            >
              {c.label}
              {c.disabled && <small>{c.disabled}</small>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const SPARK_COLORS = ['var(--pink-3)', 'var(--teal-3)', 'var(--cream)', 'var(--gold)'];
const SPARKS = Array.from({ length: 16 }, (_, i) => ({ angle: i * 22.5, color: SPARK_COLORS[i % 4], reach: i % 2 ? 230 : 300 }));

export function LevelUpBanner({ s }: { s: GameState }) {
  const shown = app.levelUp;
  if (!shown || shown.until < performance.now()) return null;
  const { title } = levelInfo(s, shown.level);
  const unlocks = unlocksAt(shown.level);
  return (
    <div class="levelup" key={shown.level}>
      <div class="levelup-rays" />
      {SPARKS.map((p) => (
        <i class="levelup-spark" key={p.angle} style={{ '--angle': `${p.angle}deg`, '--reach': `${p.reach}px`, '--color': p.color }} />
      ))}
      <div class="levelup-card" onClick={() => ((app.levelUp = null), refresh())}>
        <div class="levelup-room">
          <Scene name={`level${shown.level}`} class="room-art" />
          <div class="levelup-kicker">LEVEL UP!</div>
          <div class="levelup-level">{shown.level}</div>
        </div>
        <div class="levelup-title">{title}</div>
        {unlocks.length > 0 && (
          <div class="levelup-unlocks">
            <b>NEW</b>
            {unlocks.map((u) => <span key={u.name}>{u.name}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}

export function Toasts() {
  const now = performance.now();
  app.toasts = app.toasts.filter((t) => t.until > now);
  return (
    <div class={app.menu === 'none' ? 'toasts' : 'toasts over-menu'} role="status">
      {app.toasts.filter((t) => t.moment?.inspectionRoom === undefined).map((t) => (
        <div class={`toast ${t.tone}${t.moment ? ' moment ' + t.moment.art : ''}`} key={t.id}>
          {t.badge && <Badge id={t.badge} size={32} />}
          {t.moment
            ? (
              <>
                {t.moment.art === 'crackdown'
                  ? <Icon name="alert" size={44} />
                  : <Scene class="moment-art" name={t.moment.art} />}
                {t.moment.bat && <Portrait look={t.moment.bat.look} sprite={crewSprite(t.moment.bat)} size={44} />}
                <div>
                  <b>{t.text}</b>
                  {t.moment.detail}
                </div>
              </>
            )
            : t.text}
        </div>
      ))}
    </div>
  );
}
