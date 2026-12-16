import { isFiniteVec3, type Vec3 } from '../math/vec3.ts';
import type { HitZone } from '../types/combat.ts';

/** One damage hitbox of a body, in local space: feet at the origin, front towards -Z (D-008). */
export interface ZoneBox {
  readonly zone: HitZone;
  readonly center: Vec3;
  readonly halfExtents: Vec3;
}

/** Training target (dummy) layout and rules (D-029). */
export interface TargetConfig {
  /** Size of the player clip around the dummy (blocks movement, not bullets), m. */
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  /** Damage hitboxes per body zone; the visual model stays inside them (render test). */
  readonly hitboxes: readonly ZoneBox[];
  /** Seconds a knocked-down target stays down before it stands up again with full health and armor. */
  readonly respawnSeconds: number;
}

const box = (zone: HitZone, center: Vec3, halfExtents: Vec3): ZoneBox => Object.freeze({ zone, center, halfExtents });

export const DEFAULT_TARGET_CONFIG: TargetConfig = Object.freeze({
  width: 0.5,
  height: 1.8,
  depth: 0.3,
  // Stacked bottom to top; neighbours share a face, so every height belongs to exactly one zone.
  hitboxes: Object.freeze([
    box('legs', { x: 0, y: 0.42, z: 0 }, { x: 0.22, y: 0.38, z: 0.11 }), // 0.04 – 0.80 m
    box('stomach', { x: 0, y: 0.925, z: 0 }, { x: 0.25, y: 0.125, z: 0.17 }), // 0.80 – 1.05 m
    box('chest', { x: 0, y: 1.255, z: 0 }, { x: 0.25, y: 0.205, z: 0.17 }), // 1.05 – 1.46 m
    // The head zone is two boxes: a narrow neck and the head, so the air beside the neck is not a headshot.
    box('head', { x: 0, y: 1.49, z: 0 }, { x: 0.05, y: 0.03, z: 0.05 }), // neck 1.46 – 1.52 m
    box('head', { x: 0, y: 1.66, z: 0 }, { x: 0.13, y: 0.14, z: 0.13 }), // head 1.52 – 1.80 m
  ]),
  respawnSeconds: 3,
});

const EPSILON = 1e-9;

/** True if the interiors of two boxes overlap (touching faces do not count). */
export const zoneBoxesOverlap = (a: ZoneBox, b: ZoneBox): boolean =>
  (['x', 'y', 'z'] as const).every(
    (axis) => Math.abs(a.center[axis] - b.center[axis]) < a.halfExtents[axis] + b.halfExtents[axis] - EPSILON,
  );

/** Returns a list of problems (empty = valid): positive sizes, no overlapping boxes, a head and a body. */
export const validateZoneBoxes = (boxes: readonly ZoneBox[]): string[] => {
  const problems: string[] = [];
  boxes.forEach((b, i) => {
    const h = b.halfExtents;
    if (!isFiniteVec3(b.center) || !isFiniteVec3(h) || !(h.x > 0 && h.y > 0 && h.z > 0)) {
      problems.push(`hitbox #${i} (${b.zone}) must have a finite center and positive half extents`);
    }
    for (let j = i + 1; j < boxes.length; j++) {
      const other = boxes[j];
      if (other && zoneBoxesOverlap(b, other)) problems.push(`hitboxes #${i} (${b.zone}) and #${j} (${other.zone}) overlap`);
    }
  });
  if (!boxes.some((b) => b.zone === 'head')) problems.push('no head hitbox');
  if (!boxes.some((b) => b.zone === 'chest')) problems.push('no chest hitbox');
  return problems;
};
