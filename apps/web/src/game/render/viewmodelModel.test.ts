import { describe, expect, it } from 'vitest';
import { DEFAULT_RENDER_CONFIG, WEAPONS } from '@tactical/shared';
import {
  KNIFE_SLASH_SECONDS,
  KNIFE_STAB_SECONDS,
  VIEWMODELS,
  VIEWMODEL_FOR_CATEGORY,
  viewmodelPose,
  type ViewmodelAnimationInput,
} from './viewmodelModel';

const config = {
  bobAmplitude: DEFAULT_RENDER_CONFIG.viewmodelBobAmplitude,
  bobPerMeter: DEFAULT_RENDER_CONFIG.viewmodelBobPerMeter,
  muzzleFlashSeconds: DEFAULT_RENDER_CONFIG.muzzleFlashSeconds,
};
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
  it('every weapon category has a model; firearms have a muzzle, the knife does not', () => {
    for (const w of Object.values(WEAPONS)) {
      const model = VIEWMODELS[VIEWMODEL_FOR_CATEGORY[w.category]];
      expect(model.parts.length, w.id).toBeGreaterThan(3);
      expect(model.muzzle === null, w.id).toBe(w.kind === 'melee');
    }
  });

  it('every part has a positive size and sits in front of the camera (no clipping through the near plane)', () => {
    for (const [kind, model] of Object.entries(VIEWMODELS)) {
      for (const part of model.parts) {
        expect(part.size.every((v) => v > 0), `${kind}/${part.name}`).toBe(true);
        expect(model.offset[2] + part.center[2] - part.size[2] / 2, `${kind}/${part.name}`).toBeLessThan(0.3);
      }
      expect(model.offset[2]).toBeLessThan(0);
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

  it('the view recoil tilts the model up', () => {
    expect(pose('sniper', { recoilPitch: 0.03 }).pitch).toBeCloseTo(0.018);
  });
});
