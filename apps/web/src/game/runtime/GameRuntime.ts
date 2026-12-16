import {
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_MOUSE_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  DEFAULT_RENDER_CONFIG,
  DEFAULT_TARGET_CONFIG,
  TRAINING_LOADOUT,
  WEAPONS,
  cloneVec3,
  horizontalLength,
  lerp,
  parseUserSettings,
  quatFromEulerXYZ,
  rotateVec3ByQuat,
  type CombatConfig,
  type HitZone,
  type MapDefinition,
  type MouseConfig,
  type MovementConfig,
  type PhysicsConfig,
  type PlayerMovementState,
  type SpawnPoint,
  type TargetConfig,
  type TargetSpawn,
  type UserSettings,
  type Vec3,
  type WeaponDefinition,
  type WeaponId,
} from '@tactical/shared';
import {
  activeWeaponId,
  applyDamage,
  applyLookDelta,
  createHealthState,
  createMovementState,
  createWeaponsState,
  eyeHeightFor,
  getMapDefinition,
  isAlive,
  resolveShot,
  stepMovement,
  stepWeapons,
  weaponSpeedScale,
  type HealthState,
  type LookAngles,
  type MapId,
  type MovementContext,
  type ShotResult,
  type WeaponContext,
  type WeaponsState,
} from '@tactical/game-logic';
import { FixedTimestep, PhysicsWorld, type CharacterBody, type HitboxHandle } from '@tactical/game-physics';
import {
  LOCAL_PLAYER_ID,
  type CameraPose,
  type DebugConfig,
  type DebugSnapshot,
  type HudSnapshot,
  type ImpactMark,
  type InputSource,
  type KillEvent,
  type TargetHitEvent,
} from './types';

export interface GameRuntimeOptions {
  readonly mapId: MapId;
  readonly input: InputSource;
  readonly settings: UserSettings;
  readonly movement?: MovementConfig;
  readonly physics?: PhysicsConfig;
  readonly mouse?: MouseConfig;
  readonly spawnIndex?: number;
  /** Called about every `hudIntervalSeconds` with HUD values (keeps React renders at ~10 Hz, D-012). */
  readonly onHudUpdate?: (snapshot: HudSnapshot) => void;
  readonly hudIntervalSeconds?: number;
  /** Weapons at spawn (default: the training loadout). */
  readonly loadout?: readonly WeaponId[];
  readonly weapons?: Readonly<Record<WeaponId, WeaponDefinition>>;
  /** Spread seed (the server provides it in multiplayer). */
  readonly seed?: number;
  /** Called synchronously when a bullet hits a target. */
  readonly onTargetHit?: (event: TargetHitEvent) => void;
  /** Called synchronously when a target is killed (kill feed). */
  readonly onKill?: (event: KillEvent) => void;
  readonly combat?: CombatConfig;
  readonly targetConfig?: TargetConfig;
}

const DEFAULT_SPREAD_SEED = 1;

/** A training target: zone hitboxes, health/armor and its death/respawn ticks (D-029). */
interface TargetRuntime {
  readonly spawn: TargetSpawn;
  readonly hitboxes: readonly HitboxHandle[];
  health: HealthState;
  hits: number;
  lastHitTick: number | null;
  diedTick: number | null;
}

interface LastHit {
  readonly targetId: string;
  readonly damage: number;
  readonly distance: number;
  readonly zone: HitZone;
}

const DEFAULT_HUD_INTERVAL = 0.1;
const FPS_WINDOW_SECONDS = 0.5;

/**
 * Local single-player game loop: input → fixed-tick movement (game-logic) → physics (game-physics).
 * Independent of React and three.js (enforced by scripts/check-boundaries.mjs); the R3F layer only calls
 * `update()` once per rendered frame and reads `getCameraPose()`.
 */
export class GameRuntime {
  readonly map: MapDefinition;
  private readonly character: CharacterBody;
  private readonly stepper: FixedTimestep;
  private readonly ctx: MovementContext;
  private readonly mouse: MouseConfig;
  private readonly spawn: SpawnPoint;
  private settings: UserSettings;
  private state: PlayerMovementState;
  private previousPosition: Vec3;
  private previousCrouch = 0;
  private look: LookAngles;
  private readonly weaponCtx: WeaponContext;
  private readonly loadout: readonly WeaponId[];
  private weapons: WeaponsState;
  private readonly combat: CombatConfig;
  private readonly targetConfig: TargetConfig;
  private readonly targets = new Map<string, TargetRuntime>();
  private readonly impactMarks: ImpactMark[] = [];
  private impactCount = 0;
  private shotsFired = 0;
  private kills = 0;
  private lastHit: LastHit | null = null;
  private alpha = 0;
  private tickCount = 0;
  private respawnCount = 0;
  private hudTimer = 0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private fps = 0;
  private disposed = false;

