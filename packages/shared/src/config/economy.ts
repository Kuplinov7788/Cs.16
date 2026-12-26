import { ROUND_END_REASONS, TEAMS, type RoundEndReason, type Team } from '../types/match.ts';
import { WEAPON_SLOTS } from '../types/weapon.ts';
import { WEAPON_IDS, WEAPONS, isWeaponId, type WeaponDefinition, type WeaponId } from './weapons.ts';

/** Kill rewards are paid by the kind of weapon that made the kill (D-037). */
export type KillRewardCategory = WeaponDefinition['category'];
export const KILL_REWARD_CATEGORIES: readonly KillRewardCategory[] = [
  'rifle',
  'sniper',
  'pistol',
  'smg',
  'shotgun',
  'machinegun',
  'knife',
  'grenade',
  'bomb',
];

/** Things bought that are not weapons: body armor, armor with a helmet, the defuse kit (defenders only). */
export const EQUIPMENT_IDS = ['vest', 'vestHelmet', 'defuseKit'] as const;
export type EquipmentId = (typeof EQUIPMENT_IDS)[number];

/** Anything in the buy menu. */
export type BuyItemId = WeaponId | EquipmentId;

export const isEquipmentId = (value: unknown): value is EquipmentId =>
  typeof value === 'string' && (EQUIPMENT_IDS as readonly string[]).includes(value);

/**
 * Money of the rounds mode (D-037). Paid per player; the loss streak is counted per squad. Weapon prices are in
 * `WEAPONS[*].price`.
 */
export interface EconomyConfig {
  readonly startMoney: number;
  /** Money never goes above this. */
  readonly maxMoney: number;
  readonly killReward: Readonly<Record<KillRewardCategory, number>>;
  /** Paid to every player of the squad that won the round, by how it was won. */
  readonly winReward: Readonly<Record<RoundEndReason, number>>;
  /** Paid to every player of the squad that lost: `lossReward` + `lossStreakStep` × earlier losses in a row (capped). */
  readonly lossReward: number;
  readonly lossStreakStep: number;
  readonly lossStreakMaxSteps: number;
  /** Paid to the player who planted the bomb. */
  readonly plantReward: number;
  /** Paid to every attacker on top of the loss money when the bomb was planted but the round was lost. */
  readonly plantedLossBonus: number;
  /** Body armor (to `CombatConfig.maxArmor`), the helmet on top of it, the defuse kit. */
  readonly equipmentPrice: Readonly<Record<'vest' | 'helmet' | 'defuseKit', number>>;
}

/** Original tuning for this game (D-009, D-037). */
export const DEFAULT_ECONOMY_CONFIG: EconomyConfig = Object.freeze({
  startMoney: 1000,
  maxMoney: 12_000,
  killReward: Object.freeze({
    rifle: 250,
    sniper: 150,
    pistol: 350,
    smg: 550, // close range pays more (D-042)
    shotgun: 800,
    machinegun: 250,
    knife: 1200,
    grenade: 350,
    bomb: 0,
  }),
  winReward: Object.freeze({ elimination: 3000, time: 3000, detonation: 3300, defuse: 3300 }),
  lossReward: 1500,
  lossStreakStep: 450,
  lossStreakMaxSteps: 4,
  plantReward: 250,
  plantedLossBonus: 700,
  equipmentPrice: Object.freeze({ vest: 600, helmet: 350, defuseKit: 300 }),
});

/**
 * The buy menu (D-037): pressing 1… while it is open buys the item at that place. Armor and the defuse kit join it
 * once they can matter (a player that takes damage, a defending player: Phase 5).
 */
export const BUY_MENU: readonly BuyItemId[] = Object.freeze(['lochin_ar7', 'burgut_sr1', 'guldurak_he', 'chaqin_fb', 'tuman_sg']);

/** The buy menu's categories (D-042): the first number key picks one, the second buys in it. */
export const BUY_CATEGORY_IDS = ['pistols', 'heavy', 'smgs', 'rifles', 'grenades'] as const;
export type BuyCategoryId = (typeof BUY_CATEGORY_IDS)[number];

export interface BuyCategory {
  readonly id: BuyCategoryId;
  /** In menu order; a side sees only what it may buy (`WeaponDefinition.team`), numbered from 1. */
  readonly items: readonly BuyItemId[];
}

/**
 * The buy menu with categories (D-042). Armor and the defuse kit join it once they can matter (a player that takes
 * damage, a defending player: Phase 5).
 */
const buyCategory = (id: BuyCategoryId, items: readonly BuyItemId[]): BuyCategory => Object.freeze({ id, items: Object.freeze([...items]) });

