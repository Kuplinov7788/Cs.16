import {
  degToRad,
  isBomb,
  isFirearm,
  isGrenade,
  type FirearmDefinition,
  type GrenadeDefinition,
  type MeleeDefinition,
  type MovementConfig,
  type Vec3,
  type WeaponDefinition,
  type WeaponId,
  type WeaponInput,
  type WeaponSlot,
} from '@tactical/shared';
import { deviatedDirection, inaccuracyFor, viewDirection, type AimState } from './aim.ts';
import { hashUnit } from './random.ts';

export interface WeaponAmmo {
  readonly magazine: number;
  readonly reserve: number;
}

/** View-angle offset caused by recoil, radians (pitch up positive; yaw in view-yaw terms). */
export interface Recoil {
  readonly pitch: number;
  readonly yaw: number;
}

/** One player's weapons. Plain data, so it can be copied, compared and sent over the network. */
export interface WeaponsState {
  readonly slots: Readonly<Partial<Record<WeaponSlot, WeaponId>>>;
  readonly ammo: Readonly<Partial<Record<WeaponId, WeaponAmmo>>>;
  readonly active: WeaponSlot | null;
  /** Slot to return to with the "previous weapon" key. */
  readonly previous: WeaponSlot | null;
  /** Time until the next shot is allowed, s (keeps the fractional carry between ticks). */
  readonly cooldown: number;
  /** Remaining reload time, s (0 = not reloading). */
  readonly reloadRemaining: number;
  /** Remaining draw time after a switch, s (0 = ready). */
  readonly deployRemaining: number;
  /** Shots in the current spray (index into the recoil pattern). */
  readonly burstShots: number;
  /** Burst fire (D-042): rounds of the started burst still to come; they fire even with the trigger let go. */
  readonly burstQueue: number;
  readonly recoil: Recoil;
  /** Total shots fired; with the seed it determines each shot's spread. */
  readonly shotCounter: number;
  /** Scope level of the active weapon: 0 = unscoped, 1… = `scope.fovLevels[level - 1]` (D-030). */
  readonly zoomLevel: number;
  /** Bolt action: the level to return to once the next round is chambered (0 = none). */
  readonly rezoomLevel: number;
  /** Grenades carried, per type. Slot 4 holds the selected type (D-033). */
  readonly grenades: Readonly<Partial<Record<WeaponId, number>>>;
  /**
   * Pin pulled on the active grenade: buttons held, 1 = primary (overhand), 2 = secondary (lob), 3 = both; 0 = none.
   * Releasing every button throws it.
   */
  readonly grip: number;
}

export interface WeaponContext {
  readonly weapons: Readonly<Record<WeaponId, WeaponDefinition>>;
  readonly movement: MovementConfig;
  /** Per-player spread seed (sent by the server in multiplayer). */
  readonly seed: number;
}

/** A bullet to trace this tick (resolved against the world by `resolveShot`). */
export interface ShotRequest {
  readonly weaponId: WeaponId;
  readonly origin: Vec3;
  /** Unit direction including recoil and spread. */
  readonly direction: Vec3;
  readonly damage: number;
  readonly armorPenetration: number;
  readonly falloffPer10m: number;
  readonly rangeMeters: number;
  readonly shotIndex: number;
  /** Pellet of the shell (shotgun, D-042): 0… within one `shotIndex`; 0 for a single bullet. */
  readonly pellet: number;
}

/** A melee strike to trace this tick: a short ray along the view, fixed damage (D-030). */
export interface MeleeStrike {
  readonly weaponId: WeaponId;
  readonly origin: Vec3;
  readonly direction: Vec3;
  readonly damage: number;
  readonly armorPenetration: number;
  readonly rangeMeters: number;
  readonly heavy: boolean;
}

/** A grenade leaving the hand this tick (the runtime spawns the projectile and adds the player's velocity). */
export interface GrenadeThrow {
  readonly weaponId: WeaponId;
  readonly origin: Vec3;
  /** Unit direction: the view, raised by `throwPitchUpDeg`. */
  readonly direction: Vec3;
  readonly speed: number;
  /** Underhand (secondary button only). */
  readonly lob: boolean;
}