  /** Initialises Rapier, loads the map and spawns the player. */
  static async create(options: GameRuntimeOptions): Promise<GameRuntime> {
    const physics = await PhysicsWorld.create(options.physics ?? DEFAULT_PHYSICS_CONFIG);
    try {
      return new GameRuntime(physics, options);
    } catch (error) {
      physics.dispose();
      throw error;
    }
  }

  private constructor(
    private readonly physics: PhysicsWorld,
    private readonly options: GameRuntimeOptions,
  ) {
    this.map = getMapDefinition(options.mapId);
    const spawn = this.map.spawns[(options.spawnIndex ?? 0) % Math.max(1, this.map.spawns.length)];
    if (!spawn) throw new Error(`Map "${this.map.id}" has no spawn points`);
    this.spawn = spawn;
    this.ctx = { movement: options.movement ?? DEFAULT_MOVEMENT_CONFIG, physics: physics.config };
    this.mouse = options.mouse ?? DEFAULT_MOUSE_CONFIG;
    this.settings = parseUserSettings(options.settings);
    this.combat = options.combat ?? DEFAULT_COMBAT_CONFIG;
    this.targetConfig = options.targetConfig ?? DEFAULT_TARGET_CONFIG;
    physics.loadMap(this.map);
    this.createTargets();
    this.character = physics.createCharacter(spawn.position);
    this.state = createMovementState(spawn.position);
    this.previousPosition = cloneVec3(spawn.position);
    this.look = { yaw: spawn.yaw, pitch: 0 };
    this.stepper = new FixedTimestep(physics.fixedDelta, physics.config.maxSubSteps, physics.config.maxFrameTime);
    this.loadout = options.loadout ?? TRAINING_LOADOUT;
    this.weaponCtx = {
      weapons: options.weapons ?? WEAPONS,
      movement: this.ctx.movement,
      seed: options.seed ?? DEFAULT_SPREAD_SEED,
    };
    this.weapons = createWeaponsState(this.loadout, this.weaponCtx.weapons);
  }

  /** Call once per rendered frame with the frame time in seconds. */
  update(frameSeconds: number): void {
    if (this.disposed) return;
    // Mouse look is applied every frame (not per tick) for responsiveness (D-006).
    const { dx, dy } = this.options.input.consumeLookDelta();
    if (dx !== 0 || dy !== 0) {
      this.look = applyLookDelta(this.look, dx, dy, {
        sensitivity: this.settings.mouseSensitivity,
        invertY: this.settings.invertY,
        mouse: this.mouse,
      });
    }
    this.alpha = this.stepper.advance(frameSeconds, (dt) => this.tick(dt)).alpha;
    this.updateStats(frameSeconds);
  }

  /** Advances exactly one fixed simulation tick. Public for deterministic tests. */
  tick(dt: number = this.physics.fixedDelta): void {
    if (this.disposed) return;
    const input = this.options.input.sampleMovement(this.look.yaw);
    const weaponInput = this.options.input.sampleWeapon();
    this.previousPosition = this.state.position;
    this.previousCrouch = this.state.crouchAmount;
    const speedScale = weaponSpeedScale(this.weapons, this.weaponCtx.weapons);
    this.state = stepMovement(this.state, input, this.character, this.ctx, dt, speedScale);
    this.respawnTargets(); // before the step, so re-enabled hitboxes are in this tick's queries
    this.physics.step();

    // Weapons after movement: shots start at this tick's eye position.
    const feet = this.state.position;
    const result = stepWeapons(
      this.weapons,
      weaponInput,
      {
        eye: { x: feet.x, y: feet.y + eyeHeightFor(this.state.crouchAmount, this.physics.config), z: feet.z },
        yaw: this.look.yaw,
        pitch: this.look.pitch,
        horizontalSpeed: horizontalLength(this.state.velocity),
        grounded: this.state.grounded,
        crouched: this.state.stance === 'crouching',
      },
      this.weaponCtx,
      dt,
    );
    this.weapons = result.state;
    for (const shot of result.shots) {
      this.recordShot(resolveShot(shot, this.physics, { combat: this.combat, ignoreTargetId: LOCAL_PLAYER_ID }));
    }

    this.tickCount++;
    if (this.state.position.y < this.map.killY) this.respawn();
  }

