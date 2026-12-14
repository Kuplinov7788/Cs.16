import type { PlayerMovementState, Vec3 } from '@tactical/shared';

export const createMovementState = (feet: Vec3): PlayerMovementState => ({
  position: { x: feet.x, y: feet.y, z: feet.z },
  velocity: { x: 0, y: 0, z: 0 },
  grounded: false,
  stance: 'standing',
  crouchAmount: 0,
  timeSinceGrounded: 0,
  jumpBufferTimer: 0,
  surface: null,
});