export const BUY_CATEGORIES: readonly BuyCategory[] = Object.freeze([
  buyCategory('pistols', ['qalqon_p9', 'uchqun_p3', 'bars_d50']),
  buyCategory('heavy', ['tofon_d12', 'ajdar_mg1']),
  buyCategory('smgs', ['shamol_s5', 'boron_s9']),
  buyCategory('rifles', ['lochin_ar7', 'sunqor_m4', 'kalxat_sr2', 'burgut_sr1']),
  buyCategory('grenades', ['guldurak_he', 'chaqin_fb', 'tuman_sg']),
]);

/** The items of a category that `team` sees, in order: the number keys 1… (equipment is listed for both sides). */
export const buyCategoryItems = (
  category: BuyCategory,
  team: Team,
  weapons: Readonly<Record<WeaponId, WeaponDefinition>> = WEAPONS,
): readonly BuyItemId[] =>
  category.items.filter((item) => isEquipmentId(item) || weapons[item].team === undefined || weapons[item].team === team);

/**
 * Returns a list of problems with a categorised buy menu (empty = valid): one number key per category and, for each
 * side, per item; known items with a price, each in one place only.
 */
export const validateBuyCategories = (
  categories: readonly BuyCategory[],
  weapons: Readonly<Record<WeaponId, WeaponDefinition>> = WEAPONS,
): string[] => {
  const problems: string[] = [];
  const keys = WEAPON_SLOTS.length;
  if (categories.length === 0) problems.push('the buy menu has no categories');
  if (categories.length > keys) problems.push(`the buy menu has more categories than number keys (${keys})`);
  if (new Set(categories.map((c) => c.id)).size !== categories.length) problems.push('the buy menu repeats a category');
  const seen = new Set<BuyItemId>();
  for (const category of categories) {
    for (const item of category.items) {
      if (!isEquipmentId(item) && !isWeaponId(item)) {
        problems.push(`unknown buy item "${item}"`);
        continue;
      }
      if (seen.has(item)) problems.push(`"${item}" is in the buy menu twice`);
      seen.add(item);
      if (isWeaponId(item) && !(weapons[item].price > 0)) problems.push(`"${item}" has no price`);
    }
    for (const team of TEAMS) {
      const known = category.items.filter((item) => isEquipmentId(item) || isWeaponId(item));
      const count = buyCategoryItems({ ...category, items: known }, team, weapons).length;
      if (count === 0) problems.push(`category "${category.id}" is empty for ${team}`);
      if (count > keys) problems.push(`category "${category.id}" has more items for ${team} than number keys (${keys})`);
    }
  }
  return problems;
};

/** Returns a list of problems (empty = valid). */
export const validateEconomyConfig = (c: EconomyConfig): string[] => {
  const problems: string[] = [];
  const money: [string, number][] = [
    ['startMoney', c.startMoney],
    ['maxMoney', c.maxMoney],
    ['lossReward', c.lossReward],
    ['lossStreakStep', c.lossStreakStep],
    ['lossStreakMaxSteps', c.lossStreakMaxSteps],
    ['plantReward', c.plantReward],
    ['plantedLossBonus', c.plantedLossBonus],
    ...KILL_REWARD_CATEGORIES.map((k): [string, number] => [`killReward.${k}`, c.killReward[k]]),
    ...ROUND_END_REASONS.map((r): [string, number] => [`winReward.${r}`, c.winReward[r]]),
    ...Object.entries(c.equipmentPrice).map(([k, v]): [string, number] => [`equipmentPrice.${k}`, v]),
  ];
  for (const [name, value] of money) if (!Number.isInteger(value) || value < 0) problems.push(`${name} must be a whole amount >= 0`);
  if (!(c.startMoney <= c.maxMoney)) problems.push('startMoney must not exceed maxMoney');
  if (!(c.maxMoney > 0)) problems.push('maxMoney must be > 0');
  return problems;
};

/** Returns a list of problems with a buy menu (empty = valid): known items, no repeats, one number key each. */
export const validateBuyMenu = (menu: readonly BuyItemId[]): string[] => {
  const problems: string[] = [];
  if (menu.length === 0) problems.push('the buy menu is empty');
  if (menu.length > WEAPON_SLOTS.length) problems.push(`the buy menu has more items than number keys (${WEAPON_SLOTS.length})`);
  if (new Set(menu).size !== menu.length) problems.push('the buy menu repeats an item');
  for (const item of menu) {
    if (!isEquipmentId(item) && !(WEAPON_IDS as readonly string[]).includes(item)) problems.push(`unknown buy item "${item}"`);
  }
  return problems;
};
