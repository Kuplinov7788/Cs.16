'use client';

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, BufferAttribute, Color, MeshStandardMaterial, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DEFAULT_RENDER_CONFIG, type TargetSpawn } from '@tactical/shared';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { TARGET_PARTS } from '@/game/render/targetModel';

const NO_TARGETS: readonly TargetSpawn[] = [];
const FLASH_COLOR = new Color('#ff2a12');
const FLASH_INTENSITY = 1.6;

/** All dummy parts merged into one vertex-coloured geometry (one draw call per target). */
const createTargetGeometry = (): BufferGeometry => {
  const color = new Color();
  const parts = TARGET_PARTS.map(({ size: [sx, sy, sz], center: [cx, cy, cz], color: hex }) => {
    const box = new BoxGeometry(sx, sy, sz).translate(cx, cy, cz);
    color.set(hex); // hex is sRGB; Color converts it to the linear working space
    const count = box.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
    box.setAttribute('color', new BufferAttribute(colors, 3));
    return box;
  });
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('Target geometry could not be merged');
  return merged;
};

/** Training targets of the map; each one flashes red for a moment when hit. */
export function TargetsView({ runtime }: { runtime: GameRuntime }) {
  const targets: readonly TargetSpawn[] = runtime.map.targets ?? NO_TARGETS;

  const resources = useMemo(
    () => ({
      geometry: createTargetGeometry(),
      // One material per target, so each one flashes on its own.
      materials: targets.map(
        () =>
          new MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.95,
            emissive: FLASH_COLOR,
            emissiveIntensity: 0,
          }),
      ),
    }),
    [targets],
  );

  useEffect(
    () => () => {
      resources.geometry.dispose();
      for (const m of resources.materials) m.dispose();
    },
    [resources],
  );

  // Hit flash: fades out over `targetHitFlashSeconds` after the last hit.
  useFrame(() => {
    const flash = DEFAULT_RENDER_CONFIG.targetHitFlashSeconds;
    targets.forEach((target, i) => {
      const material = resources.materials[i];
      if (!material) return;
      const age = runtime.targetHitAge(target.id);
      const intensity = age < flash ? (1 - age / flash) * FLASH_INTENSITY : 0;
      if (material.emissiveIntensity !== intensity) material.emissiveIntensity = intensity;
    });
  });

  return (
    <group name="targets">
      {targets.map((target, i) => (
        <mesh
          key={target.id}
          name={target.id}
          geometry={resources.geometry}
          material={resources.materials[i]}
          position={[target.position.x, target.position.y, target.position.z]}
          rotation={[0, target.yaw, 0]}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}
