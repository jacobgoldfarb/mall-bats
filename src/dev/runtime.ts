// Dev-only: persistent dev settings plus a per-frame driver for autoplay and cheats.
import { app } from '../app';
import { getDerived } from '../game/world';
import { manage, resolveModals, type Playstyle } from './autopilot';

export interface Cheats {
  lockSuspicion: boolean;
  infiniteCash: boolean;
  noHunger: boolean;
  fullEnergy: boolean;
  noHeat: boolean;
}

interface DevSettings {
  open: boolean;
  tab: string;
  x: number;
  y: number;
  autoplay: Playstyle | null;
  cheats: Cheats;
}

const KEY = 'dropceiling.dev.settings';

const defaults: DevSettings = {
  open: true,
  tab: 'start',
  x: -1,
  y: 64,
  autoplay: null,
  cheats: { lockSuspicion: false, infiniteCash: false, noHunger: false, fullEnergy: false, noHeat: false },
};

function load(): DevSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...defaults, ...raw, cheats: { ...defaults.cheats, ...raw.cheats } };
  } catch {
    return defaults;
  }
}

export const dev: DevSettings = load();
let lockedSuspicion: number | null = null;

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify(dev));
  } catch {
    /* storage full or blocked: settings just won't persist */
  }
}

export function setCheat(k: keyof Cheats, on: boolean) {
  dev.cheats[k] = on;
  if (k === 'lockSuspicion') lockedSuspicion = on ? (app.state?.suspicion ?? 0) : null;
  saveSettings();
}

let lastManagedHour = -1;

function frame() {
  const s = app.state;
  if (app.screen === 'game' && s && !s.over) {
    const c = dev.cheats;
    if (c.lockSuspicion) s.suspicion = lockedSuspicion ??= s.suspicion;
    if (c.infiniteCash && s.cash < 99999) s.cash = 99999;
    if (c.noHunger) {
      s.food = Math.max(s.food, Math.min(20, getDerived(s).foodCap));
      s.missedMeals = 0;
    }
    for (const bat of s.crew) {
      if (c.fullEnergy) bat.energy = 100;
      if (c.noHeat) bat.heat = 0;
    }
    const running = !app.paused && app.menu === 'none';
    if (dev.autoplay && running) {
      if (s.modals.length) resolveModals(s, dev.autoplay);
      const hour = Math.floor(s.time / 60);
      if (hour !== lastManagedHour) {
        lastManagedHour = hour;
        manage(s, dev.autoplay);
      }
    }
  }
  requestAnimationFrame(frame);
}

export function startRuntime() {
  requestAnimationFrame(frame);
}
