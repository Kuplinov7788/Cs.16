'use client';

import { useEffect, useRef } from 'react';
import type { GameRuntime } from '@/game/runtime/GameRuntime';

/**
 * White screen while the player is blinded by a flash grenade (D-033). Updated every animation frame straight from
 * the runtime (the 10 Hz HUD store would make the fade stutter); no React render per frame.
 */
export function FlashOverlay({ runtime }: { runtime: GameRuntime }) {
  const overlay = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    let shown = -1;
    const update = (): void => {
      const amount = Math.round(runtime.getFlashAmount() * 100) / 100;
      const el = overlay.current;
      if (el && amount !== shown) {
        el.style.opacity = String(amount);
        el.dataset['amount'] = String(amount);
        shown = amount;
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [runtime]);
  return (
    <div
      ref={overlay}
      className="pointer-events-none absolute inset-0 bg-white"
      style={{ opacity: 0 }}
      data-testid="flash-overlay"
      data-amount="0"
      aria-hidden
    />
  );
}
