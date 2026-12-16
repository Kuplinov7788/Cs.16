/**
 * Match format and round timing (D-017, D-034). A match has at most `maxRounds` rounds and ends as soon as one
 * squad has won more than half of them. With `swapSides`, the squads change sides after `halftimeAfterRound`.
 */
export interface MatchRulesConfig {
  /** Start of a round: players can look around but not move or shoot. */
  readonly freezeSeconds: number;
  /** Playing time; when it runs out the defenders win the round. */
  readonly roundSeconds: number;
  /** Pause after a round is decided, before the next one starts. */
  readonly roundEndSeconds: number;
  /** Fuse of a planted bomb: it replaces the round timer; when it runs out the attackers win (D-035). */
  readonly bombSeconds: number;
  /** Buying is open in the freeze time and this long into the live round (D-037). */
  readonly buyTimeSeconds: number;
  readonly maxRounds: number;
  readonly halftimeAfterRound: number;
  readonly swapSides: boolean;
}

/** D-017 default: 15 rounds, 8 wins take the match, sides swap after round 7. */
export const DEFAULT_MATCH_RULES: MatchRulesConfig = Object.freeze({
  freezeSeconds: 5,
  roundSeconds: 115,
  roundEndSeconds: 5,
  bombSeconds: 40,
  buyTimeSeconds: 20,
  maxRounds: 15,
  halftimeAfterRound: 7,
  swapSides: true,
});

/**
 * Rounds against the training targets (TASK 010): the player always attacks, the targets defend. No side swap:
 * targets have no objective of their own, so defending against them would be won by waiting.
 */
export const TARGET_ROUNDS_RULES: MatchRulesConfig = Object.freeze({ ...DEFAULT_MATCH_RULES, swapSides: false });

/** Round wins that take the match: more than half of `maxRounds` (8 of 15). */
export const roundsToWin = (rules: MatchRulesConfig): number => Math.floor(rules.maxRounds / 2) + 1;

/** Returns a list of problems (empty = valid). */
export const validateMatchRules = (r: MatchRulesConfig): string[] => {
  const problems: string[] = [];
  for (const key of ['freezeSeconds', 'roundSeconds', 'roundEndSeconds', 'bombSeconds', 'buyTimeSeconds'] as const) {
    if (!(r[key] > 0) || !Number.isFinite(r[key])) problems.push(`${key} must be > 0`);
  }
  if (!Number.isInteger(r.maxRounds) || r.maxRounds < 1) problems.push('maxRounds must be a positive integer');
  if (r.buyTimeSeconds > r.roundSeconds) problems.push('buyTimeSeconds must not be longer than roundSeconds');
  if (!Number.isInteger(r.halftimeAfterRound) || r.halftimeAfterRound < 1 || r.halftimeAfterRound >= r.maxRounds) {
    problems.push('halftimeAfterRound must be an integer from 1 to maxRounds - 1');
  }
  return problems;
};
