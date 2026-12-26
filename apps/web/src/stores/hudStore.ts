import { create } from 'zustand';
import { DEFAULT_RENDER_CONFIG } from '@tactical/shared';
import type { HudSnapshot, KillEvent } from '@/game/runtime/types';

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
  usesAmmo: false,
  grenadeCount: null,
  burstShots: null,
  round: null,
  scoped: false,
  lastHitDamage: null,
  lastHitDistance: null,
  lastHitZone: null,
  lastTargetId: null,
  lastTargetHealth: null,
  lastTargetArmor: null,
};

/** What the crosshair hit marker shows: a plain hit, a headshot or a kill. */
export type HitKind = 'hit' | 'headshot' | 'kill';

export interface KillFeedEntry extends KillEvent {
  /** `performance.now()` when the kill was added (entries expire after `killFeedSeconds`). */
  readonly addedAt: number;
}

interface HudState {
  hud: HudSnapshot;
  /** Increments on every target hit (drives the crosshair hit marker immediately, not at 10 Hz). */
  hitSeq: number;
  hitKind: HitKind;
  /** Newest last; at most `killFeedMaxEntries`. */
  killFeed: readonly KillFeedEntry[];
  setHud: (hud: HudSnapshot) => void;
  registerHit: (kind: HitKind) => void;
  pushKill: (event: KillEvent, now: number) => void;
  removeKill: (seq: number) => void;
  /** Clears everything (a new game session). */
  reset: () => void;
}

/** HUD values written by the runtime at ~10 Hz, plus events (hits, kills). Components select single fields. */
export const useHudStore = create<HudState>((set) => ({
  hud: INITIAL_HUD,
  hitSeq: 0,
  hitKind: 'hit',
  killFeed: [],
  setHud: (hud) => set({ hud }),
  registerHit: (kind) => set((s) => ({ hitSeq: s.hitSeq + 1, hitKind: kind })),
  pushKill: (event, now) =>
    set((s) => ({ killFeed: [...s.killFeed, { ...event, addedAt: now }].slice(-DEFAULT_RENDER_CONFIG.killFeedMaxEntries) })),
  removeKill: (seq) => set((s) => ({ killFeed: s.killFeed.filter((k) => k.seq !== seq) })),
  reset: () => set({ hud: INITIAL_HUD, hitSeq: 0, hitKind: 'hit', killFeed: [] }),
}));
