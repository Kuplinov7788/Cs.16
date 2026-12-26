/**
 * First-person weapon models (viewmodels): original low-poly designs built from boxes (D-009, D-030).
 * View space of the viewmodel camera: x right, y up, the barrel points towards -Z. Each model is merged
 * into one vertex-coloured mesh (one draw call).
 */
export interface ViewmodelPart {
  readonly name: string;
  readonly color: string;
  readonly size: readonly [number, number, number];
  readonly center: readonly [number, number, number];
}

export interface ViewmodelDefinition {
  readonly parts: readonly ViewmodelPart[];
  /** Where the model sits in front of the viewmodel camera (right, down, forward). */
  readonly offset: readonly [number, number, number];
  /** Muzzle position in model space (flash); null for melee weapons. */
  readonly muzzle: readonly [number, number, number] | null;
}

const STEEL = '#2f3337';
const STEEL_LIGHT = '#5a6168';
const WOOD = '#7a4b2a';
const OLIVE = '#4f5634';
const POLYMER = '#25282b';
const GLOVE = '#3a3128';
const SLEEVE = '#5e5a3c';
const BLADE = '#b9bec4';
const LENS = '#1c3a4a';
const CHARGE = '#3d4030';
const STRAP = '#2a2620';
const DISPLAY = '#6fae5a';
const WIRE = '#a8322b';

/** Gloved hands and sleeves: shared by every model (left hand position differs per weapon). */
const arms = (leftHandZ: number, leftHandY = -0.03): ViewmodelPart[] => [
  { name: 'hand-r', color: GLOVE, size: [0.07, 0.07, 0.09], center: [0.005, -0.09, 0.11] },
  { name: 'sleeve-r', color: SLEEVE, size: [0.085, 0.085, 0.36], center: [0.04, -0.15, 0.33] },
  { name: 'hand-l', color: GLOVE, size: [0.07, 0.06, 0.09], center: [-0.02, leftHandY, leftHandZ] },
  { name: 'sleeve-l', color: SLEEVE, size: [0.085, 0.085, 0.36], center: [-0.1, leftHandY - 0.07, leftHandZ + 0.2] },
];