  /** Puts the player back on the spawn point (also the safety net below `killY`). */
  respawn(): void {
    if (this.disposed) return;
    this.character.teleport(this.spawn.position);
    this.character.setStance('standing');
    this.state = createMovementState(this.spawn.position);
    this.previousPosition = cloneVec3(this.spawn.position);
    this.previousCrouch = 0;
    this.look = { yaw: this.spawn.yaw, pitch: 0 };
    this.weapons = createWeaponsState(this.loadout, this.weaponCtx.weapons);
    this.stepper.reset();
    this.respawnCount++;
  }

  /**
   * Moves the player instantly (keeps stance and velocity reset). Local/single-player only: in multiplayer
   * the server owns positions and this is never exposed to clients.
   */
  teleport(feet: Vec3): void {
    if (this.disposed) return;
    this.character.teleport(feet);
    this.state = { ...createMovementState(feet), stance: this.state.stance, crouchAmount: this.state.crouchAmount };
    this.previousPosition = cloneVec3(feet);
  }

  /** Writes the interpolated camera pose into `out` (no allocation per frame). */
  getCameraPose(out: CameraPose): CameraPose {
    const a = this.alpha;
    const prev = this.previousPosition;
    const cur = this.state.position;
    const eye = lerp(
      eyeHeightFor(this.previousCrouch, this.physics.config),
      eyeHeightFor(this.state.crouchAmount, this.physics.config),
      a,
    );
    out.x = lerp(prev.x, cur.x, a);
    out.y = lerp(prev.y, cur.y, a) + eye;
    out.z = lerp(prev.z, cur.z, a);
    // The view follows the recoil, so the crosshair shows where the next bullet goes.
    out.yaw = this.look.yaw + this.weapons.recoil.yaw;
    out.pitch = this.look.pitch + this.weapons.recoil.pitch;
    return out;
  }

  /** Recent bullet impacts (ring buffer) and a counter that changes whenever one is added. */
  getImpacts(): { readonly version: number; readonly marks: readonly ImpactMark[] } {
    return { version: this.impactCount, marks: this.impactMarks };
  }

  /** Seconds since `targetId` was last hit (Infinity if never). */
  targetHitAge(targetId: string): number {
    const tick = this.targets.get(targetId)?.lastHitTick ?? null;
    return tick === null ? Number.POSITIVE_INFINITY : (this.tickCount - tick) * this.physics.fixedDelta;
  }

  /** Seconds since `targetId` was killed (interpolated for smooth animation), or null while it is alive. */
  targetDeathAge(targetId: string): number | null {
    const tick = this.targets.get(targetId)?.diedTick ?? null;
    return tick === null ? null : this.ageSince(tick);
  }

  /**
   * Seconds until a killed `targetId` stands up again with its hitboxes back (interpolated), or null while it
   * is alive. The renderer plays the stand-up animation before this reaches 0, so the body is upright exactly
   * when it can be hit again.
   */
  targetRespawnIn(targetId: string): number | null {
    const tick = this.targets.get(targetId)?.diedTick ?? null;
    if (tick === null) return null;
    return Math.max(0, tick + this.targetRespawnTicks - this.tickCount - this.alpha) * this.physics.fixedDelta;
  }

  getHudSnapshot(): HudSnapshot {
    return {
      speed: Math.round(horizontalLength(this.state.velocity) * 10) / 10,
      stance: this.state.stance,
      grounded: this.state.grounded,
      surface: this.state.surface,
      fps: this.fps,
      ...this.weaponHud(),
      ...this.lastHitHud(),
    };
  }

