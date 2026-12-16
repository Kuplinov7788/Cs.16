import type { Collider, KinematicCharacterController, RigidBody } from '@dimforge/rapier3d-compat';
import {
  degToRad,
  IDENTITY_QUAT,
  type CharacterCollider,
  type CharacterMoveResult,
  type CharacterPhysicsConfig,
  type Stance,
  type SurfaceMaterial,
  type Vec3,
} from '@tactical/shared';
import { CollisionGroups } from './collisionGroups.ts';
import type { PhysicsWorld } from './PhysicsWorld.ts';

/** Contact normals pointing further down than this (Y of the obstacle's outward normal) are ceilings. */
const CEILING_NORMAL_Y = -0.7;
/** Below this horizontal move per tick (m) there is no direction to probe for a step. */
const STEP_PROBE_MIN_DELTA = 1e-4;
/** How far past the landing contact the step's top surface is sampled, m. */
const STEP_TOP_INSET = 0.02;
/** Ground probe starts slightly above the feet so it never begins inside the floor. */
const PROBE_START_OFFSET = 0.05;
const SYNC_EPSILON = 1e-6;

/**
 * Player collision capsule driven by Rapier's kinematic character controller (D-005).
 * Implements `CharacterCollider`, so `game-logic` can drive it without knowing about Rapier.
 * Position is tracked as the capsule centre internally and exposed as the feet position.
 */
export class CharacterBody implements CharacterCollider {
  private readonly physics: PhysicsWorld;
  private readonly config: CharacterPhysicsConfig;
  private readonly body: RigidBody;
  private readonly collider: Collider;
  private readonly controller: KinematicCharacterController;
  private stance: Stance = 'standing';
  /** Contacts with a normal Y below this are too steep to climb and block like a wall (BR-002). */
  private readonly blockingNormalY: number;
  private center: Vec3;
  private disposed = false;

  constructor(physics: PhysicsWorld, feet: Vec3, config: CharacterPhysicsConfig) {
    this.physics = physics;
    this.config = config;
    const { rapier, world } = physics;
    this.blockingNormalY = Math.cos(degToRad(config.maxSlopeClimbAngleDeg));
    this.center = this.centerFromFeet(feet, 'standing');
    this.body = world.createRigidBody(
      rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(this.center.x, this.center.y, this.center.z),
    );
    this.collider = world.createCollider(
      rapier.ColliderDesc.capsule(this.halfHeight('standing'), config.radius).setCollisionGroups(CollisionGroups.player),
      this.body,
    );
    const controller = world.createCharacterController(config.skinWidth);
    controller.setUp({ x: 0, y: 1, z: 0 });
    controller.setSlideEnabled(true);
    controller.setMaxSlopeClimbAngle(degToRad(config.maxSlopeClimbAngleDeg));
    controller.setMinSlopeSlideAngle(degToRad(config.minSlopeSlideAngleDeg));
    controller.enableAutostep(config.autostepMaxHeight, config.autostepMinWidth, false);
    controller.enableSnapToGround(config.snapToGroundDistance);
    controller.setApplyImpulsesToDynamicBodies(true);
    this.controller = controller;
    world.propagateModifiedBodyPositionsToColliders();
  }

  /** Handle of the movement capsule (exclude it from the owner's own raycasts). */
  get colliderHandle(): number {
    return this.collider.handle;
  }

  getStance(): Stance {
    return this.stance;
  }

  /**
   * Feet = ground contact point. The capsule floats `skinWidth` above it (KCC offset), so a character
   * standing on y = 0 reports feet y ≈ 0.
   */
  getFeetPosition(): Vec3 {
    return {
      x: this.center.x,
      y: this.center.y - this.height(this.stance) / 2 - this.config.skinWidth,
      z: this.center.z,
    };
  }

