import type { MovementInput, Stance, SurfaceMaterial, Vec3 } from '@tactical/shared';

/** Anything that can feed player input into the runtime (keyboard/mouse, scripted tests, network replay). */
export interface InputSource {
  /** Mouse movement since the previous call, pixels. */
  consumeLookDelta(): { dx: number; dy: number };
  /** Movement input for one fixed tick. Consumes edge-triggered presses (jump). */
  sampleMovement(yaw: number): MovementInput;
}

/** Camera transform for rendering (interpolated between fixed ticks). */
export interface CameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

/** Values shown in the HUD. Rounded so that unchanged values do not trigger React renders. */
export interface HudSnapshot {
  readonly speed: number;
  readonly stance: Stance;
  readonly grounded: boolean;
  readonly surface: SurfaceMaterial | null;
  readonly fps: number;
}

/** Read-only state exposed to the `?debug=1` hook and e2e tests. */
export interface DebugSnapshot {
  readonly position: Vec3;
  readonly velocity: Vec3;
  readonly grounded: boolean;
  readonly stance: Stance;
  readonly crouchAmount: number;
  readonly eyeHeight: number;
  readonly surface: SurfaceMaterial | null;
  readonly yaw: number;
  readonly pitch: number;
  readonly tick: number;
  readonly respawns: number;
}
