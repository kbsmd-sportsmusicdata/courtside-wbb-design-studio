"use client";
import { memo } from 'react';
import { brandingByTeam } from '../lib/team-branding.mjs';
import { competitionTeams, gameStatus as readGameStatus } from '../lib/statpack.mjs';
import { closeFourthQuarter } from '../lib/scoring-momentum.mjs';
import { TeamMark } from './team-branding';
import type { BrandableTeam } from './team-branding';

export const GameOption = memo(function GameOption({ event, selected, choose }: {
  event: any; selected: boolean; choose: (id: string) => void;
}) {
  const competition = event.competitions?.[0];
  const teams: (BrandableTeam & { ppg: number | null })[] = competitionTeams(competition);
  const branding = brandingByTeam(competition);
  const status = event.status?.type;
  const hasMatchupTeams = teams.length === 2 && teams.every(team => team.team);
  const matchup = event.shortName || event.name || (hasMatchupTeams ? `${teams[0].team} at ${teams[1].team}` : 'Game');
  const score = status?.state !== 'pre' && teams.length ? ` · ${teams.map(team => team.ppg ?? '—').join('–')}` : '';
  const gameClock = readGameStatus({ ...competition, status: { ...competition?.status, ...event.status } });
  const closeGame = closeFourthQuarter(gameClock, teams.map(team => team.ppg));
  const gameStatus = `${status?.shortDetail ?? 'Scheduled'}${score}${closeGame ? ' · Close game' : ''}`;

  return <button className={`game-option${selected ? ' selected' : ''}`} aria-label={`${matchup} ${gameStatus}`} aria-pressed={selected} onClick={() => choose(String(event.id))}>
    {hasMatchupTeams ? (
      <span className="game-matchup" aria-hidden="true">
        <span><TeamMark team={teams[0]} brand={branding.get(teams[0].team_id)} compact />{teams[0].team}</span>
        <span className="game-at">@</span>
        <span><TeamMark team={teams[1]} brand={branding.get(teams[1].team_id)} compact />{teams[1].team}</span>
      </span>
    ) : <span>{matchup}</span>}
    <small>{gameClock.state === 'in' && <i aria-hidden="true" className={`live-dot${closeGame ? ' close-game' : ''}`} />}{gameStatus}</small>
  </button>;
});
