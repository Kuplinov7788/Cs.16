'use client';

import { uz } from '@/i18n/uz';
import { useHudStore } from '@/stores/hudStore';

/** The plant progress bar under the crosshair while the button is held on a site (D-035). */
function PlantBar() {
  const progress = useHudStore((s) => s.hud.round?.bomb?.plantProgress ?? null);
  if (progress === null) return null;
  return (
    <div className="absolute left-1/2 top-[58%] w-64 -translate-x-1/2 text-center" data-testid="bomb-plant-bar">
      <div className="mb-1 text-xs uppercase tracking-widest text-hud">{uz.rounds.bomb.planting}</div>
      <div className="h-2 rounded-sm bg-black/50">
        <div
          className="h-2 rounded-sm bg-amber-400 transition-[width] duration-100 ease-linear"
          style={{ width: `${Math.round(progress * 100)}%` }}
          data-testid="bomb-plant-progress"
        />
      </div>
    </div>
  );
}

/** What the player should know about the bomb: carrying it, on a site (how to plant), lying on the ground. */
function BombStatus() {
  const status = useHudStore((s) => s.hud.round?.bomb?.status ?? null);
  const carried = useHudStore((s) => s.hud.round?.bomb?.carried ?? false);
  const onSite = useHudStore((s) => s.hud.round?.bomb?.onSite ?? null);
  const planting = useHudStore((s) => (s.hud.round?.bomb?.plantProgress ?? null) !== null);
  let text: string | null = null;
  if (carried && onSite && !planting) text = `${onSite} ${uz.rounds.bomb.onSite}`;
  else if (carried) text = uz.rounds.bomb.carried;
  else if (status === 'dropped') text = uz.rounds.bomb.dropped;
  if (text === null) return null;
  return (
    <div
      className={`absolute bottom-36 right-6 rounded-sm bg-black/35 px-3 py-1 text-right text-xs ${onSite ? 'text-amber-300' : 'text-hud'}`}
      data-testid="bomb-status"
    >
      {text}
    </div>
  );
}

/** Bomb HUD (rounds with the bomb only). */
export function BombPanel() {
  const active = useHudStore((s) => (s.hud.round?.bomb ?? null) !== null);
  if (!active) return null;
  return (
    <>
      <PlantBar />
      <BombStatus />
    </>
  );
}
