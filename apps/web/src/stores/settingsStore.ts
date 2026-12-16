import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  DEFAULT_MOUSE_CONFIG,
  DEFAULT_USER_SETTINGS,
  clamp,
  parseUserSettings,
  type TrainingPrimary,
  type UserSettings,
} from '@tactical/shared';

interface SettingsState extends UserSettings {
  setMouseSensitivity: (value: number) => void;
  setInvertY: (value: boolean) => void;
  setTrainingPrimary: (value: TrainingPrimary) => void;
  reset: () => void;
}

const normaliseSensitivity = (value: number): number => {
  const { minSensitivity, maxSensitivity, sensitivityStep } = DEFAULT_MOUSE_CONFIG;
  if (!Number.isFinite(value)) return DEFAULT_USER_SETTINGS.mouseSensitivity;
  const stepped = Math.round(value / sensitivityStep) * sensitivityStep;
  return Number(clamp(stepped, minSensitivity, maxSensitivity).toFixed(2));
};

/** User settings, persisted in localStorage and validated on load (D-013). */
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_USER_SETTINGS,
      setMouseSensitivity: (value) => set({ mouseSensitivity: normaliseSensitivity(value) }),
      setInvertY: (value) => set({ invertY: value }),
      setTrainingPrimary: (value) => set({ trainingPrimary: value }),
      reset: () => set({ ...DEFAULT_USER_SETTINGS }),
    }),
    {
      name: 'tactical-fps.settings',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state): UserSettings => selectUserSettings(state),
      // Stored data is untrusted: every field is validated, bad fields fall back to defaults.
      merge: (persisted, current) => ({ ...current, ...parseUserSettings(persisted) }),
    },
  ),
);

export function selectUserSettings(state: UserSettings): UserSettings {
  return { mouseSensitivity: state.mouseSensitivity, invertY: state.invertY, trainingPrimary: state.trainingPrimary };
}
