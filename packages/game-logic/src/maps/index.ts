import type { MapDefinition } from '@tactical/shared';
import { SAROB } from './sarob.ts';
import { SOHIL } from './sohil.ts';
import { TRAINING_GROUND } from './trainingGround.ts';

export * from './build.ts';
export * from './queries.ts';
export * from './sarob.ts';
export * from './sohil.ts';
export * from './trainingGround.ts';
export * from './validateMap.ts';

/** Every playable map by id, in menu order (D-011, D-038). */
export const MAPS = {
  training: TRAINING_GROUND,
  sarob: SAROB,
  sohil: SOHIL,
} as const satisfies Record<string, MapDefinition>;

export type MapId = keyof typeof MAPS;

export const MAP_IDS = Object.keys(MAPS) as readonly MapId[];

/** The map played when none is chosen (`/play` without `?map=`). */
export const DEFAULT_MAP_ID: MapId = 'training';

export const isMapId = (value: string): value is MapId => Object.hasOwn(MAPS, value);

export const getMapDefinition = (id: MapId): MapDefinition => MAPS[id];
