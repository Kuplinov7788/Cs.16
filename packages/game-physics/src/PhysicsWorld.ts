import type { Collider, RigidBody, World } from '@dimforge/rapier3d-compat';
import {
  DEFAULT_PHYSICS_CONFIG,
  IDENTITY_QUAT,
  quatFromEulerXYZ,
  type BulletHit,
  type CharacterPhysicsConfig,
  type HitZone,
  type HitscanWorld,
  type MapDefinition,
  type PhysicsConfig,
  type SurfaceMaterial,
  type Vec3,
} from '@tactical/shared';
import { CharacterBody } from './CharacterBody.ts';
import { CollisionGroups } from './collisionGroups.ts';
import type {
  BoxColliderOptions,
  HitboxHandle,
  HitboxOptions,
  PlayerClipHandle,
  ProjectileHandle,
  ProjectileOptions,
  RaycastHit,
  RaycastOptions,
  SensorBoxOptions,
  SensorZone,
} from './queries.ts';
import { initPhysics, type RapierModule } from './rapier.ts';

const DEFAULT_PROJECTILE_DENSITY = 800; // kg/m³ — a 5 cm grenade weighs ≈ 0.4 kg
const DEFAULT_PROJECTILE_LINEAR_DAMPING = 0.05;
const DEFAULT_PROJECTILE_ANGULAR_DAMPING = 0.5;

const copyVec = (v: { x: number; y: number; z: number }): Vec3 => ({ x: v.x, y: v.y, z: v.z });

interface HitboxEntry {
  readonly targetId: string;
  readonly zone: HitZone;
  enabled: boolean;
}

/**
 * Physics world for one match or one local session. React/three independent; runs in the browser
 * and in Node.js (server-authoritative simulation, D-004).
 *
 * Tick contract: move characters (CharacterBody.move), then call `step()` once per fixed tick.
 */
export class PhysicsWorld implements HitscanWorld {
  readonly rapier: RapierModule;
  readonly config: PhysicsConfig;
  readonly world: World;
  private readonly surfaceByCollider = new Map<number, SurfaceMaterial>();
  private readonly hitboxByCollider = new Map<number, HitboxEntry>();
  private staticBody: RigidBody | null = null;
  private staticColliderHandles: number[] = [];
  private disposed = false;

  private constructor(rapier: RapierModule, config: PhysicsConfig) {
    this.rapier = rapier;
    this.config = config;
    this.world = new rapier.World({ x: 0, y: -config.gravity, z: 0 });
    this.world.timestep = 1 / config.tickRate;
  }

  /** Initialises Rapier (once) and creates an empty world. */
  static async create(config: PhysicsConfig = DEFAULT_PHYSICS_CONFIG): Promise<PhysicsWorld> {
    const rapier = await initPhysics();
    return new PhysicsWorld(rapier, config);
  }

