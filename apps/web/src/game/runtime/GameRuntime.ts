import {
  BUY_CATEGORIES,
  DEFAULT_AUDIO_CONFIG,
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_ECONOMY_CONFIG,
  DEFAULT_MOUSE_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  DEFAULT_RENDER_CONFIG,
  DEFAULT_TARGET_CONFIG,
  GRENADE_OCCLUSION_LIFT_METERS,
  TARGET_ROUNDS_RULES,
  GRENADE_RELEASE_AHEAD_METERS,
  ROUNDS_BOMB,
  ROUNDS_START_LOADOUT,
  WEAPONS,
  bombBeepPeriod,
  buyCategoryItems,
  cloneVec3,
  degToRad,
  horizontalLength,
  isBomb,
  isFirearm,
  isGrenade,
  lerp,
  parseUserSettings,
  distanceVec3,
  quatFromEulerXYZ,
  rotateVec3ByQuat,
  trainingLoadout,
  type AudioConfig,
  type BombDefinition,
  type Bombsite,
  type BulletHit,
  type BuyCategory,
  type BuyCategoryId,
  type BuyItemId,
  type CombatConfig,
  type EconomyConfig,
  type GrenadeDefinition,
  type GrenadeEffect,
  type GrenadeSmokeConfig,
  type HitZone,
  type MapDefinition,
  type MatchRulesConfig,
  type MouseConfig,
  type MovementConfig,
  type MovementInput,
  type PhysicsConfig,
  type PlayerMovementState,
  type SpawnPoint,
  type TargetConfig,
  type TargetSpawn,
  type Team,
  type UserSettings,
  type Vec3,
  type WeaponDefinition,
  type WeaponId,
  type WeaponInput,
} from '@tactical/shared';
import {
  NO_EQUIPMENT,
  activeWeaponId,
  addMoney,
  applyDamage,
  buy,
  buyPrice,
  buyRefusal,
  buyTicksLeft,
  buyZoneAt,
  killRewardFor,
  restockWeapons,
  roundPayout,
  bombMatchInput,
  bombsiteAt,
  canPickUpBomb,
  createBombState,
  dropBomb,
  explodeBomb,
  giveWeapon,
  moveDroppedBomb,
  pickUpBomb,
  plantTicksFor,
  removeWeapon,
  stepPlant,
  applyLookDelta,
  createHealthState,
  createMatchState,
  createMovementState,
  createWeaponsState,
  explosionDamageAt,
  eyeHeightFor,
  flashAmount,
  grenadeDetonates,
  getMapDefinition,
  isAlive,
  refillGrenade,
  resolveShot,
  resolveStrike,
  scopeFovDeg,
  smokeRadiusAt,
  spawnsFor,
  stepMatch,
  stepMovement,
  stepWeapons,
  teamOfSquad,
  viewDirection,
  weaponSpeedScale,
  type BombState,
  type Equipment,
  type HealthState,
  type LookAngles,
  type MapId,
  type MatchState,
  type MovementContext,
  type RoundResult,
  type GrenadeThrow,
  type WeaponContext,
  type WeaponsState,
} from '@tactical/game-logic';
import {
  CollisionGroups,
  FixedTimestep,
  PhysicsWorld,
  type CharacterBody,
  type HitboxHandle,
  type ProjectileHandle,
} from '@tactical/game-physics';
import {
  LOCAL_PLAYER_ID,
  type BombHud,
  type BombPose,
  type BombsiteMarker,
  type BuyMenuCategoryHud,
  type BuyMenuItemHud,
  type CameraPose,
  type DebugConfig,
  type DebugWeaponConfig,
  type DebugSnapshot,
  type DetonationEvent,
  type EconomyHud,
  type GameMode,
  type HudSnapshot,
  type ImpactMark,
  type InputSource,
  type KillEvent,
  type RoundHud,
  type ScoreboardHud,
  type SoundCue,
  type SoundEvent,
  type SoundKind,
  type TargetHitEvent,
  type UiInput,
  type ViewmodelState,
} from './types';

export interface GameRuntimeOptions {
  readonly mapId: MapId;
  readonly input: InputSource;
  readonly settings: UserSettings;
  readonly movement?: MovementConfig;
  readonly physics?: PhysicsConfig;
  readonly mouse?: MouseConfig;
  /** Which of the side's spawn points the player uses (D-038), wrapped around their count. Default 0. */
  readonly spawnIndex?: number;
  /** Called about every `hudIntervalSeconds` with HUD values (keeps React renders at ~10 Hz, D-012). */
  readonly onHudUpdate?: (snapshot: HudSnapshot) => void;
  readonly hudIntervalSeconds?: number;
  /** Weapons at spawn (default: the training loadout with `settings.trainingPrimary`, which then follows the setting). */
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
  /** A thrown grenade comes back once it has gone off (default: in free practice only). */
  readonly refillGrenades?: boolean;
  /** Free practice (default) or rounds against the targets (D-034). */
  readonly mode?: GameMode;
  /** Rounds mode: match rules (default `TARGET_ROUNDS_RULES`). */
  readonly rules?: MatchRulesConfig;
  /** Rounds mode: money rules and the buy menu by category (D-037, D-042). */
  readonly economy?: EconomyConfig;
  readonly buyCategories?: readonly BuyCategory[];
  /** Footsteps, bounces and bomb beeps (TASK 016). */
  readonly audio?: AudioConfig;
}

/** The player is squad 0 of the match; in single player the targets are squad 1. */
const PLAYER_SQUAD = 0;
const ENEMY_SQUAD = 1;

/** Freeze time: the player can look around, turn and crouch, but not walk, jump or attack. */
const holdStill = (input: MovementInput): MovementInput => ({ ...input, forward: 0, right: 0, jump: false, jumpPressed: false });
const holdFire = (input: WeaponInput): WeaponInput => ({
  ...input,
  attack: false,
  attackPressed: false,
  attack2: false,
  attack2Pressed: false,
});

const DEFAULT_SPREAD_SEED = 1;

/** A training target: zone hitboxes, health/armor and its death/respawn ticks (D-029). */
interface TargetRuntime {
  readonly spawn: TargetSpawn;
  readonly hitboxes: readonly HitboxHandle[];
  /** World centre of the chest hitbox: where explosions aim (D-033). */
  readonly chest: Vec3;
  /** World centre of the head hitbox (debug hook: e2e aims at it). */
  readonly head: Vec3;
  health: HealthState;
  hits: number;
  lastHitTick: number | null;
  diedTick: number | null;
  /** Times killed this match (scoreboard). */
  deaths: number;
}

/**
 * What one bullet, pellet, strike or blast did to a target, reported to the player once (D-042: the pellets of a shell
 * together, by `mergeHitReports`).
 */
interface TargetHitReport {
  readonly target: TargetRuntime;
  readonly weaponId: WeaponId;
  /** The zone of the hit that killed, otherwise of the strongest one. */
  readonly zone: HitZone;
  /** The largest health damage of a single hit (picks the zone). */
  readonly strongest: number;
  readonly damage: number;
  readonly armorDamage: number;
  /** The nearest hit, m. */
  readonly distance: number;
  /** Kill feed number of the kill, null while the target is still up. */
  readonly killSeq: number | null;
}

const mergeHitReports = (a: TargetHitReport, b: TargetHitReport): TargetHitReport => ({
  target: a.target,
  weaponId: a.weaponId,
  zone: a.killSeq === null && (b.killSeq !== null || b.strongest > a.strongest) ? b.zone : a.zone,
  strongest: Math.max(a.strongest, b.strongest),
  damage: a.damage + b.damage,
  armorDamage: a.armorDamage + b.armorDamage,
  distance: Math.min(a.distance, b.distance),
  killSeq: a.killSeq ?? b.killSeq,
});

/** A grenade in the air or rolling: physics projectile plus the last two tick positions (interpolation). */
interface ThrownGrenade {
  readonly seq: number;
  readonly weaponId: WeaponId;
  readonly def: GrenadeDefinition;
  readonly handle: ProjectileHandle;
  readonly thrownTick: number;
  prev: Vec3;
  cur: Vec3;
  /** Velocity after the last tick: a sudden change is a bounce (sound). */
  vel: Vec3;
}

/** A dropped bomb: physics projectile plus the last two tick positions (interpolation). */
interface DroppedBomb {
  readonly handle: ProjectileHandle;
  prev: Vec3;
  cur: Vec3;
  vel: Vec3;
}