export interface WeaponsStepResult {
  readonly state: WeaponsState;
  readonly shots: readonly ShotRequest[];
  readonly strikes: readonly MeleeStrike[];
  readonly throws: readonly GrenadeThrow[];
}

const GRENADE_SLOT: WeaponSlot = 4;
const MAX_THROW_PITCH = degToRad(89);

const NO_RECOIL: Recoil = Object.freeze({ pitch: 0, yaw: 0 });
const RECOIL_EPSILON = 1e-6;

/** Spawn state: every loadout weapon in its slot with full ammo; the lowest slot is active and ready. */
export const createWeaponsState = (
  loadout: readonly WeaponId[],
  weapons: Readonly<Record<WeaponId, WeaponDefinition>>,
): WeaponsState => {
  const slots: Partial<Record<WeaponSlot, WeaponId>> = {};
  const ammo: Partial<Record<WeaponId, WeaponAmmo>> = {};
  const grenades: Partial<Record<WeaponId, number>> = {};
  for (const id of loadout) {
    const def = weapons[id];
    if (isGrenade(def)) {
      // Several grenade types share slot 4; each starts with as many as can be carried.
      grenades[id] = def.maxCarry;
      slots[GRENADE_SLOT] ??= id;
      continue;
    }
    if (slots[def.slot]) throw new Error(`Loadout has two weapons in slot ${def.slot}`);
    slots[def.slot] = id;
    if (isFirearm(def)) ammo[id] = { magazine: def.magazineSize, reserve: def.reserveAmmo };
  }
  const occupied = (Object.keys(slots).map(Number) as WeaponSlot[]).sort((a, b) => a - b);
  return {
    slots,
    ammo,
    grenades,
    grip: 0,
    active: occupied[0] ?? null,
    previous: null,
    cooldown: 0,
    reloadRemaining: 0,
    deployRemaining: 0,
    burstShots: 0,
    burstQueue: 0,
    recoil: NO_RECOIL,
    shotCounter: 0,
    zoomLevel: 0,
    rezoomLevel: 0,
  };
};

export const activeWeaponId = (state: WeaponsState): WeaponId | null =>
  state.active === null ? null : (state.slots[state.active] ?? null);

/** Grenades of the selected type in slot 4 (0 without grenades). */
export const selectedGrenadeCount = (state: WeaponsState): number => {
  const id = state.slots[GRENADE_SLOT];
  return id ? (state.grenades[id] ?? 0) : 0;
};

/** Grenade types with at least one left, in carry order, starting after `after` (wrapping around). */
const grenadesAfter = (state: WeaponsState, after: WeaponId | undefined): WeaponId[] => {
  const owned = (Object.keys(state.grenades) as WeaponId[]).filter((id) => (state.grenades[id] ?? 0) > 0);
  const start = after === undefined ? -1 : owned.indexOf(after);
  return [...owned.slice(start + 1), ...owned.slice(0, start + 1)];
};

/**
 * Gives back one grenade of `id` (training: a thrown grenade returns once it has gone off), up to `maxCarry`.
 * If no grenade type is selected any more, this one is.
 */
export const refillGrenade = (
  state: WeaponsState,
  id: WeaponId,
  weapons: Readonly<Record<WeaponId, WeaponDefinition>>,
): WeaponsState => {
  const def = weapons[id];
  if (!isGrenade(def)) return state;
  const count = Math.min(def.maxCarry, (state.grenades[id] ?? 0) + 1);
  const selected = state.slots[GRENADE_SLOT];
  const keepSelected = selected !== undefined && (state.grenades[selected] ?? 0) > 0;
  return {
    ...state,
    grenades: { ...state.grenades, [id]: count },
    slots: keepSelected ? state.slots : { ...state.slots, [GRENADE_SLOT]: id },
  };
};

/** The lowest occupied slot other than `except` (what to draw when a weapon goes away). */
const lowestSlot = (slots: WeaponsState['slots'], except: WeaponSlot | null): WeaponSlot | null =>
  (Object.keys(slots).map(Number) as WeaponSlot[]).filter((s) => s !== except && slots[s]).sort((a, b) => a - b)[0] ?? null;

