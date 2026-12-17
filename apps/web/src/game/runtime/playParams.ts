import { DEFAULT_MAP_ID, isMapId, type MapId } from '@tactical/game-logic';
import type { GameMode } from './types';

/** What `/play` was asked to start: a mode on a map, or an unknown map id (D-038). */
export type PlayParams =
  | { readonly ok: true; readonly mode: GameMode; readonly mapId: MapId }
  | { readonly ok: false; readonly mode: GameMode };

/**
 * Reads `/play?mode=rounds&map=<id>`: `mode=rounds` plays rounds against the targets (D-034), anything else is free
 * practice; no `map` is the default map. A `map` that is no registered id is reported, not replaced: the player
 * followed a link to a map that does not exist.
 */
export const parsePlayParams = (search: string): PlayParams => {
  const params = new URLSearchParams(search);
  const mode: GameMode = params.get('mode') === 'rounds' ? 'rounds' : 'training';
  const map = params.get('map');
  if (map === null) return { ok: true, mode, mapId: DEFAULT_MAP_ID };
  return isMapId(map) ? { ok: true, mode, mapId: map } : { ok: false, mode };
};

/** The `/play` link for a map and a mode (main menu). */
export const playHref = (mapId: MapId, mode: GameMode): string => {
  const params = new URLSearchParams();
  if (mode === 'rounds') params.set('mode', 'rounds');
  params.set('map', mapId);
  return `/play?${params.toString()}`;
};
