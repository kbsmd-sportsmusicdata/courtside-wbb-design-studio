import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { adaptSummary } from '../lib/statpack.mjs';
import { marginSeries, marginStats } from '../lib/margin.mjs';
import { periodRecaps } from '../lib/period-recap.mjs';

const raw = JSON.parse(fs.readFileSync(new URL('./fixtures/visuals/401915894.json', import.meta.url)));
const model = adaptSummary(raw);
const teams = model.teams.map(team => ({...team, pts: team.ppg}));
const [away, home] = ['away', 'home'].map(side => teams.find(team => team.home_away === side));
const series = (plays = model.plays, status = model.status, scored = teams) => marginSeries(plays, scored, status);
const stats = input => marginStats(input ?? series(), teams);
const at = point => `Q${point.period} ${point.clock}`;

test('the series starts at 0-0 and ends at the header score', () => {
  const {points, through} = series();
  assert.deepEqual([points[0].t, points[0].away, points[0].home], [0, 0, 0]);
  assert.deepEqual([points.at(-1).t, points.at(-1).away, points.at(-1).home], [2400, 60, 68]);
  assert.equal(through, 2400);
});

test('largest lead, closest gap, lead changes and share led match the handoff', () => {
  const {largest, closest, leadChanges, share, end} = stats();
  assert.deepEqual([largest.team_id, largest.margin, at(largest)], [home.team_id, 12, 'Q1 1:58']);
  assert.deepEqual([closest.team_id, closest.margin, at(closest)], [away.team_id, 1, 'Q3 5:46']);
  assert.equal(leadChanges, 0);
  assert.equal(Math.round(share[home.team_id] * 100), 99);
  assert.equal(share[away.team_id], 0);
  assert.equal(end.margin, 8);
});

test('runs of 8 or more and the longest drought match the handoff', () => {
  const {runs, drought} = stats();
  assert.deepEqual(runs.map(run => [run.team_id, run.points, at(run.from), at(run.to)]), [
    [away.team_id, 8, 'Q2 4:58', 'Q2 2:27'],
    [away.team_id, 8, 'Q2 0:21', 'Q3 7:28'],
  ]);
  assert.deepEqual([drought.team_id, drought.seconds, at(drought.from), at(drought.to)], [home.team_id, 271, 'Q2 0:49', 'Q3 6:18']);
});

test('at Q4 4:54 with the score 47-56 the last point sits at 2106 seconds', () => {
  const scored = [{...away, pts: 47}, {...home, pts: 56}];
  const plays = model.plays.filter(play => play.period.number < 4);
  const live = marginSeries(plays, scored, {state: 'in', period: 4, clock: '4:54'});
  assert.deepEqual([live.points.at(-1).t, live.points.at(-1).away, live.points.at(-1).home], [2106, 47, 56]);
});

test('no scoring plays, or no game yet, gives no series', () => {
  assert.equal(series([]), null);
  assert.equal(series(model.plays, {state: 'pre', period: 0, clock: ''}), null);
});

test('a scoring play with no known team gives no series rather than a wrong one', () => {
  const broken = model.plays.map((play, i) => play.scoringPlay && i < 40 ? {...play, team: undefined} : play);
  assert.equal(series(broken), null);
});

test('the closest gap is none when the largest lead is the latest score', () => {
  const plays = model.plays.filter(play => play.period.number === 1 && play.clock.displayValue !== undefined);
  const first = plays.findIndex(play => play.scoringPlay);
  const one = [plays[first]];
  const points = Number(one[0].scoreValue), side = String(one[0].team.id);
  const scored = teams.map(team => ({...team, pts: team.team_id === side ? points : 0}));
  const result = marginStats(marginSeries(one, scored, {state: 'in', period: 1, clock: one[0].clock.displayValue}), scored);
  assert.equal(result.closest, null);
});

test('overtime adds half-width periods', () => {
  const extra = {id: 'ot', scoringPlay: true, scoreValue: 2, period: {number: 5}, clock: {displayValue: '2:00'}, team: {id: home.team_id}};
  const result = series([...model.plays, extra], {state: 'post', period: 5, clock: '0:00'}, [away, {...home, pts: 70}]);
  assert.equal(result.periods, 5);
  assert.equal(result.through, 2700);
});

test('each recap snapshot saves its margin series, ending on its own score', () => {
  const recaps = periodRecaps(model, true);
  for (const snapshot of Object.values(recaps)) {
    const last = snapshot.margin.points.at(-1);
    const [a, h] = ['away', 'home'].map(side => snapshot.teams.find(team => team.home_away === side).ppg);
    assert.deepEqual([last.away, last.home], [a, h]);
    assert.equal(snapshot.margin.through, snapshot.through * 600);
  }
});

test('a score-only snapshot saves no margin series', () => {
  const broken = {...model, plays: model.plays.filter((play, i) => !(play.scoringPlay && i < 40))};
  assert.equal(periodRecaps(broken, true)['401915894_Q1'].margin, null);
});

test('a live snapshot saved before this change gains a series, and a corrected score moves its end', () => {
  const rebuilt = periodRecaps(model, true)['401915894_Q1'];
  const {margin, ...old} = {...rebuilt, stats_source: 'live'};
  const kept = periodRecaps(model, false, {'401915894_Q1': old})['401915894_Q1'];
  assert.deepEqual(kept.margin, margin);
  const stale = {...old, margin, teams: old.teams.map((team, i) => i ? team : {...team, ppg: team.ppg - 1, lines: [team.lines[0] - 1]})};
  const fixed = periodRecaps(model, true, {'401915894_Q1': stale})['401915894_Q1'];
  assert.equal(fixed.scoreCorrected, true);
  assert.deepEqual(fixed.margin.points.at(-1), margin.points.at(-1));
});
