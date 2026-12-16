'use client';

import type { Team } from '@tactical/shared';
import { uz } from '@/i18n/uz';
import { useHudStore } from '@/stores/hudStore';

const teamName = (team: Team): string => (team === 'attack' ? uz.rounds.attack : uz.rounds.defense);
const otherTeamName = (team: Team): string => teamName(team === 'attack' ? 'defense' : 'attack');

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Score, round and clock at the top of the screen (rounds mode, D-034). */
function Scoreboard() {
  const round = useHudStore((s) => s.hud.round?.round ?? 0);
  const maxRounds = useHudStore((s) => s.hud.round?.maxRounds ?? 0);
  const secondsLeft = useHudStore((s) => s.hud.round?.secondsLeft ?? 0);
  const phase = useHudStore((s) => s.hud.round?.phase ?? 'freeze');
  const playerTeam = useHudStore((s) => s.hud.round?.playerTeam ?? 'attack');
  const playerScore = useHudStore((s) => s.hud.round?.playerScore ?? 0);
  const enemyScore = useHudStore((s) => s.hud.round?.enemyScore ?? 0);
  const showClock = phase === 'freeze' || phase === 'live';
  return (
    <div className="absolute left-1/2 top-3 -translate-x-1/2 rounded-sm bg-black/45 px-4 py-2 text-center" data-testid="round-panel">
      <div className="flex items-center gap-3 text-sm">
        <span className="text-hud-dim">
          {uz.rounds.you} · {teamName(playerTeam)}
        </span>
        <span className="text-2xl tabular-nums" data-testid="round-score">
          {playerScore} : {enemyScore}
        </span>
        <span className="text-hud-dim">
          {otherTeamName(playerTeam)} · {uz.rounds.enemy}
        </span>
      </div>
      <div className="text-xs text-hud-dim">
        <span data-testid="round-number">
          {uz.rounds.round} {round}/{maxRounds}
        </span>
        {showClock && (
          <span className={`ml-3 tabular-nums ${phase === 'live' && secondsLeft <= 10 ? 'text-red-400' : ''}`} data-testid="round-clock">
            {clock(secondsLeft)}
          </span>
        )}
      </div>
    </div>
  );
}

/** Message in the middle of the screen: get ready, the round's result, the match result. Nothing while live. */
function Banner() {
  const phase = useHudStore((s) => s.hud.round?.phase ?? 'live');
  const round = useHudStore((s) => s.hud.round?.round ?? 0);
  const secondsLeft = useHudStore((s) => s.hud.round?.secondsLeft ?? 0);
  const won = useHudStore((s) => s.hud.round?.lastRoundWon ?? null);
  const reason = useHudStore((s) => s.hud.round?.lastReason ?? null);
  const matchResult = useHudStore((s) => s.hud.round?.matchResult ?? null);
  const playerScore = useHudStore((s) => s.hud.round?.playerScore ?? 0);
  const enemyScore = useHudStore((s) => s.hud.round?.enemyScore ?? 0);

  let title: string | null = null;
  let detail: string | null = null;
  let tone = 'text-hud';
  if (phase === 'freeze') {
    title = `${uz.rounds.round} ${round} — ${uz.rounds.getReady}`;
    detail = String(secondsLeft);
  } else if (phase === 'roundEnd' && won !== null) {
    title = won ? uz.rounds.roundWon : uz.rounds.roundLost;
    tone = won ? 'text-emerald-300' : 'text-red-300';
    detail =
      reason === 'time' ? uz.rounds.reasons.time : won ? uz.rounds.reasons.eliminationWon : uz.rounds.reasons.eliminationLost;
  } else if (phase === 'matchEnd') {
    title = matchResult === 'win' ? uz.rounds.matchWin : matchResult === 'loss' ? uz.rounds.matchLoss : uz.rounds.matchDraw;
    tone = matchResult === 'win' ? 'text-emerald-300' : matchResult === 'loss' ? 'text-red-300' : 'text-hud';
    detail = `${playerScore} : ${enemyScore} · ${uz.rounds.matchEndHint}`;
  }
  if (title === null) return null;
  return (
    <div className="absolute left-1/2 top-[28%] -translate-x-1/2 rounded-sm bg-black/50 px-6 py-3 text-center" data-testid="round-banner">
      <div className={`text-2xl uppercase tracking-widest ${tone}`} data-testid="round-banner-title">
        {title}
      </div>
      {detail && (
        <div className="mt-1 text-sm text-hud-dim" data-testid="round-banner-detail">
          {detail}
        </div>
      )}
    </div>
  );
}

/** Round HUD (rounds mode only). */
export function RoundPanel() {
  const active = useHudStore((s) => s.hud.round !== null);
  if (!active) return null;
  return (
    <>
      <Scoreboard />
      <Banner />
    </>
  );
}
