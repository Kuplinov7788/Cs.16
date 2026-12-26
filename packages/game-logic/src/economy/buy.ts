import {
  isBomb,
  isEquipmentId,
  isGrenade,
  type BuyItemId,
  type BuyZone,
  type CombatConfig,
  type EconomyConfig,
  type MatchRulesConfig,
  type Team,
  type Vec3,
  type WeaponDefinition,
  type WeaponId,
} from '@tactical/shared';
import { ticksFor, type MatchState } from '../rules/match.ts';
import { equipWeapon, refillGrenade, type WeaponsState } from '../weapons/stepWeapons.ts';

/** What a player carries besides weapons (D-037): body armor points, the helmet, the defuse kit. */
export interface Equipment {
  readonly armor: number;
  readonly helmet: boolean;
  readonly defuseKit: boolean;
}

export const NO_EQUIPMENT: Equipment = Object.freeze({ armor: 0, helmet: false, defuseKit: false });

/**
 * Ticks of buying left this round (D-037): the rest of the freeze time plus `buyTimeSeconds` of the live round;
 * 0 once it is over (also with the bomb planted and between rounds).
 */
export const buyTicksLeft = (match: MatchState, rules: MatchRulesConfig, dt: number): number => {
  const buyTicks = ticksFor(rules.buyTimeSeconds, dt);
  if (match.phase === 'freeze') return match.ticksLeft + buyTicks;
  if (match.phase === 'live') return Math.max(0, buyTicks - (ticksFor(rules.roundSeconds, dt) - match.ticksLeft));
  return 0;
};

/** The buy zone of `team` that a point (feet) is in, or null. Zones are axis-aligned boxes. */
export const buyZoneAt = (zones: readonly BuyZone[], team: Team, point: Vec3): BuyZone | null =>
  zones.find(
    (z) =>
      z.team === team &&
      Math.abs(point.x - z.center.x) <= z.size.x / 2 &&
      Math.abs(point.y - z.center.y) <= z.size.y / 2 &&
      Math.abs(point.z - z.center.z) <= z.size.z / 2,
  ) ?? null;

/**
 * Why an item cannot be bought: buying is closed here or now, not enough money, already owned (same weapon in its
 * slot, the kit), full (grenades at `maxCarry`, armor at its maximum), the wrong side (the kit is for defenders, a
 * team weapon for its own side — D-042), or not for sale (the bomb).
 */
export type BuyRefusal = 'closed' | 'money' | 'owned' | 'full' | 'team' | 'unavailable';

export interface BuyContext {
  readonly weapons: Readonly<Record<WeaponId, WeaponDefinition>>;
  readonly economy: EconomyConfig;
  readonly combat: CombatConfig;
  readonly team: Team;
  /** The buyer is inside a buy zone of its side while the buy time lasts. */
  readonly open: boolean;
}

/** Everything a purchase changes. */
export interface Loadout {
  readonly money: number;
  readonly weapons: WeaponsState;
  readonly equipment: Equipment;
}

export type BuyResult =
  | { readonly ok: true; readonly loadout: Loadout; readonly price: number }
  | { readonly ok: false; readonly reason: BuyRefusal };

/** Price of an item for this buyer: armor with a helmet costs only the helmet when the armor is already full. */
export const buyPrice = (item: BuyItemId, equipment: Equipment, ctx: BuyContext): number => {
  const prices = ctx.economy.equipmentPrice;
  if (item === 'vest') return prices.vest;
  if (item === 'vestHelmet') return equipment.armor >= ctx.combat.maxArmor ? prices.helmet : prices.vest + prices.helmet;
  if (item === 'defuseKit') return prices.defuseKit;
  return ctx.weapons[item].price;
};

/** Why `item` cannot be bought now, or null if it can. The reason that is not about money comes first. */
export const buyRefusal = (item: BuyItemId, loadout: Loadout, ctx: BuyContext): BuyRefusal | null => {
  if (!ctx.open) return 'closed';
  const { equipment, weapons } = loadout;
  if (isEquipmentId(item)) {
    const fullArmor = equipment.armor >= ctx.combat.maxArmor;
    if (item === 'vest' && fullArmor) return 'full';
    if (item === 'vestHelmet' && fullArmor && equipment.helmet) return 'full';
    if (item === 'defuseKit' && ctx.team !== 'defense') return 'team';
    if (item === 'defuseKit' && equipment.defuseKit) return 'owned';
  } else {
    const def = ctx.weapons[item];
    if (isBomb(def)) return 'unavailable';
    if (def.team !== undefined && def.team !== ctx.team) return 'team';
    if (isGrenade(def) && (weapons.grenades[item] ?? 0) >= def.maxCarry) return 'full';
    if (!isGrenade(def) && weapons.slots[def.slot] === item) return 'owned';
  }
  return buyPrice(item, equipment, ctx) > loadout.money ? 'money' : null;
};

/**
 * Buys `item` (D-037): the money goes down by its price; a weapon replaces the one in its slot and is drawn, a
 * grenade adds one of its type, armor fills to the maximum (with the helmet if bought), the kit is carried.
 */
export const buy = (item: BuyItemId, loadout: Loadout, ctx: BuyContext): BuyResult => {
  const reason = buyRefusal(item, loadout, ctx);
  if (reason) return { ok: false, reason };
  const price = buyPrice(item, loadout.equipment, ctx);
  const money = loadout.money - price;
  if (isEquipmentId(item)) {
    const e = loadout.equipment;
    const equipment: Equipment =
      item === 'defuseKit'
        ? { ...e, defuseKit: true }
        : { ...e, armor: ctx.combat.maxArmor, helmet: e.helmet || item === 'vestHelmet' };
    return { ok: true, price, loadout: { ...loadout, money, equipment } };
  }
  const def = ctx.weapons[item];
  const weapons = isGrenade(def) ? refillGrenade(loadout.weapons, item, ctx.weapons) : equipWeapon(loadout.weapons, item, ctx.weapons);
  return { ok: true, price, loadout: { ...loadout, money, weapons } };
};
