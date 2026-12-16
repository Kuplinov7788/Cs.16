'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { DEFAULT_RENDER_CONFIG } from '@tactical/shared';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { CameraPose } from '@/game/runtime/types';

/** Below this difference (degrees) the zoom snaps to its target. */
const FOV_SNAP = 0.01;

/**
 * Drives the game loop from R3F's frame loop and copies the interpolated pose into the camera. The field of view
 * follows the scope with a short exponential zoom.
 */
export function FirstPersonCamera({ runtime }: { runtime: GameRuntime }) {
  const pose = useRef<CameraPose>({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: DEFAULT_RENDER_CONFIG.baseFovDeg });

  useFrame((state, delta) => {
    const camera = state.camera;
    // Yaw first, then pitch: no roll, no gimbal surprises.
    if (camera.rotation.order !== 'YXZ') camera.rotation.order = 'YXZ';
    runtime.update(delta);
    const p = runtime.getCameraPose(pose.current);
    camera.position.set(p.x, p.y, p.z);
    camera.rotation.set(p.pitch, p.yaw, 0);
    if (camera instanceof PerspectiveCamera && camera.fov !== p.fov) {
      const k = 1 - Math.exp(-DEFAULT_RENDER_CONFIG.zoomSharpness * delta);
      const next = camera.fov + (p.fov - camera.fov) * k;
      camera.fov = Math.abs(next - p.fov) < FOV_SNAP ? p.fov : next;
      camera.updateProjectionMatrix();
    }
  });

  return null;
}
