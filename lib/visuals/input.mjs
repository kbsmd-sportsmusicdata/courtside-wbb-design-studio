const shotPair = (text, made, attempts) => {
  if (Number.isFinite(made) && Number.isFinite(attempts)) return [made, attempts];
  const match = typeof text === 'string' && text.match(/^(\d+)\s*-\s*(\d+)$/);
  return match ? [Number(match[1]), Number(match[2])] : [null, null];
};

function gameScore(player) {
  const {ppg, fgm, fga, ftm, fta, oreb, dreb, stl, apg, blk, pf, to} = player;
  if (![ppg, fgm, fga, ftm, fta, oreb, dreb, stl, apg, blk, pf, to].every(Number.isFinite)) return null;
  return (10 * ppg + 4 * fgm - 7 * fga - 4 * (fta - ftm) + 7 * oreb + 3 * dreb +
    10 * stl + 7 * apg + 7 * blk - 4 * pf - 10 * to) / 10;
}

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
    return {...normalized, game_score: gameScore(normalized)};
  });
  return {
    eventId: model.eventId,
    stats_source: model.stats_source,
    roster: [...rawPlayers.entries()].map(([id, row]) => ({
      id, athlete_id: String(row.athlete.id), team_id: id.split(':')[0],
      starter: Boolean(row.starter), name: row.athlete.displayName ?? '', shortName: row.athlete.shortName ?? null,
      position: row.athlete.position?.abbreviation ?? '', photo: row.athlete.headshot?.href ?? null,
    })),
    status: {...model.status},
    teams: model.teams.map(team => ({...team, alternateColor: rawTeams.get(team.team_id)?.alternateColor ?? null})),
    players,
  };
}
