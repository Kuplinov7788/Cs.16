import {
  clamp,
  degToRad,
  type GrenadeDetonation,
  type GrenadeExplosionConfig,
  type GrenadeFlashConfig,
  type GrenadeSmokeConfig,
  type Vec3,
} from '@tactical/shared';

/**
 * Explosive grenade damage at `distance` from the blast: full at the centre, falling linearly to 0 at the radius
 * (before the hit-zone armor rule; walls are checked by the caller with a line of sight, D-033).
 */
export const explosionDamageAt = (explosion: GrenadeExplosionConfig, distance: number): number => {
  const d = Math.max(0, distance);
  return d >= explosion.radius ? 0 : explosion.damage * (1 - d / explosion.radius);
};

/**
 * How strongly a flash at `point` blinds someone at `eye` looking along `viewDir` (unit), 0 … 1: falls linearly
 * with distance, full within `fullAngleDeg` of the view and fading to `behindFactor` straight behind.
 * The caller checks the line of sight (a wall between them = 0).
 */
export const flashAmount = (flash: GrenadeFlashConfig, eye: Vec3, viewDir: Vec3, point: Vec3): number => {
  const dx = point.x - eye.x;
  const dy = point.y - eye.y;
  const dz = point.z - eye.z;
  const distance = Math.hypot(dx, dy, dz);
  if (distance >= flash.radius) return 0;
  const byDistance = 1 - distance / flash.radius;
  if (distance < 1e-6) return byDistance;
  const cos = clamp((dx * viewDir.x + dy * viewDir.y + dz * viewDir.z) / distance, -1, 1);
  const angle = Math.acos(cos);
  const full = degToRad(flash.fullAngleDeg);
  const byAngle = angle <= full ? 1 : 1 - (1 - flash.behindFactor) * ((angle - full) / (Math.PI - full));
  return byDistance * byAngle;
};

/** Smoke cloud radius `age` seconds after it went off: grows, holds, thins out; 0 once it is gone. */
export const smokeRadiusAt = (smoke: GrenadeSmokeConfig, age: number): number => {
  if (age < 0 || age >= smoke.durationSeconds) return 0;
  const grow = Math.min(1, age / smoke.growSeconds);
  const fade = Math.min(1, (smoke.durationSeconds - age) / smoke.growSeconds);
  return smoke.radius * Math.min(grow, fade);
};

/** True when a thrown grenade goes off: after its fuse, or (smoke) once it is slow enough or at the latest time. */
export const grenadeDetonates = (detonation: GrenadeDetonation, ageSeconds: number, speed: number): boolean => {
  if (detonation.kind === 'timer') return ageSeconds >= detonation.seconds;
  if (ageSeconds >= detonation.maxSeconds) return true;
  return ageSeconds >= detonation.minSeconds && speed <= detonation.restSpeed;
};
