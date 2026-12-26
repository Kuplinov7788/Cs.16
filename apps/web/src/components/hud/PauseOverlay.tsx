'use client';

import Link from 'next/link';
import { useState, type RefObject } from 'react';
import { motion } from 'framer-motion';
import { DEFAULT_AUDIO_CONFIG, DEFAULT_MOUSE_CONFIG, TRAINING_PRIMARIES, WEAPONS } from '@tactical/shared';
import { enterFullscreenWithKeyboardLock, isFullscreenSupported } from '@/game/input/fullscreen';
import { uz } from '@/i18n/uz';
import { useSettingsStore } from '@/stores/settingsStore';
import { ControlsList } from '@/components/menu/ControlsList';
import type { GameMode } from '@/game/runtime/types';

export type GameStatus = 'loading' | 'ready' | 'error';

interface PauseOverlayProps {
  readonly status: GameStatus;
  /** Free practice offers the training primary; rounds do not (weapons are bought there, D-037). */
  readonly mode: GameMode;
  /** The map being played (shown in the header); null when the requested map does not exist (D-038). */
  readonly mapName: string | null;
  readonly error: string | null;
  readonly lockFailed: boolean;
  readonly started: boolean;
  readonly onPlay: () => void;
  /** Rounds mode: start the match again (null in free practice). */
  readonly onRestart: (() => void) | null;
  /** Plays a short tone at the chosen volume when the slider is let go (TASK 016). */
  readonly onVolumePreview: () => void;
  readonly fullscreenTarget: RefObject<HTMLDivElement | null>;
}

