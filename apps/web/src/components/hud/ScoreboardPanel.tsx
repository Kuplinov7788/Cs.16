'use client';

import { useShallow } from 'zustand/react/shallow';
import type { Team } from '@tactical/shared';
import type { ScoreboardRow } from '@/game/runtime/types';
import { uz } from '@/i18n/uz';
import { useHudStore } from '@/stores/hudStore';

const teamName = (team: Team): string => (team === 'attack' ? uz.rounds.attack : uz.rounds.defense);
const rowName = (row: ScoreboardRow): string =>
  row.isPlayer ? uz.hud.you : (uz.hud.targetNames[row.id] ?? uz.hud.unknownTarget);

function TeamTable({ team, rows, score, testId }: { team: Team; rows: readonly ScoreboardRow[]; score: number; testId: string }) {
  return (
    <section data-testid={testId}>
      <div className="flex justify-between border-b border-stone-700 pb-1 text-xs uppercase tracking-widest text-hud-dim">
        <span>{teamName(team)}</span>
        <span className="tabular-nums text-hud">{score}</span>
      </div>
      <table className="mt-1 w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] text-stone-500">
            <th className="font-normal">{uz.scoreboard.player}</th>
            <th className="w-16 text-right font-normal">{uz.scoreboard.kills}</th>
            <th className="w-16 text-right font-normal">{uz.scoreboard.deaths}</th>
            <th className="w-20 text-right font-normal">{uz.scoreboard.money}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={row.isPlayer ? 'text-hud' : row.alive ? 'text-stone-200' : 'text-stone-500'}
              data-testid={`scoreboard-row-${row.id}`}
            >
              <td>
                {rowName(row)}
                {!row.alive && <span className="ml-2 text-[11px]">· {uz.scoreboard.down}</span>}
              </td>
              <td className="text-right tabular-nums">{row.kills}</td>
              <td className="text-right tabular-nums">{row.deaths}</td>
              <td className="text-right tabular-nums">{row.money === null ? '—' : `${uz.economy.currency}${row.money}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** The scoreboard while Tab is held (rounds mode, D-037): both sides, this match's kills and deaths. */
export function ScoreboardPanel() {
  const rows = useHudStore(useShallow((s) => s.hud.round?.scoreboard?.rows ?? []));
  const open = useHudStore((s) => (s.hud.round?.scoreboard ?? null) !== null);
  const round = useHudStore((s) => s.hud.round?.round ?? 0);
  const maxRounds = useHudStore((s) => s.hud.round?.maxRounds ?? 0);
  const playerScore = useHudStore((s) => s.hud.round?.playerScore ?? 0);
  const enemyScore = useHudStore((s) => s.hud.round?.enemyScore ?? 0);
  const playerTeam = useHudStore((s) => s.hud.round?.playerTeam ?? 'attack');
  if (!open) return null;
  const enemyTeam: Team = playerTeam === 'attack' ? 'defense' : 'attack';
  return (
    <div
      className="absolute left-1/2 top-[18%] w-[30rem] -translate-x-1/2 rounded-sm border border-stone-700/70 bg-black/85 px-5 py-4"
      data-testid="scoreboard"
    >
      <div className="mb-3 flex justify-between text-xs uppercase tracking-[0.3em] text-stone-500">
        <span>{uz.scoreboard.title}</span>
        <span>
          {uz.rounds.round} {round}/{maxRounds}
        </span>
      </div>
      <div className="space-y-4">
        <TeamTable team={playerTeam} rows={rows.filter((r) => r.team === playerTeam)} score={playerScore} testId="scoreboard-own" />
        <TeamTable team={enemyTeam} rows={rows.filter((r) => r.team === enemyTeam)} score={enemyScore} testId="scoreboard-enemy" />
      </div>
    </div>
  );
}
