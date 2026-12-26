import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { BuildId } from '../game/defs';
import { moodStatBonus, statWithMood } from '../game/needs';
import type { Candidate, Crew, GameState, Look } from '../game/state';
import { SkillIcon } from './icons';
import { drawPerson } from '../render/draw';
import { isoX, isoY } from '../render/iso';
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
  { type, size = 40, portraitSprite, fit }: { type: BuildId; size?: number; portraitSprite?: string; fit?: boolean },
) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const dpr = window.devicePixelRatio || 1;
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    const sprite = fit && propSprite(`build.${type}`);
    if (sprite) {
      const scale = size / Math.max(sprite.w, sprite.h);
      const w = Math.round(sprite.w * scale);
      const h = Math.round(sprite.h * scale);
      ctx.drawImage(sprite.img, Math.floor((size - w) / 2), Math.floor((size - h) / 2), w, h);
      return;
    }
    const scale = size / (type === 'drip_bucket' ? 40 : 52);
    ctx.save();
    ctx.translate(size / 2, size * (type === 'portrait' ? 0.8 : type === 'pc' || type === 'drip_bucket' ? 0.65 : 0.42));
    ctx.scale(scale, scale);
    ctx.translate(-isoX(0.5, 0.5), -isoY(0.5, 0.5));
    ctx.fillStyle = type === 'deck' ? '#c49a68' : 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(isoX(0, 0), isoY(0, 0));
    ctx.lineTo(isoX(1, 0), isoY(1, 0));
    ctx.lineTo(isoX(1, 1), isoY(1, 1));
    ctx.lineTo(isoX(0, 1), isoY(0, 1));
    ctx.closePath();
    ctx.fill();
    drawBuildable(ctx, type, 0, 0, 10, { powered: true, portraitSprite, inUse: type === 'tv' || type === 'hot_plate' });
    ctx.restore();
  }, [type, size, portraitSprite, fit]);
  return <canvas ref={ref} style={{ width: `${size}px`, height: `${size}px` }} />;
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

export function SkillRow(props: { candidate: Candidate } | { s: GameState; crew: Crew; compact?: boolean }) {
  const person = 'crew' in props ? props.crew : props.candidate;
  return (
    <div class={'compact' in props && props.compact ? 'chip-stats' : 'statline'}>
      {STATS.map((stat) => (
        <span key={stat} title={stat}>
          <SkillIcon stat={stat} />
          <Dots n={person[stat]} color={STAT_COLOR[stat]} bonus={'crew' in props ? moodStatBonus(props.s, props.crew, stat) : 0} />
        </span>
      ))}
    </div>
  );
}

export function Dots({ n, color = '#2ad4c8', bonus = 0 }: { n: number; color?: string; bonus?: number }) {
  const shown = statWithMood(n, bonus);
  const mood = shown > n ? '+1 from great mood' : shown < n ? '−1 from low mood' : undefined;
  return (
    <span class="dots" title={mood ?? (n > 5 ? `${shown}/5` : undefined)}>
      {Array.from({ length: Math.max(5, n) }, (_, index) => index + 1).map((i) => (
        <i class={bonus > 0 && i === shown && i > n ? 'up' : bonus < 0 && i === n && i > shown ? 'down' : ''}
          style={{ background: i <= shown ? color : 'rgba(255,255,255,0.12)' }}
        />
      ))}
    </span>
  );
}

export function LockedLevel({ level }: { level: number }) {
  return (
    <span class="locked-level">
      <i class="padlock" role="img" aria-label="Locked" />Level {level}
    </span>
  );
}

export function PurchaseButton({ stock, cost, parts, small, title, children, onClick }: {
  stock: { cash: number; parts: number };
  cost: number;
  parts?: number;
  small?: boolean;
  title?: string;
  children: ComponentChildren;
  onClick: () => void;
}) {
  const missing = !canAfford(stock, cost, parts);
  return (
    <button class={`btn ${small ? 'small' : ''} ${missing ? 'underfunded' : ''}`} disabled={missing} title={title} onClick={onClick}>
      {children}
    </button>
  );
}
