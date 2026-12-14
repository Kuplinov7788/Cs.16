import {
  DEFAULT_MOUSE_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  cloneVec3,
  horizontalLength,
  lerp,
  parseUserSettings,
  type MapDefinition,
  type MouseConfig,
  type MovementConfig,
  type PhysicsConfig,
  type PlayerMovementState,
  type SpawnPoint,
  type UserSettings,
  type Vec3,
} from '@tactical/shared';
import {
  applyLookDelta,
  createMovementState,
  eyeHeightFor,
  getMapDefinition,
  stepMovement,
  type LookAngles,
  type MapId,
  type MovementContext,
} from '@tactical/game-logic';
import { FixedTimestep, PhysicsWorld, type CharacterBody } from '@tactical/game-physics';
import type { CameraPose, DebugSnapshot, HudSnapshot, InputSource } from './types';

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
    physics.loadMap(this.map);
    this.character = physics.createCharacter(spawn.position);
    this.state = createMovementState(spawn.position);
    this.previousPosition = cloneVec3(spawn.position);
    this.look = { yaw: spawn.yaw, pitch: 0 };
    this.stepper = new FixedTimestep(physics.fixedDelta, physics.config.maxSubSteps, physics.config.maxFrameTime);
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
    this.previousPosition = this.state.position;
    this.previousCrouch = this.state.crouchAmount;
    this.state = stepMovement(this.state, input, this.character, this.ctx, dt);
    this.physics.step();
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
    out.yaw = this.look.yaw;
    out.pitch = this.look.pitch;
    return out;
  }

  getHudSnapshot(): HudSnapshot {
    return {
      speed: Math.round(horizontalLength(this.state.velocity) * 10) / 10,
      stance: this.state.stance,
      grounded: this.state.grounded,
      surface: this.state.surface,
      fps: this.fps,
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
