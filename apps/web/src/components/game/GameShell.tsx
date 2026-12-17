'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_RENDER_CONFIG } from '@tactical/shared';
import { GameRuntime } from '@/game/runtime/GameRuntime';
import { parsePlayParams } from '@/game/runtime/playParams';
import { InputManager } from '@/game/input/InputManager';
import { uz } from '@/i18n/uz';
import { selectUserSettings, useSettingsStore } from '@/stores/settingsStore';
import { useHudStore } from '@/stores/hudStore';
import { FlashOverlay } from '@/components/hud/FlashOverlay';
import { Hud } from '@/components/hud/Hud';
import { PauseOverlay, type GameStatus } from '@/components/hud/PauseOverlay';
import { CanvasErrorBoundary } from './CanvasErrorBoundary';
import { GameCanvas } from './GameCanvas';

/**
 * Owns the lifetime of the React-independent game core (InputManager + GameRuntime) and
 * composes the 3D canvas, HUD and menu overlay around it.
 */
export function GameShell() {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<InputManager | null>(null);
  const [runtime, setRuntime] = useState<GameRuntime | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [started, setStarted] = useState(false);
  const [lockFailed, setLockFailed] = useState(false);
  // `/play?mode=rounds&map=<id>` (D-034, D-038). Client only (no SSR): window exists.
  const [params] = useState(() => parsePlayParams(window.location.search));
  const { mode } = params;
  const mapId = params.ok ? params.mapId : null;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapId === null) return undefined; // an unknown map: nothing to load
    let cancelled = false;
    let created: GameRuntime | null = null;

    const input = new InputManager({
      onPointerLockChange: (isLocked) => {
        setLocked(isLocked);
        if (isLocked) {
          setStarted(true);
          setLockFailed(false);
        }
      },
      onPointerLockError: () => setLockFailed(true),
    });
    input.attach(container);
    inputRef.current = input;
    const hud = useHudStore.getState();
    hud.reset(); // no hit marker or kill feed left over from a previous game

    GameRuntime.create({
      mapId,
      mode,
      input,
      settings: selectUserSettings(useSettingsStore.getState()),
      onHudUpdate: (snapshot) => hud.setHud(snapshot),
      onTargetHit: (e) => hud.registerHit(e.killed ? 'kill' : e.zone === 'head' ? 'headshot' : 'hit'),
      onKill: (e) => hud.pushKill(e, performance.now()),
    })
      .then((rt) => {
        if (cancelled) {
          rt.dispose();
          return;
        }
        created = rt;
        setRuntime(rt);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });

    const unsubscribe = useSettingsStore.subscribe((state) => created?.setSettings(selectUserSettings(state)));

    return () => {
      cancelled = true;
      unsubscribe();
      input.detach();
      inputRef.current = null;
      created?.dispose();
    };
  }, [mode, mapId]);

  // Rounds: the match starts when the player first enters the game, not while the menu is still open
  // (the simulation keeps running under the menu, D-027).
  useEffect(() => {
    if (started && mode === 'rounds') runtime?.restartMatch();
  }, [started, mode, runtime]);

  // Read-only debug hook for e2e tests, only with ?debug=1.
  useEffect(() => {
    if (!runtime) return undefined;
    if (new URLSearchParams(window.location.search).get('debug') !== '1') return undefined;
    window.__TACTICAL_DEBUG__ = {
      snapshot: () => runtime.getDebugSnapshot(),
      config: () => ({ ...runtime.getDebugConfig(), killFeedSeconds: DEFAULT_RENDER_CONFIG.killFeedSeconds }),
      pointerLocked: () => inputRef.current?.isLocked ?? false,
    };
    return () => {
      delete window.__TACTICAL_DEBUG__;
    };
  }, [runtime]);

  // Ctrl+W (crouch + forward) closes the tab and no page can intercept it (D-010). Once a game has
  // started, ask before leaving: the browser shows its "Leave site?" dialog (BR-007).
  useEffect(() => {
    if (!started) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = ''; // older browsers need it to show the dialog
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [started]);

  const handleCanvasError = useCallback((message: string) => {
    inputRef.current?.exitPointerLock();
    setError(message);
  }, []);

  const handlePlay = useCallback(async () => {
    const ok = (await inputRef.current?.requestPointerLock()) ?? false;
    if (!ok) setLockFailed(true);
  }, []);

  const handleRestart = useCallback(() => {
    runtime?.restartMatch();
    void inputRef.current?.requestPointerLock();
  }, [runtime]);

  const loadError = mapId === null ? uz.overlay.unknownMap : error;
  const status: GameStatus = loadError ? 'error' : runtime ? 'ready' : 'loading';

  return (
    <div ref={containerRef} className="relative h-dvh w-full select-none overflow-hidden bg-black">
      {runtime && (
        <CanvasErrorBoundary onError={handleCanvasError}>
          <GameCanvas runtime={runtime} paused={!locked} />
        </CanvasErrorBoundary>
      )}
      {runtime && <FlashOverlay runtime={runtime} />}
      {runtime && locked && <Hud />}
      {!locked && (
        <PauseOverlay
          mode={mode}
          mapName={mapId === null ? null : uz.maps[mapId].name}
          status={status}
          error={loadError}
          lockFailed={lockFailed}
          started={started}
          onPlay={() => void handlePlay()}
          onRestart={mode === 'rounds' && runtime ? handleRestart : null}
          fullscreenTarget={containerRef}
        />
      )}
    </div>
  );
}
