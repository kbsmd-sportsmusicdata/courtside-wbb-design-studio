import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsRequire} from 'tsx/cjs/api';
import {adaptSummary} from '../lib/statpack.mjs';
import {periodRecaps} from '../lib/period-recap.mjs';
import {rebuildRecapBox} from '../lib/recap-rebuild.mjs';
import {LivePoller} from '../lib/poller.mjs';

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
const stored = snapshot => ({[key('Q2')]: snapshot});
const scorer = saved.players.find(player => player.ppg >= 2);
// As the old code could save it: live, with one player's last basket missing.
const shortPlayers = {...saved, players: saved.players.map(player => player === scorer ? {...player, ppg: player.ppg - 2} : player)};
const shortShooting = {...saved, teams: saved.teams.map((team, i) => i ? team : {...team, fgm: team.fgm - 1})};
// A recount that can't succeed: one of the quarter's baskets is gone from the plays.
const [basket] = halfPlays.filter(play => play.period.number === 2 && play.scoringPlay);
const gapped = {...later, plays: model.plays.filter(play => play !== basket)};

test('a saved quarter that never added up is recounted from plays', () => {
  assert.equal(saved.stats_source, 'live');
  for (const wrong of [shortPlayers, shortShooting]) {
    const fixed = run(later, stored(wrong))[key('Q2')];
    assert.equal(fixed.stats_source, 'rebuilt');
    fixed.teams.forEach(team => assert.equal(fixed.players.filter(player => player.team_id === team.team_id).reduce((a, p) => a + p.ppg, 0), team.ppg));
    // At Final the stats stay as captured: only a score is rewritten.
    assert.equal(run(model, stored(wrong), true)[key('Q2')].stats_source, 'live');
  }
});

test('but it is kept when it cannot be recounted, or its score was rewritten on purpose', () => {
  assert.equal(run(gapped, stored(shortPlayers))[key('Q2')].stats_source, 'live');
  const corrected = {...shortPlayers, scoreCorrected: true};
  assert.equal(run(later, stored(corrected))[key('Q2')], corrected);
  assert.equal(run(later, stored(saved))[key('Q2')], saved);
});

// Saved at 0:00 before the last basket reached the score: it adds up, but to the wrong number.
const earlyPlays = (() => {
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
const early = run(earlyPlays)[key('Q2')];

test('a quarter saved before its last basket is recounted once the line score moves', () => {
  assert.equal(early.stats_source, 'live');
  assert.notDeepEqual(early.teams.map(team => team.ppg), halfLines.map(team => team.ppg));
  const fixed = run(later, stored(early))[key('Q2')];
  assert.equal(fixed.stats_source, 'rebuilt');
  assert.deepEqual(fixed.teams.map(team => team.ppg), halfLines.map(team => team.ppg));
  // Still at halftime with the box behind: wait, as for any lagging break.
  const behind = {...earlyPlays, plays: halfPlays, teams: earlyPlays.teams.map((team, i) => ({...team, ppg: halfLines[i].ppg, lines: halfLines[i].lines}))};
  assert.equal(run(behind, stored(early))[key('Q2')].pending, true);
  assert.equal(run(halftime, stored(early))[key('Q2')].stats_source, 'live');
});

test('an early save that cannot be recounted is kept, and Final still only corrects its score', () => {
  assert.equal(run(gapped, stored(early))[key('Q2')].stats_source, 'live');
  const final = run(model, stored(early), true)[key('Q2')];
  assert.equal(final.stats_source, 'live');
  assert.equal(final.scoreCorrected, true);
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

test('with Auto off there is no Final check', async () => {
  const {poller, world} = finished();
  poller.paused = true;
  await poller.refresh();
  assert.deepEqual(world.timers, []);
  poller.stop();
  assert.match(read('../app/page.tsx'), /Final confirmed · Auto-refresh stopped after one more check 30 minutes later\./);
});
