export function gameScore({pts,fgm,fga,ftm,fta,oreb,dreb,stl,ast,blk,pf,tov}) {
  if (![pts,fgm,fga,ftm,fta,oreb,dreb,stl,ast,blk,pf,tov].every(Number.isFinite)) return null;
  return (10*pts + 4*fgm - 7*fga - 4*(fta-ftm) + 7*oreb + 3*dreb + 10*stl + 7*ast + 7*blk - 4*pf - 10*tov) / 10;
}

export function spotlightPlayers(teams, players, playerId = '') {
  const points = (a,b) => (b.ppg ?? -Infinity) - (a.ppg ?? -Infinity);
  const minutes = (a,b) => (b.min ?? -Infinity) - (a.min ?? -Infinity);
  const groups = teams.map(team => ({
    team,
    players: players.filter(player => player.team_id === team.team_id).sort((a,b) => points(a,b) || minutes(a,b)),
  }));
  const player = playerId
    ? players.find(p => p.id === playerId)
    : [...players].sort((a,b) => points(a,b) ||
        (b.game_score ?? -Infinity) - (a.game_score ?? -Infinity) || minutes(a,b))[0];
  return {groups, player, selectedId: playerId || player?.id || ''};
}
