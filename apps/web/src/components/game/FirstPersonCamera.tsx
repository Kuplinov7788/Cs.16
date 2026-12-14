'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { CameraPose } from '@/game/runtime/types';

/** Drives the game loop from R3F's frame loop and copies the interpolated pose into the camera. */
export function FirstPersonCamera({ runtime }: { runtime: GameRuntime }) {
  const pose = useRef<CameraPose>({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });

  useFrame((state, delta) => {
    const camera = state.camera;
    // Yaw first, then pitch: no roll, no gimbal surprises.
    if (camera.rotation.order !== 'YXZ') camera.rotation.order = 'YXZ';
    runtime.update(delta);
    const p = runtime.getCameraPose(pose.current);
    camera.position.set(p.x, p.y, p.z);
    camera.rotation.set(p.pitch, p.yaw, 0);
  });

  return null;
}