  /** Fixed simulation step, s. */
  get fixedDelta(): number {
    return 1 / this.config.tickRate;
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  /** Builds static colliders for every solid of the map (replaces a previously loaded map). */
  loadMap(map: MapDefinition): void {
    this.assertAlive();
    this.clearMap();
    const body = this.world.createRigidBody(this.rapier.RigidBodyDesc.fixed());
    for (const solid of map.solids) {
      if (solid.collision === false) continue; // visual-only solid
      const props = this.config.surfaces[solid.surface];
      const rotation = solid.rotation
        ? quatFromEulerXYZ(solid.rotation.x, solid.rotation.y, solid.rotation.z)
        : IDENTITY_QUAT;
      const desc = this.rapier.ColliderDesc.cuboid(solid.size.x / 2, solid.size.y / 2, solid.size.z / 2)
        .setTranslation(solid.center.x, solid.center.y, solid.center.z)
        .setRotation(rotation)
        .setFriction(props.friction)
        .setRestitution(props.restitution)
        .setCollisionGroups(CollisionGroups.world);
      const collider = this.world.createCollider(desc, body);
      this.surfaceByCollider.set(collider.handle, solid.surface);
      this.staticColliderHandles.push(collider.handle);
    }
    this.staticBody = body;
    this.refreshQueries();
  }

  /**
   * Makes added, removed or teleported colliders visible to scene queries (raycasts, KCC) without
   * advancing the simulation. Rapier 0.21 updates its query BVH only inside `step()`, so this runs a
   * zero-length step. Called automatically by `loadMap`; call it after creating sensors/projectiles if a
   * query must see them before the next regular step.
   */
  refreshQueries(): void {
    this.assertAlive();
    const timestep = this.world.timestep;
    this.world.timestep = 0;
    this.world.step();
    this.world.timestep = timestep;
  }

  /** Removes the static map geometry. */
  clearMap(): void {
    this.assertAlive();
    if (this.staticBody) {
      this.world.removeRigidBody(this.staticBody); // also removes its colliders
      this.staticBody = null;
    }
    for (const handle of this.staticColliderHandles) this.surfaceByCollider.delete(handle);
    this.staticColliderHandles = [];
  }

  /** Advances the simulation by one fixed step (`1 / tickRate`). */
  step(): void {
    this.assertAlive();
    this.world.step();
  }

  /** Creates a player capsule driven by Rapier's kinematic character controller. */
  createCharacter(feet: Vec3, config: CharacterPhysicsConfig = this.config.character): CharacterBody {
    this.assertAlive();
    return new CharacterBody(this, feet, config);
  }

  /** Surface material of a static collider, or null if unknown. */
  surfaceOf(colliderHandle: number): SurfaceMaterial | null {
    return this.surfaceByCollider.get(colliderHandle) ?? null;
  }

  /**
   * Closest ray hit. Reusable for bullets (default groups), line-of-sight and ground probes.
   * `direction` does not need to be normalised.
   */
  raycast(origin: Vec3, direction: Vec3, maxDistance: number, options: RaycastOptions = {}): RaycastHit | null {
    this.assertAlive();
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (!(length > 0) || !(maxDistance > 0) || !Number.isFinite(length)) return null;
    const dir = { x: direction.x / length, y: direction.y / length, z: direction.z / length };
    const ray = new this.rapier.Ray(origin, dir);
    const exclude =
      options.excludeColliderHandle === undefined ? undefined : this.world.getCollider(options.excludeColliderHandle);
    const flags = options.includeSensors ? undefined : this.rapier.QueryFilterFlags.EXCLUDE_SENSORS;
    // Disabled hitboxes stay in the query BVH until the next step, so they are filtered here (immediately).
    const ignore = options.ignoreTargetId;
    const predicate =
      this.hitboxByCollider.size === 0
        ? undefined
        : (collider: Collider): boolean => {
            const box = this.hitboxByCollider.get(collider.handle);
            return !box || (box.enabled && box.targetId !== ignore);
          };
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxDistance,
      true,
      flags,
      options.groups ?? CollisionGroups.bulletQuery,
      exclude ?? undefined,
      undefined,
      predicate,
    );
    if (!hit) return null;
    const t = hit.timeOfImpact;
    const box = this.hitboxByCollider.get(hit.collider.handle);
    return {
      point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t },
      normal: copyVec(hit.normal),
      distance: t,
      colliderHandle: hit.collider.handle,
      surface: this.surfaceOf(hit.collider.handle),
      targetId: box?.targetId ?? null,
      zone: box?.zone ?? null,
    };
  }

  /**
   * True if no static world geometry lies between `from` and `to` (explosion and flash occlusion, later bot vision).
   * Hitboxes, players, triggers and player clips do not block it.
   */
  lineOfSight(from: Vec3, to: Vec3): boolean {
    const direction = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    const distance = Math.hypot(direction.x, direction.y, direction.z);
    if (!(distance > 1e-6)) return true;
    return this.raycast(from, direction, distance, { groups: CollisionGroups.worldQuery }) === null;
  }

  /**
   * Bullet ray against world geometry and enabled hitboxes (implements `HitscanWorld` for game-logic).
   * Hitboxes of `ignoreTargetId` (the shooter) are passed through.
   */
  castBullet(origin: Vec3, direction: Vec3, maxDistance: number, ignoreTargetId?: string): BulletHit | null {
    const hit = this.raycast(origin, direction, maxDistance, {
      groups: CollisionGroups.bulletQuery,
      ...(ignoreTargetId === undefined ? {} : { ignoreTargetId }),
    });
    if (!hit) return null;
    return {
      point: hit.point,
      normal: hit.normal,
      distance: hit.distance,
      surface: hit.surface,
      targetId: hit.targetId,
      zone: hit.zone,
    };
  }

  /**
   * Static damage hitbox of one body zone, reported as `targetId` + `zone` by bullet rays. Call
   * `refreshQueries()` (or step) before raycasting against a newly created hitbox.
   */
  createHitbox(options: HitboxOptions): HitboxHandle {
    this.assertAlive();
    const collider = this.createBox(options, CollisionGroups.hitbox);
    const entry: HitboxEntry = { targetId: options.targetId, zone: options.zone, enabled: true };
    this.hitboxByCollider.set(collider.handle, entry);
    let removed = false;
    return {
      colliderHandle: collider.handle,
      targetId: options.targetId,
      zone: options.zone,
      get enabled() {
        return entry.enabled;
      },
      setEnabled: (enabled: boolean) => {
        if (removed || this.disposed || entry.enabled === enabled) return;
        entry.enabled = enabled;
        collider.setEnabled(enabled);
      },
      dispose: () => {
        if (removed || this.disposed) return;
        removed = true;
        this.hitboxByCollider.delete(collider.handle);
        this.world.removeCollider(collider, false);
      },
    };
  }

  /** Static box that blocks players but not bullets, grenades or world queries. */
  createPlayerClip(options: BoxColliderOptions): PlayerClipHandle {
    this.assertAlive();
    const collider = this.createBox(options, CollisionGroups.playerClip);
    let removed = false;
    return {
      colliderHandle: collider.handle,
      dispose: () => {
        if (removed || this.disposed) return;
        removed = true;
        this.world.removeCollider(collider, false);
      },
    };
  }

  /** Dynamic sphere with continuous collision detection (grenades, dropped bomb). */
  createProjectile(options: ProjectileOptions): ProjectileHandle {
    this.assertAlive();
    const { rapier, world } = this;
    const body = world.createRigidBody(
      rapier.RigidBodyDesc.dynamic()
        .setTranslation(options.position.x, options.position.y, options.position.z)
        .setLinvel(options.velocity.x, options.velocity.y, options.velocity.z)
        .setLinearDamping(options.linearDamping ?? DEFAULT_PROJECTILE_LINEAR_DAMPING)
        .setAngularDamping(options.angularDamping ?? DEFAULT_PROJECTILE_ANGULAR_DAMPING)
        .setCcdEnabled(true),
    );
    let desc = rapier.ColliderDesc.ball(options.radius)
      .setDensity(options.density ?? DEFAULT_PROJECTILE_DENSITY)
      .setCollisionGroups(CollisionGroups.projectile);
    if (options.restitution !== undefined) desc = desc.setRestitution(options.restitution);
    if (options.friction !== undefined) desc = desc.setFriction(options.friction);
    const collider: Collider = world.createCollider(desc, body);
    let removed = false;
    return {
      colliderHandle: collider.handle,
      position: () => copyVec(body.translation()),
      velocity: () => copyVec(body.linvel()),
      isSleeping: () => body.isSleeping(),
      dispose: () => {
        if (removed || this.disposed) return;
        removed = true;
        world.removeRigidBody(body);
      },
    };
  }

  private createBox(options: BoxColliderOptions, groups: number): Collider {
    const desc = this.rapier.ColliderDesc.cuboid(options.halfExtents.x, options.halfExtents.y, options.halfExtents.z)
      .setTranslation(options.center.x, options.center.y, options.center.z)
      .setRotation(options.rotation ?? IDENTITY_QUAT)
      .setCollisionGroups(groups);
    return this.world.createCollider(desc);
  }

  /** Box trigger volume (bomb site, buy zone). Does not block anything. */
  createSensorBox(options: SensorBoxOptions): SensorZone {
    this.assertAlive();
    const { rapier, world } = this;
    const desc = rapier.ColliderDesc.cuboid(options.halfExtents.x, options.halfExtents.y, options.halfExtents.z)
      .setTranslation(options.center.x, options.center.y, options.center.z)
      .setRotation(options.rotation ?? IDENTITY_QUAT)
      .setSensor(true)
      .setCollisionGroups(CollisionGroups.trigger);
    const collider = world.createCollider(desc);
    let removed = false;
    return {
      colliderHandle: collider.handle,
      containsPoint: (point) => !removed && !this.disposed && collider.containsPoint(point),
      dispose: () => {
        if (removed || this.disposed) return;
        removed = true;
        world.removeCollider(collider, false);
      },
    };
  }

  /** Frees the WASM memory of the world. The instance (and its characters) must not be used afterwards. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.surfaceByCollider.clear();
    this.hitboxByCollider.clear();
    this.staticColliderHandles = [];
    this.staticBody = null;
    this.world.free();
  }

  private assertAlive(): void {
    if (this.disposed) throw new Error('PhysicsWorld has been disposed');
  }
}
