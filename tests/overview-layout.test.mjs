import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsRequire} from 'tsx/cjs/api';
import {matchupBranding} from '../lib/team-branding.mjs';
import {adaptSummary} from '../lib/statpack.mjs';
import {marginSeries} from '../lib/margin.mjs';
import {overviewFacts} from '../lib/overview-facts.mjs';

const {HeadToHead} = tsRequire('../components/design-studio.tsx', import.meta.url);
const {ScorePanel, FeedStatus} = tsRequire('../components/statpack.tsx', import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
const branding = matchupBranding(raw.header.competitions[0], raw).byTeam;
const model = adaptSummary(raw);
// The scoreboard's teams carry no box figures.
const score = {teams: model.teams.map(({team_id, team, shortName, home_away, ppg, lines}) => ({team_id, team, shortName, home_away, ppg, lines, pts: ppg})), status: model.status, source: 'scoreboard', fetchedAt: 1_000_000};
const rows = html => [...html.matchAll(/<th scope="row">(.*?)<\/th>/g)].map(match => match[1]);

test('Head to head has nine paired-bar rows, without points, turnover rate or possessions', () => {
  const html = renderToStaticMarkup(h(HeadToHead, {model, score, boxUpdating: false, branding}));
  assert.deepEqual(rows(html), ['Effective FG%', 'True shooting', 'Rebounds', 'Offensive rebounds', 'Assists',
    'Turnovers (fewer is better)', 'Steals', 'Blocks', 'Bench points']);
  assert.equal(html.match(/class="h2h-bar[ "]/g).length, 18);
});

test('a row with a missing figure draws no bars; a zero keeps its number', () => {
  const changed = structuredClone(model);
  changed.teams[0].blk = null; changed.teams[1].blk = 0;
  const html = renderToStaticMarkup(h(HeadToHead, {model: changed, score, boxUpdating: false, branding}));
  const blocks = html.slice(html.indexOf('>Blocks<') - 400, html.indexOf('>Blocks<') + 400);
  assert.equal(html.match(/class="h2h-bar[ "]/g).length, 16);
  assert.match(blocks, /—/);
});

test('the facts under the tracker come from the plays, and a live run shows only during play', () => {
  const series = marginSeries(model.plays, score.teams, score.status);
  const facts = overviewFacts(model, series, score.teams, score.status);
  assert.ok(facts.some(fact => /^Lead changes: \d+$/.test(fact)));
  assert.ok(facts.some(fact => /^Largest lead: /.test(fact)));
  assert.ok(facts.some(fact => /^Longest run: /.test(fact)));
  assert.ok(facts.some(fact => /^Longest drought: .*\d:\d\d/.test(fact)));
  assert.ok(!facts.some(fact => /run now/.test(fact)));
  const live = {...model, insights: {...model.insights, current: {teamId: model.teams[0].team_id, points: 6, duration: 40}}};
  assert.ok(overviewFacts(live, series, score.teams, {...score.status, state: 'in', live: true}).includes(`${model.teams[0].shortName} 6–0 run now`));
});

test('a figure that is missing is left out of the facts, not written as zero', () => {
  const bare = {...model, insights: {...model.insights, current: null, teamMetrics: {}, droughts: {}},
    teams: model.teams.map(team => ({...team, largest_lead: null}))};
  assert.deepEqual(overviewFacts(bare, null, score.teams, score.status), []);
});

const panel = (now, extra = {}) => renderToStaticMarkup(h(ScorePanel, {score, booth: false, branding, teamContext: new Map(), now,
  state: {scoreboard: {fetchedAt: 1_000_000}, summary: {fetchedAt: 1_000_000}, final: false}, ...extra}));

test('the scoreboard drops the fetch times but still says when data is late or delayed', () => {
  assert.doesNotMatch(panel(1_000_000), /Fetched|source-stamp|Updating|Feed delayed/);
  assert.match(panel(1_080_000), /Updating/);
  assert.doesNotMatch(panel(1_080_000), /Feed delayed/);
  assert.match(panel(1_301_000), /role="status">Feed delayed</);
});

test('Feed status keeps the Final note', () => {
  const html = renderToStaticMarkup(h(FeedStatus, {state: {final: true, scoreboard: {}, summary: {}, delta: {added: [], changed: [], removed: [], duplicates: 0}}, eventId: '401915894', date: '2026-11-18', model, now: 1, note: 'Final confirmed · test note'}));
  assert.match(html, /Final confirmed · test note/);
});

