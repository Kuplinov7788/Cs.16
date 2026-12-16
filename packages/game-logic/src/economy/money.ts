import { otherTeam, type EconomyConfig, type WeaponDefinition } from '@tactical/shared';
import type { RoundResult, Squad } from '../rules/match.ts';

/**
 * Money of the rounds mode (D-037): pure functions, so the client and the future server pay the same. Amounts come
 * from `EconomyConfig`; money never goes below 0 or above `maxMoney`.
 */
export const addMoney = (money: number, amount: number, economy: EconomyConfig): number =>
  Math.min(economy.maxMoney, Math.max(0, money + amount));

/** Reward for a kill, by the kind of weapon that made it (the bomb pays nothing). */
export const killRewardFor = (weapon: WeaponDefinition, economy: EconomyConfig): number => economy.killReward[weapon.category];

export interface RoundPayout {
  /** Paid to every player of the squad. */
  readonly amount: number;
  /** The squad's losses in a row after this round. */
  readonly lossStreak: number;
}

/**
 * What every player of `squad` gets at the end of a round, and the squad's new loss streak. The winners are paid
 * by how the round was won and their streak ends; the losers get the loss money, more for each earlier loss in a
 * row (up to `lossStreakMaxSteps`), and attackers who lost with the bomb planted get `plantedLossBonus` on top.
 */
export const roundPayout = (
  result: RoundResult,
  squad: Squad,
  lossStreak: number,
  bombPlanted: boolean,
  economy: EconomyConfig,
): RoundPayout => {
  if (result.winnerSquad === squad) return { amount: economy.winReward[result.reason], lossStreak: 0 };
  const steps = Math.min(Math.max(0, lossStreak), economy.lossStreakMaxSteps);
  const plantBonus = bombPlanted && otherTeam(result.winner) === 'attack' ? economy.plantedLossBonus : 0;
  return { amount: economy.lossReward + economy.lossStreakStep * steps + plantBonus, lossStreak: lossStreak + 1 };
};
