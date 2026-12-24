import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LivePoller } from '../lib/poller.mjs';
import { divisionITeamIds } from '../lib/division-i.mjs';

const teamIds = divisionITeamIds(readFileSync(new URL('../data/d1_teams_2026_27.csv', import.meta.url), 'utf8'));
const competition = (...ids) => ({ competitors: ids.map(id => ({ team: { id } })) });
const event = (id, ...ids) => ({ id, competitions: [competition(...ids)] });
const matchup = '401918851';

function setup(eventId, events, summaryTeams = ['2579', '526']) {
  const calls = [], audit = [], snapshots = [];
  const poller = new LivePoller({
    eventId, date: '20261117', teamIds, onChange: state => snapshots.push(state), onAudit: item => audit.push(item),
    schedule: () => 0, cancel: () => {},
    fetcher: async kind => {
      calls.push(kind);
      const data = kind === 'scoreboard' ? { events } : {
        header: { id: eventId, competitions: [competition(...summaryTeams)] }
      };
      return { data, fetchedAt: 1000 };
    },
  });
  return { poller, calls, audit, snapshots };
}

test('the canonical list filters the slate and logs only when the hidden IDs change', async () => {
  assert.equal(teamIds.size, 363);
  const events = [event(matchup, '2579', '526'), event('2', '2579', 'unknown'), event('3', '526', undefined)];
  const { poller, audit } = setup('', events);
  await poller.refresh(true);
  assert.deepEqual(poller.state.scoreboard.data.events.map(game => game.id), [matchup]);
  events.reverse();
  await poller.refresh(true);
  events.shift();
  await poller.refresh(true);
  events.shift();
  await poller.refresh(true);
  assert.deepEqual(audit.filter(item => item.type === 'slate_filtered').map(item => item.hiddenGameIds), [['2', '3'], ['2'], []]);
  poller.stop();
});

test('a known excluded direct link never requests the summary', async () => {
  const { poller, calls } = setup(matchup, [event(matchup, '2579', 'unknown')]);
  await poller.refresh(true);
  assert.deepEqual(calls, ['scoreboard']);
  assert.ok(poller.state.excluded);
  assert.equal(poller.state.score, null);
  poller.stop();
});

test('off-slate links expose a summary only after both team IDs pass', async () => {
  const blocked = setup(matchup, [], ['2579', undefined]);
  await blocked.poller.refresh(true);
  assert.deepEqual(blocked.calls, ['scoreboard', 'summary']);
  assert.ok(blocked.poller.state.excluded);
  assert.ok(blocked.snapshots.every(state => !state.summary.data && !state.score));
  const eligible = setup(matchup, []);
  await eligible.poller.refresh(true);
  assert.equal(eligible.poller.state.excluded, false);
  assert.equal(eligible.poller.state.summary.data.header.id, matchup);
  blocked.poller.stop();
  eligible.poller.stop();
});

test('a slate correction clears exposed game data and skips the next summary', async () => {
  const events = [event(matchup, '2579', '526')];
  const { poller, calls, audit } = setup(matchup, events);
  await poller.refresh(true);
  assert.ok(poller.state.summary.data);
  events[0] = event(matchup, '2579', undefined);
  await poller.refresh(true);
  assert.ok(poller.state.excluded);
  assert.equal(poller.state.summary.data, null);
  assert.equal(poller.state.boxSummary, null);
  assert.equal(poller.state.score, null);
  assert.deepEqual(calls, ['scoreboard', 'summary', 'scoreboard']);
  assert.equal(audit.filter(item => item.type === 'game_excluded').length, 1);
  poller.stop();
});