  move(desiredDelta: Vec3): CharacterMoveResult {
    this.assertAlive();
    this.syncIfStale();
    const { rapier } = this.physics;
    this.controller.computeColliderMovement(
      this.collider,
      desiredDelta,
      rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      CollisionGroups.player,
    );
    const m = this.controller.computedMovement();
    const grounded = this.controller.computedGrounded();
    let hitCeiling = false;
    let hitWall = false;
    const count = this.controller.numComputedCollisions();
    for (let i = 0; i < count; i++) {
      const collision = this.controller.computedCollision(i);
      if (!collision) continue;
      const ny = collision.normal1.y;
      if (ny < CEILING_NORMAL_Y) hitCeiling = true;
      else if (ny < this.blockingNormalY) hitWall = true; // walls, overhangs and unclimbable slopes
    }
    this.center = { x: this.center.x + m.x, y: this.center.y + m.y, z: this.center.z + m.z };
    // A low edge in front of a grounded character is a step, not a wall: the capsule's round bottom touches
    // it with a steep normal, but the controller climbs it if the walking speed is kept (BR-003).
    if (hitWall && grounded && this.stepAhead(desiredDelta)) hitWall = false;
    this.body.setNextKinematicTranslation(this.center);
    const position = this.getFeetPosition();
    return {
      position,
      appliedDelta: { x: m.x, y: m.y, z: m.z },
      grounded,
      hitCeiling,
      hitWall,
      surface: grounded ? this.probeSurface(position) : null,
    };
  }

  /**
   * True if a step the controller's autostep can climb lies ahead in the direction of `desiredDelta`: from
   * the current position the capsule can rise by `autostepMaxHeight`, move `autostepMinWidth` forward and
   * land on walkable ground at most `autostepMaxHeight` above the feet (the checks Rapier's autostep makes).
   * Walls, crates taller than a step and unclimbable slopes fail one of the casts.
   */
  private stepAhead(desiredDelta: Vec3): boolean {
    const length = Math.hypot(desiredDelta.x, desiredDelta.z);
    if (length < STEP_PROBE_MIN_DELTA) return false;
    const forward = { x: desiredDelta.x / length, y: 0, z: desiredDelta.z / length };
    const { rapier, world } = this.physics;
    const { autostepMaxHeight, autostepMinWidth } = this.config;
    const shape = this.collider.shape;
    const cast = (from: Vec3, direction: Vec3, distance: number) =>
      world.castShape(
        from,
        IDENTITY_QUAT,
        direction,
        shape,
        0,
        distance,
        true,
        rapier.QueryFilterFlags.EXCLUDE_SENSORS,
        CollisionGroups.player,
        this.collider,
      );
    if (cast(this.center, { x: 0, y: 1, z: 0 }, autostepMaxHeight)) return false; // no head room to step up
    const raised = { x: this.center.x, y: this.center.y + autostepMaxHeight, z: this.center.z };
    if (cast(raised, forward, autostepMinWidth)) return false; // taller than a step
    const ahead = { x: raised.x + forward.x * autostepMinWidth, y: raised.y, z: raised.z + forward.z * autostepMinWidth };
    const landing = cast(ahead, { x: 0, y: -1, z: 0 }, autostepMaxHeight);
    if (!landing) return false;
    // The round bottom may land on the step's edge (a steep contact normal even on a flat step), so the
    // surface itself is checked just past the contact point: a flat top passes, a steep slope does not.
    const w = landing.witness1;
    const top = this.physics.raycast(
      { x: w.x + forward.x * STEP_TOP_INSET, y: w.y + PROBE_START_OFFSET, z: w.z + forward.z * STEP_TOP_INSET },
      { x: 0, y: -1, z: 0 },
      2 * PROBE_START_OFFSET,
      { groups: CollisionGroups.worldQuery, excludeColliderHandle: this.collider.handle },
    );
    // The round bottom also rolls over edges a little higher than a step; those stay walls (BR-002 speed).
    const stepHeight = top === null ? Number.POSITIVE_INFINITY : top.point.y - this.getFeetPosition().y;
    return top !== null && top.normal.y >= this.blockingNormalY && stepHeight <= autostepMaxHeight;
  }

