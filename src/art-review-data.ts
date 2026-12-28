import type { AssetSpec } from '../art/assets';
import type { Selections } from '../art/selection';

export type Sprite = {
  src: string;
  w: number;
  h: number;
  base?: number;
  rear?: string;
  pose?: { walk: number; sneak: number; footY: number };
};

export type Candidate = Sprite & {
  index: number;
  model?: string;
  seed?: number;
  prompt?: string;
  oversized?: boolean;
  touchesEdge: boolean;
  colors: string[];
};

export type Catalogue = {
  candidates: Record<string, number[]>;
  selections: Selections;
  jobs: Record<string, string>;
  built: Record<string, Sprite[]>;
};

export const isOriginal = (spec: AssetSpec) => ('handDrawn' in spec && spec.handDrawn) || (spec.category === 'character' && !!spec.sheet);
export const variants = (spec: AssetSpec) => ('variants' in spec && spec.variants) || 1;

export const MODELS = ['pro', 'style', 'edit', 'pixflux'];
