export function boothPeriodLabel(period) {
  if (!period) return '—';
  if (period === 5) return 'OT';
  return period > 5 ? `${period - 4}OT` : `Q${period}`;
}

export function boothEdge(period, key, away, home) {
  if (period < 2 || key === 'poss_est' || !Number.isFinite(away) || !Number.isFinite(home)) return null;
  if (away === home) return 'even';
  const lowerWins = key === 'to' || key === 'tov_pct';
  return (away > home) !== lowerWins ? 'away' : 'home';
}

export function boothFreshness(fetchedAt, now) {
  if (!fetchedAt) return 'missing';
  const age = now - fetchedAt;
  if (age > 300000) return 'delayed';
  return age > 75000 ? 'late' : 'current';
}

export function boothFoulWatch(teams, players, plays, period) {
  const minimumPeriod = Math.min(period, 4);
  const counts = new Map(teams.map(team => [team.team_id, 0]));
  const hasPlays = period > 0 && plays.some(play => Number(play.period?.number) > 0);
  if (hasPlays) {
    for (const play of plays) {
      const q = Number(play.period?.number);
      const id = String(play.team?.id);
      const foul = /^\s*(?:personal|shooting|offensive|defensive|technical|flagrant(?:\s*[12])?|intentional|loose\s*ball|team)?\s*foul(?:\s*[12])?\s*$/i.test(play.type?.text ?? '');
      if (q >= minimumPeriod && q <= period && foul && counts.has(id)) counts.set(id, counts.get(id) + 1);
    }
  }
  return teams.map(team => {
    const id = team.team_id;
    const opponent = teams.find(other => other.team_id !== id);
    return {
      teamId: id,
      players: players.filter(player => player.team_id === id && player.pf >= 3),
      teamFouls: hasPlays ? counts.get(id) : null,
      bonus: hasPlays && opponent ? counts.get(opponent.team_id) >= 5 : null,
    };
  });
}

export function boothDroughts(teams, droughts) {
  return teams.flatMap(team => {
    const seconds = droughts?.[team.team_id];
    return seconds >= 180 ? [{teamId: team.team_id, seconds}] : [];
  });
}

export function latestWinProbability(samples) {
  if (!Array.isArray(samples)) return null;
  const latest = samples.findLast(sample =>
    Number.isFinite(sample?.homeWinPercentage) && sample.homeWinPercentage >= 0 && sample.homeWinPercentage <= 1);
  if (!latest) return null;
  const home = Math.round(latest.homeWinPercentage * 100);
  return {home, away: 100 - home};
}
