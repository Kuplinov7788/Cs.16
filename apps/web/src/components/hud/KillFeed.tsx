'use client';

import { useEffect } from 'react';
import { DEFAULT_RENDER_CONFIG, WEAPONS } from '@tactical/shared';
import { uz } from '@/i18n/uz';
import { LOCAL_PLAYER_ID } from '@/game/runtime/types';
import { useHudStore, type KillFeedEntry } from '@/stores/hudStore';

const displayName = (id: string): string =>
  id === LOCAL_PLAYER_ID ? uz.hud.you : (uz.hud.targetNames[id] ?? uz.hud.unknownTarget);

/** Original headshot mark: a head outline with a crosshair dot. */
function HeadshotIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-hit-head" role="img" aria-label={uz.hud.headshot} data-testid="kill-feed-headshot">
      <circle cx="8" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5 13.5h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="7" r="1.4" fill="currentColor" />
    </svg>
  );
}

/** One kill: removes itself `killFeedSeconds` after it was added (also after the HUD was hidden meanwhile). */
function KillFeedRow({ entry }: { entry: KillFeedEntry }) {
  const removeKill = useHudStore((s) => s.removeKill);
  useEffect(() => {
    const remaining = entry.addedAt + DEFAULT_RENDER_CONFIG.killFeedSeconds * 1000 - performance.now();
    const id = window.setTimeout(() => removeKill(entry.seq), Math.max(0, remaining));
    return () => window.clearTimeout(id);
  }, [entry.addedAt, entry.seq, removeKill]);
  const mine = entry.killerId === LOCAL_PLAYER_ID;
  return (
    <li
      className={`flex animate-feed-in items-center gap-2 rounded-sm px-2 py-1 text-xs ${mine ? 'border border-hit-kill/60 bg-black/55' : 'bg-black/45'}`}
      data-testid="kill-feed-entry"
      data-victim={entry.victimId}
      data-headshot={entry.headshot}
    >
      <span className="text-hud">{displayName(entry.killerId)}</span>
      <span className="text-stone-300">{WEAPONS[entry.weaponId].name}</span>
      {entry.headshot && <HeadshotIcon />}
      <span className="text-stone-100">{displayName(entry.victimId)}</span>
    </li>
  );
}

/** Recent kills, newest at the bottom, top-right under the FPS counter. */
export function KillFeed() {
  const entries = useHudStore((s) => s.killFeed);
  return (
    <ul className="absolute right-4 top-9 flex flex-col items-end gap-1" aria-label={uz.hud.killFeed} data-testid="kill-feed">
      {entries.map((entry) => (
        <KillFeedRow key={entry.seq} entry={entry} />
      ))}
    </ul>
  );
}
