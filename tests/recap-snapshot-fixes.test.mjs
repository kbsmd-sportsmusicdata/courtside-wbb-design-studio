import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsRequire} from 'tsx/cjs/api';
import {adaptSummary} from '../lib/statpack.mjs';
import {periodRecaps} from '../lib/period-recap.mjs';
import {rebuildRecapBox} from '../lib/recap-rebuild.mjs';
import {LivePoller, finalNote} from '../lib/poller.mjs';

const {PostGameRecap} = tsRequire('../components/post-game-recap.tsx', import.meta.url);
const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
const model = adaptSummary(raw);
const branding = new Map(model.teams.map(team => [team.team_id, {accent: '#0033a0', color: '#0033a0', mark: '#0033a0', logo: null, ink: '#ffffff'}]));
const key = through => `${model.eventId}_${through}`;
const run = (game, saved = {}, confirmed = false) => periodRecaps(game, confirmed, saved, null, raw);
const show = recaps => renderToStaticMarkup(h(PostGameRecap, {recaps, branding, context: new Map(), date: model.date, record() {},
  overview() {}, allPlays() {}, select() {}}));

// Halftime as it stood: score, team shooting and player points all agree.
const halfPlays = model.plays.filter(play => play.period.number <= 2);
const halfLines = model.teams.map(team => ({...team, ppg: team.lines[0] + team.lines[1], lines: team.lines.slice(0, 2)}));
const box = rebuildRecapBox(halfLines, model.boxScorePlayers, halfPlays, 2);
const points = new Map(box.players.map(player => [player.id, player.ppg]));
const boxed = players => players.map(player => ({...player, ppg: player.ppg == null ? null : points.get(player.id) ?? 0}));
const halftime = {...model, status: {state: 'in', period: 2, clock: '0:00', detail: 'Halftime'}, plays: halfPlays,
  teams: halfLines.map((team, i) => { const {fgm, fga, tpm, tpa, ftm, fta} = box.teams[i]; return {...team, fgm, fga, tpm, tpa, ftm, fta}; }),
  players: boxed(model.players), boxScorePlayers: boxed(model.boxScorePlayers)};
const later = {...model, status: {state: 'in', period: 3, clock: '7:00', detail: '7:00 - 3rd'}};
const saved = run(halftime)[key('Q2')];
const [basket] = halfPlays.filter(play => play.period.number === 2 && play.scoringPlay);

test('a saved quarter is not deleted when one update shows time back on the clock', () => {
  const clockBack = period => ({...model, status: {state: 'in', period, clock: '0.7', detail: '0.7 - quarter'}});
  const rebuilt = run(later)[key('Q2')];
  for (const [period, name] of [[1, 'Q1'], [2, 'Q2'], [3, 'Q3'], [4, 'Q4'], [5, 'OT1'], [6, 'OT2']]) {
    for (const snapshot of [saved, rebuilt, {...saved, pending: true, box: false}]) {
      const stored = {[key(name)]: {...snapshot, through: period}};
      assert.equal(run(clockBack(period), stored)[key(name)], stored[key(name)], `${name} is kept`);
    }
    // Nothing saved means nothing to show for the quarter still being played.
    assert.equal(run(clockBack(period))[key(name)], undefined);
  }
  // Back at the break with the box agreeing, it is taken again.
  const again = run(halftime, run(clockBack(2), {[key('Q2')]: saved}))[key('Q2')];
  assert.equal(again.stats_source, 'live');
  assert.notEqual(again, saved);
});

test('a saved Final stays while the game is not currently confirmed', () => {
  const confirmed = run(model, {}, true);
  const again = run(model, confirmed);
  assert.equal(again[key('FINAL')], confirmed[key('FINAL')]);
  assert.equal(Object.keys(again).at(-1), key('FINAL'));
  // A game that is back in play has no Final.
  assert.equal(run(later, confirmed)[key('FINAL')], undefined);
});

