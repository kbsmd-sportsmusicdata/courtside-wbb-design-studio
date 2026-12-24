import { usageMapEligibility } from './config.mjs';
import { gameVisuals } from './game-visuals.mjs';

const AWAY_FIRST = {away: 0, home: 1};

function usageData(input, result, lastQuarter) {
  if (input.stats_source === 'rebuilt' && !result.lineups_always_five) return null;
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
  return {points, belowMinimum, unavailable: eligible.length - points.length, minimumMinutes};
}

export function visualData(input, plays, lastQuarter) {
  const result = gameVisuals(input, plays, lastQuarter);
  if (!result) return null;
  const teams = [...input.teams].sort((a, b) => AWAY_FIRST[a.home_away] - AWAY_FIRST[b.home_away])
    .map(({team_id, team, shortName, home_away, fga}) => ({team_id, team, shortName, home_away, fga: fga ?? null}));
  const roster = input.roster?.length ? input.roster : input.players;
  return {
    teams,
    starterCounts: Object.fromEntries(teams.map(team =>
      [team.team, roster.filter(player => player.team_id === team.team_id && player.starter).length])),
    groups: result.V1_starters_bench,
    types: result.V2_points_by_type,
    shotDiet: result.V6h_shot_diet,
    usage: usageData(input, result, lastQuarter),
  };
}