interface SmokeCloud {
  readonly seq: number;
  readonly config: GrenadeSmokeConfig;
  readonly point: Vec3;
  readonly tick: number;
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
  /** Bombsites with the floor height inside each (static; drawn on the ground). Only where the bomb is: none in practice. */
  readonly bombsiteMarkers: readonly BombsiteMarker[];
  private readonly character: CharacterBody;
  private readonly stepper: FixedTimestep;
  private readonly ctx: MovementContext;
  private readonly mouse: MouseConfig;
  private settings: UserSettings;
  private state: PlayerMovementState;
  private previousPosition: Vec3;
  private previousCrouch = 0;
  private look: LookAngles;
  private readonly weaponCtx: WeaponContext;
  private loadout: readonly WeaponId[];
  private weapons: WeaponsState;
  /** Tick of the last shot or knife strike (viewmodel kick / swing), and whether that strike was heavy. */
  private lastAttackTick: number | null = null;
  private lastAttackHeavy = false;
  private strikes = 0;
  /** Metres walked on the ground (viewmodel bob). */
  private walkDistance = 0;
  private readonly thrown: ThrownGrenade[] = [];
  private grenadesThrown = 0;
  private readonly detonationEvents: DetonationEvent[] = [];
  private detonationCount = 0;
  private readonly detonationsByEffect: Record<GrenadeEffect, number> = { explosive: 0, flash: 0, smoke: 0 };
  private readonly smokes: SmokeCloud[] = [];
  /** Flash blindness of the player: when it started and how long it lasts, s. */
  private blindStartTick: number | null = null;
  private blindSeconds = 0;
  private readonly combat: CombatConfig;
  private readonly targetConfig: TargetConfig;
  private readonly targets = new Map<string, TargetRuntime>();
  private readonly rules: MatchRulesConfig;
  /** Rounds mode only (null in free practice). */
  private match: MatchState | null = null;
  /** Rounds on a map with bombsites: the bomb item; null otherwise (D-035). */
  private readonly bombDef: BombDefinition | null;
  /** This round's bomb (null without one, or while the player defends). */
  private bomb: BombState | null = null;
  private droppedBomb: DroppedBomb | null = null;
  private readonly economy: EconomyConfig;
  private readonly buyCategories: readonly BuyCategory[];
  /** Rounds mode (D-037): the player's money and equipment, each squad's losses in a row, the menus. */
  private money = 0;
  private equipment: Equipment = NO_EQUIPMENT;
  private lossStreak: [number, number] = [0, 0];
  private buyMenuOpen = false;
  /** The open category of the buy menu (index), null at its top (D-042). */
  private buyCategory: number | null = null;
  private scoreboardOpen = false;
  private purchases = 0;
  private matchKills = 0;
  private lastGain = 0;
  private gainSeq = 0;
  /** Something the HUD shows changed inside a tick (money, a purchase, a menu): push it at the end of the tick. */
  private hudDirty = false;
  /** Sounds (TASK 016, D-041): a ring buffer the browser reads once a frame, and counts per kind (debug). */
  private readonly audio: AudioConfig;
  private readonly soundEvents: SoundEvent[] = [];
  private soundCount = 0;
  private readonly soundsByKind: Partial<Record<SoundKind, number>> = {};
  /** Ground still to cover until the next footstep, m. */
  private strideLeft: number;
  /** Tick of the planted bomb's last beep (null while no fuse ticks). */
  private lastBeepTick: number | null = null;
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
    // Practice and round 1 of a match: the player starts with the attackers (D-034, D-038).
    const spawn = this.spawnFor('attack');
    this.ctx = { movement: options.movement ?? DEFAULT_MOVEMENT_CONFIG, physics: physics.config };
    this.mouse = options.mouse ?? DEFAULT_MOUSE_CONFIG;
    this.settings = parseUserSettings(options.settings);
    this.combat = options.combat ?? DEFAULT_COMBAT_CONFIG;
    this.targetConfig = options.targetConfig ?? DEFAULT_TARGET_CONFIG;
    this.audio = options.audio ?? DEFAULT_AUDIO_CONFIG;
    this.strideLeft = this.audio.strideMeters / 2;
    physics.loadMap(this.map);
    this.createTargets();
    this.character = physics.createCharacter(spawn.position);
    this.state = createMovementState(spawn.position);
    this.previousPosition = cloneVec3(spawn.position);
    this.look = { yaw: spawn.yaw, pitch: 0 };
    this.stepper = new FixedTimestep(physics.fixedDelta, physics.config.maxSubSteps, physics.config.maxFrameTime);
    // Rounds start with the pistol and the knife, the rest is bought (D-037); practice has everything.
    this.loadout = options.loadout ?? (this.mode === 'rounds' ? ROUNDS_START_LOADOUT : trainingLoadout(this.settings.trainingPrimary));
    this.economy = options.economy ?? DEFAULT_ECONOMY_CONFIG;
    this.buyCategories = options.buyCategories ?? BUY_CATEGORIES;
    this.money = this.economy.startMoney;
    this.weaponCtx = {
      weapons: options.weapons ?? WEAPONS,
      movement: this.ctx.movement,
      seed: options.seed ?? DEFAULT_SPREAD_SEED,
    };
    this.rules = options.rules ?? TARGET_ROUNDS_RULES;
    const bombDef = this.weaponCtx.weapons[ROUNDS_BOMB] as WeaponDefinition | undefined;
    this.bombDef = this.mode === 'rounds' && this.bombsites.length > 0 && bombDef && isBomb(bombDef) ? bombDef : null;
    // Sites are painted only where the bomb can be planted: practice has no bomb, so no paint (MASTER_PROMPT §4.7).
    this.bombsiteMarkers = this.bombDef ? this.findBombsiteFloors() : [];
    if (this.mode === 'rounds') {
      if (this.targets.size === 0) throw new Error(`Map "${this.map.id}" has no targets to play rounds against`);
      this.match = createMatchState(this.rules, physics.fixedDelta);
      this.armBomb();
    }
    this.weapons = this.freshWeapons();
  }

  private get bombsites(): readonly Bombsite[] {
    return this.map.bombsites ?? [];
  }

  /** The player's side: the attackers in practice, in rounds the side of the player's squad this round. */
  private get playerTeam(): Team {
    return this.match ? teamOfSquad(PLAYER_SQUAD, this.match) : 'attack';
  }

  /** The side's spawn point the player uses (`spawnIndex`, D-038). */
  private spawnFor(team: Team): SpawnPoint {
    const spawns = spawnsFor(this.map, team);
    const spawn = spawns[(this.options.spawnIndex ?? 0) % Math.max(1, spawns.length)];
    if (!spawn) throw new Error(`Map "${this.map.id}" has no spawn points for the ${team} side`);
    return spawn;
  }

  /** The floor under each site's centre (a ray down from the top of its box; the bottom if nothing is hit). */
  private findBombsiteFloors(): BombsiteMarker[] {
    return this.bombsites.map((site) => {
      const top = site.center.y + site.size.y / 2;
      const hit = this.physics.raycast({ x: site.center.x, y: top, z: site.center.z }, { x: 0, y: -1, z: 0 }, site.size.y, {
        groups: CollisionGroups.worldQuery,
      });
      const floorY = hit ? top - hit.distance : site.center.y - site.size.y / 2;
      return { id: site.id, x: site.center.x, z: site.center.z, floorY, sizeX: site.size.x, sizeZ: site.size.z };
    });
  }

  get mode(): GameMode {
    return this.options.mode ?? 'training';
  }

  /** Rounds mode: starts the match again from round 1 (score 0 : 0), everyone back on their spawns. */
  restartMatch(): void {
    if (this.disposed || !this.match) return;
    this.match = createMatchState(this.rules, this.physics.fixedDelta);
    this.resetEconomy();
    this.matchKills = 0;
    for (const target of this.targets.values()) target.deaths = 0;
    this.resetRound(true);
    this.sound({ kind: 'roundStart' });
    this.options.onHudUpdate?.(this.getHudSnapshot());
  }

  /** Start money and no losses in a row (a new match, or the sides swap at halftime). */
  private resetEconomy(): void {
    this.money = this.economy.startMoney;
    this.equipment = NO_EQUIPMENT;
    this.lossStreak = [0, 0];
    this.lastGain = 0;
  }

  /** Call once per rendered frame with the frame time in seconds. */
  update(frameSeconds: number): void {
    if (this.disposed) return;
    // Mouse look is applied every frame (not per tick) for responsiveness (D-006).
    const { dx, dy } = this.options.input.consumeLookDelta();
    if (dx !== 0 || dy !== 0) {
      this.look = applyLookDelta(this.look, dx, dy, {
        sensitivity: this.settings.mouseSensitivity * this.zoomSensitivityScale(),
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
    // Sampled every tick even when frozen, so presses made during the freeze time do not fire later.
    const frozen = this.match?.phase === 'freeze';
    const sampledMove = this.options.input.sampleMovement(this.look.yaw);
    const sampledWeapon = this.options.input.sampleWeapon();
    // Menus first: while the buy menu is open, the number keys buy instead of switching weapons (D-037).
    const menuWeapon = this.stepMenus(this.options.input.sampleUi(), sampledWeapon);
    const weaponInput = frozen ? holdFire(menuWeapon) : menuWeapon;
    // Planting holds the player still, like the freeze time (D-035).
    const input = frozen || this.wantsToPlant(weaponInput) ? holdStill(sampledMove) : sampledMove;
    this.previousPosition = this.state.position;
    this.previousCrouch = this.state.crouchAmount;
    const speedScale = weaponSpeedScale(this.weapons, this.weaponCtx.weapons);
    const before = this.state;
    this.state = stepMovement(this.state, input, this.character, this.ctx, dt, speedScale);
    this.movementSounds(before, dt);
    this.respawnTargets(); // before the step, so re-enabled hitboxes are in this tick's queries
    this.physics.step();
    this.updateGrenades();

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
    const zoomChanged = result.state.zoomLevel !== this.weapons.zoomLevel;
    this.weaponSounds(this.weapons, result, weaponInput, zoomChanged);
    this.weapons = result.state;
    if (this.state.grounded) this.walkDistance += horizontalLength(this.state.velocity) * dt;
    const query = { combat: this.combat, ignoreTargetId: LOCAL_PLAYER_ID };
    // A shell's pellets are one shot to the player (D-042): every pellet leaves its mark and does its damage, but the
    // wall is heard once and each target hit is reported once (hit marker, sound, last hit, kill feed).
    const reports = new Map<TargetRuntime, TargetHitReport>();
    const report = (): void => {
      for (const r of reports.values()) this.reportHit(r);
      reports.clear();
    };
    let shell: number | null = null;
    let wallHeard = false;
    for (const shot of result.shots) {
      if (shot.shotIndex !== shell) {
        report();
        shell = shot.shotIndex;
        wallHeard = false;
        this.shotsFired++;
        this.lastAttackTick = this.tickCount;
        this.lastAttackHeavy = false;
      }
      const { hit, damage } = resolveShot(shot, this.physics, query);
      if (!hit) continue;
      this.recordImpact(hit);
      if (hit.targetId === null && !wallHeard) {
        this.sound({ kind: 'impact', surface: hit.surface }, hit.point);
        wallHeard = true;
      }
      const r = this.applyHit(hit, damage, shot.armorPenetration, shot.weaponId);
      if (r) {
        const earlier = reports.get(r.target);
        reports.set(r.target, earlier ? mergeHitReports(earlier, r) : r);
      }
    }
    report();
    for (const t of result.throws) this.throwGrenade(t);
    for (const strike of result.strikes) {
      this.strikes++;
      this.lastAttackTick = this.tickCount;
      this.lastAttackHeavy = strike.heavy;
      const { hit, damage } = resolveStrike(strike, this.physics, query); // a knife leaves no bullet hole
      if (hit && hit.targetId === null) this.sound({ kind: 'impact', surface: hit.surface }, hit.point);
      if (hit) this.damageTarget(hit, damage, strike.armorPenetration, strike.weaponId);
    }
    const bombChanged = this.stepBomb(weaponInput, dt);
    const roundChanged = this.stepRound(dt);
    this.stepBeeps();
    // Scope overlay, round banners, the bomb, money and menus without the 10 Hz delay.
    if (zoomChanged || roundChanged || bombChanged || this.hudDirty) this.options.onHudUpdate?.(this.getHudSnapshot());
    this.hudDirty = false;

    this.tickCount++;
    if (this.state.position.y < this.map.killY) this.respawn();
  }

  /** Puts the player back on the spawn point (also the safety net below `killY`). */
  respawn(): void {
    if (this.disposed) return;
    this.placeAtSpawn();
    // In rounds the safety net is no death: the player keeps what was bought (D-037).
    if (!this.match) this.weapons = this.freshWeapons();
    this.respawnCount++;
  }

  /** Puts the player on the own side's spawn (after a swap of sides: the other spawn, D-038). */
  private placeAtSpawn(): void {
    const spawn = this.spawnFor(this.playerTeam);
    this.character.teleport(spawn.position);
    this.character.setStance('standing');
    this.state = createMovementState(spawn.position);
    this.previousPosition = cloneVec3(spawn.position);
    this.previousCrouch = 0;
    this.look = { yaw: spawn.yaw, pitch: 0 };
    this.lastAttackTick = null;
    this.blindStartTick = null;
    this.stepper.reset();
  }

  /** The loadout at a (re)spawn, plus the bomb while the player carries it. */
  private freshWeapons(): WeaponsState {
    const weapons = createWeaponsState(this.loadout, this.weaponCtx.weapons);
    return this.carriesBomb() ? giveWeapon(weapons, ROUNDS_BOMB, this.weaponCtx.weapons) : weapons;
  }

  /**
   * A new round for a player who survived the last one (D-037): the same weapons, loaded again; the bomb only if
   * the player carries it this round.
   */
  private restockedWeapons(): WeaponsState {
    const w = this.weaponCtx.weapons;
    const bombSlot = this.bombDef?.slot;
    const held = bombSlot !== undefined && this.weapons.slots[bombSlot] === ROUNDS_BOMB ? removeWeapon(this.weapons, bombSlot, w) : this.weapons;
    const kept = restockWeapons(held, w);
    return this.carriesBomb() ? giveWeapon(kept, ROUNDS_BOMB, w) : kept;
  }

  private carriesBomb(): boolean {
    return this.bomb?.status === 'carried' && this.bomb.holderId === LOCAL_PLAYER_ID;
  }

  /** Start of a round: the player gets the bomb while attacking (single player: the only attacker). */
  private armBomb(): void {
    this.disposeDroppedBomb();
    const attacking = this.match !== null && teamOfSquad(PLAYER_SQUAD, this.match) === 'attack';
    this.bomb = this.bombDef && attacking ? createBombState(LOCAL_PLAYER_ID) : null;
  }

  private disposeDroppedBomb(): void {
    this.droppedBomb?.handle.dispose();
    this.droppedBomb = null;
  }

  /** The player holds the drawn bomb and the button, on the ground on a site, in a live round. */
  private wantsToPlant(weaponInput: WeaponInput): boolean {
    return (
      this.carriesBomb() &&
      this.match?.phase === 'live' &&
      weaponInput.attack &&
      activeWeaponId(this.weapons) === ROUNDS_BOMB &&
      this.weapons.deployRemaining === 0 &&
      this.state.grounded &&
      bombsiteAt(this.bombsites, this.state.position) !== null
    );
  }

  /**
   * Rounds with the bomb: drop it (G), plant it, a dropped one rolling and being picked up by walking over it.
   * Returns true when the HUD should know at once (planting starts or stops, planted, dropped, picked up).
   */
  private stepBomb(weaponInput: WeaponInput, dt: number): boolean {
    const def = this.bombDef;
    const bomb = this.bomb;
    if (!def || !bomb) return false;
    if (this.carriesBomb()) {
      const holding = activeWeaponId(this.weapons) === ROUNDS_BOMB;
      if (weaponInput.dropPressed && holding) {
        this.dropCarriedBomb(def);
        this.sound({ kind: 'bombDrop' });
        return true;
      }
      const plant = { holding: holding && this.weapons.deployRemaining === 0 && weaponInput.attack, grounded: this.state.grounded, feet: this.state.position, allowed: this.match?.phase === 'live' };
      const { state, done } = stepPlant(bomb, plant, this.bombsites, def, dt);
      this.bomb = state;
      if (bomb.plantTicks === 0 && state.plantTicks > 0) this.sound({ kind: 'plantStart' });
      if (done) {
        this.weapons = removeWeapon(this.weapons, def.slot, this.weaponCtx.weapons);
        this.earn(this.economy.plantReward);
        this.lastBeepTick = this.tickCount; // the first beep follows one period after the plant
        this.sound({ kind: 'planted' }, state.position ?? this.state.position);
      }
      return done || bomb.plantTicks > 0 !== state.plantTicks > 0;
    }
    const dropped = this.droppedBomb;
    if (bomb.status !== 'dropped' || !dropped) return false;
    dropped.prev = dropped.cur;
    dropped.cur = dropped.handle.position();
    dropped.vel = this.bounceSound(dropped.vel, dropped.handle.velocity(), dropped.cur);
    // Out of the world (should not happen on a closed map): back to whoever dropped it.
    const lost = dropped.cur.y < this.map.killY;
    this.bomb = moveDroppedBomb(bomb, dropped.cur);
    if (!lost && !canPickUpBomb(this.bomb, LOCAL_PLAYER_ID, this.state.position, this.tickCount, def, dt)) return false;
    this.disposeDroppedBomb();
    this.bomb = pickUpBomb(this.bomb, LOCAL_PLAYER_ID);
    this.weapons = giveWeapon(this.weapons, ROUNDS_BOMB, this.weaponCtx.weapons);
    this.sound({ kind: 'bombPickup' });
    return true;
  }

  /** Tosses the bomb along the view (like a grenade, slower), with the player's velocity. */
  private dropCarriedBomb(def: BombDefinition): void {
    const feet = this.state.position;
    const eye = { x: feet.x, y: feet.y + eyeHeightFor(this.state.crouchAmount, this.physics.config), z: feet.z };
    const d = viewDirection(this.look.yaw, this.look.pitch);
    const position = this.releasePoint(eye, d, def.projectileRadius);
    const v = this.state.velocity;
    const velocity = { x: d.x * def.dropSpeed + v.x, y: d.y * def.dropSpeed + v.y, z: d.z * def.dropSpeed + v.z };
    const handle = this.physics.createProjectile({ position, velocity, radius: def.projectileRadius });
    this.droppedBomb = { handle, prev: position, cur: position, vel: velocity };
    this.bomb = dropBomb(this.bomb!, position, this.tickCount);
    this.weapons = removeWeapon(this.weapons, def.slot, this.weaponCtx.weapons);
  }

  /** A point a little in front of the eye along `d`, never inside a wall (thrown grenades, the dropped bomb). */
  private releasePoint(eye: Vec3, d: Vec3, radius: number): Vec3 {
    const wall = this.physics.raycast(eye, d, GRENADE_RELEASE_AHEAD_METERS, { groups: CollisionGroups.worldQuery });
    const ahead = wall ? Math.max(0, wall.distance - radius - 0.02) : GRENADE_RELEASE_AHEAD_METERS;
    return { x: eye.x + d.x * ahead, y: eye.y + d.y * ahead, z: eye.z + d.z * ahead };
  }

  /** The fuse ran out: a big blast at the bomb that walls do not stop (D-035); the round is already decided. */
  private detonateBomb(): void {
    const def = this.bombDef;
    const bomb = this.bomb;
    if (!def || bomb?.status !== 'planted' || !bomb.position) return;
    this.bomb = explodeBomb(bomb);
    const point = bomb.position;
    this.pushDetonation('explosive', point, true);
    for (const target of this.targets.values()) {
      if (!isAlive(target.health)) continue;
      const distance = distanceVec3(target.chest, point);
      const damage = explosionDamageAt(def.explosion, distance);
      if (damage <= 0) continue;
      const hit: BulletHit = { point: target.chest, normal: { x: 0, y: 1, z: 0 }, distance, surface: null, targetId: target.spawn.id, zone: 'chest' };
      this.damageTarget(hit, damage, def.armorPenetration, ROUNDS_BOMB);
    }
  }

  /**
   * Rounds mode: advances the match one tick (the player's side always has one living player: the player has no
   * health until bots can hurt it, Phase 5). Returns true when the phase or the round changed.
   */
  private stepRound(dt: number): boolean {
    const match = this.match;
    if (!match) return false;
    let targetsAlive = 0;
    for (const t of this.targets.values()) if (isAlive(t.health)) targetsAlive++;
    const playerTeam = teamOfSquad(PLAYER_SQUAD, match);
    const alive = playerTeam === 'attack' ? { attack: 1, defense: targetsAlive } : { attack: targetsAlive, defense: 1 };
    const { state, events } = stepMatch(match, { alive, bomb: bombMatchInput(this.bomb) }, this.rules, dt);
    this.match = state;
    for (const event of events) {
      if (event.type === 'live') this.sound({ kind: 'roundLive' });
      if (event.type === 'roundEnd') {
        this.sound({ kind: 'roundEnd', won: event.result.winnerSquad === PLAYER_SQUAD });
        this.payRound(event.result);
        if (event.result.reason === 'detonation') this.detonateBomb();
      }
      if (event.type === 'roundStart') {
        // Sides swap at halftime: everyone starts over with the start money and loadout.
        const halftime = state.swapped !== match.swapped;
        if (halftime) this.resetEconomy();
        this.resetRound(halftime);
        this.sound({ kind: 'roundStart' });
      }
      if (event.type === 'matchEnd') this.sound({ kind: 'matchEnd', won: event.winner === null ? null : event.winner === PLAYER_SQUAD });
    }
    return state.phase !== match.phase || state.round !== match.round;
  }

  /** End of a round: both squads' loss streaks move on, the player is paid (targets have no money). */
  private payRound(result: RoundResult): void {
    const status = this.bomb?.status;
    const planted = status === 'planted' || status === 'defused' || status === 'exploded';
    for (const squad of [PLAYER_SQUAD, ENEMY_SQUAD] as const) {
      const payout = roundPayout(result, squad, this.lossStreak[squad], planted, this.economy);
      this.lossStreak[squad] = payout.lossStreak;
      if (squad === PLAYER_SQUAD) this.earn(payout.amount);
    }
  }

  /** Rounds mode: money in (capped at `maxMoney`); the HUD shows it at once with a "+N". */
  private earn(amount: number): void {
    if (!this.match || amount <= 0) return;
    this.money = addMoney(this.money, amount, this.economy);
    this.lastGain = amount;
    this.gainSeq++;
    this.hudDirty = true;
  }

  /** In a buy zone of the player's side while the buy time lasts. */
  private canBuyHere(): boolean {
    const match = this.match;
    if (!match || buyTicksLeft(match, this.rules, this.physics.fixedDelta) <= 0) return false;
    return buyZoneAt(this.map.buyZones ?? [], teamOfSquad(PLAYER_SQUAD, match), this.state.position) !== null;
  }

  private buyContext(open: boolean) {
    return { weapons: this.weaponCtx.weapons, economy: this.economy, combat: this.combat, team: this.playerTeam, open } as const;
  }

  /**
   * The scoreboard (held key) and the buy menu (D-037, D-042): B opens it at its categories where and while buying is
   * possible; a number key opens a category, a number key in a category buys that item and goes back to the
   * categories. B in a category goes back, B at the top closes; the menu closes by itself when buying ends. While it is
   * open the number keys are not passed on as weapon switches. Returns the weapon input for this tick.
   */
  private stepMenus(ui: UiInput, weaponInput: WeaponInput): WeaponInput {
    if (!this.match) return weaponInput;
    if (ui.scoreboard !== this.scoreboardOpen) {
      this.scoreboardOpen = ui.scoreboard;
      this.hudDirty = true;
    }
    const wasOpen = this.buyMenuOpen;
    const wasCategory = this.buyCategory;
    if (!this.canBuyHere()) this.closeBuyMenu();
    else if (ui.buyMenuPressed) {
      if (!this.buyMenuOpen) this.buyMenuOpen = true;
      else if (this.buyCategory !== null) this.buyCategory = null; // back to the categories
      else this.closeBuyMenu();
    }
    if (this.buyMenuOpen !== wasOpen) this.sound({ kind: 'buyMenu', open: this.buyMenuOpen });
    if (this.buyMenuOpen && weaponInput.selectSlot !== null) {
      const index = weaponInput.selectSlot - 1;
      if (this.buyCategory === null) {
        if (this.categoryItems(index).length > 0) this.buyCategory = index;
      } else {
        const item = this.categoryItems(this.buyCategory)[index];
        if (item) this.buyItem(item);
      }
    }
    if (this.buyMenuOpen !== wasOpen || this.buyCategory !== wasCategory) this.hudDirty = true;
    return this.buyMenuOpen ? { ...weaponInput, selectSlot: null } : weaponInput;
  }

  private closeBuyMenu(): void {
    this.buyMenuOpen = false;
    this.buyCategory = null;
  }

  /** The items of category `index` that the player's side may buy, in number key order (D-042). */
  private categoryItems(index: number): readonly BuyItemId[] {
    const category = this.buyCategories[index];
    return category ? buyCategoryItems(category, this.playerTeam, this.weaponCtx.weapons) : [];
  }

  private get openCategoryId(): BuyCategoryId | null {
    return this.buyMenuOpen && this.buyCategory !== null ? (this.buyCategories[this.buyCategory]?.id ?? null) : null;
  }

  /** Buys `item` (D-037); after a purchase the menu goes back to its categories (D-042). */
  private buyItem(item: BuyItemId): void {
    const result = buy(item, { money: this.money, weapons: this.weapons, equipment: this.equipment }, this.buyContext(true));
    if (!result.ok) {
      this.sound({ kind: 'buyDenied' });
      return;
    }
    this.money = result.loadout.money;
    this.weapons = result.loadout.weapons;
    this.equipment = result.loadout.equipment;
    this.purchases++;
    this.hudDirty = true;
    this.buyCategory = null;
    this.sound({ kind: 'buy' });
  }

  /**
   * A new round: the bomb back to the attacker, the player on the spawn with fresh weapons, every target up, no
   * grenades or smoke left.
   */
  private resetRound(fresh: boolean): void {
    this.armBomb();
    this.lastBeepTick = null;
    this.placeAtSpawn();
    this.weapons = fresh ? this.freshWeapons() : this.restockedWeapons();
    this.closeBuyMenu();
    for (const target of this.targets.values()) {
      target.health = createHealthState(this.combat, target.spawn.armor ?? 0, target.spawn.helmet ?? false);
      target.diedTick = null;
      for (const hitbox of target.hitboxes) hitbox.setEnabled(true);
    }
    for (const g of this.thrown) g.handle.dispose();
    this.thrown.length = 0;
    this.smokes.length = 0;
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
    out.fov = this.targetFov();
    return out;
  }

  /** Writes what the first-person weapon model shows this frame into `out` (no allocation per frame). */
  getViewmodelState(out: ViewmodelState): ViewmodelState {
    const id = activeWeaponId(this.weapons);
    const def = id ? this.weaponCtx.weapons[id] : null;
    const w = this.weapons;
    out.weaponId = id;
    out.deploy = def && def.deploySeconds > 0 ? 1 - w.deployRemaining / def.deploySeconds : 1;
    out.reload = def && isFirearm(def) && w.reloadRemaining > 0 ? 1 - w.reloadRemaining / def.reloadSeconds : null;
    out.attackAge = this.lastAttackTick === null ? Number.POSITIVE_INFINITY : this.ageSince(this.lastAttackTick);
    out.heavyAttack = this.lastAttackHeavy;
    out.recoilPitch = w.recoil.pitch;
    out.scoped = w.zoomLevel > 0;
    out.plant = this.bomb && this.bombDef && this.bomb.plantTicks > 0 ? this.bomb.plantTicks / plantTicksFor(this.bombDef, this.physics.fixedDelta) : null;
    const speed = horizontalLength(this.state.velocity);
    out.walkDistance = this.walkDistance + (this.state.grounded ? speed * this.alpha * this.physics.fixedDelta : 0);
    out.speedRatio = Math.min(1, speed / this.ctx.movement.runSpeed);
    out.grounded = this.state.grounded;
    return out;
  }

  /** Calls `visit` for every grenade in the air or rolling, at its interpolated position (no allocation). */
  forEachGrenade(visit: (seq: number, effect: GrenadeEffect, x: number, y: number, z: number) => void): void {
    const a = this.alpha;
    for (const g of this.thrown) {
      visit(g.seq, g.def.effect, lerp(g.prev.x, g.cur.x, a), lerp(g.prev.y, g.cur.y, a), lerp(g.prev.z, g.cur.z, a));
    }
  }

  /** Where the bomb lies (interpolated while it rolls) and its fuse, for the world model. */
  getBombPose(out: BombPose): BombPose {
    const bomb = this.bomb;
    out.visible = false;
    out.planted = false;
    out.defused = bomb?.status === 'defused';
    out.fuseLeft = null;
    out.fuseSeconds = this.rules.bombSeconds;
    out.beepAge = null;
    out.beepPeriod = this.audio.bombBeep.slowSeconds;
    if (!bomb) return out;
    if (bomb.status === 'dropped' && this.droppedBomb) {
      const { prev, cur } = this.droppedBomb;
      out.x = lerp(prev.x, cur.x, this.alpha);
      out.y = lerp(prev.y, cur.y, this.alpha) - (this.bombDef?.projectileRadius ?? 0); // the ball's centre → its bottom
      out.z = lerp(prev.z, cur.z, this.alpha);
      out.visible = true;
    } else if ((bomb.status === 'planted' || bomb.status === 'defused') && bomb.position) {
      out.x = bomb.position.x;
      out.y = bomb.position.y;
      out.z = bomb.position.z;
      out.visible = true;
      out.planted = true;
      if (bomb.status === 'planted' && this.match?.phase === 'planted') {
        out.fuseLeft = Math.max(0, this.match.ticksLeft - this.alpha) * this.physics.fixedDelta;
        if (this.lastBeepTick !== null) {
          out.beepAge = this.ageSince(this.lastBeepTick);
          const fuseAtBeep = (this.match.ticksLeft + this.tickCount - this.lastBeepTick) * this.physics.fixedDelta;
          out.beepPeriod = bombBeepPeriod(fuseAtBeep, this.rules.bombSeconds, this.audio);
        }
      }
    }
    return out;
  }

  /** Recent grenade detonations (ring buffer) and a counter that changes whenever one is added. */
  getDetonations(): { readonly version: number; readonly events: readonly DetonationEvent[] } {
    return { version: this.detonationCount, events: this.detonationEvents };
  }

  /** Seconds since a detonation (interpolated). */
  detonationAge(event: DetonationEvent): number {
    return this.ageSince(event.tick);
  }

  /** Calls `visit` for every smoke cloud with its current radius (grows, holds, thins out). */
  forEachSmoke(visit: (seq: number, point: Vec3, radius: number) => void): void {
    for (const cloud of this.smokes) {
      const radius = smokeRadiusAt(cloud.config, this.ageSince(cloud.tick));
      if (radius > 0) visit(cloud.seq, cloud.point, radius);
    }
  }

  /** Flash blindness now, 0 … 1: full white, fading out over the last `flashFadeSeconds`. */
  getFlashAmount(): number {
    if (this.blindStartTick === null) return 0;
    const remaining = this.blindSeconds - this.ageSince(this.blindStartTick);
    if (remaining <= 0) return 0;
    return Math.min(1, remaining / Math.min(DEFAULT_RENDER_CONFIG.flashFadeSeconds, this.blindSeconds));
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
    if (tick === null || this.match) return null; // in rounds the dead stay down until the next round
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
      round: this.roundHud(),
    };
  }

  private roundHud(): RoundHud | null {
    const m = this.match;
    if (!m) return null;
    const playerTeam = teamOfSquad(PLAYER_SQUAD, m);
    const last = m.lastResult;
    return {
      phase: m.phase,
      round: m.round,
      maxRounds: this.rules.maxRounds,
      secondsLeft: Math.max(0, Math.ceil(m.ticksLeft * this.physics.fixedDelta - 1e-9)), // never -0
      playerTeam,
      playerScore: m.score[PLAYER_SQUAD],
      enemyScore: m.score[ENEMY_SQUAD],
      lastWinner: last?.winner ?? null,
      lastReason: last?.reason ?? null,
      lastRoundWon: last ? last.winnerSquad === PLAYER_SQUAD : null,
      matchResult: m.phase !== 'matchEnd' ? null : m.winner === null ? 'draw' : m.winner === PLAYER_SQUAD ? 'win' : 'loss',
      bomb: this.bombHud(),
      economy: this.economyHud(m),
      scoreboard: this.scoreboardOpen ? this.scoreboardHud(m) : null,
    };
  }

  private economyHud(m: MatchState): EconomyHud {
    const dt = this.physics.fixedDelta;
    const zones = this.map.buyZones ?? [];
    const inZone = buyZoneAt(zones, teamOfSquad(PLAYER_SQUAD, m), this.state.position) !== null;
    const ticks = buyTicksLeft(m, this.rules, dt);
    const loadout = { money: this.money, weapons: this.weapons, equipment: this.equipment };
    const ctx = this.buyContext(this.canBuyHere());
    const atTop = this.buyMenuOpen && this.buyCategory === null;
    const categories: BuyMenuCategoryHud[] = atTop ? this.buyCategories.map((c, i) => ({ key: i + 1, id: c.id })) : [];
    const items: BuyMenuItemHud[] =
      this.buyMenuOpen && this.buyCategory !== null
        ? this.categoryItems(this.buyCategory).map((id, i) => ({
            key: i + 1,
            id,
            name: id in this.weaponCtx.weapons ? this.weaponCtx.weapons[id as WeaponId].name : null,
            price: buyPrice(id, this.equipment, ctx),
            refusal: buyRefusal(id, loadout, ctx),
          }))
        : [];
    return {
      money: this.money,
      buySecondsLeft: inZone && ticks > 0 ? Math.ceil(ticks * dt - 1e-9) : null,
      menuOpen: this.buyMenuOpen,
      category: this.openCategoryId,
      categories,
      items,
      lastGain: this.lastGain,
      gainSeq: this.gainSeq,
    };
  }

  /** This match: the player and every target, with kills, deaths and who is still up. */
  private scoreboardHud(m: MatchState): ScoreboardHud {
    const playerTeam = teamOfSquad(PLAYER_SQUAD, m);
    const enemyTeam = teamOfSquad(ENEMY_SQUAD, m);
    return {
      rows: [
        { id: LOCAL_PLAYER_ID, isPlayer: true, team: playerTeam, kills: this.matchKills, deaths: 0, alive: true, money: this.money },
        ...[...this.targets.values()].map((t) => ({
          id: t.spawn.id,
          isPlayer: false,
          team: enemyTeam,
          kills: 0,
          deaths: t.deaths,
          alive: isAlive(t.health),
          money: null,
        })),
      ],
    };
  }

  private bombHud(): BombHud | null {
    const bomb = this.bomb;
    const def = this.bombDef;
    if (!bomb || !def) return null;
    const carried = this.carriesBomb();
    return {
      status: bomb.status,
      carried,
      siteId: bomb.siteId,
      onSite: carried ? (bombsiteAt(this.bombsites, this.state.position)?.id ?? null) : null,
      plantProgress: bomb.plantTicks > 0 ? bomb.plantTicks / plantTicksFor(def, this.physics.fixedDelta) : null,
      fuseSeconds: this.rules.bombSeconds,
    };
  }

  /** Mouse sensitivity follows the zoom, so the view turns the same on-screen distance per mouse move. */
  private zoomSensitivityScale(): number {
    const scope = scopeFovDeg(this.weapons, this.weaponCtx.weapons);
    if (scope === null) return 1;
    return Math.tan(degToRad(scope) / 2) / Math.tan(degToRad(DEFAULT_RENDER_CONFIG.baseFovDeg) / 2);
  }

  private targetFov(): number {
    return scopeFovDeg(this.weapons, this.weaponCtx.weapons) ?? DEFAULT_RENDER_CONFIG.baseFovDeg;
  }

  /** The configuration this runtime runs with (debug hook / e2e: tests read it instead of copying it). */
  /** One weapon as the debug config describes it (the runtime's own definition). */
  private debugWeapon(id: WeaponId): DebugWeaponConfig {
    const w = this.weaponCtx.weapons[id];
    const common = { id: w.id, name: w.name, kind: w.kind, slot: w.slot };
    const none = { magazineSize: 0, reserveAmmo: 0, reloadSeconds: 0, scopeFovs: [], lightRange: 0, lightDamage: 0, heavyDamage: 0 };
    const noShots = { pellets: 0, burstShots: null };
    if (isGrenade(w)) {
      const fuse = w.detonation.kind === 'timer' ? w.detonation.seconds : w.detonation.maxSeconds;
      return { ...common, ...none, ...noShots, fireIntervalSeconds: fuse, effect: w.effect, maxCarry: w.maxCarry };
    }
    if (isBomb(w)) return { ...common, ...none, ...noShots, fireIntervalSeconds: 0, effect: null, maxCarry: 0 };
    if (!isFirearm(w)) {
      const melee = { magazineSize: 0, reserveAmmo: 0, reloadSeconds: 0, fireIntervalSeconds: w.light.intervalSeconds, scopeFovs: [] };
      const strikes = { lightRange: w.light.rangeMeters, lightDamage: w.light.damage, heavyDamage: w.heavy.damage };
      return { ...common, ...melee, ...strikes, ...noShots, effect: null, maxCarry: 0 };
    }
    return {
      ...common,
      magazineSize: w.magazineSize,
      reserveAmmo: w.reserveAmmo,
      reloadSeconds: w.reloadSeconds,
      fireIntervalSeconds: w.fireIntervalSeconds,
      scopeFovs: w.scope?.fovLevels ?? [],
      lightRange: 0,
      lightDamage: 0,
      heavyDamage: 0,
      effect: null,
      maxCarry: 0,
      pellets: w.pellets ?? 1,
      burstShots: w.fireMode === 'burst' ? (w.burst?.shots ?? null) : null,
    };
  }

  getDebugConfig(): DebugConfig {
    const { movement } = this.ctx;
    const physics = this.physics.config.character;
    return {
      audio: this.audio,
      loadout: this.loadout.map((id) => this.debugWeapon(id)),
      arsenal: (Object.keys(this.weaponCtx.weapons) as WeaponId[]).map((id) => this.debugWeapon(id)),
      walkSpeed: movement.walkSpeed,
      runSpeed: movement.runSpeed,
      capsuleRadius: physics.radius,
      standingEyeHeight: physics.standingEyeHeight,
      crouchingEyeHeight: physics.crouchingEyeHeight,
      pitchLimitDeg: this.mouse.pitchLimitDeg,
      lookRadiansPerPixel: this.mouse.baseRadiansPerPixel * this.settings.mouseSensitivity,
      targetRespawnSeconds: this.targetConfig.respawnSeconds,
      baseFovDeg: DEFAULT_RENDER_CONFIG.baseFovDeg,
      mode: this.mode,
      mapId: this.map.id,
      spawns: this.map.spawns.map((spawn) => ({ team: spawn.team ?? null, position: cloneVec3(spawn.position), yaw: spawn.yaw })),
      rules: this.match ? this.rules : null,
      targetHeads: Object.fromEntries([...this.targets].map(([id, t]) => [id, cloneVec3(t.head)])),
      bombsites: this.bombsites,
      bomb: this.bombDef
        ? {
            id: this.bombDef.id as WeaponId,
            slot: this.bombDef.slot,
            plantSeconds: this.bombDef.plantSeconds,
            fuseSeconds: this.rules.bombSeconds,
            explosionRadius: this.bombDef.explosion.radius,
            pickupRadius: this.bombDef.pickupRadius,
            pickupDelaySeconds: this.bombDef.pickupDelaySeconds,
          }
        : null,
      economy: this.match
        ? {
            config: this.economy,
            menu: this.buyCategories.flatMap((category, c) => {
              const keyFor = (team: Team, id: BuyItemId): number | null => {
                const index = buyCategoryItems(category, team, this.weaponCtx.weapons).indexOf(id);
                return index < 0 ? null : index + 1;
              };
              return category.items.map((id) => ({
                id,
                price: buyPrice(id, NO_EQUIPMENT, this.buyContext(true)),
                category: category.id,
                categoryKey: c + 1,
                keys: { attack: keyFor('attack', id), defense: keyFor('defense', id) },
              }));
            }),
            buyZones: (this.map.buyZones ?? []).map((z) => ({ team: z.team, center: cloneVec3(z.center), size: cloneVec3(z.size) })),
          }
        : null,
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
      fov: this.targetFov(),
      strikes: this.strikes,
      grenades: { ...this.weapons.grenades },
      grenadesThrown: this.grenadesThrown,
      grenadesInFlight: this.thrown.length,
      detonations: { ...this.detonationsByEffect },
      smokes: this.smokes.length,
      flashAmount: this.getFlashAmount(),
      sounds: { ...this.soundsByKind },
      match: this.match
        ? {
            phase: this.match.phase,
            round: this.match.round,
            ticksLeft: this.match.ticksLeft,
            secondsLeft: this.match.ticksLeft * this.physics.fixedDelta,
            score: [this.match.score[0], this.match.score[1]],
            swapped: this.match.swapped,
            playerTeam: teamOfSquad(PLAYER_SQUAD, this.match),
            lastResult: this.match.lastResult,
            winner: this.match.winner,
          }
        : null,
      bomb:
        this.bomb && this.bombDef
          ? {
              status: this.bomb.status,
              holderId: this.bomb.holderId,
              position: this.bomb.position ? cloneVec3(this.bomb.position) : null,
              siteId: this.bomb.siteId,
              plantProgress: this.bomb.plantTicks / plantTicksFor(this.bombDef, this.physics.fixedDelta),
            }
          : null,
      economy: this.match
        ? {
            money: this.money,
            armor: this.equipment.armor,
            helmet: this.equipment.helmet,
            lossStreak: [this.lossStreak[0], this.lossStreak[1]],
            canBuy: this.canBuyHere(),
            menuOpen: this.buyMenuOpen,
            menuCategory: this.openCategoryId,
            scoreboardOpen: this.scoreboardOpen,
            purchases: this.purchases,
            matchKills: this.matchKills,
            targetDeaths: Object.fromEntries([...this.targets].map(([id, t]) => [id, t.deaths])),
          }
        : null,
    };
  }

  setSettings(settings: UserSettings): void {
    const previous = this.settings.trainingPrimary;
    this.settings = parseUserSettings(settings);
    // The training primary takes effect at once (fresh weapons, as at a respawn) unless a fixed loadout was given.
    // Rounds have no training primary: the player buys weapons (D-037).
    if (this.mode === 'training' && !this.options.loadout && this.settings.trainingPrimary !== previous) {
      this.loadout = trainingLoadout(this.settings.trainingPrimary);
      this.weapons = this.freshWeapons();
      this.lastAttackTick = null;
    }
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  /** Releases physics memory. Safe to call more than once. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.disposeDroppedBomb();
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
      // A zone may be several boxes (the head is neck + head): its main box is the largest one.
      const mainBox = (zone: HitZone) =>
        this.targetConfig.hitboxes
          .filter((b) => b.zone === zone)
          .reduce((a, b) => (b.halfExtents.x * b.halfExtents.y * b.halfExtents.z > a.halfExtents.x * a.halfExtents.y * a.halfExtents.z ? b : a));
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
        chest: toWorld(mainBox('chest').center),
        head: toWorld(mainBox('head').center),
        health: createHealthState(this.combat, spawn.armor ?? 0, spawn.helmet ?? false),
        hits: 0,
        lastHitTick: null,
        diedTick: null,
        deaths: 0,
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
    if (this.match) return; // rounds: everyone stands up at the start of the next round (resetRound)
    const delayTicks = this.targetRespawnTicks;
    for (const target of this.targets.values()) {
      if (target.diedTick === null || this.tickCount - target.diedTick < delayTicks) continue;
      target.health = createHealthState(this.combat, target.spawn.armor ?? 0, target.spawn.helmet ?? false);
      target.diedTick = null;
      for (const hitbox of target.hitboxes) hitbox.setEnabled(true);
    }
  }

  /** Spawns a thrown grenade a little in front of the eye (never inside a wall) with the player's velocity added. */
  private throwGrenade(t: GrenadeThrow): void {
    const def = this.weaponCtx.weapons[t.weaponId];
    if (!isGrenade(def)) return;
    const d = t.direction;
    const position = this.releasePoint(t.origin, d, def.projectileRadius);
    const v = this.state.velocity;
    const k = def.inheritVelocity;
    const velocity = { x: d.x * t.speed + v.x * k, y: d.y * t.speed + v.y * k, z: d.z * t.speed + v.z * k };
    const handle = this.physics.createProjectile({ position, velocity, radius: def.projectileRadius });
    this.grenadesThrown++;
    this.thrown.push({ seq: this.grenadesThrown, weaponId: t.weaponId, def, handle, thrownTick: this.tickCount, prev: position, cur: position, vel: velocity });
    this.lastAttackTick = this.tickCount;
    this.lastAttackHeavy = t.lob;
  }

  /** After the physics step: moves grenades on, sets off the ones whose time has come, retires old smoke. */
  private updateGrenades(): void {
    const dt = this.physics.fixedDelta;
    for (let i = this.thrown.length - 1; i >= 0; i--) {
      const g = this.thrown[i]!;
      g.prev = g.cur;
      g.cur = g.handle.position();
      const v = g.handle.velocity();
      const age = (this.tickCount - g.thrownTick) * dt;
      const lost = g.cur.y < this.map.killY;
      if (!lost && !grenadeDetonates(g.def.detonation, age, Math.hypot(v.x, v.y, v.z))) {
        g.vel = this.bounceSound(g.vel, v, g.cur);
        continue;
      }
      g.handle.dispose();
      this.thrown.splice(i, 1);
      if (!lost) this.detonate(g);
      if (this.options.refillGrenades ?? this.mode === 'training') this.weapons = refillGrenade(this.weapons, g.weaponId, this.weaponCtx.weapons);
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const cloud = this.smokes[i]!;
      if ((this.tickCount - cloud.tick) * dt >= cloud.config.durationSeconds) this.smokes.splice(i, 1);
    }
  }

  private detonate(g: ThrownGrenade): void {
    const { def } = g;
    const point = g.cur;
    const event = this.pushDetonation(def.effect, point, false);
    this.detonationsByEffect[def.effect]++;
    const source = { x: point.x, y: point.y + GRENADE_OCCLUSION_LIFT_METERS, z: point.z };
    if (def.explosion) {
      for (const target of this.targets.values()) {
        if (!isAlive(target.health)) continue;
        const distance = Math.hypot(target.chest.x - point.x, target.chest.y - point.y, target.chest.z - point.z);
        const damage = explosionDamageAt(def.explosion, distance);
        if (damage <= 0 || !this.physics.lineOfSight(source, target.chest)) continue; // walls stop the blast
        const hit: BulletHit = { point: target.chest, normal: { x: 0, y: 1, z: 0 }, distance, surface: null, targetId: target.spawn.id, zone: 'chest' };
        this.damageTarget(hit, damage, def.armorPenetration, g.weaponId);
      }
    }
    if (def.flash) {
      const feet = this.state.position;
      const eye = { x: feet.x, y: feet.y + eyeHeightFor(this.state.crouchAmount, this.physics.config), z: feet.z };
      if (this.physics.lineOfSight(source, eye)) {
        const view = viewDirection(this.look.yaw + this.weapons.recoil.yaw, this.look.pitch + this.weapons.recoil.pitch);
        const seconds = flashAmount(def.flash, eye, view, source) * def.flash.maxBlindSeconds;
        const remaining = this.blindStartTick === null ? 0 : this.blindSeconds - (this.tickCount - this.blindStartTick) * this.physics.fixedDelta;
        if (seconds > remaining) {
          this.blindStartTick = this.tickCount;
          this.blindSeconds = seconds;
        }
      }
    }
    if (def.smoke) this.smokes.push({ seq: event.seq, config: def.smoke, point, tick: this.tickCount });
  }

  /** Keeps a detonation for the explosion effect (ring buffer). */
  private pushDetonation(effect: GrenadeEffect, point: Vec3, bomb: boolean): DetonationEvent {
    const event: DetonationEvent = { seq: this.detonationCount + 1, effect, point, tick: this.tickCount, bomb };
    this.sound({ kind: 'detonation', effect, bomb }, point);
    const capacity = DEFAULT_RENDER_CONFIG.maxExplosionEffects;
    if (this.detonationEvents.length < capacity) this.detonationEvents.push(event);
    else this.detonationEvents[this.detonationCount % capacity] = event;
    this.detonationCount++;
    return event;
  }

  private recordImpact(hit: BulletHit): void {
    const mark: ImpactMark = { point: hit.point, normal: hit.normal, onTarget: hit.targetId !== null };
    const capacity = DEFAULT_RENDER_CONFIG.maxImpactMarks;
    if (this.impactMarks.length < capacity) this.impactMarks.push(mark);
    else this.impactMarks[this.impactCount % capacity] = mark;
    this.impactCount++;
  }

  /** Applies a bullet's, a knife strike's or a blast's damage to the target it hit and tells the player. */
  private damageTarget(hit: BulletHit, damage: number, armorPenetration: number, weaponId: WeaponId): void {
    const report = this.applyHit(hit, damage, armorPenetration, weaponId);
    if (report) this.reportHit(report);
  }

  /**
   * Applies damage to the target hit (armor by zone, D-029): health and armor, death (later bullets pass through the
   * body), kill money. Returns what to report, or null if no target was hit.
   */
  private applyHit(hit: BulletHit, damage: number, armorPenetration: number, weaponId: WeaponId): TargetHitReport | null {
    const target = hit.targetId === null ? undefined : this.targets.get(hit.targetId);
    if (!target || !hit.zone) return null;
    const outcome = applyDamage(target.health, { damage, zone: hit.zone, armorPenetration }, this.combat);
    target.health = outcome.state;
    target.lastHitTick = this.tickCount;
    if (outcome.killed) {
      target.diedTick = this.tickCount;
      for (const hitbox of target.hitboxes) hitbox.setEnabled(false); // later bullets pass through the body
      this.kills++;
      target.deaths++;
      if (this.match) {
        this.matchKills++;
        this.earn(killRewardFor(this.weaponCtx.weapons[weaponId], this.economy));
      }
    }
    return {
      target,
      weaponId,
      zone: hit.zone,
      strongest: outcome.healthDamage,
      damage: outcome.healthDamage,
      armorDamage: outcome.armorDamage,
      distance: hit.distance,
      killSeq: outcome.killed ? this.kills : null,
    };
  }

  /** Tells the player about a hit once: the last-hit line, the confirmation sound, the hit marker and the kill feed. */
  private reportHit(r: TargetHitReport): void {
    const { target, weaponId } = r;
    const killed = r.killSeq !== null;
    target.hits++;
    this.lastHit = { targetId: target.spawn.id, damage: r.damage, distance: r.distance, zone: r.zone };
    // Confirmation for bullets and the knife; a blast already makes its own sound.
    const source = this.weaponCtx.weapons[weaponId];
    if (isFirearm(source) || source.kind === 'melee') {
      this.sound({ kind: 'hit', zone: r.zone, armored: r.armorDamage > 0, killed });
    }
    this.options.onTargetHit?.({
      targetId: target.spawn.id,
      zone: r.zone,
      damage: r.damage,
      armorDamage: r.armorDamage,
      distance: r.distance,
      killed,
      health: target.health.health,
      armor: target.health.armor,
    });
    if (r.killSeq !== null) {
      this.options.onKill?.({
        seq: r.killSeq,
        killerId: LOCAL_PLAYER_ID,
        victimId: target.spawn.id,
        weaponId,
        weaponName: source.name,
        headshot: r.zone === 'head',
        tick: this.tickCount,
      });
    }
  }

  /** Records a sound for the browser (TASK 016, D-041); `position` null = the player's own sound or a signal. */
  private sound(cue: SoundCue, position: Vec3 | null = null): void {
    const event: SoundEvent = { ...cue, seq: this.soundCount + 1, tick: this.tickCount, position: position && cloneVec3(position) };
    const capacity = this.audio.soundBuffer;
    if (this.soundEvents.length < capacity) this.soundEvents.push(event);
    else this.soundEvents[this.soundCount % capacity] = event;
    this.soundCount++;
    this.soundsByKind[cue.kind] = (this.soundsByKind[cue.kind] ?? 0) + 1;
  }

  /**
   * Visits the sounds made after `afterSeq`, oldest first (at most the buffer: a long stall loses the oldest), and
   * returns the newest seq to pass next time. The browser calls it once a frame.
   */
  soundsSince(afterSeq: number, visit: (event: SoundEvent) => void): number {
    const capacity = this.audio.soundBuffer;
    for (let seq = Math.max(afterSeq + 1, this.soundCount - capacity + 1, 1); seq <= this.soundCount; seq++) {
      visit(this.soundEvents[(seq - 1) % capacity]!);
    }
    return this.soundCount;
  }

  /** Footsteps by distance walked (not while crouching or sneaking slower than `footstepMinSpeed`), jump, landing. */
  private movementSounds(before: PlayerMovementState, dt: number): void {
    const after = this.state;
    const a = this.audio;
    const surface = after.surface;
    if (before.grounded && !after.grounded && after.velocity.y > 0) this.sound({ kind: 'jump' });
    const fall = -before.velocity.y;
    if (!before.grounded && after.grounded && fall >= a.landMinSpeed && surface) {
      this.sound({ kind: 'land', surface, loudness: Math.min(1, fall / (2 * a.landMinSpeed)) });
    }
    const speed = horizontalLength(after.velocity);
    if (!after.grounded || after.stance === 'crouching' || speed < a.footstepMinSpeed) {
      this.strideLeft = a.strideMeters / 2; // a new walk makes its first step after half a stride
      return;
    }
    this.strideLeft -= speed * dt;
    if (this.strideLeft > 0) return;
    this.strideLeft += a.strideMeters;
    if (surface) this.sound({ kind: 'footstep', surface, loudness: Math.min(1, speed / this.ctx.movement.runSpeed) });
  }

  /** Shots, swings, throws, drawing, the pin, the scope, reloads and the click of an empty gun. */
  private weaponSounds(
    before: WeaponsState,
    result: ReturnType<typeof stepWeapons>,
    input: WeaponInput,
    zoomChanged: boolean,
  ): void {
    const after = result.state;
    for (const shot of result.shots) if (shot.pellet === 0) this.sound({ kind: 'shot', weaponId: shot.weaponId }); // a shell once
    for (const strike of result.strikes) this.sound({ kind: 'swing', heavy: strike.heavy });
    // The pin comes first, also when the button went down and up within one tick (grip and throw in the same step).
    if (before.grip === 0 && (after.grip > 0 || result.throws.length > 0)) this.sound({ kind: 'pin' });
    for (let i = 0; i < result.throws.length; i++) this.sound({ kind: 'throw' });
    if (zoomChanged && input.attack2Pressed) this.sound({ kind: 'zoom' }); // not the automatic drop and return of a bolt
    const id = activeWeaponId(after);
    if (id === null) return;
    if (id !== activeWeaponId(before)) {
      this.sound({ kind: 'draw', weaponId: id });
      return;
    }
    const magazine = (s: WeaponsState) => s.ammo[id]?.magazine ?? 0;
    if (before.reloadRemaining === 0 && after.reloadRemaining > 0) this.sound({ kind: 'reload', weaponId: id, phase: 'start' });
    if (before.reloadRemaining > 0 && after.reloadRemaining === 0 && magazine(after) > magazine(before)) {
      this.sound({ kind: 'reload', weaponId: id, phase: 'end' });
    }
    const empty = magazine(after) === 0 && after.reloadRemaining === 0 && after.deployRemaining === 0;
    if (input.attackPressed && empty && result.shots.length === 0 && isFirearm(this.weaponCtx.weapons[id])) this.sound({ kind: 'dryFire' });
  }

  /** A thrown grenade or the dropped bomb: a sudden change of velocity is a bounce. Returns the new velocity. */
  private bounceSound(previous: Vec3, velocity: Vec3, at: Vec3): Vec3 {
    const change = Math.hypot(velocity.x - previous.x, velocity.y - previous.y, velocity.z - previous.z);
    if (change >= this.audio.bounceMinSpeedChange) this.sound({ kind: 'bounce' }, at);
    return velocity;
  }

  /** The planted bomb beeps, faster as the fuse runs down (`bombBeepPeriod`); its light blinks with it. */
  private stepBeeps(): void {
    const bomb = this.bomb;
    const match = this.match;
    if (bomb?.status !== 'planted' || !bomb.position || match?.phase !== 'planted' || this.lastBeepTick === null) return;
    const dt = this.physics.fixedDelta;
    const period = bombBeepPeriod(match.ticksLeft * dt, this.rules.bombSeconds, this.audio);
    if ((this.tickCount - this.lastBeepTick) * dt + 1e-9 < period) return;
    this.lastBeepTick = this.tickCount;
    this.sound({ kind: 'beep' }, bomb.position);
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

  private weaponHud(): Pick<
    HudSnapshot,
    'weaponName' | 'weaponSlot' | 'magazine' | 'reserve' | 'reloading' | 'usesAmmo' | 'scoped' | 'grenadeCount' | 'burstShots'
  > {
    const id = activeWeaponId(this.weapons);
    const ammo = id ? this.weapons.ammo[id] : undefined;
    const def = id ? this.weaponCtx.weapons[id] : undefined;
    return {
      weaponName: id ? this.weaponCtx.weapons[id].name : null,
      weaponSlot: this.weapons.active,
      magazine: ammo?.magazine ?? 0,
      reserve: ammo?.reserve ?? 0,
      reloading: this.weapons.reloadRemaining > 0,
      usesAmmo: id !== null && isFirearm(this.weaponCtx.weapons[id]),
      scoped: this.weapons.zoomLevel > 0,
      grenadeCount: id !== null && isGrenade(this.weaponCtx.weapons[id]) ? (this.weapons.grenades[id] ?? 0) : null,
      burstShots: def && isFirearm(def) && def.fireMode === 'burst' ? (def.burst?.shots ?? null) : null,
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
      zoomLevel: this.weapons.zoomLevel,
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