  /** The configuration this runtime runs with (debug hook / e2e: tests read it instead of copying it). */
  getDebugConfig(): DebugConfig {
    const { movement } = this.ctx;
    const physics = this.physics.config.character;
    return {
      loadout: this.loadout.map((id) => {
        const w = this.weaponCtx.weapons[id];
        return { id: w.id, name: w.name, magazineSize: w.magazineSize, reserveAmmo: w.reserveAmmo, reloadSeconds: w.reloadSeconds };
      }),
      walkSpeed: movement.walkSpeed,
      runSpeed: movement.runSpeed,
      capsuleRadius: physics.radius,
      standingEyeHeight: physics.standingEyeHeight,
      crouchingEyeHeight: physics.crouchingEyeHeight,
      pitchLimitDeg: this.mouse.pitchLimitDeg,
      targetRespawnSeconds: this.targetConfig.respawnSeconds,
    };
  }

  getDebugSnapshot(): DebugSnapshot {
    return {
      position: cloneVec3(this.state.position),
      velocity: cloneVec3(this.state.velocity),
      grounded: this.state.grounded,
      stance: this.state.stance,
      crouchAmount: this.state.crouchAmount,
      eyeHeight: eyeHeightFor(this.state.crouchAmount, this.physics.config),
      surface: this.state.surface,
      yaw: this.look.yaw,
      pitch: this.look.pitch,
      tick: this.tickCount,
      respawns: this.respawnCount,
      speedScale: weaponSpeedScale(this.weapons, this.weaponCtx.weapons),
      weapon: this.weaponDebug(),
      recoilPitch: this.weapons.recoil.pitch,
      shotsFired: this.shotsFired,
      targetHits: Object.fromEntries(
        [...this.targets].filter(([, t]) => t.hits > 0).map(([id, t]) => [id, t.hits]),
      ),
      targets: Object.fromEntries(
        [...this.targets].map(([id, t]) => [id, { health: t.health.health, armor: t.health.armor, alive: isAlive(t.health) }]),
      ),
      lastHitZone: this.lastHit?.zone ?? null,
      kills: this.kills,
      impacts: this.impactCount,
    };
  }

