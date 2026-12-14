import { create } from 'zustand';
import type { HudSnapshot } from '@/game/runtime/types';

export const INITIAL_HUD: HudSnapshot = {
  speed: 0,
  stance: 'standing',
  grounded: false,
  surface: null,
  fps: 0,
};

interface HudState {
  hud: HudSnapshot;
  setHud: (hud: HudSnapshot) => void;
}

/** HUD values written by the runtime at ~10 Hz. Components select single fields to avoid re-renders. */
export const useHudStore = create<HudState>((set) => ({
  hud: INITIAL_HUD,
  setHud: (hud) => set({ hud }),
}));