  canStand(): boolean {
    this.assertAlive();
    if (this.stance === 'standing') return true;
    const { rapier, world } = this.physics;
    const { radius, skinWidth, standingHeight } = this.config;
    const feet = this.getFeetPosition();
    // Test capsule (BR-005): its lower sphere centre matches the real capsule's, but it is `skinWidth`
    // thinner, so floors, slopes and touching walls never count as blocked. Its top reaches the height
    // the KCC really needs: capsule top (feet + skin + height) plus the controller's own skin gap.
    const testRadius = radius - skinWidth;
    const testHalfHeight = standingHeight / 2 + skinWidth - radius;
    const testCenter = { x: feet.x, y: feet.y + standingHeight / 2 + 2 * skinWidth, z: feet.z };
    const shape = new rapier.Capsule(testHalfHeight, testRadius);
    const blocker = world.intersectionWithShape(
      testCenter,
      IDENTITY_QUAT,
      shape,
      rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      CollisionGroups.player,
      this.collider,
    );
    return blocker === null;
  }

  setStance(stance: Stance): boolean {
    this.assertAlive();
    if (stance === this.stance) return true;
    if (stance === 'standing' && !this.canStand()) return false;
    const feet = this.getFeetPosition();
    this.stance = stance;
    this.collider.setHalfHeight(this.halfHeight(stance));
    this.center = this.centerFromFeet(feet, stance);
    this.syncBody();
    return true;
  }

  teleport(feet: Vec3): void {
    this.assertAlive();
    this.center = this.centerFromFeet(feet, this.stance);
    this.syncBody();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.physics.isDisposed) return; // world.free() already released everything
    this.physics.world.removeCharacterController(this.controller);
    this.physics.world.removeRigidBody(this.body);
  }

  private height(stance: Stance): number {
    return stance === 'standing' ? this.config.standingHeight : this.config.crouchingHeight;
  }

  /** Rapier capsule half height = half of the cylindrical part. */
  private halfHeight(stance: Stance): number {
    return this.height(stance) / 2 - this.config.radius;
  }

  /**
   * Capsule centre for a feet position. The capsule starts `skinWidth` above the feet: spawning it exactly
   * touching the ground counts as penetration for the KCC, which then blocks horizontal movement.
   */
  private centerFromFeet(feet: Vec3, stance: Stance): Vec3 {
    return { x: feet.x, y: feet.y + this.config.skinWidth + this.height(stance) / 2, z: feet.z };
  }

  /** Places body and collider at `center` immediately (used for teleport and stance changes). */
  private syncBody(): void {
    this.body.setTranslation(this.center, true);
    this.body.setNextKinematicTranslation(this.center);
    this.physics.world.propagateModifiedBodyPositionsToColliders();
  }

  /**
   * If `move` is called several times without a world step (e.g. input replay during reconciliation),
   * the collider would still be at the old position; re-sync it first.
   */
  private syncIfStale(): void {
    const t = this.collider.translation();
    if (
      Math.abs(t.x - this.center.x) > SYNC_EPSILON ||
      Math.abs(t.y - this.center.y) > SYNC_EPSILON ||
      Math.abs(t.z - this.center.z) > SYNC_EPSILON
    ) {
      this.syncBody();
    }
  }

  private probeSurface(feet: Vec3): SurfaceMaterial | null {
    const hit = this.physics.raycast(
      { x: feet.x, y: feet.y + PROBE_START_OFFSET, z: feet.z },
      { x: 0, y: -1, z: 0 },
      this.config.groundProbeDistance + PROBE_START_OFFSET,
      { groups: CollisionGroups.worldQuery, excludeColliderHandle: this.collider.handle },
    );
    return hit?.surface ?? null;
  }

  private assertAlive(): void {
    if (this.disposed || this.physics.isDisposed) throw new Error('CharacterBody has been disposed');
  }
}
