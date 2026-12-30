import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Suggestion } from './lessons';
import { app } from '../app';

// Keep the hand outside scrollable catalogues and the separately scaled Job Board.
function selector(cue?: Suggestion) {
  if (app.menu === 'jobs' && cue?.shift) {
    if (app.jobsShift !== cue.shift) return '.shift-tab.' + cue.shift;
    if (!cue.job || app.mobile && app.jobsPreview) return '';
    return '[data-job="' + cue.job + '"].can-add';
  }
  if (cue?.control === 'menu' && app.menu === 'pause') return '[data-lesson="view"]';
  if (cue?.control === 'noise') return '.overlays [data-overlay="noise"]';
  if (cue?.control === 'away') return '.crew.away-escort';
  if (cue?.control === 'reply' && document.querySelector('.phone-action[data-lesson="reply"]')) return '.phone-action[data-lesson="reply"]';
  return cue?.control ? '[data-lesson="' + cue.control + '"]:not(:disabled)' : '[data-guide="true"]:not(:disabled)';
}

export function GuideHand({ cue }: { cue?: Suggestion }) {
  const hand = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const pointer = hand.current!;
    if (cue?.tile && app.renderer) {
      const { x, y } = app.renderer.worldToScreen(cue.tile.x + .5, cue.tile.y + .5);
      pointer.hidden = document.elementFromPoint(x, y)?.id !== 'world';
      pointer.style.left = x / app.uiScale + 'px';
      pointer.style.top = (y / app.uiScale - 12) + 'px';
      pointer.style.transform = 'rotate(-90deg)';
      pointer.style.scale = '0.72';
      return;
    }
    const query = selector(cue);
    const target = query && document.querySelector<HTMLElement>(query);
    if (!target) {
      pointer.hidden = true;
      return;
    }
    const list = target.closest(app.mobile ? '.items,.jb-list' : '.items, .staff-grid, .jobs-menu');
    if (list && target !== previous.current) target.scrollIntoView({ block: 'nearest' });
    previous.current = target;
    const place = () => {
      const r = target.getBoundingClientRect();
      const clip = list?.getBoundingClientRect();
      const cy = r.top + r.height / 2;
      pointer.hidden = !r.width || !!clip && (cy < clip.top || cy > clip.bottom);
      const cx = r.left + r.width / 2;
      if (cue && !target.contains(document.elementFromPoint(cx, cy))) pointer.hidden = true;
      // Keep the pointer inside Move, clear of the adjacent Sell and Upgrade actions.
      if (app.mobile && cue?.control === 'move') {
        pointer.style.left = (r.left / app.uiScale + 41) + 'px';
        pointer.style.top = cy / app.uiScale + 'px';
        pointer.style.transform = 'rotate(180deg)';
        pointer.style.scale = '0.50';
        return;
      }
      const room = 82 * app.uiScale;
      // Approach the job grid from outside so the hand never covers the other offer.
      const fromLeft = target.matches('.staff-card')
        ? cx < innerWidth / 2 && r.left > room
        : !!target.closest('.crewpanel') || r.right + room > innerWidth;
      const above = target.matches(
        '[data-lesson=phone], [data-lesson=move], .shift-tab, .cat, .bottombar button, .phone-dock button, .aim-panel button, .jb-confirm button, .mobile .item',
      )
        && r.top >= room;
      const below = target.matches(
        '[data-lesson=recall], [data-lesson=visit], [data-lesson=stats], [data-lesson=mall], .speeds button, .jb .staff-card, .floor-tabs button',
      );
      const x = above || below ? cx : fromLeft ? r.left : r.right;
      const bottom = target.closest('.visit-strip')?.getBoundingClientRect().bottom ?? r.bottom;
      const y = above ? r.top : below ? bottom : target.matches('.jb header button') ? cy - 6 : cy;
      pointer.style.left = x / app.uiScale + 'px';
      pointer.style.top = y / app.uiScale + 'px';
      pointer.style.transform = above ? 'rotate(-90deg)' : below ? 'rotate(90deg)' : fromLeft ? 'scaleX(-1)' : '';
      pointer.style.scale = cue || target.matches('.cat, .jb header button, .jb .shift-tab, .floor-tabs button') ? '0.72' : '';
    };
    place();
    document.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  });
  return <div ref={hand} class="guide-hand" aria-hidden="true" />;
}
