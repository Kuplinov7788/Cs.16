import { describe, expect, it } from 'vitest';
import { DEFAULT_RENDER_CONFIG, WEAPONS, WEAPON_IDS } from '@tactical/shared';
import {
  GRENADE_THROW_SECONDS,
  KNIFE_SLASH_SECONDS,
  KNIFE_STAB_SECONDS,
  VIEWMODELS,
  VIEWMODEL_FOR_WEAPON,
  viewmodelPose,
  type ViewmodelAnimationInput,
} from './viewmodelModel';

const config = {
  bobAmplitude: DEFAULT_RENDER_CONFIG.viewmodelBobAmplitude,
  bobPerMeter: DEFAULT_RENDER_CONFIG.viewmodelBobPerMeter,
  muzzleFlashSeconds: DEFAULT_RENDER_CONFIG.muzzleFlashSeconds,
};
/** Closest a part's back face may come to the viewmodel camera, m. */
const MIN_PART_DISTANCE = 0.1;
const rest: ViewmodelAnimationInput = {
  deploy: 1,
  reload: null,
  attackAge: Number.POSITIVE_INFINITY,
  heavyAttack: false,
  recoilPitch: 0,
  walkDistance: 0,
  speedRatio: 0,
  grounded: true,
};

describe('viewmodel models (TASK 008)', () => {
  it('every weapon has a model; only firearms have a muzzle', () => {
    for (const w of Object.values(WEAPONS)) {
      const model = VIEWMODELS[VIEWMODEL_FOR_WEAPON[w.id]];
      expect(model.parts.length, w.id).toBeGreaterThan(3);
      expect(model.muzzle !== null, w.id).toBe(w.kind === 'firearm');
    }
  });

  it('every firearm has its own model (D-042), grenades share one, and no model is left unused', () => {
    const firearms = WEAPON_IDS.filter((id) => WEAPONS[id].kind === 'firearm');
    expect(new Set(firearms.map((id) => VIEWMODEL_FOR_WEAPON[id])).size).toBe(firearms.length);
    const grenades = WEAPON_IDS.filter((id) => WEAPONS[id].kind === 'grenade');
    expect(new Set(grenades.map((id) => VIEWMODEL_FOR_WEAPON[id]))).toEqual(new Set(['grenade']));
    expect(new Set(WEAPON_IDS.map((id) => VIEWMODEL_FOR_WEAPON[id]))).toEqual(new Set(Object.keys(VIEWMODELS)));
  });

  it('the muzzle flash sits just in front of the barrel: nothing of the gun sticks out past it', () => {
    for (const [kind, model] of Object.entries(VIEWMODELS)) {
      if (!model.muzzle) continue;
      const front = Math.min(...model.parts.map((p) => p.center[2] - p.size[2] / 2));
      expect(model.muzzle[2], kind).toBeLessThanOrEqual(front + 1e-9);
      expect(model.muzzle[2], kind).toBeGreaterThan(front - 0.03);
    }
  });

  it('every part is at least 10 cm in front of the camera: nothing grows huge or cuts through the near plane', () => {
    for (const [kind, model] of Object.entries(VIEWMODELS)) {
      for (const part of model.parts) {
        expect(part.size.every((v) => v > 0), `${kind}/${part.name}`).toBe(true);
        const backFace = model.offset[2] + part.center[2] + part.size[2] / 2;
        expect(backFace, `${kind}/${part.name}`).toBeLessThanOrEqual(-MIN_PART_DISTANCE);
      }
    }
  });

  it('the weapon sits in the lower right quarter of the view and its front reaches towards the centre', () => {
    const tanHalf = Math.tan(((DEFAULT_RENDER_CONFIG.viewmodelFovDeg / 2) * Math.PI) / 180);
    const aspect = 16 / 9;
    for (const [kind, model] of Object.entries(VIEWMODELS)) {
      const [x, y, z] = model.offset;
      const ndcX = x / (-z * tanHalf * aspect);
      const ndcY = y / (-z * tanHalf);
      expect(ndcX, kind).toBeGreaterThan(0.1);
      expect(ndcX, kind).toBeLessThan(0.5);
      expect(ndcY, kind).toBeLessThan(-0.25);
      expect(ndcY, kind).toBeGreaterThan(-0.75);
    }
  });
});

