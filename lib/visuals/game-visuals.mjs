const newShot = () => ({ made: 0, att: 0 });
const newHalf = () => ({ seconds: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fga: 0, fta: 0 });
const round = (value, places = 0) => Number(value.toFixed(places));
const ratio = (a, b) => Number.isFinite(a) && Number.isFinite(b) && b > 0 ? a / b : null;

function elapsed(play) {
  const period = play.period?.number;
  const parts = play.clock?.displayValue?.split(':').map(Number);
  if (!period || !parts || parts.length !== 2 || parts.some(value => !Number.isFinite(value))) return null;
  const start = period <= 4 ? (period - 1) * 600 : 2400 + (period - 5) * 300;
  return start + (period <= 4 ? 600 : 300) - parts[0] * 60 - parts[1];
}

function initPlayer(player) {
  return {
    ...player,
    rim: newShot(), mid: newShot(), three: newShot(), corner3: newShot(), bad_pass_tov: 0,
    seconds: 0, plus_minus: 0, onPoss: 0, offPoss: 0, offMargin: 0,
    h1: newHalf(), h2: newHalf(),
  };
}

function addShot(shot, made) {
  shot.att++;
  if (made) shot.made++;
}

function countPlays(input, plays, lastQuarter) {
  const players = new Map((input.roster ?? input.players).map(player =>
    [String(player.athlete_id), initPlayer(player)]));
  for (const player of input.players) {
    players.set(String(player.athlete_id), initPlayer(player));
  }
  const teams = new Map(input.teams.map(team => [team.team_id, {
    ...team, rim: newShot(), mid: newShot(), three: newShot(), paint: 0, secondChance: 0,
    h1: { fga: 0, fta: 0, tov: 0 }, h2: { fga: 0, fta: 0, tov: 0 },
  }]));
  const onCourt = new Map(input.teams.map(team => [team.team_id,
    new Set((input.roster ?? input.players).filter(player => player.team_id === team.team_id && player.starter).map(player => String(player.athlete_id)))]));
  let clean = [...onCourt.values()].every(lineup => lineup.size === 5);
  let previous = 0;
  let previousPeriod = 1;
  let secondChance = null;
  let endingClock = null;

  function advance(time) {
    if (time < previous) { clean = false; return; }
    if (time > previous) {
      if ([...onCourt.values()].some(lineup => lineup.size !== 5)) clean = false;
      for (const lineup of onCourt.values()) for (const id of lineup) {
        const player = players.get(id);
        if (!player) { clean = false; continue; }
        player.seconds += time - previous;
        const beforeHalf = Math.max(0, Math.min(time, 1200) - Math.min(previous, 1200));
        player.h1.seconds += beforeHalf;
        player.h2.seconds += time - previous - beforeHalf;
      }
    }
    previous = time;
  }

  function addPoss(teamId, change) {
    for (const [side, lineup] of onCourt) {
      for (const player of players.values()) {
        if (player.team_id !== side) continue;
        if (lineup.has(String(player.athlete_id))) player.onPoss += change / 2;
        else player.offPoss += change / 2;
      }
    }
  }

  for (const play of plays) {
    const period = play.period?.number;
    if (!period || (lastQuarter && period > lastQuarter)) continue;
    const time = elapsed(play);
    if (time == null) { clean = false; continue; }
    advance(time);
    if (period !== previousPeriod) { secondChance = null; endingClock = null; previousPeriod = period; }
    const teamId = String(play.team?.id);
    const team = teams.get(teamId);
    const type = play.type?.text ?? '';
    const text = play.text ?? '';
    const athleteId = String(play.participants?.[0]?.athlete?.id ?? '');
    const player = players.get(athleteId);
    const halfName = period <= 2 ? 'h1' : 'h2';
    const made = play.scoringPlay === true;
    const attempt = play.pointsAttempted;
    const shot = play.shootingPlay === true || made;
    const fieldGoal = shot && (attempt === 2 || attempt === 3);
    const freeThrow = shot && attempt === 1;
    const turnover = /turnover/i.test(type) || /\bturnover\b/i.test(text);
    const offRebound = /offensive rebound/i.test(type);
    const defRebound = /defensive rebound/i.test(type);
    const isSub = type === 'Substitution';

    if (isSub) {
      const lineup = onCourt.get(teamId);
      if (!lineup || !players.has(athleteId)) { clean = false; continue; }
      if (/subbing out/i.test(text)) {
        if (!lineup.delete(athleteId)) clean = false;
      } else if (/subbing in/i.test(text)) {
        if (lineup.has(athleteId)) clean = false;
        lineup.add(athleteId);
      } else clean = false;
      continue;
    }
    if (!team) continue;
    const andOne = freeThrow && made && secondChance === teamId && /\b1\s*(?:of|\/)\s*1\b/i.test(text);
    if (endingClock !== null && (time !== endingClock || (shot && !andOne))) {
      secondChance = null;
      endingClock = null;
    }
    if (secondChance && secondChance !== teamId && (defRebound || fieldGoal || made)) secondChance = null;

    if (fieldGoal) {
      const zone = attempt === 3 ? 'three' : /^(LayUpShot|DunkShot|TipShot)$/i.test(type) ? 'rim' : 'mid';
      addShot(team[zone], made);
      if (player) addShot(player[zone], made);
      if (player && zone === 'three' && Number.isFinite(play.coordinate?.x) &&
          Math.abs(play.coordinate.x - 25) >= 20 && play.coordinate.y <= 5) addShot(player.corner3, made);
      if (made && attempt === 2 && (zone === 'rim' || (Number.isFinite(play.coordinate?.x) &&
          Math.abs(play.coordinate.x - 25) <= 6 && play.coordinate.y <= 14))) team.paint += 2;
      team[halfName].fga++;
      if (player) player[halfName].fga++;
      addPoss(teamId, 1);
    } else if (freeThrow) {
      team[halfName].fta++;
      if (player) player[halfName].fta++;
      addPoss(teamId, 0.475);
    }
    if (offRebound) addPoss(teamId, -1);
    if (turnover) {
      team[halfName].tov++;
      if (player) {
        player[halfName].tov++;
        if (/bad pass/i.test(text)) player.bad_pass_tov++;
      }
      addPoss(teamId, 1);
    }
    if (player && /(?:offensive|defensive) rebound/i.test(type)) player[halfName].reb++;
    if (player && /^steal$/i.test(type)) player[halfName].stl++;
    if (player && /block shot|blocked shot/i.test(type)) player[halfName].blk++;
    if (made) {
      const points = Number(play.scoreValue) || 0;
      if (player) player[halfName].pts += points;
      if (fieldGoal && play.participants?.[1]?.athlete?.id) {
        const passer = players.get(String(play.participants[1].athlete.id));
        if (passer) passer[halfName].ast++;
      }
      for (const [side, lineup] of onCourt) for (const member of players.values()) {
        if (member.team_id !== side) continue;
        const margin = side === teamId ? points : -points;
        if (lineup.has(String(member.athlete_id))) member.plus_minus += margin;
        else member.offMargin += margin;
      }
      if (secondChance === teamId) team.secondChance += points;
    }
    if (offRebound) { secondChance = teamId; endingClock = null; }
    if (secondChance === teamId && made && fieldGoal) endingClock = time;
    if (secondChance === teamId && (turnover || (freeThrow && /(?:of|\/)[ ]*\d+/i.test(text) &&
       /(?:1 of 1|2 of 2|3 of 3|1\/1|2\/2|3\/3)/i.test(text)))) {
      secondChance = null; endingClock = null;
    }
  }
  const statusTime = elapsed({period: {number: input.status.period}, clock: {displayValue: input.status.clock}});
  const duration = lastQuarter ? (lastQuarter <= 4 ? lastQuarter * 600 : 2400 + (lastQuarter - 4) * 300)
    : input.status.state === 'post' ? (input.status.period <= 4 ? input.status.period * 600 : 2400 + (input.status.period - 4) * 300)
      : Math.max(previous, statusTime ?? 0);
  advance(duration);
  return { players, teams, clean, duration };
}