export const VIEWMODELS = {
  /** Lochin AR-7: steel receiver, wooden furniture, straight magazine. */
  rifle: {
    offset: [0.16, -0.17, -0.64],
    muzzle: [0, 0.015, -0.5],
    parts: [
      { name: 'receiver', color: STEEL, size: [0.06, 0.08, 0.32], center: [0, 0, 0] },
      { name: 'barrel', color: STEEL, size: [0.025, 0.025, 0.22], center: [0, 0.015, -0.38] },
      { name: 'handguard', color: WOOD, size: [0.058, 0.058, 0.18], center: [0, 0.005, -0.24] },
      { name: 'front-sight', color: STEEL, size: [0.012, 0.045, 0.012], center: [0, 0.05, -0.44] },
      { name: 'rear-sight', color: STEEL, size: [0.03, 0.02, 0.03], center: [0, 0.05, 0.08] },
      { name: 'magazine', color: STEEL_LIGHT, size: [0.045, 0.15, 0.07], center: [0, -0.11, -0.07] },
      { name: 'grip', color: WOOD, size: [0.04, 0.1, 0.05], center: [0, -0.08, 0.09] },
      { name: 'stock', color: WOOD, size: [0.05, 0.085, 0.22], center: [0, -0.025, 0.27] },
      ...arms(-0.22),
    ],
  },
  /** Qalqon P-9: compact polymer frame, steel slide. */
  pistol: {
    offset: [0.15, -0.15, -0.52],
    muzzle: [0, 0.03, -0.2],
    parts: [
      { name: 'slide', color: STEEL, size: [0.035, 0.04, 0.19], center: [0, 0.03, -0.09] },
      { name: 'frame', color: POLYMER, size: [0.034, 0.03, 0.15], center: [0, -0.005, -0.08] },
      { name: 'grip', color: POLYMER, size: [0.034, 0.11, 0.05], center: [0, -0.07, 0.0] },
      { name: 'sight', color: STEEL_LIGHT, size: [0.01, 0.015, 0.01], center: [0, 0.057, -0.17] },
      { name: 'trigger-guard', color: POLYMER, size: [0.012, 0.03, 0.05], center: [0, -0.035, -0.05] },
      { name: 'hand-r', color: GLOVE, size: [0.07, 0.08, 0.08], center: [0.005, -0.075, 0.02] },
      { name: 'sleeve-r', color: SLEEVE, size: [0.085, 0.085, 0.34], center: [0.03, -0.14, 0.22] },
      { name: 'hand-l', color: GLOVE, size: [0.06, 0.07, 0.08], center: [-0.045, -0.08, 0.025] },
      { name: 'sleeve-l', color: SLEEVE, size: [0.085, 0.085, 0.34], center: [-0.12, -0.15, 0.22] },
    ],
  },
  /** Burgut SR-1: olive bolt-action with a long barrel and a scope tube. */
  sniper: {
    offset: [0.17, -0.18, -0.68],
    muzzle: [0, 0.01, -0.66],
    parts: [
      { name: 'receiver', color: OLIVE, size: [0.06, 0.075, 0.36], center: [0, 0, 0] },
      { name: 'barrel', color: STEEL, size: [0.024, 0.024, 0.34], center: [0, 0.01, -0.48] },
      { name: 'forend', color: OLIVE, size: [0.055, 0.05, 0.16], center: [0, -0.01, -0.25] },
      { name: 'scope', color: STEEL, size: [0.04, 0.04, 0.26], center: [0, 0.075, -0.02] },
      { name: 'scope-lens', color: LENS, size: [0.042, 0.042, 0.01], center: [0, 0.075, -0.155] },
      { name: 'scope-mount', color: STEEL_LIGHT, size: [0.02, 0.03, 0.12], center: [0, 0.045, -0.02] },
      { name: 'bolt', color: STEEL_LIGHT, size: [0.03, 0.015, 0.015], center: [0.04, 0.02, 0.1] },
      { name: 'magazine', color: STEEL, size: [0.04, 0.06, 0.07], center: [0, -0.065, -0.03] },
      { name: 'grip', color: OLIVE, size: [0.04, 0.1, 0.05], center: [0, -0.08, 0.11] },
      { name: 'stock', color: OLIVE, size: [0.05, 0.1, 0.24], center: [0, -0.03, 0.3] },
      ...arms(-0.25, -0.04),
    ],
  },
  /** Tig': straight single-edged blade, dark handle with a steel guard. */
  knife: {
    offset: [0.17, -0.16, -0.52],
    muzzle: null,
    parts: [
      { name: 'blade', color: BLADE, size: [0.008, 0.035, 0.19], center: [0, 0.01, -0.15] },
      { name: 'blade-tip', color: BLADE, size: [0.008, 0.018, 0.04], center: [0, 0.0, -0.265] },
      { name: 'guard', color: STEEL, size: [0.02, 0.06, 0.015], center: [0, 0.005, -0.05] },
      { name: 'handle', color: POLYMER, size: [0.03, 0.035, 0.11], center: [0, 0.0, 0.01] },
      { name: 'hand-r', color: GLOVE, size: [0.07, 0.07, 0.09], center: [0.005, -0.01, 0.02] },
      { name: 'sleeve-r', color: SLEEVE, size: [0.085, 0.085, 0.28], center: [0.04, -0.07, 0.2] },
    ],
  },
  /** Hand grenade (every type): olive canister, steel fuse cap and lever. */
  grenade: {
    offset: [0.17, -0.15, -0.5],
    muzzle: null,
    parts: [
      { name: 'body', color: OLIVE, size: [0.065, 0.09, 0.065], center: [0, 0.03, -0.02] },
      { name: 'band', color: STEEL_LIGHT, size: [0.068, 0.012, 0.068], center: [0, 0.05, -0.02] },
      { name: 'cap', color: STEEL, size: [0.035, 0.03, 0.035], center: [0, 0.09, -0.02] },
      { name: 'lever', color: STEEL_LIGHT, size: [0.012, 0.09, 0.02], center: [0.038, 0.05, -0.02] },
      { name: 'hand-r', color: GLOVE, size: [0.075, 0.07, 0.09], center: [0.01, -0.03, 0.02] },
      { name: 'sleeve-r', color: SLEEVE, size: [0.085, 0.085, 0.28], center: [0.04, -0.09, 0.2] },
    ],
  },
  /** Zilzila Z-1: a strapped charge with a keypad and a small green display, held in both hands (D-035). */
  bomb: {
    offset: [0.14, -0.19, -0.5],
    muzzle: null,
    parts: [
      { name: 'body', color: CHARGE, size: [0.2, 0.075, 0.13], center: [0, 0, -0.02] },
      { name: 'strap-l', color: STRAP, size: [0.014, 0.08, 0.135], center: [-0.065, 0, -0.02] },
      { name: 'strap-r', color: STRAP, size: [0.014, 0.08, 0.135], center: [0.065, 0, -0.02] },
      { name: 'keypad', color: STEEL_LIGHT, size: [0.07, 0.01, 0.05], center: [0.025, 0.042, -0.01] },
      { name: 'display', color: DISPLAY, size: [0.06, 0.008, 0.022], center: [-0.045, 0.042, -0.045] },
      { name: 'wire', color: WIRE, size: [0.008, 0.008, 0.11], center: [-0.085, 0.035, -0.02] },
      { name: 'hand-r', color: GLOVE, size: [0.07, 0.07, 0.09], center: [0.09, -0.04, 0.03] },
      { name: 'sleeve-r', color: SLEEVE, size: [0.085, 0.085, 0.3], center: [0.11, -0.09, 0.2] },
      { name: 'hand-l', color: GLOVE, size: [0.07, 0.07, 0.09], center: [-0.09, -0.04, 0.03] },
      { name: 'sleeve-l', color: SLEEVE, size: [0.085, 0.085, 0.3], center: [-0.12, -0.09, 0.2] },
    ],
  },
} as const satisfies Record<string, ViewmodelDefinition>;

