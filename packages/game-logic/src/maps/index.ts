import type { MapDefinition } from '@tactical/shared';
import { TRAINING_GROUND } from './trainingGround';

export * from './trainingGround';
export * from './validateMap';

export const MAPS = {
  training: TRAINING_GROUND,
} as const satisfies Record<string, MapDefinition>;

export type MapId = keyof typeof MAPS;

export const isMapId = (value: string): value is MapId => Object.hasOwn(MAPS, value);

export const getMapDefinition = (id: MapId): MapDefinition => MAPS[id];
