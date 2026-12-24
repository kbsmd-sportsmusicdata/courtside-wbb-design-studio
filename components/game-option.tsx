"use client";
import { memo } from 'react';
import { gameOptionData } from '../lib/game-option.mjs';
import { TeamMark, type BrandableTeam, type TeamBranding } from './team-branding';

export type GameOptionViewData = {
  id: string;
  label: string;
  teams: BrandableTeam[];
  branding: TeamBranding;
  hasMatchupTeams: boolean;
  statusLabel: string;
  state: string;
  closeGame: boolean;
};

export function GameOptionView({ game, selected, choose }: {
  game: GameOptionViewData; selected: boolean; choose: (id: string) => void;
}) {
  const { id, label, teams, branding, hasMatchupTeams, statusLabel, state, closeGame } = game;
  return <button className={`game-option${selected ? ' selected' : ''}`} aria-label={`${label} ${statusLabel}`} aria-pressed={selected} onClick={() => choose(id)}>
    {hasMatchupTeams ? (
      <span className="game-matchup" aria-hidden="true">
        <span><TeamMark team={teams[0]} brand={branding.get(teams[0].team_id)} compact />{teams[0].team}</span>
        <span className="game-at">@</span>
        <span><TeamMark team={teams[1]} brand={branding.get(teams[1].team_id)} compact />{teams[1].team}</span>
      </span>
    ) : <span>{label}</span>}
    <small>{state === 'in' && <i aria-hidden="true" className={`live-dot${closeGame ? ' close-game' : ''}`} />}{statusLabel}</small>
  </button>;
}

export const GameOption = memo(function GameOption({ event, selected, choose }: {
  event: any; selected: boolean; choose: (id: string) => void;
}) {
  return <GameOptionView game={gameOptionData(event)} selected={selected} choose={choose}/>;
});
