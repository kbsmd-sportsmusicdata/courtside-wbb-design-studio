// The Player view's season cards: recent form, and season percentiles among D-I players at the position.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsRequire} from 'tsx/cjs/api';
import {matchupBranding} from '../lib/team-branding.mjs';
import {adaptSummary} from '../lib/statpack.mjs';

const {SeasonCards} = tsRequire('../components/visuals/season-cards.tsx', import.meta.url);
const {PlayersPage} = tsRequire('../components/players-page.tsx', import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const file = id => JSON.parse(read(`./fixtures/season/${id}.json`));
const raw = JSON.parse(read('./fixtures/visuals/401915894.json'));
const model = adaptSummary(raw);
const branding = matchupBranding(raw.header.competitions[0], raw).byTeam;
const loaded = data => ({status: 'loaded', data, teamIds: Object.keys(data.teams)});
const season = loaded(file('401915894'));
const byAthlete = id => model.boxScorePlayers.find(player => player.athlete_id === id);
const cards = (athlete, props = {}) => renderToStaticMarkup(h(SeasonCards, {model, season, playerId: byAthlete(athlete).id, ...props}));

const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const card = (html, title) => html.match(new RegExp(`<section class="cv-card[^"]*"[^>]*aria-label="${title}[^"]*">.*?</section>`))?.[0] ?? '';
/** The form table's rows as [label, ...values]. */
const form = html => [...card(html, 'Season and recent form').split('<details')[0].matchAll(/<tr[^>]*><th scope="row">(.*?)<\/th>(.*?)<\/tr>/g)]
  .map(([, label, cells]) => [text(label), ...[...cells.matchAll(/<td>(.*?)<\/td>/g)].map(match => match[1])]);
const bars = html => [...card(html, 'Season percentiles').matchAll(/<li><span>(.*?)<\/span><small>(.*?)<\/small><b>(.*?)<\/b>(?:<div class="cv-score-track"[^>]*>(.*?)<\/div>)?<\/li>/g)]
  .map(([, label, value, place, bar]) => [label, value, place, bar?.match(/width:([\d.]+)%/)?.[1] ?? null]);

test('Brooklyn Meyer: this game, the last 5 and the season', () => {
  const html = cards('5109985');
  assert.deepEqual(form(html), [
    ['This game', '29', '14', '6', '2', '74.2%', '19.5%'],
    ['Last 5 per game', '29.6', '19', '9', '2.2', '61.1%', '29.4%'],
    ['Season 10 games, per game', '28.3', '16.5', '7.7', '2.5', '64.1%', '26.1%'],
  ]);
  assert.match(html, /Last 5 are the last 5 games played\. D-I games only, through Dec 13\./);
});

test('Brooklyn Meyer: five season percentiles among forwards', () => {
  const html = cards('5109985');
  assert.match(html, /aria-label="Season percentiles, D-I forwards"/);
  assert.deepEqual(bars(html), [
    ['TS%', '64.1%', '94th', '94'], ['AST%', '20.4%', '95th', '95'], ['Low TOV%', '12.7%', '85th', '85'],
    ['RIM%', '69.1%', '87th', '87'], ['DREB%', '21.3%', '84th', '84'],
  ]);
  assert.match(html, /Compared with up to 886 forwards with 5\+ games and 100\+ minutes\. Higher is always better\. Not the same as Standing in this game\./);
  assert.equal(html.match(/<summary>Show numbers<\/summary>/g).length, 2);
});

test('too few minutes, or too few shots for one stat, says so instead of guessing', () => {
  assert.match(cards('5178238'), /Percentiles need 5 games and 100 minutes/);
  assert.deepEqual(bars(cards('5178238')), []);
  assert.deepEqual(bars(cards('5240740'))[3], ['RIM%', '—', '—', null]);
});

test('a missing stat draws no bar, places keep their lower case, and the form table fits a narrow card', () => {
  const rim = card(cards('5240740'), 'Season percentiles').split('<li>')[4];
  assert.doesNotMatch(rim, /cv-score-track/);
  const css = read('../app/cards.css');
  assert.match(css, /\.cv-card \.cv-places b \{ text-align: right; text-transform: none; \}/);
  assert.match(css, /\.studio \.cv-card \.cv-form :is\(th, td\) \{ font-family: Inter/);
});

test('a percentile of 100 fills the bar and reads 99th', () => {
  const data = file('401915894');
  data.players['5109985'].percentile.ts_pct = 100;
  assert.deepEqual(bars(cards('5109985', {season: loaded(data)}))[0], ['TS%', '64.1%', '99th', '100']);
});

test('no last 5, no position, or a first D-I game', () => {
  const data = file('401915894');
  delete data.players['5109985'].last5;
  assert.deepEqual(form(cards('5109985', {season: loaded(data)}))[1], ['Last 5 per game', '—', '—', '—', '—', '—', '—']);
  data.players['5109985'].pos = null;
  const noPosition = cards('5109985', {season: loaded(data)});
  assert.doesNotMatch(noPosition, /Season percentiles/);
  assert.match(noPosition, /Season and recent form/);
  delete data.players['5109985'];
  const first = cards('5109985', {season: loaded(data)});
  assert.deepEqual(form(first).map(row => row[0]), ['This game']);
  assert.match(first, /First D-I game this season/);
  assert.doesNotMatch(first, /Season percentiles|Last 5/);
});

test('early in the season there is no last 5 and no percentile; later Madison Booker has both', () => {
  const early = file('401918851'), [id, player] = Object.entries(early.players)[0];
  const stub = (athlete, team) => ({boxScorePlayers: [{id: `${team}:${athlete}`, athlete_id: athlete, team_id: team}]});
  for (const [athlete, own] of Object.entries(early.players)) assert.ok(!own.last5 && !own.percentile, athlete);
  assert.match(renderToStaticMarkup(h(SeasonCards, {model: stub(id, '526'), season: loaded(early), playerId: `526:${id}`})), player.pos ? /Percentiles need 5 games/ : /Season and recent form/);
  const html = renderToStaticMarkup(h(SeasonCards, {model: stub('5175792', '251'), season: loaded(file('401912839')), playerId: '251:5175792'}));
  assert.equal(form(html)[2][2], '20.1');
  assert.equal(form(html)[1][2], '24.4');
  assert.equal(bars(html)[0][2], '92nd');
});

test('the cards sit on the Player view only, in light mode, and only with a file', () => {
  const page = (props = {}) => renderToStaticMarkup(h(PlayersPage, {model, summary: raw, branding, playerId: byAthlete('5109985').id,
    onSelect() {}, teamFilter: '', setTeamFilter() {}, onChoice() {}, season, ...props}));
  const html = page();
  assert.ok(html.indexOf('Standing in this game') < html.indexOf('Season and recent form'));
  for (const initialView of ['Box score', 'Compare two', 'Usage map']) assert.doesNotMatch(page({initialView}), /Season and recent form/);
  assert.doesNotMatch(page({booth: true}), /Season and recent form/);
  assert.doesNotMatch(page({season: {status: 'missing', data: null, teamIds: []}}), /Season and recent form/);
  assert.match(read('../app/page.tsx'), /<PlayersPage [^>]*season=\{season\}/);
});
