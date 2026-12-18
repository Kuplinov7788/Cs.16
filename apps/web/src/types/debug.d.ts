import type { SoundStats } from '@/game/audio/SoundEngine';
import type { DebugConfig, DebugSnapshot } from '@/game/runtime/types';

declare global {
  interface Window {
    /** Read-only debug hook, present only with `?debug=1` (used by e2e smoke tests). */
    __TACTICAL_DEBUG__?: {
      snapshot: () => DebugSnapshot;
      /** Runtime configuration plus the HUD timings (e2e tests read values instead of copying them). */
      config: () => DebugConfig & { readonly killFeedSeconds: number };
      pointerLocked: () => boolean;
      /** The sound engine: audio context state, sounds played and skipped (TASK 016). */
      audio: () => SoundStats;
    };
  }
}

export {};
