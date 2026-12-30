import { Portrait } from '../widgets';
import { crewSprite } from '../../render/roster';
import { app, refresh, selectSpeed, currentSpeed, SPEEDS, switchLayer } from '../../app';
import { audio } from '../../audio/audio';
import { closeSheets, toggleSheet } from '../sheets';
import { getDerived } from '../../game/world';
import { formatClock, formatDate, dayOf } from '../../game/time';
import type { GameState } from '../../game/state';
import { BottomBar, HeatLegend } from './BottomBar';
import { SpeedArrows, TopBar } from './TopBar';
import { BuildPanel } from '../panels/BuildPanel';
import { CrewPanel } from '../panels/CrewPanel';
import { LogPanel } from '../panels/LogPanel';
import { incomingBuzz, phoneMessages } from '../panels/pager';
import { Icon } from '../icons';
import { money } from '../format';
import { openJobs } from '../jobs/navigation';
import type { GuideTarget } from '../opening';
import { Placement } from '../placement/phonePlacement';

const speedLabels = ['Normal', 'Fast', 'Faster'];

function pause() {
  if (app.advancing) {
    app.paused = true;
    app.advancing = false;
  } else app.paused = !app.paused;
  refresh();
}
export function PhoneHud({ s, target }: { s: GameState; target: GuideTarget }) {
  const leader = s.crew.find((c) => c.id === app.view.selectedCrew) ?? s.crew[0];
  const speedIndex = app.advancing ? -1 : SPEEDS.indexOf(currentSpeed(s));
  const speedLabel = app.advancing ? 'Auto' : speedLabels[speedIndex] ?? 'Dev';
  const tool = app.view.build || app.view.demolish || app.view.knock;
  const { fresh: unread } = phoneMessages(s);
  const active = app.sheet;
  const v = app.view;
  return (
    <>
      <div class="phone-bar">
        <button disabled={!!tool} onClick={() => toggleSheet('speed')}>
          <small>{formatDate(dayOf(s.time)).slice(5, -6)}</small>
          {formatClock(s.time)}
        </button>
        <button data-lesson="stats" disabled={!!tool} onClick={() => toggleSheet('stats')}>
          <small>Cash</small>
          {money(s.cash)}
        </button>
        <button disabled={!!tool} onClick={() => {
          if (!getDerived(s).scanner) return toggleSheet('stats');
          const open = app.report === 'security';
          closeSheets();
          if (!open) {
            app.sheet = 'stats';
            app.report = 'security';
          }
          refresh();
        }}>
          <small>Suspicion</small>
          {Math.floor(s.suspicion)}
        </button>
        <div class="floor-tabs" role="group" aria-label="Floor">
          {([1, 0] as const).map((layer) => (
            <button data-lesson={layer === 0 ? 'mall' : undefined} disabled={!!tool} aria-pressed={v.layer === layer}
              data-guide={target === 'ceiling' && layer === 1} onClick={() => {
              closeSheets();
              if (v.layer !== layer) audio.play('climb');
              switchLayer(layer);
              refresh();
            }}>
              {layer ? 'Ceiling' : 'Mall'}
            </button>
          ))}
        </div>
        <button data-lesson="menu" onClick={() => {
          app.menu = 'pause';
          refresh();
        }}>
          Menu
        </button>
      </div>
      {tool ? <Placement s={s} /> : (
        <>
          {!active && !app.buildOpen && !app.phoneView && !app.logOpen && !app.auctionOpen && app.selectedObj === null
            && app.selectedStore === undefined && (v.overlay === 'noise' || v.overlay === 'smell') && <HeatLegend s={s} kind={v.overlay} />}
          {app.buildOpen && <BuildPanel s={s} target={target} />}
          {active === 'crew' && <CrewPanel s={s} target={target} />}
          {active === 'stats' && <TopBar s={s} target={null} />}
          {active === 'view' && (
            <section class="phone-sheet panel">
              <div class="panel-head">
                View<button class="btn ghost" onClick={() => toggleSheet('view')}>Done</button>
              </div>
              <BottomBar s={s} target={null} />
              <div class="phone-tools">
                <button class="btn ghost" aria-label="Zoom out" onClick={() => app.renderer?.stepZoom(-1)}>−</button>
                <button class="btn ghost" aria-label="Zoom in" onClick={() => app.renderer?.stepZoom(1)}>+</button>
                <button class="btn" onClick={() => {
                  closeSheets();
                  switchLayer(1);
                  app.renderer?.frameHome(s, 0);
                  refresh();
                }}>
                  Home
                </button>
              </div>
            </section>
          )}
          {active === 'speed' && (
            <section class="phone-sheet panel">
              <div class="panel-head">
                Speed<button class="btn ghost" onClick={() => toggleSheet('speed')}>Done</button>
              </div>
              <div class="phone-tools">
                {SPEEDS.map((n, i) => (
                  <button aria-label={speedLabels[i]} aria-pressed={speedIndex === i}
                    class={`btn speed-choice ${speedIndex === i ? 'on' : 'ghost'}`}
                    onClick={() => {
                      closeSheets();
                      selectSpeed(s, n);
                    }}
                  >
                    <SpeedArrows index={i} />
                  </button>
                ))}
              </div>
            </section>
          )}
          {(app.phoneView || app.logOpen) && <LogPanel s={s} />}
          <nav class="phone-dock">
            <button aria-pressed={app.buildOpen} data-guide={target === 'build'} onClick={() => toggleSheet('build')}>
              <Icon name="structure" size={24} />Build
            </button>
            <button data-lesson="crew" aria-pressed={active === 'crew'} onClick={() => toggleSheet('crew')}>
              {leader ? <Portrait look={leader.look} sprite={crewSprite(leader)} size={24} /> : <Icon name="living" size={24} />}Bats
            </button>
            <button class="run" data-guide={target === 'play'} onClick={pause}>
              <b aria-hidden="true">{app.paused ? '▶' : 'Ⅱ'}</b>
              {app.advancing ? 'Stop' : app.paused ? 'Play' : 'Pause'}
            </button>
            <button class="speed-toggle" aria-label={`Speed, ${speedLabel}`} aria-expanded={active === 'speed'}
              onClick={() => toggleSheet('speed')}
            >
              <b aria-hidden="true">{speedIndex < 0 ? speedLabel : <SpeedArrows index={speedIndex} />}</b>Speed
            </button>
            <button data-guide={target === 'jobs'} onClick={() => openJobs(v.selectedCrew)}>
              <Icon name="work" size={24} />Jobs
            </button>
            <button data-lesson="phone" class={!app.phoneView && incomingBuzz() ? 'incoming' : ''} aria-pressed={!!app.phoneView}
              onClick={() => toggleSheet('phone')}
            >
              <Icon key={unread.at(-1)?.id} name="phone" size={24} />Phone{unread.length > 0 && <i>{unread.length}</i>}
            </button>
          </nav>
        </>
      )}
    </>
  );
}
