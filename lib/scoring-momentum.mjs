const REGULATION_PERIODS = 4;
const REGULATION_LENGTH = 600;
const OVERTIME_LENGTH = 300;

export function remainingGameSeconds(clock) {
  const value = String(clock ?? '').trim();
  const parts = /^(\d+):([0-5]\d(?:\.\d+)?)$/.exec(value);
  if (parts) return Number(parts[1]) * 60 + Number(parts[2]);
  return /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : null;
}

export function elapsedGameSeconds(period, clock) {
  const quarter = Number(period);
  const remaining = remainingGameSeconds(clock);
  if (!Number.isInteger(quarter) || quarter < 1 || remaining === null) return null;
  const length = quarter <= REGULATION_PERIODS ? REGULATION_LENGTH : OVERTIME_LENGTH;
  if (remaining > length) return null;
  const regulation = Math.min(quarter - 1, REGULATION_PERIODS) * REGULATION_LENGTH;
  const overtime = Math.max(0, quarter - REGULATION_PERIODS - 1) * OVERTIME_LENGTH;
  return regulation + overtime + length - remaining;
}

export function closeFourthQuarter(status, scores) {
  return status.state === 'in' && status.period === 4 && scores.length === 2
    && scores.every(score => Number.isFinite(score) && score >= 0)
    && Math.abs(scores[0] - scores[1]) <= 10;
}

export function scoringMomentum(orderedPlays, teams, status = {}) {
  const metrics = Object.fromEntries(teams.map(team => [team.team_id, { largestLead: 0, longestRun: 0, longestDrought: 0 }]));
  const scores = new Map(teams.map(team => [team.team_id, 0]));
  const lastScored = new Map(teams.map(team => [team.team_id, 0]));
  let latest = null;
  let scoreAnchor = null;
  let missingScorer = false;
  let run = null;

  for (const play of orderedPlays) {
    const time = elapsedGameSeconds(play.period?.number, play.clock?.displayValue);
    if (time !== null) {
      latest = { time, period: Number(play.period.number) };
      if (Number.isFinite(play.homeScore) && Number.isFinite(play.awayScore)) scoreAnchor = play;
    }
    const points = Number(play.scoreValue);
    if (!play.scoringPlay || !Number.isFinite(points) || points <= 0) continue;
    const teamId = String(play.team?.id);
    if (!scores.has(teamId) || time === null) { missingScorer = true; continue; }

    scores.set(teamId, scores.get(teamId) + points);
    const team = metrics[teamId];
    const opponent = teams.find(entry => entry.team_id !== teamId);
    if (opponent) team.largestLead = Math.max(team.largestLead, scores.get(teamId) - scores.get(opponent.team_id));
    team.longestDrought = Math.max(team.longestDrought, time - lastScored.get(teamId));
    lastScored.set(teamId, time);

    if (run?.teamId !== teamId) run = { teamId, points: 0, startedAt: time };
    run.points += points;
    team.longestRun = Math.max(team.longestRun, run.points);
  }

  const hasSummaryScores = teams.length > 0 && teams.every(team => Number.isFinite(team.ppg));
  const matchesSummary = hasSummaryScores && teams.every(team => scores.get(team.team_id) === team.ppg);
  const matchesLastPlay = scoreAnchor && teams.every(team => scores.get(team.team_id) === scoreAnchor[`${team.home_away}Score`]);
  if (!latest || missingScorer || (hasSummaryScores && !matchesSummary && !matchesLastPlay)) {
    return { teamMetrics: {}, droughts: {}, current: null, clockSource: 'unavailable' };
  }

  let through = latest.time;
  let clockSource = 'plays';
  const summaryTime = elapsedGameSeconds(status.period, status.clock);
  if (matchesSummary && status.state === 'post' && status.completed) {
    through = elapsedGameSeconds(Math.max(REGULATION_PERIODS, status.period || 0, latest.period), '0:00');
    clockSource = 'final';
  } else if (matchesSummary && status.state === 'in' && summaryTime !== null && summaryTime >= through) {
    through = summaryTime;
    clockSource = 'summary';
  }

  const droughts = Object.fromEntries(teams.map(team => {
    const seconds = through - lastScored.get(team.team_id);
    metrics[team.team_id].longestDrought = Math.max(metrics[team.team_id].longestDrought, seconds);
    return [team.team_id, seconds];
  }));
  const current = run ? { teamId: run.teamId, points: run.points, duration: through - run.startedAt } : null;
  return { teamMetrics: metrics, droughts, current, clockSource };
}
