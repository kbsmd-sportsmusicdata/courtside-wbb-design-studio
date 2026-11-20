"use client";

import { Fragment, useMemo } from 'react';
import { orderBoxScorePlayers } from '../lib/player-participation.mjs';
import type { BrandableTeam, TeamBranding } from './team-branding';
import { accentStyle, TeamMark } from './team-branding';
import { number, percent, Table } from './statpack';

type Player = {
  id: string; team_id: string; name: string; jersey: string; position: string; starter: boolean; participation: 'starter' | 'bench' | 'dnp';
  min: number | null; ppg: number | null; rpg: number | null; apg: number | null;
  fg: string; tp: string; ft: string; to: number | null; pf: number | null;
  stl: number | null; blk: number | null; ts_pct: number | null; usage: number | null;
};
type BoxTeam = BrandableTeam & { home_away?: string };

const columns: [string, (player: Player) => string][] = [
  ['MIN', p => number(p.min, 1)], ['PTS', p => number(p.ppg)], ['REB', p => number(p.rpg)], ['AST', p => number(p.apg)],
  ['FG', p => p.fg], ['3PT', p => p.tp], ['FT', p => p.ft], ['TO', p => number(p.to)], ['PF', p => number(p.pf)],
  ['STL', p => number(p.stl)], ['BLK', p => number(p.blk)], ['TS%', p => percent(p.ts_pct)],
  ['Usage', p => p.usage == null ? '—' : `${number(p.usage, 1)}%`],
];

export function PlayerBoxScore({ teams, players, branding, teamFilter, setTeamFilter, onSelect, isFinal }: {
  teams: BoxTeam[]; players: Player[]; branding: TeamBranding; teamFilter: string;
  setTeamFilter: (team: string) => void; onSelect: (player: string) => void; isFinal: boolean;
}) {
  const visibleTeams = teams.filter(team => !teamFilter || team.team_id === teamFilter);
  const sortedPlayers: Player[] = useMemo(() => orderBoxScorePlayers(players), [players]);
  const groupLabel = { starter: 'Starters', bench: 'Bench', dnp: isFinal ? 'Did not play' : 'Yet to enter' };
  return <section className="player-box" aria-labelledby="player-box-title">
    <div className="section-heading player-box-heading">
      <h2 id="player-box-title">Player box score</h2>
      <label>Team <select value={teamFilter} onChange={event => setTeamFilter(event.target.value)}>
        <option value="">Both teams</option>
        {teams.map(team => <option key={team.team_id} value={team.team_id}>{team.shortName || team.team}</option>)}
      </select></label>
    </div>
    <div className={`player-box-grid${visibleTeams.length === 2 ? ' two-teams' : ''}`}>
      {visibleTeams.map(team => {
        const brand = branding.get(team.team_id);
        const label = team.shortName || team.team;
        const teamPlayers = sortedPlayers.filter(p => p.team_id === team.team_id);
        return <section key={team.team_id} className="panel player-team-table" style={accentStyle(brand)} aria-labelledby={`player-team-${team.team_id}`}>
          <header className="player-team-heading">
            <TeamMark team={team} brand={brand} compact />
            <h3 id={`player-team-${team.team_id}`}>{label}</h3>
            {team.home_away && <span>{team.home_away === 'home' ? 'Home' : 'Away'}</span>}
          </header>
          {teamPlayers.length ? <Table label={`${label} player game totals`} headers={['Player', ...columns.map(([name]) => name)]} scrollable>
            {teamPlayers.map((player, index) => {
              const detail = [player.jersey !== '' && player.jersey != null ? `#${player.jersey}` : '', player.position].filter(Boolean).join(' · ');
              const unused = player.participation === 'dnp';
              const showGroup = teamPlayers[index - 1]?.participation !== player.participation;
              return <Fragment key={player.id}>
                {showGroup && <tr className="player-group-row"><td colSpan={columns.length + 1}><span>{groupLabel[player.participation]}</span></td></tr>}
                <tr>
                  <th scope="row">
                    {unused ? <span className="player-name">{player.name}</span> : <button className="text-button player-name" onClick={() => onSelect(player.id)}>{player.name}{player.starter ? ' *' : ''}</button>}
                    {detail && <span className="player-identity">{detail}</span>}
                  </th>
                  {columns.map(([name, format]) => <td key={name}>{unused ? name === 'MIN' && isFinal ? 'DNP' : '—' : format(player)}</td>)}
                </tr>
              </Fragment>;
            })}
          </Table> : <p className="empty">Player box score not available yet.</p>}
        </section>;
      })}
    </div>
    <p className="note">* Starter · Players are ordered by minutes within each group. Select a player who entered to open their spotlight.</p>
  </section>;
}
