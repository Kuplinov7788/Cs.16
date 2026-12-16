import {
  degToRad,
  type MovementConfig,
  type Vec3,
  type WeaponDefinition,
  type WeaponId,
  type WeaponInput,
  type WeaponSlot,
} from '@tactical/shared';
import { deviatedDirection, inaccuracyFor, type AimState } from './aim.ts';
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
  /** Shots in the current burst (index into the recoil pattern). */
  readonly burstShots: number;
  readonly recoil: Recoil;
  /** Total shots fired; with the seed it determines each shot's spread. */
  readonly shotCounter: number;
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
}

export interface WeaponsStepResult {
  readonly state: WeaponsState;
  readonly shots: readonly ShotRequest[];
}

const NO_RECOIL: Recoil = Object.freeze({ pitch: 0, yaw: 0 });
const RECOIL_EPSILON = 1e-6;

/** Spawn state: every loadout weapon in its slot with full ammo; the lowest slot is active and ready. */
export const createWeaponsState = (
  loadout: readonly WeaponId[],
  weapons: Readonly<Record<WeaponId, WeaponDefinition>>,
): WeaponsState => {
  const slots: Partial<Record<WeaponSlot, WeaponId>> = {};
  const ammo: Partial<Record<WeaponId, WeaponAmmo>> = {};
  for (const id of loadout) {
    const def = weapons[id];
    if (slots[def.slot]) throw new Error(`Loadout has two weapons in slot ${def.slot}`);
    slots[def.slot] = id;
    ammo[id] = { magazine: def.magazineSize, reserve: def.reserveAmmo };
  }
  const occupied = (Object.keys(slots).map(Number) as WeaponSlot[]).sort((a, b) => a - b);
  return {
    slots,
    ammo,
    active: occupied[0] ?? null,
    previous: null,
    cooldown: 0,
    reloadRemaining: 0,
    deployRemaining: 0,
    burstShots: 0,
    recoil: NO_RECOIL,
    shotCounter: 0,
  };
};

export const activeWeaponId = (state: WeaponsState): WeaponId | null =>
  state.active === null ? null : (state.slots[state.active] ?? null);

/** Movement speed multiplier of the active weapon (1 without a weapon). */
export const weaponSpeedScale = (
  state: WeaponsState,
  weapons: Readonly<Record<WeaponId, WeaponDefinition>>,
): number => {
  const id = activeWeaponId(state);
  return id ? weapons[id].moveSpeedMultiplier : 1;
};

/** Recoil kick of shot `index` of a burst, as a view-angle offset (radians). */
const recoilKick = (weapon: WeaponDefinition, index: number): Recoil => {
  const { pattern, loopFrom } = weapon.recoil;
  const i = index < pattern.length ? index : loopFrom + ((index - pattern.length) % (pattern.length - loopFrom));
  const [upDeg, rightDeg] = pattern[i] ?? [0, 0];
  // "Right" turns the view to the right, which decreases yaw (D-008).
  return { pitch: degToRad(upDeg), yaw: -degToRad(rightDeg) };
};

const clampRecoil = (r: Recoil, weapon: WeaponDefinition): Recoil => {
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
 * Advances one player's weapons by one fixed tick: switching, deploy, reload, firing, recoil.
 * Pure: returns the new state and the shots to trace. Runs on the client (prediction) and on the server.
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
  let recoil = state.recoil;
  let shotCounter = state.shotCounter;

  // 1. Switching (cancels reload, restarts the draw time).
  const wanted = input.selectSlot ?? (input.lastWeaponPressed ? previous : null);
  const wantedId = wanted === null ? undefined : state.slots[wanted];
  if (wanted !== null && wantedId && wanted !== active) {
    previous = active;
    active = wanted;
    deploy = ctx.weapons[wantedId].deploySeconds;
    reload = 0;
    cooldown = 0;
    burst = 0;
    recoil = NO_RECOIL;
  }

  const weaponId = active === null ? null : (state.slots[active] ?? null);
  if (!weaponId) {
    return {
      state: { ...state, active, previous, deployRemaining: deploy, reloadRemaining: 0, cooldown: Math.max(0, cooldown) },
      shots: [],
    };
  }
  const weapon = ctx.weapons[weaponId];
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

  // 4. Firing.
  const trigger = input.attack || input.attackPressed;
  const wantsShot = weapon.fireMode === 'automatic' ? trigger : input.attackPressed;
  const ready = deploy === 0 && reload === 0;
  const shots: ShotRequest[] = [];
  if (wantsShot && ready) {
    if (magazine === 0) {
      if (input.attackPressed && reserve > 0) reload = weapon.reloadSeconds; // empty: pressing fire reloads
    } else {
      const inaccuracy = inaccuracyFor(weapon, aim, ctx.movement);
      while (cooldown <= 0 && magazine > 0) {
        // The shot follows the current recoil; its own kick applies to the next one (first shot is accurate).
        const radius = inaccuracy * Math.sqrt(hashUnit(ctx.seed, shotCounter, 0));
        const angle = 2 * Math.PI * hashUnit(ctx.seed, shotCounter, 1);
        shots.push({
          weaponId,
          origin: aim.eye,
          direction: deviatedDirection(
            aim.yaw + recoil.yaw,
            aim.pitch + recoil.pitch,
            radius * Math.cos(angle),
            radius * Math.sin(angle),
          ),
          damage: weapon.damage,
          armorPenetration: weapon.armorPenetration,
          falloffPer10m: weapon.falloffPer10m,
          rangeMeters: weapon.rangeMeters,
          shotIndex: shotCounter,
        });
        magazine--;
        shotCounter++;
        const kick = recoilKick(weapon, burst);
        burst++;
        recoil = clampRecoil({ pitch: recoil.pitch + kick.pitch, yaw: recoil.yaw + kick.yaw }, weapon);
        cooldown += weapon.fireIntervalSeconds;
        if (weapon.fireMode === 'semi') break;
      }
    }
  }
  const spraying = weapon.fireMode === 'automatic' && wantsShot && ready && magazine > 0;
  if (!spraying) cooldown = Math.max(cooldown, 0); // no fractional carry while not firing

  // 5. Recoil recovers while not spraying; the burst ends once the aim is back on the crosshair.
  if (shots.length === 0 && !spraying) {
    recoil = recover(recoil, degToRad(weapon.recoil.recoveryDegPerSecond) * dt);
    if (recoil === NO_RECOIL) burst = 0;
  }

  return {
    state: {
      slots: state.slots,
      ammo: { ...state.ammo, [weaponId]: { magazine, reserve } },
      active,
      previous,
      cooldown,
      reloadRemaining: reload,
      deployRemaining: deploy,
      burstShots: burst,
      recoil,
      shotCounter,
    },
    shots,
  };
};