test('the page: tabs under the score, then Head to head, the tracker and the shot diet', () => {
  const page = read('../app/page.tsx');
  assert.match(page, /<HeadToHead[^\n]*?<\/div>\s*\{score[^\n]*<section className="overview-tracker[^\n]*<LeadTracker[^\n]*<\/section>\}\s*<div className="overview-pair"><OverviewShotDiet[^\n]*<BroadcastLines/);
  assert.doesNotMatch(page, /ScoringRuns|OverviewVisuals|Full team comparison|SourceStamp|className="final-note"/);
  assert.doesNotMatch(page, /<ScorePanel tracker=/);
  assert.doesNotMatch(page.slice(page.indexOf('<header className="toolbar"'), page.indexOf('</header>')), /session log/i);
});

const {LeadTracker} = tsRequire('../components/lead-tracker.tsx', import.meta.url);

test('without plays the tracker still shows the box score facts', () => {
  const none = {...model, plays: [], insights: {...model.insights, current: null, teamMetrics: {}, droughts: {}},
    teams: model.teams.map((team, i) => ({...team, largest_lead: i ? 12 : 3, lead_changes: 4}))};
  const merged = score.teams.map(team => ({...none.teams.find(box => box.team_id === team.team_id), ...team}));
  const facts = overviewFacts(none, null, merged, score.status);
  assert.ok(facts.includes('Lead changes: 4'));
  assert.ok(facts.some(fact => fact.startsWith('Largest lead: ')));
  const html = renderToStaticMarkup(h(LeadTracker, {series: null, teams: merged, colors: {}, tiles: [], facts}));
  assert.match(html, /class="lead-facts"/);
  assert.equal(renderToStaticMarkup(h(LeadTracker, {series: null, teams: merged, colors: {}, tiles: [], facts: []})), '');
  assert.match(read('../app/page.tsx'), /facts=\{overviewFacts\(model,shareSeries,trackerTeams\(score\.teams,boxModel\?\.teams\),score\.status\)\}/);
});

test('the Overview styles use design tokens for spacing, radius and type', () => {
  const css = read('../app/globals.css');
  const added = css.slice(css.indexOf('/* Overview: score, tabs'));
  const rules = added.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media\([^)]*\)/g, '');
  assert.doesNotMatch(rules, /\d(px|rem|em)\b/);
  const h2h = css.split('\n').filter(line => /^\.h2h|^\.studio \.h2h/.test(line)).join('\n');
  assert.doesNotMatch(h2h, /\d(px|rem|em)\b/);
});

const running = points => ({...model, insights: {...model.insights, current: {teamId: model.teams[0].team_id, points, duration: 40},
  droughts: {[model.teams[1].team_id]: 30}}});

test('a run counts as "run now" from 5 unanswered points', () => {
  const live = {...score.status, state: 'in', live: true};
  assert.ok(!overviewFacts(running(4), null, score.teams, live).some(fact => /run now/.test(fact)));
  assert.ok(overviewFacts(running(5), null, score.teams, live).some(fact => /5–0 run now/.test(fact)));
  assert.ok(overviewFacts(running(1), null, score.teams, live).some(fact => /without a point for 0:30/.test(fact)));
});

test('a break in play shows neither the current run nor the current drought', () => {
  const half = {...score.status, state: 'in', live: false, label: 'Half'};
  assert.ok(!overviewFacts(running(9), null, score.teams, half).some(fact => /run now|without a point/.test(fact)));
});

test('with no matching box yet, Head to head says it is waiting instead of showing dashes', () => {
  const live = {...score, status: {...score.status, state: 'in'}};
  const html = renderToStaticMarkup(h(HeadToHead, {model: null, score: live, boxUpdating: true, branding}));
  assert.match(html, /Head to head/);
  assert.match(html, /Waiting for box stats that match the score\./);
  assert.doesNotMatch(html, /<table|Updating/);
  const before = renderToStaticMarkup(h(HeadToHead, {model: null, score: {...score, status: {...score.status, state: 'pre'}}, boxUpdating: false, branding}));
  assert.match(before, /Box stats start at tip-off\./);
});

test('Head to head keeps the full width when the leader cards are missing', () => {
  assert.match(read('../app/globals.css'), /\.studio \.mirror>\.h2h:only-child\{grid-column:1\/-1\}/);
});

test('the Updating badges in Head to head and the score take their own space', () => {
  assert.match(read('../app/globals.css'), /\.h2h \.warning,\.hero-center \.warning\{display:inline-block\}/);
});
