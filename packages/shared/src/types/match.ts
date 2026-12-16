/**
 * The two sides (D-009): attackers plant the bomb, defenders stop them. In the game they are called
 * Hujumchilar and Himoyachilar; in code `attack` / `defense`.
 */
export const TEAMS = ['attack', 'defense'] as const;
export type Team = (typeof TEAMS)[number];

export const otherTeam = (team: Team): Team => (team === 'attack' ? 'defense' : 'attack');

/** Why a round ended (D-034, D-035): a side wiped out, the clock, the bomb going off, the bomb defused. */
export const ROUND_END_REASONS = ['elimination', 'time', 'detonation', 'defuse'] as const;
export type RoundEndReason = (typeof ROUND_END_REASONS)[number];
