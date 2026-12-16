/**
 * The two sides (D-009): attackers plant the bomb, defenders stop them. In the game they are called
 * Hujumchilar and Himoyachilar; in code `attack` / `defense`.
 */
export const TEAMS = ['attack', 'defense'] as const;
export type Team = (typeof TEAMS)[number];

export const otherTeam = (team: Team): Team => (team === 'attack' ? 'defense' : 'attack');
