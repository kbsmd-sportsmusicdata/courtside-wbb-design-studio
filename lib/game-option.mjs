import { brandingByTeam } from './team-branding.mjs';
import { competitionTeams, gameStatus } from './statpack.mjs';
import { closeFourthQuarter } from './scoring-momentum.mjs';

export function gameOptionData(event, surface = 'light') {
  const competition = event.competitions?.[0];
  const teams = competitionTeams(competition);
  const branding = brandingByTeam(competition, undefined, surface);
  const status = event.status?.type;
  const hasMatchupTeams = teams.length === 2 && teams.every(team => team.team);
  const label = event.shortName || event.name || (hasMatchupTeams ? `${teams[0].team} at ${teams[1].team}` : 'Game');
  const score = status?.state !== 'pre' && teams.length ? ` · ${teams.map(team => team.ppg ?? '—').join('–')}` : '';
  const gameClock = gameStatus({ ...competition, status: { ...competition?.status, ...event.status } });
  const closeGame = closeFourthQuarter(gameClock, teams.map(team => team.ppg));
  const statusLabel = `${status?.shortDetail ?? 'Scheduled'}${score}${closeGame ? ' · Close game' : ''}`;
  return { id: String(event.id), label, teams, branding, hasMatchupTeams, statusLabel, state: gameClock.state, closeGame };
}
