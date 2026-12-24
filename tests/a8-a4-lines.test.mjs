import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { adaptSummary } from '../lib/statpack.mjs';
import { teamContextById } from '../lib/team-context.mjs';
import { periodRecaps } from '../lib/period-recap.mjs';
import { marginSeries } from '../lib/margin.mjs';
import { momentum } from '../lib/momentum.mjs';
import { onAirLines } from '../lib/on-air.mjs';

const raw = JSON.parse(fs.readFileSync(new URL('./fixtures/visuals/401915894.json', import.meta.url)));
const model = adaptSummary(raw);
const context = teamContextById(raw.header.competitions[0], raw);
const named = list => list.map(team => ({...team, school: context.get(team.team_id)?.school}));
const teams = named(model.teams.map(team => ({...team, pts: team.ppg})));
const away = teams.find(team => team.home_away === 'away'), home = teams.find(team => team.home_away === 'home');

// A made-up sequence of scores, for rules the recorded game never reaches.
function game(scores, {period = 4, clock = '0:00', state = 'post'} = {}) {
  const plays = scores.map(([quarter, at, side, value]) => ({scoringPlay: true, scoreValue: value,
    period: {number: quarter}, clock: {displayValue: at}, team: {id: (side === 'h' ? home : away).team_id}}));
  const total = side => scores.filter(score => score[2] === side).reduce((sum, score) => sum + score[3], 0);
  const scored = [{...away, pts: total('a')}, {...home, pts: total('h')}];
  return {plays, scored, status: {state, period, clock}, series: marginSeries(plays, scored, {state, period, clock})};
}

test('A8: the wire-to-wire headline reads "has led" through Q3 and "led" at Final', () => {
  const recaps = periodRecaps(model, true);
  const q3 = recaps['401915894_Q3'], end = recaps['401915894_FINAL'];
  assert.equal(momentum(q3.margin, named(q3.teams), {final: false}), 'South Dakota State has led wire to wire; IUIN got within 1.');
  assert.equal(momentum(end.margin, named(end.teams), {final: true}), 'South Dakota State led wire to wire; IUIN got within 1.');
});

test('D4: a swing of 10 or more names the comeback or the run that pulled away', () => {
  const comeback = game([[1,'9:00','a',3],[1,'8:00','a',3],[1,'7:00','a',3],[1,'6:00','a',2],[2,'9:00','h',3],[2,'8:00','h',3],[2,'7:00','h',3],[2,'6:00','h',3]]);
  assert.equal(momentum(comeback.series, comeback.scored, {final: true}), `${home.school} erased an 11-point deficit`);
  const away_ = game([[1,'1:00','a',2],[1,'0:30','h',2],[2,'9:00','h',3],[2,'8:00','h',3],[2,'7:00','h',3],[2,'6:00','h',3],[2,'5:00','a',2]]);
  assert.equal(momentum(away_.series, away_.scored, {final: true}), `${home.school} pulled away with a 14–0 run`);
});

test('D4: otherwise the last finished period, and nothing when no rule fits', () => {
  const late = game([[1,'9:00','a',2],[1,'8:00','h',2],[2,'9:00','a',2],[2,'8:00','h',2],[3,'9:00','h',3],[3,'1:00','a',2]], {period: 4, clock: '10:00', state: 'in'});
  assert.equal(momentum(late.series, late.scored, {final: false}), `${home.school} won the Q3 3–2 to lead by 1`);
  const level = game([[1,'9:00','a',2],[1,'8:00','h',2]]);
  assert.equal(momentum(level.series, level.scored, {final: true}), null);
  assert.equal(momentum(null, teams, {final: true}), null);
});

const lines = ({series = marginSeries(model.plays, teams, model.status), status = model.status, players = model.players, scored = teams} = {}) =>
  onAirLines({series, teams: scored, players, status}).map(line => line.text);

test('A4: at Final there is the margin story and the top scorer, and no box totals', () => {
  assert.deepEqual(lines(), [
    'South Dakota State led for 99% of the game; IUIN got within 1 at Q3 5:46.',
    'Audrey Shindelar · 17 PTS on 66.6 TS%',
  ]);
});

test('A4: a drought shows from 3:00 and not at 2:59', () => {
  const at = clock => game([[1,'9:00','h',2],[1,'8:00','a',2],[1,'7:00','h',2]], {period: 1, clock, state: 'in'});
  const drought = g => lines({series: g.series, status: g.status, scored: g.scored, players: []}).filter(text => /without scoring/.test(text));
  assert.deepEqual(drought(at('5:01')), []);
  assert.deepEqual(drought(at('5:00')), ['IUIN has gone 3:00 without scoring.']);
});

test('A4: an open run of 8 or more takes the second line', () => {
  const run = game([[1,'9:00','h',2],[1,'8:00','a',2],[1,'7:00','a',3],[1,'6:00','a',3]], {period: 1, clock: '5:00', state: 'in'});
  assert.equal(lines({series: run.series, status: run.status, scored: run.scored, players: []})[1], 'IUIN is on an 8–0 run.');
});

test('A4: a top scorer under the usage minimum loses the TS%', () => {
  const players = model.players.map(player => player.name === 'Audrey Shindelar' ? {...player, min: 4} : player);
  assert.equal(lines({players}).at(-1), 'Audrey Shindelar · 17 PTS');
});
