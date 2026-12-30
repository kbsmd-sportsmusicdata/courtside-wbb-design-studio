import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { require as tsRequire } from 'tsx/cjs/api';
import { adaptSummary } from '../lib/statpack.mjs';
import * as recapLib from '../lib/period-recap.mjs';
import { periodRecaps } from '../lib/period-recap.mjs';
import { rebuildRecapBox } from '../lib/recap-rebuild.mjs';

const { PostGameRecap } = tsRequire('../components/post-game-recap.tsx', import.meta.url);
const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
const model = adaptSummary(raw);
const branding = new Map(model.teams.map(team => [team.team_id, {accent: '#0033a0', color: '#0033a0', mark: '#0033a0', logo: null, ink: '#ffffff'}]));
const key = through => `${model.eventId}_${through}`;
const late = {...model, status: {state: 'in', period: 4, clock: '6:22', detail: '6:22 - 4th'}};
const halfTeams = model.teams.map(team => ({...team, ppg: team.lines[0] + team.lines[1], lines: team.lines.slice(0, 2)}));
const halfPlays = model.plays.filter(play => play.period.number <= 2);
// The player box as it stood at halftime: each player's points then, so they add up to the score.
const halfBox = rebuildRecapBox(halfTeams, model.boxScorePlayers, halfPlays, 2);
const halfPoints = new Map(halfBox.players.map(player => [player.id, player.ppg]));
// The team block as it stood then too: shooting that adds up to the score.
const shooting = box => box.teams.map(({fgm, fga, tpm, tpa, ftm, fta}) => ({fgm, fga, tpm, tpa, ftm, fta}));
const halfShooting = shooting(halfBox);
const atHalf = players => players.map(player => ({...player, ppg: player.ppg == null ? null : halfPoints.get(player.id) ?? 0}));
const halftime = {...model, status: {state: 'in', period: 2, clock: '0:00', detail: 'Halftime'}, plays: halfPlays, teams: halfTeams.map((team, side) => ({...team, ...halfShooting[side]})),
  players: atHalf(model.players), boxScorePlayers: atHalf(model.boxScorePlayers)};
const sum = (snapshot, team) => ['starters', 'bench'].reduce((total, group) => total + snapshot.visuals.groups[team][group].pts, 0);
const show = snapshots => renderToStaticMarkup(h(PostGameRecap, {recaps: snapshots, branding, context: new Map(), date: model.date, record() {},
  overview() {}, allPlays() {}, select() {}}));

test('each saved quarter keeps its own numbers for the visuals', () => {
  const rebuilt = periodRecaps(late, false, {}, null, raw);
  assert.equal(rebuilt[key('Q2')].stats_source, 'rebuilt');
  for (const through of ['Q1', 'Q2', 'Q3']) {
    const snapshot = rebuilt[key(through)];
    assert.deepEqual([sum(snapshot, 'IUIN'), sum(snapshot, 'SDST')], snapshot.teams.map(team => team.ppg));
  }
  const live = periodRecaps(halftime, false, {}, null, raw)[key('Q2')];
  assert.equal(live.stats_source, 'live');
  assert.ok(live.visuals.players.length);
  const final = periodRecaps(model, true, {}, null, raw)[key('FINAL')];
  assert.deepEqual([final.visuals.groups.IUIN.starters.pts, final.visuals.groups.IUIN.bench.pts], [44, 16]);
});

test('a saved quarter never recounts, and one without the numbers stays without them', () => {
  const captured = periodRecaps(halftime, false, {}, null, raw);
  assert.equal(periodRecaps(late, false, captured, null, raw)[key('Q2')], captured[key('Q2')]);
  const old = {[key('Q2')]: {...captured[key('Q2')], visuals: undefined}};
  assert.equal(periodRecaps(late, false, old, null, raw)[key('Q2')].visuals, undefined);
  assert.equal(periodRecaps({...late, plays: []}, false, {}, null, raw)[key('Q2')].visuals, null);
});

test('the saved numbers survive the browser storage round trip', () => {
  const snapshots = periodRecaps(model, true, {}, null, raw);
  assert.equal(show(JSON.parse(JSON.stringify(snapshots))), show(snapshots));
});

