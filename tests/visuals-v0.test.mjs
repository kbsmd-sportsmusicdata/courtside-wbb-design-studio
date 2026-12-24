import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { adaptSummary } from '../lib/statpack.mjs';
import { visualInput } from '../lib/visuals/input.mjs';
import { gameVisuals } from '../lib/visuals/game-visuals.mjs';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url)));
const expected = read('./fixtures/visuals/visual-metrics-expected.json');

function compare(actual, target, path, mismatches) {
  if (typeof target === 'number') {
    const oneDecimal = /V1_starters_bench.*(?:fg_pct|tp_pct|ft_pct)$/.test(path) ||
      /\.halves\.h[12]\.min$/.test(path);
    const tolerance = oneDecimal ? 0.06 : Number.isInteger(target) ? 0 : 0.001;
    if (!Number.isFinite(actual) || Math.abs(actual - target) > tolerance) {
      mismatches.push(`${path}: expected ${target}, received ${actual}`);
    }
  } else if (target === null || typeof target !== 'object') {
    if (actual !== target) mismatches.push(`${path}: expected ${JSON.stringify(target)}, received ${JSON.stringify(actual)}`);
  } else if (!actual || typeof actual !== 'object') {
    mismatches.push(`${path}: expected an object, received ${JSON.stringify(actual)}`);
  } else {
    for (const [key, value] of Object.entries(target)) compare(actual[key], value, `${path}.${key}`, mismatches);
  }
}

test('both full games match all independent expected values without mutating inputs', () => {
  const mismatches = [];
  for (const eventId of ['401918851', '401915894']) {
    const raw = read(eventId === '401918851'
      ? './fixtures/401918851.json' : './fixtures/visuals/401915894.json');
    const model = adaptSummary(raw);
    const originalRaw = structuredClone(raw);
    const originalModel = structuredClone(model);
    const input = visualInput(model, raw);
    const output = gameVisuals(input, raw.plays);
    assert.deepEqual(gameVisuals(input, raw.plays), output);
    assert.deepEqual(raw, originalRaw);
    assert.deepEqual(model, originalModel);
    compare(output, expected.games[eventId], eventId, mismatches);
  }
  assert.deepEqual(mismatches, [], mismatches.join('\n'));
});

test('Q3 rebuild matches expected play counts and court minutes', () => {
  const raw = read('./fixtures/visuals/401915894.json');
  const model = adaptSummary(raw);
  const output = gameVisuals(visualInput(model, raw), raw.plays, 3);
  const values = Object.fromEntries(Object.entries(expected.through_Q3_rebuilt['401915894'])
    .filter(([key]) => key !== 'note'));
  const mismatches = [];
  compare(output, values, 'Q3', mismatches);
  assert.deepEqual(mismatches, [], mismatches.join('\n'));
});

test('an incomplete substitution hides lineup ratings', () => {
  const raw = read('./fixtures/visuals/401915894.json');
  const missing = raw.plays.find(play => play.type?.text === 'Substitution');
  const output = gameVisuals(visualInput(adaptSummary(raw), raw),
    raw.plays.filter(play => play.id !== missing.id));
  assert.equal(output.lineups_always_five, false);
  for (const player of Object.values(output.players)) {
    assert.equal(player.net_rtg, null);
    assert.equal(player.on_off, null);
  }
});

test('score-only snapshots do not produce visuals', () => {
  const raw = read('./fixtures/visuals/401915894.json');
  const model = {...adaptSummary(raw), stats_source: 'score_only'};
  assert.equal(gameVisuals(visualInput(model, raw), raw.plays, 3), null);
});

test('rebuilt snapshots use reconstructed starters and suppress rates with unclean lineups', () => {
  const raw = read('./fixtures/visuals/401915894.json');
  const model = adaptSummary(raw);
  const players = model.players.map(player => {
    const [fgm, fga] = player.fg.split('-').map(Number);
    const [tpm, tpa] = player.tp.split('-').map(Number);
    const [ftm, fta] = player.ft.split('-').map(Number);
    return {...player, starter: undefined, min: null, fgm, fga, tpm, tpa, ftm, fta};
  });
  const input = visualInput({...model, boxScorePlayers: undefined, players, stats_source: 'rebuilt'}, raw);
  const incomplete = raw.plays.find(play => play.type?.text === 'Substitution');
  const result = gameVisuals(input, raw.plays.filter(play => play.id !== incomplete.id), 3);
  assert.equal(result.lineups_always_five, false);
  for (const player of Object.values(result.players)) {
    assert.equal(player.score, null);
    assert.equal(player.rates.pts_40, null);
  }
});

test('in-progress eligibility uses the current game clock after the latest play', () => {
  const raw = read('./fixtures/visuals/401915894.json');
  const model = adaptSummary(raw);
  const firstPeriod = raw.plays.filter(play => play.period.number === 1);
  const status = {state: 'in', period: 2, clock: '5:00'};
  const result = gameVisuals(visualInput({...model, status}, raw), firstPeriod);
  assert.equal(result.minutes_needed, 3.75);
});

test('player shot zones account for field goal attempts', () => {
  const raw = read('./fixtures/visuals/401915894.json');
  const model = adaptSummary(raw);
  const result = gameVisuals(visualInput(model, raw), raw.plays);
  for (const player of Object.values(result.players)) {
    const total = player.rim_att + player.mid_att + player.three_att;
    const count = raw.plays.filter(play => String(play.participants?.[0]?.athlete?.id) ===
      model.players.find(p => p.name === player.name)?.athlete_id &&
      play.shootingPlay && play.pointsAttempted > 1).length;
    assert.equal(total, count, player.name);
  }
});