export type ViewmodelKind = keyof typeof VIEWMODELS;

/** Model for each weapon category. */
export const VIEWMODEL_FOR_CATEGORY = {
  rifle: 'rifle',
  pistol: 'pistol',
  sniper: 'sniper',
  // Until each weapon has its own model (TASK 017.4): the nearest existing one.
  smg: 'rifle',
  shotgun: 'rifle',
  machinegun: 'rifle',
  knife: 'knife',
  grenade: 'grenade',
  bomb: 'bomb',
} as const satisfies Record<string, ViewmodelKind>;

/** Inputs of the weapon model animation (a subset of the runtime's `ViewmodelState`). */
export interface ViewmodelAnimationInput {
  readonly deploy: number;
  readonly reload: number | null;
  readonly attackAge: number;
  readonly heavyAttack: boolean;
  readonly recoilPitch: number;
  readonly walkDistance: number;
  readonly speedRatio: number;
  readonly grounded: boolean;
  /** Bomb plant progress 0 → 1, or null / omitted while not planting. */
  readonly plant?: number | null;
}

export interface ViewmodelAnimationConfig {
  readonly bobAmplitude: number;
  readonly bobPerMeter: number;
  readonly muzzleFlashSeconds: number;
}

/** Offset from the model's rest pose (metres and radians, viewmodel camera space) and the muzzle flash. */
export interface ViewmodelPose {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
  roll: number;
  /** Muzzle flash visible this frame. */
  flash: boolean;
}

export const createViewmodelPose = (): ViewmodelPose => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, flash: false });