test('the recap places team, usage, player and compare visuals in that order', () => {
  const html = show(periodRecaps(model, true, {}, null, raw));
  const order = ['Points by type', 'Shot diet', 'Starters vs bench', 'Usage vs efficiency', 'Player header',
    'Standing in this game', 'Player radar', 'Compare two players'].map(title => html.indexOf(`aria-label="${title}"`));
  assert.ok(order.every(at => at > 0), String(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // The recap lists only the halves radar for one player, and the comparison opens on Overall.
  assert.doesNotMatch(html, />All-round</);
  assert.match(html, />First half/);
  assert.match(html, /aria-pressed="true"[^>]*>Overall</);
  assert.doesNotMatch(html, /Bench pts/);
});

test('a snapshot without the numbers shows no visuals', () => {
  const snapshots = periodRecaps(model, true, {}, null, raw);
  const bare = {[key('FINAL')]: {...snapshots[key('FINAL')], visuals: undefined}};
  assert.doesNotMatch(show(bare), /cv-card/);
});

test('the page hands the summary to the snapshots', () => {
  assert.match(read('../app/page.tsx'), /periodRecaps\(model,!!state\?\.final,saved\?\?\{\},finalScore,state\?\.summary\.data\)/);
});

test('a recounted quarter matches the expected numbers, with minutes from court time', () => {
  const expected = JSON.parse(read('./fixtures/visuals/visual-metrics-expected.json')).through_Q3_rebuilt['401915894'];
  const {visuals} = periodRecaps(late, false, {}, null, raw)[key('Q3')];
  assert.deepEqual(visuals.shotDiet, expected.V6h_shot_diet);
  assert.deepEqual([visuals.types.IUIN.second_chance, visuals.types.SDST.second_chance], [expected.second_chance.IUIN, expected.second_chance.SDST]);
  assert.deepEqual([visuals.types.IUIN.fast_break, visuals.types.IUIN.off_turnovers], [null, null]);
  for (const player of visuals.players) assert.ok(Math.abs(player.minutes - expected.court_minutes[player.id]) < 0.01, `${player.name}: ${player.minutes}`);
});

const sections = html => [...html.matchAll(/<h2 class="recap-section-title">([^<]+)<\/h2>/g)].map(match => match[1]);
const at = (html, parts) => parts.map(part => html.indexOf(part));
const inOrder = (html, parts) => {
  const found = at(html, parts);
  assert.ok(found.every(index => index >= 0), `${parts.join(' | ')}: ${found}`);
  assert.deepEqual(found, [...found].sort((a, b) => a - b), parts.join(' | '));
};

test('the recap reads top to bottom in five sections, with last plays at the end', () => {
  const html = show(periodRecaps(model, true, {}, null, raw));
  assert.deepEqual(sections(html), ['How the game went', 'What made the difference', 'Who stood out', 'Player close-up', 'Compare two players']);
  inOrder(html, ['aria-label="Recap score"', 'Storylines for the booth', 'How the game went', 'class="lead-tracker"', 'class="lead-tiles"', 'aria-label="Recap runs"',
    'What made the difference', '>Team comparison<', 'aria-label="Where the margin came from"', 'aria-label="Points by type"', 'aria-label="Shot diet"', 'aria-label="Starters vs bench"',
    'Who stood out', 'class="recap-stars"', 'aria-label="Usage vs efficiency"', 'Player close-up', 'aria-label="Player header"', 'aria-label="Standing in this game"', 'aria-label="Player radar"',
    'aria-label="Compare two players"', 'class="panel recap-last"']);
});

test('the method note and the last plays start closed, and the comparison numbers start open', () => {
  const html = show(periodRecaps(model, true, {}, null, raw));
  assert.match(html, /<details class="margin-how"><summary>How this is worked out<\/summary><p class="margin-method">/);
  const last = html.slice(html.indexOf('class="panel recap-last"'));
  assert.match(last, /<details><summary>Last plays<\/summary>/);
  assert.match(last, />Open play-by-play<\/button>/);
  const compare = html.slice(html.indexOf('aria-label="Compare two players"'), html.indexOf('class="panel recap-last"'));
  assert.match(compare, /<details class="cv-numbers" open="">/);
  const header = html.slice(html.indexOf('aria-label="Player header"'), html.indexOf('aria-label="Standing in this game"'));
  assert.match(header, /class="cv-pick"/);
});

test('a section with nothing in it hides its heading', () => {
  const [play] = model.plays.filter(item => item.period.number === 2 && item.scoringPlay);
  const snapshots = periodRecaps({...late, plays: model.plays.filter(item => item.id !== play.id)}, false, {}, null, raw);
  assert.equal(snapshots[key('Q2')].stats_source, 'score_only');
  const scoreOnly = show({[key('Q2')]: snapshots[key('Q2')]});
  assert.deepEqual(sections(scoreOnly), []);
  assert.match(scoreOnly, /Stats not captured for this quarter/);
  const first = show({[key('Q1')]: periodRecaps(late, false, {}, null, raw)[key('Q1')]});
  assert.deepEqual(sections(first), ['How the game went', 'What made the difference', 'Who stood out', 'Player close-up', 'Compare two players']);
  assert.doesNotMatch(first, /aria-label="Where the margin came from"/);
});

test('the closest-point callout stays off the zero line', () => {
  const html = show(periodRecaps(model, true, {}, null, raw));
  const zero = Number(html.match(/class="lead-zero"[^>]*? y1="([\d.]+)"/)[1]);
  const baseline = Number(html.match(/class="lead-callout"[^>]*? y="([\d.]+)"[^>]*>Cut to 1/)[1]);
  // 12px text reaches about 10px above its baseline and 3px below.
  assert.ok(baseline + 3 < zero || baseline - 10 > zero, `baseline ${baseline}, zero ${zero}`);
});

const {visualColors} = tsRequire('../components/visuals/theme.ts', import.meta.url);
const later = {...model, status: {state: 'in', period: 3, clock: '7:00', detail: '7:00 - 3rd'}};
// The halftime box with one player's last basket not in it yet, while the score already has it.
const short = players => {
  const scorer = players.find(player => player.ppg >= 2);
  return players.map(player => player === scorer ? {...player, ppg: player.ppg - 2} : player);
};
const shortHalf = {...halftime, players: short(halftime.players), boxScorePlayers: short(halftime.boxScorePlayers)};

const q2 = (game, saved = {}) => periodRecaps(game, false, saved, null, raw)[key('Q2')];
const assertWaiting = snapshot => {
  assert.equal(snapshot.pending, true);
  assert.equal(snapshot.stats_source, undefined);
  assert.equal(snapshot.box, false);
  assert.deepEqual(snapshot.teams.map(team => team.ppg), halftime.teams.map(team => team.ppg));
};

test('a quarter is not saved as live until the player box agrees with the score', () => {
  const waiting = periodRecaps(shortHalf, false, {}, null, raw);
  assertWaiting(waiting[key('Q2')]);
  // The box catches up during the break.
  assert.equal(q2(halftime, waiting).stats_source, 'live');
});

test('nor until the team shooting adds up to the score', () => {
  const behind = {...halftime, teams: halftime.teams.map((team, side) => side ? team : {...team, fgm: team.fgm - 1})};
  assertWaiting(q2(behind));
  assert.equal(q2(halftime, {[key('Q2')]: q2(behind)}).stats_source, 'live');
});

test('nor while anyone who played has no point total', () => {
  const blank = players => players.map(player => player.participation !== 'dnp' && player.ppg === 0 ? {...player, ppg: null} : player);
  assert.ok(halftime.boxScorePlayers.some(player => player.participation !== 'dnp' && player.ppg === 0));
  assertWaiting(q2({...halftime, players: blank(halftime.players), boxScorePlayers: blank(halftime.boxScorePlayers)}));
});

test('a waiting break shows Updating, not missed stats, even when the plays trail too', () => {
  const [basket] = halfPlays.filter(item => item.period.number === 2 && item.scoringPlay);
  const waiting = periodRecaps({...shortHalf, plays: halfPlays.filter(item => item.id !== basket.id)}, false, {}, null, raw);
  assertWaiting(waiting[key('Q2')]);
  const html = show({[key('Q2')]: waiting[key('Q2')]});
  assert.match(html, /role="status">Updating/);
  assert.doesNotMatch(html, /Stats not captured|Rebuilt|Score only/);
  assert.deepEqual(sections(html), []);
  // A quarter already saved at this break is kept while the box trails again.
  const live = periodRecaps(halftime, false, {}, null, raw);
  assert.equal(q2(shortHalf, live), live[key('Q2')]);
});

test('nothing stays waiting once the game is over', () => {
  const short4 = players => short(players);
  const over = {...model, status: {state: 'post', period: 4, clock: '0:00', detail: 'Final'}, players: short4(model.players), boxScorePlayers: short4(model.boxScorePlayers)};
  for (const snapshot of Object.values(periodRecaps(over, false, {}, null, raw))) assert.ok(!snapshot.pending && snapshot.stats_source);
  const ending = {...over, status: {state: 'in', period: 4, clock: '0:00', detail: 'End of 4th'}};
  const waiting = periodRecaps(ending, false, {}, null, raw);
  assert.equal(waiting[key('Q4')].pending, true);
  const done = periodRecaps(over, false, waiting, null, raw)[key('Q4')];
  assert.ok(!done.pending && done.stats_source === 'rebuilt');
});

test('overtime: Q4 and OT1 are each saved at their own break', () => {
  // The same game with the last five minutes counted as an overtime.
  const overtime = play => play.period.number === 4 && Number(play.clock.displayValue.split(':')[0]) < 5;
  const plays = model.plays.map(play => overtime(play) ? {...play, period: {...play.period, number: 5}} : play);
  const points = (team, number) => plays.filter(play => play.scoringPlay && play.period.number === number && String(play.team?.id) === team.team_id)
    .reduce((total, play) => total + play.scoreValue, 0);
  const lines = model.teams.map(team => [...team.lines.slice(0, 3), points(team, 4), points(team, 5)]);
  const at = (number, detail) => {
    const sofar = plays.filter(play => play.period.number <= number);
    const teams = model.teams.map((team, side) => ({...team, lines: lines[side].slice(0, number), ppg: lines[side].slice(0, number).reduce((a, b) => a + b)}));
    const box = rebuildRecapBox(teams, model.boxScorePlayers, sofar, number);
    const scored = new Map(box.players.map(player => [player.id, player.ppg]));
    const boxed = players => players.map(player => ({...player, ppg: player.ppg == null ? null : scored.get(player.id) ?? 0}));
    return {...model, status: {state: 'in', period: number, clock: '0:00', detail}, plays: sofar, teams: teams.map((team, side) => ({...team, ...shooting(box)[side]})),
      players: boxed(model.players), boxScorePlayers: boxed(model.boxScorePlayers)};
  };
  const fourth = periodRecaps(at(4, 'End of 4th'), false, {}, null, raw);
  assert.equal(fourth[key('Q4')].stats_source, 'live');
  const extra = periodRecaps(at(5, 'End of OT'), false, fourth, null, raw);
  assert.equal(extra[key('Q4')], fourth[key('Q4')]);
  assert.equal(extra[key('OT1')].stats_source, 'live');
});

test('a box that never agreed is handled as a missed quarter end', () => {
  const waiting = periodRecaps(shortHalf, false, {}, null, raw);
  assert.equal(periodRecaps(late, false, waiting, null, raw)[key('Q2')].stats_source, 'rebuilt');
  const [basket] = model.plays.filter(item => item.period.number === 2 && item.scoringPlay);
  const gap = periodRecaps({...late, plays: model.plays.filter(item => item.id !== basket.id)}, false, waiting, null, raw)[key('Q2')];
  assert.equal(gap.stats_source, 'score_only');
  assert.deepEqual(gap.teams.map(team => team.ppg), halftime.teams.map(team => team.ppg));
});

test('a quarter with hidden player scores leaves out the player sections', () => {
  const substitution = model.plays.find(item => item.period.number === 1 && /subbing out/i.test(item.text));
  const unclear = periodRecaps({...late, plays: model.plays.filter(item => item !== substitution)}, false, {}, null, raw);
  assert.ok(unclear[key('Q3')].visuals.players.every(player => player.scores === 'hidden'));
  const html = show({[key('Q3')]: unclear[key('Q3')]});
  assert.deepEqual(sections(html), ['How the game went', 'What made the difference', 'Who stood out']);
  assert.doesNotMatch(html, /recap-compare|Player header/);
});

test('Updating shows only on a snapshot that can still change', () => {
  const captured = {[key('Q2')]: periodRecaps(halftime, false, {}, null, raw)[key('Q2')]};
  const view = (snapshots, openQuarter) => renderToStaticMarkup(h(PostGameRecap, {recaps: snapshots, branding, context: new Map(), date: model.date,
    updating: true, openQuarter, record() {}, overview() {}, allPlays() {}, select() {}}));
  assert.match(view(captured, 2), /class="cv-updating"/);
  assert.doesNotMatch(view(captured, null), /class="cv-updating"/);
  // A recounted quarter is counted again on every poll.
  const rebuilt = periodRecaps(later, false, {}, null, raw);
  assert.match(view({[key('Q2')]: rebuilt[key('Q2')]}, null), /class="cv-updating"/);
  assert.equal(recapLib.breakQuarter?.(halftime.status), 2);
  assert.equal(recapLib.breakQuarter?.(later.status), null);
  assert.equal(recapLib.breakQuarter?.(model.status), null);
  assert.match(read('../app/page.tsx'), /<PostGameRecap [^>]*?openQuarter=\{model\?breakQuarter\(model\.status\):null\}/);
});

test('a quarter saved without the visuals keeps its bench points row', () => {
  const snapshots = periodRecaps(model, true, {}, null, raw);
  const html = show({[key('FINAL')]: {...snapshots[key('FINAL')], visuals: undefined}});
  assert.equal(html.match(/>Bench pts</g)?.length, 1);
});

test('the player picker width is a design token', () => {
  const tokens = JSON.parse(read('../design/tokens.json'));
  assert.equal(visualColors['--cv-pick-width'], tokens.layout['recap-picker-width']);
  assert.match(read('../app/cards.css'), /\.cv-pick \{ flex: 0 1 var\(--cv-pick-width\)/);
});
