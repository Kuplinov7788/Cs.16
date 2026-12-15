import { create } from 'zustand';
import type { HudSnapshot } from '@/game/runtime/types';

export const INITIAL_HUD: HudSnapshot = {
  speed: 0,
  stance: 'standing',
  grounded: false,
  surface: null,
  fps: 0,
  weaponName: null,
  weaponSlot: null,
  magazine: 0,
  reserve: 0,
  reloading: false,
  lastHitDamage: null,
  lastHitDistance: null,
};

interface HudState {
  hud: HudSnapshot;
  /** Increments on every target hit (drives the crosshair hit marker immediately, not at 10 Hz). */
  hitSeq: number;
  setHud: (hud: HudSnapshot) => void;
  registerHit: () => void;
}

/** HUD values written by the runtime at ~10 Hz. Components select single fields to avoid re-renders. */
export const useHudStore = create<HudState>((set) => ({
  hud: INITIAL_HUD,
  hitSeq: 0,
  setHud: (hud) => set({ hud }),
  registerHit: () => set((s) => ({ hitSeq: s.hitSeq + 1 })),
}));
