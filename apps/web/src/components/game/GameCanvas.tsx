'use client';

import { memo } from 'react';
import { Canvas } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { FirstPersonCamera } from './FirstPersonCamera';
import { Lighting } from './Lighting';
import { MapView } from './MapView';

/**
 * The 3D scene. Memoised: pausing/resuming changes GameShell state, which must not push the whole
 * R3F tree through reconciliation again (BR-011). The scene itself is driven by `useFrame`.
 */
export const GameCanvas = memo(function GameCanvas({ runtime }: { runtime: GameRuntime }) {
  const env = runtime.map.environment;
  const sun = env.sunDirection;
  return (
    <div className="absolute inset-0" data-testid="game-canvas">
      <Canvas
        // 'percentage' = PCFShadowMap; three r187 removed PCFSoftShadowMap (R3F's default for `shadows`).
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: 75, near: 0.05, far: 400 }}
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
        <FirstPersonCamera runtime={runtime} />
      </Canvas>
    </div>
  );
});