/**
 * Takes the weapon in `slot` away (the bomb planted or dropped, D-035). If it was in the hands, the previous weapon
 * (or the lowest slot) is drawn.
 */
export const removeWeapon = (
  state: WeaponsState,
  slot: WeaponSlot,
  weapons: Readonly<Record<WeaponId, WeaponDefinition>>,
): WeaponsState => {
  const id = state.slots[slot];
  if (!id) return state;
  const slots = { ...state.slots };
  delete slots[slot];
  const ammo = { ...state.ammo };
  delete ammo[id];
  const previous = state.previous === slot ? null : state.previous;
  if (state.active !== slot) return { ...state, slots, ammo, previous };
  const active = previous !== null && slots[previous] ? previous : lowestSlot(slots, slot);
  return {
    ...state,
    slots,
    ammo,
    active,
    previous: null,
    deployRemaining: active === null ? 0 : weapons[slots[active]!].deploySeconds,
    grip: 0,
    cooldown: 0,
    reloadRemaining: 0,
    burstShots: 0,
    burstQueue: 0,
    recoil: NO_RECOIL,
    zoomLevel: 0,
    rezoomLevel: 0,
  };
};

/**
 * Puts a weapon into its (empty) slot without drawing it (the bomb picked up, D-035); firearms come loaded.
 * With nothing in the hands it is drawn. A taken slot or a grenade (use `refillGrenade`) changes nothing.
 */
export const giveWeapon = (
  state: WeaponsState,
  id: WeaponId,
  weapons: Readonly<Record<WeaponId, WeaponDefinition>>,
): WeaponsState => {
  const def = weapons[id];
  if (isGrenade(def) || state.slots[def.slot]) return state;
  const slots = { ...state.slots, [def.slot]: id };
  const ammo = isFirearm(def) ? { ...state.ammo, [id]: { magazine: def.magazineSize, reserve: def.reserveAmmo } } : state.ammo;
  if (state.active !== null) return { ...state, slots, ammo };
  return { ...state, slots, ammo, active: def.slot, deployRemaining: def.deploySeconds };
};

/** Hands at rest: no shot pending, no reload, no recoil, no scope, no pin pulled. */
const atRest = {
  cooldown: 0,
  reloadRemaining: 0,
  burstShots: 0,
  burstQueue: 0,
  recoil: NO_RECOIL,
  zoomLevel: 0,
  rezoomLevel: 0,
  grip: 0,
} as const;

/**
 * A bought weapon (D-037): it goes into its slot, replacing what was there, loaded, and is drawn. Grenades are not
 * weapons in a slot of their own (use `refillGrenade`), so they change nothing here.
 */
export const equipWeapon = (
  state: WeaponsState,
  id: WeaponId,
  weapons: Readonly<Record<WeaponId, WeaponDefinition>>,
): WeaponsState => {
  const def = weapons[id];
  if (isGrenade(def)) return state;
  const replaced = state.slots[def.slot];
  const ammo = { ...state.ammo };
  if (replaced) delete ammo[replaced];
  if (isFirearm(def)) ammo[id] = { magazine: def.magazineSize, reserve: def.reserveAmmo };
  const previous = state.active !== null && state.active !== def.slot ? state.active : state.previous;
  return {
    ...state,
    ...atRest,
    slots: { ...state.slots, [def.slot]: id },
    ammo,
    active: def.slot,
    previous: previous === def.slot ? null : previous,
    deployRemaining: def.deploySeconds,
  };
};

/**
 * Start of a round for a player who survived (D-037): the same weapons, firearms loaded again (magazine and reserve),
 * grenades as they were; the lowest slot is drawn and ready, nothing in progress.
 */
export const restockWeapons = (
  state: WeaponsState,
  weapons: Readonly<Record<WeaponId, WeaponDefinition>>,
): WeaponsState => {
  const ammo: Partial<Record<WeaponId, WeaponAmmo>> = {};
  for (const id of Object.values(state.slots)) {
    const def = weapons[id];
    if (isFirearm(def)) ammo[id] = { magazine: def.magazineSize, reserve: def.reserveAmmo };
  }
  const selected = state.slots[GRENADE_SLOT];
  const slots = { ...state.slots };
  // An empty grenade slot is no weapon to start the round with: the next type left, if any.
  if (selected && (state.grenades[selected] ?? 0) <= 0) {
    const next = grenadesAfter(state, selected)[0];
    if (next) slots[GRENADE_SLOT] = next;
    else delete slots[GRENADE_SLOT];
  }
  return { ...state, ...atRest, slots, ammo, active: lowestSlot(slots, null), previous: null, deployRemaining: 0 };
};

