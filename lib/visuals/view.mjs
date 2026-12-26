import { spotlightPlayers } from '../player-spotlight.mjs';
import { usageMapEligibility } from './config.mjs';
import { gameVisuals } from './game-visuals.mjs';

const AWAY_FIRST = {away: 0, home: 1};

function usageData(input, result, lastQuarter) {
  if (lastQuarter && !result.lineups_always_five) return null;
  const known = new Map([...(input.roster ?? []), ...input.players].map(player => [String(player.athlete_id), player]));
  const rows = Object.entries(result.players).map(([id, stats]) => {
    const player = known.get(id);
    return {
      id, name: stats.name, shortName: player?.shortName ?? null, team_id: player?.team_id,
      usg: stats.rates.usg_pct, ts: stats.rates.ts_pct ?? null,
      min: lastQuarter ? result.court_minutes[id] : stats.min,
      trueShotAttempts: stats.tsa, gameScore: stats.game_score,
    };
  });
  // A quarter's snapshot is measured at the end of that quarter, whatever the clock says now.
  const status = lastQuarter ? {period: lastQuarter, clock: '0:00', state: 'in'} : input.status;
  const {eligible, belowMinimum, minimumMinutes} = usageMapEligibility(rows, status);
  const points = eligible.filter(row => Number.isFinite(row.usg) && Number.isFinite(row.ts));
  // The same counts for each team alone, for the chart's team filter.
  const byTeam = Object.fromEntries(input.teams.map(({team_id}) => {
    const own = usageMapEligibility(rows.filter(row => row.team_id === team_id), status);
    const drawable = own.eligible.filter(row => Number.isFinite(row.usg) && Number.isFinite(row.ts));
    return [team_id, {belowMinimum: own.belowMinimum, unavailable: own.eligible.length - drawable.length}];
  }));
  return {points, belowMinimum, unavailable: eligible.length - points.length, minimumMinutes, byTeam};
}

/** The usage chart for one team, or both when no team is chosen. */
export function usageForTeam(usage, teamId) {
  if (!usage || !teamId) return usage;
  return {...usage, ...usage.byTeam[teamId], points: usage.points.filter(point => point.team_id === teamId)};
}

// The same rule as team logos: a picture loads only from ESPN.
function espnPhoto(value) {
  try {
    const url = new URL(value);
    return url.origin === 'https://a.espncdn.com' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function playerData(input, result, lastQuarter, counted) {
  // Any quarter snapshot is measured from court minutes, so unclear lineups spoil its rates and scores.
  const unclear = Boolean(lastQuarter) && !result.lineups_always_five;
  const started = result.seconds_played > 600;
  const teams = new Map(input.teams.map(team => [team.team_id, team]));
  const known = new Map([...(input.roster ?? []), ...input.players].map(player => [String(player.athlete_id), player]));
  const list = Object.entries(result.players).map(([id, stats]) => {
    const player = known.get(id), team = teams.get(player.team_id);
    const minutes = lastQuarter ? result.court_minutes[id] : stats.min;
    const {rates} = stats;
    // With no plays, what is counted from them is missing rather than zero.
    const fromPlays = value => counted ? value : null;
    const scores = stats.score && !counted
      ? {...stats.score, rim_makes_40: null, corner3_makes_40: null, bad_pass_tov_40: null} : stats.score;
    return {
      id, name: stats.name, team_id: player.team_id, side: AWAY_FIRST[team.home_away], points: player.ppg ?? 0, minutes,
      teamName: team.school, position: player.position ?? '', photo: espnPhoto(player.photo),
      // Chips wait for Q2 and a quarter of the game on court. A recount with unclear lineups has none at all.
      chips: unclear ? 'hidden' : started && minutes >= result.minutes_needed
        ? {stl: rates.stl_40, blk: rates.blk_40, ast: rates.ast_40} : null,
      netRating: stats.net_rtg, onOff: stats.on_off, usage: unclear ? null : rates.usg_pct, ts: rates.ts_pct,
      scores: unclear ? 'hidden' : scores,
      alternateColor: team.alternateColor ?? null, gameScore: stats.game_score, halves: unclear ? null : fromPlays(stats.halves),
      // Raw counts behind each radar point. Someone only a recount knows about has none counted: zero.
      counts: {
        ...Object.fromEntries([['pts', 'ppg'], ['reb', 'rpg'], ['ast', 'apg'], ['stl', 'stl'], ['blk', 'blk'], ['tov', 'to']]
          .map(([name, field]) => [name, player[field] === undefined && lastQuarter ? 0 : player[field] ?? null])),
        rimMade: fromPlays(stats.rim_made), rimAtt: fromPlays(stats.rim_att),
        cornerMade: fromPlays(stats.corner3_made), cornerAtt: fromPlays(stats.corner3_att), badPass: fromPlays(stats.bad_pass_tov),
      },
    };
  });
  // Pickers list players in the app's order: the away team first, then by points, then minutes.
  const away = [...input.teams].sort((a, b) => AWAY_FIRST[a.home_away] - AWAY_FIRST[b.home_away]);
  const byId = new Map(list.map(player => [player.id, player]));
  return spotlightPlayers(away, list.map(player => ({id: player.id, team_id: player.team_id, ppg: player.points, min: player.minutes})))
    .groups.flatMap(group => group.players.map(player => byId.get(player.id)));
}

export function visualData(input, plays, lastQuarter) {
  const result = gameVisuals(input, plays, lastQuarter);
  if (!result) return null;
  const teams = [...input.teams].sort((a, b) => AWAY_FIRST[a.home_away] - AWAY_FIRST[b.home_away])
    .map(({team_id, team, shortName, school, home_away, fga}) => ({team_id, team, shortName, school, home_away, fga: fga ?? null}));
  const roster = input.roster?.length ? input.roster : input.players;
  return {
    teams,
    players: playerData(input, result, lastQuarter, plays.length > 0),
    scoresStarted: result.seconds_played > 600 && result.qualified_players >= 5,
    secondHalfStarted: result.seconds_played > 1200,
    minutesNeeded: result.minutes_needed,
    lineupsClean: plays.length > 0 && result.lineups_always_five,
    starterCounts: Object.fromEntries(teams.map(team =>
      [team.team, roster.filter(player => player.team_id === team.team_id && player.starter).length])),
    groups: result.V1_starters_bench,
    types: result.V2_points_by_type,
    shotDiet: result.V6h_shot_diet,
    usage: usageData(input, result, lastQuarter),
  };
}