test('real rebuilt recaps retain full lineups for both games and all three quarters', async () => {
  const {periodRecaps} = await import('../lib/period-recap.mjs');
  for (const event of ['401918851', '401915894']) {
    const raw = read(event === '401918851' ? './fixtures/401918851.json' : './fixtures/visuals/401915894.json');
    const model = adaptSummary(raw);
    const snapshots = periodRecaps(model, true);
    for (const quarter of [1, 2, 3]) {
      const snapshot = snapshots[`${event}_Q${quarter}`];
      assert.equal(snapshot.stats_source, 'rebuilt', `${event} Q${quarter}`);
      const result = gameVisuals(visualInput(snapshot, raw), raw.plays, quarter);
      assert.equal(result.lineups_always_five, true, `${event} Q${quarter}`);
      if (quarter > 1) assert.ok(Object.values(result.players).some(player => player.score),
        `${event} Q${quarter} has qualified scores`);
    }
  }
});

test('missing steals stay missing in rates and scores', () => {
  const raw = read('./fixtures/visuals/401915894.json');
  const model = adaptSummary(raw);
  const player = model.boxScorePlayers.find(player => player.athlete_id === '5109985');
  player.stl = null;
  const result = gameVisuals(visualInput(model, raw), raw.plays);
  assert.equal(result.players['5109985'].rates.stl_40, null);
  assert.equal(result.players['5109985'].rates.stl_blk_40, null);
  assert.equal(result.players['5109985'].score.stl_40, null);
  assert.equal(result.players['5109985'].score.stl_blk_40, null);
  assert.equal(result.V1_starters_bench.SDST.starters.stl, null);
});

test('real rebuilt Q3 recap returns play-counted paint points in V2', async () => {
  const {periodRecaps} = await import('../lib/period-recap.mjs');
  const raw = read('./fixtures/visuals/401915894.json');
  const snapshot = periodRecaps(adaptSummary(raw), true)['401915894_Q3'];
  assert.equal(snapshot.stats_source, 'rebuilt');
  const result = gameVisuals(visualInput(snapshot, raw), raw.plays, 3);
  assert.equal(result.V2_points_by_type.IUIN.paint, 16);
  assert.equal(result.V2_points_by_type.SDST.paint, 22);
});

test('missing player and team counts stay out of dependent rates and rankings', () => {
  const raw = read('./fixtures/visuals/401915894.json');
  for (const [field, affected] of [
    ['fg', ['ts_pct', 'usg_pct', 'ast_pct', 'tov_pct']],
    ['ft', ['ts_pct', 'usg_pct', 'tov_pct']],
    ['to', ['usg_pct', 'tov_pct']],
    ['dreb', ['dreb_pct']],
  ]) {
    const model = adaptSummary(raw);
    const player = model.boxScorePlayers.find(p => p.athlete_id === '5109985');
    player[field] = field === 'fg' || field === 'ft' ? '—' : null;
    const result = gameVisuals(visualInput(model, raw), raw.plays).players['5109985'];
    for (const rate of affected) {
      assert.equal(result.rates[rate], null, `${field}: ${rate}`);
      assert.equal(result.score[rate], null, `${field}: ${rate} score`);
    }
  }
});

test('real Q1 rebuilt recaps include all qualified players, and Q3 retains substitution-only minutes', async () => {
  const {periodRecaps} = await import('../lib/period-recap.mjs');
  for (const [id, count, player] of [['401915894', 15, '5313038'], ['401918851', 14, '5243377']]) {
    const raw = read(id === '401918851' ? './fixtures/401918851.json' : './fixtures/visuals/401915894.json');
    const snapshots = periodRecaps(adaptSummary(raw), true);
    const result = gameVisuals(visualInput(snapshots[`${id}_Q1`], raw), raw.plays, 1);
    assert.equal(result.qualified_players, count, id);
    assert.ok(result.players[player], id);
    if (id === '401915894') {
      const q3 = gameVisuals(visualInput(snapshots[`${id}_Q3`], raw), raw.plays, 3);
      assert.equal(q3.court_minutes['5177784'], 1.02);
      const values = Object.fromEntries(Object.entries(expected.through_Q3_rebuilt[id]).filter(([key]) => key !== 'note'));
      const mismatches = [];
      compare(q3, values, 'rebuilt Q3', mismatches);
      assert.deepEqual(mismatches, [], mismatches.join('\n'));
    }
  }
});

test('missing team counts stay out of dependent rates', () => {
  for (const [stat, affected] of [
    ['fieldGoalsMade-fieldGoalsAttempted', ['usg_pct', 'ast_pct']],
    ['freeThrowsMade-freeThrowsAttempted', ['usg_pct']],
    ['defensiveRebounds', ['dreb_pct']],
    ['offensiveRebounds', ['dreb_pct']],
  ]) {
    const raw = read('./fixtures/visuals/401915894.json');
    for (const team of raw.boxscore.teams) team.statistics = team.statistics.filter(entry => entry.name !== stat);
    const result = gameVisuals(visualInput(adaptSummary(raw), raw), raw.plays).players['5109985'];
    for (const rate of affected) assert.equal(result.rates[rate], null, `${stat}: ${rate}`);
  }
});

test('a rebuilt snapshot marks fast break and turnover points as missing', async () => {
  const {periodRecaps} = await import('../lib/period-recap.mjs');
  const raw = read('./fixtures/visuals/401915894.json');
  const snapshot = periodRecaps(adaptSummary(raw), true)['401915894_Q3'];
  const types = gameVisuals(visualInput(snapshot, raw), raw.plays, 3).V2_points_by_type;
  for (const team of ['IUIN', 'SDST']) {
    assert.deepEqual([types[team].fast_break, types[team].off_turnovers], [null, null], team);
  }
});