/** Movement speed multiplier of the active weapon (1 without a weapon), slower while scoped. */
export const weaponSpeedScale = (
  state: WeaponsState,
  weapons: Readonly<Record<WeaponId, WeaponDefinition>>,
): number => {
  const id = activeWeaponId(state);
  if (!id) return 1;
  const def = weapons[id];
  const scoped = isFirearm(def) && def.scope && state.zoomLevel > 0 ? def.scope.scopedSpeedMultiplier : 1;
  return def.moveSpeedMultiplier * scoped;
};

/** Field of view of the active scope level, degrees, or null when not scoped. */
export const scopeFovDeg = (
  state: WeaponsState,
  weapons: Readonly<Record<WeaponId, WeaponDefinition>>,
): number | null => {
  const id = activeWeaponId(state);
  if (!id || state.zoomLevel === 0) return null;
  const def = weapons[id];
  return isFirearm(def) && def.scope ? (def.scope.fovLevels[state.zoomLevel - 1] ?? null) : null;
};

/** Recoil kick of shot `index` of a burst, as a view-angle offset (radians). */
const recoilKick = (weapon: FirearmDefinition, index: number): Recoil => {
  const { pattern, loopFrom } = weapon.recoil;
  const i = index < pattern.length ? index : loopFrom + ((index - pattern.length) % (pattern.length - loopFrom));
  const [upDeg, rightDeg] = pattern[i] ?? [0, 0];
  // "Right" turns the view to the right, which decreases yaw (D-008).
  return { pitch: degToRad(upDeg), yaw: -degToRad(rightDeg) };
};

const clampRecoil = (r: Recoil, weapon: FirearmDefinition): Recoil => {
  const maxPitch = degToRad(weapon.recoil.maxPitchDeg);
  const maxYaw = degToRad(weapon.recoil.maxYawDeg);
  return {
    pitch: Math.min(Math.max(r.pitch, -maxPitch), maxPitch),
    yaw: Math.min(Math.max(r.yaw, -maxYaw), maxYaw),
  };
};

const recover = (r: Recoil, amount: number): Recoil => {
  const magnitude = Math.hypot(r.pitch, r.yaw);
  if (magnitude <= amount + RECOIL_EPSILON) return NO_RECOIL;
  const k = (magnitude - amount) / magnitude;
  return { pitch: r.pitch * k, yaw: r.yaw * k };
};

/**
 * Knife: the primary button slashes (repeats while held), the secondary one stabs. A strike is a short
 * ray along the view without spread or recoil; the next one waits for the strike's interval.
 */
const stepMelee = (
  state: WeaponsState,
  base: Pick<WeaponsState, 'active' | 'previous' | 'deployRemaining'>,
  weaponId: WeaponId,
  weapon: MeleeDefinition,
  input: WeaponInput,
  aim: AimState,
  cooldown: number,
): WeaponsStepResult => {
  let next = Math.max(0, cooldown);
  const strikes: MeleeStrike[] = [];
  if (base.deployRemaining === 0 && next === 0) {
    const light = input.attack || input.attackPressed;
    const heavy = !light && (input.attack2 || input.attack2Pressed);
    if (light || heavy) {
      const attack = light ? weapon.light : weapon.heavy;
      strikes.push({
        weaponId,
        origin: aim.eye,
        direction: viewDirection(aim.yaw, aim.pitch),
        damage: attack.damage,
        armorPenetration: weapon.armorPenetration,
        rangeMeters: attack.rangeMeters,
        heavy,
      });
      next = attack.intervalSeconds;
    }
  }
  return {
    state: {
      ...state,
      ...base,
      cooldown: next,
      reloadRemaining: 0,
      burstShots: 0,
      burstQueue: 0,
      recoil: NO_RECOIL,
      zoomLevel: 0,
      rezoomLevel: 0,
    },
    shots: [],
    strikes,
    throws: [],
  };
};

