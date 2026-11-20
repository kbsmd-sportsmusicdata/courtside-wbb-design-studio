import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { adaptSummary, gameStatus } from '../lib/statpack.mjs';
import { orderBoxScorePlayers } from '../lib/player-participation.mjs';
import { closeFourthQuarter, elapsedGameSeconds, scoringMomentum } from '../lib/scoring-momentum.mjs';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/401918851.json', import.meta.url)));
const play = (team, points, period, clock) => ({ team: { id: team }, scoringPlay: true, scoreValue: points, period: { number: period }, clock: { displayValue: clock } });
const teams = (away, home) => [{ team_id: 'a', home_away: 'away', ppg: away }, { team_id: 'h', home_away: 'home', ppg: home }];

test('starters, used bench, and DNPs sort by descending minutes with ESPN order for ties', () => {
  const summary = structuredClone(fixture);
  const box = summary.boxscore.players[0].statistics[0];
  const jersey = box.athletes.find(a => !a.starter && !a.didNotPlay);
  box.athletes.push(
    { athlete: { id: 'entered', displayName: 'Entered briefly' }, stats: [], didNotPlay: false },
    { athlete: { id: 'unused', displayName: 'Unused' }, stats: [], didNotPlay: false },
  );
  summary.plays.push({ id: 'sub', team: { id: summary.boxscore.players[0].team.id }, type: { text: 'Substitution' }, text: 'Entered briefly subbing in', participants: [{ athlete: { id: 'entered' } }] });
  const model = adaptSummary(summary);
  assert.equal(model.boxScorePlayers.find(p => p.athlete_id === 'entered').participation, 'bench');
  assert.equal(model.boxScorePlayers.find(p => p.athlete_id === 'unused').participation, 'dnp');
  assert.equal(model.boxScorePlayers.find(p => p.athlete_id === jersey.athlete.id).participation, 'bench');
  assert.equal(model.boxScorePlayers.filter(p => p.didNotPlay).length, 6);
  assert.equal(model.players.filter(p => p.didNotPlay).length, 0);

  const order = orderBoxScorePlayers([
    { id: 'reserve', participation: 'bench', min: 20 }, { id: 'out', participation: 'dnp', min: null },
    { id: 's1', participation: 'starter', min: 10 }, { id: 's2', participation: 'starter', min: 12 },
    { id: 's3', participation: 'starter', min: 12 }, { id: 'late', participation: 'bench', min: 0 },
  ]);
  assert.deepEqual(order.map(p => p.id), ['s2', 's3', 's1', 'reserve', 'late', 'out']);
});

test('lead, run and drought reflect each team, including a current run across a quarter boundary', () => {
  const p = [play('a', 2, 1, '9:00'), play('h', 3, 1, '8:00'), play('h', 2, 1, '6:00'), play('a', 2, 1, '0:30'), play('a', 3, 2, '9:30')];
  const r = scoringMomentum(p, teams(7, 5), { state: 'in', period: 2, clock: '8:00' });
  assert.deepEqual(r.teamMetrics.a, { largestLead: 2, longestRun: 5, longestDrought: 510 });
  assert.deepEqual(r.teamMetrics.h, { largestLead: 3, longestRun: 5, longestDrought: 480 });
  assert.deepEqual(r.current, { teamId: 'a', points: 5, duration: 150 });
  assert.equal(r.droughts.h, 480);
});

test('droughts cover overtime and final while a lagging play feed uses the latest reconciled play', () => {
  assert.equal(elapsedGameSeconds(5, '2:30'), 2550);
  assert.equal(elapsedGameSeconds(4, '0:04.5'), 2395.5);
  assert.equal(elapsedGameSeconds(4, ''), null);
  const p = [...[play('a', 2, 4, '0:15'), play('h', 2, 5, '3:00')], { period: { number: 5 }, clock: { displayValue: '2:30' }, awayScore: 2, homeScore: 2 }];
  const lagged = scoringMomentum(p, teams(4, 2), { state: 'in', period: 5, clock: '1:30' });
  assert.equal(lagged.clockSource, 'plays');
  assert.equal(lagged.current.duration, 30);
  const final = scoringMomentum(p, teams(2, 2), { state: 'post', completed: true, period: 5 });
  assert.equal(final.clockSource, 'final');
  assert.equal(final.current.duration, 180);
  assert.equal(final.droughts.a, 315);
  const incomplete = scoringMomentum(p.slice(0, 1), teams(4, 2), { state: 'in', period: 5, clock: '1:30' });
  assert.equal(incomplete.clockSource, 'unavailable');
});

test('close-game marker includes ties and margins through ten in live Q4 only', () => {
  for (const margin of [0, 4, 5, 10]) assert.equal(closeFourthQuarter({ state: 'in', period: 4 }, [60, 60 + margin]), true);
  assert.equal(closeFourthQuarter({ state: 'in', period: 4 }, [60, 71]), false);
  assert.equal(closeFourthQuarter({ state: 'in', period: 4 }, [null, 3]), false);
  assert.equal(closeFourthQuarter({ state: 'in', period: 5 }, [60, 61]), false);
  assert.equal(closeFourthQuarter({ state: 'post', period: 4 }, [60, 61]), false);
  assert.equal(gameStatus({ status: { type: { state: 'in', shortDetail: '0:17 - 4th' } } }).period, 4);
});
