'use client';

import { memo, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import { DEFAULT_RENDER_CONFIG } from '@tactical/shared';
import type { SoundEngine } from '@/game/audio/SoundEngine';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { BombView } from './BombView';
import { FirstPersonCamera } from './FirstPersonCamera';
import { GrenadeEffects } from './GrenadeEffects';
import { ImpactMarks } from './ImpactMarks';
import { Lighting } from './Lighting';
import { MapView } from './MapView';
import { SoundSystem } from './SoundSystem';
import { TargetsView } from './TargetsView';
import { Viewmodel } from './Viewmodel';

/**
 * The sun, its shadow camera and every shadow caster (map solids, training targets) are static, so the shadow map is
 * drawn once instead of every frame (BR-014). Dynamic casters (players, grenades) will need
 * `autoUpdate` back on or a `needsUpdate` per change (decisions.md D-027).
 */
function StaticShadowMap() {
  const done = useRef(false);
  useFrame(({ gl }) => {
    if (done.current) return;
    done.current = true;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true; // rendered in this frame, after the map meshes exist
  });
  return null;
}

/**
 * While the menu overlay is open, render ~10 times per second instead of every display frame (BR-014).
 * `useFrame` (and so the game loop) still runs on each rendered frame; the fixed timestep keeps the
 * simulation at its tick rate.
 */
function PauseThrottle({ paused }: { paused: boolean }) {
  const setFrameloop = useThree((s) => s.setFrameloop);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!paused) return undefined;
    setFrameloop('demand');
    const id = window.setInterval(() => invalidate(), DEFAULT_RENDER_CONFIG.pausedFrameIntervalMs);
    return () => {
      window.clearInterval(id);
      setFrameloop('always');
    };
  }, [paused, setFrameloop, invalidate]);
  return null;
}

/**
 * The 3D scene. Memoised: GameShell state changes (errors, lock failures, …) must not push the whole
 * R3F tree through reconciliation again (BR-011); only `paused` reaches it (`runtime` and `sound` live as long as the
 * game). The scene itself is driven by `useFrame`.
 */
export const GameCanvas = memo(function GameCanvas({ runtime, sound, paused }: { runtime: GameRuntime; sound: SoundEngine; paused: boolean }) {
  const env = runtime.map.environment;
  const sun = env.sunDirection;
  return (
    <div className="absolute inset-0" data-testid="game-canvas">
      <Canvas
        // 'percentage' = PCFShadowMap; three r187 removed PCFSoftShadowMap (R3F's default for `shadows`).
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: DEFAULT_RENDER_CONFIG.baseFovDeg, near: 0.05, far: 400 }}
      >
        <color attach="background" args={[env.skyColor]} />
        <fog attach="fog" args={[env.fogColor, env.fogNear, env.fogFar]} />
        <Sky
          distance={1000}
          sunPosition={[sun.x, sun.y, sun.z]}
          turbidity={6}
          rayleigh={1.1}
          mieCoefficient={0.004}
          mieDirectionalG={0.8}
        />
        <Lighting environment={env} />
        <MapView map={runtime.map} />
        <TargetsView runtime={runtime} />
        <ImpactMarks runtime={runtime} />
        <GrenadeEffects runtime={runtime} />
        <BombView runtime={runtime} />
        <FirstPersonCamera runtime={runtime} />
        <SoundSystem runtime={runtime} sound={sound} />
        <Viewmodel runtime={runtime} />
        <StaticShadowMap />
        <PauseThrottle paused={paused} />
      </Canvas>
    </div>
  );
});
