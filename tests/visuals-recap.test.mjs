import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { require as tsRequire } from 'tsx/cjs/api';
import { adaptSummary } from '../lib/statpack.mjs';
import { periodRecaps } from '../lib/period-recap.mjs';

const { PostGameRecap } = tsRequire('../components/post-game-recap.tsx', import.meta.url);
const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
const model = adaptSummary(raw);
const branding = new Map(model.teams.map(team => [team.team_id, {accent: '#0033a0', color: '#0033a0', mark: '#0033a0', logo: null, ink: '#ffffff'}]));
const key = through => `${model.eventId}_${through}`;
const late = {...model, status: {state: 'in', period: 4, clock: '6:22', detail: '6:22 - 4th'}};
const halftime = {...model, status: {state: 'in', period: 2, clock: '0:00', detail: 'Halftime'},
  plays: model.plays.filter(play => play.period.number <= 2),
  teams: model.teams.map(team => ({...team, ppg: team.lines[0] + team.lines[1]}))};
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
    'Game scores', 'Player radar', 'Compare two players'].map(title => html.indexOf(`aria-label="${title}"`));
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
    'Who stood out', 'class="recap-stars"', 'aria-label="Usage vs efficiency"', 'Player close-up', 'aria-label="Player header"', 'aria-label="Game scores"', 'aria-label="Player radar"',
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
  const header = html.slice(html.indexOf('aria-label="Player header"'), html.indexOf('aria-label="Game scores"'));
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
