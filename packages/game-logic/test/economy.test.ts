import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_ECONOMY_CONFIG,
  DEFAULT_MATCH_RULES,
  ROUNDS_START_LOADOUT,
  TRAINING_LOADOUT,
  WEAPONS,
  otherTeam,
  type BuyItemId,
  type MatchRulesConfig,
  type RoundEndReason,
  type Team,
} from '@tactical/shared';
import {
  NO_EQUIPMENT,
  TRAINING_GROUND,
  activeWeaponId,
  addMoney,
  buy,
  buyPrice,
  buyRefusal,
  buyTicksLeft,
  buyZoneAt,
  createMatchState,
  createWeaponsState,
  equipWeapon,
  killRewardFor,
  restockWeapons,
  roundPayout,
  stepMatch,
  ticksFor,
  validateMapDefinition,
  type BuyContext,
  type Loadout,
  type MatchState,
  type RoundResult,
  type Squad,
} from '../src/index.ts';

const DT = 1 / 64;
const E = DEFAULT_ECONOMY_CONFIG;
const RULES: MatchRulesConfig = { ...DEFAULT_MATCH_RULES, freezeSeconds: 1, roundSeconds: 10, buyTimeSeconds: 2 };

const result = (winner: Team, reason: RoundEndReason, winnerSquad: Squad = winner === 'attack' ? 0 : 1): RoundResult => ({
  round: 1,
  winner,
  winnerSquad,
  reason,
});

describe('money (D-037)', () => {
  it('never goes below 0 or above the cap', () => {
    expect(addMoney(1000, 250, E)).toBe(1250);
    expect(addMoney(E.maxMoney - 100, 3000, E)).toBe(E.maxMoney);
    expect(addMoney(100, -300, E)).toBe(0);
  });

  it('a kill pays by the kind of weapon; the bomb pays nothing', () => {
    expect(killRewardFor(WEAPONS.lochin_ar7, E)).toBe(E.killReward.rifle);
    expect(killRewardFor(WEAPONS.burgut_sr1, E)).toBe(E.killReward.sniper);
    expect(killRewardFor(WEAPONS.qalqon_p9, E)).toBe(E.killReward.pistol);
    expect(killRewardFor(WEAPONS.tig_knife, E)).toBe(E.killReward.knife);
    expect(killRewardFor(WEAPONS.guldurak_he, E)).toBe(E.killReward.grenade);
    expect(killRewardFor(WEAPONS.zilzila_z1, E)).toBe(0);
  });

  it('winners are paid by how they won and their loss streak ends', () => {
    for (const reason of ['elimination', 'time', 'detonation', 'defuse'] as const) {
      const winner: Team = reason === 'time' || reason === 'defuse' ? 'defense' : 'attack';
      const squad: Squad = winner === 'attack' ? 0 : 1;
      expect(roundPayout(result(winner, reason), squad, 3, false, E)).toEqual({ amount: E.winReward[reason], lossStreak: 0 });
    }
  });

  it('losers get more for every earlier loss in a row, up to lossStreakMaxSteps', () => {
    const paid: number[] = [];
    let streak = 0;
    for (let i = 0; i < E.lossStreakMaxSteps + 3; i++) {
      const p = roundPayout(result('defense', 'elimination'), 0, streak, false, E);
      paid.push(p.amount);
      streak = p.lossStreak;
    }
    expect(paid.slice(0, 3)).toEqual([E.lossReward, E.lossReward + E.lossStreakStep, E.lossReward + 2 * E.lossStreakStep]);
    const cap = E.lossReward + E.lossStreakStep * E.lossStreakMaxSteps;
    expect(paid.slice(-3)).toEqual([cap, cap, cap]);
    expect(streak).toBe(E.lossStreakMaxSteps + 3);
  });

  it('attackers who planted and still lost get the planted bonus; defenders never do', () => {
    // Squad 0 attacks: the defense defused the planted bomb.
    expect(roundPayout(result('defense', 'defuse'), 0, 0, true, E).amount).toBe(E.lossReward + E.plantedLossBonus);
    expect(roundPayout(result('defense', 'defuse'), 0, 0, false, E).amount).toBe(E.lossReward);
    // Squad 1 defends: the bomb went off.
    expect(roundPayout(result('attack', 'detonation'), 1, 0, true, E).amount).toBe(E.lossReward);
  });
});

