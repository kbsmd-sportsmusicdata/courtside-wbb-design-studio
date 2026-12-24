// The score margin by game clock, built from scoring plays (handoff B1 and D3).
import { elapsedGameSeconds } from './scoring-momentum.mjs';
import { periodEnd } from './game-flow.mjs';

const RUN_POINTS = 8;

/**
 * Score after each scoring play, ending on the header score at the current clock.
 * Null when there is nothing to draw, or a scoring play can't be placed.
 */
export function marginSeries(plays, teams, status) {
  const away = teams?.find(team => team.home_away === 'away');
  const home = teams?.find(team => team.home_away === 'home');
  if (!away || !home || !status || status.state === 'pre') return null;
  const scoring = [];
  for (const play of plays ?? []) {
    const value = Number(play.scoreValue);
    if (!play.scoringPlay || !(value > 0)) continue;
    const period = Number(play.period?.number), clock = play.clock?.displayValue;
    const t = elapsedGameSeconds(period, clock);
    const teamId = String(play.team?.id);
    if (t === null || (teamId !== away.team_id && teamId !== home.team_id)) return null;
    scoring.push({t, period, clock, team_id: teamId, value});
  }
  if (!scoring.length) return null;
  scoring.sort((a, b) => a.t - b.t);

  // The header score wins: plays that run ahead of it wait for the next poll.
  const known = Number.isFinite(away.pts) && Number.isFinite(home.pts);
  const sum = side => scoring.reduce((total, play) => total + (play.team_id === side.team_id ? play.value : 0), 0);
  while (known && scoring.length && (sum(away) > away.pts || sum(home) > home.pts)) scoring.pop();
  if (!scoring.length) return null;
  // Teams whose points aren't all in the plays. After the game that means plays are missing.
  const behind = known ? [away, home].filter(side => sum(side) < side.pts).map(side => side.team_id) : [];
  if (behind.length && status.state === 'post') return null;

  const score = {away: 0, home: 0};
  const points = [{t: 0, away: 0, home: 0, team_id: null, period: 1, clock: '10:00'}];
  for (const {value, ...play} of scoring) {
    score[play.team_id === home.team_id ? 'home' : 'away'] += value;
    points.push({...play, ...score});
  }

  const last = points.at(-1);
  const periods = Math.max(4, status.period || 0, last.period);
  const now = status.state === 'post' ? periodEnd(periods) : elapsedGameSeconds(status.period, status.clock);
  const end = now !== null && now >= last.t
    ? {t: now, period: status.state === 'post' ? periods : status.period, clock: status.state === 'post' ? '0:00' : status.clock}
    : {t: last.t, period: last.period, clock: last.clock};
  const header = known ? {away: away.pts, home: home.pts} : score;
  points.push({...end, ...header, team_id: null});
  return {periods, through: end.t, points, behind};
}

const moment = ({t, period, clock}) => ({t, period, clock});

/** The header's score teams, with each one's team box beside it for the no-plays tiles. */
export function trackerTeams(teams, boxTeams) {
  return (teams ?? []).map(team => ({...boxTeams?.find(box => box.team_id === team.team_id), ...team}));
}

export function marginStats(series, teams) {
  if (!series) return null;
  const {points, through} = series;
  const home = teams.find(team => team.home_away === 'home').team_id;
  const away = teams.find(team => team.home_away === 'away').team_id;
  const margin = point => point.home - point.away;

  let largestAt = null;
  points.forEach((point, i) => {
    if (largestAt === null || Math.abs(margin(point)) > Math.abs(margin(points[largestAt]))) largestAt = i;
  });
  const top = points[largestAt], lead = Math.abs(margin(top));
  const largest = lead ? {margin: lead, team_id: margin(top) > 0 ? home : away, ...moment(top)} : null;

  // The trailing team's smallest deficit after the leader's largest lead.
  let closest = null, passed = false;
  if (largest) {
    const sign = largest.team_id === home ? 1 : -1;
    for (const point of points.slice(largestAt + 1)) {
      const gap = sign * margin(point);
      // Once the trailing team has gone ahead there is no "closest" to report.
      if (gap < 0) { closest = null; passed = true; break; }
      if (gap < lead && (!closest || gap < closest.margin))
        closest = {margin: gap, team_id: sign > 0 ? away : home, ...moment(point)};
    }
  }

  let leadChanges = 0, ahead = 0;
  const led = {[home]: 0, [away]: 0};
  points.forEach((point, i) => {
    const sign = Math.sign(margin(point));
    if (sign && ahead && sign !== ahead) leadChanges++;
    if (sign) ahead = sign;
    const until = points[i + 1]?.t ?? through;
    if (sign) led[sign > 0 ? home : away] += until - point.t;
  });
  const share = Object.fromEntries(Object.entries(led).map(([id, seconds]) => [id, through ? seconds / through : 0]));

  const plays = points.filter(point => point.team_id);
  /** @type {{team_id: string, points: number, from: {t: number, period: number, clock: string}, to?: {t: number, period: number, clock: string}}[]} */
  const runs = [];
  let run = null;
  for (const point of plays) {
    const previous = points[points.indexOf(point) - 1];
    const scored = point.team_id === home ? point.home - previous.home : point.away - previous.away;
    if (run?.team_id !== point.team_id) runs.push(run = {team_id: point.team_id, points: 0, from: moment(point)});
    run.points += scored;
    run.to = moment(point);
  }

  let drought = null;
  for (const teamId of [away, home]) {
    let from = points[0];
    // A team with points missing from the plays may have scored since its last one.
    const stops = [...plays.filter(point => point.team_id === teamId), ...(series.behind?.includes(teamId) ? [] : [points.at(-1)])];
    for (const to of stops) {
      if (!drought || to.t - from.t > drought.seconds)
        drought = {team_id: teamId, seconds: to.t - from.t, from: moment(from), to: moment(to)};
      from = to;
    }
  }

  return {largest, closest, passed, leadChanges, share, drought,
    runs: /** @type {Required<typeof runs[number]>[]} */ (runs.filter(entry => entry.points >= RUN_POINTS)),
    end: {margin: margin(points.at(-1)), ...moment(points.at(-1))}};
}
