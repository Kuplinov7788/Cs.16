import { cloneVec3, distanceVec3, type BombDefinition, type Bombsite, type Vec3 } from '@tactical/shared';
import { ticksFor } from './match.ts';

/**
 * The bomb of a round (D-035): who carries it, where it lies, plant and defuse progress. Plain data and pure
 * functions, so the client and the future server run the same rules; time is counted in fixed ticks.
 * The fuse itself is the match timer (`stepMatch`, phase `planted`).
 */
export type BombStatus = 'carried' | 'dropped' | 'planted' | 'defused' | 'exploded';

export interface BombState {
  readonly status: BombStatus;
  /** Carrier ('carried'), or who dropped it last ('dropped': they wait `pickupDelaySeconds`). */
  readonly holderId: string | null;
  /** Where it lies; null while carried. */
  readonly position: Vec3 | null;
  /** Site it was planted on. */
  readonly siteId: string | null;
  /** Ticks the plant in progress has been held (0 = not planting). */
  readonly plantTicks: number;
  /** Who is defusing, and for how many ticks so far. */
  readonly defuserId: string | null;
  readonly defuseTicks: number;
  /** Tick it was dropped at (pickup delay). */
  readonly droppedTick: number;
}

/** Start of a round: `carrierId` has the bomb. */
export const createBombState = (carrierId: string): BombState => ({
  status: 'carried',
  holderId: carrierId,
  position: null,
  siteId: null,
  plantTicks: 0,
  defuserId: null,
  defuseTicks: 0,
  droppedTick: 0,
});

/** The bombsite a point (feet) is in, or null. Sites are axis-aligned boxes. */
export const bombsiteAt = (sites: readonly Bombsite[], point: Vec3): Bombsite | null =>
  sites.find(
    (s) =>
      Math.abs(point.x - s.center.x) <= s.size.x / 2 &&
      Math.abs(point.y - s.center.y) <= s.size.y / 2 &&
      Math.abs(point.z - s.center.z) <= s.size.z / 2,
  ) ?? null;

export interface PlantInput {
  /** The carrier holds the drawn bomb and the primary button. */
  readonly holding: boolean;
  readonly grounded: boolean;
  readonly feet: Vec3;
  /** Planting is allowed now (the round is live). */
  readonly allowed: boolean;
}

export interface BombStepResult {
  readonly state: BombState;
  /** Planted / defused on this tick. */
  readonly done: boolean;
}

/** Plant time in ticks. */
export const plantTicksFor = (def: BombDefinition, dt: number): number => ticksFor(def.plantSeconds, dt);

/** Defuse time in ticks (halved by a kit). */
export const defuseTicksFor = (def: BombDefinition, kit: boolean, dt: number): number =>
  ticksFor(kit ? def.kitDefuseSeconds : def.defuseSeconds, dt);

/**
 * One tick of planting: the carrier must keep holding the button, standing on the ground inside a site, while
 * the round is live; anything else starts over. After `plantSeconds` the bomb lies at the carrier's feet.
 */
export const stepPlant = (
  state: BombState,
  input: PlantInput,
  sites: readonly Bombsite[],
  def: BombDefinition,
  dt: number,
): BombStepResult => {
  if (state.status !== 'carried') return { state, done: false };
  const site = input.holding && input.grounded && input.allowed ? bombsiteAt(sites, input.feet) : null;
  if (!site) return { state: state.plantTicks === 0 ? state : { ...state, plantTicks: 0 }, done: false };
  const plantTicks = state.plantTicks + 1;
  if (plantTicks < plantTicksFor(def, dt)) return { state: { ...state, plantTicks }, done: false };
  return {
    state: { ...state, status: 'planted', holderId: null, position: cloneVec3(input.feet), siteId: site.id, plantTicks: 0 },
    done: true,
  };
};

export interface DefuseInput {
  /** The defender holding "use" next to the bomb this tick, or null. */
  readonly defuserId: string | null;
  readonly kit: boolean;
}

/**
 * One tick of defusing: the same defender must keep at it; letting go (or someone else starting) starts over.
 * Reach is checked by the caller with `inDefuseRange`.
 */
export const stepDefuse = (state: BombState, input: DefuseInput, def: BombDefinition, dt: number): BombStepResult => {
  if (state.status !== 'planted') return { state, done: false };
  if (input.defuserId === null) {
    const idle = state.defuserId === null && state.defuseTicks === 0;
    return { state: idle ? state : { ...state, defuserId: null, defuseTicks: 0 }, done: false };
  }
  const defuseTicks = input.defuserId === state.defuserId ? state.defuseTicks + 1 : 1;
  if (defuseTicks < defuseTicksFor(def, input.kit, dt)) {
    return { state: { ...state, defuserId: input.defuserId, defuseTicks }, done: false };
  }
  return { state: { ...state, status: 'defused', defuserId: input.defuserId, defuseTicks: 0 }, done: true };
};

/** A defender's feet are close enough to the planted bomb to defuse it. */
export const inDefuseRange = (state: BombState, feet: Vec3, def: BombDefinition): boolean =>
  state.status === 'planted' && state.position !== null && distanceVec3(feet, state.position) <= def.defuseRangeMeters;

/** The carrier lets go of the bomb at `position` (it then moves with physics: `moveDroppedBomb`). */
export const dropBomb = (state: BombState, position: Vec3, tick: number): BombState =>
  state.status !== 'carried'
    ? state
    : { ...state, status: 'dropped', position: cloneVec3(position), plantTicks: 0, droppedTick: tick };

/** Where a dropped bomb lies now. */
export const moveDroppedBomb = (state: BombState, position: Vec3): BombState =>
  state.status === 'dropped' ? { ...state, position: cloneVec3(position) } : state;

/** An attacker's feet are on the dropped bomb, and they are not the one who has just dropped it. */
export const canPickUpBomb = (
  state: BombState,
  playerId: string,
  feet: Vec3,
  tick: number,
  def: BombDefinition,
  dt: number,
): boolean => {
  if (state.status !== 'dropped' || state.position === null) return false;
  if (state.holderId === playerId && tick - state.droppedTick < Math.round(def.pickupDelaySeconds / dt)) return false;
  return distanceVec3(feet, state.position) <= def.pickupRadius;
};

export const pickUpBomb = (state: BombState, playerId: string): BombState =>
  state.status !== 'dropped' ? state : { ...state, status: 'carried', holderId: playerId, position: null };

/** The fuse ran out (the match decides when). */
export const explodeBomb = (state: BombState): BombState => (state.status !== 'planted' ? state : { ...state, status: 'exploded' });

/** What the match needs to know about the bomb this tick. */
export const bombMatchInput = (state: BombState | null): 'planted' | 'defused' | null =>
  state?.status === 'planted' ? 'planted' : state?.status === 'defused' ? 'defused' : null;
