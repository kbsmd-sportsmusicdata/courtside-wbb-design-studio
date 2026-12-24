import { gameScore } from '../player-spotlight.mjs';
import { teamContextById } from '../team-context.mjs';

const shotPair = (text, made, attempts) => {
  if (Number.isFinite(made) && Number.isFinite(attempts)) return [made, attempts];
  const match = typeof text === 'string' && text.match(/^(\d+)\s*-\s*(\d+)$/);
  return match ? [Number(match[1]), Number(match[2])] : [null, null];
};

export function visualInput(model, raw) {
  const rawPlayers = new Map();
  for (const group of raw?.boxscore?.players ?? []) {
    for (const row of group.statistics?.[0]?.athletes ?? []) {
      rawPlayers.set(`${group.team.id}:${row.athlete.id}`, row);
    }
  }
  const rawTeams = new Map((raw?.boxscore?.teams ?? []).map(entry => [String(entry.team.id), entry.team]));
  const players = (model.boxScorePlayers ?? model.players ?? []).map(player => {
    const [fgm, fga] = shotPair(player.fg, player.fgm, player.fga);
    const [tpm, tpa] = shotPair(player.tp, player.tpm, player.tpa);
    const [ftm, fta] = shotPair(player.ft, player.ftm, player.fta);
    const row = rawPlayers.get(player.id);
    const athlete = row?.athlete;
    const normalized = {...player, starter: player.starter ?? Boolean(row?.starter), fgm, fga, tpm, tpa, ftm, fta,
      photo: athlete?.headshot?.href ?? null, shortName: athlete?.shortName ?? null};
    return {...normalized, game_score: gameScore({...normalized, pts: player.ppg, ast: player.apg, tov: player.to})};
  });
  const context = teamContextById(null, raw);
  return {
    eventId: model.eventId,
    stats_source: model.stats_source,
    roster: [...rawPlayers.entries()].map(([id, row]) => ({
      id, athlete_id: String(row.athlete.id), team_id: id.split(':')[0],
      starter: Boolean(row.starter), name: row.athlete.displayName ?? '', shortName: row.athlete.shortName ?? null,
      position: row.athlete.position?.abbreviation ?? '', photo: row.athlete.headshot?.href ?? null,
    })),
    status: {...model.status},
    teams: model.teams.map(team => ({...team, school: context.get(team.team_id)?.school ?? team.shortName,
      alternateColor: rawTeams.get(team.team_id)?.alternateColor ?? null})),
    players,
  };
}
