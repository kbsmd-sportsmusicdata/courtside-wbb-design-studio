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

const clockBack = (game, period = 2) => ({...game, status: {state: 'in', period, clock: '0.7', detail: '0.7 - quarter'}});
// Saved at 0:00 before the last basket, which only counts once time has been put back.
const early = (() => {
  const last = halfPlays.filter(play => play.scoringPlay).at(-1);
  const side = halfLines.findIndex(team => team.team_id === String(last.team.id));
  const lines = halfLines.map((team, i) => i !== side ? team : {...team, ppg: team.ppg - last.scoreValue, lines: [team.lines[0], team.lines[1] - last.scoreValue]});
  const plays = halfPlays.filter(play => play !== last);
  const before = rebuildRecapBox(lines, model.boxScorePlayers, plays, 2);
  const scored = new Map(before.players.map(player => [player.id, player.ppg]));
  const trim = players => players.map(player => ({...player, ppg: player.ppg == null ? null : scored.get(player.id) ?? 0}));
  return {...halftime, plays, players: trim(model.players), boxScorePlayers: trim(model.boxScorePlayers),
    teams: lines.map((team, i) => { const {fgm, fga, tpm, tpa, ftm, fta} = before.teams[i]; return {...team, fgm, fga, tpm, tpa, ftm, fta}; })};
})();
// The new score is up, the box has not caught up.
const behind = {...early, plays: halfPlays, teams: early.teams.map((team, i) => ({...team, ppg: halfLines[i].ppg, lines: halfLines[i].lines}))};
const points2 = recaps => recaps[key('Q2')].teams.map(team => team.ppg);
const truth = halfLines.map(team => team.ppg);

test('a basket after time is put back is not hidden by the earlier save', () => {
  const first = run(early);
  assert.equal(first[key('Q2')].stats_source, 'live');
  assert.notDeepEqual(points2(first), truth);
  const blip = run(clockBack(early), first);
  assert.equal(blip[key('Q2')].reopened, true);
  // The second buzzer with a lagging box waits, then is recounted: as on a first break.
  const buzzer = run(behind, blip);
  assert.equal(buzzer[key('Q2')].pending, true);
  const third = run(later, buzzer)[key('Q2')];
  assert.equal(third.stats_source, 'rebuilt');
  assert.deepEqual(third.teams.map(team => team.ppg), truth);
  // The second buzzer is never polled.
  const skipped = run(later, blip);
  assert.equal(skipped[key('Q2')].stats_source, 'rebuilt');
  assert.deepEqual(points2(skipped), truth);
});

test('a clock blip with no score change keeps the saved quarter', () => {
  const blip = run(clockBack(halftime), {[key('Q2')]: saved});
  assert.deepEqual(blip[key('Q2')], {...saved, reopened: true});
  const lagging = {...halftime, players: early.players, boxScorePlayers: early.boxScorePlayers};
  const buzzer = run(lagging, blip)[key('Q2')];
  assert.equal(buzzer.stats_source, 'live');
  assert.deepEqual(buzzer.players, saved.players);
  // Once the game has moved on it is an ordinary save again.
  const third = run(later, {[key('Q2')]: buzzer})[key('Q2')];
  assert.equal(third.stats_source, 'live');
  assert.equal(third.reopened, false);
  assert.deepEqual(third.players, saved.players);
});

test('nothing waits for the box while time is back on the clock', () => {
  const waiting = run(behind)[key('Q2')];
  assert.equal(waiting.pending, true);
  assert.equal(run(clockBack(behind), {[key('Q2')]: waiting})[key('Q2')], undefined);
});

test('every quarter and overtime treat a reopened save the same way', () => {
  const long = {...model, teams: model.teams.map(team => ({...team, lines: [...team.lines, 0, 0, 0]}))};
  for (const [period, name] of [[1, 'Q1'], [2, 'Q2'], [3, 'Q3'], [4, 'Q4'], [5, 'OT1'], [6, 'OT2']]) {
    const lines = long.teams.map(team => ({lines: team.lines.slice(0, period), ppg: team.lines.slice(0, period).reduce((a, b) => a + b, 0)}));
    const snapshot = {...saved, through: period, teams: saved.teams.map((team, i) => ({...team, ...lines[i]}))};
    const blip = run(clockBack(long, period), {[key(name)]: snapshot});
    assert.equal(blip[key(name)].reopened, true, `${name} is kept`);
    assert.equal(run(clockBack(long, period))[key(name)], undefined);
    const next = {...long, status: {state: 'in', period: period + 1, clock: '4:00', detail: '4:00'}};
    assert.deepEqual(run(next, blip)[key(name)].players, saved.players, `${name} still matches`);
    const stale = {[key(name)]: {...blip[key(name)], teams: snapshot.teams.map(team => ({...team, ppg: team.ppg - 3}))}};
    assert.notEqual(run(next, stale)[key(name)].stats_source, 'live', `${name} no longer matches`);
    const buzzer = {...long, status: {state: 'in', period, clock: '0:00', detail: 'End'}, plays: long.plays.filter(play => play.period.number <= period)};
    assert.notDeepEqual(run(buzzer, stale)[key(name)].players, saved.players, `${name} at its buzzer`);
  }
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
