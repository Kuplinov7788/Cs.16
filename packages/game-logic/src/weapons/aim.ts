import { clamp, degToRad, type MovementConfig, type Vec3, type WeaponDefinition } from '@tactical/shared';

/** Where and how the shooter is aiming during this tick. */
export interface AimState {
  /** Eye position (shot origin). */
  readonly eye: Vec3;
  readonly yaw: number;
  readonly pitch: number;
  readonly horizontalSpeed: number;
  readonly grounded: boolean;
  readonly crouched: boolean;
}

/** Unit view direction for yaw/pitch (yaw 0 → -Z, positive pitch looks up; D-008). */
export const viewDirection = (yaw: number, pitch: number): Vec3 => ({
  x: -Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});

/**
 * Direction deviated from the view by `right` / `up` radians in the camera plane
 * (stable at any pitch, unlike adding the offsets to yaw/pitch).
 */
export const deviatedDirection = (yaw: number, pitch: number, right: number, up: number): Vec3 => {
  const f = viewDirection(yaw, pitch);
  const r = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
  // up = right × forward
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
  const tr = Math.tan(right);
  const tu = Math.tan(up);
  const d = { x: f.x + r.x * tr + u.x * tu, y: f.y + r.y * tr + u.y * tu, z: f.z + r.z * tr + u.z * tu };
  const len = Math.hypot(d.x, d.y, d.z);
  return { x: d.x / len, y: d.y / len, z: d.z / len };
};

/** Radius of the inaccuracy cone, radians: base + movement + air, scaled while crouched. */
export const inaccuracyFor = (weapon: WeaponDefinition, aim: AimState, movement: MovementConfig): number => {
  const { spread } = weapon;
  const moving = clamp(aim.horizontalSpeed / movement.runSpeed, 0, 1);
  let deg = spread.baseDeg + spread.movingDeg * moving + (aim.grounded ? 0 : spread.airDeg);
  if (aim.crouched) deg *= spread.crouchMultiplier;
  return degToRad(deg);
};
