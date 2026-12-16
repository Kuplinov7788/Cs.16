import type { CharacterCollider, CharacterMoveResult, Stance, Vec3 } from '@tactical/shared';
import { DEFAULT_PHYSICS_CONFIG } from '@tactical/shared';

/**
 * Minimal collision backend for unit tests: infinite floor at y = 0, optional ceiling,
 * optional wall plane at x = wallX (blocks movement towards +X).
 */
export class FakeCollider implements CharacterCollider {
  private feet: Vec3;
  private stance: Stance = 'standing';
  private readonly options: { ceilingY?: number; wallX?: number };

  constructor(feet: Vec3, options: { ceilingY?: number; wallX?: number } = {}) {
    this.feet = { ...feet };
    this.options = options;
  }

  private height(stance: Stance): number {
    const c = DEFAULT_PHYSICS_CONFIG.character;
    return stance === 'standing' ? c.standingHeight : c.crouchingHeight;
  }

  getFeetPosition(): Vec3 {
    return { ...this.feet };
  }

  getStance(): Stance {
    return this.stance;
  }

  canStand(): boolean {
    if (this.options.ceilingY === undefined) return true;
    return this.feet.y + this.height('standing') <= this.options.ceilingY;
  }

  setStance(stance: Stance): boolean {
    if (stance === 'standing' && !this.canStand()) return false;
    this.stance = stance;
    return true;
  }

  teleport(feet: Vec3): void {
    this.feet = { ...feet };
  }

  move(desired: Vec3): CharacterMoveResult {
    const start = this.feet;
    let x = start.x + desired.x;
    let y = start.y + desired.y;
    const z = start.z + desired.z;
    let hitWall = false;
    let hitCeiling = false;
    const radius = DEFAULT_PHYSICS_CONFIG.character.radius;
    if (this.options.wallX !== undefined && x + radius > this.options.wallX) {
      x = this.options.wallX - radius;
      hitWall = true;
    }
    const top = this.options.ceilingY;
    if (top !== undefined && y + this.height(this.stance) > top) {
      y = top - this.height(this.stance);
      hitCeiling = true;
    }
    let grounded = false;
    if (y <= 0) {
      y = 0;
      grounded = true;
    }
    this.feet = { x, y, z };
    return {
      position: { ...this.feet },
      appliedDelta: { x: x - start.x, y: y - start.y, z: z - start.z },
      grounded,
      hitCeiling,
      hitWall,
      surface: grounded ? 'sand' : null,
    };
  }
}
