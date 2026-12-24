import { gameOptionData } from './game-option.mjs';
import { chronological } from './statpack.mjs';
import { teamContextById } from './team-context.mjs';

function teamIdentity({ team_id, team, shortName }) {
  return { team_id, team, shortName };
}

export function adaptBoothBox(model) {
  if (!model) return null;
  return {
    teams: model.teams.map(team => ({
      ...teamIdentity(team),
      fgm: team.fgm, fga: team.fga, tpm: team.tpm, tpa: team.tpa, ftm: team.ftm, fta: team.fta,
      efg_pct: team.efg_pct, ts_pct: team.ts_pct, tov_rate: team.tov_pct, oreb_pct: team.orb_pct,
      reb: team.reb, oreb: team.oreb, dreb: team.dreb, ast: team.ast, tov: team.to,
      bench_points: team.bench_points, poss: team.poss_est,
    })),
    players: model.players.map(({ id, team_id, name, pf }) => ({ id, team_id, name, fouls: pf })),
  };
}

export function adaptBoothGame(model) {
  if (!model) return null;
  return {
    teams: model.teams.map(teamIdentity),
    period: model.status.period,
    winProbability: model.winProbability,
    insights: model.insights,
    plays: chronological(model.plays).reverse().map(play => ({
      id: String(play.id),
      team_id: play.team?.id == null ? null : String(play.team.id),
      period: Number(play.period?.number) || null,
      clock: play.clock?.displayValue || null,
      text: play.text ?? null,
      isFoul: /^\s*(?:personal|shooting|offensive|defensive|technical|flagrant(?:\s*[12])?|intentional|loose\s*ball|team)?\s*foul(?:\s*[12])?\s*$/i.test(play.type?.text ?? ''),
    })),
  };
}

export function adaptBoothSlate(events) {
  return events.map(event => ({
    ...gameOptionData(event, 'dark'),
    ranked: [...teamContextById(event.competitions?.[0], null).values()].some(team => team.rank !== null),
  }));
}
