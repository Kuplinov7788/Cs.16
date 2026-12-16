import { roundsToWin, type MatchRulesConfig, type Team } from '@tactical/shared';

/**
 * Round flow of a match (D-034, D-035): freeze → live → (planted) → round end → … → match end. A pure function of
 * the alive counts per side and the bomb, so the client and the future server run the same rules. Time is counted
 * in fixed ticks (no float drift between machines). Once the bomb is planted its fuse replaces the round timer.
 */
export type MatchPhase = 'freeze' | 'live' | 'planted' | 'roundEnd' | 'matchEnd';
export type RoundEndReason = 'elimination' | 'time' | 'detonation' | 'defuse';
/** A group of players; it keeps its score when the sides swap. Squad 0 starts as the attackers. */
export type Squad = 0 | 1;

export interface RoundResult {
  readonly round: number;
  readonly winner: Team;
  readonly winnerSquad: Squad;
  readonly reason: RoundEndReason;
}

export interface MatchState {
  readonly phase: MatchPhase;
  /** Current round, from 1. */
  readonly round: number;
  /** Ticks left in the current phase (0 once the match is over). */
  readonly ticksLeft: number;
  /** Round wins by squad. */
  readonly score: readonly [number, number];
  /** The squads have changed sides (after halftime). */
  readonly swapped: boolean;
  readonly lastResult: RoundResult | null;
  /** Winner of the match once it is over; null before that and for a draw. */
  readonly winner: Squad | null;
}

/** Players (or targets) still alive on each side this tick, and the bomb (`bombMatchInput`). */
export interface MatchInput {
  readonly alive: Readonly<Record<Team, number>>;
  /** The bomb lies planted, or has been defused; null / omitted otherwise. */
  readonly bomb?: 'planted' | 'defused' | null;
}

export type MatchEvent =
  | { readonly type: 'live' }
  /** The bomb went down: the fuse replaces the round timer. */
  | { readonly type: 'bombPlanted' }
  | { readonly type: 'roundEnd'; readonly result: RoundResult }
  /** A new round begins: the caller puts everyone back on their spawns. */
  | { readonly type: 'roundStart'; readonly round: number }
  | { readonly type: 'matchEnd'; readonly winner: Squad | null };

export interface MatchStepResult {
  readonly state: MatchState;
  readonly events: readonly MatchEvent[];
}

/** Whole ticks for a duration (at least one). */
export const ticksFor = (seconds: number, dt: number): number => Math.max(1, Math.round(seconds / dt));

export const createMatchState = (rules: MatchRulesConfig, dt: number): MatchState => ({
  phase: 'freeze',
  round: 1,
  ticksLeft: ticksFor(rules.freezeSeconds, dt),
  score: [0, 0],
  swapped: false,
  lastResult: null,
  winner: null,
});

/** The side a squad plays this round. */
export const teamOfSquad = (squad: Squad, state: MatchState): Team => ((squad === 0) !== state.swapped ? 'attack' : 'defense');

/** The squad playing a side this round. */
export const squadOfTeam = (team: Team, state: MatchState): Squad => (teamOfSquad(0, state) === team ? 0 : 1);

/** Who wins the live round now, if anyone: a side with nobody left loses; time running out goes to the defense. */
const liveRoundWinner = (input: MatchInput, ticksLeft: number): { winner: Team; reason: RoundEndReason } | null => {
  if (input.alive.attack <= 0) return { winner: 'defense', reason: 'elimination' };
  if (input.alive.defense <= 0) return { winner: 'attack', reason: 'elimination' };
  if (ticksLeft <= 0) return { winner: 'defense', reason: 'time' };
  return null;
};

/**
 * With the bomb planted: a defuse wins it for the defense (checked first), then the defense being wiped out wins
 * it for the attack, then the fuse running out. The attackers dying no longer matters.
 */
const plantedRoundWinner = (input: MatchInput, ticksLeft: number): { winner: Team; reason: RoundEndReason } | null => {
  if (input.bomb === 'defused') return { winner: 'defense', reason: 'defuse' };
  if (input.alive.defense <= 0) return { winner: 'attack', reason: 'elimination' };
  if (ticksLeft <= 0) return { winner: 'attack', reason: 'detonation' };
  return null;
};

const endRound = (
  state: MatchState,
  end: { winner: Team; reason: RoundEndReason },
  rules: MatchRulesConfig,
  dt: number,
): MatchStepResult => {
  const winnerSquad = squadOfTeam(end.winner, state);
  const result: RoundResult = { round: state.round, winner: end.winner, winnerSquad, reason: end.reason };
  const score: [number, number] = [state.score[0], state.score[1]];
  score[winnerSquad]++;
  return {
    state: { ...state, phase: 'roundEnd', ticksLeft: ticksFor(rules.roundEndSeconds, dt), score, lastResult: result },
    events: [{ type: 'roundEnd', result }],
  };
};

/** Advances the match by one fixed tick of `dt` seconds. */
export const stepMatch = (state: MatchState, input: MatchInput, rules: MatchRulesConfig, dt: number): MatchStepResult => {
  const ticksLeft = state.ticksLeft - 1;
  switch (state.phase) {
    case 'freeze':
      if (ticksLeft > 0) return { state: { ...state, ticksLeft }, events: [] };
      return { state: { ...state, phase: 'live', ticksLeft: ticksFor(rules.roundSeconds, dt) }, events: [{ type: 'live' }] };

    case 'live': {
      // A plant that completes on the last tick still counts; the defense being wiped out on that tick ends it.
      if (input.bomb === 'planted') {
        if (input.alive.defense <= 0) return endRound(state, { winner: 'attack', reason: 'elimination' }, rules, dt);
        return {
          state: { ...state, phase: 'planted', ticksLeft: ticksFor(rules.bombSeconds, dt) },
          events: [{ type: 'bombPlanted' }],
        };
      }
      const end = liveRoundWinner(input, ticksLeft);
      if (!end) return { state: { ...state, ticksLeft }, events: [] };
      return endRound(state, end, rules, dt);
    }

    case 'planted': {
      const end = plantedRoundWinner(input, ticksLeft);
      if (!end) return { state: { ...state, ticksLeft }, events: [] };
      return endRound(state, end, rules, dt);
    }

    case 'roundEnd': {
      if (ticksLeft > 0) return { state: { ...state, ticksLeft }, events: [] };
      const [a, b] = state.score;
      const need = roundsToWin(rules);
      if (a >= need || b >= need || state.round >= rules.maxRounds) {
        const winner: Squad | null = a > b ? 0 : b > a ? 1 : null;
        return { state: { ...state, phase: 'matchEnd', ticksLeft: 0, winner }, events: [{ type: 'matchEnd', winner }] };
      }
      const round = state.round + 1;
      return {
        state: {
          ...state,
          phase: 'freeze',
          round,
          ticksLeft: ticksFor(rules.freezeSeconds, dt),
          swapped: rules.swapSides && round > rules.halftimeAfterRound,
        },
        events: [{ type: 'roundStart', round }],
      };
    }

    case 'matchEnd':
      return { state, events: [] };
  }
};