/**
 * Grenade: pressing a button pulls the pin, releasing every button throws (primary — overhand, secondary — lob,
 * both — in between). After the last one of a type the next type is selected; with none left the previous weapon
 * is drawn (D-033).
 */
const stepGrenade = (
  state: WeaponsState,
  base: Pick<WeaponsState, 'active' | 'previous' | 'deployRemaining' | 'slots'>,
  weaponId: WeaponId,
  weapon: GrenadeDefinition,
  input: WeaponInput,
  aim: AimState,
  cooldown: number,
  ctx: WeaponContext,
): WeaponsStepResult => {
  let { active, previous, deployRemaining: deploy, slots } = base;
  let grenades = state.grenades;
  let grip = state.grip;
  let next = Math.max(0, cooldown);
  const throws: GrenadeThrow[] = [];
  const count = grenades[weaponId] ?? 0;

  if (count === 0) {
    // The last one is gone: once the throw is over, take the next type or the previous weapon.
    if (next === 0) {
      const other = grenadesAfter(state, weaponId)[0];
      if (other) {
        slots = { ...slots, [GRENADE_SLOT]: other };
        deploy = ctx.weapons[other].deploySeconds;
      } else {
        const fallback =
          previous !== null && previous !== GRENADE_SLOT && slots[previous]
            ? previous
            : ((Object.keys(slots).map(Number) as WeaponSlot[]).filter((s) => s !== GRENADE_SLOT).sort((a, b) => a - b)[0] ?? null);
        if (fallback !== null) {
          active = fallback;
          previous = GRENADE_SLOT;
          deploy = ctx.weapons[slots[fallback]!].deploySeconds;
        }
      }
    }
    grip = 0;
  } else {
    const pressed = (input.attack || input.attackPressed ? 1 : 0) | (input.attack2 || input.attack2Pressed ? 2 : 0);
    const held = (input.attack ? 1 : 0) | (input.attack2 ? 2 : 0);
    if (grip === 0 && deploy === 0 && next === 0 && pressed !== 0) grip = pressed; // pin pulled
    else if (grip !== 0 && held !== 0) grip = held;
    if (grip !== 0 && held === 0) {
      const speed = grip === 3 ? (weapon.throwSpeed + weapon.lobSpeed) / 2 : grip === 1 ? weapon.throwSpeed : weapon.lobSpeed;
      const pitch = Math.min(aim.pitch + degToRad(weapon.throwPitchUpDeg), MAX_THROW_PITCH);
      throws.push({ weaponId, origin: aim.eye, direction: viewDirection(aim.yaw, pitch), speed, lob: grip === 2 });
      grenades = { ...grenades, [weaponId]: count - 1 };
      next = weapon.throwRecoverySeconds;
      grip = 0;
    }
  }

  return {
    state: {
      ...state,
      slots,
      active,
      previous,
      deployRemaining: deploy,
      grenades,
      grip,
      cooldown: next,
      reloadRemaining: 0,
      burstShots: 0,
      burstQueue: 0,
      recoil: NO_RECOIL,
      zoomLevel: 0,
      rezoomLevel: 0,
    },
    shots: [],
    strikes: [],
    throws,
  };
};

/**
 * Advances one player's weapons by one fixed tick: switching, deploy, reload, scope, firing, recoil, knife.
 * Pure: returns the new state and the shots/strikes to trace. Runs on the client (prediction) and on the server.
 */
