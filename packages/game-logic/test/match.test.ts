import { describe, expect, it } from 'vitest';
import { DEFAULT_MATCH_RULES, type MatchRulesConfig, type Team } from '@tactical/shared';
import {
  createMatchState,
  squadOfTeam,
  stepMatch,
  teamOfSquad,
  ticksFor,
  type MatchEvent,
  type MatchState,
} from '../src/index.ts';

const DT = 1 / 64;
const RULES: MatchRulesConfig = { ...DEFAULT_MATCH_RULES, freezeSeconds: 1, roundSeconds: 2, roundEndSeconds: 0.5 };
const BOTH = { alive: { attack: 5, defense: 5 } };

/** Steps `ticks` times with the given alive counts; returns the last state and every event. */
const run = (state: MatchState, ticks: number, alive: Record<Team, number> = BOTH.alive, rules = RULES) => {
  const events: MatchEvent[] = [];
  let s = state;
  for (let i = 0; i < ticks; i++) {
    const r = stepMatch(s, { alive }, rules, DT);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
};

/** Plays one whole round from the start of its freeze time: `winner` eliminates the other side at once. */
const playRound = (state: MatchState, winner: Team, rules = RULES) => {
  const live = run(state, ticksFor(rules.freezeSeconds, DT), BOTH.alive, rules).state;
  const loser = winner === 'attack' ? 'defense' : 'attack';
  const ended = run(live, 1, { ...BOTH.alive, [loser]: 0 }, rules).state;
  return run(ended, ticksFor(rules.roundEndSeconds, DT), BOTH.alive, rules);
};

describe('match rounds (TASK 010, D-034)', () => {
  it('starts in the freeze time of round 1 and goes live after exactly freezeSeconds', () => {
    const s0 = createMatchState(RULES, DT);
    expect(s0).toMatchObject({ phase: 'freeze', round: 1, score: [0, 0], swapped: false, winner: null, lastResult: null });
    const almost = run(s0, ticksFor(RULES.freezeSeconds, DT) - 1);
    expect(almost.state.phase).toBe('freeze');
    expect(almost.events).toEqual([]);
    const live = run(almost.state, 1);
    expect(live.state.phase).toBe('live');
    expect(live.state.ticksLeft).toBe(ticksFor(RULES.roundSeconds, DT));
    expect(live.events).toEqual([{ type: 'live' }]);
  });

  it('nobody dies during the freeze time decides nothing, even with an empty side', () => {
    const s = run(createMatchState(RULES, DT), 10, { attack: 0, defense: 0 }).state;
    expect(s.phase).toBe('freeze');
    expect(s.score).toEqual([0, 0]);
  });

  it('eliminating the defenders wins the round for the attackers (squad 0)', () => {
    const live = run(createMatchState(RULES, DT), ticksFor(RULES.freezeSeconds, DT)).state;
    const r = run(live, 1, { attack: 1, defense: 0 });
    expect(r.state.phase).toBe('roundEnd');
    expect(r.state.score).toEqual([1, 0]);
    const result = { round: 1, winner: 'attack', winnerSquad: 0, reason: 'elimination' };
    expect(r.state.lastResult).toEqual(result);
    expect(r.events).toEqual([{ type: 'roundEnd', result }]);
  });

  it('attackers all down: defenders win, also when both sides fall in the same tick', () => {
    const live = run(createMatchState(RULES, DT), ticksFor(RULES.freezeSeconds, DT)).state;
    expect(run(live, 1, { attack: 0, defense: 3 }).state.lastResult).toMatchObject({ winner: 'defense', reason: 'elimination' });
    expect(run(live, 1, { attack: 0, defense: 0 }).state.lastResult).toMatchObject({ winner: 'defense', winnerSquad: 1 });
  });

  it('when the time runs out the defenders win, exactly at roundSeconds', () => {
    const live = run(createMatchState(RULES, DT), ticksFor(RULES.freezeSeconds, DT)).state;
    const before = run(live, ticksFor(RULES.roundSeconds, DT) - 1);
    expect(before.state.phase).toBe('live');
    const out = run(before.state, 1);
    expect(out.state.lastResult).toEqual({ round: 1, winner: 'defense', winnerSquad: 1, reason: 'time' });
  });

  it('kills during the round end change nothing; then the next round starts in freeze', () => {
    const live = run(createMatchState(RULES, DT), ticksFor(RULES.freezeSeconds, DT)).state;
    const ended = run(live, 1, { attack: 2, defense: 0 }).state;
    const wait = run(ended, ticksFor(RULES.roundEndSeconds, DT) - 1, { attack: 0, defense: 0 });
    expect(wait.state.score).toEqual([1, 0]);
    expect(wait.state.phase).toBe('roundEnd');
    const next = run(wait.state, 1);
    expect(next.state).toMatchObject({ phase: 'freeze', round: 2, score: [1, 0], ticksLeft: ticksFor(RULES.freezeSeconds, DT) });
    expect(next.events).toEqual([{ type: 'roundStart', round: 2 }]);
  });

  it('the first squad to 8 wins takes a 15-round match; the score stays with the squad across the halftime swap', () => {
    let s = createMatchState(RULES, DT);
    const events: MatchEvent[] = [];
    // Squad 0 wins the first 7 rounds as attackers.
    for (let i = 0; i < 7; i++) {
      expect(teamOfSquad(0, s)).toBe('attack');
      const r = playRound(s, 'attack');
      s = r.state;
    }
    // Halftime: squad 0 now defends.
    expect(s).toMatchObject({ phase: 'freeze', round: 8, swapped: true, score: [7, 0] });
    expect(teamOfSquad(0, s)).toBe('defense');
    expect(squadOfTeam('attack', s)).toBe(1);
    // Round 8: the defenders (squad 0) win → 8 wins, match over.
    const r = playRound(s, 'defense');
    events.push(...r.events);
    expect(r.state).toMatchObject({ phase: 'matchEnd', winner: 0, score: [8, 0], ticksLeft: 0 });
    expect(events.at(-1)).toEqual({ type: 'matchEnd', winner: 0 });
    // Nothing moves after the end.
    expect(run(r.state, 100, { attack: 0, defense: 0 }).state).toEqual(r.state);
  });

  it('without swapSides the squads keep their sides all match', () => {
    const rules = { ...RULES, swapSides: false };
    let s = createMatchState(rules, DT);
    for (let i = 0; i < 7; i++) s = playRound(s, i % 2 === 0 ? 'attack' : 'defense', rules).state;
    expect(s.round).toBe(8);
    expect(s.swapped).toBe(false);
    expect(teamOfSquad(0, s)).toBe('attack');
  });

  it('the match ends after maxRounds; an even format can end in a draw', () => {
    const rules = { ...RULES, maxRounds: 4, halftimeAfterRound: 2, swapSides: false };
    let s = createMatchState(rules, DT);
    for (const w of ['attack', 'defense', 'attack', 'defense'] as const) s = playRound(s, w, rules).state;
    expect(s).toMatchObject({ phase: 'matchEnd', score: [2, 2], winner: null, round: 4 });
  });
});

describe('match rounds with the bomb (TASK 011, D-035)', () => {
  const BOMB_RULES: MatchRulesConfig = { ...RULES, bombSeconds: 1 };
  const live = () => run(createMatchState(BOMB_RULES, DT), ticksFor(BOMB_RULES.freezeSeconds, DT), BOTH.alive, BOMB_RULES).state;
  const step = (s: MatchState, alive: Record<Team, number>, bomb: 'planted' | 'defused' | null) =>
    stepMatch(s, { alive, bomb }, BOMB_RULES, DT);
  const plant = (s: MatchState) => step(s, BOTH.alive, 'planted');

  it('a plant replaces the round timer with the fuse, even on the last tick of the round', () => {
    const lastTick = run(live(), ticksFor(BOMB_RULES.roundSeconds, DT) - 1, BOTH.alive, BOMB_RULES).state;
    expect(lastTick).toMatchObject({ phase: 'live', ticksLeft: 1 });
    const r = plant(lastTick);
    expect(r.state).toMatchObject({ phase: 'planted', ticksLeft: ticksFor(BOMB_RULES.bombSeconds, DT), score: [0, 0] });
    expect(r.events).toEqual([{ type: 'bombPlanted' }]);
  });

  it('after the plant the attackers dying does not matter; the fuse running out wins it for the attack', () => {
    let s = plant(live()).state;
    const fuse = ticksFor(BOMB_RULES.bombSeconds, DT);
    for (let i = 0; i < fuse - 1; i++) s = step(s, { attack: 0, defense: 5 }, 'planted').state;
    expect(s).toMatchObject({ phase: 'planted', ticksLeft: 1 });
    const r = step(s, { attack: 0, defense: 5 }, 'planted');
    expect(r.state.phase).toBe('roundEnd');
    expect(r.state.score).toEqual([1, 0]);
    expect(r.events).toEqual([{ type: 'roundEnd', result: { round: 1, winner: 'attack', winnerSquad: 0, reason: 'detonation' } }]);
  });

  it('a defuse wins it for the defense, before the fuse and before the defense being wiped out on the same tick', () => {
    let s = plant(live()).state;
    for (let i = 0; i < ticksFor(BOMB_RULES.bombSeconds, DT) - 1; i++) s = step(s, BOTH.alive, 'planted').state;
    const r = step(s, { attack: 5, defense: 0 }, 'defused');
    expect(r.state.lastResult).toEqual({ round: 1, winner: 'defense', winnerSquad: 1, reason: 'defuse' });
    expect(r.state.score).toEqual([0, 1]);
  });

  it('wiping out the defense after the plant wins it for the attack at once', () => {
    const r = step(plant(live()).state, { attack: 1, defense: 0 }, 'planted');
    expect(r.state.lastResult).toMatchObject({ winner: 'attack', reason: 'elimination' });
  });

  it('a plant on the tick the defense is wiped out is an elimination win; the planter dying on it still plants', () => {
    expect(step(live(), { attack: 1, defense: 0 }, 'planted').state.lastResult).toMatchObject({
      winner: 'attack',
      reason: 'elimination',
    });
    expect(step(live(), { attack: 0, defense: 3 }, 'planted').state.phase).toBe('planted');
  });

  it('the bomb is ignored outside the live round: no plant in the freeze time, no defuse before a plant', () => {
    const frozen = createMatchState(BOMB_RULES, DT);
    expect(step(frozen, BOTH.alive, 'planted').state.phase).toBe('freeze');
    expect(step(live(), BOTH.alive, 'defused').state.phase).toBe('live');
  });
});