describe('when and where buying is open (D-037)', () => {
  const advance = (m: MatchState, ticks: number): MatchState => {
    let s = m;
    for (let i = 0; i < ticks; i++) s = stepMatch(s, { alive: { attack: 1, defense: 1 } }, RULES, DT).state;
    return s;
  };

  it('the whole freeze time and buyTimeSeconds of the live round, one tick at a time', () => {
    const freeze = createMatchState(RULES, DT);
    const buyTicks = ticksFor(RULES.buyTimeSeconds, DT);
    expect(buyTicksLeft(freeze, RULES, DT)).toBe(ticksFor(RULES.freezeSeconds, DT) + buyTicks);
    const live = advance(freeze, ticksFor(RULES.freezeSeconds, DT));
    expect(live.phase).toBe('live');
    expect(buyTicksLeft(live, RULES, DT)).toBe(buyTicks);
    expect(buyTicksLeft(advance(live, 1), RULES, DT)).toBe(buyTicks - 1);
    expect(buyTicksLeft(advance(live, buyTicks - 1), RULES, DT)).toBe(1);
    expect(buyTicksLeft(advance(live, buyTicks), RULES, DT)).toBe(0);
    expect(buyTicksLeft(advance(live, buyTicks + 50), RULES, DT)).toBe(0);
  });

  it('closed with the bomb planted and between rounds', () => {
    const live = advance(createMatchState(RULES, DT), ticksFor(RULES.freezeSeconds, DT));
    const planted = stepMatch(live, { alive: { attack: 1, defense: 1 }, bomb: 'planted' }, RULES, DT).state;
    expect(planted.phase).toBe('planted');
    expect(buyTicksLeft(planted, RULES, DT)).toBe(0);
    const ended = stepMatch(live, { alive: { attack: 1, defense: 0 } }, RULES, DT).state;
    expect(ended.phase).toBe('roundEnd');
    expect(buyTicksLeft(ended, RULES, DT)).toBe(0);
  });

  it("only inside a buy zone of the buyer's own side; the edges count", () => {
    const zones = [
      { team: 'attack' as const, center: { x: 0, y: 1, z: 0 }, size: { x: 4, y: 3, z: 2 } },
      { team: 'defense' as const, center: { x: 20, y: 1, z: 0 }, size: { x: 4, y: 3, z: 2 } },
    ];
    expect(buyZoneAt(zones, 'attack', { x: 1.9, y: 0, z: 0.9 })).toBe(zones[0]);
    expect(buyZoneAt(zones, 'attack', { x: 2, y: 0, z: 1 })).toBe(zones[0]);
    expect(buyZoneAt(zones, 'attack', { x: 2.1, y: 0, z: 0 })).toBeNull();
    expect(buyZoneAt(zones, 'defense', { x: 0, y: 0, z: 0 })).toBeNull();
    expect(buyZoneAt(zones, 'defense', { x: 20, y: 0, z: 0 })).toBe(zones[1]);
  });

  it('Training Yard: each side\'s spawns are in its own buy zone only, no bombsite is; broken zones are reported', () => {
    const zones = TRAINING_GROUND.buyZones ?? [];
    expect(zones.map((z) => z.team)).toEqual(['attack', 'defense']);
    for (const spawn of TRAINING_GROUND.spawns) {
      const team = spawn.team!;
      expect(buyZoneAt(zones, team, spawn.position)).not.toBeNull();
      expect(buyZoneAt(zones, otherTeam(team), spawn.position)).toBeNull();
    }
    for (const site of TRAINING_GROUND.bombsites ?? []) {
      for (const team of ['attack', 'defense'] as const) expect(buyZoneAt(zones, team, site.center)).toBeNull();
    }
    expect(validateMapDefinition(TRAINING_GROUND)).toEqual([]);
    const broken = { ...TRAINING_GROUND, buyZones: [{ team: 'neither' as Team, center: { x: 0, y: 0, z: 0 }, size: { x: 0, y: 1, z: 1 } }] };
    expect(validateMapDefinition(broken)).toEqual([
      'no buy zone for the attack side',
      'no buy zone for the defense side',
      'buy zone #0 has an unknown team',
      'buy zone #0 must have a finite center and a positive size',
    ]);
  });
});

