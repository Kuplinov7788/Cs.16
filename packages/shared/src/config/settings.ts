import { z } from 'zod';
import { DEFAULT_AUDIO_CONFIG } from './audio.ts';
import { DEFAULT_MOUSE_CONFIG } from './mouse.ts';
import { TRAINING_PRIMARIES } from './weapons.ts';

/** User-adjustable settings. Persisted on the client, so every value is validated (D-013). */
export const userSettingsSchema = z.object({
  mouseSensitivity: z
    .number()
    .finite()
    .min(DEFAULT_MOUSE_CONFIG.minSensitivity)
    .max(DEFAULT_MOUSE_CONFIG.maxSensitivity),
  invertY: z.boolean(),
  /** Primary weapon in the training mode (TASK 008). */
  trainingPrimary: z.enum(TRAINING_PRIMARIES),
  /** Master volume, 0 (silent) – 1 (TASK 016). */
  volume: z.number().finite().min(0).max(1),
});

export type UserSettings = z.infer<typeof userSettingsSchema>;

export const DEFAULT_USER_SETTINGS: UserSettings = Object.freeze({
  mouseSensitivity: DEFAULT_MOUSE_CONFIG.defaultSensitivity,
  invertY: false,
  trainingPrimary: 'lochin_ar7',
  volume: DEFAULT_AUDIO_CONFIG.defaultVolume,
});

/**
 * Parses untrusted settings (e.g. from localStorage). Every invalid or missing field falls back to its
 * default independently, so one bad value never resets the others.
 */
export const parseUserSettings = (raw: unknown): UserSettings => {
  const result: UserSettings = { ...DEFAULT_USER_SETTINGS };
  if (typeof raw !== 'object' || raw === null) return result;
  const record = raw as Record<string, unknown>;
  const shape = userSettingsSchema.shape;
  const sensitivity = shape.mouseSensitivity.safeParse(record['mouseSensitivity']);
  if (sensitivity.success) result.mouseSensitivity = sensitivity.data;
  const invertY = shape.invertY.safeParse(record['invertY']);
  if (invertY.success) result.invertY = invertY.data;
  const primary = shape.trainingPrimary.safeParse(record['trainingPrimary']);
  if (primary.success) result.trainingPrimary = primary.data;
  const volume = shape.volume.safeParse(record['volume']);
  if (volume.success) result.volume = volume.data;
  return result;
};
