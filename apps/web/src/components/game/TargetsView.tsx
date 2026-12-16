'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, BufferAttribute, Color, MeshStandardMaterial, type BufferGeometry, type Group } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DEFAULT_RENDER_CONFIG, type TargetSpawn } from '@tactical/shared';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import {
  TARGET_FALL_PIVOT,
  TARGET_STAND,
  targetBodyParts,
  targetFallAmount,
  type TargetLoadout,
} from '@/game/render/targetModel';

const NO_TARGETS: readonly TargetSpawn[] = [];
const FLASH_COLOR = new Color('#ff2a12');
const FLASH_INTENSITY = 1.6;
const FALLEN_ANGLE = Math.PI / 2;

const loadoutOf = (t: TargetSpawn): TargetLoadout => ({ armor: (t.armor ?? 0) > 0, helmet: t.helmet ?? false });
const loadoutKey = (l: TargetLoadout): string => `${l.armor ? 'a' : '-'}${l.helmet ? 'h' : '-'}`;

/**
 * Body parts merged into one vertex-coloured geometry (one draw call per target), shifted so the fall
 * pivot is the origin (the pivot group then only needs a rotation).
 */
const createBodyGeometry = (loadout: TargetLoadout): BufferGeometry => {
  const color = new Color();
  const parts = targetBodyParts(loadout).map(({ size: [sx, sy, sz], center: [cx, cy, cz], color: hex }) => {
    const box = new BoxGeometry(sx, sy, sz).translate(cx, cy - TARGET_FALL_PIVOT.y, cz - TARGET_FALL_PIVOT.z);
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

/**
 * Training targets of the map. Each one flashes red when hit, folds down backwards when killed and swings
 * back up just before it respawns. Shadows are static (D-027): the shadow map is redrawn only on frames where a
 * target is moving.
 */
export function TargetsView({ runtime }: { runtime: GameRuntime }) {
  const targets: readonly TargetSpawn[] = runtime.map.targets ?? NO_TARGETS;
  const pivots = useRef<(Group | null)[]>([]);
  const angles = useRef<number[]>([]);

  const resources = useMemo(() => {
    const bodies = new Map<string, BufferGeometry>();
    for (const t of targets) {
      const key = loadoutKey(loadoutOf(t));
      if (!bodies.has(key)) bodies.set(key, createBodyGeometry(loadoutOf(t)));
    }
    const [sx, sy, sz] = TARGET_STAND.size;
    const [cx, cy, cz] = TARGET_STAND.center;
    return {
      bodies,
      stand: new BoxGeometry(sx, sy, sz).translate(cx, cy, cz),
      standMaterial: new MeshStandardMaterial({ color: TARGET_STAND.color, roughness: 0.7, metalness: 0.3 }),
      // One material per target, so each one flashes on its own.
      materials: targets.map(
        () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, emissive: FLASH_COLOR, emissiveIntensity: 0 }),
      ),
    };
  }, [targets]);

  useEffect(
    () => () => {
      for (const g of resources.bodies.values()) g.dispose();
      resources.stand.dispose();
      resources.standMaterial.dispose();
      for (const m of resources.materials) m.dispose();
    },
    [resources],
  );

  useFrame(({ gl }) => {
    const { targetHitFlashSeconds: flash, targetFallSeconds, targetRiseSeconds } = DEFAULT_RENDER_CONFIG;
    let moved = false;
    targets.forEach((target, i) => {
      const material = resources.materials[i];
      if (material) {
        const age = runtime.targetHitAge(target.id);
        const intensity = age < flash ? (1 - age / flash) * FLASH_INTENSITY : 0;
        if (material.emissiveIntensity !== intensity) material.emissiveIntensity = intensity;
      }
      const pivot = pivots.current[i];
      if (!pivot) return;
      const fall = targetFallAmount(
        runtime.targetDeathAge(target.id),
        runtime.targetRespawnIn(target.id),
        targetFallSeconds,
        targetRiseSeconds,
      );
      const angle = fall * FALLEN_ANGLE;
      if (angles.current[i] !== angle) {
        angles.current[i] = angle;
        pivot.rotation.x = angle; // +X: the top goes towards local +Z, i.e. backwards
        moved = true;
      }
    });
    if (moved) gl.shadowMap.needsUpdate = true;
  });

  return (
    <group name="targets">
      {targets.map((target, i) => (
        <group
          key={target.id}
          name={target.id}
          position={[target.position.x, target.position.y, target.position.z]}
          rotation={[0, target.yaw, 0]}
        >
          <mesh geometry={resources.stand} material={resources.standMaterial} castShadow receiveShadow />
          <group
            ref={(g) => {
              pivots.current[i] = g;
            }}
            position={[0, TARGET_FALL_PIVOT.y, TARGET_FALL_PIVOT.z]}
          >
            <mesh
              name={`${target.id}-body`}
              geometry={resources.bodies.get(loadoutKey(loadoutOf(target)))}
              material={resources.materials[i]}
              castShadow
              receiveShadow
            />
          </group>
        </group>
      ))}
    </group>
  );
}
