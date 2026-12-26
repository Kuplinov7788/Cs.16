/** Inventory slots: 1 primary, 2 pistol, 3 knife, 4 grenades, 5 bomb (genre convention). */
export const WEAPON_SLOTS = [1, 2, 3, 4, 5] as const;
export type WeaponSlot = (typeof WEAPON_SLOTS)[number];

export const isWeaponSlot = (value: unknown): value is WeaponSlot =>
  typeof value === 'number' && (WEAPON_SLOTS as readonly number[]).includes(value);

/**
 * `automatic` fires while the trigger is held; `semi` fires once per press; `burst` fires a short burst per press
 * (`FirearmDefinition.burst`, D-042).
 */
export type FireMode = 'automatic' | 'semi' | 'burst';

/** Weapon commands for one simulation tick (edges are "since the previous tick"). */
export interface WeaponInput {
  /** Fire button currently held. */
  readonly attack: boolean;
  /** Fire button was pressed since the previous tick (edge; a click shorter than a tick still fires). */
  readonly attackPressed: boolean;
  /** Secondary button (scope / heavy knife strike) currently held. */
  readonly attack2: boolean;
  /** Secondary button pressed since the previous tick (edge). */
  readonly attack2Pressed: boolean;
  readonly reloadPressed: boolean;
  /** Slot key pressed since the previous tick, if any (the latest one wins). */
  readonly selectSlot: WeaponSlot | null;
  /** "Previous weapon" key pressed since the previous tick. */
  readonly lastWeaponPressed: boolean;
  /** "Drop" key pressed since the previous tick (only the bomb can be dropped so far, D-035). */
  readonly dropPressed: boolean;
}

export const EMPTY_WEAPON_INPUT: WeaponInput = Object.freeze({
  attack: false,
  attackPressed: false,
  attack2: false,
  attack2Pressed: false,
  reloadPressed: false,
  selectSlot: null,
  lastWeaponPressed: false,
  dropPressed: false,
});