export const stepWeapons = (
  state: WeaponsState,
  input: WeaponInput,
  aim: AimState,
  ctx: WeaponContext,
  dt: number,
): WeaponsStepResult => {
  let active = state.active;
  let previous = state.previous;
  let deploy = Math.max(0, state.deployRemaining - dt);
  let reload = state.reloadRemaining;
  let cooldown = state.cooldown - dt;
  let burst = state.burstShots;
  let queue = state.burstQueue;
  let recoil = state.recoil;
  let shotCounter = state.shotCounter;
  let zoom = state.zoomLevel;
  let rezoom = state.rezoomLevel;

  let slots = state.slots;
  let grip = state.grip;

  // 1. Switching (cancels reload and scope, restarts the draw time). Slot 4 picks a grenade type that is left;
  // pressing 4 again while holding a grenade picks the next type.
  const wanted = input.selectSlot ?? (input.lastWeaponPressed ? previous : null);
  let wantedId = wanted === null ? undefined : slots[wanted];
  let cycleGrenade = false;
  if (wanted === GRENADE_SLOT) {
    const current = slots[GRENADE_SLOT];
    const again = active === GRENADE_SLOT && grip === 0;
    const candidates = grenadesAfter(state, again ? current : undefined);
    wantedId = again ? candidates[0] : current !== undefined && (state.grenades[current] ?? 0) > 0 ? current : candidates[0];
    cycleGrenade = again && wantedId !== undefined && wantedId !== current;
    if (wantedId !== undefined && wantedId !== current) slots = { ...slots, [GRENADE_SLOT]: wantedId };
  }
  if (wanted !== null && wantedId && (wanted !== active || cycleGrenade)) {
    if (wanted !== active) previous = active;
    active = wanted;
    grip = 0;
    deploy = ctx.weapons[wantedId].deploySeconds;
    reload = 0;
    cooldown = 0;
    burst = 0;
    queue = 0;
    recoil = NO_RECOIL;
    zoom = 0;
    rezoom = 0;
  }

  const weaponId = active === null ? null : (slots[active] ?? null);
  if (!weaponId) {
    return {
      state: {
        ...state,
        slots,
        active,
        previous,
        deployRemaining: deploy,
        reloadRemaining: 0,
        burstQueue: 0,
        cooldown: Math.max(0, cooldown),
      },
      shots: [],
      strikes: [],
      throws: [],
    };
  }
  const definition = ctx.weapons[weaponId];
  if (isGrenade(definition)) {
    const switched = { ...state, grip };
    return stepGrenade(switched, { active, previous, deployRemaining: deploy, slots }, weaponId, definition, input, aim, cooldown, ctx);
  }
  if (isBomb(definition)) {
    // The bomb is only held here: planting and dropping are rules of the round (rules/bomb.ts).
    return {
      state: {
        ...state,
        slots,
        active,
        previous,
        deployRemaining: deploy,
        grip: 0,
        cooldown: 0,
        reloadRemaining: 0,
        burstShots: 0,
        burstQueue: 0,
        recoil: NO_RECOIL,
        zoomLevel: 0,
        rezoomLevel: 0,
      },
      shots: [],
      strikes: [],
      throws: [],
    };
  }
  if (!isFirearm(definition)) {
    return stepMelee({ ...state, slots, grip: 0 }, { active, previous, deployRemaining: deploy }, weaponId, definition, input, aim, cooldown);
  }
  const weapon = definition;
  const current = state.ammo[weaponId] ?? { magazine: 0, reserve: 0 };
  let magazine = current.magazine;
  let reserve = current.reserve;

  // 2. Reload progress.
  if (reload > 0) {
    reload -= dt;
    if (reload <= 0) {
      const moved = Math.min(weapon.magazineSize - magazine, reserve);
      magazine += moved;
      reserve -= moved;
      reload = 0;
    }
  }

  // 3. Reload request.
  const canReload = reload === 0 && deploy === 0 && magazine < weapon.magazineSize && reserve > 0;
  if (input.reloadPressed && canReload) reload = weapon.reloadSeconds;

  // 3b. Scope: the secondary button cycles the levels; a press during the bolt cancels the return.
  if (weapon.scope && input.attack2Pressed && deploy === 0 && reload === 0) {
    if (rezoom > 0) rezoom = 0;
    else zoom = (zoom + 1) % (weapon.scope.fovLevels.length + 1);
  }

  // 4. Firing. Automatic fires while held, semi once per press, burst starts a burst per press that finishes on its
  // own (D-042).
  const trigger = input.attack || input.attackPressed;
  const burstFire = weapon.fireMode === 'burst' ? weapon.burst : undefined;
  const wantsShot =
    weapon.fireMode === 'automatic' ? trigger : burstFire && queue > 0 ? true : input.attackPressed;
  const ready = deploy === 0 && reload === 0;
  const shots: ShotRequest[] = [];
  if (wantsShot && ready) {
    if (magazine === 0) {
      if (input.attackPressed && reserve > 0) reload = weapon.reloadSeconds; // empty: pressing fire reloads
    } else {
      const inaccuracy = inaccuracyFor(weapon, aim, ctx.movement, zoom > 0);
      const pellets = weapon.pellets ?? 1;
      const pelletCone = degToRad(weapon.pelletSpreadDeg ?? 0);
      while (cooldown <= 0 && magazine > 0) {
        if (burstFire && queue === 0) queue = burstFire.shots; // a new burst
        // The shot follows the current recoil; its own kick applies to the next one (first shot is accurate).
        const radius = inaccuracy * Math.sqrt(hashUnit(ctx.seed, shotCounter, 0));
        const angle = 2 * Math.PI * hashUnit(ctx.seed, shotCounter, 1);
        const right = radius * Math.cos(angle);
        const up = radius * Math.sin(angle);
        for (let pellet = 0; pellet < pellets; pellet++) {
          // A shell's pellets scatter around the shot's own (inaccurate) direction, each deterministically (D-042).
          const spread = pellets > 1 ? pelletCone * Math.sqrt(hashUnit(ctx.seed, shotCounter, 2 + 2 * pellet)) : 0;
          const turn = pellets > 1 ? 2 * Math.PI * hashUnit(ctx.seed, shotCounter, 3 + 2 * pellet) : 0;
          shots.push({
            weaponId,
            origin: aim.eye,
            direction: deviatedDirection(
              aim.yaw + recoil.yaw,
              aim.pitch + recoil.pitch,
              right + spread * Math.cos(turn),
              up + spread * Math.sin(turn),
            ),
            damage: weapon.damage,
            armorPenetration: weapon.armorPenetration,
            falloffPer10m: weapon.falloffPer10m,
            rangeMeters: weapon.rangeMeters,
            shotIndex: shotCounter,
            pellet,
          });
        }
        magazine--;
        shotCounter++;
        const kick = recoilKick(weapon, burst);
        burst++;
        recoil = clampRecoil({ pitch: recoil.pitch + kick.pitch, yaw: recoil.yaw + kick.yaw }, weapon);
        if (weapon.scope?.rezoomAfterShot && zoom > 0) {
          rezoom = zoom; // bolt action: the scope drops until the next round is chambered
          zoom = 0;
        }
        if (burstFire) {
          queue--;
          // Within a burst its own interval; after the last round the pause before the next burst.
          cooldown += queue > 0 ? burstFire.intervalSeconds : weapon.fireIntervalSeconds;
          if (queue === 0) break; // one burst per press
        } else {
          cooldown += weapon.fireIntervalSeconds;
          if (weapon.fireMode === 'semi') break;
        }
      }
    }
  }
  if (!ready || magazine === 0) queue = 0; // a reload, a draw or an empty magazine ends the burst
  if (reload > 0) {
    zoom = 0; // reloading drops the scope
    rezoom = 0;
  } else if (rezoom > 0 && cooldown <= 0) {
    if (magazine > 0) zoom = rezoom;
    rezoom = 0;
  }
  const spraying = ((weapon.fireMode === 'automatic' && wantsShot) || queue > 0) && ready && magazine > 0;
  if (!spraying) cooldown = Math.max(cooldown, 0); // no fractional carry while not firing

  // 5. Recoil recovers while not spraying; the burst ends once the aim is back on the crosshair.
  if (shots.length === 0 && !spraying) {
    recoil = recover(recoil, degToRad(weapon.recoil.recoveryDegPerSecond) * dt);
    if (recoil === NO_RECOIL) burst = 0;
  }

  return {
    state: {
      slots,
      ammo: { ...state.ammo, [weaponId]: { magazine, reserve } },
      grenades: state.grenades,
      grip: 0,
      active,
      previous,
      cooldown,
      reloadRemaining: reload,
      deployRemaining: deploy,
      burstShots: burst,
      burstQueue: queue,
      recoil,
      shotCounter,
      zoomLevel: zoom,
      rezoomLevel: rezoom,
    },
    shots,
    strikes: [],
    throws: [],
  };
};
