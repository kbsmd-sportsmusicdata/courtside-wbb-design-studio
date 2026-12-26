import { teamRates, trueShooting } from './statpack.mjs';

const boxCounts = () => ({
  ppg: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0,
  oreb: 0, dreb: 0, reb: 0, ast: 0, to: 0, stl: 0, blk: 0, pf: 0,
});

function recordShot(box, attempt, made) {
  if (attempt === 1) {
    box.fta++;
    if (made) box.ftm++;
  } else {
    box.fga++;
    if (made) box.fgm++;
    if (attempt === 3) {
      box.tpa++;
      if (made) box.tpm++;
    }
  }
  if (made) box.ppg += attempt;
}

function countingStat(type, text) {
  if (/dead\s*ball rebound/i.test(type)) return null;
  if (/offensive rebound/i.test(type)) return 'oreb';
  if (/defensive rebound/i.test(type)) return 'dreb';
  if (/turnover/i.test(type) || /\bturnover\b/i.test(text)) return 'to';
  if (/^steal$/i.test(type)) return 'stl';
  if (/block shot|blocked shot/i.test(type)) return 'blk';
  if (/personal\s*foul|technical\s*foul|flagrant\s*foul|offensive\s*foul|shooting\s*foul/i.test(type)) return 'pf';
  return null;
}

function count(box, stat) {
  box[stat]++;
  if (stat === 'oreb' || stat === 'dreb') box.reb++;
}

export function rebuildRecapBox(teams, roster, plays, through) {
  const entries = new Map(teams.map(team => [team.team_id, {
    box: boxCounts(), quarters: Array(through).fill(0),
    starters: new Set(roster.filter(p => p.team_id === team.team_id && p.starter).map(p => p.id)),
  }]));
  const metadata = new Map(roster.map(player => [player.id, player]));
  const players = new Map();
  const covered = new Set();

  function playerFor(teamId, participant) {
    const athlete = participant?.athlete?.id;
    if (athlete == null) return null;
    const id = `${teamId}:${athlete}`;
    if (!players.has(id)) {
      const saved = metadata.get(id);
      players.set(id, {id, athlete_id: String(athlete), team_id: teamId,
        name: saved?.name ?? '', position: saved?.position ?? '', min: saved?.min ?? null, ...boxCounts()});
    }
    return players.get(id);
  }

  for (const play of plays) {
    const period = play.period?.number;
    if (!Number.isInteger(period) || period < 1 || period > through) continue;
    covered.add(period);
    const teamId = String(play.team?.id);
    const entry = entries.get(teamId);
    const made = play.scoringPlay === true;
    if (!entry) {
      if (made || play.shootingPlay) return null;
      continue;
    }

    const type = play.type?.text ?? '';
    const text = play.text ?? '';
    if (play.shootingPlay || made) {
      const attempt = play.pointsAttempted || (/free\s*throw/i.test(type) ? 1 : play.scoreValue);
      if (![1,2,3].includes(attempt) || (made && play.scoreValue !== attempt)) return null;
      recordShot(entry.box, attempt, made);
      const shooter = playerFor(teamId, play.participants?.[0]);
      if (shooter) recordShot(shooter, attempt, made);
      if (made) {
        entry.quarters[period-1] += attempt;
        const passer = attempt > 1 ? playerFor(teamId, play.participants?.[1]) : null;
        if (passer) {
          entry.box.ast++;
          passer.ast++;
        }
      }
      continue;
    }

    const stat = countingStat(type, text);
    if (stat) {
      count(entry.box, stat);
      const player = playerFor(teamId, play.participants?.[0]);
      if (player) count(player, stat);
    }
  }

  if (covered.size !== through || teams.some(team => {
    const entry = entries.get(team.team_id);
    return entry.box.ppg !== team.ppg || entry.quarters.some((points, i) => points !== team.lines[i]);
  })) return null;

  const playerStats = [...players.values()].map(player => ({
    ...player, rpg: player.reb, apg: player.ast, ts_pct: trueShooting(player.ppg, player.fga, player.fta), usage: null,
  }));
  const teamStats = teams.map((team, side) => {
    const {box, starters} = entries.get(team.team_id);
    const opponent = entries.get(teams[1-side].team_id).box;
    const scoringPlayers = playerStats.filter(p => p.team_id === team.team_id && p.ppg > 0);
    const hasBench = starters.size === 5 && scoringPlayers.every(p => metadata.has(p.id)) &&
      scoringPlayers.reduce((sum,p) => sum+p.ppg,0) === box.ppg;
    return {...team, ...box, allowed_ppg: opponent.ppg, ...teamRates(box, opponent.dreb),
      bench_points: hasBench ? scoringPlayers.reduce((sum,p) => sum+(starters.has(p.id) ? 0 : p.ppg),0) : null};
  });
  const playersComplete = teams.every(team =>
    playerStats.reduce((sum,p) => sum+(p.team_id === team.team_id ? p.ppg : 0), 0) === team.ppg);
  return {teams: teamStats, players: playerStats, playersComplete};
}
