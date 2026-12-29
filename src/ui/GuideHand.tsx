import { useLayoutEffect, useRef } from 'preact/hooks';
import { app } from '../app';

// Keep the hand outside scrollable catalogues and the separately scaled Job Board.
export function GuideHand() {
  const hand = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const pointer = hand.current!;
    const target = document.querySelector<HTMLElement>('[data-guide="true"]:not(:disabled)');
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
      const room = 82 * app.uiScale;
      // Approach the job grid from outside so the hand never covers the other offer.
      const fromLeft = target.matches('.staff-card')
        ? cx < innerWidth / 2 && r.left > room
        : !!target.closest('.crewpanel') || r.right + room > innerWidth;
      const above =
        target.matches('.shift-tab, .cat, .bottombar button, .phone-dock button, .aim-panel button, .jb-confirm button, .mobile .item')
        && r.top >= room;
      const below = target.matches('.speeds button, .jb .staff-card, .floor-tabs button');
      const x = above || below ? cx : fromLeft ? r.left : r.right;
      const y = above ? r.top : below ? r.bottom : target.matches('.jb header button') ? cy - 6 : cy;
      pointer.style.left = x / app.uiScale + 'px';
      pointer.style.top = y / app.uiScale + 'px';
      pointer.style.transform = above ? 'rotate(-90deg)' : below ? 'rotate(90deg)' : fromLeft ? 'scaleX(-1)' : '';
      pointer.style.scale = target.matches('.cat, .jb header button, .jb .shift-tab, .floor-tabs button') ? '0.72' : '';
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
