import { describe, expect, it } from 'vitest';
import {
  CONTROL_ACTIONS,
  DEFAULT_KEY_BINDINGS,
  DEFAULT_MOUSE_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  DEFAULT_MATCH_RULES,
  DEFAULT_USER_SETTINGS,
  TARGET_ROUNDS_RULES,
  TEAMS,
  jumpVelocityFor,
  otherTeam,
  parseUserSettings,
  roundsToWin,
  validateMatchRules,
} from '../src/index.ts';

describe('default configuration sanity', () => {
  it('movement speeds are ordered crouch < walk < run', () => {
    const m = DEFAULT_MOVEMENT_CONFIG;
    expect(m.crouchSpeed).toBeLessThan(m.walkSpeed);
    expect(m.walkSpeed).toBeLessThan(m.runSpeed);
  });

  it('character shape is consistent', () => {
    const c = DEFAULT_PHYSICS_CONFIG.character;
    expect(c.crouchingHeight).toBeGreaterThan(2 * c.radius);
    expect(c.standingHeight).toBeGreaterThan(c.crouchingHeight);
    expect(c.standingEyeHeight).toBeLessThan(c.standingHeight);
    expect(c.crouchingEyeHeight).toBeLessThan(c.crouchingHeight);
    expect(c.autostepMaxHeight).toBeLessThan(DEFAULT_MOVEMENT_CONFIG.jumpHeight);
  });

  it('jump velocity reaches the configured height', () => {
    const g = DEFAULT_PHYSICS_CONFIG.gravity;
    const v = jumpVelocityFor(DEFAULT_MOVEMENT_CONFIG.jumpHeight, g);
    expect((v * v) / (2 * g)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.jumpHeight);
  });

  it('every control action has at least one key and no key is bound twice', () => {
    const seen = new Set<string>();
    for (const action of CONTROL_ACTIONS) {
      const keys = DEFAULT_KEY_BINDINGS[action];
      expect(keys.length).toBeGreaterThan(0);
      for (const key of keys) {
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    }
  });

  it('default sensitivity lies within limits', () => {
    const m = DEFAULT_MOUSE_CONFIG;
    expect(m.defaultSensitivity).toBeGreaterThanOrEqual(m.minSensitivity);
    expect(m.defaultSensitivity).toBeLessThanOrEqual(m.maxSensitivity);
    expect(m.pitchLimitDeg).toBeLessThan(90);
  });
});

describe('parseUserSettings', () => {
  it('returns defaults for garbage', () => {
    expect(parseUserSettings(null)).toEqual(DEFAULT_USER_SETTINGS);
    expect(parseUserSettings('x')).toEqual(DEFAULT_USER_SETTINGS);
    expect(parseUserSettings(42)).toEqual(DEFAULT_USER_SETTINGS);
  });

  it('keeps valid fields and replaces invalid ones independently', () => {
    expect(parseUserSettings({ mouseSensitivity: 2.5, invertY: 'yes' })).toEqual({
      mouseSensitivity: 2.5,
      invertY: false,
      trainingPrimary: 'lochin_ar7',
    });
    expect(parseUserSettings({ mouseSensitivity: 999, invertY: true })).toEqual({
      mouseSensitivity: DEFAULT_USER_SETTINGS.mouseSensitivity,
      invertY: true,
      trainingPrimary: 'lochin_ar7',
    });
    expect(parseUserSettings({ mouseSensitivity: Number.NaN, invertY: true }).mouseSensitivity).toBe(
      DEFAULT_USER_SETTINGS.mouseSensitivity,
    );
  });

  it('does not let extra keys through', () => {
    const parsed = parseUserSettings({ mouseSensitivity: 1, invertY: false, __proto__: { evil: true }, extra: 1 });
    expect(Object.keys(parsed).sort()).toEqual(['invertY', 'mouseSensitivity', 'trainingPrimary']);
    expect(parseUserSettings({ trainingPrimary: 'burgut_sr1' }).trainingPrimary).toBe('burgut_sr1');
    expect(parseUserSettings({ trainingPrimary: 'tig_knife' }).trainingPrimary).toBe('lochin_ar7'); // not a primary
  });
});

describe('match rules (D-017, D-034)', () => {
  it('the default and the target-rounds rules are valid; 8 of 15 rounds take the match', () => {
    expect(validateMatchRules(DEFAULT_MATCH_RULES)).toEqual([]);
    expect(validateMatchRules(TARGET_ROUNDS_RULES)).toEqual([]);
    expect(roundsToWin(DEFAULT_MATCH_RULES)).toBe(8);
    expect(roundsToWin({ ...DEFAULT_MATCH_RULES, maxRounds: 30 })).toBe(16);
    expect(TARGET_ROUNDS_RULES.swapSides).toBe(false);
    expect(DEFAULT_MATCH_RULES.bombSeconds).toBeGreaterThan(DEFAULT_MATCH_RULES.freezeSeconds);
  });

  it('rejects broken timings and formats', () => {
    const bad = validateMatchRules({
      ...DEFAULT_MATCH_RULES,
      freezeSeconds: 0,
      roundSeconds: Number.NaN,
      maxRounds: 2.5,
      halftimeAfterRound: 15,
      bombSeconds: -1,
    });
    expect(bad).toEqual(
      expect.arrayContaining([
        'freezeSeconds must be > 0',
        'roundSeconds must be > 0',
        'bombSeconds must be > 0',
        'maxRounds must be a positive integer',
        'halftimeAfterRound must be an integer from 1 to maxRounds - 1',
      ]),
    );
  });

  it('teams: attackers and defenders, each the other of the other', () => {
    expect(TEAMS).toEqual(['attack', 'defense']);
    expect(otherTeam('attack')).toBe('defense');
    expect(otherTeam('defense')).toBe('attack');
  });
});
