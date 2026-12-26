import { describe, expect, it } from 'vitest';
import {
  BUY_CATEGORIES,
  BUY_CATEGORY_IDS,
  BUY_MENU,
  CONTROL_ACTIONS,
  WEAPON_IDS,
  buyCategoryItems,
  validateBuyCategories,
  DEFAULT_AUDIO_CONFIG,
  SURFACE_SOUNDS,
  WEAPON_SOUNDS,
  bombBeepPeriod,
  isFirearm,
  validateAudioConfig,
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_ECONOMY_CONFIG,
  ROUNDS_START_LOADOUT,
  WEAPONS,
  isEquipmentId,
  validateBuyMenu,
  validateEconomyConfig,
  DEFAULT_KEY_BINDINGS,
  DEFAULT_MAP_RULES,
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
  validateMapRules,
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
      volume: DEFAULT_AUDIO_CONFIG.defaultVolume,
    });
    expect(parseUserSettings({ mouseSensitivity: 999, invertY: true })).toEqual({
      mouseSensitivity: DEFAULT_USER_SETTINGS.mouseSensitivity,
      invertY: true,
      trainingPrimary: 'lochin_ar7',
      volume: DEFAULT_AUDIO_CONFIG.defaultVolume,
    });
    expect(parseUserSettings({ mouseSensitivity: Number.NaN, invertY: true }).mouseSensitivity).toBe(
      DEFAULT_USER_SETTINGS.mouseSensitivity,
    );
  });

  it('does not let extra keys through', () => {
    const parsed = parseUserSettings({ mouseSensitivity: 1, invertY: false, __proto__: { evil: true }, extra: 1 });
    expect(Object.keys(parsed).sort()).toEqual(['invertY', 'mouseSensitivity', 'trainingPrimary', 'volume']);
    expect(parseUserSettings({ trainingPrimary: 'burgut_sr1' }).trainingPrimary).toBe('burgut_sr1');
    expect(parseUserSettings({ trainingPrimary: 'tig_knife' }).trainingPrimary).toBe('lochin_ar7'); // not a primary
  });

  it('volume: 0–1 kept (0 is silence), anything else falls back to the default (TASK 016)', () => {
    expect(parseUserSettings({ volume: 0 }).volume).toBe(0);
    expect(parseUserSettings({ volume: 0.35 }).volume).toBe(0.35);
    expect(parseUserSettings({ volume: 1 }).volume).toBe(1);
    for (const bad of [-0.1, 1.5, Number.NaN, Infinity, '0.5', null]) {
      expect(parseUserSettings({ volume: bad, invertY: true })).toMatchObject({ volume: DEFAULT_AUDIO_CONFIG.defaultVolume, invertY: true });
    }
  });
});

