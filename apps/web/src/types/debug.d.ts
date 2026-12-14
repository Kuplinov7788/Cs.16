import type { DebugSnapshot } from '@/game/runtime/types';

declare global {
  interface Window {
    /** Read-only debug hook, present only with `?debug=1` (used by e2e smoke tests). */
    __TACTICAL_DEBUG__?: {
      snapshot: () => DebugSnapshot;
      pointerLocked: () => boolean;
    };
  }
}

export {};
