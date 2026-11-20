import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { teamContextById } from '../lib/team-context.mjs';
import { adaptSummary } from '../lib/statpack.mjs';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/401918851.json', import.meta.url)));

test('reads rank, school, conference, and overall record from the same game summary', () => {
  const teams = teamContextById(undefined, fixture);
  assert.deepEqual(teams.get('2579'), { school: 'South Carolina', rank: 1, conference: 'SEC', overall: '5-0' });
  assert.deepEqual(teams.get('526'), { school: 'Florida Gulf Coast', rank: null, conference: 'Atlantic Sun', overall: '3-2' });
});

test('joins by ESPN ID and uses the scoreboard rank and overall record when available', () => {
  const comp = { competitors: [
    { team: { id: 526, location: 'Florida Gulf Coast', conferenceId: '46' }, curatedRank: { current: 99 }, records: [{ type: 'home', summary: '3-0' }, { type: 'total', summary: '4-2' }] },
    { team: { id: 2579, location: 'South Carolina', conferenceId: '23' }, curatedRank: { current: '2' }, records: [{ type: 'total', summary: '6-0' }] },
  ] };
  const teams = teamContextById(comp, fixture);
  assert.equal(teams.get('526').rank, null);
  assert.equal(teams.get('526').overall, '4-2');
  assert.equal(teams.get('2579').rank, 2);
  assert.equal(teams.get('2579').conference, 'SEC');
});

test('omits unavailable details and keeps jersey zeroes and ESPN position abbreviations', () => {
  const teams = teamContextById({ competitors: [{ team: { id: 42 }, curatedRank: { current: 99 }, records: [{ type: 'home', summary: '2-0' }] }] });
  assert.deepEqual(teams.get('42'), { school: null, rank: null, conference: null, overall: null });
  const summary = structuredClone(fixture);
  const first = summary.boxscore.players[0].statistics[0].athletes[0].athlete;
  first.jersey = '00';
  const player = adaptSummary(summary).players.find(p => p.athlete_id === String(first.id));
  assert.equal(player.jersey, '00');
  assert.equal(player.position, first.position.abbreviation);
});
