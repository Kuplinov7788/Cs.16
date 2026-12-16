'use client';

import { useHudStore, type HitKind } from '@/stores/hudStore';

const TICK_COLOR: Readonly<Record<HitKind, string>> = { hit: 'bg-hit', headshot: 'bg-hit-head', kill: 'bg-hit-kill' };

/**
 * Four short diagonal ticks around the centre, shown briefly after each target hit: white for a hit,
 * amber for a headshot, red and longer for a kill. Keyed by the hit counter, so every hit restarts the
 * fade-out animation.
 */
function HitMarker() {
  const seq = useHudStore((s) => s.hitSeq);
  const kind = useHudStore((s) => s.hitKind);
  if (seq === 0) return null;
  const tick = `absolute h-[2px] w-[8px] ${TICK_COLOR[kind]} shadow-[0_0_2px_rgba(0,0,0,0.9)]`;
  const animation = kind === 'kill' ? 'animate-kill-marker' : 'animate-hit-marker';
  return (
    <div
      key={seq}
      className={`absolute -left-[14px] -top-[14px] h-[28px] w-[28px] ${animation}`}
      data-testid="hit-marker"
      data-seq={seq}
      data-kind={kind}
    >
      <span className={`${tick} left-0 top-[4px] rotate-45`} />
      <span className={`${tick} right-0 top-[4px] -rotate-45`} />
      <span className={`${tick} bottom-[4px] left-0 -rotate-45`} />
      <span className={`${tick} bottom-[4px] right-0 rotate-45`} />
    </div>
  );
}

/** Classic four-line crosshair with a centre gap (pure CSS), plus the hit marker. */
export function Crosshair() {
  const line = 'absolute bg-hud shadow-[0_0_2px_rgba(0,0,0,0.9)]';
  return (
    <div className="absolute left-1/2 top-1/2 h-0 w-0" data-testid="crosshair" aria-hidden>
      <span className={`${line} -top-[11px] -left-px h-[7px] w-[2px]`} />
      <span className={`${line} top-[4px] -left-px h-[7px] w-[2px]`} />
      <span className={`${line} -left-[11px] -top-px h-[2px] w-[7px]`} />
      <span className={`${line} left-[4px] -top-px h-[2px] w-[7px]`} />
      <HitMarker />
    </div>
  );
}
