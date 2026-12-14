'use client';

import type { MapEnvironment } from '@tactical/shared';

const SUN_DISTANCE = 70;

export function Lighting({ environment }: { environment: MapEnvironment }) {
  const d = environment.sunDirection;
  const len = Math.hypot(d.x, d.y, d.z) || 1;
  const position: [number, number, number] = [
    (d.x / len) * SUN_DISTANCE,
    (d.y / len) * SUN_DISTANCE,
    (d.z / len) * SUN_DISTANCE,
  ];
  const e = environment.shadowExtent;
  return (
    <>
      <hemisphereLight args={['#d6e6ff', '#8a6f45', 0.85]} />
      <ambientLight intensity={0.12} />
      <directionalLight
        position={position}
        intensity={2.6}
        color="#fff1d4"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-e}
        shadow-camera-right={e}
        shadow-camera-top={e}
        shadow-camera-bottom={-e}
        shadow-camera-near={1}
        shadow-camera-far={SUN_DISTANCE * 2.2}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  );
}
