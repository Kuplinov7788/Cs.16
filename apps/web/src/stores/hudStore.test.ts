import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_RENDER_CONFIG } from '@tactical/shared';
import type { KillEvent } from '@/game/runtime/types';
import { INITIAL_HUD, useHudStore } from './hudStore';

const kill = (seq: number): KillEvent => ({
  seq,
  killerId: 'player',
  victimId: `target-${seq}`,
  weaponId: 'lochin_ar7',
  weaponName: 'Lochin AR-7',
  headshot: seq % 2 === 0,
  tick: seq * 10,
});

afterEach(() => useHudStore.getState().reset());

describe('hudStore (TASK 007)', () => {
  it('keeps the newest kills only, up to killFeedMaxEntries, and removes one by seq', () => {
    const max = DEFAULT_RENDER_CONFIG.killFeedMaxEntries;
    const store = useHudStore.getState();
    for (let seq = 1; seq <= max + 2; seq++) store.pushKill(kill(seq), seq * 100);
    const feed = useHudStore.getState().killFeed;
    expect(feed.map((k) => k.seq)).toEqual(Array.from({ length: max }, (_, i) => i + 3));
    expect(feed.at(-1)).toMatchObject({ ...kill(max + 2), addedAt: (max + 2) * 100 });
    useHudStore.getState().removeKill(4);
    expect(useHudStore.getState().killFeed.map((k) => k.seq)).not.toContain(4);
  });

  it('a hit records its kind and bumps the marker counter; reset clears a previous game', () => {
    const store = useHudStore.getState();
    store.registerHit('headshot');
    store.registerHit('kill');
    expect(useHudStore.getState()).toMatchObject({ hitSeq: 2, hitKind: 'kill' });
    store.setHud({ ...INITIAL_HUD, speed: 4 });
    store.pushKill(kill(1), 0);
    store.reset();
    expect(useHudStore.getState()).toMatchObject({ hud: INITIAL_HUD, hitSeq: 0, hitKind: 'hit', killFeed: [] });
  });
});