describe('audio (TASK 016, D-041)', () => {
  it('the default audio config is valid; every gun has a report, nothing else does', () => {
    expect(validateAudioConfig(DEFAULT_AUDIO_CONFIG)).toEqual([]);
    for (const w of Object.values(WEAPONS)) expect(WEAPON_SOUNDS[w.id] !== null, w.id).toBe(isFirearm(w));
    expect(Object.keys(SURFACE_SOUNDS).sort()).toEqual(['concrete', 'metal', 'sand', 'wood']);
  });

  it('the sniper is the loudest, longest report and the pistol the shortest', () => {
    const [rifle, sniper, pistol] = [WEAPON_SOUNDS.lochin_ar7!, WEAPON_SOUNDS.burgut_sr1!, WEAPON_SOUNDS.qalqon_p9!];
    expect(sniper.volume).toBeGreaterThan(rifle.volume);
    expect(rifle.volume).toBeGreaterThan(pistol.volume);
    expect(sniper.tailSeconds).toBeGreaterThan(rifle.tailSeconds);
    expect(pistol.crackSeconds).toBeLessThan(rifle.crackSeconds);
  });

  it('bomb beeps: slow right after the plant, faster and faster, fastest at the end, clamped outside the fuse', () => {
    const { slowSeconds, fastSeconds } = DEFAULT_AUDIO_CONFIG.bombBeep;
    expect(bombBeepPeriod(40, 40)).toBeCloseTo(slowSeconds, 9);
    expect(bombBeepPeriod(0, 40)).toBeCloseTo(fastSeconds, 9);
    expect(bombBeepPeriod(20, 40)).toBeCloseTo((slowSeconds + fastSeconds) / 2, 9);
    expect(bombBeepPeriod(-3, 40)).toBeCloseTo(fastSeconds, 9);
    expect(bombBeepPeriod(99, 40)).toBeCloseTo(slowSeconds, 9);
    let last = Infinity;
    for (let left = 40; left >= 0; left -= 2.5) {
      const p = bombBeepPeriod(left, 40);
      expect(p).toBeLessThan(last);
      last = p;
    }
  });

  it('rejects broken audio settings', () => {
    const bad = {
      ...DEFAULT_AUDIO_CONFIG,
      defaultVolume: 1.2,
      menuVolumeScale: -0.5,
      maxVoices: 0,
      maxDistance: 1,
      bombBeep: { slowSeconds: 0.1, fastSeconds: 0.2 },
    };
    expect(validateAudioConfig(bad)).toEqual([
      'defaultVolume must be within 0–1',
      'menuVolumeScale must be within 0–1',
      'maxVoices must be a whole number ≥ 1',
      'distances: 0 < refDistance < maxDistance',
      'bombBeep: 0 < fastSeconds ≤ slowSeconds',
    ]);
    const loud = { ...WEAPON_SOUNDS, qalqon_p9: { ...WEAPON_SOUNDS.qalqon_p9!, volume: 2 } };
    expect(validateAudioConfig(DEFAULT_AUDIO_CONFIG, loud)).toEqual(['qalqon_p9: shot sound needs positive pitches and times, volume 0–1']);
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
    expect(DEFAULT_MATCH_RULES.buyTimeSeconds).toBeLessThan(DEFAULT_MATCH_RULES.roundSeconds);
    expect(validateMatchRules({ ...DEFAULT_MATCH_RULES, buyTimeSeconds: DEFAULT_MATCH_RULES.roundSeconds + 1 })).toEqual([
      'buyTimeSeconds must not be longer than roundSeconds',
    ]);
  });

  it('rejects broken timings and formats', () => {
    const bad = validateMatchRules({
      ...DEFAULT_MATCH_RULES,
      freezeSeconds: 0,
      roundSeconds: Number.NaN,
      maxRounds: 2.5,
      halftimeAfterRound: 15,
      bombSeconds: -1,
      buyTimeSeconds: 0,
    });
    expect(bad).toEqual(
      expect.arrayContaining([
        'freezeSeconds must be > 0',
        'roundSeconds must be > 0',
        'bombSeconds must be > 0',
        'buyTimeSeconds must be > 0',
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

describe('economy (D-037)', () => {
  it('the default economy is valid: start money below the cap, a win pays more than a first loss', () => {
    const e = DEFAULT_ECONOMY_CONFIG;
    expect(validateEconomyConfig(e)).toEqual([]);
    const maxLoss = e.lossReward + e.lossStreakStep * e.lossStreakMaxSteps + e.plantedLossBonus;
    for (const win of Object.values(e.winReward)) expect(win).toBeGreaterThan(e.lossReward);
    expect(maxLoss).toBeLessThan(e.maxMoney);
    // A pistol round win buys a rifle; a single loss does not.
    expect(e.startMoney + e.winReward.elimination).toBeGreaterThanOrEqual(WEAPONS.lochin_ar7.price);
    expect(e.startMoney - WEAPONS.qalqon_p9.price + e.lossReward).toBeLessThan(WEAPONS.lochin_ar7.price);
    expect(e.killReward.bomb).toBe(0);
  });

  it('rejects negative or fractional amounts and a start above the cap', () => {
    const bad = validateEconomyConfig({
      ...DEFAULT_ECONOMY_CONFIG,
      startMoney: 20_000,
      lossReward: -1,
      killReward: { ...DEFAULT_ECONOMY_CONFIG.killReward, knife: 1.5 },
      winReward: { ...DEFAULT_ECONOMY_CONFIG.winReward, defuse: Number.NaN },
    });
    expect(bad).toEqual(
      expect.arrayContaining([
        'startMoney must not exceed maxMoney',
        'lossReward must be a whole amount >= 0',
        'killReward.knife must be a whole amount >= 0',
        'winReward.defuse must be a whole amount >= 0',
      ]),
    );
  });

  it('the buy menu: known items, each with a number key and a price; armor is not in it yet', () => {
    expect(validateBuyMenu(BUY_MENU)).toEqual([]);
    for (const item of BUY_MENU) {
      expect(isEquipmentId(item)).toBe(false);
      if (!isEquipmentId(item)) expect(WEAPONS[item].price).toBeGreaterThan(0);
    }
    expect(validateBuyMenu([])).toEqual(['the buy menu is empty']);
    expect(validateBuyMenu(['lochin_ar7', 'lochin_ar7'])).toEqual(['the buy menu repeats an item']);
    expect(validateBuyMenu(['lochin_ar7', 'burgut_sr1', 'qalqon_p9', 'guldurak_he', 'chaqin_fb', 'tuman_sg'])).toEqual([
      'the buy menu has more items than number keys (5)',
    ]);
    expect(validateBuyMenu(['bazooka' as never])).toEqual(['unknown buy item "bazooka"']);
    expect(DEFAULT_ECONOMY_CONFIG.equipmentPrice.vest).toBeGreaterThan(0);
    expect(DEFAULT_COMBAT_CONFIG.maxArmor).toBeGreaterThan(0);
  });

  it('the buy menu by category (D-042): every gun for sale in one place, at most 5 per side in each category', () => {
    expect(validateBuyCategories(BUY_CATEGORIES)).toEqual([]);
    expect(BUY_CATEGORIES.map((c) => c.id)).toEqual([...BUY_CATEGORY_IDS]);
    const listed = BUY_CATEGORIES.flatMap((c) => c.items);
    const forSale = WEAPON_IDS.filter((id) => WEAPONS[id].price > 0);
    expect([...listed].sort()).toEqual([...forSale].sort()); // armor and the kit wait for Phase 5
    const rifles = BUY_CATEGORIES.find((c) => c.id === 'rifles')!;
    expect(buyCategoryItems(rifles, 'attack')).toEqual(['lochin_ar7', 'kalxat_sr2', 'burgut_sr1']);
    expect(buyCategoryItems(rifles, 'defense')).toEqual(['sunqor_m4', 'kalxat_sr2', 'burgut_sr1']);
    // The same key buys each side's own rifle.
    expect(buyCategoryItems(rifles, 'attack').indexOf('lochin_ar7')).toBe(buyCategoryItems(rifles, 'defense').indexOf('sunqor_m4'));
    for (const c of BUY_CATEGORIES) for (const item of c.items) if (!isEquipmentId(item)) expect(WEAPONS[item].kind).not.toBe('bomb');
  });

  it('the categorised menu validator reports mistakes', () => {
    const six = ['qalqon_p9', 'uchqun_p3', 'bars_d50', 'tofon_d12', 'ajdar_mg1', 'shamol_s5'] as const;
    expect(validateBuyCategories([])).toEqual(['the buy menu has no categories']);
    expect(validateBuyCategories([{ id: 'pistols', items: six }])).toEqual([
      'category "pistols" has more items for attack than number keys (5)',
      'category "pistols" has more items for defense than number keys (5)',
    ]);
    expect(
      validateBuyCategories([
        { id: 'pistols', items: ['qalqon_p9', 'bazooka' as never, 'tig_knife'] },
        { id: 'pistols', items: ['qalqon_p9'] },
        { id: 'rifles', items: ['lochin_ar7'] },
      ]),
    ).toEqual([
      'the buy menu repeats a category',
      'unknown buy item "bazooka"',
      '"tig_knife" has no price',
      '"qalqon_p9" is in the buy menu twice',
      'category "rifles" is empty for defense',
    ]);
    const tooMany = Array.from({ length: 6 }, () => ({ id: 'heavy' as const, items: ['tofon_d12'] as const }));
    expect(validateBuyCategories(tooMany)).toContain('the buy menu has more categories than number keys (5)');
  });

  it('kill rewards for the new kinds of gun (D-042): close range pays more than the rifle', () => {
    const k = DEFAULT_ECONOMY_CONFIG.killReward;
    expect(k.smg).toBeGreaterThan(k.rifle);
    expect(k.shotgun).toBeGreaterThan(k.smg);
    expect(k.machinegun).toBeGreaterThan(0);
    expect(validateEconomyConfig(DEFAULT_ECONOMY_CONFIG)).toEqual([]);
  });

  it('rounds start with the pistol and the knife; B opens the buy menu, Tab holds the scoreboard', () => {
    expect(ROUNDS_START_LOADOUT.map((id) => WEAPONS[id].slot)).toEqual([2, 3]);
    expect(DEFAULT_KEY_BINDINGS.buyMenu).toEqual(['KeyB']);
    expect(DEFAULT_KEY_BINDINGS.scoreboard).toEqual(['Tab']);
  });
});

describe('map rules (D-038, BR-026)', () => {
  it('the defaults fit the capsule: a jumped obstacle is above the autostep, spawns keep two capsules apart', () => {
    const c = DEFAULT_PHYSICS_CONFIG.character;
    expect(validateMapRules(DEFAULT_MAP_RULES, c)).toEqual([]);
    expect(DEFAULT_MAP_RULES.minObstacleHeight).toBeLessThan(DEFAULT_MOVEMENT_CONFIG.jumpHeight);
  });

  it('reports rules that would let a ledge rock the capsule or spawns overlap', () => {
    const c = DEFAULT_PHYSICS_CONFIG.character;
    expect(
      validateMapRules({ minObstacleHeight: c.autostepMaxHeight, minSpawnSpacing: 2 * c.radius - 0.01, contactTolerance: 0 }, c),
    ).toEqual([
      'minObstacleHeight must be above the autostep height',
      'minSpawnSpacing must keep two capsules apart',
      'contactTolerance must be positive and below the autostep height',
    ]);
  });
});
