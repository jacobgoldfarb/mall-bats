import { furnitureArt } from '../render/upgradeArt';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { BuildId, Stat } from '../game/defs';
import { moodStatBonus, statWithMood } from '../game/needs';
import type { Crew, GameState, Look, Placed } from '../game/state';
import { SkillIcon } from './icons';
import { diamondPath, drawPerson } from '../render/draw';
import { TW } from '../render/iso';
import { furnitureSeed, furnitureView } from '../render/placement';
import { drawBuildable } from '../render/objects';
import { characterSprite, drawCharacterFrame, drawPortrait, propSprite } from '../render/sprites';
import { canAfford } from '../game/ops';

export function Portrait(
  { look, sprite, size = 44, bg = '#1a2040', full = false }: { look?: Look; sprite?: string; size?: number; bg?: string | null;
    full?: boolean },
) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const dpr = window.devicePixelRatio || 1;
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (bg) {
      const g = ctx.createLinearGradient(0, 0, 0, size);
      g.addColorStop(0, bg);
      g.addColorStop(1, '#0a0c1a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
    ctx.imageSmoothingEnabled = false;
    const s = sprite ? characterSprite(sprite) : null;
    if (s && full) return drawCharacterFrame(ctx, s, size / 2, size * 0.95, 0, 0, size / s.frame);
    if (s) return drawPortrait(ctx, s, size);
    if (!look) return;
    const scale = size / (full ? 40 : 26);
    ctx.save();
    ctx.translate(size / 2, size * (full ? 0.95 : 1.25));
    ctx.scale(scale, scale);
    drawPerson(ctx, 0, 0, look, { walking: false, t: 0, facingScreen: 0.0001 });
    ctx.restore();
  }, [look, sprite, size, bg, full]);
  return <canvas ref={ref} class="portrait" style={{ '--portrait-size': `${size}px` }} />;
}

export function BuildIcon(
  { type, size = 40, portraitSprite, placed, upgraded = placed?.upgraded }: { type: BuildId; placed?: Placed; upgraded?: boolean;
    size?: number; portraitSprite?: string },
) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rotation = placed?.rotation ?? 0;
  const seed = placed ? furnitureSeed(placed.x, placed.y) : 0;
  useLayoutEffect(() => {
    const c = ref.current!;
    const dpr = window.devicePixelRatio || 1;
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    const side = c.width;
    const space = side - 2 * Math.ceil(dpr);
    const { mirror, rear } = furnitureView(type, rotation);
    const sprite = propSprite(furnitureArt(type, upgraded), seed, false, rear);
    if (sprite) {
      if (mirror) {
        ctx.translate(side, 0);
        ctx.scale(-1, 1);
      }
      const scale = space / Math.max(sprite.w, sprite.h);
      const w = Math.round(sprite.w * scale);
      const h = Math.round(sprite.h * scale);
      ctx.drawImage(sprite.img, Math.floor((side - w) / 2), Math.floor((side - h) / 2), w, h);
      return;
    }
    // Portraits composite a Bat into the frame. Deck and carpet use the full tile.
    const frame = type === 'portrait' && propSprite('fixture.frame', seed, false, rear);
    const scale = space / (frame ? Math.max(frame.w, frame.h) : TW);
    ctx.translate(side / 2, side / 2);
    ctx.scale(scale, scale);
    if (frame) ctx.translate(0, frame.h / 2 - frame.base / 4);
    if (type === 'deck') {
      ctx.fillStyle = '#c49a68';
      ctx.beginPath();
      diamondPath(ctx, -0.5, -0.5);
      ctx.fill();
    }
    drawBuildable(ctx, type, -0.5, -0.5, 10, { powered: true, portraitSprite, rotation, inUse: type === 'tv' || type === 'hot_plate' });
  }, [type, size, portraitSprite, rotation, seed, upgraded]);
  return <canvas ref={ref} class="icon" style={{ width: `${size}px`, height: `${size}px` }} />;
}

export function Bar({ value, color, label, title }: { value: number; color: string; label?: string; title?: string }) {
  return (
    <div class="bar" title={title}>
      {label && <span class="bar-label">{label}</span>}
      <div class="bar-track">
        <div class="bar-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
      </div>
    </div>
  );
}

export const STAT_COLOR = { stealth: '#b28dff', charm: '#ff6db3', handy: '#ffc93e' };
const STATS = ['stealth', 'charm', 'handy'] as const;

export function SkillRow(props: ({ stats: Record<Stat, number> } | { s: GameState; crew: Crew }) & { compact?: boolean }) {
  const person = 'crew' in props ? props.crew : props.stats;
  return (
    <div class={props.compact ? 'chip-stats' : 'statline'}>
      {STATS.map((stat) => {
        const n = person[stat];
        const shown = 'crew' in props ? statWithMood(n, moodStatBonus(props.s, props.crew, stat)) : n;
        const mood = shown > n ? ' · +1 from great mood' : shown < n ? ' · −1 from low mood' : '';
        const title = `${stat[0].toUpperCase()}${stat.slice(1)} ${shown}/5${mood}`;
        return (
          <span key={stat} title={title}>
            <SkillIcon stat={stat} label={title} />
            <span class="dots">
              {Array.from({ length: Math.max(5, n) }, (_, index) => index + 1).map((i) => (
                <i class={i === shown && i > n ? 'up' : i === n && i > shown ? 'down' : ''}
                  style={{ background: i <= shown ? STAT_COLOR[stat] : 'rgba(255,255,255,0.12)' }}
                />
              ))}
            </span>
          </span>
        );
      })}
    </div>
  );
}

export function LockedLevel({ level }: { level: number }) {
  return (
    <span class="locked-level">
      <i class="padlock" role="img" aria-label="Locked" />Level {level}
    </span>
  );
}

export function PurchaseButton({ stock, cost, parts, small, title, children, onClick, disabled }: {
  stock: { cash: number; parts: number };
  cost: number;
  parts?: number;
  disabled?: boolean;
  small?: boolean;
  title?: string;
  children: ComponentChildren;
  onClick: () => void;
}) {
  const missing = !canAfford(stock, cost, parts);
  return (
    <button class={`btn ${small ? 'small' : ''} ${missing ? 'underfunded' : ''}`} disabled={disabled || missing} title={title}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