  setSettings(settings: UserSettings): void {
    this.settings = parseUserSettings(settings);
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  /** Releases physics memory. Safe to call more than once. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.character.dispose();
    this.physics.dispose();
  }

  /** Zone hitboxes + one player clip for every training target of the map. */
  private createTargets(): void {
    const { width, height, depth } = this.targetConfig;
    for (const spawn of this.map.targets ?? []) {
      const rotation = quatFromEulerXYZ(0, spawn.yaw, 0);
      const toWorld = (local: Vec3): Vec3 => {
        const r = rotateVec3ByQuat(local, rotation);
        return { x: spawn.position.x + r.x, y: spawn.position.y + r.y, z: spawn.position.z + r.z };
      };
      const hitboxes = this.targetConfig.hitboxes.map((zoneBox) =>
        this.physics.createHitbox({
          targetId: spawn.id,
          zone: zoneBox.zone,
          center: toWorld(zoneBox.center),
          halfExtents: zoneBox.halfExtents,
          rotation,
        }),
      );
      this.physics.createPlayerClip({
        center: toWorld({ x: 0, y: height / 2, z: 0 }),
        halfExtents: { x: width / 2, y: height / 2, z: depth / 2 },
        rotation,
      });
      this.targets.set(spawn.id, {
        spawn,
        hitboxes,
        health: createHealthState(this.combat, spawn.armor ?? 0, spawn.helmet ?? false),
        hits: 0,
        lastHitTick: null,
        diedTick: null,
      });
    }
    this.physics.refreshQueries();
  }

  /** Ticks a killed target stays down (`respawnSeconds`). */
  private get targetRespawnTicks(): number {
    return Math.round(this.targetConfig.respawnSeconds / this.physics.fixedDelta);
  }

  /** Stands killed targets up again after `respawnSeconds` with full health and their armor. */
  private respawnTargets(): void {
    const delayTicks = this.targetRespawnTicks;
    for (const target of this.targets.values()) {
      if (target.diedTick === null || this.tickCount - target.diedTick < delayTicks) continue;
      target.health = createHealthState(this.combat, target.spawn.armor ?? 0, target.spawn.helmet ?? false);
      target.diedTick = null;
      for (const hitbox of target.hitboxes) hitbox.setEnabled(true);
    }
  }

  private recordShot(result: ShotResult): void {
    this.shotsFired++;
    const { hit, shot } = result;
    if (!hit) return;
    const mark: ImpactMark = { point: hit.point, normal: hit.normal, onTarget: hit.targetId !== null };
    const capacity = DEFAULT_RENDER_CONFIG.maxImpactMarks;
    if (this.impactMarks.length < capacity) this.impactMarks.push(mark);
    else this.impactMarks[this.impactCount % capacity] = mark;
    this.impactCount++;
    const target = hit.targetId === null ? undefined : this.targets.get(hit.targetId);
    if (!target || !hit.zone) return;
    const outcome = applyDamage(
      target.health,
      { damage: result.damage, zone: hit.zone, armorPenetration: shot.armorPenetration },
      this.combat,
    );
    target.health = outcome.state;
    target.hits++;
    target.lastHitTick = this.tickCount;
    this.lastHit = { targetId: target.spawn.id, damage: outcome.healthDamage, distance: hit.distance, zone: hit.zone };
    if (outcome.killed) {
      target.diedTick = this.tickCount;
      for (const hitbox of target.hitboxes) hitbox.setEnabled(false); // later bullets pass through the body
      this.kills++;
    }
    this.options.onTargetHit?.({
      targetId: target.spawn.id,
      zone: hit.zone,
      damage: outcome.healthDamage,
      armorDamage: outcome.armorDamage,
      distance: hit.distance,
      killed: outcome.killed,
      health: outcome.state.health,
      armor: outcome.state.armor,
    });
    if (outcome.killed) {
      this.options.onKill?.({
        seq: this.kills,
        killerId: LOCAL_PLAYER_ID,
        victimId: target.spawn.id,
        weaponId: shot.weaponId,
        weaponName: this.weaponCtx.weapons[shot.weaponId].name,
        headshot: hit.zone === 'head',
        tick: this.tickCount,
      });
    }
  }

  private ageSince(tick: number): number {
    return Math.max(0, this.tickCount - tick + this.alpha) * this.physics.fixedDelta;
  }

  private lastHitHud(): Pick<
    HudSnapshot,
    'lastHitDamage' | 'lastHitDistance' | 'lastHitZone' | 'lastTargetId' | 'lastTargetHealth' | 'lastTargetArmor'
  > {
    const last = this.lastHit;
    const target = last ? this.targets.get(last.targetId) : undefined;
    return {
      lastHitDamage: last?.damage ?? null,
      lastHitDistance: last ? Math.round(last.distance * 10) / 10 : null,
      lastHitZone: last?.zone ?? null,
      lastTargetId: last?.targetId ?? null,
      lastTargetHealth: target?.health.health ?? null,
      lastTargetArmor: target?.health.armor ?? null,
    };
  }

  private weaponHud(): Pick<HudSnapshot, 'weaponName' | 'weaponSlot' | 'magazine' | 'reserve' | 'reloading'> {
    const id = activeWeaponId(this.weapons);
    const ammo = id ? this.weapons.ammo[id] : undefined;
    return {
      weaponName: id ? this.weaponCtx.weapons[id].name : null,
      weaponSlot: this.weapons.active,
      magazine: ammo?.magazine ?? 0,
      reserve: ammo?.reserve ?? 0,
      reloading: this.weapons.reloadRemaining > 0,
    };
  }

  private weaponDebug(): DebugSnapshot['weapon'] {
    const id = activeWeaponId(this.weapons);
    const slot = this.weapons.active;
    if (!id || slot === null) return null;
    const ammo = this.weapons.ammo[id] ?? { magazine: 0, reserve: 0 };
    return {
      slot,
      id,
      magazine: ammo.magazine,
      reserve: ammo.reserve,
      reloading: this.weapons.reloadRemaining > 0,
      deploying: this.weapons.deployRemaining > 0,
    };
  }

  private updateStats(frameSeconds: number): void {
    if (!(frameSeconds > 0)) return;
    this.fpsFrames++;
    this.fpsTime += frameSeconds;
    if (this.fpsTime >= FPS_WINDOW_SECONDS) {
      this.fps = Math.round(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
    const onHud = this.options.onHudUpdate;
    if (!onHud) return;
    const interval = this.options.hudIntervalSeconds ?? DEFAULT_HUD_INTERVAL;
    this.hudTimer += frameSeconds;
    // Epsilon: 6 frames of 1/60 s sum to 0.0999… and would otherwise need a 7th frame (8.6 Hz instead of 10).
    if (this.hudTimer + 1e-9 >= interval) {
      this.hudTimer = Math.min(this.hudTimer - interval, interval);
      onHud(this.getHudSnapshot());
    }
  }
}