/** Knife swing durations, s: the slash sweeps sideways, the stab thrusts forward. */
export const KNIFE_SLASH_SECONDS = 0.28;
export const KNIFE_STAB_SECONDS = 0.45;
/** Grenade: the throwing swing, then a new one is raised over the same time again, s. */
export const GRENADE_THROW_SECONDS = 0.3;
/** Firearm kick decay time constant, s. */
const KICK_SECONDS = 0.06;

const easeOut = (t: number): number => 1 - (1 - t) ** 2;
const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

/**
 * Procedural animation of the first-person weapon model: draw (raises from below), reload (dips and tilts),
 * firearm kick (back and up, decaying), knife slash / stab, walking bob. Pure, so it is unit-tested.
 */
export const viewmodelPose = (
  kind: ViewmodelKind,
  s: ViewmodelAnimationInput,
  config: ViewmodelAnimationConfig,
  out: ViewmodelPose = createViewmodelPose(),
): ViewmodelPose => {
  out.x = 0;
  out.y = 0;
  out.z = 0;
  out.pitch = 0;
  out.yaw = 0;
  out.roll = 0;
  out.flash = false;

  const lowered = 1 - easeOut(clamp01(s.deploy));
  out.y -= 0.25 * lowered;
  out.pitch -= 0.7 * lowered;

  if (s.reload !== null) {
    const dip = Math.sin(Math.PI * clamp01(s.reload));
    out.y -= 0.1 * dip;
    out.pitch -= 0.3 * dip;
    out.roll += 0.55 * dip;
  }

  if (kind === 'grenade') {
    if (s.attackAge < GRENADE_THROW_SECONDS) {
      const swing = Math.sin(Math.PI * clamp01(s.attackAge / GRENADE_THROW_SECONDS));
      out.z -= 0.25 * swing; // the arm goes forward
      out.y += (s.heavyAttack ? -0.1 : 0.08) * swing; // lob: underhand
      out.pitch += (s.heavyAttack ? 0.3 : -0.4) * swing;
    } else if (s.attackAge < 2 * GRENADE_THROW_SECONDS) {
      const raised = easeOut((s.attackAge - GRENADE_THROW_SECONDS) / GRENADE_THROW_SECONDS);
      out.y -= 0.25 * (1 - raised); // the next grenade comes up from below
    }
  } else if (kind === 'bomb') {
    if (s.plant !== null && s.plant !== undefined) {
      // Lowered and tilted towards the ground over the first third, then the keypad is tapped (small nods).
      const down = easeOut(clamp01(s.plant * 3));
      out.y -= 0.12 * down;
      out.z -= 0.06 * down;
      out.pitch -= 0.55 * down;
      out.y -= 0.006 * down * Math.abs(Math.sin(s.plant * 30));
    }
  } else if (kind === 'knife') {
    const duration = s.heavyAttack ? KNIFE_STAB_SECONDS : KNIFE_SLASH_SECONDS;
    if (s.attackAge < duration) {
      const swing = Math.sin(Math.PI * clamp01(s.attackAge / duration));
      if (s.heavyAttack) {
        out.z -= 0.2 * swing;
        out.pitch -= 0.15 * swing;
      } else {
        out.x -= 0.16 * swing;
        out.yaw += 0.95 * swing;
        out.roll -= 0.6 * swing;
      }
    }
  } else if (Number.isFinite(s.attackAge)) {
    const kick = Math.exp(-s.attackAge / KICK_SECONDS);
    out.z += 0.04 * kick;
    out.pitch += 0.09 * kick;
    out.flash = s.attackAge < config.muzzleFlashSeconds;
  }
  out.pitch += 0.6 * s.recoilPitch;

  const amplitude = config.bobAmplitude * clamp01(s.speedRatio) * (s.grounded ? 1 : 0.3);
  const phase = 2 * Math.PI * s.walkDistance * config.bobPerMeter;
  out.x += amplitude * Math.sin(phase);
  out.y -= amplitude * Math.abs(Math.cos(phase));
  return out;
};
