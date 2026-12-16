import type { HitZone } from '@tactical/shared';

/**
 * Original training dummy: burlap body on a steel base plate, a painted ring on the chest; armored ones
 * wear olive vest plates and a steel helmet. Local space: feet at the origin, front towards -Z (yaw 0,
 * D-008). Every body part stays inside the hitbox of its zone (`DEFAULT_TARGET_CONFIG.hitboxes`, checked
 * by a test), so what you see is what you hit.
 */
export interface TargetPart {
  readonly name: string;
  /** Vertex colour (the body is one mesh: one draw call per target). */
  readonly color: string;
  readonly size: readonly [number, number, number];
  readonly center: readonly [number, number, number];
  /** Zone hitbox that must contain this part. */
  readonly zone: HitZone;
}

export interface TargetLoadout {
  readonly armor: boolean;
  readonly helmet: boolean;
}

const BURLAP = '#b39b72';
const STEEL = '#4a5056';
const PAINT = '#b3261e';
const WHITE = '#ece6d6';
const OLIVE = '#56603f';
const HELMET = '#3f4a3a';

const VEST_DEPTH = 0.02;
const TORSO_HALF_DEPTH = 0.13;

/** Base plate the dummy stands on: not part of the body (no hitbox), it stays put when the body falls. */
export const TARGET_STAND = { color: STEEL, size: [0.5, 0.04, 0.3], center: [0, 0.02, 0] } as const;

/**
 * A killed dummy folds backwards around this hinge (local y, z): ground level behind the body, so no
 * part ever dips below the ground while it falls.
 */
export const TARGET_FALL_PIVOT = { y: 0, z: 0.17 } as const;

/** Body parts for a loadout (vest plates on the torso, helmet on the head). */
export const targetBodyParts = ({ armor, helmet }: TargetLoadout): readonly TargetPart[] => {
  // The chest ring is painted on the vest when there is one.
  const ringZ = -(TORSO_HALF_DEPTH + (armor ? VEST_DEPTH : 0) + 0.005);
  const parts: TargetPart[] = [
    { name: 'leg-l', zone: 'legs', color: BURLAP, size: [0.19, 0.76, 0.2], center: [-0.12, 0.42, 0] },
    { name: 'leg-r', zone: 'legs', color: BURLAP, size: [0.19, 0.76, 0.2], center: [0.12, 0.42, 0] },
    { name: 'belly', zone: 'stomach', color: BURLAP, size: [0.5, 0.25, 0.26], center: [0, 0.925, 0] },
    { name: 'chest', zone: 'chest', color: BURLAP, size: [0.5, 0.41, 0.26], center: [0, 1.255, 0] },
    { name: 'neck', zone: 'head', color: STEEL, size: [0.1, 0.06, 0.1], center: [0, 1.49, 0] },
    { name: 'head', zone: 'head', color: BURLAP, size: [0.22, 0.26, 0.22], center: [0, 1.65, 0] },
    { name: 'ring', zone: 'chest', color: PAINT, size: [0.22, 0.22, 0.01], center: [0, 1.2, ringZ] },
    { name: 'ring-core', zone: 'chest', color: WHITE, size: [0.1, 0.1, 0.01], center: [0, 1.2, ringZ - 0.006] },
  ];
  if (armor) {
    const plateZ = TORSO_HALF_DEPTH + VEST_DEPTH / 2;
    for (const [side, z] of [['front', -plateZ], ['back', plateZ]] as const) {
      parts.push(
        { name: `vest-chest-${side}`, zone: 'chest', color: OLIVE, size: [0.46, 0.36, VEST_DEPTH], center: [0, 1.23, z] },
        { name: `vest-belly-${side}`, zone: 'stomach', color: OLIVE, size: [0.46, 0.22, VEST_DEPTH], center: [0, 0.94, z] },
      );
    }
  }
  if (helmet) {
    parts.push(
      { name: 'helmet', zone: 'head', color: HELMET, size: [0.25, 0.1, 0.25], center: [0, 1.75, 0] },
      { name: 'helmet-rim', zone: 'head', color: HELMET, size: [0.26, 0.025, 0.26], center: [0, 1.7, 0] },
    );
  }
  return parts;
};

/** Every loadout a dummy can have (tests check all of them). */
export const TARGET_LOADOUTS: readonly TargetLoadout[] = [
  { armor: false, helmet: false },
  { armor: true, helmet: false },
  { armor: true, helmet: true },
];

/**
 * How far a dummy has fallen: 0 = standing, 1 = flat on its back. A killed dummy folds down (ease-in) and
 * swings back up during the last `riseSeconds` before its respawn (ease-out), so it is upright exactly
 * when its hitboxes return: what you see is what you hit, also while it stands up.
 */
export const targetFallAmount = (
  deathAge: number | null,
  respawnIn: number | null,
  fallSeconds: number,
  riseSeconds: number,
): number => {
  if (deathAge === null) return 0;
  const t = Math.min(1, deathAge / fallSeconds);
  const fallen = t * t;
  if (respawnIn === null || respawnIn >= riseSeconds) return fallen;
  const r = Math.max(0, respawnIn) / riseSeconds;
  return Math.min(fallen, r * r);
};