function rank(value, values, lower = false, goodCount = false) {
  if (value === null || !Number.isFinite(value) || !values.length) return null;
  if (goodCount && value === 0) return lower ? 100 : 0;
  const score = Math.floor(100 * (values.filter(v => v < value).length +
    values.filter(v => v === value).length / 2) / values.length + 0.5);
  return lower ? 100 - score : score;
}

function totalsByGroup(players, team) {
  const result = {};
  for (const starter of [true, false]) {
    const selected = players.filter(player => player.team_id === team.team_id && player.starter === starter && !player.didNotPlay && player.participation !== 'dnp');
    const sum = key => selected.every(player => Number.isFinite(player[key]))
      ? selected.reduce((total, player) => total + player[key], 0) : null;
    const pct = (made, attempts) => Number.isFinite(made) && Number.isFinite(attempts) && attempts > 0
      ? 100 * made / attempts : null;
    result[starter ? 'starters' : 'bench'] = {
      pts: sum('ppg'), reb: sum('rpg'), ast: sum('apg'), stl: sum('stl'),
      blk: sum('blk'), tov: sum('to'),
      fg_pct: pct(sum('fgm'), sum('fga')), tp_pct: pct(sum('tpm'), sum('tpa')), ft_pct: pct(sum('ftm'), sum('fta')),
    };
  }
  return result;
}

