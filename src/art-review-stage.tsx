import { useEffect, useState } from 'preact/hooks';
import type { Sprite, Catalogue } from './art-review-data';

const px = (n: number) => n + 'px';

export type Motion = { direction: number; cycle: 'idle' | 'walk' | 'sneak'; tick: number };

function column(sprite: Sprite, { cycle, tick }: Motion) {
  const pose = sprite.pose;
  if (!pose || cycle === 'idle' || !pose[cycle]) return 0;
  return 1 + (cycle === 'sneak' ? pose.walk : 0) + tick % pose[cycle];
}

export function Frame({ sprite, zoom, motion, rear }: { sprite: Sprite; zoom: number; motion?: Motion; rear?: boolean }) {
  const x = motion && sprite.pose ? column(sprite, motion) : 0;
  const y = motion && sprite.pose ? motion.direction : 0;
  return (
    <span class="frame" style={{ width: px(sprite.w * zoom), height: px(sprite.h * zoom) }}>
      <img alt="" src={rear ? sprite.rear : sprite.src} style={{
        height: px(sprite.h * zoom * (sprite.pose ? 8 : 1)),
        left: px(-x * sprite.w * zoom),
        top: px(-y * sprite.h * zoom),
      }} />
    </span>
  );
}

// A seamless 64 x 32 repeat in mall projection. Sample once per world pixel before magnification.
function Floor({ src, zoom }: { src: string; zoom: number }) {
  const [tile, setTile] = useState('');
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 32;
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(1, 0.5, -1, 0.5, 32, 0);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) ctx.drawImage(img, i * 32, j * 32, 32, 32);
      setTile(canvas.toDataURL());
    };
    img.src = src;
    return () => {
      img.onload = null;
    };
  }, [src]);
  return <div class="floor" style={{ backgroundImage: tile ? `url(${tile})` : 'none', backgroundSize: `${64 * zoom}px ${32 * zoom}px` }} />;
}

interface View {
  zoom: number;
  dark: boolean;
  guides: boolean;
  context: boolean;
  rear: boolean;
}

function Place({ sprite, zoom, x = 0, y = 0, motion, rear }: {
  sprite: Sprite;
  zoom: number;
  x?: number;
  y?: number;
  motion?: Motion;
  rear?: boolean;
}) {
  const anchor = sprite.pose?.footY ?? (sprite.base ? sprite.h - Math.round(sprite.base / 4) : Math.floor(sprite.h / 2));
  const radius = Math.min(21, Math.round((sprite.base ?? 26) * 0.46));
  return (
    <>
      {(sprite.pose || sprite.base) && (
        <span class="shadow" style={{
          left: px((x - radius) * zoom),
          top: px((y - Math.round(radius / 2)) * zoom),
          width: px(2 * radius * zoom),
          height: px(radius * zoom),
        }} />
      )}
      <span class="place" style={{ left: px((x - Math.floor(sprite.w / 2)) * zoom), top: px((y - anchor) * zoom) }}>
        <Frame sprite={sprite} zoom={zoom} motion={motion} rear={rear} />
      </span>
    </>
  );
}

export function Stage({ id, sprite, view, built, motion }: {
  id: string;
  sprite?: Sprite;
  view: View;
  built: Catalogue['built'];
  motion: Motion;
}) {
  const { zoom, dark, guides, context, rear } = view;
  const floor = id.startsWith('floor.');
  const icon = id.startsWith('icon.');
  const ceiling = id.startsWith('build.');
  const texture = floor ? sprite : built[ceiling ? 'floor.deck' : 'floor.terrazzo']?.[0];
  const companion = built[id === 'char.crew.drifter' ? 'char.crew.goth' : 'char.crew.drifter']?.[0];
  const prop =
    built[ceiling ? (id === 'build.futon' ? 'build.lamp' : 'build.futon') : (id === 'fixture.bench' ? 'fixture.trash' : 'fixture.bench')]
      ?.[0];
  const inRoom = context && !icon;
  const offset = Math.max(54, Math.ceil((sprite?.w ?? 0) / 2) + 22);
  if (!sprite || (rear && !sprite.rear)) return <div class="stage empty">{rear ? 'No rear view' : 'No reference'}</div>;
  return (
    <div class={`stage ${dark ? 'dark' : ''} ${icon ? 'icon' : ''}`}>
      <div class="light">
        {(inRoom || floor) && texture && <Floor src={texture.src} zoom={zoom} />}
        <div class="origin" style={{ top: `calc(50% + ${icon || floor ? 0 : 30 * zoom}px)` }}>
          {inRoom && prop && <Place sprite={prop} zoom={zoom} x={-offset - 6} y={-24} />}
          {!floor && <Place sprite={sprite} zoom={zoom} motion={motion} rear={rear} />}
          {inRoom && companion && <Place sprite={companion} zoom={zoom} x={offset} y={12} />}
        </div>
      </div>
      {guides && (
        <div class="origin guides" style={{ top: `calc(50% + ${icon || floor ? 0 : 30 * zoom}px)` }}>
          <i />
          {!icon && (
            <svg width={64 * zoom} height={32 * zoom} viewBox="0 0 64 32" style={{ left: px(-32 * zoom), top: px(-16 * zoom) }}>
              <path d="M0 16 32 0 64 16 32 32Z" />
            </svg>
          )}
          {sprite.base && (
            <b
              style={{ width: px(sprite.base * zoom), left: px(-Math.floor(sprite.base / 2) * zoom),
                top: px(Math.round(sprite.base / 4) * zoom) }}
            />
          )}
        </div>
      )}
    </div>
  );
}