describe('viewmodelPose', () => {
  const pose = (kind: keyof typeof VIEWMODELS, o: Partial<ViewmodelAnimationInput>) => ({
    ...viewmodelPose(kind, { ...rest, ...o }, config),
  });

  it('at rest the model is in its rest pose without a flash', () => {
    expect(pose('rifle', {})).toEqual({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, flash: false });
  });

  it('drawing raises the model from below, smoothly to rest', () => {
    const start = pose('rifle', { deploy: 0 });
    const half = pose('rifle', { deploy: 0.5 });
    expect(start.y).toBeLessThan(half.y);
    expect(half.y).toBeLessThan(0);
    expect(pose('rifle', { deploy: 1 }).y).toBe(0);
  });

  it('reloading dips the model mid-way and returns at the end', () => {
    expect(pose('rifle', { reload: 0.5 }).y).toBeLessThan(-0.05);
    expect(pose('rifle', { reload: 0.5 }).roll).toBeGreaterThan(0.3);
    expect(Math.abs(pose('rifle', { reload: 1 }).y)).toBeLessThan(1e-9);
  });

  it('a shot kicks the model back and flashes briefly; the kick decays', () => {
    const shot = pose('rifle', { attackAge: 0 });
    expect(shot.z).toBeGreaterThan(0.03);
    expect(shot.flash).toBe(true);
    const later = pose('rifle', { attackAge: 0.3 });
    expect(later.z).toBeLessThan(0.001);
    expect(later.flash).toBe(false);
    expect(pose('rifle', { attackAge: config.muzzleFlashSeconds + 0.001 }).flash).toBe(false);
  });

  it('the knife slashes sideways, stabs forward, never flashes, and is back at rest after the swing', () => {
    const slash = pose('knife', { attackAge: KNIFE_SLASH_SECONDS / 2 });
    expect(slash.yaw).toBeGreaterThan(0.9);
    expect(slash.flash).toBe(false);
    const stab = pose('knife', { attackAge: KNIFE_STAB_SECONDS / 2, heavyAttack: true });
    expect(stab.z).toBeLessThan(-0.15);
    expect(stab.yaw).toBe(0);
    expect(pose('knife', { attackAge: KNIFE_STAB_SECONDS + 0.01, heavyAttack: true })).toEqual(pose('knife', {}));
  });

  it('walking bobs the model with the speed; standing still does not', () => {
    const still = pose('rifle', { walkDistance: 0.45, speedRatio: 0 });
    expect(still.x).toBe(0);
    const walking = pose('rifle', { walkDistance: 0.45, speedRatio: 1 });
    expect(Math.abs(walking.x)).toBeGreaterThan(0);
    expect(Math.abs(walking.x)).toBeLessThanOrEqual(config.bobAmplitude);
    const airborne = pose('rifle', { walkDistance: 0.45, speedRatio: 1, grounded: false });
    expect(Math.abs(airborne.x)).toBeLessThan(Math.abs(walking.x));
  });

  it('a grenade throw swings forward (lob: underhand), then the next one rises back to rest', () => {
    const over = pose('grenade', { attackAge: GRENADE_THROW_SECONDS / 2 });
    expect(over.z).toBeLessThan(-0.2);
    expect(over.y).toBeGreaterThan(0);
    expect(over.flash).toBe(false);
    expect(pose('grenade', { attackAge: GRENADE_THROW_SECONDS / 2, heavyAttack: true }).y).toBeLessThan(0);
    const rising = pose('grenade', { attackAge: GRENADE_THROW_SECONDS * 1.5 });
    expect(rising.y).toBeLessThan(0);
    expect(pose('grenade', { attackAge: GRENADE_THROW_SECONDS * 2 })).toEqual(pose('grenade', {}));
  });

  it('planting lowers the bomb and tilts it to the ground; without a plant it rests (D-035)', () => {
    const rest = pose('bomb', {});
    expect(pose('bomb', { plant: null })).toEqual(rest);
    const early = pose('bomb', { plant: 0.1 });
    const held = pose('bomb', { plant: 0.6 });
    expect(early.y).toBeLessThan(rest.y);
    expect(held.y).toBeLessThan(early.y);
    expect(held.pitch).toBeLessThan(-0.5);
    expect(held.flash).toBe(false);
    // Other models ignore the plant progress.
    expect(pose('rifle', { plant: 0.6 })).toEqual(pose('rifle', {}));
  });

  it('the view recoil tilts the model up', () => {
    expect(pose('sniper', { recoilPitch: 0.03 }).pitch).toBeCloseTo(0.018);
  });
});
