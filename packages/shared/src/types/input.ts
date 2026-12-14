/** Movement input for one simulation tick. Produced by the client, validated and consumed by the simulation. */
export interface MovementInput {
  /** -1 (backward) … 1 (forward). */
  readonly forward: number;
  /** -1 (left) … 1 (right). */
  readonly right: number;
  /** Jump key currently held. */
  readonly jump: boolean;
  /** Jump key was pressed since the previous tick (edge). */
  readonly jumpPressed: boolean;
  readonly sprint: boolean;
  readonly crouch: boolean;
  /** View yaw in radians (0 = -Z). */
  readonly yaw: number;
}

export const EMPTY_MOVEMENT_INPUT: MovementInput = Object.freeze({
  forward: 0,
  right: 0,
  jump: false,
  jumpPressed: false,
  sprint: false,
  crouch: false,
  yaw: 0,
});
