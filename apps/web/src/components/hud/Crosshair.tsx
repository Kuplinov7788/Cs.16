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

/**
 * Scope view: black outside a round lens, thin full-length reticle lines through the centre. The weapon model is
 * hidden meanwhile (D-030).
 */
function ScopeOverlay() {
  return (
    <div
      className="absolute inset-0"
      style={{ background: 'radial-gradient(circle at center, transparent 0, transparent 44vmin, #000 44.6vmin)' }}
      data-testid="scope-overlay"
      aria-hidden
    >
      <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-black/90" />
      <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-black/90" />
    </div>
  );
}

/** Classic four-line crosshair with a centre gap (pure CSS), or the scope overlay; plus the hit marker. */
export function Crosshair() {
  const scoped = useHudStore((s) => s.hud.scoped);
  const line = 'absolute bg-hud shadow-[0_0_2px_rgba(0,0,0,0.9)]';
  return (
    <>
      {scoped && <ScopeOverlay />}
      <div className="absolute left-1/2 top-1/2 h-0 w-0" data-testid="crosshair" data-scoped={scoped} aria-hidden>
        {!scoped && (
          <>
            <span className={`${line} -top-[11px] -left-px h-[7px] w-[2px]`} />
            <span className={`${line} top-[4px] -left-px h-[7px] w-[2px]`} />
            <span className={`${line} -left-[11px] -top-px h-[2px] w-[7px]`} />
            <span className={`${line} left-[4px] -top-px h-[2px] w-[7px]`} />
          </>
        )}
        <HitMarker />
      </div>
    </>
  );
}
