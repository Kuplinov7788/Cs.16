/**
 * Original training dummy: burlap body on a steel stand with a painted ring on the chest. Local space:
 * feet at the origin, front towards -Z (yaw 0, D-008). Every part stays inside the target hitbox
 * (`DEFAULT_TARGET_CONFIG`, checked by a test); per-part hitboxes come with TASK 007.
 */
export interface TargetPart {
  readonly name: string;
  /** Vertex colour (the whole dummy is one mesh: one draw call per target). */
  readonly color: string;
  readonly size: readonly [number, number, number];
  readonly center: readonly [number, number, number];
}

const BURLAP = '#b39b72';
const STEEL = '#4a5056';
const PAINT = '#b3261e';
const WHITE = '#ece6d6';

export const TARGET_PARTS: readonly TargetPart[] = [
  { name: 'base', color: STEEL, size: [0.5, 0.04, 0.3], center: [0, 0.02, 0] },
  { name: 'leg-l', color: BURLAP, size: [0.19, 0.76, 0.2], center: [-0.12, 0.42, 0] },
  { name: 'leg-r', color: BURLAP, size: [0.19, 0.76, 0.2], center: [0.12, 0.42, 0] },
  { name: 'torso', color: BURLAP, size: [0.5, 0.66, 0.26], center: [0, 1.13, 0] },
  { name: 'neck', color: STEEL, size: [0.1, 0.06, 0.1], center: [0, 1.49, 0] },
  { name: 'head', color: BURLAP, size: [0.22, 0.28, 0.22], center: [0, 1.66, 0] },
  { name: 'ring', color: PAINT, size: [0.22, 0.22, 0.01], center: [0, 1.18, -0.135] },
  { name: 'ring-core', color: WHITE, size: [0.1, 0.1, 0.01], center: [0, 1.18, -0.141] },
];
