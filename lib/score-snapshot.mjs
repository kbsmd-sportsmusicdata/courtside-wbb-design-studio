import { competitionTeams, num } from './statpack.mjs';
import { readGameState } from './game-state.mjs';

function readScore(competition, source, fetchedAt, event) {
  const teams = competitionTeams(competition).map(({ppg, ...team}) => ({...team, pts: ppg}));
  if (teams.length !== 2) return null;
  // The tip-off time as one ISO string, whichever feed it came from.
  const tip = competition.date ?? event?.date, date = tip ? new Date(tip).toISOString() : null;
  return {teams, status: readGameState(competition, event), source, fetchedAt, date};
}

export function scoreCandidates({scoreboard, summary}, eventId) {
  const event = scoreboard.data?.events?.find(event => String(event.id) === eventId);
  const summaryScore = readScore(summary.data?.header?.competitions?.[0], 'summary', summary.fetchedAt);
  const boardScore = readScore(event?.competitions?.[0], 'scoreboard', scoreboard.fetchedAt, event);
  const boxScore = summaryScore && {...summaryScore, teams: summaryScore.teams.map(team => {
    const groups = summary.data.boxscore?.players ?? [];
    const playerTotals = groups.find(group => String(group.team?.id) === team.team_id)?.statistics?.[0];
    const points = num(playerTotals?.totals?.[playerTotals.keys?.indexOf('points')]);
    return {...team, pts: points ?? team.pts};
  })};
  return {score: (scoreboard.errors ? null : boardScore) ?? summaryScore, summaryScore, boxScore};
}

function validPoints(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function addsUp(team, period) {
  if (!validPoints(team.pts)) return false;
  for (let i = 0; i < period - 1; i++) {
    if (!validPoints(team.lines[i])) return false;
  }
  return team.lines.every(value => value == null || validPoints(value)) &&
    team.lines.reduce((sum, value) => sum + (value ?? 0), 0) === team.pts;
}

function repairQuarter(team, period) {
  const previous = team.lines.slice(0, period - 1);
  if (previous.length !== period - 1 || !previous.every(validPoints)) return null;
  const current = team.pts - previous.reduce((sum, pts) => sum + pts, 0);
  return validPoints(team.pts) && validPoints(current) ? {...team, lines: [...previous, current]} : null;
}

export function reconcileScore(previous, candidate, mismatchPolls) {
  if (candidate.status.state === 'pre' && candidate.teams.every(team => (team.pts == null || team.pts === 0) && !team.lines.some(Boolean))) {
    return {score: candidate, mismatchPolls: 0, scoreUpdating: false};
  }
  const period = candidate.status.period;
  if (period > 0 && candidate.teams.every(team => addsUp(team, period))) {
    return {score: candidate, mismatchPolls: 0, scoreUpdating: false};
  }

  const count = mismatchPolls + 1;
  const repaired = count >= 3 && period > 0 && candidate.teams.map(team => repairQuarter(team, period));
  // The scorebug always reads the competitor score, even before the quarter cells catch up. A missing score
  // is not zero, so then the last one stays.
  const score = repaired && repaired.every(Boolean) ? {...candidate, teams: repaired} :
    candidate.teams.every(team => validPoints(team.pts)) ? candidate :
    previous ?? {...candidate, fetchedAt: null, status: {...candidate.status, clock: '', detail: '', label: 'Score unavailable', live: false},
      teams: candidate.teams.map(team => ({...team, pts: null, lines: []}))};
  return {score, mismatchPolls: count, scoreUpdating: true};
}

export function compareScores(score, summary) {
  if (!score || !summary) return null;
  const pairs = score.teams.map(team => [team.pts, summary.teams.find(other => other.team_id === team.team_id)?.pts]);
  if (!pairs.every(pair => pair.every(validPoints))) return null;
  return pairs.every(([selected, box]) => selected === box);
}