describe('buying (D-037)', () => {
  const ctx = (o: Partial<BuyContext> = {}): BuyContext => ({
    weapons: WEAPONS,
    economy: E,
    combat: DEFAULT_COMBAT_CONFIG,
    team: 'attack',
    open: true,
    ...o,
  });
  const start = (money: number): Loadout => ({ money, weapons: createWeaponsState(ROUNDS_START_LOADOUT, WEAPONS), equipment: NO_EQUIPMENT });
  const bought = (item: BuyItemId, l: Loadout, c = ctx()): Loadout => {
    const r = buy(item, l, c);
    if (!r.ok) throw new Error(`refused: ${r.reason}`);
    return r.loadout;
  };

  it('a rifle costs its price, goes into slot 1 loaded and is drawn (the pistol becomes the previous weapon)', () => {
    const r = buy('lochin_ar7', start(3000), ctx());
    expect(r).toMatchObject({ ok: true, price: WEAPONS.lochin_ar7.price });
    if (!r.ok) return;
    const w = r.loadout.weapons;
    expect(r.loadout.money).toBe(3000 - WEAPONS.lochin_ar7.price);
    expect(activeWeaponId(w)).toBe('lochin_ar7');
    expect(w.active).toBe(1);
    expect(w.previous).toBe(2);
    expect(w.deployRemaining).toBe(WEAPONS.lochin_ar7.deploySeconds);
    expect(w.ammo.lochin_ar7).toEqual({ magazine: WEAPONS.lochin_ar7.magazineSize, reserve: WEAPONS.lochin_ar7.reserveAmmo });
    expect(w.slots[2]).toBe('qalqon_p9');
  });

  it('exactly enough money is enough; one less is refused with the money reason and nothing changes', () => {
    const price = WEAPONS.lochin_ar7.price;
    expect(buy('lochin_ar7', start(price), ctx()).ok).toBe(true);
    const poor = start(price - 1);
    expect(buy('lochin_ar7', poor, ctx())).toEqual({ ok: false, reason: 'money' });
    expect(buyRefusal('lochin_ar7', poor, ctx())).toBe('money');
  });

  it('a second primary replaces the first (its ammo goes with it); the same weapon again is refused as owned', () => {
    const withRifle = bought('lochin_ar7', start(12_000));
    expect(buy('lochin_ar7', withRifle, ctx())).toEqual({ ok: false, reason: 'owned' });
    const sniper = bought('burgut_sr1', withRifle);
    expect(sniper.weapons.slots[1]).toBe('burgut_sr1');
    expect(sniper.weapons.ammo.lochin_ar7).toBeUndefined();
    expect(activeWeaponId(sniper.weapons)).toBe('burgut_sr1');
    expect(sniper.weapons.previous).toBe(2); // not slot 1 itself
    expect(sniper.money).toBe(12_000 - WEAPONS.lochin_ar7.price - WEAPONS.burgut_sr1.price);
    expect(buy('qalqon_p9', start(5000), ctx())).toEqual({ ok: false, reason: 'owned' });
  });

  it('grenades add one of their type up to maxCarry, selected in slot 4 without being drawn', () => {
    let l = start(5000);
    l = bought('chaqin_fb', l);
    expect(l.weapons.grenades.chaqin_fb).toBe(1);
    expect(l.weapons.slots[4]).toBe('chaqin_fb');
    expect(activeWeaponId(l.weapons)).toBe('qalqon_p9');
    l = bought('chaqin_fb', l);
    expect(l.weapons.grenades.chaqin_fb).toBe(WEAPONS.chaqin_fb.maxCarry);
    expect(buy('chaqin_fb', l, ctx())).toEqual({ ok: false, reason: 'full' });
    l = bought('guldurak_he', l);
    expect(l.weapons.slots[4]).toBe('chaqin_fb'); // the selected type stays
    expect(l.money).toBe(5000 - 2 * WEAPONS.chaqin_fb.price - WEAPONS.guldurak_he.price);
  });

  it('team rifles (D-042): each side buys only its own; the rest of the arsenal is for both, slot 1 or 2', () => {
    const rich = start(12_000);
    expect(buy('sunqor_m4', rich, ctx())).toEqual({ ok: false, reason: 'team' });
    expect(buyRefusal('lochin_ar7', rich, ctx({ team: 'defense' }))).toBe('team');
    expect(buyRefusal('sunqor_m4', rich, ctx({ team: 'defense' }))).toBeNull();
    // The side comes before the money: a poor attacker is told it is not their rifle.
    expect(buyRefusal('sunqor_m4', start(0), ctx())).toBe('team');
    const m4 = bought('sunqor_m4', rich, ctx({ team: 'defense' }));
    expect(m4.weapons.slots[1]).toBe('sunqor_m4');
    for (const id of ['shamol_s5', 'tofon_d12', 'ajdar_mg1', 'kalxat_sr2'] as const) {
      for (const team of ['attack', 'defense'] as const) expect(buyRefusal(id, rich, ctx({ team })), `${id} ${team}`).toBeNull();
    }
    const p3 = bought('uchqun_p3', rich);
    expect(p3.weapons.slots[2]).toBe('uchqun_p3'); // replaces the start pistol
    expect(p3.weapons.ammo.qalqon_p9).toBeUndefined();
  });

  it('outside the buy zone or after the buy time nothing can be bought, not even what is affordable', () => {
    expect(buy('guldurak_he', start(5000), ctx({ open: false }))).toEqual({ ok: false, reason: 'closed' });
    expect(buyRefusal('lochin_ar7', start(0), ctx({ open: false }))).toBe('closed');
  });

  it('armor: the vest fills it; with full armor the helmet costs only its own price; full is refused', () => {
    const prices = E.equipmentPrice;
    const l = start(5000);
    expect(buyPrice('vestHelmet', l.equipment, ctx())).toBe(prices.vest + prices.helmet);
    const vest = bought('vest', l);
    expect(vest.equipment).toEqual({ armor: DEFAULT_COMBAT_CONFIG.maxArmor, helmet: false, defuseKit: false });
    expect(buy('vest', vest, ctx())).toEqual({ ok: false, reason: 'full' });
    expect(buyPrice('vestHelmet', vest.equipment, ctx())).toBe(prices.helmet);
    const helmet = bought('vestHelmet', vest);
    expect(helmet.equipment.helmet).toBe(true);
    expect(helmet.money).toBe(5000 - prices.vest - prices.helmet);
    expect(buy('vestHelmet', helmet, ctx())).toEqual({ ok: false, reason: 'full' });
    // Damaged armor can be filled up again at the full price.
    const damaged = { ...helmet, equipment: { ...helmet.equipment, armor: 40 } };
    expect(buyPrice('vest', damaged.equipment, ctx())).toBe(prices.vest);
    expect(bought('vest', damaged).equipment).toEqual({ armor: DEFAULT_COMBAT_CONFIG.maxArmor, helmet: true, defuseKit: false });
  });

  it('the defuse kit is for defenders, once; the bomb is never for sale', () => {
    expect(buy('defuseKit', start(5000), ctx())).toEqual({ ok: false, reason: 'team' });
    const kit = bought('defuseKit', start(5000), ctx({ team: 'defense' }));
    expect(kit.equipment.defuseKit).toBe(true);
    expect(buy('defuseKit', kit, ctx({ team: 'defense' }))).toEqual({ ok: false, reason: 'owned' });
    expect(buy('zilzila_z1', start(5000), ctx())).toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('weapons kept from round to round (D-037)', () => {
  it('equipWeapon draws the bought weapon and keeps the old hands as "previous"', () => {
    const s = createWeaponsState(TRAINING_LOADOUT, WEAPONS); // rifle drawn
    const sniper = equipWeapon(s, 'burgut_sr1', WEAPONS);
    expect(sniper.active).toBe(1);
    expect(sniper.previous).toBe(s.previous); // the same slot: nothing new to go back to
    expect(equipWeapon(s, 'guldurak_he', WEAPONS)).toBe(s); // grenades are not slot weapons
  });

  it('restock: same weapons, firearms full again, grenades as they were, lowest slot drawn and ready', () => {
    let s = createWeaponsState(['lochin_ar7', 'qalqon_p9', 'tig_knife', 'guldurak_he', 'chaqin_fb'], WEAPONS);
    s = {
      ...s,
      ammo: { ...s.ammo, lochin_ar7: { magazine: 3, reserve: 0 }, qalqon_p9: { magazine: 0, reserve: 10 } },
      grenades: { guldurak_he: 0, chaqin_fb: 1 },
      active: 3,
      previous: 1,
      reloadRemaining: 1,
      deployRemaining: 0.4,
      zoomLevel: 1,
      burstShots: 7,
      burstQueue: 2,
      grip: 1,
    };
    const r = restockWeapons(s, WEAPONS);
    expect(r.ammo.lochin_ar7).toEqual({ magazine: WEAPONS.lochin_ar7.magazineSize, reserve: WEAPONS.lochin_ar7.reserveAmmo });
    expect(r.ammo.qalqon_p9).toEqual({ magazine: WEAPONS.qalqon_p9.magazineSize, reserve: WEAPONS.qalqon_p9.reserveAmmo });
    expect(r.grenades).toEqual({ guldurak_he: 0, chaqin_fb: 1 });
    expect(r.slots[4]).toBe('chaqin_fb'); // the empty HE is no longer selected
    expect(r).toMatchObject({ active: 1, previous: null, reloadRemaining: 0, deployRemaining: 0, zoomLevel: 0, burstShots: 0, burstQueue: 0, grip: 0 });
    const noneLeft = restockWeapons({ ...s, grenades: { guldurak_he: 0, chaqin_fb: 0 } }, WEAPONS);
    expect(noneLeft.slots[4]).toBeUndefined();
  });
});
