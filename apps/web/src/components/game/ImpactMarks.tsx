'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { DEFAULT_RENDER_CONFIG } from '@tactical/shared';
import type { GameRuntime } from '@/game/runtime/GameRuntime';

const MARK_SIZE = 0.07;
/** Lift off the surface (polygonOffset does the rest against z-fighting). */
const SURFACE_LIFT = 0.003;
const PLANE_NORMAL = new Vector3(0, 0, 1);

/** Bullet holes on world geometry: one instanced quad per impact, oldest replaced first. */
export function ImpactMarks({ runtime }: { runtime: GameRuntime }) {
  const capacity = DEFAULT_RENDER_CONFIG.maxImpactMarks;
  const mesh = useRef<InstancedMesh>(null);
  const shownVersion = useRef(-1);

  const { geometry, material } = useMemo(
    () => ({
      geometry: new PlaneGeometry(MARK_SIZE, MARK_SIZE),
      material: new MeshBasicMaterial({
        color: '#17130f',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  const scratch = useMemo(() => ({ object: new Object3D(), normal: new Vector3(), roll: new Quaternion() }), []);

  useFrame(() => {
    const instanced = mesh.current;
    if (!instanced) return;
    const { version, marks } = runtime.getImpacts();
    if (version === shownVersion.current) return;
    shownVersion.current = version;
    const { object, normal, roll } = scratch;
    marks.forEach((mark, i) => {
      normal.set(mark.normal.x, mark.normal.y, mark.normal.z);
      object.position.set(
        mark.point.x + normal.x * SURFACE_LIFT,
        mark.point.y + normal.y * SURFACE_LIFT,
        mark.point.z + normal.z * SURFACE_LIFT,
      );
      object.quaternion.setFromUnitVectors(PLANE_NORMAL, normal);
      object.quaternion.multiply(roll.setFromAxisAngle(PLANE_NORMAL, i * 2.39996)); // varied, deterministic roll
      object.scale.setScalar(mark.onTarget ? 0 : 1); // no holes on the dummies
      object.updateMatrix();
      instanced.setMatrixAt(i, object.matrix);
    });
    instanced.count = marks.length;
    instanced.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, capacity]}
      count={0}
      frustumCulled={false}
      name="impact-marks"
    />
  );
}