test('a basket that names no shooter leaves the player stats out and says so', () => {
  const nameless = {...later, plays: model.plays.map(play => play === basket ? {...play, participants: []} : play)};
  const snapshot = run(nameless)[key('Q2')];
  assert.equal(snapshot.stats_source, 'rebuilt');
  assert.equal(snapshot.playersShort, true);
  assert.deepEqual(snapshot.stars, [null, null]);
  assert.deepEqual(snapshot.teams.map(team => team.ppg), halfLines.map(team => team.ppg));
  const html = show({[key('Q2')]: snapshot});
  assert.match(html, /role="status">Player stats aren’t shown for this quarter/);
  assert.doesNotMatch(html, /Who stood out|Player header|Compare two players|Starters vs bench|Top performer/);
  assert.match(html, /What made the difference/);
  assert.match(html, /aria-label="Points by type"/);
  assert.deepEqual(Object.values(snapshot.visuals.types).map(type => type.bench), [null, null]);
  // A quarter whose baskets are all credited keeps them.
  assert.equal(run(later)[key('Q2')].playersShort, undefined);
});

// A poller over a finished game, with a clock and timers the test moves itself.
function finished() {
  const teamIds = new Set(['a', 'b']);
  const side = (id, score) => ({team: {id}, score: String(score), linescores: [score, 0, 0, 0].map(value => ({value}))});
  const competitors = () => [side('a', 2), side('b', 0)];
  const status = () => ({period: 4, type: {state: 'post', completed: true}});
  const world = {time: 1000, fail: false, timers: []};
  const poller = new LivePoller({teamIds, eventId: '1', date: '20261118', now: () => world.time, onChange() {},
    schedule: (fn, ms) => world.timers.push({fn, ms}), cancel: () => { world.timers.length = 0; },
    fetcher: async kind => {
      if (world.fail) throw new Error('offline');
      const data = kind === 'summary' ? {header: {id: '1', competitions: [{date: '2026-11-18T22:00Z', competitors: competitors(), status: status()}]}, plays: []}
        : {events: [{id: '1', status: status(), competitions: [{status: status(), competitors: competitors()}]}]};
      return {data, fetchedAt: world.time, route: 'test'};
    }});
  return {poller, world};
}
const half = 30 * 60 * 1000;

test('Final is checked once more 30 minutes after it is confirmed, then polling stops', async () => {
  const {poller, world} = finished();
  await poller.refresh();
  assert.equal(poller.state.final, true);
  assert.deepEqual(world.timers.map(timer => timer.ms), [half]);
  // A manual refresh in between does not push the check back.
  world.time += 600000;
  await poller.refresh(true);
  assert.deepEqual(world.timers.map(timer => timer.ms), [half - 600000]);
  world.time += half - 600000;
  const polls = poller.state.polls;
  await poller.refresh();
  assert.equal(poller.state.polls, polls + 1);
  assert.equal(poller.state.final, true);
  assert.deepEqual(world.timers, []);
  poller.stop();
});

test('a failed Final check keeps polling until it gets through, and does not repeat', async () => {
  const {poller, world} = finished();
  await poller.refresh();
  world.time += half; world.fail = true;
  await poller.refresh();
  assert.equal(poller.state.final, false);
  assert.ok(world.timers.length === 1 && world.timers[0].ms <= 60000);
  world.time += 120000; world.fail = false;
  await poller.refresh();
  assert.equal(poller.state.final, true);
  assert.deepEqual(world.timers, []);
  poller.stop();
});

test('the Final check still fetches when a refresh or an Auto switch comes just before it', async () => {
  for (const interrupt of [async poller => poller.refresh(true),
    async (poller, world) => { await poller.refresh(true); poller.pause(true); world.time += 2000; poller.pause(false); await new Promise(done => setImmediate(done)); }]) {
    const {poller, world} = finished();
    let calls = 0;
    const fetcher = poller.fetcher;
    poller.fetcher = (...args) => { calls++; return fetcher(...args); };
    await poller.refresh();
    world.time += half - 10000;
    await interrupt(poller, world);
    assert.equal(poller.state.finalCheckPending, true);
    const before = calls;
    world.time = 1000 + half;
    await world.timers.shift().fn();
    assert.equal(calls, before + 2);
    assert.equal(poller.state.finalCheckPending, false);
    assert.deepEqual(world.timers, []);
    poller.stop();
  }
});

test('the note promises the Final check only when it will happen', () => {
  assert.match(finalNote(true, true), /one more automatic check/i);
  for (const note of [finalNote(true, false), finalNote(false, true)]) assert.doesNotMatch(note, /one more|30 minutes/);
  assert.match(read('../app/page.tsx'), /finalNote\(state\.finalCheckPending, ?auto\)/);
});

test('with Auto off there is no Final check', async () => {
  const {poller, world} = finished();
  poller.paused = true;
  await poller.refresh();
  assert.deepEqual(world.timers, []);
  poller.stop();
});