export function gameVisuals(input, plays, lastQuarter) {
  if (input.stats_source === 'score_only') return null;
  const {players: mapped, teams: teamMap, clean, duration} = countPlays(input, plays, lastQuarter);
  const teams = [...teamMap.values()];
  const recorded = new Set(input.players.map(player => String(player.athlete_id)));
  const players = input.players.map(player => mapped.get(String(player.athlete_id)))
    .filter(player => !player.didNotPlay && (lastQuarter || Number.isFinite(player.min)));
  if (lastQuarter && clean && input.stats_source === 'rebuilt') {
    for (const player of mapped.values()) {
      if (recorded.has(String(player.athlete_id)) || player.seconds === 0) continue;
      Object.assign(player, {min: null, ppg: 0, rpg: 0, apg: 0, oreb: 0, dreb: 0,
        stl: 0, blk: 0, to: 0, pf: 0, fgm: 0, fga: 0, ftm: 0, fta: 0, game_score: 0,
        team: teams.find(team => team.team_id === player.team_id)?.team ?? ''});
      players.push(player);
    }
  }
  const minutesNeeded = duration / 240;
  const qualified = players.filter(player => (lastQuarter ? player.seconds / 60 : player.min) >= minutesNeeded);
  const values = {};
  const outputPlayers = {};

  for (const player of players) {
    const team = teamMap.get(player.team_id);
    const opponent = teams.find(side => side.team_id !== team.team_id);
    const teamMinutes = lastQuarter ? duration / 60 * 5 :
      players.filter(member => member.team_id === team.team_id).reduce((sum, member) => sum + (member.min ?? 0), 0);
    const minutes = lastQuarter ? player.seconds / 60 : player.min;
    const tsa = [player.fga, player.fta].every(Number.isFinite) ? player.fga + 0.44 * player.fta : null;
    const toDenom = [player.fga, player.fta, player.to].every(Number.isFinite)
      ? player.fga + 0.475 * player.fta + player.to : null;
    const per40 = value => !Number.isFinite(value) || (lastQuarter && !clean) ? null : ratio(value * 40, minutes);
    const net = clean && minutes >= 10 ? ratio(100 * player.plus_minus, player.onPoss) : null;
    const off = clean && minutes >= 10 && duration / 60 - minutes >= 5
      ? ratio(100 * player.offMargin, player.offPoss) : null;
    const rates = {
      pts_40: per40(player.ppg), reb_40: per40(player.rpg), ast_40: per40(player.apg),
      stl_40: per40(player.stl), blk_40: per40(player.blk),
      stl_blk_40: per40(Number.isFinite(player.stl) && Number.isFinite(player.blk) ? player.stl + player.blk : null),
      tov_40: per40(player.to), bad_pass_tov_40: per40(player.bad_pass_tov),
      rim_makes_40: per40(player.rim.made), corner3_makes_40: per40(player.corner3.made),
      ts_pct: tsa >= 3 ? ratio(player.ppg, 2 * tsa) : null,
      usg_pct: [tsa, player.to, team.fga, team.fta, team.to].every(Number.isFinite) ? ratio((tsa + player.to) * (teamMinutes / 5), minutes * (team.fga + 0.44 * team.fta + team.to)) : null,
      ast_pct: [player.apg, team.fgm, player.fgm].every(Number.isFinite) ? ratio(player.apg, (minutes / (teamMinutes / 5)) * team.fgm - player.fgm) : null,
      tov_pct: toDenom >= 3 ? ratio(player.to, toDenom) : null, rim_pct: player.rim.att >= 3 ? ratio(player.rim.made, player.rim.att) : null,
      dreb_pct: [player.dreb, team.dreb, opponent.oreb].every(Number.isFinite) ? ratio(player.dreb * (teamMinutes / 5), minutes * (team.dreb + opponent.oreb)) : null,
    };
    values[player.athlete_id] = { ...rates, game_score: player.game_score,
      on_off: net !== null && off !== null ? net - off : null };
    const netRtg = net === null ? null : Math.round(net);
    const onOff = net !== null && off !== null ? Math.round(net - off) : null;
    outputPlayers[player.athlete_id] = {
      name: player.name, team: player.team, min: player.min, tsa: tsa === null ? null : round(tsa, 2),
      game_score: player.game_score, plus_minus: clean ? player.plus_minus : null,
      net_rtg: netRtg, on_off: onOff, rim_made: player.rim.made, rim_att: player.rim.att,
      mid_made: player.mid.made, mid_att: player.mid.att, three_made: player.three.made, three_att: player.three.att,
      corner3_made: player.corner3.made, corner3_att: player.corner3.att,
      bad_pass_tov: player.bad_pass_tov, rates, score: null, halves: null,
    };
  }

  const lower = new Set(['tov_40', 'bad_pass_tov_40', 'tov_pct']);
  const goodCount = new Set(['pts_40', 'reb_40', 'ast_40', 'stl_40', 'blk_40', 'stl_blk_40',
    'tov_40', 'bad_pass_tov_40', 'rim_makes_40', 'corner3_makes_40',
    'ts_pct', 'tov_pct', 'rim_pct', 'ast_pct', 'dreb_pct']);
  const rankValue = (player, key) => {
    if (key === 'ts_pct' && player.fga + 0.44 * player.fta < 3) return null;
    if (key === 'tov_pct' && player.fga + 0.475 * player.fta + player.to < 3) return null;
    if (key === 'rim_pct' && player.rim.att < 3) return null;
    return values[player.athlete_id][key];
  };
  const keys = Object.keys(values[players[0]?.athlete_id] ?? {});
  if (qualified.length >= 5 && duration > 600 && (!lastQuarter || clean)) {
    for (const player of qualified) {
      const scores = {};
      for (const key of keys) {
        const sample = qualified.map(member => rankValue(member, key)).filter(Number.isFinite);
        scores[key] = rank(rankValue(player, key), sample, lower.has(key), goodCount.has(key));
      }
      outputPlayers[player.athlete_id].score = scores;
    }
  }

  for (const player of qualified) {
    if (!clean) continue;
    const halves = {};
    for (const halfName of ['h1', 'h2']) {
      const half = player[halfName];
      const minutes = half.seconds / 60;
      if (minutes < 5) { halves[halfName] = null; continue; }
      const teamHalf = teamMap.get(player.team_id)[halfName];
      const teamDuration = halfName === 'h1' ? Math.min(duration, 1200) / 60 : Math.max(0, duration - 1200) / 60;
      const halfRates = {
        pts_40: ratio(half.pts * 40, minutes),
        ts_pct: half.fga + 0.44 * half.fta >= 3 ? ratio(half.pts, 2 * (half.fga + 0.44 * half.fta)) : null,
        ast_40: ratio(half.ast * 40, minutes),
        usg_pct: ratio((half.fga + 0.44 * half.fta + half.tov) * teamDuration,
          minutes * (teamHalf.fga + 0.44 * teamHalf.fta + teamHalf.tov)),
        stl_blk_40: ratio((half.stl + half.blk) * 40, minutes),
      };
      const scores = {};
      for (const [key, value] of Object.entries(halfRates)) {
        const sample = qualified.map(member => rankValue(member, key)).filter(Number.isFinite);
        scores[key] = minutes >= 5 ? rank(value, sample, false, goodCount.has(key)) : null;
      }
      const {pts, reb, ast, stl, blk, tov, fga, fta} = half;
      halves[halfName] = {min: minutes, pts, reb, ast, stl, blk, tov, fga, fta, ts_pct: halfRates.ts_pct, score: scores};
    }
    outputPlayers[player.athlete_id].halves = halves;
  }

  // With no plays to count, a play-counted total is missing rather than zero.
  const fromPlays = value => plays.length ? value : null;
  const shotDiet = {}, secondChance = {}, paint = {}, groups = {}, types = {};
  for (const team of teams) {
    shotDiet[team.team] = {rim: team.rim, mid: team.mid, three: team.three};
    secondChance[team.team] = team.secondChance;
    paint[team.team] = team.paint;
    groups[team.team] = totalsByGroup(input.players, team);
    types[team.team] = {paint: input.stats_source === 'rebuilt' ? fromPlays(team.paint) : team.pitp_pg ?? null, paint_from_plays: team.paint, second_chance: fromPlays(team.secondChance),
      fast_break: team.fast_break_pg ?? null, off_turnovers: team.points_off_turnovers_pg ?? null, bench: team.bench_points ?? null};
  }
  return {
    lineups_always_five: clean, qualified_players: qualified.length, minutes_needed: minutesNeeded, seconds_played: duration,
    V1_starters_bench: groups, V2_points_by_type: types, V6h_shot_diet: shotDiet, players: outputPlayers,
    second_chance: secondChance, paint_from_plays: paint,
    court_minutes: Object.fromEntries(players.map(player => [player.athlete_id, round(player.seconds / 60, 2)])),
  };
}