export function PauseOverlay({ status, mode, mapName, error, lockFailed, started, onPlay, onRestart, onVolumePreview, fullscreenTarget }: PauseOverlayProps) {
  const sensitivity = useSettingsStore((s) => s.mouseSensitivity);
  const invertY = useSettingsStore((s) => s.invertY);
  const setSensitivity = useSettingsStore((s) => s.setMouseSensitivity);
  const setInvertY = useSettingsStore((s) => s.setInvertY);
  const volume = useSettingsStore((s) => s.volume);
  const setVolume = useSettingsStore((s) => s.setVolume);
  const primary = useSettingsStore((s) => s.trainingPrimary);
  const setPrimary = useSettingsStore((s) => s.setTrainingPrimary);
  const reset = useSettingsStore((s) => s.reset);
  const [fullscreenNote, setFullscreenNote] = useState<string | null>(null);
  const fullscreenSupported = isFullscreenSupported();

  const handleFullscreen = async () => {
    const target = fullscreenTarget.current;
    if (!target) return;
    const result = await enterFullscreenWithKeyboardLock(target);
    setFullscreenNote(result.keyboardLocked ? uz.overlay.fullscreenHint : result.fullscreen ? uz.overlay.crouchHint : null);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      // Centred with auto margins, not items-center: a panel taller than the window must start at the top and
      // scroll, otherwise its top (the play button) overflows upwards out of reach (BR-027).
      className="absolute inset-0 z-10 flex overflow-y-auto bg-black/55 p-4 backdrop-blur-[2px]"
      data-testid="pause-overlay"
    >
      <div className="m-auto w-full max-w-md rounded-sm border border-stone-700/70 bg-black/75 p-6 font-mono text-stone-200 shadow-2xl">
        <h1 className="flex justify-between text-xs uppercase tracking-[0.3em] text-stone-500">
          <span>{uz.overlay.menuTitle}</span>
          {mapName && (
            <span className="tracking-widest" data-testid="overlay-map">
              {uz.overlay.map}: <span className="text-stone-300">{mapName}</span>
            </span>
          )}
        </h1>

        {status === 'loading' && <p className="mt-4 text-hud">{uz.overlay.loading}</p>}
        {status === 'error' && (
          <div role="alert" className="mt-4 text-red-300">
            <p>{uz.overlay.loadError}</p>
            {error && <pre className="mt-2 whitespace-pre-wrap text-xs text-red-400/80">{error}</pre>}
          </div>
        )}
        {status === 'ready' && (
          <button
            type="button"
            onClick={onPlay}
            data-testid="play-button"
            className="mt-4 w-full rounded-sm border border-hud/60 bg-hud/10 px-4 py-3 text-lg uppercase tracking-widest text-hud transition-colors hover:bg-hud/20"
          >
            {started ? uz.overlay.resume : uz.overlay.play}
          </button>
        )}
        {status === 'ready' && started && onRestart && (
          <button
            type="button"
            onClick={onRestart}
            data-testid="restart-button"
            className="mt-2 w-full rounded-sm border border-stone-600 px-4 py-2 text-sm uppercase tracking-widest text-stone-200 transition-colors hover:bg-stone-800"
          >
            {uz.rounds.restart}
            <span className="block text-[10px] normal-case tracking-normal text-stone-500">{uz.rounds.restartHint}</span>
          </button>
        )}
        {lockFailed && (
          <p role="alert" className="mt-2 text-sm text-amber-300">
            {uz.overlay.lockFailed}
          </p>
        )}

        <section className="mt-6 space-y-3 border-t border-stone-800 pt-4 text-sm">
          <label className="block">
            <span className="flex justify-between">
              <span>{uz.overlay.sensitivity}</span>
              <span className="text-hud" data-testid="sensitivity-value">
                {sensitivity.toFixed(2)}
              </span>
            </span>
            <input
              type="range"
              min={DEFAULT_MOUSE_CONFIG.minSensitivity}
              max={DEFAULT_MOUSE_CONFIG.maxSensitivity}
              step={DEFAULT_MOUSE_CONFIG.sensitivityStep}
              value={sensitivity}
              onChange={(e) => setSensitivity(Number(e.target.value))}
              className="mt-1 w-full accent-[var(--color-hud)]"
              data-testid="sensitivity-slider"
            />
          </label>
          <label className="block">
            <span className="flex justify-between">
              <span>{uz.overlay.volume}</span>
              <span className="text-hud" data-testid="volume-value">
                {volume === 0 ? uz.overlay.volumeOff : `${Math.round(volume * 100)}%`}
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={DEFAULT_AUDIO_CONFIG.volumeStep}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              onPointerUp={onVolumePreview}
              onKeyUp={onVolumePreview}
              className="mt-1 w-full accent-[var(--color-hud)]"
              data-testid="volume-slider"
            />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={invertY} onChange={(e) => setInvertY(e.target.checked)} />
            <span>{uz.overlay.invertY}</span>
          </label>
          {mode === 'training' && (
            <fieldset data-testid="primary-weapon">
              <legend>{uz.overlay.primaryWeapon}</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {TRAINING_PRIMARIES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={primary === id}
                    onClick={() => setPrimary(id)}
                    data-testid={`primary-${id}`}
                    className={`rounded-sm border px-3 py-1 text-xs ${
                      primary === id ? 'border-hud text-hud' : 'border-stone-700 text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    {WEAPONS[id].name}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-stone-500">{uz.overlay.primaryHint}</p>
            </fieldset>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={reset}
              className="rounded-sm border border-stone-700 px-3 py-1 text-xs text-stone-300 hover:bg-stone-800"
            >
              {uz.overlay.resetSettings}
            </button>
            {fullscreenSupported && (
              <button
                type="button"
                onClick={() => void handleFullscreen()}
                className="rounded-sm border border-stone-700 px-3 py-1 text-xs text-stone-300 hover:bg-stone-800"
              >
                {uz.overlay.fullscreen}
              </button>
            )}
          </div>
          {fullscreenNote && <p className="text-xs text-stone-400">{fullscreenNote}</p>}
          <p className="text-xs text-stone-500">{uz.overlay.crouchHint}</p>
        </section>

        <section className="mt-6 border-t border-stone-800 pt-4">
          <ControlsList />
        </section>

        <Link href="/" className="mt-6 inline-block text-sm text-stone-400 underline-offset-4 hover:text-hud hover:underline">
          ← {uz.overlay.mainMenu}
        </Link>
      </div>
    </motion.div>
  );
}
