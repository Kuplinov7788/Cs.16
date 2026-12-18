'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DEFAULT_RENDER_CONFIG } from '@tactical/shared';
import type { SoundEngine } from '@/game/audio/SoundEngine';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { CameraPose } from '@/game/runtime/types';

/**
 * Once a frame, after the game loop (`FirstPersonCamera` runs `runtime.update` first — mounted before this), moves the
 * listener to the camera and plays the sounds the runtime made since the last frame (TASK 016, D-041).
 */
export function SoundSystem({ runtime, sound }: { runtime: GameRuntime; sound: SoundEngine }) {
  const seq = useRef(0);
  const pose = useRef<CameraPose>({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: DEFAULT_RENDER_CONFIG.baseFovDeg });

  useFrame(() => {
    sound.setListener(runtime.getCameraPose(pose.current));
    seq.current = runtime.soundsSince(seq.current, (event) => sound.play(event));
  });

  return null;
}
