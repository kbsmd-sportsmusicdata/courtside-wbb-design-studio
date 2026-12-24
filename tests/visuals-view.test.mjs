import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { adaptSummary } from '../lib/statpack.mjs';
import { periodRecaps } from '../lib/period-recap.mjs';
import { visualInput } from '../lib/visuals/input.mjs';
import { visualData } from '../lib/visuals/view.mjs';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url)));
const game = () => { const raw = read('./fixtures/visuals/401915894.json'); return {raw, model: adaptSummary(raw)}; };

test('teams come away first and both list five starters', () => {
  const {raw, model} = game();
  const data = visualData(visualInput(model, raw), raw.plays);
  assert.deepEqual(data.teams.map(team => [team.team, team.home_away]), [['IUIN','away'],['SDST','home']]);
  assert.deepEqual(data.starterCounts, {IUIN: 5, SDST: 5});
  assert.deepEqual(data.teams.map(team => team.fga), [50, 59]);
});

test('usage chart applies the minimum: 13 players at Final, with short names', () => {
  const {raw, model} = game();
  const {usage} = visualData(visualInput(model, raw), raw.plays);
  assert.equal(usage.points.length, 13);
  assert.equal(usage.belowMinimum, 5);
  assert.equal(usage.minimumMinutes, 10);
  assert.ok(!usage.points.some(point => ['Julia Hall','Maggie Hartwig'].includes(point.name)));
  assert.ok(usage.points.every(point => point.shortName && point.team_id && point.usg > 0 && point.ts >= 0));
});

test('a rebuilt Q3 snapshot uses its own quarter for the minimum and keeps five starters', () => {
  const {raw, model} = game();
  const snapshot = periodRecaps(model, true)['401915894_Q3'];
  const data = visualData(visualInput(snapshot, raw), raw.plays, 3);
  assert.deepEqual(data.starterCounts, {IUIN: 5, SDST: 5});
  assert.equal(data.usage.minimumMinutes, 7.5);
  assert.ok(data.usage.points.every(point => point.min >= 7.5));
});

test('a rebuilt snapshot with unclean lineups hides the usage chart, and a score-only one hides everything', () => {
  const {raw, model} = game();
  const snapshot = periodRecaps(model, true)['401915894_Q3'];
  const firstSub = raw.plays.findIndex(play => play.type?.text === 'Substitution');
  const broken = raw.plays.filter((_, index) => index !== firstSub);
  assert.equal(visualData(visualInput(snapshot, raw), broken, 3).usage, null);
  assert.equal(visualData(visualInput({...snapshot, stats_source: 'score_only'}, raw), raw.plays, 3), null);
});

const raw401915894 = () => JSON.parse(fs.readFileSync(new URL('./fixtures/visuals/401915894.json', import.meta.url)));
const view = (raw, plays = raw.plays) => visualData(visualInput(adaptSummary(raw), raw), plays);

test('a listed reserve with blank stats who never played leaves the bench totals alone', () => {
  const raw = raw401915894(), before = view(raw).groups.IUIN.bench;
  raw.boxscore.players[0].statistics[0].athletes.push({athlete: {id: 'unused', displayName: 'Unused Reserve'}, didNotPlay: false, stats: []});
  assert.deepEqual(view(raw).groups.IUIN.bench, before);
});

test('with no plays, points counted from plays are missing, not zero', () => {
  const raw = raw401915894(), {types} = view(raw, []);
  for (const team of ['IUIN', 'SDST']) assert.equal(types[team].second_chance, null);
});

test('players whose usage cannot be worked out are counted, not dropped silently', () => {
  const raw = raw401915894();
  for (const team of raw.boxscore.teams)
    team.statistics = team.statistics.filter(stat => !/turnovers/i.test(stat.name));
  const {usage} = view(raw);
  assert.equal(usage.points.length, 0);
  assert.equal(usage.unavailable, 13);
});
